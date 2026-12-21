import { mulberry32, gaussian } from "@/lib/random/rng";
import { marginTestSize, ratioPower, ratioTestSize, type MarginKind } from "@/lib/statistics/power";

/**
 * A simulation of sample-size re-estimation for a non-inferiority test on log ratios, with the truth known. Each
 * study draws a pilot (30 instances unless `pilotN` says otherwise), plans the test from the pilot's mean and SD (80% power, at most `cap`), and is
 * then judged two ways on the same fresh draws: the fixed plan stops at the planned size; the re-estimated plan
 * re-measures the SD after half of it and recomputes the size with the pilot's mean kept. A study whose pilot puts
 * the test out of reach runs no test. A pass is a 95% interval (normal approximation, mean ± 1.96·s/√n) whose top
 * lies below ln(1 + margin).
 */
export interface ReestimateSimResult {
  studies: number;
  /** studies whose pilot planned a test within reach */
  tested: number;
  fixedPasses: number;
  adjustedPasses: number;
  /** mean instances used by each plan, over the tested studies */
  fixedMeanN: number;
  adjustedMeanN: number;
}

export function simulateReestimation(trueMeanLog: number, sdLog: number, margin: number, studies = 4000, seed = 45, cap = 200, pilotN = 30, kind: MarginKind | "none" = "noninferiority", target = 0.8): ReestimateSimResult {
  const rng = mulberry32(seed);
  const top = Math.log(1 + margin);
  const stats = (xs: number[]) => {
    const m = xs.reduce((a, x) => a + x, 0) / xs.length;
    const s = Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / Math.max(1, xs.length - 1));
    return { m, s };
  };
  // noninferiority: the interval's top below the margin; equivalence: the whole interval inside it; none: the interval
  // excludes 1 on the side of the true ratio
  const passes = (xs: number[]) => {
    const { m, s } = stats(xs);
    const h = (1.959964 * s) / Math.sqrt(xs.length);
    if (kind === "noninferiority") return m + h < top;
    if (kind === "equivalence") return m - h > -top && m + h < top;
    return trueMeanLog < 0 ? m + h < 0 : m - h > 0;
  };
  const size = (m: number, s: number) => (kind === "none" ? ratioTestSize(m, s, cap, target) : marginTestSize(m, s, margin, kind, cap, target));
  const power = (m: number, s: number, n: number) => (kind === "none" ? ratioPower(m, s, n) : ratioPower(m, s, n, margin, kind));
  let tested = 0,
    fixedPasses = 0,
    adjustedPasses = 0,
    fixedN = 0,
    adjustedN = 0;
  for (let k = 0; k < studies; k++) {
    const pilot = Array.from({ length: pilotN }, () => gaussian(rng, trueMeanLog, sdLog));
    const p = stats(pilot);
    const planned = size(p.m, p.s);
    // the test data are drawn whether or not a test runs, so every study uses the generator the same way
    const data = Array.from({ length: cap }, () => gaussian(rng, trueMeanLog, sdLog));
    if (power(p.m, p.s, planned) < target) continue;
    tested++;
    const interim = Math.ceil(planned / 2);
    const s2 = stats(data.slice(0, interim)).s;
    const final = Math.max(interim, size(p.m, s2));
    if (passes(data.slice(0, planned))) fixedPasses++;
    if (passes(data.slice(0, final))) adjustedPasses++;
    fixedN += planned;
    adjustedN += final;
  }
  return { studies, tested, fixedPasses, adjustedPasses, fixedMeanN: tested ? fixedN / tested : 0, adjustedMeanN: tested ? adjustedN / tested : 0 };
}

/** One point of the re-estimation power curve: pass rates among the studies that ran a test, at one true ratio. */
export interface ReestimateCurvePoint {
  ratio: number;
  studies: number;
  tested: number;
  fixedRate: number;
  adjustedRate: number;
  fixedMeanN: number;
  adjustedMeanN: number;
}

/** True ratios from a clear saving to exactly the 10% margin. */
export const CURVE_RATIOS = [0.95, 0.975, 1, 1.025, 1.05, 1.075, 1.1];

/**
 * The pass rate of the fixed and the re-estimated non-inferiority plans at several true ratios (each point its own
 * seed, seed + index), so the power below the margin and the error at it can be read off one curve.
 */
export function reestimationCurve(sdLog: number, margin: number, studies = 1500, seed = 60, ratios = CURVE_RATIOS, pilotN = 30): ReestimateCurvePoint[] {
  return ratios.map((ratio, i) => {
    const r = simulateReestimation(Math.log(ratio), sdLog, margin, studies, seed + i, 200, pilotN);
    const rate = (k: number) => (r.tested ? k / r.tested : 0);
    return { ratio, studies, tested: r.tested, fixedRate: rate(r.fixedPasses), adjustedRate: rate(r.adjustedPasses), fixedMeanN: r.fixedMeanN, adjustedMeanN: r.adjustedMeanN };
  });
}

/** Pilot sizes compared in the pilot-size curve. */
export const PILOT_SIZES = [30, 60, 90];

/** The power curve once per pilot size, on the same seeds, so only the pilot's size differs between curves. */
export function pilotSizeCurves(sdLog: number, margin: number, studies = 1500, seed = 60, sizes = PILOT_SIZES): { pilotN: number; points: ReestimateCurvePoint[] }[] {
  return sizes.map((pilotN) => ({ pilotN, points: reestimationCurve(sdLog, margin, studies, seed, CURVE_RATIOS, pilotN) }));
}

/** How often a plan sized from a pilot really passes, if the pilot's mean and SD were the truth. */
export interface AchievedPower {
  studies: number;
  pilotN: number;
  /** share of studies whose fresh pilot planned a test within reach */
  testedShare: number;
  /** passes over every study (a study that ran no test counts as no pass), for the fixed and the re-estimated plan */
  fixed: number;
  adjusted: number;
}

/**
 * Achieved power by simulation: take the pilot's mean and SD as the truth, draw fresh pilots of `pilotN` instances,
 * size each test the same way (80% power, at most `cap`), and count how often it passes. The planned power assumes the
 * pilot was exact; this shows what sizing from a pilot of that size delivers.
 */
export function achievedPower(meanLog: number, sdLog: number, margin: number | undefined, kind: MarginKind, cap = 400, pilotN = 30, studies = 2000, seed = 48, target = 0.8): AchievedPower {
  const r = simulateReestimation(meanLog, sdLog, margin ?? 0, studies, seed, cap, pilotN, margin === undefined ? "none" : kind, target);
  return { studies, pilotN, testedShare: r.tested / studies, fixed: r.fixedPasses / studies, adjusted: r.adjustedPasses / studies };
}
