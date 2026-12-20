"use client";
import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ErrorBar, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { explainIn } from "@/lib/i18n/explain";
import { useLab } from "@/hooks/useLab";
import { usePlayer } from "@/hooks/usePlayer";
import { generateMetaEnv, runMetaAgent, type AgentKind, type MetaAgentParams, type MetaEnv, type MetaEnvParams, type MetaRunResult, type BatchRow } from "@/lib/algorithms/metareasoning";
import { ci95, mean, round, toCSV } from "@/lib/statistics/stats";
import { download } from "@/lib/persistence/download";
import { SimControls, buttonClass } from "@/components/simulation/Controls";
import { Explanation, Panel, Slider } from "@/components/simulation/StatePanel";
import { takeReopen, useNotebook } from "@/store/notebook";
import { useEasterEggs } from "@/store/eastereggs";
import { useToast } from "@/store/toast";
import { SweepPanel, JobProgress } from "./SweepPanel";
import { useMetaJobs } from "@/hooks/useMetaJobs";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";

const AGENTS: AgentKind[] = ["fixed", "local", "meta"];
const AGENT_LABEL: Record<AgentKind, { en: string; zh: string }> = {
  fixed: { en: "A · Fixed strategy", zh: "A · 固定策略 (Fixed)" },
  local: { en: "B · Local adaptation", zh: "B · 局部适应 (Local)" },
  meta: { en: "C · Meta-reasoning", zh: "C · 元推理 (Meta)" },
};
const AGENT_DESC: Record<AgentKind, { en: string; zh: string }> = {
  fixed: { en: "Always expands the frontier cell the local signal ranks best. Never reconsiders.", zh: "始终扩展局部信号评分最高的前沿格子。从不重新考虑。" },
  local: { en: "Same signal, but after a dead end with no recent improvement it takes a few random expansions (reacts to immediate feedback only).", zh: "同样的信号，但在近期无改进且遇到死路后会随机扩展几步（只对即时反馈作出反应）。" },
  meta: { en: "Every k expansions pays a meta-evaluation cost, inspects stagnation, dead ends, remaining budget and alternative value, then may continue, switch heuristic, expand region, restart or reallocate effort.", zh: "每 k 次扩展支付一次元评估代价，检查停滞、死路、剩余预算与替代方案价值，然后可能继续、切换启发式、扩大区域、重启或重新分配精力。" },
};
const DECISION_ZH: Record<string, string> = {
  continue: "继续 (continue)",
  "switch-heuristic": "切换启发式 (switch heuristic)",
  "expand-region": "扩大区域 (expand region)",
  restart: "重启 (restart)",
  reallocate: "重新分配精力 (reallocate)",
};

interface Cfg {
  ep: MetaEnvParams;
  ap: MetaAgentParams;
  seed: number;
  nSeeds: number;
}
const DEFAULT: Cfg = {
  ep: { size: 24, wallDensity: 0.16, reliability: 0.5, globalInfo: 0.7, radius: 2 },
  ap: { budget: 200, metaFrequency: 10, metaCost: 1, switchCost: 5 },
  seed: 5,
  nSeeds: 30,
};

const PROMPTS: { key: "researchQuestion" | "hypothesis" | "observations" | "interpretation" | "alternatives" | "nextExperiment"; en: string; zh: string }[] = [
  { key: "hypothesis", en: "What hypothesis am I testing?", zh: "我在检验什么假设？" },
  { key: "researchQuestion", en: "What is the independent variable? What is the dependent variable?", zh: "自变量是什么？因变量是什么？" },
  { key: "alternatives", en: "What alternative explanations exist?", zh: "存在哪些替代解释？" },
  { key: "interpretation", en: "Is the improvement caused by meta-reasoning or by additional computation?", zh: "改进是由元推理引起的，还是由额外计算引起的？" },
  { key: "nextExperiment", en: "What evidence would falsify my hypothesis?", zh: "什么证据可以证伪我的假设？" },
];

