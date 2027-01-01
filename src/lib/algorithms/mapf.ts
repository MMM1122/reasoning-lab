/**
 * Multi-agent pathfinding on small 4-connected grids. Each agent has a start and a goal; at every time step each agent
 * moves to a free neighbouring cell or waits. Two agents may not be in the same cell at the same time (a vertex
 * conflict) or swap cells in one step (an edge conflict). An agent stays at its goal once its path ends, so a later
 * agent cannot pass through it then. An agent's cost is the time it last arrives at its goal; the objective is the sum
 * of costs.
 *
 * - Independent planning: each agent takes a shortest path alone, ignoring the others; conflicts are counted.
 * - Prioritized planning (in the spirit of Silver's cooperative pathfinding, 2005): agents plan one at a time in a fixed
 *   order with space-time A*, avoiding every (cell, time) and swap reserved by earlier agents, and the cells where
 *   earlier agents sit after they arrive. An agent may stop at its goal only if no earlier agent passes through it
 *   later. It can fail when a solution exists, because earlier agents never make room for later ones.
 * - Conflict-based search (CBS; Sharon, Stern, Felner and Sturtevant, 2015): a best-first search over sets of
 *   constraints. It plans every agent alone, finds the first conflict, and branches on which of the two agents must
 *   avoid it, replanning that agent. With a cap on its nodes it returns an optimal sum of costs or gives up.
 *
 * Space-time A* uses the true single-agent distance (by breadth-first search) as its heuristic; every step, including a
 * wait, costs 1. Plans are cut off at MAPF_HORIZON steps.
 */
import { MinHeap } from "./heap";
import { mulberry32 } from "@/lib/random/rng";
import type { GridMap } from "./jps";

export const MAPF_SIZE = 8;
export const MAPF_DENSITIES = [0, 0.1, 0.2, 0.3];
export const MAPF_AGENTS = [2, 4, 6, 8];
export const MAPF_INSTANCES = 50;
export const MAPF_SEED = 45000;
export const MAPF_HORIZON = 64;
export const CBS_CAP = 5000;

export interface MapfInstance {
  map: GridMap;
  starts: number[];
  goals: number[];
}

/** 4-neighbours of s that are free, plus s itself (waiting). */
export function steps4(map: GridMap, s: number): number[] {
  const { w, h, blocked } = map;
  const x = s % w;
  const y = Math.floor(s / w);
  const out = [s];
  if (y > 0 && !blocked[s - w]) out.push(s - w);
  if (x > 0 && !blocked[s - 1]) out.push(s - 1);
  if (x < w - 1 && !blocked[s + 1]) out.push(s + 1);
  if (y < h - 1 && !blocked[s + w]) out.push(s + w);
  return out;
}

/** Breadth-first distances to target (Infinity where unreachable). */
export function bfsFrom(map: GridMap, target: number): Int32Array {
  const d = new Int32Array(map.w * map.h).fill(-1);
  d[target] = 0;
  const q = [target];
  for (let k = 0; k < q.length; k++) for (const j of steps4(map, q[k])) if (d[j] < 0) {
    d[j] = d[q[k]] + 1;
    q.push(j);
  }
  return d;
}

