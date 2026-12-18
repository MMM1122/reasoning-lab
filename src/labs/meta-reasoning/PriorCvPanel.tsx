"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import { useMetaJobs } from "@/hooks/useMetaJobs";
import { MEMBERS, POOL_SEEDS, poolConfigs, type PortfolioParams, type PriorCvReport, type PriorKind, type PriorTable } from "@/lib/algorithms/portfolio";
import type { LeagueInstanceConfig } from "@/lib/algorithms/league";
import { buttonClass, selectClass } from "@/components/simulation/Controls";
import { round, toCSV } from "@/lib/statistics/stats";
import { download } from "@/lib/persistence/download";

const SEED_COUNTS = [30, 90];
const FOLDS = 5;
type Clear = "conditional" | "pooled" | "both" | "neither";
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
export function PriorCvPanel({ cfg, params }: { cfg: LeagueInstanceConfig; params: PortfolioParams }) {
  const { t } = useT();
  const lab = useLab("meta-reasoning");
  const jobs = useMetaJobs();
  const [res, setRes] = useState<{ report: PriorCvReport; key: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pooled, setPooled] = useState(false);
  const [nSeeds, setNSeeds] = useState(30);
  const SEEDS = Array.from({ length: nSeeds }, (_, i) => i + 1);
  const [prediction, setPrediction] = useState<Clear | "">("");
  const [predicted, setPredicted] = useState<Clear | null>(null);
  const key = JSON.stringify({ cfg, params, pooled, nSeeds });
  const running = jobs.running === "priorcv";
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
          `并在每个训练折中加入 ${pools.map((c) => `${c[sizeKey]} ${sizeKey}`).join(" 和 ")} 各 ${POOL_SEEDS.length} 个实例（从不是测试实例）`,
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
    </div>
  );
}
