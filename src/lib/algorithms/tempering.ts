/**
 * Parallel tempering (replica exchange) on two-mode targets 0.3 N(−d, 1) + 0.7 N(d, 1): d = 3 is the target of the
 * Metropolis lab, d = 5 puts the modes further apart.
 * K chains run at temperatures 1 = T_1 < T_2 < … < T_K; chain k targets π(x)^(1/T_k), which flattens the valley
 * between the modes as T grows. One iteration gives every chain one random-walk Metropolis step (width √T_k), then
 * proposes to swap the states of one neighbouring pair (k, k + 1), chosen uniformly. The swap is accepted with
 * probability min(1, exp((1/T_k − 1/T_{k+1})(log π(x_{k+1}) − log π(x_k)))), which keeps the joint distribution
 * ∏ π(x_k)^(1/T_k) stationary, so the chain at T = 1 still samples π exactly in the long run. Only its samples are
 * used. Cost is counted in density evaluations: K per iteration, so K chains get 1/K as many iterations.
 */
import { gaussian, mulberry32 } from "@/lib/random/rng";
import { normalCdf } from "@/lib/statistics/power";

export const PT_BUDGET = 20000;
export const PT_TMAX = 8;
export const PT_SIZES = [1, 2, 4, 8];
export const PT_SEED = 36000;
export const PT_SEEDS = 100;
export const PT_GAPS = [3, 5];
/** weight of the smaller (left) mode */
export const PT_LEFT = 0.3;
/** exact P(x < 0) under the target: the left mode's weight plus the small overlap of the tails across 0 */
export const ptTrueLeft = (d: number) => PT_LEFT * normalCdf(d) + (1 - PT_LEFT) * normalCdf(-d);

/** log of 0.3 N(−d, 1) + 0.7 N(d, 1), up to the constant 1/√(2π) */
export function ptLogDensity(x: number, d: number): number {
  const a = Math.log(0.3) - ((x + d) ** 2) / 2;
  const b = Math.log(0.7) - ((x - d) ** 2) / 2;
  const m = Math.max(a, b);
  return m + Math.log(Math.exp(a - m) + Math.exp(b - m));
}

export const ptDensity = (x: number, d: number) => Math.exp(ptLogDensity(x, d)) / Math.sqrt(2 * Math.PI);

/** K temperatures spaced geometrically from 1 to PT_TMAX (just [1] for one chain). */
export const ladder = (K: number, tMax = PT_TMAX) => (K === 1 ? [1] : Array.from({ length: K }, (_, k) => tMax ** (k / (K - 1))));

/** Probability of accepting a swap between states x (at temperature Ta) and y (at temperature Tb). */
export function swapProb(logPx: number, logPy: number, Ta: number, Tb: number): number {
  const a = (1 / Ta - 1 / Tb) * (logPy - logPx);
  return a >= 0 ? 1 : Math.exp(a);
}

export interface Swap {
  iteration: number;
  pair: number;
  accepted: boolean;
}

export interface PtRun {
  temps: number[];
  /** the T = 1 chain's state after each iteration */
  cold: number[];
  /** the hottest chain's state after each iteration (the same as cold for one chain) */
  hot: number[];
  swaps: Swap[];
  /** share of swap proposals accepted, per neighbouring pair */
  swapRate: number[];
  /** accepted swaps that moved a state into the T = 1 chain */
  coldSwaps: number;
}

/** One run with K chains and PT_BUDGET / K iterations, all chains starting at −d, the centre of the smaller mode. */
export function ptRun(K: number, d: number, seed: number, budget = PT_BUDGET, keepSwaps = true): PtRun {
  const logPi = (x: number) => ptLogDensity(x, d);
  const rng = mulberry32(seed);
  const temps = ladder(K);
  const xs = new Array<number>(K).fill(-d);
  const lp = xs.map(logPi);
  const iterations = Math.floor(budget / K);
  const cold: number[] = [];
  const hot: number[] = [];
  const swaps: Swap[] = [];
  const tried = new Array<number>(Math.max(0, K - 1)).fill(0);
  const won = new Array<number>(Math.max(0, K - 1)).fill(0);
  let coldSwaps = 0;
  for (let it = 1; it <= iterations; it++) {
    for (let k = 0; k < K; k++) {
      const y = xs[k] + Math.sqrt(temps[k]) * gaussian(rng, 0, 1);
      const ly = logPi(y);
      if (Math.log(rng()) < (ly - lp[k]) / temps[k]) {
        xs[k] = y;
        lp[k] = ly;
      }
    }
    if (K > 1) {
      const pair = Math.floor(rng() * (K - 1));
      const p = swapProb(lp[pair], lp[pair + 1], temps[pair], temps[pair + 1]);
      const accepted = rng() < p;
      tried[pair]++;
      if (accepted) {
        won[pair]++;
        [xs[pair], xs[pair + 1]] = [xs[pair + 1], xs[pair]];
        [lp[pair], lp[pair + 1]] = [lp[pair + 1], lp[pair]];
        if (pair === 0) coldSwaps++;
      }
      if (keepSwaps) swaps.push({ iteration: it, pair, accepted });
    }
    cold.push(xs[0]);
    hot.push(xs[K - 1]);
  }
  return { temps, cold, hot, swaps, swapRate: tried.map((n, i) => (n ? won[i] / n : 0)), coldSwaps };
}

/** Moves between the modes: times the series reaches x > 1 after last being below −1, or the reverse (visits to the middle do not count). */
export function modeSwitches(xs: number[]): number {
  let n = 0;
  let side = 0;
  for (const x of xs) {
    const now = x > 1 ? 1 : x < -1 ? -1 : 0;
    if (now !== 0) {
      if (side !== 0 && now !== side) n++;
      side = now;
    }
  }
  return n;
}

export const leftShare = (xs: number[]) => xs.filter((x) => x < 0).length / xs.length;

export interface PtRow {
  K: number;
  d: number;
  iterations: number;
  /** mean |share of T = 1 samples below 0 − exact P(x < 0)| over seeds */
  weightError: number;
  /** seeds whose cold chain never left the starting mode */
  stuck: number;
  /** mean mode switches of the cold chain */
  switches: number;
  /** mean swap acceptance over pairs and seeds (0 for one chain) */
  swapRate: number;
}

/** K chains on gap d over PT_SEEDS seeds PT_SEED + 1000d + 100K + s + 1. */
export function ptRow(K: number, d: number, seeds = PT_SEEDS, budget = PT_BUDGET): PtRow {
  let err = 0;
  let stuck = 0;
  let sw = 0;
  let rate = 0;
  for (let s = 0; s < seeds; s++) {
    const r = ptRun(K, d, PT_SEED + 1000 * d + 100 * K + s + 1, budget, false);
    err += Math.abs(leftShare(r.cold) - ptTrueLeft(d));
    const m = modeSwitches(r.cold);
    if (m === 0) stuck++;
    sw += m;
    rate += K > 1 ? r.swapRate.reduce((a, b) => a + b, 0) / r.swapRate.length : 0;
  }
  return { K, d, iterations: Math.floor(budget / K), weightError: err / seeds, stuck, switches: sw / seeds, swapRate: rate / seeds };
}
