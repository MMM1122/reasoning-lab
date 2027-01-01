/**
 * Any-angle paths on the grids of jps.ts. A path is a sequence of cell centres joined by straight segments, and a
 * segment is allowed when it has line of sight: every cell whose closed square the segment touches is free. A segment
 * through a grid corner therefore needs all four cells around that corner free, which for a single diagonal step is
 * exactly the grid's no-corner-cutting rule. Lengths are Euclidean.
 *
 * Three ways to get such a path, against the best one:
 *  - A* on the 8-connected grid (octile costs), whose path only turns by multiples of 45°;
 *  - the same path after greedy post-smoothing ("string pulling"): from each kept point, jump to the farthest later
 *    point of the path in line of sight;
 *  - Theta* (Nash, Daniel, Koenig and Felner, 2007): A* with the Euclidean heuristic in which a cell s' generated from s
 *    takes s's parent as its own parent whenever the parent can see s', so paths can turn at any angle but only at
 *    cells already in the search tree;
 *  - the shortest path in the visibility graph over all free cell centres (A* with the Euclidean heuristic, each cell
 *    linked to every cell it can see), which is the best any path of this kind can do.
 *
 * Ties: smaller f, then larger g, then the lower cell index. Line-of-sight checks are counted.
 */
import { MinHeap } from "./heap";
import { moves } from "./biAstar";
import { astarGrid, randomMap, type GridMap, JPS_DENSITIES, JPS_MAPS } from "./jps";

const EPS = 1e-9;

export const euclid = (map: GridMap, a: number, b: number) => Math.hypot((a % map.w) - (b % map.w), Math.floor(a / map.w) - Math.floor(b / map.w));

const floorDiv = (a: number, b: number) => Math.floor(a / b);
const ceilDiv = (a: number, b: number) => -Math.floor(-a / b);

/** Does the segment between the centres of cells a and b touch only free cells? Exact integer arithmetic. */
export function lineOfSight(map: GridMap, a: number, b: number, counter?: { n: number }): boolean {
  if (counter) counter.n++;
  const { w, blocked } = map;
  let x0 = a % w;
  let y0 = Math.floor(a / w);
  let x1 = b % w;
  let y1 = Math.floor(b / w);
  if (x0 > x1) [x0, y0, x1, y1] = [x1, y1, x0, y0];
  // doubled coordinates: centres are odd, cell boundaries even
  const X0 = 2 * x0 + 1;
  const Y0 = 2 * y0 + 1;
  const dX = 2 * (x1 - x0);
  const dY = 2 * (y1 - y0);
  if (dX === 0) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) if (blocked[y * w + x0]) return false;
    return true;
  }
  for (let c = x0; c <= x1; c++) {
    const Xa = Math.max(2 * c, X0);
    const Xb = Math.min(2 * c + 2, X0 + dX);
    // Y = (Y0·dX + (X − X0)·dY) / dX at both ends of this column's stretch
    const Na = Y0 * dX + (Xa - X0) * dY;
    const Nb = Y0 * dX + (Xb - X0) * dY;
    const lo = Math.min(Na, Nb);
    const hi = Math.max(Na, Nb);
    // rows r with 2r ≤ Y_hi and 2r + 2 ≥ Y_lo (closed squares)
    const rMin = Math.max(0, ceilDiv(lo - 2 * dX, 2 * dX));
    const rMax = Math.min(map.h - 1, floorDiv(hi, 2 * dX));
    for (let r = rMin; r <= rMax; r++) if (blocked[r * w + c]) return false;
  }
  return true;
}

export interface AnyPath {
  cost: number;
  /** turning points, start first */
  path: number[];
  expanded: number;
  los: number;
  order: number[];
}

/** Euclidean length of a polyline through cell centres. */
export function pathLength(map: GridMap, path: number[]): number {
  let L = 0;
  for (let k = 1; k < path.length; k++) L += euclid(map, path[k - 1], path[k]);
  return L;
}

/** Greedy post-smoothing of a grid path: keep a point only when the next kept point cannot be seen from the last. */
export function smooth(map: GridMap, path: number[], counter: { n: number }): number[] {
  if (path.length <= 2) return path.slice();
  const out = [path[0]];
  let k = 0;
  while (k < path.length - 1) {
    let j = path.length - 1;
    while (j > k + 1 && !lineOfSight(map, path[k], path[j], counter)) j--;
    out.push(path[j]);
    k = j;
  }
  return out;
}

export function thetaStar(map: GridMap, start = map.start, goal = map.goal): AnyPath {
  const N = map.w * map.h;
  const g = new Float64Array(N).fill(Infinity);
  const parent = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const heap = new MinHeap<{ i: number; f: number; g: number }>((p, q) => p.f - q.f || q.g - p.g || p.i - q.i);
  const counter = { n: 0 };
  const order: number[] = [];
  g[start] = 0;
  parent[start] = start;
  heap.push({ i: start, f: euclid(map, start, goal), g: 0 });
  while (heap.size) {
    const e = heap.pop()!;
    if (closed[e.i] || e.g > g[e.i] + EPS) continue;
    closed[e.i] = 1;
    order.push(e.i);
    if (e.i === goal) {
      const path = [goal];
      while (path[0] !== start) path.unshift(parent[path[0]]);
      return { cost: g[goal], path, expanded: order.length, los: counter.n, order };
    }
    const p = parent[e.i];
    for (const [j] of moves(map, e.i)) {
      if (closed[j]) continue;
      let ng: number;
      let par: number;
      if (p !== e.i && lineOfSight(map, p, j, counter)) {
        ng = g[p] + euclid(map, p, j);
        par = p;
      } else {
        ng = g[e.i] + euclid(map, e.i, j);
        par = e.i;
      }
      if (ng < g[j] - EPS) {
        g[j] = ng;
        parent[j] = par;
        heap.push({ i: j, f: ng + euclid(map, j, goal), g: ng });
      }
    }
  }
  return { cost: Infinity, path: [], expanded: order.length, los: counter.n, order };
}

