"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { ARROW, finiteHorizon, MDP_PRESETS, presetMDP, type GridMDP, type HorizonStep, type Policy } from "@/lib/algorithms/mdp";
import { PRESET_NAMES } from "./MDPLab";

type PresetId = keyof typeof MDP_PRESETS;
const H = 30;
/** The cell two to the right of S in the short-vs-long preset: S (reward 1) is 2 moves west, L (reward 10) 6 moves east. */
export const PROBE_CELL: [number, number] = [0, 2];

/** Finite-horizon planning: the best action depends on how many steps are left. */
export function FiniteHorizon() {
  const { t, tb } = useT();
  const [preset, setPreset] = useState<PresetId>("shortVsLong");
  const [k, setK] = useState(5);
  const [revealed, setRevealed] = useState(false);
  const svl = useMemo(() => finiteHorizon(presetMDP("shortVsLong"), 8), []);
  const at5 = svl.steps[4].policy[PROBE_CELL[0]][PROBE_CELL[1]];
  const m = useMemo(() => presetMDP(preset), [preset]);
  const fh = useMemo(() => finiteHorizon(m, H), [m]);
  return (
    <div className="space-y-3 border-t border-line pt-4" data-horizon>
      <h3 className="font-medium">{t("With k steps left: finite-horizon planning", "还剩 k 步：有限时域规划")}</h3>
      <p className="text-sm">
        {t(
          "Value iteration's k-th iterate V_k has a meaning of its own: it is the best expected return when exactly k more transitions are allowed, starting from V_0 = 0. So the best action with k steps left is greedy on V_{k−1}. When time is short, a distant reward is out of reach and the agent settles for a nearer one; the policy then depends on the time left as well as the state, and only for large k does it match the infinite-horizon policy. Rewards are collected on entering a cell, discounted by the preset's γ, and terminal cells end the episode.",
          "价值迭代的第 k 次迭代 V_k 本身就有含义：它是从 V_0 = 0 出发、恰好还允许 k 次转移时的最优期望回报。所以还剩 k 步时的最优动作对 V_{k−1} 取贪心。时间不多时，远处的奖励够不着，智能体只好选近处的；于是策略不仅取决于状态，也取决于剩余时间，只有 k 足够大时才与无限时域的策略一致。奖励在进入格子时获得，按预设的 γ 折扣，终止格子结束这一幕。",
        )}
      </p>
      <Predict
        question={{
          en: "Short-term vs long-term rewards preset (moves are deterministic, γ = 0.9). The agent stands in the top row, two cells east of S (reward 1). L (reward 10) is six moves further east. With 5 steps left, which way does it go?",
          zh: "短期与长期奖励预设（移动是确定的，γ = 0.9）。智能体站在最上面一行、S（奖励 1）以东两格处。L（奖励 10）在东边六步之外。还剩 5 步时它往哪走？",
        }}
        options={[
          { en: "West, to the small reward", zh: "向西，去小奖励" },
          { en: "East, towards the big reward", zh: "向东，去大奖励" },
        ]}
        answer={at5 === "W" ? 0 : 1}
        explanation={{
          en: "West. L needs six moves, so with five left it cannot be reached and is worth nothing; S is worth 0.9 × 1 = 0.9 two moves away. With six or more steps left the agent turns east, since 0.9⁵ × 10 ≈ 5.9 beats 0.9. The infinite-horizon policy always goes east here; with a deadline it does not.",
          zh: "向西。L 需要六步，还剩五步时够不着，价值为零；S 在两步之外，价值 0.9 × 1 = 0.9。还剩六步或更多时智能体转向东，因为 0.9⁵ × 10 ≈ 5.9 大于 0.9。无限时域的策略在这里总是向东；有截止时间时就不是了。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <label className="flex flex-col gap-0.5 font-mono text-xs text-muted">
              {t("Preset", "预设")}
              <select className={selectClass} value={preset} onChange={(e) => setPreset(e.target.value as PresetId)}>
                {Object.keys(MDP_PRESETS).map((p) => (
                  <option key={p} value={p}>
                    {tb(PRESET_NAMES[p])}
                  </option>
                ))}
              </select>
            </label>
            <div className="w-56">
              <Slider label={t("steps left k", "剩余步数 k")} value={k} min={1} max={H} onChange={setK} />
            </div>
          </div>
          <HorizonGrid m={m} step={fh.steps[k - 1]} infinite={fh.infinite} />
          <HorizonChart steps={fh.steps} settledAt={fh.settledAt} />
        </>
      )}
    </div>
  );
}

