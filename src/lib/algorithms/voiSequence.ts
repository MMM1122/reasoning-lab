/**
 * Myopic versus non-myopic value of information, on a treat-or-not decision with a sequence of identical tests.
 *
 * A patient is sick with prior probability p. Treating costs 10 whether or not they are sick (a sick patient is cured);
 * not treating costs 100 if they are sick and nothing if not. So EU(treat) = −10, EU(wait) = −100·P(sick), and treating
 * is best when P(sick) > 0.1. Up to N tests may be run, one after another, each costing c; a test is positive with
 * probability a for a sick patient and 1 − a for a healthy one (sensitivity = specificity = a), and the tests are
 * independent given the disease.
 *
 * Myopic: at each point, compute the value of information of ONE more test, E[best EU after its result] − best EU now,
 * and take it only if that exceeds c; otherwise act now. It never considers what a second test could add.
 * Optimal: dynamic programming over the belief and the tests left,
 *   V(b, n) = max( best EU now, −c + Σ_r P(r | b) V(b_r, n − 1) ),  V(b, 0) = best EU now.
 * The value of the whole testing option is V(p, N) − best EU now (non-myopic value of information, net of costs).
 */

export const TREAT_COST = 10;
export const SICK_COST = 100;

export interface VoiCase {
  prior: number;
  accuracy: number;
  cost: number;
  tests: number;
}

export const actNow = (b: number) => Math.max(-TREAT_COST, -SICK_COST * b);
export const bestAction = (b: number): "treat" | "wait" => (-TREAT_COST > -SICK_COST * b ? "treat" : "wait");

/** P(positive | belief b) and the posteriors after a positive and a negative result. */
export function testOutcome(b: number, a: number): { pPos: number; pos: number; neg: number } {
  const pPos = b * a + (1 - b) * (1 - a);
  return { pPos, pos: (b * a) / pPos, neg: (b * (1 - a)) / (1 - pPos) };
}

/** Gross value of one more test (before its cost), from belief b. */
export function oneTestValue(b: number, a: number): number {
  const o = testOutcome(b, a);
  return o.pPos * actNow(o.pos) + (1 - o.pPos) * actNow(o.neg) - actNow(b);
}

export interface PolicyNode {
  belief: number;
  /** "treat" / "wait" to act now, or "test" */
  choice: "treat" | "wait" | "test";
  /** expected utility from here, test costs included */
  value: number;
  /** the gross value of one more test at this point (what a myopic agent compares with c) */
  oneTest: number;
  pos?: PolicyNode;
  neg?: PolicyNode;
  pPos?: number;
}

const EPS = 1e-12;

/** The optimal policy tree. Ties go to acting now. */
export function optimalPolicy(b: number, n: number, a: number, c: number): PolicyNode {
  const now = actNow(b);
  const oneTest = oneTestValue(b, a);
  if (n === 0) return { belief: b, choice: bestAction(b), value: now, oneTest };
  const o = testOutcome(b, a);
  const pos = optimalPolicy(o.pos, n - 1, a, c);
  const neg = optimalPolicy(o.neg, n - 1, a, c);
  const test = -c + o.pPos * pos.value + (1 - o.pPos) * neg.value;
  if (test > now + EPS) return { belief: b, choice: "test", value: test, oneTest, pos, neg, pPos: o.pPos };
  return { belief: b, choice: bestAction(b), value: now, oneTest };
}

/** The myopic policy tree: test only while one more test is worth more than its cost. */
export function myopicPolicy(b: number, n: number, a: number, c: number): PolicyNode {
  const now = actNow(b);
  const oneTest = oneTestValue(b, a);
  if (n === 0 || oneTest <= c + EPS) return { belief: b, choice: bestAction(b), value: now, oneTest };
  const o = testOutcome(b, a);
  const pos = myopicPolicy(o.pos, n - 1, a, c);
  const neg = myopicPolicy(o.neg, n - 1, a, c);
  return { belief: b, choice: "test", value: -c + o.pPos * pos.value + (1 - o.pPos) * neg.value, oneTest, pos, neg, pPos: o.pPos };
}

/** Expected number of tests run by a policy. */
export function expectedTests(node: PolicyNode): number {
  if (node.choice !== "test") return 0;
  return 1 + node.pPos! * expectedTests(node.pos!) + (1 - node.pPos!) * expectedTests(node.neg!);
}

export interface VoiRow {
  prior: number;
  cost: number;
  none: number;
  myopic: number;
  optimal: number;
  myopicTests: number;
  optimalTests: number;
}

export const VOI_PRIORS = [0.01, 0.02, 0.04, 0.08, 0.15, 0.3] as const;
export const VOI_COSTS = [0.5, 1, 2] as const;
export const VOI_ACCURACY = 0.8;
export const VOI_TESTS = 3;

export function voiTable(): VoiRow[] {
  const rows: VoiRow[] = [];
  for (const cost of VOI_COSTS)
    for (const prior of VOI_PRIORS) {
      const m = myopicPolicy(prior, VOI_TESTS, VOI_ACCURACY, cost);
      const o = optimalPolicy(prior, VOI_TESTS, VOI_ACCURACY, cost);
      rows.push({ prior, cost, none: actNow(prior), myopic: m.value, optimal: o.value, myopicTests: expectedTests(m), optimalTests: expectedTests(o) });
    }
  return rows;
}
