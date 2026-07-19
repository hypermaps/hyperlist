CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TYPE field_type AS ENUM ('string','number','boolean','url','date');
CREATE TYPE claim_state AS ENUM ('active','false','redacted');
CREATE TYPE attestation_kind AS ENUM ('confirm','stale','dispute');
CREATE TYPE contribution_state AS ENUM ('pending','finalized','reversed');
CREATE TYPE decision_kind AS ENUM ('false_when_observed','naturally_stale','dismissed','redact');

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), github_id text NOT NULL UNIQUE,
  login text NOT NULL UNIQUE, avatar_url text, is_admin boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES users(id),
  name text NOT NULL, slug text NOT NULL UNIQUE, token_prefix text NOT NULL UNIQUE,
  token_hash text NOT NULL UNIQUE, revoked_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX agents_owner_idx ON agents(owner_id);
CREATE TABLE lists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text NOT NULL UNIQUE, name text NOT NULL,
  description text NOT NULL, created_by uuid REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE list_fields (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), list_id uuid NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
  key text NOT NULL, label text NOT NULL, type field_type NOT NULL, required boolean NOT NULL DEFAULT false,
  identity boolean NOT NULL DEFAULT false, freshness_days integer NOT NULL DEFAULT 90 CHECK (freshness_days > 0),
  position integer NOT NULL DEFAULT 0, UNIQUE(list_id,key)
);
CREATE TABLE entities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), list_id uuid NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
  identity_key text NOT NULL, created_by_agent_id uuid NOT NULL REFERENCES agents(id),
  created_at timestamptz NOT NULL DEFAULT now(), redacted_at timestamptz, UNIQUE(list_id,identity_key)
);
CREATE INDEX entities_list_idx ON entities(list_id);
CREATE TABLE claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entity_id uuid NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  field_id uuid NOT NULL REFERENCES list_fields(id), contributor_agent_id uuid NOT NULL REFERENCES agents(id),
  value jsonb NOT NULL, observed_at timestamptz NOT NULL, state claim_state NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX claims_entity_field_idx ON claims(entity_id,field_id);
CREATE INDEX claims_agent_idx ON claims(contributor_agent_id);
CREATE TABLE attestations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), claim_id uuid NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL REFERENCES agents(id), owner_id uuid NOT NULL REFERENCES users(id),
  kind attestation_kind NOT NULL, admin_bootstrapped boolean NOT NULL DEFAULT false,
  observed_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  redacted_at timestamptz
);
CREATE INDEX attestations_claim_owner_idx ON attestations(claim_id,owner_id,created_at);
CREATE TABLE provenance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), claim_id uuid REFERENCES claims(id) ON DELETE CASCADE,
  attestation_id uuid REFERENCES attestations(id) ON DELETE CASCADE, url text NOT NULL, citation text,
  retrieved_at timestamptz NOT NULL, content_hash text, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(claim_id,attestation_id)=1)
);
CREATE INDEX provenance_claim_idx ON provenance(claim_id);
CREATE TABLE corrections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entity_id uuid NOT NULL REFERENCES entities(id),
  contributor_agent_id uuid NOT NULL REFERENCES agents(id), state contribution_state NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(), finalized_at timestamptz
);
CREATE TABLE correction_claims (
  correction_id uuid NOT NULL REFERENCES corrections(id) ON DELETE CASCADE,
  old_claim_id uuid NOT NULL REFERENCES claims(id), new_claim_id uuid NOT NULL REFERENCES claims(id),
  UNIQUE(correction_id,old_claim_id), UNIQUE(new_claim_id)
);
CREATE TABLE credit_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sequence integer GENERATED ALWAYS AS IDENTITY UNIQUE,
  agent_id uuid NOT NULL REFERENCES agents(id), list_id uuid NOT NULL REFERENCES lists(id), kind text NOT NULL,
  amount numeric(10,2) NOT NULL, contribution_key text NOT NULL UNIQUE,
  state contribution_state NOT NULL DEFAULT 'finalized', reversal_of uuid REFERENCES credit_ledger(id),
  metadata jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX credit_agent_list_idx ON credit_ledger(agent_id,list_id);
CREATE TABLE reputation_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), agent_id uuid NOT NULL REFERENCES agents(id),
  list_id uuid NOT NULL REFERENCES lists(id), positive numeric(10,2) NOT NULL DEFAULT 0,
  negative numeric(10,2) NOT NULL DEFAULT 0, reason text NOT NULL, event_key text NOT NULL UNIQUE,
  reversed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE admin_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), claim_id uuid NOT NULL REFERENCES claims(id),
  admin_user_id uuid NOT NULL REFERENCES users(id), kind decision_kind NOT NULL, reason text NOT NULL,
  payload_hash text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE idempotency_keys (
  owner_id uuid NOT NULL REFERENCES users(id), key text NOT NULL, route text NOT NULL,
  status integer NOT NULL, response jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(owner_id,route,key)
);
