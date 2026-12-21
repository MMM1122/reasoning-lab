"use client";
import { useState } from "react";
import Link from "next/link";
import { InferiorResultText, PoweredResultText, PilotSizeView, ReestimateCurveView, ReestimateResultText, ReestimateSimText, SequentialResultText, SpreadResultView, type CurvePred, type NiPred, type PilotPred, type SpPred } from "./PlanTestResults";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { SaveToNotebook } from "@/components/learning/SaveToNotebook";
import { useLab } from "@/hooks/useLab";
import { CANCELLED, usePlanJobs } from "@/hooks/usePlanJobs";
import { PROBLEM_LABELS, PROBLEM_SOURCES } from "./problemSources";
import { CHOICE_VARIANTS, type RestartReliabilityRow, type ChoiceBatchRow, type ChoiceTotals, type ChoiceVariant } from "@/lib/algorithms/sat";
import { round, toCSV } from "@/lib/statistics/stats";
import type { DecayTotals, PlanInferiorReport, PlanReestimateReport, PlanSpreadReport, PlanPilotReport, PlanPoweredReport, PlanSequentialReport, PlanRestartRow, PlanSelectRow, RestartTotals, ScopeTotals } from "@/lib/simulation/planJobs";
import { download } from "@/lib/persistence/download";
import { pilotSizeCurves, reestimationCurve, simulateReestimation, type ReestimateCurvePoint, type ReestimateSimResult } from "@/lib/statistics/reestimateSim";
import { Panel } from "@/components/simulation/StatePanel";
import { buttonClass, selectClass } from "@/components/simulation/Controls";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";

const RANDOM = { n: 100, ratio: 4.26, seeds: Array.from({ length: 20 }, (_, i) => i + 1) };
type Outcome = "fewer" | "same" | "more";
type Result = { totals: ChoiceTotals[]; rows: ChoiceBatchRow[]; scopes?: ScopeTotals[]; decays?: DecayTotals[]; schedules?: RestartTotals[]; instance: string; restarts: boolean; prediction: Outcome; scopePrediction: "facts" | "actions" | null };

const short = (x: number) => (x >= 1e6 ? `${+(x / 1e6).toFixed(1)}M` : x >= 1e3 ? `${+(x / 1e3).toFixed(1)}k` : String(x));
/** within 2% counts as "about the same" */
export const phaseOutcome = (alwaysTrue: number, phase: number): Outcome => (phase < alwaysTrue * 0.98 ? "fewer" : phase > alwaysTrue * 1.02 ? "more" : "same");

