"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { buttonClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { EXPECTED_VALUE, prospectValue, PT_ALPHAS, PT_GAMMAS, PT_LAMBDAS, PT_PROBLEMS, ptChoices, ptGrid, TK92, weight, type PtParams, type PtProblem } from "@/lib/algorithms/prospect";

const f3 = (x: number) => x.toFixed(3);
const ORDER: PtProblem[] = ["allais1", "allais2", "gainFrame", "lossFrame", "mixed"];

function useText() {
  const { t } = useT();
  const title: Record<PtProblem, string> = {
    allais1: t("Allais, first pair (prizes in millions)", "阿莱（Allais）第一对（奖金以百万计）"),
    allais2: t("Allais, second pair", "阿莱（Allais）第二对"),
    gainFrame: t("600 people at risk, framed as lives saved (gains)", "600 人处于危险中，以获救人数表述（收益）"),
    lossFrame: t("the same, framed as deaths (losses)", "同一问题，以死亡人数表述（损失）"),
    mixed: t("a coin flip: win 150 or lose 100", "抛硬币：赢 150 或输 100"),
  };
  const opt: Record<PtProblem, [string, string]> = {
    allais1: [t("1A: 1 for sure", "1A：确定得 1"), t("1B: 89% 1, 10% 5, 1% nothing", "1B：89% 得 1，10% 得 5，1% 什么也没有")],
    allais2: [t("2A: 11% 1, 89% nothing", "2A：11% 得 1，89% 什么也没有"), t("2B: 10% 5, 90% nothing", "2B：10% 得 5，90% 什么也没有")],
    gainFrame: [t("A: 200 saved for sure", "A：确定救活 200 人"), t("B: 1/3 chance all 600 saved, 2/3 none", "B：1/3 概率 600 人全部获救，2/3 无人获救")],
    lossFrame: [t("C: 400 die for sure", "C：确定 400 人死亡"), t("D: 1/3 chance nobody dies, 2/3 all 600 die", "D：1/3 概率无人死亡，2/3 概率 600 人全部死亡")],
    mixed: [t("accept the flip", "接受这次抛硬币"), t("decline: 0", "拒绝：0")],
  };
  return { title, opt };
}

