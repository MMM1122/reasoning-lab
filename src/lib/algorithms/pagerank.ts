/**
 * PageRank as the stationary distribution of a Markov chain. A random surfer on page i follows one of i's links
 * uniformly at random with probability d (the damping factor) and jumps to a uniformly random page with
 * probability 1 − d. A page with no out-links (a dangling page) needs a rule: here the surfer either jumps to a
 * uniformly random page ("spread", the usual fix), or the probability mass is simply lost ("drop", which shows why a
 * rule is needed). Power iteration propagates the surfer's distribution step by step from a start page; the
 * stationary distribution is also found directly by solving (I − d Mᵀ) r = (1 − d)/n · 1 with Gaussian elimination.
 */

export interface LinkGraph {
  pages: string[];
  /** out-links by page index */
  out: number[][];
}

export type Dangling = "spread" | "drop";

/** Parse lines such as "A: B C" (A links to B and C). Pages only mentioned as targets are added with no out-links. */
export function parseLinks(src: string): LinkGraph | { error: string } {
  const pages: string[] = [];
  const index = (p: string) => {
    if (!pages.includes(p)) pages.push(p);
    return pages.indexOf(p);
  };
  const outs = new Map<number, Set<number>>();
  for (const raw of src.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^([A-Za-z0-9_]+)\s*:\s*(.*)$/.exec(line);
    if (!m) return { error: `cannot read "${line}": write a page, a colon and the pages it links to` };
    const from = index(m[1]);
    const set = outs.get(from) ?? new Set<number>();
    for (const to of m[2].split(/[\s,]+/).filter(Boolean)) {
      if (!/^[A-Za-z0-9_]+$/.test(to)) return { error: `"${to}" is not a page name` };
      const j = index(to);
      if (j !== from) set.add(j);
    }
    outs.set(from, set);
  }
  if (pages.length < 2) return { error: "give at least two pages" };
  if (pages.length > 12) return { error: "at most 12 pages" };
  return { pages, out: pages.map((_, i) => [...(outs.get(i) ?? [])].sort((a, b) => a - b)) };
}

/** One step of the surfer's distribution. */
export function prStep(g: LinkGraph, r: number[], d: number, dangling: Dangling): number[] {
  const n = g.pages.length;
  const next = new Array(n).fill(0);
  let lost = 0;
  g.out.forEach((targets, i) => {
    if (targets.length === 0) lost += r[i];
    else for (const j of targets) next[j] += (d * r[i]) / targets.length;
  });
  const total = r.reduce((a, b) => a + b, 0);
  for (let j = 0; j < n; j++) next[j] += ((1 - d) * total) / n + (dangling === "spread" ? (d * lost) / n : 0);
  return next;
}

export const L1 = (a: number[], b: number[]) => a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0);

export interface PowerResult {
  history: number[][];
  /** iterations until the L1 change fell below tol, or null if it never did within the cap */
  converged: number | null;
  /** late-iteration ratio of successive L1 changes, an estimate of the second-largest eigenvalue's size */
  ratio: number | null;
  rank: number[];
}

export const PR_TOL = 1e-6;
export const PR_CAP = 3000;

export function powerIteration(g: LinkGraph, d: number, dangling: Dangling, start = 0, tol = PR_TOL, cap = PR_CAP): PowerResult {
  const n = g.pages.length;
  let r: number[] = Array.from({ length: n }, (_, i) => (i === start ? 1 : 0));
  const history = [r];
  const changes: number[] = [];
  let converged: number | null = null;
  for (let k = 1; k <= cap; k++) {
    const next = prStep(g, r, d, dangling);
    const c = L1(next, r);
    changes.push(c);
    r = next;
    history.push(r);
    if (c < tol) {
      converged = k;
      break;
    }
  }
  // the ratio of successive changes settles at |λ₂| when one eigenvalue dominates; use the last pair with a measurable change
  let ratio: number | null = null;
  for (let k = changes.length - 1; k >= 1; k--)
    if (changes[k - 1] > 1e-13 && changes[k] > 1e-14) {
      ratio = changes[k] / changes[k - 1];
      break;
    }
  return { history, converged, ratio, rank: r };
}

/** Solve (I − d Mᵀ) r = (1 − d)/n · 1, with dangling pages spread uniformly; null if the system is singular. */
export function directRank(g: LinkGraph, d: number): number[] | null {
  const n = g.pages.length;
  // A[j][i] = δ_ij − d · P(i → j)
  const A = Array.from({ length: n }, (_, j) => Array.from({ length: n + 1 }, (_, i) => (i === n ? (1 - d) / n : i === j ? 1 : 0)));
  g.out.forEach((targets, i) => {
    if (targets.length === 0) for (let j = 0; j < n; j++) A[j][i] -= d / n;
    else for (const j of targets) A[j][i] -= d / targets.length;
  });
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-12) return null;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k];
    }
  }
  return A.map((row, i) => row[n] / row[i]);
}

export const PR_GRAPHS: { id: string; src: string }[] = [
  { id: "web", src: "A: B C\nB: C\nC: A\nD: C\nE: A D\nF: E" },
  { id: "dangling", src: "A: B C\nB: C D\nC: A\nD:\nE: D" },
  { id: "traps", src: "A: B\nB: A\nC: D\nD: C\nE: A C" },
  { id: "cycle", src: "A: B\nB: C\nC: D\nD: A" },
];
export const PR_DAMPINGS = [0.5, 0.85, 0.95, 0.99, 1];

export interface PrCell {
  d: number;
  converged: number | null;
  ratio: number | null;
  /** largest difference between the power-iteration result and the direct solve, or null when there is no unique solution */
  gap: number | null;
  /** total rank left after iterating (below 1 when mass leaks) */
  total: number;
}
export interface PrRow {
  graph: string;
  dangling: Dangling;
  cells: PrCell[];
}

const r4 = (x: number) => Math.round(x * 10000) / 10000;

export function prRow(id: string, dangling: Dangling = "spread"): PrRow {
  const g = parseLinks(PR_GRAPHS.find((x) => x.id === id)!.src) as LinkGraph;
  return {
    graph: id,
    dangling,
    cells: PR_DAMPINGS.map((d) => {
      const p = powerIteration(g, d, dangling);
      const direct = dangling === "spread" ? directRank(g, d) : null;
      return { d, converged: p.converged, ratio: p.ratio === null ? null : r4(p.ratio), gap: direct ? Math.max(...direct.map((x, i) => Math.abs(x - p.rank[i]))) < 1e-5 ? 0 : r4(Math.max(...direct.map((x, i) => Math.abs(x - p.rank[i])))) : null, total: r4(p.rank.reduce((a, b) => a + b, 0)) };
    }),
  };
}
