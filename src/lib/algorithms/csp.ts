/**
 * Binary constraint satisfaction: backtracking, forward checking, MRV, degree, LCV, AC-3.
 */
import type { SimulationFrame } from "@/lib/simulation/types";
import { mulberry32 } from "@/lib/random/rng";

export type Relation =
  | { kind: "neq" }
  | { kind: "eq" }
  | { kind: "lt" } // value(a) < value(b) numerically
  | { kind: "queens"; colDiff: number } // rows differ and not on same diagonal
  | { kind: "forbid"; a: string; b: string }; // the pair (a,b) is not allowed

export interface Constraint {
  id: string;
  scope: [string, string];
  relation: Relation;
  label: string;
  active: boolean;
}

export interface CSP {
  variables: string[];
  domains: Record<string, string[]>;
  constraints: Constraint[];
}

export function satisfies(rel: Relation, a: string, b: string): boolean {
  switch (rel.kind) {
    case "neq":
      return a !== b;
    case "eq":
      return a === b;
    case "lt":
      return Number(a) < Number(b);
    case "queens": {
      const ra = Number(a),
        rb = Number(b);
      return ra !== rb && Math.abs(ra - rb) !== rel.colDiff;
    }
    case "forbid":
      return !(a === rel.a && b === rel.b);
  }
}

/** Check a constraint for the ordered pair (x=vx, y=vy), whatever its scope orientation. */
export function check(c: Constraint, x: string, vx: string, y: string, vy: string): boolean {
  if (c.scope[0] === x && c.scope[1] === y) return satisfies(c.relation, vx, vy);
  if (c.scope[0] === y && c.scope[1] === x) return satisfies(c.relation, vy, vx);
  return true;
}

export const activeConstraints = (csp: CSP) => csp.constraints.filter((c) => c.active);

export function constraintsBetween(csp: CSP, x: string, y: string): Constraint[] {
  return activeConstraints(csp).filter((c) => (c.scope[0] === x && c.scope[1] === y) || (c.scope[0] === y && c.scope[1] === x));
}

export function neighborsOf(csp: CSP, x: string): string[] {
  const s = new Set<string>();
  for (const c of activeConstraints(csp)) {
    if (c.scope[0] === x) s.add(c.scope[1]);
    else if (c.scope[1] === x) s.add(c.scope[0]);
  }
  return [...s];
}

export function consistentWith(csp: CSP, assignment: Record<string, string>, x: string, v: string): { ok: boolean; checks: number; conflict?: string } {
  let checks = 0;
  for (const c of activeConstraints(csp)) {
    const [a, b] = c.scope;
    let other: string | null = null;
    if (a === x) other = b;
    else if (b === x) other = a;
    if (other === null || !(other in assignment)) continue;
    checks++;
    if (!check(c, x, v, other, assignment[other])) return { ok: false, checks, conflict: other };
  }
  return { ok: true, checks };
}

export function violations(csp: CSP, assignment: Record<string, string>): Constraint[] {
  return activeConstraints(csp).filter((c) => {
    const [a, b] = c.scope;
    return a in assignment && b in assignment && !satisfies(c.relation, assignment[a], assignment[b]);
  });
}

export function isSolution(csp: CSP, assignment: Record<string, string>): boolean {
  return csp.variables.every((v) => v in assignment && csp.domains[v].includes(assignment[v])) && violations(csp, assignment).length === 0;
}

/* ---------------- AC-3 ---------------- */

export interface AC3State {
  domains: Record<string, string[]>;
  queue: [string, string][];
  arc: [string, string] | null;
  removed: string[];
  revisions: number;
  checks: number;
  status: "running" | "consistent" | "wipeout";
}

export const AC3_PSEUDOCODE = [
  "queue ← all arcs (Xi, Xj) with a constraint between them",
  "while queue is not empty:",
  "    (Xi, Xj) ← queue.pop()",
  "    if REVISE(Xi, Xj):                 // removed some value from D(Xi)",
  "        if D(Xi) is empty: return inconsistent",
  "        for each Xk ∈ neighbours(Xi) \\ {Xj}: queue.push((Xk, Xi))",
  "return arc consistent",
  "",
  "REVISE(Xi, Xj): remove every x ∈ D(Xi) with no y ∈ D(Xj) satisfying the constraint",
];

