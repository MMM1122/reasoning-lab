/**
 * Hierarchical pathfinding (HPA*, Botea, Müller and Schaeffer, 2004) on the grids of jps.ts.
 *
 * Preprocessing. The map is cut into CLUSTER × CLUSTER clusters. Along each border between two side-by-side clusters,
 * a maximal run of positions where the cells on both sides are free is an entrance. An entrance shorter than
 * HPA_WIDE gets one transition at its middle; a longer one gets two, at its ends. A transition is a pair of cells,
 * one on each side, joined by an inter-edge of cost 1. Inside each cluster, every two transition cells are joined by
 * an intra-edge whose cost is their true distance using only that cluster's cells (uniform-cost search, the grid's
 * moves, no corner cutting); the in-cluster paths are stored for refinement.
 *
 * A query. The start and goal are linked into the abstract graph by uniform-cost searches inside their own clusters
 * (and to each other directly if they share a cluster and are connected inside it). A* with the octile heuristic
 * searches the abstract graph; the result is refined by replacing each edge with its stored cells. Every edge's cost
 * is exact, so the returned length is the refined path's true cost; it can exceed the optimum because a path must
 * cross each border at a transition, in a straight step.
 *
 * Work is counted in cell expansions (the uniform-cost searches) and abstract-node expansions.
 */
import { MinHeap } from "./heap";
import { moves } from "./biAstar";
import { octile, randomMap, type GridMap, JPS_DENSITIES } from "./jps";
import { altQueries, astarWith } from "./alt";

const EPS = 1e-9;
export const CLUSTER = 8;
export const HPA_WIDE = 6;
export const HPA_MAPS = 30;
export const HPA_QUERIES = 20;

export const clusterOf = (map: GridMap, i: number) => Math.floor(Math.floor(i / map.w) / CLUSTER) * Math.ceil(map.w / CLUSTER) + Math.floor((i % map.w) / CLUSTER);

/** Uniform-cost search from src over cells of one cluster; distances and parents (parents for path recovery). */
function clusterSearch(map: GridMap, src: number, cl: number): { dist: Map<number, number>; parent: Map<number, number>; expanded: number } {
  const dist = new Map<number, number>([[src, 0]]);
  const parent = new Map<number, number>();
  const done = new Set<number>();
  const heap = new MinHeap<{ i: number; g: number }>((a, b) => a.g - b.g || a.i - b.i);
  heap.push({ i: src, g: 0 });
  let expanded = 0;
  while (heap.size) {
    const { i, g } = heap.pop()!;
    if (done.has(i) || g > (dist.get(i) ?? Infinity) + EPS) continue;
    done.add(i);
    expanded++;
    for (const [j, c] of moves(map, i)) {
      if (clusterOf(map, j) !== cl) continue;
      const ng = g + c;
      if (ng < (dist.get(j) ?? Infinity) - EPS) {
        dist.set(j, ng);
        parent.set(j, i);
        heap.push({ i: j, g: ng });
      }
    }
  }
  return { dist, parent, expanded };
}

function walkBack(parent: Map<number, number>, src: number, dst: number): number[] {
  const path = [dst];
  while (path[0] !== src) path.unshift(parent.get(path[0])!);
  return path;
}

export interface Entrance {
  /** the two cells of each transition, side A then side B */
  transitions: [number, number][];
  /** cells of the entrance on side A, in order */
  cells: number[];
}

export interface AbstractGraph {
  entrances: Entrance[];
  /** transition cells */
  nodes: number[];
  /** adjacency: node → [neighbour, cost, refined cells from node to neighbour] */
  edges: Map<number, [number, number, number[]][]>;
  /** cells expanded by the preprocessing searches */
  buildExpanded: number;
}

