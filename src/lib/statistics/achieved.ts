import { mulberry32 } from "@/lib/random/rng";
import { lnFactorial, seedsForPower, signTestP, sprtPower } from "@/lib/statistics/power";
import { achievedPower, type AchievedPower } from "@/lib/statistics/reestimateSim";
import type { PreregPlan } from "@/lib/persistence/prereg";

/**
 * Achieved power for sign-test plans, by simulation: take the pilot's per-instance win and loss rates as the truth,
 * draw fresh pilots of `pilotN` instances, size each test as the calculator does (80% power, exact sign test), run it
 * on fresh instances, and count a pass when p < alpha with more wins than losses. A pilot that shows no edge, or asks
 * for more than 4,000 instances, runs no test. Sizes are cached by pilot counts, which repeat often.
 */
export function signAchievedPower(rescue: number, loss: number, pilotN: number, studies = 1000, seed = 49, alpha = 0.05): AchievedPower {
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
    if (!sizes.has(key)) sizes.set(key, seedsForPower(w / pilotN, l / pilotN));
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
  if (plan.kind === "sign" && plan.rescue !== undefined && plan.loss !== undefined) out = signAchievedPower(plan.rescue, plan.loss, plan.pilotN, 1000, 49, plan.alpha);
  else if (plan.kind === "ratio" && plan.meanLog !== undefined && plan.sdLog !== undefined)
    out = achievedPower(plan.meanLog, plan.sdLog, plan.margin, plan.marginKind ?? "equivalence", plan.reestimate ? (plan.cap ?? 400) : 400, plan.pilotN);
  else if (plan.kind === "sprt") out = sprtAchievedPower(plan.p1, plan.n, plan.pilotN, plan.alpha, plan.beta);
  cache.set(key, out);
  return out;
}
