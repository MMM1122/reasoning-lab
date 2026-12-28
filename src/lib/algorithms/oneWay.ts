/**
 * One-way sensitivity analysis of a decision table under risk neutrality (expected value): change one input, hold the
 * rest fixed, and watch the expected value of every action and which action is best.
 *   A probability P(s) is set to v and the other states keep their relative proportions, scaled to 1 − v.
 *   An outcome o(a, s) is set to v.
 * Either way every action's expected value is a linear function of v, so the best value is convex in v (its extremes over a
 * range are at the ends) and the value of v where the best action changes is found exactly from the crossing lines.
 */
import { DECISION_PRESETS, type DecisionProblem } from "./decision";

export type InputRef = { kind: "prob"; state: number } | { kind: "outcome"; action: number; state: number };

export const PROB_RANGE = 0.1;
export const OUTCOME_RANGE = 20;

const norm = (ps: number[]) => {
  const s = ps.reduce((a, b) => a + b, 0);
  return ps.map((x) => x / s);
};

export function inputValue(p: DecisionProblem, ref: InputRef): number {
  return ref.kind === "prob" ? norm(p.probs)[ref.state] : p.outcomes[ref.action][ref.state];
}

export function withInput(p: DecisionProblem, ref: InputRef, v: number): DecisionProblem {
  if (ref.kind === "outcome") return { ...p, outcomes: p.outcomes.map((row, a) => row.map((o, s) => (a === ref.action && s === ref.state ? v : o))) };
  const ps = norm(p.probs);
  const rest = 1 - ps[ref.state];
  const probs = ps.map((x, s) => (s === ref.state ? v : rest > 0 ? (x * (1 - v)) / rest : (1 - v) / (ps.length - 1)));
  return { ...p, probs };
}

export const values = (p: DecisionProblem): number[] => {
  const ps = norm(p.probs);
  return p.outcomes.map((row) => row.reduce((acc, o, s) => acc + ps[s] * o, 0));
};
export const best = (vs: number[]) => vs.reduce((b, v, i) => (v > vs[b] + 1e-12 ? i : b), 0);

/** The input's range: ±PROB_RANGE (clipped to [0, 1]) or ±OUTCOME_RANGE around its base value. */
export function inputRange(p: DecisionProblem, ref: InputRef): [number, number] {
  const v = inputValue(p, ref);
  return ref.kind === "prob" ? [Math.max(0, v - PROB_RANGE), Math.min(1, v + PROB_RANGE)] : [v - OUTCOME_RANGE, v + OUTCOME_RANGE];
}

export interface Threshold {
  /** the input value at which the base best action ties with `to` */
  value: number;
  to: number;
}

/** The nearest value of the input (within its feasible domain) at which another action overtakes the base best action. */
export function threshold(p: DecisionProblem, ref: InputRef): Threshold | null {
  const v0 = inputValue(p, ref);
  const a0 = values(withInput(p, ref, v0)),
    a1 = values(withInput(p, ref, v0 + 1));
  const b = best(a0);
  const [lo, hi] = ref.kind === "prob" ? [0, 1] : [-Infinity, Infinity];
  let out: Threshold | null = null;
  a0.forEach((_, a) => {
    if (a === b) return;
    // EU_a(v) − EU_b(v) = d0 + slope (v − v0), negative at v0
    const d0 = a0[a] - a0[b],
      slope = a1[a] - a1[b] - d0;
    if (Math.abs(slope) < 1e-12) return;
    const v = v0 - d0 / slope;
    if (v < lo - 1e-12 || v > hi + 1e-12) return;
    if (!out || Math.abs(v - v0) < Math.abs(out.value - v0)) out = { value: v, to: a };
  });
  return out;
}

export interface SensRow {
  ref: InputRef;
  base: number;
  range: [number, number];
  /** best expected value at the two ends of the range */
  atLow: number;
  atHigh: number;
  swing: number;
  /** the best action at each end */
  bestLow: number;
  bestHigh: number;
  threshold: Threshold | null;
}

export function sensitivityRows(p: DecisionProblem): SensRow[] {
  const refs: InputRef[] = [...p.states.map((_, s) => ({ kind: "prob" as const, state: s })), ...p.actions.flatMap((_, a) => p.states.map((__, s) => ({ kind: "outcome" as const, action: a, state: s })))];
  return refs
    .map((ref) => {
      const range = inputRange(p, ref);
      const lowVs = values(withInput(p, ref, range[0])),
        highVs = values(withInput(p, ref, range[1]));
      const bl = best(lowVs),
        bh = best(highVs);
      return { ref, base: inputValue(p, ref), range, atLow: lowVs[bl], atHigh: highVs[bh], swing: Math.abs(highVs[bh] - lowVs[bl]), bestLow: bl, bestHigh: bh, threshold: threshold(p, ref) };
    })
    .sort((x, y) => y.swing - x.swing);
}

/** Expected value of every action at `points` evenly spaced values across the input's range. */
export function sweep(p: DecisionProblem, ref: InputRef, points = 41): { v: number; values: number[] }[] {
  const [lo, hi] = inputRange(p, ref);
  return Array.from({ length: points }, (_, i) => {
    const v = lo + ((hi - lo) * i) / (points - 1);
    return { v, values: values(withInput(p, ref, v)) };
  });
}

export const SENS_PRESETS = ["investment", "research", "medical"] as const;
export type SensPreset = (typeof SENS_PRESETS)[number];
export const sensProblem = (id: SensPreset) => DECISION_PRESETS[id];
