"use client";
import { useT } from "@/hooks/useT";
import { SaveToNotebook } from "@/components/learning/SaveToNotebook";
import { signTestP, type PreregisteredReport } from "@/lib/algorithms/portfolio";
import { round } from "@/lib/statistics/stats";
import { SELECTION_TESTS } from "@/data/findings";
import { nextReplication, shrinkSweep } from "@/lib/statistics/achieved";

/**
 * The meta lab's replication results, kept apart from the panel so they can be rendered on their own (and checked in
 * Chinese): the run of the saved replication, and the comparison of a fixed and a sequential next replication.
 */
type PreregOutcome = "clear" | "direction" | "reversed";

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

export function NextReplicationView({ a, prediction }: { a: number; prediction: "half" | "most" | "more" }) {
  const { t } = useT();
  const three = SELECTION_TESTS.filter((x) => x.id === "prereg" || x.id === "powered" || x.id === "replication");
  const ev = { id: "all", rescued: three.reduce((s2, x) => s2 + x.rescued, 0), lost: three.reduce((s2, x) => s2 + x.lost, 0), seeds: 180 + 420 + 600 };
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
          `Under the shrunken share the fixed test needs ${nr.n} seeds for ${pct(sh.fixedPass)} power; the sequential test, capped at ${nr.maxDecisive} disagreements, passes ${pct(sh.sprt.effect)} of the time and runs ${Math.round(sh.sprtSeeds)} seeds on average (${round(100 * ratio, 0)}% of the fixed test).${got === prediction ? " — as you predicted." : " — not what you predicted."} The saving is real but has a price: ${pct(sh.sprt.undecided)} of sequential replications reach the cap undecided, which the plan must count as failures, and with no effect the sequential test passes ${pct(nr.truths[2].sprt.effect)} of the time against the fixed test's ${pct(nr.truths[2].fixedPass)} (Wald's bounds aim at 5% one way; the fixed two-sided test spends half its 5% on each direction). Whether ${nr.n} seeds or a chance of stopping near ${Math.round(sh.sprtSeeds)} is the better plan depends on what a seed costs, not on these numbers alone.`,
          `在收缩后的比例下，固定检验需要 ${nr.n} 个种子才有 ${pct(sh.fixedPass)} 的功效；上限为 ${nr.maxDecisive} 次分歧的序贯检验有 ${pct(sh.sprt.effect)} 的时候通过，平均运行 ${Math.round(sh.sprtSeeds)} 个种子（固定检验的 ${round(100 * ratio, 0)}%）。${got === prediction ? "——与你的预测一致。" : "——与你的预测不同。"}节省是真实的，但有代价：${pct(sh.sprt.undecided)} 的序贯复现到达上限仍未决定，计划必须把它们算作失败；在无效应时，序贯检验有 ${pct(nr.truths[2].sprt.effect)} 的时候通过，而固定检验为 ${pct(nr.truths[2].fixedPass)}（Wald 的界值针对单方向 5%；固定的双侧检验在每个方向上各用一半的 5%）。${nr.n} 个种子与有机会在 ${Math.round(sh.sprtSeeds)} 附近停止，哪个计划更好取决于一个种子的代价，而不只是这些数字。`,
        )}
      </p>
    </div>
  );
}
