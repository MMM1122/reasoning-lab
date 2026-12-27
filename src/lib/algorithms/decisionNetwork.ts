/**
 * A small decision network: test, then treat. Chance node Disease (prior), decision Test, chance node Result
 * (depends on Disease and Test), decision Treat (sees Test and Result), utility on Disease and Treat minus the
 * test's cost. Solved two ways: by checking every policy (one decision function per decision) and by
 * optimising the last decision first (backward induction), which must agree.
 */

export interface TestTreatParams {
  /** P(disease) */
  prior: number;
  /** P(positive | disease) */
  sensitivity: number;
  /** P(positive | no disease) */
  falsePositive: number;
  /** subtracted from the utility when the test is taken */
  testCost: number;
  /** utilities U(disease, treat), indexed [sick][treated] */
  utility: { healthyNo: number; healthyTreat: number; sickNo: number; sickTreat: number };
}

export const TEST_TREAT: TestTreatParams = {
  prior: 0.1,
  sensitivity: 0.9,
  falsePositive: 0.2,
  testCost: 2,
  utility: { healthyNo: 100, healthyTreat: 90, sickNo: 0, sickTreat: 70 },
};

/** What Treat can observe: no test taken, or the test's result. */
export const OBSERVATIONS = ["none", "pos", "neg"] as const;
export type Observation = (typeof OBSERVATIONS)[number];

export interface Policy {
  test: boolean;
  /** the decision function for Treat: an action for each observation */
  treat: Record<Observation, boolean>;
}

export interface PolicyRow {
  policy: Policy;
  eu: number;
  /** a name for what the policy does where it can act, e.g. "test, treat if positive" */
  key: string;
}

const u = (p: TestTreatParams, sick: boolean, treated: boolean) => (sick ? (treated ? p.utility.sickTreat : p.utility.sickNo) : treated ? p.utility.healthyTreat : p.utility.healthyNo);

/** The joint of Disease and the observation for one choice of Test: [sick, observation, probability]. */
export function outcomes(p: TestTreatParams, test: boolean): [boolean, Observation, number][] {
  if (!test) return [[true, "none", p.prior], [false, "none", 1 - p.prior]];
  return [
    [true, "pos", p.prior * p.sensitivity],
    [true, "neg", p.prior * (1 - p.sensitivity)],
    [false, "pos", (1 - p.prior) * p.falsePositive],
    [false, "neg", (1 - p.prior) * (1 - p.falsePositive)],
  ];
}

/** Expected utility of a policy: sum over the chance outcomes of probability × utility, minus the test's cost. */
export function policyEU(p: TestTreatParams, policy: Policy): number {
  return outcomes(p, policy.test).reduce((s, [sick, obs, pr]) => s + pr * u(p, sick, policy.treat[obs]), 0) - (policy.test ? p.testCost : 0);
}

/** What a policy does where it can act: the observations reachable under its own Test choice. */
export function policyKey(policy: Policy): string {
  if (!policy.test) return policy.treat.none ? "no test, treat" : "no test, don't treat";
  const { pos, neg } = policy.treat;
  return pos && neg ? "test, always treat" : pos ? "test, treat if positive" : neg ? "test, treat if negative" : "test, never treat";
}

/** Every policy: 2 choices of Test × 2³ decision functions for Treat = 16. */
export function allPolicies(): Policy[] {
  const out: Policy[] = [];
  for (const test of [false, true])
    for (let bits = 0; bits < 8; bits++) out.push({ test, treat: { none: !!(bits & 1), pos: !!(bits & 2), neg: !!(bits & 4) } });
  return out;
}

/** The distinct policies (those equal where they can act are merged), best first. */
export function rankPolicies(p: TestTreatParams): PolicyRow[] {
  const seen = new Map<string, PolicyRow>();
  for (const policy of allPolicies()) {
    const key = policyKey(policy);
    if (!seen.has(key)) seen.set(key, { policy, eu: policyEU(p, policy), key });
  }
  return [...seen.values()].sort((a, b) => (Math.abs(b.eu - a.eu) > 1e-9 ? b.eu - a.eu : a.key.localeCompare(b.key)));
}

