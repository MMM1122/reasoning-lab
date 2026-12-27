/**
 * Multi-attribute utility: each option is scored on several attributes (0–10, higher is better) and an additive
 * utility weighs them, U(o) = Σ_i w_i · x_i(o) with w_i ≥ 0 summing to 1. Additivity assumes the attributes are
 * mutually preferentially independent: how much one attribute matters does not depend on the levels of the others.
 */
import { mulberry32 } from "@/lib/random/rng";

export const ATTRIBUTES = ["impact", "feasibility", "interest", "learning"] as const;
export type Attribute = (typeof ATTRIBUTES)[number];
export interface MautOption {
  id: string;
  scores: number[];
}

/** Five hypothetical research projects; the numbers are an educational example, not data. */
export const PROJECTS: MautOption[] = [
  { id: "theory", scores: [8, 2, 9, 7] },
  { id: "benchmark", scores: [4, 9, 4, 5] },
  { id: "replication", scores: [5, 8, 5, 6] },
  { id: "tool", scores: [6, 6, 6, 6] },
  { id: "survey", scores: [3, 7, 3, 4] },
];

export const normalise = (w: number[]) => {
  const s = w.reduce((a, b) => a + b, 0);
  return s > 0 ? w.map((x) => x / s) : w.map(() => 1 / w.length);
};
export const utility = (o: MautOption, w: number[]) => o.scores.reduce((a, x, i) => a + w[i] * x, 0);

/** a dominates b: at least as good on every attribute and strictly better on one. */
export const dominates = (a: MautOption, b: MautOption) => a.scores.every((x, i) => x >= b.scores[i]) && a.scores.some((x, i) => x > b.scores[i]);
export const dominators = (o: MautOption, all = PROJECTS) => all.filter((x) => x !== o && dominates(x, o)).map((x) => x.id);

/** The option with the highest utility; ties go to the earlier option. */
export function best(w: number[], all = PROJECTS): MautOption {
  return all.reduce((a, b) => (utility(b, w) > utility(a, w) + 1e-12 ? b : a));
}

/** Weights drawn uniformly from the simplex (normalised exponentials), seeded. */
export function randomWeights(k: number, rng: () => number): number[] {
  return normalise(Array.from({ length: k }, () => -Math.log(1 - rng())));
}

export const WEIGHT_SAMPLES = 10000;
export interface MautRow {
  id: string;
  /** Share of random weight vectors under which this option has the highest utility. */
  wins: number;
  /** Attributes on which it has the top score (ties count). */
  topOn: number;
  dominatedBy: string[];
  /** Utility with equal weights. */
  equal: number;
}
export function winTable(all = PROJECTS, samples = WEIGHT_SAMPLES, seed = 1): MautRow[] {
  const rng = mulberry32(seed);
  const k = all[0].scores.length;
  const wins = Object.fromEntries(all.map((o) => [o.id, 0]));
  for (let s = 0; s < samples; s++) wins[best(randomWeights(k, rng), all).id]++;
  const eq = normalise(Array(k).fill(1));
  return all.map((o) => ({
    id: o.id,
    wins: wins[o.id] / samples,
    topOn: o.scores.filter((x, i) => all.every((p) => p.scores[i] <= x)).length,
    dominatedBy: dominators(o, all),
    equal: utility(o, eq),
  }));
}

/**
 * The largest margin by which o beats every other option, over a grid of weight vectors with the given step
 * (weights in multiples of 1/steps summing to 1). Positive means o is strictly best somewhere on the grid.
 */
export function bestMargin(o: MautOption, all = PROJECTS, steps = 60): { margin: number; at: number[] } {
  const k = o.scores.length;
  let top = { margin: -Infinity, at: [] as number[] };
  const rec = (prefix: number[], left: number) => {
    if (prefix.length === k - 1) {
      const w = [...prefix, left].map((x) => x / steps);
      const mine = utility(o, w);
      const margin = Math.min(...all.filter((x) => x !== o).map((x) => mine - utility(x, w)));
      if (margin > top.margin) top = { margin, at: w };
      return;
    }
    for (let i = 0; i <= left; i++) rec([...prefix, i], left - i);
  };
  rec([], steps);
  return top;
}
