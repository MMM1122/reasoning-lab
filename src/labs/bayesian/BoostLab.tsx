"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { adaboost, boostCurves, boostData, boostTable, ensemblePredict, settledRound, BOOST_ROUNDS, BOOST_TEST_DRAWS, type BoostKey, type Stump } from "@/lib/algorithms/adaboost";

const N = 40;
const POS = "var(--series-2)";
const NEG = "var(--series-1)";
const pct = (x: number) => `${(100 * x).toFixed(2)}%`;
const f3 = (x: number) => x.toFixed(3);
const sx = (x: number) => x * 30;
const sy = (y: number) => (10 - y) * 30;

/** Step through AdaBoost round by round. */
export function BoostExplorer({ initialKey = "box", initialRound = 27 }: { initialKey?: BoostKey; initialRound?: number }) {
  const { t } = useT();
  const [key, setKey] = useState<BoostKey>(initialKey);
  const [round, setRound] = useState(initialRound);
  const data = useMemo(() => boostData(key), [key]);
  const rounds = useMemo(() => adaboost(boostData(key)), [key]);
  const curves = useMemo(() => boostCurves(key, rounds), [key, rounds]);
  const r = rounds[round - 1];
  const regions = useMemo(() => {
    const out: number[] = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) out.push(ensemblePredict(rounds, round, { x: ((j + 0.5) * 10) / N, y: 10 - ((i + 0.5) * 10) / N }));
    return out;
  }, [rounds, round]);
  const settled = settledRound(curves.train);
  const lab = (v: number) => (v > 0 ? t("class +1", "类别 +1") : t("class −1", "类别 −1"));
  const rule = (s: Stump) => {
    const v = s.axis === 0 ? "x" : "y";
    return t(`${v} > ${s.threshold.toFixed(3)} → ${lab(s.above)}, otherwise ${lab(-s.above)}`, `${v} > ${s.threshold.toFixed(3)} → ${lab(s.above)}，否则 ${lab(-s.above)}`);
  };
  const chart = curves.train.map((a, i) => ({ round: i + 1, train: a, fresh: curves.test[i] }));
  const n = data.points.length;
  return (
    <div className="space-y-2 border border-line p-3" data-boost={`${key}|${round}|${r.stump.axis}:${r.stump.threshold.toFixed(3)}:${r.stump.above}|${f3(r.error)}|${f3(r.alpha)}|${curves.train[round - 1].toFixed(4)}/${curves.test[round - 1].toFixed(4)}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("data", "数据")}</span>
          <select className={selectClass} value={key} onChange={(e) => setKey(e.target.value as BoostKey)}>
            <option value="box">{t("class +1 inside a square", "类别 +1 在一个正方形内")}</option>
            <option value="diagonal">{t("class +1 above a diagonal", "类别 +1 在一条对角线上方")}</option>
            <option value="overlap">{t("two overlapping blobs", "两团重叠的点")}</option>
          </select>
        </label>
        <div className="w-60">
          <Slider label={t("round", "轮")} value={round} min={1} max={BOOST_ROUNDS} step={1} onChange={setRound} />
        </div>
      </div>
      <p className="text-sm">
        {t(
          `Round ${round}: the stump ${rule(r.stump)} has weighted error ε = ${f3(r.error)} and vote α = ½ ln((1 − ε)/ε) = ${f3(r.alpha)}. The first ${round} stumps together get ${pct(curves.train[round - 1])} of the training points right and ${pct(curves.test[round - 1])} of the fresh ones; the smallest training margin is ${f3(curves.margin[round - 1])}.`,
          `第 ${round} 轮：桩 ${rule(r.stump)} 的加权错误率 ε = ${f3(r.error)}，投票权重 α = ½ ln((1 − ε)/ε) = ${f3(r.alpha)}。前 ${round} 个桩合起来分对 ${pct(curves.train[round - 1])} 的训练点和 ${pct(curves.test[round - 1])} 的新样本；最小训练间隔为 ${f3(curves.margin[round - 1])}。`,
        )}{" "}
        {settled === null ? t("Some training point is still wrong after the last round.", "最后一轮后仍有训练点被分错。") : t(`From round ${settled} on, every training point stays correct.`, `从第 ${settled} 轮起，每个训练点都保持正确。`)}
      </p>
      <div className="flex flex-wrap gap-3">
        <figure className="w-full max-w-sm space-y-1">
          <svg viewBox="0 0 300 300" className="aspect-square w-full border border-line bg-surface/50" role="img" aria-label={t(`The ensemble's prediction over the plane after ${round} rounds, the training points sized by the weight round ${round} fitted to, and that round's stump as a dashed line`, `${round} 轮后集成在平面上的预测、按第 ${round} 轮拟合所用权重确定大小的训练点，以及该轮的桩（虚线）`)}>
            <g opacity={0.16} shapeRendering="crispEdges">
              {regions.map((c, i) => (
                <rect key={i} x={(i % N) * (300 / N)} y={Math.floor(i / N) * (300 / N)} width={300 / N + 0.3} height={300 / N + 0.3} fill={c > 0 ? POS : NEG} />
              ))}
            </g>
            {data.points.map((p, i) => {
              const s = 1.5 + 9 * Math.sqrt(r.weights[i] * n) * 0.35;
              return data.y[i] > 0 ? <rect key={i} x={sx(p.x) - s} y={sy(p.y) - s} width={2 * s} height={2 * s} fill={POS} opacity={0.85} /> : <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={s} fill={NEG} opacity={0.85} />;
            })}
            {r.stump.axis === 0 ? <line x1={sx(r.stump.threshold)} x2={sx(r.stump.threshold)} y1={0} y2={300} stroke="var(--text)" strokeDasharray="5 4" strokeWidth={1.5} /> : <line y1={sy(r.stump.threshold)} y2={sy(r.stump.threshold)} x1={0} x2={300} stroke="var(--text)" strokeDasharray="5 4" strokeWidth={1.5} />}
          </svg>
          <figcaption className="flex flex-wrap gap-3 font-mono text-[11px] text-muted">
            <span className="flex items-center gap-1">
              <svg width="10" height="10" aria-hidden>
                <circle cx="5" cy="5" r="4" fill={NEG} />
              </svg>
              {t("class −1", "类别 −1")}
            </span>
            <span className="flex items-center gap-1">
              <svg width="10" height="10" aria-hidden>
                <rect x="1" y="1" width="8" height="8" fill={POS} />
              </svg>
              {t("class +1", "类别 +1")}
            </span>
            <span>{t("size: the point's weight this round; dashed: this round's stump (a stump whose threshold lies off the plot predicts one class everywhere)", "大小：该点在这一轮的权重；虚线：这一轮的桩（阈值在图外的桩处处预测同一类别）")}</span>
          </figcaption>
        </figure>
        <figure className="min-w-0 flex-1 space-y-1">
          <figcaption className="font-mono text-[11px] text-muted">{t(`accuracy of the first t stumps, on the ${n} training points and on ${BOOST_TEST_DRAWS * n} fresh ones`, `前 t 个桩的准确率，分别在 ${n} 个训练点和 ${BOOST_TEST_DRAWS * n} 个新样本上`)}</figcaption>
          <div className="h-56 border border-line bg-surface/50 p-2">
            <ResponsiveContainer>
              <LineChart data={chart} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Accuracy over boosting rounds", "准确率随提升轮数变化")} desc={t("Training and fresh-point accuracy of the ensemble of the first t stumps, for t from 1 to 200; the dashed line marks the chosen round." + CHART_KEYS.en, "前 t 个桩组成的集成在训练点和新样本上的准确率，t 从 1 到 200；虚线标出所选的轮。" + CHART_KEYS.zh)}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                <XAxis dataKey="round" type="number" domain={[1, BOOST_ROUNDS]} ticks={[1, 50, 100, 150, 200]} stroke="var(--muted)" fontSize={11} label={{ value: t("rounds t", "轮数 t"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
                <YAxis domain={[0.7, 1]} ticks={[0.7, 0.8, 0.9, 1]} stroke="var(--muted)" fontSize={11} tickFormatter={(v: number) => `${Math.round(v * 100)}%`} />
                <Tooltip {...tooltipStyle} formatter={(v) => pct(Number(v))} />
                <Legend verticalAlign="top" height={24} wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
                <ReferenceLine x={round} stroke="var(--muted)" strokeDasharray="3 3" />
                <Line type="stepAfter" dataKey="train" name={t("training", "训练")} stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line type="stepAfter" dataKey="fresh" name={t("fresh points", "新样本")} stroke="var(--series-2)" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </figure>
      </div>
    </div>
  );
}

/** Accuracy and margins after selected numbers of rounds. */
export function BoostTable() {
  const { t } = useT();
  const { rows, settled } = boostTable();
  const name = (k: BoostKey) => (k === "box" ? t("square", "正方形") : k === "diagonal" ? t("diagonal", "对角线") : t("overlapping", "重叠"));
  return (
    <div className="space-y-2" data-boost-table={rows.map((r) => `${r.key}-${r.rounds}:${pct(r.train)}/${pct(r.test)}/${f3(r.margin)}`).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("data", "数据")}</th>
              <th className="pr-3 font-normal">{t("rounds", "轮数")}</th>
              <th className="pr-3 font-normal">{t("training", "训练")}</th>
              <th className="pr-3 font-normal">{t("fresh points", "新样本")}</th>
              <th className="font-normal">{t("smallest margin", "最小间隔")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.key}-${r.rounds}`} className="border-t border-line">
                <td className="min-w-24 pr-3">{name(r.key)}</td>
                <td className="pr-3">{r.rounds}</td>
                <td className="pr-3">{pct(r.train)}</td>
                <td className="pr-3">{pct(r.test)}</td>
                <td>{f3(r.margin)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `100 training points and ${BOOST_TEST_DRAWS * 100} fresh points per data set; margin: y · Σ α h(x) / Σ α for a training point, from −1 (every stump wrong) to 1 (every stump right); every training point stays correct from round ${settled.box} on the square, ${settled.diagonal} on the diagonal and ${settled.overlap} on the overlapping blobs`,
          `每个数据集 100 个训练点和 ${BOOST_TEST_DRAWS * 100} 个新样本；间隔：训练点的 y · Σ α h(x) / Σ α，从 −1（每个桩都错）到 1（每个桩都对）；每个训练点保持正确的起始轮：正方形第 ${settled.box} 轮，对角线第 ${settled.diagonal} 轮，重叠的点第 ${settled.overlap} 轮`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "Boosting does not always stop helping when the training data is fitted, and it does not always keep helping either. On the square, fresh accuracy goes on improving after every training point is right, as the margins keep growing. On the diagonal, which axis-parallel stumps can only approximate with a staircase, it slips slightly after round 25 (93.50% to 92.50%). On the overlapping blobs, where 13 of the 100 training points sit on the far side of the best boundary (halfway between the centres), boosting until every training point is right means carving out those points one by one: fresh accuracy falls from 85.25% after one stump to 82.50% at round 200. The usual remedy is to choose the number of rounds on held-out data.",
          "训练数据被拟合好之后，提升并不总是停止起作用，也不总是一直有帮助。在正方形上，每个训练点都分对之后，随着间隔继续增大，新样本准确率还在提高。在对角线上，平行于坐标轴的桩只能用阶梯去逼近，第 25 轮之后准确率略有下滑（93.50% 到 92.50%）。在重叠的点上，100 个训练点中有 13 个落在最佳边界（两个中心的正中间）的另一侧，一直提升到每个训练点都对，就意味着把这些点一个个单独划出来：新样本准确率从一个桩时的 85.25% 降到第 200 轮的 82.50%。常用的补救办法是在留出的数据上选择轮数。",
        )}
      </p>
    </div>
  );
}

