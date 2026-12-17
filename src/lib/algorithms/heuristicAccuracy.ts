import { apply, hAdd, hMax, plan as groundPlan, planCost, relaxedPlan, simulatePlan, stateKey, type AchieverRule, type PlanningProblem, type StripsAction } from "./planning";
import { hPlus } from "./relaxedHeuristics";
import { hLmCut } from "./lmcut";
import { hPDB, hPDBGrown } from "./pdb";
import { minHittingSet, optimalCostPartition, relaxedLandmarks, uniformCostPartition } from "./landmarks";
import { hasActionCosts, liftedHmax, liftedHff, liftedMutexLevel, liftedPlan, liftedSuccessors, prepare, toProblem, typeSetsOf, type Domain, type PreparedSchema } from "./schemas";
import { mulberry32 } from "@/lib/random/rng";

/**
 * How good is each relaxation heuristic, measured against the true remaining cost h*?
 *
 * Along an optimal plan: every suffix of an optimal plan is itself optimal from the state it starts in
 * (otherwise the whole plan could be shortened), so with unit action costs h*(s_i) = plan length − i.
 * On sampled states: random walks from the initial state (seeded), each state solved optimally by A* with h_max.
 */
export type HeuristicKey = "hmax" | "hlevel" | "hlmucp" | "hlmocp" | "hlmhs" | "hlmcut" | "hpdb" | "hpdbg" | "hplus" | "hlm" | "hadd" | "hffFirst" | "hffFF";

export const HEURISTIC_KEYS: HeuristicKey[] = ["hmax", "hlevel", "hlmucp", "hlmocp", "hlmhs", "hlmcut", "hpdb", "hpdbg", "hplus", "hlm", "hadd", "hffFirst", "hffFF"];

/** The heuristics that never overestimate (h_max ≤ GraphPlan level ≤ h*; landmark uniform ≤ optimal partitioning ≤ hitting set ≤ h⁺ ≤ h*). */
export const ADMISSIBLE: ReadonlySet<HeuristicKey> = new Set(["hmax", "hlevel", "hlmucp", "hlmocp", "hlmhs", "hlmcut", "hpdb", "hpdbg", "hplus"]);

export type HeuristicValues = Record<HeuristicKey, number | null>;

export interface AccuracyRow extends HeuristicValues {
  step: number;
  /** the action taken from this state ("" for the goal state); for sampled states, the walk that reached it */
  action: string;
  /** h*(s): actions still needed */
  remaining: number;
  /** the state itself (sorted facts), so one row can be explained later */
  state: string[];
  hmax: number;
  hadd: number;
  hffFirst: number;
  hffFF: number;
  /** null when the GraphPlan level was not computed (switched off) */
  hlevel: number | null;
  /** null when h⁺ was switched off or its search hit the cap */
  hplus: number | null;
  /** landmark count; null when landmarks were switched off */
  hlm: number | null;
  /** smallest hitting set of the landmarks' achiever sets; null when switched off or capped */
  hlmhs: number | null;
  /** landmark cost partitioning, uniform and optimal (LP), rounded up; null when landmarks were switched off */
  hlmucp: number | null;
  hlmocp: number | null;
  /** LM-cut; null when landmarks were switched off */
  hlmcut: number | null;
  /** pattern databases (one pattern per goal, maximum); an abstraction, not a relaxation */
  hpdb: number | null;
  /** grown pattern databases, summed over additive groups; null when switched off */
  hpdbg: number | null;
}

export interface AccuracySummary {
  key: HeuristicKey;
  /** states where the heuristic was computed */
  states: number;
  /** states where h(s) > h*(s): the heuristic was inadmissible there */
  overestimates: number;
  /** largest h(s) − h*(s) (0 when it never overestimates) */
  maxOver: number;
  /** mean |h(s) − h*(s)| over the states */
  meanAbsError: number;
  /** states where h(s) = h*(s) */
  exact: number;
}

export interface AccuracyOptions {
  withLevel?: boolean;
  withHPlus?: boolean;
  withLandmarks?: boolean;
  /** grown pattern databases (their patterns are chosen by hill climbing first, which takes a while) */
  withGrownPDB?: boolean;
  /** relaxed states the h⁺ search may expand per state before giving up */
  hPlusCap?: number;
  /** expansions allowed to the optimal A* search(es) */
  maxExpanded?: number;
}

export interface AccuracyReport {
  plan: StripsAction[] | null;
  rows: AccuracyRow[];
  summary: AccuracySummary[];
  /** unifications spent on the lifted heuristic evaluations */
  matches: number;
  /** mutex tests spent on the GraphPlan level */
  mutexChecks: number;
  /** relaxed states expanded by the h⁺ searches */
  hPlusExpanded: number;
  /** states where the h⁺ search hit its cap (their h⁺ is null) */
  hPlusCapped: number;
  truncated: boolean;
  /** action costs were on: h* is the cheapest remaining cost, and only cost-aware heuristics are measured */
  costs?: boolean;
}

