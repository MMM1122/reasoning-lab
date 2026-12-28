/**
 * Learning the structure of a small Bayesian network from complete data by scoring every directed acyclic graph.
 * Over three binary variables A, B, C there are 25 DAGs, so all of them can be scored exactly.
 *
 * Scores (natural logarithms), for data D of N cases:
 *   log-likelihood LL(G) = Σ_nodes Σ_parent configs j Σ_values k  N_jk · ln(N_jk / N_j)   (CPTs at their maximum-likelihood values)
 *   AIC(G) = LL(G) − params(G)
 *   BIC(G) = LL(G) − (ln N / 2) · params(G)
 * where params(G) = Σ_nodes 2^|parents|, the number of free CPT entries. Higher is better for all three.
 *
 * Graphs with the same skeleton and the same v-structures (a → c ← b with a, b not adjacent) are Markov equivalent:
 * they represent the same independencies, give the same maximum likelihood and have the same number of parameters,
 * so no score computed from data can tell them apart. Picks are therefore compared by equivalence class.
 */
import { mulberry32 } from "@/lib/random/rng";

export const SL_VARS = ["A", "B", "C"] as const;
export type SlVar = (typeof SL_VARS)[number];

/** A DAG as a parent list for each variable (parents in A, B, C order). */
export type SlGraph = Record<SlVar, SlVar[]>;

const PAIRS: [SlVar, SlVar][] = [
  ["A", "B"],
  ["A", "C"],
  ["B", "C"],
];

function acyclic(g: SlGraph): boolean {
  const state: Record<string, number> = {};
  const visit = (v: SlVar): boolean => {
    if (state[v] === 1) return false;
    if (state[v] === 2) return true;
    state[v] = 1;
    for (const p of g[v]) if (!visit(p)) return false;
    state[v] = 2;
    return true;
  };
  return SL_VARS.every((v) => visit(v));
}

/** All 25 DAGs over A, B, C, in order of the number of edges, then by enumeration order. */
export function allDags(): SlGraph[] {
  const out: SlGraph[] = [];
  // each pair: 0 = no edge, 1 = first → second, 2 = second → first
  for (let code = 0; code < 27; code++) {
    const g: SlGraph = { A: [], B: [], C: [] };
    let c = code;
    for (const [x, y] of PAIRS) {
      const d = c % 3;
      c = Math.floor(c / 3);
      if (d === 1) g[y].push(x);
      if (d === 2) g[x].push(y);
    }
    for (const v of SL_VARS) g[v].sort();
    if (acyclic(g)) out.push(g);
  }
  return out.sort((a, b) => edgeCount(a) - edgeCount(b));
}

export const edgeCount = (g: SlGraph) => SL_VARS.reduce((s, v) => s + g[v].length, 0);
export const paramCount = (g: SlGraph) => SL_VARS.reduce((s, v) => s + (1 << g[v].length), 0);

/** Edges written as "A→B, B→C", or "no edges". */
export function graphLabel(g: SlGraph): string {
  const edges: string[] = [];
  for (const [x, y] of PAIRS) {
    if (g[y].includes(x)) edges.push(`${x}→${y}`);
    if (g[x].includes(y)) edges.push(`${y}→${x}`);
  }
  return edges.length ? edges.join(", ") : "no edges";
}

/** Equivalence-class key: the skeleton plus the v-structures. */
export function classKey(g: SlGraph): string {
  const adj = (x: SlVar, y: SlVar) => g[x].includes(y) || g[y].includes(x);
  const skeleton = PAIRS.filter(([x, y]) => adj(x, y)).map(([x, y]) => x + y);
  const vs: string[] = [];
  for (const c of SL_VARS) {
    const ps = g[c];
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) if (!adj(ps[i], ps[j])) vs.push(`${ps[i]}${c}${ps[j]}`);
  }
  return `${skeleton.join(" ") || "-"}|${vs.join(" ")}`;
}

/** The true networks: a structure and its CPTs, P(var = true | parents) with parents[0] the most significant bit, true = 1. */
export interface SlTruth {
  key: "chain" | "collider" | "weak";
  graph: SlGraph;
  cpt: Record<SlVar, number[]>;
}

export const SL_TRUTHS: SlTruth[] = [
  { key: "chain", graph: { A: [], B: ["A"], C: ["B"] }, cpt: { A: [0.5], B: [0.3, 0.8], C: [0.2, 0.7] } },
  { key: "collider", graph: { A: [], B: [], C: ["A", "B"] }, cpt: { A: [0.5], B: [0.5], C: [0.1, 0.6, 0.6, 0.9] } },
  { key: "weak", graph: { A: [], B: ["A"], C: ["B"] }, cpt: { A: [0.5], B: [0.3, 0.8], C: [0.4, 0.55] } },
];

