/**
 * R-max (after Brafman and Tennenholtz, "R-MAX: a general polynomial time algorithm for near-optimal reinforcement
 * learning", IJCAI 2001) against ε-greedy and optimistic Q-learning, on seeded gridworlds with a small reward near
 * the start and a larger one further away.
 *
 * R-max learns a model. A state–action pair is "known" once it has been tried m times; from then on its model is the
 * empirical distribution of those m outcomes (with their rewards) and is not changed again. Every unknown pair is
 * treated as if it earned the largest return possible, VMAX, at once. After each step that makes a pair known, the
 * agent replans by value iteration on this optimistic model and then acts greedily (ties in N, E, S, W order). The
 * paper's unknown pairs lead to a fictitious state paying R_max forever, worth R_max/(1 − γ); in these grids the only
 * rewards are for entering a terminal cell, so no episode can earn more than VMAX = 1, and we use that tighter bound.
 * Q-learning (α 0.1) explores with ε = 0.1 from Q = 0, or greedily from Q = 1 ("optimistic").
 */
import { mulberry32 } from "@/lib/random/rng";
import { ACTIONS, parseGrid, policyEvaluation, transitions, valueIteration, type Action, type GridMDP, type Policy } from "./mdp";
import { sampleTransition } from "./rl";

export const RMAX_SEED = 180000;
export const RMAX_SIZE = 8;
export const RMAX_DENSITY = 0.15;
export const RMAX_VMAX = 1;
export const RMAX_STEPS = 20000;
export const RMAX_EPISODE_CAP = 200;
export const RMAX_CHECK = 250;
export const RMAX_NEAR = 0.02;
export const RMAX_SMALL = 0.3;

export interface RmaxGrid {
  m: GridMDP;
  start: [number, number];
}

function bfs(m: GridMDP, r0: number, c0: number): number[][] {
  const d = m.cells.map((row) => row.map(() => Infinity));
  d[r0][c0] = 0;
  const q: [number, number][] = [[r0, c0]];
  for (let k = 0; k < q.length; k++) {
    const [r, c] = q[k];
    if (m.cells[r][c].terminal) continue;
    for (const [dr, dc] of [[-1, 0], [0, 1], [1, 0], [0, -1]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nc >= 0 && nr < m.rows && nc < m.cols && !m.cells[nr][nc].wall && d[nr][nc] === Infinity) {
        d[nr][nc] = d[r][c] + 1;
        q.push([nr, nc]);
      }
    }
  }
  return d;
}

/**
 * An 8 × 8 grid with 15% walls, start in the bottom-left corner, a small terminal s (+0.3) exactly 3 moves away and
 * a large terminal B (+1) at least 10 moves away, both reachable; γ 0.95, intended move 0.8, no step reward.
 */
export function rmaxGrid(s: number): RmaxGrid {
  const n = RMAX_SIZE;
  const start: [number, number] = [n - 1, 0];
  for (let attempt = 0; ; attempt++) {
    const rng = mulberry32(RMAX_SEED + 1000 * attempt + s);
    const rows: string[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => (rng() < RMAX_DENSITY ? "#" : ".")));
    rows[start[0]][start[1]] = ".";
    const u = rng();
    const v = rng();
    const d = bfs(parseGrid(rows.map((r) => r.join("")), {}), start[0], start[1]);
    const near: [number, number][] = [];
    const far: [number, number][] = [];
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) {
        if (d[r][c] === 3) near.push([r, c]);
        if (d[r][c] >= 10 && d[r][c] < Infinity) far.push([r, c]);
      }
    if (!near.length || !far.length) continue;
    const [sr, sc] = near[Math.floor(u * near.length)];
    const [br, bc] = far[Math.floor(v * far.length)];
    rows[sr][sc] = "s";
    rows[br][bc] = "B";
    const m = parseGrid(rows.map((r) => r.join("")), { s: RMAX_SMALL, B: 1 }, { gamma: 0.95, pIntended: 0.8, stepReward: 0 });
    // terminals are marked by upper-case letters in parseGrid, so mark s terminal by hand
    m.cells[sr][sc].terminal = true;
    if (bfs(m, start[0], start[1])[br][bc] === Infinity) continue;
    return { m, start };
  }
}

