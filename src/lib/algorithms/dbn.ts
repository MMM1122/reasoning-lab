/**
 * Dynamic Bayesian networks: a two-slice network over n binary state variables X1..Xn, unrolled over time.
 * Structure (a chain of influence): X1' depends on X1; Xi' depends on Xi and X(i−1) for i > 1; each Xi has one
 * noisy sensor Oi. Exact filtering keeps the joint belief over all 2^n states; the fully factored approximation
 * (Boyen–Koller with one variable per cluster) keeps only the n marginals and multiplies them back together.
 */
import { mulberry32 } from "../random/rng";

export interface DbnParams {
  n: number;
  /** 0 = every variable follows only itself; 1 = it follows only its predecessor */
  coupling: number;
  /** P(sensor reads the true value) */
  accuracy: number;
}

/** P(Xi' = 1 | Xi = self, X(i−1) = prev): 0.1 + 0.8 · ((1 − c)·self + c·prev); X1 ignores prev. */
export function pNext(i: number, self: number, prev: number, c: number): number {
  return i === 0 ? 0.1 + 0.8 * self : 0.1 + 0.8 * ((1 - c) * self + c * prev);
}

export const bit = (s: number, i: number) => (s >> i) & 1;

/** Number of transition probabilities to specify. */
export function dbnTransitionParams(n: number): number {
  return 2 + 4 * (n - 1);
}
/** The same model as a hidden Markov model over the joint state: each of 2^n rows has 2^n − 1 free entries. */
export function hmmTransitionParams(n: number): number {
  return 2 ** n * (2 ** n - 1);
}
/** Sensor parameters: each Oi has P(Oi = 1 | Xi) for two values of Xi; a hidden Markov model with the joint reading as its observation needs 2^n · (2^n − 1). */
export const dbnSensorParams = (n: number) => 2 * n;
export const hmmSensorParams = (n: number) => 2 ** n * (2 ** n - 1);

export interface Trajectory {
  states: number[];
  obs: number[];
}

/** True states x_0..x_T (x_0 from the uniform prior) and readings o_1..o_T (obs[0] unused = −1). */
export function simulate(p: DbnParams, T: number, seed: number): Trajectory {
  const rng = mulberry32(seed);
  let s = 0;
  for (let i = 0; i < p.n; i++) if (rng() < 0.5) s |= 1 << i;
  const states = [s],
    obs = [-1];
  for (let t = 1; t <= T; t++) {
    let ns = 0;
    for (let i = 0; i < p.n; i++) if (rng() < pNext(i, bit(s, i), i ? bit(s, i - 1) : 0, p.coupling)) ns |= 1 << i;
    let o = 0;
    for (let i = 0; i < p.n; i++) if ((rng() < p.accuracy ? bit(ns, i) : 1 - bit(ns, i)) === 1) o |= 1 << i;
    s = ns;
    states.push(s);
    obs.push(o);
  }
  return { states, obs };
}

/** Joint belief after one prediction step, computed by bringing in X_n', X_(n−1)', … one at a time and summing out the old Xi as soon as nothing still needs it: n · 2^(n+1) multiplications. */
export function predictJoint(b: Float64Array, p: DbnParams): { b: Float64Array; mults: number } {
  const n = p.n;
  // index layout: bit i holds the new value of variable i when i ≥ k, the old value when i < k
  let cur: Float64Array = Float64Array.from(b);
  let mults = 0;
  for (let k = n - 1; k >= 0; k--) {
    // sum out old X_k while introducing new X_k, which depends on old X_k and old X_(k−1)
    const next = new Float64Array(cur.length);
    for (let s = 0; s < cur.length; s++) {
      const v = cur[s];
      if (v === 0) {
        mults += 2;
        continue;
      }
      const self = bit(s, k),
        prev = k ? bit(s, k - 1) : 0;
      const p1 = pNext(k, self, prev, p.coupling);
      const base = s & ~(1 << k);
      next[base | (1 << k)] += v * p1;
      next[base] += v * (1 - p1);
      mults += 2;
    }
    cur = next;
  }
  return { b: cur, mults };
}

export function updateJoint(b: Float64Array, o: number, p: DbnParams): { b: Float64Array; z: number } {
  const out = new Float64Array(b.length);
  let z = 0;
  for (let s = 0; s < b.length; s++) {
    let l = 1;
    for (let i = 0; i < p.n; i++) l *= bit(s, i) === bit(o, i) ? p.accuracy : 1 - p.accuracy;
    out[s] = b[s] * l;
    z += out[s];
  }
  for (let s = 0; s < b.length; s++) out[s] /= z;
  return { b: out, z };
}

export function marginalsOf(b: Float64Array, n: number): number[] {
  const m = new Array(n).fill(0);
  for (let s = 0; s < b.length; s++) for (let i = 0; i < n; i++) if (bit(s, i)) m[i] += b[s];
  return m;
}

export function productJoint(m: number[]): Float64Array {
  const out = new Float64Array(2 ** m.length);
  for (let s = 0; s < out.length; s++) {
    let v = 1;
    for (let i = 0; i < m.length; i++) v *= bit(s, i) ? m[i] : 1 - m[i];
    out[s] = v;
  }
  return out;
}

