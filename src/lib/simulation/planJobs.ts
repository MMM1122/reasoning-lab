import { mulberry32 } from "@/lib/random/rng";
import { keyAndDoor, packageDelivery, robotNavigation, sussmanAnomaly, plan, planCost, type PlanningProblem, type AchieverRule, type PlanStrategy, type StripsAction } from "@/lib/algorithms/planning";
import { blocksDomain, gripperDomain, groundReachable, liftedMutexLevel, liftedPlan, roadDeliveryDomain, toProblem, type Domain } from "@/lib/algorithms/schemas";
import { patternExperiment, type PatternExperiment } from "@/lib/algorithms/pdb";
import { encode, satPlan, SAT_SOLVERS, type PhaseScope, type SatPlanResult } from "@/lib/algorithms/satplan";
import { cdclBatch, cdclChoiceBatch, cdclRestartReliability, ratioInterval, type RestartReliabilityRow, cdclRephaseBatch, cdclDecayBatch, cdclRestartBatch, DECAYS, RESTART_SCHEDULES, type RestartSchedule, cdclVariants, choiceOptions, CHOICE_VARIANTS, random3Sat, type CdclBatchRow, type CdclVariantRow, type ChoiceBatchRow, type ChoiceTotals, type ChoiceVariant, type Clause } from "@/lib/algorithms/sat";
import { masCompare, masLeague, masSweep, masVoteTest, masVoteSizes, masStumpAcrossBounds, type MasBoundRow, type MasVoteSizeRow, type MasVoteResult, type MasCompareRow, type MasLeagueAxis, type MasLeagueRow, type MasLeagueSummary, type MasOptions, type MasSweep } from "@/lib/algorithms/mas";
import { explainState, type HeuristicExplanation } from "@/lib/algorithms/explainHeuristics";
import { leagueInstance, leagueSweep, runLeague, type LeagueGuide, type LeagueInstanceConfig, type LeagueReport, type SweepPoint } from "@/lib/algorithms/league";
import { signTestP } from "@/lib/algorithms/portfolio";
import { marginTestSize, peekingStop, ratioPower, ratioTestSize, sequentialSignTest } from "@/lib/statistics/power";
import { heuristicAccuracy, sampledAccuracy, type AccuracyReport, type SampledReport } from "@/lib/algorithms/heuristicAccuracy";

/** The schema-domain generators of the planning lab, described by plain data so a worker can rebuild them. */
export interface SchemaConfig {
  domain: "blocks" | "gripper" | "road";
  blocks: number;
  balls: number;
  locations: number;
  trucks: number;
  packages: number;
  /** road delivery only: Drive costs the road length (ground planning only) */
  costs?: boolean;
}

export function buildSchemaDomain(c: SchemaConfig): Domain {
  if (c.domain === "blocks") return blocksDomain(c.blocks);
  if (c.domain === "gripper") return gripperDomain(c.balls);
  return roadDeliveryDomain(c.locations, c.trucks, c.packages, !!c.costs);
}

export type SchemaStrategy = Extract<PlanStrategy, "bfs" | "ucs" | "greedy" | "astar-hmax" | "astar-hlevel" | "greedy-hff" | "astar-hff" | "astar-hlm" | "astar-lmcut" | "astar-pdb" | "astar-pdbg" | "astar-mas">;

/** Strategies whose heuristic needs the ground actions (landmarks are found by removing a fact's achievers). */
export const groundOnly = (s: SchemaStrategy) => s === "ucs" || s === "astar-pdb" || s === "astar-pdbg" || s === "astar-mas";
export type SchemaMode = "ground" | "lifted";

export type PlanJob =
  | { kind: "plan"; cfg: SchemaConfig; mode: SchemaMode; strategy: SchemaStrategy; cap: number; ffRule: AchieverRule; weight?: number }
  | { kind: "level"; cfg: SchemaConfig }
  | { kind: "accuracy"; cfg: SchemaConfig; withLevel: boolean; withHPlus?: boolean; withLandmarks?: boolean; withGrownPDB?: boolean; maxExpanded: number }
  | { kind: "explain"; cfg: SchemaConfig; state: string[] }
  | { kind: "pattern"; cfg: SchemaConfig; facts: string[] }
  | { kind: "satplan"; source: SatSource; maxHorizon: number; compare?: boolean }
  | { kind: "satbudget"; source: SatSource; maxHorizon: number; budget: number }
  | { kind: "mas"; source: SatSource; bounds: number[]; options?: MasOptions }
  | { kind: "mascompare"; source: SatSource; bound: number; seed: number }
  | { kind: "cdcl"; instance: CdclInstance; watched?: boolean }
  | { kind: "masleague"; cfg: LeagueInstanceConfig; seeds: number[]; bound: number; axis?: MasLeagueAxis }
  | { kind: "masvote"; cfg: LeagueInstanceConfig; bound: number }
  | { kind: "masvotesize"; cfg: LeagueInstanceConfig; bound: number }
  | { kind: "masbounds"; cfg: LeagueInstanceConfig }
  | { kind: "cdclbatch"; n: number; ratio: number; seeds: number[]; watched?: boolean }
  | { kind: "cdclchoice"; instance: { random: { n: number; ratio: number; seeds: number[] } } | { source: SatSource; maxHorizon: number }; restarts: boolean }
  | { kind: "restartci"; n: number; ratio: number; seeds: number[] }
  | { kind: "planrestart"; seeds: number[] }
  | { kind: "planselect"; train: number[]; test: number[] }
  | { kind: "planpowered"; cell: string }
  | { kind: "planpilot"; cell: string }
  | { kind: "planinferior"; cell: string; margin: number }
  | { kind: "planspread"; cell: string; margin: number; windows: number }
  | { kind: "planreestimate"; cell: string; margin: number }
  | { kind: "plansequential"; cell: string; maxN: number }
  | { kind: "league"; cfg: SchemaConfig; guides: LeagueGuide[]; seeds: number[]; cap: number }
  | { kind: "sweep"; cfg: SchemaConfig; guides: LeagueGuide[]; seeds: number[]; cap: number; sizes: number[] }
  | { kind: "sampled"; cfg: SchemaConfig; withLevel: boolean; withHPlus?: boolean; withLandmarks?: boolean; withGrownPDB?: boolean; maxExpanded: number; samples: number; walkLength: number; seed: number };

export interface PlanRun {
  plan: StripsAction[] | null;
  expanded: number;
  generated: number;
  maxFrontier: number;
  truncated: boolean;
  /** ground: applicability tests (expanded × ground actions); lifted: precondition–fact unifications */
  work: number;
  heuristicWork: number;
  mutexChecks: number;
  instantiated: number;
  /** milliseconds spent in the search itself (excludes messaging) */
  ms: number;
  /** weighted A* only (w > 1): the same search with w = 1, to check the bound (plan = its cost, the length with unit costs) */
  baseline?: { plan: number | null; expanded: number; truncated: boolean };
}

