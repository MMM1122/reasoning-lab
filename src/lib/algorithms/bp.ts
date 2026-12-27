/**
 * Belief propagation (sum-product) on the factor graph of a Bayesian network.
 *
 * Each CPT becomes a factor over the node and its parents. A variable sends a factor the product of
 * the messages from its other factors (times its evidence indicator); a factor sends a variable its
 * table multiplied by the incoming messages from its other variables, summed over those variables.
 * A variable's belief is the normalised product of all its incoming messages. On a polytree the
 * factor graph is a tree and one pass in each direction gives the exact posteriors; with loops the
 * same updates can be iterated ("loopy" belief propagation), which gives an approximation.
 */
import { makeNode, posteriorMarginals, type Assignment, type BayesNet } from "./bayes";

/** a message or belief: [P(true), P(false)], normalised */
export type Msg = [number, number];

export interface Factor {
  id: string;
  /** the child first, then its parents */
  scope: string[];
  /** table over assignments of the scope; bit for scope[0] most significant, true = 1 */
  table: number[];
}

export interface FactorGraph {
  vars: string[];
  factors: Factor[];
  /** edges as [factor index, variable] in factor order, then scope order */
  edges: [number, string][];
  evidence: Assignment;
}

export function factorGraph(bn: BayesNet, evidence: Assignment): FactorGraph {
  const factors: Factor[] = bn.nodes.map((n) => {
    const scope = [n.id, ...n.parents];
    const k = scope.length;
    const table = Array.from({ length: 1 << k }, (_, i) => {
      const child = (i >> (k - 1)) & 1;
      let pi = 0;
      for (let j = 1; j < k; j++) pi = pi * 2 + ((i >> (k - 1 - j)) & 1);
      const p = n.cpt[pi];
      return child ? p : 1 - p;
    });
    return { id: `f${n.id}`, scope, table };
  });
  const edges: [number, string][] = factors.flatMap((f, fi) => f.scope.map((v) => [fi, v] as [number, string]));
  return { vars: bn.nodes.map((n) => n.id), factors, edges, evidence };
}

const norm = ([a, b]: Msg): Msg => {
  const s = a + b;
  return s > 0 ? [a / s, b / s] : [0.5, 0.5];
};
const indicator = (g: FactorGraph, v: string): Msg => (v in g.evidence ? (g.evidence[v] ? [1, 0] : [0, 1]) : [1, 1]);

export const fvKey = (fi: number, v: string) => `f${fi}>${v}`;
export const vfKey = (v: string, fi: number) => `${v}>f${fi}`;

function varToFactor(g: FactorGraph, msgs: Map<string, Msg>, v: string, fi: number): Msg {
  let m = indicator(g, v);
  for (const [fj, w] of g.edges) if (w === v && fj !== fi) {
    const x = msgs.get(fvKey(fj, v)) ?? [0.5, 0.5];
    m = [m[0] * x[0], m[1] * x[1]];
  }
  return norm(m);
}

function factorToVar(g: FactorGraph, msgs: Map<string, Msg>, fi: number, v: string): Msg {
  const f = g.factors[fi];
  const k = f.scope.length;
  const pos = f.scope.indexOf(v);
  const incoming = f.scope.map((w) => (w === v ? null : (msgs.get(vfKey(w, fi)) ?? ([0.5, 0.5] as Msg))));
  const out: Msg = [0, 0];
  for (let i = 0; i < 1 << k; i++) {
    let val = f.table[i];
    for (let j = 0; j < k; j++) if (j !== pos) val *= incoming[j]![((i >> (k - 1 - j)) & 1) === 1 ? 0 : 1];
    out[((i >> (k - 1 - pos)) & 1) === 1 ? 0 : 1] += val;
  }
  return norm(out);
}

export function beliefOf(g: FactorGraph, msgs: Map<string, Msg>, v: string): Msg {
  let m = indicator(g, v);
  for (const [fi, w] of g.edges) if (w === v) {
    const x = msgs.get(fvKey(fi, v)) ?? [0.5, 0.5];
    m = [m[0] * x[0], m[1] * x[1]];
  }
  return norm(m);
}

export interface BpMessage {
  kind: "vf" | "fv";
  from: string;
  to: string;
  value: Msg;
}

/**
 * Exact belief propagation on a tree-shaped factor graph: each message is sent as soon as its sender
 * has heard from all its other neighbours, scanning the edges in order. Returns the messages in the
 * order sent and the final beliefs; throws if the graph has a loop (some messages never become ready).
 */
export function treeBp(g: FactorGraph): { messages: BpMessage[]; beliefs: Record<string, number> } {
  const msgs = new Map<string, Msg>();
  const messages: BpMessage[] = [];
  const total = 2 * g.edges.length;
  while (messages.length < total) {
    let sent = false;
    for (const [fi, v] of g.edges) {
      const k1 = vfKey(v, fi);
      if (!msgs.has(k1) && g.edges.every(([fj, w]) => w !== v || fj === fi || msgs.has(fvKey(fj, v)))) {
        const value = varToFactor(g, msgs, v, fi);
        msgs.set(k1, value);
        messages.push({ kind: "vf", from: v, to: g.factors[fi].id, value });
        sent = true;
      }
      const k2 = fvKey(fi, v);
      if (!msgs.has(k2) && g.factors[fi].scope.every((w) => w === v || msgs.has(vfKey(w, fi)))) {
        const value = factorToVar(g, msgs, fi, v);
        msgs.set(k2, value);
        messages.push({ kind: "fv", from: g.factors[fi].id, to: v, value });
        sent = true;
      }
    }
    if (!sent) throw new Error("treeBp: the factor graph has a loop");
  }
  return { messages, beliefs: Object.fromEntries(g.vars.map((v) => [v, beliefOf(g, msgs, v)[0]])) };
}

