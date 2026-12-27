"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { NB_SCENARIOS, NB_SEEDS, NB_SIZES, NB_TEST, nbPosterior, nbTable, sampleExamples, trainNb, truePosterior, type NbKey } from "@/lib/algorithms/naiveBayes";

const WORD_ZH: Record<string, string> = { offer: "优惠", free: "免费", meeting: "会议", report: "报告", "free (copy)": "免费的副本" };
const f3 = (x: number) => x.toFixed(3);
const f2 = (x: number) => x.toFixed(2);

/** Train on seeded examples and see the posterior of one message as prior odds times likelihood ratios. */
export function NbExplorer({ initialScenario = "independent", initialSize = 200 }: { initialScenario?: NbKey; initialSize?: number }) {
  const { t } = useT();
  const w = (s: string) => t(`“${s}”`, `“${WORD_ZH[s]}（${s}）”`);
  const [key, setKey] = useState<NbKey>(initialScenario);
  const [size, setSize] = useState(initialSize);
  const [present, setPresent] = useState<boolean[]>([false, true, false, false]);
  const s = NB_SCENARIOS[key];
  const m = useMemo(() => trainNb(sampleExamples(NB_SCENARIOS[key], size, 1), NB_SCENARIOS[key].features.length), [key, size]);
  const f = s.features.map((_, i) => (i in s.copies ? present[s.copies[i]] : present[i]));
  const b = nbPosterior(m, f);
  const truth = truePosterior(s, f);
  return (
    <div className="space-y-2 border border-line p-3" data-nb={`${key}|${size}|${f.map((x) => (x ? 1 : 0)).join("")}|${f3(b.posterior)}|${f3(truth)}`}>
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
      </div>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-[11.5px]">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">{t("word in message", "邮件中的词")}</th>
              <th className="pr-3 font-normal">{t(`in spam (${m.nSpam})`, `垃圾邮件中（${m.nSpam}）`)}</th>
              <th className="pr-3 font-normal">{t(`in not spam (${m.n - m.nSpam})`, `正常邮件中（${m.n - m.nSpam}）`)}</th>
              <th className="pr-3 font-normal">{t("P(w | spam), P(w | not)", "P(词 | 垃圾), P(词 | 正常)")}</th>
              <th className="font-normal">{t("likelihood ratio", "似然比")}</th>
            </tr>
          </thead>
          <tbody>
            {s.features.map((name, i) => {
              const copy = i in s.copies;
              return (
                <tr key={name} className="border-t border-line">
                  <td className="pr-3">
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" checked={f[i]} disabled={copy} onChange={(e) => setPresent((p) => p.map((x, j) => (j === i ? e.target.checked : x)))} aria-label={t(name, WORD_ZH[name])} />
                      {w(name)}
                    </label>
                  </td>
                  <td className="pr-3">{m.countSpam[i]}</td>
                  <td className="pr-3">{m.countHam[i]}</td>
                  <td className="pr-3">
                    {f3(m.pSpam[i])}, {f3(m.pHam[i])}
                  </td>
                  <td className={b.ratios[i] > 1 ? "text-[var(--warning)]" : "text-accent"}>
                    {f2(b.ratios[i])} {f[i] ? t("(present)", "（出现）") : t("(absent)", "（未出现）")}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${m.n.toLocaleString("en-US")} examples drawn from the model (seed 1), ${m.nSpam} of them spam; each probability is (count + 1) / (class size + 2), Laplace smoothing; a ratio above 1 points to spam`,
          `从模型中抽取 ${m.n.toLocaleString("en-US")} 个样本（种子 1），其中 ${m.nSpam} 个是垃圾邮件；每个概率为 (计数 + 1) / (类别大小 + 2)，即拉普拉斯平滑；比值大于 1 指向垃圾邮件`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `Prior odds ${f3(b.priorOdds)} × ${b.ratios.map(f2).join(" × ")} = posterior odds ${f3(b.posteriorOdds)}, so P(spam | message) = ${f3(b.posterior)}. Under the model that generated the data the true probability is ${f3(truth)}.`,
          `先验几率 ${f3(b.priorOdds)} × ${b.ratios.map(f2).join(" × ")} = 后验几率 ${f3(b.posteriorOdds)}，所以 P(垃圾 | 邮件) = ${f3(b.posterior)}。在生成数据的模型下，真实概率为 ${f3(truth)}。`,
        )}
        {key === "copied" && f[1]
          ? t(" The copy of “free” multiplies in the same evidence a second time.", "“免费”的副本把同一证据又乘了一次。")
          : ""}
      </p>
    </div>
  );
}

/** Accuracy and distance from the true posterior over training sizes, with and without a copied word. */
export function NbTable() {
  const { t } = useT();
  const rows = nbTable();
  const ind = rows.filter((r) => r.scenario === "independent");
  const cop = rows.filter((r) => r.scenario === "copied");
  return (
    <div className="space-y-2" data-nb-table={rows.map((r) => `${r.scenario}-${r.size}:${f3(r.accuracy)}/${f3(r.gap)}`).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("training examples", "训练样本数")}</th>
              <th className="pr-3 font-normal">{t("independent: accuracy / gap", "独立：准确率 / 差距")}</th>
              <th className="font-normal">{t("with a copy: accuracy / gap", "有副本：准确率 / 差距")}</th>
            </tr>
          </thead>
          <tbody>
            {ind.map((r, k) => (
              <tr key={r.size} className="border-t border-line">
                <td className="pr-3">{r.size.toLocaleString("en-US")}</td>
                <td className="pr-3">
                  {f3(r.accuracy)} / {f3(r.gap)}
                </td>
                <td>
                  {f3(cop[k].accuracy)} / {f3(cop[k].gap)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `means over ${NB_SEEDS} training seeds, each tested on ${NB_TEST.toLocaleString("en-US")} fresh examples; accuracy = share classified correctly at threshold 0.5; gap = mean |learned P(spam) − true P(spam)|; the true posterior itself scores ${f3(ind[0].bayesAccuracy)}, the best any classifier can do here`,
          `${NB_SEEDS} 个训练种子的平均，每个在 ${NB_TEST.toLocaleString("en-US")} 个新样本上测试；准确率 = 阈值 0.5 下分类正确的比例；差距 = |学到的 P(垃圾) − 真实 P(垃圾)| 的平均；真实后验本身的准确率为 ${f3(ind[0].bayesAccuracy)}，这是这里任何分类器能达到的最好结果`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `When the words really are independent given the class, naive Bayes is the right model: with more data its posteriors approach the true ones (gap ${f3(ind.at(-1)!.gap)} at 5,000 examples) and its accuracy reaches the best possible, ${f3(ind.at(-1)!.accuracy)}. With an exact copy of “free”, more data does not help: the gap stays near ${f3(cop.at(-1)!.gap)} and accuracy near ${f3(cop.at(-1)!.accuracy)}, because every message containing “free” has that evidence counted twice and is pushed too far towards spam. Ten examples are too few for either model, and smoothing keeps the estimates away from 0 and 1. Naive Bayes is still popular because it needs only counts, trains in one pass, and often ranks well even when its probabilities are overconfident; when features are strongly correlated, its probabilities should not be taken at face value.`,
          `当各词在给定类别时确实相互独立，朴素贝叶斯就是正确的模型：数据越多，它的后验越接近真实值（5,000 个样本时差距为 ${f3(ind.at(-1)!.gap)}），准确率达到可能的最好值 ${f3(ind.at(-1)!.accuracy)}。有了“免费”的完全副本，更多数据也无济于事：差距停在 ${f3(cop.at(-1)!.gap)} 左右，准确率停在 ${f3(cop.at(-1)!.accuracy)} 左右，因为每封含“免费”的邮件都把这条证据算了两次，被过度推向垃圾邮件。十个样本对两种情况都太少，平滑使估计远离 0 和 1。朴素贝叶斯仍然流行，因为它只需要计数、一遍就能训练好，而且即使概率过于自信，排序往往也不错；当特征强相关时，不应按字面理解它给出的概率。`,
        )}
      </p>
    </div>
  );
}

/** Naive Bayes: learning a classifier by counting. */
export function NaiveBayesLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-nb-lab>
      <h3 className="font-medium">{t("Naive Bayes: a classifier learned by counting", "朴素贝叶斯：靠计数学到的分类器")}</h3>
      <p className="text-sm">
        {t(
          "A naive Bayes classifier is a Bayesian network with the class as the only parent of every feature. That structure says the features are independent given the class, which turns Bayes' rule into multiplication: the posterior odds of spam are the prior odds times one likelihood ratio, P(word | spam) / P(word | not spam), for each word present or absent. Learning is counting how often each word appears in each class, with one added to every count (Laplace smoothing) so that a word never seen in spam does not make spam impossible. The data here are synthetic, drawn from a model whose true posteriors are known.",
          "朴素贝叶斯分类器（naive Bayes classifier）是一个贝叶斯网络，类别是每个特征唯一的父节点。这种结构表示给定类别时各特征相互独立，于是贝叶斯法则变成了乘法：垃圾邮件的后验几率等于先验几率乘以每个词（出现或未出现）的似然比 P(词 | 垃圾) / P(词 | 正常)。学习就是统计每个词在每个类别中出现的次数，每个计数都加一（拉普拉斯平滑），以免一个从未在垃圾邮件中见过的词让垃圾邮件变得不可能。这里的数据是合成的，抽自一个已知真实后验的模型。",
        )}
      </p>
      <NbExplorer />
      <Predict
        question={{
          en: "Every message containing “free” now also contains an exact copy of it, and naive Bayes treats the copy as another word. Trained on 200 examples, what happens to P(spam) for a message whose only word is “free”?",
          zh: "现在每封含“免费”的邮件都同时含有它的一个完全副本，而朴素贝叶斯把副本当作另一个词。用 200 个样本训练后，一封只含“免费”的邮件的 P(垃圾) 会怎样？",
        }}
        options={[
          { en: "Nothing: the copy adds no information", zh: "不变：副本没有带来信息" },
          { en: "It rises well above the true value", zh: "升得远高于真实值" },
          { en: "It falls, since the evidence is split between two words", zh: "下降，因为证据被两个词分摊" },
          { en: "It becomes 0.5: the classifier is confused", zh: "变成 0.5：分类器被搞糊涂了" },
        ]}
        answer={1}
        explanation={{
          en: "It rises from 0.681 to 0.911, while the true probability stays 0.681. The copy carries no new information, but naive Bayes assumes it is independent evidence and multiplies in the same likelihood ratio (4.82) a second time: the posterior odds go from 2.13 to 10.28.",
          zh: "它从 0.681 升到 0.911，而真实概率仍是 0.681。副本不带来新信息，但朴素贝叶斯假定它是独立的证据，把同一个似然比（4.82）又乘了一次：后验几率从 2.13 变为 10.28。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <NbTable />}
    </div>
  );
}
