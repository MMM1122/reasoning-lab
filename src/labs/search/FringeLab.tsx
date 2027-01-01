"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { astarCounted, fringeSearch, idaTable, type FringeRow } from "@/lib/algorithms/fringe";
import { randomMap, JPS_DENSITIES, JPS_MAPS, JPS_SEED } from "@/lib/algorithms/jps";
import { MapView } from "./JpsLab";

/** fringeRow(di) for every density (4 d.p.); recomputed by a unit test. */
export const FRINGE_RECORDED: FringeRow[] = [
  { density: 0, reachable: 100, astar: 32, comparisons: 689, fringeExpanded: 32, fringeDistinct: 32, reexpanded: 0, fringeVisits: 154, passes: 1, ida: 32, idaIterations: 1, idaCapped: 0, fringeMore: 0, costMismatch: 0 },
  { density: 0.1, reachable: 98, astar: 180.3265, comparisons: 3321.5102, fringeExpanded: 207.3571, fringeDistinct: 207.3571, reexpanded: 0, fringeVisits: 606.8776, passes: 7.6939, ida: 2090.1939, idaIterations: 10.1837, idaCapped: 0, fringeMore: 86, costMismatch: 0 },
  { density: 0.2, reachable: 82, astar: 295.8293, comparisons: 4907.3659, fringeExpanded: 316.9024, fringeDistinct: 316.9024, reexpanded: 0, fringeVisits: 1155.1341, passes: 21.7927, ida: 16419.7561, idaIterations: 29.7561, idaCapped: 0, fringeMore: 80, costMismatch: 0 },
  { density: 0.3, reachable: 59, astar: 338, comparisons: 4350.6271, fringeExpanded: 346.1695, fringeDistinct: 346.1695, reexpanded: 0, fringeVisits: 1720.2373, passes: 52.6949, ida: 97165.678, idaIterations: 75.0508, idaCapped: 0, fringeMore: 58, costMismatch: 0 },
];

const MAPS_SHOWN = 30;
/** a smaller IDA* budget for the explorer, so a walled-off map does not freeze the page */
const EXPLORER_IDA_BUDGET = 300_000;
const PSEUDO = [
  { en: "limit ← h(start); fringe ← [start]", zh: "limit ← h(start)；fringe ← [start]" },
  { en: "repeat: fmin ← ∞; walk the fringe from the front", zh: "重复：fmin ← ∞；从前往后遍历 fringe" },
  { en: "  f ← g(n) + h(n); if f > limit: fmin ← min(fmin, f); leave n (later)", zh: "  f ← g(n) + h(n)；若 f > limit：fmin ← min(fmin, f)；保留 n（later）" },
  { en: "  if n = goal: return its path", zh: "  若 n = goal：返回路径" },
  { en: "  else (now): insert children with a better g right after n; remove n", zh: "  否则（now）：把 g 更好的子节点插到 n 后面；移除 n" },
  { en: "at the end of the list: limit ← fmin", zh: "到达列表末尾：limit ← fmin" },
];

