/**
 * Hidden Markov models: a hidden state S_t that changes by a Markov chain, and an observation O_t that depends only on S_t.
 * Filtering keeps the belief P(S_t | o_1..o_t) up to date with two steps per time step: predict with the transition
 * model, then weight by the observation's likelihood and normalise.
 */
export interface HMM {
  states: string[];
  observations: string[];
  /** P(S_0) */
  prior: number[];
  /** trans[i][j] = P(S_{t+1} = j | S_t = i); each row sums to 1 */
  trans: number[][];
  /** emit[i][k] = P(O_t = k | S_t = i); each row sums to 1 */
  emit: number[][];
}

export interface FilterStep {
  t: number;
  /** index into hmm.observations, or null when nothing was observed */
  obs: number | null;
  /** P(S_t | o_1..o_{t-1}) */
  predicted: number[];
  /** predicted[i] · P(o_t | S_t = i), before normalising (equal to predicted when nothing was observed) */
  weighted: number[];
  /** P(o_t | o_1..o_{t-1}), the sum of weighted */
  norm: number;
  /** P(S_t | o_1..o_t) */
  belief: number[];
}

export function predict(h: HMM, belief: number[]): number[] {
  return h.states.map((_, j) => belief.reduce((s, b, i) => s + b * h.trans[i][j], 0));
}

export function filterStep(h: HMM, belief: number[], obs: number | null, t: number): FilterStep {
  const predicted = predict(h, belief);
  const weighted = obs === null ? predicted.slice() : predicted.map((p, i) => p * h.emit[i][obs]);
  const norm = weighted.reduce((a, b) => a + b, 0);
  return { t, obs, predicted, weighted, norm, belief: weighted.map((w) => w / norm) };
}

/** Filtering over a sequence; the belief before the first observation is the prior (time 0). */
export function filter(h: HMM, seq: (number | null)[]): FilterStep[] {
  const out: FilterStep[] = [];
  let b = h.prior;
  seq.forEach((o, k) => {
    const s = filterStep(h, b, o, k + 1);
    out.push(s);
    b = s.belief;
  });
  return out;
}

/** The chain's stationary distribution, by repeated prediction (the example chains are irreducible and aperiodic). */
export function stationary(h: HMM): number[] {
  let b = h.states.map(() => 1 / h.states.length);
  for (let k = 0; k < 100000; k++) {
    const n = predict(h, b);
    const diff = Math.max(...n.map((x, i) => Math.abs(x - b[i])));
    b = n;
    if (diff < 1e-15) break;
  }
  return b;
}

/** A two-state machine: Working or Faulty, observed through an hourly quality check that passes or fails. */
export function machineHMM(stayWorking = 0.9, stayFaulty = 0.8, failIfWorking = 0.1, failIfFaulty = 0.6, priorFaulty = 0.1): HMM {
  return {
    states: ["Working", "Faulty"],
    observations: ["pass", "fail"],
    prior: [1 - priorFaulty, priorFaulty],
    trans: [
      [stayWorking, 1 - stayWorking],
      [1 - stayFaulty, stayFaulty],
    ],
    emit: [
      [1 - failIfWorking, failIfWorking],
      [1 - failIfFaulty, failIfFaulty],
    ],
  };
}

/** The default sequence of checks: 0 = pass, 1 = fail (null would be an hour with no check). */
export const MACHINE_SEQUENCE: number[] = [0, 1, 1, 0, 0, 1, 0, 0, 0, 0];

export interface DriftPoint {
  t: number;
  /** P(Faulty) with no observations at all */
  none: number;
  /** P(Faulty) filtering on the sequence, for the hours it covers (an hour with no check is a prediction step) */
  filtered?: number;
}

/** P(Faulty) over `hours`: prediction alone against filtering on `seq`. */
export function driftCurve(h: HMM, seq: (number | null)[], hours = 20): DriftPoint[] {
  const f = filter(h, seq);
  const out: DriftPoint[] = [{ t: 0, none: h.prior[1], filtered: h.prior[1] }];
  let b = h.prior;
  for (let t = 1; t <= hours; t++) {
    b = predict(h, b);
    out.push({ t, none: b[1], ...(t <= f.length ? { filtered: f[t - 1].belief[1] } : {}) });
  }
  return out;
}

/* ---------------- Particle filtering ---------------- */

export interface ParticleStep {
  t: number;
  obs: number | null;
  /** how many particles are in each state after each particle has moved by the transition model */
  moved: number[];
  /** each state's share of the total weight: the particle estimate of P(S_t | o_1..o_t) */
  estimate: number[];
  /** how many particles are in each state after resampling N of them in proportion to their weights */
  resampled: number[];
}

/** Draw an index from unnormalised weights. */
function drawIndex(weights: number[], total: number, rng: () => number): number {
  let r = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return i;
  }
  return weights.length - 1;
}

/**
 * A particle filter with N particles, each a sampled state. Start: N draws from the prior. Each step: every particle moves
 * by a draw from its row of the transition model; each particle is weighted by P(o_t | its state) (weight 1 when nothing
 * was observed); the weighted shares are the estimate; then N particles are drawn with replacement in proportion to the
 * weights (multinomial resampling), so all weights are equal again.
 */
export function particleFilter(h: HMM, seq: (number | null)[], n: number, rng: () => number): ParticleStep[] {
  const ns = h.states.length;
  let particles = Array.from({ length: n }, () => drawIndex(h.prior, 1, rng));
  const count = (ps: number[]) => h.states.map((_, i) => ps.filter((p) => p === i).length);
  return seq.map((obs, k) => {
    const moved = particles.map((p) => drawIndex(h.trans[p], 1, rng));
    const w = moved.map((p) => (obs === null ? 1 : h.emit[p][obs]));
    const total = w.reduce((a, b) => a + b, 0);
    const byState = Array(ns).fill(0);
    moved.forEach((p, i) => (byState[p] += w[i]));
    const estimate = byState.map((x) => x / total);
    particles = Array.from({ length: n }, () => moved[drawIndex(w, total, rng)]);
    return { t: k + 1, obs, moved: count(moved), estimate, resampled: count(particles) };
  });
}

export const PARTICLE_COUNTS = [10, 30, 100, 300, 1000];

/**
 * Mean absolute error of the particle estimate of P(state `which`) against the exact filter, averaged over the hours of
 * `seq` and over seeds 1..`seeds` (each seed its own mulberry32 stream, passed in as `makeRng`).
 */
export function particleError(h: HMM, seq: (number | null)[], n: number, seeds: number, makeRng: (seed: number) => () => number, which = 1): number {
  const exact = filter(h, seq).map((s) => s.belief[which]);
  let sum = 0;
  for (let s = 1; s <= seeds; s++) {
    const pf = particleFilter(h, seq, n, makeRng(s));
    pf.forEach((p, i) => (sum += Math.abs(p.estimate[which] - exact[i])));
  }
  return sum / (seeds * seq.length);
}
