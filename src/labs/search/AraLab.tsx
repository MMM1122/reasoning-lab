"use client";
import { useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { araStar, costWithin, plainAstar, restartedWeighted, ARA_BUDGET, ARA_WEIGHTS, type AraPass, type AraRow } from "@/lib/algorithms/araStar";
import { randomMap, JPS_DENSITIES, JPS_MAPS, JPS_SEED, JPS_SIZE } from "@/lib/algorithms/jps";
import { MapView } from "./JpsLab";

/** araRow(di) for every density (4 d.p.); recomputed by a unit test. */
export const ARA_RECORDED: AraRow[] = [
  { density: 0, reachable: 100, plain: 31, ara: 31, restarted: 31, araBelowPlain: 0, restartBelowAra: 0, firstRatio: 1, firstBound: 1, araByBudget: 100, plainByBudget: 100, restartWorse: 0, boundViolations: 0, costMismatch: 0 },
  { density: 0.1, reachable: 98, plain: 179.3265, ara: 188.602, restarted: 399.0612, araBelowPlain: 21, restartBelowAra: 0, firstRatio: 1.0172, firstBound: 1.0811, araByBudget: 98, plainByBudget: 4, restartWorse: 25, boundViolations: 0, costMismatch: 0 },
  { density: 0.2, reachable: 82, plain: 294.8293, ara: 336.5244, restarted: 698.0366, araBelowPlain: 2, restartBelowAra: 0, firstRatio: 1.0401, firstBound: 1.1836, araByBudget: 82, plainByBudget: 0, restartWorse: 18, boundViolations: 0, costMismatch: 0 },
  { density: 0.3, reachable: 59, plain: 337, ara: 403.9322, restarted: 1016.2542, araBelowPlain: 0, restartBelowAra: 0, firstRatio: 1.0405, firstBound: 1.2975, araByBudget: 42, plainByBudget: 0, restartWorse: 8, boundViolations: 0, costMismatch: 0 },
];

const MAPS_SHOWN = 30;
const WEIGHTS_TEXT = ARA_WEIGHTS.join(", ");
const COLOR = { ara: "var(--series-1)", restarted: "var(--series-2)", plain: "var(--series-3)" } as const;
const DASH = { ara: undefined, restarted: "6 3", plain: "2 3" } as const;

/** Anytime Repairing A* against restarting weighted A* and against plain A*. */
export function AraLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const d = ARA_RECORDED[2];
  const ratio = d.ara / d.plain;
  const answer = ratio < 1 ? 0 : ratio < 1.5 ? 1 : 2;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-ara-lab>
      <h3 className="font-medium">{t("Anytime search: ARA* keeps a path in hand and improves it", "随时可用的搜索：ARA* 先拿到一条路径再不断改进")}</h3>
      <p className="text-sm">
        {t(
          "Sometimes a path is needed before A* has finished proving the best one. Weighted A* inflates the heuristic by a weight ε > 1: it reaches the goal sooner, and its path costs at most ε times the optimum. Anytime Repairing A* (ARA*; Likhachev, Gordon and Thrun, 2003) runs weighted A* with a falling weight and reports after each pass a path and a bound ε' on how far it can be from optimal. It does not start each pass from scratch. It keeps every g value and parent pointer. Within a pass it never expands a cell twice: a cell that gets a cheaper route after it was expanded goes on a list INCONS instead. Before the next pass it moves INCONS back onto the open list and re-sorts the open list under the new weight, so only cells whose costs are still out of date are searched again. It stops once the bound reaches 1.",
          "有时在 A* 证明出最好的路径之前就需要一条路径。加权 A*（weighted A*）把启发式乘上权重 ε > 1：它更快到达目标，路径代价至多是最优的 ε 倍。随时修复 A*（Anytime Repairing A*，ARA*；Likhachev、Gordon 与 Thrun，2003）用逐步下降的权重运行加权 A*，每一轮之后报告一条路径和一个界 ε'，说明它离最优最多有多远。它不会每一轮都从头开始，而是保留所有 g 值和父指针。在一轮之内它从不重复扩展同一个格子：一个格子在被扩展之后又找到了更便宜的路线，就放进列表 INCONS（不一致，inconsistent）。下一轮开始前，它把 INCONS 移回开放列表，并按新权重重新排序开放列表，所以只有代价仍然过时的格子才会被再次搜索。当界降到 1 时它停止。",
        )}
      </p>
      <TeX block>{"f_\\varepsilon(s) = g(s) + \\varepsilon\\,h(s)"}</TeX>
      <TeX block>{"\\varepsilon' = \\min\\Big(\\varepsilon,\\ \\frac{g(\\text{goal})}{\\min_{s \\in \\text{OPEN} \\cup \\text{INCONS}} \\big(g(s) + h(s)\\big)}\\Big)"}</TeX>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `g(s): cost of the best route to s found so far; h(s): octile distance to the goal (admissible and consistent here); ε: the pass's weight (${WEIGHTS_TEXT}). A pass expands by f_ε and stops as soon as g(goal) is no larger than the smallest f_ε on the open list. The paper proves that the smallest g + h over OPEN and INCONS is then a lower bound on the optimal cost, so g(goal) divided by it bounds the ratio; ε bounds it too. Same maps as jump point search above (${JPS_SIZE} × ${JPS_SIZE}, no corner cutting); all searches break ties towards larger g, then the lower cell index.`,
          `g(s)：目前找到的到 s 的最好路线的代价；h(s)：到目标的八方向距离（octile，这里可采纳且一致）；ε：本轮的权重（${WEIGHTS_TEXT}）。一轮按 f_ε 扩展，一旦 g(goal) 不大于开放列表中最小的 f_ε 就停止。论文证明，此时 OPEN 与 INCONS 中最小的 g + h 是最优代价的下界，所以 g(goal) 除以它就界住了比值；ε 也是一个界。地图与上面的跳点搜索相同（${JPS_SIZE} × ${JPS_SIZE}，不允许切角）；所有搜索在平局时优先 g 较大者，再优先格子编号较小者。`,
        )}
      </p>
      <AraExplorer />
      <Predict
        question={{
          en: `On the ${d.reachable} maps with ${Math.round(100 * d.density)}% obstacles that have a path, plain A* needs ${d.plain.toFixed(1)} expansions on average to find the optimal path and prove it optimal. ARA* runs the weights ${WEIGHTS_TEXT} and reuses its work between passes. How many expansions does it need in total, on average, to prove the same path optimal?`,
          zh: `在 ${d.reachable} 张障碍为 ${Math.round(100 * d.density)}% 且有路径的地图上，普通 A* 平均需要 ${d.plain.toFixed(1)} 次扩展来找到最优路径并证明它最优。ARA* 依次使用权重 ${WEIGHTS_TEXT}，并在各轮之间重用已做的工作。它平均总共需要多少次扩展，才能证明同一条路径最优？`,
        }}
        options={[
          { en: "Fewer than A*: the early passes do part of the work", zh: "比 A* 少：前几轮完成了一部分工作" },
          { en: "A little more than A*", zh: "比 A* 多一点" },
          { en: "About twice as many, like restarting", zh: "大约两倍，和重新开始一样" },
        ]}
        answer={answer}
        explanation={{
          en: `A little more: ${d.ara.toFixed(1)} expansions, ${ratio.toFixed(2)} times A*'s. Restarting weighted A* from scratch for each weight needs ${d.restarted.toFixed(1)}. Reusing g values saves most of the repeated work, but not all of it: each new weight re-orders the open list, the last pass at weight 1 still has to push the open list's g + h up to the optimal cost, and cells whose routes improved are expanded again. ARA* beat plain A* on only ${d.araBelowPlain} of the ${d.reachable} maps. What the extra work buys is a path early: the first pass finished within ${ARA_BUDGET} expansions on all ${d.araByBudget} maps, at ${((d.firstRatio - 1) * 100).toFixed(1)}% above the optimal cost on average, when A* had no path by then on any of them.`,
          zh: `比 A* 多一点：${d.ara.toFixed(1)} 次扩展，是 A* 的 ${ratio.toFixed(2)} 倍。对每个权重都从头重新运行加权 A* 需要 ${d.restarted.toFixed(1)} 次。重用 g 值省去了大部分重复工作，但不是全部：每个新权重都会重新排列开放列表，权重为 1 的最后一轮仍要把开放列表的 g + h 推高到最优代价，而路线得到改进的格子会被再次扩展。在 ${d.reachable} 张地图中，ARA* 只在 ${d.araBelowPlain} 张上比普通 A* 少。多花的工作换来的是更早的路径：在全部 ${d.araByBudget} 张地图上，第一轮都在 ${ARA_BUDGET} 次扩展内完成，平均只比最优代价高 ${((d.firstRatio - 1) * 100).toFixed(1)}%，而那时 A* 在任何一张地图上都还没有路径。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <AraTable />}
    </div>
  );
}

const fmt = (x: number) => (x === Infinity ? "∞" : x.toFixed(4));

/** One seeded map: ARA* pass by pass beside restarted weighted A*, and the best path cost each has by a given number of expansions. */
export function AraExplorer({ initialDensity = 2, initialMap = 4 }: { initialDensity?: number; initialMap?: number }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const [m, setM] = useState(initialMap);
  const map = randomMap(di, m);
  const a = araStar(map);
  const r = restartedWeighted(map);
  const p = plainAstar(map);
  const found = p.cost < Infinity;
  const key = `${di}|${m}`;
  const [passState, setPass] = useState<{ key: string; pass: number } | null>(null);
  const pass = passState && passState.key === key ? Math.min(passState.pass, a.length) : a.length;
  const cur = a[pass - 1];
  const earlier = new Set(a.slice(0, pass - 1).flatMap((x) => x.order));
  const rCur: AraPass | undefined = r[pass - 1];
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const xs = [...new Set([0, ...a.map((x) => x.cumulative), ...r.map((x) => x.cumulative), p.expanded])].sort((u, v) => u - v);
  const val = (c: number) => (c === Infinity ? null : Number(c.toFixed(4)));
  const data = xs.map((x) => ({ x, ara: val(costWithin(a, x)), restarted: val(costWithin(r, x)), plain: val(x >= p.expanded ? p.cost : Infinity) }));
  const name = { ara: "ARA*", restarted: t("restarted weighted A*", "重新开始的加权 A*"), plain: t("A* (weight 1)", "A*（权重 1）") };
  return (
    <div
      className="space-y-2 border border-line p-3"
      data-ara={`${JPS_DENSITIES[di]}|${m + 1}|${found ? p.cost.toFixed(4) : "none"}|ara ${a.map((x) => x.expanded).join(",")}|restarted ${r.map((x) => x.expanded).join(",")}|${p.expanded}|${pass}`}
    >
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("obstacles on the map", "地图上的障碍")}</span>
          <select className={`${selectClass} max-w-full`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
            {JPS_DENSITIES.map((dd, i) => (
              <option key={dd} value={i}>
                {`${Math.round(100 * dd)}%`}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <Slider label={t("map for ARA*", "ARA* 的地图")} value={m} min={0} max={MAPS_SHOWN - 1} onChange={setM} format={(v) => t(`${v + 1} (seed ${JPS_SEED + 1000 * di + v + 1})`, `${v + 1}（种子 ${JPS_SEED + 1000 * di + v + 1}）`)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("ARA* pass shown", "显示的 ARA* 轮次")} value={pass} min={1} max={a.length} onChange={(v) => setPass({ key, pass: v })} />
        </div>
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Passes", "各轮")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-16`}>{t("weight ε", "权重 ε")}</th>
              <th className={head}>{t("ARA*: expanded", "ARA*：扩展")}</th>
              <th className={head}>{t("ARA*: total", "ARA*：累计")}</th>
              <th className={head}>{t("ARA*: cost", "ARA*：代价")}</th>
              <th className={head}>{t("ARA*: bound ε'", "ARA*：界 ε'")}</th>
              <th className={head}>{t("restarted: expanded", "重新开始：扩展")}</th>
              <th className={head}>{t("restarted: total", "重新开始：累计")}</th>
              <th className={head}>{t("restarted: cost", "重新开始：代价")}</th>
              <th className={head}>{t("restarted: bound ε'", "重新开始：界 ε'")}</th>
            </tr>
          </thead>
          <tbody>
            {ARA_WEIGHTS.map((w, k) => {
              const x = a[k];
              const y = r[k];
              if (!x && !y) return null;
              return (
                <tr key={w} className={`border-t border-line ${k === pass - 1 ? "text-accent" : ""}`}>
                  <td className={cell}>{w}</td>
                  <td className={cell}>{x ? x.expanded : "–"}</td>
                  <td className={cell}>{x ? x.cumulative : "–"}</td>
                  <td className={cell}>{x ? fmt(x.cost) : "–"}</td>
                  <td className={cell}>{x ? fmt(x.bound) : "–"}</td>
                  <td className={cell}>{y ? y.expanded : "–"}</td>
                  <td className={cell}>{y ? y.cumulative : "–"}</td>
                  <td className={cell}>{y ? fmt(y.cost) : "–"}</td>
                  <td className={cell}>{y ? fmt(y.bound) : "–"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <figure className="space-y-1">
          <MapView
            map={map}
            label={t(`ARA* pass ${pass}: ${cur.expanded} cells expanded`, `ARA* 第 ${pass} 轮：扩展了 ${cur.expanded} 个格子`)}
            marks={[
              { cells: earlier, color: "var(--unvisited)" },
              { cells: new Set(cur.order), color: "var(--explored)" },
              { cells: new Set(cur.path), color: "var(--solution)" },
            ]}
          />
          <figcaption className="font-mono text-[11px] text-muted">
            {t(
              `ARA* pass ${pass} (weight ${cur.weight}): cells expanded in earlier passes only (grey), expanded in this pass (muted green), the path at the end of the pass (bright green)`,
              `ARA* 第 ${pass} 轮（权重 ${cur.weight}）：只在前几轮扩展过的格子（灰），本轮扩展的（浅绿），本轮结束时的路径（亮绿）`,
            )}
          </figcaption>
        </figure>
        <figure className="space-y-1">
          {rCur ? (
            <MapView
              map={map}
              label={t(`restarted weighted A* at weight ${rCur.weight}: ${rCur.expanded} cells expanded`, `权重 ${rCur.weight} 的重新开始加权 A*：扩展了 ${rCur.expanded} 个格子`)}
              marks={[
                { cells: new Set(rCur.order), color: "var(--explored)" },
                { cells: new Set(rCur.path), color: "var(--solution)" },
              ]}
            />
          ) : null}
          <figcaption className="font-mono text-[11px] text-muted">
            {rCur
              ? t(`weighted A* from scratch at weight ${rCur.weight}: expanded cells (muted green) and its path (bright green)`, `权重 ${rCur.weight} 的从头加权 A*：被扩展的格子（浅绿）和它的路径（亮绿）`)
              : t("Restarting had already proved its path optimal by this weight.", "到这个权重时，重新开始的搜索已经证明了它的路径最优。")}
          </figcaption>
        </figure>
      </div>
      <p className="text-sm">
        {found
          ? t(
              `Pass ${pass} started from ${cur.seeded} cell${cur.seeded === 1 ? "" : "s"} on the open list, expanded ${cur.expanded} and left a path of cost ${fmt(cur.cost)} with bound ${fmt(cur.bound)}${cur.expanded === 0 ? ": the path already met the stopping test at this weight, so the pass did nothing" : ""}. ARA* proved the optimal cost ${fmt(p.cost)} after ${a[a.length - 1].cumulative} expansions in all; restarting took ${r[r.length - 1].cumulative} and plain A* ${p.expanded}.`,
              `第 ${pass} 轮开始时开放列表中有 ${cur.seeded} 个格子，扩展了 ${cur.expanded} 个，留下一条代价为 ${fmt(cur.cost)}、界为 ${fmt(cur.bound)} 的路径${cur.expanded === 0 ? "：在这个权重下路径已经满足停止条件，所以这一轮什么也没做" : ""}。ARA* 总共扩展 ${a[a.length - 1].cumulative} 次后证明了最优代价 ${fmt(p.cost)}；重新开始用了 ${r[r.length - 1].cumulative} 次，普通 A* 用了 ${p.expanded} 次。`,
            )
          : t("The goal is walled off: every search empties its open list without a path.", "目标被墙围住了：每种搜索都在开放列表清空时仍没有路径。")}
      </p>
      {found && (
        <div className="h-60 w-full">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 8, right: 12, bottom: 14, left: 4 }} title={t("Best path cost by number of expansions", "按扩展次数的最好路径代价")} desc={t("For ARA*, restarted weighted A* and plain A* on this map: the cost of the best path each has finished after a given number of expansions, with no line before its first path." + CHART_KEYS.en, "在这张地图上，ARA*、重新开始的加权 A* 和普通 A* 在给定扩展次数之后已完成的最好路径的代价；第一条路径之前没有线。" + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
              <XAxis dataKey="x" type="number" domain={[0, xs[xs.length - 1]]} stroke="var(--muted)" fontSize={11} label={{ value: t("expansions", "扩展次数"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
              <YAxis domain={["auto", "auto"]} stroke="var(--muted)" fontSize={11} label={{ value: t("path cost", "路径代价"), angle: -90, position: "insideLeft", fill: "var(--muted)", fontSize: 11, dy: 30 }} />
              <Tooltip {...tooltipStyle} labelFormatter={(l) => t(`${l} expansions`, `${l} 次扩展`)} />
              <Legend verticalAlign="top" itemSorter={null} wrapperStyle={{ fontSize: 11, paddingBottom: 6 }} formatter={(value) => <span style={{ color: "var(--text)" }}>{value}</span>} />
              {(["ara", "restarted", "plain"] as const).map((k) => (
                <Line key={k} type="stepAfter" dataKey={k} name={name[k]} stroke={COLOR[k]} strokeWidth={2} strokeDasharray={DASH[k]} dot={false} isAnimationActive={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

/** The three searches over the same seeded maps as the jump point search table. */
export function AraTable({ rows = ARA_RECORDED }: { rows?: AraRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const d3 = rows[3];
  const worse = rows.reduce((s, r) => s + r.restartWorse, 0);
  const reach = rows.reduce((s, r) => s + (r.density > 0 ? r.reachable : 0), 0);
  return (
    <div className="space-y-2" data-ara-table={rows.map((r) => `${r.density}:${r.reachable}/${r.plain}/${r.ara}/${r.restarted}/${r.araByBudget}/${r.plainByBudget}/${r.boundViolations}/${r.costMismatch}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("ARA* table", "ARA* 表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-20`}>{t("obstacles", "障碍")}</th>
              <th className={head}>{t("maps with a path", "有路径的地图")}</th>
              <th className={head}>{t("to prove optimal: A*", "证明最优：A*")}</th>
              <th className={head}>{t("to prove optimal: ARA*", "证明最优：ARA*")}</th>
              <th className={head}>{t("to prove optimal: restarted", "证明最优：重新开始")}</th>
              <th className={head}>{t("ARA* below A*", "ARA* 少于 A*")}</th>
              <th className={head}>{t("first pass: cost / optimal", "第一轮：代价 / 最优")}</th>
              <th className={head}>{t("first pass: bound", "第一轮：界")}</th>
              <th className={head}>{t(`path by ${ARA_BUDGET}: ARA*`, `${ARA_BUDGET} 次内有路径：ARA*`)}</th>
              <th className={head}>{t(`path by ${ARA_BUDGET}: A*`, `${ARA_BUDGET} 次内有路径：A*`)}</th>
              <th className={head}>{t("restart got worse", "重新开始变差")}</th>
              <th className={head}>{t("bound broken", "界被违反")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.density} className="border-t border-line">
                <td className={cell}>{`${Math.round(100 * r.density)}%`}</td>
                <td className={cell}>{`${r.reachable}/${JPS_MAPS}`}</td>
                <td className={cell}>{r.plain.toFixed(1)}</td>
                <td className={cell}>{r.ara.toFixed(1)}</td>
                <td className={cell}>{r.restarted.toFixed(1)}</td>
                <td className={cell}>{`${r.araBelowPlain}/${r.reachable}`}</td>
                <td className={cell}>{r.firstRatio.toFixed(3)}</td>
                <td className={cell}>{r.firstBound.toFixed(3)}</td>
                <td className={cell}>{`${r.araByBudget}/${r.reachable}`}</td>
                <td className={cell}>{`${r.plainByBudget}/${r.reachable}`}</td>
                <td className={cell}>{`${r.restartWorse}/${r.reachable}`}</td>
                <td className={cell}>{r.boundViolations}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `The ${JPS_MAPS} seeded maps per row of the jump point search table; weights ${WEIGHTS_TEXT}, each method stopping at the first pass whose bound is 1; to prove optimal: mean expansions over all passes; first pass: weight ${ARA_WEIGHTS[0]}, the same for ARA* and restarting; path by ${ARA_BUDGET}: maps where a finished pass had a path within ${ARA_BUDGET} expansions; restart got worse: maps where a restarted pass at a lower weight found a costlier path than the pass before; bound broken: passes whose cost exceeded bound × optimal cost (every final cost was optimal).`,
          `每行使用跳点搜索表中的 ${JPS_MAPS} 张带种子地图；权重 ${WEIGHTS_TEXT}，每种方法在界第一次为 1 的那一轮停止；证明最优：所有轮次扩展次数之和的平均；第一轮：权重 ${ARA_WEIGHTS[0]}，ARA* 与重新开始相同；${ARA_BUDGET} 次内有路径：在 ${ARA_BUDGET} 次扩展内已有一轮完成并给出路径的地图数；重新开始变差：较低权重的重新开始轮次找到的路径比上一轮更贵的地图数；界被违反：代价超过 界 × 最优代价 的轮次数（每个最终代价都是最优的）。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `Compared with restarting, reusing the search cuts the cost of getting all the way to a proof by half or more (${d3.ara.toFixed(1)} against ${d3.restarted.toFixed(1)} at ${Math.round(100 * d3.density)}%), but it is not free compared with plain A*: on maps with obstacles ARA* needed 5% to 20% more expansions in total and beat A* on few maps. The anytime search pays off when there may be no time for the proof: after ${ARA_BUDGET} expansions ARA* had a path on every map with up to ${Math.round(100 * rows[2].density)}% obstacles and on ${d3.araByBudget} of ${d3.reachable} at ${Math.round(100 * d3.density)}%, typically 2% to 4% above optimal, while A* almost never had one. The reported bound is honest but cautious: at ${Math.round(100 * d3.density)}% the first pass promised at most ${d3.firstBound.toFixed(3)} times the optimum and delivered ${d3.firstRatio.toFixed(3)} on average. Restarting does not even get better steadily: on ${worse} of the ${reach} maps with obstacles, a lower weight led weighted A* to a costlier path than the weight before, because a fresh search with another weight explores in another order and can settle on another suboptimal path. ARA* never reports a worse path than it has, since g(goal) only goes down.`,
          `与重新开始相比，重用搜索把一直做到证明所需的代价减少一半或更多（${Math.round(100 * d3.density)}% 时为 ${d3.ara.toFixed(1)} 对 ${d3.restarted.toFixed(1)}），但与普通 A* 相比并不免费：在有障碍的地图上，ARA* 总共多用了 5% 到 20% 的扩展，而且只在少数地图上胜过 A*。当可能来不及完成证明时，随时可用的搜索才划算：${ARA_BUDGET} 次扩展之后，ARA* 在障碍不超过 ${Math.round(100 * rows[2].density)}% 的每张地图上都有路径，在 ${Math.round(100 * d3.density)}% 时 ${d3.reachable} 张中有 ${d3.araByBudget} 张有路径，通常只比最优高 2% 到 4%，而 A* 几乎从来没有。报告的界是可靠的但偏保守：${Math.round(100 * d3.density)}% 时第一轮承诺至多为最优的 ${d3.firstBound.toFixed(3)} 倍，实际平均为 ${d3.firstRatio.toFixed(3)} 倍。重新开始甚至不会稳定地变好：在 ${reach} 张有障碍的地图中有 ${worse} 张，较低的权重让加权 A* 找到了比上一个权重更贵的路径，因为用另一个权重的全新搜索会以另一种顺序探索，可能停在另一条次优路径上。ARA* 报告的路径从不会变差，因为 g(goal) 只会下降。`,
        )}
      </p>
    </div>
  );
}
