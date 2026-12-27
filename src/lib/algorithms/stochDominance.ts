/**
 * Stochastic dominance between two lotteries over money (finite outcomes).
 * - A dominates B to first order when F_A(x) ≤ F_B(x) at every x (A is never more likely to fall at or below any
 *   amount) and somewhere strictly. Then every increasing utility gives A at least the expected utility of B.
 * - A dominates B to second order when G_A(x) ≤ G_B(x) at every x, where G(x) = ∫_{−∞}^x F(t) dt, and somewhere
 *   strictly. Then every increasing concave (risk-averse or neutral) utility prefers A at least weakly.
 * Both CDFs are step functions, so F only needs checking at the outcomes and G (piecewise linear) at the outcomes too.
 */

export interface Lottery {
  /** outcomes ascending, distinct */
  x: number[];
  p: number[];
}

export function makeLottery(pairs: [number, number][]): Lottery {
  const m = new Map<number, number>();
  for (const [x, p] of pairs) if (p > 0) m.set(x, (m.get(x) ?? 0) + p);
  const x = [...m.keys()].sort((a, b) => a - b);
  const total = x.reduce((a, v) => a + m.get(v)!, 0);
  return { x, p: x.map((v) => m.get(v)! / total) };
}

/** Parse "value:prob value:prob …"; probabilities must be positive and add to 1 (within 0.001). */
export function parseLottery(text: string): Lottery | { error: "format" | "prob" | "sum" | "empty" | "many" } {
  const tok = text.trim().split(/[\s,;]+/).filter(Boolean);
  if (!tok.length) return { error: "empty" };
  if (tok.length > 12) return { error: "many" };
  const pairs: [number, number][] = [];
  for (const t of tok) {
    const m = /^(-?\d+(?:\.\d+)?):(\d*\.?\d+)$/.exec(t);
    if (!m) return { error: "format" };
    const p = Number(m[2]);
    if (!(p > 0 && p <= 1)) return { error: "prob" };
    pairs.push([Number(m[1]), p]);
  }
  const sum = pairs.reduce((a, [, p]) => a + p, 0);
  if (Math.abs(sum - 1) > 0.001) return { error: "sum" };
  return makeLottery(pairs);
}

export const mean = (l: Lottery) => l.x.reduce((a, v, i) => a + v * l.p[i], 0);
export const expectedUtility = (l: Lottery, u: (x: number) => number) => l.x.reduce((a, v, i) => a + u(v) * l.p[i], 0);

/** F(t) = P(X ≤ t). */
export function cdf(l: Lottery, t: number): number {
  let s = 0;
  for (let i = 0; i < l.x.length; i++) if (l.x[i] <= t + 1e-12) s += l.p[i];
  return Math.min(1, s);
}
/** G(t) = ∫_{−∞}^t F(s) ds = E[max(t − X, 0)]. */
export function integratedCdf(l: Lottery, t: number): number {
  return l.x.reduce((a, v, i) => a + Math.max(t - v, 0) * l.p[i], 0);
}

export const support = (a: Lottery, b: Lottery) => [...new Set([...a.x, ...b.x])].sort((u, v) => u - v);

const EPS = 1e-12;

export type Order = "first" | "second" | null;
export interface Comparison {
  points: number[];
  /** A over B */
  aOverB: Order;
  bOverA: Order;
  /** the amount where F_A − F_B is largest (> 0 means some threshold utility prefers B), and that gap */
  worstFirst: { t: number; gap: number };
  /** the amount where G_A − G_B is largest (> 0 means the concave utility min(x, t) prefers B), and that gap */
  worstSecond: { t: number; gap: number };
  identical: boolean;
}

function orderOf(a: Lottery, b: Lottery, points: number[]): Order {
  const f = points.map((t) => cdf(a, t) - cdf(b, t));
  const g = points.map((t) => integratedCdf(a, t) - integratedCdf(b, t));
  if (f.every((d) => d <= EPS) && f.some((d) => d < -EPS)) return "first";
  if (g.every((d) => d <= EPS) && g.some((d) => d < -EPS)) return "second";
  return null;
}

