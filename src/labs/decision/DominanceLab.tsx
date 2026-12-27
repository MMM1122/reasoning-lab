"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { cdf, certaintyEquivalent, compare, crossingR, integratedCdf, mean, parseLottery, SD_PRESETS, SD_RS, type Lottery, type Order } from "@/lib/algorithms/stochDominance";

const f1 = (x: number) => (Math.abs(x) < 5e-3 ? "0.0" : x.toFixed(1));
const f2 = (x: number) => x.toFixed(2);

/** sdTable() rounded: [key, mean A, mean B, A over B, B over A, CE_A − CE_B at each r in SD_RS (1 decimal), crossing r (4 decimals) or null]; recomputed by a unit test. */
export const SD_RECORDED: [string, number, number, Order, Order, number[], number | null][] = [
  ["odds", 80, 60, "first", null, [5.7, 11.7, 20, 22.8, 22.3, 13.5, 6.9], null],
  ["spread", 50, 50, "second", null, [-36.3, -21.7, 0, 12, 21.7, 36.3, 43.1], null],
  ["sure40", 40, 50, null, null, [-46.3, -31.7, -10, 2, 11.7, 26.3, 33.1], 0.0082],
  ["floor", 45, 60, null, null, [-81.5, -60.6, -15, 6.7, 18.9, 29.6, 31.3], 0.0064],
  ["shifted", 58, 48, "first", null, [10, 10, 10, 10, 10, 10, 10], null],
];

function useVerdict() {
  const { t } = useT();
  return (a: Order, b: Order) =>
    a === "first"
      ? t("A dominates B to first order", "A 一阶占优 B")
      : a === "second"
        ? t("A dominates B to second order", "A 二阶占优 B")
        : b === "first"
          ? t("B dominates A to first order", "B 一阶占优 A")
          : b === "second"
            ? t("B dominates A to second order", "B 二阶占优 A")
            : t("neither dominates", "互不占优");
}

/** Two lotteries: their CDFs, the integrated CDFs, the verdict, and certainty equivalents across risk attitudes. */
export function DominanceExplorer({ initialPreset = "spread" }: { initialPreset?: string }) {
  const { t } = useT();
  const verdict = useVerdict();
  const start = SD_PRESETS.find((p) => p.key === initialPreset) ?? SD_PRESETS[0];
  const [preset, setPreset] = useState(start.key);
  const [textA, setTextA] = useState(start.a);
  const [textB, setTextB] = useState(start.b);
  const a = useMemo(() => parseLottery(textA), [textA]);
  const b = useMemo(() => parseLottery(textB), [textB]);
  const errText = (e: string) =>
    e === "format" ? t('write each outcome as amount:probability, e.g. "0:0.5 100:0.5"', '每个结果写成 数额:概率，例如 "0:0.5 100:0.5"') : e === "prob" ? t("each probability must be above 0 and at most 1", "每个概率必须大于 0 且不超过 1") : e === "sum" ? t("the probabilities must add up to 1", "概率之和必须为 1") : e === "many" ? t("at most 12 outcomes", "最多 12 个结果") : t("no outcomes", "没有结果");
  const inputs = (
    <div className="flex flex-wrap items-end gap-3 text-xs">
      <label className="flex flex-col gap-0.5">
        <span className="font-mono text-muted">{t("pair", "一对彩票")}</span>
        <select
          className={selectClass}
          value={preset}
          onChange={(e) => {
            const q = SD_PRESETS.find((x) => x.key === e.target.value);
            setPreset(e.target.value);
            if (q) {
              setTextA(q.a);
              setTextB(q.b);
            }
          }}
        >
          {SD_PRESETS.map((q) => (
            <option key={q.key} value={q.key}>
              {t(q.en, q.zh)}
            </option>
          ))}
          <option value="custom">{t("typed in", "自己输入")}</option>
        </select>
      </label>
      <label className="flex flex-col gap-0.5">
        <span className="font-mono text-muted">{t("lottery A", "彩票 A")}</span>
        <input className="w-52 rounded border border-line bg-bg px-1 py-0.5 font-mono" value={textA} onChange={(e) => (setTextA(e.target.value), setPreset("custom"))} />
      </label>
      <label className="flex flex-col gap-0.5">
        <span className="font-mono text-muted">{t("lottery B", "彩票 B")}</span>
        <input className="w-52 rounded border border-line bg-bg px-1 py-0.5 font-mono" value={textB} onChange={(e) => (setTextB(e.target.value), setPreset("custom"))} />
      </label>
    </div>
  );
  if ("error" in a || "error" in b)
    return (
      <div className="space-y-2 border border-line p-3" data-sd="error">
        {inputs}
        <p className="font-mono text-xs text-err">
          {"error" in a ? `A: ${errText(a.error)}` : ""} {"error" in b ? `B: ${errText(b.error)}` : ""}
        </p>
      </div>
    );
  return <DominanceBody a={a} b={b} preset={preset} inputs={inputs} verdict={verdict} />;
}

