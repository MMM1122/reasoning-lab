/**
 * Differential heuristics (the "ALT" heuristic: A*, landmarks and the triangle inequality; Goldberg and Harrelson,
 * 2005) on the 8-connected grids of jps.ts. A landmark L is a free cell whose true distance d(L, ·) to every cell has
 * been computed once, by uniform-cost search (Dijkstra) from L. Because the grid's moves are reversible with equal
 * costs, distances are symmetric, and the triangle inequality gives, for any cells s and g,
 *   d(s, g) ≥ |d(L, s) − d(L, g)|.
 * So h(s) = max(octile(s, g), max over landmarks |d(L, s) − d(L, g)|) never overestimates. Each term is also consistent
 * (it changes by at most the cost of a step), so the maximum is consistent and A* needs no reopening.
 *
 * Landmarks and queries are placed in the map's largest connected region of free cells. Landmarks go either at
 * random (the first k of a seeded shuffle) or by farthest-point selection: the first landmark is the cell farthest from
 * a seeded random cell, and each next one is the cell whose distance to the nearest landmark chosen so far is largest.
 * Both give nested sets, so 1 ⊂ 2 ⊂ 4 ⊂ 8 landmarks.
 *
 * Queries: ALT_QUERIES seeded pairs of distinct cells from that region. Preprocessing cost is counted as the cells
 * expanded by the k landmark searches; each query's cost as the cells A* expands. (Each heuristic evaluation also
 * reads 2k stored distances, which is not counted.) Ties: smaller f, then larger g, then the lower cell index.
 */
import { MinHeap } from "./heap";
import { moves } from "./biAstar";
import { octile, randomMap, type GridMap, JPS_DENSITIES } from "./jps";
import { mulberry32 } from "@/lib/random/rng";

const EPS = 1e-9;
export const ALT_COUNTS = [1, 2, 4, 8];
export const ALT_MAPS = 30;
export const ALT_QUERIES = 20;
export const ALT_SEED = 44000;
export type Placement = "random" | "farthest";
export const PLACEMENTS: Placement[] = ["random", "farthest"];

/** True distances from src to every cell (Infinity where unreachable), and the number of cells expanded. */
export function distancesFrom(map: GridMap, src: number): { dist: Float64Array; expanded: number } {
  const dist = new Float64Array(map.w * map.h).fill(Infinity);
  const done = new Uint8Array(map.w * map.h);
  const heap = new MinHeap<{ i: number; g: number }>((a, b) => a.g - b.g || a.i - b.i);
  dist[src] = 0;
  heap.push({ i: src, g: 0 });
  let expanded = 0;
  while (heap.size) {
    const { i, g } = heap.pop()!;
    if (done[i] || g > dist[i] + EPS) continue;
    done[i] = 1;
    expanded++;
    for (const [j, c] of moves(map, i)) {
      if (dist[i] + c < dist[j] - EPS) {
        dist[j] = dist[i] + c;
        heap.push({ i: j, g: dist[j] });
      }
    }
  }
  return { dist, expanded };
}

/** The largest connected region of free cells (the lowest-index one on ties), in index order. */
export function component(map: GridMap): number[] {
  const N = map.w * map.h;
  const label = new Int32Array(N).fill(-1);
  let best: number[] = [];
  for (let s = 0; s < N; s++) {
    if (map.blocked[s] || label[s] >= 0) continue;
    const cells = [s];
    label[s] = s;
    for (let q = 0; q < cells.length; q++)
      for (const [j] of moves(map, cells[q]))
        if (label[j] < 0) {
          label[j] = s;
          cells.push(j);
        }
    if (cells.length > best.length) best = cells;
  }
  return best.sort((a, b) => a - b);
}

export interface Landmarks {
  cells: number[];
  dist: Float64Array[];
  /** cells expanded by each landmark's search */
  cost: number[];
}

/** Up to k landmarks in the largest region, nested in k. */
export function placeLandmarks(map: GridMap, k: number, placement: Placement, seed: number): Landmarks {
  const comp = component(map);
  const rng = mulberry32(seed);
  const out: Landmarks = { cells: [], dist: [], cost: [] };
  const add = (c: number) => {
    const r = distancesFrom(map, c);
    out.cells.push(c);
    out.dist.push(r.dist);
    out.cost.push(r.expanded);
  };
  if (placement === "random") {
    const pool = comp.slice();
    for (let n = 0; n < Math.min(k, pool.length); n++) {
      const j = n + Math.floor(rng() * (pool.length - n));
      [pool[n], pool[j]] = [pool[j], pool[n]];
      add(pool[n]);
    }
    return out;
  }
  // farthest-point: from a random cell, then farthest from the landmarks so far (lowest index on ties)
  const from = distancesFrom(map, comp[Math.floor(rng() * comp.length)]).dist;
  const near = Float64Array.from(from);
  while (out.cells.length < Math.min(k, comp.length)) {
    let best = -1;
    for (const c of comp) if (best < 0 || near[c] > near[best] + EPS) best = c;
    add(best);
    const d = out.dist[out.dist.length - 1];
    for (const c of comp) near[c] = out.cells.length === 1 ? d[c] : Math.min(near[c], d[c]);
  }
  return out;
}

/** The differential heuristic towards goal from the first k landmarks, maxed with octile. */
export function altH(map: GridMap, lm: Landmarks, k: number, goal: number): (s: number) => number {
  const n = Math.min(k, lm.cells.length);
  return (s) => {
    let h = octile(map, s, goal);
    for (let l = 0; l < n; l++) {
      const v = Math.abs(lm.dist[l][s] - lm.dist[l][goal]);
      // ignore rounding noise: a differential value equal to the octile distance must not change tie-breaking
      if (v > h + EPS) h = v;
    }
    return h;
  };
}

