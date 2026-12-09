import { z } from "zod";
import { MineralNameSchema, MineralStockpileSchema } from "./minerals.js";

export const CampaignSummarySchema = z.object({
  gameId: z.number().int(),
  gameName: z.string(),
  startYear: z.number().int(),
  gameTime: z.number(),
  gameDateIso: z.string(),
  raceId: z.number().int(),
  raceName: z.string(),
  raceTitle: z.string(),
  lastViewed: z.boolean(),
});
export type CampaignSummary = z.infer<typeof CampaignSummarySchema>;

export const GameAnchorSchema = z.object({
  gameId: z.number().int(),
  gameName: z.string(),
  startYear: z.number().int(),
  gameTime: z.number(),
  gameDateIso: z.string(),
  raceId: z.number().int(),
  raceName: z.string(),
  raceTitle: z.string(),
  wealthPoints: z.number(),
  annualWealth: z.number(),
});
export type GameAnchor = z.infer<typeof GameAnchorSchema>;

export const KnownSystemSchema = z.object({
  systemId: z.number().int(),
  name: z.string(),
  discoveredDate: z.string(),
  discoveredTime: z.number(),
  gravSurveyDone: z.boolean(),
  geoSurveyDefaultDone: z.boolean(),
  x: z.number(),
  y: z.number(),
  starsCount: z.number().int().nonnegative(),
  knownJumpPointsCount: z.number().int().nonnegative(),
  surveyedBodiesCount: z.number().int().nonnegative(),
  totalKnownBodiesCount: z.number().int().nonnegative(),
});
export type KnownSystem = z.infer<typeof KnownSystemSchema>;

export const MineralDepositSchema = z.object({
  materialId: z.number().int(),
  name: MineralNameSchema,
  amount: z.number(),
  accessibility: z.number(),
});
export type MineralDeposit = z.infer<typeof MineralDepositSchema>;

export const SurveyedMineralBodySchema = z.object({
  systemBodyId: z.number().int(),
  systemId: z.number().int(),
  systemName: z.string(),
  name: z.string(),
  orbitalDistance: z.number(),
  radiusKm: z.number(),
  gravity: z.number(),
  surfaceTempK: z.number(),
  minerals: z.array(MineralDepositSchema),
});
export type SurveyedMineralBody = z.infer<typeof SurveyedMineralBodySchema>;

export const ColonySnapshotSchema = z.object({
  populationId: z.number().int(),
  systemId: z.number().int(),
  systemName: z.string(),
  systemBodyId: z.number().int(),
  bodyName: z.string(),
  name: z.string(),
  isCapital: z.boolean(),
  populationMillions: z.number(),
  efficiency: z.number(),
  unrestPoints: z.number(),
  fuelStockpile: z.number(),
  maintenanceStockpile: z.number(),
  minerals: MineralStockpileSchema,
  installations: z.record(z.string(), z.number()),
});
export type ColonySnapshot = z.infer<typeof ColonySnapshotSchema>;

export const FleetSnapshotSchema = z.object({
  fleetId: z.number().int(),
  fleetName: z.string(),
  systemId: z.number().int(),
  systemName: z.string(),
  speed: z.number(),
  shipCount: z.number().int().nonnegative(),
  totalTonnage: z.number().nonnegative(),
  isCivilian: z.boolean(),
});
export type FleetSnapshot = z.infer<typeof FleetSnapshotSchema>;

export const ShipSnapshotSchema = z.object({
  shipId: z.number().int(),
  shipName: z.string(),
  shipClassId: z.number().int(),
  className: z.string(),
  hullDescription: z.string(),
  hullAbbr: z.string(),
  sizeHs: z.number(),
  tonnage: z.number(),
  maxSpeed: z.number(),
  isCommercial: z.boolean(),
  constructedTime: z.number(),
  constructedDateIso: z.string(),
  fleetId: z.number().int(),
  fleetName: z.string(),
  systemId: z.number().int(),
  systemName: z.string(),
  fuel: z.number(),
  currentCrew: z.number().int(),
  designCrew: z.number().int(),
  crewMorale: z.number(),
});
export type ShipSnapshot = z.infer<typeof ShipSnapshotSchema>;

