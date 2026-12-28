/**
 * Cumulative prospect theory (Tversky and Kahneman's 1992 form), a descriptive model of choice under risk.
 * Outcomes are gains or losses from a reference point. Value: v(x) = x^α for gains, −λ(−x)^α for losses.
 * Probability weighting: w(p) = p^γ / (p^γ + (1 − p)^γ)^(1/γ). Decision weights are rank-dependent: for a gain x,
 * π = w(P(outcome ≥ x)) − w(P(outcome > x)); for a loss x, π = w(P(outcome ≤ x)) − w(P(outcome < x)).
 * One γ is used for gains and losses (Tversky and Kahneman estimated 0.61 and 0.69 separately).
 */

export interface PtParams {
  alpha: number;
  lambda: number;
  gamma: number;
}
export const TK92: PtParams = { alpha: 0.88, lambda: 2.25, gamma: 0.61 };
export const EXPECTED_VALUE: PtParams = { alpha: 1, lambda: 1, gamma: 1 };

export type Lottery = readonly (readonly [number, number])[]; // [probability, outcome]

export function weight(p: number, gamma: number): number {
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  const a = p ** gamma,
    b = (1 - p) ** gamma;
  return a / (a + b) ** (1 / gamma);
}

export const value = (x: number, q: PtParams) => (x >= 0 ? x ** q.alpha : -q.lambda * (-x) ** q.alpha);

export interface Term {
  outcome: number;
  p: number;
  pi: number;
  v: number;
}

/** Decision weights and values of every outcome, and the prospect value Σ π·v. */
export function prospectValue(l: Lottery, q: PtParams): { terms: Term[]; total: number } {
  const merged = new Map<number, number>();
  for (const [p, x] of l) if (p > 0) merged.set(x, (merged.get(x) ?? 0) + p);
  const outs = [...merged.entries()].sort((a, b) => a[0] - b[0]);
  const terms: Term[] = outs.map(([x, p]) => {
    let pi: number;
    if (x > 0) {
      const atLeast = outs.filter(([y]) => y >= x).reduce((s, [, pp]) => s + pp, 0);
      const above = outs.filter(([y]) => y > x).reduce((s, [, pp]) => s + pp, 0);
      pi = weight(atLeast, q.gamma) - weight(above, q.gamma);
    } else if (x < 0) {
      const atMost = outs.filter(([y]) => y <= x).reduce((s, [, pp]) => s + pp, 0);
      const below = outs.filter(([y]) => y < x).reduce((s, [, pp]) => s + pp, 0);
      pi = weight(atMost, q.gamma) - weight(below, q.gamma);
    } else pi = 0;
    return { outcome: x, p, pi, v: value(x, q) };
  });
  return { terms, total: terms.reduce((s, t) => s + t.pi * t.v, 0) };
}

/** The three choice problems: the Allais pairs (prizes in millions), the gain/loss framing pairs (600 people), and a mixed gamble against nothing. */
export const PT_PROBLEMS = {
  allais1: { a: [[1, 1]] as Lottery, b: [[0.89, 1], [0.1, 5], [0.01, 0]] as Lottery },
  allais2: { a: [[0.11, 1], [0.89, 0]] as Lottery, b: [[0.1, 5], [0.9, 0]] as Lottery },
  gainFrame: { a: [[1, 200]] as Lottery, b: [[1 / 3, 600], [2 / 3, 0]] as Lottery },
  lossFrame: { a: [[1, -400]] as Lottery, b: [[1 / 3, 0], [2 / 3, -600]] as Lottery },
  mixed: { a: [[0.5, 150], [0.5, -100]] as Lottery, b: [[1, 0]] as Lottery },
};
export type PtProblem = keyof typeof PT_PROBLEMS;

export interface PtChoices {
  values: Record<PtProblem, { a: number; b: number }>;
  /** 1A over 1B and 2B over 2A, the choice pattern expected utility cannot produce */
  allaisPattern: boolean;
  /** the sure option among gains and the gamble among losses */
  framingReversal: boolean;
  rejectsMixed: boolean;
}

export function ptChoices(q: PtParams): PtChoices {
  const values = Object.fromEntries(Object.entries(PT_PROBLEMS).map(([k, { a, b }]) => [k, { a: prospectValue(a, q).total, b: prospectValue(b, q).total }])) as PtChoices["values"];
  const prefers = (k: PtProblem) => (values[k].a > values[k].b + 1e-12 ? "a" : values[k].b > values[k].a + 1e-12 ? "b" : "tie");
  return {
    values,
    allaisPattern: prefers("allais1") === "a" && prefers("allais2") === "b",
    framingReversal: prefers("gainFrame") === "a" && prefers("lossFrame") === "b",
    rejectsMixed: prefers("mixed") === "b",
  };
}

export const PT_ALPHAS = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.88, 1];
export const PT_GAMMAS = [0.3, 0.4, 0.5, 0.61, 0.7, 0.8, 0.9, 1];
export const PT_LAMBDAS = [1, 1.25, 1.5, 2, 2.25, 3];

/** For every α and γ: does the Allais pattern appear, does the framing reversal appear (λ plays no part in either: Allais is all gains, and in the loss frame λ scales both options). For every α and λ: is the mixed gamble rejected (w(0.5) multiplies both sides, so γ plays no part). */
export function ptGrid() {
  const ag = PT_ALPHAS.flatMap((alpha) => PT_GAMMAS.map((gamma) => ({ alpha, gamma, ...(({ allaisPattern, framingReversal }) => ({ allaisPattern, framingReversal }))(ptChoices({ alpha, gamma, lambda: 1 })) })));
  const al = PT_ALPHAS.flatMap((alpha) => PT_LAMBDAS.map((lambda) => ({ alpha, lambda, rejectsMixed: ptChoices({ alpha, gamma: 1, lambda }).rejectsMixed })));
  return { ag, al };
}
