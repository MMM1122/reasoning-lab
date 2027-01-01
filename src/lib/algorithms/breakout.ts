/**
 * The breakout method (Morris, AAAI 1993) for local search on binary constraint problems, next to steepest-descent
 * hill climbing, random restarts and tabu search, all counted in the same unit: one scan of every single-variable
 * change.
 *
 * Every constraint carries a weight, 1 at the start, and the cost of an assignment is the total weight of the violated
 * constraints. Each step takes the change that lowers this weighted cost the most; when no change lowers it (a local
 * minimum of the weighted cost), the weight of every violated constraint goes up by one instead, which reshapes the
 * landscape until some change helps. Ties go to the lowest variable, then the lowest value, so a run is determined by
 * its start. A run is solved when no constraint is violated, whatever the weights.
 *
 * The other methods use unweighted cost: hill climbing stops at its first local minimum; random restarts draw a fresh
 * random assignment there; tabu search always takes the best change that is not tabu, even a worsening one, and after
 * a variable leaves a value it may not return to it for `TABU_TENURE_CSP` steps unless that would beat the best cost
 * seen so far.
 */
import { mulberry32 } from "@/lib/random/rng";

export interface BinaryCsp {
  name: string;
  /** number of variables; domains are 0 … size − 1 */
  n: number;
  size: number;
  /** constraints between two variables */
  pairs: [number, number][];
  /** true when values a (for pairs[c][0]) and b (for pairs[c][1]) violate constraint c */
  violated: (c: number, a: number, b: number) => boolean;
}

