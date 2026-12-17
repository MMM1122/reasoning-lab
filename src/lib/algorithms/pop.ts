/**
 * Partial-order planning (POP) over the same simplified STRIPS actions as the state-space planners.
 *
 * A partial plan holds steps, ordering constraints (a ≺ b), causal links (a —p→ b: step a achieves p for step b)
 * and open conditions (preconditions not yet supported by a link). Step 0 is START (adds the initial state) and
 * step 1 is FINISH (requires the goal). The planner searches the space of partial plans, not world states:
 *
 *   1. if a step c may fall between a and b of a link a —p→ b and c deletes p, that is a threat:
 *      resolve it by demotion (c ≺ a) or promotion (b ≺ c);
 *   2. otherwise pick an open condition p of step s and support it with an existing step that adds p
 *      and may come before s, or with a new step whose action adds p;
 *   3. a plan with no threats and no open conditions is a solution, and every ordering-consistent
 *      linearization of it is a valid totally ordered plan.
 *
 * Search is best-first on (steps + open conditions), an inadmissible but common choice, so plans are not
 * guaranteed to be shortest. The open condition with the fewest resolvers is chosen first.
 */
import type { PlanningProblem, StripsAction } from "./planning";
import { applicable, apply, satisfiesGoal } from "./planning";

export const START = 0,
  FINISH = 1;

export interface CausalLink {
  from: number;
  to: number;
  cond: string;
}
export interface OpenCondition {
  cond: string;
  step: number;
}
export type Refinement =
  | { kind: "reuse"; cond: string; producer: number; consumer: number }
  | { kind: "new-step"; cond: string; producer: number; consumer: number }
  | { kind: "demote"; threat: number; link: CausalLink }
  | { kind: "promote"; threat: number; link: CausalLink };

export interface PartialPlan {
  /** steps[i] is the action of step i; steps[0] = START, steps[1] = FINISH */
  steps: StripsAction[];
  orderings: [number, number][];
  links: CausalLink[];
  open: OpenCondition[];
  history: Refinement[];
}

export interface PopResult {
  plan: PartialPlan | null;
  explored: number;
  generated: number;
  truncated: boolean;
  /** one ordering-consistent total order of the real steps (START and FINISH removed) */
  linearization: StripsAction[] | null;
  /** number of distinct linearizations (capped at LINEARIZATION_CAP) */
  linearizations: number;
}

export const LINEARIZATION_CAP = 1000;

/** reach[a] = set of steps that must come after a (transitive closure of the orderings). */
export function successors(n: number, orderings: [number, number][]): Set<number>[] {
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const [a, b] of orderings) adj[a].push(b);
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

/** A threat: step c deletes the condition of link l and is not yet forced before l.from or after l.to. */
export function findThreats(p: PartialPlan): { threat: number; link: CausalLink }[] {
  const after = successors(p.steps.length, p.orderings);
  const out: { threat: number; link: CausalLink }[] = [];
  for (const link of p.links)
    p.steps.forEach((a, c) => {
      if (c === link.from || c === link.to || !a.del.includes(link.cond)) return;
      const cBeforeFrom = after[c].has(link.from);
      const toBeforeC = after[link.to].has(c);
      if (!cBeforeFrom && !toBeforeC) out.push({ threat: c, link });
    });
  return out;
}

const startAction = (init: string[]): StripsAction => ({ name: "START", pre: [], add: [...init], del: [] });
const finishAction = (goal: string[]): StripsAction => ({ name: "FINISH", pre: [...goal], add: [], del: [] });

export function initialPartialPlan(problem: PlanningProblem): PartialPlan {
  return {
    steps: [startAction(problem.init), finishAction(problem.goal)],
    orderings: [[START, FINISH]],
    links: [],
    open: problem.goal.map((cond) => ({ cond, step: FINISH })),
    history: [],
  };
}

/** Add a ≺ b if consistent (no cycle); returns null when b already precedes a. */
function order(p: PartialPlan, a: number, b: number): [number, number][] | null {
  if (a === b) return null;
  const after = successors(p.steps.length, p.orderings);
  if (after[b].has(a)) return null;
  if (after[a].has(b)) return p.orderings;
  return [...p.orderings, [a, b]];
}

