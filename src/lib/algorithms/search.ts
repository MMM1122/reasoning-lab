/**
 * Uninformed and informed search over explicit weighted graphs.
 * Pure functions: produce immutable simulation frames, no UI concerns.
 */
import type { SimulationFrame } from "@/lib/simulation/types";

export type SearchAlgorithm = "bfs" | "dfs" | "ucs" | "greedy" | "astar";
export type SearchMode = "graph" | "tree";

export interface GraphNode {
  id: string;
  x: number;
  y: number;
}
export interface GraphEdge {
  from: string;
  to: string;
  cost: number;
}
export interface SearchGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  directed?: boolean;
}

export interface SearchConfig {
  graph: SearchGraph;
  start: string;
  goal: string;
  algorithm: SearchAlgorithm;
  /** heuristic estimate h(n) for every node; missing entries default to 0 */
  heuristic: Record<string, number>;
  mode: SearchMode;
  /** A* and UCS only: re-expand a node when a strictly cheaper path to it is found */
  allowReopen?: boolean;
  maxExpansions?: number;
}

export interface FrontierEntry {
  node: string;
  path: string[];
  g: number;
  h: number;
  f: number;
  order: number;
}

export type SearchStatus = "running" | "found" | "failed" | "limit";

export interface SearchState {
  frontier: FrontierEntry[];
  /** node -> path cost at the time it was expanded */
  explored: Record<string, number>;
  current: FrontierEntry | null;
  parents: Record<string, string | null>;
  expanded: number;
  maxFrontier: number;
  reopened: number;
  generated: number;
  status: SearchStatus;
  solution: string[] | null;
  solutionCost: number | null;
  justAdded: string[];
}

export const SEARCH_PSEUDOCODE = [
  "frontier ← { ⟨start⟩ };  explored ← ∅",
  "while frontier is not empty:",
  "    path ← frontier.pop()          // policy depends on algorithm",
  "    n ← last node of path",
  "    if n is a goal: return path",
  "    if graph search and n was already expanded (cheaper or equal): continue",
  "    explored ← explored ∪ { n }",
  "    for each neighbor m of n:",
  "        frontier.push(⟨path, m⟩)",
  "return failure",
];

export function neighbors(graph: SearchGraph, id: string): { to: string; cost: number }[] {
  const out: { to: string; cost: number }[] = [];
  for (const e of graph.edges) {
    if (e.from === id) out.push({ to: e.to, cost: e.cost });
    else if (!graph.directed && e.to === id) out.push({ to: e.from, cost: e.cost });
  }
  return out;
}

function priority(alg: SearchAlgorithm, e: FrontierEntry): number {
  switch (alg) {
    case "ucs":
      return e.g;
    case "greedy":
      return e.h;
    case "astar":
      return e.f;
    default:
      return 0;
  }
}

/** Remove the entry that the algorithm's policy selects. Ties broken by insertion order (FIFO). */
function popIndex(alg: SearchAlgorithm, frontier: FrontierEntry[]): number {
  if (alg === "bfs") {
    let best = 0;
    for (let i = 1; i < frontier.length; i++) if (frontier[i].order < frontier[best].order) best = i;
    return best;
  }
  if (alg === "dfs") {
    let best = 0;
    for (let i = 1; i < frontier.length; i++) if (frontier[i].order > frontier[best].order) best = i;
    return best;
  }
  let best = 0;
  for (let i = 1; i < frontier.length; i++) {
    const pi = priority(alg, frontier[i]);
    const pb = priority(alg, frontier[best]);
    if (pi < pb - 1e-12 || (Math.abs(pi - pb) <= 1e-12 && frontier[i].order < frontier[best].order)) best = i;
  }
  return best;
}

/** Sort frontier for display: first element is the one that will be popped next. */
export function displayFrontier(alg: SearchAlgorithm, frontier: FrontierEntry[]): FrontierEntry[] {
  const f = frontier.slice();
  if (alg === "bfs") return f.sort((a, b) => a.order - b.order);
  if (alg === "dfs") return f.sort((a, b) => b.order - a.order);
  return f.sort((a, b) => priority(alg, a) - priority(alg, b) || a.order - b.order);
}

