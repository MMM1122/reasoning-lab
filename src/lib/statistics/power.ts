/** Power and sample-size calculations, kept free of the algorithm modules so any page can use them. */

/** Two-sided exact sign test: the chance of a split at least this uneven between a and b if each were equally likely. */
export function signTestP(a: number, b: number): number {
  const n = a + b;
  if (n === 0) return 1;
  const k = Math.max(a, b);
  let tail = 0;
  // P(X ≥ k) for X ~ Binomial(n, 1/2), summed in log space for stability
  const logC = (m: number, r: number) => {
    let s = 0;
    for (let i = 1; i <= r; i++) s += Math.log(m - r + i) - Math.log(i);
    return s;
  };
  for (let x = k; x <= n; x++) tail += Math.exp(logC(n, x) - n * Math.LN2);
  return Math.min(1, 2 * tail);
}

/**
 * Power of the paired sign test used by the meta lab's selection tests. Each test instance is, independently, a rescue (only the new rule
 * solves it) with probability `rescue`, a loss with probability `loss`, and a tie otherwise. The test "detects" the
 * effect when rescues outnumber losses and the two-sided sign test on the discordant pairs gives p < alpha.
 * Computed exactly: the number of discordant pairs D is Binomial(n, rescue + loss), and given D the rescues are
 * Binomial(D, rescue / (rescue + loss)).
 */
const LN_FACT: number[] = [0];
export function lnFactorial(m: number): number {
  for (let i = LN_FACT.length; i <= m; i++) LN_FACT.push(LN_FACT[i - 1] + Math.log(i));
  return LN_FACT[m];
}
const CRIT = new Map<number, number[]>();
/** The smallest rescue count the two-sided sign test calls clear (p < alpha) with d discordant pairs; d + 1 if none. */
function signTestCritical(d: number, alpha: number): number {
  let table = CRIT.get(alpha);
  if (!table) CRIT.set(alpha, (table = []));
  if (table[d] === undefined) {
    // walk down from k = d while the two-sided tail 2·P(X ≥ k) stays below alpha (X ~ Binomial(d, 1/2))
    let tail = 0,
      k = d + 1;
    for (let a = d; a > d / 2; a--) {
      tail += Math.exp(lnFactorial(d) - lnFactorial(a) - lnFactorial(d - a) - d * Math.LN2);
      if (2 * tail >= alpha) break;
      k = a;
    }
    table[d] = k;
  }
  return table[d];
}

export function signTestPower(n: number, rescue: number, loss: number, alpha = 0.05): number {
  const q = rescue + loss;
  if (q <= 0 || rescue <= 0) return 0;
  const pr = rescue / q;
  const lnC = (m: number, r: number) => lnFactorial(m) - lnFactorial(r) - lnFactorial(m - r);
  // count · log(probability), with 0 · log 0 = 0
  const term = (count: number, prob: number) => (count === 0 ? 0 : prob <= 0 ? -Infinity : count * Math.log(prob));
  let power = 0;
  for (let d = 1; d <= n; d++) {
    const lnPd = lnC(n, d) + term(d, q) + term(n - d, 1 - q);
    if (lnPd < -50) continue;
    const k = signTestCritical(d, alpha);
    if (k > d) continue;
    let tail = 0;
    for (let a = k; a <= d; a++) {
      const l = lnC(d, a) + term(a, pr) + term(d - a, 1 - pr);
      if (Number.isFinite(l)) tail += Math.exp(l);
    }
    power += Math.exp(lnPd) * tail;
  }
  return Math.min(1, power);
}

/**
 * The smallest number of test instances (searched in steps of `step`) at which the sign test reaches `target` power
 * and stays there for the next few steps (the power of a discrete test rises in a saw-tooth); null if not reached by
 * `maxN`.
 */
export function seedsForPower(rescue: number, loss: number, target = 0.8, alpha = 0.05, maxN = 4000, step = 10): number | null {
  if (rescue <= loss) return null;
  for (let n = step; n <= maxN; n += step) {
    if (signTestPower(n, rescue, loss, alpha) < target) continue;
    if ([1, 2, 3].every((j) => signTestPower(n + j * step, rescue, loss, alpha) >= target)) return n;
  }
  return null;
}

/** Instances a two-sided 5% test of a mean log ratio needs for 80% power (normal approximation), at least 10. */
export function ratioTestSize(meanLog: number, sdLog: number, cap = 400, target = 0.8): number {
  if (meanLog === 0) return cap;
  // z for the target power: 0.841621 at the usual 80%, kept exact there so older plans size as before
  const zb = target === 0.8 ? 0.841621 : normalQuantile(target);
  return Math.min(cap, Math.max(10, Math.ceil((((1.959964 + zb) * sdLog) / Math.abs(meanLog)) ** 2)));
}

/**
 * The standard normal quantile Φ⁻¹(p) for 0 < p < 1, by Acklam's rational approximation (relative error below
 * 1.2 × 10⁻⁹), used to size ratio tests for planned powers other than 80%.
 */
