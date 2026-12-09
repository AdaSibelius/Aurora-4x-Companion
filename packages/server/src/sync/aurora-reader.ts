import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  CampaignSummarySchema,
  EmpireSnapshotSchema,
  MINERAL_BY_ID,
  MINERAL_NAMES,
  WealthHistoryPointSchema,
  addMineralStockpiles,
  auroraTimeToIso,
  emptyMineralStockpile,
  type CampaignSummary,
  type CivilianEconomy,
  type ColonistFlowSnapshot,
  type ColonySnapshot,
  type EmpireSnapshot,
  type FleetSnapshot,
  type IndustrialProjectSnapshot,
  type InstallationContractSnapshot,
  type KnownAlienRace,
  type KnownSystem,
  type MineralDeposit,
  type MineralEconomyRow,
  type ProductionPipeline,
  type QueuedResearch,
  type ResearchProjectSnapshot,
  type ResearchSummary,
  type ShipSnapshot,
  type ShippingLineSnapshot,
  type ShipyardSnapshot,
  type ShipyardTaskSnapshot,
  type SurveyedMineralBody,
  type WealthHistoryPoint,
} from "@aurora4x/shared";

export interface RawGameLogRow {
  incrementId: number;
  gameId: number;
  raceId: number;
  gameTime: number;
  gameDateIso: string;
  eventTypeId: number;
  eventTypeName: string;
  systemId: number | null;
  systemName: string | null;
  populationId: number | null;
  messageText: string;
}

type SqlRow = Record<string, unknown>;

function toBool(value: unknown): boolean {
  return value === 1 || value === true || value === "1" || value === "true";
}

function toNum(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function toInt(value: unknown, fallback = 0): number {
  return Math.trunc(toNum(value, fallback));
}

function toNullableInt(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value === 0) {
    return null;
  }
  return Math.trunc(value);
}

function toStr(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function openAuroraReadOnly(dbPath: string): DatabaseSync {
  const resolved = path.resolve(dbPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`AuroraDB file not found: ${resolved}`);
  }
  const uri = `file:${encodeURI(resolved)}?mode=ro`;
  const db = new DatabaseSync(uri, { readOnly: true });
  db.exec("PRAGMA query_only = ON;");
  return db;
}

export function listPlayerCampaigns(db: DatabaseSync): CampaignSummary[] {
  const rows = db
    .prepare(
      `
      SELECT
        g.GameID,
        g.GameName,
        g.StartYear,
        g.GameTime,
        g.LastViewed,
        r.RaceID,
        r.RaceName,
        r.RaceTitle
      FROM FCT_Game g
      JOIN FCT_Race r ON r.GameID = g.GameID
      WHERE r.NPR = 0
      ORDER BY g.LastViewed DESC, g.GameID ASC, r.RaceID ASC
    `,
    )
    .all() as SqlRow[];

  return rows.map((row) => {
    const startYear = toInt(row.StartYear, 2000);
    const gameTime = toNum(row.GameTime, 0);
    return CampaignSummarySchema.parse({
      gameId: toInt(row.GameID),
      gameName: toStr(row.GameName, `Game ${toInt(row.GameID)}`),
      startYear,
      gameTime,
      gameDateIso: auroraTimeToIso(startYear, gameTime),
      raceId: toInt(row.RaceID),
      raceName: toStr(row.RaceName, `Race ${toInt(row.RaceID)}`),
      raceTitle: toStr(row.RaceTitle, toStr(row.RaceName, `Race ${toInt(row.RaceID)}`)),
      lastViewed: toBool(row.LastViewed),
    });
  });
}