/** Factored prediction: P(Xi' = 1) = Σ over the parents' values of their (assumed independent) marginals times the CPT entry. */
export function predictFactored(m: number[], p: DbnParams): { m: number[]; mults: number } {
  let mults = 0;
  const out = m.map((mi, i) => {
    if (i === 0) {
      mults += 2;
      return mi * pNext(0, 1, 0, p.coupling) + (1 - mi) * pNext(0, 0, 0, p.coupling);
    }
    const mp = m[i - 1];
    let v = 0;
    for (const self of [0, 1])
      for (const prev of [0, 1]) {
        v += (self ? mi : 1 - mi) * (prev ? mp : 1 - mp) * pNext(i, self, prev, p.coupling);
        mults += 2;
      }
    return v;
  });
  return { m: out, mults };
}

export function updateFactored(m: number[], o: number, p: DbnParams): number[] {
  return m.map((mi, i) => {
    const l1 = bit(o, i) ? p.accuracy : 1 - p.accuracy;
    const l0 = bit(o, i) ? 1 - p.accuracy : p.accuracy;
    return (mi * l1) / (mi * l1 + (1 - mi) * l0);
  });
}

export interface FilterStep {
  t: number;
  exact: Float64Array;
  exactMarg: number[];
  factored: number[];
  /** largest |exact − factored| over the marginals */
  margErr: number;
  /** total variation between the exact joint and the product of the factored marginals */
  tv: number;
  /** total variation between the exact joint and the product of its own marginals: the correlation the factored form cannot hold */
  tvOwn: number;
}

export function runFilters(p: DbnParams, traj: Trajectory): { steps: FilterStep[]; exactMults: number; factoredMults: number } {
  const N = 2 ** p.n;
  let b: Float64Array = new Float64Array(N).fill(1 / N);
  let m: number[] = new Array(p.n).fill(0.5);
  const tvd = (a: Float64Array, c: Float64Array) => {
    let d = 0;
    for (let s = 0; s < a.length; s++) d += Math.abs(a[s] - c[s]);
    return d / 2;
  };
  const steps: FilterStep[] = [{ t: 0, exact: b, exactMarg: m.slice(), factored: m.slice(), margErr: 0, tv: 0, tvOwn: 0 }];
  let exactMults = 0,
    factoredMults = 0;
  for (let t = 1; t < traj.states.length; t++) {
    const pj = predictJoint(b, p);
    exactMults += pj.mults + N * (p.n + 1);
    b = updateJoint(pj.b, traj.obs[t], p).b;
    const pf = predictFactored(m, p);
    factoredMults += pf.mults + 4 * p.n;
    m = updateFactored(pf.m, traj.obs[t], p);
    const em = marginalsOf(b, p.n);
    steps.push({ t, exact: b, exactMarg: em, factored: m, margErr: Math.max(...em.map((x, i) => Math.abs(x - m[i]))), tv: tvd(b, productJoint(m)), tvOwn: tvd(b, productJoint(em)) });
  }
  return { steps, exactMults, factoredMults };
}

/* ---------------- Batch ---------------- */

export const DBN_SEEDS = 20;
export const DBN_T = 50;
export const DBN_SEED = 26000;
export const DBN_NS = [3, 6, 10];
export const DBN_COUPLINGS = [0, 0.3, 0.6, 0.9];

export interface DbnRow {
  n: number;
  coupling: number;
  /** mean over steps, variables and seeds of |exact − factored| marginal */
  meanErr: number;
  /** largest marginal error seen in any run */
  maxErr: number;
  /** mean total variation between the exact joint and the factored product */
  meanTv: number;
  /** per cent of (step, variable) cells where the factored marginal is on the other side of 0.5 */
  disagree: number;
  /** mean marginal error over the first 10 steps and over the last 10 */
  earlyErr: number;
  lateErr: number;
  exactMults: number;
  factoredMults: number;
}

export function dbnRow(n: number, coupling: number, accuracy = 0.8, seeds = DBN_SEEDS, T = DBN_T): DbnRow {
  const p = { n, coupling, accuracy };
  let sumErr = 0,
    cnt = 0,
    maxErr = 0,
    sumTv = 0,
    dis = 0,
    early = 0,
    late = 0,
    em = 0,
    fm = 0;
  for (let s = 1; s <= seeds; s++) {
    const r = runFilters(p, simulate(p, T, DBN_SEED + 1000 * n + Math.round(100 * coupling) + s));
    for (const st of r.steps.slice(1)) {
      for (let i = 0; i < n; i++) {
        const e = Math.abs(st.exactMarg[i] - st.factored[i]);
        sumErr += e;
        cnt++;
        maxErr = Math.max(maxErr, e);
        if (st.exactMarg[i] > 0.5 !== st.factored[i] > 0.5 && Math.abs(st.exactMarg[i] - 0.5) > 1e-12) dis++;
        if (st.t <= 10) early += e;
        if (st.t > T - 10) late += e;
      }
      sumTv += st.tv;
    }
    em = r.exactMults / T;
    fm = r.factoredMults / T;
  }
  const r4 = (x: number) => Math.round(x * 10000) / 10000;
  return { n, coupling, meanErr: r4(sumErr / cnt), maxErr: r4(maxErr), meanTv: r4(sumTv / (seeds * T)), disagree: Math.round((1000 * dis) / cnt) / 10, earlyErr: r4(early / (seeds * 10 * n)), lateErr: r4(late / (seeds * 10 * n)), exactMults: em, factoredMults: fm };
}
