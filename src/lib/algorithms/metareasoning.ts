/**
 * EXPLORATORY RESEARCH SANDBOX — not verified course content.
 *
 * Three search agents on identical seeded environments with a hidden goal, a misleading local signal
 * (pointing into a dead-end pocket with probability 1 − reliability), optional coarse global information,
 * and a limited computational budget. Every expansion costs 1; every meta-evaluation costs `metaCost`;
 * every strategy switch costs `switchCost`. All costs are charged against the same budget.
 */
import { mulberry32, randInt, type RNG } from "@/lib/random/rng";

export interface MetaEnvParams {
  size: number;
  wallDensity: number;
  /** probability that the local signal points to the true goal */
  reliability: number;
  /** probability that coarse global information (goal region) is available */
  globalInfo: number;
  /** goal becomes directly visible when an expanded node is within this Manhattan radius */
  radius: number;
}

export interface MetaAgentParams {
  budget: number;
  metaFrequency: number;
  metaCost: number;
  switchCost: number;
}

export interface MetaEnv {
  size: number;
  walls: boolean[][];
  start: [number, number];
  goal: [number, number];
  decoy: [number, number];
  /** cells forming the walled dead-end pocket around the decoy */
  pocket: Set<string>;
  misleading: boolean;
  globalAvailable: boolean;
  goalRegionCenter: [number, number];
  optimalLength: number;
  seed: number;
}

export type AgentKind = "fixed" | "local" | "meta";
export type Strategy = "signal" | "global" | "systematic" | "interleave";
export type MetaDecision = "continue" | "switch-heuristic" | "expand-region" | "restart" | "reallocate";

export interface MetaEvent {
  at: number;
  decision: MetaDecision;
  reason: string;
  features: { stagnation: number; deadEnds: number; remaining: number; altValue: number };
}

export interface MetaRunFrame {
  t: number;
  expanded: string[];
  frontierSize: number;
  current: string;
  strategy: Strategy;
  costUsed: number;
}

export interface MetaRunResult {
  agent: AgentKind;
  success: boolean;
  expansions: number;
  totalCost: number;
  metaOverhead: number;
  switchOverhead: number;
  switches: number;
  unproductive: number;
  pathLength: number | null;
  quality: number | null;
  events: MetaEvent[];
  frames: MetaRunFrame[];
  path: string[];
}

const key = (r: number, c: number) => `${r},${c}`;
const unkey = (s: string) => s.split(",").map(Number) as [number, number];
const man = (a: [number, number], b: [number, number]) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
const NB: [number, number][] = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
];

function bfsLength(size: number, walls: boolean[][], s: [number, number], g: [number, number]): number {
  const dist = new Map<string, number>([[key(...s), 0]]);
  const q: [number, number][] = [s];
  while (q.length) {
    const cur = q.shift()!;
    if (cur[0] === g[0] && cur[1] === g[1]) return dist.get(key(...cur))!;
    for (const [dr, dc] of NB) {
      const r = cur[0] + dr,
        c = cur[1] + dc;
      if (r < 0 || c < 0 || r >= size || c >= size || walls[r][c] || dist.has(key(r, c))) continue;
      dist.set(key(r, c), dist.get(key(...cur))! + 1);
      q.push([r, c]);
    }
  }
  return -1;
}

export function generateMetaEnv(seed: number, p: MetaEnvParams): MetaEnv {
  for (let attempt = 0; attempt < 50; attempt++) {
    const rng = mulberry32(seed * 7919 + attempt);
    const n = p.size;
    const walls = Array.from({ length: n }, () => Array(n).fill(false) as boolean[]);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) walls[r][c] = rng() < p.wallDensity;
    const start: [number, number] = [n - 2, 1];
    // goal and decoy in opposite far corners (randomly assigned) so the signal matters
    const corners: [number, number][] = [
      [randInt(rng, 1, 4), randInt(rng, n - 5, n - 2)],
      [randInt(rng, 1, 4), randInt(rng, 1, 5)],
    ];
    const swap = rng() < 0.5;
    const goal = swap ? corners[1] : corners[0];
    const decoy = swap ? corners[0] : corners[1];
    // build a U-shaped pocket around the decoy: a dead end that opens toward the start
    const pocket = new Set<string>();
    const [dr, dc] = decoy;
    for (let r = dr - 2; r <= dr + 2; r++)
      for (let c = dc - 3; c <= dc + 3; c++) {
        if (r < 0 || c < 0 || r >= n || c >= n) continue;
        const border = r === dr - 2 || c === dc - 3 || c === dc + 3;
        walls[r][c] = border;
        if (!border) pocket.add(key(r, c));
      }
    // keep start, goal, and immediate surroundings open
    for (const [r, c] of [start, goal]) {
      walls[r][c] = false;
      for (const [a, b] of NB) if (r + a >= 0 && c + b >= 0 && r + a < n && c + b < n) walls[r + a][c + b] = false;
    }
    const L = bfsLength(n, walls, start, goal);
    if (L < 0) continue;
    const misleading = rng() >= p.reliability;
    const globalAvailable = rng() < p.globalInfo;
    const regionSize = Math.ceil(n / 3);
    const gr = Math.floor(goal[0] / regionSize),
      gc = Math.floor(goal[1] / regionSize);
    return {
      size: n,
      walls,
      start,
      goal,
      decoy,
      pocket,
      misleading,
      globalAvailable,
      goalRegionCenter: [Math.min(n - 1, gr * regionSize + Math.floor(regionSize / 2)), Math.min(n - 1, gc * regionSize + Math.floor(regionSize / 2))],
      optimalLength: L,
      seed,
    };
  }
  throw new Error("Could not generate a solvable environment");
}

