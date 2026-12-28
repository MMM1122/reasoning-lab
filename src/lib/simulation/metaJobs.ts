/**
 * Meta-reasoning experiments as jobs that report progress. The same function runs inside a Web Worker
 * (so long sweeps do not freeze the page) and on the main thread as a fallback; splitting a job into
 * pieces does not change its result, because every piece runs on the same seeds.
 */
import { windowLook, plannedTestOrder, fixedRuleGrowthLook, fittedGrowthLook, type GrowthReport, fittedSetLook, bottomShareLook, type DeferSetsReport, sizeCfg, selectionDeferLook, type DeferLookReport, selectionThreeWay, type ThreeWayReport, type AwareReport, selectionBudgetAware, type SizeLookReport, selectionSizeLook, sizeLookCfg, SIZE_LOOK_BUDGETS, selectionCellLook, type CellLook, combinedReplication, type CombinedCell, estimateReplication, type EstimateCell, splitReplication, type SplitCell, regimeSweep, type RegimeCell, selectionCells, type SelectionCell, selectionReplication, type SelectionReplicationCell, selectionFallbackCells, type FallbackCell, preregisteredSelectionCell, POWERED_TEST, REPLICATION_TEST, FIFTH_TEST, selectionAtBudget, type BudgetTryReport, selectionVariant, type VariantReport, CURVE_BUDGETS, CURVE_TEST, sequentialReplication, type SequentialReplication, selectionBudgetBoundary, type BoundaryReport, selectionDomains, roadSelection, type RoadReport, selectionReconsider, type ReconsiderReport, type PreregisteredReport, selectionSplitStartCells, type SplitStartCell, marginSweepReplication, stagnationSweepReplication, type MarginCell, type StagnationCell, metaSweepReplication, type MetaSweepCell, portfolioBatch, priorCrossValidation, priorReplication, priorScreenAll, priorScreenFeatures, switchPointReplication, type SwitchPointCell, type PortfolioParams, type PortfolioReport, type PriorCvReport, type PriorFeature, type PriorScreen, type ReplicationRow } from "@/lib/algorithms/portfolio";
import type { LeagueInstanceConfig } from "@/lib/algorithms/league";
import { homogeneityPower, type HomogeneityPowerRow } from "@/lib/statistics/heterogeneity";
import { runBatch, runSweep, runSweep2, type BatchRow, type MetaAgentParams, type MetaEnvParams, type Sweep2Cell, type SweepParam, type SweepPoint } from "@/lib/algorithms/metareasoning";

export type MetaJob =
  | { kind: "batch"; seeds: number[]; ep: MetaEnvParams; ap: MetaAgentParams }
  | { kind: "sweep"; param: SweepParam; values: number[]; seeds: number[]; ep: MetaEnvParams; ap: MetaAgentParams }
  | { kind: "sweep2"; paramA: SweepParam; valuesA: number[]; paramB: SweepParam; valuesB: number[]; seeds: number[]; ep: MetaEnvParams; ap: MetaAgentParams }
  | { kind: "portfolio"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams }
  | { kind: "priorcv"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams; folds: number; pooled?: boolean }
  | { kind: "priorrep"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams; feature?: PriorFeature }
  | { kind: "priorscreen"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams; feature: PriorFeature | "all" }
  | { kind: "switchpoint"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams; feature: PriorFeature }
  | { kind: "metasweep"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams }
  | { kind: "margin"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams }
  | { kind: "stagnation"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams }
  | { kind: "combined"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams }
  | { kind: "estimate"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams }
  | { kind: "split"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams }
  | { kind: "regime"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams; third?: "add" | "wff" }
  | { kind: "select"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams }
  | { kind: "selectrep"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams }
  | { kind: "selectfallback"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams }
  | { kind: "selectprereg"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams }
  | { kind: "selectpowered"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams }
  | { kind: "selectreplication"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams }
  | { kind: "selectfifth"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams }
  | { kind: "selectbudget"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams; budget: number; test: [number, number]; threshold?: number }
  | { kind: "selectvariant"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams; test: [number, number] }
  | { kind: "selectcurve"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams; test?: [number, number]; threshold?: number }
  | { kind: "selectsequentialrep"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams; p1: number; maxDecisive: number }
  | { kind: "selectboundary"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams }
  | { kind: "selectdomains"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams }
  | { kind: "selectroad"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams }
  | { kind: "selectreconsider"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams }
  | { kind: "selectsplit"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams }
  | { kind: "selectcell"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams; test: [number, number]; threshold?: number }
  | { kind: "selectthreeway"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams; budget: number; test: [number, number] }
  | { kind: "selectaware"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams; test: [number, number] }
  | { kind: "selectsize"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams; test: [number, number]; budgets?: number[]; blocks?: number; defer?: number[] }
  | { kind: "selectdefer"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams; test: [number, number] }
  | { kind: "selectsets"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams; test: [number, number]; blocks: number; rule?: "bottom" | "fitted" }
  | { kind: "selectgrowth"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams; test: [number, number]; trains: number[]; fixed?: boolean }
  | { kind: "selectorder"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams; id: string }
  | { kind: "selectwindow"; cfg: LeagueInstanceConfig; seeds: number[]; params: PortfolioParams; w: number }
  | { kind: "heteropower"; seeds: number[]; sizes: number[]; base: number; gaps: number[]; sims: number; seed: number };

