/**
 * Selecting computations for the final choice (after Hay, Russell, Tolpin and Shimony, "Selecting Computations:
 * Theory and Applications", UAI 2012).
 *
 * K arms pay 1 with unknown probabilities θ_i, drawn from Uniform(0, 1), which is also the agent's prior (Beta(1, 1)).
 * The agent has n pulls. A pull is a computation: what it pays does not count. At the end the agent picks the arm with
 * the highest posterior mean (s + 1)/(p + 2), ties to the lower index, and its loss is the simple regret
 * max θ − θ_chosen. The same pulls would earn a cumulative regret Σ (max θ − θ_pulled) if they paid out; UCB1 is
 * designed to keep that small.
 *
 * Rules: uniform (round-robin); UCB1 (each arm once, then the largest s/p + √(2 ln t / p)); the myopic value of
 * information (the expected gain in the posterior mean of the final choice from one more pull of an arm, computed
 * exactly from the Beta posterior); and our look-ahead variant, which also values up to VOI_LOOKAHEAD pulls in a row
 * on one arm, per pull. When no pull has any value, the information rules pull the least-pulled arm.
 */
import { mulberry32 } from "@/lib/random/rng";

export const SC_SEED = 140000;
export const VOI_LOOKAHEAD = 10;

export interface ArmState {
  s: number[];
  p: number[];
}

export const postMean = (st: ArmState, i: number) => (st.s[i] + 1) / (st.p[i] + 2);

/** the arm the agent would pick now: highest posterior mean, lowest index on ties */
export function bestArm(st: ArmState): number {
  let b = 0;
  for (let i = 1; i < st.s.length; i++) if (postMean(st, i) > postMean(st, b) + 1e-12) b = i;
  return b;
}

/** expected gain in the posterior mean of the final choice from m more pulls of arm i */
export function voi(st: ArmState, i: number, m = 1): number {
  const a = st.s[i] + 1;
  const b = st.p[i] - st.s[i] + 1;
  let other = -Infinity;
  for (let j = 0; j < st.s.length; j++) if (j !== i) other = Math.max(other, postMean(st, j));
  const now = Math.max(a / (a + b), other);
  // beta-binomial probabilities of k successes in m pulls, by recurrence
  let pk = 1;
  for (let j = 0; j < m; j++) pk *= (b + j) / (a + b + j);
  let total = 0;
  for (let k = 0; k <= m; k++) {
    total += pk * Math.max((a + k) / (a + b + m), other);
    if (k < m) pk *= ((m - k) / (k + 1)) * ((a + k) / (b + m - k - 1));
  }
  return Math.max(0, total - now);
}

export function ucbIndex(st: ArmState, i: number, t: number): number {
  return st.p[i] === 0 ? Infinity : st.s[i] / st.p[i] + Math.sqrt((2 * Math.log(t)) / st.p[i]);
}

export interface ScProblem {
  theta: number[];
  /** outcomes[i][j] = result of the j-th pull of arm i, so every rule sees the same results */
  outcomes: number[][];
}

export function scProblem(k: number, s: number, maxPulls: number): ScProblem {
  const rng = mulberry32(SC_SEED + 1000 * k + s);
  const theta = Array.from({ length: k }, () => rng());
  const outcomes = theta.map((th, i) => {
    const r = mulberry32(SC_SEED + 500000 + 100000 * k + 1000 * s + i);
    return Array.from({ length: maxPulls }, () => (r() < th ? 1 : 0));
  });
  return { theta, outcomes };
}

export type ScRule = "uniform" | "ucb1" | "myopic" | "lookahead";
export const SC_RULES: ScRule[] = ["uniform", "ucb1", "myopic", "lookahead"];

export interface ScStep {
  state: ArmState;
  /** value of one more pull of each arm, and UCB1's index, before this pull */
  voi: number[];
  ucb: number[];
  arm: number | null;
  fallback: boolean;
}

export interface ScRun {
  steps: ScStep[];
  choice: number;
  simpleRegret: number;
  cumulativeRegret: number;
  pulls: number[];
  fallbacks: number;
}

