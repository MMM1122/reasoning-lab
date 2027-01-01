"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { tokenAt, tokenPassing, TOKEN_ASIDE_TRIES, type TokenRow } from "@/lib/algorithms/tokenPassing";
import { lifelongInstance, LIFELONG_AGENTS, LIFELONG_MAPS, LIFELONG_STEPS } from "@/lib/algorithms/lifelong";
import { MAPF_DENSITIES } from "@/lib/algorithms/mapf";
import { AgentsView } from "./MapfLab";
import { LIFELONG_RECORDED } from "./LifelongLab";

/** tokenRows(di) for every density (4 d.p.); recomputed by a unit test. */
export const TOKEN_RECORDED: TokenRow[] = [
  { density: 0, agents: 1, maps: 20, throughput: 18.425, waits: 0, stuck: 0 },
  { density: 0, agents: 2, maps: 20, throughput: 36.6, waits: 5.2, stuck: 0 },
  { density: 0, agents: 4, maps: 20, throughput: 69.525, waits: 26.15, stuck: 0 },
  { density: 0, agents: 8, maps: 20, throughput: 126.85, waits: 117.25, stuck: 0 },
  { density: 0, agents: 12, maps: 20, throughput: 172.075, waits: 253.8, stuck: 0 },
  { density: 0, agents: 16, maps: 20, throughput: 200.55, waits: 447, stuck: 0 },
  { density: 0, agents: 20, maps: 20, throughput: 208.075, waits: 695.8, stuck: 0 },
  { density: 0.1, agents: 1, maps: 20, throughput: 18.1, waits: 0, stuck: 0 },
  { density: 0.1, agents: 2, maps: 20, throughput: 35.575, waits: 2.85, stuck: 0 },
  { density: 0.1, agents: 4, maps: 20, throughput: 66.825, waits: 24.75, stuck: 0 },
  { density: 0.1, agents: 8, maps: 20, throughput: 113.25, waits: 156.5, stuck: 0 },
  { density: 0.1, agents: 12, maps: 20, throughput: 140.525, waits: 337.9, stuck: 0 },
  { density: 0.1, agents: 16, maps: 20, throughput: 136.525, waits: 970, stuck: 3 },
  { density: 0.1, agents: 20, maps: 20, throughput: 114.275, waits: 1932.65, stuck: 7 },
  { density: 0.2, agents: 1, maps: 20, throughput: 17.925, waits: 0, stuck: 0 },
  { density: 0.2, agents: 2, maps: 20, throughput: 34.025, waits: 6.95, stuck: 0 },
  { density: 0.2, agents: 4, maps: 20, throughput: 60.175, waits: 44.9, stuck: 0 },
  { density: 0.2, agents: 8, maps: 20, throughput: 84.925, waits: 394.65, stuck: 2 },
  { density: 0.2, agents: 12, maps: 20, throughput: 91.75, waits: 876.2, stuck: 4 },
  { density: 0.2, agents: 16, maps: 20, throughput: 52.325, waits: 2286.8, stuck: 14 },
  { density: 0.2, agents: 20, maps: 20, throughput: 24.5, waits: 3576, stuck: 19 },
  { density: 0.3, agents: 1, maps: 20, throughput: 17.5, waits: 0, stuck: 0 },
  { density: 0.3, agents: 2, maps: 20, throughput: 29.075, waits: 50.4, stuck: 3 },
  { density: 0.3, agents: 4, maps: 20, throughput: 41.775, waits: 270.65, stuck: 7 },
  { density: 0.3, agents: 8, maps: 20, throughput: 49.55, waits: 881.7, stuck: 10 },
  { density: 0.3, agents: 12, maps: 20, throughput: 32.8, waits: 1898.75, stuck: 15 },
  { density: 0.3, agents: 16, maps: 20, throughput: 12, waits: 2999.15, stuck: 20 },
  { density: 0.3, agents: 20, maps: 20, throughput: 6.425, waits: 3856.9, stuck: 20 },
];

/** The best windowed-planning setting for one density and agent count. */
function bestWindowed(density: number, agents: number) {
  const rows = LIFELONG_RECORDED.filter((r) => r.density === density && r.agents === agents);
  return rows.reduce((a, b) => (b.throughput > a.throughput ? b : a));
}

