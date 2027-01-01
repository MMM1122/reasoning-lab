"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { tokenAt, tokenPassing, type ParkingRow } from "@/lib/algorithms/tokenPassing";
import { parkingInstance, LIFELONG_AGENTS, LIFELONG_MAPS, LIFELONG_PARKING, LIFELONG_STEPS } from "@/lib/algorithms/lifelong";
import { MAPF_DENSITIES } from "@/lib/algorithms/mapf";
import { AgentsView } from "./MapfLab";

/** parkingRows(di) for every density (4 d.p.); recomputed by a unit test. */
export const PARKING_RECORDED: ParkingRow[] = [
  { density: 0, agents: 1, maps: 20, short: 0, plain: { throughput: 18.1, stuck: 0 }, parked: { throughput: 18.1, stuck: 0 }, stuckEnough: 0 },
  { density: 0, agents: 2, maps: 20, short: 0, plain: { throughput: 36.3, stuck: 0 }, parked: { throughput: 36.3, stuck: 0 }, stuckEnough: 0 },
  { density: 0, agents: 4, maps: 20, short: 0, plain: { throughput: 69.025, stuck: 0 }, parked: { throughput: 68.25, stuck: 0 }, stuckEnough: 0 },
  { density: 0, agents: 8, maps: 20, short: 0, plain: { throughput: 124.475, stuck: 0 }, parked: { throughput: 124.45, stuck: 0 }, stuckEnough: 0 },
  { density: 0, agents: 12, maps: 20, short: 0, plain: { throughput: 164.875, stuck: 0 }, parked: { throughput: 164.575, stuck: 0 }, stuckEnough: 0 },
  { density: 0, agents: 16, maps: 20, short: 0, plain: { throughput: 186.575, stuck: 0 }, parked: { throughput: 186.45, stuck: 0 }, stuckEnough: 0 },
  { density: 0, agents: 20, maps: 20, short: 0, plain: { throughput: 189.75, stuck: 0 }, parked: { throughput: 190.725, stuck: 0 }, stuckEnough: 0 },
  { density: 0.1, agents: 1, maps: 20, short: 0, plain: { throughput: 17.5, stuck: 0 }, parked: { throughput: 17.5, stuck: 0 }, stuckEnough: 0 },
  { density: 0.1, agents: 2, maps: 20, short: 0, plain: { throughput: 34.95, stuck: 0 }, parked: { throughput: 35.025, stuck: 0 }, stuckEnough: 0 },
  { density: 0.1, agents: 4, maps: 20, short: 0, plain: { throughput: 65.425, stuck: 0 }, parked: { throughput: 65.025, stuck: 0 }, stuckEnough: 0 },
  { density: 0.1, agents: 8, maps: 20, short: 0, plain: { throughput: 109.4, stuck: 0 }, parked: { throughput: 109.725, stuck: 0 }, stuckEnough: 0 },
  { density: 0.1, agents: 12, maps: 20, short: 0, plain: { throughput: 128.9, stuck: 1 }, parked: { throughput: 137.85, stuck: 0 }, stuckEnough: 0 },
  { density: 0.1, agents: 16, maps: 20, short: 0, plain: { throughput: 128.25, stuck: 3 }, parked: { throughput: 144.725, stuck: 0 }, stuckEnough: 0 },
  { density: 0.1, agents: 20, maps: 20, short: 0, plain: { throughput: 102.6, stuck: 8 }, parked: { throughput: 141.225, stuck: 0 }, stuckEnough: 0 },
  { density: 0.2, agents: 1, maps: 20, short: 0, plain: { throughput: 17.85, stuck: 0 }, parked: { throughput: 17.85, stuck: 0 }, stuckEnough: 0 },
  { density: 0.2, agents: 2, maps: 20, short: 0, plain: { throughput: 33.175, stuck: 0 }, parked: { throughput: 33.05, stuck: 0 }, stuckEnough: 0 },
  { density: 0.2, agents: 4, maps: 20, short: 0, plain: { throughput: 55.9, stuck: 1 }, parked: { throughput: 58.5, stuck: 0 }, stuckEnough: 0 },
  { density: 0.2, agents: 8, maps: 20, short: 0, plain: { throughput: 72.125, stuck: 5 }, parked: { throughput: 89.375, stuck: 0 }, stuckEnough: 0 },
  { density: 0.2, agents: 12, maps: 20, short: 0, plain: { throughput: 64.7, stuck: 10 }, parked: { throughput: 99.55, stuck: 0 }, stuckEnough: 0 },
  { density: 0.2, agents: 16, maps: 20, short: 0, plain: { throughput: 49.025, stuck: 12 }, parked: { throughput: 101.45, stuck: 0 }, stuckEnough: 0 },
  { density: 0.2, agents: 20, maps: 20, short: 6, plain: { throughput: 26.05, stuck: 19 }, parked: { throughput: 94.775, stuck: 0 }, stuckEnough: 0 },
  { density: 0.3, agents: 1, maps: 20, short: 0, plain: { throughput: 18.775, stuck: 0 }, parked: { throughput: 18.775, stuck: 0 }, stuckEnough: 0 },
  { density: 0.3, agents: 2, maps: 20, short: 0, plain: { throughput: 30.3, stuck: 3 }, parked: { throughput: 33.375, stuck: 0 }, stuckEnough: 0 },
  { density: 0.3, agents: 4, maps: 20, short: 0, plain: { throughput: 38.425, stuck: 9 }, parked: { throughput: 53.025, stuck: 0 }, stuckEnough: 0 },
  { density: 0.3, agents: 8, maps: 20, short: 1, plain: { throughput: 40.85, stuck: 13 }, parked: { throughput: 70.375, stuck: 0 }, stuckEnough: 0 },
  { density: 0.3, agents: 12, maps: 20, short: 2, plain: { throughput: 33.35, stuck: 14 }, parked: { throughput: 73.375, stuck: 2 }, stuckEnough: 0 },
  { density: 0.3, agents: 16, maps: 20, short: 8, plain: { throughput: 18.6, stuck: 19 }, parked: { throughput: 69.425, stuck: 3 }, stuckEnough: 0 },
  { density: 0.3, agents: 20, maps: 20, short: 15, plain: { throughput: 11.175, stuck: 20 }, parked: { throughput: 49.125, stuck: 9 }, stuckEnough: 0 },
];

