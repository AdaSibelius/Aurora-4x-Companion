import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { GroundedNarrativeFacts, MilestoneEvent } from "@aurora4x/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultLoreProfile, loadLoreProfile } from "../src/narrative/lore-config.js";
import { generateDispatches } from "../src/narrative/pipeline.js";
import {
  MockIllustrationProvider,
  MockNarrativeProvider,
  OllamaNarrativeProvider,
  OpenAICompatibleNarrativeProvider,
  OpenAIImageProvider,
  type FetchLike,
  type NarrativeProvider,
} from "../src/narrative/providers.js";
import { selectNarrativeCandidates } from "../src/narrative/selector.js";
import { ChronicleStore } from "../src/sync/chronicle-store.js";
import { syncCampaign } from "../src/sync/sync-engine.js";
import { createSyntheticAuroraDb } from "./fixtures/synthetic-aurora-db.js";

function makeMilestone(overrides: Partial<MilestoneEvent>): MilestoneEvent {
  return {
    eventKey: "log:161:909:abc",
    gameId: 161,
    raceId: 909,
    incrementId: 1,
    gameTime: 100_000,
    gameDateIso: "2000-01-02T03:46:40.000Z",
    eventTypeId: 141,
    eventTypeName: "New Mineral Deposit",
    category: "discovery",
    signalScore: 60,
    systemId: 1,
    systemName: "Sol",
    populationId: null,
    messageText: "Duranium discovered on Comet 1",
    factPayload: { source: "FCT_GameLog" },
    ...overrides,
  };
}

