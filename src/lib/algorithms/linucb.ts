/**
 * Contextual bandits. Each step a context arrives (here four binary user features u₁…u₄), the learner picks one of K
 * arms, and a Bernoulli reward is drawn with mean μ_a(u). LinUCB (disjoint model) fits one ridge regression per arm on
 * the feature vector x = (1, u₁, …, u₄):
 *     A_a = I + Σ x xᵀ,  b_a = Σ r x,  θ_a = A_a⁻¹ b_a,
 * and plays the arm with the largest score θ_aᵀx + α √(xᵀ A_a⁻¹ x). A⁻¹ is kept up to date by the Sherman–Morrison
 * formula. The baselines are UCB1 ignoring the context and one UCB1 per context (16 independent bandits).
 */
import { mulberry32 } from "../random/rng";

export const N_FEATURES = 4;
export const N_CONTEXTS = 1 << N_FEATURES;
export const N_ARMS = 3;

export type RewardModel = "linear" | "xor";
export type ContextLearner = "linucb" | "ucb" | "perContext";
export const CONTEXT_LEARNERS: ContextLearner[] = ["linucb", "ucb", "perContext"];

export function features(ctx: number): number[] {
  return [1, ...Array.from({ length: N_FEATURES }, (_, j) => (ctx >> j) & 1)];
}

/** Mean reward of each arm in a context. Linear: arm 1 rides u₁, arm 2 rides u₂, arm 3 is a flat 0.45. XOR: arms 1 and 2 split on u₁ XOR u₂. */
export function means(model: RewardModel, ctx: number): number[] {
  const [, u1, u2, u3, u4] = features(ctx);
  if (model === "linear") return [0.2 + 0.5 * u1 + 0.1 * u4, 0.2 + 0.5 * u2 + 0.1 * u3, 0.45];
  const x = u1 ^ u2;
  return [0.2 + 0.5 * x, 0.7 - 0.5 * x, 0.45];
}

export interface ArmScore {
  estimate: number;
  bonus: number;
  score: number;
}

export interface CbStep {
  t: number;
  ctx: number;
  scores: ArmScore[];
  arm: number;
  reward: number;
  regret: number;
}

export interface CbRun {
  steps: CbStep[];
  /** cumulative expected regret after each step */
  cumRegret: number[];
}

export const LINUCB_ALPHA = 1;
export const CB_SEED = 31000;

const dot = (a: number[], b: number[]) => a.reduce((t, x, i) => t + x * b[i], 0);
const matVec = (M: number[][], v: number[]) => M.map((row) => dot(row, v));

/** One draw sequence per seed: contexts and reward coins are shared by all learners (common random numbers). */
export function drawSequence(T: number, seed: number): { ctx: number[]; coins: number[][] } {
  const rng = mulberry32(seed);
  const ctx: number[] = [],
    coins: number[][] = [];
  for (let t = 0; t < T; t++) {
    ctx.push(Math.floor(rng() * N_CONTEXTS));
    coins.push(Array.from({ length: N_ARMS }, () => rng()));
  }
  return { ctx, coins };
}

