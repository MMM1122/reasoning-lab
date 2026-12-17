import { plan, type AchieverRule, type PlanStrategy, type StripsAction } from "@/lib/algorithms/planning";
import { blocksDomain, gripperDomain, groundReachable, liftedMutexLevel, liftedPlan, roadDeliveryDomain, toProblem, type Domain } from "@/lib/algorithms/schemas";
import { heuristicAccuracy, type AccuracyReport } from "@/lib/algorithms/heuristicAccuracy";

/** The schema-domain generators of the planning lab, described by plain data so a worker can rebuild them. */
export interface SchemaConfig {
  domain: "blocks" | "gripper" | "road";
  blocks: number;
  balls: number;
  locations: number;
  trucks: number;
  packages: number;
}

export function buildSchemaDomain(c: SchemaConfig): Domain {
  if (c.domain === "blocks") return blocksDomain(c.blocks);
  if (c.domain === "gripper") return gripperDomain(c.balls);
  return roadDeliveryDomain(c.locations, c.trucks, c.packages);
}

export type SchemaStrategy = Extract<PlanStrategy, "bfs" | "greedy" | "astar-hmax" | "astar-hlevel" | "greedy-hff" | "astar-hff">;
export type SchemaMode = "ground" | "lifted";

export type PlanJob =
  | { kind: "plan"; cfg: SchemaConfig; mode: SchemaMode; strategy: SchemaStrategy; cap: number; ffRule: AchieverRule }
  | { kind: "level"; cfg: SchemaConfig }
  | { kind: "accuracy"; cfg: SchemaConfig; withLevel: boolean; maxExpanded: number };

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
}

export type PlanJobResult =
  | { kind: "plan"; run: PlanRun }
  | { kind: "level"; level: number; work: number; mutex: number; ms: number }
  | { kind: "accuracy"; report: AccuracyReport; ms: number };

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** Pure: runs one job to completion. Used inside the worker and, where workers are unavailable, on the main thread. */
export function runPlanJob(job: PlanJob): PlanJobResult {
  const domain = buildSchemaDomain(job.cfg);
  const t0 = now();
  if (job.kind === "level") {
    const lv = { n: 0 };
    const mx = { n: 0 };
    const level = liftedMutexLevel(domain, domain.init, lv, undefined, undefined, 30, mx);
    return { kind: "level", level, work: lv.n, mutex: mx.n, ms: now() - t0 };
  }
  if (job.kind === "accuracy") {
    const report = heuristicAccuracy(domain, { withLevel: job.withLevel, maxExpanded: job.maxExpanded });
    return { kind: "accuracy", report, ms: now() - t0 };
  }
  if (job.mode === "lifted") {
    const r = liftedPlan(domain, job.strategy, job.cap, job.ffRule);
    return { kind: "plan", run: { plan: r.plan, expanded: r.expanded, generated: r.generated, maxFrontier: r.maxFrontier, truncated: r.truncated, work: r.successorMatches, heuristicWork: r.heuristicMatches, mutexChecks: r.heuristicMutexChecks, instantiated: r.instantiated, ms: now() - t0 } };
  }
  const g = groundReachable(domain);
  const r = plan(toProblem(domain, g), job.strategy, job.cap, job.ffRule);
  return { kind: "plan", run: { plan: r.plan, expanded: r.expanded, generated: r.generated, maxFrontier: r.maxFrontier, truncated: r.truncated, work: r.expanded * g.actions.length, heuristicWork: 0, mutexChecks: 0, instantiated: g.actions.length, ms: now() - t0 } };
}
