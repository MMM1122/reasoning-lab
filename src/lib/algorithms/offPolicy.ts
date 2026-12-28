import { mulberry32, type RNG } from "@/lib/random/rng";

/**
 * Off-policy Monte Carlo prediction with importance sampling on the five-state random walk (states 0..4 = A..E, start
 * at C = 2; leaving on the right pays 1, on the left 0; no discounting). Episodes come from a behaviour policy b that
 * steps right with probability bRight; we want the value of C under a target policy π that steps right with
 * probability pRight. Each episode is reweighted by the importance-sampling ratio
 *   ρ = Π_t π(A_t | S_t) / b(A_t | S_t) = (pRight / bRight)^(#right) · ((1 − pRight) / (1 − bRight))^(#left).
 * Ordinary importance sampling averages ρ·G over the episodes (unbiased); weighted importance sampling divides
 * Σ ρ·G by Σ ρ instead of by the number of episodes (biased, but its value always lies between 0 and 1 here), and is
 * undefined while Σ ρ = 0.
 */

export const OFF_STATES = 5;
export const OFF_START = 2;

export interface OffEpisode {
  /** the states visited, in order */
  path: number[];
  rights: number;
  lefts: number;
  /** 1 if the walk left on the right, 0 if on the left */
  g: number;
}

export function offEpisode(rng: RNG, bRight: number, n = OFF_STATES, start = OFF_START): OffEpisode {
  const path: number[] = [];
  let s = start;
  let rights = 0;
  let lefts = 0;
  for (;;) {
    path.push(s);
    if (rng() < bRight) {
      rights++;
      s++;
      if (s >= n) return { path, rights, lefts, g: 1 };
    } else {
      lefts++;
      s--;
      if (s < 0) return { path, rights, lefts, g: 0 };
    }
  }
}

/** ρ by repeated multiplication (not **, which can differ in the last bit between engines). */
export function isRatio(ep: { rights: number; lefts: number }, pRight: number, bRight: number): number {
  let r = 1;
  for (let i = 0; i < ep.rights; i++) r *= pRight / bRight;
  for (let i = 0; i < ep.lefts; i++) r *= (1 - pRight) / (1 - bRight);
  return r;
}

export interface IsEstimate {
  ordinary: number;
  /** null while every ratio so far is 0 */
  weighted: number | null;
  sumRho: number;
}
export function isEstimates(eps: OffEpisode[], pRight: number, bRight: number): IsEstimate {
  let sumRho = 0;
  let sumRhoG = 0;
  for (const ep of eps) {
    const r = isRatio(ep, pRight, bRight);
    sumRho += r;
    sumRhoG += r * ep.g;
  }
  return { ordinary: eps.length ? sumRhoG / eps.length : 0, weighted: sumRho > 0 ? sumRhoG / sumRho : null, sumRho };
}

/** Solve x_i = left·x_{i−1} + right·x_{i+1} + c_i with x_{−1} = x_n = 0 (Thomas algorithm on the tridiagonal system). */
function solveWalk(left: number, right: number, c: number[]): number[] {
  const n = c.length;
  const cp = Array(n).fill(0);
  const dp = Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const denom = i > 0 ? 1 + left * cp[i - 1] : 1;
    cp[i] = -right / denom;
    dp[i] = (c[i] + (i > 0 ? left * dp[i - 1] : 0)) / denom;
  }
  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) x[i] = dp[i] - (i < n - 1 ? cp[i] * x[i + 1] : 0);
  return x;
}

/** v_π(s) for every state: the probability of leaving on the right when stepping right with probability p. */
export function walkValues(pRight: number, n = OFF_STATES): number[] {
  const c = Array(n).fill(0);
  c[n - 1] = pRight;
  return solveWalk(1 - pRight, pRight, c);
}

/**
 * The second moment E_b[(ρG)²] of one ordinary-IS sample from the start, or Infinity. With weights
 * right = p²/b and left = (1 − p)²/(1 − b) per step, the moment satisfies the same walk equations, and the sum over
 * ever-longer walks converges exactly when the spectral radius of that 5 × 5 tridiagonal matrix,
 * 2·√(right·left)·cos(π / (n + 1)), is below 1.
 */
