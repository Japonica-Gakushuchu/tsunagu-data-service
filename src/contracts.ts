import { z } from "zod";

export const analysisIdentitySchema = z.object({
  family_id: z.string().min(1).max(128),
  person_id: z.string().min(1).max(128),
}).strict();

export const storedAnalysisSchema = z.object({
  call_id: z.string().min(1).max(128),
  family_id: z.string().min(1).max(128),
  person_id: z.string().min(1).max(128),
  // Legacy field name retained for rolling-deployment compatibility. The
  // service derives and persists a short summary from `analysis` instead.
  transcript: z.string().max(1_000_000),
  analysis: z.record(z.string(), z.unknown()),
  analyzed_at: z.iso.datetime(),
}).strict();

export const historyQuerySchema = analysisIdentitySchema.extend({
  before: z.iso.datetime(),
  max_age_days: z.coerce.number().int().min(1).max(3_650).default(30),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  exclude_call_id: z.string().min(1).max(128).optional(),
}).strict();

export type StoredAnalysisInput = z.infer<typeof storedAnalysisSchema>;
