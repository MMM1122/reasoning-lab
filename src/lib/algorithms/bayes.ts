/**
 * Discrete Bayesian networks over binary variables.
 * Exact inference by enumeration and variable elimination; rejection sampling; d-separation.
 */
import { mulberry32 } from "@/lib/random/rng";

export interface BNNode {
  id: string;
  name: string;
  parents: string[];
  /** cpt[i] = P(node = true | parents in configuration i). Configuration index: parents[0] is the most significant bit, true = 1. */
  cpt: number[];
  x: number;
  y: number;
}

export interface BayesNet {
  nodes: BNNode[];
}

export type Assignment = Record<string, boolean>;

export function parentIndex(node: BNNode, a: Assignment): number {
  let idx = 0;
  for (const p of node.parents) idx = idx * 2 + (a[p] ? 1 : 0);
  return idx;
}

export function parentConfigs(parents: string[]): Assignment[] {
  const n = parents.length;
  return Array.from({ length: 1 << n }, (_, i) => Object.fromEntries(parents.map((p, k) => [p, Boolean((i >> (n - 1 - k)) & 1)])));
}

export function getNode(bn: BayesNet, id: string): BNNode {
  const n = bn.nodes.find((x) => x.id === id);
  if (!n) throw new Error(`Unknown variable ${id}`);
  return n;
}

/** Returns a topological order, or null if the graph contains a directed cycle. */
export function topologicalOrder(bn: BayesNet): string[] | null {
  const indeg: Record<string, number> = {};
  for (const n of bn.nodes) indeg[n.id] = n.parents.length;
  const order: string[] = [];
  const queue = bn.nodes.filter((n) => n.parents.length === 0).map((n) => n.id);
  while (queue.length) {
    const u = queue.shift()!;
    order.push(u);
    for (const n of bn.nodes)
      if (n.parents.includes(u)) {
        indeg[n.id]--;
        if (indeg[n.id] === 0) queue.push(n.id);
      }
  }
  return order.length === bn.nodes.length ? order : null;
}

export const isAcyclic = (bn: BayesNet) => topologicalOrder(bn) !== null;

/** Would adding parent → child create a cycle? */
export function wouldCreateCycle(bn: BayesNet, parent: string, child: string): boolean {
  if (parent === child) return true;
  const test: BayesNet = {
    nodes: bn.nodes.map((n) => (n.id === child && !n.parents.includes(parent) ? { ...n, parents: [...n.parents, parent], cpt: [] } : n)),
  };
  return !isAcyclic(test);
}

/** Validate the network: acyclic, every CPT has 2^|parents| entries in [0,1]. Throws on violation. */
export function validate(bn: BayesNet): void {
  if (!isAcyclic(bn)) throw new Error("Bayesian network must be a directed acyclic graph");
  for (const n of bn.nodes) {
    if (n.cpt.length !== 1 << n.parents.length) throw new Error(`CPT of ${n.id} has wrong size`);
    for (const p of n.cpt) if (!(p >= 0 && p <= 1)) throw new Error(`CPT of ${n.id} has an entry outside [0,1]`);
    for (const p of n.parents) getNode(bn, p);
  }
}

/** Add a parent to a node and expand its CPT (new parent initially has no effect). */
export function addEdge(bn: BayesNet, parent: string, child: string): BayesNet {
  if (wouldCreateCycle(bn, parent, child)) throw new Error("Edge would create a directed cycle");
  return {
    nodes: bn.nodes.map((n) => {
      if (n.id !== child || n.parents.includes(parent)) return n;
      const cpt: number[] = [];
      for (const p of n.cpt) cpt.push(p, p); // new parent is least significant bit
      return { ...n, parents: [...n.parents, parent], cpt };
    }),
  };
}

export function removeEdge(bn: BayesNet, parent: string, child: string): BayesNet {
  return {
    nodes: bn.nodes.map((n) => {
      if (n.id !== child) return n;
      const k = n.parents.indexOf(parent);
      if (k < 0) return n;
      const m = n.parents.length;
      const cpt: number[] = [];
      for (let i = 0; i < n.cpt.length; i++) if (((i >> (m - 1 - k)) & 1) === 0) cpt.push(n.cpt[i]);
      return { ...n, parents: n.parents.filter((p) => p !== parent), cpt };
    }),
  };
}

export function probOf(node: BNNode, value: boolean, a: Assignment): number {
  const p = node.cpt[parentIndex(node, a)];
  return value ? p : 1 - p;
}

/** P(x1, ..., xn) = Π_i P(xi | parents(Xi)) */
export function jointProbability(bn: BayesNet, a: Assignment): number {
  let p = 1;
  for (const n of bn.nodes) p *= probOf(n, a[n.id], a);
  return p;
}

