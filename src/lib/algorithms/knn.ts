/**
 * k-nearest neighbours on the labelled blob points of the k-means lab.
 *
 * A query takes the k training points closest to it (Euclidean distance, ties to the earlier point) and predicts the
 * class with the most votes among them; a tie between classes goes to the tied class of the nearest neighbour.
 * There is no training step: the classifier is the stored data.
 */
import { gaussian, mulberry32 } from "@/lib/random/rng";
import { d2, kmLabels, kmPoints, type Pt } from "./kmeans";

export type KnnKey = "three" | "uneven" | "overlap";
export const KNN_KEYS: KnnKey[] = ["three", "uneven", "overlap"];
/** fresh test points: this many further draws from the same blobs */
export const KNN_TEST_DRAWS = 4;

/** Two overlapping round blobs of 50 points each, centres 2 apart with standard deviation 1. */
function overlapPoints(draw: number): Pt[] {
  const rng = mulberry32(41 + 1000 * draw);
  const r2 = (v: number) => Math.round(v * 100) / 100;
  return [4, 6].flatMap((cx) => Array.from({ length: 50 }, () => ({ x: r2(gaussian(rng, cx, 1)), y: r2(gaussian(rng, 5, 1)) })));
}

/** The labelled points of a data set; draw 0 is the training data. */
export function knnData(key: KnnKey, draw = 0): { points: Pt[]; labels: number[] } {
  if (key === "overlap") return { points: overlapPoints(draw), labels: [...new Array(50).fill(0), ...new Array(50).fill(1)] as number[] };
  return { points: kmPoints(key, draw), labels: kmLabels(key) };
}

export interface KnnVote {
  /** indices of the k nearest training points, nearest first */
  neighbours: number[];
  votes: number[];
  predicted: number;
}

export function knn(train: Pt[], labels: number[], q: Pt, k: number, exclude = -1): KnnVote {
  const classes = Math.max(...labels) + 1;
  const order = train
    .map((p, i) => ({ i, d: d2(p, q) }))
    .filter((x) => x.i !== exclude)
    .sort((a, b) => a.d - b.d || a.i - b.i)
    .slice(0, k)
    .map((x) => x.i);
  const votes = new Array(classes).fill(0) as number[];
  for (const i of order) votes[labels[i]]++;
  const top = Math.max(...votes);
  const predicted = labels[order.find((i) => votes[labels[i]] === top)!];
  return { neighbours: order, votes, predicted };
}

export const KNN_KS = [1, 3, 5, 7, 9, 15, 25];

export interface KnnRow {
  key: KnnKey;
  k: number;
  /** each training point classified with itself among the data */
  train: number;
  /** each training point classified by the others */
  loo: number;
  /** fresh points drawn from the same blobs */
  test: number;
}

export function knnAccuracy(key: KnnKey, k: number): Omit<KnnRow, "key" | "k"> {
  const { points: pts, labels: lab } = knnData(key);
  let right = 0,
    total = 0;
  for (let d = 1; d <= KNN_TEST_DRAWS; d++) {
    const fresh = knnData(key, d);
    fresh.points.forEach((q, i) => {
      if (knn(pts, lab, q, k).predicted === fresh.labels[i]) right++;
      total++;
    });
  }
  const acc = (f: (i: number) => number) => lab.filter((l, i) => f(i) === l).length / lab.length;
  return { train: acc((i) => knn(pts, lab, pts[i], k).predicted), loo: acc((i) => knn(pts, lab, pts[i], k, i).predicted), test: right / total };
}

export function knnTable(): KnnRow[] {
  return KNN_KEYS.flatMap((key) => KNN_KS.map((k) => ({ key, k, ...knnAccuracy(key, k) })));
}

/** The predicted class at the centre of each cell of an n × n grid over [0, 10]², row by row from the top. */
export function knnRegions(key: KnnKey, k: number, n = 40): number[] {
  const { points: pts, labels: lab } = knnData(key);
  const out: number[] = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) out.push(knn(pts, lab, { x: ((c + 0.5) * 10) / n, y: 10 - ((r + 0.5) * 10) / n }, k).predicted);
  return out;
}