export function compare(a: Lottery, b: Lottery): Comparison {
  const points = support(a, b);
  const worst = (fn: (t: number) => number) =>
    points.reduce((best, t) => {
      const gap = fn(t);
      return gap > best.gap + EPS ? { t, gap } : best;
    }, { t: points[0], gap: fn(points[0]) });
  const identical = points.every((t) => Math.abs(cdf(a, t) - cdf(b, t)) <= EPS);
  return {
    points,
    aOverB: orderOf(a, b, points),
    bOverA: orderOf(b, a, points),
    worstFirst: worst((t) => cdf(a, t) - cdf(b, t)),
    worstSecond: worst((t) => integratedCdf(a, t) - integratedCdf(b, t)),
    identical,
  };
}

/** Certainty equivalent under constant absolute risk aversion r (r > 0 averse, r < 0 seeking, 0 neutral). */
export function certaintyEquivalent(l: Lottery, r: number): number {
  if (Math.abs(r) < 1e-12) return mean(l);
  // shift by the smallest outcome for numerical safety: CE is translation-equivariant
  const lo = r > 0 ? l.x[0] : l.x[l.x.length - 1];
  const m = l.x.reduce((acc, v, i) => acc + l.p[i] * Math.exp(-r * (v - lo)), 0);
  return lo - Math.log(m) / r;
}

/**
 * The risk-aversion coefficient where the two certainty equivalents cross, searched on (rLo, rHi) by bisection on a
 * grid-bracketed sign change; null when they do not cross there.
 */
export function crossingR(a: Lottery, b: Lottery, rLo = 0.0005, rHi = 0.5): number | null {
  const d = (r: number) => certaintyEquivalent(a, r) - certaintyEquivalent(b, r);
  const grid = Array.from({ length: 200 }, (_, i) => rLo * Math.pow(rHi / rLo, i / 199));
  for (let i = 1; i < grid.length; i++) {
    let lo = grid[i - 1];
    let hi = grid[i];
    if (Math.sign(d(lo)) === Math.sign(d(hi)) || d(lo) === 0) continue;
    for (let k = 0; k < 100; k++) {
      const mid = (lo + hi) / 2;
      if (Math.sign(d(mid)) === Math.sign(d(lo))) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }
  return null;
}

export const SD_PRESETS: { key: string; en: string; zh: string; a: string; b: string }[] = [
  { key: "odds", en: "better odds", zh: "更好的胜率", a: "0:0.2 100:0.8", b: "0:0.4 100:0.6" },
  { key: "spread", en: "the same mean, spread out", zh: "均值相同，更分散", a: "50:1", b: "0:0.5 100:0.5" },
  { key: "sure40", en: "a smaller sure thing", zh: "更少但确定", a: "40:1", b: "0:0.5 100:0.5" },
  { key: "floor", en: "a floor against a long shot", zh: "保底对比冷门", a: "30:0.5 60:0.5", b: "0:0.6 150:0.4" },
  { key: "shifted", en: "every amount raised", zh: "每个数额都提高", a: "20:0.3 60:0.5 110:0.2", b: "10:0.3 50:0.5 100:0.2" },
];

export const SD_RS = [-0.05, -0.02, 0, 0.01, 0.02, 0.05, 0.1];

export interface SdRow {
  key: string;
  meanA: number;
  meanB: number;
  aOverB: Order;
  bOverA: Order;
  /** CE_A − CE_B at each r in SD_RS */
  ceGap: number[];
  crossing: number | null;
}
export function sdTable(): SdRow[] {
  return SD_PRESETS.map((pr) => {
    const a = parseLottery(pr.a) as Lottery;
    const b = parseLottery(pr.b) as Lottery;
    const c = compare(a, b);
    return { key: pr.key, meanA: mean(a), meanB: mean(b), aOverB: c.aOverB, bOverA: c.bOverA, ceGap: SD_RS.map((r) => certaintyEquivalent(a, r) - certaintyEquivalent(b, r)), crossing: crossingR(a, b) };
  });
}
