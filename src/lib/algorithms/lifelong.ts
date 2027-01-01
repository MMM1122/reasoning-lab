/**
 * Lifelong multi-agent pathfinding: as soon as an agent reaches its goal it is given the next one, so the run never
 * "finishes" and the measure is throughput, the number of goals reached in a fixed number of steps.
 *
 * Planning is the windowed cooperative planning of whca.ts: every R = max(1, ⌊W / 2⌋) steps the agents plan W-step
 * windows in priority order, each avoiding the cells, times and swaps reserved by the agents before it, and only the
 * first R steps are carried out. An agent that reaches its goal mid-way keeps following its current window until the
 * next round, and then plans towards its new goal. If an agent finds no window path (it is boxed in by earlier
 * agents' reservations), it is moved to the front of the order and the round is planned again; the agent at the
 * front can always stay where it is, so a round fails only if the moves to the front go round in a circle (after k
 * attempts). The run then stops, and the agents reach no more goals.
 *
 * Each agent's goals come from its own seeded stream (uniform over the map's largest free region, never the cell
 * it is asked to leave), drawn in advance of the run, so every variant and every agent count sees the same tasks,
 * and the instance with k + 1 agents is the instance with k agents plus one more.
 */
import { mulberry32 } from "@/lib/random/rng";
import { bfsFrom, steps4, MAPF_DENSITIES, MAPF_SIZE, type MapfInstance } from "./mapf";
import type { GridMap } from "./jps";
import { windowSearch } from "./whca";

export const LIFELONG_SEED = 46000;
export const LIFELONG_STEPS = 200;
export const LIFELONG_AGENTS = [1, 2, 4, 8, 12, 16, 20];
export const LIFELONG_WINDOWS = [2, 4, 8];
export const LIFELONG_MAPS = 20;
/** parking cells sought for well-formed instances (one per agent at the largest agent count) */
export const LIFELONG_PARKING = 20;

export interface LifelongInstance {
  map: GridMap;
  starts: number[];
  /** goal n (from 0) of agent i */
  goal: (i: number, n: number) => number;
}

