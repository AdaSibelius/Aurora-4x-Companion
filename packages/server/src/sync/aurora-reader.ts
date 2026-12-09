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
  type ColonySnapshot,
  type EmpireSnapshot,
  type FleetSnapshot,
  type KnownAlienRace,
  type KnownSystem,
  type MineralDeposit,
  type ResearchProjectSnapshot,
  type ShipSnapshot,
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
            AND jp.SystemID = rss.SystemID
        ) AS knownJumpPointsCount,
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
        rp.PopulationID,
        COALESCE(p.PopName, 'Unknown') AS ColonyName,
        rp.Facilities,
        COALESCE(c.Name, 'Unassigned') AS ScientistName,
        rp.ResearchPointsRequired,
        rp.Pause
      FROM FCT_ResearchProject rp
      JOIN FCT_TechSystem ts
        ON ts.TechSystemID = rp.TechID AND ts.GameID IN (0, rp.GameID)
      LEFT JOIN FCT_Population p
        ON p.PopulationID = rp.PopulationID AND p.GameID = rp.GameID
      LEFT JOIN FCT_Commander c
        ON c.CommanderID = rp.ResSpecID AND c.GameID = rp.GameID
      WHERE rp.GameID = ? AND rp.RaceID = ?
      ORDER BY rp.ProjectID ASC
    `,
    )
    .all(target.gameId, target.raceId) as SqlRow[];

  const researchProjects: ResearchProjectSnapshot[] = researchRows.map((row) => ({
    projectId: toInt(row.ProjectID),
    techId: toInt(row.TechID),
    techName: toStr(row.TechName, `Tech ${toInt(row.TechID)}`),
    populationId: toInt(row.PopulationID),
    colonyName: toStr(row.ColonyName, "Unknown"),
    facilities: toNum(row.Facilities),
    scientistName: toStr(row.ScientistName, "Unassigned"),
    pointsRequired: toNum(row.ResearchPointsRequired),
    paused: toBool(row.Pause),
  }));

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
