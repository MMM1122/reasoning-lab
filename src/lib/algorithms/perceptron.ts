/**
 * The perceptron on the synthetic spam data of the naive Bayes lab.
 *
 * Mistake-driven: go through the examples in a fixed order; when the sign of
 * w₀ + Σ wᵢxᵢ disagrees with the label (a score of exactly 0 counts as a
 * mistake), add the example to the weights for spam or subtract it for
 * non-spam. Features and updates are 0/1, so the weights stay integers.
 */
import { LOGISTIC_DEFAULTS, logisticProb, trainLogistic } from "./logistic";
import { NB_SCENARIOS, NB_SEEDS, NB_SIZES, NB_TEST, sampleExamples, truePosterior, type Example } from "./naiveBayes";

export type PerceptronKey = "clean" | "noFree" | "noisy";
export const PERCEPTRON_KEYS: PerceptronKey[] = ["clean", "noFree", "noisy"];
const BASE = NB_SCENARIOS.independent;

/** The words each data set keeps. */
export function perceptronFeatures(key: PerceptronKey): string[] {
  return key === "noFree" ? BASE.features.filter((f) => f !== "free") : BASE.features;
}

/**
 * clean: each message labelled with its more probable class under the true
 * model, which is a linear threshold on the words, so the labels can be
 * separated. noFree: the same labels with the word "free" hidden. noisy: the
 * labels as sampled.
 */
export function perceptronData(key: PerceptronKey, n: number, seed: number): Example[] {
  return sampleExamples(BASE, n, seed).map((ex) => {
    const spam = key === "noisy" ? ex.spam : truePosterior(BASE, ex.f) > 0.5;
    return { spam, f: key === "noFree" ? ex.f.filter((_, i) => i !== 1) : ex.f };
  });
}

export const score = (w: number[], f: boolean[]) => f.reduce((s, x, i) => s + (x ? w[i + 1] : 0), w[0]);

export interface PerceptronUpdate {
  epoch: number;
  index: number;
  f: boolean[];
  spam: boolean;
  score: number;
  before: number[];
  after: number[];
}

export interface PerceptronRun {
  updates: PerceptronUpdate[];
  /** mistakes in each epoch */
  mistakes: number[];
  /** weights at the end of each epoch (index 0 = start) */
  epochWeights: number[][];
  /** first epoch with no mistakes, or null */
  settled: number | null;
  /** end-of-epoch weights first repeat: weights after epoch `start` recur after epoch start + length */
  cycle: { start: number; length: number } | null;
  /** mean of the weights after every example of every epoch */
  averaged: number[];
}

export const PERCEPTRON_EPOCHS = 50;

export function trainPerceptron(rows: Example[], k: number, epochs = PERCEPTRON_EPOCHS): PerceptronRun {
  let w = new Array(k + 1).fill(0) as number[];
  const updates: PerceptronUpdate[] = [];
  const mistakes: number[] = [];
  const epochWeights = [w.slice()];
  const seen = new Map<string, number>([[w.join(","), 0]]);
  const sum = new Array(k + 1).fill(0) as number[];
  let settled: number | null = null;
  let cycle: PerceptronRun["cycle"] = null;
  for (let e = 1; e <= epochs; e++) {
    let m = 0;
    rows.forEach((ex, index) => {
      const s = score(w, ex.f);
      if (ex.spam ? s <= 0 : s >= 0) {
        const y = ex.spam ? 1 : -1;
        const after = w.map((x, i) => x + y * (i === 0 ? 1 : ex.f[i - 1] ? 1 : 0));
        updates.push({ epoch: e, index, f: ex.f, spam: ex.spam, score: s, before: w, after });
        w = after;
        m++;
      }
      for (let i = 0; i <= k; i++) sum[i] += w[i];
    });
    mistakes.push(m);
    epochWeights.push(w.slice());
    if (m === 0 && settled === null) settled = e;
    const key = w.join(",");
    if (settled === null && cycle === null && seen.has(key)) cycle = { start: seen.get(key)!, length: e - seen.get(key)! };
    if (!seen.has(key)) seen.set(key, e);
  }
  return { updates, mistakes, epochWeights, settled, cycle, averaged: sum.map((x) => x / (epochs * Math.max(rows.length, 1))) };
}

export interface PerceptronRow {
  key: PerceptronKey;
  size: number;
  /** seeds whose run reached an epoch with no mistakes */
  settled: number;
  perceptron: number;
  averaged: number;
  logistic: number;
}

/** Test accuracy on fresh examples labelled the same way, means over seeds. */
export function perceptronTable(sizes = NB_SIZES, seeds = NB_SEEDS): PerceptronRow[] {
  const out: PerceptronRow[] = [];
  for (const key of PERCEPTRON_KEYS) {
    const k = perceptronFeatures(key).length;
    for (const size of sizes) {
      let settled = 0,
        pc = 0,
        av = 0,
        lr = 0;
      for (let seed = 1; seed <= seeds; seed++) {
        const train = perceptronData(key, size, seed);
        const run = trainPerceptron(train, k);
        if (run.settled !== null) settled++;
        const wl = trainLogistic(train, k, LOGISTIC_DEFAULTS).history.at(-1)!;
        const wp = run.epochWeights.at(-1)!;
        for (const ex of perceptronData(key, NB_TEST, 100000 + seed)) {
          pc += score(wp, ex.f) > 0 === ex.spam ? 1 : 0;
          av += score(run.averaged, ex.f) > 0 === ex.spam ? 1 : 0;
          lr += logisticProb(wl, ex.f) > 0.5 === ex.spam ? 1 : 0;
        }
      }
      const tot = seeds * NB_TEST;
      out.push({ key, size, settled, perceptron: pc / tot, averaged: av / tot, logistic: lr / tot });
    }
  }
  return out;
}
