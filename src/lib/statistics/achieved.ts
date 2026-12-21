import { mulberry32 } from "@/lib/random/rng";
import { betaQuantile, lnFactorial, seedsForPower, sequentialSignTest, signTestP, signTestPower, sprtOperating, sprtPower, type SprtOperating } from "@/lib/statistics/power";
import { achievedPower, type AchievedPower } from "@/lib/statistics/reestimateSim";
import { planPower, ratioTestPlan, type PreregPlan } from "@/lib/persistence/prereg";

/**
 * Achieved power for sign-test plans, by simulation: take the pilot's per-instance win and loss rates as the truth,
 * draw fresh pilots of `pilotN` instances, size each test as the calculator does (80% power, exact sign test), run it
 * on fresh instances, and count a pass when p < alpha with more wins than losses. A pilot that shows no edge, or asks
 * for more than 4,000 instances, runs no test. Sizes are cached by pilot counts, which repeat often.
 */
export function signAchievedPower(rescue: number, loss: number, pilotN: number, studies = 1000, seed = 49, alpha = 0.05, target = 0.8): AchievedPower {
  const rng = mulberry32(seed);
  const sizes = new Map<string, number | null>();
  const draw = () => {
    const u = rng();
    return u < rescue ? 1 : u < rescue + loss ? -1 : 0;
  };
  let tested = 0,
    passes = 0;
  for (let k = 0; k < studies; k++) {
    let w = 0,
      l = 0;
    for (let i = 0; i < pilotN; i++) {
      const o = draw();
      if (o === 1) w++;
      else if (o === -1) l++;
    }
    const key = `${w}|${l}`;
    if (!sizes.has(key)) sizes.set(key, seedsForPower(w / pilotN, l / pilotN, target, alpha));
    const n = sizes.get(key)!;
    if (n === null) continue;
    tested++;
    let a = 0,
      b = 0;
    for (let i = 0; i < n; i++) {
      const o = draw();
      if (o === 1) a++;
      else if (o === -1) b++;
    }
    if (a > b && signTestP(a, b) < alpha) passes++;
  }
  return { studies, pilotN, testedShare: tested / studies, fixed: passes / studies, adjusted: passes / studies };
}

/**
 * Achieved power for a sequential sign test whose planned win share came from a pilot of `pilotN` decisive instances,
 * computed exactly: the pilot's wins are Binomial(pilotN, p1); a pilot share above 1/2 plans an SPRT for that share
 * (kept within 0.51–0.99, as the calculator allows), and its chance of stopping for an effect within maxN decisive
 * instances is taken under the true share p1. A pilot at or below 1/2 runs no test.
 */
export function sprtAchievedPower(p1: number, maxN: number, pilotN: number, alpha = 0.05, beta = 0.2): AchievedPower {
  let tested = 0,
    pass = 0;
  for (let k = 0; k <= pilotN; k++) {
    const prob = Math.exp(lnFactorial(pilotN) - lnFactorial(k) - lnFactorial(pilotN - k) + (k ? k * Math.log(p1) : 0) + (pilotN - k ? (pilotN - k) * Math.log(1 - p1) : 0));
    const share = k / pilotN;
    if (share <= 0.5) continue;
    tested += prob;
    pass += prob * sprtPower(Math.min(0.99, Math.max(0.51, share)), p1, maxN, alpha, beta);
  }
  return { studies: 0, pilotN, testedShare: tested, fixed: pass, adjusted: pass };
}

const cache = new Map<string, AchievedPower | null>();

/**
 * The achieved power of a structured plan that records its pilot's size and effect: sign plans from their win and
 * loss rates, ratio plans from their mean and SD (with margin, cap and re-estimation), sequential plans from p1. Null
 * when the plan lacks what the simulation needs. Results are cached by the plan's fields, so a list of reports pays
 * for each plan once.
 */
