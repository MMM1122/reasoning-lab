"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { BN_PRESETS } from "@/data/presets/bayes";
import { parentConfigs, type BayesNet } from "@/lib/algorithms/bayes";
import { countRows, laplaceEstimate, LEARN_SEEDS, LEARN_SIZES, learningCurve, mlEstimate, sampleCases, type LearnRow } from "@/lib/algorithms/bnLearn";

const NETS = ["credit", "burglary", "medical"] as const;
type NetId = (typeof NETS)[number];
const netOf = (id: NetId): BayesNet => BN_PRESETS.find((p) => p.id === id)!.net;
const f3 = (x: number) => x.toFixed(3);

/** Learning a network's tables from sampled cases: maximum likelihood against Laplace smoothing. */
export function LearnCpt() {
  const { t, tb } = useT();
  const [revealed, setRevealed] = useState(false);
  const [id, setId] = useState<NetId>("credit");
  const [n, setN] = useState<number>(100);
  const bn = useMemo(() => netOf(id), [id]);
  const curve = useMemo(() => (revealed ? learningCurve(bn) : null), [bn, revealed]);
  return (
    <div className="space-y-3 border-t border-line pt-4" data-learn-cpt={id}>
      <h3 className="font-medium">{t("Learning the tables from data: maximum likelihood and Laplace smoothing", "从数据学习概率表：最大似然与拉普拉斯平滑（Laplace smoothing）")}</h3>
      <p className="text-sm">
        {t(
          "So far every table was given. With the structure known and complete data, each entry P(X = true | parents = u) can be estimated by counting: among the n cases whose parents take configuration u, k have X true. Maximum likelihood (ML) uses k / n. It is undefined when n = 0 (shown here as a guess of 0.5) and says 0 or 1 whenever all n cases agree, which declares a possible case impossible. Laplace (add-one) smoothing pretends each configuration also saw one true and one false case, (k + 1) / (n + 2): never 0 or 1, but pulled towards 0.5 when n is small. Cases are drawn from the true network by prior sampling, so the error of each estimate can be measured.",
          "到目前为止所有的表都是给定的。在结构已知、数据完整时，每个表项 P(X = 真 | 父节点 = u) 都可以通过计数来估计：在父节点取配置 u 的 n 个样例中，有 k 个 X 为真。最大似然（maximum likelihood, ML）用 k / n。当 n = 0 时它没有定义（这里以 0.5 代替），而只要 n 个样例全部一致，它就给出 0 或 1，把一个可能的情况判为不可能。拉普拉斯（加一）平滑假装每个配置还多见过一个真和一个假的样例，(k + 1) / (n + 2)：永远不会是 0 或 1，但 n 小时会被拉向 0.5。样例按先验采样从真实网络中抽取，因此可以测量每种估计的误差。",
        )}
      </p>
      <Predict
        question={{
          en: `Credit-risk network (11 table entries), mean absolute error of the learned entries over ${LEARN_SEEDS} seeds. Which estimator is closer to the true tables with 10 cases, and with 3,000?`,
          zh: `信用风险网络（11 个表项），${LEARN_SEEDS} 个种子上学到的表项的平均绝对误差。10 个样例时哪种估计更接近真实的表？3,000 个时呢？`,
        }}
        options={[
          { en: "Laplace with 10; about the same with 3,000", zh: "10 个时拉普拉斯更好；3,000 个时差不多" },
          { en: "ML with both: smoothing adds bias", zh: "两种情况都是 ML 更好：平滑引入了偏差" },
          { en: "Laplace with both, by a wide margin", zh: "两种情况都是拉普拉斯好得多" },
          { en: "ML with 10; Laplace with 3,000", zh: "10 个时 ML 更好；3,000 个时拉普拉斯更好" },
        ]}
        answer={0}
        explanation={{
          en: "Laplace with 10 cases (0.131 against 0.188), and about the same with 3,000 (0.0109 against 0.0110). With few cases many configurations have n of 0, 1 or 2, where ML jumps to 0, 0.5 or 1 and smoothing pulls it back towards the middle. With many cases the one imagined true and false case are swamped by the data and both estimates converge to the truth. Smoothing is not free: on the burglary network, whose true entries are close to 0, pulling them towards 0.5 makes Laplace worse than ML with 10 cases.",
          zh: "10 个样例时拉普拉斯更好（0.131 对 0.188），3,000 个时差不多（0.0109 对 0.0110）。样例少时很多配置的 n 只有 0、1 或 2，ML 会跳到 0、0.5 或 1，而平滑把它拉回中间。样例多时，想象中的那一个真样例和一个假样例被数据淹没，两种估计都收敛到真值。平滑并非没有代价：在盗窃网络中，真实表项接近 0，把它们拉向 0.5 会让拉普拉斯在 10 个样例时比 ML 更差。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && curve && (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex min-w-0 max-w-full flex-col gap-0.5 font-mono text-xs text-muted">
              {t("Network", "网络")}
              <select className={`${selectClass} max-w-full`} value={id} onChange={(e) => setId(e.target.value as NetId)}>
                {NETS.map((k) => (
                  <option key={k} value={k}>
                    {tb(BN_PRESETS.find((p) => p.id === k)!.title)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-0.5 font-mono text-xs text-muted">
              {t("Cases", "样例数")}
              <select className={selectClass} value={n} onChange={(e) => setN(Number(e.target.value))}>
                {LEARN_SIZES.map((s) => (
                  <option key={s} value={s}>
                    {s.toLocaleString("en-US")}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <CountTable bn={bn} n={n} />
          <LearnCurveView rows={curve} />
        </>
      )}
    </div>
  );
}

/** The counts and both estimates for every table entry, from seed 1's first n cases. */
export function CountTable({ bn, n }: { bn: BayesNet; n: number }) {
  const { t } = useT();
  const cases = useMemo(() => sampleCases(bn, n, 1), [bn, n]);
  const rows = bn.nodes.flatMap((node) => {
    const counts = countRows(bn, cases, node.id);
    return parentConfigs(node.parents).map((cfg, i) => ({ node, cfg, i, c: counts[i] }));
  });
  const tf = (v: boolean) => (v ? t("T", "真") : t("F", "假"));
  return (
    <div className="space-y-1">
      <p id="learn-count-cap" className="text-sm">
        {t(`Seed 1, the first ${n.toLocaleString("en-US")} cases. k / n counts the cases with these parent values in which the node is true. Estimates that call a possible case impossible are marked in red.`, `种子 1，前 ${n.toLocaleString("en-US")} 个样例。k / n 统计父节点取这些值的样例中该节点为真的个数。把可能情况判为不可能的估计用红色标出。`)}
      </p>
      <div className="overflow-x-auto">
        <table className="min-w-max font-mono text-[11.5px]" aria-describedby="learn-count-cap" data-learn-counts={rows.map((r) => `${r.c.k}/${r.c.n}`).join(",")}>
          <thead className="whitespace-nowrap text-left text-muted">
            <tr>
              <th className="pr-3 font-normal">{t("node", "节点")}</th>
              <th className="pr-3 font-normal">{t("parents", "父节点")}</th>
              <th className="pr-3 text-right font-normal">k / n</th>
              <th className="pr-3 text-right font-normal">ML</th>
              <th className="pr-3 text-right font-normal">{t("Laplace", "拉普拉斯")}</th>
              <th className="text-right font-normal">{t("true", "真值")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ node, cfg, i, c }) => {
              const ml = mlEstimate(c);
              const truth = node.cpt[i];
              const certain = ml !== null && (ml === 0 || ml === 1) && truth > 0 && truth < 1;
              return (
                <tr key={`${node.id}-${i}`} className="border-t border-line">
                  <td className="whitespace-nowrap pr-3">{node.id}</td>
                  <td className="whitespace-nowrap pr-3">{node.parents.length ? node.parents.map((p) => `${p}=${tf(cfg[p])}`).join(", ") : "—"}</td>
                  <td className="whitespace-nowrap pr-3 text-right">
                    {c.k} / {c.n}
                  </td>
                  <td className={`pr-3 text-right ${certain ? "text-[var(--error)]" : ""}`}>{ml === null ? t("none", "无") : f3(ml)}</td>
                  <td className="pr-3 text-right">{f3(laplaceEstimate(c))}</td>
                  <td className="text-right">{f3(truth)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Mean error of both estimators against the number of cases. */
export function LearnCurveView({ rows }: { rows: LearnRow[] }) {
  const { t } = useT();
  const data = rows.map((r) => ({ n: r.n.toLocaleString("en-US"), ml: Number(r.ml.toFixed(4)), laplace: Number(r.laplace.toFixed(4)) }));
  const last = rows[rows.length - 1];
  const firstSafe = rows.find((r) => r.mlCertain === 0);
  return (
    <div className="space-y-2">
      <div className="h-56 border border-line bg-surface/50 p-2" data-learn-curve={rows.map((r) => `${r.n}:${r.ml.toFixed(4)}/${r.laplace.toFixed(4)}/${r.mlCertain}`).join(" ")}>
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("Error of the learned tables against the number of cases", "学到的表的误差与样例数")} desc={t(`Mean absolute error of the learned table entries, over ${LEARN_SEEDS} seeds, for maximum likelihood and Laplace smoothing at ${rows.length} sample sizes.` + CHART_KEYS.en, `最大似然和拉普拉斯平滑在 ${rows.length} 种样本量下学到的表项的平均绝对误差，${LEARN_SEEDS} 个种子取平均。` + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="n" stroke="var(--muted)" fontSize={11} label={{ value: t("cases", "样例数"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Line type="monotone" dataKey="ml" name={t("maximum likelihood", "最大似然")} stroke="var(--series-1)" strokeWidth={2} />
            <Line type="monotone" dataKey="laplace" name={t("Laplace", "拉普拉斯")} stroke="var(--series-2)" strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm" data-learn-note>
        {firstSafe
          ? t(
              `With ${firstSafe.n.toLocaleString("en-US")} cases or more, no seed's ML tables call a possible case impossible. At ${last.n.toLocaleString("en-US")} cases the two estimators differ by ${Math.abs(last.ml - last.laplace).toFixed(4)}.`,
              `样例数达到 ${firstSafe.n.toLocaleString("en-US")} 或更多时，没有一个种子的 ML 表会把可能的情况判为不可能。在 ${last.n.toLocaleString("en-US")} 个样例时，两种估计相差 ${Math.abs(last.ml - last.laplace).toFixed(4)}。`,
            )
          : t(
              `Even with ${last.n.toLocaleString("en-US")} cases, ${last.mlCertain} of ${LEARN_SEEDS} seeds' ML tables call a possible case impossible: some parent configurations are so rare that they are seen never or only a few times, and their entries stay unreliable however the data are counted.`,
              `即使有 ${last.n.toLocaleString("en-US")} 个样例，${LEARN_SEEDS} 个种子中仍有 ${last.mlCertain} 个的 ML 表会把可能的情况判为不可能：有些父节点配置太罕见，从未出现或只出现几次，无论怎样计数，它们的表项都不可靠。`,
            )}
      </p>
    </div>
  );
}
