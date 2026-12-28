/**
 * Bagging (bootstrap aggregating) with axis-parallel decision trees on the AdaBoost data sets.
 * Each tree is grown on a bootstrap sample: n draws with replacement from the n training points. The ensemble
 * predicts by majority vote. Points a tree never saw (out of bag) give a free estimate of fresh accuracy.
 */
import { mulberry32 } from "@/lib/random/rng";
import { boostData, BOOST_TEST_DRAWS, type BoostKey, type Labelled } from "./adaboost";

type Pt = { x: number; y: number };

export type TreeNode = { leaf: true; label: 1 | -1; n: number } | { leaf: false; axis: 0 | 1; threshold: number; left: TreeNode; right: TreeNode; n: number };

export const BAG_TREES = 100;
export const BAG_SEEDS = 5;
export const BAG_DEPTHS = [1, 2, 4, Infinity] as const;
export const BAG_TABLE_SIZES = [1, 10, 100];

const gini = (pos: number, n: number) => (n === 0 ? 0 : 1 - (pos / n) ** 2 - ((n - pos) / n) ** 2);

/** Majority label of the given rows; a tie goes to class +1. */
function majority(d: Labelled, rows: number[]): 1 | -1 {
  let s = 0;
  for (const i of rows) s += d.y[i];
  return s >= 0 ? 1 : -1;
}

/**
 * Grow a tree on the given rows (repeats allowed): split where the weighted Gini impurity of the two sides is lowest,
 * thresholds halfway between neighbouring distinct values, ties to the first axis (x) and the smaller threshold.
 * Stop at the depth limit, when the node is pure, or when no split lowers the impurity.
 */
export function growCart(d: Labelled, rows: number[], depth: number): TreeNode {
  const n = rows.length;
  let pos = 0;
  for (const i of rows) if (d.y[i] === 1) pos++;
  const here = gini(pos, n);
  if (depth <= 0 || pos === 0 || pos === n) return { leaf: true, label: majority(d, rows), n };
  let best: { axis: 0 | 1; threshold: number; score: number } | null = null;
  for (const axis of [0, 1] as const) {
    const v = (i: number) => (axis === 0 ? d.points[i].x : d.points[i].y);
    const sorted = [...rows].sort((a, b) => v(a) - v(b));
    let lp = 0;
    for (let k = 0; k < n - 1; k++) {
      if (d.y[sorted[k]] === 1) lp++;
      const a = v(sorted[k]),
        b = v(sorted[k + 1]);
      if (a === b) continue;
      const ln = k + 1;
      const score = (ln * gini(lp, ln) + (n - ln) * gini(pos - lp, n - ln)) / n;
      if (!best || score < best.score - 1e-12) best = { axis, threshold: (a + b) / 2, score };
    }
  }
  if (!best || best.score >= here - 1e-12) return { leaf: true, label: majority(d, rows), n };
  const { axis, threshold } = best;
  const left = rows.filter((i) => (axis === 0 ? d.points[i].x : d.points[i].y) <= threshold);
  const right = rows.filter((i) => (axis === 0 ? d.points[i].x : d.points[i].y) > threshold);
  return { leaf: false, axis, threshold, left: growCart(d, left, depth - 1), right: growCart(d, right, depth - 1), n };
}

export function treePredict(t: TreeNode, p: Pt): 1 | -1 {
  while (!t.leaf) t = (t.axis === 0 ? p.x : p.y) <= t.threshold ? t.left : t.right;
  return t.label;
}

export function treeLeaves(t: TreeNode): number {
  return t.leaf ? 1 : treeLeaves(t.left) + treeLeaves(t.right);
}

export interface BagTree {
  tree: TreeNode;
  /** how many times each training point was drawn */
  counts: number[];
}