/** The values V_k and the best actions with k steps left; cells whose action is not the infinite-horizon one are outlined. */
export function HorizonGrid({ m, step, infinite }: { m: GridMDP; step: HorizonStep; infinite: Policy }) {
  const { t } = useT();
  return (
    <div className="space-y-1">
      <div className="overflow-x-auto">
        <div className="inline-grid gap-px bg-line p-px font-mono text-[11px]" style={{ gridTemplateColumns: `repeat(${m.cols}, 3.4rem)` }} data-horizon-grid={step.policy.map((row) => row.map((a) => a ?? ".").join("")).join("/")}>
          {m.cells.flatMap((row, r) =>
            row.map((cell, c) => {
              const a = step.policy[r][c];
              const off = !cell.wall && !cell.terminal && infinite[r][c] && a !== infinite[r][c];
              return (
                <div key={`${r},${c}`} className={`flex h-10 flex-col items-center justify-center ${cell.wall ? "bg-fg/60" : cell.terminal ? "bg-surface-2" : "bg-surface"} ${off ? "outline outline-2 -outline-offset-2 outline-[var(--warning)]" : ""}`}>
                  {cell.wall ? null : cell.terminal ? (
                    <span>{cell.reward > 0 ? `+${cell.reward}` : cell.reward}</span>
                  ) : (
                    <>
                      <span className="text-sm leading-none">{a ? ARROW[a] : "·"}</span>
                      <span className="text-muted">{step.V[r][c].toFixed(2)}</span>
                    </>
                  )}
                </div>
              );
            }),
          )}
        </div>
      </div>
      <p className="text-sm">
        {t(
          `With ${step.k} step${step.k === 1 ? "" : "s"} left: arrows are the best actions (· where every action is equally good because nothing within reach matters), numbers are V_${step.k}, terminal cells show their reward. ${step.differ} state${step.differ === 1 ? "" : "s"} (outlined) act differently from the infinite-horizon policy.`,
          `还剩 ${step.k} 步：箭头是最优动作（· 表示所有动作一样好，因为可及范围内没有影响结果的东西），数字是 V_${step.k}，终止格子显示其奖励。有 ${step.differ} 个状态（带框）的动作与无限时域策略不同。`,
        )}
      </p>
    </div>
  );
}

/** How many states act differently from the infinite-horizon policy, for each number of steps left. */
export function HorizonChart({ steps, settledAt }: { steps: HorizonStep[]; settledAt: number | null }) {
  const { t } = useT();
  const data = steps.map((s) => ({ k: s.k, differ: s.differ }));
  return (
    <div className="space-y-2">
      <div className="h-48 border border-line bg-surface/50 p-2" data-horizon-differ={steps.map((s) => s.differ).join(",")} data-horizon-settled={settledAt ?? "none"}>
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("States acting differently from the infinite-horizon policy", "与无限时域策略动作不同的状态数")} desc={t(`For 1 to ${steps.length} steps left, the number of states whose best action is not the infinite-horizon one.` + CHART_KEYS.en, `剩余 1 到 ${steps.length} 步时，最优动作与无限时域不同的状态数。` + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="k" stroke="var(--muted)" fontSize={11} label={{ value: t("steps left k", "剩余步数 k"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis allowDecimals={false} stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} />
            <Line type="stepAfter" dataKey="differ" name={t("states acting differently", "动作不同的状态数")} stroke="var(--series-1)" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm">
        {settledAt
          ? t(
              `From ${settledAt} steps left on, every state acts as it would with no deadline. The count need not fall steadily: a longer horizon can bring a new reward into reach for one state and change its plan before it settles.`,
              `从剩余 ${settledAt} 步起，每个状态的动作都与没有截止时间时相同。这个数目不一定稳定下降：更长的时域可能让某个状态够得着新的奖励，在稳定之前改变它的计划。`,
            )
          : t(`Within ${steps.length} steps the policy has not yet settled on the infinite-horizon one.`, `在 ${steps.length} 步之内，策略还没有稳定到无限时域策略。`)}
      </p>
    </div>
  );
}
