"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { biAstar, uniAstar, type BiRow } from "@/lib/algorithms/biAstar";
import { randomMap, JPS_DENSITIES, JPS_MAPS, JPS_SEED, JPS_SIZE } from "@/lib/algorithms/jps";
import { MapView } from "./JpsLab";

/** biRow(di) for every density (4 d.p.); recomputed by a unit test. */
export const BI_RECORDED: BiRow[] = [
  { density: 0, reachable: 100, astar: 32, biAstar: 31, afterMeet: 0, firstNotBest: 0, biCheaper: 100, ucs: 1024, biUcs: 691, biUcsCheaper: 100, costMismatch: 0 },
  { density: 0.1, reachable: 98, astar: 180.3265, biAstar: 262.8061, afterMeet: 0.4885, firstNotBest: 52, biCheaper: 12, ucs: 922.398, biUcs: 677.2653, biUcsCheaper: 98, costMismatch: 0 },
  { density: 0.2, reachable: 82, astar: 295.8293, biAstar: 481.1341, afterMeet: 0.6156, firstNotBest: 56, biCheaper: 2, ucs: 814, biUcs: 595.8415, biUcsCheaper: 82, costMismatch: 0 },
  { density: 0.3, reachable: 59, astar: 338, biAstar: 561.5085, afterMeet: 0.6122, firstNotBest: 30, biCheaper: 2, ucs: 690.3051, biUcs: 456.1695, biUcsCheaper: 59, costMismatch: 0 },
];

const MAPS_SHOWN = 30;
const fmt = (x: number) => (x === Infinity ? "∞" : x.toFixed(4));

