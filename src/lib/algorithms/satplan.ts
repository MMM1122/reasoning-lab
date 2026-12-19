import { applicable, apply, satisfiesGoal, type PlanningProblem, type StripsAction } from "./planning";
import { cdcl, dpll, satisfies, type CdclOptions, type Clause } from "./sat";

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
  /** a readable name for a variable: Fact@t or Action@t */
  describe: (v: number) => string;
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
  const describe = (v: number) => {
    const i = v - 1;
    if (i < (horizon + 1) * F) return `${facts[i % F]}@${Math.floor(i / F)}`;
    const j = i - (horizon + 1) * F;
    return `${problem.actions[j % A].name}@${Math.floor(j / A)}`;
  };
  return { horizon, vars, clauses, factVar, actionVar, describe, counts };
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
  /** CDCL only: clauses learned, and backjumps that skipped at least one level */
  learned?: number;
  longJumps?: number;
  /** CDCL only: restarts */
  restarts?: number;
  /** literals read: propagation plus the rest (DPLL: choosing and model tests; CDCL: conflict analysis) */
  reads: number;
  /** CDCL only: variables compared while choosing decisions (scans, or heap comparisons) */
  choiceSteps?: number;
  ms: number;
}

/** which variables of the encoding phase saving applies to: all, the fact variables f@t, or the action variables a@t */
export type PhaseScope = "all" | "facts" | "actions";
export const PHASE_SCOPES: PhaseScope[] = ["all", "facts", "actions"];
/** the mask for a scope: index v is true when phase saving applies to variable v */
export function phaseMask(enc: SatEncoding, scope: PhaseScope): boolean[] {
  const firstAction = enc.actionVar(0, 0);
  return Array.from({ length: enc.vars + 1 }, (_, v) => v > 0 && (scope === "all" || (scope === "facts" ? v < firstAction : v >= firstAction)));
}

export type SatSolver = "dpll" | "cdcl" | "cdcl-watched";
export const SAT_SOLVERS: SatSolver[] = ["dpll", "cdcl", "cdcl-watched"];

/** A learned clause in words: the clause l1 ∨ … ∨ lk says that ¬l1, …, ¬lk cannot all hold together. */
export interface LearnedExample {
  horizon: number;
  /** the conditions the clause rules out together, as Fact@t / Action@t (¬ for "false") */
  forbidden: string[];
}

export interface SatPlanResult {
  attempts: HorizonAttempt[];
  /** the actions of each parallel step, in action order (any order within a step is valid) */
  steps: StripsAction[][] | null;
  /** the steps run one after another */
  plan: StripsAction[] | null;
  valid: boolean;
  counts: SatEncoding["counts"] | null;
  solver: SatSolver;
  /** CDCL: a few learned clauses from the unsatisfiable horizon with the most conflicts */
  learnedExamples: LearnedExample[];
  /** literals read over all horizons tried */
  reads: number;
  /** CDCL: variables compared while choosing, over all horizons tried */
  choiceSteps: number;
}

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** Try horizons 0, 1, 2, … up to maxHorizon; decode the first model into parallel steps and check the plan. */
export function satPlan(problem: PlanningProblem, maxHorizon = 12, maxDecisions = 200000, onProgress?: (done: number, total: number) => void, solver: SatSolver = "dpll", opts: { maxReads?: number; cdcl?: Pick<CdclOptions, "heap" | "phaseSaving" | "restarts" | "phaseSkipLearned" | "rephase" | "rephaseEvery" | "walkFlips" | "walkSeed" | "restartReuse" | "phaseRecent" | "decay" | "decayProbe" | "decayRace" | "restartUnit" | "restartGeometric" | "restartGlucose" | "restartWindow">; phaseScope?: PhaseScope } = {}): SatPlanResult {
  const attempts: HorizonAttempt[] = [];
  const budget = opts.maxReads ?? Infinity;
  let used = 0;
  let choice = 0;
  let learnedExamples: LearnedExample[] = [];
  let hardest = -1;
  for (let T = 0; T <= maxHorizon; T++) {
    const t0 = now();
    const enc = encode(problem, T);
    const left = budget - used;
    const rc = solver !== "dpll" ? cdcl(enc.vars, enc.clauses, { maxConflicts: maxDecisions, keepLearned: 200, watched: solver === "cdcl-watched", maxReads: left, ...opts.cdcl, ...(opts.phaseScope && opts.phaseScope !== "all" ? { phaseMask: phaseMask(enc, opts.phaseScope) } : {}) }) : null;
    const r = rc ?? dpll(enc.vars, enc.clauses, { maxDecisions, maxReads: left });
    used += r.reads + r.otherReads;
    const attempt: HorizonAttempt = { horizon: T, vars: enc.vars, clauses: enc.clauses.length, sat: r.sat, capped: r.capped, decisions: r.decisions, propagations: r.propagations, conflicts: r.conflicts, reads: r.reads + r.otherReads, ms: now() - t0 };
    if (rc) {
      attempt.learned = rc.learnedCount;
      attempt.longJumps = rc.longJumps;
      attempt.restarts = rc.restarts;
      attempt.choiceSteps = rc.choiceSteps;
      choice += rc.choiceSteps;
      if (!rc.sat && rc.conflicts > hardest && rc.learned.length) {
        hardest = rc.conflicts;
        // the shortest learned clauses read best
        learnedExamples = [...rc.learned]
          .sort((a, b) => a.length - b.length)
          .slice(0, 5)
          .map((c) => ({ horizon: T, forbidden: c.map((l) => (l > 0 ? `¬${enc.describe(l)}` : enc.describe(-l))) }));
      }
    }
    attempts.push(attempt);
    onProgress?.(T + 1, maxHorizon + 1);
    if (r.capped) return { attempts, steps: null, plan: null, valid: false, counts: enc.counts, solver, learnedExamples, reads: used, choiceSteps: choice };
    if (!r.sat) continue;
    if (!satisfies(r.model!, enc.clauses)) throw new Error(`${solver.toUpperCase()} returned a non-model`);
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
    return { attempts, steps, plan, valid: valid && satisfiesGoal(s, problem.goal), counts: enc.counts, solver, learnedExamples, reads: used, choiceSteps: choice };
  }
  return { attempts, steps: null, plan: null, valid: false, counts: null, solver, learnedExamples, reads: used, choiceSteps: choice };
}
