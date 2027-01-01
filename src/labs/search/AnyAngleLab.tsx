"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { anyAngleCase, type AnyAngleRow } from "@/lib/algorithms/anyAngle";
import { randomMap, type GridMap, JPS_DENSITIES, JPS_MAPS, JPS_SEED } from "@/lib/algorithms/jps";

/** anyAngleRow(di) for every density (4 d.p.); recomputed by a unit test. */
export const ANY_RECORDED: AnyAngleRow[] = [
  { density: 0, reachable: 100, grid: 43.8406, smoothed: 43.8406, theta: 43.8406, best: 43.8406, astarExpanded: 32, thetaExpanded: 32, smoothLos: 1, thetaLos: 210, bestExpanded: 20, bestLos: 1023, smoothedBest: 100, thetaBest: 100, smoothedWorst: 1, thetaWorst: 1, thetaShorter: 0, thetaLonger: 0 },
  { density: 0.1, reachable: 98, grid: 47.3553, smoothed: 45.3959, theta: 45.3379, best: 44.6535, astarExpanded: 180.3265, thetaExpanded: 206.8367, smoothLos: 76.7857, thetaLos: 773.9592, bestExpanded: 132.7857, bestLos: 45965.0816, smoothedBest: 1, thetaBest: 0, smoothedWorst: 1.0486, thetaWorst: 1.0383, thetaShorter: 52, thetaLonger: 39 },
  { density: 0.2, reachable: 82, grid: 50.976, smoothed: 48.155, theta: 48.5287, best: 46.7867, astarExpanded: 295.8293, thetaExpanded: 333.9512, smoothLos: 179.6829, thetaLos: 951.9512, bestExpanded: 245.3049, bestLos: 109462.3659, smoothedBest: 0, thetaBest: 0, smoothedWorst: 1.0619, thetaWorst: 1.0933, thetaShorter: 22, thetaLonger: 58 },
  { density: 0.3, reachable: 59, grid: 56.5467, smoothed: 53.2596, theta: 54.3775, best: 51.7894, astarExpanded: 338, thetaExpanded: 361.1525, smoothLos: 305.7966, thetaLos: 821.3729, bestExpanded: 312.8983, bestLos: 136083.678, smoothedBest: 0, thetaBest: 0, smoothedWorst: 1.0854, thetaWorst: 1.0874, thetaShorter: 6, thetaLonger: 52 },
];

const MAPS_SHOWN = 30;
const CELL = 10;

/** The map with polylines through cell centres. */
function LinesView({ map, label, lines }: { map: GridMap; label: string; lines: { path: number[]; color: string; dash?: string }[] }) {
  const pt = (i: number) => `${((i % map.w) + 0.5) * CELL},${(Math.floor(i / map.w) + 0.5) * CELL}`;
  return (
    <svg viewBox={`0 0 ${map.w * CELL} ${map.h * CELL}`} className="w-full max-w-[22rem] border border-line" role="img" aria-label={label}>
      {Array.from(map.blocked, (b, i) =>
        b ? <rect key={`b${i}`} x={(i % map.w) * CELL} y={Math.floor(i / map.w) * CELL} width={CELL} height={CELL} fill="var(--text)" opacity={0.75} /> : null,
      )}
      {lines.map(({ path, color, dash }, k) => (
        <polyline key={k} points={path.map(pt).join(" ")} fill="none" stroke={color} strokeWidth={2} strokeDasharray={dash} strokeLinejoin="round" />
      ))}
    </svg>
  );
}

