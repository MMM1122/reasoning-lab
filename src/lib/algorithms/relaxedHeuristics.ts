import { stateKey, type PlanningProblem, type StripsAction } from "./planning";
import { MinHeap } from "./heap";

/**
 * Heuristics of the delete relaxation P⁺ (every delete list emptied), with unit action costs.
 *
 * h_add (Bonet & Geffner's additive heuristic) solves the cost equations
 *     c(p) = 0                                   if p holds in s
 *     c(p) = min over achievers a of  1 + Σ_{q ∈ pre(a)} c(q)
 * and sums them over the goals. It counts shared sub-plans once per use, so it can overestimate.
 *
 * h⁺ is the length of a shortest plan for P⁺ from s. It is admissible (any real plan is also a relaxed plan)
 * and h_max ≤ h⁺ ≤ h*, but computing it is NP-hard, so it is found here by A* over relaxed states, with a cap.
 */

export { hAdd, hAddCosts } from "./planning";

/** Facts that can matter for the goals: the goals, and the preconditions of any action that adds a relevant fact. */
export function relevantFacts(problem: PlanningProblem): Set<string> {
  const rel = new Set(problem.goal);
  let changed = true;
  while (changed) {
    changed = false;
    for (const a of problem.actions) {
      if (!a.add.some((f) => rel.has(f))) continue;
      for (const p of a.pre) {
        if (!rel.has(p)) {
          rel.add(p);
          changed = true;
        }
      }
    }
  }
  return rel;
}

/** h_max of a relaxed fact set, by layers (used as the admissible guide for the h⁺ search). */
function relaxedHmax(actions: StripsAction[], facts: Set<string>, goal: string[]): number {
  const have = new Set(facts);
  const missing = () => goal.some((g) => !have.has(g));
  let k = 0;
  while (missing()) {
    const add: string[] = [];
    for (const a of actions) if (a.pre.every((p) => have.has(p))) for (const f of a.add) if (!have.has(f)) add.push(f);
    if (!add.length) return Infinity;
    for (const f of add) have.add(f);
    k++;
  }
  return k;
}

export interface HPlusResult {
  /** h⁺, or null when the search hit its cap before proving the optimum */
  h: number | null;
  /** one shortest relaxed plan (empty when h is null or 0) */
  plan: StripsAction[];
  expanded: number;
  /** the relaxed goal cannot be reached at all */
  unreachable: boolean;
}

/**
 * h⁺ by A* over relaxed states (sets of facts reached so far), guided by h_max, which is admissible for P⁺.
 * Two reductions keep it small without losing optimality: only actions that add a new *relevant* fact are
 * applied (an action adding nothing relevant can be dropped from any relaxed plan), and states are identified by
 * their relevant facts (in P⁺ the order of actions never matters, only the set of facts reached).
 */
export function hPlus(problem: PlanningProblem, state: Iterable<string>, maxExpanded = 5000): HPlusResult {
  const rel = relevantFacts(problem);
  const actions = problem.actions.filter((a) => a.add.some((f) => rel.has(f)));
  const start = new Set([...state].filter((f) => rel.has(f)));
  const h0 = relaxedHmax(actions, start, problem.goal);
  if (!Number.isFinite(h0)) return { h: Infinity, plan: [], expanded: 0, unreachable: true };
  type Node = { s: Set<string>; path: StripsAction[]; h: number; order: number };
  const frontier = new MinHeap<Node>((a, b) => a.path.length + a.h - (b.path.length + b.h) || a.h - b.h || a.order - b.order);
  let order = 0;
  frontier.push({ s: start, path: [], h: h0, order: order++ });
  const bestG = new Map<string, number>([[stateKey(start), 0]]);
  let expanded = 0;
  while (frontier.size) {
    const node = frontier.pop()!;
    if (node.path.length > (bestG.get(stateKey(node.s)) ?? Infinity)) continue;
    if (problem.goal.every((g) => node.s.has(g))) return { h: node.path.length, plan: node.path, expanded, unreachable: false };
    if (expanded >= maxExpanded) return { h: null, plan: [], expanded, unreachable: false };
    expanded++;
    for (const a of actions) {
      if (!a.pre.every((p) => node.s.has(p))) continue;
      const gained = a.add.filter((f) => rel.has(f) && !node.s.has(f));
      if (!gained.length) continue;
      const n = new Set(node.s);
      for (const f of gained) n.add(f);
      const k = stateKey(n);
      const g = node.path.length + 1;
      if (g >= (bestG.get(k) ?? Infinity)) continue;
      bestG.set(k, g);
      const h = relaxedHmax(actions, n, problem.goal);
      if (!Number.isFinite(h)) continue;
      frontier.push({ s: n, path: [...node.path, a], h, order: order++ });
    }
  }
  return { h: Infinity, plan: [], expanded, unreachable: true };
}