export function queensCsp(n: number): BinaryCsp {
  const pairs: [number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push([i, j]);
  return { name: `queens${n}`, n, size: n, pairs, violated: (c, a, b) => a === b || Math.abs(a - b) === pairs[c][1] - pairs[c][0] };
}

/** A graph with a hidden colouring (so it is colourable): edges only join vertices of different hidden colours. */
export function plantedColouring(n: number, colours: number, edges: number, seed: number): BinaryCsp & { hidden: number[] } {
  const rng = mulberry32(seed);
  const hidden = Array.from({ length: n }, () => Math.floor(rng() * colours));
  const seen = new Set<number>();
  const pairs: [number, number][] = [];
  let guard = 0;
  while (pairs.length < edges && guard++ < 100000) {
    const a = Math.floor(rng() * n);
    const b = Math.floor(rng() * n);
    if (a === b || hidden[a] === hidden[b]) continue;
    const [i, j] = a < b ? [a, b] : [b, a];
    if (seen.has(i * n + j)) continue;
    seen.add(i * n + j);
    pairs.push([i, j]);
  }
  pairs.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  return { name: `colour${n}`, n, size: colours, pairs, violated: (_c, a, b) => a === b, hidden };
}

export function colouringCsp(name: string, n: number, colours: number, pairs: [number, number][]): BinaryCsp {
  return { name, n, size: colours, pairs, violated: (_c, a, b) => a === b };
}

export const violatedList = (csp: BinaryCsp, a: number[]) => csp.pairs.map((p, c) => (csp.violated(c, a[p[0]], a[p[1]]) ? c : -1)).filter((c) => c >= 0);

export type LocalKind = "hill" | "restart" | "tabu" | "breakout";
export const LOCAL_KINDS: LocalKind[] = ["hill", "restart", "tabu", "breakout"];
export const TABU_TENURE_CSP = 20;

export interface BreakoutStep {
  step: number;
  /** a change (var, from, to, weighted delta) or a weight raise on these constraints, or a restart */
  move?: { v: number; from: number; to: number; delta: number };
  raised?: number[];
  restart?: boolean;
  /** violated constraints and weighted cost after the step */
  violated: number;
  cost: number;
}

export interface LocalCspRun {
  start: number[];
  /** assignment after every step (index 0 = start) */
  assignments: number[][];
  /** weights after every step (breakout only; otherwise all ones) */
  weights: number[][];
  steps: BreakoutStep[];
  solvedAt: number | null;
}

export function randomAssignment(csp: BinaryCsp, rng: () => number) {
  return Array.from({ length: csp.n }, () => Math.floor(rng() * csp.size));
}

export function localCsp(csp: BinaryCsp, kind: LocalKind, seed: number, maxSteps: number, start?: number[], tenure = TABU_TENURE_CSP): LocalCspRun {
  const rng = mulberry32(seed);
  const a = start ? start.slice() : randomAssignment(csp, rng);
  const adj: { u: number; c: number; first: boolean }[][] = Array.from({ length: csp.n }, () => []);
  csp.pairs.forEach(([i, j], c) => {
    adj[i].push({ u: j, c, first: true });
    adj[j].push({ u: i, c, first: false });
  });
  const w = csp.pairs.map(() => 1);
  const viol = (c: number, first: boolean, x: number, y: number) => (first ? csp.violated(c, x, y) : csp.violated(c, y, x));
  const weighted = kind === "breakout";
  const costOf = () => violatedList(csp, a).reduce((s, c) => s + (weighted ? w[c] : 1), 0);
  const run: LocalCspRun = { start: a.slice(), assignments: [a.slice()], weights: [w.slice()], steps: [], solvedAt: null };
  let cost = costOf();
  let best = cost;
  const tabu = new Map<number, number>();
  if (violatedList(csp, a).length === 0) run.solvedAt = 0;
  for (let step = 1; step <= maxSteps && run.solvedAt === null; step++) {
    let bv = -1;
    let bx = -1;
    let bd = Infinity;
    for (let v = 0; v < csp.n; v++)
      for (let x = 0; x < csp.size; x++) {
        if (x === a[v]) continue;
        let d = 0;
        for (const e of adj[v]) d += (weighted ? w[e.c] : 1) * (Number(viol(e.c, e.first, x, a[e.u])) - Number(viol(e.c, e.first, a[v], a[e.u])));
        if (kind === "tabu" && (tabu.get(v * csp.size + x) ?? 0) >= step && !(cost + d < best)) continue;
        if (d < bd) {
          bd = d;
          bv = v;
          bx = x;
        }
      }
    const rec: BreakoutStep = { step, violated: 0, cost: 0 };
    if (bv >= 0 && (bd < 0 || kind === "tabu")) {
      rec.move = { v: bv, from: a[bv], to: bx, delta: bd };
      if (kind === "tabu") tabu.set(bv * csp.size + a[bv], step + tenure);
      a[bv] = bx;
      cost += bd;
    } else if (kind === "breakout") {
      rec.raised = violatedList(csp, a);
      for (const c of rec.raised) w[c]++;
      cost += rec.raised.length;
    } else if (kind === "restart") {
      rec.restart = true;
      const fresh = randomAssignment(csp, rng);
      for (let v = 0; v < csp.n; v++) a[v] = fresh[v];
      cost = costOf();
    } else {
      // hill climbing: stuck for good
      rec.violated = violatedList(csp, a).length;
      rec.cost = cost;
      run.steps.push(rec);
      run.assignments.push(a.slice());
      run.weights.push(w.slice());
      break;
    }
    best = Math.min(best, cost);
    rec.violated = violatedList(csp, a).length;
    rec.cost = cost;
    run.steps.push(rec);
    run.assignments.push(a.slice());
    run.weights.push(w.slice());
    if (rec.violated === 0) run.solvedAt = step;
  }
  return run;
}

export const BREAKOUT_SEEDS = 30;
export const BREAKOUT_BUDGET = 1000;
/** planted 3-colourings at average degree 4.6 (edges = 2.3 n) */
export const COLOUR_SIZES = [30, 60, 100];
export const BREAKOUT_PROBLEMS = ["queens8", "queens16", ...COLOUR_SIZES.map((n) => `colour${n}`)];
export const TENURE_SWEEP = [5, 10, 20, 40];

/** Instance `s` of a named problem (n-queens is one instance; colouring draws a new graph per seed). */
export function breakoutInstance(name: string, s: number): BinaryCsp {
  if (name.startsWith("queens")) return queensCsp(Number(name.slice(6)));
  const n = Number(name.slice(6));
  return plantedColouring(n, 3, Math.round(2.3 * n), 50000 + 1000 * n + s);
}
export const breakoutSeed = (s: number) => 60000 + s;

export interface BreakoutRow {
  problem: string;
  seeds: number;
  /** per method (LOCAL_KINDS order): runs solved within the budget, and the median scans of the solved runs */
  methods: { kind: LocalKind; solved: number; median: number | null }[];
}

export function breakoutRows(seeds = BREAKOUT_SEEDS, budget = BREAKOUT_BUDGET): BreakoutRow[] {
  return BREAKOUT_PROBLEMS.map((problem) => ({
    problem,
    seeds,
    methods: LOCAL_KINDS.map((kind) => {
      const at: number[] = [];
      for (let s = 0; s < seeds; s++) {
        const r = localCsp(breakoutInstance(problem, s), kind, breakoutSeed(s), budget);
        if (r.solvedAt !== null) at.push(r.solvedAt);
      }
      at.sort((x, y) => x - y);
      return { kind, solved: at.length, median: at.length ? at[Math.floor((at.length - 1) / 2)] : null };
    }),
  }));
}

/** Tabu search's solved runs on the two larger colouring sizes, for each tenure in TENURE_SWEEP. */
export function tenureSweep(seeds = BREAKOUT_SEEDS, budget = BREAKOUT_BUDGET): { tenure: number; solved: number[] }[] {
  return TENURE_SWEEP.map((tenure) => ({
    tenure,
    solved: COLOUR_SIZES.slice(1).map((n) => {
      let k = 0;
      for (let s = 0; s < seeds; s++) if (localCsp(breakoutInstance(`colour${n}`, s), "tabu", breakoutSeed(s), budget, undefined, tenure).solvedAt !== null) k++;
      return k;
    }),
  }));
}