/** Token passing with parking cells: a place to wait that is nobody's goal. */
export function ParkingLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const row = PARKING_RECORDED.find((r) => r.density === 0.3 && r.agents === 20)!;
  const answer = row.parked.stuck === 0 ? 0 : row.parked.stuck <= row.short && row.stuckEnough === 0 && row.parked.stuck < row.plain.stuck / 2 ? 1 : 2;
  const f = (x: number) => x.toFixed(1);
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-parking-lab>
      <h3 className="font-medium">{t("Somewhere to wait: token passing with parking cells", "有地方可等：带停靠格的令牌传递")}</h3>
      <p className="text-sm">
        {t(
          "Token passing got stuck because an agent with nowhere to go stays where it is, and where it is may be another agent's goal or the only way through. The repair in Ma et al.'s analysis is to give agents places to wait that no goal ever uses. Here a seeded set of parking cells is set aside: agents start on them, goals never fall on them, and an agent with no path to its goal goes to the nearest parking cell that no path ends on, instead of waiting in place.",
          "令牌传递会卡住，是因为无处可去的智能体留在原地，而原地可能正是别的智能体的目标或唯一的通道。Ma 等人分析中的补救办法是给智能体留出任何目标都不会用到的等待位置。这里留出一组带种子的停靠格（parking cells）：智能体从停靠格出发，目标从不落在停靠格上，没有路径到达目标的智能体前往最近的、没有路径终止于其上的停靠格，而不是原地等待。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Up to ${LIFELONG_PARKING} parking cells per map, taken in seeded order and kept only if the other free cells stay connected without them and every parking cell keeps a neighbour outside the set, so any parking cell can be reached without crossing another. Crowded maps may not have room for one per agent. This is weaker than Ma et al.'s well-formed instances, where the goals too must be reachable without crossing other endpoints. The plain rule of the section above (wait, or step aside when standing on another agent's goal) runs on exactly the same instances for comparison.`,
          `每张地图最多 ${LIFELONG_PARKING} 个停靠格，按带种子的顺序选取，只有当其余空格在去掉它们后仍然连通、且每个停靠格在集合外仍有邻格时才保留，这样任何停靠格都能不经过其他停靠格到达。拥挤的地图可能放不下每个智能体一个。这比 Ma 等人的良构实例（well-formed instances）弱，后者还要求目标也能不经过其他端点到达。上一部分的普通规则（等待，或站在别的智能体目标上时让路）在完全相同的实例上运行以作对比。`,
        )}
      </p>
      <ParkingExplorer />
      <Predict
        question={{
          en: `On the maps with ${Math.round(100 * row.density)}% obstacles and ${row.agents} agents, plain token passing gets stuck on ${row.plain.stuck} of ${row.maps} runs. With parking cells, how many get stuck?`,
          zh: `在障碍为 ${Math.round(100 * row.density)}% 的地图上有 ${row.agents} 个智能体时，普通令牌传递在 ${row.maps} 次运行中有 ${row.plain.stuck} 次卡住。有了停靠格，有多少次卡住？`,
        }}
        options={[
          { en: "None: with parking cells no run gets stuck", zh: "没有：有了停靠格就没有运行卡住" },
          { en: "Under half, all on maps without a parking cell for every agent", zh: "不到一半，而且都在没法给每个智能体一个停靠格的地图上" },
          { en: "Still most of them: parked agents block the corridors", zh: "仍然是大多数：停着的智能体堵住了走廊" },
        ]}
        answer={answer}
        explanation={{
          en: `${row.parked.stuck} of ${row.maps} runs get stuck, against ${row.plain.stuck} without parking cells, and throughput rises from ${f(row.plain.throughput)} to ${f(row.parked.throughput)} goals per 100 steps. Only ${row.maps - row.short} of these maps had room for ${row.agents} parking cells, and every stuck run is on one of the other ${row.short}: there, an agent that can reach no free parking cell waits where it is, as in plain token passing.`,
          zh: `${row.maps} 次运行中有 ${row.parked.stuck} 次卡住，没有停靠格时是 ${row.plain.stuck} 次；吞吐量从每 100 步 ${f(row.plain.throughput)} 个目标升到 ${f(row.parked.throughput)} 个。这些地图中只有 ${row.maps - row.short} 张放得下 ${row.agents} 个停靠格，而每次卡住的运行都在另外 ${row.short} 张上：在那里，到不了任何空闲停靠格的智能体就像普通令牌传递一样原地等待。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <ParkingTable />}
    </div>
  );
}

export function ParkingExplorer({ initialDensity = 3, initialAgents = 8, initialMap = 0, initialPark = true }: { initialDensity?: number; initialAgents?: number; initialMap?: number; initialPark?: boolean }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const [k, setK] = useState(initialAgents);
  const [s, setS] = useState(initialMap);
  const [park, setPark] = useState(initialPark);
  const inst = parkingInstance(di, k, s);
  const res = tokenPassing(inst, LIFELONG_STEPS, park ? inst.parking : undefined);
  const T = LIFELONG_STEPS;
  const key = `${di}|${k}|${s}|${park}`;
  const [tState, setT] = useState<{ key: string; v: number } | null>(null);
  const time = tState && tState.key === key ? Math.min(tState.v, T) : T;
  const reached = res.arrivals.map((a) => a.filter((x) => x <= time).length);
  const sofar = reached.reduce((a, b) => a + b, 0);
  const last = res.arrivals.flat().reduce((a, b) => Math.max(a, b), 0);
  const token = tokenAt(res, time);
  const waiting = token.filter((x) => x.kind === "wait").length;
  const parkedNow = res.paths.filter((p) => inst.parking.includes(p[time])).length;
  const goals = reached.map((n, i) => inst.goal(i, n));
  const from = Math.max(0, time - 6);
  const rc = (i: number) => `(${Math.floor(i / inst.map.w)}, ${i % inst.map.w})`;
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const status = (x: (typeof token)[number]) =>
    x.kind === "goal"
      ? t(`path to its goal, planned at time ${x.since}`, `到目标的路径，在时刻 ${x.since} 规划`)
      : x.kind === "park"
        ? t(`going to a parking cell, planned at time ${x.since}`, `前往停靠格，在时刻 ${x.since} 规划`)
        : x.kind === "aside"
          ? t(`stepping aside, planned at time ${x.since}`, `让路，在时刻 ${x.since} 规划`)
          : t("waiting: no path", "等待：没有路径");
  return (
    <div className="space-y-2 border border-line p-3" data-parking={`${MAPF_DENSITIES[di]}|${k}|${s + 1}|${park ? "park" : "plain"}|${inst.parking.length}|${res.delivered},${res.waits},${last}|${time}:${sofar},${waiting},${parkedNow}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("obstacles with parking cells", "有停靠格地图的障碍")}</span>
          <select className={`${selectClass} max-w-full`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
            {MAPF_DENSITIES.map((dd, i) => (
              <option key={dd} value={i}>
                {`${Math.round(100 * dd)}%`}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("agents with parking cells", "有停靠格时的智能体")}</span>
          <select className={`${selectClass} max-w-full`} value={k} onChange={(e) => setK(Number(e.target.value))}>
            {LIFELONG_AGENTS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("an agent with no path", "没有路径的智能体")}</span>
          <select className={`${selectClass} max-w-full`} value={park ? "park" : "plain"} onChange={(e) => setPark(e.target.value === "park")}>
            <option value="park">{t("goes to a parking cell", "前往停靠格")}</option>
            <option value="plain">{t("waits, or steps aside (plain rule)", "等待或让路（普通规则）")}</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-48 flex-1">
          <Slider label={t("parking map", "停靠格地图")} value={s} min={0} max={LIFELONG_MAPS - 1} onChange={setS} format={(v) => t(`${v + 1} of ${LIFELONG_MAPS}`, `第 ${v + 1} 张，共 ${LIFELONG_MAPS} 张`)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("parking time shown", "显示的停靠格时刻")} value={time} min={0} max={T} onChange={(v) => setT({ key, v })} />
        </div>
      </div>
      <p className="text-sm">
        {t(
          `This map has ${inst.parking.length} parking cells for ${k} agents. ${res.delivered} goals in ${T} steps, the last at time ${last}; ${res.waits} agent-steps spent waiting with no path. At time ${time}: ${sofar} goals reached so far, ${waiting} agents waiting, ${parkedNow} on parking cells. The token:`,
          `这张地图有 ${inst.parking.length} 个停靠格，供 ${k} 个智能体使用。${T} 步内到达 ${res.delivered} 个目标，最后一个在时刻 ${last}；共有 ${res.waits} 个智能体步在没有路径的情况下等待。在时刻 ${time}：到目前为止到达 ${sofar} 个目标，${waiting} 个智能体在等待，${parkedNow} 个在停靠格上。令牌：`,
        )}
      </p>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("The token with parking cells", "有停靠格时的令牌")}>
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
        <AgentsView inst={{ map: inst.map, starts: inst.starts, goals }} paths={res.paths.map((p) => p.slice(from, time + 1))} t={time - from} clash={new Set()} marks={inst.parking} label={t(`${k} agents at time ${time}, their current goals and the parking cells`, `${k} 个智能体在第 ${time} 步、它们当前的目标和停靠格`)} />
        <figcaption className="max-w-[18rem] font-mono text-[11px] text-muted">{t("the agents at the time shown, their current goals (squares), the parking cells (dashed amber) and the agents' last six steps (grey)", "显示时刻的智能体、它们当前的目标（方框）、停靠格（琥珀色虚线）以及智能体最近六步（灰线）")}</figcaption>
      </figure>
    </div>
  );
}

/** Plain token passing against token passing with parking cells, for one density. */
export function ParkingTable({ rows = PARKING_RECORDED, initialDensity = 3 }: { rows?: ParkingRow[]; initialDensity?: number }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const density = MAPF_DENSITIES[di];
  const shown = rows.filter((r) => r.density === density);
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  return (
    <div className="space-y-2" data-parking-table={`${density}:${shown.map((r) => `${r.agents}/${r.short},${r.plain.stuck},${r.parked.stuck},${r.stuckEnough}`).join(" ")}`}>
      <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
        <span className="font-mono text-muted">{t("obstacles in the parking table", "停靠格表中的障碍")}</span>
        <select className={`${selectClass} max-w-full self-start`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
          {MAPF_DENSITIES.map((dd, i) => (
            <option key={dd} value={i}>
              {`${Math.round(100 * dd)}%`}
            </option>
          ))}
        </select>
      </label>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Parking cells table", "停靠格表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-20`}>{t("agents", "智能体")}</th>
              <th className={head}>{t("maps short of parking", "停靠格不够的地图")}</th>
              <th className={head}>{t("plain: goals / 100 steps", "普通：目标 / 100 步")}</th>
              <th className={head}>{t("plain: stuck", "普通：卡住")}</th>
              <th className={head}>{t("parking: goals / 100 steps", "停靠格：目标 / 100 步")}</th>
              <th className={head}>{t("parking: stuck", "停靠格：卡住")}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.agents} className="border-t border-line">
                <td className={cell}>{r.agents}</td>
                <td className={cell}>{`${r.short}/${r.maps}`}</td>
                <td className={cell}>{r.plain.throughput.toFixed(1)}</td>
                <td className={cell}>{r.plain.stuck}</td>
                <td className={cell}>{r.parked.throughput.toFixed(1)}</td>
                <td className={cell}>{r.parked.stuck}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${LIFELONG_MAPS} seeded maps per row, ${LIFELONG_STEPS} steps; both rules run on the same instances (agents start on the parking cells, goals avoid them), which differ from the section above, so plain token passing's numbers differ a little too. Short of parking: fewer parking cells than agents. Stuck: no goal reached in the last quarter of the run.`,
          `每行 ${LIFELONG_MAPS} 张带种子的地图，${LIFELONG_STEPS} 步；两种规则在相同的实例上运行（智能体从停靠格出发，目标避开停靠格），这些实例与上一部分不同，所以普通令牌传递的数字也略有不同。停靠格不够：停靠格比智能体少。卡住：运行的最后四分之一里没有到达任何目标。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "On every map with at least one parking cell per agent, no run with parking cells got stuck, at every density and agent count, while on maps with obstacles plain token passing got stuck more often as agents were added (never less often with more agents). The stuck runs that remain are all on crowded maps without room for a parking cell per agent. On the empty map, where nothing got stuck to begin with, parking cells change throughput very little. This is an observation on these instances, not a proof: the guarantee in Ma et al. needs their full well-formedness conditions.",
          "在每张至少每个智能体一个停靠格的地图上，不论障碍密度和智能体数量，带停靠格的运行都没有卡住，而在有障碍的地图上，普通令牌传递随着智能体增加越来越常卡住（智能体更多时从不更少）。剩下卡住的运行都在放不下每个智能体一个停靠格的拥挤地图上。在本来就没有卡住的空地图上，停靠格对吞吐量影响很小。这是在这些实例上的观察，不是证明：Ma 等人的保证需要他们完整的良构条件。",
        )}
      </p>
    </div>
  );
}
