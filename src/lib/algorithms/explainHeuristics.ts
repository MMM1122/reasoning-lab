import { hAddCosts, relaxedPlanningGraph } from "./planning";
import { hPlus } from "./relaxedHeuristics";
import { minHittingSet, optimalCostPartition, relaxedLandmarks, uniformCostPartition } from "./landmarks";
import { lmCut } from "./lmcut";
import { patternDatabase, patternValue } from "./pdb";
import { liftedRelaxedPlan, toProblem, type Domain } from "./schemas";

/** Everything behind the heuristic values of one state, for the "explain this number" view. */
export interface HeuristicExplanation {
  state: string[];
  goals: { goal: string; holds: boolean; layer: number | null; addCost: number | null }[];
  hmax: number;
  hadd: number;
  relaxedFirst: { action: string; layer: number }[];
  relaxedFF: { action: string; layer: number }[];
  /** a shortest relaxed plan, or null when its search hit the cap */
  hplusPlan: string[] | null;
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
  const rp = (rule: "first" | "ff") => {
    // the lifted extraction, the same one the accuracy table uses, so the counts match the row
    const r = liftedRelaxedPlan(domain, state, undefined, undefined, undefined, rule);
    return r.actions.map((a, i) => ({ action: a.name, layer: r.layers[i] }));
  };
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
    goals: p.goal.map((goal) => ({ goal, holds: s.has(goal), layer: g.factLevel[goal] ?? null, addCost: add.get(goal) ?? null })),
    hmax: g.hMax,
    hadd: g.hAdd,
    relaxedFirst: rp("first"),
    relaxedFF: rp("ff"),
    hplusPlan: hp.h === null ? null : hp.plan.map((a) => a.name),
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
