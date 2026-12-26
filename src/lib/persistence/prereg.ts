import { holmAdjust, marginTestSize, ratioPower, ratioTestSize, seedsForPower, sequentialSignTest, signTestP, signTestPower, sprtPower, type MarginKind } from "@/lib/statistics/power";

export type { MarginKind };

/**
 * The structured part of a plan, set by the calculator: which test, on how many instances, at which level. pilotN, on
 * any kind: the size of the pilot the plan was sized from (decisive instances for a sequential plan), which lets the
 * achieved power be recomputed wherever the plan is shown.
 */
export type PreregPlan =
  /** rescue and loss: the pilot's per-instance rates the size was planned for (kept so the planned power can be shown later) */
  | { kind: "sign"; n: number; alpha: number; rescue?: number; loss?: number; pilotN?: number; target?: number; budget?: AlphaBudget }
  /**
   * meanLog and sdLog: the pilot the size was planned for. margin: an equivalence or non-inferiority margin m, so that
   * ratios between 1/(1+m) and 1+m count as "no difference that matters". reestimate: after the first half of n
   * instances, re-measure the SD and recompute the size with the pilot's mean kept (never below the interim); needs
   * meanLog and sdLog. cap: the most instances a re-estimated plan may grow to (400 when left out).
   */
  | { kind: "ratio"; n: number; alpha: number; meanLog?: number; sdLog?: number; margin?: number; marginKind?: MarginKind; reestimate?: boolean; cap?: number; pilotN?: number; target?: number }
  /** Wald's sequential sign test: stop when the evidence for a rescue share p1 (against 1/2) crosses a bound, or at n instances */
  | { kind: "sprt"; n: number; alpha: number; beta: number; p1: number; pilotN?: number; budget?: AlphaBudget };

/**
 * A false-alarm budget planned across several tries of the same hypothesis: an overall 5% split over `tries` tests,
 * evenly or front-loaded (halving: 2.5%, 1.25%, …, the last two equal), with this plan the `index`-th try. The plan's α
 * is its share; what is left belongs to the later tries.
 */
export interface AlphaBudget {
  tries: number;
  index: number;
  rule: "even" | "front";
  /** a name shared by every try of the same sequence, so the notebook can add up what the sequence has spent */
  name?: string;
}

export type SequenceProblem = "tries" | "rule" | "repeat" | "over";

export interface SequenceRow {
  name: string;
  tries: number;
  rule: AlphaBudget["rule"];
  /** the try numbers seen, in order */
  indexes: number[];
  spent: number;
  left: number;
  problems: SequenceProblem[];
}

/**
 * Every named sequence of tries among the given plans: how much of the 5% its tries have spent, and what disagrees
 * (a different number of tries or spending rule from the sequence's first try, a try number used twice, or more than
 * the whole budget spent). The first try is the one with the lowest number.
 */
export function sequenceReport(items: readonly { budget?: AlphaBudget; alpha: number }[], total = BUDGET_TOTAL): SequenceRow[] {
  const groups = new Map<string, { budget: AlphaBudget; alpha: number }[]>();
  for (const x of items) if (x.budget?.name) groups.set(x.budget.name, [...(groups.get(x.budget.name) ?? []), { budget: x.budget, alpha: x.alpha }]);
  return [...groups.entries()].map(([name, xs]) => {
    const sorted = [...xs].sort((a, b) => a.budget.index - b.budget.index);
    const first = sorted[0].budget;
    const indexes = sorted.map((x) => x.budget.index);
    const spent = sorted.reduce((q, x) => q + x.alpha, 0);
    const problems: SequenceProblem[] = [];
    if (sorted.some((x) => x.budget.tries !== first.tries)) problems.push("tries");
    if (sorted.some((x) => x.budget.rule !== first.rule)) problems.push("rule");
    if (new Set(indexes).size < indexes.length) problems.push("repeat");
    if (spent > total + 1e-12) problems.push("over");
    return { name, tries: first.tries, rule: first.rule, indexes, spent, left: Math.max(0, total - spent), problems };
  });
}

export const BUDGET_TOTAL = 0.05;

/** The α of the index-th of `tries` tries under a spending rule, out of `total`; the shares always add up to total. */
export function spendAlpha(tries: number, index: number, rule: AlphaBudget["rule"], total = BUDGET_TOTAL): number {
  if (rule === "even") return total / tries;
  return index < tries ? total / 2 ** index : total / 2 ** (tries - 1);
}

/** What is left of the budget for the tries after this one. */
export const budgetRemaining = (b: AlphaBudget, total = BUDGET_TOTAL) => {
  let used = 0;
  for (let i = 1; i <= b.index; i++) used += spendAlpha(b.tries, i, b.rule, total);
  return Math.max(0, total - used);
};

