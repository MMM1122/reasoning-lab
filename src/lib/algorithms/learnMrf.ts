/**
 * Learning the coupling J of the 4 × 4 pixel-grid Markov network in mrf.ts from clean example images drawn from
 * P(x) = e^(J·S(x)) / Z(J), where S(x) = Σ over the 24 neighbouring pairs of x_i·x_j (agreements minus
 * disagreements).
 *
 * Maximum likelihood: the average log-likelihood of n images is J·S̄ − ln Z(J), with S̄ their mean agreement sum.
 * Its derivative is S̄ − E_J[S] (observed minus expected agreement) and its second derivative −Var_J[S] < 0, so the
 * maximum is the J at which the model expects exactly the agreement seen in the data. Z(J) needs a sum over all
 * 65,536 images; here it is exact because only the count of images at each value of S matters.
 *
 * Pseudo-likelihood replaces the joint by the product of every pixel's conditional given its neighbours,
 * Π_i P(x_i | x_N(i)) = Π_i σ(2·J·x_i·Σ_{j∈N(i)} x_j), which needs no Z at all. It is also concave in J and
 * consistent, but it throws away some information, so its estimates spread more.
 *
 * When every training image is all one colour (the largest possible S), both maxima are at J = ∞; pseudo-likelihood
 * also runs off whenever no pixel in any image disagrees with more than half of its neighbours (every
 * x_i·Σ neighbours ≥ 0). Estimates are therefore searched on [ML_J_MIN, ML_J_MAX] and datasets reaching the cap
 * are counted.
 */
import { mulberry32 } from "../random/rng";
import { MRF_EDGES, MRF_NEIGHBOURS, MRF_N, MRF_STATES, pairSums, samplePrior, toSpins } from "./mrf";

export const ML_J_TRUES = [0.25, 0.5, 0.75];
export const ML_SIZES = [5, 20, 100, 500];
export const ML_DATASETS = 200;
export const ML_SEED = 38000;
export const ML_J_MIN = -3;
export const ML_J_MAX = 3;

let histCache: Float64Array | null = null;
/** Number of images at each agreement sum S = −24..24 (index S + 24). */
export function agreementCounts(): Float64Array {
  if (histCache) return histCache;
  const out = new Float64Array(2 * MRF_EDGES.length + 1);
  const p = pairSums();
  for (let s = 0; s < MRF_STATES; s++) out[p[s] + MRF_EDGES.length]++;
  histCache = out;
  return out;
}

/** ln Z(J), E_J[S] and Var_J[S] from the agreement counts. */
export function partition(J: number): { logZ: number; mean: number; variance: number } {
  const c = agreementCounts();
  const E = MRF_EDGES.length;
  const top = Math.abs(J) * E;
  let z = 0;
  let m1 = 0;
  let m2 = 0;
  for (let k = 0; k < c.length; k++) {
    if (!c[k]) continue;
    const S = k - E;
    const w = c[k] * Math.exp(J * S - top);
    z += w;
    m1 += w * S;
    m2 += w * S * S;
  }
  const mean = m1 / z;
  return { logZ: Math.log(z) + top, mean, variance: m2 / z - mean * mean };
}

/** Average log-likelihood per image at J for images with mean agreement sum sBar. */
export const avgLogLik = (J: number, sBar: number) => J * sBar - partition(J).logZ;

/** For each pixel of each image, x_i·Σ neighbours: all pseudo-likelihood needs. */
export function localSums(images: number[]): number[] {
  const out: number[] = [];
  for (const s of images) {
    const x = toSpins(s);
    for (let i = 0; i < MRF_N; i++) out.push(x[i] * MRF_NEIGHBOURS[i].reduce((a, j) => a + x[j], 0));
  }
  return out;
}

const logSigmoid = (z: number) => (z >= 0 ? -Math.log1p(Math.exp(-z)) : z - Math.log1p(Math.exp(z)));

/** Average log pseudo-likelihood per image: (1/n)·Σ_images Σ_i ln σ(2J·x_i·Σ neighbours). */
export const avgPseudoLik = (J: number, locals: number[], n: number) => locals.reduce((a, v) => a + logSigmoid(2 * J * v), 0) / n;

/** Root of a decreasing function on [lo, hi] by bisection; returns the bound if there is no sign change. */
function decreasingRoot(f: (J: number) => number, lo = ML_J_MIN, hi = ML_J_MAX): number {
  if (f(hi) >= 0) return hi;
  if (f(lo) <= 0) return lo;
  for (let it = 0; it < 80; it++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Maximum-likelihood J: where E_J[S] = sBar. */
export const mlEstimate = (sBar: number) => decreasingRoot((J) => sBar - partition(J).mean);

/** Maximum-pseudo-likelihood J: where Σ 2v·σ(−2Jv) = 0 over the local sums v. */
export const plEstimate = (locals: number[]) => decreasingRoot((J) => locals.reduce((a, v) => a + 2 * v / (1 + Math.exp(2 * J * v)), 0));

/** Dataset d (0-based) of n images at J_true: seed ML_SEED + 1000·(4·index of J_true + index of n) + d + 1. */
export function dataset(jTrue: number, n: number, d: number): number[] {
  const rng = mulberry32(ML_SEED + 1000 * (4 * ML_J_TRUES.indexOf(jTrue) + ML_SIZES.indexOf(n)) + d + 1);
  return Array.from({ length: n }, () => samplePrior(rng(), jTrue));
}

export const meanAgreement = (images: number[]) => images.reduce((a, s) => a + pairSums()[s], 0) / images.length;

export interface FitResult {
  sBar: number;
  ml: number;
  pl: number;
}

export function fit(images: number[]): FitResult {
  const sBar = meanAgreement(images);
  return { sBar, ml: mlEstimate(sBar), pl: plEstimate(localSums(images)) };
}

export interface LearnRow {
  jTrue: number;
  n: number;
  mlMean: number;
  mlSd: number;
  mlRmse: number;
  plMean: number;
  plSd: number;
  plRmse: number;
  /** datasets whose ML or PL estimate hit the search cap */
  mlCapped: number;
  plCapped: number;
  /** share of datasets where ML is closer to the truth than PL */
  mlCloser: number;
}

/** Both estimators over ML_DATASETS seeded datasets of n images at J_true. */
export function learnRow(jTrue: number, n: number, datasets = ML_DATASETS): LearnRow {
  const ml: number[] = [];
  const pl: number[] = [];
  let mlCapped = 0;
  let plCapped = 0;
  let closer = 0;
  for (let d = 0; d < datasets; d++) {
    const f = fit(dataset(jTrue, n, d));
    ml.push(f.ml);
    pl.push(f.pl);
    if (f.ml >= ML_J_MAX) mlCapped++;
    if (f.pl >= ML_J_MAX) plCapped++;
    if (Math.abs(f.ml - jTrue) < Math.abs(f.pl - jTrue)) closer++;
  }
  const stats = (v: number[]) => {
    const mean = v.reduce((a, x) => a + x, 0) / v.length;
    const sd = Math.sqrt(v.reduce((a, x) => a + (x - mean) ** 2, 0) / (v.length - 1));
    const rmse = Math.sqrt(v.reduce((a, x) => a + (x - jTrue) ** 2, 0) / v.length);
    return { mean, sd, rmse };
  };
  const a = stats(ml);
  const b = stats(pl);
  return { jTrue, n, mlMean: a.mean, mlSd: a.sd, mlRmse: a.rmse, plMean: b.mean, plSd: b.sd, plRmse: b.rmse, mlCapped, plCapped, mlCloser: closer / datasets };
}