export interface JointRow {
  assignment: Assignment;
  p: number;
  consistent: boolean;
}

/** Full joint distribution (2^n rows). Only for small networks. */
export function fullJoint(bn: BayesNet, evidence: Assignment = {}): JointRow[] {
  const ids = bn.nodes.map((n) => n.id);
  if (ids.length > 12) throw new Error("Too many variables for the full joint table");
  return parentConfigs(ids).map((a) => ({ assignment: a, p: jointProbability(bn, a), consistent: Object.entries(evidence).every(([k, v]) => a[k] === v) }));
}

export interface EnumerationResult {
  /** P(query = true | evidence) */
  posterior: number;
  unnormalized: { true: number; false: number };
  /** P(evidence) */
  evidenceProb: number;
  rowsSummed: number;
}

/** Exact inference by enumerating the hidden variables. */
export function enumerationAsk(bn: BayesNet, query: string, evidence: Assignment): EnumerationResult {
  validate(bn);
  const order = topologicalOrder(bn)!;
  let rows = 0;
  const enumerateAll = (i: number, a: Assignment): number => {
    if (i === order.length) {
      rows++;
      return 1;
    }
    const id = order[i];
    const node = getNode(bn, id);
    if (id in a) return probOf(node, a[id], a) * enumerateAll(i + 1, a);
    let total = 0;
    for (const v of [true, false]) total += probOf(node, v, { ...a, [id]: v }) * enumerateAll(i + 1, { ...a, [id]: v });
    return total;
  };
  const pt = query in evidence ? (evidence[query] ? enumerateAll(0, evidence) : 0) : enumerateAll(0, { ...evidence, [query]: true });
  const pf = query in evidence ? (evidence[query] ? 0 : enumerateAll(0, evidence)) : enumerateAll(0, { ...evidence, [query]: false });
  const z = pt + pf;
  return { posterior: z > 0 ? pt / z : NaN, unnormalized: { true: pt, false: pf }, evidenceProb: z, rowsSummed: rows };
}

export function priorMarginals(bn: BayesNet): Record<string, number> {
  return Object.fromEntries(bn.nodes.map((n) => [n.id, enumerationAsk(bn, n.id, {}).posterior]));
}

export function posteriorMarginals(bn: BayesNet, evidence: Assignment): Record<string, number> {
  return Object.fromEntries(bn.nodes.map((n) => [n.id, n.id in evidence ? (evidence[n.id] ? 1 : 0) : enumerationAsk(bn, n.id, evidence).posterior]));
}

/* ---------------- Variable elimination ---------------- */

export interface Factor {
  name: string;
  vars: string[];
  /** values[i]: index bits follow vars order, vars[0] most significant, true = 1 */
  values: number[];
}

function assignmentAt(vars: string[], i: number): Assignment {
  const n = vars.length;
  return Object.fromEntries(vars.map((v, k) => [v, Boolean((i >> (n - 1 - k)) & 1)]));
}
function indexOf(vars: string[], a: Assignment): number {
  let i = 0;
  for (const v of vars) i = i * 2 + (a[v] ? 1 : 0);
  return i;
}

export function cptFactor(node: BNNode, evidence: Assignment): Factor {
  const all = [...node.parents, node.id];
  const free = all.filter((v) => !(v in evidence));
  const values = Array.from({ length: 1 << free.length }, (_, i) => {
    const a = { ...evidence, ...assignmentAt(free, i) };
    return probOf(node, a[node.id], a);
  });
  return { name: `f(${all.join(",")})`, vars: free, values };
}

export function multiply(f: Factor, g: Factor): Factor {
  const vars = [...f.vars, ...g.vars.filter((v) => !f.vars.includes(v))];
  const values = Array.from({ length: 1 << vars.length }, (_, i) => {
    const a = assignmentAt(vars, i);
    return f.values[indexOf(f.vars, a)] * g.values[indexOf(g.vars, a)];
  });
  return { name: "", vars, values };
}

export function sumOut(f: Factor, v: string): Factor {
  const vars = f.vars.filter((x) => x !== v);
  const values = Array.from({ length: 1 << vars.length }, (_, i) => {
    const a = assignmentAt(vars, i);
    return f.values[indexOf(f.vars, { ...a, [v]: true })] + f.values[indexOf(f.vars, { ...a, [v]: false })];
  });
  return { name: "", vars, values };
}

export interface VEStep {
  eliminate: string;
  multiplied: string[];
  result: Factor;
}

