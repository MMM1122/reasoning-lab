/**
 * Tabled top-down evaluation. Every call (an atom, up to renaming of its variables) gets a table of answers. A pass
 * evaluates the query top-down like SLD resolution, except that a call already met in this pass — including one that
 * is still being evaluated, as in left recursion — is not re-entered: it returns the answers its table holds so far.
 * New answers are added to tables as they are found. Passes repeat until one adds no answer to any table. For
 * Datalog (no function symbols) the tables are finite, so this terminates, and at the fixpoint every table holds
 * exactly the call's consequences. This is a simple iterated form of tabling; real systems such as XSB schedule
 * the re-evaluation more cleverly, but compute the same tables.
 */
import { atomTerm, showAtom, unify, type Atom, type Program, type Subst, type Term } from "./fol";
import { clauses } from "./sld";

const subTerm = (t: Term, s: Subst): Term => (t.kind === "var" ? (s.has(t.name) ? subTerm(s.get(t.name)!, s) : t) : { kind: "fn", name: t.name, args: t.args.map((x) => subTerm(x, s)) });
const subAtom = (a: Atom, s: Subst): Atom => ({ name: a.name, args: a.args.map((x) => subTerm(x, s)) });
const renameAtom = (a: Atom, k: number): Atom => ({ name: a.name, args: a.args.map(function r(t: Term): Term { return t.kind === "var" ? { kind: "var", name: `${t.name}_${k}` } : { kind: "fn", name: t.name, args: t.args.map(r) }; }) });

/** The call's variant key: variables numbered in order of first appearance, so p(X, Y, X) and p(A, B, A) share a table. */
export function variantKey(a: Atom): string {
  const names = new Map<string, string>();
  const walk = (t: Term): string => (t.kind === "var" ? (names.has(t.name) ? names.get(t.name)! : (names.set(t.name, `_${names.size}`), names.get(t.name)!)) : t.args.length ? `${t.name}(${t.args.map(walk).join(", ")})` : t.name);
  return `${a.name}(${a.args.map(walk).join(", ")})`;
}

export interface TablePass {
  pass: number;
  /** answers added in this pass, per table */
  added: [string, string][];
  /** every table after the pass, with its answers */
  tables: [string, string[]][];
  unifications: number;
}

export interface TabledResult {
  answers: string[];
  passes: TablePass[];
  /** unification attempts: goals against clause heads, and body goals against table answers */
  unifications: number;
  tables: number;
  finished: boolean;
}

export const TABLE_MAX_PASSES = 200;

export function tabled(p: Program, query: Atom, maxPasses = TABLE_MAX_PASSES): TabledResult {
  const cl = clauses(p);
  const tables = new Map<string, { answers: Atom[]; keys: Set<string> }>();
  let unifications = 0;
  let renames = 0;
  const passes: TablePass[] = [];
  for (let pass = 1; pass <= maxPasses; pass++) {
    const visited = new Set<string>();
    const added: [string, string][] = [];
    const before = unifications;
    const addAnswer = (key: string, a: Atom) => {
      const t = tables.get(key)!;
      const k = showAtom(a);
      if (!t.keys.has(k)) {
        t.keys.add(k);
        t.answers.push(a);
        added.push([key, k]);
      }
    };
    /** Evaluate a call and return its table's answers (instances of the call). */
    const call = (goal: Atom): Atom[] => {
      const key = variantKey(goal);
      if (!tables.has(key)) tables.set(key, { answers: [], keys: new Set() });
      if (visited.has(key)) return tables.get(key)!.answers;
      visited.add(key);
      for (const c0 of cl) {
        if (c0.head.name !== goal.name || c0.head.args.length !== goal.args.length) continue;
        const k = ++renames;
        const head = renameAtom(c0.head, k);
        const body = c0.body.map((b) => renameAtom(b, k));
        unifications++;
        const r = unify(atomTerm(goal), atomTerm(head));
        if (!r.mgu) continue;
        // solve the body left to right, each goal through its table
        const solve = (j: number, s: Subst) => {
          if (j === body.length) {
            addAnswer(key, subAtom(goal, s));
            return;
          }
          const g = subAtom(body[j], s);
          for (const ans of [...call(g)]) {
            unifications++;
            const u = unify(atomTerm(g), atomTerm(ans));
            if (!u.mgu) continue;
            const s2 = new Map(s);
            for (const [v, t] of u.mgu) s2.set(v, t);
            solve(j + 1, s2);
          }
        };
        solve(0, r.mgu);
      }
      return tables.get(key)!.answers;
    };
    const top = call(query);
    passes.push({ pass, added, tables: [...tables].map(([k, t]) => [k, t.answers.map(showAtom)]), unifications: unifications - before });
    if (added.length === 0) return { answers: top.map(showAtom), passes, unifications, tables: tables.size, finished: true };
  }
  return { answers: tables.get(variantKey(query))!.answers.map(showAtom), passes, unifications, tables: tables.size, finished: false };
}

export interface TabCell {
  unifications: number;
  tables: number;
  answers: number;
  passes: number;
}
export interface TabRow {
  n: number;
  rule: "linear" | "doubling";
  prove: TabCell;
  all: TabCell;
  refute: TabCell;
}

const tcell = (r: TabledResult): TabCell => ({ unifications: r.unifications, tables: r.tables, answers: r.answers.length, passes: r.passes.length });
const pAtom = (a: string, b: string): Atom => ({ name: "ancestor", args: [a, b].map((x): Term => (/^[A-Z]/.test(x) ? { kind: "var", name: x } : { kind: "fn", name: x, args: [] })) });

export function tabRow(n: number, rule: "linear" | "doubling", program: Program): TabRow {
  return { n, rule, prove: tcell(tabled(program, pAtom("p0", `p${n - 1}`))), all: tcell(tabled(program, pAtom("p0", "W"))), refute: tcell(tabled(program, pAtom(`p${n - 1}`, "p0"))) };
}
