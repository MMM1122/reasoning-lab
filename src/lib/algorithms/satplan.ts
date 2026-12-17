import { applicable, apply, satisfiesGoal, type PlanningProblem, type StripsAction } from "./planning";
import { dpll, satisfies, type Clause } from "./sat";

/**
 * Planning as satisfiability (in the style of SATPLAN): "is there a plan of at most T parallel steps?" becomes a
 * propositional formula whose models are exactly such plans; the horizon grows until a model exists.
 *
 * Variables: f@t for each fact and t = 0..T, a@t for each action and t = 0..T−1. Clauses:
 *   initial state   f@0 for f in the initial state, ¬f@0 for every other fact;
 *   goal            g@T;
 *   preconditions   a@t → p@t;
 *   effects         a@t → f@t+1 (add), a@t → ¬f@t+1 (delete, unless the action also adds f);
 *   frame axioms    (¬f@t ∧ f@t+1) → ∨ {a@t : a adds f}, (f@t ∧ ¬f@t+1) → ∨ {a@t : a deletes f}:
 *                   nothing changes unless an action changes it;
 *   interference    ¬a@t ∨ ¬b@t when a deletes a precondition or an add effect of b (or the reverse), so the
 *                   actions of one step can run in any order: a step is a set of independent actions.
 */

export interface SatEncoding {
  horizon: number;
  vars: number;
  clauses: Clause[];
  /** variable of fact f at time t, of action a at step t */
  factVar: (f: string, t: number) => number;
  actionVar: (a: number, t: number) => number;
  counts: { init: number; goal: number; pre: number; effects: number; frame: number; exclusion: number };
}

export function encode(problem: PlanningProblem, horizon: number): SatEncoding {
  const factSet = new Set<string>([...problem.init, ...problem.goal]);
  for (const a of problem.actions) for (const f of [...a.pre, ...a.add, ...a.del]) factSet.add(f);
  const facts = [...factSet].sort();
  const fIndex = new Map(facts.map((f, i) => [f, i]));
  const F = facts.length;
  const A = problem.actions.length;
  const factVar = (f: string, t: number) => 1 + t * F + fIndex.get(f)!;
  const actionVar = (a: number, t: number) => 1 + (horizon + 1) * F + t * A + a;
  const vars = (horizon + 1) * F + horizon * A;
  const clauses: Clause[] = [];
  const counts = { init: 0, goal: 0, pre: 0, effects: 0, frame: 0, exclusion: 0 };
  const push = (k: keyof typeof counts, c: Clause) => {
    clauses.push(c);
    counts[k]++;
  };
  const init = new Set(problem.init);
  for (const f of facts) push("init", [init.has(f) ? factVar(f, 0) : -factVar(f, 0)]);
  for (const g of problem.goal) push("goal", [factVar(g, horizon)]);
  const adders = new Map<string, number[]>();
  const deleters = new Map<string, number[]>();
  problem.actions.forEach((a, i) => {
    for (const f of a.add) (adders.get(f) ?? adders.set(f, []).get(f)!).push(i);
    for (const f of a.del) if (!a.add.includes(f)) (deleters.get(f) ?? deleters.set(f, []).get(f)!).push(i);
  });
  // pairs of interfering actions, computed once
  const interferes = (a: StripsAction, b: StripsAction) => a.del.some((f) => !a.add.includes(f) && (b.pre.includes(f) || b.add.includes(f)));
  const mutex: [number, number][] = [];
  for (let i = 0; i < A; i++)
    for (let j = i + 1; j < A; j++) if (interferes(problem.actions[i], problem.actions[j]) || interferes(problem.actions[j], problem.actions[i])) mutex.push([i, j]);
  for (let t = 0; t < horizon; t++) {
    problem.actions.forEach((a, i) => {
      const av = actionVar(i, t);
      for (const p of a.pre) push("pre", [-av, factVar(p, t)]);
      for (const f of a.add) push("effects", [-av, factVar(f, t + 1)]);
      for (const f of a.del) if (!a.add.includes(f)) push("effects", [-av, -factVar(f, t + 1)]);
    });
    for (const f of facts) {
      push("frame", [factVar(f, t), -factVar(f, t + 1), ...(adders.get(f) ?? []).map((i) => actionVar(i, t))]);
      push("frame", [-factVar(f, t), factVar(f, t + 1), ...(deleters.get(f) ?? []).map((i) => actionVar(i, t))]);
    }
    for (const [i, j] of mutex) push("exclusion", [-actionVar(i, t), -actionVar(j, t)]);
  }
  return { horizon, vars, clauses, factVar, actionVar, counts };
}

export interface HorizonAttempt {
  horizon: number;
  vars: number;
  clauses: number;
  sat: boolean;
  capped: boolean;
  decisions: number;
  propagations: number;
  conflicts: number;
  ms: number;
}

export interface SatPlanResult {
  attempts: HorizonAttempt[];
  /** the actions of each parallel step, in action order (any order within a step is valid) */
  steps: StripsAction[][] | null;
  /** the steps run one after another */
  plan: StripsAction[] | null;
  valid: boolean;
  counts: SatEncoding["counts"] | null;
}

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** Try horizons 0, 1, 2, … up to maxHorizon; decode the first model into parallel steps and check the plan. */
export function satPlan(problem: PlanningProblem, maxHorizon = 12, maxDecisions = 200000, onProgress?: (done: number, total: number) => void): SatPlanResult {
  const attempts: HorizonAttempt[] = [];
  for (let T = 0; T <= maxHorizon; T++) {
    const t0 = now();
    const enc = encode(problem, T);
    const r = dpll(enc.vars, enc.clauses, { maxDecisions });
    attempts.push({ horizon: T, vars: enc.vars, clauses: enc.clauses.length, sat: r.sat, capped: r.capped, decisions: r.decisions, propagations: r.propagations, conflicts: r.conflicts, ms: now() - t0 });
    onProgress?.(T + 1, maxHorizon + 1);
    if (r.capped) return { attempts, steps: null, plan: null, valid: false, counts: enc.counts };
    if (!r.sat) continue;
    if (!satisfies(r.model!, enc.clauses)) throw new Error("DPLL returned a non-model");
    const steps: StripsAction[][] = [];
    for (let t = 0; t < T; t++) steps.push(problem.actions.filter((_, i) => r.model![enc.actionVar(i, t)]));
    const plan = steps.flat();
    let s = new Set(problem.init);
    let valid = true;
    for (const a of plan) {
      if (!applicable(s, a)) {
        valid = false;
        break;
      }
      s = apply(s, a);
    }
    return { attempts, steps, plan, valid: valid && satisfiesGoal(s, problem.goal), counts: enc.counts };
  }
  return { attempts, steps: null, plan: null, valid: false, counts: null };
}
