import { actionCost, astarPlan, planCost, type PlanningProblem, type StripsAction } from "./planning";
import { MinHeap } from "./heap";

/**
 * Merge-and-shrink: an abstraction heuristic built bottom-up instead of chosen as a pattern.
 *
 * 1. Start from one tiny transition system per fact f (its "atomic projection"): two states, f false (0) and f true
 *    (1). Every action is a label; an action that needs f runs only from 1, one that adds f leads to 1, one that
 *    deletes f leads to 0, and an action that does not mention f loops on both states.
 * 2. Merge: the synchronised product of two systems has a state for every pair, and a transition labelled a
 *    wherever both components have one labelled a. Merging every atomic projection rebuilds the real state space.
 * 3. Shrink: before a product would exceed the bound N, combine abstract states. Combining states only adds paths,
 *    so abstract goal distances can only fall: the heuristic stays admissible. Combining states with the same goal
 *    distance h keeps every h exactly. Within that, blocks are split again by bisimulation (two states stay together
 *    only if, for every label, they lead into the same blocks) while the bound allows; a bisimulation keeps every h
 *    exact through all later merges too. Only when the distinct h values alone exceed N are neighbouring h values
 *    combined, which loses information.
 * 4. States that cannot reach an abstract goal are dead ends in the real problem too and are pruned (h = ∞);
 *    states unreachable from the abstract initial state are dropped.
 *
 * The final system's goal distances form the table; a real state is mapped into it through the recorded merge
 * steps. With an unlimited bound nothing is shrunk and h equals the true cost h* on every reachable state.
 */

/** A transition system over the problem's actions. labels[l] = flat [from, to, from, to, …], or null = a self-loop everywhere. */
interface TS {
  n: number;
  labels: (Int32Array | null)[];
  goal: Uint8Array;
  init: number;
}

const UNREACHED = -1;
/** a hard ceiling on any product, so "no bound" cannot exhaust memory */
export const MAX_PRODUCT = 50000;
const DEAD = -2;

export interface MasStep {
  fact: string;
  /** abstract states before the merge (after shrinking to make room) */
  before: number;
  /** size of the product */
  product: number;
  /** states after pruning (and, for the last step, the final shrink) */
  after: number;
  /**
   * how the step shrank: none; bisim = a bisimulation that fits the bound (keeps every h, now and after later
   * merges); h = equal-h blocks only partly refined (keeps h now, may lose some later); lossy = different h combined
   */
  shrink: "none" | "bisim" | "h" | "lossy";
}

export interface MasAbstraction {
  bound: number;
  order: string[];
  steps: MasStep[];
  first: string;
  /** per step, a table from (index · 2 + bit) to the next index (or UNREACHED / DEAD) */
  tables: Int32Array[];
  h: Float64Array;
  hInit: number;
  /** the largest system held at any point */
  peak: number;
  /** true when some shrink step had to combine different h values */
  lossy: boolean;
  /** facts that appear in no precondition and no goal, so they were left out */
  irrelevant: string[];
}

function atomic(problem: PlanningProblem, f: string, initSet: Set<string>, goalSet: Set<string>): TS {
  const labels = problem.actions.map((a) => {
    const pre = a.pre.includes(f),
      add = a.add.includes(f),
      del = a.del.includes(f);
    if (!pre && !add && !del) return null;
    // STRIPS applies deletes, then adds: an action that both adds and deletes f leaves it true
    const to = add ? 1 : del ? 0 : 1;
    return pre ? Int32Array.of(1, to) : Int32Array.of(0, to, 1, to);
  });
  return { n: 2, labels, goal: goalSet.has(f) ? Uint8Array.of(0, 1) : Uint8Array.of(1, 1), init: initSet.has(f) ? 1 : 0 };
}

