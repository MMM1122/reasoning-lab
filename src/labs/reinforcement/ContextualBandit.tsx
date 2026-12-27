"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { CB_HORIZONS, CB_SEED, CB_SEEDS, CONTEXT_LEARNERS, features, LINUCB_ALPHA, means, runContextual, type ContextLearner, type RewardModel } from "@/lib/algorithms/linucb";

/** Mean cumulative regret at 200, 1,000 and 5,000 steps over 20 seeds; recomputed by a unit test. */
export const CB_RECORDED: Record<RewardModel, Record<ContextLearner, number[]>> = {
  linear: { linucb: [14.4, 25.1, 32.2], ucb: [39.3, 194.3, 949.6], perContext: [31.5, 116.2, 349.7] },
  xor: { linucb: [41.6, 158.2, 671.5], ucb: [49.8, 249.6, 1246.9], perContext: [38.9, 141.7, 392] },
};

const STEPS_SHOWN = 200;
const CURVE_T = 1000;
const COLOR: Record<ContextLearner, string> = { linucb: "var(--series-1)", ucb: "var(--series-2)", perContext: "var(--series-3)" };
const DASH: Partial<Record<ContextLearner, string>> = { ucb: "5 3", perContext: "2 3" };
const f3 = (x: number) => (Number.isFinite(x) ? x.toFixed(3) : "∞");

