import { z } from "zod";
import { StoredDispatchSchema } from "./narrative.js";
import {
  EmpireSnapshotSchema,
  EmpireTotalsSchema,
  MilestoneEventSchema,
  WealthHistoryPointSchema,
} from "./snapshot.js";

export const SnapshotTimelinePointSchema = z.object({
  id: z.number().int(),
  gameId: z.number().int(),
  raceId: z.number().int(),
  gameTime: z.number(),
  gameDateIso: z.string(),
  capturedAtIso: z.string(),
  totals: EmpireTotalsSchema,
});
export type SnapshotTimelinePointContract = z.infer<typeof SnapshotTimelinePointSchema>;

export const StoredCampaignSchema = z.object({
  gameId: z.number().int(),
  raceId: z.number().int(),
  gameName: z.string(),
  raceName: z.string(),
  raceTitle: z.string(),
  startYear: z.number().int(),
  lastGameTime: z.number(),
  lastSyncedAtIso: z.string(),
});
export type StoredCampaign = z.infer<typeof StoredCampaignSchema>;

export const CampaignOverviewSchema = z.object({
  snapshot: EmpireSnapshotSchema,
  timeline: z.array(SnapshotTimelinePointSchema),
  wealthHistory: z.array(WealthHistoryPointSchema),
  milestones: z.array(MilestoneEventSchema),
  dispatches: z.array(StoredDispatchSchema),
});
export type CampaignOverview = z.infer<typeof CampaignOverviewSchema>;

export const NarrateRequestSchema = z.object({
  provider: z.enum(["mock", "ollama", "openai"]).optional(),
  illustrations: z.enum(["mock", "openai", "none"]).optional(),
  model: z.string().min(1).optional(),
  limit: z.number().int().min(1).max(50).optional(),
  minSignalScore: z.number().int().min(0).max(100).optional(),
  onlyUncovered: z.boolean().optional(),
});
export type NarrateRequest = z.infer<typeof NarrateRequestSchema>;
