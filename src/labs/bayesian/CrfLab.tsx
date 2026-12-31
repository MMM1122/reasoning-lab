"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { crfMarginals, readImage, testPair, trainingSet, trueWeights, wrongPixels, CRF_DATASETS, CRF_J_TRUE, CRF_METHODS, CRF_NOISE, CRF_SEED, CRF_SIZES, CRF_SOURCES, CRF_TEST, FITTERS, type CrfMethod, type CrfRow, type CrfSource } from "@/lib/algorithms/crf";
import { MrfGrid } from "./MrfLab";

/** crfRow(source, n) for every cell (weights 3 d.p., errors 4 d.p.), and the reference errors; recomputed by a unit test. */
export const CRF_RECORDED: CrfRow[] = [
  { source: "symmetric", n: 5, weights: { crf: [0.57, 0.805, 0.007], symmetric: [0.514, 0.664, 0], twoRate: [0.514, 0.683, 0.004] }, errors: { crf: 2.7523, symmetric: 2.5707, twoRate: 2.667 }, crfWins: 5, crfLosses: 24 },
  { source: "symmetric", n: 20, weights: { crf: [0.51, 0.711, 0.016], symmetric: [0.506, 0.7, 0], twoRate: [0.506, 0.701, 0.014] }, errors: { crf: 2.5353, symmetric: 2.503, twoRate: 2.5087 }, crfWins: 9, crfLosses: 17 },
  { source: "symmetric", n: 100, weights: { crf: [0.499, 0.698, 0.002], symmetric: [0.498, 0.69, 0], twoRate: [0.498, 0.691, 0.002] }, errors: { crf: 2.4957, symmetric: 2.4967, twoRate: 2.4927 }, crfWins: 13, crfLosses: 16 },
  { source: "asymmetric", n: 5, weights: { crf: [0.517, 1.612, 1.067], symmetric: [0.484, 0.699, 0], twoRate: [0.484, 1.565, 1.15] }, errors: { crf: 2.2493, symmetric: 3.5967, twoRate: 3.0753 }, crfWins: 30, crfLosses: 0 },
  { source: "asymmetric", n: 20, weights: { crf: [0.504, 0.928, 0.415], symmetric: [0.501, 0.701, 0], twoRate: [0.501, 0.913, 0.405] }, errors: { crf: 2.121, symmetric: 3.5793, twoRate: 2.1033 }, crfWins: 30, crfLosses: 0 },
  { source: "asymmetric", n: 100, weights: { crf: [0.508, 0.922, 0.41], symmetric: [0.505, 0.703, 0], twoRate: [0.505, 0.916, 0.407] }, errors: { crf: 2.0583, symmetric: 3.577, twoRate: 2.0553 }, crfWins: 30, crfLosses: 0 },
];
export const CRF_REFERENCE: Record<CrfSource, { noisy: number; truth: number }> = { symmetric: { noisy: 3.21, truth: 2.48 }, asymmetric: { noisy: 3.35, truth: 2.04 } };

const SETS_SHOWN = 20;
const TESTS_SHOWN = 20;
const f3 = (v: number) => v.toFixed(3);
const cellOf = (rows: CrfRow[], source: CrfSource, n: number) => rows.find((r) => r.source === source && r.n === n)!;

function useLabels() {
  const { t } = useT();
  const method: Record<CrfMethod, string> = {
    crf: t("CRF (conditional)", "CRF（条件训练）"),
    symmetric: t("joint, one flip rate", "联合，一个翻转率"),
    twoRate: t("joint, two flip rates", "联合，两个翻转率"),
  };
  const source: Record<CrfSource, string> = {
    symmetric: t("symmetric noise (20% each way)", "对称噪声（两个方向各 20%）"),
    asymmetric: t("lopsided noise (35% light→dark, 5% dark→light)", "不对称噪声（亮→暗 35%，暗→亮 5%）"),
  };
  return { method, source };
}

