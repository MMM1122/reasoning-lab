"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { SWEEP_VALUES, GENERATOR_PARAMS, type Sweep2Cell, type AgentKind, type MetaAgentParams, type MetaEnvParams, type SweepParam, type SweepPoint } from "@/lib/algorithms/metareasoning";
import { round, toCSV } from "@/lib/statistics/stats";
import { download } from "@/lib/persistence/download";
import { btnActive, buttonClass, selectClass } from "@/components/simulation/Controls";
import { Explanation, Panel } from "@/components/simulation/StatePanel";
import { useNotebook } from "@/store/notebook";
import { useToast } from "@/store/toast";
import type { useMetaJobs } from "@/hooks/useMetaJobs";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";

type Jobs = ReturnType<typeof useMetaJobs>;

/** Progress of a running batch or sweep, with a cancel button. Renders nothing when idle. */
export function JobProgress({ jobs, kinds }: { jobs: Jobs; kinds: string[] }) {
  const { t } = useT();
  if (!jobs.progress || !jobs.running || !kinds.includes(jobs.running)) return null;
  const { done, total } = jobs.progress;
  return (
    <span className="flex items-center gap-2 font-mono text-[11px] text-muted" role="status">
      <span className="inline-block h-1.5 w-24 border border-line">
        <span className="block h-full bg-accent" style={{ width: `${Math.round((done / Math.max(1, total)) * 100)}%` }} />
      </span>
      {t(`running in the background: ${done}/${total} runs`, `后台运行中：${done}/${total} 次`)}
      <button className={buttonClass} onClick={jobs.cancel}>
        {t("Cancel", "取消")}
      </button>
    </span>
  );
}