function leastPulled(st: ArmState): number {
  let b = 0;
  for (let i = 1; i < st.p.length; i++) if (st.p[i] < st.p[b]) b = i;
  return b;
}

/** the arm a rule pulls next; fallback = the information rules found no pull with any value */
export function pickArm(st: ArmState, rule: ScRule, t: number, remaining: number): { arm: number; fallback: boolean } {
  const K = st.s.length;
  if (rule === "uniform") return { arm: t % K, fallback: false };
  if (rule === "ucb1") {
    let b = 0;
    for (let i = 1; i < K; i++) if (ucbIndex(st, i, t) > ucbIndex(st, b, t) + 1e-12) b = i;
    return { arm: b, fallback: false };
  }
  const depth = rule === "myopic" ? 1 : Math.min(VOI_LOOKAHEAD, remaining);
  let best = 0;
  let arm = -1;
  for (let i = 0; i < K; i++) {
    let v = 0;
    for (let m = 1; m <= depth; m++) v = Math.max(v, voi(st, i, m) / m);
    if (v > best + 1e-12) {
      best = v;
      arm = i;
    }
  }
  return arm === -1 ? { arm: leastPulled(st), fallback: true } : { arm, fallback: false };
}

export function scRun(pb: ScProblem, rule: ScRule, n: number, record = false): ScRun {
  const K = pb.theta.length;
  let st: ArmState = { s: Array(K).fill(0), p: Array(K).fill(0) };
  const steps: ScStep[] = [];
  const top = Math.max(...pb.theta);
  let cumulative = 0;
  let fallbacks = 0;
  for (let t = 0; t < n; t++) {
    const { arm, fallback } = pickArm(st, rule, t, n - t);
    if (fallback) fallbacks++;
    if (record) steps.push({ state: st, voi: st.s.map((_, i) => voi(st, i)), ucb: st.s.map((_, i) => ucbIndex(st, i, t)), arm, fallback });
    cumulative += top - pb.theta[arm];
    const s = st.s.slice();
    const p = st.p.slice();
    s[arm] += pb.outcomes[arm][p[arm]];
    p[arm] += 1;
    st = { s, p };
  }
  if (record) steps.push({ state: st, voi: st.s.map((_, i) => voi(st, i)), ucb: st.s.map((_, i) => ucbIndex(st, i, n)), arm: null, fallback: false });
  const choice = bestArm(st);
  return { steps, choice, simpleRegret: top - pb.theta[choice], cumulativeRegret: cumulative, pulls: st.p, fallbacks };
}

export const SC_ARMS = [3, 10];
export const SC_BUDGETS = [30, 100, 300];
export const SC_SEEDS = 2000;

export interface ScRow {
  arms: number;
  budget: number;
  rule: ScRule;
  /** means over the seeds, three decimals */
  simple: number;
  /** cumulative regret per pull */
  perPull: number;
  /** share of seeds on which the best arm was chosen */
  best: number;
  /** share of pulls on which no pull had any value (information rules only) */
  fallback: number;
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;

export function scRows(seeds = SC_SEEDS): ScRow[] {
  const rows: ScRow[] = [];
  const maxN = Math.max(...SC_BUDGETS);
  for (const k of SC_ARMS) {
    const problems = Array.from({ length: seeds }, (_, s) => scProblem(k, s, maxN));
    for (const n of SC_BUDGETS)
      for (const rule of SC_RULES) {
        let simple = 0;
        let cum = 0;
        let best = 0;
        let fb = 0;
        for (const pb of problems) {
          const r = scRun(pb, rule, n);
          simple += r.simpleRegret;
          cum += r.cumulativeRegret / n;
          if (r.simpleRegret === 0) best++;
          fb += r.fallbacks / n;
        }
        rows.push({ arms: k, budget: n, rule, simple: r3(simple / seeds), perPull: r3(cum / seeds), best: r3(best / seeds), fallback: r3(fb / seeds) });
      }
  }
  return rows;
}
