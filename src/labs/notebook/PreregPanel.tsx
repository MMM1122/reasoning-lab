"use client";
import { useMemo, useState } from "react";
import { useNotebook } from "@/store/notebook";
import { useT } from "@/hooks/useT";
import { buttonClass, selectClass } from "@/components/simulation/Controls";
import type { AchievedPower } from "@/lib/statistics/reestimateSim";
import { planAchieved, ACHIEVED_PILOTS, PLANNED_TARGETS, type AchievedCurve, type TargetSearch } from "@/lib/statistics/achieved";
import { ACHIEVED_CANCELLED, useAchievedJobs } from "@/hooks/useAchievedJobs";
import { CancelJob } from "@/components/simulation/CancelJob";
import { RateChart, type RateSeries } from "@/labs/planning/PlanTestResults";
import { budgetRemaining, sequenceReport, spendAlpha, type AlphaBudget, lockPrereg, marginBounds, reestimateInterim, outcomeFromRows, parseLooks, planPower, planSensitivity, type Sensitivity, preregComplete, preregStatus, ratioTestPlan, registeredReport, signTestPlan, sprtBounds, PREREG_FIELDS, type MarginKind, type Prereg, type PreregOutcome, type PreregPlan, type PreregStatus } from "@/lib/persistence/prereg";
import { round } from "@/lib/statistics/stats";

const LABELS: Record<(typeof PREREG_FIELDS)[number], { en: string; zh: string; hint: { en: string; zh: string } }> = {
  hypothesis: { en: "Hypothesis to test", zh: "要检验的假设", hint: { en: "One sentence that the test can show to be false, e.g. 'the selection rule solves more instances than the prior'.", zh: "一句检验可以证伪的话，例如“选择规则比先验解出更多实例”。" } },
  test: { en: "Test and outcome measure", zh: "检验与结果指标", hint: { en: "Which instances (seeds), which comparison, which statistic, e.g. 'paired sign test on seeds 361–780, two-sided, α = 0.05'.", zh: "哪些实例（种子）、什么比较、什么统计量，例如“种子 361–780 上的配对符号检验，双侧，α = 0.05”。" } },
  sampleSize: { en: "Sample size and how it was chosen", zh: "样本量及其来由", hint: { en: "Use the calculator below on pilot numbers, then copy its line here.", zh: "用下面的计算器处理预实验数字，再把结果那一行复制到这里。" } },
  decisionRule: { en: "Decision rule", zh: "决策规则", hint: { en: "What result counts as support, what counts against, and what you will do in each case. No peeking before the planned size.", zh: "什么结果算支持、什么算反对，以及每种情况下你会怎么做。在计划样本量之前不偷看。" } },
};

type T = ReturnType<typeof useT>["t"];

function statusLine(status: PreregStatus, prereg: Prereg, t: T, lang: string) {
  return status === "draft"
    ? t("draft: lock it before you add results", "草稿：添加结果之前先锁定")
    : status === "locked"
      ? t(`locked ${new Date(prereg.lockedAt!).toLocaleString(lang === "zh" ? "zh-CN" : "en-CA")} before any result · fingerprint ${prereg.fingerprint}`, `在任何结果之前锁定于 ${new Date(prereg.lockedAt!).toLocaleString("zh-CN")} · 指纹 ${prereg.fingerprint}`)
      : status === "late"
        ? t("locked after results were already recorded: this is a plan written in hindsight, not a pre-registration", "锁定时结果已经记录：这是事后写下的计划，不是预注册")
        : t("the text no longer matches the fingerprint taken when it was locked: it was changed afterwards", "文本与锁定时的指纹不符：它在之后被改过");
}

const pct = (x: number) => `${Math.round(100 * x)}%`;

/** What a test of this size could detect with 80% power, as a phrase that completes "had 80% power for …". */
function sensitivityPhrase(x: Sensitivity, t: T): string {
  if (x.kind === "saving") return t(`savings to ×${round(x.ratio, 3)} or below (${pct(1 - x.ratio)} or more)`, `节省到 ×${round(x.ratio, 3)} 或以下（${pct(1 - x.ratio)} 或更多）`);
  if (x.kind === "noninferior") return t(`showing non-inferiority when the true ratio is ×${round(x.ratio, 3)} or below`, `在真实比率为 ×${round(x.ratio, 3)} 或以下时显示非劣效`);
  if (x.kind === "equivalent") return t(`showing equivalence when the true ratio lies within ×${round(x.lo, 3)}–×${round(x.hi, 3)}`, `在真实比率位于 ×${round(x.lo, 3)}–×${round(x.hi, 3)} 之内时显示等效`);
  return t(`a win share of ${round(x.share, 3)} or more among the disagreements`, `分歧中胜率达到 ${round(x.share, 3)} 或更高`);
}

/** The plan's power at its planned size under the effect it was planned for, as a sentence; null if not recorded. */
function powerLine(plan: PreregPlan, t: T): string | null {
  const pw = planPower(plan);
  if (pw === null) return null;
  const sens = planSensitivity(plan);
  const tail = sens ? t(` Sensitivity: 80% power for ${sensitivityPhrase(sens, t)}.`, ` 灵敏度 (sensitivity)：对${sensitivityPhrase(sens, t)}有 80% 功效。`) : "";
  return powerSentence(plan, pw, t) + tail;
}

function powerSentence(plan: PreregPlan, pw: number, t: T): string {
  if (plan.kind === "sign") return t(`Planned power: ${pct(pw)} at ${plan.n} instances, if wins and losses occur at the pilot's rates (${round(plan.rescue!, 3)} and ${round(plan.loss!, 3)} per instance).`, `计划功效 (planned power)：${plan.n} 个实例时为 ${pct(pw)}，假设胜负按预实验的比例出现（每个实例 ${round(plan.rescue!, 3)} 和 ${round(plan.loss!, 3)}）。`);
  if (plan.kind === "ratio") return t(`Planned power: ${pct(pw)} at ${plan.n} instances, if the true mean log ratio is the pilot's ${plan.meanLog} (SD ${plan.sdLog}).`, `计划功效 (planned power)：${plan.n} 个实例时为 ${pct(pw)}，假设真实对数比率均值为预实验的 ${plan.meanLog}（标准差 ${plan.sdLog}）。`);
  return t(`Planned power: ${pct(pw)} of stopping for an effect within ${plan.n} decisive instances, if the win share really is ${plan.p1} (Wald's bounds aim at ${pct(1 - plan.beta)}; the cap costs a little).`, `计划功效 (planned power)：若胜率确为 ${plan.p1}，在 ${plan.n} 个分出胜负的实例内因有效果而停止的概率为 ${pct(pw)}（Wald 边界的目标是 ${pct(1 - plan.beta)}；上限会损失一点）。`);
}

const reestimateLine = (plan: PreregPlan, t: T) =>
  plan.kind === "ratio" && plan.reestimate
    ? t(
        ` Re-estimation: after ${reestimateInterim(plan)} instances, re-measure the SD and recompute the size with the pilot's mean kept (never fewer than ${reestimateInterim(plan)}, at most ${plan.cap ?? 400}); record that interim SD with the outcome.`,
        ` 样本量重估 (re-estimation)：在 ${reestimateInterim(plan)} 个实例后重新测量标准差 (SD)，保持预实验的均值重新计算规模（不少于 ${reestimateInterim(plan)} 个，至多 ${plan.cap ?? 400} 个）；把这个中期标准差与结果一起记录。`,
      )
    : "";

