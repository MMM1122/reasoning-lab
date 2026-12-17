"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import { CANCELLED, usePlanJobs } from "@/hooks/usePlanJobs";
import { LEAGUE_GUIDES, usesCosts, sweepDimension, type LeagueGuide, type LeagueReport, type SweepPoint } from "@/lib/algorithms/league";
import type { SchemaConfig } from "@/lib/simulation/planJobs";
import { toCSV } from "@/lib/statistics/stats";
import { download } from "@/lib/persistence/download";
import { Metric, Panel, Slider } from "@/components/simulation/StatePanel";
import { buttonClass, selectClass } from "@/components/simulation/Controls";

const CAP = 3000;
const SWEEP_MIN = { blocks: 3, balls: 2, packages: 1 } as const;
const SweepChart = dynamic(() => import("./SweepChart").then((m) => m.SweepChart), { ssr: false });
type Sweep = { points: SweepPoint[]; dimension: "blocks" | "balls" | "packages"; sizes: number[]; ms: number; key: string; guides: LeagueGuide[] };
type Result = { report: LeagueReport; ms: number; cfg: SchemaConfig; prediction: LeagueGuide; key: string };

/**
 * The heuristic league: the same seeded random instances, solved by BFS and by A* with each heuristic. The learner
 * predicts the guide with the fewest expansions first; the run then shows solved counts, optimal plans and mean
 * expansions over the seeds every guide solved.
 */
