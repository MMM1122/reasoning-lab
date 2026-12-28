"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { LOGISTIC_DEFAULTS } from "@/lib/algorithms/logistic";
import { NB_TEST } from "@/lib/algorithms/naiveBayes";
import { PERCEPTRON_EPOCHS, perceptronData, perceptronFeatures, perceptronTable, trainPerceptron, type PerceptronKey } from "@/lib/algorithms/perceptron";

const WORD_ZH: Record<string, string> = { offer: "优惠", free: "免费", meeting: "会议", report: "报告" };
const f3 = (x: number) => x.toFixed(3);
const SIZES = [10, 50, 200];

/** Step through the perceptron's updates one mistake at a time. */
export function PerceptronExplorer({ initialKey = "clean", initialSize = 200, initialUpdate }: { initialKey?: PerceptronKey; initialSize?: number; initialUpdate?: number }) {
  const { t } = useT();
  const w = (s: string) => t(`“${s}”`, `“${WORD_ZH[s]}（${s}）”`);
  const [key, setKey] = useState<PerceptronKey>(initialKey);
  const [size, setSize] = useState(initialSize);
  const [pick, setPick] = useState<number | null>(initialUpdate ?? null);
  const feats = perceptronFeatures(key);
  const run = useMemo(() => trainPerceptron(perceptronData(key, size, 1), perceptronFeatures(key).length), [key, size]);
  const total = run.updates.length;
  const at = Math.min(pick ?? total, total);
  const u = at > 0 ? run.updates[at - 1] : null;
  const wt = u ? u.after : run.epochWeights[0];
  const shown = (x: boolean[]) => {
    const on = feats.filter((_, i) => x[i]);
    return on.length ? on.map(w).join(" + ") : t("no listed word", "不含列出的词");
  };
  const cycleMistakes = run.cycle ? run.mistakes.slice(run.cycle.start, run.cycle.start + run.cycle.length).reduce((x, y) => x + y, 0) : 0;
  const data = run.mistakes.map((m, e) => ({ epoch: e + 1, mistakes: m }));
  const status =
    run.settled !== null
      ? t(`Epoch ${run.settled} makes no mistakes, so the perceptron has settled after ${total} updates: the final weights separate every training example.`, `第 ${run.settled} 轮没有错误，所以感知机在 ${total} 次更新后稳定下来：最终权重把每个训练样本都分对了。`)
      : run.cycle
        ? t(
            `It never settles. The weights after epoch ${run.cycle.start + run.cycle.length} are the same as after epoch ${run.cycle.start}, and the examples come in the same order, so from then on the same ${run.cycle.length === 1 ? "epoch repeats" : `${run.cycle.length} epochs repeat`} forever, making ${cycleMistakes} mistakes ${run.cycle.length === 1 ? "every epoch" : "in each round of the cycle"}.`,
            `它永远不会稳定。第 ${run.cycle.start + run.cycle.length} 轮后的权重与第 ${run.cycle.start} 轮后相同，样本顺序也相同，所以此后同样的 ${run.cycle.length} 轮永远重复，${run.cycle.length === 1 ? "每轮" : "每个循环"}犯 ${cycleMistakes} 个错误。`,
          )
        : t(`It is still making mistakes after ${PERCEPTRON_EPOCHS} epochs.`, `${PERCEPTRON_EPOCHS} 轮后仍在犯错。`);
  return (
    <div className="space-y-2 border border-line p-3" data-perceptron={`${key}|${size}|${at}|${wt.join(",")}|${run.settled ?? "never"}|${run.cycle ? `${run.cycle.start}+${run.cycle.length}` : "none"}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("labels", "标签")}</span>
          <select className={selectClass} value={key} onChange={(e) => { setKey(e.target.value as PerceptronKey); setPick(null); }}>
            <option value="clean">{t("each message's more probable class", "每封邮件更可能的类别")}</option>
            <option value="noFree">{t("same labels, “free” hidden", "同样的标签，隐藏“免费”")}</option>
            <option value="noisy">{t("labels as sampled", "按抽样得到的标签")}</option>
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("training examples", "训练样本数")}</span>
          <select className={selectClass} value={size} onChange={(e) => { setSize(Number(e.target.value)); setPick(null); }}>
            {SIZES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <div className="w-56">
          <Slider label={t("after update", "执行到第几次更新后")} value={at} min={0} max={total} step={1} onChange={setPick} />
        </div>
      </div>
      <p className="font-mono text-[11.5px]">
        {u
          ? t(
              `update ${at} of ${total}: epoch ${u.epoch}, example ${u.index + 1} (${shown(u.f)}) is ${u.spam ? "spam" : "not spam"}, score ${u.score} ${u.spam ? "≤" : "≥"} 0, so ${u.spam ? "add" : "subtract"} it`,
              `第 ${at} / ${total} 次更新：第 ${u.epoch} 轮，样本 ${u.index + 1}（${shown(u.f)}）${u.spam ? "是垃圾邮件" : "不是垃圾邮件"}，得分 ${u.score} ${u.spam ? "≤" : "≥"} 0，所以${u.spam ? "加上" : "减去"}它`,
            )
          : t("before any update: every weight is 0", "任何更新之前：所有权重为 0")}
      </p>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-[11.5px]">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">{t("term", "项")}</th>
              <th className="pr-3 font-normal">{t("before", "之前")}</th>
              <th className="font-normal">{t("after", "之后")}</th>
            </tr>
          </thead>
          <tbody>
            {wt.map((x, i) => (
              <tr key={i} className="border-t border-line">
                <td className="pr-3">{i === 0 ? t("bias w₀", "偏置 w₀") : w(feats[i - 1])}</td>
                <td className="pr-3">{u ? u.before[i] : 0}</td>
                <td className={u && u.before[i] !== x ? "text-[var(--warning)]" : ""}>{x}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">{status}</p>
      <figure className="space-y-1">
        <figcaption className="font-mono text-[11px] text-muted">{t(`mistakes in each epoch (one pass over the ${size} examples in a fixed order)`, `每轮的错误数（按固定顺序遍历 ${size} 个样本一次）`)}</figcaption>
        <div className="h-40 border border-line bg-surface/50 p-2">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Perceptron mistakes per epoch", "感知机每轮的错误数")} desc={t("The number of training examples misclassified, and so updated on, during each pass; it reaches zero only if the perceptron settles. The dashed line marks the epoch of the chosen update." + CHART_KEYS.en, "每遍历一次中被分错、因而触发更新的训练样本数；只有感知机稳定下来时才降到零。虚线标出所选更新所在的轮。" + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
              <XAxis dataKey="epoch" type="number" domain={[1, PERCEPTRON_EPOCHS]} ticks={[1, 10, 20, 30, 40, 50]} stroke="var(--muted)" fontSize={11} label={{ value: t("epoch", "轮"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
              <YAxis allowDecimals={false} stroke="var(--muted)" fontSize={11} />
              <Tooltip {...tooltipStyle} />
              {u && <ReferenceLine x={u.epoch} stroke="var(--muted)" strokeDasharray="3 3" />}
              <Line type="linear" dataKey="mistakes" name={t("mistakes", "错误数")} stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </figure>
    </div>
  );
}

/** Perceptron, averaged perceptron and logistic regression on each labelling. */
export function PerceptronTable() {
  const { t } = useT();
  const rows = perceptronTable();
  const name = (k: PerceptronKey) => (k === "clean" ? t("more probable class", "更可能的类别") : k === "noFree" ? t("“free” hidden", "隐藏“免费”") : t("as sampled", "按抽样"));
  return (
    <div className="space-y-2" data-perceptron-table={rows.map((r) => `${r.key}-${r.size}:${r.settled}/${f3(r.perceptron)}/${f3(r.averaged)}/${f3(r.logistic)}`).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("labels", "标签")}</th>
              <th className="pr-3 font-normal">{t("examples", "样本数")}</th>
              <th className="pr-3 font-normal">{t("settled", "稳定")}</th>
              <th className="pr-3 font-normal">{t("perceptron", "感知机")}</th>
              <th className="pr-3 font-normal">{t("averaged", "平均感知机")}</th>
              <th className="font-normal">{t("logistic regression", "逻辑回归")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const top = f3(Math.max(r.perceptron, r.averaged, r.logistic));
              return (
                <tr key={`${r.key}-${r.size}`} className="border-t border-line">
                  <td className="min-w-36 pr-3">{name(r.key)}</td>
                  <td className="pr-3">{r.size.toLocaleString("en-US")}</td>
                  <td className="pr-3">{r.settled} / 10</td>
                  <td className={`pr-3 ${f3(r.perceptron) === top ? "text-accent" : ""}`}>{f3(r.perceptron)}</td>
                  <td className={`pr-3 ${f3(r.averaged) === top ? "text-accent" : ""}`}>{f3(r.averaged)}</td>
                  <td className={f3(r.logistic) === top ? "text-accent" : ""}>{f3(r.logistic)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `test accuracy on fresh examples labelled the same way, means over 10 training seeds each tested on ${NB_TEST.toLocaleString("en-US")} examples; perceptron: weights after ${PERCEPTRON_EPOCHS} epochs; averaged: the mean of the weights after every example of every epoch; logistic regression as in the lab above (step ${LOGISTIC_DEFAULTS.eta}, ${LOGISTIC_DEFAULTS.epochs} epochs, L2 weight ${LOGISTIC_DEFAULTS.lambda}); the best accuracy in each row, to three decimals, is highlighted`,
          `在同样方式标注的新样本上的测试准确率，10 个训练种子的平均，每个在 ${NB_TEST.toLocaleString("en-US")} 个样本上测试；感知机：${PERCEPTRON_EPOCHS} 轮后的权重；平均感知机：每轮每个样本之后权重的平均；逻辑回归同上面的实验（步长 ${LOGISTIC_DEFAULTS.eta}，${LOGISTIC_DEFAULTS.epochs} 轮，L2 权重 ${LOGISTIC_DEFAULTS.lambda}）；每行最好的准确率（保留三位小数）高亮显示`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "With the more probable class as the label, the classes can be separated by a line, and the perceptron settles on every seed at every size; from 1,000 examples its weights are right on every test message. Logistic regression stops at 0.995: it minimises the log loss, not the number of mistakes, and with its small penalty its best fit leaves the rare message containing all four words (about 0.4% of messages, true P(spam) 0.545) on the wrong side. Hide “free” and the same labels can no longer be separated: from 50 examples no run settles, and the final weights are only as good as the point in the cycle where training happened to stop (0.851 at 5,000 examples against 0.871 at 1,000). Averaging the weights over the whole run removes that luck; it trails logistic regression on smaller samples but by 5,000 examples comes out level on both inseparable labellings (0.871 against 0.870, 0.868 against 0.868).",
          "以更可能的类别为标签时，两类可以被一条直线分开，感知机在每个种子、每种规模上都稳定下来；从 1,000 个样本起，它的权重对每封测试邮件都分对。逻辑回归停在 0.995：它最小化的是对数损失而不是错误数，在小惩罚下它的最佳拟合把含全部四个词的罕见邮件（约占 0.4%，真实 P(垃圾) 为 0.545）放在了错误的一边。隐藏“免费”后，同样的标签就不再能被分开：从 50 个样本起没有一次运行稳定下来，最终权重的好坏只取决于训练恰好停在循环的哪一点（5,000 个样本时 0.851，1,000 个时 0.871）。在整个运行中平均权重消除了这种运气；在较小样本上它落后于逻辑回归，但到 5,000 个样本时在两种不可分的标注上都与之持平（0.871 对 0.870，0.868 对 0.868）。",
        )}
      </p>
    </div>
  );
}

/** The perceptron: learning from mistakes alone. */
export function PerceptronLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-perceptron-lab>
      <h3 className="font-medium">{t("The perceptron: learning only from mistakes", "感知机：只从错误中学习")}</h3>
      <p className="text-sm">
        {t(
          "The perceptron uses the same linear score as logistic regression, w₀ + Σ wᵢxᵢ, but predicts spam only when it is positive and ignores how confident it is. It goes through the examples in a fixed order and changes the weights only on a mistake (a score of exactly 0 counts as one): for a spam message it adds 1 to the bias and to the weight of every word the message contains, for a non-spam message it subtracts 1. If some line separates the classes, this is guaranteed to stop changing after finitely many mistakes. These labels are clean versions of the spam data: each message is labelled with its more probable class under the true model.",
          "感知机（perceptron）使用与逻辑回归相同的线性得分 w₀ + Σ wᵢxᵢ，但只在得分为正时预测垃圾邮件，不管有多确定。它按固定顺序遍历样本，只在犯错时修改权重（得分恰好为 0 也算犯错）：对垃圾邮件，把偏置和邮件中每个词的权重加 1；对正常邮件则减 1。如果存在一条把两类分开的直线，它保证在有限次错误后不再改变。这里的标签是垃圾邮件数据的干净版本：每封邮件标为真实模型下它更可能的类别。",
        )}
      </p>
      <PerceptronExplorer />
      <Predict
        question={{
          en: "Hide “free” but keep the same labels. Messages that differ only in “free” can now look identical with different labels. What does the perceptron do over 50 epochs on 200 examples?",
          zh: "隐藏“免费”但保留同样的标签。只在“免费”上不同的邮件现在可能看起来一模一样却有不同的标签。感知机在 200 个样本上 50 轮里会怎样？",
        }}
        options={[
          { en: "It settles on the best boundary it can find", zh: "它稳定在能找到的最好边界上" },
          { en: "It never settles: the same mistakes and weights come round again every epoch", zh: "它永远不稳定：同样的错误和权重每轮都会重来" },
          { en: "Its weights grow without bound", zh: "它的权重无限增长" },
          { en: "It stops updating after the first epoch", zh: "它在第一轮之后就不再更新" },
        ]}
        answer={1}
        explanation={{
          en: "It never settles. After every epoch from the first the weights are back at (1, 4, −2, −2) for the bias, “offer”, “meeting” and “report”, with 34 mistakes in each pass, because some identical-looking examples carry opposite labels and every update for one is undone by an update for the other. The weights stay bounded (with integer weights and a fixed order they must eventually repeat), but no epoch is ever mistake-free. The convergence guarantee needs the data to be separable, and that assumption is exactly what hiding the word broke.",
          zh: "它永远不稳定。从第一轮起，每轮结束时权重都回到（偏置、“优惠”、“会议”、“报告”）=（1, 4, −2, −2），每遍有 34 个错误，因为一些看起来相同的样本带着相反的标签，为一个做的更新会被为另一个做的更新抵消。权重保持有界（权重是整数且顺序固定，最终必然重复），但没有哪一轮是零错误的。收敛保证需要数据可分，而隐藏这个词恰好破坏了这个假设。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <PerceptronTable />}
    </div>
  );
}
