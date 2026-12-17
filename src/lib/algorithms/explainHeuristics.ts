import { actionCost, hAddCosts, hasCosts, hMax, hMaxCosts, relaxedPlan, relaxedPlanningGraph } from "./planning";
import { hPlus } from "./relaxedHeuristics";
import { minHittingSet, optimalCostPartition, relaxedLandmarks, uniformCostPartition } from "./landmarks";
import { lmCut } from "./lmcut";
import { patternDatabase, patternValue } from "./pdb";
import { liftedRelaxedPlan, toProblem, type Domain } from "./schemas";

/** Everything behind the heuristic values of one state, for the "explain this number" view. */
export interface HeuristicExplanation {
  state: string[];
  /** with action costs, "layer" is the goal's h_max cost and relaxed plans list their actions' costs */
  costs: boolean;
  goals: { goal: string; holds: boolean; layer: number | null; addCost: number | null }[];
  hmax: number;
  hadd: number;
  relaxedFirst: { action: string; layer: number; cost: number }[];
  relaxedFF: { action: string; layer: number; cost: number }[];
  /** h_FF values: the relaxed plans' costs (their lengths with unit costs) */
  hffFirst: number;
  hffFF: number;
  /** a cheapest relaxed plan, or null when its search hit the cap */
  hplusPlan: string[] | null;
  hplus: number | null;
  landmarks: { fact: string; layer: number; achievers: string[]; uniform: number; optimal: number }[];
  hittingSet: string[] | null;
  uniformValue: number;
  optimalValue: number;
  /** LM-cut's cuts, in the order found, each with the cost it added */
  lmcut: { actions: string[]; cost: number }[];
  lmcutValue: number;
  /** each pattern (one per goal): its size, abstract states, and its value here; h_PDB is the largest */
  patterns: { goal: string; facts: number; states: number; dropped: boolean; value: number }[];
  pdbValue: number;
}

export function explainState(domain: Domain, state: string[], hPlusCap = 20000): HeuristicExplanation {
  const p = toProblem(domain);
  const g = relaxedPlanningGraph(p, state);
  const add = hAddCosts(p, state);
  const s = new Set(state);
  const costs = hasCosts(p);
  const hm = costs ? hMaxCosts(p, state) : null;
  // the same extraction the accuracy table uses (lifted with unit costs, ground with costs), so the values match the row
  const rpOf = (rule: "first" | "ff") => (costs ? relaxedPlan(p, state, rule) : liftedRelaxedPlan(domain, state, undefined, undefined, undefined, rule));
  const rf = rpOf("first");
  const rff = rpOf("ff");
  const rp = (r: ReturnType<typeof rpOf>) => r.actions.map((a, i) => ({ action: a.name, layer: r.layers[i], cost: actionCost(a) }));
  const hp = hPlus(p, state, hPlusCap);
  const info = relaxedLandmarks(p, state);
  const u = uniformCostPartition(info);
  const o = optimalCostPartition(info);
  const lc = lmCut(p, state);
  const db = patternDatabase(p);
  const patterns = db.patterns.map((x) => ({ goal: x.goal, facts: x.facts.length, states: x.states, dropped: x.dropped, value: patternValue(x, state) }));
  const hs = info.unreachable ? null : minHittingSet(info.landmarks.map((l) => info.achievers[l]));
  return {
    state: [...state].sort(),
    costs,
    goals: p.goal.map((goal) => ({ goal, holds: s.has(goal), layer: (hm ? hm.get(goal) : g.factLevel[goal]) ?? null, addCost: add.get(goal) ?? null })),
    hmax: costs ? hMax(p, state) : g.hMax,
    hadd: g.hAdd,
    relaxedFirst: rp(rf),
    relaxedFF: rp(rff),
    hffFirst: rf.h,
    hffFF: rff.h,
    hplusPlan: hp.h === null ? null : hp.plan.map((a) => a.name),
    hplus: hp.h,
    landmarks: info.landmarks.map((l) => ({ fact: l, layer: info.layer[l], achievers: info.achievers[l], uniform: u.costs[l] ?? 0, optimal: o.costs[l] ?? 0 })),
    hittingSet: hs && hs.size !== null ? hs.actions : null,
    uniformValue: u.value,
    optimalValue: o.value,
    lmcut: lc.cuts,
    lmcutValue: lc.h,
    patterns,
    pdbValue: Math.max(0, ...patterns.map((x) => x.value)),
  };
}
