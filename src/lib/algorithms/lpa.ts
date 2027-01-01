/**
 * Lifelong Planning A* (LPA*; Koenig, Likhachev and Furcy, Artificial Intelligence 2004) on the 8-connected grids of
 * jps.ts: straight steps cost 1, diagonal steps √2, no corner cutting, octile heuristic to the goal.
 *
 * LPA* keeps two estimates of each cell's distance from the start: g(s), the value it last settled on, and the
 * one-step lookahead rhs(s) = min over neighbours s' of g(s') + c(s', s) (rhs(start) = 0). A cell is locally
 * consistent when g = rhs. The priority queue holds exactly the inconsistent cells, ordered by the key
 *   [min(g, rhs) + h(s), min(g, rhs)]
 * (compared first by the first entry, then the second). ComputeShortestPath pops cells while the smallest key is below
 * the goal's key or the goal is inconsistent. A cell with g > rhs (overconsistent) gets g := rhs, like an A*
 * expansion; a cell with g < rhs (underconsistent: its route got worse) gets g := ∞ and is queued again if needed.
 * Either way its neighbours' rhs values are recomputed. On the first call this behaves like A*. When cells are
 * blocked or freed later, only the changed cells and their neighbours get new rhs values, and the search repairs
 * g values outward from them, reusing everything that is still correct.
 *
 * The comparison is A* from scratch (jps.ts astarGrid) on the changed map. Both must find the same path cost.
 */
import { MinHeap } from "./heap";
import { mulberry32 } from "../random/rng";
import { astarGrid, octile, randomMap, type GridMap, JPS_DENSITIES, JPS_MAPS } from "./jps";

export const LPA_SEED = 43000;
/** Chebyshev radius of the "near the start" and "near the goal" corners */
export const LPA_CORNER = 7;
export type LpaRegion = "start" | "anywhere" | "goal" | "path";
export const LPA_SCENARIOS: { region: LpaRegion; count: number }[] = [
  { region: "path", count: 1 },
  { region: "path", count: 5 },
  { region: "start", count: 1 },
  { region: "start", count: 10 },
  { region: "anywhere", count: 1 },
  { region: "anywhere", count: 10 },
  { region: "goal", count: 1 },
  { region: "goal", count: 10 },
];
/** the density index the table uses (20% obstacles) */
export const LPA_DENSITY = 2;

const SQRT2 = Math.SQRT2;
const EPS = 1e-9;

interface Entry {
  i: number;
  k1: number;
  k2: number;
}
const cmp = (a: Entry, b: Entry) => a.k1 - b.k1 || a.k2 - b.k2 || a.i - b.i;
/** Keys are rounded to 1e-9 (see q), so the heap order and the "key below" test agree exactly. */
const less = (a1: number, a2: number, b1: number, b2: number) => a1 < b1 || (a1 === b1 && a2 < b2);
/** Round to a 1e-9 grid: sums of 1s and √2s reached in different orders then compare equal. */
const q = (x: number) => (x === Infinity ? x : Math.round(x * 1e9) / 1e9);
const same = (a: number, b: number) => a === b || Math.abs(a - b) <= EPS;

export interface LpaPop {
  cell: number;
  /** "over": g was above rhs and is lowered to it; "under": g was below rhs and is raised to ∞ */
  kind: "over" | "under";
}

export interface LpaRun {
  /** cells popped from the queue, in order */
  pops: LpaPop[];
  cost: number;
  path: number[];
}

export class Lpa {
  readonly map: GridMap;
  readonly n: number;
  readonly g: Float64Array;
  readonly rhs: Float64Array;
  readonly h: Float64Array;
  private readonly inQueue: Uint8Array;
  private readonly qk1: Float64Array;
  private readonly qk2: Float64Array;
  private readonly heap = new MinHeap<Entry>(cmp);

  constructor(map: GridMap) {
    this.map = { ...map, blocked: map.blocked.slice() };
    this.n = map.w * map.h;
    this.g = new Float64Array(this.n).fill(Infinity);
    this.rhs = new Float64Array(this.n).fill(Infinity);
    this.h = new Float64Array(this.n);
    for (let i = 0; i < this.n; i++) this.h[i] = octile(map, i, map.goal);
    this.inQueue = new Uint8Array(this.n);
    this.qk1 = new Float64Array(this.n);
    this.qk2 = new Float64Array(this.n);
    this.rhs[map.start] = 0;
    this.enqueue(map.start);
  }