export interface VEResult {
  posterior: number;
  initialFactors: Factor[];
  steps: VEStep[];
  finalFactor: Factor;
  order: string[];
  maxFactorSize: number;
}

/** Variable elimination. `order` lists the hidden variables to sum out; defaults to reverse topological order. */
export function variableElimination(bn: BayesNet, query: string, evidence: Assignment, order?: string[]): VEResult {
  validate(bn);
  if (query in evidence) {
    const f: Factor = { name: "evidence", vars: [], values: [1] };
    return { posterior: evidence[query] ? 1 : 0, initialFactors: [], steps: [], finalFactor: f, order: [], maxFactorSize: 0 };
  }
  const hidden = bn.nodes.map((n) => n.id).filter((v) => v !== query && !(v in evidence));
  const elim = order ? order.filter((v) => hidden.includes(v)) : topologicalOrder(bn)!.slice().reverse().filter((v) => hidden.includes(v));
  for (const h of hidden) if (!elim.includes(h)) elim.push(h);
  let factors = bn.nodes.map((n) => cptFactor(n, evidence));
  const initialFactors = factors.slice();
  const steps: VEStep[] = [];
  let maxSize = Math.max(...factors.map((f) => f.vars.length));
  let k = 1;
  for (const v of elim) {
    const involved = factors.filter((f) => f.vars.includes(v));
    if (!involved.length) continue;
    let prod = involved[0];
    for (const f of involved.slice(1)) prod = multiply(prod, f);
    maxSize = Math.max(maxSize, prod.vars.length);
    const res = sumOut(prod, v);
    res.name = `τ${k++}(${res.vars.join(",")})`;
    steps.push({ eliminate: v, multiplied: involved.map((f) => f.name), result: res });
    factors = [...factors.filter((f) => !involved.includes(f)), res];
  }
  let final = factors[0];
  for (const f of factors.slice(1)) final = multiply(final, f);
  final = { ...final, name: `f(${query})` };
  const pt = final.values[indexOf(final.vars, { [query]: true })];
  const pf = final.values[indexOf(final.vars, { [query]: false })];
  return { posterior: pt / (pt + pf), initialFactors, steps, finalFactor: final, order: elim, maxFactorSize: maxSize };
}

/* ---------------- Rejection sampling ---------------- */

export interface RejectionResult {
  estimate: number;
  accepted: number;
  rejected: number;
  trace: { n: number; estimate: number }[];
}

export function priorSample(bn: BayesNet, order: string[], rng: () => number): Assignment {
  const a: Assignment = {};
  for (const id of order) {
    const node = getNode(bn, id);
    a[id] = rng() < node.cpt[parentIndex(node, a)];
  }
  return a;
}

export function rejectionSampling(bn: BayesNet, query: string, evidence: Assignment, n: number, seed: number): RejectionResult {
  validate(bn);
  const rng = mulberry32(seed);
  const order = topologicalOrder(bn)!;
  let acc = 0,
    hits = 0;
  const trace: { n: number; estimate: number }[] = [];
  const every = Math.max(1, Math.floor(n / 100));
  for (let i = 1; i <= n; i++) {
    const s = priorSample(bn, order, rng);
    if (Object.entries(evidence).every(([k, v]) => s[k] === v)) {
      acc++;
      if (s[query]) hits++;
    }
    if (i % every === 0) trace.push({ n: i, estimate: acc ? hits / acc : NaN });
  }
  return { estimate: acc ? hits / acc : NaN, accepted: acc, rejected: n - acc, trace };
}

/* ---------------- Likelihood weighting ---------------- */

export interface WeightedResult {
  estimate: number;
  /** effective sample size (Σw)² / Σw² — how many unweighted samples the weighted set is worth */
  ess: number;
  totalWeight: number;
  trace: { n: number; estimate: number }[];
  /** the first few samples with their weights, for display */
  examples: { sample: Assignment; weight: number }[];
}

/**
 * Likelihood weighting: evidence variables are fixed to their observed values instead of sampled,
 * and each sample is weighted by Π P(e_i | parents(E_i)). Every sample is used; none is rejected.
 */