/** Achieved power as a sentence: the plan's own sizing repeated from fresh pilots, with the pilot's effect taken as the truth. */
function achievedSentence(kind: PreregPlan["kind"], a: AchievedPower, reestimated: boolean, t: T): string {
  if (kind === "sprt")
    return t(
      `Achieved power (exact): if the win share really is the pilot's, an SPRT planned from a fresh pilot of ${a.pilotN} decisive instances stops for an effect ${pct(a.fixed)} of the time; ${pct(a.testedShare)} of those pilots show a share above 1/2 and plan a test at all. The planned power assumes the pilot's share was exact; this counts the pilot's own noise.`,
      `实际功效 (achieved power)（精确）：若胜率确为预实验的值，用新的 ${a.pilotN} 个分出胜负的预实验实例规划的 SPRT 有 ${pct(a.fixed)} 的概率因有效果而停止；其中 ${pct(a.testedShare)} 的预实验胜率高于 1/2，才会规划检验。计划功效假定预实验的胜率是精确的；这里计入了预实验自身的噪声。`,
    );
  const truth = kind === "sign" ? t("win and loss rates", "胜负比例") : t("mean and SD", "均值和标准差");
  return t(
    `Achieved power (simulated): if the pilot's ${truth} were the truth, a test sized this way from a fresh ${a.pilotN}-instance pilot passed in ${pct(a.fixed)} of ${a.studies.toLocaleString("en")} studies${reestimated ? ` (${pct(a.adjusted)} with re-estimation)` : ""}; ${pct(a.testedShare)} of the pilots planned a test within reach. The planned power assumes the pilot was exact; this counts the pilot's own noise.`,
    `实际功效 (achieved power)（模拟）：若预实验的${truth}就是真值，用新的 ${a.pilotN} 实例预实验按同样方式确定规模的检验，在 ${a.studies} 次研究中通过 ${pct(a.fixed)}${reestimated ? `（重估时为 ${pct(a.adjusted)}）` : ""}；${pct(a.testedShare)} 的预实验计划出了可达的检验。计划功效假定预实验是精确的；这里计入了预实验自身的噪声。`,
  );
}

/**
 * Achieved-power tools for the computed plan, run in a Web Worker on demand (a sign plan's simulations take a few
 * seconds): the curve over pilots of 30 to 1,440, and the search for the planned power whose achieved power reaches 80%.
 */
function AchievedTools({ plan }: { plan: PreregPlan }) {
  const { t } = useT();
  const jobs = useAchievedJobs();
  const [curve, setCurve] = useState<AchievedCurve | null>(null);
  const [search, setSearch] = useState<TargetSearch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const go = (kind: "curve" | "targets") => {
    setError(null);
    jobs
      .run({ kind, plan })
      .then((r) => {
        if (r.kind === "curve") setCurve(r.curve);
        else if (r.kind === "targets") setSearch(r.search);
      })
      .catch((e: Error) => {
        if (e.message !== ACHIEVED_CANCELLED) setError(e.message);
      });
  };
  const unit = plan.kind === "sprt" ? t("decisive instances", "个分出胜负的实例") : t("instances", "个实例");
  const busyLabel = jobs.progress ? t(`Computing… ${jobs.progress.done} of ${jobs.progress.total}`, `计算中… ${jobs.progress.done} / ${jobs.progress.total}`) : t("Computing…", "计算中…");
  return (
    <div className="w-full space-y-1" data-achieved-curve-block data-achieved-worker={jobs.inWorker === null ? "" : jobs.inWorker ? "1" : "0"}>
      <div className="flex flex-wrap gap-2">
        <button className={buttonClass} onClick={() => go("curve")} disabled={jobs.busy !== null}>
          {jobs.busy === "curve" ? busyLabel : t(`▶ Achieved power at pilots of ${ACHIEVED_PILOTS[0]} to ${ACHIEVED_PILOTS[ACHIEVED_PILOTS.length - 1].toLocaleString("en")}`, `▶ 预实验规模 ${ACHIEVED_PILOTS[0]} 到 ${ACHIEVED_PILOTS[ACHIEVED_PILOTS.length - 1]} 时的实际功效 (achieved power)`)}
        </button>
        <button className={buttonClass} onClick={() => go("targets")} disabled={jobs.busy !== null}>
          {jobs.busy === "targets" ? busyLabel : t("▶ Which planned power achieves 80%?", "▶ 哪个计划功效 (planned power) 能实现 80%？")}
        </button>
        {jobs.busy !== null && <CancelJob jobs={jobs} />}
      </div>
      {error && <p className="text-xs text-warn">{error}</p>}
      {curve && <AchievedCurveView curve={curve} kind={plan.kind} n={plan.n} unit={unit} />}
      {search && <TargetSearchView search={search} kind={plan.kind} pilotN={plan.pilotN ?? 0} unit={unit} />}
    </div>
  );
}

