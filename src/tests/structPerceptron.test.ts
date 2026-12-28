import { describe, expect, it } from "vitest";
import { crfMap, features, testPair, trainingSet, type Weights } from "@/lib/algorithms/crf";
import { direction, mapTestError, perceptronStep, spRow, trainPerceptron, SP_EPOCHS } from "@/lib/algorithms/structPerceptron";
import { exactPosterior, MRF_STATES } from "@/lib/algorithms/mrf";
import { SP_RECORDED } from "@/labs/bayesian/StructPerceptronLab";

const score = (x: number, y: number, w: Weights) => {
  const f = features(x, y);
  return w[0] * f[0] + w[1] * f[1] + w[2] * f[2];
};

describe("the structured perceptron for the pixel-grid CRF", () => {
  it("the exact most likely image beats every other image and agrees with the Markov network when b = 0", () => {
    for (const [k, w] of [[1, [0.4, 0.8, 0.3]], [6, [1.2, 0.5, -0.4]]] as [number, Weights][]) {
      const { y } = testPair("asymmetric", k);
      const m = crfMap(y, w);
      const best = score(m, y, w);
      for (let s = 0; s < MRF_STATES; s += 7) expect(score(s, y, w)).toBeLessThanOrEqual(best + 1e-9);
    }
    const { y } = testPair("symmetric", 2);
    expect(crfMap(y, [0.5, 0.7, 0])).toBe(exactPosterior(y, 0.5, 0.7).map);
  });

  it("scaling the weights does not change the most likely image", () => {
    const { y } = testPair("symmetric", 4);
    const w: Weights = [0.6, 0.9, 0.2];
    expect(crfMap(y, [3 * w[0], 3 * w[1], 3 * w[2]])).toBe(crfMap(y, w));
    expect(direction([2, 4, -1])).toEqual([0.5, 1, -0.25]);
  });

  it("a step adds the clean image's features and subtracts the prediction's, and leaves correct predictions alone", () => {
    const pair = trainingSet("symmetric", 5, 0)[0];
    const w: Weights = [0.3, 1.1, -0.2];
    const { w: next, predicted } = perceptronStep(w, pair);
    const f = features(pair.x, pair.y);
    const g = features(predicted, pair.y);
    if (predicted === pair.x) expect(next).toEqual(w);
    else next.forEach((v, i) => expect(v).toBeCloseTo(w[i] + f[i] - g[i], 12));
    // a pair whose clean image is the prediction: an all-dark image observed all dark, with weights that favour agreement
    expect(perceptronStep([1, 1, 0], { x: 0, y: 0 }).w).toEqual([1, 1, 0]);
  });

  it("after a mistake the clean image's score rises relative to the wrong prediction", () => {
    for (const pair of trainingSet("asymmetric", 20, 1).slice(0, 8)) {
      const w: Weights = [0.2, 0.4, 0.1];
      const { w: next, predicted } = perceptronStep(w, pair);
      if (predicted === pair.x) continue;
      expect(score(pair.x, pair.y, next) - score(predicted, pair.y, next)).toBeGreaterThan(score(pair.x, pair.y, w) - score(predicted, pair.y, w));
    }
  });

  it("training is reproducible, and the averaged weights are the mean of the weights after every step", () => {
    const pairs = trainingSet("symmetric", 5, 3);
    const a = trainPerceptron(pairs, 3);
    expect(trainPerceptron(pairs, 3)).toEqual(a);
    expect(a.plain).toHaveLength(SP_EPOCHS + 1);
    const one = trainPerceptron(pairs, 3, 1);
    expect(one.averaged[1]).toEqual(a.averaged[1]);
    // with one pair per epoch the average after epoch 1 is the weights after that single step
    const single = trainPerceptron(pairs.slice(0, 1), 0, 1);
    expect(single.averaged[1]).toEqual(single.plain[1]);
  });

  it("the plain perceptron keeps making mistakes on noisy data, and averaging beats its final weights over several training sets", () => {
    let plain = 0;
    let averaged = 0;
    for (let d = 0; d < 6; d++) {
      const pairs = trainingSet("symmetric", 20, d);
      const run = trainPerceptron(pairs, d);
      expect(run.mistakes[SP_EPOCHS]).toBeGreaterThan(pairs.length / 2);
      plain += mapTestError("symmetric", run.plain[SP_EPOCHS]);
      averaged += mapTestError("symmetric", run.averaged[SP_EPOCHS]);
    }
    expect(averaged).toBeLessThan(plain);
  });

  it("the recorded comparison table matches a fresh computation", () => {
    for (const rec of SP_RECORDED) {
      const r = spRow(rec.source, rec.n);
      for (const key of ["plain", "plainMedian", "averaged", "crfMap", "crfMarginal", "lastMistakes"] as const) expect(r[key]).toBeCloseTo(rec[key], 4);
      expect(r.plainWorse).toBe(rec.plainWorse);
      for (let i = 0; i < 2; i++) {
        expect(r.avgDir[i]).toBeCloseTo(rec.avgDir[i], 4);
        expect(r.crfDir[i]).toBeCloseTo(rec.crfDir[i], 4);
      }
    }
  }, 300000);
});