export function likelihoodWeighting(bn: BayesNet, query: string, evidence: Assignment, n: number, seed: number): WeightedResult {
  validate(bn);
  const rng = mulberry32(seed);
  const order = topologicalOrder(bn)!;
  let wTrue = 0,
    wAll = 0,
    wSq = 0;
  const trace: { n: number; estimate: number }[] = [];
  const examples: { sample: Assignment; weight: number }[] = [];
  const every = Math.max(1, Math.floor(n / 100));
  for (let i = 1; i <= n; i++) {
    const a: Assignment = {};
    let w = 1;
    for (const id of order) {
      const node = getNode(bn, id);
      if (id in evidence) {
        a[id] = evidence[id];
        w *= probOf(node, evidence[id], a);
      } else a[id] = rng() < node.cpt[parentIndex(node, a)];
    }
    wAll += w;
    wSq += w * w;
    if (a[query]) wTrue += w;
    if (examples.length < 8) examples.push({ sample: a, weight: w });
    if (i % every === 0) trace.push({ n: i, estimate: wAll ? wTrue / wAll : NaN });
  }
  return { estimate: wAll ? wTrue / wAll : NaN, ess: wSq ? (wAll * wAll) / wSq : 0, totalWeight: wAll, trace, examples };
}

/* ---------------- Gibbs sampling (MCMC) ---------------- */

export interface GibbsResult {
  estimate: number;
  burnIn: number;
  trace: { n: number; estimate: number }[];
  /** the first few resampling steps, for display */
  steps: { variable: string; pTrue: number; value: boolean }[];
}

/** P(X = true | Markov blanket of X), from the CPTs of X and of X's children. */
export function markovBlanketProbability(bn: BayesNet, x: string, a: Assignment): number {
  const node = getNode(bn, x);
  const children = bn.nodes.filter((c) => c.parents.includes(x));
  const score = (v: boolean) => {
    const b = { ...a, [x]: v };
    let p = probOf(node, v, b);
    for (const c of children) p *= probOf(c, b[c.id], b);
    return p;
  };
  const t = score(true),
    f = score(false);
  return t + f === 0 ? 0.5 : t / (t + f);
}

/**
 * Gibbs sampling: start from a state consistent with the evidence, then repeatedly resample each
 * non-evidence variable from P(X | Markov blanket). After burn-in, the fraction of states with
 * query = true estimates the posterior. Samples are correlated, so convergence can be slow when
 * CPT entries are near 0 or 1.
 */
export function gibbsSampling(bn: BayesNet, query: string, evidence: Assignment, n: number, seed: number, burnIn = 100): GibbsResult {
  validate(bn);
  const rng = mulberry32(seed);
  const order = topologicalOrder(bn)!;
  const free = order.filter((id) => !(id in evidence));
  const a: Assignment = { ...evidence };
  for (const id of free) a[id] = rng() < 0.5;
  let hits = 0,
    counted = 0;
  const trace: { n: number; estimate: number }[] = [];
  const steps: GibbsResult["steps"] = [];
  const every = Math.max(1, Math.floor(n / 100));
  for (let i = 1; i <= n + burnIn; i++) {
    for (const x of free) {
      const pt = markovBlanketProbability(bn, x, a);
      a[x] = rng() < pt;
      if (steps.length < 12) steps.push({ variable: x, pTrue: pt, value: a[x] });
    }
    if (i > burnIn) {
      counted++;
      if (a[query]) hits++;
      if (counted % every === 0) trace.push({ n: counted, estimate: hits / counted });
    }
  }
  return { estimate: counted ? hits / counted : NaN, burnIn, trace, steps };
}

/* ---------------- d-separation (reachability / Bayes-ball) ---------------- */

/** Are X and Y d-separated given Z? */
export function dSeparated(bn: BayesNet, x: string, y: string, z: string[]): boolean {
  const Z = new Set(z);
  const children = (v: string) => bn.nodes.filter((n) => n.parents.includes(v)).map((n) => n.id);
  const parents = (v: string) => getNode(bn, v).parents;
  // ancestors of Z (including Z)
  const anc = new Set<string>();
  const stack = [...Z];
  while (stack.length) {
    const v = stack.pop()!;
    if (anc.has(v)) continue;
    anc.add(v);
    stack.push(...parents(v));
  }
  // traverse (node, direction) where "up" = arrived from a child, "down" = arrived from a parent
  const visited = new Set<string>();
  const queue: [string, "up" | "down"][] = [[x, "up"]];
  while (queue.length) {
    const [v, dir] = queue.shift()!;
    const key = v + dir;
    if (visited.has(key)) continue;
    visited.add(key);
    if (v === y && !Z.has(v)) return false;
    if (dir === "up" && !Z.has(v)) {
      for (const p of parents(v)) queue.push([p, "up"]);
      for (const c of children(v)) queue.push([c, "down"]);
    } else if (dir === "down") {
      if (!Z.has(v)) for (const c of children(v)) queue.push([c, "down"]);
      if (anc.has(v)) for (const p of parents(v)) queue.push([p, "up"]);
    }
  }
  return true;
}

export function makeNode(id: string, parents: string[], cpt: number[], x: number, y: number, name = id): BNNode {
  return { id, name, parents, cpt, x, y };
}