export function runSearch(cfg: SearchConfig): SimulationFrame<SearchState>[] {
  const { graph, start, goal, algorithm, heuristic, mode } = cfg;
  const maxExp = cfg.maxExpansions ?? 400;
  const reopen = cfg.allowReopen ?? (algorithm === "astar" || algorithm === "ucs");
  const h = (n: string) => heuristic[n] ?? 0;
  const frames: SimulationFrame<SearchState>[] = [];
  let order = 0;

  let state: SearchState = {
    frontier: [{ node: start, path: [start], g: 0, h: h(start), f: h(start), order: order++ }],
    explored: {},
    current: null,
    parents: { [start]: null },
    expanded: 0,
    maxFrontier: 1,
    reopened: 0,
    generated: 1,
    status: "running",
    solution: null,
    solutionCost: null,
    justAdded: [start],
  };

  const push = (activeLine: number, explanation: string) => {
    frames.push({
      step: frames.length,
      state,
      activeLine,
      explanation,
      metrics: {
        expanded: state.expanded,
        frontier: state.frontier.length,
        maxFrontier: state.maxFrontier,
        generated: state.generated,
        reopened: state.reopened,
      },
    });
  };
  push(0, `Initialize frontier with the start node ${start}.`);

  while (true) {
    if (state.frontier.length === 0) {
      state = { ...state, current: null, status: "failed", justAdded: [] };
      push(9, "Frontier is empty: every reachable path has been considered. No solution exists.");
      break;
    }
    if (state.expanded >= maxExp) {
      state = { ...state, status: "limit", justAdded: [] };
      push(1, `Expansion budget of ${maxExp} reached. The search was stopped (it may never terminate).`);
      break;
    }
    const idx = popIndex(algorithm, state.frontier);
    const cur = state.frontier[idx];
    const frontier = state.frontier.filter((_, i) => i !== idx);
    state = { ...state, frontier, current: cur, justAdded: [] };
    const pr =
      algorithm === "bfs"
        ? "oldest entry (FIFO queue)"
        : algorithm === "dfs"
          ? "newest entry (LIFO stack)"
          : algorithm === "ucs"
            ? `lowest g = ${fmt(cur.g)}`
            : algorithm === "greedy"
              ? `lowest h = ${fmt(cur.h)}`
              : `lowest f = g + h = ${fmt(cur.g)} + ${fmt(cur.h)} = ${fmt(cur.f)}`;
    push(2, `Pop path ending at ${cur.node}: ${pr}.`);

    if (cur.node === goal) {
      state = { ...state, status: "found", solution: cur.path, solutionCost: cur.g };
      push(4, `${cur.node} is the goal. Return path ${cur.path.join(" → ")} with cost ${fmt(cur.g)}.`);
      break;
    }

    if (mode === "graph" && cur.node in state.explored) {
      const prev = state.explored[cur.node];
      if (!(reopen && cur.g < prev - 1e-12)) {
        push(5, `${cur.node} was already expanded with cost ${fmt(prev)} ≤ ${fmt(cur.g)}. Prune this path.`);
        continue;
      }
      state = { ...state, reopened: state.reopened + 1 };
      push(5, `${cur.node} was expanded before with cost ${fmt(prev)}, but this path costs only ${fmt(cur.g)}. Reopen it.`);
    }

    const explored = { ...state.explored, [cur.node]: cur.g };
    const added: FrontierEntry[] = [];
    let nbrs = neighbors(graph, cur.node);
    // DFS: push in reverse so the first-listed neighbour is expanded first.
    if (algorithm === "dfs") nbrs = nbrs.slice().reverse();
    const parents = { ...state.parents };
    for (const { to, cost } of nbrs) {
      if (mode === "graph") {
        if (to in explored) {
          const prevG = explored[to];
          if (!(reopen && cur.g + cost < prevG - 1e-12)) continue;
        }
      }
      // tree search: no pruning at all — cycles are re-added, which is exactly what the demo shows
      const g = cur.g + cost;
      const e: FrontierEntry = { node: to, path: [...cur.path, to], g, h: h(to), f: g + h(to), order: order++ };
      added.push(e);
      if (!(to in parents) || mode === "tree") parents[to] = cur.node;
      else if (algorithm === "ucs" || algorithm === "astar") {
        // keep the parent on the cheapest known path
        const existing = [...state.frontier, ...added].filter((x) => x.node === to);
        if (existing.every((x) => x.g >= g)) parents[to] = cur.node;
      }
    }
    const newFrontier = [...frontier, ...added];
    state = {
      ...state,
      explored,
      parents,
      frontier: newFrontier,
      expanded: state.expanded + 1,
      generated: state.generated + added.length,
      maxFrontier: Math.max(state.maxFrontier, newFrontier.length),
      justAdded: added.map((a) => a.node),
    };
    push(
      8,
      added.length
        ? `Expand ${cur.node}: add ${added.map((a) => `${a.node}(g=${fmt(a.g)}${algorithm === "astar" || algorithm === "greedy" ? `, h=${fmt(a.h)}` : ""})`).join(", ")}.`
        : `Expand ${cur.node}: no new paths to add.`,
    );
  }
  return frames;
}

export function fmt(x: number): string {
  return Number.isInteger(x) ? String(x) : x.toFixed(2);
}

/** True optimal cost-to-goal h*(n) for every node (Dijkstra from the goal over reversed edges). */
export function trueCostToGoal(graph: SearchGraph, goal: string): Record<string, number> {
  const dist: Record<string, number> = {};
  for (const n of graph.nodes) dist[n.id] = Infinity;
  dist[goal] = 0;
  const done = new Set<string>();
  // reverse adjacency
  const rev: Record<string, { to: string; cost: number }[]> = {};
  for (const n of graph.nodes) rev[n.id] = [];
  for (const e of graph.edges) {
    rev[e.to]?.push({ to: e.from, cost: e.cost });
    if (!graph.directed) rev[e.from]?.push({ to: e.to, cost: e.cost });
  }
  while (true) {
    let u: string | null = null;
    for (const n of graph.nodes) if (!done.has(n.id) && dist[n.id] < Infinity && (u === null || dist[n.id] < dist[u])) u = n.id;
    if (u === null) break;
    done.add(u);
    for (const { to, cost } of rev[u]) if (dist[u] + cost < dist[to]) dist[to] = dist[u] + cost;
  }
  return dist;
}

