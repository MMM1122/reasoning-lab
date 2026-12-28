import { mulberry32 } from "@/lib/random/rng";

/** ln Γ(x) for x > 0 (Lanczos approximation, about 15 significant digits). */
function lnGamma(x: number): number {
  const g = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lnGamma(1 - x);
  const y = x - 1;
  let a = 0.99999999999980993;
  for (let i = 0; i < g.length; i++) a += g[i] / (y + i + 1);
  const t = y + g.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (y + 0.5) * Math.log(t) - t + Math.log(a);
}

/** The regularized upper incomplete gamma function Q(a, x): a series below a + 1, a continued fraction above. */
function gammaQ(a: number, x: number): number {
  if (x <= 0) return 1;
  const lead = -x + a * Math.log(x) - lnGamma(a);
  if (x < a + 1) {
    let term = 1 / a;
    let total = term;
    for (let n = 1; n < 500; n++) {
      term *= x / (a + n);
      total += term;
      if (Math.abs(term) < Math.abs(total) * 1e-15) break;
    }
    return Math.max(0, 1 - total * Math.exp(lead));
  }
  const tiny = 1e-300;
  let b = x + 1 - a;
  let c = 1 / tiny;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 500; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < tiny) d = tiny;
    c = b + an / c;
    if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-15) break;
  }
  return Math.exp(lead) * h;
}

/** P(χ² with df degrees of freedom ≥ x). */
export const chiSquareTail = (x: number, df: number) => gammaQ(df / 2, x / 2);

const lnChoose = (n: number, k: number) => lnGamma(n + 1) - lnGamma(k + 1) - lnGamma(n - k + 1);

export interface Heterogeneity {
  /** groups with at least one decisive tower (the others carry no information and are left out) */
  groups: number;
  won: number;
  lost: number;
  /** Pearson's χ² for "every group has the same share won", and its degrees of freedom */
  chi2: number;
  df: number;
  /** the χ² approximation to the p-value (rough when counts are small) */
  pApprox: number;
  /** the exact conditional p-value: over every way of dealing the same total wins to groups of the same sizes, the share of deals with a χ² at least as large */
  pExact: number;
}

/** Pearson's χ² for "every group has the same share won", over the groups with at least one decisive tower (0 when every tower went one way). */
export function pearsonChi2(rows: [number, number][]): number {
  const used = rows.filter(([w, l]) => w + l > 0);
  const won = used.reduce((a, [w]) => a + w, 0);
  const total = used.reduce((a, [w, l]) => a + w + l, 0);
  if (won === 0 || won === total) return 0;
  const share = won / total;
  return used.reduce((a, [w, l]) => a + (w - (w + l) * share) ** 2 / ((w + l) * share * (1 - share)), 0);
}

/**
 * Do several groups of decisive towers (won, lost) share one win rate? Pearson's χ² test of homogeneity, with the exact
 * conditional p-value found by listing every table with the same group sizes and the same total wins (each weighted by its
 * multivariate hypergeometric probability), as in Fisher's exact test.
 */
export function heterogeneity(rows: [number, number][]): Heterogeneity {
  const used = rows.filter(([w, l]) => w + l > 0);
  const ns = used.map(([w, l]) => w + l);
  const won = used.reduce((a, [w]) => a + w, 0);
  const total = ns.reduce((a, b) => a + b, 0);
  const lost = total - won;
  const df = Math.max(0, used.length - 1);
  if (df === 0 || won === 0 || lost === 0) return { groups: used.length, won, lost, chi2: 0, df, pApprox: 1, pExact: 1 };
  const share = won / total;
  const part = (w: number, n: number) => (w - n * share) ** 2 / (n * share * (1 - share));
  const chi2 = used.reduce((a, [w], i) => a + part(w, ns[i]), 0);
  const lnAll = lnChoose(total, won);
  const lnC = ns.map((n) => Array.from({ length: n + 1 }, (_, k) => lnChoose(n, k)));
  const after = ns.map((_, i) => ns.slice(i + 1).reduce((a, b) => a + b, 0));
  const cut = chi2 - 1e-9;
  let p = 0;
  const walk = (i: number, left: number, stat: number, ln: number) => {
    const n = ns[i];
    if (i === ns.length - 1) {
      const s = stat + part(left, n);
      if (s >= cut) p += Math.exp(ln + lnC[i][left] - lnAll);
      return;
    }
    const lo = Math.max(0, left - after[i]);
    const hi = Math.min(n, left);
    for (let w = lo; w <= hi; w++) walk(i + 1, left - w, stat + part(w, n), ln + lnC[i][w]);
  };
  walk(0, won, 0, 0);
  return { groups: used.length, won, lost, chi2, df, pApprox: chiSquareTail(chi2, df), pExact: Math.min(1, p) };
}

