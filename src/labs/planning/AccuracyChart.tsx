"use client";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { AccuracyRow, HeuristicKey } from "@/lib/algorithms/heuristicAccuracy";

const COLORS: Record<HeuristicKey | "remaining", string> = {
  remaining: "var(--text)",
  hmax: "var(--frontier)",
  hlevel: "var(--explored)",
  hffFirst: "var(--warning)",
  hffFF: "var(--accent)",
};

/** h* and each heuristic at every state along the optimal plan. */
export function AccuracyChart({ rows, keys, names, trueLabel, xLabel }: { rows: AccuracyRow[]; keys: HeuristicKey[]; names: Record<HeuristicKey, string>; trueLabel: string; xLabel: string }) {
  return (
    <ResponsiveContainer>
      <LineChart data={rows.map((r) => ({ ...r, hlevel: r.hlevel ?? undefined }))}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
        <XAxis dataKey="step" stroke="var(--muted)" fontSize={11} label={{ value: xLabel, position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
        <YAxis allowDecimals={false} stroke="var(--muted)" fontSize={11} />
        <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", fontSize: 12 }} />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        <Line type="stepAfter" dataKey="remaining" name={trueLabel} stroke={COLORS.remaining} strokeWidth={2} dot={false} isAnimationActive={false} />
        {keys.map((k) => (
          <Line key={k} type="stepAfter" dataKey={k} name={names[k]} stroke={COLORS[k]} strokeDasharray={k === "hffFirst" ? "4 3" : undefined} dot={false} isAnimationActive={false} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