/** Entrances along every cluster border, with their transitions. */
export function findEntrances(map: GridMap): Entrance[] {
  const { w, h, blocked } = map;
  const out: Entrance[] = [];
  const addRuns = (pairs: [number, number][]) => {
    let run: [number, number][] = [];
    const flush = () => {
      if (!run.length) return;
      const tr: [number, number][] = run.length < HPA_WIDE ? [run[Math.floor((run.length - 1) / 2)]] : [run[0], run[run.length - 1]];
      out.push({ transitions: tr, cells: run.map((p) => p[0]) });
      run = [];
    };
    for (const p of pairs) {
      if (!blocked[p[0]] && !blocked[p[1]]) run.push(p);
      else flush();
    }
    flush();
  };
  // vertical borders between columns x-1 and x, one cluster row at a time
  for (let x = CLUSTER; x < w; x += CLUSTER)
    for (let y0 = 0; y0 < h; y0 += CLUSTER) {
      const pairs: [number, number][] = [];
      for (let y = y0; y < Math.min(y0 + CLUSTER, h); y++) pairs.push([y * w + x - 1, y * w + x]);
      addRuns(pairs);
    }
  // horizontal borders between rows y-1 and y
  for (let y = CLUSTER; y < h; y += CLUSTER)
    for (let x0 = 0; x0 < w; x0 += CLUSTER) {
      const pairs: [number, number][] = [];
      for (let x = x0; x < Math.min(x0 + CLUSTER, w); x++) pairs.push([(y - 1) * w + x, y * w + x]);
      addRuns(pairs);
    }
  return out;
}

export function buildAbstract(map: GridMap): AbstractGraph {
  const entrances = findEntrances(map);
  const edges = new Map<number, [number, number, number[]][]>();
  const addEdge = (a: number, b: number, c: number, cells: number[]) => {
    if (!edges.has(a)) edges.set(a, []);
    const list = edges.get(a)!;
    const k = list.findIndex(([n]) => n === b);
    if (k < 0) list.push([b, c, cells]);
    else if (c < list[k][1] - EPS) list[k] = [b, c, cells];
  };
  const nodeSet = new Set<number>();
  for (const e of entrances)
    for (const [a, b] of e.transitions) {
      nodeSet.add(a);
      nodeSet.add(b);
      addEdge(a, b, 1, [a, b]);
      addEdge(b, a, 1, [b, a]);
    }
  const nodes = [...nodeSet].sort((a, b) => a - b);
  const byCluster = new Map<number, number[]>();
  for (const n of nodes) {
    const cl = clusterOf(map, n);
    if (!byCluster.has(cl)) byCluster.set(cl, []);
    byCluster.get(cl)!.push(n);
  }
  let buildExpanded = 0;
  for (const [cl, list] of byCluster)
    for (const a of list) {
      const r = clusterSearch(map, a, cl);
      buildExpanded += r.expanded;
      for (const b of list) {
        if (b === a) continue;
        const d = r.dist.get(b);
        if (d !== undefined) addEdge(a, b, d, walkBack(r.parent, a, b));
      }
    }
  return { entrances, nodes, edges, buildExpanded };
}

export interface HpaResult {
  cost: number;
  /** refined cell path */
  path: number[];
  /** abstract path (start, transitions…, goal) */
  abstractPath: number[];
  /** abstract nodes expanded by the query's A* */
  abstractExpanded: number;
  /** cells expanded linking the start and goal into the graph */
  insertExpanded: number;
}

