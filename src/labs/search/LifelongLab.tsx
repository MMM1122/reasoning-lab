"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { lifelong, lifelongInstance, LIFELONG_AGENTS, LIFELONG_MAPS, LIFELONG_STEPS, LIFELONG_WINDOWS, type LifelongRow } from "@/lib/algorithms/lifelong";
import { MAPF_DENSITIES } from "@/lib/algorithms/mapf";
import { AgentsView } from "./MapfLab";

/** lifelongRows(di) for every density (4 d.p.); recomputed by a unit test. */
export const LIFELONG_RECORDED: LifelongRow[] = [
  { density: 0, agents: 1, w: 2, rotate: false, maps: 20, throughput: 18.425, stopped: 0 },
  { density: 0, agents: 1, w: 2, rotate: true, maps: 20, throughput: 18.425, stopped: 0 },
  { density: 0, agents: 1, w: 4, rotate: false, maps: 20, throughput: 16.925, stopped: 0 },
  { density: 0, agents: 1, w: 4, rotate: true, maps: 20, throughput: 16.925, stopped: 0 },
  { density: 0, agents: 1, w: 8, rotate: false, maps: 20, throughput: 14.25, stopped: 0 },
  { density: 0, agents: 1, w: 8, rotate: true, maps: 20, throughput: 14.25, stopped: 0 },
  { density: 0, agents: 2, w: 2, rotate: false, maps: 20, throughput: 37.075, stopped: 0 },
  { density: 0, agents: 2, w: 2, rotate: true, maps: 20, throughput: 37.1, stopped: 0 },
  { density: 0, agents: 2, w: 4, rotate: false, maps: 20, throughput: 33.85, stopped: 0 },
  { density: 0, agents: 2, w: 4, rotate: true, maps: 20, throughput: 33.85, stopped: 0 },
  { density: 0, agents: 2, w: 8, rotate: false, maps: 20, throughput: 28.85, stopped: 0 },
  { density: 0, agents: 2, w: 8, rotate: true, maps: 20, throughput: 28.675, stopped: 0 },
  { density: 0, agents: 4, w: 2, rotate: false, maps: 20, throughput: 72.075, stopped: 0 },
  { density: 0, agents: 4, w: 2, rotate: true, maps: 20, throughput: 71.925, stopped: 0 },
  { density: 0, agents: 4, w: 4, rotate: false, maps: 20, throughput: 66.45, stopped: 0 },
  { density: 0, agents: 4, w: 4, rotate: true, maps: 20, throughput: 66.2, stopped: 0 },
  { density: 0, agents: 4, w: 8, rotate: false, maps: 20, throughput: 56.55, stopped: 0 },
  { density: 0, agents: 4, w: 8, rotate: true, maps: 20, throughput: 56.25, stopped: 0 },
  { density: 0, agents: 8, w: 2, rotate: false, maps: 20, throughput: 138.425, stopped: 0 },
  { density: 0, agents: 8, w: 2, rotate: true, maps: 20, throughput: 137.9, stopped: 0 },
  { density: 0, agents: 8, w: 4, rotate: false, maps: 20, throughput: 127.95, stopped: 0 },
  { density: 0, agents: 8, w: 4, rotate: true, maps: 20, throughput: 126.875, stopped: 0 },
  { density: 0, agents: 8, w: 8, rotate: false, maps: 20, throughput: 110.3, stopped: 0 },
  { density: 0, agents: 8, w: 8, rotate: true, maps: 20, throughput: 109.3, stopped: 0 },
  { density: 0, agents: 12, w: 2, rotate: false, maps: 20, throughput: 200.975, stopped: 0 },
  { density: 0, agents: 12, w: 2, rotate: true, maps: 20, throughput: 199.7, stopped: 0 },
  { density: 0, agents: 12, w: 4, rotate: false, maps: 20, throughput: 186.25, stopped: 0 },
  { density: 0, agents: 12, w: 4, rotate: true, maps: 20, throughput: 185.75, stopped: 0 },
  { density: 0, agents: 12, w: 8, rotate: false, maps: 20, throughput: 161.55, stopped: 0 },
  { density: 0, agents: 12, w: 8, rotate: true, maps: 20, throughput: 160.425, stopped: 0 },
  { density: 0, agents: 16, w: 2, rotate: false, maps: 20, throughput: 257.75, stopped: 0 },
  { density: 0, agents: 16, w: 2, rotate: true, maps: 20, throughput: 256.375, stopped: 0 },
  { density: 0, agents: 16, w: 4, rotate: false, maps: 20, throughput: 240.5, stopped: 0 },
  { density: 0, agents: 16, w: 4, rotate: true, maps: 20, throughput: 239.475, stopped: 0 },
  { density: 0, agents: 16, w: 8, rotate: false, maps: 20, throughput: 209.75, stopped: 0 },
  { density: 0, agents: 16, w: 8, rotate: true, maps: 20, throughput: 209.025, stopped: 0 },
  { density: 0, agents: 20, w: 2, rotate: false, maps: 20, throughput: 307.1, stopped: 0 },
  { density: 0, agents: 20, w: 2, rotate: true, maps: 20, throughput: 306.25, stopped: 0 },
  { density: 0, agents: 20, w: 4, rotate: false, maps: 20, throughput: 287.55, stopped: 0 },
  { density: 0, agents: 20, w: 4, rotate: true, maps: 20, throughput: 287.775, stopped: 0 },
  { density: 0, agents: 20, w: 8, rotate: false, maps: 20, throughput: 251.575, stopped: 0 },
  { density: 0, agents: 20, w: 8, rotate: true, maps: 20, throughput: 250.65, stopped: 0 },
  { density: 0.1, agents: 1, w: 2, rotate: false, maps: 20, throughput: 18.1, stopped: 0 },
  { density: 0.1, agents: 1, w: 2, rotate: true, maps: 20, throughput: 18.1, stopped: 0 },
  { density: 0.1, agents: 1, w: 4, rotate: false, maps: 20, throughput: 16.7, stopped: 0 },
  { density: 0.1, agents: 1, w: 4, rotate: true, maps: 20, throughput: 16.7, stopped: 0 },
  { density: 0.1, agents: 1, w: 8, rotate: false, maps: 20, throughput: 14.2, stopped: 0 },
  { density: 0.1, agents: 1, w: 8, rotate: true, maps: 20, throughput: 14.2, stopped: 0 },
  { density: 0.1, agents: 2, w: 2, rotate: false, maps: 20, throughput: 35.975, stopped: 0 },
  { density: 0.1, agents: 2, w: 2, rotate: true, maps: 20, throughput: 35.25, stopped: 0 },
  { density: 0.1, agents: 2, w: 4, rotate: false, maps: 20, throughput: 32.95, stopped: 0 },
  { density: 0.1, agents: 2, w: 4, rotate: true, maps: 20, throughput: 32.825, stopped: 0 },
  { density: 0.1, agents: 2, w: 8, rotate: false, maps: 20, throughput: 28.2, stopped: 0 },
  { density: 0.1, agents: 2, w: 8, rotate: true, maps: 20, throughput: 28, stopped: 0 },
  { density: 0.1, agents: 4, w: 2, rotate: false, maps: 20, throughput: 69.35, stopped: 0 },
  { density: 0.1, agents: 4, w: 2, rotate: true, maps: 20, throughput: 67.475, stopped: 0 },
  { density: 0.1, agents: 4, w: 4, rotate: false, maps: 20, throughput: 63.95, stopped: 0 },
  { density: 0.1, agents: 4, w: 4, rotate: true, maps: 20, throughput: 63.75, stopped: 0 },
  { density: 0.1, agents: 4, w: 8, rotate: false, maps: 20, throughput: 55.375, stopped: 0 },
  { density: 0.1, agents: 4, w: 8, rotate: true, maps: 20, throughput: 55.1, stopped: 0 },
  { density: 0.1, agents: 8, w: 2, rotate: false, maps: 20, throughput: 127.45, stopped: 0 },
  { density: 0.1, agents: 8, w: 2, rotate: true, maps: 20, throughput: 128.3, stopped: 0 },
  { density: 0.1, agents: 8, w: 4, rotate: false, maps: 20, throughput: 120.2, stopped: 0 },
  { density: 0.1, agents: 8, w: 4, rotate: true, maps: 20, throughput: 120.25, stopped: 0 },
  { density: 0.1, agents: 8, w: 8, rotate: false, maps: 20, throughput: 105.3, stopped: 0 },
  { density: 0.1, agents: 8, w: 8, rotate: true, maps: 20, throughput: 104.3, stopped: 0 },
  { density: 0.1, agents: 12, w: 2, rotate: false, maps: 20, throughput: 176.8, stopped: 0 },
  { density: 0.1, agents: 12, w: 2, rotate: true, maps: 20, throughput: 176.85, stopped: 1 },
  { density: 0.1, agents: 12, w: 4, rotate: false, maps: 20, throughput: 170.75, stopped: 0 },
  { density: 0.1, agents: 12, w: 4, rotate: true, maps: 20, throughput: 168.925, stopped: 0 },
  { density: 0.1, agents: 12, w: 8, rotate: false, maps: 20, throughput: 149.4, stopped: 0 },
  { density: 0.1, agents: 12, w: 8, rotate: true, maps: 20, throughput: 150.2, stopped: 0 },
  { density: 0.1, agents: 16, w: 2, rotate: false, maps: 20, throughput: 218.2, stopped: 1 },
  { density: 0.1, agents: 16, w: 2, rotate: true, maps: 20, throughput: 218.3, stopped: 1 },
  { density: 0.1, agents: 16, w: 4, rotate: false, maps: 20, throughput: 211.825, stopped: 0 },
  { density: 0.1, agents: 16, w: 4, rotate: true, maps: 20, throughput: 211.375, stopped: 0 },
  { density: 0.1, agents: 16, w: 8, rotate: false, maps: 20, throughput: 188.075, stopped: 0 },
  { density: 0.1, agents: 16, w: 8, rotate: true, maps: 20, throughput: 186.75, stopped: 0 },
  { density: 0.1, agents: 20, w: 2, rotate: false, maps: 20, throughput: 247.975, stopped: 0 },
  { density: 0.1, agents: 20, w: 2, rotate: true, maps: 20, throughput: 251.35, stopped: 1 },
  { density: 0.1, agents: 20, w: 4, rotate: false, maps: 20, throughput: 241.775, stopped: 0 },
  { density: 0.1, agents: 20, w: 4, rotate: true, maps: 20, throughput: 240.85, stopped: 1 },
  { density: 0.1, agents: 20, w: 8, rotate: false, maps: 20, throughput: 220.1, stopped: 0 },
  { density: 0.1, agents: 20, w: 8, rotate: true, maps: 20, throughput: 219.4, stopped: 0 },
  { density: 0.2, agents: 1, w: 2, rotate: false, maps: 20, throughput: 17.925, stopped: 0 },
  { density: 0.2, agents: 1, w: 2, rotate: true, maps: 20, throughput: 17.925, stopped: 0 },
  { density: 0.2, agents: 1, w: 4, rotate: false, maps: 20, throughput: 16.525, stopped: 0 },
  { density: 0.2, agents: 1, w: 4, rotate: true, maps: 20, throughput: 16.525, stopped: 0 },
  { density: 0.2, agents: 1, w: 8, rotate: false, maps: 20, throughput: 13.85, stopped: 0 },
  { density: 0.2, agents: 1, w: 8, rotate: true, maps: 20, throughput: 13.85, stopped: 0 },
  { density: 0.2, agents: 2, w: 2, rotate: false, maps: 20, throughput: 34.6, stopped: 0 },
  { density: 0.2, agents: 2, w: 2, rotate: true, maps: 20, throughput: 29.525, stopped: 0 },
  { density: 0.2, agents: 2, w: 4, rotate: false, maps: 20, throughput: 31.925, stopped: 0 },
  { density: 0.2, agents: 2, w: 4, rotate: true, maps: 20, throughput: 31.025, stopped: 0 },
  { density: 0.2, agents: 2, w: 8, rotate: false, maps: 20, throughput: 27.2, stopped: 0 },
  { density: 0.2, agents: 2, w: 8, rotate: true, maps: 20, throughput: 27.225, stopped: 0 },
  { density: 0.2, agents: 4, w: 2, rotate: false, maps: 20, throughput: 62.55, stopped: 1 },
  { density: 0.2, agents: 4, w: 2, rotate: true, maps: 20, throughput: 62.625, stopped: 0 },
  { density: 0.2, agents: 4, w: 4, rotate: false, maps: 20, throughput: 60.25, stopped: 0 },
  { density: 0.2, agents: 4, w: 4, rotate: true, maps: 20, throughput: 60.05, stopped: 0 },
  { density: 0.2, agents: 4, w: 8, rotate: false, maps: 20, throughput: 52.125, stopped: 0 },
  { density: 0.2, agents: 4, w: 8, rotate: true, maps: 20, throughput: 52.425, stopped: 0 },
  { density: 0.2, agents: 8, w: 2, rotate: false, maps: 20, throughput: 102.65, stopped: 1 },
  { density: 0.2, agents: 8, w: 2, rotate: true, maps: 20, throughput: 107.95, stopped: 3 },
  { density: 0.2, agents: 8, w: 4, rotate: false, maps: 20, throughput: 107.3, stopped: 0 },
  { density: 0.2, agents: 8, w: 4, rotate: true, maps: 20, throughput: 107, stopped: 1 },
  { density: 0.2, agents: 8, w: 8, rotate: false, maps: 20, throughput: 96.35, stopped: 0 },
  { density: 0.2, agents: 8, w: 8, rotate: true, maps: 20, throughput: 95.475, stopped: 0 },
  { density: 0.2, agents: 12, w: 2, rotate: false, maps: 20, throughput: 125.75, stopped: 3 },
  { density: 0.2, agents: 12, w: 2, rotate: true, maps: 20, throughput: 131.375, stopped: 6 },
  { density: 0.2, agents: 12, w: 4, rotate: false, maps: 20, throughput: 141.55, stopped: 1 },
  { density: 0.2, agents: 12, w: 4, rotate: true, maps: 20, throughput: 138.55, stopped: 2 },
  { density: 0.2, agents: 12, w: 8, rotate: false, maps: 20, throughput: 132.7, stopped: 0 },
  { density: 0.2, agents: 12, w: 8, rotate: true, maps: 20, throughput: 131.6, stopped: 0 },
  { density: 0.2, agents: 16, w: 2, rotate: false, maps: 20, throughput: 144.075, stopped: 4 },
  { density: 0.2, agents: 16, w: 2, rotate: true, maps: 20, throughput: 152.575, stopped: 8 },
  { density: 0.2, agents: 16, w: 4, rotate: false, maps: 20, throughput: 168.075, stopped: 2 },
  { density: 0.2, agents: 16, w: 4, rotate: true, maps: 20, throughput: 171.15, stopped: 2 },
  { density: 0.2, agents: 16, w: 8, rotate: false, maps: 20, throughput: 158.325, stopped: 0 },
  { density: 0.2, agents: 16, w: 8, rotate: true, maps: 20, throughput: 154.525, stopped: 2 },
  { density: 0.2, agents: 20, w: 2, rotate: false, maps: 20, throughput: 138.5, stopped: 5 },
  { density: 0.2, agents: 20, w: 2, rotate: true, maps: 20, throughput: 141.875, stopped: 11 },
  { density: 0.2, agents: 20, w: 4, rotate: false, maps: 20, throughput: 178.95, stopped: 2 },
  { density: 0.2, agents: 20, w: 4, rotate: true, maps: 20, throughput: 173.85, stopped: 4 },
  { density: 0.2, agents: 20, w: 8, rotate: false, maps: 20, throughput: 166.825, stopped: 2 },
  { density: 0.2, agents: 20, w: 8, rotate: true, maps: 20, throughput: 172.925, stopped: 1 },
  { density: 0.3, agents: 1, w: 2, rotate: false, maps: 20, throughput: 17.5, stopped: 0 },
  { density: 0.3, agents: 1, w: 2, rotate: true, maps: 20, throughput: 17.5, stopped: 0 },
  { density: 0.3, agents: 1, w: 4, rotate: false, maps: 20, throughput: 15.9, stopped: 0 },
  { density: 0.3, agents: 1, w: 4, rotate: true, maps: 20, throughput: 15.9, stopped: 0 },
  { density: 0.3, agents: 1, w: 8, rotate: false, maps: 20, throughput: 13.6, stopped: 0 },
  { density: 0.3, agents: 1, w: 8, rotate: true, maps: 20, throughput: 13.6, stopped: 0 },
  { density: 0.3, agents: 2, w: 2, rotate: false, maps: 20, throughput: 33.775, stopped: 0 },
  { density: 0.3, agents: 2, w: 2, rotate: true, maps: 20, throughput: 15.3, stopped: 0 },
  { density: 0.3, agents: 2, w: 4, rotate: false, maps: 20, throughput: 30.55, stopped: 0 },
  { density: 0.3, agents: 2, w: 4, rotate: true, maps: 20, throughput: 28.7, stopped: 0 },
  { density: 0.3, agents: 2, w: 8, rotate: false, maps: 20, throughput: 26.2, stopped: 0 },
  { density: 0.3, agents: 2, w: 8, rotate: true, maps: 20, throughput: 26.4, stopped: 0 },
  { density: 0.3, agents: 4, w: 2, rotate: false, maps: 20, throughput: 52.625, stopped: 2 },
  { density: 0.3, agents: 4, w: 2, rotate: true, maps: 20, throughput: 50.325, stopped: 0 },
  { density: 0.3, agents: 4, w: 4, rotate: false, maps: 20, throughput: 54.875, stopped: 0 },
  { density: 0.3, agents: 4, w: 4, rotate: true, maps: 20, throughput: 53.25, stopped: 1 },
  { density: 0.3, agents: 4, w: 8, rotate: false, maps: 20, throughput: 46.75, stopped: 1 },
  { density: 0.3, agents: 4, w: 8, rotate: true, maps: 20, throughput: 48.45, stopped: 0 },
  { density: 0.3, agents: 8, w: 2, rotate: false, maps: 20, throughput: 71.55, stopped: 4 },
  { density: 0.3, agents: 8, w: 2, rotate: true, maps: 20, throughput: 73.525, stopped: 9 },
  { density: 0.3, agents: 8, w: 4, rotate: false, maps: 20, throughput: 79.425, stopped: 3 },
  { density: 0.3, agents: 8, w: 4, rotate: true, maps: 20, throughput: 80.125, stopped: 5 },
  { density: 0.3, agents: 8, w: 8, rotate: false, maps: 20, throughput: 75.5, stopped: 2 },
  { density: 0.3, agents: 8, w: 8, rotate: true, maps: 20, throughput: 75.15, stopped: 2 },
  { density: 0.3, agents: 12, w: 2, rotate: false, maps: 20, throughput: 77.625, stopped: 7 },
  { density: 0.3, agents: 12, w: 2, rotate: true, maps: 20, throughput: 84.275, stopped: 11 },
  { density: 0.3, agents: 12, w: 4, rotate: false, maps: 20, throughput: 85.25, stopped: 5 },
  { density: 0.3, agents: 12, w: 4, rotate: true, maps: 20, throughput: 90.9, stopped: 7 },
  { density: 0.3, agents: 12, w: 8, rotate: false, maps: 20, throughput: 87.675, stopped: 5 },
  { density: 0.3, agents: 12, w: 8, rotate: true, maps: 20, throughput: 89.75, stopped: 6 },
  { density: 0.3, agents: 16, w: 2, rotate: false, maps: 20, throughput: 70.3, stopped: 13 },
  { density: 0.3, agents: 16, w: 2, rotate: true, maps: 20, throughput: 66.425, stopped: 15 },
  { density: 0.3, agents: 16, w: 4, rotate: false, maps: 20, throughput: 85.6, stopped: 10 },
  { density: 0.3, agents: 16, w: 4, rotate: true, maps: 20, throughput: 84.7, stopped: 12 },
  { density: 0.3, agents: 16, w: 8, rotate: false, maps: 20, throughput: 88.5, stopped: 8 },
  { density: 0.3, agents: 16, w: 8, rotate: true, maps: 20, throughput: 86.425, stopped: 10 },
  { density: 0.3, agents: 20, w: 2, rotate: false, maps: 20, throughput: 64.425, stopped: 14 },
  { density: 0.3, agents: 20, w: 2, rotate: true, maps: 20, throughput: 65, stopped: 14 },
  { density: 0.3, agents: 20, w: 4, rotate: false, maps: 20, throughput: 74.325, stopped: 13 },
  { density: 0.3, agents: 20, w: 4, rotate: true, maps: 20, throughput: 72.575, stopped: 13 },
  { density: 0.3, agents: 20, w: 8, rotate: false, maps: 20, throughput: 70.9, stopped: 13 },
  { density: 0.3, agents: 20, w: 8, rotate: true, maps: 20, throughput: 71.7, stopped: 12 },
];

