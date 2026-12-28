/**
 * First-order terms, unification and forward chaining with variables (Datalog-style definite clauses).
 * Convention (as in Prolog and in Poole & Mackworth's Datalog): a name starting with an upper-case letter or "_" is a
 * variable; any other name is a constant, or a function symbol when followed by arguments.
 */

export type Term = { kind: "var"; name: string } | { kind: "fn"; name: string; args: Term[] };
/** An atom is written like a term: a predicate symbol applied to arguments (or a bare proposition). */
export type Atom = { name: string; args: Term[] };
export type Subst = Map<string, Term>;

const isVarName = (s: string) => /^[A-Z_]/.test(s);

/** Parse a term or atom such as knows(john, mother(X)). Throws on bad syntax. */
export function parseTerm(src: string): Term {
  let i = 0;
  const ws = () => {
    while (i < src.length && /\s/.test(src[i])) i++;
  };
  const term = (): Term => {
    ws();
    const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
    if (!m) throw new Error(`expected a name at position ${i + 1}`);
    i += m[0].length;
    ws();
    if (src[i] !== "(") return isVarName(m[0]) ? { kind: "var", name: m[0] } : { kind: "fn", name: m[0], args: [] };
    if (isVarName(m[0])) throw new Error(`a variable (${m[0]}) cannot take arguments`);
    i++;
    const args: Term[] = [];
    ws();
    if (src[i] === ")") throw new Error(`empty argument list after ${m[0]}`);
    for (;;) {
      args.push(term());
      ws();
      if (src[i] === ",") {
        i++;
        continue;
      }
      if (src[i] === ")") {
        i++;
        break;
      }
      throw new Error(`expected "," or ")" at position ${i + 1}`);
    }
    return { kind: "fn", name: m[0], args };
  };
  const t = term();
  ws();
  if (i < src.length) throw new Error(`unexpected "${src[i]}" at position ${i + 1}`);
  return t;
}

export function parseAtom(src: string): Atom {
  const t = parseTerm(src);
  if (t.kind === "var") throw new Error("an atom cannot be a variable");
  return { name: t.name, args: t.args };
}

export const atomTerm = (a: Atom): Term => ({ kind: "fn", name: a.name, args: a.args });

export function showTerm(t: Term): string {
  return t.kind === "var" ? t.name : t.args.length ? `${t.name}(${t.args.map(showTerm).join(", ")})` : t.name;
}
export const showAtom = (a: Atom) => showTerm(atomTerm(a));

export function substitute(t: Term, s: Subst): Term {
  if (t.kind === "var") return s.has(t.name) ? substitute(s.get(t.name)!, s) : t;
  return t.args.length ? { kind: "fn", name: t.name, args: t.args.map((a) => substitute(a, s)) } : t;
}
export const substituteAtom = (a: Atom, s: Subst): Atom => ({ name: a.name, args: a.args.map((x) => substitute(x, s)) });

export function occurs(v: string, t: Term): boolean {
  return t.kind === "var" ? t.name === v : t.args.some((a) => occurs(v, a));
}

export function termEquals(a: Term, b: Term): boolean {
  if (a.kind !== b.kind || a.name !== b.name) return false;
  if (a.kind === "var" || b.kind === "var") return true;
  return a.args.length === b.args.length && a.args.every((x, i) => termEquals(x, b.args[i]));
}

export const showSubst = (s: Subst) => `{${[...s].map(([v, t]) => `${v}/${showTerm(t)}`).join(", ")}}`;

export type UnifyRule = "delete" | "decompose" | "swap" | "eliminate" | "clash" | "occurs";
export interface UnifyStep {
  /** The equations still to solve before this step, the first being the one the step works on. */
  equations: [Term, Term][];
  /** The substitution built so far, before this step. */
  subst: [string, Term][];
  rule: UnifyRule;
}
export interface UnifyResult {
  steps: UnifyStep[];
  /** The most general unifier in solved form (each variable bound to a term free of bound variables), or null. */
  mgu: Subst | null;
  failure?: "clash" | "occurs";
}

