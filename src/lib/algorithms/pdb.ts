import { actionCost, astarPlan, hMax, planCost, stateKey, type PlanningProblem } from "./planning";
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

/* ---------------- Grown, additive pattern collections ---------------- */

/** Two patterns are additive when no action changes facts in both: the abstract plans then never share the cost of an action. */
export function additive(problem: PlanningProblem, a: Pattern, b: Pattern): boolean {
  const A = new Set(a.facts);
  const B = new Set(b.facts);
  for (const x of problem.actions) {
    const eff = [...x.add, ...x.del];
    if (eff.some((f) => A.has(f)) && eff.some((f) => B.has(f))) return false;
  }
  return true;
}

/** Candidate groups for growing a pattern: facts in preconditions of actions that change the pattern, grouped by predicate and first argument. */
function growthCandidates(problem: PlanningProblem, facts: Set<string>): string[][] {
  const groups = new Map<string, Set<string>>();
  for (const a of problem.actions) {
    if (![...a.add, ...a.del].some((f) => facts.has(f))) continue;
    for (const p of a.pre) {
      if (facts.has(p)) continue;
      const key = `${p.slice(0, p.indexOf("("))}(${argsOf(p)[0] ?? ""}`;
      (groups.get(key) ?? groups.set(key, new Set()).get(key)!).add(p);
    }
  }
  // a group brings in every fact of its predicate and first argument, not only those seen in preconditions
  const all = allFacts(problem);
  return [...groups.keys()].sort().map((key) => all.filter((f) => f.startsWith(key + ",") || f === key + ")"));
}

export interface GrownCollection {
  patterns: Pattern[];
  /** groups of mutually additive patterns: h = the largest group sum */
  groups: number[][];
  /** abstract states explored while choosing and building patterns */
  builtStates: number;
  /** growth steps that were kept */
  steps: { goal: string; added: string[]; hInit: number }[];
}

/**
 * Hill climbing on each goal pattern: try adding each candidate group, keep the one that raises the pattern's
 * value at the initial state the most (ties: the smaller pattern), stop when nothing raises it or the abstract
 * space would pass `maxStates`. The grown patterns are then split greedily into additive groups.
 */
export function grownCollection(problem: PlanningProblem, maxStates = 5000, maxSteps = 4): GrownCollection {
  let builtStates = 0;
  const steps: GrownCollection["steps"] = [];
  const patterns = goalPatterns(problem).map(({ goal, facts }) => {
    let best = buildPattern(problem, goal, facts, maxStates);
    builtStates += best.states;
    for (let step = 0; step < maxSteps && !best.dropped; step++) {
      let next: Pattern | null = null;
      for (const group of growthCandidates(problem, new Set(best.facts))) {
        const cand = buildPattern(problem, goal, [...new Set([...best.facts, ...group])].sort(), maxStates);
        builtStates += cand.states;
        if (cand.dropped || cand.hInit <= best.hInit) continue;
        if (!next || cand.hInit > next.hInit || (cand.hInit === next.hInit && cand.states < next.states)) next = cand;
      }
      if (!next) break;
      steps.push({ goal, added: next.facts.filter((f) => !best.facts.includes(f)), hInit: next.hInit });
      best = next;
    }
    return best;
  });
  const groups: number[][] = [];
  patterns.forEach((p, i) => {
    if (p.dropped) return;
    const g = groups.find((grp) => grp.every((j) => additive(problem, patterns[j], p)));
    if (g) g.push(i);
    else groups.push([i]);
  });
  return { patterns, groups, builtStates, steps };
}

const grownCache = new WeakMap<PlanningProblem, GrownCollection>();
export function grownDatabase(problem: PlanningProblem): GrownCollection {
  let c = grownCache.get(problem);
  if (!c) grownCache.set(problem, (c = grownCollection(problem)));
  return c;
}

/** Grown, additive pattern databases: the largest sum over a group of additive patterns. Admissible. */
export function hPDBGrown(problem: PlanningProblem, state: Iterable<string>): number {
  const c = grownDatabase(problem);
  const s = [...state];
  const vals = c.patterns.map((p) => patternValue(p, s));
  let h = 0;
  for (const g of c.groups) {
    const sum = g.reduce((acc, i) => acc + vals[i], 0);
    if (sum > h) h = sum;
  }
  // a single pattern is a group on its own only if it was additive with nothing earlier; the max is still covered
  for (const v of vals) if (v > h) h = v;
  return h;
}

/* ---------------- One hand-picked pattern ---------------- */

export interface PatternExperiment {
  states: number;
  dropped: boolean;
  hInit: number;
  /** abstract states by their goal distance ("∞" for those that cannot reach the abstract goal) */
  histogram: { distance: number; count: number }[];
  /** A* guided by this one pattern, and the baselines on the same problem */
  astar: { cost: number | null; expanded: number; truncated: boolean };
  hmax: { expanded: number };
  ucs: { cost: number | null; expanded: number };
}

/** Build a pattern from the given facts and run A* with it alone, next to A* with h_max and uniform-cost search. */
export function patternExperiment(problem: PlanningProblem, facts: string[], cap = 5000, maxStates = 20000): PatternExperiment {
  const pat = buildPattern(problem, "(hand-picked)", [...new Set(facts)].sort(), maxStates);
  const counts = new Map<number, number>();
  for (const d of pat.table.values()) counts.set(d, (counts.get(d) ?? 0) + 1);
  const histogram = [...counts.entries()].sort((a, b) => a[0] - b[0]).map(([distance, count]) => ({ distance, count }));
  const a = astarPlan(problem, cap, (_p, s) => patternValue(pat, s));
  const h = astarPlan(problem, cap, hMax);
  const u = astarPlan(problem, cap, () => 0);
  return {
    states: pat.states,
    dropped: pat.dropped,
    hInit: pat.dropped ? 0 : pat.hInit,
    histogram,
    astar: { cost: a.plan ? planCost(a.plan) : null, expanded: a.expanded, truncated: a.truncated },
    hmax: { expanded: h.expanded },
    ucs: { cost: u.plan ? planCost(u.plan) : null, expanded: u.expanded },
  };
}