export type RmaxAlgo = "rmax" | "qeps" | "qopt";

export interface RmaxRun {
  /** reward collected in each finished episode */
  episodeRewards: number[];
  /** true start value of the greedy policy at each checkpoint (every RMAX_CHECK steps) */
  checkValues: number[];
  /** first checkpoint step from which the greedy policy stays within RMAX_NEAR of V*(start); null if never */
  nearAt: number | null;
  /** for R-max: the step at which each pair became known, as [state·4 + action, step] */
  knownAt: [number, number][];
  /** the agent's path in its last episode */
  lastPath: number[];
  /** R-max's greedy action at the start after each replanning, as [step, action] */
  startPlan: [number, Action][];
  /** at each checkpoint: the greedy action of every cell (N, E, S, W, or . for walls and terminals), row by row */
  checkPolicies: string[];
  /** at each checkpoint: for every cell, how many of its four actions are known (R-max: tried m times) or tried (Q-learning) */
  checkKnown: string[];
  /** total reward collected over the run */
  total: number;
}

const idx = (m: GridMDP, r: number, c: number) => r * m.cols + c;

/** Q from value iteration on R-max's optimistic model */
export function planRmax(m: GridMDP, known: Uint8Array, model: Map<number, { p: number; r: number; s2: number }[]>): Float64Array {
  const N = m.rows * m.cols;
  const Q = new Float64Array(N * 4);
  const V = new Float64Array(N);
  for (let it = 0; it < 5000; it++) {
    let delta = 0;
    for (let s = 0; s < N; s++) {
      const [r, c] = [Math.floor(s / m.cols), s % m.cols];
      if (m.cells[r][c].wall || m.cells[r][c].terminal) continue;
      let best = -Infinity;
      for (let a = 0; a < 4; a++) {
        let q = RMAX_VMAX;
        if (known[s * 4 + a]) {
          q = 0;
          for (const o of model.get(s * 4 + a)!) q += o.p * (o.r + m.gamma * V[o.s2]);
        }
        Q[s * 4 + a] = q;
        if (q > best) best = q;
      }
      delta = Math.max(delta, Math.abs(best - V[s]));
      V[s] = best;
    }
    if (delta < 1e-9) break;
  }
  return Q;
}

function greedyOf(Q: Float64Array, s: number): number {
  let b = 0;
  for (let a = 1; a < 4; a++) if (Q[s * 4 + a] > Q[s * 4 + b] + 1e-12) b = a;
  return b;
}

