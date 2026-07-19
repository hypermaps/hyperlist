export type ProvenanceInput = { url: string; citation?: string; retrievedAt: string; contentHash?: string };
export type FieldClaimInput = { value: unknown; observedAt: string; provenance?: ProvenanceInput[] };
export type ResolutionClaim = {
  id: string;
  value: unknown;
  observedAt: Date;
  createdAt: Date;
  freshnessDays: number;
  sourced: boolean;
  state: "active" | "false" | "redacted";
  attestations: Array<{ ownerId: string; kind: "confirm" | "stale" | "dispute"; createdAt: Date }>;
};

export type ResolvedField = {
  claimId: string | null;
  value: unknown;
  confidence: "high" | "medium" | "low" | "unknown";
  score: number;
  reasonCodes: string[];
  alternatives: Array<{ claimId: string; value: unknown; score: number }>;
  resolutionVersion: "v1";
};
