"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import { CANCELLED, usePlanJobs } from "@/hooks/usePlanJobs";
import type { MasLeagueAxis, MasLeagueRow, MasLeagueSummary, MergeStrategy, ShrinkStrategy } from "@/lib/algorithms/mas";
import type { LeagueInstanceConfig } from "@/lib/algorithms/league";
import { buttonClass, selectClass } from "@/components/simulation/Controls";
import { round, toCSV } from "@/lib/statistics/stats";
import { download } from "@/lib/persistence/download";

const BASE: LeagueInstanceConfig = { domain: "road", blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 };
const SEEDS = Array.from({ length: 10 }, (_, i) => i + 1);
type Domain = LeagueInstanceConfig["domain"];
type Result = { rows: MasLeagueRow[]; summary: MasLeagueSummary[]; common: number; domain: Domain; bound: number; axis: MasLeagueAxis };

/** Every merge strategy on ten seeded random instances: what the building costs against what A* saves. */
export function MasLeaguePanel({ names }: { names: Record<MergeStrategy, string> }) {
  const { t } = useT();
  const lab = useLab("planning");
  const jobs = usePlanJobs();
  const [domain, setDomain] = useState<Domain>("road");
  const [bound, setBound] = useState(64);
  const [axis, setAxis] = useState<MasLeagueAxis>("merge");
  const shrinkName: Record<ShrinkStrategy, string> = {
    h: t("goal distance, then bisimulation (default)", "目标距离，再双模拟（默认）"),
    bisim: t("bisimulation alone", "仅双模拟"),
    random: t("random groups (seeded)", "随机分组（带种子）"),
  };
  const variantName = (v: MergeStrategy | ShrinkStrategy) => (v in shrinkName ? shrinkName[v as ShrinkStrategy] : names[v as MergeStrategy]);
  const [res, setRes] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const running = jobs.busy === "masleague";
  const domainName: Record<Domain, string> = {
    blocks: t("random towers, 5 blocks", "随机积木塔，5 块"),
    gripper: t("two-handed robot, 4 balls", "双手机器人，4 个球"),
    road: t("road delivery, 6 places, 2 packages", "道路配送，6 个地点、2 个包裹"),
  };
  const run = () => {
    setError(null);
    const d = domain,
      b = bound,
      ax = axis;
    jobs.run({ kind: "masleague", cfg: { ...BASE, domain: d }, seeds: SEEDS, bound: b, axis: ax }).then(
      (r) => r.kind === "masleague" && setRes({ rows: r.rows, summary: r.summary, common: r.common, domain: d, bound: b, axis: ax }),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };
  const shown = res && res.domain === domain && res.bound === bound && res.axis === axis ? res : null;
  const fewest = shown ? Math.min(...shown.summary.map((s) => s.meanExpanded ?? Infinity)) : null;
  return (
    <div className="space-y-2 border-t border-line pt-3" data-mas-league>
      <p className="max-w-3xl text-xs text-muted">
        {t(
          "One problem can flatter a strategy. Here every strategy builds its abstraction on the same ten seeded random instances, and A* then uses it. “Abstract states built” adds up every product the strategy formed, real merges and trial merges alike: a deterministic measure of what the building costs. Compare it with the expansions it saves.",
          "一个问题可能偏袒某种策略。这里每种策略都在同样的十个带种子的随机实例上构建抽象，然后由 A* 使用。“构建的抽象状态”把策略形成的每个乘积都加起来，真实合并和试合并都算：这是构建代价的确定性度量。把它和节省下来的扩展数比较。",
        )}
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
          {t("Instances", "实例")}
          <select className={selectClass} value={domain} onChange={(e) => setDomain(e.target.value as Domain)} aria-label={t("Merge league domain", "合并联赛领域")}>
            {(["road", "gripper", "blocks"] as Domain[]).map((d) => (
              <option key={d} value={d}>
                {domainName[d]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
          {t("Compare", "比较")}
          <select className={selectClass} value={axis} onChange={(e) => setAxis(e.target.value as MasLeagueAxis)} aria-label={t("Merge league axis", "合并联赛比较对象")}>
            <option value="merge">{t("merge strategies (goal-distance shrinking)", "合并策略（按目标距离收缩）")}</option>
            <option value="shrink">{t("shrink strategies (goal-first merging)", "收缩策略（目标优先合并）")}</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
          N
          <select className={selectClass} value={bound} onChange={(e) => setBound(Number(e.target.value))} aria-label={t("Merge league bound", "合并联赛界限")}>
            {[64, 256].map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </label>
        <button className={buttonClass} onClick={run} disabled={running}>
          {running ? t("Running…", "运行中…") : axis === "merge" ? t("▶ 5 strategies on 10 random instances", "▶ 5 种策略、10 个随机实例") : t("▶ 3 shrink strategies on 10 random instances", "▶ 3 种收缩策略、10 个随机实例")}
        </button>
        {running && (
          <button className={buttonClass} onClick={jobs.cancel}>
            {t("■ Stop", "■ 停止")}
          </button>
        )}
      </div>
      {running && jobs.progress && (
        <p className="font-mono text-[11px] text-muted" aria-live="polite">
          {t(`${jobs.progress.done} of ${jobs.progress.total} instances…`, `${jobs.progress.done} / ${jobs.progress.total} 个实例…`)}
        </p>
      )}
      {error && <p className="text-err">{error}</p>}
      {shown && (
        <div className="space-y-2">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Merge strategies on random instances", "随机实例上的合并策略")}>
              <thead>
                <tr className="border-b border-line text-left text-muted">
                  <th className="px-2 py-1 font-normal">{t("strategy", "策略")}</th>
                  <th className="px-2 py-1 font-normal">{t("solved", "解出")}</th>
                  <th className="px-2 py-1 font-normal">{t("mean A* expanded", "平均 A* 扩展")}</th>
                  <th className="px-2 py-1 font-normal">{t("mean h(start) / h*", "平均 h(start) / h*")}</th>
                  <th className="px-2 py-1 font-normal">{t("abstract states built", "构建的抽象状态")}</th>
                  <th className="px-2 py-1 font-normal">{t("build ms", "构建 ms")}</th>
                </tr>
              </thead>
              <tbody>
                {shown.summary.map((s) => (
                  <tr key={s.variant} className={`border-b border-line/40 ${s.meanExpanded === fewest ? "text-accent" : ""}`} data-mas-league-row={s.variant} data-expanded={s.meanExpanded === null ? "" : round(s.meanExpanded, 1)} data-built={Math.round(s.meanBuilt)}>
                    <td className="px-2 py-0.5">{variantName(s.variant)}</td>
                    <td className="px-2 py-0.5">
                      {s.solved} / {SEEDS.length}
                    </td>
                    <td className="px-2 py-0.5">{s.meanExpanded === null ? "—" : round(s.meanExpanded, 1)}</td>
                    <td className="px-2 py-0.5">{s.meanRatio === null ? "—" : round(s.meanRatio, 2)}</td>
                    <td className="px-2 py-0.5">{Math.round(s.meanBuilt).toLocaleString()}</td>
                    <td className="px-2 py-0.5 text-muted">{Math.round(s.meanBuildMs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {shown.axis === "shrink" && (
            <p className="max-w-3xl text-[11px] text-muted" data-mas-shrink-note>
              {t(
                "Shrinking decides which abstract states become one when a product would exceed N. Grouping by goal distance keeps exactly the numbers A* needs; bisimulation alone keeps the structure but, once N stops it, mixes states that are near the goal with states that are far; random groups almost always put a goal state with everything else, so h collapses towards 0. Every one of them is admissible: an abstraction can never overestimate, it can only know less.",
                "收缩决定当乘积超过 N 时哪些抽象状态合为一个。按目标距离分组恰好保留了 A* 需要的数值；仅用双模拟能保留结构，但一旦被 N 截停，就会把离目标近的状态和远的状态混在一起；随机分组几乎总会把一个目标状态和其他所有状态放在一起，于是 h 塌缩到接近 0。它们都是可采纳的：抽象永远不会高估，只会知道得更少。",
              )}
            </p>
          )}
          <p className="max-w-3xl text-[11px] text-muted">
            {t(
              `Means of expansions and h(start)/h* are over the ${shown.common} instances every strategy solved; building is averaged over all ten. The look-ahead strategies pay for their trial merges: if they build several times as many abstract states to save a few expansions, a fixed order is the better buy at this size. Whether that changes on larger instances, where an expansion costs more, is an open question this sandbox cannot settle.`,
              `扩展数和 h(start)/h* 的平均只在全部策略都解出的 ${shown.common} 个实例上计算；构建量在全部十个实例上平均。前瞻策略要为试合并付费：如果它们构建了数倍的抽象状态才省下几次扩展，在这个规模上固定顺序更划算。在扩展代价更高的更大实例上是否会改变，是这个沙盒无法定论的开放问题。`,
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <button className={buttonClass} onClick={() => download(`mas-league-${shown.axis}-${shown.domain}-N${shown.bound}.csv`, toCSV(shown.rows.map((r) => ({ seed: r.seed, merge: r.strategy, shrink: r.shrink, hStart: r.error ? "" : r.hInit, cost: r.cost ?? "", expanded: r.expanded, built: r.built, trials: r.trials, buildMs: Math.round(r.buildMs), error: r.error ?? "" }))), "text/csv")}>
              {t("Export CSV", "导出 CSV")}
            </button>
            <button
              className={buttonClass}
              onClick={() =>
                lab.save(
                  `Planning · ${shown.axis} strategies on 10 instances · ${shown.domain} N=${shown.bound}`,
                  { experiment: "mas-league", axis: shown.axis, domain: shown.domain, bound: shown.bound },
                  shown.summary.map((s) => `${s.variant}: ${s.meanExpanded === null ? "—" : round(s.meanExpanded, 1)} expansions, ${Math.round(s.meanBuilt)} states built`).join("; "),
                  shown.summary.map((s) => ({ variant: s.variant, solved: s.solved, meanExpanded: s.meanExpanded === null ? "" : round(s.meanExpanded, 2), meanRatio: s.meanRatio === null ? "" : round(s.meanRatio, 3), meanBuilt: Math.round(s.meanBuilt) })),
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
