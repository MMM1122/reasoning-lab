"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider, Toggle } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { GRADIENT_ALPHA, GRADIENT_BIN, GRADIENT_MEANS, GRADIENT_METHODS, GRADIENT_RUNS, GRADIENT_SD, GRADIENT_STEPS, runGradientBandit, softmax, type GradientMethod } from "@/lib/algorithms/gradientBandit";

/** Share of runs on the best arm per bin of 50 steps, for shifts 0 and 4; recomputed by a unit test. */
export const GRADIENT_RECORDED: Record<0 | 4, Record<GradientMethod, number[]>> = {
  0: {
    gradBaseline: [0.316, 0.487, 0.639, 0.752, 0.846, 0.882, 0.912, 0.932, 0.942, 0.943, 0.952, 0.963, 0.967, 0.971, 0.971, 0.971, 0.977, 0.977, 0.979, 0.983],
    gradNoBaseline: [0.314, 0.481, 0.628, 0.733, 0.818, 0.859, 0.899, 0.917, 0.936, 0.939, 0.944, 0.96, 0.963, 0.971, 0.971, 0.972, 0.975, 0.978, 0.978, 0.983],
    epsilon: [0.396, 0.589, 0.723, 0.765, 0.829, 0.852, 0.871, 0.875, 0.892, 0.894, 0.897, 0.901, 0.894, 0.9, 0.903, 0.893, 0.903, 0.907, 0.906, 0.922],
    ucb: [0.462, 0.604, 0.67, 0.708, 0.766, 0.796, 0.839, 0.817, 0.858, 0.853, 0.878, 0.878, 0.885, 0.884, 0.917, 0.924, 0.929, 0.917, 0.944, 0.923],
  },
  4: {
    gradBaseline: [0.318, 0.454, 0.626, 0.752, 0.824, 0.853, 0.901, 0.925, 0.938, 0.95, 0.95, 0.961, 0.966, 0.974, 0.972, 0.976, 0.978, 0.976, 0.98, 0.984],
    gradNoBaseline: [0.297, 0.325, 0.361, 0.375, 0.39, 0.392, 0.41, 0.434, 0.433, 0.439, 0.442, 0.454, 0.457, 0.462, 0.464, 0.475, 0.48, 0.475, 0.469, 0.473],
    epsilon: [0.312, 0.613, 0.753, 0.799, 0.817, 0.828, 0.851, 0.864, 0.88, 0.88, 0.884, 0.895, 0.903, 0.912, 0.923, 0.928, 0.911, 0.92, 0.928, 0.927],
    ucb: [0.456, 0.634, 0.667, 0.729, 0.776, 0.78, 0.811, 0.848, 0.864, 0.885, 0.857, 0.862, 0.863, 0.902, 0.898, 0.931, 0.916, 0.925, 0.93, 0.928],
  },
};

const pct = (x: number) => `${Math.round(x * 100)}%`;
const f2 = (x: number) => x.toFixed(2);
const f3 = (x: number) => x.toFixed(3);
const last = (xs: number[]) => xs[xs.length - 1];

function useMethodName() {
  const { t } = useT();
  return (m: GradientMethod) =>
    m === "gradBaseline" ? t("gradient, with baseline", "梯度，有基线") : m === "gradNoBaseline" ? t("gradient, no baseline", "梯度，无基线") : m === "epsilon" ? t("ε-greedy (ε = 0.1)", "ε-贪心（ε = 0.1）") : t("UCB (c = 2)", "UCB（c = 2）");
}