/** A seeded lifelong instance: map and streams depend only on (density, map), agent i's start and goals only on i. */
export function lifelongInstance(di: number, k: number, s: number, size = MAPF_SIZE): LifelongInstance {
  const rng = mulberry32(LIFELONG_SEED + 10000 * di + s + 1);
  const blocked = new Uint8Array(size * size);
  for (let i = 0; i < blocked.length; i++) blocked[i] = rng() < MAPF_DENSITIES[di] ? 1 : 0;
  const map: GridMap = { w: size, h: size, blocked, start: 0, goal: 0 };
  const label = new Int32Array(size * size).fill(-1);
  let region: number[] = [];
  for (let c = 0; c < size * size; c++) {
    if (blocked[c] || label[c] >= 0) continue;
    const cells = [c];
    label[c] = c;
    for (let q = 0; q < cells.length; q++) for (const j of steps4(map, cells[q])) if (label[j] < 0) {
      label[j] = c;
      cells.push(j);
    }
    if (cells.length > region.length) region = cells;
  }
  region.sort((a, b) => a - b);
  const pool = region.slice();
  for (let i = 0; i < pool.length; i++) {
    const j = i + Math.floor(rng() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const starts = pool.slice(0, Math.min(k, pool.length));
  const streams = starts.map(() => [] as number[]);
  const rngs = starts.map((_, i) => mulberry32(LIFELONG_SEED + 500000 + 10000 * di + 100 * s + i + 1));
  const goal = (i: number, n: number) => {
    const st = streams[i];
    while (st.length <= n) {
      const prev = st.length ? st[st.length - 1] : starts[i];
      let c = prev;
      while (c === prev) c = region[Math.floor(rngs[i]() * region.length)];
      st.push(c);
    }
    return st[n];
  };
  return { map, starts, goal };
}

/** A hand-made instance whose agents cycle through fixed goal lists. */
export function fixedGoals(map: GridMap, starts: number[], lists: number[][]): LifelongInstance {
  lists.forEach((l, i) => {
    if (l[0] === starts[i] || l.some((c, n) => c === l[(n + 1) % l.length])) throw new Error("each goal must differ from the cell before it");
  });
  return { map, starts, goal: (i, n) => lists[i][n % lists[i].length] };
}

export interface LifelongRound {
  t0: number;
  /** final planning order of the round (after any moves to the front) */
  order: number[];
  /** attempts needed (1 if no agent was boxed in) */
  attempts: number;
}

export interface LifelongResult {
  paths: number[][];
  /** times at which each agent reached each of its goals */
  arrivals: number[][];
  rounds: LifelongRound[];
  /** total goals reached */
  delivered: number;
  /** time the run stopped because a round could not be planned, or null */
  stopped: number | null;
  expanded: number;
}

export function lifelong(inst: LifelongInstance, W: number, steps = LIFELONG_STEPS, rotate = false): LifelongResult {
  const k = inst.starts.length;
  const distCache = new Map<number, Int32Array>();
  const dist = (g: number) => {
    let d = distCache.get(g);
    if (!d) distCache.set(g, (d = bfsFrom(inst.map, g)));
    return d;
  };
  const counter = { n: 0 };
  const R = Math.max(1, Math.floor(W / 2));
  const pos = inst.starts.slice();
  const next = pos.map(() => 0);
  const paths = pos.map((p) => [p]);
  const arrivals = pos.map(() => [] as number[]);
  const rounds: LifelongRound[] = [];
  const key = (c: number, tau: number) => c * (W + 1) + tau;
  let t = 0;
  let delivered = 0;
  while (t < steps) {
    const goals = pos.map((_, i) => inst.goal(i, next[i]));
    const view: MapfInstance = { map: inst.map, starts: pos, goals };
    const first = rotate ? rounds.length % k : 0;
    const order = Array.from({ length: k }, (_, j) => (first + j) % k);
    let plans: (number[] | null)[] = [];
    let attempts = 0;
    for (;;) {
      attempts++;
      const vres = new Set<number>();
      const eres = new Set<string>();
      plans = new Array(k).fill(null);
      let failed = -1;
      for (const i of order) {
        for (let j = 0; j < k; j++) if (j !== i) vres.add(key(pos[j], 0));
        const p = windowSearch(view, i, pos[i], W, dist(goals[i]), vres, eres, counter);
        for (let j = 0; j < k; j++) if (j !== i) vres.delete(key(pos[j], 0));
        if (!p) {
          failed = i;
          break;
        }
        plans[i] = p;
        p.forEach((c, tau) => {
          vres.add(key(c, tau));
          if (tau > 0) eres.add(`${c},${p[tau - 1]},${tau}`);
        });
      }
      if (failed < 0) break;
      if (attempts >= k) {
        rounds.push({ t0: t, order: order.slice(), attempts });
        return { paths, arrivals, rounds, delivered, stopped: t, expanded: counter.n };
      }
      order.splice(order.indexOf(failed), 1);
      order.unshift(failed);
    }
    rounds.push({ t0: t, order: order.slice(), attempts });
    for (let step = 1; step <= R && t < steps; step++) {
      t++;
      for (let i = 0; i < k; i++) {
        pos[i] = plans[i]![step];
        paths[i].push(pos[i]);
        if (pos[i] === inst.goal(i, next[i])) {
          arrivals[i].push(t);
          next[i]++;
          delivered++;
        }
      }
    }
  }
  return { paths, arrivals, rounds, delivered, stopped: null, expanded: counter.n };
}

export interface LifelongRow {
  density: number;
  agents: number;
  w: number;
  rotate: boolean;
  maps: number;
  /** goals reached per 100 steps, averaged over the maps (a stopped run counts what it reached before stopping) */
  throughput: number;
  /** runs that stopped early because a round could not be planned */
  stopped: number;
}

/** One row per (agent count, window, priority order) for one density. */
export function lifelongRows(di: number, maps = LIFELONG_MAPS): LifelongRow[] {
  const rows: LifelongRow[] = [];
  for (const k of LIFELONG_AGENTS)
    for (const w of LIFELONG_WINDOWS)
      for (const rotate of [false, true]) {
        let total = 0;
        let stopped = 0;
        for (let s = 0; s < maps; s++) {
          const r = lifelong(lifelongInstance(di, k, s), w, LIFELONG_STEPS, rotate);
          total += r.delivered;
          if (r.stopped !== null) stopped++;
        }
        rows.push({ density: MAPF_DENSITIES[di], agents: k, w, rotate, maps, throughput: (100 * total) / LIFELONG_STEPS / maps, stopped });
      }
  return rows;
}

export interface ParkingInstance extends LifelongInstance {
  /** parking cells: no goal is ever one of them, the other free cells stay connected without them, and each has a neighbour among those cells */
  parking: number[];
}

/**
 * The map of lifelongInstance(di, k, s) with up to LIFELONG_PARKING parking cells, chosen in seeded order and kept
 * only if the rest of the region stays connected without them and every parking cell keeps a neighbour outside the
 * parking set. Agents start on the parking cells in order (any
 * agents beyond them start on other free cells), and goals are drawn from the region without the parking cells.
 * The parking set does not depend on k, and the instance with k + 1 agents is again the one with k plus one more.
 */
export function parkingInstance(di: number, k: number, s: number): ParkingInstance {
  const { map } = lifelongInstance(di, 1, s);
  const n = map.w * map.h;
  const free = (c: number) => !map.blocked[c];
  // the largest region, as in lifelongInstance
  const label = new Int32Array(n).fill(-1);
  let region: number[] = [];
  for (let c = 0; c < n; c++) {
    if (!free(c) || label[c] >= 0) continue;
    const cells = [c];
    label[c] = c;
    for (let q = 0; q < cells.length; q++) for (const j of steps4(map, cells[q])) if (label[j] < 0) {
      label[j] = c;
      cells.push(j);
    }
    if (cells.length > region.length) region = cells;
  }
  region.sort((a, b) => a - b);
  const rng = mulberry32(LIFELONG_SEED + 900000 + 10000 * di + s + 1);
  const order = region.slice();
  for (let i = 0; i < order.length; i++) {
    const j = i + Math.floor(rng() * (order.length - i));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const parked = new Set<number>();
  const connected = () => {
    const rest = region.filter((c) => !parked.has(c));
    if (!rest.length) return false;
    const seen = new Set([rest[0]]);
    const q = [rest[0]];
    for (let h = 0; h < q.length; h++) for (const j of steps4(map, q[h])) if (!parked.has(j) && !seen.has(j) && label[j] === label[rest[0]]) {
      seen.add(j);
      q.push(j);
    }
    return seen.size === rest.length;
  };
  for (const c of order) {
    if (parked.size >= LIFELONG_PARKING) break;
    parked.add(c);
    // every parking cell keeps a free neighbour that is not a parking cell, so it can be reached without crossing another
    const reachable = [...parked].every((x) => steps4(map, x).some((j) => j !== x && !parked.has(j)));
    if (!reachable || !connected() || region.length - parked.size < 2) parked.delete(c);
  }
  const parking = order.filter((c) => parked.has(c));
  const others = order.filter((c) => !parked.has(c));
  const starts = [...parking, ...others].slice(0, Math.min(k, region.length));
  const goalCells = region.filter((c) => !parked.has(c));
  const streams = starts.map(() => [] as number[]);
  const rngs = starts.map((_, i) => mulberry32(LIFELONG_SEED + 700000 + 10000 * di + 100 * s + i + 1));
  const goal = (i: number, m: number) => {
    const st = streams[i];
    while (st.length <= m) {
      const prev = st.length ? st[st.length - 1] : starts[i];
      let c = prev;
      while (c === prev) c = goalCells[Math.floor(rngs[i]() * goalCells.length)];
      st.push(c);
    }
    return st[m];
  };
  return { map, starts, goal, parking };
}
