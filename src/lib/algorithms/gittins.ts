import { mulberry32, type RNG } from "@/lib/random/rng";

/**
 * Gittins index for a Bernoulli arm with a Beta(a, b) belief and discount γ (Gittins, JRSS B 1979).
 *
 * Calibration: offer a retirement option that pays λ forever, worth λ/(1−γ). With the arm's value
 *   V(a, b) = max( λ/(1−γ),  p·(1 + γ·V(a+1, b)) + (1−p)·γ·V(a, b+1) ),  p = a/(a+b),
 * the index is the λ at which pulling once more and retiring now are worth the same. V is computed on the
 * belief tree down to `depth` more pulls; below that the belief is frozen and the arm is valued as a known arm
 * with mean p, max(λ, p)/(1−γ). Bisection on λ in [p, 1] (the index is never below the posterior mean).
 */
export function gittinsIndex(a: number, b: number, gamma: number, depth: number, iters = 22): number {
  const p0 = a / (a + b);
  let lo = p0,
    hi = 1;
  const V = new Float64Array(depth + 2);
  for (let it = 0; it < iters; it++) {
    const lam = (lo + hi) / 2;
    const retire = lam / (1 - gamma);
    // V over the tree level d holds successes s = 0..d: row-by-row from the bottom
    for (let s = 0; s <= depth; s++) {
      const p = (a + s) / (a + b + depth);
      V[s] = Math.max(lam, p) / (1 - gamma);
    }
    for (let d = depth - 1; d >= 0; d--)
      for (let s = 0; s <= d; s++) {
        const p = (a + s) / (a + b + d);
        V[s] = Math.max(retire, p * (1 + gamma * V[s + 1]) + (1 - p) * gamma * V[s]);
      }
    // pulling is strictly better than retiring at the root → λ is below the index
    const pull = V[0] > retire + 1e-12;
    if (pull) lo = lam;
    else hi = lam;
  }
  return (lo + hi) / 2;
}

/** Tree depth used for each discount (a unit test checks that deeper trees change the index by under 0.0005). */
export const depthFor = (gamma: number) => (gamma >= 0.99 ? 300 : gamma >= 0.95 ? 80 : 50);

const memo = new Map<string, number>();
export function index(a: number, b: number, gamma: number): number {
  const k = `${gamma}|${a}|${b}`;
  let v = memo.get(k);
  if (v === undefined) memo.set(k, (v = gittinsIndex(a, b, gamma, depthFor(gamma))));
  return v;
}

export type BanditPolicy = "gittins" | "greedy" | "ucb" | "thompson";
export const BANDIT_POLICIES: BanditPolicy[] = ["gittins", "greedy", "ucb", "thompson"];

/** A Beta(a, b) draw for whole-number a, b: X/(X+Y) with X, Y sums of a and b exponentials. */
export function betaDraw(rng: RNG, a: number, b: number): number {
  let x = 0,
    y = 0;
  for (let i = 0; i < a; i++) x -= Math.log(1 - rng());
  for (let i = 0; i < b; i++) y -= Math.log(1 - rng());
  return x / (x + y);
}

export interface BanditRun {
  /** Σ_t γ^t μ(a_t): expected discounted reward of the pulls made (means used instead of the 0/1 outcomes) */
  discounted: number;
  /** Σ_t (μ* − μ(a_t)) over the pulls made: undiscounted regret */
  regret: number;
  /** pulls of the best arm */
  bestPulls: number;
}

/**
 * One run on arms with the given means: rewards are Bernoulli, every belief starts at Beta(1, 1).
 * Gittins pulls the highest index for discount γ; greedy the highest posterior mean; UCB1 the highest
 * empirical mean + √(2 ln t / n) after one pull of each arm; Thompson the highest Beta draw. Ties go to the
 * lowest-numbered arm. The outcome stream is shared across policies: pull k of arm i always gives the same reward.
 */