const PARAM_LABEL: Record<SweepParam, { en: string; zh: string }> = {
  reliability: { en: "signal reliability", zh: "信号可靠性 (signal reliability)" },
  globalInfo: { en: "global information availability", zh: "全局信息可得性 (global info)" },
  radius: { en: "local observation radius", zh: "局部观察半径 (observation radius)" },
  size: { en: "environment size (grid side)", zh: "环境大小 (grid size)" },
  wallDensity: { en: "wall density", zh: "障碍密度 (wall density)" },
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
export function SweepPanel({ ep, ap, nSeeds, jobs, onDone }: { ep: MetaEnvParams; ap: MetaAgentParams; nSeeds: number; jobs: Jobs; onDone?: () => void }) {
  const { t, tb } = useT();
  const addEntry = useNotebook((s) => s.add);
  const toast = useToast((s) => s.show);
  const [param, setParam] = useState<SweepParam>("metaCost");
  const [mode, setMode] = useState<"one" | "two">("one");
  const [param2, setParam2] = useState<SweepParam>("reliability");
  const [grid, setGrid] = useState<{ a: SweepParam; b: SweepParam; cells: Sweep2Cell[]; nSeeds: number } | null>(null);
  const [result, setResult] = useState<{ param: SweepParam; points: SweepPoint[]; ep: MetaEnvParams; ap: MetaAgentParams; nSeeds: number } | null>(null);

  const run = async () => {
    const seeds = Array.from({ length: nSeeds }, (_, i) => i + 1);
    try {
      if (mode === "two") {
        if (param2 === param) return;
        const r = await jobs.run({ kind: "sweep2", paramA: param2, valuesA: SWEEP_VALUES[param2], paramB: param, valuesB: SWEEP_VALUES[param], seeds, ep, ap });
        if (r.kind === "sweep2") setGrid({ a: param2, b: param, cells: r.cells, nSeeds });
        onDone?.();
        return;
      }
      const r = await jobs.run({ kind: "sweep", param, values: SWEEP_VALUES[param], seeds, ep, ap });
      if (r.kind === "sweep") setResult({ param, points: r.points, ep, ap, nSeeds });
      onDone?.();
    } catch {
      // cancelled
    }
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
  const exportGridCSV = () =>
    grid &&
    download(
      `meta-reasoning-sweep-${grid.a}-x-${grid.b}.csv`,
      toCSV(grid.cells.flatMap((c) => c.points.map((p) => ({ [grid.a]: c.a, [grid.b]: c.b, agent: p.agent, seeds: p.n, successRate: round(p.successRate, 4), meanCost: round(p.meanCost, 2), meanMetaOverhead: round(p.meanOverhead, 2) })))),
      "text/csv",
    );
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
    <Panel title={t("Parameter sweep · same seeds for every setting", "参数扫描 · 每个设置使用相同种子")}>
      <div className="mb-2 flex flex-wrap gap-2">
        <button className={mode === "one" ? btnActive : buttonClass} onClick={() => setMode("one")}>
          {t("One factor (lines)", "单因素（折线）")}
        </button>
        <button className={mode === "two" ? btnActive : buttonClass} onClick={() => setMode("two")}>
          {t("Two factors (heatmap)", "双因素（热图）")}
        </button>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        {mode === "two" && (
          <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
            {t("rows", "行")}
            <select className={selectClass} value={param2} onChange={(e) => setParam2(e.target.value as SweepParam)} aria-label={t("Second sweep parameter", "第二个扫描参数")}>
              {(Object.keys(PARAM_LABEL) as SweepParam[]).map((k) => (
                <option key={k} value={k}>
                  {tb(PARAM_LABEL[k])}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
          {mode === "two" ? t("columns", "列") : t("independent variable", "自变量")}
          <select className={selectClass} value={param} onChange={(e) => setParam(e.target.value as SweepParam)} aria-label={t("Sweep parameter", "扫描参数")}>
            {(Object.keys(PARAM_LABEL) as SweepParam[]).map((k) => (
              <option key={k} value={k}>
                {tb(PARAM_LABEL[k])}
              </option>
            ))}
          </select>
        </label>
        <span className="font-mono text-[11px] text-muted">
          {mode === "one" ? `${t("values", "取值")}: ${SWEEP_VALUES[param].join(", ")} · ` : ""}
          {t(`seeds 1–${nSeeds}`, `种子 1–${nSeeds}`)} · {t(`${(mode === "two" ? SWEEP_VALUES[param2].length : 1) * SWEEP_VALUES[param].length * nSeeds * 3} runs`, `共 ${(mode === "two" ? SWEEP_VALUES[param2].length : 1) * SWEEP_VALUES[param].length * nSeeds * 3} 次运行`)}
          {mode === "two" && param2 === param && <span className="ml-2 text-warn">{t("choose two different parameters", "请选择两个不同的参数")}</span>}
        </span>
        <button className={buttonClass} onClick={run} disabled={jobs.busy}>
          ▶ {t("Run sweep", "运行扫描")}
        </button>
        <JobProgress jobs={jobs} kinds={["sweep", "sweep2"]} />
        {mode === "one" && (
          <button className={buttonClass} onClick={exportCSV} disabled={!result}>
            ⤓ CSV
          </button>
        )}
        {mode === "two" && (
          <button className={buttonClass} onClick={exportGridCSV} disabled={!grid}>
            ⤓ CSV
          </button>
        )}
        <button className={buttonClass} onClick={save} disabled={!result} hidden={mode === "two"}>
          ✎ {t("Save sweep to notebook", "保存扫描到笔记本")}
        </button>
      </div>
      {(GENERATOR_PARAMS.includes(param) || (mode === "two" && GENERATOR_PARAMS.includes(param2))) && (
        <p className="mt-2 max-w-3xl font-mono text-[11px] text-warn">
          {t("This parameter changes the generated worlds themselves: seed 7 at size 12 is a different maze from seed 7 at size 24. Within each value, all three agents still face identical worlds, so comparisons between agents stay fair; comparisons across values mix the parameter with new random layouts. The exploration budget is not scaled with size.", "该参数会改变生成的世界本身：大小 12 时的种子 7 与大小 24 时的种子 7 是不同的迷宫。在每个取值内，三个智能体仍面对完全相同的世界，所以智能体之间的比较依然公平；跨取值的比较则混合了参数本身与新的随机布局。探索预算不会随大小缩放。")}
        </p>
      )}
      {mode === "two" && grid && <Heatmaps grid={grid} />}
      {mode === "one" && result && chart && reading && (
        <>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {(["success", "cost"] as const).map((m) => (
              <div key={m} className="border border-line bg-bg/40 p-2">
                <div className="mb-1 font-mono text-[10px] uppercase tracking-widest text-muted">
                  {m === "success" ? t("Success rate (%)", "成功率（%）") : t("Mean total cost (expansions + overhead)", "平均总代价（扩展 + 开销）")} · {tb(PARAM_LABEL[result.param])}
                </div>
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chart} margin={{ top: 8, right: 12, bottom: 0, left: -10 }} title={t("Sweep results", "扫描结果")} desc={t("One line per agent across the swept parameter values." + CHART_KEYS.en, "在扫描的参数取值上每个智能体一条线。" + CHART_KEYS.zh)}>
                      <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                      <XAxis dataKey="value" stroke="var(--muted)" fontSize={11} />
                      <YAxis stroke="var(--muted)" fontSize={11} />
                      <Tooltip {...tooltipStyle} />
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

/** Two heatmaps of meta − fixed: success-rate gap and mean-cost gap. Green favours meta-reasoning, red favours the fixed strategy. */
function Heatmaps({ grid }: { grid: { a: SweepParam; b: SweepParam; cells: Sweep2Cell[]; nSeeds: number } }) {
  const { t, tb } = useT();
  const rowsV = SWEEP_VALUES[grid.a];
  const colsV = SWEEP_VALUES[grid.b];
  const maxCost = Math.max(1, ...grid.cells.map((c) => Math.abs(c.costGap)));
  const maxSucc = Math.max(0.01, ...grid.cells.map((c) => Math.abs(c.successGap)));
  const signed = (x: number) => (x > 0 ? `+${x}` : `${x === 0 ? 0 : x}`);
  const cell = (a: number, b: number) => grid.cells.find((c) => c.a === a && c.b === b)!;
  const shade = (good: number) => {
    const pct = Math.round(Math.min(1, Math.abs(good)) * 70);
    return good >= 0 ? `color-mix(in srgb, var(--accent) ${pct}%, transparent)` : `color-mix(in srgb, var(--error) ${pct}%, transparent)`;
  };
  const metaBetter = grid.cells.filter((c) => c.successGap > 0 || (c.successGap === 0 && c.costGap < 0)).length;
  const panels = [
    { title: t("Success rate: meta − fixed (percentage points)", "成功率：元推理 − 固定（百分点）"), good: (c: Sweep2Cell) => c.successGap / maxSucc, fmt: (c: Sweep2Cell) => signed(Math.round(c.successGap * 100)) },
    { title: t("Mean total cost: meta − fixed (lower is better for meta)", "平均总代价：元推理 − 固定（越低对元推理越有利）"), good: (c: Sweep2Cell) => -c.costGap / maxCost, fmt: (c: Sweep2Cell) => signed(Math.round(c.costGap)) },
  ];
  return (
    <div className="mt-3 space-y-3">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {panels.map((p) => (
          <div key={p.title} className="overflow-x-auto border border-line bg-bg/40 p-2">
            <div className="mb-1 font-mono text-[10px] uppercase tracking-widest text-muted">{p.title}</div>
            <table className="font-mono text-[11px]">
              <thead>
                <tr>
                  <th className="px-1 text-left text-muted">{tb(PARAM_LABEL[grid.a])} ↓ / {tb(PARAM_LABEL[grid.b])} →</th>
                  {colsV.map((b) => (
                    <th key={b} className="px-2 text-muted">
                      {b}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rowsV.map((a) => (
                  <tr key={a}>
                    <th className="px-1 text-left text-muted">{a}</th>
                    {colsV.map((b) => {
                      const c = cell(a, b);
                      return (
                        <td key={b} className="h-8 min-w-12 border border-line/50 px-2 text-center" style={{ background: shade(p.good(c)) }} title={`${grid.a}=${a}, ${grid.b}=${b}`}>
                          {p.fmt(c)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
      <Explanation
        text={t(
          `Meta-reasoning beat the fixed strategy (higher success, or equal success at lower cost) in ${metaBetter} of ${grid.cells.length} cells. Green cells favour meta-reasoning, red cells favour the fixed strategy. Each cell averages ${grid.nSeeds} identical seeds. Look for where the sign flips: that boundary is the condition under which reconsidering the strategy pays for its overhead.`,
          `元推理在 ${grid.cells.length} 个格子中的 ${metaBetter} 个上优于固定策略（成功率更高，或成功率相同而代价更低）。绿色格子对元推理有利，红色格子对固定策略有利。每个格子是 ${grid.nSeeds} 个相同种子的平均。注意符号翻转的位置：那条边界就是“重新考虑策略”值得付出开销的条件。`,
        )}
      />
    </div>
  );
}