/** Sliders for α, λ and γ, and the prospect value of every option term by term. */
export function ProspectExplorer({ initial = TK92 }: { initial?: PtParams }) {
  const { t } = useT();
  const txt = useText();
  const [q, setQ] = useState<PtParams>(initial);
  const c = useMemo(() => ptChoices(q), [q]);
  const flags = `${c.allaisPattern ? 1 : 0}${c.framingReversal ? 1 : 0}${c.rejectsMixed ? 1 : 0}`;
  return (
    <div className="space-y-3 border border-line p-3" data-pt={`${q.alpha}|${q.lambda}|${q.gamma}|${flags}|${ORDER.map((k) => `${f3(c.values[k].a)}/${f3(c.values[k].b)}`).join(",")}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <div className="w-44">
          <Slider label={t("curvature α", "曲率 α")} value={q.alpha} min={0.2} max={1} step={0.01} onChange={(v) => setQ({ ...q, alpha: Math.round(v * 100) / 100 })} />
        </div>
        <div className="w-44">
          <Slider label={t("loss aversion λ", "损失厌恶 λ")} value={q.lambda} min={1} max={4} step={0.05} onChange={(v) => setQ({ ...q, lambda: Math.round(v * 100) / 100 })} />
        </div>
        <div className="w-44">
          <Slider label={t("weighting γ", "加权 γ")} value={q.gamma} min={0.3} max={1} step={0.01} onChange={(v) => setQ({ ...q, gamma: Math.round(v * 100) / 100 })} />
        </div>
        <button className={buttonClass} onClick={() => setQ(TK92)}>
          {t("Tversky and Kahneman's 1992 estimates", "Tversky 和 Kahneman 1992 年的估计")}
        </button>
        <button className={buttonClass} onClick={() => setQ(EXPECTED_VALUE)}>
          {t("expected value", "期望值")}
        </button>
      </div>
      <p className="font-mono text-xs">
        {t(`w(0.01) = ${f3(weight(0.01, q.gamma))}, w(0.1) = ${f3(weight(0.1, q.gamma))}, w(0.5) = ${f3(weight(0.5, q.gamma))}, w(0.99) = ${f3(weight(0.99, q.gamma))}; v(5)/v(1) = ${f3(5 ** q.alpha)}`, `w(0.01) = ${f3(weight(0.01, q.gamma))}，w(0.1) = ${f3(weight(0.1, q.gamma))}，w(0.5) = ${f3(weight(0.5, q.gamma))}，w(0.99) = ${f3(weight(0.99, q.gamma))}；v(5)/v(1) = ${f3(5 ** q.alpha)}`)}
      </p>
      <div className="grid gap-2 md:grid-cols-2">
        {ORDER.map((k) => {
          const va = c.values[k].a,
            vb = c.values[k].b;
          return (
            <div key={k} className="min-w-0 border border-line p-2 text-xs">
              <div className="mb-1 text-sm font-medium">{txt.title[k]}</div>
              {(["a", "b"] as const).map((side, j) => {
                const pv = prospectValue(PT_PROBLEMS[k][side], q);
                const chosen = side === "a" ? va > vb + 1e-12 : vb > va + 1e-12;
                return (
                  <div key={side} className={`font-mono ${chosen ? "text-accent" : ""}`}>
                    {txt.opt[k][j]}: {pv.terms.filter((x) => x.pi !== 0 && x.v !== 0).map((x) => `${f3(x.pi)}·${x.v < 0 ? `(${f3(x.v)})` : f3(x.v)}`).join(" + ") || "0"} = {f3(pv.total)}
                    {chosen ? t(" ← chosen", " ← 选择") : ""}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      <p className="text-sm">
        {t(
          `Allais pattern (1A and 2B): ${c.allaisPattern ? "yes" : "no"}. Framing reversal (A among gains, D among losses): ${c.framingReversal ? "yes" : "no"}. The coin flip, whose expected value is +25, is ${c.rejectsMixed ? "declined" : "accepted"}.`,
          `阿莱模式（1A 与 2B）：${c.allaisPattern ? "是" : "否"}。框架反转（收益中选 A，损失中选 D）：${c.framingReversal ? "是" : "否"}。期望值为 +25 的抛硬币被${c.rejectsMixed ? "拒绝" : "接受"}。`,
        )}
      </p>
    </div>
  );
}

/** Which parameter settings produce which pattern. */
export function ProspectTable() {
  const { t } = useT();
  const g = useMemo(() => ptGrid(), []);
  const nAllais = g.ag.filter((r) => r.allaisPattern).length;
  const nFrame = g.ag.filter((r) => r.framingReversal).length;
  return (
    <div className="space-y-2" data-pt-table={`${nAllais}|${nFrame}|${g.ag.length}|${g.al.filter((r) => r.rejectsMixed).length}|${g.al.length}`}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Allais and framing by parameters", "按参数的阿莱与框架")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="whitespace-nowrap text-left text-muted">
              <th className="pr-3 font-normal">{t("α \\ γ", "α \\ γ")}</th>
              {PT_GAMMAS.map((gm) => (
                <th key={gm} className="pr-3 font-normal">
                  {gm}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PT_ALPHAS.map((a) => (
              <tr key={a} className="whitespace-nowrap border-t border-line">
                <td className="pr-3 text-muted">{a}</td>
                {PT_GAMMAS.map((gm) => {
                  const r = g.ag.find((x) => x.alpha === a && x.gamma === gm)!;
                  return (
                    <td key={gm} className={`pr-3 ${r.allaisPattern ? "text-accent" : ""}`}>
                      {(r.allaisPattern ? t("Allais", "阿莱") : "·") + " " + (r.framingReversal ? t("framing", "框架") : "·")}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("coin flip by parameters", "按参数的抛硬币")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="whitespace-nowrap text-left text-muted">
              <th className="pr-3 font-normal">{t("α \\ λ", "α \\ λ")}</th>
              {PT_LAMBDAS.map((l) => (
                <th key={l} className="pr-3 font-normal">
                  {l}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PT_ALPHAS.map((a) => (
              <tr key={a} className="whitespace-nowrap border-t border-line">
                <td className="pr-3 text-muted">{a}</td>
                {PT_LAMBDAS.map((l) => {
                  const r = g.al.find((x) => x.alpha === a && x.lambda === l)!;
                  return (
                    <td key={l} className="pr-3">
                      {r.rejectsMixed ? t("decline", "拒绝") : t("accept", "接受")}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          `The framing reversal appears in ${nFrame} of ${g.ag.length} settings, every one with α below 1: a value curve that is concave for gains and convex for losses is enough, with no weighting and no loss aversion, because describing the same outcomes from a different reference point moves them from one side of the curve to the other. The Allais pattern is much harder to get: ${nAllais} of ${g.ag.length} settings, all with strong probability weighting (γ of 0.61 or less, and only γ = 0.3 once α reaches 0.7). At the 1992 estimates the model values 1B at 1.49 against 1A's 1, because a 5-million prize is worth 4.1 times a 1-million one when α = 0.88. With γ = 1 the model is expected utility on gains and the pattern is impossible, as the Allais block above shows. The coin flip is declined exactly when λ exceeds 1.5^α, the ratio of the gain's value to the loss's before loss aversion; probability weighting cancels because both sides carry w(0.5).`,
          `框架反转出现在 ${g.ag.length} 种设置中的 ${nFrame} 种，全部 α 小于 1：收益为凹、损失为凸的价值曲线就足够了，不需要加权也不需要损失厌恶，因为从不同的参照点描述同样的结果，会把它们从曲线的一侧移到另一侧。阿莱模式难得多：${g.ag.length} 种中只有 ${nAllais} 种，全部带有强的概率加权（γ 不超过 0.61，α 达到 0.7 后只有 γ = 0.3）。在 1992 年的估计下，模型给 1B 的值是 1.49，1A 是 1，因为 α = 0.88 时 500 万奖金的价值是 100 万的 4.1 倍。γ = 1 时模型就是收益上的期望效用，这一模式不可能出现，正如上面的阿莱部分所示。当且仅当 λ 超过 1.5^α（损失厌恶之前收益价值与损失价值之比）时，抛硬币会被拒绝；概率加权会抵消，因为两边都带有 w(0.5)。`,
        )}
      </p>
    </div>
  );
}

