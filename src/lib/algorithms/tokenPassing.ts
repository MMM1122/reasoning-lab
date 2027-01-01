/**
 * Token passing for lifelong multi-agent pathfinding, after Ma, Li, Kumar and Koenig (AAMAS 2017): a shared "token"
 * holds every agent's planned path. Whenever an agent stands at the end of its path, it takes the token and plans a
 * whole path to its current goal with space-time A*, avoiding every path in the token and every cell where another
 * path ends (an agent stays at the end of its path until it plans again). It may stop on its goal only once no other
 * path passes through that cell later. Agents at the end of their paths take the token one at a time, in agent order.
 *
 * If no such path exists (for instance because the goal is where another agent's path ends), the agent stays where
 * it is and tries again next step; but if it is standing on another agent's current goal, it first tries to step aside
 * to one of the TOKEN_ASIDE_TRIES nearest free cells that are nobody's current goal and no path's end. The original algorithm assigns tasks and
 * relies on "well-formed" instances with dedicated parking endpoints; here goals come from the same seeded streams
 * as lifelong.ts, so nothing guarantees that every agent can always move.
 */
import { bfsFrom, emptyBlocks, spaceTimeAstar, MAPF_DENSITIES, MAPF_HORIZON, type Blocks } from "./mapf";
import { lifelongInstance, parkingInstance, LIFELONG_AGENTS, LIFELONG_MAPS, LIFELONG_STEPS, type LifelongInstance } from "./lifelong";

export interface TokenEvent {
  t: number;
  agent: number;
  /** "goal": a path to its goal; "aside": stepped aside; "park": a path to a parking cell; "wait": no path, stays */
  kind: "goal" | "aside" | "park" | "wait";
  /** planned cells from time t on (length 1 for a wait) */
  path: number[];
}

export interface TokenResult {
  paths: number[][];
  arrivals: number[][];
  events: TokenEvent[];
  delivered: number;
  /** agent-steps spent waiting without a path */
  waits: number;
  expanded: number;
}

const H = MAPF_HORIZON;
/** how many of the nearest free cells an agent tries when stepping aside */
export const TOKEN_ASIDE_TRIES = 4;
const vkey = (c: number, t: number) => c * (H + 1) + t;

/** Blocks for agent i at the current time, from the other agents' remaining plans (index 0 = now). */
export function tokenBlocks(fut: number[][], i: number): Blocks {
  const b = emptyBlocks();
  fut.forEach((p, j) => {
    if (j === i) return;
    for (let d = 0; d < p.length - 1; d++) {
      b.vertex.add(vkey(p[d], d));
      b.edge.add(`${p[d + 1]},${p[d]},${d + 1}`);
    }
    const end = p[p.length - 1];
    const prev = b.parked.get(end);
    b.parked.set(end, prev === undefined ? p.length - 1 : Math.min(prev, p.length - 1));
  });
  return b;
}

/**
 * With `parking`, an agent with no path to its goal instead goes to the nearest parking cell that no path ends on
 * (trying every one, nearest first), and waits only if it is already on a parking cell or none can be reached; the
 * step-aside rule is then not used.
 */
export function tokenPassing(inst: LifelongInstance, steps = LIFELONG_STEPS, parking?: number[]): TokenResult {
  const k = inst.starts.length;
  const distCache = new Map<number, Int32Array>();
  const dist = (g: number) => {
    let d = distCache.get(g);
    if (!d) distCache.set(g, (d = bfsFrom(inst.map, g)));
    return d;
  };
  const counter = { n: 0 };
  const next = inst.starts.map(() => 0);
  const fut = inst.starts.map((s) => [s]);
  const paths = inst.starts.map((s) => [s]);
  const arrivals = inst.starts.map(() => [] as number[]);
  const events: TokenEvent[] = [];
  let delivered = 0;
  let waits = 0;
  for (let t = 0; t < steps; t++) {
    for (let i = 0; i < k; i++) {
      if (fut[i].length > 1) continue;
      const cur = fut[i][0];
      const goal = inst.goal(i, next[i]);
      const b = tokenBlocks(fut, i);
      // the goal must be free of other paths from the time the agent stops there
      for (let d = 0; d <= H; d++) if (b.vertex.has(vkey(goal, d))) b.goalBlockedUntil = d;
      // a goal where another path ends is blocked for good, so there is no need to search
      let p = b.parked.has(goal) ? null : spaceTimeAstar(inst.map, cur, goal, b, dist(goal), counter);
      let kind: TokenEvent["kind"] = "goal";
      if (!p && parking) {
        if (!parking.includes(cur)) {
          const d0 = dist(cur);
          const cand = parking.filter((c) => d0[c] > 0 && !b.parked.has(c)).sort((x, y) => d0[x] - d0[y] || x - y);
          for (const c of cand) {
            const bb: Blocks = { ...b, goalBlockedUntil: -1 };
            for (let d = 0; d <= H; d++) if (b.vertex.has(vkey(c, d))) bb.goalBlockedUntil = d;
            p = spaceTimeAstar(inst.map, cur, c, bb, dist(c), counter);
            if (p) break;
          }
          if (p) kind = "park";
        }
        if (!p) {
          p = [cur];
          kind = "wait";
          waits++;
        }
      }
      if (!p) {
        const others = new Set(inst.starts.map((_, j) => inst.goal(j, next[j])));
        others.delete(goal);
        p = null;
        if (inst.starts.some((_, j) => j !== i && inst.goal(j, next[j]) === cur)) {
          // nearest cells first (breadth-first order from the current cell)
          const d0 = dist(cur);
          const cand: number[] = [];
          for (let c = 0; c < d0.length; c++) if (d0[c] > 0 && !others.has(c) && c !== goal && !b.parked.has(c)) cand.push(c);
          cand.sort((x, y) => d0[x] - d0[y] || x - y);
          for (const c of cand.slice(0, TOKEN_ASIDE_TRIES)) {
            const bb: Blocks = { ...b, goalBlockedUntil: -1 };
            for (let d = 0; d <= H; d++) if (b.vertex.has(vkey(c, d))) bb.goalBlockedUntil = d;
            p = spaceTimeAstar(inst.map, cur, c, bb, dist(c), counter);
            if (p) break;
          }
          kind = "aside";
        }
        if (!p) {
          p = [cur];
          kind = "wait";
          waits++;
        }
      }
      fut[i] = p;
      events.push({ t, agent: i, kind, path: p });
    }
    for (let i = 0; i < k; i++) {
      if (fut[i].length > 1) fut[i] = fut[i].slice(1);
      const c = fut[i][0];
      paths[i].push(c);
      if (c === inst.goal(i, next[i])) {
        arrivals[i].push(t + 1);
        next[i]++;
        delivered++;
      }
    }
  }
  return { paths, arrivals, events, delivered, waits, expanded: counter.n };
}