/** The planned-power search as a table and a sentence: the size each planned power asks for, and what it achieves. */
export function TargetSearchView({ search, kind, pilotN, unit }: { search: TargetSearch; kind: PreregPlan["kind"]; pilotN: number; unit: string }) {
  const { t } = useT();
  const rows = search.rows;
  const hit = search.first === null ? null : rows.find((r) => r.target === search.first)!;
  const last = rows[rows.length - 1];
  const summary = hit
    ? t(
        `Planning for ${pct(hit.target)} power${kind === "sprt" ? ` (β = ${round(1 - hit.target, 2)})` : ` (${hit.n} instances)`} brings achieved power to ${round(100 * hit.achieved!, 1)}% from fresh ${pilotN}-${unit === "instances" ? "instance" : "decisive-instance"} pilots: aiming higher pays for the pilot's noise.`,
        `按 ${pct(hit.target)} 功效计划${kind === "sprt" ? `（β = ${round(1 - hit.target, 2)}）` : `（${hit.n} 个实例）`}，可使新的 ${pilotN} ${unit}预实验下的实际功效达到 ${round(100 * hit.achieved!, 1)}%：瞄得更高，是为预实验的噪声付费。`,
      )
    : kind === "sprt"
      ? t(
          `No planned power up to ${pct(last.target)} reaches 80% achieved power: with the cap at the planned maximum, even an exact pilot gives at most ${last.planned === null ? "—" : pct(last.planned)}. Raise the cap.`,
          `计划功效直到 ${pct(last.target)} 都达不到 80% 实际功效：在计划上限处截断时，即使预实验精确，功效至多为 ${last.planned === null ? "—" : pct(last.planned)}。应提高上限。`,
        )
      : t(
          `No planned power up to ${pct(last.target)} reaches 80% achieved power from fresh ${pilotN}-instance pilots${last.testedShare !== null && last.testedShare < 0.95 ? `: ${round(100 * (1 - last.testedShare), 1)}% of those pilots show no edge and plan no test, and a bigger planned size cannot rescue them` : ": pilots that misjudge the effect still plan the wrong size"}. A larger pilot helps where a higher target cannot.`,
          `计划功效直到 ${pct(last.target)}，在新的 ${pilotN} 实例预实验下都达不到 80% 实际功效${last.testedShare !== null && last.testedShare < 0.95 ? `：其中 ${round(100 * (1 - last.testedShare), 1)}% 的预实验显示不出优势、不计划检验，更大的计划规模救不了它们` : "：误判效应的预实验仍会计划错误的规模"}。更大的预实验能帮上更高目标帮不了的忙。`,
        );
  return (
    <div className="space-y-1" data-target-search={rows.map((r) => (r.achieved === null ? "" : round(100 * r.achieved, 1))).join("|")} data-target-first={search.first ?? "none"}>
      <table className="font-mono text-[11px] text-muted" data-target-table>
        <thead>
          <tr>
            <th className="pr-3 text-left font-normal">{t("planned power", "计划功效")}</th>
            <th className="pr-3 text-right font-normal">{kind === "sprt" ? "β" : t("size", "规模")}</th>
            <th className="pr-3 text-right font-normal">{t("power if the pilot were exact", "预实验精确时的功效")}</th>
            <th className="text-right font-normal">{t("achieved", "实际功效")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.target} data-target-row={r.target}>
              <td className="pr-3">{pct(r.target)}</td>
              <td className="pr-3 text-right">{kind === "sprt" ? round(1 - r.target, 2) : r.n ?? "—"}</td>
              <td className="pr-3 text-right">{r.planned === null ? "—" : `${round(100 * r.planned, 1)}%`}</td>
              <td className="text-right">{r.achieved === null ? "—" : `${round(100 * r.achieved, 1)}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="font-mono text-muted" data-target-summary>
        {summary}
      </p>
    </div>
  );
}

export function AchievedCurveView({ curve, kind, n, unit }: { curve: AchievedCurve; kind: PreregPlan["kind"]; n: number; unit: string }) {
  const { t } = useT();
  const pts = curve.points;
  const ceil = curve.ceiling;
  // the 95% Monte Carlo margin of a simulated pass rate near the target
  const mc = curve.studies ? Math.round(1000 * 1.96 * Math.sqrt((curve.target * (1 - curve.target)) / curve.studies)) / 10 : 0;
  const series: RateSeries[] = [
    { name: t("achieved power", "实际功效 (achieved power)"), color: "var(--series-1)", rates: pts.map((p) => p.rate) },
    { name: t("pilots that planned a test", "计划出检验的预实验"), color: "var(--series-2)", rates: pts.map((p) => p.testedShare) },
  ];
  const tip = (i: number) =>
    t(
      `Pilot of ${pts[i].pilotN} ${unit}: achieved power ${round(100 * pts[i].rate, 1)}%; ${round(100 * pts[i].testedShare, 1)}% of pilots planned a test`,
      `预实验 ${pts[i].pilotN} ${unit}：实际功效 ${round(100 * pts[i].rate, 1)}%；${round(100 * pts[i].testedShare, 1)}% 的预实验计划出了检验`,
    );
  const label = t(
    `Line chart: achieved power and the share of pilots that planned a test, at pilots of ${pts.map((p) => p.pilotN).join(", ")} ${unit}; the dashed line is the 80% target. Tab to a pilot size for its values; the table below has every number.`,
    `折线图：预实验为 ${pts.map((p) => p.pilotN).join("、")} ${unit}时的实际功效和计划出检验的预实验比例；虚线为 80% 目标。用制表键 (Tab) 移到某个预实验规模可查看数值；下方表格列出全部数字。`,
  );
  const first = curve.first === null ? null : pts.find((p) => p.pilotN === curve.first)!;
  const summary =
    first !== null
      ? t(
          `The smallest pilot tried that reaches 80% achieved power: ${first.pilotN} ${unit} (${round(100 * first.rate, 1)}%).${mc ? ` Each point is simulated from ${curve.studies.toLocaleString("en")} studies, so a value within about ${mc} points of 80% could fall on either side.` : " The sequential values are exact."}`,
          `达到 80% 实际功效的最小预实验规模：${first.pilotN} ${unit}（${round(100 * first.rate, 1)}%）。${mc ? `每个点由 ${curve.studies} 次研究模拟，所以距 80% 约 ${mc} 个百分点以内的值可能落在任一侧。` : "序贯的数值是精确的。"}`,
        )
      : ceil !== null && ceil < curve.target
        ? t(
            `No pilot size can reach 80%: even a pilot that measured the truth exactly plans a test with ${pct(ceil)} power${kind === "sprt" ? `, because stopping at ${n} decisive instances costs power` : ""}. Raise the cap or the planned power instead of the pilot.`,
            `任何预实验规模都达不到 80%：即使预实验精确测得真值，计划出的检验功效也只有 ${pct(ceil)}${kind === "sprt" ? `，因为在 ${n} 个分出胜负的实例处停止会损失功效` : ""}。应提高上限或计划功效，而不是加大预实验。`,
          )
        : t(
            `None of the pilots tried, up to ${pts[pts.length - 1].pilotN.toLocaleString("en")} ${unit}, reaches 80%: achieved power climbs toward the plan's ${ceil === null ? "planned power" : pct(ceil)} as the pilot grows, but sizing from any finite pilot loses a little.`,
            `所试的预实验（至多 ${pts[pts.length - 1].pilotN} ${unit}）都达不到 80%：随着预实验变大，实际功效向计划的 ${ceil === null ? "计划功效" : pct(ceil)} 攀升，但从任何有限的预实验确定规模都会损失一点。`,
          );
  return (
    <div className="space-y-1" data-achieved-curve={pts.map((p) => round(100 * p.rate, 1)).join("|")} data-achieved-first={curve.first ?? "none"}>
      <RateChart
        ratios={pts.map((p) => Math.log2(p.pilotN))}
        series={series}
        tip={tip}
        label={label}
        data="achieved"
        tickLabel={(i) => String(pts[i].pilotN)}
        xLabel={kind === "sprt" ? t("pilot size (decisive instances, log scale)", "预实验规模（分出胜负的实例数，对数刻度）") : t("pilot size (instances, log scale)", "预实验规模（实例数，对数刻度）")}
        refLine={{ rate: curve.target, label: t("target 80%", "目标 80%") }}
      />
      <p className="font-mono text-muted" data-achieved-summary>
        {summary}
      </p>
      <table className="font-mono text-[11px] text-muted" data-achieved-table>
        <thead>
          <tr>
            <th className="pr-3 text-left font-normal">{t("pilot", "预实验")}</th>
            <th className="pr-3 text-right font-normal">{t("achieved", "实际功效")}</th>
            <th className="text-right font-normal">{t("planned a test", "计划出检验")}</th>
          </tr>
        </thead>
        <tbody>
          {pts.map((p) => (
            <tr key={p.pilotN}>
              <td className="pr-3">{p.pilotN}</td>
              <td className="pr-3 text-right">{round(100 * p.rate, 1)}%</td>
              <td className="text-right">{round(100 * p.testedShare, 1)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const achievedAttr = (a: AchievedPower) => `${Math.round(1000 * a.fixed) / 10}|${Math.round(1000 * a.testedShare) / 10}`;

// a planned power other than 80% is named in the plan line (a sequential plan's shows as β)
const targetLine = (plan: PreregPlan, t: T) => (plan.kind !== "sprt" && plan.target !== undefined && plan.target !== 0.8 ? t(` Sized for ${pct(plan.target)} power.`, ` 按 ${pct(plan.target)} 功效确定规模。`) : "");

const budgetLine = (plan: PreregPlan, t: T) => {
  if (plan.kind === "ratio" || !plan.budget) return "";
  const b = plan.budget;
  const left = round(100 * budgetRemaining(b), 3);
  const nm = b.name ? t(` Sequence "${b.name}".`, ` 序列“${b.name}”。`) : "";
  return nm + (b.rule === "even"
    ? t(` Try ${b.index} of ${b.tries} in a planned 5% budget split evenly: α is this try's share, and ${left}% is left for the later tries.`, ` 计划的 5% 预算平均分给 ${b.tries} 次尝试，这是第 ${b.index} 次：α 是本次的份额，留给之后尝试 ${left}%。`)
    : t(` Try ${b.index} of ${b.tries} in a planned 5% budget, front-loaded (halving): α is this try's share, and ${left}% is left for the later tries.`, ` 计划的 5% 预算前重（逐次减半）分给 ${b.tries} 次尝试，这是第 ${b.index} 次：α 是本次的份额，留给之后尝试 ${left}%。`));
};

const planLine = (plan: PreregPlan, t: T) => basePlanLine(plan, t) + targetLine(plan, t) + budgetLine(plan, t) + reestimateLine(plan, t);

const basePlanLine = (plan: PreregPlan, t: T) =>
  plan.kind === "sign"
    ? t(`Planned: paired sign test on ${plan.n} instances, two-sided, α = ${plan.alpha}.`, `计划：${plan.n} 个实例上的配对符号检验，双侧，α = ${plan.alpha}。`)
    : plan.kind === "ratio"
      ? plan.margin === undefined
        ? t(`Planned: 95% interval of the geometric-mean ratio on ${plan.n} instances (support if it lies below 1).`, `计划：${plan.n} 个实例上几何平均比率的 95% 区间（低于 1 即为支持）。`)
        : plan.marginKind === "noninferiority"
          ? t(`Planned: 95% interval of the geometric-mean ratio on ${plan.n} instances, non-inferiority margin ${pct(plan.margin)} (non-inferior if its top stays below ×${round(marginBounds(plan.margin).hi, 3)}; support if it lies below 1).`, `计划：${plan.n} 个实例上几何平均比率的 95% 区间，非劣效界值 (non-inferiority margin) ${pct(plan.margin)}（上端低于 ×${round(marginBounds(plan.margin).hi, 3)} 即为非劣效；低于 1 即为支持）。`)
          : t(`Planned: 95% interval of the geometric-mean ratio on ${plan.n} instances, equivalence margin ${pct(plan.margin)} (no difference that matters if it lies inside ×${round(marginBounds(plan.margin).lo, 3)}–×${round(marginBounds(plan.margin).hi, 3)}).`, `计划：${plan.n} 个实例上几何平均比率的 95% 区间，等效界值 (equivalence margin) ${pct(plan.margin)}（落在 ×${round(marginBounds(plan.margin).lo, 3)}–×${round(marginBounds(plan.margin).hi, 3)} 之内即为没有要紧的差异）。`)
      : t(`Planned: sequential sign test (SPRT) for a win share of ${plan.p1} against 1/2, α = ${plan.alpha}, β = ${plan.beta}, at most ${plan.n} instances.`, `计划：序贯符号检验（SPRT），胜率 ${plan.p1} 对 1/2，α = ${plan.alpha}，β = ${plan.beta}，至多 ${plan.n} 个实例。`);

function reportLines(prereg: Prereg, t: T): { size: string | null; test: string | null; power: string | null; sensitivity: string | null; margin: string | null; verdict: string } | null {
  const r = registeredReport(prereg);
  const o = prereg.outcome;
  if (!r || !o) return null;
  const plan = prereg.plan;
  let observed: string;
  if (o.kind === "sign") observed = t(`${o.wins} wins, ${o.losses} losses in ${o.n} instances, sign test p = ${round(r.p!, 4)}`, `${o.n} 个实例中胜 ${o.wins} 负 ${o.losses}，符号检验 p = ${round(r.p!, 4)}`);
  else if (o.kind === "ratio") observed = t(`ratio ×${o.ratio} (${o.lo}–${o.hi}) on ${o.n} instances`, `${o.n} 个实例上比率 ×${o.ratio}（${o.lo}–${o.hi}）`);
  else {
    const outs = parseLooks(o.looks)!;
    const w = outs.filter((x) => x === 1).length,
      l = outs.filter((x) => x === -1).length;
    observed = t(`${outs.length} looks recorded, ${w} wins and ${l} losses`, `记录了 ${outs.length} 次查看，胜 ${w} 负 ${l}`);
  }
  const used = o.kind === "sprt" ? parseLooks(o.looks)!.length : o.n;
  const ach = plan ? planAchieved(plan) : null;
  const achRate = ach && plan ? (plan.kind === "ratio" && plan.reestimate ? ach.adjusted : ach.fixed) : null;
  const achTail = achRate === null || !ach ? "" : t(` Achieved power, counting the pilot's own noise (fresh ${ach.pilotN}-instance pilots): ${pct(achRate)}.`, ` 实际功效 (achieved power)，计入预实验自身的噪声（新的 ${ach.pilotN} 实例预实验）：${pct(achRate)}。`);
  return {
    size: plan && r.stopAt !== undefined
      ? r.sizeReached
        ? t(`✓ Stopping: at look ${used}, where the plan said.`, `✓ 停止：在第 ${used} 次查看，与计划一致。`)
        : t(`✗ Stopping: at look ${used}, but the plan said ${r.stopAt}; stopping anywhere else changes the error rates the bounds were set for.`, `✗ 停止：在第 ${used} 次查看，但计划规定第 ${r.stopAt} 次；在别处停止会改变边界所保证的错误率。`)
      : plan && r.reestimatedN !== undefined
        ? r.reestimatedN === null
          ? t(`✗ Sample: the plan re-estimates its size after ${reestimateInterim(plan)} instances, but no interim SD was recorded, so the size used (${o.n}) cannot be checked.`, `✗ 样本：计划在 ${reestimateInterim(plan)} 个实例后重估规模，但没有记录中期标准差 (interim SD)，所以无法检查实际使用的规模（${o.n}）。`)
          : r.sizeReached
            ? t(`✓ Sample: ${o.n} of the ${r.reestimatedN} instances the interim SD ${o.kind === "ratio" ? o.interimSdLog : ""} called for (planned ${plan.n}, re-estimated after ${reestimateInterim(plan)}).`, `✓ 样本：中期标准差 (interim SD) ${o.kind === "ratio" ? o.interimSdLog : ""} 要求 ${r.reestimatedN} 个实例，实际 ${o.n} 个（计划 ${plan.n} 个，在 ${reestimateInterim(plan)} 个后重估）。`)
            : t(`✗ Sample: only ${o.n} of the ${r.reestimatedN} instances the interim SD ${o.kind === "ratio" ? o.interimSdLog : ""} called for; stopping before the re-estimated size is a form of peeking.`, `✗ 样本：中期标准差 (interim SD) ${o.kind === "ratio" ? o.interimSdLog : ""} 要求 ${r.reestimatedN} 个实例，实际只有 ${o.n} 个；在重估规模之前停止也是一种偷看。`)
      : plan && r.sizeReached !== null ? (r.sizeReached ? t(`✓ Sample: ${o.n} of the planned ${plan.n} instances.`, `✓ 样本：计划 ${plan.n} 个，实际 ${o.n} 个。`) : t(`✗ Sample: only ${o.n} of the planned ${plan.n} instances; the test has less power than planned, and stopping early is a form of peeking.`, `✗ 样本：计划 ${plan.n} 个，实际只有 ${o.n} 个；检验功效低于计划，提前停止也是一种偷看。`)) : null,
    power:
      r.plannedPower == null
        ? null
        : r.powerUsed == null || o.kind === "sprt" || Math.abs(r.powerUsed - r.plannedPower) < 0.005
          ? t(`Power: ${pct(r.plannedPower)} as planned.`, `功效 (power)：按计划为 ${pct(r.plannedPower)}。`) + achTail
          : t(`Power: ${pct(r.plannedPower)} planned, ${pct(r.powerUsed)} at the ${o.n} instances used (under the pilot's effect).`, `功效 (power)：计划 ${pct(r.plannedPower)}，按实际使用的 ${o.n} 个实例为 ${pct(r.powerUsed)}（在预实验的效果下）。`) + achTail,
    sensitivity: r.sensitivity
      ? r.verdict === "inconclusive"
        ? t(`Sensitivity: at ${o.kind === "sprt" ? `the planned maximum of ${plan?.n}` : `the ${o.n}`} instances the test had 80% power only for ${sensitivityPhrase(r.sensitivity, t)}, so this result does not rule out a smaller effect.`, `灵敏度 (sensitivity)：在${o.kind === "sprt" ? `计划上限 ${plan?.n} 个` : ` ${o.n} 个`}实例上，检验只对${sensitivityPhrase(r.sensitivity, t)}有 80% 功效，所以这个结果不能排除更小的效果。`)
        : t(`Sensitivity: at ${o.kind === "sprt" ? `the planned maximum of ${plan?.n}` : `the ${o.n}`} instances the test had 80% power for ${sensitivityPhrase(r.sensitivity, t)}.`, `灵敏度 (sensitivity)：在${o.kind === "sprt" ? `计划上限 ${plan?.n} 个` : ` ${o.n} 个`}实例上，检验对${sensitivityPhrase(r.sensitivity, t)}有 80% 功效。`)
      : null,
    margin:
      r.withinMargin === undefined || plan?.kind !== "ratio" || plan.margin === undefined
        ? null
        : plan.marginKind === "noninferiority"
          ? r.withinMargin
            ? t(`✓ Margin: the interval's top ×${o.kind === "ratio" ? o.hi : ""} is below ×${round(marginBounds(plan.margin).hi, 3)}, so the new method is at most ${pct(plan.margin)} worse.`, `✓ 界值 (margin)：区间上端 ×${o.kind === "ratio" ? o.hi : ""} 低于 ×${round(marginBounds(plan.margin).hi, 3)}，所以新方法至多差 ${pct(plan.margin)}。`)
            : t(`✗ Margin: the interval reaches ×${o.kind === "ratio" ? o.hi : ""}, above ×${round(marginBounds(plan.margin).hi, 3)}; a loss bigger than the margin is not ruled out.`, `✗ 界值 (margin)：区间达到 ×${o.kind === "ratio" ? o.hi : ""}，高于 ×${round(marginBounds(plan.margin).hi, 3)}；不能排除大于界值的损失。`)
          : r.withinMargin
            ? t(`✓ Margin: the whole interval lies inside ×${round(marginBounds(plan.margin).lo, 3)}–×${round(marginBounds(plan.margin).hi, 3)}, so any difference is smaller than ${pct(plan.margin)}${o.kind === "ratio" && (o.hi < 1 || o.lo > 1) ? "; the interval also excludes 1, so a difference is detected, but one too small to matter by the plan's own margin" : ""}.`, `✓ 界值 (margin)：整个区间在 ×${round(marginBounds(plan.margin).lo, 3)}–×${round(marginBounds(plan.margin).hi, 3)} 之内，所以任何差异都小于 ${pct(plan.margin)}${o.kind === "ratio" && (o.hi < 1 || o.lo > 1) ? "；区间也不含 1，所以检测到了差异，但按计划自己的界值它小到无关紧要" : ""}。`)
            : t(`✗ Margin: the interval is not inside ×${round(marginBounds(plan.margin).lo, 3)}–×${round(marginBounds(plan.margin).hi, 3)}, so a difference of ${pct(plan.margin)} or more is not ruled out.`, `✗ 界值 (margin)：区间不在 ×${round(marginBounds(plan.margin).lo, 3)}–×${round(marginBounds(plan.margin).hi, 3)} 之内，所以不能排除 ${pct(plan.margin)} 或更大的差异。`),
    test: plan ? (r.testAsPlanned ? t("✓ Test: the one planned.", "✓ 检验：与计划一致。") : t("✗ Test: not the one planned; a switched test is an exploratory result, not a confirmatory one.", "✗ 检验：与计划不同；换了检验就是探索性结果，而非验证性结果。")) : null,
    verdict:
      (r.verdict === "support"
        ? t("Outcome: supports the hypothesis", "结果：支持假设")
        : r.verdict === "against"
          ? t("Outcome: significant in the opposite direction", "结果：在相反方向上显著")
          : r.verdict === "no-effect"
            ? o.kind === "sprt"
              ? t("Outcome: the sequential test accepts no effect of the planned size", "结果：序贯检验接受“没有计划大小的效果”")
              : t("Outcome: equivalent within the margin (no difference larger than the margin)", "结果：在界值内等效 (equivalent)（没有大于界值的差异）")
            : r.verdict === "non-inferior"
              ? t("Outcome: non-inferior (not worse by more than the margin; no improvement shown)", "结果：非劣效 (non-inferior)（差距不超过界值；未显示改进）")
              : t("Outcome: inconclusive (not evidence that there is no effect; see the power)", "结果：不确定（不是没有效果的证据；看功效）")) + t(` — ${observed}.`, ` —— ${observed}。`),
  };
}

/** A read-only view of a pre-registration and its report, for shared links. */
export function PreregSummary({ prereg }: { prereg: Prereg }) {
  const { t, lang } = useT();
  const status = preregStatus(prereg);
  const rep = reportLines(prereg, t);
  return (
    <div className="mt-2 space-y-1 border border-line p-2 text-[12.5px]" data-shared-prereg={status}>
      <div className="flex flex-wrap gap-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-accent-2">{t("Pre-registration", "预注册 (Pre-registration)")}</span>
        <span className={`font-mono text-[11px] ${status === "locked" ? "text-solution" : status === "draft" ? "text-muted" : "text-warn"}`}>{statusLine(status, prereg, t, lang)}</span>
      </div>
      {PREREG_FIELDS.filter((k) => prereg[k].trim()).map((k) => (
        <p key={k} className="whitespace-pre-wrap">
          <span className="text-muted">{lang === "zh" ? LABELS[k].zh : LABELS[k].en}: </span>
          {prereg[k]}
        </p>
      ))}
      {prereg.plan && <p className="font-mono text-[11.5px] text-muted">{[planLine(prereg.plan, t), powerLine(prereg.plan, t)].filter(Boolean).join(" ")}</p>}
      {rep && <p className="font-mono text-[11.5px]">{[rep.size, rep.test, rep.power, rep.sensitivity, rep.margin, rep.verdict].filter(Boolean).join(" ")}</p>}
    </div>
  );
}

/** The pre-registration template of a notebook entry: four fields, a power calculator, a one-way lock and, once locked, the registered report. */
export function PreregPanel({ prereg, results, onChange, onResults }: { prereg: Prereg; results: string; onChange: (p: Prereg) => void; onResults: (text: string) => void }) {
  const { t, tb, lang } = useT();
  const status = preregStatus(prereg);
  const locked = !!prereg.lockedAt;
  const [kind, setKind] = useState<"sign" | "ratio" | "sprt">("sign");
  const [p1, setP1] = useState(6 / 7);
  const [maxN, setMaxN] = useState(420);
  const [wins, setWins] = useState(6);
  const [losses, setLosses] = useState(1);
  const [pilotN, setPilotN] = useState(180);
  const [meanLog, setMeanLog] = useState(-0.1);
  const [sdLog, setSdLog] = useState(0.2);
  const [marginKind, setMarginKind] = useState<"none" | MarginKind>("none");
  const [marginPct, setMarginPct] = useState(10);
  const [reestimate, setReestimate] = useState(false);
  const [cap, setCap] = useState(400);
  const [ratioPilotN, setRatioPilotN] = useState(30);
  const [sprtPilotN, setSprtPilotN] = useState(30);
  const [target, setTarget] = useState(0.8);
  const [budgetOn, setBudgetOn] = useState(false);
  const [tries, setTries] = useState(3);
  const [tryIndex, setTryIndex] = useState(1);
  const [rule, setRule] = useState<AlphaBudget["rule"]>("even");
  const [seqName, setSeqName] = useState("");
  const notebook = useNotebook((s) => s.entries);
  const [plan, setPlan] = useState<{ text: string; plan: PreregPlan | null; achieved?: AchievedPower; reestimated?: boolean } | null>(null);
  // a planned budget across tries sets this plan's α (sign and sequential plans); otherwise α = 0.05
  const nameTrim = seqName.trim().slice(0, 60);
  const budget: AlphaBudget | null = budgetOn && kind !== "ratio" ? { tries, index: Math.min(tryIndex, tries), rule, ...(nameTrim ? { name: nameTrim } : {}) } : null;
  // the same named sequence among the notebook's locked plans, with this draft added: what it has spent, and what disagrees
  const seqCheck = (() => {
    if (!budget?.name) return null;
    const lockedTries = notebook.filter((e) => e.prereg && e.prereg.plan && e.prereg.plan.kind !== "ratio" && e.prereg.plan.budget?.name === budget.name && preregStatus(e.prereg) === "locked").map((e) => ({ budget: (e.prereg!.plan as { budget?: AlphaBudget }).budget, alpha: e.prereg!.plan!.alpha }));
    const before = sequenceReport(lockedTries)[0] ?? null;
    const withDraft = sequenceReport([...lockedTries, { budget, alpha: spendAlpha(budget.tries, budget.index, budget.rule) }])[0];
    return { before, withDraft, locked: lockedTries.length };
  })();
  const alpha = budget ? spendAlpha(budget.tries, budget.index, budget.rule) : 0.05;
  const aTxt = String(round(alpha, 6));
  const compute = () => {
    // the planned power: 80% unless chosen otherwise, recorded on the plan only when it differs
    const tp = pct(target);
    const tag = target === 0.8 ? {} : { target };
    const btag = budget ? { budget } : {};
    if (kind === "sign") {
      const p = signTestPlan(wins, losses, pilotN, target, alpha);
      const pl: PreregPlan | null = p.need === null ? null : { kind: "sign", n: p.need, alpha, rescue: p.rescue, loss: p.loss, pilotN, ...tag, ...btag };
      setPlan({
        plan: pl,
        achieved: pl ? (planAchieved(pl) ?? undefined) : undefined,
        text: t(
          `Pilot ${wins} wins / ${losses} losses in ${pilotN}: a test of ${pilotN} instances has ${Math.round(100 * p.powerAtPilot)}% power; ${tp} power needs ${p.need === null ? "more than 4,000 instances (or the pilot shows no edge)" : `${p.need} instances`} (exact paired sign test, two-sided, α = ${aTxt}).`,
          `预实验 ${pilotN} 个中胜 ${wins} 负 ${losses}：${pilotN} 个实例的检验功效为 ${Math.round(100 * p.powerAtPilot)}%；${tp} 功效需要${p.need === null ? "超过 4,000 个实例（或预实验没有优势）" : ` ${p.need} 个实例`}（精确配对符号检验，双侧，α = ${aTxt}）。`,
        ) + (pl ? budgetLine(pl, t) : ""),
      });
    } else if (kind === "sprt") {
      const beta = Math.round(100 * (1 - target)) / 100;
      const b = sprtBounds(p1, alpha, beta);
      const pl: PreregPlan = { kind: "sprt", n: maxN, alpha, beta, p1, pilotN: sprtPilotN, ...btag };
      setPlan({
        plan: pl,
        achieved: planAchieved(pl) ?? undefined,
        text: t(
          `SPRT for a win share of ${round(p1, 3)} against 1/2 (α = ${aTxt}, β = ${beta}), at most ${maxN} instances: each win adds ${round(b.win, 3)} to the log-likelihood ratio and each loss ${round(b.lose, 3)}; stop for an effect at ${round(b.up, 3)} and for no effect at ${round(b.down, 3)}. Record every look in order.`,
          `SPRT，胜率 ${round(p1, 3)} 对 1/2（α = ${aTxt}，β = ${beta}），至多 ${maxN} 个实例：每次胜使对数似然比加 ${round(b.win, 3)}，每次负加 ${round(b.lose, 3)}；达到 ${round(b.up, 3)} 时因有效果而停止，达到 ${round(b.down, 3)} 时因无效果而停止。按顺序记录每次查看。`,
        ) + budgetLine(pl, t),
      });
    } else {
      // a re-estimated plan keeps the same first size and adds the interim rule to the plan and its text
      const setRatio = (x: { plan: PreregPlan; text: string }) => {
        // the cap is recorded only when it differs from the default of 400, and never below the first size
        const pl: PreregPlan = { ...(reestimate ? { ...x.plan, reestimate: true, ...(cap !== 400 ? { cap: Math.max(cap, x.plan.n) } : {}) } : x.plan), pilotN: ratioPilotN, ...tag };
        // achieved power: the same sizing from fresh pilots, with the pilot's mean and SD taken as the truth
        setPlan({ plan: pl, text: x.text + reestimateLine(pl, t), achieved: planAchieved(pl) ?? undefined, reestimated: reestimate });
      };
      const m = marginKind === "none" ? undefined : marginPct / 100;
      const capN = reestimate ? cap : 400;
      const n = ratioTestPlan(meanLog, sdLog, m, marginKind === "none" ? undefined : marginKind, capN, target);
      if (m !== undefined && marginKind !== "none") {
        const b = marginBounds(m);
        const reached = planPower({ kind: "ratio", n, alpha: 0.05, meanLog, sdLog, margin: m, marginKind })! >= target;
        setRatio({
          plan: { kind: "ratio", n, alpha: 0.05, meanLog, sdLog, margin: m, marginKind },
          text:
            marginKind === "equivalence"
              ? t(
                  `Equivalence margin ${marginPct}% (ratios ×${round(b.lo, 3)}–×${round(b.hi, 3)} count as no difference that matters); pilot mean log ratio ${meanLog}, SD ${sdLog}: ${tp} power for the whole 95% interval to land inside needs ${reached ? `${n} instances` : `more than ${capN} instances (capped at ${capN}; the pilot sits too close to or outside the margin)`} (two one-sided tests at 2.5% each, normal approximation).`,
                  `等效界值 ${marginPct}%（比率 ×${round(b.lo, 3)}–×${round(b.hi, 3)} 视为没有要紧的差异）；预实验对数比率均值 ${meanLog}，标准差 ${sdLog}：要以 ${tp} 功效让整个 95% 区间落入界值内，需要${reached ? ` ${n} 个实例` : `超过 ${capN} 个实例（上限 ${capN}；预实验离界值太近或在界值外）`}（两个各 2.5% 的单侧检验，正态近似）。`,
                )
              : t(
                  `Non-inferiority margin ${marginPct}% (the new method may be at most ×${round(b.hi, 3)} as costly); pilot mean log ratio ${meanLog}, SD ${sdLog}: ${tp} power for the 95% interval's top to stay below ×${round(b.hi, 3)} needs ${reached ? `${n} instances` : `more than ${capN} instances (capped at ${capN})`} (one-sided at 2.5%, normal approximation).`,
                  `非劣效界值 ${marginPct}%（新方法的代价至多为 ×${round(b.hi, 3)}）；预实验对数比率均值 ${meanLog}，标准差 ${sdLog}：要以 ${tp} 功效让 95% 区间上端低于 ×${round(b.hi, 3)}，需要${reached ? ` ${n} 个实例` : `超过 ${capN} 个实例（上限 ${capN}）`}（单侧 2.5%，正态近似）。`,
                ),
        });
        return;
      }
      setRatio({
        plan: { kind: "ratio", n, alpha: 0.05, meanLog, sdLog },
        text: t(
          `Pilot mean log ratio ${meanLog}, SD ${sdLog}: ${tp} power needs ${n} instances (normal approximation, two-sided, α = 0.05${n >= capN ? `; capped at ${capN}` : ""}).`,
          `预实验对数比率均值 ${meanLog}，标准差 ${sdLog}：${tp} 功效需要 ${n} 个实例（正态近似，双侧，α = 0.05${n >= capN ? `；上限 ${capN}` : ""}）。`,
        ),
      });
    }
  };
  const numClass = "w-20 border border-line bg-bg px-1 py-0.5 font-mono text-[12px] text-fg";
  // achieved power of the stored plan, when it records its pilot's size (cached per plan)
  const lockedAchieved = useMemo(() => (prereg.plan ? planAchieved(prereg.plan) : null), [prereg.plan]);
  return (
    <section className="space-y-2 border border-line p-3" data-prereg={status}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-accent-2">{t("Pre-registration", "预注册 (Pre-registration)")}</span>
        <span className={`font-mono text-[11px] ${status === "locked" ? "text-solution" : status === "draft" ? "text-muted" : "text-warn"}`} data-prereg-status={status}>
          {statusLine(status, prereg, t, lang)}
        </span>
      </div>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {PREREG_FIELDS.map((k) => (
          <label key={k} className="flex flex-col gap-1">
            <span className="font-mono text-[11px] uppercase tracking-wider text-muted">{lang === "zh" ? `${LABELS[k].zh} (${LABELS[k].en})` : LABELS[k].en}</span>
            <textarea className="min-h-16 border border-line bg-bg p-2 font-mono text-[12.5px] text-fg read-only:opacity-80" placeholder={tb(LABELS[k].hint)} value={prereg[k]} readOnly={locked} onChange={(e) => onChange({ ...prereg, [k]: e.target.value })} />
          </label>
        ))}
      </div>
      {!locked && (
        <div className="space-y-1 border-t border-line pt-2" data-prereg-calc>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
            <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Sample size", "样本量")}</span>
            <select className={`${selectClass} max-w-full`} value={kind} onChange={(e) => setKind(e.target.value as "sign" | "ratio" | "sprt")} aria-label={t("Power calculation", "功效计算")}>
              <option value="sign">{t("sign test from pilot wins and losses", "由预实验胜负做符号检验")}</option>
              <option value="ratio">{t("mean log ratio from pilot mean and SD", "由预实验均值和标准差做对数比率检验")}</option>
              <option value="sprt">{t("sequential sign test (SPRT)", "序贯符号检验 (SPRT)")}</option>
            </select>
            {kind === "sprt" ? (
              <>
                <label className="flex items-center gap-1">p₁<input type="number" step={0.01} min={0.51} max={0.99} className={numClass} value={round(p1, 4)} onChange={(e) => setP1(Math.min(0.99, Math.max(0.51, Number(e.target.value))))} aria-label={t("Planned win share", "计划胜率")} /></label>
                <label className="flex items-center gap-1">{t("at most", "至多")}<input type="number" min={1} className={numClass} value={maxN} onChange={(e) => setMaxN(Math.max(1, Number(e.target.value)))} aria-label={t("Most instances", "最多实例数")} /></label>
                <label className="flex items-center gap-1">{t("pilot of", "预实验")}<input type="number" min={5} max={400} className={numClass} value={sprtPilotN} onChange={(e) => setSprtPilotN(Math.min(400, Math.max(5, Math.round(Number(e.target.value)))))} aria-label={t("Pilot decisive instances", "预实验分出胜负的实例数")} /></label>
              </>
            ) : kind === "sign" ? (
              <>
                <label className="flex items-center gap-1">{t("wins", "胜")}<input type="number" min={0} className={numClass} value={wins} onChange={(e) => setWins(Math.max(0, Number(e.target.value)))} aria-label={t("Pilot wins", "预实验胜")} /></label>
                <label className="flex items-center gap-1">{t("losses", "负")}<input type="number" min={0} className={numClass} value={losses} onChange={(e) => setLosses(Math.max(0, Number(e.target.value)))} aria-label={t("Pilot losses", "预实验负")} /></label>
                <label className="flex items-center gap-1">{t("of", "共")}<input type="number" min={1} className={numClass} value={pilotN} onChange={(e) => setPilotN(Math.max(1, Number(e.target.value)))} aria-label={t("Pilot instances", "预实验实例数")} /></label>
              </>
            ) : (
              <>
                <label className="flex items-center gap-1">{t("mean", "均值")}<input type="number" step={0.01} className={numClass} value={meanLog} onChange={(e) => setMeanLog(Number(e.target.value))} aria-label={t("Pilot mean log ratio", "预实验对数比率均值")} /></label>
                <label className="flex items-center gap-1">SD<input type="number" step={0.01} min={0} className={numClass} value={sdLog} onChange={(e) => setSdLog(Math.max(0, Number(e.target.value)))} aria-label={t("Pilot SD", "预实验标准差")} /></label>
                <label className="flex items-center gap-1">{t("of", "共")}<input type="number" min={5} max={400} className={numClass} value={ratioPilotN} onChange={(e) => setRatioPilotN(Math.min(400, Math.max(5, Math.round(Number(e.target.value)))))} aria-label={t("Pilot instances", "预实验实例数")} /></label>
                <select className={`${selectClass} min-w-0 max-w-full`} value={marginKind} onChange={(e) => setMarginKind(e.target.value as "none" | MarginKind)} aria-label={t("Margin", "界值")}>
                  <option value="none">{t("no margin: show a difference", "无界值：显示差异 (no margin)")}</option>
                  <option value="equivalence">{t("equivalence margin", "等效界值 (equivalence margin)")}</option>
                  <option value="noninferiority">{t("non-inferiority margin", "非劣效界值 (non-inferiority margin)")}</option>
                </select>
                {marginKind !== "none" && (
                  <label className="flex items-center gap-1">
                    ±<input type="number" min={1} max={100} className={numClass} value={marginPct} onChange={(e) => setMarginPct(Math.min(100, Math.max(1, Number(e.target.value))))} aria-label={t("Margin percent", "界值百分比")} />%
                  </label>
                )}
                <label className="flex items-center gap-1">
                  <input type="checkbox" checked={reestimate} onChange={(e) => setReestimate(e.target.checked)} />
                  {t("re-estimate the SD halfway", "中途重估标准差 (re-estimation)")}
                </label>
                {reestimate && (
                  <label className="flex items-center gap-1">
                    {t("at most", "至多")}
                    <input type="number" min={10} max={400} className={numClass} value={cap} onChange={(e) => setCap(Math.min(400, Math.max(10, Math.round(Number(e.target.value)))))} aria-label={t("Re-estimation cap", "重估上限")} />
                  </label>
                )}
              </>
            )}
            <label className="flex items-center gap-1">
              {t("power", "功效")}
              <select className={selectClass} value={target} onChange={(e) => setTarget(Number(e.target.value))} aria-label={t("Planned power", "计划功效")}>
                {PLANNED_TARGETS.map((x) => (
                  <option key={x} value={x}>
                    {pct(x)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1">
              <input type="checkbox" checked={budgetOn} onChange={(e) => setBudgetOn(e.target.checked)} aria-label={t("Part of a planned sequence of tries", "属于计划中的一系列尝试")} />
              {t("one of several planned tries", "计划中多次尝试之一")}
            </label>
            {budgetOn && (
              <span className="flex flex-wrap items-center gap-1" data-prereg-budget={kind === "ratio" ? "ratio" : `${tries}|${Math.min(tryIndex, tries)}|${rule}|${aTxt}`}>
                <label className="flex items-center gap-1">
                  {t("tries", "尝试次数")}
                  <input type="number" min={2} max={20} className="w-14 border border-line bg-bg px-1 py-0.5 font-mono text-[12px] text-fg" value={tries} onChange={(e) => setTries(Math.max(2, Math.min(20, Math.round(Number(e.target.value)) || 2)))} aria-label={t("Planned tries", "计划尝试次数")} />
                </label>
                <label className="flex items-center gap-1">
                  {t("this is try", "这是第几次")}
                  <input type="number" min={1} max={tries} className="w-14 border border-line bg-bg px-1 py-0.5 font-mono text-[12px] text-fg" value={Math.min(tryIndex, tries)} onChange={(e) => setTryIndex(Math.max(1, Math.round(Number(e.target.value)) || 1))} aria-label={t("This try", "本次尝试")} />
                </label>
                <select className={selectClass} value={rule} onChange={(e) => setRule(e.target.value as AlphaBudget["rule"])} aria-label={t("Spending rule", "分配规则")}>
                  <option value="even">{t("even shares", "平均分配")}</option>
                  <option value="front">{t("front-loaded (halving)", "前重（逐次减半）")}</option>
                </select>
                <label className="flex items-center gap-1">
                  {t("sequence", "序列名")}
                  <input type="text" maxLength={60} className="w-32 border border-line bg-bg px-1 py-0.5 font-mono text-[12px] text-fg" value={seqName} onChange={(e) => setSeqName(e.target.value)} placeholder={t("optional name", "可选名称")} aria-label={t("Sequence name", "序列名称")} />
                </label>
                <span className="font-mono text-[11px] text-muted">
                  {kind === "ratio"
                    ? t("(interval plans keep α = 0.05)", "（区间计划保持 α = 0.05）")
                    : t(`α = ${aTxt} of 5%; ${round(100 * budgetRemaining(budget!), 3)}% left for later tries`, `α = ${aTxt}（共 5%）；留给之后尝试 ${round(100 * budgetRemaining(budget!), 3)}%`)}
                </span>
                {seqCheck && (() => {
                  const w = seqCheck.withDraft;
                  const bad = w.problems;
                  const name = budget!.name!;
                  const ruleName = (r: AlphaBudget["rule"]) => (r === "even" ? t("even shares", "平均分配") : t("front-loaded", "前重"));
                  const msgs = bad.map((pb) =>
                    pb === "tries"
                      ? t(`its locked tries plan ${seqCheck.before?.tries} tries, not ${budget!.tries}`, `已锁定的尝试计划 ${seqCheck.before?.tries} 次，而不是 ${budget!.tries} 次`)
                      : pb === "rule"
                        ? t(`its locked tries use ${seqCheck.before ? ruleName(seqCheck.before.rule) : ""}`, `已锁定的尝试使用${seqCheck.before ? ruleName(seqCheck.before.rule) : ""}`)
                        : pb === "repeat"
                          ? t(`try ${budget!.index} is already locked`, `第 ${budget!.index} 次尝试已锁定`)
                          : t("this would spend more than the whole 5%", "这会花掉超过全部 5%"),
                  );
                  return (
                    <span className={`w-full font-mono text-[11px] ${bad.length ? "text-warn" : "text-muted"}`} data-prereg-sequence={`${seqCheck.locked}|${round(100 * w.spent, 3)}|${bad.join(",")}`}>
                      {seqCheck.before
                        ? t(`"${name}": ${seqCheck.locked} locked tr${seqCheck.locked === 1 ? "y" : "ies"} (${seqCheck.before.indexes.join(", ")}) spent ${round(100 * seqCheck.before.spent, 3)}%; with this one, ${round(100 * w.spent, 3)}%.`, `“${name}”：${seqCheck.locked} 次已锁定的尝试（${seqCheck.before.indexes.join("、")}）花掉 ${round(100 * seqCheck.before.spent, 3)}%；加上这一次为 ${round(100 * w.spent, 3)}%。`)
                        : t(`"${name}": no locked try yet; this would be its first.`, `“${name}”：还没有已锁定的尝试；这将是第一次。`)}
                      {bad.length > 0 && t(` Check the plan: ${msgs.join("; ")}.`, ` 请检查计划：${msgs.join("；")}。`)}
                    </span>
                  );
                })()}
              </span>
            )}
            <button className={buttonClass} onClick={compute} disabled={kind === "sign" && wins + losses > pilotN}>
              {t("Compute", "计算")}
            </button>
          </div>
          {plan && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono text-muted" data-prereg-plan>{plan.text}</span>
              {plan.achieved && plan.plan && (
                <span className="w-full font-mono text-muted" data-prereg-achieved={achievedAttr(plan.achieved)}>
                  {achievedSentence(plan.plan.kind, plan.achieved, !!plan.reestimated, t)}
                </span>
              )}
              {plan.achieved && plan.plan && <AchievedTools key={JSON.stringify(plan.plan)} plan={plan.plan} />}
              <button className={buttonClass} onClick={() => onChange({ ...prereg, sampleSize: prereg.sampleSize ? `${prereg.sampleSize}\n${plan.text}` : plan.text, plan: plan.plan ?? undefined })}>
                {t("↓ Use this size", "↓ 使用这个样本量")}
              </button>
            </div>
          )}
          <p className="text-xs text-muted">{t(`Defaults: the meta lab's pre-registered selection test (6 wins, 1 loss in 180), which had ${round(100 * signTestPlan(6, 1, 180).powerAtPilot, 0)}% power.`, `默认值：元推理实验室的预注册选择检验（180 个中胜 6 负 1），其功效为 ${round(100 * signTestPlan(6, 1, 180).powerAtPilot, 0)}%。`)}</p>
        </div>
      )}
      {prereg.plan && (
        <p className="font-mono text-[11.5px] text-muted" data-prereg-structured={`${prereg.plan.kind}|${prereg.plan.n}`} data-planned-power={planPower(prereg.plan) === null ? "" : Math.round(100 * planPower(prereg.plan)!)}>
          {[planLine(prereg.plan, t), powerLine(prereg.plan, t)].filter(Boolean).join(" ")}
          {lockedAchieved && (
            <span className="block" data-locked-achieved={achievedAttr(lockedAchieved)}>
              {achievedSentence(prereg.plan.kind, lockedAchieved, prereg.plan.kind === "ratio" && !!prereg.plan.reestimate, t)}
            </span>
          )}
        </p>
      )}
      {locked && <ReportEditor prereg={prereg} onChange={onChange} onResults={onResults} />}
      {!locked && (
        <div className="flex flex-wrap items-center gap-2">
          <button className={buttonClass} onClick={() => onChange(lockPrereg(prereg, results))} disabled={!preregComplete(prereg)}>
            🔒 {t("Lock the pre-registration", "锁定预注册")}
          </button>
          <span className="text-xs text-muted">
            {!preregComplete(prereg)
              ? t("Fill all four fields to lock. Locking cannot be undone; to change the plan, start a new entry.", "填写全部四项后才能锁定。锁定不可撤销；要改计划，请新建条目。")
              : results.trim()
                ? t("This entry already has results, so locking will record it as written after the results.", "这个条目已经有结果，所以锁定会被记录为写于结果之后。")
                : t("Locking cannot be undone; to change the plan, start a new entry. The Results field opens once it is locked.", "锁定不可撤销；要改计划，请新建条目。锁定后结果栏才会开放。")}
          </span>
        </div>
      )}
    </section>
  );
}

/** The registered report: enter what happened (or fill it from a saved experiment), and the plan is checked against it. */
function ReportEditor({ prereg, onChange, onResults }: { prereg: Prereg; onChange: (p: Prereg) => void; onResults: (text: string) => void }) {
  const { t } = useT();
  const entries = useNotebook((s) => s.entries);
  const kind = prereg.outcome?.kind ?? prereg.plan?.kind ?? "sign";
  const blank = (k: PreregOutcome["kind"], n: number): PreregOutcome => (k === "sign" ? { kind: "sign", wins: 0, losses: 0, n } : k === "ratio" ? { kind: "ratio", ratio: 1, lo: 1, hi: 1, n } : { kind: "sprt", looks: "", n: 0 });
  const o: PreregOutcome = prereg.outcome ?? blank(kind, prereg.plan?.n ?? 0);
  const set = (patch: Partial<Record<string, number | string>>) => onChange({ ...prereg, outcome: { ...o, ...patch } as PreregOutcome });
  const sources = entries.filter((e) => outcomeFromRows(e.resultRows, kind) !== null);
  const [source, setSource] = useState("");
  const rep = reportLines(prereg, t);
  const r = registeredReport(prereg);
  const numClass = "w-20 border border-line bg-bg px-1 py-0.5 font-mono text-[12px] text-fg";
  const num = (key: string, label: string, zh: string, step = 1) => (
    <label className="flex items-center gap-1">
      {t(label, zh)}
      <input type="number" step={step} className={numClass} value={(o as unknown as Record<string, number | undefined>)[key] ?? ""} onChange={(e) => set({ [key]: Number(e.target.value) })} aria-label={t(`Outcome ${label}`, `结果${zh}`)} />
    </label>
  );
  return (
    <div className="space-y-1 border-t border-line pt-2" data-prereg-report={r?.verdict ?? "empty"}>
      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
        <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Registered report", "注册报告 (registered report)")}</span>
        <select className={`${selectClass} max-w-full`} value={kind} onChange={(e) => onChange({ ...prereg, outcome: blank(e.target.value as PreregOutcome["kind"], o.n) })} aria-label={t("Outcome kind", "结果类型")}>
          <option value="sign">{t("sign test counts", "符号检验计数")}</option>
          <option value="ratio">{t("ratio and 95% interval", "比率及 95% 区间")}</option>
          <option value="sprt">{t("recorded looks (sequential)", "记录的查看（序贯）")}</option>
        </select>
        {o.kind === "sign" ? (
          <>
            {num("wins", "wins", "胜")}
            {num("losses", "losses", "负")}
            {num("n", "n", "实例数 n")}
          </>
        ) : o.kind === "ratio" ? (
          <>
            {num("ratio", "ratio", "比率", 0.001)}
            {num("lo", "lo", "下限", 0.001)}
            {num("hi", "hi", "上限", 0.001)}
            {num("n", "n", "实例数 n")}
            {prereg.plan?.kind === "ratio" && prereg.plan.reestimate && num("interimSdLog", "interim SD", "中期标准差 (interim SD)", 0.001)}
          </>
        ) : (
          <label className="flex min-w-0 max-w-full flex-1 items-center gap-1">
            {t("looks", "查看")}
            <input
              className="min-w-0 flex-1 border border-line bg-bg px-1 py-0.5 font-mono text-[12px] text-fg"
              value={o.looks}
              placeholder="+ + - 0 + …"
              onChange={(e) => set({ looks: e.target.value, n: parseLooks(e.target.value)?.length ?? 0 })}
              aria-label={t("Outcome looks", "结果查看")}
            />
          </label>
        )}
      </div>
      {o.kind === "sprt" && o.looks && !parseLooks(o.looks) && <p className="text-xs text-warn">{t("Use only +, - and 0 (spaces and commas are ignored).", "只能用 +、- 和 0（空格和逗号会被忽略）。")}</p>}
      {sources.length > 0 && (
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]" data-report-sources={sources.length}>
          <span className="text-muted">{t("or fill it from a saved experiment:", "或从保存的实验填入：")}</span>
          <select className={`${selectClass} min-w-0 max-w-full`} value={source} onChange={(e) => setSource(e.target.value)} aria-label={t("Saved experiment for the outcome", "提供结果的已保存实验")}>
            <option value="">{t("— choose —", "— 选择 —")}</option>
            {sources.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
          <button
            className={buttonClass}
            disabled={!source}
            onClick={() => {
              const e = entries.find((x) => x.id === source);
              const filled = e && outcomeFromRows(e.resultRows, kind);
              if (filled) onChange({ ...prereg, outcome: filled });
            }}
          >
            {t("↓ Fill", "↓ 填入")}
          </button>
        </div>
      )}
      {!prereg.plan && <p className="text-xs text-muted">{t("No structured plan was locked (the calculator's line was not used), so the sample size and test cannot be checked automatically; compare them with the text above by hand.", "没有锁定结构化计划（没有使用计算器的那一行），所以无法自动检查样本量和检验；请与上面的文字逐一对照。")}</p>}
      {rep && (
        <div className="space-y-0.5 font-mono text-[11.5px]">
          {rep.size && <p className={r!.sizeReached ? "text-solution" : "text-warn"} data-report-size={String(r!.sizeReached)}>{rep.size}</p>}
          {rep.test && <p className={r!.testAsPlanned ? "text-solution" : "text-warn"} data-report-test={String(r!.testAsPlanned)}>{rep.test}</p>}
          {rep.power && <p className="text-muted" data-report-power={`${Math.round(100 * r!.plannedPower!)}|${r!.powerUsed == null ? "" : Math.round(100 * r!.powerUsed)}`}>{rep.power}</p>}
          {rep.sensitivity && <p className="text-muted" data-report-sensitivity={r!.verdict === "inconclusive" ? "limits" : "info"}>{rep.sensitivity}</p>}
          {rep.margin && <p className={r!.withinMargin ? "text-solution" : "text-warn"} data-report-margin={String(r!.withinMargin)}>{rep.margin}</p>}
          <p data-report-verdict={r!.verdict}>{rep.verdict}</p>
          <button className={buttonClass} onClick={() => onResults([rep.size, rep.test, rep.power, rep.sensitivity, rep.margin, rep.verdict].filter(Boolean).join("\n"))}>
            {t("↓ Write the report into Results", "↓ 把报告写入结果")}
          </button>
        </div>
      )}
    </div>
  );
}