/**
 * Weighted Holm within one planned sequence: each of the `tries` hypotheses carries its planned share of the budget
 * as its weight (share / total), tries not yet run count as p = 1, and the step-down runs in order of p / weight.
 * With equal shares this is Holm's procedure; it never rejects less than testing each try at its own share. Returns the
 * adjusted p-value for each try number that has a p-value.
 */
export function sequenceHolm(tries: number, rule: AlphaBudget["rule"], ps: ReadonlyMap<number, number>, total = BUDGET_TOTAL): Map<number, number> {
  const all = Array.from({ length: tries }, (_, k) => ({ index: k + 1, w: spendAlpha(tries, k + 1, rule, total) / total, p: ps.get(k + 1) ?? 1 }));
  const order = [...all].sort((a, b) => a.p / a.w - b.p / b.w || a.index - b.index);
  let rest = order.reduce((q, x) => q + x.w, 0);
  let run = 0;
  const out = new Map<number, number>();
  for (const x of order) {
    run = Math.max(run, Math.min(1, (x.p / x.w) * rest));
    rest -= x.w;
    if (ps.has(x.index)) out.set(x.index, run);
  }
  return out;
}

/** What happened, entered after locking: counts for a sign test, or the ratio and its 95% interval. */
export type PreregOutcome =
  | { kind: "sign"; wins: number; losses: number; n: number }
  /** interimSdLog: for a re-estimated plan, the SD of the log ratios over the first half of the planned instances */
  | { kind: "ratio"; ratio: number; lo: number; hi: number; n: number; interimSdLog?: number }
  /** every look in order, one character per instance: + a win, - a loss, 0 a tie; n is the instances used */
  | { kind: "sprt"; looks: string; n: number };

/**
 * A pre-registration attached to a notebook entry: what will be tested, how, on how many instances and what result
 * counts as what, written down and locked before any result is added.
 */

export interface Prereg {
  hypothesis: string;
  test: string;
  sampleSize: string;
  decisionRule: string;
  /** set by the calculator; part of the locked text */
  plan?: PreregPlan;
  /** entered after locking; not part of the fingerprint */
  outcome?: PreregOutcome;
  /** set once, when the learner locks it; the four fields above cannot change afterwards */
  lockedAt?: number;
  /** FNV-1a fingerprint of the four fields at the moment of locking */
  fingerprint?: string;
  /** true if the entry already had results when it was locked: then it is not a pre-registration */
  afterResults?: boolean;
}

export const PREREG_FIELDS = ["hypothesis", "test", "sampleSize", "decisionRule"] as const;

export const emptyPrereg = (): Prereg => ({ hypothesis: "", test: "", sampleSize: "", decisionRule: "" });

/** 32-bit FNV-1a over the four fields, as 8 hex digits. Not a security measure: it shows whether the text changed. */
export function preregFingerprint(p: Prereg): string {
  const text = PREREG_FIELDS.map((k) => p[k]).join("\u241e");
  // the structured plan joins the fingerprint only when there is one, so plans written by hand keep their old prints
  if (!p.plan) return fnv1a(text);
  const pl = p.plan;
  // later additions (the pilot behind the size, a margin) join only when present, so older locked plans keep their prints
  const extra =
    pl.kind === "sprt"
      ? `|${pl.beta}|${pl.p1}`
      : pl.kind === "sign"
        ? pl.rescue !== undefined ? `|r${pl.rescue}|l${pl.loss}` : ""
        : `${pl.meanLog !== undefined ? `|m${pl.meanLog}|s${pl.sdLog}` : ""}${pl.margin !== undefined ? `|e${pl.margin}|${pl.marginKind}` : ""}${pl.reestimate ? "|re" : ""}${pl.cap !== undefined ? `|c${pl.cap}` : ""}`;
  const pilot = pl.pilotN !== undefined ? `|p${pl.pilotN}` : "";
  // a planned power other than 80% (sign and ratio plans; a sequential plan's is 1 − β, already in its print)
  const target = pl.kind !== "sprt" && pl.target !== undefined ? `|t${pl.target}` : "";
  // a planned budget across tries
  const budget = pl.kind !== "ratio" && pl.budget ? `|b${pl.budget.tries}.${pl.budget.index}.${pl.budget.rule}${pl.budget.name ? `.${pl.budget.name}` : ""}` : "";
  return fnv1a(`${text}\u241e${p.plan.kind}|${p.plan.n}|${p.plan.alpha}${extra}${pilot}${target}${budget}`);
}

/** 32-bit FNV-1a over UTF-16 code units (equal to the byte version for ASCII text). */
export function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export const preregComplete = (p: Prereg) => PREREG_FIELDS.every((k) => p[k].trim().length > 0);

