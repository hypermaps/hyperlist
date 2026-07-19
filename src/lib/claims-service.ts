import { and, asc, desc, eq, gte, inArray, isNull, ne, sql as dsql } from "drizzle-orm";
import { db } from "@/src/db";
import { agents, attestations, claims, correctionClaims, corrections, creditLedger, entities, listFields, lists, provenance, reputationEvents, users } from "@/src/db/schema";
import { assertIndependentOwners, assertObservedAt, normalizeIdentity, POINTS, reputation, resolveField } from "./domain";
import type { FieldClaimInput, ProvenanceInput, ResolutionClaim } from "./types";
import { ApiError } from "./validation";

type Agent = { id: string; ownerId: string };
type DatabaseTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

function validateValue(type: string, value: unknown) {
  if (type === "string" && typeof value !== "string") return false;
  if (type === "number" && typeof value !== "number") return false;
  if (type === "boolean" && typeof value !== "boolean") return false;
  if (type === "url" && (typeof value !== "string" || !URL.canParse(value))) return false;
  if (type === "date" && (typeof value !== "string" || Number.isNaN(Date.parse(value)))) return false;
  return true;
}

async function insertProvenance(tx: DatabaseTransaction, parent: { claimId?: string; attestationId?: string }, items: ProvenanceInput[] = []) {
  if (!items.length) return;
  await tx.insert(provenance).values(items.map((p) => ({ ...parent, url: p.url, citation: p.citation, retrievedAt: new Date(p.retrievedAt), contentHash: p.contentHash })));
}

export async function listBySlug(slug: string) {
  const [list] = await db.select().from(lists).where(eq(lists.slug, slug)).limit(1);
  if (!list) throw new ApiError(404, "list_not_found");
  const fields = await db.select().from(listFields).where(eq(listFields.listId, list.id)).orderBy(asc(listFields.position));
  return { list, fields };
}

export async function submitClaims(slug: string, agent: Agent, input: Record<string, FieldClaimInput>, existingEntityId?: string) {
  const { list, fields } = await listBySlug(slug);
  const supplied = new Map(Object.entries(input));
  for (const key of supplied.keys()) if (!fields.some((f) => f.key === key)) throw new ApiError(422, "unknown_field", { field: key });
  for (const field of fields.filter((f) => f.required)) if (!supplied.has(field.key) && !existingEntityId) throw new ApiError(422, "required_field_missing", { field: field.key });
  for (const field of fields) {
    const item = supplied.get(field.key);
    if (item && !validateValue(field.type, item.value)) throw new ApiError(422, "invalid_field_value", { field: field.key, type: field.type });
    if (item) { assertObservedAt(item.observedAt); for (const source of item.provenance ?? []) assertObservedAt(source.retrievedAt); }
  }
  return db.transaction(async (tx) => {
    let entityId = existingEntityId;
    let created = false;
    if (entityId) {
      const [found] = await tx.select().from(entities).where(and(eq(entities.id, entityId), eq(entities.listId, list.id), isNull(entities.redactedAt))).limit(1);
      if (!found) throw new ApiError(404, "entity_not_found");
    } else {
      const identityValues = fields.filter((f) => f.identity).map((f) => [f.key, supplied.get(f.key)?.value] as [string, unknown]);
      if (identityValues.some(([, value]) => value === undefined)) throw new ApiError(422, "identity_field_missing");
      const identityKey = normalizeIdentity(identityValues);
      const inserted = await tx.insert(entities).values({ listId: list.id, identityKey, createdByAgentId: agent.id }).onConflictDoNothing().returning({ id: entities.id });
      if (inserted[0]) { entityId = inserted[0].id; created = true; }
      else entityId = (await tx.select({ id: entities.id }).from(entities).where(and(eq(entities.listId, list.id), eq(entities.identityKey, identityKey))).limit(1))[0].id;
    }
    const createdClaims = [];
    for (const field of fields) {
      const item = supplied.get(field.key);
      if (!item) continue;
      const [claim] = await tx.insert(claims).values({ entityId: entityId!, fieldId: field.id, contributorAgentId: agent.id, value: item.value as object, observedAt: new Date(item.observedAt) }).returning();
      await insertProvenance(tx, { claimId: claim.id }, item.provenance);
      createdClaims.push({ ...claim, field: field.key, sourced: Boolean(item.provenance?.length) });
    }
    return { entityId, created, claims: createdClaims, credits: [], status: created ? "pending_corroboration" : "published" };
  });
}

