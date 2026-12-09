import crypto from "node:crypto";
import {
  MilestoneEventSchema,
  type EmpireSnapshot,
  type MilestoneCategory,
  type MilestoneEvent,
} from "@aurora4x/shared";
import type { RawGameLogRow } from "./aurora-reader.js";

interface EventRule {
  category: MilestoneCategory;
  signalScore: number;
}

const EVENT_RULES: Readonly<Record<number, EventRule>> = {
  // First Contact & Alien Intelligence
  147: { category: "first_contact", signalScore: 100 }, // New Alien Race
  181: { category: "first_contact", signalScore: 95 }, // New Hostile Contact
  232: { category: "first_contact", signalScore: 88 }, // New Alien Class
  233: { category: "first_contact", signalScore: 92 }, // New Hostile Alien Ship
  285: { category: "first_contact", signalScore: 95 }, // New Combat Contact
  293: { category: "first_contact", signalScore: 90 }, // New Alien Population
  315: { category: "diplomacy", signalScore: 90 }, // Alien Communication
  377: { category: "first_contact", signalScore: 85 }, // New Neutral Alien Ship
  378: { category: "first_contact", signalScore: 85 }, // New Friendly Alien Ship
  379: { category: "first_contact", signalScore: 85 }, // New Allied Alien Ship
  55: { category: "diplomacy", signalScore: 80 }, // Communication

  // Combat & Ship Losses
  27: { category: "combat", signalScore: 95 }, // Ship Destroyed
  178: { category: "combat", signalScore: 90 }, // Ship Surrender
  220: { category: "combat", signalScore: 88 }, // Boarding Combat
  324: { category: "combat", signalScore: 98 }, // Planet Destroyed
  334: { category: "combat", signalScore: 85 }, // Ship Combat - Energy
  335: { category: "combat", signalScore: 85 }, // Ship Combat - Missile
  336: { category: "combat", signalScore: 85 }, // STO Combat
  337: { category: "combat", signalScore: 82 }, // Missile vs Ship
  340: { category: "combat", signalScore: 86 }, // Attacked By Missiles
  342: { category: "combat", signalScore: 82 }, // Boarding Damage
  343: { category: "combat", signalScore: 82 }, // Acid Damage
  345: { category: "combat", signalScore: 84 }, // Damage Summary
  347: { category: "combat", signalScore: 82 }, // Fighter Combat - Energy
  348: { category: "combat", signalScore: 82 }, // Fighter Combat - Missile
  368: { category: "combat", signalScore: 98 }, // System Destroyed

  // Exploration & Discovery
  195: { category: "exploration", signalScore: 90 }, // New System Discovered
  138: { category: "exploration", signalScore: 78 }, // Jump Point Detected
  37: { category: "exploration", signalScore: 76 }, // System Surveyed
  44: { category: "discovery", signalScore: 88 }, // Ruins Located
  260: { category: "discovery", signalScore: 90 }, // Ancient Construct
  57: { category: "discovery", signalScore: 80 }, // Ruins Exploited
  143: { category: "exploration", signalScore: 62 }, // Geo Survey Complete
  141: { category: "discovery", signalScore: 60 }, // New Mineral Deposit
  43: { category: "discovery", signalScore: 60 }, // Minerals Located
  356: { category: "discovery", signalScore: 76 }, // New Wreck Detected
  108: { category: "discovery", signalScore: 72 }, // Wreck Salvaged

  // Ship Commissioning & Shipyards
  2: { category: "ship_commissioning", signalScore: 75 }, // Ship Construction
  319: { category: "ship_commissioning", signalScore: 65 }, // Light Naval Construction
  125: { category: "economy", signalScore: 60 }, // Shipyard Modified

  // Research
  60: { category: "research", signalScore: 72 }, // Research Completed

  // Colony & Economy
  77: { category: "colony", signalScore: 68 }, // Terraforming Report
  211: { category: "colony", signalScore: 62 }, // Civilian Mining Colony
  212: { category: "economy", signalScore: 64 }, // New Shipping Line
  376: { category: "economy", signalScore: 60 }, // All Minerals Exhausted

  // Commander Honours
  296: { category: "commander", signalScore: 65 }, // Medal Awarded
  90: { category: "commander", signalScore: 55 }, // Commander Promoted
  215: { category: "commander", signalScore: 52 }, // Outstanding New Officer
  216: { category: "commander", signalScore: 55 }, // Exceptional New Officer

  // Routine Operational Noise (below default threshold 50)
  382: { category: "other", signalScore: 5 }, // Game Saved
  372: { category: "commander", signalScore: 10 }, // Unassigned Experience
  370: { category: "commander", signalScore: 10 }, // Scientist Experience
  371: { category: "commander", signalScore: 10 }, // Administrator Experience
  280: { category: "commander", signalScore: 15 }, // Commander Experience
  41: { category: "other", signalScore: 10 }, // Orders Assigned
  45: { category: "other", signalScore: 15 }, // Orders Completed
  65: { category: "other", signalScore: 20 }, // Low Fuel
  146: { category: "other", signalScore: 25 }, // Maintenance Problem
  98: { category: "commander", signalScore: 20 }, // New Naval Officer
  291: { category: "commander", signalScore: 20 }, // New Ground Force Officer
  256: { category: "commander", signalScore: 20 }, // New Administrator
  257: { category: "commander", signalScore: 20 }, // New Scientist
  292: { category: "commander", signalScore: 20 }, // Retirement
  99: { category: "commander", signalScore: 25 }, // Commander Health
  129: { category: "commander", signalScore: 20 }, // Command Assignment
};