function DominanceBody({ a, b, preset, inputs, verdict }: { a: Lottery; b: Lottery; preset: string; inputs: React.ReactNode; verdict: (a: Order, b: Order) => string }) {
  const { t } = useT();
  const c = compare(a, b);
  const cross = crossingR(a, b);
  const aboveA = cross !== null && certaintyEquivalent(a, cross * 1.05) > certaintyEquivalent(b, cross * 1.05);
  const pts = c.points;
  const span = Math.max(1, pts[pts.length - 1] - pts[0]);
  const lo = pts[0] - 0.1 * span;
  const hi = pts[pts.length - 1] + 0.1 * span;
  const data = [lo, ...pts, hi].map((x) => ({ x, A: cdf(a, x), B: cdf(b, x) }));
  const mA = mean(a);
  const mB = mean(b);
  const ce = SD_RS.map((r) => [certaintyEquivalent(a, r), certaintyEquivalent(b, r)]);
  const rName = (r: number) => (r === 0 ? t("neutral", "中性") : r > 0 ? t(`averse ${r}`, `厌恶 ${r}`) : t(`seeking ${-r}`, `偏好 ${-r}`));
  const explain = () => {
    if (c.identical) return t("The two lotteries are the same distribution, so every utility is indifferent.", "两张彩票是同一个分布，所以任何效用都无差别。");
    const [win, lose, order] = c.aOverB ? ["A", "B", c.aOverB] : c.bOverA ? ["B", "A", c.bOverA] : [null, null, null];
    if (order === "first")
      return t(
        `${win}'s CDF is never above ${lose}'s: at every amount, ${win} is no more likely to pay that little. Every increasing utility, risk-averse, neutral or seeking, gives ${win} at least the expected utility of ${lose}, and the certainty equivalents below agree at every r.`,
        `${win} 的累积分布函数（CDF）从不高于 ${lose} 的：在每个数额上，${win} 付那么少的可能性都不更大。每个递增的效用，无论风险厌恶、中性还是偏好，给 ${win} 的期望效用都不低于 ${lose}，下面各个 r 的确定性等价也一致。`,
      );
    if (order === "second") {
      const g = c.aOverB ? c.worstFirst : { t: c.points.find((x) => cdf(b, x) - cdf(a, x) > 1e-12)!, gap: 0 };
      return t(
        `The CDFs cross, so there is no first-order dominance: the utility that only cares whether the payoff is above ${f1(g.t)} prefers ${lose}. But the area under ${win}'s CDF never exceeds the area under ${lose}'s at any amount, so ${win} dominates to second order: every increasing concave (risk-averse or neutral) utility prefers ${win}, while a risk seeker can prefer ${lose}.`,
        `两条累积分布曲线相交，所以没有一阶占优：只在乎收益是否高于 ${f1(g.t)} 的效用偏好 ${lose}。但在每个数额上，${win} 的累积分布下面积都不超过 ${lose} 的，所以 ${win} 二阶占优：每个递增的凹（风险厌恶或中性）效用都偏好 ${win}，而风险偏好者可能偏好 ${lose}。`,
      );
    }
    const s = c.worstSecond;
    return t(
      `Neither dominates. The concave utility u(x) = min(x, ${f1(s.t)}), which values nothing above ${f1(s.t)}, prefers B${mA >= mB ? "" : ", and so does any risk-neutral agent, since B's mean is higher"}; ${cross !== null ? `among constant-risk-aversion utilities, the certainty equivalents first cross at r ≈ ${cross.toFixed(4)}, and just above it ${aboveA ? "A" : "B"} is preferred` : "the two certainty equivalents do not cross for r between 0.0005 and 0.5"}. Risk aversion alone does not settle the choice; how much risk aversion does.`,
      `互不占优。凹效用 u(x) = min(x, ${f1(s.t)}) 不看重 ${f1(s.t)} 以上的任何部分，它偏好 B${mA >= mB ? "" : "；任何风险中性的智能体也偏好 B，因为 B 的均值更高"}；${cross !== null ? `在常数风险厌恶效用中，两个确定性等价在 r ≈ ${cross.toFixed(4)} 处首次相交，刚超过它时偏好 ${aboveA ? "A" : "B"}` : "r 在 0.0005 到 0.5 之间时两个确定性等价不相交"}。只知道风险厌恶并不能决定选择，要看厌恶的程度。`,
    );
  };
  return (
    <div className="space-y-2 border border-line p-3" data-sd={`${preset}|${f1(mA)}|${f1(mB)}|${c.aOverB ?? "none"}|${c.bOverA ?? "none"}|${cross === null ? "none" : cross.toFixed(4)}`}>
      {inputs}
      <p className="font-mono text-xs">
        {t(`mean A = ${f1(mA)}, mean B = ${f1(mB)}: `, `A 的均值 = ${f1(mA)}，B 的均值 = ${f1(mB)}：`)}
        <span className="text-warn">{verdict(c.aOverB, c.bOverA)}</span>
      </p>
      <figure className="space-y-1">
        <figcaption className="font-mono text-[11px] text-muted">{t("cumulative distribution functions F(x) = P(payoff ≤ x)", "累积分布函数 F(x) = P(收益 ≤ x)")}</figcaption>
        <div className="h-52 border border-line bg-surface/50 p-2">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("CDFs of the two lotteries", "两张彩票的累积分布函数")} desc={t("Step functions giving the probability that each lottery pays at most x, for lottery A and lottery B." + CHART_KEYS.en, "阶梯函数：每张彩票收益不超过 x 的概率，彩票 A 与彩票 B。" + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
              <XAxis dataKey="x" type="number" domain={[lo, hi]} tickFormatter={(v: number) => String(Math.round(v))} stroke="var(--muted)" fontSize={11} label={{ value: t("payoff x", "收益 x"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
              <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} stroke="var(--muted)" fontSize={11} />
              <Tooltip {...tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} itemSorter={null} />
              <Line type="stepAfter" dataKey="A" name={t("lottery A", "彩票 A")} stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
              <Line type="stepAfter" dataKey="B" name={t("lottery B", "彩票 B")} stroke="var(--series-2)" strokeWidth={2} strokeDasharray="5 3" dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </figure>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">x</th>
              <th className="pr-3 font-normal">F_A(x)</th>
              <th className="pr-3 font-normal">F_B(x)</th>
              <th className="pr-3 font-normal">{t("area under F_A to x", "F_A 到 x 的面积")}</th>
              <th className="font-normal">{t("area under F_B to x", "F_B 到 x 的面积")}</th>
            </tr>
          </thead>
          <tbody>
            {pts.map((x) => {
              const fa = cdf(a, x);
              const fb = cdf(b, x);
              const ga = integratedCdf(a, x);
              const gb = integratedCdf(b, x);
              return (
                <tr key={x} className="border-t border-line">
                  <td className="pr-3">{f1(x)}</td>
                  <td className={`pr-3 ${fa > fb + 1e-12 ? "text-warn" : ""}`}>{f2(fa)}</td>
                  <td className={`pr-3 ${fb > fa + 1e-12 ? "text-warn" : ""}`}>{f2(fb)}</td>
                  <td className={`pr-3 ${ga > gb + 1e-12 ? "text-warn" : ""}`}>{f1(ga)}</td>
                  <td className={gb > ga + 1e-12 ? "text-warn" : ""}>{f1(gb)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("amber marks the larger value in each pair; the area under F up to x equals E[max(x − payoff, 0)], the expected shortfall below x", "琥珀色标出每对中较大的值；F 到 x 下的面积等于 E[max(x − 收益, 0)]，即低于 x 的期望差额")}</p>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">{t("risk attitude r", "风险态度 r")}</th>
              {SD_RS.map((r) => (
                <th key={r} className="pr-3 font-normal">
                  {rName(r)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(["A", "B"] as const).map((n, k) => (
              <tr key={n} className="border-t border-line">
                <td className="pr-3">{t(`certainty equivalent ${n}`, `确定性等价 ${n}`)}</td>
                {ce.map((v, i) => (
                  <td key={i} className={`pr-3 ${v[k] > v[1 - k] + 1e-9 ? "text-accent" : ""}`}>
                    {f1(v[k])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("certainty equivalent: the sure amount worth the same as the lottery under u(x) = −e^(−r·x) (r > 0 averse, r < 0 seeking, r = 0 the mean); green marks the preferred lottery", "确定性等价：在 u(x) = −e^(−r·x) 下与彩票等值的确定数额（r > 0 厌恶，r < 0 偏好，r = 0 为均值）；绿色标出偏好的彩票")}</p>
      <p className="text-sm">{explain()}</p>
    </div>
  );
}

/** The presets side by side. */
export function DominanceTable() {
  const { t } = useT();
  const verdict = useVerdict();
  const name = (k: string) => {
    const q = SD_PRESETS.find((x) => x.key === k)!;
    return t(q.en, q.zh);
  };
  const sure = SD_RECORDED.find((r) => r[0] === "sure40")!;
  const floor = SD_RECORDED.find((r) => r[0] === "floor")!;
  return (
    <div className="space-y-2" data-sd-table={SD_RECORDED.map((r) => `${r[0]}:${r[3] ?? "-"}/${r[4] ?? "-"}/${r[6] ?? "-"}`).join(" ")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("pair", "一对彩票")}</th>
              <th className="pr-3 font-normal">{t("means A / B", "均值 A / B")}</th>
              <th className="pr-3 font-normal">{t("verdict", "结论")}</th>
              {SD_RS.map((r) => (
                <th key={r} className="pr-3 font-normal">
                  {t(`CE gap, r = ${r}`, `确定性等价差，r = ${r}`)}
                </th>
              ))}
              <th className="font-normal">{t("A wins above r", "r 大于此值时 A 胜")}</th>
            </tr>
          </thead>
          <tbody>
            {SD_RECORDED.map((r) => (
              <tr key={r[0]} className="border-t border-line">
                <td className="pr-3">{name(r[0])}</td>
                <td className="pr-3">
                  {r[1]} / {r[2]}
                </td>
                <td className="pr-3">{verdict(r[3], r[4])}</td>
                {r[5].map((g, i) => (
                  <td key={i} className={`pr-3 ${g > 0.05 ? "text-accent" : g < -0.05 ? "text-warn" : ""}`}>
                    {f1(g)}
                  </td>
                ))}
                <td>{r[6] ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("CE gap = certainty equivalent of A minus that of B; green: A preferred, amber: B preferred", "确定性等价差 = A 的确定性等价减 B 的；绿色：偏好 A，琥珀色：偏好 B")}</p>
      <p className="text-sm">
        {t(
          `First-order dominance is the only verdict that holds for every attitude to risk: in both first-order rows the gap is positive in every column, risk seekers included. Second-order dominance needs equal or higher mean and holds only for risk-averse or neutral utilities: the spread-out lotteries tie for a risk-neutral agent and flip for risk seekers. When neither dominates, the answer depends on the degree of risk aversion: a sure 40 beats the 50/50 gamble on 0 or 100 only for r above ${sure[6]}, and the floor beats the long shot only above ${floor[6]}. Dominance is useful precisely because it lets an agent rule out options without pinning down its utility function, but it often leaves several options standing.`,
          `一阶占优是唯一对所有风险态度都成立的结论：在两行一阶占优中，每一列的差都为正，风险偏好者也不例外。二阶占优要求均值相等或更高，并且只对风险厌恶或中性的效用成立：更分散的那对彩票对风险中性的智能体打平，对风险偏好者则反过来。互不占优时，答案取决于风险厌恶的程度：确定的 40 只在 r 大于 ${sure[6]} 时胜过 0 或 100 各半的赌局，保底只在 r 大于 ${floor[6]} 时胜过冷门。占优之所以有用，正是因为它让智能体不必确定自己的效用函数就能排除选项，但它往往会留下好几个选项。`,
        )}
      </p>
    </div>
  );
}

/** Stochastic dominance: comparing lotteries without choosing a utility function. */
export function DominanceLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const sure = SD_RECORDED.find((r) => r[0] === "sure40")!;
  return (
    <div className="space-y-3" data-sd-lab>
      <h3 className="font-medium">{t("Choosing without a utility function: stochastic dominance", "不确定效用函数也能选择：随机占优（stochastic dominance）")}</h3>
      <p className="text-sm">
        {t(
          "Expected utility needs a utility function, and people rarely know theirs exactly. Sometimes it does not matter. Lottery A dominates B to first order when, for every amount x, A is no more likely than B to pay x or less: its cumulative distribution F_A(x) is never above F_B(x). Then every increasing utility prefers A. Lottery A dominates B to second order when the area under F_A up to x never exceeds the area under F_B: then every increasing concave utility, so every risk-averse or risk-neutral agent, prefers A. Type two lotteries as amount:probability pairs and see which, if either, holds.",
          "期望效用需要一个效用函数，而人们很少确切知道自己的。有时这并不重要。当对每个数额 x，A 付 x 或更少的可能性都不比 B 大，即它的累积分布 F_A(x) 从不高于 F_B(x) 时，彩票 A 一阶占优 B。这时每个递增的效用都偏好 A。当 F_A 到 x 下的面积从不超过 F_B 的面积时，A 二阶占优 B：这时每个递增的凹效用，也就是每个风险厌恶或风险中性的智能体，都偏好 A。以 数额:概率 的形式输入两张彩票，看看哪种占优成立，或者都不成立。",
        )}
      </p>
      <DominanceExplorer />
      <Predict
        question={{
          en: "A pays 40 for sure. B pays 0 or 100 with equal chance. Does every risk-averse agent prefer A?",
          zh: "A 确定支付 40。B 以相等的机会支付 0 或 100。每个风险厌恶的智能体都偏好 A 吗？",
        }}
        options={[
          { en: "Yes: risk aversion means preferring the sure thing", zh: "是：风险厌恶就是偏好确定的东西" },
          { en: "No: only agents that are risk-averse enough", zh: "不是：只有足够风险厌恶的智能体" },
          { en: "No: no risk-averse agent prefers A, since B's mean is higher", zh: "不是：没有风险厌恶的智能体偏好 A，因为 B 的均值更高" },
        ]}
        answer={sure[3] === null && sure[4] === null && sure[6] !== null ? 1 : 0}
        explanation={{
          en: `Only those risk-averse enough. B's mean is 50, above A's 40, so A cannot dominate B to second order, and B does not dominate A either, since B can pay 0. With u(x) = −e^(−r·x), A's certainty equivalent is 40 and B's falls from 50 as r grows; they cross at r ≈ ${sure[6]}. A mildly risk-averse agent (r = 0.002, say) still takes the gamble.`,
          zh: `只有足够风险厌恶的智能体。B 的均值是 50，高于 A 的 40，所以 A 不可能二阶占优 B；B 也不占优 A，因为 B 可能付 0。在 u(x) = −e^(−r·x) 下，A 的确定性等价是 40，B 的从 50 开始随 r 增大而下降；两者在 r ≈ ${sure[6]} 处相交。轻度风险厌恶的智能体（比如 r = 0.002）仍会选择赌局。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <DominanceTable />}
    </div>
  );
}