export type MetaJobResult = { kind: "batch"; rows: BatchRow[] } | { kind: "sweep"; points: SweepPoint[] } | { kind: "sweep2"; cells: Sweep2Cell[] } | { kind: "portfolio"; report: PortfolioReport } | { kind: "priorcv"; report: PriorCvReport } | { kind: "priorrep"; rows: ReplicationRow[] } | { kind: "priorscreen"; rows: PriorScreen[] } | { kind: "switchpoint"; cells: SwitchPointCell[] } | { kind: "metasweep"; cells: MetaSweepCell[] } | { kind: "margin"; cells: MarginCell[] } | { kind: "stagnation"; cells: StagnationCell[] } | { kind: "combined"; cells: CombinedCell[] } | { kind: "estimate"; cells: EstimateCell[] } | { kind: "split"; cells: SplitCell[] } | { kind: "regime"; cells: RegimeCell[] } | { kind: "select"; cells: SelectionCell[] } | { kind: "selectrep"; cells: SelectionReplicationCell[] } | { kind: "selectfallback"; cells: FallbackCell[] } | { kind: "selectprereg"; report: PreregisteredReport & { cfg: LeagueInstanceConfig } } | { kind: "selectpowered"; report: PreregisteredReport & { cfg: LeagueInstanceConfig } } | { kind: "selectreplication"; report: PreregisteredReport & { cfg: LeagueInstanceConfig } } | { kind: "selectfifth"; report: PreregisteredReport & { cfg: LeagueInstanceConfig } } | { kind: "selectbudget"; report: BudgetTryReport } | { kind: "selectvariant"; report: VariantReport } | { kind: "selectcurve"; report: BoundaryReport } | { kind: "selectsequentialrep"; report: SequentialReplication } | { kind: "selectboundary"; report: BoundaryReport } | { kind: "selectdomains"; reports: (PreregisteredReport & { cfg: LeagueInstanceConfig })[] } | { kind: "selectroad"; report: RoadReport } | { kind: "selectreconsider"; report: ReconsiderReport } | { kind: "selectsplit"; cells: SplitStartCell[] } | { kind: "selectcell"; report: CellLook } | { kind: "selectthreeway"; report: ThreeWayReport } | { kind: "selectaware"; report: AwareReport } | { kind: "selectsize"; report: SizeLookReport } | { kind: "selectdefer"; report: DeferLookReport } | { kind: "selectsets"; report: DeferSetsReport } | { kind: "selectgrowth"; report: GrowthReport } | { kind: "selectorder"; row: ReturnType<typeof plannedTestOrder> } | { kind: "selectwindow"; row: ReturnType<typeof windowLook> } | { kind: "heteropower"; rows: HomogeneityPowerRow[] };

/** Number of agent runs a job performs (3 agents per seed per setting). */
export function jobRuns(job: MetaJob): number {
  if (job.kind === "heteropower") return job.gaps.length * job.sims;
  const n = job.seeds.length * 3;
  if (job.kind === "batch" || job.kind === "portfolio" || job.kind === "priorcv" || job.kind === "priorrep" || job.kind === "priorscreen" || job.kind === "switchpoint" || job.kind === "metasweep" || job.kind === "margin" || job.kind === "stagnation" || job.kind === "combined" || job.kind === "estimate" || job.kind === "split" || job.kind === "regime" || job.kind === "select" || job.kind === "selectrep" || job.kind === "selectfallback" || job.kind === "selectprereg" || job.kind === "selectpowered" || job.kind === "selectreplication" || job.kind === "selectfifth" || job.kind === "selectbudget" || job.kind === "selectvariant" || job.kind === "selectcurve" || job.kind === "selectsequentialrep" || job.kind === "selectboundary" || job.kind === "selectdomains" || job.kind === "selectroad" || job.kind === "selectreconsider" || job.kind === "selectsplit" || job.kind === "selectcell" || job.kind === "selectthreeway" || job.kind === "selectaware" || job.kind === "selectsize" || job.kind === "selectdefer" || job.kind === "selectsets" || job.kind === "selectgrowth" || job.kind === "selectorder" || job.kind === "selectwindow") return n;
  if (job.kind === "sweep") return n * job.values.length;
  return n * job.valuesA.length * job.valuesB.length;
}