export function extractEmpireSnapshot(
  db: DatabaseSync,
  target: { gameId: number; raceId: number },
  capturedAtIso = new Date().toISOString(),
): EmpireSnapshot {
  const anchorRow = db
    .prepare(
      `
      SELECT
        g.GameID,
        g.GameName,
        g.StartYear,
        g.GameTime,
        r.RaceID,
        r.RaceName,
        r.RaceTitle,
        r.WealthPoints,
        r.AnnualWealth
      FROM FCT_Game g
      JOIN FCT_Race r ON r.GameID = g.GameID
      WHERE g.GameID = ? AND r.RaceID = ? AND r.NPR = 0
    `,
    )
    .get(target.gameId, target.raceId) as SqlRow | undefined;

  if (!anchorRow) {
    throw new Error(
      `Player race not found or blocked (gameId=${target.gameId}, raceId=${target.raceId}, requires NPR=0).`,
    );
  }

  const startYear = toInt(anchorRow.StartYear, 2000);
  const gameTime = toNum(anchorRow.GameTime, 0);

  const systemRows = db
    .prepare(
      `
      SELECT
        rss.SystemID,
        rss.Name,
        rss.Discovered,
        rss.DiscoveredTime,
        rss.SurveyDone,
        rss.GeoSurveyDefaultDone,
        rss.Xcor,
        rss.Ycor,
        (
          SELECT COUNT(*)
          FROM FCT_Star st
          WHERE st.GameID = rss.GameID AND st.SystemID = rss.SystemID
        ) AS starsCount,
        (
          SELECT COUNT(*)
          FROM FCT_RaceJumpPointSurvey jps
          JOIN FCT_JumpPoint jp
            ON jp.WarpPointID = jps.WarpPointID AND jp.GameID = jps.GameID
          WHERE jps.GameID = rss.GameID
            AND jps.RaceID = rss.RaceID
            AND COALESCE(jps.Hide, 0) = 0
            AND (COALESCE(jps.Charted, 0) = 1 OR COALESCE(jps.Explored, 0) = 1)
            AND jp.SystemID = rss.SystemID
        ) AS knownJumpPointsCount,
        (
          SELECT COUNT(*)
          FROM FCT_RaceSurveyLocation rsl
          WHERE rsl.GameID = rss.GameID
            AND rsl.RaceID = rss.RaceID
            AND rsl.SystemID = rss.SystemID
        ) AS gravSurveyedLocationsCount,
        (
          SELECT COUNT(*)
          FROM FCT_SystemBodySurveys sbs
          JOIN FCT_SystemBody sb
            ON sb.SystemBodyID = sbs.SystemBodyID AND sb.GameID = sbs.GameID
          WHERE sbs.GameID = rss.GameID
            AND sbs.RaceID = rss.RaceID
            AND sb.SystemID = rss.SystemID
        ) AS surveyedBodiesCount,
        (
          SELECT COUNT(*)
          FROM FCT_SystemBody sb
          WHERE sb.GameID = rss.GameID AND sb.SystemID = rss.SystemID
        ) AS totalKnownBodiesCount
      FROM FCT_RaceSysSurvey rss
      WHERE rss.GameID = ? AND rss.RaceID = ?
      ORDER BY rss.DiscoveredTime ASC, rss.SystemID ASC
    `,
    )
    .all(target.gameId, target.raceId) as SqlRow[];

  const systems: KnownSystem[] = systemRows.map((row) => ({
    systemId: toInt(row.SystemID),
    name: toStr(row.Name, `System ${toInt(row.SystemID)}`),
    discoveredDate: toStr(row.Discovered),
    discoveredTime: toNum(row.DiscoveredTime),
    gravSurveyDone: toBool(row.SurveyDone),
    geoSurveyDefaultDone: toBool(row.GeoSurveyDefaultDone),
    x: toNum(row.Xcor),
    y: toNum(row.Ycor),
    starsCount: toInt(row.starsCount),
    knownJumpPointsCount: toInt(row.knownJumpPointsCount),
    gravSurveyedLocationsCount: toInt(row.gravSurveyedLocationsCount),
    surveyedBodiesCount: toInt(row.surveyedBodiesCount),
    totalKnownBodiesCount: toInt(row.totalKnownBodiesCount),
  }));

  const surveyedCountRow = db
    .prepare(
      `
      SELECT COUNT(*) AS cnt
      FROM FCT_SystemBodySurveys
      WHERE GameID = ? AND RaceID = ?
    `,
    )
    .get(target.gameId, target.raceId) as SqlRow | undefined;
  const surveyedBodyCount = toInt(surveyedCountRow?.cnt);

  // Strict Fog-of-War: minerals MUST join through FCT_SystemBodySurveys (never FCT_SystemBodyName alone).
  const mineralRows = db
    .prepare(
      `
      SELECT
        sbs.SystemBodyID,
        sb.SystemID,
        rss.Name AS SystemName,
        COALESCE(sbn.Name, sb.Name) AS BodyName,
        sb.OrbitalDistance,
        sb.Radius,
        sb.Gravity,
        sb.SurfaceTemp,
        md.MaterialID,
        md.Amount,
        md.Accessibility
      FROM FCT_SystemBodySurveys sbs
      INNER JOIN FCT_SystemBody sb
        ON sb.SystemBodyID = sbs.SystemBodyID AND sb.GameID = sbs.GameID
      INNER JOIN FCT_RaceSysSurvey rss
        ON rss.SystemID = sb.SystemID AND rss.GameID = sbs.GameID AND rss.RaceID = sbs.RaceID
      INNER JOIN FCT_MineralDeposit md
        ON md.SystemBodyID = sbs.SystemBodyID AND md.GameID = sbs.GameID
      LEFT JOIN FCT_SystemBodyName sbn
        ON sbn.SystemBodyID = sbs.SystemBodyID AND sbn.GameID = sbs.GameID AND sbn.RaceID = sbs.RaceID
      WHERE sbs.GameID = ? AND sbs.RaceID = ?
      ORDER BY sb.SystemID ASC, sb.SystemBodyID ASC, md.MaterialID ASC
    `,
    )
    .all(target.gameId, target.raceId) as SqlRow[];

  const bodiesById = new Map<number, SurveyedMineralBody>();
  for (const row of mineralRows) {
    const bodyId = toInt(row.SystemBodyID);
    const materialId = toInt(row.MaterialID);
    const mineralName = MINERAL_BY_ID[materialId];
    if (!mineralName) {
      continue;
    }

    let body = bodiesById.get(bodyId);
    if (!body) {
      body = {
        systemBodyId: bodyId,
        systemId: toInt(row.SystemID),
        systemName: toStr(row.SystemName, `System ${toInt(row.SystemID)}`),
        name: toStr(row.BodyName, `Body ${bodyId}`).trim() || `Body ${bodyId}`,
        orbitalDistance: toNum(row.OrbitalDistance),
        radiusKm: toNum(row.Radius),
        gravity: toNum(row.Gravity),
        surfaceTempK: toNum(row.SurfaceTemp),
        minerals: [],
      };
      bodiesById.set(bodyId, body);
    }

    const deposit: MineralDeposit = {
      materialId,
      name: mineralName,
      amount: toNum(row.Amount),
      accessibility: toNum(row.Accessibility),
    };
    body.minerals.push(deposit);
  }
  const surveyedMineralBodies = Array.from(bodiesById.values());

  const installationRows = db
    .prepare(
      `
      SELECT
        pi.PopID,
        d.Name,
        pi.Amount
      FROM FCT_PopulationInstallations pi
      JOIN FCT_Population p
        ON p.PopulationID = pi.PopID AND p.GameID = pi.GameID
      JOIN DIM_PlanetaryInstallation d
        ON d.PlanetaryInstallationID = pi.PlanetaryInstallationID
      WHERE p.GameID = ? AND p.RaceID = ? AND pi.Amount > 0
      ORDER BY d.Name ASC
    `,
    )
    .all(target.gameId, target.raceId) as SqlRow[];

  const installationsByPopId = new Map<number, Record<string, number>>();
  for (const row of installationRows) {
    const popId = toInt(row.PopID);
    const name = toStr(row.Name);
    if (!name) {
      continue;
    }
    let map = installationsByPopId.get(popId);
    if (!map) {
      map = {};
      installationsByPopId.set(popId, map);
    }
    map[name] = (map[name] ?? 0) + toNum(row.Amount);
  }

  const colonyRows = db
    .prepare(
      `
      SELECT
        p.PopulationID,
        p.SystemID,
        COALESCE(rss.Name, 'Unknown') AS SystemName,
        p.SystemBodyID,
        COALESCE(sbn.Name, sb.Name, p.PopName) AS BodyName,
        p.PopName,
        p.Capital,
        p.Population,
        p.Efficiency,
        p.UnrestPoints,
        p.FuelStockpile,
        p.MaintenanceStockpile,
        p.Duranium,
        p.Neutronium,
        p.Corbomite,
        p.Tritanium,
        p.Boronide,
        p.Mercassium,
        p.Vendarite,
        p.Sorium,
        p.Uridium,
        p.Corundium,
        p.Gallicite
      FROM FCT_Population p
      LEFT JOIN FCT_RaceSysSurvey rss
        ON rss.SystemID = p.SystemID AND rss.GameID = p.GameID AND rss.RaceID = p.RaceID
      LEFT JOIN FCT_SystemBody sb
        ON sb.SystemBodyID = p.SystemBodyID AND sb.GameID = p.GameID
      LEFT JOIN FCT_SystemBodyName sbn
        ON sbn.SystemBodyID = p.SystemBodyID AND sbn.GameID = p.GameID AND sbn.RaceID = p.RaceID
      WHERE p.GameID = ? AND p.RaceID = ?
      ORDER BY p.Capital DESC, p.Population DESC, p.PopulationID ASC
    `,
    )
    .all(target.gameId, target.raceId) as SqlRow[];

  const colonies: ColonySnapshot[] = colonyRows.map((row) => {
    const populationId = toInt(row.PopulationID);
    const minerals = emptyMineralStockpile();
    for (const mineralName of MINERAL_NAMES) {
      minerals[mineralName] = toNum(row[mineralName]);
    }
    return {
      populationId,
      systemId: toInt(row.SystemID),
      systemName: toStr(row.SystemName, "Unknown"),
      systemBodyId: toInt(row.SystemBodyID),
      bodyName: toStr(row.BodyName, toStr(row.PopName, `Body ${toInt(row.SystemBodyID)}`)),
      name: toStr(row.PopName, `Colony ${populationId}`),
      isCapital: toBool(row.Capital),
      populationMillions: toNum(row.Population),
      efficiency: toNum(row.Efficiency, 1),
      unrestPoints: toNum(row.UnrestPoints),
      fuelStockpile: toNum(row.FuelStockpile),
      maintenanceStockpile: toNum(row.MaintenanceStockpile),
      minerals,
      installations: installationsByPopId.get(populationId) ?? {},
    };
  });

  const shipRows = db
    .prepare(
      `
      SELECT
        sh.ShipID,
        sh.ShipName,
        sh.ShipClassID,
        sc.ClassName,
        COALESCE(hd.Description, 'Unknown') AS HullDesc,
        COALESCE(hd.HullAbbr, '') AS HullAbbr,
        sc.Size,
        sc.MaxSpeed,
        sc.Commercial,
        sh.Constructed,
        sh.FleetID,
        COALESCE(fl.FleetName, 'Unassigned') AS FleetName,
        COALESCE(fl.SystemID, 0) AS SystemID,
        COALESCE(rss.Name, 'Unknown') AS SystemName,
        sh.Fuel,
        sh.CurrentCrew,
        sc.Crew AS DesignCrew,
        sh.CrewMorale
      FROM FCT_Ship sh
      JOIN FCT_ShipClass sc
        ON sc.ShipClassID = sh.ShipClassID AND sc.GameID = sh.GameID
      LEFT JOIN FCT_HullDescription hd
        ON hd.HullDescriptionID = sc.HullDescriptionID
      LEFT JOIN FCT_Fleet fl
        ON fl.FleetID = sh.FleetID AND fl.GameID = sh.GameID
      LEFT JOIN FCT_RaceSysSurvey rss
        ON rss.SystemID = fl.SystemID AND rss.GameID = fl.GameID AND rss.RaceID = sh.RaceID
      WHERE sh.GameID = ? AND sh.RaceID = ? AND COALESCE(sh.Destroyed, 0) = 0
      ORDER BY sh.Constructed ASC, sh.ShipID ASC
    `,
    )
    .all(target.gameId, target.raceId) as SqlRow[];

  const ships: ShipSnapshot[] = shipRows.map((row) => {
    const sizeHs = toNum(row.Size);
    const constructedTime = toNum(row.Constructed);
    return {
      shipId: toInt(row.ShipID),
      shipName: toStr(row.ShipName, `Ship ${toInt(row.ShipID)}`),
      shipClassId: toInt(row.ShipClassID),
      className: toStr(row.ClassName, `Class ${toInt(row.ShipClassID)}`),
      hullDescription: toStr(row.HullDesc, "Unknown"),
      hullAbbr: toStr(row.HullAbbr),
      sizeHs,
      tonnage: Math.round(sizeHs * 50),
      maxSpeed: toNum(row.MaxSpeed),
      isCommercial: toBool(row.Commercial),
      constructedTime,
      constructedDateIso: auroraTimeToIso(startYear, constructedTime),
      fleetId: toInt(row.FleetID),
      fleetName: toStr(row.FleetName, "Unassigned"),
      systemId: toInt(row.SystemID),
      systemName: toStr(row.SystemName, "Unknown"),
      fuel: toNum(row.Fuel),
      currentCrew: toInt(row.CurrentCrew),
      designCrew: toInt(row.DesignCrew),
      crewMorale: toNum(row.CrewMorale),
    };
  });

  const fleetStats = new Map<number, { shipCount: number; totalTonnage: number }>();
  for (const ship of ships) {
    const existing = fleetStats.get(ship.fleetId) ?? { shipCount: 0, totalTonnage: 0 };
    existing.shipCount += 1;
    existing.totalTonnage += ship.tonnage;
    fleetStats.set(ship.fleetId, existing);
  }

  const fleetRows = db
    .prepare(
      `
      SELECT
        fl.FleetID,
        fl.FleetName,
        fl.SystemID,
        COALESCE(rss.Name, 'Unknown') AS SystemName,
        fl.Speed,
        fl.CivilianFunction,
        fl.ShippingLine
      FROM FCT_Fleet fl
      LEFT JOIN FCT_RaceSysSurvey rss
        ON rss.SystemID = fl.SystemID AND rss.GameID = fl.GameID AND rss.RaceID = fl.RaceID
      WHERE fl.GameID = ? AND fl.RaceID = ?
      ORDER BY fl.FleetID ASC
    `,
    )
    .all(target.gameId, target.raceId) as SqlRow[];

  const fleets: FleetSnapshot[] = fleetRows.map((row) => {
    const fleetId = toInt(row.FleetID);
    const stats = fleetStats.get(fleetId) ?? { shipCount: 0, totalTonnage: 0 };
    return {
      fleetId,
      fleetName: toStr(row.FleetName, `Fleet ${fleetId}`),
      systemId: toInt(row.SystemID),
      systemName: toStr(row.SystemName, "Unknown"),
      speed: toNum(row.Speed),
      shipCount: stats.shipCount,
      totalTonnage: stats.totalTonnage,
      isCivilian: toInt(row.CivilianFunction) > 0 || toInt(row.ShippingLine) > 0,
    };
  });

  const researchRows = db
    .prepare(
      `
      SELECT
        rp.ProjectID,
        rp.TechID,
        COALESCE(ts.Name, 'Unknown Tech') AS TechName,
        dt.FieldID AS TechFieldID,
        COALESCE(rf.FieldName, 'General') AS TechFieldName,
        rp.PopulationID,
        COALESCE(p.PopName, 'Unknown') AS ColonyName,
        rp.Facilities,
        COALESCE(c.Name, 'Unassigned') AS ScientistName,
        c.ResSpecID AS ScientistSpecFieldID,
        rfSci.FieldName AS ScientistSpecFieldName,
        (
          SELECT cb.BonusValue
          FROM FCT_CommanderBonuses cb
          WHERE cb.GameID = rp.GameID
            AND cb.CommanderID = c.CommanderID
            AND cb.BonusID = 3
          LIMIT 1
        ) AS ScientistResearchBonus,
        rp.ResearchPointsRequired,
        rp.Pause
      FROM FCT_ResearchProject rp
      JOIN FCT_TechSystem ts
        ON ts.TechSystemID = rp.TechID AND ts.GameID IN (0, rp.GameID)
      LEFT JOIN DIM_TechType dt
        ON dt.TechTypeID = ts.TechTypeID
      LEFT JOIN DIM_ResearchField rf
        ON rf.ResearchFieldID = dt.FieldID
      LEFT JOIN FCT_Population p
        ON p.PopulationID = rp.PopulationID AND p.GameID = rp.GameID
      LEFT JOIN FCT_Commander c
        ON c.GameID = rp.GameID
        AND c.RaceID = rp.RaceID
        AND c.CommandType = 7
        AND c.CommandID = rp.ProjectID
        AND COALESCE(c.Deceased, 0) = 0
      LEFT JOIN DIM_ResearchField rfSci
        ON rfSci.ResearchFieldID = c.ResSpecID
      WHERE rp.GameID = ? AND rp.RaceID = ?
      ORDER BY rp.ProjectID ASC
    `,
    )
    .all(target.gameId, target.raceId) as SqlRow[];

  const researchProjects: ResearchProjectSnapshot[] = researchRows.map((row) => {
    const techFieldId = toInt(row.TechFieldID);
    const sciSpecId = toInt(row.ScientistSpecFieldID);
    const scientistSpecField =
      typeof row.ScientistSpecFieldName === "string" ? row.ScientistSpecFieldName : null;
    const bonusRaw = row.ScientistResearchBonus;
    const scientistResearchBonus =
      typeof bonusRaw === "number" && Number.isFinite(bonusRaw) ? bonusRaw : null;

    return {
      projectId: toInt(row.ProjectID),
      techId: toInt(row.TechID),
      techName: toStr(row.TechName, `Tech ${toInt(row.TechID)}`),
      techFieldName: toStr(row.TechFieldName, "General"),
      populationId: toInt(row.PopulationID),
      colonyName: toStr(row.ColonyName, "Unknown"),
      facilities: toNum(row.Facilities),
      scientistName: toStr(row.ScientistName, "Unassigned"),
      scientistSpecField,
      specialtyMatch: techFieldId > 0 && sciSpecId > 0 && techFieldId === sciSpecId,
      scientistResearchBonus,
      pointsRequired: toNum(row.ResearchPointsRequired),
      paused: toBool(row.Pause),
    };
  });

  const totalLabsRow = db
    .prepare(
      `
      SELECT COALESCE(SUM(pi.Amount), 0) AS totalLabs
      FROM FCT_PopulationInstallations pi
      JOIN FCT_Population p
        ON p.PopulationID = pi.PopID AND p.GameID = pi.GameID
      JOIN DIM_PlanetaryInstallation d
        ON d.PlanetaryInstallationID = pi.PlanetaryInstallationID
      WHERE p.GameID = ? AND p.RaceID = ? AND COALESCE(d.ResearchValue, 0) > 0
    `,
    )
    .get(target.gameId, target.raceId) as SqlRow | undefined;
  const totalLabs = toNum(totalLabsRow?.totalLabs);
  const activeLabs = researchProjects
    .filter((rp) => !rp.paused)
    .reduce((sum, rp) => sum + rp.facilities, 0);
  const idleLabs = Math.max(0, totalLabs - activeLabs);

  const queuedResearchRows = db
    .prepare(
      `
      SELECT
        rq.PopulationID,
        COALESCE(p.PopName, 'Unknown') AS ColonyName,
        rq.TechSystemID,
        COALESCE(ts.Name, 'Unknown Tech') AS TechName,
        rq.ResearchOrder,
        rq.CurrentProjectID
      FROM FCT_ResearchQueue rq
      JOIN FCT_Population p
        ON p.PopulationID = rq.PopulationID AND p.GameID = rq.GameID
      LEFT JOIN FCT_TechSystem ts
        ON ts.TechSystemID = rq.TechSystemID AND ts.GameID IN (0, rq.GameID)
      WHERE rq.GameID = ? AND p.RaceID = ?
      ORDER BY rq.PopulationID ASC, rq.ResearchOrder ASC
    `,
    )
    .all(target.gameId, target.raceId) as SqlRow[];

  const queuedProjects: QueuedResearch[] = queuedResearchRows.map((row) => ({
    populationId: toInt(row.PopulationID),
    colonyName: toStr(row.ColonyName, "Unknown"),
    techId: toInt(row.TechSystemID),
    techName: toStr(row.TechName, `Tech ${toInt(row.TechSystemID)}`),
    researchOrder: toInt(row.ResearchOrder),
    currentProjectId: toInt(row.CurrentProjectID),
  }));

  const researchSummary: ResearchSummary = {
    totalLabs,
    activeLabs,
    idleLabs,
    queuedProjects,
  };

  // Production & Shipyard Pipeline
  const industrialRows = db
    .prepare(
      `
      SELECT
        ip.ProjectID,
        ip.PopulationID,
        COALESCE(p.PopName, 'Unknown') AS ColonyName,
        COALESCE(ip.Description, 'Industrial Project') AS Description,
        ip.Amount,
        ip.PartialCompletion,
        ip.ProdPerUnit,
        ip.Percentage,
        ip.Pause,
        ip.Queue
      FROM FCT_IndustrialProjects ip
      LEFT JOIN FCT_Population p
        ON p.PopulationID = ip.PopulationID AND p.GameID = ip.GameID
      WHERE ip.GameID = ? AND ip.RaceID = ?
      ORDER BY ip.PopulationID ASC, ip.Queue ASC, ip.Percentage DESC, ip.ProjectID ASC
    `,
    )
    .all(target.gameId, target.raceId) as SqlRow[];

  const industrialProjects: IndustrialProjectSnapshot[] = industrialRows.map((row) => ({
    projectId: toInt(row.ProjectID),
    populationId: toInt(row.PopulationID),
    colonyName: toStr(row.ColonyName, "Unknown"),
    description: toStr(row.Description, "Industrial Project"),
    amountRemaining: toNum(row.Amount),
    partialCompletion: toNum(row.PartialCompletion),
    prodPerUnit: toNum(row.ProdPerUnit),
    percentage: toNum(row.Percentage),
    paused: toBool(row.Pause),
    queue: toInt(row.Queue),
  }));

  const shipyardRows = db
    .prepare(
      `
      SELECT
        sy.ShipyardID,
        sy.PopulationID,
        COALESCE(p.PopName, 'Unknown') AS ColonyName,
        sy.ShipyardName,
        sy.SYType,
        sy.Slipways,
        sy.Capacity,
        scBuild.ClassName AS BuildClassName,
        scRetool.ClassName AS RetoolClassName,
        sy.TaskType,
        sy.RequiredBP,
        sy.CompletedBP,
        sy.PauseActivity
      FROM FCT_Shipyard sy
      LEFT JOIN FCT_Population p
        ON p.PopulationID = sy.PopulationID AND p.GameID = sy.GameID
      LEFT JOIN FCT_ShipClass scBuild
        ON scBuild.ShipClassID = sy.BuildClassID AND scBuild.GameID = sy.GameID
      LEFT JOIN FCT_ShipClass scRetool
        ON scRetool.ShipClassID = sy.RetoolClassID AND scRetool.GameID = sy.GameID
      WHERE sy.GameID = ? AND sy.RaceID = ?
      ORDER BY sy.ShipyardID ASC
    `,
    )
    .all(target.gameId, target.raceId) as SqlRow[];

  const shipyards: ShipyardSnapshot[] = shipyardRows.map((row) => ({
    shipyardId: toInt(row.ShipyardID),
    populationId: toInt(row.PopulationID),
    colonyName: toStr(row.ColonyName, "Unknown"),
    name: toStr(row.ShipyardName, `Shipyard ${toInt(row.ShipyardID)}`),
    syType: toInt(row.SYType) === 1 ? "Naval" : "Commercial",
    slipways: toNum(row.Slipways, 1),
    capacity: toNum(row.Capacity),
    buildClassName: typeof row.BuildClassName === "string" ? row.BuildClassName : null,
    retoolClassName: typeof row.RetoolClassName === "string" ? row.RetoolClassName : null,
    taskType: toInt(row.TaskType),
    requiredBp: toNum(row.RequiredBP),
    completedBp: toNum(row.CompletedBP),
    paused: toBool(row.PauseActivity),
  }));

  const shipyardTaskRows = db
    .prepare(
      `
      SELECT
        st.TaskID,
        st.ShipyardID,
        COALESCE(sy.ShipyardName, 'Shipyard') AS ShipyardName,
        COALESCE(st.UnitName, 'Hull Task') AS UnitName,
        COALESCE(sc.ClassName, 'Unknown Class') AS ClassName,
        st.TotalBP,
        st.CompletedBP,
        st.Paused
      FROM FCT_ShipyardTask st
      LEFT JOIN FCT_Shipyard sy
        ON sy.ShipyardID = st.ShipyardID AND sy.GameID = st.GameID
      LEFT JOIN FCT_ShipClass sc
        ON sc.ShipClassID = st.ClassID AND sc.GameID = st.GameID
      WHERE st.GameID = ? AND st.RaceID = ?
      ORDER BY st.TaskID ASC
    `,
    )
    .all(target.gameId, target.raceId) as SqlRow[];

  const shipyardTasks: ShipyardTaskSnapshot[] = shipyardTaskRows.map((row) => ({
    taskId: toInt(row.TaskID),
    shipyardId: toInt(row.ShipyardID),
    shipyardName: toStr(row.ShipyardName, "Shipyard"),
    unitName: toStr(row.UnitName, "Hull Task"),
    className: toStr(row.ClassName, "Unknown Class"),
    totalBp: toNum(row.TotalBP),
    completedBp: toNum(row.CompletedBP),
    paused: toBool(row.Paused),
  }));

  const productionPipeline: ProductionPipeline = {
    industrialProjects,
    shipyards,
    shipyardTasks,
  };

  // Civilian Economy (Shipping Lines, Civilian Hulls, Trips, Infrastructure Contracts, Colonist Flow)
  const shippingLineRows = db
    .prepare(
      `
      SELECT
        sl.ShippingLineID,
        sl.LineName,
        sl.ShortName,
        sl.WealthBalance,
        sl.LastDividendPaid,
        sl.MaxAssets
      FROM FCT_ShippingLines sl
      WHERE sl.GameID = ? AND sl.EmpireID = ?
      ORDER BY sl.WealthBalance DESC, sl.ShippingLineID ASC
    `,
    )
    .all(target.gameId, target.raceId) as SqlRow[];

  const civShipRows = db
    .prepare(
      `
      SELECT
        sh.ShippingLineID,
        sc.Size,
        sc.CargoCapacity,
        sc.ColonistCapacity
      FROM FCT_Ship sh
      JOIN FCT_ShipClass sc
        ON sc.ShipClassID = sh.ShipClassID AND sc.GameID = sh.GameID
      WHERE sh.GameID = ? AND sh.RaceID = ? AND COALESCE(sh.Destroyed, 0) = 0 AND COALESCE(sh.ShippingLineID, 0) > 0
    `,
    )
    .all(target.gameId, target.raceId) as SqlRow[];

  const civStatsByLine = new Map<
    number,
    { ships: number; tonnage: number; cargo: number; colonists: number }
  >();
  let totalCivilianShips = 0;
  let totalCivilianTonnage = 0;
  for (const row of civShipRows) {
    const lineId = toInt(row.ShippingLineID);
    const tonnage = Math.round(toNum(row.Size) * 50);
    totalCivilianShips += 1;
    totalCivilianTonnage += tonnage;
    const stat = civStatsByLine.get(lineId) ?? {
      ships: 0,
      tonnage: 0,
      cargo: 0,
      colonists: 0,
    };
    stat.ships += 1;
    stat.tonnage += tonnage;
    stat.cargo += toNum(row.CargoCapacity);
    stat.colonists += toNum(row.ColonistCapacity);
    civStatsByLine.set(lineId, stat);
  }

  const shippingLines: ShippingLineSnapshot[] = shippingLineRows.map((row) => {
    const lineId = toInt(row.ShippingLineID);
    const stat = civStatsByLine.get(lineId) ?? {
      ships: 0,
      tonnage: 0,
      cargo: 0,
      colonists: 0,
    };
    return {
      shippingLineId: lineId,
      lineName: toStr(row.LineName, `Shipping Line ${lineId}`),
      shortName: toStr(row.ShortName, toStr(row.LineName)),
      wealthBalance: toNum(row.WealthBalance),
      lastDividendPaid: toNum(row.LastDividendPaid),
      maxAssets: toNum(row.MaxAssets),
      activeShipsCount: stat.ships,
      totalTonnage: stat.tonnage,
      cargoCapacity: stat.cargo,
      colonistCapacity: stat.colonists,
    };
  });

  const rollingYearCutoff = Math.max(0, gameTime - 31_536_000);
  const tripSummaryRow = db
    .prepare(
      `
      SELECT
        COUNT(*) AS trips,
        SUM(CASE WHEN COALESCE(sw.Colonist, 0) = 1 THEN 1 ELSE 0 END) AS colonistTrips,
        SUM(CASE WHEN COALESCE(sw.Contract, 0) = 1 THEN 1 ELSE 0 END) AS contractTrips,
        SUM(CASE WHEN COALESCE(sw.Fuel, 0) = 1 THEN 1 ELSE 0 END) AS fuelTrips,
        COALESCE(SUM(sw.Amount), 0) AS totalRevenue
      FROM FCT_ShippingWealthData sw
      JOIN FCT_ShippingLines sl
        ON sl.ShippingLineID = sw.ShippingLineID AND sl.GameID = sw.GameID
      WHERE sw.GameID = ? AND sl.EmpireID = ? AND sw.TradeTime >= ?
    `,
    )
    .get(target.gameId, target.raceId, rollingYearCutoff) as SqlRow | undefined;

  const contractRows = db
    .prepare(
      `
      SELECT
        d.PopulationID,
        COALESCE(p.PopName, 'Unknown') AS ColonyName,
        COALESCE(i.Name, 'Installation') AS InstallationName,
        d.Amount,
        d.Export,
        d.NonEssential
      FROM FCT_PopInstallationDemand d
      JOIN FCT_Population p
        ON p.PopulationID = d.PopulationID AND p.GameID = d.GameID
      LEFT JOIN DIM_PlanetaryInstallation i
        ON i.PlanetaryInstallationID = d.InstallationID
      WHERE d.GameID = ? AND p.RaceID = ?
      ORDER BY d.Export DESC, d.Amount DESC
    `,
    )
    .all(target.gameId, target.raceId) as SqlRow[];

  const installationContracts: InstallationContractSnapshot[] = contractRows.map((row) => ({
    populationId: toInt(row.PopulationID),
    colonyName: toStr(row.ColonyName, "Unknown"),
    installationName: toStr(row.InstallationName, "Installation"),
    amount: toNum(row.Amount),
    isExport: toBool(row.Export),
    nonEssential: toBool(row.NonEssential),
  }));

  const colonistFlowRows = db
    .prepare(
      `
      SELECT
        PopulationID,
        PopName,
        ColonistDestination,
        AvailableColonists,
        Population
      FROM FCT_Population
      WHERE GameID = ? AND RaceID = ?
      ORDER BY Capital DESC, Population DESC
    `,
    )
    .all(target.gameId, target.raceId) as SqlRow[];

  const colonistFlows: ColonistFlowSnapshot[] = colonistFlowRows.map((row) => ({
    populationId: toInt(row.PopulationID),
    colonyName: toStr(row.PopName, `Colony ${toInt(row.PopulationID)}`),
    colonistDestination: toInt(row.ColonistDestination),
    availableColonistsMillions: toNum(row.AvailableColonists),
    populationMillions: toNum(row.Population),
  }));

  const civilianEconomy: CivilianEconomy = {
    shippingLines,
    totalCivilianShips,
    totalCivilianTonnage,
    recentTripsCount: toInt(tripSummaryRow?.trips),
    colonistTripsCount: toInt(tripSummaryRow?.colonistTrips),
    contractTripsCount: toInt(tripSummaryRow?.contractTrips),
    fuelTripsCount: toInt(tripSummaryRow?.fuelTrips),
    recentRevenue: toNum(tripSummaryRow?.totalRevenue),
    installationContracts,
    colonistFlows,
  };

  const techCountRow = db
    .prepare(
      `
      SELECT COUNT(*) AS cnt
      FROM FCT_RaceTech
      WHERE GameID = ? AND RaceID = ?
    `,
    )
    .get(target.gameId, target.raceId) as SqlRow | undefined;
  const researchedTechCount = toInt(techCountRow?.cnt);

  // Strict Fog-of-War: only expose alien races recorded in FCT_AlienRace for ViewRaceID.
  const alienRows = db
    .prepare(
      `
      SELECT
        ar.AlienRaceID,
        COALESCE(ar.AlienRaceName, 'Unknown Contact') AS AlienRaceName,
        COALESCE(ar.Abbrev, '') AS Abbrev,
        ar.FirstDetected,
        ar.ContactStatus,
        ar.CommStatus,
        ar.DiplomaticPoints,
        (
          SELECT COUNT(*)
          FROM FCT_AlienClass ac
          WHERE ac.GameID = ar.GameID
            AND ac.ViewRaceID = ar.ViewRaceID
            AND ac.AlienRaceID = ar.AlienRaceID
        ) AS knownClassesCount,
        (
          SELECT COUNT(*)
          FROM FCT_AlienShip ash
          WHERE ash.GameID = ar.GameID
            AND ash.ViewRaceID = ar.ViewRaceID
            AND ash.AlienRaceID = ar.AlienRaceID
            AND COALESCE(ash.Destroyed, 0) = 0
        ) AS knownShipsCount
      FROM FCT_AlienRace ar
      WHERE ar.GameID = ? AND ar.ViewRaceID = ?
      ORDER BY ar.FirstDetected ASC, ar.AlienRaceID ASC
    `,
    )
    .all(target.gameId, target.raceId) as SqlRow[];

  const knownAlienRaces: KnownAlienRace[] = alienRows.map((row) => {
    const firstDetectedTime = toNum(row.FirstDetected);
    return {
      alienRaceId: toInt(row.AlienRaceID),
      name: toStr(row.AlienRaceName, "Unknown Contact"),
      abbrev: toStr(row.Abbrev),
      firstDetectedTime,
      firstDetectedDateIso: auroraTimeToIso(startYear, firstDetectedTime),
      contactStatus: toInt(row.ContactStatus),
      commStatus: toInt(row.CommStatus),
      diplomaticPoints: toNum(row.DiplomaticPoints),
      knownClassesCount: toInt(row.knownClassesCount),
      knownShipsCount: toInt(row.knownShipsCount),
    };
  });

  let totalPopulationMillions = 0;
  let totalFuelStockpile = 0;
  let totalMinerals = emptyMineralStockpile();
  for (const colony of colonies) {
    totalPopulationMillions += colony.populationMillions;
    totalFuelStockpile += colony.fuelStockpile;
    totalMinerals = addMineralStockpiles(totalMinerals, colony.minerals);
  }

  // Mineral Economy & Runway (rolling 1-year window from FCT_RaceMineralData + surveyed reserves)
  const mineralLedgerRows = db
    .prepare(
      `
      SELECT
        m.MineralID,
        COALESCE(d.Description, 'Other') AS SourceName,
        COALESCE(d.Income, 0) AS IsIncome,
        SUM(ABS(m.Amount)) AS TotalAmount
      FROM FCT_RaceMineralData m
      LEFT JOIN DIM_MineralDataType d
        ON d.MineralDataType = m.MineralDataType
      WHERE m.GameID = ? AND m.RaceID = ? AND m.Time >= ?
      GROUP BY m.MineralID, d.Description, d.Income
    `,
    )
    .all(target.gameId, target.raceId, rollingYearCutoff) as SqlRow[];

  const reservesByMaterialId = new Map<number, { total: number; bodies: number }>();
  for (const body of surveyedMineralBodies) {
    for (const dep of body.minerals) {
      const existing = reservesByMaterialId.get(dep.materialId) ?? { total: 0, bodies: 0 };
      existing.total += dep.amount;
      existing.bodies += 1;
      reservesByMaterialId.set(dep.materialId, existing);
    }
  }

  const incomeByMat = new Map<number, Record<string, number>>();
  const burnByMat = new Map<number, Record<string, number>>();
  for (const row of mineralLedgerRows) {
    const matId = toInt(row.MineralID);
    const source = toStr(row.SourceName, "Other");
    const isIncome = toBool(row.IsIncome);
    const amount = toNum(row.TotalAmount);
    if (source === "Starting Stockpile" || amount <= 0) {
      continue;
    }
    const bucketMap = isIncome ? incomeByMat : burnByMat;
    const record = bucketMap.get(matId) ?? {};
    record[source] = (record[source] ?? 0) + amount;
    bucketMap.set(matId, record);
  }

  const mineralEconomy: MineralEconomyRow[] = MINERAL_NAMES.map((name, idx) => {
    const materialId = idx + 1;
    const currentStockpile = totalMinerals[name];
    const reserve = reservesByMaterialId.get(materialId) ?? { total: 0, bodies: 0 };
    const incomeBySource = incomeByMat.get(materialId) ?? {};
    const burnBySource = burnByMat.get(materialId) ?? {};
    const annualIncome = Object.values(incomeBySource).reduce((a, b) => a + b, 0);
    const annualBurn = Object.values(burnBySource).reduce((a, b) => a + b, 0);
    const netAnnualFlow = annualIncome - annualBurn;
    const runwayYears =
      netAnnualFlow < -0.001
        ? Number((currentStockpile / Math.abs(netAnnualFlow)).toFixed(1))
        : null;

    return {
      materialId,
      name,
      currentStockpile,
      surveyedReserves: reserve.total,
      surveyedBodiesCount: reserve.bodies,
      annualIncome,
      annualBurn,
      netAnnualFlow,
      runwayYears,
      incomeBySource,
      burnBySource,
    };
  });

  let navalShipCount = 0;
  let commercialShipCount = 0;
  let totalFleetTonnage = 0;
  for (const ship of ships) {
    totalFleetTonnage += ship.tonnage;
    if (ship.isCommercial) {
      commercialShipCount += 1;
    } else {
      navalShipCount += 1;
    }
  }

  return EmpireSnapshotSchema.parse({
    capturedAtIso,
    anchor: {
      gameId: toInt(anchorRow.GameID),
      gameName: toStr(anchorRow.GameName, `Game ${toInt(anchorRow.GameID)}`),
      startYear,
      gameTime,
      gameDateIso: auroraTimeToIso(startYear, gameTime),
      raceId: toInt(anchorRow.RaceID),
      raceName: toStr(anchorRow.RaceName, `Race ${toInt(anchorRow.RaceID)}`),
      raceTitle: toStr(anchorRow.RaceTitle, toStr(anchorRow.RaceName)),
      wealthPoints: toNum(anchorRow.WealthPoints),
      annualWealth: toNum(anchorRow.AnnualWealth),
    },
    totals: {
      totalPopulationMillions,
      colonyCount: colonies.length,
      activeShipCount: ships.length,
      navalShipCount,
      commercialShipCount,
      totalFleetTonnage,
      knownSystemCount: systems.length,
      surveyedBodyCount,
      surveyedMineralBodyCount: surveyedMineralBodies.length,
      activeResearchProjectsCount: researchProjects.length,
      researchedTechCount,
      wealthPoints: toNum(anchorRow.WealthPoints),
      totalFuelStockpile,
      totalMinerals,
      knownAlienRaceCount: knownAlienRaces.length,
    },
    systems,
    surveyedMineralBodies,
    colonies,
    fleets,
    ships,
    researchProjects,
    researchSummary,
    mineralEconomy,
    productionPipeline,
    civilianEconomy,
    knownAlienRaces,
  });
}

