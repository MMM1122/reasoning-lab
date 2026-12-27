/**
 * Top-down proof with variables: SLD resolution, the strategy Prolog uses. The goal list starts as the query; at each
 * step the leftmost goal is unified with the head of the next untried clause for its predicate (clauses in program
 * order, facts before rules, variables renamed apart), and on success the goal is replaced by the clause's body with
 * the unifier applied to every remaining goal and to the answer. When no clause is left for a goal the search
 * backtracks to the most recent choice. Depth-first search over this tree is complete only when the tree is finite:
 * a left-recursive rule makes an infinite branch, so search is cut off after a budget of unification attempts or at
 * a depth cap (each level holds a longer goal list, so an unbounded branch would exhaust memory first).
 */

export const SLD_BUDGET = 100000;
export const SLD_DEPTH_CAP = 1000;
import { atomTerm, atomVars, forwardChainVars, lineProgram, showAtom, showSubst, unify, type AncestorRule, type Atom, type Program, type Rule, type Subst, type Term } from "./fol";

export type SldEvent =
  | { kind: "try"; goals: string[]; clause: number; clauseText: string; unifier: string | null; depth: number }
  | { kind: "answer"; answer: string; depth: number }
  | { kind: "backtrack"; goal: string; depth: number };

export interface SldResult {
  answers: string[];
  /** unification attempts (goal against a clause head with the same predicate and arity) */
  unifications: number;
  /** true when the search tree was explored completely (or the first answer was found, in "first" mode) */
  finished: boolean;
  maxDepth: number;
  /** the first events, for display */
  events: SldEvent[];
}

const subTerm = (t: Term, s: Subst): Term => (t.kind === "var" ? (s.has(t.name) ? subTerm(s.get(t.name)!, s) : t) : { kind: "fn", name: t.name, args: t.args.map((x) => subTerm(x, s)) });
const subAtom = (a: Atom, s: Subst): Atom => ({ name: a.name, args: a.args.map((x) => subTerm(x, s)) });
const renameTerm = (t: Term, k: number): Term => (t.kind === "var" ? { kind: "var", name: `${t.name}_${k}` } : { kind: "fn", name: t.name, args: t.args.map((x) => renameTerm(x, k)) });
const renameAtom = (a: Atom, k: number): Atom => ({ name: a.name, args: a.args.map((x) => renameTerm(x, k)) });

/** Facts first, then rules, each in program order. */
export function clauses(p: Program): Rule[] {
  return [...p.facts.map((head) => ({ head, body: [] })), ...p.rules];
}

export const showClause = (c: Rule) => (c.body.length ? `${showAtom(c.head)} :- ${c.body.map(showAtom).join(", ")}` : showAtom(c.head));

interface Frame {
  goals: Atom[];
  answer: Atom;
  next: number;
  depth: number;
}

export function sld(p: Program, query: Atom, mode: "first" | "all" = "all", budget = SLD_BUDGET, keepEvents = 400, depthCap = SLD_DEPTH_CAP): SldResult {
  const cl = clauses(p);
  const stack: Frame[] = [{ goals: [query], answer: query, next: 0, depth: 0 }];
  const answers: string[] = [];
  const events: SldEvent[] = [];
  const log = (e: SldEvent) => events.length < keepEvents && events.push(e);
  let unifications = 0,
    maxDepth = 0,
    renames = 0;
  while (stack.length) {
    const top = stack[stack.length - 1];
    if (top.goals.length === 0) {
      const a = showAtom(top.answer);
      answers.push(a);
      log({ kind: "answer", answer: a, depth: top.depth });
      stack.pop();
      if (mode === "first") return { answers, unifications, finished: true, maxDepth, events };
      continue;
    }
    const goal = top.goals[0];
    let i = top.next;
    while (i < cl.length && (cl[i].head.name !== goal.name || cl[i].head.args.length !== goal.args.length)) i++;
    if (i >= cl.length) {
      log({ kind: "backtrack", goal: showAtom(goal), depth: top.depth });
      stack.pop();
      continue;
    }
    top.next = i + 1;
    if (unifications >= budget) return { answers, unifications, finished: false, maxDepth, events };
    unifications++;
    const k = ++renames;
    const c = { head: renameAtom(cl[i].head, k), body: cl[i].body.map((b) => renameAtom(b, k)) };
    const r = unify(atomTerm(goal), atomTerm(c.head));
    log({ kind: "try", goals: top.goals.map(showAtom), clause: i, clauseText: showClause(c), unifier: r.mgu ? showSubst(r.mgu) : null, depth: top.depth });
    if (!r.mgu) continue;
    const s = r.mgu;
    const depth = top.depth + 1;
    maxDepth = Math.max(maxDepth, depth);
    if (depth > depthCap) return { answers, unifications, finished: false, maxDepth, events };
    stack.push({ goals: [...c.body, ...top.goals.slice(1)].map((g) => subAtom(g, s)), answer: subAtom(top.answer, s), next: 0, depth });
  }
  return { answers, unifications, finished: true, maxDepth, events };
}

/** The answer substitution for the query's variables, read off an answer atom. */
export function answerSubst(query: Atom, answer: Atom): string {
  const vars = [...atomVars(query)];
  const m = new Map<string, Term>();
  const walk = (q: Term, a: Term) => {
    if (q.kind === "var") m.set(q.name, a);
    else if (a.kind === "fn") q.args.forEach((x, i) => walk(x, a.args[i]));
  };
  query.args.forEach((x, i) => walk(x, answer.args[i]));
  return `{${vars.map((v) => `${v}/${m.has(v) ? showTerm(m.get(v)!) : v}`).join(", ")}}`;
}

const showTerm = (t: Term): string => (t.kind === "var" ? t.name : t.args.length ? `${t.name}(${t.args.map(showTerm).join(", ")})` : t.name);

export const SLD_LENGTHS = [4, 8, 16, 32];

export interface SldCell {
  unifications: number;
  finished: boolean;
  answers: number;
}
export interface SldRow {
  n: number;
  rule: AncestorRule;
  /** semi-naive forward chaining: unification attempts to derive every consequence */
  forward: number;
  /** "is p0 an ancestor of p(n−1)?": first proof */
  prove: SldCell;
  /** "which people descend from p0?": every answer */
  all: SldCell;
  /** "is p(n−1) an ancestor of p0?": a false query, so the whole tree must be searched */
  refute: SldCell;
}

const cell = (r: SldResult): SldCell => ({ unifications: r.unifications, finished: r.finished, answers: r.answers.length });
const atom = (name: string, a: string, b: string): Atom => ({ name, args: [a, b].map((x): Term => (/^[A-Z]/.test(x) ? { kind: "var", name: x } : { kind: "fn", name: x, args: [] })) });

export function sldRow(n: number, rule: AncestorRule, budget = SLD_BUDGET): SldRow {
  const p = lineProgram(n, rule);
  const stats = { unifications: 0 };
  forwardChainVars(p, "semi-naive", 200, stats);
  return {
    n,
    rule,
    forward: stats.unifications,
    prove: cell(sld(p, atom("ancestor", "p0", `p${n - 1}`), "first", budget, 0)),
    all: cell(sld(p, atom("ancestor", "p0", "W"), "all", budget, 0)),
    refute: cell(sld(p, atom("ancestor", `p${n - 1}`, "p0"), "all", budget, 0)),
  };
}
