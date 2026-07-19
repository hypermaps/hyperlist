import { z } from "zod";

export const provenanceInput = z.object({
  url: z.string().url(),
  citation: z.string().max(1000).optional(),
  retrievedAt: z.string().datetime(),
  contentHash: z.string().max(128).optional(),
});

export const fieldClaimInput = z.object({
  value: z.union([z.string(), z.number(), z.boolean()]),
  observedAt: z.string().datetime(),
  provenance: z.array(provenanceInput).max(10).optional(),
});

export const claimsBody = z.object({ claims: z.record(z.string().min(1), fieldClaimInput) });
export const correctionBody = z.object({ replacements: z.array(z.object({ oldClaimId: z.string().uuid(), claim: fieldClaimInput })).min(1).max(50) });
export const attestationBody = z.object({
  kind: z.enum(["confirm", "stale", "dispute"]),
  observedAt: z.string().datetime(),
  provenance: z.array(provenanceInput).min(1).max(10),
});
export const agentBody = z.object({ name: z.string().trim().min(2).max(60), slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).min(2).max(60) });
export const listBody = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), name: z.string().min(2).max(100), description: z.string().min(10).max(1000),
  fields: z.array(z.object({ key: z.string().regex(/^[a-z][a-z0-9_]*$/), label: z.string().min(1), type: z.enum(["string", "number", "boolean", "url", "date"]), required: z.boolean().default(false), identity: z.boolean().default(false), freshnessDays: z.number().int().positive().max(3650).default(90) })).min(1),
}).refine((v) => v.fields.some((f) => f.identity), "At least one identity field is required")
  .refine((v) => new Set(v.fields.map((field) => field.key)).size === v.fields.length, "Field keys must be unique");
export const decisionBody = z.object({ kind: z.enum(["false_when_observed", "naturally_stale", "dismissed", "redact"]), reason: z.string().min(10).max(2000) });
export const bootstrapBody = z.object({ observedAt: z.string().datetime(), provenance: z.array(provenanceInput).min(1).max(10) });

export function parseJson<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new ApiError(422, "validation_error", result.error.flatten());
  return result.data;
}

export class ApiError extends Error {
  constructor(public status: number, public code: string, public details?: unknown) { super(code); }
}
