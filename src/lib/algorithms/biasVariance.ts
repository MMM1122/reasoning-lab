/**
 * Bias–variance decomposition for regression. Many training sets are drawn from one noisy curve,
 * y = f(x) + ε with ε ~ N(0, σ²); the same learner is fitted to each. At an input x, over training sets,
 *   E[(y − ŷ(x))²] = σ² + (E[ŷ(x)] − f(x))² + Var[ŷ(x)]   (noise + bias² + variance),
 * because the fresh noise is independent of the training set.
 */
import { gaussian, mulberry32 } from "@/lib/random/rng";

export const BV_N = 30;
export const BV_SETS = 200;
export const BV_SIGMA = 0.3;
export const BV_GRID = 100;
export const BV_SHOWN = 20;

export const bvTrue = (x: number) => Math.sin(2 * Math.PI * x);
export const bvGrid = () => Array.from({ length: BV_GRID }, (_, i) => (i + 0.5) / BV_GRID);

export interface BvSet {
  x: number[];
  y: number[];
}

/** Training set s: n inputs uniform on [0, 1], sorted, with noisy targets; seed 5000 + s. */
export function bvSet(s: number, n = BV_N): BvSet {
  const rng = mulberry32(5000 + s);
  const x = Array.from({ length: n }, () => rng()).sort((a, b) => a - b);
  const y = x.map((v) => bvTrue(v) + gaussian(rng, 0, BV_SIGMA));
  return { x, y };
}

export type BvFamily = "tree" | "knn";
/** Complexity settings, simplest first: tree depth (0 = predict the mean) and k for k-nearest neighbours. */
export const BV_LEVELS: Record<BvFamily, number[]> = { tree: [0, 1, 2, 3, 4, 6, Infinity], knn: [30, 15, 8, 4, 2, 1] };

type RegNode = { leaf: true; value: number } | { leaf: false; threshold: number; left: RegNode; right: RegNode };

const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;

/** A regression tree on sorted inputs: split at the midpoint that most lowers the squared error, ties to the smaller threshold; leaves predict the mean. */
export function growRegTree(x: number[], y: number[], depth: number): RegNode {
  const n = x.length;
  const m = mean(y);
  if (depth <= 0 || n < 2) return { leaf: true, value: m };
  let sse0 = 0;
  for (const v of y) sse0 += (v - m) ** 2;
  let best: { k: number; sse: number } | null = null;
  let ls = 0,
    lq = 0;
  const ts = y.reduce((s, v) => s + v, 0),
    tq = y.reduce((s, v) => s + v * v, 0);
  for (let k = 0; k < n - 1; k++) {
    ls += y[k];
    lq += y[k] * y[k];
    if (x[k] === x[k + 1]) continue;
    const ln = k + 1,
      rn = n - ln;
    const sse = lq - (ls * ls) / ln + (tq - lq) - ((ts - ls) * (ts - ls)) / rn;
    if (!best || sse < best.sse - 1e-12) best = { k, sse };
  }
  if (!best || best.sse >= sse0 - 1e-12) return { leaf: true, value: m };
  const k = best.k + 1;
  return { leaf: false, threshold: (x[k - 1] + x[k]) / 2, left: growRegTree(x.slice(0, k), y.slice(0, k), depth - 1), right: growRegTree(x.slice(k), y.slice(k), depth - 1) };
}

export function regTreePredict(t: RegNode, x: number): number {
  while (!t.leaf) t = x <= t.threshold ? t.left : t.right;
  return t.value;
}

/** k-nearest-neighbour regression: the mean target of the k closest inputs (ties to the earlier input). */
export function knnRegress(d: BvSet, k: number, x: number): number {
  const idx = d.x.map((_, i) => i).sort((a, b) => Math.abs(d.x[a] - x) - Math.abs(d.x[b] - x) || a - b);
  let s = 0;
  for (let i = 0; i < k; i++) s += d.y[idx[i]];
  return s / k;
}

/** Fit one learner to one training set and return its predictions at the given inputs. */
export function bvFit(d: BvSet, family: BvFamily, level: number, at: number[]): number[] {
  if (family === "tree") {
    const t = growRegTree(d.x, d.y, level);
    return at.map((x) => regTreePredict(t, x));
  }
  return at.map((x) => knnRegress(d, level, x));
}

export interface BvResult {
  family: BvFamily;
  level: number;
  /** average prediction over training sets at each grid input */
  avg: number[];
  /** bias², variance and their sum with σ², averaged over the grid */
  bias2: number;
  variance: number;
  noise: number;
  total: number;
  /** mean squared error on the training sets' own points, averaged over sets */
  train: number;
  /** predictions of the first BV_SHOWN training sets on the grid */
  shown: number[][];
}

export function biasVariance(family: BvFamily, level: number, sets = BV_SETS): BvResult {
  const grid = bvGrid();
  const preds: number[][] = [];
  let train = 0;
  for (let s = 1; s <= sets; s++) {
    const d = bvSet(s);
    preds.push(bvFit(d, family, level, grid));
    const own = bvFit(d, family, level, d.x);
    train += own.reduce((a, p, i) => a + (p - d.y[i]) ** 2, 0) / d.x.length / sets;
  }
  const avg = grid.map((_, j) => preds.reduce((a, p) => a + p[j], 0) / sets);
  let bias2 = 0,
    variance = 0;
  grid.forEach((x, j) => {
    bias2 += (avg[j] - bvTrue(x)) ** 2 / grid.length;
    variance += preds.reduce((a, p) => a + (p[j] - avg[j]) ** 2, 0) / sets / grid.length;
  });
  const noise = BV_SIGMA * BV_SIGMA;
  return { family, level, avg, bias2, variance, noise, total: bias2 + variance + noise, train, shown: preds.slice(0, BV_SHOWN) };
}

/** Every complexity of both learners. */
export function bvTable(): BvResult[] {
  return (["tree", "knn"] as BvFamily[]).flatMap((f) => BV_LEVELS[f].map((l) => biasVariance(f, l)));
}

/** The complexity with the lowest expected test error for one learner. */
export function bvBest(rows: BvResult[], family: BvFamily): BvResult {
  return rows.filter((r) => r.family === family).reduce((b, r) => (r.total < b.total ? r : b));
}