export function runContextual(learner: ContextLearner, model: RewardModel, T: number, seed: number, alpha = LINUCB_ALPHA, keepSteps = 0): CbRun {
  const { ctx, coins } = drawSequence(T, seed);
  const d = N_FEATURES + 1;
  const Ainv = Array.from({ length: N_ARMS }, () => Array.from({ length: d }, (_, i) => Array.from({ length: d }, (_, j) => (i === j ? 1 : 0))));
  const b = Array.from({ length: N_ARMS }, () => new Array(d).fill(0));
  // UCB tables: [context][arm] (context 0 only for the context-blind learner)
  const n = Array.from({ length: N_CONTEXTS }, () => new Array(N_ARMS).fill(0));
  const sum = Array.from({ length: N_CONTEXTS }, () => new Array(N_ARMS).fill(0));
  const seen = new Array(N_CONTEXTS).fill(0);
  const steps: CbStep[] = [];
  const cumRegret: number[] = [];
  let total = 0;
  for (let t = 0; t < T; t++) {
    const c = ctx[t];
    const x = features(c);
    let scores: ArmScore[];
    if (learner === "linucb") {
      scores = Ainv.map((M, a) => {
        const theta = matVec(M, b[a]);
        const estimate = dot(theta, x);
        const bonus = alpha * Math.sqrt(dot(x, matVec(M, x)));
        return { estimate, bonus, score: estimate + bonus };
      });
    } else {
      const k = learner === "ucb" ? 0 : c;
      const tk = (learner === "ucb" ? t : seen[c]) + 1;
      scores = n[k].map((m, a) => (m === 0 ? { estimate: 0, bonus: Infinity, score: Infinity } : { estimate: sum[k][a] / m, bonus: Math.sqrt((2 * Math.log(tk)) / m), score: sum[k][a] / m + Math.sqrt((2 * Math.log(tk)) / m) }));
    }
    let arm = 0;
    for (let a = 1; a < N_ARMS; a++) if (scores[a].score > scores[arm].score + 1e-12) arm = a;
    const mu = means(model, c);
    const reward = coins[t][arm] < mu[arm] ? 1 : 0;
    const regret = Math.max(...mu) - mu[arm];
    total += regret;
    cumRegret.push(total);
    if (t < keepSteps) steps.push({ t: t + 1, ctx: c, scores, arm, reward, regret });
    if (learner === "linucb") {
      // Sherman–Morrison: (A + x xᵀ)⁻¹ = A⁻¹ − (A⁻¹x)(A⁻¹x)ᵀ / (1 + xᵀA⁻¹x)
      const M = Ainv[arm];
      const Mx = matVec(M, x);
      const den = 1 + dot(x, Mx);
      for (let i = 0; i < d; i++) for (let j = 0; j < d; j++) M[i][j] -= (Mx[i] * Mx[j]) / den;
      for (let i = 0; i < d; i++) b[arm][i] += reward * x[i];
    } else {
      const k = learner === "ucb" ? 0 : c;
      n[k][arm]++;
      sum[k][arm] += reward;
      seen[c]++;
    }
  }
  return { steps, cumRegret };
}

/** The LinUCB score of one arm from its A and b, for checking by hand. */
export function linUcbScore(A: number[][], bv: number[], x: number[], alpha: number): ArmScore {
  const d = A.length;
  // Gauss–Jordan inverse
  const M = A.map((row, i) => [...row, ...Array.from({ length: d }, (_, j) => (i === j ? 1 : 0))]);
  for (let col = 0; col < d; col++) {
    let piv = col;
    for (let r = col + 1; r < d; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
    [M[col], M[piv]] = [M[piv], M[col]];
    const p = M[col][col];
    for (let j = 0; j < 2 * d; j++) M[col][j] /= p;
    for (let r = 0; r < d; r++)
      if (r !== col) {
        const f = M[r][col];
        for (let j = 0; j < 2 * d; j++) M[r][j] -= f * M[col][j];
      }
  }
  const inv = M.map((row) => row.slice(d));
  const estimate = dot(matVec(inv, bv), x);
  const bonus = alpha * Math.sqrt(dot(x, matVec(inv, x)));
  return { estimate, bonus, score: estimate + bonus };
}

export const CB_HORIZONS = [200, 1000, 5000];
export const CB_SEEDS = 20;

export interface CbRow {
  model: RewardModel;
  /** mean cumulative regret at each horizon, per learner */
  regret: Record<ContextLearner, number[]>;
}

const r1 = (x: number) => Math.round(x * 10) / 10;

export function cbRow(model: RewardModel, seeds = CB_SEEDS): CbRow {
  const T = CB_HORIZONS[CB_HORIZONS.length - 1];
  const regret = {} as Record<ContextLearner, number[]>;
  for (const learner of CONTEXT_LEARNERS) {
    const runs = Array.from({ length: seeds }, (_, s) => runContextual(learner, model, T, CB_SEED + s + 1).cumRegret);
    regret[learner] = CB_HORIZONS.map((h) => r1(runs.reduce((a, r) => a + r[h - 1], 0) / seeds));
  }
  return { model, regret };
}