export type PlanJobResult =
  | { kind: "plan"; run: PlanRun }
  | { kind: "level"; level: number; work: number; mutex: number; ms: number }
  | { kind: "accuracy"; report: AccuracyReport; ms: number }
  | { kind: "sampled"; report: SampledReport; ms: number }
  | { kind: "explain"; explanation: HeuristicExplanation; ms: number }
  | { kind: "league"; report: LeagueReport; ms: number }
  | { kind: "pattern"; result: PatternExperiment; ms: number }
  | { kind: "satplan"; result: SatPlanResult; bfsLength: number | null; ms: number; cdcl?: SatPlanResult; cdclMs?: number }
  | { kind: "satbudget"; results: SatPlanResult[]; ms: number }
  | { kind: "mas"; result: MasSweep; ms: number }
  | { kind: "mascompare"; hStar: number | null; rows: MasCompareRow[]; ms: number }
  | { kind: "cdcl"; rows: CdclVariantRow[]; vars: number; clauses: number; ms: number }
  | { kind: "cdclbatch"; rows: CdclBatchRow[]; ms: number }
  | { kind: "cdclchoice"; totals: ChoiceTotals[]; rows: ChoiceBatchRow[]; scopes?: ScopeTotals[]; decays?: DecayTotals[]; schedules?: RestartTotals[]; ms: number }
  | { kind: "restartci"; rows: RestartReliabilityRow[]; ms: number }
  | { kind: "planrestart"; rows: PlanRestartRow[]; ms: number }
  | { kind: "planselect"; global: PlanSelectRow["picked"]; rows: PlanSelectRow[]; ms: number }
  | { kind: "planpowered"; report: PlanPoweredReport; ms: number }
  | { kind: "planpilot"; report: PlanPilotReport; ms: number }
  | { kind: "planinferior"; report: PlanInferiorReport; ms: number }
  | { kind: "planspread"; report: PlanSpreadReport; ms: number }
  | { kind: "planreestimate"; report: PlanReestimateReport; ms: number }
  | { kind: "plansequential"; report: PlanSequentialReport; ms: number }
  | { kind: "masleague"; rows: MasLeagueRow[]; summary: MasLeagueSummary[]; common: number; ms: number }
  | ({ kind: "masvote"; largerCfg: LeagueInstanceConfig; ms: number } & MasVoteResult)
  | { kind: "masvotesize"; rows: MasVoteSizeRow[]; ms: number }
  | { kind: "masbounds"; rows: MasBoundRow[]; ms: number }
  | { kind: "sweep"; points: SweepPoint[]; dimension: "blocks" | "balls" | "packages"; sizes: number[]; ms: number };

/** The strategies that take a weight: A* with any heuristic (f = g + w·h). */
export const isWeighted = (s: SchemaStrategy) => s === "astar-hmax" || s === "astar-hlevel" || s === "astar-hff" || s === "astar-hlm" || s === "astar-lmcut" || s === "astar-pdb" || s === "astar-pdbg" || s === "astar-mas";

/** w × optimal bounds the length only when h is admissible (h_max, the GraphPlan level), not for h_FF. */
export const boundHolds = (length: number, optimal: number, weight: number) => length <= weight * optimal + 1e-9;

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** Pure: runs one job to completion. Used inside the worker and, where workers are unavailable, on the main thread. */
/** done of total (sampled states, or expansions of the cap); for plan searches also the frontier size and the f just expanded */
export type JobProgress = (done: number, total: number, search?: { frontier: number; f: number }) => void;

/** The problems the SAT panel offers: the hand-written presets, or a schema domain. */
export type SatSource = { preset: "sussman" | "delivery" | "key" | "robot" } | { cfg: SchemaConfig };
export function satProblem(src: SatSource): PlanningProblem {
  if ("preset" in src) return { sussman: sussmanAnomaly, delivery: packageDelivery, key: keyAndDoor, robot: robotNavigation }[src.preset]();
  const d = buildSchemaDomain(src.cfg);
  return toProblem(d, groundReachable(d));
}

/** A formula for the restart/deletion experiment: random 3-SAT, or a planning problem encoded at one horizon. */
export type CdclInstance = { random: { n: number; ratio: number; seed: number } } | { source: SatSource; horizon: number };
export function cdclFormula(inst: CdclInstance): { vars: number; clauses: Clause[] } {
  if ("random" in inst) return { vars: inst.random.n, clauses: random3Sat(inst.random.n, Math.round(inst.random.ratio * inst.random.n), inst.random.seed) };
  const enc = encode(satProblem(inst.source), inst.horizon);
  return { vars: enc.vars, clauses: enc.clauses };
}

/**
 * The four ways of choosing (scan or heap, with or without phase saving) on the same formulas: a batch of random
 * 3-SAT formulas, or a planning problem solved horizon by horizon (one row per horizon tried).
 */
/** planning only: the heap with phase saving off, or on for all / fact / action variables */
export interface ScopeTotals {
  scope: "none" | PhaseScope | "skip-learned" | "rephase-true" | "rephase-best" | "rephase-walk" | "reuse-none" | "reuse-all" | "recent-8" | "recent-64" | "actions-recent-8" | "actions-recent-64";
  reads: number;
  conflicts: number;
}

/** the VSIDS decay sweep: literals read at each decay with phase saving off, on, or (planning only) for action variables only */
export interface DecayTotals {
  /** the decay, "probe" (chosen per formula by DECAY_PROBE conflicts at each decay) or "race" (all decays side by side until one finishes); their extra reads are included */
  decay: number | "probe" | "race";
  phase: "none" | "all" | "actions";
  reads: number;
  conflicts: number;
}

/** conflicts per decay in the decay probe */
export const DECAY_PROBE = 100;

/** the restart-schedule sweep: literals read under each schedule with phase saving off, on, or (planning only) for action variables only */
export interface RestartTotals {
  schedule: RestartSchedule;
  phase: "none" | "all" | "actions";
  restarts: number;
  /** random batch only: reads on held-out seeds (the next as many seeds after the batch), to check a winner picked on the batch */
  heldOutReads?: number;
  reads: number;
  conflicts: number;
}