export interface HeuristicReport {
  admissible: boolean;
  consistent: boolean;
  overestimates: { node: string; h: number; hStar: number }[];
  inconsistentEdges: { from: string; to: string; hFrom: number; cost: number; hTo: number }[];
}

export function analyzeHeuristic(graph: SearchGraph, goal: string, heuristic: Record<string, number>): HeuristicReport {
  const hStar = trueCostToGoal(graph, goal);
  const h = (n: string) => heuristic[n] ?? 0;
  const overestimates = graph.nodes
    .filter((n) => hStar[n.id] < Infinity && h(n.id) > hStar[n.id] + 1e-9)
    .map((n) => ({ node: n.id, h: h(n.id), hStar: hStar[n.id] }));
  const inconsistentEdges: HeuristicReport["inconsistentEdges"] = [];
  for (const e of graph.edges) {
    const pairs: [string, string][] = graph.directed ? [[e.from, e.to]] : [[e.from, e.to], [e.to, e.from]];
    for (const [a, b] of pairs) {
      if (h(a) > e.cost + h(b) + 1e-9) inconsistentEdges.push({ from: a, to: b, hFrom: h(a), cost: e.cost, hTo: h(b) });
    }
  }
  return { admissible: overestimates.length === 0, consistent: inconsistentEdges.length === 0 && h(goal) === 0, overestimates, inconsistentEdges };
}

/* ---------------- Grid environments ---------------- */

export type Cell = "empty" | "wall" | "mud";
export interface GridWorld {
  rows: number;
  cols: number;
  cells: Cell[][];
  start: [number, number];
  goal: [number, number];
}

export const cellId = (r: number, c: number) => `${r},${c}`;
export const parseCell = (id: string): [number, number] => id.split(",").map(Number) as [number, number];

/** 4-connected grid → explicit graph. Entering a mud cell costs 5, otherwise 1. */
export function gridToGraph(grid: GridWorld): SearchGraph {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const cost = (r: number, c: number) => (grid.cells[r][c] === "mud" ? 5 : 1);
  for (let r = 0; r < grid.rows; r++)
    for (let c = 0; c < grid.cols; c++) {
      if (grid.cells[r][c] === "wall") continue;
      nodes.push({ id: cellId(r, c), x: c, y: r });
      const dirs: [number, number][] = [
        [-1, 0],
        [0, 1],
        [1, 0],
        [0, -1],
      ];
      for (const [dr, dc] of dirs) {
        const nr = r + dr,
          nc = c + dc;
        if (nr < 0 || nc < 0 || nr >= grid.rows || nc >= grid.cols || grid.cells[nr][nc] === "wall") continue;
        edges.push({ from: cellId(r, c), to: cellId(nr, nc), cost: cost(nr, nc) });
      }
    }
  return { nodes, edges, directed: true };
}

export type GridHeuristic = "manhattan" | "euclidean" | "zero" | "inflated" | "misleading";

export function gridHeuristic(grid: GridWorld, kind: GridHeuristic, weight = 3): Record<string, number> {
  const [gr, gc] = grid.goal;
  const h: Record<string, number> = {};
  for (let r = 0; r < grid.rows; r++)
    for (let c = 0; c < grid.cols; c++) {
      const md = Math.abs(r - gr) + Math.abs(c - gc);
      let v = 0;
      if (kind === "manhattan") v = md;
      else if (kind === "euclidean") v = Math.hypot(r - gr, c - gc);
      else if (kind === "inflated") v = weight * md;
      // misleading: rewards being in the top row regardless of the goal
      else if (kind === "misleading") v = r * 2 + Math.abs(c - gc) * 0.5;
      h[cellId(r, c)] = Math.round(v * 100) / 100;
    }
  return h;
}

export function emptyGrid(rows: number, cols: number): GridWorld {
  return {
    rows,
    cols,
    cells: Array.from({ length: rows }, () => Array.from({ length: cols }, () => "empty" as Cell)),
    start: [Math.floor(rows / 2), 1],
    goal: [Math.floor(rows / 2), cols - 2],
  };
}

/** Euclidean distance between node coordinates divided by `scale`: admissible when every edge cost ≥ its length / scale. */
export function euclidHeuristic(graph: SearchGraph, goal: string, scale = 1): Record<string, number> {
  const g = graph.nodes.find((n) => n.id === goal);
  const h: Record<string, number> = {};
  for (const n of graph.nodes) h[n.id] = g ? Math.round((Math.hypot(n.x - g.x, n.y - g.y) / scale) * 10) / 10 : 0;
  return h;
}