/** AdaBoost: many weak rules, each focused on the previous ones' mistakes. */
export function BoostLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-boost-lab>
      <h3 className="font-medium">{t("AdaBoost: weak rules that learn from each other's mistakes", "AdaBoost：从彼此的错误中学习的弱规则")}</h3>
      <p className="text-sm">
        {t(
          "A decision stump is the weakest useful classifier: one coordinate, one threshold. AdaBoost builds a strong classifier from many of them. Every training point starts with the same weight. Each round fits the stump with the lowest weighted error ε, gives it a vote α = ½ ln((1 − ε)/ε), which is large when ε is small and 0 when ε = 0.5, and multiplies the weight of every point it got wrong by e^α and of every point it got right by e^−α, so the next stump concentrates on the current mistakes. The ensemble predicts the sign of the weighted vote Σ α h(x).",
          "决策桩（decision stump）是最弱的有用分类器：一个坐标，一个阈值。AdaBoost 用许多决策桩构建一个强分类器。每个训练点开始时权重相同。每一轮拟合加权错误率 ε 最低的桩，给它投票权重 α = ½ ln((1 − ε)/ε)（ε 小时 α 大，ε = 0.5 时为 0），把它分错的每个点的权重乘以 e^α、分对的乘以 e^−α，这样下一个桩会集中在当前的错误上。集成预测加权投票 Σ α h(x) 的符号。",
        )}
      </p>
      <BoostExplorer />
      <Predict
        question={{
          en: "On the square, from round 27 on every training point is classified correctly. Keep boosting to round 200. What happens to accuracy on fresh points?",
          zh: "在正方形上，从第 27 轮起每个训练点都被分对。继续提升到第 200 轮。新样本上的准确率会怎样？",
        }}
        options={[
          { en: "It stays where it is: the training points have nothing more to teach", zh: "保持不变：训练点没有更多可教的了" },
          { en: "It rises a little more, then levels off", zh: "再上升一点，然后持平" },
          { en: "It falls steadily as boosting overfits", zh: "随着提升过拟合而稳步下降" },
          { en: "It drops to chance", zh: "降到瞎猜的水平" },
        ]}
        answer={1}
        explanation={{
          en: "It rises from 97.75% at round 27 to 98.75% by round 37 and stays there through round 200. Training accuracy cannot improve, but the weights keep moving to the points nearest the boundary, so later stumps push them further from it: the smallest training margin grows from 0.029 at round 25 to 0.120 at round 200, and the boundary settles in a better place between the classes. The table shows this is not guaranteed.",
          zh: "它从第 27 轮的 97.75% 升到第 37 轮的 98.75%，并一直保持到第 200 轮。训练准确率无法再提高，但权重持续转向离边界最近的点，所以后来的桩把它们推得离边界更远：最小训练间隔从第 25 轮的 0.029 增长到第 200 轮的 0.120，边界在两类之间落到更好的位置。表格显示这并不是必然的。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <BoostTable />}
    </div>
  );
}