export function planAchieved(plan: PreregPlan): AchievedPower | null {
  if (plan.pilotN === undefined) return null;
  const key = JSON.stringify(plan);
  if (cache.has(key)) return cache.get(key)!;
  let out: AchievedPower | null = null;
  if (plan.kind === "sign" && plan.rescue !== undefined && plan.loss !== undefined) out = signAchievedPower(plan.rescue, plan.loss, plan.pilotN, 1000, 49, plan.alpha, plan.target ?? 0.8);
  else if (plan.kind === "ratio" && plan.meanLog !== undefined && plan.sdLog !== undefined)
    out = achievedPower(plan.meanLog, plan.sdLog, plan.margin, plan.marginKind ?? "equivalence", plan.reestimate ? (plan.cap ?? 400) : 400, plan.pilotN, 2000, 48, plan.target ?? 0.8);
  else if (plan.kind === "sprt") out = sprtAchievedPower(plan.p1, plan.n, plan.pilotN, plan.alpha, plan.beta);
  cache.set(key, out);
  return out;
}

/** The pilot sizes the achieved-power curve tries, from a small pilot to a large one (drawn on a log scale). */
export const ACHIEVED_PILOTS = [30, 60, 90, 180, 360, 720, 1440];

export interface AchievedCurvePoint {
  pilotN: number;
  /** passes over every study (with re-estimation for a re-estimated ratio plan) */
  rate: number;
  testedShare: number;
}

export interface AchievedCurve {
  points: AchievedCurvePoint[];
  /** the smallest pilot tried whose achieved power reached the target, or null if none did */
  first: number | null;
  target: number;
  /** the plan's power if its pilot had measured the truth exactly: the value achieved power approaches as the pilot grows */
  ceiling: number | null;
  /** studies per point (0 for the exact sequential sum), for the Monte Carlo margin of the simulated kinds */
  studies: number;
}

/**
 * Achieved power at each pilot size, with the plan's own effect taken as the truth, and the smallest of those sizes
 * that reaches the target. The ceiling is the plan's planned power: a pilot that measured the truth exactly would plan
 * that very test, so achieved power climbs toward it as the pilot grows (with simulation noise for sign and ratio
 * plans) and can never be pushed far above it. A ceiling below the target means no pilot size can reach it, as when a
 * sequential plan's cap costs power.
 */
export function achievedCurve(plan: PreregPlan, pilots = ACHIEVED_PILOTS, target = 0.8, onProgress?: (done: number, total: number) => void): AchievedCurve | null {
  const points: AchievedCurvePoint[] = [];
  let studies = 0;
  for (const pilotN of pilots) {
    const a = planAchieved({ ...plan, pilotN });
    onProgress?.(points.length + 1, pilots.length);
    if (!a) return null;
    studies = a.studies;
    points.push({ pilotN, rate: plan.kind === "ratio" && plan.reestimate ? a.adjusted : a.fixed, testedShare: a.testedShare });
  }
  const hit = points.find((p) => p.rate >= target);
  return { points, first: hit ? hit.pilotN : null, target, ceiling: planPower(plan), studies };
}

/** The planned powers the calculator offers, and the search for the one whose achieved power reaches 80%. */
export const PLANNED_TARGETS = [0.8, 0.85, 0.9, 0.95];

/**
 * The same plan sized for another planned power, from the same pilot effect: a sign plan needs more instances, a ratio
 * plan too (up to its cap), and a sequential plan keeps its cap and lowers β to 1 − target. Null when the pilot shows
 * no edge or the plan lacks its pilot's effect. The target is recorded only when it is not the usual 80%.
 */
export function plannedFor(plan: PreregPlan, target: number): PreregPlan | null {
  const tag = target === 0.8 ? {} : { target };
  if (plan.kind === "sprt") return { ...plan, beta: Math.round(10000 * (1 - target)) / 10000 };
  const { target: _old, ...rest } = plan;
  void _old;
  if (plan.kind === "sign") {
    if (plan.rescue === undefined || plan.loss === undefined) return null;
    const n = seedsForPower(plan.rescue, plan.loss, target, plan.alpha);
    return n === null ? null : { ...rest, kind: "sign", n, ...tag };
  }
  if (plan.meanLog === undefined || plan.sdLog === undefined) return null;
  const n = ratioTestPlan(plan.meanLog, plan.sdLog, plan.margin, plan.marginKind ?? "equivalence", plan.cap ?? 400, target);
  return { ...rest, kind: "ratio", n, ...tag };
}

export interface TargetSearch {
  rows: TargetRow[];
  first: number | null;
}

export interface TargetRow {
  target: number;
  n: number | null;
  /** power at that size if the pilot's effect is exact */
  planned: number | null;
  /** achieved power from fresh pilots of the plan's size */
  achieved: number | null;
  /** the share of those fresh pilots that planned a test at all */
  testedShare: number | null;
}

