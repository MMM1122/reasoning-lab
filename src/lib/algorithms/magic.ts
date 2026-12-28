/**
 * Magic-set rewriting of a Datalog program for one query, followed by ordinary semi-naive forward chaining.
 * Adornment: each argument of a derived (IDB) predicate is marked b (bound) or f (free). The query's constants are
 * bound. Inside a rule, bindings pass left to right: a variable is bound if it is in a bound position of the head or
 * appears in an earlier body atom (the left-to-right "sideways information passing" strategy).
 * Rewriting, for each adorned rule  p^a(h) :- q1(t1), ..., qk(tk):
 *   - the rule itself gets a guard:  p_a(h) :- magic_p_a(bound part of h), q1', ..., qk'
 *   - for each derived body atom qj with adornment c:  magic_q_c(bound part of tj) :- magic_p_a(bound part of h), q1', ..., q(j−1)'
 * plus the seed fact magic_query_a(constants of the query). Facts only predicates (EDB) are left as they are.
 * Bottom-up evaluation of the rewritten program then derives only facts whose bound arguments some subgoal of the
 * query asks about.
 */
import { atomVars, forwardChainVars, showAtom, type Atom, type Program, type Rule, type Term } from "./fol";

export const adornedName = (name: string, ad: string) => (ad ? `${name}_${ad}` : name);
export const magicName = (name: string, ad: string) => `magic_${adornedName(name, ad)}`;

const boundArgs = (a: Atom, ad: string): Term[] => a.args.filter((_, i) => ad[i] === "b");
const termGround = (t: Term): boolean => (t.kind === "var" ? false : t.args.every(termGround));

/** Adornment of an atom given the set of bound variables. */
export function adornment(a: Atom, bound: Set<string>): string {
  return a.args.map((t) => (termGround(t) || [...atomVars({ name: "", args: [t] })].every((v) => bound.has(v)) ? "b" : "f")).join("");
}

export interface MagicProgram {
  program: Program;
  /** rewritten guarded rules and magic rules, in order */
  rules: { kind: "guarded" | "magic"; rule: Rule; from: number }[];
  seed: Atom;
  /** the query, renamed to its adorned predicate */
  query: Atom;
  adorned: string[];
}

export function magicRewrite(p: Program, query: Atom): MagicProgram {
  const idb = new Set(p.rules.map((r) => r.head.name));
  const qad = adornment(query, new Set());
  const seed: Atom = { name: magicName(query.name, qad), args: boundArgs(query, qad) };
  const todo: [string, string][] = [[query.name, qad]];
  const done = new Set<string>();
  const rules: MagicProgram["rules"] = [];
  const adorned: string[] = [];
  while (todo.length) {
    const [name, ad] = todo.shift()!;
    const key = adornedName(name, ad);
    if (done.has(key)) continue;
    done.add(key);
    adorned.push(key);
    p.rules.forEach((r, ri) => {
      if (r.head.name !== name || r.head.args.length !== ad.length) return;
      const bound = new Set<string>();
      r.head.args.forEach((t, i) => {
        if (ad[i] === "b") atomVars({ name: "", args: [t] }, bound);
      });
      const guard: Atom = { name: magicName(name, ad), args: boundArgs(r.head, ad) };
      const body: Atom[] = [];
      r.body.forEach((b) => {
        if (idb.has(b.name)) {
          const bad = adornment(b, bound);
          const magicHead: Atom = { name: magicName(b.name, bad), args: boundArgs(b, bad) };
          // a magic rule whose head is just its guard adds nothing
          if (!(body.length === 0 && showAtom(magicHead) === showAtom(guard))) rules.push({ kind: "magic", rule: { head: magicHead, body: [guard, ...body] }, from: ri });
          if (!done.has(adornedName(b.name, bad))) todo.push([b.name, bad]);
          body.push({ name: adornedName(b.name, bad), args: b.args });
        } else body.push(b);
        atomVars(b, bound);
      });
      rules.push({ kind: "guarded", rule: { head: { name: adornedName(name, ad), args: r.head.args }, body: [guard, ...body] }, from: ri });
    });
  }
  return { program: { facts: [...p.facts, seed], rules: rules.map((r) => r.rule) }, rules, seed, query: { name: adornedName(query.name, qad), args: query.args }, adorned };
}

export const showRule = (r: Rule) => `${showAtom(r.head)} :- ${r.body.map(showAtom).join(", ")}.`;

export interface MagicResult {
  rewrite: MagicProgram;
  answers: string[];
  magicFacts: string[];
  /** derived facts other than magic facts */
  derived: string[];
  unifications: number;
  rounds: number;
  /** per round: magic facts and other facts added */
  perRound: { magic: string[]; other: string[] }[];
}

/** Does a ground fact of the query's predicate match the query (constants equal)? */
const matchesQuery = (q: Atom, fact: string): boolean => {
  const inner = fact.slice(fact.indexOf("(") + 1, -1).split(", ");
  return q.args.every((t, i) => t.kind === "var" || showAtom({ name: "", args: [t] }).slice(1, -1) === inner[i]);
};

export function magicEval(p: Program, query: Atom): MagicResult {
  const rewrite = magicRewrite(p, query);
  const stats = { unifications: 0 };
  const fc = forwardChainVars(rewrite.program, "semi-naive", 500, stats);
  const edb = new Set(rewrite.program.facts.map(showAtom));
  const derived = fc.facts.filter((f) => !edb.has(f));
  const prefix = `${rewrite.query.name}(`;
  const answers = derived.filter((f) => (f.startsWith(prefix) || f === rewrite.query.name) && matchesQuery(query, f)).map((f) => (query.args.length ? `${query.name}${f.slice(rewrite.query.name.length)}` : query.name));
  const isMagic = (f: string) => f.startsWith("magic_");
  return {
    rewrite,
    answers,
    magicFacts: [showAtom(rewrite.seed), ...derived.filter(isMagic)],
    derived: derived.filter((f) => !isMagic(f)),
    unifications: stats.unifications,
    rounds: fc.rounds.length,
    perRound: fc.rounds.map((r) => ({ magic: r.added.map((d) => d.fact).filter(isMagic), other: r.added.map((d) => d.fact).filter((f) => !isMagic(f)) })),
  };
}