export function classifyEventType(eventTypeId: number): EventRule {
  return EVENT_RULES[eventTypeId] ?? { category: "other", signalScore: 30 };
}

export function buildEventKey(parts: {
  source: "log" | "diff";
  gameId: number;
  raceId: number;
  gameTime: number;
  eventTypeId: number;
  discriminator: string;
}): string {
  const hash = crypto
    .createHash("sha256")
    .update(
      `${parts.source}|${parts.gameId}|${parts.raceId}|${parts.gameTime}|${parts.eventTypeId}|${parts.discriminator}`,
    )
    .digest("hex")
    .slice(0, 24);
  return `${parts.source}:${parts.gameId}:${parts.raceId}:${hash}`;
}

export function classifyGameLogEvents(
  rows: RawGameLogRow[],
  options: { minSignalScore?: number } = {},
): MilestoneEvent[] {
  const minSignalScore = options.minSignalScore ?? 50;
  const events: MilestoneEvent[] = [];

  for (const row of rows) {
    const rule = classifyEventType(row.eventTypeId);
    if (rule.signalScore < minSignalScore) {
      continue;
    }

    const eventKey = buildEventKey({
      source: "log",
      gameId: row.gameId,
      raceId: row.raceId,
      gameTime: row.gameTime,
      eventTypeId: row.eventTypeId,
      discriminator: `${row.incrementId}|${row.systemId ?? 0}|${row.populationId ?? 0}|${row.messageText}`,
    });

    events.push(
      MilestoneEventSchema.parse({
        eventKey,
        gameId: row.gameId,
        raceId: row.raceId,
        incrementId: row.incrementId,
        gameTime: row.gameTime,
        gameDateIso: row.gameDateIso,
        eventTypeId: row.eventTypeId,
        eventTypeName: row.eventTypeName,
        category: rule.category,
        signalScore: rule.signalScore,
        systemId: row.systemId,
        systemName: row.systemName,
        populationId: row.populationId,
        messageText: row.messageText,
        factPayload: {
          source: "FCT_GameLog",
          eventTypeId: row.eventTypeId,
          eventTypeName: row.eventTypeName,
          gameDateIso: row.gameDateIso,
          systemId: row.systemId,
          systemName: row.systemName,
          populationId: row.populationId,
          messageText: row.messageText,
        },
      }),
    );
  }

  return events;
}

