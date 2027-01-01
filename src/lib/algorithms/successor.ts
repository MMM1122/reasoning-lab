/**
 * The successor representation (Dayan, Neural Computation 1993) on a corridor whose reward changes after learning,
 * against Q-learning and a model-based planner, in the spirit of the revaluation tests of Momennejad et al.
 * (Nature Human Behaviour 2017).
 *
 * Corridor: cells 0..12; 0 (A) and 12 (B) are terminal and pay their reward on entry; every other move pays 0.
 * Actions L / R move one cell (deterministic). γ = 0.8. Before the change A pays 1 and B 0.5; after it, B pays 3.
 *
 * The successor representation is learned for state–action pairs so the agent can choose actions:
 * M(s, a, x) = expected discounted number of visits to x, starting in s, taking a, then following the greedy
 * policy. Q(s, a) = Σ_x M(s, a, x) w(x), where w(x) is the reward for entering x (learned from experience:
 * terminal rewards are seen on entry). TD update after s –a→ s′, with a′ the greedy action in s′ (off-policy, as
 * Q-learning bootstraps from the best next action, so exploration does not bias it):
 * M(s, a) ← M(s, a) + α (e_s + γ M(s′, a′) − M(s, a)), with M(s′, ·) = e_s′ when s′ is terminal.
 */
import { mulberry32, type RNG } from "@/lib/random/rng";

export const SR_N = 13;
export const SR_A = 0;
export const SR_B = SR_N - 1;
export const SR_GAMMA = 0.8;
export const SR_ALPHA = 0.1;
export const SR_EPS = 0.2;
export const SR_BEFORE: [number, number] = [1, 0.5];
export const SR_AFTER: [number, number] = [1, 3];
export const SR_EPISODES = 3000;
export const SR_RELEARN_CAP = 2000;
export const SR_STEP_CAP = 100;
/** relearning episodes the explorer can show */
export const SR_SHOW = [0, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000];
export const SR_SEED = 200000;
export const SR_SEEDS = 30;
export type SrAgent = "sr" | "q" | "model";
export const SR_AGENTS: SrAgent[] = ["sr", "q", "model"];

const terminal = (s: number) => s === SR_A || s === SR_B;
const step = (s: number, a: number) => s + (a === 1 ? 1 : -1);
const reward = (s: number, r: [number, number]) => (s === SR_A ? r[0] : s === SR_B ? r[1] : 0);
const unit = (s: number): number[] => Array.from({ length: SR_N }, (_, i) => (i === s ? 1 : 0));

/** One TD update of a successor-representation row: returns the new row. */
export function srUpdate(row: readonly number[], s: number, nextRow: readonly number[], gamma = SR_GAMMA, alpha = SR_ALPHA): number[] {
  return row.map((m, x) => m + alpha * ((x === s ? 1 : 0) + gamma * nextRow[x] - m));
}

/** exact optimal move (0 = L, 1 = R) at every non-terminal cell for the given terminal rewards */
export function optimalMoves(r: [number, number], gamma = SR_GAMMA): number[] {
  return Array.from({ length: SR_N }, (_, s) => (terminal(s) ? -1 : r[1] * gamma ** (SR_B - s - 1) > r[0] * gamma ** (s - 1) ? 1 : 0));
}

interface Learner {
  q(s: number): [number, number];
  /** learn from one transition */
  learn(s: number, a: number, s2: number, r: number): void;
}

