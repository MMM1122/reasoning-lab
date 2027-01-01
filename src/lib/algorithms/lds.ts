/**
 * Limited discrepancy search (Harvey and Ginsberg, IJCAI 1995) against depth-first backtracking, both with forward
 * checking, a fixed variable order and the same value ordering.
 *
 * The value ordering is least constraining value: values that remove the fewest values from the domains of unassigned
 * neighbours come first; ties are broken by a seeded random ranking, so each seed gives a different, equally good
 * heuristic. Taking any value other than the first is one discrepancy.
 *
 * Depth-first backtracking tries the values in order and backs up chronologically, so a wrong first choice near the
 * root is revisited only after the whole subtree below it has failed. Limited discrepancy search runs iterations
 * k = 0, 1, 2, …; iteration k visits only paths with at most k discrepancies, and (as in the paper's probe) at each
 * node it spends a discrepancy before following the heuristic, so it tries going against the heuristic early in the
 * path first. Each iteration repeats the paths of the earlier ones, which the node counts include.
 *
 * With more than two values per variable, counting every non-first value as one discrepancy lets iteration k try
 * every alternative at every level; the "rank" count (the third value costs two, and so on) is one adaptation for
 * such trees.
 */
import { mulberry32 } from "@/lib/random/rng";
import { plantedColouring, queensCsp, type BinaryCsp } from "./breakout";

export type LdsCost = "one" | "rank";

export interface TreeStats {
  /** assignments tried (nodes below the root), over all iterations for LDS */
  nodes: number;
  /** complete assignments and dead ends reached (a dead end empties some future domain) */
  leaves: number;
  solution: number[] | null;
  /** LDS: the iteration that found the solution */
  iteration?: number;
  /** nodes when the budget ran out, or null */
  exhausted: boolean;
}

export interface Ctx {
  csp: BinaryCsp;
  order: number[];
  pos: number[];
  nb: { u: number; c: number; first: boolean }[][];
  rank: number[][];
  budget: number;
  nodes: number;
  leaves: number;
  /** LDS only: leaf order as paths of value choices (recorded when small) */
  trace?: string[];
}

export function setup(csp: BinaryCsp, seed: number, budget: number, order?: number[]): Ctx {
  const nb: Ctx["nb"] = Array.from({ length: csp.n }, () => []);
  csp.pairs.forEach(([i, j], c) => {
    nb[i].push({ u: j, c, first: true });
    nb[j].push({ u: i, c, first: false });
  });
  const ord = order ?? Array.from({ length: csp.n }, (_, i) => i);
  const pos = Array(csp.n).fill(0);
  ord.forEach((v, k) => (pos[v] = k));
  const rng = mulberry32(seed);
  const rank = Array.from({ length: csp.n }, () => {
    const r = Array.from({ length: csp.size }, (_, d) => d);
    for (let k = r.length - 1; k > 0; k--) {
      const j = Math.floor(rng() * (k + 1));
      [r[k], r[j]] = [r[j], r[k]];
    }
    const out = Array(csp.size).fill(0);
    r.forEach((d, k) => (out[d] = k));
    return out;
  });
  return { csp, order: ord, pos, nb, rank, budget, nodes: 0, leaves: 0 };
}

const vio = (ctx: Ctx, e: { c: number; first: boolean }, x: number, y: number) => (e.first ? ctx.csp.violated(e.c, x, y) : ctx.csp.violated(e.c, y, x));

/** the values of the variable at depth i in heuristic order, each with the number of future values it removes and whether it empties a domain */
export function children(ctx: Ctx, i: number, dom: number[][]): { v: number; removed: number; dead: boolean }[] {
  const x = ctx.order[i];
  const out = dom[x].map((v) => {
    let removed = 0;
    let dead = false;
    for (const e of ctx.nb[x]) {
      if (ctx.pos[e.u] <= i) continue;
      let kept = 0;
      for (const y of dom[e.u]) if (!vio(ctx, e, v, y)) kept++;
      removed += dom[e.u].length - kept;
      if (!kept) dead = true;
    }
    return { v, removed, dead };
  });
  out.sort((a, b) => a.removed - b.removed || ctx.rank[x][a.v] - ctx.rank[x][b.v]);
  return out;
}

/** the domains after assigning v to the variable at depth i (forward checking) */
export function narrow(ctx: Ctx, i: number, dom: number[][], v: number): number[][] {
  const x = ctx.order[i];
  const next = dom.slice();
  for (const e of ctx.nb[x]) if (ctx.pos[e.u] > i) next[e.u] = dom[e.u].filter((y) => !vio(ctx, e, v, y));
  return next;
}

export function dfsSearch(csp: BinaryCsp, seed: number, budget: number, order?: number[]): TreeStats {
  const ctx = setup(csp, seed, budget, order);
  const a = Array(csp.n).fill(-1);
  const go = (i: number, dom: number[][]): boolean => {
    if (i === csp.n) return true;
    for (const ch of children(ctx, i, dom)) {
      if (ctx.nodes >= ctx.budget) return false;
      ctx.nodes++;
      a[ctx.order[i]] = ch.v;
      if (ch.dead) {
        ctx.leaves++;
        continue;
      }
      if (i + 1 === csp.n) ctx.leaves++;
      if (go(i + 1, narrow(ctx, i, dom, ch.v))) return true;
    }
    a[ctx.order[i]] = -1;
    return false;
  };
  const dom = Array.from({ length: csp.n }, () => Array.from({ length: csp.size }, (_, d) => d));
  const ok = go(0, dom);
  return { nodes: ctx.nodes, leaves: ctx.leaves, solution: ok ? a.slice() : null, exhausted: !ok && ctx.nodes >= budget };
}

