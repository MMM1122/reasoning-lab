/**
 * A conditional random field (CRF) for the 4 × 4 noisy-image grid of mrf.ts:
 *   P(x | y) = e^(J·S(x) + h·A(x, y) + b·B(x)) / Z(y),
 * with S(x) = Σ over neighbouring pairs of x_i·x_j, A(x, y) = Σ_i x_i·y_i and B(x) = Σ_i x_i. It models only the
 * clean image given the noisy one, so the three weights are learned together from (clean, noisy) training pairs by
 * maximising the conditional log-likelihood Σ_pairs [J·S + h·A + b·B − ln Z(y)]. That objective is concave; its
 * gradient is observed minus expected features under P(· | y), and Newton's method uses their covariance.
 *
 * The joint (generative) alternative models how the data arose: a prior P(x) ∝ e^(J·S(x)), fitted by maximum
 * likelihood on the clean images alone (as in learnMrf.ts), times a noise model fitted by counting flips. With the
 * symmetric noise model of mrf.ts (one flip rate ε, so h = ½ ln((1 − ε)/ε) and b = 0) it is misspecified when light
 * and dark pixels flip at different rates; with a two-rate noise model (ε₊ for light pixels, ε₋ for dark) it is not.
 * Two rates give the per-pixel log-likelihood ratios L(y = +1) = ln((1 − ε₊)/ε₋) and L(y = −1) = ln(ε₊/(1 − ε₋)),
 * which is the CRF's unary term with h = (L₊ − L₋)/4 and b = (L₊ + L₋)/4. So the CRF can represent either kind of
 * noise without being told which one produced the data.
 *
 * For a fixed y the posterior depends on x only through S and the numbers k₁, k₂ of light pixels among the pixels
 * observed light and dark. The counts of images per (S, k₁, k₂), and per pixel for marginals, are built once per
 * noisy image, after which any weights are cheap and exact.
 */
import { mulberry32 } from "../random/rng";
import { mlEstimate } from "./learnMrf";
import { MRF_EDGES, MRF_N, MRF_STATES, pairSums, samplePrior } from "./mrf";

export const CRF_SOURCES = ["symmetric", "asymmetric"] as const;
export type CrfSource = (typeof CRF_SOURCES)[number];
/** flip probabilities for a light (+1) and a dark (−1) pixel */
export const CRF_NOISE: Record<CrfSource, { up: number; down: number }> = { symmetric: { up: 0.2, down: 0.2 }, asymmetric: { up: 0.35, down: 0.05 } };
export const CRF_J_TRUE = 0.5;
export const CRF_SIZES = [5, 20, 100];
export const CRF_DATASETS = 30;
export const CRF_TEST = 100;
export const CRF_SEED = 39000;
export const CRF_LIMIT = 5;
export const CRF_METHODS = ["crf", "symmetric", "twoRate"] as const;
export type CrfMethod = (typeof CRF_METHODS)[number];

