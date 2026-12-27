"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { Slider } from "@/components/simulation/StatePanel";
import { selectClass } from "@/components/simulation/Controls";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { bestReport, expectedScore, forecastEvents, meanScores, score, FORECAST_SEED, FORECASTER_KEYS, RULE_KEYS, type ForecasterKey, type RuleKey } from "@/lib/algorithms/scoringRules";

const f2 = (x: number) => x.toFixed(2);
const f3 = (x: number) => (x === -Infinity ? "−∞" : x.toFixed(3));
const f4 = (x: number) => (x === -Infinity ? "−∞" : x === Infinity ? "∞" : x.toFixed(4));

export const RULE_NAMES: Record<RuleKey, { en: string; zh: string }> = {
  log: { en: "logarithmic", zh: "对数" },
  quadratic: { en: "quadratic (1 − Brier)", zh: "二次（1 − Brier）" },
  linear: { en: "linear", zh: "线性" },
  spherical: { en: "spherical", zh: "球面" },
};
export const FORECASTER_NAMES: Record<ForecasterKey, { en: string; zh: string }> = {
  honest: { en: "honest: reports π", zh: "诚实：报告 π" },
  sharpened: { en: "sharpened: pushes π toward 0 or 1", zh: "锐化：把 π 推向 0 或 1" },
  extreme: { en: "extreme: reports 0 or 1", zh: "极端：报告 0 或 1" },
  hedged: { en: "hedged: halfway to 0.5", zh: "保守：向 0.5 靠近一半" },
};
const SERIES: Record<RuleKey, string> = { log: "var(--series-1)", quadratic: "var(--series-2)", linear: "var(--series-3)", spherical: "var(--series-4)" };
const FORECAST_NS = [20, 100, 500] as const;
export const FORECAST_RUNS = 200;

/** [belief p, rule, first best report, last best report, loss from reporting p (4 decimals)]; recomputed by a unit test. */
export const SCORE_RECORDED: [number, RuleKey, number, number, number][] = [
  [0.5, "log", 0.5, 0.5, 0],
  [0.5, "quadratic", 0.5, 0.5, 0],
  [0.5, "linear", 0, 1, 0],
  [0.5, "spherical", 0.5, 0.5, 0],
  [0.6, "log", 0.6, 0.6, 0],
  [0.6, "quadratic", 0.6, 0.6, 0],
  [0.6, "linear", 1, 1, 0.08],
  [0.6, "spherical", 0.6, 0.6, 0],
  [0.7, "log", 0.7, 0.7, 0],
  [0.7, "quadratic", 0.7, 0.7, 0],
  [0.7, "linear", 1, 1, 0.12],
  [0.7, "spherical", 0.7, 0.7, 0],
  [0.8, "log", 0.8, 0.8, 0],
  [0.8, "quadratic", 0.8, 0.8, 0],
  [0.8, "linear", 1, 1, 0.12],
  [0.8, "spherical", 0.8, 0.8, 0],
  [0.9, "log", 0.9, 0.9, 0],
  [0.9, "quadratic", 0.9, 0.9, 0],
  [0.9, "linear", 1, 1, 0.08],
  [0.9, "spherical", 0.9, 0.9, 0],
  [0.95, "log", 0.95, 0.95, 0],
  [0.95, "quadratic", 0.95, 0.95, 0],
  [0.95, "linear", 1, 1, 0.045],
  [0.95, "spherical", 0.95, 0.95, 0],
];

/** How often the honest forecaster's mean score beats each other forecaster's, over 200 seeded runs of n events: [rule, n, sharpened, extreme, hedged]. */
export const WINS_RECORDED: [RuleKey, number, number, number, number][] = [
  ["log", 20, 173, 199, 159],
  ["log", 100, 200, 200, 191],
  ["log", 500, 200, 200, 200],
  ["quadratic", 20, 155, 186, 155],
  ["quadratic", 100, 193, 200, 194],
  ["quadratic", 500, 200, 200, 200],
  ["linear", 20, 4, 16, 199],
  ["linear", 100, 0, 1, 200],
  ["linear", 500, 0, 0, 200],
  ["spherical", 20, 153, 169, 153],
  ["spherical", 100, 190, 200, 193],
  ["spherical", 500, 200, 200, 200],
];

