/**
 * Coupling from the past (Propp and Wilson) on a monotone chain: a lazy walk on the states 0..n−1 that moves down
 * with probability 1/4, up with probability 1/4 and otherwise stays, where a move off either end becomes a stay.
 * Its stationary distribution is uniform. Every copy of the chain uses the same random number u at each time:
 * update(x, u) moves down if u < 1/4 and up if u ≥ 3/4. The update keeps order, so if the copies started from the
 * top (n−1) and the bottom (0) agree at time 0, every other starting state would have agreed too.
 * CFTP starts the two extreme copies at time −T, runs them to time 0 with fixed random numbers u₋T … u₋₁, and
 * doubles T (reusing the numbers it already drew for the recent past) until they agree at time 0. The common state
 * is an exact draw from the stationary distribution. Two tempting shortcuts are not exact: running one copy
 * forward for a fixed number of steps, and running the extreme copies forward until they first meet.
 */
import { mulberry32 } from "../random/rng";

export const update = (x: number, u: number, n: number) => (u < 0.25 ? Math.max(0, x - 1) : u >= 0.75 ? Math.min(n - 1, x + 1) : x);

export interface CftpAttempt {
  T: number;
  top: number[];
  bottom: number[];
  coalesced: boolean;
}

export interface CftpResult {
  value: number;
  attempts: CftpAttempt[];
  /** chain updates used: two copies over every attempted horizon */
  steps: number;
}

/** u[t] for t = 1, 2, ... is the random number used at time −t; drawn in that order from the seed. */
export function cftp(n: number, seed: number, keepPaths = true, maxT = 1 << 20): CftpResult {
  const rng = mulberry32(seed);
  const us: number[] = [];
  const attempts: CftpAttempt[] = [];
  let steps = 0;
  for (let T = 1; T <= maxT; T *= 2) {
    while (us.length < T) us.push(rng());
    let top = n - 1,
      bottom = 0;
    const tp = [top],
      bp = [bottom];
    for (let t = T; t >= 1; t--) {
      top = update(top, us[t - 1], n);
      bottom = update(bottom, us[t - 1], n);
      if (keepPaths) {
        tp.push(top);
        bp.push(bottom);
      }
    }
    steps += 2 * T;
    attempts.push({ T, top: keepPaths ? tp : [], bottom: keepPaths ? bp : [], coalesced: top === bottom });
    if (top === bottom) return { value: top, attempts, steps };
  }
  throw new Error("no coalescence within the horizon cap");
}

/** One copy from the bottom state run forward for T steps. */
export function forwardFixed(n: number, T: number, seed: number): number {
  const rng = mulberry32(seed);
  let x = 0;
  for (let t = 0; t < T; t++) x = update(x, rng(), n);
  return x;
}

/** The extreme copies run forward until they first meet; returns the meeting state and the steps used. */
export function forwardCoalescence(n: number, seed: number): { value: number; steps: number } {
  const rng = mulberry32(seed);
  let top = n - 1,
    bottom = 0,
    t = 0;
  while (top !== bottom) {
    const u = rng();
    top = update(top, u, n);
    bottom = update(bottom, u, n);
    t++;
  }
  return { value: top, steps: 2 * t };
}

/** Exact distance from uniform after T steps from the bottom state, by propagating the distribution. */
export function exactFixedTv(n: number, T: number): number {
  let mu: number[] = Array.from({ length: n }, (_, i) => (i === 0 ? 1 : 0));
  for (let t = 0; t < T; t++) {
    const next = new Array(n).fill(0);
    mu.forEach((m, x) => {
      next[Math.max(0, x - 1)] += m / 4;
      next[Math.min(n - 1, x + 1)] += m / 4;
      next[x] += m / 2;
    });
    mu = next;
  }
  return 0.5 * mu.reduce((a, m) => a + Math.abs(m - 1 / n), 0);
}

/** Why forward coalescence is biased: two ordered copies sharing their moves get closer only when one is held at an end, so they first meet at an end. */
export type SamplerId = "cftp" | "coalescence" | "fixedN" | "fixedN2" | "direct";
export const SAMPLERS: SamplerId[] = ["direct", "cftp", "coalescence", "fixedN", "fixedN2"];
export const CFTP_SEED = 34000;
export const CFTP_SAMPLES = 4000;
export const CFTP_SIZES = [8, 16];

export interface SamplerCell {
  n: number;
  /** total-variation distance of the empirical distribution from uniform */
  tv: number;
  /** mean chain updates per sample */
  steps: number;
  /** share of samples at the two end states (uniform: 2/n) */
  ends: number;
  /** exact total-variation distance of the sampler's output distribution from uniform */
  exact: number;
}
export interface SamplerRow {
  sampler: SamplerId;
  cells: SamplerCell[];
}

const r4 = (x: number) => Math.round(x * 10000) / 10000;
const r1 = (x: number) => Math.round(x * 10) / 10;

export function samplerRow(sampler: SamplerId, samples = CFTP_SAMPLES): SamplerRow {
  return {
    sampler,
    cells: CFTP_SIZES.map((n) => {
      const counts = new Array(n).fill(0);
      let steps = 0;
      for (let s = 0; s < samples; s++) {
        const seed = CFTP_SEED + 100000 * n + s + 1;
        let v: number;
        if (sampler === "cftp") {
          const r = cftp(n, seed, false);
          v = r.value;
          steps += r.steps;
        } else if (sampler === "coalescence") {
          const r = forwardCoalescence(n, seed);
          v = r.value;
          steps += r.steps;
        } else if (sampler === "direct") {
          v = Math.floor(mulberry32(seed)() * n);
        } else {
          const T = sampler === "fixedN" ? n : n * n;
          v = forwardFixed(n, T, seed);
          steps += T;
        }
        counts[v]++;
      }
      const tv = 0.5 * counts.reduce((a, c) => a + Math.abs(c / samples - 1 / n), 0);
      const exact = sampler === "fixedN" || sampler === "fixedN2" ? exactFixedTv(n, sampler === "fixedN" ? n : n * n) : sampler === "coalescence" ? 1 - 2 / n : 0;
      return { n, tv: r4(tv), steps: r1(steps / samples), ends: r4((counts[0] + counts[n - 1]) / samples), exact: r4(exact) };
    }),
  };
}