export function HeuristicLeaguePanel() {
  const { t } = useT();
  const lab = useLab("planning");
  const jobs = usePlanJobs();
  const [cfg, setCfg] = useState<SchemaConfig>({ domain: "blocks", blocks: 4, balls: 3, locations: 6, trucks: 2, packages: 2 });
  const [guides, setGuides] = useState<LeagueGuide[]>(["bfs", "astar-hmax", "astar-hlm", "astar-lmcut", "astar-hff"]);
  const [count, setCount] = useState(10);
  const [firstSeed, setFirstSeed] = useState(1);
  const [prediction, setPrediction] = useState<LeagueGuide | "">("");
  const [res, setRes] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const running = jobs.busy === "league";
  const sweeping = jobs.busy === "sweep";
  const [sweep, setSweep] = useState<Sweep | null>(null);
  const set = (patch: Partial<SchemaConfig>) => setCfg((c) => ({ ...c, ...patch }));
  const seeds = Array.from({ length: count }, (_, i) => firstSeed + i);
  const key = JSON.stringify({ cfg, guides, count, firstSeed });
  const shown = res && res.key === key ? res : null;

  const name: Record<LeagueGuide, string> = {
    bfs: t("BFS (no heuristic)", "BFS（无启发式）"),
    ucs: t("Uniform-cost search", "一致代价搜索"),
    "astar-hmax": "A* · h_max",
    "astar-hlevel": t("A* · GraphPlan level", "A* · GraphPlan 层数"),
    "astar-hlm": t("A* · landmarks (optimal split)", "A* · 地标（最优划分）"),
    "astar-lmcut": "A* · LM-cut",
    "astar-pdb": t("A* · pattern databases", "A* · 模式数据库"),
    "astar-mas": t("A* · merge-and-shrink", "A* · 合并与收缩"),
    "astar-hff": t("A* · h_FF (inadmissible)", "A* · h_FF（不可采纳）"),
  };
  const sizeText = cfg.domain === "blocks" ? `${cfg.blocks} blocks` : cfg.domain === "gripper" ? `${cfg.balls} balls` : `${cfg.locations}/${cfg.trucks}/${cfg.packages}`;

  const toggle = (g: LeagueGuide) => {
    setGuides((gs) => (gs.includes(g) ? gs.filter((x) => x !== g) : LEAGUE_GUIDES.filter((x) => x === g || gs.includes(x))));
    if (prediction === g) setPrediction("");
  };

  const start = () => {
    if (!prediction) return;
    setError(null);
    setSaved(false);
    const p = prediction;
    const k = key;
    const c = cfg;
    jobs.run({ kind: "league", cfg: c, guides, seeds, cap: CAP }).then(
      (r) => {
        if (r.kind === "league") setRes({ report: r.report, ms: r.ms, cfg: c, prediction: p, key: k });
      },
      (e: Error) => {
        if (e.message !== CANCELLED) setError(e.message);
      },
    );
  };

  const dim = sweepDimension(cfg);
  const sweepSizes = Array.from({ length: cfg[dim] - SWEEP_MIN[dim] + 1 }, (_, i) => SWEEP_MIN[dim] + i);
  const shownSweep = sweep && sweep.key === key ? sweep : null;
  const dimName = { blocks: t("blocks", "积木数"), balls: t("balls", "球数"), packages: t("packages", "包裹数") };
  const runSweep = () => {
    setError(null);
    const k = key;
    const gs = guides;
    jobs.run({ kind: "sweep", cfg, guides: gs, seeds, cap: CAP, sizes: sweepSizes }).then(
      (r) => {
        if (r.kind === "sweep") setSweep({ points: r.points, dimension: r.dimension, sizes: r.sizes, ms: r.ms, key: k, guides: gs });
      },
      (e: Error) => {
        if (e.message !== CANCELLED) setError(e.message);
      },
    );
  };
  const sweepRows = () => shownSweep!.points.map((p) => ({ [shownSweep!.dimension]: p.size, guide: p.guide, solved: p.solved, solvedByAll: p.common, meanExpanded: p.meanExpanded === null ? "" : Math.round(p.meanExpanded * 10) / 10, meanMs: p.meanMs === null ? "" : Math.round(p.meanMs * 100) / 100 }));

  const report = shown?.report;
  const costs = usesCosts(cfg);
  const best = costs ? t("cheapest plan", "最便宜规划") : t("shortest plan", "最短规划");
  const summaryRows = () =>
    report!.summary.map((s) => ({
      guide: name[s.guide],
      admissible: s.admissible,
      solved: s.solved,
      optimal: s.optimalCount,
      meanExpanded: s.meanExpandedCommon === null ? "" : Math.round(s.meanExpandedCommon * 10) / 10,
      totalMs: Math.round(s.totalMs),
    }));
  const perSeedRows = () => report!.rows.map((r) => ({ seed: r.seed, guide: r.guide, solved: r.solved, length: r.length ?? "", cost: r.cost ?? "", optimal: r.optimal ?? "", expanded: r.expanded, truncated: r.truncated, ms: Math.round(r.ms * 10) / 10 }));

  const save = () => {
    if (!shown || !report) return;
    const text = report.summary
      .map((s) => `${name[s.guide]}: solved ${s.solved}/${report.seeds.length}, optimal ${s.optimalCount}, mean expanded ${s.meanExpandedCommon === null ? "—" : s.meanExpandedCommon.toFixed(1)} on the ${report.common.length} seeds all solved`)
      .join("; ");
    lab.save(`Planning · heuristic league · ${shown.cfg.domain} ${sizeText} · seeds ${report.seeds[0]}–${report.seeds.at(-1)}`, { ...shown.cfg, experiment: "heuristic-league", guides: report.guides, seeds: report.seeds, cap: CAP, prediction: shown.prediction }, `${text}. Fewest expansions: ${report.winner ? name[report.winner] : "—"}.`, summaryRows());
    setSaved(true);
  };

  return (
    <Panel title={t("Heuristic league · the same random instances for every guide", "启发式联赛 · 每种引导使用相同的随机实例")}>
      <div className="space-y-3 text-[13px]" data-league>
        <p className="max-w-3xl text-xs text-muted">
          {t(
            "One problem can flatter any heuristic. Here each seed builds a random instance (random start and goal towers, ball rooms, or truck and package places), and every guide solves the same instances. BFS and A* with an admissible heuristic always return a shortest plan, so they differ only in how many states they expand; h_FF is included as an inadmissible reference that may return longer plans. Means are taken over the seeds every guide solved within the cap, so no guide is averaged over easier problems.",
            "一个问题可能让任何启发式看起来很好。这里每个种子生成一个随机实例（随机的起始与目标塔、球的房间，或卡车与包裹的位置），每种引导都求解同样的实例。BFS 和使用可采纳启发式的 A* 总是返回最短规划，因此只在扩展的状态数上不同；h_FF 作为不可采纳的对照，可能返回更长的规划。平均值只在所有引导都于上限内解出的种子上计算，这样没有哪个引导是在更容易的问题上取平均。",
          )}
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
            {t("Domain", "领域")}
            <select className={selectClass} value={cfg.domain} onChange={(e) => set({ domain: e.target.value as SchemaConfig["domain"] })} aria-label={t("League domain", "联赛领域")}>
              <option value="blocks">{t("Blocks World (random towers)", "积木世界（随机塔）")}</option>
              <option value="gripper">{t("Two-handed robot (random rooms)", "双手机器人（随机房间）")}</option>
              <option value="road">{t("Road delivery (random places)", "道路配送（随机位置）")}</option>
            </select>
          </label>
          {cfg.domain === "blocks" && <div className="w-28"><Slider label={t("blocks per instance", "每个实例的积木数")} value={cfg.blocks} min={3} max={6} onChange={(v) => set({ blocks: v })} /></div>}
          {cfg.domain === "gripper" && <div className="w-28"><Slider label={t("balls per instance", "每个实例的球数")} value={cfg.balls} min={2} max={5} onChange={(v) => set({ balls: v })} /></div>}
          {cfg.domain === "road" && (
            <>
              <div className="w-28"><Slider label={t("locations per instance", "每个实例的地点")} value={cfg.locations} min={4} max={8} onChange={(v) => set({ locations: v })} /></div>
              <div className="w-28"><Slider label={t("trucks per instance", "每个实例的卡车")} value={cfg.trucks} min={1} max={3} onChange={(v) => set({ trucks: v })} /></div>
              <div className="w-28"><Slider label={t("packages per instance", "每个实例的包裹")} value={cfg.packages} min={1} max={3} onChange={(v) => set({ packages: v })} /></div>
              <label className="flex items-center gap-1 self-center font-mono text-[11px] text-muted">
                <input
                  type="checkbox"
                  checked={!!cfg.costs}
                  onChange={(e) => {
                    set({ costs: e.target.checked });
                    if (e.target.checked) setGuides((gs) => (gs.includes("ucs") ? gs : LEAGUE_GUIDES.filter((x) => x === "ucs" || gs.includes(x))));
                  }}
                  aria-label={t("Road lengths as costs (league)", "道路长度作为代价（联赛）")}
                />
                {t("road lengths as costs (1–5, seeded)", "道路长度作为代价（1–5，带种子）")}
              </label>
            </>
          )}
          <div className="w-28"><Slider label={t("instances", "实例数")} value={count} min={5} max={30} onChange={setCount} /></div>
          <div className="w-28"><Slider label={t("first seed", "起始种子")} value={firstSeed} min={1} max={100} onChange={setFirstSeed} /></div>
        </div>
        <fieldset className="flex flex-wrap gap-x-3 gap-y-1">
          <legend className="mb-1 font-mono text-[11px] text-muted">{t("Guides in the league", "参赛引导")}</legend>
          {LEAGUE_GUIDES.map((g) => (
            <label key={g} className="flex items-center gap-1 font-mono text-[11px]">
              <input type="checkbox" checked={guides.includes(g)} onChange={() => toggle(g)} disabled={guides.length === 1 && guides.includes(g)} />
              {name[g]}
              {g === "astar-hlevel" && <span className="text-muted">{t(" (slow: mutexes per state)", "（较慢：每个状态计算互斥）")}</span>}
            </label>
          ))}
        </fieldset>
        <div className="border border-line bg-surface/70 p-3">
          <div className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</div>
          <label className="mt-1 flex flex-wrap items-center gap-2">
            <span>{t("Which guide will need the fewest expansions on average?", "哪种引导平均需要的扩展次数最少？")}</span>
            <select className={selectClass} value={prediction} onChange={(e) => setPrediction(e.target.value as LeagueGuide | "")} aria-label={t("Predicted winner", "预测的胜者")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              {guides.map((g) => (
                <option key={g} value={g}>
                  {name[g]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className={buttonClass} onClick={start} disabled={running || sweeping || !prediction}>
            {running ? t("Running the league…", "联赛运行中…") : t(`▶ Run ${guides.length} guides on ${count} instances`, `▶ 在 ${count} 个实例上运行 ${guides.length} 种引导`)}
          </button>
          <button className={buttonClass} onClick={runSweep} disabled={running || sweeping || sweepSizes.length < 2}>
            {sweeping ? t("Sweeping…", "扫描中…") : t(`▶ Sweep ${dimName[dim]} ${sweepSizes[0]}–${sweepSizes.at(-1)}`, `▶ 扫描${dimName[dim]} ${sweepSizes[0]}–${sweepSizes.at(-1)}`)}
          </button>
          {(running || sweeping) && (
            <button className={buttonClass} onClick={jobs.cancel}>
              {t("■ Stop", "■ 停止")}
            </button>
          )}
          {report && (
            <>
              <button className={buttonClass} onClick={() => download(`planning-league-${shown!.cfg.domain}-seeds-${report.seeds[0]}-${report.seeds.at(-1)}.csv`, toCSV(perSeedRows()), "text/csv")}>
                {t("Export per-seed CSV", "导出每个种子的 CSV")}
              </button>
              <button className={buttonClass} onClick={save}>
                {saved ? t("Saved ✓", "已保存 ✓") : t("Save summary to notebook", "保存汇总到笔记本")}
              </button>
            </>
          )}
        </div>
        {(running || sweeping) && jobs.progress && (
          <p className="font-mono text-[11px] text-muted" aria-live="polite" data-league-progress>
            {t(`${jobs.progress.done} of ${jobs.progress.total} searches done…`, `已完成 ${jobs.progress.done} / ${jobs.progress.total} 次搜索…`)}
          </p>
        )}
        {error && <p className="text-err">{error}</p>}
        {shown && report && (
          <>
            <p className={report.winner === shown.prediction ? "text-solution" : "text-warn"} data-league-verdict>
              {report.winner === null
                ? t("No seed was solved by every guide, so there is no fair winner. Try smaller instances.", "没有种子被所有引导解出，因此没有公平的胜者。试试更小的实例。")
                : report.winner === shown.prediction
                  ? t(`Your prediction was right: ${name[report.winner]} needed the fewest expansions on average.`, `预测正确：${name[report.winner]} 平均扩展次数最少。`)
                  : t(`You predicted ${name[shown.prediction]}; the fewest expansions on average came from ${name[report.winner]}.`, `你预测的是 ${name[shown.prediction]}；平均扩展次数最少的是 ${name[report.winner]}。`)}
            </p>
            <div className="flex flex-wrap gap-2">
              <Metric label={t("instances", "实例")} value={report.seeds.length} tone="accent" />
              <Metric label={t("solved by all", "全部解出")} value={report.common.length} tone={report.common.length < report.seeds.length ? "warn" : undefined} />
              <Metric label={t("cap per search", "每次搜索上限")} value={CAP.toLocaleString()} />
              <Metric label={t("time (this device)", "耗时（本设备）")} value={`${Math.round(shown.ms)} ms`} />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("League summary", "联赛汇总")}>
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="px-2 py-1 font-normal">{t("guide", "引导")}</th>
                    <th className="px-2 py-1 font-normal">{t("solved", "解出")}</th>
                    <th className="px-2 py-1 font-normal">{best}</th>
                    <th className="px-2 py-1 font-normal">{t("mean expanded (solved by all)", "平均扩展（全部解出的）")}</th>
                    <th className="px-2 py-1 font-normal">{t("total ms", "总毫秒")}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.summary.map((s) => (
                    <tr key={s.guide} className={`border-b border-line/60 ${s.guide === report.winner ? "text-accent" : ""}`} data-league-row={s.guide}>
                      <td className="px-2 py-1">
                        {name[s.guide]}
                        {s.guide === report.winner ? " ★" : ""}
                      </td>
                      <td className="px-2 py-1">
                        {s.solved} / {report.seeds.length}
                      </td>
                      <td className={`px-2 py-1 ${s.optimalCount < s.solved ? "text-warn" : ""}`}>
                        {s.optimalCount} / {s.solved}
                      </td>
                      <td className="px-2 py-1">{s.meanExpandedCommon === null ? "—" : s.meanExpandedCommon.toFixed(1)}</td>
                      <td className="px-2 py-1 text-muted">{Math.round(s.totalMs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {costs && (
              <p className="max-w-3xl text-xs" data-league-costs>
                {(() => {
                  const bfs = report.rows.filter((r) => r.guide === "bfs" && r.cost !== null && r.optimal !== null);
                  const worse = bfs.filter((r) => r.cost! > r.optimal!).length;
                  return bfs.length
                    ? t(
                        `With road lengths, BFS still finds the fewest actions, and that plan was costlier than the cheapest on ${worse} of ${bfs.length} instances. Uniform-cost search and A* with cost-aware h_max, landmarks or LM-cut always return a cheapest plan.`,
                        `有了道路长度，BFS 仍然找动作最少的规划，而该规划在 ${bfs.length} 个实例中有 ${worse} 个比最便宜的更贵。一致代价搜索以及基于代价的 h_max、地标或 LM-cut 的 A* 总是返回最便宜的规划。`,
                      )
                    : t("With road lengths, only uniform-cost search and A* with an admissible heuristic promise a cheapest plan; BFS finds the fewest actions.", "有了道路长度，只有一致代价搜索和使用可采纳启发式的 A* 保证最便宜的规划；BFS 找的是动作最少的规划。");
                })()}
              </p>
            )}
            <p className="max-w-3xl text-xs text-muted">
              {t(
                "Read the columns together. Fewer expansions is not the same as faster: LM-cut and the landmark split do much more work per state than h_max, so compare total ms as well. A heuristic that expands few states but returns longer plans (h_FF, marked when some plans are not shortest) is answering a different question: how to find a plan quickly, not a shortest one.",
                "把各列放在一起看。扩展更少不等于更快：LM-cut 和地标划分在每个状态上做的工作比 h_max 多得多，所以也要比较总毫秒数。一个扩展很少却返回更长规划的启发式（h_FF，若有规划不是最短会被标出）回答的是另一个问题：如何快速找到一个规划，而不是最短规划。",
              )}
            </p>
            <details className="border border-line">
              <summary className="cursor-pointer px-2 py-1 font-mono text-[11px] text-muted">{costs ? t(`Every instance (${report.seeds.length}) · expansions · plan cost (actions)`, `每个实例（${report.seeds.length}）· 扩展次数 · 规划代价（动作数）`) : t(`Every instance (${report.seeds.length}) · expansions, plan length`, `每个实例（${report.seeds.length}）· 扩展次数、规划长度`)}</summary>
              <div className="max-h-64 overflow-auto" tabIndex={0} role="region" aria-label={t("League results per instance", "每个实例的联赛结果")}>
                <table className="w-full border-collapse font-mono text-[11.5px]">
                  <thead>
                    <tr className="border-b border-line text-left text-muted">
                      <th className="px-2 py-1 font-normal">{t("seed", "种子")}</th>
                      <th className="px-2 py-1 font-normal">{costs ? t("cheapest", "最便宜") : t("shortest", "最短")}</th>
                      {report.guides.map((g) => (
                        <th key={g} className="px-2 py-1 font-normal">
                          {name[g]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {report.seeds.map((seed) => {
                      const rs = report.rows.filter((r) => r.seed === seed);
                      return (
                        <tr key={seed} className="border-b border-line/40">
                          <td className="px-2 py-0.5 text-muted">{seed}</td>
                          <td className="px-2 py-0.5">{rs[0]?.optimal ?? "—"}</td>
                          {rs.map((r) => (
                            <td key={r.guide} className={`px-2 py-0.5 ${r.cost !== null && r.optimal !== null && r.cost > r.optimal ? "text-warn" : ""}`}>
                              {r.solved ? `${r.expanded} · ${costs ? `${r.cost} (${r.length})` : r.length}` : r.truncated ? t(`cap (${r.expanded})`, `上限（${r.expanded}）`) : t("no plan", "无规划")}
                              {r.cost !== null && r.optimal !== null && r.cost > r.optimal ? " ▲" : ""}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
        {shownSweep && (
          <div className="space-y-2 border-t border-line pt-3" data-sweep>
            <div className="font-mono text-[11px] uppercase tracking-wider text-muted">{t(`How the gap grows with ${dimName[shownSweep.dimension]}`, `差距如何随${dimName[shownSweep.dimension]}增长`)}</div>
            <p className="max-w-3xl text-xs text-muted">
              {t(
                `The same ${seeds.length} seeds at every size. The vertical axis is logarithmic: equal steps mean equal ratios, so parallel lines grow at the same rate and a widening gap means one guide's advantage multiplies as the problem grows. Each point averages only the seeds every guide solved at that size (the table shows how many).`,
                `每个规模都使用同样的 ${seeds.length} 个种子。纵轴是对数刻度：相同的间距表示相同的比例，所以平行的线增长速度相同，而差距变大说明某个引导的优势随问题规模成倍增加。每个点只对该规模下所有引导都解出的种子取平均（表中给出数量）。`,
              )}
            </p>
            <div className="h-64 border border-line bg-surface/50 p-2" aria-hidden>
              <SweepChart points={shownSweep.points} guides={shownSweep.guides} names={name} xLabel={dimName[shownSweep.dimension]} yLabel={t("mean expanded (log)", "平均扩展（对数）")} />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Size sweep: mean expanded and mean ms per search", "规模扫描：平均扩展与每次搜索的平均毫秒")}>
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="px-2 py-1 font-normal">{dimName[shownSweep.dimension]}</th>
                    <th className="px-2 py-1 font-normal">{t("solved by all", "全部解出")}</th>
                    {shownSweep.guides.map((g) => (
                      <th key={g} className="px-2 py-1 font-normal">
                        {name[g]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shownSweep.sizes.map((size) => {
                    const ps = shownSweep.points.filter((p) => p.size === size);
                    return (
                      <tr key={size} className="border-b border-line/40" data-sweep-size={size}>
                        <td className="px-2 py-0.5 text-muted">{size}</td>
                        <td className={`px-2 py-0.5 ${ps[0].common < seeds.length ? "text-warn" : ""}`}>
                          {ps[0].common} / {seeds.length}
                        </td>
                        {ps.map((p) => (
                          <td key={p.guide} className="px-2 py-0.5" data-sweep-cell={`${size}-${p.guide}`}>
                            {p.meanExpanded === null ? "—" : p.meanExpanded.toFixed(1)}
                            <span className="text-muted">{p.meanMs === null ? "" : ` · ${p.meanMs < 10 ? p.meanMs.toFixed(1) : Math.round(p.meanMs)} ms`}</span>
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className={buttonClass} onClick={() => download(`planning-league-sweep-${cfg.domain}-${shownSweep.dimension}-${shownSweep.sizes[0]}-${shownSweep.sizes.at(-1)}.csv`, toCSV(sweepRows()), "text/csv")}>
                {t("Export sweep CSV", "导出扫描 CSV")}
              </button>
              <button
                className={buttonClass}
                onClick={() =>
                  lab.save(
                    `Planning · league size sweep · ${cfg.domain} ${shownSweep.dimension} ${shownSweep.sizes[0]}–${shownSweep.sizes.at(-1)}`,
                    { ...cfg, experiment: "heuristic-league-sweep", guides: shownSweep.guides, seeds, cap: CAP, sizes: shownSweep.sizes },
                    shownSweep.sizes
                      .map((size) => `${shownSweep.dimension} ${size}: ` + shownSweep.points.filter((p) => p.size === size).map((p) => `${name[p.guide]} ${p.meanExpanded === null ? "—" : p.meanExpanded.toFixed(1)}`).join(", "))
                      .join("; "),
                    sweepRows(),
                  )
                }
              >
                {t("Save sweep to notebook", "保存扫描到笔记本")}
              </button>
            </div>
            <p className="font-mono text-[11px] text-muted">{t(`time (this device): ${Math.round(shownSweep.ms)} ms`, `耗时（本设备）：${Math.round(shownSweep.ms)} ms`)}</p>
          </div>
        )}
      </div>
    </Panel>
  );
}