/** The gaps the power check simulates, its number of simulated sets and its seed. */
export const POWER_GAPS = [0, 0.1, 0.2, 0.3];
export const POWER_SIMS = 1000;
export const POWER_SEED = 83;

export interface HomogeneityPowerRow {
  gap: number;
  /** the two true shares: every other group (first, third, …) at the lower one, the rest at the higher one */
  low: number;
  high: number;
  sims: number;
  /** simulated sets where the exact homogeneity test gave p < 0.05 */
  detected: number;
  power: number;
}

/**
 * How often would the exact homogeneity test notice a real difference? Seeded simulation: groups of the given sizes
 * (decisive towers per group), alternating between true shares base − gap/2 and base + gap/2, each tower a win with its
 * group's share. A gap of 0 gives the test's false-alarm rate, at most 5% because the exact test is conservative.
 */
export function homogeneityPower(sizes: number[], base: number, gaps = POWER_GAPS, sims = POWER_SIMS, seed = POWER_SEED, onProgress?: (done: number, total: number) => void): HomogeneityPowerRow[] {
  const total = gaps.length * sims;
  let done = 0;
  return gaps.map((gap) => {
    const rng = mulberry32(seed);
    const low = Math.max(0, base - gap / 2);
    const high = Math.min(1, base + gap / 2);
    let detected = 0;
    for (let s = 0; s < sims; s++) {
      const rows = sizes.map((n, i): [number, number] => {
        const p = i % 2 === 0 ? low : high;
        let w = 0;
        for (let k = 0; k < n; k++) if (rng() < p) w++;
        return [w, n - w];
      });
      if (heterogeneity(rows).pExact < 0.05) detected++;
      if (++done % 50 === 0 || done === total) onProgress?.(done, total);
    }
    return { gap, low, high, sims, detected, power: detected / sims };
  });
}

/** The gaps the bound scans (0 to 0.4 in steps of 0.02) and its seed. */
export const BOUND_GAPS = Array.from({ length: 21 }, (_, i) => Math.round(2 * i) / 100);
export const BOUND_SEED = 84;

export interface GapBound {
  /** per gap: simulated sets whose χ² came out no larger than the observed one */
  rows: { gap: number; atMost: number; sims: number; share: number }[];
  /** the smallest scanned gap at which fewer than 5% of sets came out as close to agreement as the data: that gap and larger ones are ruled out at 95% (under the assumed pattern) */
  bound: number | null;
}

/**
 * How large a gap between groups can the data rule out? Invert the agreement check: for each true gap (groups alternating
 * between base − gap/2 and base + gap/2, as in homogeneityPower), simulate sets of groups of the given sizes and count how
 * often their χ² is no larger than the observed one. Where that happens in under 5% of sets, data as close to agreement as
 * ours would be rare, so the gap is ruled out.
 */
export function gapBound(sizes: number[], base: number, observed: number, gaps = BOUND_GAPS, sims = POWER_SIMS, seed = BOUND_SEED, onProgress?: (done: number, total: number) => void): GapBound {
  return gapBoundFor(sizes, (gap) => sizes.map((_, i) => (i % 2 === 0 ? base - gap / 2 : base + gap / 2)), observed, gaps, sims, seed, onProgress);
}

