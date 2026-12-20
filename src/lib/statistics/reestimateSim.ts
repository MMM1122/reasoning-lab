import { mulberry32, gaussian } from "@/lib/random/rng";
import { marginTestSize, ratioPower } from "@/lib/statistics/power";

/**
 * A simulation of sample-size re-estimation for a non-inferiority test on log ratios, with the truth known. Each
 * study draws a 30-instance pilot, plans the test from the pilot's mean and SD (80% power, at most `cap`), and is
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

export function simulateReestimation(trueMeanLog: number, sdLog: number, margin: number, studies = 4000, seed = 45, cap = 200): ReestimateSimResult {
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
    const pilot = Array.from({ length: 30 }, () => gaussian(rng, trueMeanLog, sdLog));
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
