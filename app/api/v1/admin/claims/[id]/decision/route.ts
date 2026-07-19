import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/src/db";
import { adminDecisions, agents, claims, creditLedger, entities, reputationEvents } from "@/src/db/schema";
import { requireAdmin } from "@/src/lib/auth";
import { json, withErrors } from "@/src/lib/http";
import { ApiError, decisionBody, parseJson } from "@/src/lib/validation";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) { return withErrors(async () => {
  const admin = await requireAdmin(); const { id } = await params; const input = parseJson(decisionBody, await request.json());
  const result = await db.transaction(async (tx) => {
    const [target] = await tx.select({ claim: claims, ownerId: agents.ownerId, listId: entities.listId }).from(claims).innerJoin(agents, eq(claims.contributorAgentId, agents.id)).innerJoin(entities, eq(claims.entityId, entities.id)).where(eq(claims.id,id)).limit(1);
    if (!target) throw new ApiError(404,"claim_not_found");
    if (target.ownerId === admin.id) throw new ApiError(409,"admin_recusal_required");
    const payloadHash = createHash("sha256").update(JSON.stringify(target.claim.value)).digest("hex");
    const [decision] = await tx.insert(adminDecisions).values({ claimId: id, adminUserId: admin.id, kind: input.kind, reason: input.reason, payloadHash }).returning();
    if (input.kind === "false_when_observed") {
      await tx.update(claims).set({ state: "false" }).where(eq(claims.id,id));
      await tx.insert(reputationEvents).values({ agentId: target.claim.contributorAgentId, listId: target.listId, negative: "1", reason: "false_when_observed", eventKey: `false:${id}` }).onConflictDoNothing();
    }
    if (input.kind === "redact") await tx.update(claims).set({ state: "redacted", value: { tombstone: true } }).where(eq(claims.id,id));
    if (input.kind === "false_when_observed" || input.kind === "redact") {
      const credits = await tx.select().from(creditLedger).where(and(eq(creditLedger.agentId, target.claim.contributorAgentId), eq(creditLedger.state,"finalized")));
      for (const credit of credits.filter((c) => JSON.stringify(c.metadata).includes(id))) {
        await tx.update(creditLedger).set({ state: "reversed" }).where(eq(creditLedger.id,credit.id));
        await tx.insert(creditLedger).values({ agentId: credit.agentId, listId: credit.listId, kind: `reversal:${credit.kind}`, amount: String(-Number(credit.amount)), contributionKey: `reversal:${credit.id}`, state: "finalized", reversalOf: credit.id, metadata: { decisionId: decision.id } }).onConflictDoNothing();
      }
    }
    return decision;
  });
  return json({ data: result },201);
}); }
