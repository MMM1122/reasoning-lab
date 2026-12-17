/**
 * Propositional logic: parser, evaluation, truth tables, satisfiability, equivalence, entailment,
 * and forward chaining over definite Horn clauses.
 */

export type Expr =
  | { type: "var"; name: string }
  | { type: "const"; value: boolean }
  | { type: "not"; arg: Expr }
  | { type: "and" | "or" | "implies" | "iff"; left: Expr; right: Expr };

type Tok = { t: "id"; v: string } | { t: "op"; v: string } | { t: "lp" } | { t: "rp" };

const OPS: [string, string][] = [
  ["<->", "iff"],
  ["<=>", "iff"],
  ["↔", "iff"],
  ["->", "implies"],
  ["=>", "implies"],
  ["→", "implies"],
  ["&&", "and"],
  ["&", "and"],
  ["∧", "and"],
  ["^", "and"],
  ["||", "or"],
  ["|", "or"],
  ["∨", "or"],
  ["!", "not"],
  ["~", "not"],
  ["¬", "not"],
];

export function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "(") {
      out.push({ t: "lp" });
      i++;
      continue;
    }
    if (ch === ")") {
      out.push({ t: "rp" });
      i++;
      continue;
    }
    const op = OPS.find(([s]) => src.startsWith(s, i));
    if (op) {
      out.push({ t: "op", v: op[1] });
      i += op[0].length;
      continue;
    }
    const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
    if (m) {
      const w = m[0];
      const lw = w.toLowerCase();
      if (lw === "and" || lw === "or" || lw === "not" || lw === "implies" || lw === "iff") out.push({ t: "op", v: lw });
      else out.push({ t: "id", v: w });
      i += w.length;
      continue;
    }
    throw new Error(`Unexpected character '${ch}' at position ${i}`);
  }
  return out;
}

/** Precedence (loosest → tightest): ↔, → (right-assoc), ∨, ∧, ¬ */
export function parse(src: string): Expr {
  const toks = tokenize(src);
  let p = 0;
  const peekOp = (v: string) => toks[p]?.t === "op" && (toks[p] as { v: string }).v === v;
  const iff = (): Expr => {
    let l = imp();
    while (peekOp("iff")) {
      p++;
      l = { type: "iff", left: l, right: imp() };
    }
    return l;
  };
  const imp = (): Expr => {
    const l = or();
    if (peekOp("implies")) {
      p++;
      return { type: "implies", left: l, right: imp() };
    }
    return l;
  };
  const or = (): Expr => {
    let l = and();
    while (peekOp("or")) {
      p++;
      l = { type: "or", left: l, right: and() };
    }
    return l;
  };
  const and = (): Expr => {
    let l = not();
    while (peekOp("and")) {
      p++;
      l = { type: "and", left: l, right: not() };
    }
    return l;
  };
  const not = (): Expr => {
    if (peekOp("not")) {
      p++;
      return { type: "not", arg: not() };
    }
    return atom();
  };
  const atom = (): Expr => {
    const t = toks[p];
    if (!t) throw new Error("Unexpected end of expression");
    if (t.t === "lp") {
      p++;
      const e = iff();
      if (toks[p]?.t !== "rp") throw new Error("Missing closing parenthesis");
      p++;
      return e;
    }
    if (t.t === "id") {
      p++;
      if (t.v === "True" || t.v === "T" || t.v === "true") return { type: "const", value: true };
      if (t.v === "False" || t.v === "F" || t.v === "false") return { type: "const", value: false };
      return { type: "var", name: t.v };
    }
    throw new Error("Expected a proposition or '('");
  };
  const e = iff();
  if (p !== toks.length) throw new Error("Unexpected token after end of expression");
  return e;
}

export function variables(e: Expr, acc = new Set<string>()): string[] {
  if (e.type === "var") acc.add(e.name);
  else if (e.type === "not") variables(e.arg, acc);
  else if (e.type !== "const") {
    variables(e.left, acc);
    variables(e.right, acc);
  }
  return [...acc].sort();
}

export function evaluate(e: Expr, m: Record<string, boolean>): boolean {
  switch (e.type) {
    case "var":
      return Boolean(m[e.name]);
    case "const":
      return e.value;
    case "not":
      return !evaluate(e.arg, m);
    case "and":
      return evaluate(e.left, m) && evaluate(e.right, m);
    case "or":
      return evaluate(e.left, m) || evaluate(e.right, m);
    case "implies":
      return !evaluate(e.left, m) || evaluate(e.right, m);
    case "iff":
      return evaluate(e.left, m) === evaluate(e.right, m);
  }
}

