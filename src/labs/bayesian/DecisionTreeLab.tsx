"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { entropy, growTree, informationGain, TREE_DEPTHS, treeProb, treeStats, treeTable, type TreeNode } from "@/lib/algorithms/decisionTree";
import { NB_SCENARIOS, NB_SIZES, NB_TEST, sampleExamples, type NbKey } from "@/lib/algorithms/naiveBayes";

const WORD_ZH: Record<string, string> = { offer: "优惠", free: "免费", meeting: "会议", report: "报告", "free (copy)": "免费的副本" };
const f3 = (x: number) => x.toFixed(3);

function TreeView({ node, words, depth = 0 }: { node: TreeNode; words: string[]; depth?: number }) {
  const { t } = useT();
  const w = (s: string) => t(`“${s}”`, `“${WORD_ZH[s]}（${s}）”`);
  if (node.kind === "leaf")
    return (
      <span className={node.p > 0.5 ? "text-[var(--warning)]" : "text-accent"}>
        {t(`P(spam) ${f3(node.p)}: ${node.p > 0.5 ? "spam" : "not spam"} (${node.nSpam} of ${node.n})`, `P(垃圾) ${f3(node.p)}：${node.p > 0.5 ? "垃圾" : "正常"}（${node.n} 个中 ${node.nSpam} 个）`)}
      </span>
    );
  return (
    <span>
      {t(`${w(words[node.feature])}? gain ${f3(node.gain)} (${node.n} examples, ${node.nSpam} spam, entropy ${f3(node.entropy)})`, `${w(words[node.feature])}？增益 ${f3(node.gain)}（${node.n} 个样本，${node.nSpam} 个垃圾，熵 ${f3(node.entropy)}）`)}
      <ul className="list-none border-l border-line pl-3">
        <li>
          <span className="text-muted">{t("present → ", "出现 → ")}</span>
          <TreeView node={node.yes} words={words} depth={depth + 1} />
        </li>
        <li>
          <span className="text-muted">{t("absent → ", "未出现 → ")}</span>
          <TreeView node={node.no} words={words} depth={depth + 1} />
        </li>
      </ul>
    </span>
  );
}

/** Grow a tree on seeded examples, with the root's information gains and a depth limit. */
export function TreeExplorer({ initialScenario = "independent", initialSize = 200, initialDepth = 2 }: { initialScenario?: NbKey; initialSize?: number; initialDepth?: number }) {
  const { t } = useT();
  const w = (s: string) => t(`“${s}”`, `“${WORD_ZH[s]}（${s}）”`);
  const [key, setKey] = useState<NbKey>(initialScenario);
  const [size, setSize] = useState(initialSize);
  const [depth, setDepth] = useState(initialDepth);
  const s = NB_SCENARIOS[key];
  const rows = useMemo(() => sampleExamples(NB_SCENARIOS[key], size, 1), [key, size]);
  const tree = growTree(rows, s.features.length, depth);
  const stats = treeStats(tree);
  const gains = s.features.map((_, i) => informationGain(rows, i));
  const nSpam = rows.filter((r) => r.spam).length;
  const trainAcc = rows.filter((r) => (treeProb(tree, r.f) > 0.5) === r.spam).length / rows.length;
  const root = tree.kind === "split" ? s.features[tree.feature] : "leaf";
  const best = Math.max(...gains);
  return (
    <div className="space-y-2 border border-line p-3" data-dtree={`${key}|${size}|${depth}|${root}|${stats.leaves}|${f3(trainAcc)}`}>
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
        <div className="w-44">
          <Slider label={t("depth limit", "深度上限")} value={depth} min={1} max={4} onChange={setDepth} />
        </div>
      </div>
      <p className="text-sm">
        {t(
          `At the root, ${nSpam} of ${rows.length} examples are spam, entropy ${f3(entropy(nSpam, rows.length))} bits. Information gain of each word: ${s.features.map((f, i) => `${w(f)} ${f3(gains[i])}`).join(", ")}. The largest wins${gains.filter((g) => Math.abs(g - best) < 1e-12).length > 1 ? "; on a tie the word listed first is taken" : ""}.`,
          `在根节点，${rows.length} 个样本中有 ${nSpam} 个是垃圾邮件，熵 ${f3(entropy(nSpam, rows.length))} 比特。每个词的信息增益：${s.features.map((f, i) => `${w(f)} ${f3(gains[i])}`).join("，")}。最大者胜出${gains.filter((g) => Math.abs(g - best) < 1e-12).length > 1 ? "；平局时取列在前面的词" : ""}。`,
        )}
      </p>
      <div className="font-mono text-[11.5px]">
        <TreeView node={tree} words={s.features} />
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${stats.leaves} leaves, depth ${stats.depth}, words used: ${stats.features.map((i) => s.features[i]).join(", ")}; training accuracy ${f3(trainAcc)}; leaf probabilities are (spam + 1) / (examples + 2)`,
          `${stats.leaves} 个叶子，深度 ${stats.depth}，用到的词：${stats.features.map((i) => WORD_ZH[s.features[i]]).join("、")}；训练准确率 ${f3(trainAcc)}；叶子概率为 (垃圾数 + 1) / (样本数 + 2)`,
        )}
      </p>
    </div>
  );
}

/** Test accuracy of trees of each depth and of naive Bayes, with and without the copied word. */
export function TreeTable() {
  const { t } = useT();
  const rows = treeTable();
  return (
    <div className="space-y-2" data-dtree-table={rows.map((r) => `${r.scenario}-${r.size}:${r.tree.map(f3).join("/")}/${f3(r.nb)}`).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("data", "数据")}</th>
              <th className="pr-3 font-normal">{t("examples", "样本数")}</th>
              {TREE_DEPTHS.map((d) => (
                <th key={d} className="pr-3 font-normal">
                  {t(`tree, depth ≤ ${d}`, `树，深度 ≤ ${d}`)}
                </th>
              ))}
              <th className="font-normal">{t("naive Bayes", "朴素贝叶斯")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const top = Math.max(...r.tree, r.nb);
              return (
                <tr key={`${r.scenario}-${r.size}`} className="border-t border-line">
                  <td className="pr-3">{r.scenario === "independent" ? t("independent", "独立") : t("with a copy", "有副本")}</td>
                  <td className="pr-3">{r.size.toLocaleString("en-US")}</td>
                  {r.tree.map((a, i) => (
                    <td key={i} className={`pr-3 ${a === top ? "text-accent" : ""}`}>
                      {f3(a)}
                    </td>
                  ))}
                  <td className={r.nb === top ? "text-accent" : ""}>{f3(r.nb)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `test accuracy at threshold 0.5, means over 10 training seeds each tested on ${NB_TEST.toLocaleString("en-US")} fresh examples (the naive Bayes lab's data); the best in each row is highlighted; the true posterior scores 0.868`,
          `阈值 0.5 下的测试准确率，10 个训练种子的平均，每个在 ${NB_TEST.toLocaleString("en-US")} 个新样本上测试（与朴素贝叶斯实验相同的数据）；每行最好的值高亮显示；真实后验的准确率为 0.868`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "The two learners make different assumptions and fail in different places. When the words really are independent given the class, naive Bayes is the right model and wins at every size from 50 examples up (with 10, everything is noisy and a depth-2 tree happens to do best); a tree needs depth 4, and 1,000 or more examples, to come close (0.866 against 0.868), and with 50 examples its extra flexibility costs it (0.829 against 0.849). With the copied word the tree is exactly the same, while naive Bayes falls to 0.830 and the depth-4 tree wins from 200 examples up. A tree pays for flexibility with variance: each leaf is estimated from a shrinking share of the data, so on small samples shallow trees, or a stronger assumption like naive Bayes', do better.",
          "两种学习器的假设不同，失效的地方也不同。当各词在给定类别时确实独立，朴素贝叶斯就是正确的模型，从 50 个样本起在每个样本量上都胜出（只有 10 个样本时一切都很嘈杂，深度 2 的树碰巧最好）；树需要深度 4 和 1,000 个以上的样本才能接近（0.866 对 0.868），而只有 50 个样本时，它额外的灵活性反而吃亏（0.829 对 0.849）。有了副本词，树完全不变，而朴素贝叶斯跌到 0.830，从 200 个样本起深度 4 的树胜出。树用方差为灵活性付费：每个叶子只用越来越少的一部分数据来估计，所以在小样本上，浅树或像朴素贝叶斯那样更强的假设效果更好。",
        )}
      </p>
    </div>
  );
}

