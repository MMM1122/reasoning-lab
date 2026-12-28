"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { buttonClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { ALLAIS, DECISION_PRESETS, allaisChoices, elicitedUtility, linearShare, outcomeLevels, type AllaisLottery, type ElicitedUtility } from "@/lib/algorithms/decision";

const P = DECISION_PRESETS.investment;
const LEVELS = outcomeLevels(P);
const WORST = LEVELS[0];
const BEST = LEVELS[LEVELS.length - 1];
const MIDDLE = LEVELS.slice(1, -1);
const ACTION_ZH: Record<string, string> = { Stocks: "股票", Bonds: "债券", Savings: "储蓄" };
const round005 = (x: number) => Math.round(x * 200) / 200;
/** Risk-neutral answers: exactly the straight line. */
export const NEUTRAL_PS = MIDDLE.map((x) => linearShare(x, WORST, BEST));
/** An example of risk-averse answers: the square root of the straight-line share, to the slider's step of 0.005. */
export const AVERSE_PS = MIDDLE.map((x) => round005(Math.sqrt(linearShare(x, WORST, BEST))));
const f3 = (x: number) => (Math.abs(x) < 5e-4 ? 0 : x).toFixed(3);

function useAct() {
  const { t } = useT();
  return (a: string) => t(a, `${ACTION_ZH[a] ?? a}（${a}）`);
}

