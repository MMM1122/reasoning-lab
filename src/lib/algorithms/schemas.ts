import { actionCost, apply, hMax, PROGRESS_EVERY, relaxedPlanFrom, satisfiesGoal, stateKey, type AchieverRule, type SearchProgress, type PlanningProblem, type RelaxedPlan, type StripsAction } from "./planning";
import { MinHeap } from "./heap";
import { mutexLevelWith } from "./graphplan";
import { hLandmarkOCP } from "./landmarks";
import { hLmCut } from "./lmcut";

/**
 * Action schemas (operators with typed parameters) and two ways to turn them into ground STRIPS actions.
 *
 * - naive grounding: every type-correct substitution of objects for parameters;
 * - reachability grounding: only substitutions whose preconditions can all become true in the delete relaxation,
 *   computed as a fixpoint from the initial state (the same idea as the relaxed planning graph, but over schemas).
 *
 * liftedPlan searches without grounding: at every expansion it matches the schemas against the facts of the
 * current state (liftedSuccessors), and its A* heuristic runs the relaxed fixpoint over schemas (liftedHmax).
 */

export interface Param {
  /** variable name, written with a leading "?", e.g. "?b" */
  name: string;
  type: string;
}

export interface ActionSchema {
  name: string;
  params: Param[];
  /** atoms that may mention parameters, e.g. "On(?b,?x)" */
  pre: string[];
  add: string[];
  del: string[];
  /** parameters of the same type must bind different objects */
  distinct?: boolean;
  /** the action's cost: a number, or a static function of its parameters, e.g. { fn: "length", args: ["?x", "?y"] } (1 when absent) */
  cost?: number | { fn: string; args: string[] };
}

export interface Domain {
  name: string;
  /** objects of each type; a type may list objects that also appear under another type */
  objects: Record<string, string[]>;
  schemas: ActionSchema[];
  init: string[];
  goal: string[];
  /** static numeric functions that schema costs can read, e.g. functions.length["L1,L2"] = 4 (like PDDL's static numeric fluents) */
  functions?: Record<string, Record<string, number>>;
}

/** true when some schema has a cost: plans are then compared by cost, not length */
export const hasActionCosts = (domain: Domain) => domain.schemas.some((s) => s.cost !== undefined);

export interface Atom {
  pred: string;
  args: string[];
}

export function parseAtom(s: string): Atom {
  const m = /^\s*([^()\s]+)\s*(?:\((.*)\))?\s*$/.exec(s);
  if (!m) throw new Error(`Malformed atom: ${s}`);
  const args = m[2] === undefined || m[2].trim() === "" ? [] : m[2].split(",").map((a) => a.trim());
  return { pred: m[1], args };
}

export const formatAtom = (a: Atom) => (a.args.length ? `${a.pred}(${a.args.join(",")})` : a.pred);

const isVar = (s: string) => s.startsWith("?");

export function substitute(atom: string, theta: Record<string, string>): string {
  const a = parseAtom(atom);
  return formatAtom({ pred: a.pred, args: a.args.map((x) => (isVar(x) ? (theta[x] ?? x) : x)) });
}

export function groundName(schema: ActionSchema, theta: Record<string, string>): string {
  return `${schema.name}(${schema.params.map((p) => theta[p.name]).join(", ")})`;
}

export function instantiate(schema: ActionSchema, theta: Record<string, string>, functions?: Domain["functions"]): StripsAction {
  const a: StripsAction = {
    name: groundName(schema, theta),
    pre: schema.pre.map((p) => substitute(p, theta)),
    add: schema.add.map((p) => substitute(p, theta)),
    del: schema.del.map((p) => substitute(p, theta)),
  };
  if (schema.cost === undefined) return a;
  if (typeof schema.cost === "number") return { ...a, cost: schema.cost };
  const key = schema.cost.args.map((x) => (isVar(x) ? theta[x] : x)).join(",");
  const v = functions?.[schema.cost.fn]?.[key];
  if (v === undefined) throw new Error(`No value for ${schema.cost.fn}(${key}), the cost of ${a.name}`);
  return { ...a, cost: v };
}

function distinctOk(schema: ActionSchema, theta: Record<string, string>): boolean {
  if (!schema.distinct) return true;
  const ps = schema.params;
  for (let i = 0; i < ps.length; i++)
    for (let j = i + 1; j < ps.length; j++)
      if (ps[i].type === ps[j].type && theta[ps[i].name] !== undefined && theta[ps[i].name] === theta[ps[j].name]) return false;
  return true;
}