export interface BackwardStep {
  obs: Observation;
  /** P(observation) under that Test choice */
  prob: number;
  /** P(disease | observation) */
  posterior: number;
  euTreat: number;
  euNo: number;
  treat: boolean;
}

/**
 * Backward induction: for each observation, choose Treat to maximise expected utility given the posterior;
 * then choose Test by comparing the two branches' values. Ties go to not treating and not testing.
 */
export function backward(p: TestTreatParams) {
  const branch = (test: boolean) => {
    const out = outcomes(p, test);
    const steps: BackwardStep[] = (test ? (["pos", "neg"] as const) : (["none"] as const)).map((obs) => {
      const prob = out.filter((o) => o[1] === obs).reduce((s, o) => s + o[2], 0);
      const sick = out.find((o) => o[0] && o[1] === obs)![2];
      const posterior = prob > 0 ? sick / prob : 0;
      const euTreat = posterior * p.utility.sickTreat + (1 - posterior) * p.utility.healthyTreat;
      const euNo = posterior * p.utility.sickNo + (1 - posterior) * p.utility.healthyNo;
      return { obs, prob, posterior, euTreat, euNo, treat: euTreat > euNo };
    });
    const value = steps.reduce((s, x) => s + x.prob * Math.max(x.euTreat, x.euNo), 0) - (test ? p.testCost : 0);
    return { steps, value };
  };
  const noTest = branch(false);
  const withTest = branch(true);
  const test = withTest.value > noTest.value;
  return { noTest, withTest, test, value: Math.max(noTest.value, withTest.value) };
}

/** The most the test is worth: the tested branch's value before its cost, minus the untested branch's value. */
export const testWorth = (p: TestTreatParams) => {
  const b = backward({ ...p, testCost: 0 });
  return b.withTest.value - b.noTest.value;
};

export const COST_STEPS = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;
/** The best policy and its expected utility at each test cost. */
export const costSweep = (p: TestTreatParams, costs: readonly number[] = COST_STEPS) =>
  costs.map((c) => {
    const best = rankPolicies({ ...p, testCost: c })[0];
    return { cost: c, key: best.key, eu: best.eu };
  });

/* ---------------- Value of perfect information and value of control for Disease ---------------- */

/** The best expected utility if Disease were observed, for free, before both decisions: no test is needed then. */
export function perfectInfoEU(p: TestTreatParams): number {
  const U = p.utility;
  return p.prior * Math.max(U.sickTreat, U.sickNo) + (1 - p.prior) * Math.max(U.healthyTreat, U.healthyNo);
}

/**
 * The best expected utility if Disease were a decision instead of a chance node (an intervention that sets it, for free).
 * Disease has no parents, so the choice is made with no information and is simply the best value of the two.
 */
export function controlEU(p: TestTreatParams): { eu: number; sick: boolean } {
  const U = p.utility;
  const healthy = Math.max(U.healthyTreat, U.healthyNo),
    sick = Math.max(U.sickTreat, U.sickNo);
  return sick > healthy ? { eu: sick, sick: true } : { eu: healthy, sick: false };
}

export interface ControlRow {
  prior: number;
  /** best expected utility without either, with the test available */
  base: number;
  baseKey: string;
  vpi: number;
  voc: number;
  /** what the test itself is worth before its cost */
  test: number;
}

export const CONTROL_PRIORS = [0.01, 0.05, 0.1, 0.2, 0.3, 0.5] as const;

export function controlRow(p: TestTreatParams): ControlRow {
  const best = rankPolicies(p)[0];
  return { prior: p.prior, base: best.eu, baseKey: best.key, vpi: perfectInfoEU(p) - best.eu, voc: controlEU(p).eu - best.eu, test: testWorth(p) };
}

export const controlTable = (p: TestTreatParams = TEST_TREAT, priors: readonly number[] = CONTROL_PRIORS) => priors.map((prior) => controlRow({ ...p, prior }));