export function rmaxRun(g: RmaxGrid, algo: RmaxAlgo, mKnown: number, seed: number, steps = RMAX_STEPS): RmaxRun {
  const { m, start } = g;
  const rng = mulberry32(seed);
  const N = m.rows * m.cols;
  const vStar = valueIteration(m, 1e-10, 5000).at(-1)!.V[start[0]][start[1]];
  let Q: Float64Array<ArrayBufferLike> = new Float64Array(N * 4).fill(algo === "qopt" ? RMAX_VMAX : 0);
  if (algo === "rmax") Q.fill(RMAX_VMAX);
  for (let s = 0; s < N; s++) {
    const [r, c] = [Math.floor(s / m.cols), s % m.cols];
    if (m.cells[r][c].terminal) for (let a = 0; a < 4; a++) Q[s * 4 + a] = 0;
  }
  const counts = new Uint32Array(N * 4);
  const known = new Uint8Array(N * 4);
  const samples = new Map<number, Map<number, { n: number; r: number }>>();
  const model = new Map<number, { p: number; r: number; s2: number }[]>();
  const knownAt: [number, number][] = [];
  const startPlan: [number, Action][] = [];
  const s0 = idx(m, start[0], start[1]);
  if (algo === "rmax") startPlan.push([0, ACTIONS[greedyOf(Q, s0)]]);
  const episodeRewards: number[] = [];
  const checkValues: number[] = [];
  const checkPolicies: string[] = [];
  const checkKnown: string[] = [];
  let total = 0;
  let path: number[] = [s0];
  let lastPath: number[] = [];
  let [r, c] = start;
  let epSteps = 0;
  let epReward = 0;
  const policyOf = (): Policy => m.cells.map((row, rr) => row.map((cell, cc) => (cell.wall || cell.terminal ? null : ACTIONS[greedyOf(Q, idx(m, rr, cc))])));
  for (let t = 1; t <= steps; t++) {
    const s = idx(m, r, c);
    const a = algo === "qeps" && rng() < 0.1 ? Math.floor(rng() * 4) : greedyOf(Q, s);
    const nx = sampleTransition(m, r, c, ACTIONS[a], rng);
    const s2 = idx(m, nx.r, nx.c);
    const done = m.cells[nx.r][nx.c].terminal;
    counts[s * 4 + a]++;
    if (algo === "rmax") {
      const k = s * 4 + a;
      if (!known[k]) {
        if (!samples.has(k)) samples.set(k, new Map());
        const e = samples.get(k)!.get(s2);
        if (e) e.n++;
        else samples.get(k)!.set(s2, { n: 1, r: nx.reward });
        if (counts[k] >= mKnown) {
          known[k] = 1;
          model.set(k, [...samples.get(k)!].map(([to, o]) => ({ p: o.n / counts[k], r: o.r, s2: to })));
          knownAt.push([k, t]);
          Q = planRmax(m, known, model);
          startPlan.push([t, ACTIONS[greedyOf(Q, s0)]]);
        }
      }
    } else {
      const target = nx.reward + (done ? 0 : m.gamma * Q[s2 * 4 + greedyOf(Q, s2)]);
      Q[s * 4 + a] += 0.1 * (target - Q[s * 4 + a]);
    }
    epReward += nx.reward;
    epSteps++;
    path.push(s2);
    if (done || epSteps >= RMAX_EPISODE_CAP) {
      episodeRewards.push(epReward);
      lastPath = path;
      path = [s0];
      [r, c] = start;
      epSteps = 0;
      epReward = 0;
    } else [r, c] = [nx.r, nx.c];
    total += nx.reward;
    if (t % RMAX_CHECK === 0) {
      const pol = policyOf();
      checkValues.push(policyEvaluation(m, pol, 1e-9, 3000).V[start[0]][start[1]]);
      checkPolicies.push(pol.map((row) => row.map((x) => x ?? ".").join("")).join(""));
      let kn = "";
      for (let q = 0; q < N; q++) {
        let k = 0;
        for (let b = 0; b < 4; b++) if (algo === "rmax" ? known[q * 4 + b] : counts[q * 4 + b] > 0) k++;
        kn += k;
      }
      checkKnown.push(kn);
    }
  }
  let nearAt: number | null = null;
  for (let i = checkValues.length - 1; i >= 0 && Math.abs(checkValues[i] - vStar) <= RMAX_NEAR; i--) nearAt = (i + 1) * RMAX_CHECK;
  return { episodeRewards, checkValues, nearAt, knownAt, lastPath, startPlan, checkPolicies, checkKnown, total };
}

export const RMAX_MS = [1, 3, 10, 30];
export const RMAX_PROBLEMS = 30;
export type RmaxMethod = "qeps" | "qopt" | `rmax${number}`;
export const RMAX_METHODS: RmaxMethod[] = ["qeps", "qopt", ...RMAX_MS.map((k) => `rmax${k}` as RmaxMethod)];

