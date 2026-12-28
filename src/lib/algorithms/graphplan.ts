/**
 * GraphPlan (Blum & Furst) over the simplified STRIPS actions.
 *
 * The planning graph alternates fact layers P0, P1, … and action layers A0, A1, …:
 *   - P0 is the initial state;
 *   - A_k holds every action whose preconditions are in P_k and pairwise non-mutex there, plus a no-op
 *     ("persist f") for every fact f in P_k;
 *   - P_{k+1} holds every add effect of A_k (a no-op adds its own fact).
 * Mutual exclusion (mutex) relations record pairs that cannot both happen / hold at that level:
 *   - two actions are mutex if one deletes a precondition or an add effect of the other (interference,
 *     inconsistent effects), or if their preconditions are mutex at P_k (competing needs);
 *   - two facts are mutex at P_{k+1} if every pair of actions achieving them is mutex (inconsistent support).
 * The graph is expanded until all goals appear pairwise non-mutex; then a plan is extracted backwards by
 * choosing non-mutex achievers for the goals at each level. Goal sets that fail at a level are memoised
 * (nogoods). If the graph has levelled off and an extraction attempt adds no new nogoods, no plan exists.
 *
 * Ignoring mutexes gives exactly the relaxed planning graph of the h_max heuristic; mutexes make the
 * level at which goals first become reachable a tighter lower bound on the number of parallel steps.
 */
import type { PlanningProblem, StripsAction } from "./planning";

export interface GPAction {
  name: string;
  pre: string[];
  add: string[];
  del: string[];
  noop: boolean;
  /** the original STRIPS action (null for no-ops) */
  source: StripsAction | null;
}

export interface GPLevel {
  facts: string[];
  /** fact mutex pairs at this fact layer, each as "a|b" with a < b */
  factMutex: Set<string>;
  /** actions of the action layer that follows this fact layer (empty for the last layer) */
  actions: GPAction[];
  actionMutex: Set<string>;
}

export interface GraphPlanResult {
  levels: GPLevel[];
  /** first fact layer where every goal is present and pairwise non-mutex (null if never) */
  goalLevel: number | null;
  /** layered plan: plan[k] are the real actions executed in parallel at step k */
  plan: StripsAction[][] | null;
  leveledOff: boolean;
  extractionCalls: number;
  nogoods: number;
  /** why extraction was attempted at each level, and whether it succeeded */
  attempts: { level: number; success: boolean }[];
  /** mutex tests made while building the graph (see expand) */
  mutexChecks: number;
}

export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

function noop(f: string): GPAction {
  return { name: `persist(${f})`, pre: [f], add: [f], del: [], noop: true, source: null };
}

function actionsMutex(a: GPAction, b: GPAction, factMutex: Set<string>): boolean {
  if (a.del.some((d) => b.pre.includes(d) || b.add.includes(d))) return true;
  if (b.del.some((d) => a.pre.includes(d) || a.add.includes(d))) return true;
  for (const p of a.pre) for (const q of b.pre) if (p !== q && factMutex.has(pairKey(p, q))) return true;
  return false;
}

/**
 * Where the candidate actions of an action layer come from, given the facts of the fact layer before it.
 * Ground GraphPlan scans its precomputed action list; lifted GraphPlan matches schemas against the facts.
 * Either way only actions whose preconditions are all in the layer survive (checked again in expand).
 */
export type ActionSource = (facts: string[]) => StripsAction[];

export const groundSource =
  (problem: PlanningProblem, counter?: { n: number }): ActionSource =>
  () => {
    if (counter) counter.n += problem.actions.length;
    return problem.actions;
  };

/**
 * Build the next action layer and fact layer from the last fact layer. `mutex.n` counts mutex tests: one per
 * pair of preconditions checked for an action, per pair of actions, and per pair of facts in the new layer.
 */