export function summarize(rows: AccuracyRow[], key: HeuristicKey): AccuracySummary {
  let states = 0,
    overestimates = 0,
    maxOver = 0,
    abs = 0,
    exact = 0;
  for (const r of rows) {
    const v = r[key];
    if (v === null || !Number.isFinite(r.remaining)) continue;
    states++;
    const d = v - r.remaining;
    if (d > 0) overestimates++;
    maxOver = Math.max(maxOver, d);
    abs += Math.abs(d);
    if (d === 0) exact++;
  }
  return { key, states, overestimates, maxOver, meanAbsError: states ? abs / states : 0, exact };
}

/** Shared evaluation context: one grounding, one schema preparation, running work counters. */
class Evaluator {
  readonly prepared: PreparedSchema[];
  readonly typeSets: Record<string, Set<string>>;
  readonly problem: PlanningProblem;
  readonly counter = { n: 0 };
  readonly mutex = { n: 0 };
  hPlusExpanded = 0;
  hPlusCapped = 0;
  /** the domain has action costs: evaluate the ground, cost-aware heuristics only */
  readonly costs: boolean;
  constructor(
    readonly domain: Domain,
    readonly opts: Required<Pick<AccuracyOptions, "withLevel" | "withHPlus" | "withLandmarks" | "withGrownPDB" | "hPlusCap">>,
  ) {
    this.prepared = prepare(domain);
    this.typeSets = typeSetsOf(domain);
    this.problem = toProblem(domain);
    this.costs = hasActionCosts(domain);
  }
  keys(): HeuristicKey[] {
    // with costs: the GraphPlan level, the landmark count and the hitting set count actions, not cost
    if (this.costs) return HEURISTIC_KEYS.filter((k) => !["hlevel", "hlm", "hlmhs"].includes(k) && (k !== "hplus" || this.opts.withHPlus) && (!k.startsWith("hlm") || this.opts.withLandmarks) && (k !== "hpdbg" || this.opts.withGrownPDB));
    return HEURISTIC_KEYS.filter((k) => (k !== "hpdbg" || this.opts.withGrownPDB) && (k !== "hlevel" || this.opts.withLevel) && (k !== "hplus" || this.opts.withHPlus) && (!k.startsWith("hlm") || this.opts.withLandmarks));
  }
  evaluate(s: Set<string>): Omit<AccuracyRow, "step" | "action" | "remaining" | "state"> {
    const { domain, prepared, typeSets, counter } = this;
    if (this.costs) {
      const p = this.problem;
      const info = this.opts.withLandmarks ? relaxedLandmarks(p, s) : null;
      let hplus: number | null = null;
      if (this.opts.withHPlus) {
        const r = hPlus(p, s, this.opts.hPlusCap);
        this.hPlusExpanded += r.expanded;
        if (r.h === null) this.hPlusCapped++;
        hplus = r.h;
      }
      return {
        hmax: hMax(p, s),
        hadd: hAdd(p, s),
        hffFirst: relaxedPlan(p, s, "first").h,
        hffFF: relaxedPlan(p, s, "ff").h,
        hlevel: null,
        hplus,
        hlm: null,
        hlmhs: null,
        hlmucp: info ? uniformCostPartition(info).h : null,
        hlmocp: info ? optimalCostPartition(info).h : null,
        hlmcut: info ? hLmCut(p, s) : null,
        hpdb: hPDB(p, s),
        hpdbg: this.opts.withGrownPDB ? hPDBGrown(p, s) : null,
      };
    }
    const ff = (rule: AchieverRule) => liftedHff(domain, s, counter, prepared, typeSets, rule);
    let hplus: number | null = null;
    if (this.opts.withHPlus) {
      const r = hPlus(this.problem, s, this.opts.hPlusCap);
      this.hPlusExpanded += r.expanded;
      if (r.h === null) this.hPlusCapped++;
      hplus = r.h;
    }
    let hlm: number | null = null;
    let hlmhs: number | null = null;
    let hlmucp: number | null = null;
    let hlmocp: number | null = null;
    let hlmcut: number | null = null;
    if (this.opts.withLandmarks) {
      const info = relaxedLandmarks(this.problem, s);
      hlm = info.unreachable ? Infinity : info.landmarks.length;
      hlmhs = info.unreachable ? Infinity : minHittingSet(info.landmarks.map((l) => info.achievers[l])).size;
      hlmucp = uniformCostPartition(info).h;
      hlmocp = optimalCostPartition(info).h;
      hlmcut = hLmCut(this.problem, s);
    }
    return {
      hlm,
      hlmhs,
      hlmucp,
      hlmocp,
      hlmcut,
      hpdb: hPDB(this.problem, s),
      hpdbg: this.opts.withGrownPDB ? hPDBGrown(this.problem, s) : null,
      hmax: liftedHmax(domain, s, counter, prepared, typeSets),
      hlevel: this.opts.withLevel ? liftedMutexLevel(domain, s, counter, prepared, typeSets, 30, this.mutex) : null,
      hplus,
      hadd: hAdd(this.problem, s),
      hffFirst: ff("first"),
      hffFF: ff("ff"),
    };
  }
  report(plan: StripsAction[] | null, rows: AccuracyRow[], truncated: boolean): AccuracyReport {
    return { plan, rows, summary: this.keys().map((k) => summarize(rows, k)), matches: this.counter.n, mutexChecks: this.mutex.n, hPlusExpanded: this.hPlusExpanded, hPlusCapped: this.hPlusCapped, truncated, ...(this.costs ? { costs: true } : {}) };
  }
}