export function cdclChoice(instance: Extract<PlanJob, { kind: "cdclchoice" }>["instance"], restarts: boolean, onProgress?: JobProgress): { totals: ChoiceTotals[]; rows: ChoiceBatchRow[]; scopes?: ScopeTotals[]; decays: DecayTotals[]; schedules: RestartTotals[] } {
  if ("random" in instance) {
    const batch = cdclChoiceBatch(instance.random.n, instance.random.ratio, instance.random.seeds, restarts, 100000, onProgress);
    const decays = cdclDecayBatch(instance.random.n, instance.random.ratio, instance.random.seeds, restarts, 100000, DECAY_PROBE, true).map(({ decay, phase, reads, conflicts }): DecayTotals => ({ decay, phase, reads, conflicts }));
    const { n, ratio, seeds } = instance.random;
    const last = Math.max(...seeds);
    const heldOut = cdclRestartBatch(n, ratio, seeds.map((_, i) => last + 1 + i));
    const schedules = cdclRestartBatch(n, ratio, seeds).map(({ schedule, phase, reads, conflicts, restarts }, i): RestartTotals => ({ schedule, phase, reads, conflicts, restarts, heldOutReads: heldOut[i].reads }));
    // with restarts, the random batch also compares the rephasing targets (rows none / all / rephase-*)
    return restarts ? { ...batch, scopes: cdclRephaseBatch(instance.random.n, instance.random.ratio, instance.random.seeds).map(({ scope, reads, conflicts }) => ({ scope, reads, conflicts })), decays, schedules } : { ...batch, decays, schedules };
  }
  const p = satProblem(instance.source);
  const runs = CHOICE_VARIANTS.map((v, i) => {
    const r = satPlan(p, instance.maxHorizon, 1_000_000, undefined, "cdcl-watched", { cdcl: { ...choiceOptions(v), restarts } });
    onProgress?.(i + 1, CHOICE_VARIANTS.length);
    return r;
  });
  const totals = runs.map((r, i): ChoiceTotals => ({
    variant: CHOICE_VARIANTS[i],
    solved: r.steps ? 1 : 0,
    conflicts: r.attempts.reduce((a, x) => a + x.conflicts, 0),
    decisions: r.attempts.reduce((a, x) => a + x.decisions, 0),
    reads: r.reads,
    choiceSteps: r.choiceSteps,
  }));
  const pick = (T: number, f: (a: SatPlanResult["attempts"][number]) => number) => Object.fromEntries(runs.map((r, i) => [CHOICE_VARIANTS[i], r.attempts[T] ? f(r.attempts[T]) : 0])) as Record<ChoiceVariant, number>;
  const rows = runs[0].attempts.map((a, T): ChoiceBatchRow => ({ id: T, sat: a.sat, conflicts: pick(T, (x) => x.conflicts), reads: pick(T, (x) => x.reads), choiceSteps: pick(T, (x) => x.choiceSteps ?? 0) }));
  const conflictsOf = (r: SatPlanResult) => r.attempts.reduce((a, x) => a + x.conflicts, 0);
  const scopes: ScopeTotals[] = [
    { scope: "none", reads: totals[1].reads, conflicts: totals[1].conflicts },
    { scope: "all", reads: totals[3].reads, conflicts: totals[3].conflicts },
    ...(["facts", "actions"] as const).map((scope) => {
      const r = satPlan(p, instance.maxHorizon, 1_000_000, undefined, "cdcl-watched", { cdcl: { heap: true, phaseSaving: true, restarts }, phaseScope: scope });
      return { scope, reads: r.reads, conflicts: conflictsOf(r) };
    }),
    (() => {
      const r = satPlan(p, instance.maxHorizon, 1_000_000, undefined, "cdcl-watched", { cdcl: { heap: true, phaseSaving: true, phaseSkipLearned: true, restarts } });
      return { scope: "skip-learned" as const, reads: r.reads, conflicts: conflictsOf(r) };
    })(),
    // rephasing needs restarts: every 4 restarts, reset the saved phases to all-true, to the best assignment seen, or to a WalkSAT result from it
    ...(restarts
      ? (["true", "best", "walk"] as const).map((mode) => {
          const r = satPlan(p, instance.maxHorizon, 1_000_000, undefined, "cdcl-watched", { cdcl: { heap: true, phaseSaving: true, restarts, rephase: mode, rephaseEvery: 4 } });
          return { scope: `rephase-${mode}` as const, reads: r.reads, conflicts: conflictsOf(r) };
        })
      : []),
    // partial restarts keep the decision levels the solver would rebuild, without and with phase saving
    ...(restarts
      ? ([false, true] as const).map((phaseSaving) => {
          const r = satPlan(p, instance.maxHorizon, 1_000_000, undefined, "cdcl-watched", { cdcl: { heap: true, phaseSaving, restarts, restartReuse: true } });
          return { scope: phaseSaving ? ("reuse-all" as const) : ("reuse-none" as const), reads: r.reads, conflicts: conflictsOf(r) };
        })
      : []),
    // phase saving only for variables bumped in the last 8 or 64 conflicts
    ...([8, 64] as const).map((k) => {
      const r = satPlan(p, instance.maxHorizon, 1_000_000, undefined, "cdcl-watched", { cdcl: { heap: true, phaseSaving: true, restarts, phaseRecent: k } });
      return { scope: `recent-${k}` as const, reads: r.reads, conflicts: conflictsOf(r) };
    }),
    // both: phase saving for action variables only, and only if bumped in the last 8 or 64 conflicts
    ...([8, 64] as const).map((k) => {
      const r = satPlan(p, instance.maxHorizon, 1_000_000, undefined, "cdcl-watched", { cdcl: { heap: true, phaseSaving: true, restarts, phaseRecent: k }, phaseScope: "actions" });
      return { scope: `actions-recent-${k}` as const, reads: r.reads, conflicts: conflictsOf(r) };
    }),
  ];
  const decays: DecayTotals[] = [...DECAYS, "probe" as const, "race" as const].flatMap((decay) =>
    (["none", "all", "actions"] as const).map((phase) => {
      const r = satPlan(p, instance.maxHorizon, 1_000_000, undefined, "cdcl-watched", { cdcl: { heap: true, phaseSaving: phase !== "none", restarts, ...(decay === "probe" ? { decayProbe: DECAY_PROBE } : decay === "race" ? { decayRace: true } : { decay }) }, ...(phase === "actions" ? { phaseScope: "actions" as const } : {}) });
      return { decay, phase, reads: r.reads, conflicts: conflictsOf(r) };
    }),
  );
  const schedules: RestartTotals[] = RESTART_SCHEDULES.flatMap(({ id, ...sched }) =>
    (["none", "all", "actions"] as const).map((phase) => {
      const r = satPlan(p, instance.maxHorizon, 1_000_000, undefined, "cdcl-watched", { cdcl: { heap: true, phaseSaving: phase !== "none", restarts: true, ...sched }, ...(phase === "actions" ? { phaseScope: "actions" as const } : {}) });
      return { schedule: id, phase, reads: r.reads, conflicts: conflictsOf(r), restarts: r.attempts.reduce((a, x) => a + (x.restarts ?? 0), 0) };
    }),
  );
  return { totals, rows, scopes, decays, schedules };
}

/** The bound a plan is transferred from in the vote-size test: N = 9 for N = 4, otherwise N = 4. */
export function voteTransferFrom(bound: number): number {
  return bound === 4 ? 9 : 4;
}

/** One size up for the shared-plan transfer test: one more block, ball or place. */
export function masVoteLarger(cfg: LeagueInstanceConfig): LeagueInstanceConfig {
  return { ...cfg, blocks: cfg.blocks + 1, balls: cfg.balls + 1, locations: cfg.locations + 1 };
}

