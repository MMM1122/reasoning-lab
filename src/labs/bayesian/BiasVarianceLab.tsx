"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { biasVariance, bvBest, bvGrid, bvSet, bvTable, bvTrue, BV_LEVELS, BV_N, BV_SETS, BV_SHOWN, BV_SIGMA, type BvFamily, type BvResult } from "@/lib/algorithms/biasVariance";

const f4 = (x: number) => x.toFixed(4);
const W = 320,
  H = 200;
const px = (x: number) => x * W;
const py = (y: number) => H / 2 - (y * H) / 5;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const levelKey = (l: number) => (Number.isFinite(l) ? String(l) : "full");

/** Fit one learner to many training sets and split its error into bias², variance and noise. */
export function BvExplorer({ initialFamily = "tree", initialIndex = 1 }: { initialFamily?: BvFamily; initialIndex?: number }) {
  const { t } = useT();
  const [family, setFamily] = useState<BvFamily>(initialFamily);
  const [index, setIndex] = useState(initialIndex);
  const levels = BV_LEVELS[family];
  const i = Math.min(index, levels.length - 1);
  const level = levels[i];
  const r = useMemo(() => biasVariance(family, level), [family, level]);
  const curve = useMemo(() => BV_LEVELS[family].map((l) => biasVariance(family, l)), [family]);
  const grid = bvGrid();
  const d = bvSet(1);
  const levelName = (f: BvFamily, l: number) => (f === "tree" ? (l === 0 ? t("depth 0 (the mean)", "深度 0（均值）") : Number.isFinite(l) ? t(`depth ${l}`, `深度 ${l}`) : t("no depth limit", "不限深度")) : `k = ${l}`);
  const short = (f: BvFamily, l: number) => (f === "tree" ? (Number.isFinite(l) ? String(l) : "∞") : String(l));
  const line = (ys: number[]) => grid.map((x, j) => `${px(x).toFixed(1)},${py(ys[j]).toFixed(1)}`).join(" ");
  const chart = curve.map((c) => ({ label: short(family, c.level), bias2: c.bias2, variance: c.variance, total: c.total, train: c.train }));
  return (
    <div className="space-y-2 border border-line p-3" data-bv={`${family}|${levelKey(level)}|${f4(r.bias2)}|${f4(r.variance)}|${f4(r.total)}|${f4(r.train)}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("learner", "学习器")}</span>
          <select
            className={selectClass}
            value={family}
            onChange={(e) => {
              setFamily(e.target.value as BvFamily);
              setIndex(1);
            }}
          >
            <option value="tree">{t("regression tree", "回归树")}</option>
            <option value="knn">{t("k-nearest-neighbour regression", "k 近邻回归（k-NN regression）")}</option>
          </select>
        </label>
        <div className="w-56">
          <Slider label={t("complexity", "复杂度")} value={i} min={0} max={levels.length - 1} step={1} onChange={setIndex} format={() => levelName(family, level)} />
        </div>
      </div>
      <p className="text-sm">
        {t(
          `${cap(levelName(family, level))}, fitted to ${BV_SETS} training sets of ${BV_N} points each. Averaged over the inputs: bias² = ${f4(r.bias2)}, variance = ${f4(r.variance)}, noise σ² = ${f4(r.noise)}, so the expected squared error on a fresh point is ${f4(r.total)}. The error on the training points themselves is ${f4(r.train)}.`,
          `${levelName(family, level)}，分别拟合 ${BV_SETS} 个各含 ${BV_N} 个点的训练集。在各输入上平均：偏差²（bias²）= ${f4(r.bias2)}，方差（variance）= ${f4(r.variance)}，噪声 σ² = ${f4(r.noise)}，所以新样本上的期望平方误差为 ${f4(r.total)}。训练点本身上的误差为 ${f4(r.train)}。`,
        )}
      </p>
      <div className="flex flex-wrap gap-3">
        <figure className="w-full max-w-md space-y-1">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full border border-line bg-surface/50" role="img" aria-label={t(`The true curve, the fits to the first ${BV_SHOWN} training sets, their average over all ${BV_SETS}, and the points of training set 1`, `真实曲线、前 ${BV_SHOWN} 个训练集上的拟合、全部 ${BV_SETS} 个拟合的平均，以及训练集 1 的点`)}>
            <line x1={0} x2={W} y1={py(0)} y2={py(0)} stroke="var(--border)" />
            {r.shown.map((ys, k) => (
              <polyline key={k} points={line(ys)} fill="none" stroke="var(--series-1)" strokeOpacity={0.25} strokeWidth={1} />
            ))}
            <polyline points={line(grid.map(bvTrue))} fill="none" stroke="var(--text)" strokeDasharray="5 4" strokeWidth={1.5} />
            <polyline points={line(r.avg)} fill="none" stroke="var(--series-2)" strokeWidth={2.5} />
            {d.x.map((x, k) => (
              <circle key={k} cx={px(x)} cy={py(d.y[k])} r={2.6} fill="var(--text)" fillOpacity={0.7} />
            ))}
          </svg>
          <figcaption className="font-mono text-[11px] text-muted">
            {t(
              `dashed: the true curve sin(2πx); thin: fits to the first ${BV_SHOWN} training sets; thick: the average fit over all ${BV_SETS}; dots: training set 1. Bias is the gap between thick and dashed, variance the spread of the thin lines.`,
              `虚线：真实曲线 sin(2πx)；细线：前 ${BV_SHOWN} 个训练集上的拟合；粗线：全部 ${BV_SETS} 个拟合的平均；圆点：训练集 1。偏差是粗线与虚线之间的差距，方差是细线的散开程度。`,
            )}
          </figcaption>
        </figure>
        <figure className="min-w-0 flex-1 space-y-1">
          <figcaption className="font-mono text-[11px] text-muted">{t(`error by complexity, simplest on the left (${family === "tree" ? "tree depth" : "k"})`, `误差随复杂度变化，最简单的在左边（${family === "tree" ? "树深度" : "k"}）`)}</figcaption>
          <div className="h-56 border border-line bg-surface/50 p-2">
            <ResponsiveContainer>
              <LineChart data={chart} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Bias², variance and expected error by complexity", "偏差²、方差和期望误差随复杂度变化")} desc={t("Bias squared, variance, expected test error and training error for each complexity setting of the chosen learner, simplest first; the dashed line marks the chosen setting." + CHART_KEYS.en, "所选学习器每个复杂度设置下的偏差平方、方差、期望测试误差和训练误差，从最简单的开始；虚线标出所选设置。" + CHART_KEYS.zh)}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                <XAxis dataKey="label" stroke="var(--muted)" fontSize={11} label={{ value: family === "tree" ? t("depth", "深度") : "k", position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
                <YAxis domain={[0, 0.7]} ticks={[0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]} interval={0} stroke="var(--muted)" fontSize={11} width={36} />
                <Tooltip {...tooltipStyle} formatter={(v) => f4(Number(v))} />
                <Legend verticalAlign="top" height={24} wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
                <ReferenceLine x={short(family, level)} stroke="var(--muted)" strokeDasharray="3 3" />
                <Line type="linear" dataKey="total" name={t("expected test error", "期望测试误差")} stroke="var(--series-3)" strokeWidth={2} isAnimationActive={false} />
                <Line type="linear" dataKey="bias2" name={t("bias²", "偏差²")} stroke="var(--series-2)" strokeWidth={2} isAnimationActive={false} />
                <Line type="linear" dataKey="variance" name={t("variance", "方差")} stroke="var(--series-1)" strokeWidth={2} isAnimationActive={false} />
                <Line type="linear" dataKey="train" name={t("training error", "训练误差")} stroke="var(--muted)" strokeDasharray="4 3" strokeWidth={1.5} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </figure>
      </div>
    </div>
  );
}

/** The decomposition for every complexity of both learners. */
export function BvTable() {
  const { t } = useT();
  const rows = useMemo(() => bvTable(), []);
  const best: Record<BvFamily, BvResult> = { tree: bvBest(rows, "tree"), knn: bvBest(rows, "knn") };
  const name = (r: BvResult) => (r.family === "tree" ? (Number.isFinite(r.level) ? t(`tree, depth ${r.level}`, `树，深度 ${r.level}`) : t("tree, no limit", "树，不限深度")) : t(`k-NN, k = ${r.level}`, `k 近邻（k-NN），k = ${r.level}`));
  return (
    <div className="space-y-2" data-bv-table={rows.map((r) => `${r.family}-${levelKey(r.level)}:${f4(r.train)}/${f4(r.bias2)}/${f4(r.variance)}/${f4(r.total)}`).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("learner", "学习器")}</th>
              <th className="pr-3 font-normal">{t("training error", "训练误差")}</th>
              <th className="pr-3 font-normal">{t("bias²", "偏差²")}</th>
              <th className="pr-3 font-normal">{t("variance", "方差")}</th>
              <th className="pr-3 font-normal">{t("noise", "噪声")}</th>
              <th className="font-normal">{t("expected test error", "期望测试误差")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.family}-${r.level}`} className={`border-t border-line ${best[r.family] === r ? "text-accent" : ""}`}>
                <td className="min-w-36 pr-3">{name(r)}</td>
                <td className="pr-3">{f4(r.train)}</td>
                <td className="pr-3">{f4(r.bias2)}</td>
                <td className="pr-3">{f4(r.variance)}</td>
                <td className="pr-3">{f4(r.noise)}</td>
                <td>{f4(r.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${BV_SETS} training sets of ${BV_N} points, inputs uniform on [0, 1], targets sin(2πx) plus noise with σ = ${BV_SIGMA}; errors averaged over 100 evenly spaced inputs; accent: the lowest expected test error for each learner`,
          `${BV_SETS} 个各含 ${BV_N} 个点的训练集，输入在 [0, 1] 上均匀分布，目标为 sin(2πx) 加上 σ = ${BV_SIGMA} 的噪声；误差在 100 个等距输入上平均；强调色：每个学习器期望测试误差最低的设置`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "Training error falls all the way to 0 as either learner grows more flexible, but the expected test error is U-shaped: the best k-NN setting is k = 4, at 0.1368, and the best tree is depth 3. The two extremes agree exactly. Depth 0 and k = 30 both predict the mean of all 30 targets, and in one dimension a tree with no depth limit cuts halfway between neighbouring inputs, which is exactly the nearest-neighbour rule, so it equals k = 1. Noise is the floor: no learner can get below σ² = 0.09 on average, because the fresh target itself is unpredictable. The decomposition is a property of the learner averaged over training sets; with one training set in hand you cannot see bias and variance separately, which is why test error is estimated on held-out data.",
          "随着学习器越来越灵活，训练误差一路降到 0，但期望测试误差呈 U 形：k 近邻最好的设置是 k = 4（0.1368），树最好的是深度 3。两个极端完全一致。深度 0 和 k = 30 都预测全部 30 个目标的均值；而在一维中，不限深度的树在相邻输入的正中间切分，这正是最近邻规则，所以它等于 k = 1。噪声是下限：平均而言任何学习器都不能低于 σ² = 0.09，因为新样本的目标本身就不可预测。这个分解是学习器在训练集上平均后的性质；手里只有一个训练集时，你无法分别看到偏差和方差，所以测试误差要在留出的数据上估计。",
        )}
      </p>
    </div>
  );
}

/** Bias and variance: why the most flexible model is rarely the best. */
export function BiasVarianceLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-bv-lab>
      <h3 className="font-medium">{t("Bias and variance: the price of flexibility", "偏差与方差：灵活性的代价")}</h3>
      <p className="text-sm">
        {t(
          "A learner's error on a fresh point depends on which training set it happened to get. Imagine drawing many training sets from the same source and fitting the learner to each. At an input x, let ŷ(x) be its prediction, f(x) the true value and y = f(x) + ε a fresh noisy target. Then E[(y − ŷ(x))²] = σ² + (E[ŷ(x)] − f(x))² + Var[ŷ(x)]: noise, which no learner can remove; bias², how far the average fit is from the truth; and variance, how much the fit moves from one training set to the next. The cross terms vanish because the fresh noise has mean 0 and is independent of the training set, and because deviations from the average fit average to 0. A rigid learner has high bias and low variance; a flexible one the reverse.",
          "学习器在新样本上的误差取决于它碰巧拿到了哪个训练集。设想从同一来源抽出许多训练集，并在每个上拟合这个学习器。在输入 x 处，记 ŷ(x) 为它的预测，f(x) 为真实值，y = f(x) + ε 为一个带噪声的新目标。那么 E[(y − ŷ(x))²] = σ² + (E[ŷ(x)] − f(x))² + Var[ŷ(x)]：噪声（noise），任何学习器都去不掉；偏差²（bias²），平均拟合离真相有多远；方差（variance），拟合从一个训练集到下一个变动多大。交叉项为 0，因为新噪声均值为 0 且与训练集独立，而偏离平均拟合的量平均起来也为 0。死板的学习器偏差大、方差小；灵活的学习器正好相反。",
        )}
      </p>
      <BvExplorer />
      <Predict
        question={{
          en: "Regression trees on 30 noisy points from one period of a sine wave. Which depth has the lowest expected squared error on fresh points?",
          zh: "在来自一个周期正弦波的 30 个带噪声的点上拟合回归树。哪个深度在新样本上的期望平方误差最低？",
        }}
        options={[
          { en: "Depth 1: one split, so it cannot overfit", zh: "深度 1：只切一刀，所以不会过拟合" },
          { en: "Depth 3", zh: "深度 3" },
          { en: "Depth 6", zh: "深度 6" },
          { en: "No depth limit: it fits every training point", zh: "不限深度：它拟合了每个训练点" },
        ]}
        answer={1}
        explanation={{
          en: "Depth 3, with 0.1631 against 0.2120 for depth 1, 0.1895 for depth 6 and 0.1945 with no limit. Depth 1 cannot follow a full sine period with two steps, so its bias² is 0.0686. Beyond depth 3 the bias² is already near 0 (0.0036 at depth 3, 0.0016 with no limit), so extra depth only adds variance, which rises from 0.0695 to 0.1029 as the leaves shrink to single noisy points. The training error keeps falling, to 0 with no limit, which is why it cannot pick the depth.",
          zh: "深度 3，期望误差 0.1631，而深度 1 是 0.2120，深度 6 是 0.1895，不限深度是 0.1945。深度 1 用两个台阶跟不上一个完整的正弦周期，所以偏差² 为 0.0686。深度 3 之后偏差² 已接近 0（深度 3 时 0.0036，不限深度时 0.0016），所以更深只会增加方差：随着叶子缩小到单个带噪声的点，方差从 0.0695 升到 0.1029。训练误差则一直下降，不限深度时降到 0，所以不能用它来选深度。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <BvTable />}
    </div>
  );
}
