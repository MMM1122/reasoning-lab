/**
 * Bidirectional A* on the 8-connected grids of jps.ts (straight 1, diagonal √2, no corner cutting). A forward A*
 * from the start uses h_F(s) = octile(s, goal); a backward A* from the goal uses h_B(s) = octile(s, start). Each step
 * expands one cell from the direction whose open list is smaller (Pohl's cardinality rule; ties forward). Whenever a
 * search reaches a cell the other search has a g value for, the path through it is a candidate, and μ keeps the
 * cheapest candidate cost.
 *
 * The search cannot stop at the first meeting: that path need not be the cheapest. It stops when μ is no larger than
 * a lower bound on every path not yet found,
 *   LB = max(f_min,F, f_min,B, g_min,F + g_min,B + ε),
 * with ε = 1 the cheapest step. Each of the three terms bounds such a path: it must still have a cell on the forward
 * open list (with f no larger than its cost, since h never overestimates), likewise on the backward list, and those
 * two cells are different and at least one step apart, or the path would already be a candidate. This is the bound
 * used by Holte, Felner, Sharon and Sturtevant's MM (2016); Pohl's original rule (1971) used only the two f terms.
 * With h = 0 on both sides this is bidirectional uniform-cost search (Dijkstra), compared with one-directional
 * uniform-cost search.
 *
 * Ties in both directions: smaller f, then larger g, then the lower cell index.
 */
import { MinHeap } from "./heap";
import { octile, randomMap, type GridMap, JPS_DENSITIES, JPS_MAPS } from "./jps";

const SQRT2 = Math.SQRT2;
const EPS = 1e-9;

interface Entry {
  i: number;
  f: number;
  g: number;
}
const cmp = (a: Entry, b: Entry) => a.f - b.f || b.g - a.g || a.i - b.i;

/** The legal 8-connected moves from s with their costs (no corner cutting). */
export function moves(map: GridMap, s: number): [number, number][] {
  const { w, h, blocked } = map;
  const x = s % w;
  const y = Math.floor(s / w);
  const free = (xx: number, yy: number) => xx >= 0 && yy >= 0 && xx < w && yy < h && !blocked[yy * w + xx];
  const out: [number, number][] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      if (!free(x + dx, y + dy)) continue;
      if (dx && dy && !(free(x + dx, y) && free(x, y + dy))) continue;
      out.push([(y + dy) * w + x + dx, dx && dy ? SQRT2 : 1]);
    }
  return out;
}

const byG = (a: Entry, b: Entry) => a.g - b.g || a.i - b.i;

class Side {
  readonly g: Float64Array;
  readonly parent: Int32Array;
  readonly closed: Uint8Array;
  readonly inOpen: Uint8Array;
  readonly heap = new MinHeap<Entry>(cmp);
  /** the same entries ordered by g, for g_min */
  readonly gHeap = new MinHeap<Entry>(byG);
  open = 0;
  readonly order: number[] = [];
  constructor(
    readonly map: GridMap,
    readonly root: number,
    readonly target: number,
    readonly informed: boolean,
  ) {
    const n = map.w * map.h;
    this.g = new Float64Array(n).fill(Infinity);
    this.parent = new Int32Array(n).fill(-1);
    this.closed = new Uint8Array(n);
    this.inOpen = new Uint8Array(n);
    this.g[root] = 0;
    this.push(root);
  }
  h(s: number) {
    return this.informed ? octile(this.map, s, this.target) : 0;
  }
  push(s: number) {
    const e = { i: s, f: this.g[s] + this.h(s), g: this.g[s] };
    this.heap.push(e);
    this.gHeap.push(e);
    if (!this.inOpen[s]) {
      this.inOpen[s] = 1;
      this.open++;
    }
  }
  private live(e: Entry) {
    return !this.closed[e.i] && e.g <= this.g[e.i] + EPS;
  }
  /** the smallest g on the open list */
  topG(): number {
    for (;;) {
      const e = this.gHeap.peek();
      if (!e) return Infinity;
      if (!this.live(e)) {
        this.gHeap.pop();
        continue;
      }
      return e.g;
    }
  }
  /** take the best open cell off the list and close it */
  popBest(): Entry {
    this.topF();
    const e = this.heap.pop()!;
    this.inOpen[e.i] = 0;
    this.open--;
    this.closed[e.i] = 1;
    this.order.push(e.i);
    return e;
  }
  /** the smallest f on the open list, dropping stale entries */
  topF(): number {
    for (;;) {
      const e = this.heap.peek();
      if (!e) return Infinity;
      if (!this.live(e)) {
        this.heap.pop();
        continue;
      }
      return e.f;
    }
  }
}

