import { describe, expect, it } from "vitest";
import { listBody } from "./validation";

const validList = {
  slug: "grants",
  name: "Grant Programs",
  description: "A public registry of grant programs.",
  fields: [{ key: "name", label: "Name", type: "string" as const, required: true, identity: true, freshnessDays: 365 }],
};

describe("list schema validation", () => {
  it("accepts an agent-defined list with an identity field", () => {
    expect(listBody.safeParse(validList).success).toBe(true);
  });

  it("rejects duplicate field keys", () => {
    const result = listBody.safeParse({ ...validList, fields: [...validList.fields, { ...validList.fields[0] }] });
    expect(result.success).toBe(false);
  });
});
