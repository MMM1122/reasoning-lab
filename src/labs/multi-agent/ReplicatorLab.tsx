"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { invasionThreshold, PD_STRATEGIES, pdPayoffMatrix, REPLICATOR_ROUNDS, replicator, type PDStrategy } from "@/lib/algorithms/games";

export const PD_NAMES: Record<PDStrategy, [string, string]> = {
  alwaysC: ["Always Cooperate", "总是合作"],
  alwaysD: ["Always Defect", "总是背叛"],
  titForTat: ["Tit for Tat", "以牙还牙"],
  random: ["Random", "随机"],
};
const COLOURS = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)"];
const GENERATIONS = 60;
type Mode = "tftVsD" | "equal" | "mostlyRandom";
const f3 = (x: number) => x.toFixed(3);

/** The starting shares, in PD_STRATEGIES order (alwaysC, alwaysD, titForTat, random). */
export function startMix(mode: Mode, tft: number): number[] {
  if (mode === "equal") return [0.25, 0.25, 0.25, 0.25];
  if (mode === "mostlyRandom") return [0.1, 0.1, 0.1, 0.7];
  return [0, 1 - tft, tft, 0];
}

/** Replicator dynamics on the four repeated-PD strategies. */
export function ReplicatorLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const M = useMemo(() => pdPayoffMatrix(), []);
  const threshold = invasionThreshold();
  const five = useMemo(() => replicator(M, startMix("tftVsD", 0.05), GENERATIONS).at(-1)!, [M]);
  return (
    <div className="space-y-3 border-t border-line pt-4" data-replicator>
      <h3 className="font-medium">{t("Replicator dynamics: which strategy spreads?", "复制者动态（replicator dynamics）：哪种策略会扩散？")}</h3>
      <p className="text-sm">
        {t(
          `Imagine a large population in which everyone plays one of the four strategies, and pairs meet at random for ${REPLICATOR_ROUNDS}-round matches. A strategy's fitness is its average payoff per round against the population as it is now. Each generation, every strategy's share is multiplied by its fitness divided by the population's average fitness, so strategies that do better than average grow. Payoffs are expected values: Random's coin flips are averaged, not sampled.`,
          `设想一个很大的群体，每个人都使用四种策略之一，两两随机相遇进行 ${REPLICATOR_ROUNDS} 轮的对局。一种策略的适应度是它面对当前群体时每轮的平均收益。每一代，每种策略的份额都乘以“它的适应度 ÷ 群体平均适应度”，因此比平均做得好的策略会增长。收益取期望值：随机策略的掷硬币取平均，不做抽样。`,
        )}
      </p>
      <Predict
        question={{ en: `A population of 95% Always Defect and 5% Tit for Tat. Over ${GENERATIONS} generations, does Tit for Tat take over?`, zh: `一个群体中 95% 是总是背叛，5% 是以牙还牙。经过 ${GENERATIONS} 代，以牙还牙会占据群体吗？` }}
        options={[
          { en: "Yes, it does better against itself", zh: "会，它和自己对局时收益更高" },
          { en: "No, Always Defect keeps the population", zh: "不会，总是背叛保住了群体" },
        ]}
        answer={five[2] > 0.5 ? 0 : 1}
        explanation={{
          en: `No: after ${GENERATIONS} generations Tit for Tat is down to ${f3(five[2])}. Tit for Tat earns 3 per round against itself but only ${f3(M[2][1])} against a defector, which earns ${f3(M[1][2])} against it. When Tit for Tat is rare it mostly meets defectors, so it does worse than they do and shrinks. It grows only above a share of ${f3(threshold)} (1/17 here), where meeting each other often enough outweighs the losses; try 10% below.`,
          zh: `不会：${GENERATIONS} 代后以牙还牙只剩 ${f3(five[2])}。以牙还牙与自己对局每轮得 3，但面对背叛者只得 ${f3(M[2][1])}，而背叛者面对它得 ${f3(M[1][2])}。以牙还牙稀少时，它大多遇到背叛者，所以收益不如对方，份额缩小。只有当份额超过 ${f3(threshold)}（这里是 1/17）时，彼此相遇足够频繁，收益才能弥补损失，它才会增长；下面试试 10%。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <ReplicatorRun M={M} />}
    </div>
  );
}

function ReplicatorRun({ M }: { M: number[][] }) {
  const { t } = useT();
  const [mode, setMode] = useState<Mode>("tftVsD");
  const [tft, setTft] = useState(0.05);
  const traj = useMemo(() => replicator(M, startMix(mode, tft), GENERATIONS), [M, mode, tft]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-0.5 font-mono text-xs text-muted">
          {t("Starting population", "初始群体")}
          <select className={selectClass} value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
            <option value="tftVsD">{t("Tit for Tat among Always Defect", "以牙还牙混在总是背叛中")}</option>
            <option value="equal">{t("All four, equal shares", "四种策略各占一样")}</option>
            <option value="mostlyRandom">{t("70% Random, 10% each other", "70% 随机，其余各 10%")}</option>
          </select>
        </label>
        {mode === "tftVsD" && (
          <div className="w-56">
            <Slider label={t("Tit for Tat share", "以牙还牙份额")} value={tft} min={0.01} max={0.3} step={0.01} format={(v) => v.toFixed(2)} onChange={setTft} />
          </div>
        )}
      </div>
      <ReplicatorView traj={traj} />
      <PayoffMatrixView M={M} />
    </div>
  );
}

/** The shares over generations. */
export function ReplicatorView({ traj }: { traj: number[][] }) {
  const { t } = useT();
  const data = traj.map((x, g) => ({ g, ...Object.fromEntries(PD_STRATEGIES.map((s, i) => [s, x[i]])) }));
  const end = traj.at(-1)!;
  const top = end.indexOf(Math.max(...end));
  return (
    <div className="space-y-2">
      <div className="h-56 border border-line bg-surface/50 p-2" data-replicator-end={end.map(f3).join("|")}>
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("Strategy shares over generations", "各策略份额随代数的变化")} desc={t(`The share of each repeated Prisoner's Dilemma strategy in the population for ${GENERATIONS} generations of replicator dynamics.` + CHART_KEYS.en, `复制者动态下 ${GENERATIONS} 代中，重复囚徒困境各策略在群体中的份额。` + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="g" stroke="var(--muted)" fontSize={11} label={{ value: t("generation", "代"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} formatter={(v) => (typeof v === "number" ? v.toFixed(3) : String(v))} />
            <Legend wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
            {PD_STRATEGIES.map((s, i) => (
              <Line key={s} type="linear" dataKey={s} name={t(...PD_NAMES[s])} stroke={COLOURS[i]} strokeWidth={2} dot={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm">
        {t(
          `After ${GENERATIONS} generations: ${PD_STRATEGIES.map((s, i) => `${PD_NAMES[s][0]} ${f3(end[i])}`).join(", ")}; ${PD_NAMES[PD_STRATEGIES[top]][0]} holds the largest share. A strategy with share 0 never comes back: replicator dynamics only reweights what is there, with no mutation.`,
          `${GENERATIONS} 代后：${PD_STRATEGIES.map((s, i) => `${PD_NAMES[s][1]} ${f3(end[i])}`).join("，")}；${PD_NAMES[PD_STRATEGIES[top]][1]}份额最大。份额为 0 的策略永远不会回来：复制者动态只对现有策略重新加权，没有突变。`,
        )}
      </p>
    </div>
  );
}

/** Expected payoff per round of each row strategy against each column strategy. */
export function PayoffMatrixView({ M }: { M: number[][] }) {
  const { t } = useT();
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted" id="replicator-matrix-caption">
        {t(`Expected payoff per round to the row strategy, over ${REPLICATOR_ROUNDS} rounds (Prisoner's Dilemma payoffs 3, 0, 5, 1).`, `行策略每轮的期望收益，共 ${REPLICATOR_ROUNDS} 轮（囚徒困境收益 3、0、5、1）。`)}
      </p>
      <div className="overflow-x-auto">
      <table className="whitespace-nowrap border border-line font-mono text-[11.5px]" aria-describedby="replicator-matrix-caption" data-replicator-matrix={M.map((r) => r.map((x) => x.toFixed(3)).join(",")).join("|")}>
        <thead>
          <tr className="text-muted">
            <th className="px-2 text-left font-normal">{t("row against column", "行对列")}</th>
            {PD_STRATEGIES.map((s) => (
              <th key={s} className="px-2 text-right font-normal">
                {t(...PD_NAMES[s])}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PD_STRATEGIES.map((s, i) => (
            <tr key={s} className="border-t border-line">
              <td className="px-2">{t(...PD_NAMES[s])}</td>
              {M[i].map((x, j) => (
                <td key={j} className="px-2 text-right">
                  {f3(x)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
