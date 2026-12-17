/**
 * Lifted partial-order planning: POP over action schemas with variables.
 *
 * A new step is added with fresh variables (?b#4 is parameter ?b of step 4). Variables are bound only when
 * something forces it:
 *   - a causal link unifies the producer's add effect with the consumer's precondition (codesignation, x = y);
 *   - a threat whose delete effect only *might* match the protected condition can be resolved by separation,
 *     a noncodesignation constraint (x ≠ y), besides demotion and promotion;
 *   - schemas marked `distinct` add x ≠ y for same-type parameters.
 * Variables still free when the plan is complete are grounded at the end by a small CSP over their types and
 * ≠ constraints. Because every *possible* threat was resolved, every such grounding of every linearization works.
 *
 * Search is the same best-first order as the ground planner: f = steps + open conditions, the open condition
 * with the fewest resolvers first. Plans are not guaranteed to be shortest.
 */
import type { Domain } from "./schemas";
import { formatAtom, parseAtom, type Atom } from "./schemas";
import type { PlanningProblem, StripsAction } from "./planning";
import { linearize, START, FINISH } from "./pop";

export type Term = string;
const isVar = (t: Term) => t.startsWith("?");

export interface LStep {
  /** schema name, or START / FINISH */
  schema: string;
  /** one term per schema parameter */
  args: Term[];
  pre: Atom[];
  add: Atom[];
  del: Atom[];
}

export interface Bindings {
  /** every variable mentioned so far → its class representative (a constant once bound) */
  rep: Record<string, Term>;
  /** type of each variable */
  type: Record<string, string>;
  /** noncodesignation constraints between terms */
  neq: [Term, Term][];
}

export interface LLink {
  from: number;
  to: number;
  cond: Atom;
}

export type LRefinement =
  | { kind: "reuse" | "new-step"; cond: Atom; producer: number; consumer: number; bound: string[] }
  | { kind: "demote" | "promote"; threat: number; link: LLink }
  | { kind: "separate"; threat: number; link: LLink; neq: [Term, Term] };

export interface LPlan {
  steps: LStep[];
  orderings: [number, number][];
  links: LLink[];
  open: { cond: Atom; step: number }[];
  b: Bindings;
  history: LRefinement[];
}

export interface LiftedPopResult {
  plan: LPlan | null;
  explored: number;
  generated: number;
  truncated: boolean;
  /** the final grounding of the variables still free when the plan was complete */
  grounding: Record<string, string> | null;
  /** one linearization, grounded */
  linearization: StripsAction[] | null;
  linearizations: number;
  separations: number;
  /** variable classes still unbound when the plan was complete (grounded only at the end) */
  freeAtEnd: string[];
}

/* ---------------- bindings ---------------- */

export function find(b: Bindings, t: Term): Term {
  return isVar(t) ? (b.rep[t] ?? t) : t;
}

function allowed(domain: Domain, b: Bindings, rep: Term): string[] | null {
  // objects allowed for a class = intersection of member variables' types (null = no variable members)
  let out: string[] | null = null;
  for (const [v, r] of Object.entries(b.rep)) {
    if (r !== rep) continue;
    const objs = domain.objects[b.type[v]] ?? [];
    out = out ? out.filter((o) => objs.includes(o)) : [...objs];
  }
  return out;
}

/** Make x and y the same term. Returns null when that is impossible (different constants, a type clash or a ≠). */
export function unify(domain: Domain, b: Bindings, x: Term, y: Term): Bindings | null {
  const rx = find(b, x),
    ry = find(b, y);
  if (rx === ry) return b;
  if (!isVar(rx) && !isVar(ry)) return null;
  const [keep, drop] = isVar(rx) ? [ry, rx] : [rx, ry];
  const rep: Record<string, Term> = {};
  for (const [v, r] of Object.entries(b.rep)) rep[v] = r === drop ? keep : r;
  const nb: Bindings = { ...b, rep };
  const objs = allowed(domain, nb, keep);
  if (objs && (objs.length === 0 || (!isVar(keep) && !objs.includes(keep)))) return null;
  if (nb.neq.some(([p, q]) => find(nb, p) === find(nb, q))) return null;
  return nb;
}

export function unifyAtoms(domain: Domain, b: Bindings, a: Atom, c: Atom): Bindings | null {
  if (a.pred !== c.pred || a.args.length !== c.args.length) return null;
  let cur: Bindings | null = b;
  for (let i = 0; i < a.args.length && cur; i++) cur = unify(domain, cur, a.args[i], c.args[i]);
  return cur;
}