export function normalQuantile(p: number): number {
  if (!(p > 0 && p < 1)) return NaN;
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  if (p < lo) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - lo) return -normalQuantile(1 - p);
  const q = p - 0.5,
    r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

export interface SequentialResult {
  decision: "effect" | "none" | "undecided";
  /** instances looked at when the test stopped (all of them when undecided) */
  stoppedAt: number;
  rescues: number;
  losses: number;
  llr: number;
}

/**
 * Wald's sequential probability ratio test on the discordant pairs of a paired comparison. H0: a discordant pair is
 * a rescue with probability 1/2; H1: with probability p1. After each instance the log likelihood ratio moves by
 * log(2·p1) for a rescue and log(2·(1 − p1)) for a loss (ties carry no information); the test stops for H1 when it
 * reaches log((1 − β)/α) and for H0 when it falls to log(β/(1 − α)). Wald's bounds keep the error rates near α and β
 * however early it stops, which is what looking at a fixed-n p-value after every instance does not do.
 */
export function sequentialSignTest(outcomes: readonly (1 | -1 | 0)[], p1: number, alpha = 0.05, beta = 0.2): SequentialResult {
  const up = Math.log((1 - beta) / alpha),
    down = Math.log(beta / (1 - alpha));
  const win = Math.log(2 * p1),
    lose = Math.log(2 * (1 - p1));
  let llr = 0,
    rescues = 0,
    losses = 0;
  for (let i = 0; i < outcomes.length; i++) {
    if (outcomes[i] === 1) {
      rescues++;
      llr += win;
    } else if (outcomes[i] === -1) {
      losses++;
      llr += lose;
    } else continue;
    if (llr >= up) return { decision: "effect", stoppedAt: i + 1, rescues, losses, llr };
    if (llr <= down) return { decision: "none", stoppedAt: i + 1, rescues, losses, llr };
  }
  return { decision: "undecided", stoppedAt: outcomes.length, rescues, losses, llr };
}

/** The first instance at which the fixed-n sign test, recomputed after every instance, says p < alpha with rescues ahead (null if never). */
export function peekingStop(outcomes: readonly (1 | -1 | 0)[], alpha = 0.05): number | null {
  let a = 0,
    b = 0;
  for (let i = 0; i < outcomes.length; i++) {
    if (outcomes[i] === 1) a++;
    else if (outcomes[i] === -1) b++;
    else continue;
    if (a > b && signTestP(a, b) < alpha) return i + 1;
  }
  return null;
}

/** Holm's step-down adjustment: the k-th smallest of m p-values is multiplied by m − k + 1, then made non-decreasing. */
export function holmAdjust(ps: readonly number[]): number[] {
  const order = ps.map((p, i) => ({ p, i })).sort((a, b) => a.p - b.p);
  const out = new Array<number>(ps.length);
  let run = 0;
  order.forEach(({ p, i }, k) => {
    run = Math.max(run, Math.min(1, p * (ps.length - k)));
    out[i] = run;
  });
  return out;
}

/** Standard normal cumulative distribution (Abramowitz–Stegun 7.1.26 erf approximation, error below 1.5e-7). */
export function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

const Z975 = 1.959964;

/** Margin tests on a ratio of costs (new / old): equivalence asks for the whole interval inside 1/(1+m)…1+m, non-inferiority only for its top below 1+m. */
export type MarginKind = "equivalence" | "noninferiority";

/**
 * Power of a 95% interval on n instances, for a true mean log ratio meanLog with per-instance SD sdLog (normal
 * approximation). Without a margin: the chance the interval excludes 1 on the side of meanLog. Equivalence: the chance
 * it lies inside ±ln(1+m), the two one-sided tests at 2.5% each. Non-inferiority: the chance its top lies below ln(1+m).
 */
export function ratioPower(meanLog: number, sdLog: number, n: number, margin?: number, kind: MarginKind = "equivalence"): number {
  if (n <= 0) return 0;
  if (sdLog <= 0) sdLog = 1e-9;
  const se = sdLog / Math.sqrt(n);
  if (margin === undefined) return normalCdf(Math.abs(meanLog) / se - Z975);
  const d = Math.log(1 + margin);
  if (kind === "noninferiority") return normalCdf((d - meanLog) / se - Z975);
  return Math.max(0, normalCdf((d - meanLog) / se - Z975) + normalCdf((d + meanLog) / se - Z975) - 1);
}

/**
 * Instances a margin test needs for 80% power, searched from 10 up to `cap` (the cap when it is not reached): an
 * equivalence test can only succeed when the true ratio lies inside the margin, so a pilot near the margin needs many.
 */
export function marginTestSize(meanLog: number, sdLog: number, margin: number, kind: MarginKind = "equivalence", cap = 400, target = 0.8): number {
  for (let n = 10; n <= cap; n++) if (ratioPower(meanLog, sdLog, n, margin, kind) >= target) return n;
  return cap;
}

