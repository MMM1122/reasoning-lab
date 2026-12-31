"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { exactPosterior, gibbs, icm, logScore, noisyImage, pixelErrors, thresholdImage, MRF_EDGES, MRF_EPS, MRF_H_FIELD, MRF_IMAGES, MRF_J_TRUE, MRF_JS, MRF_N, MRF_SEED, MRF_SWEEPS, MRF_BURN, type MrfRow } from "@/lib/algorithms/mrf";

/** mrfRow(J) for every coupling (wrong pixels per image, 3 d.p.); recomputed by a unit test. */
export const MRF_RECORDED: MrfRow[] = [
  { J: 0, observed: 3.07, icm: 3.07, gibbs: 3.07, marginal: 3.07, map: 3.07, gibbsGap: 0.0229 },
  { J: 0.25, observed: 3.07, icm: 2.605, gibbs: 2.995, marginal: 2.965, map: 2.535, gibbsGap: 0.0231 },
  { J: 0.5, observed: 3.07, icm: 2.39, gibbs: 2.41, marginal: 2.315, map: 2.535, gibbsGap: 0.025 },
  { J: 0.75, observed: 3.07, icm: 2.995, gibbs: 2.82, marginal: 2.75, map: 3.14, gibbsGap: 0.0315 },
  { J: 1, observed: 3.07, icm: 2.995, gibbs: 3.395, marginal: 2.965, map: 3.21, gibbsGap: 0.0607 },
  { J: 1.5, observed: 3.07, icm: 2.995, gibbs: 3.39, marginal: 3.005, map: 3.25, gibbsGap: 0.0908 },
  { J: 2, observed: 3.07, icm: 2.995, gibbs: 3.38, marginal: 3.005, map: 3.25, gibbsGap: 0.0606 },
];

const SAMPLES = 20;
const f2 = (x: number) => x.toFixed(2);

/** A 4 × 4 image: either a definite image (mask) or shades for P(x_i = +1); wrong pixels against the truth get an outline. */
export function MrfGrid({ label, mask, shades, truth }: { label: string; mask?: number; shades?: number[]; truth: number }) {
  const value = (i: number) => (shades ? shades[i] : mask !== undefined && (mask >> i) & 1 ? 1 : 0);
  const guess = (i: number) => (shades ? shades[i] > 0.5 : value(i) === 1);
  return (
    <figure className="flex flex-col items-center gap-1">
      <div className="grid grid-cols-4 gap-px border border-line p-px" role="img" aria-label={label}>
        {Array.from({ length: MRF_N }, (_, i) => {
          const wrong = guess(i) !== Boolean((truth >> i) & 1);
          return <div key={i} className={`h-5 w-5 ${wrong ? "outline outline-2 -outline-offset-2 outline-[var(--error)]" : ""}`} style={{ background: `color-mix(in srgb, var(--text) ${Math.round(100 * value(i))}%, var(--surface))` }} />;
        })}
      </div>
      <figcaption className="max-w-24 text-center font-mono text-[10px] leading-tight text-muted">{label}</figcaption>
    </figure>
  );
}

