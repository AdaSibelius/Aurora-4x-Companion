import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  extractEmpireSnapshot,
  extractPlayerGameLog,
  extractWealthHistory,
  listPlayerCampaigns,
  openAuroraReadOnly,
} from "../src/sync/aurora-reader.js";
import { createSyntheticAuroraDb } from "./fixtures/synthetic-aurora-db.js";

describe("Layer 1 Fog-of-War & spoiler isolation", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  function setupDb(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aurora4x-fow-"));
    tempDirs.push(dir);
    const dbPath = path.join(dir, "synthetic-aurora.db");
    createSyntheticAuroraDb(dbPath);
    return dbPath;
  }

  it("lists only player (NPR=0) campaigns and blocks extracting NPR races", () => {
    const db = openAuroraReadOnly(setupDb());
    try {
      const campaigns = listPlayerCampaigns(db);
      expect(campaigns.map((c) => `${c.gameId}:${c.raceId}`)).toEqual(["161:909", "999:9901"]);
      expect(campaigns.some((c) => c.raceId === 950 || c.raceId === 951)).toBe(false);

      expect(() => extractEmpireSnapshot(db, { gameId: 161, raceId: 950 })).toThrow(/NPR=0/i);
    } finally {
      db.close();
    }
  });

  it("excludes unsurveyed systems, hidden jump points, unsurveyed body minerals, and uncontacted NPRs", () => {
    const db = openAuroraReadOnly(setupDb());
    try {
      const snapshot = extractEmpireSnapshot(db, { gameId: 161, raceId: 909 });

      // Systems: only Sol (SystemID=1), never Secret Home / Hidden Nebula (SystemID=2)
      expect(snapshot.systems.map((s) => s.systemId)).toEqual([1]);
      expect(snapshot.systems[0]?.knownJumpPointsCount).toBe(1); // Hide=1 and Charted=0/Explored=0 excluded
      expect(snapshot.systems[0]?.gravSurveyedLocationsCount).toBe(0);

      // Minerals: ONLY Earth (10), NEVER Unsurveyed Titan (11 in FCT_SystemBodyName!) or Hidden Prime (20)
      expect(snapshot.surveyedMineralBodies.map((b) => b.systemBodyId)).toEqual([10]);
      expect(snapshot.surveyedMineralBodies[0]?.minerals).toEqual([
        { materialId: 1, name: "Duranium", amount: 50000, accessibility: 0.9 },
      ]);

      // Colonies & Ships: only player race 909 and Destroyed=0
      expect(snapshot.colonies.map((c) => c.populationId)).toEqual([52443]);
      expect(snapshot.colonies[0]?.installations).toEqual({
        Mine: 120,
        "Research Facility": 14,
      });
      expect(snapshot.ships.map((s) => s.shipId)).toEqual([101]);

      // Techs & Scientists: CommandType=7 join, specialty match, idle labs, queue
      expect(snapshot.totals.researchedTechCount).toBe(2);
      expect(snapshot.researchProjects[0]?.scientistName).toBe("Dr. Elena Vance");
      expect(snapshot.researchProjects[0]?.specialtyMatch).toBe(true);
      expect(snapshot.researchProjects[0]?.scientistResearchBonus).toBe(1.25);
      expect(snapshot.researchSummary.totalLabs).toBe(14);
      expect(snapshot.researchSummary.activeLabs).toBe(10);
      expect(snapshot.researchSummary.idleLabs).toBe(4);
      expect(snapshot.researchSummary.queuedProjects).toHaveLength(1);

      // Mineral Economy & Runway
      const duranium = snapshot.mineralEconomy.find((m) => m.name === "Duranium");
      expect(duranium?.annualIncome).toBe(5000);
      expect(duranium?.annualBurn).toBe(8000);
      expect(duranium?.netAnnualFlow).toBe(-3000);
      expect(duranium?.runwayYears).toBe(6.7);
      expect(duranium?.surveyedReserves).toBe(50000); // Unsurveyed Titan's 999999 NOT leaked!

      // Production & Civilian Economy
      expect(snapshot.productionPipeline.industrialProjects).toHaveLength(1);
      expect(snapshot.productionPipeline.shipyards).toHaveLength(1);
      expect(snapshot.productionPipeline.shipyardTasks).toHaveLength(1);
      expect(snapshot.civilianEconomy.shippingLines[0]?.lineName).toBe("Aurelius Freight Group");
      expect(snapshot.civilianEconomy.recentTripsCount).toBe(1);
      expect(snapshot.civilianEconomy.installationContracts).toHaveLength(1);

      // Alien Intel: ONLY contacted race 951 (via FCT_AlienRace), never uncontacted 950
      expect(snapshot.knownAlienRaces).toHaveLength(1);
      expect(snapshot.knownAlienRaces[0]?.alienRaceId).toBe(951);
      expect(snapshot.knownAlienRaces[0]?.knownClassesCount).toBe(1);
      expect(snapshot.knownAlienRaces[0]?.knownShipsCount).toBe(1);
    } finally {
      db.close();
    }
  });

  it("filters FCT_GameLog and FCT_WealthHistory strictly by GameID, RaceID, and SMOnly=0", () => {
    const db = openAuroraReadOnly(setupDb());
    try {
      const logs = extractPlayerGameLog(db, { gameId: 161, raceId: 909, startYear: 2000 });
      expect(logs.map((l) => l.incrementId)).toEqual([1, 2, 3, 4]);
      expect(logs.some((l) => /SM-only|NPR Secret|Other game/i.test(l.messageText))).toBe(false);

      const wealth = extractWealthHistory(db, { gameId: 161, raceId: 909, startYear: 2000 });
      expect(wealth.map((w) => w.wealthAmount)).toEqual([12000, 15000]);
    } finally {
      db.close();
    }
  });
});