export function runPlanJob(job: PlanJob, onProgress?: JobProgress): PlanJobResult {
  const t0 = now();
  if (job.kind === "cdcl") {
    const f = cdclFormula(job.instance);
    return { kind: "cdcl", rows: cdclVariants(f.vars, f.clauses, 100000, 10, !!job.watched), vars: f.vars, clauses: f.clauses.length, ms: now() - t0 };
  }
  if (job.kind === "masbounds") {
    // rules chosen on seeds 1–3 at two of the bounds 4, 9 and 64, tested on held-out seeds 6–10 at the third, with the
    // step features alone and with two features that know the bound
    const at = (seed: number) => {
      const d = leagueInstance(job.cfg, seed);
      return { seed, problem: toProblem(d, groundReachable(d)) };
    };
    return { kind: "masbounds", rows: masStumpAcrossBounds([1, 2, 3].map(at), [6, 7, 8, 9, 10].map(at), [4, 9, 64], 20000, onProgress, ["step", "bound"]), ms: now() - t0 };
  }
  if (job.kind === "masvotesize") {
    // the first 1, 3 or 5 of seeds 1–5 vote; every vote is tested on held-out seeds 6–10
    const at = (seed: number) => {
      const d = leagueInstance(job.cfg, seed);
      return { seed, problem: toProblem(d, groundReachable(d)) };
    };
    return { kind: "masvotesize", rows: masVoteSizes([1, 2, 3, 4, 5].map(at), [6, 7, 8, 9, 10].map(at), job.bound, [1, 3, 5], 4, 20000, onProgress, voteTransferFrom(job.bound)), ms: now() - t0 };
  }
  if (job.kind === "masvote") {
    // train on seeds 1–3, test on held-out seeds 4–10 and on seeds 1–10 of a one-size-larger instance
    const larger = masVoteLarger(job.cfg);
    const at = (cfg: LeagueInstanceConfig, seed: number) => {
      const d = leagueInstance(cfg, seed);
      return { seed, problem: toProblem(d, groundReachable(d)) };
    };
    const r = masVoteTest([1, 2, 3].map((s) => at(job.cfg, s)), [4, 5, 6, 7, 8, 9, 10].map((s) => at(job.cfg, s)), Array.from({ length: 10 }, (_, i) => at(larger, i + 1)), job.bound, 4, 20000, onProgress);
    return { kind: "masvote", ...r, largerCfg: larger, ms: now() - t0 };
  }
  if (job.kind === "masleague") {
    const problems = job.seeds.map((seed) => {
      const d = leagueInstance(job.cfg, seed);
      return { seed, problem: toProblem(d, groundReachable(d)) };
    });
    return { kind: "masleague", ...masLeague(problems, job.bound, 20000, onProgress, job.axis ?? "merge"), ms: now() - t0 };
  }
  if (job.kind === "cdclbatch") return { kind: "cdclbatch", rows: cdclBatch(job.n, job.ratio, job.seeds, 100000, onProgress, !!job.watched), ms: now() - t0 };
  if (job.kind === "plansequential") return { kind: "plansequential", report: planRestartSequential(job.cell, job.maxN, onProgress), ms: now() - t0 };
  if (job.kind === "planreestimate") return { kind: "planreestimate", report: planReestimate(job.cell, job.margin, onProgress), ms: now() - t0 };
  if (job.kind === "planspread") return { kind: "planspread", report: planPilotSpread(job.cell, job.margin, job.windows, onProgress), ms: now() - t0 };
  if (job.kind === "planinferior") return { kind: "planinferior", report: planNonInferiority(job.cell, job.margin, onProgress), ms: now() - t0 };
  if (job.kind === "planpilot") return { kind: "planpilot", report: planPilot(job.cell, onProgress), ms: now() - t0 };
  if (job.kind === "planpowered") return { kind: "planpowered", report: planRestartPowered(job.cell, onProgress), ms: now() - t0 };
  if (job.kind === "planselect") return { kind: "planselect", ...planRestartSelection(job.train, job.test, onProgress), ms: now() - t0 };
  if (job.kind === "planrestart") return { kind: "planrestart", rows: planRestartCheck(job.seeds, onProgress), ms: now() - t0 };
  if (job.kind === "restartci") return { kind: "restartci", rows: cdclRestartReliability(job.n, job.ratio, job.seeds, 100000, onProgress), ms: now() - t0 };
  if (job.kind === "cdclchoice") return { kind: "cdclchoice", ...cdclChoice(job.instance, job.restarts, onProgress), ms: now() - t0 };
  if (job.kind === "satbudget") {
    const p = satProblem(job.source);
    const results = SAT_SOLVERS.map((sv, i) => {
      const r = satPlan(p, job.maxHorizon, 1_000_000, undefined, sv, { maxReads: job.budget });
      onProgress?.(i + 1, SAT_SOLVERS.length);
      return r;
    });
    return { kind: "satbudget", results, ms: now() - t0 };
  }
  if (job.kind === "satplan") {
    const p = satProblem(job.source);
    const result = satPlan(p, job.maxHorizon, 200000, onProgress);
    const ms = now() - t0;
    const b = plan(p, "bfs", 50000);
    if (!job.compare) return { kind: "satplan", result, bfsLength: b.plan?.length ?? null, ms };
    const t1 = now();
    const cdcl = satPlan(p, job.maxHorizon, 200000, onProgress, "cdcl");
    return { kind: "satplan", result, bfsLength: b.plan?.length ?? null, ms, cdcl, cdclMs: now() - t1 };
  }
  if (job.kind === "mas") return { kind: "mas", result: masSweep(satProblem(job.source), job.bounds, 20000, onProgress, job.options), ms: now() - t0 };
  if (job.kind === "mascompare") return { kind: "mascompare", ...masCompare(satProblem(job.source), job.bound, 20000, job.seed, onProgress), ms: now() - t0 };
  if (job.kind === "league") return { kind: "league", report: runLeague(job.cfg, job.guides, job.seeds, job.cap, onProgress), ms: now() - t0 };
  if (job.kind === "sweep") return { kind: "sweep", ...leagueSweep(job.cfg, job.guides, job.seeds, job.cap, job.sizes, onProgress), ms: now() - t0 };
  const domain = buildSchemaDomain(job.cfg);
  if (job.kind === "pattern") return { kind: "pattern", result: patternExperiment(toProblem(domain, groundReachable(domain)), job.facts), ms: now() - t0 };
  if (job.kind === "level") {
    const lv = { n: 0 };
    const mx = { n: 0 };
    const level = liftedMutexLevel(domain, domain.init, lv, undefined, undefined, 30, mx);
    return { kind: "level", level, work: lv.n, mutex: mx.n, ms: now() - t0 };
  }
  if (job.kind === "accuracy") {
    const report = heuristicAccuracy(domain, { withLevel: job.withLevel, withHPlus: job.withHPlus, withLandmarks: job.withLandmarks, withGrownPDB: job.withGrownPDB, maxExpanded: job.maxExpanded });
    return { kind: "accuracy", report, ms: now() - t0 };
  }
  if (job.kind === "explain") return { kind: "explain", explanation: explainState(domain, job.state), ms: now() - t0 };
  if (job.kind === "sampled") {
    const report = sampledAccuracy(domain, { withLevel: job.withLevel, withHPlus: job.withHPlus, withLandmarks: job.withLandmarks, withGrownPDB: job.withGrownPDB, maxExpanded: job.maxExpanded, samples: job.samples, walkLength: job.walkLength, seed: job.seed }, onProgress);
    return { kind: "sampled", report, ms: now() - t0 };
  }
  const weight = isWeighted(job.strategy) ? (job.weight ?? 1) : 1;
  let run: PlanRun;
  let base: () => { plan: number | null; expanded: number; truncated: boolean };
  const progress = onProgress && ((expanded: number, frontier: number, f: number) => onProgress(expanded, job.cap, { frontier, f }));
  if (job.mode === "lifted") {
    const strategy = job.strategy;
    if (groundOnly(strategy)) throw new Error("This planner runs over ground actions: use ground-first mode.");
    const r = liftedPlan(domain, strategy, job.cap, job.ffRule, weight, progress);
    run = { plan: r.plan, expanded: r.expanded, generated: r.generated, maxFrontier: r.maxFrontier, truncated: r.truncated, work: r.successorMatches, heuristicWork: r.heuristicMatches, mutexChecks: r.heuristicMutexChecks, instantiated: r.instantiated, ms: now() - t0 };
    base = () => {
      const b = liftedPlan(domain, strategy, job.cap, job.ffRule, 1);
      return { plan: b.plan?.length ?? null, expanded: b.expanded, truncated: b.truncated };
    };
  } else {
    const g = groundReachable(domain);
    const problem = toProblem(domain, g);
    const r = plan(problem, job.strategy, job.cap, job.ffRule, weight, progress);
    run = { plan: r.plan, expanded: r.expanded, generated: r.generated, maxFrontier: r.maxFrontier, truncated: r.truncated, work: r.expanded * g.actions.length, heuristicWork: 0, mutexChecks: 0, instantiated: g.actions.length, ms: now() - t0 };
    base = () => {
      const b = plan(problem, job.strategy, job.cap, job.ffRule, 1);
      return { plan: b.plan ? planCost(b.plan) : null, expanded: b.expanded, truncated: b.truncated };
    };
  }
  // Timed separately: ms above is the weighted search alone.
  if (weight !== 1) run.baseline = base();
  return { kind: "plan", run };
}

