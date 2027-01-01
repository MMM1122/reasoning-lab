/**
 * Windowed cooperative pathfinding (in the spirit of Silver's windowed hierarchical cooperative A*, 2005): agents
 * plan only a few steps ahead and re-plan as they go.
 *
 * Every R = max(1, ⌊W / 2⌋) steps, the agents plan in a fixed order. Each plans W steps with space-time A* that
 * avoids the cells, times and swaps reserved this round by the agents before it, and then reserves its own window.
 * A window path costs one per step, except that waiting on the agent's own goal is free, plus the true distance from
 * where the window ends to the goal; the heuristic is that distance, which never overestimates. Only the first R
 * steps are carried out. An agent that reached its goal still takes part, so it can be pushed off to let others by.
 *
 * A run succeeds when every agent stands on its goal at the same time, and fails if some agent finds no window path
 * at all (it is boxed in by earlier agents' reservations) or if the agents are not all home after WHCA_MAX_STEPS.
 * Each agent's cost is the last time it arrived at its goal.
 */
import { MinHeap } from "./heap";
import { bfsFrom, steps4, MAPF_AGENTS, MAPF_DENSITIES, MAPF_INSTANCES, mapfInstance, prioritized, type MapfInstance } from "./mapf";
import { cbsTrace } from "./cbsTree";

export const WHCA_WINDOWS = [2, 4, 8, 16];
export const WHCA_MAX_STEPS = 100;

export interface WhcaRound {
  /** time the round starts */
  t0: number;
  /** agents in the order they planned this round */
  order: number[];
  /** each agent's planned window (cells at t0, t0 + 1, …, t0 + W), indexed by agent; null if it found none, undefined if it never planned */
  plans: (number[] | null | undefined)[];
}

export interface WhcaOptions {
  /** each round a different agent plans first (round r starts with agent r mod k, then in cyclic order) */
  rotate?: boolean;
  /** agents resting on their goals at the start of a round plan after every moving agent, so they yield their cells */
  yieldGoal?: boolean;
}

export interface WhcaResult {
  /** every agent's executed positions, one per time step */
  paths: number[][];
  rounds: WhcaRound[];
  outcome: "solved" | "boxed-in" | "timeout";
  /** sum of costs when solved */
  cost: number;
  expanded: number;
}

/** One agent's window search. `res` holds reserved vertex keys (cell * (W + 1) + τ) and swap keys "a,b,τ". */
export function windowSearch(inst: MapfInstance, agent: number, from: number, W: number, dist: Int32Array, vres: Set<number>, eres: Set<string>, counter: { n: number }): number[] | null {
  const goal = inst.goals[agent];
  const key = (c: number, tau: number) => c * (W + 1) + tau;
  if (vres.has(key(from, 0))) return null;
  // terminal node: id −1 per (cell) at τ = W; we push the full cost g + dist and stop when it is popped
  const heap = new MinHeap<{ c: number; tau: number; g: number; f: number; done: boolean }>((p, q) => p.f - q.f || Number(q.done) - Number(p.done) || q.tau - p.tau || p.c - q.c);
  const best = new Map<number, number>();
  const parent = new Map<number, number>();
  heap.push({ c: from, tau: 0, g: 0, f: dist[from], done: false });
  best.set(key(from, 0), 0);
  while (heap.size) {
    const s = heap.pop()!;
    const k = key(s.c, s.tau);
    if (s.done) {
      const path = [s.c];
      for (let x = k; parent.has(x); ) {
        x = parent.get(x)!;
        path.unshift(Math.floor(x / (W + 1)));
      }
      return path;
    }
    if (s.g > (best.get(k) ?? Infinity)) continue;
    counter.n++;
    if (s.tau === W) {
      heap.push({ ...s, f: s.g + dist[s.c], done: true });
      continue;
    }
    for (const j of steps4(inst.map, s.c)) {
      if (dist[j] < 0) continue;
      const nt = s.tau + 1;
      const nk = key(j, nt);
      if (vres.has(nk) || eres.has(`${s.c},${j},${nt}`)) continue;
      const g = s.g + (j === s.c && j === goal ? 0 : 1);
      if (g >= (best.get(nk) ?? Infinity)) continue;
      best.set(nk, g);
      parent.set(nk, k);
      heap.push({ c: j, tau: nt, g, f: g + dist[j], done: false });
    }
  }
  return null;
}

export function whca(inst: MapfInstance, W: number, maxSteps = WHCA_MAX_STEPS, opts: WhcaOptions = {}): WhcaResult {
  const k = inst.starts.length;
  const dists = inst.goals.map((g) => bfsFrom(inst.map, g));
  const counter = { n: 0 };
  const R = Math.max(1, Math.floor(W / 2));
  const pos = inst.starts.slice();
  const paths = pos.map((p) => [p]);
  const rounds: WhcaRound[] = [];
  let t = 0;
  const home = () => pos.every((p, i) => p === inst.goals[i]);
  while (!home()) {
    if (t >= maxSteps) return { paths, rounds, outcome: "timeout", cost: Infinity, expanded: counter.n };
    const vres = new Set<number>();
    const eres = new Set<string>();
    // every agent holds its current cell at τ = 0
    const key = (c: number, tau: number) => c * (W + 1) + tau;
    const plans: (number[] | null | undefined)[] = new Array(k).fill(undefined);
    const first = opts.rotate ? rounds.length % k : 0;
    let order = Array.from({ length: k }, (_, j) => (first + j) % k);
    if (opts.yieldGoal) order = [...order.filter((i) => pos[i] !== inst.goals[i]), ...order.filter((i) => pos[i] === inst.goals[i])];
    for (const i of order) {
      for (let j = 0; j < k; j++) if (j !== i) vres.add(key(pos[j], 0));
      const p = windowSearch(inst, i, pos[i], W, dists[i], vres, eres, counter);
      for (let j = 0; j < k; j++) if (j !== i) vres.delete(key(pos[j], 0));
      plans[i] = p;
      if (!p) {
        rounds.push({ t0: t, order, plans });
        return { paths, rounds, outcome: "boxed-in", cost: Infinity, expanded: counter.n };
      }
      p.forEach((c, tau) => {
        vres.add(key(c, tau));
        if (tau > 0) eres.add(`${c},${p[tau - 1]},${tau}`);
      });
    }
    rounds.push({ t0: t, order, plans });
    for (let step = 1; step <= R && !home() && t < maxSteps; step++) {
      t++;
      for (let i = 0; i < k; i++) {
        pos[i] = plans[i]![step];
        paths[i].push(pos[i]);
      }
    }
  }
  const cost = paths.reduce((a, p, i) => {
    let last = p.length - 1;
    while (last > 0 && p[last - 1] === inst.goals[i]) last--;
    return a + last;
  }, 0);
  return { paths, rounds, outcome: "solved", cost, expanded: counter.n };
}

