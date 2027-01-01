"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { whca, WHCA_MAX_STEPS, WHCA_WINDOWS, type WhcaRow } from "@/lib/algorithms/whca";
import { MAPF_AGENTS, MAPF_DENSITIES, MAPF_INSTANCES, mapfInstance } from "@/lib/algorithms/mapf";
import { AgentsView } from "./MapfLab";

/** whcaRow(di, k) for every density and agent count (4 d.p.); recomputed by a unit test. */
export const WHCA_RECORDED: WhcaRow[] = [
  { density: 0, agents: 2, instances: 50, optimal: 50, prioFailed: 0, prioRatio: 1.0122, windows: [{ w: 2, solved: 47, boxed: 0, timeout: 3, ratio: 1.0158, expanded: 77.58 }, { w: 4, solved: 50, boxed: 0, timeout: 0, ratio: 1.0179, expanded: 40.78 }, { w: 8, solved: 50, boxed: 0, timeout: 0, ratio: 1.0122, expanded: 41.04 }, { w: 16, solved: 50, boxed: 0, timeout: 0, ratio: 1.0122, expanded: 46.88 }] },
  { density: 0, agents: 4, instances: 50, optimal: 49, prioFailed: 0, prioRatio: 1.0231, windows: [{ w: 2, solved: 46, boxed: 0, timeout: 4, ratio: 1.0229, expanded: 181.82 }, { w: 4, solved: 50, boxed: 0, timeout: 0, ratio: 1.0264, expanded: 86.96 }, { w: 8, solved: 50, boxed: 0, timeout: 0, ratio: 1.0231, expanded: 84.18 }, { w: 16, solved: 50, boxed: 0, timeout: 0, ratio: 1.0231, expanded: 90.22 }] },
  { density: 0, agents: 6, instances: 50, optimal: 50, prioFailed: 0, prioRatio: 1.0315, windows: [{ w: 2, solved: 43, boxed: 0, timeout: 7, ratio: 1.0435, expanded: 390.7 }, { w: 4, solved: 49, boxed: 0, timeout: 1, ratio: 1.036, expanded: 173.24 }, { w: 8, solved: 50, boxed: 0, timeout: 0, ratio: 1.0315, expanded: 143.88 }, { w: 16, solved: 50, boxed: 0, timeout: 0, ratio: 1.0315, expanded: 164.66 }] },
  { density: 0, agents: 8, instances: 50, optimal: 50, prioFailed: 0, prioRatio: 1.0809, windows: [{ w: 2, solved: 40, boxed: 0, timeout: 10, ratio: 1.0973, expanded: 657.86 }, { w: 4, solved: 50, boxed: 0, timeout: 0, ratio: 1.0856, expanded: 199.04 }, { w: 8, solved: 50, boxed: 0, timeout: 0, ratio: 1.0809, expanded: 199.12 }, { w: 16, solved: 50, boxed: 0, timeout: 0, ratio: 1.0809, expanded: 229.54 }] },
  { density: 0.1, agents: 2, instances: 50, optimal: 50, prioFailed: 0, prioRatio: 1.0093, windows: [{ w: 2, solved: 47, boxed: 0, timeout: 3, ratio: 1.0099, expanded: 77.44 }, { w: 4, solved: 49, boxed: 0, timeout: 1, ratio: 1.0095, expanded: 55.46 }, { w: 8, solved: 50, boxed: 0, timeout: 0, ratio: 1.0093, expanded: 41.42 }, { w: 16, solved: 50, boxed: 0, timeout: 0, ratio: 1.0093, expanded: 46.02 }] },
  { density: 0.1, agents: 4, instances: 50, optimal: 50, prioFailed: 0, prioRatio: 1.0098, windows: [{ w: 2, solved: 49, boxed: 0, timeout: 1, ratio: 1.0171, expanded: 123.9 }, { w: 4, solved: 50, boxed: 0, timeout: 0, ratio: 1.0138, expanded: 90.84 }, { w: 8, solved: 50, boxed: 0, timeout: 0, ratio: 1.0098, expanded: 91.14 }, { w: 16, solved: 50, boxed: 0, timeout: 0, ratio: 1.0098, expanded: 100.38 }] },
  { density: 0.1, agents: 6, instances: 50, optimal: 50, prioFailed: 1, prioRatio: 1.0266, windows: [{ w: 2, solved: 37, boxed: 1, timeout: 12, ratio: 1.0403, expanded: 551.46 }, { w: 4, solved: 47, boxed: 1, timeout: 2, ratio: 1.0473, expanded: 209.6 }, { w: 8, solved: 49, boxed: 1, timeout: 0, ratio: 1.0321, expanded: 145.02 }, { w: 16, solved: 49, boxed: 1, timeout: 0, ratio: 1.0266, expanded: 166.26 }] },
  { density: 0.1, agents: 8, instances: 50, optimal: 50, prioFailed: 3, prioRatio: 1.0484, windows: [{ w: 2, solved: 23, boxed: 4, timeout: 23, ratio: 1.0538, expanded: 1220.68 }, { w: 4, solved: 44, boxed: 2, timeout: 4, ratio: 1.066, expanded: 390.16 }, { w: 8, solved: 47, boxed: 0, timeout: 3, ratio: 1.0487, expanded: 403.86 }, { w: 16, solved: 47, boxed: 0, timeout: 3, ratio: 1.0484, expanded: 601.36 }] },
  { density: 0.2, agents: 2, instances: 50, optimal: 50, prioFailed: 0, prioRatio: 1.0097, windows: [{ w: 2, solved: 49, boxed: 0, timeout: 1, ratio: 1.0153, expanded: 53.48 }, { w: 4, solved: 49, boxed: 0, timeout: 1, ratio: 1.0099, expanded: 50.78 }, { w: 8, solved: 50, boxed: 0, timeout: 0, ratio: 1.0097, expanded: 38.78 }, { w: 16, solved: 50, boxed: 0, timeout: 0, ratio: 1.0097, expanded: 44.66 }] },
  { density: 0.2, agents: 4, instances: 50, optimal: 50, prioFailed: 3, prioRatio: 1.0324, windows: [{ w: 2, solved: 41, boxed: 1, timeout: 8, ratio: 1.0427, expanded: 281.34 }, { w: 4, solved: 46, boxed: 0, timeout: 4, ratio: 1.0438, expanded: 184.68 }, { w: 8, solved: 47, boxed: 0, timeout: 3, ratio: 1.0324, expanded: 189.84 }, { w: 16, solved: 47, boxed: 0, timeout: 3, ratio: 1.0324, expanded: 248.08 }] },
  { density: 0.2, agents: 6, instances: 50, optimal: 50, prioFailed: 9, prioRatio: 1.0426, windows: [{ w: 2, solved: 30, boxed: 2, timeout: 18, ratio: 1.0412, expanded: 762.48 }, { w: 4, solved: 35, boxed: 1, timeout: 14, ratio: 1.0334, expanded: 595.24 }, { w: 8, solved: 39, boxed: 0, timeout: 11, ratio: 1.0381, expanded: 570.76 }, { w: 16, solved: 40, boxed: 0, timeout: 10, ratio: 1.0432, expanded: 834.86 }] },
  { density: 0.2, agents: 8, instances: 50, optimal: 45, prioFailed: 12, prioRatio: 1.0854, windows: [{ w: 2, solved: 21, boxed: 4, timeout: 25, ratio: 1.1185, expanded: 1318.2 }, { w: 4, solved: 31, boxed: 2, timeout: 17, ratio: 1.0986, expanded: 942.44 }, { w: 8, solved: 36, boxed: 2, timeout: 12, ratio: 1.0814, expanded: 854.9 }, { w: 16, solved: 38, boxed: 2, timeout: 10, ratio: 1.0867, expanded: 1172.34 }] },
  { density: 0.3, agents: 2, instances: 50, optimal: 50, prioFailed: 2, prioRatio: 1.0119, windows: [{ w: 2, solved: 48, boxed: 0, timeout: 2, ratio: 1.0119, expanded: 65.12 }, { w: 4, solved: 48, boxed: 0, timeout: 2, ratio: 1.0119, expanded: 66.78 }, { w: 8, solved: 48, boxed: 0, timeout: 2, ratio: 1.0119, expanded: 87.08 }, { w: 16, solved: 48, boxed: 0, timeout: 2, ratio: 1.0119, expanded: 118.32 }] },
  { density: 0.3, agents: 4, instances: 50, optimal: 50, prioFailed: 6, prioRatio: 1.0354, windows: [{ w: 2, solved: 40, boxed: 1, timeout: 9, ratio: 1.0352, expanded: 307.56 }, { w: 4, solved: 43, boxed: 1, timeout: 6, ratio: 1.0488, expanded: 239.36 }, { w: 8, solved: 44, boxed: 1, timeout: 5, ratio: 1.0354, expanded: 250.4 }, { w: 16, solved: 44, boxed: 1, timeout: 5, ratio: 1.0354, expanded: 330.4 }] },
  { density: 0.3, agents: 6, instances: 50, optimal: 45, prioFailed: 16, prioRatio: 1.1131, windows: [{ w: 2, solved: 23, boxed: 4, timeout: 23, ratio: 1.077, expanded: 923.94 }, { w: 4, solved: 28, boxed: 3, timeout: 19, ratio: 1.1014, expanded: 780.9 }, { w: 8, solved: 32, boxed: 3, timeout: 15, ratio: 1.0998, expanded: 823.58 }, { w: 16, solved: 34, boxed: 3, timeout: 13, ratio: 1.1131, expanded: 1154.36 }] },
  { density: 0.3, agents: 8, instances: 50, optimal: 27, prioFailed: 32, prioRatio: 1.1021, windows: [{ w: 2, solved: 4, boxed: 12, timeout: 34, ratio: 1.0278, expanded: 1672.76 }, { w: 4, solved: 9, boxed: 9, timeout: 32, ratio: 1.066, expanded: 1556.44 }, { w: 8, solved: 13, boxed: 5, timeout: 32, ratio: 1.114, expanded: 1872.64 }, { w: 16, solved: 17, boxed: 4, timeout: 29, ratio: 1.1021, expanded: 2518.56 }] },
];

