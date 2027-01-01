/**
 * D* Lite (Koenig and Likhachev, AAAI 2002) for a robot on the 8-connected grids of jps.ts (straight 1, diagonal √2,
 * no corner cutting). The robot knows the size of the map, the start and the goal, but not where the walls are: it
 * assumes unknown cells are free (the freespace assumption) and senses the true state of every cell within a given
 * Chebyshev radius of where it stands. It always moves along a shortest path in the map it currently believes.
 *
 * D* Lite runs the LPA* repair rules (lpa.ts) backwards: g(s) and rhs(s) estimate the distance from s to the goal,
 * so the values near the goal, far from the robot, are the ones that stay valid when the robot discovers walls near
 * itself. The key of a cell is
 *   [min(g, rhs) + h(robot, s) + k_m;  min(g, rhs)]
 * with h the octile distance from the robot's current cell. When the robot has moved and then discovers a change,
 * k_m grows by h(last cell where it replanned, current cell), so that keys already in the queue stay lower bounds
 * without re-sorting the queue; a popped cell whose key has grown is simply put back with its new key.
 *
 * The comparison robot replans with A* from its current cell (jps.ts astarGrid on the believed map) whenever a newly
 * discovered wall makes the rest of its planned path impossible. Both robots use the same sensing.
 */
import { MinHeap } from "./heap";
import { astarGrid, octile, randomMap, type GridMap, JPS_DENSITIES, JPS_MAPS } from "./jps";

export const DSTAR_RADII = [1, 3];
/** how the D* Lite robot chooses between equally good next cells */
export type DstarTie = "diagonal" | "index";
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

/** Legal one-step moves from s on a blocked-array (no corner cutting), with costs. */
function moves(w: number, h: number, blocked: Uint8Array, s: number): [number, number][] {
  const out: [number, number][] = [];
  if (blocked[s]) return out;
  const x = s % w;
  const y = Math.floor(s / w);
  const free = (xx: number, yy: number) => xx >= 0 && yy >= 0 && xx < w && yy < h && !blocked[yy * w + xx];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      if (!free(x + dx, y + dy)) continue;
      if (dx && dy && !(free(x + dx, y) && free(x, y + dy))) continue;
      out.push([(y + dy) * w + x + dx, dx && dy ? SQRT2 : 1]);
    }
  return out;
}

/** Cells within Chebyshev radius r of s that are blocked on the true map but not yet known to be. */
function sense(map: GridMap, belief: Uint8Array, s: number, r: number): number[] {
  const x = s % map.w;
  const y = Math.floor(s / map.w);
  const found: number[] = [];
  for (let yy = Math.max(0, y - r); yy <= Math.min(map.h - 1, y + r); yy++)
    for (let xx = Math.max(0, x - r); xx <= Math.min(map.w - 1, x + r); xx++) {
      const i = yy * map.w + xx;
      if (map.blocked[i] && !belief[i]) found.push(i);
    }
  return found;
}

export interface WalkStep {
  /** the robot's cell after this step */
  cell: number;
  /** walls discovered on arriving here */
  discovered: number[];
  /** expansions spent replanning here (0 if no replanning was needed) */
  work: number;
  /** D* Lite only: k_m after this step */
  km?: number;
  /** length of Walk.touched after this step */
  touchedUntil: number;
}

export interface Walk {
  /** the cells the robot stood on, from start; steps[0] is the start */
  steps: WalkStep[];
  reached: boolean;
  /** length of the walk (sum of step costs) */
  walked: number;
  /** total expansions: the first plan plus every replanning */
  work: number;
  /** how many times the robot replanned after the first plan */
  replans: number;
  /** the robot's believed walls at the end */
  belief: Uint8Array;
  /** D* Lite: all cells it popped over the walk; A*: all cells it expanded over the walk (with repeats) */
  touched: number[];
}

class DStar {
  readonly n: number;
  readonly g: Float64Array;
  readonly rhs: Float64Array;
  private readonly inQueue: Uint8Array;
  private readonly qk1: Float64Array;
  private readonly qk2: Float64Array;
  private readonly heap = new MinHeap<Entry>(cmp);
  km = 0;
  robot: number;
  pops = 0;
  touched: number[] = [];

