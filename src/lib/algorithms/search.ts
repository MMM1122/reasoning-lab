/**
 * Uninformed and informed search over explicit weighted graphs.
 * Pure functions: produce immutable simulation frames, no UI concerns.
 */
import type { SimulationFrame } from "@/lib/simulation/types";

export type SearchAlgorithm = "bfs" | "dfs" | "ucs" | "greedy" | "astar" | "iddfs" | "idastar" | "bibfs";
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
  /** bidirectional search: an entry of the backward search, whose path runs from the goal back to this node */
  back?: boolean;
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
  /** iterative deepening only: the current depth limit (edges from the start) */
  depthLimit?: number;
  /** IDA* only: the current bound on f = g + h */
  fBound?: number;
  /** bidirectional search only: the node where the two searches joined */
  meet?: string;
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

/** Iterative deepening: depth-limited DFS restarted with limits 0, 1, 2, … (goal test on pop, like the generic loop). */
export const IDDFS_PSEUDOCODE = [
  "for limit ← 0, 1, 2, …:",
  "    frontier ← { ⟨start⟩ };  cut ← false",
  "    while frontier is not empty:",
  "        path ← frontier.pop()          // newest first (LIFO)",
  "        n ← last node of path",
  "        if n is a goal: return path",
  "        if depth(path) = limit: cut ← cut or n has successors; continue",
  "        for each neighbor m of n (graph search: not already on path):",
  "            frontier.push(⟨path, m⟩)",
  "    if not cut: return failure        // nothing lies deeper",
];

/** Bidirectional breadth-first search: one layer at a time from whichever side has the smaller frontier. */
export const BIBFS_PSEUDOCODE = [
  "frontierF ← { start };  frontierB ← { goal };  each side remembers what it reached",
  "while both frontiers are non-empty:",
  "    side ← the side with the smaller frontier",
  "    for each node n in that side's current layer:",
  "        for each neighbour m of n (predecessors on the backward side):",
  "            if m is new to this side: remember it and push it",
  "            if the other side reached m: keep the shortest join",
  "    if a join was found: return the shortest joined path",
  "return failure",
];

