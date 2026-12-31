/**
 * A Markov network (undirected graphical model) for cleaning a noisy black-and-white image. The 4 × 4 grid has 16
 * pixels x_i ∈ {−1, +1} and an observed noisy copy y_i, each pixel flipped independently with probability ε. Two
 * kinds of factor:
 *   pairwise, for each of the 24 pairs of neighbouring pixels: φ(x_i, x_j) = e^(J·x_i·x_j), which favours agreement;
 *   unary, for each pixel: ψ(x_i) = e^(h·x_i·y_i) with h = ½ ln((1 − ε)/ε), which favours matching the observation.
 * P(x | y) = Π φ Π ψ / Z, where Z sums the product over all 2^16 = 65,536 images; that sum is small enough here to
 * compute exactly, so the marginals P(x_i = +1 | y) and the most likely image are exact. With J = 0 the pixels are
 * independent and the best guess is the observation; larger J smooths more.
 * True images are drawn exactly from the prior P(x) ∝ e^(J_true·Σ x_i x_j) (the pairwise factors alone), so at
 * J = J_true the model is the true posterior.
 */
import { mulberry32 } from "../random/rng";

export const MRF_W = 4;
export const MRF_H = 4;
export const MRF_N = MRF_W * MRF_H;
export const MRF_STATES = 1 << MRF_N;
export const MRF_EPS = 0.2;
export const MRF_H_FIELD = 0.5 * Math.log((1 - MRF_EPS) / MRF_EPS);
export const MRF_J_TRUE = 0.5;
export const MRF_JS = [0, 0.25, 0.5, 0.75, 1, 1.5, 2];
export const MRF_IMAGES = 200;
export const MRF_SEED = 37000;
export const MRF_SWEEPS = 200;
export const MRF_BURN = 20;

/** Pairs of neighbouring pixels (index = row·W + column), horizontal then vertical. */
export const MRF_EDGES: [number, number][] = [
  ...Array.from({ length: MRF_H }, (_, r) => Array.from({ length: MRF_W - 1 }, (_, c) => [r * MRF_W + c, r * MRF_W + c + 1] as [number, number])).flat(),
  ...Array.from({ length: MRF_H - 1 }, (_, r) => Array.from({ length: MRF_W }, (_, c) => [r * MRF_W + c, (r + 1) * MRF_W + c] as [number, number])).flat(),
];
export const MRF_NEIGHBOURS: number[][] = Array.from({ length: MRF_N }, (_, i) => MRF_EDGES.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : [])));

/** An image as a bit mask: bit i set means pixel i is +1. */
export const toSpins = (mask: number) => Array.from({ length: MRF_N }, (_, i) => ((mask >> i) & 1 ? 1 : -1));
export const toMask = (x: number[]) => x.reduce((m, v, i) => (v > 0 ? m | (1 << i) : m), 0);

