import { mulberry32, gaussian } from "@/lib/random/rng";
import { marginTestSize, ratioPower } from "@/lib/statistics/power";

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

export function simulateReestimation(trueMeanLog: number, sdLog: number, margin: number, studies = 4000, seed = 45, cap = 200, pilotN = 30): ReestimateSimResult {
  const rng = mulberry32(seed);
  const top = Math.log(1 + margin);
  const stats = (xs: number[]) => {
    const m = xs.reduce((a, x) => a + x, 0) / xs.length;
    const s = Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / Math.max(1, xs.length - 1));
    return { m, s };
  };
  const passes = (xs: number[]) => {
    const { m, s } = stats(xs);
    return m + (1.959964 * s) / Math.sqrt(xs.length) < top;
  };
  let tested = 0,
    fixedPasses = 0,
    adjustedPasses = 0,
    fixedN = 0,
    adjustedN = 0;
  for (let k = 0; k < studies; k++) {
    const pilot = Array.from({ length: pilotN }, () => gaussian(rng, trueMeanLog, sdLog));
    const p = stats(pilot);
    const planned = marginTestSize(p.m, p.s, margin, "noninferiority", cap);
    // the test data are drawn whether or not a test runs, so every study uses the generator the same way
    const data = Array.from({ length: cap }, () => gaussian(rng, trueMeanLog, sdLog));
    if (ratioPower(p.m, p.s, planned, margin, "noninferiority") < 0.8) continue;
    tested++;
    const interim = Math.ceil(planned / 2);
    const s2 = stats(data.slice(0, interim)).s;
    const final = Math.max(interim, marginTestSize(p.m, s2, margin, "noninferiority", cap));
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
