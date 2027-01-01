/**
 * The value of computation (after Russell and Wefald, "Principles of metareasoning", Artificial Intelligence 49, 1991).
 *
 * An agent must choose one of K actions. Their true values μ_i are unknown; it believes μ_i ~ N(m_i, v_i), starting
 * from the prior N(0, 1) from which the values were drawn. A computation on action i returns y = μ_i + ε with
 * ε ~ N(0, σ²) and costs c; the belief is updated by Bayes' rule (v' = 1 / (1/v + 1/σ²), m' = v'(m/v + y/σ²)).
 * When it stops, it takes the action with the highest m and receives μ of that action minus c times the number of
 * computations.
 *
 * Before a computation on i, the new mean m_i' is normal with mean m_i and variance s² = v_i − v_i'. If α is the best
 * of the other actions (mean m_o), the expected gain of the decision is E[max(m_i', m_o)] − max(m_i, m_o) =
 * s · ψ(−|m_i − m_o| / s) with ψ(u) = φ(u) + u Φ(u): a computation has value only through its chance of changing the
 * choice. The myopic controller computes on the action of highest value and stops as soon as no single computation
 * is worth its cost. One computation may be worth less than its cost while several together are worth more, so the
 * controller can stop too early; the look-ahead variant also values m computations in a row on one action (m ≤ 20).
 */
import { mulberry32, gaussian } from "@/lib/random/rng";
import { normalCdf } from "@/lib/statistics/power";

export const VOC_K = 4;
export const VOC_MAX = 100;
export const VOC_SEED = 130000;

const pdf = (u: number) => Math.exp(-0.5 * u * u) / Math.sqrt(2 * Math.PI);
export const psi = (u: number) => pdf(u) + u * normalCdf(u);

export interface Belief {
  m: number[];
  v: number[];
}

/** expected gain in the value of the chosen action from m computations on action i (observation noise sd σ) */
export function gain(b: Belief, i: number, sigma: number, m = 1): number {
  const v1 = 1 / (1 / b.v[i] + m / (sigma * sigma));
  const s = Math.sqrt(b.v[i] - v1);
  let other = -Infinity;
  for (let j = 0; j < b.m.length; j++) if (j !== i) other = Math.max(other, b.m[j]);
  if (s === 0) return 0;
  return s * psi(-Math.abs(b.m[i] - other) / s);
}

export function update(b: Belief, i: number, y: number, sigma: number): Belief {
  const v1 = 1 / (1 / b.v[i] + 1 / (sigma * sigma));
  const m = b.m.slice();
  const v = b.v.slice();
  m[i] = v1 * (b.m[i] / b.v[i] + y / (sigma * sigma));
  v[i] = v1;
  return { m, v };
}

/** expected gain of perfect information about one action whose value takes finitely many values, against a known alternative */
export function discreteVoc(dist: [number, number][], other: number): number {
  const mean = dist.reduce((t, [x, p]) => t + x * p, 0);
  return dist.reduce((t, [x, p]) => t + p * Math.max(x, other), 0) - Math.max(mean, other);
}

export interface VocProblem {
  mu: number[];
  /** obs[i][j] = the j-th observation of action i, so every controller sees the same results */
  obs: number[][];
}

export function vocProblem(s: number, sigma: number, K = VOC_K): VocProblem {
  const rng = mulberry32(VOC_SEED + s);
  const mu = Array.from({ length: K }, () => gaussian(rng));
  const obs = mu.map((x, i) => {
    const r = mulberry32(VOC_SEED + 100000 + 1000 * s + i);
    return Array.from({ length: VOC_MAX }, () => x + sigma * gaussian(r));
  });
  return { mu, obs };
}

export type VocPolicy = { kind: "myopic" } | { kind: "lookahead" } | { kind: "fixed"; n: number };
export const VOC_POLICIES: VocPolicy[] = [{ kind: "myopic" }, { kind: "lookahead" }, { kind: "fixed", n: 0 }, { kind: "fixed", n: 4 }, { kind: "fixed", n: 12 }, { kind: "fixed", n: 40 }];
export const policyKey = (p: VocPolicy) => (p.kind === "fixed" ? `fixed${p.n}` : p.kind);

export interface VocStep {
  /** belief before the step, and the value of one computation on each action */
  belief: Belief;
  gains: number[];
  /** the action computed on, or null when the controller stops */
  action: number | null;
}

export interface VocRun {
  steps: VocStep[];
  computations: number;
  choice: number;
  /** true value of the chosen action, minus the cost of the computations */
  net: number;
  regret: number;
}

export function vocRun(pb: VocProblem, sigma: number, c: number, policy: VocPolicy): VocRun {
  const K = pb.mu.length;
  let b: Belief = { m: Array(K).fill(0), v: Array(K).fill(1) };
  const used = Array(K).fill(0);
  const steps: VocStep[] = [];
  for (let n = 0; ; n++) {
    const gains = Array.from({ length: K }, (_, i) => gain(b, i, sigma));
    let action: number | null = null;
    if (n < VOC_MAX) {
      if (policy.kind === "fixed") action = n < policy.n ? n % K : null;
      else {
        let best = -Infinity;
        for (let i = 0; i < K; i++) {
          let val = gains[i] - c;
          if (policy.kind === "lookahead") for (let m = 2; m <= 20; m++) val = Math.max(val, (gain(b, i, sigma, m) - m * c) / m);
          if (val > best + 1e-15) {
            best = val;
            action = i;
          }
        }
        if (best <= 0) action = null;
      }
    }
    steps.push({ belief: b, gains, action });
    if (action === null) break;
    b = update(b, action, pb.obs[action][used[action]++], sigma);
  }
  let choice = 0;
  for (let i = 1; i < K; i++) if (b.m[i] > b.m[choice]) choice = i;
  const n = steps.length - 1;
  return { steps, computations: n, choice, net: pb.mu[choice] - c * n, regret: Math.max(...pb.mu) - pb.mu[choice] };
}

export const VOC_SIGMAS = [1, 3];
export const VOC_COSTS = [0.001, 0.01, 0.03, 0.1];
export const VOC_SEEDS = 2000;

export interface VocRow {
  sigma: number;
  cost: number;
  policy: string;
  /** means over the seeds, rounded to three decimals */
  net: number;
  regret: number;
  computations: number;
  /** share of seeds on which the best action was chosen (three decimals) */
  best: number;
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;

export function vocRows(seeds = VOC_SEEDS): VocRow[] {
  const rows: VocRow[] = [];
  for (const sigma of VOC_SIGMAS) {
    const problems = Array.from({ length: seeds }, (_, s) => vocProblem(s, sigma));
    for (const cost of VOC_COSTS)
      for (const p of VOC_POLICIES) {
        let net = 0;
        let regret = 0;
        let comps = 0;
        let best = 0;
        for (const pb of problems) {
          const r = vocRun(pb, sigma, cost, p);
          net += r.net;
          regret += r.regret;
          comps += r.computations;
          if (r.regret === 0) best++;
        }
        rows.push({ sigma, cost, policy: policyKey(p), net: r3(net / seeds), regret: r3(regret / seeds), computations: r3(comps / seeds), best: r3(best / seeds) });
      }
  }
  return rows;
}
