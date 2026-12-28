/**
 * k-means clustering (Lloyd's algorithm) on small synthetic two-dimensional data sets.
 *
 * Start from k distinct data points chosen at random, then alternate an assignment step (each
 * point joins its nearest centroid, ties to the lower-numbered one) and an update step (each
 * centroid moves to the mean of its points; a centroid with no points stays where it is), until
 * an assignment step changes nothing. Neither step can increase the within-cluster sum of squared
 * distances, so it stops, but only at a local optimum that depends on the start.
 */
import { gaussian, mulberry32, shuffle } from "@/lib/random/rng";

export interface Pt {
  x: number;
  y: number;
}

export type KmKey = "three" | "four" | "uneven";
export const KM_KEYS: KmKey[] = ["three", "four", "uneven"];

const BLOBS: Record<KmKey, { x: number; y: number; sd: number; n: number }[]> = {
  three: [
    { x: 2, y: 2, sd: 0.6, n: 25 },
    { x: 7, y: 3, sd: 0.6, n: 25 },
    { x: 4.5, y: 7.5, sd: 0.6, n: 25 },
  ],
  four: [
    { x: 2, y: 2, sd: 0.5, n: 20 },
    { x: 4, y: 2, sd: 0.5, n: 20 },
    { x: 2, y: 8, sd: 0.5, n: 20 },
    { x: 8, y: 8, sd: 0.5, n: 20 },
  ],
  uneven: [
    { x: 3, y: 5, sd: 1.5, n: 50 },
    { x: 8, y: 2, sd: 0.4, n: 10 },
    { x: 8.5, y: 8, sd: 0.4, n: 10 },
  ],
};

/** The points of a data set, from a fixed seed, rounded to two decimals; another `draw` gives fresh points from the same blobs. */
export function kmPoints(key: KmKey, draw = 0): Pt[] {
  const rng = mulberry32(KM_KEYS.indexOf(key) + 11 + 1000 * draw);
  const r2 = (v: number) => Math.round(v * 100) / 100;
  return BLOBS[key].flatMap((b) => Array.from({ length: b.n }, () => ({ x: r2(gaussian(rng, b.x, b.sd)), y: r2(gaussian(rng, b.y, b.sd)) })));
}

/** The blob each point of a data set was generated from, in the order of kmPoints. */
export function kmLabels(key: KmKey): number[] {
  return BLOBS[key].flatMap((b, j) => new Array(b.n).fill(j) as number[]);
}

/** The number of blobs a data set was generated from. */
export const kmTrueK = (key: KmKey) => BLOBS[key].length;

function permutations(n: number): number[][] {
  if (n === 0) return [[]];
  return permutations(n - 1).flatMap((p) => Array.from({ length: n }, (_, i) => [...p.slice(0, i), n - 1, ...p.slice(i)]));
}

/** Share of points whose cluster matches their generating blob, under the best renumbering of the clusters. */
export function agreement(assign: number[], labels: number[], k: number): number {
  const m = Math.max(k, Math.max(...labels) + 1);
  let best = 0;
  for (const p of permutations(m)) best = Math.max(best, assign.filter((a, i) => p[a] === labels[i]).length);
  return best / assign.length;
}

export const d2 = (a: Pt, b: Pt) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

export function sse(points: Pt[], centroids: Pt[], assign: number[]): number {
  return points.reduce((s, p, i) => s + d2(p, centroids[assign[i]]), 0);
}

export function nearest(p: Pt, centroids: Pt[]): number {
  let best = 0;
  for (let j = 1; j < centroids.length; j++) if (d2(p, centroids[j]) < d2(p, centroids[best])) best = j;
  return best;
}

export function means(points: Pt[], assign: number[], old: Pt[]): Pt[] {
  return old.map((c, j) => {
    const mine = points.filter((_, i) => assign[i] === j);
    return mine.length ? { x: mine.reduce((s, p) => s + p.x, 0) / mine.length, y: mine.reduce((s, p) => s + p.y, 0) / mine.length } : c;
  });
}

export interface KmFrame {
  kind: "init" | "assign" | "update";
  centroids: Pt[];
  /** null before the first assignment */
  assign: number[] | null;
  /** within-cluster sum of squares for this assignment and these centroids */
  sse: number | null;
  /** points that changed cluster in an assignment step */
  changed: number;
}

/** The k start indices for a numbered random start. */
export function startIndices(n: number, k: number, start: number): number[] {
  return shuffle(
    mulberry32(start * 7919 + k),
    Array.from({ length: n }, (_, i) => i),
  ).slice(0, k);
}

export function kmeans(points: Pt[], k: number, start: number, maxIter = 100): KmFrame[] {
  let centroids = startIndices(points.length, k, start).map((i) => ({ ...points[i] }));
  const frames: KmFrame[] = [{ kind: "init", centroids, assign: null, sse: null, changed: 0 }];
  let assign: number[] | null = null;
  for (let it = 0; it < maxIter; it++) {
    const next = points.map((p) => nearest(p, centroids));
    const changed = assign ? next.filter((a, i) => a !== assign![i]).length : points.length;
    assign = next;
    frames.push({ kind: "assign", centroids, assign, sse: sse(points, centroids, assign), changed });
    if (changed === 0) break;
    centroids = means(points, assign, centroids);
    frames.push({ kind: "update", centroids, assign, sse: sse(points, centroids, assign), changed: 0 });
  }
  return frames;
}

export const KM_STARTS = 100;
export const KM_KS = [2, 3, 4, 5];

export interface KmRow {
  key: KmKey;
  k: number;
  best: number;
  worst: number;
  /** starts whose final sum of squares equals the best (to 1e-9) */
  reach: number;
  /** starts whose final sum of squares is within 1% of the best */
  near: number;
  /** distinct final sums of squares (to 1e-6) */
  distinct: number;
  /** mean number of assignment steps */
  steps: number;
}

export function kmTable(starts = KM_STARTS): KmRow[] {
  const out: KmRow[] = [];
  for (const key of KM_KEYS) {
    const pts = kmPoints(key);
    for (const k of KM_KS) {
      const finals: number[] = [];
      let steps = 0;
      for (let s = 1; s <= starts; s++) {
        const f = kmeans(pts, k, s);
        finals.push(f.at(-1)!.sse!);
        steps += f.filter((x) => x.kind === "assign").length;
      }
      const best = Math.min(...finals);
      out.push({ key, k, best, worst: Math.max(...finals), reach: finals.filter((v) => v - best < 1e-9).length, near: finals.filter((v) => v <= best * 1.01).length, distinct: new Set(finals.map((v) => v.toFixed(6))).size, steps: steps / starts });
    }
  }
  return out;
}