function expand(levels: GPLevel[], source: ActionSource, mutex: { n: number } = { n: 0 }) {
  const last = levels[levels.length - 1];
  const facts = new Set(last.facts);
  const acts: GPAction[] = [];
  for (const a of source(last.facts)) {
    if (!a.pre.every((p) => facts.has(p))) continue;
    let ok = true;
    for (let i = 0; i < a.pre.length && ok; i++)
      for (let j = i + 1; j < a.pre.length && ok; j++) {
        mutex.n++;
        if (last.factMutex.has(pairKey(a.pre[i], a.pre[j]))) ok = false;
      }
    if (ok) acts.push({ name: a.name, pre: a.pre, add: a.add, del: a.del, noop: false, source: a });
  }
  for (const f of last.facts) acts.push(noop(f));
  const actionMutex = new Set<string>();
  for (let i = 0; i < acts.length; i++)
    for (let j = i + 1; j < acts.length; j++) {
      mutex.n++;
      if (actionsMutex(acts[i], acts[j], last.factMutex)) actionMutex.add(pairKey(acts[i].name, acts[j].name));
    }
  last.actions = acts;
  last.actionMutex = actionMutex;

  const achievers = new Map<string, GPAction[]>();
  for (const a of acts) for (const f of a.add) achievers.set(f, [...(achievers.get(f) ?? []), a]);
  const next = [...achievers.keys()].sort();
  const factMutex = new Set<string>();
  for (let i = 0; i < next.length; i++)
    for (let j = i + 1; j < next.length; j++) {
      mutex.n++;
      const A = achievers.get(next[i])!,
        B = achievers.get(next[j])!;
      const allMutex = A.every((x) => B.every((y) => x !== y && actionMutex.has(pairKey(x.name, y.name))));
      if (allMutex) factMutex.add(pairKey(next[i], next[j]));
    }
  levels.push({ facts: next, factMutex, actions: [], actionMutex: new Set() });
}

const goalsReachable = (lv: GPLevel, goals: string[]) => {
  const fs = new Set(lv.facts);
  if (!goals.every((g) => fs.has(g))) return false;
  for (let i = 0; i < goals.length; i++) for (let j = i + 1; j < goals.length; j++) if (lv.factMutex.has(pairKey(goals[i], goals[j]))) return false;
  return true;
};

const leveled = (a: GPLevel, b: GPLevel) => a.facts.length === b.facts.length && a.factMutex.size === b.factMutex.size;

