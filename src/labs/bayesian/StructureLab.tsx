"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { classKey, graphLabel, pick, scoreAll, slCounts, slRow, slTable, slTruth, SL_SEEDS, SL_SIZES, SL_TRUTHS, type SlTruth } from "@/lib/algorithms/structure";

const f2 = (x: number) => x.toFixed(2);

export const truthName = (key: SlTruth["key"]) =>
  ({
    chain: { en: "chain A→B→C", zh: "链 A→B→C" },
    collider: { en: "collider A→C←B", zh: "对撞 A→C←B" },
    weak: { en: "chain with a weak B→C", zh: "B→C 较弱的链" },
  })[key];

const edgesText = (label: string, zh: boolean) => (label === "no edges" ? (zh ? "无边" : "no edges") : label);

/** Score every DAG over A, B, C on one sample, ranked by BIC. */
export function StructureExplorer({ initialTruth = "chain", initialN = 100, initialSeed = 1 }: { initialTruth?: SlTruth["key"]; initialN?: number; initialSeed?: number }) {
  const { t, lang } = useT();
  const zh = lang === "zh";
  const [truthKey, setTruthKey] = useState<SlTruth["key"]>(initialTruth);
  const [n, setN] = useState(initialN);
  const [seed, setSeed] = useState(initialSeed);
  const truth = slTruth(truthKey);
  const target = classKey(truth.graph);
  const scored = useMemo(() => scoreAll(slCounts(slTruth(truthKey), n, seed)), [truthKey, n, seed]);
  const ranked = [...scored].sort((a, b) => b.bic - a.bic);
  const byLl = pick(scored, "ll");
  const byAic = pick(scored, "aic");
  const byBic = pick(scored, "bic");
  const trueRow = scored.find((s) => s.label === graphLabel(truth.graph))!;
  const rank = ranked.findIndex((s) => s.cls === target) + 1;
  const curve = useMemo(() => SL_SIZES.map((size) => slRow(slTruth(truthKey), size)), [truthKey]);
  const pen = Math.log(n) / 2;
  const hit = (cls: string) => (cls === target ? t("the true class", "真实的类") : t("another class", "另一个类"));
  return (
    <div className="space-y-2 border border-line p-3" data-structure={`${truthKey}|${n}|${seed}|${byLl.label}|${byAic.label}|${byBic.label}|${f2(trueRow.ll)}|${f2(trueRow.bic)}|${rank}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("true network", "真实网络")}</span>
          <select className={selectClass} value={truthKey} onChange={(e) => setTruthKey(e.target.value as SlTruth["key"])}>
            {SL_TRUTHS.map((tr) => (
              <option key={tr.key} value={tr.key}>
                {t(truthName(tr.key).en, truthName(tr.key).zh)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("cases N", "样本数 N")}</span>
          <select className={selectClass} value={n} onChange={(e) => setN(Number(e.target.value))}>
            {SL_SIZES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <div className="w-28">
          <Slider label={t("seed", "种子")} value={seed} min={1} max={SL_SEEDS} step={1} onChange={setSeed} />
        </div>
      </div>
      <ul className="list-disc space-y-0.5 pl-5 font-mono text-xs">
        <li>
          {t(
            `true graph ${graphLabel(truth.graph)}: ${trueRow.params} parameters, log-likelihood ${f2(trueRow.ll)}, BIC ${f2(trueRow.ll)} − ${pen.toFixed(3)} × ${trueRow.params} = ${f2(trueRow.bic)}; its class ranks ${rank} by BIC`,
            `真实的图 ${graphLabel(truth.graph)}：${trueRow.params} 个参数，对数似然 ${f2(trueRow.ll)}，BIC ${f2(trueRow.ll)} − ${pen.toFixed(3)} × ${trueRow.params} = ${f2(trueRow.bic)}；按 BIC，它的类排第 ${rank}`,
          )}
        </li>
        <li>
          {t(`log-likelihood picks ${edgesText(byLl.label, zh)} (${hit(byLl.cls)})`, `对数似然选 ${edgesText(byLl.label, zh)}（${hit(byLl.cls)}）`)}
        </li>
        <li>
          {t(`AIC picks ${edgesText(byAic.label, zh)} (${hit(byAic.cls)})`, `AIC 选 ${edgesText(byAic.label, zh)}（${hit(byAic.cls)}）`)}
        </li>
        <li>
          {t(`BIC picks ${edgesText(byBic.label, zh)} (${hit(byBic.cls)})`, `BIC 选 ${edgesText(byBic.label, zh)}（${hit(byBic.cls)}）`)}
        </li>
      </ul>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("BIC rank", "BIC 排名")}</th>
              <th className="pr-3 font-normal">{t("edges", "边")}</th>
              <th className="pr-3 font-normal">{t("parameters", "参数")}</th>
              <th className="pr-3 font-normal">BIC</th>
              <th className="pr-3 font-normal">{t("log-likelihood", "对数似然")}</th>
              <th className="pr-3 font-normal">AIC</th>
              <th className="font-normal">{t("class", "类")}</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((s, i) => (
              <tr key={s.label} className={`border-t border-line ${s.cls === target ? "text-solution" : ""}`}>
                <td className="pr-3">{i + 1}</td>
                <td className="pr-3">{edgesText(s.label, zh)}</td>
                <td className="pr-3">{s.params}</td>
                <td className="pr-3">{f2(s.bic)}</td>
                <td className="pr-3">{f2(s.ll)}</td>
                <td className="pr-3">{f2(s.aic)}</td>
                <td>{s.cls === target ? t("true", "真实") : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `All 25 directed acyclic graphs over A, B, C, scored on seed ${seed}'s first ${n} cases (natural logarithms; higher is better). Rows in green are in the true graph's equivalence class: they have the same skeleton and v-structures, so every score gives them the same value.`,
          `A、B、C 上全部 25 个有向无环图，在种子 ${seed} 的前 ${n} 个样本上评分（自然对数；越高越好）。绿色的行与真实的图属于同一个等价类（equivalence class）：骨架和 v-结构相同，所以每种评分都给它们相同的值。`,
        )}
      </p>
      <figure className="min-w-0 space-y-1">
        <figcaption className="font-mono text-[11px] text-muted">{t(`samples (of ${SL_SEEDS}) in which each score picks the true graph's class, against the number of cases, for the ${truthName(truthKey).en}`, `每种评分选中真实的图所在类的样本数（共 ${SL_SEEDS} 个），对样本数作图，${truthName(truthKey).zh}`)}</figcaption>
        <div className="h-60 border border-line bg-surface/50 p-2">
          <ResponsiveContainer>
            <LineChart data={curve.map((r) => ({ n: String(r.n), ll: r.ll, aic: r.aic, bic: r.bic }))} margin={{ top: 8, right: 20, bottom: 14, left: 0 }} title={t("Structure learning by score", "按评分学习结构")} desc={t(`How many of ${SL_SEEDS} samples each score gets right at each number of cases from 20 to 5,000.` + CHART_KEYS.en, `从 20 到 5,000 的每个样本数下，${SL_SEEDS} 个样本中每种评分选对了多少个。` + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
              <XAxis dataKey="n" stroke="var(--muted)" fontSize={11} interval={0} label={{ value: t("cases N", "样本数 N"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
              <YAxis domain={[0, SL_SEEDS]} ticks={[0, 5, 10, 15, 20]} stroke="var(--muted)" fontSize={11} width={30} />
              <Tooltip {...tooltipStyle} />
              <Legend verticalAlign="top" height={24} wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
              <Line type="linear" dataKey="bic" name="BIC" stroke="var(--series-1)" strokeWidth={2} dot={{ r: 4 }} isAnimationActive={false} />
              <Line type="linear" dataKey="aic" name="AIC" stroke="var(--series-2)" strokeWidth={2} dot={{ r: 4 }} isAnimationActive={false} />
              <Line type="linear" dataKey="ll" name={t("log-likelihood", "对数似然")} stroke="var(--series-3)" strokeWidth={2} strokeDasharray="5 4" dot={{ r: 4 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </figure>
    </div>
  );
}

/** Hits of each score for every true network and number of cases. */
export function StructureTable() {
  const { t } = useT();
  const rows = useMemo(() => slTable(), []);
  return (
    <div className="space-y-2" data-structure-table={rows.map((r) => `${r.truth}-${r.n}:${r.ll}/${r.aic}/${r.bic}/${r.bicFewer}/${r.aicMore}`).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("true network", "真实网络")}</th>
              <th className="pr-3 font-normal">N</th>
              <th className="pr-3 font-normal">{t("log-likelihood", "对数似然")}</th>
              <th className="pr-3 font-normal">AIC</th>
              <th className="pr-3 font-normal">BIC</th>
              <th className="pr-3 font-normal">{t("BIC: too few edges", "BIC：边太少")}</th>
              <th className="font-normal">{t("AIC: too many edges", "AIC：边太多")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.truth}-${r.n}`} className="border-t border-line">
                <td className="pr-3">{t(truthName(r.truth).en, truthName(r.truth).zh)}</td>
                <td className="pr-3">{r.n}</td>
                <td className="pr-3">{r.ll}</td>
                <td className="pr-3">{r.aic}</td>
                <td className="pr-3">{r.bic}</td>
                <td className="pr-3">{r.bicFewer}</td>
                <td>{r.aicMore}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Samples, of seeds 1–${SL_SEEDS}, in which each score's best graph is in the true graph's equivalence class; ties go to the graph with fewer edges. The last two columns count samples where BIC picked fewer edges than the truth and AIC picked more.`,
          `在种子 1–${SL_SEEDS} 中，每种评分的最佳图落在真实的图的等价类里的样本数；分数相同时选边更少的图。最后两列分别是 BIC 选的边比真实的少、AIC 选的边比真实的多的样本数。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "The log-likelihood never prefers a graph to one with an extra edge, because the bigger graph can always set its new CPT entries to copy the smaller one's fit. So it picks a graph with all three edges, and it is right only when the true graph's missing edge adds exactly nothing in that sample: 5 of the 480 samples here, all with 200 or fewer cases. AIC's penalty is 1 per parameter and does not grow with N: an extra edge raises the log-likelihood by about half a chi-squared variable, which beats a penalty of 1 or 2 with a fixed probability, so even at 5,000 cases it adds an edge in 4 or 5 of 20 samples. BIC's penalty, (ln N)/2 per parameter, grows with N, so a spurious edge eventually always loses, while a real edge's gain grows like N and eventually always wins: BIC finds every true class in all 20 samples from 2,000 cases on. Its mistakes are the opposite of AIC's: with few cases it leaves out real edges, and for the weak B→C it needs about 2,000 cases.",
          "对数似然从不会认为一个图比多一条边的图更好，因为大的图总能把新增的 CPT 条目设成复现小图的拟合。所以它选三条边都有的图，只有当真实的图缺的那条边在这份样本里恰好毫无贡献时才选对：这里 480 份样本中有 5 份，都在 200 个样本或更少时。AIC 的惩罚是每个参数 1，不随 N 增长：多一条边让对数似然大约增加半个卡方（chi-squared）变量，它以固定的概率超过 1 或 2 的惩罚，所以即使有 5,000 个样本，20 份中仍有 4 或 5 份多加了一条边。BIC 的惩罚是每个参数 (ln N)/2，随 N 增长，所以一条虚假的边最终总会输，而一条真实的边带来的增益像 N 一样增长，最终总会赢：从 2,000 个样本起，BIC 在全部 20 份样本中都找到每个真实的类。它的错误与 AIC 相反：样本少时它漏掉真实的边，对较弱的 B→C，它需要大约 2,000 个样本。",
        )}
      </p>
    </div>
  );
}

/** Learning a network's structure by scoring every graph. */
export function StructureLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-structure-lab>
      <h3 className="font-medium">{t("Learning the structure: scoring every graph", "学习结构：给每个图评分")}</h3>
      <p className="text-sm">
        {t(
          "The lab above learns the CPTs of a network whose arrows are given. Here the arrows are unknown too. With three binary variables there are 25 directed acyclic graphs, so each can be scored on the data. The log-likelihood LL(G) = Σ N_jk ln(N_jk/N_j) sums, over each variable and each configuration j of its parents, the counts N_jk of each value k, with the CPTs at their best fit k/n. More edges mean more parameters, 2^|parents| per variable, and never a worse fit, so a score must charge for them: AIC subtracts 1 per parameter and BIC subtracts (ln N)/2 per parameter. Some graphs cannot be told apart by any data: A→B→C, A←B←C and A←B→C all say that A and C are independent given B. Graphs with the same skeleton and the same v-structures (two arrows into a node from parents that are not joined) are Markov equivalent, and every score gives them the same value; A→C←B is alone in its class. So a score can find the class, never the direction of every arrow.",
          "上面的实验在箭头已知时学习网络的 CPT。这里箭头也是未知的。三个二值变量上有 25 个有向无环图，所以可以在数据上给每一个评分。对数似然 LL(G) = Σ N_jk ln(N_jk/N_j) 对每个变量、其父节点的每种取值 j，把每个值 k 的计数 N_jk 加起来，CPT 取最佳拟合 k/n。边越多，参数越多，每个变量 2^|父节点| 个，而拟合从不变差，所以评分必须为它们收费：AIC 每个参数减 1，BIC 每个参数减 (ln N)/2。有些图任何数据都分不开：A→B→C、A←B←C 和 A←B→C 都说给定 B 时 A 与 C 独立。骨架和 v-结构（从两个互不相连的父节点指向同一节点的两个箭头）都相同的图是马尔可夫等价（Markov equivalent）的，每种评分都给它们相同的值；A→C←B 在它的类里独一无二。所以评分能找到类，但不能确定每个箭头的方向。",
        )}
      </p>
      <StructureExplorer />
      <Predict
        question={{
          en: "Data come from the chain A → B → C. As the number of cases grows from 20 to 5,000, which score ends up picking the chain's equivalence class in every one of 20 samples?",
          zh: "数据来自链 A → B → C。随着样本数从 20 增长到 5,000，哪种评分最终在全部 20 份样本中都选中这条链的等价类？",
        }}
        options={[
          { en: "The log-likelihood: with enough data the best fit is the true graph", zh: "对数似然：数据够多时，拟合最好的就是真实的图" },
          { en: "AIC: a penalty of 1 per parameter", zh: "AIC：每个参数惩罚 1" },
          { en: "BIC: a penalty of (ln N)/2 per parameter", zh: "BIC：每个参数惩罚 (ln N)/2" },
          { en: "None: the three orientations of the chain cannot be told apart", zh: "都不能：这条链的三种方向分不开" },
        ]}
        answer={2}
        explanation={{
          en: "BIC gets 6, 18 and 19 of 20 at 20, 50 and 100 cases and all 20 from 200 cases on. The log-likelihood gets 0 at every size: a graph with all three edges always fits at least as well. AIC gets between 15 and 19 at every size from 50 on and still adds the A–C edge in 4 samples at 5,000 cases, because its penalty does not grow with the data. The orientations cannot be told apart, but they are one equivalence class, and that is what a score is asked to find.",
          zh: "BIC 在 20、50 和 100 个样本时分别选对 6、18 和 19 份，从 200 个样本起全部 20 份都对。对数似然在每个样本数下都是 0：三条边都有的图总是拟合得至少一样好。AIC 从 50 个样本起每个样本数都在 15 到 19 份之间，到 5,000 个样本时仍有 4 份多加了 A–C 边，因为它的惩罚不随数据增长。这些方向确实分不开，但它们是同一个等价类，评分要找的正是这个类。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <StructureTable />}
    </div>
  );
}
