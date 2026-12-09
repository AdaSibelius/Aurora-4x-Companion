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
  gravSurveyedLocationsCount: z.number().int().nonnegative().default(0),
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
  techFieldName: z.string().default("General"),
  populationId: z.number().int(),
  colonyName: z.string(),
  facilities: z.number(),
  scientistName: z.string(),
  scientistSpecField: z.string().nullable().default(null),
  specialtyMatch: z.boolean().default(false),
  scientistResearchBonus: z.number().nullable().default(null),
  pointsRequired: z.number(),
  paused: z.boolean(),
});
export type ResearchProjectSnapshot = z.infer<typeof ResearchProjectSnapshotSchema>;

export const QueuedResearchSchema = z.object({
  populationId: z.number().int(),
  colonyName: z.string(),
  techId: z.number().int(),
  techName: z.string(),
  researchOrder: z.number().int(),
  currentProjectId: z.number().int(),
});
export type QueuedResearch = z.infer<typeof QueuedResearchSchema>;

export const ResearchSummarySchema = z.object({
  totalLabs: z.number().nonnegative(),
  activeLabs: z.number().nonnegative(),
  idleLabs: z.number().nonnegative(),
  queuedProjects: z.array(QueuedResearchSchema),
});
export type ResearchSummary = z.infer<typeof ResearchSummarySchema>;

export const MineralEconomyRowSchema = z.object({
  materialId: z.number().int(),
  name: MineralNameSchema,
  currentStockpile: z.number(),
  surveyedReserves: z.number(),
  surveyedBodiesCount: z.number().int().nonnegative(),
  annualIncome: z.number(),
  annualBurn: z.number(),
  netAnnualFlow: z.number(),
  runwayYears: z.number().nullable(),
  incomeBySource: z.record(z.string(), z.number()),
  burnBySource: z.record(z.string(), z.number()),
});
export type MineralEconomyRow = z.infer<typeof MineralEconomyRowSchema>;

export const IndustrialProjectSnapshotSchema = z.object({
  projectId: z.number().int(),
  populationId: z.number().int(),
  colonyName: z.string(),
  description: z.string(),
  amountRemaining: z.number(),
  partialCompletion: z.number(),
  prodPerUnit: z.number(),
  percentage: z.number(),
  paused: z.boolean(),
  queue: z.number().int(),
});
export type IndustrialProjectSnapshot = z.infer<typeof IndustrialProjectSnapshotSchema>;

export const ShipyardSnapshotSchema = z.object({
  shipyardId: z.number().int(),
  populationId: z.number().int(),
  colonyName: z.string(),
  name: z.string(),
  syType: z.enum(["Naval", "Commercial"]),
  slipways: z.number(),
  capacity: z.number(),
  buildClassName: z.string().nullable(),
  retoolClassName: z.string().nullable(),
  taskType: z.number().int(),
  requiredBp: z.number(),
  completedBp: z.number(),
  paused: z.boolean(),
});
export type ShipyardSnapshot = z.infer<typeof ShipyardSnapshotSchema>;

export const ShipyardTaskSnapshotSchema = z.object({
  taskId: z.number().int(),
  shipyardId: z.number().int(),
  shipyardName: z.string(),
  unitName: z.string(),
  className: z.string(),
  totalBp: z.number(),
  completedBp: z.number(),
  paused: z.boolean(),
});
export type ShipyardTaskSnapshot = z.infer<typeof ShipyardTaskSnapshotSchema>;

export const ProductionPipelineSchema = z.object({
  industrialProjects: z.array(IndustrialProjectSnapshotSchema),
  shipyards: z.array(ShipyardSnapshotSchema),
  shipyardTasks: z.array(ShipyardTaskSnapshotSchema),
});
export type ProductionPipeline = z.infer<typeof ProductionPipelineSchema>;

export const ShippingLineSnapshotSchema = z.object({
  shippingLineId: z.number().int(),
  lineName: z.string(),
  shortName: z.string(),
  wealthBalance: z.number(),
  lastDividendPaid: z.number(),
  maxAssets: z.number(),
  activeShipsCount: z.number().int().nonnegative(),
  totalTonnage: z.number().nonnegative(),
  cargoCapacity: z.number().nonnegative(),
  colonistCapacity: z.number().nonnegative(),
});
export type ShippingLineSnapshot = z.infer<typeof ShippingLineSnapshotSchema>;

export const InstallationContractSnapshotSchema = z.object({
  populationId: z.number().int(),
  colonyName: z.string(),
  installationName: z.string(),
  amount: z.number(),
  isExport: z.boolean(),
  nonEssential: z.boolean(),
});
export type InstallationContractSnapshot = z.infer<
  typeof InstallationContractSnapshotSchema
>;

export const ColonistFlowSnapshotSchema = z.object({
  populationId: z.number().int(),
  colonyName: z.string(),
  colonistDestination: z.number().int(),
  availableColonistsMillions: z.number(),
  populationMillions: z.number(),
});
export type ColonistFlowSnapshot = z.infer<typeof ColonistFlowSnapshotSchema>;

export const CivilianEconomySchema = z.object({
  shippingLines: z.array(ShippingLineSnapshotSchema),
  totalCivilianShips: z.number().int().nonnegative(),
  totalCivilianTonnage: z.number().nonnegative(),
  recentTripsCount: z.number().int().nonnegative(),
  colonistTripsCount: z.number().int().nonnegative(),
  contractTripsCount: z.number().int().nonnegative(),
  fuelTripsCount: z.number().int().nonnegative(),
  recentRevenue: z.number(),
  installationContracts: z.array(InstallationContractSnapshotSchema),
  colonistFlows: z.array(ColonistFlowSnapshotSchema),
});
export type CivilianEconomy = z.infer<typeof CivilianEconomySchema>;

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
  researchSummary: ResearchSummarySchema.default({
    totalLabs: 0,
    activeLabs: 0,
    idleLabs: 0,
    queuedProjects: [],
  }),
  mineralEconomy: z.array(MineralEconomyRowSchema).default([]),
  productionPipeline: ProductionPipelineSchema.default({
    industrialProjects: [],
    shipyards: [],
    shipyardTasks: [],
  }),
  civilianEconomy: CivilianEconomySchema.default({
    shippingLines: [],
    totalCivilianShips: 0,
    totalCivilianTonnage: 0,
    recentTripsCount: 0,
    colonistTripsCount: 0,
    contractTripsCount: 0,
    fuelTripsCount: 0,
    recentRevenue: 0,
    installationContracts: [],
    colonistFlows: [],
  }),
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
