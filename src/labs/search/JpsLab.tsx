"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { astarGrid, jps, randomMap, JPS_DENSITIES, JPS_MAPS, JPS_SEED, JPS_SIZE, type GridMap, type JpsRow } from "@/lib/algorithms/jps";

/** jpsRow(di) for every density (4 d.p.); recomputed by a unit test. */
export const JPS_RECORDED: JpsRow[] = [
  { density: 0, reachable: 100, cost: 43.8406, astar: { expanded: 32, generated: 154, tests: 490 }, jps: { expanded: 2, generated: 2, tests: 6952 }, fewerExpanded: 100, fewerTests: 0, costMismatch: 0 },
  { density: 0.1, reachable: 98, cost: 47.3553, astar: { expanded: 180.3265, generated: 384.4592, tests: 2628.2959 }, jps: { expanded: 86.8878, generated: 148.2041, tests: 7091.7857 }, fewerExpanded: 98, fewerTests: 0, costMismatch: 0 },
  { density: 0.2, reachable: 82, cost: 50.976, astar: { expanded: 295.8293, generated: 482.4268, tests: 4025.2927 }, jps: { expanded: 144.2317, generated: 212.8415, tests: 6225.0244 }, fewerExpanded: 82, fewerTests: 0, costMismatch: 0 },
  { density: 0.3, reachable: 59, cost: 56.5467, astar: { expanded: 338, generated: 462.7288, tests: 4306.0678 }, jps: { expanded: 158.8644, generated: 207.5932, tests: 4731.8475 }, fewerExpanded: 59, fewerTests: 10, costMismatch: 0 },
];

const MAPS_SHOWN = 30;
const CELL = 10;

