import fs from "node:fs";
import path from "node:path";
import {
  GroundedNarrativeFactsSchema,
  NarrativeRunResultSchema,
  type EmpireSnapshot,
  type GroundedNarrativeFacts,
  type LoreProfile,
  type NarrativeRunResult,
  type StoredDispatch,
} from "@aurora4x/shared";
import { ChronicleStore } from "../sync/chronicle-store.js";
import { loadLoreProfile } from "./lore-config.js";
import {
  NoneIllustrationProvider,
  type IllustrationProvider,
  type NarrativeProvider,
} from "./providers.js";
import { selectNarrativeCandidates, type NarrativeCandidate } from "./selector.js";

export interface GenerateDispatchesOptions {
  chronicleDbPath: string;
  assetsDir: string;
  loreFilePath?: string;
  gameId: number;
  raceId: number;
  narrativeProvider: NarrativeProvider;
  illustrationProvider?: IllustrationProvider;
  minSignalScore?: number;
  maxDispatches?: number;
  onlyUncovered?: boolean;
  concurrency?: number;
  nowIso?: string;
}

export function buildGroundedFacts(
  snapshot: EmpireSnapshot,
  candidate: NarrativeCandidate,
  profile: LoreProfile,
): GroundedNarrativeFacts {
  return GroundedNarrativeFactsSchema.parse({
    campaign: {
      gameId: snapshot.anchor.gameId,
      raceId: snapshot.anchor.raceId,
      gameName: snapshot.anchor.gameName,
      raceName: snapshot.anchor.raceName,
      raceTitle: snapshot.anchor.raceTitle,
      currentDateIso: snapshot.anchor.gameDateIso,
    },
    empireContext: {
      knownSystemCount: snapshot.totals.knownSystemCount,
      colonyCount: snapshot.totals.colonyCount,
      totalPopulationMillions: snapshot.totals.totalPopulationMillions,
      activeShipCount: snapshot.totals.activeShipCount,
      totalFleetTonnage: snapshot.totals.totalFleetTonnage,
      researchedTechCount: snapshot.totals.researchedTechCount,
      knownAlienRaceCount: snapshot.totals.knownAlienRaceCount,
    },
    outlet: {
      name: candidate.outlet.name,
      beat: candidate.outlet.beat,
      formatHint: candidate.outlet.formatHint,
    },
    primaryEvent: candidate.primaryEvent,
    relatedEvents: candidate.relatedEvents,
    lore: {
      politicalTone: profile.politicalTone,
      linguisticRegister: profile.linguisticRegister,
      artDirection: profile.artDirection,
      negativePrompts: profile.negativePrompts,
    },
    groundingRules: [
      "Cite only facts present in primaryEvent, relatedEvents, campaign, and empireContext.",
      "Do not invent unsurveyed systems, mineral quantities, ship classes, casualties, or alien contacts.",
      "Preserve exact dates, system names, colony names, and vessel names.",
    ],
  });
}

function safeFileStem(dispatchKey: string): string {
  return dispatchKey.replace(/[^a-zA-Z0-9_-]+/g, "_");
}

async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let cursor = 0;
  const workerCount = Math.max(1, Math.min(concurrency, items.length));
  const workers = Array.from({ length: workerCount }, async () => {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      const item = items[idx];
      if (item !== undefined) {
        await worker(item);
      }
    }
  });
  await Promise.all(workers);
}

