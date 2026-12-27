/** Binomial coefficient C(n, k) as a float (exact for the small counts used here). */
function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= Math.min(k, n - k); i++) r = (r * (n - Math.min(k, n - k) + i)) / i;
  return r;
}

/** The exact probability of r runs in a random order of n1 symbols of one kind and n2 of the other (Wald–Wolfowitz). */
export function runsProbability(r: number, n1: number, n2: number): number {
  if (n1 === 0 || n2 === 0) return r === 1 ? 1 : 0;
  const all = choose(n1 + n2, n1);
  if (r % 2 === 0) {
    const k = r / 2;
    return (2 * choose(n1 - 1, k - 1) * choose(n2 - 1, k - 1)) / all;
  }
  const k = (r - 1) / 2;
  return (choose(n1 - 1, k) * choose(n2 - 1, k - 1) + choose(n1 - 1, k - 1) * choose(n2 - 1, k)) / all;
}

export interface RunsTest {
  n1: number;
  n2: number;
  runs: number;
  /** the mean number of runs if the order were random */
  expected: number;
  /** exact one-sided p-values: as few runs or fewer (clustering), as many or more (alternation) */
  pFew: number;
  pMany: number;
  /** exact two-sided p-value, twice the smaller tail, at most 1 */
  p: number;
}

/** The Wald–Wolfowitz runs test on a string of "+" and "−"/"-" outcomes, with exact tails. */
export function runsTest(order: string): RunsTest {
  const xs = [...order].filter((c) => c === "+" || c === "-" || c === "−").map((c) => c === "+");
  const n1 = xs.filter((x) => x).length;
  const n2 = xs.length - n1;
  const runs = xs.length === 0 ? 0 : 1 + xs.slice(1).filter((x, i) => x !== xs[i]).length;
  const n = n1 + n2;
  const expected = n === 0 ? 0 : 1 + (2 * n1 * n2) / n;
  const top = n1 === 0 || n2 === 0 ? 1 : 2 * Math.min(n1, n2) + (n1 === n2 ? 0 : 1);
  let pFew = 0;
  let pMany = 0;
  for (let r = 1; r <= top; r++) {
    const q = runsProbability(r, n1, n2);
    if (r <= runs) pFew += q;
    if (r >= runs) pMany += q;
  }
  return { n1, n2, runs, expected, pFew: Math.min(1, pFew), pMany: Math.min(1, pMany), p: Math.min(1, 2 * Math.min(pFew, pMany)) };
}