/**
 * Unification as equation solving (Martelli and Montanari): repeatedly take the first equation s = t and
 * delete it if both sides are identical, decompose f(..) = f(..) into argument equations, swap t = X into X = t,
 * eliminate X = t by binding X to t and substituting t for X everywhere (failing if X occurs in t), and fail on
 * different function symbols or arities.
 */
export function unify(a: Term, b: Term): UnifyResult {
  let eqs: [Term, Term][] = [[a, b]];
  let subst: [string, Term][] = [];
  const steps: UnifyStep[] = [];
  while (eqs.length) {
    const [s, t] = eqs[0];
    const rest = eqs.slice(1);
    const record = (rule: UnifyRule) => steps.push({ equations: eqs, subst, rule });
    if (termEquals(s, t)) {
      record("delete");
      eqs = rest;
    } else if (s.kind === "fn" && t.kind === "fn") {
      if (s.name !== t.name || s.args.length !== t.args.length) {
        record("clash");
        return { steps, mgu: null, failure: "clash" };
      }
      record("decompose");
      eqs = [...s.args.map((x, i): [Term, Term] => [x, t.args[i]]), ...rest];
    } else if (s.kind === "fn") {
      record("swap");
      eqs = [[t, s], ...rest];
    } else {
      if (occurs(s.name, t)) {
        record("occurs");
        return { steps, mgu: null, failure: "occurs" };
      }
      record("eliminate");
      const one: Subst = new Map([[s.name, t]]);
      subst = [...subst.map(([v, x]): [string, Term] => [v, substitute(x, one)]), [s.name, t]];
      eqs = rest.map(([x, y]): [Term, Term] => [substitute(x, one), substitute(y, one)]);
    }
  }
  return { steps, mgu: new Map(subst) };
}

export const UNIFY_PRESETS: { id: string; a: string; b: string }[] = [
  { id: "mother", a: "knows(john, X)", b: "knows(Y, mother(Y))" },
  { id: "clash", a: "knows(john, X)", b: "knows(X, elizabeth)" },
  { id: "occurs", a: "p(X, f(X))", b: "p(Y, Y)" },
  { id: "chain", a: "p(X, Y, Z)", b: "p(Y, Z, a)" },
  { id: "nested", a: "q(f(X, b), Y)", b: "q(f(a, Z), g(Z))" },
];

export interface Rule {
  head: Atom;
  body: Atom[];
}
export interface Program {
  facts: Atom[];
  rules: Rule[];
}

const termVars = (t: Term, out: Set<string>) => {
  if (t.kind === "var") out.add(t.name);
  else t.args.forEach((x) => termVars(x, out));
  return out;
};
export const atomVars = (a: Atom, out = new Set<string>()) => {
  a.args.forEach((x) => termVars(x, out));
  return out;
};
const ground = (a: Atom) => atomVars(a).size === 0;

/**
 * Parse clauses ending in ".": facts such as parent(ann, bob). and rules such as
 * grandparent(X, Z) :- parent(X, Y), parent(Y, Z).  ("<-" or "←" also work for ":-", and "&" or "∧" for ",").
 * Facts must be ground and rules safe (every head variable appears in the body), so forward chaining only ever
 * derives ground facts. Lines starting with % are comments.
 */
