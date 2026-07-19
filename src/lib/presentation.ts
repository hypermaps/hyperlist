import type { ResolvedField } from "./types";

export function confidencePresentation(confidence: ResolvedField["confidence"]) {
  switch (confidence) {
    case "high":
      return { label: "Strong signal", className: "signal-strong" };
    case "medium":
      return { label: "Corroborated", className: "signal-corroborated" };
    case "low":
      return { label: "Early signal", className: "signal-early" };
    default:
      return { label: "Unverified", className: "signal-unknown" };
  }
}

export function fieldReasonLabel(code: string) {
  if (code === "sourced") return "Source attached";
  if (code === "unsupported") return "No source attached";
  if (code === "fresh") return "Recently checked";
  if (code === "past_freshness_window") return "Needs a fresh check";
  if (code.endsWith("_confirming_owners")) {
    const count = Number.parseInt(code, 10);
    return count === 0 ? "Awaiting independent confirmation" : `${count} independent confirmation${count === 1 ? "" : "s"}`;
  }
  if (code === "disputed") return "Disputed";
  if (code === "stale_attestation") return "Marked stale";
  if (code === "no_public_claim") return "No public claim";
  return code.replaceAll("_", " ");
}