const defaults = (o: AccuracyOptions) => ({ withLevel: o.withLevel ?? true, withHPlus: o.withHPlus ?? true, withLandmarks: o.withLandmarks ?? true, withGrownPDB: o.withGrownPDB ?? false, hPlusCap: o.hPlusCap ?? 20000, maxExpanded: o.maxExpanded ?? 20000 });

/** Find an optimal plan (A* with the admissible h_max), then evaluate every heuristic at every state on it. */
export function heuristicAccuracy(domain: Domain, opts: AccuracyOptions = {}): AccuracyReport {
  const o = defaults(opts);
  const ev = new Evaluator(domain, o);
  // with costs, a cheapest plan from ground A* with the cost-aware h_max; every suffix of it is cheapest too
  const found = ev.costs ? groundPlan(ev.problem, "astar-hmax", o.maxExpanded) : liftedPlan(domain, "astar-hmax", o.maxExpanded);
  if (!found.plan) return ev.report(null, [], found.truncated);
  const plan = found.plan;
  const total = planCost(plan);
  const rows: AccuracyRow[] = simulatePlan(domain.init, plan).map((st, i) => ({
    step: i,
    action: plan[i]?.name ?? "",
    remaining: total - planCost(plan.slice(0, i)),
    state: [...st].sort(),
    ...ev.evaluate(new Set(st)),
  }));
  return ev.report(plan, rows, false);
}

export interface SampleOptions extends AccuracyOptions {
  samples?: number;
  /** each sample is the end of a random walk of 1..walkLength steps from the initial state */
  walkLength?: number;
  seed?: number;
}

export interface SampledReport extends AccuracyReport {
  /** sampled states with no plan at all (dead ends: h* = ∞); kept out of the summaries */
  deadEnds: number;
  /** sampled states whose optimal search hit its cap (h* unknown); kept out of the rows */
  unsolved: number;
  /** distinct states requested but not found (the reachable space was too small) */
  duplicates: number;
}

/**
 * Sample distinct states by seeded random walks (lifted successors, uniform choice), solve each optimally with
 * A* on h_max to get h*, and evaluate every heuristic there. Rows are ordered by h*, then by sample number.
 */
export function sampledAccuracy(domain: Domain, opts: SampleOptions = {}, onProgress?: (done: number, total: number) => void): SampledReport {
  const o = defaults(opts);
  const samples = opts.samples ?? 20;
  const walkLength = opts.walkLength ?? 12;
  const rng = mulberry32(opts.seed ?? 1);
  const ev = new Evaluator(domain, o);
  const seen = new Set<string>();
  const states: { s: Set<string>; steps: number }[] = [];
  let attempts = 0;
  while (states.length < samples && attempts < samples * 20) {
    attempts++;
    let s = new Set(domain.init);
    const steps = 1 + Math.floor(rng() * walkLength);
    for (let i = 0; i < steps; i++) {
      const acts = liftedSuccessors(domain, s, undefined, ev.prepared, ev.typeSets);
      if (!acts.length) break;
      s = apply(s, acts[Math.floor(rng() * acts.length)]);
    }
    const k = stateKey(s);
    if (seen.has(k)) continue;
    seen.add(k);
    states.push({ s, steps });
  }
  const rows: AccuracyRow[] = [];
  let deadEnds = 0,
    unsolved = 0;
  states.forEach(({ s, steps }, i) => {
    const sub: Domain = { ...domain, init: [...s] };
    const found = ev.costs ? groundPlan({ ...ev.problem, init: [...s] }, "astar-hmax", o.maxExpanded) : liftedPlan(sub, "astar-hmax", o.maxExpanded);
    if (!found.plan) {
      if (found.truncated) unsolved++;
      else {
        deadEnds++;
        rows.push({ step: i, action: `walk of ${steps}`, remaining: Infinity, state: [...s].sort(), ...ev.evaluate(s) });
      }
    } else rows.push({ step: i, action: `walk of ${steps}`, remaining: planCost(found.plan), state: [...s].sort(), ...ev.evaluate(s) });
    onProgress?.(i + 1, states.length);
  });
  rows.sort((a, b) => a.remaining - b.remaining || a.step - b.step);
  return { ...ev.report(null, rows, false), deadEnds, unsolved, duplicates: samples - states.length };
}
