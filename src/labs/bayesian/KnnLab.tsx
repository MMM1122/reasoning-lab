"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { knn, knnAccuracy, knnData, knnRegions, knnTable, KNN_TEST_DRAWS, type KnnKey } from "@/lib/algorithms/knn";

const COLORS = ["var(--series-1)", "var(--series-2)", "var(--series-3)"];
const N = 40;
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
const f2 = (x: number) => x.toFixed(2);
const sx = (x: number) => x * 30;
const sy = (y: number) => (10 - y) * 30;

function Mark({ c, x, y, r = 3.4 }: { c: number; x: number; y: number; r?: number }) {
  const fill = COLORS[c];
  if (c === 0) return <circle cx={x} cy={y} r={r} fill={fill} />;
  if (c === 1) return <rect x={x - r} y={y - r} width={2 * r} height={2 * r} fill={fill} />;
  return <polygon points={`${x},${y - r * 1.2} ${x + r * 1.1},${y + r} ${x - r * 1.1},${y + r}`} fill={fill} />;
}

/** Classify a query point by its k nearest neighbours, with the decision regions of the whole plane. */
export function KnnExplorer({ initialKey = "overlap", initialK = 1, initialQuery = { x: 5, y: 5 } }: { initialKey?: KnnKey; initialK?: number; initialQuery?: { x: number; y: number } }) {
  const { t } = useT();
  const [key, setKey] = useState<KnnKey>(initialKey);
  const [k, setK] = useState(initialK);
  const [q, setQ] = useState(initialQuery);
  const { points, labels } = useMemo(() => knnData(key), [key]);
  const regions = useMemo(() => knnRegions(key, k, N), [key, k]);
  const acc = useMemo(() => knnAccuracy(key, k), [key, k]);
  const vote = knn(points, labels, q, k);
  const cls = (c: number) => t(`class ${c + 1}`, `类别 ${c + 1}`);
  const click = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - r.left) / r.width) * 100) / 10;
    const y = Math.round((1 - (e.clientY - r.top) / r.height) * 100) / 10;
    setQ({ x: Math.min(10, Math.max(0, x)), y: Math.min(10, Math.max(0, y)) });
  };
  const classes = Math.max(...labels) + 1;
  return (
    <div className="space-y-2 border border-line p-3" data-knn={`${key}|${k}|${f2(q.x)},${f2(q.y)}|${vote.votes.join(",")}|${vote.predicted}|${acc.train.toFixed(4)}/${acc.loo.toFixed(4)}/${acc.test.toFixed(4)}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("data", "数据")}</span>
          <select className={selectClass} value={key} onChange={(e) => setKey(e.target.value as KnnKey)}>
            <option value="overlap">{t("two overlapping blobs", "两团重叠的点")}</option>
            <option value="three">{t("three separate blobs", "三团分开的点")}</option>
            <option value="uneven">{t("one wide group, two small ones", "一大团分散的点，两小团")}</option>
          </select>
        </label>
        <div className="w-40">
          <Slider label={t("neighbours k", "近邻数 k")} value={k} min={1} max={25} step={1} onChange={setK} />
        </div>
        <div className="w-36">
          <Slider label={t("query x", "查询点 x")} value={q.x} min={0} max={10} step={0.1} onChange={(x) => setQ({ ...q, x })} />
        </div>
        <div className="w-36">
          <Slider label={t("query y", "查询点 y")} value={q.y} min={0} max={10} step={0.1} onChange={(y) => setQ({ ...q, y })} />
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <figure className="w-full max-w-sm space-y-1">
          <svg viewBox="0 0 300 300" className="aspect-square w-full cursor-crosshair border border-line bg-surface/50" onClick={click} role="img" aria-label={t(`Decision regions for k = ${k}, the training points by class, and the query point joined to its ${k} nearest neighbours`, `k = ${k} 时的决策区域、按类别绘制的训练点，以及与其 ${k} 个最近邻相连的查询点`)}>
            <g opacity={0.16} shapeRendering="crispEdges">
              {regions.map((c, i) => (
                <rect key={i} x={(i % N) * (300 / N)} y={Math.floor(i / N) * (300 / N)} width={300 / N + 0.3} height={300 / N + 0.3} fill={COLORS[c]} />
              ))}
            </g>
            {vote.neighbours.map((i) => (
              <line key={`l${i}`} x1={sx(q.x)} y1={sy(q.y)} x2={sx(points[i].x)} y2={sy(points[i].y)} stroke="var(--muted)" strokeWidth={1} />
            ))}
            {points.map((p, i) => (
              <Mark key={i} c={labels[i]} x={sx(p.x)} y={sy(p.y)} />
            ))}
            <circle cx={sx(q.x)} cy={sy(q.y)} r={6} fill="none" stroke="var(--text)" strokeWidth={2} />
            <circle cx={sx(q.x)} cy={sy(q.y)} r={2} fill="var(--text)" />
          </svg>
          <figcaption className="flex flex-wrap gap-3 font-mono text-[11px] text-muted">
            {Array.from({ length: classes }, (_, c) => (
              <span key={c} className="flex items-center gap-1">
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
                  <Mark c={c} x={5} y={5} r={3.6} />
                </svg>
                {cls(c)}
              </span>
            ))}
            <span>{t("ringed dot: the query (click the plot to move it); shading: the class predicted there", "带圈的点：查询点（点击图移动它）；底色：该处预测的类别")}</span>
          </figcaption>
        </figure>
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-sm">
            {t(
              `The query (${f2(q.x)}, ${f2(q.y)}) gets votes ${vote.votes.map((v, c) => `${cls(c)}: ${v}`).join(", ")}, so it is predicted as ${cls(vote.predicted)}${vote.votes.filter((v) => v === Math.max(...vote.votes)).length > 1 ? ", the tied class of its nearest neighbour" : ""}.`,
              `查询点 (${f2(q.x)}, ${f2(q.y)}) 得票 ${vote.votes.map((v, c) => `${cls(c)}：${v}`).join("，")}，所以预测为${cls(vote.predicted)}${vote.votes.filter((v) => v === Math.max(...vote.votes)).length > 1 ? "（平票时取最近邻所属的类别）" : ""}。`,
            )}
          </p>
          <p className="font-mono text-[11.5px]">
            {t(`k = ${k}: training accuracy ${pct(acc.train)}, leave-one-out ${pct(acc.loo)}, fresh points ${pct(acc.test)}`, `k = ${k}：训练准确率 ${pct(acc.train)}，留一法 ${pct(acc.loo)}，新样本 ${pct(acc.test)}`)}
          </p>
          <div className="max-h-56 max-w-full overflow-auto">
            <table className="whitespace-nowrap font-mono text-[11.5px]">
              <thead>
                <tr className="text-left text-muted">
                  <th className="pr-3 font-normal">{t("rank", "名次")}</th>
                  <th className="pr-3 font-normal">{t("point", "点")}</th>
                  <th className="pr-3 font-normal">{t("class", "类别")}</th>
                  <th className="font-normal">{t("distance", "距离")}</th>
                </tr>
              </thead>
              <tbody>
                {vote.neighbours.map((i, r) => (
                  <tr key={i} className="border-t border-line">
                    <td className="pr-3">{r + 1}</td>
                    <td className="pr-3">
                      ({f2(points[i].x)}, {f2(points[i].y)})
                    </td>
                    <td className="pr-3">{labels[i] + 1}</td>
                    <td>{Math.hypot(points[i].x - q.x, points[i].y - q.y).toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Training, leave-one-out and fresh-point accuracy for each k. */
export function KnnTable() {
  const { t } = useT();
  const rows = knnTable();
  const name = (k: KnnKey) => (k === "three" ? t("three blobs", "三团") : k === "uneven" ? t("uneven", "大小不一") : t("overlapping", "重叠"));
  return (
    <div className="space-y-2" data-knn-table={rows.map((r) => `${r.key}-${r.k}:${pct(r.train)}/${pct(r.loo)}/${pct(r.test)}`).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("data", "数据")}</th>
              <th className="pr-3 font-normal">k</th>
              <th className="pr-3 font-normal">{t("training", "训练")}</th>
              <th className="pr-3 font-normal">{t("leave-one-out", "留一法")}</th>
              <th className="font-normal">{t("fresh points", "新样本")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.key}-${r.k}`} className="border-t border-line">
                <td className="min-w-24 pr-3">{name(r.key)}</td>
                <td className="pr-3">{r.k}</td>
                <td className="pr-3">{pct(r.train)}</td>
                <td className="pr-3">{pct(r.loo)}</td>
                <td>{pct(r.test)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `training: each training point classified with itself among the data; leave-one-out: classified by the other points; fresh points: ${KNN_TEST_DRAWS} further draws from the same blobs (300, 280 and 400 points)`,
          `训练：每个训练点在包含它自己的数据中分类；留一法：用其他点分类；新样本：从同样的团中再抽 ${KNN_TEST_DRAWS} 次（300、280 和 400 个点）`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "On the overlapping blobs training accuracy falls as k grows (100% at k = 1, 83.0% at k = 25) while accuracy on fresh points rises from 75.3% to 80.3% at k = 9 and 15: one neighbour memorises every point, including those on the wrong side of the overlap, and more neighbours average them out. No classifier can do better than about 84.1% there, by splitting halfway between the two centres. Leave-one-out is far more honest than training accuracy, but with 100 points it is noisy: it would pick k = 3 (84.0%), which scores 76.0% on fresh points. Larger k is not always safer: on the uneven data k = 25 is more than the 10 points of each small group, so the wide group wins every vote and accuracy drops to 71.4%, the wide group's share.",
          "在重叠的点上，训练准确率随 k 增大而下降（k = 1 时 100%，k = 25 时 83.0%），而新样本上的准确率从 75.3% 升到 k = 9 和 15 时的 80.3%：一个近邻会记住每个点，包括落在重叠区错误一侧的点，更多近邻则把它们平均掉。在那里任何分类器都不可能超过约 84.1%，也就是在两个中心的正中间一分为二。留一法比训练准确率诚实得多，但只有 100 个点时它很嘈杂：它会选 k = 3（84.0%），而它在新样本上只有 76.0%。更大的 k 也不总是更稳妥：在大小不一的数据上，k = 25 比每个小团的 10 个点还多，所以大团赢得每次投票，准确率降到 71.4%，即大团所占的比例。",
        )}
      </p>
    </div>
  );
}

