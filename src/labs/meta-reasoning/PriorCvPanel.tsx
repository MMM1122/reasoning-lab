"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import { useMetaJobs } from "@/hooks/useMetaJobs";
import { MEMBERS, type PortfolioParams, type PriorCvReport } from "@/lib/algorithms/portfolio";
import type { LeagueInstanceConfig } from "@/lib/algorithms/league";
import { buttonClass } from "@/components/simulation/Controls";
import { round, toCSV } from "@/lib/statistics/stats";
import { download } from "@/lib/persistence/download";

const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);
const FOLDS = 5;

/** Does the learned prior need to depend on the instance? Global and per-bin priors, 5-fold cross-validated. */
export function PriorCvPanel({ cfg, params }: { cfg: LeagueInstanceConfig; params: PortfolioParams }) {
  const { t } = useT();
  const lab = useLab("meta-reasoning");
  const jobs = useMetaJobs();
  const [res, setRes] = useState<{ report: PriorCvReport; key: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify({ cfg, params });
  const running = jobs.running === "priorcv";
  const run = () => {
    setError(null);
    const k = key;
    jobs.run({ kind: "priorcv", cfg, seeds: SEEDS, params, folds: FOLDS }).then(
      (r) => r.kind === "priorcv" && setRes({ report: r.report, key: k }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };
  const shown = res && res.key === key ? res.report : null;
  const name = { global: t("one prior for every instance", "所有实例一个先验"), conditional: t("a prior per feature bin", "每个特征区间一个先验") };
  const memberName = { gc: t("goal-count", "目标计数"), ff: "h_FF", lmcut: "LM-cut" };
  return (
    <div className="space-y-2 border-t border-line pt-3" data-priorcv>
      <p className="max-w-3xl text-xs text-muted">
        {t(
          "E's prior is one average over all training instances. Would a prior that depends on the instance do better? The feature is h_FF(start) divided by the goal count at the start: how much more work the relaxed plan sees than the goals alone suggest. Training instances are split into three bins by this feature (terciles), and each bin gets its own prior (a bin with fewer than 3 instances falls back to the global one). Both priors are scored by 5-fold cross-validation on seeds 1–30: each instance is run with priors learned only on the other four folds.",
          "E 的先验是所有训练实例上的一个平均值。依赖实例的先验会不会更好？特征是起点处 h_FF 除以目标计数：松弛规划比单看目标多看出多少工作。训练实例按这个特征分成三个区间（三分位数），每个区间有自己的先验（实例少于 3 个的区间退回全局先验）。两种先验都在种子 1–30 上用 5 折交叉验证打分：每个实例只用在其他四折上学到的先验运行。",
        )}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button className={buttonClass} onClick={run} disabled={running}>
          {running ? t("Running…", "运行中…") : t("▶ Cross-validate the two priors (5 folds)", "▶ 交叉验证两种先验（5 折）")}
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
                  <th className="px-2 py-1 font-normal">{t(`mean budget (${shown.common} solved by both)`, `平均预算（${shown.common} 个两者都解出）`)}</th>
                </tr>
              </thead>
              <tbody>
                {shown.summary.map((s) => (
                  <tr key={s.prior} className="border-b border-line/40" data-priorcv-row={s.prior} data-mean={s.meanCommon === null ? "" : round(s.meanCommon, 1)} data-solved={s.solved}>
                    <td className="px-2 py-0.5">{name[s.prior]}</td>
                    <td className="px-2 py-0.5">
                      {s.solved} / {SEEDS.length}
                    </td>
                    <td className="px-2 py-0.5">{s.meanCommon === null ? "—" : round(s.meanCommon, 1)}</td>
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
          <p className="font-mono text-[11px] text-muted">
            {t("Bins learned on all 30 (for reading only, never used to score): ", "在全部 30 个实例上学到的区间（只供阅读，从不用于打分）：")}
            {shown.fullTable.priors
              .map((pr, i) => {
                const lo = i === 0 ? "" : `> ${round(shown.fullTable.thresholds[i - 1], 2)}`;
                const hi = i < shown.fullTable.thresholds.length ? `≤ ${round(shown.fullTable.thresholds[i], 2)}` : "";
                return `[${[lo, hi].filter(Boolean).join(", ") || "all"}; n = ${shown.fullTable.counts[i]}] ${MEMBERS.map((m) => `${memberName[m]} ${round(pr[m], 1)}`).join(" · ")}`;
              })
              .join("   ")}
          </p>
          <p className="max-w-3xl text-xs text-muted">
            {t(
              "Thirty instances split three ways leave about eight per bin to learn from, so a per-bin prior is noisier than a global one. If it wins, check whether it wins on most instances or through a few large differences, and whether it loses an instance the global prior solved: a lower mean on the instances both solved can hide a failure.",
              "三十个实例分成三份，每个区间只剩大约八个可学习，所以分区间先验比全局先验更嘈杂。如果它赢了，看看它是在多数实例上赢，还是靠少数大差异赢，以及它是否丢掉了全局先验能解出的实例：两者都解出的实例上平均值更低，可能掩盖了一次失败。",
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <button className={buttonClass} onClick={() => download(`prior-cv-${cfg.domain}.csv`, toCSV(shown.rows.map((r) => ({ seed: r.seed, fold: r.fold, feature: round(r.feature, 3), bin: r.bin, globalSolved: r.global.solved, globalSpent: round(r.global.total, 1), conditionalSolved: r.conditional.solved, conditionalSpent: round(r.conditional.total, 1) }))), "text/csv")}>
              {t("Export CSV", "导出 CSV")}
            </button>
            <button
              className={buttonClass}
              onClick={() =>
                lab.save(
                  `Meta-reasoning · global vs per-bin prior · ${cfg.domain}`,
                  { experiment: "prior-cv", cfg, params, folds: FOLDS },
                  shown.summary.map((s) => `${s.prior}: ${s.solved}/30 solved, mean ${s.meanCommon === null ? "—" : round(s.meanCommon, 1)}`).join("; ") + `; per-bin better on ${shown.better}, worse on ${shown.worse}.`,
                  shown.rows.map((r) => ({ seed: r.seed, fold: r.fold, feature: round(r.feature, 3), bin: r.bin, globalSolved: r.global.solved, globalSpent: round(r.global.total, 1), conditionalSolved: r.conditional.solved, conditionalSpent: round(r.conditional.total, 1) })),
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