const MASK = MRF_STATES - 1;
const popcount = (v: number) => {
  v = v - ((v >> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >> 2) & 0x33333333);
  return (((v + (v >> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
};
const NS = MRF_EDGES.length + 1; // S = −24, −22, …, 24

export interface Pair {
  x: number;
  y: number;
}

/** The three features of a clean image x given the noisy y. */
export function features(x: number, y: number): [number, number, number] {
  const B = 2 * popcount(x) - MRF_N;
  const A = MRF_N - 2 * popcount((x ^ y) & MASK);
  return [pairSums()[x], A, B];
}

export function makePair(source: CrfSource, rng: () => number): Pair {
  const x = samplePrior(rng(), CRF_J_TRUE);
  const { up, down } = CRF_NOISE[source];
  let y = x;
  for (let i = 0; i < MRF_N; i++) if (rng() < ((x >> i) & 1 ? up : down)) y ^= 1 << i;
  return { x, y };
}

/** Training set d of n pairs: seed CRF_SEED + 1000·(3·source index + size index) + d + 1. */
export function trainingSet(source: CrfSource, n: number, d: number): Pair[] {
  const rng = mulberry32(CRF_SEED + 1000 * (3 * CRF_SOURCES.indexOf(source) + CRF_SIZES.indexOf(n)) + d + 1);
  return Array.from({ length: n }, () => makePair(source, rng));
}

/** Test pair k: seed CRF_SEED + 50000 + 1000·source index + k + 1. */
export const testPair = (source: CrfSource, k: number): Pair => makePair(source, mulberry32(CRF_SEED + 50000 + 1000 * CRF_SOURCES.indexOf(source) + k + 1));

interface Counts {
  n1: number;
  n2: number;
  total: Int32Array;
  /** the lowest image (bit mask) in each bin, or −1 */
  first: Int32Array;
  on?: Int32Array[];
  /** features of each bin */
  S: Int8Array;
  A: Int8Array;
  B: Int8Array;
}

const cache = new Map<number, Counts>();
/** Image counts per (S, k₁, k₂) for noisy image y; with pixels = true, also per pixel with x_i = +1. */
function countsFor(y: number, pixels = false): Counts {
  const hit = cache.get(y);
  if (hit && (!pixels || hit.on)) return hit;
  const n1 = popcount(y);
  const n2 = MRF_N - n1;
  const size = NS * (n1 + 1) * (n2 + 1);
  const total = new Int32Array(size);
  const first = new Int32Array(size).fill(-1);
  const on = pixels ? Array.from({ length: MRF_N }, () => new Int32Array(size)) : undefined;
  const p = pairSums();
  const notY = ~y & MASK;
  for (let s = 0; s < MRF_STATES; s++) {
    const b = ((p[s] + MRF_EDGES.length) / 2) * (n1 + 1) * (n2 + 1) + popcount(s & y) * (n2 + 1) + popcount(s & notY);
    if (!total[b]) first[b] = s;
    total[b]++;
    if (on) for (let i = 0; i < MRF_N; i++) if ((s >> i) & 1) on[i][b]++;
  }
  const S = new Int8Array(size);
  const A = new Int8Array(size);
  const B = new Int8Array(size);
  for (let b = 0; b < size; b++) {
    const k2 = b % (n2 + 1);
    const k1 = Math.floor(b / (n2 + 1)) % (n1 + 1);
    S[b] = 2 * Math.floor(b / ((n1 + 1) * (n2 + 1))) - MRF_EDGES.length;
    const lightOnLight = 2 * k1 - n1;
    const lightOnDark = 2 * k2 - n2;
    A[b] = lightOnLight - lightOnDark;
    B[b] = lightOnLight + lightOnDark;
  }
  const out = { n1, n2, total, first, on, S, A, B };
  if (cache.size > 3000) cache.clear();
  cache.set(y, out);
  return out;
}

export type Weights = [number, number, number];

/** ln Z(y), expected features and their covariance (3 × 3, row-major) under P(· | y). */
export function conditionalMoments(y: number, w: Weights) {
  const c = countsFor(y);
  const top = Math.abs(w[0]) * MRF_EDGES.length + (Math.abs(w[1]) + Math.abs(w[2])) * MRF_N;
  let z = 0;
  const m1 = [0, 0, 0];
  const m2 = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let b = 0; b < c.total.length; b++) {
    if (!c.total[b]) continue;
    const f = [c.S[b], c.A[b], c.B[b]];
    const m = c.total[b] * Math.exp(w[0] * f[0] + w[1] * f[1] + w[2] * f[2] - top);
    z += m;
    for (let i = 0; i < 3; i++) {
      m1[i] += m * f[i];
      for (let j = 0; j < 3; j++) m2[3 * i + j] += m * f[i] * f[j];
    }
  }
  const mean = m1.map((v) => v / z);
  const cov = m2.map((v, k) => v / z - mean[Math.floor(k / 3)] * mean[k % 3]);
  return { logZ: Math.log(z) + top, mean, cov };
}

/** Average conditional log-likelihood per pair. */
export function conditionalLogLik(pairs: Pair[], w: Weights): number {
  let t = 0;
  for (const { x, y } of pairs) {
    const f = features(x, y);
    t += w[0] * f[0] + w[1] * f[1] + w[2] * f[2] - conditionalMoments(y, w).logZ;
  }
  return t / pairs.length;
}

function solve3(a: number[], g: number[]): number[] | null {
  // Gaussian elimination with partial pivoting on a 3 × 3 system
  const m = [0, 1, 2].map((i) => [a[3 * i], a[3 * i + 1], a[3 * i + 2], g[i]]);
  for (let c = 0; c < 3; c++) {
    let p = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (Math.abs(m[p][c]) < 1e-12) return null;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < 3; r++) {
      if (r === c) continue;
      const f = m[r][c] / m[c][c];
      for (let k = c; k < 4; k++) m[r][k] -= f * m[c][k];
    }
  }
  return m.map((row, i) => row[3] / m[i][i]);
}

export interface Fit {
  w: Weights;
  /** true if a weight reached ±CRF_LIMIT */
  capped: boolean;
}

const clamp = (v: number) => Math.max(-CRF_LIMIT, Math.min(CRF_LIMIT, v));

/** Maximum conditional likelihood by damped Newton steps from (0, 0, 0), kept inside ±CRF_LIMIT. */
export function fitConditional(pairs: Pair[]): Fit {
  let w: Weights = [0, 0, 0];
  let current = conditionalLogLik(pairs, w);
  for (let it = 0; it < 100; it++) {
    const g = [0, 0, 0];
    const H = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (const { x, y } of pairs) {
      const f = features(x, y);
      const m = conditionalMoments(y, w);
      for (let i = 0; i < 3; i++) g[i] += f[i] - m.mean[i];
      for (let k = 0; k < 9; k++) H[k] += m.cov[k];
    }
    const d = solve3(H, g) ?? g.map((v, i) => v / (H[4 * i] + 1e-9));
    let step = 1;
    let next = w;
    let value = current;
    for (let k = 0; k < 40; k++) {
      next = [clamp(w[0] + step * d[0]), clamp(w[1] + step * d[1]), clamp(w[2] + step * d[2])];
      value = conditionalLogLik(pairs, next);
      if (value >= current - 1e-12) break;
      step /= 2;
    }
    const moved = Math.abs(next[0] - w[0]) + Math.abs(next[1] - w[1]) + Math.abs(next[2] - w[2]);
    w = next;
    current = value;
    if (moved < 1e-9) break;
  }
  return { w, capped: w.some((v) => Math.abs(v) >= CRF_LIMIT) };
}

const priorJ = (pairs: Pair[]) => mlEstimate(pairs.reduce((a, { x }) => a + pairSums()[x], 0) / pairs.length);
const logit = (p: number) => (p <= 0 ? -Infinity : p >= 1 ? Infinity : Math.log(p / (1 - p)));

/** Joint fit with the one-rate (symmetric) noise model: J from the clean images, h from the overall flip rate, b = 0. */
export function fitSymmetric(pairs: Pair[]): Fit {
  const flips = pairs.reduce((a, { x, y }) => a + popcount((x ^ y) & MASK), 0) / (MRF_N * pairs.length);
  const h = clamp(-0.5 * logit(flips));
  const J = priorJ(pairs);
  return { w: [J, h, 0], capped: Math.abs(h) >= CRF_LIMIT || J >= 3 };
}

/** Joint fit with the two-rate noise model: J from the clean images, flip rates counted separately for light and dark pixels. */
export function fitTwoRate(pairs: Pair[]): Fit {
  let light = 0;
  let lightFlips = 0;
  let dark = 0;
  let darkFlips = 0;
  for (const { x, y } of pairs) {
    const flipped = (x ^ y) & MASK;
    light += popcount(x);
    lightFlips += popcount(flipped & x);
    dark += MRF_N - popcount(x);
    darkFlips += popcount(flipped & ~x & MASK);
  }
  const up = light ? lightFlips / light : 0.5;
  const down = dark ? darkFlips / dark : 0.5;
  const lPlus = Math.log((1 - up) / down);
  const lMinus = Math.log(up / (1 - down));
  const J = priorJ(pairs);
  const w: Weights = [J, clamp((lPlus - lMinus) / 4), clamp((lPlus + lMinus) / 4)];
  return { w, capped: !Number.isFinite(lPlus) || !Number.isFinite(lMinus) || w.some((v) => Math.abs(v) >= CRF_LIMIT) || J >= 3 };
}

export const FITTERS: Record<CrfMethod, (pairs: Pair[]) => Fit> = { crf: fitConditional, symmetric: fitSymmetric, twoRate: fitTwoRate };

/** The weights that the true data source implies (the target every consistent fit should approach). */
export function trueWeights(source: CrfSource): Weights {
  const { up, down } = CRF_NOISE[source];
  const lPlus = Math.log((1 - up) / down);
  const lMinus = Math.log(up / (1 - down));
  return [CRF_J_TRUE, (lPlus - lMinus) / 4, (lPlus + lMinus) / 4];
}

/** Exact P(x_i = +1 | y) for every pixel. */
export function crfMarginals(y: number, w: Weights): number[] {
  const c = countsFor(y, true);
  const top = Math.abs(w[0]) * MRF_EDGES.length + (Math.abs(w[1]) + Math.abs(w[2])) * MRF_N;
  const wt = new Float64Array(c.total.length);
  let z = 0;
  for (let b = 0; b < wt.length; b++) {
    wt[b] = Math.exp(w[0] * c.S[b] + w[1] * c.A[b] + w[2] * c.B[b] - top);
    z += c.total[b] * wt[b];
  }
  return c.on!.map((cnt) => {
    let t = 0;
    for (let b = 0; b < wt.length; b++) t += cnt[b] * wt[b];
    return t / z;
  });
}

/** Image from marginals: +1 above ½ (ties keep the observation). */
export const readImage = (m: number[], y: number) => m.reduce((mask, p, i) => (p > 0.5 || (p === 0.5 && (y >> i) & 1) ? mask | (1 << i) : mask), 0);
export const wrongPixels = (a: number, b: number) => popcount((a ^ b) & MASK);

/** Mean wrong pixels per test image. */
export function testError(source: CrfSource, w: Weights, tests = CRF_TEST): number {
  let t = 0;
  for (let k = 0; k < tests; k++) {
    const { x, y } = testPair(source, k);
    t += wrongPixels(readImage(crfMarginals(y, w), y), x);
  }
  return t / tests;
}

export interface CrfRow {
  source: CrfSource;
  n: number;
  /** mean learned weights [J, h, b] per method */
  weights: Record<CrfMethod, Weights>;
  /** mean wrong pixels per test image per method */
  errors: Record<CrfMethod, number>;
  /** training sets where the CRF's test error is lower than the symmetric joint fit's, and higher */
  crfWins: number;
  crfLosses: number;
}

/** Every method on CRF_DATASETS training sets of n pairs, scored on the same CRF_TEST test pairs. */
export function crfRow(source: CrfSource, n: number, datasets = CRF_DATASETS): CrfRow {
  const weights = { crf: [0, 0, 0], symmetric: [0, 0, 0], twoRate: [0, 0, 0] } as Record<CrfMethod, Weights>;
  const errors = { crf: 0, symmetric: 0, twoRate: 0 } as Record<CrfMethod, number>;
  let crfWins = 0;
  let crfLosses = 0;
  for (let d = 0; d < datasets; d++) {
    const pairs = trainingSet(source, n, d);
    const e = {} as Record<CrfMethod, number>;
    for (const m of CRF_METHODS) {
      const { w } = FITTERS[m](pairs);
      for (let i = 0; i < 3; i++) weights[m][i] += w[i] / datasets;
      e[m] = testError(source, w);
      errors[m] += e[m] / datasets;
    }
    if (e.crf < e.symmetric) crfWins++;
    if (e.crf > e.symmetric) crfLosses++;
  }
  return { source, n, weights, errors, crfWins, crfLosses };
}

/** Test error of the noisy image itself, and of the true weights. */
export function referenceErrors(source: CrfSource, tests = CRF_TEST): { noisy: number; truth: number } {
  let noisy = 0;
  for (let k = 0; k < tests; k++) {
    const { x, y } = testPair(source, k);
    noisy += wrongPixels(x, y) / tests;
  }
  return { noisy, truth: testError(source, trueWeights(source), tests) };
}

/** The most likely clean image for noisy image y under weights w (exact; among ties, the lowest bit mask). */
export function crfMap(y: number, w: Weights): number {
  const c = countsFor(y);
  let best = -Infinity;
  let image = -1;
  for (let b = 0; b < c.total.length; b++) {
    if (!c.total[b]) continue;
    const v = w[0] * c.S[b] + w[1] * c.A[b] + w[2] * c.B[b];
    if (v > best + 1e-12 || (Math.abs(v - best) <= 1e-12 && c.first[b] < image)) {
      if (v > best + 1e-12) best = v;
      image = c.first[b];
    }
  }
  return image;
}
