/**
 * Anytime Repairing A* (ARA*; Likhachev, Gordon and Thrun, NIPS 2003) on the same 8-connected grids as jump point
 * search (jps.ts): straight steps cost 1, diagonal steps √2, no corner cutting, octile heuristic h.
 *
 * ARA* runs a series of weighted A* searches with priority fvalue(s) = g(s) + ε·h(s) and a falling weight ε. Each
 * search (ImprovePath) expands a state at most once; when a cheaper route reaches a state that was already expanded
 * in this search, the state is not reopened but put on a list INCONS. The search stops as soon as g(goal) is no
 * larger than the smallest fvalue on the open list. Then ARA* reports the path and a bound
 *   ε' = min(ε, g(goal) / min over OPEN ∪ INCONS of (g(s) + h(s))),
 * which guarantees cost ≤ ε'·(optimal cost). For the next search it lowers ε, moves INCONS back onto the open list,
 * re-sorts the open list under the new weight and clears CLOSED, but keeps every g value and parent pointer: states
 * whose g did not change are not searched again. It stops once ε' reaches 1 (the path is proved optimal).
 *
 * The comparison restarts the same weighted search from scratch for each weight, reporting the same bound, and plain
 * A* (one search with ε = 1). All three share the tie-break: smaller fvalue, then larger g, then lower cell index.
 */
import { MinHeap } from "./heap";
import { astarGrid, octile, randomMap, type GridMap, JPS_DENSITIES, JPS_MAPS } from "./jps";

export const ARA_WEIGHTS = [2, 1.5, 1.25, 1.1, 1];
/** expansions after which the table asks whether a path is available yet */
export const ARA_BUDGET = 100;
const SQRT2 = Math.SQRT2;
const EPS = 1e-9;

export interface AraPass {
  weight: number;
  /** expansions in this pass, and in this and all earlier passes of the same method */
  expanded: number;
  cumulative: number;
  /** g(goal) at the end of the pass (Infinity if not reached) */
  cost: number;
  /** ε' = min(ε, g(goal) / min over OPEN ∪ INCONS of g + h), at least 1 */
  bound: number;
  /** cells expanded in this pass, in order */
  order: number[];
  /** the path by parent pointers at the end of the pass */
  path: number[];
  /** cells on the open list at the start of the pass (the start cell, or the carried-over open list plus INCONS) */
  seeded: number;
  /** size of INCONS at the end of the pass */
  incons: number;
}

interface Entry {
  i: number;
  f: number;
  g: number;
}
const cmp = (a: Entry, b: Entry) => a.f - b.f || b.g - a.g || a.i - b.i;

class Search {
  readonly n: number;
  readonly g: Float64Array;
  readonly parent: Int32Array;
  readonly h: Float64Array;
  closed: Uint8Array;
  readonly inOpen: Uint8Array;
  readonly inIncons: Uint8Array;
  incons: number[] = [];
  heap: MinHeap<Entry> = new MinHeap<Entry>(cmp);
  eps = 1;
  constructor(readonly map: GridMap) {
    this.n = map.w * map.h;
    this.g = new Float64Array(this.n).fill(Infinity);
    this.parent = new Int32Array(this.n).fill(-1);
    this.h = new Float64Array(this.n);
    for (let i = 0; i < this.n; i++) this.h[i] = octile(map, i, map.goal);
    this.closed = new Uint8Array(this.n);
    this.inOpen = new Uint8Array(this.n);
    this.inIncons = new Uint8Array(this.n);
    this.g[map.start] = 0;
    this.inOpen[map.start] = 1;
  }
  free(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.map.w && y < this.map.h && !this.map.blocked[y * this.map.w + x];
  }
  /** Set the weight, move INCONS onto the open list, rebuild the open list's order and clear CLOSED. Returns the open list's size. */
  reseed(eps: number): number {
    this.eps = eps;
    for (const i of this.incons) {
      this.inIncons[i] = 0;
      this.inOpen[i] = 1;
    }
    this.incons = [];
    this.closed = new Uint8Array(this.n);
    this.heap = new MinHeap<Entry>(cmp);
    let size = 0;
    for (let i = 0; i < this.n; i++)
      if (this.inOpen[i]) {
        this.heap.push({ i, f: this.g[i] + eps * this.h[i], g: this.g[i] });
        size++;
      }
    return size;
  }
  /** ImprovePath: expand by fvalue until g(goal) ≤ the smallest fvalue on the open list. */
  improve(order: number[]) {
    const { map, g, h } = this;
    const goal = map.goal;
    while (this.heap.size) {
      const top = this.heap.peek()!;
      if (!this.inOpen[top.i] || top.g !== g[top.i]) {
        this.heap.pop();
        continue;
      }
      if (g[goal] <= top.f + EPS) break;
      this.heap.pop();
      const s = top.i;
      this.inOpen[s] = 0;
      this.closed[s] = 1;
      order.push(s);
      const x = s % map.w;
      const y = Math.floor(s / map.w);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          if (!this.free(x + dx, y + dy)) continue;
          if (dx && dy && !(this.free(x + dx, y) && this.free(x, y + dy))) continue;
          const j = (y + dy) * map.w + x + dx;
          const ng = g[s] + (dx && dy ? SQRT2 : 1);
          if (ng < g[j] - EPS) {
            g[j] = ng;
            this.parent[j] = s;
            if (!this.closed[j]) {
              this.inOpen[j] = 1;
              this.heap.push({ i: j, f: ng + this.eps * h[j], g: ng });
            } else if (!this.inIncons[j]) {
              this.inIncons[j] = 1;
              this.incons.push(j);
            }
          }
        }
    }
  }
  bound(): number {
    const cost = this.g[this.map.goal];
    if (cost === Infinity) return Infinity;
    let lo = Infinity;
    for (let i = 0; i < this.n; i++) if (this.inOpen[i] || this.inIncons[i]) lo = Math.min(lo, this.g[i] + this.h[i]);
    return Math.max(1, Math.min(this.eps, lo === Infinity ? 1 : cost / lo));
  }
  path(): number[] {
    if (this.g[this.map.goal] === Infinity) return [];
    const p: number[] = [];
    for (let i = this.map.goal; i !== -1; i = this.parent[i]) p.push(i);
    return p.reverse();
  }
}

