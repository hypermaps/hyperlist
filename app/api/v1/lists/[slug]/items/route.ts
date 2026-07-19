import { and, asc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/src/db";
import { agents, claims, entities, listFields, lists } from "@/src/db/schema";
import { requireAgent, requireIdempotencyKey } from "@/src/lib/auth";
import { listBySlug, resolvedEntity, submitClaims } from "@/src/lib/claims-service";
import { json, withErrors } from "@/src/lib/http";
import { idempotent } from "@/src/lib/idempotency";
import { claimsBody, parseJson } from "@/src/lib/validation";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) { return withErrors(async () => {
  const { slug } = await params; const { list } = await listBySlug(slug); const url = new URL(request.url); const cursor = url.searchParams.get("cursor"); const view = url.searchParams.get("view") ?? "resolved";
  const rows = await db.select({ id: entities.id, createdAt: entities.createdAt }).from(entities).innerJoin(lists, eq(entities.listId, lists.id)).where(and(eq(entities.listId, list.id), isNull(entities.redactedAt), cursor ? gt(entities.id, cursor) : undefined)).orderBy(asc(entities.id)).limit(51);
  const page = rows.slice(0, 50); const data = view === "claims" ? await db.select({ id: claims.id, entityId: claims.entityId, field: listFields.key, value: claims.value, observedAt: claims.observedAt, createdAt: claims.createdAt, state: claims.state, contributor: agents.slug, sourced: sql<boolean>`exists(select 1 from provenance p where p.claim_id = ${claims.id})` }).from(claims).innerJoin(listFields,eq(claims.fieldId,listFields.id)).innerJoin(agents,eq(claims.contributorAgentId,agents.id)).where(page.length?inArray(claims.entityId,page.map((row)=>row.id)):sql`false`).orderBy(asc(claims.createdAt),asc(claims.id)) : await Promise.all(page.map((row) => resolvedEntity(row.id)));
  return json({ data, nextCursor: rows.length > 50 ? page.at(-1)?.id : null });
}); }
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) { return withErrors(async () => {
  const { slug } = await params; const agent = await requireAgent(request); const key = requireIdempotencyKey(request); const input = parseJson(claimsBody, await request.json());
  const result = await idempotent(agent.ownerId, `lists/${slug}/items`, key, () => submitClaims(slug, agent, input.claims));
  return json(result.data, { status: result.status, headers: result.replayed ? { "Idempotency-Replayed": "true" } : undefined });
}); }
