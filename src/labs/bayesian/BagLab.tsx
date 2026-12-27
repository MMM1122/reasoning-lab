"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { boostData, BOOST_KEYS, BOOST_TEST_DRAWS, type BoostKey } from "@/lib/algorithms/adaboost";
import { bagCurves, bagPredict, bagRow, bagTrees, singleTreeFresh, treeLeaves, BAG_DEPTHS, BAG_SEEDS, BAG_TABLE_SIZES, BAG_TREES } from "@/lib/algorithms/bagging";

const N = 40;
const POS = "var(--series-2)";
const NEG = "var(--series-1)";
const pct = (x: number) => `${(100 * x).toFixed(2)}%`;
const sx = (x: number) => x * 30;
const sy = (y: number) => (10 - y) * 30;
const depthKey = (d: number) => (Number.isFinite(d) ? String(d) : "full");

/** Step through a bagged ensemble one tree at a time. */
export function BagExplorer({ initialKey = "box", initialDepth = Infinity, initialSeed = 1, initialTree = 1 }: { initialKey?: BoostKey; initialDepth?: number; initialSeed?: number; initialTree?: number }) {
  const { t } = useT();
  const [key, setKey] = useState<BoostKey>(initialKey);
  const [depth, setDepth] = useState(initialDepth);
  const [seed, setSeed] = useState(initialSeed);
  const [tree, setTree] = useState(initialTree);
  const data = boostData(key);
  const trees = useMemo(() => bagTrees(boostData(key), depth, seed), [key, depth, seed]);
  const curves = useMemo(() => bagCurves(key, trees), [key, trees]);
  const single = useMemo(() => singleTreeFresh(key, depth), [key, depth]);
  const regions = useMemo(() => {
    const out: number[] = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) out.push(bagPredict(trees, tree, { x: ((j + 0.5) * 10) / N, y: 10 - ((i + 0.5) * 10) / N }));
    return out;
  }, [trees, tree]);
  const bt = trees[tree - 1];
  const distinct = bt.counts.filter((c) => c > 0).length;
  const leaves = treeLeaves(bt.tree);
  const n = data.points.length;
  const fresh = curves.fresh[tree - 1];
  const oob = curves.oob[tree - 1];
  const chart = curves.fresh.map((f, i) => ({ t: i + 1, fresh: f, oob: curves.oob[i] }));
  const depthName = (d: number) => (d === 1 ? t("1 (a stump)", "1（决策桩）") : Number.isFinite(d) ? String(d) : t("no limit", "不限"));
  return (
    <div className="space-y-2 border border-line p-3" data-bag={`${key}|${depthKey(depth)}|${seed}|${tree}|${distinct}|${leaves}|${fresh.toFixed(4)}|${oob.toFixed(4)}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("data", "数据")}</span>
          <select className={selectClass} value={key} onChange={(e) => setKey(e.target.value as BoostKey)}>
            <option value="box">{t("class +1 inside a square", "类别 +1 在一个正方形内")}</option>
            <option value="diagonal">{t("class +1 above a diagonal", "类别 +1 在一条对角线上方")}</option>
            <option value="overlap">{t("two overlapping blobs", "两团重叠的点")}</option>
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("tree depth", "树深度")}</span>
          <select className={selectClass} value={depthKey(depth)} onChange={(e) => setDepth(e.target.value === "full" ? Infinity : Number(e.target.value))}>
            {BAG_DEPTHS.map((d) => (
              <option key={depthKey(d)} value={depthKey(d)}>
                {depthName(d)}
              </option>
            ))}
          </select>
        </label>
        <div className="w-28">
          <Slider label={t("seed", "种子")} value={seed} min={1} max={BAG_SEEDS} step={1} onChange={setSeed} />
        </div>
        <div className="w-56">
          <Slider label={t("trees", "树的数量")} value={tree} min={1} max={BAG_TREES} step={1} onChange={setTree} />
        </div>
      </div>
      <p className="text-sm">
        {t(
          `Tree ${tree}'s bootstrap sample drew ${n} times from the ${n} training points and got ${distinct} distinct ones; the other ${n - distinct} are out of bag for it. Grown on that sample it has ${leaves} leaves. ${tree === 1 ? "On its own it gets" : `The vote of the first ${tree} trees gets`} ${pct(fresh)} of the ${BOOST_TEST_DRAWS * n} fresh points right; one tree of the same depth grown on all ${n} points gets ${pct(single.acc)}. Out-of-bag accuracy, where each training point is judged only by the trees that never saw it, is ${pct(oob)} over the ${curves.oobCovered[tree - 1]} points that have such a tree.`,
          `第 ${tree} 棵树的自助样本（bootstrap sample）从 ${n} 个训练点中抽了 ${n} 次，得到 ${distinct} 个不同的点；其余 ${n - distinct} 个对它来说是袋外（out of bag）的点。在这个样本上长成的树有 ${leaves} 片叶子。前 ${tree} 棵树的投票分对 ${BOOST_TEST_DRAWS * n} 个新样本中的 ${pct(fresh)}；在全部 ${n} 个点上长成的一棵同样深度的树分对 ${pct(single.acc)}。袋外准确率（每个训练点只由从没见过它的树来评判）在有这样的树的 ${curves.oobCovered[tree - 1]} 个点上为 ${pct(oob)}。`,
        )}
      </p>
      <div className="flex flex-wrap gap-3">
        <figure className="w-full max-w-sm space-y-1">
          <svg viewBox="0 0 300 300" className="aspect-square w-full border border-line bg-surface/50" role="img" aria-label={t(`The vote of the first ${tree} trees over the plane, with the training points sized by how often tree ${tree}'s sample drew them`, `前 ${tree} 棵树的投票在平面上的预测，训练点的大小表示第 ${tree} 棵树的样本抽到它的次数`)}>
            <g opacity={0.16} shapeRendering="crispEdges">
              {regions.map((c, i) => (
                <rect key={i} x={(i % N) * (300 / N)} y={Math.floor(i / N) * (300 / N)} width={300 / N + 0.3} height={300 / N + 0.3} fill={c > 0 ? POS : NEG} />
              ))}
            </g>
            {data.points.map((p, i) => {
              const c = bt.counts[i];
              const s = c === 0 ? 3 : 2.5 + 1.8 * c;
              const col = data.y[i] > 0 ? POS : NEG;
              const fill = c === 0 ? "none" : col;
              return data.y[i] > 0 ? <rect key={i} x={sx(p.x) - s} y={sy(p.y) - s} width={2 * s} height={2 * s} fill={fill} stroke={col} strokeWidth={1.2} opacity={0.85} /> : <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={s} fill={fill} stroke={col} strokeWidth={1.2} opacity={0.85} />;
            })}
          </svg>
          <figcaption className="flex flex-wrap gap-3 font-mono text-[11px] text-muted">
            <span className="flex items-center gap-1">
              <svg width="10" height="10" aria-hidden>
                <circle cx="5" cy="5" r="4" fill={NEG} />
              </svg>
              {t("class −1", "类别 −1")}
            </span>
            <span className="flex items-center gap-1">
              <svg width="10" height="10" aria-hidden>
                <rect x="1" y="1" width="8" height="8" fill={POS} />
              </svg>
              {t("class +1", "类别 +1")}
            </span>
            <span>{t("size: how many times this tree's sample drew the point; hollow: out of bag for this tree; shading: the vote of the trees so far", "大小：这棵树的样本抽到该点的次数；空心：对这棵树是袋外点；底色：到目前为止各棵树的投票")}</span>
          </figcaption>
        </figure>
        <figure className="min-w-0 flex-1 space-y-1">
          <figcaption className="font-mono text-[11px] text-muted">{t(`accuracy of the vote of the first t trees; dashed: one tree grown on all ${n} points`, `前 t 棵树投票的准确率；虚线：在全部 ${n} 个点上长成的一棵树`)}</figcaption>
          <div className="h-56 border border-line bg-surface/50 p-2">
            <ResponsiveContainer>
              <LineChart data={chart} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Accuracy as trees are added", "准确率随树的增加而变化")} desc={t("Fresh-point and out-of-bag accuracy of the vote of the first t bagged trees, for t from 1 to 100; the dashed line is one tree grown on all the training points." + CHART_KEYS.en, "前 t 棵装袋树投票在新样本和袋外点上的准确率，t 从 1 到 100；虚线是在全部训练点上长成的一棵树。" + CHART_KEYS.zh)}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                <XAxis dataKey="t" type="number" domain={[1, BAG_TREES]} ticks={[1, 25, 50, 75, 100]} stroke="var(--muted)" fontSize={11} label={{ value: t("trees t", "树的数量 t"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
                <YAxis domain={[0.7, 1]} ticks={[0.7, 0.8, 0.9, 1]} stroke="var(--muted)" fontSize={11} tickFormatter={(v: number) => `${Math.round(v * 100)}%`} />
                <Tooltip {...tooltipStyle} formatter={(v) => pct(Number(v))} />
                <Legend verticalAlign="top" height={24} wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
                <ReferenceLine y={single.acc} stroke="var(--muted)" strokeDasharray="4 3" />
                <ReferenceLine x={tree} stroke="var(--muted)" strokeDasharray="3 3" />
                <Line type="stepAfter" dataKey="fresh" name={t("fresh points", "新样本")} stroke="var(--series-2)" strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line type="stepAfter" dataKey="oob" name={t("out of bag", "袋外")} stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </figure>
      </div>
    </div>
  );
}

