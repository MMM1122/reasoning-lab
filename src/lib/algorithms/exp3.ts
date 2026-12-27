/**
 * Adversarial bandits. Rewards lie in [0, 1]; each round every arm has a reward, the learner sees only the one it pulls,
 * and regret is measured against the best single arm in hindsight: Σ_t x_best,t − Σ_t x_pulled,t.
 * EXP3 keeps a weight per arm, pulls with p_i = (1 − γ) w_i / Σw + γ/K, and multiplies the pulled arm's weight by
 * exp(γ x̂ / K) with the importance-weighted estimate x̂ = x / p_i (the other arms' estimates are 0).
 */
import { gaussian, mulberry32, type RNG } from "../random/rng";

export type Learner = "greedy" | "epsilon" | "ucb" | "thompson" | "exp3" | "exp3-0.1";
export const LEARNERS: Learner[] = ["greedy", "epsilon", "ucb", "thompson", "exp3", "exp3-0.1"];
export type Env = "stationary" | "switching" | "adversary";
export const ENVS: Env[] = ["stationary", "switching", "adversary"];

export const K = 2;

/** Auer et al.'s choice for a known horizon T: γ = min(1, √(K ln K / ((e − 1) T))). */
export function exp3Gamma(k: number, T: number): number {
  return Math.min(1, Math.sqrt((k * Math.log(k)) / ((Math.E - 1) * T)));
}

/** EXP3's pull probabilities from log-weights (kept as logs so long runs do not overflow). */
export function exp3Probs(logW: number[], gamma: number): number[] {
  const m = Math.max(...logW);
  const w = logW.map((l) => Math.exp(l - m));
  const z = w.reduce((a, x) => a + x, 0);
  return w.map((x) => (1 - gamma) * (x / z) + gamma / logW.length);
}

