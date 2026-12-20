import { ratioTestSize, seedsForPower, signTestP, signTestPower } from "@/lib/statistics/power";

/**
 * A pre-registration attached to a notebook entry: what will be tested, how, on how many instances and what result
 * counts as what, written down and locked before any result is added.
 */
/** The structured part of a plan, set by the calculator: which test, on how many instances, at which level. */
export type PreregPlan = { kind: "sign"; n: number; alpha: number } | { kind: "ratio"; n: number; alpha: number };

/** What happened, entered after locking: counts for a sign test, or the ratio and its 95% interval. */
export type PreregOutcome = { kind: "sign"; wins: number; losses: number; n: number } | { kind: "ratio"; ratio: number; lo: number; hi: number; n: number };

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
  return fnv1a(p.plan ? `${text}\u241e${p.plan.kind}|${p.plan.n}|${p.plan.alpha}` : text);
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
export function signTestPlan(wins: number, losses: number, pilotN: number): { rescue: number; loss: number; powerAtPilot: number; need: number | null } {
  const rescue = wins / pilotN,
    loss = losses / pilotN;
  return { rescue, loss, powerAtPilot: signTestPower(pilotN, rescue, loss), need: seedsForPower(rescue, loss) };
}

/** Sample size for a test of a mean log ratio (normal approximation, two-sided 5%, 80% power). */
export const ratioTestPlan = (meanLog: number, sdLog: number) => ratioTestSize(meanLog, sdLog);

export type ReportVerdict = "support" | "against" | "inconclusive";

export interface RegisteredReport {
  /** did the study use at least the planned number of instances? null when no structured plan was locked */
  sizeReached: boolean | null;
  /** was the test the one planned? null when no structured plan was locked */
  testAsPlanned: boolean | null;
  /** sign test: its two-sided p-value */
  p?: number;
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
  const sizeReached = plan ? o.n >= plan.n : null;
  const testAsPlanned = plan ? plan.kind === o.kind : null;
  if (o.kind === "sign") {
    const pv = signTestP(o.wins, o.losses);
    const alpha = plan?.alpha ?? 0.05;
    const verdict: ReportVerdict = pv < alpha ? (o.wins > o.losses ? "support" : "against") : "inconclusive";
    return { sizeReached, testAsPlanned, p: pv, verdict };
  }
  return { sizeReached, testAsPlanned, verdict: o.hi < 1 ? "support" : o.lo > 1 ? "against" : "inconclusive" };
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
    if (typeof pl !== "object" || pl === null || (pl.kind !== "sign" && pl.kind !== "ratio") || !isNum(pl.n) || !isNum(pl.alpha)) return null;
    out.plan = { kind: pl.kind, n: pl.n, alpha: pl.alpha };
  }
  if (r.outcome !== undefined) {
    const oc = r.outcome as Record<string, unknown>;
    if (typeof oc !== "object" || oc === null || !isNum(oc.n)) return null;
    if (oc.kind === "sign" && isNum(oc.wins) && isNum(oc.losses)) out.outcome = { kind: "sign", wins: oc.wins, losses: oc.losses, n: oc.n };
    else if (oc.kind === "ratio" && isNum(oc.ratio) && isNum(oc.lo) && isNum(oc.hi)) out.outcome = { kind: "ratio", ratio: oc.ratio, lo: oc.lo, hi: oc.hi, n: oc.n };
    else return null;
  }
  return out;
}
