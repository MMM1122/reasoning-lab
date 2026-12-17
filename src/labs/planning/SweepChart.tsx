"use client";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { LEAGUE_GUIDES, type LeagueGuide, type SweepPoint } from "@/lib/algorithms/league";

/** Each guide keeps its colour whichever guides are shown (colour follows the guide, not its rank). */
const COLOR: Record<LeagueGuide, string> = {
  bfs: "var(--series-1)",
  ucs: "var(--series-2)",
  "astar-hmax": "var(--series-3)",
  "astar-hlevel": "var(--series-4)",
  "astar-hlm": "var(--series-5)",
  "astar-lmcut": "var(--series-6)",
  "astar-pdb": "var(--series-8)",
  // a ninth guide never gets a generated ninth hue: it shares the other abstraction heuristic's hue, dotted
  "astar-mas": "var(--series-8)",
  "astar-hff": "var(--series-7)",
};

/** Mean expansions against instance size, one line per guide, on a log scale (one axis only). */
export function SweepChart({ points, guides, names, xLabel, yLabel }: { points: SweepPoint[]; guides: LeagueGuide[]; names: Record<LeagueGuide, string>; xLabel: string; yLabel: string }) {
  const sizes = [...new Set(points.map((p) => p.size))];
  const data = sizes.map((size) => {
    const row: Record<string, number | undefined> = { size };
    for (const g of guides) {
      const p = points.find((q) => q.size === size && q.guide === g);
      // log scale: an average of 0 expansions cannot be drawn, so it is shown as 1 (the table has the true value)
      row[g] = p?.meanExpanded === null || p?.meanExpanded === undefined ? undefined : Math.max(1, p.meanExpanded);
    }
    return row;
  });
  const ordered = LEAGUE_GUIDES.filter((g) => guides.includes(g));
  return (
    <ResponsiveContainer>
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 12, left: 4 }}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
        <XAxis dataKey="size" type="number" domain={["dataMin", "dataMax"]} ticks={sizes} allowDecimals={false} padding={{ left: 16, right: 16 }} stroke="var(--muted)" fontSize={11} label={{ value: xLabel, position: "insideBottom", offset: -6, fill: "var(--muted)", fontSize: 11 }} />
        <YAxis scale="log" domain={["auto", "auto"]} allowDataOverflow stroke="var(--muted)" fontSize={11} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : String(Math.round(v)))} label={{ value: yLabel, angle: -90, position: "insideLeft", fill: "var(--muted)", fontSize: 11, dy: 40 }} />
        <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", fontSize: 12 }} itemStyle={{ color: "var(--text)" }} labelStyle={{ color: "var(--muted)" }} formatter={(v) => (typeof v === "number" ? v.toFixed(1) : String(v))} labelFormatter={(l) => `${xLabel} ${l}`} />
        <Legend wrapperStyle={{ fontSize: 11 }} formatter={(value) => <span style={{ color: "var(--text)" }}>{value}</span>} />
        {ordered.map((g) => (
          <Line key={g} dataKey={g} name={names[g]} stroke={COLOR[g]} strokeWidth={2} strokeDasharray={g === "astar-hff" ? "5 3" : g === "astar-mas" ? "1 3" : undefined} dot={g === "astar-mas" ? { r: 4, strokeWidth: 2, stroke: COLOR[g], fill: "var(--surface)" } : { r: 4, strokeWidth: 2, stroke: "var(--surface)", fill: COLOR[g] }} activeDot={{ r: 6 }} connectNulls={false} isAnimationActive={false} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
