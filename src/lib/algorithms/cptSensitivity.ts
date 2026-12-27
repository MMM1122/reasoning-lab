import { enumerationAsk, parentConfigs, type Assignment, type BayesNet } from "./bayes";

/**
 * Sensitivity of a posterior to one CPT entry θ = P(X = true | parents = u). Every term of the joint distribution
 * contains θ, or 1 − θ, or neither, exactly once, so P(Q = true, e) and P(e) are both linear in θ:
 *   P(q, e)(θ) = αθ + β,  P(e)(θ) = γθ + δ,  P(q | e)(θ) = (αθ + β) / (γθ + δ).
 * The coefficients come from two exact evaluations, at θ = 0 and θ = 1. The derivative at θ is (αδ − βγ)/(γθ + δ)²,
 * so the posterior is monotone in θ and its range over [0, 1] is reached at the ends.
 */

export interface CptEntry {
  node: string;
  /** parent configuration index (parents[0] most significant, true = 1) */
  config: number;
}

export function withEntry(bn: BayesNet, e: CptEntry, theta: number): BayesNet {
  return { nodes: bn.nodes.map((n) => (n.id === e.node ? { ...n, cpt: n.cpt.map((v, i) => (i === e.config ? theta : v)) } : n)) };
}

/** P(q, e) and P(e) by enumeration (from the unnormalised result). */
function jointAndEvidence(bn: BayesNet, query: string, evidence: Assignment): { qe: number; e: number } {
  const r = enumerationAsk(bn, query, evidence);
  return { qe: r.unnormalized.true, e: r.evidenceProb };
}

export interface Sensitivity {
  alpha: number;
  beta: number;
  gamma: number;
  delta: number;
}
export function sensitivity(bn: BayesNet, query: string, evidence: Assignment, e: CptEntry): Sensitivity {
  const at0 = jointAndEvidence(withEntry(bn, e, 0), query, evidence);
  const at1 = jointAndEvidence(withEntry(bn, e, 1), query, evidence);
  return { alpha: at1.qe - at0.qe, beta: at0.qe, gamma: at1.e - at0.e, delta: at0.e };
}

export const posteriorAt = (s: Sensitivity, theta: number) => (s.alpha * theta + s.beta) / (s.gamma * theta + s.delta);
export const derivativeAt = (s: Sensitivity, theta: number) => (s.alpha * s.delta - s.beta * s.gamma) / (s.gamma * theta + s.delta) ** 2;

export function allEntries(bn: BayesNet): CptEntry[] {
  return bn.nodes.flatMap((n) => n.cpt.map((_, config) => ({ node: n.id, config })));
}

/** A readable label: P(X | A, ¬B). */
export function entryLabel(bn: BayesNet, e: CptEntry, names: (id: string) => string = (x) => x): string {
  const n = bn.nodes.find((x) => x.id === e.node)!;
  if (!n.parents.length) return `P(${names(n.id)})`;
  const cfg = parentConfigs(n.parents)[e.config];
  return `P(${names(n.id)} | ${n.parents.map((p) => (cfg[p] ? names(p) : `¬${names(p)}`)).join(", ")})`;
}

export interface SensRow {
  entry: CptEntry;
  theta: number;
  posterior: number;
  derivative: number;
  /** posterior at θ = 0 and θ = 1 (when P(e) > 0 there) */
  at0: number | null;
  at1: number | null;
  /** the posterior at θ − 0.01 and θ + 0.01, clamped to [0, 1] */
  down: number;
  up: number;
}
export function sensitivityRows(bn: BayesNet, query: string, evidence: Assignment): SensRow[] {
  return allEntries(bn).map((entry) => {
    const theta = bn.nodes.find((n) => n.id === entry.node)!.cpt[entry.config];
    const s = sensitivity(bn, query, evidence, entry);
    const safe = (t: number) => (s.gamma * t + s.delta > 1e-15 ? posteriorAt(s, t) : null);
    return {
      entry,
      theta,
      posterior: posteriorAt(s, theta),
      derivative: derivativeAt(s, theta),
      at0: safe(0),
      at1: safe(1),
      down: posteriorAt(s, Math.max(0, theta - 0.01)),
      up: posteriorAt(s, Math.min(1, theta + 0.01)),
    };
  });
}