const proved = (b: number) => b <= 1 + EPS;

/** ARA*: one search object kept across the weights; stops after the pass whose bound is 1. */
export function araStar(map: GridMap, weights = ARA_WEIGHTS): AraPass[] {
  const s = new Search(map);
  const passes: AraPass[] = [];
  let cumulative = 0;
  for (const w of weights) {
    const seeded = s.reseed(w);
    const order: number[] = [];
    s.improve(order);
    cumulative += order.length;
    const bound = s.bound();
    passes.push({ weight: w, expanded: order.length, cumulative, cost: s.g[map.goal], bound, order, path: s.path(), seeded, incons: s.incons.length });
    if (proved(bound) || bound === Infinity) break;
  }
  return passes;
}

/** The same weighted search started from scratch for each weight; also stops once a pass proves its path optimal. */
export function restartedWeighted(map: GridMap, weights = ARA_WEIGHTS): AraPass[] {
  const passes: AraPass[] = [];
  let cumulative = 0;
  for (const w of weights) {
    const s = new Search(map);
    const seeded = s.reseed(w);
    const order: number[] = [];
    s.improve(order);
    cumulative += order.length;
    const bound = s.bound();
    passes.push({ weight: w, expanded: order.length, cumulative, cost: s.g[map.goal], bound, order, path: s.path(), seeded, incons: s.incons.length });
    if (proved(bound) || bound === Infinity) break;
  }
  return passes;
}

/** Plain A*: one search with weight 1. */
export const plainAstar = (map: GridMap) => restartedWeighted(map, [1])[0];

/** Best path cost a method has finished within a budget of expansions (Infinity if no pass has finished). */
export function costWithin(passes: AraPass[], budget: number): number {
  let best = Infinity;
  for (const p of passes) if (p.cumulative <= budget) best = Math.min(best, p.cost);
  return best;
}

export interface AraRow {
  density: number;
  /** maps (of JPS_MAPS) with a path */
  reachable: number;
  /** mean expansions until the path is proved optimal, over maps with a path */
  plain: number;
  ara: number;
  restarted: number;
  /** maps where ARA* needed fewer expansions in total than plain A* */
  araBelowPlain: number;
  /** maps where restarting needed fewer than ARA* */
  restartBelowAra: number;
  /** first pass (weight ARA_WEIGHTS[0]): mean cost / optimal cost, and mean reported bound */
  firstRatio: number;
  firstBound: number;
  /** maps with a path found within ARA_BUDGET expansions: by ARA* (its first pass, shared with restarting) and by plain A* */
  araByBudget: number;
  plainByBudget: number;
  /** maps where a restarted pass found a costlier path than the pass before it */
  restartWorse: number;
  /** checks: passes whose cost exceeds bound × optimal, and maps where a final cost is not optimal (both must be 0) */
  boundViolations: number;
  costMismatch: number;
}

export function araRow(di: number, maps = JPS_MAPS): AraRow {
  const row: AraRow = { density: JPS_DENSITIES[di], reachable: 0, plain: 0, ara: 0, restarted: 0, araBelowPlain: 0, restartBelowAra: 0, firstRatio: 0, firstBound: 0, araByBudget: 0, plainByBudget: 0, restartWorse: 0, boundViolations: 0, costMismatch: 0 };
  for (let m = 0; m < maps; m++) {
    const map = randomMap(di, m);
    const opt = astarGrid(map).cost;
    if (opt === Infinity) continue;
    row.reachable++;
    const a = araStar(map);
    const r = restartedWeighted(map);
    const p = plainAstar(map);
    const la = a[a.length - 1].cumulative;
    const lr = r[r.length - 1].cumulative;
    row.plain += p.expanded;
    row.ara += la;
    row.restarted += lr;
    if (la < p.expanded) row.araBelowPlain++;
    if (lr < la) row.restartBelowAra++;
    row.firstRatio += a[0].cost / opt;
    row.firstBound += a[0].bound;
    if (costWithin(a, ARA_BUDGET) < Infinity) row.araByBudget++;
    if (p.expanded <= ARA_BUDGET) row.plainByBudget++;
    if (r.some((x, k) => k > 0 && x.cost > r[k - 1].cost + EPS)) row.restartWorse++;
    for (const x of [...a, ...r]) if (x.cost > x.bound * opt + EPS) row.boundViolations++;
    for (const c of [a[a.length - 1].cost, r[r.length - 1].cost, p.cost]) if (Math.abs(c - opt) > EPS) row.costMismatch++;
  }
  const n = row.reachable || 1;
  for (const k of ["plain", "ara", "restarted", "firstRatio", "firstBound"] as const) row[k] /= n;
  return row;
}