/** Prospect theory. */
export function ProspectLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const plain = ptChoices({ alpha: 0.88, gamma: 1, lambda: 1 });
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-pt-lab>
      <h3 className="font-medium">{t("Prospect theory: describing the choices people make", "前景理论（prospect theory）：描述人们实际做出的选择")}</h3>
      <p className="text-sm">
        {t(
          "Expected utility says how a consistent agent should choose. Prospect theory, in Tversky and Kahneman's 1992 cumulative form, is a descriptive model of how people do choose. Outcomes are gains or losses from a reference point, valued by v(x) = x^α for gains and −λ(−x)^α for losses: concave for gains, convex for losses, and λ times steeper for losses. Probabilities are replaced by decision weights built from w(p) = p^γ / (p^γ + (1 − p)^γ)^(1/γ), which overweights small probabilities and underweights large ones; the weight of an outcome is w of the chance of doing at least that well minus w of the chance of doing better. It is a model fitted to experiments, not a rule for rational choice.",
          "期望效用说明一致的智能体应当如何选择。前景理论（Tversky 和 Kahneman 1992 年的累积形式）是描述人们实际如何选择的模型。结果被看作相对参照点的收益或损失，价值为收益 v(x) = x^α，损失 −λ(−x)^α：收益为凹，损失为凸，损失的斜率陡 λ 倍。概率被决策权重取代，权重由 w(p) = p^γ / (p^γ + (1 − p)^γ)^(1/γ) 构造，它高估小概率、低估大概率；一个结果的权重等于至少达到该结果的概率的 w 减去比它更好的概率的 w。这是拟合实验数据的模型，而不是理性选择的规则。",
        )}
      </p>
      <ProspectExplorer />
      <Predict
        question={{
          en: "Switch off probability weighting (γ = 1) and loss aversion (λ = 1), but keep the value curve bent (α = 0.88). Do the two framings of the 600-people problem still get opposite choices?",
          zh: "关掉概率加权（γ = 1）和损失厌恶（λ = 1），但保留弯曲的价值曲线（α = 0.88）。600 人问题的两种表述还会得到相反的选择吗？",
        }}
        options={[
          { en: "Yes: the bend of the value curve is enough", zh: "会：价值曲线的弯曲就足够了" },
          { en: "No: the reversal needs probability weighting", zh: "不会：反转需要概率加权" },
          { en: "No: the reversal needs loss aversion", zh: "不会：反转需要损失厌恶" },
        ]}
        answer={plain.framingReversal ? 0 : 1}
        explanation={{
          en: `Yes. Among gains, the sure 200 is worth ${f3(plain.values.gainFrame.a)} against the gamble's ${f3(plain.values.gainFrame.b)}; among losses, the sure 400 deaths are worth ${f3(plain.values.lossFrame.a)} against the gamble's ${f3(plain.values.lossFrame.b)}. A concave curve for gains favours the sure thing, a convex one for losses favours the gamble, and λ multiplies both loss options so it cannot change their order.`,
          zh: `会。在收益中，确定救活 200 人的值为 ${f3(plain.values.gainFrame.a)}，赌局为 ${f3(plain.values.gainFrame.b)}；在损失中，确定 400 人死亡的值为 ${f3(plain.values.lossFrame.a)}，赌局为 ${f3(plain.values.lossFrame.b)}。收益上的凹曲线偏向确定的选项，损失上的凸曲线偏向赌局，而 λ 同时乘在两个损失选项上，无法改变它们的顺序。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <ProspectTable />}
    </div>
  );
}