export interface TokenRow {
  density: number;
  agents: number;
  maps: number;
  /** goals reached per 100 steps, averaged over the maps */
  throughput: number;
  /** agent-steps spent waiting without a path, per run */
  waits: number;
  /** runs in which no goal was reached in the last quarter of the steps */
  stuck: number;
}

export function tokenRows(di: number, maps = LIFELONG_MAPS): TokenRow[] {
  return LIFELONG_AGENTS.map((k) => {
    let total = 0;
    let waits = 0;
    let stuck = 0;
    for (let s = 0; s < maps; s++) {
      const r = tokenPassing(lifelongInstance(di, k, s), LIFELONG_STEPS);
      total += r.delivered;
      waits += r.waits;
      if (!r.arrivals.some((a) => a.some((x) => x > (3 * LIFELONG_STEPS) / 4))) stuck++;
    }
    return { density: MAPF_DENSITIES[di], agents: k, maps, throughput: (100 * total) / LIFELONG_STEPS / maps, waits: waits / maps, stuck };
  });
}

/** The token at time t: each agent's remaining planned cells (the last one held until it plans again). */
export function tokenAt(res: TokenResult, t: number): { path: number[]; kind: TokenEvent["kind"]; since: number }[] {
  return res.paths.map((p, i) => {
    let e: TokenEvent | undefined;
    for (const x of res.events) if (x.agent === i && x.t <= t) e = x;
    if (!e) return { path: [p[Math.min(t, p.length - 1)]], kind: "wait" as const, since: 0 };
    const rest = e.path.slice(Math.min(t - e.t, e.path.length - 1));
    return { path: rest, kind: e.kind, since: e.t };
  });
}

export interface ParkingRow {
  density: number;
  agents: number;
  maps: number;
  /** maps with fewer parking cells than agents */
  short: number;
  /** plain token passing (wait or step aside) and token passing with parking cells, on the same instances */
  plain: { throughput: number; stuck: number };
  parked: { throughput: number; stuck: number };
  /** stuck runs with parking cells on maps that have at least one parking cell per agent */
  stuckEnough: number;
}

const stuckRun = (r: TokenResult) => !r.arrivals.some((a) => a.some((x) => x > (3 * LIFELONG_STEPS) / 4));

export function parkingRows(di: number, maps = LIFELONG_MAPS): ParkingRow[] {
  return LIFELONG_AGENTS.map((k) => {
    const row: ParkingRow = { density: MAPF_DENSITIES[di], agents: k, maps, short: 0, plain: { throughput: 0, stuck: 0 }, parked: { throughput: 0, stuck: 0 }, stuckEnough: 0 };
    for (let s = 0; s < maps; s++) {
      const inst = parkingInstance(di, k, s);
      const enough = inst.parking.length >= k;
      if (!enough) row.short++;
      const a = tokenPassing(inst, LIFELONG_STEPS);
      const b = tokenPassing(inst, LIFELONG_STEPS, inst.parking);
      row.plain.throughput += a.delivered;
      row.parked.throughput += b.delivered;
      if (stuckRun(a)) row.plain.stuck++;
      if (stuckRun(b)) {
        row.parked.stuck++;
        if (enough) row.stuckEnough++;
      }
    }
    row.plain.throughput = (100 * row.plain.throughput) / LIFELONG_STEPS / maps;
    row.parked.throughput = (100 * row.parked.throughput) / LIFELONG_STEPS / maps;
    return row;
  });
}
