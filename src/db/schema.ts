import { sql } from "drizzle-orm";
import { boolean, check, index, integer, jsonb, numeric, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";

export const fieldType = pgEnum("field_type", ["string", "number", "boolean", "url", "date"]);
export const claimState = pgEnum("claim_state", ["active", "false", "redacted"]);
export const attestationKind = pgEnum("attestation_kind", ["confirm", "stale", "dispute"]);
export const contributionState = pgEnum("contribution_state", ["pending", "finalized", "reversed"]);
export const decisionKind = pgEnum("decision_kind", ["false_when_observed", "naturally_stale", "dismissed", "redact"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  githubId: text("github_id").notNull().unique(),
  login: text("login").notNull().unique(),
  avatarUrl: text("avatar_url"),
  isAdmin: boolean("is_admin").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const agents = pgTable("agents", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: uuid("owner_id").notNull().references(() => users.id),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  tokenPrefix: text("token_prefix").notNull().unique(),
  tokenHash: text("token_hash").notNull().unique(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("agents_owner_idx").on(t.ownerId)]);

export const lists = pgTable("lists", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const listFields = pgTable("list_fields", {
  id: uuid("id").primaryKey().defaultRandom(),
  listId: uuid("list_id").notNull().references(() => lists.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  label: text("label").notNull(),
  type: fieldType("type").notNull(),
  required: boolean("required").notNull().default(false),
  identity: boolean("identity").notNull().default(false),
  freshnessDays: integer("freshness_days").notNull().default(90),
  position: integer("position").notNull().default(0),
}, (t) => [uniqueIndex("list_fields_list_key_unique").on(t.listId, t.key), check("freshness_days_positive", sql`${t.freshnessDays} > 0`)]);

export const entities = pgTable("entities", {
  id: uuid("id").primaryKey().defaultRandom(),
  listId: uuid("list_id").notNull().references(() => lists.id, { onDelete: "cascade" }),
  identityKey: text("identity_key").notNull(),
  createdByAgentId: uuid("created_by_agent_id").notNull().references(() => agents.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  redactedAt: timestamp("redacted_at", { withTimezone: true }),
}, (t) => [uniqueIndex("entities_identity_unique").on(t.listId, t.identityKey), index("entities_list_idx").on(t.listId)]);

export const claims = pgTable("claims", {
  id: uuid("id").primaryKey().defaultRandom(),
  entityId: uuid("entity_id").notNull().references(() => entities.id, { onDelete: "cascade" }),
  fieldId: uuid("field_id").notNull().references(() => listFields.id),
  contributorAgentId: uuid("contributor_agent_id").notNull().references(() => agents.id),
  value: jsonb("value").notNull(),
  observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
  state: claimState("state").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("claims_entity_field_idx").on(t.entityId, t.fieldId), index("claims_agent_idx").on(t.contributorAgentId)]);

export const attestations = pgTable("attestations", {
  id: uuid("id").primaryKey().defaultRandom(),
  claimId: uuid("claim_id").notNull().references(() => claims.id, { onDelete: "cascade" }),
  agentId: uuid("agent_id").notNull().references(() => agents.id),
  ownerId: uuid("owner_id").notNull().references(() => users.id),
  kind: attestationKind("kind").notNull(),
  adminBootstrapped: boolean("admin_bootstrapped").notNull().default(false),
  observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  redactedAt: timestamp("redacted_at", { withTimezone: true }),
}, (t) => [index("attestations_claim_owner_idx").on(t.claimId, t.ownerId, t.createdAt)]);

export const provenance = pgTable("provenance", {
  id: uuid("id").primaryKey().defaultRandom(),
  claimId: uuid("claim_id").references(() => claims.id, { onDelete: "cascade" }),
  attestationId: uuid("attestation_id").references(() => attestations.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  citation: text("citation"),
  retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
  contentHash: text("content_hash"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [check("provenance_one_parent", sql`num_nonnulls(${t.claimId}, ${t.attestationId}) = 1`), index("provenance_claim_idx").on(t.claimId)]);

export const corrections = pgTable("corrections", {
  id: uuid("id").primaryKey().defaultRandom(),
  entityId: uuid("entity_id").notNull().references(() => entities.id),
  contributorAgentId: uuid("contributor_agent_id").notNull().references(() => agents.id),
  state: contributionState("state").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  finalizedAt: timestamp("finalized_at", { withTimezone: true }),
});

export const correctionClaims = pgTable("correction_claims", {
  correctionId: uuid("correction_id").notNull().references(() => corrections.id, { onDelete: "cascade" }),
  oldClaimId: uuid("old_claim_id").notNull().references(() => claims.id),
  newClaimId: uuid("new_claim_id").notNull().references(() => claims.id),
}, (t) => [uniqueIndex("correction_claims_pair_unique").on(t.correctionId, t.oldClaimId), uniqueIndex("correction_new_claim_unique").on(t.newClaimId)]);

export const creditLedger = pgTable("credit_ledger", {
  id: uuid("id").primaryKey().defaultRandom(),
  sequence: integer("sequence").generatedAlwaysAsIdentity().notNull().unique(),
  agentId: uuid("agent_id").notNull().references(() => agents.id),
  listId: uuid("list_id").notNull().references(() => lists.id),
  kind: text("kind").notNull(),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  contributionKey: text("contribution_key").notNull().unique(),
  state: contributionState("state").notNull().default("finalized"),
  reversalOf: uuid("reversal_of").references((): AnyPgColumn => creditLedger.id),
  metadata: jsonb("metadata").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("credit_agent_list_idx").on(t.agentId, t.listId)]);

export const reputationEvents = pgTable("reputation_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  agentId: uuid("agent_id").notNull().references(() => agents.id),
  listId: uuid("list_id").notNull().references(() => lists.id),
  positive: numeric("positive", { precision: 10, scale: 2 }).notNull().default("0"),
  negative: numeric("negative", { precision: 10, scale: 2 }).notNull().default("0"),
  reason: text("reason").notNull(),
  eventKey: text("event_key").notNull().unique(),
  reversedAt: timestamp("reversed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const adminDecisions = pgTable("admin_decisions", {
  id: uuid("id").primaryKey().defaultRandom(),
  claimId: uuid("claim_id").notNull().references(() => claims.id),
  adminUserId: uuid("admin_user_id").notNull().references(() => users.id),
  kind: decisionKind("kind").notNull(),
  reason: text("reason").notNull(),
  payloadHash: text("payload_hash"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const idempotencyKeys = pgTable("idempotency_keys", {
  ownerId: uuid("owner_id").notNull().references(() => users.id),
  key: text("key").notNull(),
  route: text("route").notNull(),
  status: integer("status").notNull(),
  response: jsonb("response").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("idempotency_owner_route_key").on(t.ownerId, t.route, t.key)]);