/** Image denoising with a pairwise Markov network: exact inference by enumeration against Gibbs sampling and ICM. */
export function MrfLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const atTrue = MRF_RECORDED.find((r) => r.J === MRF_J_TRUE)!;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-mrf-lab>
      <h3 className="font-medium">{t("Markov networks: cleaning a noisy image with undirected factors", "马尔可夫网络：用无向因子清理带噪图像")}</h3>
      <p className="text-sm">
        {t(
          `A Bayesian network needs a direction for every edge, but neighbouring pixels in an image influence each other symmetrically. A Markov network (an undirected graphical model) instead multiplies non-negative factors over groups of variables and normalises at the end. Here a 4 × 4 black-and-white image has pixels x_i = +1 (light) or −1 (dark), and we see a noisy copy y in which each pixel was flipped with probability ε = ${MRF_EPS}. A pairwise factor on each of the ${MRF_EDGES.length} pairs of neighbouring pixels is e^J when they agree and e^(−J) when they differ; a unary factor on each pixel is e^h when it matches the observation and e^(−h) when it does not, with h = ½ ln((1 − ε)/ε) = ${MRF_H_FIELD.toFixed(3)}, which makes it exactly the likelihood ratio of the noise. The factors are not probabilities and do not sum to 1; only their product, divided by Z, is. Computing Z means summing over every image, which is hopeless for a real photograph but takes 65,536 terms here, so every marginal and the most likely image can be found exactly and compared with the usual approximations.`,
          `贝叶斯网络要求每条边都有方向，但图像中相邻像素是相互对称地影响的。马尔可夫网络（Markov network，无向图模型）改为把定义在变量组上的非负因子相乘，最后再归一化。这里一张 4 × 4 的黑白图像的像素 x_i = +1（亮）或 −1（暗），我们看到的是一份带噪副本 y，其中每个像素以概率 ε = ${MRF_EPS} 被翻转。${MRF_EDGES.length} 对相邻像素各有一个成对因子：相同时为 e^J，不同时为 e^(−J)；每个像素有一个一元因子：与观测一致时为 e^h，不一致时为 e^(−h)，其中 h = ½ ln((1 − ε)/ε) = ${MRF_H_FIELD.toFixed(3)}，这恰好是噪声的似然比。因子不是概率，加起来也不等于 1；只有它们的乘积除以 Z 才是。计算 Z 要对每一张图像求和，对真实照片毫无希望，但这里只有 65,536 项，所以每个边缘概率和最可能的图像都能精确求出，再与常用的近似方法比较。`,
        )}
      </p>
      <TeX block>{"P(x \\mid y) = \\frac{1}{Z} \\prod_{(i,j)} e^{J x_i x_j} \\prod_i e^{h x_i y_i}"}</TeX>
      <TeX block>{"P(x_i = +1 \\mid \\text{rest}) = \\frac{1}{1 + e^{-2(J \\sum_{j \\in N(i)} x_j + h y_i)}}"}</TeX>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "Z: the sum of the factor product over all 2^16 images; N(i): the pixels next to pixel i. The conditional needs only the neighbours, because every factor not touching x_i cancels in the ratio of x_i = +1 to x_i = −1, which is e^(2(J·Σ x_j + h·y_i)). Gibbs sampling and iterated conditional modes (ICM) use only this local rule.",
          "Z：因子乘积在全部 2^16 张图像上的和；N(i)：与像素 i 相邻的像素。条件概率只需要邻居，因为所有不涉及 x_i 的因子在 x_i = +1 与 x_i = −1 之比中都约掉了，这个比是 e^(2(J·Σ x_j + h·y_i))。吉布斯采样（Gibbs sampling）和迭代条件众数（iterated conditional modes，ICM）只用这条局部规则。",
        )}
      </p>
      <MrfExplorer />
      <Predict
        question={{
          en: `The images were drawn from the model with J = ${MRF_J_TRUE}, so at J = ${MRF_J_TRUE} it is the true posterior. Over ${MRF_IMAGES} noisy images, which gets fewer pixels wrong: the single most likely image, or setting each pixel to its more likely value under its exact marginal?`,
          zh: `图像是从 J = ${MRF_J_TRUE} 的模型中抽出的，所以在 J = ${MRF_J_TRUE} 时它就是真正的后验。在 ${MRF_IMAGES} 张带噪图像上，哪种做法错的像素更少：单一最可能的图像，还是把每个像素设为其精确边缘概率下更可能的值？`,
        }}
        options={[
          { en: "The most likely image: it is the best image", zh: "最可能的图像：它是最好的图像" },
          { en: "About the same", zh: "差不多" },
          { en: "Each pixel's more likely value", zh: "每个像素更可能的值" },
        ]}
        answer={atTrue.map > atTrue.marginal + 0.1 ? 2 : atTrue.marginal > atTrue.map + 0.1 ? 0 : 1}
        explanation={{
          en: `Each pixel's more likely value: ${f2(atTrue.marginal)} wrong pixels per image against ${f2(atTrue.map)} for the most likely image (the noisy copy itself has ${f2(atTrue.observed)}). The most likely image is the best guess of the whole image at once, but even it has only a small probability of being exactly right (the explorer shows it), so most of the probability lies on other images. When the goal is the number of correct pixels, the best decision for each pixel looks at its own marginal, which adds up the probability of every image, not only the top one.`,
          zh: `每个像素更可能的值：每张图像错 ${f2(atTrue.marginal)} 个像素，最可能的图像错 ${f2(atTrue.map)} 个（带噪副本本身错 ${f2(atTrue.observed)} 个）。最可能的图像是对整张图像一次性的最佳猜测，但即使是它，恰好全对的概率也很小（探索器里可以看到），所以大部分概率落在其他图像上。目标是猜对的像素个数时，每个像素的最佳决定看它自己的边缘概率，它把所有图像的概率都加了进来，而不只是概率最高的那一张。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <MrfTable />}
    </div>
  );
}

/** One noisy image: the truth, the observation and every method's answer at a chosen coupling. */
export function MrfExplorer({ initialJ = MRF_JS.indexOf(MRF_J_TRUE), initialImage = 0 }: { initialJ?: number; initialImage?: number }) {
  const { t } = useT();
  const [ji, setJi] = useState(initialJ);
  const [k, setK] = useState(initialImage);
  const J = MRF_JS[ji];
  const { truth, observed } = noisyImage(k);
  const ex = exactPosterior(observed, J);
  const g = gibbs(observed, J, MRF_SEED + 50000 + 1000 * ji + k + 1);
  const ic = icm(observed, J);
  const marg = thresholdImage(ex.marginals, observed);
  const gim = thresholdImage(g, observed);
  const errs = [pixelErrors(observed, truth), pixelErrors(ic.image, truth), pixelErrors(gim, truth), pixelErrors(marg, truth), pixelErrors(ex.map, truth)];
  const pMap = Math.exp(logScore(ex.map, observed, J) - ex.logZ);
  const pTruth = Math.exp(logScore(truth, observed, J) - ex.logZ);
  return (
    <div className="space-y-2 border border-line p-3" data-mrf={`${J}|${k + 1}|${errs.join("|")}|${ex.logZ.toFixed(3)}`}>
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-48 flex-1">
          <Slider label={t("coupling J", "耦合 J")} value={ji} min={0} max={MRF_JS.length - 1} onChange={setJi} format={(v) => `${MRF_JS[v]}`} />
        </div>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("noisy image", "带噪图像")}</span>
          <select className={`${selectClass} max-w-full`} value={k} onChange={(e) => setK(Number(e.target.value))}>
            {Array.from({ length: SAMPLES }, (_, i) => (
              <option key={i} value={i}>
                {t(`image ${i + 1} (seed ${MRF_SEED + i + 1})`, `第 ${i + 1} 张（种子 ${MRF_SEED + i + 1}）`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-3">
        <MrfGrid label={t("true image", "真实图像")} mask={truth} truth={truth} />
        <MrfGrid label={t(`observed: ${errs[0]} wrong`, `观测：错 ${errs[0]} 个`)} mask={observed} truth={truth} />
        <MrfGrid label={t(`ICM: ${errs[1]} wrong`, `ICM：错 ${errs[1]} 个`)} mask={ic.image} truth={truth} />
        <MrfGrid label={t(`Gibbs estimates: ${errs[2]} wrong`, `吉布斯估计：错 ${errs[2]} 个`)} shades={g} truth={truth} />
        <MrfGrid label={t(`exact marginals: ${errs[3]} wrong`, `精确边缘概率：错 ${errs[3]} 个`)} shades={ex.marginals} truth={truth} />
        <MrfGrid label={t(`most likely image: ${errs[4]} wrong`, `最可能的图像：错 ${errs[4]} 个`)} mask={ex.map} truth={truth} />
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `filled (text colour) = +1, background colour = −1; shaded grids show P(x_i = +1) and are read as +1 above ½; red outline: wrong against the true image; Gibbs: ${MRF_SWEEPS} sweeps from the observation, the first ${MRF_BURN} discarded; ICM sweeps until nothing changes (${ic.sweeps} here)`,
          `填满（文字颜色）= +1，背景色 = −1；带阴影的网格显示 P(x_i = +1)，高于 ½ 读作 +1；红框：与真实图像不符；吉布斯：从观测出发 ${MRF_SWEEPS} 轮，丢掉前 ${MRF_BURN} 轮；ICM 一直扫到不再变化（这里 ${ic.sweeps} 轮）`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `At J = ${J}, a pair of neighbours that agree carries a factor e^${J} = ${Math.exp(J).toFixed(3)} and one that differs e^(−${J}) = ${Math.exp(-J).toFixed(3)}; a pixel matching its observation carries e^h = ${Math.exp(MRF_H_FIELD).toFixed(3)}. Summing the product over all 65,536 images gives ln Z = ${ex.logZ.toFixed(3)}. The most likely image has probability ${pMap.toFixed(4)} and the true image ${pTruth.toFixed(4)}. ${J === 0 ? "With J = 0 the pixels are independent, so every method returns the observation." : "The largest Gibbs estimate is off from the exact marginal by " + Math.max(...g.map((p, i) => Math.abs(p - ex.marginals[i]))).toFixed(3) + "."}`,
          `在 J = ${J} 时，一对相同的邻居带因子 e^${J} = ${Math.exp(J).toFixed(3)}，不同的带 e^(−${J}) = ${Math.exp(-J).toFixed(3)}；与观测一致的像素带 e^h = ${Math.exp(MRF_H_FIELD).toFixed(3)}。对全部 65,536 张图像把乘积加起来得 ln Z = ${ex.logZ.toFixed(3)}。最可能的图像概率为 ${pMap.toFixed(4)}，真实图像为 ${pTruth.toFixed(4)}。${J === 0 ? "J = 0 时像素相互独立，所以每种方法都返回观测。" : "吉布斯估计与精确边缘概率的最大偏差为 " + Math.max(...g.map((p, i) => Math.abs(p - ex.marginals[i]))).toFixed(3) + "。"}`,
        )}
      </p>
    </div>
  );
}

/** Pixel errors of every method as the coupling grows. */
export function MrfTable({ rows = MRF_RECORDED }: { rows?: MrfRow[] }) {
  const { t } = useT();
  const at = (J: number) => rows.find((r) => r.J === J)!;
  const cols: [keyof MrfRow, string][] = [
    ["observed", t("observed", "观测")],
    ["icm", t("ICM", "ICM")],
    ["gibbs", t("Gibbs", "吉布斯")],
    ["marginal", t("exact marginals", "精确边缘概率")],
    ["map", t("most likely image", "最可能的图像")],
  ];
  const best = Math.min(...rows.map((r) => r.marginal));
  return (
    <div className="space-y-2" data-mrf-table={rows.map((r) => `${r.J}:${r.marginal}/${r.map}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Markov network denoising table", "马尔可夫网络去噪表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("coupling J", "耦合 J")}</th>
              {cols.map(([k, label]) => (
                <th key={k} className="pr-3 font-normal">
                  {label}
                </th>
              ))}
              <th className="pr-3 font-normal">{t("Gibbs gap", "吉布斯偏差")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const low = Math.min(...cols.map(([k]) => r[k] as number));
              return (
                <tr key={r.J} className="border-t border-line">
                  <td className="whitespace-nowrap pr-3">{r.J === MRF_J_TRUE ? t(`${r.J} (true)`, `${r.J}（真实）`) : r.J}</td>
                  {cols.map(([k]) => (
                    <td key={k} className={`whitespace-nowrap pr-3 ${(r[k] as number) === low && r.J > 0 ? "text-accent" : ""}`}>
                      {(r[k] as number).toFixed(3)}
                    </td>
                  ))}
                  <td className="whitespace-nowrap pr-3">{r.gibbsGap.toFixed(4)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `wrong pixels per 16-pixel image, averaged over ${MRF_IMAGES} images drawn exactly from the model with J = ${MRF_J_TRUE} and flipped with probability ${MRF_EPS} (the same images in every row); highlighted: the fewest in the row; Gibbs gap: mean |Gibbs estimate − exact marginal| over pixels`,
          `每张 16 像素图像错的像素数，在 ${MRF_IMAGES} 张从 J = ${MRF_J_TRUE} 的模型中精确抽出、再以概率 ${MRF_EPS} 翻转的图像上平均（每行用同一批图像）；高亮：该行最少；吉布斯偏差：各像素 |吉布斯估计 − 精确边缘概率| 的平均`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `The fewest errors in the table, ${best.toFixed(3)} per image against ${at(0).observed.toFixed(3)} for the noisy copy, come from the exact marginals at the true coupling, as decision theory predicts: with the true model, choosing each pixel's more likely value minimises the expected number of wrong pixels. The most likely image never does as well (${at(MRF_J_TRUE).map.toFixed(3)} at J = ${MRF_J_TRUE}), and even ICM, which stops at the first image where no single flip helps, beats it there (${at(MRF_J_TRUE).icm.toFixed(3)}): the global optimum smooths away small true features that a local optimum leaves alone. Overestimating J undoes the gain: by J = 2 the exact marginals (${at(2).marginal.toFixed(3)}) and ICM (${at(2).icm.toFixed(3)}) are barely better than the noisy copy, and the most likely image is worse than it (${at(2).map.toFixed(3)}). Gibbs sampling tracks the exact marginals at weak coupling (gap ${at(0.5).gibbsGap.toFixed(4)} at J = ${MRF_J_TRUE}); at J ≥ 1 the posterior favours whole flipped regions, ${MRF_SWEEPS} sweeps no longer move between them, the gap grows to ${at(1.5).gibbsGap.toFixed(4)}, and its images end up worse than the noisy copy.`,
          `表中最少的错误——每张 ${best.toFixed(3)} 个，带噪副本为 ${at(0).observed.toFixed(3)} 个——来自真实耦合下的精确边缘概率，这正是决策论预言的：在真实模型下，为每个像素选更可能的值能使错误像素的期望个数最小。最可能的图像从来做不到这么好（J = ${MRF_J_TRUE} 时为 ${at(MRF_J_TRUE).map.toFixed(3)}），甚至在第一张任何单个翻转都无益的图像处就停下的 ICM 在那里也胜过它（${at(MRF_J_TRUE).icm.toFixed(3)}）：全局最优把小的真实细节抹平了，而局部最优没有动它们。高估 J 会抵消收益：到 J = 2 时，精确边缘概率（${at(2).marginal.toFixed(3)}）和 ICM（${at(2).icm.toFixed(3)}）只比带噪副本好一点点，最可能的图像则比它还差（${at(2).map.toFixed(3)}）。弱耦合时吉布斯采样紧跟精确边缘概率（J = ${MRF_J_TRUE} 时偏差 ${at(0.5).gibbsGap.toFixed(4)}）；J ≥ 1 时后验偏爱整块翻转的区域，${MRF_SWEEPS} 轮已无法在它们之间移动，偏差增大到 ${at(1.5).gibbsGap.toFixed(4)}，得到的图像甚至比带噪副本还差。`,
        )}
      </p>
    </div>
  );
}