/** Bootstrap samples and their trees. Seed s draws from mulberry32(9000 + s). */
export function bagTrees(d: Labelled, depth: number, seed: number, trees = BAG_TREES): BagTree[] {
  const rng = mulberry32(9000 + seed);
  const n = d.points.length;
  const out: BagTree[] = [];
  for (let b = 0; b < trees; b++) {
    const counts = Array(n).fill(0);
    const rows: number[] = [];
    for (let k = 0; k < n; k++) {
      const i = Math.floor(rng() * n);
      counts[i]++;
      rows.push(i);
    }
    out.push({ tree: growCart(d, rows, depth), counts });
  }
  return out;
}

/** Majority vote of the first t trees; a tie goes to class +1. */
export function bagPredict(trees: BagTree[], t: number, p: Pt): 1 | -1 {
  let s = 0;
  for (let b = 0; b < t; b++) s += treePredict(trees[b].tree, p);
  return s >= 0 ? 1 : -1;
}

export const freshSets = (key: BoostKey) => Array.from({ length: BOOST_TEST_DRAWS }, (_, i) => boostData(key, i + 1));

export interface BagCurves {
  /** fresh accuracy of the vote of the first t trees, t = 1..trees */
  fresh: number[];
  /** out-of-bag accuracy after t trees: each training point voted on only by the trees that did not draw it */
  oob: number[];
  /** training points with at least one out-of-bag vote after t trees */
  oobCovered: number[];
}

export function bagCurves(key: BoostKey, trees: BagTree[]): BagCurves {
  const d = boostData(key);
  const fresh = freshSets(key);
  const fv = fresh.map((f) => f.points.map(() => 0));
  const ov = d.points.map(() => 0);
  const on = d.points.map(() => 0);
  const out: BagCurves = { fresh: [], oob: [], oobCovered: [] };
  for (const bt of trees) {
    let ok = 0,
      tot = 0;
    fresh.forEach((f, j) =>
      f.points.forEach((p, i) => {
        fv[j][i] += treePredict(bt.tree, p);
        if ((fv[j][i] >= 0 ? 1 : -1) === f.y[i]) ok++;
        tot++;
      }),
    );
    out.fresh.push(ok / tot);
    let oc = 0,
      cov = 0;
    d.points.forEach((p, i) => {
      if (bt.counts[i] === 0) {
        ov[i] += treePredict(bt.tree, p);
        on[i]++;
      }
      if (on[i] > 0) {
        cov++;
        if ((ov[i] >= 0 ? 1 : -1) === d.y[i]) oc++;
      }
    });
    out.oob.push(cov ? oc / cov : NaN);
    out.oobCovered.push(cov);
  }
  return out;
}

/** Fresh accuracy of one tree grown on all the training points. */
export function singleTreeFresh(key: BoostKey, depth: number): { acc: number; leaves: number } {
  const d = boostData(key);
  const tree = growCart(
    d,
    d.points.map((_, i) => i),
    depth,
  );
  let ok = 0,
    tot = 0;
  for (const f of freshSets(key))
    f.points.forEach((p, i) => {
      if (treePredict(tree, p) === f.y[i]) ok++;
      tot++;
    });
  return { acc: ok / tot, leaves: treeLeaves(tree) };
}

export interface BagRow {
  key: BoostKey;
  depth: number;
  single: number;
  leaves: number;
  /** fresh accuracy after BAG_TABLE_SIZES trees, averaged over seeds 1..BAG_SEEDS */
  bagged: number[];
  /** out-of-bag accuracy after BAG_TREES trees, averaged over the seeds */
  oob: number;
}

export function bagRow(key: BoostKey, depth: number): BagRow {
  const { acc, leaves } = singleTreeFresh(key, depth);
  const bagged = BAG_TABLE_SIZES.map(() => 0);
  let oob = 0;
  for (let s = 1; s <= BAG_SEEDS; s++) {
    const c = bagCurves(key, bagTrees(boostData(key), depth, s));
    BAG_TABLE_SIZES.forEach((t, i) => (bagged[i] += c.fresh[t - 1] / BAG_SEEDS));
    oob += c.oob[BAG_TREES - 1] / BAG_SEEDS;
  }
  return { key, depth, single: acc, leaves, bagged, oob };
}
