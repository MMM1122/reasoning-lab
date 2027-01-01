"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { astarWalk, dstarWalk, DSTAR_RADII, type DstarRow, type Walk } from "@/lib/algorithms/dstarLite";
import { astarGrid, randomMap, JPS_DENSITIES, JPS_MAPS, JPS_SEED, JPS_SIZE, type GridMap } from "@/lib/algorithms/jps";
import { MapView } from "./JpsLab";

/** dstarRow(di, ri) for densities 10–30% and both radii (4 d.p.); recomputed by a unit test. */
export const DSTAR_RECORDED: DstarRow[] = [
  { density: 0.1, radius: 1, reachable: 98, dstar: 212.3469, astar: 344.3571, dstarReplans: 13.102, astarReplans: 8.7857, dstarWalked: 49.5115, astarWalked: 50.5487, optimal: 47.3553, dstarCheaper: 92, walkDiffers: 80, failed: 0 },
  { density: 0.1, radius: 3, reachable: 98, dstar: 254.1224, astar: 353.8571, dstarReplans: 22.2449, astarReplans: 7.8878, dstarWalked: 48.2493, astarWalked: 48.5797, optimal: 47.3553, dstarCheaper: 89, walkDiffers: 60, failed: 0 },
  { density: 0.2, radius: 1, reachable: 82, dstar: 406.561, astar: 725, dstarReplans: 26.6707, astarReplans: 18.1951, dstarWalked: 61.3805, astarWalked: 62.9394, optimal: 50.976, dstarCheaper: 80, walkDiffers: 73, failed: 0 },
  { density: 0.2, radius: 3, reachable: 82, dstar: 440.5366, astar: 680.4756, dstarReplans: 34.9024, astarReplans: 15.3537, dstarWalked: 53.7569, astarWalked: 54.1446, optimal: 50.976, dstarCheaper: 79, walkDiffers: 50, failed: 0 },
  { density: 0.3, radius: 1, reachable: 59, dstar: 718.0678, astar: 1400.5424, dstarReplans: 45.0847, astarReplans: 30.7627, dstarWalked: 91.4236, astarWalked: 90.3805, optimal: 56.5467, dstarCheaper: 59, walkDiffers: 56, failed: 0 },
  { density: 0.3, radius: 3, reachable: 59, dstar: 735.4915, astar: 1128.8644, dstarReplans: 47.9322, astarReplans: 23.5593, dstarWalked: 69.1095, astarWalked: 69.2594, optimal: 56.5467, dstarCheaper: 58, walkDiffers: 34, failed: 0 },
];
/** D* Lite's mean walk at 20% obstacles, radius 1, when its ties go to the lower cell index instead of a diagonal step first */
export const DSTAR_INDEX_TIE_WALK = 65.3896;

const MAPS_SHOWN = 30;

function RobotView({ map, walk, step, label, caption }: { map: GridMap; walk: Walk; step: number; label: string; caption: string }) {
  const k = Math.min(step, walk.steps.length - 1);
  const known = new Set(walk.steps.slice(0, k + 1).flatMap((s) => s.discovered));
  const unknown = new Set<number>();
  map.blocked.forEach((b, i) => {
    if (b && !known.has(i)) unknown.add(i);
  });
  const believed: GridMap = { ...map, blocked: Uint8Array.from(map.blocked, (b, i) => (b && known.has(i) ? 1 : 0)) };
  return (
    <figure className="space-y-1">
      <MapView
        map={believed}
        label={label}
        marks={[
          { cells: unknown, color: "var(--border)" },
          { cells: new Set(walk.touched.slice(0, walk.steps[k].touchedUntil)), color: "var(--unvisited)" },
          { cells: new Set(walk.steps.slice(0, k + 1).map((s) => s.cell)), color: "var(--explored)" },
          { cells: new Set([map.goal]), color: "var(--solution)" },
          { cells: new Set([walk.steps[k].cell]), color: "var(--current)" },
        ]}
      />
      <figcaption className="font-mono text-[11px] text-muted">{caption}</figcaption>
    </figure>
  );
}