/** Seeded instance: map and k start/goal pairs, all distinct cells of the largest 4-connected free region. */
export function mapfInstance(di: number, k: number, s: number, size = MAPF_SIZE): MapfInstance {
  const rng = mulberry32(MAPF_SEED + 10000 * di + 100 * k + s + 1);
  const blocked = new Uint8Array(size * size);
  for (let i = 0; i < blocked.length; i++) blocked[i] = rng() < MAPF_DENSITIES[di] ? 1 : 0;
  const map: GridMap = { w: size, h: size, blocked, start: 0, goal: 0 };
  // largest region
  const label = new Int32Array(size * size).fill(-1);
  let best: number[] = [];
  for (let c = 0; c < size * size; c++) {
    if (blocked[c] || label[c] >= 0) continue;
    const cells = [c];
    label[c] = c;
    for (let q = 0; q < cells.length; q++) for (const j of steps4(map, cells[q])) if (label[j] < 0) {
      label[j] = c;
      cells.push(j);
    }
    if (cells.length > best.length) best = cells;
  }
  best.sort((a, b) => a - b);
  const pool = best.slice();
  const n = Math.min(2 * k, pool.length);
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(rng() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const kk = Math.floor(n / 2);
  return { map, starts: pool.slice(0, kk), goals: pool.slice(kk, 2 * kk) };
}

/** Constraints or reservations for one agent's space-time search. */
export interface Blocks {
  /** (cell, time) keys: cell * (H + 1) + t */
  vertex: Set<number>;
  /** moves from a to b arriving at time t: key `${a},${b},${t}` */
  edge: Set<string>;
  /** cell → first time from which it is occupied for good */
  parked: Map<number, number>;
  /** latest time the goal cell is blocked (the agent may stop there only after it) */
  goalBlockedUntil: number;
}

const H = MAPF_HORIZON;
const vkey = (c: number, t: number) => c * (H + 1) + t;
export const emptyBlocks = (): Blocks => ({ vertex: new Set(), edge: new Set(), parked: new Map(), goalBlockedUntil: -1 });

function blockedAt(b: Blocks, c: number, t: number): boolean {
  if (b.vertex.has(vkey(c, t))) return true;
  const p = b.parked.get(c);
  return p !== undefined && t >= p;
}

/** Space-time A* from start to goal avoiding the blocks; returns the path (one cell per time step) or null. */
export function spaceTimeAstar(map: GridMap, start: number, goal: number, b: Blocks, dist: Int32Array, counter?: { n: number }): number[] | null {
  if (dist[start] < 0 || blockedAt(b, start, 0)) return null;
  const heap = new MinHeap<{ c: number; t: number; f: number }>((p, q) => p.f - q.f || q.t - p.t || p.c - q.c);
  const parent = new Map<number, number>();
  const seen = new Set<number>();
  heap.push({ c: start, t: 0, f: dist[start] });
  seen.add(vkey(start, 0));
  // goal blocked forever if parked there
  const parkedGoal = b.parked.get(goal);
  while (heap.size) {
    const { c, t } = heap.pop()!;
    if (counter) counter.n++;
    if (c === goal && t > b.goalBlockedUntil && parkedGoal === undefined) {
      const path = [c];
      let key = vkey(c, t);
      while (parent.has(key)) {
        key = parent.get(key)!;
        path.unshift(Math.floor(key / (H + 1)));
      }
      return path;
    }
    if (t >= H) continue;
    for (const j of steps4(map, c)) {
      if (dist[j] < 0) continue;
      const nt = t + 1;
      const key = vkey(j, nt);
      if (seen.has(key) || blockedAt(b, j, nt) || b.edge.has(`${c},${j},${nt}`)) continue;
      seen.add(key);
      parent.set(key, vkey(c, t));
      heap.push({ c: j, t: nt, f: nt + dist[j] });
    }
  }
  return null;
}

/** Position of an agent at time t (it stays at its last cell). */
export const at = (path: number[], t: number) => path[Math.min(t, path.length - 1)];

/** Sum of costs: each agent's arrival time (path length − 1). */
export const sumOfCosts = (paths: number[][]) => paths.reduce((a, p) => a + p.length - 1, 0);

export interface Conflict {
  a: number;
  b: number;
  t: number;
  /** vertex: cells[0]; edge: a moves cells[0] → cells[1], b the other way */
  kind: "vertex" | "edge";
  cells: number[];
}

/** All conflicts, in time order then agent order. */
export function conflicts(paths: number[][]): Conflict[] {
  const T = Math.max(...paths.map((p) => p.length));
  const out: Conflict[] = [];
  for (let t = 0; t < T; t++)
    for (let a = 0; a < paths.length; a++)
      for (let b = a + 1; b < paths.length; b++) {
        if (at(paths[a], t) === at(paths[b], t)) out.push({ a, b, t, kind: "vertex", cells: [at(paths[a], t)] });
        else if (t > 0 && at(paths[a], t - 1) === at(paths[b], t) && at(paths[b], t - 1) === at(paths[a], t)) out.push({ a, b, t, kind: "edge", cells: [at(paths[a], t - 1), at(paths[a], t)] });
      }
  return out;
}

export interface MapfResult {
  /** null when the method failed */
  paths: number[][] | null;
  cost: number;
  /** space-time states expanded */
  expanded: number;
}

export function independent(inst: MapfInstance): MapfResult {
  const counter = { n: 0 };
  const paths = inst.starts.map((s, i) => spaceTimeAstar(inst.map, s, inst.goals[i], emptyBlocks(), bfsFrom(inst.map, inst.goals[i]), counter)!);
  return { paths, cost: sumOfCosts(paths), expanded: counter.n };
}

export function prioritized(inst: MapfInstance, order = inst.starts.map((_, i) => i)): MapfResult {
  const counter = { n: 0 };
  const res = emptyBlocks();
  const paths: number[][] = new Array(inst.starts.length);
  for (const i of order) {
    const b: Blocks = { vertex: new Set(res.vertex), edge: new Set(res.edge), parked: new Map(res.parked), goalBlockedUntil: -1 };
    // the goal is blocked until the last time an earlier agent stands on it
    for (const j of order) {
      if (j === i || !paths[j]) continue;
      paths[j].forEach((c, t) => {
        if (c === inst.goals[i]) b.goalBlockedUntil = Math.max(b.goalBlockedUntil, t);
      });
    }
    const p = spaceTimeAstar(inst.map, inst.starts[i], inst.goals[i], b, bfsFrom(inst.map, inst.goals[i]), counter);
    if (!p) return { paths: null, cost: Infinity, expanded: counter.n };
    paths[i] = p;
    p.forEach((c, t) => {
      res.vertex.add(vkey(c, t));
      if (t > 0) res.edge.add(`${c},${p[t - 1]},${t}`);
    });
    res.parked.set(p[p.length - 1], p.length - 1);
  }
  return { paths, cost: sumOfCosts(paths), expanded: counter.n };
}

interface CtNode {
  id: number;
  cons: { agent: number; kind: "vertex" | "edge"; cells: number[]; t: number }[];
  paths: number[][];
  cost: number;
}

export interface CbsResult extends MapfResult {
  /** high-level nodes expanded */
  nodes: number;
  capped: boolean;
}

export function cbs(inst: MapfInstance, cap = CBS_CAP): CbsResult {
  const counter = { n: 0 };
  const dists = inst.goals.map((g) => bfsFrom(inst.map, g));
  const plan = (agent: number, cons: CtNode["cons"]): number[] | null => {
    const b = emptyBlocks();
    for (const c of cons) {
      if (c.agent !== agent) continue;
      if (c.kind === "vertex") {
        b.vertex.add(vkey(c.cells[0], c.t));
        if (c.cells[0] === inst.goals[agent]) b.goalBlockedUntil = Math.max(b.goalBlockedUntil, c.t);
      } else b.edge.add(`${c.cells[0]},${c.cells[1]},${c.t}`);
    }
    return spaceTimeAstar(inst.map, inst.starts[agent], inst.goals[agent], b, dists[agent], counter);
  };
  const rootPaths = inst.starts.map((_, i) => plan(i, []));
  if (rootPaths.some((p) => !p)) return { paths: null, cost: Infinity, expanded: counter.n, nodes: 0, capped: false };
  let nextId = 0;
  const open = new MinHeap<CtNode>((p, q) => p.cost - q.cost || p.id - q.id);
  open.push({ id: nextId++, cons: [], paths: rootPaths as number[][], cost: sumOfCosts(rootPaths as number[][]) });
  let nodes = 0;
  while (open.size) {
    const n = open.pop()!;
    nodes++;
    const cf = conflicts(n.paths)[0];
    if (!cf) return { paths: n.paths, cost: n.cost, expanded: counter.n, nodes, capped: false };
    if (nodes >= cap) return { paths: null, cost: Infinity, expanded: counter.n, nodes, capped: true };
    for (const agent of [cf.a, cf.b]) {
      const c =
        cf.kind === "vertex"
          ? { agent, kind: "vertex" as const, cells: cf.cells, t: cf.t }
          : { agent, kind: "edge" as const, cells: agent === cf.a ? cf.cells : [cf.cells[1], cf.cells[0]], t: cf.t };
      const cons = [...n.cons, c];
      const p = plan(agent, cons);
      if (!p) continue;
      const paths = n.paths.slice();
      paths[agent] = p;
      open.push({ id: nextId++, cons, paths, cost: sumOfCosts(paths) });
    }
  }
  return { paths: null, cost: Infinity, expanded: counter.n, nodes, capped: false };
}

export interface MapfRow {
  density: number;
  agents: number;
  instances: number;
  /** instances CBS solved (optimal), and instances it gave up on */
  solved: number;
  capped: number;
  /** independent plans: mean conflicts, and instances with none */
  indepConflicts: number;
  indepFree: number;
  /** prioritized planning failures on instances CBS solved */
  prioFailed: number;
  /** mean (prioritized − optimal) sum of costs over instances both solved, and the number above optimal */
  prioExcess: number;
  prioAbove: number;
  /** mean CBS high-level nodes over solved instances */
  cbsNodes: number;
}

export function mapfRow(di: number, k: number, n = MAPF_INSTANCES, cap = CBS_CAP): MapfRow {
  const row: MapfRow = { density: MAPF_DENSITIES[di], agents: k, instances: n, solved: 0, capped: 0, indepConflicts: 0, indepFree: 0, prioFailed: 0, prioExcess: 0, prioAbove: 0, cbsNodes: 0 };
  let both = 0;
  for (let s = 0; s < n; s++) {
    const inst = mapfInstance(di, k, s);
    const ind = independent(inst);
    const cs = conflicts(ind.paths!).length;
    row.indepConflicts += cs;
    if (!cs) row.indepFree++;
    const c = cbs(inst, cap);
    if (c.capped) row.capped++;
    if (!c.paths) continue;
    row.solved++;
    row.cbsNodes += c.nodes;
    const p = prioritized(inst);
    if (!p.paths) {
      row.prioFailed++;
      continue;
    }
    both++;
    row.prioExcess += p.cost - c.cost;
    if (p.cost > c.cost) row.prioAbove++;
  }
  row.indepConflicts /= n;
  row.prioExcess /= both || 1;
  row.cbsNodes /= row.solved || 1;
  return row;
}
