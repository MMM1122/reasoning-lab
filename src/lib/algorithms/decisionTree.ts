/**
 * Decision-tree learning (ID3-style) for a binary class with binary features.
 *
 * Each node splits on the feature with the largest information gain, the drop in class entropy
 * from the node to the weighted average of its two children. Growth stops at a pure node, when no
 * split gains anything, or at the depth limit; a leaf predicts with the Laplace-smoothed share of
 * spam among its examples. Ties between features go to the one listed first.
 */
import { NB_SCENARIOS, NB_SEEDS, NB_SIZES, NB_TEST, nbPosterior, sampleExamples, trainNb, type Example, type NbKey } from "./naiveBayes";

/** Entropy in bits of a class split with `pos` of `n` positive. */
export function entropy(pos: number, n: number): number {
  if (n === 0 || pos === 0 || pos === n) return 0;
  const p = pos / n;
  return -p * Math.log2(p) - (1 - p) * Math.log2(1 - p);
}

export function informationGain(rows: Example[], feature: number): number {
  const n = rows.length;
  const pos = rows.filter((r) => r.spam).length;
  const yes = rows.filter((r) => r.f[feature]);
  const no = rows.filter((r) => !r.f[feature]);
  const h = (rs: Example[]) => entropy(rs.filter((r) => r.spam).length, rs.length);
  return entropy(pos, n) - (yes.length / n) * h(yes) - (no.length / n) * h(no);
}

export type TreeNode =
  | { kind: "leaf"; n: number; nSpam: number; p: number }
  | { kind: "split"; feature: number; gain: number; entropy: number; n: number; nSpam: number; yes: TreeNode; no: TreeNode };

const EPS = 1e-12;

export function growTree(rows: Example[], k: number, maxDepth: number, depth = 0, used: number[] = []): TreeNode {
  const n = rows.length;
  const nSpam = rows.filter((r) => r.spam).length;
  const leaf: TreeNode = { kind: "leaf", n, nSpam, p: (nSpam + 1) / (n + 2) };
  if (depth >= maxDepth || nSpam === 0 || nSpam === n) return leaf;
  let best = -1,
    bestGain = EPS;
  for (let i = 0; i < k; i++) {
    if (used.includes(i)) continue;
    const g = informationGain(rows, i);
    if (g > bestGain + EPS) {
      best = i;
      bestGain = g;
    }
  }
  if (best < 0) return leaf;
  const yes = rows.filter((r) => r.f[best]);
  const no = rows.filter((r) => !r.f[best]);
  return {
    kind: "split",
    feature: best,
    gain: bestGain,
    entropy: entropy(nSpam, n),
    n,
    nSpam,
    yes: growTree(yes, k, maxDepth, depth + 1, [...used, best]),
    no: growTree(no, k, maxDepth, depth + 1, [...used, best]),
  };
}

export function treeProb(t: TreeNode, f: boolean[]): number {
  while (t.kind === "split") t = f[t.feature] ? t.yes : t.no;
  return t.p;
}

export function treeStats(t: TreeNode): { leaves: number; depth: number; features: number[] } {
  if (t.kind === "leaf") return { leaves: 1, depth: 0, features: [] };
  const a = treeStats(t.yes),
    b = treeStats(t.no);
  return { leaves: a.leaves + b.leaves, depth: 1 + Math.max(a.depth, b.depth), features: [...new Set([t.feature, ...a.features, ...b.features])].sort((x, y) => x - y) };
}

export const TREE_DEPTHS = [1, 2, 3, 4];

export interface TreeRow {
  scenario: NbKey;
  size: number;
  /** mean test accuracy of trees with each depth limit, then of naive Bayes */
  tree: number[];
  nb: number;
}

export function treeTable(sizes = NB_SIZES, seeds = NB_SEEDS): TreeRow[] {
  const out: TreeRow[] = [];
  for (const scenario of ["independent", "copied"] as NbKey[]) {
    const s = NB_SCENARIOS[scenario];
    const k = s.features.length;
    for (const size of sizes) {
      const acc = TREE_DEPTHS.map(() => 0);
      let nb = 0;
      for (let seed = 1; seed <= seeds; seed++) {
        const train = sampleExamples(s, size, seed);
        const trees = TREE_DEPTHS.map((d) => growTree(train, k, d));
        const m = trainNb(train, k);
        for (const ex of sampleExamples(s, NB_TEST, 100000 + seed)) {
          trees.forEach((t, i) => (acc[i] += (treeProb(t, ex.f) > 0.5) === ex.spam ? 1 : 0));
          nb += (nbPosterior(m, ex.f).posterior > 0.5) === ex.spam ? 1 : 0;
        }
      }
      const tot = seeds * NB_TEST;
      out.push({ scenario, size, tree: acc.map((a) => a / tot), nb: nb / tot });
    }
  }
  return out;
}
