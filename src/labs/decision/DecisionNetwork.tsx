"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { allPolicies, backward, rankPolicies, TEST_TREAT, testWorth, type PolicyRow, type TestTreatParams } from "@/lib/algorithms/decisionNetwork";

const f2 = (x: number) => x.toFixed(2);
const f1 = (x: number) => x.toFixed(1);

/** Policy names in both languages, keyed by policyKey. */
export const POLICY_NAMES: Record<string, [string, string]> = {
  "no test, treat": ["no test, treat", "不检测，治疗"],
  "no test, don't treat": ["no test, don't treat", "不检测，不治疗"],
  "test, always treat": ["test, always treat", "检测，总是治疗"],
  "test, treat if positive": ["test, treat if positive", "检测，阳性才治疗"],
  "test, treat if negative": ["test, treat if negative", "检测，阴性才治疗"],
  "test, never treat": ["test, never treat", "检测，从不治疗"],
};

/** The network drawn: chance nodes as ovals, decisions as rectangles, the utility as a diamond; dashed arcs carry information into a decision. */
function NetworkDiagram() {
  const { t } = useT();
  const node = "fill-[var(--surface)] stroke-[var(--accent-2)]";
  const label = (x: number, y: number, s: string) => (
    <text x={x} y={y + 4} textAnchor="middle" fontSize={11} fill="var(--text)" fontFamily="var(--font-mono)">
      {s}
    </text>
  );
  return (
    <svg viewBox="0 0 360 176" className="w-full max-w-md" role="img" aria-label={t("Decision network: Disease and Test point to Result; Treat sees Test and Result (dashed information arcs); Disease, Treat and the test's cost (from Test) point to the utility U.", "决策网络：患病与检测指向结果；治疗能看到检测与结果（虚线信息弧）；患病、治疗与检测的成本（来自检测）指向效用 U。")}>
      <defs>
        <marker id="dn-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0,0 L10,5 L0,10 z" fill="var(--muted)" />
        </marker>
      </defs>
      {[
        [80, 52, 80, 87, false],
        [204, 46, 124, 95, false],
        [250, 52, 250, 87, true],
        [128, 105, 201, 105, true],
        [100, 51, 160, 133, false],
        [232, 122, 186, 139, false],
      ].map(([x1, y1, x2, y2, info], i) => (
        <line key={i} x1={x1 as number} y1={y1 as number} x2={x2 as number} y2={y2 as number} stroke="var(--muted)" strokeDasharray={info ? "4 3" : undefined} markerEnd="url(#dn-arrow)" />
      ))}
      <path d="M298,40 C345,60 335,150 202,150" fill="none" stroke="var(--muted)" markerEnd="url(#dn-arrow)" />
      <ellipse cx={80} cy={35} rx={48} ry={17} className={node} />
      {label(80, 35, t("Disease", "患病"))}
      <rect x={202} y={18} width={96} height={34} className={node} />
      {label(250, 35, t("Test", "检测"))}
      <ellipse cx={80} cy={105} rx={48} ry={17} className={node} />
      {label(80, 105, t("Result", "结果"))}
      <rect x={202} y={88} width={96} height={34} className={node} />
      {label(250, 105, t("Treat", "治疗"))}
      <polygon points="170,130 200,150 170,170 140,150" className={node} />
      {label(170, 150, "U")}
    </svg>
  );
}