/** The planning cells for the restart carry-over check: robot with 3 and 4 balls, towers of 5, road with 5 places and 2 packages. */
export const PLAN_RESTART_CELLS: { id: string; cfg: LeagueInstanceConfig }[] = [
  { id: "robot-3", cfg: { domain: "gripper", blocks: 5, balls: 3, locations: 5, trucks: 1, packages: 2 } },
  { id: "robot-4", cfg: { domain: "gripper", blocks: 5, balls: 4, locations: 5, trucks: 1, packages: 2 } },
  { id: "towers-5", cfg: { domain: "blocks", blocks: 5, balls: 3, locations: 5, trucks: 1, packages: 2 } },
  { id: "road-5", cfg: { domain: "road", blocks: 5, balls: 3, locations: 5, trucks: 1, packages: 2 } },
];
/** Settings compared with the default (Luby × 32, phase saving off) on planning formulas. */
export const PLAN_RESTART_SETTINGS = [
  { id: "luby-16-all", restartUnit: 16, phaseSaving: true },
  { id: "luby-32-all", restartUnit: 32, phaseSaving: true },
  { id: "luby-16-none", restartUnit: 16, phaseSaving: false },
] as const;
export interface PlanRestartRow {
  cell: string;
  setting: (typeof PLAN_RESTART_SETTINGS)[number]["id"];
  instances: number;
  ratio: number;
  lo: number;
  hi: number;
  verdict: "cheaper" | "dearer" | "unclear";
}

/**
 * Does the random-formula result carry over to planning? Each planning cell's seeded instances are solved as SAT
 * (CDCL with watched literals and the heap, restarts on, horizons up to 16), and each setting's literals read are
 * compared with the default instance by instance (geometric mean ratio, bootstrap interval).
 */
export function planRestartCheck(seeds: number[], onProgress?: JobProgress): PlanRestartRow[] {
  const rows: PlanRestartRow[] = [];
  const total = PLAN_RESTART_CELLS.length * seeds.length;
  let done = 0;
  for (const cell of PLAN_RESTART_CELLS) {
    const base: number[] = [];
    const by = PLAN_RESTART_SETTINGS.map(() => [] as number[]);
    for (const seed of seeds) {
      const d = leagueInstance(cell.cfg, seed);
      const p = toProblem(d, groundReachable(d));
      const run = (o: { restartUnit: number; phaseSaving: boolean }) => satPlan(p, 16, 1_000_000, undefined, "cdcl-watched", { cdcl: { heap: true, restarts: true, ...o } }).reads;
      base.push(run({ restartUnit: 32, phaseSaving: false }));
      PLAN_RESTART_SETTINGS.forEach((s, i) => by[i].push(run(s)));
      onProgress?.(++done, total);
    }
    PLAN_RESTART_SETTINGS.forEach((s, i) => {
      const { ratio, lo, hi } = ratioInterval(by[i], base);
      rows.push({ cell: cell.id, setting: s.id, instances: seeds.length, ratio, lo, hi, verdict: hi < 1 ? "cheaper" : lo > 1 ? "dearer" : "unclear" });
    });
  }
  return rows;
}

export interface PlanSelectRow {
  cell: string;
  /** the setting picked on the training instances (lowest geometric mean ratio to the default; "default" if none is below 1) */
  picked: "default" | (typeof PLAN_RESTART_SETTINGS)[number]["id"];
  /** its geometric mean ratio to the default on the training instances */
  trainRatio: number;
  /** on the held-out instances: the picked setting against the default, and the one global pick against the default */
  test: { ratio: number; lo: number; hi: number };
  globalTest: { ratio: number; lo: number; hi: number };
  /** how often each setting is picked when the training instances are resampled with replacement (1,000 resamples) */
  pickShare: Record<string, number>;
}

export interface PlanPoweredReport {
  cell: string;
  /** the setting picked on instances 1–30, fixed before anything else is measured */
  picked: PlanSelectRow["picked"];
  /** the pilot: the fixed pick against the default on held-out instances 31–60 */
  pilot: { ratio: number; lo: number; hi: number };
  /** mean and standard deviation of the pilot's log read ratios, and the instances a test needs for 80% power */
  meanLog: number;
  sdLog: number;
  need: number;
  /** what the same analysis would ask for if the true effect were half the pilot's */
  needHalf: number;
  testSeeds: [number, number];
  /** the one test on fresh instances of the size the power analysis asked for */
  test: { ratio: number; lo: number; hi: number };
  /** test instances where the pick read fewer literals than the default, and more */
  cheaper: number;
  dearer: number;
  /** two-sided sign test on cheaper against dearer: a different question (are most instances cheaper?) */
  signP: number;
  /** geometric-mean ratio over the test instances the pick won, and over those it lost */
  winRatio: number;
  lossRatio: number;
}

