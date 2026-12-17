import { actionCost, stateKey, type PlanningProblem } from "./planning";
import { MinHeap } from "./heap";

/**
 * Pattern databases: an abstraction heuristic, a different family from the delete relaxation.
 *
 * A pattern P is a set of facts. Projecting onto P keeps only those facts: an abstract state is s ∩ P, and an
 * abstract action has pre ∩ P, add ∩ P and del ∩ P. Every real transition s → s' becomes an abstract transition
 * s ∩ P → s' ∩ P (the projected preconditions hold, and the projected effects give s' ∩ P), so every real plan is
 * an abstract plan of the same cost: the abstract distance to the goal never overestimates. It is computed once,
 * for every abstract state, by exploring the abstract space and running Dijkstra backwards from the abstract goal
 * states; during search the heuristic is a table lookup. Several patterns combine by taking the maximum.
 *
 * Patterns here: one per goal fact, holding every fact that mentions an object of that goal. A pattern whose
 * abstract space grows past `maxStates` is dropped (it would be too large to store).
 */

export interface Pattern {
  /** the goal fact the pattern was built for */
  goal: string;
  facts: string[];
  /** abstract states explored */
  states: number;
  /** the abstract goal distance of the initial state */
  hInit: number;
  /** the abstract goal distance of every explored abstract state (∞ when it cannot reach the abstract goal) */
  table: Map<string, number>;
  dropped: boolean;
}

export interface PatternDatabase {
  patterns: Pattern[];
  /** abstract states explored over all patterns (the precomputation's size) */
  totalStates: number;
}

const argsOf = (fact: string) => {
  const m = fact.match(/^[^(]+\((.*)\)$/);
  return m ? m[1].split(",").map((x) => x.trim()) : [];
};

function allFacts(problem: PlanningProblem): string[] {
  const facts = new Set<string>(problem.init);
  for (const a of problem.actions) for (const f of [...a.pre, ...a.add, ...a.del]) facts.add(f);
  for (const g of problem.goal) facts.add(g);
  return [...facts].sort();
}

export function goalPatterns(problem: PlanningProblem): { goal: string; facts: string[] }[] {
  const facts = allFacts(problem);
  return problem.goal.map((g) => {
    const objs = new Set(argsOf(g));
    return { goal: g, facts: facts.filter((f) => argsOf(f).some((x) => objs.has(x))) };
  });
}

/** Build the table for one pattern. */
export function buildPattern(problem: PlanningProblem, goal: string, facts: string[], maxStates = 20000): Pattern {
  const P = new Set(facts);
  const proj = (xs: Iterable<string>) => [...xs].filter((f) => P.has(f));
  // distinct abstract actions that change something
  const seen = new Set<string>();
  const acts: { pre: string[]; add: string[]; del: string[]; cost: number }[] = [];
  for (const a of problem.actions) {
    const x = { pre: proj(a.pre), add: proj(a.add), del: proj(a.del), cost: actionCost(a) };
    if (!x.add.length && !x.del.length) continue;
    const k = `${x.pre.join("|")}>${x.add.join("|")}>${x.del.join("|")}>${x.cost}`;
    if (seen.has(k)) continue;
    seen.add(k);
    acts.push(x);
  }
  const absGoal = proj(problem.goal);
  const start = proj(problem.init);
  // forward exploration of the abstract space, remembering reverse edges
  const ids = new Map<string, number>();
  const states: Set<string>[] = [];
  const rev: { from: number; cost: number }[][] = [];
  const id = (s: Set<string>) => {
    const k = stateKey(s);
    let i = ids.get(k);
    if (i === undefined) {
      i = states.length;
      ids.set(k, i);
      states.push(s);
      rev.push([]);
    }
    return i;
  };
  id(new Set(start));
  for (let i = 0; i < states.length; i++) {
    if (states.length > maxStates) return { goal, facts, states: states.length, hInit: 0, table: new Map(), dropped: true };
    const s = states[i];
    for (const a of acts) {
      if (!a.pre.every((p) => s.has(p))) continue;
      const n = new Set(s);
      for (const d of a.del) n.delete(d);
      for (const f of a.add) n.add(f);
      const j = id(n);
      if (j !== i) rev[j].push({ from: i, cost: a.cost });
    }
  }
  // Dijkstra backwards from every abstract goal state
  const dist = new Array<number>(states.length).fill(Infinity);
  const heap = new MinHeap<{ i: number; d: number }>((x, y) => x.d - y.d);
  states.forEach((s, i) => {
    if (absGoal.every((g) => s.has(g))) {
      dist[i] = 0;
      heap.push({ i, d: 0 });
    }
  });
  while (heap.size) {
    const { i, d } = heap.pop()!;
    if (d > dist[i]) continue;
    for (const e of rev[i])
      if (d + e.cost < dist[e.from]) {
        dist[e.from] = d + e.cost;
        heap.push({ i: e.from, d: d + e.cost });
      }
  }
  const table = new Map<string, number>();
  ids.forEach((i, k) => table.set(k, dist[i]));
  return { goal, facts, states: states.length, hInit: dist[0], table, dropped: false };
}

const cache = new WeakMap<PlanningProblem, PatternDatabase>();

/** The pattern collection for a problem, built once and cached per problem object. */
export function patternDatabase(problem: PlanningProblem, maxStates = 20000): PatternDatabase {
  const hit = cache.get(problem);
  if (hit) return hit;
  const patterns = goalPatterns(problem).map((p) => buildPattern(problem, p.goal, p.facts, maxStates));
  const db = { patterns, totalStates: patterns.reduce((a, p) => a + p.states, 0) };
  cache.set(problem, db);
  return db;
}

/**
 * Value of one pattern at a state: ∞ when the abstract state cannot reach the abstract goal. A state reachable
 * from the initial state always projects onto an explored abstract state; any other state gets 0 (no information).
 */
export function patternValue(p: Pattern, state: Iterable<string>): number {
  if (p.dropped) return 0;
  const P = new Set(p.facts);
  const k = stateKey([...state].filter((f) => P.has(f)));
  return p.table.get(k) ?? 0;
}

/** h_PDB: the maximum over the patterns. Admissible (each is), and consistent. */
export function hPDB(problem: PlanningProblem, state: Iterable<string>): number {
  const db = patternDatabase(problem);
  const s = [...state];
  let h = 0;
  for (const p of db.patterns) {
    const v = patternValue(p, s);
    if (v > h) h = v;
  }
  return h;
}