/** Test then treat: the best policy of a small decision network, found by checking every policy and by backward induction. */
export function DecisionNetwork() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const [prior, setPrior] = useState(TEST_TREAT.prior);
  const [sens, setSens] = useState(TEST_TREAT.sensitivity);
  const [fp, setFp] = useState(TEST_TREAT.falsePositive);
  const [cost, setCost] = useState(TEST_TREAT.testCost);
  const params: TestTreatParams = useMemo(() => ({ ...TEST_TREAT, prior, sensitivity: sens, falsePositive: fp, testCost: cost }), [prior, sens, fp, cost]);
  const U = TEST_TREAT.utility;
  return (
    <div className="space-y-3 border-t border-line pt-4" data-decision-network>
      <h3 className="font-medium">{t("Deciding what to find out first: a decision network", "先决定要了解什么：决策网络（decision network）")}</h3>
      <p className="text-sm">
        {t(
          `A decision network adds decision nodes (rectangles) and a utility node (diamond) to a belief network. Here a doctor first decides whether to run a test, which costs ${TEST_TREAT.testCost} utility points, and then whether to treat. The dashed arcs into Treat say what is known when that choice is made: whether the test was run and, if so, its result. A policy gives one decision function per decision: an action for Test, and an action for Treat for each thing it may observe (no test, positive, negative). Utilities: healthy and untreated ${U.healthyNo}, healthy and treated ${U.healthyTreat} (side effects), sick and treated ${U.sickTreat}, sick and untreated ${U.sickNo}.`,
          `决策网络在信念网络上加入决策节点（矩形）和效用节点（菱形）。这里医生先决定是否做检测，检测花费 ${TEST_TREAT.testCost} 个效用点，然后决定是否治疗。指向“治疗”的虚线弧表示做这个选择时已知的信息：是否做了检测，以及做了的话结果如何。一个策略（policy）为每个决策给出一个决策函数：检测一个动作，治疗则对它可能观察到的每种情况（没检测、阳性、阴性）各一个动作。效用：健康且未治疗 ${U.healthyNo}，健康但治疗 ${U.healthyTreat}（副作用），患病且治疗 ${U.sickTreat}，患病未治疗 ${U.sickNo}。`,
        )}
      </p>
      <NetworkDiagram />
      <Predict
        question={{
          en: `P(disease) = ${TEST_TREAT.prior}, the test says positive for ${TEST_TREAT.sensitivity * 100}% of sick patients and ${TEST_TREAT.falsePositive * 100}% of healthy ones, and it costs ${TEST_TREAT.testCost}. Which policy has the highest expected utility?`,
          zh: `P(患病) = ${TEST_TREAT.prior}，检测对 ${TEST_TREAT.sensitivity * 100}% 的患者和 ${TEST_TREAT.falsePositive * 100}% 的健康人报告阳性，花费 ${TEST_TREAT.testCost}。哪个策略的期望效用最高？`,
        }}
        options={[
          { en: "No test, don't treat: 90% of patients are healthy anyway", zh: "不检测，不治疗：反正 90% 的人是健康的" },
          { en: "Test, and treat only if positive", zh: "检测，阳性才治疗" },
          { en: "No test, treat everyone, to be safe", zh: "不检测，所有人都治疗，以防万一" },
        ]}
        answer={1}
        explanation={{
          en: "Test, treat if positive: 92.5, against 90 for treating no one and 88 for treating everyone. A positive result raises P(disease) from 0.1 to 1/3, where treating is worth 83.3 against 66.7; a negative one lowers it to 0.014, where not treating is better. Before its cost the test adds 94.5 − 90 = 4.5, more than the 2 it costs.",
          zh: "检测、阳性才治疗：92.5，对比不治疗任何人的 90 和全部治疗的 88。阳性结果把 P(患病) 从 0.1 提高到 1/3，此时治疗值 83.3，不治疗 66.7；阴性结果把它降到 0.014，此时不治疗更好。不计成本时检测带来 94.5 − 90 = 4.5，大于它的成本 2。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            <Slider label={t("P(disease)", "P(患病)")} value={prior} min={0.01} max={0.5} step={0.01} onChange={setPrior} format={f2} />
            <Slider label={t("P(positive | disease)", "P(阳性 | 患病)")} value={sens} min={0.5} max={1} step={0.01} onChange={setSens} format={f2} />
            <Slider label={t("P(positive | healthy)", "P(阳性 | 健康)")} value={fp} min={0} max={0.5} step={0.01} onChange={setFp} format={f2} />
            <Slider label={t("test cost", "检测成本")} value={cost} min={0} max={10} step={0.5} onChange={setCost} format={f1} />
          </div>
          <NetworkView params={params} />
          <CostChart params={params} />
        </>
      )}
    </div>
  );
}