export interface WhcaRow {
  density: number;
  agents: number;
  instances: number;
  /** instances optimal CBS solved */
  optimal: number;
  /** full prioritized planning: failures, and mean cost ratio to optimal where it succeeded */
  prioFailed: number;
  prioRatio: number;
  /** per window: solved, boxed in, timed out, mean cost ratio to optimal (where both solved), mean expansions */
  windows: { w: number; solved: number; boxed: number; timeout: number; ratio: number; expanded: number }[];
}

export function whcaRow(di: number, k: number, n = MAPF_INSTANCES): WhcaRow {
  const row: WhcaRow = { density: MAPF_DENSITIES[di], agents: k, instances: n, optimal: 0, prioFailed: 0, prioRatio: 0, windows: WHCA_WINDOWS.map((w) => ({ w, solved: 0, boxed: 0, timeout: 0, ratio: 0, expanded: 0 })) };
  let prioOk = 0;
  const both = WHCA_WINDOWS.map(() => 0);
  for (let s = 0; s < n; s++) {
    const inst = mapfInstance(di, k, s);
    const opt = cbsTrace(inst, "cardinal");
    const best = opt.solution === null ? null : opt.nodes[opt.solution].cost;
    if (best !== null) row.optimal++;
    const p = prioritized(inst);
    if (!p.paths) row.prioFailed++;
    else if (best !== null) {
      prioOk++;
      row.prioRatio += p.cost / best;
    }
    WHCA_WINDOWS.forEach((w, i) => {
      const r = whca(inst, w);
      const cell = row.windows[i];
      cell.expanded += r.expanded;
      if (r.outcome === "boxed-in") cell.boxed++;
      if (r.outcome === "timeout") cell.timeout++;
      if (r.outcome !== "solved") return;
      cell.solved++;
      if (best !== null) {
        both[i]++;
        cell.ratio += r.cost / best;
      }
    });
  }
  row.prioRatio = prioOk ? row.prioRatio / prioOk : 0;
  row.windows.forEach((c, i) => {
    c.ratio = both[i] ? c.ratio / both[i] : 0;
    c.expanded /= n;
  });
  return row;
}

export { MAPF_AGENTS };

export const WHCA_VARIANTS: { rotate: boolean; yieldGoal: boolean }[] = [
  { rotate: false, yieldGoal: false },
  { rotate: true, yieldGoal: false },
  { rotate: false, yieldGoal: true },
  { rotate: true, yieldGoal: true },
];
export const WHCA_VARIANT_WINDOWS = [2, 4, 8];

export interface WhcaVariantRow {
  density: number;
  agents: number;
  w: number;
  instances: number;
  /** per variant (in WHCA_VARIANTS order): solved, boxed in, timed out, mean cost ratio to optimal where both solved */
  variants: { rotate: boolean; yieldGoal: boolean; solved: number; boxed: number; timeout: number; ratio: number }[];
}

/** Rows for every window in WHCA_VARIANT_WINDOWS on one (density, agent count); optimal costs from cardinal-first CBS. */
export function whcaVariantRows(di: number, k: number, n = MAPF_INSTANCES): WhcaVariantRow[] {
  const rows: WhcaVariantRow[] = WHCA_VARIANT_WINDOWS.map((w) => ({ density: MAPF_DENSITIES[di], agents: k, w, instances: n, variants: WHCA_VARIANTS.map((v) => ({ ...v, solved: 0, boxed: 0, timeout: 0, ratio: 0 })) }));
  const both = rows.map(() => WHCA_VARIANTS.map(() => 0));
  for (let s = 0; s < n; s++) {
    const inst = mapfInstance(di, k, s);
    const opt = cbsTrace(inst, "cardinal");
    const best = opt.solution === null ? null : opt.nodes[opt.solution].cost;
    rows.forEach((row, ri) =>
      WHCA_VARIANTS.forEach((v, vi) => {
        const r = whca(inst, row.w, WHCA_MAX_STEPS, v);
        const c = row.variants[vi];
        if (r.outcome === "boxed-in") c.boxed++;
        else if (r.outcome === "timeout") c.timeout++;
        else {
          c.solved++;
          if (best !== null) {
            both[ri][vi]++;
            c.ratio += r.cost / best;
          }
        }
      }),
    );
  }
  rows.forEach((row, ri) => row.variants.forEach((c, vi) => (c.ratio = both[ri][vi] ? c.ratio / both[ri][vi] : 0)));
  return rows;
}