/** Fresh accuracy of one tree, one bootstrap tree and bagged ensembles, by data set and depth. */
export function BagTable() {
  const { t } = useT();
  const rows = useMemo(() => BOOST_KEYS.flatMap((k) => BAG_DEPTHS.map((d) => bagRow(k, d))), []);
  const name = (k: BoostKey) => (k === "box" ? t("square", "正方形") : k === "diagonal" ? t("diagonal", "对角线") : t("overlapping", "重叠"));
  const depthName = (d: number) => (Number.isFinite(d) ? String(d) : t("no limit", "不限"));
  const [one, ten, hundred] = BAG_TABLE_SIZES;
  return (
    <div className="space-y-2" data-bag-table={rows.map((r) => `${r.key}-${depthKey(r.depth)}:${pct(r.single)}/${r.bagged.map(pct).join("/")}/${pct(r.oob)}`).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("data", "数据")}</th>
              <th className="pr-3 font-normal">{t("depth", "深度")}</th>
              <th className="pr-3 font-normal">{t("leaves", "叶子")}</th>
              <th className="pr-3 font-normal">{t("one tree, all points", "一棵树，全部点")}</th>
              <th className="pr-3 font-normal">{t(`${one} bootstrap tree`, `${one} 棵自助树`)}</th>
              <th className="pr-3 font-normal">{t(`${ten} bagged`, `${ten} 棵装袋`)}</th>
              <th className="pr-3 font-normal">{t(`${hundred} bagged`, `${hundred} 棵装袋`)}</th>
              <th className="font-normal">{t("out of bag", "袋外")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.key}-${r.depth}`} className="border-t border-line">
                <td className="min-w-24 pr-3">{name(r.key)}</td>
                <td className="pr-3">{depthName(r.depth)}</td>
                <td className="pr-3">{r.leaves}</td>
                <td className="pr-3">{pct(r.single)}</td>
                {r.bagged.map((b, i) => (
                  <td key={i} className={`pr-3 ${i === r.bagged.length - 1 && b > r.single ? "text-accent" : ""}`}>
                    {pct(b)}
                  </td>
                ))}
                <td>{pct(r.oob)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Accuracy on ${BOOST_TEST_DRAWS * 100} fresh points except the last column; bagged columns and out-of-bag accuracy are averaged over seeds 1–${BAG_SEEDS}; "leaves" is the size of the tree grown on all points; accent: 100 bagged trees beat the single tree`,
          `除最后一列外均为 ${BOOST_TEST_DRAWS * 100} 个新样本上的准确率；装袋各列和袋外准确率是种子 1–${BAG_SEEDS} 的平均；“叶子”是在全部点上长成的树的大小；强调色：100 棵装袋树胜过单棵树`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "Bagging is not guaranteed to help. On the square, one full-depth tree grown on all 100 points gets 94.25%, and 100 bagged trees get 94.00%. Each bootstrap sample holds only about 63% of the distinct points (1 − (1 − 1/100)^100 ≈ 0.634), so a single bootstrap tree is worse, 90.75% on average; the vote wins that loss back but no more. Bagged stumps stay at 84.00% on the square however many there are, while 100 boosted stumps reach 98.75%: bagging averages away variance, but every stump is wrong in the same way, and boosting attacks that bias by fitting each stump to the previous ones' mistakes. Out-of-bag accuracy needs no held-out data; here it comes within 5 percentage points of the fresh accuracy in every row, but it rests on only 100 training points, so it is noisy.",
          "装袋并不保证有帮助。在正方形上，在全部 100 个点上长成的一棵完全深度的树分对 94.25%，100 棵装袋树分对 94.00%。每个自助样本只包含约 63% 的不同点（1 − (1 − 1/100)^100 ≈ 0.634），所以单棵自助树更差，平均 90.75%；投票把这部分损失补了回来，但仅此而已。在正方形上，无论装袋多少个决策桩，准确率都停在 84.00%，而 100 个提升的桩达到 98.75%：装袋平均掉的是方差，但每个桩都以同样的方式出错，提升则通过让每个桩去拟合前面桩的错误来对付这种偏差。袋外准确率不需要留出数据；这里每一行它与新样本准确率的差都在 5 个百分点以内，但它只基于 100 个训练点，所以噪声较大。",
        )}
      </p>
    </div>
  );
}

