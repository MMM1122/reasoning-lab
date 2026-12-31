/**
 * The structured perceptron for the conditional random field of crf.ts. Instead of maximising the conditional
 * likelihood, which needs every image's probability (and so Z(y)), it only needs the single most likely image under
 * the current weights: for each training pair, find x̂ = argmax_x w·f(x, y); if it is not the clean image x, move the
 * weights by f(x, y) − f(x̂, y), towards the features of the right answer and away from those of the wrong one.
 * The averaged perceptron returns the mean of the weights after every step, which damps the last few updates.
 * Predictions use the most likely image, which does not change when all weights are scaled, so only the weights'
 * direction matters; the conditional-likelihood fit is compared by the same decoding and by its marginals.
 */
import { mulberry32 } from "../random/rng";
import { crfMap, crfMarginals, features, fitConditional, readImage, referenceErrors, testPair, trainingSet, wrongPixels, CRF_SIZES, CRF_SOURCES, CRF_TEST, type CrfSource, type Pair, type Weights } from "./crf";

export const SP_EPOCHS = 10;
export const SP_DATASETS = 30;
export const SP_SEED = 40000;

export interface PerceptronRun {
  /** weights after each epoch (index 0 = the start) */
  plain: Weights[];
  averaged: Weights[];
  /** training pairs predicted wrongly during each epoch (index 0 unused) */
  mistakes: number[];
}

/** One step of the structured perceptron: the new weights after seeing pair (x, y). */
export function perceptronStep(w: Weights, { x, y }: Pair): { w: Weights; predicted: number } {
  const predicted = crfMap(y, w);
  if (predicted === x) return { w, predicted };
  const f = features(x, y);
  const g = features(predicted, y);
  return { w: [w[0] + f[0] - g[0], w[1] + f[1] - g[1], w[2] + f[2] - g[2]], predicted };
}

/** SP_EPOCHS passes over the pairs, each in a seeded random order (seed SP_SEED + epoch + 1000·seedOffset). */
export function trainPerceptron(pairs: Pair[], seedOffset = 0, epochs = SP_EPOCHS): PerceptronRun {
  let w: Weights = [0, 0, 0];
  const sum: Weights = [0, 0, 0];
  let steps = 0;
  const plain: Weights[] = [[0, 0, 0]];
  const averaged: Weights[] = [[0, 0, 0]];
  const mistakes = [0];
  for (let e = 1; e <= epochs; e++) {
    const rng = mulberry32(SP_SEED + e + 1000 * seedOffset);
    const order = pairs.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    let wrong = 0;
    for (const i of order) {
      const r = perceptronStep(w, pairs[i]);
      if (r.predicted !== pairs[i].x) wrong++;
      w = r.w;
      for (let k = 0; k < 3; k++) sum[k] += w[k];
      steps++;
    }
    plain.push([...w] as Weights);
    averaged.push(sum.map((v) => v / steps) as Weights);
    mistakes.push(wrong);
  }
  return { plain, averaged, mistakes };
}

/** Mean wrong pixels per test image when predicting the most likely image. */
export function mapTestError(source: CrfSource, w: Weights, tests = CRF_TEST): number {
  let t = 0;
  for (let k = 0; k < tests; k++) {
    const { x, y } = testPair(source, k);
    t += wrongPixels(crfMap(y, w), x);
  }
  return t / tests;
}

/** Mean wrong pixels per test image when reading the exact marginals at ½. */
export function marginalTestError(source: CrfSource, w: Weights, tests = CRF_TEST): number {
  let t = 0;
  for (let k = 0; k < tests; k++) {
    const { x, y } = testPair(source, k);
    t += wrongPixels(readImage(crfMarginals(y, w), y), x);
  }
  return t / tests;
}

/** Weights scaled so that h = 1 (the direction is all that matters for the most likely image). */
export const direction = (w: Weights): Weights => (w[1] !== 0 ? [w[0] / w[1], 1, w[2] / w[1]] : w);

export interface SpRow {
  source: CrfSource;
  n: number;
  /** mean wrong pixels per test image */
  plain: number;
  /** median over training sets of the plain perceptron's test error */
  plainMedian: number;
  /** training sets whose plain perceptron does worse than leaving the noisy image */
  plainWorse: number;
  averaged: number;
  crfMap: number;
  crfMarginal: number;
  /** mean training mistakes in the last epoch, per pair */
  lastMistakes: number;
  /** mean direction (J/h, b/h) of the averaged perceptron and of the CRF */
  avgDir: [number, number];
  crfDir: [number, number];
}

/** All four predictors on the training sets of crf.ts (first SP_DATASETS), scored on its test pairs. */
export function spRow(source: CrfSource, n: number, datasets = SP_DATASETS): SpRow {
  const out: SpRow = { source, n, plain: 0, plainMedian: 0, plainWorse: 0, averaged: 0, crfMap: 0, crfMarginal: 0, lastMistakes: 0, avgDir: [0, 0], crfDir: [0, 0] };
  const noisy = referenceErrors(source).noisy;
  const plains: number[] = [];
  for (let d = 0; d < datasets; d++) {
    const pairs = trainingSet(source, n, d);
    const run = trainPerceptron(pairs, d);
    const p = run.plain[run.plain.length - 1];
    const a = run.averaged[run.averaged.length - 1];
    const c = fitConditional(pairs).w;
    const pe = mapTestError(source, p);
    plains.push(pe);
    out.plain += pe / datasets;
    if (pe > noisy + 1e-9) out.plainWorse++;
    out.averaged += mapTestError(source, a) / datasets;
    out.crfMap += mapTestError(source, c) / datasets;
    out.crfMarginal += marginalTestError(source, c) / datasets;
    out.lastMistakes += run.mistakes[run.mistakes.length - 1] / n / datasets;
    const da = direction(a);
    const dc = direction(c);
    out.avgDir = [out.avgDir[0] + da[0] / datasets, out.avgDir[1] + da[2] / datasets];
    out.crfDir = [out.crfDir[0] + dc[0] / datasets, out.crfDir[1] + dc[2] / datasets];
  }
  plains.sort((u, v) => u - v);
  const mid = datasets >> 1;
  out.plainMedian = datasets % 2 ? plains[mid] : (plains[mid - 1] + plains[mid]) / 2;
  return out;
}

export { CRF_SIZES as SP_SIZES, CRF_SOURCES as SP_SOURCES };