export function addNeq(b: Bindings, x: Term, y: Term): Bindings | null {
  const rx = find(b, x),
    ry = find(b, y);
  if (rx === ry) return null;
  if (!isVar(rx) && !isVar(ry)) return b; // two different constants already differ
  return { ...b, neq: [...b.neq, [rx, ry]] };
}

export const showTerm = (b: Bindings, t: Term) => find(b, t);
export const showAtom = (b: Bindings, a: Atom) => formatAtom({ pred: a.pred, args: a.args.map((t) => find(b, t)) });
export const showStep = (b: Bindings, s: LStep) => (s.schema === "START" || s.schema === "FINISH" ? s.schema : `${s.schema}(${s.args.map((t) => find(b, t)).join(", ")})`);

/* ---------------- plans ---------------- */

function successors(n: number, orderings: [number, number][]): Set<number>[] {
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const [a, c] of orderings) adj[a].push(c);
  return adj.map((_, s) => {
    const seen = new Set<number>();
    const stack = [...adj[s]];
    while (stack.length) {
      const x = stack.pop()!;
      if (seen.has(x)) continue;
      seen.add(x);
      stack.push(...adj[x]);
    }
    return seen;
  });
}

function order(p: LPlan, a: number, c: number): [number, number][] | null {
  if (a === c) return null;
  const after = successors(p.steps.length, p.orderings);
  if (after[c].has(a)) return null;
  if (after[a].has(c)) return p.orderings;
  return [...p.orderings, [a, c]];
}

export function initialLiftedPlan(domain: Domain): LPlan {
  const start: LStep = { schema: "START", args: [], pre: [], add: domain.init.map(parseAtom), del: [] };
  const finish: LStep = { schema: "FINISH", args: [], pre: domain.goal.map(parseAtom), add: [], del: [] };
  return { steps: [start, finish], orderings: [[START, FINISH]], links: [], open: finish.pre.map((cond) => ({ cond, step: FINISH })), b: { rep: {}, type: {}, neq: [] }, history: [] };
}

/** A fresh step for a schema: parameters become variables ?p#id, with their types and any distinctness constraints. */
function freshStep(domain: Domain, schemaName: string, id: number, b: Bindings): { step: LStep; b: Bindings } | null {
  const s = domain.schemas.find((x) => x.name === schemaName)!;
  const ren: Record<string, string> = Object.fromEntries(s.params.map((p) => [p.name, `${p.name}#${id}`]));
  const sub = (a: string): Atom => {
    const at = parseAtom(a);
    return { pred: at.pred, args: at.args.map((x) => ren[x] ?? x) };
  };
  let nb: Bindings | null = { rep: { ...b.rep }, type: { ...b.type }, neq: b.neq };
  for (const p of s.params) {
    nb.rep[ren[p.name]] = ren[p.name];
    nb.type[ren[p.name]] = p.type;
  }
  if (s.distinct)
    for (let i = 0; i < s.params.length && nb; i++)
      for (let j = i + 1; j < s.params.length && nb; j++) if (s.params[i].type === s.params[j].type) nb = addNeq(nb, ren[s.params[i].name], ren[s.params[j].name]);
  if (!nb) return null;
  return { step: { schema: s.name, args: s.params.map((p) => ren[p.name]), pre: s.pre.map(sub), add: s.add.map(sub), del: s.del.map(sub) }, b: nb };
}

/** Possible threats: a step that may fall inside a link and whose delete effect can unify with the link's condition. */
export function findLiftedThreats(domain: Domain, p: LPlan): { threat: number; link: LLink; d: Atom }[] {
  const after = successors(p.steps.length, p.orderings);
  const out: { threat: number; link: LLink; d: Atom }[] = [];
  for (const link of p.links)
    p.steps.forEach((st, c) => {
      if (c === link.from || c === link.to) return;
      if (after[c].has(link.from) || after[link.to].has(c)) return;
      for (const d of st.del) if (unifyAtoms(domain, p.b, d, link.cond)) out.push({ threat: c, link, d });
    });
  return out;
}

const varsBoundBy = (before: Bindings, after: Bindings) => Object.keys(after.rep).filter((v) => before.rep[v] !== undefined && !isVar(after.rep[v]) && isVar(before.rep[v]));