const SYM = { and: "∧", or: "∨", implies: "→", iff: "↔" } as const;
export function show(e: Expr, top = true): string {
  switch (e.type) {
    case "var":
      return e.name;
    case "const":
      return e.value ? "⊤" : "⊥";
    case "not":
      return `¬${show(e.arg, false)}`;
    default: {
      const s = `${show(e.left, false)} ${SYM[e.type]} ${show(e.right, false)}`;
      return top ? s : `(${s})`;
    }
  }
}

export function models(vars: string[]): Record<string, boolean>[] {
  const n = vars.length;
  return Array.from({ length: 1 << n }, (_, i) => Object.fromEntries(vars.map((v, k) => [v, !((i >> (n - 1 - k)) & 1)])));
}

export interface TruthRow {
  model: Record<string, boolean>;
  values: boolean[];
}

/** Truth table with one column per sub-expression (innermost first) and the full expression last. */
export function truthTable(e: Expr): { vars: string[]; columns: string[]; rows: TruthRow[] } {
  const vars = variables(e);
  const subs: Expr[] = [];
  const collect = (x: Expr) => {
    if (x.type === "not") collect(x.arg);
    else if (x.type !== "var" && x.type !== "const") {
      collect(x.left);
      collect(x.right);
    }
    if (x.type !== "var" && !subs.some((s) => show(s) === show(x))) subs.push(x);
  };
  collect(e);
  return {
    vars,
    columns: subs.map((s) => show(s)),
    rows: models(vars).map((m) => ({ model: m, values: subs.map((s) => evaluate(s, m)) })),
  };
}

export function satisfiable(e: Expr): Record<string, boolean> | null {
  for (const m of models(variables(e))) if (evaluate(e, m)) return m;
  return null;
}
export const valid = (e: Expr) => satisfiable({ type: "not", arg: e }) === null;

export function equivalent(a: Expr, b: Expr): { equivalent: boolean; counterexample: Record<string, boolean> | null } {
  const ce = satisfiable({ type: "not", arg: { type: "iff", left: a, right: b } });
  return { equivalent: ce === null, counterexample: ce };
}

/** KB ⊨ α iff every model of KB is a model of α. Returns a counter-model if not. */
export function entails(kb: Expr[], alpha: Expr): { entails: boolean; counterexample: Record<string, boolean> | null; modelsOfKB: number } {
  const vars = [...new Set([...kb.flatMap((k) => variables(k)), ...variables(alpha)])].sort();
  let count = 0;
  for (const m of models(vars)) {
    if (kb.every((k) => evaluate(k, m))) {
      count++;
      if (!evaluate(alpha, m)) return { entails: false, counterexample: m, modelsOfKB: count };
    }
  }
  return { entails: true, counterexample: null, modelsOfKB: count };
}

/* ---------------- Horn clauses & forward chaining ---------------- */

export interface HornRule {
  id: string;
  body: string[];
  head: string;
}

/** Parse lines like "Rain", "Rain -> WetGround", "A & B -> C", "A, B => C". */
export function parseHornKB(text: string): { facts: string[]; rules: HornRule[]; errors: string[] } {
  const facts: string[] = [];
  const rules: HornRule[] = [];
  const errors: string[] = [];
  text.split("\n").forEach((raw, i) => {
    const line = raw.replace(/#.*/, "").trim();
    if (!line) return;
    const m = /^(.*?)\s*(?:->|=>|→)\s*([A-Za-z_][A-Za-z0-9_]*)$/.exec(line);
    if (m) {
      const body = m[1]
        .split(/\s*(?:,|&|∧|\band\b)\s*/i)
        .map((s) => s.trim())
        .filter(Boolean);
      if (!body.length || body.some((b) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(b))) errors.push(`Line ${i + 1}: body must be atoms joined by ∧`);
      else rules.push({ id: `r${rules.length + 1}`, body, head: m[2] });
      return;
    }
    const f = line.replace(/\s*=\s*(true|True|T)\s*$/, "");
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(f)) facts.push(f);
    else errors.push(`Line ${i + 1}: not a fact or definite clause`);
  });
  return { facts, rules, errors };
}

