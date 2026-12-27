import { mulberry32 } from "../random/rng";

/**
 * Scoring rules for a forecast q of a binary event (y = 1 if it happens, 0 if not).
 * A forecaster who believes P(y = 1) = p and reports q expects  E[S] = p·S(q, 1) + (1 − p)·S(q, 0).
 * A rule is proper if q = p maximises that expectation, and strictly proper if it is the only maximiser.
 *   logarithmic  S(q, 1) = ln q,          S(q, 0) = ln(1 − q)          strictly proper
 *   quadratic    S(q, y) = 1 − (y − q)²   (one minus the Brier loss)   strictly proper
 *   linear       S(q, 1) = q,             S(q, 0) = 1 − q              not proper: rewards reporting 0 or 1
 *   spherical    S(q, y) = q_y / √(q² + (1 − q)²)                       strictly proper
 */

export type RuleKey = "log" | "quadratic" | "linear" | "spherical";
export const RULE_KEYS: RuleKey[] = ["log", "quadratic", "linear", "spherical"];

export function score(rule: RuleKey, q: number, y: 0 | 1): number {
  const qy = y === 1 ? q : 1 - q;
  switch (rule) {
    case "log":
      return Math.log(qy);
    case "quadratic":
      return 1 - (y - q) * (y - q);
    case "linear":
      return qy;
    case "spherical":
      return qy / Math.sqrt(q * q + (1 - q) * (1 - q));
  }
}

/** Expected score of reporting q under belief p; terms with zero probability count as 0 (so ln 0 never multiplies 0). */
export function expectedScore(rule: RuleKey, p: number, q: number): number {
  const a = p > 0 ? p * score(rule, q, 1) : 0;
  const b = p < 1 ? (1 - p) * score(rule, q, 0) : 0;
  return a + b;
}

/** The reports 0, 1/N, …, 1 searched for the best expected score. */
export const REPORT_GRID = 1000;

export interface BestReport {
  /** the best reports on the grid (ties within 1e-12 all listed, first and last kept) */
  first: number;
  last: number;
  best: number;
  /** expected score of reporting the belief itself */
  truthful: number;
  /** best − truthful ≥ 0 */
  lossFromTruth: number;
}

export function bestReport(rule: RuleKey, p: number, n = REPORT_GRID): BestReport {
  let best = -Infinity;
  let first = 0;
  let last = 0;
  for (let i = 0; i <= n; i++) {
    const q = i / n;
    const e = expectedScore(rule, p, q);
    if (e > best + 1e-12) {
      best = e;
      first = q;
      last = q;
    } else if (Math.abs(e - best) <= 1e-12) last = q;
  }
  const truthful = expectedScore(rule, p, p);
  return { first, last, best, truthful, lossFromTruth: Math.max(0, best - truthful) };
}

/** Expected regret of reporting q: the best expected score minus that of q (Infinity where the log rule is −∞). */
export function regret(rule: RuleKey, p: number, q: number): number {
  return bestReport(rule, p).best - expectedScore(rule, p, q);
}

export const SCORE_BELIEFS = [0.5, 0.6, 0.7, 0.8, 0.9, 0.95] as const;

export interface ScoreRow {
  p: number;
  rule: RuleKey;
  first: number;
  last: number;
  lossFromTruth: number;
  /** expected score loss of reporting 1 instead of the best report */
  lossFromCertainty: number;
}

export function scoreTable(): ScoreRow[] {
  return SCORE_BELIEFS.flatMap((p) =>
    RULE_KEYS.map((rule) => {
      const b = bestReport(rule, p);
      return { p, rule, first: b.first, last: b.last, lossFromTruth: b.lossFromTruth, lossFromCertainty: b.best - expectedScore(rule, p, 1) };
    }),
  );
}

/* ---------------- Scoring many forecasts ---------------- */


export type ForecasterKey = "honest" | "sharpened" | "extreme" | "hedged";
export const FORECASTER_KEYS: ForecasterKey[] = ["honest", "sharpened", "extreme", "hedged"];

/** What each forecaster reports when the true probability is π. */
export function report(f: ForecasterKey, pi: number): number {
  switch (f) {
    case "honest":
      return pi;
    case "sharpened": {
      const a = pi * pi * pi,
        b = (1 - pi) * (1 - pi) * (1 - pi);
      return a / (a + b);
    }
    case "extreme":
      return pi > 0.5 ? 1 : pi < 0.5 ? 0 : 0.5;
    case "hedged":
      return 0.5 + (pi - 0.5) / 2;
  }
}

export const FORECAST_SEED = 19000;

/** n events with π uniform on [0.05, 0.95] and seeded outcomes. */
export function forecastEvents(seed: number, n: number): { pi: number; y: 0 | 1 }[] {
  const rng = mulberry32(seed);
  return Array.from({ length: n }, () => {
    const pi = 0.05 + 0.9 * rng();
    return { pi, y: rng() < pi ? 1 : 0 };
  });
}

/** Mean score of each forecaster under one rule on the same events. */
export function meanScores(rule: RuleKey, events: { pi: number; y: 0 | 1 }[]): Record<ForecasterKey, number> {
  return Object.fromEntries(FORECASTER_KEYS.map((f) => [f, events.reduce((s, e) => s + score(rule, report(f, e.pi), e.y), 0) / events.length])) as Record<ForecasterKey, number>;
}

/** Exact expected score per event of each forecaster (π uniform on [0.05, 0.95]), by the midpoint rule on 9000 slices. */
export function expectedMeanScores(rule: RuleKey): Record<ForecasterKey, number> {
  const N = 9000;
  return Object.fromEntries(
    FORECASTER_KEYS.map((f) => {
      let s = 0;
      for (let i = 0; i < N; i++) {
        const pi = 0.05 + (0.9 * (i + 0.5)) / N;
        s += expectedScore(rule, pi, report(f, pi));
      }
      return [f, s / N];
    }),
  ) as Record<ForecasterKey, number>;
}

/** Over `runs` seeded runs of n events, how often the honest forecaster's mean score beats each other forecaster's. */
export function honestWins(rule: RuleKey, runs: number, n: number): Record<ForecasterKey, number> {
  const wins: Record<ForecasterKey, number> = { honest: 0, sharpened: 0, extreme: 0, hedged: 0 };
  for (let s = 1; s <= runs; s++) {
    const m = meanScores(rule, forecastEvents(FORECAST_SEED + s, n));
    for (const f of FORECASTER_KEYS) if (f !== "honest" && m.honest > m[f]) wins[f]++;
  }
  return wins;
}