export const ResearchProjectSnapshotSchema = z.object({
  projectId: z.number().int(),
  techId: z.number().int(),
  techName: z.string(),
  populationId: z.number().int(),
  colonyName: z.string(),
  facilities: z.number(),
  scientistName: z.string(),
  pointsRequired: z.number(),
  paused: z.boolean(),
});
export type ResearchProjectSnapshot = z.infer<typeof ResearchProjectSnapshotSchema>;

export const KnownAlienRaceSchema = z.object({
  alienRaceId: z.number().int(),
  name: z.string(),
  abbrev: z.string(),
  firstDetectedTime: z.number(),
  firstDetectedDateIso: z.string(),
  contactStatus: z.number().int(),
  commStatus: z.number().int(),
  diplomaticPoints: z.number(),
  knownClassesCount: z.number().int().nonnegative(),
  knownShipsCount: z.number().int().nonnegative(),
});
export type KnownAlienRace = z.infer<typeof KnownAlienRaceSchema>;

export const EmpireTotalsSchema = z.object({
  totalPopulationMillions: z.number(),
  colonyCount: z.number().int().nonnegative(),
  activeShipCount: z.number().int().nonnegative(),
  navalShipCount: z.number().int().nonnegative(),
  commercialShipCount: z.number().int().nonnegative(),
  totalFleetTonnage: z.number().nonnegative(),
  knownSystemCount: z.number().int().nonnegative(),
  surveyedBodyCount: z.number().int().nonnegative(),
  surveyedMineralBodyCount: z.number().int().nonnegative(),
  activeResearchProjectsCount: z.number().int().nonnegative(),
  researchedTechCount: z.number().int().nonnegative(),
  wealthPoints: z.number(),
  totalFuelStockpile: z.number(),
  totalMinerals: MineralStockpileSchema,
  knownAlienRaceCount: z.number().int().nonnegative(),
});
export type EmpireTotals = z.infer<typeof EmpireTotalsSchema>;

export const EmpireSnapshotSchema = z.object({
  capturedAtIso: z.string(),
  anchor: GameAnchorSchema,
  totals: EmpireTotalsSchema,
  systems: z.array(KnownSystemSchema),
  surveyedMineralBodies: z.array(SurveyedMineralBodySchema),
  colonies: z.array(ColonySnapshotSchema),
  fleets: z.array(FleetSnapshotSchema),
  ships: z.array(ShipSnapshotSchema),
  researchProjects: z.array(ResearchProjectSnapshotSchema),
  knownAlienRaces: z.array(KnownAlienRaceSchema),
});
export type EmpireSnapshot = z.infer<typeof EmpireSnapshotSchema>;

export const MilestoneCategorySchema = z.enum([
  "ship_commissioning",
  "research",
  "exploration",
  "discovery",
  "colony",
  "combat",
  "first_contact",
  "diplomacy",
  "commander",
  "economy",
  "other",
]);
export type MilestoneCategory = z.infer<typeof MilestoneCategorySchema>;

export const MilestoneEventSchema = z.object({
  eventKey: z.string(),
  gameId: z.number().int(),
  raceId: z.number().int(),
  incrementId: z.number().int(),
  gameTime: z.number(),
  gameDateIso: z.string(),
  eventTypeId: z.number().int(),
  eventTypeName: z.string(),
  category: MilestoneCategorySchema,
  signalScore: z.number().int(),
  systemId: z.number().int().nullable(),
  systemName: z.string().nullable(),
  populationId: z.number().int().nullable(),
  messageText: z.string(),
  factPayload: z.record(z.string(), z.unknown()),
});
export type MilestoneEvent = z.infer<typeof MilestoneEventSchema>;

export const WealthHistoryPointSchema = z.object({
  incrementTime: z.number(),
  gameDateIso: z.string(),
  wealthAmount: z.number(),
});
export type WealthHistoryPoint = z.infer<typeof WealthHistoryPointSchema>;

export const SyncResultSchema = z.object({
  snapshotId: z.number().int(),
  isDuplicateTurn: z.boolean(),
  gameId: z.number().int(),
  raceId: z.number().int(),
  gameTime: z.number(),
  gameDateIso: z.string(),
  newMilestonesCount: z.number().int().nonnegative(),
  totalMilestonesCount: z.number().int().nonnegative(),
  wealthPointsSynced: z.number().int().nonnegative(),
  totals: EmpireTotalsSchema,
});
export type SyncResult = z.infer<typeof SyncResultSchema>;