function product(A: TS, B: TS): TS {
  const n = A.n * B.n;
  const idx = (a: number, b: number) => a * B.n + b;
  const labels = A.labels.map((ta, l) => {
    const tb = B.labels[l];
    if (!ta && !tb) return null;
    const out: number[] = [];
    if (!ta) {
      for (let a = 0; a < A.n; a++) for (let j = 0; j < tb!.length; j += 2) out.push(idx(a, tb![j]), idx(a, tb![j + 1]));
    } else if (!tb) {
      for (let i = 0; i < ta.length; i += 2) for (let b = 0; b < B.n; b++) out.push(idx(ta[i], b), idx(ta[i + 1], b));
    } else {
      for (let i = 0; i < ta.length; i += 2) for (let j = 0; j < tb.length; j += 2) out.push(idx(ta[i], tb[j]), idx(ta[i + 1], tb[j + 1]));
    }
    return Int32Array.from(out);
  });
  const goal = new Uint8Array(n);
  for (let a = 0; a < A.n; a++) for (let b = 0; b < B.n; b++) goal[idx(a, b)] = A.goal[a] & B.goal[b];
  return { n, labels, goal, init: idx(A.init, B.init) };
}

function dijkstra(n: number, edges: number[][], sources: number[]): Float64Array {
  const d = new Float64Array(n).fill(Infinity);
  const heap = new MinHeap<[number, number]>((a, b) => a[0] - b[0]);
  for (const s of sources) {
    d[s] = 0;
    heap.push([0, s]);
  }
  while (heap.size) {
    const [ds, s] = heap.pop()!;
    if (ds > d[s]) continue;
    const e = edges[s];
    for (let i = 0; i < e.length; i += 2) {
      const nd = ds + e[i + 1];
      if (nd < d[e[i]]) {
        d[e[i]] = nd;
        heap.push([nd, e[i]]);
      }
    }
  }
  return d;
}

/** Forward distances from the initial state and backward distances to the goal states. */
function distances(T: TS, costs: number[]): { g: Float64Array; h: Float64Array } {
  const fwd: number[][] = Array.from({ length: T.n }, () => []);
  const bwd: number[][] = Array.from({ length: T.n }, () => []);
  T.labels.forEach((tr, l) => {
    if (!tr) return;
    for (let i = 0; i < tr.length; i += 2) {
      if (tr[i] === tr[i + 1]) continue;
      fwd[tr[i]].push(tr[i + 1], costs[l]);
      bwd[tr[i + 1]].push(tr[i], costs[l]);
    }
  });
  const goals: number[] = [];
  for (let s = 0; s < T.n; s++) if (T.goal[s]) goals.push(s);
  return { g: dijkstra(T.n, fwd, [T.init]), h: dijkstra(T.n, bwd, goals) };
}

/** Prune, then shrink to at most `bound` states. Returns the new system and the map old → new (or UNREACHED / DEAD). */
function shrink(T: TS, costs: number[], bound: number): { ts: TS; map: Int32Array; how: MasStep["shrink"] } {
  const { g, h } = distances(T, costs);
  const map = new Int32Array(T.n);
  const live: number[] = [];
  for (let s = 0; s < T.n; s++) {
    if (g[s] === Infinity) map[s] = UNREACHED;
    else if (h[s] === Infinity) map[s] = DEAD;
    else live.push(s);
  }
  let how: MasStep["shrink"] = "none";
  if (live.length <= bound) live.forEach((s, i) => (map[s] = i));
  else {
    const hs = [...new Set(live.map((s) => h[s]))].sort((a, b) => a - b);
    if (hs.length > bound) {
      // combine runs of neighbouring h values into `bound` groups: the group's distance is its smallest h
      how = "lossy";
      const group = new Map<number, number>();
      hs.forEach((v, i) => group.set(v, Math.floor((i * bound) / hs.length)));
      for (const s of live) map[s] = group.get(h[s])!;
    } else {
      // start from one block per h value (exact), then split blocks by bisimulation while the bound allows
      const block = new Int32Array(T.n).fill(-1);
      const hIndex = new Map(hs.map((v, i) => [v, i]));
      for (const s of live) block[s] = hIndex.get(h[s])!;
      let count = hs.length;
      const out: number[][] = Array.from({ length: T.n }, () => []);
      T.labels.forEach((tr, l) => {
        if (!tr) return;
        for (let i = 0; i < tr.length; i += 2) if (block[tr[i]] >= 0 && block[tr[i + 1]] >= 0) out[tr[i]].push(l, tr[i + 1]);
      });
      how = "bisim";
      for (let changed = true; changed; ) {
        changed = false;
        const sig = (s: number) => {
          const e = out[s];
          const parts: string[] = [];
          for (let i = 0; i < e.length; i += 2) parts.push(`${e[i]}>${block[e[i + 1]]}`);
          return [...new Set(parts)].sort().join(",");
        };
        const members = new Map<number, number[]>();
        for (const s of live) (members.get(block[s]) ?? members.set(block[s], []).get(block[s])!).push(s);
        const next = Int32Array.from(block);
        for (const [, ms] of [...members].sort((a, b) => a[0] - b[0])) {
          const groups = new Map<string, number[]>();
          for (const s of ms) {
            const k = sig(s);
            (groups.get(k) ?? groups.set(k, []).get(k)!).push(s);
          }
          if (groups.size === 1) continue;
          if (count + groups.size - 1 > bound) {
            how = "h";
            continue;
          }
          let first = true;
          for (const g of groups.values()) {
            if (first) {
              first = false;
              continue;
            }
            for (const s of g) next[s] = count;
            count++;
          }
          changed = true;
        }
        block.set(next);
      }
      for (const s of live) map[s] = block[s];
    }
  }
  let n = 0;
  for (let s = 0; s < T.n; s++) if (map[s] >= n) n = map[s] + 1;
  const labels = T.labels.map((tr) => {
    if (!tr) return null;
    const seen = new Set<number>();
    const out: number[] = [];
    for (let i = 0; i < tr.length; i += 2) {
      const a = map[tr[i]],
        b = map[tr[i + 1]];
      if (a < 0 || b < 0) continue;
      const k = a * n + b;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(a, b);
    }
    return Int32Array.from(out);
  });
  const goal = new Uint8Array(n);
  for (let s = 0; s < T.n; s++) if (map[s] >= 0 && T.goal[s]) goal[map[s]] = 1;
  return { ts: { n, labels, goal, init: map[T.init] }, map, how };
}