/** Predicates that no schema adds or deletes: their truth is fixed by the initial state. */
export function staticPredicates(domain: Domain): string[] {
  const changed = new Set<string>();
  for (const s of domain.schemas) for (const a of [...s.add, ...s.del]) changed.add(parseAtom(a).pred);
  const all = new Set<string>();
  for (const s of domain.schemas) for (const a of s.pre) all.add(parseAtom(a).pred);
  for (const a of domain.init) all.add(parseAtom(a).pred);
  return [...all].filter((p) => !changed.has(p)).sort();
}

/** Number of type-correct substitutions of one schema (what naive grounding produces). */
export function naiveCount(domain: Domain, schema: ActionSchema): number {
  let count = 0;
  const theta: Record<string, string> = {};
  const rec = (i: number) => {
    if (i === schema.params.length) {
      count++;
      return;
    }
    const p = schema.params[i];
    for (const o of domain.objects[p.type] ?? []) {
      theta[p.name] = o;
      if (distinctOk(schema, theta)) rec(i + 1);
      delete theta[p.name];
    }
  };
  rec(0);
  return count;
}

/** Substitutions if parameter types were ignored: every object for every parameter (distinctness still applied). */
export function untypedCount(domain: Domain, schema: ActionSchema): number {
  const all = [...new Set(Object.values(domain.objects).flat())];
  return naiveCount({ ...domain, objects: { __all: all } }, { ...schema, params: schema.params.map((p) => ({ ...p, type: "__all" })) });
}

/** Naive grounding: every type-correct substitution, applicable in some state or not. */
export function groundNaive(domain: Domain): StripsAction[] {
  const out: StripsAction[] = [];
  for (const schema of domain.schemas) {
    const theta: Record<string, string> = {};
    const rec = (i: number) => {
      if (i === schema.params.length) {
        out.push(instantiate(schema, theta, domain.functions));
        return;
      }
      const p = schema.params[i];
      for (const o of domain.objects[p.type] ?? []) {
        theta[p.name] = o;
        if (distinctOk(schema, theta)) rec(i + 1);
        delete theta[p.name];
      }
    };
    rec(0);
  }
  return out;
}

export interface SchemaGroundingStats {
  schema: string;
  untyped: number;
  naive: number;
  reachable: number;
}

export interface ReachableGrounding {
  actions: StripsAction[];
  facts: string[];
  /** layer at which each ground action first becomes applicable in the delete relaxation */
  actionLayer: Record<string, number>;
  factLayer: Record<string, number>;
  layers: number;
  perSchema: SchemaGroundingStats[];
  /** how many (precondition, fact) unifications were attempted: a machine-independent measure of grounding work */
  matchAttempts: number;
  staticPredicates: string[];
}

/**
 * Reachability-based grounding. Starting from F = init, repeatedly find every substitution θ of every schema
 * such that θ(pre) ⊆ F (by matching preconditions one at a time against the facts of that predicate),
 * add θ(add) to F, and stop when no new ground action appears. Delete lists are ignored while computing F,
 * so the result over-approximates the actions applicable in really reachable states: it never drops one.
 */
export interface PreparedSchema {
  schema: ActionSchema;
  pre: Atom[];
  types: Record<string, string>;
}

export const prepare = (domain: Domain): PreparedSchema[] =>
  domain.schemas.map((s) => ({ schema: s, pre: s.pre.map(parseAtom), types: Object.fromEntries(s.params.map((p) => [p.name, p.type])) }));

export const typeSetsOf = (domain: Domain): Record<string, Set<string>> => Object.fromEntries(Object.entries(domain.objects).map(([ty, objs]) => [ty, new Set(objs)]));

/** Index facts by predicate: the rows are argument lists. */
function indexFacts(facts: Iterable<string>): Map<string, string[][]> {
  const byPred = new Map<string, string[][]>();
  for (const f of facts) {
    const a = parseAtom(f);
    if (!byPred.has(a.pred)) byPred.set(a.pred, []);
    byPred.get(a.pred)!.push(a.args);
  }
  return byPred;
}

/**
 * Find every substitution θ with θ(pre) ⊆ facts, by matching preconditions one at a time against the indexed
 * facts (a join), then binding parameters that no precondition mentions from their types.
 * `range(k, pred)` restricts precondition k to rows [lo, hi) of its predicate (null: all rows); it is used to
 * freeze a layer, and by semi-naive matching. `counter.n` counts unifications.
 */
type RowRange = ((k: number, pred: string) => [number, number]) | null;

