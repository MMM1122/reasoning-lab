/**
 * Fringe search (Björnsson, Enzenberger, Holte and Schaeffer, 2005) on the 8-connected grids of jps.ts, against A*
 * and against IDA* with a transposition table.
 *
 * Fringe search keeps IDA*'s f threshold but never restarts from the start. It holds one list, the fringe, and a cache
 * of each cell's best g and parent. A pass walks the list from the front: a cell with f = g + h above the threshold is
 * left where it is ("later") and its f is remembered; a cell within the threshold ("now") is expanded, removed, and its
 * children with a better g are (re)inserted right after it, so the same pass reaches them next, depth-first. When the
 * pass reaches the end of the list, the threshold rises to the smallest f that was skipped. The goal is accepted when
 * a pass reaches it within the threshold; since the threshold never exceeds the optimal cost (as in IDA*), its g is
 * optimal. There is no priority queue: each list operation is constant time, but cells are visited once per pass and a
 * cell first reached by a worse route is expanded again when a better one turns up.
 *
 * IDA* here is depth-first from the start in each iteration, pruning a cell whose g is no better than the best g
 * seen for it in the same iteration (a transposition table), and otherwise just like fringe search's thresholds.
 * A* breaks ties by smaller f, then larger g, then the lower index, and counts its heap comparisons.
 *
 * Children are generated in the order moves() lists them (row by row from the top left).
 */
import { MinHeap } from "./heap";
import { moves } from "./biAstar";
import { octile, randomMap, type GridMap, JPS_DENSITIES, JPS_MAPS } from "./jps";

const EPS = 1e-9;

export interface FringePass {
  /** threshold used in this pass */
  limit: number;
  /** cells expanded up to the end of this pass */
  expandedSoFar: number;
  /** the fringe at the end of the pass (all "later"), in list order */
  fringe: number[];
  /** cells visited (looked at) in this pass */
  visits: number;
}

export interface FringeResult {
  cost: number;
  path: number[];
  /** expansions, counting a cell again each time it is re-expanded */
  expanded: number;
  /** distinct cells expanded */
  distinct: number;
  /** list visits over all passes */
  visits: number;
  passes: FringePass[];
  /** expansion order (with repeats) */
  order: number[];
}

export function fringeSearch(map: GridMap, start = map.start, goal = map.goal): FringeResult {
  const N = map.w * map.h;
  const h = (i: number) => octile(map, i, goal);
  const g = new Float64Array(N).fill(Infinity);
  const parent = new Int32Array(N).fill(-1);
  // doubly linked list over cells; head/tail sentinels
  const next = new Int32Array(N + 2).fill(-1);
  const prev = new Int32Array(N + 2).fill(-1);
  const inList = new Uint8Array(N);
  const HEAD = N;
  const TAIL = N + 1;
  next[HEAD] = TAIL;
  prev[TAIL] = HEAD;
  const insertAfter = (a: number, x: number) => {
    const b = next[a];
    next[a] = x;
    prev[x] = a;
    next[x] = b;
    prev[b] = x;
    inList[x] = 1;
  };
  const remove = (x: number) => {
    next[prev[x]] = next[x];
    prev[next[x]] = prev[x];
    inList[x] = 0;
  };
  g[start] = 0;
  insertAfter(HEAD, start);
  let limit = h(start);
  const order: number[] = [];
  const everExpanded = new Uint8Array(N);
  const passes: FringePass[] = [];
  let visits = 0;
  for (;;) {
    let fmin = Infinity;
    let passVisits = 0;
    let n = next[HEAD];
    while (n !== TAIL) {
      passVisits++;
      const f = g[n] + h(n);
      if (f > limit + EPS) {
        if (f < fmin) fmin = f;
        n = next[n];
        continue;
      }
      if (n === goal) {
        // counted as an expansion, as A* counts popping the goal
        order.push(n);
        everExpanded[n] = 1;
        visits += passVisits;
        passes.push({ limit, expandedSoFar: order.length, fringe: listCells(), visits: passVisits });
        const path = [goal];
        while (path[0] !== start) path.unshift(parent[path[0]]);
        return { cost: g[goal], path, expanded: order.length, distinct: everExpanded.reduce((a, b) => a + b, 0), visits, passes, order };
      }
      order.push(n);
      everExpanded[n] = 1;
      // insert children in reverse so they end up in generation order right after n
      const kids = moves(map, n);
      for (let k = kids.length - 1; k >= 0; k--) {
        const [j, c] = kids[k];
        const ng = g[n] + c;
        if (ng >= g[j] - EPS) continue;
        if (inList[j]) remove(j);
        g[j] = ng;
        parent[j] = n;
        insertAfter(n, j);
      }
      const after = next[n];
      remove(n);
      n = after;
    }
    visits += passVisits;
    passes.push({ limit, expandedSoFar: order.length, fringe: listCells(), visits: passVisits });
    if (fmin === Infinity) return { cost: Infinity, path: [], expanded: order.length, distinct: everExpanded.reduce((a, b) => a + b, 0), visits, passes, order };
    limit = fmin;
  }
  function listCells(): number[] {
    const out: number[] = [];
    for (let x = next[HEAD]; x !== TAIL; x = next[x]) out.push(x);
    return out;
  }
}