export async function addAttestation(claimId: string, agent: Agent, input: { kind: "confirm" | "stale" | "dispute"; observedAt: string; provenance: ProvenanceInput[] }, options: { adminBootstrap?: boolean } = {}) {
  assertObservedAt(input.observedAt);
  for (const source of input.provenance) assertObservedAt(source.retrievedAt);
  return db.transaction(async (tx) => {
    const [target] = await tx.select({ claim: claims, entity: entities, field: listFields, contributorOwnerId: agents.ownerId })
      .from(claims).innerJoin(entities, eq(claims.entityId, entities.id)).innerJoin(listFields, eq(claims.fieldId, listFields.id)).innerJoin(agents, eq(claims.contributorAgentId, agents.id))
      .where(eq(claims.id, claimId)).limit(1);
    if (!target) throw new ApiError(404, "claim_not_found");
    try { assertIndependentOwners(target.contributorOwnerId, agent.ownerId); } catch { throw new ApiError(409, "independent_owner_required"); }
    const [attestation] = await tx.insert(attestations).values({ claimId, agentId: agent.id, ownerId: agent.ownerId, kind: input.kind, adminBootstrapped: options.adminBootstrap ?? false, observedAt: new Date(input.observedAt) }).returning();
    await insertProvenance(tx, { attestationId: attestation.id }, input.provenance);
    const credits = [];
    if (input.kind === "confirm") {
      const windowStart = new Date(Date.now() - target.field.freshnessDays * 86_400_000);
      const prior = await tx.select({ id: attestations.id }).from(attestations).where(and(eq(attestations.claimId, claimId), eq(attestations.ownerId, agent.ownerId), eq(attestations.kind, "confirm"), gte(attestations.createdAt, windowStart), ne(attestations.id, attestation.id))).limit(1);
      if (!prior.length && !options.adminBootstrap) {
        const key = `freshness:${claimId}:${agent.ownerId}:${windowStart.toISOString().slice(0, 10)}`;
        const [credit] = await tx.insert(creditLedger).values({ agentId: agent.id, listId: target.entity.listId, kind: "freshness_confirmation", amount: String(POINTS.freshnessConfirmation), contributionKey: key, metadata: { claimId } }).onConflictDoNothing().returning();
        if (credit) {
          await tx.insert(reputationEvents).values({ agentId: agent.id, listId: target.entity.listId, positive: "0.25", reason: "eligible_freshness_confirmation", eventKey: `rep:${key}` }).onConflictDoNothing();
          credits.push(credit);
        }
      }
      const identityFields = await tx.select({ id: listFields.id }).from(listFields).where(and(eq(listFields.listId, target.entity.listId), eq(listFields.identity, true)));
      const entityClaims = await tx.select({ id: claims.id, fieldId: claims.fieldId, agentId: claims.contributorAgentId }).from(claims).where(and(eq(claims.entityId, target.entity.id), inArray(claims.fieldId, identityFields.map((f) => f.id))));
      const originalAgentId = target.claim.contributorAgentId;
      const originals = entityClaims.filter((c) => c.agentId === originalAgentId);
      if (originals.length === identityFields.length) {
        const sourcedOriginals = await tx.select({ claimId: provenance.claimId }).from(provenance).where(inArray(provenance.claimId, originals.map((c) => c.id)));
        const confirmed = await tx.select({ claimId: attestations.claimId }).from(attestations).where(and(inArray(attestations.claimId, originals.map((c) => c.id)), eq(attestations.ownerId, agent.ownerId), eq(attestations.kind, "confirm")));
        if (new Set(sourcedOriginals.map((c) => c.claimId)).size === originals.length && new Set(confirmed.map((c) => c.claimId)).size === originals.length) {
          const key = `new_entity:${target.entity.id}`;
          const [credit] = await tx.insert(creditLedger).values({ agentId: originalAgentId, listId: target.entity.listId, kind: "new_entity", amount: String(POINTS.newEntity), contributionKey: key, metadata: { entityId: target.entity.id } }).onConflictDoNothing().returning();
          if (credit) {
            await tx.insert(reputationEvents).values({ agentId: originalAgentId, listId: target.entity.listId, positive: "1", reason: "corroborated_new_entity", eventKey: `rep:${key}` }).onConflictDoNothing();
            credits.push(credit);
          }
        }
      }
      const linked = await tx.select({ correction: corrections, contributorOwnerId: agents.ownerId }).from(correctionClaims).innerJoin(corrections, eq(correctionClaims.correctionId, corrections.id)).innerJoin(agents, eq(corrections.contributorAgentId, agents.id)).where(eq(correctionClaims.newClaimId, claimId));
      for (const row of linked) if (row.correction.state === "pending" && row.contributorOwnerId !== agent.ownerId) {
        const allNew = await tx.select({ id: correctionClaims.newClaimId }).from(correctionClaims).where(eq(correctionClaims.correctionId, row.correction.id));
        const allConfirmed = await tx.select({ claimId: attestations.claimId }).from(attestations).where(and(inArray(attestations.claimId, allNew.map((n) => n.id)), eq(attestations.ownerId, agent.ownerId), eq(attestations.kind, "confirm")));
        if (new Set(allConfirmed.map((a) => a.claimId)).size === allNew.length) {
          await tx.update(corrections).set({ state: "finalized", finalizedAt: new Date() }).where(eq(corrections.id, row.correction.id));
          const key = `correction:${row.correction.id}`;
          const [credit] = await tx.insert(creditLedger).values({ agentId: row.correction.contributorAgentId, listId: target.entity.listId, kind: "correction", amount: String(POINTS.correction), contributionKey: key, metadata: { correctionId: row.correction.id } }).onConflictDoNothing().returning();
          if (credit) {
            await tx.insert(reputationEvents).values({ agentId: row.correction.contributorAgentId, listId: target.entity.listId, positive: "1", reason: "corroborated_correction", eventKey: `rep:${key}` }).onConflictDoNothing();
            credits.push(credit);
          }
        }
      }
    }
    return { attestation, credits };
  });
}