/** Lock a pre-registration: stamp the time and fingerprint, and record whether results were already there. */
export function lockPrereg(p: Prereg, existingResults: string, now = Date.now()): Prereg {
  if (p.lockedAt) return p;
  return { ...p, lockedAt: now, fingerprint: preregFingerprint(p), afterResults: existingResults.trim().length > 0 };
}

export type PreregStatus = "draft" | "locked" | "late" | "altered";

/** draft: not locked yet; locked: locked before results and unchanged; late: locked after results; altered: text changed since locking. */
export function preregStatus(p: Prereg): PreregStatus {
  if (!p.lockedAt) return "draft";
  if (p.fingerprint !== preregFingerprint(p)) return "altered";
  return p.afterResults ? "late" : "locked";
}

/** Results may be written once there is no pre-registration, or once it is locked. */
export const resultsOpen = (p: Prereg | undefined) => !p || !!p.lockedAt;

/**
 * Sample size for a sign test from pilot counts: wins and losses out of n pilot instances give the per-instance
 * rates; returns the power of a test on the pilot's size and the instances needed for 80% power (null if none
 * within 4,000, or if wins do not exceed losses).
 */
export function signTestPlan(wins: number, losses: number, pilotN: number, target = 0.8, alpha = 0.05): { rescue: number; loss: number; powerAtPilot: number; need: number | null } {
  const rescue = wins / pilotN,
    loss = losses / pilotN;
  return { rescue, loss, powerAtPilot: signTestPower(pilotN, rescue, loss, alpha), need: seedsForPower(rescue, loss, target, alpha) };
}

/**
 * Sample size for a test of a mean log ratio (normal approximation, 95% interval, 80% power): without a margin, for the
 * interval to exclude 1; with one, for it to fall inside the margin (equivalence) or below its top (non-inferiority).
 */
export const ratioTestPlan = (meanLog: number, sdLog: number, margin?: number, kind: MarginKind = "equivalence", cap = 400, target = 0.8) =>
  margin === undefined ? ratioTestSize(meanLog, sdLog, cap, target) : marginTestSize(meanLog, sdLog, margin, kind, cap, target);

/** The power a plan was sized for: its recorded target (80% when none), or 1 − β for a sequential plan. */
export const sizedFor = (plan: PreregPlan) => (plan.kind === "sprt" ? Math.round(1000 * (1 - plan.beta)) / 1000 : (plan.target ?? 0.8));

/** Where a re-estimated plan looks: after the first half of its planned instances (rounded up). */
export const reestimateInterim = (plan: { n: number }) => Math.ceil(plan.n / 2);

/**
 * The size a re-estimated ratio plan should end at, given the SD measured at the interim: the size the plan's own
 * calculation gives with the pilot's mean and the interim SD, never below the interim itself. Null for a plan without
 * its pilot.
 */
export function reestimatedSize(plan: PreregPlan, interimSdLog: number): number | null {
  if (plan.kind !== "ratio" || plan.meanLog === undefined) return null;
  return Math.max(reestimateInterim(plan), ratioTestPlan(plan.meanLog, interimSdLog, plan.margin, plan.marginKind, plan.cap ?? 400, plan.target ?? 0.8));
}

/** The ratios a margin m accepts as "no difference that matters": 1/(1+m) to 1+m. */
export const marginBounds = (m: number) => ({ lo: 1 / (1 + m), hi: 1 + m });

/**
 * The power a locked plan had at n instances under the effect it was planned for (the plan's n when n is left out);
 * null when the plan does not record that effect. For a sequential plan, the chance of stopping for an effect within
 * n decisive instances if the win share is p1.
 */
export function planPower(plan: PreregPlan, n = plan.n): number | null {
  if (plan.kind === "sign") return plan.rescue !== undefined && plan.loss !== undefined ? signTestPower(n, plan.rescue, plan.loss, plan.alpha) : null;
  if (plan.kind === "ratio") return plan.meanLog !== undefined && plan.sdLog !== undefined ? ratioPower(plan.meanLog, plan.sdLog, n, plan.margin, plan.marginKind) : null;
  return sprtPower(plan.p1, plan.p1, n, plan.alpha, plan.beta);
}

/**
 * The smallest effect the plan had 80% power to detect at n instances (the plan's n when left out): for a ratio plan
 * without a margin, the ratio a saving must reach (below 1); with a non-inferiority margin, the largest true ratio at
 * which non-inferiority would still be shown; with an equivalence margin, how far from 1 (either way) the true ratio
 * may be. For sign and sequential plans, the win share among disagreements the test needs. Null when the plan does
 * not record its pilot, or when no effect reaches 80% power.
 */