  private free(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.map.w && y < this.map.h && !this.map.blocked[y * this.map.w + x];
  }

  /** Neighbours reachable in one step (both directions are the same), with the step cost. */
  neighbours(s: number): [number, number][] {
    const { w } = this.map;
    const x = s % w;
    const y = Math.floor(s / w);
    const out: [number, number][] = [];
    if (this.map.blocked[s]) return out;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        if (!this.free(x + dx, y + dy)) continue;
        if (dx && dy && !(this.free(x + dx, y) && this.free(x, y + dy))) continue;
        out.push([(y + dy) * w + x + dx, dx && dy ? SQRT2 : 1]);
      }
    return out;
  }

  key(s: number): [number, number] {
    const m = Math.min(this.g[s], this.rhs[s]);
    return [q(m + this.h[s]), q(m)];
  }

  consistent(s: number) {
    return same(this.g[s], this.rhs[s]);
  }

  private enqueue(s: number) {
    const [k1, k2] = this.key(s);
    this.inQueue[s] = 1;
    this.qk1[s] = k1;
    this.qk2[s] = k2;
    this.heap.push({ i: s, k1, k2 });
  }

  private top(): Entry | undefined {
    for (;;) {
      const e = this.heap.peek();
      if (!e) return undefined;
      if (this.inQueue[e.i] && e.k1 === this.qk1[e.i] && e.k2 === this.qk2[e.i]) return e;
      this.heap.pop();
    }
  }

  updateVertex(u: number) {
    if (u !== this.map.start) {
      let best = Infinity;
      for (const [p, c] of this.neighbours(u)) best = Math.min(best, this.g[p] + c);
      this.rhs[u] = best;
    }
    this.inQueue[u] = 0;
    if (!this.consistent(u)) this.enqueue(u);
  }

  /** Cells currently on the queue (locally inconsistent). */
  queued(): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.n; i++) if (this.inQueue[i]) out.push(i);
    return out;
  }

  computeShortestPath(): LpaRun {
    const goal = this.map.goal;
    const pops: LpaPop[] = [];
    for (;;) {
      const e = this.top();
      const [gk1, gk2] = this.key(goal);
      const topBelow = e ? less(e.k1, e.k2, gk1, gk2) : false;
      if (!topBelow && this.consistent(goal)) break;
      if (!e) break;
      this.heap.pop();
      const u = e.i;
      this.inQueue[u] = 0;
      if (this.g[u] > this.rhs[u]) {
        this.g[u] = this.rhs[u];
        pops.push({ cell: u, kind: "over" });
        for (const [s] of this.neighbours(u)) this.updateVertex(s);
      } else {
        this.g[u] = Infinity;
        pops.push({ cell: u, kind: "under" });
        for (const [s] of this.neighbours(u)) this.updateVertex(s);
        this.updateVertex(u);
      }
    }
    return { pops, cost: this.g[goal], path: this.path() };
  }

  /** Block a free cell or free a blocked one (not the start or goal), then refresh it and its neighbours. */
  toggle(cells: number[]) {
    const { w, h } = this.map;
    const touched = new Set<number>();
    for (const c of cells) {
      this.map.blocked[c] = this.map.blocked[c] ? 0 : 1;
      const x = c % w;
      const y = Math.floor(c / w);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < w && yy < h) touched.add(yy * w + xx);
        }
    }
    for (const s of [...touched].sort((a, b) => a - b)) {
      if (this.map.blocked[s]) {
        // a blocked cell has no way in
        this.rhs[s] = s === this.map.start ? 0 : Infinity;
        this.inQueue[s] = 0;
        if (!this.consistent(s)) this.enqueue(s);
      } else this.updateVertex(s);
    }
  }

  /** Follow the cheapest predecessor back from the goal (ties to the lower index). */
  path(): number[] {
    const { start, goal } = this.map;
    if (this.g[goal] === Infinity) return [];
    const p = [goal];
    let u = goal;
    for (let guard = 0; u !== start && guard < this.n; guard++) {
      let best = Infinity;
      let arg = -1;
      for (const [q, c] of this.neighbours(u)) if (this.g[q] + c < best - EPS || (same(this.g[q] + c, best) && q < arg)) [best, arg] = [this.g[q] + c, q];
      if (arg < 0) return [];
      p.push(arg);
      u = arg;
    }
    return p.reverse();
  }
}

