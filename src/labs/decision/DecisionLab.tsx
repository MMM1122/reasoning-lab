"use client";
import { useEffect, useMemo, useState } from "react";
import { takeReopen } from "@/store/notebook";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import { DECISION_PRESETS, bestAction, certaintyEquivalent, evpi, expectedUtility, expectedValue, normalise, sensitivity, utility, type DecisionProblem, type RiskAttitude } from "@/lib/algorithms/decision";
import { buttonClass, btnActive, selectClass } from "@/components/simulation/Controls";
import { Metric, Panel, Slider } from "@/components/simulation/StatePanel";
import { TeX } from "@/components/mathematics/TeX";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";

const COLORS = ["var(--accent)", "var(--frontier)", "var(--current)", "var(--error)"];
const NAMES: Record<string, { en: string; zh: string }> = {
  investment: { en: "Investment under uncertainty", zh: "不确定性下的投资" },
  research: { en: "Choosing a research project", zh: "选择研究项目" },
  medical: { en: "Medical testing / treatment", zh: "医学检测/治疗" },
  information: { en: "Whether to collect more information", zh: "是否收集更多信息" },
};

export function DecisionLab() {
  const { t, tb } = useT();
  const lab = useLab("decision");
  const [preset, setPreset] = useState("investment");
  const [p, setP] = useState<DecisionProblem>(DECISION_PRESETS.investment);
  const [attitude, setAttitude] = useState<RiskAttitude>("neutral");
  const [scale, setScale] = useState(60);
  useEffect(() => {
    const re = takeReopen<{ p: DecisionProblem; attitude: RiskAttitude; scale: number }>("decision");
    if (re?.p) {
      setPreset("custom");
      setP(re.p);
      setAttitude(re.attitude);
      setScale(re.scale);
    }
  }, []);
  const P = normalise(p.probs);
  const best = bestAction(p, attitude, scale);
  const info = evpi(p, attitude, scale);
  const sens = useMemo(() => sensitivity(p, attitude, scale, 41), [p, attitude, scale]);
  const setOutcome = (a: number, s: number, v: number) => setP({ ...p, outcomes: p.outcomes.map((row, i) => (i === a ? row.map((x, j) => (j === s ? v : x)) : row)) });
  const setProb = (s: number, v: number) => setP({ ...p, probs: p.probs.map((x, j) => (j === s ? v : x)) });
  const bestFormula = p.states.map((_, s) => `${P[s].toFixed(2)}\\cdot U(${p.outcomes[best.index][s]})`).join(" + ");

  // decision tree layout
  const W = 100,
    rowH = 7;
  const nRows = p.actions.length * p.states.length;
  const H = nRows * rowH + 6;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3 border border-line bg-surface/50 p-3">
        <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
          {t("scenario", "场景")}
          <select className={selectClass} value={preset} onChange={(e) => (setPreset(e.target.value), setP(DECISION_PRESETS[e.target.value]))}>
            {Object.keys(DECISION_PRESETS).map((k) => (
              <option key={k} value={k}>
                {tb(NAMES[k])}
              </option>
            ))}
            {preset === "custom" && <option value="custom">{t("Reopened experiment", "重新打开的实验")}</option>}
          </select>
        </label>
        <div className="flex gap-1">
          {(["neutral", "averse", "seeking"] as RiskAttitude[]).map((a) => (
            <button key={a} className={attitude === a ? btnActive : buttonClass} onClick={() => setAttitude(a)}>
              {a === "neutral" ? t("risk-neutral U(x)=x", "风险中性 U(x)=x") : a === "averse" ? t("risk-averse (concave)", "风险厌恶（凹）") : t("risk-seeking (convex)", "风险偏好（凸）")}
            </button>
          ))}
        </div>
        {attitude !== "neutral" && (
          <div className="w-44">
            <Slider label={t("curvature scale k", "曲率尺度 k")} value={scale} min={10} max={300} step={5} onChange={setScale} />
          </div>
        )}
      </div>
      {attitude !== "neutral" && (
        <div className="font-mono text-[12px] text-muted">
          <TeX>{attitude === "averse" ? `U(x) = k\\,(1 - e^{-x/k}),\; k = ${scale}` : `U(x) = k\\,(e^{x/k} - 1),\; k = ${scale}`}</TeX> — {t("smaller k means stronger risk attitude; as k → ∞ both approach U(x) = x.", "k 越小风险态度越强；k → ∞ 时两者都趋于 U(x) = x。")}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full border border-line font-mono text-[12px]">
          <thead className="bg-surface text-muted">
            <tr>
              <th className="px-2 py-1 text-left font-normal">{t("action \\ state", "动作 \\ 状态")}</th>
              {p.states.map((s, j) => (
                <th key={s} className="px-2 py-1 font-normal">
                  <div>{s}</div>
                  <input type="range" min={0} max={1} step={0.01} value={p.probs[j]} onChange={(e) => setProb(j, Number(e.target.value))} className="w-24" aria-label={`P(${s})`} />
                  <div className="text-fg">P = {P[j].toFixed(3)}</div>
                </th>
              ))}
              <th className="px-2 py-1 text-right font-normal">EMV</th>
              <th className="px-2 py-1 text-right font-normal">EU</th>
              <th className="px-2 py-1 text-right font-normal">{t("certainty equiv.", "确定性等价")}</th>
            </tr>
          </thead>
          <tbody>
            {p.actions.map((a, i) => (
              <tr key={a} className={`border-t border-line ${i === best.index ? "bg-accent/10" : ""}`}>
                <td className="px-2 py-1" style={{ color: COLORS[i % 4] }}>
                  {i === best.index ? "★ " : ""}
                  {a}
                </td>
                {p.states.map((_, j) => (
                  <td key={j} className="px-2 py-1 text-center">
                    <input type="number" value={p.outcomes[i][j]} onChange={(e) => setOutcome(i, j, Number(e.target.value))} className="w-20 rounded border border-line bg-bg px-1 text-right" aria-label={`${a}, ${p.states[j]}`} />
                    {attitude !== "neutral" && <div className="text-[10px] text-muted">U = {utility(p.outcomes[i][j], attitude, scale).toFixed(1)}</div>}
                  </td>
                ))}
                <td className="px-2 py-1 text-right">{expectedValue(p, i).toFixed(2)}</td>
                <td className="px-2 py-1 text-right">{expectedUtility(p, i, attitude, scale).toFixed(2)}</td>
                <td className="px-2 py-1 text-right">{certaintyEquivalent(expectedUtility(p, i, attitude, scale), attitude, scale).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-1 text-[11px] text-muted">{t("Probabilities are normalised automatically so they sum to 1.", "概率会自动归一化，使总和为 1。")}</div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Panel title={t("Optimal action under the selected objective", "所选目标下的最优动作")}>
          <TeX block>{`EU(\\text{${p.actions[best.index]}}) = ${bestFormula} = ${best.value.toFixed(3)}`}</TeX>
          <div className="flex flex-wrap gap-2">
            <Metric label={t("best action", "最优动作")} value={p.actions[best.index]} tone="accent" />
            <Metric label={t("EU with perfect info", "完全信息下 EU")} value={info.withInfo.toFixed(2)} />
            <Metric label={t("EU without", "无信息 EU")} value={info.withoutInfo.toFixed(2)} />
            <Metric label="EVPI" value={info.evpi.toFixed(2)} tone="warn" />
          </div>
          <div className="mt-2 text-[12px] text-muted">
            {t("With perfect information you would choose", "有完全信息时你会选择")}: {p.states.map((s, j) => `${s} → ${p.actions[info.bestPerState[j]]}`).join(", ")}.{" "}
            {t("EVPI is the most you should pay for a perfect forecast (in utility units).", "EVPI 是你为完美预测最多应付的代价（以效用计）。")}
          </div>
        </Panel>
        <Panel title={t(`Sensitivity: EU as P(${p.states[0]}) varies`, `敏感性：EU 随 P(${p.states[0]}) 变化`)}>
          <div className="h-52">
            <ResponsiveContainer>
              <LineChart data={sens} title={t(`Expected utility as P(${p.states[0]}) varies`, `EU 随 P(${p.states[0]}) 变化`)} desc={t("One line per action; the dashed line marks the current probability." + CHART_KEYS.en, "每个行动一条线；虚线标出当前概率。" + CHART_KEYS.zh)}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                <XAxis dataKey="p" stroke="var(--muted)" fontSize={10} />
                <YAxis stroke="var(--muted)" fontSize={10} />
                <Tooltip {...tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <ReferenceLine x={Math.round(P[0] * 40) / 40} stroke="var(--muted)" strokeDasharray="3 3" />
                {p.actions.map((a, i) => (
                  <Line key={a} dataKey={a} stroke={COLORS[i % 4]} dot={false} strokeWidth={2} isAnimationActive={false} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="text-[11px] text-muted">{t("Where lines cross, the optimal action changes. The dashed line marks the current probability.", "线交叉处最优动作改变。虚线标记当前概率。")}</div>
        </Panel>
      </div>

      <Panel title={t("Decision tree (□ decision, ○ chance; values are expected utilities)", "决策树（□ 决策，○ 机会；数值为期望效用）")}>
        {/* the tree is drawn in a 100-unit viewBox; on a phone it keeps a 560 px width (labels near 11 px) and scrolls sideways */}
        <div className="overflow-x-auto" data-decision-tree-scroll tabIndex={0} role="region" aria-label={t("Decision tree (scrolls sideways on narrow screens)", "决策树 (decision tree)（窄屏上可横向滚动）")}>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[560px]" role="img" aria-label={t("Decision tree", "决策树 (decision tree)")}>
          <rect x={2} y={H / 2 - 2.5} width={5} height={5} fill="none" stroke="var(--accent)" strokeWidth={0.4} />
          <text x={4.5} y={H / 2 + 6} fontSize={2.2} textAnchor="middle" fill="var(--accent)" fontFamily="var(--font-mono)">
            {best.value.toFixed(1)}
          </text>
          {p.actions.map((a, i) => {
            const y0 = 3 + i * p.states.length * rowH;
            const cy = y0 + (p.states.length * rowH) / 2 - rowH / 2;
            const eu = expectedUtility(p, i, attitude, scale);
            return (
              <g key={a}>
                <line x1={7} y1={H / 2} x2={34} y2={cy} stroke={i === best.index ? "var(--accent)" : "var(--border)"} strokeWidth={i === best.index ? 0.6 : 0.3} />
                <text x={20} y={(H / 2 + cy) / 2 - 1} fontSize={2.4} fill={COLORS[i % 4]} fontFamily="var(--font-mono)">
                  {a}
                </text>
                <circle cx={36} cy={cy} r={2} fill="none" stroke={COLORS[i % 4]} strokeWidth={0.4} />
                <text x={36} y={cy + 5} fontSize={2.1} textAnchor="middle" fill="var(--muted)" fontFamily="var(--font-mono)">
                  {eu.toFixed(1)}
                </text>
                {p.states.map((s, j) => {
                  const y = y0 + j * rowH;
                  return (
                    <g key={s}>
                      <line x1={38} y1={cy} x2={70} y2={y} stroke="var(--border)" strokeWidth={0.3} />
                      <text x={50} y={(cy + y) / 2 - 0.6} fontSize={2} fill="var(--muted)" fontFamily="var(--font-mono)">
                        {s} ({P[j].toFixed(2)})
                      </text>
                      <text x={72} y={y + 0.8} fontSize={2.3} fill="var(--text)" fontFamily="var(--font-mono)">
                        {p.outcomes[i][j]}
                        {attitude !== "neutral" ? ` → U=${utility(p.outcomes[i][j], attitude, scale).toFixed(1)}` : ""}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
        </div>
      </Panel>
      <div className="flex gap-2">
        <button className={buttonClass} onClick={() => lab.save(`decision: ${preset} (${attitude})`, { p, attitude, scale }, `best ${p.actions[best.index]} EU=${best.value.toFixed(3)}; EVPI=${info.evpi.toFixed(3)}`)}>
          ✎ {t("Save experiment", "保存实验")}
        </button>
        <button className={buttonClass} onClick={() => lab.exportJSON("decision", { p, attitude, scale, best, info })}>
          ⤓ {t("Export", "导出")}
        </button>
      </div>
    </div>
  );
}