function resolvers(domain: Domain, p: LPlan, oc: { cond: Atom; step: number }, maxSteps: number): LPlan[] {
  const out: LPlan[] = [];
  const open = p.open.filter((o) => o !== oc);
  p.steps.forEach((st, s) => {
    if (s === oc.step) return;
    for (const e of st.add) {
      const nb = unifyAtoms(domain, p.b, e, oc.cond);
      if (!nb) continue;
      const orderings = order(p, s, oc.step);
      if (!orderings) continue;
      out.push({ ...p, b: nb, orderings, open, links: [...p.links, { from: s, to: oc.step, cond: oc.cond }], history: [...p.history, { kind: "reuse", cond: oc.cond, producer: s, consumer: oc.step, bound: varsBoundBy(p.b, nb) }] });
    }
  });
  if (p.steps.length - 2 < maxSteps)
    for (const schema of domain.schemas)
      for (let k = 0; k < schema.add.length; k++) {
        if (parseAtom(schema.add[k]).pred !== oc.cond.pred) continue;
        const id = p.steps.length;
        const fresh = freshStep(domain, schema.name, id, p.b);
        if (!fresh) continue;
        const nb = unifyAtoms(domain, fresh.b, fresh.step.add[k], oc.cond);
        if (!nb) continue;
        const steps = [...p.steps, fresh.step];
        const withStep: LPlan = { ...p, steps, orderings: [...p.orderings, [START, id], [id, FINISH]] };
        const orderings = order(withStep, id, oc.step);
        if (!orderings) continue;
        out.push({
          steps,
          orderings,
          b: nb,
          links: [...p.links, { from: id, to: oc.step, cond: oc.cond }],
          open: [...open, ...fresh.step.pre.map((cond) => ({ cond, step: id }))],
          history: [...p.history, { kind: "new-step", cond: oc.cond, producer: id, consumer: oc.step, bound: varsBoundBy(p.b, nb) }],
        });
      }
  return out;
}

/** Ground the free variable classes: each gets an object of its type, respecting every ≠ constraint. */
export function groundBindings(domain: Domain, b: Bindings): Record<string, string> | null {
  const reps = [...new Set(Object.values(b.rep).filter(isVar))];
  const doms = new Map(reps.map((r) => [r, allowed(domain, b, r) ?? []]));
  reps.sort((x, y) => doms.get(x)!.length - doms.get(y)!.length);
  const val: Record<string, string> = {};
  const term = (t: Term) => {
    const r = find(b, t);
    return isVar(r) ? val[r] : r;
  };
  const ok = () => b.neq.every(([x, y]) => {
    const a = term(x),
      c = term(y);
    return a === undefined || c === undefined || a !== c;
  });
  const rec = (i: number): boolean => {
    if (i === reps.length) return true;
    for (const o of doms.get(reps[i])!) {
      val[reps[i]] = o;
      if (ok() && rec(i + 1)) return true;
      delete val[reps[i]];
    }
    return false;
  };
  if (!rec(0)) return null;
  const out: Record<string, string> = {};
  for (const v of Object.keys(b.rep)) out[v] = term(v)!;
  return out;
}

/** The ground STRIPS action of a step under a complete grounding. */
export function groundStep(st: LStep, g: Record<string, string>): StripsAction {
  const gt = (t: Term) => (isVar(t) ? g[t] : t);
  const ga = (a: Atom) => formatAtom({ pred: a.pred, args: a.args.map(gt) });
  return { name: `${st.schema}(${st.args.map(gt).join(", ")})`, pre: st.pre.map(ga), add: st.add.map(ga), del: st.del.map(ga) };
}