export function diffSnapshotsForMilestones(
  previous: EmpireSnapshot | null,
  current: EmpireSnapshot,
): MilestoneEvent[] {
  if (!previous || current.anchor.gameTime <= previous.anchor.gameTime) {
    return [];
  }

  const events: MilestoneEvent[] = [];
  const { gameId, raceId, gameTime, gameDateIso } = current.anchor;

  const prevColonyIds = new Set(previous.colonies.map((c) => c.populationId));
  for (const colony of current.colonies) {
    if (!prevColonyIds.has(colony.populationId)) {
      events.push(
        MilestoneEventSchema.parse({
          eventKey: buildEventKey({
            source: "diff",
            gameId,
            raceId,
            gameTime,
            eventTypeId: -1,
            discriminator: `colony:${colony.populationId}`,
          }),
          gameId,
          raceId,
          incrementId: 0,
          gameTime,
          gameDateIso,
          eventTypeId: -1,
          eventTypeName: "Colony Founded",
          category: "colony",
          signalScore: 80,
          systemId: colony.systemId,
          systemName: colony.systemName,
          populationId: colony.populationId,
          messageText: `New colony established on ${colony.bodyName} (${colony.systemName}).`,
          factPayload: {
            source: "snapshot_diff",
            kind: "colony_founded",
            populationId: colony.populationId,
            colonyName: colony.name,
            bodyName: colony.bodyName,
            systemId: colony.systemId,
            systemName: colony.systemName,
            gameDateIso,
          },
        }),
      );
    }
  }

  const prevShipIds = new Set(previous.ships.map((s) => s.shipId));
  for (const ship of current.ships) {
    if (!prevShipIds.has(ship.shipId)) {
      events.push(
        MilestoneEventSchema.parse({
          eventKey: buildEventKey({
            source: "diff",
            gameId,
            raceId,
            gameTime,
            eventTypeId: -2,
            discriminator: `ship:${ship.shipId}`,
          }),
          gameId,
          raceId,
          incrementId: 0,
          gameTime,
          gameDateIso,
          eventTypeId: -2,
          eventTypeName: "Ship Commissioned",
          category: "ship_commissioning",
          signalScore: 76,
          systemId: ship.systemId || null,
          systemName: ship.systemName,
          populationId: null,
          messageText: `${ship.shipName} (${ship.className}, ${ship.tonnage}t) commissioned in ${ship.systemName}.`,
          factPayload: {
            source: "snapshot_diff",
            kind: "ship_commissioned",
            shipId: ship.shipId,
            shipName: ship.shipName,
            className: ship.className,
            hullDescription: ship.hullDescription,
            tonnage: ship.tonnage,
            isCommercial: ship.isCommercial,
            systemName: ship.systemName,
            gameDateIso,
          },
        }),
      );
    }
  }

  const prevSystemIds = new Set(previous.systems.map((s) => s.systemId));
  for (const sys of current.systems) {
    if (!prevSystemIds.has(sys.systemId)) {
      events.push(
        MilestoneEventSchema.parse({
          eventKey: buildEventKey({
            source: "diff",
            gameId,
            raceId,
            gameTime,
            eventTypeId: -3,
            discriminator: `system:${sys.systemId}`,
          }),
          gameId,
          raceId,
          incrementId: 0,
          gameTime,
          gameDateIso,
          eventTypeId: -3,
          eventTypeName: "System Discovered",
          category: "exploration",
          signalScore: 90,
          systemId: sys.systemId,
          systemName: sys.name,
          populationId: null,
          messageText: `New star system charted: ${sys.name}.`,
          factPayload: {
            source: "snapshot_diff",
            kind: "system_discovered",
            systemId: sys.systemId,
            systemName: sys.name,
            starsCount: sys.starsCount,
            gameDateIso,
          },
        }),
      );
    }
  }

  const prevAlienIds = new Set(previous.knownAlienRaces.map((a) => a.alienRaceId));
  for (const alien of current.knownAlienRaces) {
    if (!prevAlienIds.has(alien.alienRaceId)) {
      events.push(
        MilestoneEventSchema.parse({
          eventKey: buildEventKey({
            source: "diff",
            gameId,
            raceId,
            gameTime,
            eventTypeId: -4,
            discriminator: `alien:${alien.alienRaceId}`,
          }),
          gameId,
          raceId,
          incrementId: 0,
          gameTime,
          gameDateIso,
          eventTypeId: -4,
          eventTypeName: "First Contact",
          category: "first_contact",
          signalScore: 100,
          systemId: null,
          systemName: null,
          populationId: null,
          messageText: `First contact established with ${alien.name}.`,
          factPayload: {
            source: "snapshot_diff",
            kind: "first_contact",
            alienRaceId: alien.alienRaceId,
            alienName: alien.name,
            abbrev: alien.abbrev,
            gameDateIso,
          },
        }),
      );
    }
  }

  return events;
}
