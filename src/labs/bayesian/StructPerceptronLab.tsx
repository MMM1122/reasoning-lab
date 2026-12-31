"use client";
import { useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { crfMap, fitConditional, testPair, trainingSet, wrongPixels, CRF_SEED, CRF_TEST } from "@/lib/algorithms/crf";
import { mapTestError, trainPerceptron, SP_DATASETS, SP_EPOCHS, SP_SIZES, SP_SOURCES, type SpRow } from "@/lib/algorithms/structPerceptron";
import { CRF_REFERENCE } from "./CrfLab";
import { MrfGrid } from "./MrfLab";

/** spRow(source, n) for every cell (4 d.p.); recomputed by a unit test. Set 7 of 20 symmetric pairs ends at (14, 2, 10). */
export const SP_RECORDED: SpRow[] = [
  { source: "symmetric", n: 5, plain: 4.2267, plainMedian: 3.21, plainWorse: 12, averaged: 2.821, crfMap: 3.0007, crfMarginal: 2.7523, lastMistakes: 0.8667, avgDir: [0.4923, 0.0499], crfDir: [0.7462, -0.0028] },
  { source: "symmetric", n: 20, plain: 4.3267, plainMedian: 3.115, plainWorse: 12, averaged: 2.656, crfMap: 2.631, crfMarginal: 2.5353, lastMistakes: 0.8917, avgDir: [0.4665, 0.0268], crfDir: [0.7277, 0.0211] },
  { source: "symmetric", n: 100, plain: 4.0537, plainMedian: 3.1, plainWorse: 13, averaged: 2.6587, crfMap: 2.499, crfMarginal: 2.4957, lastMistakes: 0.8997, avgDir: [0.4609, 0.0208], crfDir: [0.7153, 0.0033] },
  { source: "asymmetric", n: 5, plain: 4.3403, plainMedian: 3.45, plainWorse: 16, averaged: 2.786, crfMap: 2.427, crfMarginal: 2.2493, lastMistakes: 0.8933, avgDir: [0.3681, 0.3283], crfDir: [0.4857, 0.5025] },
  { source: "asymmetric", n: 20, plain: 3.3613, plainMedian: 3.35, plainWorse: 9, averaged: 2.637, crfMap: 2.3057, crfMarginal: 2.121, lastMistakes: 0.8717, avgDir: [0.4005, 0.3238], crfDir: [0.5512, 0.4408] },
  { source: "asymmetric", n: 100, plain: 4.1083, plainMedian: 3.35, plainWorse: 14, averaged: 2.6337, crfMap: 2.299, crfMarginal: 2.0583, lastMistakes: 0.8507, avgDir: [0.3948, 0.3249], crfDir: [0.552, 0.4442] },
];

const SETS_SHOWN = 20;
const TESTS_SHOWN = 20;
const PREDICT = { source: "symmetric" as const, n: 100 };
/** the explorer opens on a training set where the final weights fail badly; set 1 is one where they do well */
const DEFAULT_SET = 6;
const DEFAULT_TEST = 4;
const cellOf = (rows: SpRow[], source: string, n: number) => rows.find((r) => r.source === source && r.n === n)!;
const fmt = (v: number) => (Number.isInteger(v) ? `${v}` : v.toFixed(3));

/** The structured perceptron against maximum conditional likelihood for the pixel-grid CRF. */
export function StructPerceptronLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const r = cellOf(SP_RECORDED, PREDICT.source, PREDICT.n);
  const noisy = CRF_REFERENCE[PREDICT.source].noisy;
  const answer = r.plain < r.crfMap ? 0 : r.plain < noisy ? 1 : 2;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-sp-lab>
      <h3 className="font-medium">{t("The structured perceptron: learning from the most likely image alone", "结构化感知机：只靠最可能的图像来学习")}</h3>
      <p className="text-sm">
        {t(
          "Maximum conditional likelihood needs the expected features under P(x | y), which means summing over every image; that is exact on a 4 × 4 grid but intractable on a real one. The structured perceptron needs only the single most likely image under the current weights, which for many models (chains, trees, some grids) can be found exactly even when Z cannot. For each training pair it predicts that image; if it is not the clean image, it adds the clean image's features to the weights and subtracts the prediction's. Here the most likely image is found exactly, so the comparison is between the two training rules, not between exact and approximate inference.",
          "最大条件似然需要 P(x | y) 下的期望特征，也就是要对每一张图像求和；在 4 × 4 的网格上可以精确做到，在真实图像上却无法计算。结构化感知机（structured perceptron）只需要当前权重下那一张最可能的图像，对许多模型（链、树、某些网格），即使 Z 算不出，这张图像也能精确找到。对每个训练对，它预测这张图像；如果它不是干净图像，就把干净图像的特征加到权重上，再减去预测图像的特征。这里最可能的图像是精确求出的，所以比较的是两种训练规则，而不是精确推断与近似推断。",
        )}
      </p>
      <TeX block>{"\\hat x = \\arg\\max_{x} \\; w \\cdot f(x, y), \\qquad w \\leftarrow w + f(x^{\\star}, y) - f(\\hat x, y) \\;\\text{ if } \\hat x \\ne x^{\\star}"}</TeX>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "f(x, y) = (S, A, B): neighbour agreement, agreement with the noisy image, pixels at +1 minus pixels at −1; w = (J, h, b); x*: the clean image. The update is a subgradient step on max_x w·f(x, y) − w·f(x*, y), the amount by which the best-scoring image beats the clean one. Scaling all weights does not change the most likely image, so the perceptron has no step size, and only the weights' direction (J/h, b/h) matters. The averaged perceptron predicts with the mean of the weights after every step. Every pair is visited once per epoch in a seeded random order.",
          "f(x, y) = (S, A, B)：相邻一致、与带噪图像一致、取 +1 的像素数减取 −1 的像素数；w = (J, h, b)；x*：干净图像。这个更新是对 max_x w·f(x, y) − w·f(x*, y) 的次梯度步，也就是得分最高的图像胜过干净图像的幅度。把所有权重同乘一个数不会改变最可能的图像，所以感知机没有步长，只有权重的方向（J/h、b/h）有影响。平均感知机用每一步之后权重的平均来预测。每轮（epoch）按带种子的随机顺序访问每个训练对一次。",
        )}
      </p>
      <SpExplorer />
      <Predict
        question={{
          en: `With ${PREDICT.n} training pairs and symmetric noise, the plain perceptron's weights after ${SP_EPOCHS} epochs are used to clean the test images. How does it do?`,
          zh: `在 ${PREDICT.n} 个训练对、对称噪声的情况下，用普通感知机 ${SP_EPOCHS} 轮之后的权重来清理测试图像。效果如何？`,
        }}
        options={[
          { en: "Better than the CRF trained by conditional likelihood", zh: "比用条件似然训练的 CRF 更好" },
          { en: "Between the CRF and the noisy image", zh: "介于 CRF 与带噪图像之间" },
          { en: "Worse than not cleaning at all, on average", zh: "平均而言比完全不清理还差" },
        ]}
        answer={answer}
        explanation={{
          en: `Worse than not cleaning at all, on average: ${r.plain.toFixed(3)} wrong pixels per image against ${noisy.toFixed(2)} for the noisy image and ${r.crfMap.toFixed(3)} for the CRF's most likely image. The perceptron's guarantee needs weights under which every clean image scores highest, but with noise no weights can recover every clean image exactly: in the last epoch it still got ${Math.round(100 * r.lastMistakes)}% of the training images wrong, and every one of those mistakes moves the weights by a whole feature difference. Its final weights are wherever the last few mistakes left them, which is a lottery: on ${r.plainWorse} of ${SP_DATASETS} training sets they are worse than not cleaning (median ${r.plainMedian.toFixed(2)}). On some of them the weights smooth so hard that every test image comes out a single colour. Averaging the weights over every step cancels most of that jumping (${r.averaged.toFixed(3)}).`,
          zh: `平均而言比完全不清理还差：每张图像错 ${r.plain.toFixed(3)} 个像素，带噪图像错 ${noisy.toFixed(2)} 个，CRF 的最可能图像错 ${r.crfMap.toFixed(3)} 个。感知机的保证需要存在一组权重，使每张干净图像得分都最高，但有噪声时，没有哪组权重能把每张干净图像都精确恢复：最后一轮里它仍有 ${Math.round(100 * r.lastMistakes)}% 的训练图像出错，而每次出错都把权重移动整整一个特征差。它的最终权重停在最后几次错误留下的地方，这像抽签：${SP_DATASETS} 个训练集中有 ${r.plainWorse} 个比不清理还差（中位数 ${r.plainMedian.toFixed(2)}）。其中一些训练集上，权重平滑过头，把每张测试图像都变成单一颜色。对每一步的权重取平均，能抵消大部分这种跳动（${r.averaged.toFixed(3)}）。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <SpTable />}
    </div>
  );
}

/** One training set: the perceptron's weights epoch by epoch, the test error curve, and one test image. */
export function SpExplorer({ initialSource = 0, initialN = 1, initialSet = DEFAULT_SET, initialTest = DEFAULT_TEST }: { initialSource?: number; initialN?: number; initialSet?: number; initialTest?: number }) {
  const { t } = useT();
  const [si, setSi] = useState(initialSource);
  const [ni, setNi] = useState(initialN);
  const [d, setD] = useState(initialSet);
  const [epoch, setEpoch] = useState(SP_EPOCHS);
  const [k, setK] = useState(initialTest);
  const source = SP_SOURCES[si];
  const n = SP_SIZES[ni];
  const pairs = trainingSet(source, n, d);
  const run = trainPerceptron(pairs, d);
  const crf = fitConditional(pairs).w;
  const crfErr = mapTestError(source, crf);
  const data = run.plain.map((w, e) => ({ e, plain: +mapTestError(source, w).toFixed(3), averaged: +mapTestError(source, run.averaged[e]).toFixed(3), crf: +crfErr.toFixed(3) }));
  const wp = run.plain[epoch];
  const wa = run.averaged[epoch];
  const { x, y } = testPair(source, k);
  const images = [crfMap(y, wp), crfMap(y, wa), crfMap(y, crf)];
  const errs = images.map((im) => wrongPixels(im, x));
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const rows: [string, number[]][] = [
    [t("perceptron", "感知机"), wp],
    [t("averaged perceptron", "平均感知机"), wa],
    [t("CRF (conditional likelihood)", "CRF（条件似然）"), crf],
  ];
  return (
    <div className="space-y-2 border border-line p-3" data-sp={`${source}|${n}|${d + 1}|${epoch}|${k + 1}|${wp.map(fmt).join(",")}|${wa.map((v) => v.toFixed(3)).join(",")}|${errs.join(",")}|${data[epoch].plain}|${data[epoch].averaged}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("noise type", "噪声类型")}</span>
          <select className={`${selectClass} max-w-full`} value={si} onChange={(e) => setSi(Number(e.target.value))}>
            <option value={0}>{t("symmetric (20% each way)", "对称（两个方向各 20%）")}</option>
            <option value={1}>{t("lopsided (35% of +1 pixels flip, 5% of −1)", "不对称（+1 像素翻转 35%，−1 像素翻转 5%）")}</option>
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("pairs to learn from", "训练对数量")}</span>
          <select className={`${selectClass} max-w-full`} value={ni} onChange={(e) => setNi(Number(e.target.value))}>
            {SP_SIZES.map((s, i) => (
              <option key={s} value={i}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("image to clean", "要清理的图像")}</span>
          <select className={`${selectClass} max-w-full`} value={k} onChange={(e) => setK(Number(e.target.value))}>
            {Array.from({ length: TESTS_SHOWN }, (_, i) => (
              <option key={i} value={i}>
                {t(`test ${i + 1}`, `测试 ${i + 1}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-4">
        <div className="min-w-48 flex-1">
          <Slider label={t("perceptron training set", "感知机训练集")} value={d} min={0} max={SETS_SHOWN - 1} onChange={setD} format={(v) => t(`${v + 1} (seed ${CRF_SEED + 1000 * (3 * si + ni) + v + 1})`, `${v + 1}（种子 ${CRF_SEED + 1000 * (3 * si + ni) + v + 1}）`)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("after epoch", "第几轮之后")} value={epoch} min={0} max={SP_EPOCHS} onChange={setEpoch} />
        </div>
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Perceptron weights", "感知机权重")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className={`${head} min-w-36`}>{t("weights", "权重")}</th>
              <th className={head}>J</th>
              <th className={head}>h</th>
              <th className={head}>b</th>
              <th className={head}>J/h</th>
              <th className={head}>b/h</th>
              <th className={head}>{t("wrong here", "本图错的个数")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, w], i) => (
              <tr key={label} className="border-t border-line">
                <td className={cell}>{label}</td>
                {w.map((v, j) => (
                  <td key={j} className={cell}>
                    {fmt(v)}
                  </td>
                ))}
                <td className={cell}>{w[1] ? (w[0] / w[1]).toFixed(3) : "–"}</td>
                <td className={cell}>{w[1] ? (w[2] / w[1]).toFixed(3) : "–"}</td>
                <td className={cell}>{errs[i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-3">
        <MrfGrid label={t("clean", "干净")} mask={x} truth={x} />
        <MrfGrid label={t(`noisy: ${wrongPixels(x, y)} wrong`, `带噪：错 ${wrongPixels(x, y)} 个`)} mask={y} truth={x} />
        <MrfGrid label={t(`perceptron: ${errs[0]} wrong`, `感知机：错 ${errs[0]} 个`)} mask={images[0]} truth={x} />
        <MrfGrid label={t(`averaged: ${errs[1]} wrong`, `平均感知机：错 ${errs[1]} 个`)} mask={images[1]} truth={x} />
        <MrfGrid label={t(`CRF: ${errs[2]} wrong`, `CRF：错 ${errs[2]} 个`)} mask={images[2]} truth={x} />
      </div>
      <div className="h-56 w-full">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 14, left: 4 }} title={t("Test error epoch by epoch", "逐轮的测试误差")} desc={t(`For the chosen training set: mean wrong pixels per test image, over ${CRF_TEST} test pairs, when predicting the most likely image with the perceptron's weights and with the averaged weights after each epoch, and with the CRF trained by conditional likelihood as a flat reference.` + CHART_KEYS.en, `对选定的训练集：每轮之后用感知机权重和平均权重预测最可能图像时，在 ${CRF_TEST} 个测试对上每张图像错的像素数的平均，并以用条件似然训练的 CRF 作为水平参照。` + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
            <XAxis dataKey="e" type="number" domain={[0, SP_EPOCHS]} stroke="var(--muted)" fontSize={11} label={{ value: t("epoch", "轮"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[0, "auto"]} stroke="var(--muted)" fontSize={11} label={{ value: t("wrong pixels", "错的像素"), angle: -90, position: "insideLeft", fill: "var(--muted)", fontSize: 11, dy: 40 }} />
            <Tooltip {...tooltipStyle} labelFormatter={(l) => t(`after epoch ${l}`, `第 ${l} 轮之后`)} />
            <Legend verticalAlign="top" itemSorter={null} wrapperStyle={{ fontSize: 11, paddingBottom: 6 }} formatter={(value) => <span style={{ color: "var(--text)" }}>{value}</span>} />
            <Line dataKey="plain" name={t("perceptron", "感知机")} stroke="var(--series-1)" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
            <Line dataKey="averaged" name={t("averaged perceptron", "平均感知机")} stroke="var(--series-2)" strokeWidth={2} strokeDasharray="5 3" dot={{ r: 3 }} isAnimationActive={false} />
            <Line dataKey="crf" name={t("CRF (conditional likelihood)", "CRF（条件似然）")} stroke="var(--series-3)" strokeWidth={2} strokeDasharray="2 3" dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `training set ${DEFAULT_SET + 1} with ${SP_SIZES[1]} symmetric pairs is one where the final weights smooth so hard that every image comes out all +1 (filled), and set 1 is one where they do well; every method predicts the most likely image under its weights, found exactly; at epoch 0 all weights are 0, every image ties, and the lowest bit mask (all −1, unfilled) is predicted; training mistakes in epoch ${epoch}: ${epoch ? `${run.mistakes[epoch]} of ${n}` : "–"}`,
          `${SP_SIZES[1]} 个对称训练对的第 ${DEFAULT_SET + 1} 个训练集上，最终权重平滑过头，每张图像都变成全部 +1（填充）；第 1 个训练集上它们表现很好；每种方法都预测在其权重下最可能的图像，并精确求出；第 0 轮时所有权重为 0，所有图像打平，预测最小的位掩码（全部 −1，不填充）；第 ${epoch} 轮的训练错误：${epoch ? `${n} 个中 ${run.mistakes[epoch]} 个` : "–"}`,
        )}
      </p>
    </div>
  );
}

/** Test errors of the plain and averaged perceptron against the CRF, by noise and training size. */
export function SpTable({ rows = SP_RECORDED }: { rows?: SpRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const s5 = cellOf(rows, "symmetric", 5);
  const s100 = cellOf(rows, "symmetric", 100);
  const a100 = cellOf(rows, "asymmetric", 100);
  const cols: [keyof SpRow, string][] = [
    ["plain", t("perceptron", "感知机")],
    ["plainMedian", t("perceptron, median", "感知机，中位数")],
    ["averaged", t("averaged", "平均感知机")],
    ["crfMap", t("CRF, most likely image", "CRF，最可能图像")],
    ["crfMarginal", t("CRF, marginals", "CRF，边缘概率")],
  ];
  return (
    <div className="space-y-2" data-sp-table={rows.map((r) => `${r.source}/${r.n}:${r.plain}/${r.averaged}/${r.crfMap}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Structured perceptron table", "结构化感知机表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-24`}>{t("noise", "噪声")}</th>
              <th className={head}>{t("pairs", "训练对")}</th>
              {cols.map(([k, label]) => (
                <th key={k} className={head}>
                  {label}
                </th>
              ))}
              <th className={head}>{t("perceptron worse than noisy", "感知机比带噪差")}</th>
              <th className={head}>{t("last-epoch mistakes", "最后一轮出错")}</th>
              <th className={head}>{t("J/h: averaged", "J/h：平均感知机")}</th>
              <th className={head}>{t("J/h: CRF", "J/h：CRF")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const low = Math.min(...cols.filter(([k]) => k !== "plainMedian").map(([k]) => r[k] as number));
              return (
                <tr key={`${r.source}/${r.n}`} className="border-t border-line">
                  <td className={cell}>{r.source === "symmetric" ? t("symmetric", "对称") : t("lopsided", "不对称")}</td>
                  <td className={cell}>{r.n}</td>
                  {cols.map(([k]) => (
                    <td key={k} className={`${cell} ${k !== "plainMedian" && (r[k] as number) === low ? "text-accent" : ""}`}>
                      {(r[k] as number).toFixed(3)}
                    </td>
                  ))}
                  <td className={cell}>{`${r.plainWorse}/${SP_DATASETS}`}</td>
                  <td className={cell}>{`${Math.round(100 * r.lastMistakes)}%`}</td>
                  <td className={cell}>{r.avgDir[0].toFixed(3)}</td>
                  <td className={cell}>{r.crfDir[0].toFixed(3)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `the same training and test pairs as the CRF table above (first ${SP_DATASETS} training sets per row, ${CRF_TEST} test pairs); mean wrong pixels per test image (median: over training sets); perceptron and averaged: weights after ${SP_EPOCHS} epochs, predicting the most likely image; CRF: trained by conditional likelihood, predicting either its most likely image or each pixel's more likely value; worse than noisy: training sets on which the perceptron's final weights leave more wrong pixels than the noisy image; last-epoch mistakes: share of training pairs whose predicted image was not exactly the clean one; J/h: the weights' direction, averaged over training sets; highlighted: the fewest wrong pixels in the row. The noisy images have ${CRF_REFERENCE.symmetric.noisy.toFixed(2)} (symmetric) and ${CRF_REFERENCE.asymmetric.noisy.toFixed(2)} (lopsided) wrong pixels.`,
          `与上面 CRF 表相同的训练对和测试对（每行前 ${SP_DATASETS} 个训练集，${CRF_TEST} 个测试对）；每张测试图像错的像素数的平均（中位数：在训练集上取）；感知机与平均感知机：${SP_EPOCHS} 轮之后的权重，预测最可能的图像；CRF：用条件似然训练，预测它的最可能图像或每个像素更可能的值；比带噪差：感知机最终权重留下的错误像素比带噪图像还多的训练集个数；最后一轮出错：预测图像与干净图像不完全相同的训练对比例；J/h：权重的方向，在训练集上平均；高亮：该行错的像素最少。带噪图像本身错 ${CRF_REFERENCE.symmetric.noisy.toFixed(2)} 个（对称）和 ${CRF_REFERENCE.asymmetric.noisy.toFixed(2)} 个（不对称）。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `On average the plain perceptron's final weights are worse than not cleaning in every row (${s100.plain.toFixed(3)} with symmetric noise and ${s100.n} pairs), but the average hides a lottery: the median is close to the noisy image (${s100.plainMedian.toFixed(2)}), and ${s100.plainWorse} of ${SP_DATASETS} training sets do worse than it, some of them by smoothing every image into a single colour. The perceptron converges only if some weights make every training image the top-scoring one, and with noise none do: ${Math.round(100 * s100.lastMistakes)}% of training images are still predicted wrongly in the last epoch, so the weights never settle. Averaging fixes most of it (${s100.averaged.toFixed(3)}) and with ${s5.n} symmetric pairs it even beats the CRF's most likely image (${s5.averaged.toFixed(3)} against ${s5.crfMap.toFixed(3)}). With more data the CRF is ahead, by both decodings (${a100.crfMap.toFixed(3)} and ${a100.crfMarginal.toFixed(3)} against ${a100.averaged.toFixed(3)} with lopsided noise and ${a100.n} pairs). The averaged perceptron smooths less (J/h about ${s100.avgDir[0].toFixed(2)} against ${s100.crfDir[0].toFixed(2)}): it is pushed by whole-image mistakes, not by wrong pixels, and a likely reason is that on noisy data the image that beats the clean one is usually smoother than it, so most updates lower J. The perceptron's advantage is that it needs only the most likely image, never Z(y); that matters when the model is too large to sum over, which this one is not.`,
          `平均而言，普通感知机的最终权重在每一行都比不清理还差（对称噪声、${s100.n} 个训练对时为 ${s100.plain.toFixed(3)}），但平均值掩盖了抽签式的结果：中位数接近带噪图像（${s100.plainMedian.toFixed(2)}），${SP_DATASETS} 个训练集中有 ${s100.plainWorse} 个比它差，其中一些是把每张图像都平滑成单一颜色。只有当某组权重能让每张训练图像都得分最高时，感知机才会收敛，而有噪声时没有这样的权重：最后一轮仍有 ${Math.round(100 * s100.lastMistakes)}% 的训练图像预测错误，所以权重始终停不下来。取平均修正了大部分问题（${s100.averaged.toFixed(3)}），在只有 ${s5.n} 个对称训练对时它甚至胜过 CRF 的最可能图像（${s5.averaged.toFixed(3)} 对 ${s5.crfMap.toFixed(3)}）。数据更多时，CRF 无论用哪种解码都领先（不对称噪声、${a100.n} 个训练对时为 ${a100.crfMap.toFixed(3)} 和 ${a100.crfMarginal.toFixed(3)}，平均感知机为 ${a100.averaged.toFixed(3)}）。平均感知机平滑得更少（J/h 约为 ${s100.avgDir[0].toFixed(2)}，CRF 为 ${s100.crfDir[0].toFixed(2)}）：推动它的是整张图像的错误，而不是错误的像素；一个可能的原因是，在带噪数据上胜过干净图像的那张图像通常比它更平滑，所以大多数更新都会降低 J。感知机的优势是只需要最可能的图像，从不需要 Z(y)；当模型大到无法求和时这才重要，而这个模型并不大。`,
        )}
      </p>
    </div>
  );
}
