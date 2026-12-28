import { mulberry32, type RNG } from "@/lib/random/rng";

/**
 * Policy evaluation from experience on a random-walk chain: non-terminal states 0..n−1, start in the middle, step
 * left or right with probability ½ each; stepping off the left end ends the episode with reward 0, off the right end
 * with reward 1; every other reward is 0 and there is no discounting. The true value of state i is (i + 1) / (n + 1),
 * the probability of leaving on the right.
 */
export const WALK_STATES = 5;
export const WALK_NAMES = ["A", "B", "C", "D", "E"];
export const trueValues = (n = WALK_STATES) => Array.from({ length: n }, (_, i) => (i + 1) / (n + 1));
export const INITIAL_V = 0.5;

export interface Transition {
  s: number;
  r: number;
  /** Next state, or null when the episode ends. */
  next: number | null;
}

export function walkEpisode(rng: RNG, n = WALK_STATES): Transition[] {
  const out: Transition[] = [];
  let s = Math.floor(n / 2);
  for (;;) {
    const to = rng() < 0.5 ? s - 1 : s + 1;
    if (to < 0) return [...out, { s, r: 0, next: null }];
    if (to >= n) return [...out, { s, r: 1, next: null }];
    out.push({ s, r: 0, next: to });
    s = to;
  }
}

export interface TdUpdate {
  s: number;
  r: number;
  next: number | null;
  before: number;
  /** V(s') at the time of the update (0 for the terminal state). */
  nextValue: number;
  /** TD error δ = r + V(s') − V(s), with V(terminal) = 0. */
  delta: number;
  after: number;
}
/** TD(0): after each step, V(s) ← V(s) + α[r + V(s') − V(s)]. Returns the new values and the updates made. */
export function tdEpisode(v: number[], ep: Transition[], alpha: number): { v: number[]; updates: TdUpdate[] } {
  const w = [...v];
  const updates: TdUpdate[] = [];
  for (const { s, r, next } of ep) {
    const before = w[s];
    const nextValue = next === null ? 0 : w[next];
    const delta = r + nextValue - before;
    w[s] = before + alpha * delta;
    updates.push({ s, r, next, before, nextValue, delta, after: w[s] });
  }
  return { v: w, updates };
}

export interface McUpdate {
  s: number;
  /** The return G that followed this visit: the sum of the rewards to the end of the episode. */
  g: number;
  before: number;
  after: number;
}
/** Every-visit constant-α Monte Carlo: when the episode ends, V(s) ← V(s) + α[G − V(s)] for each visit in order. */
export function mcEpisode(v: number[], ep: Transition[], alpha: number): { v: number[]; updates: McUpdate[] } {
  const w = [...v];
  const updates: McUpdate[] = [];
  const g = ep.reduce((a, x) => a + x.r, 0);
  // all rewards before the last are 0, so every visit's return equals the final reward
  let rest = g;
  for (const { s, r } of ep) {
    const before = w[s];
    w[s] = before + alpha * (rest - before);
    updates.push({ s, g: rest, before, after: w[s] });
    rest -= r;
  }
  return { v: w, updates };
}

export const rms = (v: number[], truth = trueValues(v.length)) => Math.sqrt(v.reduce((a, x, i) => a + (x - truth[i]) ** 2, 0) / v.length);

export type PredMethod = "td" | "mc";
export interface PredRun {
  /** Values after each episode (index 0 = before any episode). */
  values: number[][];
  episodes: Transition[][];
}
/** One run: the same seeded episodes for either method. */
export function predictionRun(method: PredMethod, alpha: number, seed: number, episodes: number): PredRun {
  const rng = mulberry32(seed);
  let v = Array(WALK_STATES).fill(INITIAL_V);
  const values = [v];
  const eps: Transition[][] = [];
  for (let e = 0; e < episodes; e++) {
    const ep = walkEpisode(rng);
    eps.push(ep);
    v = (method === "td" ? tdEpisode(v, ep, alpha) : mcEpisode(v, ep, alpha)).v;
    values.push(v);
  }
  return { values, episodes: eps };
}

export const PRED_SEEDS = 100;
export const PRED_EPISODES = 100;
export const PRED_SETTINGS: { method: PredMethod; alpha: number }[] = [
  { method: "td", alpha: 0.05 },
  { method: "td", alpha: 0.1 },
  { method: "td", alpha: 0.15 },
  { method: "mc", alpha: 0.01 },
  { method: "mc", alpha: 0.02 },
  { method: "mc", alpha: 0.04 },
];

/** RMS error after each episode, averaged over seeds 1..PRED_SEEDS (the same episodes for every setting). */
export function errorCurve(method: PredMethod, alpha: number, seeds = PRED_SEEDS, episodes = PRED_EPISODES): number[] {
  const sum = Array(episodes + 1).fill(0);
  for (let seed = 1; seed <= seeds; seed++) predictionRun(method, alpha, seed, episodes).values.forEach((v, i) => (sum[i] += rms(v)));
  return sum.map((x) => x / seeds);
}

export interface PredRow {
  method: PredMethod;
  alpha: number;
  at10: number;
  at100: number;
  /** Lowest mean error over the episodes, and the episode where it occurs. */
  best: number;
  bestAt: number;
}
const r4 = (x: number) => Math.round(x * 10000) / 10000;
export function predictionTable(): { rows: PredRow[]; curves: number[][] } {
  const curves = PRED_SETTINGS.map((s) => errorCurve(s.method, s.alpha).map(r4));
  const rows = PRED_SETTINGS.map((s, i) => {
    const c = curves[i];
    let bestAt = 0;
    c.forEach((x, e) => {
      if (x < c[bestAt]) bestAt = e;
    });
    return { ...s, at10: c[10], at100: c[PRED_EPISODES], best: c[bestAt], bestAt };
  });
  return { rows, curves };
}
