"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { GRID_PRESETS } from "@/data/presets/search";
import { weightedSweep, type WeightedRow } from "@/lib/algorithms/weightedAstar";

const f2 = (x: number) => x.toFixed(2);

/** The sweep as a table, and as ratios to plain A* on one axis next to the guarantee. */
export function WeightedView({ rows }: { rows: WeightedRow[] }) {
  const { t } = useT();
  const base = rows[0];
  const weighted = rows.filter((r) => r.w !== null);
  const greedy = rows.find((r) => r.w === null)!;
  const data = weighted.map((r) => ({ w: r.w!, nodes: Number(f2(r.expanded / base.expanded)), cost: Number(f2(r.ratio)), bound: r.w! }));
  const worst = weighted.reduce((a, b) => (b.ratio > a.ratio ? b : a));
  const fewest = weighted.reduce((a, b) => (b.expanded < a.expanded ? b : a));
  const notMono = weighted.some((r, i) => i > 0 && r.expanded > weighted[i - 1].expanded);
  return (
    <div className="space-y-2">
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap border border-line font-mono text-[11.5px]" data-wastar-table={rows.map((r) => `${r.w ?? "g"}:${r.expanded}/${r.cost}`).join("|")}>
          <thead className="bg-surface text-muted">
            <tr>
              <th className="px-2 py-1 font-normal">w</th>
              <th className="px-2 py-1 font-normal">{t("nodes expanded", "扩展节点数")}</th>
              <th className="px-2 py-1 font-normal">{t("path cost", "路径代价")}</th>
              <th className="px-2 py-1 font-normal">{t("cost / optimal", "代价 / 最优")}</th>
              <th className="px-2 py-1 font-normal">{t("guaranteed at most", "保证不超过")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={String(r.w)} className="border-t border-line">
                <td className="px-2 py-0.5 text-center">{r.w ?? t("greedy (f = h)", "贪婪（f = h）")}</td>
                <td className="px-2 py-0.5 text-center">{r.expanded}</td>
                <td className="px-2 py-0.5 text-center">{r.cost}</td>
                <td className="px-2 py-0.5 text-center">{f2(r.ratio)}</td>
                <td className="px-2 py-0.5 text-center">{r.w === null ? t("no bound", "无界") : `${r.w} × ${base.cost} = ${r.w * base.cost}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="h-56 border border-line bg-surface/50 p-2">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("Weighted A* against plain A*", "加权 A* 与普通 A* 对比")} desc={t("Nodes expanded and path cost as multiples of plain A*'s, against the weight w, with the guaranteed cost bound w." + CHART_KEYS.en, "扩展节点数与路径代价相对普通 A* 的倍数，随权重 w 变化，并画出代价上界 w。" + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="w" type="number" domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} stroke="var(--muted)" fontSize={11} label={{ value: "w", position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} formatter={(v) => (typeof v === "number" ? v.toFixed(2) : String(v))} />
            <Legend wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
            <Line type="linear" dataKey="nodes" name={t("nodes expanded ÷ plain A*'s", "扩展节点 ÷ 普通 A*")} stroke="var(--series-1)" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
            <Line type="linear" dataKey="cost" name={t("cost ÷ optimal", "代价 ÷ 最优")} stroke="var(--series-2)" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
            <Line type="linear" dataKey="bound" name={t("guaranteed bound, w", "保证的上界 w")} stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm">
        {t(
          `The fewest nodes, ${fewest.expanded} against ${base.expanded}, come at w = ${fewest.w}; the worst path costs ${f2(worst.ratio)} times the optimum (at w = ${worst.w}), always under the bound. ${notMono ? "A larger w does not always mean fewer nodes: ties and detours make the count go up as well as down. " : ""}Greedy best-first search, the limit as w grows, expands ${greedy.expanded} nodes and pays ${f2(greedy.ratio)} times the optimum, with no guarantee at all.`,
          `扩展节点最少的是 w = ${fewest.w}，${fewest.expanded} 个，而普通 A* 为 ${base.expanded} 个；最差的路径代价是最优的 ${f2(worst.ratio)} 倍（w = ${worst.w}），始终在上界之内。${notMono ? "w 更大并不总是意味着节点更少：平局与绕路会让计数时升时降。" : ""}贪婪最佳优先搜索是 w 趋于无穷时的极限，扩展 ${greedy.expanded} 个节点，代价为最优的 ${f2(greedy.ratio)} 倍，毫无保证。`,
        )}
      </p>
    </div>
  );
}

export function WeightedAstar() {
  const { t, tb } = useT();
  const [id, setId] = useState("mud");
  const [shown, setShown] = useState(false);
  const rows = useMemo(() => weightedSweep(id), [id]);
  const mud = useMemo(() => weightedSweep("mud", [1, 5]), []);
  const fewer = mud[1].expanded < mud[0].expanded;
  const worse = mud[1].cost > 2 * mud[0].cost;
  return (
    <div className="space-y-3" data-wastar>
      <p className="text-sm">
        {t(
          "Weighted A* multiplies an admissible heuristic by a weight w ≥ 1 and orders the frontier by f = g + w·h. The larger w, the more it trusts h over the cost so far, the more it behaves like greedy best-first search, and the fewer nodes it usually expands. What it gives up is optimality, but only so far: with reopening, the path it returns costs at most w times the optimum, because w·h overestimates the true cost to the goal by at most a factor of w.",
          "加权 A*（weighted A*）把可采纳启发式乘以权重 w ≥ 1，按 f = g + w·h 排序前沿。w 越大，它就越信任 h 而非已花费的代价，越像贪婪最佳优先搜索，通常扩展的节点也越少。它放弃的是最优性，但有限度：允许重新打开时，返回路径的代价不超过最优的 w 倍，因为 w·h 对到目标真实代价的高估至多是 w 倍。",
        )}
      </p>
      <Predict
        question={{ en: "Mud swamp grid (mud costs 5 to enter), Manhattan h. Compared with plain A*, what does weighted A* with w = 5 do?", zh: "泥沼网格（进入泥格代价为 5），曼哈顿 h。与普通 A* 相比，w = 5 的加权 A* 会怎样？" }}
        options={[
          { en: "Same path, fewer nodes", zh: "路径相同，节点更少" },
          { en: "Far fewer nodes, but a path more than twice as expensive", zh: "节点少得多，但路径代价超过两倍" },
          { en: "More nodes, same path", zh: "节点更多，路径相同" },
        ]}
        answer={fewer && worse ? 1 : fewer ? 0 : 2}
        explanation={{
          en: `Far fewer nodes (${mud[1].expanded} against ${mud[0].expanded}), but a path of cost ${mud[1].cost} against ${mud[0].cost}. With h counted five times, one step closer to the goal is worth as much as the five units a mud cell costs, so the mud no longer looks worse than going round, and it walks straight through as greedy search does. That is still within the guarantee: ${mud[1].cost} ≤ 5 × ${mud[0].cost} = ${5 * mud[0].cost}.`,
          zh: `节点少得多（${mud[1].expanded} 对 ${mud[0].expanded}），但路径代价为 ${mud[1].cost}，而最优为 ${mud[0].cost}。h 被计了五次，离目标近一步就值泥格的五个单位代价，于是泥沼不再显得比绕路差，它像贪婪搜索一样径直穿过。这仍在保证之内：${mud[1].cost} ≤ 5 × ${mud[0].cost} = ${5 * mud[0].cost}。`,
        }}
        onReveal={() => setShown(true)}
      />
      {shown && (
        <div className="space-y-2">
          <label className="flex min-w-0 max-w-full items-center gap-2 text-sm">
            {t("Grid", "网格")}
            <select className={`${selectClass} max-w-full`} value={id} onChange={(e) => setId(e.target.value)}>
              {GRID_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {tb(p.title)}
                </option>
              ))}
            </select>
          </label>
          <WeightedView rows={rows} />
        </div>
      )}
    </div>
  );
}
