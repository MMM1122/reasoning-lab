/**
 * Policy gradient on the short corridor with switched actions (Sutton and Barto, Example 13.1). Three non-terminal
 * cells and a goal; every step costs 1. In the first cell "left" bumps the wall, in the second the actions are
 * reversed, in the third "right" reaches the goal. The agent sees the same features in every cell (the states are
 * aliased), so a policy is one number, p = π(right), used everywhere. The best such policy is stochastic.
 */
import { mulberry32 } from "../random/rng";

export type PgMethod = "reinforce" | "baseline" | "egreedy";
export const PG_METHODS: PgMethod[] = ["reinforce", "baseline", "egreedy"];

/** Next cell (3 = goal) for cell s and action a (0 = left, 1 = right). */
export function corridorStep(s: number, a: number): number {
  if (s === 0) return a === 1 ? 1 : 0;
  if (s === 1) return a === 1 ? 0 : 2;
  return a === 1 ? 3 : 1;
}

/** Expected return from the start under p = π(right): J(p) = (2p − 4) / (p(1 − p)). */
export function corridorValue(p: number): number {
  if (p <= 0 || p >= 1) return -Infinity;
  return (2 * p - 4) / (p * (1 - p));
}

/** Expected return from every cell by solving the three Bellman equations. */
export function corridorValues(p: number): number[] {
  // V0 = −1 + p V1 + (1−p) V0;  V1 = −1 + p V0 + (1−p) V2;  V2 = −1 + (1−p) V1
  // → V0 = V1 − 1/p;  V2 = −1 + (1−p) V1;  V1 = −1 + p (V1 − 1/p) + (1−p)(−1 + (1−p) V1)
  const V1 = (-1 - 1 - (1 - p)) / (1 - p - (1 - p) * (1 - p));
  return [V1 - 1 / p, V1, -1 + (1 - p) * V1];
}

/** The best p: J′(p) = 0 gives p² − 4p + 2 = 0, so p* = 2 − √2. */
export const P_STAR = 2 - Math.SQRT2;

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

export interface PgConfig {
  episodes: number;
  /** step size for the policy preferences */
  alpha: number;
  /** step size for the baseline */
  alphaW: number;
  /** exploration for the action-value method */
  epsilon: number;
  /** starting π(right) */
  p0: number;
  maxSteps: number;
  seed: number;
}

export const PG_DEFAULTS: Record<PgMethod, Omit<PgConfig, "seed" | "episodes">> = {
  reinforce: { alpha: 2 ** -13, alphaW: 0, epsilon: 0, p0: 0.05, maxSteps: 10000 },
  baseline: { alpha: 2 ** -9, alphaW: 2 ** -6, epsilon: 0, p0: 0.05, maxSteps: 10000 },
  egreedy: { alpha: 0, alphaW: 0, epsilon: 0.1, p0: 0.05, maxSteps: 10000 },
};

export interface PgEpisode {
  episode: number;
  length: number;
  /** return from the start, G₀ = −length */
  ret: number;
  /** π(right) after the episode's updates */
  p: number;
  /** change in the preference difference h_right − h_left over the episode */
  dPref: number;
}

export interface PgRun {
  method: PgMethod;
  episodes: PgEpisode[];
  /** final π(right) */
  p: number;
}

/**
 * REINFORCE (Monte Carlo policy gradient) with a two-action softmax, optionally with a learned baseline w; or Monte
 * Carlo action values (every-visit averages of the return after each action) with an ε-greedy policy, which can only
 * ever be ε/2 or 1 − ε/2 to the right.
 */
export function runPg(method: PgMethod, cfg: PgConfig): PgRun {
  const rng = mulberry32(cfg.seed);
  // preference difference z = h_right − h_left, so π(right) = σ(z)
  let z = Math.log(cfg.p0 / (1 - cfg.p0));
  let w = 0;
  const qSum = [0, 0],
    qN = [0, 0];
  const pNow = () => {
    if (method !== "egreedy") return sigmoid(z);
    const greedyRight = qN[1] > 0 && (qN[0] === 0 || qSum[1] / qN[1] > qSum[0] / qN[0]);
    // before any data, follow the starting policy's preferred action (left when p0 < 0.5)
    const right = qN[0] === 0 && qN[1] === 0 ? cfg.p0 > 0.5 : greedyRight;
    return right ? 1 - cfg.epsilon / 2 : cfg.epsilon / 2;
  };
  const episodes: PgEpisode[] = [];
  for (let ep = 1; ep <= cfg.episodes; ep++) {
    const actions: number[] = [];
    let s = 0;
    const p = pNow();
    while (s !== 3 && actions.length < cfg.maxSteps) {
      const a = rng() < p ? 1 : 0;
      actions.push(a);
      s = corridorStep(s, a);
    }
    const T = actions.length;
    const z0 = z;
    for (let t = 0; t < T; t++) {
      const G = -(T - t);
      const a = actions[t];
      if (method === "egreedy") {
        qSum[a] += G;
        qN[a]++;
        continue;
      }
      const pi = sigmoid(z);
      // ∇_z ln π(a): 1 − π(right) for right, −π(right) for left
      const grad = a === 1 ? 1 - pi : -pi;
      if (method === "baseline") {
        const delta = G - w;
        w += cfg.alphaW * delta;
        z += cfg.alpha * delta * grad;
      } else z += cfg.alpha * G * grad;
    }
    episodes.push({ episode: ep, length: T, ret: -T, p: pNow(), dPref: z - z0 });
  }
  return { method, episodes, p: pNow() };
}

export const PG_SEED = 32000;
export const PG_SEEDS = 20;
export const PG_EPISODES = [100, 500, 2000];

export interface PgRow {
  method: PgMethod;
  /** mean final π(right) at each training length */
  p: number[];
  /** mean J of the final policy at each training length */
  value: number[];
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;
const r2 = (x: number) => Math.round(x * 100) / 100;

export function pgRow(method: PgMethod, seeds = PG_SEEDS): PgRow {
  const E = PG_EPISODES[PG_EPISODES.length - 1];
  const runs = Array.from({ length: seeds }, (_, s) => runPg(method, { ...PG_DEFAULTS[method], episodes: E, seed: PG_SEED + s + 1 }));
  return {
    method,
    p: PG_EPISODES.map((e) => r3(runs.reduce((a, r) => a + r.episodes[e - 1].p, 0) / seeds)),
    value: PG_EPISODES.map((e) => r2(runs.reduce((a, r) => a + corridorValue(r.episodes[e - 1].p), 0) / seeds)),
  };
}
