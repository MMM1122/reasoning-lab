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

/* ---------------- Top-down proof (backward chaining) ---------------- */

export interface TopDownStep {
  /** resolve: a clause replaced the selected atom; fail: no clause has it as head; loop: the atom is one of its own ancestors; proved: the answer clause is empty; cutoff: the step budget ran out */
  kind: "resolve" | "fail" | "loop" | "proved" | "cutoff";
  /** the answer clause's body before this step (yes ← goals) */
  goals: string[];
  selected?: string;
  /** "fact" or the rule's id */
  clause?: string;
  /** the answer clause's body after a resolve step */
  after?: string[];
  /** depth of the choice in the search tree */
  depth: number;
}

export interface TopDownResult {
  proved: boolean;
  /** true when the step budget ran out before the search finished */
  cutoff: boolean;
  steps: TopDownStep[];
  /** number of clause uses (resolve steps), including those later undone by backtracking */
  resolutions: number;
  /** distinct atoms the procedure selected */
  selected: string[];
}

/**
 * The top-down proof procedure for definite clauses (SLD resolution), searched depth-first. The answer clause starts as
 * yes ← query; each step selects the leftmost atom and replaces it by the body of a clause with that atom as head
 * (a fact has an empty body). Clauses are tried facts first, then rules in the order given; when a choice leads nowhere
 * the search backtracks to the next clause. With `loopCheck`, a branch is abandoned when the selected atom is already
 * being proved further up the same branch (one of its ancestors). `maxResolutions` caps the work, since without the
 * loop check a cyclic rule set can make the search run forever.
 */
export function topDownProve(facts: string[], rules: HornRule[], query: string[], opts: { loopCheck?: boolean; maxResolutions?: number } = {}): TopDownResult {
  const loopCheck = opts.loopCheck ?? true;
  const max = opts.maxResolutions ?? 200;
  const factSet = new Set(facts);
  const steps: TopDownStep[] = [];
  const selected = new Set<string>();
  let resolutions = 0;
  let cutoff = false;
  type Goal = { atom: string; anc: string[] };
  const solve = (goals: Goal[], depth: number): boolean => {
    const names = goals.map((g) => g.atom);
    if (!goals.length) {
      steps.push({ kind: "proved", goals: [], depth });
      return true;
    }
    const [g, ...rest] = goals;
    selected.add(g.atom);
    if (loopCheck && g.anc.includes(g.atom)) {
      steps.push({ kind: "loop", goals: names, selected: g.atom, depth });
      return false;
    }
    const choices: { id: string; body: string[] }[] = [...(factSet.has(g.atom) ? [{ id: "fact", body: [] }] : []), ...rules.filter((r) => r.head === g.atom).map((r) => ({ id: r.id, body: r.body }))];
    if (!choices.length) {
      steps.push({ kind: "fail", goals: names, selected: g.atom, depth });
      return false;
    }
    for (const c of choices) {
      if (resolutions >= max) {
        if (!cutoff) steps.push({ kind: "cutoff", goals: names, selected: g.atom, depth });
        cutoff = true;
        return false;
      }
      const next = [...c.body.map((b) => ({ atom: b, anc: [...g.anc, g.atom] })), ...rest];
      resolutions++;
      steps.push({ kind: "resolve", goals: names, selected: g.atom, clause: c.id, after: next.map((x) => x.atom), depth });
      if (solve(next, depth + 1)) return true;
      if (cutoff) return false;
    }
    return false;
  };
  const proved = solve(query.map((q) => ({ atom: q, anc: [] })), 0);
  return { proved, cutoff, steps, resolutions, selected: [...selected] };
}

/** Example knowledge bases for comparing forward chaining with the top-down procedure. */
export const HORN_EXAMPLES: Record<string, { text: string; query: string }> = {
  rain: { text: "Rain\nRain -> WetGround\nWetGround -> SlipperyRoad\nSprinkler -> WetGround\nSlipperyRoad & Night -> Accident\nCold & WetGround -> Ice", query: "SlipperyRoad" },
  rainFail: { text: "Rain\nRain -> WetGround\nWetGround -> SlipperyRoad\nSprinkler -> WetGround\nSlipperyRoad & Night -> Accident\nCold & WetGround -> Ice", query: "Accident" },
  many: { text: "Rain\nNight\nCold\nSun\nRain -> WetGround\nWetGround -> SlipperyRoad\nSprinkler -> WetGround\nSlipperyRoad & Night -> Accident\nCold & WetGround -> Ice\nSun -> Warm\nWarm & Sun -> Picnic\nPicnic -> Happy", query: "Ice" },
  rooms: { text: "InStudy\nInKitchen -> InHall\nInStudy -> InHall\nInHall -> InKitchen\nInKitchen -> InGarden", query: "InGarden" },
};

export interface ChainingComparison {
  id: string;
  query: string;
  /** atoms forward chaining derives (it derives everything it can, whatever the query) */
  forwardAtoms: number;
  entailed: boolean;
  withCheck: TopDownResult;
  withoutCheck: TopDownResult;
}

