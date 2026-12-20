/**
 * Shared styling for Recharts tooltips: the surface and border tokens for the box, and text tokens for its words, so
 * values never wear their series colour and stay readable in both themes. Recharts 3 charts are keyboard reachable by
 * default (their accessibility layer): Tab focuses a chart, and the arrow keys move this tooltip from point to point.
 */
export const tooltipStyle = {
  contentStyle: { background: "var(--surface)", border: "1px solid var(--border)", fontSize: 12 },
  itemStyle: { color: "var(--text)" },
  labelStyle: { color: "var(--muted)" },
} as const;

/** The sentence every chart description ends with: how to read it from the keyboard. */
export const CHART_KEYS = { en: " Focus the chart and use the arrow keys to read each point.", zh: " 聚焦图表后用方向键 (arrow keys) 逐点读取。" };