export function MetaLab() {
  const { t, tb, lang } = useT();
  const lab = useLab("meta-reasoning");
  const trigger = useEasterEggs((s) => s.trigger);
  const addEntry = useNotebook((s) => s.add);
  const toast = useToast((s) => s.show);
  const [cfg, setCfg] = useState<Cfg>(DEFAULT);
  const [batch, setBatch] = useState<{ rows: BatchRow[]; cfg: Cfg } | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    const re = takeReopen<Cfg>("meta-reasoning");
    if (re) setCfg(re);
  }, []);

  const setEp = (k: keyof MetaEnvParams, v: number) => setCfg({ ...cfg, ep: { ...cfg.ep, [k]: v } });
  const setAp = (k: keyof MetaAgentParams, v: number) => setCfg({ ...cfg, ap: { ...cfg.ap, [k]: v } });

  const env = useMemo(() => generateMetaEnv(cfg.seed, cfg.ep), [cfg.seed, cfg.ep]);
  const runs = useMemo(() => Object.fromEntries(AGENTS.map((a) => [a, runMetaAgent(env, a, cfg.ap, cfg.ep.radius, true)])) as Record<AgentKind, MetaRunResult>, [env, cfg.ap, cfg.ep.radius]);
  const maxT = Math.max(...AGENTS.map((a) => runs[a].expansions));
  const player = usePlayer(maxT + 1, { initialSpeed: 20, resetKey: JSON.stringify(cfg) });
  const tNow = player.index;

  useEffect(() => {
    if (player.atEnd && runs.fixed.unproductive >= 30 && !runs.fixed.success) trigger("infinite-search");
  }, [player.atEnd, runs, trigger]);

  const jobs = useMetaJobs();
  const runBatchNow = async () => {
    const seeds = Array.from({ length: cfg.nSeeds }, (_, i) => i + 1);
    const snapshot = cfg;
    let rows: BatchRow[];
    try {
      const r = await jobs.run({ kind: "batch", seeds, ep: snapshot.ep, ap: snapshot.ap });
      if (r.kind !== "batch") return;
      rows = r.rows;
    } catch {
      return; // cancelled
    }
    setBatch({ rows, cfg: snapshot });
    lab.completeExperiment("batch");
    const sr = (a: AgentKind) => mean(rows.filter((r) => r.agent === a).map((r) => (r.success ? 1 : 0)));
    const mc = (a: AgentKind) => mean(rows.filter((r) => r.agent === a).map((r) => r.totalCost));
    if (sr("meta") <= sr("fixed") && mc("meta") > mc("fixed")) trigger("overthinking");
  };

  const summary = useMemo(() => {
    if (!batch) return null;
    return AGENTS.map((a) => {
      const rs = batch.rows.filter((r) => r.agent === a);
      const succ = rs.map((r) => (r.success ? 1 : 0));
      const q = rs.filter((r) => r.quality !== null).map((r) => r.quality!);
      return {
        agent: a,
        name: tb(AGENT_LABEL[a]).split(" · ")[0],
        n: rs.length,
        success: mean(succ),
        successCI: ci95(succ),
        cost: mean(rs.map((r) => r.totalCost)),
        costCI: ci95(rs.map((r) => r.totalCost)),
        expansions: mean(rs.map((r) => r.expansions)),
        unproductive: mean(rs.map((r) => r.unproductive)),
        switches: mean(rs.map((r) => r.switches)),
        overhead: mean(rs.map((r) => r.metaOverhead)),
        quality: q.length ? mean(q) : null,
      };
    });
  }, [batch, tb]);

  const paired = useMemo(() => {
    if (!batch) return null;
    const by = (a: AgentKind, s: number) => batch.rows.find((r) => r.agent === a && r.seed === s)!;
    const seeds = [...new Set(batch.rows.map((r) => r.seed))];
    let better = 0,
      worse = 0,
      tie = 0;
    for (const s of seeds) {
      const m = by("meta", s),
        f = by("fixed", s);
      const score = (r: BatchRow) => (r.success ? 0 : 1e6) + r.totalCost;
      if (score(m) < score(f)) better++;
      else if (score(m) > score(f)) worse++;
      else tie++;
    }
    const mis = batch.rows.filter((r) => r.agent === "fixed" && r.misleading).length;
    return { better, worse, tie, n: seeds.length, misleading: mis };
  }, [batch]);

  const exportCSV = () => {
    if (!batch) return;
    download(
      `meta-reasoning-batch-${batch.rows.length / 3}seeds.csv`,
      toCSV(batch.rows.map((r) => ({ ...r, quality: r.quality === null ? "" : round(r.quality, 4), ...flatCfg(batch.cfg) }))),
      "text/csv",
    );
    lab.completeExperiment("csv");
  };
  const saveBatch = () => {
    if (!batch || !summary) return;
    const id = addEntry({
      name: `Meta-reasoning batch · ${batch.rows.length / 3} seeds`,
      module: "meta-reasoning",
      configuration: batch.cfg,
      results: summary.map((s) => `${s.name}: success ${(s.success * 100).toFixed(0)}%, mean cost ${s.cost.toFixed(1)}, switches ${s.switches.toFixed(2)}, overhead ${s.overhead.toFixed(1)}`).join("\n"),
      resultRows: batch.rows.map((r) => ({ ...r, quality: r.quality === null ? "" : round(r.quality, 4) })),
      researchQuestion: notes.researchQuestion ?? "",
      hypothesis: notes.hypothesis ?? "",
      alternatives: notes.alternatives ?? "",
      interpretation: notes.interpretation ?? "",
      nextExperiment: notes.nextExperiment ?? "",
      observations: paired ? `Meta better than fixed on ${paired.better}/${paired.n} seeds, worse on ${paired.worse}, tied on ${paired.tie}.` : "",
    });
    lab.completeExperiment("batch-saved");
    toast(t("Saved to your experiment notebook.", "已保存到实验笔记本。"), `/notebook#${id}`);
  };

  const metaEvent = [...runs.meta.events].reverse().find((e) => e.at <= tNow);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Panel title={t("Environment (identical for all agents)", "环境（所有智能体相同）")}>
          <div className="space-y-2">
            <Slider label={t("seed", "种子")} value={cfg.seed} min={1} max={200} onChange={(v) => setCfg({ ...cfg, seed: v })} />
            <Slider label={t("signal reliability P(signal → true goal)", "信号可靠性 P(信号指向真目标)")} value={cfg.ep.reliability} min={0} max={1} step={0.05} onChange={(v) => setEp("reliability", v)} format={(v) => v.toFixed(2)} />
            <Slider label={t("global information availability", "全局信息可得概率")} value={cfg.ep.globalInfo} min={0} max={1} step={0.05} onChange={(v) => setEp("globalInfo", v)} format={(v) => v.toFixed(2)} />
            <Slider label={t("local observation radius", "局部观测半径")} value={cfg.ep.radius} min={0} max={5} onChange={(v) => setEp("radius", v)} />
            <Slider label={t("environment size (grid side)", "环境大小（网格边长）")} value={cfg.ep.size} min={12} max={32} step={4} onChange={(v) => setEp("size", v)} />
            <Slider label={t("wall density", "障碍密度")} value={cfg.ep.wallDensity} min={0} max={0.3} step={0.02} onChange={(v) => setEp("wallDensity", v)} format={(v) => v.toFixed(2)} />
          </div>
        </Panel>
        <Panel title={t("Computation", "计算资源")}>
          <div className="space-y-2">
            <Slider label={t("exploration budget (cost units)", "探索预算（代价单位）")} value={cfg.ap.budget} min={60} max={600} step={10} onChange={(v) => setAp("budget", v)} />
            <Slider label={t("meta-evaluation frequency k (every k expansions)", "元评估频率 k（每 k 次扩展）")} value={cfg.ap.metaFrequency} min={2} max={40} onChange={(v) => setAp("metaFrequency", v)} />
            <Slider label={t("cost per meta-evaluation", "每次元评估代价")} value={cfg.ap.metaCost} min={0} max={10} onChange={(v) => setAp("metaCost", v)} />
            <Slider label={t("switching cost", "切换代价")} value={cfg.ap.switchCost} min={0} max={60} step={2} onChange={(v) => setAp("switchCost", v)} />
            <p className="font-mono text-[11px] text-muted">{t("Every expansion costs 1. Meta-evaluations and switches are charged against the same budget.", "每次扩展代价为 1。元评估与切换从同一预算中扣除。")}</p>
          </div>
        </Panel>
      </div>

      <div className="font-mono text-[11px] text-muted">
        {t("This environment:", "本环境：")} {env.misleading ? <span className="text-warn">{t("local signal is MISLEADING (points to the dead-end pocket)", "局部信号具有误导性（指向死路口袋）")}</span> : <span className="text-solution">{t("local signal is reliable", "局部信号可靠")}</span>} · {env.globalAvailable ? t("coarse global region available", "可获得粗略全局区域") : t("no global information", "无全局信息")} · {t("optimal path length", "最优路径长度")} {env.optimalLength}
      </div>

      <SimControls player={player} onSave={() => lab.save(`Meta-reasoning · seed ${cfg.seed}`, cfg, AGENTS.map((a) => `${tb(AGENT_LABEL[a])}: ${runs[a].success ? "success" : "fail"}, cost ${runs[a].totalCost}`).join("; "), AGENTS.map((a) => ({ agent: a, success: runs[a].success, totalCost: runs[a].totalCost, switches: runs[a].switches, unproductive: runs[a].unproductive })))} onExport={() => lab.exportJSON("single-run", { cfg, results: AGENTS.map((a) => ({ ...runs[a], frames: undefined })) })} />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {AGENTS.map((a) => (
          <AgentGrid key={a} env={env} run={runs[a]} t={tNow} label={tb(AGENT_LABEL[a])} radius={cfg.ep.radius} />
        ))}
      </div>
      <div className="flex flex-wrap gap-3 font-mono text-[10px] text-muted">
        <span className="text-solution">★ {t("hidden goal", "隐藏目标")}</span>
        <span className="text-warn">◇ {t("decoy inside a dead-end pocket", "死路口袋中的诱饵")}</span>
        <span className="text-explored">■ {t("expanded", "已扩展")}</span>
        <span className="text-current">● {t("current + local attention radius", "当前 + 局部注意半径")}</span>
        <span className="text-frontier">▢ {t("global attention: coarse goal region (if available)", "全局注意：粗略目标区域（若可得）")}</span>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Panel title={t("Object level vs meta level (agent C)", "对象层 vs 元层（智能体 C）")}>
          <div className="space-y-2 font-mono text-[12px]">
            <div>
              <div className="text-muted">{t("Object-level reasoning: What should I do next?", "对象层推理：我下一步该做什么？")}</div>
              <div>{t(`Expand the frontier cell ranked best by the current strategy.`, `扩展当前策略评分最高的前沿格子。`)}</div>
            </div>
            <div>
              <div className="text-muted">{t("Meta-level reasoning: Should I continue reasoning this way?", "元层推理：我应该继续这样推理吗？")}</div>
              {metaEvent ? (
                <>
                  <div className="text-accent">
                    t={metaEvent.at}: {lang === "zh" ? DECISION_ZH[metaEvent.decision] : metaEvent.decision}
                  </div>
                  <div>{explainIn(lang, metaEvent.reason)}</div>
                  <div className="text-muted">
                    stagnation={metaEvent.features.stagnation} · deadEnds={metaEvent.features.deadEnds} · remaining={metaEvent.features.remaining} · altValue={metaEvent.features.altValue}
                  </div>
                </>
              ) : (
                <div className="text-muted">{t("No meta-evaluation yet.", "尚无元评估。")}</div>
              )}
            </div>
            <div className="text-muted">
              {t("meta-evaluations so far", "已进行元评估")}: {runs.meta.events.filter((e) => e.at <= tNow).length} · {t("switches", "切换")}: {runs.meta.events.filter((e) => e.at <= tNow && e.decision !== "continue").length}
            </div>
          </div>
        </Panel>
        <Panel title={t("Agent definitions", "智能体定义")}>
          <ul className="space-y-1.5 text-[12.5px]">
            {AGENTS.map((a) => (
              <li key={a}>
                <span className="font-mono text-accent">{tb(AGENT_LABEL[a])}</span> — {tb(AGENT_DESC[a])}
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <h3 className="font-mono text-xs uppercase tracking-widest text-muted">{t("Batch experiment · reproducible seeds", "批量实验 · 可复现种子")}</h3>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-56">
          <Slider label={t("number of seeds", "种子数量")} value={cfg.nSeeds} min={30} max={200} step={10} onChange={(v) => setCfg({ ...cfg, nSeeds: v })} />
        </div>
        <button className={buttonClass} onClick={runBatchNow} disabled={jobs.busy}>
          ▶ {t(`Run seeds 1–${cfg.nSeeds} for all three agents`, `对三个智能体运行种子 1–${cfg.nSeeds}`)}
        </button>
        <JobProgress jobs={jobs} kinds={["batch"]} />
        <button className={buttonClass} onClick={exportCSV} disabled={!batch}>
          ⤓ CSV
        </button>
        <button className={buttonClass} onClick={saveBatch} disabled={!batch}>
          ✎ {t("Save batch + notes to notebook", "保存批量结果与笔记到笔记本")}
        </button>
      </div>
      {batch && summary && (
        <>
          {JSON.stringify(batch.cfg) !== JSON.stringify(cfg) && <p className="font-mono text-[11px] text-warn">{t("Parameters changed since this batch ran. Run it again to update.", "参数在运行后已更改。请重新运行以更新。")}</p>}
          <div className="overflow-x-auto">
            <table className="w-full font-mono text-[12px]">
              <thead>
                <tr className="text-left text-muted">
                  <th className="py-1 pr-3">{t("agent", "智能体")}</th>
                  <th className="pr-3">{t("success rate ± 95% CI", "成功率 ± 95% CI")}</th>
                  <th className="pr-3">{t("total cost ± 95% CI", "总代价 ± 95% CI")}</th>
                  <th className="pr-3">{t("expansions", "扩展数")}</th>
                  <th className="pr-3">{t("in dead-end pocket", "在死路口袋中")}</th>
                  <th className="pr-3">{t("switches", "切换次数")}</th>
                  <th className="pr-3">{t("meta overhead", "元推理开销")}</th>
                  <th>{t("solution quality", "解质量")}</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((s) => (
                  <tr key={s.agent} className="border-t border-line">
                    <td className="py-1 pr-3">{tb(AGENT_LABEL[s.agent])}</td>
                    <td className="pr-3">
                      {(s.success * 100).toFixed(1)}% ± {(s.successCI * 100).toFixed(1)}
                    </td>
                    <td className="pr-3">
                      {s.cost.toFixed(1)} ± {s.costCI.toFixed(1)}
                    </td>
                    <td className="pr-3">{s.expansions.toFixed(1)}</td>
                    <td className="pr-3">{s.unproductive.toFixed(1)}</td>
                    <td className="pr-3">{s.switches.toFixed(2)}</td>
                    <td className="pr-3">{s.overhead.toFixed(1)}</td>
                    <td>{s.quality === null ? "—" : s.quality.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted">{t("Means over seeds. Total cost = expansions + meta-evaluation overhead + switching overhead. Solution quality = optimal path length ÷ found path length, averaged over successful runs only. Failed runs use the whole budget.", "对种子取平均。总代价 = 扩展数 + 元评估开销 + 切换开销。解质量 = 最优路径长度 ÷ 找到的路径长度，仅对成功运行取平均。失败的运行耗尽全部预算。")}</p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <ChartBox title={t("Success rate (95% CI)", "成功率（95% CI）")} data={summary.map((s) => ({ name: s.name, v: round(s.success * 100, 1), e: round(s.successCI * 100, 1) }))} unit="%" />
            <ChartBox title={t("Mean total cost (95% CI)", "平均总代价（95% CI）")} data={summary.map((s) => ({ name: s.name, v: round(s.cost, 1), e: round(s.costCI, 1) }))} />
          </div>
          {paired && (
            <Explanation
              text={t(
                `Paired comparison on identical seeds (success first, then lower cost): meta-reasoning beat the fixed strategy on ${paired.better}/${paired.n} environments, was worse on ${paired.worse}, and tied on ${paired.tie}. The local signal was misleading in ${paired.misleading} of the ${paired.n} environments. Check whether meta-reasoning helps mainly when the signal is misleading, and whether it costs extra when it is not.`,
                `在相同种子上的配对比较（先比成功，再比代价）：元推理在 ${paired.better}/${paired.n} 个环境中优于固定策略，${paired.worse} 个更差，${paired.tie} 个持平。局部信号在 ${paired.n} 个环境中有 ${paired.misleading} 个具有误导性。检查元推理是否主要在信号误导时有帮助，以及在信号可靠时是否带来额外代价。`,
              )}
            />
          )}
        </>
      )}

      <SweepPanel ep={cfg.ep} ap={cfg.ap} nSeeds={cfg.nSeeds} jobs={jobs} onDone={() => lab.completeExperiment("sweep")} />

      <Panel title={t("Research notebook prompts", "研究笔记提示")}>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {PROMPTS.map((p) => (
            <label key={p.key} className="flex flex-col gap-1 text-xs">
              <span className="font-mono text-muted">{lang === "zh" ? `${p.zh}（${p.en}）` : p.en}</span>
              <textarea className="min-h-16 border border-line bg-bg p-2 font-mono text-[12px] text-fg" value={notes[p.key] ?? ""} onChange={(e) => setNotes({ ...notes, [p.key]: e.target.value })} />
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">{t("These notes are stored with the batch when you save it to the notebook.", "保存批量结果到笔记本时，这些笔记会一并保存。")}</p>
      </Panel>
    </div>
  );
}

function flatCfg(c: Cfg) {
  return { reliability: c.ep.reliability, globalInfo: c.ep.globalInfo, radius: c.ep.radius, size: c.ep.size, wallDensity: c.ep.wallDensity, budget: c.ap.budget, metaFrequency: c.ap.metaFrequency, metaCost: c.ap.metaCost, switchCost: c.ap.switchCost };
}

function ChartBox({ title, data, unit }: { title: string; data: { name: string; v: number; e: number }[]; unit?: string }) {
  const { t } = useT();
  return (
    <div className="border border-line bg-surface p-2">
      <div className="mb-1 font-mono text-[10px] uppercase tracking-widest text-muted">{title}</div>
      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -10 }} title={title} desc={t("One bar per agent with its error bar." + CHART_KEYS.en, "每个智能体一根条及其误差线。" + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="name" stroke="var(--muted)" fontSize={11} />
            <YAxis stroke="var(--muted)" fontSize={11} unit={unit} />
            <Tooltip {...tooltipStyle} />
            <Bar dataKey="v" fill="var(--accent)" fillOpacity={0.7} isAnimationActive={false}>
              <ErrorBar dataKey="e" stroke="var(--text)" width={6} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function AgentGrid({ env, run, t, label, radius }: { env: MetaEnv; run: MetaRunResult; t: number; label: string; radius: number }) {
  const { t: tr } = useT();
  const frame = useMemo(() => {
    let f = run.frames[0];
    for (const x of run.frames) {
      if (x.t <= t) f = x;
      else break;
    }
    return f;
  }, [run, t]);
  const expanded = useMemo(() => new Set(frame?.expanded ?? []), [frame]);
  const finished = t >= run.expansions;
  const path = new Set(finished ? run.path : []);
  const n = env.size,
    cs = 10;
  const cur = frame?.current.split(",").map(Number) ?? env.start;
  const regionSize = Math.ceil(n / 3);
  const gr = Math.floor(env.goalRegionCenter[0] / regionSize),
    gc = Math.floor(env.goalRegionCenter[1] / regionSize);
  const pct = (frame?.costUsed ?? 0) / Math.max(1, run.totalCost);
  return (
    <div className="border border-line bg-surface p-2">
      <div className="mb-1 flex justify-between font-mono text-[11px]">
        <span className="text-accent">{label}</span>
        <span className={finished ? (run.success ? "text-solution" : "text-err") : "text-muted"}>{finished ? (run.success ? tr("goal found", "找到目标") : tr("budget exhausted", "预算耗尽")) : frame?.strategy}</span>
      </div>
      <svg viewBox={`0 0 ${n * cs} ${n * cs}`} className="w-full" role="img" aria-label={label}>
        {env.walls.map((row, r) =>
          row.map((w, c) => {
            const k = `${r},${c}`;
            return <rect key={k} x={c * cs} y={r * cs} width={cs} height={cs} fill={w ? "var(--muted)" : path.has(k) ? "var(--solution)" : expanded.has(k) ? "var(--explored)" : env.pocket.has(k) ? "var(--warning)" : "var(--bg)"} fillOpacity={w ? 0.55 : path.has(k) ? 0.9 : expanded.has(k) ? 0.75 : env.pocket.has(k) ? 0.12 : 1} />;
          }),
        )}
        {env.globalAvailable && <rect x={gc * regionSize * cs} y={gr * regionSize * cs} width={regionSize * cs} height={regionSize * cs} fill="none" stroke="var(--frontier)" strokeDasharray="3 3" strokeWidth={1} />}
        <circle cx={cur[1] * cs + cs / 2} cy={cur[0] * cs + cs / 2} r={(radius + 0.5) * cs} fill="var(--current)" fillOpacity={0.08} stroke="var(--current)" strokeOpacity={0.4} strokeWidth={0.6} />
        <text x={env.decoy[1] * cs + cs / 2} y={env.decoy[0] * cs + cs - 1.5} textAnchor="middle" fontSize={9} fill="var(--warning)">
          ◇
        </text>
        <text x={env.goal[1] * cs + cs / 2} y={env.goal[0] * cs + cs - 1} textAnchor="middle" fontSize={10} fill="var(--solution)">
          ★
        </text>
        <rect x={env.start[1] * cs + 2} y={env.start[0] * cs + 2} width={cs - 4} height={cs - 4} fill="none" stroke="var(--text)" strokeWidth={1} />
        <circle cx={cur[1] * cs + cs / 2} cy={cur[0] * cs + cs / 2} r={cs / 2.6} fill="var(--current)" />
      </svg>
      <div className="mt-1 h-1 w-full bg-bg">
        <div className="h-1 bg-accent" style={{ width: `${Math.min(100, pct * 100)}%` }} />
      </div>
      <div className="mt-1 grid grid-cols-2 gap-x-2 font-mono text-[10.5px] text-muted">
        <span>
          {tr("expansions", "扩展")}: <span className="text-fg">{Math.min(t, run.expansions)}</span>/{run.expansions}
        </span>
        <span>
          {tr("total cost", "总代价")}: <span className="text-fg">{run.totalCost}</span>
        </span>
        <span>
          {tr("meta overhead", "元开销")}: <span className="text-fg">{run.metaOverhead}</span>
        </span>
        <span>
          {tr("switches", "切换")}: <span className="text-fg">{run.switches}</span> (+{run.switchOverhead})
        </span>
        <span>
          {tr("in pocket", "在口袋中")}: <span className="text-fg">{run.unproductive}</span>
        </span>
        <span>
          {tr("quality", "质量")}: <span className="text-fg">{run.quality === null ? "—" : run.quality.toFixed(2)}</span>
        </span>
      </div>
    </div>
  );
}