export function chainingComparison(maxResolutions = 200): ChainingComparison[] {
  return Object.entries(HORN_EXAMPLES).map(([id, ex]) => {
    const kb = parseHornKB(ex.text);
    const fc = forwardChain(kb.facts, kb.rules);
    return {
      id,
      query: ex.query,
      forwardAtoms: fc.inferred.size,
      entailed: fc.inferred.has(ex.query),
      withCheck: topDownProve(kb.facts, kb.rules, [ex.query], { loopCheck: true, maxResolutions }),
      withoutCheck: topDownProve(kb.facts, kb.rules, [ex.query], { loopCheck: false, maxResolutions }),
    };
  });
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

/* ---------------- Resolution refutation ---------------- */

export interface ResolutionClause {
  /** literals over 1-based indices into `vars` (+i true, −i negated), sorted */
  lits: number[];
  /** "kb" (index of the formula), "query" for the negated query, or the two parents' positions in `clauses` */
  from: { kind: "kb"; formula: number } | { kind: "query" } | { kind: "resolvent"; parents: [number, number]; on: number; round: number };
}

export interface ResolutionResult {
  vars: string[];
  /** every clause, inputs first, then resolvents in the order they were added */
  clauses: ResolutionClause[];
  inputCount: number;
  entailed: boolean;
  /** true when the clause cap stopped the search before an answer */
  cutoff: boolean;
  rounds: number;
  /** positions in `clauses` of the resolvents used to derive the empty clause, in derivation order */
  proof: number[];
}

/** All resolvents of two clauses: one per complementary pair; a resolvent with another complementary pair is a tautology and is dropped. */
export function resolve(a: number[], b: number[]): { lits: number[]; on: number }[] {
  const out: { lits: number[]; on: number }[] = [];
  for (const l of a) {
    if (!b.includes(-l)) continue;
    const lits = [...new Set([...a.filter((x) => x !== l), ...b.filter((x) => x !== -l)])].sort((x, y) => Math.abs(x) - Math.abs(y) || x - y);
    if (lits.some((x) => lits.includes(-x))) continue;
    out.push({ lits, on: Math.abs(l) });
  }
  return out;
}

/**
 * Resolution refutation: KB ⊨ α exactly when KB ∧ ¬α is unsatisfiable. Convert each KB formula and ¬α to clauses, then
 * in rounds resolve every pair of clauses that includes at least one clause from the previous round, adding resolvents
 * not seen before. The empty clause (□) means a contradiction, so α is entailed; a round that adds nothing means it is
 * not (resolution is refutation-complete). Stops at `maxClauses` clauses.
 */
export function resolutionRefutation(kb: Expr[], query: Expr, maxClauses = 400): ResolutionResult {
  const all: Expr = [...kb, query].reduce((acc: Expr | null, e) => (acc ? { type: "and", left: acc, right: e } : e), null)!;
  const vars = variables(all);
  const clauses: ResolutionClause[] = [];
  const seen = new Set<string>();
  const add = (lits: number[], from: ResolutionClause["from"]) => {
    const k = lits.join(",");
    if (seen.has(k)) return false;
    seen.add(k);
    clauses.push({ lits, from });
    return true;
  };
  const inputs: [Expr, ResolutionClause["from"]][] = [...kb.map((e, i) => [e, { kind: "kb", formula: i }] as [Expr, ResolutionClause["from"]]), [{ type: "not", arg: query }, { kind: "query" }]];
  for (const [e, from] of inputs) {
    const c = toCNF(e);
    for (const cl of c.clauses) add(cl.map((l) => Math.sign(l) * (vars.indexOf(c.vars[Math.abs(l) - 1]) + 1)).sort((x, y) => Math.abs(x) - Math.abs(y) || x - y), from);
  }
  const inputCount = clauses.length;
  const trace = (pos: number): number[] => {
    const f = clauses[pos].from;
    if (f.kind !== "resolvent") return [];
    const before = [...trace(f.parents[0]), ...trace(f.parents[1])];
    return [...new Set([...before, pos])].sort((a, b) => a - b);
  };
  const done = (entailed: boolean, cutoff: boolean, rounds: number, empty = -1): ResolutionResult => ({ vars, clauses, inputCount, entailed, cutoff, rounds, proof: empty >= 0 ? trace(empty) : [] });
  if (clauses.some((c) => c.lits.length === 0)) return done(true, false, 0, clauses.findIndex((c) => c.lits.length === 0));
  let lastStart = 0;
  for (let round = 1; ; round++) {
    const end = clauses.length;
    for (let j = lastStart; j < end; j++)
      for (let i = 0; i < j; i++) {
        for (const r of resolve(clauses[i].lits, clauses[j].lits)) {
          if (add(r.lits, { kind: "resolvent", parents: [i, j], on: r.on, round }) && r.lits.length === 0) return done(true, false, round, clauses.length - 1);
          if (clauses.length >= maxClauses) return done(false, true, round);
        }
      }
    if (clauses.length === end) return done(false, false, round);
    lastStart = end;
  }
}

export const RESOLUTION_EXAMPLES: Record<string, { kb: string[]; query: string }> = {
  modusPonens: { kb: ["P -> Q", "P"], query: "Q" },
  disjunction: { kb: ["A | B", "~A"], query: "B" },
  rain: { kb: ["Rain -> WetGround", "WetGround -> SlipperyRoad", "Rain"], query: "SlipperyRoad" },
  cases: { kb: ["A | B", "A -> C", "B -> C"], query: "C" },
  converse: { kb: ["P -> Q", "Q"], query: "P" },
};

export interface ResolutionComparison {
  id: string;
  vars: number;
  /** truth-table rows model checking enumerates */
  rows: number;
  inputClauses: number;
  /** clauses the refutation added before it stopped */
  generated: number;
  proofSteps: number;
  entailed: boolean;
  /** what model checking says, as a cross-check */
  modelCheck: boolean;
}

export function resolutionComparison(): ResolutionComparison[] {
  return Object.entries(RESOLUTION_EXAMPLES).map(([id, ex]) => {
    const kb = ex.kb.map(parse),
      q = parse(ex.query);
    const r = resolutionRefutation(kb, q);
    return { id, vars: r.vars.length, rows: 2 ** r.vars.length, inputClauses: r.inputCount, generated: r.clauses.length - r.inputCount, proofSteps: r.proof.length, entailed: r.entailed, modelCheck: entails(kb, q).entails };
  });
}
