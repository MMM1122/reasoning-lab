/**
 * Learning the conditional probability tables of a Bayesian network with known structure from complete data:
 * count, for each parent configuration, how often the node is true, then estimate by maximum likelihood (k / n)
 * or with Laplace (add-one) smoothing, (k + 1) / (n + 2).
 */
import { mulberry32 } from "@/lib/random/rng";
import { getNode, parentIndex, priorSample, topologicalOrder, type Assignment, type BayesNet } from "./bayes";

/** n cases drawn from the network by prior sampling. */
export function sampleCases(bn: BayesNet, n: number, seed: number): Assignment[] {
  const rng = mulberry32(seed);
  const order = topologicalOrder(bn)!;
  return Array.from({ length: n }, () => priorSample(bn, order, rng));
}

export interface CountRow {
  /** cases with this parent configuration */
  n: number;
  /** of those, cases where the node is true */
  k: number;
}

/** Counts per parent configuration for one node (same index order as its CPT). */
export function countRows(bn: BayesNet, cases: Assignment[], id: string): CountRow[] {
  const node = getNode(bn, id);
  const rows: CountRow[] = node.cpt.map(() => ({ n: 0, k: 0 }));
  for (const c of cases) {
    const row = rows[parentIndex(node, c)];
    row.n++;
    if (c[id]) row.k++;
  }
  return rows;
}

/** Maximum likelihood k / n, or null when no case has this parent configuration. */
export const mlEstimate = (r: CountRow): number | null => (r.n ? r.k / r.n : null);
/** Laplace (add-one) smoothing: one imagined true and one imagined false case per configuration. */
export const laplaceEstimate = (r: CountRow): number => (r.k + 1) / (r.n + 2);

export type Estimator = "ml" | "laplace";

/** The network with every CPT entry re-estimated from the cases; an ML entry with no data falls back to 0.5. */
export function learnNet(bn: BayesNet, cases: Assignment[], est: Estimator): BayesNet {
  return {
    nodes: bn.nodes.map((node) => ({
      ...node,
      cpt: countRows(bn, cases, node.id).map((r) => (est === "laplace" ? laplaceEstimate(r) : (mlEstimate(r) ?? 0.5))),
    })),
  };
}

/** Mean absolute difference between the learned and true CPT entries, over all entries of all nodes. */
export function cptError(truth: BayesNet, learned: BayesNet): number {
  let sum = 0,
    count = 0;
  truth.nodes.forEach((node, i) =>
    node.cpt.forEach((p, j) => {
      sum += Math.abs(learned.nodes[i].cpt[j] - p);
      count++;
    }),
  );
  return sum / count;
}

/** True when some entry is learned as exactly 0 or 1 where the truth is strictly between: the learned net calls a possible case impossible. */
export function hasFalseCertainty(truth: BayesNet, learned: BayesNet): boolean {
  return truth.nodes.some((node, i) => node.cpt.some((p, j) => p > 0 && p < 1 && (learned.nodes[i].cpt[j] === 0 || learned.nodes[i].cpt[j] === 1)));
}

export const LEARN_SIZES = [10, 30, 100, 300, 1000, 3000] as const;
export const LEARN_SEEDS = 20;

export interface LearnRow {
  n: number;
  ml: number;
  laplace: number;
  /** seeds (of LEARN_SEEDS) whose ML net calls some possible case impossible */
  mlCertain: number;
}

/** Mean CPT error of both estimators at each number of cases, over seeds 1…LEARN_SEEDS (the first n cases of each seed's sample). */
export function learningCurve(bn: BayesNet, sizes: readonly number[] = LEARN_SIZES, seeds = LEARN_SEEDS): LearnRow[] {
  const max = Math.max(...sizes);
  const samples = Array.from({ length: seeds }, (_, s) => sampleCases(bn, max, s + 1));
  return sizes.map((n) => {
    let ml = 0,
      lap = 0,
      certain = 0;
    for (const cases of samples) {
      const sub = cases.slice(0, n);
      const m = learnNet(bn, sub, "ml");
      ml += cptError(bn, m);
      lap += cptError(bn, learnNet(bn, sub, "laplace"));
      if (hasFalseCertainty(bn, m)) certain++;
    }
    return { n, ml: ml / seeds, laplace: lap / seeds, mlCertain: certain };
  });
}
