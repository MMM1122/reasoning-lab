/**
 * Bounded-suboptimal conflict-based search with focal lists at both levels (in the spirit of ECBS: Barer, Sharon,
 * Stern and Felner, 2014). A focal list holds the entries whose value is within a factor w of the best lower bound,
 * and the search takes from it the entry with the fewest conflicts instead of the cheapest one.
 *
 * - Low level: space-time search for one agent where every step costs 1, so a state's g is its time and
 *   f = t + distance to goal. Among open states with f ≤ w · (min f over open), take the one whose partial path has
 *   the fewest conflicts with the other agents' current paths. The min f over open when the goal is taken is a lower
 *   bound on that agent's cost under its constraints; the path returned costs at most w times it.
 * - High level: each node keeps the sum of its agents' lower bounds (LB) and its sum of costs. Among open nodes with
 *   cost ≤ w · (min LB over open), take the one with the fewest conflicts; split on its first conflict as CBS does.
 *   The first conflict-free node taken costs at most w times the optimal sum of costs.
 *
 * With w = 1 both levels only break ties by conflicts, so the result is optimal.
 */
import { bfsFrom, conflicts, sumOfCosts, CBS_CAP, MAPF_DENSITIES, MAPF_HORIZON, MAPF_INSTANCES, mapfInstance, type Conflict, type MapfInstance } from "./mapf";
import type { Constraint } from "./cbsTree";
import { cbsTrace } from "./cbsTree";

const H = MAPF_HORIZON;
const vkey = (c: number, t: number) => c * (H + 1) + t;
export const ECBS_WEIGHTS = [1, 1.1, 1.5, 2];

