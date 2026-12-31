import { describe, expect, it } from "vitest";
import { frontiers } from "@/data/agentFrontier";
import { worldEstimate, informationDecision, computeDecision, shieldDecision, provenanceDecision, memoryDecision, evaluateFrontier } from "@/lib/algorithms/agentFrontier";

describe("frontier teaching models", () => {
  it("separates learned risk from test-world regret", () => {
    const a = worldEstimate(3, .55);
    expect(a.usesA).toBe(true);
    expect(a.regret).toBeCloseTo(2.5);
    expect(worldEstimate(20, .55).regret).toBeCloseTo(0);
  });
  it("does not buy an uninformative or overpriced test", () => {
    expect(informationDecision(.5, 0).inspect).toBe(false);
    expect(informationDecision(1, 0).evsi).toBeCloseTo(2.1);
    expect(informationDecision(1, 0).inspect).toBe(true);
    expect(informationDecision(1, 4).inspect).toBe(false);
  });
  it("selects a budget-feasible number and charges all candidates", () => {
    expect(computeDecision(0, 8).best.n).toBe(8);
    expect(computeDecision(5, 8).best.n).toBe(1);
    expect(computeDecision(.5, 1).best.n).toBe(1);
  });
  it("demonstrates that a model-bound guard can fail under shift", () => {
    expect(shieldDecision(4, 1).violated).toBe(true);
    expect(shieldDecision(5, 3).violated).toBe(false);
  });
  it("does not count copies of one source as extra evidence", () => {
    expect(provenanceDecision(1).deduped).toBeCloseTo(provenanceDecision(1).naive);
    expect(provenanceDecision(8).deduped).toBeCloseTo(provenanceDecision(1).deduped);
    expect(provenanceDecision(8).naive).toBeGreaterThan(.9);
  });
  it("abstains when the newest record is stale", () => {
    expect(memoryDecision(3, 3).accepted).toBe(true);
    expect(memoryDecision(4, 3).accepted).toBe(false);
  });
  it("includes six bilingual axes with valid sources and finite default outputs", () => {
    expect(frontiers).toHaveLength(6);
    for (const f of frontiers) {
      expect(f.sources.length).toBeGreaterThanOrEqual(2);
      for (const s of f.sources) expect(new URL(s.url).protocol).toEqual("https:");
      const result = evaluateFrontier(f.id, f.controls.map(c => c.initial));
      expect(JSON.stringify(result)).not.toMatch(/NaN|Infinity/);
      expect(result.length).toBeGreaterThanOrEqual(3);
    }
  });
});
