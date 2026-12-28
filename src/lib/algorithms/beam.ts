/**
 * Beam search: breadth-first by depth, but at each depth only the k successors with the lowest f = g + h are kept (the
 * beam); the rest are pruned for good. A node already kept at an earlier depth is not kept again. Memory is bounded by k,
 * but the search is neither complete nor optimal: the only path to the goal, or the cheapest one, may be pruned.
 */
import { GRID_PRESETS } from "@/data/presets/search";
import { gridHeuristic, gridToGraph, neighbors, type GridWorld } from "./search";
import { presetGrid, weightedAstar } from "./weightedAstar";

export const BEAM_WIDTHS = [1, 2, 4, 8, 16];
export const BEAM_PRESETS = GRID_PRESETS.map((p) => p.id);

export interface BeamNode {
  id: string;
  g: number;
  h: number;
  parent: string | null;
}

export interface BeamLayer {
  depth: number;
  kept: BeamNode[];
  /** successors generated at this depth but pruned (not in the k best) */
  pruned: BeamNode[];
}

export interface BeamResult {
  found: boolean;
  path: string[];
  cost: number | null;
  /** nodes whose successors were generated */
  expanded: number;
  layers: BeamLayer[];
  /** the largest number of nodes held at once (beam plus the successors being ranked) */
  maxHeld: number;
}

/** Order candidates by f = g + h, then by h (closer to the goal first), then by id, as the beam ranks them. */
export function rankCandidates(nodes: BeamNode[]): BeamNode[] {
  return [...nodes].sort((a, b) => a.g + a.h - (b.g + b.h) || a.h - b.h || (a.id < b.id ? -1 : 1));
}

export function beamSearch(grid: GridWorld, k: number, maxDepth = 400): BeamResult {
  const graph = gridToGraph(grid);
  const h = gridHeuristic(grid, "manhattan");
  const start = `${grid.start[0]},${grid.start[1]}`,
    goal = `${grid.goal[0]},${grid.goal[1]}`;
  const all = new Map<string, BeamNode>([[start, { id: start, g: 0, h: h[start], parent: null }]]);
  let beam: BeamNode[] = [all.get(start)!];
  const used = new Set([start]);
  const layers: BeamLayer[] = [{ depth: 0, kept: beam, pruned: [] }];
  let expanded = 0,
    maxHeld = 1;
  const pathTo = (n: BeamNode) => {
    const p: string[] = [];
    for (let x: BeamNode | undefined = n; x; x = x.parent ? all.get(x.parent) : undefined) p.unshift(x.id);
    return p;
  };
  if (start === goal) return { found: true, path: [start], cost: 0, expanded, layers, maxHeld };
  for (let depth = 1; depth <= maxDepth && beam.length; depth++) {
    const cand = new Map<string, BeamNode>();
    for (const n of beam) {
      expanded++;
      for (const { to, cost } of neighbors(graph, n.id)) {
        if (used.has(to)) continue;
        const g = n.g + cost;
        const old = cand.get(to);
        if (!old || g < old.g) cand.set(to, { id: to, g, h: h[to], parent: n.id });
      }
    }
    const ranked = rankCandidates([...cand.values()]);
    maxHeld = Math.max(maxHeld, beam.length + ranked.length);
    const kept = ranked.slice(0, k);
    layers.push({ depth, kept, pruned: ranked.slice(k) });
    for (const n of kept) {
      used.add(n.id);
      all.set(n.id, n);
    }
    const hit = kept.find((n) => n.id === goal);
    if (hit) return { found: true, path: pathTo(hit), cost: hit.g, expanded, layers, maxHeld };
    beam = kept;
  }
  return { found: false, path: [], cost: null, expanded, layers, maxHeld };
}

export interface BeamRow {
  preset: string;
  astar: { cost: number | null; expanded: number };
  beams: { k: number; cost: number | null; expanded: number }[];
}

/** Beam search at each width against A* (Manhattan, reopening allowed) on every grid preset. */
export function beamTable(widths = BEAM_WIDTHS): BeamRow[] {
  return BEAM_PRESETS.map((preset) => {
    const grid = presetGrid(preset);
    const a = weightedAstar(grid, 1);
    return {
      preset,
      astar: { cost: Number.isNaN(a.cost) ? null : a.cost, expanded: a.expanded },
      beams: widths.map((k) => {
        const b = beamSearch(grid, k);
        return { k, cost: b.cost, expanded: b.expanded };
      }),
    };
  });
}
