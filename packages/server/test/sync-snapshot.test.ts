import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { auroraTimeToIso } from "@aurora4x/shared";
import { afterEach, describe, expect, it } from "vitest";
import { ChronicleStore } from "../src/sync/chronicle-store.js";
import { syncCampaign } from "../src/sync/sync-engine.js";
import { advanceSyntheticTurn, createSyntheticAuroraDb } from "./fixtures/synthetic-aurora-db.js";

describe("Layer 1 sync engine & chronicle persistence", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it("converts Aurora timestamps and computes hull tonnage deterministically", () => {
    expect(auroraTimeToIso(2000, 0)).toBe("2000-01-01T00:00:00.000Z");
    expect(auroraTimeToIso(2000, 86400)).toBe("2000-01-02T00:00:00.000Z");
  });

  it("persists snapshots, filters high-signal milestones, stays idempotent on repeat sync, and diffs new turns", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aurora4x-sync-"));
    tempDirs.push(dir);
    const auroraPath = path.join(dir, "AuroraDB.db");
    const chroniclePath = path.join(dir, "chronicle.db");
    createSyntheticAuroraDb(auroraPath);

    // Turn 1 sync
    const first = syncCampaign({
      auroraDbPath: auroraPath,
      chronicleDbPath: chroniclePath,
      gameId: 161,
      raceId: 909,
      capturedAtIso: "2026-12-09T18:00:00.000Z",
    });

    expect(first.isDuplicateTurn).toBe(false);
    expect(first.newMilestonesCount).toBe(2); // EventType 2 & 60 (noise 382 & 372 filtered)
    expect(first.wealthPointsSynced).toBe(2);
    expect(first.totals.totalFleetTonnage).toBe(Math.round(60.5 * 50));

    // Repeat same-turn sync must be idempotent
    const repeat = syncCampaign({
      auroraDbPath: auroraPath,
      chronicleDbPath: chroniclePath,
      gameId: 161,
      raceId: 909,
      capturedAtIso: "2026-12-09T18:05:00.000Z",
    });

    expect(repeat.isDuplicateTurn).toBe(true);
    expect(repeat.snapshotId).toBe(first.snapshotId);
    expect(repeat.newMilestonesCount).toBe(0);
    expect(repeat.totalMilestonesCount).toBe(2);

    // Advance turn & sync again -> generates snapshot-diff milestones
    advanceSyntheticTurn(auroraPath);
    const second = syncCampaign({
      auroraDbPath: auroraPath,
      chronicleDbPath: chroniclePath,
      gameId: 161,
      raceId: 909,
      capturedAtIso: "2026-12-09T18:10:00.000Z",
    });

    expect(second.isDuplicateTurn).toBe(false);
    expect(second.snapshotId).not.toBe(first.snapshotId);
    expect(second.newMilestonesCount).toBe(4); // Luna colony, IMS Pioneer ship, Alpha Centauri, Archon Collective
    expect(second.totalMilestonesCount).toBe(6);

    const store = new ChronicleStore(chroniclePath);
    try {
      const timeline = store.listSnapshotTimeline(161, 909);
      expect(timeline.map((t) => t.gameTime)).toEqual([100000, 200000]);

      const milestones = store.listMilestones(161, 909);
      expect(milestones[0]?.category).toBe("first_contact");

      const wealth = store.getWealthHistory(161, 909);
      expect(wealth.map((w) => w.wealthAmount)).toEqual([12000, 15000, 18500]);

      const latest = store.getLatestSnapshot(161, 909);
      expect(latest?.colonies).toHaveLength(2);
    } finally {
      store.close();
    }
  });
});