export async function generateDispatches(
  options: GenerateDispatchesOptions,
): Promise<NarrativeRunResult> {
  const store = new ChronicleStore(options.chronicleDbPath);
  const illustrationProvider = options.illustrationProvider ?? new NoneIllustrationProvider();
  const createdAtIso = options.nowIso ?? new Date().toISOString();

  try {
    const snapshot = store.getLatestSnapshot(options.gameId, options.raceId);
    if (!snapshot) {
      throw new Error(
        `No synced snapshot found in chronicle.db for gameId=${options.gameId}, raceId=${options.raceId}. Run sync first.`,
      );
    }

    const lore = loadLoreProfile(options.loreFilePath, snapshot.anchor.raceTitle);
    const minScore = options.minSignalScore ?? 60;
    const milestones = store.listMilestones(options.gameId, options.raceId, {
      minSignalScore: minScore,
      limit: 1000,
    });

    const coveredEventKeys = options.onlyUncovered
      ? store.listDispatchedEventKeys(options.gameId, options.raceId)
      : new Set<string>();

    const candidates = selectNarrativeCandidates(milestones, coveredEventKeys, lore, {
      minSignalScore: minScore,
      ...(options.maxDispatches !== undefined ? { maxCandidates: options.maxDispatches } : {}),
    });

    const dispatches: StoredDispatch[] = [];
    let generatedCount = 0;
    let cachedCount = 0;
    let failedCount = 0;

    const toGenerate: Array<{ candidate: NarrativeCandidate; facts: GroundedNarrativeFacts }> = [];

    for (const candidate of candidates) {
      const existing = store.getDispatchByKey(candidate.dispatchKey);
      if (existing && existing.status === "completed") {
        cachedCount += 1;
        dispatches.push(existing);
        continue;
      }
      const facts = buildGroundedFacts(snapshot, candidate, lore);
      toGenerate.push({ candidate, facts });
    }

    if (toGenerate.length > 0) {
      fs.mkdirSync(path.resolve(options.assetsDir), { recursive: true });
    }

    const pendingWrites: Array<Omit<StoredDispatch, "id">> = [];

    await runWithConcurrency(toGenerate, options.concurrency ?? 2, async ({ candidate, facts }) => {
      try {
        const draft = await options.narrativeProvider.generate(facts);
        let illustrationPath: string | null = null;
        let illustrationProviderName: string | null = null;

        try {
          const illustration = await illustrationProvider.generate({
            dispatchKey: candidate.dispatchKey,
            headline: draft.headline,
            dateline: draft.dateline,
            outletName: draft.outletName,
            category: candidate.category,
            prompt: draft.illustrationPrompt,
            negativePrompts: lore.negativePrompts,
          });
          if (illustration) {
            const filename = `${safeFileStem(candidate.dispatchKey)}.${illustration.extension}`;
            fs.writeFileSync(path.resolve(options.assetsDir, filename), illustration.buffer);
            illustrationPath = filename;
            illustrationProviderName = illustration.providerName;
          }
        } catch {
          // Illustration generation failure does not invalidate the grounded text dispatch.
          illustrationPath = null;
          illustrationProviderName = null;
        }

        pendingWrites.push({
          dispatchKey: candidate.dispatchKey,
          gameId: options.gameId,
          raceId: options.raceId,
          primaryEventKey: candidate.primaryEvent.eventKey,
          relatedEventKeys: candidate.relatedEvents.map((e) => e.eventKey),
          gameTime: candidate.primaryEvent.gameTime,
          gameDateIso: candidate.primaryEvent.gameDateIso,
          category: candidate.category,
          signalScore: candidate.signalScore,
          outletName: draft.outletName,
          headline: draft.headline,
          subheadline: draft.subheadline,
          dateline: draft.dateline,
          bodyMarkdown: draft.bodyMarkdown,
          tags: draft.tags,
          facts,
          providerName: options.narrativeProvider.name,
          modelName: options.narrativeProvider.model,
          illustrationPrompt: draft.illustrationPrompt,
          illustrationPath,
          illustrationProvider: illustrationProviderName,
          status: "completed",
          errorMessage: null,
          createdAtIso,
        });
        generatedCount += 1;
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        pendingWrites.push({
          dispatchKey: candidate.dispatchKey,
          gameId: options.gameId,
          raceId: options.raceId,
          primaryEventKey: candidate.primaryEvent.eventKey,
          relatedEventKeys: candidate.relatedEvents.map((e) => e.eventKey),
          gameTime: candidate.primaryEvent.gameTime,
          gameDateIso: candidate.primaryEvent.gameDateIso,
          category: candidate.category,
          signalScore: candidate.signalScore,
          outletName: candidate.outlet.name,
          headline: `[FAILED] ${candidate.primaryEvent.eventTypeName}`,
          subheadline: candidate.primaryEvent.messageText,
          dateline: candidate.primaryEvent.gameDateIso.slice(0, 10),
          bodyMarkdown: "",
          tags: [candidate.category],
          facts,
          providerName: options.narrativeProvider.name,
          modelName: options.narrativeProvider.model,
          illustrationPrompt: "",
          illustrationPath: null,
          illustrationProvider: null,
          status: "failed",
          errorMessage,
          createdAtIso,
        });
        failedCount += 1;
      }
    });

    if (pendingWrites.length > 0) {
      store.runInTransaction(() => {
        for (const item of pendingWrites) {
          dispatches.push(store.saveDispatch(item));
        }
      });
    }

    dispatches.sort(
      (a, b) => b.gameTime - a.gameTime || b.signalScore - a.signalScore,
    );

    return NarrativeRunResultSchema.parse({
      gameId: options.gameId,
      raceId: options.raceId,
      candidateCount: candidates.length,
      generatedCount,
      cachedCount,
      failedCount,
      dispatches,
    });
  } finally {
    store.close();
  }
}
