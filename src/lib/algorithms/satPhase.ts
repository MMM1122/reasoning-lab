/**
 * The satisfiability phase transition: uniform random 3-SAT at a range of clause-to-variable ratios m / n,
 * solved by DPLL. The share of satisfiable problems falls from near 1 to near 0 around m / n ≈ 4.3,
 * and the search effort peaks near that crossover.
 */
import { dpll, random3Sat } from "./sat";

export const PHASE_SIZES = [20, 40, 60] as const;
export const PHASE_RATIOS = [2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7] as const;
export const PHASE_SEEDS = 30;

export interface PhaseCell {
  n: number;
  ratio: number;
  /** clauses: round(ratio × n) */
  m: number;
  /** problems (of PHASE_SEEDS) that are satisfiable */
  sat: number;
  /** median DPLL decisions over the seeds */
  medianDecisions: number;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const k = s.length;
  return k % 2 ? s[(k - 1) / 2] : (s[k / 2 - 1] + s[k / 2]) / 2;
};

/** DPLL on seeds 1…seeds of random 3-SAT with n variables and round(ratio × n) clauses. */
export function phaseCell(n: number, ratio: number, seeds = PHASE_SEEDS): PhaseCell {
  const m = Math.round(ratio * n);
  const runs = Array.from({ length: seeds }, (_, s) => dpll(n, random3Sat(n, m, s + 1)));
  return { n, ratio, m, sat: runs.filter((r) => r.sat).length, medianDecisions: median(runs.map((r) => r.decisions)) };
}

/** One row of cells per problem size. */
export function phaseTransition(sizes: readonly number[] = PHASE_SIZES, ratios: readonly number[] = PHASE_RATIOS, seeds = PHASE_SEEDS): PhaseCell[][] {
  return sizes.map((n) => ratios.map((r) => phaseCell(n, r, seeds)));
}

/** The ratio with the most median decisions in a row (the first on ties). */
export const hardestRatio = (row: PhaseCell[]) => row.reduce((a, b) => (b.medianDecisions > a.medianDecisions ? b : a)).ratio;
