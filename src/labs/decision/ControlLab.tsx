"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { controlEU, controlRow, controlTable, perfectInfoEU, TEST_TREAT, type TestTreatParams } from "@/lib/algorithms/decisionNetwork";
import { POLICY_NAMES } from "./DecisionNetwork";

const f2 = (x: number) => x.toFixed(2);
const f3 = (x: number) => x.toFixed(3);

/** Value of perfect information and value of control for Disease, for adjustable network parameters. */
export function ControlExplorer({ initialPrior = TEST_TREAT.prior }: { initialPrior?: number }) {
  const { t } = useT();
  const [prior, setPrior] = useState(initialPrior);
  const [sens, setSens] = useState(TEST_TREAT.sensitivity);
  const [fp, setFp] = useState(TEST_TREAT.falsePositive);
  const [cost, setCost] = useState(TEST_TREAT.testCost);
  const params: TestTreatParams = { ...TEST_TREAT, prior, sensitivity: sens, falsePositive: fp, testCost: cost };
  const r = controlRow(params);
  const info = perfectInfoEU(params);
  const ctrl = controlEU(params);
  const curve = useMemo(() => Array.from({ length: 50 }, (_, i) => controlRow({ ...TEST_TREAT, sensitivity: sens, falsePositive: fp, testCost: cost, prior: (i + 1) / 100 })), [sens, fp, cost]);
  const chart = curve.map((c) => ({ prior: c.prior, vpi: c.vpi, voc: c.voc, test: c.test }));
  const name = t(POLICY_NAMES[r.baseKey][0], POLICY_NAMES[r.baseKey][1]);
  return (
    <div className="space-y-2 border border-line p-3" data-control={`${f2(prior)}|${f2(sens)}|${f2(fp)}|${cost}|${f3(r.base)}|${f3(info)}|${f3(ctrl.eu)}|${f3(r.vpi)}|${f3(r.voc)}`}>
      <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        <Slider label={t("P(disease)", "P(患病)")} value={prior} min={0.01} max={0.5} step={0.01} onChange={setPrior} format={f2} />
        <Slider label={t("P(positive | disease)", "P(阳性 | 患病)")} value={sens} min={0.5} max={1} step={0.01} onChange={setSens} format={f2} />
        <Slider label={t("P(positive | healthy)", "P(阳性 | 健康)")} value={fp} min={0} max={0.5} step={0.01} onChange={setFp} format={f2} />
        <Slider label={t("test cost", "检测成本")} value={cost} min={0} max={10} step={0.5} onChange={setCost} format={(v) => v.toFixed(1)} />
      </div>
      <ul className="space-y-0.5 font-mono text-[12px]">
        <li>{t(`as it is: the best policy is "${name}", worth ${f3(r.base)}`, `现状：最好的策略是“${name}”，价值 ${f3(r.base)}`)}</li>
        <li>{t(`Disease observed for free before deciding: ${f3(info)}, so the value of perfect information is ${f3(r.vpi)}`, `在决策前免费观察到“患病”：${f3(info)}，所以完全信息价值为 ${f3(r.vpi)}`)}</li>
        <li>{t(`Disease set by a free intervention (to ${ctrl.sick ? "sick" : "healthy"}): ${f3(ctrl.eu)}, so the value of control is ${f3(r.voc)}`, `通过免费干预设定“患病”（设为${ctrl.sick ? "患病" : "健康"}）：${f3(ctrl.eu)}，所以控制价值为 ${f3(r.voc)}`)}</li>
        <li>{t(`for comparison, the test itself is worth ${f3(r.test)} before its cost`, `作为对比，检测本身在不计成本时价值 ${f3(r.test)}`)}</li>
      </ul>
      <figure className="space-y-1">
        <figcaption className="font-mono text-[11px] text-muted">{t("value of perfect information, value of control, and the test's worth against P(disease), for the current test", "完全信息价值、控制价值，以及检测的价值随 P(患病) 的变化（当前检测参数）")}</figcaption>
        <div className="h-56 border border-line bg-surface/50 p-2">
          <ResponsiveContainer>
            <LineChart data={chart} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Value of information and value of control", "信息价值与控制价值")} desc={t("For P(disease) from 0.01 to 0.5: the value of perfect information about Disease, the value of controlling it, and the test's worth before its cost; the dashed line marks the chosen prior." + CHART_KEYS.en, "P(患病) 从 0.01 到 0.5：关于“患病”的完全信息价值、控制它的价值，以及检测在不计成本时的价值；虚线标出所选的先验。" + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
              <XAxis dataKey="prior" type="number" domain={[0, 0.5]} ticks={[0, 0.1, 0.2, 0.3, 0.4, 0.5]} stroke="var(--muted)" fontSize={11} label={{ value: t("P(disease)", "P(患病)"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
              <YAxis stroke="var(--muted)" fontSize={11} width={36} />
              <Tooltip {...tooltipStyle} formatter={(v) => f3(Number(v))} labelFormatter={(l) => t(`P(disease) = ${f2(Number(l))}`, `P(患病) = ${f2(Number(l))}`)} />
              <Legend verticalAlign="top" height={24} wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
              <ReferenceLine x={prior} stroke="var(--muted)" strokeDasharray="3 3" />
              <Line type="linear" dataKey="voc" name={t("value of control", "控制价值")} stroke="var(--series-2)" strokeWidth={2} dot={false} isAnimationActive={false} />
              <Line type="linear" dataKey="vpi" name={t("value of perfect information", "完全信息价值")} stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
              <Line type="linear" dataKey="test" name={t("the test's worth", "检测的价值")} stroke="var(--muted)" strokeDasharray="4 3" strokeWidth={1.5} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </figure>
    </div>
  );
}

/** Both values at several priors, for the default test and a much more accurate one. */
export function ControlTable() {
  const { t } = useT();
  const sets = [
    { key: "default", label: t(`default test (${TEST_TREAT.sensitivity}, ${TEST_TREAT.falsePositive})`, `默认检测（${TEST_TREAT.sensitivity}，${TEST_TREAT.falsePositive}）`), rows: controlTable() },
    { key: "accurate", label: t("accurate test (0.99, 0.01)", "准确的检测（0.99，0.01）"), rows: controlTable({ ...TEST_TREAT, sensitivity: 0.99, falsePositive: 0.01 }) },
  ];
  return (
    <div className="space-y-2" data-control-table={sets.map((s) => s.rows.map((r) => `${s.key}-${r.prior}:${f2(r.base)}/${f2(r.vpi)}/${f2(r.voc)}/${f2(r.test)}`).join(";")).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("test", "检测")}</th>
              <th className="pr-3 font-normal">{t("P(disease)", "P(患病)")}</th>
              <th className="pr-3 font-normal">{t("best policy", "最好的策略")}</th>
              <th className="pr-3 font-normal">{t("its value", "其价值")}</th>
              <th className="pr-3 font-normal">{t("value of information", "信息价值")}</th>
              <th className="pr-3 font-normal">{t("value of control", "控制价值")}</th>
              <th className="font-normal">{t("test's worth", "检测的价值")}</th>
            </tr>
          </thead>
          <tbody>
            {sets.flatMap((s) =>
              s.rows.map((r) => (
                <tr key={`${s.key}-${r.prior}`} className="border-t border-line">
                  <td className="min-w-36 pr-3">{s.label}</td>
                  <td className="pr-3">{r.prior}</td>
                  <td className="pr-3">{t(POLICY_NAMES[r.baseKey][0], POLICY_NAMES[r.baseKey][1])}</td>
                  <td className="pr-3">{f2(r.base)}</td>
                  <td className="pr-3">{f2(r.vpi)}</td>
                  <td className="pr-3">{f2(r.voc)}</td>
                  <td>{f2(r.test)}</td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Test cost ${TEST_TREAT.testCost}; the test's accuracy is written as (P(positive | disease), P(positive | healthy)); value of information and value of control are for Disease, measured against the best policy with the real test available; the test's worth is before its cost`,
          `检测成本 ${TEST_TREAT.testCost}；检测的准确度写作 (P(阳性 | 患病), P(阳性 | 健康))；信息价值和控制价值都针对“患病”，以能使用真实检测时最好的策略为基准；检测的价值不计成本`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "Here the gap between the two is always 30 × P(disease): perfect information still leaves the sick patients sick, treated at 70, while control makes them healthy and untreated at 100. Value of control is never below value of information when the intervention is free, because whatever you would do after observing a value, you could do after setting the best value. A better test raises what the test is worth and so lowers both values in the table wherever the test is used, because they are measured against a world that already has that test: with the accurate test, perfect information adds about 2 or less at every prior. Neither number is a price you would pay in practice; each is an upper bound, for an observation that cannot be wrong and an intervention that always works.",
          "这里两者之差总是 30 × P(患病)：完全信息仍然让患者患病，治疗后为 70，而控制让他们健康且不需治疗，为 100。干预免费时，控制价值从不低于信息价值，因为观察到某个值之后你会做的任何事，在设定最好的值之后同样可以做。更好的检测提高了检测本身的价值，因而在用到检测的地方降低了表中这两个价值，因为它们是相对于已经有这个检测的世界来衡量的：用准确的检测时，在每个先验下完全信息最多只多带来大约 2。这两个数都不是你在实践中会付的价钱；它们都是上界，针对的是不会出错的观察和总能奏效的干预。",
        )}
      </p>
    </div>
  );
}

/** Value of control: what it is worth to set a variable instead of just observing it. */
export function ControlLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="space-y-3 border-t border-line pt-4" data-control-lab>
      <h3 className="font-medium">{t("Knowing against choosing: value of information and value of control", "知道与选择：信息价值与控制价值")}</h3>
      <p className="text-sm">
        {t(
          "The value of perfect information about a chance variable is how much better the best policy does if the variable is observed, for free, before the decisions, compared with the best policy without that observation. The value of control asks a different question: how much better it does if the variable is turned into a decision, so that you can set it, for example by an intervention that prevents the disease. In the test-and-treat network, Disease has no parents, so controlling it means choosing its value with no information at all. Both are computed by solving the changed network and subtracting the value of the original one.",
          "关于一个随机变量的完全信息价值（value of perfect information），是在决策之前免费观察到这个变量时，最好的策略比没有这个观察时最好的策略好多少。控制价值（value of control）问的是另一个问题：如果把这个变量变成一个决策、让你可以设定它（例如通过预防疾病的干预），会好多少。在检测与治疗网络中，“患病”没有父节点，所以控制它就是在毫无信息的情况下选择它的值。两者都通过求解改动后的网络、再减去原网络的价值来计算。",
        )}
      </p>
      <Predict
        question={{
          en: "Default network, P(disease) = 0.1, where the best policy (test, treat if positive) is worth 92.5. Which is worth more: observing Disease for free before deciding, or being able to set it for free?",
          zh: "默认网络，P(患病) = 0.1，此时最好的策略（检测、阳性才治疗）价值 92.5。哪个更值钱：在决策前免费观察到“患病”，还是能免费设定它？",
        }}
        options={[
          { en: "Observing it", zh: "观察它" },
          { en: "Setting it", zh: "设定它" },
          { en: "They are worth the same: either way you know whether the patient is sick", zh: "两者一样：无论哪种你都知道病人是否患病" },
        ]}
        answer={1}
        explanation={{
          en: "Setting it: the value of control is 100 − 92.5 = 7.5, the value of perfect information 97 − 92.5 = 4.5. Knowing that a patient is sick lets you treat them, which is worth 70 rather than 0, but they are still sick; setting Disease to healthy gives 100 for everyone. The difference, 3, is 0.1 × (100 − 70).",
          zh: "设定它：控制价值为 100 − 92.5 = 7.5，完全信息价值为 97 − 92.5 = 4.5。知道病人患病可以让你治疗，得到 70 而不是 0，但病人仍然患病；把“患病”设为健康则让每个人都得到 100。两者之差 3 等于 0.1 × (100 − 70)。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <ControlExplorer />
          <ControlTable />
        </>
      )}
    </div>
  );
}
