"use client";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import type { AccuracyRow, HeuristicKey } from "@/lib/algorithms/heuristicAccuracy";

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
  const grid = <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />;
  const tooltip = <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", fontSize: 12 }} />;
  const legend = <Legend wrapperStyle={{ fontSize: 11 }} />;
  if (mode === "sampled") {
    const finite = rows.filter((r) => Number.isFinite(r.remaining));
    const max = Math.max(1, ...finite.flatMap((r) => [r.remaining, ...keys.map((k) => (r[k] !== null && Number.isFinite(r[k]) ? (r[k] as number) : 0))]));
    return (
      <ResponsiveContainer>
        <ScatterChart margin={{ bottom: 8 }}>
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
      <LineChart data={rows.map((r) => ({ ...r, hlevel: r.hlevel ?? undefined, hplus: r.hplus ?? undefined }))}>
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