const popcount = (v: number) => {
  v = v - ((v >> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >> 2) & 0x33333333);
  return (((v + (v >> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
};

let pairCache: Int8Array | null = null;
/** Σ over neighbouring pairs of x_i·x_j, for every image. */
export function pairSums(): Int8Array {
  if (pairCache) return pairCache;
  const out = new Int8Array(MRF_STATES);
  for (let s = 0; s < MRF_STATES; s++) {
    let k = 0;
    for (const [a, b] of MRF_EDGES) k += ((s >> a) & 1) === ((s >> b) & 1) ? 1 : -1;
    out[s] = k;
  }
  pairCache = out;
  return out;
}

/** Σ x_i·y_i: 16 minus twice the number of pixels where the image and the observation differ. */
export const agreement = (s: number, y: number) => MRF_N - 2 * popcount((s ^ y) & (MRF_STATES - 1));

/** log of the unnormalised posterior: J·Σ x_i x_j + h·Σ x_i y_i. */
export const logScore = (s: number, y: number, J: number, h = MRF_H_FIELD) => J * pairSums()[s] + h * agreement(s, y);

export interface Exact {
  /** P(x_i = +1 | y) */
  marginals: number[];
  logZ: number;
  /** the most likely image (lowest mask among ties) */
  map: number;
}

/** Exact marginals, log Z and the most likely image by summing over all 65,536 images. */
export function exactPosterior(y: number, J: number, h = MRF_H_FIELD): Exact {
  const pairs = pairSums();
  let best = -Infinity;
  let map = 0;
  // the largest possible score bounds every term, so the weights stay in range
  const top = J * MRF_EDGES.length + h * MRF_N;
  let z = 0;
  const on = new Float64Array(MRF_N);
  for (let s = 0; s < MRF_STATES; s++) {
    const l = J * pairs[s] + h * agreement(s, y);
    if (l > best) {
      best = l;
      map = s;
    }
    const w = Math.exp(l - top);
    z += w;
    for (let i = 0; i < MRF_N; i++) if ((s >> i) & 1) on[i] += w;
  }
  return { marginals: Array.from(on, (w) => w / z), logZ: Math.log(z) + top, map };
}

/** P(x_i = +1 | neighbours, y_i) = σ(2(J·Σ neighbours + h·y_i)). */
export const pixelConditional = (neighbourSum: number, yi: number, J: number, h = MRF_H_FIELD) => 1 / (1 + Math.exp(-2 * (J * neighbourSum + h * yi)));

let priorCache: { J: number; cum: Float64Array } | null = null;
/** An exact draw from the prior P(x) ∝ e^(J·Σ x_i x_j), by inverting its cumulative distribution over all images. */
export function samplePrior(u: number, J = MRF_J_TRUE): number {
  if (!priorCache || priorCache.J !== J) {
    const pairs = pairSums();
    const cum = new Float64Array(MRF_STATES);
    let acc = 0;
    for (let s = 0; s < MRF_STATES; s++) {
      acc += Math.exp(J * (pairs[s] - MRF_EDGES.length));
      cum[s] = acc;
    }
    priorCache = { J, cum };
  }
  const { cum } = priorCache;
  const target = u * cum[MRF_STATES - 1];
  let lo = 0;
  let hi = MRF_STATES - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] > target) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

export interface NoisyImage {
  truth: number;
  observed: number;
}

/** Image k (0-based): a true image from the prior and its noisy copy, from seed MRF_SEED + k + 1. */
export function noisyImage(k: number): NoisyImage {
  const rng = mulberry32(MRF_SEED + k + 1);
  const truth = samplePrior(rng());
  let observed = truth;
  for (let i = 0; i < MRF_N; i++) if (rng() < MRF_EPS) observed ^= 1 << i;
  return { truth, observed };
}

export interface IcmResult {
  image: number;
  sweeps: number;
}

/** Iterated conditional modes: from the observation, set each pixel in turn to its more likely value given the rest (ties keep it), until a sweep changes nothing. */
export function icm(y: number, J: number, h = MRF_H_FIELD): IcmResult {
  const x = toSpins(y);
  const ys = toSpins(y);
  let sweeps = 0;
  for (;;) {
    sweeps++;
    let changed = false;
    for (let i = 0; i < MRF_N; i++) {
      const f = J * MRF_NEIGHBOURS[i].reduce((a, j) => a + x[j], 0) + h * ys[i];
      const v = f > 0 ? 1 : f < 0 ? -1 : x[i];
      if (v !== x[i]) {
        x[i] = v;
        changed = true;
      }
    }
    if (!changed || sweeps >= 1000) break;
  }
  return { image: toMask(x), sweeps };
}

/** Gibbs sampling from the observation: MRF_SWEEPS sweeps in pixel order, averaging after MRF_BURN sweeps; returns estimated P(x_i = +1). */
export function gibbs(y: number, J: number, seed: number, sweeps = MRF_SWEEPS, burn = MRF_BURN, h = MRF_H_FIELD): number[] {
  const rng = mulberry32(seed);
  const x = toSpins(y);
  const ys = toSpins(y);
  const on = new Array<number>(MRF_N).fill(0);
  for (let t = 1; t <= sweeps; t++) {
    for (let i = 0; i < MRF_N; i++) {
      const p = pixelConditional(MRF_NEIGHBOURS[i].reduce((a, j) => a + x[j], 0), ys[i], J, h);
      x[i] = rng() < p ? 1 : -1;
    }
    if (t > burn) for (let i = 0; i < MRF_N; i++) if (x[i] > 0) on[i]++;
  }
  return on.map((k) => k / (sweeps - burn));
}

/** Image from marginals: +1 where P(x_i = +1) > ½ (ties to the observation). */
export const thresholdImage = (marginals: number[], y: number) => marginals.reduce((m, p, i) => (p > 0.5 || (p === 0.5 && (y >> i) & 1) ? m | (1 << i) : m), 0);

export const pixelErrors = (a: number, b: number) => popcount((a ^ b) & (MRF_STATES - 1));

export interface MrfRow {
  J: number;
  /** wrong pixels per image, averaged over MRF_IMAGES images */
  observed: number;
  icm: number;
  gibbs: number;
  /** thresholded exact marginals (maximum posterior marginal) */
  marginal: number;
  map: number;
  /** mean |Gibbs estimate − exact marginal| over pixels and images */
  gibbsGap: number;
}

/** Every method at coupling J over images 0..MRF_IMAGES − 1; Gibbs uses seed MRF_SEED + 50000 + 1000·index of J + k + 1. */
export function mrfRow(J: number, images = MRF_IMAGES): MrfRow {
  const ji = MRF_JS.indexOf(J);
  const out = { J, observed: 0, icm: 0, gibbs: 0, marginal: 0, map: 0, gibbsGap: 0 };
  for (let k = 0; k < images; k++) {
    const { truth, observed } = noisyImage(k);
    const ex = exactPosterior(observed, J);
    const g = gibbs(observed, J, MRF_SEED + 50000 + 1000 * ji + k + 1);
    out.observed += pixelErrors(observed, truth) / images;
    out.icm += pixelErrors(icm(observed, J).image, truth) / images;
    out.gibbs += pixelErrors(thresholdImage(g, observed), truth) / images;
    out.marginal += pixelErrors(thresholdImage(ex.marginals, observed), truth) / images;
    out.map += pixelErrors(ex.map, truth) / images;
    out.gibbsGap += g.reduce((a, p, i) => a + Math.abs(p - ex.marginals[i]), 0) / MRF_N / images;
  }
  return out;
}