export function liftedPartialOrderPlan(domain: Domain, maxExplored = 20000, maxSteps = 12): LiftedPopResult {
  const start = initialLiftedPlan(domain);
  const frontier: { p: LPlan; f: number; order: number }[] = [{ p: start, f: start.open.length, order: 0 }];
  let tick = 1,
    explored = 0,
    generated = 1;
  const push = (p: LPlan) => {
    generated++;
    frontier.push({ p, f: p.steps.length - 2 + p.open.length, order: tick++ });
  };
  const none = (truncated: boolean): LiftedPopResult => ({ plan: null, explored, generated, truncated, grounding: null, linearization: null, linearizations: 0, separations: 0, freeAtEnd: [] });
  while (frontier.length) {
    let idx = 0;
    for (let i = 1; i < frontier.length; i++) {
      const a = frontier[i],
        c = frontier[idx];
      if (a.f < c.f || (a.f === c.f && a.order < c.order)) idx = i;
    }
    const { p } = frontier.splice(idx, 1)[0];
    if (explored >= maxExplored) return none(true);
    explored++;
    const threats = findLiftedThreats(domain, p);
    if (threats.length) {
      const { threat, link, d } = threats[0];
      const dem = order(p, threat, link.from);
      if (dem) push({ ...p, orderings: dem, history: [...p.history, { kind: "demote", threat, link }] });
      const pro = order(p, link.to, threat);
      if (pro) push({ ...p, orderings: pro, history: [...p.history, { kind: "promote", threat, link }] });
      // separation: force one argument position of the delete effect to differ from the protected condition
      for (let i = 0; i < d.args.length; i++) {
        const nb = addNeq(p.b, d.args[i], link.cond.args[i]);
        if (nb && nb !== p.b) push({ ...p, b: nb, history: [...p.history, { kind: "separate", threat, link, neq: [find(p.b, d.args[i]), find(p.b, link.cond.args[i])] }] });
      }
      continue;
    }
    if (!p.open.length) {
      const g = groundBindings(domain, p.b);
      if (!g) continue; // the ≠ and type constraints leave no objects: not a plan after all
      const lin = linearize({ steps: p.steps.map(() => ({ name: "", pre: [], add: [], del: [] })), orderings: p.orderings, links: [], open: [], history: [] });
      const linearization = lin.first ? lin.first.map((s) => groundStep(p.steps[s], g)) : [];
      return { plan: p, explored, generated, truncated: false, grounding: g, linearization, linearizations: lin.count, separations: p.history.filter((h) => h.kind === "separate").length, freeAtEnd: [...new Set(Object.values(p.b.rep).filter(isVar))] };
    }
    let best: LPlan[] | null = null;
    for (const oc of p.open) {
      const rs = resolvers(domain, p, oc, maxSteps);
      if (!best || rs.length < best.length) best = rs;
      if (rs.length === 0) break;
    }
    for (const r of best!) push(r);
  }
  return none(false);
}

/** The Sussman anomaly written with the Blocks World schemas (Move, ToTable, FromTable). */
export function sussmanSchemas(): Domain {
  return {
    name: "Sussman anomaly (schemas)",
    objects: { block: ["A", "B", "C"] },
    init: ["OnTable(A)", "OnTable(B)", "On(C,A)", "Clear(C)", "Clear(B)"],
    goal: ["On(A,B)", "On(B,C)"],
    schemas: [
      { name: "Move", params: [{ name: "?b", type: "block" }, { name: "?x", type: "block" }, { name: "?y", type: "block" }], pre: ["On(?b,?x)", "Clear(?b)", "Clear(?y)"], add: ["On(?b,?y)", "Clear(?x)"], del: ["On(?b,?x)", "Clear(?y)"], distinct: true },
      { name: "ToTable", params: [{ name: "?b", type: "block" }, { name: "?x", type: "block" }], pre: ["On(?b,?x)", "Clear(?b)"], add: ["OnTable(?b)", "Clear(?x)"], del: ["On(?b,?x)"], distinct: true },
      { name: "FromTable", params: [{ name: "?b", type: "block" }, { name: "?y", type: "block" }], pre: ["OnTable(?b)", "Clear(?b)", "Clear(?y)"], add: ["On(?b,?y)"], del: ["OnTable(?b)", "Clear(?y)"], distinct: true },
    ],
  };
}

/**
 * A tiny domain where separation is the only fix: Cover(?z, ?w) covers ?w and clears ?z away. Keeping Clear(A)
 * from START to FINISH while covering B forces ?z ≠ A, without choosing ?z.
 */
export function separationExample(): Domain {
  return {
    name: "Separation example",
    objects: { block: ["A", "B", "C"] },
    init: ["Clear(A)"],
    goal: ["Clear(A)", "Covered(B)"],
    schemas: [{ name: "Cover", params: [{ name: "?z", type: "block" }, { name: "?w", type: "block" }], pre: [], add: ["Covered(?w)"], del: ["Clear(?z)"] }],
  };
}

/** As a ground problem, for comparing against the ground planners. */
export const asProblem = (domain: Domain, actions: StripsAction[]): PlanningProblem => ({ name: domain.name, init: domain.init, goal: domain.goal, actions });