/** Whether the factor graph has a loop: a tree has one edge fewer than it has nodes (if connected). */
export function hasLoop(g: FactorGraph): boolean {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    while (parent.has(x) && parent.get(x) !== x) x = parent.get(x)!;
    return x;
  };
  for (const v of g.vars) parent.set(v, v);
  g.factors.forEach((f) => parent.set(f.id, f.id));
  for (const [fi, v] of g.edges) {
    const a = find(g.factors[fi].id),
      b = find(v);
    if (a === b) return true;
    parent.set(a, b);
  }
  return false;
}

export interface LoopyResult {
  /** beliefs P(v = true) after each iteration (index 0 = before any update, all messages uniform) */
  history: Record<string, number>[];
  iterations: number;
  converged: boolean;
}

/** Loopy belief propagation with a flooding schedule: every message is recomputed from the previous iteration's. */
export function loopyBp(g: FactorGraph, maxIter = 100, tol = 1e-10): LoopyResult {
  let msgs = new Map<string, Msg>();
  for (const [fi, v] of g.edges) {
    msgs.set(fvKey(fi, v), [0.5, 0.5]);
    msgs.set(vfKey(v, fi), [0.5, 0.5]);
  }
  const beliefs = () => Object.fromEntries(g.vars.map((v) => [v, beliefOf(g, msgs, v)[0]]));
  const history = [beliefs()];
  for (let it = 1; it <= maxIter; it++) {
    const next = new Map<string, Msg>();
    for (const [fi, v] of g.edges) next.set(vfKey(v, fi), varToFactor(g, msgs, v, fi));
    for (const [fi, v] of g.edges) next.set(fvKey(fi, v), factorToVar(g, msgs, fi, v));
    let delta = 0;
    for (const [k, m] of next) delta = Math.max(delta, Math.abs(m[0] - msgs.get(k)![0]));
    msgs = next;
    history.push(beliefs());
    if (delta < tol) return { history, iterations: it, converged: true };
  }
  return { history, iterations: maxIter, converged: false };
}


/* ---------------- Networks ---------------- */


export interface BpCase {
  net: BayesNet;
  evidence: Assignment;
}

export const BP_CASES: Record<string, () => BpCase> = {
  burglary: () => ({
    net: {
      nodes: [
        makeNode("Burglary", [], [0.001], 22, 12),
        makeNode("Earthquake", [], [0.002], 78, 12),
        makeNode("Alarm", ["Burglary", "Earthquake"], [0.001, 0.29, 0.94, 0.95], 50, 32),
        makeNode("JohnCalls", ["Alarm"], [0.05, 0.9], 24, 52),
        makeNode("MaryCalls", ["Alarm"], [0.01, 0.7], 76, 52),
      ],
    },
    evidence: { JohnCalls: true, MaryCalls: true },
  }),
  medical: () => ({
    net: { nodes: [makeNode("Disease", [], [0.01], 50, 12), makeNode("Test1", ["Disease"], [0.05, 0.9], 28, 44), makeNode("Test2", ["Disease"], [0.05, 0.9], 72, 44)] },
    evidence: { Test1: true },
  }),
  chain: () => ({
    net: { nodes: [makeNode("X", [], [0.3], 18, 30), makeNode("Y", ["X"], [0.2, 0.9], 50, 30), makeNode("Z", ["Y"], [0.1, 0.8], 82, 30)] },
    evidence: { Z: true },
  }),
  credit: () => ({
    net: {
      nodes: [
        makeNode("Economy", [], [0.7], 22, 10),
        makeNode("IncomeStable", ["Economy"], [0.6, 0.85], 22, 34),
        makeNode("DebtBurden", ["Economy"], [0.45, 0.25], 62, 12),
        makeNode("Default", ["IncomeStable", "DebtBurden"], [0.25, 0.55, 0.03, 0.15], 50, 52),
        makeNode("RiskAlert", ["Default"], [0.08, 0.75], 84, 44),
      ],
    },
    evidence: { RiskAlert: true },
  }),
  diamond: () => ({
    net: {
      nodes: [
        makeNode("A", [], [0.5], 50, 10),
        makeNode("B", ["A"], [0.05, 0.95], 25, 30),
        makeNode("C", ["A"], [0.05, 0.95], 75, 30),
        makeNode("D", ["B", "C"], [0.05, 0.5, 0.5, 0.95], 50, 50),
      ],
    },
    evidence: { D: true },
  }),
};
export const BP_KEYS = Object.keys(BP_CASES);
export const BP_TREE_KEYS = ["burglary", "medical", "chain"];
export const BP_LOOPY_KEYS = ["credit", "diamond", "burglary"];

export interface BpRow {
  key: string;
  loop: boolean;
  iterations: number;
  converged: boolean;
  /** largest |loopy belief − exact posterior| over the unobserved variables */
  maxError: number;
  /** the variable with the largest error */
  worst: string;
}

export function bpTable(): BpRow[] {
  return BP_KEYS.map((key) => {
    const { net, evidence } = BP_CASES[key]();
    const g = factorGraph(net, evidence);
    const exact = posteriorMarginals(net, evidence);
    const run = loopyBp(g);
    const last = run.history.at(-1)!;
    let maxError = 0,
      worst = "";
    for (const v of g.vars)
      if (!(v in evidence) && Math.abs(last[v] - exact[v]) >= maxError) {
        maxError = Math.abs(last[v] - exact[v]);
        worst = v;
      }
    return { key, loop: hasLoop(g), iterations: run.iterations, converged: run.converged, maxError, worst };
  });
}