/** Decision-tree learning on the naive Bayes lab's spam data. */
export function DecisionTreeLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-dtree-lab>
      <h3 className="font-medium">{t("Decision trees: learning by asking the most informative question first", "决策树：先问信息量最大的问题")}</h3>
      <p className="text-sm">
        {t(
          "A decision tree makes no independence assumption: it asks about one word, then, depending on the answer, about another, and predicts at a leaf from the examples that reached it. It is grown greedily from the root. At each node the word chosen is the one with the largest information gain: the entropy of the class among the node's examples, minus the average entropy of the two groups the word splits them into, weighted by their sizes. A pure node, a split that gains nothing, or the depth limit makes a leaf.",
          "决策树（decision tree）不做独立性假设：它先问一个词，再根据答案问另一个词，在叶子处用到达那里的样本作预测。它从根开始贪心地生长。在每个节点选择信息增益（information gain）最大的词：节点样本中类别的熵，减去该词划分出的两组的平均熵（按大小加权）。纯节点、毫无增益的划分或深度上限都会形成叶子。",
        )}
      </p>
      <TreeExplorer />
      <Predict
        question={{
          en: "Naive Bayes was misled by an exact copy of “free”. Add the same copy to the data the tree learns from. What happens to the tree?",
          zh: "朴素贝叶斯被“免费”的完全副本误导了。把同样的副本加到树学习的数据中。树会怎样？",
        }}
        options={[
          { en: "It splits on both, counting “free” twice", zh: "它在两者上都划分，把“免费”算两次" },
          { en: "Nothing changes", zh: "完全不变" },
          { en: "It splits on the copy instead of “free”", zh: "它改在副本上划分，而不是“免费”" },
          { en: "It grows deeper to use the extra word", zh: "它长得更深以利用多出的词" },
        ]}
        answer={1}
        explanation={{
          en: "Nothing changes. The copy has exactly the gain of “free” (0.268 at the root on 200 examples), and the tie goes to the word listed first. Below a split on “free” the copy is the same for every example in each branch, so it gains nothing there and is never used. The tree, and its test accuracy, are identical, while naive Bayes loses almost 4 points.",
          zh: "完全不变。副本的增益与“免费”完全相同（200 个样本时根节点处为 0.268），平局时取列在前面的词。在“免费”的划分之下，每个分支里所有样本的副本取值都相同，所以它在那里毫无增益，从不被用到。树及其测试准确率完全相同，而朴素贝叶斯损失近 4 个百分点。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <TreeTable />}
    </div>
  );
}