/** Shortest path in the visibility graph over all free cell centres (A* with the Euclidean heuristic). */
export function visibilityShortest(map: GridMap, start = map.start, goal = map.goal): AnyPath {
  const N = map.w * map.h;
  const free: number[] = [];
  for (let i = 0; i < N; i++) if (!map.blocked[i]) free.push(i);
  const g = new Float64Array(N).fill(Infinity);
  const parent = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const heap = new MinHeap<{ i: number; f: number; g: number }>((p, q) => p.f - q.f || q.g - p.g || p.i - q.i);
  const counter = { n: 0 };
  const order: number[] = [];
  g[start] = 0;
  heap.push({ i: start, f: euclid(map, start, goal), g: 0 });
  while (heap.size) {
    const e = heap.pop()!;
    if (closed[e.i] || e.g > g[e.i] + EPS) continue;
    closed[e.i] = 1;
    order.push(e.i);
    if (e.i === goal) {
      const path = [goal];
      while (path[0] !== start) path.unshift(parent[path[0]]);
      return { cost: g[goal], path, expanded: order.length, los: counter.n, order };
    }
    for (const j of free) {
      if (closed[j] || j === e.i) continue;
      const ng = g[e.i] + euclid(map, e.i, j);
      if (ng >= g[j] - EPS) continue;
      if (!lineOfSight(map, e.i, j, counter)) continue;
      g[j] = ng;
      parent[j] = e.i;
      heap.push({ i: j, f: ng + euclid(map, j, goal), g: ng });
    }
  }
  return { cost: Infinity, path: [], expanded: order.length, los: counter.n, order };
}

export interface AnyAngleCase {
  grid: { cost: number; length: number; path: number[]; expanded: number };
  smoothed: { length: number; path: number[]; los: number };
  theta: AnyPath;
  best: AnyPath;
}

export function anyAngleCase(map: GridMap): AnyAngleCase {
  const a = astarGrid(map);
  const counter = { n: 0 };
  const sm = a.cost < Infinity ? smooth(map, a.path, counter) : [];
  return {
    grid: { cost: a.cost, length: a.cost, path: a.path, expanded: a.expanded },
    smoothed: { length: a.cost < Infinity ? pathLength(map, sm) : Infinity, path: sm, los: counter.n },
    theta: thetaStar(map),
    best: visibilityShortest(map),
  };
}

export interface AnyAngleRow {
  density: number;
  reachable: number;
  /** mean lengths over maps with a path */
  grid: number;
  smoothed: number;
  theta: number;
  best: number;
  /** mean expansions */
  astarExpanded: number;
  thetaExpanded: number;
  /** mean line-of-sight checks */
  smoothLos: number;
  thetaLos: number;
  bestExpanded: number;
  bestLos: number;
  /** maps where the method's path is the best (within 1e-9) */
  smoothedBest: number;
  thetaBest: number;
  /** largest ratio to the best length over the maps */
  smoothedWorst: number;
  thetaWorst: number;
  /** maps where Theta*'s path is shorter / longer than the smoothed A* path (by more than 1e-9) */
  thetaShorter: number;
  thetaLonger: number;
}

export function anyAngleRow(di: number, maps = JPS_MAPS): AnyAngleRow {
  const row: AnyAngleRow = { density: JPS_DENSITIES[di], reachable: 0, grid: 0, smoothed: 0, theta: 0, best: 0, astarExpanded: 0, thetaExpanded: 0, smoothLos: 0, thetaLos: 0, bestExpanded: 0, bestLos: 0, smoothedBest: 0, thetaBest: 0, smoothedWorst: 1, thetaWorst: 1, thetaShorter: 0, thetaLonger: 0 };
  for (let m = 0; m < maps; m++) {
    const map = randomMap(di, m);
    const c = anyAngleCase(map);
    if (c.grid.cost === Infinity) continue;
    row.reachable++;
    row.grid += c.grid.length;
    row.smoothed += c.smoothed.length;
    row.theta += c.theta.cost;
    row.best += c.best.cost;
    row.astarExpanded += c.grid.expanded;
    row.thetaExpanded += c.theta.expanded;
    row.smoothLos += c.smoothed.los;
    row.thetaLos += c.theta.los;
    row.bestExpanded += c.best.expanded;
    row.bestLos += c.best.los;
    if (c.smoothed.length <= c.best.cost + EPS) row.smoothedBest++;
    if (c.theta.cost <= c.best.cost + EPS) row.thetaBest++;
    row.smoothedWorst = Math.max(row.smoothedWorst, c.smoothed.length / c.best.cost);
    row.thetaWorst = Math.max(row.thetaWorst, c.theta.cost / c.best.cost);
    if (c.theta.cost < c.smoothed.length - EPS) row.thetaShorter++;
    if (c.theta.cost > c.smoothed.length + EPS) row.thetaLonger++;
  }
  const n = row.reachable || 1;
  for (const k of ["grid", "smoothed", "theta", "best", "astarExpanded", "thetaExpanded", "smoothLos", "thetaLos", "bestExpanded", "bestLos"] as const) row[k] /= n;
  return row;
}