export function hpaQuery(map: GridMap, G: AbstractGraph, start: number, goal: number): HpaResult {
  const extra = new Map<number, [number, number, number[]][]>();
  const add = (a: number, b: number, c: number, cells: number[]) => {
    if (!extra.has(a)) extra.set(a, []);
    extra.get(a)!.push([b, c, cells]);
  };
  let insertExpanded = 0;
  const cs = clusterOf(map, start);
  const cg = clusterOf(map, goal);
  const rs = clusterSearch(map, start, cs);
  const rg = clusterSearch(map, goal, cg);
  insertExpanded += rs.expanded + rg.expanded;
  for (const n of G.nodes) {
    if (clusterOf(map, n) === cs && n !== start) {
      const d = rs.dist.get(n);
      if (d !== undefined) add(start, n, d, walkBack(rs.parent, start, n));
    }
    if (clusterOf(map, n) === cg && n !== goal) {
      const d = rg.dist.get(n);
      if (d !== undefined) add(n, goal, d, walkBack(rg.parent, goal, n).reverse());
    }
  }
  if (cs === cg && start !== goal) {
    const d = rs.dist.get(goal);
    if (d !== undefined) add(start, goal, d, walkBack(rs.parent, start, goal));
  }
  const nbrs = (n: number) => [...(G.edges.get(n) ?? []), ...(extra.get(n) ?? [])];
  const g = new Map<number, number>([[start, 0]]);
  const parent = new Map<number, [number, number[]]>();
  const closed = new Set<number>();
  const heap = new MinHeap<{ i: number; f: number; g: number }>((a, b) => a.f - b.f || b.g - a.g || a.i - b.i);
  heap.push({ i: start, f: octile(map, start, goal), g: 0 });
  let abstractExpanded = 0;
  while (heap.size) {
    const e = heap.pop()!;
    if (closed.has(e.i) || e.g > (g.get(e.i) ?? Infinity) + EPS) continue;
    closed.add(e.i);
    abstractExpanded++;
    if (e.i === goal) {
      const abstractPath = [goal];
      const path: number[] = [goal];
      let n = goal;
      while (n !== start) {
        const [p, cells] = parent.get(n)!;
        abstractPath.unshift(p);
        path.unshift(...cells.slice(0, -1));
        n = p;
      }
      return { cost: e.g, path, abstractPath, abstractExpanded, insertExpanded };
    }
    for (const [j, c, cells] of nbrs(e.i)) {
      if (closed.has(j)) continue;
      const ng = e.g + c;
      if (ng < (g.get(j) ?? Infinity) - EPS) {
        g.set(j, ng);
        parent.set(j, [e.i, cells]);
        heap.push({ i: j, f: ng + octile(map, j, goal), g: ng });
      }
    }
  }
  return { cost: start === goal ? 0 : Infinity, path: start === goal ? [start] : [], abstractPath: [], abstractExpanded, insertExpanded };
}

export interface HpaRow {
  density: number;
  queries: number;
  /** mean abstract-graph size and build work per map */
  nodes: number;
  edges: number;
  buildExpanded: number;
  /** mean cells expanded per query by A* */
  astarExpanded: number;
  /** mean work per HPA* query */
  abstractExpanded: number;
  insertExpanded: number;
  /** mean and largest ratio of HPA* length to the optimum */
  meanRatio: number;
  maxRatio: number;
  /** queries where HPA*'s path is optimal (within 1e-9) */
  optimal: number;
  /** queries where HPA* and A* disagree on reachability (must be 0) */
  missed: number;
}

export function hpaRow(di: number, maps = HPA_MAPS, queries = HPA_QUERIES): HpaRow {
  const row: HpaRow = { density: JPS_DENSITIES[di], queries: 0, nodes: 0, edges: 0, buildExpanded: 0, astarExpanded: 0, abstractExpanded: 0, insertExpanded: 0, meanRatio: 0, maxRatio: 1, optimal: 0, missed: 0 };
  for (let m = 0; m < maps; m++) {
    const map = randomMap(di, m);
    const G = buildAbstract(map);
    row.nodes += G.nodes.length;
    row.edges += [...G.edges.values()].reduce((a, l) => a + l.length, 0) / 2;
    row.buildExpanded += G.buildExpanded;
    for (const [s, t] of altQueries(map, di, m, queries)) {
      const a = astarWith(map, s, t, (x) => octile(map, x, t));
      const r = hpaQuery(map, G, s, t);
      if ((a.cost === Infinity) !== (r.cost === Infinity)) row.missed++;
      if (a.cost === Infinity) continue;
      row.queries++;
      row.astarExpanded += a.expanded;
      row.abstractExpanded += r.abstractExpanded;
      row.insertExpanded += r.insertExpanded;
      const ratio = r.cost / a.cost;
      row.meanRatio += ratio;
      row.maxRatio = Math.max(row.maxRatio, ratio);
      if (ratio <= 1 + EPS) row.optimal++;
    }
  }
  for (const k of ["nodes", "edges", "buildExpanded"] as const) row[k] /= maps;
  const q = row.queries || 1;
  for (const k of ["astarExpanded", "abstractExpanded", "insertExpanded", "meanRatio"] as const) row[k] /= q;
  return row;
}