/** Priority (lower = better) of a cell under a strategy. */
function priority(env: MetaEnv, s: Strategy, cell: [number, number], g: number, rng: RNG): number {
  switch (s) {
    case "signal":
      // local signal: distance to what the signal believes is the goal, plus small noise
      return man(cell, env.misleading ? env.decoy : env.goal) + rng() * 0.3;
    case "global":
      return env.globalAvailable ? man(cell, env.goalRegionCenter) + rng() * 0.3 : g;
    case "systematic":
      return g; // breadth-first in path cost: expands the region uniformly
    case "interleave":
      return 0; // handled by caller
  }
}

export function runMetaAgent(env: MetaEnv, kind: AgentKind, ap: MetaAgentParams, radius: number, recordFrames = false): MetaRunResult {
  const rng = mulberry32(env.seed * 31 + (kind === "fixed" ? 1 : kind === "local" ? 2 : 3));
  type Entry = { cell: [number, number]; g: number };
  let frontier: Entry[] = [{ cell: env.start, g: 0 }];
  const parent = new Map<string, string | null>([[key(...env.start), null]]);
  let explored = new Set<string>();
  const expandedOrder: string[] = [];
  let strategy: Strategy = "signal";
  let interleaveTurn = 0;
  let cost = 0,
    metaOverhead = 0,
    switchOverhead = 0,
    switches = 0,
    unproductive = 0,
    expansions = 0;
  let bestH = Infinity,
    sinceImprove = 0,
    deadEnds = 0;
  let localPerturb = 0;
  const events: MetaEvent[] = [];
  const frames: MetaRunFrame[] = [];
  let goalSeen = false;

  const pop = (): Entry => {
    let eff: Strategy = strategy;
    if (strategy === "interleave") {
      eff = interleaveTurn++ % 2 === 0 ? "signal" : env.globalAvailable ? "global" : "systematic";
    }
    if (goalSeen) {
      let bi = 0;
      for (let i = 1; i < frontier.length; i++) if (man(frontier[i].cell, env.goal) < man(frontier[bi].cell, env.goal)) bi = i;
      return frontier.splice(bi, 1)[0];
    }
    if (localPerturb > 0) {
      localPerturb--;
      return frontier.splice(Math.floor(rng() * frontier.length), 1)[0];
    }
    let bi = 0,
      bp = Infinity;
    for (let i = 0; i < frontier.length; i++) {
      const pr = priority(env, eff, frontier[i].cell, frontier[i].g, rng);
      if (pr < bp) {
        bp = pr;
        bi = i;
      }
    }
    return frontier.splice(bi, 1)[0];
  };

  const doSwitch = (to: Strategy, decision: MetaDecision, reason: string, feats: MetaEvent["features"]) => {
    cost += ap.switchCost;
    switchOverhead += ap.switchCost;
    switches++;
    strategy = to;
    events.push({ at: expansions, decision, reason, features: feats });
  };

  while (frontier.length && cost < ap.budget) {
    const cur = pop();
    const ck = key(...cur.cell);
    if (explored.has(ck)) continue;
    explored.add(ck);
    expandedOrder.push(ck);
    expansions++;
    cost += 1;
    if (env.pocket.has(ck)) unproductive++;
    if (man(cur.cell, env.goal) <= radius) goalSeen = true;
    if (cur.cell[0] === env.goal[0] && cur.cell[1] === env.goal[1]) {
      const path: string[] = [];
      let p: string | null = ck;
      while (p) {
        path.unshift(p);
        p = parent.get(p) ?? null;
      }
      if (recordFrames) frames.push({ t: expansions, expanded: expandedOrder.slice(), frontierSize: frontier.length, current: ck, strategy, costUsed: cost });
      return { agent: kind, success: true, expansions, totalCost: cost, metaOverhead, switchOverhead, switches, unproductive, pathLength: path.length - 1, quality: env.optimalLength / (path.length - 1), events, frames, path };
    }
    let added = 0;
    for (const [dr, dc] of NB) {
      const r = cur.cell[0] + dr,
        c = cur.cell[1] + dc;
      if (r < 0 || c < 0 || r >= env.size || c >= env.size || env.walls[r][c]) continue;
      const nk = key(r, c);
      if (explored.has(nk) || frontier.some((e) => e.cell[0] === r && e.cell[1] === c)) continue;
      parent.set(nk, ck);
      frontier.push({ cell: [r, c], g: cur.g + 1 });
      added++;
    }
    if (!added) deadEnds++;
    // progress as measured by the agent's own active heuristic
    const h = man(cur.cell, env.misleading ? env.decoy : env.goal);
    if (h < bestH) {
      bestH = h;
      sinceImprove = 0;
    } else sinceImprove++;

    if (recordFrames && (expansions % 2 === 0 || expansions < 40)) frames.push({ t: expansions, expanded: expandedOrder.slice(), frontierSize: frontier.length, current: ck, strategy, costUsed: cost });

    // ---- Agent B: local adaptation — react to immediate stagnation with a short random perturbation
    if (kind === "local" && sinceImprove >= 4 && !added) localPerturb = 3;

    // ---- Agent C: meta-level reasoning at a fixed frequency
    if (kind === "meta" && expansions % ap.metaFrequency === 0) {
      cost += ap.metaCost;
      metaOverhead += ap.metaCost;
      const remaining = (ap.budget - cost) / ap.budget;
      const altValue = env.globalAvailable ? 0.8 : 0.4;
      const feats = { stagnation: sinceImprove, deadEnds, remaining: Math.round(remaining * 100) / 100, altValue };
      const stagnating = sinceImprove >= ap.metaFrequency;
      if (!stagnating || strategy !== "signal" && strategy !== "interleave") {
        events.push({ at: expansions, decision: "continue", reason: stagnating ? "Already switched; keep the current strategy." : "Signal still improving.", features: feats });
      } else if (remaining * ap.budget < ap.switchCost * 2) {
        events.push({ at: expansions, decision: "continue", reason: "Too little budget left to afford a switch.", features: feats });
      } else if (strategy === "signal" && deadEnds >= 3 && env.globalAvailable) {
        doSwitch("global", "switch-heuristic", "Stagnation and repeated dead ends; global information available → switch heuristic.", feats);
      } else if (strategy === "signal" && deadEnds >= 3 && remaining > 0.6) {
        // plenty of budget, no global info: restart from scratch with systematic exploration
        explored = new Set<string>();
        frontier = [{ cell: env.start, g: 0 }];
        parent.clear();
        parent.set(key(...env.start), null);
        doSwitch("systematic", "restart", "Strong stagnation early in the budget and no global information → restart with systematic search.", feats);
      } else if (strategy === "signal" && deadEnds >= 3) {
        doSwitch("systematic", "expand-region", "Stagnation with dead ends → widen the search region from the current frontier.", feats);
      } else if (strategy === "signal") {
        doSwitch("interleave", "reallocate", "Mild stagnation → split effort between local signal and the alternative.", feats);
      } else {
        doSwitch(env.globalAvailable ? "global" : "systematic", "switch-heuristic", "Interleaving is not improving → commit to the alternative.", feats);
      }
    }
  }
  return {
    agent: kind,
    success: false,
    expansions,
    totalCost: cost,
    metaOverhead,
    switchOverhead,
    switches,
    unproductive,
    pathLength: null,
    quality: null,
    events,
    frames,
    path: [],
  };
}