export const slTruth = (key: SlTruth["key"]) => SL_TRUTHS.find((t) => t.key === key)!;

/** A case as a 3-bit number: A is bit 2, B bit 1, C bit 0. */
const bit = (v: SlVar) => 2 - SL_VARS.indexOf(v);
const has = (row: number, v: SlVar) => ((row >> bit(v)) & 1) === 1;

/** Counts of each of the 8 joint values (A is bit 2, B bit 1, C bit 0) in n cases drawn from a true network with seed 13000 + s. The cases are nested: a seed's first 50 cases are its 20 cases plus 30 more. */
export function slCounts(truth: SlTruth, n: number, s: number): number[] {
  const rng = mulberry32(13000 + s);
  const counts = new Array(8).fill(0);
  for (let i = 0; i < n; i++) {
    let row = 0;
    for (const v of SL_VARS) {
      let idx = 0;
      for (const p of truth.graph[v]) idx = idx * 2 + (has(row, p) ? 1 : 0);
      if (rng() < truth.cpt[v][idx]) row |= 1 << bit(v);
    }
    counts[row]++;
  }
  return counts;
}

/** Maximum log-likelihood of the counts under a graph (natural log; 0 · ln 0 = 0). */
export function logLik(g: SlGraph, counts: number[]): number {
  let ll = 0;
  for (const v of SL_VARS) {
    const ps = g[v];
    const nj = new Array(1 << ps.length).fill(0);
    const njt = new Array(1 << ps.length).fill(0);
    counts.forEach((c, row) => {
      let idx = 0;
      for (const p of ps) idx = idx * 2 + (has(row, p) ? 1 : 0);
      nj[idx] += c;
      if (has(row, v)) njt[idx] += c;
    });
    nj.forEach((n, j) => {
      const t = njt[j],
        f = n - t;
      if (t > 0) ll += t * Math.log(t / n);
      if (f > 0) ll += f * Math.log(f / n);
    });
  }
  return ll;
}

export type SlScore = "ll" | "aic" | "bic";

export function penalty(score: SlScore, g: SlGraph, n: number): number {
  if (score === "ll") return 0;
  return (score === "aic" ? 1 : Math.log(n) / 2) * paramCount(g);
}

export interface ScoredGraph {
  graph: SlGraph;
  label: string;
  cls: string;
  params: number;
  ll: number;
  aic: number;
  bic: number;
}

/** Every DAG with its scores on the counts. */
export function scoreAll(counts: number[]): ScoredGraph[] {
  const n = counts.reduce((a, b) => a + b, 0);
  return allDags().map((g) => {
    const ll = logLik(g, counts);
    return { graph: g, label: graphLabel(g), cls: classKey(g), params: paramCount(g), ll, aic: ll - penalty("aic", g, n), bic: ll - penalty("bic", g, n) };
  });
}

/** The graph a score picks: the highest score, ties going to the earlier graph (fewer edges). Scores within 1e-9 count as tied. */
export function pick(scored: ScoredGraph[], score: SlScore): ScoredGraph {
  let best = scored[0];
  for (const s of scored) if (s[score] > best[score] + 1e-9) best = s;
  return best;
}

export const SL_SIZES = [20, 50, 100, 200, 500, 1000, 2000, 5000] as const;
export const SL_SEEDS = 20;

export interface SlRow {
  truth: SlTruth["key"];
  n: number;
  /** seeds (of SL_SEEDS) whose pick is in the true graph's equivalence class */
  ll: number;
  aic: number;
  bic: number;
  /** seeds where BIC picks a class with fewer edges than the truth */
  bicFewer: number;
  /** seeds where AIC picks a class with more edges than the truth */
  aicMore: number;
}

export function slRow(truth: SlTruth, n: number, seeds = SL_SEEDS): SlRow {
  const target = classKey(truth.graph);
  const edges = edgeCount(truth.graph);
  const row: SlRow = { truth: truth.key, n, ll: 0, aic: 0, bic: 0, bicFewer: 0, aicMore: 0 };
  for (let s = 1; s <= seeds; s++) {
    const scored = scoreAll(slCounts(truth, n, s));
    for (const sc of ["ll", "aic", "bic"] as SlScore[]) if (pick(scored, sc).cls === target) row[sc]++;
    const b = edgeCount(pick(scored, "bic").graph);
    if (b < edges) row.bicFewer++;
    if (edgeCount(pick(scored, "aic").graph) > edges) row.aicMore++;
  }
  return row;
}

export const slTable = (sizes: readonly number[] = SL_SIZES, seeds = SL_SEEDS) => SL_TRUTHS.flatMap((t) => sizes.map((n) => slRow(t, n, seeds)));