export function secondMoment(pRight: number, bRight: number, n = OFF_STATES, start = OFF_START): number {
  const right = (pRight * pRight) / bRight;
  const left = ((1 - pRight) * (1 - pRight)) / (1 - bRight);
  if (2 * Math.sqrt(right * left) * Math.cos(Math.PI / (n + 1)) >= 1) return Infinity;
  const c = Array(n).fill(0);
  c[n - 1] = right;
  return solveWalk(left, right, c)[start];
}

/** Standard deviation of one ordinary-IS sample ρG (Infinity when the variance is infinite). */
export function sampleSd(pRight: number, bRight: number): number {
  const m2 = secondMoment(pRight, bRight);
  const v = walkValues(pRight)[OFF_START];
  return Number.isFinite(m2) ? Math.sqrt(Math.max(0, m2 - v * v)) : Infinity;
}

export const offEpisodes = (seed: number, bRight: number, count: number): OffEpisode[] => {
  const rng = mulberry32(seed);
  return Array.from({ length: count }, () => offEpisode(rng, bRight));
};

export const OFF_SETTINGS: { key: string; pRight: number; bRight: number }[] = [
  { key: "onpolicy", pRight: 0.5, bRight: 0.5 },
  { key: "lean", pRight: 0.7, bRight: 0.5 },
  { key: "always", pRight: 1, bRight: 0.5 },
  { key: "heavy", pRight: 0.5, bRight: 0.9 },
];
export const OFF_SEEDS = 500;
export const OFF_COUNTS = [10, 100, 1000];
export const OFF_SEED_BASE = 17000;

export interface OffRow {
  key: string;
  pRight: number;
  bRight: number;
  truth: number;
  /** standard deviation of one ρG sample, Infinity if unbounded */
  sd: number;
  episodes: number;
  ordinaryMean: number;
  ordinaryRms: number;
  /** over the runs where it is defined */
  weightedMean: number;
  weightedRms: number;
  undefinedRuns: number;
  /** runs (of OFF_SEEDS) where the ordinary estimate is above 1, impossible for a probability */
  ordinaryAboveOne: number;
}

export function offTable(seeds = OFF_SEEDS): OffRow[] {
  const rows: OffRow[] = [];
  for (const st of OFF_SETTINGS) {
    const truth = walkValues(st.pRight)[OFF_START];
    const acc = OFF_COUNTS.map(() => ({ os: 0, os2: 0, ws: 0, ws2: 0, wn: 0, above: 0 }));
    for (let s = 1; s <= seeds; s++) {
      const eps = offEpisodes(OFF_SEED_BASE + s, st.bRight, OFF_COUNTS[OFF_COUNTS.length - 1]);
      OFF_COUNTS.forEach((c, k) => {
        const e = isEstimates(eps.slice(0, c), st.pRight, st.bRight);
        const a = acc[k];
        a.os += e.ordinary;
        a.os2 += (e.ordinary - truth) ** 2;
        if (e.ordinary > 1 + 1e-12) a.above++;
        if (e.weighted === null) return;
        a.wn++;
        a.ws += e.weighted;
        a.ws2 += (e.weighted - truth) ** 2;
      });
    }
    OFF_COUNTS.forEach((c, k) => {
      const a = acc[k];
      rows.push({
        key: st.key,
        pRight: st.pRight,
        bRight: st.bRight,
        truth,
        sd: sampleSd(st.pRight, st.bRight),
        episodes: c,
        ordinaryMean: a.os / seeds,
        ordinaryRms: Math.sqrt(a.os2 / seeds),
        weightedMean: a.wn ? a.ws / a.wn : NaN,
        weightedRms: a.wn ? Math.sqrt(a.ws2 / a.wn) : NaN,
        undefinedRuns: seeds - a.wn,
        ordinaryAboveOne: a.above,
      });
    });
  }
  return rows;
}