/** Any-angle paths: grid A*, smoothed A*, Theta* and the visibility-graph optimum. */
export function AnyAngleLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const d = ANY_RECORDED[2];
  const answer = d.thetaLonger > 1.5 * d.thetaShorter ? 2 : d.thetaShorter > 1.5 * d.thetaLonger ? 0 : 1;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-any-lab>
      <h3 className="font-medium">{t("Any-angle paths: leaving the grid's eight directions", "任意角度路径：离开网格的八个方向")}</h3>
      <p className="text-sm">
        {t(
          "An 8-connected grid path can only head in multiples of 45°, so even the cheapest one zigzags where a person would walk straight. If the agent can move in any direction, a better path is a sequence of straight segments between cell centres, each with a clear line of sight. Three ways to get one: smooth A*'s grid path afterwards by cutting corners wherever the line of sight allows; use Theta*, which lets each new cell link straight back to its parent's parent during the search; or search the visibility graph, where every cell is linked to every cell it can see, which gives the shortest such path but checks far more lines.",
          "8 连通网格上的路径只能朝 45° 的整数倍方向走，所以即使是最便宜的路径，在人会直着走的地方也会弯来弯去。如果智能体可以朝任意方向移动，更好的路径是一串连接格子中心的直线段，每段都有畅通的视线（line of sight）。有三种得到它的方法：事后平滑 A* 的网格路径，在视线允许的地方抄近路；使用 Theta*，它在搜索过程中让每个新格子直接连回父节点的父节点；或者搜索可见性图（visibility graph），其中每个格子与它能看到的每个格子相连，这样得到最短的此类路径，但要检查多得多的视线。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Line of sight: every cell whose square the segment touches, even at a single corner, is free; for one diagonal step this is the grid's no-corner-cutting rule. Lengths are Euclidean. Smoothing is greedy: from each kept point, jump to the farthest later point of A*'s path that it can see. Theta* is from Nash, Daniel, Koenig and Felner (2007); it uses the straight-line distance to the goal as its heuristic. Same ${JPS_MAPS} maps per density as above, with paths between cell centres.`,
          `视线：线段接触到的每个格子（哪怕只在一个角上接触）都是空闲的；对于单个斜步，这就是网格的不切角规则。长度是欧氏距离。平滑是贪心的：从每个保留的点跳到 A* 路径上它能看到的最远的后续点。Theta* 来自 Nash、Daniel、Koenig 与 Felner（2007）；它用到目标的直线距离作为启发式。每种密度使用与上面相同的 ${JPS_MAPS} 张地图，路径连接格子中心。`,
        )}
      </p>
      <AnyAngleExplorer />
      <Predict
        question={{
          en: `On the ${d.reachable} maps with ${Math.round(100 * d.density)}% obstacles that have a path, which is shorter on more maps: Theta*'s path, built with shortcuts during the search, or A*'s grid path smoothed afterwards?`,
          zh: `在 ${d.reachable} 张障碍为 ${Math.round(100 * d.density)}% 且有路径的地图上，哪个在更多地图上更短：在搜索中抄近路构造的 Theta* 路径，还是事后平滑的 A* 网格路径？`,
        }}
        options={[
          { en: "Theta* on most maps", zh: "多数地图上 Theta* 更短" },
          { en: "About even", zh: "差不多各占一半" },
          { en: "Smoothed A* on most maps", zh: "多数地图上平滑后的 A* 更短" },
        ]}
        answer={answer}
        explanation={{
          en: `Smoothed A*: it was shorter on ${d.thetaLonger} maps and Theta* on ${d.thetaShorter} (mean lengths ${d.smoothed.toFixed(2)} against ${d.theta.toFixed(2)}). Neither is the shortest: the visibility graph's paths averaged ${d.best.toFixed(2)}, and neither method matched it on any of these maps. Theta* can only shortcut through its search tree, back to a parent that was fixed early, and on a cluttered map that parent can be a corner that suited the first cells but not later ones. This runs against the comparison in the Theta* paper, which used cell corners as vertices and larger maps; this is one setting, not a verdict on the algorithm.`,
          zh: `平滑后的 A*：它在 ${d.thetaLonger} 张地图上更短，Theta* 在 ${d.thetaShorter} 张上更短（平均长度 ${d.smoothed.toFixed(2)} 对 ${d.theta.toFixed(2)}）。两者都不是最短的：可见性图路径平均为 ${d.best.toFixed(2)}，在这些地图上两种方法都没有一次达到它。Theta* 只能通过搜索树抄近路，回到一个早早确定的父节点，而在拥挤的地图上，那个父节点可能是一个适合最初几个格子、却不适合后来格子的角。这与 Theta* 论文中的比较结果相反；论文用格子的角作为顶点，地图也更大；这里只是一种设定，而不是对该算法的定论。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <AnyAngleTable />}
    </div>
  );
}

/** One seeded map: the four paths drawn. */
export function AnyAngleExplorer({ initialDensity = 2, initialMap = 4 }: { initialDensity?: number; initialMap?: number }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const [m, setM] = useState(initialMap);
  const map = randomMap(di, m);
  const c = anyAngleCase(map);
  const found = c.grid.cost < Infinity;
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const f4 = (x: number) => (x === Infinity ? "∞" : x.toFixed(4));
  const rows: [string, number, number, string][] = [
    [t("A* on the grid", "网格上的 A*"), c.grid.length, c.grid.path.length, t(`${c.grid.expanded} expanded`, `扩展 ${c.grid.expanded} 个`)],
    [t("A*, then smoothed", "A*，然后平滑"), c.smoothed.length, c.smoothed.path.length, t(`${c.grid.expanded} expanded, ${c.smoothed.los} sight checks`, `扩展 ${c.grid.expanded} 个，${c.smoothed.los} 次视线检查`)],
    ["Theta*", c.theta.cost, c.theta.path.length, t(`${c.theta.expanded} expanded, ${c.theta.los} sight checks`, `扩展 ${c.theta.expanded} 个，${c.theta.los} 次视线检查`)],
    [t("visibility graph (shortest)", "可见性图（最短）"), c.best.cost, c.best.path.length, t(`${c.best.expanded} expanded, ${c.best.los} sight checks`, `扩展 ${c.best.expanded} 个，${c.best.los} 次视线检查`)],
  ];
  return (
    <div className="space-y-2 border border-line p-3" data-any={`${JPS_DENSITIES[di]}|${m + 1}|${f4(c.grid.length)},${f4(c.smoothed.length)},${f4(c.theta.cost)},${f4(c.best.cost)}|${c.smoothed.path.length},${c.theta.path.length},${c.best.path.length}|${c.smoothed.los},${c.theta.los},${c.best.los}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("obstacles on the any-angle map", "任意角度地图上的障碍")}</span>
          <select className={`${selectClass} max-w-full`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
            {JPS_DENSITIES.map((dd, i) => (
              <option key={dd} value={i}>
                {`${Math.round(100 * dd)}%`}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <Slider label={t("map for any-angle paths", "任意角度路径的地图")} value={m} min={0} max={MAPS_SHOWN - 1} onChange={setM} format={(v) => t(`${v + 1} (seed ${JPS_SEED + 1000 * di + v + 1})`, `${v + 1}（种子 ${JPS_SEED + 1000 * di + v + 1}）`)} />
        </div>
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Any-angle path lengths", "任意角度路径长度")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className={`${head} min-w-36`}>{t("method", "方法")}</th>
              <th className={head}>{t("length", "长度")}</th>
              <th className={head}>{t("points", "点数")}</th>
              <th className={head}>{t("work", "工作量")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, L, n, w]) => (
              <tr key={label} className="border-t border-line">
                <td className={cell}>{label}</td>
                <td className={cell}>{found ? L.toFixed(4) : t("no path", "无路径")}</td>
                <td className={cell}>{n}</td>
                <td className={cell}>{w}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {found
          ? t(
              `Smoothing shortened A*'s ${c.grid.length.toFixed(4)} to ${c.smoothed.length.toFixed(4)}, and Theta* found ${c.theta.cost.toFixed(4)}. The shortest path through cell centres is ${c.best.cost.toFixed(4)} (the grid path is ${(100 * (c.grid.length / c.best.cost - 1)).toFixed(1)}% longer), but finding it took ${c.best.los} line-of-sight checks.`,
              `平滑把 A* 的 ${c.grid.length.toFixed(4)} 缩短到 ${c.smoothed.length.toFixed(4)}，Theta* 找到 ${c.theta.cost.toFixed(4)}。经过格子中心的最短路径为 ${c.best.cost.toFixed(4)}（网格路径比它长 ${(100 * (c.grid.length / c.best.cost - 1)).toFixed(1)}%），但找到它用了 ${c.best.los} 次视线检查。`,
            )
          : t("The goal is walled off, so there is no path of any kind.", "目标被墙围住了，所以没有任何路径。")}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <figure className="space-y-1">
          <LinesView
            map={map}
            label={t("A*'s grid path and the smoothed path", "A* 的网格路径和平滑后的路径")}
            lines={[
              { path: c.grid.path, color: "var(--muted)", dash: "3 3" },
              { path: c.smoothed.path, color: "var(--series-1)" },
            ]}
          />
          <figcaption className="font-mono text-[11px] text-muted">{t("A* on the grid (grey, dashed) and after smoothing (blue)", "网格上的 A*（灰色虚线）和平滑之后（蓝）")}</figcaption>
        </figure>
        <figure className="space-y-1">
          <LinesView
            map={map}
            label={t("Theta*'s path and the shortest path", "Theta* 的路径和最短路径")}
            lines={[
              { path: c.best.path, color: "var(--solution)" },
              { path: c.theta.path, color: "var(--series-2)", dash: "4 2" },
            ]}
          />
          <figcaption className="font-mono text-[11px] text-muted">{t("Theta* (orange, dashed) and the visibility graph's shortest path (green)", "Theta*（橙色虚线）和可见性图的最短路径（绿）")}</figcaption>
        </figure>
      </div>
    </div>
  );
}

/** Path lengths and work over the seeded maps. */
export function AnyAngleTable({ rows = ANY_RECORDED }: { rows?: AnyAngleRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  return (
    <div className="space-y-2" data-any-table={rows.map((r) => `${r.density}:${r.grid}/${r.smoothed}/${r.theta}/${r.best}/${r.thetaShorter}-${r.thetaLonger}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Any-angle path table", "任意角度路径表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-20`}>{t("obstacles", "障碍")}</th>
              <th className={head}>{t("maps with a path", "有路径的地图")}</th>
              <th className={head}>{t("grid A*", "网格 A*")}</th>
              <th className={head}>{t("smoothed", "平滑后")}</th>
              <th className={head}>{"Theta*"}</th>
              <th className={head}>{t("shortest", "最短")}</th>
              <th className={head}>{t("Theta* shorter / longer than smoothed", "Theta* 比平滑更短 / 更长")}</th>
              <th className={head}>{t("worst ratio to shortest: smoothed, Theta*", "与最短之比的最大值：平滑、Theta*")}</th>
              <th className={head}>{t("sight checks: smoothing, Theta*, shortest", "视线检查：平滑、Theta*、最短")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.density} className="border-t border-line">
                <td className={cell}>{`${Math.round(100 * r.density)}%`}</td>
                <td className={cell}>{`${r.reachable}/${JPS_MAPS}`}</td>
                <td className={cell}>{r.grid.toFixed(2)}</td>
                <td className={cell}>{r.smoothed.toFixed(2)}</td>
                <td className={cell}>{r.theta.toFixed(2)}</td>
                <td className={cell}>{r.best.toFixed(2)}</td>
                <td className={cell}>{`${r.thetaShorter} / ${r.thetaLonger}`}</td>
                <td className={cell}>{`${r.smoothedWorst.toFixed(3)}, ${r.thetaWorst.toFixed(3)}`}</td>
                <td className={cell}>{`${r.smoothLos.toFixed(0)}, ${r.thetaLos.toFixed(0)}, ${r.bestLos.toFixed(0)}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "Mean path lengths and sight checks over the maps with a path; the remaining maps are ties. Shortest: A* over the visibility graph of all free cell centres, which every other path is checked against.",
          "对有路径的地图取路径长度和视线检查次数的平均；其余地图为平局。最短：在所有空闲格子中心的可见性图上运行 A*，其他每条路径都与它对照检查。",
        )}
      </p>
      <p className="text-sm">
        {t(
          "Leaving the eight directions shortens paths by 6 to 9 per cent on the maps with obstacles. Both cheap methods recover most of that: on average they end within 1.5 to 5 per cent of the shortest path, with at most about a thousand sight checks, against 46,000 to 136,000 for the visibility graph. Which cheap method wins depends on the clutter: Theta* was shorter on slightly more maps at 10% obstacles, and smoothed A* on most maps at 20% and 30%. Neither is ever guaranteed to be shortest, and on the empty maps all four coincide with the straight diagonal.",
          "离开八个方向后，在有障碍的地图上路径缩短 6% 到 9%。两种廉价方法都能找回其中的大部分：平均而言，它们与最短路径相差 1.5% 到 5%，最多约一千次视线检查，而可见性图需要 46,000 到 136,000 次。哪种廉价方法胜出取决于障碍的多少：障碍为 10% 时，Theta* 在稍多的地图上更短；障碍为 20% 和 30% 时，平滑后的 A* 在多数地图上更短。两者都不保证最短，而在空地图上四者都与直线对角线重合。",
        )}
      </p>
    </div>
  );
}