/** The same inversion for any pattern of gaps: shares(gap) gives each group's true share (clamped to [0, 1]). */
export function gapBoundFor(sizes: number[], shares: (gap: number) => number[], observed: number, gaps = BOUND_GAPS, sims = POWER_SIMS, seed = BOUND_SEED, onProgress?: (done: number, total: number) => void): GapBound {
  const total = gaps.length * sims;
  let done = 0;
  const rows = gaps.map((gap) => {
    const rng = mulberry32(seed);
    const ps = shares(gap).map((p) => Math.min(1, Math.max(0, p)));
    let atMost = 0;
    for (let s = 0; s < sims; s++) {
      const rows: [number, number][] = sizes.map((n, i) => {
        let w = 0;
        for (let k = 0; k < n; k++) if (rng() < ps[i]) w++;
        return [w, n - w];
      });
      if (pearsonChi2(rows) <= observed + 1e-9) atMost++;
      if (++done % 500 === 0 || done === total) onProgress?.(done, total);
    }
    return { gap, atMost, sims, share: atMost / sims };
  });
  const hit = rows.find((r) => r.share < 0.05);
  return { rows, bound: hit ? hit.gap : null };
}

export type GapPattern = "split" | "oneOff" | "trend";
export interface PatternBound {
  pattern: GapPattern;
  /** the smallest gap ruled out wherever the pattern can sit (for one-off: whichever group is off; for a trend: rising or falling), or null */
  bound: number | null;
  /** the placements tried and each one's bound */
  cases: { label: string; bound: number | null }[];
}

/**
 * Gap bounds under three patterns of difference between groups: three-and-three (split), one group lower by the gap than
 * the others (oneOff, tried at each group in turn), and a straight-line trend in a covariate such as tower size (trend,
 * from base − gap/2 at the smallest value to base + gap/2 at the largest, rising and falling). A gap counts as ruled out
 * under a pattern only if it is ruled out in every placement, so each pattern's bound is the largest of its cases.
 */
export function patternBounds(groups: { won: number; lost: number; x: number }[], sims = POWER_SIMS, seed = BOUND_SEED, only?: GapPattern): PatternBound[] {
  const sizes = groups.map((g) => g.won + g.lost);
  const base = groups.reduce((a, g) => a + g.won, 0) / sizes.reduce((a, b) => a + b, 0);
  const observed = pearsonChi2(groups.map((g) => [g.won, g.lost]));
  const worst = (xs: (number | null)[]) => (xs.some((x) => x === null) ? null : Math.max(...(xs as number[])));
  const run = (shares: (gap: number) => number[]) => gapBoundFor(sizes, shares, observed, BOUND_GAPS, sims, seed).bound;
  const out: PatternBound[] = [];
  const want = (p: GapPattern) => only === undefined || only === p;
  if (want("split")) {
    const split = [{ label: "1st, 3rd, 5th low", bound: run((gap) => sizes.map((_, i) => (i % 2 === 0 ? base - gap / 2 : base + gap / 2))) }];
    out.push({ pattern: "split", bound: worst(split.map((c) => c.bound)), cases: split });
  }
  if (want("oneOff")) {
    const oneOff = groups.map((_, k) => ({ label: `group ${k + 1} low`, bound: run((gap) => sizes.map((_, i) => (i === k ? base - gap : base))) }));
    out.push({ pattern: "oneOff", bound: worst(oneOff.map((c) => c.bound)), cases: oneOff });
  }
  const lo = Math.min(...groups.map((g) => g.x));
  const hi = Math.max(...groups.map((g) => g.x));
  const slope = (sign: number) => (gap: number) => groups.map((g) => base + sign * gap * (hi === lo ? 0 : (g.x - (lo + hi) / 2) / (hi - lo)));
  if (want("trend")) {
    const trend = [
      { label: "rising", bound: run(slope(1)) },
      { label: "falling", bound: run(slope(-1)) },
    ];
    out.push({ pattern: "trend", bound: worst(trend.map((c) => c.bound)), cases: trend });
  }
  return out;
}