export function allArcs(csp: CSP): [string, string][] {
  const arcs: [string, string][] = [];
  const seen = new Set<string>();
  for (const c of activeConstraints(csp)) {
    const [a, b] = c.scope;
    for (const arc of [
      [a, b],
      [b, a],
    ] as [string, string][]) {
      const k = arc.join("→");
      if (!seen.has(k)) {
        seen.add(k);
        arcs.push(arc);
      }
    }
  }
  return arcs;
}

/** Revise D(xi) against D(xj). Returns removed values and number of constraint checks. */
export function revise(csp: CSP, domains: Record<string, string[]>, xi: string, xj: string): { kept: string[]; removed: string[]; checks: number } {
  const cs = constraintsBetween(csp, xi, xj);
  const kept: string[] = [];
  const removed: string[] = [];
  let checks = 0;
  for (const x of domains[xi]) {
    let supported = false;
    for (const y of domains[xj]) {
      checks++;
      if (cs.every((c) => check(c, xi, x, xj, y))) {
        supported = true;
        break;
      }
    }
    (supported ? kept : removed).push(x);
  }
  return { kept, removed, checks };
}

export function runAC3(csp: CSP, initialDomains?: Record<string, string[]>, initialQueue?: [string, string][]): SimulationFrame<AC3State>[] {
  const frames: SimulationFrame<AC3State>[] = [];
  let st: AC3State = {
    domains: Object.fromEntries(Object.entries(initialDomains ?? csp.domains).map(([k, v]) => [k, v.slice()])),
    queue: (initialQueue ?? allArcs(csp)).slice(),
    arc: null,
    removed: [],
    revisions: 0,
    checks: 0,
    status: "running",
  };
  const emit = (line: number, explanation: string) =>
    frames.push({ step: frames.length, state: st, activeLine: line, explanation, metrics: { queue: st.queue.length, revisions: st.revisions, checks: st.checks } });
  emit(0, `Queue initialised with ${st.queue.length} arcs.`);
  while (st.queue.length) {
    const [xi, xj] = st.queue[0];
    const queue = st.queue.slice(1);
    const r = revise(csp, st.domains, xi, xj);
    st = { ...st, queue, arc: [xi, xj], removed: r.removed, checks: st.checks + r.checks };
    if (!r.removed.length) {
      emit(3, `Arc ${xi} → ${xj}: every value of ${xi} has a supporting value in D(${xj}). Nothing removed.`);
      continue;
    }
    const domains = { ...st.domains, [xi]: r.kept };
    st = { ...st, domains, revisions: st.revisions + 1 };
    if (!r.kept.length) {
      st = { ...st, status: "wipeout" };
      emit(4, `Arc ${xi} → ${xj}: removed {${r.removed.join(", ")}}. D(${xi}) is now empty, so the CSP has no solution.`);
      return frames;
    }
    const add = neighborsOf(csp, xi)
      .filter((k) => k !== xj)
      .map((k) => [k, xi] as [string, string])
      .filter(([a, b]) => !st.queue.some(([p, q]) => p === a && q === b));
    st = { ...st, queue: [...st.queue, ...add] };
    emit(
      5,
      `Arc ${xi} → ${xj}: removed {${r.removed.join(", ")}} from D(${xi}) because no value of ${xj} supports them.` +
        (add.length ? ` Re-check arcs ${add.map(([a, b]) => `${a}→${b}`).join(", ")}.` : ""),
    );
  }
  st = { ...st, arc: null, removed: [], status: "consistent" };
  emit(6, "Queue empty: the network is arc consistent.");
  return frames;
}

/* ---------------- Backtracking ---------------- */

export interface BacktrackOptions {
  forwardChecking: boolean;
  mrv: boolean;
  degree: boolean;
  lcv: boolean;
  /** run AC-3 once before search */
  ac3First: boolean;
  maxFrames?: number;
  recordFrames?: boolean;
  /** stop after this many node visits (safety) */
  maxAssignments?: number;
}