/** Bidirectional A* and bidirectional uniform-cost search against their one-directional versions. */
export function BiAstarLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const d = BI_RECORDED[2];
  const ratio = d.biAstar / d.astar;
  const answer = ratio < 0.75 ? 0 : ratio < 1.25 ? 1 : 2;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-bi-lab>
      <h3 className="font-medium">{t("Bidirectional A*: searching from both ends", "双向 A*：从两端同时搜索")}</h3>
      <p className="text-sm">
        {t(
          "Without a heuristic, a search from the start grows a disc of cells out to the goal's distance. Two searches, one from each end, that meet halfway grow two discs of half the radius, which can be far fewer cells. Bidirectional A* runs a forward A* towards the goal and a backward A* towards the start, expanding from whichever side has the smaller open list. When one side reaches a cell the other side has already reached, the two halves make a path. But the first path found this way need not be the cheapest, so the search goes on until nothing cheaper is possible.",
          "没有启发式时，从起点出发的搜索会长出一个半径达到目标距离的圆盘。从两端各出发一个搜索、在中途相遇，则长出两个半径减半的圆盘，格子可能少得多。双向 A*（bidirectional A*）同时运行一个朝目标的正向 A* 和一个朝起点的反向 A*，每次从开放列表较小的一侧扩展。当一侧到达另一侧已经到达过的格子时，两半就构成一条路径。但这样找到的第一条路径不一定最便宜，所以搜索会继续，直到不可能有更便宜的路径为止。",
        )}
      </p>
      <TeX block>{"\\mathrm{LB} = \\max\\big(f_{\\min}^{F},\\ f_{\\min}^{B},\\ g_{\\min}^{F} + g_{\\min}^{B} + \\varepsilon\\big)"}</TeX>
      <TeX block>{"\\mu \\le \\mathrm{LB}"}</TeX>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `The search stops once μ ≤ LB. μ: cost of the cheapest path found so far through a cell both sides have reached; f_min, g_min: the smallest f and g on each open list; ε = 1, the cheapest step. Any path not yet found still has a cell on each open list: its cost is at least that cell's f (the octile heuristic never overestimates), and the two cells are distinct and at least a step apart, so its cost is also at least g_min,F + g_min,B + ε. This bound is from the MM algorithm (Holte, Felner, Sharon and Sturtevant, 2016); Pohl's original rule (1971) used only the two f terms, which is enough for A* but leaves bidirectional uniform-cost search (h = 0) with nothing to stop it before one side has covered the whole distance. Same ${JPS_SIZE} × ${JPS_SIZE} maps as above; ties go to smaller f, then larger g, then the lower cell index.`,
          `当 μ ≤ LB 时搜索停止（stop）。μ：目前通过两侧都到达过的格子找到的最便宜路径的代价；f_min、g_min：每个开放列表上最小的 f 和 g；ε = 1，最便宜的一步。任何尚未找到的路径在每个开放列表上都还有一个格子：它的代价至少是那个格子的 f（八方向启发式从不高估），而且这两个格子不同、至少相隔一步，所以它的代价也至少为 g_min,F + g_min,B + ε。这个界来自 MM 算法（Holte、Felner、Sharon 与 Sturtevant，2016）；Pohl 最初的规则（1971）只用两个 f 项，这对 A* 足够，但对双向一致代价搜索（h = 0）而言，在一侧覆盖全部距离之前没有任何东西能让它停下。地图与上面相同（${JPS_SIZE} × ${JPS_SIZE}）；平局时优先 f 较小者，再优先 g 较大者，再优先格子编号较小者。`,
        )}
      </p>
      <BiExplorer />
      <Predict
        question={{
          en: `On the ${d.reachable} maps with ${Math.round(100 * d.density)}% obstacles that have a path, A* expands ${d.astar.toFixed(1)} cells on average. How many does bidirectional A* expand, both sides together?`,
          zh: `在 ${d.reachable} 张障碍为 ${Math.round(100 * d.density)}% 且有路径的地图上，A* 平均扩展 ${d.astar.toFixed(1)} 个格子。双向 A* 两侧合计扩展多少个？`,
        }}
        options={[
          { en: "About half as many: each side only goes halfway", zh: "大约一半：每一侧只走一半路" },
          { en: "About as many", zh: "差不多" },
          { en: "More than A*", zh: "比 A* 多" },
        ]}
        answer={answer}
        explanation={{
          en: `More: ${d.biAstar.toFixed(1)}, ${ratio.toFixed(2)} times A*, and fewer on only ${d.biCheaper} of ${d.reachable} maps. A* with a good heuristic does not grow a disc; it already searches a narrow band from start to goal, so there is little to halve. The two searches each head for the other end rather than for each other, and once they meet, the rest of the work goes into proving that no cheaper path exists: on average ${(100 * d.afterMeet).toFixed(1)}% of the expansions came after the first path was found, which was not the cheapest on ${d.firstNotBest} maps. Without a heuristic the picture flips: bidirectional uniform-cost search expanded ${d.biUcs.toFixed(1)} cells against ${d.ucs.toFixed(1)}.`,
          zh: `比 A* 多：${d.biAstar.toFixed(1)} 个，是 A* 的 ${ratio.toFixed(2)} 倍，在 ${d.reachable} 张地图中只有 ${d.biCheaper} 张更少。有好启发式的 A* 不会长出圆盘；它本来就只在起点到目标之间的窄带中搜索，没有多少可以减半的。两个搜索各自奔向对方的端点而不是奔向彼此，相遇之后，剩下的工作都用来证明不存在更便宜的路径：平均 ${(100 * d.afterMeet).toFixed(1)}% 的扩展发生在找到第一条路径之后，而在 ${d.firstNotBest} 张地图上第一条路径并不是最便宜的。没有启发式时情况反过来：双向一致代价搜索扩展 ${d.biUcs.toFixed(1)} 个格子，单向为 ${d.ucs.toFixed(1)} 个。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <BiTable />}
    </div>
  );
}

/** One seeded map: bidirectional A* expansion by expansion, beside A*. */
export function BiExplorer({ initialDensity = 2, initialMap = 4 }: { initialDensity?: number; initialMap?: number }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const [m, setM] = useState(initialMap);
  const map = randomMap(di, m);
  const b = biAstar(map);
  const a = uniAstar(map);
  const u = uniAstar(map, false);
  const bu = biAstar(map, false);
  const key = `${di}|${m}`;
  const [stepState, setStep] = useState<{ key: string; step: number } | null>(null);
  const step = stepState && stepState.key === key ? Math.min(stepState.step, b.expanded) : b.expanded;
  const shown = b.sequence.slice(0, step);
  const fwd = new Set(shown.filter((x) => x.forward).map((x) => x.cell));
  const bwd = new Set(shown.filter((x) => !x.forward).map((x) => x.cell));
  const done = step === b.expanded;
  const met = b.firstMeetAt >= 0 && step >= b.firstMeetAt;
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const rows: [string, number, number][] = [
    ["A*", a.cost, a.expanded],
    [t("bidirectional A*", "双向 A*"), b.cost, b.expanded],
    [t("uniform-cost search", "一致代价搜索"), u.cost, u.expanded],
    [t("bidirectional uniform-cost", "双向一致代价"), bu.cost, bu.expanded],
  ];
  return (
    <div className="space-y-2 border border-line p-3" data-bi={`${JPS_DENSITIES[di]}|${m + 1}|${fmt(b.cost)}|${a.expanded},${b.forward},${b.backward}|${b.firstMeetAt},${fmt(b.firstMeetCost)}|${u.expanded},${bu.expanded}|${step}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("obstacles on this map", "这张地图上的障碍")}</span>
          <select className={`${selectClass} max-w-full`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
            {JPS_DENSITIES.map((dd, i) => (
              <option key={dd} value={i}>
                {`${Math.round(100 * dd)}%`}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <Slider label={t("map for both directions", "双向搜索的地图")} value={m} min={0} max={MAPS_SHOWN - 1} onChange={setM} format={(v) => t(`${v + 1} (seed ${JPS_SEED + 1000 * di + v + 1})`, `${v + 1}（种子 ${JPS_SEED + 1000 * di + v + 1}）`)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("bidirectional expansions shown", "显示的双向扩展数")} value={step} min={0} max={b.expanded} onChange={(v) => setStep({ key, step: v })} />
        </div>
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Search effort in both directions", "双向搜索的开销")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className={`${head} min-w-44`}>{t("search", "搜索")}</th>
              <th className={head}>{t("path cost", "路径代价")}</th>
              <th className={head}>{t("expanded", "扩展数")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, c, e]) => (
              <tr key={label} className="border-t border-line">
                <td className={cell}>{label}</td>
                <td className={cell}>{c === Infinity ? t("no path", "无路径") : c.toFixed(4)}</td>
                <td className={cell}>{e}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <figure className="space-y-1">
          <MapView
            map={map}
            label={t(`bidirectional A* after ${step} of ${b.expanded} expansions`, `双向 A* 在 ${b.expanded} 次扩展中的前 ${step} 次之后`)}
            marks={[
              { cells: fwd, color: "var(--explored)" },
              { cells: bwd, color: "var(--frontier)" },
              { cells: new Set(done ? b.path : []), color: "var(--solution)" },
              { cells: new Set(met && b.meet >= 0 && done ? [b.meet] : []), color: "var(--current)" },
            ]}
          />
          <figcaption className="font-mono text-[11px] text-muted">
            {t(
              `bidirectional A* after ${step} of ${b.expanded} expansions: forward from the start (muted green), backward from the goal (blue); once done, the path (bright green) and the cell where its halves join (amber)`,
              `双向 A* 在 ${b.expanded} 次扩展中的前 ${step} 次之后：从起点正向（浅绿），从目标反向（蓝）；完成后显示路径（亮绿）和两半相接的格子（琥珀色）`,
            )}
          </figcaption>
        </figure>
        <figure className="space-y-1">
          <MapView
            map={map}
            label={t(`A*: ${a.expanded} cells expanded`, `A*：扩展了 ${a.expanded} 个格子`)}
            marks={[{ cells: new Set(a.order), color: "var(--explored)" }]}
          />
          <figcaption className="font-mono text-[11px] text-muted">{t("A* from the start alone: expanded cells (muted green)", "只从起点出发的 A*：被扩展的格子（浅绿）")}</figcaption>
        </figure>
      </div>
      <p className="text-sm">
        {b.cost === Infinity
          ? t(`The goal is walled off. The backward search ran out of cells after ${b.backward} expansions, which proves there is no path; A* had to expand ${a.expanded} cells to learn the same.`, `目标被墙围住了。反向搜索在 ${b.backward} 次扩展后就没有格子可扩展，这证明了没有路径；A* 要扩展 ${a.expanded} 个格子才能知道同样的事。`)
          : t(
              `The searches first joined after ${b.firstMeetAt} expansions, with a path of cost ${fmt(b.firstMeetCost)}. ${b.firstMeetCost > b.cost + 1e-9 ? `That was not the cheapest: the search went on and found ${fmt(b.cost)}` : "That was already the cheapest path"}, and stopped after ${b.expanded} expansions (${b.forward} forward, ${b.backward} backward) once no cheaper path was possible. A* expanded ${a.expanded}.`,
              `两个搜索在 ${b.firstMeetAt} 次扩展后第一次相接，路径代价为 ${fmt(b.firstMeetCost)}。${b.firstMeetCost > b.cost + 1e-9 ? `那不是最便宜的：搜索继续并找到了 ${fmt(b.cost)}` : "那已经是最便宜的路径"}，在不可能有更便宜路径时于 ${b.expanded} 次扩展后停止（正向 ${b.forward} 次，反向 ${b.backward} 次）。A* 扩展了 ${a.expanded} 次。`,
            )}
      </p>
    </div>
  );
}

/** Both directions against one, with and without the heuristic. */
export function BiTable({ rows = BI_RECORDED }: { rows?: BiRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  return (
    <div className="space-y-2" data-bi-table={rows.map((r) => `${r.density}:${r.reachable}/${r.astar}/${r.biAstar}/${r.ucs}/${r.biUcs}/${r.costMismatch}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Bidirectional search table", "双向搜索表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-20`}>{t("obstacles", "障碍")}</th>
              <th className={head}>{t("maps with a path", "有路径的地图")}</th>
              <th className={head}>{t("A*", "A*")}</th>
              <th className={head}>{t("bidirectional A*", "双向 A*")}</th>
              <th className={head}>{t("bidirectional fewer", "双向更少")}</th>
              <th className={head}>{t("after first path", "第一条路径之后")}</th>
              <th className={head}>{t("first path not cheapest", "第一条路径非最便宜")}</th>
              <th className={head}>{t("uniform-cost", "一致代价")}</th>
              <th className={head}>{t("bidirectional uniform-cost", "双向一致代价")}</th>
              <th className={head}>{t("cost differs", "代价不同")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.density} className="border-t border-line">
                <td className={cell}>{`${Math.round(100 * r.density)}%`}</td>
                <td className={cell}>{`${r.reachable}/${JPS_MAPS}`}</td>
                <td className={cell}>{r.astar.toFixed(1)}</td>
                <td className={cell}>{r.biAstar.toFixed(1)}</td>
                <td className={cell}>{`${r.biCheaper}/${r.reachable}`}</td>
                <td className={cell}>{`${(100 * r.afterMeet).toFixed(1)}%`}</td>
                <td className={cell}>{`${r.firstNotBest}/${r.reachable}`}</td>
                <td className={cell}>{r.ucs.toFixed(1)}</td>
                <td className={cell}>{r.biUcs.toFixed(1)}</td>
                <td className={cell}>{r.costMismatch}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${JPS_MAPS} seeded maps per row, means of cells expanded over the maps with a path (both sides together for the bidirectional searches); after first path: the mean share of bidirectional A*'s expansions made after its first complete path; first path not cheapest: maps where that first path cost more than the final one; cost differs: maps where any of the four searches disagrees with A*.`,
          `每行 ${JPS_MAPS} 张带种子地图，对有路径的地图取扩展格子数的平均（双向搜索为两侧合计）；第一条路径之后：双向 A* 在找到第一条完整路径之后所做扩展的平均占比；第一条路径非最便宜：第一条路径比最终路径更贵的地图数；代价不同：四种搜索中任何一种与 A* 不一致的地图数。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "Meeting in the middle pays off when the search would otherwise spread out: bidirectional uniform-cost search expanded a quarter to a third fewer cells than uniform-cost search, on every map with obstacles (the map's edges keep the saving below the ideal half). With the octile heuristic the one-directional A* is already narrow, and adding a second direction cost 1.46 to 1.66 times as many expansions: most of them were spent after the first path appeared, proving that nothing cheaper exists. On the empty maps both directions walk straight to each other and bidirectional A* is one expansion cheaper. This matches what Kaindl and Kainz (1997) reported for front-to-end bidirectional heuristic search, and it is why later work, such as MM, changed how the two sides are ordered rather than simply running A* from both ends.",
          "当搜索原本会向四周扩散时，在中间相遇才划算：在每张有障碍的地图上，双向一致代价搜索比一致代价搜索少扩展四分之一到三分之一的格子（地图边界让节省低于理想的一半）。有了八方向启发式，单向 A* 本来就很窄，再加一个方向反而要 1.46 到 1.66 倍的扩展：其中大部分花在第一条路径出现之后，用来证明不存在更便宜的路径。在空地图上两个方向直接走向对方，双向 A* 少一次扩展。这与 Kaindl 和 Kainz（1997）对前端到端点（front-to-end）双向启发式搜索的报告一致，也是为什么后来的工作（例如 MM）改变了两侧的排序方式，而不是简单地从两端都运行 A*。",
        )}
      </p>
    </div>
  );
}