function forEachMatch(
  domain: Domain,
  prep: PreparedSchema,
  typeSets: Record<string, Set<string>>,
  byPred: Map<string, string[][]>,
  range: RowRange,
  counter: { n: number },
  emit: (theta: Record<string, string>) => void,
) {
  const { schema, pre, types } = prep;
  const theta: Record<string, string> = {};
  const bindRest = (i: number) => {
    if (i === schema.params.length) {
      if (distinctOk(schema, theta)) emit(theta);
      return;
    }
    const p = schema.params[i];
    if (theta[p.name] !== undefined) return bindRest(i + 1);
    for (const o of domain.objects[p.type] ?? []) {
      theta[p.name] = o;
      if (distinctOk(schema, theta)) bindRest(i + 1);
      delete theta[p.name];
    }
  };
  const match = (k: number) => {
    if (k === pre.length) return bindRest(0);
    const atom = pre[k];
    const rows = byPred.get(atom.pred) ?? [];
    const [lo, hi] = range ? range(k, atom.pred) : [0, rows.length];
    for (let r = lo; r < hi; r++) {
      const row = rows[r];
      if (row.length !== atom.args.length) continue;
      counter.n++;
      const bound: string[] = [];
      let ok = true;
      for (let j = 0; j < row.length && ok; j++) {
        const x = atom.args[j];
        if (!isVar(x)) ok = x === row[j];
        else if (theta[x] !== undefined) ok = theta[x] === row[j];
        else if (!typeSets[types[x]]?.has(row[j])) ok = false;
        else {
          theta[x] = row[j];
          bound.push(x);
        }
      }
      if (ok && distinctOk(schema, theta)) match(k + 1);
      for (const x of bound) delete theta[x];
    }
  };
  match(0);
}

const frozen = (snapshot: Map<string, number>): RowRange => (_k, pred) => [0, snapshot.get(pred) ?? 0];
const sizes = (byPred: Map<string, string[][]>) => new Map([...byPred].map(([p, rows]) => [p, rows.length]));

/**
 * Semi-naive matching: only the substitutions that use at least one row added since `old`. With the rows of
 * each predicate split into old [0, old) and new [old, cur), precondition i is the first to use a new row:
 * preconditions before it match old rows only, it matches new rows only, and those after it match any row
 * up to `cur`. Each new substitution is found exactly once, and none of the old ones is found again.
 * A schema without preconditions is never new: callers emit it on their first round.
 */
function forEachNewMatch(
  domain: Domain,
  prep: PreparedSchema,
  typeSets: Record<string, Set<string>>,
  byPred: Map<string, string[][]>,
  old: Map<string, number>,
  cur: Map<string, number>,
  counter: { n: number },
  emit: (theta: Record<string, string>) => void,
) {
  for (let pivot = 0; pivot < prep.pre.length; pivot++) {
    const p = prep.pre[pivot].pred;
    if ((cur.get(p) ?? 0) <= (old.get(p) ?? 0)) continue;
    forEachMatch(domain, prep, typeSets, byPred, (k, pred) => (k < pivot ? [0, old.get(pred) ?? 0] : k === pivot ? [old.get(pred) ?? 0, cur.get(pred) ?? 0] : [0, cur.get(pred) ?? 0]), counter, emit);
  }
}

export type MatchMode = "naive" | "semi-naive";

/**
 * Reachability-based grounding. Starting from F = init, repeatedly find every substitution θ of every schema
 * such that θ(pre) ⊆ F (by matching preconditions one at a time against the facts of that predicate),
 * add θ(add) to F, and stop when no new ground action appears. Delete lists are ignored while computing F,
 * so the result over-approximates the actions applicable in really reachable states: it never drops one.
 */
