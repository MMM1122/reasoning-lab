"use client";
import { useT } from "@/hooks/useT";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import type { AccuracyRow, HeuristicKey } from "@/lib/algorithms/heuristicAccuracy";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";

const COLORS: Record<HeuristicKey | "remaining", string> = {
  remaining: "var(--text)",
  hmax: "var(--frontier)",
  hlevel: "var(--explored)",
  hplus: "var(--solution)",
  hlmhs: "var(--frontier)",
  hlm: "var(--unvisited)",
  hlmucp: "var(--muted)",
  hlmocp: "var(--current)",
  hlmcut: "var(--accent)",
  hpdb: "var(--series-1)",
  hpdbg: "var(--series-8)",
  hadd: "var(--error)",
  hffFirst: "var(--warning)",
  hffFF: "var(--text)",
};

const SHAPES = ["circle", "square", "diamond", "triangle", "cross", "star", "wye", "circle", "square", "diamond", "triangle", "cross", "star"] as const;

/**
 * Along a plan: h* and each heuristic at every state (step chart).
 * Sampled states: each heuristic plotted against h*, with the diagonal h = h*; points above it overestimate.
 */
export function AccuracyChart({ mode, rows, keys, names, trueLabel, xLabel }: { mode: "plan" | "sampled"; rows: AccuracyRow[]; keys: HeuristicKey[]; names: Record<HeuristicKey, string>; trueLabel: string; xLabel: string }) {
  const { t } = useT();
  const grid = <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />;
  const tooltip = <Tooltip {...tooltipStyle} />;
  const legend = <Legend wrapperStyle={{ fontSize: 11 }} />;
  if (mode === "sampled") {
    const finite = rows.filter((r) => Number.isFinite(r.remaining));
    const max = Math.max(1, ...finite.flatMap((r) => [r.remaining, ...keys.map((k) => (r[k] !== null && Number.isFinite(r[k]) ? (r[k] as number) : 0))]));
    return (
      <ResponsiveContainer>
        <ScatterChart margin={{ bottom: 8 }} title={t("Heuristic values against the true remaining cost", "启发值与真实剩余代价")} desc={t("One point per state and heuristic; points above the diagonal overestimate." + CHART_KEYS.en, "每个状态和启发函数一个点；对角线以上的点是高估。" + CHART_KEYS.zh)}>
          {grid}
          <XAxis type="number" dataKey="x" domain={[0, max]} allowDecimals={false} stroke="var(--muted)" fontSize={11} label={{ value: xLabel, position: "insideBottom", offset: -4, fill: "var(--muted)", fontSize: 11 }} />
          <YAxis type="number" dataKey="y" domain={[0, max]} allowDecimals={false} stroke="var(--muted)" fontSize={11} />
          {tooltip}
          {legend}
          <ReferenceLine segment={[{ x: 0, y: 0 }, { x: max, y: max }]} stroke="var(--muted)" strokeDasharray="4 3" />
          {keys.map((k, i) => (
            <Scatter key={k} name={names[k]} shape={SHAPES[i % SHAPES.length]} fill={COLORS[k]} isAnimationActive={false} data={finite.filter((r) => r[k] !== null && Number.isFinite(r[k])).map((r) => ({ x: r.remaining, y: r[k] }))} />
          ))}
        </ScatterChart>
      </ResponsiveContainer>
    );
  }
  return (
    <ResponsiveContainer>
      <LineChart data={rows.map((r) => ({ ...r, hlevel: r.hlevel ?? undefined, hplus: r.hplus ?? undefined }))} title={t("Heuristic values along the plan", "沿计划的启发值")} desc={t("The true remaining cost and each heuristic at every step of the plan." + CHART_KEYS.en, "计划每一步的真实剩余代价与各启发值。" + CHART_KEYS.zh)}>
        {grid}
        <XAxis dataKey="step" stroke="var(--muted)" fontSize={11} label={{ value: xLabel, position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
        <YAxis allowDecimals={false} stroke="var(--muted)" fontSize={11} />
        {tooltip}
        {legend}
        <Line type="stepAfter" dataKey="remaining" name={trueLabel} stroke={COLORS.remaining} strokeWidth={2} dot={false} isAnimationActive={false} />
        {keys.map((k) => (
          <Line key={k} type="stepAfter" dataKey={k} name={names[k]} stroke={COLORS[k]} strokeDasharray={k === "hffFirst" || k === "hadd" || k === "hlm" ? "4 3" : undefined} dot={false} isAnimationActive={false} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