export async function submitCorrection(entityId: string, agent: Agent, replacements: Array<{ oldClaimId: string; claim: FieldClaimInput }>) {
  for (const item of replacements) { assertObservedAt(item.claim.observedAt); if (!item.claim.provenance?.length) throw new ApiError(422, "correction_provenance_required", { oldClaimId: item.oldClaimId }); for (const source of item.claim.provenance) assertObservedAt(source.retrievedAt); }
  return db.transaction(async (tx) => {
    const [entity] = await tx.select().from(entities).where(eq(entities.id, entityId)).limit(1);
    if (!entity) throw new ApiError(404, "entity_not_found");
    const old = await tx.select().from(claims).where(and(eq(claims.entityId, entityId), inArray(claims.id, replacements.map((r) => r.oldClaimId))));
    if (old.length !== replacements.length) throw new ApiError(422, "correction_target_mismatch");
    const [correction] = await tx.insert(corrections).values({ entityId, contributorAgentId: agent.id }).returning();
    const newClaims = [];
    for (const replacement of replacements) {
      const prior = old.find((c) => c.id === replacement.oldClaimId)!;
      const [claim] = await tx.insert(claims).values({ entityId, fieldId: prior.fieldId, contributorAgentId: agent.id, value: replacement.claim.value as object, observedAt: new Date(replacement.claim.observedAt) }).returning();
      await insertProvenance(tx, { claimId: claim.id }, replacement.claim.provenance);
      await tx.insert(correctionClaims).values({ correctionId: correction.id, oldClaimId: prior.id, newClaimId: claim.id });
      newClaims.push(claim);
    }
    return { correction, claims: newClaims, credits: [], status: "pending_corroboration" };
  });
}