describe("Layer 2 narrative & illustration pipeline", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  function createTempDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aurora4x-l2-"));
    tempDirs.push(dir);
    return dir;
  }

  it("loads LORE_STYLE.md defaults for _TBD_ fields and overrides when populated", () => {
    const dir = createTempDir();
    const tbdPath = path.join(dir, "LORE_TBD.md");
    fs.writeFileSync(
      tbdPath,
      `# LORE\n- **Empire Name:** _TBD_\n- **Government / Cultural Voice:** _TBD_\n`,
      "utf8",
    );

    const fallback = loadLoreProfile(tbdPath, "Directorate");
    expect(fallback.empireName).toBe("Directorate");
    expect(fallback.outlets).toHaveLength(3);

    const customPath = path.join(dir, "LORE_CUSTOM.md");
    fs.writeFileSync(
      customPath,
      `# LORE
- **Empire Name:** Sol Directorate
- **Government / Cultural Voice:** Sober admiralty technocracy
- **Linguistic Register:** Formal broadsheet prose
| Outlet Name | Perspective / Beat | Typical Format |
| :--- | :--- | :--- |
| The Sol Ledger | State policy & research | Broadsheet report |
| Fleet Telemetry Bulletin | Ship commissioning & survey | Naval wire |
- **Medium & Aesthetic:** Archival gouache plate
- **Negative Prompts / Exclusions:** No neon clutter
`,
      "utf8",
    );

    const custom = loadLoreProfile(customPath, "Fallback");
    expect(custom.empireName).toBe("Sol Directorate");
    expect(custom.politicalTone).toBe("Sober admiralty technocracy");
    expect(custom.outlets.map((o) => o.name)).toEqual(["The Sol Ledger", "Fleet Telemetry Bulletin"]);
    expect(custom.artDirection).toBe("Archival gouache plate");
    expect(custom.negativePrompts).toBe("No neon clutter");
  });

  it("clusters burst mineral discoveries within 90 days and filters covered event keys", () => {
    const profile = defaultLoreProfile("Directorate");
    const milestones: MilestoneEvent[] = [
      makeMilestone({ eventKey: "m1", gameTime: 1_000_000, messageText: "Deposit A" }),
      makeMilestone({ eventKey: "m2", gameTime: 2_000_000, messageText: "Deposit B" }),
      makeMilestone({ eventKey: "m3", gameTime: 15_000_000, messageText: "Deposit C" }),
      makeMilestone({
        eventKey: "ship1",
        eventTypeId: 2,
        eventTypeName: "Ship Construction",
        category: "ship_commissioning",
        signalScore: 75,
        gameTime: 3_000_000,
        messageText: "IMS Discovery built at Earth",
      }),
    ];

    const candidates = selectNarrativeCandidates(milestones, new Set(["m3"]), profile);
    expect(candidates).toHaveLength(2);
    expect(candidates[0]?.primaryEvent.eventKey).toBe("ship1");
    expect(candidates[1]?.primaryEvent.eventKey).toBe("m2");
    expect(candidates[1]?.relatedEvents.map((e) => e.eventKey)).toEqual(["m1"]);
  });

  it("generates grounded dispatches + SVG plates and serves repeats from cache", async () => {
    const dir = createTempDir();
    const auroraPath = path.join(dir, "AuroraDB.db");
    const chroniclePath = path.join(dir, "chronicle.db");
    const assetsDir = path.join(dir, "assets", "generated");
    createSyntheticAuroraDb(auroraPath);

    syncCampaign({
      auroraDbPath: auroraPath,
      chronicleDbPath: chroniclePath,
      gameId: 161,
      raceId: 909,
    });

    const baseProvider = new MockNarrativeProvider();
    const generateSpy = vi.fn((facts: GroundedNarrativeFacts) => baseProvider.generate(facts));
    const spiedProvider: NarrativeProvider = {
      name: baseProvider.name,
      model: baseProvider.model,
      generate: generateSpy,
    };

    const first = await generateDispatches({
      chronicleDbPath: chroniclePath,
      assetsDir,
      gameId: 161,
      raceId: 909,
      narrativeProvider: spiedProvider,
      illustrationProvider: new MockIllustrationProvider(),
      nowIso: "2026-12-09T19:20:00.000Z",
    });

    expect(first.candidateCount).toBe(2);
    expect(first.generatedCount).toBe(2);
    expect(first.cachedCount).toBe(0);
    expect(first.failedCount).toBe(0);
    expect(generateSpy).toHaveBeenCalledTimes(2);

    for (const dispatch of first.dispatches) {
      expect(dispatch.status).toBe("completed");
      expect(dispatch.illustrationPath).toBeTruthy();
      const svgPath = path.join(assetsDir, dispatch.illustrationPath ?? "");
      expect(fs.existsSync(svgPath)).toBe(true);
      expect(fs.readFileSync(svgPath, "utf8")).toContain("<svg");
    }

    // Second run must hit chronicle.db cache with 0 provider calls
    const second = await generateDispatches({
      chronicleDbPath: chroniclePath,
      assetsDir,
      gameId: 161,
      raceId: 909,
      narrativeProvider: spiedProvider,
      illustrationProvider: new MockIllustrationProvider(),
    });

    expect(second.candidateCount).toBe(2);
    expect(second.generatedCount).toBe(0);
    expect(second.cachedCount).toBe(2);
    expect(generateSpy).toHaveBeenCalledTimes(2);
  });

  it("isolates failing candidates without aborting healthy dispatches", async () => {
    const dir = createTempDir();
    const auroraPath = path.join(dir, "AuroraDB.db");
    const chroniclePath = path.join(dir, "chronicle.db");
    const assetsDir = path.join(dir, "assets");
    createSyntheticAuroraDb(auroraPath);

    syncCampaign({
      auroraDbPath: auroraPath,
      chronicleDbPath: chroniclePath,
      gameId: 161,
      raceId: 909,
    });

    const mock = new MockNarrativeProvider();
    let callCount = 0;
    const flakyProvider: NarrativeProvider = {
      name: "flaky",
      model: "flaky-v1",
      async generate(facts) {
        callCount += 1;
        if (callCount === 1) {
          throw new Error("Simulated timeout");
        }
        return mock.generate(facts);
      },
    };

    const result = await generateDispatches({
      chronicleDbPath: chroniclePath,
      assetsDir,
      gameId: 161,
      raceId: 909,
      narrativeProvider: flakyProvider,
      concurrency: 1,
    });

    expect(result.generatedCount).toBe(1);
    expect(result.failedCount).toBe(1);

    const store = new ChronicleStore(chroniclePath);
    try {
      const failed = store.listDispatches(161, 909, { status: "failed" });
      expect(failed).toHaveLength(1);
      expect(failed[0]?.errorMessage).toContain("Simulated timeout");
    } finally {
      store.close();
    }
  });

  it("validates Ollama, OpenAI-compatible, and OpenAI image provider responses with mocked fetch", async () => {
    const validDraftJson = JSON.stringify({
      headline: "IMS Discovery Commissioned",
      subheadline: "Survey fleet expands",
      dateline: "SOL — 2000-01-01",
      outletName: "Naval & Survey Gazette",
      bodyMarkdown: "IMS Discovery entered service in Sol.",
      citedFacts: ["event:1"],
      illustrationPrompt: "Archival survey ship silhouette",
      tags: ["ship_commissioning"],
    });

    const sampleFacts: GroundedNarrativeFacts = {
      campaign: {
        gameId: 161,
        raceId: 909,
        gameName: "The Unseen World",
        raceName: "DIR",
        raceTitle: "Directorate",
        currentDateIso: "2000-01-02T00:00:00.000Z",
      },
      empireContext: {
        knownSystemCount: 1,
        colonyCount: 1,
        totalPopulationMillions: 1100,
        activeShipCount: 1,
        totalFleetTonnage: 3025,
        researchedTechCount: 2,
        knownAlienRaceCount: 0,
      },
      outlet: {
        name: "Naval & Survey Gazette",
        beat: "Naval",
        formatHint: "Report",
      },
      primaryEvent: makeMilestone({ eventKey: "e1", category: "ship_commissioning", eventTypeId: 2 }),
      relatedEvents: [],
      lore: {
        politicalTone: "Sober",
        linguisticRegister: "Formal",
        artDirection: "Archival",
        negativePrompts: "None",
      },
      groundingRules: ["Only cite verified facts."],
    };

    const ollamaFetch: FetchLike = async () =>
      new Response(JSON.stringify({ message: { content: validDraftJson } }), { status: 200 });
    const ollama = new OllamaNarrativeProvider({ model: "llama3.1", fetchImpl: ollamaFetch });
    const ollamaDraft = await ollama.generate(sampleFacts);
    expect(ollamaDraft.headline).toBe("IMS Discovery Commissioned");

    const badOllamaFetch: FetchLike = async () =>
      new Response(JSON.stringify({ message: { content: "{bad json" } }), { status: 200 });
    const badOllama = new OllamaNarrativeProvider({ model: "llama3.1", fetchImpl: badOllamaFetch });
    await expect(badOllama.generate(sampleFacts)).rejects.toThrow();

    const openaiFetch: FetchLike = async () =>
      new Response(
        JSON.stringify({ choices: [{ message: { content: `\`\`\`json\n${validDraftJson}\n\`\`\`` } }] }),
        { status: 200 },
      );
    const openai = new OpenAICompatibleNarrativeProvider({
      apiKey: "test-key",
      model: "gpt-4o-mini",
      fetchImpl: openaiFetch,
    });
    const openaiDraft = await openai.generate(sampleFacts);
    expect(openaiDraft.outletName).toBe("Naval & Survey Gazette");

    const pngHeader = Buffer.from([137, 80, 78, 71]).toString("base64");
    const imageFetch: FetchLike = async () =>
      new Response(JSON.stringify({ data: [{ b64_json: pngHeader }] }), { status: 200 });
    const imageProvider = new OpenAIImageProvider({ apiKey: "test-key", fetchImpl: imageFetch });
    const img = await imageProvider.generate({
      dispatchKey: "d1",
      headline: "Test",
      dateline: "SOL",
      outletName: "Gazette",
      category: "ship_commissioning",
      prompt: "Archival ship",
      negativePrompts: "None",
    });
    expect(img.extension).toBe("png");
    expect(img.buffer.subarray(0, 4)).toEqual(Buffer.from([137, 80, 78, 71]));
  });
});
