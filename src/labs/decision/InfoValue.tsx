"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { DECISION_PRESETS, evsiCurve, evsiThreshold, sampleInformation, type SampleInfo } from "@/lib/algorithms/decision";

export type TwoStateId = "information" | "medical";
export const TWO_STATE: Record<TwoStateId, { name: [string, string]; actions: [string, string][]; states: [string, string][]; test: [string, string] }> = {
  information: {
    name: ["Whether to collect more information", "是否收集更多信息"],
    actions: [
      ["Launch now", "立即发布"],
      ["Cancel", "取消"],
    ],
    states: [
      ["Market likes it", "市场喜欢"],
      ["Market rejects it", "市场拒绝"],
    ],
    test: ["a market survey", "一次市场调查"],
  },
  medical: {
    name: ["Medical testing / treatment", "医学检测/治疗"],
    actions: [
      ["Treat", "治疗"],
      ["Don't treat", "不治疗"],
    ],
    states: [
      ["Disease", "患病"],
      ["Healthy", "健康"],
    ],
    test: ["a diagnostic test", "一次诊断检测"],
  },
};

const f2 = (x: number) => x.toFixed(2);
/** 0: more than 70% of EVPI, 1: between 30% and 70%, 2: less than 30% */
export const shareKind = (s: SampleInfo) => (s.evsi > 0.7 * s.evpi ? 0 : s.evsi >= 0.3 * s.evpi ? 1 : 2);