export function groundReachable(domain: Domain, mode: MatchMode = "naive"): ReachableGrounding {
  const typeSets = typeSetsOf(domain);
  const facts = new Set<string>();
  const byPred = new Map<string, string[][]>();
  const factLayer: Record<string, number> = {};
  const addFact = (f: string, layer: number) => {
    if (facts.has(f)) return;
    facts.add(f);
    factLayer[f] = layer;
    const a = parseAtom(f);
    if (!byPred.has(a.pred)) byPred.set(a.pred, []);
    byPred.get(a.pred)!.push(a.args);
  };
  for (const f of domain.init) addFact(f, 0);

  const parsed = prepare(domain);
  const actions = new Map<string, StripsAction>();
  const actionLayer: Record<string, number> = {};
  const reach: Record<string, number> = Object.fromEntries(domain.schemas.map((s) => [s.name, 0]));
  const counter = { n: 0 };
  let layer = 0;
  let previous = new Map<string, number>();

  for (;;) {
    const pending: { action: StripsAction; schema: string }[] = [];
    const pendingNames = new Set<string>();
    // Snapshot sizes so that facts added in this layer are used only from the next layer on.
    const snapshot = sizes(byPred);
    for (const prep of parsed) {
      const emit = (theta: Record<string, string>) => {
        const name = groundName(prep.schema, theta);
        if (actions.has(name) || pendingNames.has(name)) return;
        pendingNames.add(name);
        pending.push({ action: instantiate(prep.schema, theta, domain.functions), schema: prep.schema.name });
      };
      if (mode === "naive" || (layer === 0 && prep.pre.length === 0)) forEachMatch(domain, prep, typeSets, byPred, frozen(snapshot), counter, emit);
      else forEachNewMatch(domain, prep, typeSets, byPred, previous, snapshot, counter, emit);
    }
    previous = snapshot;
    if (!pending.length) break;
    layer++;
    for (const { action, schema } of pending) {
      actions.set(action.name, action);
      actionLayer[action.name] = layer - 1;
      reach[schema]++;
    }
    for (const { action } of pending) for (const f of action.add) addFact(f, layer);
  }

  return {
    actions: [...actions.values()],
    facts: [...facts],
    actionLayer,
    factLayer,
    layers: layer,
    perSchema: domain.schemas.map((s) => ({ schema: s.name, untyped: untypedCount(domain, s), naive: naiveCount(domain, s), reachable: reach[s.name] })),
    matchAttempts: counter.n,
    staticPredicates: staticPredicates(domain),
  };
}

/* ---------------- Lifted forward search ---------------- */

/**
 * Lifted successor generation: match every schema against the facts of this one state. Only substitutions
 * whose preconditions hold right now are produced, so no ground action list is ever built.
 */
export function liftedSuccessors(domain: Domain, state: Iterable<string>, counter = { n: 0 }, prepared = prepare(domain), typeSets = typeSetsOf(domain)): StripsAction[] {
  const byPred = indexFacts(state);
  const out: StripsAction[] = [];
  for (const prep of prepared) forEachMatch(domain, prep, typeSets, byPred, null, counter, (theta) => out.push(instantiate(prep.schema, theta, domain.functions)));
  return out;
}

/**
 * Applicable actions of a growing fact set, computed incrementally. Each call passes the current facts (a
 * superset of the previous call's) and gets back every applicable action so far; only substitutions that
 * use a fact new since the last call are matched (semi-naive), unless mode is "naive", which re-matches all.
 * Used to build planning-graph layers, whose facts only ever grow.
 */
export function liftedLayerMatcher(domain: Domain, mode: MatchMode = "semi-naive", counter = { n: 0 }, prepared = prepare(domain), typeSets = typeSetsOf(domain)) {
  const known = new Set<string>();
  const byPred = new Map<string, string[][]>();
  const actions = new Map<string, StripsAction>();
  let previous = new Map<string, number>();
  let first = true;
  return (facts: Iterable<string>): StripsAction[] => {
    for (const f of facts) {
      if (known.has(f)) continue;
      known.add(f);
      const a = parseAtom(f);
      if (!byPred.has(a.pred)) byPred.set(a.pred, []);
      byPred.get(a.pred)!.push(a.args);
    }
    const now = sizes(byPred);
    if (mode === "naive") {
      const out: StripsAction[] = [];
      for (const prep of prepared) forEachMatch(domain, prep, typeSets, byPred, null, counter, (theta) => out.push(instantiate(prep.schema, theta, domain.functions)));
      return out;
    }
    for (const prep of prepared) {
      const emit = (theta: Record<string, string>) => {
        const name = groundName(prep.schema, theta);
        if (!actions.has(name)) actions.set(name, instantiate(prep.schema, theta, domain.functions));
      };
      if (first && prep.pre.length === 0) forEachMatch(domain, prep, typeSets, byPred, null, counter, emit);
      else forEachNewMatch(domain, prep, typeSets, byPred, previous, now, counter, emit);
    }
    previous = now;
    first = false;
    return [...actions.values()];
  };
}

/**
 * Lifted h_max: run the delete-relaxed fixpoint from this state over the schemas and return the first layer in
 * which every goal atom is present (∞ if the fixpoint closes first). Same value as h_max over the reachable
 * ground actions, computed without grounding.
 */
