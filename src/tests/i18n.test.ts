import { describe, expect, it } from "vitest";
import { zhExplain } from "@/lib/i18n/explain";
import { euclidHeuristic, runSearch, type SearchAlgorithm } from "@/lib/algorithms/search";
import { GRAPH_PRESETS } from "@/data/presets/search";
import { australia, courseScheduling, minConflicts, nQueens, runAC3, solveCSP } from "@/lib/algorithms/csp";
import { defaultAgentEnv, runAgent } from "@/lib/algorithms/agents";
import { generateMetaEnv, runMetaAgent } from "@/lib/algorithms/metareasoning";

/** English template words that must not survive translation. Identifiers (node names, values) are allowed. */
const LEFTOVER = /\b(the|with|and|Expand|Pop|Assign|Select|Arc|removed|Moved|cells|Plan|Backtrack|Queue|IF|THEN|Signal|Stagnation|budget|Slipped|Bumped|Entered|Forward|Solution|Failure|Start|Initialize|Frontier|Return|Prune|Reopen|remembers|map|none|Episode|Goal|move|step)\b/;

function check(texts: string[]) {
  const bad = [...new Set(texts)].map((s) => [s, zhExplain(s)]).filter(([, z]) => LEFTOVER.test(z));
  expect(bad).toEqual([]);
}

describe("Chinese explanations", () => {
  it("translate every search frame for every algorithm and preset", () => {
    const texts: string[] = [];
    for (const p of GRAPH_PRESETS)
      for (const algorithm of ["bfs", "dfs", "ucs", "greedy", "astar", "iddfs", "idastar", "bibfs"] as SearchAlgorithm[])
        for (const mode of ["graph", "tree"] as const)
          texts.push(...runSearch({ graph: p.graph, start: p.start, goal: p.goal, algorithm, heuristic: p.heuristic ?? euclidHeuristic(p.graph, p.goal, 10), mode, maxExpansions: 60 }).map((f) => f.explanation));
    check(texts);
  });
  it("translate every CSP and AC-3 frame", () => {
    const texts: string[] = [];
    for (const csp of [australia(), australia(["red", "green"]), nQueens(5), courseScheduling(3)]) {
      texts.push(...runAC3(csp).map((f) => f.explanation));
      texts.push(...minConflicts(csp, { maxSteps: 60, seed: 2, walk: 0.2 }).frames.map((f) => f.explanation));
      for (const fc of [false, true]) for (const ac3First of [false, true]) texts.push(...solveCSP(csp, { forwardChecking: fc, mrv: fc, degree: false, lcv: fc, ac3First, maxFrames: 400 }).frames.map((f) => f.explanation));
    }
    check(texts);
  });
  it("translate every agent and meta-controller message", () => {
    const texts: string[] = [];
    for (const type of ["reflex", "model", "goal", "utility"] as const)
      for (const v of [{}, { fullyObservable: true }, { slip: 0.3 }, { dynamic: true }])
        for (const f of runAgent(type, { ...defaultAgentEnv(), ...v })) texts.push(f.observation, f.internal, f.rule, f.outcome);
    for (let s = 1; s <= 20; s++) {
      const env = generateMetaEnv(s, { size: 24, wallDensity: 0.16, reliability: 0.5, globalInfo: s % 2 ? 0.9 : 0, radius: 2 });
      texts.push(...runMetaAgent(env, "meta", { budget: 200, metaFrequency: 5, metaCost: 1, switchCost: 5 }, 2).events.map((e) => e.reason));
    }
    check(texts.filter(Boolean));
  });
  it("keeps identifiers intact", () => {
    expect(zhExplain("Assign WA = red.")).toBe("赋值 WA = red。");
    expect(zhExplain("Pop path ending at B: lowest f = g + h = 2 + 3.5 = 5.5.")).toBe("弹出以 B 结尾的路径：最小的 f = g + h = 2 + 3.5 = 5.5。");
  });
});