/** Windowed cooperative pathfinding: plan a few steps ahead, carry out half, re-plan. */
export function WhcaLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const d = WHCA_RECORDED.find((r) => r.density === 0.1 && r.agents === 8)!;
  const w2 = d.windows[0];
  const w8 = d.windows[2];
  const failed = w2.boxed + w2.timeout;
  const answer = failed <= 2 * d.prioFailed + 2 ? 0 : failed < d.instances / 2 ? 1 : 2;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-whca-lab>
      <h3 className="font-medium">{t("Planning a few steps ahead: windowed cooperative pathfinding", "只往前规划几步：窗口化协作寻路")}</h3>
      <p className="text-sm">
        {t(
          "Robots in a warehouse keep receiving new jobs, so planning every path to the end is wasted effort. Windowed planning looks only W steps ahead: every few steps the agents plan in turn, each reserving its next W steps so the later ones avoid it, and beyond the window each agent trusts its plain distance to the goal. It is cheap and keeps going, but it gives up the guarantee that every agent arrives.",
          "仓库里的机器人不断收到新任务，所以把每条路径都规划到底是白费力气。窗口化规划只往前看 W 步：每隔几步，智能体轮流规划，各自预约接下来的 W 步让后面的智能体避开，而在窗口之外，每个智能体只相信它到目标的普通距离。它便宜而且能持续运行，但放弃了每个智能体都能到达的保证。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `In the spirit of Silver's windowed hierarchical cooperative A* (2005). Every R = max(1, ⌊W/2⌋) steps the agents plan in agent order; each window search is space-time A* that avoids this round's earlier reservations and the other agents' current cells, costs one per step except waiting on the agent's own goal, and adds the true distance from the window's end. Only the first R steps are carried out. A run succeeds when every agent is on its goal at once; it fails if an agent finds no window path (boxed in) or if not all agents are home after ${WHCA_MAX_STEPS} steps (timed out). Same seeded instances as above; optimal costs from cardinal-first CBS.`,
          `思路来自 Silver 的窗口化分层协作 A*（windowed hierarchical cooperative A*，2005）。每 R = max(1, ⌊W/2⌋) 步，智能体按编号顺序规划；每次窗口搜索都是避开本轮更早预约和其他智能体当前格子的时空 A*（space-time A*），除了在自己目标上等待以外每步代价为 1，并加上从窗口末端到目标的真实距离。只执行前 R 步。所有智能体同时在各自目标上时运行成功；若某个智能体找不到窗口路径（被困住，boxed in），或 ${WHCA_MAX_STEPS} 步后并非所有智能体都到家（超时，timed out），运行失败。实例与上面相同；最优代价来自关键冲突优先的 CBS。`,
        )}
      </p>
      <WhcaExplorer />
      <Predict
        question={{
          en: `With ${d.agents} agents at ${Math.round(100 * d.density)}% obstacles, full prioritized planning (each agent planned to the end, in the same order) fails on ${d.prioFailed} of ${d.instances} instances. On how many does windowed planning with W = 2 fail?`,
          zh: `在障碍为 ${Math.round(100 * d.density)}% 的地图上有 ${d.agents} 个智能体时，完整的优先级规划（每个智能体按同样顺序规划到底）在 ${d.instances} 个实例中的 ${d.prioFailed} 个上失败。W = 2 的窗口化规划在多少个实例上失败？`,
        }}
        options={[
          { en: "About as many: the agents still plan in the same order", zh: "差不多：智能体仍然按同样的顺序规划" },
          { en: "Noticeably more, but under half", zh: "明显更多，但不到一半" },
          { en: "More than half", zh: "超过一半" },
        ]}
        answer={answer}
        explanation={{
          en: `More than half: ${failed} of ${d.instances}, ${w2.boxed} boxed in and ${w2.timeout} timed out. None of them are collisions, which the reservations rule out. They are runs where the agents never all get home, for instance because an agent sitting on its goal plans first and waits there for free, so an agent stuck behind it in a corridor waits forever. With W = 8 the failures fall to ${w8.boxed + w8.timeout}, as few as full prioritized planning, and the plans it finishes cost ${w8.ratio.toFixed(3)} times the optimum on average.`,
          zh: `超过一半：${d.instances} 个中有 ${failed} 个，其中 ${w2.boxed} 个被困住、${w2.timeout} 个超时。它们都不是碰撞，预约排除了碰撞。它们是智能体始终无法全部到家的运行，例如停在自己目标上的智能体先规划，并且在那里等待不花代价，所以走廊里被堵在它后面的智能体会永远等下去。W = 8 时失败降到 ${w8.boxed + w8.timeout} 个，与完整的优先级规划一样少，而它完成的方案平均代价是最优的 ${w8.ratio.toFixed(3)} 倍。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <WhcaTable />}
    </div>
  );
}

/** One seeded instance under one window, replayed step by step with the current round's windows. */
export function WhcaExplorer({ initialDensity = 2, initialAgents = 6, initialInstance = 43, initialWindow = 4, initialRotate = false, initialYield = false }: { initialDensity?: number; initialAgents?: number; initialInstance?: number; initialWindow?: number; initialRotate?: boolean; initialYield?: boolean }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const [k, setK] = useState(initialAgents);
  const [s, setS] = useState(initialInstance);
  const [W, setW] = useState(initialWindow);
  const [rotate, setRotate] = useState(initialRotate);
  const [yieldGoal, setYield] = useState(initialYield);
  const inst = mapfInstance(di, k, s);
  const res = whca(inst, W, WHCA_MAX_STEPS, { rotate, yieldGoal });
  const T = res.paths[0].length - 1;
  const key = `${di}|${k}|${s}|${W}|${rotate}|${yieldGoal}`;
  const [tState, setT] = useState<{ key: string; v: number } | null>(null);
  const time = tState && tState.key === key ? Math.min(tState.v, T) : T;
  let ri = 0;
  while (ri + 1 < res.rounds.length && res.rounds[ri + 1].t0 <= time) ri++;
  const round = res.rounds[ri];
  const rc = (i: number) => `(${Math.floor(i / inst.map.w)}, ${i % inst.map.w})`;
  const home = res.paths.filter((p, i) => p[Math.min(time, p.length - 1)] === inst.goals[i]).length;
  const outcome =
    res.outcome === "solved"
      ? t(`every agent home at time ${T}; sum of costs ${res.cost}`, `所有智能体在时刻 ${T} 到家；代价之和 ${res.cost}`)
      : res.outcome === "boxed-in"
        ? t(`failed at time ${T}: agent ${round.plans.indexOf(null) + 1} found no window path (boxed in)`, `在时刻 ${T} 失败：智能体 ${round.plans.indexOf(null) + 1} 找不到窗口路径（被困住）`)
        : t(`failed: not all agents home after ${WHCA_MAX_STEPS} steps (timed out)`, `失败：${WHCA_MAX_STEPS} 步后并非所有智能体都到家（超时）`);
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  return (
    <div className="space-y-2 border border-line p-3" data-whca={`${MAPF_DENSITIES[di]}|${k}|${s + 1}|${W}|${res.outcome},${res.outcome === "solved" ? res.cost : T},${res.rounds.length}|${time}:${round.t0},${home}`} data-whca-opts={`${rotate ? "rotate" : "fixed"}|${yieldGoal ? "yield" : "keep"}|${round.order.map((i) => i + 1).join(",")}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("obstacles for windowed planning", "窗口化规划地图的障碍")}</span>
          <select className={`${selectClass} max-w-full`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
            {MAPF_DENSITIES.map((dd, i) => (
              <option key={dd} value={i}>
                {`${Math.round(100 * dd)}%`}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("agents for windowed planning", "窗口化规划的智能体")}</span>
          <select className={`${selectClass} max-w-full`} value={k} onChange={(e) => setK(Number(e.target.value))}>
            {MAPF_AGENTS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("window W", "窗口 W")}</span>
          <select className={`${selectClass} max-w-full`} value={W} onChange={(e) => setW(Number(e.target.value))}>
            {WHCA_WINDOWS.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("priority order", "优先顺序")}</span>
          <select className={`${selectClass} max-w-full`} value={rotate ? "rotate" : "fixed"} onChange={(e) => setRotate(e.target.value === "rotate")}>
            <option value="fixed">{t("fixed: agent 1 first", "固定：智能体 1 先")}</option>
            <option value="rotate">{t("rotating each round", "每轮轮换")}</option>
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("agents resting on their goals", "停在目标上的智能体")}</span>
          <select className={`${selectClass} max-w-full`} value={yieldGoal ? "yield" : "keep"} onChange={(e) => setYield(e.target.value === "yield")}>
            <option value="keep">{t("keep their turn", "保持原来的顺序")}</option>
            <option value="yield">{t("plan last and yield", "最后规划并让路")}</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-48 flex-1">
          <Slider label={t("windowed instance", "窗口化实例")} value={s} min={0} max={MAPF_INSTANCES - 1} onChange={setS} format={(v) => t(`${v + 1} of ${MAPF_INSTANCES}`, `第 ${v + 1} 个，共 ${MAPF_INSTANCES} 个`)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("windowed time shown", "显示的窗口化时刻")} value={time} min={0} max={T} onChange={(v) => setT({ key, v })} />
        </div>
      </div>
      <p className="text-sm">
        {t(`W = ${W}: ${outcome}. At time ${time}, ${home} of ${k} agents are on their goals; the round that started at time ${round.t0} planned these windows:`, `W = ${W}：${outcome}。在时刻 ${time}，${k} 个智能体中有 ${home} 个在目标上；从时刻 ${round.t0} 开始的那一轮规划了这些窗口：`)}
      </p>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Windows of this round", "本轮的窗口")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className={`${head} min-w-20`}>{t("agent", "智能体")}</th>
              <th className={head}>{t("planned", "规划次序")}</th>
              <th className={head}>{t("planned window (row, column)", "规划的窗口（行, 列）")}</th>
            </tr>
          </thead>
          <tbody>
            {round.plans.map((p, i) => (
              <tr key={i} className="border-t border-line">
                <td className={cell}>{i + 1}</td>
                <td className={cell}>{p === undefined ? "–" : round.order.indexOf(i) + 1}</td>
                <td className={cell}>{p ? p.map(rc).join(" → ") : p === null ? t("none: boxed in", "无：被困住") : t("not planned: an earlier agent was boxed in", "未规划：更早的智能体被困住")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <figure className="space-y-1">
        <AgentsView inst={inst} paths={res.paths} t={time} clash={new Set()} label={t(`${k} agents at time ${time}`, `${k} 个智能体在第 ${time} 步`)} />
        <figcaption className="max-w-[18rem] font-mono text-[11px] text-muted">{t("the agents at the time shown, their goals, and the paths they actually took (grey)", "显示时刻的智能体、它们的目标，以及它们实际走过的路径（灰线）")}</figcaption>
      </figure>
    </div>
  );
}

/** Windowed planning against full prioritized planning, for one obstacle density. */
export function WhcaTable({ rows = WHCA_RECORDED, initialDensity = 1 }: { rows?: WhcaRow[]; initialDensity?: number }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const density = MAPF_DENSITIES[di];
  const shown = rows.filter((r) => r.density === density);
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  return (
    <div className="space-y-2" data-whca-table={`${density}:${shown.map((r) => `${r.agents}/${r.prioFailed}/${r.windows.map((c) => c.boxed + c.timeout).join(",")}`).join(" ")}`}>
      <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
        <span className="font-mono text-muted">{t("obstacles in the window table", "窗口表中的障碍")}</span>
        <select className={`${selectClass} max-w-full self-start`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
          {MAPF_DENSITIES.map((dd, i) => (
            <option key={dd} value={i}>
              {`${Math.round(100 * dd)}%`}
            </option>
          ))}
        </select>
      </label>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Window size table", "窗口大小表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-20`}>{t("agents", "智能体")}</th>
              <th className={`${head} min-w-28`}>{t("planner", "规划方法")}</th>
              <th className={head}>{t("solved", "成功")}</th>
              <th className={head}>{t("boxed in", "被困住")}</th>
              <th className={head}>{t("timed out", "超时")}</th>
              <th className={head}>{t("cost / optimal", "代价 / 最优")}</th>
              <th className={head}>{t("expansions", "扩展")}</th>
            </tr>
          </thead>
          <tbody>
            {shown.flatMap((r) => [
              <tr key={`${r.agents}-p`} className="border-t border-line">
                <td className={cell}>{r.agents}</td>
                <td className={cell}>{t("full prioritized", "完整优先级")}</td>
                <td className={cell}>{`${r.instances - r.prioFailed}/${r.instances}`}</td>
                <td className={cell}>{r.prioFailed}</td>
                <td className={cell}>–</td>
                <td className={cell}>{r.prioRatio.toFixed(3)}</td>
                <td className={cell}>–</td>
              </tr>,
              ...r.windows.map((c) => (
                <tr key={`${r.agents}-${c.w}`}>
                  <td className={cell} />
                  <td className={cell}>{`W = ${c.w}`}</td>
                  <td className={cell}>{`${c.solved}/${r.instances}`}</td>
                  <td className={cell}>{c.boxed}</td>
                  <td className={cell}>{c.timeout}</td>
                  <td className={cell}>{c.ratio.toFixed(3)}</td>
                  <td className={cell}>{c.expanded.toFixed(0)}</td>
                </tr>
              )),
            ])}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${MAPF_INSTANCES} seeded instances per agent count. For full prioritized planning the "boxed in" column counts every failure. Cost / optimal: mean over instances the planner finished and cardinal-first CBS solved. Expansions: mean space-time A* expansions per instance over all instances, finished or not.`,
          `每个智能体数量有 ${MAPF_INSTANCES} 个带种子实例。对完整优先级规划，“被困住”一列统计所有失败。代价 / 最优：在该方法完成且关键冲突优先 CBS 求解的实例上的平均。扩展：所有实例（无论是否完成）上每个实例时空 A* 扩展次数的平均。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "Short windows fail far more often, mostly by timing out rather than by boxing an agent in, and the failures shrink as the window grows until W = 16 matches full prioritized planning closely. Longer windows are not free: past W = 8 the expansions grow again, because each round plans further ahead than it will use. A longer window was not always better either: on one instance in the whole table W = 2 finished and W = 16 did not. None of these variants is complete; Silver's version also rotates priorities between rounds, which this one does not.",
          "短窗口失败得多得多，大多是超时而不是把智能体困住；随着窗口变大，失败减少，直到 W = 16 与完整优先级规划非常接近。更长的窗口也有代价：超过 W = 8 后扩展次数又会增加，因为每一轮规划得比实际使用的更远。更长的窗口也并非总是更好：在整张表里有一个实例 W = 2 完成了而 W = 16 没有。这些变体都不完备；Silver 的版本还会在轮与轮之间轮换优先级，而这里没有。",
        )}
      </p>
    </div>
  );
}
