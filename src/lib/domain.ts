import { createHash } from "node:crypto";
import type { ResolutionClaim, ResolvedField } from "./types";

export const POINTS = { newEntity: 3, freshnessConfirmation: 1, correction: 5 } as const;
export const MAX_FUTURE_MS = 5 * 60 * 1000;

export function normalizeIdentity(values: Array<[string, unknown]>) {
  return values
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}:${normalizeValue(value)}`)
    .join("|");
}

export function normalizeValue(value: unknown) {
  if (typeof value !== "string") return JSON.stringify(value);
  const clean = value.trim().toLocaleLowerCase("en");
  try {
    const url = new URL(clean);
    url.hash = "";
    url.hostname = url.hostname.replace(/^www\./, "");
    url.pathname = url.pathname.replace(/\/$/, "");
    return url.toString();
  } catch {
    return clean.replace(/\s+/g, " ");
  }
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function reputation(positive: number, negative: number) {
  return (100 * (5 + positive)) / (10 + positive + negative);
}

export function assertIndependentOwners(contributorOwnerId: string, corroboratorOwnerId: string) {
  if (contributorOwnerId === corroboratorOwnerId) throw new Error("independent_owner_required");
}

export function assertObservedAt(value: string, now = new Date()) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new Error("observedAt must be a valid ISO timestamp");
  if (parsed.getTime() > now.getTime() + MAX_FUTURE_MS) throw new Error("observedAt cannot be more than five minutes in the future");
  return parsed;
}

function latestOwnerAttestations(claim: ResolutionClaim) {
  const latest = new Map<string, ResolutionClaim["attestations"][number]>();
  for (const item of claim.attestations) {
    const current = latest.get(item.ownerId);
    if (!current || current.createdAt < item.createdAt) latest.set(item.ownerId, item);
  }
  return [...latest.values()];
}

export function claimScore(claim: ResolutionClaim, asOf: Date) {
  const ownerVotes = latestOwnerAttestations(claim);
  const confirmations = ownerVotes.filter((a) => a.kind === "confirm").length;
  const stale = ownerVotes.filter((a) => a.kind === "stale").length;
  const disputes = ownerVotes.filter((a) => a.kind === "dispute").length;
  const ageDays = Math.max(0, asOf.getTime() - claim.observedAt.getTime()) / 86_400_000;
  const ratio = ageDays / claim.freshnessDays;
  const decay = ratio <= 1 ? 0 : Math.min(4, 2 * (ratio - 1));
  return { score: 2 * confirmations + (claim.sourced ? 1 : 0) - 2 * stale - 3 * disputes - decay, confirmations, stale, disputes, decay };
}

export function resolveField(input: ResolutionClaim[], asOf = new Date()): ResolvedField {
  let candidates = input.filter((c) => c.state === "active");
  const sourced = candidates.filter((c) => c.sourced);
  if (sourced.length) candidates = sourced;
  const ranked = candidates.map((claim) => ({ claim, ...claimScore(claim, asOf) })).sort((a, b) =>
    b.score - a.score || b.claim.observedAt.getTime() - a.claim.observedAt.getTime() ||
    a.claim.createdAt.getTime() - b.claim.createdAt.getTime() || a.claim.id.localeCompare(b.claim.id)
  );
  if (!ranked.length) return { claimId: null, value: null, confidence: "unknown", score: 0, reasonCodes: ["no_public_claim"], alternatives: [], resolutionVersion: "v1" };
  const winner = ranked[0];
  const runnerScore = ranked[1]?.score ?? 0;
  const ageDays = Math.max(0, asOf.getTime() - winner.claim.observedAt.getTime()) / 86_400_000;
  const fresh = ageDays <= winner.claim.freshnessDays;
  const margin = winner.score - runnerScore;
  let confidence: ResolvedField["confidence"] = "low";
  if (winner.claim.sourced && fresh && winner.confirmations >= 2 && winner.stale === 0 && winner.disputes === 0 && margin >= 2) confidence = "high";
  else if (winner.claim.sourced && fresh && winner.confirmations >= 1 && winner.disputes === 0 && margin >= 1) confidence = "medium";
  const reasons = [winner.claim.sourced ? "sourced" : "unsupported", fresh ? "fresh" : "past_freshness_window", `${winner.confirmations}_confirming_owners`];
  if (winner.disputes) reasons.push("disputed");
  if (winner.stale) reasons.push("stale_attestation");
  return { claimId: winner.claim.id, value: winner.claim.value, confidence, score: winner.score, reasonCodes: reasons, alternatives: ranked.slice(1).map((r) => ({ claimId: r.claim.id, value: r.claim.value, score: r.score })), resolutionVersion: "v1" };
}