/** CDCL's two choices about the next decision: how to find the most active variable, and which value to try first. */
export function CdclChoicePanel() {
  const { t, tb } = useT();
  const lab = useLab("planning");
  const jobs = usePlanJobs();
  const [instance, setInstance] = useState("random");
  const [restarts, setRestarts] = useState(true);
  const [prediction, setPrediction] = useState<Outcome | "">("");
  const [scopePrediction, setScopePrediction] = useState<"facts" | "actions" | "">("");
  const [res, setRes] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ciPrediction, setCiPrediction] = useState<"none" | "few" | "most" | "">("");
  const [ci, setCi] = useState<{ rows: RestartReliabilityRow[]; prediction: "none" | "few" | "most" } | null>(null);
  const [prPrediction, setPrPrediction] = useState<"all" | "some" | "none" | "">("");
  const [pr, setPr] = useState<{ rows: PlanRestartRow[]; prediction: "all" | "some" | "none" } | null>(null);
  const [psPrediction, setPsPrediction] = useState<"all" | "some" | "none" | "">("");
  const [ps, setPs] = useState<{ global: PlanSelectRow["picked"]; rows: PlanSelectRow[]; prediction: "all" | "some" | "none"; n: number } | null>(null);
  const [psN, setPsN] = useState<15 | 30>(15);
  const [ppSize, setPpSize] = useState<"few" | "mid" | "many" | "">("");
  const [ppOutcome, setPpOutcome] = useState<"holds" | "fails" | "">("");
  const [pp, setPp] = useState<{ report: PlanPoweredReport; size: "few" | "mid" | "many"; outcome: "holds" | "fails" } | null>(null);
  const [ppCell, setPpCell] = useState<"robot-4" | "robot-3">("robot-4");
  const ppBalls = ppCell === "robot-4" ? 4 : 3;
  const [sqPrediction, setSqPrediction] = useState<"effect" | "none" | "undecided" | "">("");
  const [sq, setSq] = useState<{ report: PlanSequentialReport; prediction: "effect" | "none" | "undecided" } | null>(null);
  const runSq = () => {
    if (!sqPrediction) return;
    setError(null);
    const pred = sqPrediction;
    jobs.run({ kind: "plansequential", cell: ppCell, maxN: 200 }).then(
      (r) => r.kind === "plansequential" && setSq({ report: r.report, prediction: pred }),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };
  const [pilot, setPilot] = useState<PlanPilotReport | null>(null);
  const runPilot = () => {
    setError(null);
    jobs.run({ kind: "planpilot", cell: ppCell }).then(
      (r) => r.kind === "planpilot" && setPilot(r.report),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };
  type NiCell = "robot-4" | "robot-3" | "towers-5" | "road-5";
  const [niCell, setNiCell] = useState<NiCell>("towers-5");
  const [niMargin, setNiMargin] = useState<0.1 | 0.2>(0.1);
  const [niPred, setNiPred] = useState<NiPred | "">("");
  const [ni, setNi] = useState<{ report: PlanInferiorReport; prediction: NiPred } | null>(null);
  const runNi = () => {
    if (!niPred) return;
    setError(null);
    const pred = niPred;
    jobs.run({ kind: "planinferior", cell: niCell, margin: niMargin }).then(
      (r) => r.kind === "planinferior" && setNi({ report: r.report, prediction: pred }),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };
  const [spPred, setSpPred] = useState<SpPred | "">("");
  const [sp, setSp] = useState<{ report: PlanSpreadReport; prediction: SpPred } | null>(null);
  const runSp = () => {
    if (!spPred) return;
    setError(null);
    const pred = spPred;
    jobs.run({ kind: "planspread", cell: niCell, margin: niMargin, windows: 6 }).then(
      (r) => r.kind === "planspread" && setSp({ report: r.report, prediction: pred }),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };
  const [simPred, setSimPred] = useState<"same" | "higher" | "">("");
  const [sim, setSim] = useState<{ atMargin: ReestimateSimResult; noDiff: ReestimateSimResult; prediction: "same" | "higher" } | null>(null);
  const [curvePred, setCurvePred] = useState<CurvePred | "">("");
  const [curve, setCurve] = useState<{ points: ReestimateCurvePoint[]; prediction: CurvePred } | null>(null);
  const [pilotPred, setPilotPred] = useState<PilotPred | "">("");
  const [pilotCurves, setPilotCurves] = useState<{ curves: { pilotN: number; points: ReestimateCurvePoint[] }[]; prediction: PilotPred } | null>(null);
  const [rePred, setRePred] = useState<"same" | "different" | "">("");
  const [re, setRe] = useState<{ report: PlanReestimateReport; prediction: "same" | "different" } | null>(null);
  const runRe = () => {
    if (!rePred) return;
    setError(null);
    const pred = rePred;
    jobs.run({ kind: "planreestimate", cell: niCell, margin: niMargin }).then(
      (r) => r.kind === "planreestimate" && setRe({ report: r.report, prediction: pred }),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };
  const running = jobs.busy === "planreestimate" || jobs.busy === "planspread" || jobs.busy === "planinferior" || jobs.busy === "planpilot" || jobs.busy === "cdclchoice" || jobs.busy === "restartci" || jobs.busy === "planrestart" || jobs.busy === "planselect" || jobs.busy === "planpowered" || jobs.busy === "plansequential";
  const runPp = () => {
    if (!ppSize || !ppOutcome) return;
    setError(null);
    const size = ppSize,
      outcome = ppOutcome;
    jobs.run({ kind: "planpowered", cell: ppCell }).then(
      (r) => r.kind === "planpowered" && setPp({ report: r.report, size, outcome }),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };
  const runPs = () => {
    if (!psPrediction) return;
    setError(null);
    const pred = psPrediction,
      n = psN;
    jobs.run({ kind: "planselect", train: Array.from({ length: n }, (_, i) => i + 1), test: Array.from({ length: n }, (_, i) => i + n + 1) }).then(
      (r) => r.kind === "planselect" && setPs({ global: r.global, rows: r.rows, prediction: pred, n }),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };
  const runPr = () => {
    if (!prPrediction) return;
    setError(null);
    const pred = prPrediction;
    jobs.run({ kind: "planrestart", seeds: Array.from({ length: 30 }, (_, i) => i + 1) }).then(
      (r) => r.kind === "planrestart" && setPr({ rows: r.rows, prediction: pred }),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };
  const runCi = () => {
    if (!ciPrediction) return;
    setError(null);
    const pred = ciPrediction;
    jobs.run({ kind: "restartci", n: 100, ratio: 4.26, seeds: Array.from({ length: 100 }, (_, i) => i + 1) }).then(
      (r) => r.kind === "restartci" && setCi({ rows: r.rows, prediction: pred }),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };
  const names: Record<ChoiceVariant, string> = {
    scan: t("scan, always true", "扫描，总先试真"),
    heap: t("heap, always true", "堆，总先试真"),
    "scan-phase": t("scan, phase saving", "扫描，相位保存"),
    "heap-phase": t("heap, phase saving", "堆，相位保存"),
  };
  const planning = instance !== "random";
  const ready = !!prediction && (!planning || !!scopePrediction);
  const run = () => {
    if (!ready) return;
    setError(null);
    const inst = instance,
      rs = restarts,
      pred = prediction as Outcome,
      spred = planning ? (scopePrediction as "facts" | "actions") : null;
    jobs.run({ kind: "cdclchoice", instance: inst === "random" ? { random: RANDOM } : { source: PROBLEM_SOURCES[inst], maxHorizon: 14 }, restarts: rs }).then(
      (r) => r.kind === "cdclchoice" && setRes({ totals: r.totals, rows: r.rows, scopes: r.scopes, decays: r.decays, schedules: r.schedules, instance: inst, restarts: rs, prediction: pred, scopePrediction: spred }),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };
  const shown = res && res.instance === instance && res.restarts === restarts ? res : null;
  const by = (v: ChoiceVariant) => shown!.totals.find((x) => x.variant === v)!;
  const outcome = shown ? phaseOutcome(by("heap").reads, by("heap-phase").reads) : null;
  const pct = shown ? Math.round((100 * (by("heap-phase").reads - by("heap").reads)) / by("heap").reads) : 0;
  const heapRatio = shown ? by("scan").choiceSteps / Math.max(1, by("heap").choiceSteps) : 1;
  const data = shown ? shown.totals.map((x) => ({ name: names[x.variant], reads: x.reads, choice: x.choiceSteps })) : [];
  const scopeName: Record<ScopeTotals["scope"], string> = {
    none: t("no variables (always true)", "无（总先试真）"),
    all: t("all variables", "全部变量"),
    facts: t("fact variables only", "仅事实变量"),
    actions: t("action variables only", "仅动作变量"),
    "skip-learned": t("all but the last learned clause's variables", "除最近学到子句的变量外的全部变量"),
    "rephase-true": t("all, reset to true every 4 restarts", "全部，每 4 次重启重置为真"),
    "rephase-best": t("all, reset to the best assignment every 4 restarts", "全部，每 4 次重启重置为最佳赋值"),
    "rephase-walk": t("all, reset to a WalkSAT result every 4 restarts", "全部，每 4 次重启重置为 WalkSAT 结果"),
    "reuse-none": t("none, partial restarts", "无，部分重启"),
    "reuse-all": t("all, partial restarts", "全部，部分重启"),
    "recent-8": t("variables in the last 8 conflicts", "最近 8 次冲突中的变量"),
    "recent-64": t("variables in the last 64 conflicts", "最近 64 次冲突中的变量"),
    "actions-recent-8": t("action variables in the last 8 conflicts", "最近 8 次冲突中的动作变量"),
    "actions-recent-64": t("action variables in the last 64 conflicts", "最近 64 次冲突中的动作变量"),
  };
  const recentNote = (scopes: ScopeTotals[]) => {
    const sc = Object.fromEntries(scopes.map((x) => [x.scope, x])) as Record<ScopeTotals["scope"], ScopeTotals>;
    if (!sc["recent-8"] || !sc["recent-64"]) return null;
    const r8 = sc["recent-8"].reads,
      lo = Math.min(sc.none.reads, sc.all.reads);
    const pct = (a: number) => `${a > lo ? "+" : ""}${round((100 * (a - lo)) / lo, 1)}%`;
    return (
      <p className="text-xs text-muted" data-cdclchoice-recent={pct(r8)}>
        {t(
          `Recent-only phase saving uses a variable's saved value only if it took part in one of the last 8 (or 64) conflicts; other variables try true first. Over 64 conflicts almost every decided variable qualifies, so that row matches plain phase saving (${sc["recent-64"].reads.toLocaleString()} against ${sc.all.reads.toLocaleString()}). With 8 it reads ${r8.toLocaleString()}, ${pct(r8)} against the better of phase saving on and off here. On the instances we tried, with restarts, it is the one phase rule that stays close to the better choice on both kinds of formula: it keeps phase saving's gain on the random batch and loses most of its cost on the robot encoding, where saving the action variables alone is still best.`,
          `只对最近冲突保存相位：只有当变量参与了最近 8（或 64）次冲突之一时才使用其保存的值，其他变量先试真。超过 64 次冲突时几乎每个已决策变量都满足条件，所以那一行与普通相位保存一致（${sc["recent-64"].reads.toLocaleString()} 对 ${sc.all.reads.toLocaleString()}）。取 8 时读取 ${r8.toLocaleString()}，相对这里相位保存开与关中更好的一个为 ${pct(r8)}。在我们试过的实例上（有重启时），它是唯一在两类公式上都接近更好选择的相位规则：在随机批次上保留了相位保存的收益，在机器人编码上去掉了大部分代价，而那里只为动作变量保存相位仍是最好的。`,
        )}
      </p>
    );
  };
  const actionsRecentNote = (scopes: ScopeTotals[]) => {
    const sc = Object.fromEntries(scopes.map((x) => [x.scope, x])) as Record<ScopeTotals["scope"], ScopeTotals>;
    if (!sc["actions-recent-8"] || !sc["actions-recent-64"] || !sc.actions) return null;
    const base = sc.actions.reads;
    const pct = (a: number) => `${a > base ? "+" : ""}${round((100 * (a - base)) / base, 1)}%`;
    const a8 = sc["actions-recent-8"].reads,
      a64 = sc["actions-recent-64"].reads;
    const verdict = Math.min(a8, a64) < base ? "gain" : a8 === base && a64 === base ? "inert" : "no-gain";
    return (
      <p className="text-xs text-muted" data-cdclchoice-actions-recent={`${pct(a8)}|${pct(a64)}`} data-verdict={verdict}>
        {t(
          `Both rules together: a saved value is used only for an action variable that took part in one of the last 8 (or 64) conflicts. Against saving the action variables alone (${base.toLocaleString()} literals): ${pct(a8)} with 8, ${pct(a64)} with 64. ${
            verdict === "gain"
              ? "Here the recency limit removes some damage that the action-only rule still lets through."
              : verdict === "inert"
                ? "Here the limit changes nothing: every action variable that gets decided was in a recent conflict anyway."
                : "Here the limit only takes away useful saved values: the action-only rule had already removed the harmful ones, so what remains for the recency filter to drop are the phases that were helping."
          } On the encodings we tried (robot, road, 2-ball robot, 4-block tower, delivery), the pair never beat action-only phase saving; the 64-conflict window always matched it and the 8-conflict window matched it or lost.`,
          `两条规则一起：只有当动作变量参与了最近 8（或 64）次冲突之一时才使用其保存的值。相对只为动作变量保存相位（${base.toLocaleString()} 个文字）：取 8 时 ${pct(a8)}，取 64 时 ${pct(a64)}。${
            verdict === "gain"
              ? "这里近期限制去掉了只保存动作变量时仍漏过的一些危害。"
              : verdict === "inert"
                ? "这里该限制没有改变任何东西：被决策的动作变量反正都参与过最近的冲突。"
                : "这里该限制只拿走了有用的保存值：只保存动作变量已经去掉了有害的那些，留给近期过滤去掉的只剩在帮忙的相位。"
          }在我们试过的编码上（机器人、道路、2 球机器人、4 块塔、配送），两者组合从未胜过只为动作变量保存相位；64 次冲突的窗口总与之相同，8 次冲突的窗口相同或更差。`,
        )}
      </p>
    );
  };
  const reuseNote = (scopes: ScopeTotals[]) => {
    const sc = Object.fromEntries(scopes.map((x) => [x.scope, x])) as Record<ScopeTotals["scope"], ScopeTotals>;
    if (!sc["reuse-none"] || !sc["reuse-all"]) return null;
    const pct = (a: number, b: number) => `${a > b ? "+" : ""}${round((100 * (a - b)) / b, 1)}%`;
    return (
      <p className="text-xs text-muted" data-cdclchoice-reuse={`${pct(sc["reuse-none"].reads, sc.none.reads)}|${pct(sc["reuse-all"].reads, sc.all.reads)}`}>
        {t(
          `Partial restarts keep the decision levels whose decision variable is at least as active as the variable the solver would decide next, since those levels would probably be rebuilt the same way; only the rest is undone. Literals read against full restarts: ${pct(sc["reuse-none"].reads, sc.none.reads)} without phase saving, ${pct(sc["reuse-all"].reads, sc.all.reads)} with it. Keeping levels saves their propagation, but the kept assignments also steer the next decisions somewhere else, so the search after the restart is not the one a full restart would have run. On the instances we tried the net effect is a few per cent either way, smaller than the gap between phase saving on and off.`,
          `部分重启保留那些决策变量活跃度不低于求解器下一个要决策的变量的决策层，因为这些层很可能会以同样方式重建；只撤销其余部分。与完全重启相比的读取文字数：不保存相位时 ${pct(sc["reuse-none"].reads, sc.none.reads)}，保存相位时 ${pct(sc["reuse-all"].reads, sc.all.reads)}。保留这些层省下了它们的传播，但保留的赋值也会把之后的决策引向别处，所以重启后的搜索并不是完全重启会运行的那一次。在我们试过的实例上，净效果是正负几个百分点，小于相位保存开与关之间的差距。`,
        )}
      </p>
    );
  };
  const rephaseNote = (scopes: ScopeTotals[]) => {
    const sc = Object.fromEntries(scopes.map((x) => [x.scope, x])) as Record<ScopeTotals["scope"], ScopeTotals>;
    const modes = (["rephase-true", "rephase-best", "rephase-walk"] as const).filter((m) => sc[m]);
    if (!modes.length) return null;
    const bestRephase = Math.min(...modes.map((m) => sc[m].reads));
    const walk = sc["rephase-walk"];
    const lo = Math.min(sc.none.reads, sc.all.reads),
      hi = Math.max(sc.none.reads, sc.all.reads);
    const loName = sc.none.reads <= sc.all.reads ? t("trying true every time", "每次先试真") : t("plain phase saving", "普通相位保存"),
      hiName = sc.none.reads <= sc.all.reads ? t("plain phase saving", "普通相位保存") : t("trying true every time", "每次先试真");
    const verdict = bestRephase < lo ? "beats-both" : bestRephase < hi ? "between" : "no-gain";
    return (
      <p className="text-xs text-muted" data-cdclchoice-rephase={verdict}>
        {t(
          `Rephasing replaces the saved phases every 4 restarts: by all-true, by the longest partial assignment seen at a conflict (copying it is counted as reads), or by the result of a short WalkSAT run from that assignment (one flip per variable, half of them random; every clause it touches counts as a read). Best rephasing here: ${bestRephase.toLocaleString()} literals, against ${sc.all.reads.toLocaleString()} for plain phase saving and ${sc.none.reads.toLocaleString()} for none. ${verdict === "beats-both" ? "It beats both." : verdict === "between" ? `It beats ${hiName} but not ${loName}, the better of the two here.` : "It does not help on this problem."}${walk ? ` The WalkSAT target read ${walk.reads.toLocaleString()}: a walk repairs the unsatisfied input clauses, but what CDCL needs is a phase that avoids its learned conflicts, and the walk does not see those.` : ""} On the instances we tried the effect moves around with the reset interval rather than settling, so treat any single number here as one point of a noisy curve.`,
          `重定相位每 4 次重启替换一次保存的相位：替换为全真、冲突时见过的最长部分赋值（复制计入读取），或从该赋值出发的一次短 WalkSAT 运行的结果（每个变量翻转一次，其中一半随机；它触及的每个子句计为一次读取）。这里最好的重定相位：${bestRephase.toLocaleString()} 个文字，普通相位保存为 ${sc.all.reads.toLocaleString()}，不保存为 ${sc.none.reads.toLocaleString()}。${verdict === "beats-both" ? "它胜过两者。" : verdict === "between" ? `它胜过${hiName}，但没有胜过这里两者中更好的${loName}。` : "在这个问题上没有帮助。"}${walk ? `WalkSAT 目标读取了 ${walk.reads.toLocaleString()}：游走修复的是未满足的输入子句，而 CDCL 需要的是能避开其学到冲突的相位，游走看不到那些冲突。` : ""}在我们试过的实例上，效果随重置间隔起伏而不收敛，所以这里的单个数字只是一条嘈杂曲线上的一个点。`,
        )}
      </p>
    );
  };
  const instanceLabel = (k: string) => (k === "random" ? t(`random 3-SAT, ${RANDOM.n} variables, ${Math.round(RANDOM.n * RANDOM.ratio)} clauses, ${RANDOM.seeds.length} seeds`, `随机 3-SAT，${RANDOM.n} 个变量，${Math.round(RANDOM.n * RANDOM.ratio)} 个子句，${RANDOM.seeds.length} 个种子`) : tb(PROBLEM_LABELS[k]));
  return (
    <Panel title={t("Choosing the next variable: a heap and phase saving", "选择下一个变量：堆与相位保存 (phase saving)")}>
      <div className="space-y-3 text-[13px]" data-cdclchoice>
        <p className="max-w-3xl text-xs text-muted">
          {t(
            "Each CDCL decision makes two choices. Which variable: the most active one (bumped when it appears in a learned clause). Scanning every variable finds it in n steps; a binary heap ordered by activity finds it in about log n comparisons, at the cost of keeping the heap in order when activities change. Ties go to the lower index in both, so the heap makes exactly the same decisions: conflicts and literals read are identical, only the work of choosing differs. Which value: always true first, or the value the variable had before the last backjump or restart (phase saving), which keeps a partly solved region intact after jumping back. Phase saving does change the search, so it can help or hurt. Everything here uses watched literals and counts work deterministically.",
            "每次 CDCL 决策都要做两个选择。选哪个变量：最活跃的那个（出现在学到的子句里时加分）。扫描全部变量需要 n 步；按活跃度排序的二叉堆约 log n 次比较即可找到，代价是活跃度变化时要维护堆的顺序。两者都把平局给编号小的变量，所以堆做出的决策完全相同：冲突数和读取文字数相同，只有选择的工作量不同。取什么值：总是先试真，或者取该变量在上次回跳或重启前的值（相位保存 phase saving），使回跳后部分已解的区域保持不变。相位保存确实会改变搜索，所以它可能有帮助，也可能有害。这里都使用观察文字 (watched literals)，工作量以确定性方式计数。",
          )}
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-0 max-w-full flex-col gap-1 font-mono text-[11px] text-muted">
            {t("Formulas", "公式")}
            <select className={`${selectClass} max-w-full`} value={instance} onChange={(e) => setInstance(e.target.value)} aria-label={t("Choice formulas", "选择实验公式")}>
              <option value="random">{instanceLabel("random")}</option>
              {Object.keys(PROBLEM_SOURCES).map((k) => (
                <option key={k} value={k}>
                  {t("planning: ", "规划：")}
                  {tb(PROBLEM_LABELS[k])}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1 font-mono text-[11px] text-muted">
            <input type="checkbox" checked={restarts} onChange={(e) => setRestarts(e.target.checked)} aria-label={t("Luby restarts (choice)", "Luby 重启（选择实验）")} />
            {t("Luby restarts", "Luby 重启")}
          </label>
        </div>
        <div className="border border-line bg-surface/70 p-3">
          <div className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</div>
          <label className="mt-1 flex flex-wrap items-center gap-2">
            <span>{t("Compared with always trying true first, phase saving will make CDCL read…", "与总先试真相比，相位保存会让 CDCL 读取的文字……")}</span>
            <select className={selectClass} value={prediction} onChange={(e) => setPrediction(e.target.value as Outcome)} aria-label={t("Phase saving prediction", "相位保存预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="fewer">{t("fewer literals (by more than 2%)", "更少（超过 2%）")}</option>
              <option value="same">{t("about the same (within 2%)", "差不多（2% 以内）")}</option>
              <option value="more">{t("more literals (by more than 2%)", "更多（超过 2%）")}</option>
            </select>
          </label>
        </div>
        {planning && (
          <div className="border border-line bg-surface/70 p-3">
            <label className="flex flex-wrap items-center gap-2">
              <span>{t("On a planning encoding, whose saved phases will cost more literals read: the fact variables (Fact@t) or the action variables (Action@t)?", "在规划编码上，谁的保存相位会多花读取文字：事实变量 (Fact@t) 还是动作变量 (Action@t)？")}</span>
              <select className={selectClass} value={scopePrediction} onChange={(e) => setScopePrediction(e.target.value as "facts" | "actions")} aria-label={t("Phase scope prediction", "相位范围预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="facts">{t("the fact variables", "事实变量")}</option>
                <option value="actions">{t("the action variables", "动作变量")}</option>
              </select>
            </label>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <button className={buttonClass} onClick={run} disabled={running || !ready}>
            {running ? t("Solving…", "求解中…") : t("▶ Run 4 ways of choosing", "▶ 运行 4 种选择方式")}
          </button>
          {running && (
            <button className={buttonClass} onClick={jobs.cancel}>
              {t("■ Stop", "■ 停止")}
            </button>
          )}
        </div>
        {error && <p className="text-err">{error}</p>}
        {shown && outcome && (
          <div className="space-y-2" data-cdclchoice-result>
            <p className={shown.prediction === outcome ? "text-solution" : "text-warn"} data-cdclchoice-verdict={outcome}>
              {t(
                `Phase saving read ${pct > 0 ? "+" : ""}${pct}% literals (heap, ${shown.restarts ? "with" : "without"} restarts)${shown.prediction === outcome ? " — as you predicted." : " — not what you predicted."} On these runs it helps the random formulas a little and hurts the larger planning encodings (gripper with 3 balls, key and door, road delivery). One guess: the saved phase brings back part of a plan that the learned clauses have just ruled out, so the solver walks into the same conflicts again. On a planning problem the table of variable kinds tests that guess. On the small planning problems there are too few backjumps for the saved phase to matter at all.`,
                `相位保存的读取文字数变化 ${pct > 0 ? "+" : ""}${pct}%（堆，${shown.restarts ? "有" : "无"}重启）${shown.prediction === outcome ? "——与你的预测一致。" : "——与你的预测不同。"}在这些运行中，它对随机公式略有帮助，而对较大的规划编码有害（3 个球的 gripper、钥匙与门、道路配送）。一种猜测：保存的相位带回了刚被学到子句排除的部分规划，于是求解器再次走进同样的冲突。在规划问题上，按变量种类的表格检验这个猜测。在小的规划问题上回跳太少，保存的相位根本起不了作用。`,
              )}
            </p>
            <p className="text-xs text-muted" data-cdclchoice-heap={heapRatio.toFixed(2)}>
              {heapRatio >= 1
                ? t(`The heap made the same ${by("heap").conflicts.toLocaleString()} conflicts as the scan and compared ${heapRatio.toFixed(1)}× fewer variables while choosing.`, `堆与扫描产生同样的 ${by("heap").conflicts.toLocaleString()} 次冲突，选择时比较的变量少 ${heapRatio.toFixed(1)} 倍。`)
                : t(`The heap made the same ${by("heap").conflicts.toLocaleString()} conflicts as the scan but compared ${(1 / heapRatio).toFixed(1)}× more variables: with this few decisions, building and repairing the heap costs more than scanning a short list.`, `堆与扫描产生同样的 ${by("heap").conflicts.toLocaleString()} 次冲突，但比较的变量多 ${(1 / heapRatio).toFixed(1)} 倍：决策这么少时，建堆和维护堆比扫描一张短列表更贵。`)}
            </p>
            {shown.scopes && shown.scopePrediction && (
              <div className="space-y-1" data-cdclchoice-scopes>
                {(() => {
                  const sc = Object.fromEntries(shown.scopes.map((x) => [x.scope, x])) as Record<ScopeTotals["scope"], ScopeTotals>;
                  const worse: "facts" | "actions" | "tie" = sc.facts.reads > sc.actions.reads ? "facts" : sc.actions.reads > sc.facts.reads ? "actions" : "tie";
                  return (
                    <p className={worse === shown.scopePrediction ? "text-solution" : "text-warn"} data-cdclchoice-scope-verdict={worse}>
                      {worse === "tie"
                        ? t("Saving phases for the facts alone or the actions alone reads the same here: too few backjumps for either to matter.", "这里只为事实或只为动作保存相位，读取量相同：回跳太少，两者都不起作用。")
                        : t(
                            `Saved phases of the ${worse === "facts" ? "fact" : "action"} variables cost more here${worse === shown.scopePrediction ? " — as you predicted." : " — not what you predicted."} This tests the guess above: if restoring half-built plans (action phases) were the problem, action-only phase saving would read the most. ${worse === "facts" ? "Instead the fact phases do more harm. One reading, untested: a restored fact value forces, through the frame axioms, actions that explain it." : "So the guess holds on this problem."}`,
                            `这里${worse === "facts" ? "事实" : "动作"}变量的保存相位代价更高${worse === shown.scopePrediction ? "——与你的预测一致。" : "——与你的预测不同。"}这检验了上面的猜测：如果问题出在恢复半成品规划（动作相位），只对动作保存相位应读取最多。${worse === "facts" ? "实际上事实相位危害更大。一种未经检验的解读：恢复的事实值通过框架公理迫使解释它的动作成立。" : "所以在这个问题上猜测成立。"}`,
                          )}
                    </p>
                  );
                })()}
                {(() => {
                  const sc = Object.fromEntries(shown.scopes.map((x) => [x.scope, x])) as Record<ScopeTotals["scope"], ScopeTotals>;
                  const same = sc["skip-learned"].reads === sc.all.reads;
                  return (
                    <p className="text-xs text-muted" data-cdclchoice-skip={same ? "same" : sc["skip-learned"].reads < sc.all.reads ? "fewer" : "more"}>
                      {same
                        ? t(
                            `Skipping the variables of the last learned clause changed nothing here${shown.restarts ? "" : ", and without restarts it cannot"}: right after a backjump every variable of the new clause is assigned (one is forced, the rest are false at lower levels), and they stay assigned until the next conflict, which learns a new clause. Only a restart frees them while that clause is still the latest. So phase saving never restores values the last conflict ruled out, except just after a restart.`,
                            `跳过最近学到子句的变量在这里没有任何改变${shown.restarts ? "" : "，而且没有重启时它不可能有改变"}：回跳后新子句的每个变量都已赋值（一个被强制，其余在更低层为假），并且一直保持赋值直到下一次冲突学到新子句。只有重启能在该子句仍是最新时释放它们。所以除了刚重启之后，相位保存从不恢复被最近冲突排除的值。`,
                          )
                        : t(
                            `Skipping the variables of the last learned clause read ${sc["skip-learned"].reads.toLocaleString()} literals against ${sc.all.reads.toLocaleString()} for plain phase saving. It can only matter after a restart: between conflicts, the last learned clause's variables are all assigned (one forced, the rest false at lower levels), so phase saving never sees them free. If restoring ruled-out values were the main damage, skipping them would close most of the gap to no phase saving (${sc.none.reads.toLocaleString()}).`,
                            `跳过最近学到子句的变量读取了 ${sc["skip-learned"].reads.toLocaleString()} 个文字，普通相位保存为 ${sc.all.reads.toLocaleString()}。它只在重启后才可能起作用：两次冲突之间，最近学到子句的变量都已赋值（一个被强制，其余在更低层为假），所以相位保存从不会看到它们空闲。如果恢复被排除的值是主要危害，跳过它们应能弥补与不保存相位（${sc.none.reads.toLocaleString()}）之间的大部分差距。`,
                          )}
                    </p>
                  );
                })()}
                {shown.restarts && rephaseNote(shown.scopes)}
                {shown.restarts && reuseNote(shown.scopes)}
                {shown.restarts && recentNote(shown.scopes)}
                {actionsRecentNote(shown.scopes)}
                <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Phase saving by variable kind", "按变量种类的相位保存")}>
                  <thead>
                    <tr className="border-b border-line text-left text-muted">
                      <th className="px-2 py-1 font-normal">{t("heap, phase saving on", "堆，相位保存作用于")}</th>
                      <th className="px-2 py-1 font-normal">{t("conflicts", "冲突")}</th>
                      <th className="px-2 py-1 font-normal">{t("literals read", "读取文字")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.scopes.map((x) => (
                      <tr key={x.scope} className="border-b border-line/40" data-cdclchoice-scope={x.scope} data-reads={x.reads}>
                        <td className="px-2 py-0.5">{scopeName[x.scope]}</td>
                        <td className="px-2 py-0.5">{x.conflicts.toLocaleString()}</td>
                        <td className="px-2 py-0.5">{x.reads.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {shown.instance === "random" && shown.restarts && shown.scopes && (
              <div className="space-y-1" data-cdclchoice-rephase-random>
                {rephaseNote(shown.scopes)}
                {reuseNote(shown.scopes)}
                {recentNote(shown.scopes)}
                <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Rephasing on the random batch", "随机批次上的重定相位")}>
                  <thead>
                    <tr className="border-b border-line text-left text-muted">
                      <th className="px-2 py-1 font-normal">{t("heap, with restarts", "堆，有重启")}</th>
                      <th className="px-2 py-1 font-normal">{t("conflicts", "冲突")}</th>
                      <th className="px-2 py-1 font-normal">{t("literals read", "读取文字")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.scopes.map((x) => (
                      <tr key={x.scope} className="border-b border-line/40" data-cdclchoice-scope={x.scope} data-reads={x.reads}>
                        <td className="px-2 py-0.5">{scopeName[x.scope]}</td>
                        <td className="px-2 py-0.5">{x.conflicts.toLocaleString()}</td>
                        <td className="px-2 py-0.5">{x.reads.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {shown.decays && shown.decays.length > 0 && (() => {
              const ds = shown.decays.filter((x): x is DecayTotals & { decay: number } => typeof x.decay === "number");
              const probes = shown.decays.filter((x) => x.decay === "probe");
              const races = shown.decays.filter((x) => x.decay === "race");
              const decays = [...new Set(ds.map((x) => x.decay))];
              const phases = [...new Set(ds.map((x) => x.phase))];
              const at = (d: number, ph: DecayTotals["phase"]) => ds.find((x) => x.decay === d && x.phase === ph)!.reads;
              // the phase rule that reads fewest literals at each decay (ties: the earlier rule, so none wins a tie)
              const winners = decays.map((d) => phases.reduce((w, ph) => (at(d, ph) < at(d, w) ? ph : w), phases[0]));
              const phaseName: Record<DecayTotals["phase"], string> = { none: t("off", "关"), all: t("all variables", "全部变量"), actions: t("action variables", "动作变量") };
              const flips = new Set(winners).size > 1;
              const best = ds.reduce((b, x) => (x.reads < b.reads ? x : b), ds[0]);
              const probePct = probes.map((x) => {
                const base = at(0.95, x.phase);
                return `${x.reads > base ? "+" : ""}${Math.round((100 * (x.reads - base)) / base)}%`;
              });
              const hindsight = phases.map((ph) => Math.min(...decays.map((d) => at(d, ph))));
              const racePct = races.map((x) => {
                const base = at(0.95, x.phase);
                return `${x.reads > base ? "+" : ""}${Math.round((100 * (x.reads - base)) / base)}%`;
              });
              return (
                <div className="space-y-1" data-cdclchoice-decay={winners.join("|")} data-best={`${best.decay}|${best.phase}`} data-cdclchoice-decay-probe={probePct.join("|")} data-cdclchoice-decay-race={racePct.join("|")}>
                  <p className="text-xs text-muted">
                    {t(
                      `Activity decay: after every conflict the bump grows by 1 / decay, so a variable's old conflicts count for less; 0.95 is this solver's default, 0.80 forgets fast, 0.99 remembers long. Every phase result above was measured at 0.95. Fewest literals read, by decay: ${decays.map((d, i) => `${d} → ${phaseName[winners[i]]}`).join(", ")}. ${
                        flips
                          ? "The winning phase rule changes with the decay, so the phase saving verdict on this formula is not a property of phase saving alone: it depends on how fast the activity forgets."
                          : "The same phase rule wins at every decay, so on this formula the phase verdict does not depend on the decay."
                      } The cheapest setting overall is decay ${best.decay} with phase saving ${phaseName[best.phase]} (${best.reads.toLocaleString()} literals).`,
                      `活跃度衰减：每次冲突后增量乘以 1 / 衰减，所以变量较早的冲突分量变小；0.95 是本求解器的默认值，0.80 遗忘得快，0.99 记得久。上面所有相位结果都是在 0.95 下测得的。按衰减，读取文字最少的是：${decays.map((d, i) => `${d} → ${phaseName[winners[i]]}`).join("，")}。${
                        flips ? "胜出的相位规则随衰减而变，所以这个公式上关于相位保存的结论并不只是相位保存本身的性质：它取决于活跃度遗忘得多快。" : "每个衰减下胜出的都是同一条相位规则，所以在这个公式上相位结论不依赖于衰减。"
                      }总体最便宜的设置是衰减 ${best.decay}、相位保存${phaseName[best.phase]}（${best.reads.toLocaleString()} 个文字）。`,
                    )}
                  </p>
                  {probes.length > 0 && (
                    <p className="text-xs text-muted">
                      {t(
                        `Choosing the decay per formula by a probe: run 100 conflicts at each of the four decays; if a probe finishes, keep it, otherwise start again with the decay whose probe learned the shortest clauses. Every probe's reads count. Against the fixed 0.95: ${phases.map((ph, i) => `${phaseName[ph]} ${probePct[i]}`).join(", ")}. The best decay in hindsight would save at most ${phases.map((ph, i) => `${Math.round((100 * (at(0.95, ph) - hindsight[i])) / at(0.95, ph))}%`).join(" / ")} here, and four probes cost far more than that: on the instances we tried the probe read 1.7 to 4 times as many literals as the fixed default. A cheap signal that picks the decay would have to cost much less than one full run per candidate.${races.length ? ` Racing the four decays side by side, one conflict each in turn until the first finishes, costs ${phases.map((ph, i) => `${phaseName[ph]} ${racePct[i]}`).join(", ")}: a race of k settings pays k times the fastest one, so it only wins when the default is more than k times slower than the best setting, and here the decays are within a factor of about 1.6 of each other.` : ""}`,
                        `按公式用探测选择衰减：在四个衰减上各运行 100 次冲突；如果某个探测完成就保留它，否则用探测中学到子句平均最短的衰减从头再来。每个探测的读取都计入。相对固定的 0.95：${phases.map((ph, i) => `${phaseName[ph]} ${probePct[i]}`).join("，")}。事后最好的衰减在这里最多能省 ${phases.map((ph, i) => `${Math.round((100 * (at(0.95, ph) - hindsight[i])) / at(0.95, ph))}%`).join(" / ")}，而四次探测的代价远大于此：在我们试过的实例上，探测读取的文字是固定默认值的 1.7 到 4 倍。一个能选出衰减的便宜信号，其代价必须远小于每个候选一次完整运行。${races.length ? `让四个衰减并排赛跑，轮流各走一次冲突直到第一个完成，代价为 ${phases.map((ph, i) => `${phaseName[ph]} ${racePct[i]}`).join("，")}：k 个设置的赛跑要付最快那个的 k 倍，所以只有当默认值比最好的设置慢 k 倍以上时才会赢，而这里各衰减之间相差约 1.6 倍以内。` : ""}`,
                      )}
                    </p>
                  )}
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Literals read by activity decay", "按活跃度衰减的读取文字")}>
                      <thead>
                        <tr className="border-b border-line text-left text-muted">
                          <th className="px-2 py-1 font-normal">{t("decay", "衰减")}</th>
                          {phases.map((ph) => (
                            <th key={ph} className="px-2 py-1 font-normal">
                              {t(`phase saving ${phaseName[ph]}`, `相位保存：${phaseName[ph]}`)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {decays.map((d, i) => (
                          <tr key={d} className="border-b border-line/40" data-cdclchoice-decay-row={d}>
                            <td className="px-2 py-0.5">{d}</td>
                            {phases.map((ph) => (
                              <td key={ph} className={`px-2 py-0.5 ${winners[i] === ph ? "text-solution" : ""}`} data-reads={at(d, ph)}>
                                {at(d, ph).toLocaleString()}
                              </td>
                            ))}
                          </tr>
                        ))}
                        {races.length > 0 && (
                          <tr className="border-b border-line/40" data-cdclchoice-decay-row="race">
                            <td className="px-2 py-0.5">{t("race", "赛跑")}</td>
                            {phases.map((ph) => {
                              const x = races.find((y) => y.phase === ph);
                              return (
                                <td key={ph} className="px-2 py-0.5" data-reads={x?.reads}>
                                  {x ? x.reads.toLocaleString() : "—"}
                                </td>
                              );
                            })}
                          </tr>
                        )}
                        {probes.length > 0 && (
                          <tr className="border-b border-line/40" data-cdclchoice-decay-row="probe">
                            <td className="px-2 py-0.5">{t("probe", "探测")}</td>
                            {phases.map((ph) => {
                              const x = probes.find((y) => y.phase === ph);
                              return (
                                <td key={ph} className="px-2 py-0.5" data-reads={x?.reads}>
                                  {x ? x.reads.toLocaleString() : "—"}
                                </td>
                              );
                            })}
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}
            {shown.schedules && shown.schedules.length > 0 && (() => {
              const rs = shown.schedules;
              const scheds = [...new Set(rs.map((x) => x.schedule))];
              const phases = [...new Set(rs.map((x) => x.phase))];
              const at = (sc: string, ph: RestartTotals["phase"]) => rs.find((x) => x.schedule === sc && x.phase === ph)!.reads;
              const winners = scheds.map((sc) => phases.reduce((w, ph) => (at(sc, ph) < at(sc, w) ? ph : w), phases[0]));
              const phaseName: Record<RestartTotals["phase"], string> = { none: t("off", "关"), all: t("all variables", "全部变量"), actions: t("action variables", "动作变量") };
              const schedName = (sc: string) =>
                sc.startsWith("luby-") ? t(`Luby × ${sc.slice(5)}`, `Luby × ${sc.slice(5)}`) : sc === "glucose-0.8" ? t("adaptive, LBD × 0.8, window 50", "自适应，LBD × 0.8，窗口 50") : sc === "glucose-1-w20" ? t("adaptive, LBD × 1, window 20", "自适应，LBD × 1，窗口 20") : t("geometric 32 × 1.2ᵏ", "几何 32 × 1.2ᵏ");
              const best = rs.reduce((b, x) => (x.reads < b.reads ? x : b), rs[0]);
              const flips = new Set(winners).size > 1;
              const fixed = rs.filter((x) => !x.schedule.startsWith("glucose"));
              const adaptive = rs.filter((x) => x.schedule.startsWith("glucose"));
              const bestFixed = fixed.reduce((b, x) => (x.reads < b.reads ? x : b), fixed[0]);
              const bestAdaptive = adaptive.length ? adaptive.reduce((b, x) => (x.reads < b.reads ? x : b), adaptive[0]) : null;
              const standardRestarts = adaptive.filter((x) => x.schedule === "glucose-0.8").reduce((a, x) => a + x.restarts, 0);
              const hasHeldOut = rs.every((x) => x.heldOutReads !== undefined);
              const heldOrder = hasHeldOut ? [...rs].sort((a, b) => a.heldOutReads! - b.heldOutReads!) : [];
              const batchBestRank = hasHeldOut ? heldOrder.indexOf(best) + 1 : 0;
              return (
                <div className="space-y-1" data-cdclchoice-restarts={winners.join("|")} data-best={`${best.schedule}|${best.phase}`}>
                  <p className="text-xs text-muted">
                    {t(
                      `Restart schedule, with restarts on: Luby restarts after luby(k) × unit conflicts (unit 16, 32, the default, 100 or 400), or geometric restarts after 32 × 1.2ᵏ. Fewest literals read, by schedule: ${scheds.map((sc, i) => `${schedName(sc)} → ${phaseName[winners[i]]}`).join(", ")}. ${
                        flips ? "The winning phase rule changes with the restart schedule: phase saving helps when restarts are frequent, because it is what lets the solver come back to where it was after each restart, and it can hurt when restarts are rare." : "The same phase rule wins under every schedule on this formula."
                      } Cheapest overall: ${schedName(best.schedule)} with phase saving ${phaseName[best.phase]} (${best.reads.toLocaleString()} literals). So phase saving and restarts are one design choice, not two: a verdict on either one depends on the other.`,
                      `重启计划（重启开启）：Luby 在 luby(k) × 单位 次冲突后重启（单位 16、默认 32、100 或 400），或几何重启在 32 × 1.2ᵏ 次冲突后。按计划，读取文字最少的是：${scheds.map((sc, i) => `${schedName(sc)} → ${phaseName[winners[i]]}`).join("，")}。${
                        flips ? "胜出的相位规则随重启计划而变：重启频繁时相位保存有帮助，因为正是它让求解器在每次重启后回到原来的位置；重启稀少时它可能有害。" : "在这个公式上，每个计划下胜出的都是同一条相位规则。"
                      }总体最便宜：${schedName(best.schedule)}、相位保存${phaseName[best.phase]}（${best.reads.toLocaleString()} 个文字）。所以相位保存与重启是一个设计选择而不是两个：对其中任一个的结论都取决于另一个。`,
                    )}
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Literals read by restart schedule", "按重启计划的读取文字")}>
                      <thead>
                        <tr className="border-b border-line text-left text-muted">
                          <th className="px-2 py-1 font-normal">{t("schedule", "计划")}</th>
                          {phases.map((ph) => (
                            <th key={ph} className="px-2 py-1 font-normal">
                              {t(`phase saving ${phaseName[ph]}`, `相位保存：${phaseName[ph]}`)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {scheds.map((sc, i) => (
                          <tr key={sc} className="border-b border-line/40" data-cdclchoice-restart-row={sc}>
                            <td className="px-2 py-0.5">{schedName(sc)}</td>
                            {phases.map((ph) => {
                              const row = rs.find((x) => x.schedule === sc && x.phase === ph)!;
                              return (
                                <td key={ph} className={`px-2 py-0.5 ${winners[i] === ph ? "text-solution" : ""}`} data-reads={row.reads} data-restarts={row.restarts}>
                                  {row.reads.toLocaleString()}
                                  <span className="text-muted"> · {t(`${row.restarts} restarts`, `${row.restarts} 次重启`)}</span>
                                  {row.heldOutReads !== undefined && <span className="text-muted"> · {t(`held-out ${row.heldOutReads.toLocaleString()}`, `留出 ${row.heldOutReads.toLocaleString()}`)}</span>}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {bestAdaptive && (
                    <p className="text-xs text-muted" data-cdclchoice-adaptive={bestAdaptive.reads < bestFixed.reads ? "wins" : "loses"} data-standard-restarts={standardRestarts}>
                      {t(
                        `Adaptive restarts (the rule glucose made popular): restart when the learned clauses of the last window have a higher mean LBD, the number of distinct decision levels in a clause, than the whole run so far, scaled by a factor. LBD is a guess at clause quality: a clause spanning few levels ties few decisions together and is more likely to be useful again. With the usual factor 0.8 and window 50 the rule restarted ${standardRestarts} time${standardRestarts === 1 ? "" : "s"} here in total: the formulas are solved in a few hundred conflicts each, too few for recent clauses to look 25% worse than the run's average, so it behaves like no restarts. An eager version (factor 1, window 20) restarts whenever recent clauses are worse than average; its best row, ${bestAdaptive.reads.toLocaleString()} literals, is ${bestAdaptive.reads < bestFixed.reads ? `cheaper than the best fixed schedule (${bestFixed.reads.toLocaleString()})` : `dearer than the best fixed schedule (${bestFixed.reads.toLocaleString()})`}. The eager settings were chosen after looking at these seeds, so a win here needs the held-out check before it counts.`,
                        `自适应重启（glucose 推广的规则）：当最近一个窗口内学到的子句的平均 LBD（子句中不同决策层的个数）乘以一个系数后高于整个运行到目前为止的平均值时重启。LBD 是对子句质量的猜测：跨越层数少的子句把较少的决策联系在一起，更可能再次有用。用常见的系数 0.8 和窗口 50，这条规则在这里总共重启了 ${standardRestarts} 次：这些公式每个只需几百次冲突就解出，最近的子句来不及比运行平均差 25%，所以它表现得像不重启。一个急切的版本（系数 1，窗口 20）只要最近的子句比平均差就重启；它最好的一行是 ${bestAdaptive.reads.toLocaleString()} 个文字，${bestAdaptive.reads < bestFixed.reads ? `比最好的固定计划（${bestFixed.reads.toLocaleString()}）便宜` : `比最好的固定计划（${bestFixed.reads.toLocaleString()}）贵`}。急切版本的设置是在看过这些种子之后选的，所以这里的胜出要经过留出检验才算数。`,
                      )}
                    </p>
                  )}
                  {hasHeldOut && (
                    <p className={`text-xs ${batchBestRank === 1 ? "text-solution" : "text-warn"}`} data-cdclchoice-heldout={`${heldOrder[0].schedule}|${heldOrder[0].phase}`} data-batch-best-rank={batchBestRank}>
                      {t(
                        `Held-out check: the same ${rs.length} settings on the next ${shown.rows.length} seeds. The cheapest on the batch, ${schedName(best.schedule)} with phase saving ${phaseName[best.phase]}, ranks ${batchBestRank} of ${rs.length} there; the cheapest on the held-out seeds is ${schedName(heldOrder[0].schedule)} with phase saving ${phaseName[heldOrder[0].phase]} (${heldOrder[0].heldOutReads!.toLocaleString()} literals). ${batchBestRank === 1 ? "The winner holds up." : "The winner does not hold up: a ranking picked on one batch did not carry over to the next, so differences of this size between restart settings should not be trusted without many more formulas."}`,
                        `留出检验：同样的 ${rs.length} 种设置在接下来的 ${shown.rows.length} 个种子上运行。批次上最便宜的 ${schedName(best.schedule)}、相位保存${phaseName[best.phase]}，在那里排第 ${batchBestRank}（共 ${rs.length}）；留出种子上最便宜的是 ${schedName(heldOrder[0].schedule)}、相位保存${phaseName[heldOrder[0].phase]}（${heldOrder[0].heldOutReads!.toLocaleString()} 个文字）。${batchBestRank === 1 ? "胜者站得住。" : "胜者站不住：在一个批次上选出的排名没有延续到下一个批次，所以重启设置之间这么大的差别，在没有多得多的公式之前不应相信。"}`,
                      )}
                    </p>
                  )}
                </div>
              );
            })()}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Four ways of choosing", "四种选择方式")}>
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="px-2 py-1 font-normal">{t("choosing", "选择方式")}</th>
                    <th className="px-2 py-1 font-normal">{t("solved", "求解")}</th>
                    <th className="px-2 py-1 font-normal">{t("conflicts", "冲突")}</th>
                    <th className="px-2 py-1 font-normal">{t("literals read", "读取文字")}</th>
                    <th className="px-2 py-1 font-normal">{t("variables compared while choosing", "选择时比较的变量")}</th>
                    <th className="px-2 py-1 font-normal">{t("total", "合计")}</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.totals.map((x) => (
                    <tr key={x.variant} className="border-b border-line/40" data-cdclchoice-row={x.variant} data-reads={x.reads} data-choice={x.choiceSteps} data-conflicts={x.conflicts}>
                      <td className="px-2 py-0.5">{names[x.variant]}</td>
                      <td className="px-2 py-0.5">
                        {x.solved}/{shown.instance === "random" ? RANDOM.seeds.length : 1}
                      </td>
                      <td className="px-2 py-0.5">{x.conflicts.toLocaleString()}</td>
                      <td className="px-2 py-0.5">{x.reads.toLocaleString()}</td>
                      <td className="px-2 py-0.5">{x.choiceSteps.toLocaleString()}</td>
                      <td className="px-2 py-0.5">{(x.reads + x.choiceSteps).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer>
                <BarChart data={data} layout="vertical" margin={{ top: 8, right: 16, bottom: 14, left: 8 }} barCategoryGap="30%" title={t("Work per way of choosing", "每种选择方式的工作量")} desc={t("Literals read plus variables compared while choosing, stacked, one bar per way of choosing decisions." + CHART_KEYS.en, "读取文字加选择时比较的变量，堆叠显示，每种决策选择方式一根条。" + CHART_KEYS.zh)}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" horizontal={false} />
                  <XAxis type="number" stroke="var(--muted)" fontSize={11} tickFormatter={short} label={{ value: t("work (literals read + variables compared)", "工作量（读取文字 + 比较的变量）"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
                  <YAxis type="category" dataKey="name" stroke="var(--muted)" fontSize={11} width={130} />
                  <Tooltip cursor={{ fill: "var(--border)", opacity: 0.3 }} {...tooltipStyle} formatter={(v) => (typeof v === "number" ? v.toLocaleString() : String(v))} />
                  <Legend verticalAlign="top" itemSorter={null} wrapperStyle={{ fontSize: 11, paddingBottom: 6 }} formatter={(value) => <span style={{ color: "var(--text)" }}>{value}</span>} />
                  <Bar dataKey="reads" name={t("literals read", "读取文字")} stackId="w" fill="var(--series-1)" stroke="var(--surface)" strokeWidth={2} isAnimationActive={false} />
                  <Bar dataKey="choice" name={t("variables compared while choosing", "选择时比较的变量")} stackId="w" fill="var(--series-2)" stroke="var(--surface)" strokeWidth={2} radius={[0, 4, 4, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                className={buttonClass}
                onClick={() =>
                  lab.save(
                    `Planning · CDCL choosing · ${shown.instance} · restarts ${shown.restarts ? "on" : "off"}`,
                    { experiment: "cdcl-choice", instance: shown.instance, restarts: shown.restarts },
                    shown.totals.map((x) => `${x.variant}: ${x.conflicts} conflicts, ${x.reads} literals read, ${x.choiceSteps} compared while choosing`).join("; "),
                    shown.totals.map((x) => ({ ...x })),
                  )
                }
              >
                {t("Save to notebook", "保存到笔记本")}
              </button>
              <button
                className={buttonClass}
                onClick={() =>
                  download(
                    `cdcl-choice-${shown.instance}.csv`,
                    toCSV(shown.rows.flatMap((r) => CHOICE_VARIANTS.map((v) => ({ [shown.instance === "random" ? "seed" : "horizon"]: r.id, satisfiable: r.sat, choosing: v, conflicts: r.conflicts[v], reads: r.reads[v], choiceSteps: r.choiceSteps[v] })))),
                    "text/csv",
                  )
                }
              >
                {t("Export CSV", "导出 CSV")}
              </button>
            </div>
          </div>
        )}
        <div className="space-y-2 border-t border-line pt-3" data-restartci>
          <p className="text-xs text-muted">
            {t(
              "Which restart settings really differ from the default? The schedule table above ranks settings on 20 formulas, and its winner did not survive the next 20. Here all 14 settings run on 100 random formulas (100 variables, ratio 4.26), and each is compared with the default, Luby × 32 without phase saving, formula by formula: the geometric mean of the read ratios, with a 95% bootstrap interval from resampling the formulas. A setting differs reliably only if its whole interval is on one side of 1.",
              "哪些重启设置真的与默认不同？上面的计划表在 20 个公式上给设置排名，它的胜者没有经受住接下来的 20 个。这里全部 14 种设置在 100 个随机公式上运行（100 个变量，比率 4.26），每种都逐个公式与默认设置（Luby × 32，不保存相位）比较：读取比率的几何平均，加上对公式重采样得到的 95% 自助法 (bootstrap) 区间。只有整个区间都在 1 的同一侧，一种设置才算可靠地不同。",
            )}
          </p>
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
            <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
            <span>{t("Of the 13 other settings, how many will differ reliably from the default?", "其他 13 种设置中，有几种会与默认可靠地不同？")}</span>
            <select className={`${selectClass} max-w-full`} value={ciPrediction} onChange={(e) => setCiPrediction(e.target.value as "none" | "few" | "most" | "")} aria-label={t("Restart reliability prediction", "重启可靠性预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="none">{t("none", "没有")}</option>
              <option value="few">{t("a few (1 to 4)", "少数（1 到 4 种）")}</option>
              <option value="most">{t("most (5 or more)", "多数（5 种或更多）")}</option>
            </select>
          </label>
          <button className={buttonClass} onClick={runCi} disabled={running || !ciPrediction}>
            {jobs.busy === "restartci" ? t("Running…", "运行中…") : t("▶ 14 restart settings on 100 formulas", "▶ 14 种重启设置，100 个公式")}
          </button>
          {ci && (() => {
            const differ = ci.rows.filter((r) => r.verdict === "cheaper" || r.verdict === "dearer");
            const outcome = differ.length === 0 ? "none" : differ.length <= 4 ? "few" : "most";
            const phaseName = { none: t("off", "关"), all: t("all variables", "全部变量") };
            const schedName = (sc: string) =>
              sc.startsWith("luby-") ? `Luby × ${sc.slice(5)}` : sc === "glucose-0.8" ? t("adaptive, LBD × 0.8", "自适应，LBD × 0.8") : sc === "glucose-1-w20" ? t("adaptive, LBD × 1, window 20", "自适应，LBD × 1，窗口 20") : t("geometric 32 × 1.2ᵏ", "几何 32 × 1.2ᵏ");
            const label = (r: RestartReliabilityRow) => t(`${schedName(r.schedule)}, phase saving ${phaseName[r.phase]}`, `${schedName(r.schedule)}，相位保存${phaseName[r.phase]}`);
            const cheaper = differ.filter((r) => r.verdict === "cheaper");
            const dearer = differ.filter((r) => r.verdict === "dearer");
            return (
              <div className="space-y-1" data-restartci-result>
                <p className={outcome === ci.prediction ? "text-solution text-xs" : "text-warn text-xs"} data-restartci-verdict={outcome} data-cheaper={cheaper.map((r) => `${r.schedule}|${r.phase}`).join(",")} data-dearer={dearer.map((r) => `${r.schedule}|${r.phase}`).join(",")}>
                  {t(
                    `${differ.length} of 13 settings differ reliably from the default${outcome === ci.prediction ? " — as you predicted." : " — not what you predicted."} Reliably cheaper: ${cheaper.length ? cheaper.map((r) => `${label(r)} (×${round(r.ratio, 2)}, ${round(r.lo, 2)}–${round(r.hi, 2)})`).join("; ") : "none"}. Reliably dearer: ${dearer.length ? dearer.map((r) => `${label(r)} (×${round(r.ratio, 2)})`).join("; ") : "none"}. The rest are within the noise. With 13 comparisons at 95% about one could land outside its interval by chance alone, so a single borderline setting is weak evidence; the dearer ones are the settings that hardly ever restart, which fits the batch results above. What survives is small: frequent restarts with phase saving save about a sixth of the reads, and almost nothing else can be told apart from the default on formulas of this size.`,
                    `13 种设置中有 ${differ.length} 种与默认可靠地不同${outcome === ci.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}可靠地更便宜：${cheaper.length ? cheaper.map((r) => `${label(r)}（×${round(r.ratio, 2)}，${round(r.lo, 2)}–${round(r.hi, 2)}）`).join("；") : "没有"}。可靠地更贵：${dearer.length ? dearer.map((r) => `${label(r)}（×${round(r.ratio, 2)}）`).join("；") : "没有"}。其余都在噪声之内。在 95% 下做 13 次比较，仅凭偶然就可能有大约一次落在区间之外，所以单个勉强过线的设置只是弱证据；更贵的那些是几乎从不重启的设置，这与上面的批次结果相符。经受住检验的很少：频繁重启加相位保存省下大约六分之一的读取，而在这种规模的公式上，几乎没有别的设置能与默认区分开来。`,
                  )}
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Restart settings against the default, formula by formula", "重启设置与默认逐个公式比较")}>
                    <thead>
                      <tr className="border-b border-line text-left text-muted">
                        <th className="px-2 py-1 font-normal">{t("setting", "设置")}</th>
                        <th className="px-2 py-1 font-normal">{t("literals read", "读取文字")}</th>
                        <th className="px-2 py-1 font-normal">{t("× default (geometric mean)", "× 默认（几何平均）")}</th>
                        <th className="px-2 py-1 font-normal">{t("95% interval", "95% 区间")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ci.rows.map((r) => (
                        <tr key={`${r.schedule}-${r.phase}`} className="border-b border-line/40" data-restartci-row={`${r.schedule}|${r.phase}`} data-ratio={round(r.ratio, 3)}>
                          <td className="px-2 py-0.5">{label(r)}</td>
                          <td className="px-2 py-0.5">{r.reads.toLocaleString()}</td>
                          <td className={`px-2 py-0.5 ${r.verdict === "cheaper" ? "text-solution" : r.verdict === "dearer" ? "text-warn" : ""}`}>{r.verdict === "default" ? t("default", "默认") : `×${round(r.ratio, 3)}`}</td>
                          <td className="px-2 py-0.5">{r.verdict === "default" ? "—" : `${round(r.lo, 3)}–${round(r.hi, 3)}`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
        <div className="space-y-2 border-t border-line pt-3" data-planrestart>
          <p className="text-xs text-muted">
            {t(
              "Does that result carry over to planning? Random formulas have no structure; planning formulas do. Here 30 seeded instances of each of four planning problems (the robot with 3 and with 4 balls, towers of 5 blocks, road with 5 places and 2 packages) are solved as SAT, and Luby × 16 with phase saving, phase saving alone and Luby × 16 alone are each compared with the default instance by instance, as above.",
              "这个结果能延续到规划吗？随机公式没有结构，规划公式有。这里四个规划问题（3 个球和 4 个球的机器人、5 个积木的塔、5 个地点 2 个包裹的道路）各取 30 个带种子的实例按 SAT 求解，把 Luby × 16 加相位保存、只用相位保存、只用 Luby × 16 分别与默认设置逐个实例比较，方法同上。",
            )}
          </p>
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
            <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
            <span>{t("Luby × 16 with phase saving will be reliably cheaper than the default on…", "Luby × 16 加相位保存会可靠地比默认便宜的是……")}</span>
            <select className={`${selectClass} max-w-full`} value={prPrediction} onChange={(e) => setPrPrediction(e.target.value as "all" | "some" | "none" | "")} aria-label={t("Planning restart prediction", "规划重启预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="all">{t("all four problems", "全部四个问题")}</option>
              <option value="some">{t("some of them", "其中一些")}</option>
              <option value="none">{t("none of them", "一个也没有")}</option>
            </select>
          </label>
          <button className={buttonClass} onClick={runPr} disabled={running || !prPrediction}>
            {jobs.busy === "planrestart" ? t("Running…", "运行中…") : t("▶ 3 settings on 4 planning problems × 30 instances", "▶ 3 种设置，4 个规划问题 × 30 个实例")}
          </button>
          {pr && (() => {
            const combo = pr.rows.filter((r) => r.setting === "luby-16-all");
            const cheap = combo.filter((r) => r.verdict === "cheaper");
            const dear = combo.filter((r) => r.verdict === "dearer");
            const outcome = cheap.length === combo.length ? "all" : cheap.length > 0 ? "some" : "none";
            const cellName: Record<string, string> = { "robot-3": t("robot, 3 balls", "机器人，3 个球"), "robot-4": t("robot, 4 balls", "机器人，4 个球"), "towers-5": t("towers of 5", "5 个积木的塔"), "road-5": t("road, 5 places, 2 packages", "道路，5 个地点 2 个包裹") };
            const setName: Record<PlanRestartRow["setting"], string> = { "luby-16-all": t("Luby × 16 + phase saving", "Luby × 16 + 相位保存"), "luby-32-all": t("phase saving alone", "只用相位保存"), "luby-16-none": t("Luby × 16 alone", "只用 Luby × 16") };
            const cells = [...new Set(pr.rows.map((r) => r.cell))];
            return (
              <div className="space-y-1" data-planrestart-result>
                <p className={outcome === pr.prediction ? "text-solution text-xs" : "text-warn text-xs"} data-planrestart-verdict={outcome} data-cheaper={cheap.map((r) => r.cell).join("|")} data-dearer={dear.map((r) => r.cell).join("|")}>
                  {t(
                    `Luby × 16 with phase saving is reliably cheaper on ${cheap.length ? cheap.map((r) => cellName[r.cell]).join(" and ") : "none of the problems"}${dear.length ? ` and reliably dearer on ${dear.map((r) => cellName[r.cell]).join(" and ")}` : ""}${outcome === pr.prediction ? " — as you predicted." : " — not what you predicted."} The one setting that survived 100 random formulas does not carry over as a rule: which restart and phase settings help depends on the problem's structure, and on these encodings phase saving is what helps the robot and hurts the road. A solver default is a bet on the formulas it will meet; a test on one family of formulas says little about another.`,
                    `Luby × 16 加相位保存在${cheap.length ? cheap.map((r) => cellName[r.cell]).join("和") : "任何问题上都不"}可靠地更便宜${dear.length ? `，在${dear.map((r) => cellName[r.cell]).join("和")}可靠地更贵` : ""}${outcome === pr.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}在 100 个随机公式上经受住检验的唯一设置，并不能作为规则延续下去：哪些重启和相位设置有帮助取决于问题的结构，在这些编码上，相位保存帮助了机器人，却伤害了道路。求解器的默认设置是对它将遇到的公式下的赌注；在一类公式上的检验，对另一类公式说明不了多少。`,
                  )}
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Restart settings on planning formulas against the default", "规划公式上的重启设置与默认比较")}>
                    <thead>
                      <tr className="border-b border-line text-left text-muted">
                        <th className="px-2 py-1 font-normal">{t("problem", "问题")}</th>
                        {(["luby-16-all", "luby-32-all", "luby-16-none"] as const).map((s) => (
                          <th key={s} className="px-2 py-1 font-normal">
                            {t(`${setName[s]} (× default, 95%)`, `${setName[s]}（× 默认，95%）`)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {cells.map((c) => (
                        <tr key={c} className="border-b border-line/40" data-planrestart-row={c}>
                          <td className="px-2 py-0.5">{cellName[c] ?? c}</td>
                          {pr.rows
                            .filter((r) => r.cell === c)
                            .map((r) => (
                              <td key={r.setting} className={`px-2 py-0.5 ${r.verdict === "cheaper" ? "text-solution" : r.verdict === "dearer" ? "text-warn" : ""}`} data-setting={r.setting} data-ratio={round(r.ratio, 3)}>
                                ×{round(r.ratio, 3)} ({round(r.lo, 2)}–{round(r.hi, 2)})
                              </td>
                            ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
        <div className="space-y-2 border-t border-line pt-3" data-planselect>
          <p className="text-xs text-muted">
            {t(
              "If the best setting depends on the family, choose it per family. For each planning problem, the cheapest of the four settings (the default, Luby × 16 with phase saving, phase saving alone, Luby × 16 alone) relative to the default is picked on the first 15 or 30 instances, then tested on as many new instances of the same problem, and the pick is repeated on resampled training sets to see how steady it is. For comparison, one global pick (the cheapest over all four problems' training instances) is tested on the same held-out instances.",
              "如果最佳设置取决于问题类别，那就按类别选择。对每个规划问题，在前 15 或 30 个实例上从四种设置（默认、Luby × 16 加相位保存、只用相位保存、只用 Luby × 16）中挑出相对默认最便宜的，再在同一问题同样多的新实例上测试，并在重采样的训练集上重复选择，看它有多稳定。作为对照，一个全局选择（在四个问题全部训练实例上最便宜的设置）在同样的留出实例上测试。",
            )}
          </p>
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
            <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
            <span>{t("On the held-out instances, the per-family pick will be reliably cheaper than the default on…", "在留出实例上，按类别的选择会可靠地比默认便宜的是……")}</span>
            <select className={`${selectClass} max-w-full`} value={psPrediction} onChange={(e) => setPsPrediction(e.target.value as "all" | "some" | "none" | "")} aria-label={t("Per-family choice prediction", "按类别选择预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="all">{t("all four problems", "全部四个问题")}</option>
              <option value="some">{t("some of them", "其中一些")}</option>
              <option value="none">{t("none of them", "一个也没有")}</option>
            </select>
          </label>
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
            <span>{t("Training instances per problem", "每个问题的训练实例")}</span>
            <select className={`${selectClass} max-w-full`} value={psN} onChange={(e) => setPsN(Number(e.target.value) as 15 | 30)} aria-label={t("Training instances", "训练实例数")}>
              <option value={15}>{t("15 (held out: 16–30)", "15（留出 16–30）")}</option>
              <option value={30}>{t("30 (held out: 31–60)", "30（留出 31–60）")}</option>
            </select>
          </label>
          <button className={buttonClass} onClick={runPs} disabled={running || !psPrediction}>
            {jobs.busy === "planselect" ? t("Running…", "运行中…") : t(`▶ Pick on ${psN}, test on ${psN}, per problem`, `▶ 每个问题在 ${psN} 个上选择、${psN} 个上测试`)}
          </button>
          {ps && ps.n === psN && (() => {
            const cheap = ps.rows.filter((r) => r.test.hi < 1);
            const dear = ps.rows.filter((r) => r.test.lo > 1);
            const outcome = cheap.length === ps.rows.length ? "all" : cheap.length > 0 ? "some" : "none";
            const globalCheap = ps.rows.filter((r) => r.globalTest.hi < 1);
            const cellName: Record<string, string> = { "robot-3": t("robot, 3 balls", "机器人，3 个球"), "robot-4": t("robot, 4 balls", "机器人，4 个球"), "towers-5": t("towers of 5", "5 个积木的塔"), "road-5": t("road, 5 places, 2 packages", "道路，5 个地点 2 个包裹") };
            const setName: Record<PlanSelectRow["picked"], string> = { default: t("the default", "默认"), "luby-16-all": t("Luby × 16 + phase saving", "Luby × 16 + 相位保存"), "luby-32-all": t("phase saving alone", "只用相位保存"), "luby-16-none": t("Luby × 16 alone", "只用 Luby × 16") };
            const iv = (x: { ratio: number; lo: number; hi: number }) => `×${round(x.ratio, 3)} (${round(x.lo, 2)}–${round(x.hi, 2)})`;
            return (
              <div className="space-y-1" data-planselect-result>
                <p className={outcome === ps.prediction ? "text-solution text-xs" : "text-warn text-xs"} data-planselect-verdict={outcome} data-picks={ps.rows.map((r) => r.picked).join("|")} data-cheaper={cheap.map((r) => r.cell).join("|")} data-global={ps.global} data-global-cheaper={globalCheap.length} data-n={ps.n} data-shares={ps.rows.map((r) => round(r.pickShare?.[r.picked] ?? 0, 2)).join("|")}>
                  {t(
                    `The per-family pick is reliably cheaper than the default on held-out instances of ${cheap.length ? cheap.map((r) => cellName[r.cell]).join(" and ") : "none of the problems"}${dear.length ? `, and reliably dearer on ${dear.map((r) => cellName[r.cell]).join(" and ")}` : ""}${outcome === ps.prediction ? " — as you predicted." : " — not what you predicted."} The global pick, ${setName[ps.global]}, is reliably cheaper on ${globalCheap.length} of 4. Choosing per family keeps the one solid gain and, where the training instances showed nothing (a pick of the default or a ratio near 1), costs nothing. Re-picking on 1,000 resamples of the ${ps.n} training instances gives the same setting in ${ps.rows.map((r) => `${Math.round(100 * (r.pickShare?.[r.picked] ?? 0))}%`).join(", ")} of resamples (in the order of the table). On the instances we tried, with 15 training instances only the robot with 3 balls had a steady pick (86%); with 30, both robot families were reliably cheaper (×0.921 and ×0.909) with steadier picks (63% and 77%), while the towers and road stayed coin flips (about 50%) between settings that hardly differ, so any pick there is harmless; and the one global pick became reliably dearer on road (×1.19). More data spreads a real gain to the next family that has it; it cannot make a choice where there is none. Tuning a solver per family is worth something only when the family has a large, consistent difference, as phase saving has on the robot.`,
                    `按类别的选择在${cheap.length ? cheap.map((r) => cellName[r.cell]).join("和") : "任何问题上都不"}的留出实例上可靠地比默认便宜${dear.length ? `，在${dear.map((r) => cellName[r.cell]).join("和")}可靠地更贵` : ""}${outcome === ps.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}全局选择（${setName[ps.global]}）在 4 个问题中的 ${globalCheap.length} 个上可靠地更便宜。按类别选择保住了那个扎实的收益，在训练实例看不出差别的地方（选了默认或比率接近 1）也不付出代价。在 ${ps.n} 个训练实例的 1,000 次重采样上重新选择，选出同一设置的比例依次为 ${ps.rows.map((r) => `${Math.round(100 * (r.pickShare?.[r.picked] ?? 0))}%`).join("、")}（按表中顺序）。在我们试过的实例上，用 15 个训练实例时只有 3 个球的机器人选择稳定（86%）；用 30 个时，两类机器人都可靠地更便宜（×0.921 和 ×0.909），选择也更稳定（63% 和 77%），而积木塔和道路仍是在几乎没有差别的设置之间掷硬币（约 50%），所以那里选什么都无害；唯一的全局选择则在道路上变得可靠地更贵（×1.19）。更多数据会把真实的收益扩展到下一个也有这种收益的类别；在没有可选的地方，它造不出选择。只有当一个类别有大而一致的差别时（像机器人上的相位保存那样），按类别调整求解器才值得。`,
                  )}
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Per-family choice of CDCL settings", "按类别选择 CDCL 设置")}>
                    <thead>
                      <tr className="border-b border-line text-left text-muted">
                        <th className="px-2 py-1 font-normal">{t("problem", "问题")}</th>
                        <th className="px-2 py-1 font-normal">{t(`picked on 1–${ps.n}`, `在 1–${ps.n} 上选出`)}</th>
                        <th className="px-2 py-1 font-normal">{t("same pick in resamples", "重采样中同一选择")}</th>
                        <th className="px-2 py-1 font-normal">{t("training × default", "训练 × 默认")}</th>
                        <th className="px-2 py-1 font-normal">{t(`held-out ${ps.n + 1}–${2 * ps.n}, per-family pick`, `留出 ${ps.n + 1}–${2 * ps.n}，按类别选择`)}</th>
                        <th className="px-2 py-1 font-normal">{t("held-out, global pick", "留出，全局选择")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ps.rows.map((r) => (
                        <tr key={r.cell} className="border-b border-line/40" data-planselect-row={r.cell} data-test={round(r.test.ratio, 3)}>
                          <td className="px-2 py-0.5">{cellName[r.cell] ?? r.cell}</td>
                          <td className="px-2 py-0.5">{setName[r.picked]}</td>
                          <td className="px-2 py-0.5" data-share={round(r.pickShare?.[r.picked] ?? 0, 2)}>{Math.round(100 * (r.pickShare?.[r.picked] ?? 0))}%</td>
                          <td className="px-2 py-0.5">×{round(r.trainRatio, 3)}</td>
                          <td className={`px-2 py-0.5 ${r.test.hi < 1 ? "text-solution" : r.test.lo > 1 ? "text-warn" : ""}`}>{iv(r.test)}</td>
                          <td className={`px-2 py-0.5 ${r.globalTest.hi < 1 ? "text-solution" : r.globalTest.lo > 1 ? "text-warn" : ""}`}>{iv(r.globalTest)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
        <div className="space-y-2 border-t border-line pt-3" data-planpowered>
          <p className="text-xs text-muted">
            {t(
              "The per-family pick on the robot looked reliably cheaper on 30 held-out instances, with 4 balls and with 3. Before believing it, give it the treatment the meta lab gave its one positive result. The pick is fixed on instances 1–30. Its effect on instances 31–60 is the pilot: from the mean and spread of the log read ratios, a power calculation says how many fresh instances a test needs to detect an effect of that size 80% of the time at the 5% level. The pick is then tested once on that many new instances, from 61 on. The question, the test (the 95% interval of the geometric-mean ratio lies below 1) and the sample size are all fixed before the test instances are solved.",
              "机器人上按类别的选择（4 个球和 3 个球）在 30 个留出实例上看起来可靠地更便宜。在相信它之前，像元推理实验室对待它唯一的正面结果那样对待它。选择在实例 1–30 上固定。它在实例 31–60 上的效果是预实验（pilot）：根据对数读取比率的均值和离散程度，功效计算（power calculation）给出一次检验需要多少个新实例，才能在 5% 水平下有 80% 的把握检测到同样大小的效果。然后在从 61 开始的这么多新实例上只检验一次。问题、检验（几何平均比率的 95% 区间低于 1）和样本量，都在求解测试实例之前固定。",
            )}
          </p>
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
            <span>{t("Problem", "问题")}</span>
            <select className={`${selectClass} max-w-full`} value={ppCell} onChange={(e) => setPpCell(e.target.value as "robot-4" | "robot-3")} aria-label={t("Powered test problem", "功效检验问题")}>
              <option value="robot-4">{t("robot, 4 balls", "机器人，4 个球")}</option>
              <option value="robot-3">{t("robot, 3 balls", "机器人，3 个球")}</option>
            </select>
          </label>
          <div className="space-y-1 border-l border-line pl-2" data-planpilot={pilot && pilot.cell === ppCell ? "1" : "0"}>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button className={buttonClass} onClick={runPilot} disabled={running}>
                {jobs.busy === "planpilot" ? t("Running…", "运行中…") : t("▶ Pilot only (no test instances)", "▶ 只做预实验（不求解测试实例）")}
              </button>
              <span className="text-muted">
                {t("To pre-register the test in the ", "要在")}
                <Link href="/notebook#tour" className="text-accent underline">
                  {t("notebook", "笔记本")}
                </Link>
                {t(", run the pilot alone, plan and lock there, and only then run the test below.", "里预注册这个检验，先单独运行预实验，在那里计划并锁定，然后再运行下面的检验。")}
              </span>
            </div>
            {pilot && pilot.cell === ppCell && (
              <p className="font-mono text-[11.5px]" data-planpilot-mean={round(pilot.meanLog, 3)} data-planpilot-sd={round(pilot.sdLog, 3)} data-planpilot-signs={`${pilot.wins}/${pilot.losses}`}>
                {t(
                  `Pick: ${pilot.picked}. Pilot on 31–60: ×${round(pilot.pilot.ratio, 3)} (${round(pilot.pilot.lo, 2)}–${round(pilot.pilot.hi, 2)}); mean log ratio ${round(pilot.meanLog, 3)}, SD ${round(pilot.sdLog, 3)}; cheaper on ${pilot.wins}, dearer on ${pilot.losses} of ${pilot.pilotN}. These go into the notebook's power calculator; no test instance has been solved yet.`,
                  `选择：${pilot.picked}。31–60 上的预实验：×${round(pilot.pilot.ratio, 3)}（${round(pilot.pilot.lo, 2)}–${round(pilot.pilot.hi, 2)}）；对数比率均值 ${round(pilot.meanLog, 3)}，标准差 ${round(pilot.sdLog, 3)}；${pilot.pilotN} 个中 ${pilot.wins} 个更便宜、${pilot.losses} 个更贵。把这些填入笔记本的功效计算器；还没有求解任何测试实例。`,
                )}
              </p>
            )}
          </div>
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
            <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
            <span>{t("The power analysis will ask for…", "功效分析会要求……")}</span>
            <select className={`${selectClass} max-w-full`} value={ppSize} onChange={(e) => setPpSize(e.target.value as "few" | "mid" | "many" | "")} aria-label={t("Planning power prediction", "规划功效预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="few">{t("fewer than 50 instances", "少于 50 个实例")}</option>
              <option value="mid">{t("50 to 200 instances", "50 到 200 个实例")}</option>
              <option value="many">{t("more than 200 instances", "多于 200 个实例")}</option>
            </select>
          </label>
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
            <span>{t("On the fresh instances, the pick will…", "在新实例上，这个选择会……")}</span>
            <select className={`${selectClass} max-w-full`} value={ppOutcome} onChange={(e) => setPpOutcome(e.target.value as "holds" | "fails" | "")} aria-label={t("Planning powered test prediction", "规划功效检验预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="holds">{t("still be reliably cheaper", "仍然可靠地更便宜")}</option>
              <option value="fails">{t("no longer be reliably cheaper", "不再可靠地更便宜")}</option>
            </select>
          </label>
          <button className={buttonClass} onClick={runPp} disabled={running || !ppSize || !ppOutcome}>
            {jobs.busy === "planpowered" ? t("Running…", "运行中…") : t(`▶ Pilot, power analysis, then one test on the robot with ${ppBalls} balls`, `▶ 预实验、功效分析，然后在 ${ppBalls} 个球的机器人上检验一次`)}
          </button>
          {pp && pp.report.cell === ppCell && (() => {
            const r = pp.report;
            return (
              <div className="space-y-1" data-planpowered-result>
                <PoweredResultText r={r} predictedSize={pp.size} predictedOutcome={pp.outcome} />
                <div className="space-y-2 border-t border-line/60 pt-2" data-plansequential>
                  <p className="text-xs text-muted">
                    {t(
                      `The fixed sign test on the same instances was far from clear. Was that because the pick wins on only about half of them, or because ${r.need} instances are too few for that question? A sequential sign test (Wald's SPRT) answers it with as many instances as it takes: after each new instance from 61 on it updates the evidence for "the pick wins a share p₁ of the disagreements" against "a half", where p₁ is the pilot's win share, and stops at the first bound (α = 0.05, β = 0.2), or after 200 instances.`,
                      `同样实例上的固定符号检验远不明确。这是因为选择只在大约一半实例上获胜，还是因为 ${r.need} 个实例对这个问题太少？序贯符号检验（Wald 的 SPRT）用需要多少就多少的实例来回答：从 61 起每加入一个实例，它就更新“选择赢下比例为 p₁ 的分歧”对“一半”的证据（p₁ 是预实验的胜率），在第一次越过边界时停止（α = 0.05，β = 0.2），或在 200 个实例后停止。`,
                    )}
                  </p>
                  <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
                    <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
                    <span>{t("The sequential test will…", "序贯检验会……")}</span>
                    <select className={`${selectClass} max-w-full`} value={sqPrediction} onChange={(e) => setSqPrediction(e.target.value as "effect" | "none" | "undecided" | "")} aria-label={t("Sequential planning prediction", "序贯规划预测")}>
                      <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                      <option value="effect">{t("stop: the pick wins most instances", "停止：选择赢下多数实例")}</option>
                      <option value="none">{t("stop: no majority of that size", "停止：没有那么大的多数")}</option>
                      <option value="undecided">{t("run out of instances (200)", "用完实例（200 个）")}</option>
                    </select>
                  </label>
                  <button className={buttonClass} onClick={runSq} disabled={running || !sqPrediction}>
                    {jobs.busy === "plansequential" ? t("Running…", "运行中…") : t("▶ Run the sequential sign test (at most 200 instances)", "▶ 运行序贯符号检验（至多 200 个实例）")}
                  </button>
                  {sq && sq.report.cell === r.cell && <SequentialResultText q={sq.report} r={r} prediction={sq.prediction} />}
                </div>
                <SaveToNotebook
                  label={t("Save the outcome to the notebook", "把结果保存到笔记本")}
                  build={() => ({
                    name: `Powered CDCL pick test · ${r.cell}, instances ${r.testSeeds[0]}–${r.testSeeds[1]}`,
                    module: "planning",
                    configuration: { test: "planpowered", cell: r.cell, picked: r.picked, testSeeds: r.testSeeds },
                    results: `Pilot ×${round(r.pilot.ratio, 3)} (31–60), need ${r.need}; test ×${round(r.test.ratio, 3)} (${round(r.test.lo, 3)}–${round(r.test.hi, 3)}); cheaper ${r.cheaper}, dearer ${r.dearer}.`,
                    // ratio/lo/hi/n feed a ratio report; wins/losses feed a sign-test report on the same instances
                    resultRows: [{ test: "powered", cell: r.cell, ratio: round(r.test.ratio, 4), lo: round(r.test.lo, 4), hi: round(r.test.hi, 4), n: r.need, wins: r.cheaper, losses: r.dearer }],
                  })}
                />
              </div>
            );
          })()}
        </div>
        <div className="space-y-2 border-t border-line pt-3" data-planinferior>
          <p className="text-xs text-muted">
            {t(
              "Could one setting do for every problem? Luby × 16 with phase saving is reliably cheaper on the robot, but on the towers and the road it looked dearer. A non-inferiority test asks a weaker question than “is it better?”: is it at most a margin m dearer than the default, so that using it everywhere costs little where it does not help? The margin is chosen before anything is measured. A pilot on instances 31–60 sizes the test (80% power for the 95% interval's top to stay below 1 + m, at most 200 instances); if the pilot already makes that out of reach, no test is run. Otherwise it runs once on fresh instances from 301, which no earlier planning test has used.",
              "一个设置能否适用于所有问题？Luby × 16 加相位保存在机器人上可靠地更便宜，但在积木塔和道路上看起来更贵。非劣效检验（non-inferiority test）问的问题比“它更好吗？”弱：它是否至多比默认贵一个界值 m，从而在它帮不上忙的地方，处处使用它的代价也很小？界值在测量任何东西之前选定。实例 31–60 上的预实验确定检验规模（让 95% 区间上端低于 1 + m 的功效达到 80%，至多 200 个实例）；如果预实验已经让这变得不可达，就不做检验。否则在从 301 开始、此前任何规划检验都没用过的新实例上只检验一次。",
            )}
          </p>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
            <label className="flex min-w-0 max-w-full items-center gap-2">
              <span>{t("Problem", "问题")}</span>
              <select className={`${selectClass} max-w-full`} value={niCell} onChange={(e) => setNiCell(e.target.value as NiCell)} aria-label={t("Non-inferiority problem", "非劣效问题")}>
                <option value="towers-5">{t("towers, 5 blocks", "积木塔，5 块")}</option>
                <option value="road-5">{t("road, 5 locations", "道路，5 个地点")}</option>
                <option value="robot-4">{t("robot, 4 balls", "机器人，4 个球")}</option>
                <option value="robot-3">{t("robot, 3 balls", "机器人，3 个球")}</option>
              </select>
            </label>
            <label className="flex min-w-0 max-w-full items-center gap-2">
              <span>{t("Margin", "界值")}</span>
              <select className={`${selectClass} max-w-full`} value={niMargin} onChange={(e) => setNiMargin(Number(e.target.value) as 0.1 | 0.2)} aria-label={t("Non-inferiority margin", "非劣效界值")}>
                <option value={0.1}>{t("10% (top below ×1.1)", "10%（上端低于 ×1.1）")}</option>
                <option value={0.2}>{t("20% (top below ×1.2)", "20%（上端低于 ×1.2）")}</option>
              </select>
            </label>
          </div>
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
            <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
            <span>{t("The test will find the setting…", "检验会发现这个设置……")}</span>
            <select className={`${selectClass} min-w-0 max-w-full`} value={niPred} onChange={(e) => setNiPred(e.target.value as NiPred | "")} aria-label={t("Non-inferiority prediction", "非劣效预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="better">{t("better than the default", "比默认更好")}</option>
              <option value="non-inferior">{t("non-inferior: at most the margin dearer", "非劣效：至多贵一个界值")}</option>
              <option value="not-shown">{t("not shown non-inferior", "未显示非劣效")}</option>
              <option value="unreachable">{t("not tested: out of reach from the pilot", "不检验：从预实验看不可达")}</option>
            </select>
          </label>
          <button className={buttonClass} onClick={runNi} disabled={running || !niPred}>
            {jobs.busy === "planinferior" ? t("Running…", "运行中…") : t("▶ Pilot, size, then the non-inferiority test", "▶ 预实验、确定规模，然后做非劣效检验")}
          </button>
          {ni && (() => {
            const r = ni.report;
            return (
              <div className="space-y-1" data-planinferior-result>
                <InferiorResultText r={r} prediction={ni.prediction} />
                {r.test && (
                  <SaveToNotebook
                    label={t("Save the outcome to the notebook", "把结果保存到笔记本")}
                    build={() => ({
                      name: `Non-inferiority test · ${r.cell}, margin ${Math.round(100 * r.margin)}%, instances ${r.testSeeds![0]}–${r.testSeeds![1]}`,
                      module: "planning",
                      configuration: { test: "planinferior", cell: r.cell, margin: r.margin, testSeeds: r.testSeeds },
                      results: `Pilot ×${round(r.pilot.ratio, 3)} (31–60), need ${r.need} (power ${round(r.power, 2)}); test ×${round(r.test!.ratio, 3)} (${round(r.test!.lo, 3)}–${round(r.test!.hi, 3)}); ${r.verdict}.`,
                      resultRows: [{ test: "noninferiority", cell: r.cell, margin: r.margin, ratio: round(r.test!.ratio, 4), lo: round(r.test!.lo, 4), hi: round(r.test!.hi, 4), n: r.need }],
                    })}
                  />
                )}
              </div>
            );
          })()}
          <div className="space-y-2 border-t border-line/60 pt-2" data-planspread>
            <p className="text-xs text-muted">
              {t(
                "A test is planned from one pilot, and a pilot of 30 instances is itself a sample. How far apart would other pilots have landed? This runs the same comparison on six disjoint windows of 30 instances (31–60, the pilot used above, then 61–90 up to 181–210) and shows the ratio each window measured and the test size it would have planned at the chosen margin.",
                "检验是根据一次预实验计划的，而 30 个实例的预实验本身也只是一个样本。换成别的预实验，结果会相差多远？这里在六个互不重叠、各 30 个实例的窗口上（31–60 即上面用的预实验，然后 61–90 直到 181–210）做同样的比较，显示每个窗口测得的比率，以及它在所选界值下会计划的检验规模。",
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("Across the six windows, the highest and lowest ratios will differ by…", "六个窗口中，最高与最低比率会相差……")}</span>
              <select className={`${selectClass} min-w-0 max-w-full`} value={spPred} onChange={(e) => setSpPred(e.target.value as SpPred | "")} aria-label={t("Pilot spread prediction", "预实验离散预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="narrow">{t("less than 0.05", "少于 0.05")}</option>
                <option value="mid">{t("0.05 to 0.15", "0.05 到 0.15")}</option>
                <option value="wide">{t("more than 0.15", "多于 0.15")}</option>
              </select>
            </label>
            <button className={buttonClass} onClick={runSp} disabled={running || !spPred}>
              {jobs.busy === "planspread" ? t("Running…", "运行中…") : t("▶ Six disjoint 30-instance pilots", "▶ 六个互不重叠的 30 实例预实验")}
            </button>
            {sp && <SpreadResultView r={sp.report} prediction={sp.prediction} />}
          </div>
          <div className="space-y-2 border-t border-line/60 pt-2" data-planreestimate>
            <p className="text-xs text-muted">
              {t(
                "If the pilot's spread can be off by a factor of two, can the plan correct itself? Sample-size re-estimation solves the first half of the planned test, measures the spread (the SD of the log ratios) again on those instances, and recomputes the size with the pilot's effect kept. Only the spread is updated, never the effect, so a peek at the interim data cannot steer the verdict towards the hoped-for answer. The fixed and the re-estimated test use the same instances from 301 and differ only in where they stop.",
                "如果预实验的离散可能差出一倍，计划能自我修正吗？样本量重估（sample-size re-estimation）先求解计划检验的前一半，在这些实例上重新测量离散（对数比率的标准差），并在保持预实验效果不变的情况下重新计算规模。只更新离散、从不更新效果，所以看一眼中期数据也无法把结论引向期望的答案。固定检验和重估检验使用从 301 开始的同一批实例，只在停止的位置上不同。",
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("Compared with the fixed plan, the re-estimated test will reach…", "与固定计划相比，重估检验会得到……")}</span>
              <select className={`${selectClass} min-w-0 max-w-full`} value={rePred} onChange={(e) => setRePred(e.target.value as "same" | "different" | "")} aria-label={t("Re-estimation prediction", "重估预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="same">{t("the same verdict", "相同的结论")}</option>
                <option value="different">{t("a different verdict", "不同的结论")}</option>
              </select>
            </label>
            <button className={buttonClass} onClick={runRe} disabled={running || !rePred}>
              {jobs.busy === "planreestimate" ? t("Running…", "运行中…") : t("▶ Fixed plan against re-estimating the spread halfway", "▶ 固定计划对比中途重估离散")}
            </button>
            {re && <ReestimateResultText r={re.report} prediction={re.prediction} />}
            {re && (() => {
              const r = re.report;
              const iv = (x: { ratio: number; lo: number; hi: number }) => ({ ratio: round(x.ratio, 4), lo: round(x.lo, 4), hi: round(x.hi, 4) });
              return (
                <div className="flex flex-wrap items-center gap-2 text-xs" data-planreestimate-save>
                  <SaveToNotebook
                    label={t("Save the re-estimated test to the notebook", "把重估检验保存到笔记本")}
                    build={() => ({
                      name: `Re-estimated test · ${r.cell}, margin ${Math.round(100 * r.margin)}%, instances 301–${300 + r.final}`,
                      module: "planning",
                      configuration: { test: "planreestimate", cell: r.cell, margin: r.margin, pilotMeanLog: round(r.pilotMeanLog, 4), pilotSdLog: round(r.pilotSdLog, 4), planned: r.planned, interim: r.interim, cap: 200 },
                      results: `Pilot mean log ratio ${round(r.pilotMeanLog, 4)}, SD ${round(r.pilotSdLog, 4)}: planned ${r.planned}; SD ${round(r.interimSdLog, 4)} after ${r.interim}, so ${r.final} (cap 200). Re-estimated ×${round(r.adjusted.ratio, 3)} (${round(r.adjusted.lo, 3)}–${round(r.adjusted.hi, 3)}), ${r.adjusted.verdict}; fixed ×${round(r.fixed.ratio, 3)} on ${r.planned}, ${r.fixed.verdict}.`,
                      // the re-estimated row comes first, so a registered report filled from this entry reads it (with its interim SD)
                      resultRows: [
                        { test: "noninferiority-reestimated", cell: r.cell, margin: r.margin, ...iv(r.adjusted), n: r.final, interimSdLog: round(r.interimSdLog, 4) },
                        { test: "noninferiority-fixed", cell: r.cell, margin: r.margin, ...iv(r.fixed), n: r.planned },
                      ],
                    })}
                  />
                  <span className="text-muted">
                    {t(
                      `To check it as a registered report, plan in the notebook with mean ${round(r.pilotMeanLog, 3)}, SD ${round(r.pilotSdLog, 3)}, a ${Math.round(100 * r.margin)}% non-inferiority margin, re-estimation and at most 200.`,
                      `要把它当作注册报告检查，请在笔记本中按均值 ${round(r.pilotMeanLog, 3)}、标准差 ${round(r.pilotSdLog, 3)}、${Math.round(100 * r.margin)}% 非劣效界值、重估、至多 200 来计划。`,
                    )}
                  </span>
                </div>
              );
            })()}
            <div className="space-y-1 border-l border-line pl-2" data-reestimate-check>
              <p className="text-xs text-muted">
                {t(
                  "Does looking at the interim data cost error control? With real problems the truth is unknown, so this check uses synthetic log ratios with a known mean: 4,000 studies with the truth exactly at a 10% margin (where every pass is a false pass), and 4,000 with no true difference.",
                  "查看中期数据会损害错误率控制吗？真实问题的真相未知，所以这个检查使用均值已知的合成对数比率：4,000 次真实值恰在 10% 界值上的研究（此时每次通过都是错误通过），以及 4,000 次没有真实差异的研究。",
                )}
              </p>
              <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
                <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
                <span>{t("The re-estimated plan's false-pass rate will be…", "重估计划的错误通过率 (false-pass rate) 会……")}</span>
                <select className={`${selectClass} min-w-0 max-w-full`} value={simPred} onChange={(e) => setSimPred(e.target.value as "same" | "higher" | "")} aria-label={t("Re-estimation error prediction", "重估错误率预测")}>
                  <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                  <option value="same">{t("about the same as the fixed plan's", "与固定计划大致相同")}</option>
                  <option value="higher">{t("clearly higher", "明显更高")}</option>
                </select>
              </label>
              <button
                className={buttonClass}
                disabled={!simPred}
                onClick={() => simPred && setSim({ atMargin: simulateReestimation(Math.log(1.1), 0.25, 0.1, 4000, 45), noDiff: simulateReestimation(0, 0.25, 0.1, 4000, 46), prediction: simPred })}
              >
                {t("▶ 8,000 synthetic studies with the truth known", "▶ 8,000 次真相已知的合成研究")}
              </button>
              {sim && <ReestimateSimText atMargin={sim.atMargin} noDiff={sim.noDiff} prediction={sim.prediction} />}
            </div>
            <div className="space-y-1 border-l border-line pl-2" data-reestimate-power>
              <p className="text-xs text-muted">
                {t(
                  "One truth is one point. The power curve repeats the synthetic check at seven true ratios, from a 5% saving up to exactly the 10% margin, with 1,500 studies at each, and plots how often each plan passes among the studies whose pilot planned a test within reach (power below the margin, error at it).",
                  "一个真实值只是一个点。功效曲线 (power curve) 在七个真实比率上重复合成检查，从节省 5% 到恰好 10% 的界值，每个比率 1,500 次研究，并画出在预实验计划出可达检验的研究中每种计划通过的频率（界值以下是功效，界值处是错误率）。",
                )}
              </p>
              <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
                <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
                <span>{t("Below the margin, the re-estimated plan will pass…", "在界值以下，重估计划的通过率会……")}</span>
                <select className={`${selectClass} min-w-0 max-w-full`} value={curvePred} onChange={(e) => setCurvePred(e.target.value as CurvePred | "")} aria-label={t("Power curve prediction", "功效曲线预测")}>
                  <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                  <option value="higher">{t("more often than the fixed plan", "比固定计划更高")}</option>
                  <option value="same">{t("about as often", "大致相同")}</option>
                  <option value="lower">{t("less often", "更低")}</option>
                </select>
              </label>
              <button className={buttonClass} disabled={!curvePred} onClick={() => curvePred && setCurve({ points: reestimationCurve(0.25, 0.1), prediction: curvePred })}>
                {t("▶ Power curve at seven true ratios", "▶ 七个真实比率上的功效曲线")}
              </button>
              {curve && <ReestimateCurveView points={curve.points} margin={0.1} prediction={curve.prediction} />}
            </div>
            <div className="space-y-1 border-l border-line pl-2" data-pilot-check>
              <p className="text-xs text-muted">
                {t(
                  "Why do both curves stay under the planned 80%? Each test was sized from a 30-instance pilot, and the pilot's mean and SD are estimates. This reruns the fixed plan's curve with 60- and 90-instance pilots, on the same seeds, so only the pilot's size changes.",
                  "为什么两条曲线都低于计划的 80%？每个检验都是根据 30 实例预实验确定规模的，而预实验的均值和标准差只是估计。这里在相同种子上用 60 和 90 实例的预实验重跑固定计划的曲线，只改变预实验的规模。",
                )}
              </p>
              <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
                <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
                <span>{t("With a 90-instance pilot and no true difference, the fixed plan will pass…", "使用 90 实例预实验且没有真实差异时，固定计划的通过率会……")}</span>
                <select className={`${selectClass} min-w-0 max-w-full`} value={pilotPred} onChange={(e) => setPilotPred(e.target.value as PilotPred | "")} aria-label={t("Pilot size prediction", "预实验规模预测")}>
                  <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                  <option value="closer">{t("closer to the planned 80%", "更接近计划的 80%")}</option>
                  <option value="same">{t("no closer than with 30", "不比 30 实例更接近")}</option>
                </select>
              </label>
              <button className={buttonClass} disabled={!pilotPred} onClick={() => pilotPred && setPilotCurves({ curves: pilotSizeCurves(0.25, 0.1), prediction: pilotPred })}>
                {t("▶ Power curves with 30-, 60- and 90-instance pilots", "▶ 30、60 和 90 实例预实验的功效曲线")}
              </button>
              {pilotCurves && <PilotSizeView curves={pilotCurves.curves} margin={0.1} prediction={pilotCurves.prediction} />}
            </div>
          </div>
        </div>
      </div>
    </Panel>
  );
}
