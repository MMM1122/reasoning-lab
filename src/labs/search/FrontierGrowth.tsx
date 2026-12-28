"use client";
import { useMemo } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { frontierGrowth } from "@/lib/algorithms/search";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";

/** How the largest frontier grows with the goal's depth for BFS and iterative deepening, from real runs on binary trees. */
export function FrontierGrowth() {
  const { t } = useT();
  const rows = useMemo(() => frontierGrowth(2, 8), []);
  const last = rows[rows.length - 1];
  return (
    <div className="my-3 space-y-2" data-frontier-growth={rows.map((r) => `${r.depth}:${r.bfs}/${r.dfs}/${r.iddfs}`).join("|")}>
      <p className="text-sm">
        {t(
          `Measured, not assumed: each row runs the three searches on a complete binary tree with the goal at the last leaf. At depth ${last.depth}, BFS holds up to ${last.bfs} paths on its frontier while DFS and iterative deepening hold ${last.iddfs}; iterative deepening pays by generating ${last.iddfsGenerated} nodes against BFS's ${last.bfsGenerated}, because with only two children per node the repeated shallow levels are a large share of the work.`,
          `是测出来的，不是假设的：每一行都在一棵完全二叉树上运行这三种搜索，目标在最后一片叶子。在深度 ${last.depth}，BFS 的前沿最多容纳 ${last.bfs} 条路径，而 DFS 和迭代加深只有 ${last.iddfs} 条；迭代加深的代价是生成 ${last.iddfsGenerated} 个节点，BFS 为 ${last.bfsGenerated} 个，因为每个节点只有两个子节点时，重复的浅层占了工作的很大一部分。`,
        )}
      </p>
      <div className="h-56 border border-line bg-surface/50 p-2">
        <ResponsiveContainer>
          <LineChart data={rows} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("Largest frontier against goal depth", "最大前沿与目标深度")} desc={t("Largest frontier of BFS and iterative deepening on complete binary trees of depth 1 to 8, log scale; DFS's frontier equals iterative deepening's." + CHART_KEYS.en, "在深度 1 到 8 的完全二叉树上，BFS 与迭代加深的最大前沿（对数刻度）；DFS 的前沿与迭代加深相同。" + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="depth" stroke="var(--muted)" fontSize={11} label={{ value: t("goal depth", "目标深度"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis scale="log" domain={[1, 512]} ticks={[1, 4, 16, 64, 256]} stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Line type="monotone" dataKey="bfs" name={t("BFS, largest frontier (log)", "BFS 最大前沿（对数）")} stroke="var(--series-1)" strokeWidth={2} dot={{ r: 4 }} />
            <Line type="monotone" dataKey="iddfs" name={t("iterative deepening, largest frontier (log)", "迭代加深最大前沿（对数）")} stroke="var(--series-2)" strokeWidth={2} dot={{ r: 4 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border border-line font-mono text-[11.5px]" data-frontier-growth-table>
          <thead className="bg-surface text-muted">
            <tr>
              <th className="px-2 py-1 text-left font-normal">{t("depth", "深度")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("frontier BFS", "前沿 BFS")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("frontier DFS", "前沿 DFS")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("frontier IDDFS", "前沿 IDDFS")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("generated BFS", "生成 BFS")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("generated IDDFS", "生成 IDDFS")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.depth} className="border-t border-line">
                <td className="px-2 py-0.5">{r.depth}</td>
                <td className="px-2 py-0.5 text-right">{r.bfs}</td>
                <td className="px-2 py-0.5 text-right">{r.dfs}</td>
                <td className="px-2 py-0.5 text-right">{r.iddfs}</td>
                <td className="px-2 py-0.5 text-right">{r.bfsGenerated}</td>
                <td className="px-2 py-0.5 text-right">{r.iddfsGenerated}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
