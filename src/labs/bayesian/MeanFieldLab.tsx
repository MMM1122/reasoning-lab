"use client";
import { useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { exactPosterior, noisyImage, pixelErrors, thresholdImage, MRF_IMAGES, MRF_J_TRUE, MRF_JS, MRF_SEED, MRF_SWEEPS, MRF_BURN } from "@/lib/algorithms/mrf";
import { loopyBp, marginalGap, meanField, MF_MAX_SWEEPS, MF_TOL, type ApproxRow } from "@/lib/algorithms/meanField";
import { MrfGrid } from "./MrfLab";

/** approxRow(J) for every coupling (gaps 4 d.p., the rest 3 d.p.); recomputed by a unit test. */
export const APPROX_RECORDED: ApproxRow[] = [
  { J: 0, mfGap: 0, bpGap: 0, gibbsGap: 0.0229, mfErrors: 3.07, bpErrors: 3.07, gibbsErrors: 3.07, exactErrors: 3.07, mfSweeps: 1, bpConverged: 1, bpRounds: 1, boundGap: 0, mfWorst: 0, bpWorst: 0 },
  { J: 0.25, mfGap: 0.0171, bpGap: 0.0006, gibbsGap: 0.0231, mfErrors: 2.94, bpErrors: 2.965, gibbsErrors: 2.995, exactErrors: 2.965, mfSweeps: 10.03, bpConverged: 1, bpRounds: 11.405, boundGap: 0.22, mfWorst: 0.045, bpWorst: 0.003 },
  { J: 0.5, mfGap: 0.0534, bpGap: 0.0073, gibbsGap: 0.025, mfErrors: 2.295, bpErrors: 2.3, gibbsErrors: 2.41, exactErrors: 2.315, mfSweeps: 19.555, bpConverged: 1, bpRounds: 19.92, boundGap: 0.471, mfWorst: 0.387, bpWorst: 0.076 },
  { J: 0.75, mfGap: 0.064, bpGap: 0.0251, gibbsGap: 0.0315, mfErrors: 2.63, bpErrors: 2.81, gibbsErrors: 2.82, exactErrors: 2.75, mfSweeps: 12.215, bpConverged: 1, bpRounds: 23.64, boundGap: 0.41, mfWorst: 0.728, bpWorst: 0.356 },
  { J: 1, mfGap: 0.0561, bpGap: 0.0405, gibbsGap: 0.0607, mfErrors: 2.92, bpErrors: 3.18, gibbsErrors: 3.395, exactErrors: 2.965, mfSweeps: 8.355, bpConverged: 0.99, bpRounds: 17.838, boundGap: 0.373, mfWorst: 0.949, bpWorst: 0.56 },
  { J: 1.5, mfGap: 0.0622, bpGap: 0.0523, gibbsGap: 0.0908, mfErrors: 3.16, bpErrors: 3.31, gibbsErrors: 3.39, exactErrors: 3.005, mfSweeps: 6.915, bpConverged: 0.93, bpRounds: 12.339, boundGap: 0.476, mfWorst: 0.999, bpWorst: 0.941 },
  { J: 2, mfGap: 0.0782, bpGap: 0.0519, gibbsGap: 0.0606, mfErrors: 3.37, bpErrors: 3.31, gibbsErrors: 3.38, exactErrors: 3.005, mfSweeps: 5.72, bpConverged: 0.935, bpRounds: 11.123, boundGap: 0.916, mfWorst: 1, bpWorst: 0.941 },
];

const SAMPLES = 20;
const pct = (x: number) => `${Math.round(100 * x)}%`;

/** Mean field and loopy belief propagation on the noisy-image Markov network, against the exact marginals. */
export function MeanFieldLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const at = APPROX_RECORDED.find((r) => r.J === MRF_J_TRUE)!;
  const gaps = [at.mfGap, at.bpGap, at.gibbsGap];
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-mf-lab>
      <h3 className="font-medium">{t("Mean field and loopy belief propagation: approximate marginals without sampling", "平均场与环状信念传播：不靠采样的近似边缘概率")}</h3>
      <p className="text-sm">
        {t(
          "Gibbs sampling estimates marginals by counting, so its answers are noisy and it can get stuck. Two deterministic methods instead solve a set of local equations by repeated sweeps over the same 4 × 4 noisy-image network as above. Mean field pretends the pixels are independent and finds the closest such product distribution: each pixel's mean m_i (from −1 to +1) is set from its neighbours' current means, as if they were fixed numbers instead of random pixels. Loopy belief propagation runs the message passing that is exact on a tree on the grid, whose loops make the messages count the same evidence more than once. Because Z can be summed exactly here, both can be checked against the true marginals, and mean field also gives a lower bound on ln Z.",
          "吉布斯采样靠计数来估计边缘概率，所以答案带噪声，还可能卡住。另有两种确定性方法，在与上面相同的 4 × 4 带噪图像网络上反复扫描，求解一组局部方程。平均场（mean field）假装像素相互独立，找出最接近的这种乘积分布：每个像素的均值 m_i（从 −1 到 +1）由邻居当前的均值决定，就好像它们是固定的数而不是随机像素。环状信念传播（loopy belief propagation）把在树上精确的消息传递直接用在网格上，网格中的环会让消息把同一份证据重复计算。由于这里 Z 可以精确求和，两种方法都能与真正的边缘概率对照，平均场还给出 ln Z 的一个下界。",
        )}
      </p>
      <TeX block>{"m_i \\leftarrow \\tanh\\Big(J \\sum_{j \\in N(i)} m_j + h\\,y_i\\Big), \\qquad P(x_i = +1) \\approx \\tfrac{1 + m_i}{2}"}</TeX>
      <TeX block>{"\\ln Z \\;\\ge\\; J \\sum_{(i,j)} m_i m_j + h \\sum_i y_i m_i + \\sum_i H(q_i)"}</TeX>
      <TeX block>{"u_{i \\to j} = \\operatorname{artanh}\\Big(\\tanh J \\cdot \\tanh\\big(h\\,y_i + \\textstyle\\sum_{k \\in N(i) \\setminus j} u_{k \\to i}\\big)\\Big)"}</TeX>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "m_i: pixel i's mean under the product q; H(q_i): the entropy of pixel i's distribution (natural log). The bound is the expected log score under q plus q's entropy, and ln Z minus it is KL(q ‖ P) ≥ 0, so a closer q gives a tighter bound. Updating one pixel with the others fixed maximises the bound in that pixel, so mean field can only climb and always settles. u_{i→j}: the message from pixel i to neighbour j as half a log-odds; it gathers i's observation and every incoming message except the one from j, so on a tree nothing is counted twice. Loopy BP's belief for a pixel is σ(2(h·y_i + Σ incoming messages)); all messages are updated at once from the previous round.",
          "m_i：乘积分布 q 下像素 i 的均值；H(q_i)：像素 i 分布的熵（自然对数）。这个下界是 q 下对数得分的期望加上 q 的熵，ln Z 减去它等于 KL(q ‖ P) ≥ 0，所以 q 越接近，下界越紧。固定其他像素更新一个像素，会在该像素上使下界最大，所以平均场只会上升，总会停下来。u_{i→j}：像素 i 发给邻居 j 的消息，写成对数几率的一半；它汇集 i 的观测和除来自 j 之外的所有传入消息，所以在树上没有东西被重复计算。环状信念传播对一个像素的信念是 σ(2(h·y_i + Σ 传入消息))；所有消息都由上一轮的消息同时更新。",
        )}
      </p>
      <MeanFieldExplorer />
      <Predict
        question={{
          en: `At the true coupling J = ${MRF_J_TRUE}, averaged over ${MRF_IMAGES} noisy images, whose marginals are closest to the exact ones: mean field, loopy belief propagation, or Gibbs sampling with ${MRF_SWEEPS} sweeps?`,
          zh: `在真实耦合 J = ${MRF_J_TRUE} 下，在 ${MRF_IMAGES} 张带噪图像上平均，谁的边缘概率最接近精确值：平均场、环状信念传播，还是 ${MRF_SWEEPS} 轮的吉布斯采样？`,
        }}
        options={[
          { en: "Mean field", zh: "平均场" },
          { en: "Loopy belief propagation", zh: "环状信念传播" },
          { en: "Gibbs sampling", zh: "吉布斯采样" },
        ]}
        answer={gaps.indexOf(Math.min(...gaps))}
        explanation={{
          en: `Loopy belief propagation: its marginals are off by ${at.bpGap.toFixed(4)} on average, against ${at.gibbsGap.toFixed(4)} for Gibbs sampling and ${at.mfGap.toFixed(4)} for mean field. Gibbs sampling is right in the limit, but ${MRF_SWEEPS - MRF_BURN} counted sweeps leave noise of a few hundredths in every estimate. Mean field is not right even in the limit: by treating the neighbours as fixed numbers it ignores how they vary together, and it ends up overconfident, as far as ${at.mfWorst.toFixed(3)} from the exact marginal on one pixel. Loopy BP does count some evidence twice around the grid's four-pixel loops, but at weak coupling a message shrinks by roughly a factor tanh J = ${Math.tanh(MRF_J_TRUE).toFixed(3)} at each step, so the echo that returns after four steps is small.`,
          zh: `环状信念传播：它的边缘概率平均偏差 ${at.bpGap.toFixed(4)}，吉布斯采样为 ${at.gibbsGap.toFixed(4)}，平均场为 ${at.mfGap.toFixed(4)}。吉布斯采样在极限下是对的，但计数的 ${MRF_SWEEPS - MRF_BURN} 轮在每个估计里留下几个百分点的噪声。平均场即使在极限下也不对：它把邻居当作固定的数，忽略了它们如何一起变化，结果过于自信，有一个像素与精确边缘概率相差多达 ${at.mfWorst.toFixed(3)}。环状信念传播确实会沿着网格中四个像素的环把一些证据重复计算，但耦合弱时消息每走一步大约缩小为 tanh J = ${Math.tanh(MRF_J_TRUE).toFixed(3)} 倍，四步之后回来的回声很小。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <MeanFieldTable />}
    </div>
  );
}

/** One noisy image: exact marginals next to mean field and loopy BP after a chosen number of sweeps, and the gap per sweep. */
export function MeanFieldExplorer({ initialJ = MRF_JS.indexOf(MRF_J_TRUE), initialImage = 1 }: { initialJ?: number; initialImage?: number }) {
  const { t } = useT();
  const [ji, setJi] = useState(initialJ);
  const [k, setK] = useState(initialImage);
  const [sweep, setSweep] = useState<number | null>(null);
  const J = MRF_JS[ji];
  const { truth, observed } = noisyImage(k);
  const ex = exactPosterior(observed, J);
  const mf = meanField(observed, J);
  const bp = loopyBp(observed, J);
  const last = Math.max(mf.marginals.length, bp.marginals.length) - 1;
  const s = sweep === null ? last : Math.min(sweep, last);
  const mfq = mf.marginals[Math.min(s, mf.marginals.length - 1)];
  const bpq = bp.marginals[Math.min(s, bp.marginals.length - 1)];
  const bound = mf.elbo[Math.min(s, mf.elbo.length - 1)];
  const mfGap = marginalGap(mfq, ex.marginals);
  const bpGap = marginalGap(bpq, ex.marginals);
  const errs = [pixelErrors(thresholdImage(ex.marginals, observed), truth), pixelErrors(thresholdImage(mfq, observed), truth), pixelErrors(thresholdImage(bpq, observed), truth)];
  const data = Array.from({ length: last + 1 }, (_, i) => ({
    i,
    mf: +marginalGap(mf.marginals[Math.min(i, mf.marginals.length - 1)], ex.marginals).toFixed(4),
    bp: +marginalGap(bp.marginals[Math.min(i, bp.marginals.length - 1)], ex.marginals).toFixed(4),
  }));
  const settle = (c: number | null) => (c === null ? t(`not within ${MF_MAX_SWEEPS}`, `${MF_MAX_SWEEPS} 轮内没有`) : t(`after ${c}`, `第 ${c} 轮`));
  const reset = () => setSweep(null);
  return (
    <div className="space-y-2 border border-line p-3" data-mf={`${J}|${k + 1}|${s}|${mfGap.toFixed(4)}|${bpGap.toFixed(4)}|${bound.toFixed(3)}|${ex.logZ.toFixed(3)}|${mf.converged ?? "none"}|${bp.converged ?? "none"}`}>
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-48 flex-1">
          <Slider
            label={t("coupling J (approximations)", "耦合 J（近似）")}
            value={ji}
            min={0}
            max={MRF_JS.length - 1}
            onChange={(v) => {
              setJi(v);
              reset();
            }}
            format={(v) => `${MRF_JS[v]}`}
          />
        </div>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("image to clean", "要清理的图像")}</span>
          <select
            className={`${selectClass} max-w-full`}
            value={k}
            onChange={(e) => {
              setK(Number(e.target.value));
              reset();
            }}
          >
            {Array.from({ length: SAMPLES }, (_, i) => (
              <option key={i} value={i}>
                {t(`image ${i + 1} (seed ${MRF_SEED + i + 1})`, `第 ${i + 1} 张（种子 ${MRF_SEED + i + 1}）`)}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <Slider label={t("sweeps", "扫描轮数")} value={s} min={0} max={last} onChange={setSweep} />
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <MrfGrid label={t("true image", "真实图像")} mask={truth} truth={truth} />
        <MrfGrid label={t("observed", "观测")} mask={observed} truth={truth} />
        <MrfGrid label={t(`exact marginals: ${errs[0]} wrong`, `精确边缘概率：错 ${errs[0]} 个`)} shades={ex.marginals} truth={truth} />
        <MrfGrid label={t(`mean field: ${errs[1]} wrong`, `平均场：错 ${errs[1]} 个`)} shades={mfq} truth={truth} />
        <MrfGrid label={t(`loopy BP: ${errs[2]} wrong`, `环状 BP：错 ${errs[2]} 个`)} shades={bpq} truth={truth} />
      </div>
      <div className="h-56 w-full">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 14, left: 4 }} title={t("Distance from the exact marginals, sweep by sweep", "逐轮与精确边缘概率的距离")} desc={t("For the chosen image and coupling: the mean absolute difference between each method's P(x_i = +1) and the exact marginal after each sweep, for mean field and loopy belief propagation, both starting from the independent-pixel posterior at sweep 0; the vertical line marks the sweep shown in the grids." + CHART_KEYS.en, "对选定的图像和耦合：每一轮之后平均场和环状信念传播的 P(x_i = +1) 与精确边缘概率之差的绝对值的平均，两者都从第 0 轮的独立像素后验出发；竖线标出网格中显示的那一轮。" + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
            <XAxis dataKey="i" type="number" domain={[0, last]} stroke="var(--muted)" fontSize={11} label={{ value: t("sweep", "轮"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[0, "auto"]} stroke="var(--muted)" fontSize={11} label={{ value: t("mean gap", "平均偏差"), angle: -90, position: "insideLeft", fill: "var(--muted)", fontSize: 11, dy: 30 }} />
            <Tooltip {...tooltipStyle} labelFormatter={(l) => t(`sweep ${l}`, `第 ${l} 轮`)} />
            <Legend verticalAlign="top" itemSorter={null} wrapperStyle={{ fontSize: 11, paddingBottom: 6 }} formatter={(value) => <span style={{ color: "var(--text)" }}>{value}</span>} />
            <ReferenceLine x={s} stroke="var(--muted)" strokeDasharray="3 3" />
            <Line dataKey="mf" name={t("mean field", "平均场")} stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line dataKey="bp" name={t("loopy BP", "环状 BP")} stroke="var(--series-2)" strokeWidth={2} strokeDasharray="5 3" dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `shading as above; both start at sweep 0 from each pixel's posterior given its own observation alone; a method stops once nothing changes by more than ${MF_TOL} (mean field settled ${settle(mf.converged)}, loopy BP ${settle(bp.converged)}); past that point its grid stays as it ended`,
          `阴影同上；两者在第 0 轮都从每个像素只看自己观测时的后验出发；一种方法在所有变化都不超过 ${MF_TOL} 时停止（平均场${settle(mf.converged)}停下，环状 BP ${settle(bp.converged)}停下）；之后它的网格保持最后的样子`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `After ${s} sweeps, mean field is off from the exact marginals by ${mfGap.toFixed(4)} per pixel on average and loopy BP by ${bpGap.toFixed(4)}. Mean field's lower bound is ${bound.toFixed(3)} against the exact ln Z = ${ex.logZ.toFixed(3)}, a gap of ${(ex.logZ - bound).toFixed(3)}, which is the KL divergence from the product q to the true posterior. ${bp.converged === null ? `Loopy BP never settles on this image: the messages keep changing after ${MF_MAX_SWEEPS} rounds, so its beliefs depend on when you stop.` : mfGap > 0.25 ? (ex.logZ - bound > 2 ? `Mean field is stuck in the wrong mode here: starting from the observation it settled near an image that the posterior gives almost no weight to, which is why the bound is ${(ex.logZ - bound).toFixed(1)} below ln Z while loopy BP is close.` : "Mean field is far off here: the posterior has two strong modes, and a product of independent pixels can only sit on one of them, so the bound falls about ln 2 short.") : J === 0 ? "With J = 0 there are no pairwise factors, so both are exact after one sweep." : "Mean field's shades are darker or lighter than the exact ones: it is overconfident, because it treats the neighbours as fixed numbers."}`,
          `${s} 轮之后，平均场与精确边缘概率每个像素平均相差 ${mfGap.toFixed(4)}，环状 BP 相差 ${bpGap.toFixed(4)}。平均场的下界为 ${bound.toFixed(3)}，精确的 ln Z = ${ex.logZ.toFixed(3)}，相差 ${(ex.logZ - bound).toFixed(3)}，这正是乘积分布 q 到真正后验的 KL 散度。${bp.converged === null ? `环状 BP 在这张图像上始终停不下来：${MF_MAX_SWEEPS} 轮后消息还在变，所以它的信念取决于你在哪里停。` : mfGap > 0.25 ? (ex.logZ - bound > 2 ? `这里平均场困在了错误的众数里：它从观测出发，停在一张后验几乎不给权重的图像附近，所以下界比 ln Z 低 ${(ex.logZ - bound).toFixed(1)}，而环状 BP 很接近。` : "这里平均场偏得很远：后验有两个强的众数，而相互独立像素的乘积只能落在其中一个上，所以下界差了约 ln 2。") : J === 0 ? "J = 0 时没有成对因子，所以两者在一轮之后都是精确的。" : "平均场的阴影比精确值更深或更浅：它过于自信，因为它把邻居当作固定的数。"}`,
        )}
      </p>
    </div>
  );
}

