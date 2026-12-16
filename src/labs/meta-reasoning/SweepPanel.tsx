"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { runSweep, SWEEP_VALUES, type AgentKind, type MetaAgentParams, type MetaEnvParams, type SweepParam, type SweepPoint } from "@/lib/algorithms/metareasoning";
import { round, toCSV } from "@/lib/statistics/stats";
import { download } from "@/lib/persistence/download";
import { buttonClass, selectClass } from "@/components/simulation/Controls";
import { Explanation, Panel } from "@/components/simulation/StatePanel";
import { useNotebook } from "@/store/notebook";
import { useToast } from "@/store/toast";

const PARAM_LABEL: Record<SweepParam, { en: string; zh: string }> = {
  reliability: { en: "signal reliability", zh: "信号可靠性 (signal reliability)" },
  globalInfo: { en: "global information availability", zh: "全局信息可得性 (global info)" },
  radius: { en: "local observation radius", zh: "局部观察半径 (observation radius)" },
  budget: { en: "exploration budget", zh: "探索预算 (budget)" },
  metaFrequency: { en: "meta-evaluation interval k", zh: "元评估间隔 k (meta frequency)" },
  metaCost: { en: "meta-evaluation cost", zh: "元评估代价 (meta cost)" },
  switchCost: { en: "switching cost", zh: "切换代价 (switching cost)" },
};
const COLORS: Record<AgentKind, string> = { fixed: "var(--current)", local: "var(--frontier)", meta: "var(--accent)" };
const NAMES: Record<AgentKind, string> = { fixed: "A fixed", local: "B local", meta: "C meta" };

/**
 * One-factor sweep: the chosen parameter takes several values; everything else stays at the current settings,
 * and every value runs on the same seeds.
 */
