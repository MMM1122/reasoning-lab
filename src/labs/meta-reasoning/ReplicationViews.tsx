"use client";
import Link from "next/link";
import { useT } from "@/hooks/useT";
import { SaveToNotebook } from "@/components/learning/SaveToNotebook";
import { BOTTOM_LOOK_BUDGETS, FIXED_RULE_TEST, SIZE_LOOK_BUDGETS, LOWTAIL_TEST, LOWTAIL_DEFER, LOWTAIL_PLANNED, LOWTAIL_TEST_BUDGET, SIZE10_TEST, SIZE10_PLANNED, SIZE10_TEST_BUDGET, DEFER_LOOK_TEST, type SizeLookRow, type SizeLookReport, SIZE_LOOK_TEST, SIZE_TEST, SIZE_TEST_BUDGET, THREEWAY_BUDGET, THREEWAY_TEST, THREEWAY2_BUDGET, THREEWAY2_TEST, THREEWAY325_BUDGET, THREEWAY325_TEST, AWARE_TEST, type AwareRow, type AwareReport, type ThreeWayReport, cellCounts, type CellLook, type CellRow, CURVE_TEST, ESTIMATE_TEST, IMPROVED_CURVE_TEST, IMPROVED3_TEST, IMPROVED4_BUDGET, IMPROVED4_TEST, IMPROVED2_BUDGET, IMPROVED2_TEST, IMPROVED_TEST, FIFTH_TEST, SEQUENTIAL_START, TRY2_BUDGET, TRY2_TEST, TRY3_TEST, TRY3_THRESHOLD, signTestP, type BoundaryReport, type VariantReport, type BudgetTryReport, type MemberId, type PreregisteredReport, type SelectionDisagreement, type SequentialReplication } from "@/lib/algorithms/portfolio";
import { budgetRemaining, emptyPrereg, sequenceHolm, spendAlpha, type AlphaBudget } from "@/lib/persistence/prereg";
import { holmAdjust, seedsForPower, signTestPower } from "@/lib/statistics/power";
import { round, wilson } from "@/lib/statistics/stats";
import { runsTest } from "@/lib/statistics/runs";
import { patternBounds, type GapPattern, type PatternBound, gapBound, heterogeneity, pearsonChi2, POWER_GAPS, POWER_SIMS, type GapBound, type Heterogeneity, type HomogeneityPowerRow } from "@/lib/statistics/heterogeneity";
import { SEED_LEDGER, ledgerClashes, ledgerTotals, type LedgerEntry, type LedgerKind } from "@/data/seedLedger";
import { FIXED_BYFF, SIZE_RULES, SIZE_TESTS, BOTTOM_LOOK_ROWS, FITTED_LOOK_ROWS, FITTED_TRAIN_CELLS, LOWTAIL_BYFF, type DeferSetData, LOWTAIL_ROWS, SIZE_FF_COUNTS, type SizeLookRowData, DEFER_LOOK_ROWS, SIZE7_META, SIZE7_ROWS, SIZE10_META, SIZE10_ROWS, SIZE_LOOK_ROWS, AWARE_ROWS, CURVE_FF7, CURVE_ROWS, IMPROVED_CURVE_ROWS, IMPROVED_TESTS, SELECTION_TESTS, VARIANT_TESTS } from "@/data/findings";
import { download } from "@/lib/persistence/download";
import { nextReplication, sequenceBudget, shrinkEvidence, shrinkSweep, sprtCapCurve, sprtStopEstimate, stopEstimateCheck, stopEstimateCurve } from "@/lib/statistics/achieved";
import { RateChart } from "@/labs/planning/PlanTestResults";

/**
 * The meta lab's replication results, kept apart from the panel so they can be rendered on their own (and checked in
 * Chinese): the run of the saved replication, and the comparison of a fixed and a sequential next replication.
 */
type PreregOutcome = "clear" | "direction" | "reversed";

const pct1 = (x: number) => `${round(100 * x, 1)}%`;
const pm = (x: { mean: number; half: number } | null) => (x === null ? "—" : `${x.mean > 0 ? "+" : ""}${round(x.mean, 1)} ± ${Number.isFinite(x.half) ? round(x.half, 1) : "∞"}`);

/** Both pre-registered tests at budget 250 pooled: the evidence the replication was planned from. */
const prePooled = SELECTION_TESTS.filter((x) => x.id === "prereg" || x.id === "powered").reduce((a, x) => ({ rescued: a.rescued + x.rescued, lost: a.lost + x.lost }), { rescued: 0, lost: 0 });
const pooledSeeds = 180 + 420;

/** A pre-registered selection test as a notebook entry: wins/losses/n feed a sign-test report, looks a sequential one. */
export function selectionOutcome(r: PreregisteredReport, name: string) {
  return {
    name,
    module: "meta-reasoning",
    configuration: { testSeeds: r.testSeeds, trainSeeds: r.trainSeeds, rule: r.rule },
    results: `Rule-only ${r.selOnly}, prior-only ${r.priorOnly} of ${r.instances} instances; sign test p = ${round(signTestP(r.selOnly, r.priorOnly), 4)}.`,
    resultRows: [{ test: name, wins: r.selOnly, losses: r.priorOnly, n: r.instances, looks: r.outcomes.map((x) => (x === 1 ? "+" : x === -1 ? "-" : "0")).join("") }],
  };
}

export function ReplicationResult({ report: r, prediction }: { report: PreregisteredReport; prediction: PreregOutcome }) {
  const { t } = useT();
  const pv = signTestP(r.selOnly, r.priorOnly);
  const outcome: PreregOutcome = r.selOnly > r.priorOnly && pv < 0.05 ? "clear" : r.selOnly > r.priorOnly ? "direction" : "reversed";
  const d = r.selOnly + r.priorOnly;
  const share = d ? r.selOnly / d : 0.5;
  const poolShare = prePooled.rescued / (prePooled.rescued + prePooled.lost);
  const sweep = shrinkSweep({ id: "pool", rescued: prePooled.rescued, lost: prePooled.lost, seeds: pooledSeeds }, [600]);
  const near = sweep.reduce((b, x) => (Math.abs(x.share - share) < Math.abs(b.share - share) ? x : b), sweep[0]);
  const all = SELECTION_TESTS.filter((x) => x.id === "prereg" || x.id === "powered").reduce((a, x) => ({ rescued: a.rescued + x.rescued, lost: a.lost + x.lost }), { rescued: r.selOnly, lost: r.priorOnly });
  const verdict =
    outcome === "clear"
      ? t("By the decision rule locked in the plan, the replication supports the effect.", "按计划中锁定的决策规则，复现支持这个效应。")
      : t(
          "By the decision rule locked in the plan, the replication failed: p had to be below 0.05 on these 600 seeds, with no extra seeds and no second look, and a near miss is still a miss.",
          "按计划中锁定的决策规则，复现失败：p 必须在这 600 个种子上低于 0.05，不加种子、不看第二次，差一点仍然是没有达到。",
        );
  return (
    <div className="space-y-1" data-select-replication-result>
      <p className={outcome === prediction ? "text-solution" : "text-warn"} data-select-replication-verdict={outcome} data-only={`${r.selOnly}/${r.priorOnly}`} data-p={round(pv, 4)} data-near={near.a}>
        {t(
          `On seeds 781–1380 the fixed rule solves ${r.selOnly} instances the prior's first choice misses and misses ${r.priorOnly} it solves (sign test p = ${round(pv, 4)}), out of ${r.rescuable} that some member solves and the prior's choice does not; spend changes by ${pm(r.diff)} per instance.${outcome === prediction ? " — as you predicted." : " — not what you predicted."} `,
          `在种子 781–1380 上，固定的规则解出 ${r.selOnly} 个先验第一选择解不出的实例，丢掉 ${r.priorOnly} 个它能解出的（符号检验 p = ${round(pv, 4)}），而某个成员能解、先验选择解不出的实例共有 ${r.rescuable} 个；每实例花费变化 ${pm(r.diff)}。${outcome === prediction ? "——与你的预测一致。" : "——与你的预测不同。"}`,
        )}
        {verdict}
      </p>
      <p className="text-xs text-muted" data-select-replication-share={`${round(share, 3)}|${round(poolShare, 3)}|${near.a}`}>
        {t(
          `The rescue share is ${round(share, 3)}, ${share < poolShare ? "below" : "at or above"} the pooled ${round(poolShare, 3)} the plan was sized from and closest to the pool shrunk with a = ${near.a} (${round(near.share, 3)}), under which a 600-seed replication has ${round(100 * near.powerAt[0], 1)}% power.${share < poolShare ? " The guard above was right to warn: the powered test's clear result was probably partly luck." : ""} Adding this test to the pool (${all.rescued} rescues, ${all.lost} losses in 1,200 seeds, p = ${round(signTestP(all.rescued, all.lost), 5)}) describes the evidence but is not a test anyone registered, so it cannot turn the failed replication into a success. One result at p = ${round(pv, 3)} neither shows the effect is absent nor that it is as large as first measured.`,
          `挽救比例为 ${round(share, 3)}，${share < poolShare ? "低于" : "不低于"}计划所依据的合并比例 ${round(poolShare, 3)}，最接近以 a = ${near.a} 收缩的合并（${round(near.share, 3)}），在那种情况下 600 个种子的复现功效为 ${round(100 * near.powerAt[0], 1)}%。${share < poolShare ? "上面的防范提醒是对的：足够功效检验的明确结果很可能部分来自运气。" : ""}把这次检验加入合并（1,200 个种子中挽救 ${all.rescued}、丢 ${all.lost}，p = ${round(signTestP(all.rescued, all.lost), 5)}）可以描述证据，但这不是任何人注册过的检验，所以不能把失败的复现变成成功。一个 p = ${round(pv, 3)} 的结果既不说明效应不存在，也不说明它像最初测到的那么大。`,
        )}
      </p>
      <SaveToNotebook
        label={t("Save the replication's outcome to the notebook (it can fill the registered report)", "把复现结果保存到笔记本（可用于填写注册报告）")}
        build={() => ({
          ...selectionOutcome(r, "replication"),
          name: "Replication · selection test, seeds 781–1380",
          configuration: { test: "selectreplication", testSeeds: r.testSeeds, trainSeeds: r.trainSeeds, rule: r.rule },
        })}
      />
    </div>
  );
}

/** All three pre-registered tower tests pooled: the evidence the next replication is planned from. */
const three = SELECTION_TESTS.filter((x) => x.id === "prereg" || x.id === "powered" || x.id === "replication");
export const ALL_THREE = { id: "all", rescued: three.reduce((s2, x) => s2 + x.rescued, 0), lost: three.reduce((s2, x) => s2 + x.lost, 0), seeds: 180 + 420 + 600 };

export function NextReplicationView({ a, prediction }: { a: number; prediction: "half" | "most" | "more" }) {
  const { t } = useT();
  const ev = ALL_THREE;
  const nr = nextReplication(ev, a);
  if (!nr) return <p className="text-xs text-warn" data-select-next-result="none">{t("At this shrinkage no fixed test up to 4,000 seeds reaches 80% power.", "在这个收缩强度下，4,000 个种子以内的固定检验都达不到 80% 功效。")}</p>;
  const sh = nr.truths[0];
  const ratio = sh.sprtSeeds / nr.n!;
  const got: "half" | "most" | "more" = ratio <= 0.5 ? "half" : ratio <= 1 ? "most" : "more";
  const name = (id: string) => (id === "shrunk" ? t(`shrunken share (a = ${nr.a})`, `收缩后的比例（a = ${nr.a}）`) : id === "pooled" ? t("the three tests as they stand", "三次检验的原样") : t("no effect", "无效应"));
  const pct = (x: number) => `${round(100 * x, 1)}%`;
  return (
    <div className="space-y-1" data-select-next-result={`${nr.n}|${nr.maxDecisive}|${nr.truths.map((x) => `${x.id}:${round(100 * x.fixedPass, 1)}:${round(100 * x.sprt.effect, 1)}:${Math.round(x.sprtSeeds)}`).join("|")}`}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Fixed and sequential replications under three truths", "三种真值下的固定与序贯复现")}>
        <table className="font-mono text-[11px] text-muted">
          <thead>
            <tr>
              <th className="pr-3 text-left font-normal">{t("truth", "真值")}</th>
              <th className="pr-3 text-right font-normal">{t("rescue share", "挽救比例")}</th>
              <th className="pr-3 text-right font-normal">{t(`fixed (${nr.n} seeds) passes`, `固定（${nr.n} 个种子）通过`)}</th>
              <th className="pr-3 text-right font-normal">{t("SPRT passes", "SPRT 通过")}</th>
              <th className="pr-3 text-right font-normal">{t("SPRT stops for none", "SPRT 停于无效应")}</th>
              <th className="pr-3 text-right font-normal">{t("SPRT undecided", "SPRT 未决定")}</th>
              <th className="text-right font-normal">{t("SPRT expected seeds", "SPRT 预期种子")}</th>
            </tr>
          </thead>
          <tbody>
            {nr.truths.map((x) => (
              <tr key={x.id} data-next-row={x.id}>
                <td className="pr-3">{name(x.id)}</td>
                <td className="pr-3 text-right">{round(x.share, 3)}</td>
                <td className="pr-3 text-right">{pct(x.fixedPass)}</td>
                <td className="pr-3 text-right">{pct(x.sprt.effect)}</td>
                <td className="pr-3 text-right">{pct(x.sprt.none)}</td>
                <td className="pr-3 text-right">{pct(x.sprt.undecided)}</td>
                <td className="text-right">{Math.round(x.sprtSeeds)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={got === prediction ? "text-xs text-solution" : "text-xs text-warn"}>
        {t(
          `Under the shrunken share the fixed test needs ${nr.n} seeds for ${pct(sh.fixedPass)} power; the sequential test, capped at ${nr.maxDecisive} disagreements, passes ${pct(sh.sprt.effect)} of the time and runs ${Math.round(sh.sprtSeeds)} seeds on average (${round(100 * ratio, 0)}% of the fixed test).${got === prediction ? " — as you predicted." : " — not what you predicted."} The saving is real but has a price: ${pct(sh.sprt.undecided)} of sequential replications reach the cap undecided, which the plan must count as failures, and with no effect the sequential test passes ${pct(nr.truths[2].sprt.effect)} of the time against the fixed test's ${pct(nr.truths[2].fixedPass)} (Wald's bounds aim at 5% one way; the fixed two-sided test spends half its 5% on each direction). Whether ${nr.n} seeds or a chance of stopping near ${Math.round(sh.sprtSeeds)} is the better plan depends on what a seed costs, not on these numbers alone. The sequential plan can be saved and locked before it runs.`,
          `在收缩后的比例下，固定检验需要 ${nr.n} 个种子才有 ${pct(sh.fixedPass)} 的功效；上限为 ${nr.maxDecisive} 次分歧的序贯检验有 ${pct(sh.sprt.effect)} 的时候通过，平均运行 ${Math.round(sh.sprtSeeds)} 个种子（固定检验的 ${round(100 * ratio, 0)}%）。${got === prediction ? "——与你的预测一致。" : "——与你的预测不同。"}节省是真实的，但有代价：${pct(sh.sprt.undecided)} 的序贯复现到达上限仍未决定，计划必须把它们算作失败；在无效应时，序贯检验有 ${pct(nr.truths[2].sprt.effect)} 的时候通过，而固定检验为 ${pct(nr.truths[2].fixedPass)}（Wald 的界值针对单方向 5%；固定的双侧检验在每个方向上各用一半的 5%）。${nr.n} 个种子与有机会在 ${Math.round(sh.sprtSeeds)} 附近停止，哪个计划更好取决于一个种子的代价，而不只是这些数字。序贯计划可以在运行之前保存并锁定。`,
        )}
      </p>
      {(() => {
        const curve = sprtCapCurve(ev, a)!;
        const idx = curve.map((_, i) => i);
        const at = curve.findIndex((x) => x.cap === nr.maxDecisive);
        const first80 = curve.find((x) => x.power >= 0.8);
        const tip = (i: number) =>
          t(
            `cap ${curve[i].cap} disagreements: passes ${pct(curve[i].power)} if the shrunken share is true (undecided ${pct(curve[i].undecided)}), ${pct(curve[i].alarm)} with no effect; ${Math.round(curve[i].seeds)} seeds on average (${Math.round(curve[i].seedsNone)} with no effect)`,
            `上限 ${curve[i].cap} 次分歧：若收缩后的比例为真，通过 ${pct(curve[i].power)}（未决定 ${pct(curve[i].undecided)}），无效应时 ${pct(curve[i].alarm)}；平均 ${Math.round(curve[i].seeds)} 个种子（无效应时 ${Math.round(curve[i].seedsNone)}）`,
          );
        const top = Math.max(1000, Math.ceil(nr.n! / 250) * 250);
        return (
          <div className="space-y-1" data-select-next-caps={curve.map((x) => `${x.cap}:${round(100 * x.power, 1)}:${Math.round(x.seeds)}`).join("|")}>
            <RateChart
              ratios={idx}
              series={[
                { name: t("passes if the shrunken share is true", "收缩后比例为真时通过"), color: "var(--series-1)", rates: curve.map((x) => x.power) },
                { name: t("ends undecided (a failure)", "以未决定结束（算失败）"), color: "var(--series-2)", rates: curve.map((x) => x.undecided) },
                { name: t("passes with no effect (false alarm)", "无效应时通过（误报）"), color: "var(--series-3)", rates: curve.map((x) => x.alarm) },
              ]}
              tip={tip}
              label={t(
                `Line chart: the sequential replication's chance of passing, ending undecided and raising a false alarm against its cap in disagreements (${curve.map((x) => x.cap).join(", ")}); the dashed line is 80%. Tab to a cap for its values.`,
                `折线图：序贯复现通过、以未决定结束和误报的概率随其分歧上限变化（${curve.map((x) => x.cap).join("、")}）；虚线为 80%。用制表键 (Tab) 移到某个上限可查看数值。`,
              )}
              data="seqcap"
              tickLabel={(i) => String(curve[i].cap)}
              xLabel={t("cap in disagreements (uneven steps)", "分歧上限（步长不均）")}
              refLine={{ rate: 0.8, label: "80%" }}
            />
            <RateChart
              ratios={idx}
              series={[
                { name: t("seeds on average if the shrunken share is true", "收缩后比例为真时的平均种子"), color: "var(--series-1)", rates: curve.map((x) => x.seeds) },
                // the same look as the no-effect line in the chart above
                { name: t("seeds on average with no effect", "无效应时的平均种子"), color: "var(--series-3)", rates: curve.map((x) => x.seedsNone), style: 2 },
              ]}
              tip={tip}
              label={t(
                `Line chart: seeds the sequential replication runs on average against its cap in disagreements: ${curve.map((x) => Math.round(x.seeds)).join(", ")} if the shrunken share is true; the dashed line is the fixed test's ${nr.n} seeds. Tab to a cap for its values.`,
                `折线图：序贯复现平均运行的种子数随其分歧上限变化：收缩后比例为真时为 ${curve.map((x) => Math.round(x.seeds)).join("、")}；虚线为固定检验的 ${nr.n} 个种子。用制表键 (Tab) 移到某个上限可查看数值。`,
              )}
              data="seqseeds"
              tickLabel={(i) => String(curve[i].cap)}
              xLabel={t("cap in disagreements (uneven steps)", "分歧上限（步长不均）")}
              refLine={{ rate: nr.n!, label: t(`fixed ${nr.n}`, `固定 ${nr.n}`) }}
              yAxis={{ max: top, ticks: Array.from({ length: top / 250 + 1 }, (_, i) => 250 * i), format: (v: number) => v.toLocaleString("en-US") }}
            />
            <p className="text-xs text-muted">
              {t(
                `The cap matters more for power than for seeds: at ${nr.maxDecisive} disagreements the test passes ${pct(curve[at].power)} and runs ${Math.round(curve[at].seeds)} seeds on average; ${first80 ? `a cap of ${first80.cap} is the first to reach 80% (${pct(first80.power)}) for ${Math.round(first80.seeds)} seeds on average` : "no cap here reaches 80%"}, because most runs stop long before any cap. A larger cap mostly buys back the runs that would have ended undecided, and costs a little more false alarm (${pct(curve[curve.length - 1].alarm)} at ${curve[curve.length - 1].cap}).`,
                `上限对功效的影响大于对种子的影响：上限为 ${nr.maxDecisive} 次分歧时检验通过 ${pct(curve[at].power)}，平均运行 ${Math.round(curve[at].seeds)} 个种子；${first80 ? `上限 ${first80.cap} 是第一个达到 80% 的（${pct(first80.power)}），平均 ${Math.round(first80.seeds)} 个种子` : "这里没有上限达到 80%"}，因为大多数运行远在任何上限之前就停止了。更大的上限主要挽回那些本会以未决定结束的运行，代价是误报略有增加（上限 ${curve[curve.length - 1].cap} 时为 ${pct(curve[curve.length - 1].alarm)}）。`,
              )}
            </p>
          </div>
        );
      })()}
      <div data-select-next-save={`${nr.maxDecisive}|${round(nr.p1, 3)}`}>
        <SaveToNotebook
          label={t("Save the sequential replication as a ready-to-lock pre-registration", "把序贯复现保存为可锁定的预注册")}
          build={() => ({
            name: `Sequential replication plan · selection test, from seed ${SEQUENTIAL_START}`,
            module: "meta-reasoning",
            configuration: { test: "selectsequentialrep", evidence: { rescued: ev.rescued, lost: ev.lost, seeds: ev.seeds }, a: nr.a, p1: nr.p1, maxDecisive: nr.maxDecisive, start: SEQUENTIAL_START },
            prereg: {
              ...emptyPrereg(),
              hypothesis: "The selection rule fixed on seeds 1–180 solves more of the larger towers at budget 250 than the prior's first choice, on fresh seeds it has never seen.",
              test: `Wald's sequential sign test on the disagreements (instances exactly one of the two solves): a disagreement is a rescue with probability 1/2 under no effect and ${round(nr.p1, 3)} under the alternative (all three pre-registered tests pooled and shrunk with a = ${nr.a}); α = 0.05, β = 0.2, updated after every disagreement.`,
              sampleSize: `Fresh seeds from ${SEQUENTIAL_START}, one at a time, until a bound is crossed or ${nr.maxDecisive} disagreements have been seen (as many as the fixed ${nr.n}-seed test expects); about ${Math.round(nr.truths[0].sprtSeeds)} seeds on average if the shrunken share is the truth.`,
              decisionRule: `Support if the test stops at the upper bound; no effect if it stops at the lower bound; if it reaches ${nr.maxDecisive} disagreements undecided, the replication failed. Disagreements are recorded in seed order and nothing is added after the stop.`,
              plan: { kind: "sprt", n: nr.maxDecisive, alpha: 0.05, beta: 0.2, p1: nr.p1 },
            },
          })}
        />
      </div>
    </div>
  );
}

type SeqOutcome = "effect" | "none" | "undecided";

/** The sequential replication's run: where it stopped, and what an early stop does and does not show. */
export function SequentialReplicationResult({ report: r, prediction, a, p1 }: { report: SequentialReplication; prediction: SeqOutcome; a: number; p1: number }) {
  const { t } = useT();
  const looks = r.looks.map((x) => (x === 1 ? "+" : "-")).join("");
  const share = r.looks.length ? r.rescues / r.looks.length : 0;
  const verdict =
    r.decision === "effect"
      ? t("By its locked rule the sequential replication supports the effect.", "按锁定的规则，序贯复现支持这个效应。")
      : r.decision === "none"
        ? t("By its locked rule the sequential replication finds no effect.", "按锁定的规则，序贯复现发现无效应。")
        : t("It reached its cap undecided, so by its locked rule the replication failed.", "它到达上限仍未决定，所以按锁定的规则复现失败。");
  return (
    <div className="space-y-1" data-select-seqrep-result>
      <p className={r.decision === prediction ? "text-solution" : "text-warn"} data-select-seqrep-verdict={r.decision} data-looks={looks} data-seeds={`${r.start}-${r.last}`}>
        {t(
          `The test ${r.decision === "effect" ? "stopped for an effect" : r.decision === "none" ? "stopped for no effect" : "ran out of disagreements"} after ${r.looks.length} disagreements (${r.rescues} rescues, ${r.losses} losses: ${looks || "none"}), on seeds ${r.start}–${r.last} (${r.seeds} seeds); its log likelihood ratio reached ${round(r.llr, 3)}.${r.decision === prediction ? " — as you predicted." : " — not what you predicted."} `,
          `检验在 ${r.looks.length} 次分歧（挽救 ${r.rescues}、丢 ${r.losses}：${looks || "无"}）之后${r.decision === "effect" ? "因效应而停止" : r.decision === "none" ? "因无效应而停止" : "用完了分歧"}，用了种子 ${r.start}–${r.last}（${r.seeds} 个种子）；它的对数似然比 (log likelihood ratio) 达到 ${round(r.llr, 3)}。${r.decision === prediction ? "——与你的预测一致。" : "——与你的预测不同。"}`,
        )}
        {verdict}
      </p>
      {(() => {
        const est = sprtStopEstimate(p1, r.decision, r.looks.length, 0.05, 0.2, r.rescues);
        const chk = stopEstimateCheck(p1, nextReplication(ALL_THREE, a)?.maxDecisive ?? r.looks.length, p1);
        return (
          <p className="text-xs text-muted" data-select-seqrep-estimate={`${round(est.estimate, 3)}|${round(est.lo, 3)}|${round(est.hi, 3)}`} data-check={`${round(100 * chk.below, 1)}|${round(100 * chk.naiveBelow, 1)}|${round(100 * chk.cover, 1)}`}>
            {t(
              `Corrected for stopping early: ordering outcomes by when and where the test stopped, the median-unbiased estimate of the rescue share is ${round(est.estimate, 2)} (95% interval ${round(est.lo, 2)} to ${round(est.hi, 2)}), against the naive ${round(share, 2)} (${r.rescues} of ${r.looks.length}). The correction pulls the estimate in, but ${r.looks.length} disagreements still leave it wide; the three earlier tests together put the share near 0.77. A check by simulation (${chk.runs.toLocaleString("en-US")} runs of this test at a true share of ${round(p1, 3)}): the corrected estimate fell at or below the truth in ${pct1(chk.below)} of runs, the naive share in only ${pct1(chk.naiveBelow)}, and the interval covered the truth in ${pct1(chk.cover)} (the outcomes are discrete, so these are near 50% and above 95% rather than exact).`,
              `校正提前停止：按检验停止的时间和位置给结果排序，挽救比例的中位数无偏估计 (median-unbiased estimate) 为 ${round(est.estimate, 2)}（95% 区间 ${round(est.lo, 2)} 到 ${round(est.hi, 2)}），而朴素估计为 ${round(share, 2)}（${r.looks.length} 次中 ${r.rescues} 次）。校正把估计拉近，但 ${r.looks.length} 次分歧仍让它很宽；前三次检验合起来把比例放在 0.77 附近。模拟检查（在真实比例 ${round(p1, 3)} 下运行这个检验 ${chk.runs.toLocaleString("en-US")} 次）：校正后的估计在 ${pct1(chk.below)} 的运行中不高于真值，朴素比例只有 ${pct1(chk.naiveBelow)}，区间覆盖真值的比例为 ${pct1(chk.cover)}（结果是离散的，所以这些只是接近 50%、高于 95%，而非精确）。`,
            )}
          </p>
        );
      })()}
      <p className="text-xs text-muted" data-select-seqrep-caveat>
        {t(
          `Read it with two cautions. A sequential test stops when the evidence runs strong, so the share at the stop (${round(share, 2)} of disagreements, against the planned ${round(p1, 3)} from a = ${a}) overstates the effect: early stops are the lucky runs. And this is the fourth test of the same rule, run because the third failed: each extra try at about 2.5–4% one-way false alarms raises the chance that some try passes when nothing works (two tries give about 6%), so "replicate until one passes" is not a 5% procedure. ${r.decision === "effect" ? "Counting this one, two of the rule's four pre-registered tower tests came out clear (the powered test and this one), one was too small to tell (seeds 181–360) and one narrowly failed (seeds 781–1380): evidence for a small effect on these towers at this budget, not a settled one." : "The record of the rule's pre-registered tests stays mixed."}`,
          `读它时要带两点提醒。序贯检验在证据变强时停止，所以停止时的比例（分歧中占 ${round(share, 2)}，而计划由 a = ${a} 给出 ${round(p1, 3)}）高估了效应：早停的都是运气好的运行。而且这是同一规则的第四次检验，是因为第三次失败才运行的：每多试一次（单方向误报约 2.5–4%），在什么都无效时某次通过的机会就增加（两次约 6%），所以“复现直到有一次通过”不是 5% 的程序。${r.decision === "effect" ? "算上这次，规则的四次预注册积木塔检验中有两次得出明确结果（足够功效检验和这次），一次规模太小无法判断（种子 181–360），一次差一点失败（种子 781–1380）：这是这些积木塔在这个预算下存在小效应的证据，而不是定论。" : "规则的预注册检验记录仍然好坏参半。"}`,
        )}
      </p>
      <SaveToNotebook
        label={t("Save the sequential replication's looks to the notebook (they can fill the registered report)", "把序贯复现的查看保存到笔记本（可用于填写注册报告）")}
        build={() => ({
          name: `Sequential replication · selection test, seeds ${r.start}–${r.last}`,
          module: "meta-reasoning",
          configuration: { test: "selectsequentialrep", start: r.start, last: r.last, rule: r.rule, a, p1 },
          results: `Stopped (${r.decision}) after ${r.looks.length} disagreements on ${r.seeds} seeds: ${r.rescues} rescues, ${r.losses} losses; looks ${looks || "none"}.`,
          // one character per disagreement in seed order: the sequential report reads these looks
          resultRows: [{ test: "sequential replication", looks, wins: r.rescues, losses: r.losses, n: r.looks.length }],
        })}
      />
    </div>
  );
}

type SeqBudgetOutcome = "none" | "one" | "more";

/** Every pre-registered tower test of the rule in the order it was run, and the false-alarm budget the tries spent. */
export function TrySequenceView({ prediction }: { prediction: SeqBudgetOutcome }) {
  const { t } = useT();
  const by = (id: string) => SELECTION_TESTS.find((x) => x.id === id)!;
  const seq = by("sequential");
  const b = sequenceBudget([
    { id: "prereg", kind: "fixed", rescued: by("prereg").rescued, lost: by("prereg").lost },
    { id: "powered", kind: "fixed", rescued: by("powered").rescued, lost: by("powered").lost },
    { id: "replication", kind: "fixed", rescued: by("replication").rescued, lost: by("replication").lost },
    { id: "sequential", kind: "sprt", rescued: seq.rescued, lost: seq.lost, looks: Array(seq.rescued).fill(1), p1: nextReplication(ALL_THREE, 4)!.p1, maxDecisive: nextReplication(ALL_THREE, 4)!.maxDecisive },
  ]);
  const passSplit = b.rows.filter((x) => x.passSplit === true).length;
  const got: SeqBudgetOutcome = passSplit === 0 ? "none" : passSplit === 1 ? "one" : "more";
  const last = b.rows[b.rows.length - 1];
  const name = (id: string) => t(by(id).label.en, by(id).label.zh);
  const pct = (x: number) => `${round(100 * x, 1)}%`;
  const yes = (v: boolean | null) => (v === null ? t("not yet at its stop", "在停止时尚未越界") : v ? t("passes", "通过") : t("does not pass", "不通过"));
  return (
    <div className="space-y-1" data-select-sequence-result={b.rows.map((x) => `${x.id}:${x.passOwn ? 1 : 0}:${x.passSplit === null ? "?" : x.passSplit ? 1 : 0}:${round(100 * x.anyPass, 1)}`).join("|")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Every pre-registered tower test and the false-alarm budget", "每次预注册积木塔检验与误报预算")}>
        <table className="font-mono text-[11px] text-muted">
          <thead>
            <tr>
              <th className="pr-3 text-left font-normal">{t("try", "尝试")}</th>
              <th className="pr-3 text-right font-normal">{t("rescued / lost", "挽救 / 损失")}</th>
              <th className="pr-3 text-right font-normal">{t("false alarm (one way)", "误报（单方向）")}</th>
              <th className="pr-3 text-right font-normal">{t("own rule", "自身规则")}</th>
              <th className="pr-3 text-right font-normal">{t(`even share (${round(100 * b.share, 3)}% one way)`, `平均分配（单方向 ${round(100 * b.share, 3)}%）`)}</th>
              <th className="text-right font-normal">{t("some try passes by chance", "某次尝试偶然通过")}</th>
            </tr>
          </thead>
          <tbody>
            {b.rows.map((x) => (
              <tr key={x.id} data-sequence-row={x.id}>
                <td className="pr-3">{name(x.id)}</td>
                <td className="pr-3 text-right">{x.rescued} / {x.lost}</td>
                <td className="pr-3 text-right">{pct(x.ownAlarm)}</td>
                <td className="pr-3 text-right">{yes(x.passOwn)}</td>
                <td className="pr-3 text-right">{yes(x.passSplit)}</td>
                <td className="text-right">{pct(x.anyPass)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={got === prediction ? "text-xs text-solution" : "text-xs text-warn"}>
        {t(
          `Each try kept its own 5% rule, but the chance that some try passes when nothing works grew with every one: ${b.rows.map((x) => pct(x.anyPass)).join(", ")}, reaching ${pct(last.anyPass)} after the sequential replication. Had an overall one-way 2.5% (a two-sided 5%) been split evenly over these four tries from the start, ${passSplit === 0 ? "none of them would pass" : `${passSplit} would pass`}: the powered test's p = 0.0127 just misses its 1.25% two-sided share, and the sequential test, stopped after 8 rescues, would have needed about 13 in a row to cross a bound set for ${round(100 * b.share, 3)}%, so whether it would have got there is unknown.${got === prediction ? " — as you predicted." : " — not what you predicted."} A budget split after the fact proves nothing; the point is that the number of tries belongs in the plan before the first one.`,
          `每次尝试都守住了自己的 5% 规则，但在什么都无效时某次尝试通过的机会随每次尝试增长：${b.rows.map((x) => pct(x.anyPass)).join("、")}，序贯复现之后达到 ${pct(last.anyPass)}。如果从一开始就把总的单方向 2.5%（双侧 5%）平均分给这四次尝试，${passSplit === 0 ? "没有一次能通过" : `有 ${passSplit} 次能通过`}：足够功效检验的 p = 0.0127 刚好没达到它 1.25% 的双侧份额；序贯检验在 8 次挽救后停止，而按 ${round(100 * b.share, 3)}% 设定的界值大约需要连续 13 次才能越过，所以它能否到达是未知的。${got === prediction ? "——与你的预测一致。" : "——与你的预测不同。"}事后分配预算什么也证明不了；要点是尝试的次数应该在第一次之前就写进计划。`,
        )}
      </p>
    </div>
  );
}

type StoryStep = { id: string; block: string; tag: { en: string; zh: string }; numbers: string; en: string; zh: string };

/**
 * The rule's whole story on one card: every test of the one-split selection rule on larger towers at budget 250, in the
 * order it was run, with its numbers and a button to the block that reruns it. Numbers come from the recorded tests and
 * the same planning functions the blocks use; the one simulated figure (achieved power) is the block's own output.
 */
export function RuleStory({ go }: { go: (block: string) => void }) {
  const { t } = useT();
  const by = (id: string) => SELECTION_TESTS.find((x) => x.id === id)!;
  const p = (id: string) => signTestP(by(id).rescued, by(id).lost);
  const nr = nextReplication(ALL_THREE, 4)!;
  const seq = by("sequential");
  const est = sprtStopEstimate(nr.p1, "effect", seq.rescued + seq.lost, 0.05, 0.2, seq.rescued);
  const b = sequenceBudget([
    { id: "prereg", kind: "fixed", rescued: by("prereg").rescued, lost: by("prereg").lost },
    { id: "powered", kind: "fixed", rescued: by("powered").rescued, lost: by("powered").lost },
    { id: "replication", kind: "fixed", rescued: by("replication").rescued, lost: by("replication").lost },
    { id: "sequential", kind: "sprt", rescued: seq.rescued, lost: seq.lost, looks: Array(seq.rescued).fill(1), p1: nr.p1, maxDecisive: nr.maxDecisive },
  ]);
  const any = b.rows[b.rows.length - 1].anyPass;
  const rl = (id: string) => `${by(id).rescued} / ${by(id).lost}`;
  const pp = (id: string) => (p(id) < 0.001 ? "p < 0.001" : `p = ${round(p(id), 3)}`);
  const v3 = VARIANT_TESTS.find((x) => x.id === "try3")!;
  const imp = IMPROVED_TESTS.find((x) => x.id === "improved1")!;
  const imp2 = IMPROVED_TESTS.find((x) => x.id === "improved2")!;
  const imp3 = IMPROVED_TESTS.find((x) => x.id === "improved3")!;
  const imp4 = IMPROVED_TESTS.find((x) => x.id === "improved4")!;
  const tw = IMPROVED_TESTS.find((x) => x.id === "threeway1")!;
  const tw2 = IMPROVED_TESTS.find((x) => x.id === "threeway2")!;
  const tw3 = IMPROVED_TESTS.find((x) => x.id === "threeway325")!;
  const sz = IMPROVED_TESTS.find((x) => x.id === "size450")!;
  const s10 = IMPROVED_TESTS.find((x) => x.id === "size10")!;
  const lt7 = IMPROVED_TESTS.find((x) => x.id === "lowtail7")!;
  const steps: StoryStep[] = [
    { id: "tuned", block: "data-select", tag: { en: "exploratory", zh: "探索性" }, numbers: rl("tuned"), en: "Tuned on seeds 1–90, the rule looked perfect, but it was chosen on those very seeds.", zh: "在种子 1–90 上调参后规则看起来完美，但它正是在这些种子上选出来的。" },
    { id: "fresh", block: "data-select-rep", tag: { en: "shrank", zh: "缩水" }, numbers: rl("fresh"), en: "On fresh seeds 91–180 the edge shrank to 4 against 2.", zh: "在新种子 91–180 上优势缩到 4 对 2。" },
    { id: "prereg", block: "data-select-prereg", tag: { en: "inconclusive", zh: "无结论" }, numbers: `${rl("prereg")} · ${pp("prereg")}`, en: "The first pre-registered test on seeds 181–360 pointed the right way but was too small to be clear.", zh: "种子 181–360 上的第一次预注册检验方向正确，但规模太小，结果不明确。" },
    { id: "achieved", block: "data-select-achieved", tag: { en: "warning", zh: "警示" }, numbers: "81% → 60.8%", en: "Sizing the next test from that pilot promised 81% power; counting the pilot's own noise, the simulation in the block gives about 61%.", zh: "用那个预实验确定下一次检验的规模，计划功效为 81%；计入预实验自身的噪声后，该区块的模拟给出约 61%。" },
    { id: "powered", block: "data-select-powered", tag: { en: "clear", zh: "明确" }, numbers: `${rl("powered")} · ${pp("powered")}`, en: "The powered test on 420 fresh seeds came out clear.", zh: "420 个新种子上的足够功效检验得出明确结果。" },
    { id: "guard", block: "data-select-guard", tag: { en: "plan", zh: "计划" }, numbers: "600", en: "The replication was sized at 600 seeds from the two pilots pooled; the guard warned that a share shrunk towards a coin flip would need more.", zh: "复现按两次预实验合并确定为 600 个种子；防范提醒说，向抛硬币收缩后的比例需要更多种子。" },
    { id: "replication", block: "data-select-replication", tag: { en: "failed", zh: "未通过" }, numbers: `${rl("replication")} · ${pp("replication")}`, en: "The pre-registered replication on seeds 781–1380 missed its own threshold by a hair, so by its rule it failed.", zh: "种子 781–1380 上的预注册复现以毫厘之差没达到自己的阈值，按其规则不通过。" },
    { id: "next", block: "data-select-next", tag: { en: "plan", zh: "计划" }, numbers: `${nr.n} · SPRT ≈ ${Math.round(nr.truths[0].sprtSeeds)}`, en: `Planned from all three tests, a fixed replication needed ${nr.n} seeds; a sequential test (SPRT) expected about ${Math.round(nr.truths[0].sprtSeeds)} for the same power.`, zh: `由全部三次检验规划，固定复现需要 ${nr.n} 个种子；序贯检验 (SPRT) 以同样功效预计约需 ${Math.round(nr.truths[0].sprtSeeds)} 个。` },
    { id: "sequential", block: "data-select-seqrep", tag: { en: "passed", zh: "通过" }, numbers: `${rl("sequential")} · ${round(est.estimate, 2)} (${round(est.lo, 2)}–${round(est.hi, 2)})`, en: "The sequential replication stopped for an effect after 8 straight rescues on seeds 1381–1532; corrected for stopping early, the share is still uncertain.", zh: "序贯复现在种子 1381–1532 上连续 8 次挽救后停于有效应；按提前停止校正后，比例仍不确定。" },
    { id: "sequence", block: "data-select-sequence", tag: { en: "budget", zh: "预算" }, numbers: `${round(100 * any, 1)}%`, en: `Four tries at 5% each give a ${round(100 * any, 1)}% chance that some try passes with no effect at all, and none of them had split that budget in advance.`, zh: `四次各 5% 的尝试，在完全无效应时某次尝试通过的概率为 ${round(100 * any, 1)}%，而它们都没有事先分配这个预算。` },
    { id: "fifth", block: "data-select-fifth", tag: { en: "passed", zh: "通过" }, numbers: `${rl("fifth")} · ${pp("fifth")}`, en: `A fifth try, registered as the first of three sharing a fresh 5% budget (front-loaded, α = 2.5%), passed on ${FIFTH_TEST[1] - FIFTH_TEST[0] + 1} fresh seeds; it would pass even at 1%.`, zh: `第五次尝试注册为共享一份新 5% 预算的三次尝试中的第一次（前重分配，α = 2.5%），在 ${FIFTH_TEST[1] - FIFTH_TEST[0] + 1} 个新种子上通过；即使在 1% 下也会通过。` },
    { id: "try2", block: "data-select-try2", tag: { en: "passed", zh: "通过" }, numbers: `${rl("try2")} · ${pp("try2")}`, en: `Try 2 of the same sequence asked whether the effect reaches budget ${TRY2_BUDGET}. Sized from a pilot at ${TRY2_BUDGET}, it ran on ${TRY2_TEST[1] - TRY2_TEST[0] + 1} fresh seeds at α = 1.25% and passed.`, zh: `同一序列的第 2 次尝试检验效应能否延伸到预算 ${TRY2_BUDGET}。它由预算 ${TRY2_BUDGET} 下的预实验确定规模，在 ${TRY2_TEST[1] - TRY2_TEST[0] + 1} 个新种子上以 α = 1.25% 运行并通过。` },
    { id: "try3", block: "data-select-try3", tag: { en: "passed", zh: "通过" }, numbers: `${v3.rescued} / ${v3.lost} · ${signTestP(v3.rescued, v3.lost) < 0.001 ? "p < 0.001" : `p = ${round(signTestP(v3.rescued, v3.lost), 3)}`}`, en: `Try 3, the sequence's last 1.25%, tested a pattern seen in the fifth try's losses: moving h_FF = 6 to the other side of the split. On ${TRY3_TEST[1] - TRY3_TEST[0] + 1} fresh seeds the variant beat the rule.`, zh: `第 3 次尝试，序列的最后 1.25%，检验了在第五次尝试的损失中看到的模式：把 h_FF = 6 移到切分的另一侧。在 ${TRY3_TEST[1] - TRY3_TEST[0] + 1} 个新种子上，变体胜过原规则。` },
    { id: "improved", block: "data-select-improved", tag: { en: "passed", zh: "通过" }, numbers: `${imp.rescued} / ${imp.lost} · ${signTestP(imp.rescued, imp.lost) < 0.001 ? "p < 0.001" : `p = ${round(signTestP(imp.rescued, imp.lost), 3)}`}`, en: `With the first budget spent, the improved rule got a new one (two tries, this at 2.5%). Against the prior's first choice on ${IMPROVED_TEST[1] - IMPROVED_TEST[0] + 1} fresh seeds it passed, on a small sample.`, zh: `第一份预算用完后，改进规则获得一份新预算（两次尝试，本次为 2.5%）。在 ${IMPROVED_TEST[1] - IMPROVED_TEST[0] + 1} 个新种子上对先验的第一选择，它通过了，但样本较小。` },
    { id: "improved2", block: "data-select-improved2", tag: { en: "failed", zh: "未通过" }, numbers: `${imp2.rescued} / ${imp2.lost} · p = ${round(signTestP(imp2.rescued, imp2.lost), 3)}`, en: `Its last 2.5% asked whether the improved rule's edge reaches budget ${IMPROVED2_BUDGET}. On ${IMPROVED2_TEST[1] - IMPROVED2_TEST[0] + 1} fresh seeds it pointed the right way but missed its share, so by its rule it failed.`, zh: `它最后的 2.5% 检验改进规则的优势能否延伸到预算 ${IMPROVED2_BUDGET}。在 ${IMPROVED2_TEST[1] - IMPROVED2_TEST[0] + 1} 个新种子上方向正确但没达到它的份额，所以按其规则不通过。` },
    { id: "improved3", block: "data-select-improved3", tag: { en: "passed", zh: "通过" }, numbers: `${imp3.rescued} / ${imp3.lost} · ${signTestP(imp3.rescued, imp3.lost) < 0.001 ? "p < 0.001" : `p = ${round(signTestP(imp3.rescued, imp3.lost), 3)}`}`, en: `Asked again with a new budget (two tries, this at 2.5%), sized from the improved curve's estimate on fresh seeds instead of a pilot on used ones: at ${IMPROVED2_BUDGET} on ${IMPROVED3_TEST[1] - IMPROVED3_TEST[0] + 1} fresh seeds the improved rule passed. The failed try still stands.`, zh: `用一份新预算（两次尝试，本次为 2.5%）再问一次，规模由改进规则曲线在新种子上的估计而不是已用种子上的预实验确定：在 ${IMPROVED2_BUDGET} 下、${IMPROVED3_TEST[1] - IMPROVED3_TEST[0] + 1} 个新种子上，改进规则通过了。那次失败的尝试仍然成立。` },
    { id: "improved4", block: "data-select-improved4", tag: { en: "passed", zh: "通过" }, numbers: `${imp4.rescued} / ${imp4.lost} · ${signTestP(imp4.rescued, imp4.lost) < 0.001 ? "p < 0.001" : `p = ${round(signTestP(imp4.rescued, imp4.lost), 3)}`}`, en: `The new budget's last 2.5% asked the same at ${IMPROVED4_BUDGET}. Sized from the curve's ${IMPROVED4_BUDGET} row, on ${IMPROVED4_TEST[1] - IMPROVED4_TEST[0] + 1} fresh seeds it passed; that budget is spent.`, zh: `新预算最后的 2.5% 在 ${IMPROVED4_BUDGET} 下问同样的问题。由曲线 ${IMPROVED4_BUDGET} 一行确定规模，在 ${IMPROVED4_TEST[1] - IMPROVED4_TEST[0] + 1} 个新种子上它通过了；这份预算已用完。` },
    { id: "threeway", block: "data-select-threeway", tag: { en: "passed", zh: "通过" }, numbers: `${tw.rescued} / ${tw.lost} · ${signTestP(tw.rescued, tw.lost) < 0.001 ? "p < 0.001" : `p = ${round(signTestP(tw.rescued, tw.lost), 3)}`}`, en: `A look inside the h_FF = 7 cell suggested taking the prior's choice there. With a new budget (this at 2.5%), against the improved rule at ${THREEWAY_BUDGET} on ${THREEWAY_TEST[1] - THREEWAY_TEST[0] + 1} fresh seeds, the three-way rule passed; at 250 the same change would lose.`, zh: `深入 h_FF = 7 一格的观察提示在那里采用先验的选择。用一份新预算（本次为 2.5%），在 ${THREEWAY_BUDGET} 下、${THREEWAY_TEST[1] - THREEWAY_TEST[0] + 1} 个新种子上对改进规则，三向规则通过了；在 250 下同样的改动会输。` },
    { id: "threeway2", block: "data-select-threeway2", tag: { en: "passed", zh: "通过" }, numbers: `${tw2.rescued} / ${tw2.lost} · ${signTestP(tw2.rescued, tw2.lost) < 0.001 ? "p < 0.001" : `p = ${round(signTestP(tw2.rescued, tw2.lost), 3)}`}`, en: `Its last 2.5% asked the same at ${THREEWAY2_BUDGET}. Sized from the cells at ${THREEWAY2_BUDGET}, on ${THREEWAY2_TEST[1] - THREEWAY2_TEST[0] + 1} fresh seeds it passed; that budget is spent.`, zh: `它最后的 2.5% 在 ${THREEWAY2_BUDGET} 下问同样的问题。由 ${THREEWAY2_BUDGET} 下的格子确定规模，在 ${THREEWAY2_TEST[1] - THREEWAY2_TEST[0] + 1} 个新种子上它通过了；这份预算已用完。` },
    { id: "threeway325", block: "data-select-threeway325", tag: { en: "passed", zh: "通过" }, numbers: `${tw3.rescued} / ${tw3.lost} · ${signTestP(tw3.rescued, tw3.lost) < 0.001 ? "p < 0.001" : `p = ${round(signTestP(tw3.rescued, tw3.lost), 3)}`}`, en: `The budget-aware rule also uses it at ${THREEWAY325_BUDGET}, which no test had asked about. As a one-try sequence at 5%, sized from the budget-aware estimate, on ${THREEWAY325_TEST[1] - THREEWAY325_TEST[0] + 1} fresh seeds it passed.`, zh: `随预算规则在 ${THREEWAY325_BUDGET} 下也用它，而此前没有检验问过这个预算。作为只有一次尝试、α = 5% 的序列，规模由随预算规则的估计确定，在 ${THREEWAY325_TEST[1] - THREEWAY325_TEST[0] + 1} 个新种子上它通过了。` },
    { id: "size450", block: "data-select-size450", tag: { en: "passed", zh: "通过" }, numbers: `${sz.rescued} / ${sz.lost} · ${signTestP(sz.rescued, sz.lost) < 0.001 ? "p < 0.001" : `p = ${round(signTestP(sz.rescued, sz.lost), 3)}`}`, en: `An exploratory look on 9-block towers found the same turn at h_FF = 7, a little later. As a one-try sequence at 5%, at budget ${SIZE_TEST_BUDGET} on ${SIZE_TEST[1] - SIZE_TEST[0] + 1} fresh seeds, deferring there beat the rule refitted for that size.`, zh: `在 9 块积木塔上的一次探索性观察发现了同样在 h_FF = 7 的转折，只是稍晚。作为只有一次尝试、α = 5% 的序列，在预算 ${SIZE_TEST_BUDGET}、${SIZE_TEST[1] - SIZE_TEST[0] + 1} 个新种子上，在那里让给先验胜过了为该尺寸重新拟合的规则。` },
    { id: "size10", block: "data-select-size10", tag: { en: "passed", zh: "通过" }, numbers: `${s10.rescued} / ${s10.lost} · ${signTestP(s10.rescued, s10.lost) < 0.001 ? "p < 0.001" : `p = ${round(signTestP(s10.rescued, s10.lost), 3)}`}`, en: `Looks at 10 and 7 blocks found the turn again on 10 (with a differently shaped rule) but not on 7. The cheapest open question, 10 blocks at budget ${SIZE10_TEST_BUDGET} on ${s10.seeds[1] - s10.seeds[0] + 1} fresh seeds, passed as a one-try sequence at 5%.`, zh: `在 10 块和 7 块上的观察在 10 块上再次发现了这个转折（规则形状不同），在 7 块上没有。最便宜的开放问题，预算 ${SIZE10_TEST_BUDGET} 下的 10 块，在 ${s10.seeds[1] - s10.seeds[0] + 1} 个新种子上作为只有一次尝试、α = 5% 的序列通过了。` },
    { id: "lowtail7", block: "data-select-lowtail7", tag: { en: "passed", zh: "通过" }, numbers: `${lt7.rescued} / ${lt7.lost} · ${signTestP(lt7.rescued, lt7.lost) < 0.001 ? "p < 0.001" : `p = ${round(signTestP(lt7.rescued, lt7.lost), 3)}`}`, en: `Why not on 7? There h_FF = 7 sits mid-range, and a pilot that deferred on that size's low end (h_FF 1 to 6) won instead. Found after the fact, it got its own one-try test at ${LOWTAIL_TEST_BUDGET} on ${lt7.seeds[1] - lt7.seeds[0] + 1} fresh seeds, and passed.`, zh: `为什么 7 块不行？那里 h_FF = 7 位于取值范围中部，而在该尺寸低端（h_FF 1 到 6）让步的预实验反而赢了。这是事后发现的，所以它在 ${LOWTAIL_TEST_BUDGET} 下、${lt7.seeds[1] - lt7.seeds[0] + 1} 个新种子上做了自己的一次性检验，并通过了。` },
  ];
  return (
    <div className="space-y-2 border border-line bg-surface/70 p-3 text-[13px]" data-select-story>
      <div className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("The rule's whole story", "这条规则的完整经过")}</div>
      <p className="text-xs text-muted">
        {t(
          "Every test of the one-split selection rule on larger towers at budget 250, in the order it was run. Each step links to the block below that reruns it; the numbers are rescued / lost and, for the pre-registered tests, the sign-test p-value.",
          "在预算 250 的较大积木塔上对单切分选择规则做的每一次检验，按运行顺序排列。每一步都链接到下方可重新运行它的区块；数字为挽救 / 损失，预注册检验还给出符号检验 (sign test) 的 p 值。",
        )}{" "}
        <Link href="/meta-reasoning/study" className="text-accent underline-offset-2 hover:underline" data-select-story-study>
          {t("Read it as a sequence of decisions →", "把它当作一连串决定来读 →")}
        </Link>
      </p>
      <ol className="space-y-1 text-xs">
        {steps.map((s, i) => (
          <li key={s.id} className="flex flex-wrap items-baseline gap-x-2" data-select-story-step={s.id} data-numbers={s.numbers}>
            <span className="font-mono text-[11px] text-muted">{i + 1}.</span>
            <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t(s.tag.en, s.tag.zh)}</span>
            <span className="font-mono text-[11px]">{s.numbers}</span>
            <span className="min-w-0 basis-full sm:basis-auto sm:flex-1">{t(s.en, s.zh)}</span>
            <button className="font-mono text-[11px] text-accent underline-offset-2 hover:underline" onClick={() => go(s.block)} aria-label={t(`go to block: step ${i + 1}`, `前往区块：第 ${i + 1} 步`)}>
              {t("go to block", "前往区块")}
            </button>
          </li>
        ))}
      </ol>
      <p className="text-xs text-muted" data-select-story-close>
        {t(
          `Where it stands: four clear results (the last two at shares of a budget planned before they ran), one near miss and one early stop, all pointing the same way, and a first estimate that every later test cut down, to a share of about ${round(by("fifth").rescued / (by("fifth").rescued + by("fifth").lost), 2)} at 250 and ${round(by("try2").rescued / (by("try2").rescued + by("try2").lost), 2)} at ${TRY2_BUDGET}. That supports a small real effect of choosing once at the start, at the tightest budgets and on these generated towers. The planned sequence's last share then improved the rule itself: h_FF = 6 belongs on the other side of the split, and the improved rule passed the first try of a new budget against the prior (its second, at 300, fell short; asked again at 300 with a budget of its own, sized from a fresh estimate, it passed, and then passed at 350 too). By 375 the boundary test found no clear effect for the original rule, and nothing here speaks to other domains.`,
          `目前的状况：四个明确结果（最后两个是在运行前就计划好的预算份额下）、一次险些通过、一次提前停止，方向都一致，而最初的估计被之后每一次检验削减，在 250 下约为 ${round(by("fifth").rescued / (by("fifth").rescued + by("fifth").lost), 2)}，在 ${TRY2_BUDGET} 下约为 ${round(by("try2").rescued / (by("try2").rescued + by("try2").lost), 2)}。这支持在最紧的预算下、在这些生成的积木塔上，起点选择一次带来一个小而真实的效应。计划序列的最后一份随后改进了规则本身：h_FF = 6 应在切分的另一侧，而改进规则在新预算的第一次尝试中胜过先验（第二次，在 300 下，没有达到；用一份由新估计确定规模的独立预算在 300 下再问一次，它通过了，随后在 350 下也通过了）。到 375 时边界检验没有为原规则发现明确效应，这里也没有任何结果涉及其他领域。`,
        )}
      </p>
    </div>
  );
}

/** The fifth try's budget: the first of 3 tries sharing a fresh 5%, front-loaded. */
export const FIFTH_BUDGET: AlphaBudget = { tries: 3, index: 1, rule: "front", name: "selection rule" };

/**
 * The fifth try's plan: a fixed sign test at this try's share of the budget (α = 2.5%), sized for 80% power from the
 * three fixed tests pooled and shrunk with a = 4. The sequential test is left out of the evidence because its share at
 * the stop is biased upwards by stopping early.
 */
export function fifthPlan() {
  const s = shrinkEvidence(ALL_THREE, 4);
  const rate = (ALL_THREE.rescued + ALL_THREE.lost) / ALL_THREE.seeds;
  const alpha = spendAlpha(FIFTH_BUDGET.tries, FIFTH_BUDGET.index, FIFTH_BUDGET.rule);
  const n = seedsForPower(rate * s.share, rate * (1 - s.share), 0.8, alpha)!;
  return { alpha, n, share: s.share, rate, power: signTestPower(n, rate * s.share, rate * (1 - s.share), alpha), at5: seedsForPower(rate * s.share, rate * (1 - s.share))!, left: budgetRemaining(FIFTH_BUDGET), start: FIFTH_TEST[0], last: FIFTH_TEST[0] + n - 1 };
}

export function FifthTryPlanView() {
  const { t } = useT();
  const f = fifthPlan();
  const pa = `${round(100 * f.alpha, 2)}%`;
  return (
    <div className="space-y-1" data-select-fifth-plan={`${f.n}|${f.alpha}|${f.start}|${f.last}|${round(100 * f.power, 1)}`}>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Plan: try 1 of 3, front-loaded budget (2.5%, 1.25%, 1.25%), so α = ${pa} two-sided; rescue share ${round(f.share, 3)} (the three fixed tests pooled and shrunk with a = 4), ${round(1000 * f.rate, 1)} disagreements per 1,000 seeds; ${f.n} seeds (${f.start}–${f.last}) for ${round(100 * f.power, 1)}% power, against ${f.at5} at α = 5%. After this try, ${round(100 * f.left, 2)}% is left for tries 2 and 3.`,
          `计划：3 次尝试中的第 1 次，前重预算（2.5%、1.25%、1.25%），所以 α = ${pa}（双侧）；挽救比例 ${round(f.share, 3)}（三次固定检验合并并以 a = 4 收缩），每 1,000 个种子 ${round(1000 * f.rate, 1)} 次分歧；${f.n} 个种子（${f.start}–${f.last}），功效 ${round(100 * f.power, 1)}%，而 α = 5% 时只需 ${f.at5} 个。这次之后，留给第 2 和第 3 次尝试 ${round(100 * f.left, 2)}%。`,
        )}
      </p>
      <SaveToNotebook
        label={t("Save the fifth try as a ready-to-lock pre-registration", "把第五次尝试保存为可锁定的预注册")}
        build={() => ({
          name: `Fifth try plan · selection test, seeds ${f.start}–${f.last}`,
          module: "meta-reasoning",
          configuration: { test: "selectfifth", evidence: { rescued: ALL_THREE.rescued, lost: ALL_THREE.lost, seeds: ALL_THREE.seeds }, a: 4, budget: FIFTH_BUDGET, seeds: [f.start, f.last] },
          prereg: {
            ...emptyPrereg(),
            hypothesis: "The selection rule fixed on seeds 1–180 solves more of the larger towers at budget 250 than the prior's first choice, on fresh seeds it has never seen.",
            test: `Exact paired sign test on the disagreements (instances exactly one of the two solves), two-sided, α = ${f.alpha}: try 1 of 3 sharing a fresh 5% budget, front-loaded (2.5%, 1.25%, 1.25%).`,
            sampleSize: `${f.n} fresh seeds, ${f.start}–${f.last}, for 80% power at a rescue share of ${round(f.share, 3)} (seeds 181–1380 pooled and shrunk with a = 4).`,
            decisionRule: `Support if p < ${f.alpha} with more rescues than losses; otherwise this try fails and ${round(100 * f.left, 2)}% is left for tries 2 and 3. No looks before the end.`,
            plan: { kind: "sign", n: f.n, alpha: f.alpha, rescue: f.rate * f.share, loss: f.rate * (1 - f.share), budget: FIFTH_BUDGET },
          },
        })}
      />
    </div>
  );
}

export function FifthTryResult({ report: r, prediction }: { report: PreregisteredReport; prediction: PreregOutcome }) {
  const { t } = useT();
  const f = fifthPlan();
  const pv = signTestP(r.selOnly, r.priorOnly);
  const outcome: PreregOutcome = r.selOnly > r.priorOnly && pv < f.alpha ? "clear" : r.selOnly > r.priorOnly ? "direction" : "reversed";
  const d = r.selOnly + r.priorOnly;
  const share = d ? r.selOnly / d : 0.5;
  const ok = outcome === prediction;
  const atEven = r.selOnly > r.priorOnly && pv < 0.01;
  return (
    <div className="space-y-1" data-select-fifth-result>
      <p className={ok ? "text-xs text-solution" : "text-xs text-warn"} data-select-fifth-verdict={outcome} data-only={`${r.selOnly}/${r.priorOnly}`} data-p={round(pv, 5)}>
        {t(
          `${outcome === "clear" ? `The fifth try passed: ${r.selOnly} rescues against ${r.priorOnly} losses in ${r.instances} instances, p = ${round(pv, 4)}, below its share α = ${round(100 * f.alpha, 2)}%.` : outcome === "direction" ? `The fifth try failed by its rule: ${r.selOnly} rescues against ${r.priorOnly} losses, p = ${round(pv, 4)}, not below its share α = ${round(100 * f.alpha, 2)}%.` : `The fifth try failed: ${r.selOnly} rescues against ${r.priorOnly} losses, no more than the prior's first choice.`}${ok ? " — as you predicted." : " — not what you predicted."} The rescue share is ${round(share, 3)}${share < f.share ? `, a little below the shrunken ${round(f.share, 3)} it was planned for` : `, at or above the shrunken ${round(f.share, 3)} it was planned for`}. ${atEven ? "It would also pass had 5% been split evenly over all five tries from the start (1% each), so the earlier unplanned tries do not undo it." : "Had 5% been split evenly over all five tries from the start (1% each), it would not pass."} ${outcome === "clear" ? `The sequence can stop here: the ${round(100 * f.left, 2)}% left is simply not spent.` : `The ${round(100 * f.left, 2)}% left belongs to tries 2 and 3, planned before they are run.`}`,
          `${outcome === "clear" ? `第五次尝试通过：${r.instances} 个实例中挽救 ${r.selOnly}、丢 ${r.priorOnly}，p = ${round(pv, 4)}，低于它的份额 α = ${round(100 * f.alpha, 2)}%。` : outcome === "direction" ? `第五次尝试按其规则不通过：挽救 ${r.selOnly}、丢 ${r.priorOnly}，p = ${round(pv, 4)}，没有低于它的份额 α = ${round(100 * f.alpha, 2)}%。` : `第五次尝试失败：挽救 ${r.selOnly}、丢 ${r.priorOnly}，不比先验的第一选择多。`}${ok ? "——与你的预测一致。" : "——与你的预测不同。"}挽救比例为 ${round(share, 3)}，${share < f.share ? `略低于计划所依据的收缩后比例 ${round(f.share, 3)}` : `不低于计划所依据的收缩后比例 ${round(f.share, 3)}`}。${atEven ? "即使从一开始就把 5% 平均分给全部五次尝试（每次 1%），它也会通过，所以之前未计划的尝试不会抵消它。" : "如果从一开始就把 5% 平均分给全部五次尝试（每次 1%），它不会通过。"}${outcome === "clear" ? `序列可以在此停止：剩下的 ${round(100 * f.left, 2)}% 只是不再花掉。` : `剩下的 ${round(100 * f.left, 2)}% 属于第 2 和第 3 次尝试，要在运行之前计划好。`}`,
        )}
      </p>
      <SaveToNotebook
        label={t("Save the fifth try's outcome to the notebook (it can fill the registered report)", "把第五次尝试的结果保存到笔记本（可用于填写注册报告）")}
        build={() => ({
          ...selectionOutcome(r, "fifth try"),
          name: `Fifth try · selection test, seeds ${FIFTH_TEST[0]}–${FIFTH_TEST[1]}`,
          configuration: { test: "selectfifth", testSeeds: r.testSeeds, trainSeeds: r.trainSeeds, rule: r.rule, budget: FIFTH_BUDGET },
        })}
      />
      <DisagreementView report={r} />
    </div>
  );
}

export type CoverageOutcome = "everywhere" | "mostly" | "nobetter";

/** The early-stopping estimate checked across true shares, as a chart and a table (seeded, 2,000 runs per share). */
export function StopEstimateCoverage({ p1, cap, prediction }: { p1: number; cap: number; prediction: CoverageOutcome }) {
  const { t } = useT();
  const rows = stopEstimateCurve(p1, cap);
  const off = (x: number) => Math.abs(x - 0.5);
  const within = rows.filter((r) => off(r.below) <= 0.05).length;
  const closer = rows.filter((r) => off(r.below) < off(r.naiveBelow)).length;
  const got: CoverageOutcome = within === rows.length ? "everywhere" : closer > rows.length / 2 ? "mostly" : "nobetter";
  const worst = rows.reduce((b, r) => (off(r.below) > off(b.below) ? r : b), rows[0]);
  const minCover = Math.min(...rows.map((r) => r.cover));
  const idx = rows.map((_, i) => i);
  const tip = (i: number) => t(`true share ${rows[i].share}: corrected at or below ${pct1(rows[i].below)}, naive ${pct1(rows[i].naiveBelow)}, interval covers ${pct1(rows[i].cover)}`, `真实比例 ${rows[i].share}：校正估计不高于真值 ${pct1(rows[i].below)}，朴素估计 ${pct1(rows[i].naiveBelow)}，区间覆盖 ${pct1(rows[i].cover)}`);
  return (
    <div className="space-y-1" data-select-coverage-result={rows.map((r) => `${r.share}:${round(100 * r.below, 1)}:${round(100 * r.naiveBelow, 1)}:${round(100 * r.cover, 1)}`).join("|")} data-outcome={got}>
      <RateChart
        ratios={idx}
        series={[
          { name: t("corrected estimate at or below the truth", "校正估计不高于真值"), color: "var(--series-1)", rates: rows.map((r) => r.below) },
          { name: t("naive share at or below the truth", "朴素比例不高于真值"), color: "var(--series-3)", rates: rows.map((r) => r.naiveBelow), style: 2 },
          { name: t("95% interval covers the truth", "95% 区间覆盖真值"), color: "var(--series-2)", rates: rows.map((r) => r.cover), style: 1 },
        ]}
        tip={tip}
        label={t(
          `Line chart: for true rescue shares ${rows.map((r) => r.share).join(", ")}, how often the corrected estimate and the naive share fall at or below the truth, and how often the 95% interval covers it (2,000 seeded runs each). The dashed line is 50%, where a median-unbiased estimate sits. Tab to a share for its values.`,
          `折线图：真实挽救比例为 ${rows.map((r) => r.share).join("、")} 时，校正估计和朴素比例不高于真值的频率，以及 95% 区间覆盖真值的频率（各 2,000 次有种子的运行）。虚线为 50%，中位数无偏的估计应在此处。用制表键 (Tab) 移到某个比例可查看数值。`,
        )}
        data="seqcoverage"
        tickLabel={(i) => String(rows[i].share)}
        xLabel={t("true rescue share", "真实挽救比例")}
        refLine={{ rate: 0.5, label: "50%" }}
      />
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("The early-stopping estimate across true shares", "不同真实比例下的提前停止估计")}>
        <table className="font-mono text-[11px] text-muted">
          <thead>
            <tr>
              <th className="pr-3 text-left font-normal">{t("true share", "真实比例")}</th>
              <th className="pr-3 text-right font-normal">{t("corrected ≤ truth", "校正 ≤ 真值")}</th>
              <th className="pr-3 text-right font-normal">{t("naive ≤ truth", "朴素 ≤ 真值")}</th>
              <th className="text-right font-normal">{t("interval covers", "区间覆盖")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.share} data-coverage-row={r.share}>
                <td className="pr-3">{r.share}</td>
                <td className="pr-3 text-right">{pct1(r.below)}</td>
                <td className="pr-3 text-right">{pct1(r.naiveBelow)}</td>
                <td className="text-right">{pct1(r.cover)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={got === prediction ? "text-xs text-solution" : "text-xs text-warn"}>
        {t(
          `${got === "everywhere" ? "The corrected estimate stays within 5 points of 50% at every share." : got === "mostly" ? `The corrected estimate is closer to 50% than the naive share at ${closer} of ${rows.length} shares and within 5 points at ${within}, but it drifts to ${pct1(worst.below)} at a true share of ${worst.share}.` : "The corrected estimate is no closer to 50% than the naive share at most shares."}${got === prediction ? " — as you predicted." : " — not what you predicted."} The naive share is biased in both directions: below the truth too often near no effect (runs that stop for no effect drag it down) and too rarely near the alternative (runs that stop early on a lucky streak push it up). The correction removes most of that, but with a cap of ${cap} disagreements the test can end in only a few dozen ways, and at large shares nearly every run stops after a short streak, so "at or below the truth" jumps in steps and cannot land on 50%. The interval is conservative for the same reason: it covered the truth at least ${pct1(minCover)} of the time${minCover >= 0.95 ? ", never less than the nominal 95%" : ", sometimes less than the nominal 95%"}.`,
          `${got === "everywhere" ? "校正估计在每个比例下都在 50% 的 5 个百分点以内。" : got === "mostly" ? `校正估计在 ${rows.length} 个比例中的 ${closer} 个上比朴素比例更接近 50%，在 ${within} 个上相差不超过 5 个百分点，但在真实比例 ${worst.share} 时漂移到 ${pct1(worst.below)}。` : "在大多数比例下，校正估计并不比朴素比例更接近 50%。"}${got === prediction ? "——与你的预测一致。" : "——与你的预测不同。"}朴素比例在两个方向上都有偏：在无效应附近太常低于真值（因无效应而停止的运行把它拉低），在备择假设附近又太少低于真值（因一段幸运连胜而提前停止的运行把它推高）。校正去除了其中的大部分，但上限为 ${cap} 次分歧时检验只有几十种结束方式，而在比例很大时几乎每次运行都在一小段连胜后停止，所以“不高于真值”的频率呈阶梯式跳动，无法恰好落在 50%。区间出于同样的原因是保守的：它覆盖真值的频率至少为 ${pct1(minCover)}${minCover >= 0.95 ? "，从未低于名义上的 95%" : "，有时低于名义上的 95%"}。`,
        )}
      </p>
    </div>
  );
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/** The rescues and losses grouped by the rule's feature and by the pair of members picked: exploratory, after the fact. */
export function disagreementSummary(ds: readonly SelectionDisagreement[], rule: { feature: string; threshold: number }) {
  const ff = (d: SelectionDisagreement) => d.h0.ff;
  const values = [...new Set(ds.map(ff))].sort((a, b) => a - b);
  const byValue = values.map((v) => ({ value: v, rescued: ds.filter((d) => ff(d) === v && d.outcome === 1).length, lost: ds.filter((d) => ff(d) === v && d.outcome === -1).length, below: v <= rule.threshold }));
  const pairs = [...new Set(ds.map((d) => `${d.rule}>${d.prior}`))].sort().map((k) => ({ pair: k, rescued: ds.filter((d) => `${d.rule}>${d.prior}` === k && d.outcome === 1).length, lost: ds.filter((d) => `${d.rule}>${d.prior}` === k && d.outcome === -1).length }));
  const side = (below: boolean) => ({ rescued: ds.filter((d) => ff(d) <= rule.threshold === below && d.outcome === 1).length, lost: ds.filter((d) => ff(d) <= rule.threshold === below && d.outcome === -1).length });
  const med = (o: 1 | -1, k: MemberId) => median(ds.filter((d) => d.outcome === o).map((d) => d.h0[k]));
  return { byValue, pairs, below: side(true), above: side(false), medians: (["gc", "ff", "lmcut"] as MemberId[]).map((k) => ({ k, rescued: med(1, k), lost: med(-1, k) })) };
}

export function DisagreementView({ report: r }: { report: PreregisteredReport }) {
  const { t } = useT();
  if (!r.disagreements?.length) return null;
  const s = disagreementSummary(r.disagreements, r.rule);
  const worst = s.byValue.reduce<(typeof s.byValue)[number] | null>((b, x) => (!b || x.lost > b.lost ? x : b), null);
  const name = (k: string) => (k === "gc" ? t("goal count", "目标计数 (goal count)") : k === "ff" ? "h_FF" : "LM-cut");
  const pairName = (p: string) => {
    const [a, b] = p.split(">");
    return t(`rule ${name(a)}, prior ${name(b)}`, `规则 ${name(a)}，先验 ${name(b)}`);
  };
  return (
    <div className="space-y-1 border-l border-line/60 pl-2" data-select-where={`${s.below.rescued}/${s.below.lost}|${s.above.rescued}/${s.above.lost}`} data-pairs={s.pairs.map((x) => `${x.pair}:${x.rescued}/${x.lost}`).join(",")}>
      <p className="font-mono text-[10px] uppercase tracking-widest text-warn">{t("Exploratory: looked at after the test", "探索性：检验之后才看的")}</p>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Rescues and losses by starting h_FF", "按起始 h_FF 分组的挽救与损失")}>
        <table className="font-mono text-[11px] text-muted">
          <thead>
            <tr>
              <th className="pr-3 text-left font-normal">{t("starting h_FF", "起始 h_FF")}</th>
              <th className="pr-3 text-right font-normal">{t("rescued", "挽救")}</th>
              <th className="pr-3 text-right font-normal">{t("lost", "损失")}</th>
              <th className="text-left font-normal">{t("side of the split", "切分的哪一侧")}</th>
            </tr>
          </thead>
          <tbody>
            {s.byValue.map((x) => (
              <tr key={x.value} data-where-row={x.value} data-only={`${x.rescued}/${x.lost}`}>
                <td className="pr-3">{x.value}</td>
                <td className="pr-3 text-right">{x.rescued}</td>
                <td className="pr-3 text-right">{x.lost}</td>
                <td>{x.below ? t(`≤ ${r.rule.threshold}: rule picks ${name(r.rule.below)}`, `≤ ${r.rule.threshold}：规则选 ${name(r.rule.below)}`) : t(`> ${r.rule.threshold}: rule picks ${name(r.rule.above)}`, `> ${r.rule.threshold}：规则选 ${name(r.rule.above)}`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">
        {t(
          `${worst && worst.lost > 0 ? `Most losses sit at h_FF = ${worst.value} (${worst.lost} of ${s.below.lost + s.above.lost}). ` : ""}Below the split the rule rescues ${s.below.rescued} and loses ${s.below.lost}; above it, ${s.above.rescued} and ${s.above.lost}. By the members picked: ${s.pairs.map((x) => `${pairName(x.pair)} ${x.rescued} / ${x.lost}`).join("; ")}. Median starting values, rescued against lost: ${s.medians.map((m) => `${name(m.k)} ${m.rescued ?? "—"} against ${m.lost ?? "—"}`).join(", ")}. These are patterns found by looking, with no test behind them and many ways to slice the same ${r.disagreements.length} instances; any of them would need its own pre-registered test on fresh seeds before it counts.`,
          `${worst && worst.lost > 0 ? `大多数损失出现在 h_FF = ${worst.value}（${s.below.lost + s.above.lost} 个中的 ${worst.lost} 个）。` : ""}在切分以下规则挽救 ${s.below.rescued}、丢 ${s.below.lost}；在切分以上挽救 ${s.above.rescued}、丢 ${s.above.lost}。按所选成员：${s.pairs.map((x) => `${pairName(x.pair)} ${x.rescued} / ${x.lost}`).join("；")}。起始值的中位数，挽救对损失：${s.medians.map((m) => `${name(m.k)} ${m.rescued ?? "—"} 对 ${m.lost ?? "—"}`).join("，")}。这些是看出来的模式，背后没有检验，而且同样的 ${r.disagreements.length} 个实例有许多切法；任何一个都需要在新种子上做自己的预注册检验才算数。`,
        )}
      </p>
    </div>
  );
}

/** Try 2 of the fresh sequence: the same rule at budget 300, at its share of the budget (front-loaded: 1.25%). */
export const TRY2_PLAN_BUDGET: AlphaBudget = { tries: 3, index: 2, rule: "front", name: "selection rule" };

/** Try 2's plan: a fixed sign test at α = 1.25%, sized for 80% power from the pilot at 300 shrunk with a = 4. */
export function try2Plan() {
  const pilot = SELECTION_TESTS.find((x) => x.id === "b300pilot")!;
  const e = { id: "b300", rescued: pilot.rescued, lost: pilot.lost, seeds: 420 };
  const s = shrinkEvidence(e, 4);
  const rate = (e.rescued + e.lost) / e.seeds;
  const alpha = spendAlpha(TRY2_PLAN_BUDGET.tries, TRY2_PLAN_BUDGET.index, TRY2_PLAN_BUDGET.rule);
  const n = seedsForPower(rate * s.share, rate * (1 - s.share), 0.8, alpha)!;
  return { pilot, alpha, n, share: s.share, rate, power: signTestPower(n, rate * s.share, rate * (1 - s.share), alpha), left: budgetRemaining(TRY2_PLAN_BUDGET), start: TRY2_TEST[0], last: TRY2_TEST[0] + n - 1 };
}

export function Try2PlanView() {
  const { t } = useT();
  const f = try2Plan();
  return (
    <div className="space-y-1" data-select-try2-plan={`${f.n}|${f.alpha}|${f.start}|${f.last}|${round(100 * f.power, 1)}`}>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Plan: try 2 of 3 in the fifth try's sequence ("${TRY2_PLAN_BUDGET.name}"), so α = ${round(100 * f.alpha, 2)}% two-sided; pilot at ${TRY2_BUDGET} on seeds 361–780: ${f.pilot.rescued} rescued, ${f.pilot.lost} lost, shrunk with a = 4 to a share of ${round(f.share, 3)}, ${round(1000 * f.rate, 1)} disagreements per 1,000 seeds; ${f.n} fresh seeds (${f.start}–${f.last}) for ${round(100 * f.power, 1)}% power. After it, ${round(100 * f.left, 2)}% is left for try 3.`,
          `计划：第五次尝试所在序列（“选择规则 (${TRY2_PLAN_BUDGET.name})”）的 3 次中的第 2 次，所以 α = ${round(100 * f.alpha, 2)}%（双侧）；在预算 ${TRY2_BUDGET}、种子 361–780 上的预实验：挽救 ${f.pilot.rescued}、丢 ${f.pilot.lost}，以 a = 4 收缩为比例 ${round(f.share, 3)}，每 1,000 个种子 ${round(1000 * f.rate, 1)} 次分歧；${f.n} 个新种子（${f.start}–${f.last}），功效 ${round(100 * f.power, 1)}%。之后留给第 3 次尝试 ${round(100 * f.left, 2)}%。`,
        )}
      </p>
      <SaveToNotebook
        label={t("Save try 2 as a ready-to-lock pre-registration", "把第 2 次尝试保存为可锁定的预注册")}
        build={() => ({
          name: `Try 2 plan · selection rule at budget ${TRY2_BUDGET}, seeds ${f.start}–${f.last}`,
          module: "meta-reasoning",
          configuration: { test: "selectbudget", budget: TRY2_BUDGET, pilot: { rescued: f.pilot.rescued, lost: f.pilot.lost, seeds: [361, 780] }, a: 4, sequence: TRY2_PLAN_BUDGET, seeds: [f.start, f.last] },
          prereg: {
            ...emptyPrereg(),
            hypothesis: `The selection rule fixed on seeds 1–180 at budget 250 also solves more of the larger towers than the prior's first choice at budget ${TRY2_BUDGET}, on fresh seeds.`,
            test: `Exact paired sign test on the disagreements, two-sided, α = ${f.alpha}: try 2 of 3 sharing a 5% budget, front-loaded (2.5%, 1.25%, 1.25%).`,
            sampleSize: `${f.n} fresh seeds, ${f.start}–${f.last}, for 80% power at a rescue share of ${round(f.share, 3)} (pilot at ${TRY2_BUDGET} on seeds 361–780, ${f.pilot.rescued} against ${f.pilot.lost}, shrunk with a = 4).`,
            decisionRule: `Support if p < ${f.alpha} with more rescues than losses; otherwise this try fails and ${round(100 * f.left, 2)}% is left for try 3. No looks before the end.`,
            plan: { kind: "sign", n: f.n, alpha: f.alpha, rescue: f.rate * f.share, loss: f.rate * (1 - f.share), budget: TRY2_PLAN_BUDGET },
          },
        })}
      />
    </div>
  );
}

export function Try2Result({ report: r, prediction }: { report: BudgetTryReport; prediction: PreregOutcome }) {
  const { t } = useT();
  const f = try2Plan();
  const pv = signTestP(r.selOnly, r.priorOnly);
  const outcome: PreregOutcome = r.selOnly > r.priorOnly && pv < f.alpha ? "clear" : r.selOnly > r.priorOnly ? "direction" : "reversed";
  const d = r.selOnly + r.priorOnly;
  const share = d ? r.selOnly / d : 0.5;
  const fifth = SELECTION_TESTS.find((x) => x.id === "fifth")!;
  const holm = sequenceHolm(3, "front", new Map([[1, signTestP(fifth.rescued, fifth.lost)], [2, pv]]));
  const ok = outcome === prediction;
  return (
    <div className="space-y-1" data-select-try2-result>
      <p className={ok ? "text-xs text-solution" : "text-xs text-warn"} data-select-try2-verdict={outcome} data-only={`${r.selOnly}/${r.priorOnly}`} data-p={round(pv, 5)} data-holm={`${round(holm.get(1)!, 4)}|${round(holm.get(2)!, 4)}`}>
        {t(
          `${outcome === "clear" ? `Try 2 passed: at budget ${r.budget} the rule rescued ${r.selOnly} and lost ${r.priorOnly} of ${r.instances} instances, p = ${round(pv, 4)}, below its share α = ${round(100 * f.alpha, 2)}%.` : outcome === "direction" ? `Try 2 failed by its rule: at budget ${r.budget} the rule rescued ${r.selOnly} and lost ${r.priorOnly} of ${r.instances} instances, p = ${round(pv, 4)}, not below its share α = ${round(100 * f.alpha, 2)}%.` : `Try 2 failed: at budget ${r.budget} the rule rescued ${r.selOnly} and lost ${r.priorOnly}, no more than the prior's first choice.`}${ok ? " — as you predicted." : " — not what you predicted."} The rescue share is ${round(share, 3)}, against the ${round(f.share, 3)} the plan was sized for. Within the sequence, weighted Holm (each try weighted by its planned share, try 3 not yet run) gives adjusted p-values of ${round(holm.get(1)!, 4)} for the fifth try and ${round(holm.get(2)!, 4)} for this one${holm.get(2)! < 0.05 ? ", so both stand" : holm.get(1)! < 0.05 ? ", so the fifth try stands and this one does not" : ""}. ${outcome === "clear" ? `The effect reaches at least to budget ${r.budget}.` : `Whether the effect reaches budget ${r.budget} stays open; ${round(100 * f.left, 2)}% is left for try 3.`}`,
          `${outcome === "clear" ? `第 2 次尝试通过：在预算 ${r.budget} 下，规则在 ${r.instances} 个实例中挽救 ${r.selOnly}、丢 ${r.priorOnly}，p = ${round(pv, 4)}，低于它的份额 α = ${round(100 * f.alpha, 2)}%。` : outcome === "direction" ? `第 2 次尝试按其规则不通过：在预算 ${r.budget} 下，规则在 ${r.instances} 个实例中挽救 ${r.selOnly}、丢 ${r.priorOnly}，p = ${round(pv, 4)}，没有低于它的份额 α = ${round(100 * f.alpha, 2)}%。` : `第 2 次尝试失败：在预算 ${r.budget} 下，规则挽救 ${r.selOnly}、丢 ${r.priorOnly}，不比先验的第一选择多。`}${ok ? "——与你的预测一致。" : "——与你的预测不同。"}挽救比例为 ${round(share, 3)}，计划所依据的为 ${round(f.share, 3)}。在序列内，加权 Holm 校正 (weighted Holm)（每次尝试按计划份额加权，第 3 次尚未运行）给出调整后 p 值：第五次尝试 ${round(holm.get(1)!, 4)}，本次 ${round(holm.get(2)!, 4)}${holm.get(2)! < 0.05 ? "，所以两者都成立" : holm.get(1)! < 0.05 ? "，所以第五次尝试成立而本次不成立" : ""}。${outcome === "clear" ? `效应至少延伸到预算 ${r.budget}。` : `效应是否延伸到预算 ${r.budget} 仍未确定；留给第 3 次尝试 ${round(100 * f.left, 2)}%。`}`,
        )}
      </p>
      <SaveToNotebook
        label={t("Save try 2's outcome to the notebook (it can fill the registered report)", "把第 2 次尝试的结果保存到笔记本（可用于填写注册报告）")}
        build={() => ({
          name: `Try 2 · selection rule at budget ${r.budget}, seeds ${r.testSeeds[0]}–${r.testSeeds[1]}`,
          module: "meta-reasoning",
          configuration: { test: "selectbudget", budget: r.budget, testSeeds: r.testSeeds, trainSeeds: r.trainSeeds, rule: r.rule, sequence: TRY2_PLAN_BUDGET },
          results: `Rule-only ${r.selOnly}, prior-only ${r.priorOnly} of ${r.instances} instances at budget ${r.budget}; sign test p = ${round(pv, 4)}.`,
          resultRows: [{ test: "try 2", wins: r.selOnly, losses: r.priorOnly, n: r.instances, looks: r.outcomes.map((x) => (x === 1 ? "+" : x === -1 ? "-" : "0")).join("") }],
        })}
      />
    </div>
  );
}

/** Try 3, the sequence's last share (front-loaded: 1.25%): the rule with h_FF = 6 moved to the other side of the split. */
export const TRY3_PLAN_BUDGET: AlphaBudget = { tries: 3, index: 3, rule: "front", name: "selection rule" };

/** Try 3's plan: a fixed sign test of the variant against the rule, sized from the exploratory pilot shrunk with a = 4. */
export function try3Plan() {
  const pilot = VARIANT_TESTS.find((x) => x.id === "v6pilot")!;
  const e = { id: "v6", rescued: pilot.rescued, lost: pilot.lost, seeds: pilot.seeds[1] - pilot.seeds[0] + 1 };
  const s = shrinkEvidence(e, 4);
  const rate = (e.rescued + e.lost) / e.seeds;
  const alpha = spendAlpha(TRY3_PLAN_BUDGET.tries, TRY3_PLAN_BUDGET.index, TRY3_PLAN_BUDGET.rule);
  const n = seedsForPower(rate * s.share, rate * (1 - s.share), 0.8, alpha)!;
  return { pilot, alpha, n, share: s.share, rate, power: signTestPower(n, rate * s.share, rate * (1 - s.share), alpha), left: budgetRemaining(TRY3_PLAN_BUDGET), start: TRY3_TEST[0], last: TRY3_TEST[0] + n - 1 };
}

export function Try3PlanView() {
  const { t } = useT();
  const f = try3Plan();
  const seeds = `${f.pilot.seeds[0]}–${f.pilot.seeds[1]}`;
  return (
    <div className="space-y-1" data-select-try3-plan={`${f.n}|${f.alpha}|${f.start}|${f.last}|${round(100 * f.power, 1)}`}>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Plan: try 3 of 3 in the sequence ("${TRY3_PLAN_BUDGET.name}"), its last share, so α = ${round(100 * f.alpha, 2)}% two-sided; the variant moves the split from 5.5 to ${TRY3_THRESHOLD}, so it differs from the rule only where h_FF = 6. Pilot on the fifth try's seeds ${seeds} (exploratory: the pattern was seen there): ${f.pilot.rescued} only the variant solves, ${f.pilot.lost} only the rule, shrunk with a = 4 to a share of ${round(f.share, 3)}, ${round(1000 * f.rate, 1)} disagreements per 1,000 seeds; ${f.n} fresh seeds (${f.start}–${f.last}) for ${round(100 * f.power, 1)}% power. After it, ${round(100 * f.left, 2)}% is left: the sequence is spent.`,
          `计划：序列（“选择规则 (${TRY3_PLAN_BUDGET.name})”）的 3 次中的第 3 次，即最后一份，所以 α = ${round(100 * f.alpha, 2)}%（双侧）；变体把切分点从 5.5 移到 ${TRY3_THRESHOLD}，所以它只在 h_FF = 6 处与原规则不同。在第五次尝试的种子 ${seeds} 上的预实验（探索性：模式正是在那里看到的）：只有变体能解出 ${f.pilot.rescued} 个，只有原规则能解出 ${f.pilot.lost} 个，以 a = 4 收缩为比例 ${round(f.share, 3)}，每 1,000 个种子 ${round(1000 * f.rate, 1)} 次分歧；${f.n} 个新种子（${f.start}–${f.last}），功效 ${round(100 * f.power, 1)}%。之后剩下 ${round(100 * f.left, 2)}%：序列的预算用完了。`,
        )}
      </p>
      <SaveToNotebook
        label={t("Save try 3 as a ready-to-lock pre-registration", "把第 3 次尝试保存为可锁定的预注册")}
        build={() => ({
          name: `Try 3 plan · rule with h_FF = 6 moved (threshold ${TRY3_THRESHOLD}), seeds ${f.start}–${f.last}`,
          module: "meta-reasoning",
          configuration: { test: "selectvariant", threshold: TRY3_THRESHOLD, pilot: { rescued: f.pilot.rescued, lost: f.pilot.lost, seeds: f.pilot.seeds }, a: 4, sequence: TRY3_PLAN_BUDGET, seeds: [f.start, f.last] },
          prereg: {
            ...emptyPrereg(),
            hypothesis: `At budget 250 on the larger towers, the selection rule with its threshold moved from 5.5 to ${TRY3_THRESHOLD} (so instances with h_FF = 6 change side) solves more instances than the rule as fixed on seeds 1–180, on fresh seeds.`,
            test: `Exact paired sign test on the instances where only one of the two rules' members solves, two-sided, α = ${f.alpha}: try 3 of 3 sharing a 5% budget, front-loaded (2.5%, 1.25%, 1.25%).`,
            sampleSize: `${f.n} fresh seeds, ${f.start}–${f.last}, for 80% power at a share of ${round(f.share, 3)} (exploratory pilot on seeds ${seeds}, ${f.pilot.rescued} against ${f.pilot.lost}, shrunk with a = 4).`,
            decisionRule: `Support if p < ${f.alpha} with more instances only the variant solves; otherwise this try fails. It is the sequence's last share, so nothing is left after it. No looks before the end.`,
            plan: { kind: "sign", n: f.n, alpha: f.alpha, rescue: f.rate * f.share, loss: f.rate * (1 - f.share), budget: TRY3_PLAN_BUDGET },
          },
        })}
      />
    </div>
  );
}

/** Weighted Holm over the whole sequence, with try 3's p-value given or still untried. */
export function sequenceAdjusted(p3?: number) {
  const fifth = SELECTION_TESTS.find((x) => x.id === "fifth")!;
  const try2 = SELECTION_TESTS.find((x) => x.id === "try2")!;
  const ps = new Map([[1, signTestP(fifth.rescued, fifth.lost)], [2, signTestP(try2.rescued, try2.lost)]]);
  if (p3 !== undefined) ps.set(3, p3);
  return sequenceHolm(3, "front", ps);
}

export function Try3Result({ report: r, prediction }: { report: VariantReport; prediction: PreregOutcome }) {
  const { t } = useT();
  const f = try3Plan();
  const pv = signTestP(r.variantOnly, r.originalOnly);
  const outcome: PreregOutcome = r.variantOnly > r.originalOnly && pv < f.alpha ? "clear" : r.variantOnly > r.originalOnly ? "direction" : "reversed";
  const d = r.variantOnly + r.originalOnly;
  const share = d ? r.variantOnly / d : 0.5;
  const holm = sequenceAdjusted(pv);
  const h = [1, 2, 3].map((i) => round(holm.get(i)!, 4));
  const stand = [1, 2, 3].filter((i) => holm.get(i)! < 0.05).length;
  const ok = outcome === prediction;
  return (
    <div className="space-y-1" data-select-try3-result>
      <p className={ok ? "text-xs text-solution" : "text-xs text-warn"} data-select-try3-verdict={outcome} data-only={`${r.variantOnly}/${r.originalOnly}`} data-differ={r.differ} data-p={round(pv, 5)} data-holm={h.join("|")}>
        {t(
          `${outcome === "clear" ? `Try 3 passed: the two rules picked differently on ${r.differ} of ${r.instances} instances; only the variant's choice solved ${r.variantOnly} and only the rule's ${r.originalOnly}, p = ${round(pv, 5)}, below its share α = ${round(100 * f.alpha, 2)}%.` : outcome === "direction" ? `Try 3 failed by its rule: on ${r.differ} differing instances only the variant's choice solved ${r.variantOnly} and only the rule's ${r.originalOnly}, p = ${round(pv, 4)}, not below its share α = ${round(100 * f.alpha, 2)}%.` : `Try 3 failed: only the variant's choice solved ${r.variantOnly} and only the rule's ${r.originalOnly}, no more.`}${ok ? " — as you predicted." : " — not what you predicted."} The share is ${round(share, 3)}, against the ${round(f.share, 3)} the plan was sized for. Weighted Holm over the whole sequence gives adjusted p-values of ${h.join(", ")} for tries 1, 2 and 3, so ${stand === 3 ? "all three stand" : `${stand} of 3 stand`}. The sequence's 5% is now spent; any further test of this rule needs a new, planned budget.`,
          `${outcome === "clear" ? `第 3 次尝试通过：两条规则在 ${r.instances} 个实例中的 ${r.differ} 个上选择不同；只有变体的选择能解出 ${r.variantOnly} 个，只有原规则的 ${r.originalOnly} 个，p = ${round(pv, 5)}，低于它的份额 α = ${round(100 * f.alpha, 2)}%。` : outcome === "direction" ? `第 3 次尝试按其规则不通过：在 ${r.differ} 个选择不同的实例上，只有变体的选择能解出 ${r.variantOnly} 个，只有原规则的 ${r.originalOnly} 个，p = ${round(pv, 4)}，没有低于它的份额 α = ${round(100 * f.alpha, 2)}%。` : `第 3 次尝试失败：只有变体的选择能解出 ${r.variantOnly} 个，只有原规则的 ${r.originalOnly} 个，并不更多。`}${ok ? "——与你的预测一致。" : "——与你的预测不同。"}比例为 ${round(share, 3)}，计划所依据的为 ${round(f.share, 3)}。对整个序列做加权 Holm 校正 (weighted Holm)，第 1、2、3 次尝试的调整后 p 值为 ${h.join("、")}，所以${stand === 3 ? "三次都成立" : `3 次中 ${stand} 次成立`}。序列的 5% 现在已经用完；对这条规则的任何进一步检验都需要一份新的、事先计划的预算。`,
        )}
      </p>
      <SaveToNotebook
        label={t("Save try 3's outcome to the notebook (it can fill the registered report)", "把第 3 次尝试的结果保存到笔记本（可用于填写注册报告）")}
        build={() => ({
          name: `Try 3 · rule with h_FF = 6 moved, seeds ${r.testSeeds[0]}–${r.testSeeds[1]}`,
          module: "meta-reasoning",
          configuration: { test: "selectvariant", testSeeds: r.testSeeds, rule: r.rule, variant: r.variant, sequence: TRY3_PLAN_BUDGET },
          results: `Variant-only ${r.variantOnly}, rule-only ${r.originalOnly} of ${r.instances} instances (${r.differ} picked differently); sign test p = ${round(pv, 5)}.`,
          resultRows: [{ test: "try 3", wins: r.variantOnly, losses: r.originalOnly, n: r.instances, looks: r.outcomes.map((x) => (x === 1 ? "+" : x === -1 ? "-" : "0")).join("") }],
        })}
      />
    </div>
  );
}

export type CurveOutcome = "falls" | "flat" | "rises";

/** The share's trend from the first budget to the last: a change of more than 0.05 counts as falling or rising. */
export function curveTrend(rows: readonly { rescued: number; lost: number }[]): CurveOutcome {
  const share = (x: { rescued: number; lost: number }) => x.rescued / Math.max(1, x.rescued + x.lost);
  const dlt = share(rows[rows.length - 1]) - share(rows[0]);
  return dlt < -0.05 ? "falls" : dlt > 0.05 ? "rises" : "flat";
}

/** Rule-only / prior-only at each budget from a boundary-style report, with the share and its 95% Wilson interval. */
export function curveRows(r: BoundaryReport) {
  return r.rows.map((x) => {
    const d = x.selOnly + x.priorOnly;
    const w = wilson(x.selOnly, d) ?? { lo: 0, hi: 1 };
    return { budget: x.budget, rescued: x.selOnly, lost: x.priorOnly, share: d ? x.selOnly / d : 0.5, lo: w.lo, hi: w.hi };
  });
}

export function BudgetCurveView({ report, prediction, seeds = CURVE_TEST, improved = false }: { report: BoundaryReport; prediction: CurveOutcome; seeds?: [number, number]; improved?: boolean }) {
  const { t } = useT();
  const rows = curveRows(report);
  const trend = curveTrend(rows);
  const ok = trend === prediction;
  const tip = (i: number) => {
    const x = rows[i];
    return t(
      `Budget ${x.budget}: rule-only ${x.rescued}, prior-only ${x.lost}; share ${round(x.share, 3)} (95% interval ${round(x.lo, 2)}–${round(x.hi, 2)})`,
      `预算 ${x.budget}：只有规则 ${x.rescued}，只有先验 ${x.lost}；比例 ${round(x.share, 3)}（95% 区间 ${round(x.lo, 2)}–${round(x.hi, 2)}）`,
    );
  };
  const first = rows[0],
    last = rows[rows.length - 1];
  const overlap = last.hi >= first.lo;
  return (
    <div className="space-y-2" data-select-curve-result={improved ? "improved" : "rule"} data-outcome={trend} data-rows={rows.map((x) => `${x.budget}:${x.rescued}/${x.lost}`).join("|")}>
      <p className={ok ? "text-xs text-solution" : "text-xs text-warn"}>
        {t(
          `On ${report.instances} instances from seeds ${seeds[0]}–${seeds[1]}, the ${improved ? "improved rule's" : "rescue"} share ${trend === "falls" ? "falls" : trend === "rises" ? "rises" : "stays about level"} from ${round(first.share, 2)} at ${first.budget} to ${round(last.share, 2)} at ${last.budget}${ok ? " — as you predicted." : " — not what you predicted."} The disagreements thin out too (${first.rescued + first.lost} to ${last.rescued + last.lost}): with more budget both choices solve more of the same towers. This is an estimate, not a test: ${overlap ? "the intervals at the two ends overlap, so the decline is suggestive rather than shown, and" : ""} every budget is read off the same seeds, so the points are not independent. ${rows.every((x) => x.lo > 0.5) ? "Every interval lies above one half." : rows.every((x) => x.share > 0.5) ? "No budget here has a share below one half." : "At some budget the share is below one half."}${improved ? ` Against the original rule's curve on seeds ${CURVE_TEST[0]}–${CURVE_TEST[1]} (${CURVE_ROWS.map((x) => round(x.rescued / (x.rescued + x.lost), 2)).join(", ")}), each budget's share is ${rows.every((x, i) => CURVE_ROWS[i] && x.share > CURVE_ROWS[i].rescued / (CURVE_ROWS[i].rescued + CURVE_ROWS[i].lost)) ? "higher" : "not always higher"}; the two sets of seeds differ, so this compares estimates, not instances.` : ""}`,
          `在种子 ${seeds[0]}–${seeds[1]} 的 ${report.instances} 个实例上，${improved ? "改进规则的" : "挽救"}比例从 ${first.budget} 下的 ${round(first.share, 2)} ${trend === "falls" ? "降到" : trend === "rises" ? "升到" : "大致持平到"} ${last.budget} 下的 ${round(last.share, 2)}${ok ? "——与你的预测一致。" : "——与你的预测不同。"}分歧也变少了（${first.rescued + first.lost} 到 ${last.rescued + last.lost}）：预算更多时，两种选择都能解出更多相同的积木塔。这是估计，不是检验：${overlap ? "两端的区间重叠，所以下降只是提示而非证实，而且" : ""}每个预算都读自同一批种子，所以这些点并不独立。${rows.every((x) => x.lo > 0.5) ? "每个区间都在一半以上。" : rows.every((x) => x.share > 0.5) ? "这里没有哪个预算的比例低于一半。" : "某个预算下比例低于一半。"}${improved ? `与原规则在种子 ${CURVE_TEST[0]}–${CURVE_TEST[1]} 上的曲线（${CURVE_ROWS.map((x) => round(x.rescued / (x.rescued + x.lost), 2)).join("、")}）相比，每个预算的比例${rows.every((x, i) => CURVE_ROWS[i] && x.share > CURVE_ROWS[i].rescued / (CURVE_ROWS[i].rescued + CURVE_ROWS[i].lost)) ? "都更高" : "并不总是更高"}；两批种子不同，所以这是在比较估计，而不是实例。` : ""}`,
        )}
      </p>
      <RateChart
        ratios={rows.map((x) => x.budget)}
        series={[
          { name: t("rescue share", "挽救比例"), color: "var(--series-1)", rates: rows.map((x) => x.share) },
          { name: t("95% interval, low end", "95% 区间下端"), color: "var(--series-2)", rates: rows.map((x) => x.lo), style: 1 },
          { name: t("95% interval, high end", "95% 区间上端"), color: "var(--series-2)", rates: rows.map((x) => x.hi), style: 1 },
        ]}
        tip={tip}
        tickLabel={(i) => String(rows[i].budget)}
        xLabel={t("budget", "预算")}
        refLine={{ rate: 0.5, label: t("no effect (0.5)", "无效应 (0.5)") }}
        label={t(
          `Line chart: the ${improved ? "improved rule's" : "rule's rescue"} share at budgets ${rows.map((x) => x.budget).join(", ")} on seeds ${seeds[0]}–${seeds[1]}: ${rows.map((x) => round(x.share, 2)).join(", ")}, with 95% Wilson intervals; the dashed line is 0.5, no effect. Tab to a budget for its values.`,
          `折线图：${improved ? "改进规则" : "规则"}在种子 ${seeds[0]}–${seeds[1]} 上、预算 ${rows.map((x) => x.budget).join("、")} 下的挽救比例：${rows.map((x) => round(x.share, 2)).join("、")}，附 95% Wilson 区间；虚线为 0.5，即无效应。用制表键 (Tab) 移到某个预算可查看数值。`,
        )}
        data={improved ? "impcurve" : "selcurve"}
      />
      <table className="w-full max-w-md font-mono text-[11px]">
        <caption className="sr-only">{t("Rescue share at each budget", "各预算下的挽救比例")}</caption>
        <thead>
          <tr className="text-left text-muted">
            <th className="pr-2 font-normal">{t("budget", "预算")}</th>
            <th className="pr-2 font-normal">{t("rule only", "只有规则")}</th>
            <th className="pr-2 font-normal">{t("prior only", "只有先验")}</th>
            <th className="pr-2 font-normal">{t("share", "比例")}</th>
            <th className="font-normal">{t("95% interval", "95% 区间")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.budget} data-curve-row={x.budget}>
              <td className="pr-2">{x.budget}</td>
              <td className="pr-2">{x.rescued}</td>
              <td className="pr-2">{x.lost}</td>
              <td className="pr-2">{round(x.share, 3)}</td>
              <td>
                {round(x.lo, 2)}–{round(x.hi, 2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <CurveByFF report={report} />
    </div>
  );
}

/** The curve's rescues and losses split by h_FF(start): an exploratory look at where the rule's edge fades. */
/** Both recorded curves side by side: the same budgets, different fresh seeds, so a comparison of estimates. */
export function curvesCompared() {
  const one = (x: { budget: number; rescued: number; lost: number }) => {
    const w = wilson(x.rescued, x.rescued + x.lost)!;
    return { share: x.rescued / (x.rescued + x.lost), lo: w.lo, hi: w.hi };
  };
  return CURVE_ROWS.map((x, i) => {
    const imp = IMPROVED_CURVE_ROWS[i];
    const a = one(x),
      b = one(imp);
    return { budget: x.budget, rule: { ...x, ...a }, improved: { ...imp, ...b }, overlap: a.hi >= b.lo && b.hi >= a.lo, ff7: { rule: CURVE_FF7.rule[i], improved: CURVE_FF7.improved[i] } };
  });
}

export function CurvesComparedView() {
  const { t } = useT();
  const rows = curvesCompared();
  const fl = (c: [number, number]) => `${c[0]}/${c[1]}`;
  const tip = (i: number) => {
    const x = rows[i];
    return t(
      `Budget ${x.budget}: original rule ${round(x.rule.share, 2)} (${round(x.rule.lo, 2)}–${round(x.rule.hi, 2)}); improved rule ${round(x.improved.share, 2)} (${round(x.improved.lo, 2)}–${round(x.improved.hi, 2)}); at h_FF = 7, ${fl(x.ff7.rule)} and ${fl(x.ff7.improved)}`,
      `预算 ${x.budget}：原规则 ${round(x.rule.share, 2)}（${round(x.rule.lo, 2)}–${round(x.rule.hi, 2)}）；改进规则 ${round(x.improved.share, 2)}（${round(x.improved.lo, 2)}–${round(x.improved.hi, 2)}）；在 h_FF = 7 处为 ${fl(x.ff7.rule)} 和 ${fl(x.ff7.improved)}`,
    );
  };
  const nOverlap = rows.filter((x) => x.overlap).length;
  const last = rows[rows.length - 1];
  return (
    <div className="space-y-2" data-select-curves-compared={rows.map((x) => `${x.budget}:${round(x.rule.share, 2)}:${round(x.improved.share, 2)}:${x.overlap ? 1 : 0}`).join("|")}>
      <p className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Both curves, from the recorded runs", "两条曲线，来自记录的运行")}</p>
      <p className="text-xs text-muted">
        {t(
          `The original rule (seeds ${CURVE_TEST[0]}–${CURVE_TEST[1]}) and the improved rule (seeds ${IMPROVED_CURVE_TEST[0]}–${IMPROVED_CURVE_TEST[1]}) against the prior at the same five budgets; rerun either in its block. The improved rule's share is higher at every budget, but the seeds differ, so these are two estimates side by side, not a paired comparison. Their 95% intervals overlap at ${nOverlap} of ${rows.length} budgets. Both shares fall as the budget grows. At h_FF = 7, above both splits, the two rules make the same choice, and both lose more there as the budget grows: the original from ${fl(rows[0].ff7.rule)} to ${fl(last.ff7.rule)}, the improved from ${fl(rows[0].ff7.improved)} to ${fl(last.ff7.improved)} (rescued/lost). So the decline there is not about where the split sits: with more budget, the prior's first choice solves towers in that cell that the rule's choice does not. This look was chosen after seeing the curves, so it suggests rather than shows.`,
          `原规则（种子 ${CURVE_TEST[0]}–${CURVE_TEST[1]}）与改进规则（种子 ${IMPROVED_CURVE_TEST[0]}–${IMPROVED_CURVE_TEST[1]}）在同样五个预算下对先验；可在各自的区块中重新运行。改进规则的比例在每个预算下都更高，但种子不同，所以这是并排的两个估计，而不是配对比较。它们的 95% 区间在 ${rows.length} 个预算中的 ${nOverlap} 个上重叠。两个比例都随预算增加而下降。在两个切分点之上的 h_FF = 7 处，两条规则做出相同的选择，而且预算越多，两者在那里输得越多：原规则从 ${fl(rows[0].ff7.rule)} 到 ${fl(last.ff7.rule)}，改进规则从 ${fl(rows[0].ff7.improved)} 到 ${fl(last.ff7.improved)}（挽救/损失）。所以那里的下降与切分点的位置无关：预算更多时，先验的第一选择能解出该格中规则的选择解不出的积木塔。这一看法是在看到曲线之后选的，所以它只是提示而非证实。`,
        )}
      </p>
      <RateChart
        ratios={rows.map((x) => x.budget)}
        series={[
          { name: t("original rule", "原规则"), color: "var(--series-1)", rates: rows.map((x) => x.rule.share), style: 0 },
          { name: t("original, 95% low end", "原规则 95% 区间下端"), color: "var(--series-1)", rates: rows.map((x) => x.rule.lo), style: 1 },
          { name: t("original, 95% high end", "原规则 95% 区间上端"), color: "var(--series-1)", rates: rows.map((x) => x.rule.hi), style: 1 },
          { name: t("improved rule", "改进规则"), color: "var(--series-2)", rates: rows.map((x) => x.improved.share), style: 2 },
          { name: t("improved, 95% low end", "改进规则 95% 区间下端"), color: "var(--series-2)", rates: rows.map((x) => x.improved.lo), style: 1 },
          { name: t("improved, 95% high end", "改进规则 95% 区间上端"), color: "var(--series-2)", rates: rows.map((x) => x.improved.hi), style: 1 },
        ]}
        tip={tip}
        tickLabel={(i) => String(rows[i].budget)}
        xLabel={t("budget", "预算")}
        refLine={{ rate: 0.5, label: t("no effect (0.5)", "无效应 (0.5)") }}
        label={t(
          `Line chart: the rescue share against the prior at budgets ${rows.map((x) => x.budget).join(", ")}, for the original rule (${rows.map((x) => round(x.rule.share, 2)).join(", ")}) and the improved rule (${rows.map((x) => round(x.improved.share, 2)).join(", ")}), each with dashed 95% Wilson interval ends; the dashed line is 0.5, no effect. Tab to a budget for its values.`,
          `折线图：预算 ${rows.map((x) => x.budget).join("、")} 下对先验的挽救比例，原规则为 ${rows.map((x) => round(x.rule.share, 2)).join("、")}，改进规则为 ${rows.map((x) => round(x.improved.share, 2)).join("、")}，各附虚线的 95% Wilson 区间两端；虚线 0.5 为无效应。用制表键 (Tab) 移到某个预算可查看数值。`,
        )}
        data="bothcurves"
      />
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Both curves by budget", "按预算的两条曲线")}>
        <table className="font-mono text-[11px]">
          <caption className="sr-only">{t("Share and 95% interval of each rule, and its h_FF = 7 cell, at each budget", "各预算下每条规则的比例、95% 区间及其 h_FF = 7 一格")}</caption>
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">{t("budget", "预算")}</th>
              <th className="pr-3 font-normal">{t("original", "原规则")}</th>
              <th className="pr-3 font-normal">{t("improved", "改进规则")}</th>
              <th className="pr-3 font-normal">{t("h_FF = 7, original", "h_FF = 7，原规则")}</th>
              <th className="pr-3 font-normal">{t("h_FF = 7, improved", "h_FF = 7，改进规则")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.budget} data-compared-row={x.budget} data-ff7={`${fl(x.ff7.rule)}|${fl(x.ff7.improved)}`}>
                <td className="pr-3">{x.budget}</td>
                <td className="pr-3">
                  {round(x.rule.share, 2)} ({round(x.rule.lo, 2)}–{round(x.rule.hi, 2)})
                </td>
                <td className="pr-3">
                  {round(x.improved.share, 2)} ({round(x.improved.lo, 2)}–{round(x.improved.hi, 2)})
                </td>
                <td className="pr-3">{fl(x.ff7.rule)}</td>
                <td className="pr-3">{fl(x.ff7.improved)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export type CellOutcome = "most" | "some" | "rare";
export const cellBand = (share: number): CellOutcome => (share > 0.5 ? "most" : share >= 0.1 ? "some" : "rare");

/** The cell's disagreement towers sorted into bands of work for each choice: under 250, 250 up to the top budget, or not solved by it. */
export function cellBands(rows: CellRow[], low = 250) {
  const band = (w: number | null) => (w === null ? 2 : w < low ? 0 : 1);
  const grid = [0, 1, 2].map(() => [0, 0, 0]);
  for (const r of rows) grid[band(r.workRule)][band(r.workPrior)]++;
  const prior = [0, 1, 2].map((j) => grid.reduce((a, row) => a + row[j], 0));
  return { grid, prior };
}

export function CellLookView({ report: r, prediction }: { report: CellLook; prediction: CellOutcome }) {
  const { t } = useT();
  const memberName: Record<MemberId, string> = { gc: t("goal-count greedy", "目标计数贪心"), ff: t("h_FF greedy", "h_FF 贪心"), lmcut: t("A* · LM-cut", "A* · LM-cut") };
  const counts = r.budgets.map((b) => ({ b, ...cellCounts(r.rows, b) }));
  const first = counts[0],
    last = counts[counts.length - 1];
  const top = Math.max(...r.budgets);
  const picks = r.priorPicks;
  const other = (Object.keys(picks) as MemberId[]).filter((x) => x !== r.rule.above && picks[x] > 0);
  const differ = r.rows.length;
  const share = r.inCell ? differ / r.inCell : 0;
  const band = cellBand(share);
  const ok = band === prediction;
  const { grid, prior } = cellBands(r.rows, first.b);
  const improved = r.rule.threshold !== 5.5;
  const bands = [t(`under ${first.b}`, `少于 ${first.b}`), t(`${first.b} to ${top}`, `${first.b} 到 ${top}`), t(`not by ${top}`, `${top} 内未解出`)];
  return (
    <div className="space-y-2" data-select-cell-result={improved ? "improved" : "rule"} data-outcome={band} data-picks={`${picks.gc}/${picks.ff}/${picks.lmcut}`} data-cell-counts={counts.map((c) => `${c.rescued}/${c.lost}`).join("|")} data-prior-bands={prior.join("|")}>
      <p className={ok ? "text-xs text-solution" : "text-xs text-warn"}>
        {t(
          `Of ${r.instances} towers on seeds ${r.testSeeds[0]}–${r.testSeeds[1]}, ${r.inCell} start at h_FF = ${r.ff}, above the ${improved ? "improved" : "original"} rule's split (${r.rule.threshold}), so the rule always picks ${memberName[r.rule.above]} there. The prior picks something else on ${differ} of them (${round(100 * share, 0)}%: ${other.map((x) => `${memberName[x]} ${picks[x]}`).join(", ") || "none"})${ok ? " — as you predicted." : " — not what you predicted."} Only these ${differ} can be rescued or lost. On them the prior's choice solves ${prior[0]} with less than ${first.b} work, ${prior[1]} only with ${first.b} to ${top}, and fails ${prior[2]} by ${top}. The middle group drives the turn from ${first.rescued}/${first.lost} at ${first.b} to ${last.rescued}/${last.lost} at ${last.b} (rescued/lost). At ${first.b} the prior's choice has not finished them, so a fast rule choice counts as a rescue. By ${top} it has, so they become ties, or losses where the rule's choice fails. An exploratory look, chosen after seeing the curve.`,
          `在种子 ${r.testSeeds[0]}–${r.testSeeds[1]} 的 ${r.instances} 个积木塔中，有 ${r.inCell} 个从 h_FF = ${r.ff} 开始，高于${improved ? "改进" : "原"}规则的切分点（${r.rule.threshold}），所以规则在那里总是选择${memberName[r.rule.above]}。先验在其中 ${differ} 个上选择了别的（${round(100 * share, 0)}%：${other.map((x) => `${memberName[x]} ${picks[x]}`).join("，") || "无"}）${ok ? "——与你的预测一致。" : "——与你的预测不同。"}只有这 ${differ} 个可能被挽救或损失。在它们上面，先验的选择以少于 ${first.b} 的工作量解出 ${prior[0]} 个，只有用 ${first.b} 到 ${top} 才解出 ${prior[1]} 个，到 ${top} 仍未解出 ${prior[2]} 个。中间这一组带来了从 ${first.b} 下 ${first.rescued}/${first.lost} 到 ${last.b} 下 ${last.rescued}/${last.lost} 的转变（挽救/损失）：在 ${first.b} 下先验的选择还没解完它们，所以规则的快速选择算作挽救；到 ${top} 时它解完了，于是变成平局，或在规则的选择失败时变成损失。这是在看到曲线之后选的探索性观察。`,
        )}
      </p>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Work bands of both choices", "两种选择的工作量区间")}>
        <table className="font-mono text-[11px]">
          <caption className="sr-only">{t(`Towers where the choices differ, by the work the rule's choice (rows) and the prior's choice (columns) need`, `选择不同的积木塔，按规则的选择（行）和先验的选择（列）所需的工作量`)}</caption>
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">{t("rule's choice ↓ / prior's choice →", "规则的选择 ↓ / 先验的选择 →")}</th>
              {bands.map((x) => (
                <th key={x} className="pr-3 font-normal">
                  {x}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.map((row, i) => (
              <tr key={i} data-cell-band={i} data-cells={row.join("|")}>
                <td className="pr-3 text-muted">{bands[i]}</td>
                {row.map((n, j) => (
                  <td key={j} className="pr-3">
                    {n}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {counts.map((c) => t(`${c.b}: ${c.rescued}/${c.lost}`, `${c.b}：${c.rescued}/${c.lost}`)).join(" · ")}
      </p>
    </div>
  );
}

export function curveSides(r: BoundaryReport, split = 5.5) {
  return r.rows.map((x) => {
    const side = (below: boolean) => (x.byFF ?? []).filter((c) => (c.ff <= split) === below).reduce((a, c) => ({ rescued: a.rescued + c.rescued, lost: a.lost + c.lost }), { rescued: 0, lost: 0 });
    return { budget: x.budget, below: side(true), above: side(false) };
  });
}

export function CurveByFF({ report: r }: { report: BoundaryReport }) {
  const { t } = useT();
  if (!r.rows.every((x) => x.byFF)) return null;
  const ffs = [...new Set(r.rows.flatMap((x) => x.byFF!.map((c) => c.ff)))].sort((a, b) => a - b);
  const cell = (b: number, ff: number) => r.rows.find((x) => x.budget === b)!.byFF!.find((c) => c.ff === ff) ?? { ff, rescued: 0, lost: 0 };
  const sides = curveSides(r, r.rule.threshold);
  const first = sides[0],
    last = sides[sides.length - 1];
  const lostMost = ffs.map((ff) => ({ ff, swing: cell(r.rows[r.rows.length - 1].budget, ff).lost - cell(r.rows[r.rows.length - 1].budget, ff).rescued - (cell(r.rows[0].budget, ff).lost - cell(r.rows[0].budget, ff).rescued) })).reduce((a, x) => (x.swing > a.swing ? x : a));
  const fl = (x: { rescued: number; lost: number }) => `${x.rescued}/${x.lost}`;
  return (
    <div className="space-y-1" data-select-curve-ff={sides.map((x) => `${x.budget}:${fl(x.below)}:${fl(x.above)}`).join("|")} data-swing={lostMost.ff}>
      <p className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Exploratory: where the edge fades", "探索性：优势在哪里消退")}</p>
      <p className="text-xs text-muted">
        {t(
          `Split by h_FF(start), a look chosen after seeing the curve, so it suggests rather than shows. Below the split (h_FF ≤ ${r.rule.threshold}) the rule rescues ${fl(first.below)} at ${first.budget} and ${fl(last.below)} at ${last.budget} (rescued/lost); above it, ${fl(first.above)} and ${fl(last.above)}. The biggest swing is at h_FF = ${lostMost.ff}, from ${fl(cell(r.rows[0].budget, lostMost.ff))} to ${fl(cell(r.rows[r.rows.length - 1].budget, lostMost.ff))}.`,
          `按 h_FF(start) 拆分；这一看法是在看到曲线之后选的，所以它只是提示而非证实。在切分点以下（h_FF ≤ ${r.rule.threshold}），规则在 ${first.budget} 下为 ${fl(first.below)}，在 ${last.budget} 下为 ${fl(last.below)}（挽救/损失）；在切分点以上为 ${fl(first.above)} 和 ${fl(last.above)}。变化最大的是 h_FF = ${lostMost.ff}，从 ${fl(cell(r.rows[0].budget, lostMost.ff))} 变为 ${fl(cell(r.rows[r.rows.length - 1].budget, lostMost.ff))}。`,
        )}
      </p>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Rescued/lost by h_FF and budget", "按 h_FF 和预算的挽救/损失")}>
        <table className="font-mono text-[11px]">
          <caption className="sr-only">{t("Rescued/lost by h_FF at the start (rows) and budget (columns)", "按起点 h_FF（行）和预算（列）的挽救/损失")}</caption>
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">h_FF</th>
              {r.rows.map((x) => (
                <th key={x.budget} className="pr-3 font-normal">
                  {x.budget}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ffs.map((ff) => (
              <tr key={ff} data-ff-row={ff} data-cells={r.rows.map((x) => fl(cell(x.budget, ff))).join("|")} className={ff <= r.rule.threshold ? "" : "text-muted"}>
                <td className="pr-3">{ff}</td>
                {r.rows.map((x) => (
                  <td key={x.budget} className="pr-3">
                    {fl(cell(x.budget, ff))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const md = (x: number, d = 3) => String(round(x, d));
const mdp = (p: number) => (p < 0.0001 ? p.toExponential(1) : md(p, 4));

/**
 * The selection study on one page of Markdown, built from the recorded counts: what was planned, every test with its
 * share and p-value, the planned sequence with its weighted Holm, the estimation curve, and the exploratory looks set
 * apart at the end. In English only, like the notebook's other exports.
 */
type Tr = (en: string, zh: string) => string;
const english: Tr = (en) => en;

export function selectionStudyMarkdown(t: Tr = english): string {
  const by = (id: string) => SELECTION_TESTS.find((x) => x.id === id)!;
  const lab = (x: { label: { en: string; zh: string } }) => t(x.label.en, x.label.zh);
  const row = (label: string, r: number, l: number, p?: number) => `| ${label} | ${r} | ${l} | ${md(r / Math.max(1, r + l), 2)} | ${p === undefined ? "—" : mdp(p)} |`;
  const pre = SELECTION_TESTS.filter((x) => x.kind === "preregistered" && ["prereg", "powered", "replication", "sequential"].includes(x.id));
  const try3 = VARIANT_TESTS.find((x) => x.id === "try3")!;
  const pilot3 = VARIANT_TESTS.find((x) => x.id === "v6pilot")!;
  const imp = IMPROVED_TESTS.find((x) => x.id === "improved1")!;
  const imp2 = IMPROVED_TESTS.find((x) => x.id === "improved2")!;
  const impEst = IMPROVED_TESTS.find((x) => x.id === "improvedest")!;
  const impPilot = IMPROVED_TESTS.find((x) => x.id === "improvedpilot")!;
  const impPilot300 = IMPROVED_TESTS.find((x) => x.id === "improved300pilot")!;
  const imp3 = IMPROVED_TESTS.find((x) => x.id === "improved3")!;
  const imp4 = IMPROVED_TESTS.find((x) => x.id === "improved4")!;
  const h34 = sequenceHolm(2, "front", new Map([[1, signTestP(imp3.rescued, imp3.lost)], [2, signTestP(imp4.rescued, imp4.lost)]]));
  const tw1 = IMPROVED_TESTS.find((x) => x.id === "threeway1")!;
  const tw2 = IMPROVED_TESTS.find((x) => x.id === "threeway2")!;
  const twp = threeWayPlan();
  const twp2 = threeWayPlan(2);
  const tw3 = IMPROVED_TESTS.find((x) => x.id === "threeway325")!;
  const twp3 = threeWayPlan(3);
  const sz = IMPROVED_TESTS.find((x) => x.id === "size450")!;
  const szp = sizeTestPlan();
  const s10 = IMPROVED_TESTS.find((x) => x.id === "size10")!;
  const s10p = sizeTestPlan(10);
  const lt7 = IMPROVED_TESTS.find((x) => x.id === "lowtail7")!;
  const lt7p = sizeTestPlan(7);
  const twHolm = sequenceHolm(2, "front", new Map([[1, signTestP(tw1.rescued, tw1.lost)], [2, signTestP(tw2.rescued, tw2.lost)]]));
  const ih = sequenceHolm(2, "front", new Map([[1, signTestP(imp.rescued, imp.lost)], [2, signTestP(imp2.rescued, imp2.lost)]]));
  const ew = wilson(impEst.rescued, impEst.rescued + impEst.lost)!;
  const p3 = signTestP(try3.rescued, try3.lost);
  const holm = sequenceAdjusted(p3);
  const seq = [
    { i: 1, name: t("Fifth try: rule vs prior at budget 250, seeds 1533–2652", "第五次尝试：规则对先验，预算 250，种子 1533–2652"), r: by("fifth").rescued, l: by("fifth").lost, a: spendAlpha(3, 1, "front") },
    { i: 2, name: t(`Try 2: rule vs prior at budget ${TRY2_BUDGET}, seeds ${TRY2_TEST[0]}–${TRY2_TEST[1]}`, `第 2 次尝试：规则对先验，预算 ${TRY2_BUDGET}，种子 ${TRY2_TEST[0]}–${TRY2_TEST[1]}`), r: by("try2").rescued, l: by("try2").lost, a: spendAlpha(3, 2, "front") },
    { i: 3, name: t(`Try 3: variant (threshold ${TRY3_THRESHOLD}) vs rule at budget 250, seeds ${TRY3_TEST[0]}–${TRY3_TEST[1]}`, `第 3 次尝试：变体（阈值 ${TRY3_THRESHOLD}）对原规则，预算 250，种子 ${TRY3_TEST[0]}–${TRY3_TEST[1]}`), r: try3.rescued, l: try3.lost, a: spendAlpha(3, 3, "front") },
  ];
  const curveRow = (x: { budget: number; rescued: number; lost: number }) => {
    const w = wilson(x.rescued, x.rescued + x.lost)!;
    return `| ${x.budget} | ${x.rescued} | ${x.lost} | ${md(x.rescued / (x.rescued + x.lost), 2)} | ${md(w.lo, 2)}–${md(w.hi, 2)} |`;
  };
  const curve = CURVE_ROWS.map(curveRow);
  const impCurve = IMPROVED_CURVE_ROWS.map(curveRow);
  const expl = [...SELECTION_TESTS.filter((x) => x.kind !== "preregistered"), pilot3, impPilot, impPilot300];
  const th = (cells: [string, string][]) => [`| ${cells.map(([en, zh]) => t(en, zh)).join(" | ")} |`, `|${cells.map(() => "---").join("|")}|`];
  return [
    t("# The selection study: choosing a search once at the start", "# 选择研究：在起点选择一次搜索"),
    "",
    t("_Exploratory research sandbox in The Reasoning Lab's meta-reasoning lab. Generated block-tower instances, seeded; not verified course content._", "_推理实验室 (The Reasoning Lab) 元推理实验室中的探索性研究沙盒。生成的积木塔实例，有种子；不是经过验证的课程内容。_"),
    "",
    t("## Question and rule", "## 问题与规则"),
    "",
    t(
      "On larger generated towers with a tight budget, does choosing the starting search once, from a one-split rule on h_FF(start) fixed on seeds 1–180 at budget 250, solve more instances than the prior's first choice? Each test counts the instances only the rule's choice solves (rescued) and only the prior's choice solves (lost), and applies an exact two-sided sign test to those disagreements.",
      "在预算紧张的较大生成积木塔上，用在种子 1–180、预算 250 上固定的基于 h_FF(start) 的单切分规则在起点选择一次搜索，能否比先验的第一选择解出更多实例？每次检验统计只有规则的选择能解出的实例（挽救）和只有先验的选择能解出的实例（损失），并对这些分歧做精确的双侧符号检验 (sign test)。",
    ),
    "",
    t("## Pre-registered tests before the planned sequence", "## 计划序列之前的预注册检验"),
    "",
    t("Each of these kept its own 5% rule; taken together they had no shared budget.", "每次检验都守住了自身的 5% 规则；合起来看，它们没有共享的预算。"),
    "",
    ...th([["Test", "检验"], ["Rescued", "挽救"], ["Lost", "损失"], ["Share", "比例"], ["p", "p"]]),
    ...pre.map((x) => row(lab(x), x.rescued, x.lost, signTestP(x.rescued, x.lost))),
    "",
    t(
      "The replication missed its threshold (p = 0.0525) and so failed by its own rule; the sequential replication stopped early for an effect, so its share overstates the effect.",
      "复现没有达到它的阈值（p = 0.0525），所以按其自身规则不通过；序贯复现因效应而提前停止，所以它的比例高估了效应。",
    ),
    "",
    t("## The planned sequence: three tries sharing 5%, front-loaded", "## 计划序列：三次尝试共享 5%，前重分配"),
    "",
    ...th([["Try", "尝试"], ["Rescued", "挽救"], ["Lost", "损失"], ["Share", "比例"], ["p", "p"], ["Share of α", "α 份额"], ["Weighted Holm", "加权 Holm"]]),
    ...seq.map((x) => `| ${x.name} | ${x.r} | ${x.l} | ${md(x.r / (x.r + x.l), 2)} | ${mdp(signTestP(x.r, x.l))} | ${md(100 * x.a, 2)}% | ${mdp(holm.get(x.i)!)} |`),
    "",
    t(
      "All three pass at their planned shares and survive weighted Holm within the sequence. Try 3 compares a variant with the rule, not the rule with the prior. The sequence's 5% is spent.",
      "三次都在计划的份额下通过，并在序列内的加权 Holm 校正后保留。第 3 次尝试比较的是变体与原规则，而不是规则与先验。序列的 5% 已用完。",
    ),
    "",
    t("## A new sequence for the improved rule: two tries sharing 5%, front-loaded", "## 改进规则的新序列：两次尝试共享 5%，前重分配"),
    "",
    ...th([["Try", "尝试"], ["Rescued", "挽救"], ["Lost", "损失"], ["Share", "比例"], ["p", "p"], ["Share of α", "α 份额"], ["Weighted Holm", "加权 Holm"]]),
    `| ${t(`Try 1: improved rule (threshold ${TRY3_THRESHOLD}) vs prior at budget 250, seeds ${IMPROVED_TEST[0]}–${IMPROVED_TEST[1]}`, `第 1 次尝试：改进规则（阈值 ${TRY3_THRESHOLD}）对先验，预算 250，种子 ${IMPROVED_TEST[0]}–${IMPROVED_TEST[1]}`)} | ${imp.rescued} | ${imp.lost} | ${md(imp.rescued / Math.max(1, imp.rescued + imp.lost), 2)} | ${mdp(signTestP(imp.rescued, imp.lost))} | ${md(100 * spendAlpha(2, 1, "front"), 2)}% | ${mdp(ih.get(1)!)} |`,
    `| ${t(`Try 2: improved rule vs prior at budget ${IMPROVED2_BUDGET}, seeds ${IMPROVED2_TEST[0]}–${IMPROVED2_TEST[1]}`, `第 2 次尝试：改进规则对先验，预算 ${IMPROVED2_BUDGET}，种子 ${IMPROVED2_TEST[0]}–${IMPROVED2_TEST[1]}`)} | ${imp2.rescued} | ${imp2.lost} | ${md(imp2.rescued / Math.max(1, imp2.rescued + imp2.lost), 2)} | ${mdp(signTestP(imp2.rescued, imp2.lost))} | ${md(100 * spendAlpha(2, 2, "front"), 2)}% | ${mdp(ih.get(2)!)} |`,
    "",
    t(
      `Try 1 passes; try 2 points the same way but misses its 2.5% share, so by its rule it fails, and the sequence is spent. Try 1's sample is small (${IMPROVED_TEST[1] - IMPROVED_TEST[0] + 1} seeds) and its ${imp.rescued} against ${imp.lost} overstates the effect: an estimate on ${impEst.seeds[1] - impEst.seeds[0] + 1} fresh seeds (not a test) gives ${impEst.rescued} against ${impEst.lost}, a share of ${md(impEst.rescued / (impEst.rescued + impEst.lost), 2)} (95% interval ${md(ew.lo, 2)}–${md(ew.hi, 2)}).`,
      `第 1 次尝试通过；第 2 次方向相同但没达到它 2.5% 的份额，所以按其规则不通过，序列已用完。第 1 次尝试的样本很小（${IMPROVED_TEST[1] - IMPROVED_TEST[0] + 1} 个种子），${imp.rescued} 对 ${imp.lost} 高估了效应：在 ${impEst.seeds[1] - impEst.seeds[0] + 1} 个新种子上的估计（不是检验）给出 ${impEst.rescued} 对 ${impEst.lost}，比例 ${md(impEst.rescued / (impEst.rescued + impEst.lost), 2)}（95% 区间 ${md(ew.lo, 2)}–${md(ew.hi, 2)}）。`,
    ),
    "",
    t("## Asked again at 300: a new sequence of two tries sharing 5%, front-loaded", "## 在 300 下再问一次：两次尝试共享 5% 的新序列，前重分配"),
    "",
    ...th([["Try", "尝试"], ["Rescued", "挽救"], ["Lost", "损失"], ["Share", "比例"], ["p", "p"], ["Share of α", "α 份额"], ["Weighted Holm", "加权 Holm"]]),
    `| ${t(`Try 1: improved rule vs prior at budget ${IMPROVED2_BUDGET}, seeds ${IMPROVED3_TEST[0]}–${IMPROVED3_TEST[1]}`, `第 1 次尝试：改进规则对先验，预算 ${IMPROVED2_BUDGET}，种子 ${IMPROVED3_TEST[0]}–${IMPROVED3_TEST[1]}`)} | ${imp3.rescued} | ${imp3.lost} | ${md(imp3.rescued / Math.max(1, imp3.rescued + imp3.lost), 2)} | ${mdp(signTestP(imp3.rescued, imp3.lost))} | ${md(100 * spendAlpha(2, 1, "front"), 2)}% | ${mdp(h34.get(1)!)} |`,
    `| ${t(`Try 2: improved rule vs prior at budget ${IMPROVED4_BUDGET}, seeds ${IMPROVED4_TEST[0]}–${IMPROVED4_TEST[1]}`, `第 2 次尝试：改进规则对先验，预算 ${IMPROVED4_BUDGET}，种子 ${IMPROVED4_TEST[0]}–${IMPROVED4_TEST[1]}`)} | ${imp4.rescued} | ${imp4.lost} | ${md(imp4.rescued / Math.max(1, imp4.rescued + imp4.lost), 2)} | ${mdp(signTestP(imp4.rescued, imp4.lost))} | ${md(100 * spendAlpha(2, 2, "front"), 2)}% | ${mdp(h34.get(2)!)} |`,
    "",
    t(
      `Both tries were sized from the improved curve's rows on fresh seeds (estimates, not pilots on used seeds), and both pass at their 2.5% shares and after weighted Holm. The earlier try 2 at ${IMPROVED2_BUDGET} still failed by its own rule; this was a new question with its own budget, now spent.`,
      `两次尝试都由改进规则曲线在新种子上的各行确定规模（是估计，而不是已用种子上的预实验），两次都在各自 2.5% 的份额下通过，加权 Holm 校正后也通过。先前在 ${IMPROVED2_BUDGET} 下的第 2 次尝试按其自身规则仍是不通过；这是一个有自己预算的新问题，现已用完。`,
    ),
    "",
    t("## A three-way rule at 350 and 375: a new sequence of two tries sharing 5%, front-loaded", "## 350 与 375 下的三向规则：两次尝试共享 5% 的新序列，前重分配"),
    "",
    ...th([["Try", "尝试"], ["Wins", "赢"], ["Losses", "输"], ["Share", "比例"], ["p", "p"], ["Share of α", "α 份额"], ["Weighted Holm", "加权 Holm"]]),
    `| ${t(`Try 1: three-way rule vs improved rule at budget ${THREEWAY_BUDGET}, seeds ${THREEWAY_TEST[0]}–${THREEWAY_TEST[1]}`, `第 1 次尝试：三向规则对改进规则，预算 ${THREEWAY_BUDGET}，种子 ${THREEWAY_TEST[0]}–${THREEWAY_TEST[1]}`)} | ${tw1.rescued} | ${tw1.lost} | ${md(tw1.rescued / (tw1.rescued + tw1.lost), 2)} | ${mdp(signTestP(tw1.rescued, tw1.lost))} | ${md(100 * twp.alpha, 2)}% | ${mdp(twHolm.get(1)!)} |`,
    `| ${t(`Try 2: three-way rule vs improved rule at budget ${THREEWAY2_BUDGET}, seeds ${THREEWAY2_TEST[0]}–${THREEWAY2_TEST[1]}`, `第 2 次尝试：三向规则对改进规则，预算 ${THREEWAY2_BUDGET}，种子 ${THREEWAY2_TEST[0]}–${THREEWAY2_TEST[1]}`)} | ${tw2.rescued} | ${tw2.lost} | ${md(tw2.rescued / (tw2.rescued + tw2.lost), 2)} | ${mdp(signTestP(tw2.rescued, tw2.lost))} | ${md(100 * twp2.alpha, 2)}% | ${mdp(twHolm.get(2)!)} |`,
    "",
    t(
      `The three-way rule takes the prior's first choice where h_FF(start) = 7 and the improved rule elsewhere. The idea came from a cell picked after seeing the curves, and its pilot (${twp.pilot.rescued} against ${twp.pilot.lost}) was read off those curves' seeds; both tests ran on fresh seeds and pass at their 2.5% shares and after weighted Holm; the sequence is spent. Try 2 was sized from the cells at ${THREEWAY2_BUDGET} (${twp2.pilot.rescued} against ${twp2.pilot.lost}). It was asked at the larger budgets only: at 250 the pilot pointed the other way (${twp.cost250.rescued} against ${twp.cost250.lost}).`,
      `三向规则在 h_FF(start) = 7 处采用先验的第一选择，其他地方用改进规则。这个想法来自看到曲线之后挑出的一格，它的预实验（${twp.pilot.rescued} 对 ${twp.pilot.lost}）读自这些曲线的种子；两次检验都在新种子上运行，在各自 2.5% 的份额下通过，加权 Holm 校正后也通过；这个序列已用完。第 2 次尝试由 ${THREEWAY2_BUDGET} 下的格子确定规模（${twp2.pilot.rescued} 对 ${twp2.pilot.lost}）。它只在较大预算下检验：在 250 下预实验指向相反方向（${twp.cost250.rescued} 对 ${twp.cost250.lost}）。`,
    ),
    "",
    t(`## The three-way rule at ${THREEWAY325_BUDGET}: a one-try sequence at 5%`, `## ${THREEWAY325_BUDGET} 下的三向规则：只有一次尝试、α = 5% 的序列`),
    "",
    ...th([["Test", "检验"], ["Wins", "赢"], ["Losses", "输"], ["Share", "比例"], ["p", "p"], ["α", "α"]]),
    `| ${t(`three-way rule vs improved rule at budget ${THREEWAY325_BUDGET}, seeds ${THREEWAY325_TEST[0]}–${THREEWAY325_TEST[1]}`, `三向规则对改进规则，预算 ${THREEWAY325_BUDGET}，种子 ${THREEWAY325_TEST[0]}–${THREEWAY325_TEST[1]}`)} | ${tw3.rescued} | ${tw3.lost} | ${md(tw3.rescued / (tw3.rescued + tw3.lost), 2)} | ${mdp(signTestP(tw3.rescued, tw3.lost))} | ${md(100 * twp3.alpha, 2)}% |`,
    "",
    t(
      `The budget-aware rule (the improved rule up to 300, the three-way rule above) uses the three-way rule at ${THREEWAY325_BUDGET} too, which the two tries above never asked about. Sized from the budget-aware estimate's ${THREEWAY325_BUDGET} row (${twp3.pilot.rescued} against ${twp3.pilot.lost} on fresh seeds already seen), it ran once on ${twp3.n} new seeds and passes.`,
      `随预算规则（300 及以下用改进规则，以上用三向规则）在 ${THREEWAY325_BUDGET} 下也用三向规则，而上面两次尝试从未问过这个预算。规模由随预算规则估计中 ${THREEWAY325_BUDGET} 一行确定（已看过的新种子上 ${twp3.pilot.rescued} 对 ${twp3.pilot.lost}），它在 ${twp3.n} 个新种子上运行一次并通过。`,
    ),
    "",
    t(`## Nine-block towers at ${SIZE_TEST_BUDGET}: a one-try sequence at 5%`, `## ${SIZE_TEST_BUDGET} 下的 9 块积木塔：只有一次尝试、α = 5% 的序列`),
    "",
    ...th([["Test", "检验"], ["Wins", "赢"], ["Losses", "输"], ["Share", "比例"], ["p", "p"], ["α", "α"]]),
    `| ${t(`three-way rule vs the refitted rule on 9 blocks at budget ${SIZE_TEST_BUDGET}, seeds ${SIZE_TEST[0]}–${SIZE_TEST[1]}`, `三向规则对重新拟合的规则，9 块，预算 ${SIZE_TEST_BUDGET}，种子 ${SIZE_TEST[0]}–${SIZE_TEST[1]}`)} | ${sz.rescued} | ${sz.lost} | ${md(sz.rescued / (sz.rescued + sz.lost), 2)} | ${mdp(signTestP(sz.rescued, sz.lost))} | ${md(100 * szp.alpha, 2)}% |`,
    "",
    t(
      `An exploratory look on 9-block towers (seeds ${SIZE_LOOK_TEST[0]}–${SIZE_LOOK_TEST[1]}) refitted the rule there and found the same turn at h_FF = 7, a little later. Sized from its ${SIZE_TEST_BUDGET} row (${szp.pilot.rescued} against ${szp.pilot.lost}, shrunk with a = 4 from ${szp.raw} to ${szp.n} seeds), the test ran once on fresh seeds and passes.`,
      `在 9 块积木塔上的一次探索性观察（种子 ${SIZE_LOOK_TEST[0]}–${SIZE_LOOK_TEST[1]}）在那里重新拟合了规则，并发现同样在 h_FF = 7 的转折，只是稍晚。规模由其 ${SIZE_TEST_BUDGET} 一行确定（${szp.pilot.rescued} 对 ${szp.pilot.lost}，以 a = 4 收缩，从 ${szp.raw} 增加到 ${szp.n} 个种子），检验在新种子上运行一次并通过。`,
    ),
    "",
    t(`## Ten-block towers at ${s10p.budget}: a one-try sequence at 5%`, `## ${s10p.budget} 下的 10 块积木塔：只有一次尝试、α = 5% 的序列`),
    "",
    ...th([["Test", "检验"], ["Wins", "赢"], ["Losses", "输"], ["Share", "比例"], ["p", "p"], ["α", "α"]]),
    `| ${t(`three-way rule vs the refitted rule on 10 blocks at budget ${s10p.budget}, seeds ${s10.seeds[0]}–${s10.seeds[1]}`, `三向规则对重新拟合的规则，10 块，预算 ${s10p.budget}，种子 ${s10.seeds[0]}–${s10.seeds[1]}`)} | ${s10.rescued} | ${s10.lost} | ${md(s10.rescued / (s10.rescued + s10.lost), 2)} | ${mdp(signTestP(s10.rescued, s10.lost))} | ${md(100 * s10p.alpha, 2)}% |`,
    "",
    t(
      `On 10-block towers the refitted rule splits on gap, not h_FF, yet an exploratory look (seeds ${s10p.look[0]}–${s10p.look[1]}) found the same turn at h_FF = 7. Of the open questions it was the cheapest to test: sized from its ${s10p.budget} row (${s10p.pilot.rescued} against ${s10p.pilot.lost}, shrunk with a = 4 to ${s10p.n} seeds), it ran once on fresh seeds and ${signTestP(s10.rescued, s10.lost) < s10p.alpha && s10.rescued > s10.lost ? "passes" : "fails"}. On 7 blocks a look found deferring losing at every budget; it got no test.`,
      `在 10 块积木塔上，重新拟合的规则按差距 (gap) 而不是 h_FF 切分，但一次探索性观察（种子 ${s10p.look[0]}–${s10p.look[1]}）发现了同样在 h_FF = 7 的转折。在各开放问题中它的检验最便宜：规模由其 ${s10p.budget} 一行确定（${s10p.pilot.rescued} 对 ${s10p.pilot.lost}，以 a = 4 收缩为 ${s10p.n} 个种子），在新种子上运行一次并${signTestP(s10.rescued, s10.lost) < s10p.alpha && s10.rescued > s10.lost ? "通过" : "不通过"}。在 7 块上，观察发现让步在每个预算下都输；它没有安排检验。`,
    ),
    "",
    t(`## Seven-block towers, low end, at ${lt7p.budget}: a one-try sequence at 5%`, `## ${lt7p.budget} 下的 7 块积木塔低端：只有一次尝试、α = 5% 的序列`),
    "",
    ...th([["Test", "检验"], ["Wins", "赢"], ["Losses", "输"], ["Share", "比例"], ["p", "p"], ["α", "α"]]),
    `| ${t(`deferring at h_FF 1 to 6 vs the refitted rule on 7 blocks at budget ${lt7p.budget}, seeds ${lt7.seeds[0]}–${lt7.seeds[1]}`, `在 h_FF 1 到 6 让步对重新拟合的规则，7 块，预算 ${lt7p.budget}，种子 ${lt7.seeds[0]}–${lt7.seeds[1]}`)} | ${lt7.rescued} | ${lt7.lost} | ${md(lt7.rescued / (lt7.rescued + lt7.lost), 2)} | ${mdp(signTestP(lt7.rescued, lt7.lost))} | ${md(100 * lt7p.alpha, 2)}% |`,
    "",
    t(
      `On 7 blocks a third of towers start below h_FF = 7, so 7 is mid-range there rather than in the low tail. A pilot on seeds ${lt7p.look[0]}–${lt7p.look[1]} that deferred on h_FF 1 to 6 instead won at every budget. That explanation was found after the fact, so it got a test of its own: sized from the pilot's ${lt7p.budget} row (${lt7p.pilot.rescued} against ${lt7p.pilot.lost}, shrunk with a = 4 to ${lt7p.n} seeds), it ran once on fresh seeds and ${signTestP(lt7.rescued, lt7.lost) < lt7p.alpha && lt7.rescued > lt7.lost ? "passes" : "fails"}. On these seeds the refitted rule loses to the prior overall, so part of the gain is handing towers back to the prior.`,
      `在 7 块上，三分之一的塔起点低于 h_FF = 7，所以 7 在那里位于中部而不是低端尾部。在种子 ${lt7p.look[0]}–${lt7p.look[1]} 上，改为在 h_FF 1 到 6 让步的预实验在每个预算下都赢了。这个解释是事后找到的，所以它有了自己的检验：规模由预实验 ${lt7p.budget} 一行确定（${lt7p.pilot.rescued} 对 ${lt7p.pilot.lost}，以 a = 4 收缩为 ${lt7p.n} 个种子），在新种子上运行一次并${signTestP(lt7.rescued, lt7.lost) < lt7p.alpha && lt7.rescued > lt7.lost ? "通过" : "不通过"}。在这些种子上，重新拟合的规则总体上输给先验，所以一部分收益来自把塔交还给先验。`,
    ),
    "",
    t("## Estimation curve (not a test)", "## 估计曲线（不是检验）"),
    "",
    t(
      `The rule against the prior on seeds ${CURVE_TEST[0]}–${CURVE_TEST[1]}, each member run once and read at each budget, so the rows share their seeds.`,
      `规则对先验，种子 ${CURVE_TEST[0]}–${CURVE_TEST[1]}，每个成员运行一次并在每个预算下读取，所以各行共享种子。`,
    ),
    "",
    ...th([["Budget", "预算"], ["Rescued", "挽救"], ["Lost", "损失"], ["Share", "比例"], ["95% Wilson interval", "95% Wilson 区间"]]),
    ...curve,
    "",
    t(
      `The improved rule (threshold ${TRY3_THRESHOLD}) against the prior on fresh seeds ${IMPROVED_CURVE_TEST[0]}–${IMPROVED_CURVE_TEST[1]}, read the same way. Its share is higher than the original rule's at every budget, but the two curves use different seeds, so this compares estimates rather than instances.`,
      `改进规则（阈值 ${TRY3_THRESHOLD}）对先验，新种子 ${IMPROVED_CURVE_TEST[0]}–${IMPROVED_CURVE_TEST[1]}，读法相同。它在每个预算下的比例都高于原规则，但两条曲线用的是不同的种子，所以这是在比较估计，而不是实例。`,
    ),
    "",
    ...th([["Budget", "预算"], ["Rescued", "挽救"], ["Lost", "损失"], ["Share", "比例"], ["95% Wilson interval", "95% Wilson 区间"]]),
    ...impCurve,
    "",
    t("## Exploratory looks, kept apart", "## 探索性观察，单独列出"),
    "",
    t("These were chosen or tuned on the seeds they were measured on, or sized a later test. They are not evidence on their own.", "这些是在测量它们的种子上选择或调整的，或用于确定之后检验的规模。它们本身不是证据。"),
    "",
    ...expl.map((x) => t(`- ${x.label.en}: ${x.rescued} rescued, ${x.lost} lost.`, `- ${x.label.zh}：挽救 ${x.rescued}，损失 ${x.lost}。`)),
    t(
      "- Where the curve's decline comes from: below the split (h_FF ≤ 5) the rule's rescues hold at every budget with no losses; above it, at h_FF = 7, its edge turns from 9 against 3 at 250 into 1 against 5 at 375.",
      "- 曲线下降从何而来：在切分点以下（h_FF ≤ 5），规则的挽救在每个预算下都保持且没有损失；在切分点以上的 h_FF = 7 处，它的优势从 250 下的 9 对 3 变为 375 下的 1 对 5。",
    ),
    "",
    t("## What this supports, and what it does not", "## 这支持什么，不支持什么"),
    "",
    t(
      "A small, real advantage of choosing the starting search once at the start, at the tightest budgets (250 to 300), on these generated towers; and a better split point (6.5) found afterwards, confirmed against the rule on fresh seeds and against the prior in a small first test of its own, and at budgets 300 and 350 in a second planned budget after the first attempt at 300 fell short. The boundary test found no clear effect by 375, the curve's share falls with the budget, and nothing here speaks to other domains.",
      "在这些生成的积木塔上、在最紧的预算（250 到 300）下，起点选择一次搜索有小而真实的优势；之后找到了更好的切分点（6.5），它在新种子上胜过原规则，并在自己的一次小规模首次检验中胜过先验；在预算 300 下的第一次尝试没有达到之后，它在第二份计划预算中于 300 和 350 下得到证实。到 375 时边界检验没有发现明确效应，曲线的比例随预算下降，这里也没有任何结果涉及其他领域。",
    ),
    "",
  ].join("\n");
}

export function StudySummaryButton() {
  const { t, lang } = useT();
  const text = () => selectionStudyMarkdown(t);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        className="border border-line px-2 py-1 font-mono text-[11px] text-accent hover:border-accent"
        data-select-study-md
        data-lang={lang}
        onClick={() => download(lang === "zh" ? "selection-study.zh.md" : "selection-study.md", text(), "text/markdown")}
      >
        {t("⇩ Download the study summary (Markdown)", "⇩ 下载研究摘要 (Markdown)")}
      </button>
      <SaveToNotebook
        label={t("Save the summary to the notebook", "把摘要保存到笔记本")}
        build={() => ({
          name: t("Selection study summary", "选择研究摘要"),
          module: "meta-reasoning",
          researchQuestion: t("Does choosing the starting search once, from a one-split rule on h_FF(start), solve more larger towers at a tight budget than the prior's first choice?", "用基于 h_FF(start) 的单切分规则在起点选择一次搜索，能否在预算紧张时比先验的第一选择解出更多较大的积木塔？"),
          results: text(),
          resultRows: [...SELECTION_TESTS, ...VARIANT_TESTS, ...IMPROVED_TESTS].map((x) => ({ test: x.id, wins: x.rescued, losses: x.lost, kind: x.kind })),
        })}
      />
    </div>
  );
}

/** Try 1 of a new sequence for the improved rule: 2 tries sharing a fresh 5%, front-loaded (2.5%, 2.5%). */
export const IMPROVED_BUDGET: AlphaBudget = { tries: 2, index: 1, rule: "front", name: "improved rule" };

/** The improved rule's plan: a fixed sign test against the prior, sized from its counts on try 3's seeds shrunk with a = 4. */
export function improvedPlan() {
  const pilot = IMPROVED_TESTS.find((x) => x.id === "improvedpilot")!;
  const e = { id: "imp", rescued: pilot.rescued, lost: pilot.lost, seeds: pilot.seeds[1] - pilot.seeds[0] + 1 };
  const s = shrinkEvidence(e, 4);
  const rate = (e.rescued + e.lost) / e.seeds;
  const alpha = spendAlpha(IMPROVED_BUDGET.tries, IMPROVED_BUDGET.index, IMPROVED_BUDGET.rule);
  const n = seedsForPower(rate * s.share, rate * (1 - s.share), 0.8, alpha)!;
  return { pilot, alpha, n, share: s.share, rate, power: signTestPower(n, rate * s.share, rate * (1 - s.share), alpha), left: budgetRemaining(IMPROVED_BUDGET), start: IMPROVED_TEST[0], last: IMPROVED_TEST[0] + n - 1 };
}

export function ImprovedPlanView() {
  const { t } = useT();
  const f = improvedPlan();
  const seeds = `${f.pilot.seeds[0]}–${f.pilot.seeds[1]}`;
  return (
    <div className="space-y-1" data-select-improved-plan={`${f.n}|${f.alpha}|${f.start}|${f.last}|${round(100 * f.power, 1)}`}>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Plan: try 1 of 2 in a new sequence ("${IMPROVED_BUDGET.name}"), front-loaded, so α = ${round(100 * f.alpha, 2)}% two-sided. Pilot on try 3's seeds ${seeds} (already used, so exploratory for this question): ${f.pilot.rescued} only the improved rule solves, ${f.pilot.lost} only the prior's choice, shrunk with a = 4 to a share of ${round(f.share, 3)}, ${round(1000 * f.rate, 1)} disagreements per 1,000 seeds; ${f.n} fresh seeds (${f.start}–${f.last}) for ${round(100 * f.power, 1)}% power. After it, ${round(100 * f.left, 2)}% is left for try 2.`,
          `计划：新序列（“改进规则 (${IMPROVED_BUDGET.name})”）2 次中的第 1 次，前重分配，所以 α = ${round(100 * f.alpha, 2)}%（双侧）。在第 3 次尝试的种子 ${seeds} 上的预实验（已用过，所以对这个问题是探索性的）：只有改进规则能解出 ${f.pilot.rescued} 个，只有先验的选择能解出 ${f.pilot.lost} 个，以 a = 4 收缩为比例 ${round(f.share, 3)}，每 1,000 个种子 ${round(1000 * f.rate, 1)} 次分歧；${f.n} 个新种子（${f.start}–${f.last}），功效 ${round(100 * f.power, 1)}%。之后留给第 2 次尝试 ${round(100 * f.left, 2)}%。`,
        )}
      </p>
      <SaveToNotebook
        label={t("Save the improved rule's try 1 as a ready-to-lock pre-registration", "把改进规则的第 1 次尝试保存为可锁定的预注册")}
        build={() => ({
          name: `Improved rule try 1 plan · threshold ${TRY3_THRESHOLD} vs prior, seeds ${f.start}–${f.last}`,
          module: "meta-reasoning",
          configuration: { test: "selectvariant", compare: "prior", threshold: TRY3_THRESHOLD, pilot: { rescued: f.pilot.rescued, lost: f.pilot.lost, seeds: f.pilot.seeds }, a: 4, sequence: IMPROVED_BUDGET, seeds: [f.start, f.last] },
          prereg: {
            ...emptyPrereg(),
            hypothesis: `At budget 250 on the larger towers, the selection rule with its threshold at ${TRY3_THRESHOLD} (fixed on seeds 1–180 otherwise) solves more instances than the prior's first choice, on fresh seeds.`,
            test: `Exact paired sign test on the instances where only one of the two choices solves, two-sided, α = ${f.alpha}: try 1 of 2 sharing a fresh 5% budget, front-loaded (2.5%, 2.5%).`,
            sampleSize: `${f.n} fresh seeds, ${f.start}–${f.last}, for 80% power at a share of ${round(f.share, 3)} (pilot on try 3's seeds ${seeds}, ${f.pilot.rescued} against ${f.pilot.lost}, shrunk with a = 4).`,
            decisionRule: `Support if p < ${f.alpha} with more rescues than losses; otherwise this try fails and ${round(100 * f.left, 2)}% is left for try 2. No looks before the end.`,
            plan: { kind: "sign", n: f.n, alpha: f.alpha, rescue: f.rate * f.share, loss: f.rate * (1 - f.share), budget: IMPROVED_BUDGET },
          },
        })}
      />
    </div>
  );
}

export function ImprovedResult({ report: r, prediction }: { report: VariantReport; prediction: PreregOutcome }) {
  const { t } = useT();
  const f = improvedPlan();
  const { rescued, lost } = r.vsPrior;
  const pv = signTestP(rescued, lost);
  const outcome: PreregOutcome = rescued > lost && pv < f.alpha ? "clear" : rescued > lost ? "direction" : "reversed";
  const d = rescued + lost;
  const w = wilson(rescued, d) ?? { lo: 0, hi: 1 };
  const ok = outcome === prediction;
  return (
    <div className="space-y-1" data-select-improved-result>
      <p className={ok ? "text-xs text-solution" : "text-xs text-warn"} data-select-improved-verdict={outcome} data-only={`${rescued}/${lost}`} data-p={round(pv, 6)}>
        {t(
          `${outcome === "clear" ? `Try 1 passed: on ${r.instances} fresh instances only the improved rule's choice solved ${rescued} and only the prior's ${lost}, p = ${round(pv, 6)}, below its share α = ${round(100 * f.alpha, 2)}%.` : outcome === "direction" ? `Try 1 failed by its rule: only the improved rule's choice solved ${rescued} and only the prior's ${lost}, p = ${round(pv, 4)}, not below its share α = ${round(100 * f.alpha, 2)}%.` : `Try 1 failed: only the improved rule's choice solved ${rescued} and only the prior's ${lost}, no more.`}${ok ? " — as you predicted." : " — not what you predicted."} The share's 95% interval is ${round(w.lo, 2)}–${round(w.hi, 2)}, against the ${round(f.share, 3)} the plan was sized for; with only ${d} disagreements it is wide. ${round(100 * f.left, 2)}% of this sequence is left for try 2.`,
          `${outcome === "clear" ? `第 1 次尝试通过：在 ${r.instances} 个新实例上，只有改进规则的选择能解出 ${rescued} 个，只有先验的 ${lost} 个，p = ${round(pv, 6)}，低于它的份额 α = ${round(100 * f.alpha, 2)}%。` : outcome === "direction" ? `第 1 次尝试按其规则不通过：只有改进规则的选择能解出 ${rescued} 个，只有先验的 ${lost} 个，p = ${round(pv, 4)}，没有低于它的份额 α = ${round(100 * f.alpha, 2)}%。` : `第 1 次尝试失败：只有改进规则的选择能解出 ${rescued} 个，只有先验的 ${lost} 个，并不更多。`}${ok ? "——与你的预测一致。" : "——与你的预测不同。"}比例的 95% 区间为 ${round(w.lo, 2)}–${round(w.hi, 2)}，计划所依据的为 ${round(f.share, 3)}；只有 ${d} 次分歧，区间很宽。这个序列还留给第 2 次尝试 ${round(100 * f.left, 2)}%。`,
        )}
      </p>
      <SaveToNotebook
        label={t("Save the improved rule's try 1 to the notebook (it can fill the registered report)", "把改进规则的第 1 次尝试保存到笔记本（可用于填写注册报告）")}
        build={() => ({
          name: `Improved rule try 1 · threshold ${r.variant.threshold} vs prior, seeds ${r.testSeeds[0]}–${r.testSeeds[1]}`,
          module: "meta-reasoning",
          configuration: { test: "selectvariant", compare: "prior", testSeeds: r.testSeeds, variant: r.variant, sequence: IMPROVED_BUDGET },
          results: `Improved-rule-only ${rescued}, prior-only ${lost} of ${r.instances} instances; sign test p = ${round(pv, 6)}.`,
          resultRows: [{ test: "improved rule try 1", wins: rescued, losses: lost, n: r.instances }],
        })}
      />
    </div>
  );
}

/** Try 2 of "improved rule": the last 2.5%, at budget 300. */
export const IMPROVED2_PLAN_BUDGET: AlphaBudget = { tries: 2, index: 2, rule: "front", name: "improved rule" };

export function improved2Plan() {
  const pilot = IMPROVED_TESTS.find((x) => x.id === "improved300pilot")!;
  const e = { id: "imp300", rescued: pilot.rescued, lost: pilot.lost, seeds: pilot.seeds[1] - pilot.seeds[0] + 1 };
  const s = shrinkEvidence(e, 4);
  const rate = (e.rescued + e.lost) / e.seeds;
  const alpha = spendAlpha(IMPROVED2_PLAN_BUDGET.tries, IMPROVED2_PLAN_BUDGET.index, IMPROVED2_PLAN_BUDGET.rule);
  const n = seedsForPower(rate * s.share, rate * (1 - s.share), 0.8, alpha)!;
  return { pilot, alpha, n, share: s.share, rate, power: signTestPower(n, rate * s.share, rate * (1 - s.share), alpha), left: budgetRemaining(IMPROVED2_PLAN_BUDGET), start: IMPROVED2_TEST[0], last: IMPROVED2_TEST[0] + n - 1 };
}

export function Improved2PlanView() {
  const { t } = useT();
  const f = improved2Plan();
  const seeds = `${f.pilot.seeds[0]}–${f.pilot.seeds[1]}`;
  return (
    <div className="space-y-1" data-select-improved2-plan={`${f.n}|${f.alpha}|${f.start}|${f.last}|${round(100 * f.power, 1)}`}>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Plan: try 2 of 2 in "${IMPROVED2_PLAN_BUDGET.name}", its last share, so α = ${round(100 * f.alpha, 2)}% two-sided. Pilot at ${IMPROVED2_BUDGET} on the curve's seeds ${seeds} (already used, so exploratory): ${f.pilot.rescued} only the improved rule solves, ${f.pilot.lost} only the prior's choice, shrunk with a = 4 to a share of ${round(f.share, 3)}, ${round(1000 * f.rate, 1)} disagreements per 1,000 seeds; ${f.n} fresh seeds (${f.start}–${f.last}) for ${round(100 * f.power, 1)}% power. After it, nothing is left.`,
          `计划：“改进规则 (${IMPROVED2_PLAN_BUDGET.name})”2 次中的第 2 次，即最后一份，所以 α = ${round(100 * f.alpha, 2)}%（双侧）。在曲线的种子 ${seeds} 上、预算 ${IMPROVED2_BUDGET} 下的预实验（已用过，所以是探索性的）：只有改进规则能解出 ${f.pilot.rescued} 个，只有先验的选择 ${f.pilot.lost} 个，以 a = 4 收缩为比例 ${round(f.share, 3)}，每 1,000 个种子 ${round(1000 * f.rate, 1)} 次分歧；${f.n} 个新种子（${f.start}–${f.last}），功效 ${round(100 * f.power, 1)}%。之后什么都不剩。`,
        )}
      </p>
      <SaveToNotebook
        label={t("Save the improved rule's try 2 as a ready-to-lock pre-registration", "把改进规则的第 2 次尝试保存为可锁定的预注册")}
        build={() => ({
          name: `Improved rule try 2 plan · threshold ${TRY3_THRESHOLD} vs prior at budget ${IMPROVED2_BUDGET}, seeds ${f.start}–${f.last}`,
          module: "meta-reasoning",
          configuration: { test: "selectbudget", threshold: TRY3_THRESHOLD, budget: IMPROVED2_BUDGET, pilot: { rescued: f.pilot.rescued, lost: f.pilot.lost, seeds: f.pilot.seeds }, a: 4, sequence: IMPROVED2_PLAN_BUDGET, seeds: [f.start, f.last] },
          prereg: {
            ...emptyPrereg(),
            hypothesis: `The improved rule (threshold ${TRY3_THRESHOLD}, otherwise fixed on seeds 1–180 at 250) solves more of the larger towers than the prior's first choice at budget ${IMPROVED2_BUDGET}, on fresh seeds.`,
            test: `Exact paired sign test on the disagreements, two-sided, α = ${f.alpha}: try 2 of 2 sharing a 5% budget, front-loaded (2.5%, 2.5%).`,
            sampleSize: `${f.n} fresh seeds, ${f.start}–${f.last}, for 80% power at a share of ${round(f.share, 3)} (pilot at ${IMPROVED2_BUDGET} on seeds ${seeds}, ${f.pilot.rescued} against ${f.pilot.lost}, shrunk with a = 4).`,
            decisionRule: `Support if p < ${f.alpha} with more rescues than losses; otherwise this try fails. It is the sequence's last share. No looks before the end.`,
            plan: { kind: "sign", n: f.n, alpha: f.alpha, rescue: f.rate * f.share, loss: f.rate * (1 - f.share), budget: IMPROVED2_PLAN_BUDGET },
          },
        })}
      />
    </div>
  );
}

export function Improved2Result({ report: r, prediction }: { report: BudgetTryReport; prediction: PreregOutcome }) {
  const { t } = useT();
  const f = improved2Plan();
  const pv = signTestP(r.selOnly, r.priorOnly);
  const outcome: PreregOutcome = r.selOnly > r.priorOnly && pv < f.alpha ? "clear" : r.selOnly > r.priorOnly ? "direction" : "reversed";
  const d = r.selOnly + r.priorOnly;
  const share = d ? r.selOnly / d : 0.5;
  const first = IMPROVED_TESTS.find((x) => x.id === "improved1")!;
  const holm = sequenceHolm(2, "front", new Map([[1, signTestP(first.rescued, first.lost)], [2, pv]]));
  const h = [1, 2].map((i) => round(holm.get(i)!, 4));
  const ok = outcome === prediction;
  return (
    <div className="space-y-1" data-select-improved2-result>
      <p className={ok ? "text-xs text-solution" : "text-xs text-warn"} data-select-improved2-verdict={outcome} data-only={`${r.selOnly}/${r.priorOnly}`} data-p={round(pv, 4)} data-holm={h.join("|")}>
        {t(
          `${outcome === "clear" ? `Try 2 passed: at budget ${r.budget} the improved rule rescued ${r.selOnly} and lost ${r.priorOnly} of ${r.instances} instances, p = ${round(pv, 4)}, below its share α = ${round(100 * f.alpha, 2)}%.` : outcome === "direction" ? `Try 2 failed by its rule: at budget ${r.budget} the improved rule rescued ${r.selOnly} and lost ${r.priorOnly} of ${r.instances} instances, p = ${round(pv, 4)}, not below its share α = ${round(100 * f.alpha, 2)}%.` : `Try 2 failed: at budget ${r.budget} the improved rule rescued ${r.selOnly} and lost ${r.priorOnly}, no more than the prior's first choice.`}${ok ? " — as you predicted." : " — not what you predicted."} The share is ${round(share, 3)}, against the ${round(f.share, 3)} the plan was sized for. Weighted Holm over the sequence gives ${h.join(" and ")} for tries 1 and 2. The sequence is spent; ${outcome === "clear" ? `the improved rule's edge reaches budget ${r.budget}.` : `whether the improved rule's edge reaches ${r.budget} stays open, and asking again needs a new planned budget.`}`,
          `${outcome === "clear" ? `第 2 次尝试通过：在预算 ${r.budget} 下，改进规则在 ${r.instances} 个实例中挽救 ${r.selOnly}、丢 ${r.priorOnly}，p = ${round(pv, 4)}，低于它的份额 α = ${round(100 * f.alpha, 2)}%。` : outcome === "direction" ? `第 2 次尝试按其规则不通过：在预算 ${r.budget} 下，改进规则在 ${r.instances} 个实例中挽救 ${r.selOnly}、丢 ${r.priorOnly}，p = ${round(pv, 4)}，没有低于它的份额 α = ${round(100 * f.alpha, 2)}%。` : `第 2 次尝试失败：在预算 ${r.budget} 下，改进规则挽救 ${r.selOnly}、丢 ${r.priorOnly}，不比先验的第一选择多。`}${ok ? "——与你的预测一致。" : "——与你的预测不同。"}比例为 ${round(share, 3)}，计划所依据的为 ${round(f.share, 3)}。对序列做加权 Holm 校正 (weighted Holm)，第 1、2 次尝试分别为 ${h.join(" 和 ")}。序列已用完；${outcome === "clear" ? `改进规则的优势延伸到预算 ${r.budget}。` : `改进规则的优势是否延伸到 ${r.budget} 仍未确定，再次检验需要一份新的计划预算。`}`,
        )}
      </p>
      <SaveToNotebook
        label={t("Save the improved rule's try 2 to the notebook (it can fill the registered report)", "把改进规则的第 2 次尝试保存到笔记本（可用于填写注册报告）")}
        build={() => ({
          name: `Improved rule try 2 · threshold ${TRY3_THRESHOLD} vs prior at budget ${r.budget}, seeds ${r.testSeeds[0]}–${r.testSeeds[1]}`,
          module: "meta-reasoning",
          configuration: { test: "selectbudget", threshold: TRY3_THRESHOLD, budget: r.budget, testSeeds: r.testSeeds, rule: r.rule, sequence: IMPROVED2_PLAN_BUDGET },
          results: `Improved-rule-only ${r.selOnly}, prior-only ${r.priorOnly} of ${r.instances} instances at budget ${r.budget}; sign test p = ${round(pv, 4)}.`,
          resultRows: [{ test: "improved rule try 2", wins: r.selOnly, losses: r.priorOnly, n: r.instances, looks: r.outcomes.map((x) => (x === 1 ? "+" : x === -1 ? "-" : "0")).join("") }],
        })}
      />
    </div>
  );
}

/** A new question, a new budget: try 1 of 2 in "improved rule at 300", front-loaded (2.5%, 2.5%). */
export const IMPROVED3_PLAN_BUDGET: AlphaBudget = { tries: 2, index: 1, rule: "front", name: "improved rule at 300" };

/** Sized from the improved curve's 300 row: an estimate on fresh seeds, unlike the failed try's pilot on used ones. */
export function improved3Plan() {
  const row = IMPROVED_CURVE_ROWS.find((x) => x.budget === IMPROVED2_BUDGET)!;
  const pilot = { rescued: row.rescued, lost: row.lost, seeds: IMPROVED_CURVE_TEST };
  const e = { id: "impcurve300", rescued: row.rescued, lost: row.lost, seeds: IMPROVED_CURVE_TEST[1] - IMPROVED_CURVE_TEST[0] + 1 };
  const sh = shrinkEvidence(e, 4);
  const rate = (e.rescued + e.lost) / e.seeds;
  const alpha = spendAlpha(IMPROVED3_PLAN_BUDGET.tries, IMPROVED3_PLAN_BUDGET.index, IMPROVED3_PLAN_BUDGET.rule);
  const n = seedsForPower(rate * sh.share, rate * (1 - sh.share), 0.8, alpha)!;
  return { pilot, alpha, n, share: sh.share, rate, power: signTestPower(n, rate * sh.share, rate * (1 - sh.share), alpha), left: budgetRemaining(IMPROVED3_PLAN_BUDGET), start: IMPROVED3_TEST[0], last: IMPROVED3_TEST[0] + n - 1 };
}

export function Improved3PlanView() {
  const { t } = useT();
  const f = improved3Plan();
  const seeds = `${f.pilot.seeds[0]}–${f.pilot.seeds[1]}`;
  return (
    <div className="space-y-1" data-select-improved3-plan={`${f.n}|${f.alpha}|${f.start}|${f.last}|${round(100 * f.power, 1)}`}>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Plan: try 1 of 2 in a new sequence, "${IMPROVED3_PLAN_BUDGET.name}", front-loaded, so α = ${round(100 * f.alpha, 2)}% two-sided. Sized from the improved curve's ${IMPROVED2_BUDGET} row on fresh seeds ${seeds}: ${f.pilot.rescued} only the improved rule solves, ${f.pilot.lost} only the prior's choice, shrunk with a = 4 to a share of ${round(f.share, 3)}, ${round(1000 * f.rate, 1)} disagreements per 1,000 seeds; ${f.n} fresh seeds (${f.start}–${f.last}) for ${round(100 * f.power, 1)}% power. ${round(100 * f.left, 2)}% is left for a second try.`,
          `计划：新序列“改进规则 300 (${IMPROVED3_PLAN_BUDGET.name})”2 次中的第 1 次，前重分配，所以 α = ${round(100 * f.alpha, 2)}%（双侧）。由改进规则曲线在新种子 ${seeds} 上 ${IMPROVED2_BUDGET} 一行确定规模：只有改进规则能解出 ${f.pilot.rescued} 个，只有先验的选择 ${f.pilot.lost} 个，以 a = 4 收缩为比例 ${round(f.share, 3)}，每 1,000 个种子 ${round(1000 * f.rate, 1)} 次分歧；${f.n} 个新种子（${f.start}–${f.last}），功效 ${round(100 * f.power, 1)}%。还剩 ${round(100 * f.left, 2)}% 留给第二次尝试。`,
        )}
      </p>
      <SaveToNotebook
        label={t("Save the new try at 300 as a ready-to-lock pre-registration", "把 300 下的新尝试保存为可锁定的预注册")}
        build={() => ({
          name: `Improved rule at 300, try 1 plan · threshold ${TRY3_THRESHOLD} vs prior at budget ${IMPROVED2_BUDGET}, seeds ${f.start}–${f.last}`,
          module: "meta-reasoning",
          configuration: { test: "selectbudget", threshold: TRY3_THRESHOLD, budget: IMPROVED2_BUDGET, pilot: { rescued: f.pilot.rescued, lost: f.pilot.lost, seeds: f.pilot.seeds }, a: 4, sequence: IMPROVED3_PLAN_BUDGET, seeds: [f.start, f.last] },
          prereg: {
            ...emptyPrereg(),
            hypothesis: `The improved rule (threshold ${TRY3_THRESHOLD}, otherwise fixed on seeds 1–180 at 250) solves more of the larger towers than the prior's first choice at budget ${IMPROVED2_BUDGET}, on fresh seeds.`,
            test: `Exact paired sign test on the disagreements, two-sided, α = ${f.alpha}: try 1 of 2 sharing a new 5% budget, front-loaded (2.5%, 2.5%).`,
            sampleSize: `${f.n} fresh seeds, ${f.start}–${f.last}, for 80% power at a share of ${round(f.share, 3)} (the improved curve's ${IMPROVED2_BUDGET} row on seeds ${seeds}, ${f.pilot.rescued} against ${f.pilot.lost}, shrunk with a = 4).`,
            decisionRule: `Support if p < ${f.alpha} with more rescues than losses; otherwise this try fails. No looks before the end.`,
            plan: { kind: "sign", n: f.n, alpha: f.alpha, rescue: f.rate * f.share, loss: f.rate * (1 - f.share), budget: IMPROVED3_PLAN_BUDGET },
          },
        })}
      />
    </div>
  );
}

export function Improved3Result({ report: r, prediction }: { report: BudgetTryReport; prediction: PreregOutcome }) {
  const { t } = useT();
  const f = improved3Plan();
  const pv = signTestP(r.selOnly, r.priorOnly);
  const outcome: PreregOutcome = r.selOnly > r.priorOnly && pv < f.alpha ? "clear" : r.selOnly > r.priorOnly ? "direction" : "reversed";
  const d = r.selOnly + r.priorOnly;
  const share = d ? r.selOnly / d : 0.5;
  const w = wilson(r.selOnly, d) ?? { lo: 0, hi: 1 };
  const prev = IMPROVED_TESTS.find((x) => x.id === "improved2")!;
  const ok = outcome === prediction;
  return (
    <div className="space-y-1" data-select-improved3-result>
      <p className={ok ? "text-xs text-solution" : "text-xs text-warn"} data-select-improved3-verdict={outcome} data-only={`${r.selOnly}/${r.priorOnly}`} data-p={round(pv, 4)}>
        {t(
          `${outcome === "clear" ? `Try 1 passed: at budget ${r.budget} the improved rule rescued ${r.selOnly} and lost ${r.priorOnly} of ${r.instances} instances, p = ${round(pv, 4)}, below its share α = ${round(100 * f.alpha, 2)}%.` : outcome === "direction" ? `Try 1 failed by its rule: at budget ${r.budget} the improved rule rescued ${r.selOnly} and lost ${r.priorOnly} of ${r.instances} instances, p = ${round(pv, 4)}, not below its share α = ${round(100 * f.alpha, 2)}%.` : `Try 1 failed: at budget ${r.budget} the improved rule rescued ${r.selOnly} and lost ${r.priorOnly}, no more than the prior's first choice.`}${ok ? " — as you predicted." : " — not what you predicted."} The share is ${round(share, 3)} (95% interval ${round(w.lo, 2)}–${round(w.hi, 2)}), against the ${round(f.share, 3)} the plan was sized for. The earlier try at ${IMPROVED2_BUDGET} (${prev.rescued} against ${prev.lost}) still failed by its own rule: this is a new question with its own budget, not a rescue of that one. ${round(100 * f.left, 2)}% of this sequence is left.`,
          `${outcome === "clear" ? `第 1 次尝试通过：在预算 ${r.budget} 下，改进规则在 ${r.instances} 个实例中挽救 ${r.selOnly}、丢 ${r.priorOnly}，p = ${round(pv, 4)}，低于它的份额 α = ${round(100 * f.alpha, 2)}%。` : outcome === "direction" ? `第 1 次尝试按其规则不通过：在预算 ${r.budget} 下，改进规则在 ${r.instances} 个实例中挽救 ${r.selOnly}、丢 ${r.priorOnly}，p = ${round(pv, 4)}，没有低于它的份额 α = ${round(100 * f.alpha, 2)}%。` : `第 1 次尝试失败：在预算 ${r.budget} 下，改进规则挽救 ${r.selOnly}、丢 ${r.priorOnly}，不比先验的第一选择多。`}${ok ? "——与你的预测一致。" : "——与你的预测不同。"}比例为 ${round(share, 3)}（95% 区间 ${round(w.lo, 2)}–${round(w.hi, 2)}），计划所依据的为 ${round(f.share, 3)}。先前在 ${IMPROVED2_BUDGET} 下的尝试（${prev.rescued} 对 ${prev.lost}）按其自身规则仍是不通过：这是一个有自己预算的新问题，而不是对那一次的补救。这个序列还剩 ${round(100 * f.left, 2)}%。`,
        )}
      </p>
      <SaveToNotebook
        label={t("Save the new try at 300 to the notebook (it can fill the registered report)", "把 300 下的新尝试保存到笔记本（可用于填写注册报告）")}
        build={() => ({
          name: `Improved rule at 300, try 1 · threshold ${TRY3_THRESHOLD} vs prior at budget ${r.budget}, seeds ${r.testSeeds[0]}–${r.testSeeds[1]}`,
          module: "meta-reasoning",
          configuration: { test: "selectbudget", threshold: TRY3_THRESHOLD, budget: r.budget, testSeeds: r.testSeeds, rule: r.rule, sequence: IMPROVED3_PLAN_BUDGET },
          results: `Improved-rule-only ${r.selOnly}, prior-only ${r.priorOnly} of ${r.instances} instances at budget ${r.budget}; sign test p = ${round(pv, 4)}.`,
          resultRows: [{ test: "improved rule at 300 try 1", wins: r.selOnly, losses: r.priorOnly, n: r.instances, looks: r.outcomes.map((x) => (x === 1 ? "+" : x === -1 ? "-" : "0")).join("") }],
        })}
      />
    </div>
  );
}

/** Try 2 of "improved rule at 300", its last 2.5%: the same question one budget step further, at 350. */
export const IMPROVED4_PLAN_BUDGET: AlphaBudget = { tries: 2, index: 2, rule: "front", name: "improved rule at 300" };

/** Sized from the improved curve's 350 row on fresh seeds. */
export function improved4Plan() {
  const row = IMPROVED_CURVE_ROWS.find((x) => x.budget === IMPROVED4_BUDGET)!;
  const pilot = { rescued: row.rescued, lost: row.lost, seeds: IMPROVED_CURVE_TEST };
  const e = { id: "impcurve350", rescued: row.rescued, lost: row.lost, seeds: IMPROVED_CURVE_TEST[1] - IMPROVED_CURVE_TEST[0] + 1 };
  const sh = shrinkEvidence(e, 4);
  const rate = (e.rescued + e.lost) / e.seeds;
  const alpha = spendAlpha(IMPROVED4_PLAN_BUDGET.tries, IMPROVED4_PLAN_BUDGET.index, IMPROVED4_PLAN_BUDGET.rule);
  const n = seedsForPower(rate * sh.share, rate * (1 - sh.share), 0.8, alpha)!;
  return { pilot, alpha, n, share: sh.share, rate, power: signTestPower(n, rate * sh.share, rate * (1 - sh.share), alpha), left: budgetRemaining(IMPROVED4_PLAN_BUDGET), start: IMPROVED4_TEST[0], last: IMPROVED4_TEST[0] + n - 1 };
}

export function Improved4PlanView() {
  const { t } = useT();
  const f = improved4Plan();
  const seeds = `${f.pilot.seeds[0]}–${f.pilot.seeds[1]}`;
  return (
    <div className="space-y-1" data-select-improved4-plan={`${f.n}|${f.alpha}|${f.start}|${f.last}|${round(100 * f.power, 1)}`}>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Plan: try 2 of 2 in "${IMPROVED4_PLAN_BUDGET.name}", its last share, so α = ${round(100 * f.alpha, 2)}% two-sided. Sized from the improved curve's ${IMPROVED4_BUDGET} row on fresh seeds ${seeds}: ${f.pilot.rescued} only the improved rule solves, ${f.pilot.lost} only the prior's choice, shrunk with a = 4 to a share of ${round(f.share, 3)}, ${round(1000 * f.rate, 1)} disagreements per 1,000 seeds; ${f.n} fresh seeds (${f.start}–${f.last}) for ${round(100 * f.power, 1)}% power. After it, nothing is left.`,
          `计划：“改进规则 300 (${IMPROVED4_PLAN_BUDGET.name})”2 次中的第 2 次，即最后一份，所以 α = ${round(100 * f.alpha, 2)}%（双侧）。由改进规则曲线在新种子 ${seeds} 上 ${IMPROVED4_BUDGET} 一行确定规模：只有改进规则能解出 ${f.pilot.rescued} 个，只有先验的选择 ${f.pilot.lost} 个，以 a = 4 收缩为比例 ${round(f.share, 3)}，每 1,000 个种子 ${round(1000 * f.rate, 1)} 次分歧；${f.n} 个新种子（${f.start}–${f.last}），功效 ${round(100 * f.power, 1)}%。之后什么都不剩。`,
        )}
      </p>
      <SaveToNotebook
        label={t("Save try 2 at 350 as a ready-to-lock pre-registration", "把 350 下的第 2 次尝试保存为可锁定的预注册")}
        build={() => ({
          name: `Improved rule at 300, try 2 plan · threshold ${TRY3_THRESHOLD} vs prior at budget ${IMPROVED4_BUDGET}, seeds ${f.start}–${f.last}`,
          module: "meta-reasoning",
          configuration: { test: "selectbudget", threshold: TRY3_THRESHOLD, budget: IMPROVED4_BUDGET, pilot: { rescued: f.pilot.rescued, lost: f.pilot.lost, seeds: f.pilot.seeds }, a: 4, sequence: IMPROVED4_PLAN_BUDGET, seeds: [f.start, f.last] },
          prereg: {
            ...emptyPrereg(),
            hypothesis: `The improved rule (threshold ${TRY3_THRESHOLD}, otherwise fixed on seeds 1–180 at 250) solves more of the larger towers than the prior's first choice at budget ${IMPROVED4_BUDGET}, on fresh seeds.`,
            test: `Exact paired sign test on the disagreements, two-sided, α = ${f.alpha}: try 2 of 2 sharing a 5% budget, front-loaded (2.5%, 2.5%).`,
            sampleSize: `${f.n} fresh seeds, ${f.start}–${f.last}, for 80% power at a share of ${round(f.share, 3)} (the improved curve's ${IMPROVED4_BUDGET} row on seeds ${seeds}, ${f.pilot.rescued} against ${f.pilot.lost}, shrunk with a = 4).`,
            decisionRule: `Support if p < ${f.alpha} with more rescues than losses; otherwise this try fails. It is the sequence's last share. No looks before the end.`,
            plan: { kind: "sign", n: f.n, alpha: f.alpha, rescue: f.rate * f.share, loss: f.rate * (1 - f.share), budget: IMPROVED4_PLAN_BUDGET },
          },
        })}
      />
    </div>
  );
}

export function Improved4Result({ report: r, prediction }: { report: BudgetTryReport; prediction: PreregOutcome }) {
  const { t } = useT();
  const f = improved4Plan();
  const pv = signTestP(r.selOnly, r.priorOnly);
  const outcome: PreregOutcome = r.selOnly > r.priorOnly && pv < f.alpha ? "clear" : r.selOnly > r.priorOnly ? "direction" : "reversed";
  const d = r.selOnly + r.priorOnly;
  const share = d ? r.selOnly / d : 0.5;
  const w = wilson(r.selOnly, d) ?? { lo: 0, hi: 1 };
  const first = IMPROVED_TESTS.find((x) => x.id === "improved3")!;
  const holm = sequenceHolm(2, "front", new Map([[1, signTestP(first.rescued, first.lost)], [2, pv]]));
  const h = [1, 2].map((i) => round(holm.get(i)!, 4));
  const ok = outcome === prediction;
  return (
    <div className="space-y-1" data-select-improved4-result>
      <p className={ok ? "text-xs text-solution" : "text-xs text-warn"} data-select-improved4-verdict={outcome} data-only={`${r.selOnly}/${r.priorOnly}`} data-p={round(pv, 4)} data-holm={h.join("|")}>
        {t(
          `${outcome === "clear" ? `Try 2 passed: at budget ${r.budget} the improved rule rescued ${r.selOnly} and lost ${r.priorOnly} of ${r.instances} instances, p = ${round(pv, 4)}, below its share α = ${round(100 * f.alpha, 2)}%.` : outcome === "direction" ? `Try 2 failed by its rule: at budget ${r.budget} the improved rule rescued ${r.selOnly} and lost ${r.priorOnly} of ${r.instances} instances, p = ${round(pv, 4)}, not below its share α = ${round(100 * f.alpha, 2)}%.` : `Try 2 failed: at budget ${r.budget} the improved rule rescued ${r.selOnly} and lost ${r.priorOnly}, no more than the prior's first choice.`}${ok ? " — as you predicted." : " — not what you predicted."} The share is ${round(share, 3)} (95% interval ${round(w.lo, 2)}–${round(w.hi, 2)}), against the ${round(f.share, 3)} the plan was sized for. Weighted Holm over the sequence gives ${h.join(" and ")} for tries 1 and 2. The sequence is spent; ${outcome === "clear" ? `the improved rule's edge reaches budget ${r.budget}.` : `whether the improved rule's edge reaches ${r.budget} stays open.`}`,
          `${outcome === "clear" ? `第 2 次尝试通过：在预算 ${r.budget} 下，改进规则在 ${r.instances} 个实例中挽救 ${r.selOnly}、丢 ${r.priorOnly}，p = ${round(pv, 4)}，低于它的份额 α = ${round(100 * f.alpha, 2)}%。` : outcome === "direction" ? `第 2 次尝试按其规则不通过：在预算 ${r.budget} 下，改进规则在 ${r.instances} 个实例中挽救 ${r.selOnly}、丢 ${r.priorOnly}，p = ${round(pv, 4)}，没有低于它的份额 α = ${round(100 * f.alpha, 2)}%。` : `第 2 次尝试失败：在预算 ${r.budget} 下，改进规则挽救 ${r.selOnly}、丢 ${r.priorOnly}，不比先验的第一选择多。`}${ok ? "——与你的预测一致。" : "——与你的预测不同。"}比例为 ${round(share, 3)}（95% 区间 ${round(w.lo, 2)}–${round(w.hi, 2)}），计划所依据的为 ${round(f.share, 3)}。对序列做加权 Holm 校正 (weighted Holm)，第 1、2 次尝试分别为 ${h.join(" 和 ")}。序列已用完；${outcome === "clear" ? `改进规则的优势延伸到预算 ${r.budget}。` : `改进规则的优势是否延伸到 ${r.budget} 仍未确定。`}`,
        )}
      </p>
      <SaveToNotebook
        label={t("Save try 2 at 350 to the notebook (it can fill the registered report)", "把 350 下的第 2 次尝试保存到笔记本（可用于填写注册报告）")}
        build={() => ({
          name: `Improved rule at 300, try 2 · threshold ${TRY3_THRESHOLD} vs prior at budget ${r.budget}, seeds ${r.testSeeds[0]}–${r.testSeeds[1]}`,
          module: "meta-reasoning",
          configuration: { test: "selectbudget", threshold: TRY3_THRESHOLD, budget: r.budget, testSeeds: r.testSeeds, rule: r.rule, sequence: IMPROVED4_PLAN_BUDGET },
          results: `Improved-rule-only ${r.selOnly}, prior-only ${r.priorOnly} of ${r.instances} instances at budget ${r.budget}; sign test p = ${round(pv, 4)}.`,
          resultRows: [{ test: "improved rule at 300 try 2", wins: r.selOnly, losses: r.priorOnly, n: r.instances, looks: r.outcomes.map((x) => (x === 1 ? "+" : x === -1 ? "-" : "0")).join("") }],
        })}
      />
    </div>
  );
}

/** The three-way rule's own budget: try 1 of 2, front-loaded. */
export const THREEWAY_PLAN_BUDGET: AlphaBudget = { tries: 2, index: 1, rule: "front", name: "three-way rule" };
/** Try 2 of 2, the sequence's last 2.5%, at budget 375. */
export const THREEWAY2_PLAN_BUDGET: AlphaBudget = { tries: 2, index: 2, rule: "front", name: "three-way rule" };
/** The three-way rule at 325: a sequence of its own with one try, so the whole 5%. */
export const THREEWAY325_PLAN_BUDGET: AlphaBudget = { tries: 1, index: 1, rule: "front", name: "three-way rule at 325" };
export type ThreeWayWhich = 1 | 2 | 3;
const threeWayTry = (which: ThreeWayWhich) => (which === 1 ? { budget: THREEWAY_BUDGET, test: THREEWAY_TEST, plan: THREEWAY_PLAN_BUDGET } : which === 2 ? { budget: THREEWAY2_BUDGET, test: THREEWAY2_TEST, plan: THREEWAY2_PLAN_BUDGET } : { budget: THREEWAY325_BUDGET, test: THREEWAY325_TEST, plan: THREEWAY325_PLAN_BUDGET });

/**
 * The pilot is read off the recorded h_FF = 7 cells of both curves at 350 (seeds already used, so exploratory): there the
 * three-way rule takes the prior's choice, so it wins where the curve lost and loses where the curve rescued.
 */
export function threeWayPlan(which: ThreeWayWhich = 1) {
  const w = threeWayTry(which);
  const i = CURVE_ROWS.findIndex((x) => x.budget === w.budget);
  const [r1, l1] = CURVE_FF7.rule[i],
    [r2, l2] = CURVE_FF7.improved[i];
  // tries 1 and 2: both curves' h_FF = 7 cells (seeds already used); at 325: the budget-aware estimate's row (fresh seeds, a different question)
  const aw = AWARE_ROWS.find((x) => x.budget === w.budget)!;
  const pilot = which === 3 ? { ...aw.vsImproved } : { rescued: l1 + l2, lost: r1 + r2 };
  const cost250 = { rescued: CURVE_FF7.rule[0][1], lost: CURVE_FF7.rule[0][0] };
  const seeds = which === 3 ? AWARE_TEST[1] - AWARE_TEST[0] + 1 : CURVE_TEST[1] - CURVE_TEST[0] + 1 + (IMPROVED_CURVE_TEST[1] - IMPROVED_CURVE_TEST[0] + 1);
  const sh = shrinkEvidence({ id: "threeway", rescued: pilot.rescued, lost: pilot.lost, seeds }, 4);
  const rate = (pilot.rescued + pilot.lost) / seeds;
  const alpha = spendAlpha(w.plan.tries, w.plan.index, w.plan.rule);
  const n = seedsForPower(rate * sh.share, rate * (1 - sh.share), 0.8, alpha, 30000, 50)!;
  return { which, budget: w.budget, sequence: w.plan, pilot, cost250, seeds, alpha, n, share: sh.share, rate, power: signTestPower(n, rate * sh.share, rate * (1 - sh.share), alpha), left: budgetRemaining(w.plan), start: w.test[0], last: w.test[0] + n - 1 };
}

export function ThreeWayPlanView({ which = 1 }: { which?: 1 | 2 }) {
  const { t } = useT();
  const f = threeWayPlan(which);
  const tw1 = IMPROVED_TESTS.find((x) => x.id === "threeway1")!;
  return (
    <div className="space-y-1" data-which={which} data-select-threeway-plan={`${f.n}|${f.alpha}|${f.start}|${f.last}|${round(100 * f.power, 1)}`} data-pilot={`${f.pilot.rescued}/${f.pilot.lost}`}>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${which === 2 ? `Try 1 passed at ${THREEWAY_BUDGET} (${tw1.rescued} against ${tw1.lost}). Try 2 asks whether the same change helps at ${f.budget}. ` : ""}Pilot, read off both curves' h_FF = 7 cells at ${f.budget} (seeds already used, so exploratory): the three-way rule would win ${f.pilot.rescued} and lose ${f.pilot.lost} against the improved rule on ${f.seeds} seeds. At 250 the same change would lose: ${f.cost250.rescued} against ${f.cost250.lost} on the original curve's seeds, so the question is asked at the larger budgets only. Plan: try ${which} of 2 in ${which === 1 ? "a new sequence" : "the sequence"}, "${f.sequence.name}", front-loaded, so α = ${round(100 * f.alpha, 2)}%. Shrunk with a = 4 to a share of ${round(f.share, 3)} at only ${round(1000 * f.rate, 1)} disagreements per 1,000 seeds, it needs ${f.n} fresh seeds (${f.start}–${f.last}) for ${round(100 * f.power, 1)}% power. ${which === 1 ? `${round(100 * f.left, 2)}% is left for a second try.` : "This spends the sequence."}`,
          `${which === 2 ? `第 1 次尝试在 ${THREEWAY_BUDGET} 下通过（${tw1.rescued} 对 ${tw1.lost}）。第 2 次尝试问同样的改动在 ${f.budget} 下是否有帮助。` : ""}预实验，读自两条曲线在 ${f.budget} 下的 h_FF = 7 一格（种子已用过，所以是探索性的）：在 ${f.seeds} 个种子上，三向规则对改进规则会赢 ${f.pilot.rescued} 个、输 ${f.pilot.lost} 个。在 250 下同样的改动会输：在原规则曲线的种子上为 ${f.cost250.rescued} 对 ${f.cost250.lost}，所以这个问题只在较大预算下提出。计划：${which === 1 ? "新" : "该"}序列“三向规则 (${f.sequence.name})”2 次中的第 ${which} 次，前重分配，所以 α = ${round(100 * f.alpha, 2)}%。以 a = 4 收缩为比例 ${round(f.share, 3)}，而每 1,000 个种子只有 ${round(1000 * f.rate, 1)} 次分歧，它需要 ${f.n} 个新种子（${f.start}–${f.last}），功效 ${round(100 * f.power, 1)}%。${which === 1 ? `还剩 ${round(100 * f.left, 2)}% 留给第二次尝试。` : "这次用完该序列。"}`,
        )}
      </p>
      <SaveToNotebook
        label={t(`Save the three-way rule's try ${which} as a ready-to-lock pre-registration`, `把三向规则的第 ${which} 次尝试保存为可锁定的预注册`)}
        build={() => ({
          name: `Three-way rule try ${which} plan · prior's choice at h_FF = 7, improved rule elsewhere, vs improved rule at budget ${f.budget}, seeds ${f.start}–${f.last}`,
          module: "meta-reasoning",
          configuration: { test: "selectthreeway", defer: [7], threshold: TRY3_THRESHOLD, budget: f.budget, pilot: f.pilot, a: 4, sequence: f.sequence, seeds: [f.start, f.last] },
          prereg: {
            ...emptyPrereg(),
            hypothesis: `At budget ${f.budget}, taking the prior's first choice where h_FF(start) = 7 (and the improved rule elsewhere) solves more of the larger towers than the improved rule, on fresh seeds.`,
            test: `Exact paired sign test on the towers where the two rules' choices differ in outcome, two-sided, α = ${f.alpha}: try ${which} of 2 sharing a 5% budget, front-loaded (2.5%, 2.5%).`,
            sampleSize: `${f.n} fresh seeds, ${f.start}–${f.last}, for 80% power at a share of ${round(f.share, 3)} (both curves' h_FF = 7 cells at ${f.budget}, ${f.pilot.rescued} against ${f.pilot.lost}, shrunk with a = 4).`,
            decisionRule: `Support if p < ${f.alpha} with more wins than losses; otherwise this try fails. No looks before the end.`,
            plan: { kind: "sign", n: f.n, alpha: f.alpha, rescue: f.rate * f.share, loss: f.rate * (1 - f.share), budget: f.sequence },
          },
        })}
      />
    </div>
  );
}

export function ThreeWayResult({ report: r, prediction, which = 1 }: { report: ThreeWayReport; prediction: PreregOutcome; which?: ThreeWayWhich }) {
  const { t } = useT();
  const f = threeWayPlan(which);
  const label = which === 3 ? t("The test at 325", "325 下的检验") : t(`Try ${which}`, `第 ${which} 次尝试`);
  const pv = signTestP(r.threeOnly, r.improvedOnly);
  const outcome: PreregOutcome = r.threeOnly > r.improvedOnly && pv < f.alpha ? "clear" : r.threeOnly > r.improvedOnly ? "direction" : "reversed";
  const d = r.threeOnly + r.improvedOnly;
  const share = d ? r.threeOnly / d : 0.5;
  const w = wilson(r.threeOnly, d) ?? { lo: 0, hi: 1 };
  const ok = outcome === prediction;
  return (
    <div className="space-y-1" data-select-threeway-result={which}>
      <p className={ok ? "text-xs text-solution" : "text-xs text-warn"} data-select-threeway-verdict={outcome} data-only={`${r.threeOnly}/${r.improvedOnly}`} data-differ={r.differ} data-p={round(pv, 5)}>
        {t(
          `${outcome === "clear" ? `${label} passed: at budget ${r.budget} the two rules chose differently on ${r.differ} of ${r.instances} towers; only the three-way rule's choice solved ${r.threeOnly} and only the improved rule's ${r.improvedOnly}, p = ${round(pv, 5)}, below its share α = ${round(100 * f.alpha, 2)}%.` : outcome === "direction" ? `${label} failed by its rule: only the three-way rule's choice solved ${r.threeOnly} and only the improved rule's ${r.improvedOnly}, p = ${round(pv, 4)}, not below its share α = ${round(100 * f.alpha, 2)}%.` : `${label} failed: only the three-way rule's choice solved ${r.threeOnly} and only the improved rule's ${r.improvedOnly}, no more.`}${ok ? " — as you predicted." : " — not what you predicted."} The share is ${round(share, 3)} (95% interval ${round(w.lo, 2)}–${round(w.hi, 2)}), against the ${round(f.share, 3)} the plan was sized for. It was asked at ${r.budget}; at 250 the pilot pointed the other way, so ${outcome === "clear" ? "this supports a rule for the larger budget, not a better rule everywhere" : "the idea stays a hypothesis"}. ${f.left > 0 ? `${round(100 * f.left, 2)}% of this sequence is left.` : "The sequence is spent."}`,
          `${outcome === "clear" ? `${label}通过：在预算 ${r.budget} 下，两条规则在 ${r.instances} 个积木塔中的 ${r.differ} 个上选择不同；只有三向规则的选择能解出 ${r.threeOnly} 个，只有改进规则的 ${r.improvedOnly} 个，p = ${round(pv, 5)}，低于它的份额 α = ${round(100 * f.alpha, 2)}%。` : outcome === "direction" ? `${label}按其规则不通过：只有三向规则的选择能解出 ${r.threeOnly} 个，只有改进规则的 ${r.improvedOnly} 个，p = ${round(pv, 4)}，没有低于它的份额 α = ${round(100 * f.alpha, 2)}%。` : `${label}失败：只有三向规则的选择能解出 ${r.threeOnly} 个，只有改进规则的 ${r.improvedOnly} 个，并不更多。`}${ok ? "——与你的预测一致。" : "——与你的预测不同。"}比例为 ${round(share, 3)}（95% 区间 ${round(w.lo, 2)}–${round(w.hi, 2)}），计划所依据的为 ${round(f.share, 3)}。它在 ${r.budget} 下检验；在 250 下预实验指向相反方向，所以${outcome === "clear" ? "这支持一条用于较大预算的规则，而不是处处更好的规则" : "这个想法仍是假设"}。${f.left > 0 ? `这个序列还剩 ${round(100 * f.left, 2)}%。` : "这个序列已用完。"}`,
        )}
      </p>
      <SaveToNotebook
        label={t(`Save the three-way rule's ${which === 3 ? "test at 325" : `try ${which}`} to the notebook (it can fill the registered report)`, `把三向规则的${which === 3 ? " 325 下的检验" : `第 ${which} 次尝试`}保存到笔记本（可用于填写注册报告）`)}
        build={() => ({
          name: `Three-way rule try ${which} · vs improved rule at budget ${r.budget}, seeds ${r.testSeeds[0]}–${r.testSeeds[1]}`,
          module: "meta-reasoning",
          configuration: { test: "selectthreeway", defer: r.defer, threshold: r.rule.threshold, budget: r.budget, testSeeds: r.testSeeds, sequence: f.sequence },
          results: `Three-way-only ${r.threeOnly}, improved-only ${r.improvedOnly} of ${r.instances} towers (${r.differ} chosen differently) at budget ${r.budget}; sign test p = ${round(pv, 5)}.`,
          resultRows: [{ test: `three-way rule try ${which}`, wins: r.threeOnly, losses: r.improvedOnly, n: r.instances, looks: r.outcomes.map((x) => (x === 1 ? "+" : x === -1 ? "-" : "0")).join("") }],
        })}
      />
    </div>
  );
}

export type EstimateOutcome = "high" | "mid" | "low";
/** Where the share lands: above 0.9, between 0.8 and 0.9, or below 0.8. */
export const estimateBand = (share: number): EstimateOutcome => (share > 0.9 ? "high" : share >= 0.8 ? "mid" : "low");

export function ImprovedEstimateView({ report: r, prediction }: { report: VariantReport; prediction: EstimateOutcome }) {
  const { t } = useT();
  const { rescued, lost } = r.vsPrior;
  const d = rescued + lost;
  const share = d ? rescued / d : 0.5;
  const w = wilson(rescued, d) ?? { lo: 0, hi: 1 };
  const band = estimateBand(share);
  const ok = band === prediction;
  const by = (id: string) => IMPROVED_TESTS.find((x) => x.id === id)!;
  const sh = (x: { rescued: number; lost: number }) => round(x.rescued / Math.max(1, x.rescued + x.lost), 2);
  const v = { rescued: r.variantOnly, lost: r.originalOnly };
  return (
    <div className="space-y-1" data-select-estimate-result data-outcome={band} data-only={`${rescued}/${lost}`} data-ci={`${round(share, 3)}|${round(w.lo, 3)}|${round(w.hi, 3)}`}>
      <p className={ok ? "text-xs text-solution" : "text-xs text-warn"}>
        {t(
          `On ${r.instances} fresh seeds (${r.testSeeds[0]}–${r.testSeeds[1]}) the improved rule's choice alone solved ${rescued} instances and the prior's alone ${lost}: a share of ${round(share, 3)}, 95% interval ${round(w.lo, 2)}–${round(w.hi, 2)}${ok ? " — as you predicted." : " — not what you predicted."} That is below the perfect ${by("improved1").rescued} against ${by("improved1").lost} of try 1 and close to its pilot's ${sh(by("improvedpilot"))}. Against the original rule on the same seeds the improved rule wins ${v.rescued} to ${v.lost}, as try 3 found. An estimate, not a test: it spends no budget and changes no verdict.`,
          `在 ${r.instances} 个新种子（${r.testSeeds[0]}–${r.testSeeds[1]}）上，只有改进规则的选择能解出 ${rescued} 个实例，只有先验的 ${lost} 个：比例 ${round(share, 3)}，95% 区间 ${round(w.lo, 2)}–${round(w.hi, 2)}${ok ? "——与你的预测一致。" : "——与你的预测不同。"}这低于第 1 次尝试完美的 ${by("improved1").rescued} 对 ${by("improved1").lost}，接近其预实验的 ${sh(by("improvedpilot"))}。在同样的种子上对原规则，改进规则以 ${v.rescued} 对 ${v.lost} 胜出，与第 3 次尝试的发现一致。这是估计，不是检验：它不花预算，也不改变任何结论。`,
        )}
      </p>
    </div>
  );
}

/** The budget-aware rule's rows: against the prior at each budget, and against the improved rule where the two differ. */
export function AwareTable({ rows }: { rows: AwareRow[] }) {
  const { t } = useT();
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[12.5px] sm:min-w-[30rem]" data-aware-table>
        <thead>
          <tr className="border-b border-line text-left font-mono text-[10px] uppercase tracking-widest text-muted">
            <th className="py-1 pr-2 font-normal">{t("Budget", "预算")}</th>
            <th className="py-1 pr-2 text-right font-normal">{t("Budget-aware vs prior", "随预算规则对先验")}</th>
            <th className="py-1 pr-2 text-right font-normal">{t("Improved vs prior", "改进规则对先验")}</th>
            <th className="py-1 text-right font-normal">{t("Budget-aware vs improved", "随预算规则对改进规则")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.budget} className="border-b border-line/50" data-aware-row={r.budget} data-counts={`${r.rescued}/${r.lost}|${r.improved.rescued}/${r.improved.lost}|${r.vsImproved.rescued}/${r.vsImproved.lost}`}>
              <td className="py-1 pr-2 font-mono">{r.budget}</td>
              <td className="py-1 pr-2 text-right font-mono">
                {r.rescued} / {r.lost}
              </td>
              <td className="py-1 pr-2 text-right font-mono">
                {r.improved.rescued} / {r.improved.lost}
              </td>
              <td className="py-1 text-right font-mono">{r.differ ? `${r.vsImproved.rescued} / ${r.vsImproved.lost}` : t("same rule", "同一规则")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export type AwarePrediction = "more" | "same" | "fewer";
/** Above the switch, does the budget-aware rule solve more towers than the improved rule (wins minus losses, summed)? */
export function awareOutcome(rows: AwareRow[], switchAbove = 300): AwarePrediction {
  const above = rows.filter((r) => r.budget > switchAbove);
  const net = above.reduce((a, r) => a + r.vsImproved.rescued - r.vsImproved.lost, 0);
  return net > 0 ? "more" : net < 0 ? "fewer" : "same";
}

export function AwareResult({ report: r, prediction }: { report: AwareReport; prediction: AwarePrediction }) {
  const { t } = useT();
  const outcome = awareOutcome(r.rows, r.switchAbove);
  const ok = outcome === prediction;
  const above = r.rows.filter((x) => x.budget > r.switchAbove);
  const w = above.reduce((a, x) => a + x.vsImproved.rescued, 0),
    l = above.reduce((a, x) => a + x.vsImproved.lost, 0);
  const lostAware = above.reduce((a, x) => a + x.lost, 0),
    lostImproved = above.reduce((a, x) => a + x.improved.lost, 0);
  return (
    <div className="space-y-1" data-select-aware-result data-select-aware-verdict={outcome} data-above={`${w}/${l}|${lostAware}/${lostImproved}`}>
      <AwareTable rows={r.rows} />
      <p className={ok ? "text-xs text-solution" : "text-xs text-warn"}>
        {t(
          `On ${r.instances} fresh towers (seeds ${r.testSeeds[0]}–${r.testSeeds[1]}), above ${r.switchAbove} the budget-aware rule won ${w} and lost ${l} against the improved rule, summed over ${above.length} budgets${ok ? " — as you predicted." : " — not what you predicted."} Its losses to the prior there fall from ${lostImproved} to ${lostAware}, while its rescues barely move. The same towers count at every budget, so these sums are not independent, and this is an estimate, not a test; 325 was never tested on its own.`,
          `在 ${r.instances} 个新积木塔（种子 ${r.testSeeds[0]}–${r.testSeeds[1]}）上，在 ${r.switchAbove} 以上，随预算规则对改进规则赢 ${w}、输 ${l}，合计 ${above.length} 个预算${ok ? "——与你的预测一致。" : "——与你的预测不同。"}在那里它输给先验的数量从 ${lostImproved} 降到 ${lostAware}，而挽救几乎不变。每个预算计的是同一批塔，所以这些合计并不独立，这是估计，不是检验；325 从未单独检验过。`,
        )}
      </p>
      <SaveToNotebook
        label={t("Save the budget-aware estimate to the notebook", "把随预算规则的估计保存到笔记本")}
        build={() => ({
          name: `Budget-aware rule estimate · improved rule up to ${r.switchAbove}, three-way above, seeds ${r.testSeeds[0]}–${r.testSeeds[1]}`,
          module: "meta-reasoning",
          configuration: { test: "selectaware", switchAbove: r.switchAbove, defer: r.defer, threshold: r.rule.threshold, testSeeds: r.testSeeds },
          results: r.rows.map((x) => `budget ${x.budget}: vs prior ${x.rescued}/${x.lost}, improved vs prior ${x.improved.rescued}/${x.improved.lost}, vs improved ${x.vsImproved.rescued}/${x.vsImproved.lost}`).join("; "),
        })}
      />
    </div>
  );
}

export function ThreeWay325PlanView() {
  const { t } = useT();
  const f = threeWayPlan(3);
  return (
    <div className="space-y-1" data-which={3} data-select-threeway-plan={`${f.n}|${f.alpha}|${f.start}|${f.last}|${round(100 * f.power, 1)}`} data-pilot={`${f.pilot.rescued}/${f.pilot.lost}`}>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Pilot, the budget-aware estimate's ${f.budget} row (fresh seeds, but already seen, and a different question): the three-way rule won ${f.pilot.rescued} and lost ${f.pilot.lost} against the improved rule on ${f.seeds} seeds. Plan: a new sequence, "${f.sequence.name}", with one try, so α = ${round(100 * f.alpha, 2)}%. Shrunk with a = 4 to a share of ${round(f.share, 3)} at only ${round(1000 * f.rate, 1)} disagreements per 1,000 seeds, it needs ${f.n} fresh seeds (${f.start}–${f.last}) for ${round(100 * f.power, 1)}% power.`,
          `预实验为随预算规则估计中 ${f.budget} 一行（新种子，但已看过，且是另一个问题）：在 ${f.seeds} 个种子上，三向规则对改进规则赢 ${f.pilot.rescued} 个、输 ${f.pilot.lost} 个。计划：一个新序列“325 下的三向规则 (${f.sequence.name})”，只有一次尝试，所以 α = ${round(100 * f.alpha, 2)}%。以 a = 4 收缩为比例 ${round(f.share, 3)}，而每 1,000 个种子只有 ${round(1000 * f.rate, 1)} 次分歧，它需要 ${f.n} 个新种子（${f.start}–${f.last}），功效 ${round(100 * f.power, 1)}%。`,
        )}
      </p>
      <SaveToNotebook
        label={t("Save the three-way rule's test at 325 as a ready-to-lock pre-registration", "把三向规则 325 下的检验保存为可锁定的预注册")}
        build={() => ({
          name: `Three-way rule at 325 plan · prior's choice at h_FF = 7, improved rule elsewhere, vs improved rule at budget ${f.budget}, seeds ${f.start}–${f.last}`,
          module: "meta-reasoning",
          configuration: { test: "selectthreeway", defer: [7], threshold: TRY3_THRESHOLD, budget: f.budget, pilot: f.pilot, a: 4, sequence: f.sequence, seeds: [f.start, f.last] },
          prereg: {
            ...emptyPrereg(),
            hypothesis: `At budget ${f.budget}, taking the prior's first choice where h_FF(start) = 7 (and the improved rule elsewhere) solves more of the larger towers than the improved rule, on fresh seeds.`,
            test: `Exact paired sign test on the towers where the two rules' choices differ in outcome, two-sided, α = ${f.alpha}: one try, a sequence of its own.`,
            sampleSize: `${f.n} fresh seeds, ${f.start}–${f.last}, for 80% power at a share of ${round(f.share, 3)} (the budget-aware estimate at ${f.budget}, ${f.pilot.rescued} against ${f.pilot.lost}, shrunk with a = 4).`,
            decisionRule: `Support if p < ${f.alpha} with more wins than losses; otherwise the test fails. No looks before the end.`,
            plan: { kind: "sign", n: f.n, alpha: f.alpha, rescue: f.rate * f.share, loss: f.rate * (1 - f.share), budget: f.sequence },
          },
        })}
      />
    </div>
  );
}

const STUMP_FEATURE: Record<string, string> = { ff: "h_FF", gc: "gc", gap: "gap", "ff-gc": "h_FF / gc", "lmcut-ff": "LM-cut / h_FF" };
const stumpFeature = (f: string) => STUMP_FEATURE[f] ?? f;
export type SizePrediction = "larger" | "never" | "every";
/** Where deferring at h_FF = 7 wins more than it loses against the rule: at every budget, at none, from some budget up, or mixed. */
export function sizeOutcome(rows: SizeLookRow[]): SizePrediction | "mixed" {
  const d = rows.map((r) => r.threeOnly - r.ruleOnly);
  if (d.every((x) => x > 0)) return "every";
  if (d.every((x) => x <= 0)) return "never";
  const first = d.findIndex((x) => x > 0);
  return d.slice(first).every((x) => x > 0) ? "larger" : "mixed";
}

export function SizeLookView({ report: r, prediction }: { report: SizeLookReport; prediction: SizePrediction }) {
  const { t } = useT();
  const outcome = sizeOutcome(r.rows);
  const ok = outcome === prediction;
  const cross = r.rows.find((x) => x.threeOnly > x.ruleOnly);
  return (
    <div className="space-y-1" data-select-size-result data-select-size-verdict={outcome} data-rule={`${r.rule.feature}|${r.rule.threshold}|${r.rule.below}|${r.rule.above}`} data-defer-towers={`${r.deferTowers}|${r.differ}|${r.instances}`}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[26rem] border-collapse text-[12.5px]">
          <thead>
            <tr className="border-b border-line text-left font-mono text-[10px] uppercase tracking-widest text-muted">
              <th className="py-1 pr-2 font-normal">{t("Budget", "预算")}</th>
              <th className="py-1 pr-2 text-right font-normal">{t("Three-way vs rule", "三向规则对规则")}</th>
              <th className="py-1 text-right font-normal">{t("Rule vs prior", "规则对先验")}</th>
            </tr>
          </thead>
          <tbody>
            {r.rows.map((x) => (
              <tr key={x.budget} className="border-b border-line/50" data-size-row={x.budget} data-counts={`${x.threeOnly}/${x.ruleOnly}|${x.vsPrior.rescued}/${x.vsPrior.lost}`}>
                <td className="py-1 pr-2 font-mono">{x.budget}</td>
                <td className={`py-1 pr-2 text-right font-mono ${x.threeOnly > x.ruleOnly ? "text-solution" : ""}`}>
                  {x.threeOnly} / {x.ruleOnly}
                </td>
                <td className="py-1 text-right font-mono">
                  {x.vsPrior.rescued} / {x.vsPrior.lost}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {r.byFF.length > 0 && <SizeByFFView generic={r.cfg.blocks !== 9} byFF={r.byFF.map((b) => ({ budget: b.budget, cells: b.cells.map((c) => [c.ff, c.rescued, c.lost] as [number, number, number]) }))} />}
      <p className={ok ? "text-xs text-solution" : "text-xs text-warn"}>
        {t(
          `On ${r.instances} towers of ${r.cfg.blocks} blocks (seeds ${r.testSeeds[0]}–${r.testSeeds[1]}), the rule fitted on that size's seeds 1–180 is ${stumpFeature(r.rule.feature)} ≤ ${round(r.rule.threshold, 3)} → ${r.rule.below}, else ${r.rule.above}${r.rule.feature === "gap" ? " (gap is (h_FF − LM-cut) / gc at the start)" : ""}. ${r.deferTowers} towers start at h_FF = 7, and on ${r.differ} of them the prior's choice differs from the rule's. ${outcome === "larger" ? `Deferring there loses at small budgets and wins from ${cross!.budget} up, the same shape as on 8 blocks` : outcome === "never" ? "Deferring there never wins more than it loses" : outcome === "every" ? "Deferring there wins at every budget" : "Deferring there wins at some budgets and loses at others, with no clean turn"}${ok ? " — as you predicted." : " — not what you predicted."} This is an exploratory pilot on seeds now seen: it can suggest a planned test at a larger budget on fresh seeds, but it is not one.`,
          `在 ${r.instances} 座 ${r.cfg.blocks} 块积木塔（种子 ${r.testSeeds[0]}–${r.testSeeds[1]}）上，在该尺寸种子 1–180 上拟合的规则是 ${r.rule.feature === "gap" ? "差距 (gap)" : stumpFeature(r.rule.feature)} ≤ ${round(r.rule.threshold, 3)} → ${r.rule.below}，否则 ${r.rule.above}${r.rule.feature === "gap" ? "（差距即起点的 (h_FF − LM-cut) / gc）" : ""}。有 ${r.deferTowers} 座塔从 h_FF = 7 开始，其中 ${r.differ} 座上先验的选择与规则不同。${outcome === "larger" ? `在那里让给先验，在小预算下会输，从 ${cross!.budget} 起会赢，与 8 块时的形状相同` : outcome === "never" ? "在那里让给先验从不赢多于输" : outcome === "every" ? "在那里让给先验在每个预算下都赢" : "在那里让给先验在一些预算下赢、另一些预算下输，没有清晰的转折"}${ok ? "——与你的预测一致。" : "——与你的预测不同。"}这是在现已看过的种子上的探索性预实验：它可以提出一个在新种子上、较大预算下的计划检验，但它本身不是检验。`,
        )}
      </p>
      <SaveToNotebook
        label={t(`Save the ${r.cfg.blocks}-block look to the notebook`, `把 ${r.cfg.blocks} 块积木塔的观察保存到笔记本`)}
        build={() => ({
          name: `Three-way rule on ${r.cfg.blocks}-block towers · exploratory look, seeds ${r.testSeeds[0]}–${r.testSeeds[1]}`,
          module: "meta-reasoning",
          configuration: { test: "selectsize", cfg: r.cfg, rule: r.rule, defer: r.defer, testSeeds: r.testSeeds },
          results: r.rows.map((x) => `budget ${x.budget}: three-way vs rule ${x.threeOnly}/${x.ruleOnly}, rule vs prior ${x.vsPrior.rescued}/${x.vsPrior.lost}`).join("; "),
        })}
      />
    </div>
  );
}

/** The planned test on 9-block towers: one try at 5%, sized from the look's 450 row, shrunk with a = 4. */
export const SIZE_PLAN_BUDGET: AlphaBudget = { tries: 1, index: 1, rule: "front", name: "three-way rule on 9 blocks" };
export const SIZE10_PLAN_BUDGET: AlphaBudget = { tries: 1, index: 1, rule: "front", name: "three-way rule on 10 blocks" };
export const LOWTAIL_PLAN_BUDGET: AlphaBudget = { tries: 1, index: 1, rule: "front", name: "low-end rule on 7 blocks" };
/**
 * The planned size tests: 9 blocks at 450 (from the look's 450 row), 10 blocks at 500 (from that look's 500 row, the cost-benefit view's pick),
 * and 7 blocks at 300 with deferral on that size's low end, h_FF 1 to 6 (from the low-end pilot's 300 row, the next pick).
 */
export function sizeTestPlan(blocks: 7 | 9 | 10 = 9) {
  const budget = blocks === 9 ? SIZE_TEST_BUDGET : blocks === 10 ? SIZE10_TEST_BUDGET : LOWTAIL_TEST_BUDGET;
  const row = (blocks === 9 ? SIZE_LOOK_ROWS : blocks === 10 ? SIZE10_ROWS : LOWTAIL_ROWS).find((x) => x.budget === budget)!;
  const look = blocks === 9 ? SIZE_LOOK_TEST : blocks === 10 ? SIZE10_TEST : LOWTAIL_TEST;
  const test = blocks === 9 ? SIZE_TEST : blocks === 10 ? SIZE10_PLANNED : LOWTAIL_PLANNED;
  const seq = blocks === 9 ? SIZE_PLAN_BUDGET : blocks === 10 ? SIZE10_PLAN_BUDGET : LOWTAIL_PLAN_BUDGET;
  const defer = blocks === 7 ? LOWTAIL_DEFER : [7];
  const pilot = { rescued: row.threeOnly, lost: row.ruleOnly };
  const seeds = look[1] - look[0] + 1;
  const sh = shrinkEvidence({ id: "size", rescued: pilot.rescued, lost: pilot.lost, seeds }, 4);
  const rate = (pilot.rescued + pilot.lost) / seeds;
  const alpha = spendAlpha(seq.tries, seq.index, seq.rule);
  const n = seedsForPower(rate * sh.share, rate * (1 - sh.share), 0.8, alpha, 30000, 50)!;
  const raw = seedsForPower(rate * (pilot.rescued / (pilot.rescued + pilot.lost)), rate * (pilot.lost / (pilot.rescued + pilot.lost)), 0.8, alpha, 30000, 50)!;
  return { blocks, budget, look, seq, defer, pilot, seeds, alpha, n, raw, share: sh.share, rate, power: signTestPower(n, rate * sh.share, rate * (1 - sh.share), alpha), start: test[0], last: test[0] + n - 1 };
}

/** How the planned test names its rule and its pilot: the three-way rule (deferring at h_FF = 7), or on 7 blocks the low-end rule (deferring at h_FF 1 to 6). */
function sizeTestWords(blocks: 7 | 9 | 10) {
  return blocks === 7
    ? { rule: { en: "the low-end rule", zh: "低端规则" }, pilot: { en: "the low-end pilot's", zh: "低端预实验中" }, seqZh: "7 块上的低端规则", defer: "h_FF(start) is 1 to 6", name: "Low-end rule on 7-block towers" }
    : { rule: { en: "the three-way rule", zh: "三向规则" }, pilot: { en: "the exploratory look's", zh: "探索性观察中" }, seqZh: `${blocks} 块上的三向规则`, defer: "h_FF(start) = 7", name: `Three-way rule on ${blocks}-block towers` };
}

export function SizeTestPlanView({ blocks = 9 }: { blocks?: 7 | 9 | 10 }) {
  const { t } = useT();
  const f = sizeTestPlan(blocks);
  const w = sizeTestWords(blocks);
  return (
    <div className="space-y-1" data-select-size-plan={`${f.n}|${f.alpha}|${f.start}|${f.last}|${round(100 * f.power, 1)}`} data-pilot={`${f.pilot.rescued}/${f.pilot.lost}`} data-raw={f.raw}>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Pilot, ${w.pilot.en} ${f.budget} row on seeds ${f.look[0]}–${f.look[1]} (now seen): ${w.rule.en} won ${f.pilot.rescued} and lost ${f.pilot.lost} against the refitted rule. Plan: a new sequence, "${f.seq.name}", with one try, so α = ${round(100 * f.alpha, 2)}%. Taken at face value the pilot would ask for only ${f.raw} seeds; shrunk with a = 4 to a share of ${round(f.share, 3)} at ${round(1000 * f.rate, 1)} disagreements per 1,000 seeds, it needs ${f.n} fresh seeds (${f.start}–${f.last}) for ${round(100 * f.power, 1)}% power.`,
          `预实验为${w.pilot.zh} ${f.budget} 一行，种子 ${f.look[0]}–${f.look[1]}（现已看过）：${w.rule.zh}对重新拟合的规则赢 ${f.pilot.rescued} 个、输 ${f.pilot.lost} 个。计划：一个新序列“${w.seqZh} (${f.seq.name})”，只有一次尝试，所以 α = ${round(100 * f.alpha, 2)}%。按表面值，预实验只需要 ${f.raw} 个种子；以 a = 4 收缩为比例 ${round(f.share, 3)}，每 1,000 个种子 ${round(1000 * f.rate, 1)} 次分歧，它需要 ${f.n} 个新种子（${f.start}–${f.last}），功效 ${round(100 * f.power, 1)}%。`,
        )}
      </p>
      <SaveToNotebook
        label={t(`Save the ${blocks}-block test as a ready-to-lock pre-registration`, `把 ${blocks} 块积木塔的检验保存为可锁定的预注册`)}
        build={() => ({
          name: `${w.name} plan · vs the refitted rule at budget ${f.budget}, seeds ${f.start}–${f.last}`,
          module: "meta-reasoning",
          configuration: { test: "selectsize", blocks, defer: f.defer, budget: f.budget, pilot: f.pilot, a: 4, sequence: f.seq, seeds: [f.start, f.last] },
          prereg: {
            ...emptyPrereg(),
            hypothesis: `On ${blocks}-block towers at budget ${f.budget}, taking the prior's first choice where ${w.defer} (and the rule refitted on that size elsewhere) solves more towers than the refitted rule, on fresh seeds.`,
            test: `Exact paired sign test on the towers where the two rules' choices differ in outcome, two-sided, α = ${f.alpha}: one try, a sequence of its own.`,
            sampleSize: `${f.n} fresh seeds, ${f.start}–${f.last}, for 80% power at a share of ${round(f.share, 3)} (${blocks === 7 ? "the pilot's" : "the look's"} ${f.budget} row, ${f.pilot.rescued} against ${f.pilot.lost}, shrunk with a = 4).`,
            decisionRule: `Support if p < ${f.alpha} with more wins than losses; otherwise the test fails. No looks before the end.`,
            plan: { kind: "sign", n: f.n, alpha: f.alpha, rescue: f.rate * f.share, loss: f.rate * (1 - f.share), budget: f.seq },
          },
        })}
      />
    </div>
  );
}

export function SizeTestResult({ report: r, prediction }: { report: SizeLookReport; prediction: PreregOutcome }) {
  const blocks: 7 | 9 | 10 = r.cfg.blocks === 10 ? 10 : r.cfg.blocks === 7 ? 7 : 9;
  const { t } = useT();
  const f = sizeTestPlan(blocks);
  const wd = sizeTestWords(blocks);
  const x = r.rows[0];
  const pv = signTestP(x.threeOnly, x.ruleOnly);
  const outcome: PreregOutcome = x.threeOnly > x.ruleOnly && pv < f.alpha ? "clear" : x.threeOnly > x.ruleOnly ? "direction" : "reversed";
  const d = x.threeOnly + x.ruleOnly;
  const w = wilson(x.threeOnly, d) ?? { lo: 0, hi: 1 };
  const ok = outcome === prediction;
  return (
    <div className="space-y-1" data-select-size-test-result>
      <p className={ok ? "text-xs text-solution" : "text-xs text-warn"} data-select-size-test-verdict={outcome} data-only={`${x.threeOnly}/${x.ruleOnly}`} data-differ={r.differ}>
        {t(
          `${outcome === "clear" ? `Passed: on ${r.instances} towers of ${r.cfg.blocks} blocks at budget ${x.budget}, the two rules chose differently on ${r.differ}; only ${wd.rule.en}'s choice solved ${x.threeOnly} and only the refitted rule's ${x.ruleOnly}, p = ${pv < 0.0001 ? "< 0.0001" : round(pv, 4)}, below α = ${round(100 * f.alpha, 2)}%.` : outcome === "direction" ? `Failed by its rule: only ${wd.rule.en}'s choice solved ${x.threeOnly} and only the refitted rule's ${x.ruleOnly}, p = ${round(pv, 4)}, not below α = ${round(100 * f.alpha, 2)}%.` : `Failed: only ${wd.rule.en}'s choice solved ${x.threeOnly} and only the refitted rule's ${x.ruleOnly}, no more.`}${ok ? " — as you predicted." : " — not what you predicted."} The share is ${round(d ? x.threeOnly / d : 0.5, 3)} (95% interval ${round(w.lo, 2)}–${round(w.hi, 2)}), against the ${round(f.share, 3)} the plan was sized for.`,
          `${outcome === "clear" ? `通过：在预算 ${x.budget} 下的 ${r.instances} 座 ${r.cfg.blocks} 块积木塔上，两条规则在 ${r.differ} 座上选择不同；只有${wd.rule.zh}的选择能解出 ${x.threeOnly} 座，只有重新拟合的规则的 ${x.ruleOnly} 座，p = ${pv < 0.0001 ? "< 0.0001" : round(pv, 4)}，低于 α = ${round(100 * f.alpha, 2)}%。` : outcome === "direction" ? `按其规则不通过：只有${wd.rule.zh}的选择能解出 ${x.threeOnly} 座，只有重新拟合的规则的 ${x.ruleOnly} 座，p = ${round(pv, 4)}，没有低于 α = ${round(100 * f.alpha, 2)}%。` : `不通过：只有${wd.rule.zh}的选择能解出 ${x.threeOnly} 座，只有重新拟合的规则的 ${x.ruleOnly} 座，并不更多。`}${ok ? "——与你的预测一致。" : "——与你的预测不同。"}比例为 ${round(d ? x.threeOnly / d : 0.5, 3)}（95% 区间 ${round(w.lo, 2)}–${round(w.hi, 2)}），计划所依据的为 ${round(f.share, 3)}。`,
        )}
      </p>
      <SaveToNotebook
        label={t(`Save the ${blocks}-block test to the notebook (it can fill the registered report)`, `把 ${blocks} 块积木塔的检验保存到笔记本（可用于填写注册报告）`)}
        build={() => ({
          name: `${wd.name} · vs the refitted rule at budget ${x.budget}, seeds ${r.testSeeds[0]}–${r.testSeeds[1]}`,
          module: "meta-reasoning",
          configuration: { test: "selectsize", cfg: r.cfg, rule: r.rule, defer: r.defer, budget: x.budget, testSeeds: r.testSeeds, sequence: f.seq },
          results: `${blocks === 7 ? "Low-end" : "Three-way"}-only ${x.threeOnly}, refitted-only ${x.ruleOnly} of ${r.instances} towers (${r.differ} chosen differently) at budget ${x.budget}; sign test p = ${round(pv, 6)}.`,
          resultRows: [{ test: f.seq.name!, wins: x.threeOnly, losses: x.ruleOnly, n: r.instances }],
        })}
      />
    </div>
  );
}

/** The refitted rule against the prior on 9-block towers, by h_FF(start) and budget: where its losses come from as the budget grows. */
export function SizeByFFView({ byFF, generic = false }: { byFF: { budget: number; cells: [number, number, number][] }[]; generic?: boolean }) {
  const { t } = useT();
  const ffs = [...new Set(byFF.flatMap((b) => b.cells.map((c) => c[0])))].sort((a, b) => a - b);
  const at = (b: (typeof byFF)[number], ff: number) => b.cells.find((c) => c[0] === ff);
  return (
    <div className="space-y-1" data-size-byff={byFF.map((b) => b.cells.reduce((a, c) => a + c[2], 0)).join("|")}>
      <p className="text-xs text-muted">
        {generic ? t("The refitted rule against the prior, split by h_FF(start): rescued / lost in each cell, in amber where it loses more than it rescues. An exploratory split on seeds already seen.", "重新拟合的规则对先验，按 h_FF(start) 拆分：每格为挽救 / 损失，输多于挽救的格子以琥珀色标出。这是在已看过的种子上的探索性拆分。") : t(
          "The refitted rule against the prior, split by h_FF(start): rescued / lost in each cell. Losses grow first at h_FF = 7, then at 8, and start at 9 to 11 by the largest budgets, while the cells below the split stay all wins. An exploratory split on seeds already seen.",
          "重新拟合的规则对先验，按 h_FF(start) 拆分：每格为挽救 / 损失。损失先在 h_FF = 7 增长，然后在 8，到最大的预算时在 9 到 11 也开始出现，而切分点以下的格子始终全是赢。这是在已看过的种子上的探索性拆分。",
        )}
      </p>
      <div className="overflow-x-auto">
        <table className="border-collapse font-mono text-[11px] sm:text-[11.5px]">
          <thead>
            <tr className="border-b border-line text-left text-[10px] uppercase tracking-widest text-muted">
              <th className="py-1 pr-2 sm:pr-3 font-normal">h_FF</th>
              {byFF.map((b) => (
                <th key={b.budget} className="py-1 pr-2 sm:pr-3 text-right font-normal">
                  {b.budget}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ffs.map((ff) => (
              <tr key={ff} className="border-b border-line/40" data-size-byff-row={ff}>
                <td className="py-0.5 pr-2 sm:pr-3">{ff}</td>
                {byFF.map((b) => {
                  const c = at(b, ff);
                  return (
                    <td key={b.budget} className={`py-0.5 pr-2 sm:pr-3 text-right ${c && c[2] > c[1] ? "text-warn" : ""}`}>
                      {c ? `${c[1]}/${c[2]}` : "—"}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** The three-way rule against each size's refitted rule, side by side (exploratory looks on seeds now seen). */
export function sizesAcross() {
  return [
    { blocks: 7, rows: SIZE7_ROWS, rule: SIZE7_META.rule, deferTowers: SIZE7_META.deferTowers },
    { blocks: 9, rows: SIZE_LOOK_ROWS, rule: { feature: "ff", threshold: 6.5, below: "ff", above: "gc" }, deferTowers: 69 },
    { blocks: 10, rows: SIZE10_ROWS, rule: SIZE10_META.rule, deferTowers: SIZE10_META.deferTowers },
  ];
}

export function SizesComparedView() {
  const { t } = useT();
  const sizes = sizesAcross();
  const budgets = sizes[0].rows.map((r) => r.budget);
  return (
    <div className="space-y-1" data-sizes-compared={sizes.map((z) => `${z.blocks}:${sizeOutcome(z.rows)}`).join("|")}>
      <p className="text-xs text-muted">
        {t(
          "Deferring to the prior at h_FF = 7 against the rule refitted on each size's own seeds 1–180: towers only the three-way rule solves / only the refitted rule solves, on 1,000 fresh seeds per size. The refitted rules differ: on 7 blocks it splits on h_FF / gc, on 9 blocks on h_FF (with the improved rule's threshold), on 10 blocks on gap. Exploratory looks on seeds now seen.",
          "在 h_FF = 7 处让给先验，对比在每个尺寸自己的种子 1–180 上重新拟合的规则：只有三向规则解出的塔 / 只有重新拟合的规则解出的塔，每个尺寸 1,000 个新种子。重新拟合的规则各不相同：7 块时按 h_FF / gc 切分，9 块时按 h_FF（用改进规则的阈值），10 块时按差距 (gap)。这些是在现已看过的种子上的探索性观察。",
        )}
      </p>
      <div className="overflow-x-auto">
        <table className="border-collapse font-mono text-[11.5px]">
          <thead>
            <tr className="border-b border-line text-left text-[10px] uppercase tracking-widest text-muted">
              <th className="py-1 pr-3 font-normal">{t("Budget", "预算")}</th>
              {sizes.map((z) => (
                <th key={z.blocks} className="py-1 pr-3 text-right font-normal">
                  {t(`${z.blocks} blocks`, `${z.blocks} 块`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {budgets.map((b) => (
              <tr key={b} className="border-b border-line/40" data-sizes-row={b}>
                <td className="py-0.5 pr-3">{b}</td>
                {sizes.map((z) => {
                  const r = z.rows.find((x) => x.budget === b)!;
                  return (
                    <td key={z.blocks} className={`py-0.5 pr-3 text-right ${r.threeOnly > r.ruleOnly ? "text-solution" : r.threeOnly < r.ruleOnly ? "text-warn" : ""}`}>
                      {r.threeOnly}/{r.ruleOnly}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs">
        {t(
          `On 9 and 10 blocks deferring loses at the smallest budget and wins from 300 or 350 up, though the refitted rules take different forms. On 7 blocks it loses at every budget: there h_FF = 7 is a common starting value (${sizes[0].deferTowers} of 1,000 towers) rather than the hard case it is on larger towers, and the refitted rule already does as well as the prior. So the mechanism is about where h_FF = 7 falls in a size's range, not about the number 7.`,
          `在 9 块和 10 块上，让给先验在最小预算下会输，从 300 或 350 起会赢，尽管重新拟合的规则形式不同。在 7 块上它在每个预算下都输：那里 h_FF = 7 是常见的起始值（1,000 座塔中有 ${sizes[0].deferTowers} 座），而不是较大积木塔上的难题，而且重新拟合的规则已经和先验一样好。所以这个机制关乎 h_FF = 7 落在该尺寸取值范围的哪里，而不是数字 7 本身。`,
        )}
      </p>
    </div>
  );
}

/** Where h_FF = 7 falls in each size's range: the share of towers starting below it, and at it. */
export function ffPosition() {
  return SIZE_FF_COUNTS.map(({ blocks, counts }) => {
    const total = counts.reduce((a, c) => a + c[1], 0);
    const below = counts.filter((c) => c[0] < 7).reduce((a, c) => a + c[1], 0);
    const at = counts.find((c) => c[0] === 7)?.[1] ?? 0;
    return { blocks, total, below: below / total, at: at / total };
  });
}

export function FFPositionView() {
  const { t } = useT();
  const rows = ffPosition();
  const pct = (x: number) => `${round(100 * x, 1)}%`;
  return (
    <div className="space-y-1" data-ff-position={rows.map((r) => `${r.blocks}:${round(100 * r.below, 1)}`).join("|")}>
      <p className="text-xs text-muted">
        {t(
          "Where h_FF = 7 falls in each size's range: the share of 1,000 towers whose start has h_FF below 7, and exactly 7. Deferring at h_FF = 7 passed its tests on 8, 9 and 10 blocks, where 7 is in the low tail, and lost on 7 blocks, where a third of towers start below it.",
          "h_FF = 7 落在各尺寸取值范围的哪里：1,000 座塔中起点 h_FF 低于 7 的比例，以及恰好为 7 的比例。在 h_FF = 7 处让步在 8、9 和 10 块上通过了检验，那里 7 处于低端尾部；在 7 块上它输了，那里有三分之一的塔起点低于 7。",
        )}
      </p>
      <div className="overflow-x-auto">
        <table className="border-collapse font-mono text-[11.5px]">
          <thead>
            <tr className="border-b border-line text-left text-[10px] uppercase tracking-widest text-muted">
              <th className="py-1 pr-3 font-normal">{t("Size", "尺寸")}</th>
              <th className="py-1 pr-3 text-right font-normal">{t("Below 7", "低于 7")}</th>
              <th className="py-1 pr-3 text-right font-normal">{t("At 7", "等于 7")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.blocks} className="border-b border-line/40" data-ff-position-row={r.blocks}>
                <td className="py-0.5 pr-3">{t(`${r.blocks} blocks`, `${r.blocks} 块`)}</td>
                <td className="py-0.5 pr-3 text-right">{pct(r.below)}</td>
                <td className="py-0.5 pr-3 text-right">{pct(r.at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** The low-end pilot on 7 blocks: deferring at h_FF 1 to 6 against the refitted rule (exploratory, fresh seeds now seen). */
export function LowTailView({ rows, deferTowers, differ, instances, prediction }: { rows: SizeLookRowData[]; deferTowers: number; differ: number; instances: number; prediction?: SizePrediction }) {
  const { t } = useT();
  const outcome = sizeOutcome(rows);
  const ok = prediction === undefined || outcome === prediction;
  const first = rows[0];
  return (
    <div className="space-y-1" data-select-lowtail-result data-lowtail-verdict={outcome} data-lowtail-counts={rows.map((r) => `${r.threeOnly}/${r.ruleOnly}`).join("|")} data-lowtail-towers={`${deferTowers}|${differ}|${instances}`}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[12.5px] sm:min-w-[26rem]">
          <thead>
            <tr className="border-b border-line text-left font-mono text-[10px] uppercase tracking-widest text-muted">
              <th className="py-1 pr-2 font-normal">{t("Budget", "预算")}</th>
              <th className="py-1 pr-2 text-right font-normal">{t("Low end vs rule", "低端对规则")}</th>
              <th className="py-1 text-right font-normal">{t("Rule vs prior", "规则对先验")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.budget} className="border-b border-line/50" data-lowtail-row={x.budget}>
                <td className="py-1 pr-2 font-mono">{x.budget}</td>
                <td className={`py-1 pr-2 text-right font-mono ${x.threeOnly > x.ruleOnly ? "text-solution" : ""}`}>
                  {x.threeOnly} / {x.ruleOnly}
                </td>
                <td className={`py-1 text-right font-mono ${x.vsPrior.rescued < x.vsPrior.lost ? "text-warn" : ""}`}>
                  {x.vsPrior.rescued} / {x.vsPrior.lost}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={ok ? "text-xs text-solution" : "text-xs text-warn"}>
        {t(
          `On ${instances} fresh 7-block towers, ${deferTowers} start at h_FF 1 to 6, and on ${differ} of them the prior's choice differs from the refitted rule's. ${outcome === "every" ? `Deferring on that low end wins at every budget (${first.threeOnly} against ${first.ruleOnly} at ${first.budget})` : outcome === "never" ? "Deferring on that low end never wins more than it loses" : outcome === "larger" ? "Deferring on that low end loses at small budgets and wins at larger ones" : "Deferring on that low end wins at some budgets and loses at others"}${prediction === undefined ? "." : ok ? " — as you predicted." : " — not what you predicted."} That fits the idea that the mechanism follows the low end of a size's h_FF range. But on these seeds the refitted rule loses to the prior overall, so part of the gain is just handing a third of the towers back to the prior. This is an exploratory pilot, not a test.`,
          `在 ${instances} 座新的 7 块积木塔上，有 ${deferTowers} 座起点 h_FF 为 1 到 6，其中 ${differ} 座上先验的选择与重新拟合的规则不同。${outcome === "every" ? `在这个低端让给先验在每个预算下都赢（${first.budget} 下 ${first.threeOnly} 对 ${first.ruleOnly}）` : outcome === "never" ? "在这个低端让给先验从不赢多于输" : outcome === "larger" ? "在这个低端让给先验在小预算下输、在较大预算下赢" : "在这个低端让给先验在一些预算下赢、另一些预算下输"}${prediction === undefined ? "。" : ok ? "——与你的预测一致。" : "——与你的预测不同。"}这符合“机制跟随该尺寸 h_FF 范围低端”的想法。但在这些种子上，重新拟合的规则总体上输给先验，所以部分收益只是把三分之一的塔交还给先验。这是探索性预实验，不是检验。`,
        )}
      </p>
    </div>
  );
}

export interface NextCandidate {
  id: string;
  label: { en: string; zh: string };
  budget: number;
  pilot: { won: number; lost: number };
  seeds: number;
  share: number;
  rate: number;
  /** net towers gained per 1,000, from the shrunk share */
  net: number;
  /** fresh seeds a one-try test at 5% needs for 80% power, or null when the pilot points the other way */
  n: number | null;
  /** the planned test's counts, once it has been run */
  tested?: { won: number; lost: number; pass: boolean };
}

/** Candidate next tests from the recorded pilots, each sized as a one-try test at 5% with the pilot shrunk (a = 4), cheapest first. */
export function nextTestCandidates(): NextCandidate[] {
  const cand = (id: string, label: { en: string; zh: string }, budget: number, won: number, lost: number, seeds = 1000): NextCandidate => {
    const sh = shrinkEvidence({ id, rescued: won, lost, seeds }, 4);
    const rate = (won + lost) / seeds;
    return { id, label, budget, pilot: { won, lost }, seeds, share: sh.share, rate, net: 1000 * rate * (2 * sh.share - 1), n: won > lost ? seedsForPower(rate * sh.share, rate * (1 - sh.share), 0.8, 0.05, 60000, 50) : null };
  };
  const d = (b: number) => DEFER_LOOK_ROWS.find((r) => r.budget === b)!;
  const z10 = (b: number) => SIZE10_ROWS.find((r) => r.budget === b)!;
  const z7 = SIZE7_ROWS[0];
  const lt = (b: number) => LOWTAIL_ROWS.find((r) => r.budget === b)!;
  const s10 = IMPROVED_TESTS.find((x) => x.id === "size10")!;
  const lt7 = IMPROVED_TESTS.find((x) => x.id === "lowtail7")!;
  const list = [
    cand("defer8-450", { en: "9 blocks: defer at h_FF 7 and 8, not 7 alone", zh: "9 块：在 h_FF 7 和 8 处让步，而不只在 7" }, 450, d(450).wideOnly, d(450).narrowOnly),
    cand("defer8-500", { en: "9 blocks: defer at h_FF 7 and 8, not 7 alone", zh: "9 块：在 h_FF 7 和 8 处让步，而不只在 7" }, 500, d(500).wideOnly, d(500).narrowOnly),
    cand("size10-450", { en: "10 blocks: three-way rule against the refitted rule", zh: "10 块：三向规则对重新拟合的规则" }, 450, z10(450).threeOnly, z10(450).ruleOnly),
    { ...cand("size10-500", { en: "10 blocks: three-way rule against the refitted rule", zh: "10 块：三向规则对重新拟合的规则" }, 500, z10(500).threeOnly, z10(500).ruleOnly), tested: { won: s10.rescued, lost: s10.lost, pass: s10.rescued > s10.lost && signTestP(s10.rescued, s10.lost) < 0.05 } },
    { ...cand("lowtail-300", { en: "7 blocks: defer at h_FF 1 to 6 instead", zh: "7 块：改为在 h_FF 1 到 6 处让步" }, 300, lt(300).threeOnly, lt(300).ruleOnly), tested: { won: lt7.rescued, lost: lt7.lost, pass: lt7.rescued > lt7.lost && signTestP(lt7.rescued, lt7.lost) < 0.05 } },
    cand("lowtail-500", { en: "7 blocks: defer at h_FF 1 to 6 instead", zh: "7 块：改为在 h_FF 1 到 6 处让步" }, 500, lt(500).threeOnly, lt(500).ruleOnly),
    cand("size7-250", { en: "7 blocks: three-way rule against the refitted rule", zh: "7 块：三向规则对重新拟合的规则" }, z7.budget, z7.threeOnly, z7.ruleOnly),
  ];
  // tested questions first (they are answered), then the open ones from cheapest to dearest
  return list.sort((a, b) => (a.tested ? 0 : 1) - (b.tested ? 0 : 1) || (a.n ?? Infinity) - (b.n ?? Infinity));
}

export function NextTestView() {
  const { t, tb } = useT();
  const c = nextTestCandidates();
  const done = c.filter((x) => x.tested);
  const best = c.find((x) => !x.tested && x.n !== null)!;
  const defer = c.filter((x) => x.id.startsWith("defer8") && x.n !== null);
  const cheapDefer = defer.reduce((a, x) => (x.n! < a.n! ? x : a), defer[0]);
  return (
    <div className="space-y-1" data-next-tests={c.map((x) => `${x.id}:${x.tested ? "tested" : (x.n ?? "—")}`).join("|")}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[12.5px] sm:min-w-[30rem]">
          <thead>
            <tr className="border-b border-line text-left font-mono text-[10px] uppercase tracking-widest text-muted">
              <th className="py-1 pr-2 font-normal">{t("Question", "问题")}</th>
              <th className="py-1 pr-2 text-right font-normal">{t("Pilot", "预实验")}</th>
              <th className="py-1 pr-2 text-right font-normal">{t("Net gain per 1,000", "每 1,000 净收益")}</th>
              <th className="py-1 text-right font-normal">{t("Seeds for a test", "检验所需种子")}</th>
            </tr>
          </thead>
          <tbody>
            {c.map((x) => (
              <tr key={x.id} className="border-b border-line/50 align-baseline" data-next-test={x.id}>
                <td className="py-1 pr-2">
                  {tb(x.label)} <span className="font-mono text-muted">· {x.budget}</span>
                </td>
                <td className="whitespace-nowrap py-1 pr-2 text-right font-mono">
                  {x.pilot.won} / {x.pilot.lost}
                </td>
                <td className="py-1 pr-2 text-right font-mono">{x.n === null ? "—" : round(x.net, 1)}</td>
                <td className={`py-1 text-right font-mono ${x.tested?.pass ? "text-solution" : ""}`}>{x.tested ? t(`tested: ${x.tested.won} / ${x.tested.lost}, ${x.tested.pass ? "passed" : "failed"}`, `已检验：${x.tested.won} / ${x.tested.lost}，${x.tested.pass ? "通过" : "未通过"}`) : x.n === null ? t("no test", "不检验") : x.n.toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs">
        {t(
          `Each pilot is shrunk towards a coin flip (a = 4) and sized as a one-try test at 5% with 80% power. The net gain is what adopting the rule would add per 1,000 towers if the shrunk share were true. ${done.map((x) => `${x.label.en} at ${x.budget} was the cheapest open question when it was picked and has been tested: ${x.tested!.won} against ${x.tested!.lost}, ${x.tested!.pass ? "passed" : "failed"}. `).join("")}The cheapest open question is ${best.label.en.toLowerCase()} at ${best.budget}: ${best.n!.toLocaleString("en-US")} seeds for about ${round(best.net, 1)} towers per 1,000. Deferring at h_FF = 8 as well would cost at least ${cheapDefer.n!.toLocaleString("en-US")} seeds for about ${round(cheapDefer.net, 1)}. A pilot that points the other way gets no test. These are estimates from seeds now seen, for choosing what to test, not results.`,
          `每个预实验都向抛硬币收缩（a = 4），并按一次 α = 5%、功效 80% 的检验确定规模。净收益是：如果收缩后的比例为真，采用该规则每 1,000 座塔能多解出多少座。${done.map((x) => `${x.label.zh}，预算 ${x.budget}，被选中时是最便宜的开放问题，已经检验：${x.tested!.won} 对 ${x.tested!.lost}，${x.tested!.pass ? "通过" : "未通过"}。`).join("")}最便宜的开放问题是 ${best.label.zh}，预算 ${best.budget}：${best.n!.toLocaleString("en-US")} 个种子，约每 1,000 座 ${round(best.net, 1)} 座。在 h_FF = 8 也让步至少要 ${cheapDefer.n!.toLocaleString("en-US")} 个种子，约 ${round(cheapDefer.net, 1)} 座。方向相反的预实验不做检验。这些是在现已看过的种子上用于选择检验的估计，不是结果。`,
        )}
      </p>
    </div>
  );
}

/** What narrowing the 7-block low-end rule to its top value would change: the towers below it are the only ones where the two rules differ. */
export function lowTailNarrowing(budget = LOWTAIL_TEST_BUDGET) {
  const i = SIZE_LOOK_BUDGETS.indexOf(budget);
  const top = LOWTAIL_BYFF[LOWTAIL_BYFF.length - 1];
  const below = LOWTAIL_BYFF.slice(0, -1);
  const wins = below.reduce((a, x) => a + x.rows[i][0], 0);
  const losses = below.reduce((a, x) => a + x.rows[i][1], 0);
  return { budget, top: top.ff, topRow: top.rows[i], wins, losses, total: LOWTAIL_BYFF.reduce((a, x) => a + x.rows[i][0], 0), worth: losses > wins };
}

/** The low-end pilot split by h_FF(start): which values carry the gain (seen seeds, exploratory). */
export function LowTailSplitView() {
  const { t } = useT();
  const n = lowTailNarrowing();
  return (
    <div className="space-y-1" data-lowtail-split={LOWTAIL_BYFF.map((x) => `${x.ff}:${x.rows[SIZE_LOOK_BUDGETS.indexOf(n.budget)].join("/")}`).join("|")} data-narrow={`${n.wins}|${n.losses}|${n.worth ? "pilot" : "no"}`}>
      <div className="overflow-x-auto">
        <table className="border-collapse font-mono text-[11px] sm:text-[11.5px]">
          <thead>
            <tr className="border-b border-line text-left text-[10px] uppercase tracking-widest text-muted">
              <th className="py-1 pr-2 font-normal sm:pr-3">h_FF</th>
              <th className="py-1 pr-2 text-right font-normal sm:pr-3">{t("Towers", "塔数")}</th>
              {SIZE_LOOK_BUDGETS.map((b) => (
                <th key={b} className="py-1 pr-2 text-right font-normal sm:pr-3">
                  {b}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {LOWTAIL_BYFF.map((x) => (
              <tr key={x.ff} className="border-b border-line/50" data-lowtail-split-row={x.ff}>
                <td className="py-1 pr-2 sm:pr-3">{x.ff}</td>
                <td className="py-1 pr-2 text-right sm:pr-3">{x.deferTowers}</td>
                {x.rows.map(([w, l], i) => (
                  <td key={i} className={`whitespace-nowrap py-1 pr-2 text-right sm:pr-3 ${w > l ? "text-solution" : w < l ? "text-warn" : "text-muted"}`}>
                    {w}/{l}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs">
        {t(
          `The low-end pilot split by the tower's starting h_FF: low-end-only / refitted-only solves when deferring at that value alone. At ${n.budget}, h_FF = ${n.top} gives ${n.topRow[0]} of the ${n.total} wins; h_FF 1 to 4 give almost nothing. A rule narrowed to h_FF = ${n.top} would differ from the tested one only on the towers below it, where deferring won ${n.wins} and lost ${n.losses}. Narrowing would give up ${n.wins} wins and save ${n.losses === 0 ? "no" : n.losses} losses, so it is ${n.worth ? "worth a pilot" : "not worth a pilot"}. Seen seeds, exploratory.`,
          `按塔的起点 h_FF 拆分低端预实验：只在该值让步时，只有低端规则能解出 / 只有重新拟合的规则能解出的数量。在 ${n.budget} 下，h_FF = ${n.top} 贡献了 ${n.total} 次胜出中的 ${n.topRow[0]} 次；h_FF 1 到 4 几乎没有贡献。收窄到 h_FF = ${n.top} 的规则只在它下面的塔上与已检验的规则不同，而在那些塔上让步赢 ${n.wins}、输 ${n.losses}。收窄会放弃 ${n.wins} 次胜出，并省下 ${n.losses} 次失败，所以${n.worth ? "值得做预实验" : "不值得做预实验"}。已看过的种子，探索性。`,
        )}
      </p>
    </div>
  );
}

/** h_FF values as short ranges: [1, 3, 4, 5, 6] → "1, 3–6". */
export function ffSetLabel(xs: number[]): string {
  const out: string[] = [];
  for (let i = 0; i < xs.length; ) {
    let j = i;
    while (j + 1 < xs.length && xs[j + 1] === xs[j] + 1) j++;
    out.push(j > i ? `${xs[i]}–${xs[j]}` : `${xs[i]}`);
    i = j + 1;
  }
  return out.join(", ");
}

export type BottomPrediction = "wins" | "even" | "loses";
/** The bottom-fifth rule against the refitted rule at the largest budget. */
export function bottomOutcome(set: { rows: { threeOnly: number; ruleOnly: number }[] }): BottomPrediction {
  const r = set.rows[set.rows.length - 1];
  return r.threeOnly > r.ruleOnly ? "wins" : r.threeOnly === r.ruleOnly ? "even" : "loses";
}

/** The size-free rule (defer on the bottom fifth of h_FF) and each size's own tested set, against the refitted rule on the same fresh towers. */
export function BottomShareView({ looks, prediction, kind = "bottom" }: { looks: { blocks: number; instances: number; sets: DeferSetData[] }[]; prediction?: BottomPrediction; kind?: "bottom" | "fitted" }) {
  const { t } = useT();
  const budgets = looks[0].sets[0].rows.map((r) => r.budget);
  const top = budgets[budgets.length - 1];
  const at = (x: DeferSetData) => x.rows[x.rows.length - 1];
  // the candidate set comes first: the bottom fifth, or the set fitted on the training seeds
  const bottom = (l: (typeof looks)[number]) => l.sets[0];
  const fitted = kind === "fitted";
  const own = (l: (typeof looks)[number]) => l.sets.find((x) => x.name === "own")!;
  const by = (o: BottomPrediction) => looks.filter((l) => bottomOutcome(bottom(l)) === o);
  const sizes = (ls: typeof looks) => ls.map((l) => `${l.blocks} (${at(bottom(l)).threeOnly}/${at(bottom(l)).ruleOnly})`).join(", ");
  const sizesZh = (ls: typeof looks) => ls.map((l) => `${l.blocks} 块（${at(bottom(l)).threeOnly}/${at(bottom(l)).ruleOnly}）`).join("、");
  const ownBetter = looks.filter((l) => at(own(l)).threeOnly - at(own(l)).ruleOnly > at(bottom(l)).threeOnly - at(bottom(l)).ruleOnly);
  const one = looks.length === 1 ? looks[0] : null;
  const ok = prediction === undefined || (one !== null && bottomOutcome(bottom(one)) === prediction);
  // the most disagreeing training towers behind any value the recorded fitted sets picked
  const pickedMax = Math.max(...FITTED_TRAIN_CELLS.flatMap((x) => x.cells.filter((c) => c[2] > c[1]).map((c) => c[1] + c[2])));
  return (
    <div className="space-y-1" data-defer-kind={kind} data-bottom-share={looks.map((l) => `${l.blocks}:${at(bottom(l)).threeOnly}/${at(bottom(l)).ruleOnly}`).join("|")} data-bottom-sets={looks.map((l) => `${l.blocks}:${ffSetLabel(bottom(l).defer)}`).join("|")}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[12.5px] sm:min-w-[28rem]">
          <thead>
            <tr className="border-b border-line text-left font-mono text-[10px] uppercase tracking-widest text-muted">
              <th className="py-1 pr-2 font-normal">{t("Blocks", "块数")}</th>
              <th className="py-1 pr-2 font-normal">{t("Defer at h_FF", "让步的 h_FF")}</th>
              {budgets.map((b) => (
                <th key={b} className="py-1 pr-2 text-right font-normal">
                  {b}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {looks.flatMap((l) =>
              [bottom(l), own(l)].map((x) => (
                <tr key={`${l.blocks}-${x.name}`} className="border-b border-line/50" data-bottom-row={`${l.blocks}-${x.name}`}>
                  <td className="py-1 pr-2 font-mono">{x.name !== "own" ? l.blocks : ""}</td>
                  <td className="py-1 pr-2">
                    <span className="font-mono">{x.defer.length ? ffSetLabel(x.defer) : "—"}</span> <span className="text-muted">{x.name === "own" ? t("tested", "已检验") : fitted ? t("fitted", "拟合") : t("bottom fifth", "最低五分之一")}</span>
                  </td>
                  {x.rows.map((r) => (
                    <td key={r.budget} className={`whitespace-nowrap py-1 pr-2 text-right font-mono ${r.threeOnly > r.ruleOnly ? "text-solution" : r.threeOnly < r.ruleOnly ? "text-warn" : ""}`}>
                      {r.threeOnly} / {r.ruleOnly}
                    </td>
                  ))}
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
      <p className={ok ? "text-xs" : "text-xs text-warn"} data-bottom-verdict={one ? bottomOutcome(bottom(one)) : `${by("wins").length}|${by("even").length}|${by("loses").length}`}>
        {one
          ? t(
              `On ${one.instances} fresh ${one.blocks}-block towers, deferring on ${fitted ? (bottom(one).defer.length ? `the fitted set (h_FF ${ffSetLabel(bottom(one).defer)})` : "the fitted set, which is empty here,") : `the bottom fifth (h_FF ${ffSetLabel(bottom(one).defer)})`} ${bottomOutcome(bottom(one)) === "wins" ? "beats" : bottomOutcome(bottom(one)) === "even" ? "ties with" : "loses to"} the refitted rule at ${top}, ${at(bottom(one)).threeOnly} against ${at(bottom(one)).ruleOnly}; the size's tested set (h_FF ${ffSetLabel(own(one).defer)}) gets ${at(own(one)).threeOnly} against ${at(own(one)).ruleOnly}${prediction === undefined ? "." : ok ? " — as you predicted." : " — not what you predicted."} An exploratory look, not a test.`,
              `在 ${one.instances} 座新的 ${one.blocks} 块积木塔上，在${fitted ? (bottom(one).defer.length ? `拟合的集合（h_FF ${ffSetLabel(bottom(one).defer)}）` : "拟合的集合（这里为空）") : `最低五分之一（h_FF ${ffSetLabel(bottom(one).defer)}）`}让步在 ${top} 下${bottomOutcome(bottom(one)) === "wins" ? "胜过" : bottomOutcome(bottom(one)) === "even" ? "打平" : "输给"}重新拟合的规则，${at(bottom(one)).threeOnly} 对 ${at(bottom(one)).ruleOnly}；该尺寸已检验的集合（h_FF ${ffSetLabel(own(one).defer)}）为 ${at(own(one)).threeOnly} 对 ${at(own(one)).ruleOnly}${prediction === undefined ? "。" : ok ? "——与你的预测一致。" : "——与你的预测不同。"}这是探索性观察，不是检验。`,
            )
          : fitted
            ? t(
                `The fitted sets (h_FF ${looks.map((l) => `${l.blocks}: ${bottom(l).defer.length ? ffSetLabel(bottom(l).defer) : "none"}`).join("; ")}) rest on one to ${pickedMax} training towers per value. They pick h_FF = 7 on 7 blocks, the value whose look lost, and nothing at all on 9 blocks. Each size's tested set does better on ${ownBetter.length} of ${looks.length} sizes at ${top}, and on 10 blocks the fitted set loses at the smaller budgets (${bottom(looks[looks.length - 1]).rows[0].threeOnly} against ${bottom(looks[looks.length - 1]).rows[0].ruleOnly} at ${budgets[0]}). 180 training seeds hold too few disagreements to fit a deferral set; the tested sets came from looks on 1,000 seeds. An exploratory look on fresh seeds, not a test.`,
                `拟合的集合（h_FF ${looks.map((l) => `${l.blocks} 块：${bottom(l).defer.length ? ffSetLabel(bottom(l).defer) : "无"}`).join("；")}）每个值只依据一到 ${pickedMax} 座训练塔。它们在 7 块上选中 h_FF = 7，正是观察中输掉的那个值，在 9 块上什么也没选。在 ${top} 下，各尺寸已检验的集合在 ${looks.length} 个尺寸中的 ${ownBetter.length} 个上更好；在 10 块上，拟合的集合在较小预算下会输（${budgets[0]} 下 ${bottom(looks[looks.length - 1]).rows[0].threeOnly} 对 ${bottom(looks[looks.length - 1]).rows[0].ruleOnly}）。180 个训练种子中的分歧太少，不足以拟合让步集合；已检验的集合来自 1,000 个种子上的观察。这是在新种子上的探索性观察，不是检验。`,
              )
            : t(
                `At ${top}, the bottom-fifth rule beats the refitted rule on ${by("wins").length ? sizes(by("wins")) : "no size"}, ties on ${by("even").length ? sizes(by("even")) : "none"} and loses on ${by("loses").length ? sizes(by("loses")) : "none"}. Each size's tested set does better on ${ownBetter.length} of ${looks.length} sizes. So a fixed share of the range does not carry the mechanism: on 7 blocks the towers at h_FF 1 to 4 change nothing, so the tested rule's gain comes from h_FF 5 and 6; on 8 and 9 blocks deferring below 7 hurts, because there the refitted rule's choice below its split beats the prior's. An exploratory look on fresh seeds, not a test.`,
                `在 ${top} 下，最低五分之一规则在 ${by("wins").length ? sizesZh(by("wins")) : "没有尺寸"} 上胜过重新拟合的规则，在 ${by("even").length ? sizesZh(by("even")) : "没有尺寸"} 上打平，在 ${by("loses").length ? sizesZh(by("loses")) : "没有尺寸"} 上输。各尺寸已检验的集合在 ${looks.length} 个尺寸中的 ${ownBetter.length} 个上更好。所以固定的范围比例并不承载这个机制：在 7 块上，h_FF 1 到 4 的塔没有带来任何变化，所以已检验规则的收益来自 h_FF 5 和 6；在 8 块和 9 块上，在 7 以下让步反而有害，因为那里重新拟合的规则在切分点以下的选择胜过先验。这是在新种子上的探索性观察，不是检验。`,
              )}
      </p>
    </div>
  );
}

type GrowthRow = { train: number; rule: { feature: string; threshold: number; below: string; above: string }; defer: number[]; cells: [number, number, number][]; sets: DeferSetData[] };
/** A rule as text: "always gc" when both sides pick the same member (or the threshold is infinite). */
export function ruleLabel(r: { feature: string; threshold: number; below: string; above: string }): { en: string; zh: string } {
  if (r.below === r.above || !Number.isFinite(r.threshold)) return { en: `always ${Number.isFinite(r.threshold) || r.threshold > 0 ? r.below : r.above}`, zh: `总是 ${Number.isFinite(r.threshold) || r.threshold > 0 ? r.below : r.above}` };
  const f = stumpFeature(r.feature);
  return { en: `${f} ≤ ${round(r.threshold, 3)} → ${r.below} / ${r.above}`, zh: `${r.feature === "gap" ? "差距 (gap)" : f} ≤ ${round(r.threshold, 3)} → ${r.below} / ${r.above}` };
}

/** The fitted deferral set as the training set grows, beside h_FF = 7 alone, on the same fresh towers. */
export function GrowthView({ rows, prediction }: { rows: GrowthRow[]; prediction?: GrowthPrediction }) {
  const { t, tb } = useT();
  const budgets = rows[0].sets[0].rows.map((r) => r.budget);
  const outcome = growthOutcome(rows);
  const ok = prediction === undefined || prediction === outcome;
  const seven = rows.map((r) => r.cells.find((c) => c[0] === 7));
  const first = (x: DeferSetData) => x.rows[0];
  const ownWins = rows.filter((r) => first(r.sets[1]).threeOnly > first(r.sets[1]).ruleOnly).length;
  const in7 = rows.filter((r) => r.defer.includes(7)).length;
  const fixed = rows.every((r) => JSON.stringify(r.rule) === JSON.stringify(rows[0].rule));
  const last = (x: DeferSetData) => x.rows[x.rows.length - 1];
  const top = budgets[budgets.length - 1];
  const net = (x: { threeOnly: number; ruleOnly: number }) => x.threeOnly - x.ruleOnly;
  const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
  const own = ownWins === rows.length ? { en: "wins every time", zh: "每次都赢" } : ownWins === 0 ? { en: "wins none of the times", zh: "一次也没赢" } : { en: `wins ${ownWins} of ${rows.length} times`, zh: `${rows.length} 次中赢 ${ownWins} 次` };
  return (
    <div className="space-y-1" data-growth={rows.map((r) => `${r.train}:${ffSetLabel(r.defer)}`).join("|")} data-growth-verdict={outcome} data-growth-300={rows.map((r) => `${first(r.sets[0]).threeOnly}/${first(r.sets[0]).ruleOnly}`).join("|")}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[12.5px] sm:min-w-[28rem]">
          <thead>
            <tr className="border-b border-line text-left font-mono text-[10px] uppercase tracking-widest text-muted">
              <th className="py-1 pr-2 font-normal">{t("Training seeds", "训练种子")}</th>
              <th className="py-1 pr-2 font-normal">{t("Defer at h_FF", "让步的 h_FF")}</th>
              {budgets.map((b) => (
                <th key={b} className="py-1 pr-2 text-right font-normal">
                  {b}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.flatMap((r) =>
              r.sets.map((x) => (
                <tr key={`${r.train}-${x.name}`} className="border-b border-line/50 align-baseline" data-growth-row={`${r.train}-${x.name}`}>
                  <td className="py-1 pr-2 font-mono">{x.name === "fitted" ? r.train : ""}</td>
                  <td className="py-1 pr-2">
                    <span className="font-mono">{x.defer.length ? ffSetLabel(x.defer) : "—"}</span> <span className="text-muted">{x.name === "fitted" ? t("fitted", "拟合") : t("tested", "已检验")}</span>
                    {x.name === "fitted" && <span className="block font-mono text-[11px] text-muted">{tb(ruleLabel(r.rule))}</span>}
                  </td>
                  {x.rows.map((y) => (
                    <td key={y.budget} className={`whitespace-nowrap py-1 pr-2 text-right font-mono ${y.threeOnly > y.ruleOnly ? "text-solution" : y.threeOnly < y.ruleOnly ? "text-warn" : ""}`}>
                      {y.threeOnly} / {y.ruleOnly}
                    </td>
                  ))}
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
      <p className={ok ? "text-xs" : "text-xs text-warn"}>
        {t(
          `h_FF = 7 is in the fitted set at ${in7 === rows.length ? "every training size" : `${in7} of ${rows.length} training sizes`} (rescued / lost there in training: ${seven.map((c) => (c ? `${c[1]}/${c[2]}` : "—")).join(", ")}), and the sets around it are ${rows.map((r) => `[${r.defer.length ? ffSetLabel(r.defer) : "—"}]`).join(", ")}. ${fixed ? `The rule underneath is held at its tested 180-seed fit (${ruleLabel(rows[0].rule).en}), so only the set changes.` : `The refitted rule underneath changes with the training size too (${rows.map((r) => ruleLabel(r.rule).en).join("; ")}).`} At ${budgets[0]} ${OUTCOME_EN[outcome]} (${rows.map((r) => `${first(r.sets[0]).threeOnly}/${first(r.sets[0]).ruleOnly}`).join(", ")}), while h_FF = 7 alone ${own.en} (${rows.map((r) => `${first(r.sets[1]).threeOnly}/${first(r.sets[1]).ruleOnly}`).join(", ")})${prediction === undefined ? "." : ok ? " — as you predicted." : " — not what you predicted."} At ${top} the fitted set nets ${rows.map((r) => signed(net(last(r.sets[0])))).join(", ")} against ${rows.map((r) => signed(net(last(r.sets[1])))).join(", ")} for h_FF = 7 alone. ${fixed ? "Differences between rows belong to the set, but each set still rests on a few disagreeing training towers per h_FF value, and the fresh towers number only 500. " : outcome === "always" ? "" : "More training did not steadily help, because fitting a set on top of a rule that is itself refitted moves two things at once. "}An exploratory look on fresh seeds, not a test.`,
          `h_FF = 7 ${in7 === rows.length ? "在每个训练规模下都" : `在 ${rows.length} 个训练规模中的 ${in7} 个`}在拟合的集合中（训练中那里的挽救 / 损失：${seven.map((c) => (c ? `${c[1]}/${c[2]}` : "—")).join("、")}），它周围的集合是 ${rows.map((r) => `[${r.defer.length ? ffSetLabel(r.defer) : "—"}]`).join("、")}。${fixed ? `底下的规则固定为已检验的 180 种子拟合（${ruleLabel(rows[0].rule).zh}），所以只有集合在变。` : `底下重新拟合的规则也随训练规模变化（${rows.map((r) => ruleLabel(r.rule).zh).join("；")}）。`}在 ${budgets[0]} 下，${OUTCOME_ZH[outcome]}（${rows.map((r) => `${first(r.sets[0]).threeOnly}/${first(r.sets[0]).ruleOnly}`).join("、")}），而只在 h_FF = 7 让步${own.zh}（${rows.map((r) => `${first(r.sets[1]).threeOnly}/${first(r.sets[1]).ruleOnly}`).join("、")}）${prediction === undefined ? "。" : ok ? "——与你的预测一致。" : "——与你的预测不同。"}在 ${top} 下，拟合的集合净胜 ${rows.map((r) => signed(net(last(r.sets[0])))).join("、")}，只在 h_FF = 7 让步为 ${rows.map((r) => signed(net(last(r.sets[1])))).join("、")}。${fixed ? "行与行之间的差异属于集合，但每个集合在每个 h_FF 值上仍只依据几座结果不同的训练塔，新塔也只有 500 座。" : outcome === "always" ? "" : "更多训练并没有稳定地带来帮助，因为在一条本身也在重新拟合的规则上再拟合集合，等于同时改变了两样东西。"}这是在新种子上的探索性观察，不是检验。`,
        )}
      </p>
    </div>
  );
}
export type GrowthPrediction = "never" | "later" | "always" | "mixed";
const OUTCOME_EN: Record<GrowthPrediction, string> = { never: "every fitted set loses to the rule", later: "the fitted set starts beating the rule only with more training", always: "every fitted set beats the rule", mixed: "the fitted set beats the rule at some training sizes and not others, with no steady trend" };
const OUTCOME_ZH: Record<GrowthPrediction, string> = { never: "每个拟合的集合都输给规则", later: "拟合的集合只有在更多训练后才开始胜过规则", always: "每个拟合的集合都胜过规则", mixed: "拟合的集合在一些训练规模下胜过规则、另一些下不然，没有稳定的趋势" };
/** At the smallest budget: does the fitted set lose to the rule at every training size, win from some size on, win throughout, or neither? */
export function growthOutcome(rows: GrowthRow[]): GrowthPrediction {
  const wins = rows.map((r) => r.sets[0].rows[0].threeOnly > r.sets[0].rows[0].ruleOnly);
  if (wins.every((w) => !w)) return "never";
  if (wins.every((w) => w)) return "always";
  const from = wins.indexOf(true);
  return wins.slice(from).every((w) => w) ? "later" : "mixed";
}

export const LEDGER_KIND: Record<LedgerKind, { en: string; zh: string }> = {
  train: { en: "training", zh: "训练" },
  look: { en: "look or estimate", zh: "观察或估计" },
  test: { en: "planned test", zh: "计划检验" },
};
const LANE_CLASS: Record<LedgerKind, string> = { train: "border border-fg/70", look: "bg-accent-2/70", test: "bg-accent" };

/** Every seed range of the study on one axis per tower size, one lane per kind of use, with the clash check and the full table. */
export function SeedLedgerView({ ledger = SEED_LEDGER }: { ledger?: LedgerEntry[] }) {
  const { t, tb } = useT();
  const clashes = ledgerClashes(ledger);
  const totals = ledgerTotals(ledger);
  const max = Math.max(...ledger.map((x) => x.seeds[1]));
  const ticks = Array.from({ length: Math.floor(max / 10000) + 1 }, (_, i) => i * 10000);
  const kinds: LedgerKind[] = ["train", "look", "test"];
  const ledgerTable = (printed: boolean) => (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse" data-ledger-table={printed ? "print" : "screen"}>
        <thead>
          <tr className="border-b border-line text-left font-mono text-[10px] uppercase tracking-widest text-muted">
            <th className="py-1 pr-2 font-normal">{t("Seeds", "种子")}</th>
            <th className="py-1 pr-2 font-normal">{t("Blocks", "块数")}</th>
            <th className="py-1 font-normal">{t("Use", "用途")}</th>
          </tr>
        </thead>
        <tbody>
          {ledger.map((x) => (
            <tr key={x.id} className="border-b border-line/50 align-baseline" data-ledger-row={printed ? undefined : x.id}>
              <td className="whitespace-nowrap py-1 pr-2 font-mono">
                {x.seeds[0]}–{x.seeds[1]}
              </td>
              <td className="py-1 pr-2 font-mono">{x.blocks.length === 4 ? "7–10" : x.blocks.join(", ")}</td>
              <td className="py-1">
                {tb(x.label)} <span className="text-muted">· {tb(LEDGER_KIND[x.kind])}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <figure className="space-y-2" data-seed-ledger={`${ledger.length}|${clashes.length}`} data-ledger-totals={totals.map((x) => `${x.blocks}:${x.train}/${x.look}/${x.test}`).join("|")}>
      <ul className="space-y-2">
        {totals.map((z) => (
          <li key={z.blocks} className="grid items-center gap-x-3 gap-y-1 sm:grid-cols-[6rem_1fr]" data-ledger-size={z.blocks}>
            <span className="text-[12.5px]">
              {t(`${z.blocks} blocks`, `${z.blocks} 块`)}
              <span className="block font-mono text-[10px] text-muted">{t(`${z.test.toLocaleString("en-US")} test seeds`, `${z.test.toLocaleString("en-US")} 个检验种子`)}</span>
            </span>
            <div className="space-y-[2px] rounded-[3px] border border-line p-[2px]" role="img" aria-label={t(`${z.blocks} blocks: ${z.train} training, ${z.look} look and ${z.test} planned-test seeds, up to seed ${z.last}`, `${z.blocks} 块：${z.train} 个训练种子、${z.look} 个观察种子、${z.test} 个计划检验种子，最大到种子 ${z.last}`)}>
              {kinds.map((k) => (
                <div key={k} className="relative h-2 w-full">
                  {ledger
                    .filter((x) => x.kind === k && x.blocks.includes(z.blocks))
                    .map((x) => (
                      <span
                        key={x.id}
                        className={`absolute inset-y-0 rounded-[2px] ${LANE_CLASS[k]}`}
                        style={{ left: `${(100 * (x.seeds[0] - 1)) / max}%`, width: `max(2px, calc(${(100 * (x.seeds[1] - x.seeds[0] + 1)) / max}% - 2px))` }}
                        title={`${tb(x.label)}: ${x.seeds[0]}–${x.seeds[1]} (${tb(LEDGER_KIND[k])})`}
                        data-ledger-seg={`${z.blocks}:${x.id}`}
                      />
                    ))}
                </div>
              ))}
            </div>
          </li>
        ))}
        <li className="grid gap-x-3 sm:grid-cols-[6rem_1fr]" aria-hidden="true">
          <span />
          <div className="relative h-4 font-mono text-[10px] text-muted">
            {ticks.map((v) => (
              <span key={v} className="absolute -translate-x-1/2 first:translate-x-0" style={{ left: `${(100 * v) / max}%` }}>
                {v === 0 ? "1" : `${v / 1000}k`}
              </span>
            ))}
          </div>
        </li>
      </ul>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-muted">
        {kinds.map((k, i) => (
          <span key={k} className="inline-flex items-center gap-1">
            <span className={`inline-block h-2 w-4 rounded-[2px] ${LANE_CLASS[k]}`} aria-hidden="true" />
            {t(`${["top", "middle", "bottom"][i]} lane: ${LEDGER_KIND[k].en}`, `${["上", "中", "下"][i]}道：${LEDGER_KIND[k].zh}`)}
          </span>
        ))}
      </p>
      <p className={clashes.length ? "text-xs text-warn" : "text-xs"} data-ledger-verdict={clashes.length ? "clash" : "fresh"}>
        {clashes.length
          ? t(`Planned tests that reuse seeds used earlier on the same size: ${clashes.map((c) => `${c.id} (after ${c.earlier})`).join(", ")}.`, `在同一尺寸上重复使用早先种子的计划检验：${clashes.map((c) => `${c.id}（在 ${c.earlier} 之后）`).join("、")}。`)
          : t(
              `No planned test reuses a seed used earlier on the same tower size. The next fresh range on every size starts at seed ${max + 1}.`,
              `没有任何计划检验重复使用同一尺寸上早先用过的种子。每个尺寸上下一段新种子从 ${max + 1} 开始。`,
            )}
      </p>
      <details className="text-[12.5px] print:hidden">
        <summary className="cursor-pointer text-muted">{t(`All ${ledger.length} ranges`, `全部 ${ledger.length} 段`)}</summary>
        {ledgerTable(false)}
      </details>
      {/* a printed page cannot open a disclosure, so print gets its own copy of the table */}
      <div className="hidden text-[12.5px] print:block" data-ledger-print>
        {ledgerTable(true)}
      </div>
    </figure>
  );
}

/** Short names for the replayed planned tests. */
export const ORDER_LABEL: Record<string, { en: string; zh: string }> = {
  threeway: { en: "three-way rule, 8 blocks, 350", zh: "三向规则，8 块，350" },
  threeway2: { en: "three-way rule, 8 blocks, 375", zh: "三向规则，8 块，375" },
  threeway325: { en: "three-way rule, 8 blocks, 325", zh: "三向规则，8 块，325" },
  size450: { en: "9 blocks, 450", zh: "9 块，450" },
  size10: { en: "10 blocks, 500", zh: "10 块，500" },
  lowtail7: { en: "7 blocks low end, 300", zh: "7 块低端，300" },
};
export type OrderPrediction = "streaks" | "none";
/** Clustered if any test's few-runs tail is below 5%. */
export const orderOutcome = (rows: { order: string }[]): OrderPrediction => (rows.some((r) => runsTest(r.order).pFew < 0.05) ? "streaks" : "none");

/** The planned tests' decisive towers in seed order, with the runs test on each (does a win make the next tower's win more likely?). */
export function RunsView({ rows, prediction }: { rows: { id: string; blocks: number; budget: number; won: number; lost: number; order: string }[]; prediction?: OrderPrediction }) {
  const { t, tb } = useT();
  const tests = rows.map((r) => ({ ...r, rt: runsTest(r.order) }));
  const outcome = orderOutcome(rows);
  const ok = prediction === undefined || prediction === outcome;
  const minFew = Math.min(...tests.map((x) => x.rt.pFew));
  const fewer = tests.filter((x) => x.rt.runs < x.rt.expected).length;
  return (
    <div className="space-y-1" data-runs={tests.map((x) => `${x.id}:${x.rt.runs}`).join("|")} data-runs-verdict={outcome}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[12.5px]">
          <thead>
            <tr className="border-b border-line text-left font-mono text-[10px] uppercase tracking-widest text-muted">
              <th className="py-1 pr-2 font-normal">{t("Planned test", "计划检验")}</th>
              <th className="py-1 pr-2 text-right font-normal">+ / −</th>
              <th className="py-1 pr-2 text-right font-normal">{t("Runs", "游程")}</th>
              <th className="py-1 text-right font-normal">{t("p (few runs)", "p（游程少）")}</th>
            </tr>
          </thead>
          <tbody>
            {tests.map((x) => (
              <tr key={x.id} className="border-b border-line/50 align-baseline" data-runs-row={x.id}>
                <td className="py-1 pr-2">
                  {tb(ORDER_LABEL[x.id] ?? { en: x.id, zh: x.id })}
                  <span className="block break-all font-mono text-[11px] leading-tight tracking-tight text-muted" aria-label={t(`order: ${x.won} wins and ${x.lost} losses`, `顺序：${x.won} 胜 ${x.lost} 负`)}>
                    {x.order.replace(/-/g, "−")}
                  </span>
                </td>
                <td className="whitespace-nowrap py-1 pr-2 text-right font-mono">
                  {x.won} / {x.lost}
                </td>
                <td className="whitespace-nowrap py-1 pr-2 text-right font-mono">
                  {x.rt.runs} <span className="text-muted">({round(x.rt.expected, 1)})</span>
                </td>
                <td className={`whitespace-nowrap py-1 text-right font-mono ${x.rt.pFew < 0.05 ? "text-warn" : ""}`}>{round(x.rt.pFew, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={ok ? "text-xs" : "text-xs text-warn"}>
        {t(
          `Each row replays one planned test tower by tower and lists the towers only one choice solved, in seed order (+ the deferring rule, − the refitted rule); the counts equal the recorded tests. A run is a streak of one sign. If neighbouring seeds gave related towers, wins and losses would bunch and there would be fewer runs than a random order gives (in brackets). ${outcome === "none" ? `No test has fewer runs than chance would readily give: the smallest one-sided p is ${round(minFew, 2)}, and ${fewer} of ${tests.length} tests have fewer runs than expected, as chance would have it.` : "At least one test has fewer runs than chance readily gives, so its p-value may be too small."}${prediction === undefined ? "" : ok ? " As you predicted." : " Not what you predicted."} This checks one kind of dependence only; it cannot show the towers are independent.`,
          `每一行把一次计划检验逐塔重演，并按种子顺序列出只有一种选择能解出的塔（+ 表示延迟规则，− 表示重新拟合的规则）；计数与记录的检验一致。一个游程 (run) 是同一符号的一串。如果相邻种子给出相关的塔，胜负就会扎堆，游程会比随机顺序给出的（括号中）更少。${outcome === "none" ? `没有任何检验的游程少到随机难以给出：最小的单侧 p 为 ${round(minFew, 2)}，${tests.length} 次检验中有 ${fewer} 次游程少于期望，这与随机情况相符。` : "至少有一次检验的游程少于随机通常给出的数量，所以它的 p 值可能偏小。"}${prediction === undefined ? "" : ok ? "与你的预测一致。" : "与你的预测不同。"}这只检查一种依赖；它不能证明这些塔相互独立。`,
        )}
      </p>
    </div>
  );
}

/** Where the 1,000-seed fixed-rule set's extra wins came from, and what a test of [4–7] against h_FF = 7 alone would cost. */
export function lowEndSplit(budget = 500) {
  const i = BOTTOM_LOOK_BUDGETS.indexOf(budget);
  const below = FIXED_BYFF.filter((x) => x.ff !== 7);
  const won = below.reduce((a, x) => a + x.rows[i][0], 0);
  const lost = below.reduce((a, x) => a + x.rows[i][1], 0);
  const plan = deferTestSize({ budget, wideOnly: won, narrowOnly: lost }, FIXED_RULE_TEST[1] - FIXED_RULE_TEST[0] + 1);
  const largest = Math.max(...SEED_LEDGER.filter((x) => x.kind === "test").map((x) => x.seeds[1] - x.seeds[0] + 1));
  const net = 1000 * plan.rate * (2 * plan.share - 1);
  return { budget, won, lost, n: plan.n, share: plan.share, rate: plan.rate, largest, net, worth: plan.n !== null && plan.n <= largest };
}
export function LowEndSplitView() {
  const { t } = useT();
  const s = lowEndSplit();
  const budgets = BOTTOM_LOOK_BUDGETS;
  return (
    <div className="space-y-1" data-lowend-split={FIXED_BYFF.map((x) => `${x.ff}:${x.rows[budgets.indexOf(s.budget)].join("/")}`).join("|")} data-lowend-n={`${s.n ?? "—"}|${s.worth ? "test" : "no"}`}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[12.5px] sm:min-w-[22rem]">
          <thead>
            <tr className="border-b border-line text-left font-mono text-[10px] uppercase tracking-widest text-muted">
              <th className="py-1 pr-2 font-normal">{t("Start h_FF", "起点 h_FF")}</th>
              <th className="py-1 pr-2 text-right font-normal">{t("Towers", "塔")}</th>
              {budgets.map((b) => (
                <th key={b} className="py-1 pr-2 text-right font-normal">
                  {b}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {FIXED_BYFF.map((x) => (
              <tr key={x.ff} className="border-b border-line/50" data-lowend-row={x.ff}>
                <td className="py-1 pr-2 font-mono">{x.ff}</td>
                <td className="py-1 pr-2 text-right font-mono">{x.deferTowers}</td>
                {x.rows.map((r, i) => (
                  <td key={i} className={`py-1 pr-2 text-right font-mono ${r[0] > r[1] ? "text-solution" : r[0] < r[1] ? "text-warn" : ""}`}>
                    {r[0]}/{r[1]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs">
        {t(
          `[4–7] and h_FF = 7 alone make the same choice everywhere but h_FF 4 to 6, so their head-to-head at ${s.budget} is the sum of those rows: ${s.won} towers to ${s.lost}. ${s.n === null ? "Too few to plan a test on." : `Shrunk with a = 4 to a share of ${round(s.share, 2)}, with ${round(1000 * s.rate, 1)} decisive towers per 1,000 seeds, a planned test at 80% power would need about ${s.n.toLocaleString("en-US")} fresh seeds for an expected net gain of ${round(s.net, 1)} towers per 1,000. ${s.worth ? `That is within the size of earlier tests (the largest used ${s.largest.toLocaleString("en-US")}).` : `That is more than any planned test so far (the largest used ${s.largest.toLocaleString("en-US")}), for that small a gain, so it is not worth running.`}`} Seen seeds: this only describes the look.`,
          `[4–7] 与只在 h_FF = 7 让步除了 h_FF 4 到 6 之外在各处做相同的选择，所以它们在 ${s.budget} 下的正面比较就是这几行之和：${s.won} 座对 ${s.lost} 座。${s.n === null ? "太少，无法据此计划检验。" : `以 a = 4 收缩到比例 ${round(s.share, 2)}，每 1,000 个种子有 ${round(1000 * s.rate, 1)} 座决定性的塔，一次 80% 功效的计划检验大约需要 ${s.n.toLocaleString("en-US")} 个新种子，期望净收益为每 1,000 个种子 ${round(s.net, 1)} 座塔。${s.worth ? `这在以往检验的规模之内（最大的一次用了 ${s.largest.toLocaleString("en-US")} 个）。` : `这比迄今任何一次计划检验都多（最大的一次用了 ${s.largest.toLocaleString("en-US")} 个），而收益这么小，所以不值得做。`}`}种子已看过：这只描述这次观察。`,
        )}
      </p>
    </div>
  );
}

type WindowRow = { seeds: [number, number]; own: { deferTowers: number; differ: number; rows: [number, number][] }; fitted: { deferTowers: number; differ: number; rows: [number, number][] } };
export type WindowPrediction = "win" | "tie" | "lose";
/** The tested set's result at the smallest budget in one window. */
export const windowOutcome = (w: WindowRow): WindowPrediction => (w.own.rows[0][0] > w.own.rows[0][1] ? "win" : w.own.rows[0][0] < w.own.rows[0][1] ? "lose" : "tie");
/** Pooled counts and the spread of the net (deferring-only minus rule-only) over windows, per budget, for one set. */
export function windowSpread(rows: WindowRow[], key: "own" | "fitted") {
  return BOTTOM_LOOK_BUDGETS.map((budget, i) => {
    const nets = rows.map((w) => w[key].rows[i][0] - w[key].rows[i][1]);
    return { budget, won: rows.reduce((a, w) => a + w[key].rows[i][0], 0), lost: rows.reduce((a, w) => a + w[key].rows[i][1], 0), min: Math.min(...nets), max: Math.max(...nets), losing: nets.filter((n) => n < 0).length };
  });
}

/** The same two sets scored on several disjoint windows of fresh towers: how far one 500-tower look can swing. */
export function WindowSpreadView({ rows, prediction }: { rows: WindowRow[]; prediction?: WindowPrediction }) {
  const { t } = useT();
  const own = windowSpread(rows, "own");
  const fit = windowSpread(rows, "fitted");
  const single = rows.length === 1;
  const ok = prediction === undefined || (single && windowOutcome(rows[0]) === prediction);
  const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
  const cells = (xs: [number, number][]) =>
    xs.map((r, i) => (
      <td key={i} className={`whitespace-nowrap py-1 pr-2 text-right font-mono ${r[0] > r[1] ? "text-solution" : r[0] < r[1] ? "text-warn" : ""}`}>
        {r[0]} / {r[1]}
      </td>
    ));
  return (
    <div className="space-y-1" data-windows={rows.map((w) => `${w.seeds[0]}:${w.own.rows[0].join("/")}`).join("|")} data-windows-pooled={`${own.map((x) => `${x.won}/${x.lost}`).join(",")}|${fit.map((x) => `${x.won}/${x.lost}`).join(",")}`}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[12.5px] sm:min-w-[26rem]">
          <thead>
            <tr className="border-b border-line text-left font-mono text-[10px] uppercase tracking-widest text-muted">
              <th className="py-1 pr-2 font-normal">{t("Seeds", "种子")}</th>
              <th className="py-1 pr-2 font-normal">{t("Defer at h_FF", "让步的 h_FF")}</th>
              {BOTTOM_LOOK_BUDGETS.map((b) => (
                <th key={b} className="py-1 pr-2 text-right font-normal">
                  {b}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.flatMap((w) => [
              <tr key={`${w.seeds[0]}-own`} className="align-baseline" data-window-row={`${w.seeds[0]}-own`}>
                <td className="whitespace-nowrap py-1 pr-2 font-mono text-[11.5px]">
                  {w.seeds[0]}–{w.seeds[1]}
                </td>
                <td className="py-1 pr-2">
                  <span className="font-mono">7</span> <span className="text-muted">{t("tested", "已检验")}</span>
                </td>
                {cells(w.own.rows)}
              </tr>,
              <tr key={`${w.seeds[0]}-fit`} className="border-b border-line/50 align-baseline" data-window-row={`${w.seeds[0]}-fitted`}>
                <td />
                <td className="py-1 pr-2">
                  <span className="font-mono">6–8</span> <span className="text-muted">{t("fitted on 180", "在 180 上拟合")}</span>
                </td>
                {cells(w.fitted.rows)}
              </tr>,
            ])}
            {!single && (
              <tr className="border-t border-line font-medium" data-window-row="pooled">
                <td className="py-1 pr-2">{t("All", "合计")}</td>
                <td className="py-1 pr-2 font-mono text-muted">
                  <span className="block">7</span>
                  <span className="block">6–8</span>
                </td>
                {own.map((x, i) => (
                  <td key={x.budget} className="whitespace-nowrap py-1 pr-2 text-right font-mono">
                    <span className="block">
                      {x.won}/{x.lost}
                    </span>
                    <span className="block">
                      {fit[i].won}/{fit[i].lost}
                    </span>
                  </td>
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className={ok ? "text-xs" : "text-xs text-warn"}>
        {single
          ? t(
              `On this window of ${rows[0].seeds[1] - rows[0].seeds[0] + 1} fresh towers, deferring at h_FF = 7 alone ${windowOutcome(rows[0]) === "win" ? "beats" : windowOutcome(rows[0]) === "lose" ? "loses to" : "ties"} the rule at ${BOTTOM_LOOK_BUDGETS[0]} (${rows[0].own.rows[0].join("/")})${prediction === undefined ? "." : ok ? " — as you predicted." : " — not what you predicted."} The walkthrough page shows all six windows side by side.`,
              `在这一窗口的 ${rows[0].seeds[1] - rows[0].seeds[0] + 1} 座新塔上，只在 h_FF = 7 让步在 ${BOTTOM_LOOK_BUDGETS[0]} 下${windowOutcome(rows[0]) === "win" ? "胜过" : windowOutcome(rows[0]) === "lose" ? "输给" : "打平"}规则（${rows[0].own.rows[0].join("/")}）${prediction === undefined ? "。" : ok ? "——与你的预测一致。" : "——与你的预测不同。"}演练页并列展示全部六个窗口。`,
            )
          : t(
              `The same two sets, the same rule, ${rows.length} windows of ${rows[0].seeds[1] - rows[0].seeds[0] + 1} fresh towers. At ${own[0].budget} the tested set's net ranged from ${signed(own[0].min)} to ${signed(own[0].max)} and it lost on ${own[0].losing} of ${rows.length} windows; pooled it went ${own[0].won}/${own[0].lost}. At ${own[2].budget}, the budget it was tested at, it ranged from ${signed(own[2].min)} to ${signed(own[2].max)} and pooled ${own[2].won}/${own[2].lost}. The 180-seed fitted set ranged from ${signed(fit[0].min)} to ${signed(fit[0].max)} at ${fit[0].budget}, beat the rule on ${rows.length - fit[0].losing - rows.filter((w) => w.fitted.rows[0][0] === w.fitted.rows[0][1]).length} of ${rows.length} windows there, and pooled ${fit[0].won}/${fit[0].lost}. One window of 500 towers can point either way; the earlier looks that rested on one window are suggestions, not findings. Exploratory.`,
              `同样的两个集合、同样的规则，${rows.length} 个各含 ${rows[0].seeds[1] - rows[0].seeds[0] + 1} 座新塔的窗口。在 ${own[0].budget} 下，已检验集合的净胜从 ${signed(own[0].min)} 到 ${signed(own[0].max)} 不等，在 ${rows.length} 个窗口中输了 ${own[0].losing} 个；合计为 ${own[0].won}/${own[0].lost}。在它被检验时的预算 ${own[2].budget} 下，从 ${signed(own[2].min)} 到 ${signed(own[2].max)}，合计 ${own[2].won}/${own[2].lost}。180 种子拟合的集合在 ${fit[0].budget} 下从 ${signed(fit[0].min)} 到 ${signed(fit[0].max)}，在 ${rows.length} 个窗口中胜过规则 ${rows.length - fit[0].losing - rows.filter((w) => w.fitted.rows[0][0] === w.fitted.rows[0][1]).length} 个，合计 ${fit[0].won}/${fit[0].lost}。一个 500 座塔的窗口可能指向任一方向；此前只依据一个窗口的观察是提示，而不是发现。探索性。`,
            )}
      </p>
    </div>
  );
}

/** Pooled over the windows: the share of decisive towers each set won, with a Wilson 95% interval, per budget. */
export function windowIntervals(rows: WindowRow[]) {
  return (["own", "fitted"] as const).flatMap((key) =>
    windowSpread(rows, key).map((x) => {
      const n = x.won + x.lost;
      const ci = wilson(x.won, n)!;
      return { key, budget: x.budget, won: x.won, lost: x.lost, share: x.won / n, lo: ci.lo, hi: ci.hi, side: (ci.lo > 0.5 ? "above" : ci.hi < 0.5 ? "below" : "half") as "above" | "below" | "half" };
    }),
  );
}
const SIDE: Record<"above" | "below" | "half", { en: string; zh: string }> = {
  above: { en: "above ½: the set wins more", zh: "高于 ½：集合赢得更多" },
  below: { en: "below ½: the rule wins more", zh: "低于 ½：规则赢得更多" },
  half: { en: "includes ½", zh: "包含 ½" },
};
export function WindowIntervalsView({ rows }: { rows: WindowRow[] }) {
  const { t, tb } = useT();
  const xs = windowIntervals(rows);
  const total = (rows[0].seeds[1] - rows[0].seeds[0] + 1) * rows.length;
  const pick = (key: "own" | "fitted", side: "above" | "below" | "half") => xs.filter((x) => x.key === key && x.side === side).map((x) => x.budget);
  const list = (key: "own" | "fitted", side: "above" | "below" | "half") => (pick(key, side).length ? pick(key, side).join(" and ") : "no budget");
  const listZh = (key: "own" | "fitted", side: "above" | "below" | "half") => (pick(key, side).length ? pick(key, side).join(" 和 ") : "（无）");
  return (
    <div className="space-y-1" data-window-intervals={xs.map((x) => `${x.key}${x.budget}:${x.side}`).join("|")}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[12.5px] sm:min-w-[24rem]">
          <thead>
            <tr className="border-b border-line text-left font-mono text-[10px] uppercase tracking-widest text-muted">
              <th className="py-1 pr-2 font-normal">{t("Defer at h_FF · budget", "让步的 h_FF · 预算")}</th>
              <th className="py-1 pr-2 text-right font-normal">{t("Won / lost", "胜 / 负")}</th>
              <th className="py-1 pr-2 text-right font-normal">{t("Share (95% interval)", "比例（95% 区间）")}</th>
            </tr>
          </thead>
          <tbody>
            {xs.map((x) => (
              <tr key={`${x.key}${x.budget}`} className="border-b border-line/50 align-baseline" data-window-interval={`${x.key}${x.budget}`}>
                <td className="py-1 pr-2">
                  <span className="font-mono">{x.key === "own" ? "7" : "6–8"}</span> <span className="text-muted">· {x.budget}</span>
                </td>
                <td className="whitespace-nowrap py-1 pr-2 text-right font-mono">
                  {x.won} / {x.lost}
                </td>
                <td className={`py-1 pr-2 text-right font-mono ${x.side === "above" ? "text-solution" : x.side === "below" ? "text-warn" : ""}`}>
                  {round(x.share, 2)} <span className="text-muted">({round(x.lo, 2)}–{round(x.hi, 2)})</span>
                  <span className="block font-sans text-[11px] text-muted">{tb(SIDE[x.side])}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs">
        {t(
          `Pooling the ${rows.length} windows gives ${total.toLocaleString("en-US")} fresh towers. The share is the deferring set's wins among the towers only one choice solved; an interval that excludes ½ says which choice wins more there. Deferring at h_FF = 7 alone comes out above ½ at ${list("own", "above")}, and its interval includes ½ at ${list("own", "half")}. The 180-seed fitted set comes out below ½ at ${list("fitted", "below")} and above it at ${list("fitted", "above")}. These are estimates from an exploratory look, not planned tests.`,
          `把 ${rows.length} 个窗口合并，共 ${total.toLocaleString("en-US")} 座新塔。比例是只有一种选择能解出的塔中让步集合获胜的比例；不包含 ½ 的区间说明在那里哪种选择赢得更多。只在 h_FF = 7 让步在 ${listZh("own", "above")} 下高于 ½，在 ${listZh("own", "half")} 下区间包含 ½。180 种子拟合的集合在 ${listZh("fitted", "below")} 下低于 ½，在 ${listZh("fitted", "above")} 下高于 ½。这些是探索性观察中的估计，而不是计划检验。`,
        )}
      </p>
    </div>
  );
}

const fmtP = (p: number) => (p < 0.001 ? "< 0.001" : `${round(p, p < 0.1 ? 3 : 2)}`);

/** Does the win share differ between the windows? One exact homogeneity test per set and budget, Holm-adjusted over all of them. */
export function windowHeterogeneity(rows: WindowRow[]) {
  const xs = (["own", "fitted"] as const).flatMap((key) => BOTTOM_LOOK_BUDGETS.map((budget, i) => ({ key, budget, ...heterogeneity(rows.map((w) => w[key].rows[i])) })));
  const adj = holmAdjust(xs.map((x) => x.pExact));
  return xs.map((x, i) => ({ ...x, holm: adj[i] }));
}
export function WindowHeterogeneityView({ rows }: { rows: WindowRow[] }) {
  const { t } = useT();
  const xs = windowHeterogeneity(rows);
  const least = xs.reduce((a, x) => (x.pExact < a.pExact ? x : a));
  const below = xs.filter((x) => x.pExact < 0.05).length;
  const held = xs.filter((x) => x.holm < 0.05).length;
  const setEn = (k: "own" | "fitted") => (k === "own" ? "deferring at h_FF = 7 alone" : "the 180-seed fitted set");
  const setZh = (k: "own" | "fitted") => (k === "own" ? "只在 h_FF = 7 让步" : "180 种子拟合的集合");
  return (
    <div className="space-y-1" data-window-hetero={xs.map((x) => `${x.key}${x.budget}:${round(x.pExact, 3)}`).join("|")} data-window-hetero-held={held}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[12.5px] sm:min-w-[26rem]">
          <thead>
            <tr className="border-b border-line text-left font-mono text-[10px] uppercase tracking-widest text-muted">
              <th className="py-1 pr-2 font-normal">{t("Defer at h_FF · budget", "让步的 h_FF · 预算")}</th>
              <th className="py-1 pr-2 text-right font-normal">χ² (df)</th>
              <th className="py-1 pr-2 text-right font-normal">{t("Exact p", "精确 p")}</th>
              <th className="py-1 pr-2 text-right font-normal">{t("χ² approx.", "χ² 近似")}</th>
              <th className="py-1 pr-2 text-right font-normal">Holm</th>
            </tr>
          </thead>
          <tbody>
            {xs.map((x) => (
              <tr key={`${x.key}${x.budget}`} className="border-b border-line/50" data-window-hetero-row={`${x.key}${x.budget}`}>
                <td className="py-1 pr-2">
                  <span className="font-mono">{x.key === "own" ? "7" : "6–8"}</span> <span className="text-muted">· {x.budget}</span>
                </td>
                <td className="whitespace-nowrap py-1 pr-2 text-right font-mono">
                  {round(x.chi2, 2)} ({x.df})
                </td>
                <td className={`py-1 pr-2 text-right font-mono ${x.pExact < 0.05 ? "text-warn" : ""}`}>{fmtP(x.pExact)}</td>
                <td className="py-1 pr-2 text-right font-mono text-muted">{fmtP(x.pApprox)}</td>
                <td className={`py-1 pr-2 text-right font-mono ${x.holm < 0.05 ? "text-warn" : ""}`}>{fmtP(x.holm)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs">
        {t(
          `Is the swing between windows more than chance? For each set and budget, the test asks whether all ${rows.length} windows share one win share. The exact p-value lists every way the same total of wins could have fallen into windows of the same sizes. ${below === 0 ? "No test comes out below 0.05." : `${below} of ${xs.length} come out below 0.05 on their own; the smallest is ${fmtP(least.pExact)}, for ${setEn(least.key)} at ${least.budget}.`} But these are ${xs.length} tests on the same towers, and the windows are random draws from one tower generator, so a real difference between them is not expected. ${held === 0 ? `After Holm's adjustment none stays below 0.05 (the smallest becomes ${fmtP(least.holm)}): the swing is about what chance gives with this few decisive towers per window.` : `After Holm's adjustment ${held} stay${held === 1 ? "s" : ""} below 0.05, which would call for a look at how the windows differ.`} Exploratory.`,
          `窗口之间的波动是否超出随机性？对每个集合和预算，检验询问全部 ${rows.length} 个窗口是否共享同一个获胜比例。精确 p 值列举同样的总胜数落入同样大小的各窗口的所有方式。${below === 0 ? "没有检验低于 0.05。" : `${xs.length} 个检验中有 ${below} 个单独看低于 0.05；最小的是 ${fmtP(least.pExact)}，对应${setZh(least.key)}在 ${least.budget} 下。`}但这是在同一批塔上的 ${xs.length} 个检验，而且各窗口是从同一个塔生成器中随机抽取的，所以不应预期它们之间有真实差异。${held === 0 ? `经 Holm 校正后没有一个仍低于 0.05（最小的变为 ${fmtP(least.holm)}）：在每个窗口决定性的塔这么少的情况下，这种波动大致就是随机性带来的。` : `经 Holm 校正后仍有 ${held} 个低于 0.05，这需要查看各窗口有何不同。`}探索性。`,
        )}
      </p>
    </div>
  );
}

/** Do the six planned tests agree? One exact homogeneity test on their win shares, with the pooled share and its Wilson interval. */
export function plannedAgreement(rows: { id: string; won: number; lost: number }[]) {
  const h = heterogeneity(rows.map((r): [number, number] => [r.won, r.lost]));
  const n = h.won + h.lost;
  const ci = wilson(h.won, n)!;
  const shares = rows.map((r) => r.won / (r.won + r.lost));
  return { ...h, share: h.won / n, lo: ci.lo, hi: ci.hi, min: Math.min(...shares), max: Math.max(...shares) };
}
export function PlannedAgreementView({ rows }: { rows: { id: string; won: number; lost: number }[] }) {
  const { t, tb } = useT();
  const a = plannedAgreement(rows);
  const sizes = rows.map((r) => r.won + r.lost);
  return (
    <div className="space-y-1" data-planned-agree={`${round(a.chi2, 2)}|${round(a.pExact, 2)}`}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[12.5px]">
          <thead>
            <tr className="border-b border-line text-left font-mono text-[10px] uppercase tracking-widest text-muted">
              <th className="py-1 pr-2 font-normal">{t("Planned test", "计划检验")}</th>
              <th className="py-1 pr-2 text-right font-normal">{t("Won / lost", "胜 / 负")}</th>
              <th className="py-1 pr-2 text-right font-normal">{t("Share won", "获胜比例")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line/50" data-planned-agree-row={r.id}>
                <td className="py-1 pr-2">{tb(ORDER_LABEL[r.id] ?? { en: r.id, zh: r.id })}</td>
                <td className="whitespace-nowrap py-1 pr-2 text-right font-mono">
                  {r.won} / {r.lost}
                </td>
                <td className="py-1 pr-2 text-right font-mono">{round(r.won / (r.won + r.lost), 2)}</td>
              </tr>
            ))}
            <tr className="border-t border-line font-medium" data-planned-agree-row="pooled">
              <td className="py-1 pr-2">{t("All six", "全部六个")}</td>
              <td className="whitespace-nowrap py-1 pr-2 text-right font-mono">
                {a.won} / {a.lost}
              </td>
              <td className="py-1 pr-2 text-right font-mono">
                {round(a.share, 2)} <span className="text-muted">({round(a.lo, 2)}–{round(a.hi, 2)})</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-xs">
        {t(
          `The six planned tests ran on different tower sizes and budgets, each against its own size's rule, so they could have disagreed. Their shares won range from ${round(a.min, 2)} to ${round(a.max, 2)}. The homogeneity test gives χ² = ${round(a.chi2, 2)} on ${a.df} degrees of freedom, exact p = ${fmtP(a.pExact)}: no sign that the share differs between them. That is not proof the shares are equal: with ${Math.min(...sizes)} to ${Math.max(...sizes)} decisive towers per test, only a large difference would show. The pooled share, ${round(a.share, 2)} (Wilson 95% interval ${round(a.lo, 2)}–${round(a.hi, 2)}), describes these six settings together, not any one of them.`,
          `六次计划检验在不同的塔大小和预算下进行，各自对照自身大小的规则，所以它们本可能不一致。它们的获胜比例从 ${round(a.min, 2)} 到 ${round(a.max, 2)} 不等。同质性检验 (homogeneity test) 给出 χ² = ${round(a.chi2, 2)}，自由度 ${a.df}，精确 p = ${fmtP(a.pExact)}：没有迹象表明它们之间的比例不同。这并不证明比例相等：每次检验只有 ${Math.min(...sizes)} 到 ${Math.max(...sizes)} 座决定性的塔，只有很大的差异才会显现。合并比例 ${round(a.share, 2)}（Wilson 95% 区间 ${round(a.lo, 2)}–${round(a.hi, 2)}）描述的是这六种设置的整体，而不是其中任何一种。`,
        )}
      </p>
    </div>
  );
}

/** The planned tests' sizes and pooled share, the inputs of the power check. */
export function agreeInputs(rows: { won: number; lost: number }[]) {
  const sizes = rows.map((r) => r.won + r.lost);
  return { sizes, base: rows.reduce((a, r) => a + r.won, 0) / sizes.reduce((a, b) => a + b, 0) };
}
/** The recorded power check as rows: the gaps, their true shares around the pooled share, and the simulated sets detected. */
export function agreePowerRows(rows: { won: number; lost: number }[], detected: number[]): HomogeneityPowerRow[] {
  const { base } = agreeInputs(rows);
  return POWER_GAPS.map((gap, i) => ({ gap, low: Math.max(0, base - gap / 2), high: Math.min(1, base + gap / 2), sims: POWER_SIMS, detected: detected[i], power: detected[i] / POWER_SIMS }));
}
/** The agreement check inverted for the planned tests: which three-and-three gaps their χ² rules out. */
export const plannedGapBound = (rows: { won: number; lost: number }[]): GapBound => {
  const { sizes, base } = agreeInputs(rows);
  return gapBound(sizes, base, pearsonChi2(rows.map((r) => [r.won, r.lost])));
};
export type BoundPrediction = "small" | "mid" | "large";
/** The largest scanned gap not ruled out: below 0.1, 0.1 up to 0.2, or 0.2 and above. */
export const boundBand = (g: GapBound): BoundPrediction => {
  const open = g.bound === null ? Infinity : g.bound - 0.02;
  return open < 0.1 ? "small" : open < 0.2 ? "mid" : "large";
};
export function GapBoundView({ bound: g, prediction }: { bound: GapBound; prediction?: BoundPrediction }) {
  const { t } = useT();
  const shown = g.rows.filter((r, i) => i === 0 || g.rows[i - 1].atMost > 0);
  const open = g.bound === null ? null : round(g.bound - 0.02, 2);
  const ok = prediction === undefined || boundBand(g) === prediction;
  return (
    <div className="space-y-1" data-gap-bound={`${g.bound ?? "—"}|${shown.map((r) => r.atMost).join(",")}`}>
      <p className="font-mono text-[10px] uppercase tracking-widest text-muted">{t("True gap: share of sets with χ² ≤ ours", "真实差距：χ² ≤ 观测值的模拟组比例")}</p>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[12.5px]" data-gap-bound-list>
        {shown.map((r) => (
          <li key={r.gap} className="font-mono">
            <span className="text-muted">{r.gap}:</span> <span className={r.share < 0.05 ? "text-solution" : ""}>{round(100 * r.share, 1)}%</span>
          </li>
        ))}
      </ul>
      <p className={ok ? "text-xs" : "text-xs text-warn"}>
        {t(
          `For each true gap (three tests half a gap below the pooled share, three half a gap above), the share of ${g.rows[0].sims.toLocaleString("en-US")} simulated sets whose χ² came out no larger than the planned tests' own. Where that share drops below 5%, results as close to agreement as ours would be rare, so the gap is ruled out at 95%. ${g.bound === null ? "No scanned gap is ruled out." : `That happens from a gap of ${g.bound}, so gaps up to about ${open} cannot be ruled out.`} The data are consistent with equal shares and with modest differences between settings; they do not show the settings are equivalent within 0.1.${prediction === undefined ? "" : ok ? " As you predicted." : " Not what you predicted."} The bound holds for this pattern of gaps only.`,
          `对每个真实差距（三次检验比合并比例低半个差距，三次高半个差距），在 ${g.rows[0].sims.toLocaleString("en-US")} 组模拟中统计 χ² 不大于计划检验自身 χ² 的比例。当这个比例低于 5% 时，像我们这样接近一致的结果会很罕见，所以这个差距在 95% 水平上被排除。${g.bound === null ? "扫描的差距都无法排除。" : `这从 ${g.bound} 的差距开始发生，所以大约 ${open} 以内的差距无法排除。`}数据既与比例相等相符，也与各设置之间的适度差异相符；它们并不表明各设置在 0.1 之内等价。${prediction === undefined ? "" : ok ? "与你的预测一致。" : "与你的预测不同。"}这个界限只适用于这种差距模式。`,
        )}
      </p>
    </div>
  );
}
/** The planned tests' gap bounds under the three patterns, with tower size as the trend's covariate. */
export const plannedPatternBounds = (rows: { won: number; lost: number; blocks: number }[], only?: GapPattern): PatternBound[] => patternBounds(rows.map((r) => ({ won: r.won, lost: r.lost, x: r.blocks })), undefined, undefined, only);
/** The same bands as boundBand, for a bound value: the largest scanned gap not ruled out. */
export const patternBand = (bound: number | null): BoundPrediction => {
  const open = bound === null ? Infinity : bound - 0.02;
  return open < 0.1 ? "small" : open < 0.2 ? "mid" : "large";
};
export const PATTERN_LABEL: Record<GapPattern, { en: string; zh: string }> = {
  split: { en: "three and three", zh: "三对三" },
  oneOff: { en: "one test lower than the other five", zh: "一次检验低于其余五次" },
  trend: { en: "a straight-line trend with tower size", zh: "随塔大小的直线趋势" },
};
export function PatternBoundsView({ rows, bounds, prediction }: { rows: { id: string; blocks: number; won: number; lost: number }[]; bounds: PatternBound[]; prediction?: BoundPrediction }) {
  const { t, tb } = useT();
  const worstCase = (b: PatternBound) => b.cases.reduce((a, c) => ((c.bound ?? Infinity) > (a.bound ?? Infinity) ? c : a));
  const caseLabel = (b: PatternBound) => {
    const c = worstCase(b);
    if (b.pattern === "oneOff") {
      const k = b.cases.indexOf(c);
      return tb(ORDER_LABEL[rows[k].id] ?? { en: rows[k].id, zh: rows[k].id });
    }
    if (b.pattern === "trend") return c.label === "rising" ? t("rising with size", "随尺寸上升") : t("falling with size", "随尺寸下降");
    return t("every other test", "隔一次检验");
  };
  const open = (b: number | null) => (b === null ? "0.4+" : `${round(b - 0.02, 2)}`);
  const single = bounds.length === 1;
  const ok = prediction === undefined || (single && patternBand(bounds[0].bound) === prediction);
  const largest = bounds.reduce((a, b) => ((b.bound ?? Infinity) > (a.bound ?? Infinity) ? b : a));
  const smallest = bounds.reduce((a, b) => ((b.bound ?? Infinity) < (a.bound ?? Infinity) ? b : a));
  const off = bounds.find((b) => b.pattern === "oneOff");
  const sizes = rows.map((r) => r.won + r.lost);
  const smallestTest = sizes.indexOf(Math.min(...sizes));
  const hidesInSmallest = off !== undefined && off.cases.indexOf(worstCase(off)) === smallestTest;
  return (
    <div className="space-y-1" data-pattern-bounds={bounds.map((b) => `${b.pattern}:${b.bound ?? "—"}`).join("|")}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[12.5px]">
          <thead>
            <tr className="border-b border-line text-left font-mono text-[10px] uppercase tracking-widest text-muted">
              <th className="py-1 pr-2 font-normal">{t("Pattern of gaps", "差距模式")}</th>
              <th className="py-1 pr-2 font-normal">{t("Hardest placement", "最难排除的位置")}</th>
              <th className="py-1 pr-2 text-right font-normal">{t("Ruled out from", "排除起点")}</th>
            </tr>
          </thead>
          <tbody>
            {bounds.map((b) => (
              <tr key={b.pattern} className="border-b border-line/50 align-baseline" data-pattern-row={b.pattern}>
                <td className="py-1 pr-2">{tb(PATTERN_LABEL[b.pattern])}</td>
                <td className="py-1 pr-2 text-muted">{caseLabel(b)}</td>
                <td className="py-1 pr-2 text-right font-mono">{b.bound ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={ok ? "text-xs" : "text-xs text-warn"}>
        {single
          ? t(
              `Under ${tb(PATTERN_LABEL[bounds[0].pattern])}, gaps ${bounds[0].bound === null ? "up to 0.4 cannot be ruled out" : `of ${bounds[0].bound} or more are ruled out at 95% in every placement, and gaps up to about ${open(bounds[0].bound)} are not`}${prediction === undefined ? "." : ok ? " — as you predicted." : " — not what you predicted."}`,
              `在“${tb(PATTERN_LABEL[bounds[0].pattern])}”模式下，${bounds[0].bound === null ? "直到 0.4 的差距都无法排除" : `${bounds[0].bound} 及以上的差距在每个位置都在 95% 水平上被排除，而约 ${open(bounds[0].bound)} 以内的差距则不能`}${prediction === undefined ? "。" : ok ? "——与你的预测一致。" : "——与你的预测不同。"}`,
            )
          : t(
              `The same data, three ways the settings might differ. A gap counts as ruled out only where it is ruled out in every placement of the pattern. Spread three and three, gaps from ${smallest.bound ?? "—"} are ruled out; if instead one test sat lower than the rest, or the share drifted with tower size, gaps up to about ${open(largest.bound)} could still hide.${hidesInSmallest ? ` The test with the fewest decisive towers (${sizes[smallestTest]}) is the easiest place for a lone difference to hide.` : ""} A bound is only as general as the pattern it assumes.`,
              `同样的数据，三种各设置可能不同的方式。只有当一个差距在模式的每个位置都被排除时，才算被排除。三对三分布时，从 ${smallest.bound ?? "—"} 起的差距被排除；如果改为一次检验低于其余各次，或者比例随塔大小漂移，约 ${open(largest.bound)} 以内的差距仍可能被掩盖。${hidesInSmallest ? `决定性的塔最少（${sizes[smallestTest]} 座）的那次检验，是单个差异最容易藏身的地方。` : ""}界限的普适程度取决于它所假设的模式。`,
            )}
      </p>
    </div>
  );
}
export type PowerPrediction = "low" | "mid" | "high";
/** Below one half, one half to 80%, or at least 80%. */
export const powerBand = (power: number): PowerPrediction => (power < 0.5 ? "low" : power < 0.8 ? "mid" : "high");
const BAND: Record<PowerPrediction, { en: string; zh: string }> = {
  low: { en: "below 50%", zh: "低于 50%" },
  mid: { en: "50% to 80%", zh: "50% 到 80%" },
  high: { en: "at least 80%", zh: "至少 80%" },
};
/** How often the agreement check would notice a real gap between the planned tests' shares, by seeded simulation at their sizes. */
export function AgreePowerView({ rows, sizes, prediction }: { rows: HomogeneityPowerRow[]; sizes: number[]; prediction?: PowerPrediction }) {
  const { t, tb } = useT();
  const pctOf = (x: number) => `${round(100 * x, 1)}%`;
  const single = rows.length === 1;
  const ok = prediction === undefined || (single && powerBand(rows[0].power) === prediction);
  const at = (gap: number) => rows.find((r) => Math.abs(r.gap - gap) < 1e-9);
  const z = at(0);
  const g1 = at(0.1);
  const g2 = at(0.2);
  const g3 = at(0.3);
  return (
    <div className="space-y-1" data-agree-power={rows.map((r) => `${r.gap}:${r.detected}/${r.sims}`).join("|")}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[12.5px]">
          <thead>
            <tr className="border-b border-line text-left font-mono text-[10px] uppercase tracking-widest text-muted">
              <th className="py-1 pr-2 font-normal">{t("True gap", "真实差距")}</th>
              <th className="py-1 pr-2 text-right font-normal">{t("Shares", "比例")}</th>
              <th className="py-1 pr-2 text-right font-normal">{t("p < 0.05", "p < 0.05")}</th>
              <th className="py-1 pr-2 text-right font-normal">{t("Power", "功效")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.gap} className="border-b border-line/50" data-agree-power-row={r.gap}>
                <td className="py-1 pr-2 font-mono">{r.gap === 0 ? t("none", "无") : round(r.gap, 2)}</td>
                <td className="whitespace-nowrap py-1 pr-2 text-right font-mono">{r.gap === 0 ? round(r.low, 2) : `${round(r.low, 2)} · ${round(r.high, 2)}`}</td>
                <td className="whitespace-nowrap py-1 pr-2 text-right font-mono">
                  {r.detected} / {r.sims.toLocaleString("en-US")}
                </td>
                <td className={`py-1 pr-2 text-right font-mono ${r.gap > 0 && r.power < 0.5 ? "text-warn" : ""}`}>{r.gap === 0 ? <span className="text-muted">{pctOf(r.power)}</span> : pctOf(r.power)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={ok ? "text-xs" : "text-xs text-warn"}>
        {single
          ? t(
              `With a true gap of ${round(rows[0].gap, 2)} (three tests at ${round(rows[0].low, 2)}, three at ${round(rows[0].high, 2)}), the agreement check gave p < 0.05 in ${rows[0].detected} of ${rows[0].sims.toLocaleString("en-US")} simulated sets of six tests: power ${pctOf(rows[0].power)}, ${tb(BAND[powerBand(rows[0].power)])}${prediction === undefined ? "." : ok ? " — as you predicted." : " — not what you predicted."}`,
              `在真实差距为 ${round(rows[0].gap, 2)} 时（三次检验为 ${round(rows[0].low, 2)}，三次为 ${round(rows[0].high, 2)}），一致性检验在 ${rows[0].sims.toLocaleString("en-US")} 组模拟的六次检验中有 ${rows[0].detected} 组给出 p < 0.05：功效 ${pctOf(rows[0].power)}，${tb(BAND[powerBand(rows[0].power)])}${prediction === undefined ? "。" : ok ? "——与你的预测一致。" : "——与你的预测不同。"}`,
            )
          : t(
              `Seeded simulation at the six tests' own sizes (${sizes.join(", ")} decisive towers), with three tests at one true share and three at another, centred on the pooled share. ${z ? `With no gap the check gave p < 0.05 in ${pctOf(z.power)} of sets, within its 5% false-alarm rate. ` : ""}${g1 && g2 && g3 ? `A gap of 0.1 was noticed in ${pctOf(g1.power)} of sets, 0.2 in ${pctOf(g2.power)} and 0.3 in ${pctOf(g3.power)}. ` : ""}So the agreement found above rules out large gaps between the settings, but it says little about gaps of 0.1: tests that size would usually look as if they agreed. Simulation with an assumed pattern of gaps; a different pattern gives different numbers.`,
              `在六次检验各自的规模上做带种子的模拟（${sizes.join("、")} 座决定性的塔），三次检验取一个真实比例，另外三次取另一个，以合并比例为中心。${z ? `没有差距时，检验在 ${pctOf(z.power)} 的模拟组中给出 p < 0.05，在其 5% 的误报率之内。` : ""}${g1 && g2 && g3 ? `0.1 的差距在 ${pctOf(g1.power)} 的模拟组中被发现，0.2 在 ${pctOf(g2.power)}，0.3 在 ${pctOf(g3.power)}。` : ""}所以上面发现的一致性排除了各设置之间的大差距，但对 0.1 的差距说明不了多少：这样大小的检验通常看起来仍然一致。这是在假设的差距模式下的模拟；不同的模式会给出不同的数字。`,
            )}
      </p>
    </div>
  );
}

/** The groups the panel's agreement check can test: each set and budget over the six windows, or the six planned tests. */
export const HETERO_GROUPS: Record<string, { en: string; zh: string }> = {
  own300: { en: "six windows: h_FF 7 at 300", zh: "六个窗口：h_FF 7，300" },
  own400: { en: "six windows: h_FF 7 at 400", zh: "六个窗口：h_FF 7，400" },
  own500: { en: "six windows: h_FF 7 at 500", zh: "六个窗口：h_FF 7，500" },
  fitted300: { en: "six windows: h_FF 6–8 at 300", zh: "六个窗口：h_FF 6–8，300" },
  fitted400: { en: "six windows: h_FF 6–8 at 400", zh: "六个窗口：h_FF 6–8，400" },
  fitted500: { en: "six windows: h_FF 6–8 at 500", zh: "六个窗口：h_FF 6–8，500" },
  planned: { en: "the six planned tests", zh: "六次计划检验" },
};
export type HeteroPrediction = "same" | "differ";
export const heteroOutcome = (h: Heterogeneity): HeteroPrediction => (h.pExact < 0.05 ? "differ" : "same");
/** The counts behind one group: (won, lost) per window or per planned test. */
export function heteroCounts(id: string, windows: WindowRow[], planned: { won: number; lost: number }[]): [number, number][] {
  if (id === "planned") return planned.map((r) => [r.won, r.lost]);
  const key = id.startsWith("own") ? "own" : "fitted";
  const i = BOTTOM_LOOK_BUDGETS.indexOf(Number(id.replace(/\D/g, "")));
  return windows.map((w) => w[key].rows[i]);
}
export function HeteroCheckView({ id, counts, prediction }: { id: string; counts: [number, number][]; prediction: HeteroPrediction }) {
  const { t, tb } = useT();
  const h = heterogeneity(counts);
  const outcome = heteroOutcome(h);
  const ok = outcome === prediction;
  return (
    <div className="space-y-1" data-hetero-check={`${id}|${round(h.pExact, 3)}|${outcome}`}>
      <p className="font-mono text-[11.5px]">{counts.map((c) => c.join("/")).join(" · ")}</p>
      <p className={ok ? "text-xs" : "text-xs text-warn"}>
        {t(
          `${tb(HETERO_GROUPS[id])}: χ² = ${round(h.chi2, 2)} on ${h.df} degrees of freedom, exact p = ${fmtP(h.pExact)} (the χ² approximation gives ${fmtP(h.pApprox)}). ${outcome === "differ" ? "Taken alone, the shares differ more than chance would usually give" : "No sign that the shares differ"}${ok ? " — as you predicted." : " — not what you predicted."} This is one test of several; the walkthrough page adjusts the window tests for each other.`,
          `${tb(HETERO_GROUPS[id])}：χ² = ${round(h.chi2, 2)}，自由度 ${h.df}，精确 p = ${fmtP(h.pExact)}（χ² 近似给出 ${fmtP(h.pApprox)}）。${outcome === "differ" ? "单独来看，各比例的差异超出了随机性通常带来的程度" : "没有迹象表明各比例不同"}${ok ? "——与你的预测一致。" : "——与你的预测不同。"}这只是几个检验之一；演练页对各窗口检验做了相互校正。`,
        )}
      </p>
    </div>
  );
}

/** One row per tower size: its refitted rule, its tested deferral set, its planned tests and the two size-free attempts at the largest budget. */
export function sizeSummary() {
  return [7, 8, 9, 10].map((blocks) => {
    const tests = SIZE_TESTS[blocks].map((id) => IMPROVED_TESTS.find((x) => x.id === id)!);
    const bottom = BOTTOM_LOOK_ROWS.find((l) => l.blocks === blocks)!;
    const fitted = FITTED_LOOK_ROWS.find((l) => l.blocks === blocks)!;
    const last = (x: DeferSetData) => x.rows[x.rows.length - 1];
    return {
      blocks,
      rule: SIZE_RULES[blocks],
      tested: ownDeferSetOf(blocks),
      tests: tests.map((x) => ({ id: x.id, budget: x.budget!, won: x.rescued, lost: x.lost, p: signTestP(x.rescued, x.lost), pass: x.rescued > x.lost && signTestP(x.rescued, x.lost) < 0.05 })),
      bottom: { defer: bottom.sets[0].defer, row: last(bottom.sets[0]), own: last(bottom.sets[1]) },
      fitted: { defer: fitted.sets[0].defer, row: last(fitted.sets[0]), own: last(fitted.sets[1]) },
    };
  });
}
const ownDeferSetOf = (blocks: number) => (blocks === 7 ? LOWTAIL_DEFER : [7]);

export function SizesSummaryView() {
  const { t, tb } = useT();
  const rows = sizeSummary();
  const allPass = rows.every((r) => r.tests.every((x) => x.pass));
  const net = (x: { threeOnly: number; ruleOnly: number }) => x.threeOnly - x.ruleOnly;
  const worse = (k: "bottom" | "fitted") => rows.filter((r) => net(r[k].row) < net(r[k].own)).length;
  return (
    <div className="space-y-1" data-sizes-summary={rows.map((r) => `${r.blocks}:${r.tests.map((x) => `${x.won}/${x.lost}`).join(",")}`).join("|")} data-summary-worse={`${worse("bottom")}|${worse("fitted")}`}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[12.5px] sm:min-w-[34rem]">
          <thead>
            <tr className="border-b border-line text-left font-mono text-[10px] uppercase tracking-widest text-muted">
              <th className="py-1 pr-2 font-normal">{t("Blocks", "块数")}</th>
              <th className="py-1 pr-2 font-normal">{t("Rule · deferral", "规则 · 让步")}</th>
              <th className="py-1 pr-2 font-normal">{t("Planned tests", "计划检验")}</th>
              <th className="py-1 font-normal">{t("Bottom fifth · fitted, at 500", "最低五分之一 · 拟合，500 下")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.blocks} className="border-b border-line/50 align-baseline" data-sizes-summary-row={r.blocks}>
                <td className="py-1 pr-2 font-mono">{r.blocks}</td>
                <td className="py-1 pr-2">
                  <span className="font-mono">
                    {tb(ruleLabel(r.rule))}
                  </span>
                  <span className="block text-muted">{t(`defer at h_FF ${ffSetLabel(r.tested)}`, `在 h_FF ${ffSetLabel(r.tested)} 让步`)}</span>
                </td>
                <td className="py-1 pr-2 font-mono">
                  {r.tests.map((x) => (
                    <span key={x.id} className={`block whitespace-nowrap ${x.pass ? "text-solution" : "text-warn"}`}>
                      {x.budget}: {x.won}/{x.lost}
                    </span>
                  ))}
                </td>
                <td className="py-1 font-mono">
                  <span className={`block whitespace-nowrap ${net(r.bottom.row) < net(r.bottom.own) ? "text-warn" : ""}`}>
                    {r.bottom.row.threeOnly}/{r.bottom.row.ruleOnly} <span className="text-muted">({r.bottom.own.threeOnly}/{r.bottom.own.ruleOnly})</span>
                  </span>
                  <span className={`block whitespace-nowrap ${net(r.fitted.row) < net(r.fitted.own) ? "text-warn" : ""}`}>
                    {r.fitted.row.threeOnly}/{r.fitted.row.ruleOnly} <span className="text-muted">({r.fitted.own.threeOnly}/{r.fitted.own.ruleOnly})</span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs">
        {t(
          `Each planned test counts towers only the deferring rule solved against towers only the refitted rule solved, on its own fresh seeds; the last column shows the two size-free attempts on their fresh seeds, with the tested set on the same towers in brackets. ${allPass ? "Every planned test on every size passed." : "Not every planned test passed."} The bottom fifth did worse than the tested set on ${worse("bottom")} of 4 sizes and the fitted set on ${worse("fitted")} of 4. What the record supports: on each size tried, deferring to the prior's first choice on one low part of the h_FF range beats that size's refitted rule at the budgets tested, where the part was picked from a look on about 1,000 seeds and then tested. It does not support a single rule across sizes, nor one fitted on 180 seeds.`,
          `每次计划检验比较的是在它自己的新种子上，只有让步规则能解出的塔与只有重新拟合的规则能解出的塔；最后一列是两次与尺寸无关的尝试在它们的新种子上的结果，括号中是同一批塔上已检验的集合。${allPass ? "每个尺寸上的每次计划检验都通过了。" : "并非每次计划检验都通过了。"}最低五分之一在 4 个尺寸中的 ${worse("bottom")} 个上不如已检验的集合，拟合的集合在 ${worse("fitted")} 个上不如。记录所支持的是：在试过的每个尺寸上，在 h_FF 取值范围的某个低段让给先验的首选，在检验过的预算下胜过该尺寸重新拟合的规则，而这个低段是从约 1,000 个种子的观察中选出、然后再检验的。它不支持一条跨尺寸的统一规则，也不支持在 180 个种子上拟合的规则。`,
        )}
      </p>
    </div>
  );
}

export type DeferPrediction = "wide" | "narrow" | "mixed";
/** Whether deferring at h_FF 7 and 8 solves more towers than deferring at 7 alone: at every budget, at none, or at some. */
export function deferOutcome(rows: { wideOnly: number; narrowOnly: number }[]): DeferPrediction {
  const d = rows.map((r) => r.wideOnly - r.narrowOnly);
  return d.every((x) => x > 0) ? "wide" : d.every((x) => x <= 0) ? "narrow" : "mixed";
}

/** What a planned test at one of the pilot's budgets would need: its counts shrunk with a = 4, one try at 5%, 80% power. */
export function deferTestSize(row: { budget: number; wideOnly: number; narrowOnly: number }, seeds = DEFER_LOOK_TEST[1] - DEFER_LOOK_TEST[0] + 1) {
  const d = row.wideOnly + row.narrowOnly;
  const rate = d / seeds;
  const sh = shrinkEvidence({ id: "defer", rescued: row.wideOnly, lost: row.narrowOnly, seeds }, 4);
  const n = row.wideOnly > row.narrowOnly ? seedsForPower(rate * sh.share, rate * (1 - sh.share), 0.8, 0.05, 60000, 50) : null;
  return { budget: row.budget, share: sh.share, rate, n, p: signTestP(row.wideOnly, row.narrowOnly) };
}

export function DeferLookView({ rows, wide, narrow, differ, added, instances, prediction }: { rows: { budget: number; wideOnly: number; narrowOnly: number }[]; wide: number[]; narrow: number[]; differ: number; added: number; instances: number; prediction?: DeferPrediction }) {
  const { t } = useT();
  const outcome = deferOutcome(rows);
  const sizes = rows.map((r) => deferTestSize(r));
  const at450 = sizes.find((x) => x.budget === 450) ?? sizes[0];
  const ok = prediction === undefined || outcome === prediction;
  const gaps = rows.map((r) => r.wideOnly - r.narrowOnly);
  const gap = Math.min(...gaps) === Math.max(...gaps) ? `${gaps[0]}` : `${Math.min(...gaps)} to ${Math.max(...gaps)}`;
  const near = sizes.some((x) => x.p < 0.1);
  return (
    <div className="space-y-1" data-select-defer-result data-select-defer-verdict={outcome} data-defer-counts={rows.map((r) => `${r.wideOnly}/${r.narrowOnly}`).join("|")} data-defer-towers={`${added}|${differ}|${instances}`} data-defer-n={sizes.map((x) => x.n ?? "—").join("|")}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[12.5px] sm:min-w-[26rem]">
          <thead>
            <tr className="border-b border-line text-left font-mono text-[10px] uppercase tracking-widest text-muted">
              <th className="py-1 pr-2 font-normal">{t("Budget", "预算")}</th>
              <th className="py-1 pr-2 text-right font-normal">{t(`h_FF ${wide.join(", ")} vs ${narrow.join(", ")}`, `h_FF ${wide.join("、")} 对 ${narrow.join("、")}`)}</th>
              <th className="py-1 pr-2 text-right font-normal">p</th>
              <th className="py-1 text-right font-normal">{t("Seeds a test would need", "检验所需种子")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.budget} className="border-b border-line/50" data-defer-row={r.budget}>
                <td className="py-1 pr-2 font-mono">{r.budget}</td>
                <td className={`py-1 pr-2 text-right font-mono ${r.wideOnly > r.narrowOnly ? "text-solution" : ""}`}>
                  {r.wideOnly} / {r.narrowOnly}
                </td>
                <td className="py-1 pr-2 text-right font-mono">{round(sizes[i].p, 3)}</td>
                <td className="py-1 text-right font-mono">{sizes[i].n === null ? "—" : sizes[i].n!.toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={ok ? "text-xs text-solution" : "text-xs text-warn"}>
        {t(
          `On ${instances} fresh 9-block towers, ${added} start at h_FF = ${wide.filter((x) => !narrow.includes(x)).join(", ")}, and on ${differ} of them the prior's choice differs from the refitted rule's. ${outcome === "wide" ? `Deferring there as well solved more towers at every budget, but only by ${gap} in ${instances.toLocaleString("en-US")}${near ? "" : ", and no row comes near 5%"}` : outcome === "narrow" ? "Deferring there as well never solved more towers" : "Deferring there as well won at some budgets and lost at others"}${prediction === undefined ? "." : ok ? " — as you predicted." : " — not what you predicted."} Shrunk towards a coin flip, the ${at450.budget} row (share ${round(at450.share, 3)}, ${round(1000 * at450.rate, 0)} disagreements per 1,000 seeds) would need ${at450.n === null ? "more seeds than any plan here" : `${at450.n.toLocaleString("en-US")} fresh seeds`} for a one-try test at 5% with 80% power. This is an exploratory pilot on seeds now seen, not a test.`,
          `在 ${instances} 座新的 9 块积木塔上，有 ${added} 座从 h_FF = ${wide.filter((x) => !narrow.includes(x)).join("、")} 开始，其中 ${differ} 座上先验的选择与重新拟合的规则不同。${outcome === "wide" ? `在那里也让给先验，在每个预算下都多解出一些塔，但 ${instances.toLocaleString("en-US")} 座中只多 ${gap.replace(" to ", " 到 ")} 座${near ? "" : "，没有一行接近 5%"}` : outcome === "narrow" ? "在那里也让给先验从未多解出塔" : "在那里也让给先验在一些预算下赢、另一些预算下输"}${prediction === undefined ? "。" : ok ? "——与你的预测一致。" : "——与你的预测不同。"}向抛硬币收缩后，${at450.budget} 一行（比例 ${round(at450.share, 3)}，每 1,000 个种子 ${round(1000 * at450.rate, 0)} 次分歧）需要 ${at450.n === null ? "比这里任何计划都多的种子" : `${at450.n.toLocaleString("en-US")} 个新种子`}，才能让一次 α = 5% 的检验有 80% 功效。这是在现已看过的种子上的探索性预实验，不是检验。`,
        )}
      </p>
    </div>
  );
}
