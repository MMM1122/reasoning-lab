"use client";
import { useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { cdData, CD_BLOCK_FLIP, CD_DATASETS, CD_GRID_J, CD_SIZES, CD_SOURCES, type CdSource } from "@/lib/algorithms/contrastive";
import { avgLogLik, avgPseudoLik, localSums, ML_J_MAX } from "@/lib/algorithms/learnMrf";
import { pairSums } from "@/lib/algorithms/mrf";
import { localHistogram, rmFit, rmObjective, type RmRow } from "@/lib/algorithms/ratioMatching";
import { CD_RECORDED } from "./ContrastiveLab";
import { MrfGrid } from "./MrfLab";

/** rmRow(source, n) for every cell (4 d.p.); recomputed by a unit test. */
export const RM_RECORDED: RmRow[] = [
  { source: "grid", n: 20, ml: [0.5017, 0.0316], pl: [0.5132, 0.0521], rm: [0.5078, 0.057], plCapped: 0, rmCapped: 0, plFromMl: 0.044, rmFromMl: 0.0504 },
  { source: "grid", n: 100, ml: [0.5004, 0.0172], pl: [0.5016, 0.0212], rm: [0.5093, 0.0255], plCapped: 0, rmCapped: 0, plFromMl: 0.0171, rmFromMl: 0.0253 },
  { source: "blocks", n: 20, ml: [0.5309, 0], pl: [3, 0], rm: [3, 0], plCapped: 30, rmCapped: 30, plFromMl: 2.4691, rmFromMl: 2.4691 },
  { source: "blocks", n: 100, ml: [0.5309, 0], pl: [3, 0], rm: [3, 0], plCapped: 30, rmCapped: 30, plFromMl: 2.4691, rmFromMl: 2.4691 },
  { source: "noisyBlocks", n: 20, ml: [0.3675, 0.0376], pl: [0.4581, 0.0859], rm: [0.5228, 0.1093], plCapped: 0, rmCapped: 0, plFromMl: 0.1035, rmFromMl: 0.1736 },
  { source: "noisyBlocks", n: 100, ml: [0.3657, 0.0147], pl: [0.4476, 0.0331], rm: [0.51, 0.043], plCapped: 0, rmCapped: 0, plFromMl: 0.0842, rmFromMl: 0.1479 },
];

const SETS_SHOWN = 20;
const SHOWN = 4;
const CURVE_JS = Array.from({ length: 61 }, (_, i) => +(i * 0.05).toFixed(2));
const PREDICT = { source: "noisyBlocks" as const, n: 100 };
const cellOf = <R extends { source: CdSource; n: number }>(rows: R[], source: CdSource, n: number) => rows.find((r) => r.source === source && r.n === n)!;

/** Ratio matching against pseudo-likelihood and exact maximum likelihood for the grid's coupling J. */
export function RatioMatchingLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const r = cellOf(RM_RECORDED, PREDICT.source, PREDICT.n);
  const cd1 = cellOf(CD_RECORDED, PREDICT.source, PREDICT.n).cd1[0];
  const pl = r.pl[0];
  const answer = Math.abs(pl - cd1) < Math.abs(pl - r.ml[0]) ? 1 : Math.abs(pl - r.ml[0]) < 0.03 ? 0 : 2;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-rm-lab>
      <h3 className="font-medium">{t("Ratio matching: learning J from one-pixel flips", "比率匹配：从单个像素的翻转学习 J")}</h3>
      <p className="text-sm">
        {t(
          "Ratio matching (Hyvärinen, 2007) is a form of score matching for binary data. For every training image and every pixel, it compares the image with the same image with that pixel flipped, through the ratio of their probabilities, in which Z cancels. It then picks the J that makes the squared g(u) = 1/(1 + u) of those ratios as small as possible. In this model the ratio for pixel d is e^(2J·v), where v = x_d·Σ neighbours, so g(u) is σ(−2J·v): the model's probability that pixel d has the other value given its neighbours. Pseudo-likelihood looks at exactly the same quantity, but with log loss instead of squared loss. Both therefore see the training images only through the local sums v, never through any image as a whole.",
          "比率匹配（ratio matching，Hyvärinen，2007）是针对二值数据的一种得分匹配（score matching）。对每张训练图像的每个像素，它把这张图像与只翻转该像素的同一张图像相比，看两者概率之比，Z 在比值中被消去。然后它选出使这些比值的 g(u) = 1/(1 + u) 的平方尽可能小的 J。在这个模型中，像素 d 的比值为 e^(2J·v)，其中 v = x_d·Σ 邻居，所以 g(u) 就是 σ(−2J·v)：给定邻居时模型认为像素 d 取另一个值的概率。伪似然看的是完全相同的量，只是用对数损失而不是平方损失。所以两者都只通过局部和 v 看训练图像，从不看任何一张完整的图像。",
        )}
      </p>
      <TeX block>{"J_{\\mathrm{RM}} = \\arg\\min_J \\frac{1}{n}\\sum_{x \\in \\mathcal{D}} \\sum_{d=1}^{16} \\sigma(-2Jv_d)^2, \\qquad J_{\\mathrm{PL}} = \\arg\\min_J \\frac{1}{n}\\sum_{x \\in \\mathcal{D}} \\sum_{d=1}^{16} -\\ln \\sigma(2Jv_d)"}</TeX>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `v_d = x_d·Σ_{j∈N(d)} x_j: pixel d's agreement with its 2, 3 or 4 neighbours, from −4 to 4; flipping pixel d changes the agreement sum S by −2v_d, so P(x)/P(x with d flipped) = e^(2J·v_d); σ(z) = 1/(1 + e^(−z)). Both objectives fall forever as J grows when no pixel in any image has v < 0, so, like the other estimators, they are searched on [−3, ${ML_J_MAX}] and a set reaching the cap is counted. The ratio-matching objective is scanned on a 0.01 grid and the best point is refined by golden-section search.`,
          `v_d = x_d·Σ_{j∈N(d)} x_j：像素 d 与它的 2、3 或 4 个邻居的一致程度，从 −4 到 4；翻转像素 d 会让一致和 S 改变 −2v_d，所以 P(x)/P(翻转 d 后的 x) = e^(2J·v_d)；σ(z) = 1/(1 + e^(−z))。当所有图像中都没有像素满足 v < 0 时，两个目标都随 J 增大而一直下降，所以和其他估计一样，在 [−3, ${ML_J_MAX}] 上搜索，并统计到达上限的训练集。比率匹配的目标先在 0.01 的网格上扫描，再用黄金分割搜索细化最佳点。`,
        )}
      </p>
      <RmExplorer />
      <Predict
        question={{
          en: `The ${PREDICT.n} training images are two-block images with ${100 * CD_BLOCK_FLIP}% of pixels flipped. Exact maximum likelihood gives J = ${r.ml[0].toFixed(3)} on average, and CD-1 in the previous lab ${cd1.toFixed(3)}. Where does pseudo-likelihood land?`,
          zh: `${PREDICT.n} 张训练图像是有 ${100 * CD_BLOCK_FLIP}% 像素翻转的两块图像。精确最大似然平均给出 J = ${r.ml[0].toFixed(3)}，上一个实验中的 CD-1 给出 ${cd1.toFixed(3)}。伪似然会落在哪里？`,
        }}
        options={[
          { en: "Next to maximum likelihood", zh: "最大似然旁边" },
          { en: "Next to CD-1", zh: "CD-1 旁边" },
          { en: "Beyond both, at a larger J", zh: "比两者都大的 J" },
        ]}
        answer={answer}
        explanation={{
          en: `Next to CD-1: ${pl.toFixed(3)} against ${cd1.toFixed(3)}, and set by set as well. That is no coincidence. A Gibbs sweep flips pixel d with probability σ(−2J·v_d), and a flip changes the agreement by −2v_d, so to first order the expected change in agreement after one sweep from the data is −2·Σ v_d·σ(−2J·v_d). That is minus the pseudo-likelihood gradient, so CD-1 stops where pseudo-likelihood does. The two differ only because, within a sweep, later pixels see the earlier pixels' flips. Ratio matching is further off still (${r.rm[0].toFixed(3)}). All three look only at what flipping one pixel of a training image would do, and none of them notices that the model at its J would rarely produce such images.`,
          zh: `CD-1 旁边：${pl.toFixed(3)} 对 ${cd1.toFixed(3)}，逐个训练集也是如此。这并非巧合。一次吉布斯扫描以概率 σ(−2J·v_d) 翻转像素 d，而一次翻转使一致和改变 −2v_d，所以一阶近似下，从数据出发扫描一次后一致和的期望变化为 −2·Σ v_d·σ(−2J·v_d)。这正是伪似然梯度的相反数，所以 CD-1 停在伪似然停的地方。两者的差别只在于：同一次扫描中，后面的像素会看到前面像素的翻转。比率匹配离得更远（${r.rm[0].toFixed(3)}）。三者都只看翻转训练图像的一个像素会怎样，没有一个注意到：在它们的 J 下，模型很少会产生这样的图像。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <RmTable />}
    </div>
  );
}

/** One training set: the three objectives against J and the local sums they depend on. */
export function RmExplorer({ initialSource = 0, initialN = 0, initialSet = 0 }: { initialSource?: number; initialN?: number; initialSet?: number }) {
  const { t } = useT();
  const [si, setSi] = useState(initialSource);
  const [ni, setNi] = useState(initialN);
  const [d, setD] = useState(initialSet);
  const source = CD_SOURCES[si];
  const n = CD_SIZES[ni];
  const images = cdData(source, n, d);
  const f = rmFit(images);
  const locals = localSums(images);
  const hist = localHistogram(images);
  const raw = {
    ml: CURVE_JS.map((J) => -avgLogLik(J, f.sBar)),
    pl: CURVE_JS.map((J) => -avgPseudoLik(J, locals, n)),
    rm: CURVE_JS.map((J) => rmObjective(J, locals, n)),
  };
  const scaled = (v: number[]) => {
    const lo = Math.min(...v);
    const hi = Math.max(...v);
    return v.map((x) => (hi > lo ? (x - lo) / (hi - lo) : 0));
  };
  const s = { ml: scaled(raw.ml), pl: scaled(raw.pl), rm: scaled(raw.rm) };
  const data = CURVE_JS.map((J, i) => ({ J, ml: +s.ml[i].toFixed(4), pl: +s.pl[i].toFixed(4), rm: +s.rm[i].toFixed(4) }));
  const sourceLabel = (src: CdSource) =>
    src === "grid"
      ? t(`drawn from the grid model (J = ${CD_GRID_J})`, `从网格模型抽取（J = ${CD_GRID_J}）`)
      : src === "blocks"
        ? t("two-block images", "两块图像")
        : t(`two-block images, ${100 * CD_BLOCK_FLIP}% pixels flipped`, `两块图像，${100 * CD_BLOCK_FLIP}% 像素翻转`);
  const fmtJ = (J: number) => (J >= ML_J_MAX ? t(`${ML_J_MAX} (cap)`, `${ML_J_MAX}（上限）`) : J.toFixed(4));
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const total = n * 16;
  return (
    <div className="space-y-2 border border-line p-3" data-rm={`${source}|${n}|${d + 1}|${f.sBar.toFixed(3)}|${f.ml.toFixed(4)}|${f.pl.toFixed(4)}|${f.rm.toFixed(4)}|${hist.join(",")}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("images to fit", "要拟合的图像")}</span>
          <select className={`${selectClass} max-w-full`} value={si} onChange={(e) => setSi(Number(e.target.value))}>
            {CD_SOURCES.map((src, i) => (
              <option key={src} value={i}>
                {sourceLabel(src)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("number of images", "图像的数量")}</span>
          <select className={`${selectClass} max-w-full`} value={ni} onChange={(e) => setNi(Number(e.target.value))}>
            {CD_SIZES.map((sz, i) => (
              <option key={sz} value={i}>
                {sz}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <Slider label={t("ratio-matching training set", "比率匹配训练集")} value={d} min={0} max={SETS_SHOWN - 1} onChange={setD} format={(v) => t(`${v + 1} of ${CD_DATASETS}`, `第 ${v + 1} 个，共 ${CD_DATASETS} 个`)} />
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        {images.slice(0, SHOWN).map((m, i) => (
          <MrfGrid key={i} label={t(`image ${i + 1}: S = ${pairSums()[m]}`, `图像 ${i + 1}：S = ${pairSums()[m]}`)} mask={m} truth={m} />
        ))}
      </div>
      <p className="font-mono text-xs">
        {t(
          `S̄ = ${f.sBar.toFixed(3)}; maximum likelihood J = ${fmtJ(f.ml)}; pseudo-likelihood J = ${fmtJ(f.pl)}; ratio matching J = ${fmtJ(f.rm)}`,
          `S̄ = ${f.sBar.toFixed(3)}；最大似然 J = ${fmtJ(f.ml)}；伪似然 J = ${fmtJ(f.pl)}；比率匹配 J = ${fmtJ(f.rm)}`,
        )}
      </p>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Local sums", "局部和")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className={`${head} min-w-36`}>{t("local sum v", "局部和 v")}</th>
              {hist.map((_, i) => (
                <th key={i} className={head}>
                  {i - 4}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-line">
              <td className={cell}>{t("pixels", "像素数")}</td>
              {hist.map((c, i) => (
                <td key={i} className={cell}>
                  {c}
                </td>
              ))}
            </tr>
            <tr className="border-t border-line">
              <td className={cell}>{t("share", "比例")}</td>
              {hist.map((c, i) => (
                <td key={i} className={cell}>
                  {`${((100 * c) / total).toFixed(1)}%`}
                </td>
              ))}
            </tr>
            <tr className="border-t border-line">
              <td className={cell}>{t("σ(−2Jv) at the RM J", "比率匹配 J 处的 σ(−2Jv)")}</td>
              {hist.map((_, i) => (
                <td key={i} className={cell}>
                  {(1 / (1 + Math.exp(2 * f.rm * (i - 4)))).toFixed(3)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="h-56 w-full">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 14, left: 4 }} title={t("Three objectives against J", "三个目标随 J 的变化")} desc={t("For the chosen training set: the negative log-likelihood per image, the negative log pseudo-likelihood per image and the ratio-matching objective per image as J runs from 0 to 3, each rescaled so that its range on the plot runs from 0 to 1; each method's estimate is where its curve is lowest." + CHART_KEYS.en, "对选定的训练集：每张图像的负对数似然、负对数伪似然和比率匹配目标在 J 从 0 到 3 时的变化，各自缩放使其在图上的范围为 0 到 1；每种方法的估计都在其曲线最低处。" + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
            <XAxis dataKey="J" type="number" domain={[0, 3]} stroke="var(--muted)" fontSize={11} label={{ value: t("coupling J", "耦合 J"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[0, 1]} stroke="var(--muted)" fontSize={11} label={{ value: t("rescaled", "缩放后"), angle: -90, position: "insideLeft", fill: "var(--muted)", fontSize: 11, dy: 25 }} />
            <Tooltip {...tooltipStyle} labelFormatter={(l) => `J = ${l}`} />
            <Legend verticalAlign="top" itemSorter={null} wrapperStyle={{ fontSize: 11, paddingBottom: 6 }} formatter={(value) => <span style={{ color: "var(--text)" }}>{value}</span>} />
            <Line dataKey="ml" name={t("negative log-likelihood", "负对数似然")} stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line dataKey="pl" name={t("negative log pseudo-likelihood", "负对数伪似然")} stroke="var(--series-2)" strokeWidth={2} strokeDasharray="5 3" dot={false} isAnimationActive={false} />
            <Line dataKey="rm" name={t("ratio matching", "比率匹配")} stroke="var(--series-3)" strokeWidth={2} strokeDasharray="2 3" dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `local sums over all ${n} images × 16 pixels; pseudo-likelihood and ratio matching depend on the images only through this row of counts, maximum likelihood only through S̄ = Σ_v count·v / 2n, since every neighbouring pair is counted from both of its pixels; each curve is rescaled on its own, so only the positions of the minima, not the heights, compare; filled = +1`,
          `对全部 ${n} 张图像 × 16 个像素统计的局部和；伪似然与比率匹配只通过这一行计数依赖于图像，最大似然只通过 S̄ = Σ_v 计数·v / 2n，因为每对相邻像素从它的两个像素各数了一次；每条曲线各自缩放，所以只能比较最小值的位置，不能比较高度；填充 = +1`,
        )}
      </p>
    </div>
  );
}

/** Ratio matching, pseudo-likelihood and maximum likelihood by training images and size. */
export function RmTable({ rows = RM_RECORDED }: { rows?: RmRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const g20 = cellOf(rows, "grid", 20);
  const g100 = cellOf(rows, "grid", 100);
  const b20 = cellOf(rows, "blocks", 20);
  const nb100 = cellOf(rows, "noisyBlocks", 100);
  const ms = ([m, sd]: [number, number]) => (m >= ML_J_MAX ? t(`${ML_J_MAX} (cap)`, `${ML_J_MAX}（上限）`) : `${m.toFixed(3)} (${sd.toFixed(3)})`);
  const sourceName = (s: CdSource) => (s === "grid" ? t("grid model", "网格模型") : s === "blocks" ? t("two blocks", "两块") : t("two blocks, noisy", "两块，带噪"));
  return (
    <div className="space-y-2" data-rm-table={rows.map((r) => `${r.source}/${r.n}:${r.ml[0]}/${r.pl[0]}/${r.rm[0]}/${r.plCapped},${r.rmCapped}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Ratio matching table", "比率匹配表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-28`}>{t("images", "图像")}</th>
              <th className={head}>n</th>
              <th className={head}>{t("exact ML", "精确最大似然")}</th>
              <th className={head}>{t("pseudo-likelihood", "伪似然")}</th>
              <th className={head}>{t("ratio matching", "比率匹配")}</th>
              <th className={head}>{t("CD-1 (previous lab)", "CD-1（上一个实验）")}</th>
              <th className={head}>{t("PL from ML", "伪似然离 ML")}</th>
              <th className={head}>{t("RM from ML", "比率匹配离 ML")}</th>
              <th className={head}>{t("at the cap: PL, RM", "到达上限：伪似然、比率匹配")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.source}/${r.n}`} className="border-t border-line">
                <td className={cell}>{sourceName(r.source)}</td>
                <td className={cell}>{r.n}</td>
                <td className={cell}>{ms(r.ml)}</td>
                <td className={cell}>{ms(r.pl)}</td>
                <td className={cell}>{ms(r.rm)}</td>
                <td className={cell}>{cellOf(CD_RECORDED, r.source, r.n).cd1[0].toFixed(3)}</td>
                <td className={cell}>{r.plFromMl.toFixed(4)}</td>
                <td className={cell}>{r.rmFromMl.toFixed(4)}</td>
                <td className={cell}>{`${r.plCapped}, ${r.rmCapped}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `the contrastive-divergence lab's ${CD_DATASETS} training sets per row; estimates: mean (sd) over training sets; from ML: root mean square distance from the same set's maximum-likelihood J; CD-1: its mean over its last 100 of 200 steps, from the previous lab (on clean blocks still rising); at the cap: training sets whose estimate is at J = ${ML_J_MAX}, where the objective was still falling.`,
          `每行使用对比散度实验中的 ${CD_DATASETS} 个训练集；估计：在训练集上的平均（标准差）；离 ML：与同一训练集的最大似然 J 之间的均方根距离；CD-1：它在 200 步中最后 100 步上的平均，取自上一个实验（在干净的两块图像上仍在上升）；到达上限：估计停在 J = ${ML_J_MAX}、目标仍在下降的训练集个数。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `On the model's own images all three methods find the true coupling. Maximum likelihood is the most precise (sd ${g20.ml[1].toFixed(3)} with ${g20.n} images), pseudo-likelihood less so (${g20.pl[1].toFixed(3)}) and ratio matching least (${g20.rm[1].toFixed(3)}; ${g100.rm[1].toFixed(3)} against ${g100.ml[1].toFixed(3)} with ${g100.n} images). Both of the cheaper methods throw away the information in how whole images are distributed. On clean two-block images every pixel agrees with at least as many neighbours as it disagrees with (v ≥ 0 everywhere), so both local objectives keep falling as J grows: ${b20.plCapped} of ${CD_DATASETS} sets reach the cap for each, the same runaway as CD-1 in the previous lab. On noisy blocks pseudo-likelihood lands next to CD-1 (${nb100.pl[0].toFixed(3)} against ${cellOf(CD_RECORDED, "noisyBlocks", nb100.n).cd1[0].toFixed(3)}), as the first-order argument predicts, and ratio matching lands further from maximum likelihood still (${nb100.rm[0].toFixed(3)} against ${nb100.ml[0].toFixed(3)}). With the wrong model, methods that are all consistent for the right one estimate different things, and none of them is "the" J of the data. They answer different questions about the same images.`,
          `在模型自己的图像上，三种方法都找到了真实的耦合。最大似然最精确（${g20.n} 张图像时标准差为 ${g20.ml[1].toFixed(3)}），伪似然次之（${g20.pl[1].toFixed(3)}），比率匹配最差（${g20.rm[1].toFixed(3)}；${g100.n} 张图像时为 ${g100.rm[1].toFixed(3)}，最大似然为 ${g100.ml[1].toFixed(3)}）。两种较便宜的方法都丢掉了整张图像如何分布的信息。在干净的两块图像上，每个像素与邻居一致的个数都不少于不一致的个数（处处 v ≥ 0），所以两个局部目标都随 J 增大而一直下降：两种方法都有 ${b20.plCapped} 个（共 ${CD_DATASETS} 个）训练集到达上限，与上一个实验中 CD-1 的失控相同。在带噪的两块图像上，伪似然落在 CD-1 旁边（${nb100.pl[0].toFixed(3)} 对 ${cellOf(CD_RECORDED, "noisyBlocks", nb100.n).cd1[0].toFixed(3)}），正如一阶论证所预言的；比率匹配离最大似然更远（${nb100.rm[0].toFixed(3)} 对 ${nb100.ml[0].toFixed(3)}）。模型不对时，那些对正确模型都一致的方法估计的是不同的东西，没有哪一个是数据“唯一的” J。它们是在对同一批图像回答不同的问题。`,
        )}
      </p>
    </div>
  );
}