/** Token passing for lifelong pathfinding: whole paths planned one agent at a time against a shared token. */
export function TokenLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const tp = TOKEN_RECORDED.find((r) => r.density === 0 && r.agents === 20)!;
  const win = bestWindowed(0, 20);
  const one = TOKEN_RECORDED.find((r) => r.density === 0 && r.agents === 1)!;
  const ratio = tp.throughput / win.throughput;
  const answer = ratio >= 0.9 ? 0 : ratio >= 0.3 ? 1 : 2;
  const f = (x: number) => x.toFixed(1);
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-token-lab>
      <h3 className="font-medium">{t("Whole paths through a shared token: token passing", "通过共享令牌规划整条路径：令牌传递")}</h3>
      <p className="text-sm">
        {t(
          "Windowed planning looks only a few steps ahead and can box agents in. Token passing goes the other way: an agent that has finished its path takes a shared token, which holds every agent's planned path, and plans a whole collision-free path to its next goal around all of them. Nobody is ever boxed in by a half-planned window, but an agent's path, and the cell where it ends, are promised to it until it plans again.",
          "窗口化规划只往前看几步，可能把智能体困住。令牌传递（token passing）走另一条路：走完路径的智能体拿起一个共享令牌，令牌里存着每个智能体已规划的路径，它绕开所有这些路径，规划一条到下一个目标的完整无碰撞路径。没有谁会被只规划了一半的窗口困住，但一个智能体的路径以及路径终点的格子，在它再次规划之前都归它所有。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `After Ma, Li, Kumar and Koenig (AAMAS 2017), without their task assignment: goals come from the same seeded streams as the lifelong section above, on the same maps. Agents at the end of their paths take the token one at a time, in agent order, and plan with space-time A* avoiding every path in the token and every path's end cell from the time it is reached; an agent may stop on its goal only once no other path crosses it later. With no such path, the agent stays put and tries again next step, first stepping aside to one of the ${TOKEN_ASIDE_TRIES} nearest free cells if it is standing on another agent's current goal. The original method relies on "well-formed" instances with parking cells that no task uses; random goals give no such guarantee.`,
          `参照 Ma、Li、Kumar 和 Koenig（AAMAS 2017），但不含他们的任务分配：目标来自与上面终身规划部分相同的带种子序列，地图也相同。走完路径的智能体按编号顺序逐个拿令牌，用时空 A*（space-time A*）规划，避开令牌里的每条路径，以及每条路径终点格子从到达时刻起的占用；只有当之后没有别的路径经过自己的目标时，智能体才能停在目标上。如果找不到这样的路径，智能体原地不动，下一步再试；如果它正站在别的智能体当前的目标上，就先尝试让到最近的 ${TOKEN_ASIDE_TRIES} 个空闲格子之一。原方法依赖"良构"（well-formed）实例，其中有任何任务都不用的停靠格；随机目标没有这样的保证。`,
        )}
      </p>
      <TokenExplorer />
      <Predict
        question={{
          en: `On the empty map with 20 agents, the best windowed setting reaches ${f(win.throughput)} goals per 100 steps. With one agent, token passing matches windowed planning (${f(one.throughput)}). How many does token passing reach with 20?`,
          zh: `在空地图上有 20 个智能体时，最好的窗口化设置每 100 步到达 ${f(win.throughput)} 个目标。只有一个智能体时，令牌传递与窗口化规划一样（${f(one.throughput)}）。20 个智能体时令牌传递能到达多少个？`,
        }}
        options={[
          { en: "About as many or more: whole paths never box anyone in", zh: "差不多或更多：整条路径从不困住任何人" },
          { en: "Clearly fewer, about two thirds as many", zh: "明显更少，大约三分之二" },
          { en: "Almost none: the agents deadlock", zh: "几乎没有：智能体陷入死锁" },
        ]}
        answer={answer}
        explanation={{
          en: `Token passing reaches ${f(tp.throughput)}, ${Math.round(100 * ratio)}% of windowed planning's ${f(win.throughput)}. Its agents spend ${Math.round(tp.waits)} agent-steps per run (of ${20 * LIFELONG_STEPS}) waiting with no path; in 87% of those waits (counted on these maps), the goal was the cell where another agent's path ends, which stays promised to that agent until it plans again. Whole paths also reserve cells far ahead, so the agents who plan later take detours around plans that windowed planning would have revised a few steps later.`,
          zh: `令牌传递到达 ${f(tp.throughput)} 个，是窗口化规划 ${f(win.throughput)} 个的 ${Math.round(100 * ratio)}%。它的智能体每次运行有 ${Math.round(tp.waits)} 个智能体步（共 ${20 * LIFELONG_STEPS} 个）在没有路径的情况下等待；其中 87% 的等待（在这些地图上统计）是因为目标正是另一个智能体路径终点的格子，而那个格子在对方再次规划之前一直归对方。整条路径还会预约很远以后的格子，所以后规划的智能体要绕开那些窗口化规划几步之后本会修改的计划。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <TokenTable />}
    </div>
  );
}

export function TokenExplorer({ initialDensity = 3, initialAgents = 8, initialMap = 0 }: { initialDensity?: number; initialAgents?: number; initialMap?: number }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const [k, setK] = useState(initialAgents);
  const [s, setS] = useState(initialMap);
  const inst = lifelongInstance(di, k, s);
  const res = tokenPassing(inst, LIFELONG_STEPS);
  const T = LIFELONG_STEPS;
  const key = `${di}|${k}|${s}`;
  const [tState, setT] = useState<{ key: string; v: number } | null>(null);
  const time = tState && tState.key === key ? Math.min(tState.v, T) : T;
  const reached = res.arrivals.map((a) => a.filter((x) => x <= time).length);
  const sofar = reached.reduce((a, b) => a + b, 0);
  const last = res.arrivals.flat().reduce((a, b) => Math.max(a, b), 0);
  const token = tokenAt(res, time);
  const waiting = token.filter((x) => x.kind === "wait").length;
  const goals = reached.map((n, i) => inst.goal(i, n));
  const from = Math.max(0, time - 6);
  const rc = (i: number) => `(${Math.floor(i / inst.map.w)}, ${i % inst.map.w})`;
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const status = (x: (typeof token)[number]) =>
    x.kind === "goal" ? t(`path to its goal, planned at time ${x.since}`, `到目标的路径，在时刻 ${x.since} 规划`) : x.kind === "aside" ? t(`stepping aside, planned at time ${x.since}`, `让路，在时刻 ${x.since} 规划`) : t("waiting: no path", "等待：没有路径");
  return (
    <div className="space-y-2 border border-line p-3" data-token={`${MAPF_DENSITIES[di]}|${k}|${s + 1}|${res.delivered},${res.waits},${last}|${time}:${sofar},${waiting}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("obstacles for token passing", "令牌传递地图的障碍")}</span>
          <select className={`${selectClass} max-w-full`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
            {MAPF_DENSITIES.map((dd, i) => (
              <option key={dd} value={i}>
                {`${Math.round(100 * dd)}%`}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("agents for token passing", "令牌传递的智能体")}</span>
          <select className={`${selectClass} max-w-full`} value={k} onChange={(e) => setK(Number(e.target.value))}>
            {LIFELONG_AGENTS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-48 flex-1">
          <Slider label={t("token passing map", "令牌传递地图")} value={s} min={0} max={LIFELONG_MAPS - 1} onChange={setS} format={(v) => t(`${v + 1} of ${LIFELONG_MAPS}`, `第 ${v + 1} 张，共 ${LIFELONG_MAPS} 张`)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("token passing time shown", "显示的令牌传递时刻")} value={time} min={0} max={T} onChange={(v) => setT({ key, v })} />
        </div>
      </div>
      <p className="text-sm">
        {t(
          `${res.delivered} goals in ${T} steps, the last at time ${last}; ${res.waits} agent-steps spent waiting with no path. By time ${time}, ${sofar} goals have been reached, and ${waiting} of ${k} agents are waiting. The token at time ${time}:`,
          `${T} 步内到达 ${res.delivered} 个目标，最后一个在时刻 ${last}；共有 ${res.waits} 个智能体步在没有路径的情况下等待。到时刻 ${time}，共到达 ${sofar} 个目标，${k} 个智能体中有 ${waiting} 个在等待。时刻 ${time} 的令牌：`,
        )}
      </p>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("The token", "令牌")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className={`${head} min-w-20`}>{t("agent", "智能体")}</th>
              <th className={head}>{t("status", "状态")}</th>
              <th className={head}>{t("cells still to come (row, column); the last is held", "尚未走的格子（行, 列）；最后一个被占住")}</th>
            </tr>
          </thead>
          <tbody>
            {token.map((x, i) => (
              <tr key={i} className="border-t border-line">
                <td className={cell}>{i + 1}</td>
                <td className={cell}>{status(x)}</td>
                <td className={cell}>{x.path.map(rc).join(" → ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <figure className="space-y-1">
        <AgentsView inst={{ map: inst.map, starts: inst.starts, goals }} paths={res.paths.map((p) => p.slice(from, time + 1))} t={time - from} clash={new Set()} label={t(`${k} agents at time ${time} with their current goals`, `${k} 个智能体在第 ${time} 步及其当前目标`)} />
        <figcaption className="max-w-[18rem] font-mono text-[11px] text-muted">{t("the agents at the time shown, their current goals (squares), and their last six steps (grey)", "显示时刻的智能体、它们当前的目标（方框），以及它们最近六步（灰线）")}</figcaption>
      </figure>
    </div>
  );
}

/** Token passing against the best windowed setting, for one density. */
export function TokenTable({ rows = TOKEN_RECORDED, initialDensity = 0 }: { rows?: TokenRow[]; initialDensity?: number }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const density = MAPF_DENSITIES[di];
  const shown = rows.filter((r) => r.density === density);
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  return (
    <div className="space-y-2" data-token-table={`${density}:${shown.map((r) => `${r.agents}/${r.throughput.toFixed(1)},${r.stuck},${bestWindowed(density, r.agents).throughput.toFixed(1)}`).join(" ")}`}>
      <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
        <span className="font-mono text-muted">{t("obstacles in the token table", "令牌表中的障碍")}</span>
        <select className={`${selectClass} max-w-full self-start`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
          {MAPF_DENSITIES.map((dd, i) => (
            <option key={dd} value={i}>
              {`${Math.round(100 * dd)}%`}
            </option>
          ))}
        </select>
      </label>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Token passing table", "令牌传递表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-20`}>{t("agents", "智能体")}</th>
              <th className={head}>{t("token passing: goals / 100 steps", "令牌传递：目标 / 100 步")}</th>
              <th className={head}>{t("waiting agent-steps per run", "每次运行的等待智能体步")}</th>
              <th className={head}>{t("stuck runs", "卡住的运行")}</th>
              <th className={head}>{t("best windowed: goals / 100 steps", "最好的窗口化：目标 / 100 步")}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const b = bestWindowed(density, r.agents);
              return (
                <tr key={r.agents} className="border-t border-line">
                  <td className={cell}>{r.agents}</td>
                  <td className={cell}>{r.throughput.toFixed(1)}</td>
                  <td className={cell}>{Math.round(r.waits)}</td>
                  <td className={cell}>{`${r.stuck}/${r.maps}`}</td>
                  <td className={cell}>{`${b.throughput.toFixed(1)} (W = ${b.w}, ${b.rotate ? t("rotating", "轮换") : t("fixed", "固定")})`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Same ${LIFELONG_MAPS} seeded maps and goal streams as the throughput table above, ${LIFELONG_STEPS} steps each. Stuck: no goal reached in the last quarter of the run. Best windowed: the highest of the six window and priority settings above (chosen after the fact, which flatters windowed planning a little).`,
          `与上面吞吐量表相同的 ${LIFELONG_MAPS} 张带种子地图和目标序列，每张 ${LIFELONG_STEPS} 步。卡住：运行的最后四分之一里没有到达任何目标。最好的窗口化：上面六种窗口与优先级设置中最高的一个（事后挑选，对窗口化规划略有偏袒）。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "With one agent the two methods reach the same number of goals, since both walk shortest paths and re-plan as soon as the agent arrives. As agents are added, token passing falls behind on every map, and with 20% or 30% obstacles many runs get stuck: agents wait for goals where other agents' paths end, or for paths blocked by agents that are waiting themselves, and in a stuck run no agent reaches a goal again. This is the failure that the original method's well-formed instances rule out, by giving every agent a parking cell that no goal uses; without that condition, whole-path planning here loses to the cheaper, incomplete windowed planner.",
          "只有一个智能体时，两种方法到达的目标一样多，因为两者都走最短路径，并在智能体到达后立即重新规划。随着智能体增加，令牌传递在每种地图上都落后了，在有 20% 或 30% 障碍的地图上许多运行卡住：智能体等待的目标正是别的智能体路径的终点，或者等待被同样在等待的智能体挡住的路径，在卡住的运行里再也没有智能体到达目标。原方法的良构实例正是通过给每个智能体一个任何目标都不用的停靠格来排除这种失败；没有这个条件，这里的整条路径规划输给了更便宜但不完备的窗口化规划器。",
        )}
      </p>
    </div>
  );
}
