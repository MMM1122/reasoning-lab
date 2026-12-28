"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { Slider } from "@/components/simulation/StatePanel";
import { selectClass } from "@/components/simulation/Controls";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { BN_PRESETS } from "@/data/presets/bayes";
import { enumerationAsk } from "@/lib/algorithms/bayes";
import { allEntries, derivativeAt, entryLabel, posteriorAt, sensitivity, sensitivityRows, withEntry } from "@/lib/algorithms/cptSensitivity";

export const SENS_PRESETS = ["burglary", "medical", "credit"] as const;
const f3 = (x: number) => x.toFixed(3);
const f4 = (x: number) => x.toFixed(4);
const preset = (id: string) => BN_PRESETS.find((p) => p.id === id)!;

/** The five entries with the largest |derivative| per network: [network, entry label, θ, derivative (3 decimals), posterior at θ − 0.01, at θ + 0.01 (4 decimals)]; recomputed by a unit test. */
export const SENS_RECORDED: [string, string, number, number, number, number][] = [
  ["burglary", "P(Burglary)", 0.001, 203.622, 0, 0.8152],
  ["burglary", "P(Alarm | ¬Burglary, ¬Earthquake)", 0.001, -85.576, 0.4066, 0.0708],
  ["burglary", "P(Earthquake)", 0.002, -24.779, 0.3442, 0.1518],
  ["burglary", "P(MaryCalls | ¬Alarm)", 0.01, -6.799, 0.3736, 0.2293],
  ["burglary", "P(JohnCalls | ¬Alarm)", 0.05, -1.36, 0.2985, 0.2712],
  ["medical", "P(Disease)", 0.01, 13.149, 0, 0.2687],
  ["medical", "P(Test1 | ¬Disease)", 0.05, -2.604, 0.1852, 0.1316],
  ["medical", "P(Test1 | Disease)", 0.9, 0.145, 0.1524, 0.1553],
  ["medical", "P(Test2 | ¬Disease)", 0.05, 0, 0.1538, 0.1538],
  ["medical", "P(Test2 | Disease)", 0.9, 0, 0.1538, 0.1538],
  ["credit", "P(RiskAlert | ¬Default)", 0.08, -3.033, 0.6179, 0.5571],
  ["credit", "P(Default | IncomeStable, ¬DebtBurden)", 0.03, 1.161, 0.5741, 0.5973],
  ["credit", "P(Default | IncomeStable, DebtBurden)", 0.15, 0.489, 0.581, 0.5908],
  ["credit", "P(IncomeStable | Economy)", 0.85, -0.395, 0.5899, 0.582],
  ["credit", "P(RiskAlert | Default)", 0.75, 0.323, 0.5827, 0.5891],
];