export type CSPEvent = "start" | "select" | "try" | "conflict" | "assign" | "prune" | "wipeout" | "backtrack" | "solution" | "failure" | "limit";

export interface CSPState {
  assignment: Record<string, string>;
  domains: Record<string, string[]>;
  event: CSPEvent;
  variable: string | null;
  value: string | null;
  pruned: { variable: string; value: string }[];
  conflictWith: string | null;
  depth: number;
  assignments: number;
  backtracks: number;
  checks: number;
  log: string[];
}

export const BACKTRACK_PSEUDOCODE = [
  "BACKTRACK(assignment, domains):",
  "    if assignment is complete: return assignment",
  "    X ← SELECT-UNASSIGNED-VARIABLE()        // static, MRV, degree",
  "    for each v in ORDER-DOMAIN-VALUES(X):   // static or LCV",
  "        if v is consistent with assignment:",
  "            add X = v to assignment",
  "            if forward checking: prune neighbours; if a domain empties → undo",
  "            result ← BACKTRACK(assignment, domains')",
  "            if result ≠ failure: return result",
  "        remove X = v from assignment       // backtrack",
  "    return failure",
];

export interface BacktrackResult {
  frames: SimulationFrame<CSPState>[];
  solution: Record<string, string> | null;
  assignments: number;
  backtracks: number;
  checks: number;
  truncated: boolean;
}