export function parseProgram(src: string): Program {
  const text = src
    .split("\n")
    .map((l) => l.replace(/%.*$/, ""))
    .join(" ");
  const clauses = text
    .split(".")
    .map((c) => c.trim())
    .filter(Boolean);
  if (!/\.\s*$/.test(text.trim()) && text.trim()) throw new Error("every clause must end with a full stop");
  const facts: Atom[] = [];
  const rules: Rule[] = [];
  for (const c of clauses) {
    const parts = c.split(/:-|<-|←/);
    if (parts.length > 2) throw new Error(`more than one ":-" in "${c}"`);
    const head = parseAtom(parts[0]);
    if (parts.length === 1) {
      if (!ground(head)) throw new Error(`the fact ${showAtom(head)} contains a variable`);
      facts.push(head);
      continue;
    }
    // split the body on top-level commas (commas inside parentheses separate arguments)
    const body: string[] = [];
    let depth = 0;
    let cur = "";
    for (const ch of parts[1].replace(/∧|&/g, ",")) {
      if (ch === "(") depth++;
      if (ch === ")") depth--;
      if (ch === "," && depth === 0) {
        body.push(cur);
        cur = "";
      } else cur += ch;
    }
    body.push(cur);
    const atoms = body.map((b) => parseAtom(b));
    const bodyVars = new Set<string>();
    atoms.forEach((a) => atomVars(a, bodyVars));
    for (const v of atomVars(head)) if (!bodyVars.has(v)) throw new Error(`unsafe rule: ${v} appears in the head of "${c}" but not in its body`);
    rules.push({ head, body: atoms });
  }
  return { facts, rules };
}

/** Match a rule atom (with variables) against a ground fact, extending s; null when they do not match. */
export function match(pattern: Atom, fact: Atom, s: Subst): Subst | null {
  if (pattern.name !== fact.name || pattern.args.length !== fact.args.length) return null;
  const r = unify(atomTerm(substituteAtom(pattern, s)), atomTerm(fact));
  if (!r.mgu) return null;
  const out = new Map(s);
  for (const [v, t] of r.mgu) out.set(v, t);
  return out;
}

export interface Derivation {
  fact: string;
  round: number;
  rule: number;
  /** The rule's variable bindings, and the body facts that justify the new fact. */
  subst: string;
  from: string[];
}
export interface ChainRound {
  round: number;
  /** Facts first derived in this round. */
  added: Derivation[];
  /** Satisfying substitutions found for rule bodies in this round, including those that re-derive known facts. */
  matches: number;
}
export interface ChainResult {
  rounds: ChainRound[];
  /** All facts, given and derived, in the order they were added. */
  facts: string[];
  derivedIn: Map<string, number>;
  /** True when a round added nothing (the fixpoint was confirmed); false when stopped by maxRounds. */
  fixpoint: boolean;
}

/**
 * Bottom-up (forward) chaining in rounds. In each round every rule is matched against the facts known at the
 * start of the round; heads of all satisfying substitutions not already known are added together at the end of
 * the round. "naive" matches against all known facts every round; "semi-naive" only counts substitutions whose
 * body uses at least one fact added in the previous round (evaluated as old facts before the delta position, the
 * delta at it and all facts after it), which finds exactly the new consequences without re-deriving old ones.
 */