export interface FCStep {
  rule: HornRule | null;
  derived: string;
  justification: string[];
  agenda: string[];
  inferred: string[];
}

/** Forward chaining (agenda-based). Each derived atom records the rule and premises that justify it. */
export function forwardChain(facts: string[], rules: HornRule[]): { steps: FCStep[]; inferred: Set<string>; justification: Record<string, { rule: string | null; premises: string[] }> } {
  const inferred = new Set<string>();
  const count: Record<string, number> = Object.fromEntries(rules.map((r) => [r.id, new Set(r.body).size]));
  const agenda = [...facts];
  const justification: Record<string, { rule: string | null; premises: string[] }> = {};
  const steps: FCStep[] = [];
  const pendingRule: Record<string, HornRule | null> = Object.fromEntries(facts.map((f) => [f, null]));
  while (agenda.length) {
    const p = agenda.shift()!;
    if (inferred.has(p)) continue;
    inferred.add(p);
    const rule = pendingRule[p] ?? null;
    justification[p] = { rule: rule?.id ?? null, premises: rule ? [...new Set(rule.body)] : [] };
    steps.push({ rule, derived: p, justification: justification[p].premises, agenda: agenda.slice(), inferred: [...inferred] });
    for (const r of rules) {
      if (!r.body.includes(p)) continue;
      count[r.id]--;
      if (count[r.id] === 0 && !inferred.has(r.head) && !agenda.includes(r.head)) {
        agenda.push(r.head);
        pendingRule[r.head] = r;
      }
    }
  }
  return { steps, inferred, justification };
}

/** A CNF literal over named variables. */
export interface CnfResult {
  vars: string[];
  /** clauses over 1-based variable indices into `vars` (+i true, −i negated) */
  clauses: number[][];
  /** true when distribution would exceed the clause cap */
  tooLarge: boolean;
}

/**
 * Conjunctive normal form by the textbook route: (1) replace α↔β by (α→β)∧(β→α) and α→β by ¬α∨β,
 * (2) push ¬ inwards (De Morgan, double negation), (3) distribute ∨ over ∧. Tautological clauses (P ∨ ¬P) and
 * duplicates are dropped. Step 3 can blow up exponentially, so it stops at `cap` clauses.
 */
export function toCNF(e: Expr, cap = 256): CnfResult {
  const vars = variables(e);
  const idx = new Map(vars.map((v, i) => [v, i + 1]));
  let tooLarge = false;
  type C = number[][]; // [] = true, [[]] = false
  const norm = (c: number[]): number[] | null => {
    const s = [...new Set(c)].sort((a, b) => Math.abs(a) - Math.abs(b) || a - b);
    for (const l of s) if (s.includes(-l)) return null;
    return s;
  };
  const dedupe = (cs: C): C => {
    const seen = new Set<string>();
    return cs.filter((c) => {
      const k = c.join(",");
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  };
  const go = (x: Expr, neg: boolean): C => {
    if (tooLarge) return [];
    switch (x.type) {
      case "var":
        return [[neg ? -idx.get(x.name)! : idx.get(x.name)!]];
      case "const":
        return x.value !== neg ? [] : [[]];
      case "not":
        return go(x.arg, !neg);
      case "implies":
        return go({ type: "or", left: { type: "not", arg: x.left }, right: x.right }, neg);
      case "iff":
        return go(
          { type: "and", left: { type: "implies", left: x.left, right: x.right }, right: { type: "implies", left: x.right, right: x.left } },
          neg,
        );
      case "and":
      case "or": {
        const conj = (x.type === "and") !== neg; // De Morgan
        const a = go(x.left, neg),
          b = go(x.right, neg);
        if (conj) return dedupe([...a, ...b]);
        const out: C = [];
        for (const ca of a)
          for (const cb of b) {
            const c = norm([...ca, ...cb]);
            if (c) out.push(c);
            if (out.length > cap) {
              tooLarge = true;
              return [];
            }
          }
        return dedupe(out);
      }
    }
  };
  const clauses = go(e, false).map((c) => norm(c)!).filter(Boolean);
  if (!tooLarge && clauses.length > cap) tooLarge = true;
  return { vars, clauses: tooLarge ? [] : dedupe(clauses), tooLarge };
}

/** Show a clause with variable names. */
export const showClause = (c: number[], vars: string[]) => (c.length ? c.map((l) => (l > 0 ? vars[l - 1] : `¬${vars[-l - 1]}`)).join(" ∨ ") : "□");
