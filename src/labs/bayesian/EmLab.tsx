"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { EM_EPS, em, emTable, ellipse, hardAssign } from "@/lib/algorithms/em";
import { KM_KS, KM_STARTS, kmPoints, type KmKey } from "@/lib/algorithms/kmeans";

const SHAPES = ["circle", "square", "triangle", "diamond", "cross"] as const;
const COLORS = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)", "var(--series-5)"];
const f2 = (x: number) => x.toFixed(2);
const f3 = (x: number) => x.toFixed(3);
const NoDot = () => <g />;

/** Step through EM from one random start. */
export function EmExplorer({ initialKey = "uneven", initialK = 3, initialStart = 29, initialFrame }: { initialKey?: KmKey; initialK?: number; initialStart?: number; initialFrame?: number }) {
  const { t } = useT();
  const [key, setKey] = useState<KmKey>(initialKey);
  const [k, setK] = useState(initialK);
  const [start, setStart] = useState(initialStart);
  const [pick, setPick] = useState<number | null>(initialFrame ?? null);
  const points = useMemo(() => kmPoints(key), [key]);
  const frames = useMemo(() => em(kmPoints(key), k, start), [key, k, start]);
  const last = frames.length - 1;
  const at = Math.min(pick ?? last, last);
  const fr = frames[at];
  const reset = () => setPick(null);
  const assign = hardAssign(fr.resp);
  const sizes = fr.comps.map((_, j) => assign.filter((a) => a === j).length);
  const unsure = fr.resp.filter((r) => Math.max(...r) < 0.9).length;
  let mi = 0;
  fr.resp.forEach((r, i) => {
    if (Math.max(...r) < Math.max(...fr.resp[mi])) mi = i;
  });
  const label = (j: number) => t(`component ${j + 1}`, `成分 ${j + 1}`);
  const objData = frames.map((f, i) => ({ iteration: i, objective: f.objective }));
  return (
    <div className="space-y-2 border border-line p-3" data-em={`${key}|${k}|${start}|${at}/${last}|${fr.objective.toFixed(3)}|${sizes.join(",")}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("data", "数据")}</span>
          <select className={selectClass} value={key} onChange={(e) => { setKey(e.target.value as KmKey); reset(); }}>
            <option value="three">{t("three separate blobs", "三团分开的点")}</option>
            <option value="four">{t("four blobs, two of them close", "四团点，其中两团靠得近")}</option>
            <option value="uneven">{t("one wide group, two small ones", "一大团分散的点，两小团")}</option>
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("components k", "成分数 k")}</span>
          <select className={selectClass} value={k} onChange={(e) => { setK(Number(e.target.value)); reset(); }}>
            {KM_KS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <div className="w-44">
          <Slider label={t("random start", "随机起点")} value={start} min={1} max={KM_STARTS} step={1} onChange={(v) => { setStart(v); reset(); }} />
        </div>
        <div className="w-44">
          <Slider label={t("after iteration", "执行到第几次迭代后")} value={at} min={0} max={last} step={1} onChange={setPick} />
        </div>
      </div>
      <p className="text-sm">
        {at === 0
          ? t(`Start ${start}: the means are ${k} data points chosen at random (the same as k-means start ${start}), every covariance is the identity and every weight 1/${k}.`, `第 ${start} 个起点：均值是随机选出的 ${k} 个数据点（与 k 均值第 ${start} 个起点相同），每个协方差都是单位矩阵，每个权重为 1/${k}。`)
          : t(`After ${at} iteration${at === 1 ? "" : "s"} of E and M steps the log-likelihood is ${f3(fr.logLik)} and the objective EM increases is ${f3(fr.objective)}${at === last ? ", which rose by less than 0.000001 in the last iteration, so EM stops" : ""}.`, `经过 ${at} 次 E 步和 M 步迭代，对数似然为 ${f3(fr.logLik)}，EM 增大的目标为 ${f3(fr.objective)}${at === last ? "，最后一次迭代只增加了不到 0.000001，所以 EM 停止" : ""}。`)}{" "}
        {unsure === 0
          ? t(`Every point has a responsibility above 0.9 for one component; the least certain, (${f2(points[mi].x)}, ${f2(points[mi].y)}), is split ${fr.resp[mi].map(f3).join(" / ")}.`, `每个点都对某个成分有超过 0.9 的责任度；最不确定的点 (${f2(points[mi].x)}, ${f2(points[mi].y)}) 被分成 ${fr.resp[mi].map(f3).join(" / ")}。`)
          : t(
              `${unsure} of ${points.length} points have no responsibility above 0.9; the least certain, (${f2(points[mi].x)}, ${f2(points[mi].y)}), is split ${fr.resp[mi].map(f3).join(" / ")}.`,
              `${points.length} 个点中有 ${unsure} 个没有超过 0.9 的责任度；最不确定的点 (${f2(points[mi].x)}, ${f2(points[mi].y)}) 被分成 ${fr.resp[mi].map(f3).join(" / ")}。`,
            )}
      </p>
      <div className="flex flex-wrap gap-3">
        <figure className="w-full max-w-sm space-y-1">
          <div className="aspect-square border border-line bg-surface/50 p-2">
            <ResponsiveContainer>
              <ScatterChart margin={{ top: 4, right: 8, bottom: 4, left: -16 }} title={t("Points and mixture components", "数据点与混合成分")} desc={t("Each point has the colour and shape of the component with its largest responsibility; each ellipse marks the points at Mahalanobis distance 2 from a component's mean, and the stars are the means." + CHART_KEYS.en, "每个点用其责任度最大的成分的颜色和形状绘制；每个椭圆标出与成分均值马氏距离为 2 的点，星形是均值。" + CHART_KEYS.zh)}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                <XAxis dataKey="x" type="number" domain={[0, 10]} ticks={[0, 2, 4, 6, 8, 10]} allowDataOverflow stroke="var(--muted)" fontSize={11} name="x" />
                <YAxis dataKey="y" type="number" domain={[0, 10]} ticks={[0, 2, 4, 6, 8, 10]} allowDataOverflow stroke="var(--muted)" fontSize={11} name="y" />
                <Tooltip {...tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
                {fr.comps.map((_, j) => (
                  <Scatter key={j} name={label(j)} shape={SHAPES[j]} fill={COLORS[j]} isAnimationActive={false} data={points.filter((_, i) => assign[i] === j)} />
                ))}
                {fr.comps.map((g, j) => (
                  <Scatter key={`e${j}`} legendType="none" data={ellipse(g)} line={{ stroke: COLORS[j], strokeWidth: 1.5 }} shape={NoDot} isAnimationActive={false} tooltipType="none" />
                ))}
                <Scatter name={t("means", "均值")} shape="star" fill="var(--text)" stroke="var(--bg)" isAnimationActive={false} data={fr.comps.map((g) => g.mu)} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </figure>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="max-w-full overflow-x-auto">
            <table className="whitespace-nowrap font-mono text-[11.5px]">
              <thead>
                <tr className="text-left text-muted">
                  <th className="pr-3 font-normal">{t("component", "成分")}</th>
                  <th className="pr-3 font-normal">{t("weight", "权重")}</th>
                  <th className="pr-3 font-normal">{t("mean", "均值")}</th>
                  <th className="pr-3 font-normal">{t("sd x, sd y", "x、y 标准差")}</th>
                  <th className="font-normal">{t("points", "点数")}</th>
                </tr>
              </thead>
              <tbody>
                {fr.comps.map((g, j) => (
                  <tr key={j} className="border-t border-line">
                    <td className="pr-3">{j + 1}</td>
                    <td className="pr-3">{f3(g.w)}</td>
                    <td className="pr-3">
                      ({f2(g.mu.x)}, {f2(g.mu.y)})
                    </td>
                    <td className="pr-3">
                      {f2(Math.sqrt(g.cov[0]))}, {f2(Math.sqrt(g.cov[2]))}
                    </td>
                    <td>{sizes[j]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <figure className="space-y-1">
            <figcaption className="font-mono text-[11px] text-muted">{t("objective after each iteration", "每次迭代后的目标")}</figcaption>
            <div className="h-36 border border-line bg-surface/50 p-2">
              <ResponsiveContainer>
                <LineChart data={objData} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("EM objective over the iterations", "EM 目标随迭代变化")} desc={t("The log-likelihood minus the small covariance penalty after every iteration; EM never lowers it. The dashed line marks the chosen iteration." + CHART_KEYS.en, "每次迭代后的对数似然减去小的协方差惩罚；EM 从不降低它。虚线标出所选的迭代。" + CHART_KEYS.zh)}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                  <XAxis dataKey="iteration" type="number" domain={[0, Math.max(1, last)]} allowDecimals={false} stroke="var(--muted)" fontSize={11} label={{ value: t("iteration", "迭代"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
                  <YAxis domain={["auto", "auto"]} stroke="var(--muted)" fontSize={11} tickFormatter={(v: number) => String(Math.round(v))} />
                  <Tooltip {...tooltipStyle} />
                  <ReferenceLine x={at} stroke="var(--muted)" strokeDasharray="3 3" />
                  <Line type="linear" dataKey="objective" name={t("objective", "目标")} stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </figure>
        </div>
      </div>
    </div>
  );
}

/** EM against k-means from the same starts. */
export function EmTable() {
  const { t } = useT();
  const rows = emTable();
  const name = (k: KmKey) => (k === "three" ? t("three blobs", "三团") : k === "four" ? t("four blobs", "四团") : t("uneven", "大小不一"));
  const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
  return (
    <div className="space-y-2" data-em-table={rows.map((r) => `${r.key}:${r.kmGood}/${r.emGood}/${f3(r.kmBest)}/${f3(r.emBest)}`).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("data", "数据")}</th>
              <th className="pr-3 font-normal">k</th>
              <th className="pr-3 font-normal">{t("good starts: k-means / EM", "好的起点：k 均值 / EM")}</th>
              <th className="pr-3 font-normal">{t("best run's agreement: k-means / EM", "最佳运行的一致率：k 均值 / EM")}</th>
              <th className="font-normal">{t("mean steps: k-means / EM", "平均步数：k 均值 / EM")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-t border-line">
                <td className="min-w-24 pr-3">{name(r.key)}</td>
                <td className="pr-3">{r.k}</td>
                <td className="pr-3">
                  {r.kmGood} / {r.emGood}
                </td>
                <td className="pr-3">
                  {pct(r.kmBest)} / {pct(r.emBest)}
                </td>
                <td>
                  {r.kmSteps.toFixed(1)} / {r.emSteps.toFixed(1)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `the same ${KM_STARTS} random starts for both methods, with k the number of blobs the data was generated from; a start is good when its final grouping (EM: each point's most responsible component) matches the generating blobs on at least 95% of points, under the best renumbering; the best run is the one with the lowest sum of squares (k-means) or the highest objective (EM); covariance penalty ε = ${EM_EPS}`,
          `两种方法用同样的 ${KM_STARTS} 个随机起点，k 为生成数据所用的团数；最终分组（EM：每个点责任度最大的成分）在最佳重新编号下与生成团至少 95% 的点一致时，该起点算好；最佳运行指平方和最低（k 均值）或目标最高（EM）的那次；协方差惩罚 ε = ${EM_EPS}`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "On the three separate blobs both methods' best runs are perfect. On the uneven data EM's best run is perfect and k-means' best is not, because k-means treats every group as equally round and spread. On the four blobs it goes the other way: the highest likelihood EM finds covers the two close blobs with one long component and spends the spare component on 3 points of another blob, so its best run agrees with the generating blobs on only 57 of the 80 points. A higher likelihood is not the same as the groups that generated the data; with full covariances a tight little component can buy a lot of likelihood. EM also has more ways to get stuck (fewer good starts on the four blobs and the uneven data) and takes many more iterations, each costlier than a k-means step.",
          "在三团分开的点上，两种方法的最佳运行都是完美的。在大小不一的数据上，EM 的最佳运行是完美的，而 k 均值的最佳运行不是，因为 k 均值把每一组都当作同样圆、同样分散。在四团点上情况相反：EM 找到的最高似然用一个狭长的成分覆盖两团靠近的点，把多出的成分用在另一团的 3 个点上，所以它的最佳运行在 80 个点中只有 57 个与生成团一致。更高的似然并不等于生成数据的分组；在完整协方差下，一个很紧的小成分可以换来很多似然。EM 也有更多卡住的方式（在四团和大小不一的数据上好的起点更少），并且需要多得多的迭代，每次迭代都比 k 均值的一步更费时。",
        )}
      </p>
    </div>
  );
}

