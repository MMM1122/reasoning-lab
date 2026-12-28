"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { KM_KS, KM_STARTS, kmeans, kmPoints, kmTable, type KmKey } from "@/lib/algorithms/kmeans";

const SHAPES = ["circle", "square", "triangle", "diamond", "cross"] as const;
const COLORS = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)", "var(--series-5)"];
const f2 = (x: number) => x.toFixed(2);

/** Step through Lloyd's algorithm from one random start. */
export function KMeansExplorer({ initialKey = "four", initialK = 4, initialStart = 3, initialFrame }: { initialKey?: KmKey; initialK?: number; initialStart?: number; initialFrame?: number }) {
  const { t } = useT();
  const [key, setKey] = useState<KmKey>(initialKey);
  const [k, setK] = useState(initialK);
  const [start, setStart] = useState(initialStart);
  const [pick, setPick] = useState<number | null>(initialFrame ?? null);
  const points = useMemo(() => kmPoints(key), [key]);
  const frames = useMemo(() => kmeans(kmPoints(key), k, start), [key, k, start]);
  const last = frames.length - 1;
  const at = Math.min(pick ?? last, last);
  const fr = frames[at];
  const reset = () => setPick(null);
  const label = (j: number) => t(`cluster ${j + 1}`, `簇 ${j + 1}`);
  const sizes = fr.centroids.map((_, j) => (fr.assign ? fr.assign.filter((a) => a === j).length : 0));
  const what =
    fr.kind === "init"
      ? t(`Start ${start}: ${k} data points chosen at random become the centroids.`, `第 ${start} 个起点：随机选出的 ${k} 个数据点成为中心。`)
      : fr.kind === "assign"
        ? fr.changed === 0
          ? t(`Assignment step: no point changes cluster, so k-means stops here with sum of squares ${f2(fr.sse!)}.`, `分配步：没有点改变所属簇，所以 k 均值在这里停止，平方和为 ${f2(fr.sse!)}。`)
          : t(`Assignment step: every point joins its nearest centroid (${fr.changed} of ${points.length} ${at === 1 ? "assigned for the first time" : "changed cluster"}). Sum of squares ${f2(fr.sse!)}.`, `分配步：每个点加入最近的中心（${points.length} 个中有 ${fr.changed} 个${at === 1 ? "首次分配" : "改变了所属簇"}）。平方和 ${f2(fr.sse!)}。`)
        : t(`Update step: every centroid moves to the mean of its points. Sum of squares ${f2(fr.sse!)}.`, `更新步：每个中心移到其所属点的平均位置。平方和 ${f2(fr.sse!)}。`);
  const sseData = frames.flatMap((f, i) => (f.sse === null ? [] : [{ step: i, sse: f.sse }]));
  return (
    <div className="space-y-2 border border-line p-3" data-kmeans={`${key}|${k}|${start}|${at}/${last}|${fr.sse === null ? "-" : fr.sse.toFixed(3)}|${sizes.join(",")}`}>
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
          <span className="font-mono text-muted">{t("clusters k", "簇数 k")}</span>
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
          <Slider label={t("after step", "执行到第几步后")} value={at} min={0} max={last} step={1} onChange={setPick} />
        </div>
      </div>
      <p className="text-sm">{what}</p>
      <div className="flex flex-wrap gap-3">
        <figure className="w-full max-w-sm space-y-1">
          <div className="aspect-square border border-line bg-surface/50 p-2">
            <ResponsiveContainer>
              <ScatterChart margin={{ top: 4, right: 8, bottom: 4, left: -16 }} title={t("Points and centroids", "数据点与中心")} desc={t("Each data point is drawn with the colour and shape of its cluster, or grey before the first assignment; the stars are the centroids at this step." + CHART_KEYS.en, "每个数据点用其所属簇的颜色和形状绘制，首次分配前为灰色；星形是这一步的中心。" + CHART_KEYS.zh)}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                <XAxis dataKey="x" type="number" domain={[0, 10]} ticks={[0, 2, 4, 6, 8, 10]} stroke="var(--muted)" fontSize={11} name="x" />
                <YAxis dataKey="y" type="number" domain={[0, 10]} ticks={[0, 2, 4, 6, 8, 10]} stroke="var(--muted)" fontSize={11} name="y" />
                <Tooltip {...tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
                {fr.assign
                  ? fr.centroids.map((_, j) => <Scatter key={j} name={label(j)} shape={SHAPES[j]} fill={COLORS[j]} isAnimationActive={false} data={points.filter((_, i) => fr.assign![i] === j)} />)
                  : [<Scatter key="u" name={t("not yet assigned", "尚未分配")} fill="var(--muted)" isAnimationActive={false} data={points} />]}
                <Scatter name={t("centroids", "中心")} shape="star" fill="var(--text)" stroke="var(--bg)" isAnimationActive={false} data={fr.centroids} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </figure>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="max-w-full overflow-x-auto">
            <table className="whitespace-nowrap font-mono text-[11.5px]">
              <thead>
                <tr className="text-left text-muted">
                  <th className="pr-3 font-normal">{t("cluster", "簇")}</th>
                  <th className="pr-3 font-normal">{t("points", "点数")}</th>
                  <th className="font-normal">{t("centroid", "中心")}</th>
                </tr>
              </thead>
              <tbody>
                {fr.centroids.map((c, j) => (
                  <tr key={j} className="border-t border-line">
                    <td className="pr-3">{j + 1}</td>
                    <td className="pr-3">{fr.assign ? sizes[j] : "–"}</td>
                    <td>
                      ({f2(c.x)}, {f2(c.y)})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <figure className="space-y-1">
            <figcaption className="font-mono text-[11px] text-muted">{t("within-cluster sum of squares after each step", "每步之后的簇内平方和")}</figcaption>
            <div className="h-36 border border-line bg-surface/50 p-2">
              <ResponsiveContainer>
                <LineChart data={sseData} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Sum of squares over the steps", "平方和随步骤变化")} desc={t("The sum of squared distances from each point to its centroid, after every assignment and update step; it never rises. The dashed line marks the chosen step." + CHART_KEYS.en, "每个点到其中心的距离平方之和，在每个分配步和更新步之后；它从不上升。虚线标出所选的步。" + CHART_KEYS.zh)}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                  <XAxis dataKey="step" type="number" domain={[1, Math.max(2, last)]} allowDecimals={false} stroke="var(--muted)" fontSize={11} label={{ value: t("step", "步"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
                  <YAxis domain={[0, "auto"]} stroke="var(--muted)" fontSize={11} tickFormatter={(v: number) => String(Math.round(v))} />
                  <Tooltip {...tooltipStyle} />
                  {at > 0 && <ReferenceLine x={at} stroke="var(--muted)" strokeDasharray="3 3" />}
                  <Line type="linear" dataKey="sse" name={t("sum of squares", "平方和")} stroke="var(--series-1)" strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </figure>
        </div>
      </div>
    </div>
  );
}

/** Many random starts for each data set and k. */
export function KMeansTable() {
  const { t } = useT();
  const rows = kmTable();
  const name = (k: KmKey) => (k === "three" ? t("three blobs", "三团") : k === "four" ? t("four blobs", "四团") : t("uneven", "大小不一"));
  return (
    <div className="space-y-2" data-kmeans-table={rows.map((r) => `${r.key}-${r.k}:${f2(r.best)}/${f2(r.worst)}/${r.reach}/${r.near}/${r.distinct}`).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("data", "数据")}</th>
              <th className="pr-3 font-normal">k</th>
              <th className="pr-3 font-normal">{t("best", "最好")}</th>
              <th className="pr-3 font-normal">{t("worst", "最差")}</th>
              <th className="pr-3 font-normal">{t("at best", "达到最好")}</th>
              <th className="pr-3 font-normal">{t("within 1%", "相差 1% 内")}</th>
              <th className="pr-3 font-normal">{t("different endings", "不同结局")}</th>
              <th className="font-normal">{t("mean steps", "平均步数")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.key}-${r.k}`} className="border-t border-line">
                <td className="min-w-24 pr-3">{name(r.key)}</td>
                <td className="pr-3">{r.k}</td>
                <td className="pr-3">{f2(r.best)}</td>
                <td className="pr-3">{f2(r.worst)}</td>
                <td className="pr-3">{r.reach}</td>
                <td className="pr-3">{r.near}</td>
                <td className="pr-3">{r.distinct}</td>
                <td>{r.steps.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${KM_STARTS} random starts per row; best and worst final sum of squares; how many starts end exactly at the best found, and within 1% of it; how many different final sums of squares (to six decimals); mean number of assignment steps`,
          `每行 ${KM_STARTS} 个随机起点；最终平方和的最好值与最差值；多少个起点恰好停在找到的最好值，多少个在其 1% 以内；有多少种不同的最终平方和（保留六位小数）；分配步的平均次数`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "No row has every start reaching the best. Even three well-separated blobs with the right k = 3 leave 24 starts elsewhere, the worst at 518.99 against 55.40, and with k = 5 the same blobs give 66 different endings with only 4 starts at the best. The usual remedies are to run many starts and keep the lowest sum of squares, or to choose starts that are spread apart, as k-means++ does. The best sum of squares falls every time k grows, so it cannot choose k by itself; what stands out is a sharp drop up to the true number of blobs and small drops after it (four blobs: 447.73, 78.35, 44.88, 38.29). On the uneven data the drops stay large (370.49, 179.53, 114.20, 75.54) because splitting the wide group keeps paying off, so there is no clear elbow even though there are three groups.",
          "没有哪一行所有起点都达到最好值。即使是三团分得很开的点、用正确的 k = 3，也有 24 个起点停在别处，最差为 518.99，而最好为 55.40；k = 5 时同样的点有 66 种不同结局，只有 4 个起点达到最好值。常用的补救办法是运行许多起点并保留平方和最低的那个，或者像 k 均值++（k-means++）那样选择彼此分散的起点。最好的平方和随 k 增大每次都下降，所以它本身无法选择 k；突出的是在真实团数之前的急剧下降和之后的小幅下降（四团：447.73、78.35、44.88、38.29）。在大小不一的数据上下降一直很大（370.49、179.53、114.20、75.54），因为拆分那一大团一直划算，所以虽然有三组，却没有明显的拐点。",
        )}
      </p>
    </div>
  );
}

/** k-means: clustering without labels. */
export function KMeansLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-kmeans-lab>
      <h3 className="font-medium">{t("k-means: finding groups without labels", "k 均值（k-means）：没有标签时寻找分组")}</h3>
      <p className="text-sm">
        {t(
          "The classifiers above learn from labelled examples. k-means gets only the points and a number k, and looks for k centroids that make the within-cluster sum of squares, Σ ‖point − its centroid‖², small. It starts from k data points chosen at random and alternates two steps: assign each point to its nearest centroid, then move each centroid to the mean of its points. The first step is the best assignment for fixed centroids and the second the best centroids for a fixed assignment, so the sum of squares never rises, and it stops when an assignment step changes nothing.",
          "上面的分类器从带标签的样本中学习。k 均值聚类（k-means）只得到这些点和一个数 k，寻找 k 个中心使簇内平方和 Σ ‖点 − 其中心‖² 变小。它从随机选出的 k 个数据点开始，交替两步：把每个点分给最近的中心，然后把每个中心移到其所属点的平均位置。第一步是固定中心时最好的分配，第二步是固定分配时最好的中心，所以平方和从不上升，当某个分配步什么都没改变时停止。",
        )}
      </p>
      <KMeansExplorer />
      <Predict
        question={{
          en: "Run k-means with k = 4 on the four blobs from 100 different random starts. How do the endings compare?",
          zh: "在四团点上用 k = 4 从 100 个不同的随机起点运行 k 均值。结局相比如何？",
        }}
        options={[
          { en: "All the same: every step is deterministic", zh: "全都一样：每一步都是确定的" },
          { en: "The same clusters, only numbered differently", zh: "同样的簇，只是编号不同" },
          { en: "Many different clusterings, some far worse than the best", zh: "许多不同的聚类，有些比最好的差得多" },
          { en: "None of them reaches the best clustering", zh: "没有一个达到最好的聚类" },
        ]}
        answer={2}
        explanation={{
          en: "There are 25 different final sums of squares, from 44.88 to 410.88; 21 starts end exactly at the best and 53 within 1% of it. Start 1, for example, ends with one centroid between the two close blobs at the bottom and the top-left blob split in two (75.02). Each step is deterministic, but the ending depends on the start: k-means stops at the first clustering that neither step can improve, a local optimum. Renumbering the clusters does not change the sum of squares, so different sums are genuinely different clusterings.",
          zh: "最终平方和共有 25 种，从 44.88 到 410.88；21 个起点恰好停在最好值，53 个在其 1% 以内。例如第 1 个起点最后一个中心落在底部两团靠近的点之间，而左上那团被分成两半（75.02）。每一步都是确定的，但结局取决于起点：k 均值停在两步都无法改进的第一个聚类，即局部最优。重新编号不改变平方和，所以不同的平方和意味着真正不同的聚类。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <KMeansTable />}
    </div>
  );
}