export function banditRun(means: number[], policy: BanditPolicy, gamma: number, steps: number, seed: number): BanditRun {
  const K = means.length;
  const outcomes = means.map((m, i) => {
    const rng = mulberry32(seed * 7919 + i * 104729 + 1);
    return Array.from({ length: steps }, () => (rng() < m ? 1 : 0));
  });
  const choose = mulberry32(seed * 31 + 17);
  const a = new Array(K).fill(1),
    b = new Array(K).fill(1),
    n = new Array(K).fill(0);
  const best = Math.max(...means);
  let discounted = 0,
    regret = 0,
    bestPulls = 0,
    w = 1;
  for (let t = 0; t < steps; t++) {
    let arm = 0,
      top = -Infinity;
    for (let i = 0; i < K; i++) {
      let score: number;
      if (policy === "gittins") score = index(a[i], b[i], gamma);
      else if (policy === "greedy") score = a[i] / (a[i] + b[i]);
      else if (policy === "ucb") score = n[i] === 0 ? Infinity : (a[i] - 1) / n[i] + Math.sqrt((2 * Math.log(t)) / n[i]);
      else score = betaDraw(choose, a[i], b[i]);
      if (score > top) {
        top = score;
        arm = i;
      }
    }
    const r = outcomes[arm][n[arm]];
    n[arm]++;
    if (r) a[arm]++;
    else b[arm]++;
    discounted += w * means[arm];
    w *= gamma;
    regret += best - means[arm];
    if (means[arm] === best) bestPulls++;
  }
  return { discounted, regret, bestPulls };
}

/** Value of pulling once more and of retiring at the root, for a given retirement pay λ (the calibration). */
export function calibrationAt(a: number, b: number, gamma: number, lam: number, depth = depthFor(gamma)): { pull: number; retire: number } {
  const retire = lam / (1 - gamma);
  const V = new Float64Array(depth + 2);
  for (let s = 0; s <= depth; s++) V[s] = Math.max(lam, (a + s) / (a + b + depth)) / (1 - gamma);
  for (let d = depth - 1; d >= 1; d--)
    for (let s = 0; s <= d; s++) {
      const p = (a + s) / (a + b + d);
      V[s] = Math.max(retire, p * (1 + gamma * V[s + 1]) + (1 - p) * gamma * V[s]);
    }
  const p = a / (a + b);
  return { pull: p * (1 + gamma * V[1]) + (1 - p) * gamma * V[0], retire };
}

export interface PolicyCell {
  discounted: number;
  regret: number;
  /** share of pulls on the best arm, in % */
  bestShare: number;
  /** paired difference from the Gittins policy (this − Gittins): mean and standard error, discounted reward */
  dDiscounted: [number, number];
  /** the same for regret */
  dRegret: [number, number];
}

export interface GittinsRow {
  arms: number;
  gamma: number;
  runs: number;
  steps: number;
  cells: Record<BanditPolicy, PolicyCell>;
}

export const GITTINS_SETTINGS: [number, number][] = [
  [2, 0.9],
  [2, 0.95],
  [5, 0.9],
  [5, 0.95],
];
export const GITTINS_SEED = 40000;

const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** Means drawn uniformly on [0, 1] (the prior the index assumes), seeds GITTINS_SEED + s. */
export function gittinsRow(arms: number, gamma: number, runs = 500, steps = 500): GittinsRow {
  const res: Record<BanditPolicy, BanditRun[]> = { gittins: [], greedy: [], ucb: [], thompson: [] };
  for (let s = 1; s <= runs; s++) {
    const rng = mulberry32(GITTINS_SEED + s);
    const means = Array.from({ length: arms }, () => rng());
    for (const p of BANDIT_POLICIES) res[p].push(banditRun(means, p, gamma, steps, s));
  }
  const meanSe = (xs: number[]): [number, number] => {
    const m = xs.reduce((u, x) => u + x, 0) / xs.length;
    const v = xs.reduce((u, x) => u + (x - m) ** 2, 0) / (xs.length - 1);
    return [r3(m), r3(Math.sqrt(v / xs.length))];
  };
  const cells = {} as Record<BanditPolicy, PolicyCell>;
  for (const p of BANDIT_POLICIES) {
    const rs = res[p];
    cells[p] = {
      discounted: meanSe(rs.map((r) => r.discounted))[0],
      regret: Math.round((10 * rs.reduce((u, r) => u + r.regret, 0)) / runs) / 10,
      bestShare: Math.round((1000 * rs.reduce((u, r) => u + r.bestPulls, 0)) / (runs * steps)) / 10,
      dDiscounted: meanSe(rs.map((r, i) => r.discounted - res.gittins[i].discounted)),
      dRegret: meanSe(rs.map((r, i) => r.regret - res.gittins[i].regret)),
    };
  }
  return { arms, gamma, runs, steps, cells };
}

export const gittinsRows = () => GITTINS_SETTINGS.map(([k, g]) => gittinsRow(k, g));