export function graphPlan(problem: PlanningProblem, maxLevels = 20, source: ActionSource = groundSource(problem)): GraphPlanResult {
  const mutex = { n: 0 };
  const levels: GPLevel[] = [{ facts: [...new Set(problem.init)].sort(), factMutex: new Set(), actions: [], actionMutex: new Set() }];
  const nogood: Set<string>[] = [new Set()];
  let calls = 0;
  const attempts: GraphPlanResult["attempts"] = [];
  let goalLevel: number | null = null;

  /** Find non-mutex achievers at action layer k-1 for goals at fact layer k, then recurse to layer k-1. */
  const extract = (goals: string[], k: number): StripsAction[][] | null => {
    calls++;
    if (k === 0) return goals.every((g) => levels[0].facts.includes(g)) ? [] : null;
    const key = [...goals].sort().join("&");
    if (nogood[k].has(key)) return null;
    const layer = levels[k - 1];
    const sorted = [...goals].sort();
    const chosen: GPAction[] = [];
    const assign = (i: number): StripsAction[][] | null => {
      if (i === sorted.length) {
        const pre = [...new Set(chosen.flatMap((a) => a.pre))];
        const rest = extract(pre, k - 1);
        if (!rest) return null;
        const step = [...new Set(chosen.filter((a) => !a.noop).map((a) => a.source!))];
        return [...rest, step];
      }
      const g = sorted[i];
      if (chosen.some((a) => a.add.includes(g))) return assign(i + 1);
      // prefer no-ops (keep what is already true), then real actions in order
      const cands = layer.actions.filter((a) => a.add.includes(g)).sort((a, b) => Number(b.noop) - Number(a.noop));
      for (const a of cands) {
        if (chosen.some((c) => layer.actionMutex.has(pairKey(c.name, a.name)))) continue;
        chosen.push(a);
        const r = assign(i + 1);
        if (r) return r;
        chosen.pop();
      }
      return null;
    };
    const r = assign(0);
    if (!r) nogood[k].add(key);
    return r;
  };

  const total = () => nogood.reduce((a, s) => a + s.size, 0);
  let levelOff: number | null = null;
  let lastNogoodsAtLevelOff = -1;
  for (let k = 0; k <= maxLevels; k++) {
    const lv = levels[k];
    if (levelOff === null && k > 0 && leveled(levels[k - 1], lv)) levelOff = k - 1;
    if (goalsReachable(lv, problem.goal)) {
      if (goalLevel === null) goalLevel = k;
      const plan = extract(problem.goal, k);
      attempts.push({ level: k, success: !!plan });
      if (plan) return { levels, goalLevel, plan: plan.filter((s) => s.length > 0), leveledOff: levelOff !== null, extractionCalls: calls, nogoods: total(), attempts, mutexChecks: mutex.n };
      // Termination test: once the graph has levelled off at layer n, if a failed extraction leaves the
      // number of nogoods at layer n unchanged, every later attempt would fail the same way.
      if (levelOff !== null) {
        const n = nogood[levelOff].size;
        if (n === lastNogoodsAtLevelOff) return { levels, goalLevel, plan: null, leveledOff: true, extractionCalls: calls, nogoods: total(), attempts, mutexChecks: mutex.n };
        lastNogoodsAtLevelOff = n;
      }
    } else if (levelOff !== null) {
      // levelled off without the goals ever becoming reachable and non-mutex
      return { levels, goalLevel, plan: null, leveledOff: true, extractionCalls: calls, nogoods: total(), attempts, mutexChecks: mutex.n };
    }
    if (k === maxLevels) break;
    expand(levels, source, mutex);
    nogood.push(new Set());
  }
  return { levels, goalLevel, plan: null, leveledOff: false, extractionCalls: calls, nogoods: total(), attempts, mutexChecks: mutex.n };
}

/**
 * The GraphPlan level heuristic: the first fact layer at which every goal is present and pairwise non-mutex,
 * starting from `state` (Infinity if the graph levels off first). It never overestimates the number of
 * parallel steps, hence never the number of sequential actions, and it is never below h_max.
 */
export function mutexLevel(problem: PlanningProblem, state: Iterable<string>, maxLevels = 30): number {
  return mutexLevelWith(state, problem.goal, groundSource(problem), maxLevels);
}

/** The mutex level with actions from any source (ground scan or lifted matching). */
export function mutexLevelWith(state: Iterable<string>, goal: string[], source: ActionSource, maxLevels = 30, mutex: { n: number } = { n: 0 }): number {
  const levels: GPLevel[] = [{ facts: [...new Set(state)].sort(), factMutex: new Set(), actions: [], actionMutex: new Set() }];
  for (let k = 0; k <= maxLevels; k++) {
    if (goalsReachable(levels[k], goal)) return k;
    if (k > 0 && leveled(levels[k - 1], levels[k])) return Infinity;
    expand(levels, source, mutex);
  }
  return Infinity;
}

/**
 * Expand the planning graph from `state` until it levels off (two consecutive fact layers with the same facts
 * and the same mutex pairs) and return the last fact layer. Mutexes only disappear as the graph grows, so a pair
 * still mutex at that layer holds in no state reachable at any depth: it is a state invariant, and a fact missing
 * from the layer is unreachable.
 */
export function levelledOffLayer(problem: PlanningProblem, state: Iterable<string> = problem.init, maxLevels = 60): { facts: Set<string>; factMutex: Set<string>; level: number } {
  const levels: GPLevel[] = [{ facts: [...new Set(state)].sort(), factMutex: new Set(), actions: [], actionMutex: new Set() }];
  for (let k = 0; k < maxLevels; k++) {
    if (k > 0 && leveled(levels[k - 1], levels[k])) break;
    expand(levels, groundSource(problem));
  }
  const last = levels[levels.length - 1];
  return { facts: new Set(last.facts), factMutex: last.factMutex, level: levels.length - 1 };
}
