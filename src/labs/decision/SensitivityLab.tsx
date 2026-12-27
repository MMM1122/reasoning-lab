"use client";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { best, OUTCOME_RANGE, PROB_RANGE, SENS_PRESETS, sensitivityRows, sensProblem, sweep, values, type InputRef, type SensPreset, type SensRow } from "@/lib/algorithms/oneWay";

const NAME_ZH: Record<string, string> = {
  Stocks: "股票",
  Bonds: "债券",
  Savings: "储蓄",
  Boom: "繁荣",
  Stable: "平稳",
  Recession: "衰退",
  "Ambitious project": "大胆的项目",
  "Incremental project": "稳妥的项目",
  Breakthrough: "突破",
  "Partial result": "部分结果",
  "Nothing works": "全都不成",
  Treat: "治疗",
  "Don't treat": "不治疗",
  Disease: "患病",
  Healthy: "健康",
};
const f2 = (x: number) => x.toFixed(2);
const fv = (ref: InputRef, x: number) => (ref.kind === "prob" ? x.toFixed(3) : x.toFixed(2));
const COLOURS = ["var(--series-1)", "var(--series-2)", "var(--series-3)"];

function useNames(id: SensPreset) {
  const { t } = useT();
  const p = sensProblem(id);
  const n = (s: string) => t(s, `${NAME_ZH[s] ?? s}（${s}）`);
  const input = (ref: InputRef) => (ref.kind === "prob" ? `P(${n(p.states[ref.state])})` : t(`${p.actions[ref.action]} if ${p.states[ref.state]}`, `${n(p.actions[ref.action])}，若${n(p.states[ref.state])}`));
  const preset = (k: SensPreset) => (k === "investment" ? t("investment under uncertainty", "不确定下的投资") : k === "research" ? t("choosing a research project", "选择研究项目") : t("medical treatment", "医疗决策"));
  // short labels for the tornado's axis, where a full bilingual name does not fit
  const z = (x: string) => NAME_ZH[x] ?? x;
  const short = (ref: InputRef) => (ref.kind === "prob" ? t(`P(${p.states[ref.state]})`, `P(${z(p.states[ref.state])})`) : t(`${p.actions[ref.action]} · ${p.states[ref.state]}`, `${z(p.actions[ref.action])} · ${z(p.states[ref.state])}`));
  return { n, input, short, preset, p };
}

const refKey = (r: InputRef) => (r.kind === "prob" ? `p${r.state}` : `o${r.action}${r.state}`);