export interface BiResult {
  cost: number;
  path: number[];
  /** expansions forward, backward, and in all */
  forward: number;
  backward: number;
  expanded: number;
  /** expansions (in all) when the first candidate path was found, and that candidate's cost */
  firstMeetAt: number;
  firstMeetCost: number;
  /** the cell the best path runs through */
  meet: number;
  /** cells expanded by each side, in order */
  orderF: number[];
  orderB: number[];
  /** every expansion in order: the cell and whether the forward search made it */
  sequence: { cell: number; forward: boolean }[];
}

export function biAstar(map: GridMap, informed = true): BiResult {
  const F = new Side(map, map.start, map.goal, informed);
  const B = new Side(map, map.goal, map.start, informed);
  let mu = Infinity;
  let meet = -1;
  let firstMeetAt = -1;
  let firstMeetCost = Infinity;
  const sequence: { cell: number; forward: boolean }[] = [];
  const consider = (s: number) => {
    const c = F.g[s] + B.g[s];
    if (c < mu - EPS) {
      mu = c;
      meet = s;
      if (firstMeetAt < 0) {
        firstMeetAt = F.order.length + B.order.length;
        firstMeetCost = c;
      }
    }
  };
  if (map.start === map.goal) consider(map.start);
  for (;;) {
    const fF = F.topF();
    const fB = B.topF();
    if (fF === Infinity || fB === Infinity) break;
    if (Math.max(fF, fB, F.topG() + B.topG() + 1) >= mu - EPS) break;
    const side = F.open <= B.open ? F : B;
    const other = side === F ? B : F;
    const e = side.popBest();
    sequence.push({ cell: e.i, forward: side === F });
    for (const [j, c] of moves(map, e.i)) {
      const ng = side.g[e.i] + c;
      if (ng < side.g[j] - EPS) {
        if (side.closed[j]) continue;
        side.g[j] = ng;
        side.parent[j] = e.i;
        side.push(j);
        if (other.g[j] < Infinity) consider(j);
      }
    }
  }
  const path: number[] = [];
  if (mu < Infinity) {
    for (let s = meet; s !== -1; s = F.parent[s]) path.push(s);
    path.reverse();
    for (let s = B.parent[meet]; s !== -1; s = B.parent[s]) path.push(s);
  }
  return { cost: mu, path, forward: F.order.length, backward: B.order.length, expanded: F.order.length + B.order.length, firstMeetAt, firstMeetCost, meet, orderF: F.order, orderB: B.order, sequence };
}

/** One-directional A* (or uniform-cost search with h = 0), with the same tie rule, stopping when the goal is expanded. */
export function uniAstar(map: GridMap, informed = true): { cost: number; expanded: number; order: number[] } {
  const S = new Side(map, map.start, map.goal, informed);
  for (;;) {
    if (S.topF() === Infinity) return { cost: Infinity, expanded: S.order.length, order: S.order };
    const e = S.popBest();
    if (e.i === map.goal) return { cost: S.g[e.i], expanded: S.order.length, order: S.order };
    for (const [j, c] of moves(map, e.i)) {
      const ng = S.g[e.i] + c;
      if (ng < S.g[j] - EPS && !S.closed[j]) {
        S.g[j] = ng;
        S.parent[j] = e.i;
        S.push(j);
      }
    }
  }
}

export interface BiRow {
  density: number;
  reachable: number;
  /** means over maps with a path */
  astar: number;
  biAstar: number;
  /** share of bidirectional A*'s expansions made after its first candidate path */
  afterMeet: number;
  /** maps where the first candidate was not the cheapest */
  firstNotBest: number;
  /** maps where bidirectional A* expanded fewer cells than A* */
  biCheaper: number;
  ucs: number;
  biUcs: number;
  biUcsCheaper: number;
  costMismatch: number;
}

export function biRow(di: number, maps = JPS_MAPS): BiRow {
  const row: BiRow = { density: JPS_DENSITIES[di], reachable: 0, astar: 0, biAstar: 0, afterMeet: 0, firstNotBest: 0, biCheaper: 0, ucs: 0, biUcs: 0, biUcsCheaper: 0, costMismatch: 0 };
  for (let m = 0; m < maps; m++) {
    const map = randomMap(di, m);
    const a = uniAstar(map);
    if (a.cost === Infinity) continue;
    row.reachable++;
    const b = biAstar(map);
    const u = uniAstar(map, false);
    const bu = biAstar(map, false);
    row.astar += a.expanded;
    row.biAstar += b.expanded;
    row.afterMeet += (b.expanded - b.firstMeetAt) / b.expanded;
    if (b.firstMeetCost > b.cost + EPS) row.firstNotBest++;
    if (b.expanded < a.expanded) row.biCheaper++;
    row.ucs += u.expanded;
    row.biUcs += bu.expanded;
    if (bu.expanded < u.expanded) row.biUcsCheaper++;
    for (const c of [b.cost, u.cost, bu.cost]) if (Math.abs(c - a.cost) > EPS) row.costMismatch++;
  }
  const n = row.reachable || 1;
  for (const k of ["astar", "biAstar", "afterMeet", "ucs", "biUcs"] as const) row[k] /= n;
  return row;
}