/** Jump point search against A* on 8-connected grids with uniform costs. */
export function JpsLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const empty = JPS_RECORDED[0];
  const ratio = empty.jps.tests / empty.astar.tests;
  const answer = ratio < 0.5 ? 0 : ratio < 2 ? 1 : 2;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-jps-lab>
      <h3 className="font-medium">{t("Jump point search: skipping symmetric paths on a grid", "跳点搜索：在网格上跳过对称的路径")}</h3>
      <p className="text-sm">
        {t(
          "On an 8-connected grid where every straight step costs 1 and every diagonal step √2, one optimal path usually has many twins: the same steps taken in a different order. A* does not know they are twins. It adds every cell along all of them to the open list. Jump point search (Harabor and Grastien, 2011) keeps one representative. From each expanded cell it only continues in the directions an optimal path could need, and it runs along each direction without adding the cells in between, until it reaches the goal, runs into a wall, or passes a cell where an optimal path might have to turn (a forced neighbour). Only those jump points go on the open list. Both searches use the same octile heuristic, and both return optimal paths.",
          "在一个 8 连通的网格上，每个直行步代价为 1，每个斜行步代价为 √2，一条最优路径通常有很多孪生路径：同样的步子换个顺序走。A* 不知道它们是孪生的，会把所有这些路径上的每个格子都加入开放列表。跳点搜索（jump point search，Harabor 与 Grastien，2011）只保留一个代表。从每个被扩展的格子出发，它只沿最优路径可能需要的方向继续，并沿每个方向一路前进而不把中间的格子加入列表，直到到达目标、撞上墙，或经过一个最优路径可能必须在此转弯的格子（强制邻居，forced neighbour）。只有这些跳点（jump point）进入开放列表。两种搜索使用同样的八方向距离（octile）启发式，也都返回最优路径。",
        )}
      </p>
      <TeX block>{"h(n) = \\max(\\Delta x, \\Delta y) + (\\sqrt{2} - 1)\\,\\min(\\Delta x, \\Delta y)"}</TeX>
      <TeX block>{"g(\\text{jump point}) = g(\\text{parent}) + h_{\\text{parent}}(\\text{jump point})"}</TeX>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "Δx, Δy: column and row distance to the goal. A jump runs in a straight or diagonal line, so the cost from a cell to the jump point it finds is exactly the octile distance between them. No corner cutting: a diagonal step needs both cells it passes between to be free, and the jump and pruning rules are the usual ones for that kind of grid. Moving straight, a cell is a jump point when the cell beside it is free but the cell diagonally behind it is blocked. Moving diagonally, a cell is a jump point when a straight jump from it would find one. Both searches break ties in f towards larger g, then towards the lower cell index.",
          "Δx、Δy：到目标的列距离和行距离。一次跳跃沿直线或斜线前进，所以从一个格子到它找到的跳点的代价恰好是两者之间的八方向距离。不允许切角：斜行一步要求它经过的两个格子都空着，跳跃与剪枝规则采用这类网格的常用规则。直行时，如果旁边的格子空着而斜后方的格子被挡住，这个格子就是跳点。斜行时，如果从这里直行跳跃能找到跳点，这个格子就是跳点。两种搜索在 f 相同时都优先 g 较大者，再优先格子编号较小者。",
        )}
      </p>
      <JpsExplorer />
      <Predict
        question={{
          en: `On an empty ${JPS_SIZE} × ${JPS_SIZE} map from one corner to the opposite one, A* expands ${empty.astar.expanded} cells and jump point search ${empty.jps.expanded}. A* asks ${empty.astar.tests} times whether a cell is free. How often does jump point search ask?`,
          zh: `在一张空的 ${JPS_SIZE} × ${JPS_SIZE} 地图上从一个角走到对角，A* 扩展 ${empty.astar.expanded} 个格子，跳点搜索扩展 ${empty.jps.expanded} 个。A* 询问 ${empty.astar.tests} 次某个格子是否空着。跳点搜索问了多少次？`,
        }}
        options={[
          { en: "Far fewer times", zh: "少得多" },
          { en: "About as often", zh: "差不多" },
          { en: "Far more often", zh: "多得多" },
        ]}
        answer={answer}
        explanation={{
          en: `Far more often: ${empty.jps.tests} cell tests, ${ratio.toFixed(1)} times as many as A*. Its diagonal jump from the start stops at no cell before the goal. But at every diagonal step it first runs a straight jump to the right and another one down, to the edge of the map, looking for forced neighbours, and each step of those jumps tests the cells beside it. Jump point search does not do less work in total. It moves the work out of the open list, where each operation is a heap push or pop, into simple cell tests. Whether that is faster depends on what those cost in an implementation, which this lab does not measure.`,
          zh: `多得多：${empty.jps.tests} 次格子检测，是 A* 的 ${ratio.toFixed(1)} 倍。它从起点出发的斜向跳跃在到达目标之前不会停在任何格子上。但在每一个斜行步，它都先向右、再向下各做一次直行跳跃，一直到地图边缘，寻找强制邻居，而这些跳跃的每一步都要检测旁边的格子。跳点搜索并没有减少总的工作量，而是把工作从开放列表（每次操作都是一次堆的插入或弹出）转移到简单的格子检测上。这样是否更快，取决于在具体实现中两者的代价，而本实验不测量这一点。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <JpsTable />}
    </div>
  );
}

export function MapView({ map, label, marks }: { map: GridMap; label: string; marks: { cells: Set<number>; color: string }[] }) {
  const w = map.w * CELL;
  const h = map.h * CELL;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full max-w-[22rem] border border-line" role="img" aria-label={label}>
      {Array.from(map.blocked, (b, i) =>
        b ? <rect key={`b${i}`} x={(i % map.w) * CELL} y={Math.floor(i / map.w) * CELL} width={CELL} height={CELL} fill="var(--text)" opacity={0.75} /> : null,
      )}
      {marks.map(({ cells, color }, k) =>
        [...cells].map((i) => <rect key={`${k}-${i}`} x={(i % map.w) * CELL + 1} y={Math.floor(i / map.w) * CELL + 1} width={CELL - 2} height={CELL - 2} fill={color} opacity={0.85} />),
      )}
    </svg>
  );
}

/** One seeded map: A*'s expanded cells, and jump point search expansion by expansion. */
export function JpsExplorer({ initialDensity = 2, initialMap = 0 }: { initialDensity?: number; initialMap?: number }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const [m, setM] = useState(initialMap);
  const map = randomMap(di, m);
  const a = astarGrid(map);
  const j = jps(map);
  const [stepState, setStep] = useState<{ key: string; step: number } | null>(null);
  const key = `${di}|${m}`;
  const step = stepState && stepState.key === key ? Math.min(stepState.step, j.expanded) : j.expanded;
  const stepped = new Set(j.sweeps.slice(0, step).flat());
  const expandedSoFar = new Set(j.order.slice(0, step));
  const current = step > 0 && step <= j.order.length ? new Set([j.order[step - 1]]) : new Set<number>();
  const found = j.cost < Infinity;
  const pathSet = new Set(found && step === j.expanded ? j.path : []);
  const aPath = new Set(a.cost < Infinity ? a.path : []);
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const rows: [string, number, number, number][] = [
    ["A*", a.expanded, a.generated, a.tests],
    [t("jump point search", "跳点搜索"), j.expanded, j.generated, j.tests],
  ];
  return (
    <div className="space-y-2 border border-line p-3" data-jps={`${JPS_DENSITIES[di]}|${m + 1}|${found ? j.cost.toFixed(4) : "none"}|${a.expanded},${a.generated},${a.tests}|${j.expanded},${j.generated},${j.tests},${j.stepped}|${step}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("obstacle density", "障碍密度")}</span>
          <select className={`${selectClass} max-w-full`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
            {JPS_DENSITIES.map((d, i) => (
              <option key={d} value={i}>
                {`${Math.round(100 * d)}%`}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <Slider label={t("grid map", "网格地图")} value={m} min={0} max={MAPS_SHOWN - 1} onChange={setM} format={(v) => t(`${v + 1} (seed ${JPS_SEED + 1000 * di + v + 1})`, `${v + 1}（种子 ${JPS_SEED + 1000 * di + v + 1}）`)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("jump point expansions shown", "显示的跳点扩展数")} value={step} min={0} max={j.expanded} onChange={(v) => setStep({ key, step: v })} />
        </div>
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Search effort", "搜索开销")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className={`${head} min-w-36`}>{t("search", "搜索")}</th>
              <th className={head}>{t("path cost", "路径代价")}</th>
              <th className={head}>{t("expanded", "扩展数")}</th>
              <th className={head}>{t("pushed on the open list", "放入开放列表")}</th>
              <th className={head}>{t("cell tests", "格子检测")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, e, g, c], i) => (
              <tr key={label} className="border-t border-line">
                <td className={cell}>{label}</td>
                <td className={cell}>{found ? (i ? j.cost : a.cost).toFixed(4) : t("no path", "无路径")}</td>
                <td className={cell}>{e}</td>
                <td className={cell}>{g}</td>
                <td className={cell}>{c}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <figure className="space-y-1">
          <MapView
            map={map}
            label={t(`A*: ${a.expanded} cells expanded`, `A*：扩展了 ${a.expanded} 个格子`)}
            marks={[
              { cells: new Set(a.order), color: "var(--explored)" },
              { cells: aPath, color: "var(--solution)" },
            ]}
          />
          <figcaption className="font-mono text-[11px] text-muted">{t(`A*: expanded cells (muted green) and the path (bright green)`, `A*：被扩展的格子（浅绿）和路径（亮绿）`)}</figcaption>
        </figure>
        <figure className="space-y-1">
          <MapView
            map={map}
            label={t(`jump point search after ${step} expansions`, `跳点搜索扩展 ${step} 次之后`)}
            marks={[
              { cells: stepped, color: "var(--unvisited)" },
              { cells: new Set(j.jumpPoints.filter((p) => stepped.has(p))), color: "var(--frontier)" },
              { cells: expandedSoFar, color: "var(--explored)" },
              { cells: pathSet, color: "var(--solution)" },
              { cells: current, color: "var(--current)" },
            ]}
          />
          <figcaption className="font-mono text-[11px] text-muted">
            {t(
              `jump point search after ${step} of ${j.expanded} expansions: cells its jumps stepped onto (grey), jump points found (blue), expanded (muted green), the one just expanded (amber), and the path once done (bright green)`,
              `跳点搜索在 ${j.expanded} 次扩展中的前 ${step} 次之后：跳跃踩过的格子（灰），找到的跳点（蓝），已扩展的（浅绿），刚扩展的（琥珀色），完成后的路径（亮绿）`,
            )}
          </figcaption>
        </figure>
      </div>
      <p className="text-sm">
        {found
          ? t(
              `Both find a path of cost ${a.cost.toFixed(4)}. Jump point search expanded ${j.expanded} cells against A*'s ${a.expanded} and pushed ${j.generated} against ${a.generated}, but its jumps stepped onto ${j.stepped} cells and it made ${j.tests} cell tests against A*'s ${a.tests}.`,
              `两者都找到代价为 ${a.cost.toFixed(4)} 的路径。跳点搜索扩展了 ${j.expanded} 个格子，A* 扩展了 ${a.expanded} 个；放入开放列表 ${j.generated} 次对 ${a.generated} 次；但它的跳跃踩过 ${j.stepped} 个格子，做了 ${j.tests} 次格子检测，A* 只做了 ${a.tests} 次。`,
            )
          : t("The goal is walled off: both searches empty their open lists without finding a path.", "目标被墙围住了：两种搜索都在开放列表清空时仍未找到路径。")}
      </p>
    </div>
  );
}

/** Both searches over seeded random maps of growing obstacle density. */
export function JpsTable({ rows = JPS_RECORDED }: { rows?: JpsRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const d2 = rows[2];
  const d3 = rows[3];
  return (
    <div className="space-y-2" data-jps-table={rows.map((r) => `${r.density}:${r.reachable}/${r.astar.expanded}/${r.jps.expanded}/${r.astar.tests}/${r.jps.tests}/${r.costMismatch}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Jump point search table", "跳点搜索表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-20`}>{t("obstacles", "障碍")}</th>
              <th className={head}>{t("maps with a path", "有路径的地图")}</th>
              <th className={head}>{t("mean cost", "平均代价")}</th>
              <th className={head}>{t("expanded: A*", "扩展：A*")}</th>
              <th className={head}>{t("expanded: JPS", "扩展：JPS")}</th>
              <th className={head}>{t("pushed: A*", "放入：A*")}</th>
              <th className={head}>{t("pushed: JPS", "放入：JPS")}</th>
              <th className={head}>{t("cell tests: A*", "格子检测：A*")}</th>
              <th className={head}>{t("cell tests: JPS", "格子检测：JPS")}</th>
              <th className={head}>{t("JPS fewer tests", "JPS 检测更少")}</th>
              <th className={head}>{t("cost differs", "代价不同")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.density} className="border-t border-line">
                <td className={cell}>{`${Math.round(100 * r.density)}%`}</td>
                <td className={cell}>{`${r.reachable}/${JPS_MAPS}`}</td>
                <td className={cell}>{r.cost.toFixed(2)}</td>
                <td className={cell}>{r.astar.expanded.toFixed(1)}</td>
                <td className={cell}>{r.jps.expanded.toFixed(1)}</td>
                <td className={cell}>{r.astar.generated.toFixed(1)}</td>
                <td className={cell}>{r.jps.generated.toFixed(1)}</td>
                <td className={cell}>{r.astar.tests.toFixed(0)}</td>
                <td className={cell}>{r.jps.tests.toFixed(0)}</td>
                <td className={cell}>{`${r.fewerTests}/${r.reachable}`}</td>
                <td className={cell}>{r.costMismatch}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${JPS_MAPS} seeded ${JPS_SIZE} × ${JPS_SIZE} maps per row, each cell blocked with the row's probability, start top-left and goal bottom-right (kept free); means over the maps with a path; JPS: jump point search; pushed: entries put on the open list; cell tests: every time a search asks whether a cell is free, including corner checks and the forced-neighbour checks along jumps; cost differs: maps where the two path costs disagree.`,
          `每行 ${JPS_MAPS} 张带种子的 ${JPS_SIZE} × ${JPS_SIZE} 地图，每个格子以该行的概率被挡住，起点在左上、目标在右下（保持空着）；对有路径的地图取平均；JPS：跳点搜索；放入：放入开放列表的条目数；格子检测：搜索每次询问某个格子是否空着都算一次，包括切角检查和跳跃途中的强制邻居检查；代价不同：两条路径代价不一致的地图数。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `On every map both searches find paths of the same cost, as they must. Jump point search expands about half as many cells as A* on maps with obstacles (${d2.jps.expanded.toFixed(1)} against ${d2.astar.expanded.toFixed(1)} at ${Math.round(100 * d2.density)}%) and pushes well under half as many entries onto the open list. But it asks whether a cell is free more often on almost every map: its jumps run over long stretches of open floor and check the cells beside each step. Only at ${Math.round(100 * d3.density)}%, where walls cut the jumps short, does it test fewer cells on some maps (${d3.fewerTests} of ${d3.reachable}). What jump point search saves is open-list work, in exchange for more, simpler cell tests. Which side costs more depends on the implementation, and this lab counts operations rather than timing them. Later refinements precompute jump distances, or test many cells in one machine operation, to make the cheap side cheaper still.`,
          `在每张地图上，两种搜索找到的路径代价都相同，这是必然的。在有障碍的地图上，跳点搜索扩展的格子约为 A* 的一半（障碍 ${Math.round(100 * d2.density)}% 时为 ${d2.jps.expanded.toFixed(1)} 对 ${d2.astar.expanded.toFixed(1)}），放入开放列表的条目远少于一半。但它在几乎每张地图上都更频繁地询问格子是否空着：它的跳跃跑过大片空地，每一步都要检查旁边的格子。只有在 ${Math.round(100 * d3.density)}% 时，墙把跳跃截短，它才在部分地图上检测得更少（${d3.reachable} 张中的 ${d3.fewerTests} 张）。跳点搜索节省的是开放列表的工作，代价是更多但更简单的格子检测。哪一方代价更高取决于具体实现，本实验只数操作次数，不计时。后来的改进会预先计算跳跃距离，或者用一次机器运算检测许多格子，让便宜的一方更便宜。`,
        )}
      </p>
    </div>
  );
}
