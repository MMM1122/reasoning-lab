/**
 * Ratio matching (Hyvärinen 2007), a score-matching method for binary data, for the coupling J of the 4 × 4
 * pixel-grid Markov network. For every training image x and every pixel d it compares the image with the same image
 * with pixel d flipped, x^¬d, through the ratio u = P(x)/P(x^¬d), and minimises
 *   (1/n) Σ_images Σ_d g(u)²,  g(u) = 1/(1 + u),
 * which needs no Z because Z cancels in the ratio. In this model flipping pixel d changes the agreement sum by
 * −2·x_d·Σ_{j∈N(d)} x_j, so u = e^(2J·v) with v = x_d·Σ neighbours, and g(u) = σ(−2J·v): the model's probability
 * that pixel d takes the other value given its neighbours. Ratio matching therefore minimises the squared
 * probability of the wrong value, where pseudo-likelihood minimises its log loss −ln σ(2J·v); both see the data only
 * through the local sums v.
 */
import { cdData, CD_DATASETS, type CdSource } from "./contrastive";
import { localSums, mlEstimate, meanAgreement, plEstimate, ML_J_MAX, ML_J_MIN } from "./learnMrf";

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

/** Ratio-matching objective per image at J for the local sums of n images. */
export const rmObjective = (J: number, locals: number[], n: number) => locals.reduce((a, v) => a + sigmoid(-2 * J * v) ** 2, 0) / n;

/** Its derivative in J: (1/n) Σ −4v·σ(−2Jv)²·σ(2Jv). */
export const rmGradient = (J: number, locals: number[], n: number) => locals.reduce((a, v) => a - 4 * v * sigmoid(-2 * J * v) ** 2 * sigmoid(2 * J * v), 0) / n;

export const RM_GRID_STEP = 0.01;

/** The J in [ML_J_MIN, ML_J_MAX] minimising the objective: a scan on a 0.01 grid, then golden-section search around the best grid point. */
export function rmEstimate(locals: number[], n: number): number {
  let best = ML_J_MIN;
  let bestF = Infinity;
  const steps = Math.round((ML_J_MAX - ML_J_MIN) / RM_GRID_STEP);
  for (let k = 0; k <= steps; k++) {
    const J = ML_J_MIN + k * RM_GRID_STEP;
    const f = rmObjective(J, locals, n);
    if (f < bestF - 1e-15) {
      bestF = f;
      best = J;
    }
  }
  // still falling at an end of the range: the minimum is at ±∞, reported as the cap (as for the other estimators)
  if (best >= ML_J_MAX - 1e-9 || best <= ML_J_MIN + 1e-9) return best >= ML_J_MAX - 1e-9 ? ML_J_MAX : ML_J_MIN;
  let lo = Math.max(ML_J_MIN, best - RM_GRID_STEP);
  let hi = Math.min(ML_J_MAX, best + RM_GRID_STEP);
  const r = (Math.sqrt(5) - 1) / 2;
  for (let it = 0; it < 60; it++) {
    const a = hi - r * (hi - lo);
    const b = lo + r * (hi - lo);
    if (rmObjective(a, locals, n) <= rmObjective(b, locals, n)) hi = b;
    else lo = a;
  }
  return (lo + hi) / 2;
}

export interface RmRow {
  source: CdSource;
  n: number;
  /** mean (sd) over training sets */
  ml: [number, number];
  pl: [number, number];
  rm: [number, number];
  /** training sets whose pseudo-likelihood or ratio-matching estimate is at the cap */
  plCapped: number;
  rmCapped: number;
  /** root mean square distance from the same set's ML estimate */
  plFromMl: number;
  rmFromMl: number;
}

export interface RmFit {
  sBar: number;
  ml: number;
  pl: number;
  rm: number;
}

export function rmFit(images: number[]): RmFit {
  const locals = localSums(images);
  return { sBar: meanAgreement(images), ml: mlEstimate(meanAgreement(images)), pl: plEstimate(locals), rm: rmEstimate(locals, images.length) };
}

/** All three estimators on the contrastive-divergence lab's training sets. */
export function rmRow(source: CdSource, n: number, datasets = CD_DATASETS): RmRow {
  const fits = Array.from({ length: datasets }, (_, d) => rmFit(cdData(source, n, d)));
  const ms = (v: number[]): [number, number] => {
    const mean = v.reduce((a, x) => a + x, 0) / v.length;
    return [mean, Math.sqrt(v.reduce((a, x) => a + (x - mean) ** 2, 0) / (v.length - 1))];
  };
  const from = (k: "pl" | "rm") => Math.sqrt(fits.reduce((a, f) => a + (f[k] - f.ml) ** 2, 0) / datasets);
  return {
    source,
    n,
    ml: ms(fits.map((f) => f.ml)),
    pl: ms(fits.map((f) => f.pl)),
    rm: ms(fits.map((f) => f.rm)),
    plCapped: fits.filter((f) => f.pl >= ML_J_MAX).length,
    rmCapped: fits.filter((f) => f.rm >= ML_J_MAX).length,
    plFromMl: from("pl"),
    rmFromMl: from("rm"),
  };
}

/** How many pixels, over all training images, have each local sum v = x_d·Σ neighbours, for v = −4..4 (index v + 4). */
export function localHistogram(images: number[]): number[] {
  const out = Array(9).fill(0);
  for (const v of localSums(images)) out[v + 4]++;
  return out;
}
