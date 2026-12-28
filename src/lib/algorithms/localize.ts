/**
 * Localisation with a histogram filter: a robot in a ring-shaped corridor does not know which cell it is in.
 * It keeps a belief, a probability for every cell, and updates it by Bayes' rule after each sensor reading
 * (door or wall, right with probability pHit) and by the motion model after each move (one cell on with probability
 * pExact, none or two with the rest), the corridor wrapping round at the ends.
 */
import { mulberry32 } from "@/lib/random/rng";

/** "D" is a door, "." a wall. */
export const CORRIDOR = "..D..D....D.";
export const P_HIT = 0.8;
export const P_EXACT = 0.9;
export const P_UNDER = 0.05;
export const P_OVER = 0.05;
export const LOCALIZE_STEPS = 20;

export type Reading = "D" | ".";

export const uniformBelief = (n: number) => Array<number>(n).fill(1 / n);

/** Bayes' rule: weight each cell by how likely the reading is there, then normalise. */
export function senseUpdate(belief: number[], world: string, z: Reading, pHit = P_HIT): number[] {
  const w = belief.map((b, i) => b * (world[i] === z ? pHit : 1 - pHit));
  const total = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / total);
}

/** The motion model: move one cell on (pExact), stay (pUnder) or overshoot by one (pOver), wrapping round. */
export function moveUpdate(belief: number[], pExact = P_EXACT, pUnder = P_UNDER, pOver = P_OVER): number[] {
  const n = belief.length;
  return belief.map((_, i) => pExact * belief[(i - 1 + n) % n] + pUnder * belief[i] + pOver * belief[(i - 2 + n) % n]);
}

export const entropyBits = (b: number[]) => -b.reduce((s, p) => (p > 0 ? s + p * Math.log2(p) : s), 0);

export interface LocalizeStep {
  t: number;
  /** where the robot really is when it senses */
  truth: number;
  z: Reading;
  /** belief after the reading at this cell */
  sensed: number[];
  /** belief after the move that follows */
  moved: number[];
}

/** A seeded run: the robot starts in a random cell, then senses and moves LOCALIZE_STEPS times. */
export function localizeRun(seed: number, world = CORRIDOR, steps = LOCALIZE_STEPS, pHit = P_HIT): LocalizeStep[] {
  const rng = mulberry32(seed);
  const n = world.length;
  let pos = Math.floor(rng() * n);
  let belief = uniformBelief(n);
  const out: LocalizeStep[] = [];
  for (let t = 1; t <= steps; t++) {
    const correct = rng() < pHit;
    const z: Reading = correct ? (world[pos] as Reading) : world[pos] === "D" ? "." : "D";
    const sensed = senseUpdate(belief, world, z, pHit);
    const moved = moveUpdate(sensed);
    out.push({ t, truth: pos, z, sensed, moved });
    belief = moved;
    const u = rng();
    pos = (pos + (u < P_EXACT ? 1 : u < P_EXACT + P_UNDER ? 0 : 2)) % n;
  }
  return out;
}

export const argmax = (b: number[]) => b.reduce((best, p, i) => (p > b[best] ? i : best), 0);

/** The cells that share the largest belief (equal up to rounding error). */
export function mostLikely(b: number[]): number[] {
  const top = Math.max(...b);
  return b.flatMap((p, i) => (top - p < 1e-9 ? [i] : []));
}

export const LOCALIZE_SEEDS = 200;
export const SENSOR_LEVELS = [0.6, 0.8, 0.95] as const;

/**
 * How often a guess of the most likely cell after sensing is the true cell, at each step, for one sensor accuracy:
 * the average over seeds, where a tie among k cells that includes the true one counts 1/k (a fair coin among them).
 */
export function localizeAccuracy(pHit: number, seeds = LOCALIZE_SEEDS, steps = LOCALIZE_STEPS): number[] {
  const runs = Array.from({ length: seeds }, (_, s) => localizeRun(s + 1, CORRIDOR, steps, pHit));
  return Array.from({ length: steps }, (_, t) =>
    runs.reduce((sum, r) => {
      const top = mostLikely(r[t].sensed);
      return sum + (top.includes(r[t].truth) ? 1 / top.length : 0);
    }, 0) / seeds,
  );
}