/** Fringe search against A* and IDA* on the seeded grid maps. */
export function FringeLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const d = FRINGE_RECORDED[2];
  const ratio = d.fringeExpanded / d.astar;
  const answer = ratio < 1.3 ? 0 : ratio < 4 ? 1 : 2;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-fringe-lab>
      <h3 className="font-medium">{t("Fringe search: IDA*'s thresholds without the restarts", "边缘搜索：有 IDA* 的阈值、没有重启")}</h3>
      <p className="text-sm">
        {t(
          "IDA* saves memory by searching depth-first up to an f threshold, then raising the threshold and starting again from the start. On a grid, where many routes reach the same cell, each iteration repeats an enormous amount of work. Fringe search keeps the thresholds but remembers where it stopped: it keeps the cells on the edge of the search in one list, and each pass walks that list once, expanding the cells within the threshold (\"now\") and leaving the rest (\"later\") for the next pass. There is no priority queue, only a list whose insertions and removals take constant time.",
          "IDA* 通过在一个 f 阈值内做深度优先搜索来节省内存，然后提高阈值、从起点重新开始。在网格上，许多路线会到达同一个格子，每次迭代都会重复大量工作。边缘搜索（fringe search）保留阈值，但记住上次停在哪里：它把搜索边缘的格子放在一个列表中，每一遍（pass）把列表走一次，扩展阈值内的格子（now），把其余的（later）留给下一遍。没有优先队列，只有一个插入和删除都是常数时间的列表。",
        )}
      </p>
      <ol className="list-none space-y-0.5 pl-0 font-mono text-xs">
        {PSEUDO.map((line, i) => (
          <li key={i} className="whitespace-pre-wrap">{`${i + 1}  ${t(line.en, line.zh)}`}</li>
        ))}
      </ol>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `g(n): the cheapest cost to n found so far, kept in a cache with n's parent; h: the octile distance, which never overestimates; limit: the pass's threshold, which starts at h(start) and rises to the smallest f skipped in the pass before. As in IDA*, the threshold never exceeds the optimal cost, so the goal's g is optimal when a pass reaches it. Fringe search is from Björnsson, Enzenberger, Holte and Schaeffer (2005), who proposed it for pathfinding on game maps. IDA* here uses a transposition table: in each iteration it prunes a cell reached with a g no better than before. Same ${JPS_MAPS} maps per density as above; every search counts the goal as expanded.`,
          `g(n)：目前找到的到 n 的最便宜代价，与 n 的父节点一起存在缓存中；h：八方向距离，从不高估；limit：这一遍的阈值，从 h(start) 开始，每遍之后提高到上一遍跳过的最小 f。和 IDA* 一样，阈值从不超过最优代价，所以当某一遍到达目标时，目标的 g 是最优的。边缘搜索来自 Björnsson、Enzenberger、Holte 与 Schaeffer（2005），他们为游戏地图寻路提出了它。这里的 IDA* 使用置换表（transposition table）：每次迭代中，若到达某格子的 g 不比之前好就剪枝。每种密度使用与上面相同的 ${JPS_MAPS} 张地图；每种搜索都把目标计为一次扩展。`,
        )}
      </p>
      <FringeExplorer />
      <Predict
        question={{
          en: `On the ${d.reachable} maps with ${Math.round(100 * d.density)}% obstacles that have a path, A* expands ${d.astar.toFixed(1)} cells on average. Fringe search walks its whole list once per threshold, about ${Math.round(d.passes)} passes per map. How many cells does it expand?`,
          zh: `在 ${d.reachable} 张障碍为 ${Math.round(100 * d.density)}% 且有路径的地图上，A* 平均扩展 ${d.astar.toFixed(1)} 个格子。边缘搜索每个阈值都把整个列表走一遍，每张地图约 ${Math.round(d.passes)} 遍。它扩展多少个格子？`,
        }}
        options={[
          { en: "About as many as A*, slightly more", zh: "和 A* 差不多，略多一点" },
          { en: "Two or three times as many", zh: "两到三倍" },
          { en: "Ten times as many or more, like IDA*", zh: "十倍或更多，像 IDA* 一样" },
        ]}
        answer={answer}
        explanation={{
          en: `About as many: ${d.fringeExpanded.toFixed(1)}, ${ratio.toFixed(2)} times A*, and no cell was ever expanded twice. Re-walking the list costs visits, not expansions: a cell left for later is only looked at, about ${(d.fringeVisits / d.fringeExpanded).toFixed(1)} visits per expansion here. Both searches expand every cell whose f is below the optimal cost; they differ only on cells whose f equals it, which A* breaks towards deeper cells. IDA* with a transposition table, which restarts from the start each time, expanded ${d.ida.toFixed(0)}.`,
          zh: `差不多：${d.fringeExpanded.toFixed(1)} 个，是 A* 的 ${ratio.toFixed(2)} 倍，而且没有任何格子被扩展两次。重新遍历列表花费的是访问（visit），而不是扩展：留到 later 的格子只是被看一眼，这里大约每次扩展对应 ${(d.fringeVisits / d.fringeExpanded).toFixed(1)} 次访问。两种搜索都会扩展每个 f 低于最优代价的格子；它们只在 f 恰好等于最优代价的格子上不同，A* 在这些平局中偏向更深的格子。每次都从起点重新开始的带置换表 IDA* 扩展了 ${d.ida.toFixed(0)} 个。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <FringeTable />}
    </div>
  );
}

/** One seeded map: fringe search pass by pass, beside A*. */
export function FringeExplorer({ initialDensity = 2, initialMap = 4 }: { initialDensity?: number; initialMap?: number }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const [m, setM] = useState(initialMap);
  const map = randomMap(di, m);
  const f = fringeSearch(map);
  const a = astarCounted(map);
  const ida = idaTable(map, EXPLORER_IDA_BUDGET);
  const key = `${di}|${m}`;
  const last = f.passes.length - 1;
  const [passState, setPass] = useState<{ key: string; p: number } | null>(null);
  const p = passState && passState.key === key ? Math.min(passState.p, last) : last;
  const pass = f.passes[p];
  const done = p === last && f.cost < Infinity;
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const rows: [string, string, string][] = [
    ["A*", String(a.expanded), t(`${a.comparisons} heap comparisons`, `${a.comparisons} 次堆比较`)],
    [t("fringe search", "边缘搜索"), String(f.expanded), t(`${f.visits} list visits in ${f.passes.length} passes`, `${f.passes.length} 遍中 ${f.visits} 次列表访问`)],
    [t("IDA* with a transposition table", "带置换表的 IDA*"), ida.capped ? t(`over ${EXPLORER_IDA_BUDGET.toLocaleString("en-US")} (stopped)`, `超过 ${EXPLORER_IDA_BUDGET.toLocaleString("en-US")}（已停止）`) : String(ida.expanded), t(`${ida.iterations} iterations from the start`, `从起点开始的 ${ida.iterations} 次迭代`)],
  ];
  return (
    <div className="space-y-2 border border-line p-3" data-fringe={`${JPS_DENSITIES[di]}|${m + 1}|${f.cost === Infinity ? "∞" : f.cost.toFixed(4)}|${a.expanded},${a.comparisons}|${f.expanded},${f.visits},${f.passes.length}|${ida.capped ? "capped" : ida.expanded},${ida.iterations}|${p + 1}:${pass.limit.toFixed(4)}:${pass.expandedSoFar}:${pass.fringe.length}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("obstacles on the fringe map", "边缘搜索地图上的障碍")}</span>
          <select className={`${selectClass} max-w-full`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
            {JPS_DENSITIES.map((dd, i) => (
              <option key={dd} value={i}>
                {`${Math.round(100 * dd)}%`}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <Slider label={t("map for fringe search", "边缘搜索的地图")} value={m} min={0} max={MAPS_SHOWN - 1} onChange={setM} format={(v) => t(`${v + 1} (seed ${JPS_SEED + 1000 * di + v + 1})`, `${v + 1}（种子 ${JPS_SEED + 1000 * di + v + 1}）`)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("fringe pass shown", "显示的边缘搜索遍数")} value={p} min={0} max={last} onChange={(v) => setPass({ key, p: v })} format={(v) => t(`${v + 1} of ${last + 1}`, `第 ${v + 1} 遍，共 ${last + 1} 遍`)} />
        </div>
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Fringe search against A* and IDA*", "边缘搜索与 A*、IDA* 的比较")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className={`${head} min-w-36`}>{t("search", "搜索")}</th>
              <th className={head}>{t("expanded", "扩展数")}</th>
              <th className={head}>{t("other work", "其他工作")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, e, w]) => (
              <tr key={label} className="border-t border-line">
                <td className={cell}>{label}</td>
                <td className={cell}>{e}</td>
                <td className={cell}>{w}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {f.cost === Infinity
          ? t(
              `The goal is walled off: after ${f.passes.length} passes the list is empty, which proves there is no path. ${ida.capped ? `IDA* was stopped after ${EXPLORER_IDA_BUDGET.toLocaleString("en-US")} expansions without finding that out.` : `IDA* found it out after ${ida.expanded} expansions.`}`,
              `目标被墙围住了：${f.passes.length} 遍之后列表为空，这证明没有路径。${ida.capped ? `IDA* 在 ${EXPLORER_IDA_BUDGET.toLocaleString("en-US")} 次扩展后被停止，仍未发现这一点。` : `IDA* 在 ${ida.expanded} 次扩展后才发现这一点。`}`,
            )
          : t(
              `Pass ${p + 1} used the threshold ${pass.limit.toFixed(4)}. By its end ${pass.expandedSoFar} cells had been expanded, and ${pass.fringe.length} cells were waiting in the list for a higher threshold.${done ? ` This pass reached the goal: path cost ${f.cost.toFixed(4)}, the same as A*.` : ""}`,
              `第 ${p + 1} 遍使用阈值 ${pass.limit.toFixed(4)}。到这一遍结束时已扩展 ${pass.expandedSoFar} 个格子，列表中有 ${pass.fringe.length} 个格子在等待更高的阈值。${done ? `这一遍到达了目标：路径代价 ${f.cost.toFixed(4)}，与 A* 相同。` : ""}`,
            )}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <figure className="space-y-1">
          <MapView
            map={map}
            label={t(`fringe search after pass ${p + 1}: ${pass.expandedSoFar} expanded, ${pass.fringe.length} waiting`, `边缘搜索第 ${p + 1} 遍之后：扩展 ${pass.expandedSoFar} 个，等待 ${pass.fringe.length} 个`)}
            marks={[
              { cells: new Set(f.order.slice(0, pass.expandedSoFar)), color: "var(--explored)" },
              { cells: new Set(pass.fringe), color: "var(--frontier)" },
              { cells: new Set(done ? f.path : []), color: "var(--solution)" },
            ]}
          />
          <figcaption className="font-mono text-[11px] text-muted">{t("fringe search: expanded so far (muted green), waiting for a higher threshold (blue), and once found the path (bright green)", "边缘搜索：目前已扩展（浅绿），等待更高阈值（蓝），找到后显示路径（亮绿）")}</figcaption>
        </figure>
        <figure className="space-y-1">
          <MapView map={map} label={t(`A*: ${a.expanded} cells expanded`, `A*：扩展了 ${a.expanded} 个格子`)} marks={[{ cells: new Set(a.order), color: "var(--explored)" }]} />
          <figcaption className="font-mono text-[11px] text-muted">{t("A*: expanded cells (muted green)", "A*：被扩展的格子（浅绿）")}</figcaption>
        </figure>
      </div>
    </div>
  );
}

/** Fringe search, A* and IDA* over the seeded maps. */
export function FringeTable({ rows = FRINGE_RECORDED }: { rows?: FringeRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  return (
    <div className="space-y-2" data-fringe-table={rows.map((r) => `${r.density}:${r.astar}/${r.fringeExpanded}/${r.reexpanded}/${r.fringeVisits}/${r.ida}/${r.costMismatch}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Fringe search table", "边缘搜索表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-20`}>{t("obstacles", "障碍")}</th>
              <th className={head}>{t("maps with a path", "有路径的地图")}</th>
              <th className={head}>{t("A* expanded", "A* 扩展")}</th>
              <th className={head}>{t("A* heap comparisons", "A* 堆比较")}</th>
              <th className={head}>{t("fringe expanded", "边缘扩展")}</th>
              <th className={head}>{t("expanded twice", "重复扩展")}</th>
              <th className={head}>{t("fringe list visits", "边缘列表访问")}</th>
              <th className={head}>{t("passes", "遍数")}</th>
              <th className={head}>{t("IDA* expanded", "IDA* 扩展")}</th>
              <th className={head}>{t("cost differs", "代价不同")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.density} className="border-t border-line">
                <td className={cell}>{`${Math.round(100 * r.density)}%`}</td>
                <td className={cell}>{`${r.reachable}/${JPS_MAPS}`}</td>
                <td className={cell}>{r.astar.toFixed(1)}</td>
                <td className={cell}>{r.comparisons.toFixed(0)}</td>
                <td className={cell}>{r.fringeExpanded.toFixed(1)}</td>
                <td className={cell}>{r.reexpanded}</td>
                <td className={cell}>{r.fringeVisits.toFixed(0)}</td>
                <td className={cell}>{r.passes.toFixed(1)}</td>
                <td className={cell}>{r.ida.toFixed(0)}</td>
                <td className={cell}>{r.costMismatch}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "Means over the maps with a path. Expanded twice: total re-expansions by fringe search over all of the row's maps. Cost differs: maps where fringe search or IDA* returned a different cost from A*.",
          "对有路径的地图取平均。重复扩展：边缘搜索在该行所有地图上的重复扩展总数。代价不同：边缘搜索或 IDA* 返回的代价与 A* 不同的地图数。",
        )}
      </p>
      <p className="text-sm">
        {t(
          "Fringe search expanded between 2 and 15 per cent more cells than A* on the maps with obstacles and never expanded a cell twice, while IDA* with a transposition table, restarting from the start every iteration, expanded about 12 to 290 times as many as A* as the maps got more cluttered. What fringe search gives up is order: its list is walked in full every pass, so it looks at each waiting cell again and again, three to five visits per expansion on the cluttered maps, and the passes multiply as the octile distance's f values get finer. What it saves is the queue: A* made 13 to 18 heap comparisons per expansion. Which costs more depends on the machine and the implementation; Björnsson and colleagues reported fringe search running faster than their A* on game maps, which these counts cannot confirm or refute.",
          "在有障碍的地图上，边缘搜索扩展的格子比 A* 多 2% 到 15%，而且从不重复扩展格子；而每次迭代都从起点重新开始的带置换表 IDA*，随着地图变得拥挤，扩展数约为 A* 的 12 到 290 倍。边缘搜索放弃的是顺序：它每一遍都完整地走一遍列表，所以会一再查看每个等待中的格子，在拥挤的地图上每次扩展对应三到五次访问，而且随着八方向距离的 f 值越来越细，遍数也越来越多。它节省的是队列：A* 每次扩展要做 13 到 18 次堆比较。哪个代价更高取决于机器和实现；Björnsson 等人报告在游戏地图上边缘搜索比他们的 A* 更快，这些计数既不能证实也不能否定这一点。",
        )}
      </p>
    </div>
  );
}