/** Mean field, loopy BP and Gibbs sampling as the coupling grows. */
export function MeanFieldTable({ rows = APPROX_RECORDED }: { rows?: ApproxRow[] }) {
  const { t } = useT();
  const at = (J: number) => rows.find((r) => r.J === J)!;
  const truth = at(MRF_J_TRUE);
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const low = (r: ApproxRow, keys: (keyof ApproxRow)[], k: keyof ApproxRow) => r.J > 0 && (r[k] as number) === Math.min(...keys.map((x) => r[x] as number));
  const gapKeys: (keyof ApproxRow)[] = ["mfGap", "bpGap", "gibbsGap"];
  const errKeys: (keyof ApproxRow)[] = ["mfErrors", "bpErrors", "gibbsErrors"];
  return (
    <div className="space-y-2" data-mf-table={rows.map((r) => `${r.J}:${r.mfGap}/${r.bpGap}/${r.gibbsGap}/${r.bpConverged}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Mean field and loopy BP table", "平均场与环状 BP 表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={head}>{t("coupling J", "耦合 J")}</th>
              <th className={head}>{t("gap: mean field", "偏差：平均场")}</th>
              <th className={head}>{t("loopy BP", "环状 BP")}</th>
              <th className={head}>{t("Gibbs", "吉布斯")}</th>
              <th className={head}>{t("wrong: mean field", "错：平均场")}</th>
              <th className={head}>{t("loopy BP", "环状 BP")}</th>
              <th className={head}>{t("Gibbs", "吉布斯")}</th>
              <th className={head}>{t("exact", "精确")}</th>
              <th className={head}>{t("worst pixel: mean field", "最差像素：平均场")}</th>
              <th className={head}>{t("loopy BP", "环状 BP")}</th>
              <th className={head}>{t("mean-field sweeps", "平均场轮数")}</th>
              <th className={head}>{t("BP settled", "BP 收敛")}</th>
              <th className={head}>{t("ln Z − bound", "ln Z − 下界")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.J} className="border-t border-line">
                <td className={cell}>{r.J === MRF_J_TRUE ? t(`${r.J} (true)`, `${r.J}（真实）`) : r.J}</td>
                {gapKeys.map((k) => (
                  <td key={k} className={`${cell} ${low(r, gapKeys, k) ? "text-accent" : ""}`}>
                    {(r[k] as number).toFixed(4)}
                  </td>
                ))}
                {errKeys.map((k) => (
                  <td key={k} className={`${cell} ${low(r, errKeys, k) ? "text-accent" : ""}`}>
                    {(r[k] as number).toFixed(3)}
                  </td>
                ))}
                <td className={cell}>{r.exactErrors.toFixed(3)}</td>
                <td className={cell}>{r.mfWorst.toFixed(3)}</td>
                <td className={cell}>{r.bpWorst.toFixed(3)}</td>
                <td className={cell}>{r.mfSweeps.toFixed(1)}</td>
                <td className={cell}>{pct(r.bpConverged)}</td>
                <td className={cell}>{r.boundGap.toFixed(3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `the same ${MRF_IMAGES} images as the table above; gap: mean |P̂(x_i = +1) − exact marginal| over pixels and images; wrong: wrong pixels per image after reading each method's marginals at ½; worst pixel: the largest single-pixel gap over all images; mean-field sweeps: mean sweeps to settle (it always did); BP settled: share of images where loopy BP settled within ${MF_MAX_SWEEPS} rounds (where it did not, the table uses its beliefs after ${MF_MAX_SWEEPS} rounds); ln Z − bound: mean gap between the exact ln Z and mean field's lower bound; highlighted: the smallest of the three approximations`,
          `与上表相同的 ${MRF_IMAGES} 张图像；偏差：各像素和各图像上 |P̂(x_i = +1) − 精确边缘概率| 的平均；错：把各方法的边缘概率按 ½ 读成图像后每张错的像素数；最差像素：所有图像中单个像素的最大偏差；平均场轮数：停下所需的平均轮数（它每次都停下了）；BP 收敛：环状 BP 在 ${MF_MAX_SWEEPS} 轮内停下的图像比例（没停下的用 ${MF_MAX_SWEEPS} 轮后的信念）；ln Z − 下界：精确 ln Z 与平均场下界之差的平均；高亮：三种近似中最小的`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `Loopy BP has the closest marginals of the three at every coupling, by a wide margin when the coupling is weak: ${at(0.25).bpGap.toFixed(4)} at J = 0.25 and ${truth.bpGap.toFixed(4)} at the true J = ${MRF_J_TRUE}, where Gibbs sampling is off by ${truth.gibbsGap.toFixed(4)} and mean field by ${truth.mfGap.toFixed(4)}. As the coupling grows its errors grow too (${at(1.5).bpGap.toFixed(4)} at J = 1.5), and it stops settling on some images (${pct(at(1.5).bpConverged)} settle at J = 1.5): the loops feed each message back to its source, and with strong coupling that echo dominates. Mean field always settles, and above J = ${MRF_J_TRUE} in fewer sweeps the stronger the coupling, but its worst pixel is ${at(1).mfWorst.toFixed(3)} off at J = 1: on images whose posterior has two strong modes, such as image 2, it commits to one of them, so some pixels end up near 0 or 1 where the exact marginal is not. Its bound tracks the same failure: ln Z minus the bound averages ${truth.boundGap.toFixed(3)} at J = ${MRF_J_TRUE} and ${at(2).boundGap.toFixed(3)} at J = 2, and when two modes carry equal weight a product sitting on one of them must lose about ln 2 = 0.693.`,
          `环状 BP 在每个耦合下都是三者中边缘概率最接近的，弱耦合时领先很多：J = 0.25 时 ${at(0.25).bpGap.toFixed(4)}，真实的 J = ${MRF_J_TRUE} 时 ${truth.bpGap.toFixed(4)}，此时吉布斯采样偏差 ${truth.gibbsGap.toFixed(4)}，平均场 ${truth.mfGap.toFixed(4)}。耦合增大时它的误差也增大（J = 1.5 时 ${at(1.5).bpGap.toFixed(4)}），并在一些图像上停不下来（J = 1.5 时 ${pct(at(1.5).bpConverged)} 停下）：环把每条消息送回它的来源，耦合强时这种回声占了上风。平均场总能停下，J 大于 ${MRF_J_TRUE} 后耦合越强所需轮数越少，但在 J = 1 时它最差的像素偏了 ${at(1).mfWorst.toFixed(3)}：后验有两个强的众数时（例如第 2 张图像），它只认定其中一个，于是一些像素接近 0 或 1，而精确边缘概率并非如此。它的下界反映了同样的失败：ln Z 减去下界在 J = ${MRF_J_TRUE} 时平均为 ${truth.boundGap.toFixed(3)}，J = 2 时为 ${at(2).boundGap.toFixed(3)}；两个众数权重相等时，落在其中一个上的乘积分布至少要损失约 ln 2 = 0.693。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `Closer marginals do not always mean fewer wrong pixels. At J = 0.75 mean field gets ${at(0.75).mfErrors.toFixed(3)} pixels wrong per image against ${at(0.75).exactErrors.toFixed(3)} for the exact marginals, although its marginals are the furthest off. The model is wrong there (the images came from J = ${MRF_J_TRUE}), so the exact marginals smooth too much; a likely reason for the gain is that mean field, starting from the observation, settles in the nearest mode and smooths less. That is an accident of this setup, not a property to rely on: at J = 2 mean field does worse than the exact marginals (${at(2).mfErrors.toFixed(3)} against ${at(2).exactErrors.toFixed(3)}), and at the true coupling the differences in wrong pixels between the methods are a few pixels over ${MRF_IMAGES} images.`,
          `边缘概率更接近并不总是意味着错的像素更少。J = 0.75 时平均场每张图像错 ${at(0.75).mfErrors.toFixed(3)} 个像素，精确边缘概率错 ${at(0.75).exactErrors.toFixed(3)} 个，尽管它的边缘概率偏得最远。那里模型是错的（图像来自 J = ${MRF_J_TRUE}），所以精确边缘概率平滑得太多；一个可能的原因是平均场从观测出发，停在最近的众数，平滑得少一些。这是这个设定的偶然结果，不是可以依赖的性质：J = 2 时平均场比精确边缘概率差（${at(2).mfErrors.toFixed(3)} 对 ${at(2).exactErrors.toFixed(3)}），而在真实耦合下各方法错的像素数在 ${MRF_IMAGES} 张图像上只差几个像素。`,
        )}
      </p>
    </div>
  );
}