/**
 * For each planned power, the size it asks for, its power if the pilot were exact, and its achieved power from fresh
 * pilots of the plan's own size; and the smallest planned power whose achieved power reaches 80% (null if none of
 * those offered does). Needs the plan's pilot size.
 */
export function targetSearch(plan: PreregPlan, targets = PLANNED_TARGETS, onProgress?: (done: number, total: number) => void): TargetSearch | null {
  if (plan.pilotN === undefined) return null;
  const rows = targets.map((target, i): TargetRow => {
    const p = plannedFor(plan, target);
    onProgress?.(i + 1, targets.length);
    if (!p) return { target, n: null, planned: null, achieved: null, testedShare: null };
    const a = planAchieved(p);
    return { target, n: p.n, planned: planPower(p), achieved: a ? (p.kind === "ratio" && p.reestimate ? a.adjusted : a.fixed) : null, testedShare: a ? a.testedShare : null };
  });
  const hit = rows.find((r) => r.achieved !== null && r.achieved >= 0.8);
  return { rows, first: hit ? hit.target : null };
}

/** A request for the achieved-power worker: the curve over pilot sizes, or the search over planned powers. */
export type AchievedJob = { kind: "curve"; plan: PreregPlan } | { kind: "targets"; plan: PreregPlan } | { kind: "single"; plan: PreregPlan };
export type AchievedJobResult = { kind: "curve"; curve: AchievedCurve | null } | { kind: "targets"; search: TargetSearch | null } | { kind: "single"; achieved: AchievedPower | null };

export function runAchievedJob(job: AchievedJob, onProgress?: (done: number, total: number) => void): AchievedJobResult {
  if (job.kind === "single") return { kind: "single", achieved: planAchieved(job.plan) };
  return job.kind === "curve" ? { kind: "curve", curve: achievedCurve(job.plan, ACHIEVED_PILOTS, 0.8, onProgress) } : { kind: "targets", search: targetSearch(job.plan, PLANNED_TARGETS, onProgress) };
}

/** One source of evidence for a replication: its rescues and losses in a number of seeds. */
export interface Evidence {
  id: string;
  rescued: number;
  lost: number;
  seeds: number;
}

export interface GuardRow extends Evidence {
  /** the share of disagreements that were rescues */
  share: number;
  /** seeds an exact sign test needs for 80% power at these rates (null: no edge, or more than 4,000) */
  need: number | null;
  /** the power of each candidate replication size if these rates are the truth */
  powerAt: number[];
}

/**
 * Shrink a rescue/loss split toward no effect with a Beta(a, a) prior on the share of disagreements that are rescues,
 * keeping the disagreement rate: as if 2a more disagreements had been seen, split evenly. A guard against the winner's
 * curse when the evidence includes a result that was selected for being clear.
 */
export function shrinkEvidence(e: Evidence, a = 4, id = `${e.id}-shrunk`): Evidence & { share: number } {
  const share = (e.rescued + a) / (e.rescued + e.lost + 2 * a);
  const d = e.rescued + e.lost;
  return { id, rescued: d * share, lost: d * (1 - share), seeds: e.seeds, share };
}

/**
 * For each source of evidence, the size it asks for and the power that each candidate replication size would have if
 * that source's rates were the truth (exact sign-test power, no simulation): the spread across sources shows how much
 * a replication plan rests on which evidence one believes.
 */
export function replicationGuard(sources: Evidence[], sizes: number[]): GuardRow[] {
  return sources.map((e) => {
    const r = e.rescued / e.seeds,
      l = e.lost / e.seeds;
    return { ...e, share: e.rescued / (e.rescued + e.lost), need: seedsForPower(r, l), powerAt: sizes.map((n) => signTestPower(n, r, l)) };
  });
}

/** The shrinkage strengths the guard's chart sweeps: from none (the pool as it is) to a heavy discount. */
export const SHRINK_STRENGTHS = [0, 1, 2, 4, 6, 8, 12, 16];

/**
 * The power of each candidate replication size if the truth is the evidence shrunk with strength a, for each a: how
 * steeply the plan's power depends on how much one discounts a selected result.
 */