/** Build a utility function from standard gambles, then the Allais choices that no utility function can produce. */
export function StandardGamble() {
  const { t } = useT();
  const [ps, setPs] = useState<number[]>(NEUTRAL_PS);
  const [revealed, setRevealed] = useState(false);
  const averse = useMemo(() => elicitedUtility(P, AVERSE_PS), []);
  const neutral = useMemo(() => elicitedUtility(P, NEUTRAL_PS), []);
  const e = useMemo(() => elicitedUtility(P, ps), [ps]);
  return (
    <div className="space-y-3 border-t border-line pt-4" data-decision-gamble>
      <h3 className="font-medium">{t("Where does a utility function come from?", "效用函数从哪里来？")}</h3>
      <p className="text-sm">
        {t(
          `The standard gamble measures utility by asking questions. Give the worst outcome (${WORST}) utility 0 and the best (${BEST}) utility 1. For each outcome x in between, ask: for which probability p would you be indifferent between getting x for sure and a lottery that gives ${BEST} with probability p and ${WORST} otherwise? Then U(x) = p · 1 + (1 − p) · 0 = p. The investment preset has ${MIDDLE.length} outcomes in between, so four answers fix its whole utility function.`,
          `标准博彩（standard gamble）通过提问来测量效用。令最差结果（${WORST}）的效用为 0，最好结果（${BEST}）的效用为 1。对介于两者之间的每个结果 x 提问：概率 p 为多少时，你觉得“确定得到 x”与“以概率 p 得到 ${BEST}、否则得到 ${WORST}”的彩票一样好？于是 U(x) = p · 1 + (1 − p) · 0 = p。投资预设有 ${MIDDLE.length} 个中间结果，所以四个回答就确定了它的整个效用函数。`,
        )}
      </p>
      <Predict
        question={{
          en: `Investment preset (risk-neutral choice: ${P.actions[neutral.best]}). Suppose each answer is the square root of the straight-line share, so a sure 10 is worth p = ${AVERSE_PS[0]} rather than ${NEUTRAL_PS[0]}. Which action then has the highest expected utility?`,
          zh: `投资预设（风险中性的选择：${ACTION_ZH[P.actions[neutral.best]]}（${P.actions[neutral.best]}））。假设每个回答都是直线份额的平方根，于是确定的 10 值 p = ${AVERSE_PS[0]}，而不是 ${NEUTRAL_PS[0]}。此时哪个动作的期望效用最高？`,
        }}
        options={P.actions.map((a) => ({ en: a, zh: `${ACTION_ZH[a]}（${a}）` }))}
        answer={averse.best}
        explanation={{
          en: `${P.actions[averse.best]}: expected utilities ${P.actions.map((a, i) => `${a} ${f3(averse.eu[i])}`).join(", ")}. Stocks are the only action that can reach ${WORST}, and a concave utility makes the middle outcomes, which Bonds and Savings deliver, worth almost as much as the best one. Now try your own answers below.`,
          zh: `${ACTION_ZH[P.actions[averse.best]]}（${P.actions[averse.best]}）：期望效用为 ${P.actions.map((a, i) => `${ACTION_ZH[a]} ${f3(averse.eu[i])}`).join("、")}。股票是唯一可能落到 ${WORST} 的动作，而凹效用让债券和储蓄提供的中间结果几乎和最好结果一样有价值。下面试试你自己的回答。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {MIDDLE.map((x, i) => (
              <Slider
                key={x}
                label={t(`p for a sure ${x}`, `确定得到 ${x} 时的 p`)}
                value={ps[i]}
                min={0}
                max={1}
                step={0.005}
                format={f3}
                onChange={(v) => setPs((old) => old.map((o, j) => (j === i ? v : o)))}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={buttonClass} onClick={() => setPs(NEUTRAL_PS)}>
              {t("Risk-neutral answers", "风险中性的回答")}
            </button>
            <button className={buttonClass} onClick={() => setPs(AVERSE_PS)}>
              {t("Square-root answers", "平方根回答")}
            </button>
          </div>
          <GambleView e={e} />
          <AllaisBlock />
        </>
      )}
    </div>
  );
}

const SHAPE: Record<ElicitedUtility["shape"], [string, string]> = {
  neutral: ["on the straight line: risk-neutral", "在直线上：风险中性"],
  averse: ["on or above the straight line: risk-averse", "在直线上或其上方：风险厌恶"],
  seeking: ["on or below the straight line: risk-seeking", "在直线上或其下方：风险偏好"],
  mixed: ["above the line in some places and below it in others: neither risk-averse nor risk-seeking throughout", "有些地方在直线上方、有些在下方：并非处处风险厌恶或处处风险偏好"],
};

/** The elicited utilities as a table and a curve, with each action's expected utility. */
export function GambleView({ e }: { e: ElicitedUtility }) {
  const { t } = useT();
  const act = useAct();
  const data = e.levels.map((x, i) => ({ x, u: e.u[i], line: linearShare(x, WORST, BEST) }));
  return (
    <div className="space-y-2" data-gamble-eu={e.eu.map(f3).join("|")} data-gamble-best={P.actions[e.best]} data-gamble-shape={e.shape}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-muted">
              <th className="whitespace-nowrap px-2 text-left font-normal">{t("outcome x", "结果 x")}</th>
              {e.levels.map((x) => (
                <th key={x} className="px-2 text-right font-normal">
                  {x}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-line">
              <td className="whitespace-nowrap px-2">{t("U(x), from the gambles", "U(x)，来自博彩")}</td>
              {e.u.map((u, i) => (
                <td key={i} className="px-2 text-right">
                  {f3(u)}
                </td>
              ))}
            </tr>
            <tr className="border-t border-line text-muted">
              <td className="whitespace-nowrap px-2">{t("straight line", "直线")}</td>
              {data.map((d) => (
                <td key={d.x} className="px-2 text-right">
                  {f3(d.line)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="h-56 border border-line bg-surface/50 p-2">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("Utility from the standard gambles", "来自标准博彩的效用")} desc={t(`The utility of each outcome of the investment preset, from the stated indifference probabilities, next to the straight line from (${WORST}, 0) to (${BEST}, 1) that a risk-neutral person would give.` + CHART_KEYS.en, `投资预设每个结果的效用（来自所述的无差异概率），旁边是风险中性者会给出的、从 (${WORST}, 0) 到 (${BEST}, 1) 的直线。` + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="x" type="number" domain={[WORST, BEST]} ticks={e.levels} stroke="var(--muted)" fontSize={11} label={{ value: t("outcome", "结果"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} formatter={(v) => (typeof v === "number" ? v.toFixed(3) : String(v))} />
            <Legend wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
            <Line type="linear" dataKey="u" name={t("U from the gambles", "博彩得到的 U")} stroke="var(--series-1)" strokeWidth={2} dot={{ r: 4 }} isAnimationActive={false} />
            <Line type="linear" dataKey="line" name={t("straight line (risk-neutral)", "直线（风险中性）")} stroke="var(--series-2)" strokeWidth={2} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm">
        {t(
          `Expected utility: ${P.actions.map((a, i) => `${a} ${f3(e.eu[i])}`).join(", ")}, so ${P.actions[e.best]} is chosen. The answers lie ${SHAPE[e.shape][0]}.`,
          `期望效用：${P.actions.map((a, i) => `${act(a)} ${f3(e.eu[i])}`).join("、")}，因此选择${act(P.actions[e.best])}。这些回答${SHAPE[e.shape][1]}。`,
        )}
        {e.nonMonotone && (
          <span className="text-warn" data-gamble-nonmonotone>
            {" "}
            {t("Some larger outcome has a smaller utility here, so these answers prefer less money to more; people asked such questions do sometimes answer inconsistently.", "这里有较大的结果效用反而较小，所以这些回答更喜欢少拿钱；被问到这类问题的人有时确实会回答得不一致。")}
          </span>
        )}
      </p>
    </div>
  );
}

const LOTTERY_TEXT: Record<AllaisLottery, [string, string]> = {
  "1A": ["1A: $1M for sure", "1A：确定得到 100 万美元"],
  "1B": ["1B: 89% $1M, 10% $5M, 1% nothing", "1B：89% 得 100 万，10% 得 500 万，1% 什么也没有"],
  "2A": ["2A: 11% $1M, 89% nothing", "2A：11% 得 100 万，89% 什么也没有"],
  "2B": ["2B: 10% $5M, 90% nothing", "2B：10% 得 500 万，90% 什么也没有"],
};

/** The Allais choices: whatever U($1M) is, an expected-utility maximiser picks A in both pairs or B in both. */
export function AllaisBlock() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const [u1, setU1] = useState(0.9);
  return (
    <div className="space-y-2 border-t border-line pt-3" data-decision-allais>
      <h4 className="font-medium">{t("A choice no utility function explains", "没有效用函数能解释的选择")}</h4>
      <p className="text-sm">
        {t(
          "Pair 1: choose 1A ($1M for sure) or 1B (89% $1M, 10% $5M, 1% nothing). Pair 2: choose 2A (11% $1M, 89% nothing) or 2B (10% $5M, 90% nothing). When people are asked, many choose 1A in the first pair and 2B in the second. This pattern is known as the Allais paradox.",
          "第 1 组：选 1A（确定得到 100 万美元）或 1B（89% 得 100 万，10% 得 500 万，1% 什么也没有）。第 2 组：选 2A（11% 得 100 万，89% 什么也没有）或 2B（10% 得 500 万，90% 什么也没有）。被问到时，很多人在第一组选 1A，在第二组选 2B。这种模式称为阿莱悖论（Allais paradox）。",
        )}
      </p>
      <Predict
        question={{ en: "Is there a utility function under which an expected-utility maximiser chooses 1A and 2B?", zh: "是否存在某个效用函数，使期望效用最大化者选择 1A 和 2B？" }}
        options={[
          { en: "Yes, a risk-averse one", zh: "有，风险厌恶的效用函数" },
          { en: "No, none at all", zh: "没有，任何效用函数都不行" },
        ]}
        answer={1}
        explanation={{
          en: "No. Set U(nothing) = 0 and U($5M) = 1 (any utility function can be rescaled so), and call U($1M) = u. Then EU(1A) − EU(1B) = u − (0.89u + 0.10) = 0.11u − 0.10, and EU(2A) − EU(2B) = 0.11u − 0.10 as well. Both pairs differ by the same 89% chance of one common prize ($1M in pair 1, nothing in pair 2), and expected utility ignores what the options share: this is the independence axiom. So 1A goes with 2A, and 1B with 2B. Move u below and the two differences stay equal.",
          zh: "没有。令 U(什么也没有) = 0、U(500 万) = 1（任何效用函数都可以这样重新缩放），记 U(100 万) = u。则 EU(1A) − EU(1B) = u − (0.89u + 0.10) = 0.11u − 0.10，而 EU(2A) − EU(2B) 也等于 0.11u − 0.10。两组选项都只差在同一个 89% 机会所对应的共同奖品上（第 1 组是 100 万，第 2 组是什么也没有），而期望效用忽略选项共有的部分：这就是独立性公理（independence axiom）。所以 1A 与 2A 同行，1B 与 2B 同行。拖动下面的 u，两个差值始终相等。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <div className="w-64">
            <Slider label={t("u = U($1M)", "u = U(100 万)")} value={u1} min={0} max={1} step={0.01} format={(v) => v.toFixed(2)} onChange={setU1} />
          </div>
          <AllaisView u1={u1} />
        </>
      )}
    </div>
  );
}

export function AllaisView({ u1 }: { u1: number }) {
  const { t } = useT();
  const c = allaisChoices(u1);
  const pick = (k: string) => (k === "tie" ? t("indifferent", "无差异") : k);
  // 0.11u − 0.10 has at most four decimals for u on the slider's 0.01 steps, so four decimals show both differences exactly
  const f4 = (x: number) => (Math.abs(x) < 5e-5 ? 0 : x).toFixed(4);
  return (
    <div className="space-y-1 text-sm" data-allais={`${c.first}|${c.second}`}>
      <table className="font-mono text-xs">
        <tbody>
          {(Object.keys(ALLAIS) as AllaisLottery[]).map((k) => (
            <tr key={k} className="border-t border-line">
              <td className="px-2">{t(...LOTTERY_TEXT[k])}</td>
              <td className="whitespace-nowrap px-2 text-right">EU = {f3(c.eu[k])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        {t(
          `EU(1A) − EU(1B) = ${f4(c.diff1)} and EU(2A) − EU(2B) = ${f4(c.diff2)}: the choices are ${pick(c.first)} and ${pick(c.second)}. They switch together at u = 0.10 / 0.11 ≈ 0.909.`,
          `EU(1A) − EU(1B) = ${f4(c.diff1)}，EU(2A) − EU(2B) = ${f4(c.diff2)}：选择为 ${pick(c.first)} 和 ${pick(c.second)}。两者在 u = 0.10 / 0.11 ≈ 0.909 处一起改变。`,
        )}
      </p>
    </div>
  );
}
