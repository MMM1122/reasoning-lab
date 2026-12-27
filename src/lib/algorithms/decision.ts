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

export interface SignalBranch {
  /** "positive" points to state 0, "negative" to state 1 */
  signal: "positive" | "negative";
  /** P(signal) */
  p: number;
  /** P(state 0 | signal) */
  posterior: number;
  /** the best action after seeing the signal, and its expected value then */
  best: number;
  value: number;
}

export interface SampleInfo {
  branches: SignalBranch[];
  /** expected value when the test is taken and the best action chosen after its result */
  withTest: number;
  withoutInfo: number;
  evsi: number;
  evpi: number;
}

/**
 * Expected value of sample information for a two-state problem, in money (risk-neutral): a test reports
 * "positive" with probability `sensitivity` when the state is state 0, and "negative" with probability
 * `specificity` when it is state 1. EVSI = Σ_signal P(signal) max_a E[outcome(a) | signal] − max_a E[outcome(a)].
 */
export function sampleInformation(p: DecisionProblem, sensitivity: number, specificity: number): SampleInfo {
  if (p.states.length !== 2) throw new Error("sample information needs exactly two states");
  const [p0] = normalise(p.probs);
  const likelihood = { positive: [sensitivity, 1 - specificity], negative: [1 - sensitivity, specificity] } as const;
  const branches: SignalBranch[] = (["positive", "negative"] as const).map((signal) => {
    const [l0, l1] = likelihood[signal];
    const ps = l0 * p0 + l1 * (1 - p0);
    const posterior = ps > 0 ? (l0 * p0) / ps : p0;
    const all = p.actions.map((_, a) => expectedValue({ ...p, probs: [posterior, 1 - posterior] }, a));
    let best = 0;
    for (let a = 1; a < all.length; a++) if (all[a] > all[best] + 1e-12) best = a;
    return { signal, p: ps, posterior, best, value: all[best] };
  });
  const withTest = branches.reduce((s, b) => s + b.p * b.value, 0);
  const withoutInfo = bestAction(p, "neutral").value;
  const d = withTest - withoutInfo;
  // EVSI is never negative; rounding can leave −1e-16 where the test changes nothing
  return { branches, withTest, withoutInfo, evsi: Math.abs(d) < 1e-9 ? 0 : d, evpi: evpi(p).evpi };
}

/** The accuracy (equal both ways) above which the test is worth something, by bisection; null if it never is. */
export function evsiThreshold(p: DecisionProblem): number | null {
  if (sampleInformation(p, 1, 1).evsi <= 0) return null;
  let lo = 0.5,
    hi = 1;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (sampleInformation(p, mid, mid).evsi > 0) hi = mid;
    else lo = mid;
  }
  return hi;
}

/** EVSI for a test equally accurate both ways, as its accuracy runs from 0.5 (a coin flip) to 1 (perfect). */
export function evsiCurve(p: DecisionProblem, points = 51): { accuracy: number; evsi: number; evpi: number }[] {
  return Array.from({ length: points }, (_, i) => {
    const a = 0.5 + (0.5 * i) / (points - 1);
    const s = sampleInformation(p, a, a);
    return { accuracy: Math.round(a * 1000) / 1000, evsi: s.evsi, evpi: s.evpi };
  });
}

/* ---------------- Utility from standard gambles ---------------- */

/** The distinct outcomes of a problem, smallest first. */
export function outcomeLevels(p: DecisionProblem): number[] {
  return [...new Set(p.outcomes.flat())].sort((a, b) => a - b);
}

/** The risk-neutral answer to a standard gamble for x: the share of the way from the worst outcome to the best. */
export const linearShare = (x: number, worst: number, best: number) => (best === worst ? 1 : (x - worst) / (best - worst));

export type RiskShape = "neutral" | "averse" | "seeking" | "mixed";

export interface ElicitedUtility {
  levels: number[];
  /** U at each level: 0 for the worst, 1 for the best, and the stated indifference probability in between */
  u: number[];
  eu: number[];
  best: number;
  /** concave-looking (every U at or above the straight line), convex-looking, on the line, or neither */
  shape: RiskShape;
  /** true when some larger outcome got a smaller U, so the answers prefer less money to more somewhere */
  nonMonotone: boolean;
}

/**
 * Standard gamble: U(worst) = 0 and U(best) = 1; for each outcome x in between, the person states the probability p at which
 * a sure x is exactly as good as a lottery giving the best outcome with probability p and the worst otherwise. Then
 * U(x) = p·U(best) + (1 − p)·U(worst) = p. `ps` holds p for each in-between level, in order. Expected utility then uses
 * these U values directly, so no curve has to be assumed between them.
 */
export function elicitedUtility(p: DecisionProblem, ps: number[]): ElicitedUtility {
  const levels = outcomeLevels(p);
  const u = levels.map((_, i) => (i === 0 ? 0 : i === levels.length - 1 ? 1 : ps[i - 1]));
  const U = (x: number) => u[levels.indexOf(x)];
  const P = normalise(p.probs);
  const eu = p.actions.map((_, a) => P.reduce((s, ps_, st) => s + ps_ * U(p.outcomes[a][st]), 0));
  let best = 0;
  for (let i = 1; i < eu.length; i++) if (eu[i] > eu[best] + 1e-12) best = i;
  const worst = levels[0],
    top = levels[levels.length - 1];
  const gaps = levels.map((x, i) => u[i] - linearShare(x, worst, top));
  const above = gaps.some((g) => g > 1e-9),
    below = gaps.some((g) => g < -1e-9);
  const shape: RiskShape = above && below ? "mixed" : above ? "averse" : below ? "seeking" : "neutral";
  const nonMonotone = u.some((x, i) => i > 0 && x < u[i - 1] - 1e-12);
  return { levels, u, eu, best, shape, nonMonotone };
}

/* ---------------- The Allais choices ---------------- */

/** Prizes in millions, and the four lotteries as [probability, prize] pairs. */
export const ALLAIS = {
  "1A": [[1, 1]],
  "1B": [
    [0.89, 1],
    [0.1, 5],
    [0.01, 0],
  ],
  "2A": [
    [0.11, 1],
    [0.89, 0],
  ],
  "2B": [
    [0.1, 5],
    [0.9, 0],
  ],
} as const satisfies Record<string, readonly (readonly [number, number])[]>;
export type AllaisLottery = keyof typeof ALLAIS;

/**
 * Expected utilities of the four lotteries with U(0) = 0, U(5M) = 1 and U(1M) = u1 (any utility function can be rescaled
 * to this). EU(1A) − EU(1B) and EU(2A) − EU(2B) both equal 0.11·u1 − 0.10, so an expected-utility maximiser picks A in both
 * pairs or B in both: never 1A with 2B.
 */
export function allaisChoices(u1: number): { eu: Record<AllaisLottery, number>; diff1: number; diff2: number; first: "1A" | "1B" | "tie"; second: "2A" | "2B" | "tie" } {
  const U = (m: number) => (m === 0 ? 0 : m === 5 ? 1 : u1);
  const eu = Object.fromEntries(Object.entries(ALLAIS).map(([k, l]) => [k, l.reduce((s, [p, m]) => s + p * U(m), 0)])) as Record<AllaisLottery, number>;
  const diff1 = eu["1A"] - eu["1B"],
    diff2 = eu["2A"] - eu["2B"];
  const pick = <A extends string, B extends string>(d: number, a: A, b: B) => (Math.abs(d) < 1e-12 ? "tie" : d > 0 ? a : b);
  return { eu, diff1, diff2, first: pick(diff1, "1A", "1B"), second: pick(diff2, "2A", "2B") };
}
