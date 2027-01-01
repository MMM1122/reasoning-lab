"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { at, cbs, conflicts, independent, mapfInstance, prioritized, CBS_CAP, MAPF_AGENTS, MAPF_DENSITIES, MAPF_HORIZON, MAPF_INSTANCES, MAPF_SIZE, type MapfInstance, type MapfRow } from "@/lib/algorithms/mapf";

/** mapfRow(di, k) for every density and agent count (4 d.p.); recomputed by a unit test. */
export const MAPF_RECORDED: MapfRow[] = [
  { density: 0, agents: 2, instances: 50, solved: 50, capped: 0, indepConflicts: 0.12, indepFree: 44, prioFailed: 0, prioExcess: 0.14, prioAbove: 2, cbsNodes: 1.22 },
  { density: 0, agents: 4, instances: 50, solved: 49, capped: 1, indepConflicts: 0.64, indepFree: 27, prioFailed: 0, prioExcess: 0.4898, prioAbove: 9, cbsNodes: 1.7143 },
  { density: 0, agents: 6, instances: 50, solved: 50, capped: 0, indepConflicts: 1.62, indepFree: 12, prioFailed: 0, prioExcess: 1.04, prioAbove: 16, cbsNodes: 49.3 },
  { density: 0, agents: 8, instances: 50, solved: 50, capped: 0, indepConflicts: 3.02, indepFree: 4, prioFailed: 0, prioExcess: 3.1, prioAbove: 37, cbsNodes: 25.72 },
  { density: 0.1, agents: 2, instances: 50, solved: 50, capped: 0, indepConflicts: 0.2, indepFree: 40, prioFailed: 0, prioExcess: 0.12, prioAbove: 3, cbsNodes: 1.32 },
  { density: 0.1, agents: 4, instances: 50, solved: 50, capped: 0, indepConflicts: 0.64, indepFree: 29, prioFailed: 0, prioExcess: 0.26, prioAbove: 7, cbsNodes: 3.88 },
  { density: 0.1, agents: 6, instances: 50, solved: 50, capped: 0, indepConflicts: 2.26, indepFree: 6, prioFailed: 1, prioExcess: 0.9184, prioAbove: 16, cbsNodes: 11.42 },
  { density: 0.1, agents: 8, instances: 50, solved: 47, capped: 3, indepConflicts: 4.04, indepFree: 1, prioFailed: 0, prioExcess: 2.2766, prioAbove: 37, cbsNodes: 62.4043 },
  { density: 0.2, agents: 2, instances: 50, solved: 50, capped: 0, indepConflicts: 0.16, indepFree: 42, prioFailed: 0, prioExcess: 0.16, prioAbove: 2, cbsNodes: 1.22 },
  { density: 0.2, agents: 4, instances: 50, solved: 50, capped: 0, indepConflicts: 0.96, indepFree: 18, prioFailed: 3, prioExcess: 0.8085, prioAbove: 11, cbsNodes: 19.38 },
  { density: 0.2, agents: 6, instances: 50, solved: 47, capped: 3, indepConflicts: 3.2, indepFree: 8, prioFailed: 6, prioExcess: 1.5366, prioAbove: 18, cbsNodes: 99.3191 },
  { density: 0.2, agents: 8, instances: 50, solved: 40, capped: 10, indepConflicts: 7.02, indepFree: 0, prioFailed: 7, prioExcess: 4.3939, prioAbove: 27, cbsNodes: 250.25 },
  { density: 0.3, agents: 2, instances: 50, solved: 50, capped: 0, indepConflicts: 0.28, indepFree: 40, prioFailed: 2, prioExcess: 0.1875, prioAbove: 3, cbsNodes: 1.62 },
  { density: 0.3, agents: 4, instances: 50, solved: 50, capped: 0, indepConflicts: 1.58, indepFree: 8, prioFailed: 6, prioExcess: 1, prioAbove: 14, cbsNodes: 82.6 },
  { density: 0.3, agents: 6, instances: 50, solved: 41, capped: 9, indepConflicts: 4.1, indepFree: 1, prioFailed: 9, prioExcess: 4.4688, prioAbove: 24, cbsNodes: 459.9024 },
  { density: 0.3, agents: 8, instances: 50, solved: 16, capped: 34, indepConflicts: 9, indepFree: 1, prioFailed: 7, prioExcess: 3.5556, prioAbove: 7, cbsNodes: 447.75 },
];

type Method = "independent" | "prioritized" | "cbs";
const CELL = 28;

