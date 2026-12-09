import { SyncResultSchema, type SyncResult } from "@aurora4x/shared";
import {
  extractEmpireSnapshot,
  extractPlayerGameLog,
  extractWealthHistory,
  openAuroraReadOnly,
} from "./aurora-reader.js";
import { ChronicleStore } from "./chronicle-store.js";
import { classifyGameLogEvents, diffSnapshotsForMilestones } from "./milestones.js";

export interface SyncCampaignOptions {
  auroraDbPath: string;
  chronicleDbPath: string;
  gameId: number;
  raceId: number;
  minSignalScore?: number;
  capturedAtIso?: string;
}

export function syncCampaign(options: SyncCampaignOptions): SyncResult {
  const auroraDb = openAuroraReadOnly(options.auroraDbPath);
  const store = new ChronicleStore(options.chronicleDbPath);

  try {
    const snapshot = extractEmpireSnapshot(
      auroraDb,
      { gameId: options.gameId, raceId: options.raceId },
      options.capturedAtIso,
    );

    const wealthPoints = extractWealthHistory(auroraDb, {
      gameId: options.gameId,
      raceId: options.raceId,
      startYear: snapshot.anchor.startYear,
    });

    const rawLogs = extractPlayerGameLog(auroraDb, {
      gameId: options.gameId,
      raceId: options.raceId,
      startYear: snapshot.anchor.startYear,
    });

    const logMilestones = classifyGameLogEvents(
      rawLogs,
      options.minSignalScore !== undefined
        ? { minSignalScore: options.minSignalScore }
        : {},
    );

    const previousSnapshot = store.getLatestSnapshot(options.gameId, options.raceId);
    const diffMilestones = diffSnapshotsForMilestones(previousSnapshot, snapshot);

    const result = store.runInTransaction(() => {
      store.upsertCampaign(snapshot);
      const { snapshotId, isDuplicateTurn } = store.saveSnapshot(snapshot);
      const newMilestonesCount = store.insertMilestones([...logMilestones, ...diffMilestones]);
      const wealthPointsSynced = store.upsertWealthHistory(
        options.gameId,
        options.raceId,
        wealthPoints,
      );
      const totalMilestonesCount = store.countMilestones(options.gameId, options.raceId);

      return {
        snapshotId,
        isDuplicateTurn,
        gameId: snapshot.anchor.gameId,
        raceId: snapshot.anchor.raceId,
        gameTime: snapshot.anchor.gameTime,
        gameDateIso: snapshot.anchor.gameDateIso,
        newMilestonesCount,
        totalMilestonesCount,
        wealthPointsSynced,
        totals: snapshot.totals,
      };
    });

    return SyncResultSchema.parse(result);
  } finally {
    auroraDb.close();
    store.close();
  }
}
