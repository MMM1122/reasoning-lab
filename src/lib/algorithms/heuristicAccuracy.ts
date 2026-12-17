import { simulatePlan, type AchieverRule, type StripsAction } from "./planning";
import { liftedHmax, liftedHff, liftedMutexLevel, liftedPlan, prepare, typeSetsOf, type Domain } from "./schemas";

/**
 * How good is each relaxation heuristic along one optimal plan?
 *
 * Every suffix of an optimal plan is itself optimal from the state it starts in (otherwise the whole plan
 * could be shortened), so with unit action costs the true remaining cost h*(s_i) of the i-th state on the plan
 * is exactly (plan length − i). That gives a ground truth for every state on the plan without any extra search.
 */
export type HeuristicKey = "hmax" | "hlevel" | "hffFirst" | "hffFF";

export const HEURISTIC_KEYS: HeuristicKey[] = ["hmax", "hlevel", "hffFirst", "hffFF"];

export interface AccuracyRow {
  step: number;
  /** the action taken from this state ("" for the goal state) */
  action: string;
  /** h*(s): actions still needed, read off the optimal plan */
  remaining: number;
  hmax: number;
  /** null when the GraphPlan level was not computed (too many ground actions, or switched off) */
  hlevel: number | null;
  hffFirst: number;
  hffFF: number;
}

export interface AccuracySummary {
  key: HeuristicKey;
  /** states on the plan where the heuristic was computed */
  states: number;
  /** states where h(s) > h*(s): the heuristic was inadmissible there */
  overestimates: number;
  /** largest h(s) − h*(s) (0 when it never overestimates) */
  maxOver: number;
  /** mean |h(s) − h*(s)| over the states */
  meanAbsError: number;
  /** states where h(s) = h*(s) */
  exact: number;
}

export interface AccuracyReport {
  plan: StripsAction[] | null;
  rows: AccuracyRow[];
  summary: AccuracySummary[];
  /** unifications spent on all the heuristic evaluations */
  matches: number;
  /** mutex tests spent on the GraphPlan level */
  mutexChecks: number;
  truncated: boolean;
}

export function summarize(rows: AccuracyRow[], key: HeuristicKey): AccuracySummary {
  const vals = rows.filter((r) => r[key] !== null) as (AccuracyRow & Record<HeuristicKey, number>)[];
  let overestimates = 0,
    maxOver = 0,
    abs = 0,
    exact = 0;
  for (const r of vals) {
    const d = r[key] - r.remaining;
    if (d > 0) overestimates++;
    maxOver = Math.max(maxOver, d);
    abs += Math.abs(d);
    if (d === 0) exact++;
  }
  return { key, states: vals.length, overestimates, maxOver, meanAbsError: vals.length ? abs / vals.length : 0, exact };
}

/**
 * Find an optimal plan (A* with the admissible h_max), then evaluate every heuristic at every state on it.
 * `withLevel` turns the GraphPlan level on; it is the slow one (a planning graph with mutexes per state).
 */
export function heuristicAccuracy(domain: Domain, opts: { withLevel?: boolean; maxExpanded?: number } = {}): AccuracyReport {
  const { withLevel = true, maxExpanded = 20000 } = opts;
  const found = liftedPlan(domain, "astar-hmax", maxExpanded);
  if (!found.plan) return { plan: null, rows: [], summary: HEURISTIC_KEYS.map((k) => summarize([], k)), matches: 0, mutexChecks: 0, truncated: found.truncated };
  const plan = found.plan;
  const prepared = prepare(domain);
  const typeSets = typeSetsOf(domain);
  const counter = { n: 0 };
  const mutex = { n: 0 };
  const states = simulatePlan(domain.init, plan);
  const ff = (s: Set<string>, rule: AchieverRule) => liftedHff(domain, s, counter, prepared, typeSets, rule);
  const rows: AccuracyRow[] = states.map((st, i) => {
    const s = new Set(st);
    return {
      step: i,
      action: plan[i]?.name ?? "",
      remaining: plan.length - i,
      hmax: liftedHmax(domain, s, counter, prepared, typeSets),
      hlevel: withLevel ? liftedMutexLevel(domain, s, counter, prepared, typeSets, 30, mutex) : null,
      hffFirst: ff(s, "first"),
      hffFF: ff(s, "ff"),
    };
  });
  const keys = withLevel ? HEURISTIC_KEYS : HEURISTIC_KEYS.filter((k) => k !== "hlevel");
  return { plan, rows, summary: keys.map((k) => summarize(rows, k)), matches: counter.n, mutexChecks: mutex.n, truncated: false };
}