export function AgentsView({ inst, paths, t, clash, label, marks = [] }: { inst: MapfInstance; paths: number[][] | null; t: number; clash: Set<number>; label: string; marks?: number[] }) {
  const { map } = inst;
  const cx = (i: number) => ((i % map.w) + 0.5) * CELL;
  const cy = (i: number) => (Math.floor(i / map.w) + 0.5) * CELL;
  return (
    <svg viewBox={`0 0 ${map.w * CELL} ${map.h * CELL}`} className="w-full max-w-[18rem] border border-line" role="img" aria-label={label}>
      {Array.from(map.blocked, (b, i) => (
        <rect key={`c${i}`} x={(i % map.w) * CELL} y={Math.floor(i / map.w) * CELL} width={CELL} height={CELL} fill={b ? "var(--text)" : "none"} opacity={b ? 0.75 : 1} stroke="var(--border)" strokeWidth={0.5} />
      ))}
      {marks.map((c) => (
        <rect key={`m${c}`} x={(c % map.w) * CELL + 3} y={Math.floor(c / map.w) * CELL + 3} width={CELL - 6} height={CELL - 6} fill="none" stroke="var(--current)" strokeWidth={1} strokeDasharray="3 2" />
      ))}
      {paths?.map((p, a) => <polyline key={`p${a}`} points={p.map((c) => `${cx(c)},${cy(c)}`).join(" ")} fill="none" stroke="var(--muted)" strokeWidth={1.5} opacity={0.6} />)}
      {inst.goals.map((g, a) => (
        <g key={`g${a}`}>
          <rect x={cx(g) - 9} y={cy(g) - 9} width={18} height={18} fill="none" stroke="var(--solution)" strokeWidth={1.5} />
          <text x={cx(g)} y={cy(g) + 3} textAnchor="middle" fontSize={8} fill="var(--solution)">{a + 1}</text>
        </g>
      ))}
      {(paths ?? inst.starts.map((s) => [s])).map((p, a) => {
        const c = at(p, t);
        return (
          <g key={`a${a}`}>
            <circle cx={cx(c)} cy={cy(c)} r={9} fill="var(--frontier)" stroke={clash.has(c) ? "var(--error)" : "none"} strokeWidth={3} />
            <text x={cx(c)} y={cy(c) + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill="var(--surface)">{a + 1}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** Multi-agent pathfinding: independent plans, prioritized planning and conflict-based search. */
export function MapfLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const d = MAPF_RECORDED.find((r) => r.density === 0.2 && r.agents === 6)!;
  const share = d.prioFailed / d.solved;
  const answer = share < 0.03 ? 0 : share < 0.3 ? 1 : 2;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-mapf-lab>
      <h3 className="font-medium">{t("Several agents at once: paths that do not collide", "多个智能体同时行动：互不相撞的路径")}</h3>
      <p className="text-sm">
        {t(
          "Warehouse robots share the same aisles, so a path that is shortest for one robot can run straight into another. Each robot moves one cell or waits at each time step; two may not stand in the same cell at the same moment or swap cells in one step, and a robot stays where it is once it reaches its goal. Planning each robot alone ignores all of this. Planning them one at a time, each avoiding the cells and moments the earlier ones have reserved, is fast but can trap a later robot. Conflict-based search finds a collision-free plan with the smallest total time, or gives up after a budget.",
          "仓库机器人共用同样的通道，所以对一个机器人最短的路径可能直接撞上另一个。每个机器人在每个时间步移动一格或等待；两个机器人不能在同一时刻站在同一格，也不能在一步中互换位置，机器人到达目标后就停在那里。单独为每个机器人规划会忽略这一切。一个接一个地规划，每个都避开前面机器人预约的格子和时刻，速度快，但可能困住后面的机器人。基于冲突的搜索（conflict-based search, CBS）能找到总时间最小的无碰撞方案，或在预算用完后放弃。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Instances: ${MAPF_SIZE} × ${MAPF_SIZE} 4-connected grids, starts and goals drawn from the largest free region, ${MAPF_INSTANCES} seeded instances per density and agent count. An agent's cost is the time it last arrives at its goal; the objective is the sum over agents. Prioritized planning goes in agent order with space-time A* and a reservation table, in the spirit of Silver's cooperative pathfinding (2005); an agent may stop at its goal only after every earlier agent has passed through it. CBS (Sharon, Stern, Felner and Sturtevant, 2015) plans each agent alone, finds the first conflict, and branches on which of the two agents must avoid it; it is stopped after ${CBS_CAP.toLocaleString("en-US")} nodes. Plans are cut off at ${MAPF_HORIZON} steps.`,
          `实例：${MAPF_SIZE} × ${MAPF_SIZE} 的 4 连通网格，起点和目标取自最大空闲区域，每种密度和智能体数量有 ${MAPF_INSTANCES} 个带种子实例。一个智能体的代价是它最后到达目标的时刻；目标是所有智能体代价之和。优先级规划按智能体顺序用时空 A*（space-time A*）和预约表（reservation table）规划，思路来自 Silver 的协作寻路（2005）；只有在所有更早的智能体都经过其目标之后，智能体才能停在目标上。CBS（Sharon、Stern、Felner 与 Sturtevant，2015）先单独规划每个智能体，找到第一个冲突，再分支决定两个智能体中哪个必须避开它；它在 ${CBS_CAP.toLocaleString("en-US")} 个节点后停止。方案在 ${MAPF_HORIZON} 步处截断。`,
        )}
      </p>
      <MapfExplorer />
      <Predict
        question={{
          en: `With ${d.agents} agents on maps with ${Math.round(100 * d.density)}% obstacles, conflict-based search found a collision-free plan for ${d.solved} of ${d.instances} instances. On those ${d.solved}, how often does prioritized planning, in a fixed order, fail to find any plan?`,
          zh: `在障碍为 ${Math.round(100 * d.density)}% 的地图上有 ${d.agents} 个智能体时，基于冲突的搜索为 ${d.instances} 个实例中的 ${d.solved} 个找到了无碰撞方案。在这 ${d.solved} 个实例上，按固定顺序的优先级规划有多少次找不到任何方案？`,
        }}
        options={[
          { en: "Never: each agent can always wait until the way is clear", zh: "从不：每个智能体总能等到路通为止" },
          { en: "About one in eight", zh: "大约八分之一" },
          { en: "About half the time", zh: "大约一半" },
        ]}
        answer={answer}
        explanation={{
          en: `About one in eight: ${d.prioFailed} of ${d.solved} (${(100 * share).toFixed(1)}%). Waiting does not help when an earlier agent has parked on the only way through, or when its path runs through a later agent's start before that agent can get out of the way: earlier agents never make room. When it did succeed, prioritized planning's total time was above the optimum on ${d.prioAbove} instances, by ${d.prioExcess.toFixed(2)} steps on average. Planning every agent alone gave collision-free plans on only ${d.indepFree} of ${d.instances}.`,
          zh: `大约八分之一：${d.solved} 个中有 ${d.prioFailed} 个（${(100 * share).toFixed(1)}%）。当更早的智能体停在唯一的通道上，或者它的路径在后一个智能体来得及让开之前就穿过其起点时，等待也无济于事：更早的智能体从不让路。在成功的情况下，优先级规划的总时间在 ${d.prioAbove} 个实例上高于最优，平均多 ${d.prioExcess.toFixed(2)} 步。单独规划每个智能体，只在 ${d.instances} 个中的 ${d.indepFree} 个上得到无碰撞方案。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <MapfTable />}
    </div>
  );
}

/** One seeded instance, replayed step by step under one method. */
export function MapfExplorer({ initialDensity = 2, initialAgents = 6, initialInstance = 0, initialMethod = "independent" }: { initialDensity?: number; initialAgents?: number; initialInstance?: number; initialMethod?: Method }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const [k, setK] = useState(initialAgents);
  const [s, setS] = useState(initialInstance);
  const [method, setMethod] = useState<Method>(initialMethod);
  const inst = mapfInstance(di, k, s);
  const ind = independent(inst);
  const pri = prioritized(inst);
  const opt = cbs(inst);
  const res = method === "independent" ? ind : method === "prioritized" ? pri : opt;
  const paths = res.paths;
  const T = paths ? Math.max(...paths.map((p) => p.length)) - 1 : 0;
  const key = `${di}|${k}|${s}|${method}`;
  const [tState, setT] = useState<{ key: string; t: number } | null>(null);
  const all = paths ? conflicts(paths) : [];
  // open on the first conflict, if there is one
  const time = tState && tState.key === key ? Math.min(tState.t, T) : all.length ? all[0].t : T;
  const now = all.filter((c) => c.t === time);
  const clash = new Set(now.flatMap((c) => c.cells));
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const rc = (i: number) => `(${Math.floor(i / inst.map.w)}, ${i % inst.map.w})`;
  const methodLabel = (m: Method) => (m === "independent" ? t("each agent alone", "每个智能体单独规划") : m === "prioritized" ? t("prioritized, agent order", "优先级规划，按智能体顺序") : t("conflict-based search", "基于冲突的搜索"));
  const costOf = (r: { paths: number[][] | null; cost: number }) => (r.paths ? String(r.cost) : t("failed", "失败"));
  return (
    <div className="space-y-2 border border-line p-3" data-mapf={`${MAPF_DENSITIES[di]}|${k}|${s + 1}|${method}|${ind.cost},${conflicts(ind.paths!).length}|${pri.paths ? pri.cost : "fail"}|${opt.paths ? opt.cost : opt.capped ? "capped" : "none"},${opt.nodes}|${time}:${now.length}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("obstacles for the agents", "智能体地图的障碍")}</span>
          <select className={`${selectClass} max-w-full`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
            {MAPF_DENSITIES.map((dd, i) => (
              <option key={dd} value={i}>
                {`${Math.round(100 * dd)}%`}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("number of agents", "智能体数量")}</span>
          <select className={`${selectClass} max-w-full`} value={k} onChange={(e) => setK(Number(e.target.value))}>
            {MAPF_AGENTS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("planning method", "规划方法")}</span>
          <select className={`${selectClass} max-w-full`} value={method} onChange={(e) => setMethod(e.target.value as Method)}>
            {(["independent", "prioritized", "cbs"] as Method[]).map((m) => (
              <option key={m} value={m}>
                {methodLabel(m)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-48 flex-1">
          <Slider label={t("agent instance", "智能体实例")} value={s} min={0} max={MAPF_INSTANCES - 1} onChange={setS} format={(v) => t(`${v + 1} of ${MAPF_INSTANCES}`, `第 ${v + 1} 个，共 ${MAPF_INSTANCES} 个`)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("time step shown", "显示的时间步")} value={time} min={0} max={Math.max(T, 0)} onChange={(v) => setT({ key, t: v })} />
        </div>
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Plans compared", "方案比较")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className={`${head} min-w-36`}>{t("method", "方法")}</th>
              <th className={head}>{t("sum of costs", "代价之和")}</th>
              <th className={head}>{t("conflicts", "冲突")}</th>
            </tr>
          </thead>
          <tbody>
            {([["independent", ind], ["prioritized", pri], ["cbs", opt]] as const).map(([m, r]) => (
              <tr key={m} className="border-t border-line">
                <td className={cell}>{methodLabel(m)}</td>
                <td className={cell}>{m === "cbs" && !opt.paths && opt.capped ? t(`stopped after ${opt.nodes} nodes`, `${opt.nodes} 个节点后停止`) : costOf(r)}</td>
                <td className={cell}>{r.paths ? conflicts(r.paths).length : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {paths
          ? t(
              `At time ${time} of ${T}: ${now.length ? `${now.length} conflict${now.length > 1 ? "s" : ""} (${now.map((c) => `agents ${c.a + 1} and ${c.b + 1} ${c.kind === "vertex" ? `both at ${rc(c.cells[0])}` : `swap ${rc(c.cells[0])} and ${rc(c.cells[1])}`}`).join("; ")})` : "no conflict"}. This plan has ${all.length} conflict${all.length === 1 ? "" : "s"} in all.`,
              `第 ${time} 步（共 ${T} 步）：${now.length ? `${now.length} 个冲突（${now.map((c) => `智能体 ${c.a + 1} 和 ${c.b + 1} ${c.kind === "vertex" ? `同在 ${rc(c.cells[0])}` : `互换 ${rc(c.cells[0])} 和 ${rc(c.cells[1])}`}`).join("；")}）` : "没有冲突"}。这个方案一共有 ${all.length} 个冲突。`,
            )
          : t(
              method === "prioritized" ? "Prioritized planning failed: some agent found no path around the earlier agents' reservations within the horizon. The agents are shown at their starts." : "Conflict-based search gave up within its node budget. The agents are shown at their starts.",
              method === "prioritized" ? "优先级规划失败：某个智能体在时间上限内找不到绕开更早智能体预约的路径。图中显示智能体位于起点。" : "基于冲突的搜索在节点预算内放弃了。图中显示智能体位于起点。",
            )}
      </p>
      <figure className="space-y-1">
        <AgentsView inst={inst} paths={paths} t={time} clash={clash} label={t(`${k} agents at time ${time}`, `${k} 个智能体在第 ${time} 步`)} />
        <figcaption className="font-mono text-[11px] text-muted">
          {t("agents (numbered blue discs, ringed red when in conflict), their goals (green squares with the same numbers) and their whole paths (grey lines)", "智能体（带编号的蓝色圆点，发生冲突时套红圈）、它们的目标（带相同编号的绿色方框）和完整路径（灰线）")}
        </figcaption>
      </figure>
    </div>
  );
}

/** The three methods over the seeded instances, for one obstacle density. */
export function MapfTable({ rows = MAPF_RECORDED, initialDensity = 2 }: { rows?: MapfRow[]; initialDensity?: number }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const density = MAPF_DENSITIES[di];
  const shown = rows.filter((r) => r.density === density);
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  return (
    <div className="space-y-2" data-mapf-table={`${density}:${shown.map((r) => `${r.agents}/${r.solved}/${r.capped}/${r.indepFree}/${r.prioFailed}/${r.prioAbove}`).join(" ")}`}>
      <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
        <span className="font-mono text-muted">{t("obstacles in the agent table", "智能体表中的障碍")}</span>
        <select className={`${selectClass} max-w-full self-start`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
          {MAPF_DENSITIES.map((dd, i) => (
            <option key={dd} value={i}>
              {`${Math.round(100 * dd)}%`}
            </option>
          ))}
        </select>
      </label>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Multi-agent pathfinding table", "多智能体寻路表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-20`}>{t("agents", "智能体")}</th>
              <th className={head}>{t("CBS solved / stopped", "CBS 求解 / 停止")}</th>
              <th className={head}>{t("alone: conflict-free, mean conflicts", "单独：无冲突、平均冲突")}</th>
              <th className={head}>{t("prioritized failed (of solved)", "优先级失败（在已解中）")}</th>
              <th className={head}>{t("prioritized above optimal, mean extra steps", "优先级高于最优、平均多出步数")}</th>
              <th className={head}>{t("CBS nodes", "CBS 节点")}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.agents} className="border-t border-line">
                <td className={cell}>{r.agents}</td>
                <td className={cell}>{`${r.solved} / ${r.capped}`}</td>
                <td className={cell}>{`${r.indepFree}/${r.instances}, ${r.indepConflicts.toFixed(2)}`}</td>
                <td className={cell}>{`${r.prioFailed}/${r.solved}`}</td>
                <td className={cell}>{`${r.prioAbove}, ${r.prioExcess.toFixed(2)}`}</td>
                <td className={cell}>{r.cbsNodes.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${MAPF_INSTANCES} seeded instances per row. Prioritized planning is compared only on instances CBS solved; its extra steps are averaged over the instances both solved. CBS nodes: mean high-level nodes on the instances it solved. An instance CBS stopped on may or may not have a solution.`,
          `每行 ${MAPF_INSTANCES} 个带种子实例。优先级规划只在 CBS 求解的实例上比较；它多出的步数对两者都求解的实例取平均。CBS 节点：在它求解的实例上高层节点数的平均。CBS 停止的实例可能有解，也可能无解。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "Collisions are the rule, not the exception: with six agents, planning each alone gave a collision-free plan on at most 12 of 50 instances, and with eight on at most 4. Prioritized planning repairs that cheaply, at a few extra steps in total on average (0.1 to 4.5, depending on the row), but it is incomplete: it failed on instances that had a solution, more often as the map got more cluttered, because agents planned first never make room for the rest. Conflict-based search is complete and optimal, but its tree of constraints can grow very fast: with eight agents at 30% obstacles it was stopped on most instances. Which of these a real system uses depends on how many agents it has, how cluttered the space is, and whether a guarantee is worth the time.",
          "碰撞是常态而不是例外：有六个智能体时，单独规划每个智能体最多在 50 个实例中的 12 个上得到无碰撞方案，有八个时最多 4 个。优先级规划以很小的代价修复了这一点，总代价平均只多几步（视行而定，0.1 到 4.5），但它不完备：它在有解的实例上失败，而且地图越拥挤越常失败，因为先规划的智能体从不给其余的让路。基于冲突的搜索是完备且最优的，但它的约束树可能增长得非常快：在障碍为 30% 的地图上有八个智能体时，它在多数实例上被停止。真实系统用哪一种，取决于它有多少智能体、空间有多拥挤，以及保证是否值得花那些时间。",
        )}
      </p>
    </div>
  );
}
