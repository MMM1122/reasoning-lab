import { ratioTestSize, seedsForPower, signTestPower } from "@/lib/statistics/power";

/**
 * A pre-registration attached to a notebook entry: what will be tested, how, on how many instances and what result
 * counts as what, written down and locked before any result is added.
 */
export interface Prereg {
  hypothesis: string;
  test: string;
  sampleSize: string;
  decisionRule: string;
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
  return fnv1a(PREREG_FIELDS.map((k) => p[k]).join("\u241e"));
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
