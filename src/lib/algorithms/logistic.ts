/**
 * Logistic regression for a binary class with binary features, trained by batch gradient descent.
 *
 * P(spam | x) = σ(w₀ + Σ_i w_i x_i). Training minimises the mean log loss plus a small L2 penalty
 * (λ/2)·Σ_{i≥1} w_i², whose gradient is (1/n)·Σ (p − y)·x + λ·w. Unlike naive Bayes it fits the
 * weights jointly, so two identical features share their evidence instead of counting it twice.
 * Examples with the same feature pattern are grouped, so each step costs one pass over at most 2^k
 * patterns however large the training set is.
 */
import { NB_SCENARIOS, NB_SEEDS, NB_SIZES, NB_TEST, nbPosterior, sampleExamples, trainNb, truePosterior, type Example, type NbKey } from "./naiveBayes";
import { growTree, treeProb } from "./decisionTree";

export interface Pattern {
  f: boolean[];
  spam: number;
  ham: number;
}

export function aggregate(rows: Example[]): Pattern[] {
  const map = new Map<string, Pattern>();
  for (const r of rows) {
    const key = r.f.map((x) => (x ? 1 : 0)).join("");
    const p = map.get(key) ?? { f: r.f, spam: 0, ham: 0 };
    if (r.spam) p.spam++;
    else p.ham++;
    map.set(key, p);
  }
  return [...map.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, p]) => p);
}

export const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

/** P(spam | f) for weights [w₀ (bias), w₁, …]. */
export function logisticProb(w: number[], f: boolean[]): number {
  let z = w[0];
  f.forEach((x, i) => (z += x ? w[i + 1] : 0));
  return sigmoid(z);
}

export interface LogisticOptions {
  eta: number;
  epochs: number;
  lambda: number;
}
export const LOGISTIC_DEFAULTS: LogisticOptions = { eta: 1, epochs: 2000, lambda: 0.001 };

export function objective(pats: Pattern[], w: number[], lambda: number): number {
  let n = 0,
    loss = 0;
  for (const p of pats) {
    const q = logisticProb(w, p.f);
    loss -= p.spam * Math.log(q) + p.ham * Math.log(1 - q);
    n += p.spam + p.ham;
  }
  return loss / n + (lambda / 2) * w.slice(1).reduce((s, x) => s + x * x, 0);
}

export function gradient(pats: Pattern[], w: number[], lambda: number): number[] {
  const g = w.map(() => 0);
  let n = 0;
  for (const p of pats) {
    const c = p.spam + p.ham;
    const err = logisticProb(w, p.f) * c - p.spam;
    g[0] += err;
    p.f.forEach((x, i) => (g[i + 1] += x ? err : 0));
    n += c;
  }
  return g.map((x, i) => x / n + (i > 0 ? lambda * w[i] : 0));
}

export interface LogisticRun {
  /** weights after each epoch, index 0 = all zero */
  history: number[][];
  /** objective after each epoch */
  loss: number[];
}

export function trainLogistic(rows: Example[], k: number, opt: LogisticOptions = LOGISTIC_DEFAULTS): LogisticRun {
  const pats = aggregate(rows);
  let w = new Array(k + 1).fill(0);
  const history = [w.slice()];
  const loss = [objective(pats, w, opt.lambda)];
  for (let e = 1; e <= opt.epochs; e++) {
    const g = gradient(pats, w, opt.lambda);
    w = w.map((x, i) => x - opt.eta * g[i]);
    history.push(w.slice());
    loss.push(objective(pats, w, opt.lambda));
  }
  return { history, loss };
}

export interface LogisticRow {
  scenario: NbKey;
  size: number;
  logistic: number;
  nb: number;
  tree: number;
  /** mean |P − true posterior| for logistic regression and naive Bayes */
  logisticGap: number;
  nbGap: number;
}

export function logisticTable(sizes = NB_SIZES, seeds = NB_SEEDS): LogisticRow[] {
  const out: LogisticRow[] = [];
  for (const scenario of ["independent", "copied"] as NbKey[]) {
    const s = NB_SCENARIOS[scenario];
    const k = s.features.length;
    for (const size of sizes) {
      let lr = 0,
        nb = 0,
        tr = 0,
        lg = 0,
        ng = 0;
      for (let seed = 1; seed <= seeds; seed++) {
        const train = sampleExamples(s, size, seed);
        const w = trainLogistic(train, k).history.at(-1)!;
        const m = trainNb(train, k);
        const tree = growTree(train, k, 4);
        for (const ex of sampleExamples(s, NB_TEST, 100000 + seed)) {
          const p = logisticProb(w, ex.f),
            q = nbPosterior(m, ex.f).posterior,
            t = truePosterior(s, ex.f);
          lr += (p > 0.5) === ex.spam ? 1 : 0;
          nb += (q > 0.5) === ex.spam ? 1 : 0;
          tr += (treeProb(tree, ex.f) > 0.5) === ex.spam ? 1 : 0;
          lg += Math.abs(p - t);
          ng += Math.abs(q - t);
        }
      }
      const tot = seeds * NB_TEST;
      out.push({ scenario, size, logistic: lr / tot, nb: nb / tot, tree: tr / tot, logisticGap: lg / tot, nbGap: ng / tot });
    }
  }
  return out;
}
