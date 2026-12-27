"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { SaveToNotebook } from "@/components/learning/SaveToNotebook";
import { useLab } from "@/hooks/useLab";
import { useMetaJobs } from "@/hooks/useMetaJobs";
import { type SequentialReplication, type BudgetTryReport, type VariantReport, CURVE_BUDGETS, CURVE_TEST, IMPROVED_CURVE_TEST, ESTIMATE_TEST, IMPROVED2_BUDGET, IMPROVED2_TEST, IMPROVED3_TEST, IMPROVED4_BUDGET, IMPROVED4_TEST, IMPROVED_TEST, FIFTH_TEST, TRY2_BUDGET, TRY2_TEST, TRY3_TEST, MEMBERS, POOL_SEEDS, poolConfigs, type PortfolioParams, type PriorCvReport, type PriorFeature, type PriorKind, type PriorScreen, type PriorTable, type ReplicationRow, type SwitchPointCell, type MetaSweepCell, type MetaSweepPoint, type MarginCell, type MarginPoint, type StagnationCell, type StagnationPoint, type CombinedCell, type CombinedPoint, type CombinedVariant, type EstimateCell, type EstimatePoint, type EstimateVariant, type SplitCell, type SplitPoint, type SplitVariant, type RegimeCell, type RegimePoint, type RegimeVariant, type SelectionCell, type SelectionReplicationCell, type FallbackCell, type PreregisteredReport, type BoundaryReport, type CellLook, type ThreeWayReport, THREEWAY_BUDGET, THREEWAY_TEST, THREEWAY2_BUDGET, THREEWAY2_TEST, THREEWAY325_BUDGET, THREEWAY325_TEST, AWARE_TEST, type AwareReport, SIZE_LOOK_TEST, SIZE_LOOK_BLOCKS, SIZE_LOOK_BUDGETS, SIZE_TEST, SIZE_TEST_BUDGET, SIZE7_TEST, SIZE10_TEST, SIZE10_PLANNED, SIZE10_TEST_BUDGET, LOWTAIL_TEST, LOWTAIL_DEFER, LOWTAIL_PLANNED, LOWTAIL_TEST_BUDGET, BOTTOM_LOOK_TEST, BOTTOM_LOOK_BUDGETS, FITTED_LOOK_TEST, FITTED_BUDGET, GROWTH_TEST, GROWTH_TRAINS, FIXED_RULE_TEST, FIXED_RULE_TRAIN, ORDER_TESTS, type plannedTestOrder, WINDOW_START, WINDOW_SIZE, WINDOW_COUNT, type windowLook, type GrowthReport, type DeferSetsReport, type SizeLookReport, DEFER_LOOK_TEST, DEFER_LOOK_BUDGETS, type DeferLookReport, type ReconsiderReport, type RoadReport, type SplitStartCell, pricedMean, breakEvenPrice, type SelectionRow, REGIME_VARIANTS, signTestP, signTestPower, seedsForPower, sequentialSignTest, sequentialOperating, peekingStop } from "@/lib/algorithms/portfolio";
import type { LeagueInstanceConfig } from "@/lib/algorithms/league";
import { buttonClass, selectClass } from "@/components/simulation/Controls";
import { round, toCSV, wilson } from "@/lib/statistics/stats";
import { RUNS_ROWS, SELECTION_TESTS, WINDOW_ROWS } from "@/data/findings";
import { POWER_GAPS, POWER_SEED, POWER_SIMS, type GapPattern, type HomogeneityPowerRow, type PatternBound } from "@/lib/statistics/heterogeneity";
import { download } from "@/lib/persistence/download";
import { nextReplication, plannedFor, pooledShare, replicationGuard, shrinkEvidence, shrinkSweep, SHRINK_STRENGTHS, type TargetSearch } from "@/lib/statistics/achieved";
import { RateChart } from "@/labs/planning/PlanTestResults";
import { PATTERN_LABEL, PatternBoundsView, plannedPatternBounds, GapBoundView, plannedGapBound, type BoundPrediction, AgreePowerView, agreeInputs, type PowerPrediction, HETERO_GROUPS, HeteroCheckView, heteroCounts, type HeteroPrediction, WindowSpreadView, type WindowPrediction, RunsView, ORDER_LABEL, type OrderPrediction, GrowthView, type GrowthPrediction, BottomShareView, type BottomPrediction, ALL_THREE, type EstimateOutcome, Improved2PlanView, Improved2Result, Improved3PlanView, Improved3Result, ThreeWayPlanView, ThreeWay325PlanView, ThreeWayResult, AwareResult, type AwarePrediction, SizeLookView, SizeTestPlanView, SizeTestResult, type SizePrediction, DeferLookView, type DeferPrediction, LowTailView, CellLookView, type CellOutcome, Improved4PlanView, Improved4Result, CurvesComparedView, ImprovedEstimateView, ImprovedPlanView, ImprovedResult, BudgetCurveView, type CoverageOutcome, type CurveOutcome, FifthTryPlanView, FifthTryResult, StopEstimateCoverage, StudySummaryButton, Try2PlanView, Try2Result, Try3PlanView, Try3Result, NextReplicationView, ReplicationResult, RuleStory, SequentialReplicationResult, TrySequenceView, selectionOutcome } from "@/labs/meta-reasoning/ReplicationViews";
import { emptyPrereg } from "@/lib/persistence/prereg";
import { useAchievedJobs } from "@/hooks/useAchievedJobs";
import { CancelJob } from "@/components/simulation/CancelJob";
import type { AchievedPower } from "@/lib/statistics/reestimateSim";

type SelOutcome = "more" | "cheaper" | "neither";
type SelRepOutcome = "holds" | "weaker" | "gone";
type FallbackOutcome = "helps" | "never";
type PreregOutcome = "clear" | "direction" | "reversed";
type PowerOutcome = "enough" | "few" | "many";
type SeqOutcome = "early" | "late" | "none";
type BoundaryOutcome = "250" | "500" | "1000" | "beyond";
type ReconsiderOutcome = "both" | "large" | "neither";
type RecPriceOutcome = "low" | "mid" | "high" | "never";
type DomainsOutcome = "both" | "one" | "neither";
type ForestOutcome = "shrinks" | "steady" | "grows";
type RoadPriceOutcome = "match" | "part" | "nothing";
type RoadSplitOutcome = "beats" | "ties" | "loses";
type SplitStartOutcome = "safer" | "worse";
type PriceOutcome = "low" | "high" | "never";

const SEED_COUNTS = [30, 90];
const FOLDS = 5;
type Clear = "conditional" | "pooled" | "both" | "neither";
/** meta sweep: does the learned controller clearly beat never switching anywhere when evaluations are free, and does it at the panel's cost */
type MsOutcome = "pays" | "free-only" | "never";
/** stagnation sweep: some threshold clearly beats never switching, some cell's loss shrinks outside its interval at 20, or nothing changes */
type SgOutcome = "beats" | "partly" | "nothing";
/** both fixes together against never switching: clearly cheaper somewhere, clearly dearer somewhere, or no clear difference */
type CbOutcome = "beats" | "ties" | "loses";
/** a paired interval (normal and bootstrap) entirely below 0 */
const clearlyBelow = (pt: MetaSweepPoint) => !!pt.freeDiff && Number.isFinite(pt.freeDiff.half) && pt.freeDiff.mean + pt.freeDiff.half < 0 && !!pt.freeDiffBoot && pt.freeDiffBoot.hi < 0;
const clearlyAbove = (pt: MetaSweepPoint) => !!pt.freeDiff && Number.isFinite(pt.freeDiff.half) && pt.freeDiff.mean - pt.freeDiff.half > 0 && !!pt.freeDiffBoot && pt.freeDiffBoot.lo > 0;
/** which priors differ from the global one at 95%: the paired interval on the difference (normal, or bootstrap) excludes 0 */
export const clearOf = (r: PriorCvReport, method: "normal" | "bootstrap" = "normal"): Clear => {
  const ex = (k: PriorKind) => {
    const row = r.summary.find((x) => x.prior === k);
    if (method === "bootstrap") return !!row?.boot && (row.boot.lo > 0 || row.boot.hi < 0);
    const d = row?.diff;
    return !!d && Number.isFinite(d.half) && Math.abs(d.mean) > d.half;
  };
  const c = ex("conditional"),
    p = ex("pooled");
  return c && p ? "both" : c ? "conditional" : p ? "pooled" : "neither";
};

/** Does the learned prior need to depend on the instance? Global and per-bin priors, 5-fold cross-validated. */
/** A notebook entry holding a selection test's outcome: counts for a sign-test report, looks for a sequential one. */

export function PriorCvPanel({ cfg, params }: { cfg: LeagueInstanceConfig; params: PortfolioParams }) {
  const { t, tb } = useT();
  const lab = useLab("meta-reasoning");
  const jobs = useMetaJobs();
  const [res, setRes] = useState<{ report: PriorCvReport; key: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pooled, setPooled] = useState(false);
  const [rep, setRep] = useState<{ rows: ReplicationRow[]; key: string; prediction: number; feature: PriorFeature } | null>(null);
  const [repPrediction, setRepPrediction] = useState<number | "">("");
  const [feature, setFeature] = useState<PriorFeature>("ff-gc");
  const [screen, setScreen] = useState<{ rows: PriorScreen[]; key: string; prediction: number; all: boolean } | null>(null);
  const [screenPrediction, setScreenPrediction] = useState<number | "">("");
  const [screenAll, setScreenAll] = useState(false);
  type SwOutcome = "learned" | "single" | "both" | "neither";
  const [sw, setSw] = useState<{ cells: SwitchPointCell[]; key: string; prediction: SwOutcome } | null>(null);
  const [swPrediction, setSwPrediction] = useState<SwOutcome | "">("");
  const [nSeeds, setNSeeds] = useState(30);
  const [ms, setMs] = useState<{ cells: MetaSweepCell[]; key: string; prediction: MsOutcome } | null>(null);
  const [msPrediction, setMsPrediction] = useState<MsOutcome | "">("");
  const [mg, setMg] = useState<{ cells: MarginCell[]; key: string; prediction: "yes" | "no" } | null>(null);
  const [mgPrediction, setMgPrediction] = useState<"yes" | "no" | "">("");
  const [sg, setSg] = useState<{ cells: StagnationCell[]; key: string; prediction: SgOutcome } | null>(null);
  const [sgPrediction, setSgPrediction] = useState<SgOutcome | "">("");
  const [cb, setCb] = useState<{ cells: CombinedCell[]; key: string; prediction: CbOutcome } | null>(null);
  const [cbPrediction, setCbPrediction] = useState<CbOutcome | "">("");
  const [es, setEs] = useState<{ cells: EstimateCell[]; key: string; prediction: CbOutcome } | null>(null);
  const [esPrediction, setEsPrediction] = useState<CbOutcome | "">("");
  const [sp, setSp] = useState<{ cells: SplitCell[]; key: string; prediction: CbOutcome } | null>(null);
  const [spPrediction, setSpPrediction] = useState<CbOutcome | "">("");
  const [rg, setRg] = useState<{ cells: RegimeCell[]; key: string; prediction: "pays" | "never"; third: "lmcut" | "add" | "wff" } | null>(null);
  const [third, setThird] = useState<"lmcut" | "add" | "wff">("lmcut");
  const [rgPrediction, setRgPrediction] = useState<"pays" | "never" | "">("");
  const [sel, setSel] = useState<{ cells: SelectionCell[]; key: string; prediction: SelOutcome } | null>(null);
  const [selPrediction, setSelPrediction] = useState<SelOutcome | "">("");
  const [selRep, setSelRep] = useState<{ cells: SelectionReplicationCell[]; key: string; prediction: SelRepOutcome } | null>(null);
  const [selRepPrediction, setSelRepPrediction] = useState<SelRepOutcome | "">("");
  const [fb, setFb] = useState<{ cells: FallbackCell[]; key: string; prediction: FallbackOutcome } | null>(null);
  const [fbPrediction, setFbPrediction] = useState<FallbackOutcome | "">("");
  const [pre, setPre] = useState<{ report: PreregisteredReport; key: string; prediction: PreregOutcome } | null>(null);
  const [prePrediction, setPrePrediction] = useState<PreregOutcome | "">("");
  const [powPrediction, setPowPrediction] = useState<PowerOutcome | "">("");
  const [powShown, setPowShown] = useState<{ report: PreregisteredReport; prediction: PowerOutcome } | null>(null);
  const [powd, setPowd] = useState<{ report: PreregisteredReport; key: string; prediction: PreregOutcome } | null>(null);
  const [powdPrediction, setPowdPrediction] = useState<PreregOutcome | "">("");
  // achieved power of the powered design: the 6-and-1 pilot rates taken as the truth, pilot and test both redrawn
  const [achPrediction, setAchPrediction] = useState<"80" | "60" | "40" | "">("");
  const [achShown, setAchShown] = useState<{ a: AchievedPower; prediction: "80" | "60" | "40" } | null>(null);
  // a replication planned from both pre-registered tests at budget 250, run in the achieved-power worker
  const achJobs = useAchievedJobs();
  const [repPlanPrediction, setRepPlanPrediction] = useState<"fewer" | "about" | "more" | "">("");
  const [repPlan, setRepPlan] = useState<{ search: TargetSearch; prediction: "fewer" | "about" | "more" } | null>(null);
  const prePooled = SELECTION_TESTS.filter((x) => x.id === "prereg" || x.id === "powered").reduce((a, x) => ({ rescued: a.rescued + x.rescued, lost: a.lost + x.lost }), { rescued: 0, lost: 0 });
  const pooledSeeds = 180 + 420;
  // the winner's-curse guard: the same replication sizes judged under each source of evidence, and under a shrunken pool
  const [guardPrediction, setGuardPrediction] = useState<"high" | "mid" | "low" | "">("");
  const [guard, setGuard] = useState<{ prediction: "high" | "mid" | "low" } | null>(null);
  // the shrinkage strength a of the guard's Beta(a, a) prior; the table follows it live once the guard has run
  const [shrinkA, setShrinkA] = useState(4);
  const [repl, setRepl] = useState<{ report: PreregisteredReport; key: string; prediction: PreregOutcome } | null>(null);
  const [replPrediction, setReplPrediction] = useState<PreregOutcome | "">("");
  const [next, setNext] = useState<{ prediction: "half" | "most" | "more" } | null>(null);
  const [nextPrediction, setNextPrediction] = useState<"half" | "most" | "more" | "">("");
  const [seqRep, setSeqRep] = useState<{ report: SequentialReplication; key: string; prediction: "effect" | "none" | "undecided"; a: number; p1: number } | null>(null);
  const [seqRepPrediction, setSeqRepPrediction] = useState<"effect" | "none" | "undecided" | "">("");
  const [coverage, setCoverage] = useState<{ prediction: CoverageOutcome; a: number } | null>(null);
  const [coveragePrediction, setCoveragePrediction] = useState<CoverageOutcome | "">("");
  const [try2, setTry2] = useState<{ report: BudgetTryReport; key: string; prediction: PreregOutcome } | null>(null);
  const [try2Prediction, setTry2Prediction] = useState<PreregOutcome | "">("");
  const [pilot300, setPilot300] = useState<{ report: BudgetTryReport; key: string } | null>(null);
  const [budgetWhich, setBudgetWhich] = useState<"pilot" | "try2" | "ipilot300" | "improved2" | "improved3" | "improved4">("pilot");
  const [cellLook, setCellLook] = useState<{ report: CellLook; key: string; prediction: CellOutcome } | null>(null);
  const [cellPrediction, setCellPrediction] = useState<CellOutcome | "">("");
  const [cellWhich, setCellWhich] = useState<"rule" | "improved">("rule");
  const [threeWay, setThreeWay] = useState<{ report: ThreeWayReport; key: string; prediction: PreregOutcome } | null>(null);
  const [threeWayPrediction, setThreeWayPrediction] = useState<PreregOutcome | "">("");
  const [twRun, setTwRun] = useState<1 | 2 | 3>(1);
  const [threeWay325, setThreeWay325] = useState<{ report: ThreeWayReport; key: string; prediction: PreregOutcome } | null>(null);
  const [threeWay325Prediction, setThreeWay325Prediction] = useState<PreregOutcome | "">("");
  const [threeWay2, setThreeWay2] = useState<{ report: ThreeWayReport; key: string; prediction: PreregOutcome } | null>(null);
  const [threeWay2Prediction, setThreeWay2Prediction] = useState<PreregOutcome | "">("");
  const [aware, setAware] = useState<{ report: AwareReport; key: string; prediction: AwarePrediction } | null>(null);
  const [awarePrediction, setAwarePrediction] = useState<AwarePrediction | "">("");
  const [sizeLook, setSizeLook] = useState<{ report: SizeLookReport; key: string; prediction: SizePrediction } | null>(null);
  const [sizePrediction, setSizePrediction] = useState<SizePrediction | "">("");
  const [sizeTest, setSizeTest] = useState<{ report: SizeLookReport; key: string; prediction: PreregOutcome } | null>(null);
  const [sizeTestPrediction, setSizeTestPrediction] = useState<PreregOutcome | "">("");
  const [sizeRun, setSizeRun] = useState<"look" | "test" | "other" | "test10" | "lowtail" | "test7">("look");
  const [lowTail, setLowTail] = useState<{ report: SizeLookReport; key: string; prediction: SizePrediction } | null>(null);
  const [lowTailPrediction, setLowTailPrediction] = useState<SizePrediction | "">("");
  const [size10Test, setSize10Test] = useState<{ report: SizeLookReport; key: string; prediction: PreregOutcome } | null>(null);
  const [size10Prediction, setSize10Prediction] = useState<PreregOutcome | "">("");
  const [lowTailTest, setLowTailTest] = useState<{ report: SizeLookReport; key: string; prediction: PreregOutcome } | null>(null);
  const [lowTailTestPrediction, setLowTailTestPrediction] = useState<PreregOutcome | "">("");
  const [bottomBlocks, setBottomBlocks] = useState<7 | 8 | 9 | 10>(10);
  const [bottomLook, setBottomLook] = useState<{ report: DeferSetsReport; key: string; prediction: BottomPrediction } | null>(null);
  const [bottomPrediction, setBottomPrediction] = useState<BottomPrediction | "">("");
  const [fittedBlocks, setFittedBlocks] = useState<7 | 8 | 9 | 10>(10);
  const [fittedLook, setFittedLook] = useState<{ report: DeferSetsReport; key: string; prediction: BottomPrediction } | null>(null);
  const [fittedPrediction, setFittedPrediction] = useState<BottomPrediction | "">("");
  const [setsRun, setSetsRun] = useState<"bottom" | "fitted">("bottom");
  const [growth, setGrowth] = useState<{ report: GrowthReport; key: string; prediction: GrowthPrediction } | null>(null);
  const [growthPrediction, setGrowthPrediction] = useState<GrowthPrediction | "">("");
  const [growthFixed, setGrowthFixed] = useState(false);
  const [orderId, setOrderId] = useState("size10");
  const [boundPrediction, setBoundPrediction] = useState<BoundPrediction | "">("");
  const [boundPattern, setBoundPattern] = useState<GapPattern>("split");
  const [boundRun, setBoundRun] = useState<{ g: ReturnType<typeof plannedGapBound>; pattern: GapPattern; bounds: PatternBound[]; prediction: BoundPrediction } | null>(null);
  const [powerGap, setPowerGap] = useState(0.1);
  const [powerPrediction, setPowerPrediction] = useState<PowerPrediction | "">("");
  const [powerRun, setPowerRun] = useState<{ rows: HomogeneityPowerRow[]; gap: number; prediction: PowerPrediction } | null>(null);
  const [heteroId, setHeteroId] = useState("own300");
  const [heteroPrediction, setHeteroPrediction] = useState<HeteroPrediction | "">("");
  const [heteroRun, setHeteroRun] = useState<{ id: string; prediction: HeteroPrediction } | null>(null);
  const [windowW, setWindowW] = useState(0);
  const [windowPrediction, setWindowPrediction] = useState<WindowPrediction | "">("");
  const [windowRun, setWindowRun] = useState<{ row: ReturnType<typeof windowLook>; key: string; prediction: WindowPrediction } | null>(null);
  const [orderPrediction, setOrderPrediction] = useState<OrderPrediction | "">("");
  const [orderRun, setOrderRun] = useState<{ row: ReturnType<typeof plannedTestOrder>; key: string; prediction: OrderPrediction } | null>(null);
  const [otherBlocks, setOtherBlocks] = useState<10 | 7>(10);
  const [otherSize, setOtherSize] = useState<{ report: SizeLookReport; key: string; prediction: SizePrediction } | null>(null);
  const [otherPrediction, setOtherPrediction] = useState<SizePrediction | "">("");
  const [deferLook, setDeferLook] = useState<{ report: DeferLookReport; key: string; prediction: DeferPrediction } | null>(null);
  const [deferPrediction, setDeferPrediction] = useState<DeferPrediction | "">("");
  const [improved4, setImproved4] = useState<{ report: BudgetTryReport; key: string; prediction: PreregOutcome } | null>(null);
  const [improved4Prediction, setImproved4Prediction] = useState<PreregOutcome | "">("");
  const [improved3, setImproved3] = useState<{ report: BudgetTryReport; key: string; prediction: PreregOutcome } | null>(null);
  const [improved3Prediction, setImproved3Prediction] = useState<PreregOutcome | "">("");
  const [improved2, setImproved2] = useState<{ report: BudgetTryReport; key: string; prediction: PreregOutcome } | null>(null);
  const [improved2Prediction, setImproved2Prediction] = useState<PreregOutcome | "">("");
  const [ipilot300, setIpilot300] = useState<{ report: BudgetTryReport; key: string } | null>(null);
  const [estimate, setEstimate] = useState<{ report: VariantReport; key: string; prediction: EstimateOutcome } | null>(null);
  const [estimatePrediction, setEstimatePrediction] = useState<EstimateOutcome | "">("");
  const [impCurve, setImpCurve] = useState<{ report: BoundaryReport; key: string; prediction: CurveOutcome } | null>(null);
  const [impCurvePrediction, setImpCurvePrediction] = useState<CurveOutcome | "">("");
  const [curveWhich, setCurveWhich] = useState<"rule" | "improved">("rule");
  const [try3, setTry3] = useState<{ report: VariantReport; key: string; prediction: PreregOutcome } | null>(null);
  const [try3Prediction, setTry3Prediction] = useState<PreregOutcome | "">("");
  const [pilot3, setPilot3] = useState<{ report: VariantReport; key: string } | null>(null);
  const [variantWhich, setVariantWhich] = useState<"pilot" | "try3" | "ipilot" | "improved" | "estimate">("pilot");
  const [improved, setImproved] = useState<{ report: VariantReport; key: string; prediction: PreregOutcome } | null>(null);
  const [improvedPrediction, setImprovedPrediction] = useState<PreregOutcome | "">("");
  const [ipilot, setIpilot] = useState<{ report: VariantReport; key: string } | null>(null);
  const [curve, setCurve] = useState<{ report: BoundaryReport; key: string; prediction: CurveOutcome } | null>(null);
  const [curvePrediction, setCurvePrediction] = useState<CurveOutcome | "">("");
  const [fifth, setFifth] = useState<{ report: PreregisteredReport; key: string; prediction: PreregOutcome } | null>(null);
  const [fifthPrediction, setFifthPrediction] = useState<PreregOutcome | "">("");
  const [tries, setTries] = useState<"none" | "one" | "more" | null>(null);
  const [triesPrediction, setTriesPrediction] = useState<"none" | "one" | "more" | "">("");
  const [seqPrediction, setSeqPrediction] = useState<SeqOutcome | "">("");
  const [seqShown, setSeqShown] = useState<{ report: PreregisteredReport; prediction: SeqOutcome } | null>(null);
  const [bnd, setBnd] = useState<{ report: BoundaryReport; key: string; prediction: BoundaryOutcome } | null>(null);
  const [bndPrediction, setBndPrediction] = useState<BoundaryOutcome | "">("");
  const [rec, setRec] = useState<{ report: ReconsiderReport; key: string; prediction: ReconsiderOutcome } | null>(null);
  const [recPrediction, setRecPrediction] = useState<ReconsiderOutcome | "">("");
  const [recPricePrediction, setRecPricePrediction] = useState<RecPriceOutcome | "">("");
  const [dom, setDom] = useState<{ reports: (PreregisteredReport & { cfg: LeagueInstanceConfig })[]; key: string; prediction: DomainsOutcome } | null>(null);
  const [domPrediction, setDomPrediction] = useState<DomainsOutcome | "">("");
  const [forestPrediction, setForestPrediction] = useState<ForestOutcome | "">("");
  const [forestShown, setForestShown] = useState<ForestOutcome | null>(null);
  const [road, setRoad] = useState<{ report: RoadReport; key: string; prediction: [RoadPriceOutcome, RoadSplitOutcome] } | null>(null);
  const [roadPricePrediction, setRoadPricePrediction] = useState<RoadPriceOutcome | "">("");
  const [roadSplitPrediction, setRoadSplitPrediction] = useState<RoadSplitOutcome | "">("");
  const [recPriceShown, setRecPriceShown] = useState<{ report: ReconsiderReport; prediction: RecPriceOutcome } | null>(null);
  const [ss, setSs] = useState<{ cells: SplitStartCell[]; key: string; prediction: SplitStartOutcome } | null>(null);
  const [ssPrediction, setSsPrediction] = useState<SplitStartOutcome | "">("");
  const [pricePrediction, setPricePrediction] = useState<PriceOutcome | "">("");
  const [priced, setPriced] = useState<{ key: string; prediction: PriceOutcome } | null>(null);
  const SEEDS = Array.from({ length: nSeeds }, (_, i) => i + 1);
  const [prediction, setPrediction] = useState<Clear | "">("");
  const [predicted, setPredicted] = useState<Clear | null>(null);
  const key = JSON.stringify({ cfg, params, pooled, nSeeds });
  const running = jobs.running === "priorcv" || jobs.running === "priorrep" || jobs.running === "priorscreen" || jobs.running === "switchpoint" || jobs.running === "metasweep" || jobs.running === "margin" || jobs.running === "stagnation" || jobs.running === "combined" || jobs.running === "estimate" || jobs.running === "split" || jobs.running === "regime" || jobs.running === "select" || jobs.running === "selectrep" || jobs.running === "selectfallback" || jobs.running === "selectprereg" || jobs.running === "selectpowered" || jobs.running === "selectreplication" || jobs.running === "selectfifth" || jobs.running === "selectbudget" || jobs.running === "selectvariant" || jobs.running === "selectcurve" || jobs.running === "selectsequentialrep" || jobs.running === "selectboundary" || jobs.running === "selectdomains" || jobs.running === "selectroad" || jobs.running === "selectreconsider" || jobs.running === "selectsplit" || jobs.running === "selectcell" || jobs.running === "selectthreeway" || jobs.running === "selectaware" || jobs.running === "selectsize" || jobs.running === "selectdefer";
  const pools = poolConfigs(cfg);
  const sizeKey = cfg.domain === "blocks" ? "blocks" : cfg.domain === "gripper" ? "balls" : "packages";
  const run = () => {
    if (pooled && !prediction) return;
    setError(null);
    const k = key;
    const pred = pooled ? (prediction as Clear) : null;
    jobs.run({ kind: "priorcv", cfg, seeds: SEEDS, params, folds: FOLDS, pooled }).then(
      (r) => {
        if (r.kind !== "priorcv") return;
        setRes({ report: r.report, key: k });
        setPredicted(pred);
      },
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const shown = res && res.key === key ? res.report : null;
  const repKey = JSON.stringify({ cfg, params, feature });
  const repShown = rep && rep.key === repKey ? rep : null;
  const runRep = () => {
    if (repPrediction === "") return;
    setError(null);
    const k = repKey,
      pred = repPrediction;
    const f = feature;
    jobs.run({ kind: "priorrep", cfg, seeds: Array.from({ length: 90 }, (_, i) => i + 1), params, feature: f }).then(
      (r) => r.kind === "priorrep" && setRep({ rows: r.rows, key: k, prediction: pred, feature: f }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const screenKey = screenAll ? JSON.stringify({ cfg, params, all: true }) : repKey;
  const screenShown = screen && screen.key === screenKey ? screen : null;
  const runScreen = () => {
    if (screenPrediction === "") return;
    setError(null);
    const k = screenKey,
      pred = screenPrediction,
      all = screenAll;
    jobs.run({ kind: "priorscreen", cfg, seeds: Array.from({ length: 90 }, (_, i) => i + 1), params, feature: all ? "all" : feature }).then(
      (r) => r.kind === "priorscreen" && setScreen({ rows: r.rows, key: k, prediction: pred, all }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const swShown = sw && sw.key === repKey ? sw : null;
  const runSw = () => {
    if (swPrediction === "") return;
    setError(null);
    const k = repKey,
      pred = swPrediction;
    jobs.run({ kind: "switchpoint", cfg, seeds: Array.from({ length: 90 }, (_, i) => i + 1), params, feature }).then(
      (r) => r.kind === "switchpoint" && setSw({ cells: r.cells, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const msKey = JSON.stringify({ cfg, params });
  const msShown = ms && ms.key === msKey ? ms : null;
  const runMs = () => {
    if (msPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = msPrediction;
    jobs.run({ kind: "metasweep", cfg, seeds: Array.from({ length: 90 }, (_, i) => i + 1), params }).then(
      (r) => r.kind === "metasweep" && setMs({ cells: r.cells, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const mgShown = mg && mg.key === msKey ? mg : null;
  const runMg = () => {
    if (mgPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = mgPrediction;
    jobs.run({ kind: "margin", cfg, seeds: Array.from({ length: 90 }, (_, i) => i + 1), params }).then(
      (r) => r.kind === "margin" && setMg({ cells: r.cells, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const sgShown = sg && sg.key === msKey ? sg : null;
  const runSg = () => {
    if (sgPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = sgPrediction;
    jobs.run({ kind: "stagnation", cfg, seeds: Array.from({ length: 90 }, (_, i) => i + 1), params }).then(
      (r) => r.kind === "stagnation" && setSg({ cells: r.cells, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const cbShown = cb && cb.key === msKey ? cb : null;
  const runCb = () => {
    if (cbPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = cbPrediction;
    jobs.run({ kind: "combined", cfg, seeds: Array.from({ length: 90 }, (_, i) => i + 1), params }).then(
      (r) => r.kind === "combined" && setCb({ cells: r.cells, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const esShown = es && es.key === msKey ? es : null;
  const runEs = () => {
    if (esPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = esPrediction;
    jobs.run({ kind: "estimate", cfg, seeds: Array.from({ length: 90 }, (_, i) => i + 1), params }).then(
      (r) => r.kind === "estimate" && setEs({ cells: r.cells, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const spShown = sp && sp.key === msKey ? sp : null;
  const runSp = () => {
    if (spPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = spPrediction;
    jobs.run({ kind: "split", cfg, seeds: Array.from({ length: 90 }, (_, i) => i + 1), params }).then(
      (r) => r.kind === "split" && setSp({ cells: r.cells, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const rgShown = rg && rg.key === msKey && rg.third === third ? rg : null;
  const runRg = () => {
    if (rgPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = rgPrediction,
      th = third;
    jobs.run({ kind: "regime", cfg, seeds: Array.from({ length: 90 }, (_, i) => i + 1), params, ...(th !== "lmcut" ? { third: th } : {}) }).then(
      (r) => r.kind === "regime" && setRg({ cells: r.cells, key: k, prediction: pred, third: th }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const selShown = sel && sel.key === msKey ? sel : null;
  const runSel = () => {
    if (selPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = selPrediction;
    jobs.run({ kind: "select", cfg, seeds: Array.from({ length: 90 }, (_, i) => i + 1), params }).then(
      (r) => r.kind === "select" && setSel({ cells: r.cells, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const selRepShown = selRep && selRep.key === msKey ? selRep : null;
  const runSelRep = () => {
    if (selRepPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = selRepPrediction;
    jobs.run({ kind: "selectrep", cfg, seeds: Array.from({ length: 90 }, (_, i) => i + 1), params }).then(
      (r) => r.kind === "selectrep" && setSelRep({ cells: r.cells, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const fbShown = fb && fb.key === msKey ? fb : null;
  const runFb = () => {
    if (fbPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = fbPrediction;
    jobs.run({ kind: "selectfallback", cfg, seeds: Array.from({ length: 180 }, (_, i) => i + 1), params }).then(
      (r) => r.kind === "selectfallback" && setFb({ cells: r.cells, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const preShown = pre && pre.key === msKey ? pre : null;
  const powdShown = powd && powd.key === msKey ? powd : null;
  const replShown = repl && repl.key === msKey ? repl : null;
  const bndShown = bnd && bnd.key === msKey ? bnd : null;
  const recShown = rec && rec.key === msKey ? rec : null;
  const domShown = dom && dom.key === msKey ? dom : null;
  const roadShown = road && road.key === msKey ? road : null;
  const runRoad = () => {
    if (roadPricePrediction === "" || roadSplitPrediction === "") return;
    setError(null);
    const k = msKey,
      pred: [RoadPriceOutcome, RoadSplitOutcome] = [roadPricePrediction, roadSplitPrediction];
    jobs.run({ kind: "selectroad", cfg, seeds: Array.from({ length: 420 }, (_, i) => i + 361), params }).then(
      (r) => r.kind === "selectroad" && setRoad({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const goBlock = (attr: string) => document.querySelector(`[${attr}]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const runDom = () => {
    if (domPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = domPrediction;
    jobs.run({ kind: "selectdomains", cfg, seeds: Array.from({ length: 420 }, (_, i) => i + 361), params }).then(
      (r) => r.kind === "selectdomains" && setDom({ reports: r.reports, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runBnd = () => {
    if (bndPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = bndPrediction;
    jobs.run({ kind: "selectboundary", cfg, seeds: Array.from({ length: 420 }, (_, i) => i + 361), params }).then(
      (r) => r.kind === "selectboundary" && setBnd({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runRec = () => {
    if (recPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = recPrediction;
    jobs.run({ kind: "selectreconsider", cfg, seeds: Array.from({ length: 420 }, (_, i) => i + 361), params }).then(
      (r) => r.kind === "selectreconsider" && setRec({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runPowd = () => {
    if (powdPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = powdPrediction;
    jobs.run({ kind: "selectpowered", cfg, seeds: Array.from({ length: 420 }, (_, i) => i + 361), params }).then(
      (r) => r.kind === "selectpowered" && setPowd({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runRepl = () => {
    if (replPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = replPrediction;
    jobs.run({ kind: "selectreplication", cfg, seeds: Array.from({ length: 600 }, (_, i) => i + 781), params }).then(
      (r) => r.kind === "selectreplication" && setRepl({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runBudgetJob = (test: [number, number], done: (r: BudgetTryReport) => void, budget = TRY2_BUDGET, threshold?: number) => {
    setError(null);
    jobs.run({ kind: "selectbudget", cfg, seeds: Array.from({ length: test[1] - test[0] + 1 }, (_, i) => i + test[0]), params, budget, test, threshold }).then(
      (r) => r.kind === "selectbudget" && done(r.report),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runPilot300 = () => {
    const k = msKey;
    setBudgetWhich("pilot");
    runBudgetJob([361, 780], (report) => setPilot300({ report, key: k }));
  };
  const runTry2 = () => {
    if (try2Prediction === "") return;
    const k = msKey,
      pred = try2Prediction;
    setBudgetWhich("try2");
    runBudgetJob(TRY2_TEST, (report) => setTry2({ report, key: k, prediction: pred }));
  };
  const runVariantJob = (test: [number, number], done: (r: VariantReport) => void) => {
    setError(null);
    jobs.run({ kind: "selectvariant", cfg, seeds: Array.from({ length: test[1] - test[0] + 1 }, (_, i) => i + test[0]), params, test }).then(
      (r) => r.kind === "selectvariant" && done(r.report),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runPilot3 = () => {
    const k = msKey;
    setVariantWhich("pilot");
    runVariantJob(FIFTH_TEST, (report) => setPilot3({ report, key: k }));
  };
  const runTry3 = () => {
    if (try3Prediction === "") return;
    const k = msKey,
      pred = try3Prediction;
    setVariantWhich("try3");
    runVariantJob(TRY3_TEST, (report) => setTry3({ report, key: k, prediction: pred }));
  };
  const runIpilot = () => {
    const k = msKey;
    setVariantWhich("ipilot");
    runVariantJob(TRY3_TEST, (report) => setIpilot({ report, key: k }));
  };
  const runImproved = () => {
    if (improvedPrediction === "") return;
    const k = msKey,
      pred = improvedPrediction;
    setVariantWhich("improved");
    runVariantJob(IMPROVED_TEST, (report) => setImproved({ report, key: k, prediction: pred }));
  };
  const runIpilot300 = () => {
    const k = msKey;
    setBudgetWhich("ipilot300");
    runBudgetJob(CURVE_TEST, (report) => setIpilot300({ report, key: k }), IMPROVED2_BUDGET, 6.5);
  };
  const runImproved2 = () => {
    if (improved2Prediction === "") return;
    const k = msKey,
      pred = improved2Prediction;
    setBudgetWhich("improved2");
    runBudgetJob(IMPROVED2_TEST, (report) => setImproved2({ report, key: k, prediction: pred }), IMPROVED2_BUDGET, 6.5);
  };
  const runImproved3 = () => {
    if (improved3Prediction === "") return;
    const k = msKey,
      pred = improved3Prediction;
    setBudgetWhich("improved3");
    runBudgetJob(IMPROVED3_TEST, (report) => setImproved3({ report, key: k, prediction: pred }), IMPROVED2_BUDGET, 6.5);
  };
  const runCell = () => {
    if (cellPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = cellPrediction,
      test = cellWhich === "improved" ? IMPROVED_CURVE_TEST : CURVE_TEST;
    jobs.run({ kind: "selectcell", cfg, seeds: Array.from({ length: test[1] - test[0] + 1 }, (_, i) => i + test[0]), params, test, threshold: cellWhich === "improved" ? 6.5 : undefined }).then(
      (r) => r.kind === "selectcell" && setCellLook({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runThreeWay = () => {
    if (threeWayPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = threeWayPrediction;
    setTwRun(1);
    jobs.run({ kind: "selectthreeway", cfg, seeds: Array.from({ length: THREEWAY_TEST[1] - THREEWAY_TEST[0] + 1 }, (_, i) => i + THREEWAY_TEST[0]), params, budget: THREEWAY_BUDGET, test: THREEWAY_TEST }).then(
      (r) => r.kind === "selectthreeway" && setThreeWay({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runThreeWay2 = () => {
    if (threeWay2Prediction === "") return;
    setError(null);
    const k = msKey,
      pred = threeWay2Prediction;
    setTwRun(2);
    jobs.run({ kind: "selectthreeway", cfg, seeds: Array.from({ length: THREEWAY2_TEST[1] - THREEWAY2_TEST[0] + 1 }, (_, i) => i + THREEWAY2_TEST[0]), params, budget: THREEWAY2_BUDGET, test: THREEWAY2_TEST }).then(
      (r) => r.kind === "selectthreeway" && setThreeWay2({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runThreeWay325 = () => {
    if (threeWay325Prediction === "") return;
    setError(null);
    const k = msKey,
      pred = threeWay325Prediction;
    setTwRun(3);
    jobs.run({ kind: "selectthreeway", cfg, seeds: Array.from({ length: THREEWAY325_TEST[1] - THREEWAY325_TEST[0] + 1 }, (_, i) => i + THREEWAY325_TEST[0]), params, budget: THREEWAY325_BUDGET, test: THREEWAY325_TEST }).then(
      (r) => r.kind === "selectthreeway" && setThreeWay325({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runSize = () => {
    if (sizePrediction === "") return;
    setError(null);
    const k = msKey,
      pred = sizePrediction;
    setSizeRun("look");
    jobs.run({ kind: "selectsize", cfg, seeds: Array.from({ length: SIZE_LOOK_TEST[1] - SIZE_LOOK_TEST[0] + 1 }, (_, i) => i + SIZE_LOOK_TEST[0]), params, test: SIZE_LOOK_TEST }).then(
      (r) => r.kind === "selectsize" && setSizeLook({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runSizeTest = () => {
    if (sizeTestPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = sizeTestPrediction;
    setSizeRun("test");
    jobs.run({ kind: "selectsize", cfg, seeds: Array.from({ length: SIZE_TEST[1] - SIZE_TEST[0] + 1 }, (_, i) => i + SIZE_TEST[0]), params, test: SIZE_TEST, budgets: [SIZE_TEST_BUDGET] }).then(
      (r) => r.kind === "selectsize" && setSizeTest({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runOtherSize = () => {
    if (otherPrediction === "") return;
    setError(null);
    const k = `${msKey}|${otherBlocks}`,
      pred = otherPrediction,
      test = otherBlocks === 10 ? SIZE10_TEST : SIZE7_TEST;
    setSizeRun("other");
    jobs.run({ kind: "selectsize", cfg, seeds: Array.from({ length: test[1] - test[0] + 1 }, (_, i) => i + test[0]), params, test, blocks: otherBlocks }).then(
      (r) => r.kind === "selectsize" && setOtherSize({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runSize10Test = () => {
    if (size10Prediction === "") return;
    setError(null);
    const k = msKey,
      pred = size10Prediction;
    setSizeRun("test10");
    jobs.run({ kind: "selectsize", cfg, seeds: Array.from({ length: SIZE10_PLANNED[1] - SIZE10_PLANNED[0] + 1 }, (_, i) => i + SIZE10_PLANNED[0]), params, test: SIZE10_PLANNED, budgets: [SIZE10_TEST_BUDGET], blocks: 10 }).then(
      (r) => r.kind === "selectsize" && setSize10Test({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runLowTailTest = () => {
    if (lowTailTestPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = lowTailTestPrediction;
    setSizeRun("test7");
    jobs.run({ kind: "selectsize", cfg, seeds: Array.from({ length: LOWTAIL_PLANNED[1] - LOWTAIL_PLANNED[0] + 1 }, (_, i) => i + LOWTAIL_PLANNED[0]), params, test: LOWTAIL_PLANNED, budgets: [LOWTAIL_TEST_BUDGET], blocks: 7, defer: LOWTAIL_DEFER }).then(
      (r) => r.kind === "selectsize" && setLowTailTest({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runBottom = () => {
    if (bottomPrediction === "") return;
    setError(null);
    const k = `${msKey}|${bottomBlocks}`,
      pred = bottomPrediction;
    setSetsRun("bottom");
    jobs.run({ kind: "selectsets", cfg, seeds: Array.from({ length: BOTTOM_LOOK_TEST[1] - BOTTOM_LOOK_TEST[0] + 1 }, (_, i) => i + BOTTOM_LOOK_TEST[0]), params, test: BOTTOM_LOOK_TEST, blocks: bottomBlocks }).then(
      (r) => r.kind === "selectsets" && setBottomLook({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runFitted = () => {
    if (fittedPrediction === "") return;
    setError(null);
    const k = `${msKey}|${fittedBlocks}`,
      pred = fittedPrediction;
    setSetsRun("fitted");
    jobs.run({ kind: "selectsets", cfg, seeds: Array.from({ length: FITTED_LOOK_TEST[1] - FITTED_LOOK_TEST[0] + 1 }, (_, i) => i + FITTED_LOOK_TEST[0]), params, test: FITTED_LOOK_TEST, blocks: fittedBlocks, rule: "fitted" }).then(
      (r) => r.kind === "selectsets" && setFittedLook({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const windowSeeds: [number, number] = [WINDOW_START + WINDOW_SIZE * windowW, WINDOW_START + WINDOW_SIZE * (windowW + 1) - 1];
  const runPower = () => {
    if (powerPrediction === "") return;
    setError(null);
    const gap = powerGap,
      pred = powerPrediction,
      { sizes, base } = agreeInputs(RUNS_ROWS);
    jobs.run({ kind: "heteropower", seeds: [], sizes, base, gaps: [gap], sims: POWER_SIMS, seed: POWER_SEED }).then(
      (r) => r.kind === "heteropower" && setPowerRun({ rows: r.rows, gap, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runWindow = () => {
    if (windowPrediction === "") return;
    setError(null);
    const k = `${msKey}|${windowW}`,
      pred = windowPrediction,
      w = windowW;
    jobs.run({ kind: "selectwindow", cfg, seeds: Array.from({ length: WINDOW_SIZE }, (_, i) => i + WINDOW_START + WINDOW_SIZE * w), params, w }).then(
      (r) => r.kind === "selectwindow" && setWindowRun({ row: r.row, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runOrder = () => {
    if (orderPrediction === "") return;
    setError(null);
    const k = `${msKey}|${orderId}`,
      pred = orderPrediction,
      x = ORDER_TESTS[orderId];
    jobs.run({ kind: "selectorder", cfg, seeds: Array.from({ length: x.test[1] - x.test[0] + 1 }, (_, i) => i + x.test[0]), params, id: orderId }).then(
      (r) => r.kind === "selectorder" && setOrderRun({ row: r.row, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const growthTest = growthFixed ? FIXED_RULE_TEST : GROWTH_TEST;
  const runGrowth = () => {
    if (growthPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = growthPrediction;
    const test = growthFixed ? FIXED_RULE_TEST : GROWTH_TEST,
      fixed = growthFixed;
    jobs.run({ kind: "selectgrowth", cfg, seeds: Array.from({ length: test[1] - test[0] + 1 }, (_, i) => i + test[0]), params, test, trains: GROWTH_TRAINS, fixed }).then(
      (r) => r.kind === "selectgrowth" && setGrowth({ report: r.report, key: `${k}|${fixed}`, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runLowTail = () => {
    if (lowTailPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = lowTailPrediction;
    setSizeRun("lowtail");
    jobs.run({ kind: "selectsize", cfg, seeds: Array.from({ length: LOWTAIL_TEST[1] - LOWTAIL_TEST[0] + 1 }, (_, i) => i + LOWTAIL_TEST[0]), params, test: LOWTAIL_TEST, blocks: 7, defer: LOWTAIL_DEFER }).then(
      (r) => r.kind === "selectsize" && setLowTail({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runDefer = () => {
    if (deferPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = deferPrediction;
    jobs.run({ kind: "selectdefer", cfg, seeds: Array.from({ length: DEFER_LOOK_TEST[1] - DEFER_LOOK_TEST[0] + 1 }, (_, i) => i + DEFER_LOOK_TEST[0]), params, test: DEFER_LOOK_TEST }).then(
      (r) => r.kind === "selectdefer" && setDeferLook({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runAware = () => {
    if (awarePrediction === "") return;
    setError(null);
    const k = msKey,
      pred = awarePrediction;
    jobs.run({ kind: "selectaware", cfg, seeds: Array.from({ length: AWARE_TEST[1] - AWARE_TEST[0] + 1 }, (_, i) => i + AWARE_TEST[0]), params, test: AWARE_TEST }).then(
      (r) => r.kind === "selectaware" && setAware({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runImproved4 = () => {
    if (improved4Prediction === "") return;
    const k = msKey,
      pred = improved4Prediction;
    setBudgetWhich("improved4");
    runBudgetJob(IMPROVED4_TEST, (report) => setImproved4({ report, key: k, prediction: pred }), IMPROVED4_BUDGET, 6.5);
  };
  const runEstimate = () => {
    if (estimatePrediction === "") return;
    const k = msKey,
      pred = estimatePrediction;
    setVariantWhich("estimate");
    runVariantJob(ESTIMATE_TEST, (report) => setEstimate({ report, key: k, prediction: pred }));
  };
  const runImpCurve = () => {
    if (impCurvePrediction === "") return;
    setError(null);
    const k = msKey,
      pred = impCurvePrediction;
    setCurveWhich("improved");
    jobs.run({ kind: "selectcurve", cfg, seeds: Array.from({ length: IMPROVED_CURVE_TEST[1] - IMPROVED_CURVE_TEST[0] + 1 }, (_, i) => i + IMPROVED_CURVE_TEST[0]), params, test: IMPROVED_CURVE_TEST, threshold: 6.5 }).then(
      (r) => r.kind === "selectcurve" && setImpCurve({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runCurve = () => {
    if (curvePrediction === "") return;
    setError(null);
    const k = msKey,
      pred = curvePrediction;
    setCurveWhich("rule");
    jobs.run({ kind: "selectcurve", cfg, seeds: Array.from({ length: CURVE_TEST[1] - CURVE_TEST[0] + 1 }, (_, i) => i + CURVE_TEST[0]), params }).then(
      (r) => r.kind === "selectcurve" && setCurve({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runFifth = () => {
    if (fifthPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = fifthPrediction;
    jobs.run({ kind: "selectfifth", cfg, seeds: Array.from({ length: FIFTH_TEST[1] - FIFTH_TEST[0] + 1 }, (_, i) => i + FIFTH_TEST[0]), params }).then(
      (r) => r.kind === "selectfifth" && setFifth({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runSeqRep = () => {
    if (seqRepPrediction === "") return;
    const nr = nextReplication(ALL_THREE, shrinkA);
    if (!nr) return;
    setError(null);
    const k = msKey,
      pred = seqRepPrediction,
      a = shrinkA;
    jobs.run({ kind: "selectsequentialrep", cfg, seeds: [], params, p1: nr.p1, maxDecisive: nr.maxDecisive }).then(
      (r) => r.kind === "selectsequentialrep" && setSeqRep({ report: r.report, key: k, prediction: pred, a, p1: nr.p1 }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const runPre = () => {
    if (prePrediction === "") return;
    setError(null);
    const k = msKey,
      pred = prePrediction;
    jobs.run({ kind: "selectprereg", cfg, seeds: Array.from({ length: 180 }, (_, i) => i + 181), params }).then(
      (r) => r.kind === "selectprereg" && setPre({ report: r.report, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const ssShown = ss && ss.key === msKey ? ss : null;
  const runSs = () => {
    if (ssPrediction === "") return;
    setError(null);
    const k = msKey,
      pred = ssPrediction;
    jobs.run({ kind: "selectsplit", cfg, seeds: Array.from({ length: 180 }, (_, i) => i + 1), params }).then(
      (r) => r.kind === "selectsplit" && setSs({ cells: r.cells, key: k, prediction: pred }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const featureName: Record<PriorFeature, string> = {
    "ff-gc": t("h_FF / goal count at the start", "起点 h_FF / 目标计数"),
    "lmcut-ff": t("LM-cut / h_FF at the start", "起点 LM-cut / h_FF"),
    ff: t("h_FF at the start", "起点 h_FF"),
    gc: t("the goal count at the start", "起点目标计数"),
    gap: t("(h_FF − LM-cut) / goal count at the start", "起点 (h_FF − LM-cut) / 目标计数"),
  };
  const memberName = { gc: t("goal-count", "目标计数"), ff: "h_FF", lmcut: "LM-cut" };
  const name: Record<PriorKind, string> = { global: t("one prior for every instance", "所有实例一个先验"), conditional: t("a prior per feature bin", "每个特征区间一个先验"), pooled: t("per bin, pooled with neighbouring sizes", "每个区间，合并相邻规模") };
  const pm = (x: { mean: number; half: number } | null) => (x === null ? "—" : `${x.mean > 0 ? "+" : ""}${round(x.mean, 1)} ± ${Number.isFinite(x.half) ? round(x.half, 1) : "∞"}`);
  const clear = shown && shown.pooledTable ? clearOf(shown) : null;
  const clearBoot = shown && shown.pooledTable ? clearOf(shown, "bootstrap") : null;
  const shownSeeds = shown ? shown.rows.length : nSeeds;
  const clearName = (c: Clear) => ({ conditional: t("only the per-bin prior", "只有分区间先验"), pooled: t("only the pooled prior", "只有合并先验"), both: t("both", "两者都是"), neither: t("neither", "都不是") })[c];
  const binText = (tb: PriorTable) =>
    tb.priors
      .map((pr, i) => {
        const lo = i === 0 ? "" : `> ${round(tb.thresholds[i - 1], 2)}`;
        const hi = i < tb.thresholds.length ? `≤ ${round(tb.thresholds[i], 2)}` : "";
        const ci = tb.ci?.[i];
        return `[${[lo, hi].filter(Boolean).join(", ") || "all"}; n = ${tb.counts[i]}] ${MEMBERS.map((m) => `${memberName[m]} ${round(pr[m], 1)}${ci ? ` ± ${round(ci[m], 1)}` : ""}`).join(" · ")}`;
      })
      .join("   ");
  return (
    <div className="space-y-2 border-t border-line pt-3" data-priorcv>
      <p className="max-w-3xl text-xs text-muted">
        {t(
          "E's prior is one average over all training instances. Would a prior that depends on the instance do better? The feature is h_FF(start) divided by the goal count at the start: how much more work the relaxed plan sees than the goals alone suggest. Training instances are split into three bins by this feature (terciles), and each bin gets its own prior (a bin with fewer than 3 instances falls back to the global one). Both priors are scored by 5-fold cross-validation on seeds 1–30 (or 1–90): each instance is run with priors learned only on the other four folds.",
          "E 的先验是所有训练实例上的一个平均值。依赖实例的先验会不会更好？特征是起点处 h_FF 除以目标计数：松弛规划比单看目标多看出多少工作。训练实例按这个特征分成三个区间（三分位数），每个区间有自己的先验（实例少于 3 个的区间退回全局先验）。两种先验都在种子 1–30（或 1–90）上用 5 折交叉验证打分：每个实例只用在其他四折上学到的先验运行。",
        )}
      </p>
      <label className="flex items-center gap-2 font-mono text-[11px] text-muted">
        {t("Seeds", "种子")}
        <select className={selectClass} value={nSeeds} onChange={(e) => setNSeeds(Number(e.target.value))} aria-label={t("Prior seeds", "先验种子数")}>
          {SEED_COUNTS.map((n) => (
            <option key={n} value={n}>
              {t(`1–${n}`, `1–${n}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-1 font-mono text-[11px] text-muted">
        <input type="checkbox" checked={pooled} onChange={(e) => setPooled(e.target.checked)} aria-label={t("Pool neighbouring sizes", "合并相邻规模")} />
        {t(
          `also pool ${POOL_SEEDS.length} instances each of ${pools.map((c) => `${c[sizeKey]} ${sizeKey}`).join(" and ")} into each training fold (never test instances)`,
          `并在每个训练折中加入 ${pools.map((c) => `${c[sizeKey]} ${sizeKey === "blocks" ? "块积木 (blocks)" : sizeKey === "balls" ? "个球 (balls)" : "个包裹 (packages)"}`).join(" 和 ")} 各 ${POOL_SEEDS.length} 个实例（从不是测试实例）`,
        )}
      </label>
      {pooled && (
        <div className="space-y-1 border border-line bg-surface/70 p-3 text-[12.5px]">
          <p className="text-xs text-muted">
            {t(
              "Pooling gives each bin about twice as many instances to learn from, if budgets per unit of h transfer across sizes, which is an assumption, not a fact. Each mean now comes with a 95% interval (normal approximation, mean ± 1.96·s/√n), and each prior is compared with the global one instance by instance: the interval on that paired difference says whether the gap is distinguishable from zero at this sample size.",
              "合并让每个区间可学习的实例大约翻倍——前提是每单位 h 的预算能在规模间迁移，这是假设而不是事实。现在每个平均值都带有 95% 区间（正态近似，均值 ± 1.96·s/√n），并且每个先验都与全局先验逐个实例比较：这个配对差值的区间说明在这个样本量下差距是否能与零区分。",
            )}
          </p>
          <label className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
            <span>{t("Which prior will differ from the global one clearly (95% interval on the difference excludes 0)?", "哪个先验与全局先验的差异会是明确的（差值的 95% 区间不含 0）？")}</span>
            <select className={selectClass} value={prediction} onChange={(e) => setPrediction(e.target.value as Clear)} aria-label={t("Pooled prior prediction", "合并先验预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="conditional">{t("only the per-bin prior", "只有分区间先验")}</option>
              <option value="pooled">{t("only the pooled prior", "只有合并先验")}</option>
              <option value="both">{t("both", "两者都是")}</option>
              <option value="neither">{t("neither", "都不是")}</option>
            </select>
          </label>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button className={buttonClass} onClick={run} disabled={running || (pooled && !prediction)}>
          {running ? t("Running…", "运行中…") : pooled ? t("▶ Cross-validate three priors (5 folds)", "▶ 交叉验证三种先验（5 折）") : t("▶ Cross-validate the two priors (5 folds)", "▶ 交叉验证两种先验（5 折）")}
        </button>
        {running && (
          <button className={buttonClass} onClick={jobs.cancel}>
            {t("■ Stop", "■ 停止")}
          </button>
        )}
        {running && jobs.progress && (
          <span className="font-mono text-[11px] text-muted" aria-live="polite">
            {jobs.progress.done} / {jobs.progress.total}
          </span>
        )}
      </div>
      {error && <p className="text-err">{error}</p>}
      {shown && (
        <div className="space-y-2" data-priorcv-result>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Priors cross-validated", "交叉验证的先验")}>
              <thead>
                <tr className="border-b border-line text-left text-muted">
                  <th className="px-2 py-1 font-normal">{t("prior", "先验")}</th>
                  <th className="px-2 py-1 font-normal">{t("solved", "解出")}</th>
                  <th className="px-2 py-1 font-normal">{shown.pooledTable ? t(`mean budget ± 95% (${shown.common} solved by all three)`, `平均预算 ± 95%（${shown.common} 个三者都解出）`) : t(`mean budget ± 95% (${shown.common} solved by both)`, `平均预算 ± 95%（${shown.common} 个两者都解出）`)}</th>
                  <th className="px-2 py-1 font-normal">{t("minus global, paired ± 95%", "减去全局，配对 ± 95%")}</th>
                  <th className="px-2 py-1 font-normal">{t("bootstrap 95% (2,000 resamples)", "自助法 95%（2,000 次重抽样）")}</th>
                </tr>
              </thead>
              <tbody>
                {shown.summary.map((s) => (
                  <tr key={s.prior} className="border-b border-line/40" data-priorcv-row={s.prior} data-mean={s.meanCommon === null ? "" : round(s.meanCommon, 1)} data-solved={s.solved} data-diff={s.diff ? `${round(s.diff.mean, 1)}±${round(s.diff.half, 1)}` : ""} data-boot={s.boot ? `${round(s.boot.lo, 1)}..${round(s.boot.hi, 1)}` : ""}>
                    <td className="px-2 py-0.5">{name[s.prior]}</td>
                    <td className="px-2 py-0.5">
                      {s.solved} / {shownSeeds}
                    </td>
                    <td className="px-2 py-0.5">{s.meanCommon === null ? "—" : `${round(s.meanCommon, 1)} ± ${s.half === null || !Number.isFinite(s.half) ? "∞" : round(s.half, 1)}`}</td>
                    <td className="px-2 py-0.5">{pm(s.diff)}</td>
                    <td className="px-2 py-0.5">{s.boot ? `[${round(s.boot.lo, 1)}, ${round(s.boot.hi, 1)}]` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="font-mono text-[11px] text-muted" data-priorcv-counts>
            {t(
              `Per instance (both solved): the per-bin prior spent less on ${shown.better}, more on ${shown.worse}, the same on ${shown.common - shown.better - shown.worse}.`,
              `逐个实例（两者都解出）：分区间先验花得更少的有 ${shown.better} 个，更多的有 ${shown.worse} 个，相同的有 ${shown.common - shown.better - shown.worse} 个。`,
            )}
          </p>
          {clear && predicted && (
            <p className={predicted === clear ? "text-solution" : "text-warn"} data-priorcv-verdict={clear}>
              {t(
                `Clear at 95% (normal interval): ${clearName(clear)}${predicted === clear ? " — as you predicted." : " — not what you predicted."} By the bootstrap: ${clearName(clearBoot!)}.${clearBoot !== clear ? " The two methods disagree: the normal interval assumes the mean is roughly bell-shaped, the bootstrap only resamples the differences we saw, and with skewed differences near the edge of significance they can fall on opposite sides of 0. Treat such a result as borderline, not as a finding." : ""} An interval that contains 0 does not show the priors are equal; it shows that ${shownSeeds} instances cannot tell them apart. With more seeds an interval narrows, and the estimate can also move: a large early effect that shrinks with more data is a common sign of noise. Pooling narrows most per-bin intervals (more instances per bin) but can widen some where the sizes disagree: then the bin’s prior averages different things.`,
                `95% 下明确的（正态区间）：${clearName(clear)}${predicted === clear ? "——与你的预测一致。" : "——与你的预测不同。"}按自助法 (bootstrap)：${clearName(clearBoot!)}。${clearBoot !== clear ? "两种方法不一致：正态区间假设均值大致呈钟形，自助法只对观察到的差值重抽样；当差值偏斜且接近显著性边缘时，它们可能落在 0 的两侧。应把这样的结果视为临界，而不是发现。" : ""}包含 0 的区间并不说明两个先验相同，只说明 ${shownSeeds} 个实例无法区分它们。种子更多时区间会变窄，估计值也可能移动：早期的大效应随数据增多而缩小，常常是噪声的迹象。合并会让多数区间的区间估计变窄（每个区间实例更多），但在规模之间不一致的区间可能变宽：那时该区间的先验是不同事物的平均。`,
              )}
            </p>
          )}
          <p className="font-mono text-[11px] text-muted" data-priorcv-bins>
            {t(`Bins learned on all ${shownSeeds}, mean ± 95% (for reading only, never used to score): `, `在全部 ${shownSeeds} 个实例上学到的区间，均值 ± 95%（只供阅读，从不用于打分）：`)}
            {binText(shown.fullTable)}
          </p>
          {shown.pooledTable && (
            <p className="font-mono text-[11px] text-muted" data-priorcv-pooled-bins>
              {t(`Pooled with ${shown.poolSize} instances of the neighbouring sizes: `, `合并相邻规模的 ${shown.poolSize} 个实例后：`)}
              {binText(shown.pooledTable)}
            </p>
          )}
          <p className="max-w-3xl text-xs text-muted">
            {t(
              "Thirty instances split three ways leave about eight per bin to learn from, so a per-bin prior is noisier than a global one. If it wins, check whether it wins on most instances or through a few large differences, and whether it loses an instance the global prior solved: a lower mean on the instances both solved can hide a failure.",
              "三十个实例分成三份，每个区间只剩大约八个可学习，所以分区间先验比全局先验更嘈杂。如果它赢了，看看它是在多数实例上赢，还是靠少数大差异赢，以及它是否丢掉了全局先验能解出的实例：两者都解出的实例上平均值更低，可能掩盖了一次失败。",
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <button className={buttonClass} onClick={() => download(`prior-cv-${cfg.domain}-${shownSeeds}.csv`, toCSV(shown.rows.map((r) => ({ seed: r.seed, fold: r.fold, feature: round(r.feature, 3), bin: r.bin, globalSolved: r.global.solved, globalSpent: round(r.global.total, 1), conditionalSolved: r.conditional.solved, conditionalSpent: round(r.conditional.total, 1), pooledSolved: r.pooled?.solved ?? "", pooledSpent: r.pooled ? round(r.pooled.total, 1) : "" }))), "text/csv")}>
              {t("Export CSV", "导出 CSV")}
            </button>
            <button
              className={buttonClass}
              onClick={() =>
                lab.save(
                  `Meta-reasoning · global vs per-bin prior · ${cfg.domain}`,
                  { experiment: "prior-cv", cfg, params, folds: FOLDS, pooled: !!shown.pooledTable, seeds: shownSeeds },
                  shown.summary.map((s) => `${s.prior}: ${s.solved}/${shownSeeds} solved, mean ${s.meanCommon === null ? "—" : round(s.meanCommon, 1)}${s.diff ? `, minus global ${pm(s.diff)}` : ""}${s.boot ? `, bootstrap [${round(s.boot.lo, 1)}, ${round(s.boot.hi, 1)}]` : ""}`).join("; ") + `; per-bin better on ${shown.better}, worse on ${shown.worse}.`,
                  shown.rows.map((r) => ({ seed: r.seed, fold: r.fold, feature: round(r.feature, 3), bin: r.bin, globalSolved: r.global.solved, globalSpent: round(r.global.total, 1), conditionalSolved: r.conditional.solved, conditionalSpent: round(r.conditional.total, 1), pooledSolved: r.pooled?.solved ?? "", pooledSpent: r.pooled ? round(r.pooled.total, 1) : "" })),
                )
              }
            >
              {t("Save to notebook", "保存到笔记本")}
            </button>
          </div>
        </div>
      )}
      <div className="space-y-2 border border-line bg-surface/70 p-3" data-priorrep>
        <p className="text-xs text-muted">
          {t(
            "Replication: one comparison that comes out clear among several tried is weak evidence; it may be the one that got lucky. Run the same 5-fold comparison (global against per-bin prior, no pooling) on seeds 1–90, on fresh seeds 91–180 of the same domain, and on seeds 1–90 of the two other league domains. A cell counts as clear when both the normal and the bootstrap interval on the paired difference exclude 0.",
            "复现：在试过的多次比较中只有一次明确，这是弱证据；它可能只是碰巧。在种子 1–90、同一领域的新种子 91–180，以及另外两个联赛领域的种子 1–90 上运行同样的 5 折比较（全局先验对分区间先验，不合并）。当配对差值的正态区间和自助法区间都不含 0 时，该格计为明确。",
          )}
        </p>
        <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
          <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Feature", "特征")}</span>
          <select
            className={`${selectClass} max-w-full`}
            value={feature}
            onChange={(e) => {
              setFeature(e.target.value as PriorFeature);
              setRepPrediction("");
            }}
            aria-label={t("Prior feature", "先验特征")}
          >
            <option value="ff-gc">{t("h_FF / goal count at the start (the original)", "起点 h_FF / 目标计数（原始）")}</option>
            <option value="lmcut-ff">{t("LM-cut / h_FF at the start (fixed in advance)", "起点 LM-cut / h_FF（事先固定）")}</option>
            <option value="ff">{t("h_FF at the start (passed the screen on the towers)", "起点 h_FF（在积木塔上通过筛查）")}</option>
            <option value="gc">{t("goal count at the start", "起点目标计数")}</option>
            <option value="gap">{t("(h_FF − LM-cut) / goal count at the start", "起点 (h_FF − LM-cut) / 目标计数")}</option>
          </select>
        </label>
        {feature !== "ff-gc" && feature !== "lmcut-ff" && (
          <p className="text-[11px] text-muted" data-priorrep-plan>
            {t(
              `Fixed before running, and not changed after: the bins are terciles of ${featureName[feature]}, with everything else as for the original feature. No result was found with this feature first, so all four runs are tests, including seeds 1–90. Screen it first: a feature that changes no first search in a domain will almost certainly make the same choices there.`,
              `运行前固定、之后不再更改：区间是 ${featureName[feature]} 的三分位数，其余一切与原始特征相同。这个特征事先没有得出任何结果，所以四次运行都是检验，包括种子 1–90。先筛查：在某个领域中不改变任何第一个搜索的特征，几乎肯定会在那里做出相同的选择。`,
            )}
          </p>
        )}
        {feature === "lmcut-ff" && (
          <p className="text-[11px] text-muted" data-priorrep-plan>
            {t(
              "Fixed before running, and not changed after: the bins are terciles of LM-cut(start) / h_FF(start), how much of the relaxed-plan length the admissible LM-cut bound confirms. Everything else (budget, costs, folds, bins, the clear rule) is the same as for the original feature. No result was found with this feature first, so all four runs are tests, including seeds 1–90.",
              "运行前固定、之后不再更改：区间是 LM-cut(起点) / h_FF(起点) 的三分位数，即可采纳的 LM-cut 下界确认了松弛计划长度的多少。其余一切（预算、代价、折数、区间、明确规则）都与原始特征相同。这个特征事先没有得出任何结果，所以四次运行都是检验，包括种子 1–90。",
            )}
          </p>
        )}
        <div className="space-y-2 border-l border-line pl-3" data-priorscreen>
          <p className="text-[11px] text-muted">
            {t(
              "Screen first (cheap): the learned controller starts with the search whose h(start) × prior is smallest, and later compares best h × prior. On seeds 1–90 of each domain, run each search alone once (the measurements the priors are learned from), learn the global and per-bin priors on the same 5 folds as the cross-validation, and count the test instances whose first search would differ. No learned controller is run.",
              "先筛查（便宜）：学习型控制器从 h(起点) × 先验最小的搜索开始，之后比较最佳 h × 先验。在每个领域的种子 1–90 上，每个搜索单独运行一次（学习先验所用的测量），在与交叉验证相同的 5 折上学习全局先验和分区间先验，并统计第一个搜索会不同的测试实例数。不运行学习型控制器。",
            )}
          </p>
          <label className="flex flex-wrap items-center gap-2 text-[12.5px]">
            <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
            <span>
              {screenAll
                ? t("Of the 15 feature–domain pairs (5 features × 3 domains), in how many will the per-bin prior change the first search on at least one instance?", "15 个特征–领域组合（5 个特征 × 3 个领域）中，有几个组合的分区间先验会在至少一个实例上改变第一个搜索？")
                : t("In how many of the three domains will the per-bin prior change the first search on at least one instance?", "在三个领域中，有几个领域的分区间先验会在至少一个实例上改变第一个搜索？")}
            </span>
            <select className={selectClass} value={screenPrediction} onChange={(e) => setScreenPrediction(e.target.value === "" ? "" : Number(e.target.value))} aria-label={t("Screen prediction", "筛查预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              {(screenAll ? Array.from({ length: 16 }, (_, i) => i) : [0, 1, 2, 3]).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-[12.5px]">
            <input
              type="checkbox"
              checked={screenAll}
              onChange={(e) => {
                setScreenAll(e.target.checked);
                setScreenPrediction("");
              }}
            />
            {t("Screen all five features (the searches are measured once per domain and shared)", "筛查全部五个特征（每个领域的搜索只测量一次并共享）")}
          </label>
          <button className={buttonClass} onClick={runScreen} disabled={running || screenPrediction === ""}>
            {jobs.running === "priorscreen" ? t("Running…", "运行中…") : t("▶ Screen (3 × 90 seeds, searches alone)", "▶ 筛查（3 × 90 个种子，单独搜索）")}
          </button>
          {screenShown && (() => {
            const pass = screenShown.rows.filter((r) => r.changedStart > 0).length;
            // with all features the searches are measured once per domain
            const runs = screenShown.all ? 3 * screenShown.rows[0].screenRuns : screenShown.rows.reduce((a, r) => a + r.screenRuns, 0);
            const passing = screenShown.rows.filter((r) => r.changedStart > 0);
            const off = screenShown.rows.find((r) => r.changedStartNoFolds !== r.changedStart);
            return (
              <div className="space-y-2" data-priorscreen-result>
                <p className={pass === screenShown.prediction ? "text-solution" : "text-warn"} data-priorscreen-verdict={pass}>
                  {t(
                    `The per-bin prior changes the first search in ${pass} of ${screenShown.rows.length} ${screenShown.all ? "feature–domain pairs" : "domains"}${pass === screenShown.prediction ? " — as you predicted." : " — not what you predicted."}${screenShown.all ? ` Passing: ${passing.length ? passing.map((r) => `${r.feature} on ${r.cfg.domain} (${r.changedStart})`).join(", ") : "none"}. On the robot and road no feature changes a single first search: there one search is so much cheaper per unit of h that no bin's budgets reverse the order, so a per-bin prior there needs a different kind of prior, not a different feature.` : ""} Where it changes no first search, the two priors can still differ in later switches (the bins' budgets are not multiples of the global ones), but in every replication cell we ran so far, zero changed starts went with identical choices on every instance, and the one cell with changed starts (h_FF / goal count on the towers: 6) was the one with 6 instances that spent less. The screen ran ${runs.toLocaleString()} searches; the replication runs ${screenShown.rows[0].replicationRuns.toLocaleString()}.${off ? ` Folds matter: with one table learned on all 90 seeds, ${off.cfg.domain} would show ${off.changedStartNoFolds} changed starts against ${off.changedStart} with folds.` : ""}`,
                    `分区间先验在 ${screenShown.rows.length} 个${screenShown.all ? "特征–领域组合" : "领域"}中的 ${pass} 个改变了第一个搜索${pass === screenShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}${screenShown.all ? `通过的：${passing.length ? passing.map((r) => `${r.cfg.domain} 上的 ${r.feature}（${r.changedStart}）`).join("，") : "无"}。在机器人和道路上，没有任何特征改变哪怕一个第一个搜索：那里某个搜索每单位 h 便宜得多，任何区间的预算都不会颠倒顺序，所以那里的分区间先验需要另一种先验，而不是另一个特征。` : ""}在不改变第一个搜索的地方，两个先验之后的切换仍可能不同（各区间的预算不是全局预算的倍数），但在我们目前运行过的每个复现格中，起点零改变都对应每个实例上完全相同的选择；唯一有起点改变的格（积木塔上的 h_FF / 目标计数：6 个）正是有 6 个实例花费更少的那一格。筛查运行了 ${runs.toLocaleString()} 次搜索；复现要运行 ${screenShown.rows[0].replicationRuns.toLocaleString()} 次。${off ? `分折很重要：若用全部 90 个种子学一张表，${off.cfg.domain} 会显示 ${off.changedStartNoFolds} 个起点改变，而分折时为 ${off.changedStart} 个。` : ""}`,
                  )}
                </p>
                <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Feature screen", "特征筛查")}>
                  <thead>
                    <tr className="border-b border-line text-left text-muted">
                      <th className="px-2 py-1 font-normal">{t("domain", "领域")}</th>
                      {screenShown.all && <th className="px-2 py-1 font-normal">{t("feature", "特征")}</th>}
                      <th className="px-2 py-1 font-normal">{t("distinct feature values", "不同特征值")}</th>
                      <th className="px-2 py-1 font-normal">{t("first search changed (folds)", "第一个搜索改变（分折）")}</th>
                      <th className="px-2 py-1 font-normal">{t("without folds", "不分折")}</th>
                      <th className="px-2 py-1 font-normal">{t("verdict", "结论")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {screenShown.rows.map((r) => (
                      <tr key={`${r.cfg.domain}-${r.feature}`} className="border-b border-line/40" data-priorscreen-row={screenShown.all ? `${r.cfg.domain}-${r.feature}` : r.cfg.domain} data-changed={r.changedStart} data-verdict={r.verdict}>
                        <td className="px-2 py-0.5">{r.cfg.domain}</td>
                        {screenShown.all && <td className="px-2 py-0.5">{r.feature}</td>}
                        <td className="px-2 py-0.5">{r.distinct}</td>
                        <td className="px-2 py-0.5">{r.changedStart}</td>
                        <td className="px-2 py-0.5">{r.changedStartNoFolds}</td>
                        <td className="px-2 py-0.5">{r.verdict === "cannot-change" ? t("cannot change any choice", "不可能改变任何选择") : r.verdict === "switches-only" ? t("same first search; switches only", "第一个搜索相同；仅切换可能不同") : t("changes first searches", "改变第一个搜索")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </div>
        <label className="flex flex-wrap items-center gap-2 text-[12.5px]">
          <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
          <span>
            {feature !== "ff-gc"
              ? t("Of the four runs (seeds 1–90, fresh seeds and two other domains), how many will show a clear difference?", "四次运行（种子 1–90、新种子和两个其他领域）中，有几次会显示明确的差异？")
              : t("Of the three replications (fresh seeds and two other domains), how many will show a clear difference?", "三次复现（新种子和两个其他领域）中，有几次会显示明确的差异？")}
          </span>
          <select className={selectClass} value={repPrediction} onChange={(e) => setRepPrediction(e.target.value === "" ? "" : Number(e.target.value))} aria-label={t("Replication prediction", "复现预测")}>
            <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
            {(feature !== "ff-gc" ? [0, 1, 2, 3, 4] : [0, 1, 2, 3]).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <button className={buttonClass} onClick={runRep} disabled={running || repPrediction === ""}>
          {jobs.running === "priorrep" ? t("Running…", "运行中…") : t("▶ Replicate (4 × 90 seeds)", "▶ 复现（4 × 90 个种子）")}
        </button>
        {repShown && (() => {
          const fresh = repShown.feature !== "ff-gc";
          const generic = fresh && repShown.feature !== "lmcut-ff";
          const reps = fresh ? repShown.rows : repShown.rows.filter((r) => r.label !== "original");
          const clearCount = reps.filter((r) => r.clear).length;
          const identicalCount = repShown.rows.filter((r) => r.identical).length;
          const labelName = (r: ReplicationRow) =>
            r.label === "original" ? t(`original: ${r.cfg.domain}, seeds 1–90`, `原始：${r.cfg.domain}，种子 1–90`) : r.label === "fresh-seeds" ? t(`fresh seeds: ${r.cfg.domain}, 91–180`, `新种子：${r.cfg.domain}，91–180`) : t(`other domain: ${r.cfg.domain}, seeds 1–90`, `其他领域：${r.cfg.domain}，种子 1–90`);
          return (
            <div className="space-y-2" data-priorrep-result>
              <p className={clearCount === repShown.prediction ? "text-solution" : "text-warn"} data-priorrep-verdict={clearCount}>
                {generic ? t(
                  `${clearCount} of 4 runs clear${clearCount === repShown.prediction ? " — as you predicted." : " — not what you predicted."} The per-bin prior made the same choices as the global one on every instance in ${identicalCount} of the 4 runs. ${clearCount === 0 ? "Where the choices differ, the difference does not pass both intervals; a saving on the seeds a feature was screened on that does not hold on fresh seeds is the same pattern as the original feature." : "Check the size of the clear difference and whether it holds in the fresh-seed cell, not only on seeds 1–90."}`,
                  `4 次运行中有 ${clearCount} 次明确${clearCount === repShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}在 4 次运行中的 ${identicalCount} 次里，分区间先验在每个实例上都与全局先验做出相同选择。${clearCount === 0 ? "选择有差异的地方，差异没有同时通过两种区间；在筛查所用种子上的节省到新种子上不成立，这与原始特征的模式相同。" : "要看明确差异的大小，以及它在新种子格中是否成立，而不只在种子 1–90 上。"}`,
                ) : fresh ? t(
                  `${clearCount} of 4 runs clear${clearCount === repShown.prediction ? " — as you predicted." : " — not what you predicted."} ${clearCount === 0 ? `With this feature the per-bin prior made the same choices as the global prior on every instance in ${identicalCount} of the 4 runs: on the robot LM-cut equals h_FF at every start, so every instance falls into one bin and the per-bin prior is the global one; on the towers the bins' budgets do differ (goal count is cheapest per unit of h in the low bin, h_FF in the high one), but on seeds 1–90 not by enough to change which search the controller runs. Where the choices differ, the difference is inside the noise. On these domains, neither feature we tried gives a per-bin prior that holds up; a feature that changed which member starts on some instances would be needed before the bins can matter.` : "A clear run with a feature fixed in advance is better evidence than one found by trying features, but check its size and whether it holds in the other cells."}`,
                  `4 次运行中有 ${clearCount} 次明确${clearCount === repShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}${clearCount === 0 ? `使用这个特征时，在 4 次运行中的 ${identicalCount} 次里，分区间先验在每个实例上都与全局先验做出相同选择：在机器人领域，每个起点的 LM-cut 都等于 h_FF，所以所有实例落入同一区间，分区间先验就是全局先验；在积木塔上各区间的预算确实不同（低区间里目标计数每单位 h 最便宜，高区间里是 h_FF），但在种子 1–90 上差得不够多，不足以改变控制器运行哪个搜索。选择有差异的地方，差异也在噪声之内。在这些领域上，我们试过的两个特征都没有给出站得住的分区间先验；需要一个能在某些实例上改变起始成员的特征，区间才可能起作用。` : "使用事先固定的特征得到的明确结果，比通过尝试多个特征找到的结果更有说服力，但仍要看它的大小以及在其他格中是否成立。"}`,
                ) : t(
                  `${clearCount} of 3 replications clear${clearCount === repShown.prediction ? " — as you predicted." : " — not what you predicted."} ${clearCount === 0 ? "The original result does not replicate here: on fresh seeds the difference shrinks into noise, and where the two priors make identical choices on every instance the per-bin prior has nothing to add. Report the original as an observation on seeds 1–90, not as a property of per-bin priors." : "Where a replication holds, look at its size as well as its sign: a clear difference of a few units of budget may not matter."}`,
                  `3 次复现中有 ${clearCount} 次明确${clearCount === repShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}${clearCount === 0 ? "原始结果在这里没有复现：在新种子上差异缩小到噪声之内；而在两个先验对每个实例都做出相同选择的地方，分区间先验没有任何增益。应把原始结果报告为种子 1–90 上的观察，而不是分区间先验的性质。" : "复现成立时，除了方向还要看大小：只差几个预算单位的明确差异可能并不重要。"}`,
                  )}
              </p>
              <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Replication of the per-bin prior", "分区间先验的复现")}>
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="px-2 py-1 font-normal">{t("run", "运行")}</th>
                    <th className="px-2 py-1 font-normal">{t("both solved", "都解出")}</th>
                    <th className="px-2 py-1 font-normal">{t("per-bin minus global ± 95%", "分区间减全局 ± 95%")}</th>
                    <th className="px-2 py-1 font-normal">{t("bootstrap 95%", "自助法 95%")}</th>
                    <th className="px-2 py-1 font-normal">{t("less / more", "更少 / 更多")}</th>
                    <th className="px-2 py-1 font-normal">{t("verdict", "结论")}</th>
                  </tr>
                </thead>
                <tbody>
                  {repShown.rows.map((r) => (
                    <tr key={`${r.label}-${r.cfg.domain}`} className="border-b border-line/40" data-priorrep-row={`${r.label}-${r.cfg.domain}`} data-clear={r.clear ? "1" : "0"} data-identical={r.identical ? "1" : "0"}>
                      <td className="px-2 py-0.5">{labelName(r)}</td>
                      <td className="px-2 py-0.5">{r.common}</td>
                      <td className="px-2 py-0.5">{pm(r.diff)}</td>
                      <td className="px-2 py-0.5">{r.boot ? `[${round(r.boot.lo, 1)}, ${round(r.boot.hi, 1)}]` : "—"}</td>
                      <td className="px-2 py-0.5">
                        {r.better} / {r.worse}
                      </td>
                      <td className="px-2 py-0.5">{r.identical ? t("same choices everywhere", "处处选择相同") : r.clear ? t("clear", "明确") : t("not clear", "不明确")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button
                className={buttonClass}
                onClick={() =>
                  lab.save(
                    `Meta-reasoning · per-bin prior replication · ${cfg.domain} · ${repShown.feature}`,
                    { experiment: "prior-replication", cfg, params, feature: repShown.feature },
                    repShown.rows.map((r) => `${r.label} ${r.cfg.domain} ${r.seeds.join("–")}: ${pm(r.diff)}${r.clear ? " clear" : ""}`).join("; "),
                    repShown.rows.map((r) => ({ run: r.label, domain: r.cfg.domain, from: r.seeds[0], to: r.seeds[1], common: r.common, diff: r.diff ? round(r.diff.mean, 2) : "", half: r.diff ? round(r.diff.half, 2) : "", bootLo: r.boot ? round(r.boot.lo, 2) : "", bootHi: r.boot ? round(r.boot.hi, 2) : "", better: r.better, worse: r.worse, clear: r.clear })),
                  )
                }
              >
                {t("Save to notebook", "保存到笔记本")}
              </button>
            </div>
          );
        })()}
      </div>
      <div className="space-y-2 border border-line bg-surface/70 p-3" data-switchpoint>
        <p className="text-xs text-muted">
          {t(
            "A different kind of prior: when to give up on the first search. The switch-point controller drops the meta-level evaluations, runs the cheapest expected start, and after a fixed amount of budget switches once to the second cheapest (or never). The point is chosen from never, 25, 50, 100 and 200 on the training folds, once for all instances and once per bin of the selected feature, and compared on the same four cells as the replication with the learned controller (global prior, evaluations every 10 expansions).",
            "另一种先验：何时放弃第一个搜索。切换点控制器去掉元层评估，运行预期最便宜的起点，在花掉固定预算后切换一次到第二便宜的起点（或永不切换）。切换点在训练折上从“永不”、25、50、100、200 中选择，一次对所有实例，一次对所选特征的每个区间，并在与复现相同的四个格上与学习型控制器（全局先验，每 10 次扩展评估一次）比较。",
          )}
        </p>
        <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
          <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
          <span>{t("In most cells, what will the per-bin switch point beat clearly?", "在大多数格中，分区间切换点会明确胜过什么？")}</span>
          <select className={`${selectClass} max-w-full`} value={swPrediction} onChange={(e) => setSwPrediction(e.target.value as SwOutcome | "")} aria-label={t("Switch point prediction", "切换点预测")}>
            <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
            <option value="learned">{t("the learned controller only", "只胜过学习型控制器")}</option>
            <option value="single">{t("the single switch point only", "只胜过单一切换点")}</option>
            <option value="both">{t("both", "两者都胜过")}</option>
            <option value="neither">{t("neither", "都不胜过")}</option>
          </select>
        </label>
        <button className={buttonClass} onClick={runSw} disabled={running || swPrediction === ""}>
          {jobs.running === "switchpoint" ? t("Running…", "运行中…") : t("▶ Switch points on 4 × 90 seeds", "▶ 切换点，4 × 90 个种子")}
        </button>
        {swShown && (() => {
          const vsL = swShown.cells.filter((c) => c.clearVsLearned).length,
            vsB = swShown.cells.filter((c) => c.clearBin).length;
          const outcome: SwOutcome = vsL >= 3 && vsB >= 3 ? "both" : vsL >= 3 ? "learned" : vsB >= 3 ? "single" : "neither";
          const meanOf = (c: SwitchPointCell, k: "learned" | "pointGlobal" | "pointBin") => {
            const xs = c.report.rows.filter((r) => r.learned.solved && r.pointGlobal.solved && r.pointBin.solved);
            return xs.length ? round(xs.reduce((a, r) => a + r[k].total, 0) / xs.length, 1) : null;
          };
          const labelName = (c: SwitchPointCell) => (c.label === "original" ? t(`${c.cfg.domain}, seeds 1–90`, `${c.cfg.domain}，种子 1–90`) : c.label === "fresh-seeds" ? t(`${c.cfg.domain}, seeds 91–180`, `${c.cfg.domain}，种子 91–180`) : t(`${c.cfg.domain}, seeds 1–90`, `${c.cfg.domain}，种子 1–90`));
          return (
            <div className="space-y-2" data-switchpoint-result>
              <p className={outcome === swShown.prediction ? "text-solution" : "text-warn"} data-switchpoint-verdict={outcome}>
                {t(
                  `Clearly better than the learned controller in ${vsL} of 4 cells, and than a single switch point in ${vsB} of 4${outcome === swShown.prediction ? " — as you predicted." : " — not what you predicted."} ${vsL >= 3 && vsB === 0 ? "The gain is real and replicates, but it does not come from the bins: the per-bin point is no better than a single point, and the point chosen is almost always never. What wins is dropping the meta level: no evaluations every 10 expansions and no switches, just the cheapest expected start run to the end. This is the sandbox's own warning made concrete: meta-reasoning pays for its overhead, and here the overhead is not repaid." : "Look at which comparison carries the effect: a gain against the learned controller that the single point also has comes from dropping the meta level, not from the bins."}`,
                  `在 4 个格中有 ${vsL} 个明确优于学习型控制器，有 ${vsB} 个明确优于单一切换点${outcome === swShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}${vsL >= 3 && vsB === 0 ? "收益是真实的并且能复现，但它不是来自区间：分区间切换点并不比单一切换点好，而且选出的切换点几乎总是“永不”。胜出的是去掉元层：不再每 10 次扩展评估一次，也不切换，只把预期最便宜的起点运行到底。这正是本沙盒自己的警告变成了具体结果：元推理要为其开销付费，而这里开销没有得到回报。" : "要看效果来自哪个比较：单一切换点同样具有的、相对学习型控制器的收益，来自去掉元层，而不是来自区间。"}`,
                )}
              </p>
              <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Switch points against the learned controller", "切换点与学习型控制器对比")}>
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="px-2 py-1 font-normal">{t("run", "运行")}</th>
                    <th className="px-2 py-1 font-normal">{t("all solved", "都解出")}</th>
                    <th className="px-2 py-1 font-normal">{t("learned", "学习型")}</th>
                    <th className="px-2 py-1 font-normal">{t("single point", "单一切换点")}</th>
                    <th className="px-2 py-1 font-normal">{t("per-bin point", "分区间切换点")}</th>
                    <th className="px-2 py-1 font-normal">{t("per-bin − learned ± 95%", "分区间 − 学习型 ± 95%")}</th>
                    <th className="px-2 py-1 font-normal">{t("per-bin − single ± 95%", "分区间 − 单一 ± 95%")}</th>
                  </tr>
                </thead>
                <tbody>
                  {swShown.cells.map((c) => (
                    <tr key={`${c.label}-${c.cfg.domain}`} className="border-b border-line/40" data-switchpoint-row={`${c.label}-${c.cfg.domain}`} data-clear-learned={c.clearVsLearned ? "1" : "0"} data-clear-bin={c.clearBin ? "1" : "0"} data-diff={c.report.vsLearned ? `${round(c.report.vsLearned.mean, 1)}±${round(c.report.vsLearned.half, 1)}` : ""}>
                      <td className="px-2 py-0.5">{labelName(c)}</td>
                      <td className="px-2 py-0.5">{c.report.common}</td>
                      <td className="px-2 py-0.5">{meanOf(c, "learned") ?? "—"}</td>
                      <td className="px-2 py-0.5">{meanOf(c, "pointGlobal") ?? "—"}</td>
                      <td className="px-2 py-0.5">{meanOf(c, "pointBin") ?? "—"}</td>
                      <td className="px-2 py-0.5">{pm(c.report.vsLearned)}</td>
                      <td className="px-2 py-0.5">{pm(c.report.vsGlobalPoint)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button
                className={buttonClass}
                onClick={() =>
                  lab.save(
                    `Meta-reasoning · switch points · ${cfg.domain} · ${feature}`,
                    { experiment: "switch-points", cfg, params, feature },
                    swShown.cells.map((c) => `${c.label} ${c.cfg.domain}: per-bin − learned ${pm(c.report.vsLearned)}, per-bin − single ${pm(c.report.vsGlobalPoint)}`).join("; "),
                    swShown.cells.map((c) => ({ run: c.label, domain: c.cfg.domain, common: c.report.common, learned: meanOf(c, "learned") ?? "", single: meanOf(c, "pointGlobal") ?? "", perBin: meanOf(c, "pointBin") ?? "", diffLearned: c.report.vsLearned ? round(c.report.vsLearned.mean, 2) : "", diffSingle: c.report.vsGlobalPoint ? round(c.report.vsGlobalPoint.mean, 2) : "", clearLearned: c.clearVsLearned, clearBin: c.clearBin })),
                  )
                }
              >
                {t("Save to notebook", "保存到笔记本")}
              </button>
            </div>
          );
        })()}
      </div>
      <div className="space-y-2 border border-line bg-surface/70 p-3" data-metasweep>
        <p className="text-xs text-muted">
          {t(
            `The switch points beat the learned controller. Is that only because its evaluations cost ${params.metaCost} each? The learned controller's choices do not depend on the evaluation cost, only its budget checks do, so its total is its total with free evaluations plus cost × evaluations. Running it with free evaluations, every 10, 25, 50 and 100 expansions, against never switching on the same four cells gives the break-even cost for each interval: (never − learned with free evaluations) ÷ evaluations. Below that cost, meta-level evaluation pays; a negative break-even means it loses even when evaluation is free, so the loss comes from the switches themselves. A run at your cost checks the arithmetic (the budget can cut a run short).`,
            `切换点胜过了学习型控制器。这只是因为它每次评估要花 ${params.metaCost} 吗？学习型控制器的选择不依赖评估代价，只有预算检查依赖，所以它的总花费等于免费评估时的总花费加上 代价 × 评估次数。让它在免费评估下每 10、25、50、100 次扩展评估一次，在同样的四个格上与“永不切换”比较，就得到每个间隔的盈亏平衡代价：(永不切换 − 免费评估的学习型) ÷ 评估次数。代价低于它时元层评估才划算；盈亏平衡为负表示即使评估免费它也输，所以损失来自切换本身。按你的代价再运行一次用来核对这一算术（预算可能使运行提前截断）。`,
          )}
        </p>
        <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
          <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
          <span>{t("When does the learned controller clearly beat never switching?", "学习型控制器何时会明确胜过永不切换？")}</span>
          <select className={`${selectClass} max-w-full`} value={msPrediction} onChange={(e) => setMsPrediction(e.target.value as MsOutcome | "")} aria-label={t("Meta sweep prediction", "元评估扫描预测")}>
            <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
            <option value="pays">{t("somewhere, even at my evaluation cost", "在某处，即使按我的评估代价")}</option>
            <option value="free-only">{t("only if evaluations were free", "只有评估免费时")}</option>
            <option value="never">{t("nowhere, not even with free evaluations", "无处，即使评估免费也不")}</option>
          </select>
        </label>
        <button className={buttonClass} onClick={runMs} disabled={running || msPrediction === ""}>
          {jobs.running === "metasweep" ? t("Running…", "运行中…") : t("▶ Evaluation sweep on 4 × 90 seeds", "▶ 评估扫描，4 × 90 个种子")}
        </button>
        {msShown && (() => {
          const pts = msShown.cells.flatMap((c) => c.points);
          const freeWins = pts.filter(clearlyBelow).length,
            freeLosses = pts.filter(clearlyAbove).length;
          const paidWins = pts.filter((pt) => clearlyBelow(pt) && pt.breakEven !== null && pt.breakEven > params.metaCost).length;
          const outcome: MsOutcome = paidWins ? "pays" : freeWins ? "free-only" : "never";
          const be = (pt: MetaSweepPoint) => (pt.breakEven === null ? t("no evaluations", "无评估") : pt.breakEven < 0 ? t(`none (${round(pt.breakEven, 1)})`, `无（${round(pt.breakEven, 1)}）`) : round(pt.breakEven, 1));
          const labelName = (c: MetaSweepCell) => (c.label === "fresh-seeds" ? t(`${c.cfg.domain}, seeds 91–180`, `${c.cfg.domain}，种子 91–180`) : t(`${c.cfg.domain}, seeds 1–90`, `${c.cfg.domain}，种子 1–90`));
          return (
            <div className="space-y-2" data-metasweep-result>
              <p className={outcome === msShown.prediction ? "text-solution" : "text-warn"} data-metasweep-verdict={outcome} data-free-losses={freeLosses}>
                {t(
                  `With free evaluations the learned controller is clearly cheaper than never switching at ${freeWins} of ${pts.length} cell–interval pairs and clearly dearer at ${freeLosses}${outcome === msShown.prediction ? " — as you predicted." : " — not what you predicted."} ${outcome === "never" ? "So the evaluation cost was not the problem: when the meta level is right it is right too rarely, and each wrong switch throws away the work already done on the first search plus the switch cost. Evaluating less often helps only because it switches less; at 100 expansions it is close to never switching, which is what never switching already is." : outcome === "free-only" ? "So meta-level evaluation could pay, but only below the break-even cost shown, which is under your evaluation cost." : "So at your evaluation cost meta-level evaluation pays somewhere: look at which domain and interval."} The break-even cost is the most an evaluation could cost before never switching is cheaper; a domain whose break-even is negative at every interval has no cost low enough.`,
                  `在免费评估下，学习型控制器在 ${pts.length} 个格–间隔组合中有 ${freeWins} 个明确比永不切换便宜，有 ${freeLosses} 个明确更贵${outcome === msShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}${outcome === "never" ? "所以问题不在评估代价：元层判断正确的时候太少，而每次错误的切换都会丢掉在第一个搜索上已做的工作，外加切换代价。评估得越少越好，只是因为切换得越少；每 100 次扩展评估一次时它已接近永不切换，而永不切换本身就是那样。" : outcome === "free-only" ? "所以元层评估可能划算，但只有在下面显示的盈亏平衡代价以下，而那低于你的评估代价。" : "所以按你的评估代价，元层评估在某处是划算的：看是哪个领域和间隔。"}盈亏平衡代价是在永不切换变得更便宜之前一次评估最多能花多少；一个领域如果在每个间隔上盈亏平衡都为负，就没有足够低的代价。`,
                )}
              </p>
              <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Break-even evaluation cost", "盈亏平衡评估代价")}>
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="px-2 py-1 font-normal">{t("run", "运行")}</th>
                    <th className="px-2 py-1 font-normal">{t("every", "每")}</th>
                    <th className="px-2 py-1 font-normal">{t("evaluations", "评估次数")}</th>
                    <th className="px-2 py-1 font-normal">{t("free − never ± 95%", "免费 − 永不 ± 95%")}</th>
                    <th className="px-2 py-1 font-normal">{t("break-even cost", "盈亏平衡代价")}</th>
                    <th className="px-2 py-1 font-normal">{t(`at cost ${params.metaCost} − never`, `代价 ${params.metaCost} − 永不`)}</th>
                  </tr>
                </thead>
                <tbody>
                  {msShown.cells.flatMap((c) =>
                    c.points.map((pt) => (
                      <tr key={`${c.label}-${c.cfg.domain}-${pt.metaEvery}`} className="border-b border-line/40" data-metasweep-row={`${c.label}-${c.cfg.domain}-${pt.metaEvery}`} data-break-even={pt.breakEven === null ? "" : round(pt.breakEven, 2)}>
                        <td className="px-2 py-0.5">{labelName(c)}</td>
                        <td className="px-2 py-0.5">{pt.metaEvery}</td>
                        <td className="px-2 py-0.5">{round(pt.meanEvaluations, 1)}</td>
                        <td className="px-2 py-0.5">{pm(pt.freeDiff)}</td>
                        <td className="px-2 py-0.5">{be(pt)}</td>
                        <td className="px-2 py-0.5">{pt.atCost ? round(pt.atCost.mean, 1) : "—"}</td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
              <button
                className={buttonClass}
                onClick={() =>
                  lab.save(
                    `Meta-reasoning · evaluation sweep · ${cfg.domain}`,
                    { experiment: "meta-sweep", cfg, params },
                    `free wins ${freeWins}, free losses ${freeLosses} of ${pts.length}`,
                    msShown.cells.flatMap((c) => c.points.map((pt) => ({ run: c.label, domain: c.cfg.domain, every: pt.metaEvery, common: pt.common, evaluations: round(pt.meanEvaluations, 2), learnedFree: round(pt.meanLearnedFree, 2), never: round(pt.meanNever, 2), diffFree: pt.freeDiff ? round(pt.freeDiff.mean, 2) : "", breakEven: pt.breakEven === null ? "" : round(pt.breakEven, 2), atCost: pt.atCost ? round(pt.atCost.mean, 2) : "" }))),
                  )
                }
              >
                {t("Save to notebook", "保存到笔记本")}
              </button>
            </div>
          );
        })()}
      </div>
      <div className="space-y-2 border border-line bg-surface/70 p-3" data-margin>
        <p className="text-xs text-muted">
          {t(
            `If the switches are what loses, make the learned controller switch less: it switches only when the alternative (with the switch cost) looks at least 1, 1.5, 2 or 4 times cheaper than continuing. Each margin is compared with never switching on the same four cells, at your evaluation cost (${params.metaCost}) and interval (${params.metaEvery}).`,
            `如果输在切换上，就让学习型控制器少切换：只有当备选（含切换代价）看起来比继续便宜至少 1、1.5、2 或 4 倍时才切换。每个倍数都在同样的四个格上与永不切换比较，使用你的评估代价（${params.metaCost}）和间隔（${params.metaEvery}）。`,
          )}
        </p>
        <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
          <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
          <span>{t("Will some margin make the learned controller clearly cheaper than never switching in some cell?", "是否有某个倍数能让学习型控制器在某个格中明确比永不切换便宜？")}</span>
          <select className={`${selectClass} max-w-full`} value={mgPrediction} onChange={(e) => setMgPrediction(e.target.value as "yes" | "no" | "")} aria-label={t("Switching margin prediction", "切换倍数预测")}>
            <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
            <option value="yes">{t("yes", "是")}</option>
            <option value="no">{t("no", "否")}</option>
          </select>
        </label>
        <button className={buttonClass} onClick={runMg} disabled={running || mgPrediction === ""}>
          {jobs.running === "margin" ? t("Running…", "运行中…") : t("▶ Switching margins on 4 × 90 seeds", "▶ 切换倍数，4 × 90 个种子")}
        </button>
        {mgShown && (() => {
          const pts = mgShown.cells.flatMap((c) => c.points);
          const isBelow = (pt: MarginPoint) => !!pt.diff && Number.isFinite(pt.diff.half) && pt.diff.mean + pt.diff.half < 0 && !!pt.diffBoot && pt.diffBoot.hi < 0;
          const wins = pts.filter(isBelow).length;
          const outcome = wins ? "yes" : "no";
          const switches = pts.reduce((a, pt) => a + pt.meanSwitches * pt.instances, 0);
          const stagnant = pts.reduce((a, pt) => a + pt.stagnantSwitches, 0);
          const stagnantShare = switches > 0 ? Math.round((100 * stagnant) / switches) : 0;
          const labelName = (c: MarginCell) => (c.label === "fresh-seeds" ? t(`${c.cfg.domain}, seeds 91–180`, `${c.cfg.domain}，种子 91–180`) : t(`${c.cfg.domain}, seeds 1–90`, `${c.cfg.domain}，种子 1–90`));
          return (
            <div className="space-y-2" data-margin-result>
              <p className={outcome === mgShown.prediction ? "text-solution" : "text-warn"} data-margin-verdict={outcome} data-stagnant-share={stagnantShare}>
                {t(
                  `Clearly cheaper than never switching at ${wins} of ${pts.length} cell–margin pairs${outcome === mgShown.prediction ? " — as you predicted." : " — not what you predicted."} About ${stagnantShare}% of the switches happen because the current search has stopped improving for ${params.stagnation} expansions, so its estimate is infinite and any finite alternative clears any margin. A margin can only stop the other switches, and they were rare. ${outcome === "no" ? "So the margin barely changes anything: on the towers and the robot the remaining cost against never switching is the evaluations themselves, and on road delivery it is the stagnation switches, which give up on a search that would have finished." : "Look at which cell gains: that is where the switches the margin removed were the costly ones."}`,
                  `在 ${pts.length} 个格–倍数组合中有 ${wins} 个明确比永不切换便宜${outcome === mgShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}约 ${stagnantShare}% 的切换发生在当前搜索已有 ${params.stagnation} 次扩展没有改进时，此时它的估计为无穷大，任何有限的备选都能越过任何倍数。倍数只能阻止其余的切换，而那些很少。${outcome === "no" ? "所以倍数几乎没有改变什么：在积木塔和机器人上，相对永不切换剩下的代价就是评估本身；在道路配送上则是停滞切换，它们放弃了本来会完成的搜索。" : "看是哪个格有收益：那里被倍数去掉的切换正是代价高的那些。"}`,
                )}
              </p>
              <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Switching margins against never switching", "切换倍数与永不切换对比")}>
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="px-2 py-1 font-normal">{t("run", "运行")}</th>
                    <th className="px-2 py-1 font-normal">{t("margin", "倍数")}</th>
                    <th className="px-2 py-1 font-normal">{t("switches / instance", "每实例切换")}</th>
                    <th className="px-2 py-1 font-normal">{t("learned − never ± 95%", "学习型 − 永不 ± 95%")}</th>
                    <th className="px-2 py-1 font-normal">{t("solved by one only (learned / never)", "仅一方解出（学习型 / 永不）")}</th>
                  </tr>
                </thead>
                <tbody>
                  {mgShown.cells.flatMap((c) =>
                    c.points.map((pt) => (
                      <tr key={`${c.label}-${c.cfg.domain}-${pt.margin}`} className="border-b border-line/40" data-margin-row={`${c.label}-${c.cfg.domain}-${pt.margin}`} data-diff={pt.diff ? `${round(pt.diff.mean, 1)}±${round(pt.diff.half, 1)}` : ""}>
                        <td className="px-2 py-0.5">{labelName(c)}</td>
                        <td className="px-2 py-0.5">{pt.margin}×</td>
                        <td className="px-2 py-0.5">{round(pt.meanSwitches, 2)}</td>
                        <td className="px-2 py-0.5">{pm(pt.diff)}</td>
                        <td className="px-2 py-0.5">
                          {pt.learnedOnly} / {pt.neverOnly}
                        </td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
              <button
                className={buttonClass}
                onClick={() =>
                  lab.save(
                    `Meta-reasoning · switching margins · ${cfg.domain}`,
                    { experiment: "switch-margins", cfg, params },
                    `clear wins ${wins} of ${pts.length}; ${stagnantShare}% of switches after stagnation`,
                    mgShown.cells.flatMap((c) => c.points.map((pt) => ({ run: c.label, domain: c.cfg.domain, margin: pt.margin, common: pt.common, switches: round(pt.meanSwitches, 3), stagnantSwitches: pt.stagnantSwitches, learned: round(pt.meanLearned, 2), never: round(pt.meanNever, 2), diff: pt.diff ? round(pt.diff.mean, 2) : "", learnedOnly: pt.learnedOnly, neverOnly: pt.neverOnly }))),
                  )
                }
              >
                {t("Save to notebook", "保存到笔记本")}
              </button>
            </div>
          );
        })()}
      </div>
      <div className="space-y-2 border border-line bg-surface/70 p-3" data-stagnation>
        <p className="text-xs text-muted">
          {t(
            `Since stagnation triggers almost every switch, write a search off later: its estimate becomes infinite only after 20, 50 or 100 expansions without a fall in its best h, or never. Each threshold is compared with never switching on the same four cells, at your evaluation cost (${params.metaCost}) and interval (${params.metaEvery}).`,
            `既然几乎每次切换都由停滞触发，就晚一点放弃一个搜索：只有在其最佳 h 连续 20、50 或 100 次扩展没有下降后，它的估计才变为无穷大，或者永不。每个阈值都在同样的四个格上与永不切换比较，使用你的评估代价（${params.metaCost}）和间隔（${params.metaEvery}）。`,
          )}
        </p>
        <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
          <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
          <span>{t("Raising the stagnation threshold will…", "提高停滞阈值会……")}</span>
          <select className={`${selectClass} max-w-full`} value={sgPrediction} onChange={(e) => setSgPrediction(e.target.value as SgOutcome | "")} aria-label={t("Stagnation prediction", "停滞预测")}>
            <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
            <option value="beats">{t("make it beat never switching somewhere", "让它在某处胜过永不切换")}</option>
            <option value="partly">{t("shrink its loss, but not below never switching", "缩小它的损失，但不低于永不切换")}</option>
            <option value="nothing">{t("change nothing that matters", "不改变任何要紧的东西")}</option>
          </select>
        </label>
        <button className={buttonClass} onClick={runSg} disabled={running || sgPrediction === ""}>
          {jobs.running === "stagnation" ? t("Running…", "运行中…") : t("▶ Stagnation thresholds on 4 × 90 seeds", "▶ 停滞阈值，4 × 90 个种子")}
        </button>
        {sgShown && (() => {
          const pts = sgShown.cells.flatMap((c) => c.points);
          const isBelow = (pt: StagnationPoint) => !!pt.diff && Number.isFinite(pt.diff.half) && pt.diff.mean + pt.diff.half < 0 && !!pt.diffBoot && pt.diffBoot.hi < 0;
          const shrunk = sgShown.cells.filter((c) => {
            const first = c.points[0].diff;
            return !!first && c.points.slice(1).some((pt) => !!pt.diff && pt.diff.mean < first.mean - first.half);
          });
          const outcome: SgOutcome = pts.some(isBelow) ? "beats" : shrunk.length ? "partly" : "nothing";
          const sName = (x: number) => (Number.isFinite(x) ? String(x) : t("never", "永不"));
          const labelName = (c: StagnationCell) => (c.label === "fresh-seeds" ? t(`${c.cfg.domain}, seeds 91–180`, `${c.cfg.domain}，种子 91–180`) : t(`${c.cfg.domain}, seeds 1–90`, `${c.cfg.domain}，种子 1–90`));
          return (
            <div className="space-y-2" data-stagnation-result>
              <p className={outcome === sgShown.prediction ? "text-solution" : "text-warn"} data-stagnation-verdict={outcome} data-shrunk={shrunk.map((c) => c.cfg.domain + (c.label === "fresh-seeds" ? "-fresh" : "")).join("|")}>
                {t(
                  `${outcome === "beats" ? "Some threshold makes the learned controller clearly cheaper than never switching." : outcome === "partly" ? `A later write-off shrinks the loss clearly in ${shrunk.length} of 4 cells (${shrunk.map((c) => labelName(c)).join(", ")}), but no threshold makes the learned controller cheaper than never switching.` : "No threshold changes the comparison clearly."}${outcome === sgShown.prediction ? " — as you predicted." : " — not what you predicted."} On the instances we tried road delivery falls from +131.8 to about +74 once a search gets 100 expansions before it is written off (80 switches drop to about 10), and what is left is the price of evaluating every ${params.metaEvery} expansions. On the towers and the robot the switches were already rare, so the threshold has little to act on.`,
                  `${outcome === "beats" ? "某个阈值让学习型控制器明确比永不切换便宜。" : outcome === "partly" ? `更晚放弃在 4 个格中的 ${shrunk.length} 个里明确缩小了损失（${shrunk.map((c) => labelName(c)).join("，")}），但没有哪个阈值让学习型控制器比永不切换便宜。` : "没有阈值明确改变比较结果。"}${outcome === sgShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}在我们试过的实例上，当一个搜索在被放弃前能有 100 次扩展时，道路配送从 +131.8 降到约 +74（80 次切换降到约 10 次），剩下的是每 ${params.metaEvery} 次扩展评估一次的代价。在积木塔和机器人上切换本来就很少，所以阈值没有多少可作用的。`,
                )}
              </p>
              <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Stagnation thresholds against never switching", "停滞阈值与永不切换对比")}>
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="px-2 py-1 font-normal">{t("run", "运行")}</th>
                    <th className="px-2 py-1 font-normal">{t("stagnation", "停滞")}</th>
                    <th className="px-2 py-1 font-normal">{t("switches", "切换")}</th>
                    <th className="px-2 py-1 font-normal">{t("learned − never ± 95%", "学习型 − 永不 ± 95%")}</th>
                    <th className="px-2 py-1 font-normal">{t("solved by one only (learned / never)", "仅一方解出（学习型 / 永不）")}</th>
                  </tr>
                </thead>
                <tbody>
                  {sgShown.cells.flatMap((c) =>
                    c.points.map((pt) => (
                      <tr key={`${c.label}-${c.cfg.domain}-${pt.stagnation}`} className="border-b border-line/40" data-stagnation-row={`${c.label}-${c.cfg.domain}-${sName(pt.stagnation)}`} data-diff={pt.diff ? `${round(pt.diff.mean, 1)}±${round(pt.diff.half, 1)}` : ""}>
                        <td className="px-2 py-0.5">{labelName(c)}</td>
                        <td className="px-2 py-0.5">{sName(pt.stagnation)}</td>
                        <td className="px-2 py-0.5">{Math.round(pt.meanSwitches * pt.instances)}</td>
                        <td className="px-2 py-0.5">{pm(pt.diff)}</td>
                        <td className="px-2 py-0.5">
                          {pt.learnedOnly} / {pt.neverOnly}
                        </td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
              <button
                className={buttonClass}
                onClick={() =>
                  lab.save(
                    `Meta-reasoning · stagnation thresholds · ${cfg.domain}`,
                    { experiment: "stagnation-thresholds", cfg, params },
                    `${outcome}; ${shrunk.length} cells with a clearly smaller loss`,
                    sgShown.cells.flatMap((c) => c.points.map((pt) => ({ run: c.label, domain: c.cfg.domain, stagnation: sName(pt.stagnation), common: pt.common, switches: Math.round(pt.meanSwitches * pt.instances), learned: round(pt.meanLearned, 2), never: round(pt.meanNever, 2), diff: pt.diff ? round(pt.diff.mean, 2) : "", learnedOnly: pt.learnedOnly, neverOnly: pt.neverOnly }))),
                  )
                }
              >
                {t("Save to notebook", "保存到笔记本")}
              </button>
            </div>
          );
        })()}
      </div>
      <div className="space-y-2 border border-line bg-surface/70 p-3" data-combined>
        <p className="text-xs text-muted">
          {t(
            `Both fixes together: write a search off only after 100 expansions without progress, and evaluate only every 100 expansions. Each fix alone and both together are compared with never switching on the same four cells at your evaluation cost (${params.metaCost}), and both together once more with free evaluations, which gives the break-even evaluation cost as in the sweep above.`,
            `两个修正一起：只有在 100 次扩展没有进展后才放弃一个搜索，并且每 100 次扩展才评估一次。每个修正单独以及两者一起，都在同样的四个格上按你的评估代价（${params.metaCost}）与永不切换比较；两者一起再用免费评估运行一次，像上面的扫描一样得到盈亏平衡评估代价。`,
          )}
        </p>
        <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
          <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
          <span>{t("With both fixes, against never switching, the learned controller will…", "有了两个修正，与永不切换相比，学习型控制器会……")}</span>
          <select className={`${selectClass} max-w-full`} value={cbPrediction} onChange={(e) => setCbPrediction(e.target.value as CbOutcome | "")} aria-label={t("Combined fixes prediction", "组合修正预测")}>
            <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
            <option value="beats">{t("be clearly cheaper somewhere", "在某处明确更便宜")}</option>
            <option value="ties">{t("show no clear difference anywhere", "处处没有明确差别")}</option>
            <option value="loses">{t("still be clearly dearer somewhere", "仍在某处明确更贵")}</option>
          </select>
        </label>
        <button className={buttonClass} onClick={runCb} disabled={running || cbPrediction === ""}>
          {jobs.running === "combined" ? t("Running…", "运行中…") : t("▶ Both fixes on 4 × 90 seeds", "▶ 两个修正，4 × 90 个种子")}
        </button>
        {cbShown && (() => {
          const both = cbShown.cells.map((c) => c.points.find((x) => x.variant === "both")!);
          const clear = (pt: CombinedPoint, below: boolean) => !!pt.diff && Number.isFinite(pt.diff.half) && !!pt.diffBoot && (below ? pt.diff.mean + pt.diff.half < 0 && pt.diffBoot.hi < 0 : pt.diff.mean - pt.diff.half > 0 && pt.diffBoot.lo > 0);
          const outcome: CbOutcome = both.some((x) => clear(x, true)) ? "beats" : both.some((x) => clear(x, false)) ? "loses" : "ties";
          const losers = cbShown.cells.filter((_, i) => clear(both[i], false));
          const vName: Record<CombinedVariant, string> = { "as-is": t("as it is", "原样"), "stagnation-100": t("stagnation 100", "停滞 100"), "every-100": t("every 100", "每 100"), both: t("both", "两者"), "both-free": t("both, free evaluations", "两者，免费评估") };
          const labelName = (c: CombinedCell) => (c.label === "fresh-seeds" ? t(`${c.cfg.domain}, seeds 91–180`, `${c.cfg.domain}，种子 91–180`) : t(`${c.cfg.domain}, seeds 1–90`, `${c.cfg.domain}，种子 1–90`));
          const be = (c: CombinedCell) => (c.breakEven === null ? t("no evaluations", "无评估") : c.breakEven < 0 ? t(`none (${round(c.breakEven, 1)})`, `无（${round(c.breakEven, 1)}）`) : round(c.breakEven, 1));
          return (
            <div className="space-y-2" data-combined-result>
              <p className={outcome === cbShown.prediction ? "text-solution" : "text-warn"} data-combined-verdict={outcome} data-losers={losers.map((c) => c.cfg.domain + (c.label === "fresh-seeds" ? "-fresh" : "")).join("|")}>
                {t(
                  `${outcome === "beats" ? "With both fixes the learned controller is clearly cheaper than never switching somewhere." : outcome === "loses" ? `With both fixes the learned controller is still clearly dearer than never switching in ${losers.map(labelName).join(", ")}, and nowhere clearly cheaper.` : "With both fixes there is no clear difference from never switching in any cell."}${outcome === cbShown.prediction ? " — as you predicted." : " — not what you predicted."} Look at how it gets there: evaluating every 100 expansions does almost all of the work on its own, because the controller then evaluates less than once per instance on average and so almost never switches. The best version of the meta level found in these sweeps is one that has nearly been switched off. That is a result about this controller and these domains, not about meta-reasoning in general: a better estimate of a search's remaining cost could change it.`,
                  `${outcome === "beats" ? "有了两个修正，学习型控制器在某处明确比永不切换便宜。" : outcome === "loses" ? `有了两个修正，学习型控制器在${losers.map(labelName).join("、")}仍明确比永不切换贵，且没有任何地方明确更便宜。` : "有了两个修正，任何格中都与永不切换没有明确差别。"}${outcome === cbShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}看它是怎么做到的：每 100 次扩展评估一次几乎单独完成了全部工作，因为这时控制器平均每个实例评估不到一次，所以几乎从不切换。这些扫描中找到的最好的元层版本，是一个几乎被关掉的版本。这是关于这个控制器和这些领域的结果，而不是关于一般元推理的：对搜索剩余代价更好的估计可能会改变它。`,
                )}
              </p>
              <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Both fixes against never switching", "两个修正与永不切换对比")}>
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="px-2 py-1 font-normal">{t("run", "运行")}</th>
                    <th className="px-2 py-1 font-normal">{t("controller", "控制器")}</th>
                    <th className="px-2 py-1 font-normal">{t("evaluations", "评估次数")}</th>
                    <th className="px-2 py-1 font-normal">{t("switches", "切换")}</th>
                    <th className="px-2 py-1 font-normal">{t("learned − never ± 95%", "学习型 − 永不 ± 95%")}</th>
                  </tr>
                </thead>
                <tbody>
                  {cbShown.cells.flatMap((c) =>
                    c.points.map((pt) => (
                      <tr key={`${c.label}-${c.cfg.domain}-${pt.variant}`} className="border-b border-line/40" data-combined-row={`${c.label}-${c.cfg.domain}-${pt.variant}`} data-diff={pt.diff ? `${round(pt.diff.mean, 1)}±${round(pt.diff.half, 1)}` : ""}>
                        <td className="px-2 py-0.5">{labelName(c)}</td>
                        <td className="px-2 py-0.5">{vName[pt.variant]}</td>
                        <td className="px-2 py-0.5">{round(pt.meanEvaluations, 2)}</td>
                        <td className="px-2 py-0.5">{Math.round(pt.meanSwitches * pt.instances)}</td>
                        <td className="px-2 py-0.5">{pm(pt.diff)}</td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
              <p className="font-mono text-[11px] text-muted" data-combined-break-even={cbShown.cells.map((c) => (c.breakEven === null ? "" : round(c.breakEven, 2))).join("|")}>
                {t("break-even evaluation cost with both fixes", "两个修正下的盈亏平衡评估代价")}: {cbShown.cells.map((c) => `${labelName(c)} ${be(c)}`).join("; ")}
              </p>
              <button
                className={buttonClass}
                onClick={() =>
                  lab.save(
                    `Meta-reasoning · both fixes · ${cfg.domain}`,
                    { experiment: "combined-fixes", cfg, params },
                    `${outcome}; break-even ${cbShown.cells.map((c) => (c.breakEven === null ? "—" : round(c.breakEven, 2))).join(", ")}`,
                    cbShown.cells.flatMap((c) => c.points.map((pt) => ({ run: c.label, domain: c.cfg.domain, controller: pt.variant, common: pt.common, evaluations: round(pt.meanEvaluations, 3), switches: Math.round(pt.meanSwitches * pt.instances), learned: round(pt.meanLearned, 2), never: round(pt.meanNever, 2), diff: pt.diff ? round(pt.diff.mean, 2) : "", breakEven: c.breakEven === null ? "" : round(c.breakEven, 2) }))),
                  )
                }
              >
                {t("Save to notebook", "保存到笔记本")}
              </button>
            </div>
          );
        })()}
      </div>
      <div className="space-y-2 border border-line bg-surface/70 p-3" data-estimate>
        <p className="text-xs text-muted">
          {t(
            `A better estimate of remaining cost. The learned controller estimates a search's remaining cost from the rate at which it has removed h so far, and jumps to "needs ≈∞" when a search stalls. Here it instead uses a shrinkage estimate: h × (prior · k + spent) ÷ (k + h removed), which treats the prior as k units of h already removed at the prior rate, so the estimate moves smoothly from the prior toward the rate this search has shown on this instance and never jumps to infinity. k = 1, 4 and 16 are compared with never switching on the same four cells at your evaluation cost (${params.metaCost}), plus k = 4 evaluated only every 100 expansions, and k = 4 with free evaluations.`,
            `更好的剩余代价估计。学习型控制器根据一个搜索到目前为止减少 h 的速率来估计它的剩余代价，搜索停滞时就跳到"需要 ≈∞"。这里改用收缩估计（shrinkage estimate）：h × (先验 · k + 已花费) ÷ (k + 已减少的 h)，把先验当作已按先验速率减少了 k 个单位的 h，所以估计从先验平滑地移向这个搜索在这个实例上表现出的速率，永远不会跳到无穷大。k = 1、4 和 16 在同样的四个格上按你的评估代价（${params.metaCost}）与永不切换比较，另加 k = 4 每 100 次扩展才评估一次，以及 k = 4 免费评估。`,
          )}
        </p>
        <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
          <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
          <span>{t("With the shrinkage estimate, against never switching, the learned controller will…", "用收缩估计，与永不切换相比，学习型控制器会……")}</span>
          <select className={`${selectClass} max-w-full`} value={esPrediction} onChange={(e) => setEsPrediction(e.target.value as CbOutcome | "")} aria-label={t("Remaining-cost estimate prediction", "剩余代价估计预测")}>
            <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
            <option value="beats">{t("be clearly cheaper somewhere", "在某处明确更便宜")}</option>
            <option value="ties">{t("show no clear difference anywhere", "处处没有明确差别")}</option>
            <option value="loses">{t("still be clearly dearer somewhere, whatever k", "无论 k 多少，仍在某处明确更贵")}</option>
          </select>
        </label>
        <button className={buttonClass} onClick={runEs} disabled={running || esPrediction === ""}>
          {jobs.running === "estimate" ? t("Running…", "运行中…") : t("▶ Shrinkage estimates on 4 × 90 seeds", "▶ 收缩估计，4 × 90 个种子")}
        </button>
        {esShown && (() => {
          const paid = (v: EstimateVariant) => v !== "as-is" && v !== "shrink-4-free";
          const clear = (pt: EstimatePoint, below: boolean) => !!pt.diff && Number.isFinite(pt.diff.half) && !!pt.diffBoot && (below ? pt.diff.mean + pt.diff.half < 0 && pt.diffBoot.hi < 0 : pt.diff.mean - pt.diff.half > 0 && pt.diffBoot.lo > 0);
          const beats = esShown.cells.some((c) => c.points.some((x) => paid(x.variant) && clear(x, true)));
          const losers = esShown.cells.filter((c) => c.points.filter((x) => paid(x.variant)).every((x) => clear(x, false)));
          const outcome: CbOutcome = beats ? "beats" : losers.length > 0 ? "loses" : "ties";
          const k4 = esShown.cells.map((c) => c.points.find((x) => x.variant === "shrink-4")!);
          const k4Switches = k4.map((x) => Math.round(x.meanSwitches * x.instances));
          const vName: Record<EstimateVariant, string> = { "as-is": t("as it is", "原样"), "shrink-1": "k = 1", "shrink-4": "k = 4", "shrink-16": "k = 16", "shrink-4-every-100": t("k = 4, every 100", "k = 4，每 100"), "shrink-4-free": t("k = 4, free evaluations", "k = 4，免费评估") };
          const labelName = (c: EstimateCell) => (c.label === "fresh-seeds" ? t(`${c.cfg.domain}, seeds 91–180`, `${c.cfg.domain}，种子 91–180`) : t(`${c.cfg.domain}, seeds 1–90`, `${c.cfg.domain}，种子 1–90`));
          const allZero = k4Switches.every((n) => n === 0);
          return (
            <div className="space-y-2" data-estimate-result>
              <p className={outcome === esShown.prediction ? "text-solution" : "text-warn"} data-estimate-verdict={outcome} data-losers={losers.map((c) => c.cfg.domain + (c.label === "fresh-seeds" ? "-fresh" : "")).join("|")} data-k4-switches={k4Switches.join("|")}>
                {t(
                  `${outcome === "beats" ? "With a shrinkage estimate the learned controller is clearly cheaper than never switching somewhere." : outcome === "loses" ? `With a shrinkage estimate the learned controller is still clearly dearer than never switching in ${losers.map(labelName).join(", ")} for every k, and nowhere clearly cheaper.` : "With a shrinkage estimate there is no clear difference from never switching in any cell."}${outcome === esShown.prediction ? " — as you predicted." : " — not what you predicted."} ${allZero ? "Look at the switch column: with k = 4 or more the controller never switches at all, so k = 4 and k = 16 give the same rows, and what it still loses is exactly its evaluation cost (with free evaluations it ties never switching to the last unit). The smoother estimate removed the bad switches, but it found no good ones to replace them." : "Look at the switch column: the smoother estimate cuts the number of switches, but the rows that keep switching are not the cheaper ones."} So on these cells the trouble was never only a noisy estimate: an alternative search rarely looks better by more than the switch cost, and when it does, switching does not pay. A guess, not a result: a controller with a different action set, such as splitting effort between members instead of switching, might still find value here.`,
                  `${outcome === "beats" ? "用收缩估计，学习型控制器在某处明确比永不切换便宜。" : outcome === "loses" ? `用收缩估计，无论 k 多少，学习型控制器在${losers.map(labelName).join("、")}仍明确比永不切换贵，且没有任何地方明确更便宜。` : "用收缩估计，任何格中都与永不切换没有明确差别。"}${outcome === esShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}${allZero ? "看切换列：k = 4 或更大时控制器完全不切换，所以 k = 4 和 k = 16 的行相同，它仍然多出的正好是评估代价（免费评估时与永不切换完全打平）。更平滑的估计去掉了坏的切换，但没有找到好的切换来替代。" : "看切换列：更平滑的估计减少了切换次数，但仍在切换的行并不更便宜。"}所以在这些格上，问题从来不只是估计有噪声：另一个搜索很少比当前搜索好出超过切换代价，即使好出，切换也不划算。这是猜测而非结果：一个动作集不同的控制器，例如在成员间分配精力而不是切换，或许仍能在这里找到价值。`,
                )}
              </p>
              <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Shrinkage estimates against never switching", "收缩估计与永不切换对比")}>
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="px-2 py-1 font-normal">{t("run", "运行")}</th>
                    <th className="px-2 py-1 font-normal">{t("controller", "控制器")}</th>
                    <th className="px-2 py-1 font-normal">{t("evaluations", "评估次数")}</th>
                    <th className="px-2 py-1 font-normal">{t("switches", "切换")}</th>
                    <th className="px-2 py-1 font-normal">{t("learned − never ± 95%", "学习型 − 永不 ± 95%")}</th>
                  </tr>
                </thead>
                <tbody>
                  {esShown.cells.flatMap((c) =>
                    c.points.map((pt) => (
                      <tr key={`${c.label}-${c.cfg.domain}-${pt.variant}`} className="border-b border-line/40" data-estimate-row={`${c.label}-${c.cfg.domain}-${pt.variant}`} data-diff={pt.diff ? `${round(pt.diff.mean, 1)}±${round(pt.diff.half, 1)}` : ""}>
                        <td className="px-2 py-0.5">{labelName(c)}</td>
                        <td className="px-2 py-0.5">{vName[pt.variant]}</td>
                        <td className="px-2 py-0.5">{round(pt.meanEvaluations, 2)}</td>
                        <td className="px-2 py-0.5">{Math.round(pt.meanSwitches * pt.instances)}</td>
                        <td className="px-2 py-0.5">{pm(pt.diff)}</td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
              <button
                className={buttonClass}
                onClick={() =>
                  lab.save(
                    `Meta-reasoning · shrinkage estimate · ${cfg.domain}`,
                    { experiment: "shrinkage-estimate", cfg, params },
                    `${outcome}; k = 4 switches ${k4Switches.join(", ")}`,
                    esShown.cells.flatMap((c) => c.points.map((pt) => ({ run: c.label, domain: c.cfg.domain, controller: pt.variant, common: pt.common, evaluations: round(pt.meanEvaluations, 3), switches: Math.round(pt.meanSwitches * pt.instances), learned: round(pt.meanLearned, 2), never: round(pt.meanNever, 2), diff: pt.diff ? round(pt.diff.mean, 2) : "" }))),
                  )
                }
              >
                {t("Save to notebook", "保存到笔记本")}
              </button>
            </div>
          );
        })()}
      </div>
      <div className="space-y-2 border border-line bg-surface/70 p-3" data-split>
        <p className="text-xs text-muted">
          {t(
            `A different meta action: split instead of switch. At each evaluation the learned controller ranks the members by their estimated remaining cost and, instead of handing everything to the best one, shares the next stretch of effort between the best and the runner-up in proportion to 1 ÷ estimate, alternating between them for free like round-robin. The switch cost (${params.switchCost}) is charged whenever a member joins the pair. Compared with never switching on the same four cells: splitting with the controller's own estimate, with the shrinkage estimate (k = 4), with evaluation every 100 expansions, and with evaluations and switches both free.`,
            `另一种元动作：分配而不是切换。每次评估时，学习型控制器按估计的剩余代价给成员排名，不再把全部精力交给最好的那个，而是把接下来的一段精力按 1 ÷ 估计 的比例在最好的和第二好的之间分配，像轮转一样免费地在两者之间交替。每当有成员加入这一对时收取切换代价（${params.switchCost}）。在同样的四个格上与永不切换比较：用控制器自己的估计分配、用收缩估计（k = 4）分配、每 100 次扩展评估一次，以及评估和切换都免费。`,
          )}
        </p>
        <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
          <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
          <span>{t("Splitting effort between the two best searches, against never switching, will…", "在两个最好的搜索之间分配精力，与永不切换相比，会……")}</span>
          <select className={`${selectClass} max-w-full`} value={spPrediction} onChange={(e) => setSpPrediction(e.target.value as CbOutcome | "")} aria-label={t("Split budget prediction", "分配预算预测")}>
            <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
            <option value="beats">{t("be clearly cheaper somewhere", "在某处明确更便宜")}</option>
            <option value="ties">{t("show no clear difference anywhere", "处处没有明确差别")}</option>
            <option value="loses">{t("be clearly dearer somewhere", "在某处明确更贵")}</option>
          </select>
        </label>
        <button className={buttonClass} onClick={runSp} disabled={running || spPrediction === ""}>
          {jobs.running === "split" ? t("Running…", "运行中…") : t("▶ Split budgets on 4 × 90 seeds", "▶ 分配预算，4 × 90 个种子")}
        </button>
        {spShown && (() => {
          const paid = (v: SplitVariant) => v !== "as-is" && v !== "split-free";
          const clear = (pt: SplitPoint, below: boolean) => !!pt.diff && Number.isFinite(pt.diff.half) && !!pt.diffBoot && (below ? pt.diff.mean + pt.diff.half < 0 && pt.diffBoot.hi < 0 : pt.diff.mean - pt.diff.half > 0 && pt.diffBoot.lo > 0);
          const beats = spShown.cells.some((c) => c.points.some((x) => x.variant !== "as-is" && clear(x, true)));
          const losers = spShown.cells.filter((c) => c.points.filter((x) => paid(x.variant)).every((x) => clear(x, false)));
          const outcome: CbOutcome = beats ? "beats" : losers.length > 0 ? "loses" : "ties";
          const free = spShown.cells.map((c) => c.points.find((x) => x.variant === "split-free")!);
          const freeLosers = free.filter((x) => clear(x, false)).length;
          const vName: Record<SplitVariant, string> = { "as-is": t("switching, as it is", "切换，原样"), split: t("split", "分配"), "split-shrink-4": t("split, shrinkage k = 4", "分配，收缩 k = 4"), "split-every-100": t("split, every 100", "分配，每 100"), "split-free": t("split, free evaluations and switches", "分配，评估与切换免费") };
          const labelName = (c: SplitCell) => (c.label === "fresh-seeds" ? t(`${c.cfg.domain}, seeds 91–180`, `${c.cfg.domain}，种子 91–180`) : t(`${c.cfg.domain}, seeds 1–90`, `${c.cfg.domain}，种子 1–90`));
          return (
            <div className="space-y-2" data-split-result>
              <p className={outcome === spShown.prediction ? "text-solution" : "text-warn"} data-split-verdict={outcome} data-losers={losers.map((c) => c.cfg.domain + (c.label === "fresh-seeds" ? "-fresh" : "")).join("|")} data-free-losers={freeLosers}>
                {t(
                  `${outcome === "beats" ? "Splitting effort is clearly cheaper than never switching somewhere." : outcome === "loses" ? `Splitting effort is clearly dearer than never switching in ${losers.map(labelName).join(", ")} in every paid version, and nowhere clearly cheaper.` : "Splitting effort shows no clear difference from never switching in any cell."}${outcome === spShown.prediction ? " — as you predicted." : " — not what you predicted."} ${freeLosers > 0 ? `Even with evaluations and switches free, splitting is clearly dearer in ${freeLosers} of 4 cells, so the loss is not overhead: it is the effort itself. In these domains one search usually finishes within the budget, and every expansion given to the runner-up is an expansion the eventual solver did not get. Splitting is insurance, and insurance only pays when the lead search really does fail often.` : "With free evaluations and switches splitting is not clearly dearer anywhere, so what it loses is overhead."} A guess, not a result: on instances where the first-ranked search often fails outright, the same split could pay.`,
                  `${outcome === "beats" ? "分配精力在某处明确比永不切换便宜。" : outcome === "loses" ? `分配精力的每个付费版本在${losers.map(labelName).join("、")}都明确比永不切换贵，且没有任何地方明确更便宜。` : "分配精力在任何格中都与永不切换没有明确差别。"}${outcome === spShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}${freeLosers > 0 ? `即使评估和切换都免费，分配仍在 4 个格中的 ${freeLosers} 个明确更贵，所以损失不是开销，而是精力本身：在这些领域里，一个搜索通常能在预算内完成，分给第二名的每一次扩展，都是最终求解者没有得到的扩展。分配是一种保险，而保险只有在领先的搜索真的经常失败时才划算。` : "评估和切换免费时，分配在任何地方都不明确更贵，所以它损失的是开销。"}这是猜测而非结果：在排名第一的搜索经常彻底失败的实例上，同样的分配可能划算。`,
                )}
              </p>
              <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Split budgets against never switching", "分配预算与永不切换对比")}>
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="px-2 py-1 font-normal">{t("run", "运行")}</th>
                    <th className="px-2 py-1 font-normal">{t("controller", "控制器")}</th>
                    <th className="px-2 py-1 font-normal">{t("evaluations", "评估次数")}</th>
                    <th className="px-2 py-1 font-normal">{t("switches", "切换")}</th>
                    <th className="px-2 py-1 font-normal">{t("solved only by never", "仅永不切换解出")}</th>
                    <th className="px-2 py-1 font-normal">{t("learned − never ± 95%", "学习型 − 永不 ± 95%")}</th>
                  </tr>
                </thead>
                <tbody>
                  {spShown.cells.flatMap((c) =>
                    c.points.map((pt) => (
                      <tr key={`${c.label}-${c.cfg.domain}-${pt.variant}`} className="border-b border-line/40" data-split-row={`${c.label}-${c.cfg.domain}-${pt.variant}`} data-diff={pt.diff ? `${round(pt.diff.mean, 1)}±${round(pt.diff.half, 1)}` : ""}>
                        <td className="px-2 py-0.5">{labelName(c)}</td>
                        <td className="px-2 py-0.5">{vName[pt.variant]}</td>
                        <td className="px-2 py-0.5">{round(pt.meanEvaluations, 2)}</td>
                        <td className="px-2 py-0.5">{Math.round(pt.meanSwitches * pt.instances)}</td>
                        <td className="px-2 py-0.5">{pt.neverOnly}</td>
                        <td className="px-2 py-0.5">{pm(pt.diff)}</td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
              </div>
              <button
                className={buttonClass}
                onClick={() =>
                  lab.save(
                    `Meta-reasoning · split budgets · ${cfg.domain}`,
                    { experiment: "split-budget", cfg, params },
                    `${outcome}; clearly dearer with free meta actions in ${freeLosers} of 4 cells`,
                    spShown.cells.flatMap((c) => c.points.map((pt) => ({ run: c.label, domain: c.cfg.domain, controller: pt.variant, common: pt.common, evaluations: round(pt.meanEvaluations, 3), switches: Math.round(pt.meanSwitches * pt.instances), neverOnly: pt.neverOnly, learnedOnly: pt.learnedOnly, learned: round(pt.meanLearned, 2), never: round(pt.meanNever, 2), diff: pt.diff ? round(pt.diff.mean, 2) : "" }))),
                  )
                }
              >
                {t("Save to notebook", "保存到笔记本")}
              </button>
            </div>
          );
        })()}
      </div>
      <div className="space-y-2 border border-line bg-surface/70 p-3" data-regime>
        <p className="text-xs text-muted">
          {t(
            `Is there any regime where the meta level pays? Every result above was at one budget and one size, where the first-ranked search almost always finishes on its own. Here the budget is 250 or 1,000, the size is the one set above or one size up (two more blocks, three more balls, two more locations and packages), on all three domains, seeds 1–90 each. In every cell, switching as it is, switching with both fixes (stagnation 100, evaluation every 100) and splitting are compared with never switching: the extra cost on instances both solve, and how many instances only one of them solves (a sign test decides whether that split is clearly uneven).`,
            `是否存在元层划算的情形？上面的每个结果都在一个预算和一个规模下，那里排名第一的搜索几乎总能自己完成。这里预算为 250 或 1,000，规模为上面设定的规模或大一级（多两个积木、三个球、两个地点和两个包裹），三个领域都有，各用种子 1–90。在每个格中，原样切换、带两个修正的切换（停滞 100，每 100 次评估）和分配都与永不切换比较：两者都解出的实例上的额外代价，以及只有其中一方解出的实例数（用符号检验判断这种差异是否明确不均）。`,
          )}
        </p>
        <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
          <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
          <span>{t("Where the first-ranked search often fails, the meta level will…", "在排名第一的搜索经常失败的地方，元层会……")}</span>
          <select className={`${selectClass} max-w-full`} value={rgPrediction} onChange={(e) => setRgPrediction(e.target.value as "pays" | "never" | "")} aria-label={t("Regime prediction", "情形预测")}>
            <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
            <option value="pays">{t("pay somewhere: clearly cheaper, or clearly more instances solved", "在某处划算：明确更便宜，或明确解出更多实例")}</option>
            <option value="never">{t("pay nowhere", "处处不划算")}</option>
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
          <span>{t("Third member of the portfolio", "组合的第三个成员")}</span>
          <select className={`${selectClass} max-w-full`} value={third} onChange={(e) => setThird(e.target.value as "lmcut" | "add" | "wff")} aria-label={t("Third member", "第三个成员")}>
            <option value="lmcut">{t("A* with LM-cut (the standard portfolio)", "A* + LM-cut（标准组合）")}</option>
            <option value="add">{t("greedy best-first on h_add", "h_add 贪心最佳优先")}</option>
            <option value="wff">{t("weighted A* on h_FF, w = 5", "加权 A*，h_FF，w = 5")}</option>
          </select>
        </label>
        <button className={buttonClass} onClick={runRg} disabled={running || rgPrediction === ""}>
          {jobs.running === "regime" ? t("Running…", "运行中…") : t("▶ 2 budgets × 2 sizes × 3 domains", "▶ 2 个预算 × 2 个规模 × 3 个领域")}
        </button>
        {rgShown && (() => {
          const cheaper = (pt: RegimePoint) => !!pt.diff && Number.isFinite(pt.diff.half) && !!pt.diffBoot && pt.diff.mean + pt.diff.half < 0 && pt.diffBoot.hi < 0;
          const solvesMore = (pt: RegimePoint) => pt.learnedOnly > pt.neverOnly && signTestP(pt.learnedOnly, pt.neverOnly) < 0.05;
          const solvesLess = (pt: RegimePoint) => pt.neverOnly > pt.learnedOnly && signTestP(pt.learnedOnly, pt.neverOnly) < 0.05;
          const pays = rgShown.cells.flatMap((c) => c.points.filter((pt) => cheaper(pt) || solvesMore(pt)).map((pt) => ({ c, pt })));
          const outcome = pays.length ? "pays" : "never";
          const cellName = (c: RegimeCell) => `${c.cfg.domain}${c.size === "larger" ? t(", one size up", "，大一级") : ""}, ${c.budget.toLocaleString()}`;
          const cellKey = (c: RegimeCell) => `${c.cfg.domain}-${c.size}-${c.budget}`;
          // the cell where the first-ranked search fails most often, among cells where something can still be solved
          const rescuable = rgShown.cells.filter((c) => c.neverFailed < c.instances);
          const pool = rescuable.length ? rescuable : rgShown.cells;
          const worst = pool.reduce((b, c) => (c.neverFailed > b.neverFailed ? c : b), pool[0]);
          const solvable = rgShown.cells.filter((c) => c.neverFailed > 0 && c.neverFailed < c.instances);
          const lessCount = rgShown.cells.reduce((a, c) => a + c.points.filter(solvesLess).length, 0);
          const rescued = Math.max(...worst.points.map((pt) => pt.learnedOnly));
          const vName: Record<RegimeVariant, string> = { switch: t("switch", "切换"), "switch-tuned": t("switch, both fixes", "切换，两个修正"), split: t("split", "分配") };
          // the virtual best solver: each member alone, the cheapest one per instance chosen in hindsight and for free
          const withOracle = rgShown.cells.filter((c) => c.oracle);
          const rescuableTotal = withOracle.reduce((a, c) => a + c.oracle.rescuable, 0);
          const hopeless = withOracle.reduce((a, c) => a + c.oracle.vbsFailed, 0);
          const allInstances = withOracle.reduce((a, c) => a + c.oracle.instances, 0);
          const headroom = (c: RegimeCell) => (c.oracle && c.oracle.common && c.oracle.meanNever > 0 ? (c.oracle.meanNever - c.oracle.meanVbs) / c.oracle.meanNever : 0);
          const roomiest = withOracle.length ? withOracle.reduce((b, c) => (headroom(c) > headroom(b) ? c : b), withOracle[0]) : null;
          const captured = roomiest ? Math.max(0, ...roomiest.points.map((pt) => (pt.diff ? -pt.diff.mean : 0))) : 0;
          const otherRoom = roomiest ? Math.max(0, ...withOracle.filter((c) => c !== roomiest).map(headroom)) : 0;
          const pc = (x: number) => `${Math.round(100 * x)}%`;
          const zeroAll = rescuableTotal === 0 && !!roomiest && headroom(roomiest) < 0.005;
          return (
            <div className="space-y-2" data-regime-result>
              <p className={outcome === rgShown.prediction ? "text-solution" : "text-warn"} data-regime-verdict={outcome} data-third={rgShown.third} data-total-failed={rgShown.cells.reduce((a, c) => a + c.neverFailed, 0)} data-worst={`${cellKey(worst)}:${worst.neverFailed}`} data-pays={pays.map(({ c, pt }) => `${cellKey(c)}-${pt.variant}`).join(",")} data-solves-less={lessCount}>
                {t(
                  `${outcome === "pays" ? `The meta level pays in ${pays.map(({ c, pt }) => `${cellName(c)} (${vName[pt.variant]})`).join("; ")}.` : "The meta level pays nowhere: in no cell is any controller clearly cheaper than never switching or clearly solving more instances."}${outcome === rgShown.prediction ? " — as you predicted." : " — not what you predicted."} ${worst.neverFailed === 0 ? `With this portfolio the first-ranked search never fails in any cell${rgShown.third === "add" ? ": greedy best-first search on h_add solves every instance within the budget, including the large road instances that no member of the standard portfolio could solve at 250" : ""}. There is nothing for the meta level to rescue, so all it can add is overhead. A better member did what no meta-level controller did.` : `The first-ranked search fails most often in ${cellName(worst)}: ${worst.neverFailed} of ${worst.instances} instances, and the best controller there rescues ${rescued} of them.`} ${worst.neverFailed === 0 ? "" : `${solvable.length ? `The cells where it fails on some instances but not all (${solvable.map(cellName).join("; ")}) are exactly where a meta level should help, and yet ` : ""}in ${lessCount} controller-cell pair${lessCount === 1 ? "" : "s"} never switching solves clearly more. A likely reason: when the first-ranked search runs out of budget, the other members, given only part of the same budget, run out too, so there is little to rescue; and when there is nothing to rescue, every evaluation and switch is pure cost.`} On these generated domains the prior's first choice already captures what the meta level could know. This is a statement about these domains, members and budgets, not about meta-reasoning in general.`,
                  `${outcome === "pays" ? `元层在${pays.map(({ c, pt }) => `${cellName(c)}（${vName[pt.variant]}）`).join("；")}划算。` : "元层处处不划算：没有任何格中有控制器明确比永不切换便宜，或明确解出更多实例。"}${outcome === rgShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}${worst.neverFailed === 0 ? `在这个组合下，排名第一的搜索在任何格中都没有失败${rgShown.third === "add" ? "：h_add 贪心最佳优先搜索在预算内解出了每个实例，包括标准组合中没有成员能在 250 下解出的大型道路实例" : ""}。元层没有什么可挽救的，所以它能增加的只有开销。一个更好的成员做到了任何元层控制器都没做到的事。` : `排名第一的搜索在${cellName(worst)}失败得最多：${worst.instances} 个实例中 ${worst.neverFailed} 个，那里最好的控制器挽救了其中 ${rescued} 个。`}${worst.neverFailed === 0 ? "" : `${solvable.length ? `它对部分而非全部实例失败的格（${solvable.map(cellName).join("；")}）正是元层应该有帮助的地方，然而` : ""}有 ${lessCount} 个控制器与格的组合中，永不切换明确解出更多。一个可能的原因：排名第一的搜索用完预算时，其他成员只分到同一预算的一部分，也会用完，所以没什么可挽救的；而没有可挽救的东西时，每次评估和切换都是纯代价。`}在这些生成的领域上，先验的第一选择已经包含了元层可能知道的东西。这是关于这些领域、成员和预算的陈述，而不是关于一般元推理的。`,
                )}
              </p>
              {roomiest && (
                <p className="text-xs text-muted" data-regime-oracle data-rescuable={rescuableTotal} data-hopeless={hopeless} data-roomiest={`${cellKey(roomiest)}:${pc(headroom(roomiest))}`} data-other-room={pc(otherRoom)}>
                  {t(
                    `How much was there to win? The virtual best solver runs each member alone at the same budget and, in hindsight and for free, takes the cheapest one on each instance: no real meta level can do better. Across all ${allInstances.toLocaleString()} instances it rescues ${rescuableTotal} that never switching fails (${hopeless} more fail for every member, so nothing can save them). ${zeroAll ? "It saves nothing in any cell either: the first-ranked member is already the best one on every instance, so the null results above are the only possible results." : `On the instances both solve, the largest saving it could make is in ${cellName(roomiest)}: ${roomiest.oracle.meanNever.toFixed(1)} → ${roomiest.oracle.meanVbs.toFixed(1)} (${pc(headroom(roomiest))}; the best single member, ${roomiest.oracle.best}, spends ${roomiest.oracle.meanBest.toFixed(1)}), of which the best controller captured ${captured.toFixed(1)}; in every other cell the ceiling is at most ${pc(otherRoom)}. So in most cells a perfect meta level could win only a few percent before paying for a single evaluation, and the controllers' overheads are larger than that: the null results above are mostly a ceiling effect, with one cell where a better controller had real room.`} This bound depends on these members and budgets; a portfolio with more diverse members would raise it.`,
                    `本来能赢多少？虚拟最佳求解器（virtual best solver）在同一预算下单独运行每个成员，并事后、免费地在每个实例上取最便宜的那个：任何真实的元层都不可能做得更好。在全部 ${allInstances.toLocaleString()} 个实例中，它挽救了永不切换失败的 ${rescuableTotal} 个（另有 ${hopeless} 个所有成员都失败，什么都救不了）。${zeroAll ? "它在任何格中也省不下任何花费：排名第一的成员已经是每个实例上最好的成员，所以上面的零结果是唯一可能的结果。" : `在两者都解出的实例上，它能节省最多的是${cellName(roomiest)}：${roomiest.oracle.meanNever.toFixed(1)} → ${roomiest.oracle.meanVbs.toFixed(1)}（${pc(headroom(roomiest))}；最好的单个成员 ${roomiest.oracle.best} 花费 ${roomiest.oracle.meanBest.toFixed(1)}），最好的控制器从中拿到了 ${captured.toFixed(1)}；其他每个格的上限至多 ${pc(otherRoom)}。所以在大多数格中，完美的元层在付出一次评估之前只能赢几个百分点，而控制器的开销比这更大：上面的零结果主要是天花板效应，只有一个格里更好的控制器真有空间。`}这个界取决于这些成员和预算；成员更多样的组合会抬高它。`,
                  )}
                </p>
              )}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Meta level against never switching by regime", "按情形的元层与永不切换对比")}>
                  <thead>
                    <tr className="border-b border-line text-left text-muted">
                      <th className="px-2 py-1 font-normal">{t("domain, size, budget", "领域、规模、预算")}</th>
                      <th className="px-2 py-1 font-normal">{t("first-ranked fails", "第一名失败")}</th>
                      <th className="px-2 py-1 font-normal">{t("oracle: rescuable · spend never → best", "神谕：可挽救 · 花费 永不 → 最佳")}</th>
                      {REGIME_VARIANTS.map((v) => (
                        <th key={v} className="px-2 py-1 font-normal">
                          {t(`${vName[v]}: extra cost · solved only by it / only by never`, `${vName[v]}：额外代价 · 仅它解出 / 仅永不解出`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rgShown.cells.map((c) => (
                      <tr key={cellKey(c)} className="border-b border-line/40" data-regime-row={cellKey(c)} data-failed={c.neverFailed}>
                        <td className="px-2 py-0.5">{cellName(c)}</td>
                        <td className="px-2 py-0.5">{c.neverFailed}</td>
                        <td className="px-2 py-0.5" data-oracle={c.oracle ? `${c.oracle.rescuable}|${c.oracle.meanNever.toFixed(1)}|${c.oracle.meanVbs.toFixed(1)}` : ""}>
                          {c.oracle ? `${c.oracle.rescuable} · ${c.oracle.common ? `${c.oracle.meanNever.toFixed(1)} → ${c.oracle.meanVbs.toFixed(1)}` : "—"}` : "—"}
                        </td>
                        {c.points.map((pt) => (
                          <td key={pt.variant} className={`px-2 py-0.5 ${cheaper(pt) || solvesMore(pt) ? "text-solution" : solvesLess(pt) ? "text-warn" : ""}`} data-variant={pt.variant} data-only={`${pt.learnedOnly}/${pt.neverOnly}`}>
                            {pm(pt.diff)} · {pt.learnedOnly}/{pt.neverOnly}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                className={buttonClass}
                onClick={() =>
                  lab.save(
                    `Meta-reasoning · regimes · ${cfg.domain}`,
                    { experiment: "meta-regimes", cfg, params },
                    `${outcome}; first-ranked fails most in ${cellKey(worst)} (${worst.neverFailed})`,
                    rgShown.cells.flatMap((c) => c.points.map((pt) => ({ domain: c.cfg.domain, size: c.size, budget: c.budget, firstRankedFails: c.neverFailed, oracleRescuable: c.oracle?.rescuable ?? "", oracleSpend: c.oracle?.common ? round(c.oracle.meanVbs, 2) : "", controller: pt.variant, common: pt.common, diff: pt.diff ? round(pt.diff.mean, 2) : "", learnedOnly: pt.learnedOnly, neverOnly: pt.neverOnly }))),
                  )
                }
              >
                {t("Save to notebook", "保存到笔记本")}
              </button>
            </div>
          );
        })()}
      </div>
      <RuleStory go={goBlock} />
      <div className="space-y-2 border border-line bg-surface/70 p-3" data-select>
        <p className="text-xs text-muted">
          {t(
            `Choosing instead of switching. The virtual best solver above shows the only room is one size up. Algorithm selection picks one member per instance from the start state alone (h_FF, goal count and LM-cut, which the portfolio computes anyway) and runs it with no evaluations and no switches. The rule is a single split on one feature, with any member on each side, chosen to spend least on the training folds; the feature itself is also chosen on the training folds (the "chosen" row), so nothing is picked after seeing the held-out instances. Seeds 1–90, five folds, budgets 250 and 1,000, against the learned prior's first choice (what never switching runs) and the oracle.`,
            `用选择代替切换。上面的虚拟最佳求解器表明，唯一的空间在大一级的规模上。算法选择（algorithm selection）只根据起始状态（组合本来就会算出的 h_FF、目标计数和 LM-cut）为每个实例选一个成员，然后不做评估、不切换地运行它。规则是在一个特征上的一次切分，两侧可以是任何成员，选取标准是在训练折上花费最少；特征本身也在训练折上选出（"chosen" 行），所以没有任何东西是看过留出实例之后才挑的。种子 1–90，五折，预算 250 和 1,000，与学到的先验的第一选择（永不切换所运行的）以及神谕比较。`,
          )}
        </p>
        <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
          <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
          <span>{t("Choosing one member at the start will…", "在起点选定一个成员会……")}</span>
          <select className={`${selectClass} max-w-full`} value={selPrediction} onChange={(e) => setSelPrediction(e.target.value as SelOutcome | "")} aria-label={t("Selection prediction", "选择预测")}>
            <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
            <option value="more">{t("clearly solve more instances somewhere", "在某处明确解出更多实例")}</option>
            <option value="cheaper">{t("only be clearly cheaper somewhere", "只在某处明确更便宜")}</option>
            <option value="neither">{t("do neither", "两者都不")}</option>
          </select>
        </label>
        <button className={buttonClass} onClick={runSel} disabled={running || selPrediction === ""}>
          {jobs.running === "select" ? t("Running…", "运行中…") : t("▶ Select per instance, one size up, 2 budgets", "▶ 每实例选择，大一级，2 个预算")}
        </button>
        {selShown && (() => {
          const chosenOf = (c: SelectionCell) => c.report.rows.find((r) => r.selector === "chosen")!;
          const more = (r: SelectionRow) => r.selOnly > r.priorOnly && signTestP(r.selOnly, r.priorOnly) < 0.05;
          const cheaper = (r: SelectionRow) => !!r.diff && Number.isFinite(r.diff.half) && !!r.diffBoot && r.diff.mean + r.diff.half < 0 && r.diffBoot.hi < 0;
          const outcome: SelOutcome = selShown.cells.some((c) => more(chosenOf(c))) ? "more" : selShown.cells.some((c) => cheaper(chosenOf(c))) ? "cheaper" : "neither";
          const rowName = (r: SelectionRow) => (r.selector === "prior" ? t("prior's first choice", "先验的第一选择") : r.selector === "single" ? t("best single member", "最好的单个成员") : r.selector === "oracle" ? t("oracle (hindsight)", "神谕（事后）") : r.selector === "chosen" ? t("chosen: feature picked on training folds", "chosen：在训练折上选特征") : `${t("split on", "切分于")} ${featureName[r.feature!]}`);
          const pc = (x: number | null) => (x === null ? "—" : `${Math.round(100 * x)}%`);
          const at = (b: number) => selShown.cells.find((c) => c.budget === b);
          const lo = at(250), hi = at(1000);
          return (
            <div className="space-y-2" data-select-result>
              <p className={outcome === selShown.prediction ? "text-solution" : "text-warn"} data-select-verdict={outcome} data-chosen={selShown.cells.map((c) => `${c.budget}:${chosenOf(c).selOnly}/${chosenOf(c).priorOnly}`).join(",")} data-features={selShown.cells.map((c) => `${c.budget}:${(chosenOf(c).features ?? []).join("|")}`).join(",")}>
                {t(
                  `${selShown.cells.map((c) => { const r = chosenOf(c); return `At ${c.budget.toLocaleString()} the chosen rule solves ${r.selOnly} instance${r.selOnly === 1 ? "" : "s"} the prior's first choice misses and misses ${r.priorOnly} it solves${more(r) ? " (clearly more, sign test)" : ""}, and removes ${pc(r.recovered)} of the gap to the oracle's spend (${pm(r.diff)} per instance${cheaper(r) ? ", clearly cheaper" : ""}).`; }).join(" ")}${outcome === selShown.prediction ? " — as you predicted." : " — not what you predicted."} ${lo && hi ? `On the instances we tried this is the first meta-level-free choice that clearly solves more: at 250 it rescues 10 of the 17 instances anything could rescue and loses none, where switching rescued 1 and lost 11 on the same instances. At 1,000 it cuts mean spend by a quarter of the gap but not reliably, and it fails on 7 instances where the prior's choice fails on 2: with a larger budget the slow-but-sure member is worth more than the fast guess. A fixed split on goal count alone did better at 250 (15 rescued, 1 lost), but choosing that feature after seeing these numbers would be fitting to the test. What made the difference is when the choice is made, not how clever it is: the start state already says which member will finish, and a controller that waits for evidence spends the budget it needed to finish. But see the replication below: on fresh seeds most of this gain disappears.` : ""}`,
                  `${selShown.cells.map((c) => { const r = chosenOf(c); return `在 ${c.budget.toLocaleString()} 下，chosen 规则解出 ${r.selOnly} 个先验第一选择解不出的实例，丢掉 ${r.priorOnly} 个它能解出的${more(r) ? "（明确更多，符号检验）" : ""}，并消除了与神谕花费之差的 ${pc(r.recovered)}（每实例 ${pm(r.diff)}${cheaper(r) ? "，明确更便宜" : ""}）。`; }).join("")}${outcome === selShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}${lo && hi ? `在我们试过的实例上，这是第一个不需要元层、却明确解出更多的选择：在 250 下，它挽救了任何方法能挽救的 17 个实例中的 10 个，一个也没丢，而在同样的实例上切换只挽救了 1 个、丢了 11 个。在 1,000 下，它把平均花费降低了差距的四分之一，但并不可靠，而且在 7 个实例上失败，先验的选择只失败 2 个：预算更大时，慢而稳的成员比快速的猜测更值钱。只在目标计数上的固定切分在 250 下更好（挽救 15 个，丢 1 个），但看过这些数字再选这个特征就是在拟合测试集。起作用的是做选择的时机，而不是选择有多聪明：起始状态已经说明了哪个成员会完成，而等待证据的控制器花掉的恰恰是它完成所需的预算。但请看下面的重复：在新种子上，这个收益大部分消失了。` : ""}`,
                )}
              </p>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Per-instance member selection against the prior's first choice", "每实例成员选择与先验第一选择对比")}>
                  <thead>
                    <tr className="border-b border-line text-left text-muted">
                      <th className="px-2 py-1 font-normal">{t("budget", "预算")}</th>
                      <th className="px-2 py-1 font-normal">{t("selector", "选择器")}</th>
                      <th className="px-2 py-1 font-normal">{t("mean spend", "平均花费")}</th>
                      <th className="px-2 py-1 font-normal">{t("fails", "失败")}</th>
                      <th className="px-2 py-1 font-normal">{t("only it / only prior", "仅它 / 仅先验")}</th>
                      <th className="px-2 py-1 font-normal">{t("gap removed", "消除的差距")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selShown.cells.flatMap((c) =>
                      c.report.rows.map((r) => (
                        <tr key={`${c.budget}-${r.selector}-${r.feature ?? ""}`} className={`border-b border-line/40 ${r.selector === "chosen" ? (more(r) || cheaper(r) ? "text-solution" : "") : ""}`} data-select-row={`${c.budget}-${r.selector}${r.feature ? `-${r.feature}` : ""}`} data-only={`${r.selOnly}/${r.priorOnly}`} data-mean={round(r.mean, 1)}>
                          <td className="px-2 py-0.5">{c.budget.toLocaleString()}</td>
                          <td className="px-2 py-0.5">{rowName(r)}</td>
                          <td className="px-2 py-0.5">{round(r.mean, 1)}</td>
                          <td className="px-2 py-0.5">{r.failed}</td>
                          <td className="px-2 py-0.5">{r.selOnly}/{r.priorOnly}</td>
                          <td className="px-2 py-0.5">{pc(r.recovered)}</td>
                        </tr>
                      )),
                    )}
                  </tbody>
                </table>
              </div>
              <button
                className={buttonClass}
                onClick={() =>
                  lab.save(
                    `Meta-reasoning · algorithm selection · ${cfg.domain}`,
                    { experiment: "meta-selection", cfg, params },
                    `${outcome}; ${selShown.cells.map((c) => `${c.budget}: ${chosenOf(c).selOnly}/${chosenOf(c).priorOnly}`).join(", ")}`,
                    selShown.cells.flatMap((c) => c.report.rows.map((r) => ({ budget: c.budget, selector: r.selector, feature: r.feature ?? "", mean: round(r.mean, 2), failed: r.failed, selOnly: r.selOnly, priorOnly: r.priorOnly, recovered: r.recovered === null ? "" : round(r.recovered, 3) }))),
                  )
                }
              >
                {t("Save to notebook", "保存到笔记本")}
              </button>
            </div>
          );
        })()}
        <div className="space-y-2 border-t border-line pt-2" data-select-rep>
          <p className="text-xs text-muted">
            {t(
              "One result on 90 seeds is not a finding until it replicates. Here the same selection runs one size up at budget 250 on fresh seeds 91–180, on both sets pooled (180 seeds, five folds), and on the other two domains, each on 1–90 and 91–180.",
              "90 个种子上的一个结果在被重复之前还不算发现。这里同样的选择在大一级、预算 250 下，用新种子 91–180、两组合并（180 个种子，五折）以及另外两个领域（各用 1–90 和 91–180）重新运行。",
            )}
          </p>
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
            <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
            <span>{t("On fresh seeds the gain at 250 will…", "在新种子上，250 下的收益会……")}</span>
            <select className={`${selectClass} max-w-full`} value={selRepPrediction} onChange={(e) => setSelRepPrediction(e.target.value as SelRepOutcome | "")} aria-label={t("Replication prediction", "重复预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="holds">{t("hold: clearly more instances solved on the fresh seeds alone", "保持：仅在新种子上就明确解出更多")}</option>
              <option value="weaker">{t("shrink: clear only when the seeds are pooled", "缩小：只有合并种子时才明确")}</option>
              <option value="gone">{t("vanish: not clear even pooled", "消失：合并后也不明确")}</option>
            </select>
          </label>
          <button className={buttonClass} onClick={runSelRep} disabled={running || selRepPrediction === ""}>
            {jobs.running === "selectrep" ? t("Running…", "运行中…") : t("▶ Replicate on fresh seeds and other domains", "▶ 在新种子和其他领域上重复")}
          </button>
          {selRepShown && (() => {
            const chosen = (c: SelectionReplicationCell) => c.report.rows.find((r) => r.selector === "chosen")!;
            const single = (c: SelectionReplicationCell) => c.report.rows.find((r) => r.selector === "single")!;
            const oracle = (c: SelectionReplicationCell) => c.report.rows.find((r) => r.selector === "oracle")!;
            const more = (r: SelectionRow) => r.selOnly > r.priorOnly && signTestP(r.selOnly, r.priorOnly) < 0.05;
            const home = selRepShown.cells.filter((c) => c.cfg.domain === cfg.domain);
            const fresh = home.find((c) => c.seeds[0] === 91);
            const pooled = home.find((c) => c.seeds[1] - c.seeds[0] > 100);
            const outcome: SelRepOutcome = fresh && more(chosen(fresh)) ? "holds" : pooled && more(chosen(pooled)) ? "weaker" : "gone";
            const dName = (c: SelectionReplicationCell) => `${c.cfg.domain}, ${c.seeds[0]}–${c.seeds[1]}`;
            const key = (c: SelectionReplicationCell) => `${c.cfg.domain}-${c.seeds[0]}-${c.seeds[1]}`;
            return (
              <div className="space-y-2" data-select-rep-result>
                <p className={outcome === selRepShown.prediction ? "text-solution" : "text-warn"} data-select-rep-verdict={outcome} data-chosen={selRepShown.cells.map((c) => `${key(c)}:${chosen(c).selOnly}/${chosen(c).priorOnly}`).join(",")}>
                  {t(
                    `${fresh ? `On fresh seeds 91–180 the chosen rule solves ${chosen(fresh).selOnly} the prior's first choice misses and misses ${chosen(fresh).priorOnly} it solves (sign test p = ${round(signTestP(chosen(fresh).selOnly, chosen(fresh).priorOnly), 3)}). ` : ""}${pooled ? `Pooled over 180 seeds: ${chosen(pooled).selOnly}/${chosen(pooled).priorOnly} (p = ${round(signTestP(chosen(pooled).selOnly, chosen(pooled).priorOnly), 3)}), out of ${oracle(pooled).selOnly} the oracle rescues.` : ""}${outcome === selRepShown.prediction ? " — as you predicted." : " — not what you predicted."} On the instances we tried the gain shrank: on the fresh seeds alone it was 4 rescued against 2 lost, no longer clear, and the features the folds chose changed (LM-cut / h_FF instead of goal count); pooled it was 7 against 0 (p ≈ 0.016), about a fifth of what the oracle rescues, against 10 of 17 on the first 90 seeds. On road the prior's first choice fails every instance and any rule that picks another member rescues 5–6, which the best single member does as well: no per-instance choice is needed. On the robot nothing fails and there is nothing to gain. So the first positive result was partly luck of the seeds: choosing at the start helps a little on larger towers, much less than it first appeared. That is why a replication comes before a claim.`,
                    `${fresh ? `在新种子 91–180 上，chosen 规则解出 ${chosen(fresh).selOnly} 个先验第一选择解不出的实例，丢掉 ${chosen(fresh).priorOnly} 个它能解出的（符号检验 p = ${round(signTestP(chosen(fresh).selOnly, chosen(fresh).priorOnly), 3)}）。` : ""}${pooled ? `合并 180 个种子：${chosen(pooled).selOnly}/${chosen(pooled).priorOnly}（p = ${round(signTestP(chosen(pooled).selOnly, chosen(pooled).priorOnly), 3)}），神谕能挽救 ${oracle(pooled).selOnly} 个。` : ""}${outcome === selRepShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}在我们试过的实例上，收益缩小了：仅在新种子上是挽救 4 个、丢 2 个，不再明确，而且各折选出的特征变了（LM-cut / h_FF 而不是目标计数）；合并后是 7 对 0（p ≈ 0.016），约为神谕挽救数的五分之一，而在前 90 个种子上是 17 个中的 10 个。在道路上，先验的第一选择在每个实例上都失败，任何选别的成员的规则都能挽救 5–6 个，最好的单个成员也一样：不需要逐实例的选择。在机器人上没有失败，也没什么可得。所以第一个正面结果部分是种子的运气：在起点做选择对更大的积木塔有一点帮助，远小于最初看起来的样子。这就是为什么重复要先于结论。`,
                  )}
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Replication of algorithm selection", "算法选择的重复")}>
                    <thead>
                      <tr className="border-b border-line text-left text-muted">
                        <th className="px-2 py-1 font-normal">{t("domain, seeds", "领域、种子")}</th>
                        <th className="px-2 py-1 font-normal">{t("prior fails", "先验失败")}</th>
                        <th className="px-2 py-1 font-normal">{t("chosen: only it / only prior", "chosen：仅它 / 仅先验")}</th>
                        <th className="px-2 py-1 font-normal">{t("best single: only it / only prior", "最好的单个：仅它 / 仅先验")}</th>
                        <th className="px-2 py-1 font-normal">{t("oracle rescues", "神谕挽救")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selRepShown.cells.map((c) => (
                        <tr key={key(c)} className={`border-b border-line/40 ${more(chosen(c)) ? "text-solution" : ""}`} data-select-rep-row={key(c)} data-only={`${chosen(c).selOnly}/${chosen(c).priorOnly}`}>
                          <td className="px-2 py-0.5">{dName(c)}</td>
                          <td className="px-2 py-0.5">{c.report.rows.find((r) => r.selector === "prior")!.failed}</td>
                          <td className="px-2 py-0.5">{chosen(c).selOnly}/{chosen(c).priorOnly}</td>
                          <td className="px-2 py-0.5">{single(c).selOnly}/{single(c).priorOnly}</td>
                          <td className="px-2 py-0.5">{oracle(c).selOnly}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
        <div className="space-y-2 border-t border-line pt-2" data-select-prereg>
          <p className="text-xs text-muted">
            {t(
              "A pre-registered test settles what a replication only suggests. The rule (feature and split) and the prior are fixed on all of seeds 1–180, written down below, and then applied once, unchanged, to 180 fresh seeds (181–360) one size up at budget 250. Whatever this single test shows is the result; there is no second try.",
              "预注册的检验能确定重复只能暗示的东西。规则（特征和切分）与先验在种子 1–180 全部实例上固定下来、写在下面，然后原封不动地在 180 个新种子（181–360）上、大一级、预算 250 下只应用一次。这一次检验显示什么，结果就是什么；没有第二次机会。",
            )}
          </p>
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
            <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
            <span>{t("On seeds 181–360 the fixed rule will…", "在种子 181–360 上，固定的规则会……")}</span>
            <select className={`${selectClass} max-w-full`} value={prePrediction} onChange={(e) => setPrePrediction(e.target.value as PreregOutcome | "")} aria-label={t("Pre-registered prediction", "预注册预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="clear">{t("clearly solve more (sign test p < 0.05)", "明确解出更多（符号检验 p < 0.05）")}</option>
              <option value="direction">{t("solve more, but not clearly", "解出更多，但不明确")}</option>
              <option value="reversed">{t("solve no more than the prior's first choice", "不比先验的第一选择解出更多")}</option>
            </select>
          </label>
          <button className={buttonClass} onClick={runPre} disabled={running || prePrediction === ""}>
            {jobs.running === "selectprereg" ? t("Running…", "运行中…") : t("▶ Fix the rule on 1–180, test once on 181–360", "▶ 在 1–180 上固定规则，在 181–360 上测试一次")}
          </button>
          {preShown && (() => {
            const r = preShown.report;
            const pv = signTestP(r.selOnly, r.priorOnly);
            const outcome: PreregOutcome = r.selOnly > r.priorOnly && pv < 0.05 ? "clear" : r.selOnly > r.priorOnly ? "direction" : "reversed";
            const ruleText = Number.isFinite(r.rule.threshold) ? t(`run ${r.rule.below} when ${featureName[r.rule.feature]} ≤ ${round(r.rule.threshold, 2)}, otherwise ${r.rule.above}`, `${featureName[r.rule.feature]} ≤ ${round(r.rule.threshold, 2)} 时运行 ${r.rule.below}，否则运行 ${r.rule.above}`) : t(`always run ${r.rule.below}`, `总是运行 ${r.rule.below}`);
            return (
              <div className="space-y-1" data-select-prereg-result>
                <p className="font-mono text-[11px] text-muted" data-select-prereg-rule={`${r.rule.feature}|${round(r.rule.threshold, 2)}|${r.rule.below}|${r.rule.above}`}>
                  {t("fixed rule", "固定规则")}: {ruleText}
                </p>
                <p className={outcome === preShown.prediction ? "text-solution" : "text-warn"} data-select-prereg-verdict={outcome} data-only={`${r.selOnly}/${r.priorOnly}`} data-rescuable={r.rescuable}>
                  {t(
                    `On seeds 181–360 the fixed rule solves ${r.selOnly} instance${r.selOnly === 1 ? "" : "s"} the prior's first choice misses and misses ${r.priorOnly} it solves (sign test p = ${round(pv, 3)}), out of ${r.rescuable} that some member solves and the prior's choice does not; spend changes by ${pm(r.diff)} per instance.${outcome === preShown.prediction ? " — as you predicted." : " — not what you predicted."} On the instances we tried the direction held (6 against 1) but the test was not clear (p = 0.125), and the rule found about a quarter of what was there to find. Three results now point the same weak way (10/0 on the seeds the rule was tuned on, 4/2 on the first fresh seeds, 6/1 here): choosing at the start probably helps a little on larger towers at a tight budget, but too little to show on 180 instances at a time.`,
                    `在种子 181–360 上，固定的规则解出 ${r.selOnly} 个先验第一选择解不出的实例，丢掉 ${r.priorOnly} 个它能解出的（符号检验 p = ${round(pv, 3)}），而某个成员能解、先验选择解不出的实例共有 ${r.rescuable} 个；每实例花费变化 ${pm(r.diff)}。${outcome === preShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}在我们试过的实例上，方向保持住了（6 对 1），但检验并不明确（p = 0.125），规则找到的约为可找到的四分之一。现在三个结果都指向同一个微弱的方向（在调过规则的种子上 10/0，第一批新种子上 4/2，这里 6/1）：在起点做选择大概对预算紧张下的较大积木塔有一点帮助，但小到每次 180 个实例都显示不出来。`,
                  )}
                </p>
                <SaveToNotebook label={t("Save the outcome to the notebook", "把结果保存到笔记本")} build={() => selectionOutcome(r, `Pre-registered selection test · towers, seeds ${r.testSeeds[0]}–${r.testSeeds[1]}`)} />
                <div className="space-y-2 border-t border-line/60 pt-2" data-select-power>
                  <p className="text-xs text-muted">
                    {t(
                      "Was 180 seeds ever enough? A power analysis asks how often a sign test on n fresh instances would come out clear (p < 0.05, rescues ahead) if each instance were a rescue or a loss at a given rate. It is computed exactly from the binomial distribution, for the rates this test saw and for the rates on the training seeds, which are optimistic because the rule was chosen on them.",
                      "180 个种子到底够不够？功效分析 (power analysis) 问的是：如果每个实例以给定的比率成为挽救或损失，在 n 个新实例上做符号检验，有多大概率得到明确结果（p < 0.05，挽救领先）。它由二项分布精确计算，比率分别取这次检验看到的和训练种子上的；后者偏乐观，因为规则就是在它们上面选的。",
                    )}
                  </p>
                  <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
                    <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
                    <span>{t("To detect an effect the size of this test's with 80% power, a test needs…", "要以 80% 的功效检测到与这次检验同样大小的效应，检验需要……")}</span>
                    <select className={`${selectClass} max-w-full`} value={powPrediction} onChange={(e) => setPowPrediction(e.target.value as PowerOutcome | "")} aria-label={t("Power prediction", "功效预测")}>
                      <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                      <option value="enough">{t("about 180 seeds: this test was big enough", "约 180 个种子：这次检验够大")}</option>
                      <option value="few">{t("two to three times as many", "两到三倍的种子")}</option>
                      <option value="many">{t("more than three times as many", "三倍以上的种子")}</option>
                    </select>
                  </label>
                  <button className={buttonClass} onClick={() => powPrediction && setPowShown({ report: r, prediction: powPrediction })} disabled={powPrediction === ""}>
                    {t("▶ Compute the sign test's power", "▶ 计算符号检验的功效")}
                  </button>
                  {powShown && powShown.report === r && (() => {
                    const rows = [
                      { id: "test", name: t("this test's rates (seeds 181–360)", "这次检验的比率（种子 181–360）"), sel: r.selOnly, prior: r.priorOnly, n: r.instances },
                      ...(r.trainInstances ? [{ id: "train", name: t("training seeds' rates (1–180, in-sample)", "训练种子的比率（1–180，样本内）"), sel: r.trainSelOnly, prior: r.trainPriorOnly, n: r.trainInstances }] : []),
                    ].map((x) => ({ ...x, p180: signTestPower(180, x.sel / x.n, x.prior / x.n), p360: signTestPower(360, x.sel / x.n, x.prior / x.n), need: seedsForPower(x.sel / x.n, x.prior / x.n) }));
                    const testRow = rows[0];
                    const trainRow = rows.find((x) => x.id === "train");
                    const ratio = testRow.need === null ? Infinity : testRow.need / 180;
                    const outcome: PowerOutcome = ratio <= 1.25 ? "enough" : ratio <= 3 ? "few" : "many";
                    const pct = (v: number) => `${Math.round(v * 100)}%`;
                    return (
                      <div className="space-y-1" data-select-power-result>
                        <div className="overflow-x-auto">
                          <table className="w-full border-collapse font-mono text-[11px]" aria-label={t("Power of the sign test", "符号检验的功效")}>
                            <thead>
                              <tr className="border-b border-line text-left text-muted">
                                <th className="px-2 py-1 font-normal">{t("rates from", "比率来源")}</th>
                                <th className="px-2 py-1 font-normal">{t("rescued / lost", "挽救 / 损失")}</th>
                                <th className="px-2 py-1 font-normal">{t("power, 180 seeds", "功效，180 个种子")}</th>
                                <th className="px-2 py-1 font-normal">{t("power, 360 seeds", "功效，360 个种子")}</th>
                                <th className="px-2 py-1 font-normal">{t("seeds for 80%", "80% 所需种子")}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {rows.map((x) => (
                                <tr key={x.id} className="border-b border-line/40" data-select-power-row={x.id} data-power={round(x.p180, 3)} data-need={x.need ?? "none"}>
                                  <td className="px-2 py-1">{x.name}</td>
                                  <td className="px-2 py-1">{x.sel} / {x.prior} {t(`of ${x.n}`, `/ ${x.n}`)}</td>
                                  <td className="px-2 py-1">{pct(x.p180)}</td>
                                  <td className="px-2 py-1">{pct(x.p360)}</td>
                                  <td className="px-2 py-1">{x.need === null ? t("not by 4,000", "4,000 内达不到") : `≈ ${x.need}`}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <p className={outcome === powShown.prediction ? "text-solution" : "text-warn"} data-select-power-verdict={outcome}>
                          {t(
                            `At this test's rates a 180-seed test comes out clear ${pct(testRow.p180)} of the time and needs about ${testRow.need ?? "more than 4,000"} seeds for 80% power.${outcome === powShown.prediction ? " — as you predicted." : " — not what you predicted."} So p = 0.125 here is what an effect of this size usually looks like on 180 instances, not evidence that there is none.${trainRow ? ` Even the optimistic training rates give a 180-seed test only ${pct(trainRow.p180)} power, so the test was too small before it ran; a next test planned from this test's rates would need about ${testRow.need ?? "4,000"} fresh seeds.` : ""}`,
                            `按这次检验的比率，180 个种子的检验有 ${pct(testRow.p180)} 的概率得到明确结果，要达到 80% 功效约需 ${testRow.need ?? "4,000 以上"} 个种子。${outcome === powShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}所以这里的 p = 0.125 正是这种大小的效应在 180 个实例上通常的样子，而不是没有效应的证据。${trainRow ? `即使用偏乐观的训练比率，180 个种子的检验也只有 ${pct(trainRow.p180)} 的功效，所以这次检验在运行前就太小了；按这次检验的比率规划下一次检验，约需 ${testRow.need ?? "4,000"} 个新种子。` : ""}`,
                          )}
                        </p>
                      </div>
                    );
                  })()}
                </div>
              </div>
            );
          })()}
        </div>
        <div className="space-y-2 border-t border-line pt-2" data-select-powered>
          <p className="text-xs text-muted">
            {t(
              "The power analysis asks for about 420 seeds, so here is that test, written down before it runs: the same rule and prior, fixed on seeds 1–180, applied once to 420 fresh seeds (361–780), one size up at budget 250. It counts as clear only if rescues outnumber losses with sign test p < 0.05.",
              "功效分析要求约 420 个种子，所以这里就是那个检验，在运行前写下：同样的规则和先验，在种子 1–180 上固定，只应用一次到 420 个新种子（361–780）上，大一级，预算 250。只有挽救多于损失且符号检验 p < 0.05 才算明确。",
            )}
          </p>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-achieved>
            <p className="text-xs text-muted">
              {t(
                "Before running it: how likely was this design to come out clear? The 420 seeds give 81% power if seeds 181–360 measured the effect exactly (6 rescues and 1 loss in 180). Achieved power also counts that pilot's own noise: take the 6-and-1 rates as the truth, draw a fresh 180-seed pilot, size the test from it the same way, run that test on fresh seeds, and repeat.",
                "运行之前：这个设计得出明确结果的可能性有多大？如果种子 181–360 精确测得了效应（180 个中挽救 6 个、丢 1 个），420 个种子给出 81% 的功效。实际功效 (achieved power) 还计入那个预实验自身的噪声：把 6 和 1 的比率当作真值，抽一个新的 180 种子预实验，用同样方式由它确定检验规模，在新种子上运行该检验，并重复。",
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("Out of 1,000 such pilots and tests, the test reaches p < 0.05 with more rescues…", "在 1,000 次这样的预实验和检验中，检验以更多挽救达到 p < 0.05……")}</span>
              <select className={`${selectClass} max-w-full`} value={achPrediction} onChange={(e) => setAchPrediction(e.target.value as "80" | "60" | "40" | "")} aria-label={t("Achieved power prediction", "实际功效预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="80">{t("about 80% of the time, as planned", "约 80% 的时候，与计划一致")}</option>
                <option value="60">{t("noticeably less, between 50% and 70%", "明显更少，在 50% 到 70% 之间")}</option>
                <option value="40">{t("less than half the time", "不到一半的时候")}</option>
              </select>
            </label>
            <button
              className={buttonClass}
              disabled={achPrediction === "" || achJobs.busy !== null}
              onClick={() => {
                const prediction = achPrediction;
                if (!prediction) return;
                // the same plan as the notebook's calculator gives for this pilot, so the cached simulation is shared
                achJobs.run({ kind: "single", plan: { kind: "sign", n: 420, alpha: 0.05, rescue: 6 / 180, loss: 1 / 180, pilotN: 180 } }).then((r) => {
                  if (r.kind === "single" && r.achieved) setAchShown({ a: r.achieved, prediction });
                }, () => undefined);
              }}
            >
              {achJobs.busy === "single" ? t("Computing…", "计算中…") : t("▶ Simulate 1,000 pilots and tests", "▶ 模拟 1,000 次预实验和检验")}
            </button>
            {achJobs.busy === "single" && <CancelJob jobs={achJobs} />}
            {achShown && (() => {
              const a = achShown.a;
              const got: "80" | "60" | "40" = a.fixed >= 0.7 ? "80" : a.fixed >= 0.5 ? "60" : "40";
              return (
                <p className={got === achShown.prediction ? "text-xs text-solution" : "text-xs text-warn"} data-select-achieved-result={`${round(100 * a.fixed, 1)}|${round(100 * a.testedShare, 1)}`}>
                  {t(
                    `The test passed in ${round(100 * a.fixed, 1)}% of ${a.studies.toLocaleString("en")} studies, and ${round(100 * (1 - a.testedShare), 1)}% of the fresh pilots showed no edge and planned no test at all.${got === achShown.prediction ? " — as you predicted." : " — not what you predicted."} Even if the effect is exactly what seeds 181–360 showed, a design sized this way comes out clear only about three times in five, so a clear result below was the likelier outcome, not a sure one, and a replication sized the same way could easily miss.`,
                    `检验在 ${a.studies} 次研究中通过 ${round(100 * a.fixed, 1)}%，${round(100 * (1 - a.testedShare), 1)}% 的新预实验没有显示优势，根本没有计划检验。${got === achShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}即使效应正如种子 181–360 所示，这样确定规模的设计也只有约五分之三的时候得出明确结果，所以下面的明确结果是更可能的结局而非必然，同样规模的复现很可能失败。`,
                  )}
                </p>
              );
            })()}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-replan>
            <p className="text-xs text-muted">
              {t(
                `Planning a replication: pool both pre-registered tests at budget 250 (seeds 181–360 and 361–780), ${prePooled.rescued} rescues and ${prePooled.lost} losses in ${pooledSeeds} seeds, size a fresh replication from those rates at each planned power, and check its achieved power from evidence of the same size.`,
                `规划复现：合并预算 250 下的两次预注册检验（种子 181–360 和 361–780），${pooledSeeds} 个种子中挽救 ${prePooled.rescued} 个、丢 ${prePooled.lost} 个，按每个计划功效由这些比率确定新复现的规模，并检查在同样规模的证据下它的实际功效 (achieved power)。`,
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("Sized for 80% power from the pooled rates, the replication needs…", "按合并比率以 80% 功效确定规模，复现需要……")}</span>
              <select className={`${selectClass} max-w-full`} value={repPlanPrediction} onChange={(e) => setRepPlanPrediction(e.target.value as "fewer" | "about" | "more" | "")} aria-label={t("Replication size prediction", "复现规模预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="fewer">{t("fewer seeds than the 420 of the powered test", "比足够功效检验的 420 个种子更少")}</option>
                <option value="about">{t("about the same (within 10% of 420)", "大致相同（420 的 10% 以内）")}</option>
                <option value="more">{t("more than 420 seeds", "多于 420 个种子")}</option>
              </select>
            </label>
            <button
              className={buttonClass}
              disabled={repPlanPrediction === "" || achJobs.busy !== null}
              onClick={() => {
                const prediction = repPlanPrediction;
                if (!prediction) return;
                achJobs.run({ kind: "targets", plan: { kind: "sign", n: 420, alpha: 0.05, rescue: prePooled.rescued / pooledSeeds, loss: prePooled.lost / pooledSeeds, pilotN: pooledSeeds } }).then((r) => {
                  if (r.kind === "targets" && r.search) setRepPlan({ search: r.search, prediction });
                }, () => undefined);
              }}
            >
              {achJobs.busy === "targets" ? (achJobs.progress ? t(`Computing… ${achJobs.progress.done} of ${achJobs.progress.total}`, `计算中… ${achJobs.progress.done} / ${achJobs.progress.total}`) : t("Computing…", "计算中…")) : t("▶ Plan the replication at 80%, 85%, 90% and 95% power", "▶ 按 80%、85%、90% 和 95% 功效规划复现")}
            </button>
            {achJobs.busy === "targets" && <CancelJob jobs={achJobs} />}
            {repPlan && (() => {
              const rows = repPlan.search.rows;
              const r80 = rows[0];
              const got: "fewer" | "about" | "more" = r80.n === null || r80.n > 462 ? "more" : r80.n < 378 ? "fewer" : "about";
              const hit = repPlan.search.first === null ? null : rows.find((x) => x.target === repPlan.search.first)!;
              return (
                <div className="space-y-1" data-select-replan-result={rows.map((x) => `${x.n}:${x.achieved === null ? "" : round(100 * x.achieved, 1)}`).join("|")} data-first={repPlan.search.first ?? "none"}>
                  <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Replication sizes by planned power", "按计划功效的复现规模")}>
                  <table className="font-mono text-[11px] text-muted">
                    <thead>
                      <tr>
                        <th className="pr-3 text-left font-normal">{t("planned power", "计划功效")}</th>
                        <th className="pr-3 text-right font-normal">{t("seeds", "种子")}</th>
                        <th className="pr-3 text-right font-normal">{t("power if the rates were exact", "比率精确时的功效")}</th>
                        <th className="text-right font-normal">{t("achieved", "实际功效")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((x) => (
                        <tr key={x.target}>
                          <td className="pr-3">{round(100 * x.target, 0)}%</td>
                          <td className="pr-3 text-right">{x.n ?? "—"}</td>
                          <td className="pr-3 text-right">{x.planned === null ? "—" : `${round(100 * x.planned, 1)}%`}</td>
                          <td className="text-right">{x.achieved === null ? "—" : `${round(100 * x.achieved, 1)}%`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                  <p className={got === repPlan.prediction ? "text-xs text-solution" : "text-xs text-warn"}>
                    {t(
                      `Sized for 80% power the replication needs ${r80.n ?? "more than 4,000"} seeds, and it achieves ${r80.achieved === null ? "—" : `${round(100 * r80.achieved, 1)}%`} once the pooled evidence's own noise is counted.${got === repPlan.prediction ? " — as you predicted." : " — not what you predicted."} ${hit ? `Planning for ${round(100 * hit.target, 0)}% power (${hit.n} seeds) is the first to achieve 80% (${round(100 * hit.achieved!, 1)}%).` : "None of the planned powers up to 95% achieves 80%."} ${pooledSeeds} seeds of evidence plan better than the 180-seed pilot did (60.8% achieved), but aiming above 80% is still what buys an 80% chance. One caution: the pool includes the powered test whose clear result is being replicated, so if that result was lucky the pooled rates overstate the effect (the winner's curse) and every number here is optimistic.`,
                      `按 80% 功效确定规模，复现需要 ${r80.n ?? "超过 4,000"} 个种子，计入合并证据自身的噪声后实际功效为 ${r80.achieved === null ? "—" : `${round(100 * r80.achieved, 1)}%`}。${got === repPlan.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}${hit ? `按 ${round(100 * hit.target, 0)}% 功效计划（${hit.n} 个种子）是第一个实现 80% 的（${round(100 * hit.achieved!, 1)}%）。` : "直到 95% 的计划功效都实现不了 80%。"}${pooledSeeds} 个种子的证据比 180 种子的预实验规划得更好（后者实际功效 60.8%），但瞄准高于 80% 仍是获得 80% 机会的办法。一个提醒：合并中包含了正要复现其明确结果的足够功效检验，如果那个结果是运气，合并比率会高估效应（赢家诅咒, winner's curse），这里的每个数字都偏乐观。`,
                    )}
                  </p>
                  {(() => {
                    // the plan to save: the first planned power that achieves 80%, or the highest offered when none does
                    const pick = hit ?? rows[rows.length - 1];
                    const base = { kind: "sign" as const, n: 420, alpha: 0.05, rescue: prePooled.rescued / pooledSeeds, loss: prePooled.lost / pooledSeeds, pilotN: pooledSeeds };
                    const pl = plannedFor(base, pick.target);
                    if (!pl) return null;
                    const pctT = round(100 * pick.target, 0);
                    return (
                      <div data-select-replan-save={`${pl.n}|${pctT}`}>
                        <SaveToNotebook
                          label={t(`Save the ${pl.n}-seed replication as a ready-to-lock pre-registration`, `把 ${pl.n} 个种子的复现保存为可锁定的预注册`)}
                          build={() => ({
                            name: `Replication plan · powered selection test, ${pl.n} seeds`,
                            module: "meta-reasoning",
                            configuration: { test: "selectreplication", evidence: { rescued: prePooled.rescued, lost: prePooled.lost, seeds: pooledSeeds }, target: pick.target, seeds: [781, 780 + pl.n] },
                            prereg: {
                              ...emptyPrereg(),
                              hypothesis: "The selection rule fixed on seeds 1–180 solves more of the larger towers at budget 250 than the prior's first choice, on fresh seeds it has never seen.",
                              test: "Paired exact sign test on the instances exactly one of the two solves (rescues against losses), two-sided, α = 0.05.",
                              sampleSize: `${pl.n} fresh seeds (781–${780 + pl.n}), sized for ${pctT}% power from both pre-registered tests pooled (${prePooled.rescued} rescues, ${prePooled.lost} losses in ${pooledSeeds} seeds); achieved power from evidence of that size ${pick.achieved === null ? "not computed" : `${round(100 * pick.achieved, 1)}%`}. The pool includes the result being replicated, so these numbers may be optimistic.`,
                              decisionRule: "Support if rescues outnumber losses with sign test p < 0.05 on all the seeds above; otherwise the replication failed. No early stopping and no extra seeds.",
                              plan: pl,
                            },
                          })}
                        />
                      </div>
                    );
                  })()}
                </div>
              );
            })()}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-guard>
            <p className="text-xs text-muted">
              {t(
                "A guard against the winner's curse: the pool above includes the powered test, and a clear result is more likely to have been lucky than an unclear one. So judge the same replication sizes (470 and 600 seeds) under each piece of evidence alone, and under the pool shrunk toward no effect (a Beta(4, 4) prior on the share of disagreements that are rescues: as if 8 more disagreements had been seen, split evenly).",
                "防范赢家诅咒 (winner's curse)：上面的合并包含了足够功效检验，而明确的结果比不明确的更可能是运气。所以在每份证据单独之下、以及在向无效应收缩的合并之下（对挽救在分歧中所占比例取 Beta(4, 4) 先验：如同再看到 8 次平分的分歧），评判同样的复现规模（470 和 600 个种子）。",
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("If the shrunken pool is the truth, a 470-seed replication has power…", "若收缩后的合并是真值，470 个种子的复现功效……")}</span>
              <select className={`${selectClass} max-w-full`} value={guardPrediction} onChange={(e) => setGuardPrediction(e.target.value as "high" | "mid" | "low" | "")} aria-label={t("Winner's curse prediction", "赢家诅咒预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="high">{t("still above 70%", "仍高于 70%")}</option>
                <option value="mid">{t("between 50% and 70%", "在 50% 到 70% 之间")}</option>
                <option value="low">{t("below 50%", "低于 50%")}</option>
              </select>
            </label>
            <button
              className={buttonClass}
              disabled={guardPrediction === ""}
              onClick={() => guardPrediction && setGuard({ prediction: guardPrediction })}
            >
              {t("▶ Judge 470 and 600 seeds under each piece of evidence", "▶ 在每份证据下评判 470 和 600 个种子")}
            </button>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span>{t(`Shrinkage strength a = ${shrinkA} (as if ${2 * shrinkA} more disagreements split evenly)`, `收缩强度 a = ${shrinkA}（如同再看到 ${2 * shrinkA} 次平分的分歧）`)}</span>
              <input type="range" min={0} max={16} step={1} value={shrinkA} onChange={(e) => setShrinkA(Number(e.target.value))} aria-label={t("Shrinkage strength a", "收缩强度 a")} className="w-40" />
            </label>
            {guard && (() => {
              const byId = (id: string) => SELECTION_TESTS.find((x) => x.id === id)!;
              const pool = { id: "pool", rescued: prePooled.rescued, lost: prePooled.lost, seeds: pooledSeeds };
              const rows = replicationGuard(
                [pool, { id: "prereg", rescued: byId("prereg").rescued, lost: byId("prereg").lost, seeds: 180 }, { id: "powered", rescued: byId("powered").rescued, lost: byId("powered").lost, seeds: 420 }, shrinkEvidence(pool, shrinkA, "shrunk")],
                [470, 600],
              );
              const sweep = shrinkSweep(pool, [470, 600]);
              const g = { rows, prediction: guard.prediction };
              const name = (id: string) =>
                id === "pool" ? t("both pre-registered tests, pooled", "两次预注册检验合并") : id === "prereg" ? t("the pilot alone (seeds 181–360)", "只看预实验（种子 181–360）") : id === "powered" ? t("the powered test alone (seeds 361–780)", "只看足够功效检验（种子 361–780）") : t(`the pool, shrunk toward no effect (a = ${shrinkA})`, `向无效应收缩的合并（a = ${shrinkA}）`);
              const shrunk = g.rows.find((r) => r.id === "shrunk")!;
              const p470 = shrunk.powerAt[0];
              const got: "high" | "mid" | "low" = p470 > 0.7 ? "high" : p470 >= 0.5 ? "mid" : "low";
              return (
                <div className="space-y-1" data-select-guard-result={g.rows.map((r) => `${r.id}:${r.need ?? ""}:${round(100 * r.powerAt[0], 1)}:${round(100 * r.powerAt[1], 1)}`).join("|")}>
                  <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Replication power under each piece of evidence", "每份证据下的复现功效")}>
                  <table className="font-mono text-[11px] text-muted">
                    <thead>
                      <tr>
                        <th className="pr-3 text-left font-normal">{t("evidence", "证据")}</th>
                        <th className="pr-3 text-right font-normal">{t("rescue share", "挽救比例")}</th>
                        <th className="pr-3 text-right font-normal">{t("seeds for 80%", "80% 所需种子")}</th>
                        <th className="pr-3 text-right font-normal">{t("power at 470", "470 时功效")}</th>
                        <th className="text-right font-normal">{t("power at 600", "600 时功效")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.rows.map((r) => (
                        <tr key={r.id} data-guard-row={r.id}>
                          <td className="pr-3">{name(r.id)}</td>
                          <td className="pr-3 text-right">{round(r.share, 3)}</td>
                          <td className="pr-3 text-right">{r.need ?? t("> 4,000", "> 4,000")}</td>
                          <td className="pr-3 text-right">{round(100 * r.powerAt[0], 1)}%</td>
                          <td className="text-right">{round(100 * r.powerAt[1], 1)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                  <RateChart
                    ratios={sweep.map((x) => x.a)}
                    series={[
                      { name: t("470-seed replication", "470 个种子的复现"), color: "var(--series-1)", rates: sweep.map((x) => x.powerAt[0]) },
                      { name: t("600-seed replication", "600 个种子的复现"), color: "var(--series-2)", rates: sweep.map((x) => x.powerAt[1]) },
                    ]}
                    tip={(i) =>
                      t(
                        `a = ${sweep[i].a}: rescue share ${round(sweep[i].share, 3)}; power ${round(100 * sweep[i].powerAt[0], 1)}% at 470 seeds and ${round(100 * sweep[i].powerAt[1], 1)}% at 600; 80% needs ${sweep[i].need ?? "more than 4,000"} seeds`,
                        `a = ${sweep[i].a}：挽救比例 ${round(sweep[i].share, 3)}；470 个种子时功效 ${round(100 * sweep[i].powerAt[0], 1)}%，600 个时 ${round(100 * sweep[i].powerAt[1], 1)}%；80% 需要 ${sweep[i].need ?? "超过 4,000"} 个种子`,
                      )
                    }
                    label={t(
                      `Line chart: power of 470- and 600-seed replications if the truth is the pooled evidence shrunk with strength a, for a = ${SHRINK_STRENGTHS.join(", ")}; the dashed line is 80%. Tab to a strength for its values; the table above follows the slider.`,
                      `折线图：若真值是以强度 a 收缩的合并证据，470 和 600 个种子的复现功效，a = ${SHRINK_STRENGTHS.join("、")}；虚线为 80%。用制表键 (Tab) 移到某个强度可查看数值；上方表格随滑块变化。`,
                    )}
                    data="shrink"
                    tickLabel={(i) => String(sweep[i].a)}
                    xLabel={t("shrinkage strength a", "收缩强度 a")}
                    refLine={{ rate: 0.8, label: "80%" }}
                  />
                  <RateChart
                    ratios={sweep.map((x) => x.a)}
                    series={[{ name: t("seeds a replication needs for 80% power", "复现达到 80% 功效所需的种子"), color: "var(--series-3)", rates: sweep.map((x) => x.need ?? 4000) }]}
                    tip={(i) =>
                      t(
                        `a = ${sweep[i].a}: rescue share ${round(sweep[i].share, 3)}; 80% power needs ${sweep[i].need ?? "more than 4,000"} seeds${sweep[i].need !== null && sweep[i].need! > 600 ? `, ${round(sweep[i].need! / 600, 1)}× the 600 planned` : ""}`,
                        `a = ${sweep[i].a}：挽救比例 ${round(sweep[i].share, 3)}；80% 功效需要 ${sweep[i].need ?? "超过 4,000"} 个种子${sweep[i].need !== null && sweep[i].need! > 600 ? `，是计划的 600 个的 ${round(sweep[i].need! / 600, 1)} 倍` : ""}`,
                      )
                    }
                    label={t(
                      `Line chart: seeds a replication needs for 80% power if the truth is the pooled evidence shrunk with strength a, for a = ${SHRINK_STRENGTHS.join(", ")}: ${sweep.map((x) => x.need ?? "over 4,000").join(", ")}; the dashed line is the 600 seeds planned. Tab to a strength for its values.`,
                      `折线图：若真值是以强度 a 收缩的合并证据，复现达到 80% 功效所需的种子数，a = ${SHRINK_STRENGTHS.join("、")}：${sweep.map((x) => x.need ?? "超过 4,000").join("、")}；虚线为计划的 600 个种子。用制表键 (Tab) 移到某个强度可查看数值。`,
                    )}
                    data="shrinkneed"
                    tickLabel={(i) => String(sweep[i].a)}
                    xLabel={t("shrinkage strength a", "收缩强度 a")}
                    refLine={{ rate: 600, label: t("600 planned", "计划 600") }}
                    yAxis={(() => {
                      const top = Math.max(3, Math.ceil(Math.max(...sweep.map((x) => x.need ?? 4000)) / 1000));
                      return { max: 1000 * top, ticks: Array.from({ length: top + 1 }, (_, i) => 1000 * i), format: (v: number) => v.toLocaleString("en-US") };
                    })()}
                  />
                  <p className={got === g.prediction ? "text-xs text-solution" : "text-xs text-warn"}>
                    {t(
                      `Under the pool shrunk with a = ${shrinkA} the 470-seed replication has ${round(100 * p470, 1)}% power, and even 600 seeds give only ${round(100 * shrunk.powerAt[1], 1)}%; that estimate asks for ${shrunk.need ?? "more than 4,000"} seeds.${got === g.prediction ? " — as you predicted." : " — not what you predicted."} The evidence alone disagrees less than the shrinkage does: the pilot alone would give the 470-seed replication ${round(100 * g.rows[1].powerAt[0], 1)}%, the powered test alone ${round(100 * g.rows[2].powerAt[0], 1)}%. How large a replication to run rests on how much one discounts a selected result, which no calculation here can settle; the shrinkage strength is a choice, not a finding.`,
                      `在以 a = ${shrinkA} 收缩的合并下，470 个种子的复现功效为 ${round(100 * p470, 1)}%，即使 600 个种子也只有 ${round(100 * shrunk.powerAt[1], 1)}%；这个估计要求 ${shrunk.need ?? "超过 4,000"} 个种子。${got === g.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}各份证据单独看时分歧小于收缩带来的差别：只看预实验时 470 个种子的复现功效为 ${round(100 * g.rows[1].powerAt[0], 1)}%，只看足够功效检验时为 ${round(100 * g.rows[2].powerAt[0], 1)}%。复现该做多大，取决于对一个被选出的结果打多少折扣，这里没有计算能决定；收缩强度是一个选择，而不是一个发现。`,
                    )}
                  </p>
                </div>
              );
            })()}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-replication>
            <p className="text-xs text-muted">
              {t(
                "Running the saved replication: the plan above, sized for 90% power, asks for 600 fresh seeds (781–1380). The rule and the prior stay fixed on seeds 1–180 and are applied once, in the background worker; save the plan and lock it in the notebook first if you want the run to count as pre-registered. Its decision rule: support only if rescues outnumber losses with sign test p < 0.05 on all 600 seeds.",
                "运行保存的复现：上面按 90% 功效确定规模的计划要求 600 个新种子（781–1380）。规则和先验仍在种子 1–180 上固定，只在后台线程 (worker) 中应用一次；如果想让这次运行算作预注册，请先保存计划并在笔记本中锁定。它的决策规则：只有当挽救多于损失、且在全部 600 个种子上符号检验 p < 0.05 时才算支持。",
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("On seeds 781–1380 the fixed rule will…", "在种子 781–1380 上，固定的规则会……")}</span>
              <select className={`${selectClass} max-w-full`} value={replPrediction} onChange={(e) => setReplPrediction(e.target.value as PreregOutcome | "")} aria-label={t("Replication prediction", "复现预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="clear">{t("clearly solve more again (p < 0.05)", "再次明确解出更多（p < 0.05）")}</option>
                <option value="direction">{t("solve more, but not clearly", "解出更多，但不明确")}</option>
                <option value="reversed">{t("solve no more than the prior's first choice", "不比先验的第一选择解出更多")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runRepl} disabled={running || replPrediction === ""}>
                {jobs.running === "selectreplication" ? t("Running…", "运行中…") : t("▶ Run the replication once on 600 fresh seeds (781–1380)", "▶ 在 600 个新种子（781–1380）上运行一次复现")}
              </button>
              {jobs.running === "selectreplication" && (
                <button className={buttonClass} onClick={jobs.cancel} data-replication-stop>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectreplication" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {replShown && <ReplicationResult report={replShown.report} prediction={replShown.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-next>
            <p className="text-xs text-muted">
              {t(
                `After the failed replication: plan the next one from all three pre-registered tower tests (rescued / lost: ${SELECTION_TESTS.filter((x) => x.id === "prereg" || x.id === "powered" || x.id === "replication").map((x) => `${x.rescued}/${x.lost}`).join(", ")}), shrunk toward no effect with the guard's strength (a = ${shrinkA}). Two designs: a fixed sign test sized for 80% power, and Wald's sequential test (SPRT) with the shrunken share as its alternative, which looks after every disagreement and may stop early, capped at as many disagreements as the fixed test expects to see (if it reaches the cap undecided, the replication fails). Both are judged exactly under three truths.`,
                `复现失败之后：由全部三次预注册的积木塔检验（挽救 / 损失：${SELECTION_TESTS.filter((x) => x.id === "prereg" || x.id === "powered" || x.id === "replication").map((x) => `${x.rescued}/${x.lost}`).join("、")}）规划下一次，并以防范中的强度（a = ${shrinkA}）向无效应收缩。两种设计：按 80% 功效确定规模的固定符号检验，以及以收缩后比例为备择假设的 Wald 序贯检验 (SPRT)，它在每次分歧后都看一次、可能提前停止，上限为固定检验预期看到的分歧数（若到达上限仍未决定，复现算失败）。两者都在三种真值下精确评判。`,
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("If the shrunken share is the truth, the sequential test needs on average…", "若收缩后的比例是真值，序贯检验平均需要……")}</span>
              <select className={`${selectClass} max-w-full`} value={nextPrediction} onChange={(e) => setNextPrediction(e.target.value as "half" | "most" | "more" | "")} aria-label={t("Next replication prediction", "下一次复现预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="half">{t("at most half the fixed test's seeds", "至多固定检验种子数的一半")}</option>
                <option value="most">{t("between half and all of them", "一半到全部之间")}</option>
                <option value="more">{t("more seeds than the fixed test", "比固定检验更多的种子")}</option>
              </select>
            </label>
            <button className={buttonClass} disabled={nextPrediction === ""} onClick={() => nextPrediction && setNext({ prediction: nextPrediction })}>
              {t("▶ Compare a fixed and a sequential replication", "▶ 比较固定与序贯复现")}
            </button>
            {next && <NextReplicationView a={shrinkA} prediction={next.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-seqrep>
            <p className="text-xs text-muted">
              {t(
                `Running the sequential replication: fresh seeds from 1381, one at a time in the background worker, with Wald's test updated after every disagreement (alternative and cap from the comparison above at a = ${shrinkA}). It stops at the first bound crossed, or fails at the cap. Save the plan above and lock it first if the run is to count as pre-registered.`,
                `运行序贯复现：从 1381 开始的新种子，在后台线程 (worker) 中逐个运行，每次分歧后更新 Wald 检验（备择假设和上限来自上面 a = ${shrinkA} 的比较）。它在第一次越过界值时停止，或在到达上限时失败。若想让这次运行算作预注册，请先保存并锁定上面的计划。`,
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("The sequential replication will…", "序贯复现会……")}</span>
              <select className={`${selectClass} max-w-full`} value={seqRepPrediction} onChange={(e) => setSeqRepPrediction(e.target.value as "effect" | "none" | "undecided" | "")} aria-label={t("Sequential replication prediction", "序贯复现预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="effect">{t("stop for an effect", "因效应而停止")}</option>
                <option value="none">{t("stop for no effect", "因无效应而停止")}</option>
                <option value="undecided">{t("reach its cap undecided", "到达上限仍未决定")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runSeqRep} disabled={running || seqRepPrediction === ""}>
                {jobs.running === "selectsequentialrep" ? t("Running…", "运行中…") : t("▶ Run the sequential replication from seed 1381", "▶ 从种子 1381 开始运行序贯复现")}
              </button>
              {jobs.running === "selectsequentialrep" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectsequentialrep" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {seqRep && seqRep.key === msKey && <SequentialReplicationResult report={seqRep.report} prediction={seqRep.prediction} a={seqRep.a} p1={seqRep.p1} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-coverage>
            <p className="text-xs text-muted">
              {t(
                `How good is the corrected estimate in general, not just at one share? The same seeded check, run at true rescue shares from 0.5 (no effect) to 0.9, for the sequential design above (a = ${shrinkA}): how often the corrected estimate and the naive share land at or below the truth (a median-unbiased estimate does so half the time), and how often the 95% interval covers it.`,
                `校正估计总体上有多好，而不只是在一个比例下？在真实挽救比例从 0.5（无效应）到 0.9 上运行同样的有种子检查，针对上面的序贯设计（a = ${shrinkA}）：校正估计和朴素比例不高于真值的频率（中位数无偏的估计有一半时候如此），以及 95% 区间覆盖真值的频率。`,
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("Across true shares, the corrected estimate will fall at or below the truth…", "在不同真实比例下，校正估计不高于真值的频率会……")}</span>
              <select className={`${selectClass} max-w-full`} value={coveragePrediction} onChange={(e) => setCoveragePrediction(e.target.value as CoverageOutcome | "")} aria-label={t("Coverage prediction", "覆盖预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="everywhere">{t("close to half the time at every share", "在每个比例下都接近一半")}</option>
                <option value="mostly">{t("closer to half than the naive share at most shares, but not all", "在大多数比例下比朴素比例更接近一半，但不是全部")}</option>
                <option value="nobetter">{t("no closer to half than the naive share", "并不比朴素比例更接近一半")}</option>
              </select>
            </label>
            <button className={buttonClass} disabled={coveragePrediction === ""} onClick={() => coveragePrediction && setCoverage({ prediction: coveragePrediction, a: shrinkA })}>
              {t("▶ Check the estimate at nine true shares (2,000 runs each)", "▶ 在九个真实比例下检查估计（各 2,000 次运行）")}
            </button>
            {coverage && (() => {
              const nr = nextReplication(ALL_THREE, coverage.a);
              return nr ? <StopEstimateCoverage p1={nr.p1} cap={nr.maxDecisive} prediction={coverage.prediction} /> : null;
            })()}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-sequence>
            <p className="text-xs text-muted">
              {t(
                "The whole sequence of tries: four pre-registered tower tests of the same rule, each judged by its own 5% rule, and each run after seeing how the last one came out. What did the sequence spend of the false-alarm budget, and what would have passed had the budget been fixed for all four tries at the start?",
                "整个尝试序列：同一规则的四次预注册积木塔检验，每次都按自身的 5% 规则判断，而且每次都是在看到上一次结果之后才运行的。这个序列花掉了多少误报预算？如果一开始就为全部四次尝试固定预算，哪些会通过？",
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("With 5% split evenly over the four tries, the number that pass is…", "把 5% 平均分给四次尝试，能通过的次数是……")}</span>
              <select className={`${selectClass} max-w-full`} value={triesPrediction} onChange={(e) => setTriesPrediction(e.target.value as "none" | "one" | "more" | "")} aria-label={t("False-alarm budget prediction", "误报预算预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="none">{t("none", "零次")}</option>
                <option value="one">{t("one", "一次")}</option>
                <option value="more">{t("two or more", "两次或更多")}</option>
              </select>
            </label>
            <button className={buttonClass} disabled={triesPrediction === ""} onClick={() => triesPrediction && setTries(triesPrediction)}>
              {t("▶ Count the false-alarm budget of the four tries", "▶ 计算四次尝试的误报预算")}
            </button>
            {tries && <TrySequenceView prediction={tries} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-fifth>
            <p className="text-xs text-muted">
              {t(
                "A fifth try, planned as part of a sequence before it is run: a fresh 5% false-alarm budget for up to three more tries, front-loaded so the first gets half of it. The size comes from the three fixed tests pooled and shrunk toward no effect; the rule and prior stay fixed on seeds 1–180 and are applied once to fresh seeds from 1533, in the background worker (about a minute and a half). Save the plan and lock it in the notebook first if the run is to count as pre-registered.",
                "第五次尝试，在运行之前就作为序列的一部分计划好：为至多再三次尝试准备一份新的 5% 误报预算，前重分配，让第一次得到一半。规模来自三次固定检验合并并向无效应收缩；规则和先验仍在种子 1–180 上固定，在后台线程 (worker) 中对从 1533 开始的新种子只应用一次（约一分半钟）。若想让这次运行算作预注册，请先保存计划并在笔记本中锁定。",
              )}
            </p>
            <FifthTryPlanView />
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t(`On seeds ${FIFTH_TEST[0]}–${FIFTH_TEST[1]} the fixed rule will…`, `在种子 ${FIFTH_TEST[0]}–${FIFTH_TEST[1]} 上，固定的规则会……`)}</span>
              <select className={`${selectClass} max-w-full`} value={fifthPrediction} onChange={(e) => setFifthPrediction(e.target.value as PreregOutcome | "")} aria-label={t("Fifth try prediction", "第五次尝试预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="clear">{t("pass at its share (p < 0.025)", "在其份额下通过（p < 0.025）")}</option>
                <option value="direction">{t("solve more, but not below its share", "解出更多，但没有低于其份额")}</option>
                <option value="reversed">{t("solve no more than the prior's first choice", "不比先验的第一选择解出更多")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runFifth} disabled={running || fifthPrediction === ""}>
                {jobs.running === "selectfifth" ? t("Running…", "运行中…") : t(`▶ Run the fifth try once on ${FIFTH_TEST[1] - FIFTH_TEST[0] + 1} fresh seeds (${FIFTH_TEST[0]}–${FIFTH_TEST[1]})`, `▶ 在 ${FIFTH_TEST[1] - FIFTH_TEST[0] + 1} 个新种子（${FIFTH_TEST[0]}–${FIFTH_TEST[1]}）上运行一次第五次尝试`)}
              </button>
              {jobs.running === "selectfifth" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectfifth" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {fifth && fifth.key === msKey && <FifthTryResult report={fifth.report} prediction={fifth.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-try2>
            <p className="text-xs text-muted">
              {t(
                `Try 2 of the same sequence: does the effect reach budget ${TRY2_BUDGET}, between the clear effect at 250 and its absence at 375? The rule and prior stay fixed on seeds 1–180 at 250; only the budget changes. First a pilot at ${TRY2_BUDGET} on seeds 361–780 (exploratory: those seeds were already used at 250), which sizes the test; then one run on fresh seeds at this try's share, 1.25%. The run is long (about two and a half minutes in the background worker).`,
                `同一序列的第 2 次尝试：效应能否延伸到预算 ${TRY2_BUDGET}，即介于 250 下的明确效应与 375 下效应消失之间？规则和先验仍在种子 1–180、预算 250 上固定；只改变预算。先在预算 ${TRY2_BUDGET}、种子 361–780 上做预实验（探索性：这些种子在 250 下已用过），由它确定检验规模；然后按本次的份额 1.25% 在新种子上运行一次。运行时间较长（后台线程 (worker) 中约两分半钟）。`,
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runPilot300} disabled={running}>
                {jobs.running === "selectbudget" && budgetWhich === "pilot" ? t("Running…", "运行中…") : t(`▶ Pilot at ${TRY2_BUDGET} on seeds 361–780 (exploratory)`, `▶ 在预算 ${TRY2_BUDGET}、种子 361–780 上做预实验（探索性）`)}
              </button>
              {pilot300 && pilot300.key === msKey && (
                <span className="font-mono text-[11px] text-muted" data-select-try2-pilot={`${pilot300.report.selOnly}/${pilot300.report.priorOnly}`}>
                  {t(`pilot: ${pilot300.report.selOnly} rescued, ${pilot300.report.priorOnly} lost of ${pilot300.report.instances}`, `预实验：${pilot300.report.instances} 个中挽救 ${pilot300.report.selOnly}、丢 ${pilot300.report.priorOnly}`)}
                </span>
              )}
            </div>
            <Try2PlanView />
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t(`At budget ${TRY2_BUDGET} on seeds ${TRY2_TEST[0]}–${TRY2_TEST[1]} the fixed rule will…`, `在预算 ${TRY2_BUDGET}、种子 ${TRY2_TEST[0]}–${TRY2_TEST[1]} 上，固定的规则会……`)}</span>
              <select className={`${selectClass} max-w-full`} value={try2Prediction} onChange={(e) => setTry2Prediction(e.target.value as PreregOutcome | "")} aria-label={t("Try 2 prediction", "第 2 次尝试预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="clear">{t("pass at its share (p < 0.0125)", "在其份额下通过（p < 0.0125）")}</option>
                <option value="direction">{t("solve more, but not below its share", "解出更多，但没有低于其份额")}</option>
                <option value="reversed">{t("solve no more than the prior's first choice", "不比先验的第一选择解出更多")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runTry2} disabled={running || try2Prediction === ""}>
                {jobs.running === "selectbudget" && budgetWhich === "try2" ? t("Running…", "运行中…") : t(`▶ Run try 2 once on ${TRY2_TEST[1] - TRY2_TEST[0] + 1} fresh seeds (${TRY2_TEST[0]}–${TRY2_TEST[1]})`, `▶ 在 ${TRY2_TEST[1] - TRY2_TEST[0] + 1} 个新种子（${TRY2_TEST[0]}–${TRY2_TEST[1]}）上运行一次第 2 次尝试`)}
              </button>
              {jobs.running === "selectbudget" && (budgetWhich === "pilot" || budgetWhich === "try2") && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectbudget" && (budgetWhich === "pilot" || budgetWhich === "try2") && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {try2 && try2.key === msKey && <Try2Result report={try2.report} prediction={try2.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-try3>
            <p className="text-xs text-muted">
              {t(
                "Try 3, the sequence's last share (1.25%): the fifth try's losses sat mostly at h_FF = 6, just above the split at 5.5. Does moving that one value to the other side (a threshold of 6.5) help? The variant and the rule are both fixed on seeds 1–180 at budget 250 and compared on the instances where only one of their choices solves. First a pilot on the fifth try's own seeds (exploratory: the pattern was found there), which sizes the test; then one run on fresh seeds. Each run takes about a minute and a half in the background worker.",
                "第 3 次尝试，序列的最后一份（1.25%）：第五次尝试的损失大多位于 h_FF = 6，恰在切分点 5.5 之上。把这一个值移到另一侧（阈值 6.5）有帮助吗？变体和原规则都在种子 1–180、预算 250 上固定，并在只有其中一方的选择能解出的实例上比较。先在第五次尝试自己的种子上做预实验（探索性：模式正是在那里发现的），由它确定检验规模；然后在新种子上运行一次。每次运行在后台线程 (worker) 中约需一分半钟。",
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runPilot3} disabled={running}>
                {jobs.running === "selectvariant" && variantWhich === "pilot" ? t("Running…", "运行中…") : t(`▶ Pilot the variant on seeds ${FIFTH_TEST[0]}–${FIFTH_TEST[1]} (exploratory)`, `▶ 在种子 ${FIFTH_TEST[0]}–${FIFTH_TEST[1]} 上对变体做预实验（探索性）`)}
              </button>
              {pilot3 && pilot3.key === msKey && (
                <span className="font-mono text-[11px] text-muted" data-select-try3-pilot={`${pilot3.report.variantOnly}/${pilot3.report.originalOnly}`}>
                  {t(`pilot: only the variant solves ${pilot3.report.variantOnly}, only the rule ${pilot3.report.originalOnly}, of ${pilot3.report.differ} that differ`, `预实验：在 ${pilot3.report.differ} 个选择不同的实例中，只有变体能解出 ${pilot3.report.variantOnly} 个，只有原规则 ${pilot3.report.originalOnly} 个`)}
                </span>
              )}
            </div>
            <Try3PlanView />
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t(`On seeds ${TRY3_TEST[0]}–${TRY3_TEST[1]} the variant will…`, `在种子 ${TRY3_TEST[0]}–${TRY3_TEST[1]} 上，变体会……`)}</span>
              <select className={`${selectClass} max-w-full`} value={try3Prediction} onChange={(e) => setTry3Prediction(e.target.value as PreregOutcome | "")} aria-label={t("Try 3 prediction", "第 3 次尝试预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="clear">{t("pass at its share (p < 0.0125)", "在其份额下通过（p < 0.0125）")}</option>
                <option value="direction">{t("solve more, but not below its share", "解出更多，但没有低于其份额")}</option>
                <option value="reversed">{t("solve no more than the rule", "不比原规则解出更多")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runTry3} disabled={running || try3Prediction === ""}>
                {jobs.running === "selectvariant" && variantWhich === "try3" ? t("Running…", "运行中…") : t(`▶ Run try 3 once on ${TRY3_TEST[1] - TRY3_TEST[0] + 1} fresh seeds (${TRY3_TEST[0]}–${TRY3_TEST[1]})`, `▶ 在 ${TRY3_TEST[1] - TRY3_TEST[0] + 1} 个新种子（${TRY3_TEST[0]}–${TRY3_TEST[1]}）上运行一次第 3 次尝试`)}
              </button>
              {jobs.running === "selectvariant" && (variantWhich === "pilot" || variantWhich === "try3") && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectvariant" && (variantWhich === "pilot" || variantWhich === "try3") && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {try3 && try3.key === msKey && <Try3Result report={try3.report} prediction={try3.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-improved>
            <p className="text-xs text-muted">
              {t(
                "The first sequence is spent, so the improved rule (split at 6.5) gets a new planned budget: two tries sharing 5%, front-loaded, this one at 2.5%. It asks the original question again for the improved rule: does it solve more than the prior's first choice? The pilot reads the improved rule against the prior on try 3's seeds (already used, so exploratory here); the test runs once on fresh seeds after the curve's. Each run takes under a minute and a half in the background worker.",
                "第一个序列已用完，所以改进规则（切分点 6.5）获得一份新的计划预算：两次尝试共享 5%，前重分配，本次为 2.5%。它为改进规则重新提出最初的问题：它比先验的第一选择解出更多吗？预实验在第 3 次尝试的种子上读取改进规则对先验的结果（已用过，所以在这里是探索性的）；检验在曲线之后的新种子上运行一次。每次运行在后台线程 (worker) 中不到一分半钟。",
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runIpilot} disabled={running}>
                {jobs.running === "selectvariant" && variantWhich === "ipilot" ? t("Running…", "运行中…") : t(`▶ Pilot the improved rule against the prior on seeds ${TRY3_TEST[0]}–${TRY3_TEST[1]} (exploratory)`, `▶ 在种子 ${TRY3_TEST[0]}–${TRY3_TEST[1]} 上做改进规则对先验的预实验（探索性）`)}
              </button>
              {ipilot && ipilot.key === msKey && (
                <span className="font-mono text-[11px] text-muted" data-select-improved-pilot={`${ipilot.report.vsPrior.rescued}/${ipilot.report.vsPrior.lost}`}>
                  {t(`pilot: only the improved rule solves ${ipilot.report.vsPrior.rescued}, only the prior's choice ${ipilot.report.vsPrior.lost}`, `预实验：只有改进规则能解出 ${ipilot.report.vsPrior.rescued} 个，只有先验的选择 ${ipilot.report.vsPrior.lost} 个`)}
                </span>
              )}
            </div>
            <ImprovedPlanView />
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t(`On seeds ${IMPROVED_TEST[0]}–${IMPROVED_TEST[1]} the improved rule will…`, `在种子 ${IMPROVED_TEST[0]}–${IMPROVED_TEST[1]} 上，改进规则会……`)}</span>
              <select className={`${selectClass} max-w-full`} value={improvedPrediction} onChange={(e) => setImprovedPrediction(e.target.value as PreregOutcome | "")} aria-label={t("Improved rule prediction", "改进规则预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="clear">{t("pass at its share (p < 0.025)", "在其份额下通过（p < 0.025）")}</option>
                <option value="direction">{t("solve more, but not below its share", "解出更多，但没有低于其份额")}</option>
                <option value="reversed">{t("solve no more than the prior's first choice", "不比先验的第一选择解出更多")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runImproved} disabled={running || improvedPrediction === ""}>
                {jobs.running === "selectvariant" && variantWhich === "improved" ? t("Running…", "运行中…") : t(`▶ Run try 1 once on ${IMPROVED_TEST[1] - IMPROVED_TEST[0] + 1} fresh seeds (${IMPROVED_TEST[0]}–${IMPROVED_TEST[1]})`, `▶ 在 ${IMPROVED_TEST[1] - IMPROVED_TEST[0] + 1} 个新种子（${IMPROVED_TEST[0]}–${IMPROVED_TEST[1]}）上运行一次第 1 次尝试`)}
              </button>
              {jobs.running === "selectvariant" && (variantWhich === "ipilot" || variantWhich === "improved") && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectvariant" && (variantWhich === "ipilot" || variantWhich === "improved") && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {improved && improved.key === msKey && <ImprovedResult report={improved.report} prediction={improved.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-improved2>
            <p className="text-xs text-muted">
              {t(
                `Try 2 of the improved rule's sequence, its last 2.5%: does the improved rule's edge over the prior reach budget ${IMPROVED2_BUDGET}? The pilot reads it at ${IMPROVED2_BUDGET} on the curve's seeds (already used, so exploratory), which sizes the test; then one run on fresh seeds.`,
                `改进规则序列的第 2 次尝试，即最后的 2.5%：改进规则对先验的优势能延伸到预算 ${IMPROVED2_BUDGET} 吗？预实验在曲线的种子上读取预算 ${IMPROVED2_BUDGET} 下的结果（已用过，所以是探索性的），由它确定检验规模；然后在新种子上运行一次。`,
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runIpilot300} disabled={running}>
                {jobs.running === "selectbudget" && budgetWhich === "ipilot300" ? t("Running…", "运行中…") : t(`▶ Pilot the improved rule at ${IMPROVED2_BUDGET} on seeds ${CURVE_TEST[0]}–${CURVE_TEST[1]} (exploratory)`, `▶ 在预算 ${IMPROVED2_BUDGET}、种子 ${CURVE_TEST[0]}–${CURVE_TEST[1]} 上对改进规则做预实验（探索性）`)}
              </button>
              {ipilot300 && ipilot300.key === msKey && (
                <span className="font-mono text-[11px] text-muted" data-select-improved2-pilot={`${ipilot300.report.selOnly}/${ipilot300.report.priorOnly}`}>
                  {t(`pilot: ${ipilot300.report.selOnly} rescued, ${ipilot300.report.priorOnly} lost of ${ipilot300.report.instances}`, `预实验：${ipilot300.report.instances} 个中挽救 ${ipilot300.report.selOnly}、丢 ${ipilot300.report.priorOnly}`)}
                </span>
              )}
            </div>
            <Improved2PlanView />
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t(`At budget ${IMPROVED2_BUDGET} on seeds ${IMPROVED2_TEST[0]}–${IMPROVED2_TEST[1]} the improved rule will…`, `在预算 ${IMPROVED2_BUDGET}、种子 ${IMPROVED2_TEST[0]}–${IMPROVED2_TEST[1]} 上，改进规则会……`)}</span>
              <select className={`${selectClass} max-w-full`} value={improved2Prediction} onChange={(e) => setImproved2Prediction(e.target.value as PreregOutcome | "")} aria-label={t("Improved rule try 2 prediction", "改进规则第 2 次尝试预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="clear">{t("pass at its share (p < 0.025)", "在其份额下通过（p < 0.025）")}</option>
                <option value="direction">{t("solve more, but not below its share", "解出更多，但没有低于其份额")}</option>
                <option value="reversed">{t("solve no more than the prior's first choice", "不比先验的第一选择解出更多")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runImproved2} disabled={running || improved2Prediction === ""}>
                {jobs.running === "selectbudget" && budgetWhich === "improved2" ? t("Running…", "运行中…") : t(`▶ Run try 2 once on ${IMPROVED2_TEST[1] - IMPROVED2_TEST[0] + 1} fresh seeds (${IMPROVED2_TEST[0]}–${IMPROVED2_TEST[1]})`, `▶ 在 ${IMPROVED2_TEST[1] - IMPROVED2_TEST[0] + 1} 个新种子（${IMPROVED2_TEST[0]}–${IMPROVED2_TEST[1]}）上运行一次第 2 次尝试`)}
              </button>
              {jobs.running === "selectbudget" && (budgetWhich === "ipilot300" || budgetWhich === "improved2") && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectbudget" && (budgetWhich === "ipilot300" || budgetWhich === "improved2") && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {improved2 && improved2.key === msKey && <Improved2Result report={improved2.report} prediction={improved2.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-improved3>
            <p className="text-xs text-muted">
              {t(
                `Asking again, with a new planned budget: does the improved rule's edge over the prior reach budget ${IMPROVED2_BUDGET}? The failed try above stays failed. This new question gets its own 5% (two tries, front-loaded), and its size comes from the improved curve's ${IMPROVED2_BUDGET} row, an estimate on fresh seeds, rather than from a pilot on seeds already used. Then one run on fresh seeds.`,
                `用一份新的计划预算再问一次：改进规则对先验的优势能延伸到预算 ${IMPROVED2_BUDGET} 吗？上面那次失败的尝试仍是失败。这个新问题有自己的 5%（两次尝试，前重分配），其规模来自改进规则曲线 ${IMPROVED2_BUDGET} 一行，即新种子上的估计，而不是已用种子上的预实验。然后在新种子上运行一次。`,
              )}
            </p>
            <Improved3PlanView />
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t(`At budget ${IMPROVED2_BUDGET} on seeds ${IMPROVED3_TEST[0]}–${IMPROVED3_TEST[1]} the improved rule will…`, `在预算 ${IMPROVED2_BUDGET}、种子 ${IMPROVED3_TEST[0]}–${IMPROVED3_TEST[1]} 上，改进规则会……`)}</span>
              <select className={`${selectClass} max-w-full`} value={improved3Prediction} onChange={(e) => setImproved3Prediction(e.target.value as PreregOutcome | "")} aria-label={t("New try at 300 prediction", "300 下新尝试的预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="clear">{t("pass at its share (p < 0.025)", "在其份额下通过（p < 0.025）")}</option>
                <option value="direction">{t("solve more, but not below its share", "解出更多，但没有低于其份额")}</option>
                <option value="reversed">{t("solve no more than the prior's first choice", "不比先验的第一选择解出更多")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runImproved3} disabled={running || improved3Prediction === ""}>
                {jobs.running === "selectbudget" && budgetWhich === "improved3" ? t("Running…", "运行中…") : t(`▶ Run the new try once on ${IMPROVED3_TEST[1] - IMPROVED3_TEST[0] + 1} fresh seeds (${IMPROVED3_TEST[0]}–${IMPROVED3_TEST[1]})`, `▶ 在 ${IMPROVED3_TEST[1] - IMPROVED3_TEST[0] + 1} 个新种子（${IMPROVED3_TEST[0]}–${IMPROVED3_TEST[1]}）上运行一次新尝试`)}
              </button>
              {jobs.running === "selectbudget" && budgetWhich === "improved3" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectbudget" && budgetWhich === "improved3" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {improved3 && improved3.key === msKey && <Improved3Result report={improved3.report} prediction={improved3.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-improved4>
            <p className="text-xs text-muted">
              {t(
                `Try 2 of the second budget, its last 2.5%: does the improved rule's edge over the prior reach budget ${IMPROVED4_BUDGET}? Sized the same way, from the improved curve's ${IMPROVED4_BUDGET} row on fresh seeds; then one run on fresh seeds.`,
                `第二份预算的第 2 次尝试，即最后的 2.5%：改进规则对先验的优势能延伸到预算 ${IMPROVED4_BUDGET} 吗？规模按同样的方式由改进规则曲线在新种子上 ${IMPROVED4_BUDGET} 一行确定；然后在新种子上运行一次。`,
              )}
            </p>
            <Improved4PlanView />
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t(`At budget ${IMPROVED4_BUDGET} on seeds ${IMPROVED4_TEST[0]}–${IMPROVED4_TEST[1]} the improved rule will…`, `在预算 ${IMPROVED4_BUDGET}、种子 ${IMPROVED4_TEST[0]}–${IMPROVED4_TEST[1]} 上，改进规则会……`)}</span>
              <select className={`${selectClass} max-w-full`} value={improved4Prediction} onChange={(e) => setImproved4Prediction(e.target.value as PreregOutcome | "")} aria-label={t("Try at 350 prediction", "350 下尝试的预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="clear">{t("pass at its share (p < 0.025)", "在其份额下通过（p < 0.025）")}</option>
                <option value="direction">{t("solve more, but not below its share", "解出更多，但没有低于其份额")}</option>
                <option value="reversed">{t("solve no more than the prior's first choice", "不比先验的第一选择解出更多")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runImproved4} disabled={running || improved4Prediction === ""}>
                {jobs.running === "selectbudget" && budgetWhich === "improved4" ? t("Running…", "运行中…") : t(`▶ Run try 2 once on ${IMPROVED4_TEST[1] - IMPROVED4_TEST[0] + 1} fresh seeds (${IMPROVED4_TEST[0]}–${IMPROVED4_TEST[1]})`, `▶ 在 ${IMPROVED4_TEST[1] - IMPROVED4_TEST[0] + 1} 个新种子（${IMPROVED4_TEST[0]}–${IMPROVED4_TEST[1]}）上运行一次第 2 次尝试`)}
              </button>
              {jobs.running === "selectbudget" && budgetWhich === "improved4" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectbudget" && budgetWhich === "improved4" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {improved4 && improved4.key === msKey && <Improved4Result report={improved4.report} prediction={improved4.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-estimate>
            <p className="text-xs text-muted">
              {t(
                `An estimate, not a test: try 1's perfect 18 against 0 overstates the improved rule's edge at 250. One large fresh sample (${ESTIMATE_TEST[1] - ESTIMATE_TEST[0] + 1} seeds, ${ESTIMATE_TEST[0]}–${ESTIMATE_TEST[1]}) gives its share against the prior with a narrow interval. It spends no budget. About two and a half minutes in the background worker.`,
                `一个估计，不是检验：第 1 次尝试完美的 18 对 0 高估了改进规则在 250 下的优势。一个大的新样本（${ESTIMATE_TEST[1] - ESTIMATE_TEST[0] + 1} 个种子，${ESTIMATE_TEST[0]}–${ESTIMATE_TEST[1]}）给出它对先验的比例及较窄的区间。它不花预算。后台线程 (worker) 中约两分半钟。`,
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("The improved rule's share against the prior will be…", "改进规则对先验的比例会……")}</span>
              <select className={`${selectClass} max-w-full`} value={estimatePrediction} onChange={(e) => setEstimatePrediction(e.target.value as EstimateOutcome | "")} aria-label={t("Estimate prediction", "估计预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="high">{t("above 0.9", "高于 0.9")}</option>
                <option value="mid">{t("between 0.8 and 0.9", "介于 0.8 和 0.9 之间")}</option>
                <option value="low">{t("below 0.8", "低于 0.8")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runEstimate} disabled={running || estimatePrediction === ""}>
                {jobs.running === "selectvariant" && variantWhich === "estimate" ? t("Running…", "运行中…") : t(`▶ Estimate the share on ${ESTIMATE_TEST[1] - ESTIMATE_TEST[0] + 1} fresh seeds`, `▶ 在 ${ESTIMATE_TEST[1] - ESTIMATE_TEST[0] + 1} 个新种子上估计比例`)}
              </button>
              {jobs.running === "selectvariant" && variantWhich === "estimate" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectvariant" && variantWhich === "estimate" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {estimate && estimate.key === msKey && <ImprovedEstimateView report={estimate.report} prediction={estimate.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-impcurve>
            <p className="text-xs text-muted">
              {t(
                `An estimation curve for the improved rule, not a test: its try at 300 fell short, so where does its edge over the prior end? One fresh set of seeds (${IMPROVED_CURVE_TEST[0]}–${IMPROVED_CURVE_TEST[1]}), each member run once at ${CURVE_BUDGETS[CURVE_BUDGETS.length - 1]} and read at ${CURVE_BUDGETS.join(", ")}, as for the original rule's curve. It spends no budget. About a minute and a half in the background worker.`,
                `改进规则的估计曲线，不是检验：它在 300 下的尝试没有达到，那么它对先验的优势在哪里结束？一批新种子（${IMPROVED_CURVE_TEST[0]}–${IMPROVED_CURVE_TEST[1]}），每个成员在 ${CURVE_BUDGETS[CURVE_BUDGETS.length - 1]} 下运行一次，并在 ${CURVE_BUDGETS.join("、")} 下读取，与原规则的曲线相同。它不花预算。后台线程 (worker) 中约一分半钟。`,
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t(`From ${CURVE_BUDGETS[0]} to ${CURVE_BUDGETS[CURVE_BUDGETS.length - 1]} the improved rule's share will…`, `从 ${CURVE_BUDGETS[0]} 到 ${CURVE_BUDGETS[CURVE_BUDGETS.length - 1]}，改进规则的比例会……`)}</span>
              <select className={`${selectClass} max-w-full`} value={impCurvePrediction} onChange={(e) => setImpCurvePrediction(e.target.value as CurveOutcome | "")} aria-label={t("Improved curve prediction", "改进规则曲线预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="falls">{t("fall by more than 0.05", "下降超过 0.05")}</option>
                <option value="flat">{t("stay within 0.05", "变化在 0.05 以内")}</option>
                <option value="rises">{t("rise by more than 0.05", "上升超过 0.05")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runImpCurve} disabled={running || impCurvePrediction === ""}>
                {jobs.running === "selectcurve" && curveWhich === "improved" ? t("Running…", "运行中…") : t(`▶ Estimate the improved rule's share at ${CURVE_BUDGETS.length} budgets on ${IMPROVED_CURVE_TEST[1] - IMPROVED_CURVE_TEST[0] + 1} fresh seeds`, `▶ 在 ${IMPROVED_CURVE_TEST[1] - IMPROVED_CURVE_TEST[0] + 1} 个新种子上估计改进规则在 ${CURVE_BUDGETS.length} 个预算下的比例`)}
              </button>
              {jobs.running === "selectcurve" && curveWhich === "improved" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectcurve" && curveWhich === "improved" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {impCurve && impCurve.key === msKey && <BudgetCurveView report={impCurve.report} prediction={impCurve.prediction} seeds={IMPROVED_CURVE_TEST} improved />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-curve>
            <p className="text-xs text-muted">
              {t(
                `An estimation curve, not a test: how does the rule's rescue share change between 250, where the effect is clear, and 375, where the boundary test found none? One fresh set of seeds (${CURVE_TEST[0]}–${CURVE_TEST[1]}), each member run once at ${CURVE_BUDGETS[CURVE_BUDGETS.length - 1]} and read at ${CURVE_BUDGETS.join(", ")}, with a 95% interval at each. It spends nothing from any budget and passes or fails nothing. About a minute and a half in the background worker.`,
                `一条估计曲线，不是检验：规则的挽救比例在效应明确的 250 与边界检验未发现效应的 375 之间如何变化？一批新种子（${CURVE_TEST[0]}–${CURVE_TEST[1]}），每个成员在 ${CURVE_BUDGETS[CURVE_BUDGETS.length - 1]} 下运行一次，并在 ${CURVE_BUDGETS.join("、")} 下读取，每处都给出 95% 区间。它不花任何预算，也不判定通过或失败。后台线程 (worker) 中约一分半钟。`,
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t(`From ${CURVE_BUDGETS[0]} to ${CURVE_BUDGETS[CURVE_BUDGETS.length - 1]} the rescue share will…`, `从 ${CURVE_BUDGETS[0]} 到 ${CURVE_BUDGETS[CURVE_BUDGETS.length - 1]}，挽救比例会……`)}</span>
              <select className={`${selectClass} max-w-full`} value={curvePrediction} onChange={(e) => setCurvePrediction(e.target.value as CurveOutcome | "")} aria-label={t("Curve prediction", "曲线预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="falls">{t("fall by more than 0.05", "下降超过 0.05")}</option>
                <option value="flat">{t("stay within 0.05", "变化在 0.05 以内")}</option>
                <option value="rises">{t("rise by more than 0.05", "上升超过 0.05")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runCurve} disabled={running || curvePrediction === ""}>
                {jobs.running === "selectcurve" && curveWhich === "rule" ? t("Running…", "运行中…") : t(`▶ Estimate the share at ${CURVE_BUDGETS.length} budgets on ${CURVE_TEST[1] - CURVE_TEST[0] + 1} fresh seeds`, `▶ 在 ${CURVE_TEST[1] - CURVE_TEST[0] + 1} 个新种子上估计 ${CURVE_BUDGETS.length} 个预算下的比例`)}
              </button>
              {jobs.running === "selectcurve" && curveWhich === "rule" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectcurve" && curveWhich === "rule" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {curve && curve.key === msKey && <BudgetCurveView report={curve.report} prediction={curve.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-bothcurves>
            <CurvesComparedView />
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-cell>
            <p className="text-xs text-muted">
              {t(
                "Exploratory: inside the h_FF = 7 cell. Rerun one curve's seeds and look only at the towers that start at h_FF = 7: which member the prior picks there, and how much work each choice needs on the towers where they differ. About a minute and a half in the background worker.",
                "探索性：深入 h_FF = 7 这一格。重新运行一条曲线的种子，只看从 h_FF = 7 开始的积木塔：先验在那里选择哪个成员，以及在两种选择不同的积木塔上各需要多少工作量。后台线程 (worker) 中约一分半钟。",
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Seeds", "种子")}</span>
              <select className={`${selectClass} max-w-full`} value={cellWhich} onChange={(e) => setCellWhich(e.target.value as "rule" | "improved")} aria-label={t("Which curve's seeds", "哪条曲线的种子")}>
                <option value="rule">{t(`the original rule's curve, seeds ${CURVE_TEST[0]}–${CURVE_TEST[1]}`, `原规则的曲线，种子 ${CURVE_TEST[0]}–${CURVE_TEST[1]}`)}</option>
                <option value="improved">{t(`the improved rule's curve, seeds ${IMPROVED_CURVE_TEST[0]}–${IMPROVED_CURVE_TEST[1]}`, `改进规则的曲线，种子 ${IMPROVED_CURVE_TEST[0]}–${IMPROVED_CURVE_TEST[1]}`)}</option>
              </select>
            </label>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("At h_FF = 7 the prior picks a different member from the rule on…", "在 h_FF = 7 处，先验选择与规则不同成员的比例是……")}</span>
              <select className={`${selectClass} max-w-full`} value={cellPrediction} onChange={(e) => setCellPrediction(e.target.value as CellOutcome | "")} aria-label={t("Cell prediction", "这一格的预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="most">{t("most of the towers (over half)", "大多数积木塔（超过一半）")}</option>
                <option value="some">{t("some of them (10% to half)", "其中一部分（10% 到一半）")}</option>
                <option value="rare">{t("almost none (under 10%)", "几乎没有（少于 10%）")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runCell} disabled={running || cellPrediction === ""}>
                {jobs.running === "selectcell" ? t("Running…", "运行中…") : t("▶ Look inside the h_FF = 7 cell", "▶ 查看 h_FF = 7 这一格")}
              </button>
              {jobs.running === "selectcell" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectcell" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {cellLook && cellLook.key === msKey && <CellLookView report={cellLook.report} prediction={cellLook.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-threeway>
            <p className="text-xs text-muted">
              {t(
                `A three-way rule, suggested by the look inside the h_FF = 7 cell: take the prior's first choice where h_FF(start) = 7 and the improved rule elsewhere. Does it beat the improved rule at budget ${THREEWAY_BUDGET}? The idea and its pilot come from seeds already seen, so the test gets a new planned budget and fresh seeds. It needs many seeds, because the two rules differ on so few towers: about eight minutes in the background worker.`,
                `一条三向规则，由深入 h_FF = 7 一格的观察提出：在 h_FF(start) = 7 处采用先验的第一选择，其他地方用改进规则。它能在预算 ${THREEWAY_BUDGET} 下胜过改进规则吗？这个想法和它的预实验都来自已见过的种子，所以检验获得一份新的计划预算和新种子。由于两条规则只在很少的积木塔上不同，它需要很多种子：后台线程 (worker) 中约八分钟。`,
              )}
            </p>
            <ThreeWayPlanView />
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t(`At budget ${THREEWAY_BUDGET} on seeds ${THREEWAY_TEST[0]}–${THREEWAY_TEST[1]} the three-way rule will…`, `在预算 ${THREEWAY_BUDGET}、种子 ${THREEWAY_TEST[0]}–${THREEWAY_TEST[1]} 上，三向规则会……`)}</span>
              <select className={`${selectClass} max-w-full`} value={threeWayPrediction} onChange={(e) => setThreeWayPrediction(e.target.value as PreregOutcome | "")} aria-label={t("Three-way rule prediction", "三向规则预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="clear">{t("pass at its share (p < 0.025)", "在其份额下通过（p < 0.025）")}</option>
                <option value="direction">{t("win more, but not below its share", "赢得更多，但没有低于其份额")}</option>
                <option value="reversed">{t("win no more than the improved rule", "不比改进规则赢得更多")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runThreeWay} disabled={running || threeWayPrediction === ""}>
                {jobs.running === "selectthreeway" && twRun === 1 ? t("Running…", "运行中…") : t(`▶ Run try 1 once on ${THREEWAY_TEST[1] - THREEWAY_TEST[0] + 1} fresh seeds (${THREEWAY_TEST[0]}–${THREEWAY_TEST[1]})`, `▶ 在 ${THREEWAY_TEST[1] - THREEWAY_TEST[0] + 1} 个新种子（${THREEWAY_TEST[0]}–${THREEWAY_TEST[1]}）上运行一次第 1 次尝试`)}
              </button>
              {jobs.running === "selectthreeway" && twRun === 1 && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectthreeway" && twRun === 1 && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {threeWay && threeWay.key === msKey && <ThreeWayResult report={threeWay.report} prediction={threeWay.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-threeway2>
            <p className="text-xs text-muted">
              {t(
                `Try 2 of the three-way rule, the sequence's last 2.5%: does deferring to the prior at h_FF = 7 also beat the improved rule at budget ${THREEWAY2_BUDGET}? Sized the same way, from both curves' h_FF = 7 cells at ${THREEWAY2_BUDGET}. About six minutes in the background worker.`,
                `三向规则的第 2 次尝试，序列最后的 2.5%：在 h_FF = 7 处让给先验，在预算 ${THREEWAY2_BUDGET} 下也胜过改进规则吗？以同样方式，由两条曲线 ${THREEWAY2_BUDGET} 下的 h_FF = 7 一格确定规模。后台线程 (worker) 中约六分钟。`,
              )}
            </p>
            <ThreeWayPlanView which={2} />
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t(`At budget ${THREEWAY2_BUDGET} on seeds ${THREEWAY2_TEST[0]}–${THREEWAY2_TEST[1]} the three-way rule will…`, `在预算 ${THREEWAY2_BUDGET}、种子 ${THREEWAY2_TEST[0]}–${THREEWAY2_TEST[1]} 上，三向规则会……`)}</span>
              <select className={`${selectClass} max-w-full`} value={threeWay2Prediction} onChange={(e) => setThreeWay2Prediction(e.target.value as PreregOutcome | "")} aria-label={t("Three-way rule try 2 prediction", "三向规则第 2 次尝试预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="clear">{t("pass at its share (p < 0.025)", "在其份额下通过（p < 0.025）")}</option>
                <option value="direction">{t("win more, but not below its share", "赢得更多，但没有低于其份额")}</option>
                <option value="reversed">{t("win no more than the improved rule", "不比改进规则赢得更多")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runThreeWay2} disabled={running || threeWay2Prediction === ""}>
                {jobs.running === "selectthreeway" && twRun === 2 ? t("Running…", "运行中…") : t(`▶ Run try 2 once on ${THREEWAY2_TEST[1] - THREEWAY2_TEST[0] + 1} fresh seeds (${THREEWAY2_TEST[0]}–${THREEWAY2_TEST[1]})`, `▶ 在 ${THREEWAY2_TEST[1] - THREEWAY2_TEST[0] + 1} 个新种子（${THREEWAY2_TEST[0]}–${THREEWAY2_TEST[1]}）上运行一次第 2 次尝试`)}
              </button>
              {jobs.running === "selectthreeway" && twRun === 2 && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectthreeway" && twRun === 2 && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {threeWay2 && threeWay2.key === msKey && <ThreeWayResult report={threeWay2.report} prediction={threeWay2.prediction} which={2} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-aware>
            <p className="text-xs text-muted">
              {t(
                `A budget-aware rule, put together from the tests: the improved rule up to budget 300, and the three-way rule above it. How does it compare with the prior and with the improved rule at each budget? An estimate on one fresh set of ${AWARE_TEST[1] - AWARE_TEST[0] + 1} seeds, not a test. About three minutes in the background worker.`,
                `一条由各次检验拼成的随预算规则：预算 300 及以下用改进规则，以上用三向规则。在每个预算下，它与先验、与改进规则相比如何？在一组 ${AWARE_TEST[1] - AWARE_TEST[0] + 1} 个新种子上的估计，不是检验。后台线程 (worker) 中约三分钟。`,
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("Above 300, against the improved rule, the budget-aware rule will solve…", "在 300 以上，对改进规则，随预算规则会解出……")}</span>
              <select className={`${selectClass} max-w-full`} value={awarePrediction} onChange={(e) => setAwarePrediction(e.target.value as AwarePrediction | "")} aria-label={t("Budget-aware rule prediction", "随预算规则预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="more">{t("more towers", "更多积木塔")}</option>
                <option value="same">{t("the same number", "相同数量")}</option>
                <option value="fewer">{t("fewer towers", "更少积木塔")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runAware} disabled={running || awarePrediction === ""}>
                {jobs.running === "selectaware" ? t("Running…", "运行中…") : t(`▶ Estimate on seeds ${AWARE_TEST[0]}–${AWARE_TEST[1]}`, `▶ 在种子 ${AWARE_TEST[0]}–${AWARE_TEST[1]} 上估计`)}
              </button>
              {jobs.running === "selectaware" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectaware" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {aware && aware.key === msKey && <AwareResult report={aware.report} prediction={aware.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-threeway325>
            <p className="text-xs text-muted">
              {t(
                `The budget-aware rule switches to the three-way rule above 300, but no test has asked about budget ${THREEWAY325_BUDGET}. This asks it once, as a sequence of its own with the whole 5%, sized from the estimate's ${THREEWAY325_BUDGET} row. The rules differ on so few towers that it needs many seeds: about ten minutes in the background worker.`,
                `随预算规则在 300 以上换成三向规则，但还没有检验问过预算 ${THREEWAY325_BUDGET}。这里问一次，作为一个独立序列，用全部 5%，规模由估计中 ${THREEWAY325_BUDGET} 一行确定。两条规则只在很少的积木塔上不同，所以需要很多种子：后台线程 (worker) 中约十分钟。`,
              )}
            </p>
            <ThreeWay325PlanView />
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t(`At budget ${THREEWAY325_BUDGET} on seeds ${THREEWAY325_TEST[0]}–${THREEWAY325_TEST[1]} the three-way rule will…`, `在预算 ${THREEWAY325_BUDGET}、种子 ${THREEWAY325_TEST[0]}–${THREEWAY325_TEST[1]} 上，三向规则会……`)}</span>
              <select className={`${selectClass} max-w-full`} value={threeWay325Prediction} onChange={(e) => setThreeWay325Prediction(e.target.value as PreregOutcome | "")} aria-label={t("Three-way rule at 325 prediction", "三向规则 325 下的预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="clear">{t("pass (p < 0.05)", "通过（p < 0.05）")}</option>
                <option value="direction">{t("win more, but not below 0.05", "赢得更多，但没有低于 0.05")}</option>
                <option value="reversed">{t("win no more than the improved rule", "不比改进规则赢得更多")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runThreeWay325} disabled={running || threeWay325Prediction === ""}>
                {jobs.running === "selectthreeway" && twRun === 3 ? t("Running…", "运行中…") : t(`▶ Run once on ${THREEWAY325_TEST[1] - THREEWAY325_TEST[0] + 1} fresh seeds (${THREEWAY325_TEST[0]}–${THREEWAY325_TEST[1]})`, `▶ 在 ${THREEWAY325_TEST[1] - THREEWAY325_TEST[0] + 1} 个新种子（${THREEWAY325_TEST[0]}–${THREEWAY325_TEST[1]}）上运行一次`)}
              </button>
              {jobs.running === "selectthreeway" && twRun === 3 && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectthreeway" && twRun === 3 && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {threeWay325 && threeWay325.key === msKey && <ThreeWayResult report={threeWay325.report} prediction={threeWay325.prediction} which={3} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-size>
            <p className="text-xs text-muted">
              {t(
                `Exploratory: does deferring to the prior at h_FF = 7 carry over to a larger tower size? On ${SIZE_LOOK_BLOCKS}-block towers the rule is fitted again on that size's seeds 1–180, then compared with and without deferring, at budgets ${SIZE_LOOK_BUDGETS[0]} to ${SIZE_LOOK_BUDGETS[SIZE_LOOK_BUDGETS.length - 1]} on ${SIZE_LOOK_TEST[1] - SIZE_LOOK_TEST[0] + 1} fresh seeds. (7 and 10 blocks are in the block after the planned test.) A pilot, not a test: about three minutes in the background worker.`,
                `探索性：在 h_FF = 7 处让给先验，能推广到更大的积木塔尺寸吗？在 ${SIZE_LOOK_BLOCKS} 块的积木塔上，规则在该尺寸的种子 1–180 上重新拟合，然后在 ${SIZE_LOOK_TEST[1] - SIZE_LOOK_TEST[0] + 1} 个新种子上、预算 ${SIZE_LOOK_BUDGETS[0]} 到 ${SIZE_LOOK_BUDGETS[SIZE_LOOK_BUDGETS.length - 1]} 下比较让与不让。（7 块和 10 块在计划检验之后的区块中。）这是预实验，不是检验：后台线程 (worker) 中约三分钟。`,
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t(`On ${SIZE_LOOK_BLOCKS}-block towers, deferring at h_FF = 7 will…`, `在 ${SIZE_LOOK_BLOCKS} 块积木塔上，在 h_FF = 7 处让给先验会……`)}</span>
              <select className={`${selectClass} max-w-full`} value={sizePrediction} onChange={(e) => setSizePrediction(e.target.value as SizePrediction | "")} aria-label={t("Tower-size look prediction", "积木塔尺寸观察预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="larger">{t("help only at the larger budgets, as on 8 blocks", "只在较大预算下有帮助，与 8 块时一样")}</option>
                <option value="never">{t("never help", "从不有帮助")}</option>
                <option value="every">{t("help at every budget", "在每个预算下都有帮助")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runSize} disabled={running || sizePrediction === ""}>
                {jobs.running === "selectsize" && sizeRun === "look" ? t("Running…", "运行中…") : t(`▶ Look on seeds ${SIZE_LOOK_TEST[0]}–${SIZE_LOOK_TEST[1]}`, `▶ 在种子 ${SIZE_LOOK_TEST[0]}–${SIZE_LOOK_TEST[1]} 上观察`)}
              </button>
              {jobs.running === "selectsize" && sizeRun === "look" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectsize" && sizeRun === "look" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {sizeLook && sizeLook.key === msKey && <SizeLookView report={sizeLook.report} prediction={sizeLook.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-size450>
            <p className="text-xs text-muted">
              {t(
                `The planned test the look suggested: on 9-block towers at budget ${SIZE_TEST_BUDGET}, does deferring to the prior at h_FF = 7 beat the rule refitted for that size? A sequence of its own with one try at 5%, on fresh seeds. About six minutes in the background worker.`,
                `观察所提出的计划检验：在预算 ${SIZE_TEST_BUDGET} 的 9 块积木塔上，在 h_FF = 7 处让给先验，能胜过为该尺寸重新拟合的规则吗？一个独立序列，只有一次尝试，α = 5%，在新种子上。后台线程 (worker) 中约六分钟。`,
              )}
            </p>
            <SizeTestPlanView />
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t(`At budget ${SIZE_TEST_BUDGET} on seeds ${SIZE_TEST[0]}–${SIZE_TEST[1]} the three-way rule will…`, `在预算 ${SIZE_TEST_BUDGET}、种子 ${SIZE_TEST[0]}–${SIZE_TEST[1]} 上，三向规则会……`)}</span>
              <select className={`${selectClass} max-w-full`} value={sizeTestPrediction} onChange={(e) => setSizeTestPrediction(e.target.value as PreregOutcome | "")} aria-label={t("Nine-block test prediction", "9 块积木塔检验预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="clear">{t("pass (p < 0.05)", "通过（p < 0.05）")}</option>
                <option value="direction">{t("win more, but not below 0.05", "赢得更多，但没有低于 0.05")}</option>
                <option value="reversed">{t("win no more than the refitted rule", "不比重新拟合的规则赢得更多")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runSizeTest} disabled={running || sizeTestPrediction === ""}>
                {jobs.running === "selectsize" && sizeRun === "test" ? t("Running…", "运行中…") : t(`▶ Run once on ${SIZE_TEST[1] - SIZE_TEST[0] + 1} fresh seeds (${SIZE_TEST[0]}–${SIZE_TEST[1]})`, `▶ 在 ${SIZE_TEST[1] - SIZE_TEST[0] + 1} 个新种子（${SIZE_TEST[0]}–${SIZE_TEST[1]}）上运行一次`)}
              </button>
              {jobs.running === "selectsize" && sizeRun === "test" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectsize" && sizeRun === "test" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {sizeTest && sizeTest.key === msKey && <SizeTestResult report={sizeTest.report} prediction={sizeTest.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-size-other>
            <p className="text-xs text-muted">
              {t(
                "Exploratory: the same look at two more sizes. The rule is refitted on that size's seeds 1–180 and kept as fitted, whatever form it takes, then compared with deferring to the prior at h_FF = 7, on 1,000 fresh seeds. A pilot, not a test: a few minutes in the background worker.",
                "探索性：在另外两个尺寸上做同样的观察。规则在该尺寸的种子 1–180 上重新拟合，不论形式如何都按拟合结果保留，然后在 1,000 个新种子上与在 h_FF = 7 处让给先验比较。这是预实验，不是检验：后台线程 (worker) 中几分钟。",
              )}
            </p>
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <label className="flex items-center gap-2">
                <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Size", "尺寸")}</span>
                <select className={selectClass} value={otherBlocks} onChange={(e) => setOtherBlocks(Number(e.target.value) as 10 | 7)} aria-label={t("Other tower size", "其他积木塔尺寸")}>
                  <option value={10}>{t("10 blocks (seeds 37293–38292)", "10 块（种子 37293–38292）")}</option>
                  <option value={7}>{t("7 blocks (seeds 38293–39292)", "7 块（种子 38293–39292）")}</option>
                </select>
              </label>
            </div>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t(`On ${otherBlocks}-block towers, deferring at h_FF = 7 will win…`, `在 ${otherBlocks} 块积木塔上，在 h_FF = 7 处让给先验会……`)}</span>
              <select className={`${selectClass} max-w-full`} value={otherPrediction} onChange={(e) => setOtherPrediction(e.target.value as SizePrediction | "")} aria-label={t("Other-size look prediction", "其他尺寸观察预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="larger">{t("only from some budget up", "只从某个预算起赢")}</option>
                <option value="every">{t("at every budget", "在每个预算下都赢")}</option>
                <option value="never">{t("at no budget", "在任何预算下都不赢")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runOtherSize} disabled={running || otherPrediction === ""}>
                {jobs.running === "selectsize" && sizeRun === "other" ? t("Running…", "运行中…") : t(`▶ Look on ${otherBlocks}-block towers`, `▶ 在 ${otherBlocks} 块积木塔上观察`)}
              </button>
              {jobs.running === "selectsize" && sizeRun === "other" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectsize" && sizeRun === "other" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {otherSize && otherSize.key === `${msKey}|${otherBlocks}` && <SizeLookView report={otherSize.report} prediction={otherSize.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-size10>
            <p className="text-xs text-muted">
              {t(
                `The planned test the cost-benefit view picked: on 10-block towers at budget ${SIZE10_TEST_BUDGET}, does deferring to the prior at h_FF = 7 beat the rule refitted for that size (which splits on gap)? A sequence of its own with one try at 5%, on fresh seeds. About ten minutes in the background worker.`,
                `成本收益视图选出的计划检验：在预算 ${SIZE10_TEST_BUDGET} 的 10 块积木塔上，在 h_FF = 7 处让给先验，能胜过为该尺寸重新拟合的规则（它按差距 (gap) 切分）吗？一个独立序列，只有一次尝试，α = 5%，在新种子上。后台线程 (worker) 中约十分钟。`,
              )}
            </p>
            <SizeTestPlanView blocks={10} />
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t(`At budget ${SIZE10_TEST_BUDGET} on seeds ${SIZE10_PLANNED[0]}–${SIZE10_PLANNED[1]} the three-way rule will…`, `在预算 ${SIZE10_TEST_BUDGET}、种子 ${SIZE10_PLANNED[0]}–${SIZE10_PLANNED[1]} 上，三向规则会……`)}</span>
              <select className={`${selectClass} max-w-full`} value={size10Prediction} onChange={(e) => setSize10Prediction(e.target.value as PreregOutcome | "")} aria-label={t("Ten-block test prediction", "10 块积木塔检验预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="clear">{t("pass (p < 0.05)", "通过（p < 0.05）")}</option>
                <option value="direction">{t("win more, but not below 0.05", "赢得更多，但没有低于 0.05")}</option>
                <option value="reversed">{t("win no more than the refitted rule", "不比重新拟合的规则赢得更多")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runSize10Test} disabled={running || size10Prediction === ""}>
                {jobs.running === "selectsize" && sizeRun === "test10" ? t("Running…", "运行中…") : t(`▶ Run once on ${SIZE10_PLANNED[1] - SIZE10_PLANNED[0] + 1} fresh seeds (${SIZE10_PLANNED[0]}–${SIZE10_PLANNED[1]})`, `▶ 在 ${SIZE10_PLANNED[1] - SIZE10_PLANNED[0] + 1} 个新种子（${SIZE10_PLANNED[0]}–${SIZE10_PLANNED[1]}）上运行一次`)}
              </button>
              {jobs.running === "selectsize" && sizeRun === "test10" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectsize" && sizeRun === "test10" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {size10Test && size10Test.key === msKey && <SizeTestResult report={size10Test.report} prediction={size10Test.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-lowtail>
            <p className="text-xs text-muted">
              {t(
                `Exploratory: why deferring at h_FF = 7 fails on 7 blocks. There a third of towers start below h_FF = 7, while on larger towers 7 is in the low tail. If the mechanism follows the low end of each size's range, deferring at h_FF ${LOWTAIL_DEFER[0]} to ${LOWTAIL_DEFER[LOWTAIL_DEFER.length - 1]} should help on 7 blocks instead. On ${LOWTAIL_TEST[1] - LOWTAIL_TEST[0] + 1} fresh seeds, against the refitted rule. A pilot, not a test: a few minutes in the background worker.`,
                `探索性：为什么在 h_FF = 7 处让步在 7 块上失败。那里有三分之一的塔起点低于 h_FF = 7，而在更大的积木塔上 7 处于低端尾部。如果机制跟随每个尺寸取值范围的低端，那么在 7 块上改为在 h_FF ${LOWTAIL_DEFER[0]} 到 ${LOWTAIL_DEFER[LOWTAIL_DEFER.length - 1]} 处让步应该会有帮助。在 ${LOWTAIL_TEST[1] - LOWTAIL_TEST[0] + 1} 个新种子上，对比重新拟合的规则。这是预实验，不是检验：后台线程 (worker) 中几分钟。`,
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("Deferring on the low end of 7-block towers will win…", "在 7 块积木塔的低端让步会……")}</span>
              <select className={`${selectClass} max-w-full`} value={lowTailPrediction} onChange={(e) => setLowTailPrediction(e.target.value as SizePrediction | "")} aria-label={t("Low-end pilot prediction", "低端预实验预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="every">{t("at every budget", "在每个预算下都赢")}</option>
                <option value="larger">{t("only from some budget up", "只从某个预算起赢")}</option>
                <option value="never">{t("at no budget", "在任何预算下都不赢")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runLowTail} disabled={running || lowTailPrediction === ""}>
                {jobs.running === "selectsize" && sizeRun === "lowtail" ? t("Running…", "运行中…") : t(`▶ Look on seeds ${LOWTAIL_TEST[0]}–${LOWTAIL_TEST[1]}`, `▶ 在种子 ${LOWTAIL_TEST[0]}–${LOWTAIL_TEST[1]} 上观察`)}
              </button>
              {jobs.running === "selectsize" && sizeRun === "lowtail" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectsize" && sizeRun === "lowtail" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {lowTail && lowTail.key === msKey && <LowTailView rows={lowTail.report.rows} deferTowers={lowTail.report.deferTowers} differ={lowTail.report.differ} instances={lowTail.report.instances} prediction={lowTail.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-lowtail7>
            <p className="text-xs text-muted">
              {t(
                `The next planned test from the cost-benefit table: on 7-block towers at budget ${LOWTAIL_TEST_BUDGET}, does deferring to the prior on that size's low end (h_FF ${LOWTAIL_DEFER[0]} to ${LOWTAIL_DEFER[LOWTAIL_DEFER.length - 1]}) beat the refitted rule? The explanation was found after the fact, so the pilot above only suggests it; this test fixes the set, the budget, fresh seeds and α before it runs. A sequence of its own with one try at 5%. A few minutes in the background worker.`,
                `成本收益表中的下一个计划检验：在预算 ${LOWTAIL_TEST_BUDGET} 的 7 块积木塔上，在该尺寸的低端（h_FF ${LOWTAIL_DEFER[0]} 到 ${LOWTAIL_DEFER[LOWTAIL_DEFER.length - 1]}）让给先验，能胜过重新拟合的规则吗？这个解释是事后找到的，所以上面的预实验只是提示；这次检验在运行前固定了集合、预算、新种子和 α。一个独立序列，只有一次尝试，α = 5%。后台线程 (worker) 中几分钟。`,
              )}
            </p>
            <SizeTestPlanView blocks={7} />
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t(`At budget ${LOWTAIL_TEST_BUDGET} on seeds ${LOWTAIL_PLANNED[0]}–${LOWTAIL_PLANNED[1]} the low-end rule will…`, `在预算 ${LOWTAIL_TEST_BUDGET}、种子 ${LOWTAIL_PLANNED[0]}–${LOWTAIL_PLANNED[1]} 上，低端规则会……`)}</span>
              <select className={`${selectClass} max-w-full`} value={lowTailTestPrediction} onChange={(e) => setLowTailTestPrediction(e.target.value as PreregOutcome | "")} aria-label={t("Low-end test prediction", "低端检验预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="clear">{t("pass (p < 0.05)", "通过（p < 0.05）")}</option>
                <option value="direction">{t("win more, but not below 0.05", "赢得更多，但没有低于 0.05")}</option>
                <option value="reversed">{t("win no more than the refitted rule", "不比重新拟合的规则赢得更多")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runLowTailTest} disabled={running || lowTailTestPrediction === ""}>
                {jobs.running === "selectsize" && sizeRun === "test7" ? t("Running…", "运行中…") : t(`▶ Run once on ${LOWTAIL_PLANNED[1] - LOWTAIL_PLANNED[0] + 1} fresh seeds (${LOWTAIL_PLANNED[0]}–${LOWTAIL_PLANNED[1]})`, `▶ 在 ${LOWTAIL_PLANNED[1] - LOWTAIL_PLANNED[0] + 1} 个新种子（${LOWTAIL_PLANNED[0]}–${LOWTAIL_PLANNED[1]}）上运行一次`)}
              </button>
              {jobs.running === "selectsize" && sizeRun === "test7" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectsize" && sizeRun === "test7" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {lowTailTest && lowTailTest.key === msKey && <SizeTestResult report={lowTailTest.report} prediction={lowTailTest.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-bottom>
            <p className="text-xs text-muted">
              {t(
                `Exploratory: if the mechanism follows the low end of each size's range, one rule with no fixed number should work everywhere. This one defers to the prior on the bottom fifth of h_FF(start), read off the training seeds' counts, and is compared with the refitted rule on ${BOTTOM_LOOK_TEST[1] - BOTTOM_LOOK_TEST[0] + 1} fresh seeds (${BOTTOM_LOOK_TEST[0]}–${BOTTOM_LOOK_TEST[1]}) at ${BOTTOM_LOOK_BUDGETS.join(", ")}, with the size's tested set beside it on the same towers. From a minute on 7 blocks to a few minutes on 10 in the background worker.`,
                `探索性：如果机制跟随每个尺寸取值范围的低端，那么一条没有固定数字的规则应该在每个尺寸上都有效。这条规则在 h_FF(start) 的最低五分之一（按训练种子的计数确定）让给先验，并在 ${BOTTOM_LOOK_TEST[1] - BOTTOM_LOOK_TEST[0] + 1} 个新种子（${BOTTOM_LOOK_TEST[0]}–${BOTTOM_LOOK_TEST[1]}）上、在 ${BOTTOM_LOOK_BUDGETS.join("、")} 下与重新拟合的规则比较，同一批塔上并列该尺寸已检验的集合。在后台线程 (worker) 中，7 块约一分钟，10 块要几分钟。`,
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Tower size", "积木塔尺寸")}</span>
              <select className={selectClass} value={bottomBlocks} onChange={(e) => setBottomBlocks(Number(e.target.value) as 7 | 8 | 9 | 10)} aria-label={t("Bottom-fifth tower size", "最低五分之一的积木塔尺寸")}>
                {[7, 8, 9, 10].map((b) => (
                  <option key={b} value={b}>
                    {t(`${b} blocks`, `${b} 块`)}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t(`At ${BOTTOM_LOOK_BUDGETS[BOTTOM_LOOK_BUDGETS.length - 1]}, deferring on the bottom fifth will… the refitted rule`, `在 ${BOTTOM_LOOK_BUDGETS[BOTTOM_LOOK_BUDGETS.length - 1]} 下，在最低五分之一让步会……重新拟合的规则`)}</span>
              <select className={`${selectClass} max-w-full`} value={bottomPrediction} onChange={(e) => setBottomPrediction(e.target.value as BottomPrediction | "")} aria-label={t("Bottom-fifth prediction", "最低五分之一预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="wins">{t("beat", "胜过")}</option>
                <option value="even">{t("tie with", "打平")}</option>
                <option value="loses">{t("lose to", "输给")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runBottom} disabled={running || bottomPrediction === ""}>
                {jobs.running === "selectsets" && setsRun === "bottom" ? t("Running…", "运行中…") : t(`▶ Look on ${bottomBlocks}-block towers`, `▶ 在 ${bottomBlocks} 块积木塔上观察`)}
              </button>
              {jobs.running === "selectsets" && setsRun === "bottom" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectsets" && setsRun === "bottom" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {bottomLook && bottomLook.key === `${msKey}|${bottomBlocks}` && <BottomShareView looks={[{ blocks: bottomLook.report.cfg.blocks, instances: bottomLook.report.instances, sets: bottomLook.report.sets }]} prediction={bottomLook.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-fitted>
            <p className="text-xs text-muted">
              {t(
                `Exploratory: instead of a fixed share, fit the deferral set on each size's training seeds 1–180, taking the h_FF values where the prior's choice beat the refitted rule's at ${FITTED_BUDGET}. Then compare it with the refitted rule on ${FITTED_LOOK_TEST[1] - FITTED_LOOK_TEST[0] + 1} fresh seeds (${FITTED_LOOK_TEST[0]}–${FITTED_LOOK_TEST[1]}), with the size's tested set beside it. The fit runs first and shows no progress; from about a minute on 7 blocks to a few minutes on 10.`,
                `探索性：不用固定比例，而是在每个尺寸的训练种子 1–180 上拟合让步集合，取在 ${FITTED_BUDGET} 下先验的选择胜过重新拟合的规则的那些 h_FF 值。然后在 ${FITTED_LOOK_TEST[1] - FITTED_LOOK_TEST[0] + 1} 个新种子（${FITTED_LOOK_TEST[0]}–${FITTED_LOOK_TEST[1]}）上与重新拟合的规则比较，并列该尺寸已检验的集合。拟合先运行，不显示进度；7 块约一分钟，10 块要几分钟。`,
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Tower size", "积木塔尺寸")}</span>
              <select className={selectClass} value={fittedBlocks} onChange={(e) => setFittedBlocks(Number(e.target.value) as 7 | 8 | 9 | 10)} aria-label={t("Fitted-set tower size", "拟合集合的积木塔尺寸")}>
                {[7, 8, 9, 10].map((b) => (
                  <option key={b} value={b}>
                    {t(`${b} blocks`, `${b} 块`)}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t(`At ${FITTED_BUDGET}, deferring on the fitted set will… the refitted rule`, `在 ${FITTED_BUDGET} 下，在拟合的集合让步会……重新拟合的规则`)}</span>
              <select className={`${selectClass} max-w-full`} value={fittedPrediction} onChange={(e) => setFittedPrediction(e.target.value as BottomPrediction | "")} aria-label={t("Fitted-set prediction", "拟合集合预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="wins">{t("beat", "胜过")}</option>
                <option value="even">{t("tie with", "打平")}</option>
                <option value="loses">{t("lose to", "输给")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runFitted} disabled={running || fittedPrediction === ""}>
                {jobs.running === "selectsets" && setsRun === "fitted" ? t("Running…", "运行中…") : t(`▶ Fit and look on ${fittedBlocks}-block towers`, `▶ 在 ${fittedBlocks} 块积木塔上拟合并观察`)}
              </button>
              {jobs.running === "selectsets" && setsRun === "fitted" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectsets" && setsRun === "fitted" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {fittedLook && fittedLook.key === `${msKey}|${fittedBlocks}` && <BottomShareView kind="fitted" looks={[{ blocks: fittedLook.report.cfg.blocks, instances: fittedLook.report.instances, sets: fittedLook.report.sets }]} prediction={fittedLook.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-growth>
            <p className="text-xs text-muted">
              {t(
                `Exploratory: does the fitted set get better with more training? On 10-block towers, fit the deferral set on training seeds 1–n for n = ${GROWTH_TRAINS.join(", ")}, ${growthFixed ? `keeping the rule and prior at their tested fit on seeds 1–${FIXED_RULE_TRAIN} so only the set changes` : "refitting the rule and prior on the same seeds each time"}, and compare each with h_FF = 7 alone on the same ${growthTest[1] - growthTest[0] + 1} fresh seeds (${growthTest[0]}–${growthTest[1]}). The longest run here: about ${growthFixed ? "twelve" : "fifteen"} minutes in the background worker.`,
                `探索性：拟合的集合会随更多训练而变好吗？在 10 块积木塔上，对 n = ${GROWTH_TRAINS.join("、")}，在训练种子 1–n 上拟合让步集合，${growthFixed ? `规则和先验保持在种子 1–${FIXED_RULE_TRAIN} 上已检验的拟合，所以只有集合在变` : "每次都在同样的种子上重新拟合规则和先验"}，并在同样 ${growthTest[1] - growthTest[0] + 1} 个新种子（${growthTest[0]}–${growthTest[1]}）上与只在 h_FF = 7 让步比较。这是这里最长的运行：后台线程 (worker) 中约${growthFixed ? "十二" : "十五"}分钟。`,
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t(`At ${BOTTOM_LOOK_BUDGETS[0]}, the fitted set will beat the rule…`, `在 ${BOTTOM_LOOK_BUDGETS[0]} 下，拟合的集合会胜过规则……`)}</span>
              <select className={`${selectClass} max-w-full`} value={growthPrediction} onChange={(e) => setGrowthPrediction(e.target.value as GrowthPrediction | "")} aria-label={t("Training-size prediction", "训练规模预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="always">{t("at every training size", "在每个训练规模下")}</option>
                <option value="later">{t("only with more training", "只有在更多训练后")}</option>
                <option value="mixed">{t("at some sizes, with no steady trend", "在部分规模下，没有稳定趋势")}</option>
                <option value="never">{t("at no training size", "在任何训练规模下都不")}</option>
              </select>
            </label>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span>{t("The rule underneath", "底下的规则")}</span>
              <select className={`${selectClass} max-w-full`} value={growthFixed ? "fixed" : "refit"} onChange={(e) => setGrowthFixed(e.target.value === "fixed")} aria-label={t("Rule under the fitted set", "拟合集合底下的规则")}>
                <option value="refit">{t("refitted on each training set", "在每个训练集上重新拟合")}</option>
                <option value="fixed">{t(`held at its tested ${FIXED_RULE_TRAIN}-seed fit`, `固定为已检验的 ${FIXED_RULE_TRAIN} 种子拟合`)}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runGrowth} disabled={running || growthPrediction === ""}>
                {jobs.running === "selectgrowth" ? t("Running…", "运行中…") : t(`▶ Fit on ${GROWTH_TRAINS.join(", ")} training seeds and look`, `▶ 在 ${GROWTH_TRAINS.join("、")} 个训练种子上拟合并观察`)}
              </button>
              {jobs.running === "selectgrowth" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectgrowth" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {growth && growth.key === `${msKey}|${growthFixed}` && <GrowthView rows={growth.report.rows.map((r) => ({ ...r, cells: r.cells.map((c): [number, number, number] => [c.ff, c.rescued, c.lost]) }))} prediction={growth.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-window>
            <p className="text-xs text-muted">
              {t(
                `How much does one look of ${WINDOW_SIZE} towers move? Score the tested set (h_FF 7) and the 180-seed fitted set (h_FF 6–8) against the same 180-seed rule on one of ${WINDOW_COUNT} disjoint windows of fresh 10-block towers (this one: seeds ${windowSeeds[0]}–${windowSeeds[1]}). About three minutes in the background worker.`,
                `一次 ${WINDOW_SIZE} 座塔的观察会变动多少？在 ${WINDOW_COUNT} 个互不重叠的 10 块新塔窗口之一上（这一个：种子 ${windowSeeds[0]}–${windowSeeds[1]}），用同一条 180 种子规则给已检验集合（h_FF 7）和 180 种子拟合的集合（h_FF 6–8）打分。后台线程 (worker) 中约三分钟。`,
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span>{t("Window", "窗口")}</span>
              <select className={`${selectClass} max-w-full`} value={windowW} onChange={(e) => setWindowW(Number(e.target.value))} aria-label={t("Window of fresh towers", "新塔窗口")}>
                {Array.from({ length: WINDOW_COUNT }, (_, w) => (
                  <option key={w} value={w}>
                    {w + 1}: {WINDOW_START + WINDOW_SIZE * w}–{WINDOW_START + WINDOW_SIZE * (w + 1) - 1}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t(`At ${BOTTOM_LOOK_BUDGETS[0]}, deferring at h_FF = 7 alone will…`, `在 ${BOTTOM_LOOK_BUDGETS[0]} 下，只在 h_FF = 7 让步会……`)}</span>
              <select className={`${selectClass} max-w-full`} value={windowPrediction} onChange={(e) => setWindowPrediction(e.target.value as WindowPrediction | "")} aria-label={t("Window prediction", "窗口预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="win">{t("beat the rule", "胜过规则")}</option>
                <option value="tie">{t("tie with it", "与之打平")}</option>
                <option value="lose">{t("lose to it", "输给规则")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runWindow} disabled={running || windowPrediction === ""}>
                {jobs.running === "selectwindow" ? t("Running…", "运行中…") : t(`▶ Score window ${windowW + 1}`, `▶ 给窗口 ${windowW + 1} 打分`)}
              </button>
              {jobs.running === "selectwindow" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectwindow" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {windowRun && windowRun.key === `${msKey}|${windowW}` && <WindowSpreadView rows={[windowRun.row]} prediction={windowRun.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-hetero>
            <p className="text-xs text-muted">
              {t(
                "Do several samples share one win share? Pick a group of recorded counts (one set and budget over the six windows, or the six planned tests) and run Pearson's χ² test of homogeneity with its exact p-value, found by listing every way the same total of wins could fall into groups of the same sizes. Runs in a moment.",
                "几个样本是否共享同一个获胜比例？选择一组已记录的计数（某个集合和预算在六个窗口上的计数，或六次计划检验），运行皮尔逊 (Pearson) χ² 同质性检验 (homogeneity test) 及其精确 p 值：列举同样的总胜数落入同样大小的各组的所有方式。瞬间完成。",
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span>{t("Groups", "分组")}</span>
              <select className={`${selectClass} max-w-full`} value={heteroId} onChange={(e) => setHeteroId(e.target.value)} aria-label={t("Groups to compare", "要比较的分组")}>
                {Object.keys(HETERO_GROUPS).map((id) => (
                  <option key={id} value={id}>
                    {tb(HETERO_GROUPS[id])}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("The groups will…", "这些分组会……")}</span>
              <select className={`${selectClass} max-w-full`} value={heteroPrediction} onChange={(e) => setHeteroPrediction(e.target.value as HeteroPrediction | "")} aria-label={t("Agreement prediction", "一致性预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="same">{t("look like one shared win share (p ≥ 0.05)", "看起来共享同一个获胜比例（p ≥ 0.05）")}</option>
                <option value="differ">{t("differ by more than chance (p < 0.05)", "差异超出随机性（p < 0.05）")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={() => heteroPrediction !== "" && setHeteroRun({ id: heteroId, prediction: heteroPrediction })} disabled={heteroPrediction === ""}>
                {t("▶ Test agreement", "▶ 检验一致性")}
              </button>
            </div>
            {heteroRun && heteroRun.id === heteroId && <HeteroCheckView id={heteroRun.id} counts={heteroCounts(heteroRun.id, WINDOW_ROWS, RUNS_ROWS)} prediction={heteroRun.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-power>
            <p className="text-xs text-muted">
              {t(
                `Could the agreement check have noticed a real gap? Simulate ${POWER_SIMS.toLocaleString("en-US")} sets of six planned tests at their own sizes, three at a true share half a gap below the pooled share and three half a gap above, and count how often the exact test gives p < 0.05. About a minute in the background worker.`,
                `一致性检验本可能发现真实差距吗？在六次计划检验各自的规模上模拟 ${POWER_SIMS.toLocaleString("en-US")} 组检验：三次的真实比例比合并比例低半个差距，三次高半个差距，统计精确检验给出 p < 0.05 的频率。后台线程 (worker) 中约一分钟。`,
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span>{t("True gap", "真实差距")}</span>
              <select className={`${selectClass} max-w-full`} value={powerGap} onChange={(e) => setPowerGap(Number(e.target.value))} aria-label={t("True gap between the tests' shares", "各检验比例之间的真实差距")}>
                {POWER_GAPS.filter((g) => g > 0).map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("The check will notice the gap…", "检验发现这个差距的频率会……")}</span>
              <select className={`${selectClass} max-w-full`} value={powerPrediction} onChange={(e) => setPowerPrediction(e.target.value as PowerPrediction | "")} aria-label={t("Power prediction", "功效预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="low">{t("less than half the time", "少于一半")}</option>
                <option value="mid">{t("half the time to 80%", "一半到 80%")}</option>
                <option value="high">{t("at least 80% of the time", "至少 80%")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runPower} disabled={running || powerPrediction === ""}>
                {jobs.running === "heteropower" ? t("Running…", "运行中…") : t(`▶ Simulate ${POWER_SIMS.toLocaleString("en-US")} sets`, `▶ 模拟 ${POWER_SIMS.toLocaleString("en-US")} 组`)}
              </button>
              {jobs.running === "heteropower" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "heteropower" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {powerRun && powerRun.gap === powerGap && <AgreePowerView rows={powerRun.rows} sizes={agreeInputs(RUNS_ROWS).sizes} prediction={powerRun.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-bound>
            <p className="text-xs text-muted">
              {t(
                "Which gaps between the planned tests' settings do the data rule out? For true gaps from 0 to 0.4, simulate 1,000 sets of six tests at their sizes and see how often they look as close to agreement as the real ones. Runs in a moment.",
                "数据排除了计划检验各设置之间的哪些差距？对 0 到 0.4 的真实差距，在各检验的规模上模拟 1,000 组六次检验，看它们多常像真实的检验那样接近一致。瞬间完成。",
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span>{t("Pattern", "模式")}</span>
              <select className={`${selectClass} max-w-full`} value={boundPattern} onChange={(e) => setBoundPattern(e.target.value as GapPattern)} aria-label={t("Pattern of gaps", "差距模式")}>
                {(Object.keys(PATTERN_LABEL) as GapPattern[]).map((k) => (
                  <option key={k} value={k}>
                    {tb(PATTERN_LABEL[k])}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("The largest gap the data cannot rule out is…", "数据无法排除的最大差距是……")}</span>
              <select className={`${selectClass} max-w-full`} value={boundPrediction} onChange={(e) => setBoundPrediction(e.target.value as BoundPrediction | "")} aria-label={t("Bound prediction", "界限预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="small">{t("below 0.1", "低于 0.1")}</option>
                <option value="mid">{t("0.1 up to 0.2", "0.1 到 0.2")}</option>
                <option value="large">{t("0.2 or more", "0.2 或以上")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={() => boundPrediction !== "" && setBoundRun({ g: plannedGapBound(RUNS_ROWS), pattern: boundPattern, bounds: boundPattern === "split" ? [] : plannedPatternBounds(RUNS_ROWS, boundPattern), prediction: boundPrediction })} disabled={boundPrediction === ""}>
                {t("▶ Find the bound", "▶ 求出界限")}
              </button>
            </div>
            {boundRun && boundRun.pattern === boundPattern && (boundRun.pattern === "split" ? <GapBoundView bound={boundRun.g} prediction={boundRun.prediction} /> : <PatternBoundsView rows={RUNS_ROWS} bounds={boundRun.bounds} prediction={boundRun.prediction} />)}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-order>
            <p className="text-xs text-muted">
              {t(
                `A check on the sign test's assumption: replay one planned test tower by tower (seeds ${ORDER_TESTS[orderId].test[0]}–${ORDER_TESTS[orderId].test[1]}) and read the towers only one choice solved in seed order. If neighbouring seeds gave related towers, wins and losses would come in streaks. The runs test counts the streaks. Up to about twelve minutes in the background worker for the largest test.`,
                `检查符号检验的假设：逐塔重演一次计划检验（种子 ${ORDER_TESTS[orderId].test[0]}–${ORDER_TESTS[orderId].test[1]}），按种子顺序读出只有一种选择能解出的塔。如果相邻种子给出相关的塔，胜负就会成串出现。游程检验 (runs test) 统计这些串。最大的检验在后台线程 (worker) 中约需十二分钟。`,
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span>{t("Planned test", "计划检验")}</span>
              <select className={`${selectClass} max-w-full`} value={orderId} onChange={(e) => setOrderId(e.target.value)} aria-label={t("Planned test to replay", "要重演的计划检验")}>
                {Object.keys(ORDER_TESTS).map((id) => (
                  <option key={id} value={id}>
                    {tb(ORDER_LABEL[id])}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("Wins and losses in seed order will…", "按种子顺序，胜负会……")}</span>
              <select className={`${selectClass} max-w-full`} value={orderPrediction} onChange={(e) => setOrderPrediction(e.target.value as OrderPrediction | "")} aria-label={t("Seed-order prediction", "种子顺序预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="streaks">{t("come in streaks", "成串出现")}</option>
                <option value="none">{t("look like a random order", "看起来像随机顺序")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runOrder} disabled={running || orderPrediction === ""}>
                {jobs.running === "selectorder" ? t("Running…", "运行中…") : t("▶ Replay in seed order", "▶ 按种子顺序重演")}
              </button>
              {jobs.running === "selectorder" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectorder" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {orderRun && orderRun.key === `${msKey}|${orderId}` && <RunsView rows={[orderRun.row]} prediction={orderRun.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-defer>
            <p className="text-xs text-muted">
              {t(
                `An exploratory pilot the 9-block split suggested: at large budgets the refitted rule also loses to the prior at h_FF = 8. On ${DEFER_LOOK_TEST[1] - DEFER_LOOK_TEST[0] + 1} fresh 9-block towers, defer to the prior at h_FF 7 and 8, and compare tower by tower with deferring at 7 alone, at budgets ${DEFER_LOOK_BUDGETS.join(", ")}. Not a test: it tells whether a planned test is worth its seeds. About six minutes in the background worker.`,
                `9 块拆分提出的一个探索性预实验：在较大预算下，重新拟合的规则在 h_FF = 8 处也会输给先验。在 ${DEFER_LOOK_TEST[1] - DEFER_LOOK_TEST[0] + 1} 座新的 9 块积木塔上，在 h_FF 7 和 8 处让给先验，并在预算 ${DEFER_LOOK_BUDGETS.join("、")} 下与只在 7 处让给先验逐塔比较。这不是检验：它说明一次计划检验是否值得它的种子。后台线程 (worker) 中约六分钟。`,
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("Deferring at h_FF = 8 as well will…", "在 h_FF = 8 也让给先验会……")}</span>
              <select className={`${selectClass} max-w-full`} value={deferPrediction} onChange={(e) => setDeferPrediction(e.target.value as DeferPrediction | "")} aria-label={t("Wider deferral prediction", "更宽让步预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="wide">{t("solve more towers at every budget", "在每个预算下都解出更多塔")}</option>
                <option value="narrow">{t("solve no more towers at any budget", "在任何预算下都不多解出塔")}</option>
                <option value="mixed">{t("help at some budgets and hurt at others", "在一些预算下有帮助、另一些预算下有害")}</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button className={buttonClass} onClick={runDefer} disabled={running || deferPrediction === ""}>
                {jobs.running === "selectdefer" ? t("Running…", "运行中…") : t(`▶ Look on seeds ${DEFER_LOOK_TEST[0]}–${DEFER_LOOK_TEST[1]}`, `▶ 在种子 ${DEFER_LOOK_TEST[0]}–${DEFER_LOOK_TEST[1]} 上观察`)}
              </button>
              {jobs.running === "selectdefer" && (
                <button className={buttonClass} onClick={jobs.cancel}>
                  {t("■ Stop", "■ 停止")}
                </button>
              )}
              {jobs.running === "selectdefer" && jobs.progress && (
                <span className="font-mono text-[11px] text-muted" aria-live="polite">
                  {jobs.progress.done} / {jobs.progress.total}
                </span>
              )}
            </div>
            {deferLook && deferLook.key === msKey && <DeferLookView rows={deferLook.report.rows} wide={deferLook.report.wide} narrow={deferLook.report.narrow} differ={deferLook.report.differ} added={deferLook.report.addedTowers} instances={deferLook.report.instances} prediction={deferLook.prediction} />}
          </div>
          <div className="space-y-1 border-l border-line/60 pl-2" data-select-study-block>
            <p className="text-xs text-muted">
              {t(
                "The whole study on one page: the question, every pre-registered test with its share and p-value, the planned sequence with weighted Holm, the estimation curve, and the exploratory looks kept apart. Built from the recorded counts, so it does not need any run above.",
                "整个研究的一页摘要：问题、每次预注册检验的比例和 p 值、带加权 Holm 校正的计划序列、估计曲线，以及单独列出的探索性观察。由记录的计数生成，所以不需要运行上面任何区块。",
              )}
            </p>
            <StudySummaryButton />
          </div>
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
            <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
            <span>{t("On seeds 361–780 the fixed rule will…", "在种子 361–780 上，固定的规则会……")}</span>
            <select className={`${selectClass} max-w-full`} value={powdPrediction} onChange={(e) => setPowdPrediction(e.target.value as PreregOutcome | "")} aria-label={t("Powered test prediction", "足够功效检验预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="clear">{t("clearly solve more (sign test p < 0.05)", "明确解出更多（符号检验 p < 0.05）")}</option>
              <option value="direction">{t("solve more, but not clearly", "解出更多，但不明确")}</option>
              <option value="reversed">{t("solve no more than the prior's first choice", "不比先验的第一选择解出更多")}</option>
            </select>
          </label>
          <button className={buttonClass} onClick={runPowd} disabled={running || powdPrediction === ""}>
            {jobs.running === "selectpowered" ? t("Running…", "运行中…") : t("▶ Test once on 420 fresh seeds (361–780)", "▶ 在 420 个新种子（361–780）上测试一次")}
          </button>
          {powdShown && (() => {
            const r = powdShown.report;
            const pv = signTestP(r.selOnly, r.priorOnly);
            const outcome: PreregOutcome = r.selOnly > r.priorOnly && pv < 0.05 ? "clear" : r.selOnly > r.priorOnly ? "direction" : "reversed";
            const net = r.selOnly - r.priorOnly;
            const spendZero = r.diffBoot !== null && r.diffBoot.lo < 0 && r.diffBoot.hi > 0;
            return (
              <div className="space-y-1" data-select-powered-result>
                <p className={outcome === powdShown.prediction ? "text-solution" : "text-warn"} data-select-powered-verdict={outcome} data-only={`${r.selOnly}/${r.priorOnly}`} data-p={round(pv, 4)}>
                  {t(
                    `On seeds 361–780 the fixed rule solves ${r.selOnly} instances the prior's first choice misses and misses ${r.priorOnly} it solves (sign test p = ${round(pv, 4)}), out of ${r.rescuable} that some member solves and the prior's choice does not; spend changes by ${pm(r.diff)} per instance${r.diffBoot ? ` (bootstrap ${round(r.diffBoot.lo, 1)} to ${round(r.diffBoot.hi, 1)})` : ""}.${outcome === powdShown.prediction ? " — as you predicted." : " — not what you predicted."}${outcome === "clear" ? ` A test of the size the power analysis asked for, fixed in advance, came out clear. The effect is small and narrow: ${net} more instances solved out of ${r.instances}, on larger towers at a tight budget only, from one split on a starting estimate rather than from a controller that reconsiders during search${spendZero ? "; the spend interval still includes zero" : ""}.` : ""}`,
                    `在种子 361–780 上，固定的规则解出 ${r.selOnly} 个先验第一选择解不出的实例，丢掉 ${r.priorOnly} 个它能解出的（符号检验 p = ${round(pv, 4)}），而某个成员能解、先验选择解不出的实例共有 ${r.rescuable} 个；每实例花费变化 ${pm(r.diff)}${r.diffBoot ? `（bootstrap ${round(r.diffBoot.lo, 1)} 到 ${round(r.diffBoot.hi, 1)}）` : ""}。${outcome === powdShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}${outcome === "clear" ? `一个按功效分析要求的规模、事先固定的检验得到了明确结果。效应小而窄：${r.instances} 个实例中多解出 ${net} 个，只在预算紧张下的较大积木塔上，来自对起始估计的一次切分，而不是来自在搜索中重新考虑的控制器${spendZero ? "；花费区间仍然包含零" : ""}。` : ""}`,
                  )}
                </p>
                <SaveToNotebook
                  label={t("Save the outcome to the notebook", "把结果保存到笔记本")}
                  build={() => ({
                    name: "Powered selection test · towers, seeds 361–780",
                    module: "meta-reasoning",
                    configuration: { test: "selectpowered", testSeeds: r.testSeeds, trainSeeds: r.trainSeeds, rule: r.rule },
                    results: `Rule-only ${r.selOnly}, prior-only ${r.priorOnly} of ${r.instances} instances; sign test p = ${round(pv, 4)}.`,
                    // wins/losses/n feed a sign-test report; looks (one character per instance, in seed order) feed a sequential one
                    resultRows: selectionOutcome(r, "powered").resultRows,
                  })}
                />
                <div className="space-y-2 border-t border-line/60 pt-2" data-select-sequential>
                  <p className="text-xs text-muted">
                    {t(
                      "Could the test have stopped sooner? A sequential probability ratio test (SPRT, Wald) looks after every instance and stops once the evidence is strong enough either way. Its alternative was fixed before this test, at the rates seeds 181–360 showed (a disagreement is a rescue with probability 6/7), and it is set for at most 5% false alarms and 20% misses. Recomputing the ordinary sign test after every instance and stopping at the first p < 0.05 (peeking) has no such guarantee.",
                      "检验能更早停下吗？序贯概率比检验 (SPRT, Wald) 在每个实例之后都看一次，一旦证据在任一方向上足够强就停止。它的备择假设在这次检验之前就已固定，取种子 181–360 显示的比率（一次分歧是挽救的概率为 6/7），并设定为至多 5% 误报和 20% 漏报。每个实例后重新计算普通符号检验、在第一次 p < 0.05 时停下（偷看, peeking）则没有这样的保证。",
                    )}
                  </p>
                  <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
                    <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
                    <span>{t("Reading seeds 361–780 in order, the sequential test will…", "按顺序读取种子 361–780，序贯检验会……")}</span>
                    <select className={`${selectClass} max-w-full`} value={seqPrediction} onChange={(e) => setSeqPrediction(e.target.value as SeqOutcome | "")} aria-label={t("Sequential prediction", "序贯预测")}>
                      <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                      <option value="early">{t("stop for an effect within the first half", "在前一半内因效应停下")}</option>
                      <option value="late">{t("stop for an effect in the second half", "在后一半因效应停下")}</option>
                      <option value="none">{t("stop for no effect, or never decide", "因无效应停下，或始终不决")}</option>
                    </select>
                  </label>
                  <button className={buttonClass} onClick={() => seqPrediction && setSeqShown({ report: r, prediction: seqPrediction })} disabled={seqPrediction === ""}>
                    {t("▶ Run the sequential test and simulate its error rates", "▶ 运行序贯检验并模拟其错误率")}
                  </button>
                  {seqShown && seqShown.report === r && (() => {
                    const p1 = 6 / 7;
                    const sq = sequentialSignTest(r.outcomes, p1);
                    const peek = peekingStop(r.outcomes);
                    const half = r.outcomes.length / 2;
                    const so: SeqOutcome = sq.decision !== "effect" ? "none" : sq.stoppedAt <= half ? "early" : "late";
                    const n = r.outcomes.length;
                    const sims = [
                      { id: "none", name: t("no effect (3.5 rescues and 3.5 losses per 180)", "无效应（每 180 个挽救 3.5、损失 3.5）"), o: sequentialOperating(n, 3.5 / 180, 3.5 / 180, p1, 2000, 1) },
                      { id: "effect", name: t("the effect seeds 181–360 showed (6 and 1 per 180)", "种子 181–360 显示的效应（每 180 个 6 和 1）"), o: sequentialOperating(n, 6 / 180, 1 / 180, p1, 2000, 2) },
                    ];
                    const pct = (v: number) => `${round(v * 100, 1)}%`;
                    const z = sims[0].o;
                    return (
                      <div className="space-y-1" data-select-sequential-result>
                        <p className={so === seqShown.prediction ? "text-solution" : "text-warn"} data-select-sequential-verdict={so} data-stopped={sq.stoppedAt} data-decision={sq.decision} data-peek={peek ?? "never"}>
                          {t(
                            `${sq.decision === "effect" ? `The sequential test stops for an effect after ${sq.stoppedAt} of ${n} instances (${sq.rescues} rescues, ${sq.losses} losses).` : sq.decision === "none" ? `The sequential test stops for no effect after ${sq.stoppedAt} of ${n} instances (${sq.rescues} rescues, ${sq.losses} losses).` : `The sequential test never decides in ${n} instances (${sq.rescues} rescues, ${sq.losses} losses).`}${so === seqShown.prediction ? " — as you predicted." : " — not what you predicted."} Peeking at the fixed test would first have said p < 0.05 ${peek === null ? "never" : `after ${peek} instances`}. In 2,000 simulated runs with no effect the sequential test raises a false alarm ${pct(z.effect)} of the time and uses ${round(z.meanStop, 0)} instances on average, while peeking raises one ${pct(z.peeking)} of the time against ${pct(z.fixed)} for the fixed test run once (counting only false alarms in the rescue direction).`,
                            `${sq.decision === "effect" ? `序贯检验在 ${n} 个实例中的第 ${sq.stoppedAt} 个之后因效应停下（${sq.rescues} 次挽救，${sq.losses} 次损失）。` : sq.decision === "none" ? `序贯检验在 ${n} 个实例中的第 ${sq.stoppedAt} 个之后因无效应停下（${sq.rescues} 次挽救，${sq.losses} 次损失）。` : `序贯检验在 ${n} 个实例中始终未决（${sq.rescues} 次挽救，${sq.losses} 次损失）。`}${so === seqShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}偷看固定检验会${peek === null ? "从不" : `在第 ${peek} 个实例之后`}第一次显示 p < 0.05。在 2,000 次无效应的模拟中，序贯检验误报的比例为 ${pct(z.effect)}，平均使用 ${round(z.meanStop, 0)} 个实例；偷看的误报比例为 ${pct(z.peeking)}，而只运行一次的固定检验为 ${pct(z.fixed)}（只计挽救方向的误报）。`,
                          )}
                        </p>
                        <div className="overflow-x-auto">
                          <table className="w-full border-collapse font-mono text-[11px]" aria-label={t("Sequential test error rates", "序贯检验错误率")}>
                            <thead>
                              <tr className="border-b border-line text-left text-muted">
                                <th className="px-2 py-1 font-normal">{t("simulated truth", "模拟的真实情况")}</th>
                                <th className="px-2 py-1 font-normal">{t("SPRT: effect", "SPRT：有效应")}</th>
                                <th className="px-2 py-1 font-normal">{t("SPRT: none", "SPRT：无效应")}</th>
                                <th className="px-2 py-1 font-normal">{t("SPRT: undecided", "SPRT：未决")}</th>
                                <th className="px-2 py-1 font-normal">{t("SPRT: mean instances", "SPRT：平均实例数")}</th>
                                <th className="px-2 py-1 font-normal">{t("peeking: effect", "偷看：有效应")}</th>
                                <th className="px-2 py-1 font-normal">{t(`fixed at ${n}: effect`, `固定 ${n}：有效应`)}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {sims.map((x) => (
                                <tr key={x.id} className="border-b border-line/40" data-select-sequential-row={x.id} data-effect={round(x.o.effect, 3)} data-peeking={round(x.o.peeking, 3)} data-fixed={round(x.o.fixed, 3)} data-mean-stop={round(x.o.meanStop, 0)}>
                                  <td className="px-2 py-1">{x.name}</td>
                                  <td className="px-2 py-1">{pct(x.o.effect)}</td>
                                  <td className="px-2 py-1">{pct(x.o.none)}</td>
                                  <td className="px-2 py-1">{pct(x.o.undecided)}</td>
                                  <td className="px-2 py-1">{round(x.o.meanStop, 0)}</td>
                                  <td className="px-2 py-1">{pct(x.o.peeking)}</td>
                                  <td className="px-2 py-1">{pct(x.o.fixed)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            );
          })()}
        </div>
        <div className="space-y-2 border-t border-line pt-2" data-select-boundary>
          <p className="text-xs text-muted">
            {t(
              "Where does the effect end? The rule and prior stay exactly as fixed for the powered test (seeds 1–180, budget 250) and are applied to the same 420 fresh seeds at budgets 250, 375, 500, 750 and 1,000. Each search is run once at 1,000: a fixed search is deterministic, so it solves within a smaller budget exactly when it finished below it.",
              "效应在哪里结束？规则和先验保持为足够功效检验所固定的样子（种子 1–180，预算 250），应用到同样 420 个新种子上，预算分别为 250、375、500、750 和 1,000。每个搜索只在 1,000 下运行一次：固定搜索是确定性的，所以它在更小预算内能解出，当且仅当它在低于该预算时完成。",
            )}
          </p>
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
            <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
            <span>{t("Rescues will stop clearly outnumbering losses…", "挽救不再明显多于损失的地方……")}</span>
            <select className={`${selectClass} max-w-full`} value={bndPrediction} onChange={(e) => setBndPrediction(e.target.value as BoundaryOutcome | "")} aria-label={t("Boundary prediction", "边界预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="250">{t("right after 250 (by 375)", "紧接 250 之后（到 375 时）")}</option>
              <option value="500">{t("around 500 to 750", "大约在 500 到 750")}</option>
              <option value="1000">{t("only at 1,000", "只在 1,000")}</option>
              <option value="beyond">{t("not even at 1,000", "到 1,000 也不会")}</option>
            </select>
          </label>
          <button className={buttonClass} onClick={runBnd} disabled={running || bndPrediction === ""}>
            {jobs.running === "selectboundary" ? t("Running…", "运行中…") : t("▶ Apply the fixed rule at five budgets", "▶ 在五个预算下应用固定规则")}
          </button>
          {bndShown && (() => {
            const r = bndShown.report;
            const clear = (x: { selOnly: number; priorOnly: number }) => x.selOnly > x.priorOnly && signTestP(x.selOnly, x.priorOnly) < 0.05;
            const firstNot = r.rows.find((x) => !clear(x));
            const outcome: BoundaryOutcome = !firstNot ? "beyond" : firstNot.budget <= 375 ? "250" : firstNot.budget <= 750 ? "500" : "1000";
            return (
              <div className="space-y-1" data-select-boundary-result>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse font-mono text-[11px]" aria-label={t("Selection effect by budget", "按预算的选择效应")}>
                    <thead>
                      <tr className="border-b border-line text-left text-muted">
                        <th className="px-2 py-1 font-normal">{t("budget", "预算")}</th>
                        <th className="px-2 py-1 font-normal">{t("rescued / lost", "挽救 / 损失")}</th>
                        <th className="px-2 py-1 font-normal">{t("sign test p", "符号检验 p")}</th>
                        <th className="px-2 py-1 font-normal">{t("rescuable", "可挽救")}</th>
                        <th className="px-2 py-1 font-normal">{t("failures: rule / prior", "失败：规则 / 先验")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.rows.map((x) => (
                        <tr key={x.budget} className="border-b border-line/40" data-select-boundary-row={x.budget} data-only={`${x.selOnly}/${x.priorOnly}`}>
                          <td className="px-2 py-1">{x.budget}</td>
                          <td className="px-2 py-1">{x.selOnly} / {x.priorOnly}</td>
                          <td className="px-2 py-1">{round(signTestP(x.selOnly, x.priorOnly), 3)}</td>
                          <td className="px-2 py-1">{x.rescuable}</td>
                          <td className="px-2 py-1">{x.failedRule} / {x.failedPrior}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className={outcome === bndShown.prediction ? "text-solution" : "text-warn"} data-select-boundary-verdict={outcome}>
                  {t(
                    `${firstNot ? `The rescues stop clearly outnumbering the losses at budget ${firstNot.budget} (${firstNot.selOnly} against ${firstNot.priorOnly}).` : "The rescues clearly outnumber the losses at every budget."}${outcome === bndShown.prediction ? " — as you predicted." : " — not what you predicted."} More instances are rescuable at larger budgets, yet the rule rescues fewer of them: once both searches have room to finish, picking h_FF on easy-looking towers no longer matters. The effect lives only where the budget is tight.`,
                    `${firstNot ? `在预算 ${firstNot.budget} 时挽救不再明显多于损失（${firstNot.selOnly} 对 ${firstNot.priorOnly}）。` : "在每个预算下挽救都明显多于损失。"}${outcome === bndShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}预算越大可挽救的实例越多，规则挽救的却越少：一旦两个搜索都有余地完成，在看起来容易的积木塔上选 h_FF 就不再重要。效应只存在于预算紧张的地方。`,
                  )}
                </p>
              </div>
            );
          })()}
        </div>
        <div className="space-y-2 border-t border-line pt-2" data-select-reconsider>
          <p className="text-xs text-muted">
            {t(
              "Does reconsidering during search add anything to choosing once at the start? On each of the 420 fresh seeds the learned controller starts with the member the fixed rule picks, then evaluates and switches as usual (to the prior's best other member first), paying for every evaluation and switch. It is compared instance by instance with selection alone, at budgets 250 and 1,000.",
              "在搜索中重新考虑，能给起点处的一次选择增加什么吗？在 420 个新种子的每一个上，学习控制器从固定规则选出的成员开始，然后照常评估和切换（先切到先验认为最好的另一个成员），每次评估和切换都要付费。在预算 250 和 1,000 下，逐实例与单纯选择比较。",
            )}
          </p>
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
            <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
            <span>{t("Adding reconsideration will solve more instances…", "加上重新考虑会解出更多实例……")}</span>
            <select className={`${selectClass} max-w-full`} value={recPrediction} onChange={(e) => setRecPrediction(e.target.value as ReconsiderOutcome | "")} aria-label={t("Reconsideration prediction", "重新考虑预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="both">{t("at both budgets", "在两个预算下都会")}</option>
              <option value="large">{t("only at the larger budget", "只在较大预算下")}</option>
              <option value="neither">{t("at neither budget", "两个预算下都不会")}</option>
            </select>
          </label>
          <button className={buttonClass} onClick={runRec} disabled={running || recPrediction === ""}>
            {jobs.running === "selectreconsider" ? t("Running…", "运行中…") : t("▶ Selection, then reconsider, on 420 fresh seeds", "▶ 先选择再重新考虑，420 个新种子")}
          </button>
          {recShown && (() => {
            const r = recShown.report;
            const more = (x: { recOnly: number; aloneOnly: number }) => x.recOnly > x.aloneOnly;
            const at = (b: number) => r.rows.find((x) => x.budget === b);
            const small = at(250),
              large = at(1000);
            const outcome: ReconsiderOutcome = small && large && more(small) && more(large) ? "both" : large && more(large) ? "large" : "neither";
            return (
              <div className="space-y-1" data-select-reconsider-result>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse font-mono text-[11px]" aria-label={t("Selection with and without reconsidering", "有无重新考虑的选择")}>
                    <thead>
                      <tr className="border-b border-line text-left text-muted">
                        <th className="px-2 py-1 font-normal">{t("budget", "预算")}</th>
                        <th className="px-2 py-1 font-normal">{t("only reconsidering solves / only selection alone", "只有重新考虑解出 / 只有单纯选择解出")}</th>
                        <th className="px-2 py-1 font-normal">{t("sign test p", "符号检验 p")}</th>
                        <th className="px-2 py-1 font-normal">{t("failures: alone / reconsidering", "失败：单纯 / 重新考虑")}</th>
                        <th className="px-2 py-1 font-normal">{t("spend difference per instance", "每实例花费差")}</th>
                        <th className="px-2 py-1 font-normal">{t("switches", "切换")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.rows.map((x) => (
                        <tr key={x.budget} className="border-b border-line/40" data-select-reconsider-row={x.budget} data-only={`${x.recOnly}/${x.aloneOnly}`} data-diff={x.diff ? round(x.diff.mean, 1) : ""}>
                          <td className="px-2 py-1">{x.budget}</td>
                          <td className="px-2 py-1">{x.recOnly} / {x.aloneOnly}</td>
                          <td className="px-2 py-1">{round(signTestP(x.recOnly, x.aloneOnly), 3)}</td>
                          <td className="px-2 py-1">{x.alone.failed} / {x.reconsider.failed}</td>
                          <td className="px-2 py-1">{pm(x.diff)}{x.diffBoot ? ` [${round(x.diffBoot.lo, 1)}, ${round(x.diffBoot.hi, 1)}]` : ""}</td>
                          <td className="px-2 py-1">{x.reconsider.switches}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className={outcome === recShown.prediction ? "text-solution" : "text-warn"} data-select-reconsider-verdict={outcome}>
                  {t(
                    `${small ? `At 250 reconsidering solves ${small.recOnly} instances selection alone misses and loses ${small.aloneOnly} it solves, spending ${pm(small.diff)} more per instance.` : ""} ${large ? `At 1,000 it solves ${large.recOnly} that selection alone misses and loses ${large.aloneOnly} (p = ${round(signTestP(large.recOnly, large.aloneOnly), 3)}), spending ${pm(large.diff)} more.` : ""}${outcome === recShown.prediction ? " — as you predicted." : " — not what you predicted."} Where selection works, at the tight budget, the meta level's evaluations and switches eat the budget that selection saved. With room to spare it can rescue selection's failures, but not clearly, and it costs more on average: the old trade-off of reconsidering, now on top of a good first choice.`,
                    `${small ? `在 250 下，重新考虑解出 ${small.recOnly} 个单纯选择解不出的实例，丢掉 ${small.aloneOnly} 个它能解出的，每实例多花 ${pm(small.diff)}。` : ""}${large ? `在 1,000 下，它解出 ${large.recOnly} 个单纯选择解不出的，丢掉 ${large.aloneOnly} 个（p = ${round(signTestP(large.recOnly, large.aloneOnly), 3)}），多花 ${pm(large.diff)}。` : ""}${outcome === recShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}在选择有效的地方，也就是预算紧张时，元层的评估和切换吃掉了选择省下的预算。预算宽裕时它能挽救选择的失败，但并不明确，而且平均花费更多：这是重新考虑的老取舍，只不过现在叠加在一个好的初始选择之上。`,
                  )}
                </p>
                <div className="space-y-2 border-t border-line/60 pt-2" data-reconsider-price>
                  <p className="text-xs text-muted">
                    {t(
                      "Fewer failures for more spend is worth it only if a failure is expensive. Count each failure as k budgets (as in the split-from-start pricing above): from which k does reconsidering on top of selection cost less on average than selection alone?",
                      "用更多花费换更少失败，只有在失败代价高时才值得。把每次失败算作 k 个预算（与上面从起点分配的定价相同）：从哪个 k 起，选择加重新考虑的平均代价低于单纯选择？",
                    )}
                  </p>
                  <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
                    <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
                    <span>{t("At 1,000 reconsidering pays once a failure costs…", "在 1,000 下，当一次失败的代价达到……时重新考虑才划算")}</span>
                    <select className={`${selectClass} max-w-full`} value={recPricePrediction} onChange={(e) => setRecPricePrediction(e.target.value as RecPriceOutcome | "")} aria-label={t("Reconsideration price prediction", "重新考虑定价预测")}>
                      <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                      <option value="low">{t("under 2 budgets", "不到 2 个预算")}</option>
                      <option value="mid">{t("2 to 5 budgets", "2 到 5 个预算")}</option>
                      <option value="high">{t("more than 5 budgets", "超过 5 个预算")}</option>
                      <option value="never">{t("it never pays", "永远不划算")}</option>
                    </select>
                  </label>
                  <button className={buttonClass} onClick={() => recPricePrediction && setRecPriceShown({ report: r, prediction: recPricePrediction })} disabled={recPricePrediction === ""}>
                    {t("▶ Price failures for reconsidering", "▶ 为重新考虑的失败定价")}
                  </button>
                  {recPriceShown && recPriceShown.report === r && (() => {
                    const price = (x: ReconsiderReport["rows"][number]) => breakEvenPrice(x.reconsider, x.alone, r.instances, x.budget);
                    const k1000 = large ? price(large) : null;
                    const k250 = small ? price(small) : null;
                    const po: RecPriceOutcome = k1000 === null ? "never" : k1000 < 2 ? "low" : k1000 <= 5 ? "mid" : "high";
                    return (
                      <p className={po === recPriceShown.prediction ? "text-solution" : "text-warn"} data-reconsider-price-verdict={po} data-break-even={k1000 === null ? "never" : round(k1000, 2)}>
                        {t(
                          `At 1,000 reconsidering costs less than selection alone once a failure counts as ${k1000 === null ? "— never" : `${round(k1000, 2)} budgets or more`}; at 250 ${k250 === null ? "it never pays, because it also fails more often" : `from ${round(k250, 2)} budgets`}.${po === recPriceShown.prediction ? " — as you predicted." : " — not what you predicted."} This is close to the break-even of the 10% split from the start (about 2.5 budgets): with room to spare, two different kinds of insurance against failure cost about the same.`,
                          `在 1,000 下，当一次失败算作 ${k1000 === null ? "——永远不" : `${round(k1000, 2)} 个预算或更多`}时，重新考虑的代价低于单纯选择；在 250 下${k250 === null ? "永远不划算，因为它也失败得更多" : `从 ${round(k250, 2)} 个预算起`}。${po === recPriceShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}这接近从起点分 10% 的盈亏平衡点（约 2.5 个预算）：预算宽裕时，两种不同的失败保险代价差不多。`,
                        )}
                      </p>
                    );
                  })()}
                </div>
              </div>
            );
          })()}
        </div>
        <div className="space-y-2 border-t border-line pt-2" data-select-domains>
          <p className="text-xs text-muted">
            {t(
              "Is the tight-budget effect special to the towers? The same procedure runs in the other two domains: a one-split rule and a prior fitted on seeds 1–180 of the robot and of road delivery (one size up, budget 250), written down, then tested once on seeds 361–780.",
              "预算紧张时的效应是积木塔特有的吗？在另外两个领域运行同样的流程：在机器人和道路配送的种子 1–180 上（大一级，预算 250）拟合单切分规则和先验，写下来，然后在种子 361–780 上只测试一次。",
            )}
          </p>
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
            <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
            <span>{t("The rule will clearly solve more than the prior's first choice on…", "规则会明确比先验的第一选择解出更多的领域……")}</span>
            <select className={`${selectClass} max-w-full`} value={domPrediction} onChange={(e) => setDomPrediction(e.target.value as DomainsOutcome | "")} aria-label={t("Domains prediction", "领域预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="both">{t("both domains", "两个领域")}</option>
              <option value="one">{t("one of them", "其中一个")}</option>
              <option value="neither">{t("neither", "都不会")}</option>
            </select>
          </label>
          <button className={buttonClass} onClick={runDom} disabled={running || domPrediction === ""}>
            {jobs.running === "selectdomains" ? t("Running…", "运行中…") : t("▶ Fit and test once on the robot and road delivery", "▶ 在机器人和道路配送上拟合并测试一次")}
          </button>
          {domShown && (() => {
            const clear = (r: PreregisteredReport) => r.selOnly > r.priorOnly && signTestP(r.selOnly, r.priorOnly) < 0.05;
            const n = domShown.reports.filter(clear).length;
            const outcome: DomainsOutcome = n === domShown.reports.length ? "both" : n > 0 ? "one" : "neither";
            const dn = (d: string) => (d === "gripper" ? t("robot", "机器人") : d === "road" ? t("road delivery", "道路配送") : t("towers", "积木塔"));
            const ruleText = (r: PreregisteredReport) => (Number.isFinite(r.rule.threshold) ? `${r.rule.feature} ≤ ${round(r.rule.threshold, 2)} → ${r.rule.below}, ${t("else", "否则")} ${r.rule.above}` : t(`always ${r.rule.below}`, `总是 ${r.rule.below}`));
            return (
              <div className="space-y-1" data-select-domains-result>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse font-mono text-[11px]" aria-label={t("Selection in the other domains", "其他领域中的选择")}>
                    <thead>
                      <tr className="border-b border-line text-left text-muted">
                        <th className="px-2 py-1 font-normal">{t("domain", "领域")}</th>
                        <th className="px-2 py-1 font-normal">{t("fixed rule", "固定规则")}</th>
                        <th className="px-2 py-1 font-normal">{t("rescued / lost", "挽救 / 损失")}</th>
                        <th className="px-2 py-1 font-normal">{t("sign test p", "符号检验 p")}</th>
                        <th className="px-2 py-1 font-normal">{t("failures: rule / prior", "失败：规则 / 先验")}</th>
                        <th className="px-2 py-1 font-normal">{t("notebook", "笔记本")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {domShown.reports.map((r) => (
                        <tr key={r.cfg.domain} className="border-b border-line/40" data-select-domains-row={r.cfg.domain} data-only={`${r.selOnly}/${r.priorOnly}`}>
                          <td className="px-2 py-1">{dn(r.cfg.domain)}</td>
                          <td className="px-2 py-1">{ruleText(r)}</td>
                          <td className="px-2 py-1">{r.selOnly} / {r.priorOnly}</td>
                          <td className="px-2 py-1">{round(signTestP(r.selOnly, r.priorOnly), 4)}</td>
                          <td className="px-2 py-1">{r.failedRule} / {r.failedPrior} {t(`of ${r.instances}`, `/ ${r.instances}`)}</td>
                          <td className="px-2 py-1">
                            <SaveToNotebook label={t(`Save ${r.cfg.domain}`, `保存 ${r.cfg.domain}`)} build={() => selectionOutcome(r, `Selection test · ${r.cfg.domain}, seeds ${r.testSeeds[0]}–${r.testSeeds[1]}`)} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className={outcome === domShown.prediction ? "text-solution" : "text-warn"} data-select-domains-verdict={outcome}>
                  {t(
                    `The rule clearly solves more in ${n} of ${domShown.reports.length} domains.${outcome === domShown.prediction ? " — as you predicted." : " — not what you predicted."} Read the rules before the counts: on the robot every instance is solved at 250, so there is nothing to rescue, and on road delivery the training seeds chose a constant rule (always goal count) that beats the prior's per-instance first choice while nine in ten instances fail either way. That is a miscalibrated prior corrected, not per-instance selection; only the towers show a rule that actually splits.`,
                    `规则在 ${domShown.reports.length} 个领域中的 ${n} 个明确解出更多。${outcome === domShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}先读规则再读计数：在机器人上 250 下每个实例都能解出，没有可挽救的；在道路配送上训练种子选出的是常数规则（总是 goal count），它胜过先验逐实例的第一选择，而两种做法都有九成实例失败。这是修正了一个失准的先验，而不是逐实例选择；只有积木塔上的规则真正做了切分。`,
                  )}
                </p>
              </div>
            );
          })()}
        </div>
        <div className="space-y-2 border-t border-line pt-2" data-select-forest>
          <p className="text-xs text-muted">
            {t(
              "Every sign test of the selection rule so far, in the order it was run, as the share of disagreements the rule wins (rescues ÷ (rescues + losses)) with a 95% Wilson interval. 0.5 means no effect. Hollow dots are tests on seeds the rule was tuned on or replications; filled dots were fixed before the seeds were seen.",
              "到目前为止选择规则的每一次符号检验，按运行顺序排列，显示规则赢下的分歧比例（挽救 ÷（挽救 + 损失））及 95% Wilson 区间。0.5 表示无效应。空心点是在调过规则的种子上的检验或重复；实心点是在看到种子之前就固定的检验。",
            )}
          </p>
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
            <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
            <span>{t("Read from the tuned seeds to the powered test, the towers' rescue share…", "从调过的种子读到足够功效的检验，积木塔的挽救比例……")}</span>
            <select className={`${selectClass} max-w-full`} value={forestPrediction} onChange={(e) => setForestPrediction(e.target.value as ForestOutcome | "")} aria-label={t("Forest prediction", "森林图预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="shrinks">{t("shrinks towards 0.5", "向 0.5 收缩")}</option>
              <option value="steady">{t("stays about the same", "大致不变")}</option>
              <option value="grows">{t("grows", "增大")}</option>
            </select>
          </label>
          <button className={buttonClass} onClick={() => forestPrediction && setForestShown(forestPrediction)} disabled={forestPrediction === ""}>
            {t("▶ Show every test of the rule", "▶ 显示规则的每一次检验")}
          </button>
          {forestShown && (() => {
            const share = (x: { rescued: number; lost: number }) => (x.rescued + x.lost ? x.rescued / (x.rescued + x.lost) : null);
            const tuned = share(SELECTION_TESTS.find((x) => x.id === "tuned")!)!;
            const powered = share(SELECTION_TESTS.find((x) => x.id === "powered")!)!;
            const outcome: ForestOutcome = powered < tuned - 0.05 ? "shrinks" : powered > tuned + 0.05 ? "grows" : "steady";
            const W = 160;
            // a description of the three pre-registered tower tests together, drawn apart from the tests themselves
            const pool = pooledShare(SELECTION_TESTS.filter((x) => x.id === "prereg" || x.id === "powered" || x.id === "replication"));
            return (
              <div className="space-y-1" data-select-forest-result>
                <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Every test of the selection rule, scrollable", "选择规则的每一次检验（可滚动）")}>
                  <table className="w-full border-collapse font-mono text-[11px]" aria-label={t("Every test of the selection rule", "选择规则的每一次检验")}>
                    <thead>
                      <tr className="border-b border-line text-left text-muted">
                        <th className="px-2 py-1 font-normal">{t("test", "检验")}</th>
                        <th className="px-2 py-1 font-normal">{t("rescued / lost", "挽救 / 损失")}</th>
                        <th className="px-2 py-1 font-normal">{t("share won [95% interval]", "赢下比例 [95% 区间]")}</th>
                        <th className="px-2 py-1 font-normal">
                          <span className="sr-only">{t("interval drawn on 0 to 1", "在 0 到 1 上画出的区间")}</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {SELECTION_TESTS.map((x) => {
                        const sh = share(x);
                        const ci = wilson(x.rescued, x.rescued + x.lost);
                        return (
                          <tr key={x.id} className="border-b border-line/40" data-select-forest-row={x.id} data-share={sh === null ? "none" : round(sh, 3)} data-kind={x.kind}>
                            <td className="px-2 py-1">{t(x.label.en, x.label.zh)}</td>
                            <td className="px-2 py-1">{x.rescued} / {x.lost}</td>
                            <td className="px-2 py-1">{sh === null || !ci ? t("no disagreements", "没有分歧") : `${round(sh, 2)} [${round(ci.lo, 2)}, ${round(ci.hi, 2)}]`}</td>
                            <td className="px-2 py-1">
                              <svg width={W} height={14} viewBox={`0 0 ${W} 14`} aria-hidden="true" className="text-accent">
                                <line x1={W / 2} x2={W / 2} y1={0} y2={14} stroke="var(--muted)" strokeDasharray="2 2" strokeWidth={1} />
                                {ci && sh !== null && (
                                  <>
                                    <line x1={ci.lo * W} x2={ci.hi * W} y1={7} y2={7} stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
                                    <circle cx={sh * W} cy={7} r={4} fill={x.kind === "preregistered" ? "currentColor" : "var(--surface)"} stroke="currentColor" strokeWidth={2} />
                                  </>
                                )}
                              </svg>
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="border-t border-line text-muted" data-select-forest-pooled={`${round(pool.mean, 3)}|${round(pool.lo, 3)}|${round(pool.hi, 3)}`}>
                        <td className="px-2 py-1">{t("all three pre-registered tower tests, pooled (a description, not a test)", "三次预注册积木塔检验合并（描述，不是检验）")}</td>
                        <td className="px-2 py-1">{pool.rescued} / {pool.lost}</td>
                        <td className="px-2 py-1">{`${round(pool.mean, 2)} [${round(pool.lo, 2)}, ${round(pool.hi, 2)}]`}</td>
                        <td className="px-2 py-1">
                          <svg width={W} height={14} viewBox={`0 0 ${W} 14`} aria-hidden="true" className="text-accent-2">
                            <line x1={W / 2} x2={W / 2} y1={0} y2={14} stroke="var(--muted)" strokeDasharray="2 2" strokeWidth={1} />
                            <line x1={pool.lo * W} x2={pool.hi * W} y1={7} y2={7} stroke="currentColor" strokeWidth={2} strokeDasharray="4 2" />
                            <path d={`M${pool.mean * W - 6},7 L${pool.mean * W},1 L${pool.mean * W + 6},7 L${pool.mean * W},13 Z`} fill="currentColor" stroke="var(--surface)" strokeWidth={1} />
                          </svg>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p className={outcome === forestShown ? "text-solution" : "text-warn"} data-select-forest-verdict={outcome}>
                  {t(
                    `On the towers the share falls from ${round(tuned, 2)} on the tuned seeds to ${round(powered, 2)} in the powered test.${outcome === forestShown ? " — as you predicted." : " — not what you predicted."} The first estimate was inflated by tuning on the same seeds (a winner's curse); the pre-registered tests point to a smaller effect. On the towers the powered test's interval stays clear of 0.5 and the replication's only just (these intervals are approximate: its exact sign test gives p ≈ 0.052, short of the 0.05 its plan required). At larger budgets every interval covers 0.5, and the road row, though far from 0.5, measures a constant rule rather than selection. The last row pools the three pre-registered tower tests as a description: a uniform Beta(1, 1) prior updated with ${pool.rescued} rescues and ${pool.lost} losses gives a share of ${round(pool.mean, 2)} (95% credible interval ${round(pool.lo, 2)} to ${round(pool.hi, 2)}). It summarises; it is not a test anyone registered, and it cannot overturn the replication's verdict. The sequential replication is listed but left out of the pool: a share read at an early stop is biased upward.`,
                    `在积木塔上，比例从调过的种子上的 ${round(tuned, 2)} 降到足够功效检验中的 ${round(powered, 2)}。${outcome === forestShown ? "——与你的预测一致。" : "——与你的预测不同。"}第一个估计因在同一批种子上调参而被夸大（赢家诅咒, winner's curse）；预注册的检验指向一个更小的效应。在积木塔上，足够功效检验的区间完全高于 0.5，复现的区间也只是勉强高于（这些区间是近似的：它的精确符号检验给出 p ≈ 0.052，没有达到计划要求的 0.05）。在更大预算下每个区间都覆盖 0.5；道路那一行虽然离 0.5 很远，测的却是常数规则，而不是选择。最后一行把三次预注册的积木塔检验合并作为描述：均匀 Beta(1, 1) 先验加上 ${pool.rescued} 次挽救和 ${pool.lost} 次损失，得到比例 ${round(pool.mean, 2)}（95% 可信区间 ${round(pool.lo, 2)} 到 ${round(pool.hi, 2)}）。它是总结，不是任何人注册过的检验，不能推翻复现的结论。序贯复现列在表中但不计入合并：在提前停止时读出的比例偏高。`,
                  )}
                </p>
              </div>
            );
          })()}
        </div>
        <div className="space-y-2 border-t border-line pt-2" data-select-road>
          <p className="text-xs text-muted">
            {t(
              "Two follow-ups on road delivery at budget 250, both fixed on seeds 1–180 and tested once on 361–780. First, a prior that prices failures: a failed search's cost per unit of h counts k budgets (k = 1, 2, 5, 10) instead of one. Second, the best rule that really splits on a starting feature, constants not allowed.",
              "道路配送在预算 250 下的两个后续实验，都在种子 1–180 上固定、在 361–780 上只测试一次。第一，给失败定价的先验：失败搜索每单位 h 的代价算作 k 个预算（k = 1、2、5、10），而不是一个。第二，在起始特征上真正做切分的最佳规则，不允许常数规则。",
            )}
          </p>
          <div className="flex flex-wrap gap-3">
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("Pricing failures will…", "给失败定价会……")}</span>
              <select className={`${selectClass} max-w-full`} value={roadPricePrediction} onChange={(e) => setRoadPricePrediction(e.target.value as RoadPriceOutcome | "")} aria-label={t("Road price prediction", "道路定价预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="match">{t("make the prior as good as always goal count", "让先验和总是 goal count 一样好")}</option>
                <option value="part">{t("close part of the gap", "缩小部分差距")}</option>
                <option value="nothing">{t("change nothing", "什么也不改变")}</option>
              </select>
            </label>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span>{t("A rule that splits will…", "真正切分的规则会……")}</span>
              <select className={`${selectClass} max-w-full`} value={roadSplitPrediction} onChange={(e) => setRoadSplitPrediction(e.target.value as RoadSplitOutcome | "")} aria-label={t("Road split prediction", "道路切分预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="beats">{t("solve more than always goal count", "比总是 goal count 解出更多")}</option>
                <option value="ties">{t("solve the same", "解出同样多")}</option>
                <option value="loses">{t("solve fewer", "解出更少")}</option>
              </select>
            </label>
          </div>
          <button className={buttonClass} onClick={runRoad} disabled={running || roadPricePrediction === "" || roadSplitPrediction === ""}>
            {jobs.running === "selectroad" ? t("Running…", "运行中…") : t("▶ Price the road prior and look for a split", "▶ 为道路先验定价并寻找切分")}
          </button>
          {roadShown && (() => {
            const r = roadShown.report;
            const base = r.priced.find((x) => x.k === 1) ?? r.priced[0];
            const best = r.priced.reduce((b, x) => (x.gcOnly - x.priorOnly < b.gcOnly - b.priorOnly ? x : b), r.priced[0]);
            const po: RoadPriceOutcome = best.gcOnly - best.priorOnly <= 0 ? "match" : best.gcOnly - best.priorOnly < base.gcOnly - base.priorOnly ? "part" : "nothing";
            const net = r.split.splitOnly - r.split.gcOnly;
            const so: RoadSplitOutcome = net > 0 ? "beats" : net < 0 ? "loses" : "ties";
            const ok = po === roadShown.prediction[0] && so === roadShown.prediction[1];
            return (
              <div className="space-y-1" data-select-road-result>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse font-mono text-[11px]" aria-label={t("Road prior with failures priced", "失败定价的道路先验")}>
                    <thead>
                      <tr className="border-b border-line text-left text-muted">
                        <th className="px-2 py-1 font-normal">{t("failure price k", "失败价格 k")}</th>
                        <th className="px-2 py-1 font-normal">{t("first choice: gc / ff / lmcut", "第一选择：gc / ff / lmcut")}</th>
                        <th className="px-2 py-1 font-normal">{t("only goal count solves / only the prior's choice", "只有 goal count 解出 / 只有先验选择解出")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.priced.map((x) => (
                        <tr key={x.k} className="border-b border-line/40" data-select-road-row={x.k} data-only={`${x.gcOnly}/${x.priorOnly}`}>
                          <td className="px-2 py-1">{x.k}</td>
                          <td className="px-2 py-1">{x.picks.gc} / {x.picks.ff} / {x.picks.lmcut}</td>
                          <td className="px-2 py-1">{x.gcOnly} / {x.priorOnly}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="font-mono text-[11px] text-muted" data-select-road-split={`${r.split.splitOnly}/${r.split.gcOnly}`} data-headroom={r.headroom}>
                  {t(
                    `best splitting rule: ${r.split.rule.feature} ≤ ${round(r.split.rule.threshold, 2)} → ${r.split.rule.below}, else ${r.split.rule.above} (training spend ${round(r.split.trainTotal, 0)} against ${round(r.split.constTotal, 0)} for always goal count); on 361–780 it solves ${r.split.splitOnly} that goal count misses and misses ${r.split.gcOnly} it solves`,
                    `最佳切分规则：${r.split.rule.feature} ≤ ${round(r.split.rule.threshold, 2)} → ${r.split.rule.below}，否则 ${r.split.rule.above}（训练花费 ${round(r.split.trainTotal, 0)}，总是 goal count 为 ${round(r.split.constTotal, 0)}）；在 361–780 上它解出 ${r.split.splitOnly} 个 goal count 解不出的，丢掉 ${r.split.gcOnly} 个它能解出的`,
                  )}
                </p>
                <p className={ok ? "text-solution" : "text-warn"} data-select-road-verdict={`${po}|${so}`}>
                  {t(
                    `Pricing failures moves the prior's first choice towards goal count (${base.picks.gc} → ${best.picks.gc} of ${r.instances}) but it still loses ${best.gcOnly} instances to always goal count; the best splitting rule ${so === "beats" ? "solves more" : so === "ties" ? "solves the same" : "solves fewer"}.${ok ? " — as you predicted." : " — not what you predicted."} The reason is in the headroom: of the instances goal count fails on seeds 361–780, ${r.headroom === 0 ? "none" : r.headroom} ${r.headroom === 1 ? "is" : "are"} solved by another member, so at this budget always goal count is already the best any choice can do. The prior ranks searches by h times a rate per unit of h, and a search with a small h still ranks first even when it nearly always fails, which pricing cannot fully undo.`,
                    `给失败定价使先验的第一选择偏向 goal count（${r.instances} 个中 ${base.picks.gc} → ${best.picks.gc}），但它仍比总是 goal count 丢 ${best.gcOnly} 个；最佳切分规则${so === "beats" ? "解出更多" : so === "ties" ? "解出同样多" : "解出更少"}。${ok ? "——与你的预测一致。" : "——与你的预测不同。"}原因在可挽救空间：在种子 361–780 上 goal count 失败的实例中，${r.headroom === 0 ? "没有一个" : `有 ${r.headroom} 个`}被其他成员解出，所以在这个预算下总是 goal count 已经是任何选择能做到的最好。先验按 h 乘以每单位 h 的比率给搜索排序，一个 h 很小的搜索即使几乎总是失败也仍排第一，定价无法完全纠正这一点。`,
                  )}
                </p>
              </div>
            );
          })()}
        </div>
        <div className="space-y-2 border border-line bg-surface/70 p-3 text-[13px]" data-select-summary>
          <div className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("What we learned about selection", "关于选择我们学到了什么")}</div>
          <p className="text-xs text-muted">{t("Observations on this lab's generated instances, in the order the tests were run; each links to the block that reruns it.", "本实验室生成实例上的观察，按检验运行的顺序排列；每条都链接到可重新运行它的区块。")}</p>
          <ol className="list-decimal space-y-1 pl-5 text-xs">
            {[
              { b: "data-select", en: "Tuned on seeds 1–90, a one-split rule on h_FF looked perfect on larger towers at budget 250: 10 rescued, none lost.", zh: "在种子 1–90 上调参后，基于 h_FF 的单切分规则在预算 250 的较大积木塔上看起来完美：挽救 10 个，一个不丢。" },
              { b: "data-select-rep", en: "Fresh seeds cut it to 4 against 2, and a pre-registered test on 180 seeds was inconclusive (6 against 1, p = 0.125).", zh: "新种子把它削减到 4 对 2，180 个种子上的预注册检验没有结论（6 对 1，p = 0.125）。" },
              { b: "data-select-powered", en: "A power analysis showed that test was too small; on the 420 seeds it asked for the rule won 14 against 3 (p ≈ 0.013).", zh: "功效分析显示那次检验太小；在它要求的 420 个种子上，规则以 14 对 3 获胜（p ≈ 0.013）。" },
              { b: "data-select-boundary", en: "The effect exists only at the tightest budget: by 375 it is 7 against 4, and at 1,000 it is 3 against 3.", zh: "效应只存在于最紧的预算：到 375 时是 7 对 4，到 1,000 时是 3 对 3。" },
              { b: "data-select-reconsider", en: "Reconsidering during search on top of selection loses at 250 (3 against 50) and only trades spend for rescues at 1,000.", zh: "在选择之上于搜索中重新考虑，在 250 下输（3 对 50），在 1,000 下只是用花费换挽救。" },
              { b: "data-select-domains", en: "Elsewhere: the robot has nothing to rescue, and on road always goal count is already the best any choice can do.", zh: "其他领域：机器人没有可挽救的，道路上总是 goal count 已经是任何选择能做到的最好。" },
            ].map((x) => (
              <li key={x.b}>
                {t(x.en, x.zh)}{" "}
                <button className="font-mono text-[11px] text-accent underline-offset-2 hover:underline" onClick={() => goBlock(x.b)}>
                  {t("go to block", "前往区块")}
                </button>
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted">
            {t(
              "Taken together: a small, narrow and probably real effect of choosing once at the start, found only after replication and a properly sized test had cut the first estimate down. No result here shows a controller that reconsiders during search paying for itself.",
              "综合来看：在起点选择一次带来一个小而窄、大概真实的效应，而且只是在重复和规模合适的检验把最初的估计削减之后才找到的。这里没有任何结果显示在搜索中重新考虑的控制器能收回自己的成本。",
            )}
          </p>
        </div>
        <div className="space-y-2 border-t border-line pt-2" data-select-fallback>
          <p className="text-xs text-muted">
            {t(
              "Selection fails more often at 1,000, where a slow but sure member would have finished. Could one fallback fix that without losing the rescues at 250? Each run starts with the member the selection rule picks and, after a fixed share of the budget (a quarter, half or three quarters), switches once to the prior's best other member. The same switch points on the prior's own ranking are the comparison. Seeds 1–180, five folds, one size up, budgets 250 and 1,000; every run is compared with the prior's first choice alone.",
              "选择在 1,000 下失败得更多，那里一个慢而稳的成员本可以完成。一次回退能否修正这一点，同时不丢掉 250 下的挽救？每次运行从选择规则选出的成员开始，在花掉预算的固定比例（四分之一、一半或四分之三）后，切换一次到先验认为最好的另一个成员。以同样的切换点作用在先验自己的排名上作为对照。种子 1–180，五折，大一级，预算 250 和 1,000；每次运行都与只用先验第一选择比较。",
            )}
          </p>
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
            <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
            <span>{t("Some switch point will make selection with a fallback…", "某个切换点会让带回退的选择……")}</span>
            <select className={`${selectClass} max-w-full`} value={fbPrediction} onChange={(e) => setFbPrediction(e.target.value as FallbackOutcome | "")} aria-label={t("Fallback prediction", "回退预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="helps">{t("lose fewer instances than selection alone at both budgets", "在两个预算下都比单纯选择丢得少")}</option>
              <option value="never">{t("never beat selection alone", "从不胜过单纯选择")}</option>
            </select>
          </label>
          <button className={buttonClass} onClick={runFb} disabled={running || fbPrediction === ""}>
            {jobs.running === "selectfallback" ? t("Running…", "运行中…") : t("▶ Selection with one fallback, 180 seeds, 2 budgets", "▶ 带一次回退的选择，180 个种子，2 个预算")}
          </button>
          {fbShown && (() => {
            const net = (x: { selOnly: number; priorOnly: number }) => x.selOnly - x.priorOnly;
            const alone = (c: FallbackCell) => c.points.find((pt) => !Number.isFinite(pt.share))!;
            // helps: some finite switch point nets more than selection alone at every budget
            const helps = [0.25, 0.5, 0.75].some((sh) => fbShown.cells.every((c) => { const pt = c.points.find((x) => x.share === sh); return !!pt && net(pt.selected) > net(alone(c).selected); }));
            const outcome: FallbackOutcome = helps ? "helps" : "never";
            const shareName = (sh: number) => (Number.isFinite(sh) ? `${Math.round(100 * sh)}%` : t("never", "从不"));
            return (
              <div className="space-y-2" data-select-fallback-result>
                <p className={outcome === fbShown.prediction ? "text-solution" : "text-warn"} data-select-fallback-verdict={outcome} data-alone={fbShown.cells.map((c) => `${c.budget}:${alone(c).selected.selOnly}/${alone(c).selected.priorOnly}`).join(",")}>
                  {t(
                    `${outcome === "helps" ? "Some switch point beats selection alone at both budgets." : "No switch point beats selection alone at both budgets."}${outcome === fbShown.prediction ? " — as you predicted." : " — not what you predicted."} On the instances we tried every fallback lost more than it saved at 250 (switching after a quarter of the budget lost 50 instances the prior's first choice solves, against 6 saved), because the member switched to restarts from nothing and cannot finish in what is left; and at 1,000 no switch point removed selection's extra failures (still about 3 saved against 8 to 10 lost). Switching once on a timer has the same flaw as the meta controller: the budget spent before the switch is thrown away. The only choice that helped was the one made before any budget was spent.`,
                    `${outcome === "helps" ? "某个切换点在两个预算下都胜过单纯选择。" : "没有任何切换点在两个预算下都胜过单纯选择。"}${outcome === fbShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}在我们试过的实例上，在 250 下每种回退丢的都比救的多（在四分之一预算后切换，丢了先验第一选择能解出的 50 个实例，只救回 6 个），因为切换到的成员从零开始，剩下的预算不够它完成；在 1,000 下，没有切换点消除选择多出的失败（仍然约救 3 个、丢 8 到 10 个）。按时间切换一次和元控制器有同样的缺陷：切换前花掉的预算被扔掉了。唯一有帮助的选择，是在花掉任何预算之前做出的那个。`,
                  )}
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Selection with one fallback", "带一次回退的选择")}>
                    <thead>
                      <tr className="border-b border-line text-left text-muted">
                        <th className="px-2 py-1 font-normal">{t("budget", "预算")}</th>
                        <th className="px-2 py-1 font-normal">{t("switch after", "切换于")}</th>
                        <th className="px-2 py-1 font-normal">{t("selected start: only it / only prior · fails", "选择起点：仅它 / 仅先验 · 失败")}</th>
                        <th className="px-2 py-1 font-normal">{t("prior's start: only it / only prior · fails", "先验起点：仅它 / 仅先验 · 失败")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fbShown.cells.flatMap((c) =>
                        c.points.map((pt) => (
                          <tr key={`${c.budget}-${pt.share}`} className="border-b border-line/40" data-select-fallback-row={`${c.budget}-${Number.isFinite(pt.share) ? pt.share : "never"}`} data-selected={`${pt.selected.selOnly}/${pt.selected.priorOnly}`}>
                            <td className="px-2 py-0.5">{c.budget.toLocaleString()}</td>
                            <td className="px-2 py-0.5">{shareName(pt.share)}</td>
                            <td className="px-2 py-0.5">
                              {pt.selected.selOnly}/{pt.selected.priorOnly} · {pt.selected.failed}
                            </td>
                            <td className="px-2 py-0.5">
                              {pt.prior.selOnly}/{pt.prior.priorOnly} · {pt.prior.failed}
                            </td>
                          </tr>
                        )),
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
        <div className="space-y-2 border-t border-line pt-2" data-select-split>
          <p className="text-xs text-muted">
            {t(
              "A fallback throws away the budget spent before it. Splitting from the start does not: the selected member leads, and the prior's best other member gets a fixed share of the effort (10%, 25% or 50%) from the first expansion, alternating for free after one switch cost. A share of 0 is selection alone; the last row picks the share with the least training spend on each fold. Seeds 1–180, five folds, one size up, budgets 250 and 1,000; every run is compared with the prior's first choice alone.",
              "回退会扔掉它之前花掉的预算。从起点就分配则不会：选出的成员领头，先验认为最好的另一个成员从第一次扩展起就分到固定比例的努力（10%、25% 或 50%），付一次切换代价后免费交替。比例为 0 就是单纯选择；最后一行在每一折上选训练花费最少的比例。种子 1–180，五折，大一级，预算 250 和 1,000；每次运行都与只用先验第一选择比较。",
            )}
          </p>
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
            <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
            <span>{t("At the larger budget, a small split from the start will…", "在较大的预算下，从起点的小比例分配会……")}</span>
            <select className={`${selectClass} max-w-full`} value={ssPrediction} onChange={(e) => setSsPrediction(e.target.value as SplitStartOutcome | "")} aria-label={t("Split-start prediction", "起点分配预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="safer">{t("fail on fewer instances than the prior's first choice", "比先验第一选择失败得更少")}</option>
              <option value="worse">{t("fail on as many or more", "失败得一样多或更多")}</option>
            </select>
          </label>
          <button className={buttonClass} onClick={runSs} disabled={running || ssPrediction === ""}>
            {jobs.running === "selectsplit" ? t("Running…", "运行中…") : t("▶ Split from the start, 180 seeds, 2 budgets", "▶ 从起点分配，180 个种子，2 个预算")}
          </button>
          {ssShown && (() => {
            const big = ssShown.cells.find((c) => c.budget === Math.max(...ssShown.cells.map((x) => x.budget)))!;
            const small = big.points.find((x) => x.share === 0.1);
            const outcome: SplitStartOutcome = small && small.failed < big.priorFailed ? "safer" : "worse";
            const chosen = (c: SplitStartCell) => c.points.find((x) => x.share === "chosen")!;
            const shareName = (sh: number | "chosen" | "prior") => (sh === "prior" ? t("prior's first choice alone", "仅先验第一选择") : sh === "chosen" ? t("chosen on training folds", "在训练折上选") : sh === 0 ? t("0 (selection alone)", "0（单纯选择）") : `${Math.round(100 * sh)}%`);
            const priceShown = priced && priced.key === msKey ? priced : null;
            const prices = [1, 2, 5, 10];
            const n = 180;
            const priorPt = big.points.find((x) => x.share === "prior");
            const be = small && priorPt ? breakEvenPrice(small, priorPt, n, big.budget) : null;
            const priceOutcome: PriceOutcome = be === null ? "never" : be <= 5 ? "low" : "high";
            return (
              <div className="space-y-2" data-select-split-result>
                <p className={outcome === ssShown.prediction ? "text-solution" : "text-warn"} data-select-split-verdict={outcome} data-big={`${big.priorFailed}|${small ? small.failed : ""}`} data-chosen={ssShown.cells.map((c) => `${c.budget}:${(chosen(c).shares ?? []).join("|")}`).join(",")}>
                  {t(
                    `At ${big.budget.toLocaleString()} the prior's first choice fails on ${big.priorFailed} instances and a 10% split from the start on ${small ? small.failed : "—"}.${outcome === ssShown.prediction ? " — as you predicted." : " — not what you predicted."} On the instances we tried, at 1,000 a 10% split never failed (0 of 180, against 4 for the prior's choice and 9 for selection alone) but spent more on average (328 against 294 per instance), because every instance pays for the runner-up's share whether it was needed or not. At 250 every split lost far more instances than it saved (about 12–21 against 56–58), since neither member then gets enough budget to finish. Chosen by training spend, every fold picked a share of 0 at both budgets: the split buys insurance, and spend is the wrong measure to buy insurance by. Whether it pays depends on what a failure costs you, which these experiments do not know.`,
                    `在 ${big.budget.toLocaleString()} 下，先验第一选择在 ${big.priorFailed} 个实例上失败，从起点分 10% 时失败 ${small ? small.failed : "—"} 个。${outcome === ssShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}在我们试过的实例上，1,000 下分 10% 从未失败（180 个中 0 个，先验选择 4 个，单纯选择 9 个），但平均花得更多（每实例 328 对 294），因为每个实例都要为第二名的份额付费，不管是否需要。在 250 下，每种分配丢的实例都远多于救回的（约救 12–21 个，丢 56–58 个），因为那时两个成员都得不到足够的预算来完成。按训练花费选择时，每一折在两个预算下都选了 0：分配买的是保险，而花费是衡量保险的错误尺度。它是否划算取决于一次失败对你的代价，这些实验并不知道。`,
                  )}
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Splitting effort from the start", "从起点分配努力")}>
                    <thead>
                      <tr className="border-b border-line text-left text-muted">
                        <th className="px-2 py-1 font-normal">{t("budget", "预算")}</th>
                        <th className="px-2 py-1 font-normal">{t("runner-up's share", "第二名的份额")}</th>
                        <th className="px-2 py-1 font-normal">{t("mean spend", "平均花费")}</th>
                        <th className="px-2 py-1 font-normal">{t("fails", "失败")}</th>
                        <th className="px-2 py-1 font-normal">{t("only it / only prior", "仅它 / 仅先验")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ssShown.cells.flatMap((c) =>
                        c.points.map((pt) => (
                          <tr key={`${c.budget}-${pt.share}`} className="border-b border-line/40" data-select-split-row={`${c.budget}-${pt.share}`} data-failed={pt.failed} data-only={`${pt.selOnly}/${pt.priorOnly}`}>
                            <td className="px-2 py-0.5">{c.budget.toLocaleString()}</td>
                            <td className="px-2 py-0.5">{shareName(pt.share)}</td>
                            <td className="px-2 py-0.5">{round(pt.mean, 1)}</td>
                            <td className="px-2 py-0.5">{pt.failed}</td>
                            <td className="px-2 py-0.5">
                              {pt.selOnly}/{pt.priorOnly}
                            </td>
                          </tr>
                        )),
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="space-y-1 border-t border-line/60 pt-2" data-price>
                  <p className="text-xs text-muted">
                    {t(
                      "Spend counts a failure as one budget. If a failure costs more (a missed deadline, a person waiting), count it as k budgets. At what price does the 10% split at the larger budget become cheaper than the prior's first choice alone?",
                      "花费把一次失败算作一个预算。如果失败的代价更高（错过期限、有人在等），就把它算作 k 个预算。在多高的代价下，较大预算下的 10% 分配会比只用先验第一选择更便宜？",
                    )}
                  </p>
                  <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
                    <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
                    <span>{t("The split pays once a failure costs…", "当一次失败的代价达到……时分配就划算")}</span>
                    <select className={`${selectClass} max-w-full`} value={pricePrediction} onChange={(e) => setPricePrediction(e.target.value as PriceOutcome | "")} aria-label={t("Failure price prediction", "失败代价预测")}>
                      <option value="">{t("— choose before revealing —", "— 揭示前先选择 —")}</option>
                      <option value="low">{t("at most 5 budgets", "至多 5 个预算")}</option>
                      <option value="high">{t("more than 5 budgets", "超过 5 个预算")}</option>
                      <option value="never">{t("no price makes it pay", "任何代价都不划算")}</option>
                    </select>
                  </label>
                  <button className={buttonClass} onClick={() => pricePrediction && setPriced({ key: msKey, prediction: pricePrediction })} disabled={pricePrediction === ""}>
                    {t("▶ Price failures at 1, 2, 5 and 10 budgets", "▶ 按 1、2、5、10 个预算为失败定价")}
                  </button>
                  {priceShown && (
                    <div className="space-y-1" data-price-result>
                      <p className={priceOutcome === priceShown.prediction ? "text-solution text-xs" : "text-warn text-xs"} data-price-verdict={priceOutcome} data-break-even={be === null ? "" : round(be, 2)}>
                        {t(
                          `${be === null ? "No price makes the 10% split pay: it fails no less often than the prior's choice." : `The 10% split breaks even with the prior's first choice when a failure costs ${round(be, 2)} budgets, and is cheaper above that.`}${priceOutcome === priceShown.prediction ? " — as you predicted." : " — not what you predicted."} On the instances we tried it broke even at about 2.5 budgets at 1,000: a modest price for never failing. At 250 no split pays at any price, because splitting there fails more often, not less. Whether to split is not a question the search can answer; it depends on what a failure costs the person waiting for the plan.`,
                          `${be === null ? "任何代价都不能让 10% 分配划算：它失败得并不比先验的选择少。" : `当一次失败的代价为 ${round(be, 2)} 个预算时，10% 分配与先验第一选择持平，高于此则更便宜。`}${priceOutcome === priceShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}在我们试过的实例上，在 1,000 下它约在 2.5 个预算处持平：为永不失败付出的代价不大。在 250 下任何代价都不能让分配划算，因为在那里分配失败得更多而不是更少。是否分配不是搜索能回答的问题；它取决于失败对等待计划的人有多大代价。`,
                        )}
                      </p>
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Mean spend with failures priced at k budgets", "失败按 k 个预算定价的平均花费")}>
                          <thead>
                            <tr className="border-b border-line text-left text-muted">
                              <th className="px-2 py-1 font-normal">{t("budget", "预算")}</th>
                              <th className="px-2 py-1 font-normal">{t("run", "运行")}</th>
                              {prices.map((k) => (
                                <th key={k} className="px-2 py-1 font-normal">
                                  k = {k}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {ssShown.cells.flatMap((c) => {
                              const best = prices.map((k) => Math.min(...c.points.map((pt) => pricedMean(pt, n, c.budget, k))));
                              return c.points.map((pt) => (
                                <tr key={`${c.budget}-${pt.share}`} className="border-b border-line/40" data-price-row={`${c.budget}-${pt.share}`}>
                                  <td className="px-2 py-0.5">{c.budget.toLocaleString()}</td>
                                  <td className="px-2 py-0.5">{shareName(pt.share)}</td>
                                  {prices.map((k, i) => {
                                    const v = pricedMean(pt, n, c.budget, k);
                                    return (
                                      <td key={k} className={`px-2 py-0.5 ${Math.abs(v - best[i]) < 1e-9 ? "text-solution" : ""}`}>
                                        {round(v, 1)}
                                      </td>
                                    );
                                  })}
                                </tr>
                              ));
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
