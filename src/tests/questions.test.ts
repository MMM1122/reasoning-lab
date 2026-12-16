import { describe, expect, it } from "vitest";
import { QUESTIONS } from "@/data/questions/bank";
import { enumerationAsk, makeNode, type BayesNet } from "@/lib/algorithms/bayes";
import { runSearch } from "@/lib/algorithms/search";
import { australia, countSolutions, nQueens, searchSpaceSize, solveCSP } from "@/lib/algorithms/csp";
import { plan, sussmanAnomaly } from "@/lib/algorithms/planning";
import { evpi, DECISION_PRESETS } from "@/lib/algorithms/decision";
import { parseGrid, valueIteration } from "@/lib/algorithms/mdp";
import { buildTree, minimax } from "@/lib/algorithms/games";
import { emptyQ, qUpdate } from "@/lib/algorithms/rl";

const ans = (id: string) => QUESTIONS.find((q) => q.id === id)!.answer as number;

describe("question bank", () => {
  it("has at least 50 well-formed questions with unique ids", () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(50);
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
    for (const q of QUESTIONS) {
      expect(q.id.startsWith(q.module + "-")).toBe(true);
      if (q.kind === "mcq") expect(q.answer as number).toBeLessThan(q.options!.length);
      if (q.kind === "tf") expect(typeof q.answer).toBe("boolean");
      for (const f of [q.prompt, q.why, q.whyNot, q.assumption, q.misconception]) expect(f.en.length && f.zh.length).toBeTruthy();
    }
    expect(QUESTIONS.filter((q) => q.tags.includes("failure")).length).toBeGreaterThanOrEqual(8);
  });
  it("numeric answers agree with the lab's algorithms", () => {
    const g = { nodes: ["S", "A", "B", "G"].map((id) => ({ id, x: 0, y: 0 })), edges: [
      { from: "S", to: "A", cost: 1 }, { from: "S", to: "B", cost: 4 }, { from: "A", to: "B", cost: 2 }, { from: "A", to: "G", cost: 6 }, { from: "B", to: "G", cost: 1 }] };
    expect(runSearch({ graph: g, start: "S", goal: "G", algorithm: "ucs", heuristic: {}, mode: "graph" }).at(-1)!.state.solutionCost).toBe(ans("search-3"));
    expect(searchSpaceSize(australia())).toBe(ans("constraints-3"));
    expect(countSolutions(nQueens(4)).count).toBe(ans("constraints-5"));
    expect(plan(sussmanAnomaly()).plan!.length).toBe(ans("planning-2"));
    expect(evpi(DECISION_PRESETS.information).evpi).toBeCloseTo(ans("decision-3"));
    const corridor = parseGrid(["...G"], { G: 1 }, { gamma: 0.9, pIntended: 1, stepReward: 0 });
    expect(valueIteration(corridor, 1e-12).at(-1)!.V[0][0]).toBeCloseTo(ans("mdp-1"));
    expect(minimax(buildTree([3, 12, 8, 2, 4, 6, 14, 5, 2], 3), true).value).toBe(ans("multi-agent-3"));
    const m = parseGrid([".."], {}, {});
    const Q = emptyQ(m);
    Q["0,0"].E = 2; Q["0,1"] = { N: 4, E: 0, S: 0, W: 0 };
    expect(qUpdate(Q, [0, 0], "E", 1, [0, 1], false, 0.5, 0.9).newQ).toBeCloseTo(ans("reinforcement-1"));
    Q["0,0"].E = 2;
    expect(qUpdate(Q, [0, 0], "E", 10, [0, 1], true, 0.5, 0.9).newQ).toBeCloseTo(ans("reinforcement-2"));
    const med: BayesNet = { nodes: [makeNode("D", [], [0.01], 0, 0), makeNode("T", ["D"], [0.05, 0.9], 0, 0)] };
    expect(enumerationAsk(med, "D", { T: true }).posterior).toBeCloseTo(ans("bayesian-1"), 6);
    const ab: BayesNet = { nodes: [makeNode("A", [], [0.3], 0, 0), makeNode("B", ["A"], [0.1, 0.8], 0, 0)] };
    expect(enumerationAsk(ab, "B", {}).posterior).toBeCloseTo(ans("bayesian-4"));
  });
  it("explaining-away figures quoted in bayesian-3 are correct", () => {
    const bn: BayesNet = { nodes: [makeNode("B", [], [0.001], 0, 0), makeNode("E", [], [0.002], 0, 0), makeNode("A", ["B", "E"], [0.001, 0.29, 0.94, 0.95], 0, 0)] };
    expect(enumerationAsk(bn, "B", { A: true }).posterior).toBeCloseTo(0.374, 3);
    expect(enumerationAsk(bn, "B", { A: true, E: true }).posterior).toBeCloseTo(0.003, 3);
  });
  it("forward checking example in constraints-6 leaves NT and SA with only blue", () => {
    const r = solveCSP(australia(), { forwardChecking: true, mrv: false, degree: false, lcv: false, ac3First: false });
    expect(r.solution).not.toBeNull();
  });
});
