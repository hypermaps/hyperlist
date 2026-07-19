import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/src/db";
import { agents } from "@/src/db/schema";
import { requireAdmin, requireIdempotencyKey } from "@/src/lib/auth";
import { addAttestation } from "@/src/lib/claims-service";
import { json, withErrors } from "@/src/lib/http";
import { idempotent } from "@/src/lib/idempotency";
import { ApiError, bootstrapBody, parseJson } from "@/src/lib/validation";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) { return withErrors(async () => {
  const admin = await requireAdmin(); const { id } = await params; const key = requireIdempotencyKey(request); const input = parseJson(bootstrapBody, await request.json());
  const [agent] = await db.select({ id: agents.id, ownerId: agents.ownerId }).from(agents).where(and(eq(agents.ownerId,admin.id),isNull(agents.revokedAt))).limit(1);
  if (!agent) throw new ApiError(409,"admin_agent_required");
  const result = await idempotent(admin.id,`admin/claims/${id}/bootstrap`,key,()=>addAttestation(id,agent,{kind:"confirm",...input},{adminBootstrap:true}));
  return json(result.data,{status:result.status,headers:result.replayed?{"Idempotency-Replayed":"true"}:undefined});
}); }