/** D* Lite against a robot that replans with A*, both discovering walls as they walk. */
export function DstarLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const d = DSTAR_RECORDED[2];
  const ratio = d.dstar / d.astar;
  const answer = ratio < 0.75 ? 0 : ratio < 1.33 ? 1 : 2;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-dstar-lab>
      <h3 className="font-medium">{t("D* Lite: a robot that replans as it discovers walls", "D* Lite：边发现墙边重新规划的机器人")}</h3>
      <p className="text-sm">
        {t(
          "A robot knows where it is and where the goal is, but not where the walls are. It assumes unknown cells are free, plans a shortest path, and walks it while sensing the cells around it. Every wall it finds may spoil its plan. D* Lite (Koenig and Likhachev, 2002) is LPA* run backwards: g and rhs estimate each cell's distance to the goal, so the walls the robot discovers near itself are at the far end of the search, where few g values depend on them. Because the robot moves, the heuristic in the keys is measured from its current cell. Instead of re-sorting the queue after every move, D* Lite adds the distance moved since the last repair to an offset k_m, which keeps the old keys valid lower bounds.",
          "机器人知道自己在哪里、目标在哪里，但不知道墙在哪里。它假设未知的格子都是空的，规划一条最短路径，边走边感知周围的格子。它发现的每一堵墙都可能破坏它的计划。D* Lite（Koenig 与 Likhachev，2002）就是反向运行的 LPA*：g 和 rhs 估计每个格子到目标的距离，所以机器人在自己附近发现的墙位于搜索的远端，依赖它们的 g 值很少。因为机器人在移动，键中的启发式从它当前所在的格子量起。D* Lite 不在每次移动后重新排序队列，而是把自上次修复以来移动的距离加到偏移量 k_m 上，使旧的键仍然是有效的下界。",
        )}
      </p>
      <TeX block>{"\\mathrm{key}(s) = \\big[\\min(g(s), \\mathrm{rhs}(s)) + h(s_{\\mathrm{robot}}, s) + k_m;\\ \\min(g(s), \\mathrm{rhs}(s))\\big]"}</TeX>
      <TeX block>{"k_m \\leftarrow k_m + h(s_{\\mathrm{last}}, s_{\\mathrm{robot}})"}</TeX>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `g(s), rhs(s): distance from s to the goal, settled and one-step lookahead; h(a, b): octile distance; s_last: the cell where the robot last repaired its search. k_m is raised only when a wall is found, just before the repair. A popped cell whose key has grown since it was queued is put back with its new key. The robot steps to the neighbour with the smallest c + g, taking a diagonal step first among equals. The comparison robot replans with A* from where it stands whenever a new wall blocks the rest of its planned path. Both sense every cell within the chosen radius (Chebyshev distance) and walk the ${JPS_SIZE} × ${JPS_SIZE} maps of the labs above.`,
          `g(s)、rhs(s)：从 s 到目标的距离，分别是确定值和一步前瞻值；h(a, b)：八方向距离；s_last：机器人上次修复搜索时所在的格子。只有在发现墙时、修复之前才增大 k_m。一个被弹出的格子，如果它的键自入队以来变大了，就按新键放回。机器人走向 c + g 最小的邻居，相等时先走斜步。对比的机器人每当新墙挡住剩余的计划路径时，就从所在位置用 A* 重新规划。两者都感知所选半径（切比雪夫距离）内的每个格子，走的是上面几个实验中的 ${JPS_SIZE} × ${JPS_SIZE} 地图。`,
        )}
      </p>
      <DstarExplorer />
      <Predict
        question={{
          en: `With ${Math.round(100 * d.density)}% obstacles and a robot that senses only the cells next to it, the A* robot replans ${d.astarReplans.toFixed(1)} times per walk and expands ${d.astar.toFixed(1)} cells in all, on average over ${d.reachable} maps. The D* Lite robot repairs its search after every discovery, ${d.dstarReplans.toFixed(1)} times per walk. How many cells does it expand in all?`,
          zh: `障碍为 ${Math.round(100 * d.density)}%、机器人只感知紧邻格子时，A* 机器人平均每次行走重新规划 ${d.astarReplans.toFixed(1)} 次，总共扩展 ${d.astar.toFixed(1)} 个格子（${d.reachable} 张地图的平均）。D* Lite 机器人每次发现墙后都修复搜索，每次行走 ${d.dstarReplans.toFixed(1)} 次。它总共扩展多少个格子？`,
        }}
        options={[
          { en: "Fewer, although it replans more often", zh: "更少，尽管它重新规划得更频繁" },
          { en: "About as many", zh: "差不多" },
          { en: "More, because it replans more often", zh: "更多，因为它重新规划得更频繁" },
        ]}
        answer={answer}
        explanation={{
          en: `Fewer: ${d.dstar.toFixed(1)} cells, ${ratio.toFixed(2)} of the A* robot's ${d.astar.toFixed(1)}, and fewer on ${d.dstarCheaper} of ${d.reachable} maps. Most repairs are small: a wall beside the robot changes few distances to the goal, and a repair stops once the robot's own cell is consistent again. Each A* replan starts from nothing and expands everything between the robot and the goal again.`,
          zh: `更少：${d.dstar.toFixed(1)} 个格子，是 A* 机器人 ${d.astar.toFixed(1)} 个的 ${ratio.toFixed(2)}，在 ${d.reachable} 张地图中的 ${d.dstarCheaper} 张上更少。大部分修复都很小：机器人旁边的一堵墙只改变很少的到目标距离，而修复在机器人自己所在的格子重新一致时就停止。A* 的每次重新规划都从零开始，把机器人与目标之间的一切再扩展一遍。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <DstarTable />}
    </div>
  );
}

/** One seeded map: both robots walking, step by step. */
export function DstarExplorer({ initialRadius = 0, initialMap = 4 }: { initialRadius?: number; initialMap?: number }) {
  const { t } = useT();
  const [ri, setRi] = useState(initialRadius);
  const [m, setM] = useState(initialMap);
  const di = 2;
  const map = randomMap(di, m);
  const radius = DSTAR_RADII[ri];
  const reachable = astarGrid(map).cost < Infinity;
  const dw = dstarWalk(map, radius);
  const aw = astarWalk(map, radius);
  const maxStep = Math.max(dw.steps.length, aw.steps.length) - 1;
  const key = `${ri}|${m}`;
  const [stepState, setStep] = useState<{ key: string; step: number } | null>(null);
  const step = stepState && stepState.key === key ? Math.min(stepState.step, maxStep) : maxStep;
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const soFar = (w: Walk) => w.steps.slice(0, Math.min(step, w.steps.length - 1) + 1).reduce((s, x) => s + x.work, 0);
  const rows: [string, Walk][] = [
    ["D* Lite", dw],
    [t("A*, replanning", "A*，重新规划"), aw],
  ];
  return (
    <div className="space-y-2 border border-line p-3" data-dstar={`${radius}|${m + 1}|${dw.walked.toFixed(4)},${dw.replans},${dw.work}|${aw.walked.toFixed(4)},${aw.replans},${aw.work}|${step}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("sensing radius", "感知半径")}</span>
          <select className={`${selectClass} max-w-full`} value={ri} onChange={(e) => setRi(Number(e.target.value))}>
            {DSTAR_RADII.map((r, i) => (
              <option key={r} value={i}>
                {r === 1 ? t("1 (adjacent cells)", "1（紧邻格子）") : t(`${r} cells`, `${r} 格`)}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <Slider label={t("map for the robots", "机器人的地图")} value={m} min={0} max={MAPS_SHOWN - 1} onChange={setM} format={(v) => t(`${v + 1} (seed ${JPS_SEED + 1000 * di + v + 1})`, `${v + 1}（种子 ${JPS_SEED + 1000 * di + v + 1}）`)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("robot steps shown", "显示的机器人步数")} value={step} min={0} max={maxStep} onChange={(v) => setStep({ key, step: v })} />
        </div>
      </div>
      {!reachable ? (
        <p className="text-sm">{t("The goal is walled off on this map; both robots eventually learn that there is no way through. Pick another map to compare walks.", "这张地图上目标被墙围住；两个机器人最终都会知道无路可走。请换一张地图来比较行走。")}</p>
      ) : null}
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Robot effort", "机器人的开销")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-36`}>{t("robot", "机器人")}</th>
              <th className={head}>{t("walked", "行走距离")}</th>
              <th className={head}>{t("replans", "重新规划")}</th>
              <th className={head}>{t("expanded so far", "目前扩展")}</th>
              <th className={head}>{t("expanded in all", "总扩展")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, w]) => (
              <tr key={label} className="border-t border-line">
                <td className={cell}>{label}</td>
                <td className={cell}>{w.reached ? w.walked.toFixed(4) : t("no way through", "无路可走")}</td>
                <td className={cell}>{w.replans}</td>
                <td className={cell}>{soFar(w)}</td>
                <td className={cell}>{w.work}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <RobotView
          map={map}
          walk={dw}
          step={step}
          label={t(`D* Lite robot after ${Math.min(step, dw.steps.length - 1)} steps`, `D* Lite 机器人走了 ${Math.min(step, dw.steps.length - 1)} 步之后`)}
          caption={t(
            `D* Lite after ${Math.min(step, dw.steps.length - 1)} of ${dw.steps.length - 1} steps: walls found so far (solid), walls not yet found (faint), cells it has expanded (grey), its trail (muted green), the robot (amber) and the goal (bright green)`,
            `D* Lite 在 ${dw.steps.length - 1} 步中的前 ${Math.min(step, dw.steps.length - 1)} 步之后：已发现的墙（实心），尚未发现的墙（淡色），扩展过的格子（灰），走过的轨迹（浅绿），机器人（琥珀色）和目标（亮绿）`,
          )}
        />
        <RobotView
          map={map}
          walk={aw}
          step={step}
          label={t(`A* robot after ${Math.min(step, aw.steps.length - 1)} steps`, `A* 机器人走了 ${Math.min(step, aw.steps.length - 1)} 步之后`)}
          caption={t(
            `A*, replanning, after ${Math.min(step, aw.steps.length - 1)} of ${aw.steps.length - 1} steps, in the same colours; a cell expanded by several replans is shown once`,
            `重新规划的 A* 在 ${aw.steps.length - 1} 步中的前 ${Math.min(step, aw.steps.length - 1)} 步之后，颜色相同；被多次重新规划扩展的格子只显示一次`,
          )}
        />
      </div>
      {reachable ? (
        <p className="text-sm">
          {t(
            `With the walls known in advance, the shortest path costs ${astarGrid(map).cost.toFixed(4)}. Not knowing them, D* Lite's robot walked ${dw.walked.toFixed(4)} and repaired its search ${dw.replans} times for ${dw.work} expansions in all; the A* robot walked ${aw.walked.toFixed(4)} and replanned ${aw.replans} times for ${aw.work} expansions.`,
            `如果事先知道墙，最短路径的代价为 ${astarGrid(map).cost.toFixed(4)}。不知道墙时，D* Lite 机器人走了 ${dw.walked.toFixed(4)}，修复搜索 ${dw.replans} 次，总共扩展 ${dw.work} 次；A* 机器人走了 ${aw.walked.toFixed(4)}，重新规划 ${aw.replans} 次，总共扩展 ${aw.work} 次。`,
          )}
        </p>
      ) : null}
    </div>
  );
}

/** Both robots over the same seeded maps, by obstacle density and sensing radius. */
export function DstarTable({ rows = DSTAR_RECORDED }: { rows?: DstarRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const d20 = rows[2];
  const d30 = rows[4];
  const d30r = rows[5];
  return (
    <div className="space-y-2" data-dstar-table={rows.map((r) => `${r.density}r${r.radius}:${r.reachable}/${r.astar}/${r.dstar}/${r.astarWalked}/${r.dstarWalked}/${r.failed}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("D* Lite table", "D* Lite 表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-20`}>{t("obstacles", "障碍")}</th>
              <th className={head}>{t("sensing radius", "感知半径")}</th>
              <th className={head}>{t("maps with a path", "有路径的地图")}</th>
              <th className={head}>{t("expanded: A*", "扩展：A*")}</th>
              <th className={head}>{t("expanded: D* Lite", "扩展：D* Lite")}</th>
              <th className={head}>{t("D* Lite fewer", "D* Lite 更少")}</th>
              <th className={head}>{t("replans: A*", "重新规划：A*")}</th>
              <th className={head}>{t("replans: D* Lite", "重新规划：D* Lite")}</th>
              <th className={head}>{t("walked: A*", "行走：A*")}</th>
              <th className={head}>{t("walked: D* Lite", "行走：D* Lite")}</th>
              <th className={head}>{t("walls known", "已知墙")}</th>
              <th className={head}>{t("walks differ", "行走不同")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.density}-${r.radius}`} className="border-t border-line">
                <td className={cell}>{`${Math.round(100 * r.density)}%`}</td>
                <td className={cell}>{r.radius}</td>
                <td className={cell}>{`${r.reachable}/${JPS_MAPS}`}</td>
                <td className={cell}>{r.astar.toFixed(1)}</td>
                <td className={cell}>{r.dstar.toFixed(1)}</td>
                <td className={cell}>{`${r.dstarCheaper}/${r.reachable}`}</td>
                <td className={cell}>{r.astarReplans.toFixed(1)}</td>
                <td className={cell}>{r.dstarReplans.toFixed(1)}</td>
                <td className={cell}>{r.astarWalked.toFixed(2)}</td>
                <td className={cell}>{r.dstarWalked.toFixed(2)}</td>
                <td className={cell}>{r.optimal.toFixed(2)}</td>
                <td className={cell}>{`${r.walkDiffers}/${r.reachable}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${JPS_MAPS} seeded maps per density (the maps of the labs above, without the empty ones), means over the maps whose goal can be reached; expanded: every cell taken off the queue over the whole walk, the first plan included; replans: after the first plan; walked: length of the robot's walk; walls known: the shortest path if the robot had known every wall; walks differ: maps where the two robots' walks had different lengths. Every robot reached every reachable goal.`,
          `每种密度 ${JPS_MAPS} 张带种子地图（上面几个实验的地图；不含空地图），对目标可达的地图取平均；扩展：整个行走过程中从队列取出的每个格子，包括第一次规划；重新规划：第一次规划之后的次数；行走：机器人行走路线的长度；已知墙：如果机器人知道每一堵墙，最短路径的长度；行走不同：两个机器人行走长度不同的地图数。每个机器人都到达了每个可达的目标。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `D* Lite expanded about half to three-quarters as many cells as the A* robot in every row, and fewer on almost every map, even though it repairs after every discovery and the A* robot replans only when its plan is blocked. Seeing further helps both robots walk less, most at high density (at ${Math.round(100 * d30.density)}%: ${d30.dstarWalked.toFixed(1)} with radius ${d30.radius}, ${d30r.dstarWalked.toFixed(1)} with radius ${d30r.radius}), and saves the A* robot replans, but it gives D* Lite more walls to repair for, so its advantage narrows. The two robots' walks differ on most maps although both always follow a shortest path in what they believe: many paths tie, and a different path discovers different walls. How ties are broken moves the average walk by a few percent either way: with ties going to the lower cell index instead of a diagonal step first, D* Lite's walks at ${Math.round(100 * d20.density)}% with radius ${d20.radius} average ${DSTAR_INDEX_TIE_WALK.toFixed(2)} instead of ${d20.dstarWalked.toFixed(2)}, longer than the A* robot's ${d20.astarWalked.toFixed(2)}. So the table supports a claim about planning effort, not about walk length.`,
          `在每一行中，D* Lite 扩展的格子约为 A* 机器人的一半到四分之三，并且几乎在每张地图上都更少，尽管它每次发现墙都要修复，而 A* 机器人只在计划被挡住时才重新规划。看得更远让两个机器人都走得更少，在高密度时最明显（${Math.round(100 * d30.density)}% 时：半径 ${d30.radius} 走 ${d30.dstarWalked.toFixed(1)}，半径 ${d30r.radius} 走 ${d30r.dstarWalked.toFixed(1)}），也让 A* 机器人少重新规划，但它给了 D* Lite 更多需要修复的墙，所以它的优势缩小了。两个机器人的行走在大多数地图上不同，尽管两者总是沿着自己所认为的地图中的最短路径走：很多路径并列最短，而不同的路径会发现不同的墙。平局如何打破会让平均行走距离在两个方向上变化几个百分点：如果平局时选编号较小的格子而不是先走斜步，D* Lite 在 ${Math.round(100 * d20.density)}%、半径 ${d20.radius} 时的平均行走为 ${DSTAR_INDEX_TIE_WALK.toFixed(2)} 而不是 ${d20.dstarWalked.toFixed(2)}，比 A* 机器人的 ${d20.astarWalked.toFixed(2)} 更长。所以这张表支持的是关于规划开销的结论，而不是关于行走距离的结论。`,
        )}
      </p>
    </div>
  );
}