export function solveCSP(csp: CSP, opts: BacktrackOptions): BacktrackResult {
  const record = opts.recordFrames ?? true;
  const maxFrames = opts.maxFrames ?? 2500;
  const maxAssign = opts.maxAssignments ?? 200000;
  const frames: SimulationFrame<CSPState>[] = [];
  let assignments = 0,
    backtracks = 0,
    checks = 0;
  let truncated = false;
  const log: string[] = [];

  let domains0: Record<string, string[]> = Object.fromEntries(csp.variables.map((v) => [v, csp.domains[v].slice()]));
  const emit = (s: Omit<CSPState, "assignments" | "backtracks" | "checks" | "log">, line: number, explanation: string) => {
    if (!record) return;
    if (frames.length >= maxFrames) {
      truncated = true;
      return;
    }
    log.push(explanation);
    frames.push({
      step: frames.length,
      state: { ...s, assignments, backtracks, checks, log: log.slice(-12) },
      activeLine: line,
      explanation,
      metrics: { assignments, backtracks, checks },
    });
  };

  if (opts.ac3First) {
    const ac = runAC3(csp, domains0);
    const last = ac[ac.length - 1].state;
    checks += last.checks;
    domains0 = last.domains;
    emit(
      { assignment: {}, domains: domains0, event: "prune", variable: null, value: null, pruned: [], conflictWith: null, depth: 0 },
      0,
      last.status === "wipeout" ? "AC-3 preprocessing emptied a domain: no solution." : "AC-3 preprocessing made every arc consistent before search.",
    );
    if (last.status === "wipeout") {
      emit({ assignment: {}, domains: domains0, event: "failure", variable: null, value: null, pruned: [], conflictWith: null, depth: 0 }, 10, "Failure: the CSP is unsatisfiable.");
      return { frames, solution: null, assignments, backtracks, checks, truncated };
    }
  } else {
    emit({ assignment: {}, domains: domains0, event: "start", variable: null, value: null, pruned: [], conflictWith: null, depth: 0 }, 0, "Start with an empty assignment.");
  }

  const selectVar = (assignment: Record<string, string>, domains: Record<string, string[]>): string => {
    const un = csp.variables.filter((v) => !(v in assignment));
    const deg = (v: string) => neighborsOf(csp, v).filter((n) => !(n in assignment)).length;
    if (!opts.mrv && !opts.degree) return un[0];
    let best = un[0];
    for (const v of un.slice(1)) {
      if (opts.mrv) {
        const dv = domains[v].length,
          db = domains[best].length;
        if (dv < db) {
          best = v;
          continue;
        }
        if (dv > db) continue;
      }
      if (opts.degree && deg(v) > deg(best)) best = v;
    }
    return best;
  };

  const orderValues = (x: string, assignment: Record<string, string>, domains: Record<string, string[]>): string[] => {
    const vals = domains[x].slice();
    if (!opts.lcv) return vals;
    const ruledOut = (v: string) => {
      let n = 0;
      for (const y of neighborsOf(csp, x)) {
        if (y in assignment) continue;
        const cs = constraintsBetween(csp, x, y);
        for (const w of domains[y]) if (!cs.every((c) => check(c, x, v, y, w))) n++;
      }
      return n;
    };
    const scores = new Map(vals.map((v) => [v, ruledOut(v)]));
    return vals.sort((a, b) => scores.get(a)! - scores.get(b)!);
  };

  const rec = (assignment: Record<string, string>, domains: Record<string, string[]>, depth: number): Record<string, string> | null => {
    if (Object.keys(assignment).length === csp.variables.length) return assignment;
    if (assignments >= maxAssign) {
      truncated = true;
      return null;
    }
    const x = selectVar(assignment, domains);
    emit(
      { assignment, domains, event: "select", variable: x, value: null, pruned: [], conflictWith: null, depth },
      2,
      `Select ${x}` + (opts.mrv ? ` (MRV: ${domains[x].length} legal value${domains[x].length === 1 ? "" : "s"} left)` : "") + ".",
    );
    for (const v of orderValues(x, assignment, domains)) {
      const r = consistentWith(csp, assignment, x, v);
      checks += r.checks;
      if (!r.ok) {
        emit(
          { assignment, domains, event: "conflict", variable: x, value: v, pruned: [], conflictWith: r.conflict ?? null, depth },
          4,
          `${x} = ${v} violates a constraint with ${r.conflict} = ${assignment[r.conflict!]}.`,
        );
        continue;
      }
      assignments++;
      const a2 = { ...assignment, [x]: v };
      let d2: Record<string, string[]> = { ...domains, [x]: [v] };
      emit({ assignment: a2, domains: d2, event: "assign", variable: x, value: v, pruned: [], conflictWith: null, depth }, 5, `Assign ${x} = ${v}.`);
      if (opts.forwardChecking) {
        const pruned: { variable: string; value: string }[] = [];
        let wipe: string | null = null;
        for (const y of neighborsOf(csp, x)) {
          if (y in a2) continue;
          const cs = constraintsBetween(csp, x, y);
          const keep: string[] = [];
          for (const w of d2[y]) {
            checks++;
            if (cs.every((c) => check(c, x, v, y, w))) keep.push(w);
            else pruned.push({ variable: y, value: w });
          }
          d2 = { ...d2, [y]: keep };
          if (!keep.length) {
            wipe = y;
            break;
          }
        }
        if (wipe) {
          backtracks++;
          emit(
            { assignment: a2, domains: d2, event: "wipeout", variable: x, value: v, pruned, conflictWith: wipe, depth },
            6,
            `Forward checking: ${x} = ${v} leaves D(${wipe}) empty. Undo immediately without searching deeper.`,
          );
          continue;
        }
        if (pruned.length)
          emit(
            { assignment: a2, domains: d2, event: "prune", variable: x, value: v, pruned, conflictWith: null, depth },
            6,
            `Forward checking removes ${pruned.map((p) => `${p.value} from D(${p.variable})`).join(", ")}.`,
          );
      }
      const res = rec(a2, d2, depth + 1);
      if (res) return res;
      if (truncated && assignments >= maxAssign) return null;
      backtracks++;
      emit({ assignment, domains, event: "backtrack", variable: x, value: v, pruned: [], conflictWith: null, depth }, 9, `Backtrack: undo ${x} = ${v}.`);
    }
    return null;
  };

  const solution = rec({}, domains0, 0);
  if (solution)
    emit(
      { assignment: solution, domains: Object.fromEntries(Object.entries(solution).map(([k, v]) => [k, [v]])), event: "solution", variable: null, value: null, pruned: [], conflictWith: null, depth: 0 },
      1,
      `Solution found after ${assignments} assignments and ${backtracks} backtracks.`,
    );
  else
    emit(
      { assignment: {}, domains: domains0, event: truncated ? "limit" : "failure", variable: null, value: null, pruned: [], conflictWith: null, depth: 0 },
      10,
      truncated ? "Search budget exhausted." : "Every branch failed: the CSP has no solution.",
    );
  return { frames, solution, assignments, backtracks, checks, truncated };
}

