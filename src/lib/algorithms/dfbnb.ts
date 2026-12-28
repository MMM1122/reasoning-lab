/**
 * Depth-first branch and bound (DFBnB): depth-first search that remembers the cheapest solution found so far and
 * prunes every path whose f = g + h is not below that bound. With an admissible h nothing pruned could have led to a
 * cheaper solution, so the last solution found is optimal. Its memory is a depth-first stack, linear in the depth,
 * like IDA*'s; unlike IDA* it visits each node at most once per path, and unlike A* it can return a solution early.
 */
import { mulberry32 } from "../random/rng";
import { neighbors, type SearchGraph } from "./search";

export interface Problem {
  start: string;
  succ: (s: string) => { to: string; cost: number }[];
  h: (s: string) => number;
  goal: (s: string) => boolean;
}

export type BnbEvent =
  | { kind: "expand"; path: string[]; g: number; f: number; bound: number }
  | { kind: "prune"; path: string[]; g: number; f: number; bound: number }
  | { kind: "solution"; path: string[]; g: number; bound: number };

export interface BnbResult {
  cost: number;
  path: string[] | null;
  events: BnbEvent[];
  expansions: number;
  pruned: number;
  /** costs of the successive solutions, each cheaper than the last */
  improvements: number[];
  /** largest number of nodes held at once: the current path plus the unexplored siblings along it */
  maxMemory: number;
  capped: boolean;
}

export type ChildOrder = "natural" | "cheapest";

export function dfbnb(p: Problem, opts: { order?: ChildOrder; initialBound?: number; maxExpansions?: number; record?: boolean } = {}): BnbResult {
  const order = opts.order ?? "natural";
  const cap = opts.maxExpansions ?? 1_000_000;
  const record = opts.record ?? true;
  let bound = opts.initialBound ?? Infinity;
  let best: string[] | null = null;
  const events: BnbEvent[] = [];
  let expansions = 0,
    pruned = 0,
    maxMemory = 1,
    capped = false;
  const improvements: number[] = [];
  // stack of frames: node, g, path, remaining children
  type Frame = { path: string[]; g: number; kids: { to: string; cost: number }[] | null };
  const stack: Frame[] = [{ path: [p.start], g: 0, kids: null }];
  const held = () => stack.reduce((t, f) => t + 1 + (f.kids ? f.kids.length : 0), 0);
  while (stack.length) {
    const top = stack[stack.length - 1];
    const s = top.path[top.path.length - 1];
    if (top.kids === null) {
      const f = top.g + p.h(s);
      if (f >= bound) {
        pruned++;
        if (record) events.push({ kind: "prune", path: top.path, g: top.g, f, bound });
        stack.pop();
        continue;
      }
      if (p.goal(s)) {
        bound = top.g;
        best = top.path;
        improvements.push(top.g);
        if (record) events.push({ kind: "solution", path: top.path, g: top.g, bound });
        stack.pop();
        continue;
      }
      if (expansions >= cap) {
        capped = true;
        break;
      }
      expansions++;
      if (record) events.push({ kind: "expand", path: top.path, g: top.g, f, bound });
      let kids = p.succ(s).filter((k) => !top.path.includes(k.to));
      if (order === "cheapest") kids = kids.slice().sort((a, b) => a.cost + p.h(a.to) - (b.cost + p.h(b.to)));
      top.kids = kids.slice().reverse();
      maxMemory = Math.max(maxMemory, held());
    }
    const next = top.kids.pop();
    if (!next) {
      stack.pop();
      continue;
    }
    stack.push({ path: [...top.path, next.to], g: top.g + next.cost, kids: null });
  }
  return { cost: best ? bound : Infinity, path: best, events, expansions, pruned, improvements, maxMemory, capped };
}

export interface PlainResult {
  cost: number;
  expansions: number;
  maxMemory: number;
  iterations?: number;
}

/** A* on a tree or a graph (no reopening needed on trees; on graphs a cheaper path re-queues the node). */
export function astarPlain(p: Problem, maxExpansions = 1_000_000): PlainResult {
  const open: { s: string; g: number; f: number }[] = [{ s: p.start, g: 0, f: p.h(p.start) }];
  const bestG = new Map<string, number>([[p.start, 0]]);
  const closed = new Set<string>();
  let expansions = 0,
    maxMemory = 1;
  while (open.length) {
    let k = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[k].f) k = i;
    const cur = open.splice(k, 1)[0];
    if (cur.g > (bestG.get(cur.s) ?? Infinity)) continue;
    if (p.goal(cur.s)) return { cost: cur.g, expansions, maxMemory };
    if (expansions >= maxExpansions) break;
    expansions++;
    closed.add(cur.s);
    for (const { to, cost } of p.succ(cur.s)) {
      const g = cur.g + cost;
      if (g < (bestG.get(to) ?? Infinity)) {
        bestG.set(to, g);
        open.push({ s: to, g, f: g + p.h(to) });
      }
    }
    maxMemory = Math.max(maxMemory, open.length + closed.size);
  }
  return { cost: Infinity, expansions, maxMemory };
}

