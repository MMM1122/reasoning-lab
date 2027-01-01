"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { altQueries, astarWith } from "@/lib/algorithms/alt";
import { buildAbstract, hpaQuery, CLUSTER, HPA_MAPS, HPA_QUERIES, HPA_WIDE, type HpaRow } from "@/lib/algorithms/hpa";
import { octile, randomMap, type GridMap, JPS_DENSITIES, JPS_SEED } from "@/lib/algorithms/jps";

/** hpaRow(di) for every density (4 d.p.); recomputed by a unit test. */
export const HPA_RECORDED: HpaRow[] = [
  { density: 0, queries: 600, nodes: 60, edges: 132, buildExpanded: 3840, astarExpanded: 34.7767, abstractExpanded: 7.6483, insertExpanded: 128, meanRatio: 1.0931, maxRatio: 2.6213, optimal: 91, missed: 0 },
  { density: 0.1, queries: 600, nodes: 100.4667, edges: 336.5333, buildExpanded: 5731.7, astarExpanded: 42.5483, abstractExpanded: 11.5933, insertExpanded: 115.2017, meanRatio: 1.0791, maxRatio: 3, optimal: 125, missed: 0 },
  { density: 0.2, queries: 600, nodes: 106.6, edges: 345.7333, buildExpanded: 5016.6, astarExpanded: 70.0133, abstractExpanded: 16.88, insertExpanded: 98.2433, meanRatio: 1.0609, maxRatio: 1.8284, optimal: 128, missed: 0 },
  { density: 0.3, queries: 600, nodes: 104.4333, edges: 268.1333, buildExpanded: 3606.2333, astarExpanded: 100.4717, abstractExpanded: 21.265, insertExpanded: 77.7117, meanRatio: 1.0489, maxRatio: 2.0711, optimal: 183, missed: 0 },
];

const MAPS_SHOWN = 30;
const CELL = 10;

function HpaView({ map, label, transitions, lines }: { map: GridMap; label: string; transitions: number[]; lines: { path: number[]; color: string; dash?: string }[] }) {
  const cx = (i: number) => ((i % map.w) + 0.5) * CELL;
  const cy = (i: number) => (Math.floor(i / map.w) + 0.5) * CELL;
  const W = map.w * CELL;
  const H = map.h * CELL;
  const borders: number[] = [];
  for (let k = CLUSTER; k < map.w; k += CLUSTER) borders.push(k * CELL);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[22rem] border border-line" role="img" aria-label={label}>
      {Array.from(map.blocked, (b, i) =>
        b ? <rect key={`b${i}`} x={(i % map.w) * CELL} y={Math.floor(i / map.w) * CELL} width={CELL} height={CELL} fill="var(--text)" opacity={0.75} /> : null,
      )}
      {borders.map((x) => (
        <g key={x}>
          <line x1={x} y1={0} x2={x} y2={H} stroke="var(--accent)" strokeWidth={1} opacity={0.6} />
          <line x1={0} y1={x} x2={W} y2={x} stroke="var(--accent)" strokeWidth={1} opacity={0.6} />
        </g>
      ))}
      {transitions.map((i) => (
        <rect key={`t${i}`} x={(i % map.w) * CELL + 2} y={Math.floor(i / map.w) * CELL + 2} width={CELL - 4} height={CELL - 4} fill="var(--current)" />
      ))}
      {lines.map(({ path, color, dash }, k) => (
        <polyline key={k} points={path.map((i) => `${cx(i)},${cy(i)}`).join(" ")} fill="none" stroke={color} strokeWidth={2} strokeDasharray={dash} strokeLinejoin="round" />
      ))}
    </svg>
  );
}