/** Linear merge order: the goal facts first, then repeatedly the fact sharing the most actions with those merged. */
export function mergeOrder(problem: PlanningProblem): { order: string[]; irrelevant: string[] } {
  const relevant = new Set<string>(problem.goal);
  for (const a of problem.actions) for (const p of a.pre) relevant.add(p);
  const all = new Set<string>(problem.init);
  for (const a of problem.actions) for (const f of [...a.add, ...a.del]) all.add(f);
  const irrelevant = [...all].filter((f) => !relevant.has(f)).sort();
  const touches = new Map<string, Set<number>>();
  problem.actions.forEach((a, i) => {
    for (const f of [...a.pre, ...a.add, ...a.del]) if (relevant.has(f)) (touches.get(f) ?? touches.set(f, new Set()).get(f)!).add(i);
  });
  const order: string[] = [];
  const chosen = new Set<number>();
  const left = new Set(relevant);
  const take = (f: string) => {
    order.push(f);
    left.delete(f);
    for (const i of touches.get(f) ?? []) chosen.add(i);
  };
  for (const gl of problem.goal) if (left.has(gl)) take(gl);
  while (left.size) {
    let best = "",
      score = -1;
    for (const f of [...left].sort()) {
      let c = 0;
      for (const i of touches.get(f) ?? []) if (chosen.has(i)) c++;
      if (c > score) [best, score] = [f, c];
    }
    take(best);
  }
  return { order, irrelevant };
}

/** Build the merge-and-shrink abstraction with at most `bound` abstract states (Infinity = no shrinking). */
export function buildMas(problem: PlanningProblem, bound = 500): MasAbstraction {
  const costs = problem.actions.map(actionCost);
  const initSet = new Set(problem.init),
    goalSet = new Set(problem.goal);
  const { order, irrelevant } = mergeOrder(problem);
  const steps: MasStep[] = [];
  const tables: Int32Array[] = [];
  if (!order.length) return { bound, order, steps, first: "", tables, h: Float64Array.of(0), hInit: 0, peak: 1, lossy: false, irrelevant };
  let first = shrink(atomic(problem, order[0], initSet, goalSet), costs, Infinity);
  // the first fact's map: bit → index
  const firstMap = first.map;
  let T = first.ts;
  let peak = 2,
    lossy = false;
  const half = Math.max(1, Math.floor(bound / 2));
  for (let k = 1; k < order.length && T.init >= 0; k++) {
    const pre = T.n > half ? shrink(T, costs, half) : { ts: T, map: Int32Array.from({ length: T.n }, (_, i) => i), how: "none" as const };
    if (pre.how === "lossy") lossy = true;
    const B = atomic(problem, order[k], initSet, goalSet);
    if (pre.ts.n * 2 > MAX_PRODUCT) throw new Error(`The product would hold ${pre.ts.n * 2} states; choose a smaller bound.`);
    const P = product(pre.ts, B);
    peak = Math.max(peak, P.n, T.n);
    const post = shrink(P, costs, Infinity);
    const table = new Int32Array(T.n * 2);
    for (let s = 0; s < T.n; s++)
      for (let bit = 0; bit < 2; bit++) {
        const m = pre.map[s];
        table[s * 2 + bit] = m < 0 ? m : post.map[m * 2 + bit];
      }
    tables.push(table);
    steps.push({ fact: order[k], before: pre.ts.n, product: P.n, after: post.ts.n, shrink: pre.how });
    T = post.ts;
  }
  const h = T.init >= 0 ? distances(T, costs).h : Float64Array.of();
  // a first-fact table as step 0, so evaluation is uniform
  return { bound, order, steps, first: order[0], tables: [Int32Array.from(firstMap), ...tables], h, hInit: T.init >= 0 ? h[T.init] : Infinity, peak, lossy, irrelevant };
}