/** IDA*: depth-first contours of f, the next threshold being the smallest f that exceeded the last one. */
export function idaPlain(p: Problem, maxExpansions = 1_000_000): PlainResult {
  let threshold = p.h(p.start);
  let expansions = 0,
    maxMemory = 1,
    iterations = 0;
  while (threshold < Infinity) {
    iterations++;
    let next = Infinity;
    let found = Infinity;
    const dfs = (path: string[], g: number): boolean => {
      const s = path[path.length - 1];
      const f = g + p.h(s);
      if (f > threshold) {
        next = Math.min(next, f);
        return false;
      }
      if (p.goal(s)) {
        found = g;
        return true;
      }
      if (expansions >= maxExpansions) return true;
      expansions++;
      maxMemory = Math.max(maxMemory, path.length);
      for (const { to, cost } of p.succ(s)) if (!path.includes(to) && dfs([...path, to], g + cost)) return true;
      return false;
    };
    if (dfs([p.start], 0)) return { cost: found, expansions, maxMemory, iterations };
    threshold = next;
  }
  return { cost: Infinity, expansions, maxMemory, iterations };
}

/* ---------------- Problems ---------------- */

/** A seeded random tree: branching b, depth d, integer edge costs 1–9; every leaf is a goal. */
export function randomTree(b: number, d: number, seed: number): { problem: Problem; cost: (id: string) => number; minEdge: number } {
  const rng = mulberry32(seed);
  const costs = new Map<string, number>();
  const n = (b ** (d + 1) - 1) / (b - 1);
  for (let i = 1; i < n; i++) costs.set(`n${i}`, 1 + Math.floor(rng() * 9));
  const depth = (i: number) => {
    let k = 0;
    while (i > 0) (i = Math.floor((i - 1) / b)), k++;
    return k;
  };
  const idx = (s: string) => Number(s.slice(1));
  const problem: Problem = {
    start: "n0",
    succ: (s) => {
      const i = idx(s);
      if (depth(i) >= d) return [];
      return Array.from({ length: b }, (_, k) => {
        const c = `n${i * b + k + 1}`;
        return { to: c, cost: costs.get(c)! };
      });
    },
    // admissible: every remaining edge costs at least 1
    h: (s) => d - depth(idx(s)),
    goal: (s) => depth(idx(s)) === d,
  };
  return { problem, cost: (id) => costs.get(id) ?? 0, minEdge: 1 };
}

export const withoutH = (p: Problem): Problem => ({ ...p, h: () => 0 });

/** A search-lab graph as a problem. */
export function graphProblem(graph: SearchGraph, start: string, goal: string, heuristic: Record<string, number>): Problem {
  return { start, succ: (s) => neighbors(graph, s), h: (s) => heuristic[s] ?? 0, goal: (s) => s === goal };
}

/* ---------------- Comparison ---------------- */

export const BNB_SEEDS = 20;
export const BNB_SEED = 25000;
export const BNB_TREES: [number, number][] = [
  [3, 6],
  [3, 8],
  [3, 10],
];

export interface BnbRow {
  label: string;
  method: string;
  expansions: number;
  maxMemory: number;
  /** mean cost of the first solution found (DFBnB) or of the only one (A*, IDA*) */
  first: number;
  final: number;
  improvements: number;
  /** runs whose final cost equals A*'s */
  optimal: number;
  of: number;
}

export function bnbRows(b: number, d: number, seeds = BNB_SEEDS): BnbRow[] {
  const acc: Record<string, { e: number; m: number; first: number; final: number; imp: number; opt: number }> = {};
  const methods = ["dfbnb-h0", "dfbnb", "dfbnb-cheapest", "astar", "ida"] as const;
  for (const m of methods) acc[m] = { e: 0, m: 0, first: 0, final: 0, imp: 0, opt: 0 };
  for (let s = 1; s <= seeds; s++) {
    const { problem } = randomTree(b, d, BNB_SEED + 1000 * b + 100 * d + s);
    const a = astarPlain(problem);
    const runs: Record<string, { e: number; m: number; first: number; final: number; imp: number }> = {};
    for (const [key, r] of [
      ["dfbnb-h0", dfbnb(withoutH(problem), { record: false })],
      ["dfbnb", dfbnb(problem, { record: false })],
      ["dfbnb-cheapest", dfbnb(problem, { order: "cheapest", record: false })],
    ] as const)
      runs[key] = { e: r.expansions, m: r.maxMemory, first: r.improvements[0], final: r.cost, imp: r.improvements.length };
    runs.astar = { e: a.expansions, m: a.maxMemory, first: a.cost, final: a.cost, imp: 1 };
    const ida = idaPlain(problem);
    runs.ida = { e: ida.expansions, m: ida.maxMemory, first: ida.cost, final: ida.cost, imp: 1 };
    for (const m of methods) {
      const r = runs[m];
      acc[m].e += r.e;
      acc[m].m += r.m;
      acc[m].first += r.first;
      acc[m].final += r.final;
      acc[m].imp += r.imp;
      if (r.final === a.cost) acc[m].opt++;
    }
  }
  const mean = (x: number) => Math.round((10 * x) / seeds) / 10;
  return methods.map((m) => ({ label: `b${b}d${d}`, method: m, expansions: mean(acc[m].e), maxMemory: mean(acc[m].m), first: mean(acc[m].first), final: mean(acc[m].final), improvements: mean(acc[m].imp), optimal: acc[m].opt, of: seeds }));
}