export function liftedHmax(domain: Domain, state: Iterable<string>, counter = { n: 0 }, prepared = prepare(domain), typeSets = typeSetsOf(domain), mode: MatchMode = "semi-naive"): number {
  const facts = new Set(state);
  const byPred = indexFacts(facts);
  const goalsIn = () => domain.goal.every((g) => facts.has(g));
  if (goalsIn()) return 0;
  let previous = new Map<string, number>();
  for (let layer = 1; ; layer++) {
    const snapshot = sizes(byPred);
    const added: string[] = [];
    for (const prep of prepared) {
      const emit = (theta: Record<string, string>) => {
        for (const a of prep.schema.add) {
          const f = substitute(a, theta);
          if (!facts.has(f)) {
            facts.add(f);
            added.push(f);
          }
        }
      };
      if (mode === "naive" || (layer === 1 && prep.pre.length === 0)) forEachMatch(domain, prep, typeSets, byPred, frozen(snapshot), counter, emit);
      else forEachNewMatch(domain, prep, typeSets, byPred, previous, snapshot, counter, emit);
    }
    previous = snapshot;
    if (!added.length) return Infinity;
    for (const f of added) {
      const a = parseAtom(f);
      if (!byPred.has(a.pred)) byPred.set(a.pred, []);
      byPred.get(a.pred)!.push(a.args);
    }
    if (goalsIn()) return layer;
  }
}

/**
 * The GraphPlan level heuristic computed without grounding: build the planning graph from `state` with
 * incremental schema matching and return the first layer where every goal is present and pairwise
 * non-mutex (∞ if it levels off first). Same value as mutexLevel over the reachable ground actions.
 */
export function liftedMutexLevel(domain: Domain, state: Iterable<string>, counter = { n: 0 }, prepared: PreparedSchema[] = prepare(domain), typeSets = typeSetsOf(domain), maxLevels = 30, mutex: { n: number } = { n: 0 }): number {
  return mutexLevelWith(state, domain.goal, liftedLayerMatcher(domain, "semi-naive", counter, prepared, typeSets), maxLevels, mutex);
}

/**
 * The FF relaxed plan computed without grounding: the semi-naive relaxed fixpoint over schemas, recording for
 * each new fact the substitution that first added it (only those few ground actions are ever built), then the
 * same backward extraction as the ground h_FF.
 */
export function liftedRelaxedPlan(domain: Domain, state: Iterable<string>, counter = { n: 0 }, prepared = prepare(domain), typeSets = typeSetsOf(domain), rule: AchieverRule = "first"): RelaxedPlan {
  const start = [...state];
  const facts = new Set(start);
  const byPred = indexFacts(facts);
  const factLevel: Record<string, number> = {};
  for (const f of facts) factLevel[f] = 0;
  const achievers = new Map<string, StripsAction[]>();
  const goalsIn = () => domain.goal.every((g) => facts.has(g));
  let previous = new Map<string, number>();
  for (let layer = 1; !goalsIn(); layer++) {
    const snapshot = sizes(byPred);
    const added: string[] = [];
    for (const prep of prepared) {
      const emit = (theta: Record<string, string>) => {
        let action: StripsAction | null = null;
        for (const a of prep.schema.add) {
          const f = substitute(a, theta);
          if (facts.has(f)) {
            // another achiever of a fact first added in this same layer: only the "ff" rule needs it
            if (rule === "ff" && factLevel[f] === layer) achievers.get(f)!.push((action ??= instantiate(prep.schema, theta, domain.functions)));
            continue;
          }
          action ??= instantiate(prep.schema, theta, domain.functions);
          facts.add(f);
          factLevel[f] = layer;
          achievers.set(f, [action]);
          added.push(f);
        }
      };
      if (layer === 1 && prep.pre.length === 0) forEachMatch(domain, prep, typeSets, byPred, frozen(snapshot), counter, emit);
      else forEachNewMatch(domain, prep, typeSets, byPred, previous, snapshot, counter, emit);
    }
    previous = snapshot;
    if (!added.length) break;
    for (const f of added) {
      const a = parseAtom(f);
      if (!byPred.has(a.pred)) byPred.set(a.pred, []);
      byPred.get(a.pred)!.push(a.args);
    }
  }
  return relaxedPlanFrom(domain.goal, start, factLevel, achievers, rule);
}

export const liftedHff = (domain: Domain, state: Iterable<string>, counter = { n: 0 }, prepared = prepare(domain), typeSets = typeSetsOf(domain), rule: AchieverRule = "first") =>
  liftedRelaxedPlan(domain, state, counter, prepared, typeSets, rule).h;

export type LiftedStrategy = "bfs" | "greedy" | "astar-hmax" | "astar-hlevel" | "greedy-hff" | "astar-hff" | "astar-hlm" | "astar-lmcut";

/**
 * The actions the delete relaxation can reach from `state`, instantiated by lifted (semi-naive) matching from that
 * state: the local problem the landmark heuristics need. No grounding pass over the whole domain is made, but each
 * state instantiates its own relaxed-reachable actions, so this pays only when most ground actions are irrelevant.
 */
