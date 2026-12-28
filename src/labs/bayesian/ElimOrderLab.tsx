"use client";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { elimCase, elimTable, hiddenVars, runOrder, ELIM_CASES, ORDER_KEYS, type ElimCase, type OrderKey } from "@/lib/algorithms/elimOrder";

export const orderName = (k: OrderKey) =>
  ({
    default: { en: "default (reverse topological)", zh: "默认（逆拓扑序）" },
    minDegree: { en: "min-degree", zh: "最小度（min-degree）" },
    minFill: { en: "min-fill", zh: "最小填充（min-fill）" },
    maxDegree: { en: "max-degree (a bad order)", zh: "最大度（max-degree，坏顺序）" },
    best: { en: "best possible", zh: "最优" },
  })[k];

export const caseName = (k: ElimCase["key"]) =>
  ({
    burglary: { en: "burglary alarm: P(Burglary | both call)", zh: "盗窃警报：P(Burglary | 两人都打电话)" },
    credit: { en: "credit risk: P(Economy | RiskAlert)", zh: "信用风险：P(Economy | RiskAlert)" },
    star: { en: "hub with 8 children: P(C1)", zh: "带 8 个子节点的中心：P(C1)" },
    ladder: { en: "ladder of 12: P(Y6)", zh: "12 个变量的梯子：P(Y6)" },
    grid: { en: "3 × 4 grid: P(G34)", zh: "3 × 4 网格：P(G34)" },
  })[k];

