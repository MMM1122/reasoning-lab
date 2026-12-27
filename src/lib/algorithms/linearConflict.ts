/**
 * The linear-conflict heuristic for the 8-puzzle (Hansson, Mayer and Yung).
 * Two tiles are in linear conflict when both sit in their goal row (or column) but in the opposite order: one of them
 * has to leave the line and come back, two moves that Manhattan distance does not count. For each row and column,
 * the tiles that must leave are those outside a longest subsequence already in goal order, so
 *     LC(s) = Manhattan(s) + 2 · Σ_lines (tiles in their goal line − longest correctly ordered subsequence).
 * Counting 2 for every conflicting pair instead overestimates when three tiles are reversed (3 pairs, but only 2 tiles
 * need to move), so that "pairwise" variant is not admissible.
 */
import { MinHeap } from "./heap";
import { GOAL8, manhattan, misplaced, neighbours8, type Board } from "./puzzle8";

export interface LineConflict {
  kind: "row" | "col";
  index: number;
  /** tiles on this line whose goal is on this line, in board order */
  tiles: number[];
  /** tiles that must leave the line (outside one longest ordered subsequence) */
  removed: number[];
  /** pairs in the wrong order */
  pairs: [number, number][];
}

const goalRow = (v: number) => Math.floor((v - 1) / 3);
const goalCol = (v: number) => (v - 1) % 3;

/** Longest strictly increasing subsequence of keys; returns the indices kept (the first one found). */
function longestIncreasing(keys: number[]): number[] {
  const n = keys.length;
  let best: number[] = [];
  for (let mask = 0; mask < 1 << n; mask++) {
    const idx: number[] = [];
    for (let i = 0; i < n; i++) if (mask & (1 << i)) idx.push(i);
    if (idx.length <= best.length) continue;
    if (idx.every((v, k) => k === 0 || keys[idx[k - 1]] < keys[v])) best = idx;
  }
  return best;
}

export function lineConflicts(s: Board): LineConflict[] {
  const out: LineConflict[] = [];
  for (const kind of ["row", "col"] as const)
    for (let index = 0; index < 3; index++) {
      const cells = [0, 1, 2].map((k) => (kind === "row" ? index * 3 + k : k * 3 + index));
      const tiles = cells.map((i) => Number(s[i])).filter((v) => v && (kind === "row" ? goalRow(v) : goalCol(v)) === index);
      const keys = tiles.map((v) => (kind === "row" ? goalCol(v) : goalRow(v)));
      const kept = new Set(longestIncreasing(keys));
      const removed = tiles.filter((_, i) => !kept.has(i));
      const pairs: [number, number][] = [];
      for (let i = 0; i < tiles.length; i++) for (let j = i + 1; j < tiles.length; j++) if (keys[i] > keys[j]) pairs.push([tiles[i], tiles[j]]);
      out.push({ kind, index, tiles, removed, pairs });
    }
  return out;
}

export function linearConflict(s: Board): number {
  return manhattan(s) + 2 * lineConflicts(s).reduce((t, l) => t + l.removed.length, 0);
}

/** The inadmissible variant: 2 per conflicting pair. */
export function pairwiseConflict(s: Board): number {
  return manhattan(s) + 2 * lineConflicts(s).reduce((t, l) => t + l.pairs.length, 0);
}

export type LcHeuristic = "misplaced" | "manhattan" | "linear" | "pairwise";
export const LC_HEURISTICS: LcHeuristic[] = ["misplaced", "manhattan", "linear", "pairwise"];
export const lcH = (k: LcHeuristic, s: Board) => (k === "misplaced" ? misplaced(s) : k === "manhattan" ? manhattan(s) : k === "linear" ? linearConflict(s) : pairwiseConflict(s));

/** Every solvable board's true distance to the goal, by breadth-first search backwards from the goal (181,440 boards). */
let exactCache: Map<Board, number> | null = null;
export function exactDistances(): Map<Board, number> {
  if (exactCache) return exactCache;
  const d = new Map<Board, number>([[GOAL8, 0]]);
  let frontier = [GOAL8];
  for (let k = 1; frontier.length; k++) {
    const next: Board[] = [];
    for (const s of frontier)
      for (const n of neighbours8(s))
        if (!d.has(n)) {
          d.set(n, k);
          next.push(n);
        }
    frontier = next;
  }
  exactCache = d;
  return d;
}

export interface LcStats {
  /** boards where h > true distance */
  overestimates: number;
  /** edges (both directions) where h drops by more than 1 */
  inconsistent: number;
  /** mean h / h* over boards other than the goal */
  meanRatio: number;
  /** boards where h equals the true distance */
  exact: number;
}

export function heuristicStats(k: LcHeuristic): LcStats {
  const d = exactDistances();
  let overestimates = 0,
    inconsistent = 0,
    ratio = 0,
    exact = 0;
  for (const [s, hs] of d) {
    const h = lcH(k, s);
    if (h > hs) overestimates++;
    if (h === hs) exact++;
    if (hs > 0) ratio += h / hs;
    for (const n of neighbours8(s)) if (h - lcH(k, n) > 1) inconsistent++;
  }
  return { overestimates, inconsistent, meanRatio: ratio / (d.size - 1), exact };
}

export interface LcResult {
  cost: number;
  expanded: number;
  generated: number;
}

/** A* graph search with a given heuristic (same tie-breaking as astar8: larger g first). */
export function astarLc(s: Board, k: LcHeuristic): LcResult {
  const g = new Map<Board, number>([[s, 0]]);
  const closed = new Set<Board>();
  const heap = new MinHeap<{ s: Board; g: number; f: number }>((a, b) => a.f - b.f || b.g - a.g);
  heap.push({ s, g: 0, f: lcH(k, s) });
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
      heap.push({ s: n, g: ng, f: ng + lcH(k, n) });
      generated++;
    }
  }
  return { cost: Infinity, expanded, generated };
}

export const LC_DEPTHS = [8, 12, 16, 20, 24] as const;

export interface LcRow {
  depth: number;
  boards: number;
  /** mean nodes expanded per heuristic */
  expanded: Record<LcHeuristic, number>;
  /** boards where the pairwise variant returned a longer path */
  pairwiseLonger: number;
}

/** Mean expansions per heuristic on boards of each optimal depth (puzzleSet's boards). */
export function lcTable(set: Record<number, Board[]>): LcRow[] {
  return Object.entries(set).map(([d, boards]) => {
    const depth = Number(d);
    let pairwiseLonger = 0;
    const expanded = Object.fromEntries(
      LC_HEURISTICS.map((k) => [
        k,
        boards.reduce((t, b) => {
          const r = astarLc(b, k);
          if (k === "pairwise" && r.cost > depth) pairwiseLonger++;
          return t + r.expanded;
        }, 0) / boards.length,
      ]),
    ) as Record<LcHeuristic, number>;
    return { depth, boards: boards.length, expanded, pairwiseLonger };
  });
}
