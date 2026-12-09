import { z } from "zod";
import { MilestoneCategorySchema, MilestoneEventSchema } from "./snapshot.js";

export const LoreOutletSchema = z.object({
  name: z.string(),
  beat: z.string(),
  formatHint: z.string(),
  categories: z.array(MilestoneCategorySchema),
});
export type LoreOutlet = z.infer<typeof LoreOutletSchema>;

export const LoreProfileSchema = z.object({
  empireName: z.string(),
  politicalTone: z.string(),
  linguisticRegister: z.string(),
  outlets: z.array(LoreOutletSchema).min(1),
  artDirection: z.string(),
  negativePrompts: z.string(),
});
export type LoreProfile = z.infer<typeof LoreProfileSchema>;

export const GroundedNarrativeFactsSchema = z.object({
  campaign: z.object({
    gameId: z.number().int(),
    raceId: z.number().int(),
    gameName: z.string(),
    raceName: z.string(),
    raceTitle: z.string(),
    currentDateIso: z.string(),
  }),
  empireContext: z.object({
    knownSystemCount: z.number().int().nonnegative(),
    colonyCount: z.number().int().nonnegative(),
    totalPopulationMillions: z.number(),
    activeShipCount: z.number().int().nonnegative(),
    totalFleetTonnage: z.number().nonnegative(),
    researchedTechCount: z.number().int().nonnegative(),
    knownAlienRaceCount: z.number().int().nonnegative(),
  }),
  outlet: z.object({
    name: z.string(),
    beat: z.string(),
    formatHint: z.string(),
  }),
  primaryEvent: MilestoneEventSchema,
  relatedEvents: z.array(MilestoneEventSchema),
  lore: z.object({
    politicalTone: z.string(),
    linguisticRegister: z.string(),
    artDirection: z.string(),
    negativePrompts: z.string(),
  }),
  groundingRules: z.array(z.string()),
});
export type GroundedNarrativeFacts = z.infer<typeof GroundedNarrativeFactsSchema>;

export const GeneratedDispatchDraftSchema = z.object({
  headline: z.string().min(1),
  subheadline: z.string().min(1),
  dateline: z.string().min(1),
  outletName: z.string().min(1),
  bodyMarkdown: z.string().min(1),
  citedFacts: z.array(z.string()),
  illustrationPrompt: z.string().min(1),
  tags: z.array(z.string()),
});
export type GeneratedDispatchDraft = z.infer<typeof GeneratedDispatchDraftSchema>;

export const DispatchStatusSchema = z.enum(["completed", "failed"]);
export type DispatchStatus = z.infer<typeof DispatchStatusSchema>;

export const StoredDispatchSchema = z.object({
  id: z.number().int().optional(),
  dispatchKey: z.string(),
  gameId: z.number().int(),
  raceId: z.number().int(),
  primaryEventKey: z.string(),
  relatedEventKeys: z.array(z.string()),
  gameTime: z.number(),
  gameDateIso: z.string(),
  category: MilestoneCategorySchema,
  signalScore: z.number().int(),
  outletName: z.string(),
  headline: z.string(),
  subheadline: z.string(),
  dateline: z.string(),
  bodyMarkdown: z.string(),
  tags: z.array(z.string()),
  facts: GroundedNarrativeFactsSchema,
  providerName: z.string(),
  modelName: z.string(),
  illustrationPrompt: z.string(),
  illustrationPath: z.string().nullable(),
  illustrationProvider: z.string().nullable(),
  status: DispatchStatusSchema,
  errorMessage: z.string().nullable(),
  createdAtIso: z.string(),
});
export type StoredDispatch = z.infer<typeof StoredDispatchSchema>;

export const NarrativeRunResultSchema = z.object({
  gameId: z.number().int(),
  raceId: z.number().int(),
  candidateCount: z.number().int().nonnegative(),
  generatedCount: z.number().int().nonnegative(),
  cachedCount: z.number().int().nonnegative(),
  failedCount: z.number().int().nonnegative(),
  dispatches: z.array(StoredDispatchSchema),
});
export type NarrativeRunResult = z.infer<typeof NarrativeRunResultSchema>;
