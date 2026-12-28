import { mulberry32 } from "@/lib/random/rng";
import { INITIAL_V, rms, walkEpisode, WALK_STATES, type Transition } from "./tdPrediction";

/**
 * Batch updating: keep every episode seen so far and replay all of them, with a small step size, until the values stop
 * changing. Each method then settles on its own fixed point, whatever the step size:
 * - batch Monte Carlo (every-visit): V(s) = the average of the returns that followed every visit to s;
 * - batch Monte Carlo (first-visit): the same average over first visits in each episode only;
 * - batch TD(0): V(s) = the average over the observed transitions out of s of r + V(s′), which is the value of the
 *   maximum-likelihood Markov model built from the counts (the certainty-equivalence estimate).
 * No discounting; states are 0..n−1 and next = null marks the end of an episode. States never visited keep INITIAL_V.
 */

export type BatchMethod = "td" | "mcEvery" | "mcFirst";
export const BATCH_METHODS: BatchMethod[] = ["td", "mcEvery", "mcFirst"];

/** Returns that followed each visit, in order: G_t = r_t + r_{t+1} + … to the end. */
export function visitReturns(ep: Transition[]): { s: number; g: number; first: boolean }[] {
  const out: { s: number; g: number; first: boolean }[] = [];
  let g = 0;
  for (let t = ep.length - 1; t >= 0; t--) {
    g += ep[t].r;
    out.push({ s: ep[t].s, g, first: false });
  }
  out.reverse();
  const seen = new Set<number>();
  for (const v of out) {
    v.first = !seen.has(v.s);
    seen.add(v.s);
  }
  return out;
}

/** Batch Monte Carlo fixed point: the mean return per state over every visit or only first visits. */
export function batchMc(episodes: Transition[][], n: number, first: boolean, init = INITIAL_V): number[] {
  const sum = Array(n).fill(0);
  const cnt = Array(n).fill(0);
  for (const ep of episodes)
    for (const v of visitReturns(ep)) {
      if (first && !v.first) continue;
      sum[v.s] += v.g;
      cnt[v.s]++;
    }
  return sum.map((x, s) => (cnt[s] ? x / cnt[s] : init));
}

export interface CountModel {
  /** visits[s] = number of transitions observed out of s */
  visits: number[];
  /** next[s][s′] counts, with index n for "episode ended" */
  next: number[][];
  /** mean reward observed on transitions out of s */
  meanReward: number[];
}
export function countModel(episodes: Transition[][], n: number): CountModel {
  const visits = Array(n).fill(0);
  const next = Array.from({ length: n }, () => Array(n + 1).fill(0));
  const rsum = Array(n).fill(0);
  for (const ep of episodes)
    for (const x of ep) {
      visits[x.s]++;
      next[x.s][x.next ?? n]++;
      rsum[x.s] += x.r;
    }
  return { visits, next, meanReward: rsum.map((r, s) => (visits[s] ? r / visits[s] : 0)) };
}

/**
 * Certainty equivalence: solve V(s) = r̂(s) + Σ_{s′} P̂(s′|s) V(s′) over visited states (Gaussian elimination with
 * partial pivoting). Visited states only lead to visited states or the end, so unvisited ones keep init.
 */
export function certaintyEquivalence(episodes: Transition[][], n: number, init = INITIAL_V): number[] {
  const m = countModel(episodes, n);
  const idx = m.visits.map((c, s) => (c ? s : -1)).filter((s) => s >= 0);
  const k = idx.length;
  const pos = new Map(idx.map((s, i) => [s, i]));
  // (I − P̂) V = r̂
  const a = idx.map((s, i) => {
    const row = Array(k + 1).fill(0);
    row[i] += 1;
    for (let t = 0; t < n; t++) if (m.next[s][t]) row[pos.get(t)!] -= m.next[s][t] / m.visits[s];
    row[k] = m.meanReward[s];
    return row;
  });
  for (let c = 0; c < k; c++) {
    let p = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    [a[c], a[p]] = [a[p], a[c]];
    for (let r = 0; r < k; r++) {
      if (r === c) continue;
      const f = a[r][c] / a[c][c];
      if (f) for (let j = c; j <= k; j++) a[r][j] -= f * a[c][j];
    }
  }
  const v = Array(n).fill(init);
  idx.forEach((s, i) => (v[s] = a[i][k] / a[i][i]));
  return v;
}

/**
 * Batch TD(0) by sweeps: each sweep adds up the TD errors r + V(s′) − V(s) over every stored transition and only then
 * applies α times the sum, until no value moves by more than tol. Returns the values and the number of sweeps.
 */
export function batchTdSweeps(episodes: Transition[][], n: number, alpha = 0.01, tol = 1e-10, maxSweeps = 200000, init = INITIAL_V): { v: number[]; sweeps: number } {
  const v = Array(n).fill(init);
  for (let sweep = 1; sweep <= maxSweeps; sweep++) {
    const inc = Array(n).fill(0);
    for (const ep of episodes) for (const x of ep) inc[x.s] += x.r + (x.next === null ? 0 : v[x.next]) - v[x.s];
    let big = 0;
    for (let s = 0; s < n; s++) {
      v[s] += alpha * inc[s];
      big = Math.max(big, Math.abs(alpha * inc[s]));
    }
    if (big < tol) return { v, sweeps: sweep };
  }
  return { v, sweeps: maxSweeps };
}