export function extractWealthHistory(
  db: DatabaseSync,
  target: { gameId: number; raceId: number; startYear: number },
): WealthHistoryPoint[] {
  const rows = db
    .prepare(
      `
      SELECT IncrementTime, WealthAmount
      FROM FCT_WealthHistory
      WHERE GameID = ? AND RaceID = ?
      ORDER BY IncrementTime ASC
    `,
    )
    .all(target.gameId, target.raceId) as SqlRow[];

  return rows.map((row) => {
    const incrementTime = toNum(row.IncrementTime);
    return WealthHistoryPointSchema.parse({
      incrementTime,
      gameDateIso: auroraTimeToIso(target.startYear, incrementTime),
      wealthAmount: toNum(row.WealthAmount),
    });
  });
}

export function extractPlayerGameLog(
  db: DatabaseSync,
  options: { gameId: number; raceId: number; startYear: number; sinceTime?: number },
): RawGameLogRow[] {
  const params: Array<number> = [options.gameId, options.raceId];
  let sinceClause = "";
  if (typeof options.sinceTime === "number") {
    sinceClause = "AND l.Time >= ?";
    params.push(options.sinceTime);
  }

  const rows = db
    .prepare(
      `
      SELECT
        l.IncrementID,
        l.GameID,
        l.RaceID,
        l.Time,
        l.EventType,
        COALESCE(et.Description, 'Event ' || l.EventType) AS EventTypeName,
        l.SystemID,
        rss.Name AS SystemName,
        l.PopulationID,
        l.MessageText
      FROM FCT_GameLog l
      LEFT JOIN DIM_EventType et
        ON et.EventTypeID = l.EventType
      LEFT JOIN FCT_RaceSysSurvey rss
        ON rss.GameID = l.GameID AND rss.RaceID = l.RaceID AND rss.SystemID = l.SystemID
      WHERE l.GameID = ?
        AND l.RaceID = ?
        AND COALESCE(l.SMOnly, 0) = 0
        ${sinceClause}
      ORDER BY l.Time ASC, l.IncrementID ASC
    `,
    )
    .all(...params) as SqlRow[];

  return rows.map((row) => {
    const gameTime = toNum(row.Time);
    const systemId = toNullableInt(row.SystemID);
    return {
      incrementId: toInt(row.IncrementID),
      gameId: toInt(row.GameID),
      raceId: toInt(row.RaceID),
      gameTime,
      gameDateIso: auroraTimeToIso(options.startYear, gameTime),
      eventTypeId: toInt(row.EventType),
      eventTypeName: toStr(row.EventTypeName, `Event ${toInt(row.EventType)}`),
      systemId,
      systemName: systemId !== null && typeof row.SystemName === "string" ? row.SystemName : null,
      populationId: toNullableInt(row.PopulationID),
      messageText: toStr(row.MessageText).trim(),
    };
  });
}