export function SweepPanel({ ep, ap, nSeeds, onDone }: { ep: MetaEnvParams; ap: MetaAgentParams; nSeeds: number; onDone?: () => void }) {
  const { t, tb } = useT();
  const addEntry = useNotebook((s) => s.add);
  const toast = useToast((s) => s.show);
  const [param, setParam] = useState<SweepParam>("metaCost");
  const [result, setResult] = useState<{ param: SweepParam; points: SweepPoint[]; ep: MetaEnvParams; ap: MetaAgentParams; nSeeds: number } | null>(null);

  const run = () => {
    const seeds = Array.from({ length: nSeeds }, (_, i) => i + 1);
    setResult({ param, points: runSweep(param, SWEEP_VALUES[param], seeds, ep, ap), ep, ap, nSeeds });
    onDone?.();
  };

  const chart = useMemo(() => {
    if (!result) return null;
    return SWEEP_VALUES[result.param].map((value) => {
      const row: Record<string, number> = { value };
      for (const p of result.points.filter((x) => x.value === value)) {
        row[`${p.agent}-success`] = round(p.successRate * 100, 1);
        row[`${p.agent}-cost`] = round(p.meanCost, 1);
      }
      return row;
    });
  }, [result]);

  const reading = useMemo(() => {
    if (!result) return null;
    const vals = SWEEP_VALUES[result.param];
    const at = (agent: AgentKind, v: number) => result.points.find((p) => p.agent === agent && p.value === v)!;
    const metaWins = vals.filter((v) => at("meta", v).successRate > at("fixed", v).successRate || (at("meta", v).successRate === at("fixed", v).successRate && at("meta", v).meanCost < at("fixed", v).meanCost));
    return { metaWins, total: vals.length };
  }, [result]);

  const rows = () => result!.points.map((p) => ({ parameter: result!.param, value: p.value, agent: p.agent, seeds: p.n, successRate: round(p.successRate, 4), meanCost: round(p.meanCost, 2), meanMetaOverhead: round(p.meanOverhead, 2) }));
  const exportCSV = () => result && download(`meta-reasoning-sweep-${result.param}.csv`, toCSV(rows()), "text/csv");
  const save = () => {
    if (!result || !reading) return;
    const id = addEntry({
      name: `Meta-reasoning sweep · ${result.param}`,
      module: "meta-reasoning",
      configuration: { ep: result.ep, ap: result.ap, seed: 1, nSeeds: result.nSeeds },
      results: `Swept ${result.param} over ${SWEEP_VALUES[result.param].join(", ")} on seeds 1–${result.nSeeds}. Meta-reasoning beat the fixed strategy (success, then cost) at ${reading.metaWins.length}/${reading.total} values.`,
      resultRows: rows(),
      researchQuestion: `How does ${PARAM_LABEL[result.param].en} change the value of meta-reasoning?`,
    });
    toast(t("Saved to your experiment notebook.", "已保存到实验笔记本。"), `/notebook#${id}`);
  };

  return (
    <Panel title={t("Parameter sweep · one factor at a time", "参数扫描 · 一次一个因素")}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
          {t("independent variable", "自变量")}
          <select className={selectClass} value={param} onChange={(e) => setParam(e.target.value as SweepParam)} aria-label={t("Sweep parameter", "扫描参数")}>
            {(Object.keys(PARAM_LABEL) as SweepParam[]).map((k) => (
              <option key={k} value={k}>
                {tb(PARAM_LABEL[k])}
              </option>
            ))}
          </select>
        </label>
        <span className="font-mono text-[11px] text-muted">
          {t("values", "取值")}: {SWEEP_VALUES[param].join(", ")} · {t(`seeds 1–${nSeeds}`, `种子 1–${nSeeds}`)} · {t(`${SWEEP_VALUES[param].length * nSeeds * 3} runs`, `共 ${SWEEP_VALUES[param].length * nSeeds * 3} 次运行`)}
        </span>
        <button className={buttonClass} onClick={run}>
          ▶ {t("Run sweep", "运行扫描")}
        </button>
        <button className={buttonClass} onClick={exportCSV} disabled={!result}>
          ⤓ CSV
        </button>
        <button className={buttonClass} onClick={save} disabled={!result}>
          ✎ {t("Save sweep to notebook", "保存扫描到笔记本")}
        </button>
      </div>
      {result && chart && reading && (
        <>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {(["success", "cost"] as const).map((m) => (
              <div key={m} className="border border-line bg-bg/40 p-2">
                <div className="mb-1 font-mono text-[10px] uppercase tracking-widest text-muted">
                  {m === "success" ? t("Success rate (%)", "成功率（%）") : t("Mean total cost (expansions + overhead)", "平均总代价（扩展 + 开销）")} · {tb(PARAM_LABEL[result.param])}
                </div>
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chart} margin={{ top: 8, right: 12, bottom: 0, left: -10 }}>
                      <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                      <XAxis dataKey="value" stroke="var(--muted)" fontSize={11} />
                      <YAxis stroke="var(--muted)" fontSize={11} />
                      <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", fontSize: 12 }} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      {(["fixed", "local", "meta"] as AgentKind[]).map((a) => (
                        <Line key={a} type="monotone" dataKey={`${a}-${m}`} name={NAMES[a]} stroke={COLORS[a]} strokeWidth={a === "meta" ? 2 : 1.5} dot={{ r: 2.5 }} isAnimationActive={false} />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ))}
          </div>
          <Explanation
            text={t(
              `Meta-reasoning beat the fixed strategy (higher success, or equal success at lower cost) at ${reading.metaWins.length} of ${reading.total} values${reading.metaWins.length ? ` (${reading.metaWins.join(", ")})` : ""}. Each point averages ${result.nSeeds} identical seeds, so treat small gaps as noise. A sweep shows how the comparison depends on one assumption; it does not show that meta-reasoning is better in general.`,
              `元推理在 ${reading.total} 个取值中的 ${reading.metaWins.length} 个上优于固定策略（成功率更高，或成功率相同而代价更低）${reading.metaWins.length ? `（${reading.metaWins.join("、")}）` : ""}。每个点是 ${result.nSeeds} 个相同种子的平均，小差距应视为噪声。扫描显示比较结果如何依赖于一个假设，并不证明元推理普遍更好。`,
            )}
          />
        </>
      )}
    </Panel>
  );
}