/** The abstract distance of a real state: ∞ for a recognised dead end, 0 for a state the abstraction never reached. */
export function masValue(m: MasAbstraction, state: Iterable<string>): number {
  if (!m.order.length) return 0;
  if (m.hInit === Infinity && !m.h.length) return Infinity;
  const s = new Set(state);
  let cur = m.tables[0][s.has(m.order[0]) ? 1 : 0];
  for (let k = 1; k < m.tables.length && cur >= 0; k++) cur = m.tables[k][cur * 2 + (s.has(m.order[k]) ? 1 : 0)];
  if (cur === DEAD) return Infinity;
  if (cur < 0) return 0;
  return m.h[cur];
}

const cache = new WeakMap<PlanningProblem, Map<number, MasAbstraction>>();
export function masAbstraction(problem: PlanningProblem, bound = 500): MasAbstraction {
  let byBound = cache.get(problem);
  if (!byBound) cache.set(problem, (byBound = new Map()));
  let m = byBound.get(bound);
  if (!m) byBound.set(bound, (m = buildMas(problem, bound)));
  return m;
}

/** Merge-and-shrink heuristic with the default bound of 500 abstract states. Admissible. */
export function hMAS(problem: PlanningProblem, state: Iterable<string>): number {
  return masValue(masAbstraction(problem), state);
}

export interface MasRow {
  bound: number;
  /** set when this bound could not be built (the product limit) */
  error?: string;
  steps: MasStep[];
  hInit: number;
  peak: number;
  lossy: boolean;
  buildMs: number;
  expanded: number;
  cost: number | null;
  truncated: boolean;
}

export interface MasSweep {
  order: string[];
  irrelevant: string[];
  /** the cheapest plan's cost (uniform-cost search), null when none was found */
  hStar: number | null;
  ucsExpanded: number;
  rows: MasRow[];
}

/** Build the abstraction at each bound and run A* with it; uniform-cost search once for h* and the baseline. */
export function masSweep(problem: PlanningProblem, bounds: number[], cap = 20000, onRow?: (done: number, total: number) => void): MasSweep {
  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  const cost = (plan: StripsAction[] | null) => (plan ? planCost(plan) : null);
  const ucs = astarPlan(problem, cap, () => 0, 1, 1);
  const { order, irrelevant } = mergeOrder(problem);
  const rows: MasRow[] = bounds.map((bound, i) => {
    const t0 = now();
    let row: MasRow;
    try {
      const m = buildMas(problem, bound);
      const buildMs = now() - t0;
      const r = astarPlan(problem, cap, (_, s) => masValue(m, s), 1, 1);
      row = { bound, steps: m.steps, hInit: m.hInit, peak: m.peak, lossy: m.lossy, buildMs, expanded: r.expanded, cost: cost(r.plan), truncated: r.truncated };
    } catch (e) {
      row = { bound, error: (e as Error).message, steps: [], hInit: 0, peak: 0, lossy: false, buildMs: now() - t0, expanded: 0, cost: null, truncated: false };
    }
    onRow?.(i + 1, bounds.length);
    return row;
  });
  return { order, irrelevant, hStar: cost(ucs.plan), ucsExpanded: ucs.expanded, rows };
}