/** HPA* against A* on the seeded maps. */
export function HpaLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const d = HPA_RECORDED[2];
  const work = d.abstractExpanded + d.insertExpanded;
  const ratio = work / d.astarExpanded;
  const answer = ratio < 0.17 ? 0 : ratio < 0.5 ? 1 : 2;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-hpa-lab>
      <h3 className="font-medium">{t("Hierarchical pathfinding: plan between rooms, then inside them", "分层寻路：先在区域之间规划，再在区域内部规划")}</h3>
      <p className="text-sm">
        {t(
          `A person crossing a city plans the districts first and the streets later. HPA* does the same on a grid map. It cuts the map into ${CLUSTER} × ${CLUSTER} clusters, finds the gaps (entrances) in each border between clusters, and precomputes the true distances between the gap cells inside every cluster. That gives a small abstract graph. A query links the start and goal into it, searches the abstract graph with A*, and then fills in the cells of each abstract step from the stored paths.`,
          `一个人穿越城市时，会先规划经过哪些区，再规划具体街道。HPA* 在网格地图上做同样的事。它把地图切成 ${CLUSTER} × ${CLUSTER} 的簇（cluster），找出簇之间每条边界上的缺口（入口，entrance），并预先计算每个簇内部缺口格子之间的真实距离。这样得到一个小的抽象图（abstract graph）。一次查询把起点和目标接入抽象图，用 A* 搜索抽象图，然后用存下的路径填出每个抽象步骤的格子。`,
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Entrance: a maximal run of border positions where the cells on both sides are free. One shorter than ${HPA_WIDE} gets one transition (a pair of cells across the border) at its middle; a longer one gets two, at its ends. Transition cells in the same cluster are linked by their true distance using only that cluster's cells, found by uniform-cost search; the two cells of a transition are linked by one straight step. The start and goal are linked in by uniform-cost searches inside their own clusters. Every link's cost is exact, so the refined path's length is what HPA* reports, but it can be longer than the optimum because it must cross each border at a transition. HPA* is from Botea, Müller and Schaeffer (2004); this version does not smooth the refined path.`,
          `入口：边界上两侧格子都空闲的最长连续位置段。短于 ${HPA_WIDE} 的入口在中间得到一个转换点（transition，跨越边界的一对格子）；更长的入口在两端得到两个。同一簇中的转换格子之间用只经过该簇格子的真实距离相连，由一致代价搜索求得；转换点的两个格子之间用一个直步相连。起点和目标通过各自簇内的一致代价搜索接入。每条连接的代价都是精确的，所以 HPA* 报告的就是细化后路径的长度，但它可能比最优路径长，因为它必须在转换点穿过每条边界。HPA* 来自 Botea、Müller 与 Schaeffer（2004）；这个版本不对细化后的路径做平滑。`,
        )}
      </p>
      <HpaExplorer />
      <Predict
        question={{
          en: `On maps with ${Math.round(100 * d.density)}% obstacles, A* expands ${d.astarExpanded.toFixed(1)} cells per query (${d.queries} seeded queries). HPA*'s abstract graph has about ${Math.round(d.nodes)} nodes. How much work does an HPA* query do, counting abstract nodes expanded plus cells expanded to link the start and goal?`,
          zh: `在障碍为 ${Math.round(100 * d.density)}% 的地图上，A* 每次查询扩展 ${d.astarExpanded.toFixed(1)} 个格子（${d.queries} 个带种子查询）。HPA* 的抽象图约有 ${Math.round(d.nodes)} 个节点。一次 HPA* 查询要做多少工作（抽象节点扩展数加上接入起点和目标时扩展的格子数）？`,
        }}
        options={[
          { en: "About a tenth of A*'s", zh: "大约是 A* 的十分之一" },
          { en: "About a quarter", zh: "大约四分之一" },
          { en: "More than A*", zh: "比 A* 多" },
        ]}
        answer={answer}
        explanation={{
          en: `More than A*: ${d.abstractExpanded.toFixed(1)} abstract nodes plus ${d.insertExpanded.toFixed(1)} cells, ${work.toFixed(1)} in all, ${ratio.toFixed(2)} times A*'s ${d.astarExpanded.toFixed(1)}. The abstract search itself is cheap, but linking the start and goal searches their two clusters, up to ${2 * CLUSTER * CLUSTER} cells, and on a ${randomMap(0, 0).w} × ${randomMap(0, 0).w} map most paths are short enough that A* needs fewer. The paths were also ${(100 * (d.meanRatio - 1)).toFixed(1)}% longer than optimal on average. Hierarchy is meant for maps much larger than a few clusters, where A* would expand thousands of cells and the linking cost stays the same.`,
          zh: `比 A* 多：${d.abstractExpanded.toFixed(1)} 个抽象节点加 ${d.insertExpanded.toFixed(1)} 个格子，共 ${work.toFixed(1)}，是 A* 的 ${d.astarExpanded.toFixed(1)} 的 ${ratio.toFixed(2)} 倍。抽象搜索本身很便宜，但接入起点和目标要搜索它们所在的两个簇，最多 ${2 * CLUSTER * CLUSTER} 个格子，而在 ${randomMap(0, 0).w} × ${randomMap(0, 0).w} 的地图上，多数路径短到 A* 需要的更少。路径平均也比最优长 ${(100 * (d.meanRatio - 1)).toFixed(1)}%。分层是为比几个簇大得多的地图设计的：那里 A* 要扩展成千上万个格子，而接入代价保持不变。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <HpaTable />}
    </div>
  );
}

/** One seeded map and query: the clusters, transitions and both paths. */
export function HpaExplorer({ initialDensity = 2, initialMap = 1, initialQuery = 6 }: { initialDensity?: number; initialMap?: number; initialQuery?: number }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const [m, setM] = useState(initialMap);
  const [q, setQ] = useState(initialQuery);
  const map = randomMap(di, m);
  const G = buildAbstract(map);
  const queries = altQueries(map, di, m, HPA_QUERIES);
  const [s, g] = queries[Math.min(q, queries.length - 1)];
  const a = astarWith(map, s, g, (x) => octile(map, x, g));
  const r = hpaQuery(map, G, s, g);
  const edges = [...G.edges.values()].reduce((x, l) => x + l.length, 0) / 2;
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const rc = (i: number) => `(${Math.floor(i / map.w)}, ${i % map.w})`;
  return (
    <div className="space-y-2 border border-line p-3" data-hpa={`${JPS_DENSITIES[di]}|${m + 1}|${q + 1}|${G.entrances.length},${G.nodes.length},${edges},${G.buildExpanded}|${a.cost.toFixed(4)},${a.expanded}|${r.cost.toFixed(4)},${r.abstractPath.length},${r.abstractExpanded},${r.insertExpanded}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("obstacles on the clustered map", "分簇地图上的障碍")}</span>
          <select className={`${selectClass} max-w-full`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
            {JPS_DENSITIES.map((dd, i) => (
              <option key={dd} value={i}>
                {`${Math.round(100 * dd)}%`}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <Slider label={t("map for clusters", "分簇的地图")} value={m} min={0} max={MAPS_SHOWN - 1} onChange={setM} format={(v) => t(`${v + 1} (seed ${JPS_SEED + 1000 * di + v + 1})`, `${v + 1}（种子 ${JPS_SEED + 1000 * di + v + 1}）`)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("query across clusters", "跨簇的查询")} value={q} min={0} max={HPA_QUERIES - 1} onChange={setQ} format={(v) => t(`${v + 1}: ${rc(queries[v][0])} to ${rc(queries[v][1])}`, `${v + 1}：${rc(queries[v][0])} 到 ${rc(queries[v][1])}`)} />
        </div>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("Cells are written (row, column), counted from 0 at the top left.", "格子写作（行, 列），从左上角的 0 开始计数。")}</p>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("HPA* against A*", "HPA* 与 A* 的比较")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className={`${head} min-w-36`}>{t("search", "搜索")}</th>
              <th className={head}>{t("path cost", "路径代价")}</th>
              <th className={head}>{t("work per query", "每次查询的工作")}</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-line">
              <td className={cell}>A*</td>
              <td className={cell}>{a.cost.toFixed(4)}</td>
              <td className={cell}>{t(`${a.expanded} cells expanded`, `扩展 ${a.expanded} 个格子`)}</td>
            </tr>
            <tr className="border-t border-line">
              <td className={cell}>HPA*</td>
              <td className={cell}>{r.cost.toFixed(4)}</td>
              <td className={cell}>{t(`${r.abstractExpanded} abstract nodes + ${r.insertExpanded} cells to link start and goal`, `${r.abstractExpanded} 个抽象节点 + 接入起点和目标的 ${r.insertExpanded} 个格子`)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          `This map has ${G.entrances.length} entrances and an abstract graph of ${G.nodes.length} transition cells and ${edges} links, built once with ${G.buildExpanded} cell expansions. From ${rc(s)} to ${rc(g)}, the abstract path has ${r.abstractPath.length} points; refined, it costs ${r.cost.toFixed(4)}${r.cost > a.cost + 1e-9 ? `, ${(100 * (r.cost / a.cost - 1)).toFixed(1)}% more than A*'s ${a.cost.toFixed(4)}` : `, the same as A*`}.`,
          `这张地图有 ${G.entrances.length} 个入口，抽象图有 ${G.nodes.length} 个转换格子和 ${edges} 条连接，一次性用 ${G.buildExpanded} 次格子扩展建成。从 ${rc(s)} 到 ${rc(g)}，抽象路径有 ${r.abstractPath.length} 个点；细化后代价为 ${r.cost.toFixed(4)}${r.cost > a.cost + 1e-9 ? `，比 A* 的 ${a.cost.toFixed(4)} 多 ${(100 * (r.cost / a.cost - 1)).toFixed(1)}%` : `，与 A* 相同`}。`,
        )}
      </p>
      <figure className="space-y-1">
        <HpaView
          map={map}
          label={t(`clusters, ${G.nodes.length} transition cells, HPA*'s path and A*'s path`, `簇、${G.nodes.length} 个转换格子、HPA* 的路径和 A* 的路径`)}
          transitions={G.nodes}
          lines={[
            { path: a.path, color: "var(--muted)", dash: "3 3" },
            { path: r.abstractPath, color: "var(--series-1)", dash: "1 3" },
            { path: r.path, color: "var(--solution)" },
          ]}
        />
        <figcaption className="font-mono text-[11px] text-muted">
          {t(
            "cluster borders (thin green lines), transition cells (amber), the abstract path (blue dots), HPA*'s refined path (bright green) and A*'s path (grey, dashed)",
            "簇边界（细绿线）、转换格子（琥珀色）、抽象路径（蓝点）、HPA* 细化后的路径（亮绿）和 A* 的路径（灰色虚线）",
          )}
        </figcaption>
      </figure>
    </div>
  );
}

/** HPA* against A* over the seeded maps and queries. */
export function HpaTable({ rows = HPA_RECORDED }: { rows?: HpaRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  return (
    <div className="space-y-2" data-hpa-table={rows.map((r) => `${r.density}:${r.astarExpanded}/${r.abstractExpanded}/${r.insertExpanded}/${r.meanRatio}/${r.optimal}/${r.missed}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("HPA* table", "HPA* 表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-20`}>{t("obstacles", "障碍")}</th>
              <th className={head}>{t("abstract nodes / links", "抽象节点 / 连接")}</th>
              <th className={head}>{t("build expansions", "建图扩展数")}</th>
              <th className={head}>{t("A* per query", "A* 每次查询")}</th>
              <th className={head}>{t("HPA* abstract + linking", "HPA* 抽象 + 接入")}</th>
              <th className={head}>{t("HPA* length / optimal: mean, worst", "HPA* 长度 / 最优：平均、最差")}</th>
              <th className={head}>{t("optimal paths", "最优路径")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.density} className="border-t border-line">
                <td className={cell}>{`${Math.round(100 * r.density)}%`}</td>
                <td className={cell}>{`${r.nodes.toFixed(1)} / ${r.edges.toFixed(1)}`}</td>
                <td className={cell}>{r.buildExpanded.toFixed(0)}</td>
                <td className={cell}>{r.astarExpanded.toFixed(1)}</td>
                <td className={cell}>{`${r.abstractExpanded.toFixed(1)} + ${r.insertExpanded.toFixed(1)}`}</td>
                <td className={cell}>{`${r.meanRatio.toFixed(3)}, ${r.maxRatio.toFixed(3)}`}</td>
                <td className={cell}>{`${r.optimal}/${r.queries}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${HPA_MAPS} seeded maps per row, ${HPA_QUERIES} seeded queries each in the largest free region (the landmark lab's queries). Means per map for the graph and per query for the work. HPA* found a path on exactly the queries A* did.`,
          `每行 ${HPA_MAPS} 张带种子地图，每张在最大空闲区域中有 ${HPA_QUERIES} 个带种子查询（与地标实验的查询相同）。抽象图按每张地图取平均，工作量按每次查询取平均。HPA* 恰好在 A* 找到路径的那些查询上找到了路径。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "On these small maps the hierarchy does not pay. Its paths were 5 to 9 per cent longer than optimal on average, and up to three times as long on short queries whose start and goal sit near a border but far from its transitions. Its work per query was dominated by linking the start and goal into the graph, which costs about the same whatever the distance, so it exceeded A*'s work except at 30% obstacles, where the two were about equal. What the hierarchy buys is that the abstract search stays small while the map grows: A*'s work grows with the path, HPA*'s linking cost does not. Botea and colleagues reported much faster searches than A*, with paths close to optimal after smoothing, on much larger game maps.",
          "在这些小地图上，分层并不划算。它的路径平均比最优长 5% 到 9%；对于起点和目标靠近边界、却离转换点很远的短查询，路径最长可达三倍。它每次查询的工作主要花在把起点和目标接入抽象图上，而这一代价与距离无关，所以除了障碍为 30% 时两者大致相当之外，它都比 A* 的工作多。分层换来的是：地图变大时抽象搜索仍然很小；A* 的工作随路径增长，而 HPA* 的接入代价不会。Botea 等人在大得多的游戏地图上报告了比 A* 快得多的搜索，平滑后的路径接近最优。",
        )}
      </p>
    </div>
  );
}
