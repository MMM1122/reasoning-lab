/**
 * Variable elimination for constraint satisfaction (Poole and Mackworth's VE_CSP):
 *
 *   while variables remain:
 *     pick a variable X
 *     R_X ← the join of every relation whose scope contains X        (each row is a consistent assignment to X and its neighbours)
 *     R'  ← R_X with X projected out                                 (the neighbours' assignments that X can extend)
 *     replace the relations on X by R'
 *   the last relation has an empty scope: one empty row if the problem is solvable, none if not
 *   to get a solution, go back through the eliminated variables in reverse and give each X a value in a row of R_X that
 *   agrees with the values already chosen.
 *
 * Every binary constraint starts as a relation of its allowed pairs; a variable's domain is used when it is joined.
 * Orders: the problem's own variable order; min-degree and min-fill (fewest neighbours, or fewest new edges among them,
 * in the current interaction graph); max-degree as a deliberately bad order. Ties go to the earlier variable.
 */
import { activeConstraints, australia, check, courseScheduling, nQueens, type CSP } from "./csp";

export interface Rel {
  scope: string[];
  rows: string[][];
}

export type ElimOrder = "given" | "minDegree" | "minFill" | "maxDegree";
export const ELIM_ORDERS: ElimOrder[] = ["given", "minDegree", "minFill", "maxDegree"];

export const ELIM_PROBLEMS = ["australia", "australia2", "schedule", "queens4", "queens6"] as const;
export type ElimProblem = (typeof ELIM_PROBLEMS)[number];

export function elimProblem(key: ElimProblem): CSP {
  switch (key) {
    case "australia":
      return australia();
    case "australia2":
      return australia(["red", "green"]);
    case "schedule":
      return courseScheduling();
    case "queens4":
      return nQueens(4);
    case "queens6":
      return nQueens(6);
  }
}

/** The constraints of the CSP as relations over pairs (several constraints on one pair are merged into one relation). */
export function initialRelations(csp: CSP): Rel[] {
  const byPair = new Map<string, string[]>();
  for (const c of activeConstraints(csp)) {
    const key = c.scope.join("|");
    if (!byPair.has(key)) byPair.set(key, c.scope.slice());
  }
  return [...byPair.values()].map(([a, b]) => {
    const cs = activeConstraints(csp).filter((c) => c.scope[0] === a && c.scope[1] === b);
    const rows: string[][] = [];
    for (const va of csp.domains[a]) for (const vb of csp.domains[b]) if (cs.every((c) => check(c, a, va, b, vb))) rows.push([va, vb]);
    return { scope: [a, b], rows };
  });
}

/** Natural join of relations, enumerated variable by variable over the union of their scopes (in `order`). */
export function joinRelations(rels: Rel[], domains: Record<string, string[]>, order: string[]): Rel {
  const scope = order.filter((v) => rels.some((r) => r.scope.includes(v)));
  const sets = rels.map((r) => new Set(r.rows.map((row) => row.join("\u0000"))));
  // check a relation as soon as its whole scope is assigned
  const readyAt = rels.map((r) => Math.max(...r.scope.map((v) => scope.indexOf(v))));
  const rows: string[][] = [];
  const cur: string[] = [];
  const rec = (i: number) => {
    if (i === scope.length) {
      rows.push(cur.slice());
      return;
    }
    for (const val of domains[scope[i]]) {
      cur[i] = val;
      let ok = true;
      for (let k = 0; k < rels.length && ok; k++) if (readyAt[k] === i && !sets[k].has(rels[k].scope.map((v) => cur[scope.indexOf(v)]).join("\u0000"))) ok = false;
      if (ok) rec(i + 1);
    }
  };
  rec(0);
  return { scope, rows };
}

export function project(r: Rel, drop: string): Rel {
  const keep = r.scope.map((v, i) => (v === drop ? -1 : i)).filter((i) => i >= 0);
  const seen = new Set<string>();
  const rows: string[][] = [];
  for (const row of r.rows) {
    const p = keep.map((i) => row[i]);
    const k = p.join("\u0000");
    if (!seen.has(k)) {
      seen.add(k);
      rows.push(p);
    }
  }
  return { scope: keep.map((i) => r.scope[i]), rows };
}

