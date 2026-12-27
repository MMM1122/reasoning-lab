/**
 * Baum–Welch: learning an HMM's prior, transition and observation probabilities from observations alone, by EM.
 * E step: scaled forward–backward gives γ_t(i) = P(S_t = i | o_1..o_T) and ξ_t(i, j) = P(S_t = i, S_{t+1} = j | o_1..o_T).
 * M step: prior = γ_1, trans[i][j] = Σ_t ξ_t(i, j) / Σ_{t<T} γ_t(i), emit[i][k] = Σ_{t: o_t = k} γ_t(i) / Σ_t γ_t(i).
 * Each iteration never lowers the log-likelihood ln P(o_1..o_T); it can stop at a local maximum, and a start with
 * identical states is a fixed point it never leaves.
 */
import { mulberry32 } from "../random/rng";
import { machineHMM, type HMM } from "./hmm";

export const TRUE_HMM: HMM = machineHMM();

/** Hidden states and observations sampled from h; S_1 is drawn from the prior. */
export function sampleHmm(h: HMM, T: number, seed: number): { states: number[]; obs: number[] } {
  const rng = mulberry32(seed);
  const draw = (p: number[]) => {
    let u = rng(),
      i = 0;
    while (i < p.length - 1 && u >= p[i]) u -= p[i++];
    return i;
  };
  const states: number[] = [],
    obs: number[] = [];
  let s = draw(h.prior);
  for (let t = 0; t < T; t++) {
    if (t > 0) s = draw(h.trans[s]);
    states.push(s);
    obs.push(draw(h.emit[s]));
  }
  return { states, obs };
}

export interface EStep {
  logLik: number;
  gamma: number[][];
  /** Σ_t ξ_t(i, j): expected number of i → j transitions */
  transCounts: number[][];
  /** Σ_{t: o_t = k} γ_t(i): expected number of times in i observing k */
  emitCounts: number[][];
}

/** Scaled forward–backward. */
export function eStep(h: HMM, obs: number[]): EStep {
  const n = h.states.length,
    T = obs.length;
  const alpha: number[][] = [],
    c: number[] = [];
  for (let t = 0; t < T; t++) {
    const a = h.states.map((_, j) => (t === 0 ? h.prior[j] : alpha[t - 1].reduce((s, x, i) => s + x * h.trans[i][j], 0)) * h.emit[j][obs[t]]);
    const z = a.reduce((x, y) => x + y, 0);
    c.push(z);
    alpha.push(a.map((x) => x / z));
  }
  const beta: number[][] = Array.from({ length: T }, () => new Array(n).fill(1));
  for (let t = T - 2; t >= 0; t--) for (let i = 0; i < n; i++) beta[t][i] = h.states.reduce((s, _, j) => s + h.trans[i][j] * h.emit[j][obs[t + 1]] * beta[t + 1][j], 0) / c[t + 1];
  const gamma = alpha.map((a, t) => a.map((x, i) => x * beta[t][i]));
  const transCounts = h.states.map(() => new Array(n).fill(0));
  for (let t = 0; t < T - 1; t++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) transCounts[i][j] += (alpha[t][i] * h.trans[i][j] * h.emit[j][obs[t + 1]] * beta[t + 1][j]) / c[t + 1];
  const emitCounts = h.states.map(() => new Array(h.observations.length).fill(0));
  for (let t = 0; t < T; t++) for (let i = 0; i < n; i++) emitCounts[i][obs[t]] += gamma[t][i];
  return { logLik: c.reduce((s, x) => s + Math.log(x), 0), gamma, transCounts, emitCounts };
}

export function mStep(h: HMM, e: EStep): HMM {
  const norm = (row: number[]) => {
    const z = row.reduce((a, b) => a + b, 0);
    return z > 0 ? row.map((x) => x / z) : row.map(() => 1 / row.length);
  };
  return { ...h, prior: e.gamma[0].slice(), trans: e.transCounts.map(norm), emit: e.emitCounts.map(norm) };
}

export interface BwIteration {
  k: number;
  hmm: HMM;
  /** log-likelihood of the observations under hmm */
  logLik: number;
  /** the E step's expected counts under hmm (the next M step divides them) */
  transCounts: number[][];
  emitCounts: number[][];
}

