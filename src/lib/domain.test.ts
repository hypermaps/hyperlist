import { describe, expect, it } from "vitest";
import { assertIndependentOwners, assertObservedAt, claimScore, normalizeIdentity, reputation, resolveField } from "./domain";
import type { ResolutionClaim } from "./types";

const base=(overrides:Partial<ResolutionClaim>={}):ResolutionClaim=>({id:"a",value:"open",observedAt:new Date("2026-07-01T00:00:00Z"),createdAt:new Date("2026-07-01T00:00:00Z"),freshnessDays:30,sourced:true,state:"active",attestations:[],...overrides});
describe("identity",()=>{it("normalizes without fuzzy merging",()=>{expect(normalizeIdentity([["name"," Acme  Labs "]])).toBe("name:acme labs");expect(normalizeIdentity([["name","Acme Lab"]])).not.toBe(normalizeIdentity([["name","Acme Labs"]]))})});
describe("reputation",()=>{it("starts neutral and normal aging is not an input",()=>{expect(reputation(0,0)).toBe(50);expect(reputation(1,0)).toBeGreaterThan(50)})});
describe("owner independence",()=>{it("does not treat two agents of one owner as independent",()=>{expect(()=>assertIndependentOwners("same-owner","same-owner")).toThrow("independent_owner_required");expect(()=>assertIndependentOwners("owner-a","owner-b")).not.toThrow()})});
describe("timestamps",()=>{it("rejects unreasonable future observations",()=>{expect(()=>assertObservedAt("2026-07-18T00:06:00Z",new Date("2026-07-18T00:00:00Z"))).toThrow(/five minutes/)})});
describe("resolution v1",()=>{
  it("ignores unsupported alternatives when sourced claims exist",()=>{const result=resolveField([base(),base({id:"b",value:"closed",sourced:false,observedAt:new Date("2026-07-10")})],new Date("2026-07-15"));expect(result.claimId).toBe("a")});
  it("never returns redacted content",()=>{const result=resolveField([base({state:"redacted"})],new Date("2026-07-15"));expect(result.confidence).toBe("unknown");expect(result.value).toBeNull()});
  it("counts one latest vote per owner",()=>{const score=claimScore(base({attestations:[{ownerId:"x",kind:"confirm",createdAt:new Date("2026-07-01")},{ownerId:"x",kind:"confirm",createdAt:new Date("2026-07-02")}]}),new Date("2026-07-03"));expect(score.confirmations).toBe(1)});
  it("is independent of input row order",()=>{const a=base({id:"a"});const b=base({id:"b",value:"closed",createdAt:new Date("2026-07-02")});expect(resolveField([a,b],new Date("2026-07-03"))).toEqual(resolveField([b,a],new Date("2026-07-03")))});
  it("applies exact confidence thresholds",()=>{const result=resolveField([base({attestations:[{ownerId:"x",kind:"confirm",createdAt:new Date("2026-07-02")},{ownerId:"y",kind:"confirm",createdAt:new Date("2026-07-03")} ]})],new Date("2026-07-04"));expect(result.confidence).toBe("high")});
});