function lgamma(x: number): number {
  const g = 7;
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
  x -= 1;
  let a = c[0];
  const t = x + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

/** Beta draw for shape parameters ≥ 1 (Marsaglia–Tsang gamma draws). */
function gammaDraw(rng: RNG, a: number): number {
  const d = a - 1 / 3,
    c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number, v: number;
    do {
      x = gaussian(rng);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = rng();
    if (Math.log(u) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
  }
}
export function betaDraw(rng: RNG, a: number, b: number): number {
  const x = gammaDraw(rng, a),
    y = gammaDraw(rng, b);
  return x / (x + y);
}

/** P(a Beta(a1, b1) draw exceeds a Beta(a2, b2) draw), by the midpoint rule on 2,000 cells. */
export function betaWinProb(a1: number, b1: number, a2: number, b2: number): number {
  const n = 2000;
  const l1 = lgamma(a1 + b1) - lgamma(a1) - lgamma(b1);
  const l2 = lgamma(a2 + b2) - lgamma(a2) - lgamma(b2);
  let cdf2 = 0,
    p = 0;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n;
    const f2 = Math.exp(l2 + (a2 - 1) * Math.log(x) + (b2 - 1) * Math.log(1 - x)) / n;
    const f1 = Math.exp(l1 + (a1 - 1) * Math.log(x) + (b1 - 1) * Math.log(1 - x)) / n;
    p += f1 * (cdf2 + f2 / 2);
    cdf2 += f2;
  }
  return p;
}

export interface LearnerState {
  kind: Learner;
  N: number[];
  S: number[];
  logW: number[];
  gamma: number;
  t: number;
}

export function newLearner(kind: Learner, T: number, k = K): LearnerState {
  return { kind, N: Array(k).fill(0), S: Array(k).fill(0), logW: Array(k).fill(0), gamma: kind === "exp3" ? exp3Gamma(k, T) : kind === "exp3-0.1" ? 0.1 : 0, t: 0 };
}

const EPS = 0.1;

const argmax = (xs: number[]) => {
  let b = 0;
  for (let i = 1; i < xs.length; i++) if (xs[i] > xs[b]) b = i;
  return b;
};

/** The probability of pulling each arm next. Exact for every learner (Thompson's by numerical integration, two arms only). */
export function pullProbs(L: LearnerState): number[] {
  const k = L.N.length;
  const one = (i: number) => Array.from({ length: k }, (_, j) => (j === i ? 1 : 0));
  const untried = L.N.findIndex((n) => n === 0);
  if (L.kind === "exp3" || L.kind === "exp3-0.1") return exp3Probs(L.logW, L.gamma);
  if (L.kind === "thompson") {
    const p0 = betaWinProb(1 + L.S[0], 1 + L.N[0] - L.S[0], 1 + L.S[1], 1 + L.N[1] - L.S[1]);
    return [p0, 1 - p0];
  }
  if (untried >= 0) return one(untried);
  const Q = L.S.map((s, i) => s / L.N[i]);
  if (L.kind === "ucb") return one(argmax(Q.map((q, i) => q + Math.sqrt((2 * Math.log(L.t)) / L.N[i]))));
  const g = argmax(Q);
  if (L.kind === "greedy") return one(g);
  return Q.map((_, i) => (i === g ? 1 - EPS + EPS / k : EPS / k));
}

/** Draw the arm to pull: Thompson by sampling its posteriors, the rest from pullProbs. */
export function choose(L: LearnerState, rng: RNG): number {
  if (L.kind === "thompson") {
    const d = L.N.map((n, i) => betaDraw(rng, 1 + L.S[i], 1 + n - L.S[i]));
    return argmax(d);
  }
  const p = pullProbs(L);
  const u = rng();
  let acc = 0;
  for (let i = 0; i < p.length; i++) {
    acc += p[i];
    if (u < acc) return i;
  }
  return p.length - 1;
}

export function observe(L: LearnerState, arm: number, x: number, p: number): void {
  L.t++;
  L.N[arm]++;
  L.S[arm] += x;
  if (L.gamma > 0) L.logW[arm] += (L.gamma * (x / p)) / L.N.length;
}

/** Oblivious reward tables, drawn from the seed before play, identical for every learner. */
export function rewardTable(env: Exclude<Env, "adversary">, T: number, seed: number): number[][] {
  const rng = mulberry32(seed);
  const rows: number[][] = [];
  for (let t = 1; t <= T; t++) {
    const means = env === "stationary" ? [0.6, 0.4] : t <= T / 4 ? [0.3, 0.7] : [0.7, 0.3];
    rows.push(means.map((m) => (rng() < m ? 1 : 0)));
  }
  return rows;
}

export interface Round {
  t: number;
  probs: number[];
  arm: number;
  rewards: number[];
  logW: number[];
  estimate: number;
}

export interface PlayResult {
  rounds: Round[];
  reward: number;
  armTotals: number[];
  regret: number;
}

/**
 * Play T rounds. In "adversary" the reward vector is set after seeing the learner's pull probabilities (not its coin):
 * 1 on the arm it is least likely to pull (the lowest index on ties), 0 elsewhere.
 */
export function play(kind: Learner, env: Env, T: number, seed: number, record = false): PlayResult {
  const L = newLearner(kind, T);
  const rng = mulberry32(seed * 7919 + 17);
  const table = env === "adversary" ? null : rewardTable(env, T, seed);
  const rounds: Round[] = [];
  const armTotals = Array(K).fill(0);
  let reward = 0;
  for (let t = 1; t <= T; t++) {
    const probs = pullProbs(L);
    let rewards: number[];
    if (table) rewards = table[t - 1];
    else {
      let lo = 0;
      for (let i = 1; i < K; i++) if (probs[i] < probs[lo] - 1e-12) lo = i;
      rewards = probs.map((_, i) => (i === lo ? 1 : 0));
    }
    const arm = choose(L, rng);
    const x = rewards[arm];
    observe(L, arm, x, probs[arm]);
    reward += x;
    rewards.forEach((r, i) => (armTotals[i] += r));
    if (record) rounds.push({ t, probs, arm, rewards, logW: L.logW.slice(), estimate: L.gamma > 0 ? x / probs[arm] : x });
  }
  return { rounds, reward, armTotals, regret: Math.max(...armTotals) - reward };
}

export const BANDIT_T = 1000;
export const BANDIT_SEEDS = 20;
export const BANDIT_SEED = 27000;

export interface AdvRow {
  env: Env;
  learner: Learner;
  meanRegret: number;
  worstRegret: number;
  meanReward: number;
}

export function advRows(env: Env, T = BANDIT_T, seeds = BANDIT_SEEDS): AdvRow[] {
  return LEARNERS.map((learner) => {
    let sr = 0,
      worst = -Infinity,
      rw = 0;
    for (let s = 1; s <= seeds; s++) {
      const r = play(learner, env, T, BANDIT_SEED + 100 * ENVS.indexOf(env) + s);
      sr += r.regret;
      worst = Math.max(worst, r.regret);
      rw += r.reward;
    }
    return { env, learner, meanRegret: Math.round((10 * sr) / seeds) / 10, worstRegret: worst, meanReward: Math.round((10 * rw) / seeds) / 10 };
  });
}
