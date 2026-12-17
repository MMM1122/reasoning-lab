import type { PlanningProblem, StripsAction } from "./planning";

/**
 * Landmarks of the delete relaxation.
 *
 * A fact landmark for state s is a fact that every plan from s must make true at some point. Exactly deciding
 * that for the real problem is as hard as planning, but for the delete relaxation P⁺ there is a simple, exact
 * test: p (not already true in s) is a landmark of P⁺ iff the goals become unreachable in P⁺ once every action
 * that adds p is removed. Every real plan is also a relaxed plan, so landmarks of P⁺ are landmarks of the real
 * problem too.
 *
 * Two heuristics come from them:
 *  - the landmark count h_LM(s): how many landmarks are still to be achieved. Not admissible, because one action
 *    can achieve several landmarks at once.
 *  - the hitting-set bound h_LM-HS(s): each landmark's achievers form a disjunctive action landmark (some action
 *    of that set must occur in every plan), so the smallest set of actions that contains one achiever of every
 *    landmark is a lower bound on the plan length. Admissible, and h_LM-HS ≤ h⁺.
 */

/** Facts reachable in P⁺ from `state` using only actions not in `banned`; returns the layer of each fact. */
function relaxedReach(actions: StripsAction[], state: Iterable<string>, banned?: Set<string>): Map<string, number> {
  const level = new Map<string, number>();
  for (const f of state) level.set(f, 0);
  const used = new Set<string>();
  for (let k = 0; ; k++) {
    const add: string[] = [];
    for (const a of actions) {
      if (used.has(a.name) || banned?.has(a.name) || !a.pre.every((p) => level.has(p))) continue;
      used.add(a.name);
      for (const f of a.add) if (!level.has(f) && !add.includes(f)) add.push(f);
    }
    if (!add.length) return level;
    for (const f of add) level.set(f, k + 1);
  }
}

export interface LandmarkInfo {
  /** fact landmarks not true in the state, ordered by the relaxed layer where they first appear */
  landmarks: string[];
  /** relaxed layer of each landmark */
  layer: Record<string, number>;
  /** for each landmark, the names of the actions that add it and are reachable (a disjunctive action landmark) */
  achievers: Record<string, string[]>;
  /** relaxed reachability tests run (one per candidate fact) */
  tests: number;
  /** the goals cannot be reached even in P⁺: every heuristic is ∞ */
  unreachable: boolean;
}

export function relaxedLandmarks(problem: PlanningProblem, state: Iterable<string>): LandmarkInfo {
  const start = new Set(state);
  const level = relaxedReach(problem.actions, start);
  if (!problem.goal.every((g) => level.has(g))) return { landmarks: [], layer: {}, achievers: {}, tests: 0, unreachable: true };
  const reachableActions = problem.actions.filter((a) => a.pre.every((p) => level.has(p)));
  const addersOf = new Map<string, string[]>();
  for (const a of reachableActions) for (const f of a.add) if (!start.has(f)) (addersOf.get(f) ?? addersOf.set(f, []).get(f)!).push(a.name);
  const landmarks: string[] = [];
  let tests = 0;
  for (const f of level.keys()) {
    if (start.has(f)) continue;
    tests++;
    const without = relaxedReach(reachableActions, start, new Set(addersOf.get(f) ?? []));
    if (!problem.goal.every((g) => without.has(g))) landmarks.push(f);
  }
  landmarks.sort((x, y) => level.get(x)! - level.get(y)! || x.localeCompare(y));
  return {
    landmarks,
    layer: Object.fromEntries(landmarks.map((l) => [l, level.get(l)!])),
    achievers: Object.fromEntries(landmarks.map((l) => [l, [...(addersOf.get(l) ?? [])].sort()])),
    tests,
    unreachable: false,
  };
}

/** The landmark-count heuristic: landmarks not yet achieved. Not admissible. */
export const hLandmarkCount = (problem: PlanningProblem, state: Iterable<string>) => {
  const info = relaxedLandmarks(problem, state);
  return info.unreachable ? Infinity : info.landmarks.length;
};

export interface HittingSet {
  /** size of a smallest hitting set, or null when the search hit its cap */
  size: number | null;
  /** one smallest hitting set (action names) */
  actions: string[];
  nodes: number;
}

/**
 * Smallest set of elements that intersects every given set, by branch and bound: branch on the elements of the
 * unhit set with fewest elements (one of them must be chosen), and prune when the chosen count plus a lower bound
 * (sets that are pairwise disjoint need one element each) cannot beat the best found.
 */
export function minHittingSet(sets: string[][], maxNodes = 50000): HittingSet {
  const all = sets.map((s) => [...new Set(s)]);
  if (all.some((s) => s.length === 0)) return { size: Infinity, actions: [], nodes: 0 };
  let best: string[] | null = null;
  let nodes = 0;
  let capped = false;
  const disjointBound = (open: string[][]) => {
    // greedy packing of pairwise disjoint sets: each needs its own element
    const used = new Set<string>();
    let n = 0;
    for (const s of [...open].sort((a, b) => a.length - b.length)) {
      if (s.some((x) => used.has(x))) continue;
      s.forEach((x) => used.add(x));
      n++;
    }
    return n;
  };
  const go = (chosen: string[], open: string[][]) => {
    if (capped) return;
    if (++nodes > maxNodes) {
      capped = true;
      return;
    }
    if (!open.length) {
      if (!best || chosen.length < best.length) best = [...chosen];
      return;
    }
    if (best && chosen.length + disjointBound(open) >= best.length) return;
    const pick = open.reduce((a, b) => (b.length < a.length ? b : a));
    for (const x of [...pick].sort()) go([...chosen, x], open.filter((s) => !s.includes(x)));
  };
  go([], all);
  if (capped) return { size: null, actions: [], nodes };
  const found = best as string[] | null;
  return { size: found ? found.length : 0, actions: found ? [...found].sort() : [], nodes };
}

/** The hitting-set bound over the landmarks' achiever sets. Admissible: never above h⁺, so never above h*. */
export function hLandmarkHittingSet(problem: PlanningProblem, state: Iterable<string>, maxNodes = 50000): number | null {
  const info = relaxedLandmarks(problem, state);
  if (info.unreachable) return Infinity;
  return minHittingSet(info.landmarks.map((l) => info.achievers[l]), maxNodes).size;
}
