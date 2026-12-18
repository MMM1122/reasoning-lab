"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import { useMetaJobs } from "@/hooks/useMetaJobs";
import { PriorCvPanel } from "./PriorCvPanel";
import { download } from "@/lib/persistence/download";
import { round, toCSV } from "@/lib/statistics/stats";
import { CONTROLLERS, DEFAULT_PORTFOLIO, MEMBERS, runPortfolio, type BudgetUnit, type ControllerId, type MemberId, type PortfolioParams, type PortfolioReport } from "@/lib/algorithms/portfolio";
import { leagueInstance, type LeagueInstanceConfig } from "@/lib/algorithms/league";
import { groundReachable, toProblem } from "@/lib/algorithms/schemas";
import { Metric, Panel, Slider } from "@/components/simulation/StatePanel";
import { buttonClass, selectClass } from "@/components/simulation/Controls";

const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);

type Result = { report: PortfolioReport; key: string; prediction: ControllerId; cfg: LeagueInstanceConfig; params: PortfolioParams };

/** A planner portfolio under one budget: fixed heuristic, blind round-robin, or a monitoring meta-controller. */
export function PortfolioPanel() {
  const { t } = useT();
  const lab = useLab("meta-reasoning");
  const jobs = useMetaJobs();
  const [cfg, setCfg] = useState<LeagueInstanceConfig>({ domain: "blocks", blocks: 6, balls: 4, locations: 6, trucks: 2, packages: 3 });
  const [params, setParams] = useState<PortfolioParams>(DEFAULT_PORTFOLIO);
  const [prediction, setPrediction] = useState<ControllerId | "">("");
  const [res, setRes] = useState<Result | null>(null);
  const [traceSeed, setTraceSeed] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<PortfolioParams>) => setParams((p) => ({ ...p, ...patch }));
  const key = JSON.stringify({ cfg, params });
  const shown = res && res.key === key ? res : null;
  const running = jobs.running === "portfolio";

  const memberName: Record<MemberId, string> = {
    gc: t("goal-count greedy", "目标计数贪心"),
    ff: t("h_FF greedy", "h_FF 贪心"),
    lmcut: t("A* · LM-cut", "A* · LM-cut"),
  };
  const ctrlName: Record<ControllerId, string> = {
    fixed: t(`A · Fixed (${memberName[params.fixedMember]})`, `A · 固定（${memberName[params.fixedMember]}）`),
    "round-robin": t("B · Round-robin", "B · 轮转"),
    meta: t("C · Meta-controller", "C · 元控制器"),
    cost: t("D · Cost-aware", "D · 成本感知"),
    learned: t("E · Learned prior", "E · 学到的先验"),
  };

  const run = () => {
    if (!prediction) return;
    setError(null);
    const k = key,
      pred = prediction,
      c = cfg,
      p = params;
    jobs.run({ kind: "portfolio", cfg: c, seeds: SEEDS, params: p }).then(
      (r) => r.kind === "portfolio" && setRes({ report: r.report, key: k, prediction: pred, cfg: c, params: p }),
      (e: Error) => e.message !== "cancelled" && setError(e.message),
    );
  };

  // one instance, all three controllers, with the meta-controller's decisions (cheap: runs on the main thread)
  const trace = useMemo(() => {
    if (!shown) return null;
    const d = leagueInstance(shown.cfg, traceSeed);
    const problem = toProblem(d, groundReachable(d));
    return CONTROLLERS.map((c) => runPortfolio(problem, c, { ...shown.params, prior: shown.report.prior }));
  }, [shown, traceSeed]);

  // most instances solved; ties broken by the least mean work on the instances all three solved
  const winner = useMemo(() => {
    if (!shown) return null;
    const most = Math.max(...shown.report.summary.map((x) => x.solved));
    if (most === 0) return null;
    return shown.report.summary.filter((x) => x.solved === most).sort((a, b) => (a.meanTotalCommon ?? Infinity) - (b.meanTotalCommon ?? Infinity))[0].controller;
  }, [shown]);

  const csvRows = () => shown!.report.rows.map((r) => ({ seed: r.seed, controller: r.controller, solved: r.solved, solver: r.solver ?? "", planCost: r.cost ?? "", expansions: r.expansions, work: round(r.work, 1), overhead: r.overhead, spent: round(r.total, 1), budgetUnit: shown!.params.unit ?? "expansions", switches: r.switches }));
  const sizeLabel = cfg.domain === "blocks" ? t("blocks per instance (portfolio)", "每个实例的积木数（组合）") : cfg.domain === "gripper" ? t("balls per instance (portfolio)", "每个实例的球数（组合）") : t("packages per instance (portfolio)", "每个实例的包裹数（组合）");

  return (
    <Panel title={t("Heuristic portfolio · which search deserves the next expansion?", "启发式组合 · 下一次扩展该给哪个搜索？")}>
      <div className="space-y-3 text-[13px]" data-portfolio>
        <p className="max-w-3xl text-xs text-muted">
          {t(
            "The same research question, asked of real planners. Three searches run on the same planning problem: goal-count greedy (cheap, easily misled), h_FF greedy (informed, not optimal) and A* with LM-cut (optimal, cautious). Each can be paused after any expansion and resumed. A controller decides who gets the next expansion, and everything is paid from one budget: expansions + c_meta · evaluations + c_switch · switches. The meta-controller looks every k expansions at how far the current search's best h has fallen; if it has stagnated and another search's last observed rate is higher (an untried one counts as promising), it switches. Round-robin is the control: it diversifies without monitoring anything. The cost-aware controller estimates, for each search it has tried, the budget it still needs (best h divided by the h removed per unit of budget so far) and compares that with the budget left and the switch cost. The learned controller starts from a prior learned on 30 other seeds (each search's budget per unit of its own h(start)), so its advantage, if any, is something it learned rather than something tuned on the test seeds.",
            "同一个研究问题，放到真实的规划器上。三个搜索在同一个规划问题上运行：目标计数贪心（便宜、易被误导）、h_FF 贪心（有信息量、不保证最优）、LM-cut A*（最优、谨慎）。每个搜索都能在任意一次扩展后暂停并恢复。控制器决定下一次扩展给谁，所有开销都从同一预算中支付：扩展 + c_meta · 评估 + c_switch · 切换。元控制器每 k 次扩展查看当前搜索的最佳 h 下降了多少；若已停滞且另一个搜索上次观察到的速率更高（未尝试过的视为有希望），就切换。轮转是对照组：它分散投入但不监控任何东西。成本感知控制器为每个试过的搜索估计它还需要的预算（最佳 h 除以迄今每单位预算去掉的 h），并与剩余预算和切换成本比较。学到先验的控制器从另外 30 个种子上学到的先验出发（每个搜索每单位自身 h(start) 所需的预算），所以它若有优势，也是学到的，而不是在测试种子上调出来的。",
          )}
        </p>
        <div className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
          <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
            {t("Domain", "领域")}
            <select className={selectClass} value={cfg.domain} onChange={(e) => setCfg((c) => ({ ...c, domain: e.target.value as LeagueInstanceConfig["domain"] }))} aria-label={t("Portfolio domain", "组合领域")}>
              <option value="blocks">{t("Blocks world (random towers)", "积木世界（随机塔）")}</option>
              <option value="gripper">{t("Two-handed robot (random rooms)", "双手机器人（随机房间）")}</option>
              <option value="road">{t("Road delivery, 6 places, 2 trucks", "道路配送，6 个地点、2 辆卡车")}</option>
            </select>
          </label>
          {cfg.domain === "blocks" && <Slider label={sizeLabel} value={cfg.blocks} min={4} max={7} onChange={(v) => setCfg((c) => ({ ...c, blocks: v }))} />}
          {cfg.domain === "gripper" && <Slider label={sizeLabel} value={cfg.balls} min={2} max={5} onChange={(v) => setCfg((c) => ({ ...c, balls: v }))} />}
          {cfg.domain === "road" && <Slider label={sizeLabel} value={cfg.packages} min={1} max={3} onChange={(v) => setCfg((c) => ({ ...c, packages: v }))} />}
          <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
            {t("Budget unit", "预算单位")}
            <select
              className={selectClass}
              value={params.unit ?? "expansions"}
              onChange={(e) => {
                const unit = e.target.value as BudgetUnit;
                // keep the overheads in proportion: one expansion of the cheap search is about one unit of work
                set(unit === "work" ? { unit, budget: 500, metaCost: 5, switchCost: 25 } : { unit, budget: 200, metaCost: 1, switchCost: 5 });
              }}
              aria-label={t("Budget unit", "预算单位")}
            >
              <option value="expansions">{t("expansions (each costs 1)", "扩展次数（每次计 1）")}</option>
              <option value="work">{t("work (passes over the action list)", "工作量（遍历动作列表的次数）")}</option>
            </select>
          </label>
          <Slider label={t("budget B (portfolio)", "预算 B（组合）")} value={params.budget} min={50} max={5000} step={50} onChange={(v) => set({ budget: v })} />
          <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
            {t("Fixed controller uses", "固定控制器使用")}
            <select className={selectClass} value={params.fixedMember} onChange={(e) => set({ fixedMember: e.target.value as MemberId })} aria-label={t("Fixed member", "固定成员")}>
              {MEMBERS.map((m) => (
                <option key={m} value={m}>
                  {memberName[m]}
                </option>
              ))}
            </select>
          </label>
          <Slider label={t("round-robin slice", "轮转时间片")} value={params.slice} min={1} max={100} onChange={(v) => set({ slice: v })} />
          <Slider label={t("meta every k (portfolio)", "每 k 次元评估（组合）")} value={params.metaEvery} min={1} max={50} onChange={(v) => set({ metaEvery: v })} />
          <Slider label={t("c_meta (portfolio)", "c_meta（组合）")} value={params.metaCost} min={0} max={10} onChange={(v) => set({ metaCost: v })} />
          <Slider label={t("c_switch (portfolio)", "c_switch（组合）")} value={params.switchCost} min={0} max={50} onChange={(v) => set({ switchCost: v })} />
          <Slider label={t("stagnation threshold", "停滞阈值")} value={params.stagnation} min={2} max={100} onChange={(v) => set({ stagnation: v })} />
        </div>
        <div className="border border-line bg-surface/70 p-3">
          <div className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</div>
          <label className="mt-1 flex flex-wrap items-center gap-2">
            <span>{t("Over 30 seeded instances, which controller solves the most, and on ties uses the least total work?", "在 30 个带种子的实例上，哪个控制器解出最多，平局时总开销最少？")}</span>
            <select className={selectClass} value={prediction} onChange={(e) => setPrediction(e.target.value as ControllerId)} aria-label={t("Portfolio prediction", "组合预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              {CONTROLLERS.map((c) => (
                <option key={c} value={c}>
                  {ctrlName[c]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className={buttonClass} onClick={run} disabled={running || !prediction}>
            {running ? t("Running…", "运行中…") : t("▶ Run 5 controllers on 30 seeds", "▶ 在 30 个种子上运行 5 个控制器")}
          </button>
          {running && (
            <button className={buttonClass} onClick={jobs.cancel}>
              {t("■ Stop", "■ 停止")}
            </button>
          )}
          {shown && (
            <>
              <button className={buttonClass} onClick={() => download(`portfolio-${shown.cfg.domain}.csv`, toCSV(csvRows()), "text/csv")}>
                {t("⤓ CSV", "⤓ CSV")}
              </button>
              <button
                className={buttonClass}
                onClick={() =>
                  lab.save(
                    `Meta-reasoning · heuristic portfolio · ${shown.cfg.domain}`,
                    { experiment: "heuristic-portfolio", cfg: shown.cfg, params: shown.params, seeds: SEEDS, prediction: shown.prediction },
                    shown.report.summary.map((s) => `${s.controller}: solved ${s.solved}/30, mean work ${s.meanTotalCommon === null ? "—" : round(s.meanTotalCommon, 1)}, overhead ${round(s.meanOverhead, 1)}`).join("; "),
                    csvRows(),
                  )
                }
              >
                {t("Save to notebook", "保存到笔记本")}
              </button>
            </>
          )}
        </div>
        {running && jobs.progress && (
          <p className="font-mono text-[11px] text-muted" aria-live="polite">
            {t(`${Math.floor(jobs.progress.done / 3)} of 30 seeds…`, `已完成 ${Math.floor(jobs.progress.done / 3)} / 30 个种子…`)}
          </p>
        )}
        {error && <p className="text-err">{error}</p>}
        {shown && (
          <div className="space-y-3" data-portfolio-result>
            {winner && (
              <p className={shown.prediction === winner ? "text-solution" : "text-warn"} data-portfolio-verdict>
                {t(
                  `Here ${ctrlName[winner]} came out ahead${shown.prediction === winner ? ", as you predicted" : `, not ${ctrlName[shown.prediction]} as you predicted`}. Before crediting monitoring, compare C with B: if round-robin does as well, the gain came from diversification, not from noticing anything. And compare E with D: they decide by the same estimates, so E's edge, if any, comes from its prior, learned on other seeds.`,
                  `这里 ${ctrlName[winner]} 领先${shown.prediction === winner ? "，与你的预测一致" : `，而不是你预测的 ${ctrlName[shown.prediction]}`}。在把功劳归于监控之前，先比较 C 和 B：如果轮转一样好，收益来自分散投入，而不是来自察觉到了什么。再比较 E 和 D：它们用同样的估计做决定，所以 E 若有优势，来自它在其他种子上学到的先验。`,
                )}
              </p>
            )}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Portfolio summary", "组合汇总")}>
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="px-2 py-1 font-normal">{t("controller", "控制器")}</th>
                    <th className="px-2 py-1 font-normal">{t("solved", "解出")}</th>
                    <th className="px-2 py-1 font-normal">{t(`mean budget spent (${shown.report.common} solved by all; ${shown.params.unit === "work" ? "work" : "expansions"})`, `平均预算花费（${shown.report.common} 个都解出；${shown.params.unit === "work" ? "工作量" : "扩展次数"}）`)}</th>
                    <th className="px-2 py-1 font-normal">{t("mean plan cost (same)", "平均规划代价（同上）")}</th>
                    <th className="px-2 py-1 font-normal">{t("mean overhead", "平均元开销")}</th>
                    <th className="px-2 py-1 font-normal">{t("mean switches", "平均切换")}</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.report.summary.map((s) => (
                    <tr key={s.controller} className={`border-b border-line/40 ${s.controller === winner ? "text-accent" : ""}`} data-portfolio-row={s.controller}>
                      <td className="px-2 py-0.5">{ctrlName[s.controller]}</td>
                      <td className="px-2 py-0.5">{s.solved} / 30</td>
                      <td className="px-2 py-0.5">{s.meanTotalCommon === null ? "—" : round(s.meanTotalCommon, 1)}</td>
                      <td className="px-2 py-0.5">{s.meanCostCommon === null ? "—" : round(s.meanCostCommon, 2)}</td>
                      <td className="px-2 py-0.5">{round(s.meanOverhead, 1)}</td>
                      <td className="px-2 py-0.5">{round(s.meanSwitches, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="font-mono text-[11px] text-muted" data-portfolio-alone>
              {t("Each search alone with the whole budget would solve: ", "每个搜索单独使用全部预算能解出：")}
              {MEMBERS.map((m) => `${memberName[m]} ${shown.report.memberAlone[m]}/30`).join(" · ")}
            </p>
            <p className="font-mono text-[11px] text-muted" data-portfolio-prior>
              {t(
                `E's prior, learned on seeds ${shown.report.trainSeeds[0]}–${shown.report.trainSeeds.at(-1)} (never the test seeds 1–30), in budget per unit of each search's own h(start): `,
                `E 的先验在种子 ${shown.report.trainSeeds[0]}–${shown.report.trainSeeds.at(-1)} 上学到（从不使用测试种子 1–30），单位是每单位自身 h(start) 所需的预算：`,
              )}
              {MEMBERS.map((m) => `${memberName[m]} ${round(shown.report.prior[m], 1)}`).join(" · ")}
            </p>
            {trace && (
              <div className="space-y-2 border-t border-line pt-2">
                <label className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted">
                  {t("Look inside one instance: seed", "查看单个实例：种子")}
                  <select className={selectClass} value={traceSeed} onChange={(e) => setTraceSeed(Number(e.target.value))} aria-label={t("Portfolio trace seed", "组合追踪种子")}>
                    {SEEDS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
                  {trace.map((r) => (
                    <div key={r.controller} className="border border-line p-2" data-portfolio-trace={r.controller}>
                      <div className="font-mono text-[11px] text-accent-2">{ctrlName[r.controller]}</div>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        <Metric label={t("solved", "解出")} value={r.solved ? t(`by ${memberName[r.solver!]}`, `由 ${memberName[r.solver!]}`) : t("no", "否")} tone={r.solved ? "accent" : "warn"} />
                        <Metric label={t("work", "开销")} value={r.total} />
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-muted">
                        {t("expansions given: ", "分配的扩展：")}
                        {MEMBERS.filter((m) => r.share[m] > 0)
                          .map((m) => `${memberName[m]} ${r.share[m]}`)
                          .join(" · ") || "0"}
                      </div>
                      {(r.controller === "meta" || r.controller === "cost" || r.controller === "learned") && (
                        <ol className="mt-1 max-h-40 overflow-auto font-mono text-[11px]" aria-label={r.controller === "meta" ? t("Meta-level decisions", "元层决策") : r.controller === "cost" ? t("Cost-aware decisions", "成本感知决策") : t("Learned-prior decisions", "学到先验的决策")}>
                          {r.events.map((e, i) => (
                            <li key={i} className={e.kind === "switch" ? "text-warn" : e.kind === "solved" ? "text-solution" : "text-muted"}>
                              @{Math.round(e.at)}{" "}
                              {e.kind === "switch"
                                ? t(`switch ${memberName[e.member]} → ${memberName[e.to!]} (${e.note})`, `切换 ${memberName[e.member]} → ${memberName[e.to!]}（${e.note}）`)
                                : e.kind === "solved"
                                  ? t(`solved by ${memberName[e.member]}`, `由 ${memberName[e.member]} 解出`)
                                  : t(`evaluate ${memberName[e.member]}: ${e.note}`, `评估 ${memberName[e.member]}：${e.note}`)}
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
            <p className="max-w-3xl text-xs text-muted">
              {t(
                "Exploratory sandbox, not a published method. Counted in expansions, an LM-cut expansion costs the same as a goal-count one; counted in work (each heuristic's real passes over the action list, a deterministic stand-in for time), LM-cut becomes far dearer, and the ranking can change. Try both units on the same seeds before trusting either. The meta-controller's progress measure compares heuristics on different scales by normalising each to its own starting value, which is a crude proxy.",
                "探索性沙盒，不是已发表的方法。按扩展次数计，一次 LM-cut 扩展和一次目标计数扩展代价相同；按工作量计（每个启发式真实遍历动作列表的次数，是时间的确定性替代），LM-cut 要贵得多，排名可能改变。在同样的种子上试两种单位，再决定相信哪一个。元控制器的进度度量通过把每个启发式按其初始值归一化来比较不同量纲，这是一个粗略的代理。",
              )}
            </p>
          </div>
        )}
        <PriorCvPanel cfg={cfg} params={params} />
      </div>
    </Panel>
  );
}
