/**
 * Domain splitting with arc consistency (the solver in Poole and Mackworth's textbook):
 *
 *   SOLVE(D):
 *     D ← make D arc consistent (AC-3)
 *     if some domain is empty: return failure
 *     if every domain has one value: return that solution
 *     pick a variable X with more than one value; split D(X) into two halves
 *     for each half H: result ← SOLVE(D with D(X) = H); if result ≠ failure: return result
 *     return failure
 *
 * After a split only the arcs (Y, X) into the split variable X can have lost support, so AC-3 restarts with just those
 * arcs instead of all of them. The variable to split is the one with the smallest domain that still has more than one
 * value (ties: first in the variable list), and the first half keeps the first ⌈|D|/2⌉ values.
 */
import { allArcs, neighborsOf, revise, solveCSP, australia, courseScheduling, nQueens, type CSP } from "./csp";

export type Domains = Record<string, string[]>;

export interface AcResult {
  domains: Domains;
  ok: boolean;
  revisions: number;
  checks: number;
}

/** AC-3 from a given queue of arcs, without recording frames. */
export function arcConsistency(csp: CSP, start: Domains, queue: [string, string][] = allArcs(csp)): AcResult {
  const domains: Domains = Object.fromEntries(Object.entries(start).map(([k, v]) => [k, v.slice()]));
  const q = queue.slice();
  const inQ = new Set(q.map(([a, b]) => `${a}|${b}`));
  let revisions = 0,
    checks = 0;
  while (q.length) {
    const [xi, xj] = q.shift()!;
    inQ.delete(`${xi}|${xj}`);
    const r = revise(csp, domains, xi, xj);
    checks += r.checks;
    if (!r.removed.length) continue;
    revisions++;
    domains[xi] = r.kept;
    if (!r.kept.length) return { domains, ok: false, revisions, checks };
    for (const k of neighborsOf(csp, xi))
      if (k !== xj && !inQ.has(`${k}|${xi}`)) {
        q.push([k, xi]);
        inQ.add(`${k}|${xi}`);
      }
  }
  return { domains, ok: true, revisions, checks };
}

export interface SplitNode {
  id: number;
  parent: number | null;
  depth: number;
  /** the split that led here: variable and the half kept (null at the root) */
  split: { variable: string; half: string[] } | null;
  /** domains after making this node arc consistent */
  domains: Domains;
  status: "fail" | "solution" | "split";
  /** variable split at this node, when status is "split" */
  splitVar?: string;
  removedByAc: number;
}

export interface SplitResult {
  nodes: SplitNode[];
  solution: Record<string, string> | null;
  splits: number;
  checks: number;
  revisions: number;
  truncated: boolean;
}

export const SPLIT_NODE_CAP = 20000;

export function chooseSplitVar(csp: CSP, d: Domains): string {
  let best: string | null = null;
  for (const v of csp.variables) if (d[v].length > 1 && (best === null || d[v].length < d[best].length)) best = v;
  return best!;
}

export function halves(values: string[]): [string[], string[]] {
  const k = Math.ceil(values.length / 2);
  return [values.slice(0, k), values.slice(k)];
}

/** Domain splitting with arc consistency; stops at the first solution unless `all` is set. */
export function domainSplit(csp: CSP, all = false): SplitResult & { solutions: number } {
  const nodes: SplitNode[] = [];
  let checks = 0,
    revisions = 0,
    splits = 0,
    solutions = 0,
    truncated = false;
  let first: Record<string, string> | null = null;
  const size = (d: Domains) => Object.values(d).reduce((s, v) => s + v.length, 0);
  const visit = (d: Domains, queue: [string, string][] | undefined, parent: number | null, depth: number, split: SplitNode["split"]): boolean => {
    if (nodes.length >= SPLIT_NODE_CAP) {
      truncated = true;
      return true;
    }
    const ac = arcConsistency(csp, d, queue);
    checks += ac.checks;
    revisions += ac.revisions;
    const node: SplitNode = { id: nodes.length, parent, depth, split, domains: ac.domains, status: "fail", removedByAc: size(d) - size(ac.domains) };
    nodes.push(node);
    if (!ac.ok) return false;
    if (csp.variables.every((v) => ac.domains[v].length === 1)) {
      node.status = "solution";
      solutions++;
      if (!first) first = Object.fromEntries(csp.variables.map((v) => [v, ac.domains[v][0]]));
      return !all;
    }
    node.status = "split";
    const x = chooseSplitVar(csp, ac.domains);
    node.splitVar = x;
    splits++;
    const into: [string, string][] = neighborsOf(csp, x).map((y) => [y, x]);
    for (const h of halves(ac.domains[x])) if (visit({ ...ac.domains, [x]: h }, into, node.id, depth + 1, { variable: x, half: h })) return true;
    return false;
  };
  visit(csp.domains, undefined, null, 0, null);
  return { nodes, solution: first, splits, checks, revisions, truncated, solutions };
}

export type SplitProblemKey = "australia" | "australia2" | "queens4" | "queens8" | "schedule" | "queens12";

export function splitProblem(key: SplitProblemKey): CSP {
  switch (key) {
    case "australia":
      return australia();
    case "australia2":
      return australia(["red", "green"]);
    case "queens4":
      return nQueens(4);
    case "queens8":
      return nQueens(8);
    case "queens12":
      return nQueens(12);
    case "schedule":
      return courseScheduling(4);
  }
}

export const SPLIT_PROBLEMS: SplitProblemKey[] = ["australia", "australia2", "schedule", "queens4", "queens8", "queens12"];

export interface SplitRow {
  problem: SplitProblemKey;
  solvable: boolean;
  /** domain splitting: nodes of the split tree and consistency checks */
  splitNodes: number;
  splitChecks: number;
  /** backtracking with forward checking and with plain consistency checks: nodes = assignments tried */
  fcNodes: number;
  fcChecks: number;
  btNodes: number;
  btChecks: number;
}

const BT = { mrv: false, degree: false, lcv: false, ac3First: false, recordFrames: false };

export function splitRow(key: SplitProblemKey): SplitRow {
  const csp = splitProblem(key);
  const ds = domainSplit(csp);
  const fc = solveCSP(csp, { ...BT, forwardChecking: true });
  const bt = solveCSP(csp, { ...BT, forwardChecking: false });
  return { problem: key, solvable: ds.solution !== null, splitNodes: ds.nodes.length, splitChecks: ds.checks, fcNodes: fc.assignments, fcChecks: fc.checks, btNodes: bt.assignments, btChecks: bt.checks };
}

export const splitTable = () => SPLIT_PROBLEMS.map(splitRow);