export { ratioTestSize };

/**
 * The per-family CDCL pick, tested the way the meta lab tested selection: the pick is fixed on instances 1–30, its
 * effect on held-out instances 31–60 is the pilot for a power analysis, and the pick is then tested once on as many
 * fresh instances (from 61) as that analysis asks for.
 */
/** The pick (fixed on instances 1–30) and its pilot on 31–60, shared by the fixed-size and sequential tests. */
function poweredPick(cellId: string, onProgress: JobProgress | undefined, extra: number) {
  const cell = PLAN_RESTART_CELLS.find((c) => c.id === cellId)!;
  const settings = [{ id: "default" as const, restartUnit: 32, phaseSaving: false }, ...PLAN_RESTART_SETTINGS];
  const solve = (seed: number, s: (typeof settings)[number]) => {
    const d = leagueInstance(cell.cfg, seed);
    return satPlan(toProblem(d, groundReachable(d)), 16, 1_000_000, undefined, "cdcl-watched", { cdcl: { heap: true, restarts: true, restartUnit: s.restartUnit, phaseSaving: s.phaseSaving } }).reads;
  };
  let done = 0;
  const tick = (total: number) => onProgress?.(++done, total);
  const est = 30 * settings.length + 30 * 2 + extra;
  const train = Array.from({ length: 30 }, (_, i) => i + 1).map((seed) => settings.map((s) => (tick(est), solve(seed, s))));
  const gm = (rows: number[][], i: number) => Math.exp(rows.reduce((a, r) => a + Math.log(r[i] / r[0]), 0) / rows.length);
  const ratios = settings.map((_, i) => gm(train, i));
  const k = ratios.reduce((b, x, i) => (x < ratios[b] ? i : b), 0);
  const pair = (seed: number) => {
    const base = solve(seed, settings[0]);
    tick(est);
    const pick = k === 0 ? base : solve(seed, settings[k]);
    tick(est);
    return { base, pick };
  };
  const pilotRows = Array.from({ length: 30 }, (_, i) => pair(i + 31));
  return { cell, settings, k, pair, pilotRows };
}

/** Mean and sample SD of the pilot's log read ratios (pick / default). */
function pilotStats(pilotRows: { base: number; pick: number }[]) {
  const logs = pilotRows.map((r) => Math.log(r.pick / r.base));
  const meanLog = logs.reduce((a, x) => a + x, 0) / logs.length;
  const sdLog = Math.sqrt(logs.reduce((a, x) => a + (x - meanLog) ** 2, 0) / Math.max(1, logs.length - 1));
  return { meanLog, sdLog };
}

export interface PlanPilotReport {
  cell: string;
  picked: PlanSelectRow["picked"];
  pilot: { ratio: number; lo: number; hi: number };
  meanLog: number;
  sdLog: number;
  /** pilot instances (31–60) where the pick read fewer literals than the default, and more */
  wins: number;
  losses: number;
  pilotN: number;
}

/**
 * The pick and its pilot alone, with no test instances solved: what a learner needs to write a pre-registration
 * (and run the power calculation) before the test exists. The full powered test reuses the same pick and pilot.
 */
export function planPilot(cellId = "robot-4", onProgress?: JobProgress): PlanPilotReport {
  const { cell, settings, k, pilotRows } = poweredPick(cellId, onProgress, 0);
  return {
    cell: cell.id,
    picked: settings[k].id,
    pilot: ratioInterval(pilotRows.map((r) => r.pick), pilotRows.map((r) => r.base)),
    ...pilotStats(pilotRows),
    wins: pilotRows.filter((r) => r.pick < r.base).length,
    losses: pilotRows.filter((r) => r.pick > r.base).length,
    pilotN: pilotRows.length,
  };
}

export function planRestartPowered(cellId = "robot-4", onProgress?: JobProgress): PlanPoweredReport {
  const { cell, settings, k, pair, pilotRows } = poweredPick(cellId, onProgress, 200);
  const { meanLog, sdLog } = pilotStats(pilotRows);
  const need = k === 0 ? 0 : ratioTestSize(meanLog, sdLog);
  const testRows = Array.from({ length: need }, (_, i) => pair(i + 61));
  const gmOf = (rows: { base: number; pick: number }[]) => (rows.length ? Math.exp(rows.reduce((a, r) => a + Math.log(r.pick / r.base), 0) / rows.length) : 1);
  return {
    cell: cell.id,
    picked: settings[k].id,
    pilot: ratioInterval(pilotRows.map((r) => r.pick), pilotRows.map((r) => r.base)),
    meanLog,
    sdLog,
    need,
    needHalf: k === 0 ? 0 : ratioTestSize(meanLog / 2, sdLog),
    testSeeds: [61, 60 + need],
    test: need ? ratioInterval(testRows.map((r) => r.pick), testRows.map((r) => r.base)) : { ratio: 1, lo: 1, hi: 1 },
    cheaper: testRows.filter((r) => r.pick < r.base).length,
    dearer: testRows.filter((r) => r.pick > r.base).length,
    winRatio: gmOf(testRows.filter((r) => r.pick < r.base)),
    lossRatio: gmOf(testRows.filter((r) => r.pick > r.base)),
    signP: signTestP(testRows.filter((r) => r.pick < r.base).length, testRows.filter((r) => r.pick > r.base).length),
  };
}

export interface PlanInferiorReport {
  cell: string;
  margin: number;
  /** luby-16-all against the default on instances 31–60 */
  pilot: { ratio: number; lo: number; hi: number };
  meanLog: number;
  sdLog: number;
  /** instances a non-inferiority test needs for 80% power at this margin (the cap when out of reach) */
  need: number;
  /** the power at `need`: below 0.8 means the pilot puts non-inferiority out of reach, and no test is run */
  power: number;
  testSeeds: [number, number] | null;
  test: { ratio: number; lo: number; hi: number } | null;
  /** better: interval below 1; non-inferior: top below 1+m; inferior: bottom above 1+m; unclear: none; unreachable: not run */
  verdict: "better" | "non-inferior" | "inferior" | "unclear" | "unreachable";
}

/** First instance of the non-inferiority tests: past every instance an earlier planning test could have used (the SPRT's cap ends at 260). */
export const INFERIOR_FIRST_SEED = 301;

/**
 * Could the robot's setting (Luby × 16 with phase saving) be used on every problem, if it is at most a margin m
 * dearer than the default where it does not help? A pilot on instances 31–60 sizes a non-inferiority test (the 95%
 * interval's top below 1+m, 80% power, at most `cap` instances); if the pilot puts that out of reach, no test is run.
 * Otherwise the test runs once on fresh instances from 301.
 */