/** Step through LinUCB's choices and compare its regret with the two UCB baselines on one seeded run. */
export function ContextualExplorer({ initialModel = "linear" as RewardModel }: { initialModel?: RewardModel }) {
  const { t } = useT();
  const [model, setModel] = useState<RewardModel>(initialModel);
  const [run, setRun] = useState(0);
  const [step, setStep] = useState(1);
  const seed = CB_SEED + run + 1;
  const runs = useMemo(() => Object.fromEntries(CONTEXT_LEARNERS.map((l) => [l, runContextual(l, model, CURVE_T, seed, LINUCB_ALPHA, l === "linucb" ? STEPS_SHOWN : 0)])) as Record<ContextLearner, ReturnType<typeof runContextual>>, [model, seed]);
  const cur = runs.linucb.steps[step - 1];
  const x = features(cur.ctx);
  const mu = means(model, cur.ctx);
  const name: Record<ContextLearner, string> = { linucb: t("LinUCB", "LinUCB"), ucb: t("UCB ignoring the context", "忽略情境的 UCB"), perContext: t("one UCB per context", "每个情境一个 UCB") };
  const modelName: Record<RewardModel, string> = { linear: t("linear: arm 1 pays when u₁ = 1, arm 2 when u₂ = 1", "线性：u₁ = 1 时臂 1 收益高，u₂ = 1 时臂 2 收益高"), xor: t("XOR: arm 1 pays when u₁ ≠ u₂, arm 2 when u₁ = u₂", "异或（XOR）：u₁ ≠ u₂ 时臂 1 收益高，u₁ = u₂ 时臂 2 收益高") };
  const data = Array.from({ length: CURVE_T / 50 }, (_, k) => {
    const i = 50 * (k + 1) - 1;
    return { t: i + 1, linucb: Number(runs.linucb.cumRegret[i].toFixed(2)), ucb: Number(runs.ucb.cumRegret[i].toFixed(2)), perContext: Number(runs.perContext.cumRegret[i].toFixed(2)) };
  });
  const sumRegret = runs.linucb.steps.slice(0, step).reduce((a, s) => a + s.regret, 0);
  return (
    <div className="space-y-3 border border-line p-3" data-cb={`${model}|${seed}|${step}|${cur.ctx}|${cur.scores.map((s) => f3(s.score)).join(",")}|${cur.arm}|${cur.reward}|${CONTEXT_LEARNERS.map((l) => runs[l].cumRegret[CURVE_T - 1].toFixed(1)).join(",")}`}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("reward model", "奖励模型")}</span>
          <select className={`${selectClass} max-w-full`} value={model} onChange={(e) => setModel(e.target.value as RewardModel)}>
            {(["linear", "xor"] as RewardModel[]).map((m) => (
              <option key={m} value={m}>
                {modelName[m]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("seeded run", "带种子的运行")}</span>
          <select className={selectClass} value={run} onChange={(e) => setRun(Number(e.target.value))}>
            {Array.from({ length: CB_SEEDS }, (_, k) => (
              <option key={k} value={k}>
                {t(`run ${k + 1} (seed ${CB_SEED + k + 1})`, `第 ${k + 1} 次（种子 ${CB_SEED + k + 1}）`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="max-w-sm">
        <Slider label={t("LinUCB step t", "LinUCB 第 t 步")} value={step} min={1} max={STEPS_SHOWN} onChange={setStep} format={(v) => `${v} / ${STEPS_SHOWN}`} />
      </div>
      <p className="font-mono text-xs">
        {t(`context: x = (${x.join(", ")})`, `情境：x = (${x.join(", ")})`)}
        <span className="text-muted">{t("  (constant 1, then u₁ … u₄)", "  （常数 1，然后是 u₁ … u₄）")}</span>
      </p>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("LinUCB scores at this step", "此步的 LinUCB 分数")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="whitespace-nowrap text-left text-muted">
              <th className="pr-3 font-normal">{t("arm", "臂")}</th>
              <th className="pr-3 font-normal">{t("estimate θᵀx", "估计 θᵀx")}</th>
              <th className="pr-3 font-normal">{t("bonus α√(xᵀA⁻¹x)", "奖励项 α√(xᵀA⁻¹x)")}</th>
              <th className="pr-3 font-normal">{t("score", "分数")}</th>
              <th className="font-normal">{t("true mean (hidden from the learner)", "真实均值（学习者看不到）")}</th>
            </tr>
          </thead>
          <tbody>
            {cur.scores.map((s, a) => (
              <tr key={a} className={`whitespace-nowrap border-t border-line ${a === cur.arm ? "text-accent" : ""}`}>
                <td className="pr-3">
                  {a + 1}
                  {a === cur.arm ? t(" ← played", " ← 选中") : ""}
                </td>
                <td className="pr-3">{f3(s.estimate)}</td>
                <td className="pr-3">{f3(s.bonus)}</td>
                <td className="pr-3">{f3(s.score)}</td>
                <td>{mu[a].toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          `Step ${step}: LinUCB plays arm ${cur.arm + 1} and receives ${cur.reward}. ${cur.regret > 0 ? `The best arm here had mean ${Math.max(...mu).toFixed(2)}, so this step costs ${cur.regret.toFixed(2)} in expected regret.` : "It is the best arm for this context."} Regret so far: ${sumRegret.toFixed(2)}. Each play of an arm shrinks that arm's bonus for similar contexts, because the context's direction in A⁻¹ gets smaller.`,
          `第 ${step} 步：LinUCB 选臂 ${cur.arm + 1}，得到 ${cur.reward}。${cur.regret > 0 ? `此处最好的臂均值为 ${Math.max(...mu).toFixed(2)}，所以这一步的期望遗憾为 ${cur.regret.toFixed(2)}。` : "它是这个情境下最好的臂。"}到目前为止的遗憾：${sumRegret.toFixed(2)}。每次选一个臂都会缩小该臂在相似情境下的奖励项，因为情境方向在 A⁻¹ 中变小了。`,
        )}
      </p>
      <div className="h-60 w-full">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 14, left: 4 }} title={t("Cumulative regret on this run", "本次运行的累计遗憾")} desc={t("Cumulative expected regret of LinUCB, context-blind UCB and one UCB per context over 1,000 steps of the same seeded run." + CHART_KEYS.en, "同一带种子运行的 1,000 步中，LinUCB、忽略情境的 UCB 和每个情境一个 UCB 的累计期望遗憾。" + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
            <XAxis dataKey="t" type="number" domain={[0, CURVE_T]} stroke="var(--muted)" fontSize={11} label={{ value: t("step", "步"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis stroke="var(--muted)" fontSize={11} label={{ value: t("cumulative regret", "累计遗憾"), angle: -90, position: "insideLeft", fill: "var(--muted)", fontSize: 11, dy: 50 }} />
            <Tooltip {...tooltipStyle} labelFormatter={(l) => t(`step ${l}`, `第 ${l} 步`)} />
            <Legend verticalAlign="top" itemSorter={null} wrapperStyle={{ fontSize: 11, paddingBottom: 6 }} formatter={(value) => <span style={{ color: "var(--text)" }}>{value}</span>} />
            {CONTEXT_LEARNERS.map((l) => (
              <Line key={l} dataKey={l} name={name[l]} stroke={COLOR[l]} strokeWidth={2} strokeDasharray={DASH[l]} dot={false} isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `each step a context is drawn uniformly from the 16 settings of u₁ … u₄; all three learners see the same contexts and the same reward coins; α = ${LINUCB_ALPHA}; UCB bonus √(2 ln t / n), with t counted per context for the per-context learner; regret is expected regret, the best arm's mean minus the played arm's`,
          `每步从 u₁ … u₄ 的 16 种取值中均匀抽取一个情境；三个学习者看到相同的情境和相同的奖励硬币；α = ${LINUCB_ALPHA}；UCB 奖励项 √(2 ln t / n)，每情境学习者按情境计 t；遗憾为期望遗憾，即最好臂的均值减去所选臂的均值`,
        )}
      </p>
    </div>
  );
}

/** Regret of the three learners at several horizons. */
export function ContextualTable() {
  const { t } = useT();
  const name: Record<ContextLearner, string> = { linucb: t("LinUCB", "LinUCB"), ucb: t("UCB ignoring the context", "忽略情境的 UCB"), perContext: t("one UCB per context", "每个情境一个 UCB") };
  const L = CB_RECORDED.linear,
    X = CB_RECORDED.xor;
  return (
    <div className="space-y-2" data-cb-table={(["linear", "xor"] as RewardModel[]).map((m) => `${m}:${CONTEXT_LEARNERS.map((l) => CB_RECORDED[m][l][2]).join("/")}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("regret table", "遗憾表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("model", "模型")}</th>
              <th className="min-w-36 pr-3 font-normal">{t("learner", "学习者")}</th>
              {CB_HORIZONS.map((h) => (
                <th key={h} className="pr-3 font-normal">
                  {t(`regret at ${h.toLocaleString("en")}`, `${h.toLocaleString("en")} 步遗憾`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(["linear", "xor"] as RewardModel[]).flatMap((m) =>
              CONTEXT_LEARNERS.map((l) => {
                const best = Math.min(...CONTEXT_LEARNERS.map((k) => CB_RECORDED[m][k][2]));
                return (
                  <tr key={`${m}-${l}`} className="border-t border-line">
                    <td className="pr-3">{m === "linear" ? t("linear", "线性") : t("XOR", "异或（XOR）")}</td>
                    <td className="pr-3">{name[l]}</td>
                    {CB_RECORDED[m][l].map((v, i) => (
                      <td key={i} className={`pr-3 ${i === 2 && v === best ? "text-accent" : ""}`}>
                        {v}
                      </td>
                    ))}
                  </tr>
                );
              }),
            )}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t(`means over ${CB_SEEDS} seeded runs (seeds ${CB_SEED + 1}–${CB_SEED + CB_SEEDS}); the lowest regret at 5,000 steps is highlighted`, `对 ${CB_SEEDS} 次带种子运行取平均（种子 ${CB_SEED + 1}–${CB_SEED + CB_SEEDS}）；5,000 步时遗憾最低的已高亮`)}</p>
      <p className="text-sm">
        {t(
          `When the rewards really are linear in the features, LinUCB shares what it learns across all 16 contexts: five weights per arm instead of sixteen separate means, so its regret has nearly stopped growing by 5,000 steps (${L.linucb[2]}) while one UCB per context is still paying to learn each context separately (${L.perContext[2]}). Ignoring the context is worst by far (${L.ucb[2]}): averaged over contexts the arms look almost alike, so its regret grows in proportion to time. Under XOR no setting of the five weights can represent the rewards, and LinUCB's regret keeps growing at about ${((X.linucb[2] - X.linucb[1]) / 4000).toFixed(2)} per step, while the per-context learner, which assumes nothing about how contexts relate, overtakes it (${X.perContext[2]} against ${X.linucb[2]}). Generalising across contexts is a bet on the model; it pays only when the model fits.`,
          `当奖励确实是特征的线性函数时，LinUCB 在全部 16 个情境之间共享所学：每个臂五个权重，而不是十六个各自的均值，所以到 5,000 步时它的遗憾几乎停止增长（${L.linucb[2]}），而每个情境一个 UCB 仍在为逐个学习各情境付出代价（${L.perContext[2]}）。忽略情境远远最差（${L.ucb[2]}）：对情境平均后各臂看起来几乎一样，所以它的遗憾与时间成正比增长。在异或模型下，五个权重的任何取值都无法表示奖励，LinUCB 的遗憾以每步约 ${((X.linucb[2] - X.linucb[1]) / 4000).toFixed(2)} 的速度持续增长，而不对情境间关系做任何假设的每情境学习者超过了它（${X.perContext[2]} 对 ${X.linucb[2]}）。跨情境泛化是对模型下的赌注；只有模型合适时才有回报。`,
        )}
      </p>
    </div>
  );
}

/** Contextual bandits and LinUCB. */
export function ContextualBandit() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const x = CB_RECORDED.xor;
  const bestXor = CONTEXT_LEARNERS.reduce((b, l) => (x[l][2] < x[b][2] ? l : b), "linucb" as ContextLearner);
  return (
    <div className="space-y-3 border border-line p-3" data-cb-lab>
      <h3 className="font-medium">{t("Contextual bandits: LinUCB uses what it knows about each round", "情境多臂老虎机（contextual bandit）：LinUCB 利用它对每一轮的了解")}</h3>
      <p className="text-sm">
        {t(
          "In a contextual bandit the learner sees a context before choosing, such as features of the user in front of it, and the best arm depends on the context. Keeping a separate bandit for every context works but learns each context from scratch. LinUCB instead assumes each arm's mean reward is linear in a feature vector x, fits the weights θ by ridge regression on the rounds where that arm was played, and adds an upper-confidence bonus that is large in directions of feature space the arm has rarely seen.",
          "在情境多臂老虎机中，学习者在选择之前会看到一个情境，比如面前这位用户的特征，而最好的臂取决于情境。为每个情境单独维护一个老虎机可行，但每个情境都要从头学起。LinUCB 则假设每个臂的平均奖励是特征向量 x 的线性函数，用该臂被选中的那些轮做岭回归（ridge regression）拟合权重 θ，并加上一个置信上界奖励项：在该臂很少见过的特征方向上，这一项很大。",
        )}
      </p>
      <TeX block>{"A_a = I + \\sum_{\\tau:\\,a_\\tau = a} x_\\tau x_\\tau^{\\top},\\quad \\theta_a = A_a^{-1} b_a,\\quad b_a = \\sum_{\\tau:\\,a_\\tau = a} r_\\tau x_\\tau,\\quad \\text{score}_a = \\theta_a^{\\top} x + \\alpha \\sqrt{x^{\\top} A_a^{-1} x}"}</TeX>
      <p className="text-sm">
        {t(
          "A_a starts as the identity (the ridge penalty) and gains x xᵀ each time arm a is played; b_a adds up reward times features; α sets how optimistic the learner is. The square root is proportional to the estimate's standard error in the current context's direction, so it shrinks as similar contexts accumulate.",
          "A_a 从单位矩阵（岭惩罚）开始，臂 a 每被选一次就加上 x xᵀ；b_a 累加奖励乘以特征；α 决定学习者有多乐观。平方根与估计在当前情境方向上的标准误差成正比，所以随着相似情境的积累而缩小。",
        )}
      </p>
      <ContextualExplorer />
      <Predict
        question={{
          en: "Under the XOR model the better arm depends on whether u₁ and u₂ differ, which no linear function of the features can express. After 5,000 steps, which learner has the least regret?",
          zh: "在异或模型下，哪个臂更好取决于 u₁ 和 u₂ 是否不同，而特征的任何线性函数都无法表达这一点。5,000 步后，哪个学习者的遗憾最少？",
        }}
        options={[
          { en: "LinUCB: it still uses the context", zh: "LinUCB：它仍然利用了情境" },
          { en: "One UCB per context", zh: "每个情境一个 UCB" },
          { en: "UCB ignoring the context", zh: "忽略情境的 UCB" },
        ]}
        answer={bestXor === "linucb" ? 0 : bestXor === "perContext" ? 1 : 2}
        explanation={{
          en: `One UCB per context, ${x.perContext[2]} against LinUCB's ${x.linucb[2]} and ${x.ucb[2]} for ignoring the context. LinUCB's wrong model leaves it with regret that keeps growing roughly in proportion to time; the per-context learner's regret grows ever more slowly because it makes no assumption that can be wrong.`,
          zh: `每个情境一个 UCB，${x.perContext[2]}，而 LinUCB 为 ${x.linucb[2]}，忽略情境为 ${x.ucb[2]}。LinUCB 的错误模型使它的遗憾大致与时间成正比地持续增长；每情境学习者的遗憾增长得越来越慢，因为它没有做任何可能出错的假设。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <ContextualTable />}
    </div>
  );
}