/** The cells a scenario toggles on map m (seeded), given the map and its current optimal path. */
export function scenarioCells(map: GridMap, path: number[], si: number, m: number): number[] {
  const { region, count } = LPA_SCENARIOS[si];
  const rng = mulberry32(LPA_SEED + 1000 * si + m + 1);
  const cheb = (a: number, b: number) => Math.max(Math.abs((a % map.w) - (b % map.w)), Math.abs(Math.floor(a / map.w) - Math.floor(b / map.w)));
  let pool: number[];
  if (region === "path") pool = path.filter((c) => c !== map.start && c !== map.goal);
  else {
    pool = [];
    for (let i = 0; i < map.w * map.h; i++) {
      if (i === map.start || i === map.goal) continue;
      if (region === "start" && cheb(i, map.start) > LPA_CORNER) continue;
      if (region === "goal" && cheb(i, map.goal) > LPA_CORNER) continue;
      pool.push(i);
    }
  }
  const picked: number[] = [];
  while (picked.length < count && pool.length) picked.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return picked.sort((a, b) => a - b);
}

export interface LpaCase {
  first: LpaRun;
  changed: number[];
  repair: LpaRun;
  /** the changed map, and A* from scratch on it */
  after: GridMap;
  astar: { expanded: number; cost: number; order: number[]; path: number[] };
  /** A* on the original map, for comparing the first LPA* search */
  astarFirst: number;
}

export function lpaCase(di: number, m: number, si: number): LpaCase {
  const map = randomMap(di, m);
  const lpa = new Lpa(map);
  const first = lpa.computeShortestPath();
  const changed = scenarioCells(map, first.path, si, m);
  lpa.toggle(changed);
  const repair = lpa.computeShortestPath();
  const after = { ...map, blocked: lpa.map.blocked.slice() };
  const a = astarGrid(after);
  return { first, changed, repair, after, astar: { expanded: a.expanded, cost: a.cost, order: a.order, path: a.path }, astarFirst: astarGrid(map).expanded };
}

export interface LpaRow {
  region: LpaRegion;
  count: number;
  /** maps with a path before the change, and after it */
  maps: number;
  stillReachable: number;
  /** mean pops in the repair, and mean A* expansions from scratch on the changed map */
  repair: number;
  scratch: number;
  /** maps where the repair popped fewer cells than A* expanded */
  repairCheaper: number;
  /** maps where the optimal cost changed */
  costChanged: number;
  /** mean underconsistent pops in the repair */
  under: number;
  /** maps where LPA*'s cost after the repair differs from A*'s (must be 0) */
  costMismatch: number;
}

export function lpaRow(si: number, maps = JPS_MAPS): LpaRow {
  const { region, count } = LPA_SCENARIOS[si];
  const row: LpaRow = { region, count, maps: 0, stillReachable: 0, repair: 0, scratch: 0, repairCheaper: 0, costChanged: 0, under: 0, costMismatch: 0 };
  for (let m = 0; m < maps; m++) {
    const c = lpaCase(LPA_DENSITY, m, si);
    if (c.first.cost === Infinity) continue;
    row.maps++;
    if (c.repair.cost < Infinity) row.stillReachable++;
    row.repair += c.repair.pops.length;
    row.scratch += c.astar.expanded;
    row.under += c.repair.pops.filter((p) => p.kind === "under").length;
    if (c.repair.pops.length < c.astar.expanded) row.repairCheaper++;
    if (!same(c.repair.cost, c.first.cost)) row.costChanged++;
    if (!same(c.repair.cost, c.astar.cost)) row.costMismatch++;
  }
  const n = row.maps || 1;
  row.repair /= n;
  row.scratch /= n;
  row.under /= n;
  return row;
}

export const LPA_DENSITY_VALUE = JPS_DENSITIES[LPA_DENSITY];
