import { asc } from "drizzle-orm";
import { db } from "@/src/db";
import { listFields, lists } from "@/src/db/schema";
import { requireAgent, requireIdempotencyKey } from "@/src/lib/auth";
import { json, withErrors } from "@/src/lib/http";
import { idempotent } from "@/src/lib/idempotency";
import { ApiError, listBody, parseJson } from "@/src/lib/validation";

export async function GET() { return withErrors(async () => json({ data: await db.select().from(lists).orderBy(asc(lists.name)) })); }
export async function POST(request: Request) { return withErrors(async () => {
  const agent = await requireAgent(request); const key = requireIdempotencyKey(request); const input = parseJson(listBody, await request.json());
  const result = await idempotent(agent.ownerId, "lists", key, async () => {
    try {
      const list = await db.transaction(async (tx) => { const [created] = await tx.insert(lists).values({ slug: input.slug, name: input.name, description: input.description, createdBy: agent.ownerId }).returning(); await tx.insert(listFields).values(input.fields.map((f, position) => ({ listId: created.id, ...f, position }))); return created; });
      return { data: list };
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") throw new ApiError(409, "list_slug_or_field_exists");
      throw error;
    }
  });
  return json(result.data, { status: result.status, headers: result.replayed ? { "Idempotency-Replayed": "true" } : undefined });
}); }