  constructor(
    readonly map: GridMap,
    readonly belief: Uint8Array,
  ) {
    this.n = map.w * map.h;
    this.g = new Float64Array(this.n).fill(Infinity);
    this.rhs = new Float64Array(this.n).fill(Infinity);
    this.inQueue = new Uint8Array(this.n);
    this.qk1 = new Float64Array(this.n);
    this.qk2 = new Float64Array(this.n);
    this.robot = map.start;
    this.rhs[map.goal] = 0;
    this.enqueue(map.goal);
  }
  nb(s: number) {
    return moves(this.map.w, this.map.h, this.belief, s);
  }
  key(s: number): [number, number] {
    const m = Math.min(this.g[s], this.rhs[s]);
    return [q(m + octile(this.map, this.robot, s) + this.km), q(m)];
  }
  private enqueue(s: number, k = this.key(s)) {
    this.inQueue[s] = 1;
    this.qk1[s] = k[0];
    this.qk2[s] = k[1];
    this.heap.push({ i: s, k1: k[0], k2: k[1] });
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
    if (u !== this.map.goal) {
      let best = Infinity;
      for (const [s, c] of this.nb(u)) best = Math.min(best, c + this.g[s]);
      this.rhs[u] = this.belief[u] ? Infinity : best;
    }
    this.inQueue[u] = 0;
    if (!same(this.g[u], this.rhs[u])) this.enqueue(u);
  }
  computeShortestPath() {
    const start = this.robot;
    for (;;) {
      const e = this.top();
      const [sk1, sk2] = this.key(start);
      const below = e ? less(e.k1, e.k2, sk1, sk2) : false;
      if (!below && same(this.rhs[start], this.g[start])) break;
      if (!e) break;
      const u = e.i;
      const kNew = this.key(u);
      if (less(e.k1, e.k2, kNew[0], kNew[1])) {
        // its key has grown since it was queued (k_m or h changed): put it back, no expansion
        this.heap.pop();
        this.enqueue(u, kNew);
        continue;
      }
      this.heap.pop();
      this.inQueue[u] = 0;
      this.pops++;
      this.touched.push(u);
      if (this.g[u] > this.rhs[u]) {
        this.g[u] = this.rhs[u];
        for (const [s] of this.nb(u)) this.updateVertex(s);
      } else {
        this.g[u] = Infinity;
        for (const [s] of this.nb(u)) this.updateVertex(s);
        this.updateVertex(u);
      }
    }
  }
  /** After walls are added to the belief: refresh each wall and its neighbours. */
  addWalls(cells: number[]) {
    const { w, h } = this.map;
    const touched = new Set<number>();
    for (const c of cells) {
      this.belief[c] = 1;
      const x = c % w;
      const y = Math.floor(c / w);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) if (x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h) touched.add((y + dy) * w + x + dx);
    }
    for (const s of [...touched].sort((a, b) => a - b)) this.updateVertex(s);
  }
  /** The next cell: the neighbour minimising c + g; ties go to a diagonal step first ("diagonal") or straight to the lower index ("index"). */
  next(tie: DstarTie = "diagonal"): number {
    let best = Infinity;
    let arg = -1;
    let bestC = 0;
    for (const [s, c] of this.nb(this.robot)) {
      const v = c + this.g[s];
      if (v < best - EPS || (tie === "diagonal" && Math.abs(v - best) <= EPS && c > bestC)) [best, arg, bestC] = [v, s, c];
    }
    return arg;
  }
}

const stepCost = (w: number, a: number, b: number) => ((a % w) !== (b % w) && Math.floor(a / w) !== Math.floor(b / w) ? SQRT2 : 1);

/** The robot with D* Lite. maxSteps guards against mistakes; a correct run needs far fewer. */
export function dstarWalk(map: GridMap, radius: number, tie: DstarTie = "diagonal"): Walk {
  const belief = new Uint8Array(map.w * map.h);
  const seen = sense(map, belief, map.start, radius);
  for (const c of seen) belief[c] = 1;
  const d = new DStar(map, belief);
  d.computeShortestPath();
  const steps: WalkStep[] = [{ cell: map.start, discovered: seen, work: d.pops, km: 0, touchedUntil: d.touched.length }];
  let last = map.start;
  let walked = 0;
  let replans = 0;
  for (let guard = 0; d.robot !== map.goal && guard < 4 * map.w * map.h; guard++) {
    if (d.g[d.robot] === Infinity) break;
    const nxt = d.next(tie);
    if (nxt < 0) break;
    walked += stepCost(map.w, d.robot, nxt);
    d.robot = nxt;
    const found = sense(map, belief, nxt, radius);
    const before = d.pops;
    if (found.length) {
      d.km += octile(map, last, nxt);
      last = nxt;
      d.addWalls(found);
      d.computeShortestPath();
      replans++;
    }
    steps.push({ cell: nxt, discovered: found, work: d.pops - before, km: d.km, touchedUntil: d.touched.length });
  }
  return { steps, reached: d.robot === map.goal, walked, work: d.pops, replans, belief, touched: d.touched };
}

