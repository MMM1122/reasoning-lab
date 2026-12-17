/**
 * Lifted GraphPlan: the planning graph built straight from action schemas.
 *
 * Ground GraphPlan needs every ground action before it starts, and scans the whole list at every layer.
 * Here each action layer A_k is produced by matching the schemas against the facts of P_k (the same
 * unification as lifted forward search), so only substitutions whose preconditions are all in P_k are ever
 * built. Mutexes, no-ops, level-off and backward extraction are unchanged: they only look at the ground
 * actions a layer contains.
 *
 * The graph is the same as ground GraphPlan's over the reachable ground actions: a ground action enters
 * A_k exactly when its preconditions are in P_k and pairwise non-mutex, and a type-correct substitution
 * with every precondition in P_k is exactly what schema matching enumerates. What changes is the work
 * (unifications instead of a scan of every ground action at every layer) and the fact that no grounding
 * pass is needed before the first layer.
 */
import { graphPlan, groundSource, type ActionSource, type GraphPlanResult, type GPLevel } from "./graphplan";
import { groundReachable, liftedLayerMatcher, toProblem, type Domain, type MatchMode } from "./schemas";

export interface LiftedGraphPlanResult extends GraphPlanResult {
  /** precondition–fact unifications spent building each action layer */
  layerWork: number[];
  /** total unifications */
  work: number;
  /** distinct ground actions the lifted graph ever instantiated */
  instantiated: number;
}

/**
 * mode "naive" re-matches every schema against the whole fact layer each time; "semi-naive" (the default) only
 * matches substitutions that use a fact new to this layer and keeps the earlier matches, since fact layers
 * only grow. Both give the same layers.
 */
export function liftedGraphPlan(domain: Domain, maxLevels = 20, mode: MatchMode = "semi-naive"): LiftedGraphPlanResult {
  const counter = { n: 0 };
  const layerWork: number[] = [];
  const seen = new Set<string>();
  const match = liftedLayerMatcher(domain, mode, counter);
  const source: ActionSource = (facts) => {
    const before = counter.n;
    const acts = match(facts);
    layerWork.push(counter.n - before);
    for (const a of acts) seen.add(a.name);
    return acts;
  };
  const res = graphPlan({ name: domain.name, init: domain.init, goal: domain.goal, actions: [] }, maxLevels, source);
  return { ...res, layerWork, work: counter.n, instantiated: seen.size };
}

export interface GroundGraphPlanCost extends GraphPlanResult {
  /** unifications spent by reachability grounding, before the first layer */
  groundingWork: number;
  /** ground actions produced by grounding */
  groundActions: number;
  /** applicability scans: ground actions examined while building each action layer */
  layerWork: number[];
  work: number;
}

/** Ground GraphPlan on the same domain, counting the grounding pass (semi-naive by default) and the per-layer scans. */
export function groundGraphPlan(domain: Domain, maxLevels = 20, groundingMode: MatchMode = "semi-naive"): GroundGraphPlanCost {
  const grounding = groundReachable(domain, groundingMode);
  const problem = toProblem(domain, grounding);
  const counter = { n: 0 };
  const layerWork: number[] = [];
  const scan = groundSource(problem, counter);
  const source: ActionSource = (facts) => {
    const before = counter.n;
    const acts = scan(facts);
    layerWork.push(counter.n - before);
    return acts;
  };
  const res = graphPlan(problem, maxLevels, source);
  return { ...res, groundingWork: grounding.matchAttempts, groundActions: grounding.actions.length, layerWork, work: grounding.matchAttempts + counter.n };
}

const sameSet = (a: Iterable<string>, b: Iterable<string>) => {
  const A = new Set(a);
  const B = new Set(b);
  return A.size === B.size && [...A].every((x) => B.has(x));
};

/** The first layer where two planning graphs differ (facts, fact mutexes, actions or action mutexes), or null if identical. */
export function firstDifference(a: GPLevel[], b: GPLevel[]): { layer: number; what: "facts" | "factMutex" | "actions" | "actionMutex" | "depth" } | null {
  const n = Math.min(a.length, b.length);
  for (let k = 0; k < n; k++) {
    if (!sameSet(a[k].facts, b[k].facts)) return { layer: k, what: "facts" };
    if (!sameSet(a[k].factMutex, b[k].factMutex)) return { layer: k, what: "factMutex" };
    if (!sameSet(a[k].actions.map((x) => x.name), b[k].actions.map((x) => x.name))) return { layer: k, what: "actions" };
    if (!sameSet(a[k].actionMutex, b[k].actionMutex)) return { layer: k, what: "actionMutex" };
  }
  return a.length === b.length ? null : { layer: n, what: "depth" };
}


export { liftedMutexLevel } from "./schemas";
