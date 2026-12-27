/**
 * Metropolis–Hastings with a Gaussian random-walk proposal on two one-dimensional targets.
 * From x, propose x' = x + w·z with z ~ N(0, 1); accept with probability min(1, π(x')/π(x)).
 * The proposal is symmetric, so the Hastings correction q(x|x')/q(x'|x) is 1. π only needs to be known up to a constant.
 */
import { gaussian, mulberry32 } from "@/lib/random/rng";

export type MhTarget = "coin" | "modes";
export const MH_TARGETS: MhTarget[] = ["coin", "modes"];
export const MH_STEPS = 5000;
export const MH_SEEDS = 10;
export const MH_WIDTHS: Record<MhTarget, number[]> = { coin: [0.01, 0.05, 0.2, 1], modes: [0.1, 0.5, 2.5, 10] };
export const MH_START: Record<MhTarget, number> = { coin: 0.5, modes: -3 };

/** coin: θ^7 (1 − θ)^3 on (0, 1), the posterior of a coin's bias after 7 heads in 10 tosses from a uniform prior (Beta(8, 4)).
 *  modes: 0.3 N(−3, 1) + 0.7 N(3, 1). Both as log densities up to a constant; −Infinity outside the support. */
export function mhLogDensity(target: MhTarget, x: number): number {
  if (target === "coin") return x <= 0 || x >= 1 ? -Infinity : 7 * Math.log(x) + 3 * Math.log(1 - x);
  const a = 0.3 * Math.exp(-((x + 3) ** 2) / 2),
    b = 0.7 * Math.exp(-((x - 3) ** 2) / 2);
  return Math.log(a + b);
}

/** Normalised density, for drawing. */
export function mhDensity(target: MhTarget, x: number): number {
  if (target === "coin") return x <= 0 || x >= 1 ? 0 : 1320 * x ** 7 * (1 - x) ** 3;
  return Math.exp(mhLogDensity(target, x)) / Math.sqrt(2 * Math.PI);
}

export const MH_TRUE_MEAN: Record<MhTarget, number> = { coin: 8 / 12, modes: 0.3 * -3 + 0.7 * 3 };

export interface MhStep {
  x: number;
  proposal: number;
  /** π(x')/π(x), 0 outside the support */
  ratio: number;
  u: number;
  accepted: boolean;
}

export interface MhChain {
  /** samples x_1..x_N (the state after each step) */
  xs: number[];
  steps: MhStep[];
  acceptance: number;
}

export function metropolis(target: MhTarget, width: number, seed: number, n = MH_STEPS): MhChain {
  const rng = mulberry32(7000 + seed);
  let x = MH_START[target];
  let lx = mhLogDensity(target, x);
  const xs: number[] = [];
  const steps: MhStep[] = [];
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const proposal = x + width * gaussian(rng, 0, 1);
    const lp = mhLogDensity(target, proposal);
    const ratio = lp === -Infinity ? 0 : Math.exp(lp - lx);
    const u = rng();
    const accepted = u < Math.min(1, ratio);
    steps.push({ x, proposal, ratio, u, accepted });
    if (accepted) {
      x = proposal;
      lx = lp;
      acc++;
    }
    xs.push(x);
  }
  return { xs, steps, acceptance: acc / n };
}

/** Autocorrelation of a series at lag k. */
export function autocorr(xs: number[], k: number): number {
  const n = xs.length;
  const m = xs.reduce((a, b) => a + b, 0) / n;
  let v = 0,
    c = 0;
  for (let i = 0; i < n; i++) v += (xs[i] - m) ** 2;
  for (let i = 0; i + k < n; i++) c += (xs[i] - m) * (xs[i + k] - m);
  return v === 0 ? 1 : c / v;
}

/** Effective sample size N / (1 + 2 Σ ρ_k), summing lags until the first autocorrelation at or below 0 (at most N/2 lags). */
export function effectiveSize(xs: number[]): number {
  const n = xs.length;
  let s = 0;
  for (let k = 1; k < n / 2; k++) {
    const r = autocorr(xs, k);
    if (r <= 0) break;
    s += r;
  }
  return n / (1 + 2 * s);
}

export interface MhRow {
  target: MhTarget;
  width: number;
  acceptance: number;
  /** mean absolute error of the chain's average, over seeds */
  meanError: number;
  ess: number;
  /** modes only: share of samples above 0 (true share 0.7) */
  rightShare: number;
}

export function mhRow(target: MhTarget, width: number): MhRow {
  let acceptance = 0,
    meanError = 0,
    ess = 0,
    rightShare = 0;
  for (let s = 1; s <= MH_SEEDS; s++) {
    const c = metropolis(target, width, s);
    const m = c.xs.reduce((a, b) => a + b, 0) / c.xs.length;
    acceptance += c.acceptance / MH_SEEDS;
    meanError += Math.abs(m - MH_TRUE_MEAN[target]) / MH_SEEDS;
    ess += effectiveSize(c.xs) / MH_SEEDS;
    rightShare += c.xs.filter((x) => x > 0).length / c.xs.length / MH_SEEDS;
  }
  return { target, width, acceptance, meanError, ess, rightShare };
}

export function mhTable(): MhRow[] {
  return MH_TARGETS.flatMap((t) => MH_WIDTHS[t].map((w) => mhRow(t, w)));
}
