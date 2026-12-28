"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { buttonClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { driftCurve, filter, machineHMM, MACHINE_SEQUENCE, stationary, type FilterStep, type HMM } from "@/lib/algorithms/hmm";

const f3 = (x: number) => x.toFixed(3);
type Obs = number | null;

function useNames() {
  const { t } = useT();
  return {
    state: (i: number) => (i === 0 ? t("Working", "正常（Working）") : t("Faulty", "故障（Faulty）")),
    obs: (o: Obs) => (o === null ? t("no check", "未检查") : o === 0 ? t("pass", "通过") : t("fail", "未通过")),
  };
}

/** The arithmetic of one filtering step, and every hour's belief in a table. */
export function HmmStepView({ h, steps, hour }: { h: HMM; steps: FilterStep[]; hour: number }) {
  const { t } = useT();
  const nm = useNames();
  const s = steps[hour - 1];
  const prev = hour === 1 ? h.prior : steps[hour - 2].belief;
  return (
    <div className="space-y-3">
      <div className="space-y-1 border border-line bg-bg/60 px-3 py-2 font-mono text-[12px]" data-hmm-step={`${hour}|${f3(s.predicted[1])}|${f3(s.norm)}|${f3(s.belief[1])}`}>
        <div className="text-muted">{t(`Hour ${hour}: the check says ${nm.obs(s.obs)}`, `第 ${hour} 小时：检查结果为${nm.obs(s.obs)}`)}</div>
        <div>
          1. {t("predict", "预测")}: P({nm.state(1)}) = {f3(prev[0])} × {f3(h.trans[0][1])} + {f3(prev[1])} × {f3(h.trans[1][1])} = {f3(s.predicted[1])}
        </div>
        {s.obs === null ? (
          <div>2. {t("nothing observed, so the belief is the prediction", "没有观测，所以信念就是预测")}: P({nm.state(1)}) = {f3(s.belief[1])}</div>
        ) : (
          <>
            <div>
              2. {t("weight by the check", "按检查结果加权")}: {nm.state(0)} {f3(s.predicted[0])} × {f3(h.emit[0][s.obs])} = {f3(s.weighted[0])}; {nm.state(1)} {f3(s.predicted[1])} × {f3(h.emit[1][s.obs])} = {f3(s.weighted[1])}
            </div>
            <div>
              3. {t("normalise", "归一化")}: P({nm.state(1)}) = {f3(s.weighted[1])} / ({f3(s.weighted[0])} + {f3(s.weighted[1])}) = {f3(s.belief[1])}
            </div>
          </>
        )}
      </div>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap border border-line font-mono text-[11.5px]" data-hmm-beliefs={steps.map((x) => f3(x.belief[1])).join("|")}>
          <thead className="bg-surface text-muted">
            <tr>
              <th className="px-2 py-1 font-normal">{t("hour", "小时")}</th>
              <th className="px-2 py-1 font-normal">{t("check", "检查")}</th>
              <th className="px-2 py-1 font-normal">{t("predicted", "预测")} P({nm.state(1)})</th>
              <th className="px-2 py-1 font-normal">{t("after the check", "检查后")} P({nm.state(1)})</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-line">
              <td className="px-2 py-0.5 text-center">0</td>
              <td className="px-2 py-0.5 text-center text-muted">{t("start", "开始")}</td>
              <td className="px-2 py-0.5 text-center text-muted">–</td>
              <td className="px-2 py-0.5 text-center">{f3(h.prior[1])}</td>
            </tr>
            {steps.map((x) => (
              <tr key={x.t} className={`border-t border-line ${x.t === hour ? "bg-accent/10" : ""}`}>
                <td className="px-2 py-0.5 text-center">{x.t}</td>
                <td className={`px-2 py-0.5 text-center ${x.obs === 1 ? "text-[var(--error)]" : ""}`}>{nm.obs(x.obs)}</td>
                <td className="px-2 py-0.5 text-center">{f3(x.predicted[1])}</td>
                <td className="px-2 py-0.5 text-center">{f3(x.belief[1])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** P(Faulty) with no observations against filtering on the sequence, with the stationary value as a line. */
export function HmmDriftChart({ h, seq }: { h: HMM; seq: Obs[] }) {
  const { t } = useT();
  const data = useMemo(() => driftCurve(h, seq, 20), [h, seq]);
  const pi = stationary(h)[1];
  const within = data.findIndex((p) => Math.abs(p.none - pi) < 0.01);
  const rate = h.trans[0][0] + h.trans[1][1] - 1;
  return (
    <div className="space-y-1">
      <div className="h-56 border border-line bg-surface/50 p-2" data-hmm-drift={`${f3(pi)}|${within}`}>
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("Belief that the machine is faulty, hour by hour", "机器故障的信念，逐小时")} desc={t("P(Faulty) over 20 hours with no checks at all, and filtering on the sequence of checks, with the stationary value as a dashed line." + CHART_KEYS.en, "20 小时内完全不检查时的 P(故障)，以及按检查序列滤波的结果；虚线为平稳值。" + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="t" type="number" domain={[0, 20]} ticks={[0, 5, 10, 15, 20]} stroke="var(--muted)" fontSize={11} label={{ value: t("hour", "小时"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[0, 1]} stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} formatter={(v) => (typeof v === "number" ? v.toFixed(3) : String(v))} />
            <Legend wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
            <ReferenceLine y={pi} stroke="var(--muted)" strokeDasharray="3 3" />
            <Line type="linear" dataKey="none" name={t("no checks", "不检查")} stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line type="linear" dataKey="filtered" name={t("filtering on the checks", "按检查结果滤波")} stroke="var(--series-2)" strokeWidth={2} dot={{ r: 3 }} connectNulls={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm text-muted">
        {t(
          `With no checks, the belief only goes through the prediction step, and it drifts from ${f3(h.prior[1])} to the chain's stationary value, ${f3(pi)} (dashed), whatever it started at: the gap shrinks by a factor of ${rate.toFixed(2)} each hour (the two staying probabilities minus 1), so it is within 0.01 by hour ${within}. The machine's history is forgotten. Checks pull the belief away from that value, and between checks it drifts back.`,
          `不检查时，信念只经过预测这一步，从 ${f3(h.prior[1])} 漂向链的平稳值 ${f3(pi)}（虚线），与起点无关：差距每小时缩小为原来的 ${rate.toFixed(2)} 倍（两个保持概率之和减 1），到第 ${within} 小时已在 0.01 以内。机器的历史被遗忘了。检查把信念从这个值拉开，两次检查之间它又漂回去。`,
        )}
      </p>
    </div>
  );
}

export function HmmLab() {
  const { t } = useT();
  const nm = useNames();
  const [stayW, setStayW] = useState(0.9);
  const [stayF, setStayF] = useState(0.8);
  const [failW, setFailW] = useState(0.1);
  const [failF, setFailF] = useState(0.6);
  const [prior, setPrior] = useState(0.1);
  const [seq, setSeq] = useState<Obs[]>(MACHINE_SEQUENCE);
  const [hour, setHour] = useState(2);
  const [shownFilter, setShownFilter] = useState(false);
  const [shownDrift, setShownDrift] = useState(false);
  const h = useMemo(() => machineHMM(stayW, stayF, failW, failF, prior), [stayW, stayF, failW, failF, prior]);
  const steps = useMemo(() => filter(h, seq), [h, seq]);
  const base = useMemo(() => machineHMM(), []);
  const baseSecond = filter(base, MACHINE_SEQUENCE.slice(0, 2))[1].belief[1];
  const basePi = stationary(base)[1];
  const cur = Math.min(Math.max(1, hour), steps.length);
  const edit = (next: Obs[]) => {
    setSeq(next);
    setHour((x) => Math.min(Math.max(1, x), Math.max(1, next.length)));
  };
  return (
    <div className="space-y-4" data-hmm>
      <p className="text-sm">
        {t(
          "A hidden Markov model: a machine is either Working or Faulty, and that state is never seen directly. Each hour it may break down or be repaired (the transition model), and an hourly quality check passes or fails, more often failing when the machine is faulty (the observation model). Filtering keeps the belief P(state now | checks so far) up to date with two steps per hour: predict, by pushing the belief through the transition model, then weight each state by how likely it makes the check's result, and normalise.",
          "隐马尔可夫模型（hidden Markov model）：一台机器要么正常（Working）要么故障（Faulty），这个状态从来看不到。每小时它可能坏掉或被修好（转移模型），每小时一次的质检会通过或不通过，机器故障时更常不通过（观测模型）。滤波（filtering）每小时用两步更新信念 P(当前状态 | 迄今的检查)：先预测，把信念经过转移模型推进一步；再按每个状态下出现该检查结果的可能性加权，然后归一化。",
        )}
      </p>
      <div className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
        <Slider label={t("P(stays Working)", "P(保持正常)")} value={stayW} min={0.5} max={0.99} step={0.01} onChange={setStayW} format={(v) => v.toFixed(2)} />
        <Slider label={t("P(stays Faulty)", "P(保持故障)")} value={stayF} min={0.5} max={0.99} step={0.01} onChange={setStayF} format={(v) => v.toFixed(2)} />
        <Slider label={t("P(fail | Working)", "P(未通过 | 正常)")} value={failW} min={0.01} max={0.5} step={0.01} onChange={setFailW} format={(v) => v.toFixed(2)} />
        <Slider label={t("P(fail | Faulty)", "P(未通过 | 故障)")} value={failF} min={0.5} max={0.99} step={0.01} onChange={setFailF} format={(v) => v.toFixed(2)} />
        <Slider label={t("P(Faulty) at the start", "开始时 P(故障)")} value={prior} min={0.01} max={0.99} step={0.01} onChange={setPrior} format={(v) => v.toFixed(2)} />
      </div>
      <div className="space-y-2">
        <div className="text-sm">{t("Checks, hour by hour (click one to change it):", "逐小时的检查（点击可修改）：")}</div>
        <div className="flex flex-wrap gap-1" data-hmm-seq={seq.map((o) => (o === null ? "-" : o)).join("")}>
          {seq.map((o, i) => (
            <button
              key={i}
              className={`${buttonClass} min-w-[3.2rem] ${o === 1 ? "text-[var(--error)]" : o === null ? "text-muted" : ""}`}
              aria-label={t(`hour ${i + 1}: ${nm.obs(o)}`, `第 ${i + 1} 小时：${nm.obs(o)}`)}
              onClick={() => edit(seq.map((x, k) => (k === i ? (x === 0 ? 1 : x === 1 ? null : 0) : x)))}
            >
              {i + 1}·{nm.obs(o)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {([0, 1, null] as Obs[]).map((o) => (
            <button key={String(o)} className={buttonClass} disabled={seq.length >= 20} onClick={() => edit([...seq, o])}>
              {t(`add ${nm.obs(o)}`, `添加：${nm.obs(o)}`)}
            </button>
          ))}
          <button className={buttonClass} disabled={seq.length <= 1} onClick={() => edit(seq.slice(0, -1))}>
            {t("remove last", "删除最后一个")}
          </button>
          <button className={buttonClass} onClick={() => edit(MACHINE_SEQUENCE)}>
            {t("default sequence", "默认序列")}
          </button>
        </div>
      </div>
      <Predict
        question={{ en: "With the default settings, the machine starts with P(Faulty) = 0.1. The first check passes and the second fails. After the failed check, is P(Faulty) above one half?", zh: "在默认设置下，机器开始时 P(故障) = 0.1。第一次检查通过，第二次未通过。未通过之后，P(故障) 超过一半了吗？" }}
        options={[
          { en: "Yes, above one half", zh: "是，超过一半" },
          { en: "No, still below one half", zh: "否，仍低于一半" },
        ]}
        answer={baseSecond > 0.5 ? 0 : 1}
        explanation={{
          en: `Yes, ${f3(baseSecond)}. After the pass the belief is 0.083, and the prediction step raises it to 0.158 because working machines sometimes break. A failed check is six times as likely from a faulty machine (0.6 against 0.1), so Faulty gets weight 0.158 × 0.6 = 0.095 against Working's 0.842 × 0.1 = 0.084: one failure is enough to tip the balance, but only just.`,
          zh: `是，${f3(baseSecond)}。通过之后信念为 0.083，预测步骤把它升到 0.158，因为正常的机器有时会坏。故障机器检查不通过的可能性是正常机器的六倍（0.6 对 0.1），所以故障的权重为 0.158 × 0.6 = 0.095，正常为 0.842 × 0.1 = 0.084：一次不通过就足以使天平倾斜，但只是勉强。`,
        }}
        onReveal={() => setShownFilter(true)}
      />
      {shownFilter && steps.length > 0 && (
        <div className="space-y-2">
          <div className="max-w-sm">
            <Slider label={t("hour shown", "显示的小时")} value={cur} min={1} max={steps.length} onChange={setHour} />
          </div>
          <HmmStepView h={h} steps={steps} hour={cur} />
        </div>
      )}
      <Predict
        question={{ en: "With the default settings and no checks at all, where does P(Faulty) end up after many hours?", zh: "在默认设置下，如果完全不检查，许多小时后 P(故障) 最终会是多少？" }}
        options={[
          { en: "It stays at 0.1, the starting belief", zh: "保持在开始时的 0.1" },
          { en: "It settles at 1/3", zh: "稳定在 1/3" },
          { en: "It keeps rising towards 1", zh: "一直升向 1" },
        ]}
        answer={Math.abs(basePi - 1 / 3) < 1e-9 ? 1 : 0}
        explanation={{
          en: "It settles at 1/3. Each hour, 10% of working machines break and 20% of faulty ones are repaired; the belief stops changing when the flows balance, 0.1 × P(Working) = 0.2 × P(Faulty), which gives P(Faulty) = 0.1 / (0.1 + 0.2) = 1/3. It does not keep rising, because repairs flow the other way; and it does not stay at 0.1, because with no checks nothing holds the belief where it started.",
          zh: "稳定在 1/3。每小时 10% 的正常机器坏掉，20% 的故障机器被修好；当两股流量平衡时信念不再变化：0.1 × P(正常) = 0.2 × P(故障)，得 P(故障) = 0.1 / (0.1 + 0.2) = 1/3。它不会一直上升，因为修理的流量方向相反；也不会停在 0.1，因为没有检查，就没有什么能把信念留在起点。",
        }}
        onReveal={() => setShownDrift(true)}
      />
      {shownDrift && <HmmDriftChart h={h} seq={seq} />}
    </div>
  );
}
