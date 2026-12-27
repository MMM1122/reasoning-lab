/**
 * Chronological backtracking against conflict-directed backjumping (CBJ), both with a fixed variable order and
 * values in domain order. When every value of a variable fails, backtracking returns to the previous variable;
 * CBJ returns to the latest variable in the failed variable's conflict set (the earlier variables whose values
 * ruled out one of its values), merging that set into the target's. Both find the same first solution.
 */
import { mulberry32 } from "@/lib/random/rng";
import { constraintsBetween, check, nQueens, type Constraint, type CSP } from "./csp";

export type JumpMethod = "bt" | "cbj";

export interface JumpEvent {
  /** the variable that ran out of values */
  from: string;
  /** where the search went back to (null when the search space is exhausted) */
  to: string | null;
  /** the failed variable's conflict set at that moment, in order (CBJ only) */
  conflictSet: string[];
}

export interface JumpResult {
  solution: Record<string, string> | null;
  /** values assigned (tentatively) to a variable */
  nodes: number;
  /** constraint checks between a value and an earlier variable's value */
  checks: number;
  /** times the search went back */
  backtracks: number;
  /** variables jumped over in all, beyond the one just before the dead end */
  skipped: number;
  /** the first `eventLimit` dead ends, with where each went */
  events: JumpEvent[];
  /** the search stopped at the node limit */
  limited: boolean;
}

export function solveOrdered(csp: CSP, method: JumpMethod, opts: { order?: string[]; maxNodes?: number; eventLimit?: number } = {}): JumpResult {
  const order = opts.order ?? csp.variables;
  const { maxNodes = 1_000_000, eventLimit = 20 } = opts;
  const n = order.length;
  const between: Constraint[][][] = order.map((x) => order.map((y) => (x === y ? [] : constraintsBetween(csp, x, y))));
  const value: (string | null)[] = Array(n).fill(null);
  const next = Array<number>(n).fill(0); // index of the next domain value to try at each depth
  const conf: Set<number>[] = order.map(() => new Set());
  let nodes = 0;
  let checks = 0;
  let backtracks = 0;
  let skipped = 0;
  const events: JumpEvent[] = [];
  let i = 0;
  while (i >= 0 && i < n) {
    const dom = csp.domains[order[i]];
    let placed = false;
    while (next[i] < dom.length) {
      if (nodes >= maxNodes) return { solution: null, nodes, checks, backtracks, skipped, events, limited: true };
      const v = dom[next[i]++];
      nodes++;
      let clash = -1;
      for (let h = 0; h < i && clash < 0; h++) {
        const cs = between[i][h];
        if (!cs.length) continue;
        checks++;
        if (!cs.every((c) => check(c, order[i], v, order[h], value[h]!))) clash = h;
      }
      if (clash < 0) {
        value[i] = v;
        placed = true;
        break;
      }
      conf[i].add(clash);
    }
    if (placed) {
      i++;
      if (i < n) {
        next[i] = 0;
        conf[i].clear();
      }
      continue;
    }
    // dead end at depth i
    backtracks++;
    let h: number;
    if (method === "bt") h = i - 1;
    else {
      h = conf[i].size ? Math.max(...conf[i]) : -1;
      if (h >= 0) for (const k of conf[i]) if (k !== h) conf[h].add(k);
    }
    if (h >= 0) skipped += i - 1 - h;
    if (events.length < eventLimit) events.push({ from: order[i], to: h >= 0 ? order[h] : null, conflictSet: method === "cbj" ? [...conf[i]].sort((a, b) => a - b).map((k) => order[k]) : [] });
    for (let k = h + 1; k <= i; k++) {
      value[k] = null;
      next[k] = 0;
      conf[k].clear();
    }
    i = h;
    if (h >= 0) value[h] = null;
  }
  const solution = i === n ? Object.fromEntries(order.map((x, k) => [x, value[k]!])) : null;
  return { solution, nodes, checks, backtracks, skipped, events, limited: false };
}

/**
 * The thrashing example: A ∈ {1, 2}; B, C, D, E ∈ {1, 2, 3} with B ≠ C ≠ D ≠ E; F ∈ {1, 2} with F ≠ A, and A = 1 also
 * forbids F = 2. With A = 1, F has no value, but backtracking first tries every assignment of B to E.
 */
export function thrashExample(): CSP {
  const vars = ["A", "B", "C", "D", "E", "F"];
  const three = ["1", "2", "3"];
  const c = (id: string, x: string, y: string, relation: Constraint["relation"], label: string): Constraint => ({ id, scope: [x, y], relation, label, active: true });
  return {
    variables: vars,
    domains: { A: ["1", "2"], B: three, C: three, D: three, E: three, F: ["1", "2"] },
    constraints: [
      c("bc", "B", "C", { kind: "neq" }, "B ≠ C"),
      c("cd", "C", "D", { kind: "neq" }, "C ≠ D"),
      c("de", "D", "E", { kind: "neq" }, "D ≠ E"),
      c("af", "A", "F", { kind: "neq" }, "A ≠ F"),
      c("af2", "A", "F", { kind: "forbid", a: "1", b: "2" }, "not (A = 1 and F = 2)"),
    ],
  };
}

/**
 * A seeded random binary CSP: n variables with domain {1..d}; each pair is constrained with probability density,
 * and a constrained pair forbids each value pair with probability tightness.
 */
export function randomBinaryCsp(n: number, d: number, density: number, tightness: number, seed: number): CSP {
  const rng = mulberry32(seed);
  const vars = Array.from({ length: n }, (_, i) => `X${i + 1}`);
  const dom = Array.from({ length: d }, (_, i) => String(i + 1));
  const constraints: Constraint[] = [];
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      if (rng() >= density) continue;
      for (const a of dom) for (const b of dom) if (rng() < tightness) constraints.push({ id: `${vars[i]}-${vars[j]}-${a}${b}`, scope: [vars[i], vars[j]], relation: { kind: "forbid", a, b }, label: `not (${vars[i]} = ${a} and ${vars[j]} = ${b})`, active: true });
    }
  return { variables: vars, domains: Object.fromEntries(vars.map((v) => [v, dom.slice()])), constraints };
}

export const RANDOM_CSP = { n: 20, d: 6, density: 0.3, tightness: 0.25 } as const;
export const RANDOM_SEEDS = 20;

export const QUEEN_SIZES = [4, 6, 8, 10, 12, 14];

export interface JumpRow {
  label: string;
  bt: { nodes: number; checks: number; backtracks: number };
  cbj: { nodes: number; checks: number; backtracks: number; skipped: number };
}

const row = (label: string, csp: CSP): JumpRow => {
  const a = solveOrdered(csp, "bt");
  const b = solveOrdered(csp, "cbj");
  return { label, bt: { nodes: a.nodes, checks: a.checks, backtracks: a.backtracks }, cbj: { nodes: b.nodes, checks: b.checks, backtracks: b.backtracks, skipped: b.skipped } };
};

/** Both methods on n-queens (labels "8") and on the seeded random problems (labels "s1".."s20"). */
export function jumpTable(): { queens: JumpRow[]; random: JumpRow[] } {
  const { n, d, density, tightness } = RANDOM_CSP;
  return {
    queens: QUEEN_SIZES.map((q) => row(String(q), nQueens(q))),
    random: Array.from({ length: RANDOM_SEEDS }, (_, k) => row(`s${k + 1}`, randomBinaryCsp(n, d, density, tightness, k + 1))),
  };
}