/** Count all solutions (brute-force backtracking with consistency checks). Capped. */
export function countSolutions(csp: CSP, cap = 100000): { count: number; capped: boolean; nodes: number } {
  let count = 0;
  let nodes = 0;
  const vars = csp.variables;
  const rec = (i: number, a: Record<string, string>): boolean => {
    if (i === vars.length) {
      count++;
      return count >= cap;
    }
    const x = vars[i];
    for (const v of csp.domains[x]) {
      nodes++;
      if (!consistentWith(csp, a, x, v).ok) continue;
      a[x] = v;
      if (rec(i + 1, a)) return true;
      delete a[x];
    }
    return false;
  };
  const capped = rec(0, {});
  return { count, capped, nodes };
}

export const searchSpaceSize = (csp: CSP) => csp.variables.reduce((p, v) => p * csp.domains[v].length, 1);

/* ---------------- Problem generators ---------------- */

export function australia(colors = ["red", "green", "blue"]): CSP {
  const vars = ["WA", "NT", "SA", "Q", "NSW", "V", "T"];
  const adj: [string, string][] = [
    ["WA", "NT"],
    ["WA", "SA"],
    ["NT", "SA"],
    ["NT", "Q"],
    ["SA", "Q"],
    ["SA", "NSW"],
    ["SA", "V"],
    ["Q", "NSW"],
    ["NSW", "V"],
  ];
  return {
    variables: vars,
    domains: Object.fromEntries(vars.map((v) => [v, colors.slice()])),
    constraints: adj.map(([a, b]) => ({ id: `${a}-${b}`, scope: [a, b], relation: { kind: "neq" }, label: `${a} ≠ ${b}`, active: true })),
  };
}

export function nQueens(n: number): CSP {
  const vars = Array.from({ length: n }, (_, i) => `Q${i + 1}`);
  const dom = Array.from({ length: n }, (_, i) => String(i + 1));
  const constraints: Constraint[] = [];
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      constraints.push({
        id: `${vars[i]}-${vars[j]}`,
        scope: [vars[i], vars[j]],
        relation: { kind: "queens", colDiff: j - i },
        label: `${vars[i]}, ${vars[j]} not attacking`,
        active: true,
      });
  return { variables: vars, domains: Object.fromEntries(vars.map((v) => [v, dom.slice()])), constraints };
}

/** Synthetic course timetable: courses take time slots 1..k. */
export function courseScheduling(slots = 4): CSP {
  const vars = ["AI", "Logic", "Stats", "Algo", "ML", "Ethics"];
  const dom = Array.from({ length: slots }, (_, i) => String(i + 1));
  const C = (a: string, b: string, relation: Relation, label: string): Constraint => ({ id: `${a}-${b}-${relation.kind}`, scope: [a, b], relation, label, active: true });
  return {
    variables: vars,
    domains: Object.fromEntries(vars.map((v) => [v, dom.slice()])),
    constraints: [
      C("AI", "Logic", { kind: "neq" }, "AI ≠ Logic (shared students)"),
      C("AI", "Stats", { kind: "neq" }, "AI ≠ Stats (shared students)"),
      C("AI", "ML", { kind: "lt" }, "AI before ML (prerequisite talk)"),
      C("Stats", "ML", { kind: "lt" }, "Stats before ML"),
      C("Algo", "AI", { kind: "neq" }, "Algo ≠ AI (same instructor)"),
      C("Algo", "Logic", { kind: "neq" }, "Algo ≠ Logic (same room)"),
      C("Ethics", "ML", { kind: "neq" }, "Ethics ≠ ML (shared students)"),
      C("Logic", "Stats", { kind: "neq" }, "Logic ≠ Stats (shared students)"),
    ],
  };
}