export function runJob(job: MetaJob, onProgress?: (done: number, total: number) => void): MetaJobResult {
  const total = jobRuns(job);
  let done = 0;
  const tick = (runs: number) => {
    done += runs;
    onProgress?.(done, total);
  };
  if (job.kind === "selectsplit") return { kind: "selectsplit", cells: selectionSplitStartCells(job.cfg, job.params, onProgress) };
  if (job.kind === "heteropower") return { kind: "heteropower", rows: homogeneityPower(job.sizes, job.base, job.gaps, job.sims, job.seed, onProgress) };
  if (job.kind === "selectwindow") return { kind: "selectwindow", row: windowLook(job.cfg, job.params, job.w, onProgress) };
  if (job.kind === "selectorder") return { kind: "selectorder", row: plannedTestOrder(job.cfg, job.params, job.id, onProgress) };
  if (job.kind === "selectgrowth") return { kind: "selectgrowth", report: job.fixed ? fixedRuleGrowthLook(job.cfg, job.params, 10, job.trains, job.test, onProgress) : fittedGrowthLook(job.cfg, job.params, 10, job.trains, job.test, undefined, onProgress) };
  if (job.kind === "selectsets") return { kind: "selectsets", report: job.rule === "fitted" ? fittedSetLook(job.cfg, job.params, job.blocks, job.test, undefined, undefined, onProgress) : bottomShareLook(job.cfg, job.params, job.blocks, job.test, undefined, undefined, onProgress) };
  if (job.kind === "selectdefer") return { kind: "selectdefer", report: selectionDeferLook(sizeLookCfg(job.cfg), job.params, undefined, job.test, undefined, undefined, undefined, undefined, onProgress) };
  if (job.kind === "selectsize")
    return {
      kind: "selectsize",
      // at 9 blocks the refitted rule takes the improved rule's threshold; at other sizes the refit stands as fitted
      report: job.blocks === undefined ? selectionSizeLook(sizeLookCfg(job.cfg), job.params, job.budgets ?? SIZE_LOOK_BUDGETS, job.test, undefined, undefined, undefined, onProgress) : selectionSizeLook(sizeCfg(job.cfg, job.blocks), job.params, job.budgets ?? SIZE_LOOK_BUDGETS, job.test, job.defer ?? [7], null, undefined, onProgress),
    };
  if (job.kind === "selectaware") return { kind: "selectaware", report: selectionBudgetAware(job.cfg, job.params, undefined, job.test, undefined, undefined, undefined, undefined, onProgress) };
  if (job.kind === "selectthreeway") return { kind: "selectthreeway", report: selectionThreeWay(job.cfg, job.params, job.budget, job.test, [7], undefined, undefined, onProgress) };
  if (job.kind === "selectcell") return { kind: "selectcell", report: selectionCellLook(job.cfg, job.params, 7, CURVE_BUDGETS, job.test, undefined, onProgress, job.threshold) };
  if (job.kind === "selectroad") return { kind: "selectroad", report: roadSelection(job.cfg, job.params, undefined, undefined, undefined, onProgress) };
  if (job.kind === "selectdomains") return { kind: "selectdomains", reports: selectionDomains(job.cfg, job.params, undefined, onProgress) };
  if (job.kind === "selectboundary") return { kind: "selectboundary", report: selectionBudgetBoundary(job.cfg, job.params, undefined, undefined, undefined, onProgress) };
  if (job.kind === "selectreconsider") return { kind: "selectreconsider", report: selectionReconsider(job.cfg, job.params, undefined, undefined, undefined, onProgress) };
  if (job.kind === "selectpowered") return { kind: "selectpowered", report: preregisteredSelectionCell(job.cfg, job.params, onProgress, POWERED_TEST) };
  if (job.kind === "selectsequentialrep") return { kind: "selectsequentialrep", report: sequentialReplication(job.cfg, job.params, job.p1, job.maxDecisive, undefined, undefined, onProgress) };
  if (job.kind === "selectvariant") return { kind: "selectvariant", report: selectionVariant(job.cfg, job.params, job.test, undefined, undefined, onProgress) };
  if (job.kind === "selectcurve") return { kind: "selectcurve", report: selectionBudgetBoundary(job.cfg, job.params, CURVE_BUDGETS, undefined, job.test ?? CURVE_TEST, onProgress, job.threshold) };
  if (job.kind === "selectbudget") return { kind: "selectbudget", report: selectionAtBudget(job.cfg, job.params, job.budget, job.test, undefined, onProgress, job.threshold) };
  if (job.kind === "selectfifth") return { kind: "selectfifth", report: preregisteredSelectionCell(job.cfg, job.params, onProgress, FIFTH_TEST) };
  if (job.kind === "selectreplication") return { kind: "selectreplication", report: preregisteredSelectionCell(job.cfg, job.params, onProgress, REPLICATION_TEST) };
  if (job.kind === "selectprereg") return { kind: "selectprereg", report: preregisteredSelectionCell(job.cfg, job.params, onProgress) };
  if (job.kind === "selectfallback") return { kind: "selectfallback", cells: selectionFallbackCells(job.cfg, job.params, onProgress) };
  if (job.kind === "selectrep") return { kind: "selectrep", cells: selectionReplication(job.cfg, job.params, onProgress) };
  if (job.kind === "select") return { kind: "select", cells: selectionCells(job.cfg, job.params, onProgress) };
  if (job.kind === "regime") return { kind: "regime", cells: regimeSweep(job.cfg, job.params, onProgress, job.third ? { lmcut: job.third } : undefined) };
  if (job.kind === "split") return { kind: "split", cells: splitReplication(job.cfg, job.params, onProgress) };
  if (job.kind === "estimate") return { kind: "estimate", cells: estimateReplication(job.cfg, job.params, onProgress) };
  if (job.kind === "combined") return { kind: "combined", cells: combinedReplication(job.cfg, job.params, onProgress) };
  if (job.kind === "stagnation") return { kind: "stagnation", cells: stagnationSweepReplication(job.cfg, job.params, onProgress) };
  if (job.kind === "margin") return { kind: "margin", cells: marginSweepReplication(job.cfg, job.params, onProgress) };
  if (job.kind === "metasweep") return { kind: "metasweep", cells: metaSweepReplication(job.cfg, job.params, onProgress) };
  if (job.kind === "switchpoint") return { kind: "switchpoint", cells: switchPointReplication(job.cfg, job.params, job.feature, onProgress) };
  if (job.kind === "priorscreen") return { kind: "priorscreen", rows: job.feature === "all" ? priorScreenFeatures(job.cfg, job.params, onProgress) : priorScreenAll(job.cfg, job.params, job.feature, onProgress) };
  if (job.kind === "priorrep") return { kind: "priorrep", rows: priorReplication(job.cfg, job.params, onProgress, job.feature) };
  if (job.kind === "priorcv") return { kind: "priorcv", report: priorCrossValidation(job.cfg, job.seeds, job.params, job.folds, onProgress, { pooled: job.pooled }) };
  if (job.kind === "portfolio") return { kind: "portfolio", report: portfolioBatch(job.cfg, job.seeds, job.params, (d) => onProgress?.(d * 3, total)) };
  if (job.kind === "batch") {
    const rows: BatchRow[] = [];
    for (let i = 0; i < job.seeds.length; i += 10) {
      const chunk = job.seeds.slice(i, i + 10);
      rows.push(...runBatch(chunk, job.ep, job.ap));
      tick(chunk.length * 3);
    }
    return { kind: "batch", rows };
  }
  if (job.kind === "sweep") {
    const points: SweepPoint[] = [];
    for (const v of job.values) {
      points.push(...runSweep(job.param, [v], job.seeds, job.ep, job.ap));
      tick(job.seeds.length * 3);
    }
    return { kind: "sweep", points };
  }
  const cells: Sweep2Cell[] = [];
  for (const a of job.valuesA) {
    cells.push(...runSweep2(job.paramA, [a], job.paramB, job.valuesB, job.seeds, job.ep, job.ap));
    tick(job.seeds.length * 3 * job.valuesB.length);
  }
  return { kind: "sweep2", cells };
}
