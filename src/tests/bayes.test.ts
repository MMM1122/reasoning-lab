import { describe, expect, it } from "vitest";
import { addEdge, dSeparated, enumerationAsk, fullJoint, gibbsSampling, likelihoodWeighting, makeNode, markovBlanketProbability, rejectionSampling, validate, variableElimination, type BayesNet } from "@/lib/algorithms/bayes";

// Classic burglary network (numbers from the widely used textbook example)
const burglary: BayesNet = {
  nodes: [
    makeNode("B", [], [0.001], 0, 0),
    makeNode("E", [], [0.002], 0, 0),
    makeNode("A", ["B", "E"], [0.001, 0.29, 0.94, 0.95], 0, 0),
    makeNode("J", ["A"], [0.05, 0.9], 0, 0),
    makeNode("M", ["A"], [0.01, 0.7], 0, 0),
  ],
};

describe("Bayesian networks", () => {
  it("joint distribution sums to one", () => {
    const total = fullJoint(burglary).reduce((s, r) => s + r.p, 0);
    expect(total).toBeCloseTo(1, 12);
  });
  it("enumeration matches the hand-calculated P(B | j, m) ≈ 0.284", () => {
    const r = enumerationAsk(burglary, "B", { J: true, M: true });
    expect(r.posterior).toBeCloseTo(0.2842, 3);
    expect(r.unnormalized.true + r.unnormalized.false).toBeCloseTo(r.evidenceProb, 12);
  });
  it("hand calculation: medical test posterior", () => {
    // P(D)=0.01, sensitivity 0.9, false positive 0.05 → P(D|+) = 0.009/(0.009+0.0495)
    const net: BayesNet = { nodes: [makeNode("D", [], [0.01], 0, 0), makeNode("T", ["D"], [0.05, 0.9], 0, 0)] };
    expect(enumerationAsk(net, "D", { T: true }).posterior).toBeCloseTo(0.009 / (0.009 + 0.0495), 10);
  });
  it("variable elimination agrees with enumeration", () => {
    for (const q of ["B", "E", "A"]) {
      const e = enumerationAsk(burglary, q, { J: true, M: false });
      const v = variableElimination(burglary, q, { J: true, M: false });
      expect(v.posterior).toBeCloseTo(e.posterior, 10);
    }
  });
  it("explaining away: learning E lowers P(B | A)", () => {
    const pBA = enumerationAsk(burglary, "B", { A: true }).posterior;
    const pBAE = enumerationAsk(burglary, "B", { A: true, E: true }).posterior;
    expect(pBAE).toBeLessThan(pBA);
  });
  it("rejects cyclic networks", () => {
    const net: BayesNet = { nodes: [makeNode("X", ["Y"], [0.5, 0.5], 0, 0), makeNode("Y", ["X"], [0.5, 0.5], 0, 0)] };
    expect(() => validate(net)).toThrow();
    expect(() => addEdge(burglary, "J", "B")).toThrow();
  });
  it("rejection sampling approximates the exact answer (seeded)", () => {
    const r = rejectionSampling(burglary, "A", { J: true }, 200000, 42);
    const exact = enumerationAsk(burglary, "A", { J: true }).posterior;
    expect(Math.abs(r.estimate - exact)).toBeLessThan(0.03);
    const again = rejectionSampling(burglary, "A", { J: true }, 200000, 42);
    expect(again.estimate).toBe(r.estimate);
  });
  it("d-separation on chain, fork and collider", () => {
    expect(dSeparated(burglary, "B", "J", [])).toBe(false); // chain open
    expect(dSeparated(burglary, "B", "J", ["A"])).toBe(true); // chain blocked
    expect(dSeparated(burglary, "J", "M", ["A"])).toBe(true); // fork blocked
    expect(dSeparated(burglary, "B", "E", [])).toBe(true); // collider blocks
    expect(dSeparated(burglary, "B", "E", ["A"])).toBe(false); // conditioning on collider opens
    expect(dSeparated(burglary, "B", "E", ["J"])).toBe(false); // descendant of collider opens
  });
});

describe("approximate inference", () => {
  // a network where the evidence is not rare, so all samplers converge with modest sample sizes
  const sprinkler: BayesNet = {
    nodes: [
      makeNode("C", [], [0.5], 0, 0),
      makeNode("S", ["C"], [0.5, 0.1], 0, 0),
      makeNode("R", ["C"], [0.2, 0.8], 0, 0),
      makeNode("W", ["S", "R"], [0.0, 0.9, 0.9, 0.99], 0, 0),
    ],
  };
  const ev = { W: true };
  const exact = enumerationAsk(sprinkler, "R", ev).posterior;

  it("likelihood weighting converges to the exact posterior and is reproducible", () => {
    const lw = likelihoodWeighting(sprinkler, "R", ev, 20000, 3);
    expect(Math.abs(lw.estimate - exact)).toBeLessThan(0.02);
    expect(likelihoodWeighting(sprinkler, "R", ev, 2000, 9)).toEqual(likelihoodWeighting(sprinkler, "R", ev, 2000, 9));
    expect(lw.ess).toBeGreaterThan(0);
    expect(lw.ess).toBeLessThanOrEqual(20000);
  });
  it("likelihood weighting never rejects: it handles rare evidence where rejection sampling starves", () => {
    const rej = rejectionSampling(burglary, "B", { J: true, M: true }, 5000, 1);
    const lw = likelihoodWeighting(burglary, "B", { J: true, M: true }, 5000, 1);
    expect(rej.accepted).toBeLessThan(50);
    expect(lw.totalWeight).toBeGreaterThan(0);
  });
  it("Markov blanket probability matches enumeration given all other variables", () => {
    const a = { C: true, S: false, W: true };
    const mb = markovBlanketProbability(sprinkler, "R", { ...a, R: false });
    expect(mb).toBeCloseTo(enumerationAsk(sprinkler, "R", a).posterior, 12);
  });
  it("Gibbs sampling converges to the exact posterior", () => {
    const g = gibbsSampling(sprinkler, "R", ev, 20000, 5, 200);
    expect(Math.abs(g.estimate - exact)).toBeLessThan(0.02);
    expect(g.steps.every((s) => s.variable !== "W")).toBe(true); // evidence is never resampled
  });
});