/** Run variable elimination with one order and show every step's product. */
export function ElimExplorer({ initialCase = "ladder", initialOrder = "default" }: { initialCase?: ElimCase["key"]; initialOrder?: OrderKey }) {
  const { t } = useT();
  const [caseKey, setCaseKey] = useState<ElimCase["key"]>(initialCase);
  const [orderKey, setOrderKey] = useState<OrderKey>(initialOrder);
  const c = elimCase(caseKey);
  const runs = useMemo(() => ORDER_KEYS.map((k) => ({ k, run: runOrder(elimCase(caseKey), k) })), [caseKey]);
  const run = runs.find((r) => r.k === orderKey)!.run;
  const ev = Object.entries(c.evidence);
  return (
    <div className="space-y-2 border border-line p-3" data-elim={`${caseKey}|${orderKey}|${run.order.join(",")}|${run.largest}|${run.entries}|${run.ve.posterior.toFixed(4)}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("network and query", "网络与查询")}</span>
          <select className={selectClass} value={caseKey} onChange={(e) => setCaseKey(e.target.value as ElimCase["key"])}>
            {ELIM_CASES.map((x) => (
              <option key={x.key} value={x.key}>
                {t(caseName(x.key).en, caseName(x.key).zh)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("elimination order", "消元顺序")}</span>
          <select className={selectClass} value={orderKey} onChange={(e) => setOrderKey(e.target.value as OrderKey)}>
            {ORDER_KEYS.map((k) => (
              <option key={k} value={k}>
                {t(orderName(k).en, orderName(k).zh)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ul className="list-disc space-y-0.5 pl-5 font-mono text-xs">
        <li>
          {t(`${c.net.nodes.length} variables; query ${c.query}; evidence ${ev.length ? ev.map(([k, v]) => `${k} = ${v}`).join(", ") : "none"}; ${hiddenVars(c).length} to eliminate`, `${c.net.nodes.length} 个变量；查询 ${c.query}；证据 ${ev.length ? ev.map(([k, v]) => `${k} = ${v ? "真" : "假"}`).join("，") : "无"}；要消去 ${hiddenVars(c).length} 个`)}
        </li>
        <li className="break-words">{t(`order: ${run.order.join(" → ")}`, `顺序：${run.order.join(" → ")}`)}</li>
        <li>
          {t(
            `largest factor: ${run.largest} variables (${2 ** run.largest} entries); entries built in all products: ${run.entries}; P(${c.query} = true | evidence) = ${run.ve.posterior.toFixed(4)}, the same for every order`,
            `最大因子：${run.largest} 个变量（${2 ** run.largest} 个条目）；所有乘积中共建了 ${run.entries} 个条目；P(${c.query} = 真 | 证据) = ${run.ve.posterior.toFixed(4)}，每种顺序都一样`,
          )}
        </li>
      </ul>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">#</th>
              <th className="pr-3 font-normal">{t("eliminate", "消去")}</th>
              <th className="pr-3 font-normal">{t("product's variables", "乘积的变量")}</th>
              <th className="pr-3 font-normal">{t("entries", "条目")}</th>
              <th className="pr-3 font-normal">{t("new factor", "新因子")}</th>
              <th className="font-normal">{t("factors multiplied", "相乘的因子")}</th>
            </tr>
          </thead>
          <tbody>
            {run.ve.steps.map((s, i) => (
              <tr key={i} className={`border-t border-line ${s.result.vars.length + 1 === run.largest ? "text-warn" : ""}`}>
                <td className="pr-3">{i + 1}</td>
                <td className="pr-3">{s.eliminate}</td>
                <td className="pr-3">{s.result.vars.length + 1}</td>
                <td className="pr-3">{2 ** (s.result.vars.length + 1)}</td>
                <td className="pr-3">{s.result.name}</td>
                <td>{s.multiplied.join(" · ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "Each step multiplies every factor that mentions the eliminated variable, then sums it out; the product's variables are that variable and all its current neighbours. Rows in amber build the largest factor. Factor names list the variables left after summing.",
          "每一步把提到被消去变量的所有因子相乘，再把它求和消去；乘积的变量是这个变量和它当前所有的邻居。琥珀色的行建出最大的因子。因子名列出求和后剩下的变量。",
        )}
      </p>
      <figure className="min-w-0 space-y-1">
        <figcaption className="font-mono text-[11px] text-muted">{t("largest factor (variables) for each order on this network", "此网络上每种顺序的最大因子（变量数）")}</figcaption>
        <div className="h-52 border border-line bg-surface/50 p-2">
          <ResponsiveContainer>
            <BarChart data={runs.map((r) => ({ name: t(orderName(r.k).en, orderName(r.k).zh), largest: r.run.largest, entries: r.run.entries }))} margin={{ top: 8, right: 12, bottom: 4, left: 0 }} title={t("Largest factor by elimination order", "按消元顺序的最大因子")} desc={t("The number of variables in the largest factor that variable elimination builds with each of the five orders." + CHART_KEYS.en, "变量消元用五种顺序时所建最大因子的变量数。" + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
              <XAxis dataKey="name" stroke="var(--muted)" fontSize={10} interval={0} tickFormatter={(v: string) => v.split(" (")[0].split("（")[0]} />
              <YAxis allowDecimals={false} domain={[0, 10]} ticks={[0, 2, 4, 6, 8, 10]} stroke="var(--muted)" fontSize={11} width={28} />
              <Tooltip {...tooltipStyle} />
              <Bar dataKey="largest" name={t("largest factor (variables)", "最大因子（变量数）")} fill="var(--series-1)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </figure>
    </div>
  );
}

/** Largest factor and total entries for every order and network. */
export function ElimTable() {
  const { t } = useT();
  const rows = useMemo(() => elimTable(), []);
  return (
    <div className="space-y-2" data-elim-table={rows.map((r) => `${r.case}:${ORDER_KEYS.map((k) => `${r.largest[k]}/${r.entries[k]}`).join(",")}`).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("network and query", "网络与查询")}</th>
              <th className="pr-3 font-normal">{t("hidden", "隐藏")}</th>
              {ORDER_KEYS.map((k) => (
                <th key={k} className="pr-3 font-normal">
                  {t(orderName(k).en, orderName(k).zh)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.case} className="border-t border-line">
                <td className="pr-3">{t(caseName(r.case).en, caseName(r.case).zh)}</td>
                <td className="pr-3">{r.hidden}</td>
                {ORDER_KEYS.map((k) => (
                  <td key={k} className="pr-3">
                    {r.largest[k]} / {r.entries[k]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "Each cell: variables in the largest factor / table entries built in all products. The best possible order minimises the largest factor exactly, by dynamic programming over which variables have already been eliminated.",
          "每格：最大因子的变量数 / 所有乘积中建出的条目数。最优顺序通过对“哪些变量已被消去”做动态规划，精确地使最大因子最小。",
        )}
      </p>
      <p className="text-sm">
        {t(
          "Min-degree and min-fill reach the smallest possible largest factor on all five networks, and on the grid they even build fewer entries than the best order found here (140 against 148), because that order only minimises the largest factor. The default order is fine for the small presets and the star, where it removes the children first, but on the ladder and the grid it starts at the bottom and keeps a whole row of the network in every factor: 5 and 6 variables against 3 and 4. Eliminating the most connected variable first is the bad choice: the hub first builds a factor over all 9 variables, 1,020 entries against 32. These greedy rules are heuristics, not guarantees: finding a best order is NP-hard in general, and there are networks on which min-fill is not optimal. The largest factor of the best order is one more than the treewidth of the network's moral graph with the observed variables removed, which is what makes exact inference exponential in the worst case.",
          "最小度和最小填充在全部五个网络上都达到了最大因子可能的最小值，在网格上它们建出的条目甚至比这里找到的最优顺序还少（140 对 148），因为那个顺序只让最大因子最小。默认顺序对小的预设网络和中心网络没问题，在那里它先消去子节点；但在梯子和网格上它从底部开始，每个因子里都留着网络的一整行：5 和 6 个变量，而最优是 3 和 4。先消去连接最多的变量是坏选择：先消去中心会建出一个包含全部 9 个变量的因子，1,020 个条目，而不是 32。这些贪心规则是启发式，不是保证：一般而言找最优顺序是 NP 难的，也存在最小填充不是最优的网络。最优顺序的最大因子比去掉观测变量后网络道德图的树宽（treewidth）多一，这正是精确推断在最坏情况下是指数级的原因。",
        )}
      </p>
    </div>
  );
}

/** Elimination orders for variable elimination. */
export function ElimOrderLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-elim-lab>
      <h3 className="font-medium">{t("Elimination orders: same answer, different work", "消元顺序：答案相同，工作量不同")}</h3>
      <p className="text-sm">
        {t(
          "Variable elimination sums out the hidden variables one at a time. Eliminating a variable multiplies every factor that mentions it, so the new table covers that variable and every variable it currently shares a factor with, its neighbours in the interaction graph, and costs 2 to the power of their number. Eliminating also joins all those neighbours into one factor, which may connect variables that were not connected before (fill-in edges). The answer does not depend on the order, but the work can grow exponentially with a bad one. Two greedy rules pick the next variable cheaply: min-degree takes the variable with the fewest neighbours, and min-fill takes the one whose elimination adds the fewest new connections.",
          "变量消元每次把一个隐藏变量求和消去。消去一个变量要把提到它的所有因子相乘，所以新表覆盖这个变量以及当前与它共享某个因子的每个变量，即它在交互图（interaction graph）中的邻居，代价是 2 的（变量个数）次方。消去还把这些邻居合进同一个因子，可能把原本不相连的变量连起来（填充边，fill-in）。答案不依赖顺序，但坏的顺序会让工作量指数级增长。两条贪心规则能低成本地选下一个变量：最小度（min-degree）选邻居最少的变量，最小填充（min-fill）选消去后新增连接最少的变量。",
        )}
      </p>
      <ElimExplorer />
      <Predict
        question={{
          en: "The ladder: two chains X1 → … → X6 and Y1 → … → Y6 joined by rungs Xi → Yi, query Y6. The default order eliminates from the bottom of the network up, and its largest factor has 5 variables. How many variables are in min-fill's largest factor?",
          zh: "梯子：两条链 X1 → … → X6 和 Y1 → … → Y6，由横档 Xi → Yi 相连，查询 Y6。默认顺序从网络底部往上消去，它的最大因子有 5 个变量。最小填充的最大因子有几个变量？",
        }}
        options={[
          { en: "5: the network fixes the work, not the order", zh: "5：工作量由网络决定，与顺序无关" },
          { en: "3", zh: "3" },
          { en: "2: one variable and its neighbour", zh: "2：一个变量和它的邻居" },
          { en: "8: a greedy rule looks only one step ahead", zh: "8：贪心规则只看一步" },
        ]}
        answer={1}
        explanation={{
          en: "3. Min-fill starts at the top, X1, Y1, X2, Y2, …, and every product has 3 variables (for example X2 with Y2 and X3, once X1 and Y1 are gone), which dynamic programming confirms is the smallest possible. The default starts with Y5, whose neighbours are X5, Y4, Y6 and X6, so its first product already has 5 variables. 2 is impossible: Y6 depends on both X6 and Y5, so its CPT alone has 3 variables. 8 is what eliminating the most connected variable first gives.",
          zh: "3。最小填充从顶部开始，X1、Y1、X2、Y2……每个乘积都有 3 个变量（例如在 X1 和 Y1 消去后，X2 与 Y2、X3），动态规划确认这是可能的最小值。默认顺序从 Y5 开始，它的邻居是 X5、Y4、Y6 和 X6，所以第一个乘积就有 5 个变量。2 不可能：Y6 同时依赖 X6 和 Y5，单是它的 CPT 就有 3 个变量。8 是先消去连接最多的变量得到的结果。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <ElimTable />}
    </div>
  );
}
