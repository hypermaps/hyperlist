import { eq } from "drizzle-orm";
import { db } from "@/src/db";
import { entities, lists } from "@/src/db/schema";
import { requireAgent, requireIdempotencyKey } from "@/src/lib/auth";
import { submitClaims } from "@/src/lib/claims-service";
import { json, withErrors } from "@/src/lib/http";
import { idempotent } from "@/src/lib/idempotency";
import { claimsBody, parseJson, ApiError } from "@/src/lib/validation";
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) { return withErrors(async () => { const { id } = await params; const agent = await requireAgent(request); const key = requireIdempotencyKey(request); const input = parseJson(claimsBody, await request.json()); const [row] = await db.select({ slug: lists.slug }).from(entities).innerJoin(lists, eq(entities.listId, lists.id)).where(eq(entities.id, id)).limit(1); if (!row) throw new ApiError(404,"entity_not_found"); const result = await idempotent(agent.ownerId, `items/${id}/claims`, key, () => submitClaims(row.slug, agent, input.claims, id)); return json(result.data, { status: result.status, headers: result.replayed ? { "Idempotency-Replayed": "true" } : undefined }); }); }
