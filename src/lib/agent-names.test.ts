import { describe, expect, it } from "vitest";
import { suggestAgentName } from "./agent-names";

describe("agent name suggestions", () => {
  it("returns a readable name and API-safe matching slug", () => {
    const values = [0.26, 0.27, 0.36];
    const suggestion = suggestAgentName(() => values.shift() ?? 0);
    expect(suggestion.name).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+ [1-9][0-9]$/);
    expect(suggestion.slug).toBe(suggestion.name.toLowerCase().replaceAll(" ", "-"));
    expect(suggestion.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  });
});