export function localRelaxedProblem(domain: Domain, state: Iterable<string>, counter = { n: 0 }): PlanningProblem {
  const init = [...state];
  const g = groundReachable({ ...domain, init }, "semi-naive");
  counter.n += g.matchAttempts;
  return { name: domain.name, init, goal: domain.goal, actions: g.actions };
}

export interface LiftedResult {
  plan: StripsAction[] | null;
  expanded: number;
  generated: number;
  maxFrontier: number;
  truncated: boolean;
  /** unifications of a precondition with a fact, during successor generation */
  successorMatches: number;
  /** unifications spent computing the heuristic */
  heuristicMatches: number;
  /** mutex tests spent computing the heuristic (GraphPlan level only; the other heuristics make none) */
  heuristicMutexChecks: number;
  /** distinct ground actions the search actually instantiated */
  instantiated: number;
}

/**
 * Forward search that never grounds the domain: successors come from liftedSuccessors, the heuristic (for A*)
 * from liftedHmax. Same strategies and tie-breaking as the ground planners: BFS pops in insertion order,
 * greedy by unsatisfied goals, A* by f = g + h then h then insertion order, re-queuing a state on a cheaper path.
 */
export function liftedPlan(domain: Domain, strategy: LiftedStrategy = "bfs", maxExpanded = 20000, ffRule: AchieverRule = "first", weight = 1, onProgress?: SearchProgress): LiftedResult {
  const prepared = prepare(domain);
  const typeSets = typeSetsOf(domain);
  const succ = { n: 0 };
  const heur = { n: 0 };
  const seenActions = new Set<string>();
  const unsatisfied = (s: Set<string>) => domain.goal.filter((g) => !s.has(g)).length;
  const mutex = { n: 0 };
  // With action costs, lifted h_max is computed from costs over the actions instantiated for this state
  // (the layer count would still be admissible, since every action costs at least 1, but weaker).
  const costs = hasActionCosts(domain);
  const h = (s: Set<string>) =>
    strategy === "greedy"
      ? unsatisfied(s)
      : strategy === "astar-hmax"
        ? costs
          ? hMax(localRelaxedProblem(domain, s, heur), s)
          : liftedHmax(domain, s, heur, prepared, typeSets)
        : strategy === "astar-hlevel"
          ? liftedMutexLevel(domain, s, heur, prepared, typeSets, 30, mutex)
          : strategy === "astar-hff" || strategy === "greedy-hff"
            ? liftedHff(domain, s, heur, prepared, typeSets, ffRule)
            : strategy === "astar-hlm"
              ? hLandmarkOCP(localRelaxedProblem(domain, s, heur), s)
              : strategy === "astar-lmcut"
                ? hLmCut(localRelaxedProblem(domain, s, heur), s)
                : 0;
  const astar = strategy === "astar-hmax" || strategy === "astar-hlevel" || strategy === "astar-hff" || strategy === "astar-hlm" || strategy === "astar-lmcut";
  type Node = { s: Set<string>; path: StripsAction[]; g: number; h: number; order: number };
  const cmp =
    strategy === "bfs"
      ? (a: Node, b: Node) => a.order - b.order
      : strategy === "greedy" || strategy === "greedy-hff"
        ? (a: Node, b: Node) => a.h - b.h || a.order - b.order
        : (a: Node, b: Node) => a.g + weight * a.h - (b.g + weight * b.h) || a.h - b.h || a.order - b.order;
  const frontier = new MinHeap<Node>(cmp);
  const start = new Set(domain.init);
  let order = 0;
  const h0 = h(start);
  if (Number.isFinite(h0)) frontier.push({ s: start, path: [], g: 0, h: h0, order: order++ });
  const best = new Map<string, number>([[stateKey(start), 0]]);
  let expanded = 0,
    generated = 1,
    maxFrontier = frontier.size;
  const result = (plan: StripsAction[] | null, truncated: boolean): LiftedResult => ({ plan, expanded, generated, maxFrontier, truncated, successorMatches: succ.n, heuristicMatches: heur.n, heuristicMutexChecks: mutex.n, instantiated: seenActions.size });
  while (frontier.size) {
    const node = frontier.pop()!;
    if (astar && node.g > (best.get(stateKey(node.s)) ?? Infinity)) continue;
    if (satisfiesGoal(node.s, domain.goal)) return result(node.path, false);
    if (expanded >= maxExpanded) return result(null, true);
    expanded++;
    if (onProgress && expanded % PROGRESS_EVERY === 0) onProgress(expanded, frontier.size, strategy === "bfs" ? node.path.length : astar ? node.g + weight * node.h : node.h);
    for (const a of liftedSuccessors(domain, node.s, succ, prepared, typeSets)) {
      seenActions.add(a.name);
      const n = apply(node.s, a);
      const k = stateKey(n);
      const g = node.g + actionCost(a);
      if (astar ? g >= (best.get(k) ?? Infinity) : best.has(k)) continue;
      best.set(k, g);
      const hn = h(n);
      if (!Number.isFinite(hn)) continue;
      generated++;
      frontier.push({ s: n, path: [...node.path, a], g, h: hn, order: order++ });
    }
    maxFrontier = Math.max(maxFrontier, frontier.size);
  }
  return result(null, false);
}

