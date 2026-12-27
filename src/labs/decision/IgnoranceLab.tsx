"use client";
import { useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { hurwiczCurve, hurwiczSegments, IGNORANCE_KEYS, IGNORANCE_PROBLEMS, IGNORANCE_RULES, ignoranceTable, regretTable, ruleChoice, ruleScores, type IgnoranceProblem, type IgnoranceRule } from "@/lib/algorithms/ignorance";

const NAME_ZH: Record<string, string> = {
  Stocks: "股票",
  Bonds: "债券",
  Savings: "储蓄",
  Boom: "繁荣",
  Stable: "平稳",
  Recession: "衰退",
  "Ambitious project": "雄心勃勃的项目",
  "Incremental project": "渐进的项目",
  Breakthrough: "突破",
  "Partial result": "部分结果",
  "Nothing works": "一无所成",
  "Launch now": "立即发布",
  Cancel: "取消",
  "Market likes it": "市场喜欢",
  "Market rejects it": "市场拒绝",
  Treat: "治疗",
  "Don't treat": "不治疗",
  Disease: "患病",
  Healthy: "健康",
  "Plan A": "方案 A",
  "Plan B": "方案 B",
  "Plan C": "方案 C",
  Wet: "多雨",
  Dry: "干旱",
};

const PROBLEM_NAMES: Record<string, [string, string]> = {
  investment: ["Investment", "投资"],
  research: ["Choosing a research project", "选择研究项目"],
  information: ["Launch or cancel", "发布还是取消"],
  medical: ["Medical treatment", "医疗"],
  twoPlans: ["Two plans", "两个方案"],
  threePlans: ["The same two plans and a third", "同样两个方案再加第三个"],
};

const RULE_NAMES: Record<IgnoranceRule, [string, string]> = {
  maximin: ["maximin", "最大最小（maximin）"],
  maximax: ["maximax", "最大最大（maximax）"],
  hurwicz: ["Hurwicz", "赫维茨准则（Hurwicz）"],
  regret: ["minimax regret", "最小最大遗憾（minimax regret）"],
  laplace: ["Laplace", "拉普拉斯准则（Laplace）"],
};

const COLOURS = ["var(--series-1)", "var(--series-2)", "var(--series-3)"];
const f2 = (x: number) => (Math.abs(x - Math.round(x)) < 1e-9 ? String(Math.round(x)) : x.toFixed(2));

/** An editable payoff table with the five rules' scores, the regret table and the Hurwicz chart. */
export function IgnoranceExplorer({ initialProblem = "investment", initialAlpha = 0.5 }: { initialProblem?: string; initialAlpha?: number }) {
  const { t } = useT();
  const n = (s: string) => t(s, NAME_ZH[s] ? `${NAME_ZH[s]}（${s}）` : s);
  const z = (s: string) => t(s, NAME_ZH[s] ?? s);
  const [key, setKey] = useState(initialProblem);
  const [outcomes, setOutcomes] = useState(() => IGNORANCE_PROBLEMS[initialProblem].outcomes.map((r) => r.slice()));
  const [alpha, setAlpha] = useState(initialAlpha);
  const base = IGNORANCE_PROBLEMS[key];
  const p: IgnoranceProblem = { ...base, outcomes };
  const regret = regretTable(p);
  const choice = Object.fromEntries(IGNORANCE_RULES.map((r) => [r, ruleChoice(p, r, alpha)])) as Record<IgnoranceRule, number[]>;
  const scores = Object.fromEntries(IGNORANCE_RULES.map((r) => [r, ruleScores(p, r, alpha)])) as Record<IgnoranceRule, number[]>;
  const segs = hurwiczSegments(p);
  const data = hurwiczCurve(p);
  const names = (xs: number[]) => xs.map((i) => z(p.actions[i])).join(t(" = ", " = "));
  const setOutcome = (i: number, j: number, v: number) => setOutcomes((o) => o.map((r, a) => (a === i ? r.map((x, s) => (s === j ? v : x)) : r)));
  return (
    <div className="space-y-2 border border-line p-3" data-ignorance={`${key}|${alpha}|${IGNORANCE_RULES.map((r) => choice[r].join("=")).join(",")}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("decision", "决策")}</span>
          <select
            className={selectClass}
            value={key}
            onChange={(e) => {
              setKey(e.target.value);
              setOutcomes(IGNORANCE_PROBLEMS[e.target.value].outcomes.map((r) => r.slice()));
            }}
          >
            {IGNORANCE_KEYS.map((k) => (
              <option key={k} value={k}>
                {t(...PROBLEM_NAMES[k])}
              </option>
            ))}
          </select>
        </label>
        <div className="w-56">
          <Slider label={t("optimism α", "乐观系数 α")} value={alpha} min={0} max={1} step={0.05} onChange={setAlpha} format={(v) => v.toFixed(2)} />
        </div>
      </div>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-[11.5px]">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("action", "动作")}</th>
              {p.states.map((s) => (
                <th key={s} className="pr-3 font-normal">
                  {z(s)}
                </th>
              ))}
              <th className="pr-3 font-normal">{t("worst", "最差")}</th>
              <th className="pr-3 font-normal">{t("best", "最好")}</th>
              <th className="pr-3 font-normal">{t(`Hurwicz (α ${alpha.toFixed(2)})`, `赫维茨（α ${alpha.toFixed(2)}）`)}</th>
              <th className="pr-3 font-normal">{t("mean", "平均")}</th>
              <th className="font-normal">{t("max regret", "最大遗憾")}</th>
            </tr>
          </thead>
          <tbody>
            {p.actions.map((a, i) => (
              <tr key={a} className="border-t border-line">
                <td className="pr-3">{z(a)}</td>
                {p.states.map((s, j) => (
                  <td key={s} className="pr-3">
                    <input type="number" value={outcomes[i][j]} onChange={(e) => setOutcome(i, j, Number(e.target.value))} className="w-16 rounded border border-line bg-bg px-1 text-right" aria-label={`${z(a)}, ${z(s)}`} />
                    <span className="ml-1 text-muted">{t(`r ${f2(regret[i][j])}`, `遗憾 ${f2(regret[i][j])}`)}</span>
                  </td>
                ))}
                <td className={`pr-3 ${choice.maximin.includes(i) ? "text-accent" : ""}`}>{f2(scores.maximin[i])}</td>
                <td className={`pr-3 ${choice.maximax.includes(i) ? "text-accent" : ""}`}>{f2(scores.maximax[i])}</td>
                <td className={`pr-3 ${choice.hurwicz.includes(i) ? "text-accent" : ""}`}>{f2(scores.hurwicz[i])}</td>
                <td className={`pr-3 ${choice.laplace.includes(i) ? "text-accent" : ""}`}>{f2(scores.laplace[i])}</td>
                <td className={choice.regret.includes(i) ? "text-accent" : ""}>{f2(-scores.regret[i])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t("r = regret: the best payoff in that state minus this action's; the best score in each rule's column is highlighted", "遗憾 = 该状态下的最好收益减去这个动作的收益；每条规则一栏中最好的分数高亮显示")}
      </p>
      <ul className="list-none space-y-0.5 text-sm">
        {IGNORANCE_RULES.map((r) => (
          <li key={r}>
            <span className="font-mono text-muted">{t(...RULE_NAMES[r])}:</span> {names(choice[r])}
            {choice[r].length > 1 ? t(" (tied)", "（并列）") : ""}
          </li>
        ))}
      </ul>
      <figure className="space-y-1">
        <figcaption className="font-mono text-[11px] text-muted">{t("Hurwicz score of each action as the optimism weight α goes from 0 (maximin) to 1 (maximax)", "乐观系数 α 从 0（最大最小）到 1（最大最大）时每个动作的赫维茨分数")}</figcaption>
        <div className="h-52 border border-line bg-surface/50 p-2">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Hurwicz score against optimism", "赫维茨分数与乐观系数")} desc={t("Each action's score α·best + (1 − α)·worst as α moves from 0 to 1; the dashed line marks the chosen α." + CHART_KEYS.en, "α 从 0 到 1 变化时每个动作的分数 α·最好 + (1 − α)·最差；虚线标出所选的 α。" + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
              <XAxis dataKey="alpha" type="number" domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} stroke="var(--muted)" fontSize={11} label={{ value: t("optimism α", "乐观系数 α"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
              <YAxis stroke="var(--muted)" fontSize={11} />
              <Tooltip {...tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} itemSorter={null} />
              <ReferenceLine x={alpha} stroke="var(--muted)" strokeDasharray="3 3" />
              {p.actions.map((a, k) => (
                <Line key={a} type="linear" dataKey={a} name={n(a)} stroke={COLOURS[k]} strokeWidth={2} dot={false} isAnimationActive={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </figure>
      <p className="text-sm" data-hurwicz-segments={segs.map((s) => `${s.action}@${s.from.toFixed(3)}`).join(",")}>
        {segs.length === 1
          ? t(`Hurwicz picks ${z(p.actions[segs[0].action])} for every α: the optimism weight does not matter here.`, `对每个 α，赫维茨准则都选${z(p.actions[segs[0].action])}：这里乐观系数无关紧要。`)
          : t(
              `Hurwicz picks ${segs.map((s, k) => `${z(p.actions[s.action])} ${k === 0 ? `up to α = ${f2(segs[1].from)}` : k === segs.length - 1 ? "above" : `up to ${f2(segs[k + 1].from)}`}`).join(", then ")}.`,
              `赫维茨准则${segs.map((s, k) => `${k === 0 ? `在 α = ${f2(segs[1].from)} 以下选` : k === segs.length - 1 ? "在此之上选" : `到 ${f2(segs[k + 1].from)} 为止选`}${z(p.actions[s.action])}`).join("，")}。`,
            )}
      </p>
    </div>
  );
}

/** Which action each rule picks on six decision problems. */
export function IgnoranceTable() {
  const { t } = useT();
  const z = (s: string) => t(s, NAME_ZH[s] ?? s);
  const rows = ignoranceTable();
  return (
    <div className="space-y-2" data-ignorance-table={rows.map((r) => `${r.key}:${IGNORANCE_RULES.map((x) => r.choice[x].join("=")).join(",")}|${r.switches.map((s) => s.toFixed(3)).join(",")}`).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("decision", "决策")}</th>
              {IGNORANCE_RULES.map((r) => (
                <th key={r} className="pr-3 font-normal">
                  {t(...RULE_NAMES[r])}
                  {r === "hurwicz" ? t(" (α 0.5)", "（α 0.5）") : ""}
                </th>
              ))}
              <th className="font-normal">{t("Hurwicz switches at α", "赫维茨在 α 处切换")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const p = IGNORANCE_PROBLEMS[r.key];
              return (
                <tr key={r.key} className="border-t border-line align-top">
                  <td className="min-w-36 pr-3">{t(...PROBLEM_NAMES[r.key])}</td>
                  {IGNORANCE_RULES.map((x) => (
                    <td key={x} className="pr-3">
                      {r.choice[x].map((i) => z(p.actions[i])).join(" = ")}
                    </td>
                  ))}
                  <td>{r.switches.length ? r.switches.map((s) => s.toFixed(2)).join(", ") : t("never", "从不")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("the payoffs of the Decision Lab's presets with their probabilities ignored, plus two small plans; = marks a tie", "决策实验的预设收益（忽略其概率），外加两个小方案；= 表示并列")}</p>
      <p className="text-sm">
        {t(
          "Each rule encodes an attitude, not a fact. Maximin is the pessimist's rule and maximax the optimist's; the Hurwicz criterion slides between them, and in the investment table Stocks takes over from Bonds only once α passes 9/17 ≈ 0.53. Minimax regret and Laplace often agree with each other, but both have a known flaw. Laplace depends on how the states are listed: split Recession into two states and it counts twice. Minimax regret depends on which actions are on the table: with Plans A and B it picks A (largest regret 4 against 6), but adding Plan C, which it does not choose, raises the best payoff when Dry from 4 to 10, and now it picks B (6 against A's 10 and C's 8). No rule for choosing without probabilities satisfies every reasonable requirement at once, which is one argument for estimating probabilities, even rough ones, and maximising expected utility.",
          "每条规则表达的是一种态度，而不是事实。最大最小是悲观者的规则，最大最大是乐观者的规则；赫维茨准则在两者之间滑动，在投资表中只有当 α 超过 9/17 ≈ 0.53 时股票才取代债券。最小最大遗憾与拉普拉斯准则常常一致，但两者都有已知的缺陷。拉普拉斯准则依赖于状态如何列出：把衰退拆成两个状态，它就被算两次。最小最大遗憾依赖于桌面上有哪些动作：只有方案 A 和 B 时它选 A（最大遗憾 4 对 6），但加入它并不选择的方案 C 后，干旱时的最好收益从 4 升到 10，于是它改选 B（6，而 A 为 10，C 为 8）。没有哪条不用概率的选择规则能同时满足所有合理的要求，这正是估计概率（哪怕很粗略）并最大化期望效用的一个理由。",
        )}
      </p>
    </div>
  );
}

/** Decisions without probabilities: five rules and their disagreements. */
export function IgnoranceLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-ignorance-lab>
      <h3 className="font-medium">{t("Deciding without probabilities", "没有概率时的决策")}</h3>
      <p className="text-sm">
        {t(
          "Expected utility needs a probability for each state. When there is no basis for one, decision theory offers rules that use the payoff table alone. Maximin picks the action with the best worst case; maximax the best best case; the Hurwicz criterion scores each action α·best + (1 − α)·worst for an optimism weight α between them. Minimax regret first replaces each payoff by its regret, how far it falls short of the best action in that state, and picks the action whose largest regret is smallest. The Laplace rule treats every state as equally likely and takes the mean.",
          "期望效用需要每个状态的概率。当没有依据给出概率时，决策理论提供只用收益表的规则。最大最小（maximin）选最差情况最好的动作；最大最大（maximax）选最好情况最好的动作；赫维茨准则（Hurwicz criterion）用介于两者之间的乐观系数 α，给每个动作打分 α·最好 + (1 − α)·最差。最小最大遗憾（minimax regret）先把每个收益换成它的遗憾，即它比该状态下最好的动作差多少，再选最大遗憾最小的动作。拉普拉斯准则（Laplace rule）把每个状态视为等可能，取平均值。",
        )}
      </p>
      <IgnoranceExplorer />
      <Predict
        question={{
          en: "Plan A pays 8 if Wet and 0 if Dry; Plan B pays 2 and 4. Minimax regret picks A. Now Plan C, paying 0 and 10, is added. What does minimax regret pick?",
          zh: "方案 A 多雨时得 8，干旱时得 0；方案 B 得 2 和 4。最小最大遗憾选 A。现在加入方案 C，得 0 和 10。最小最大遗憾选什么？",
        }}
        options={[
          { en: "Still A: adding an option it does not want cannot change its mind", zh: "仍是 A：加入一个它不想要的选项不会改变它的决定" },
          { en: "B", zh: "B" },
          { en: "C, the option with the highest payoff", zh: "C，收益最高的选项" },
        ]}
        answer={1}
        explanation={{
          en: "B. Plan C raises the best payoff when Dry from 4 to 10, so the regrets when Dry grow: A's becomes 10 and B's 6, while C's largest regret is 8 (when Wet). The smallest largest regret is now B's 6. Adding an option that is not chosen has changed the choice between A and B, a violation of what is called independence of irrelevant alternatives.",
          zh: "B。方案 C 把干旱时的最好收益从 4 提高到 10，所以干旱时的遗憾变大：A 变为 10，B 变为 6，而 C 的最大遗憾是 8（多雨时）。现在最小的最大遗憾是 B 的 6。加入一个没被选中的选项改变了 A 与 B 之间的选择，这违反了所谓的无关选项独立性（independence of irrelevant alternatives）。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <IgnoranceTable />}
    </div>
  );
}