/** IDA*: depth-first search bounded by f = g + h, restarted with the smallest f that went over the bound. */
export const IDASTAR_PSEUDOCODE = [
  "bound ← h(start)",
  "loop:  frontier ← { ⟨start⟩ };  next ← ∞",
  "    while frontier is not empty:",
  "        path ← frontier.pop()          // newest first (LIFO)",
  "        n ← last node of path;  f ← g(path) + h(n)",
  "        if f > bound: next ← min(next, f); continue",
  "        if n is a goal: return path",
  "        for each neighbor m of n (graph search: not already on path):",
  "            frontier.push(⟨path, m⟩)",
  "    if next = ∞: return failure;  bound ← next",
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
  if (alg === "bfs" || alg === "bibfs") {
    let best = 0;
    for (let i = 1; i < frontier.length; i++) if (frontier[i].order < frontier[best].order) best = i;
    return best;
  }
  if (alg === "dfs" || alg === "iddfs" || alg === "idastar") {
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
  if (alg === "bfs" || alg === "bibfs") return f.sort((a, b) => a.order - b.order);
  if (alg === "dfs" || alg === "iddfs" || alg === "idastar") return f.sort((a, b) => b.order - a.order);
  return f.sort((a, b) => priority(alg, a) - priority(alg, b) || a.order - b.order);
}

export function runSearch(cfg: SearchConfig): SimulationFrame<SearchState>[] {
  if (cfg.algorithm === "iddfs") return runIterativeDeepening(cfg);
  if (cfg.algorithm === "idastar") return runIdaStar(cfg);
  if (cfg.algorithm === "bibfs") return runBidirectional(cfg);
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

/**
 * Iterative deepening depth-first search. Each iteration is a depth-limited DFS from the start; a path at the limit is
 * not expanded, and if any such path could have gone further the limit grows by one and the search restarts. Graph mode
 * prunes only cycles along the current path (an explored set would wrongly cut off shallower paths found later), tree
 * mode prunes nothing. Expansions add up across iterations, so the repeated shallow work is counted.
 */
function runIterativeDeepening(cfg: SearchConfig): SimulationFrame<SearchState>[] {
  const { graph, start, goal, heuristic, mode } = cfg;
  const maxExp = cfg.maxExpansions ?? 400;
  const h = (n: string) => heuristic[n] ?? 0;
  const frames: SimulationFrame<SearchState>[] = [];
  let order = 0;
  const entry = (node: string, path: string[], g: number): FrontierEntry => ({ node, path, g, h: h(node), f: g + h(node), order: order++ });
  let limit = 0;
  let cut = false;
  let state: SearchState = {
    frontier: [entry(start, [start], 0)],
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
    depthLimit: 0,
  };
  const push = (activeLine: number, explanation: string) => {
    frames.push({
      step: frames.length,
      state,
      activeLine,
      explanation,
      metrics: { expanded: state.expanded, frontier: state.frontier.length, maxFrontier: state.maxFrontier, generated: state.generated, reopened: 0, depthLimit: limit },
    });
  };
  const successors = (cur: FrontierEntry) => neighbors(graph, cur.node).filter(({ to }) => mode === "tree" || !cur.path.includes(to));
  push(1, `Depth limit 0: initialize frontier with the start node ${start}.`);

  while (true) {
    if (state.frontier.length === 0) {
      if (!cut) {
        state = { ...state, current: null, status: "failed", justAdded: [] };
        push(9, `Depth limit ${limit} cut nothing off and the goal was not reached: no deeper path exists. No solution exists.`);
        break;
      }
      limit++;
      cut = false;
      state = { ...state, frontier: [entry(start, [start], 0)], explored: {}, current: null, parents: { [start]: null }, generated: state.generated + 1, justAdded: [start], depthLimit: limit };
      push(1, `Depth limit ${limit - 1} cut paths off without reaching the goal. Restart from ${start} with depth limit ${limit}.`);
      continue;
    }
    if (state.expanded >= maxExp) {
      state = { ...state, status: "limit", justAdded: [] };
      push(2, `Expansion budget of ${maxExp} reached. The search was stopped (it may never terminate).`);
      break;
    }
    const idx = popIndex("iddfs", state.frontier);
    const cur = state.frontier[idx];
    const frontier = state.frontier.filter((_, i) => i !== idx);
    const depth = cur.path.length - 1;
    state = { ...state, frontier, current: cur, justAdded: [] };
    push(3, `Pop path ending at ${cur.node}: newest entry (LIFO stack), depth ${depth} of limit ${limit}.`);

    if (cur.node === goal) {
      state = { ...state, status: "found", solution: cur.path, solutionCost: cur.g };
      push(5, `${cur.node} is the goal. Return path ${cur.path.join(" → ")} with cost ${fmt(cur.g)}.`);
      break;
    }
    if (depth >= limit) {
      if (successors(cur).length > 0) cut = true;
      push(6, `${cur.node} is at the depth limit ${limit}: do not expand it.`);
      continue;
    }
    // push in reverse so the first-listed neighbour is expanded first, as in DFS
    const added = successors(cur)
      .slice()
      .reverse()
      .map(({ to, cost }) => entry(to, [...cur.path, to], cur.g + cost));
    const parents = { ...state.parents };
    for (const a of added) parents[a.node] = cur.node;
    const newFrontier = [...frontier, ...added];
    state = {
      ...state,
      explored: { ...state.explored, [cur.node]: cur.g },
      parents,
      frontier: newFrontier,
      expanded: state.expanded + 1,
      generated: state.generated + added.length,
      maxFrontier: Math.max(state.maxFrontier, newFrontier.length),
      justAdded: added.map((a) => a.node),
    };
    push(8, added.length ? `Expand ${cur.node}: add ${added.map((a) => `${a.node}(g=${fmt(a.g)})`).join(", ")}.` : `Expand ${cur.node}: no new paths to add.`);
  }
  return frames;
}

/**
 * IDA*: depth-first search that does not expand a path whose f = g + h is over the bound. The bound starts at h(start)
 * and, after each pass, becomes the smallest f that went over it, so with an admissible h the first goal popped within
 * the bound is a cheapest one. Like iterative deepening, graph mode prunes only cycles on the current path, and
 * expansions add up across passes.
 */
function runIdaStar(cfg: SearchConfig): SimulationFrame<SearchState>[] {
  const { graph, start, goal, heuristic, mode } = cfg;
  const maxExp = cfg.maxExpansions ?? 400;
  const h = (n: string) => heuristic[n] ?? 0;
  const frames: SimulationFrame<SearchState>[] = [];
  let order = 0;
  const entry = (node: string, path: string[], g: number): FrontierEntry => ({ node, path, g, h: h(node), f: g + h(node), order: order++ });
  let bound = h(start);
  let next = Infinity;
  let state: SearchState = {
    frontier: [entry(start, [start], 0)],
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
    fBound: bound,
  };
  const push = (activeLine: number, explanation: string) => {
    frames.push({
      step: frames.length,
      state,
      activeLine,
      explanation,
      metrics: { expanded: state.expanded, frontier: state.frontier.length, maxFrontier: state.maxFrontier, generated: state.generated, reopened: 0, fBound: bound },
    });
  };
  push(1, `f bound ${fmt(bound)} = h(${start}): initialize frontier with the start node ${start}.`);

  while (true) {
    if (state.frontier.length === 0) {
      if (next === Infinity) {
        state = { ...state, current: null, status: "failed", justAdded: [] };
        push(9, `No path went over the f bound ${fmt(bound)} and the goal was not reached. No solution exists.`);
        break;
      }
      const old = bound;
      bound = next;
      next = Infinity;
      state = { ...state, frontier: [entry(start, [start], 0)], explored: {}, current: null, parents: { [start]: null }, generated: state.generated + 1, justAdded: [start], fBound: bound };
      push(9, `The smallest f over the bound ${fmt(old)} was ${fmt(bound)}. Restart from ${start} with f bound ${fmt(bound)}.`);
      continue;
    }
    if (state.expanded >= maxExp) {
      state = { ...state, status: "limit", justAdded: [] };
      push(2, `Expansion budget of ${maxExp} reached. The search was stopped (it may never terminate).`);
      break;
    }
    const idx = popIndex("idastar", state.frontier);
    const cur = state.frontier[idx];
    const frontier = state.frontier.filter((_, i) => i !== idx);
    state = { ...state, frontier, current: cur, justAdded: [] };
    push(4, `Pop path ending at ${cur.node}: newest entry (LIFO stack), f = g + h = ${fmt(cur.g)} + ${fmt(cur.h)} = ${fmt(cur.f)}, bound ${fmt(bound)}.`);

    if (cur.f > bound + 1e-12) {
      next = Math.min(next, cur.f);
      push(5, `${cur.node} has f = ${fmt(cur.f)} > bound ${fmt(bound)}: do not expand it (smallest f over the bound so far: ${fmt(next)}).`);
      continue;
    }
    if (cur.node === goal) {
      state = { ...state, status: "found", solution: cur.path, solutionCost: cur.g };
      push(6, `${cur.node} is the goal. Return path ${cur.path.join(" → ")} with cost ${fmt(cur.g)}.`);
      break;
    }
    const added = neighbors(graph, cur.node)
      .filter(({ to }) => mode === "tree" || !cur.path.includes(to))
      .reverse()
      .map(({ to, cost }) => entry(to, [...cur.path, to], cur.g + cost));
    const parents = { ...state.parents };
    for (const a of added) parents[a.node] = cur.node;
    const newFrontier = [...frontier, ...added];
    state = {
      ...state,
      explored: { ...state.explored, [cur.node]: cur.g },
      parents,
      frontier: newFrontier,
      expanded: state.expanded + 1,
      generated: state.generated + added.length,
      maxFrontier: Math.max(state.maxFrontier, newFrontier.length),
      justAdded: added.map((a) => a.node),
    };
    push(8, added.length ? `Expand ${cur.node}: add ${added.map((a) => `${a.node}(g=${fmt(a.g)}, h=${fmt(a.h)})`).join(", ")}.` : `Expand ${cur.node}: no new paths to add.`);
  }
  return frames;
}

/** Nodes with an edge into id (the backward search's neighbours); on an undirected graph these are its neighbours. */
export function predecessors(graph: SearchGraph, id: string): { to: string; cost: number }[] {
  const out: { to: string; cost: number }[] = [];
  for (const e of graph.edges) {
    if (e.to === id) out.push({ to: e.from, cost: e.cost });
    else if (!graph.directed && e.from === id) out.push({ to: e.to, cost: e.cost });
  }
  return out;
}

/** The cost of walking a path, taking the cheapest edge between each pair of consecutive nodes. */
export function pathCost(graph: SearchGraph, path: string[]): number {
  let c = 0;
  for (let i = 1; i < path.length; i++) c += Math.min(...neighbors(graph, path[i - 1]).filter((x) => x.to === path[i]).map((x) => x.cost));
  return c;
}

/**
 * Bidirectional breadth-first search. A forward search from the start and a backward search from the goal (along
 * edges in reverse) each grow one whole layer at a time, the side with the smaller frontier first. A layer that reaches
 * a node the other side has reached ends the search, and the shortest of the joins found in that layer is returned, so
 * the path has the fewest edges. Both sides remember what they reached, in tree mode too.
 */
function runBidirectional(cfg: SearchConfig): SimulationFrame<SearchState>[] {
  const { graph, start, goal } = cfg;
  const maxExp = cfg.maxExpansions ?? 400;
  const frames: SimulationFrame<SearchState>[] = [];
  let order = 0;
  const side = { F: { dist: { [start]: 0 } as Record<string, number>, parent: { [start]: null } as Record<string, string | null> }, B: { dist: { [goal]: 0 } as Record<string, number>, parent: { [goal]: null } as Record<string, string | null> } };
  const entry = (node: string, path: string[], back: boolean): FrontierEntry => ({ node, path, g: path.length - 1, h: 0, f: path.length - 1, order: order++, ...(back ? { back: true } : {}) });
  let state: SearchState = {
    frontier: start === goal ? [entry(start, [start], false)] : [entry(start, [start], false), entry(goal, [goal], true)],
    explored: {},
    current: null,
    parents: { [start]: null },
    expanded: 0,
    maxFrontier: start === goal ? 1 : 2,
    reopened: 0,
    generated: start === goal ? 1 : 2,
    status: "running",
    solution: null,
    solutionCost: null,
    justAdded: start === goal ? [start] : [start, goal],
  };
  const push = (activeLine: number, explanation: string) => {
    frames.push({ step: frames.length, state, activeLine, explanation, metrics: { expanded: state.expanded, frontier: state.frontier.length, maxFrontier: state.maxFrontier, generated: state.generated, reopened: 0 } });
  };
  if (start === goal) {
    state = { ...state, status: "found", solution: [start], solutionCost: 0, meet: start };
    push(7, `${start} is the goal. Return path ${start} with cost 0.`);
    return frames;
  }
  push(0, `Initialize the forward frontier with ${start} and the backward frontier with ${goal}.`);
  const name = (back: boolean) => (back ? "backward" : "forward");
  const pathTo = (s: "F" | "B", n: string) => {
    const out: string[] = [];
    for (let x: string | null = n; x !== null; x = side[s].parent[x]) out.push(x);
    return out; // from n back to the side's root
  };

  while (true) {
    const fF = state.frontier.filter((e) => !e.back);
    const fB = state.frontier.filter((e) => e.back);
    if (fF.length === 0 || fB.length === 0) {
      state = { ...state, current: null, status: "failed", justAdded: [] };
      push(8, `The ${name(fF.length > 0)} frontier is empty: the two searches cannot meet. No solution exists.`);
      break;
    }
    const back = fB.length < fF.length;
    const s: "F" | "B" = back ? "B" : "F";
    const other: "F" | "B" = back ? "F" : "B";
    const layer = (back ? fB : fF).slice().sort((a, b) => a.order - b.order);
    const depth = layer[0].path.length - 1;
    push(2, `Expand the ${name(back)} layer at depth ${depth} (${layer.length} node${layer.length === 1 ? "" : "s"}): it is the smaller frontier.`);
    let best: { len: number; n: string; m: string } | null = null;
    let stopped = false;
    for (const cur of layer) {
      if (state.expanded >= maxExp) {
        state = { ...state, status: "limit", justAdded: [] };
        push(1, `Expansion budget of ${maxExp} reached. The search was stopped (it may never terminate).`);
        stopped = true;
        break;
      }
      const added: FrontierEntry[] = [];
      const joins: string[] = [];
      for (const { to } of back ? predecessors(graph, cur.node) : neighbors(graph, cur.node)) {
        if (!(to in side[s].dist)) {
          side[s].dist[to] = depth + 1;
          side[s].parent[to] = cur.node;
          added.push(entry(to, [...cur.path, to], back));
        }
        if (to in side[other].dist) {
          const len = depth + 1 + side[other].dist[to];
          joins.push(to);
          if (!best || len < best.len) best = { len, n: cur.node, m: to };
        }
      }
      const frontier = [...state.frontier.filter((e) => e.order !== cur.order), ...added];
      const parents = { ...state.parents };
      if (!back) for (const a of added) parents[a.node] = cur.node;
      state = {
        ...state,
        frontier,
        current: cur,
        parents,
        explored: { ...state.explored, [cur.node]: depth },
        expanded: state.expanded + 1,
        generated: state.generated + added.length,
        maxFrontier: Math.max(state.maxFrontier, frontier.length),
        justAdded: added.map((a) => a.node),
      };
      const joinText = joins.length ? ` ${[...new Set(joins)].join(", ")} was reached from the other side: a join.` : "";
      push(joins.length ? 6 : 5, (added.length ? `Expand ${cur.node} (${name(back)}): add ${added.map((a) => a.node).join(", ")}.` : `Expand ${cur.node} (${name(back)}): no new nodes to add.`) + joinText);
    }
    if (stopped) break;
    if (best) {
      // forward part ends at the meeting node on the forward side; the backward part runs from there to the goal
      const fwdEnd = back ? best.m : best.n;
      const bwdStart = back ? best.n : best.m;
      const forward = pathTo("F", fwdEnd).reverse();
      const backward = pathTo("B", bwdStart);
      const path = fwdEnd === bwdStart ? [...forward, ...backward.slice(1)] : [...forward, ...backward];
      const meet = best.m;
      state = { ...state, current: null, status: "found", solution: path, solutionCost: pathCost(graph, path), meet, justAdded: [] };
      push(7, `The ${name(back)} layer at depth ${depth} is complete. Join at ${meet}: return path ${path.join(" → ")} with ${path.length - 1} edges and cost ${fmt(pathCost(graph, path))}.`);
      break;
    }
  }
  return frames;
}

/** A complete tree with branching factor b and depth d, edges pointing away from the root t0, children in order. */
export function uniformTree(b: number, d: number): SearchGraph {
  const n = (b ** (d + 1) - 1) / (b - 1);
  const nodes = Array.from({ length: n }, (_, i) => ({ id: `t${i}`, x: 0, y: 0 }));
  const edges = Array.from({ length: n - 1 }, (_, i) => ({ from: `t${Math.floor(i / b)}`, to: `t${i + 1}`, cost: 1 }));
  return { nodes, edges, directed: true };
}

export interface GrowthRow {
  depth: number;
  bfs: number;
  dfs: number;
  iddfs: number;
  bfsGenerated: number;
  dfsGenerated: number;
  iddfsGenerated: number;
}

/**
 * Largest frontier and nodes generated (pushed onto the frontier, the start once per pass) by BFS, DFS and iterative deepening on complete trees of branching factor b, depth
 * 1 to maxDepth, with the goal at the last leaf (the worst case for all three), measured by running each search.
 */
export function frontierGrowth(b = 2, maxDepth = 8): GrowthRow[] {
  return Array.from({ length: maxDepth }, (_, k) => {
    const depth = k + 1;
    const graph = uniformTree(b, depth);
    const goal = graph.nodes[graph.nodes.length - 1].id;
    const run = (algorithm: SearchAlgorithm) => runSearch({ graph, start: "t0", goal, algorithm, heuristic: {}, mode: "graph", maxExpansions: 100_000 }).at(-1)!.state;
    const [bfs, dfs, id] = (["bfs", "dfs", "iddfs"] as const).map(run);
    return { depth, bfs: bfs.maxFrontier, dfs: dfs.maxFrontier, iddfs: id.maxFrontier, bfsGenerated: bfs.generated, dfsGenerated: dfs.generated, iddfsGenerated: id.generated };
  });
}

/** Nodes generated by BFS on a uniform tree with branching factor b down to depth d (the start counts once). */
export const bfsGenerated = (b: number, d: number) => Array.from({ length: d + 1 }, (_, k) => b ** k).reduce((x, y) => x + y, 0);
/** The same for iterative deepening with limits 0 … d: a node at depth k is generated in each of the d − k + 1 iterations that reach it. */
export const iddfsGenerated = (b: number, d: number) => Array.from({ length: d + 1 }, (_, k) => (d - k + 1) * b ** k).reduce((x, y) => x + y, 0);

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
