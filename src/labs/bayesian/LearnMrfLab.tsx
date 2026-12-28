"use client";
import { useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { MRF_EDGES } from "@/lib/algorithms/mrf";
import { avgLogLik, avgPseudoLik, dataset, fit, localSums, partition, ML_DATASETS, ML_J_MAX, ML_J_TRUES, ML_SEED, ML_SIZES, type LearnRow } from "@/lib/algorithms/learnMrf";
import { pairSums } from "@/lib/algorithms/mrf";
import { MrfGrid } from "./MrfLab";

/** learnRow(J_true, n) for every cell (estimates 4 d.p.); recomputed by a unit test. */
export const LEARN_MRF_RECORDED: LearnRow[] = [
  { jTrue: 0.25, n: 5, mlMean: 0.2529, mlSd: 0.0818, mlRmse: 0.0816, plMean: 0.2684, plSd: 0.0955, plRmse: 0.097, mlCapped: 0, plCapped: 0, mlCloser: 0.555 },
  { jTrue: 0.25, n: 20, mlMean: 0.2478, mlSd: 0.0422, mlRmse: 0.0422, plMean: 0.2502, plSd: 0.047, plRmse: 0.0469, mlCapped: 0, plCapped: 0, mlCloser: 0.555 },
  { jTrue: 0.25, n: 100, mlMean: 0.25, mlSd: 0.0177, mlRmse: 0.0177, plMean: 0.2508, plSd: 0.0205, plRmse: 0.0204, mlCapped: 0, plCapped: 0, mlCloser: 0.59 },
  { jTrue: 0.25, n: 500, mlMean: 0.2505, mlSd: 0.0083, mlRmse: 0.0083, plMean: 0.2507, plSd: 0.0093, plRmse: 0.0093, mlCapped: 0, plCapped: 0, mlCloser: 0.615 },
  { jTrue: 0.5, n: 5, mlMean: 0.5009, mlSd: 0.0724, mlRmse: 0.0722, plMean: 0.5182, plSd: 0.1096, plRmse: 0.1108, mlCapped: 0, plCapped: 0, mlCloser: 0.61 },
  { jTrue: 0.5, n: 20, mlMean: 0.5025, mlSd: 0.0354, mlRmse: 0.0354, plMean: 0.5103, plSd: 0.0518, plRmse: 0.0527, mlCapped: 0, plCapped: 0, mlCloser: 0.685 },
  { jTrue: 0.5, n: 100, mlMean: 0.5002, mlSd: 0.0157, mlRmse: 0.0157, plMean: 0.5007, plSd: 0.0219, plRmse: 0.0219, mlCapped: 0, plCapped: 0, mlCloser: 0.695 },
  { jTrue: 0.5, n: 500, mlMean: 0.5004, mlSd: 0.0079, mlRmse: 0.0079, plMean: 0.5004, plSd: 0.0098, plRmse: 0.0097, mlCapped: 0, plCapped: 0, mlCloser: 0.605 },
  { jTrue: 0.75, n: 5, mlMean: 1.0204, mlSd: 0.7393, mlRmse: 0.7855, plMean: 1.0971, plSd: 0.7999, plRmse: 0.8701, mlCapped: 24, plCapped: 29, mlCloser: 0.56 },
  { jTrue: 0.75, n: 20, mlMean: 0.7602, mlSd: 0.0698, mlRmse: 0.0704, plMean: 0.7606, plSd: 0.0978, plRmse: 0.0982, mlCapped: 0, plCapped: 0, mlCloser: 0.675 },
  { jTrue: 0.75, n: 100, mlMean: 0.7537, mlSd: 0.0251, mlRmse: 0.0253, plMean: 0.7531, plSd: 0.0329, plRmse: 0.033, mlCapped: 0, plCapped: 0, mlCloser: 0.615 },
  { jTrue: 0.75, n: 500, mlMean: 0.7509, mlSd: 0.0117, mlRmse: 0.0117, plMean: 0.7509, plSd: 0.0156, plRmse: 0.0156, mlCapped: 0, plCapped: 0, mlCloser: 0.58 },
];

const SHOWN = 8;
const DATASETS_SHOWN = 20;
const CURVE_JS = Array.from({ length: 76 }, (_, i) => +(i * 0.02).toFixed(2));
const PREDICT_N = 100;
const PREDICT_J = 0.5;
const rowAt = (rows: LearnRow[], j: number, n: number) => rows.find((r) => r.jTrue === j && r.n === n)!;

/** Fitting the coupling J from clean example images: exact maximum likelihood against pseudo-likelihood. */
export function LearnMrfLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const r = rowAt(LEARN_MRF_RECORDED, PREDICT_J, PREDICT_N);
  const ratio = r.plSd / r.mlSd;
  const answer = Math.abs(r.plMean - PREDICT_J) > 0.02 ? 0 : ratio > 1.15 ? 1 : 2;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-learn-mrf-lab>
      <h3 className="font-medium">{t("Learning a Markov network's coupling from example images", "从示例图像学习马尔可夫网络的耦合强度")}</h3>
      <p className="text-sm">
        {t(
          `So far J was given. Here it is learned from clean example images drawn exactly from the 4 × 4 grid model with a known J, so the estimates can be checked. A Bayesian network's tables are learned by counting, because each factor is already a normalised conditional probability. A Markov network's factors are not, and the normaliser Z(J) couples every factor to every other: the likelihood of the data depends on Z, which sums over all images. Maximum likelihood still has a clean answer: choose the J at which the model expects exactly as much neighbour agreement as the data show. Computing that expectation needs Z, which is exact here (65,536 images, grouped by their agreement sum S) but is out of reach for real images. Pseudo-likelihood avoids Z by multiplying every pixel's probability given its neighbours, which only needs the local rule.`,
          `到目前为止 J 都是给定的。这里从示例图像中学习它：这些干净图像是从已知 J 的 4 × 4 网格模型中精确抽出的，所以估计可以核对。贝叶斯网络的表靠计数学习，因为每个因子本身已经是归一化的条件概率。马尔可夫网络的因子不是，归一化常数 Z(J) 把每个因子与其他所有因子联系在一起：数据的似然取决于 Z，而 Z 要对所有图像求和。最大似然（maximum likelihood）仍有一个干净的答案：选这样的 J，使模型期望的相邻一致程度恰好等于数据中看到的。算这个期望需要 Z，这里可以精确求出（65,536 张图像，按一致和 S 分组），但对真实图像无法做到。伪似然（pseudo-likelihood）把每个像素在给定邻居时的概率相乘，从而避开 Z，只需要局部规则。`,
        )}
      </p>
      <TeX block>{"\\frac{1}{n}\\ln L(J) = J\\,\\bar S - \\ln Z(J), \\qquad \\frac{d}{dJ}\\frac{1}{n}\\ln L(J) = \\bar S - \\mathbb{E}_J[S]"}</TeX>
      <TeX block>{"\\frac{1}{n}\\ln \\mathrm{PL}(J) = \\frac{1}{n}\\sum_{x \\in \\mathcal{D}} \\sum_i \\ln \\sigma\\Big(2J\\,x_i \\sum_{j \\in N(i)} x_j\\Big)"}</TeX>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `S = Σ x_i·x_j over the ${MRF_EDGES.length} neighbouring pairs (agreements minus disagreements); S̄: its mean over the n training images 𝒟; E_J[S]: its expectation under the model, the derivative of ln Z(J). The second derivative of ln L is −n·Var_J[S] < 0, so there is one maximum, where E_J[S] = S̄. σ(z) = 1/(1 + e^(−z)); each term is the exact conditional of pixel i given its neighbours, so no Z appears. Both are searched on [−3, ${ML_J_MAX}]: if every training image has the largest possible S (all one colour), both maxima run off to infinity and the estimates stop at the cap; pseudo-likelihood also runs off whenever no pixel in any image disagrees with more than half of its neighbours.`,
          `S = Σ x_i·x_j，对 ${MRF_EDGES.length} 对相邻像素求和（一致数减不一致数）；S̄：它在 n 张训练图像 𝒟 上的平均；E_J[S]：它在模型下的期望，也就是 ln Z(J) 的导数。ln L 的二阶导数为 −n·Var_J[S] < 0，所以只有一个最大值，在 E_J[S] = S̄ 处。σ(z) = 1/(1 + e^(−z))；每一项都是像素 i 在给定邻居时的精确条件概率，所以不出现 Z。两者都在 [−3, ${ML_J_MAX}] 上搜索：如果每张训练图像的 S 都取最大可能值（全是一种颜色），两个最大值都会跑到无穷大，估计停在上限处；只要任何图像中都没有像素与超过一半的邻居不一致，伪似然也会跑到无穷大。`,
        )}
      </p>
      <LearnMrfExplorer />
      <Predict
        question={{
          en: `Over ${ML_DATASETS} datasets of ${PREDICT_N} images each, drawn with J = ${PREDICT_J}, how do the two estimators compare?`,
          zh: `在 ${ML_DATASETS} 个各含 ${PREDICT_N} 张图像、以 J = ${PREDICT_J} 抽出的数据集上，两种估计量相比如何？`,
        }}
        options={[
          { en: "Pseudo-likelihood centres on the wrong J", zh: "伪似然的中心偏离真实的 J" },
          { en: "Both centre on the true J; pseudo-likelihood spreads more", zh: "两者都以真实的 J 为中心；伪似然更分散" },
          { en: "Both centre on the true J with the same spread", zh: "两者都以真实的 J 为中心，分散程度相同" },
        ]}
        answer={answer}
        explanation={{
          en: `Both centre on the true J (means ${r.mlMean.toFixed(4)} and ${r.plMean.toFixed(4)}), but pseudo-likelihood's estimates spread more: standard deviation ${r.plSd.toFixed(4)} against ${r.mlSd.toFixed(4)}, ${Math.round(100 * (ratio - 1))}% wider, so it would need about ${(ratio * ratio).toFixed(2)} times as many images for the same precision. Pseudo-likelihood is consistent, because each conditional is exact, but it scores each pixel as if its neighbours were known for certain, which throws away the information in how whole images vary. Maximum likelihood uses all of it, at the price of Z.`,
          zh: `两者都以真实的 J 为中心（均值 ${r.mlMean.toFixed(4)} 和 ${r.plMean.toFixed(4)}），但伪似然的估计更分散：标准差 ${r.plSd.toFixed(4)}，最大似然为 ${r.mlSd.toFixed(4)}，宽 ${Math.round(100 * (ratio - 1))}%，所以要达到同样的精度，它大约需要 ${(ratio * ratio).toFixed(2)} 倍的图像。伪似然是一致的，因为每个条件概率都是精确的，但它在给每个像素打分时把邻居当作确定已知，丢掉了整张图像如何变化所含的信息。最大似然用上了全部信息，代价是要算 Z。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <LearnMrfTable />}
    </div>
  );
}

/** One training set: its first images, both objective curves, and both estimates. */
export function LearnMrfExplorer({ initialJ = 1, initialN = 1, initialSet = 0 }: { initialJ?: number; initialN?: number; initialSet?: number }) {
  const { t } = useT();
  const [ji, setJi] = useState(initialJ);
  const [ni, setNi] = useState(initialN);
  const [d, setD] = useState(initialSet);
  const jTrue = ML_J_TRUES[ji];
  const n = ML_SIZES[ni];
  const images = dataset(jTrue, n, d);
  const f = fit(images);
  const locals = localSums(images);
  const ll = CURVE_JS.map((J) => avgLogLik(J, f.sBar));
  const pl = CURVE_JS.map((J) => avgPseudoLik(J, locals, n));
  const llTop = Math.max(...ll, avgLogLik(Math.min(f.ml, 1.5), f.sBar));
  const plTop = Math.max(...pl, avgPseudoLik(Math.min(f.pl, 1.5), locals, n));
  const data = CURVE_JS.map((J, i) => ({ J, ll: +(ll[i] - llTop).toFixed(4), pl: +(pl[i] - plTop).toFixed(4) }));
  const mlCapped = f.ml >= ML_J_MAX;
  const plOnly = !mlCapped && f.pl >= ML_J_MAX;
  const expectedAtTrue = partition(jTrue).mean;
  return (
    <div className="space-y-2 border border-line p-3" data-learn-mrf={`${jTrue}|${n}|${d + 1}|${f.sBar.toFixed(3)}|${f.ml.toFixed(4)}|${f.pl.toFixed(4)}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("true J", "真实 J")}</span>
          <select className={`${selectClass} max-w-full`} value={ji} onChange={(e) => setJi(Number(e.target.value))}>
            {ML_J_TRUES.map((j, i) => (
              <option key={j} value={i}>
                {j}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("training images", "训练图像数")}</span>
          <select className={`${selectClass} max-w-full`} value={ni} onChange={(e) => setNi(Number(e.target.value))}>
            {ML_SIZES.map((s, i) => (
              <option key={s} value={i}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <Slider label={t("training set", "训练集")} value={d} min={0} max={DATASETS_SHOWN - 1} onChange={setD} format={(v) => t(`${v + 1} (seed ${ML_SEED + 1000 * (4 * ji + ni) + v + 1})`, `${v + 1}（种子 ${ML_SEED + 1000 * (4 * ji + ni) + v + 1}）`)} />
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        {images.slice(0, SHOWN).map((s, i) => (
          <MrfGrid key={i} label={t(`image ${i + 1}: S = ${pairSums()[s]}`, `图像 ${i + 1}：S = ${pairSums()[s]}`)} mask={s} truth={s} />
        ))}
      </div>
      <div className="h-56 w-full">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 14, left: 4 }} title={t("Log-likelihood and log pseudo-likelihood against J", "对数似然与对数伪似然随 J 的变化")} desc={t("For the chosen training set: the average log-likelihood per image and the average log pseudo-likelihood per image as J runs from 0 to 1.5, each shifted so that its maximum is 0; the vertical line marks the true J." + CHART_KEYS.en, "对选定的训练集：每张图像的平均对数似然和平均对数伪似然在 J 从 0 到 1.5 时的变化，各自平移使最大值为 0；竖线标出真实的 J。" + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
            <XAxis dataKey="J" type="number" domain={[0, 1.5]} stroke="var(--muted)" fontSize={11} label={{ value: t("coupling J", "耦合 J"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={["auto", 0]} stroke="var(--muted)" fontSize={11} label={{ value: t("minus its maximum", "减去最大值"), angle: -90, position: "insideLeft", fill: "var(--muted)", fontSize: 11, dy: 50 }} />
            <Tooltip {...tooltipStyle} labelFormatter={(l) => `J = ${l}`} />
            <Legend verticalAlign="top" itemSorter={null} wrapperStyle={{ fontSize: 11, paddingBottom: 6 }} formatter={(value) => <span style={{ color: "var(--text)" }}>{value}</span>} />
            <ReferenceLine x={jTrue} stroke="var(--muted)" strokeDasharray="3 3" />
            <Line dataKey="ll" name={t("log-likelihood per image", "每张图像的对数似然")} stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line dataKey="pl" name={t("log pseudo-likelihood per image", "每张图像的对数伪似然")} stroke="var(--series-2)" strokeWidth={2} strokeDasharray="5 3" dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `the first ${Math.min(SHOWN, n)} of ${n} images, drawn exactly from the model; each curve is shifted so its maximum is 0, so the two share an axis without implying they are on the same scale elsewhere; each peaks at its own estimate (the pseudo-likelihood's curvature does not give its estimate's spread, which is why the table measures the spread directly)`,
          `${n} 张图像中的前 ${Math.min(SHOWN, n)} 张，都从模型中精确抽出；每条曲线都平移使最大值为 0，所以两者可以共用一条轴，但这并不表示它们在别处同尺度；每条曲线在各自的估计处达到峰值（伪似然的曲率并不给出其估计的分散程度，所以下表直接测量分散程度）`,
        )}
      </p>
      <p className="text-sm">
        {plOnly
          ? t(
              `Pseudo-likelihood runs off to the cap of ${ML_J_MAX} here, while maximum likelihood stays at J = ${f.ml.toFixed(4)}: in every image no pixel disagrees with more than half of its neighbours, so raising J makes every pixel's conditional more likely and the pseudo-likelihood keeps rising. The full likelihood also counts ln Z, which grows with J and stops it.`,
              `这里伪似然跑到了上限 ${ML_J_MAX}，而最大似然停在 J = ${f.ml.toFixed(4)}：每张图像中都没有像素与超过一半的邻居不一致，所以增大 J 会让每个像素的条件概率都更大，伪似然一直上升。完整的似然还计入了 ln Z，它随 J 增长，把估计拦住了。`,
            )
          : mlCapped
          ? t(
              `Every image in this set has the largest possible agreement (S = ${MRF_EDGES.length}, all one colour), so no finite J explains the data best: both curves keep rising and the estimates stop at the cap of ${ML_J_MAX}. With few images at strong coupling this happens often, and it drags the average estimate far above the truth.`,
              `这个集合中每张图像的一致和都取最大值（S = ${MRF_EDGES.length}，全是一种颜色），所以没有哪个有限的 J 能最好地解释数据：两条曲线一直上升，估计停在上限 ${ML_J_MAX}。强耦合下图像很少时这种情况经常发生，并把平均估计拉到远高于真实值。`,
            )
          : t(
              `The training images agree on S̄ = ${f.sBar.toFixed(3)} pairs on average, while the true model expects ${expectedAtTrue.toFixed(3)}. Maximum likelihood picks the J at which the model expects exactly S̄: J = ${f.ml.toFixed(4)}. Pseudo-likelihood picks J = ${f.pl.toFixed(4)} without ever computing Z. The truth is ${jTrue}.`,
              `训练图像平均一致 S̄ = ${f.sBar.toFixed(3)} 对，而真实模型期望 ${expectedAtTrue.toFixed(3)}。最大似然选出使模型期望恰好为 S̄ 的 J：J = ${f.ml.toFixed(4)}。伪似然不计算 Z，选出 J = ${f.pl.toFixed(4)}。真实值为 ${jTrue}。`,
            )}
      </p>
    </div>
  );
}

/** Bias and spread of both estimators by true J and dataset size. */
export function LearnMrfTable({ rows = LEARN_MRF_RECORDED }: { rows?: LearnRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const a = rowAt(rows, 0.25, 500);
  const b = rowAt(rows, 0.5, 500);
  const c = rowAt(rows, 0.75, 500);
  const few = rowAt(rows, 0.75, 5);
  const eff = (r: LearnRow) => ((r.plSd / r.mlSd) ** 2).toFixed(2);
  return (
    <div className="space-y-2" data-learn-mrf-table={rows.map((r) => `${r.jTrue}/${r.n}:${r.mlSd}/${r.plSd}/${r.mlCapped}/${r.plCapped}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Coupling estimates table", "耦合估计表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={head}>{t("true J", "真实 J")}</th>
              <th className={head}>{t("images", "图像数")}</th>
              <th className={head}>{t("ML mean", "ML 均值")}</th>
              <th className={head}>{t("ML spread", "ML 标准差")}</th>
              <th className={head}>{t("PL mean", "PL 均值")}</th>
              <th className={head}>{t("PL spread", "PL 标准差")}</th>
              <th className={head}>{t("ML closer", "ML 更近")}</th>
              <th className={head}>{t("ML at the cap", "ML 到达上限")}</th>
              <th className={head}>{t("PL at the cap", "PL 到达上限")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.jTrue}/${r.n}`} className="border-t border-line">
                <td className={cell}>{r.jTrue}</td>
                <td className={cell}>{r.n}</td>
                <td className={cell}>{r.mlMean.toFixed(4)}</td>
                <td className={`${cell} ${r.mlSd < r.plSd ? "text-accent" : ""}`}>{r.mlSd.toFixed(4)}</td>
                <td className={cell}>{r.plMean.toFixed(4)}</td>
                <td className={`${cell} ${r.plSd < r.mlSd ? "text-accent" : ""}`}>{r.plSd.toFixed(4)}</td>
                <td className={cell}>{`${Math.round(100 * r.mlCloser)}%`}</td>
                <td className={cell}>{r.mlCapped}</td>
                <td className={cell}>{r.plCapped}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${ML_DATASETS} seeded datasets per row, each of n images drawn exactly from the model; ML: maximum likelihood with exact Z; PL: maximum pseudo-likelihood; spread: standard deviation of the estimates; ML closer: share of datasets where the ML estimate is nearer the truth; at the cap: datasets where that estimate stopped at J = ${ML_J_MAX}; highlighted: the smaller spread`,
          `每行 ${ML_DATASETS} 个带种子的数据集，每个含 n 张从模型精确抽出的图像；ML：用精确 Z 的最大似然；PL：最大伪似然；标准差：估计值的标准差；ML 更近：ML 估计更接近真实值的数据集比例；到达上限：该估计停在 J = ${ML_J_MAX} 的数据集数；高亮：较小的标准差`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `Both estimators home in on the truth as the data grow, with spreads shrinking roughly as 1/√n (at J = 0.5, ML ${rowAt(rows, 0.5, 20).mlSd.toFixed(4)} with 20 images and ${b.mlSd.toFixed(4)} with 500). Maximum likelihood is tighter in every row with usable data, and the gap grows with the coupling: with 500 images pseudo-likelihood needs about ${eff(a)} times as many images to match it at J = 0.25, ${eff(b)} at J = 0.5 and ${eff(c)} at J = 0.75. Stronger coupling makes each pixel more predictable from its neighbours, so a score built from those conditionals sees less of what distinguishes one J from another. With only ${few.n} images at J = 0.75, ${few.mlCapped} of ${ML_DATASETS} datasets were all one colour, so both estimates hit the cap; pseudo-likelihood also hit it on ${few.plCapped - few.mlCapped} more, where no pixel disagreed with most of its neighbours. The means (${few.mlMean.toFixed(3)} and ${few.plMean.toFixed(3)}) say more about that failure than about either method. With small data, a prior on J, as in Bayesian estimation, would keep such datasets from producing an infinite coupling.`,
          `随着数据增多，两种估计量都逼近真实值，标准差大致按 1/√n 缩小（J = 0.5 时，ML 在 20 张图像时为 ${rowAt(rows, 0.5, 20).mlSd.toFixed(4)}，500 张时为 ${b.mlSd.toFixed(4)}）。在每个数据可用的行中最大似然都更紧，而且差距随耦合增大：有 500 张图像时，伪似然要达到同样精度，在 J = 0.25 时大约需要 ${eff(a)} 倍的图像，J = 0.5 时 ${eff(b)} 倍，J = 0.75 时 ${eff(c)} 倍。耦合越强，每个像素越能由邻居预测，所以由这些条件概率构成的得分看到的、区分不同 J 的信息就越少。J = 0.75 时只有 ${few.n} 张图像，${ML_DATASETS} 个数据集中有 ${few.mlCapped} 个全是一种颜色，所以两个估计都到达上限；伪似然还在另外 ${few.plCapped - few.mlCapped} 个数据集上到达上限，那里没有哪个像素与多数邻居不一致。此时的均值（${few.mlMean.toFixed(3)} 和 ${few.plMean.toFixed(3)}）反映的是这种失败，而不是哪种方法更好。数据少时，像贝叶斯估计那样给 J 一个先验，就能避免这样的数据集得出无穷大的耦合。`,
        )}
      </p>
    </div>
  );
}
