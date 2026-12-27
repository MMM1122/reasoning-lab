/**
 * Noisy-OR conditional probability tables. Each cause i, when present, independently produces the effect with
 * probability p_i; a leak λ stands for all causes not modelled. The effect is absent only if every present cause and
 * the leak all fail:  P(e | causes present S) = 1 − (1 − λ) Π_{i ∈ S} (1 − p_i).
 */
import type { BayesNet } from "./bayes";

/** P(effect | S) for the present causes, given as booleans in cause order. */
export function noisyOr(probs: number[], leak: number, present: boolean[]): number {
  return 1 - probs.reduce((q, p, i) => (present[i] ? q * (1 - p) : q), 1 - leak);
}

/** All 2^k configurations in the network's CPT order: parents[0] is the most significant bit, true = 1. */
export function configurations(k: number): boolean[][] {
  return Array.from({ length: 2 ** k }, (_, i) => Array.from({ length: k }, (__, j) => Boolean((i >> (k - 1 - j)) & 1)));
}

export function noisyOrCpt(probs: number[], leak: number): number[] {
  return configurations(probs.length).map((c) => noisyOr(probs, leak, c));
}

export const fullParameters = (k: number) => 2 ** k;
export const noisyOrParameters = (k: number) => k + 1;
export const PARAMETER_KS = [1, 2, 3, 5, 10, 20];

/**
 * The noisy-OR read off a full table for k causes: the leak from the row with no cause present, and each p_i from
 * the row where only cause i is present (1 − (1 − p_i)(1 − λ) = P(e | only i)). Null when the leak row is 1.
 */
export function fitNoisyOr(cpt: number[], k: number): { probs: number[]; leak: number } | null {
  const leak = cpt[0];
  if (leak >= 1) return null;
  const probs = Array.from({ length: k }, (_, i) => 1 - (1 - cpt[1 << (k - 1 - i)]) / (1 - leak));
  return { probs, leak };
}

export interface InteractionExample {
  id: "independent" | "synergy" | "saturation";
  /** Full table for two causes, rows: neither, only B, only A, both (A is parents[0]). */
  cpt: number[];
}
export const INTERACTIONS: InteractionExample[] = [
  { id: "independent", cpt: noisyOrCpt([0.6, 0.4], 0.05) },
  { id: "synergy", cpt: [0.05, 0.1, 0.1, 0.9] },
  { id: "saturation", cpt: [0.05, 0.8, 0.8, 0.8] },
];

export interface InteractionRow {
  id: InteractionExample["id"];
  actualBoth: number;
  fittedBoth: number;
  /** Largest absolute difference over all four rows (only the "both" row can differ, since the others are fitted). */
  maxError: number;
}
export function interactionTable(): InteractionRow[] {
  return INTERACTIONS.map(({ id, cpt }) => {
    const fit = fitNoisyOr(cpt, 2)!;
    const fitted = noisyOrCpt(fit.probs, fit.leak);
    return { id, actualBoth: cpt[3], fittedBoth: fitted[3], maxError: Math.max(...cpt.map((x, i) => Math.abs(x - fitted[i]))) };
  });
}

export const COUGH_CAUSES = ["flu", "cold", "allergy"] as const;
export const COUGH_DEFAULT = { probs: [0.6, 0.5, 0.3], leak: 0.05, priors: [0.1, 0.2, 0.15] };

/** Three independent causes of a cough, with the cough's CPT built by noisy-OR. */
export function coughNet(probs: number[], leak: number, priors = COUGH_DEFAULT.priors): BayesNet {
  return {
    nodes: [
      ...COUGH_CAUSES.map((id, i) => ({ id, name: id, parents: [], cpt: [priors[i]], x: 80 + i * 120, y: 40 })),
      { id: "cough", name: "cough", parents: [...COUGH_CAUSES], cpt: noisyOrCpt(probs, leak), x: 200, y: 160 },
    ],
  };
}
