"use client";
import { useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { cdData, cdSeed, oneColourShare, runCd, CD_DATASETS, CD_GRID_J, CD_BLOCK_FLIP, CD_RATE, CD_SEED, CD_SIZES, CD_SOURCES, CD_STEPS, type CdMethod, type CdRow, type CdSource } from "@/lib/algorithms/contrastive";
import { meanAgreement, mlEstimate, partition } from "@/lib/algorithms/learnMrf";
import { pairSums, samplePrior } from "@/lib/algorithms/mrf";
import { mulberry32 } from "@/lib/random/rng";
import { MrfGrid } from "./MrfLab";

/** cdRow(source, n) for every cell (4 d.p.; one-colour shares 4 significant figures); recomputed by a unit test. */
export const CD_RECORDED: CdRow[] = [
  { source: "grid", n: 20, sBar: 14.963, ml: [0.5017, 0.0316], cd1: [0.5092, 0.0387], cd10: [0.503, 0.0321], pcd: [0.505, 0.0338], fromMl: [0.0205, 0.0039, 0.0086], oneColour: [0.1786, 0.1671] },
  { source: "grid", n: 100, sBar: 14.928, ml: [0.5004, 0.0172], cd1: [0.4996, 0.0183], cd10: [0.5011, 0.0175], pcd: [0.5013, 0.018], fromMl: [0.0084, 0.0016, 0.0033], oneColour: [0.164, 0.1651] },
  { source: "blocks", n: 20, sBar: 16, ml: [0.5309, 0], cd1: [1.8767, 0.0193], cd10: [0.5348, 0.0029], pcd: [0.5332, 0.0075], fromMl: [1.346, 0.0049, 0.0077], oneColour: [0.9976, 0.2141] },
  { source: "blocks", n: 100, sBar: 16, ml: [0.5309, 0], cd1: [1.8803, 0.0117], cd10: [0.5336, 0.0018], pcd: [0.5313, 0.0036], fromMl: [1.3495, 0.0033, 0.0035], oneColour: [0.9976, 0.2141] },
  { source: "noisyBlocks", n: 20, sBar: 10.2, ml: [0.3675, 0.0376], cd1: [0.457, 0.0756], cd10: [0.3677, 0.0379], pcd: [0.372, 0.04], fromMl: [0.0976, 0.0045, 0.0072], oneColour: [0.1077, 0.036] },
  { source: "noisyBlocks", n: 100, sBar: 10.116, ml: [0.3657, 0.0147], cd1: [0.447, 0.0302], cd10: [0.3654, 0.0147], pcd: [0.3665, 0.0147], fromMl: [0.0828, 0.0017, 0.0031], oneColour: [0.09671, 0.03512] },
];

const SETS_SHOWN = 20;
const SHOWN = 4;
const DRAWS = 4;
const PREDICT = { source: "blocks" as const, n: 100 };
/** CD-1 on training set 1 of 20 clean two-block images with its own seed, run on: J after 200, 1,000 and 3,000 steps (unit-tested) */
export const CD1_LONG_RUN: [number, number][] = [
  [200, 2.004],
  [1000, 2.712],
  [3000, 3.252],
];
const cellOf = (rows: CdRow[], source: CdSource, n: number) => rows.find((r) => r.source === source && r.n === n)!;

/** Contrastive divergence against exact maximum likelihood for the grid's coupling J. */
export function ContrastiveLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const r = cellOf(CD_RECORDED, PREDICT.source, PREDICT.n);
  const answer = Math.abs(r.cd1[0] - r.ml[0]) < 0.1 ? 0 : r.cd1[0] > r.ml[0] ? 1 : 2;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-cd-lab>
      <h3 className="font-medium">{t("Contrastive divergence: learning J without Z, from short Gibbs runs", "对比散度：不用 Z、只靠短吉布斯链学习 J")}</h3>
      <p className="text-sm">
        {t(
          "Maximum likelihood climbs the gradient S̄ − E_J[S]: the agreement in the training images minus the agreement the model expects. The expectation needs a sum over every image, possible on a 4 × 4 grid but not on a real one. Contrastive divergence (CD-k) estimates it instead from samples: start a Gibbs chain at each training image, run k sweeps at the current J, and use the samples' mean agreement. Persistent contrastive divergence (PCD) never restarts its chains: each step gives them one more sweep at the new J, so they can wander away from the data. All three take the same 200 steps from J = 0 as exact gradient ascent, so the only difference is the estimate of E_J[S].",
          "最大似然沿梯度 S̄ − E_J[S] 上升：训练图像中的一致减去模型期望的一致。这个期望需要对每一张图像求和，在 4 × 4 的网格上可以做到，在真实图像上却不行。对比散度（contrastive divergence，CD-k）改用样本来估计它：从每张训练图像出发启动一条吉布斯链（Gibbs chain），在当前 J 下做 k 次扫描，用样本的平均一致作为估计。持续对比散度（persistent contrastive divergence，PCD）从不重启它的链：每一步都在新的 J 下让它们再扫描一次，所以它们可以离开数据走远。三种方法都与精确梯度上升一样从 J = 0 走同样的 200 步，所以唯一的区别就是对 E_J[S] 的估计。",
        )}
      </p>
      <TeX block>{"\\frac{\\partial}{\\partial J} \\frac{1}{n}\\ln P(\\mathcal{D}) = \\bar S - \\mathbb{E}_J[S] \\;\\approx\\; \\bar S - \\frac{1}{n}\\sum_{c=1}^{n} S\\big(x_c^{(k)}\\big)"}</TeX>
      <TeX block>{"J \\leftarrow J + \\eta \\, \\big(\\bar S - \\widehat{\\mathbb{E}}[S]\\big)"}</TeX>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `𝒟: the n training images; S: the agreement sum over the 24 neighbouring pairs (agreements minus disagreements); S̄: its mean over the training images; x_c^(k): chain c after k Gibbs sweeps at the current J, started at training image c (CD-k) or carried over from the previous step (PCD, one sweep per step); η = ${CD_RATE}; a sweep updates the 16 pixels in order, each from P(x_i = +1 | neighbours) = σ(2J·Σ neighbours). Each method's estimate is the mean of its last ${CD_STEPS / 2} iterates, which averages out most of the sampling noise but not a bias.`,
          `𝒟：n 张训练图像；S：24 对相邻像素上的一致和（一致数减不一致数）；S̄：它在训练图像上的平均；x_c^(k)：在当前 J 下做 k 次吉布斯扫描之后的第 c 条链，从第 c 张训练图像出发（CD-k），或沿用上一步的链（PCD，每步扫描一次）；η = ${CD_RATE}；一次扫描按顺序更新 16 个像素，每个都从 P(x_i = +1 | 邻居) = σ(2J·Σ 邻居) 中抽取。每种方法的估计是它最后 ${CD_STEPS / 2} 个迭代值的平均，这能平均掉大部分抽样噪声，但平均不掉偏差。`,
        )}
      </p>
      <CdExplorer />
      <Predict
        question={{
          en: `The ${PREDICT.n} training images are clean two-block images (one half +1, the other −1). Exact maximum likelihood gives J = ${r.ml[0].toFixed(2)}. Where is CD-1 after ${CD_STEPS} steps?`,
          zh: `${PREDICT.n} 张训练图像都是干净的两块图像（一半 +1，另一半 −1）。精确最大似然给出 J = ${r.ml[0].toFixed(2)}。CD-1 走了 ${CD_STEPS} 步之后在哪里？`,
        }}
        options={[
          { en: "About the same J", zh: "大致相同的 J" },
          { en: "A much larger J", zh: "大得多的 J" },
          { en: "A much smaller J", zh: "小得多的 J" },
        ]}
        answer={answer}
        explanation={{
          en: `A much larger J: ${r.cd1[0].toFixed(3)} on average against ${r.ml[0].toFixed(3)}. CD-1 only asks whether one sweep from the data changes the agreement. From a two-block image a sweep at a moderate J flips pixels along the boundary and the edges, lowering S, so CD-1 keeps raising J, and it never stops: the chance that a sweep flips a pixel shrinks as J grows but never reaches zero, so its gradient estimate stays positive (on the first training set of 20 images, J is ${CD1_LONG_RUN[0][1]} after ${CD1_LONG_RUN[0][0]} steps and ${CD1_LONG_RUN[2][1]} after ${CD1_LONG_RUN[2][0].toLocaleString("en-US")}). It never sees that a model with that J draws an image that is all one colour ${(100 * r.oneColour[0]).toFixed(1)}% of the time, because its chains never leave the data. Maximum likelihood compares the data with the model's whole distribution, and with ${(100 * r.oneColour[1]).toFixed(1)}% all one colour its model expects S̄ = 16 exactly. Ten sweeps, or chains that persist, get far enough from the data to see the difference (${r.cd10[0].toFixed(3)} and ${r.pcd[0].toFixed(3)}).`,
          zh: `大得多的 J：平均为 ${r.cd1[0].toFixed(3)}，而最大似然为 ${r.ml[0].toFixed(3)}。CD-1 只问：从数据出发扫描一次，一致程度会不会改变？从两块图像出发，在中等的 J 下扫描一次会翻转边界和边缘上的像素，降低 S，所以 CD-1 一直增大 J，而且永远停不下来：J 越大，一次扫描翻转像素的机会越小，但永远不为零，所以它的梯度估计一直为正（在 20 张图像的第一个训练集上，J 在 ${CD1_LONG_RUN[0][0]} 步之后为 ${CD1_LONG_RUN[0][1]}，${CD1_LONG_RUN[2][0]} 步之后为 ${CD1_LONG_RUN[2][1]}）。它看不到：这个 J 下的模型有 ${(100 * r.oneColour[0]).toFixed(1)}% 的时间画出全是一种颜色的图像，因为它的链从不离开数据。最大似然把数据与模型的整个分布比较，在它的 J 下有 ${(100 * r.oneColour[1]).toFixed(1)}% 的图像全是一种颜色，模型期望的 S̄ 恰好为 16。扫描十次，或者让链持续下去，就能离数据足够远、看出差别（${r.cd10[0].toFixed(3)} 和 ${r.pcd[0].toFixed(3)}）。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <CdTable />}
    </div>
  );
}

const METHOD_LABELS: Record<CdMethod, [string, string]> = {
  cd1: ["CD-1", "CD-1"],
  cd10: ["CD-10", "CD-10"],
  pcd: ["PCD", "PCD"],
  exact: ["exact gradient", "精确梯度"],
};

/** One training set: J step by step for every method, and what the learned models draw. */
export function CdExplorer({ initialSource = 1, initialN = 0, initialSet = 0 }: { initialSource?: number; initialN?: number; initialSet?: number }) {
  const { t } = useT();
  const [si, setSi] = useState(initialSource);
  const [ni, setNi] = useState(initialN);
  const [d, setD] = useState(initialSet);
  const [step, setStep] = useState(CD_STEPS);
  const source = CD_SOURCES[si];
  const n = CD_SIZES[ni];
  const images = cdData(source, n, d);
  const sBar = meanAgreement(images);
  const ml = mlEstimate(sBar);
  const methods: CdMethod[] = ["cd1", "cd10", "pcd", "exact"];
  const runs = methods.map((m) => runCd(images, m, cdSeed(m, source, n, d)));
  const data = runs[0].path.map((_, s) => ({ s, cd1: +runs[0].path[s].toFixed(4), cd10: +runs[1].path[s].toFixed(4), pcd: +runs[2].path[s].toFixed(4), exact: +runs[3].path[s].toFixed(4) }));
  const at = runs.map((r) => r.path[step]);
  const drawRng = mulberry32(CD_SEED + 7);
  const us = Array.from({ length: DRAWS }, () => drawRng());
  const cd1Draws = us.map((u) => samplePrior(u, at[0]));
  const mlDraws = us.map((u) => samplePrior(u, ml));
  const sourceLabel = (s: CdSource) =>
    s === "grid"
      ? t(`drawn from the grid model (J = ${CD_GRID_J})`, `从网格模型抽取（J = ${CD_GRID_J}）`)
      : s === "blocks"
        ? t("two-block images", "两块图像")
        : t(`two-block images, ${100 * CD_BLOCK_FLIP}% pixels flipped`, `两块图像，${100 * CD_BLOCK_FLIP}% 像素翻转`);
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  return (
    <div className="space-y-2 border border-line p-3" data-cd={`${source}|${n}|${d + 1}|${step}|${sBar.toFixed(3)}|${ml.toFixed(4)}|${at.map((v) => v.toFixed(4)).join(",")}|${runs.map((r) => r.estimate.toFixed(4)).join(",")}|${cd1Draws.map((s) => pairSums()[s]).join(",")}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("images to learn from", "用来学习的图像")}</span>
          <select className={`${selectClass} max-w-full`} value={si} onChange={(e) => setSi(Number(e.target.value))}>
            {CD_SOURCES.map((s, i) => (
              <option key={s} value={i}>
                {sourceLabel(s)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("how many images", "图像数量")}</span>
          <select className={`${selectClass} max-w-full`} value={ni} onChange={(e) => setNi(Number(e.target.value))}>
            {CD_SIZES.map((s, i) => (
              <option key={s} value={i}>
                {s}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-4">
        <div className="min-w-48 flex-1">
          <Slider label={t("CD training set", "CD 训练集")} value={d} min={0} max={SETS_SHOWN - 1} onChange={setD} format={(v) => t(`${v + 1} of ${CD_DATASETS}`, `第 ${v + 1} 个，共 ${CD_DATASETS} 个`)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("after gradient step", "第几步梯度之后")} value={step} min={0} max={CD_STEPS} onChange={setStep} />
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        {images.slice(0, SHOWN).map((s, i) => (
          <MrfGrid key={i} label={t(`training ${i + 1}: S = ${pairSums()[s]}`, `训练 ${i + 1}：S = ${pairSums()[s]}`)} mask={s} truth={s} />
        ))}
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Coupling by method", "各方法的耦合")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className={`${head} min-w-36`}>{t("method", "方法")}</th>
              <th className={head}>{t(`J after step ${step}`, `第 ${step} 步之后的 J`)}</th>
              <th className={head}>{t("estimate", "估计")}</th>
              <th className={head}>{t("model's E[S] at the estimate", "估计处模型的 E[S]")}</th>
              <th className={head}>{t("all one colour", "全为一种颜色")}</th>
            </tr>
          </thead>
          <tbody>
            {methods.map((m, i) => (
              <tr key={m} className="border-t border-line">
                <td className={cell}>{t(...METHOD_LABELS[m])}</td>
                <td className={cell}>{at[i].toFixed(4)}</td>
                <td className={cell}>{runs[i].estimate.toFixed(4)}</td>
                <td className={cell}>{partition(runs[i].estimate).mean.toFixed(2)}</td>
                <td className={cell}>{`${(100 * oneColourShare(runs[i].estimate)).toFixed(1)}%`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="h-56 w-full">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 14, left: 4 }} title={t("The coupling J step by step", "逐步的耦合 J")} desc={t(`For the chosen training set: J after each of ${CD_STEPS} gradient steps from 0 for CD-1, CD-10, persistent CD and the exact gradient, with the maximum-likelihood J as a horizontal line.` + CHART_KEYS.en, `对选定的训练集：CD-1、CD-10、持续 CD 和精确梯度从 0 出发、${CD_STEPS} 步梯度中每一步之后的 J，并以最大似然的 J 作为水平线。` + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
            <XAxis dataKey="s" type="number" domain={[0, CD_STEPS]} stroke="var(--muted)" fontSize={11} label={{ value: t("gradient step", "梯度步"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[0, "auto"]} stroke="var(--muted)" fontSize={11} label={{ value: t("coupling J", "耦合 J"), angle: -90, position: "insideLeft", fill: "var(--muted)", fontSize: 11, dy: 30 }} />
            <Tooltip {...tooltipStyle} labelFormatter={(l) => t(`after step ${l}`, `第 ${l} 步之后`)} />
            <Legend verticalAlign="top" itemSorter={null} wrapperStyle={{ fontSize: 11, paddingBottom: 6 }} formatter={(value) => <span style={{ color: "var(--text)" }}>{value}</span>} />
            <ReferenceLine y={ml} stroke="var(--muted)" strokeDasharray="3 3" />
            <ReferenceLine x={step} stroke="var(--muted)" strokeDasharray="1 3" />
            <Line dataKey="cd1" name="CD-1" stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line dataKey="cd10" name="CD-10" stroke="var(--series-2)" strokeWidth={2} strokeDasharray="5 3" dot={false} isAnimationActive={false} />
            <Line dataKey="pcd" name="PCD" stroke="var(--series-3)" strokeWidth={2} strokeDasharray="2 3" dot={false} isAnimationActive={false} />
            <Line dataKey="exact" name={t("exact gradient", "精确梯度")} stroke="var(--muted)" strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap gap-3">
        {cd1Draws.map((s, i) => (
          <MrfGrid key={`c${i}`} label={t(`model at CD-1's J: S = ${pairSums()[s]}`, `CD-1 的 J 下的模型：S = ${pairSums()[s]}`)} mask={s} truth={s} />
        ))}
        {mlDraws.map((s, i) => (
          <MrfGrid key={`m${i}`} label={t(`model at ML's J: S = ${pairSums()[s]}`, `最大似然的 J 下的模型：S = ${pairSums()[s]}`)} mask={s} truth={s} />
        ))}
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `dashed horizontal line: the exact maximum-likelihood J = ${ml.toFixed(4)}, where the model expects S̄ = ${sBar.toFixed(3)}; the model draws are exact (from the whole distribution, not from a chain), with the same ${DRAWS} random numbers at CD-1's J after step ${step} and at the maximum-likelihood J; filled = +1`,
          `水平虚线：精确的最大似然 J = ${ml.toFixed(4)}，此时模型期望 S̄ = ${sBar.toFixed(3)}；模型的抽样是精确的（从整个分布抽取，而不是从链中），在第 ${step} 步之后 CD-1 的 J 和最大似然的 J 下使用同样的 ${DRAWS} 个随机数；填充 = +1`,
        )}
      </p>
    </div>
  );
}

/** Contrastive divergence against exact maximum likelihood, by training images and size. */
export function CdTable({ rows = CD_RECORDED }: { rows?: CdRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const g20 = cellOf(rows, "grid", 20);
  const b100 = cellOf(rows, "blocks", 100);
  const nb100 = cellOf(rows, "noisyBlocks", 100);
  const ms = ([m, s]: [number, number]) => `${m.toFixed(3)} (${s.toFixed(3)})`;
  const sourceName = (s: CdSource) => (s === "grid" ? t("grid model", "网格模型") : s === "blocks" ? t("two blocks", "两块") : t("two blocks, noisy", "两块，带噪"));
  return (
    <div className="space-y-2" data-cd-table={rows.map((r) => `${r.source}/${r.n}:${r.ml[0]}/${r.cd1[0]}/${r.cd10[0]}/${r.pcd[0]}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Contrastive divergence table", "对比散度表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-28`}>{t("images", "图像")}</th>
              <th className={head}>n</th>
              <th className={head}>S̄</th>
              <th className={head}>{t("exact ML", "精确最大似然")}</th>
              <th className={head}>CD-1</th>
              <th className={head}>CD-10</th>
              <th className={head}>PCD</th>
              <th className={head}>{t("CD-1 from ML", "CD-1 离 ML")}</th>
              <th className={head}>{t("CD-10 from ML", "CD-10 离 ML")}</th>
              <th className={head}>{t("PCD from ML", "PCD 离 ML")}</th>
              <th className={head}>{t("one colour: CD-1", "一种颜色：CD-1")}</th>
              <th className={head}>{t("one colour: ML", "一种颜色：ML")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.source}/${r.n}`} className="border-t border-line">
                <td className={cell}>{sourceName(r.source)}</td>
                <td className={cell}>{r.n}</td>
                <td className={cell}>{r.sBar.toFixed(2)}</td>
                <td className={cell}>{ms(r.ml)}</td>
                <td className={`${cell} ${r.fromMl[0] > 0.05 ? "text-warn" : ""}`}>{ms(r.cd1)}</td>
                <td className={cell}>{ms(r.cd10)}</td>
                <td className={cell}>{ms(r.pcd)}</td>
                {r.fromMl.map((v, i) => (
                  <td key={i} className={cell}>
                    {v.toFixed(4)}
                  </td>
                ))}
                <td className={cell}>{`${(100 * r.oneColour[0]).toFixed(1)}%`}</td>
                <td className={cell}>{`${(100 * r.oneColour[1]).toFixed(1)}%`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${CD_DATASETS} seeded training sets per row; S̄: mean agreement of the training images; estimates: mean (sd) over training sets; from ML: root mean square distance from the same training set's exact maximum-likelihood J; one colour: the share of images that the model at the mean estimate draws all one colour (exact); amber: CD-1 more than 0.05 from ML. On clean two-block images CD-1 is still rising at the last step, so its entry depends on the number of steps. Grid-model images are drawn exactly at J = ${CD_GRID_J}; the two-block images are one of four half-and-half images, chosen uniformly.`,
          `每行 ${CD_DATASETS} 个带种子的训练集；S̄：训练图像的平均一致；估计：在训练集上的平均（标准差）；离 ML：与同一训练集的精确最大似然 J 之间的均方根距离；一种颜色：在平均估计处的模型画出全为一种颜色的图像的比例（精确）；琥珀色：CD-1 离 ML 超过 0.05。在干净的两块图像上，CD-1 到最后一步仍在上升，所以它的数值取决于步数。网格模型的图像在 J = ${CD_GRID_J} 下精确抽取；两块图像是四种一半对一半图像中均匀选出的一种。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `When the training images come from the model itself, CD-1 lands next to maximum likelihood and is only a little noisier (${ms(g20.cd1)} against ${ms(g20.ml)} with ${g20.n} images): the data are already a sample of the model, so one sweep from them changes their agreement only by noise. When they do not, CD-1 learns something else. Clean two-block images give CD-1 a J of ${b100.cd1[0].toFixed(3)} over its last ${CD_STEPS / 2} steps, still rising, against ${b100.ml[0].toFixed(3)}: a model that draws an image all one colour ${(100 * b100.oneColour[0]).toFixed(1)}% of the time although no training image is. CD-1 asks only that one sweep should not lower the training images' agreement, which on clean blocks no finite J achieves, and it cannot see the probability the model puts far from the data. Noise in the blocks gives CD-1 a finite stopping point, but still not maximum likelihood's (${nb100.cd1[0].toFixed(3)} against ${nb100.ml[0].toFixed(3)}). Ten sweeps, or chains that persist across steps, explore enough on this tiny grid to match maximum likelihood everywhere here. On larger models with well-separated modes, even long chains can stay in one mode; that is what methods such as parallel tempering, in a lab further down this page, are for.`,
          `当训练图像来自模型本身时，CD-1 停在最大似然旁边，只是噪声稍大（${g20.n} 张图像时为 ${ms(g20.cd1)}，最大似然为 ${ms(g20.ml)}）：数据已经是模型的一个样本，所以从它们出发扫描一次，一致程度只会因噪声而改变。当数据不来自模型时，CD-1 学到的是别的东西。干净的两块图像使 CD-1 在最后 ${CD_STEPS / 2} 步上得到 J = ${b100.cd1[0].toFixed(3)}，而且仍在上升，最大似然为 ${b100.ml[0].toFixed(3)}；这个模型有 ${(100 * b100.oneColour[0]).toFixed(1)}% 的时间画出全为一种颜色的图像，尽管没有一张训练图像是这样。CD-1 只要求一次扫描不降低训练图像的一致程度，而对干净的两块图像，没有哪个有限的 J 能做到；它也看不到模型在远离数据之处放的概率。两块图像中的噪声让 CD-1 有了一个有限的停止点，但仍不是最大似然的那个（${nb100.cd1[0].toFixed(3)} 对 ${nb100.ml[0].toFixed(3)}）。扫描十次，或者让链在各步之间持续，在这个很小的网格上足以探索得足够广，在这里处处与最大似然一致。在模式彼此远离的更大模型上，即使很长的链也可能停在一个模式里；这正是平行回火（parallel tempering，见本页后面的实验）这类方法的用途。`,
        )}
      </p>
    </div>
  );
}