/** Lifelong multi-agent pathfinding: a new goal as soon as the old one is reached, measured by throughput. */
export function LifelongLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const at = (k: number) => LIFELONG_RECORDED.find((r) => r.density === 0.3 && r.agents === k && r.w === 4 && !r.rotate)!;
  const [r1, r8, r12, r16, r20] = [1, 8, 12, 16, 20].map(at);
  const answer = r20.throughput >= r16.throughput ? 0 : r12.throughput < r8.throughput ? 2 : 1;
  const e1 = LIFELONG_RECORDED.find((r) => r.density === 0 && r.agents === 1 && r.w === 2 && !r.rotate)!;
  const e8 = LIFELONG_RECORDED.find((r) => r.density === 0 && r.agents === 1 && r.w === 8 && !r.rotate)!;
  const f = (x: number) => x.toFixed(1);
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-lifelong-lab>
      <h3 className="font-medium">{t("Jobs that never end: lifelong multi-agent pathfinding", "永不结束的任务：终身多智能体寻路")}</h3>
      <p className="text-sm">
        {t(
          "In a warehouse, a robot that reaches its shelf is immediately sent somewhere else, so there is no moment when every agent is home. What matters is throughput: how many goals the agents reach in a fixed time. Here every agent gets its next goal the moment it reaches the current one, and windowed planning keeps running for a fixed number of steps.",
          "在仓库里，机器人一到达货架就立刻被派往别处，所以不存在所有智能体都到家的时刻。重要的是吞吐量（throughput）：在固定时间内智能体们到达了多少个目标。这里每个智能体一到达当前目标就得到下一个目标，而窗口化规划持续运行固定的步数。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `The setting of lifelong MAPF studied by Li et al. (AAAI 2021), whose rolling-horizon approach also re-plans a window of W steps every few steps. Here the planner is the windowed planning above: every R = max(1, ⌊W/2⌋) steps the agents plan W-step windows in priority order. An agent that reaches its goal keeps following its window until the next round, then plans towards its next goal. If an agent is boxed in, it moves to the front of the order and the round is planned again; if that goes round in a circle (k attempts), the run stops and no more goals are reached. Each agent's goals come from its own seeded stream over the map's largest free region, so the run with k + 1 agents is the run with k agents plus one more. ${LIFELONG_STEPS} steps, ${LIFELONG_MAPS} seeded 8 × 8 maps per obstacle density.`,
          `这是 Li 等人（AAAI 2021）研究的终身多智能体寻路（lifelong MAPF）设定，他们的滚动时域（rolling-horizon）方法同样每隔几步重新规划一个 W 步的窗口。这里的规划器就是上面的窗口化规划：每 R = max(1, ⌊W/2⌋) 步，智能体按优先顺序规划 W 步的窗口。到达目标的智能体继续沿着它的窗口走，直到下一轮才朝下一个目标规划。如果某个智能体被困住，它就移到顺序最前面，这一轮重新规划；如果这样兜了一圈（k 次尝试），运行停止，不再到达任何目标。每个智能体的目标来自它自己的带种子序列，取自地图最大的连通空地，所以 k + 1 个智能体的运行就是 k 个智能体的运行再加一个。共 ${LIFELONG_STEPS} 步，每种障碍密度 ${LIFELONG_MAPS} 张带种子的 8 × 8 地图。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `One cost of re-planning only every R steps shows up even for a single agent: after reaching a goal it idles until the next round. Alone on the empty map, an agent reaches ${f(e1.throughput)} goals per 100 steps with W = 2 (re-planning every step) but ${f(e8.throughput)} with W = 8 (every 4 steps).`,
          `只每 R 步重新规划的一个代价，即使只有一个智能体也会显现：到达目标后它要空等到下一轮。在空地图上单独一个智能体，W = 2（每步重新规划）时每 100 步到达 ${f(e1.throughput)} 个目标，而 W = 8（每 4 步）时只有 ${f(e8.throughput)} 个。`,
        )}
      </p>
      <LifelongExplorer />
      <Predict
        question={{
          en: `On the maps with 30% obstacles, with W = 4 and fixed priorities, one agent reaches ${f(r1.throughput)} goals per 100 steps and 8 agents reach ${f(r8.throughput)}. What happens to the total as the agents increase to 12, 16 and 20?`,
          zh: `在障碍为 30% 的地图上，W = 4、固定优先级时，一个智能体每 100 步到达 ${f(r1.throughput)} 个目标，8 个智能体到达 ${f(r8.throughput)} 个。当智能体增加到 12、16 和 20 个时，总数会怎样？`,
        }}
        options={[
          { en: "It keeps rising, if more slowly", zh: "继续上升，只是变慢" },
          { en: "It levels off from 12 to 16 and falls at 20, where most runs stop early", zh: "从 12 到 16 持平，到 20 时下降，这时大多数运行提前停止" },
          { en: "It falls as soon as there are more than 8 agents", zh: "一超过 8 个智能体就下降" },
        ]}
        answer={answer}
        explanation={{
          en: `Throughput goes ${f(r8.throughput)}, ${f(r12.throughput)}, ${f(r16.throughput)}, ${f(r20.throughput)} for 8, 12, 16 and 20 agents, and the runs that stop early rise from ${r8.stopped} to ${r12.stopped}, ${r16.stopped} and ${r20.stopped} of ${r20.maps}. Each extra agent brings its own goals, but it also takes up corridor cells, reserves cells the others wanted, and makes a circle of boxed-in agents more likely. On a map this crowded, the extra congestion cancels the extra workers from about 12 agents on, and then outweighs them.`,
          zh: `8、12、16、20 个智能体的吞吐量依次为 ${f(r8.throughput)}、${f(r12.throughput)}、${f(r16.throughput)}、${f(r20.throughput)}，提前停止的运行从 ${r20.maps} 次中的 ${r8.stopped} 次升到 ${r12.stopped}、${r16.stopped} 和 ${r20.stopped} 次。每多一个智能体就多了它自己的目标，但它也占据走廊格子，预约别人想要的格子，并让被困住的智能体绕成一圈的可能性更大。在这么拥挤的地图上，从大约 12 个智能体起，多出来的拥堵抵消了多出来的劳动力，之后还超过了它。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <LifelongTable />}
    </div>
  );
}