/* ---------------- Stochastic local search: min-conflicts ---------------- */

export interface MinConflictsState {
  assignment: Record<string, string>;
  conflicted: string[];
  variable: string | null;
  /** number of violated constraints for each candidate value of `variable` */
  valueConflicts: Record<string, number> | null;
  chosen: string | null;
  violated: number;
}

export const MINCONFLICTS_PSEUDOCODE = [
  "MIN-CONFLICTS(csp, max_steps):",
  "  current ← a random complete assignment",
  "  for step = 1 … max_steps:",
  "    if current satisfies every constraint: return current",
  "    X ← a random variable involved in a violated constraint",
  "    v ← the value of X that violates the fewest constraints (ties: random)",
  "    current[X] ← v",
  "  return failure",
];

/** Number of active constraints involving x that x = v would violate, given the other values in `a`. */
export function conflictsOf(csp: CSP, a: Record<string, string>, x: string, v: string): number {
  let n = 0;
  for (const c of activeConstraints(csp)) {
    const [p, q] = c.scope;
    const other = p === x ? q : q === x ? p : null;
    if (other === null || !(other in a)) continue;
    if (!check(c, x, v, other, a[other])) n++;
  }
  return n;
}

/**
 * Min-conflicts local search. Incomplete: it can wander on plateaus and can never prove that a CSP
 * has no solution. With a random walk probability it sometimes picks a random value to escape plateaus.
 */
export function minConflicts(csp: CSP, opts: { maxSteps: number; seed: number; walk?: number; initial?: Record<string, string> }): { frames: SimulationFrame<MinConflictsState>[]; solution: Record<string, string> | null; steps: number } {
  const rng = mulberry32(opts.seed);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rng() * xs.length)];
  const a: Record<string, string> = {};
  for (const x of csp.variables) a[x] = opts.initial?.[x] ?? pick(csp.domains[x]);
  const frames: SimulationFrame<MinConflictsState>[] = [];
  const conflictedVars = () => csp.variables.filter((x) => conflictsOf(csp, a, x, a[x]) > 0);
  const emit = (line: number, s: Partial<MinConflictsState>, explanation: string) => {
    const conflicted = conflictedVars();
    const violated = violations(csp, a).length;
    frames.push({ step: frames.length, state: { assignment: { ...a }, conflicted, variable: null, valueConflicts: null, chosen: null, violated, ...s }, activeLine: line, explanation, metrics: { violated, conflicted: conflicted.length } });
  };
  emit(1, {}, `Start from a random complete assignment with ${violations(csp, a).length} violated constraints.`);
  for (let step = 1; step <= opts.maxSteps; step++) {
    const conflicted = conflictedVars();
    if (!conflicted.length) {
      emit(3, {}, `No constraint is violated after ${step - 1} steps: solution found.`);
      return { frames, solution: { ...a }, steps: step - 1 };
    }
    const x = pick(conflicted);
    const vc: Record<string, number> = {};
    for (const v of csp.domains[x]) vc[v] = conflictsOf(csp, a, x, v);
    const best = Math.min(...Object.values(vc));
    const walk = opts.walk && rng() < opts.walk;
    const v = walk ? pick(csp.domains[x]) : pick(csp.domains[x].filter((u) => vc[u] === best));
    const old = a[x];
    a[x] = v;
    emit(
      walk ? 5 : 6,
      { variable: x, valueConflicts: vc, chosen: v },
      walk ? `Random walk: set ${x} = ${v} (was ${old}) to escape a plateau.` : `${x} is in conflict. Value conflicts: ${Object.entries(vc).map(([k, n]) => `${k}:${n}`).join(", ")}. Set ${x} = ${v} (was ${old}).`,
    );
    if (frames.length > 3000) frames.splice(1, 1); // keep memory bounded on long runs
  }
  emit(7, {}, `Step budget of ${opts.maxSteps} exhausted with ${violations(csp, a).length} violated constraints. Local search cannot tell whether a solution exists.`);
  return { frames: frames.map((f, i) => ({ ...f, step: i })), solution: null, steps: opts.maxSteps };
}