function steps4(map: MapfInstance["map"], s: number): number[] {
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

export interface LowResult {
  path: number[];
  /** lower bound on this agent's cost under its constraints */
  lb: number;
}

/** Focal space-time search for one agent. `others` are the other agents' current paths (entries for this agent ignored). */
export function focalLow(inst: MapfInstance, agent: number, cons: Constraint[], others: number[][], w: number, dist: Int32Array, counter: { n: number }): LowResult | null {
  const start = inst.starts[agent];
  const goal = inst.goals[agent];
  const vertex = new Set<number>();
  const edge = new Set<string>();
  let goalBlockedUntil = -1;
  for (const c of cons) {
    if (c.agent !== agent) continue;
    if (c.kind === "vertex") {
      vertex.add(vkey(c.cells[0], c.t));
      if (c.cells[0] === goal) goalBlockedUntil = Math.max(goalBlockedUntil, c.t);
    } else edge.add(`${c.cells[0]},${c.cells[1]},${c.t}`);
  }
  if (dist[start] < 0 || vertex.has(vkey(start, 0))) return null;
  // occupancy of the other agents (they stay on their goals), and their moves for swap checks
  const occ = new Map<number, number>();
  const moves = new Set<string>();
  others.forEach((p, j) => {
    if (j === agent || !p) return;
    for (let t = 0; t <= H; t++) {
      const k = vkey(p[Math.min(t, p.length - 1)], t);
      occ.set(k, (occ.get(k) ?? 0) + 1);
    }
    for (let t = 1; t < p.length; t++) moves.add(`${p[t]},${p[t - 1]},${t}`);
  });
  interface S {
    c: number;
    t: number;
    f: number;
    d: number;
    parent: number;
    closed: boolean;
  }
  const states = new Map<number, S>();
  const open: number[] = [];
  const k0 = vkey(start, 0);
  states.set(k0, { c: start, t: 0, f: dist[start], d: occ.get(k0) ?? 0, parent: -1, closed: false });
  open.push(k0);
  while (open.length) {
    let fmin = Infinity;
    for (const k of open) fmin = Math.min(fmin, states.get(k)!.f);
    let bi = -1;
    let best: S | null = null;
    for (let i = 0; i < open.length; i++) {
      const s = states.get(open[i])!;
      if (s.f > w * fmin + 1e-9) continue;
      if (!best || s.d < best.d || (s.d === best.d && (s.f < best.f || (s.f === best.f && (s.t > best.t || (s.t === best.t && s.c < best.c)))))) {
        best = s;
        bi = i;
      }
    }
    const key = open[bi];
    open[bi] = open[open.length - 1];
    open.pop();
    const s = best!;
    s.closed = true;
    counter.n++;
    if (s.c === goal && s.t > goalBlockedUntil) {
      const path = [s.c];
      for (let k = s.parent; k >= 0; k = states.get(k)!.parent) path.unshift(states.get(k)!.c);
      return { path, lb: fmin };
    }
    if (s.t >= H) continue;
    for (const j of steps4(inst.map, s.c)) {
      if (dist[j] < 0) continue;
      const nt = s.t + 1;
      const nk = vkey(j, nt);
      if (vertex.has(nk) || edge.has(`${s.c},${j},${nt}`)) continue;
      const d = s.d + (occ.get(nk) ?? 0) + (moves.has(`${s.c},${j},${nt}`) ? 1 : 0);
      const old = states.get(nk);
      if (!old) {
        states.set(nk, { c: j, t: nt, f: nt + dist[j], d, parent: key, closed: false });
        open.push(nk);
      } else if (!old.closed && d < old.d) {
        old.d = d;
        old.parent = key;
      }
    }
  }
  return null;
}

export interface FocalEntry {
  id: number;
  lb: number;
  cost: number;
  conflicts: number;
}

/** The entry a focal list takes: fewest conflicts among entries with cost ≤ w · min LB; then lower cost, then lower id. */
export function focalPick(entries: FocalEntry[], w: number): FocalEntry {
  const minLb = Math.min(...entries.map((e) => e.lb));
  let best: FocalEntry | null = null;
  for (const e of entries) {
    if (e.cost > w * minLb + 1e-9) continue;
    if (!best || e.conflicts < best.conflicts || (e.conflicts === best.conflicts && (e.cost < best.cost || (e.cost === best.cost && e.id < best.id)))) best = e;
  }
  return best!;
}

export interface EcbsNode extends FocalEntry {
  parent: number | null;
  added: Constraint | null;
  paths: number[][];
  lbs: number[];
}

export interface EcbsSnapshot {
  node: number;
  minLb: number;
  openSize: number;
  focalSize: number;
  /** the 8 open entries with the lowest LB (then cost, then id), each flagged if it is in the focal list */
  top: (FocalEntry & { focal: boolean })[];
}

export interface EcbsResult {
  nodes: EcbsNode[];
  snapshots: EcbsSnapshot[];
  solution: number | null;
  capped: boolean;
  lowLevel: number;
}

export function ecbs(inst: MapfInstance, w: number, cap = CBS_CAP): EcbsResult {
  const counter = { n: 0 };
  const dists = inst.goals.map((g) => bfsFrom(inst.map, g));
  const nodes: EcbsNode[] = [];
  const snapshots: EcbsSnapshot[] = [];
  const res: EcbsResult = { nodes, snapshots, solution: null, capped: false, lowLevel: 0 };
  const rootPaths: number[][] = [];
  const rootLbs: number[] = [];
  for (let i = 0; i < inst.starts.length; i++) {
    const r = focalLow(inst, i, [], rootPaths, w, dists[i], counter);
    if (!r) return { ...res, lowLevel: counter.n };
    rootPaths.push(r.path);
    rootLbs.push(r.lb);
  }
  const make = (parent: number | null, added: Constraint | null, paths: number[][], lbs: number[]): EcbsNode => ({
    id: nodes.length,
    parent,
    added,
    paths,
    lbs,
    lb: lbs.reduce((a, b) => a + b, 0),
    cost: sumOfCosts(paths),
    conflicts: conflicts(paths).length,
  });
  nodes.push(make(null, null, rootPaths, rootLbs));
  const open = new Set<number>([0]);
  while (open.size) {
    let minLb = Infinity;
    for (const id of open) minLb = Math.min(minLb, nodes[id].lb);
    const bound = w * minLb + 1e-9;
    let pick: EcbsNode | null = null;
    let focalSize = 0;
    // the 8 lowest (LB, cost, id), kept sorted by insertion
    const top: EcbsNode[] = [];
    const before = (a: EcbsNode, b: EcbsNode) => a.lb - b.lb || a.cost - b.cost || a.id - b.id;
    for (const id of open) {
      const e = nodes[id];
      if (e.cost <= bound) {
        focalSize++;
        if (!pick || e.conflicts < pick.conflicts || (e.conflicts === pick.conflicts && (e.cost < pick.cost || (e.cost === pick.cost && e.id < pick.id)))) pick = e;
      }
      if (top.length < 8 || before(e, top[top.length - 1]) < 0) {
        let i = top.length;
        while (i > 0 && before(e, top[i - 1]) < 0) i--;
        top.splice(i, 0, e);
        if (top.length > 8) top.pop();
      }
    }
    pick = pick!;
    snapshots.push({ node: pick.id, minLb, openSize: open.size, focalSize, top: top.map((e) => ({ id: e.id, lb: e.lb, cost: e.cost, conflicts: e.conflicts, focal: e.cost <= bound })) });
    open.delete(pick.id);
    const n = nodes[pick.id];
    const cf: Conflict | undefined = conflicts(n.paths)[0];
    if (!cf) {
      res.solution = n.id;
      break;
    }
    if (snapshots.length >= cap) {
      res.capped = true;
      break;
    }
    const cons: Constraint[] = [];
    for (let m: EcbsNode | null = n; m && m.added; m = m.parent === null ? null : nodes[m.parent]) cons.push(m.added);
    for (const agent of [cf.a, cf.b]) {
      const c: Constraint =
        cf.kind === "vertex" ? { agent, kind: "vertex", cells: cf.cells, t: cf.t } : { agent, kind: "edge", cells: agent === cf.a ? cf.cells : [cf.cells[1], cf.cells[0]], t: cf.t };
      const r = focalLow(inst, agent, [...cons, c], n.paths, w, dists[agent], counter);
      if (!r) continue;
      const paths = n.paths.slice();
      paths[agent] = r.path;
      const lbs = n.lbs.slice();
      lbs[agent] = r.lb;
      const child = make(n.id, c, paths, lbs);
      nodes.push(child);
      open.add(child.id);
    }
  }
  res.lowLevel = counter.n;
  return res;
}

export interface EcbsRow {
  density: number;
  agents: number;
  w: number;
  instances: number;
  solved: number;
  /** over instances solved by this w and by optimal CBS (cardinal first): mean expanded nodes, mean low-level
   * expansions, mean and worst cost ratio against the optimal sum of costs */
  compared: number;
  nodes: number;
  low: number;
  meanRatio: number;
  worstRatio: number;
  /** compared instances where the returned cost was above optimal */
  above: number;
}

/** Rows for every weight on one (density, agent count); optimal costs from cardinal-first CBS. */
export function ecbsRows(di: number, k: number, n = MAPF_INSTANCES, cap = CBS_CAP): EcbsRow[] {
  const rows = ECBS_WEIGHTS.map((w): EcbsRow => ({ density: MAPF_DENSITIES[di], agents: k, w, instances: n, solved: 0, compared: 0, nodes: 0, low: 0, meanRatio: 0, worstRatio: 0, above: 0 }));
  for (let s = 0; s < n; s++) {
    const inst = mapfInstance(di, k, s);
    const opt = cbsTrace(inst, "cardinal", cap);
    const best = opt.solution === null ? null : opt.nodes[opt.solution].cost;
    ECBS_WEIGHTS.forEach((w, i) => {
      const r = ecbs(inst, w, cap);
      const row = rows[i];
      if (r.solution === null) return;
      row.solved++;
      if (best === null) return;
      const cost = r.nodes[r.solution].cost;
      row.compared++;
      row.nodes += r.snapshots.length;
      row.low += r.lowLevel;
      row.meanRatio += cost / best;
      row.worstRatio = Math.max(row.worstRatio, cost / best);
      if (cost > best) row.above++;
    });
  }
  for (const row of rows) {
    const d = row.compared || 1;
    row.nodes /= d;
    row.low /= d;
    row.meanRatio = row.compared ? row.meanRatio / d : 0;
  }
  return rows;
}
