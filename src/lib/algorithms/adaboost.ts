/**
 * AdaBoost with decision stumps on small two-class data sets in the plane.
 *
 * Labels are ±1. Each round fits the stump (one coordinate, one threshold halfway between neighbouring values, and a
 * sign) with the lowest weighted error ε, gives it the vote α = ½ ln((1 − ε)/ε), and multiplies each point's weight
 * by e^(−α·y·h(x)), so the points it got wrong weigh more in the next round; the weights are then renormalised. The
 * ensemble predicts the sign of Σ α_t h_t(x). A stump with ε = 0 would get an infinite vote, so ε is floored at 1e-10.
 */
import { gaussian, mulberry32 } from "@/lib/random/rng";
import type { Pt } from "./kmeans";

export type BoostKey = "box" | "diagonal" | "overlap";
export const BOOST_KEYS: BoostKey[] = ["box", "diagonal", "overlap"];
export const BOOST_N = 100;
export const BOOST_TEST_DRAWS = 4;
export const BOOST_ROUNDS = 200;

export interface Labelled {
  points: Pt[];
  y: number[];
}

/** draw 0 is the training data; later draws are fresh points from the same distribution */
export function boostData(key: BoostKey, draw = 0): Labelled {
  const rng = mulberry32(BOOST_KEYS.indexOf(key) + 71 + 1000 * draw);
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const points: Pt[] = [];
  const y: number[] = [];
  for (let i = 0; i < BOOST_N; i++) {
    if (key === "overlap") {
      const c = i < BOOST_N / 2 ? -1 : 1;
      points.push({ x: r2(gaussian(rng, c < 0 ? 4 : 6, 1)), y: r2(gaussian(rng, 5, 1)) });
      y.push(c);
    } else {
      const p = { x: r2(rng() * 10), y: r2(rng() * 10) };
      points.push(p);
      y.push(key === "box" ? (p.x > 3 && p.x < 7 && p.y > 3 && p.y < 7 ? 1 : -1) : p.x + p.y > 10 ? 1 : -1);
    }
  }
  return { points, y };
}

export interface Stump {
  /** 0 = x, 1 = y */
  axis: 0 | 1;
  threshold: number;
  /** the label predicted above the threshold */
  above: 1 | -1;
}

export const stumpPredict = (s: Stump, p: Pt) => ((s.axis === 0 ? p.x : p.y) > s.threshold ? s.above : -s.above);

/** The stump with the lowest weighted error; ties go to x before y, lower thresholds, then +1 above. */
export function bestStump(d: Labelled, w: number[]): { stump: Stump; error: number } {
  let best: { stump: Stump; error: number } | null = null;
  for (const axis of [0, 1] as const) {
    const vals = [...new Set(d.points.map((p) => (axis === 0 ? p.x : p.y)))].sort((a, b) => a - b);
    const thresholds = [vals[0] - 0.5, ...vals.slice(1).map((v, i) => (v + vals[i]) / 2)];
    for (const threshold of thresholds)
      for (const above of [1, -1] as const) {
        const stump = { axis, threshold, above };
        let error = 0;
        d.points.forEach((p, i) => {
          if (stumpPredict(stump, p) !== d.y[i]) error += w[i];
        });
        if (!best || error < best.error - 1e-12) best = { stump, error };
      }
  }
  return best!;
}

export interface BoostRound {
  stump: Stump;
  error: number;
  alpha: number;
  /** the weights the stump was fitted to */
  weights: number[];
}

export function adaboost(d: Labelled, rounds = BOOST_ROUNDS): BoostRound[] {
  let w = new Array(d.points.length).fill(1 / d.points.length) as number[];
  const out: BoostRound[] = [];
  for (let t = 0; t < rounds; t++) {
    const { stump, error } = bestStump(d, w);
    const e = Math.max(error, 1e-10);
    const alpha = 0.5 * Math.log((1 - e) / e);
    out.push({ stump, error, alpha, weights: w });
    const next = w.map((wi, i) => wi * Math.exp(-alpha * d.y[i] * stumpPredict(stump, d.points[i])));
    const z = next.reduce((a, b) => a + b, 0);
    w = next.map((x) => x / z);
  }
  return out;
}

export const ensembleScore = (rounds: BoostRound[], t: number, p: Pt) => rounds.slice(0, t).reduce((s, r) => s + r.alpha * stumpPredict(r.stump, p), 0);
export const ensemblePredict = (rounds: BoostRound[], t: number, p: Pt) => (ensembleScore(rounds, t, p) > 0 ? 1 : -1);

/**
 * For t = 1..rounds.length: the accuracy of the first t rounds on the training data and on the fresh draws, and the
 * smallest training margin y·Σα h(x) / Σα (negative while some training point is wrong).
 */
export function boostCurves(key: BoostKey, rounds: BoostRound[]): { train: number[]; test: number[]; margin: number[] } {
  const d = boostData(key);
  const fresh = Array.from({ length: BOOST_TEST_DRAWS }, (_, i) => boostData(key, i + 1));
  const tr = d.points.map(() => 0);
  const te = fresh.map((f) => f.points.map(() => 0));
  const train: number[] = [],
    test: number[] = [],
    margin: number[] = [];
  let alphas = 0;
  rounds.forEach((r) => {
    alphas += r.alpha;
    let a = 0;
    d.points.forEach((p, i) => {
      tr[i] += r.alpha * stumpPredict(r.stump, p);
      if ((tr[i] > 0 ? 1 : -1) === d.y[i]) a++;
    });
    train.push(a / d.points.length);
    margin.push(Math.min(...d.points.map((_, i) => (d.y[i] * tr[i]) / alphas)));
    let b = 0,
      n = 0;
    fresh.forEach((f, j) =>
      f.points.forEach((p, i) => {
        te[j][i] += r.alpha * stumpPredict(r.stump, p);
        if ((te[j][i] > 0 ? 1 : -1) === f.y[i]) b++;
        n++;
      }),
    );
    test.push(b / n);
  });
  return { train, test, margin };
}

export const BOOST_TABLE_ROUNDS = [1, 10, 25, 50, 100, 200];

export interface BoostRow {
  key: BoostKey;
  rounds: number;
  train: number;
  test: number;
  margin: number;
}

/** the first round from which every training point stays correct up to BOOST_ROUNDS, or null */
export function settledRound(train: number[]): number | null {
  const last = train.findLastIndex((a) => a < 1);
  return last === train.length - 1 ? null : last + 2;
}

export function boostTable(): { rows: BoostRow[]; settled: Record<BoostKey, number | null> } {
  const rows: BoostRow[] = [];
  const settled = {} as Record<BoostKey, number | null>;
  for (const key of BOOST_KEYS) {
    const c = boostCurves(key, adaboost(boostData(key)));
    settled[key] = settledRound(c.train);
    for (const t of BOOST_TABLE_ROUNDS) rows.push({ key, rounds: t, train: c.train[t - 1], test: c.test[t - 1], margin: c.margin[t - 1] });
  }
  return { rows, settled };
}