export interface RmaxRow {
  method: RmaxMethod;
  /** runs whose greedy policy ends within RMAX_NEAR of V*(start) and stays there */
  near: number;
  /** mean step from which it does, over those runs */
  nearAt: number;
  /** mean reward per episode over the whole run */
  perEpisode: number;
  /** mean episodes finished */
  episodes: number;
  /** mean reward collected over the run */
  total: number;
  /** mean true start value of the final greedy policy / V*(start) */
  finalRatio: number;
  /** runs whose final greedy policy heads for the small terminal s (following each move's most likely outcome) */
  toSmall: number;
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;
const r1 = (x: number) => Math.round(x * 10) / 10;

export function rmaxMethodRun(g: RmaxGrid, method: RmaxMethod, s: number): RmaxRun {
  const seed = RMAX_SEED + 500000 + 1000 * s + 1;
  return method === "qeps" || method === "qopt" ? rmaxRun(g, method, 0, seed) : rmaxRun(g, "rmax", Number(method.slice(4)), seed);
}

export function rmaxRows(problems = RMAX_PROBLEMS): RmaxRow[] {
  const grids = Array.from({ length: problems }, (_, s) => rmaxGrid(s));
  const vStars = grids.map((g) => valueIteration(g.m, 1e-10, 5000).at(-1)!.V[g.start[0]][g.start[1]]);
  return RMAX_METHODS.map((method) => {
    let near = 0, nearAt = 0, per = 0, eps = 0, ratio = 0, total = 0, toSmall = 0;
    grids.forEach((g, s) => {
      const run = rmaxMethodRun(g, method, s);
      if (run.nearAt !== null) {
        near++;
        nearAt += run.nearAt;
      }
      per += run.episodeRewards.reduce((a, b) => a + b, 0) / Math.max(1, run.episodeRewards.length);
      eps += run.episodeRewards.length;
      total += run.total;
      if (rmaxPolicyTarget(g, run.checkPolicies[run.checkPolicies.length - 1]) === "s") toSmall++;
      ratio += run.checkValues[run.checkValues.length - 1] / vStars[s];
    });
    return { method, near, nearAt: r1(nearAt / Math.max(1, near)), perEpisode: r3(per / problems), episodes: r1(eps / problems), total: r1(total / problems), finalRatio: r3(ratio / problems), toSmall };
  });
}

/** which terminal the optimal policy heads for from the start: the share of V*(start) explained by B */
export function rmaxOptimalTarget(g: RmaxGrid): "B" | "s" {
  const { m, start } = g;
  const V = valueIteration(m, 1e-10, 5000).at(-1)!.V;
  // follow the optimal policy's most likely outcome from the start until a terminal
  let [r, c] = start;
  for (let k = 0; k < 200 && !m.cells[r][c].terminal; k++) {
    let best: Action = "N";
    let bv = -Infinity;
    for (const a of ACTIONS) {
      let q = 0;
      for (const o of transitions(m, r, c, a)) q += o.p * (o.reward + m.gamma * V[o.r][o.c]);
      if (q > bv + 1e-12) {
        bv = q;
        best = a;
      }
    }
    const outs = transitions(m, r, c, best);
    const top = outs.reduce((x, y) => (y.p > x.p ? y : x));
    [r, c] = [top.r, top.c];
  }
  return m.cells[r][c].reward >= 1 ? "B" : "s";
}

/** where a greedy policy (a checkPolicies string) leads from the start, following each move's most likely outcome */
export function rmaxPolicyTarget(g: RmaxGrid, policy: string): "B" | "s" | "none" {
  const { m, start } = g;
  let [r, c] = start;
  const seen = new Set<number>();
  while (!m.cells[r][c].terminal) {
    const i = r * m.cols + c;
    if (seen.has(i)) return "none";
    seen.add(i);
    const outs = transitions(m, r, c, policy[i] as Action);
    const top = outs.reduce((x, y) => (y.p > x.p ? y : x));
    [r, c] = [top.r, top.c];
  }
  return m.cells[r][c].reward >= 1 ? "B" : "s";
}