export function shrinkSweep(e: Evidence, sizes: number[], strengths = SHRINK_STRENGTHS): { a: number; share: number; need: number | null; powerAt: number[] }[] {
  return strengths.map((a) => {
    const s = shrinkEvidence(e, a);
    const row = replicationGuard([s], sizes)[0];
    return { a, share: s.share, need: row.need, powerAt: row.powerAt };
  });
}

/**
 * A descriptive pooled estimate of the share of disagreements that are rescues: the posterior of a uniform Beta(1, 1)
 * prior after all the given tests, Beta(1 + rescues, 1 + losses), with its mean and equal-tailed 95% interval. It
 * describes the evidence; it is not a test anyone registered, and pooling tests chosen after the fact can mislead.
 */
export function pooledShare(tests: { rescued: number; lost: number }[]): { rescued: number; lost: number; mean: number; lo: number; hi: number } {
  const rescued = tests.reduce((s, x) => s + x.rescued, 0),
    lost = tests.reduce((s, x) => s + x.lost, 0);
  const a = 1 + rescued,
    b = 1 + lost;
  return { rescued, lost, mean: a / (a + b), lo: betaQuantile(0.025, a, b), hi: betaQuantile(0.975, a, b) };
}

export interface NextTruth {
  id: "shrunk" | "pooled" | "none";
  /** the share of disagreements that are rescues under this truth */
  share: number;
  /** the fixed test's chance of passing (rescues ahead, p < 0.05) */
  fixedPass: number;
  sprt: SprtOperating;
  /** expected seeds the sequential test runs: its expected disagreements over the disagreement rate */
  sprtSeeds: number;
}

export interface NextReplication {
  evidence: Evidence;
  a: number;
  /** disagreements per seed in the evidence */
  rate: number;
  /** seeds the fixed sign test needs for 80% power under the shrunken evidence (null: more than 4,000) */
  n: number | null;
  /** the sequential test's alternative (the shrunken share) and its cap in disagreements (as many as the fixed test expects) */
  p1: number;
  maxDecisive: number;
  truths: NextTruth[];
}

/**
 * The next replication after a failed one: size a fixed sign test for 80% power from all the evidence shrunk toward
 * no effect (Beta(a, a)), and set beside it Wald's sequential test with the shrunken share as its alternative, capped
 * at the disagreements the fixed test expects to see. Both are judged exactly under three truths: the shrunken share,
 * the evidence as it stands, and no effect (where passing is a false alarm).
 */
export function nextReplication(e: Evidence, a = 4): NextReplication | null {
  const s = shrinkEvidence(e, a);
  const rate = (e.rescued + e.lost) / e.seeds;
  const n = seedsForPower(rate * s.share, rate * (1 - s.share));
  if (n === null) return null;
  const maxDecisive = Math.ceil(n * rate);
  const truths: NextTruth[] = (
    [
      ["shrunk", s.share],
      ["pooled", e.rescued / (e.rescued + e.lost)],
      ["none", 0.5],
    ] as const
  ).map(([id, share]) => {
    const sprt = sprtOperating(s.share, share, maxDecisive);
    return { id, share, fixedPass: signTestPower(n, rate * share, rate * (1 - share)), sprt, sprtSeeds: sprt.expected / rate };
  });
  return { evidence: e, a, rate, n, p1: s.share, maxDecisive, truths };
}

/** The caps (in disagreements) the sequential replication's chart sweeps; the planned cap is added where missing. */
export const SPRT_CAPS = [8, 12, 16, 24, 32, 48, 64, 96];

/**
 * How the sequential next replication's cap trades power against seeds: for each cap, exactly, its power and the
 * chance it ends undecided under the shrunken share, its false-alarm rate with no effect, and the seeds it runs on
 * average under each. Beyond a few dozen disagreements the cap hardly binds and the test approaches Wald's untruncated one.
 */
export function sprtCapCurve(e: Evidence, a = 4, caps = SPRT_CAPS): { cap: number; power: number; undecided: number; alarm: number; seeds: number; seedsNone: number }[] | null {
  const nr = nextReplication(e, a);
  if (!nr) return null;
  const all = [...new Set([...caps, nr.maxDecisive])].sort((x, y) => x - y);
  return all.map((cap) => {
    const sh = sprtOperating(nr.p1, nr.p1, cap),
      no = sprtOperating(nr.p1, 0.5, cap);
    return { cap, power: sh.effect, undecided: sh.undecided, alarm: no.effect, seeds: sh.expected / nr.rate, seedsNone: no.expected / nr.rate };
  });
}