export interface BatchRow {
  seed: number;
  agent: AgentKind;
  success: boolean;
  expansions: number;
  totalCost: number;
  metaOverhead: number;
  switches: number;
  unproductive: number;
  quality: number | null;
  misleading: boolean;
  globalAvailable: boolean;
}

/** Run all three agents on the same seeded environments. */
export function runBatch(seeds: number[], ep: MetaEnvParams, ap: MetaAgentParams): BatchRow[] {
  const rows: BatchRow[] = [];
  for (const seed of seeds) {
    const env = generateMetaEnv(seed, ep);
    for (const kind of ["fixed", "local", "meta"] as AgentKind[]) {
      const r = runMetaAgent(env, kind, ap, ep.radius);
      rows.push({
        seed,
        agent: kind,
        success: r.success,
        expansions: r.expansions,
        totalCost: r.totalCost,
        metaOverhead: r.metaOverhead,
        switches: r.switches,
        unproductive: r.unproductive,
        quality: r.quality,
        misleading: env.misleading,
        globalAvailable: env.globalAvailable,
      });
    }
  }
  return rows;
}

export const unkeyCell = unkey;

/* ---------------- Parameter sweep ---------------- */

export type SweepParam = "reliability" | "globalInfo" | "radius" | "size" | "wallDensity" | "budget" | "metaFrequency" | "metaCost" | "switchCost";