/** Every distinct policy ranked by expected utility, and the same answer by optimising Treat first. */
export function NetworkView({ params }: { params: TestTreatParams }) {
  const { t } = useT();
  const rows = rankPolicies(params);
  const b = backward(params);
  const name = (r: PolicyRow) => t(POLICY_NAMES[r.key][0], POLICY_NAMES[r.key][1]);
  const obsName = (o: string) => (o === "none" ? t("no test", "没检测") : o === "pos" ? t("positive", "阳性") : t("negative", "阴性"));
  const worth = testWorth(params);
  return (
    <div className="space-y-3" data-dn-policies={rows.map((r) => `${r.key}:${f2(r.eu)}`).join(";")}>
      <div className="overflow-x-auto">
        <table className="min-w-max font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-4 font-normal">{t("policy", "策略")}</th>
              <th className="pr-4 font-normal">{t("expected utility", "期望效用")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.key} className={`border-t border-line ${i === 0 ? "text-solution" : ""}`}>
                <td className="pr-4">{name(r)}</td>
                <td className="pr-4">{f2(r.eu)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          `There are ${allPolicies().length} policies (2 choices of Test × 2³ decision functions for Treat), but a policy that skips the test never sees a result, so policies that differ only there act the same: ${rows.length} distinct ones remain.`,
          `共有 ${allPolicies().length} 个策略（检测 2 种选择 × 治疗的 2³ 个决策函数），但不做检测的策略永远看不到结果，只在那里不同的策略行为相同：剩下 ${rows.length} 个不同的策略。`,
        )}
      </p>
      <div className="overflow-x-auto" data-dn-backward={[...b.noTest.steps, ...b.withTest.steps].map((s) => `${s.obs}:${f2(s.posterior)}|${s.treat ? "T" : "N"}`).join(";") + `|${b.test ? "test" : "no"}`}>
        <table className="min-w-max font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-4 font-normal">{t("observed", "观察到")}</th>
              <th className="pr-4 font-normal">P</th>
              <th className="pr-4 font-normal">{t("P(disease | observed)", "P(患病 | 观察)")}</th>
              <th className="pr-4 font-normal">{t("EU treat", "EU 治疗")}</th>
              <th className="pr-4 font-normal">{t("EU don't treat", "EU 不治疗")}</th>
              <th className="pr-4 font-normal">{t("Treat chooses", "治疗的选择")}</th>
            </tr>
          </thead>
          <tbody>
            {[...b.noTest.steps, ...b.withTest.steps].map((s) => (
              <tr key={s.obs} className="border-t border-line">
                <td className="pr-4">{obsName(s.obs)}</td>
                <td className="pr-4">{f2(s.prob)}</td>
                <td className="pr-4">{s.posterior.toFixed(3)}</td>
                <td className="pr-4">{f2(s.euTreat)}</td>
                <td className="pr-4">{f2(s.euNo)}</td>
                <td className="pr-4">{s.treat ? t("treat", "治疗") : t("don't treat", "不治疗")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm" data-dn-worth={f2(worth)}>
        {t(
          `Backward induction gets the same answer with less work: choose Treat for each observation first, then compare the branches. Without the test the best value is ${f2(b.noTest.value)}; with it, ${f2(b.withTest.value + params.testCost)} before the cost and ${f2(b.withTest.value)} after, so the best first step is ${b.test ? "to test" : "not to test"}. The test is worth at most ${f2(worth)}${worth <= 0 ? ": no result would change the treatment decision" : ""}.`,
          `逆向归纳（backward induction）用更少的工作得到同样的答案：先对每种观察选择治疗，再比较两个分支。不检测时最好的值为 ${f2(b.noTest.value)}；检测时扣除成本前为 ${f2(b.withTest.value + params.testCost)}，扣除后为 ${f2(b.withTest.value)}，所以最好的第一步是${b.test ? "做检测" : "不做检测"}。检测最多值 ${f2(worth)}${worth <= 0 ? "：任何结果都不会改变治疗决定" : ""}。`,
        )}
      </p>
    </div>
  );
}

/** Expected utility of the best policy with the test and of the best without it, against the test's cost. */
export function CostChart({ params }: { params: TestTreatParams }) {
  const { t } = useT();
  const costs = Array.from({ length: 21 }, (_, i) => i / 2);
  const data = costs.map((c) => {
    const b = backward({ ...params, testCost: c });
    return { cost: c, test: Number(f2(b.withTest.value)), none: Number(f2(b.noTest.value)) };
  });
  const worth = testWorth(params);
  return (
    <figure className="space-y-1">
      <figcaption className="font-mono text-[11px] text-muted">{t("best expected utility with and without the test", "做检测与不做检测时的最佳期望效用")}</figcaption>
      <div className="h-56 border border-line bg-surface/50 p-2">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("Best expected utility against the test's cost", "最佳期望效用与检测成本")} desc={t("For each test cost from 0 to 10, the expected utility of the best policy that runs the test and of the best one that does not; the lines cross where the cost equals what the test is worth." + CHART_KEYS.en, "对 0 到 10 的每个检测成本，做检测的最佳策略与不做检测的最佳策略的期望效用；两条线在成本等于检测价值处相交。" + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="cost" type="number" domain={[0, 10]} ticks={[0, 2, 4, 6, 8, 10]} stroke="var(--muted)" fontSize={11} label={{ value: t("test cost", "检测成本"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={["auto", "auto"]} stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Line type="linear" dataKey="test" name={t("best policy with the test", "做检测的最佳策略")} stroke="var(--series-1)" strokeWidth={2} dot={false} />
            <Line type="linear" dataKey="none" name={t("best policy without it", "不做检测的最佳策略")} stroke="var(--series-2)" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm" data-dn-cross={f2(worth)}>
        {worth > 0
          ? t(`The lines cross at a cost of ${f2(worth)}: below it the test pays for itself, above it the best policy skips it.`, `两条线在成本 ${f2(worth)} 处相交：低于它检测物有所值，高于它最佳策略就不做检测。`)
          : t("Here the test is worth nothing at any cost, because no result would change the treatment decision.", "这里检测在任何成本下都毫无价值，因为任何结果都不会改变治疗决定。")}
      </p>
    </figure>
  );
}
