"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { CORRIDOR, LOCALIZE_SEEDS, LOCALIZE_STEPS, localizeAccuracy, localizeRun, mostLikely, P_EXACT, P_HIT, P_OVER, P_UNDER, SENSOR_LEVELS, senseUpdate, uniformBelief, type LocalizeStep } from "@/lib/algorithms/localize";

const SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)"];
const RUN_SEEDS = [1, 2, 3, 4, 5];

/** A belief state in action: a histogram filter localising a robot in a corridor with doors. */
export function Localization() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const [seed, setSeed] = useState(1);
  const [step, setStep] = useState(1);
  const run = useMemo(() => localizeRun(seed), [seed]);
  const first = senseUpdate(uniformBelief(CORRIDOR.length), CORRIDOR, "D");
  const doors = [...CORRIDOR].filter((c) => c === "D").length;
  return (
    <div className="space-y-3 border-t border-line pt-4" data-localize>
      <h3 className="font-medium">{t("Not knowing where you are: a belief state", "不知道自己在哪里：信念状态（belief state）")}</h3>
      <p className="text-sm">
        {t(
          `A partially observable environment forces a model-based agent to keep an internal state. Here a robot moves along a ring-shaped corridor of ${CORRIDOR.length} cells with ${doors} doors, but cannot see which cell it is in. Its internal state is a belief: one probability per cell. Each step it reads a sensor that says "door" or "wall" and is right with probability ${P_HIT}, and it updates by Bayes' rule, b′(s) ∝ P(reading | s) · b(s). Then it tries to move one cell to the right: it gets there with probability ${P_EXACT}, stays put with ${P_UNDER} and slips two cells with ${P_OVER}, so the belief is shifted and blurred, b′(s) = Σ P(s | s₀) · b(s₀). This is a histogram filter, the same filtering as the Bayesian Lab's hidden Markov model with the cells as hidden states.`,
          `部分可观测的环境迫使基于模型的智能体保留内部状态。这里一个机器人沿着一条有 ${CORRIDOR.length} 个格子、${doors} 扇门的环形走廊移动，但看不到自己在哪一格。它的内部状态是一个信念：每格一个概率。每一步它读取一个传感器，读数为“门”或“墙”，正确的概率为 ${P_HIT}，并按贝叶斯规则更新，b′(s) ∝ P(读数 | s) · b(s)。然后它尝试向右移动一格：以 ${P_EXACT} 的概率到达，以 ${P_UNDER} 的概率原地不动，以 ${P_OVER} 的概率滑过两格，因此信念被平移并变模糊，b′(s) = Σ P(s | s₀) · b(s₀)。这就是直方图滤波（histogram filter），与贝叶斯实验室中的隐马尔可夫模型滤波相同，只是把格子当作隐藏状态。`,
        )}
      </p>
      <Predict
        question={{
          en: `The robot starts with the same belief in all ${CORRIDOR.length} cells. Its first reading says "door" (right with probability ${P_HIT}). What is its belief now in one particular door cell?`,
          zh: `机器人一开始对 ${CORRIDOR.length} 个格子的信念都相同。它的第一个读数是“门”（正确概率 ${P_HIT}）。现在它对某一个特定的门格的信念是多少？`,
        }}
        options={[
          { en: `1/${doors} ≈ ${(1 / doors).toFixed(3)}: it must be at one of the doors`, zh: `1/${doors} ≈ ${(1 / doors).toFixed(3)}：它一定在某扇门前` },
          { en: `about ${first[CORRIDOR.indexOf("D")].toFixed(3)}`, zh: `约 ${first[CORRIDOR.indexOf("D")].toFixed(3)}` },
          { en: `${P_HIT}: the sensor's accuracy`, zh: `${P_HIT}：传感器的准确率` },
        ]}
        answer={1}
        explanation={{
          en: `About ${first[CORRIDOR.indexOf("D")].toFixed(3)}. Each door cell gets weight ${P_HIT} × 1/${CORRIDOR.length} and each wall cell ${(1 - P_HIT).toFixed(1)} × 1/${CORRIDOR.length}; normalising divides by (${doors} × ${P_HIT} + ${CORRIDOR.length - doors} × ${(1 - P_HIT).toFixed(1)}) / ${CORRIDOR.length}, so a door gets ${P_HIT} / ${(doors * P_HIT + (CORRIDOR.length - doors) * (1 - P_HIT)).toFixed(1)} ≈ ${first[CORRIDOR.indexOf("D")].toFixed(3)}. There are many walls, so a wrong reading next to one of them is quite likely: together the walls keep ${(1 - doors * first[CORRIDOR.indexOf("D")]).toFixed(3)} of the belief.`,
          zh: `约 ${first[CORRIDOR.indexOf("D")].toFixed(3)}。每个门格的权重为 ${P_HIT} × 1/${CORRIDOR.length}，每个墙格为 ${(1 - P_HIT).toFixed(1)} × 1/${CORRIDOR.length}；归一化时除以 (${doors} × ${P_HIT} + ${CORRIDOR.length - doors} × ${(1 - P_HIT).toFixed(1)}) / ${CORRIDOR.length}，所以一个门格得到 ${P_HIT} / ${(doors * P_HIT + (CORRIDOR.length - doors) * (1 - P_HIT)).toFixed(1)} ≈ ${first[CORRIDOR.indexOf("D")].toFixed(3)}。墙很多，所以在某面墙旁读错的可能性不小：所有墙格加起来仍保留 ${(1 - doors * first[CORRIDOR.indexOf("D")]).toFixed(3)} 的信念。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <label className="flex flex-col gap-0.5 font-mono text-xs text-muted">
              {t("Run (seed)", "运行（种子）")}
              <select className={selectClass} value={seed} onChange={(e) => setSeed(Number(e.target.value))}>
                {RUN_SEEDS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <div className="w-56">
              <Slider label={t("step t", "步数 t")} value={step} min={1} max={LOCALIZE_STEPS} onChange={setStep} />
            </div>
          </div>
          <BeliefView step={run[step - 1]} />
          <AccuracyChart />
        </>
      )}
    </div>
  );
}

/** The belief after the reading and after the move at one step, with the doors and the robot's true cell marked. */
export function BeliefView({ step }: { step: LocalizeStep }) {
  const { t } = useT();
  const n = CORRIDOR.length;
  const top = mostLikely(step.sensed);
  const best = top[0];
  const peak = Math.max(...step.sensed).toFixed(2);
  const bars = (b: number[], label: string, mark: number | null, key: string) => {
    // the bars share a scale whose top is the next multiple of 0.25 above the largest belief, so small beliefs stay visible
    const scaleTop = Math.max(0.25, Math.ceil(Math.max(...b) * 4 - 1e-9) / 4);
    return (
    <div className="space-y-1">
      <p className="font-mono text-[11px] text-muted">
        {label} · {t(`bar height 0 to ${scaleTop}`, `柱高 0 到 ${scaleTop}`)}
      </p>
      <svg viewBox={`0 0 ${n * 10} 46`} className="w-full max-w-md" role="img" aria-label={label + ": " + b.map((p) => p.toFixed(2)).join(", ")} data-localize-bars={key}>
        {b.map((p, i) => (
          <g key={i}>
            <rect x={i * 10 + 1} y={36 - (p / scaleTop) * 34} width={8} height={Math.max(0.3, (p / scaleTop) * 34)} fill={top.includes(i) && key === "sensed" ? "var(--solution)" : "var(--accent-2)"} />
            <text x={i * 10 + 5} y={44} fontSize={4.5} textAnchor="middle" fill={CORRIDOR[i] === "D" ? "var(--warning)" : "var(--muted)"} fontFamily="var(--font-mono)">
              {CORRIDOR[i] === "D" ? "D" : "·"}
            </text>
            {mark === i && <polygon points={`${i * 10 + 5},38.5 ${i * 10 + 3},41 ${i * 10 + 7},41`} fill="var(--text)" />}
          </g>
        ))}
      </svg>
    </div>
    );
  };
  const correct = (CORRIDOR[step.truth] === "D") === (step.z === "D");
  return (
    <div className="space-y-2" data-localize-step={`${step.t}|${step.truth}|${step.z}|${top.map((c) => c + 1).join("+")}|${peak}`}>
      <p className="text-sm">
        {t(
          `Step ${step.t}: the robot is really in cell ${step.truth + 1} (▲) and reads "${step.z === "D" ? "door" : "wall"}"${correct ? "" : ", which is wrong"}. ${top.length > 1 ? `${top.length} cells tie as most likely (${top.map((c) => c + 1).join(", ")}), each with belief ${peak}${top.includes(step.truth) ? ", the right one among them" : ""}` : `Its most likely cell is ${best + 1}, with belief ${peak}${best === step.truth ? ", the right one" : ""}`}. D marks a door.`,
          `第 ${step.t} 步：机器人实际在第 ${step.truth + 1} 格（▲），读数为“${step.z === "D" ? "门" : "墙"}”${correct ? "" : "，这是错的"}。${top.length > 1 ? `有 ${top.length} 个格子并列最可能（第 ${top.map((c) => c + 1).join("、")} 格），信念都是 ${peak}${top.includes(step.truth) ? "，正确的那格在其中" : ""}` : `它认为最可能的格子是第 ${best + 1} 格，信念为 ${peak}${best === step.truth ? "，正是正确的那格" : ""}`}。D 表示门。`,
        )}
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        {bars(step.sensed, t("belief after the reading", "读数之后的信念"), step.truth, "sensed")}
        {bars(step.moved, t("belief after the move", "移动之后的信念"), null, "moved")}
      </div>
    </div>
  );
}

/** Share of runs whose most likely cell is the true one, step by step, for three sensor accuracies. */
export function AccuracyChart() {
  const { t } = useT();
  const curves = useMemo(() => SENSOR_LEVELS.map((p) => localizeAccuracy(p)), []);
  const data = Array.from({ length: LOCALIZE_STEPS }, (_, i) => Object.fromEntries([["t", i + 1], ...SENSOR_LEVELS.map((p, k) => [`p${k}`, Number(curves[k][i].toFixed(3))])]));
  const end = (k: number) => curves[k][LOCALIZE_STEPS - 1];
  return (
    <div className="space-y-2">
      <div className="h-56 border border-line bg-surface/50 p-2" data-localize-accuracy={curves.map((c) => c[LOCALIZE_STEPS - 1].toFixed(3)).join("|")}>
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("How often the most likely cell is the true one", "最可能的格子就是真实格子的频率")} desc={t(`For each step, how often guessing the most likely cell after the reading finds the robot's true cell, averaged over ${LOCALIZE_SEEDS} seeded runs (a tie among k cells counts 1/k), one line per sensor accuracy.` + CHART_KEYS.en, `每一步，猜读数之后最可能的格子能猜中机器人真实格子的频率，在 ${LOCALIZE_SEEDS} 次带种子的运行上取平均（k 个格子并列时算 1/k），每种传感器准确率一条线。` + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="t" stroke="var(--muted)" fontSize={11} label={{ value: t("step t", "步数 t"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[0, 1]} stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            {SENSOR_LEVELS.map((p, k) => (
              <Line key={p} type="monotone" dataKey={`p${k}`} name={t(`sensor right ${p * 100}%`, `传感器正确率 ${p * 100}%`)} stroke={SERIES[k]} strokeWidth={2} dot={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm">
        {t(
          `After ${LOCALIZE_STEPS} steps a guess of the most likely cell is right in ${(end(0) * 100).toFixed(1)}%, ${(end(1) * 100).toFixed(1)}% and ${(end(2) * 100).toFixed(1)}% of runs for the three sensors (a blind guess is right 1 time in ${CORRIDOR.length}). The doors' spacing (3, 5 and 4 cells) is what lets the belief lock on; the motion slips keep blurring it, so even a good sensor never makes the robot certain.`,
          `${LOCALIZE_STEPS} 步之后，三种传感器下猜最可能的格子猜中的运行分别占 ${(end(0) * 100).toFixed(1)}%、${(end(1) * 100).toFixed(1)}% 和 ${(end(2) * 100).toFixed(1)}%（盲猜的正确率为 ${CORRIDOR.length} 分之一）。门的间距（3、5 和 4 格）让信念能够锁定；移动中的打滑不断使它变模糊，所以即使传感器很好，机器人也永远不会完全确定。`,
        )}
      </p>
    </div>
  );
}