/** Parameters that change the generated world itself (not just what the agents see or spend). */
export const GENERATOR_PARAMS: SweepParam[] = ["size", "wallDensity"];

export const SWEEP_VALUES: Record<SweepParam, number[]> = {
  reliability: [0.1, 0.3, 0.5, 0.7, 0.9],
  globalInfo: [0, 0.25, 0.5, 0.75, 1],
  radius: [1, 2, 3, 4],
  size: [12, 16, 20, 24, 28],
  wallDensity: [0, 0.08, 0.16, 0.24, 0.3],
  budget: [100, 150, 200, 300, 400],
  metaFrequency: [3, 5, 10, 20, 40],
  metaCost: [0, 1, 2, 4, 8],
  switchCost: [0, 5, 10, 20, 40],
};

export interface SweepPoint {
  value: number;
  agent: AgentKind;
  successRate: number;
  meanCost: number;
  meanOverhead: number;
  n: number;
}

/** Apply one parameter value on top of a base configuration (environment and agent parameters are kept separate). */
export function withParam(ep: MetaEnvParams, ap: MetaAgentParams, param: SweepParam, value: number): { ep: MetaEnvParams; ap: MetaAgentParams } {
  if (param === "reliability" || param === "globalInfo" || param === "radius" || param === "size" || param === "wallDensity") return { ep: { ...ep, [param]: value }, ap };
  return { ep, ap: { ...ap, [param]: value } };
}

/**
 * Vary one parameter while holding everything else fixed. Every value is run on the same seeds,
 * so differences between points come from the parameter (and its interaction with these environments), not from new random worlds.
 * Exception: a generator parameter (size, wall density) changes the worlds themselves, so seed s at one value is a different maze
 * from seed s at another. Within one value, all three agents still face identical worlds.
 */
export function runSweep(param: SweepParam, values: number[], seeds: number[], ep: MetaEnvParams, ap: MetaAgentParams): SweepPoint[] {
  const out: SweepPoint[] = [];
  for (const value of values) {
    const cfg = withParam(ep, ap, param, value);
    const rows = runBatch(seeds, cfg.ep, cfg.ap);
    for (const agent of ["fixed", "local", "meta"] as AgentKind[]) {
      const rs = rows.filter((r) => r.agent === agent);
      const avg = (f: (r: BatchRow) => number) => rs.reduce((a, r) => a + f(r), 0) / rs.length;
      out.push({ value, agent, successRate: avg((r) => (r.success ? 1 : 0)), meanCost: avg((r) => r.totalCost), meanOverhead: avg((r) => r.metaOverhead), n: rs.length });
    }
  }
  return out;
}

export interface Sweep2Cell {
  a: number;
  b: number;
  points: SweepPoint[];
  /** meta success rate − fixed success rate */
  successGap: number;
  /** meta mean total cost − fixed mean total cost (negative = meta cheaper) */
  costGap: number;
}

/** Two-factor sweep: every (a, b) pair runs on the same seeds. paramA and paramB must differ. */
export function runSweep2(paramA: SweepParam, valuesA: number[], paramB: SweepParam, valuesB: number[], seeds: number[], ep: MetaEnvParams, ap: MetaAgentParams): Sweep2Cell[] {
  if (paramA === paramB) throw new Error("A two-factor sweep needs two different parameters");
  const cells: Sweep2Cell[] = [];
  for (const a of valuesA) {
    const base = withParam(ep, ap, paramA, a);
    const pts = runSweep(paramB, valuesB, seeds, base.ep, base.ap);
    for (const b of valuesB) {
      const points = pts.filter((p) => p.value === b);
      const get = (k: AgentKind) => points.find((p) => p.agent === k)!;
      cells.push({ a, b, points, successGap: get("meta").successRate - get("fixed").successRate, costGap: get("meta").meanCost - get("fixed").meanCost });
    }
  }
  return cells;
}