/**
 * Power of Wald's sequential sign test truncated at maxN decisive instances, when a decisive instance is a win with
 * probability pTrue: the chance the log-likelihood ratio reaches the upper bound before it reaches the lower one or
 * the instances run out. Exact, by carrying the probability of every (wins, losses) count that is still running.
 */
export function sprtPower(p1: number, pTrue: number, maxN: number, alpha = 0.05, beta = 0.2): number {
  const up = Math.log((1 - beta) / alpha),
    down = Math.log(beta / (1 - alpha));
  const win = Math.log(2 * p1),
    lose = Math.log(2 * (1 - p1));
  let mass = [1]; // mass[w]: probability of w wins after k decisive instances, still running
  let power = 0;
  for (let k = 1; k <= maxN; k++) {
    const next = new Array<number>(k + 1).fill(0);
    for (let w = 0; w < mass.length; w++) {
      if (!mass[w]) continue;
      next[w + 1] += mass[w] * pTrue;
      next[w] += mass[w] * (1 - pTrue);
    }
    for (let w = 0; w <= k; w++) {
      const llr = w * win + (k - w) * lose;
      if (llr >= up - 1e-12) (power += next[w]), (next[w] = 0);
      else if (llr <= down + 1e-12) next[w] = 0;
    }
    mass = next;
  }
  return Math.min(1, power);
}

/** ln Γ(x) for x > 0 (Lanczos, g = 7, n = 9): about 15 significant digits. */
export function lnGamma(x: number): number {
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lnGamma(1 - x);
  x -= 1;
  let s = c[0];
  for (let i = 1; i < 9; i++) s += c[i] / (x + i);
  const t = x + 7.5;
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(s);
}

/**
 * The regularized incomplete beta function I_x(a, b): the CDF of a Beta(a, b) distribution at x. Continued fraction
 * (modified Lentz), using the symmetry I_x(a, b) = 1 − I_{1−x}(b, a) where the fraction converges faster.
 */
export function betaCdf(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  if (x > (a + 1) / (a + b + 2)) return 1 - betaCdf(1 - x, b, a);
  const front = Math.exp(a * Math.log(x) + b * Math.log(1 - x) - (lnGamma(a) + lnGamma(b) - lnGamma(a + b))) / a;
  const tiny = 1e-300;
  let f = 1,
    c = 1,
    d = 0;
  for (let i = 0; i <= 400; i++) {
    const m = Math.floor(i / 2);
    const num = i === 0 ? 1 : i % 2 === 0 ? (m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m)) : -((a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1));
    d = 1 + num * d;
    d = Math.abs(d) < tiny ? tiny : d;
    d = 1 / d;
    c = 1 + num / c;
    c = Math.abs(c) < tiny ? tiny : c;
    const cd = c * d;
    f *= cd;
    if (Math.abs(1 - cd) < 1e-14) break;
  }
  return front * (f - 1);
}

/** The p-quantile of a Beta(a, b) distribution, by bisection on betaCdf (to about 1e-12). */
export function betaQuantile(p: number, a: number, b: number): number {
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (betaCdf(mid, a, b) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export interface SprtOperating {
  /** chance the test stops for an effect, stops for no effect, or runs out of instances undecided */
  effect: number;
  none: number;
  undecided: number;
  /** expected decisive instances looked at before it stops (or runs out) */
  expected: number;
}

/**
 * The operating characteristics of Wald's sequential sign test truncated at maxN decisive instances, exactly: the
 * same bookkeeping as sprtPower, but keeping the chance of each way it can end and the expected number of decisive
 * instances it looks at (the sum over k of the chance it is still running after k).
 */
export function sprtOperating(p1: number, pTrue: number, maxN: number, alpha = 0.05, beta = 0.2): SprtOperating {
  const up = Math.log((1 - beta) / alpha),
    down = Math.log(beta / (1 - alpha));
  const win = Math.log(2 * p1),
    lose = Math.log(2 * (1 - p1));
  let mass = [1];
  let effect = 0,
    none = 0,
    expected = 0;
  for (let k = 1; k <= maxN; k++) {
    expected += mass.reduce((s, m) => s + m, 0);
    const next = new Array<number>(k + 1).fill(0);
    for (let w = 0; w < mass.length; w++) {
      if (!mass[w]) continue;
      next[w + 1] += mass[w] * pTrue;
      next[w] += mass[w] * (1 - pTrue);
    }
    for (let w = 0; w <= k; w++) {
      const llr = w * win + (k - w) * lose;
      if (llr >= up - 1e-12) (effect += next[w]), (next[w] = 0);
      else if (llr <= down + 1e-12) (none += next[w]), (next[w] = 0);
    }
    mass = next;
  }
  const undecided = mass.reduce((s, m) => s + m, 0);
  return { effect, none, undecided, expected };
}