export function baumWelch(start: HMM, obs: number[], tol = 1e-8, maxIter = 1000): BwIteration[] {
  let h = start;
  let e = eStep(h, obs);
  const its: BwIteration[] = [{ k: 0, hmm: h, logLik: e.logLik, transCounts: e.transCounts, emitCounts: e.emitCounts }];
  for (let k = 1; k <= maxIter; k++) {
    h = mStep(h, e);
    e = eStep(h, obs);
    its.push({ k, hmm: h, logLik: e.logLik, transCounts: e.transCounts, emitCounts: e.emitCounts });
    if (Math.abs(e.logLik - its[k - 1].logLik) < tol) break;
  }
  return its;
}

/* ---------------- Starting points ---------------- */

export type BwStart = "identical" | "swapped" | "near" | "random1" | "random2" | "random3";
export const BW_STARTS: BwStart[] = ["near", "swapped", "random1", "random2", "random3", "identical"];

const hmmFrom = (stayW: number, stayF: number, failW: number, failF: number, priorF: number): HMM => machineHMM(stayW, stayF, failW, failF, priorF);

export function startHmm(s: BwStart): HMM {
  switch (s) {
    case "identical":
      return hmmFrom(0.5, 0.5, 0.3, 0.3, 0.5);
    case "swapped":
      return hmmFrom(0.7, 0.8, 0.5, 0.2, 0.5);
    case "near":
      return hmmFrom(0.8, 0.7, 0.2, 0.5, 0.5);
    default: {
      const rng = mulberry32(21000 + Number(s.slice(6)));
      const u = () => 0.05 + 0.9 * rng();
      return hmmFrom(u(), u(), u(), u(), 0.5);
    }
  }
}

/** The learned model's numbers in the true model's labelling: if matching state 0 to the true Faulty fits better, swap. */
export function aligned(h: HMM): { stayWorking: number; stayFaulty: number; failIfWorking: number; failIfFaulty: number; swapped: boolean } {
  const plain = { stayWorking: h.trans[0][0], stayFaulty: h.trans[1][1], failIfWorking: h.emit[0][1], failIfFaulty: h.emit[1][1] };
  const swapped = { stayWorking: h.trans[1][1], stayFaulty: h.trans[0][0], failIfWorking: h.emit[1][1], failIfFaulty: h.emit[0][1] };
  const err = (p: typeof plain) => Math.abs(p.stayWorking - 0.9) + Math.abs(p.stayFaulty - 0.8) + Math.abs(p.failIfWorking - 0.1) + Math.abs(p.failIfFaulty - 0.6);
  return err(swapped) < err(plain) ? { ...swapped, swapped: true } : { ...plain, swapped: false };
}

export const BW_LENGTHS = [50, 200, 1000] as const;
export const BW_SEED = 20000;
export const BW_TOL = 1e-8;
export const BW_MAX_ITER = 1000;

/** The observations used for a sequence length (seed 20000 + T). */
export const bwObs = (T: number) => sampleHmm(TRUE_HMM, T, BW_SEED + T).obs;

export interface BwRow {
  T: number;
  start: BwStart;
  iterations: number;
  logLik: number;
  /** log-likelihood of the same observations under the true model */
  trueLogLik: number;
  stayWorking: number;
  stayFaulty: number;
  failIfWorking: number;
  failIfFaulty: number;
  swapped: boolean;
  /** the two learned states are the same (within 10⁻⁶) */
  identical: boolean;
  /** stopped by the iteration cap rather than by the tolerance */
  capped: boolean;
}

export function bwRow(T: number, start: BwStart): BwRow {
  const obs = bwObs(T);
  const its = baumWelch(startHmm(start), obs, BW_TOL, BW_MAX_ITER);
  const last = its[its.length - 1];
  const a = aligned(last.hmm);
  const h = last.hmm;
  const identical = Math.abs(h.emit[0][1] - h.emit[1][1]) < 1e-6 && Math.abs(h.trans[0][0] - h.trans[1][0]) < 1e-6;
  return { T, start, iterations: its.length - 1, logLik: last.logLik, trueLogLik: eStep(TRUE_HMM, obs).logLik, ...a, identical, capped: its.length - 1 === BW_MAX_ITER && Math.abs(last.logLik - its[its.length - 2].logLik) >= BW_TOL };
}