/** Belief p, report q: the expected score under each rule, and how much each report gives up. */
export function ScoreExplorer({ initialP = 0.7, initialQ = 0.9 }: { initialP?: number; initialQ?: number }) {
  const { t, tb } = useT();
  const [p, setP] = useState(initialP);
  const [q, setQ] = useState(initialQ);
  const bests = useMemo(() => Object.fromEntries(RULE_KEYS.map((r) => [r, bestReport(r, p)])) as Record<RuleKey, ReturnType<typeof bestReport>>, [p]);
  const data = useMemo(
    () =>
      Array.from({ length: 101 }, (_, i) => {
        const x = i / 100;
        const row: Record<string, number | null> = { q: x };
        for (const r of RULE_KEYS) {
          const g = bests[r].best - expectedScore(r, p, x);
          row[r] = Number.isFinite(g) ? Math.round(g * 10000) / 10000 : null;
        }
        return row;
      }),
    [p, bests],
  );
  const bestText = (r: RuleKey) => (bests[r].first === bests[r].last ? f2(bests[r].first) : t(`any (${f2(bests[r].first)} to ${f2(bests[r].last)})`, `任意（${f2(bests[r].first)} 到 ${f2(bests[r].last)}）`));
  return (
    <div className="space-y-2 border border-line p-3" data-scoring={`${f2(p)}|${f2(q)}|${RULE_KEYS.map((r) => `${r}:${bestText(r)}:${f4(bests[r].best - expectedScore(r, p, q))}`).join(";")}`}>
      <div className="flex flex-wrap items-end gap-4 text-xs">
        <div className="w-48">
          <Slider label={t("your belief p = P(event)", "你的信念 p = P(事件)")} value={p} min={0.01} max={0.99} step={0.01} onChange={(v) => setP(Math.round(v * 100) / 100)} format={f2} />
        </div>
        <div className="w-48">
          <Slider label={t("your report q", "你的报告 q")} value={q} min={0} max={1} step={0.01} onChange={(v) => setQ(Math.round(v * 100) / 100)} format={f2} />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("rule", "规则")}</th>
              <th className="pr-3 font-normal">{t("S(q, happens)", "S(q, 发生)")}</th>
              <th className="pr-3 font-normal">{t("S(q, not)", "S(q, 不发生)")}</th>
              <th className="pr-3 font-normal">{t("expected at q", "q 的期望")}</th>
              <th className="pr-3 font-normal">{t("expected at p", "p 的期望")}</th>
              <th className="pr-3 font-normal">{t("best report", "最佳报告")}</th>
              <th className="font-normal">{t("given up at q", "q 损失的")}</th>
            </tr>
          </thead>
          <tbody>
            {RULE_KEYS.map((r) => {
              const lost = bests[r].best - expectedScore(r, p, q);
              return (
                <tr key={r} className="border-t border-line">
                  <td className="pr-3">{tb(RULE_NAMES[r])}</td>
                  <td className="pr-3">{f3(score(r, q, 1))}</td>
                  <td className="pr-3">{f3(score(r, q, 0))}</td>
                  <td className="pr-3">{f3(expectedScore(r, p, q))}</td>
                  <td className="pr-3">{f3(expectedScore(r, p, p))}</td>
                  <td className={`pr-3 ${bests[r].first === p && bests[r].last === p ? "" : "text-warn"}`}>{bestText(r)}</td>
                  <td>{f4(lost)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("E[S] = p · S(q, happens) + (1 − p) · S(q, not); the best report is searched over q = 0, 0.001, …, 1", "E[S] = p · S(q, 发生) + (1 − p) · S(q, 不发生)；最佳报告在 q = 0, 0.001, …, 1 中搜索")}</p>
      <figure className="space-y-1">
        <figcaption className="font-mono text-[11px] text-muted">{t("what each report gives up against the best report, by rule; the dashed line is your belief", "每种规则下每个报告比最佳报告损失多少；虚线是你的信念")}</figcaption>
        <div className="h-56 border border-line bg-surface/50 p-2">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 4, right: 16, bottom: 14, left: 0 }} title={t("Expected score given up by each report", "每个报告损失的期望得分")} desc={t(`For belief p = ${f2(p)}, the best expected score minus the expected score of each report q from 0 to 1, for the logarithmic, quadratic, linear and spherical rules.` + CHART_KEYS.en, `信念 p = ${f2(p)} 时，对数、二次、线性和球面规则下，最佳期望得分减去从 0 到 1 的每个报告 q 的期望得分。` + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
              <XAxis dataKey="q" type="number" domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} stroke="var(--muted)" fontSize={11} label={{ value: "q", position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
              <YAxis domain={[0, 0.3]} ticks={[0, 0.1, 0.2, 0.3]} allowDataOverflow stroke="var(--muted)" fontSize={11} />
              <Tooltip {...tooltipStyle} />
              <Legend verticalAlign="top" height={24} wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
              <ReferenceLine x={p} stroke="var(--muted)" strokeDasharray="4 3" />
              {RULE_KEYS.map((r) => (
                <Line key={r} type="monotone" dataKey={r} name={tb(RULE_NAMES[r])} stroke={SERIES[r]} strokeWidth={2} dot={false} isAnimationActive={false} connectNulls={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </figure>
      <p className="text-sm">
        {bests.linear.first === bests.linear.last
          ? t(
              `The logarithmic, quadratic and spherical curves touch zero exactly at q = p = ${f2(p)}: under these rules no report beats the truth, so they are strictly proper. The linear curve touches zero at q = ${f2(bests.linear.first)}: its expected score p·q + (1 − p)(1 − q) is a straight line in q, so it always pays to report ${bests.linear.first === 1 ? "1" : "0"}, and honesty gives up ${f4(bests.linear.lossFromTruth)}.`,
              `对数、二次和球面曲线恰好在 q = p = ${f2(p)} 处触到零：在这些规则下没有哪个报告胜过真话，所以它们是严格恰当（strictly proper）的。线性曲线在 q = ${f2(bests.linear.first)} 处触到零：它的期望得分 p·q + (1 − p)(1 − q) 是 q 的直线，所以总是报告 ${bests.linear.first === 1 ? "1" : "0"} 更划算，说真话损失 ${f4(bests.linear.lossFromTruth)}。`,
            )
          : t(
              "At p = 0.50 the linear rule's expected score is 0.5 for every report, so it cannot tell an honest forecaster from any other; the other three still single out q = 0.50.",
              "在 p = 0.50 时，线性规则对每个报告的期望得分都是 0.5，所以它无法区分诚实的预报者和其他人；其他三个规则仍然只选中 q = 0.50。",
            )}
      </p>
    </div>
  );
}

/** Four forecasters scored on the same seeded events. */
export function ForecastRun({ initialN = 20, initialSeed = 1 }: { initialN?: number; initialSeed?: number }) {
  const { t, tb } = useT();
  const [n, setN] = useState(initialN);
  const [seed, setSeed] = useState(initialSeed);
  const events = useMemo(() => forecastEvents(FORECAST_SEED + seed, n), [n, seed]);
  const scores = useMemo(() => Object.fromEntries(RULE_KEYS.map((r) => [r, meanScores(r, events)])) as Record<RuleKey, Record<ForecasterKey, number>>, [events]);
  const winner = (r: RuleKey) => FORECASTER_KEYS.reduce((a, b) => (scores[r][b] > scores[r][a] ? b : a));
  const happened = events.filter((e) => e.y === 1).length;
  return (
    <div className="space-y-2 border border-line p-3" data-forecast={`${n}|${seed}|${happened}|${RULE_KEYS.map((r) => `${r}:${winner(r)}`).join(";")}`}>
      <div className="flex flex-wrap items-end gap-4 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("events per run", "每次运行的事件数")}</span>
          <select className={selectClass} value={n} onChange={(e) => setN(Number(e.target.value))}>
            {FORECAST_NS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </label>
        <div className="w-48">
          <Slider label={t("run (seed)", "运行（种子）")} value={seed} min={1} max={FORECAST_RUNS} step={1} onChange={(v) => setSeed(Math.round(v))} format={(v) => String(v)} />
        </div>
      </div>
      <p className="font-mono text-xs">{t(`${n} events, each with a true probability π drawn uniformly from 0.05 to 0.95; ${happened} of them happened`, `${n} 个事件，每个的真实概率 π 从 0.05 到 0.95 均匀抽取；其中 ${happened} 个发生了`)}</p>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-44 pr-3 font-normal">{t("forecaster", "预报者")}</th>
              {RULE_KEYS.map((r) => (
                <th key={r} className="pr-3 font-normal">
                  {tb(RULE_NAMES[r])}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {FORECASTER_KEYS.map((f) => (
              <tr key={f} className="border-t border-line">
                <td className="pr-3">{tb(FORECASTER_NAMES[f])}</td>
                {RULE_KEYS.map((r) => (
                  <td key={r} className={`pr-3 ${winner(r) === f ? "text-accent" : ""}`}>
                    {f3(scores[r][f])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("mean score per event; the best forecaster under each rule is highlighted", "每个事件的平均得分；每种规则下得分最高的预报者被高亮")}</p>
    </div>
  );
}

/** The best report under each rule, and how often honesty wins on a finite run. */
export function ScoringTable() {
  const { t, tb } = useT();
  const q20 = WINS_RECORDED.find((r) => r[0] === "quadratic" && r[1] === 20)!;
  return (
    <div className="space-y-3" data-scoring-table={SCORE_RECORDED.map((r) => `${r[0]}${r[1]}:${r[2]}-${r[3]}/${r[4]}`).join(" ")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("belief p", "信念 p")}</th>
              {RULE_KEYS.map((r) => (
                <th key={r} className="min-w-28 pr-3 font-normal">
                  {tb(RULE_NAMES[r])}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[0.5, 0.6, 0.7, 0.8, 0.9, 0.95].map((p) => (
              <tr key={p} className="border-t border-line">
                <td className="pr-3">{p}</td>
                {RULE_KEYS.map((r) => {
                  const row = SCORE_RECORDED.find((x) => x[0] === p && x[1] === r)!;
                  return (
                    <td key={r} className={`pr-3 ${row[4] > 0 ? "text-warn" : ""}`}>
                      {row[2] === row[3] ? row[2] : t("any", "任意")} {row[4] > 0 ? t(`(honesty −${row[4]})`, `（诚实 −${row[4]}）`) : ""}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("each cell: the best report for that belief, and in brackets what reporting the belief itself loses in expected score", "每格：该信念下的最佳报告，括号中是如实报告信念所损失的期望得分")}</p>
      <div className="overflow-x-auto" data-scoring-wins={WINS_RECORDED.map((r) => `${r[0]}${r[1]}:${r[2]}/${r[3]}/${r[4]}`).join(" ")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("rule", "规则")}</th>
              <th className="pr-3 font-normal">{t("events", "事件数")}</th>
              {(["sharpened", "extreme", "hedged"] as const).map((f) => (
                <th key={f} className="min-w-28 pr-3 font-normal">
                  {t(`honest beats ${f}`, `诚实胜过${{ sharpened: "锐化", extreme: "极端", hedged: "保守" }[f]}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {WINS_RECORDED.map((r) => (
              <tr key={`${r[0]}${r[1]}`} className="border-t border-line">
                <td className="pr-3">{r[1] === 20 ? tb(RULE_NAMES[r[0]]) : ""}</td>
                <td className="pr-3">{r[1]}</td>
                {[r[2], r[3], r[4]].map((w, i) => (
                  <td key={i} className={`pr-3 ${w < FORECAST_RUNS / 2 ? "text-warn" : ""}`}>
                    {w} / {FORECAST_RUNS}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t(`${FORECAST_RUNS} seeded runs (seeds ${FORECAST_SEED + 1}–${FORECAST_SEED + FORECAST_RUNS}) at each size; the same events for all four forecasters`, `每种规模 ${FORECAST_RUNS} 次带种子的运行（种子 ${FORECAST_SEED + 1}–${FORECAST_SEED + FORECAST_RUNS}）；四个预报者面对相同的事件`)}</p>
      <p className="text-sm">
        {t(
          `Properness is a promise about expectations, not about every run. Under the quadratic rule the honest forecaster beats the sharpened one in only ${q20[2]} of ${FORECAST_RUNS} runs of 20 events, and in all of them at 500. The linear rule ranks the forecasters backwards: the extreme forecaster, who always says 0 or 1, beats the honest one in almost every run, so a linear score would teach forecasters to overstate their confidence. Under the logarithmic rule a single confident miss costs ln 0 = −∞, which is why the extreme forecaster loses every log run in which one of its certain forecasts fails; that harshness is the price of the rule's link to information (the expected log score is minus the cross-entropy).`,
          `恰当性是关于期望的承诺，而不是关于每一次运行。在二次规则下，在 20 个事件的运行中，诚实的预报者只在 ${FORECAST_RUNS} 次中的 ${q20[2]} 次胜过锐化的预报者，而在 500 个事件时每次都胜过。线性规则把预报者的排名弄反了：总说 0 或 1 的极端预报者几乎每次都胜过诚实的预报者，所以线性得分会教预报者夸大信心。在对数规则下，一次自信的失误代价是 ln 0 = −∞，所以只要极端预报者某个确定的预报落空，它在那次对数运行中就输了；这种严厉是该规则与信息联系的代价（期望对数得分是交叉熵（cross-entropy）的相反数）。`,
        )}
      </p>
    </div>
  );
}

/** Proper scoring rules. */
export function ScoringRulesLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const lin = bestReport("linear", 0.7);
  return (
    <div className="space-y-3" data-scoring-lab>
      <h3 className="font-medium">{t("Rewarding honest probabilities: proper scoring rules", "奖励诚实的概率：恰当评分规则（proper scoring rules）")}</h3>
      <p className="text-sm">
        {t(
          "Decision theory needs probabilities, and often they come from someone else: a forecaster, an expert, a model. If they are paid by a score S(q, outcome) for reporting q, they will report whatever maximises their expected score under their own belief p. A scoring rule is proper when that is q = p, so the incentive and the truth agree. Here a forecaster believes p and chooses q; the expected score under each rule is computed exactly, and the best report is found by searching every q in steps of 0.001.",
          "决策理论需要概率，而这些概率常常来自别人：预报者、专家或模型。如果他们因报告 q 而按得分 S(q, 结果) 获得报酬，他们会报告在自己信念 p 下使期望得分最大的值。当这个值是 q = p 时，评分规则就是恰当的，激励与真相一致。这里预报者相信 p 并选择 q；每种规则下的期望得分都精确计算，最佳报告通过以 0.001 为步长搜索每个 q 得到。",
        )}
      </p>
      <ScoreExplorer />
      <ForecastRun />
      <Predict
        question={{
          en: "You believe an event has probability 0.7 and will be paid by the linear score: q if it happens, 1 − q if not. Which report maximises your expected payment?",
          zh: "你相信一个事件的概率是 0.7，并将按线性得分获得报酬：发生则得 q，不发生则得 1 − q。哪个报告使你的期望报酬最大？",
        }}
        options={[
          { en: "0.7, the truth", zh: "0.7，即真话" },
          { en: "1", zh: "1" },
          { en: "0.85, a little above the truth", zh: "0.85，比真话略高" },
        ]}
        answer={lin.first === 0.7 ? 0 : lin.first === 1 ? 1 : 2}
        explanation={{
          en: `Reporting 1. The expected score is 0.7q + 0.3(1 − q) = 0.3 + 0.4q, a straight line that rises all the way to q = 1, where it is 0.7. Telling the truth earns 0.7 × 0.7 + 0.3 × 0.3 = 0.58, ${lin.lossFromTruth.toFixed(2)} less. The quadratic and logarithmic rules curve back down after q = p, which is what makes them proper.`,
          zh: `报告 1。期望得分是 0.7q + 0.3(1 − q) = 0.3 + 0.4q，一条一直上升到 q = 1 的直线，在那里为 0.7。说真话得 0.7 × 0.7 + 0.3 × 0.3 = 0.58，少 ${lin.lossFromTruth.toFixed(2)}。二次和对数规则在 q = p 之后会弯回向下，这正是它们恰当的原因。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <ScoringTable />}
    </div>
  );
}