export function planNonInferiority(cellId: string, margin: number, onProgress?: JobProgress, cap = 200): PlanInferiorReport {
  const cell = PLAN_RESTART_CELLS.find((c) => c.id === cellId)!;
  const solve = (seed: number, restartUnit: number, phaseSaving: boolean) => {
    const d = leagueInstance(cell.cfg, seed);
    return satPlan(toProblem(d, groundReachable(d)), 16, 1_000_000, undefined, "cdcl-watched", { cdcl: { heap: true, restarts: true, restartUnit, phaseSaving } }).reads;
  };
  let done = 0;
  const pair = (seed: number, total: number) => {
    const base = solve(seed, 32, false);
    const pick = solve(seed, 16, true);
    onProgress?.(++done, total);
    return { base, pick };
  };
  const pilotRows = Array.from({ length: 30 }, (_, i) => pair(i + 31, 30));
  const { meanLog, sdLog } = pilotStats(pilotRows);
  const need = marginTestSize(meanLog, sdLog, margin, "noninferiority", cap);
  const power = ratioPower(meanLog, sdLog, need, margin, "noninferiority");
  const pilot = ratioInterval(pilotRows.map((r) => r.pick), pilotRows.map((r) => r.base));
  if (power < 0.8) return { cell: cell.id, margin, pilot, meanLog, sdLog, need, power, testSeeds: null, test: null, verdict: "unreachable" };
  const rows = Array.from({ length: need }, (_, i) => pair(INFERIOR_FIRST_SEED + i, 30 + need));
  const test = ratioInterval(rows.map((r) => r.pick), rows.map((r) => r.base));
  const top = 1 + margin;
  const verdict = test.hi < 1 ? "better" : test.hi < top ? "non-inferior" : test.lo > top ? "inferior" : "unclear";
  return { cell: cell.id, margin, pilot, meanLog, sdLog, need, power, testSeeds: [INFERIOR_FIRST_SEED, INFERIOR_FIRST_SEED + need - 1], test, verdict };
}

export interface PlanReestimateReport {
  cell: string;
  margin: number;
  /** the pilot (31–60) and the fixed plan it gives */
  pilotMeanLog: number;
  pilotSdLog: number;
  planned: number;
  /** instances solved before the re-estimate (half the planned size, rounded up) and the spread measured on them */
  interim: number;
  interimSdLog: number;
  /** the size the re-estimated spread asks for, with the pilot's effect kept; the test runs to the larger of it and the interim */
  reestimated: number;
  /** false when even the cap leaves the re-estimated plan below 80% power */
  reestimatedReachable: boolean;
  final: number;
  /** the fixed plan and the re-estimated one, both on instances from 301 (the same instances, different stopping points) */
  fixed: { ratio: number; lo: number; hi: number; verdict: PlanInferiorReport["verdict"] };
  adjusted: { ratio: number; lo: number; hi: number; verdict: PlanInferiorReport["verdict"] };
  /** the true mean log ratio over the final instances: what the plan's effect should have been */
  finalMeanLog: number;
}

/**
 * Sample-size re-estimation: the plan is made from the pilot as usual, but halfway through the test the spread (SD of
 * the log ratios) is measured again on the instances solved so far and the size recomputed with the pilot's effect
 * kept. Only the spread is updated, never the effect, so looking at the interim data does not steer the verdict.
 * Both the fixed and the adjusted test run on the same instances from 301; they differ only in where they stop.
 */
export function planReestimate(cellId: string, margin: number, onProgress?: JobProgress, cap = 200): PlanReestimateReport {
  const cell = PLAN_RESTART_CELLS.find((c) => c.id === cellId)!;
  const solve = (seed: number, restartUnit: number, phaseSaving: boolean) => {
    const d = leagueInstance(cell.cfg, seed);
    return satPlan(toProblem(d, groundReachable(d)), 16, 1_000_000, undefined, "cdcl-watched", { cdcl: { heap: true, restarts: true, restartUnit, phaseSaving } }).reads;
  };
  const rows = new Map<number, { base: number; pick: number }>();
  let done = 0;
  const pair = (seed: number, total: number) => {
    if (!rows.has(seed)) {
      rows.set(seed, { base: solve(seed, 32, false), pick: solve(seed, 16, true) });
      onProgress?.(++done, total);
    }
    return rows.get(seed)!;
  };
  const pilot = Array.from({ length: 30 }, (_, i) => pair(31 + i, 30 + cap));
  const p = pilotStats(pilot);
  const planned = marginTestSize(p.meanLog, p.sdLog, margin, "noninferiority", cap);
  const interim = Math.ceil(planned / 2);
  const seeds = (n: number) => Array.from({ length: n }, (_, i) => INFERIOR_FIRST_SEED + i);
  const half = seeds(interim).map((s) => pair(s, 30 + cap));
  const interimSdLog = pilotStats(half).sdLog;
  const reestimated = marginTestSize(p.meanLog, interimSdLog, margin, "noninferiority", cap);
  const reestimatedReachable = ratioPower(p.meanLog, interimSdLog, reestimated, margin, "noninferiority") >= 0.8;
  const final = Math.max(interim, reestimated);
  const judge = (n: number) => {
    const rs = seeds(n).map((s) => pair(s, 30 + cap));
    const iv = ratioInterval(rs.map((r) => r.pick), rs.map((r) => r.base));
    const top = 1 + margin;
    const verdict: PlanInferiorReport["verdict"] = iv.hi < 1 ? "better" : iv.hi < top ? "non-inferior" : iv.lo > top ? "inferior" : "unclear";
    return { ...iv, verdict };
  };
  const fixed = judge(planned);
  const adjusted = judge(final);
  return { cell: cell.id, margin, pilotMeanLog: p.meanLog, pilotSdLog: p.sdLog, planned, interim, interimSdLog, reestimated, reestimatedReachable, final, fixed, adjusted, finalMeanLog: pilotStats(seeds(final).map((s) => rows.get(s)!)).meanLog };
}

export interface PlanSpreadWindow {
  /** first and last instance of the window */
  seeds: [number, number];
  ratio: number;
  meanLog: number;
  sdLog: number;
  /** the non-inferiority test size this window would have planned (the cap when out of reach) */
  need: number;
  reachable: boolean;
}

export interface PlanSpreadReport {
  cell: string;
  margin: number;
  windows: PlanSpreadWindow[];
  /** geometric-mean ratio over every instance of every window: the best estimate the windows give together */
  pooled: { ratio: number; lo: number; hi: number };
  /** smallest and largest window ratio, and the share of windows whose plan puts the test within reach */
  minRatio: number;
  maxRatio: number;
  reachableShare: number;
}

/**
 * How much does a 30-instance pilot vary? The same comparison as the non-inferiority test (Luby × 16 with phase
 * saving against the default) on disjoint windows of 30 instances from 31 on, with the size each window would
 * have planned at the margin. The first window is the pilot the test actually used.
 */