/** Conditional random fields: weights learned to predict the clean image from the noisy one, against joint models. */
export function CrfLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const r = cellOf(CRF_RECORDED, "asymmetric", 100);
  const gap = r.errors.symmetric - r.errors.crf;
  const answer = gap > 0.1 ? 2 : gap < -0.1 ? 0 : 1;
  const tw = trueWeights("asymmetric");
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-crf-lab>
      <h3 className="font-medium">{t("Conditional random fields: training to predict the clean image", "条件随机场：为预测干净图像而训练")}</h3>
      <p className="text-sm">
        {t(
          `The labs above wrote the posterior over clean images as a prior times a noise model, P(x | y) ∝ P(x)·P(y | x), and learned the two parts separately. A conditional random field (CRF) skips the story of how the noisy image arose. It writes P(x | y) directly as a Markov network over x whose factors may look at y, and learns its weights from (clean, noisy) training pairs by making the clean images as probable as possible given their noisy versions. Here the CRF has three weights: J for neighbour agreement, h for agreeing with the observation, and b for a pull towards light pixels. The joint models fit the prior's J on the clean images alone and the noise by counting flips, either with one flip rate (the noise model used above) or with separate rates for light and dark pixels. Every posterior is exact, so differences come from the training, not from approximate inference.`,
          `上面的实验把干净图像的后验写成先验乘以噪声模型，P(x | y) ∝ P(x)·P(y | x)，并分别学习这两部分。条件随机场（conditional random field，CRF）跳过带噪图像如何产生的故事。它直接把 P(x | y) 写成 x 上的马尔可夫网络，其因子可以查看 y，并从（干净，带噪）训练对中学习权重，使干净图像在给定其带噪版本时尽可能可能。这里的 CRF 有三个权重：相邻一致的 J、与观测一致的 h，以及偏向亮像素的 b。联合模型只用干净图像拟合先验的 J，再通过计数翻转来拟合噪声，要么用一个翻转率（上面用的噪声模型），要么对亮像素和暗像素分别用不同的翻转率。每个后验都是精确的，所以差异来自训练，而不是近似推断。`,
        )}
      </p>
      <TeX block>{"P(x \\mid y) = \\frac{1}{Z(y)} \\exp\\Big(J \\sum_{(i,j)} x_i x_j + h \\sum_i x_i y_i + b \\sum_i x_i\\Big)"}</TeX>
      <TeX block>{"\\frac{\\partial}{\\partial h} \\sum_{(x, y) \\in \\mathcal{D}} \\ln P(x \\mid y) = \\sum_{(x, y) \\in \\mathcal{D}} \\Big(\\sum_i x_i y_i - \\mathbb{E}\\big[\\textstyle\\sum_i x_i y_i \\mid y\\big]\\Big)"}</TeX>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `𝒟: the training pairs; Z(y): a separate normaliser for each noisy image, summing over all 65,536 clean images; the gradient for each weight is its feature in the training pairs minus its expectation under the model given each pair's y, and the objective is concave, so Newton's method finds the one maximum. With flip rates ε₊ for light pixels and ε₋ for dark, the noise contributes ½·x_i·L(y_i) with L(+1) = ln((1 − ε₊)/ε₋) and L(−1) = ln(ε₊/(1 − ε₋)), which is h = (L(+1) − L(−1))/4 and b = (L(+1) + L(−1))/4. For the lopsided noise here that gives J = ${CRF_J_TRUE}, h = ${f3(tw[1])}, b = ${f3(tw[2])}; one flip rate forces b = 0.`,
          `𝒟：训练对；Z(y)：每张带噪图像各自的归一化常数，对全部 65,536 张干净图像求和；每个权重的梯度是它的特征在训练对中的值减去在给定各训练对 y 时模型下的期望，目标函数是凹的，所以牛顿法能找到唯一的最大值。若亮像素的翻转率为 ε₊、暗像素为 ε₋，噪声贡献 ½·x_i·L(y_i)，其中 L(+1) = ln((1 − ε₊)/ε₋)，L(−1) = ln(ε₊/(1 − ε₋))，也就是 h = (L(+1) − L(−1))/4，b = (L(+1) + L(−1))/4。对这里的不对称噪声，这给出 J = ${CRF_J_TRUE}、h = ${f3(tw[1])}、b = ${f3(tw[2])}；只用一个翻转率则强制 b = 0。`,
        )}
      </p>
      <CrfExplorer />
      <Predict
        question={{
          en: `With lopsided noise and ${r.n} training pairs, which leaves fewer wrong pixels on the test images: the joint model with one flip rate (the model used above), or the CRF?`,
          zh: `在不对称噪声、${r.n} 个训练对的情况下，哪种方法在测试图像上错的像素更少：只用一个翻转率的联合模型（上面用的模型），还是 CRF？`,
        }}
        options={[
          { en: "The joint model with one flip rate", zh: "一个翻转率的联合模型" },
          { en: "About the same", zh: "差不多" },
          { en: "The CRF", zh: "CRF" },
        ]}
        answer={answer}
        explanation={{
          en: `The CRF: ${r.errors.crf.toFixed(3)} wrong pixels per image against ${r.errors.symmetric.toFixed(3)} for the joint model with one flip rate, which is worse than not cleaning at all (${CRF_REFERENCE.asymmetric.noisy.toFixed(2)}). Its noise model treats a dark observation as just as reliable as a light one, but here 35% of light pixels turn dark, so dark observations deserve much less trust; smoothing with the wrong trust erases true light pixels. The CRF never states a noise model: its weight b simply settles where predicting x from y works best (${f3(r.weights.crf[2])}, close to the ${f3(tw[2])} the true noise implies). The joint model with two flip rates also gets it right (${r.errors.twoRate.toFixed(3)}), because its noise model happens to be correct.`,
          zh: `CRF：每张图像错 ${r.errors.crf.toFixed(3)} 个像素，一个翻转率的联合模型错 ${r.errors.symmetric.toFixed(3)} 个，比完全不清理还差（${CRF_REFERENCE.asymmetric.noisy.toFixed(2)}）。它的噪声模型把暗的观测看得和亮的观测一样可靠，但这里 35% 的亮像素变暗了，所以暗的观测远不值得那么信任；用错误的信任度去平滑，会抹掉真实的亮像素。CRF 从不声明噪声模型：它的权重 b 就停在由 y 预测 x 效果最好的地方（${f3(r.weights.crf[2])}，接近真实噪声所对应的 ${f3(tw[2])}）。两个翻转率的联合模型也做对了（${r.errors.twoRate.toFixed(3)}），因为它的噪声模型恰好是正确的。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <CrfTable />}
    </div>
  );
}

/** One training set and one test image: the learned weights and each method's marginals. */
export function CrfExplorer({ initialSource = 1, initialN = 1, initialSet = 0, initialTest = 11 }: { initialSource?: number; initialN?: number; initialSet?: number; initialTest?: number }) {
  const { t } = useT();
  const labels = useLabels();
  const [si, setSi] = useState(initialSource);
  const [ni, setNi] = useState(initialN);
  const [d, setD] = useState(initialSet);
  const [k, setK] = useState(initialTest);
  const source = CRF_SOURCES[si];
  const n = CRF_SIZES[ni];
  const pairs = trainingSet(source, n, d);
  const fits = CRF_METHODS.map((m) => FITTERS[m](pairs));
  const { x, y } = testPair(source, k);
  const marg = fits.map((f) => crfMarginals(y, f.w));
  const errs = marg.map((m) => wrongPixels(readImage(m, y), x));
  const tw = trueWeights(source);
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  return (
    <div className="space-y-2 border border-line p-3" data-crf={`${source}|${n}|${d + 1}|${k + 1}|${fits.map((f) => f.w.map(f3).join(",")).join("|")}|${errs.join(",")}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("noise", "噪声")}</span>
          <select className={`${selectClass} max-w-full`} value={si} onChange={(e) => setSi(Number(e.target.value))}>
            {CRF_SOURCES.map((s, i) => (
              <option key={s} value={i}>
                {labels.source[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("training pairs", "训练对数")}</span>
          <select className={`${selectClass} max-w-full`} value={ni} onChange={(e) => setNi(Number(e.target.value))}>
            {CRF_SIZES.map((s, i) => (
              <option key={s} value={i}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("test image", "测试图像")}</span>
          <select className={`${selectClass} max-w-full`} value={k} onChange={(e) => setK(Number(e.target.value))}>
            {Array.from({ length: TESTS_SHOWN }, (_, i) => (
              <option key={i} value={i}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <Slider label={t("CRF training set", "CRF 训练集")} value={d} min={0} max={SETS_SHOWN - 1} onChange={setD} format={(v) => t(`${v + 1} (seed ${CRF_SEED + 1000 * (3 * si + ni) + v + 1})`, `${v + 1}（种子 ${CRF_SEED + 1000 * (3 * si + ni) + v + 1}）`)} />
        </div>
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Learned weights", "学到的权重")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className={`${head} min-w-36`}>{t("method", "方法")}</th>
              <th className={head}>J</th>
              <th className={head}>h</th>
              <th className={head}>b</th>
              <th className={head}>{t("wrong on this test image", "本图错的个数")}</th>
            </tr>
          </thead>
          <tbody>
            {CRF_METHODS.map((m, i) => (
              <tr key={m} className="border-t border-line">
                <td className={cell}>{labels.method[m]}</td>
                {fits[i].w.map((v, j) => (
                  <td key={j} className={cell}>
                    {f3(v)}
                  </td>
                ))}
                <td className={cell}>{errs[i]}</td>
              </tr>
            ))}
            <tr className="border-t border-line text-muted">
              <td className={cell}>{t("implied by the true source", "真实来源对应的值")}</td>
              {tw.map((v, j) => (
                <td key={j} className={cell}>
                  {f3(v)}
                </td>
              ))}
              <td className={cell} />
            </tr>
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-3">
        <MrfGrid label={t("clean test image", "干净的测试图像")} mask={x} truth={x} />
        <MrfGrid label={t(`noisy: ${wrongPixels(x, y)} wrong`, `带噪：错 ${wrongPixels(x, y)} 个`)} mask={y} truth={x} />
        {CRF_METHODS.map((m, i) => (
          <MrfGrid key={m} label={t(`${labels.method[m]}: ${errs[i]} wrong`, `${labels.method[m]}：错 ${errs[i]} 个`)} shades={marg[i]} truth={x} />
        ))}
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `clean images drawn exactly from the grid model with J = ${CRF_J_TRUE}; light pixels flip with probability ${CRF_NOISE[source].up} and dark ones with ${CRF_NOISE[source].down}; shading as above; every method's marginals are exact for its own weights`,
          `干净图像从 J = ${CRF_J_TRUE} 的网格模型中精确抽出；亮像素以概率 ${CRF_NOISE[source].up} 翻转，暗像素以 ${CRF_NOISE[source].down} 翻转；阴影同上；每种方法的边缘概率对它自己的权重都是精确的`,
        )}
      </p>
    </div>
  );
}

/** Test errors and learned weights by noise source and training size. */
export function CrfTable({ rows = CRF_RECORDED }: { rows?: CrfRow[] }) {
  const { t } = useT();
  const labels = useLabels();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const sym5 = cellOf(rows, "symmetric", 5);
  const sym100 = cellOf(rows, "symmetric", 100);
  const asy5 = cellOf(rows, "asymmetric", 5);
  const asy100 = cellOf(rows, "asymmetric", 100);
  return (
    <div className="space-y-2" data-crf-table={rows.map((r) => `${r.source}/${r.n}:${CRF_METHODS.map((m) => r.errors[m]).join("/")}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Conditional and joint training table", "条件训练与联合训练表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-36`}>{t("noise", "噪声")}</th>
              <th className={head}>{t("pairs", "训练对")}</th>
              {CRF_METHODS.map((m) => (
                <th key={m} className={head}>
                  {t(`wrong: ${labels.method[m]}`, `错：${labels.method[m]}`)}
                </th>
              ))}
              {CRF_METHODS.map((m) => (
                <th key={m} className={head}>
                  {t(`b: ${labels.method[m]}`, `b：${labels.method[m]}`)}
                </th>
              ))}
              <th className={head}>{t("CRF better / worse than one rate", "CRF 优于 / 劣于一个翻转率")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const low = Math.min(...CRF_METHODS.map((m) => r.errors[m]));
              return (
                <tr key={`${r.source}/${r.n}`} className="border-t border-line">
                  <td className={cell}>{r.source === "symmetric" ? t("symmetric", "对称") : t("lopsided", "不对称")}</td>
                  <td className={cell}>{r.n}</td>
                  {CRF_METHODS.map((m) => (
                    <td key={m} className={`${cell} ${r.errors[m] === low ? "text-accent" : ""}`}>
                      {r.errors[m].toFixed(3)}
                    </td>
                  ))}
                  {CRF_METHODS.map((m) => (
                    <td key={m} className={cell}>
                      {f3(r.weights[m][2])}
                    </td>
                  ))}
                  <td className={cell}>{`${r.crfWins} / ${r.crfLosses}`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${CRF_DATASETS} seeded training sets per row, each scored on the same ${CRF_TEST} test pairs; wrong: mean wrong pixels per test image after reading the exact marginals at ½; b: mean learned colour weight; CRF better / worse: training sets where the CRF's test error is below / above the one-rate joint model's; highlighted: the fewest wrong pixels in the row. For reference, the noisy image itself has ${CRF_REFERENCE.symmetric.noisy.toFixed(2)} wrong pixels with symmetric noise and ${CRF_REFERENCE.asymmetric.noisy.toFixed(2)} with lopsided noise, and the true weights leave ${CRF_REFERENCE.symmetric.truth.toFixed(2)} and ${CRF_REFERENCE.asymmetric.truth.toFixed(2)}.`,
          `每行 ${CRF_DATASETS} 个带种子的训练集，都在同样的 ${CRF_TEST} 个测试对上评分；错：按 ½ 读取精确边缘概率后每张测试图像错的像素数的平均；b：学到的颜色权重的平均；CRF 优于 / 劣于：CRF 的测试误差低于 / 高于一个翻转率联合模型的训练集数；高亮：该行错的像素最少。作为参照，带噪图像本身在对称噪声下错 ${CRF_REFERENCE.symmetric.noisy.toFixed(2)} 个，在不对称噪声下错 ${CRF_REFERENCE.asymmetric.noisy.toFixed(2)} 个；真实权重分别错 ${CRF_REFERENCE.symmetric.truth.toFixed(2)} 和 ${CRF_REFERENCE.asymmetric.truth.toFixed(2)} 个。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `When the joint model's assumptions are true (symmetric noise), it is the better choice with little data: with ${sym5.n} pairs it leaves ${sym5.errors.symmetric.toFixed(3)} wrong pixels against ${sym5.errors.crf.toFixed(3)} for the CRF, which loses on ${sym5.crfLosses} of ${CRF_DATASETS} training sets. The CRF has to learn a third weight and estimates every weight from how the clean images relate to the noisy ones, while the joint model gets J from the clean images and the noise from simple counts. With ${sym100.n} pairs all three are within a few hundredths of the true weights' ${CRF_REFERENCE.symmetric.truth.toFixed(2)}. When the noise is lopsided, the one-rate model is wrong in a way more data cannot fix: ${asy100.errors.symmetric.toFixed(3)} wrong pixels even with ${asy100.n} pairs, worse than the noisy image. The CRF wins on every training set, because its weights are tuned to the task, not to a story about the noise.`,
          `当联合模型的假设成立（对称噪声）时，数据少时它是更好的选择：${sym5.n} 个训练对时它错 ${sym5.errors.symmetric.toFixed(3)} 个像素，CRF 错 ${sym5.errors.crf.toFixed(3)} 个，在 ${CRF_DATASETS} 个训练集中输了 ${sym5.crfLosses} 个。CRF 要多学一个权重，并且每个权重都要从干净图像与带噪图像的关系中估计，而联合模型从干净图像得到 J，从简单计数得到噪声。有 ${sym100.n} 个训练对时，三者与真实权重的 ${CRF_REFERENCE.symmetric.truth.toFixed(2)} 都只差几个百分点。噪声不对称时，一个翻转率的模型错得无法靠更多数据弥补：即使有 ${asy100.n} 个训练对也错 ${asy100.errors.symmetric.toFixed(3)} 个像素，比带噪图像还差。CRF 在每个训练集上都赢，因为它的权重是为任务调的，而不是为一个关于噪声的故事调的。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `The two-rate joint model has the right noise model, and with ${asy100.n} pairs it matches the CRF (${asy100.errors.twoRate.toFixed(3)} against ${asy100.errors.crf.toFixed(3)}). With ${asy5.n} pairs it does much worse (${asy5.errors.twoRate.toFixed(3)} against ${asy5.errors.crf.toFixed(3)}): dark pixels flip only 5% of the time, so a few dozen dark pixels give a handful of flips or none, and a count of zero sends its weight to the cap. The CRF's weights are also noisy with ${asy5.n} pairs (mean b ${f3(asy5.weights.crf[2])}), but its errors depend on how well the weights predict, which is less sensitive to a rare event. A correct generative model is the most data-efficient choice; a CRF is the safer one when the noise model is in doubt.`,
          `两个翻转率的联合模型拥有正确的噪声模型，有 ${asy100.n} 个训练对时它与 CRF 相当（${asy100.errors.twoRate.toFixed(3)} 对 ${asy100.errors.crf.toFixed(3)}）。只有 ${asy5.n} 个训练对时它差得多（${asy5.errors.twoRate.toFixed(3)} 对 ${asy5.errors.crf.toFixed(3)}）：暗像素只有 5% 的时间翻转，所以几十个暗像素只给出寥寥几次翻转甚至一次都没有，而零次计数会把它的权重推到上限。${asy5.n} 个训练对时 CRF 的权重也带噪声（b 的平均为 ${f3(asy5.weights.crf[2])}），但它的误差取决于权重预测得好不好，对罕见事件没那么敏感。正确的生成模型最节省数据；噪声模型存疑时，CRF 更稳妥。`,
        )}
      </p>
    </div>
  );
}