/** Pick a decision and one input; sweep it and see where the best action changes, plus the tornado for all inputs. */
export function SensExplorer({ initial = "investment" }: { initial?: SensPreset }) {
  const { t } = useT();
  const [id, setId] = useState<SensPreset>(initial);
  const { n, input, short, preset, p } = useNames(id);
  const rows = useMemo(() => sensitivityRows(p), [p]);
  const [key, setKey] = useState(refKey(rows[0].ref));
  const row = rows.find((r) => refKey(r.ref) === key) ?? rows[0];
  const base = values(p);
  const b = best(base);
  const data = sweep(p, row.ref).map((s) => ({ v: Number(fv(row.ref, s.v)), ...Object.fromEntries(p.actions.map((a, k) => [a, Number(s.values[k].toFixed(3))])) }));
  const th = row.threshold;
  const inRange = th && th.value >= row.range[0] - 1e-9 && th.value <= row.range[1] + 1e-9;
  const tornado = rows.map((r) => ({ name: short(r.ref), range: [Number((Math.min(r.atLow, r.atHigh) - base[b]).toFixed(2)), Number((Math.max(r.atLow, r.atHigh) - base[b]).toFixed(2))] }));
  return (
    <div className="space-y-2 border border-line p-3 text-sm" data-sens={`${id}|${key}|${th ? fv(row.ref, th.value) : "-"}|${th ? p.actions[th.to] : "-"}|${f2(row.swing)}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("decision", "决策")}</span>
          <select
            className={selectClass}
            value={id}
            onChange={(e) => {
              const nid = e.target.value as SensPreset;
              setId(nid);
              setKey(refKey(sensitivityRows(sensProblem(nid))[0].ref));
            }}
          >
            {SENS_PRESETS.map((k) => (
              <option key={k} value={k}>
                {preset(k)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("input", "输入")}</span>
          <select className={selectClass} value={key} onChange={(e) => setKey(e.target.value)}>
            {rows.map((r) => (
              <option key={refKey(r.ref)} value={refKey(r.ref)}>
                {input(r.ref)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="font-mono text-xs">
        {t("expected values at the base case:", "基准情形下的期望值：")} {p.actions.map((a, k) => `${n(a)} ${f2(base[k])}`).join(", ")}
      </p>
      <p>
        {th
          ? t(
              `${p.actions[b]} stays best until ${input(row.ref)} reaches ${fv(row.ref, th.value)} (base ${fv(row.ref, row.base)}, ${fv(row.ref, Math.abs(th.value - row.base))} away), where ${p.actions[th.to]} takes over${inRange ? ", inside this input's range" : ", outside this input's range"}.`,
              `${n(p.actions[b])}一直最好，直到 ${input(row.ref)} 达到 ${fv(row.ref, th.value)}（基准 ${fv(row.ref, row.base)}，相差 ${fv(row.ref, Math.abs(th.value - row.base))}），此时${n(p.actions[th.to])}取而代之${inRange ? "，在这个输入的范围之内" : "，在这个输入的范围之外"}。`,
            )
          : t(`${p.actions[b]} stays best for every feasible value of ${input(row.ref)}.`, `对 ${input(row.ref)} 的每个可行取值，${n(p.actions[b])}都一直最好。`)}
      </p>
      <figure className="space-y-1">
        <figcaption className="font-mono text-[11px] text-muted">{t("expected value of each action across the input's range", "在输入的范围内每个动作的期望值")}</figcaption>
        <div className="h-52 border border-line bg-surface/50 p-2">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Expected value along one input", "沿一个输入的期望值")} desc={t(`Expected value of each action as ${input(row.ref)} moves across its range with every other input fixed; the dashed line marks the base value.` + CHART_KEYS.en, `${input(row.ref)} 在其范围内变化、其余输入固定时每个动作的期望值；虚线标出基准值。` + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
              <XAxis dataKey="v" type="number" domain={["dataMin", "dataMax"]} stroke="var(--muted)" fontSize={11} label={{ value: input(row.ref), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
              <YAxis stroke="var(--muted)" fontSize={11} />
              <Tooltip {...tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} itemSorter={null} />
              <ReferenceLine x={Number(fv(row.ref, row.base))} stroke="var(--muted)" strokeDasharray="3 3" />
              {inRange && th && <ReferenceLine x={Number(fv(row.ref, th.value))} stroke="var(--warning)" />}
              {p.actions.map((a, k) => (
                <Line key={a} type="linear" dataKey={a} name={n(a)} stroke={COLOURS[k]} strokeWidth={2} dot={false} isAnimationActive={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </figure>
      <figure className="space-y-1">
        <figcaption className="font-mono text-[11px] text-muted">{t(`tornado: change in the best expected value over each input's range (probabilities ±${PROB_RANGE}, outcomes ±${OUTCOME_RANGE})`, `龙卷风图：每个输入在其范围内变化时最佳期望值的变化（概率 ±${PROB_RANGE}，结果 ±${OUTCOME_RANGE}）`)}</figcaption>
        <div className="border border-line bg-surface/50 p-2" style={{ height: 40 + rows.length * 22 }}>
          <ResponsiveContainer>
            <BarChart data={tornado} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 8 }} title={t("Tornado of inputs", "输入的龙卷风图")} desc={t("For each input, the lowest and highest best expected value over its range, relative to the base case, widest first." + CHART_KEYS.en, "对每个输入，其范围内最佳期望值的最低与最高值（相对基准情形），最宽的在最上。" + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" horizontal={false} />
              <XAxis type="number" stroke="var(--muted)" fontSize={11} />
              <YAxis type="category" dataKey="name" width={120} stroke="var(--muted)" fontSize={10} interval={0} />
              <Tooltip {...tooltipStyle} />
              <ReferenceLine x={0} stroke="var(--muted)" />
              <Bar dataKey="range" name={t("best value minus base", "最佳值减基准")} fill="var(--series-1)" isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </figure>
    </div>
  );
}

/** All inputs of the investment decision, widest swing first. */
export function SensTable() {
  const { t } = useT();
  const { n, input, p } = useNames("investment");
  const rows: SensRow[] = useMemo(() => sensitivityRows(p), [p]);
  return (
    <div className="space-y-2 overflow-x-auto" data-sens-table={rows.map((r) => `${refKey(r.ref)}:${f2(r.swing)}/${r.threshold ? fv(r.ref, r.threshold.value) : "-"}`).join(";")}>
      <table className="whitespace-nowrap font-mono text-xs">
        <thead>
          <tr className="text-left text-muted">
            <th className="pr-3 font-normal">{t("input (investment)", "输入（投资）")}</th>
            <th className="pr-3 font-normal">{t("base", "基准")}</th>
            <th className="pr-3 font-normal">{t("best value at low / high", "低端 / 高端的最佳值")}</th>
            <th className="pr-3 font-normal">{t("swing", "摆幅")}</th>
            <th className="font-normal">{t("switch point", "转换点")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={refKey(r.ref)} className={`border-t border-line ${r.bestLow !== r.bestHigh ? "text-warning" : ""}`}>
              <td className="pr-3">{input(r.ref)}</td>
              <td className="pr-3">{fv(r.ref, r.base)}</td>
              <td className="pr-3">
                {f2(r.atLow)} / {f2(r.atHigh)}
              </td>
              <td className="pr-3">{f2(r.swing)}</td>
              <td>{r.threshold ? `${fv(r.ref, r.threshold.value)} → ${n(p.actions[r.threshold.to])}` : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm">
        {t(
          `Highlighted rows change the recommendation inside their range. The decision is most sensitive to the chance of a recession: at 0.269 instead of 0.200, Bonds overtakes Stocks. The largest number in the table, Stocks' 120 in a boom, matters much less: it can fall to 91.67 before the choice changes, and Bonds' and Savings' payoffs barely matter while Stocks stays best. A swing measures how much the best expected value moves; the switch point says how wrong an input has to be before acting differently would have been better, which is usually the more useful question. Both depend on the ranges chosen here (±${PROB_RANGE} and ±${OUTCOME_RANGE}), which are part of the analysis, not facts about the world.`,
          `高亮的行在其范围内会改变推荐。决策对衰退的概率最敏感：取 0.269 而不是 0.200 时，债券就超过股票。表中最大的数，股票在繁荣时的 120，影响小得多：它可以降到 91.67 才改变选择；只要股票仍是最好，债券和储蓄的收益几乎无关紧要。摆幅衡量最佳期望值移动多少；转换点说明一个输入要错多少，换一种做法才会更好，这通常是更有用的问题。两者都取决于这里选的范围（±${PROB_RANGE} 与 ±${OUTCOME_RANGE}），它们是分析的一部分，而不是关于世界的事实。`,
        )}
      </p>
    </div>
  );
}

export function SensitivityLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const p = sensProblem("investment");
  const base = values(p);
  return (
    <div className="space-y-3 border-t border-line pt-4" data-sens-lab>
      <h3 className="font-medium">{t("Sensitivity analysis: which inputs does the decision depend on?", "敏感性分析（sensitivity analysis）：决策取决于哪些输入？")}</h3>
      <p className="text-sm">
        {t(
          `Every probability and payoff in a decision table is an estimate. One-way sensitivity analysis changes one input at a time, holds the others fixed, and recomputes the expected value of every action (risk-neutral here). When a probability changes, the other states keep their relative proportions. In the investment table Stocks has expected value ${f2(base[0])}, Bonds ${f2(base[1])} and Savings ${f2(base[2])}.`,
          `决策表中的每个概率和收益都是估计。单因素敏感性分析一次只改变一个输入，其余固定，重新计算每个动作的期望值（这里假定风险中性）。一个概率改变时，其他状态保持相对比例。在投资表中，股票的期望值为 ${f2(base[0])}，债券为 ${f2(base[1])}，储蓄为 ${f2(base[2])}。`,
        )}
      </p>
      <Predict
        question={{
          en: `Probabilities may be off by ±${PROB_RANGE} and payoffs by ±${OUTCOME_RANGE}. Which single input could, within its range, change the recommendation from Stocks?`,
          zh: `概率可能偏差 ±${PROB_RANGE}，收益可能偏差 ±${OUTCOME_RANGE}。哪个单一输入在其范围内能把推荐从股票改掉？`,
        }}
        options={[
          { en: "Stocks' payoff in a boom (120), the largest number in the table", zh: "股票在繁荣时的收益（120），表中最大的数" },
          { en: "The probability of a recession", zh: "衰退的概率" },
          { en: "Stocks' payoff in a recession (−80)", zh: "股票在衰退时的收益（−80）" },
          { en: "None: Stocks leads by 8.5, more than any range can move it", zh: "没有：股票领先 8.5，任何范围都撼动不了" },
        ]}
        answer={1}
        onReveal={() => setRevealed(true)}
        explanation={{
          en: "The probability of a recession: Bonds takes over at 0.269, only 0.069 above the base 0.200 (the probability of a boom, at 0.217, and Stocks' payoff in a stable market, at 13, also switch within their ranges). Stocks' 120 in a boom would have to fall to 91.67 and its −80 in a recession to −122.5. A probability change moves all three expected values at once, and Stocks' outcomes are the most spread out, so it reacts most.",
          zh: "衰退的概率：在 0.269 时债券取而代之，只比基准 0.200 高 0.069（繁荣的概率在 0.217、股票在平稳时的收益在 13 时，也都在范围内转换）。股票繁荣时的 120 要降到 91.67、衰退时的 −80 要降到 −122.5 才会改变。概率的变化会同时移动三个期望值，而股票的结果最分散，所以反应最大。",
        }}
      />
      {revealed && (
        <>
          <SensExplorer />
          <SensTable />
        </>
      )}
    </div>
  );
}