/**
 * An estimate of the share that corrects for stopping early: Wald's test stops on runs where the evidence happens to
 * be strong, so the share at the stop is biased away from 1/2. Order outcomes by when and how the test stopped (an
 * earlier stop for an effect is more extreme), and let f(p) be the chance, if the true share is p, of an outcome at
 * least as extreme as the one seen. The median-unbiased estimate solves f(p) = 1/2, and f(p) = 0.025 and 0.975 give
 * a 95% interval. A run that reached its cap undecided sits between the two kinds of stop, ordered by its wins: then
 * stoppedAt is the cap and `wins` the wins it ended with.
 */
export function sprtStopEstimate(p1: number, decision: "effect" | "none" | "undecided", stoppedAt: number, alpha = 0.05, beta = 0.2, wins = 0): { estimate: number; lo: number; hi: number } {
  const up = Math.log((1 - beta) / alpha),
    down = Math.log(beta / (1 - alpha));
  const win = Math.log(2 * p1),
    lose = Math.log(2 * (1 - p1));
  // an undecided run: P(stop for an effect at any time) + P(undecided at the cap with at least as many wins)
  const atLeastAsHigh = (p: number) => {
    let mass = [1],
      effect = 0;
    for (let k = 1; k <= stoppedAt; k++) {
      const next = new Array<number>(k + 1).fill(0);
      for (let w = 0; w < mass.length; w++) {
        if (!mass[w]) continue;
        next[w + 1] += mass[w] * p;
        next[w] += mass[w] * (1 - p);
      }
      for (let w = 0; w <= k; w++) {
        const llr = w * win + (k - w) * lose;
        if (llr >= up - 1e-12) (effect += next[w]), (next[w] = 0);
        else if (llr <= down + 1e-12) next[w] = 0;
      }
      mass = next;
    }
    return effect + mass.reduce((acc, m, w) => acc + (w >= wins ? m : 0), 0);
  };
  // the chance of stopping at the given bound within k decisive instances, if the true share is p
  const stopBy = (p: number) => {
    let mass = [1],
      hit = 0;
    for (let k = 1; k <= stoppedAt; k++) {
      const next = new Array<number>(k + 1).fill(0);
      for (let w = 0; w < mass.length; w++) {
        if (!mass[w]) continue;
        next[w + 1] += mass[w] * p;
        next[w] += mass[w] * (1 - p);
      }
      for (let w = 0; w <= k; w++) {
        const llr = w * win + (k - w) * lose;
        if (llr >= up - 1e-12) (hit += decision === "effect" ? next[w] : 0), (next[w] = 0);
        else if (llr <= down + 1e-12) (hit += decision === "none" ? next[w] : 0), (next[w] = 0);
      }
      mass = next;
    }
    return hit;
  };
  // f rises with p for an effect stop; for a stop at the lower bound the extreme side is small p
  const f = (p: number) => (decision === "undecided" ? atLeastAsHigh(p) : decision === "effect" ? stopBy(p) : 1 - stopBy(p));
  const solve = (target: number) => {
    let lo = 0,
      hi = 1;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (f(mid) < target) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  return { estimate: solve(0.5), lo: solve(0.025), hi: solve(0.975) };
}

export interface SequenceTry {
  id: string;
  kind: "fixed" | "sprt";
  rescued: number;
  lost: number;
  /** a sequential try's recorded disagreements, its alternative and cap */
  looks?: (1 | -1)[];
  p1?: number;
  maxDecisive?: number;
}

export interface SequenceRow extends SequenceTry {
  /** the try's one-way false-alarm rate under its own rule (fixed two-sided 5%: 2.5% each way; sequential: exact) */
  ownAlarm: number;
  /** did it pass its own rule, and would it pass with an even share of the overall budget (null: the run stopped too soon to tell) */
  passOwn: boolean;
  passSplit: boolean | null;
  /** the chance that at least one try so far passes when nothing works */
  anyPass: number;
}

/**
 * The false-alarm budget a sequence of tries spends. Each try passing its own 5% rule leaves a chance that at least one
 * of them passes when nothing works, 1 − ∏(1 − αᵢ), and it grows with every try. Against that, an overall one-way
 * budget (2.5%, a two-sided 5%) split evenly over the tries: a fixed try passes if rescues lead with two-sided p below
 * twice its share, a sequential try if Wald's test with that α crosses its upper bound on the recorded looks. Applied
 * after the fact it does not fix anything; it shows what the sequence of tries cost.
 */
export function sequenceBudget(tries: SequenceTry[], total = 0.025): { rows: SequenceRow[]; share: number } {
  const share = total / tries.length;
  let none = 1;
  const rows = tries.map((x) => {
    let ownAlarm: number, passOwn: boolean, passSplit: boolean | null;
    if (x.kind === "fixed") {
      ownAlarm = 0.025;
      const pv = signTestP(x.rescued, x.lost);
      passOwn = x.rescued > x.lost && pv < 0.05;
      passSplit = x.rescued > x.lost && pv < 2 * share;
    } else {
      ownAlarm = sprtOperating(x.p1!, 0.5, x.maxDecisive!).effect;
      const own = sequentialSignTest(x.looks!, x.p1!);
      passOwn = own.decision === "effect";
      const split = sequentialSignTest(x.looks!, x.p1!, share);
      passSplit = split.decision === "effect" ? true : split.decision === "none" ? false : null;
    }
    none *= 1 - ownAlarm;
    return { ...x, ownAlarm, passOwn, passSplit, anyPass: 1 - none };
  });
  return { rows, share };
}

/**
 * A simulation check of sprtStopEstimate: run Wald's test many times at a known share, and count how often the
 * corrected estimate falls at or below the truth (about half for a median-unbiased estimate; the outcomes are discrete,
 * so not exactly), how often the naive share at the stop does, and how often the 95% interval covers the truth.
 */
export function stopEstimateCheck(p1: number, cap: number, pTrue: number, runs = 4000, seed = 58, alpha = 0.05, beta = 0.2): { below: number; naiveBelow: number; cover: number; runs: number } {
  const rng = mulberry32(seed);
  const up = Math.log((1 - beta) / alpha),
    down = Math.log(beta / (1 - alpha));
  const cache = new Map<string, { estimate: number; lo: number; hi: number }>();
  let below = 0,
    naiveBelow = 0,
    cover = 0;
  for (let r = 0; r < runs; r++) {
    let llr = 0,
      w = 0,
      k = 0,
      dec: "effect" | "none" | "undecided" = "undecided";
    for (k = 1; k <= cap; k++) {
      const won = rng() < pTrue;
      if (won) w++;
      llr += won ? Math.log(2 * p1) : Math.log(2 * (1 - p1));
      if (llr >= up - 1e-12) {
        dec = "effect";
        break;
      }
      if (llr <= down + 1e-12) {
        dec = "none";
        break;
      }
    }
    const at = dec === "undecided" ? cap : k;
    const key = `${dec}|${at}|${w}`;
    if (!cache.has(key)) cache.set(key, sprtStopEstimate(p1, dec, at, alpha, beta, w));
    const e = cache.get(key)!;
    if (e.estimate <= pTrue) below++;
    if (w / at <= pTrue) naiveBelow++;
    if (e.lo <= pTrue && pTrue <= e.hi) cover++;
  }
  return { below: below / runs, naiveBelow: naiveBelow / runs, cover: cover / runs, runs };
}

/** The true shares the coverage chart of the sequential estimate sweeps: from no effect to well past the alternative. */
export const COVERAGE_SHARES = [0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9];

/**
 * The early-stopping estimate checked across true shares: for each, the share of seeded runs whose corrected estimate
 * (and naive share) falls at or below the truth, and how often the interval covers it. Each share uses its own seed
 * (58 plus its index), so a point does not depend on the others.
 */
export function stopEstimateCurve(p1: number, cap: number, shares = COVERAGE_SHARES, runs = 2000, alpha = 0.05, beta = 0.2): { share: number; below: number; naiveBelow: number; cover: number }[] {
  return shares.map((share, i) => {
    const c = stopEstimateCheck(p1, cap, share, runs, 58 + i, alpha, beta);
    return { share, below: c.below, naiveBelow: c.naiveBelow, cover: c.cover };
  });
}