function makeLearner(agent: SrAgent): Learner & { M?: number[][][]; w?: number[] } {
  if (agent === "sr") {
    const M = Array.from({ length: SR_N }, (_, s) => [unit(s), unit(s)]);
    const w = Array(SR_N).fill(0);
    return {
      M,
      w,
      q: (s) => [0, 1].map((a) => M[s][a].reduce((t, m, x) => t + m * w[x], 0)) as [number, number],
      learn(s, a, s2, r) {
        if (terminal(s2)) w[s2] = r;
        const q2 = [0, 1].map((b) => M[s2][b].reduce((t, m, x) => t + m * w[x], 0));
        // greedy next action; on a tie, the move towards the nearer end (a fixed rule, so no randomness is drawn here)
        const a2 = q2[0] === q2[1] ? (s2 <= (SR_N - 1) / 2 ? 0 : 1) : q2[1] > q2[0] ? 1 : 0;
        M[s][a] = srUpdate(M[s][a], s, terminal(s2) ? unit(s2) : M[s2][a2]);
      },
    };
  }
  if (agent === "q") {
    const Q = Array.from({ length: SR_N }, () => [0, 0]);
    return {
      q: (s) => [Q[s][0], Q[s][1]],
      learn(s, a, s2, r) {
        const target = r + (terminal(s2) ? 0 : SR_GAMMA * Math.max(Q[s2][0], Q[s2][1]));
        Q[s][a] += SR_ALPHA * (target - Q[s][a]);
      },
    };
  }
  // model-based: remembers each move's result and each terminal's reward, and plans by value iteration over what it knows
  const next: (number | null)[][] = Array.from({ length: SR_N }, () => [null, null]);
  const R = Array(SR_N).fill(0);
  let Q: number[][] = Array.from({ length: SR_N }, () => [0, 0]);
  const plan = () => {
    const V = Array(SR_N).fill(0);
    for (let it = 0; it < 200; it++) {
      let delta = 0;
      for (let s = 0; s < SR_N; s++) {
        if (terminal(s)) continue;
        const v = Math.max(...[0, 1].map((a) => qOf(s, a, V)));
        delta = Math.max(delta, Math.abs(v - V[s]));
        V[s] = v;
      }
      if (delta < 1e-12) break;
    }
    Q = Array.from({ length: SR_N }, (_, s) => [qOf(s, 0, V), qOf(s, 1, V)]);
  };
  const qOf = (s: number, a: number, V: number[]) => {
    const n = next[s][a];
    return n === null ? 0 : terminal(n) ? R[n] : SR_GAMMA * V[n];
  };
  return {
    q: (s) => [Q[s][0], Q[s][1]],
    learn(s, a, s2, r) {
      next[s][a] = s2;
      if (terminal(s2)) R[s2] = r;
      plan();
    },
  };
}

const greedy = (q: [number, number], rng: RNG) => (q[0] === q[1] ? (rng() < 0.5 ? 0 : 1) : q[1] > q[0] ? 1 : 0);
const epsGreedy = (q: [number, number], rng: RNG) => (rng() < SR_EPS ? (rng() < 0.5 ? 0 : 1) : greedy(q, rng));
/** greedy moves with ties reported as −1 (no preference) */
const choices = (L: Learner) => Array.from({ length: SR_N }, (_, s) => (terminal(s) ? -1 : (([a, b]) => (a === b ? 2 : b > a ? 1 : 0))(L.q(s))));

function episode(L: Learner, start: number, r: [number, number], rng: RNG) {
  let s = start;
  for (let k = 0; k < SR_STEP_CAP && !terminal(s); k++) {
    const a = epsGreedy(L.q(s), rng);
    const s2 = step(s, a);
    L.learn(s, a, s2, reward(s2, r));
    s = s2;
  }
}

export interface SrRun {
  /** greedy move per cell (0 L, 1 R, 2 tie, −1 terminal) after learning, right after the change, and after relearning */
  before: number[];
  after: number[];
  relearned: number[];
  /** episodes after the change until every cell's greedy move is optimal (null if not within the cap) */
  relearnEpisodes: number | null;
  /** the SR agent's M(s, a, ·) rows right after the change (only for "sr") */
  M?: number[][][];
  w?: number[];
  /** greedy moves after each relearning episode, up to `keep` episodes */
  history: number[][];
}

/**
 * Learn for SR_EPISODES episodes from random starts with the old rewards; then the agent enters each terminal once
 * from its neighbour with the new rewards (that is how it learns they changed); then it keeps learning from random
 * starts until its greedy move is optimal everywhere.
 */
