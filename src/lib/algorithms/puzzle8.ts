/**
 * The 8-puzzle: A* graph search with two admissible, consistent heuristics, misplaced tiles and Manhattan distance,
 * and uniform-cost search (h = 0) as the baseline. Manhattan distance dominates misplaced tiles (it is never smaller),
 * so with consistent heuristics A* with Manhattan expands no node that A* with misplaced tiles would skip (up to ties).
 */
import { mulberry32 } from "@/lib/random/rng";
import { MinHeap } from "./heap";

/** A state is the 9 cells row by row, 0 for the blank. */
export type Board = string;
export const GOAL8: Board = "123456780";
export type Puzzle8Heuristic = "none" | "misplaced" | "manhattan";
export const PUZZLE8_HEURISTICS: Puzzle8Heuristic[] = ["none", "misplaced", "manhattan"];

/** Tiles (not the blank) that are not where the goal has them. */
export function misplaced(s: Board): number {
  let n = 0;
  for (let i = 0; i < 9; i++) if (s[i] !== "0" && s[i] !== GOAL8[i]) n++;
  return n;
}

/** Sum over tiles of the row and column distance to the tile's goal cell. */
export function manhattan(s: Board): number {
  let d = 0;
  for (let i = 0; i < 9; i++) {
    const v = Number(s[i]);
    if (!v) continue;
    const g = v - 1;
    d += Math.abs(Math.floor(i / 3) - Math.floor(g / 3)) + Math.abs((i % 3) - (g % 3));
  }
  return d;
}

export const h8 = (kind: Puzzle8Heuristic, s: Board) => (kind === "misplaced" ? misplaced(s) : kind === "manhattan" ? manhattan(s) : 0);

/** The boards one slide of a tile into the blank away. */
export function neighbours8(s: Board): Board[] {
  const b = s.indexOf("0");
  const r = Math.floor(b / 3),
    c = b % 3;
  const out: Board[] = [];
  for (const [dr, dc] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ]) {
    const nr = r + dr,
      nc = c + dc;
    if (nr < 0 || nr > 2 || nc < 0 || nc > 2) continue;
    const j = nr * 3 + nc;
    const a = s.split("");
    [a[b], a[j]] = [a[j], a[b]];
    out.push(a.join(""));
  }
  return out;
}

export interface Puzzle8Result {
  cost: number;
  /** nodes taken off the frontier and expanded (stale duplicates skipped) */
  expanded: number;
  /** nodes put on the frontier, the start included */
  generated: number;
}

/** A* graph search from s to the goal (uniform-cost search when the heuristic is "none"); ties on f go to the larger g. */
export function astar8(s: Board, kind: Puzzle8Heuristic): Puzzle8Result {
  const g = new Map<Board, number>([[s, 0]]);
  const closed = new Set<Board>();
  const heap = new MinHeap<{ s: Board; g: number; f: number }>((a, b) => a.f - b.f || b.g - a.g);
  heap.push({ s, g: 0, f: h8(kind, s) });
  let expanded = 0,
    generated = 1;
  for (let node = heap.pop(); node; node = heap.pop()) {
    if (closed.has(node.s)) continue;
    if (node.s === GOAL8) return { cost: node.g, expanded, generated };
    closed.add(node.s);
    expanded++;
    for (const n of neighbours8(node.s)) {
      const ng = node.g + 1;
      if (closed.has(n) || ng >= (g.get(n) ?? Infinity)) continue;
      g.set(n, ng);
      heap.push({ s: n, g: ng, f: ng + h8(kind, n) });
      generated++;
    }
  }
  return { cost: Infinity, expanded, generated };
}

/** A board reached from the goal by a random walk of `steps` slides that never undoes the previous one (so always solvable). */
export function scramble8(steps: number, seed: number): Board {
  const rng = mulberry32(seed);
  let s = GOAL8,
    prev = "";
  for (let i = 0; i < steps; i++) {
    const ns = neighbours8(s).filter((n) => n !== prev);
    prev = s;
    s = ns[Math.floor(rng() * ns.length)];
  }
  return s;
}

/**
 * Effective branching factor b*: the branching factor a uniform tree of depth d would need to hold N + 1 nodes,
 * N + 1 = 1 + b* + b*² + … + b*^d, solved by bisection.
 */
export function effectiveBranching(N: number, d: number): number {
  const total = (b: number) => {
    let s = 0,
      p = 1;
    for (let i = 0; i <= d; i++) {
      s += p;
      p *= b;
    }
    return s;
  };
  let lo = 1,
    hi = Math.max(2, N + 1);
  for (let k = 0; k < 100; k++) {
    const mid = (lo + hi) / 2;
    if (total(mid) < N + 1) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export const PUZZLE8_DEPTHS = [4, 8, 12, 16, 20] as const;
export const PUZZLE8_PER_DEPTH = 10;

/** The first PUZZLE8_PER_DEPTH scrambles (walks of 4 to 60 slides, seeds from 1) whose optimal solution has each depth. */
export function puzzleSet(depths: readonly number[] = PUZZLE8_DEPTHS, per = PUZZLE8_PER_DEPTH): Record<number, Board[]> {
  const out: Record<number, Board[]> = Object.fromEntries(depths.map((d) => [d, []]));
  const seen = new Set<Board>();
  for (let seed = 1; depths.some((d) => out[d].length < per) && seed < 100000; seed++) {
    const s = scramble8(4 + (seed % 57), seed);
    if (seen.has(s)) continue;
    seen.add(s);
    const d = astar8(s, "manhattan").cost;
    if (out[d] && out[d].length < per) out[d].push(s);
  }
  return out;
}

export interface Puzzle8Row {
  depth: number;
  /** mean nodes generated per heuristic */
  generated: Record<Puzzle8Heuristic, number>;
  /** effective branching factor from the mean generated nodes */
  bstar: Record<Puzzle8Heuristic, number>;
}

/** Mean generated nodes and b* for each heuristic at each optimal depth. */
export function puzzleTable(set: Record<number, Board[]> = puzzleSet()): Puzzle8Row[] {
  return Object.entries(set).map(([d, boards]) => {
    const depth = Number(d);
    const generated = Object.fromEntries(PUZZLE8_HEURISTICS.map((k) => [k, boards.reduce((s, b) => s + astar8(b, k).generated, 0) / boards.length])) as Record<Puzzle8Heuristic, number>;
    const bstar = Object.fromEntries(PUZZLE8_HEURISTICS.map((k) => [k, effectiveBranching(generated[k], depth)])) as Record<Puzzle8Heuristic, number>;
    return { depth, generated, bstar };
  });
}