/** A ground planning problem whose actions come from reachability grounding. */
export function toProblem(domain: Domain, grounding: ReachableGrounding = groundReachable(domain)): PlanningProblem {
  return { name: domain.name, init: domain.init, goal: domain.goal, actions: grounding.actions };
}

export const formatSchemaHead = (s: ActionSchema) => `${s.name}(${s.params.map((p) => `${p.name}: ${p.type}`).join(", ")})`;

/* ---------------- Scalable domains ---------------- */

const letters = (n: number) => Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));

/** Blocks World with three schemas. Initial state: one tower A on B on … ; goal: the reversed tower. */
export function blocksDomain(n: number): Domain {
  const blocks = letters(n);
  const init = [`OnTable(${blocks[n - 1]})`, `Clear(${blocks[0]})`];
  for (let i = 0; i < n - 1; i++) init.push(`On(${blocks[i]},${blocks[i + 1]})`);
  const goal: string[] = [];
  for (let i = 1; i < n; i++) goal.push(`On(${blocks[i]},${blocks[i - 1]})`);
  return {
    name: `Blocks World · reverse a tower of ${n}`,
    objects: { block: blocks },
    init,
    goal,
    schemas: [
      { name: "Move", params: [{ name: "?b", type: "block" }, { name: "?x", type: "block" }, { name: "?y", type: "block" }], pre: ["On(?b,?x)", "Clear(?b)", "Clear(?y)"], add: ["On(?b,?y)", "Clear(?x)"], del: ["On(?b,?x)", "Clear(?y)"], distinct: true },
      { name: "ToTable", params: [{ name: "?b", type: "block" }, { name: "?x", type: "block" }], pre: ["On(?b,?x)", "Clear(?b)"], add: ["OnTable(?b)", "Clear(?x)"], del: ["On(?b,?x)"], distinct: true },
      { name: "FromTable", params: [{ name: "?b", type: "block" }, { name: "?y", type: "block" }], pre: ["OnTable(?b)", "Clear(?b)", "Clear(?y)"], add: ["On(?b,?y)"], del: ["OnTable(?b)", "Clear(?y)"], distinct: true },
    ],
  };
}

/** A robot with two hands carries n balls from room A to room B. */
export function gripperDomain(n: number): Domain {
  const balls = Array.from({ length: n }, (_, i) => `b${i + 1}`);
  return {
    name: `Two-handed robot · ${n} balls`,
    objects: { room: ["RoomA", "RoomB"], ball: balls, hand: ["Left", "Right"] },
    init: ["Robot(RoomA)", "Free(Left)", "Free(Right)", ...balls.map((b) => `Ball(${b},RoomA)`)],
    goal: balls.map((b) => `Ball(${b},RoomB)`),
    schemas: [
      { name: "Move", params: [{ name: "?from", type: "room" }, { name: "?to", type: "room" }], pre: ["Robot(?from)"], add: ["Robot(?to)"], del: ["Robot(?from)"], distinct: true },
      { name: "Pick", params: [{ name: "?b", type: "ball" }, { name: "?r", type: "room" }, { name: "?h", type: "hand" }], pre: ["Ball(?b,?r)", "Robot(?r)", "Free(?h)"], add: ["Carry(?b,?h)"], del: ["Ball(?b,?r)", "Free(?h)"] },
      { name: "Drop", params: [{ name: "?b", type: "ball" }, { name: "?r", type: "room" }, { name: "?h", type: "hand" }], pre: ["Carry(?b,?h)", "Robot(?r)"], add: ["Ball(?b,?r)", "Free(?h)"], del: ["Carry(?b,?h)"] },
    ],
  };
}

/**
 * Trucks on a road network. Locations L1…Ln lie on a ring with no other roads, so Drive(t, x, y) is only
 * reachable for adjacent x, y: the static Road facts prune most of the naive substitutions.
 */