/** The value of an imperfect test, next to the value of perfect information. */
export function InfoValue() {
  const { t } = useT();
  const [id, setId] = useState<TwoStateId>("information");
  const [sens, setSens] = useState(0.8);
  const [spec, setSpec] = useState(0.8);
  const [revealed, setRevealed] = useState(false);
  const fixed = useMemo(() => sampleInformation(DECISION_PRESETS.information, 0.8, 0.8), []);
  return (
    <div className="space-y-3 border-t border-line pt-4" data-decision-evsi={id}>
      <h3 className="font-medium">{t("What is an imperfect test worth?", "一次不完美的检测值多少？")}</h3>
      <p className="text-sm">
        {t(
          "EVPI prices a perfect forecast. Real tests make mistakes: sensitivity is the chance the test says \"positive\" when the first state is true, and specificity the chance it says \"negative\" when the second is. The expected value of sample information (EVSI) is what the test adds when you choose after seeing its result: for each result, update P(state) with Bayes' rule, take the best action, and weight by how likely that result is; then subtract the best you can do without the test. Values are in money (risk-neutral).",
          "EVPI 给完美预测定价。真实的检测会出错：灵敏度（sensitivity）是第一个状态为真时检测报告“阳性”的概率，特异度（specificity）是第二个状态为真时报告“阴性”的概率。样本信息期望值（EVSI）是在看到检测结果后再选择时检测带来的增益：对每种结果用贝叶斯法则更新 P(状态)，选最优动作，再按该结果出现的概率加权；然后减去不做检测时能达到的最好值。数值以金额计（风险中性）。",
        )}
      </p>
      <Predict
        question={{ en: `In "Whether to collect more information", a survey is right 80% of the time either way. What share of EVPI (${f2(fixed.evpi)}) is it worth?`, zh: `在“是否收集更多信息”中，一次调查无论哪种情况都有 80% 的概率说对。它值 EVPI（${f2(fixed.evpi)}）的多少？` }}
        options={[
          { en: "More than 70%: it is right most of the time", zh: "超过 70%：它大多数时候都对" },
          { en: "Between 30% and 70%", zh: "30% 到 70% 之间" },
          { en: "Less than 30%", zh: "不到 30%" },
        ]}
        answer={shareKind(fixed)}
        explanation={{
          en: `EVSI = ${f2(fixed.evsi)}, ${Math.round((100 * fixed.evsi) / fixed.evpi)}% of EVPI. After a positive survey you launch, worth ${f2(fixed.branches[0].value)}; after a negative one you cancel, worth ${f2(fixed.branches[1].value)}; each result comes half the time, so with the survey you expect ${f2(fixed.withTest)}, against ${f2(fixed.withoutInfo)} for launching blind. Being right 80% of the time does not make a test worth 80% of a perfect one.`,
          zh: `EVSI = ${f2(fixed.evsi)}，是 EVPI 的 ${Math.round((100 * fixed.evsi) / fixed.evpi)}%。调查结果为阳性时发布，值 ${f2(fixed.branches[0].value)}；为阴性时取消，值 ${f2(fixed.branches[1].value)}；两种结果各占一半，所以有调查时期望值为 ${f2(fixed.withTest)}，而不做调查直接发布为 ${f2(fixed.withoutInfo)}。80% 的时候说对，并不意味着检测值完美信息的 80%。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <label className="flex min-w-0 max-w-full items-center gap-2 text-sm">
              {t("Problem", "问题")}
              <select className={`${selectClass} max-w-full`} value={id} onChange={(e) => setId(e.target.value as TwoStateId)}>
                {(Object.keys(TWO_STATE) as TwoStateId[]).map((k) => (
                  <option key={k} value={k}>
                    {t(TWO_STATE[k].name[0], TWO_STATE[k].name[1])}
                  </option>
                ))}
              </select>
            </label>
            <div className="w-44">
              <Slider label={t("sensitivity", "灵敏度")} value={sens} min={0.5} max={1} step={0.01} onChange={setSens} format={f2} />
            </div>
            <div className="w-44">
              <Slider label={t("specificity", "特异度")} value={spec} min={0.5} max={1} step={0.01} onChange={setSpec} format={f2} />
            </div>
          </div>
          <InfoValueView id={id} info={sampleInformation(DECISION_PRESETS[id], sens, spec)} />
          <EvsiChart id={id} />
        </>
      )}
    </div>
  );
}

export function InfoValueView({ id, info }: { id: TwoStateId; info: SampleInfo }) {
  const { t } = useT();
  const d = TWO_STATE[id];
  const nm = (x: [string, string]) => t(x[0], `${x[1]}（${x[0]}）`);
  const changes = info.branches[0].best !== info.branches[1].best;
  return (
    <div className="space-y-2">
      <div className="max-w-full overflow-x-auto">
        <table className="w-full max-w-xl border border-line font-mono text-[11.5px]" data-decision-evsi-table={info.branches.map((b) => `${b.signal}:${f2(b.p)}|${f2(b.posterior)}|${b.best}|${f2(b.value)}`).join(";")}>
          <thead className="bg-surface text-muted">
            <tr>
              <th className="px-2 py-1 text-left font-normal">{t("result", "结果")}</th>
              <th className="px-2 py-1 text-right font-normal">P({t("result", "结果")})</th>
              <th className="px-2 py-1 text-right font-normal">P({nm(d.states[0])} | {t("result", "结果")})</th>
              <th className="px-2 py-1 text-left font-normal">{t("best action", "最优动作")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("expected value", "期望值")}</th>
            </tr>
          </thead>
          <tbody>
            {info.branches.map((b) => (
              <tr key={b.signal} className="border-t border-line">
                <td className="px-2 py-0.5 font-sans">{b.signal === "positive" ? t("positive", "阳性") : t("negative", "阴性")}</td>
                <td className="px-2 py-0.5 text-right">{f2(b.p)}</td>
                <td className="px-2 py-0.5 text-right">{b.posterior.toFixed(3)}</td>
                <td className="px-2 py-0.5 font-sans">{nm(d.actions[b.best])}</td>
                <td className="px-2 py-0.5 text-right">{f2(b.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm" data-decision-evsi-sum={`${f2(info.withTest)}|${f2(info.withoutInfo)}|${f2(info.evsi)}|${f2(info.evpi)}`}>
        {t(
          `With ${d.test[0]}: ${f2(info.withTest)}. Without it: ${f2(info.withoutInfo)}. EVSI = ${f2(info.evsi)}, against EVPI = ${f2(info.evpi)}. ${changes ? "The two results lead to different actions, which is where the value comes from." : "Both results lead to the same action, so the test cannot change what you do and is worth nothing, however informative it sounds."}`,
          `有${d.test[1]}：${f2(info.withTest)}。没有：${f2(info.withoutInfo)}。EVSI = ${f2(info.evsi)}，EVPI = ${f2(info.evpi)}。${changes ? "两种结果导向不同的动作，价值正来自这里。" : "两种结果导向同一个动作，所以检测改变不了你的做法，无论听起来多有信息量，它都一文不值。"}`,
        )}
      </p>
    </div>
  );
}

export function EvsiChart({ id }: { id: TwoStateId }) {
  const { t } = useT();
  const data = useMemo(() => evsiCurve(DECISION_PRESETS[id]), [id]);
  const th = useMemo(() => evsiThreshold(DECISION_PRESETS[id]), [id]);
  return (
    <div className="space-y-1">
      <div className="h-56 border border-line bg-surface/50 p-2" data-decision-evsi-curve={th === null ? "never" : th.toFixed(3)}>
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("Value of the test against its accuracy", "检测价值与准确度")} desc={t("EVSI for a test that is equally accurate both ways, as its accuracy runs from 0.5 to 1, with EVPI as a flat line." + CHART_KEYS.en, "两种情况下准确度相同的检测的 EVSI，准确度从 0.5 到 1，EVPI 为一条水平线。" + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="accuracy" type="number" domain={[0.5, 1]} ticks={[0.5, 0.6, 0.7, 0.8, 0.9, 1]} stroke="var(--muted)" fontSize={11} label={{ value: t("accuracy, both ways", "准确度（两种情况相同）"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} formatter={(v) => (typeof v === "number" ? v.toFixed(2) : String(v))} />
            <Legend wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
            <Line type="linear" dataKey="evsi" name="EVSI" stroke="var(--series-1)" strokeWidth={2} dot={false} />
            <Line type="linear" dataKey="evpi" name="EVPI" stroke="var(--series-2)" strokeWidth={2} strokeDasharray="5 4" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm text-muted">
        {th === null
          ? t("No test, however accurate, changes the decision here, so EVSI stays at 0.", "这里无论多准确的检测都改变不了决策，所以 EVSI 一直为 0。")
          : t(
              `EVSI is exactly 0 until the accuracy passes ${th.toFixed(3)}: below that, neither result is strong enough to change the action, so the test is worth nothing. Above it EVSI rises to EVPI at accuracy 1, and it never exceeds EVPI.`,
              `准确度超过 ${th.toFixed(3)} 之前 EVSI 恰好为 0：低于这个值时，两种结果都不足以改变动作，检测一文不值。超过之后 EVSI 上升，在准确度为 1 时达到 EVPI，并且永远不超过 EVPI。`,
            )}
      </p>
    </div>
  );
}
