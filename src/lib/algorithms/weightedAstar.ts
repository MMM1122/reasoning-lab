/**
 * Weighted A*: A* with f(n) = g(n) + w·h(n), w ≥ 1. Inflating an admissible h makes the search greedier: it usually
 * expands fewer nodes, and the path it returns costs at most w times the optimum (when nodes may be reopened).
 */
import { GRID_PRESETS, parseGridLayout } from "@/data/presets/search";
import { gridHeuristic, gridToGraph, runSearch, type GridWorld } from "./search";

export const WA_WEIGHTS = [1, 1.25, 1.5, 2, 3, 5];

export interface WeightedRow {
  /** the weight, or null for greedy best-first search (f = h), the limit as w grows */
  w: number | null;
  expanded: number;
  cost: number;
  /** cost / optimal cost */
  ratio: number;
}

export function presetGrid(id: string): GridWorld {
  const p = GRID_PRESETS.find((x) => x.id === id)!;
  const g = parseGridLayout(p.layout);
  return { rows: p.layout.length, cols: p.layout[0].length, ...g };
}

export function weightedAstar(grid: GridWorld, w: number | null) {
  const graph = gridToGraph(grid);
  const h = gridHeuristic(grid, "manhattan");
  const heuristic = Object.fromEntries(Object.entries(h).map(([k, v]) => [k, w === null ? v : w * v]));
  const frames = runSearch({ graph, start: `${grid.start[0]},${grid.start[1]}`, goal: `${grid.goal[0]},${grid.goal[1]}`, algorithm: w === null ? "greedy" : "astar", heuristic, mode: "graph", allowReopen: true });
  const st = frames[frames.length - 1].state;
  return { expanded: st.expanded, cost: st.solutionCost ?? NaN };
}

/** Nodes expanded and path cost for each weight on one grid preset, with greedy best-first search last. */
export function weightedSweep(id: string, weights = WA_WEIGHTS): WeightedRow[] {
  const grid = presetGrid(id);
  const rows = [...weights, null].map((w) => ({ w, ...weightedAstar(grid, w) }));
  const opt = rows[0].cost;
  return rows.map((r) => ({ ...r, ratio: r.cost / opt }));
}
