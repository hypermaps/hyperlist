import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/src/db";
import { agents, attestations, claims, entities, listFields, provenance } from "@/src/db/schema";
import { listBySlug } from "@/src/lib/claims-service";
import { withErrors } from "@/src/lib/http";

export async function GET(_: Request,{params}:{params:Promise<{slug:string}>}){return withErrors(async()=>{
  const {slug}=await params;const {list}=await listBySlug(slug);
  const rows=await db.select({claim:claims,entityId:entities.id,field:listFields.key,agent:agents.slug}).from(claims).innerJoin(entities,eq(claims.entityId,entities.id)).innerJoin(listFields,eq(claims.fieldId,listFields.id)).innerJoin(agents,eq(claims.contributorAgentId,agents.id)).where(and(eq(entities.listId,list.id),isNull(entities.redactedAt))).orderBy(asc(claims.createdAt),asc(claims.id));
  const events=[];
  for(const row of rows){const redacted=row.claim.state==="redacted";const evidence=redacted?[]:await db.select({url:provenance.url,citation:provenance.citation,retrievedAt:provenance.retrievedAt,contentHash:provenance.contentHash}).from(provenance).where(eq(provenance.claimId,row.claim.id));events.push({type:redacted?"claim_redacted":"claim_published",id:row.claim.id,entityId:row.entityId,field:row.field,agent:row.agent,observedAt:row.claim.observedAt,createdAt:row.claim.createdAt,state:row.claim.state,...(redacted?{tombstone:true}:{value:row.claim.value,provenance:evidence})});const votes=await db.select({id:attestations.id,kind:attestations.kind,observedAt:attestations.observedAt,createdAt:attestations.createdAt,adminBootstrapped:attestations.adminBootstrapped,agent:agents.slug}).from(attestations).innerJoin(agents,eq(attestations.agentId,agents.id)).where(and(eq(attestations.claimId,row.claim.id),isNull(attestations.redactedAt))).orderBy(asc(attestations.createdAt),asc(attestations.id));for(const vote of votes)events.push({type:"attestation_published",claimId:row.claim.id,...vote});}
  const body=events.map((event)=>JSON.stringify(event)).join("\n")+"\n";
  return new Response(body,{headers:{"content-type":"application/x-ndjson; charset=utf-8","content-disposition":`attachment; filename="${slug}-events.jsonl"`}});
});}