export function planPilotSpread(cellId: string, margin: number, windows = 6, onProgress?: JobProgress, cap = 200): PlanSpreadReport {
  const cell = PLAN_RESTART_CELLS.find((c) => c.id === cellId)!;
  const solve = (seed: number, restartUnit: number, phaseSaving: boolean) => {
    const d = leagueInstance(cell.cfg, seed);
    return satPlan(toProblem(d, groundReachable(d)), 16, 1_000_000, undefined, "cdcl-watched", { cdcl: { heap: true, restarts: true, restartUnit, phaseSaving } }).reads;
  };
  let done = 0;
  const all: { base: number; pick: number }[] = [];
  const out = Array.from({ length: windows }, (_, w): PlanSpreadWindow => {
    const first = 31 + 30 * w;
    const rows = Array.from({ length: 30 }, (_, i) => {
      const r = { base: solve(first + i, 32, false), pick: solve(first + i, 16, true) };
      onProgress?.(++done, 30 * windows);
      return r;
    });
    all.push(...rows);
    const { meanLog, sdLog } = pilotStats(rows);
    const need = marginTestSize(meanLog, sdLog, margin, "noninferiority", cap);
    return { seeds: [first, first + 29], ratio: Math.exp(meanLog), meanLog, sdLog, need, reachable: ratioPower(meanLog, sdLog, need, margin, "noninferiority") >= 0.8 };
  });
  const ratios = out.map((w) => w.ratio);
  return {
    cell: cell.id,
    margin,
    windows: out,
    pooled: ratioInterval(all.map((r) => r.pick), all.map((r) => r.base)),
    minRatio: Math.min(...ratios),
    maxRatio: Math.max(...ratios),
    reachableShare: out.filter((w) => w.reachable).length / windows,
  };
}

export interface PlanSequentialReport {
  cell: string;
  picked: PlanSelectRow["picked"];
  /** share of the pilot's decided instances (31–60) on which the pick read fewer literals: the SPRT's alternative p1 */
  pilotWins: number;
  pilotLosses: number;
  p1: number;
  maxN: number;
  /** the SPRT on the per-instance signs of instances 61 onwards */
  decision: "effect" | "none" | "undecided" | "skipped";
  stoppedAt: number;
  wins: number;
  losses: number;
  /** the first instance at which a fixed sign test, recomputed after every instance, says p < 0.05 (null if never) */
  peek: number | null;
}

/**
 * The sequential version of the powered test: the same pick and pilot, but instead of a fixed number of instances
 * an SPRT on the signs (cheaper or dearer than the default) of instances 61 onwards, with the pilot's win share as
 * its alternative, stopping at a bound or after maxN instances. It asks whether the pick wins on most instances,
 * not whether it saves on average.
 */
export function planRestartSequential(cellId = "robot-4", maxN = 200, onProgress?: JobProgress): PlanSequentialReport {
  const { cell, settings, k, pair, pilotRows } = poweredPick(cellId, onProgress, 2 * maxN);
  const pilotWins = pilotRows.filter((r) => r.pick < r.base).length,
    pilotLosses = pilotRows.filter((r) => r.pick > r.base).length;
  const p1 = pilotWins / Math.max(1, pilotWins + pilotLosses);
  const base = { cell: cell.id, picked: settings[k].id, pilotWins, pilotLosses, p1, maxN };
  if (k === 0 || p1 <= 0.5 || p1 >= 1) return { ...base, decision: "skipped", stoppedAt: 0, wins: 0, losses: 0, peek: null };
  const outs: (1 | -1 | 0)[] = [];
  let seq = sequentialSignTest(outs, p1);
  for (let i = 0; i < maxN; i++) {
    const r = pair(61 + i);
    outs.push(r.pick < r.base ? 1 : r.pick > r.base ? -1 : 0);
    seq = sequentialSignTest(outs, p1);
    if (seq.decision !== "undecided") break;
  }
  return { ...base, decision: seq.decision, stoppedAt: seq.stoppedAt, wins: seq.rescues, losses: seq.losses, peek: peekingStop(outs) };
}

/**
 * Per-family choice of CDCL settings: on each planning cell, pick the cheapest setting (relative to the default) on
 * training instances, and test the pick on held-out instances of the same family; also test one global pick (the
 * setting with the lowest geometric mean over all training instances) on the same held-out instances.
 */
export function planRestartSelection(train: number[], test: number[], onProgress?: JobProgress): { global: PlanSelectRow["picked"]; rows: PlanSelectRow[] } {
  const all = [...train, ...test];
  const total = PLAN_RESTART_CELLS.length * all.length;
  let done = 0;
  const settings = [{ id: "default" as const, restartUnit: 32, phaseSaving: false }, ...PLAN_RESTART_SETTINGS];
  // reads[cell][setting][instance]
  const reads = PLAN_RESTART_CELLS.map((cell) => {
    const out = settings.map(() => [] as number[]);
    for (const seed of all) {
      const d = leagueInstance(cell.cfg, seed);
      const p = toProblem(d, groundReachable(d));
      settings.forEach((s, i) => out[i].push(satPlan(p, 16, 1_000_000, undefined, "cdcl-watched", { cdcl: { heap: true, restarts: true, restartUnit: s.restartUnit, phaseSaving: s.phaseSaving } }).reads));
      onProgress?.(++done, total);
    }
    return out;
  });
  const nTrain = train.length;
  const slice = (xs: number[], from: number, to: number) => xs.slice(from, to);
  const gm = (xs: number[], base: number[]) => Math.exp(xs.reduce((a, x, j) => a + Math.log(x / base[j]), 0) / xs.length);
  // the global pick: lowest geometric mean ratio over every cell's training instances
  const pooled = settings.map((_, i) => gm(reads.flatMap((r) => slice(r[i], 0, nTrain)), reads.flatMap((r) => slice(r[0], 0, nTrain))));
  const g = pooled.reduce((b, x, i) => (x < pooled[b] ? i : b), 0);
  const rows = PLAN_RESTART_CELLS.map((cell, c) => {
    const r = reads[c];
    const trainRatios = settings.map((_, i) => gm(slice(r[i], 0, nTrain), slice(r[0], 0, nTrain)));
    const k = trainRatios.reduce((b, x, i) => (x < trainRatios[b] ? i : b), 0);
    const testBase = slice(r[0], nTrain, all.length);
    // stability: re-pick on 1,000 bootstrap resamples of the training instances
    const rng = mulberry32(11 + c);
    const counts = settings.map(() => 0);
    for (let b = 0; b < 1000; b++) {
      const idx = Array.from({ length: nTrain }, () => Math.floor(rng() * nTrain));
      const ratios = settings.map((_, i) => gm(idx.map((j) => r[i][j]), idx.map((j) => r[0][j])));
      counts[ratios.reduce((bb, x, i) => (x < ratios[bb] ? i : bb), 0)]++;
    }
    return {
      cell: cell.id,
      picked: settings[k].id,
      trainRatio: trainRatios[k],
      test: ratioInterval(slice(r[k], nTrain, all.length), testBase),
      globalTest: ratioInterval(slice(r[g], nTrain, all.length), testBase),
      pickShare: Object.fromEntries(settings.map((st, i) => [st.id, counts[i] / 1000])),
    };
  });
  return { global: settings[g].id, rows };
}