/** k-nearest neighbours: classification with no training step. */
export function KnnLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-knn-lab>
      <h3 className="font-medium">{t("k-nearest neighbours: the data is the model", "k 近邻：数据就是模型")}</h3>
      <p className="text-sm">
        {t(
          "Now the blob points come with their labels. A k-nearest-neighbour classifier stores them all and has no training step: to classify a new point it finds the k stored points closest to it and takes a majority vote, here with a tie going to the tied class of the nearest neighbour. k controls how far it averages: k = 1 copies the label of the single closest point, and a large k blurs the boundary between classes. Move the query, change k and watch the shaded regions.",
          "现在这些团中的点带有标签。k 近邻（k-nearest neighbours）分类器把它们全部存下来，没有训练步骤：要给一个新点分类，就找出离它最近的 k 个存储点并进行多数投票，这里平票时取最近邻所属的类别。k 控制平均的范围：k = 1 照搬最近那一个点的标签，大的 k 会让类别之间的边界变模糊。移动查询点、改变 k，观察底色区域的变化。",
        )}
      </p>
      <KnnExplorer />
      <Predict
        question={{
          en: "On the two overlapping blobs, 1-nearest neighbour classifies all 100 training points correctly. How well does it classify 400 fresh points drawn from the same blobs?",
          zh: "在两团重叠的点上，1 近邻把 100 个训练点全部分对。它对从同样的团中新抽的 400 个点分类得怎样？",
        }}
        options={[
          { en: "Also 100%: it has learned the classes", zh: "也是 100%：它学会了这些类别" },
          { en: "About 75%: training accuracy at k = 1 is guaranteed and says nothing", zh: "约 75%：k = 1 时的训练准确率是必然的，说明不了什么" },
          { en: "Worse than guessing", zh: "比瞎猜还差" },
          { en: "Better than with any larger k", zh: "比任何更大的 k 都好" },
        ]}
        answer={1}
        explanation={{
          en: "75.3%. Each training point is its own nearest neighbour (no two coincide here), so training accuracy at k = 1 is 100% whatever the data. Fresh points expose the points it memorised on the wrong side of the overlap; k = 9 does 80.3%, and the best possible is about 84.1%.",
          zh: "75.3%。每个训练点都是自己的最近邻（这里没有两个点重合），所以无论数据如何，k = 1 时训练准确率都是 100%。新样本暴露出它记住的那些落在重叠区错误一侧的点；k = 9 时为 80.3%，可能的最好值约为 84.1%。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <KnnTable />}
    </div>
  );
}