/** All ways to support one open condition. */
function resolvers(p: PartialPlan, oc: OpenCondition, actions: StripsAction[], maxSteps: number): PartialPlan[] {
  const out: PartialPlan[] = [];
  const open = p.open.filter((o) => o !== oc);
  p.steps.forEach((a, s) => {
    if (s === oc.step || !a.add.includes(oc.cond)) return;
    const orderings = order(p, s, oc.step);
    if (!orderings) return;
    out.push({ ...p, orderings, open, links: [...p.links, { from: s, to: oc.step, cond: oc.cond }], history: [...p.history, { kind: "reuse", cond: oc.cond, producer: s, consumer: oc.step }] });
  });
  if (p.steps.length - 2 < maxSteps)
    for (const a of actions) {
      if (!a.add.includes(oc.cond)) continue;
      const id = p.steps.length;
      const steps = [...p.steps, a];
      const withStep: PartialPlan = { ...p, steps, orderings: [...p.orderings, [START, id], [id, FINISH]] };
      const orderings = order(withStep, id, oc.step);
      if (!orderings) continue;
      out.push({
        steps,
        orderings,
        links: [...p.links, { from: id, to: oc.step, cond: oc.cond }],
        open: [...open, ...a.pre.map((cond) => ({ cond, step: id }))],
        history: [...p.history, { kind: "new-step", cond: oc.cond, producer: id, consumer: oc.step }],
      });
    }
  return out;
}

/** Count linearizations (topological orders) of the real steps, up to a cap. Also returns the first one found. */
export function linearize(p: PartialPlan, cap = LINEARIZATION_CAP): { first: number[] | null; count: number } {
  const n = p.steps.length;
  const preds: number[][] = Array.from({ length: n }, () => []);
  for (const [a, b] of p.orderings) preds[b].push(a);
  const placed = new Set<number>([START]);
  const seq: number[] = [];
  let first: number[] | null = null;
  let count = 0;
  const real = n - 2;
  const rec = () => {
    if (count >= cap) return;
    if (seq.length === real) {
      count++;
      if (!first) first = [...seq];
      return;
    }
    for (let s = 2; s < n; s++) {
      if (placed.has(s) || !preds[s].every((q) => placed.has(q))) continue;
      placed.add(s);
      seq.push(s);
      rec();
      seq.pop();
      placed.delete(s);
      if (count >= cap) return;
    }
  };
  rec();
  return { first, count };
}

export function partialOrderPlan(problem: PlanningProblem, maxExplored = 20000, maxSteps = 12): PopResult {
  const start = initialPartialPlan(problem);
  const frontier: { p: PartialPlan; f: number; order: number }[] = [{ p: start, f: start.open.length, order: 0 }];
  let tick = 1,
    explored = 0,
    generated = 1;
  const push = (p: PartialPlan) => {
    generated++;
    frontier.push({ p, f: p.steps.length - 2 + p.open.length, order: tick++ });
  };
  while (frontier.length) {
    let idx = 0;
    for (let i = 1; i < frontier.length; i++) {
      const a = frontier[i],
        b = frontier[idx];
      if (a.f < b.f || (a.f === b.f && a.order < b.order)) idx = i;
    }
    const { p } = frontier.splice(idx, 1)[0];
    if (explored >= maxExplored) return { plan: null, explored, generated, truncated: true, linearization: null, linearizations: 0 };
    explored++;
    const threats = findThreats(p);
    if (threats.length) {
      const { threat, link } = threats[0];
      const dem = order(p, threat, link.from);
      if (dem) push({ ...p, orderings: dem, history: [...p.history, { kind: "demote", threat, link }] });
      const pro = order(p, link.to, threat);
      if (pro) push({ ...p, orderings: pro, history: [...p.history, { kind: "promote", threat, link }] });
      continue;
    }
    if (!p.open.length) {
      const lin = linearize(p);
      return { plan: p, explored, generated, truncated: false, linearization: lin.first ? lin.first.map((s) => p.steps[s]) : [], linearizations: lin.count };
    }
    // most-constrained open condition first
    let best: PartialPlan[] | null = null;
    for (const oc of p.open) {
      const rs = resolvers(p, oc, problem.actions, maxSteps);
      if (!best || rs.length < best.length) best = rs;
      if (rs.length === 0) break;
    }
    for (const r of best!) push(r);
  }
  return { plan: null, explored, generated, truncated: false, linearization: null, linearizations: 0 };
}

/** Check that a totally ordered step sequence achieves the goal from the initial state. */
export function validLinearization(problem: PlanningProblem, actions: StripsAction[]): boolean {
  let state = new Set(problem.init);
  for (const a of actions) {
    if (!applicable(state, a)) return false;
    state = apply(state, a);
  }
  return satisfiesGoal(state, problem.goal);
}

/** Every linearization of the partial plan (up to cap), as step-index sequences. */
export function allLinearizations(p: PartialPlan, cap = 200): number[][] {
  const n = p.steps.length;
  const preds: number[][] = Array.from({ length: n }, () => []);
  for (const [a, b] of p.orderings) preds[b].push(a);
  const out: number[][] = [];
  const placed = new Set<number>([START]);
  const seq: number[] = [];
  const rec = () => {
    if (out.length >= cap) return;
    if (seq.length === n - 2) {
      out.push([...seq]);
      return;
    }
    for (let s = 2; s < n; s++) {
      if (placed.has(s) || !preds[s].every((q) => placed.has(q))) continue;
      placed.add(s);
      seq.push(s);
      rec();
      seq.pop();
      placed.delete(s);
    }
  };
  rec();
  return out;
}
