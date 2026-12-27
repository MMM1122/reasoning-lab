"use client";
import { useEffect, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { AGENT_TYPES, agentBatch, BATCH_RECORDED, BATCH_SEEDS, BATCH_SETTINGS, slipSweep, type BatchCell, type SlipPoint } from "@/lib/algorithms/agents";
import { AGENT_NAMES } from "./AgentsLab";

const SETTING_NAMES: Record<string, [string, string]> = {
  "full-det": ["fully observable, deterministic", "完全可观测，确定性"],
  "partial-det": ["partially observable, deterministic", "部分可观测，确定性"],
  "full-slip": ["fully observable, slip 0.2", "完全可观测，打滑 0.2"],
  "partial-slip": ["partially observable, slip 0.2", "部分可观测，打滑 0.2"],
};
export type BatchRow = { id: string; cells: BatchCell[] };

export function BatchTable({ rows }: { rows: BatchRow[] }) {
  const { t, tb } = useT();
  const pd = rows.find((r) => r.id === "partial-det")!.cells;
  const fd = rows.find((r) => r.id === "full-det")!.cells;
  return (
    <div className="space-y-2">
      <div className="max-w-full overflow-x-auto">
        <table className="border border-line text-[12px]" data-agent-batch={rows.map((r) => r.cells.map((c) => `${c.successes}/${c.meanReward.toFixed(1)}`).join(",")).join("|")}>
          <thead className="bg-surface text-muted">
            <tr>
              <th className="px-2 py-1 text-left font-normal">{t("environment", "环境")}</th>
              {AGENT_TYPES.map((a) => (
                <th key={a} className="px-2 py-1 font-normal">
                  {tb(AGENT_NAMES[a])}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="font-mono">
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-line">
                <td className="whitespace-nowrap px-2 py-0.5 font-sans">{t(SETTING_NAMES[r.id][0], SETTING_NAMES[r.id][1])}</td>
                {r.cells.map((c) => (
                  <td key={c.type} className="whitespace-nowrap px-2 py-0.5 text-center">
                    {c.successes}/{c.runs} · {c.meanReward.toFixed(1)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          `Each cell: goals reached out of 30 grids within 80 steps, then the mean total reward (−1 a step, −10 for each hazard entered, over all 30 runs). The simple reflex agent finishes ${pd[0].successes} of 30 when it can see only two cells around it, against ${fd[0].successes} when it sees everything: with no memory it walks back and forth along walls. Remembering visits lets the model-based agent finish ${pd[1].successes}, but its greedy rule still gets stuck behind walls. The planning agents finish every grid; the utility-based one collects more reward (${pd[3].meanReward.toFixed(1)} against ${pd[2].meanReward.toFixed(1)}) because it weighs hazards that the goal-based agent ignores.`,
          `每格：30 个网格中 80 步内到达目标的次数，然后是平均累计奖励（每步 −1，每进入一次危险区 −10，取全部 30 次运行的平均）。简单反射智能体只能看到周围两格时完成 30 个中的 ${pd[0].successes} 个，能看到全部时完成 ${fd[0].successes} 个：它没有记忆，会沿着墙来回走。记住访问过的格子使基于模型的智能体完成 ${pd[1].successes} 个，但它的贪心规则仍会被困在墙后。两个规划型智能体完成了所有网格；基于效用的智能体奖励更高（${pd[3].meanReward.toFixed(1)} 对 ${pd[2].meanReward.toFixed(1)}），因为它考虑了基于目标的智能体忽略的危险区。`,
        )}
      </p>
    </div>
  );
}

export function SlipChart({ points }: { points: SlipPoint[] }) {
  const { t, tb } = useT();
  const data = points.map((p) => ({ slip: p.slip, ...Object.fromEntries(AGENT_TYPES.map((a) => [a, Number(p.reward[a].toFixed(1))])) }));
  const last = points[points.length - 1];
  return (
    <div className="space-y-1">
      <div className="h-60 border border-line bg-surface/50 p-2" data-agent-slip={points.map((p) => AGENT_TYPES.map((a) => p.successes[a]).join(",")).join("|")}>
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("Mean reward against slip probability", "平均奖励与打滑概率")} desc={t("Mean total reward of each agent type over 30 partially observable grids, as the slip probability rises from 0 to 0.4." + CHART_KEYS.en, "四种智能体在 30 个部分可观测网格上的平均累计奖励，打滑概率从 0 升到 0.4。" + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="slip" type="number" domain={[0, 0.4]} ticks={[0, 0.1, 0.2, 0.3, 0.4]} stroke="var(--muted)" fontSize={11} label={{ value: t("slip probability", "打滑概率"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} formatter={(v) => (typeof v === "number" ? v.toFixed(1) : String(v))} />
            <Legend wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
            {AGENT_TYPES.map((a, i) => (
              <Line key={a} type="linear" dataKey={a} name={tb(AGENT_NAMES[a])} stroke={`var(--series-${i + 1})`} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm text-muted">
        {t(
          `Goals reached at slip ${last.slip}: ${AGENT_TYPES.map((a) => `${tb(AGENT_NAMES[a])} ${last.successes[a]}`).join(", ")} (of 30). Every agent loses reward as moves become less reliable, and the utility-based agent stays ahead on reward throughout. But reward and reaching the goal are different objectives: at slip ${last.slip} the goal-based agent reaches the goal ${last.successes.goal} times and the utility-based agent ${last.successes.utility}.`,
          `打滑概率为 ${last.slip} 时到达目标的次数（共 30）：${AGENT_TYPES.map((a) => `${tb(AGENT_NAMES[a])} ${last.successes[a]}`).join("，")}。随着移动越来越不可靠，每个智能体的奖励都在下降，基于效用的智能体在奖励上始终领先。但奖励与到达目标是不同的目标：打滑概率为 ${last.slip} 时，基于目标的智能体到达 ${last.successes.goal} 次，基于效用的智能体 ${last.successes.utility} 次。`,
        )}
      </p>
    </div>
  );
}

export function AgentBatch() {
  const { t } = useT();
  const [batchShown, setBatchShown] = useState(false);
  const [slipShown, setSlipShown] = useState(false);
  const [rows, setRows] = useState<BatchRow[] | null>(null);
  const [points, setPoints] = useState<SlipPoint[] | null>(null);
  useEffect(() => {
    if (!batchShown || rows) return;
    const h = setTimeout(() => setRows(BATCH_SETTINGS.map((s) => ({ id: s.id, cells: agentBatch(s, BATCH_SEEDS) }))), 30);
    return () => clearTimeout(h);
  }, [batchShown, rows]);
  useEffect(() => {
    if (!slipShown || points) return;
    const h = setTimeout(() => setPoints(slipSweep()), 30);
    return () => clearTimeout(h);
  }, [slipShown, points]);
  const reflexPartial = BATCH_RECORDED["partial-det"][0];
  const at04 = BATCH_RECORDED["slip-0.4"];
  const best04 = at04.indexOf(Math.max(...at04));
  return (
    <div className="space-y-4" data-agent-batchlab>
      <p className="text-sm">
        {t(
          "One grid shows what an agent does; it does not show which architecture suits which environment. Here each agent type runs on the same 30 seeded random grids (8 × 10, about 18% walls and 6% hazards, start and goal at least 8 steps apart, the goal always reachable), with an 80-step budget, under each combination of observability and determinism.",
          "一个网格只能展示智能体做了什么，不能说明哪种架构适合哪种环境。这里每种智能体都在同样的 30 个带种子的随机网格上运行（8 × 10，约 18% 的墙和 6% 的危险区，起点与目标至少相距 8 步，目标总是可达），步数上限 80，分别在可观测性与确定性的各种组合下进行。",
        )}
      </p>
      <Predict
        question={{ en: "Partially observable (it sees two cells around it), no slipping: on how many of the 30 grids does the simple reflex agent reach the goal?", zh: "部分可观测（只能看到周围两格）、不打滑：简单反射智能体在 30 个网格中的几个上到达目标？" }}
        options={[
          { en: "All 30", zh: "全部 30 个" },
          { en: "About two thirds", zh: "约三分之二" },
          { en: "Fewer than a third", zh: "不到三分之一" },
        ]}
        answer={reflexPartial === 30 ? 0 : reflexPartial >= 15 ? 1 : 2}
        explanation={{
          en: `Fewer than a third: ${reflexPartial} of 30. With nothing in view it takes the first open direction in a fixed order, so it keeps returning to the same cells; it has no memory to tell it it has been there. Seeing the whole grid helps but does not cure it, since its rule only ever moves closer to the goal and walls get in the way.`,
          zh: `不到三分之一：30 个中的 ${reflexPartial} 个。看不到目标时，它按固定顺序走第一个可通行的方向，所以总是回到同样的格子；它没有记忆告诉它自己来过这里。能看到整个网格有帮助，但治不了根，因为它的规则只会朝目标靠近，而墙会挡路。`,
        }}
        onReveal={() => setBatchShown(true)}
      />
      {batchShown && (rows ? <BatchTable rows={rows} /> : <p className="text-sm text-muted">{t("Running 480 episodes…", "正在运行 480 个回合……")}</p>)}
      <Predict
        question={{ en: "Partially observable, and now each move slips sideways with probability 0.4. Which agent reaches the goal on the most grids?", zh: "部分可观测，且每次移动以 0.4 的概率向侧面打滑。哪个智能体在最多的网格上到达目标？" }}
        options={[
          { en: "The utility-based agent", zh: "基于效用的智能体" },
          { en: "The goal-based agent", zh: "基于目标的智能体" },
          { en: "The model-based agent", zh: "基于模型的智能体" },
        ]}
        answer={best04 === 3 ? 0 : best04 === 2 ? 1 : 2}
        explanation={{
          en: `The goal-based agent, ${at04[2]} against ${at04[3]}, although the utility-based agent still has the higher mean reward. It pays to keep away from hazards, and its detours make its runs longer (42.5 steps on average when it succeeds, against 38.6), so a few more of them run out of the 80-step budget. Maximising expected utility is not the same as maximising the chance of reaching the goal; which one is "better" depends on the performance measure.`,
          zh: `基于目标的智能体，${at04[2]} 对 ${at04[3]}，尽管基于效用的智能体平均奖励仍然更高。它为了远离危险区而绕路，绕路让回合更长（成功时平均 42.5 步，对 38.6 步），所以有更多回合用完了 80 步的上限。最大化期望效用并不等于最大化到达目标的概率；哪个“更好”取决于性能度量。`,
        }}
        onReveal={() => setSlipShown(true)}
      />
      {slipShown && (points ? <SlipChart points={points} /> : <p className="text-sm text-muted">{t("Running 600 episodes…", "正在运行 600 个回合……")}</p>)}
    </div>
  );
}