const neighboursIn = (rels: Rel[], x: string) => new Set(rels.flatMap((r) => (r.scope.includes(x) ? r.scope : [])).filter((v) => v !== x));

function pickVar(order: ElimOrder, remaining: string[], rels: Rel[]): string {
  if (order === "given") return remaining[0];
  const score = (x: string) => {
    const nb = [...neighboursIn(rels, x)];
    if (order === "minFill") {
      let fill = 0;
      for (let i = 0; i < nb.length; i++) for (let j = i + 1; j < nb.length; j++) if (!rels.some((r) => r.scope.includes(nb[i]) && r.scope.includes(nb[j]))) fill++;
      return fill;
    }
    return order === "maxDegree" ? -nb.length : nb.length;
  };
  let best = remaining[0];
  for (const x of remaining) if (score(x) < score(best)) best = x;
  return best;
}

export interface ElimStep {
  variable: string;
  /** every relation in force before this step */
  before: { scope: string[]; size: number }[];
  /** relations joined (their scopes and sizes) */
  joined: { scope: string[]; size: number }[];
  /** the join R_X */
  join: Rel;
  /** R_X with the variable projected out */
  result: Rel;
  /** every relation in force after this step */
  after: { scope: string[]; size: number }[];
}

export interface ElimRun {
  order: string[];
  steps: ElimStep[];
  solvable: boolean;
  /** a solution recovered by going back through the joins, or null */
  solution: Record<string, string> | null;
  /** the largest join R_X and the total rows of all joins */
  largest: number;
  totalRows: number;
}

export function eliminate(csp: CSP, order: ElimOrder): ElimRun {
  let rels = initialRelations(csp);
  // a variable in no constraint still needs its domain: give it a unary relation
  for (const v of csp.variables) if (!rels.some((r) => r.scope.includes(v))) rels.push({ scope: [v], rows: csp.domains[v].map((x) => [x]) });
  const remaining = csp.variables.slice();
  const steps: ElimStep[] = [];
  const chosen: string[] = [];
  while (remaining.length) {
    const x = pickVar(order, remaining, rels);
    remaining.splice(remaining.indexOf(x), 1);
    chosen.push(x);
    const before = rels.map((r) => ({ scope: r.scope, size: r.rows.length }));
    const on = rels.filter((r) => r.scope.includes(x));
    const join = joinRelations(on, csp.domains, csp.variables);
    const result = project(join, x);
    rels = [...rels.filter((r) => !r.scope.includes(x)), result];
    steps.push({ variable: x, before, joined: on.map((r) => ({ scope: r.scope, size: r.rows.length })), join, result, after: rels.map((r) => ({ scope: r.scope, size: r.rows.length })) });
  }
  // empty-scope relations: each has one empty row if satisfiable, none if not
  const solvable = rels.every((r) => r.rows.length > 0);
  let solution: Record<string, string> | null = null;
  if (solvable) {
    solution = {};
    for (let k = steps.length - 1; k >= 0; k--) {
      const { join, variable } = steps[k];
      const row = join.rows.find((r) => join.scope.every((v, i) => v === variable || solution![v] === undefined || solution![v] === r[i]))!;
      solution[variable] = row[join.scope.indexOf(variable)];
    }
  }
  return { order: chosen, steps, solvable, solution, largest: Math.max(...steps.map((s) => s.join.rows.length)), totalRows: steps.reduce((a, s) => a + s.join.rows.length, 0) };
}

export interface ElimRow {
  problem: ElimProblem;
  solvable: boolean;
  /** per order: the elimination order, the largest join and the total rows of all joins */
  byOrder: Record<ElimOrder, { order: string[]; largest: number; total: number }>;
}

export const elimTable = (): ElimRow[] =>
  ELIM_PROBLEMS.map((problem) => {
    const csp = elimProblem(problem);
    const byOrder = {} as ElimRow["byOrder"];
    let solvable = false;
    for (const o of ELIM_ORDERS) {
      const r = eliminate(csp, o);
      solvable = r.solvable;
      byOrder[o] = { order: r.order, largest: r.largest, total: r.totalRows };
    }
    return { problem, solvable, byOrder };
  });