/** Policy gradient on the bandit: a softmax policy over preferences, with and without a reward baseline. */
export function GradientBandit() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const r4 = GRADIENT_RECORDED[4];
  const finals = GRADIENT_METHODS.map((m) => last(r4[m]));
  const worst = GRADIENT_METHODS[finals.indexOf(Math.min(...finals))];
  return (
    <div className="space-y-3" data-gradient-lab>
      <h3 className="font-medium">{t("Learning a policy directly: the gradient bandit (REINFORCE)", "直接学习策略：梯度老虎机（REINFORCE）")}</h3>
      <p className="text-sm">
        {t(
          "The methods above estimate each arm's value and then choose from the estimates. A policy-gradient method skips the values: it keeps a preference H for each arm, pulls arms with softmax probabilities π(a) = e^H(a) / Σ e^H, and after each reward R nudges the preferences:",
          "上面的方法先估计每个臂的价值，再根据估计做选择。策略梯度（policy gradient）方法跳过价值：它为每个臂保存一个偏好 H，按 softmax 概率 π(a) = e^H(a) / Σ e^H 拉臂，并在每次得到回报 R 后微调偏好：",
        )}
      </p>
      <p className="font-mono text-sm">H(a) ← H(a) + α(R − b)(1 − π(a)) {t("for the arm pulled;", "对被拉的臂；")} H(x) ← H(x) − α(R − b)π(x) {t("for the others", "对其他臂")}</p>
      <p className="text-sm">
        {t(
          `Averaged over the random choice of arm and reward, these steps follow the gradient of the expected reward with respect to H, which is the REINFORCE idea on a one-step problem. The baseline b here is the average of the rewards received so far (0 before the first). Subtracting any baseline that does not depend on the arm chosen leaves the expected step unchanged; it only changes how noisy each step is. Arms: true means ${GRADIENT_MEANS.join(", ")}, reward noise σ = ${GRADIENT_SD}.`,
          `对随机选到的臂和回报取平均，这些步长沿期望回报关于 H 的梯度方向，这就是一步问题上的 REINFORCE 思想。这里的基线 b 是迄今收到的回报的平均（第一次之前为 0）。减去任何不依赖于所选臂的基线都不改变期望步长，只改变每一步的噪声大小。各臂真实均值 ${GRADIENT_MEANS.join("、")}，回报噪声 σ = ${GRADIENT_SD}。`,
        )}
      </p>
      <GradientRun />
      <Predict
        question={{
          en: "Raise every arm's mean by 4 (the best arm is still the same one). Which method's share of best-arm pulls suffers most?",
          zh: "把每个臂的均值都提高 4（最优臂还是同一个）。哪种方法拉最优臂的比例受影响最大？",
        }}
        options={[
          { en: "None: adding the same amount to every reward changes nothing", zh: "都不受影响：给每个回报加同样的量什么也不改变" },
          { en: "The gradient method without a baseline", zh: "没有基线的梯度方法" },
          { en: "The gradient method with a baseline", zh: "有基线的梯度方法" },
        ]}
        answer={worst === "gradNoBaseline" ? 1 : worst === "gradBaseline" ? 2 : 0}
        explanation={{
          en: `Without a baseline, every reward is now positive, so whichever arm is pulled has its preference raised, good or bad. The policy drifts towards arms it happens to pull early and corrects only slowly: in the last ${GRADIENT_BIN} steps of ${GRADIENT_STEPS.toLocaleString("en-US")} it pulls the best arm ${pct(last(r4.gradNoBaseline))} of the time, against ${pct(last(r4.gradBaseline))} with the baseline (unshifted: ${pct(last(GRADIENT_RECORDED[0].gradNoBaseline))} and ${pct(last(GRADIENT_RECORDED[0].gradBaseline))}). With the baseline, only rewards above the running average raise a preference, so the shift cancels. The expected step is the same either way; the variance is what differs.`,
          zh: `没有基线时，每个回报现在都是正的，所以无论拉到哪个臂，好坏都会提高它的偏好。策略向早期碰巧拉到的臂漂移，纠正很慢：在 ${GRADIENT_STEPS.toLocaleString("en-US")} 步的最后 ${GRADIENT_BIN} 步中，它拉最优臂的比例为 ${pct(last(r4.gradNoBaseline))}，有基线时为 ${pct(last(r4.gradBaseline))}（不平移时分别为 ${pct(last(GRADIENT_RECORDED[0].gradNoBaseline))} 和 ${pct(last(GRADIENT_RECORDED[0].gradBaseline))}）。有基线时，只有高于滑动平均的回报才提高偏好，所以平移被抵消。两种情况下期望步长相同；不同的是方差。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <GradientChart />}
    </div>
  );
}

/** One seeded run: the final preferences and probabilities, pulls per arm and the first updates. */
export function GradientRun({ initialShift = 0, initialBaseline = true }: { initialShift?: 0 | 4; initialBaseline?: boolean }) {
  const { t } = useT();
  const [shift, setShift] = useState<0 | 4>(initialShift);
  const [baseline, setBaseline] = useState(initialBaseline);
  const [alpha, setAlpha] = useState(GRADIENT_ALPHA);
  const [seed, setSeed] = useState(1);
  const means = GRADIENT_MEANS.map((m) => m + shift);
  const best = means.indexOf(Math.max(...means));
  const run = useMemo(() => runGradientBandit({ means: GRADIENT_MEANS.map((m) => m + shift), sd: GRADIENT_SD, steps: GRADIENT_STEPS, alpha, baseline, seed }), [shift, baseline, alpha, seed]);
  const pi = softmax(run.H);
  return (
    <div className="space-y-2 border border-line p-3" data-gradient={`${shift}|${baseline ? "b" : "nob"}|${alpha}|${seed}|${f3(pi[best])}|${run.N[best]}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("shift every mean by", "所有均值平移")}</span>
          <select className={selectClass} value={shift} onChange={(e) => setShift(Number(e.target.value) as 0 | 4)}>
            <option value={0}>0</option>
            <option value={4}>+4</option>
          </select>
        </label>
        <Toggle label={t("baseline (average reward so far)", "基线（迄今平均回报）")} checked={baseline} onChange={setBaseline} />
        <div className="w-36">
          <Slider label={t("step size α", "步长 α")} value={alpha} min={0.05} max={0.5} step={0.05} onChange={(v) => setAlpha(Number(v.toFixed(2)))} format={f2} />
        </div>
        <div className="w-36">
          <Slider label={t("seed", "种子")} value={seed} min={1} max={30} onChange={setSeed} />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-max font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-4 font-normal">{t("arm", "臂")}</th>
              <th className="pr-4 font-normal">{t("true mean", "真实均值")}</th>
              <th className="pr-4 font-normal">{t("preference H", "偏好 H")}</th>
              <th className="pr-4 font-normal">π</th>
              <th className="pr-4 font-normal">{t("pulls", "拉动次数")}</th>
            </tr>
          </thead>
          <tbody>
            {means.map((m, i) => (
              <tr key={i} className={`border-t border-line ${i === best ? "text-accent" : ""}`}>
                <td className="pr-4">{i + 1}</td>
                <td className="pr-4">{f2(m)}</td>
                <td className="pr-4">{f2(run.H[i])}</td>
                <td className="pr-4">
                  <span className="mr-2 inline-block h-2 bg-[var(--series-1)] align-middle" style={{ width: `${Math.round(pi[i] * 60)}px` }} />
                  {f3(pi[i])}
                </td>
                <td className="pr-4">{run.N[i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          `After ${GRADIENT_STEPS.toLocaleString("en-US")} steps the policy pulls the best arm (arm ${best + 1}) with probability ${f3(pi[best])}; it was pulled ${run.N[best]} times in all.`,
          `${GRADIENT_STEPS.toLocaleString("en-US")} 步之后，策略以概率 ${f3(pi[best])} 拉最优臂（臂 ${best + 1}）；它总共被拉了 ${run.N[best]} 次。`,
        )}
      </p>
      <div className="space-y-0.5 font-mono text-xs">
        <p className="text-muted">{t("first updates: arm, reward R, baseline b, then the pulled arm's new preference", "前几次更新：臂、回报 R、基线 b，以及被拉臂的新偏好")}</p>
        <ol className="list-inside list-decimal">
          {run.steps.slice(0, 5).map((s, k) => (
            <li key={k}>
              {t("arm", "臂")} {s.action + 1}, R = {f2(s.reward)}, b = {f2(s.baseline)}, H = {f3(s.H[s.action])}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** Share of runs pulling the best arm over time for the four methods, unshifted or shifted by 4. */
export function GradientChart({ initialShift = 4 }: { initialShift?: 0 | 4 }) {
  const { t } = useT();
  const name = useMethodName();
  const [shift, setShift] = useState<0 | 4>(initialShift);
  const rec = GRADIENT_RECORDED[shift];
  const data = rec.gradBaseline.map((_, i) => ({ step: (i + 1) * GRADIENT_BIN, ...Object.fromEntries(GRADIENT_METHODS.map((m) => [m, Math.round(rec[m][i] * 1000) / 10])) }));
  const colours = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)"];
  return (
    <figure className="space-y-1" data-gradient-chart={`${shift}|${GRADIENT_METHODS.map((m) => last(rec[m])).join(",")}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("chart: shift every mean by", "图表：所有均值平移")}</span>
          <select className={selectClass} value={shift} onChange={(e) => setShift(Number(e.target.value) as 0 | 4)}>
            <option value={0}>0</option>
            <option value={4}>+4</option>
          </select>
        </label>
      </div>
      <figcaption className="font-mono text-[11px] text-muted">{t(`share of ${GRADIENT_RUNS} seeded runs pulling the best arm, per ${GRADIENT_BIN} steps`, `${GRADIENT_RUNS} 次带种子运行中拉最优臂的比例，每 ${GRADIENT_BIN} 步`)}</figcaption>
      <div className="h-56 border border-line bg-surface/50 p-2">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Best-arm pulls over time", "最优臂拉动比例随时间变化")} desc={t(`For each block of ${GRADIENT_BIN} steps up to ${GRADIENT_STEPS.toLocaleString("en-US")}, the percentage of ${GRADIENT_RUNS} seeded runs that pulled the best arm, for the gradient bandit with and without a baseline, ε-greedy and UCB, with every arm's mean shifted by ${shift}.` + CHART_KEYS.en, `对截至 ${GRADIENT_STEPS.toLocaleString("en-US")} 步的每 ${GRADIENT_BIN} 步，${GRADIENT_RUNS} 次带种子运行中拉最优臂的百分比：有基线与无基线的梯度老虎机、ε-贪心和 UCB，所有臂均值平移 ${shift}。` + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="step" type="number" domain={[0, GRADIENT_STEPS]} ticks={[0, 250, 500, 750, 1000]} stroke="var(--muted)" fontSize={11} label={{ value: t("step", "步"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} unit="%" stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} itemSorter={null} />
            {GRADIENT_METHODS.map((m, i) => (
              <Line key={m} type="linear" dataKey={m} name={name(m)} stroke={colours[i]} strokeWidth={2} dot={false} strokeDasharray={m === "gradNoBaseline" ? "5 3" : undefined} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm">
        {t(
          `In the last ${GRADIENT_BIN} steps: ${GRADIENT_METHODS.map((m) => `${name(m)} ${pct(last(rec[m]))}`).join(", ")}. Unshifted, the average reward is near 0.5, so the baseline makes little difference; shifted by 4 it is what keeps the gradient method working. ε-greedy levels off because it keeps exploring 10% of the time, while the softmax policy can concentrate almost all its probability on one arm. Policy-gradient methods matter most where values are hard to represent but a parametrised policy is easy, and the same baseline trick reduces their variance there too.`,
          `最后 ${GRADIENT_BIN} 步：${GRADIENT_METHODS.map((m) => `${name(m)} ${pct(last(rec[m]))}`).join("，")}。不平移时平均回报接近 0.5，所以基线影响不大；平移 4 之后，正是基线让梯度方法继续有效。ε-贪心趋于平稳，因为它始终有 10% 的时间在探索，而 softmax 策略可以把几乎全部概率集中到一个臂上。当价值难以表示而参数化策略容易表示时，策略梯度方法最重要，同样的基线技巧在那里也能降低方差。`,
        )}
      </p>
    </figure>
  );
}