/** The robot that replans with A* from its cell whenever the rest of its plan runs into a newly found wall. */
export function astarWalk(map: GridMap, radius: number): Walk {
  const belief = new Uint8Array(map.w * map.h);
  const seen = sense(map, belief, map.start, radius);
  for (const c of seen) belief[c] = 1;
  const touched: number[] = [];
  const plan = (from: number) => {
    const r = astarGrid({ ...map, blocked: belief, start: from });
    touched.push(...r.order);
    return r;
  };
  let r = plan(map.start);
  let work = r.expanded;
  const steps: WalkStep[] = [{ cell: map.start, discovered: seen, work: r.expanded, touchedUntil: touched.length }];
  let path = r.path;
  let k = 0;
  let cur = map.start;
  let walked = 0;
  let replans = 0;
  const legal = (a: number, b: number) => moves(map.w, map.h, belief, a).some(([s]) => s === b);
  for (let guard = 0; cur !== map.goal && guard < 4 * map.w * map.h; guard++) {
    if (r.cost === Infinity) break;
    const nxt = path[k + 1];
    walked += stepCost(map.w, cur, nxt);
    cur = nxt;
    k++;
    const found = sense(map, belief, cur, radius);
    for (const c of found) belief[c] = 1;
    let spent = 0;
    if (found.length && path.slice(k).some((c, j) => j + k + 1 < path.length && !legal(c, path[j + k + 1]))) {
      r = plan(cur);
      spent = r.expanded;
      work += spent;
      path = r.path;
      k = 0;
      replans++;
    }
    steps.push({ cell: cur, discovered: found, work: spent, touchedUntil: touched.length });
  }
  return { steps, reached: cur === map.goal, walked, work, replans, belief, touched };
}

export interface DstarRow {
  density: number;
  radius: number;
  /** maps (of JPS_MAPS) whose goal is reachable on the true map; only these are averaged */
  reachable: number;
  /** mean expansions over the whole walk */
  dstar: number;
  astar: number;
  /** mean replans after the first plan */
  dstarReplans: number;
  astarReplans: number;
  /** mean walk length, and the mean optimal cost with the walls known in advance */
  dstarWalked: number;
  astarWalked: number;
  optimal: number;
  /** maps where D* Lite needed fewer expansions in total */
  dstarCheaper: number;
  /** maps where the two walks had different lengths */
  walkDiffers: number;
  /** maps where a robot failed to reach a reachable goal (must be 0) */
  failed: number;
}

export function dstarRow(di: number, ri: number, maps = JPS_MAPS, tie: DstarTie = "diagonal"): DstarRow {
  const radius = DSTAR_RADII[ri];
  const row: DstarRow = { density: JPS_DENSITIES[di], radius, reachable: 0, dstar: 0, astar: 0, dstarReplans: 0, astarReplans: 0, dstarWalked: 0, astarWalked: 0, optimal: 0, dstarCheaper: 0, walkDiffers: 0, failed: 0 };
  for (let m = 0; m < maps; m++) {
    const map = randomMap(di, m);
    const opt = astarGrid(map).cost;
    if (opt === Infinity) continue;
    row.reachable++;
    const d = dstarWalk(map, radius, tie);
    const a = astarWalk(map, radius);
    if (!d.reached || !a.reached) row.failed++;
    row.dstar += d.work;
    row.astar += a.work;
    row.dstarReplans += d.replans;
    row.astarReplans += a.replans;
    row.dstarWalked += d.walked;
    row.astarWalked += a.walked;
    row.optimal += opt;
    if (d.work < a.work) row.dstarCheaper++;
    if (!same(d.walked, a.walked)) row.walkDiffers++;
  }
  const n = row.reachable || 1;
  for (const k of ["dstar", "astar", "dstarReplans", "astarReplans", "dstarWalked", "astarWalked", "optimal"] as const) row[k] /= n;
  return row;
}