/** Bagging: many trees on bootstrap samples, combined by majority vote. */
export function BagLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-bag-lab>
      <h3 className="font-medium">{t("Bagging: many trees, each grown on a resampled training set", "装袋：许多棵树，每棵在重抽样的训练集上长成")}</h3>
      <p className="text-sm">
        {t(
          "A deep decision tree fits its training set closely, so a slightly different training set can give a very different tree. Bagging (bootstrap aggregating) uses that instability. Draw a bootstrap sample: n points from the n training points, with replacement, so some points appear several times and others not at all. Grow a tree on it. Repeat, and predict by majority vote. The trees here split on one coordinate at a time, choosing the threshold that leaves the two sides purest (lowest Gini impurity), and stop at the depth limit or when a node is pure. The points a tree's sample missed are out of bag for that tree, and voting on each training point with only those trees estimates fresh accuracy for free.",
          "一棵很深的决策树会紧密地拟合它的训练集，所以训练集稍有不同就可能长出很不一样的树。装袋（bagging，bootstrap aggregating）利用的正是这种不稳定。抽一个自助样本：从 n 个训练点中有放回地抽 n 个，所以有些点出现好几次，有些一次也不出现。在它上面长一棵树。重复这个过程，再用多数投票来预测。这里的树每次按一个坐标分裂，选择让两边最纯（基尼不纯度，Gini impurity，最低）的阈值，到达深度上限或节点已纯时停止。一棵树的样本没抽到的点对这棵树来说是袋外（out of bag）的点；对每个训练点只用这些树来投票，就能免费估计新样本上的准确率。",
        )}
      </p>
      <BagExplorer />
      <Predict
        question={{
          en: "On the diagonal, one stump gets 74.25% of the fresh points right and one tree with no depth limit gets 87.50%. Bag 100 of each. Which gains more?",
          zh: "在对角线上，一个决策桩分对 74.25% 的新样本，一棵不限深度的树分对 87.50%。各装袋 100 个。哪个提升更多？",
        }}
        options={[
          { en: "The stumps: weak learners have the most room to improve", zh: "决策桩：弱学习器提升空间最大" },
          { en: "The full-depth trees: their mistakes differ from sample to sample", zh: "不限深度的树：它们的错误随样本不同而不同" },
          { en: "Neither: a vote of copies of the same learner cannot beat the learner", zh: "都不会：同一学习器的副本投票不可能胜过学习器本身" },
          { en: "Both gain about the same", zh: "两者提升差不多" },
        ]}
        answer={1}
        explanation={{
          en: "The full-depth trees: 87.50% to 92.10%, averaged over 5 seeds, against 74.25% to 75.45% for the stumps. A full-depth tree follows its own sample's quirks, so trees grown on different samples make different mistakes and the vote cancels many of them: bagging reduces variance. A stump makes almost the same cut on every sample, so 100 of them vote almost like one, and their shared error, the bias of a single cut against a diagonal boundary, remains. The table shows the full-depth trees do not always gain.",
          zh: "不限深度的树：从 87.50% 升到 92.10%（5 个种子的平均），而决策桩只从 74.25% 升到 75.45%。不限深度的树会追随自己样本的特殊之处，所以在不同样本上长成的树犯不同的错误，投票抵消了其中很多：装袋降低的是方差。决策桩在每个样本上切的位置几乎相同，所以 100 个桩投票几乎就像一个桩，它们共同的错误（用一刀去切对角边界的偏差）仍然存在。表格显示不限深度的树并不总能提升。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <BagTable />}
    </div>
  );
}
