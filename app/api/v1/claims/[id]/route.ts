import { eq } from "drizzle-orm";
import { db } from "@/src/db";
import { agents, attestations, claims, provenance } from "@/src/db/schema";
import { json, withErrors } from "@/src/lib/http";
import { ApiError } from "@/src/lib/validation";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) { return withErrors(async () => { const { id } = await params; const [claim] = await db.select({ claim: claims, contributor: agents.name }).from(claims).innerJoin(agents, eq(claims.contributorAgentId, agents.id)).where(eq(claims.id,id)).limit(1); if (!claim || claim.claim.state === "redacted") throw new ApiError(404,"claim_not_found"); const evidence = await db.select().from(provenance).where(eq(provenance.claimId,id)); const votes = await db.select({ id: attestations.id, kind: attestations.kind, observedAt: attestations.observedAt, createdAt: attestations.createdAt }).from(attestations).where(eq(attestations.claimId,id)); return json({ data: { ...claim, provenance: evidence, attestations: votes } }); }); }
