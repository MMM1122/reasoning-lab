"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { LOGISTIC_DEFAULTS, logisticProb, logisticTable, trainLogistic } from "@/lib/algorithms/logistic";
import { NB_SCENARIOS, NB_SIZES, NB_TEST, sampleExamples, truePosterior, type NbKey } from "@/lib/algorithms/naiveBayes";

const WORD_ZH: Record<string, string> = { offer: "优惠", free: "免费", meeting: "会议", report: "报告", "free (copy)": "免费的副本" };
const f3 = (x: number) => x.toFixed(3);

/** Train by gradient descent and watch the weights and the loss. */
export function LogisticExplorer({ initialScenario = "independent", initialSize = 200, initialEpoch = 2000 }: { initialScenario?: NbKey; initialSize?: number; initialEpoch?: number }) {
  const { t } = useT();
  const w = (s: string) => t(`“${s}”`, `“${WORD_ZH[s]}（${s}）”`);
  const [key, setKey] = useState<NbKey>(initialScenario);
  const [size, setSize] = useState(initialSize);
  const [epoch, setEpoch] = useState(initialEpoch);
  const s = NB_SCENARIOS[key];
  const run = useMemo(() => trainLogistic(sampleExamples(NB_SCENARIOS[key], size, 1), NB_SCENARIOS[key].features.length), [key, size]);
  const at = Math.min(epoch, LOGISTIC_DEFAULTS.epochs);
  const wt = run.history[at];
  const loss = run.loss[at];
  const freeOnly = s.features.map((f) => f === "free" || f === "free (copy)");
  const p = logisticProb(wt, freeOnly);
  const data = run.loss.slice(0, 301).flatMap((l, e) => (e % 5 === 0 ? [{ epoch: e, loss: l }] : []));
  return (
    <div className="space-y-2 border border-line p-3" data-logit={`${key}|${size}|${at}|${wt.map(f3).join(",")}|${loss.toFixed(4)}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("data", "数据")}</span>
          <select className={selectClass} value={key} onChange={(e) => setKey(e.target.value as NbKey)}>
            <option value="independent">{t("words independent given the class", "给定类别时各词相互独立")}</option>
            <option value="copied">{t("plus an exact copy of “free”", "外加“免费”的一个完全副本")}</option>
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("training examples", "训练样本数")}</span>
          <select className={selectClass} value={size} onChange={(e) => setSize(Number(e.target.value))}>
            {NB_SIZES.map((n) => (
              <option key={n} value={n}>
                {n.toLocaleString("en-US")}
              </option>
            ))}
          </select>
        </label>
        <div className="w-56">
          <Slider label={t("after epoch", "执行到第几轮后")} value={at} min={0} max={LOGISTIC_DEFAULTS.epochs} step={10} onChange={setEpoch} />
        </div>
      </div>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-[11.5px]">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">{t("term", "项")}</th>
              <th className="pr-3 font-normal">{t("weight", "权重")}</th>
              <th className="font-normal">{t("odds multiplier e^w", "几率乘数 e^w")}</th>
            </tr>
          </thead>
          <tbody>
            {wt.map((x, i) => (
              <tr key={i} className="border-t border-line">
                <td className="pr-3">{i === 0 ? t("bias w₀", "偏置 w₀") : w(s.features[i - 1])}</td>
                <td className={`pr-3 ${x > 0 ? "text-[var(--warning)]" : "text-accent"}`}>{f3(x)}</td>
                <td>{f3(Math.exp(x))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          `After ${at} epochs the training objective is ${loss.toFixed(4)} (it starts at ln 2 ≈ 0.6931 with every weight 0). A message whose only word is “free” gets P(spam) = ${f3(p)}; the true value is ${f3(truePosterior(s, freeOnly))}.`,
          `${at} 轮后训练目标为 ${loss.toFixed(4)}（所有权重为 0 时从 ln 2 ≈ 0.6931 开始）。一封只含“免费”的邮件得到 P(垃圾) = ${f3(p)}；真实值为 ${f3(truePosterior(s, freeOnly))}。`,
        )}
        {key === "copied" ? t(` The two copies have identical columns, so they always receive identical gradients and end with the same weight, ${f3(wt[2])} each.`, `两个副本的列完全相同，所以它们总是得到相同的梯度，最后权重也相同，各为 ${f3(wt[2])}。`) : ""}
      </p>
      <figure className="space-y-1">
        <figcaption className="font-mono text-[11px] text-muted">{t("training objective (mean log loss + L2 penalty) over the first 300 epochs", "前 300 轮的训练目标（平均对数损失 + L2 惩罚）")}</figcaption>
        <div className="h-44 border border-line bg-surface/50 p-2">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Training loss over epochs", "训练损失随轮数变化")} desc={t("The mean log loss plus the L2 penalty after each epoch of batch gradient descent; the dashed line marks the chosen epoch when it is within the first 300." + CHART_KEYS.en, "每轮批量梯度下降后的平均对数损失加 L2 惩罚；所选轮数在前 300 轮内时用虚线标出。" + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
              <XAxis dataKey="epoch" type="number" domain={[0, 300]} ticks={[0, 50, 100, 150, 200, 250, 300]} stroke="var(--muted)" fontSize={11} label={{ value: t("epoch", "轮"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
              <YAxis domain={["auto", "auto"]} stroke="var(--muted)" fontSize={11} tickFormatter={(v: number) => v.toFixed(2)} />
              <Tooltip {...tooltipStyle} />
              {at <= 300 && <ReferenceLine x={at} stroke="var(--muted)" strokeDasharray="3 3" />}
              <Line type="linear" dataKey="loss" name={t("objective", "目标")} stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </figure>
    </div>
  );
}

/** Logistic regression against naive Bayes and a depth-4 tree. */
export function LogisticTable() {
  const { t } = useT();
  const rows = logisticTable();
  return (
    <div className="space-y-2" data-logit-table={rows.map((r) => `${r.scenario}-${r.size}:${f3(r.logistic)}/${f3(r.nb)}/${f3(r.tree)}`).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("data", "数据")}</th>
              <th className="pr-3 font-normal">{t("examples", "样本数")}</th>
              <th className="pr-3 font-normal">{t("logistic regression", "逻辑回归")}</th>
              <th className="pr-3 font-normal">{t("naive Bayes", "朴素贝叶斯")}</th>
              <th className="pr-3 font-normal">{t("tree, depth ≤ 4", "树，深度 ≤ 4")}</th>
              <th className="font-normal">{t("gap: logistic / naive Bayes", "差距：逻辑回归 / 朴素贝叶斯")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const top = f3(Math.max(r.logistic, r.nb, r.tree));
              return (
                <tr key={`${r.scenario}-${r.size}`} className="border-t border-line">
                  <td className="pr-3">{r.scenario === "independent" ? t("independent", "独立") : t("with a copy", "有副本")}</td>
                  <td className="pr-3">{r.size.toLocaleString("en-US")}</td>
                  <td className={`pr-3 ${f3(r.logistic) === top ? "text-accent" : ""}`}>{f3(r.logistic)}</td>
                  <td className={`pr-3 ${f3(r.nb) === top ? "text-accent" : ""}`}>{f3(r.nb)}</td>
                  <td className={`pr-3 ${f3(r.tree) === top ? "text-accent" : ""}`}>{f3(r.tree)}</td>
                  <td>
                    {f3(r.logisticGap)} / {f3(r.nbGap)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `test accuracy at threshold 0.5 and mean |P(spam) − true P(spam)|, means over 10 training seeds each tested on ${NB_TEST.toLocaleString("en-US")} fresh examples; logistic regression: ${LOGISTIC_DEFAULTS.epochs} epochs of batch gradient descent, step ${LOGISTIC_DEFAULTS.eta}, L2 weight ${LOGISTIC_DEFAULTS.lambda}; the best accuracy in each row, to three decimals, is highlighted`,
          `阈值 0.5 下的测试准确率与 |P(垃圾) − 真实 P(垃圾)| 的平均，10 个训练种子的平均，每个在 ${NB_TEST.toLocaleString("en-US")} 个新样本上测试；逻辑回归：${LOGISTIC_DEFAULTS.epochs} 轮批量梯度下降，步长 ${LOGISTIC_DEFAULTS.eta}，L2 权重 ${LOGISTIC_DEFAULTS.lambda}；每行最好的准确率（保留三位小数）高亮显示`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "Here the true posterior is exactly a logistic function of the words, with or without the copy, so logistic regression can represent it in both cases, and with enough data it reaches the best possible accuracy either way (0.868). Naive Bayes estimates each word separately, which pays off on small samples when its assumption holds (0.849 against 0.848 at 50 examples, 0.783 against 0.745 at 10), but it cannot undo the double counting when it fails. Logistic regression fits all the weights together, so it shares the evidence of “free” between the word and its copy instead of counting it twice. The price is that it needs more data: fitted jointly, the weights are noisier on small samples, which is a common pattern when a discriminative model that learns P(class | features) directly is compared with a generative one that models the features.",
          "这里真实后验恰好是这些词的逻辑函数，无论有没有副本，所以逻辑回归在两种情况下都能表示它，数据足够时两种情况都能达到可能的最好准确率（0.868）。朴素贝叶斯分别估计每个词，在假设成立时这在小样本上划算（50 个样本时 0.849 对 0.848，10 个样本时 0.783 对 0.745），但假设失效时它无法消除重复计数。逻辑回归一起拟合所有权重，所以它把“免费”的证据分给这个词和它的副本，而不是算两次。代价是它需要更多数据：一起拟合时，权重在小样本上更嘈杂；把直接学习 P(类别 | 特征) 的判别模型与为特征建模的生成模型相比较时，这是常见的规律。",
        )}
      </p>
    </div>
  );
}

/** Logistic regression: a discriminative classifier trained by gradient descent. */
export function LogisticLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-logit-lab>
      <h3 className="font-medium">{t("Logistic regression: fitting the weights together", "逻辑回归：一起拟合权重")}</h3>
      <p className="text-sm">
        {t(
          "Naive Bayes turns into a sum of log likelihood ratios: log odds = log prior odds + Σ log ratio. Logistic regression keeps that form, log odds = w₀ + Σ wᵢxᵢ, but learns the weights directly by making the training labels as probable as possible. Batch gradient descent starts with every weight 0 and repeatedly moves each one against the gradient of the mean log loss, which for a weight is the average of (predicted P(spam) − actual label) over the examples where its word appears. A small L2 penalty keeps the weights finite when a small sample can be separated perfectly.",
          "朴素贝叶斯可以写成对数似然比之和：对数几率 = 对数先验几率 + Σ 对数比值。逻辑回归（logistic regression）保留这种形式，对数几率 = w₀ + Σ wᵢxᵢ，但直接学习权重，使训练标签的概率尽可能大。批量梯度下降（gradient descent）从所有权重为 0 开始，反复让每个权重逆着平均对数损失的梯度移动；对一个权重来说，梯度是它的词出现的样本上（预测的 P(垃圾) − 实际标签）的平均。一个小的 L2 惩罚使小样本可以被完美分开时权重仍保持有限。",
        )}
      </p>
      <LogisticExplorer />
      <Predict
        question={{
          en: "Add the exact copy of “free” that misled naive Bayes. How does logistic regression, trained on 200 examples, weight “free” and its copy?",
          zh: "加入误导了朴素贝叶斯的那个“免费”的完全副本。用 200 个样本训练的逻辑回归如何给“免费”和它的副本加权？",
        }}
        options={[
          { en: "Each gets the full weight, so the evidence counts twice", zh: "每个都得到完整的权重，所以证据算两次" },
          { en: "Equal weights, adding up to about the single word's weight", zh: "权重相等，加起来约等于单个词的权重" },
          { en: "All the weight on “free”, none on the copy", zh: "权重全在“免费”上，副本为零" },
          { en: "An arbitrary split that depends on the seed", zh: "取决于种子的任意分配" },
        ]}
        answer={1}
        explanation={{
          en: "Equal weights, 1.861 each, adding up to 3.721 against 3.605 for “free” alone. The two columns are identical, so every gradient step changes both weights by the same amount, and starting from 0 they stay equal. Only their sum affects predictions; the L2 penalty is smaller for two halves than for one whole, which is why the sum comes out slightly larger.",
          zh: "权重相等，各为 1.861，加起来 3.721，而单独的“免费”为 3.605。两列完全相同，所以每一步梯度都让两个权重改变相同的量，从 0 开始它们就一直相等。只有它们的和影响预测；L2 惩罚对两个一半比对一个整体更小，所以和略大一些。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <LogisticTable />}
    </div>
  );
}