/** stats.unifications counts unification attempts between a rule's body atom and a fact with the same predicate and arity. */
export function forwardChainVars(p: Program, mode: "naive" | "semi-naive" = "naive", maxRounds = 200, stats?: { unifications: number }): ChainResult {
  const known = new Map<string, Atom>();
  const derivedIn = new Map<string, number>();
  const facts: string[] = [];
  for (const f of p.facts) {
    const k = showAtom(f);
    if (!known.has(k)) {
      known.set(k, f);
      derivedIn.set(k, 0);
      facts.push(k);
    }
  }
  let delta = new Set(known.keys());
  const rounds: ChainRound[] = [];
  for (let round = 1; round <= maxRounds; round++) {
    const all = [...known.values()];
    const deltaFacts = all.filter((f) => delta.has(showAtom(f)));
    const oldFacts = all.filter((f) => !delta.has(showAtom(f)));
    const added = new Map<string, Derivation>();
    let matches = 0;
    p.rules.forEach((rule, ri) => {
      const sources: Atom[][][] =
        mode === "naive" ? [rule.body.map(() => all)] : rule.body.map((_, d) => rule.body.map((__, j) => (j < d ? oldFacts : j === d ? deltaFacts : all)));
      for (const src of sources) {
        const go = (j: number, s: Subst, used: string[]) => {
          if (j === rule.body.length) {
            matches++;
            const head = substituteAtom(rule.head, s);
            const k = showAtom(head);
            if (!known.has(k) && !added.has(k)) {
              const vars = [...new Set(rule.body.flatMap((b) => [...atomVars(b)]))];
              added.set(k, { fact: k, round, rule: ri, subst: `{${vars.map((v) => `${v}/${showTerm(s.get(v)!)}`).join(", ")}}`, from: used });
            }
            return;
          }
          for (const f of src[j]) {
            if (stats && f.name === rule.body[j].name && f.args.length === rule.body[j].args.length) stats.unifications++;
            const s2 = match(rule.body[j], f, s);
            if (s2) go(j + 1, s2, [...used, showAtom(f)]);
          }
        };
        go(0, new Map(), []);
      }
    });
    rounds.push({ round, added: [...added.values()], matches });
    if (!added.size) return { rounds, facts, derivedIn, fixpoint: true };
    for (const [k, d] of added) {
      known.set(k, parseAtom(k));
      derivedIn.set(k, d.round);
      facts.push(k);
    }
    delta = new Set(added.keys());
  }
  return { rounds, facts, derivedIn, fixpoint: false };
}

const FAMILY_FACTS = `parent(ann, bob).
parent(bob, cal).
parent(bob, fay).
parent(cal, dee).
parent(dee, eve).`;

export const FAMILY_KBS = {
  linear: `${FAMILY_FACTS}
grandparent(X, Z) :- parent(X, Y), parent(Y, Z).
ancestor(X, Y) :- parent(X, Y).
ancestor(X, Z) :- parent(X, Y), ancestor(Y, Z).`,
  doubling: `${FAMILY_FACTS}
grandparent(X, Z) :- parent(X, Y), parent(Y, Z).
ancestor(X, Y) :- parent(X, Y).
ancestor(X, Z) :- ancestor(X, Y), ancestor(Y, Z).`,
} as const;
export type AncestorRule = keyof typeof FAMILY_KBS;
export const FAMILY_QUERY = "ancestor(ann, eve)";

/** A single line of descent p0 → p1 → … → p(n−1) with the ancestor rule written either way. */
export function lineProgram(n: number, rule: AncestorRule): Program {
  const facts = Array.from({ length: n - 1 }, (_, i) => `parent(p${i}, p${i + 1}).`).join("\n");
  const rules =
    rule === "linear"
      ? "ancestor(X, Y) :- parent(X, Y).\nancestor(X, Z) :- parent(X, Y), ancestor(Y, Z)."
      : "ancestor(X, Y) :- parent(X, Y).\nancestor(X, Z) :- ancestor(X, Y), ancestor(Y, Z).";
  return parseProgram(`${facts}\n${rules}`);
}

export const LINE_LENGTHS = [4, 8, 16, 32];

export interface LineRow {
  n: number;
  facts: number;
  /** Rounds until the round that adds nothing, that round included; matches summed over all rounds. */
  linear: { rounds: number; naive: number; semi: number };
  doubling: { rounds: number; naive: number; semi: number };
}
export function lineTable(): LineRow[] {
  return LINE_LENGTHS.map((n) => {
    const cell = (rule: AncestorRule) => {
      const naive = forwardChainVars(lineProgram(n, rule), "naive");
      const semi = forwardChainVars(lineProgram(n, rule), "semi-naive");
      const sum = (r: ChainResult) => r.rounds.reduce((a, x) => a + x.matches, 0);
      return { rounds: naive.rounds.length, naive: sum(naive), semi: sum(semi) };
    };
    const lin = forwardChainVars(lineProgram(n, "linear"));
    return { n, facts: lin.facts.length, linear: cell("linear"), doubling: cell("doubling") };
  });
}
