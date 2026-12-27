/**
 * A one-dimensional Kalman filter for a random walk observed through noise:
 *   x_t = x_{t−1} + w_t, w_t ~ N(0, q);   z_t = x_t + v_t, v_t ~ N(0, r);   x_0 ~ N(0, P_0).
 * The belief stays Gaussian, N(μ, P). Predict: μ⁻ = μ, P⁻ = P + q. Update: K = P⁻/(P⁻ + r), μ = μ⁻ + K(z − μ⁻), P = (1 − K)P⁻.
 * A bootstrap particle filter on the same model is the sampling approximation to the same posterior.
 */
import { gaussian, mulberry32 } from "@/lib/random/rng";

export const KF_STEPS = 50;
export const KF_SEEDS = 20;
export const KF_R = 1;
export const KF_P0 = 1;
export const KF_QS = [0, 0.01, 0.1, 1, 10];
export const KF_PARTICLES = 100;

export interface KfTrack {
  /** true positions x_1..x_T */
  x: number[];
  /** readings z_1..z_T */
  z: number[];
}

export function kfTrack(q: number, seed: number, steps = KF_STEPS, r = KF_R): KfTrack {
  const rng = mulberry32(11000 + seed);
  let x = gaussian(rng, 0, Math.sqrt(KF_P0));
  const xs: number[] = [],
    zs: number[] = [];
  for (let t = 0; t < steps; t++) {
    x += gaussian(rng, 0, Math.sqrt(q));
    xs.push(x);
    zs.push(x + gaussian(rng, 0, Math.sqrt(r)));
  }
  return { x: xs, z: zs };
}

export interface KfStep {
  priorMean: number;
  priorVar: number;
  gain: number;
  mean: number;
  variance: number;
}

export function kalman(z: number[], q: number, r = KF_R, mu0 = 0, p0 = KF_P0): KfStep[] {
  let mu = mu0,
    P = p0;
  return z.map((zt) => {
    const priorMean = mu,
      priorVar = P + q;
    const gain = priorVar / (priorVar + r);
    mu = priorMean + gain * (zt - priorMean);
    P = (1 - gain) * priorVar;
    return { priorMean, priorVar, gain, mean: mu, variance: P };
  });
}

/** The gain the filter settles to: P⁻ solves P⁻ = (P⁻ r)/(P⁻ + r) + q, so P⁻ = (q + √(q² + 4qr))/2. */
export function steadyGain(q: number, r = KF_R): number {
  const pm = (q + Math.sqrt(q * q + 4 * q * r)) / 2;
  return pm / (pm + r);
}

/** Bootstrap particle filter: move each particle by the motion model, weight by the reading's likelihood, report the weighted mean, resample. */
export function particleTrack(z: number[], q: number, n: number, seed: number, r = KF_R): { mean: number[]; distinct: number } {
  const rng = mulberry32(12000 + seed);
  let ps = Array.from({ length: n }, () => gaussian(rng, 0, Math.sqrt(KF_P0)));
  const mean: number[] = [];
  for (const zt of z) {
    ps = ps.map((p) => p + gaussian(rng, 0, Math.sqrt(q)));
    const w = ps.map((p) => Math.exp(-((zt - p) ** 2) / (2 * r)));
    const tot = w.reduce((a, b) => a + b, 0);
    mean.push(ps.reduce((a, p, i) => a + (p * w[i]) / tot, 0));
    const cum: number[] = [];
    let acc = 0;
    for (const wi of w) cum.push((acc += wi / tot));
    ps = ps.map(() => {
      const u = rng();
      let i = 0;
      while (i < n - 1 && cum[i] <= u) i++;
      return ps[i];
    });
  }
  return { mean, distinct: new Set(ps).size };
}

export interface KfRow {
  q: number;
  steady: number;
  /** root mean squared error over all steps and seeds */
  kalman: number;
  reading: number;
  particle: number;
  /** distinct particle positions after the last resampling, averaged over seeds */
  distinct: number;
}

const rmse = (a: number[], b: number[]) => a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0);

export function kfRow(q: number): KfRow {
  let k = 0,
    z = 0,
    p = 0,
    distinct = 0,
    n = 0;
  for (let s = 1; s <= KF_SEEDS; s++) {
    const tr = kfTrack(q, s);
    k += rmse(
      kalman(tr.z, q).map((st) => st.mean),
      tr.x,
    );
    z += rmse(tr.z, tr.x);
    const pf = particleTrack(tr.z, q, KF_PARTICLES, s);
    p += rmse(pf.mean, tr.x);
    distinct += pf.distinct / KF_SEEDS;
    n += tr.x.length;
  }
  return { q, steady: steadyGain(q), kalman: Math.sqrt(k / n), reading: Math.sqrt(z / n), particle: Math.sqrt(p / n), distinct };
}

export function kfTable(): KfRow[] {
  return KF_QS.map(kfRow);
}