/** EM for a Gaussian mixture: soft clustering. */
export function EmLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-em-lab>
      <h3 className="font-medium">{t("EM for a Gaussian mixture: soft clusters with their own shapes", "高斯混合的 EM：各有形状的软聚类")}</h3>
      <p className="text-sm">
        {t(
          "A Gaussian mixture says each point came from one of k components, chosen with probabilities πⱼ, and then from that component's two-dimensional normal distribution with its own mean and covariance. Expectation–maximisation fits it by alternating two steps. The E step gives every point a responsibility for each component, the probability that the component generated it: rᵢⱼ = πⱼ N(xᵢ; μⱼ, Σⱼ) / Σₗ πₗ N(xᵢ; μₗ, Σₗ). The M step refits each component to all the points, weighted by their responsibilities. k-means is the limit where every responsibility is 0 or 1 and every component is round with the same spread. Here a small penalty keeps any covariance from collapsing onto a single point; EM never lowers the log-likelihood minus that penalty.",
          "高斯混合（Gaussian mixture）假设每个点来自 k 个成分之一，以概率 πⱼ 选出，然后服从该成分自己的均值和协方差的二维正态分布。期望最大化（expectation–maximisation, EM）交替两步来拟合它。E 步给每个点对每个成分一个责任度（responsibility），即该成分生成它的概率：rᵢⱼ = πⱼ N(xᵢ; μⱼ, Σⱼ) / Σₗ πₗ N(xᵢ; μₗ, Σₗ)。M 步用责任度加权的所有点重新拟合每个成分。k 均值是每个责任度都是 0 或 1、每个成分都同样圆且同样分散时的极限。这里一个小的惩罚使协方差不会塌缩到单个点上；EM 从不降低对数似然减去这个惩罚。",
        )}
      </p>
      <EmExplorer />
      <Predict
        question={{
          en: "Keep the best of the same 100 starts for each method on the uneven data, with k = 3. How many of the 70 points does each group with the blob that generated them?",
          zh: "在大小不一的数据上用 k = 3，每种方法保留同样 100 个起点中最好的一次。各自有多少个点（共 70 个）与生成它们的团分在一起？",
        }}
        options={[
          { en: "Both get all 70: the groups are clear", zh: "都是全部 70 个：分组很清楚" },
          { en: "EM gets all 70; k-means puts 2 points of the wide group into the small groups", zh: "EM 全部 70 个；k 均值把大团的 2 个点分进了小团" },
          { en: "k-means gets all 70; EM's extra parameters overfit", zh: "k 均值全部 70 个；EM 多出的参数过拟合了" },
          { en: "Neither gets more than 60", zh: "都不超过 60 个" },
        ]}
        answer={1}
        explanation={{
          en: "EM's best run groups all 70 correctly; k-means' best (sum of squares 179.53) has clusters of 11, 48 and 11 points, so 2 points of the wide group joined the small ones. k-means draws each boundary halfway between two centroids, as if every group had the same round spread, so a wide-group point nearer a small group's centre joins it. EM gives each component its own covariance (standard deviations about 1.3 and 1.5 for the wide one, 0.2 to 0.4 for the small ones) and judges distance relative to that spread.",
          zh: "EM 的最佳运行把 70 个点全部分对；k 均值的最佳运行（平方和 179.53）的簇大小为 11、48 和 11，所以大团有 2 个点进了小团。k 均值把每条边界画在两个中心的正中间，好像每组都同样圆、同样分散，所以离小团中心更近的大团点就加入了小团。EM 给每个成分自己的协方差（大团的标准差约为 1.3 和 1.5，小团为 0.2 到 0.4），并相对于这种分散程度来判断距离。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <EmTable />}
    </div>
  );
}