export interface AltSearch {
  cost: number;
  expanded: number;
  order: number[];
  path: number[];
  /** h(start) */
  hStart: number;
}

/** A* from start to goal with heuristic h (consistent, so no reopening). */
export function astarWith(map: GridMap, start: number, goal: number, h: (s: number) => number): AltSearch {
  const N = map.w * map.h;
  const g = new Float64Array(N).fill(Infinity);
  const parent = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const heap = new MinHeap<{ i: number; f: number; g: number }>((a, b) => a.f - b.f || b.g - a.g || a.i - b.i);
  const order: number[] = [];
  const hStart = h(start);
  g[start] = 0;
  heap.push({ i: start, f: hStart, g: 0 });
  while (heap.size) {
    const e = heap.pop()!;
    if (closed[e.i] || e.g > g[e.i] + EPS) continue;
    closed[e.i] = 1;
    order.push(e.i);
    if (e.i === goal) {
      const path = [goal];
      while (path[0] !== start) path.unshift(parent[path[0]]);
      return { cost: g[goal], expanded: order.length, order, path, hStart };
    }
    for (const [j, c] of moves(map, e.i)) {
      const ng = g[e.i] + c;
      if (ng < g[j] - EPS && !closed[j]) {
        g[j] = ng;
        parent[j] = e.i;
        heap.push({ i: j, f: ng + h(j), g: ng });
      }
    }
  }
  return { cost: Infinity, expanded: order.length, order, path: [], hStart };
}

/** Seeded query pairs (distinct cells of the largest region) for map m at density index di. */
export function altQueries(map: GridMap, di: number, m: number, n = ALT_QUERIES): [number, number][] {
  const comp = component(map);
  const rng = mulberry32(ALT_SEED + 1000 * di + m + 1);
  const out: [number, number][] = [];
  if (comp.length < 2) return out;
  while (out.length < n) {
    const s = comp[Math.floor(rng() * comp.length)];
    const g = comp[Math.floor(rng() * comp.length)];
    if (s !== g) out.push([s, g]);
  }
  return out;
}

/** Landmark seed for map m at density index di. */
export const landmarkSeed = (di: number, m: number) => ALT_SEED + 500 + 1000 * di + m + 1;

export interface AltCell {
  placement: Placement | "octile";
  k: number;
  /** mean cells expanded per query */
  expanded: number;
  /** mean h(start) / true cost over queries */
  accuracy: number;
  /** mean preprocessing expansions per map */
  pre: number;
  /** queries per map before the saved expansions cover the preprocessing; Infinity if nothing is saved */
  payback: number;
  /** queries where the cost differs from octile A* */
  mismatch: number;
}

export interface AltRow {
  density: number;
  /** mean free cells in the largest region */
  componentSize: number;
  queries: number;
  cells: AltCell[];
}

export function altRow(di: number, maps = ALT_MAPS, queries = ALT_QUERIES): AltRow {
  const kMax = ALT_COUNTS[ALT_COUNTS.length - 1];
  const sums = new Map<string, { expanded: number; accuracy: number; pre: number; mismatch: number }>();
  const key = (p: string, k: number) => `${p}:${k}`;
  const bump = (p: string, k: number, e: number, a: number, pre: number, mm: number) => {
    const s = sums.get(key(p, k)) ?? { expanded: 0, accuracy: 0, pre: 0, mismatch: 0 };
    s.expanded += e;
    s.accuracy += a;
    s.pre += pre;
    s.mismatch += mm;
    sums.set(key(p, k), s);
  };
  let compSum = 0;
  let nq = 0;
  for (let m = 0; m < maps; m++) {
    const map = randomMap(di, m);
    compSum += component(map).length;
    const qs = altQueries(map, di, m, queries);
    const lms = Object.fromEntries(PLACEMENTS.map((p) => [p, placeLandmarks(map, kMax, p, landmarkSeed(di, m))])) as Record<Placement, Landmarks>;
    for (const p of PLACEMENTS) for (const k of ALT_COUNTS) bump(p, k, 0, 0, lms[p].cost.slice(0, k).reduce((a, b) => a + b, 0), 0);
    for (const [s, g] of qs) {
      nq++;
      const base = astarWith(map, s, g, (x) => octile(map, x, g));
      bump("octile", 0, base.expanded, base.hStart / base.cost, 0, 0);
      for (const p of PLACEMENTS)
        for (const k of ALT_COUNTS) {
          const r = astarWith(map, s, g, altH(map, lms[p], k, g));
          bump(p, k, r.expanded, r.hStart / r.cost, 0, Math.abs(r.cost - base.cost) > EPS ? 1 : 0);
        }
    }
  }
  const cells: AltCell[] = [];
  const octileMean = sums.get(key("octile", 0))!.expanded / nq;
  for (const [p, k] of [["octile", 0] as const, ...PLACEMENTS.flatMap((pl) => ALT_COUNTS.map((k) => [pl, k] as const))]) {
    const s = sums.get(key(p, k))!;
    const expanded = s.expanded / nq;
    const pre = s.pre / maps;
    const saved = octileMean - expanded;
    cells.push({ placement: p, k, expanded, accuracy: s.accuracy / nq, pre, payback: p === "octile" ? 0 : saved > EPS ? Math.ceil(pre / saved) : Infinity, mismatch: s.mismatch });
  }
  return { density: JPS_DENSITIES[di], componentSize: compSum / maps, queries: nq, cells };
}