/** A road's length, 1 to 5, the same both ways: a fixed pattern around the ring so the costs are reproducible. */
export const ringRoadLength = (i: number) => 1 + ((i * 7 + 3) % 5);

/** Road delivery with road lengths: Drive costs length(?x, ?y); Load and Unload cost 1. */
export function withRoadLengths(domain: Domain, lengths: Record<string, number>): Domain {
  return { ...domain, functions: { ...domain.functions, length: lengths }, schemas: domain.schemas.map((s) => (s.name === "Drive" ? { ...s, cost: { fn: "length", args: ["?x", "?y"] } } : s)) };
}

export function roadDeliveryDomain(locations: number, trucks: number, packages: number, withCosts = false): Domain {
  const locs = Array.from({ length: locations }, (_, i) => `L${i + 1}`);
  const ts = Array.from({ length: trucks }, (_, i) => `T${i + 1}`);
  const ps = Array.from({ length: packages }, (_, i) => `P${i + 1}`);
  const roads: string[] = [];
  const lengths: Record<string, number> = {};
  for (let i = 0; i < locations; i++) {
    const a = locs[i];
    const b = locs[(i + 1) % locations];
    if (a !== b) roads.push(`Road(${a},${b})`, `Road(${b},${a})`);
    if (a !== b && lengths[`${a},${b}`] === undefined) lengths[`${a},${b}`] = lengths[`${b},${a}`] = ringRoadLength(i);
  }
  const init = [...new Set(roads)];
  // Trucks start spread around the ring; package i starts at L(i+1) and must go to the opposite side.
  ts.forEach((t, i) => init.push(`TruckAt(${t},${locs[(i * Math.max(1, Math.floor(locations / trucks))) % locations]})`));
  const goal: string[] = [];
  ps.forEach((p, i) => {
    init.push(`PkgAt(${p},${locs[i % locations]})`);
    goal.push(`PkgAt(${p},${locs[(i + Math.floor(locations / 2)) % locations]})`);
  });
  const d: Domain = {
    name: `Road delivery · ${locations} locations, ${trucks} trucks, ${packages} packages${withCosts ? " · road lengths" : ""}`,
    objects: { truck: ts, loc: locs, pkg: ps },
    init,
    goal,
    schemas: [
      { name: "Drive", params: [{ name: "?t", type: "truck" }, { name: "?x", type: "loc" }, { name: "?y", type: "loc" }], pre: ["TruckAt(?t,?x)", "Road(?x,?y)"], add: ["TruckAt(?t,?y)"], del: ["TruckAt(?t,?x)"], distinct: true },
      { name: "Load", params: [{ name: "?p", type: "pkg" }, { name: "?t", type: "truck" }, { name: "?l", type: "loc" }], pre: ["TruckAt(?t,?l)", "PkgAt(?p,?l)"], add: ["In(?p,?t)"], del: ["PkgAt(?p,?l)"] },
      { name: "Unload", params: [{ name: "?p", type: "pkg" }, { name: "?t", type: "truck" }, { name: "?l", type: "loc" }], pre: ["TruckAt(?t,?l)", "In(?p,?t)"], add: ["PkgAt(?p,?l)"], del: ["In(?p,?t)"] },
    ],
  };
  return withCosts ? withRoadLengths(d, lengths) : d;
}

/** The hand-written Package Delivery preset, written as schemas (used to check that grounding reproduces it). */
export function packageDeliverySchemas(): Domain {
  return {
    name: "Package Delivery (schemas)",
    objects: { loc: ["Depot", "A", "B"], pkg: ["P1", "P2"] },
    init: ["Truck(Depot)", "Pkg(P1,Depot)", "Pkg(P2,A)"],
    goal: ["Pkg(P1,B)", "Pkg(P2,B)"],
    schemas: [
      { name: "Drive", params: [{ name: "?x", type: "loc" }, { name: "?y", type: "loc" }], pre: ["Truck(?x)"], add: ["Truck(?y)"], del: ["Truck(?x)"], distinct: true },
      { name: "Load", params: [{ name: "?p", type: "pkg" }, { name: "?l", type: "loc" }], pre: ["Truck(?l)", "Pkg(?p,?l)"], add: ["InTruck(?p)"], del: ["Pkg(?p,?l)"] },
      { name: "Unload", params: [{ name: "?p", type: "pkg" }, { name: "?l", type: "loc" }], pre: ["Truck(?l)", "InTruck(?p)"], add: ["Pkg(?p,?l)"], del: ["InTruck(?p)"] },
    ],
  };
}