export function LifelongExplorer({ initialDensity = 3, initialAgents = 16, initialMap = 1, initialWindow = 4, initialRotate = false }: { initialDensity?: number; initialAgents?: number; initialMap?: number; initialWindow?: number; initialRotate?: boolean }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const [k, setK] = useState(initialAgents);
  const [s, setS] = useState(initialMap);
  const [W, setW] = useState(initialWindow);
  const [rotate, setRotate] = useState(initialRotate);
  const inst = lifelongInstance(di, k, s);
  const res = lifelong(inst, W, LIFELONG_STEPS, rotate);
  const T = res.paths[0].length - 1;
  const key = `${di}|${k}|${s}|${W}|${rotate}`;
  const [tState, setT] = useState<{ key: string; v: number } | null>(null);
  const time = tState && tState.key === key ? Math.min(tState.v, T) : T;
  let ri = 0;
  while (ri + 1 < res.rounds.length && res.rounds[ri + 1].t0 <= time) ri++;
  const round = res.rounds[ri];
  const failedRound = res.stopped !== null && ri === res.rounds.length - 1;
  const reached = res.arrivals.map((a) => a.filter((x) => x <= time).length);
  const sofar = reached.reduce((a, b) => a + b, 0);
  const goals = reached.map((n, i) => inst.goal(i, n));
  const from = Math.max(0, time - 6);
  const view = { map: inst.map, starts: inst.starts, goals };
  const trail = res.paths.map((p) => p.slice(from, time + 1));
  // cumulative goals over time, for the small chart
  const times = res.arrivals.flat().sort((a, b) => a - b);
  const cw = 280;
  const ch = 90;
  const ymax = Math.max(1, res.delivered);
  const px = (x: number) => (x / LIFELONG_STEPS) * cw;
  const py = (y: number) => ch - (y / ymax) * ch;
  const pts: string[] = [`${px(0)},${py(0)}`];
  times.forEach((x, i) => pts.push(`${px(x)},${py(i)}`, `${px(x)},${py(i + 1)}`));
  pts.push(`${px(T)},${py(res.delivered)}`);
  const status =
    res.stopped === null
      ? t(`${res.delivered} goals reached in ${LIFELONG_STEPS} steps`, `${LIFELONG_STEPS} 步内到达 ${res.delivered} 个目标`)
      : t(`${res.delivered} goals reached, then the run stopped at time ${res.stopped}: moving boxed-in agents to the front went round in a circle`, `到达 ${res.delivered} 个目标后，运行在时刻 ${res.stopped} 停止：把被困住的智能体移到最前面兜了一圈`);
  return (
    <div className="space-y-2 border border-line p-3" data-lifelong={`${MAPF_DENSITIES[di]}|${k}|${s + 1}|${W}|${rotate ? "rotate" : "fixed"}|${res.delivered},${res.stopped ?? "-"}|${time}:${sofar},${round.t0},${round.attempts}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("obstacles for lifelong planning", "终身规划地图的障碍")}</span>
          <select className={`${selectClass} max-w-full`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
            {MAPF_DENSITIES.map((dd, i) => (
              <option key={dd} value={i}>
                {`${Math.round(100 * dd)}%`}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("agents for lifelong planning", "终身规划的智能体")}</span>
          <select className={`${selectClass} max-w-full`} value={k} onChange={(e) => setK(Number(e.target.value))}>
            {LIFELONG_AGENTS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("lifelong window W", "终身规划窗口 W")}</span>
          <select className={`${selectClass} max-w-full`} value={W} onChange={(e) => setW(Number(e.target.value))}>
            {LIFELONG_WINDOWS.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("lifelong priority order", "终身规划优先顺序")}</span>
          <select className={`${selectClass} max-w-full`} value={rotate ? "rotate" : "fixed"} onChange={(e) => setRotate(e.target.value === "rotate")}>
            <option value="fixed">{t("fixed: agent 1 first", "固定：智能体 1 先")}</option>
            <option value="rotate">{t("rotating each round", "每轮轮换")}</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-48 flex-1">
          <Slider label={t("lifelong map", "终身规划地图")} value={s} min={0} max={LIFELONG_MAPS - 1} onChange={setS} format={(v) => t(`${v + 1} of ${LIFELONG_MAPS}`, `第 ${v + 1} 张，共 ${LIFELONG_MAPS} 张`)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("lifelong time shown", "显示的终身规划时刻")} value={time} min={0} max={T} onChange={(v) => setT({ key, v })} />
        </div>
      </div>
      <p className="text-sm">
        {t(
          `W = ${W}: ${status}. By time ${time}, ${sofar} goals have been reached. ${failedRound ? `The round that started at time ${round.t0} could not be planned: it was tried ${round.attempts} times, each time with the boxed-in agent moved to the front.` : `The round that started at time ${round.t0} planned in the order ${round.order.map((i) => i + 1).join(", ")}${round.attempts > 1 ? `, after ${round.attempts - 1} boxed-in agent${round.attempts > 2 ? "s" : ""} moved to the front` : ""}.`}`,
          `W = ${W}：${status}。到时刻 ${time}，共到达 ${sofar} 个目标。${failedRound ? `从时刻 ${round.t0} 开始的那一轮无法规划：它尝试了 ${round.attempts} 次，每次都把被困住的智能体移到最前面。` : `从时刻 ${round.t0} 开始的那一轮按 ${round.order.map((i) => i + 1).join("、")} 的顺序规划${round.attempts > 1 ? `，此前有 ${round.attempts - 1} 次把被困住的智能体移到最前面` : ""}。`}`,
        )}
      </p>
      <div className="flex flex-wrap items-start gap-4">
        <figure className="space-y-1">
          <AgentsView inst={view} paths={trail} t={time - from} clash={new Set()} label={t(`${k} agents at time ${time} with their current goals`, `${k} 个智能体在第 ${time} 步及其当前目标`)} />
          <figcaption className="max-w-[18rem] font-mono text-[11px] text-muted">{t("the agents at the time shown, their current goals (squares), and their last six steps (grey)", "显示时刻的智能体、它们当前的目标（方框），以及它们最近六步（灰线）")}</figcaption>
        </figure>
        <figure className="space-y-1">
          <svg viewBox={`-2 -2 ${cw + 4} ${ch + 4}`} className="w-full max-w-[18rem] border border-line" role="img" aria-label={t(`goals reached over time: ${res.delivered} by time ${T}`, `随时间到达的目标数：到时刻 ${T} 共 ${res.delivered} 个`)}>
            <polyline points={pts.join(" ")} fill="none" stroke="var(--frontier)" strokeWidth={1.5} />
            <line x1={px(time)} x2={px(time)} y1={0} y2={ch} stroke="var(--current)" strokeWidth={1} />
            {res.stopped !== null && <line x1={px(res.stopped)} x2={px(res.stopped)} y1={0} y2={ch} stroke="var(--error)" strokeWidth={1} strokeDasharray="3 2" />}
          </svg>
          <figcaption className="max-w-[18rem] font-mono text-[11px] text-muted">
            {t(`goals reached so far against time (0 to ${LIFELONG_STEPS}); amber = time shown${res.stopped !== null ? ", dashed red = the run stopped" : ""}`, `到目前为止到达的目标数随时间变化（0 到 ${LIFELONG_STEPS}）；琥珀色 = 显示的时刻${res.stopped !== null ? "，红色虚线 = 运行停止" : ""}`)}
          </figcaption>
        </figure>
      </div>
    </div>
  );
}

/** Throughput by agent count and window, for one density and priority order. */
export function LifelongTable({ rows = LIFELONG_RECORDED, initialDensity = 3, initialRotate = false }: { rows?: LifelongRow[]; initialDensity?: number; initialRotate?: boolean }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const [rotate, setRotate] = useState(initialRotate);
  const density = MAPF_DENSITIES[di];
  const shown = rows.filter((r) => r.density === density && r.rotate === rotate);
  const agents = LIFELONG_AGENTS.filter((k) => shown.some((r) => r.agents === k));
  const cellOf = (k: number, w: number) => shown.find((r) => r.agents === k && r.w === w)!;
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  return (
    <div className="space-y-2" data-lifelong-table={`${density}|${rotate ? "rotate" : "fixed"}:${agents.map((k) => `${k}/${LIFELONG_WINDOWS.map((w) => `${cellOf(k, w).throughput.toFixed(1)}+${cellOf(k, w).stopped}`).join(",")}`).join(" ")}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("obstacles in the throughput table", "吞吐量表中的障碍")}</span>
          <select className={`${selectClass} max-w-full self-start`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
            {MAPF_DENSITIES.map((dd, i) => (
              <option key={dd} value={i}>
                {`${Math.round(100 * dd)}%`}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("priorities in the throughput table", "吞吐量表中的优先级")}</span>
          <select className={`${selectClass} max-w-full self-start`} value={rotate ? "rotate" : "fixed"} onChange={(e) => setRotate(e.target.value === "rotate")}>
            <option value="fixed">{t("fixed", "固定")}</option>
            <option value="rotate">{t("rotating", "轮换")}</option>
          </select>
        </label>
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Throughput table", "吞吐量表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-20`}>{t("agents", "智能体")}</th>
              {LIFELONG_WINDOWS.map((w) => (
                <th key={w} className={head}>
                  {t(`W = ${w}: goals / 100 steps (stopped)`, `W = ${w}：目标 / 100 步（停止）`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {agents.map((k) => (
              <tr key={k} className="border-t border-line">
                <td className={cell}>{k}</td>
                {LIFELONG_WINDOWS.map((w) => {
                  const c = cellOf(k, w);
                  return <td key={w} className={cell}>{`${c.throughput.toFixed(1)} (${c.stopped})`}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Mean goals reached per 100 steps over ${shown[0]?.maps ?? LIFELONG_MAPS} seeded maps (${LIFELONG_STEPS} steps each); in brackets, the runs that stopped early (they count the goals reached before stopping).`,
          `${shown[0]?.maps ?? LIFELONG_MAPS} 张带种子地图（每张 ${LIFELONG_STEPS} 步）上每 100 步到达目标数的平均值；括号里是提前停止的运行数（它们计入停止前到达的目标）。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "On the empty map, throughput rises with every agent added, almost in proportion, under every window and both priority orders. With 20% obstacles the gains shrink, and with W = 2 throughput falls from 16 agents to 20. With 30% it rises and then falls under every setting: the peak is at 12 or 16 agents, and with 20 agents most runs stop early. There even a single added agent can hurt: with W = 2 and rotating priorities, two agents reach fewer goals than one on average. A shorter window re-plans more often, which helps a lone agent, but on crowded maps W = 2 stops more often and ends lowest. These are measurements of this planner on these maps, not a general law: a complete planner, a smarter recovery than moving boxed-in agents to the front, or goals that avoid each other would change where the peak falls.",
          "在空地图上，不论窗口大小和优先顺序，每多一个智能体吞吐量都上升，几乎成正比。有 20% 障碍时增益变小，W = 2 时从 16 个到 20 个智能体吞吐量下降。有 30% 障碍时，在每种设置下它都先升后降：峰值出现在 12 或 16 个智能体，而有 20 个智能体时大多数运行提前停止。在那里，即使多加一个智能体也可能有害：W = 2 且轮换优先级时，两个智能体平均到达的目标比一个还少。窗口越短重新规划越频繁，这对单独的智能体有利，但在拥挤的地图上，W = 2 更常停止，最终也最低。这些是这个规划器在这些地图上的测量结果，不是普遍规律：完备的规划器、比把被困智能体移到最前面更聪明的恢复办法，或彼此错开的目标，都会改变峰值出现的位置。",
        )}
      </p>
    </div>
  );
}