export interface AstarCount {
  cost: number;
  expanded: number;
  /** comparisons made by the heap */
  comparisons: number;
  order: number[];
}

export function astarCounted(map: GridMap, start = map.start, goal = map.goal): AstarCount {
  const N = map.w * map.h;
  let comparisons = 0;
  const heap = new MinHeap<{ i: number; f: number; g: number }>((a, b) => {
    comparisons++;
    return a.f - b.f || b.g - a.g || a.i - b.i;
  });
  const g = new Float64Array(N).fill(Infinity);
  const closed = new Uint8Array(N);
  const order: number[] = [];
  g[start] = 0;
  heap.push({ i: start, f: octile(map, start, goal), g: 0 });
  while (heap.size) {
    const e = heap.pop()!;
    if (closed[e.i] || e.g > g[e.i] + EPS) continue;
    closed[e.i] = 1;
    order.push(e.i);
    if (e.i === goal) return { cost: g[goal], expanded: order.length, comparisons, order };
    for (const [j, c] of moves(map, e.i)) {
      const ng = g[e.i] + c;
      if (ng < g[j] - EPS && !closed[j]) {
        g[j] = ng;
        heap.push({ i: j, f: ng + octile(map, j, goal), g: ng });
      }
    }
  }
  return { cost: Infinity, expanded: order.length, comparisons, order };
}

export const IDA_BUDGET = 2_000_000;

export interface IdaResult {
  cost: number;
  iterations: number;
  expanded: number;
  /** true if the expansion budget ran out first */
  capped: boolean;
}

/** IDA* with a per-iteration transposition table (prune when g is no better than the best g seen this iteration). */
export function idaTable(map: GridMap, budget = IDA_BUDGET, start = map.start, goal = map.goal): IdaResult {
  const N = map.w * map.h;
  const h = (i: number) => octile(map, i, goal);
  const best = new Float64Array(N);
  let limit = h(start);
  let expanded = 0;
  let iterations = 0;
  for (;;) {
    iterations++;
    best.fill(Infinity);
    let fmin = Infinity;
    let found = Infinity;
    // explicit stack of [cell, g, next child index]
    const stack: [number, number, number][] = [[start, 0, -1]];
    best[start] = 0;
    while (stack.length) {
      const top = stack[stack.length - 1];
      const [n, gn] = top;
      if (top[2] === -1) {
        const f = gn + h(n);
        if (f > limit + EPS) {
          if (f < fmin) fmin = f;
          stack.pop();
          continue;
        }
        if (n === goal) {
          found = gn;
          expanded++; // counted like A*'s pop of the goal
          break;
        }
        expanded++;
        if (expanded > budget) return { cost: Infinity, iterations, expanded, capped: true };
        top[2] = 0;
      }
      const kids = moves(map, n);
      if (top[2] >= kids.length) {
        stack.pop();
        continue;
      }
      const [j, c] = kids[top[2]++];
      const ng = gn + c;
      if (ng >= best[j] - EPS) continue;
      best[j] = ng;
      stack.push([j, ng, -1]);
    }
    if (found < Infinity) return { cost: found, iterations, expanded, capped: false };
    if (fmin === Infinity) return { cost: Infinity, iterations, expanded, capped: false };
    limit = fmin;
  }
}

export interface FringeRow {
  density: number;
  reachable: number;
  astar: number;
  comparisons: number;
  fringeExpanded: number;
  fringeDistinct: number;
  /** total re-expansions (expansions minus distinct cells) over all maps */
  reexpanded: number;
  fringeVisits: number;
  passes: number;
  ida: number;
  idaIterations: number;
  idaCapped: number;
  /** maps where fringe search expanded more cells (with repeats) than A* */
  fringeMore: number;
  costMismatch: number;
}

export function fringeRow(di: number, maps = JPS_MAPS, budget = IDA_BUDGET): FringeRow {
  const row: FringeRow = { density: JPS_DENSITIES[di], reachable: 0, astar: 0, comparisons: 0, fringeExpanded: 0, fringeDistinct: 0, reexpanded: 0, fringeVisits: 0, passes: 0, ida: 0, idaIterations: 0, idaCapped: 0, fringeMore: 0, costMismatch: 0 };
  for (let m = 0; m < maps; m++) {
    const map = randomMap(di, m);
    const a = astarCounted(map);
    if (a.cost === Infinity) continue;
    row.reachable++;
    const f = fringeSearch(map);
    const i = idaTable(map, budget);
    row.astar += a.expanded;
    row.comparisons += a.comparisons;
    row.fringeExpanded += f.expanded;
    row.fringeDistinct += f.distinct;
    row.reexpanded += f.expanded - f.distinct;
    row.fringeVisits += f.visits;
    row.passes += f.passes.length;
    row.ida += i.expanded;
    row.idaIterations += i.iterations;
    if (i.capped) row.idaCapped++;
    if (f.expanded > a.expanded) row.fringeMore++;
    if (Math.abs(f.cost - a.cost) > EPS) row.costMismatch++;
    if (!i.capped && Math.abs(i.cost - a.cost) > EPS) row.costMismatch++;
  }
  const n = row.reachable || 1;
  for (const k of ["astar", "comparisons", "fringeExpanded", "fringeDistinct", "fringeVisits", "passes", "ida", "idaIterations"] as const) row[k] /= n;
  return row;
}