/** Batch Monte Carlo by sweeps in the same way: the increment for each visit is G − V(s). */
export function batchMcSweeps(episodes: Transition[][], n: number, first: boolean, alpha = 0.01, tol = 1e-10, maxSweeps = 200000, init = INITIAL_V): { v: number[]; sweeps: number } {
  const v = Array(n).fill(init);
  const visits = episodes.flatMap((ep) => visitReturns(ep).filter((x) => !first || x.first));
  for (let sweep = 1; sweep <= maxSweeps; sweep++) {
    const inc = Array(n).fill(0);
    for (const x of visits) inc[x.s] += x.g - v[x.s];
    let big = 0;
    for (let s = 0; s < n; s++) {
      v[s] += alpha * inc[s];
      big = Math.max(big, Math.abs(alpha * inc[s]));
    }
    if (big < tol) return { v, sweeps: sweep };
  }
  return { v, sweeps: maxSweeps };
}

export function batchValues(method: BatchMethod, episodes: Transition[][], n: number): number[] {
  return method === "td" ? certaintyEquivalence(episodes, n) : batchMc(episodes, n, method === "mcFirst");
}

/**
 * Parse episodes written one per line as "state reward state reward …": each state is followed by the reward received
 * on leaving it, and the line ends when the episode ends. State names are words; rewards are numbers.
 */
export function parseEpisodes(text: string): { names: string[]; episodes: Transition[][] } | { error: string; line: number } {
  const names: string[] = [];
  const id = (w: string) => {
    let i = names.indexOf(w);
    if (i < 0) {
      i = names.length;
      names.push(w);
    }
    return i;
  };
  const episodes: Transition[][] = [];
  const lines = text.split("\n");
  for (let li = 0; li < lines.length; li++) {
    const tok = lines[li].trim().split(/\s+/).filter(Boolean);
    if (!tok.length) continue;
    if (tok.length % 2) return { error: "odd", line: li + 1 };
    const ep: Transition[] = [];
    for (let i = 0; i < tok.length; i += 2) {
      if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(tok[i])) return { error: "state", line: li + 1 };
      const r = Number(tok[i + 1]);
      if (!Number.isFinite(r) || tok[i + 1] === "") return { error: "reward", line: li + 1 };
      ep.push({ s: id(tok[i]), r, next: null });
    }
    for (let i = 0; i + 1 < ep.length; i++) ep[i].next = ep[i + 1].s;
    episodes.push(ep);
  }
  if (!episodes.length) return { error: "empty", line: 0 };
  if (names.length > 8) return { error: "many", line: 0 };
  return { names, episodes };
}

export const EPISODE_PRESETS: { key: string; en: string; zh: string; text: string }[] = [
  { key: "two", en: "two states", zh: "两个状态", text: "X 0 Y 0\nY 1\nY 1\nY 1\nY 0" },
  { key: "fork", en: "a shared state", zh: "共享状态", text: "P 0 Y 1\nQ 0 Y 0\nY 1\nY 0\nQ 0 Y 0" },
  { key: "loop", en: "a revisited state", zh: "重复访问的状态", text: "L 0 L 0 L 1\nL 0\nL 1\nL 0 L 0 L 0 L 0\nL 1" },
];

/** Seeded random-walk episodes (seed s). */
export function walkEpisodes(seed: number, count: number): Transition[][] {
  const rng = mulberry32(seed);
  return Array.from({ length: count }, () => walkEpisode(rng));
}

export const BATCH_SEEDS = 100;
export const BATCH_EPISODES = 100;
export const BATCH_AT = [1, 5, 10, 25, 50, 100];

/** Mean RMS error after each number of episodes (index e = after e episodes; index 0 = before any) over seeds 1..seeds. */
export function batchCurve(method: BatchMethod, seeds = BATCH_SEEDS, episodes = BATCH_EPISODES): number[] {
  const sum = Array(episodes + 1).fill(0);
  for (let seed = 1; seed <= seeds; seed++) {
    const eps = walkEpisodes(seed, episodes);
    sum[0] += rms(Array(WALK_STATES).fill(INITIAL_V));
    for (let e = 1; e <= episodes; e++) sum[e] += rms(batchValues(method, eps.slice(0, e), WALK_STATES));
  }
  return sum.map((x) => x / seeds);
}

export interface BatchRow {
  method: BatchMethod;
  /** mean RMS after each count in BATCH_AT */
  at: number[];
  /** seeds (of BATCH_SEEDS) where this method's error after BATCH_EPISODES is lower than batch TD's */
  beatsTd: number;
}
export function batchTable(): { rows: BatchRow[]; curves: number[][] } {
  const curves = BATCH_METHODS.map((m) => batchCurve(m));
  const finals = BATCH_METHODS.map((m) =>
    Array.from({ length: BATCH_SEEDS }, (_, i) => rms(batchValues(m, walkEpisodes(i + 1, BATCH_EPISODES), WALK_STATES))),
  );
  const rows = BATCH_METHODS.map((method, k) => ({
    method,
    at: BATCH_AT.map((e) => curves[k][e]),
    beatsTd: finals[k].filter((x, i) => x < finals[0][i] - 1e-12).length,
  }));
  return { rows, curves };
}
