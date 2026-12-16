/**
 * Single-step decision making under uncertainty: expected value, expected utility, risk attitudes, EVPI.
 */

export type RiskAttitude = "neutral" | "averse" | "seeking";

export interface DecisionProblem {
  actions: string[];
  states: string[];
  /** P(s) for each state; normalised before use */
  probs: number[];
  /** outcome[a][s] in monetary (or raw) units */
  outcomes: number[][];
}

/** Utility functions over money. Averse: concave (exponential), seeking: convex. `scale` sets curvature. */
export function utility(x: number, attitude: RiskAttitude, scale = 100): number {
  if (attitude === "neutral") return x;
  if (attitude === "averse") return scale * (1 - Math.exp(-x / scale));
  return scale * (Math.exp(x / scale) - 1);
}

export function normalise(ps: number[]): number[] {
  const z = ps.reduce((a, b) => a + b, 0);
  return z > 0 ? ps.map((p) => p / z) : ps.map(() => 1 / ps.length);
}

/** EMV(a) = Σ_s P(s) · outcome(a,s) */
export function expectedValue(p: DecisionProblem, a: number): number {
  const P = normalise(p.probs);
  return P.reduce((acc, ps, s) => acc + ps * p.outcomes[a][s], 0);
}

/** EU(a) = Σ_s P(s) · U(outcome(a,s)) */
export function expectedUtility(p: DecisionProblem, a: number, attitude: RiskAttitude, scale = 100): number {
  const P = normalise(p.probs);
  return P.reduce((acc, ps, s) => acc + ps * utility(p.outcomes[a][s], attitude, scale), 0);
}

export function bestAction(p: DecisionProblem, attitude: RiskAttitude, scale = 100): { index: number; value: number; all: number[] } {
  const all = p.actions.map((_, a) => expectedUtility(p, a, attitude, scale));
  let index = 0;
  for (let i = 1; i < all.length; i++) if (all[i] > all[index] + 1e-12) index = i;
  return { index, value: all[index], all };
}

/** Certainty equivalent: the sure amount with the same utility as the action's EU. */
export function certaintyEquivalent(eu: number, attitude: RiskAttitude, scale = 100): number {
  if (attitude === "neutral") return eu;
  if (attitude === "averse") return -scale * Math.log(1 - eu / scale);
  return scale * Math.log(1 + eu / scale);
}

/**
 * EVPI = E_s[ max_a U(a,s) ] − max_a E_s[ U(a,s) ]   (in utility units; equals money when risk-neutral).
 * The value of learning the true state before choosing.
 */
export function evpi(p: DecisionProblem, attitude: RiskAttitude = "neutral", scale = 100): { withInfo: number; withoutInfo: number; evpi: number; bestPerState: number[] } {
  const P = normalise(p.probs);
  const bestPerState = p.states.map((_, s) => {
    let b = 0;
    for (let a = 1; a < p.actions.length; a++) if (utility(p.outcomes[a][s], attitude, scale) > utility(p.outcomes[b][s], attitude, scale)) b = a;
    return b;
  });
  const withInfo = P.reduce((acc, ps, s) => acc + ps * utility(p.outcomes[bestPerState[s]][s], attitude, scale), 0);
  const withoutInfo = bestAction(p, attitude, scale).value;
  return { withInfo, withoutInfo, evpi: withInfo - withoutInfo, bestPerState };
}

/** For a two-state problem: EU of each action as P(state 0) sweeps 0..1 (for sensitivity charts). */
export function sensitivity(p: DecisionProblem, attitude: RiskAttitude, scale = 100, points = 21): { p: number; [action: string]: number }[] {
  const rows: { p: number; [action: string]: number }[] = [];
  for (let i = 0; i < points; i++) {
    const q = i / (points - 1);
    // two states: P(s0) = q. More states: P(s0) = q, remaining mass split in the original proportions.
    const rest = p.probs.slice(1).reduce((a, b) => a + b, 0);
    const probs = p.states.length === 2 ? [q, 1 - q] : [q, ...p.probs.slice(1).map((x) => (rest > 0 ? ((1 - q) * x) / rest : (1 - q) / (p.probs.length - 1)))];
    const row: { p: number; [action: string]: number } = { p: Math.round(q * 100) / 100 };
    p.actions.forEach((a, k) => (row[a] = Math.round(expectedUtility({ ...p, probs }, k, attitude, scale) * 1000) / 1000));
    rows.push(row);
  }
  return rows;
}

export const DECISION_PRESETS: Record<string, DecisionProblem> = {
  investment: {
    actions: ["Stocks", "Bonds", "Savings"],
    states: ["Boom", "Stable", "Recession"],
    probs: [0.3, 0.5, 0.2],
    outcomes: [
      [120, 30, -80],
      [40, 25, 10],
      [10, 10, 10],
    ],
  },
  research: {
    actions: ["Ambitious project", "Incremental project"],
    states: ["Breakthrough", "Partial result", "Nothing works"],
    probs: [0.15, 0.45, 0.4],
    outcomes: [
      [100, 30, -20],
      [30, 25, 10],
    ],
  },
  medical: {
    actions: ["Treat", "Don't treat"],
    states: ["Disease", "Healthy"],
    probs: [0.1, 0.9],
    outcomes: [
      [80, -10],
      [-100, 0],
    ],
  },
  information: {
    actions: ["Launch now", "Cancel"],
    states: ["Market likes it", "Market rejects it"],
    probs: [0.5, 0.5],
    outcomes: [
      [60, -40],
      [0, 0],
    ],
  },
};