/** Vary one CPT entry and watch the posterior trace a ratio of two linear functions. */
export function CptSensExplorer({ initialPreset = "burglary", initialEntry = 4 }: { initialPreset?: string; initialEntry?: number }) {
  const { t } = useT();
  const [id, setId] = useState(initialPreset);
  const p = preset(id);
  const entries = useMemo(() => allEntries(p.net), [p]);
  const [entryIdx, setEntryIdx] = useState(Math.min(initialEntry, entries.length - 1));
  const entry = entries[Math.min(entryIdx, entries.length - 1)];
  const base = p.net.nodes.find((n) => n.id === entry.node)!.cpt[entry.config];
  const [theta, setTheta] = useState<number | null>(null);
  const th = theta ?? base;
  const s = useMemo(() => sensitivity(p.net, p.query, p.evidence, entry), [p, entry]);
  const post = posteriorAt(s, th);
  const exact = enumerationAsk(withEntry(p.net, entry, th), p.query, p.evidence).posterior;
  const der = derivativeAt(s, th);
  const label = entryLabel(p.net, entry);
  const ev = Object.entries(p.evidence).map(([k, v]) => (v ? k : `¬${k}`)).join(", ");
  const data = useMemo(() => Array.from({ length: 201 }, (_, i) => ({ theta: i / 200, post: Math.round(posteriorAt(s, i / 200) * 10000) / 10000 })), [s]);
  const f = (x: number) => (Math.abs(x) < 5e-7 ? "0" : x.toPrecision(4));
  return (
    <div className="space-y-2 border border-line p-3" data-cptsens={`${id}|${label}|${th.toFixed(3)}|${f4(post)}|${f3(der)}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("network", "网络")}</span>
          <select
            className={selectClass}
            value={id}
            onChange={(e) => {
              setId(e.target.value);
              setEntryIdx(0);
              setTheta(null);
            }}
          >
            {SENS_PRESETS.map((k) => (
              <option key={k} value={k}>
                {t(preset(k).title.en, preset(k).title.zh)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("CPT entry θ", "条件概率表项 θ")}</span>
          <select
            className={selectClass}
            value={entryIdx}
            onChange={(e) => {
              setEntryIdx(Number(e.target.value));
              setTheta(null);
            }}
          >
            {entries.map((e, i) => (
              <option key={i} value={i}>
                {entryLabel(p.net, e)}
              </option>
            ))}
          </select>
        </label>
        <div className="w-48">
          <Slider label={t("value of θ", "θ 的值")} value={th} min={0} max={1} step={0.001} onChange={(v) => setTheta(Math.round(v * 1000) / 1000)} format={f3} />
        </div>
      </div>
      <p className="font-mono text-xs">
        {t("query", "查询")}: P({p.query} | {ev}) · θ = {label} {t(`(network value ${base})`, `（网络中的值 ${base}）`)}
      </p>
      <p className="font-mono text-xs">
        P({p.query} | {ev}) = (αθ + β) / (γθ + δ) = ({f(s.alpha)}·θ + {f(s.beta)}) / ({f(s.gamma)}·θ + {f(s.delta)})
      </p>
      <table className="font-mono text-xs">
        <tbody>
          <tr>
            <td className="pr-4 text-muted">{t(`posterior at θ = ${f3(th)}, from the formula`, `θ = ${f3(th)} 时的后验（由公式）`)}</td>
            <td>{f4(post)}</td>
          </tr>
          <tr className="border-t border-line">
            <td className="pr-4 text-muted">{t("the same, by enumeration", "同一值（由枚举）")}</td>
            <td>{f4(exact)}</td>
          </tr>
          <tr className="border-t border-line">
            <td className="pr-4 text-muted">{t("slope d posterior / dθ", "斜率 d后验/dθ")}</td>
            <td className={Math.abs(der) > 1 ? "text-warn" : ""}>{f3(der)}</td>
          </tr>
          <tr className="border-t border-line">
            <td className="pr-4 text-muted">{t("range as θ goes from 0 to 1", "θ 从 0 变到 1 时的范围")}</td>
            <td>
              {f4(posteriorAt(s, 0))} → {f4(posteriorAt(s, 1))}
            </td>
          </tr>
        </tbody>
      </table>
      <figure className="space-y-1">
        <figcaption className="font-mono text-[11px] text-muted">{t("the posterior as θ varies; the dot is the current value", "后验随 θ 变化；圆点是当前值")}</figcaption>
        <div className="h-48 border border-line bg-surface/50 p-2">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Posterior against one CPT entry", "后验随一个条件概率表项变化")} desc={t(`The posterior P(${p.query} | evidence) for every value of ${label} from 0 to 1, with the current value marked.` + CHART_KEYS.en, `${label} 从 0 到 1 的每个值下的后验 P(${p.query} | 证据)，并标出当前值。` + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
              <XAxis dataKey="theta" type="number" domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} stroke="var(--muted)" fontSize={11} label={{ value: "θ", position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
              <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} stroke="var(--muted)" fontSize={11} />
              <Tooltip {...tooltipStyle} />
              <Line type="monotone" dataKey="post" name={t("posterior", "后验")} stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
              <ReferenceDot x={th} y={post} r={5} fill="var(--current)" stroke="var(--surface)" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </figure>
      <p className="text-sm">
        {Math.abs(s.alpha) < 1e-15 && Math.abs(s.gamma) < 1e-15
          ? t(
              `This entry has no effect at all: ${entry.node} is not observed and has no observed descendant, so summing it out removes θ from both P(query, evidence) and P(evidence).`,
              `这一项完全没有影响：${entry.node} 没有被观察，也没有被观察的后代，所以把它求和消去后，θ 从 P(查询, 证据) 和 P(证据) 中都消失了。`,
            )
          : t(
              `Every term of the joint contains θ, 1 − θ, or neither, once, so both P(query, evidence) and P(evidence) are straight lines in θ, and the posterior is their ratio: a curve that only rises or only falls. Its slope here is ${f3(der)}, so a change of 0.01 in θ moves the posterior by about ${f3(Math.abs(der) * 0.01)}${Math.abs(der) * 0.01 > 0.05 ? ", far from a small change: the linear estimate is poor and the curve bends sharply here" : ""}.`,
              `联合分布的每一项都恰好含 θ、1 − θ 或都不含一次，所以 P(查询, 证据) 和 P(证据) 都是 θ 的直线，后验是它们的比：一条只升或只降的曲线。这里的斜率是 ${f3(der)}，所以 θ 变化 0.01 会让后验变化约 ${f3(Math.abs(der) * 0.01)}${Math.abs(der) * 0.01 > 0.05 ? "，这绝不是小变化：线性估计很差，曲线在这里弯得很急" : ""}。`,
            )}
      </p>
    </div>
  );
}

/** The most influential entries of each network. */
export function CptSensTable() {
  const { t } = useT();
  const fa = SENS_RECORDED.find((r) => r[1] === "P(Alarm | ¬Burglary, ¬Earthquake)")!;
  const reliability = useMemo(() => {
    const p = preset("burglary");
    return sensitivityRows(p.net, p.query, p.evidence).find((r) => entryLabel(p.net, r.entry) === "P(Alarm | Burglary, ¬Earthquake)")!;
  }, []);
  return (
    <div className="space-y-2" data-cptsens-table={SENS_RECORDED.map((r) => `${r[0]}:${r[1]}:${f3(r[3])}`).join(";")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-28 pr-3 font-normal">{t("network", "网络")}</th>
              <th className="min-w-44 pr-3 font-normal">{t("entry θ", "表项 θ")}</th>
              <th className="pr-3 font-normal">θ</th>
              <th className="pr-3 font-normal">{t("slope", "斜率")}</th>
              <th className="min-w-24 pr-3 font-normal">{t("posterior at θ − 0.01", "θ − 0.01 时的后验")}</th>
              <th className="min-w-24 font-normal">{t("posterior at θ + 0.01", "θ + 0.01 时的后验")}</th>
            </tr>
          </thead>
          <tbody>
            {SENS_RECORDED.map((r) => (
              <tr key={`${r[0]}${r[1]}`} className="border-t border-line">
                <td className="pr-3">{r[1] === SENS_RECORDED.find((x) => x[0] === r[0])![1] ? t(preset(r[0]).title.en, preset(r[0]).title.zh) : ""}</td>
                <td className="pr-3">{r[1]}</td>
                <td className="pr-3">{r[2]}</td>
                <td className={`pr-3 ${Math.abs(r[3]) > 1 ? "text-warn" : ""}`}>{f3(r[3])}</td>
                <td className="pr-3">{f4(r[4])}</td>
                <td>{f4(r[5])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("the five entries with the largest slope in each network, for its usual query and evidence; θ − 0.01 is clamped at 0", "每个网络在其常用查询和证据下斜率最大的五个表项；θ − 0.01 在 0 处截断")}</p>
      <p className="text-sm">
        {t(
          `The entries that matter most are small probabilities: priors of rare causes and false-positive rates. In the burglary network, raising the false-alarm rate P(Alarm | ¬Burglary, ¬Earthquake) from ${fa[2]} to ${fa[2] + 0.01} drops P(Burglary | both call) from 0.284 to ${f3(fa[5])}, while the same change to the alarm's reliability P(Alarm | Burglary, ¬Earthquake) only moves it to ${f3(reliability.up)}: when burglaries are rare, almost every alarm that is not a burglary comes from the false-alarm term. Entries of variables that are neither observed nor above an observed variable have slope 0, like Test2's when only Test1 is observed. So the numbers worth checking hardest before trusting a network are the small ones, which are also the hardest to estimate from data.`,
          `最重要的表项是小概率：罕见原因的先验和假阳性率。在盗窃网络中，把误报率 P(Alarm | ¬Burglary, ¬Earthquake) 从 ${fa[2]} 提高到 ${fa[2] + 0.01}，会让 P(Burglary | 两人都打电话) 从 0.284 降到 ${f3(fa[5])}，而对警报可靠性 P(Alarm | Burglary, ¬Earthquake) 做同样的改动只把它变到 ${f3(reliability.up)}：盗窃罕见时，几乎所有不是盗窃的警报都来自误报项。既未被观察、也不在被观察变量之上的变量，其表项斜率为 0，比如只观察 Test1 时 Test2 的表项。所以在信任一个网络之前最值得仔细核查的是那些小数字，而它们也最难从数据中估计。`,
        )}
      </p>
    </div>
  );
}

/** Sensitivity of a posterior to one CPT entry. */
export function CptSensitivityLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const p = preset("burglary");
  const rows = useMemo(() => sensitivityRows(p.net, p.query, p.evidence), [p]);
  const fa = rows.find((r) => entryLabel(p.net, r.entry) === "P(Alarm | ¬Burglary, ¬Earthquake)")!;
  const rel = rows.find((r) => entryLabel(p.net, r.entry) === "P(Alarm | Burglary, ¬Earthquake)")!;
  return (
    <div className="space-y-3" data-cptsens-lab>
      <h3 className="font-medium">{t("How much does one number matter? Sensitivity to a CPT entry", "一个数字有多重要？对条件概率表项的敏感性（sensitivity analysis）")}</h3>
      <p className="text-sm">
        {t(
          "A network's conditional probabilities are often guesses or estimates from little data. Sensitivity analysis asks how a posterior changes when one entry θ changes while everything else stays fixed. The answer always has the same shape: the posterior is a ratio of two linear functions of θ, (αθ + β)/(γθ + δ), because θ appears at most once, as θ or 1 − θ, in every term of the joint distribution. Two exact inferences, at θ = 0 and θ = 1, give the four coefficients, and from them the whole curve and its slope.",
          "网络的条件概率常常是猜测，或是用很少的数据得到的估计。敏感性分析问：当一个表项 θ 改变而其他一切不变时，后验如何变化。答案总是同一种形状：后验是 θ 的两个线性函数之比 (αθ + β)/(γθ + δ)，因为 θ 在联合分布的每一项中最多出现一次，形式为 θ 或 1 − θ。在 θ = 0 和 θ = 1 各做一次精确推理，就得到四个系数，进而得到整条曲线和它的斜率。",
        )}
      </p>
      <CptSensExplorer />
      <Predict
        question={{
          en: "Burglary network, both neighbours call: P(Burglary | both call) = 0.284. Which change moves it more: the alarm's reliability P(Alarm | Burglary, ¬Earthquake) from 0.94 to 0.95, or its false-alarm rate P(Alarm | ¬Burglary, ¬Earthquake) from 0.001 to 0.011?",
          zh: "盗窃网络，两个邻居都打电话：P(Burglary | 两人都打电话) = 0.284。哪个改动让它变化更大：警报可靠性 P(Alarm | Burglary, ¬Earthquake) 从 0.94 变到 0.95，还是误报率 P(Alarm | ¬Burglary, ¬Earthquake) 从 0.001 变到 0.011？",
        }}
        options={[
          { en: "The reliability: it is the alarm's main job", zh: "可靠性：那是警报的主要功能" },
          { en: "The false-alarm rate", zh: "误报率" },
          { en: "About the same: both change by 0.01", zh: "差不多：两者都变化 0.01" },
        ]}
        answer={Math.abs(fa.up - fa.posterior) > Math.abs(rel.up - rel.posterior) ? 1 : 0}
        explanation={{
          en: `The false-alarm rate, by far: the posterior falls to ${f3(fa.up)}, while the reliability change only lifts it to ${f3(rel.up)}. Burglaries have prior 0.001, so false alarms (0.999 × 0.001 when there is no earthquake) are about as common as true ones; multiplying the false-alarm rate by 11 makes them dominate. The reliability changes by 0.01 out of 0.94, barely 1%.`,
          zh: `误报率，影响大得多：后验降到 ${f3(fa.up)}，而可靠性的改动只把它升到 ${f3(rel.up)}。盗窃的先验是 0.001，所以误报（没有地震时为 0.999 × 0.001）和真警报差不多一样常见；把误报率乘以 11 就让误报占了主导。可靠性只在 0.94 上变了 0.01，不到 1%。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <CptSensTable />}
    </div>
  );
}