export function ldsSearch(csp: BinaryCsp, seed: number, budget: number, order?: number[], maxK = csp.n * csp.size, traceLeaves = false, cost: LdsCost = "one"): TreeStats & { trace?: string[][]; perIteration: { nodes: number; leaves: number }[] } {
  const ctx = setup(csp, seed, budget, order);
  const a = Array(csp.n).fill(-1);
  const traces: string[][] = [];
  let path: string[] = [];
  const probe = (i: number, dom: number[][], k: number): boolean => {
    if (i === csp.n) return true;
    const ch = children(ctx, i, dom);
    // discrepancies first (the value ranked r + 2 costs one discrepancy, or r + 1 when counting by rank), then the heuristic's choice
    const plan = [...ch.slice(1).map((c, r) => ({ c, k: k - (cost === "one" ? 1 : r + 1), tag: "d" })), ...(ch.length ? [{ c: ch[0], k, tag: "h" }] : [])].filter((x) => x.k >= 0);
    for (const { c, k: kk, tag } of plan) {
      if (ctx.nodes >= ctx.budget) return false;
      ctx.nodes++;
      a[ctx.order[i]] = c.v;
      path.push(tag === "h" ? "h" : `d${c.v}`);
      if (c.dead || i + 1 === csp.n) {
        ctx.leaves++;
        if (traceLeaves) traces[traces.length - 1].push(path.join(" "));
      }
      if (!c.dead && probe(i + 1, narrow(ctx, i, dom, c.v), kk)) return true;
      path.pop();
    }
    return false;
  };
  const dom = Array.from({ length: csp.n }, () => Array.from({ length: csp.size }, (_, d) => d));
  const perIteration: { nodes: number; leaves: number }[] = [];
  for (let k = 0; k <= maxK; k++) {
    if (traceLeaves) traces.push([]);
    path = [];
    const n0 = ctx.nodes;
    const l0 = ctx.leaves;
    const found = probe(0, dom, k);
    perIteration.push({ nodes: ctx.nodes - n0, leaves: ctx.leaves - l0 });
    if (found) return { nodes: ctx.nodes, leaves: ctx.leaves, solution: a.slice(), iteration: k, exhausted: false, trace: traceLeaves ? traces : undefined, perIteration };
    if (ctx.nodes >= budget) break;
  }
  return { nodes: ctx.nodes, leaves: ctx.leaves, solution: null, exhausted: ctx.nodes >= budget, trace: traceLeaves ? traces : undefined, perIteration };
}


export const LDS_PROBLEMS = ["queens12", "queens20", "colour30", "colour60", "colour100"];
export const LDS_BUDGETS = [300, 1000, 3000, 20000];
export const LDS_SEEDS = 30;
export const LDS_METHODS = ["dfs", "lds", "ldsRank"] as const;
export type LdsMethod = (typeof LDS_METHODS)[number];

/** n-queens is one board (column order); colouring draws a planted 3-colouring per seed, highest degree first. */
export function ldsInstance(problem: string, s: number): { csp: BinaryCsp; order: number[] } {
  const n = Number(problem.replace(/\D+/, ""));
  if (problem.startsWith("queens")) return { csp: queensCsp(n), order: Array.from({ length: n }, (_, i) => i) };
  const csp = plantedColouring(n, 3, Math.round(2.3 * n), 100000 + 1000 * n + s);
  const deg = Array(n).fill(0);
  for (const [i, j] of csp.pairs) {
    deg[i]++;
    deg[j]++;
  }
  return { csp, order: Array.from({ length: n }, (_, i) => i).sort((a, b) => deg[b] - deg[a] || a - b) };
}
export const ldsSeed = (s: number) => 110000 + s;

export function runMethod(method: LdsMethod, problem: string, s: number, budget = LDS_BUDGETS[LDS_BUDGETS.length - 1]) {
  const { csp, order } = ldsInstance(problem, s);
  return method === "dfs" ? dfsSearch(csp, ldsSeed(s), budget, order) : ldsSearch(csp, ldsSeed(s), budget, order, undefined, false, method === "lds" ? "one" : "rank");
}

export interface LdsRow {
  problem: string;
  seeds: number;
  /** per method: runs solved within each budget in LDS_BUDGETS, and median nodes of the runs solved within the largest */
  methods: { method: LdsMethod; within: number[]; median: number | null }[];
}

export function ldsRows(seeds = LDS_SEEDS): LdsRow[] {
  return LDS_PROBLEMS.map((problem) => ({
    problem,
    seeds,
    methods: LDS_METHODS.map((method) => {
      const nodes: number[] = [];
      for (let s = 0; s < seeds; s++) {
        const r = runMethod(method, problem, s);
        nodes.push(r.solution ? r.nodes : Infinity);
      }
      const solved = nodes.filter((x) => x < Infinity).sort((a, b) => a - b);
      return { method, within: LDS_BUDGETS.map((b) => nodes.filter((x) => x <= b).length), median: solved.length ? solved[Math.floor((solved.length - 1) / 2)] : null };
    }),
  }));
}