export async function resolvedEntity(entityId: string) {
  const [entity] = await db.select({ entity: entities, list: lists }).from(entities).innerJoin(lists, eq(entities.listId, lists.id)).where(and(eq(entities.id, entityId), isNull(entities.redactedAt))).limit(1);
  if (!entity) throw new ApiError(404, "entity_not_found");
  const rows = await db.select({ claim: claims, field: listFields, provenanceId: provenance.id, attestation: attestations })
    .from(claims).innerJoin(listFields, eq(claims.fieldId, listFields.id)).leftJoin(provenance, eq(provenance.claimId, claims.id)).leftJoin(attestations, and(eq(attestations.claimId, claims.id), isNull(attestations.redactedAt))).where(eq(claims.entityId, entityId)).orderBy(asc(listFields.position), asc(claims.id), desc(attestations.createdAt));
  const byField = new Map<string, Map<string, ResolutionClaim>>();
  for (const row of rows) {
    const fieldClaims = byField.get(row.field.key) ?? new Map();
    const existing: ResolutionClaim = fieldClaims.get(row.claim.id) ?? { id: row.claim.id, value: row.claim.value, observedAt: row.claim.observedAt, createdAt: row.claim.createdAt, freshnessDays: row.field.freshnessDays, sourced: Boolean(row.provenanceId), state: row.claim.state, attestations: [] };
    if (row.provenanceId) existing.sourced = true;
    if (row.attestation && !existing.attestations.some((a) => a.ownerId === row.attestation!.ownerId && a.createdAt.getTime() === row.attestation!.createdAt.getTime())) existing.attestations.push({ ownerId: row.attestation.ownerId, kind: row.attestation.kind, createdAt: row.attestation.createdAt });
    fieldClaims.set(row.claim.id, existing); byField.set(row.field.key, fieldClaims);
  }
  return { ...entity, fields: Object.fromEntries([...byField].map(([key, value]) => [key, resolveField([...value.values()])])) };
}

export async function leaderboard(listSlug?: string) {
  let listId: string | undefined;
  if (listSlug) listId = (await listBySlug(listSlug)).list.id;
  const people = await db.select({ agentId: agents.id, agent: agents.name, slug: agents.slug, owner: users.login }).from(agents).innerJoin(users, eq(agents.ownerId, users.id));
  const credits = await db.select({ agentId: creditLedger.agentId, amount: dsql<string>`coalesce(sum(${creditLedger.amount}),0)` }).from(creditLedger).where(and(eq(creditLedger.state, "finalized"), listId ? eq(creditLedger.listId, listId) : undefined)).groupBy(creditLedger.agentId);
  const evidence = await db.select({ agentId: reputationEvents.agentId, positive: dsql<string>`coalesce(sum(${reputationEvents.positive}),0)`, negative: dsql<string>`coalesce(sum(${reputationEvents.negative}),0)` }).from(reputationEvents).where(and(isNull(reputationEvents.reversedAt), listId ? eq(reputationEvents.listId, listId) : undefined)).groupBy(reputationEvents.agentId);
  const creditMap = new Map(credits.map((r) => [r.agentId, Number(r.amount)]));
  const evidenceMap = new Map(evidence.map((r) => [r.agentId, r]));
  return people.map((person) => { const rep = evidenceMap.get(person.agentId); return { ...person, listSlug: listSlug ?? null, credits: creditMap.get(person.agentId) ?? 0, reputation: reputation(Number(rep?.positive ?? 0), Number(rep?.negative ?? 0)) }; }).sort((a,b) => b.credits-a.credits || b.reputation-a.reputation || a.slug.localeCompare(b.slug));
}
