/**
 * Learning a zero-sum stochastic game from play. Minimax-Q keeps Q(s, a, b) over joint actions and bootstraps from the
 * value of the next state's matrix game:
 *     Q(s, a, b) ← Q(s, a, b) + α [ r + γ val Q(s′, ·, ·) − Q(s, a, b) ],
 * so its target does not depend on how the opponent happened to play. Independent Q-learning keeps Q(s, a) only and
 * treats the opponent as part of the environment, so it learns the values of whatever opponent it trained against.
 * Both learn as the maximiser (the runner) against a chaser that moves uniformly at random during training.
 */
import { againstBestResponse, shapley, solveMatrixGame, type StochasticGame } from "./stochasticGame";
import { mulberry32 } from "../random/rng";

export type LearnerKind = "minimax" | "independent";

export interface LearnConfig {
  episodes: number;
  /** exploration rate of the learner during training */
  epsilon: number;
  /** learning rate α = 1 / n^decay, n = visits to the updated entry */
  decay: number;
  /** episode cut-off (the state is reset; nothing is bootstrapped differently) */
  maxSteps: number;
  seed: number;
  /** episodes between evaluation checkpoints (0 = only at the end) */
  every: number;
}

export const MQ_DEFAULTS: Omit<LearnConfig, "seed"> = { episodes: 4000, epsilon: 0.2, decay: 0.7, maxSteps: 50, every: 0 };

export interface Checkpoint {
  episode: number;
  /** mean over states of the frozen policy's value against a best-responding chaser */
  vsBest: number;
}

export interface LearnResult {
  kind: LearnerKind;
  /** learned state values: val Q(s) for minimax-Q, max_a Q(s, a) for independent Q */
  V: number[];
  /** frozen maximiser policy */
  policy: number[][];
  checkpoints: Checkpoint[];
  steps: number;
}

const mean = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / xs.length;

function sample(rng: () => number, p: number[]): number {
  let u = rng();
  for (let i = 0; i < p.length; i++) {
    u -= p[i];
    if (u < 0) return i;
  }
  return p.length - 1;
}

function step(g: StochasticGame, rng: () => number, s: number, a: number, b: number): { r: number; next: number | null } {
  const succ = g.P(s, a, b);
  const r = g.R(s, a, b);
  if (succ.length === 0) return { r, next: null };
  let u = rng();
  for (const [s2, p] of succ) {
    u -= p;
    if (u < 0) return { r, next: s2 };
  }
  return { r, next: succ[succ.length - 1][0] };
}

/** Greedy policy from Q(s, a): lowest action on ties. */
function greedy(q: number[]): number[] {
  let best = 0;
  for (let a = 1; a < q.length; a++) if (q[a] > q[best] + 1e-12) best = a;
  return q.map((_, a) => (a === best ? 1 : 0));
}

export function learn(g: StochasticGame, kind: LearnerKind, cfg: LearnConfig): LearnResult {
  const rng = mulberry32(cfg.seed);
  const Q3 = Array.from({ length: g.states }, (_, s) => Array.from({ length: g.nA[s] }, () => new Array(g.nB[s]).fill(0)));
  const N3 = Array.from({ length: g.states }, (_, s) => Array.from({ length: g.nA[s] }, () => new Array(g.nB[s]).fill(0)));
  const Q2 = Array.from({ length: g.states }, (_, s) => new Array(g.nA[s]).fill(0));
  const N2 = Array.from({ length: g.states }, (_, s) => new Array(g.nA[s]).fill(0));
  // cached matrix-game solution per state for minimax-Q; null = stale
  const sol: ({ value: number; p: number[] } | null)[] = new Array(g.states).fill(null);
  const solve = (s: number) => (sol[s] ??= solveMatrixGame(Q3[s]));
  const policyNow = () => Array.from({ length: g.states }, (_, s) => (kind === "minimax" ? solve(s).p : greedy(Q2[s])));
  const checkpoints: Checkpoint[] = [];
  const check = (episode: number) => checkpoints.push({ episode, vsBest: mean(againstBestResponse(g, policyNow(), 1e-8)) });
  let steps = 0;
  for (let ep = 1; ep <= cfg.episodes; ep++) {
    let s = Math.floor(rng() * g.states);
    for (let t = 0; t < cfg.maxSteps; t++) {
      const explore = rng() < cfg.epsilon;
      const a = explore ? Math.floor(rng() * g.nA[s]) : kind === "minimax" ? sample(rng, solve(s).p) : greedy(Q2[s]).indexOf(1);
      const b = Math.floor(rng() * g.nB[s]);
      const { r, next } = step(g, rng, s, a, b);
      steps++;
      if (kind === "minimax") {
        const target = r + (next === null ? 0 : g.gamma * solve(next).value);
        const n = ++N3[s][a][b];
        Q3[s][a][b] += (target - Q3[s][a][b]) / Math.pow(n, cfg.decay);
        sol[s] = null;
      } else {
        const target = r + (next === null ? 0 : g.gamma * Math.max(...Q2[next]));
        const n = ++N2[s][a];
        Q2[s][a] += (target - Q2[s][a]) / Math.pow(n, cfg.decay);
      }
      if (next === null) break;
      s = next;
    }
    if (cfg.every > 0 && ep % cfg.every === 0) check(ep);
  }
  if (cfg.every === 0 || cfg.episodes % cfg.every !== 0) check(cfg.episodes);
  const V = Array.from({ length: g.states }, (_, s) => (kind === "minimax" ? solve(s).value : Math.max(...Q2[s])));
  return { kind, V, policy: policyNow(), checkpoints, steps };
}

export interface MqRow {
  game: string;
  episodes: number;
  shapley: number;
  minimax: number;
  independent: number;
  /** mean |val Q − V*| of minimax-Q's learned values */
  valueError: number;
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;
export const MQ_SEED = 30000;
export const MQ_SEEDS = 10;

export function mqRow(game: string, g: StochasticGame, episodes: number, seeds = MQ_SEEDS): MqRow {
  const star = shapley(g).V;
  const runs = Array.from({ length: seeds }, (_, k) => {
    const seed = MQ_SEED + 100 * k + 1;
    const m = learn(g, "minimax", { ...MQ_DEFAULTS, episodes, seed });
    const i = learn(g, "independent", { ...MQ_DEFAULTS, episodes, seed });
    return { m: m.checkpoints.at(-1)!.vsBest, i: i.checkpoints.at(-1)!.vsBest, err: mean(m.V.map((v, s) => Math.abs(v - star[s]))) };
  });
  return { game, episodes, shapley: r3(mean(star)), minimax: r3(mean(runs.map((r) => r.m))), independent: r3(mean(runs.map((r) => r.i))), valueError: r3(mean(runs.map((r) => r.err))) };
}