export type Sensitivity =
  | { kind: "saving"; ratio: number }
  | { kind: "noninferior"; ratio: number }
  | { kind: "equivalent"; lo: number; hi: number }
  | { kind: "share"; share: number };

/** The smallest x in (lo, hi] where ok(x) holds, assuming ok is monotone (false then true); null if ok(hi) fails. */
function bisect(ok: (x: number) => boolean, lo: number, hi: number): number | null {
  if (!ok(hi)) return null;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (ok(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

/** A short form of a sensitivity for tables and exports: "≤ ×0.910", "≥ 0.620 wins", "×0.950–×1.050". */
export function sensitivityShort(x: Sensitivity): string {
  const r3 = (v: number) => (Math.round(v * 1000) / 1000).toFixed(3);
  if (x.kind === "saving" || x.kind === "noninferior") return `≤ ×${r3(x.ratio)}`;
  if (x.kind === "equivalent") return `×${r3(x.lo)}–×${r3(x.hi)}`;
  return `≥ ${r3(x.share)} wins`;
}

export function planSensitivity(plan: PreregPlan, n = plan.n, target = 0.8): Sensitivity | null {
  if (n <= 0) return null;
  if (plan.kind === "ratio") {
    if (plan.sdLog === undefined) return null;
    const sd = plan.sdLog;
    if (plan.margin === undefined) return { kind: "saving", ratio: Math.exp(-((1.959964 + 0.841621) * sd) / Math.sqrt(n)) };
    const d = Math.log(1 + plan.margin);
    if (plan.marginKind === "noninferiority") return { kind: "noninferior", ratio: Math.exp(d - ((1.959964 + 0.841621) * sd) / Math.sqrt(n)) };
    // equivalence: the largest |μ| with enough power; power falls as |μ| grows, so search on the gap d − |μ|
    const gap = bisect((g) => ratioPower(d - g, sd, n, plan.margin, "equivalence") >= target, 0, d);
    if (gap === null) return null;
    return { kind: "equivalent", lo: Math.exp(-(d - gap)), hi: Math.exp(d - gap) };
  }
  if (plan.kind === "sign") {
    if (plan.rescue === undefined || plan.loss === undefined) return null;
    const q = plan.rescue + plan.loss;
    const share = bisect((x) => signTestPower(n, q * x, q * (1 - x), plan.alpha) >= target, 0.5, 1);
    return share === null ? null : { kind: "share", share };
  }
  const share = bisect((x) => sprtPower(plan.p1, x, n, plan.alpha, plan.beta) >= target, 0.5, 0.999);
  return share === null ? null : { kind: "share", share };
}

/**
 * support: the planned effect; against: significant the other way; no-effect: a sequential test accepted "no effect of
 * the planned size", or an equivalence interval fell inside its margin; non-inferior: a non-inferiority interval stayed
 * below the margin's top without showing an improvement; inconclusive: none of these
 */
export type ReportVerdict = "support" | "against" | "no-effect" | "non-inferior" | "inconclusive";

/** Parse recorded looks ("+", "-", "0"; spaces and commas ignored) into sign-test outcomes; null if any other character appears. */
export function parseLooks(looks: string): (1 | -1 | 0)[] | null {
  const out: (1 | -1 | 0)[] = [];
  for (const ch of looks) {
    if (ch === "+") out.push(1);
    else if (ch === "-") out.push(-1);
    else if (ch === "0") out.push(0);
    else if (!/[\s,]/.test(ch)) return null;
  }
  return out;
}

/** The SPRT's stopping bounds on the log-likelihood ratio and the log-ratio steps of a win and a loss. */
export function sprtBounds(p1: number, alpha: number, beta: number) {
  return { up: Math.log((1 - beta) / alpha), down: Math.log(beta / (1 - alpha)), win: Math.log(2 * p1), lose: Math.log(2 * (1 - p1)) };
}

export interface RegisteredReport {
  /** did the study use at least the planned number of instances? null when no structured plan was locked */
  sizeReached: boolean | null;
  /** was the test the one planned? null when no structured plan was locked */
  testAsPlanned: boolean | null;
  /** sign test: its two-sided p-value */
  p?: number;
  /** sequential test: where the plan said to stop (the planned maximum when no bound was crossed) */
  stopAt?: number;
  /** margin plans: does the interval lie inside the margin (equivalence) or below its top (non-inferiority)? */
  withinMargin?: boolean;
  /** the plan's power at its planned size, and at the size actually used, under the effect it was planned for */
  plannedPower?: number | null;
  powerUsed?: number | null;
  /** the smallest effect the test had 80% power for at the size used (sequential plans: at the planned maximum) */
  sensitivity?: Sensitivity | null;
  /** re-estimated plans: the size the interim SD calls for (null when no interim SD was recorded); sizeReached compares with it */
  reestimatedN?: number | null;
  verdict: ReportVerdict;
}

/**
 * Check a locked plan against its outcome. Direction is fixed: for a sign test, wins are instances where the new
 * method does better, and support means p < alpha with more wins than losses; for a ratio of the new method's cost
 * to the old one's, support means the whole 95% interval lies below 1, and "against" that it lies above 1.
 */
export function registeredReport(p: Prereg): RegisteredReport | null {
  const o = p.outcome;
  if (!p.lockedAt || !o) return null;
  const plan = p.plan;
  if (o.kind === "sprt") {
    const outs = parseLooks(o.looks);
    if (!outs) return null;
    const testAsPlanned = plan ? plan.kind === "sprt" : null;
    if (!plan || plan.kind !== "sprt") {
      const a = outs.filter((x) => x === 1).length,
        b = outs.filter((x) => x === -1).length;
      const pv = signTestP(a, b);
      return { sizeReached: null, testAsPlanned, p: pv, verdict: pv < 0.05 ? (a > b ? "support" : "against") : "inconclusive" };
    }
    // run the planned test on the planned maximum of instances: where should it have stopped?
    const seq = sequentialSignTest(outs.slice(0, plan.n), plan.p1, plan.alpha, plan.beta);
    const stopAt = seq.decision === "undecided" ? plan.n : seq.stoppedAt;
    const used = outs.length;
    return {
      sizeReached: used === stopAt,
      testAsPlanned,
      stopAt,
      verdict: seq.decision === "effect" ? "support" : seq.decision === "none" ? "no-effect" : "inconclusive",
      plannedPower: planPower(plan),
      sensitivity: planSensitivity(plan),
      // stopping at a bound is part of a sequential plan, so "power at the size used" has no meaning here
      powerUsed: null,
    };
  }
  // a re-estimated plan is judged against the size its interim SD calls for, and its power at the size used is taken under that SD
  const re = plan?.kind === "ratio" && plan.reestimate && o.kind === "ratio" ? (o.interimSdLog !== undefined && o.interimSdLog > 0 ? reestimatedSize(plan, o.interimSdLog) : null) : undefined;
  const sizeReached = plan ? (re === undefined ? o.n >= plan.n : re === null ? null : o.n >= re) : null;
  const testAsPlanned = plan ? plan.kind === o.kind : null;
  const usedPlan = plan && re != null && o.kind === "ratio" ? { ...plan, sdLog: o.interimSdLog } : plan;
  const power = plan && usedPlan && plan.kind === o.kind ? { plannedPower: planPower(plan), powerUsed: planPower(usedPlan, o.n), sensitivity: planSensitivity(usedPlan, o.n), ...(re === undefined ? {} : { reestimatedN: re }) } : {};
  if (o.kind === "sign") {
    const pv = signTestP(o.wins, o.losses);
    const alpha = plan?.alpha ?? 0.05;
    const verdict: ReportVerdict = pv < alpha ? (o.wins > o.losses ? "support" : "against") : "inconclusive";
    return { sizeReached, testAsPlanned, p: pv, verdict, ...power };
  }
  if (plan?.kind === "ratio" && plan.margin !== undefined) {
    const b = marginBounds(plan.margin);
    if (plan.marginKind === "noninferiority") {
      const within = o.hi < b.hi;
      return { sizeReached, testAsPlanned, withinMargin: within, verdict: o.hi < 1 ? "support" : within ? "non-inferior" : o.lo > 1 ? "against" : "inconclusive", ...power };
    }
    // equivalence: the interval inside the margin settles it, even when it also excludes 1 (a difference too small to matter)
    const within = o.lo > b.lo && o.hi < b.hi;
    return { sizeReached, testAsPlanned, withinMargin: within, verdict: within ? "no-effect" : o.hi < 1 ? "support" : o.lo > 1 ? "against" : "inconclusive", ...power };
  }
  return { sizeReached, testAsPlanned, verdict: o.hi < 1 ? "support" : o.lo > 1 ? "against" : "inconclusive", ...power };
}

const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

/** Validate a pre-registration read from a share link or an import; null if anything is malformed. */
export function validPrereg(x: unknown): Prereg | null {
  if (typeof x !== "object" || x === null || Array.isArray(x)) return null;
  const r = x as Record<string, unknown>;
  if (!PREREG_FIELDS.every((k) => typeof r[k] === "string" && (r[k] as string).length <= 20_000)) return null;
  const out: Prereg = { hypothesis: r.hypothesis as string, test: r.test as string, sampleSize: r.sampleSize as string, decisionRule: r.decisionRule as string };
  if (r.lockedAt !== undefined) {
    if (!isNum(r.lockedAt) || typeof r.fingerprint !== "string" || !/^[0-9a-f]{8}$/.test(r.fingerprint)) return null;
    out.lockedAt = r.lockedAt;
    out.fingerprint = r.fingerprint;
    if (r.afterResults !== undefined) {
      if (typeof r.afterResults !== "boolean") return null;
      out.afterResults = r.afterResults;
    }
  }
  if (r.plan !== undefined) {
    const pl = r.plan as Record<string, unknown>;
    if (typeof pl !== "object" || pl === null || !isNum(pl.n) || !isNum(pl.alpha)) return null;
    const opt = (k: string) => pl[k] === undefined || isNum(pl[k]);
    // a pilot size, when given, is a whole number of at least 5 (the calculator's smallest)
    if (pl.pilotN !== undefined && !(isNum(pl.pilotN) && Number.isInteger(pl.pilotN) && pl.pilotN >= 5 && pl.pilotN <= 4000)) return null;
    // a planned power, when given, lies between 50% and 99% (sign and ratio plans only)
    if (pl.target !== undefined && (pl.kind === "sprt" || !(isNum(pl.target) && pl.target >= 0.5 && pl.target <= 0.99))) return null;
    // a budget across tries: sign and sequential plans only, a whole number of tries from 2 to 20, and α equal to this try's share
    let budget: AlphaBudget | undefined;
    if (pl.budget !== undefined) {
      const b = pl.budget as Record<string, unknown>;
      if (pl.kind === "ratio" || typeof b !== "object" || b === null || !isNum(b.tries) || !isNum(b.index) || !Number.isInteger(b.tries) || !Number.isInteger(b.index) || b.tries < 2 || b.tries > 20 || b.index < 1 || b.index > b.tries || (b.rule !== "even" && b.rule !== "front")) return null;
      budget = { tries: b.tries, index: b.index, rule: b.rule };
      // a sequence's name, when given, is a short non-blank string kept as written
      if (b.name !== undefined) {
        if (typeof b.name !== "string" || !b.name.trim() || b.name.length > 60 || b.name !== b.name.trim()) return null;
        budget.name = b.name;
      }
      if (Math.abs((pl.alpha as number) - spendAlpha(budget.tries, budget.index, budget.rule)) > 1e-12) return null;
    }
    if (pl.kind === "sign" && opt("rescue") && opt("loss")) {
      out.plan = { kind: "sign", n: pl.n, alpha: pl.alpha };
      if (isNum(pl.rescue) && isNum(pl.loss)) Object.assign(out.plan, { rescue: pl.rescue, loss: pl.loss });
    } else if (
      pl.kind === "ratio" && opt("meanLog") && opt("sdLog") && opt("margin") && (pl.margin === undefined || ((pl.margin as number) > 0 && (pl.marginKind === "equivalence" || pl.marginKind === "noninferiority"))) &&
      (pl.reestimate === undefined || (pl.reestimate === true && isNum(pl.meanLog) && isNum(pl.sdLog))) &&
      (pl.cap === undefined || (isNum(pl.cap) && Number.isInteger(pl.cap) && pl.cap >= 10 && pl.cap >= pl.n))
    ) {
      out.plan = { kind: "ratio", n: pl.n, alpha: pl.alpha };
      if (isNum(pl.meanLog) && isNum(pl.sdLog)) Object.assign(out.plan, { meanLog: pl.meanLog, sdLog: pl.sdLog });
      if (isNum(pl.margin)) Object.assign(out.plan, { margin: pl.margin, marginKind: pl.marginKind });
      if (pl.reestimate === true) Object.assign(out.plan, { reestimate: true });
      if (isNum(pl.cap)) Object.assign(out.plan, { cap: pl.cap });
    }
    else if (pl.kind === "sprt" && isNum(pl.beta) && isNum(pl.p1) && pl.p1 > 0.5 && pl.p1 < 1) out.plan = { kind: "sprt", n: pl.n, alpha: pl.alpha, beta: pl.beta, p1: pl.p1 };
    else return null;
    if (isNum(pl.pilotN)) Object.assign(out.plan, { pilotN: pl.pilotN });
    if (isNum(pl.target)) Object.assign(out.plan, { target: pl.target });
    if (budget) Object.assign(out.plan, { budget });
  }
  if (r.outcome !== undefined) {
    const oc = r.outcome as Record<string, unknown>;
    if (typeof oc !== "object" || oc === null || !isNum(oc.n)) return null;
    if (oc.kind === "sign" && isNum(oc.wins) && isNum(oc.losses)) out.outcome = { kind: "sign", wins: oc.wins, losses: oc.losses, n: oc.n };
    else if (oc.kind === "ratio" && isNum(oc.ratio) && isNum(oc.lo) && isNum(oc.hi) && (oc.interimSdLog === undefined || (isNum(oc.interimSdLog) && oc.interimSdLog > 0))) {
      out.outcome = { kind: "ratio", ratio: oc.ratio, lo: oc.lo, hi: oc.hi, n: oc.n };
      if (isNum(oc.interimSdLog)) out.outcome.interimSdLog = oc.interimSdLog;
    }
    else if (oc.kind === "sprt" && typeof oc.looks === "string" && oc.looks.length <= 20_000 && parseLooks(oc.looks)) out.outcome = { kind: "sprt", looks: oc.looks, n: oc.n };
    else return null;
  }
  return out;
}

type Row = Record<string, string | number | boolean>;
const num = (r: Row, k: string) => (typeof r[k] === "number" && Number.isFinite(r[k] as number) ? (r[k] as number) : null);

/**
 * Read an outcome of the given kind from a saved experiment's result rows: the first row with the needed columns
 * (sign: wins, losses, n; ratio: ratio, lo, hi, n; sprt: looks). Null if no row has them.
 */
export function outcomeFromRows(rows: readonly Row[] | undefined, kind: PreregOutcome["kind"]): PreregOutcome | null {
  for (const r of rows ?? []) {
    if (kind === "sign") {
      const w = num(r, "wins"),
        l = num(r, "losses"),
        n = num(r, "n");
      if (w !== null && l !== null && n !== null) return { kind, wins: w, losses: l, n };
    } else if (kind === "ratio") {
      const x = num(r, "ratio"),
        lo = num(r, "lo"),
        hi = num(r, "hi"),
        n = num(r, "n");
      // a re-estimated test's rows also carry the SD measured at its interim
      const sd = num(r, "interimSdLog");
      if (x !== null && lo !== null && hi !== null && n !== null) return { kind, ratio: x, lo, hi, n, ...(sd !== null && sd > 0 ? { interimSdLog: sd } : {}) };
    } else if (typeof r.looks === "string") {
      const outs = parseLooks(r.looks);
      if (outs) return { kind, looks: r.looks, n: outs.length };
    }
  }
  return null;
}

export interface FamilyRow {
  id: string;
  name: string;
  status: PreregStatus;
  verdict: ReportVerdict | null;
  /** the report's sign-test p-value, if it has one */
  p: number | null;
  /** the plan's power at its planned size and at the size used, when the plan records the effect it was planned for */
  plannedPower: number | null;
  powerUsed: number | null;
  /** the power the plan was sized for (80% unless chosen otherwise; 1 − β for a sequential plan); null without a plan */
  sizedFor: number | null;
  /** the smallest effect the test could detect with 80% power, at the size used (the planned size before an outcome) */
  sensitivity: Sensitivity | null;
  /** Holm-adjusted p across the family (locked reports with a p-value); null for rows outside the family */
  holm: number | null;
  /** in the family and still below alpha after Holm's correction, with the planned direction */
  survives: boolean;
}

/**
 * Every pre-registered entry with its status and verdict, and Holm's correction across the family: the reports that
 * were locked before their results and have a sign-test p-value. Late, altered and unlocked ones are listed but kept
 * out of the family; ratio reports have no p-value and are judged by their interval alone.
 */
export function familyReport(entries: readonly { id: string; name: string; prereg?: Prereg }[], alpha = 0.05): FamilyRow[] {
  const rows = entries
    .filter((e) => e.prereg)
    .map((e) => {
      const r = registeredReport(e.prereg!);
      const pl = e.prereg!.plan;
      return { id: e.id, name: e.name, status: preregStatus(e.prereg!), verdict: r?.verdict ?? null, p: r?.p ?? null, plannedPower: r ? (r.plannedPower ?? null) : pl ? planPower(pl) : null, powerUsed: r?.powerUsed ?? null, sizedFor: pl ? sizedFor(pl) : null, sensitivity: r ? (r.sensitivity ?? null) : pl ? planSensitivity(pl) : null };
    });
  const fam = rows.map((r, i) => ({ r, i })).filter(({ r }) => r.status === "locked" && r.p !== null);
  const adj = holmAdjust(fam.map(({ r }) => r.p!));
  const holm = new Map(fam.map(({ i }, k) => [i, adj[k]]));
  return rows.map((r, i) => {
    const h = holm.get(i) ?? null;
    return { ...r, holm: h, survives: h !== null && h < alpha && r.verdict === "support" };
  });
}

/** One try of a named sequence, as the sequence report lists it. */
export interface SequenceTry {
  index: number;
  title: string;
  hypothesis: string;
  alpha: number;
  n: number | null;
  /** the registered report's p-value, or null before results */
  p: number | null;
  verdict: ReportVerdict | null;
}

const mdNum = (x: number, d = 4) => (x < 0.0001 && x > 0 ? x.toExponential(1) : String(Math.round(x * 10 ** d) / 10 ** d));
const mdCell = (x: string) => x.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();

/**
 * One named sequence as a page of Markdown: its plan (tries, rule, what each share is), every try with its share of α,
 * planned size, p-value, weighted Holm and verdict, what is spent and left, and any problem the sequence report found.
 * Tries not yet run count as p = 1 in the weighted Holm, as in the reports panel.
 */
export function sequenceMarkdown(q: SequenceRow, tries: readonly SequenceTry[], total = BUDGET_TOTAL, t: (en: string, zh: string) => string = (en) => en): string {
  const ps = new Map<number, number>();
  for (const x of tries) if (x.p !== null) ps.set(x.index, x.p);
  const holmOk = !q.problems.some((x) => x === "repeat" || x === "tries" || x === "rule");
  const adj = holmOk && ps.size ? sequenceHolm(q.tries, q.rule, ps, total) : null;
  const shares = Array.from({ length: q.tries }, (_, k) => spendAlpha(q.tries, k + 1, q.rule, total));
  const by = [...tries].sort((a, b) => a.index - b.index || a.title.localeCompare(b.title));
  const problemText: Record<SequenceProblem, string> = {
    tries: t("the tries disagree on how many tries there are", "各次尝试对尝试总数不一致"),
    rule: t("the tries disagree on the spending rule", "各次尝试对分配规则不一致"),
    repeat: t("a try number is used twice", "某个尝试编号用了两次"),
    over: t("more than the budget is spent", "花掉的超过了预算"),
  };
  const verdictText: Record<ReportVerdict, string> = { support: t("support", "支持"), against: t("against", "反对"), inconclusive: t("inconclusive", "无结论"), "no-effect": t("no effect", "无效应"), "non-inferior": t("non-inferior", "不劣于 (non-inferior)") };
  const pct = (a: number, d = 3) => `${mdNum(100 * a, d)}%`;
  return [
    t(`# Sequence "${q.name}"`, `# 序列“${q.name}”`),
    "",
    t(
      `${q.tries} tries sharing ${pct(total, 2)}, ${q.rule === "even" ? "even shares" : "front-loaded (each try half the one before, the last two equal)"}: ${shares.map((a, i) => `try ${i + 1} ${pct(a)}`).join(", ")}.`,
      `${q.tries} 次尝试共享 ${pct(total, 2)}，${q.rule === "even" ? "平均分配" : "前重分配（每次是前一次的一半，最后两次相等）"}：${shares.map((a, i) => `第 ${i + 1} 次 ${pct(a)}`).join("，")}。`,
    ),
    "",
    t("| Try | Entry | Share of α | Planned n | p | Weighted Holm | Verdict |", "| 尝试 | 条目 | α 份额 | 计划 n | p | 加权 Holm | 结论 |"),
    "|---|---|---|---|---|---|---|",
    ...by.map((x) => `| ${x.index} | ${mdCell(x.title)} | ${pct(x.alpha)} | ${x.n ?? "—"} | ${x.p === null ? "—" : mdNum(x.p)} | ${adj && adj.has(x.index) && x.p !== null ? mdNum(adj.get(x.index)!) : "—"} | ${x.verdict ? (verdictText[x.verdict] ?? x.verdict) : t("no results yet", "尚无结果")} |`),
    "",
    t(`Locked tries ${q.indexes.join(", ")} spent ${pct(q.spent)} of ${pct(total, 2)}; ${pct(q.left)} is left.`, `已锁定的尝试 ${q.indexes.join("、")} 花掉 ${pct(total, 2)} 中的 ${pct(q.spent)}；剩 ${pct(q.left)}。`),
    q.problems.length
      ? t(`Check: ${q.problems.map((x) => problemText[x]).join("; ")}.${holmOk ? "" : " Weighted Holm is left out until this is fixed."}`, `请检查：${q.problems.map((x) => problemText[x]).join("；")}。${holmOk ? "" : "修正之前不给出加权 Holm 校正。"}`)
      : t("No problems found in the plan.", "计划中没有发现问题。"),
    "",
    t("## Hypotheses", "## 假设"),
    "",
    ...by.map((x) => t(`- Try ${x.index}: ${mdCell(x.hypothesis) || "(no hypothesis written)"}`, `- 第 ${x.index} 次：${mdCell(x.hypothesis) || "（未写假设）"}`)),
    "",
    t(
      "_Weighted Holm weights each try by its planned share and counts tries not yet run as p = 1, so it never rejects less than testing each try at its own share._",
      "_加权 Holm 校正 (weighted Holm) 按计划份额给每次尝试加权，尚未运行的尝试按 p = 1 计，所以它拒绝的从不少于每次按自身份额检验。_",
    ),
    "",
  ].join("\n");
}