export function srRun(agent: SrAgent, seed: number, keep = 0): SrRun {
  const rng = mulberry32(SR_SEED + seed);
  const L = makeLearner(agent);
  for (let e = 0; e < SR_EPISODES; e++) episode(L, 1 + Math.floor(rng() * (SR_N - 2)), SR_BEFORE, rng);
  const before = choices(L);
  L.learn(1, 0, SR_A, SR_AFTER[0]);
  L.learn(SR_B - 1, 1, SR_B, SR_AFTER[1]);
  const after = choices(L);
  const snapshot = "M" in L && L.M ? { M: L.M.map((r) => r.map((x) => x.slice())), w: L.w!.slice() } : {};
  const opt = optimalMoves(SR_AFTER);
  const ok = (c: number[]) => c.every((x, s) => terminal(s) || x === opt[s]);
  let relearnEpisodes: number | null = ok(after) ? 0 : null;
  const history: number[][] = [];
  for (let e = 1; e <= Math.max(keep, relearnEpisodes === null ? SR_RELEARN_CAP : 0); e++) {
    episode(L, 1 + Math.floor(rng() * (SR_N - 2)), SR_AFTER, rng);
    const c = choices(L);
    if (e <= keep) history.push(c);
    if (relearnEpisodes === null && ok(c)) relearnEpisodes = e;
    if (relearnEpisodes !== null && e >= keep) break;
  }
  return { before, after, relearned: choices(L), relearnEpisodes, history, ...snapshot };
}

/** the cells whose optimal move differs before and after the change */
export const flippedCells = () => {
  const b = optimalMoves(SR_BEFORE);
  const a = optimalMoves(SR_AFTER);
  return a.map((x, s) => (x !== b[s] ? s : -1)).filter((s) => s >= 0);
};

export interface SrRow {
  agent: SrAgent;
  /** mean number of cells (of all 11) with the old optimal move before the change */
  beforeRight: number;
  /** mean number of flipped cells moving the new right way right after the change, per cell (cell: share of runs) */
  flippedRight: number;
  perCell: number[];
  /** per flipped cell: share of runs in which it already moved right before the change (imperfect learning) */
  alreadyRight: number[];
  /** mean and median episodes to relearn, and how many runs relearned within the cap */
  relearnMean: number;
  relearnMedian: number;
  relearned: number;
  runs: number;
}

const r2 = (x: number) => Math.round(x * 100) / 100;

export function srRows(seeds = SR_SEEDS): SrRow[] {
  const flipped = flippedCells();
  const oldOpt = optimalMoves(SR_BEFORE);
  const newOpt = optimalMoves(SR_AFTER);
  return SR_AGENTS.map((agent) => {
    const runs = Array.from({ length: seeds }, (_, s) => srRun(agent, s + 1));
    const perCell = flipped.map((c) => r2(runs.filter((r) => r.after[c] === newOpt[c]).length / seeds));
    const alreadyRight = flipped.map((c) => r2(runs.filter((r) => r.before[c] === newOpt[c]).length / seeds));
    const eps = runs.map((r) => r.relearnEpisodes).filter((x): x is number => x !== null);
    const sorted = [...eps].sort((a, b) => a - b);
    const median = sorted.length === 0 ? 0 : sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
    return {
      agent,
      beforeRight: r2(runs.reduce((t, r) => t + r.before.filter((x, s) => !terminal(s) && x === oldOpt[s]).length, 0) / seeds),
      flippedRight: r2(runs.reduce((t, r) => t + flipped.filter((c) => r.after[c] === newOpt[c]).length, 0) / seeds),
      perCell,
      alreadyRight,
      relearnMean: r2(eps.reduce((a, b) => a + b, 0) / Math.max(1, eps.length)),
      relearnMedian: median,
      relearned: eps.length,
      runs: seeds,
    };
  });
}
