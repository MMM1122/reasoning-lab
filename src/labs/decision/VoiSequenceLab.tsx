"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { Slider } from "@/components/simulation/StatePanel";
import { actNow, expectedTests, myopicPolicy, oneTestValue, optimalPolicy, SICK_COST, TREAT_COST, VOI_ACCURACY, VOI_COSTS, VOI_PRIORS, VOI_TESTS, type PolicyNode } from "@/lib/algorithms/voiSequence";

/** voiTable() rounded to 3 decimals: [prior, cost, EU no tests, EU myopic, EU optimal, mean tests myopic, mean tests optimal]; recomputed by a unit test. */
export const VOI_RECORDED: [number, number, number, number, number, number, number][] = [
  [0.01, 0.5, -1, -1, -1, 0, 0],
  [0.02, 0.5, -2, -2, -1.789, 0, 1.264],
  [0.04, 0.5, -4, -2.618, -2.618, 1.384, 1.384],
  [0.08, 0.5, -8, -3.837, -3.666, 1.408, 2.32],
  [0.15, 0.5, -10, -5.379, -4.948, 1.87, 2.32],
  [0.3, 0.5, -10, -10, -7.41, 0, 1.62],
  [0.01, 1, -1, -1, -1, 0, 0],
  [0.02, 1, -2, -2, -2, 0, 0],
  [0.04, 1, -4, -4, -3.304, 0, 1.224],
  [0.08, 1, -8, -4.541, -4.541, 1.408, 1.408],
  [0.15, 1, -10, -6.314, -6.108, 1.87, 2.32],
  [0.3, 1, -10, -10, -8.22, 0, 1.62],
  [0.01, 2, -1, -1, -1, 0, 0],
  [0.02, 2, -2, -2, -2, 0, 0],
  [0.04, 2, -4, -4, -4, 0, 0],
  [0.08, 2, -8, -6.08, -5.949, 1, 1.408],
  [0.15, 2, -10, -7.9, -7.9, 1, 1],
  [0.3, 2, -10, -10, -9.84, 0, 1.62],
];

const f2 = (x: number) => x.toFixed(2);
const f3 = (x: number) => (Math.abs(x) < 5e-4 ? "0.000" : x.toFixed(3));
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;

/** Myopic and non-myopic value of information for a sequence of tests. */
export function VoiSequenceLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const one = oneTestValue(0.04, VOI_ACCURACY);
  const row = VOI_RECORDED.find((r) => r[0] === 0.04 && r[1] === 1)!;
  return (
    <div className="space-y-3" data-voiseq-lab>
      <h3 className="font-medium">{t("Value of information, one test at a time or looking ahead", "信息价值（value of information）：一次只看一个测试，还是向前看")}</h3>
      <p className="text-sm">
        {t(
          `A patient may be sick. Treating costs ${TREAT_COST} whether or not they are (a sick patient is cured); not treating costs ${SICK_COST} if they are sick and nothing otherwise, so treatment is best once P(sick) passes ${TREAT_COST / SICK_COST}. Before deciding, the doctor may run up to ${VOI_TESTS} tests, one after another, each costing c and each right with probability a, independently given the disease. A myopic agent values one test at a time: it runs a test only if the expected gain from that single result, E[best EU after the result] − best EU now, exceeds c. A non-myopic agent plans the whole sequence by dynamic programming over what it will believe after each result, so it can pay for a test whose value lies in the tests it makes possible.`,
          `一位病人可能患病。无论是否患病，治疗都花费 ${TREAT_COST}（患病者会被治愈）；不治疗时患病花费 ${SICK_COST}，否则不花费，所以 P(患病) 超过 ${TREAT_COST / SICK_COST} 时治疗最好。决定之前，医生可以依次做最多 ${VOI_TESTS} 次测试，每次花费 c，每次以概率 a 正确，在给定疾病时相互独立。短视（myopic）的智能体一次只评估一个测试：只有当这一个结果带来的期望收益 E[结果后的最佳 EU] − 现在的最佳 EU 超过 c 时，它才做测试。非短视的智能体用动态规划规划整个测试序列，考虑每个结果之后自己会相信什么，所以它会为一个价值在于它让后续测试成为可能的测试付费。`,
        )}
      </p>
      <VoiExplorer />
      <Predict
        question={{
          en: `P(sick) = 4%, tests ${Math.round(VOI_ACCURACY * 100)}% accurate costing 1 each, up to ${VOI_TESTS} tests. One test is worth ${f2(one)} before its cost, less than the 1 it costs, so a myopic agent decides without testing. Is testing worth it?`,
          zh: `P(患病) = 4%，测试准确率 ${Math.round(VOI_ACCURACY * 100)}%，每次花费 1，最多 ${VOI_TESTS} 次。一次测试在扣除成本前价值 ${f2(one)}，低于它的成本 1，所以短视的智能体不做测试就决定。测试值得吗？`,
        }}
        options={[
          { en: "No: if one test is not worth its cost, neither is a sequence", zh: "不值得：一次测试不值它的成本，一串测试也不值" },
          { en: "Yes: a planned sequence is worth more than it costs", zh: "值得：规划好的一串测试的价值超过成本" },
        ]}
        answer={row[4] > row[3] + 1e-9 ? 1 : 0}
        explanation={{
          en: `Yes. Without tests the best is to wait, EU = ${f2(row[2])}. The optimal plan tests first, and after a positive result (P(sick) rises to ${pct(0.032 / 0.224)}) tests again before treating, EU = ${f2(row[4])} with ${f2(row[6])} tests on average. The first test is worth little on its own because a single positive result barely crosses the treatment threshold; its value comes from making the second test informative. A myopic agent cannot see that and keeps EU = ${f2(row[3])}.`,
          zh: `值得。不做测试时最好是等待，EU = ${f2(row[2])}。最优计划先做一次测试，结果阳性后（P(患病) 升到 ${pct(0.032 / 0.224)}）再测一次才决定是否治疗，EU = ${f2(row[4])}，平均做 ${f2(row[6])} 次测试。第一次测试单独看价值不大，因为一个阳性结果只是刚好越过治疗阈值；它的价值来自让第二次测试变得有信息量。短视的智能体看不到这一点，停留在 EU = ${f2(row[3])}。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <VoiTable />}
    </div>
  );
}

function PolicyTree({ node, depth = 0 }: { node: PolicyNode; depth?: number }) {
  const { t } = useT();
  const act = (c: "treat" | "wait") => (c === "treat" ? t("treat", "治疗") : t("wait (do not treat)", "等待（不治疗）"));
  if (node.choice !== "test")
    return (
      <span>
        {act(node.choice)} <span className="text-muted">({t("P(sick)", "P(患病)")} {pct(node.belief)}, EU {f2(node.value)})</span>
      </span>
    );
  return (
    <span>
      <span className="text-warn">{t("test", "测试")}</span> <span className="text-muted">({t("P(sick)", "P(患病)")} {pct(node.belief)}, {t("one test worth", "单次测试价值")} {f2(node.oneTest)})</span>
      <ul className="ml-4 list-none border-l border-line pl-2">
        <li>
          + ({pct(node.pPos!)}): <PolicyTree node={node.pos!} depth={depth + 1} />
        </li>
        <li>
          − ({pct(1 - node.pPos!)}): <PolicyTree node={node.neg!} depth={depth + 1} />
        </li>
      </ul>
    </span>
  );
}

/** The two agents' policies for adjustable prior, accuracy, cost and number of tests. */
export function VoiExplorer({ initialPrior = 0.04, initialCost = 1 }: { initialPrior?: number; initialCost?: number }) {
  const { t } = useT();
  const [prior, setPrior] = useState(initialPrior);
  const [accuracy, setAccuracy] = useState(VOI_ACCURACY);
  const [cost, setCost] = useState(initialCost);
  const [tests, setTests] = useState(VOI_TESTS);
  const opt = useMemo(() => optimalPolicy(prior, tests, accuracy, cost), [prior, tests, accuracy, cost]);
  const myo = useMemo(() => myopicPolicy(prior, tests, accuracy, cost), [prior, tests, accuracy, cost]);
  const none = actNow(prior);
  const gap = opt.value - myo.value;
  return (
    <div className="space-y-2 border border-line p-3" data-voiseq={`${prior.toFixed(2)}|${accuracy.toFixed(2)}|${cost.toFixed(1)}|${tests}|${f3(none)}|${f3(myo.value)}|${f3(opt.value)}|${f3(expectedTests(opt))}`}>
      <div className="grid gap-3 sm:grid-cols-4">
        <Slider label={t("P(sick)", "P(患病)")} value={prior} min={0.01} max={0.5} step={0.01} onChange={setPrior} format={f2} />
        <Slider label={t("test accuracy a", "测试准确率 a")} value={accuracy} min={0.55} max={0.99} step={0.01} onChange={setAccuracy} format={f2} />
        <Slider label={t("cost per test c", "每次测试成本 c")} value={cost} min={0.1} max={5} step={0.1} onChange={setCost} format={(v) => v.toFixed(1)} />
        <Slider label={t("tests available N", "可用测试数 N")} value={tests} min={1} max={4} onChange={setTests} />
      </div>
      <table className="font-mono text-xs">
        <thead>
          <tr className="text-left text-muted">
            <th className="pr-4 font-normal">{t("agent", "智能体")}</th>
            <th className="pr-4 font-normal">{t("expected utility", "期望效用")}</th>
            <th className="pr-4 font-normal">{t("tests on average", "平均测试次数")}</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-t border-line">
            <td className="pr-4">{t("no tests", "不测试")}</td>
            <td className="pr-4">{f2(none)}</td>
            <td className="pr-4">0.00</td>
          </tr>
          <tr className="border-t border-line">
            <td className="pr-4">{t("myopic", "短视")}</td>
            <td className="pr-4">{f2(myo.value)}</td>
            <td className="pr-4">{f2(expectedTests(myo))}</td>
          </tr>
          <tr className="border-t border-line">
            <td className="pr-4">{t("optimal (looks ahead)", "最优（向前看）")}</td>
            <td className={`pr-4 ${gap > 1e-9 ? "text-accent" : ""}`}>{f2(opt.value)}</td>
            <td className="pr-4">{f2(expectedTests(opt))}</td>
          </tr>
        </tbody>
      </table>
      <div className="grid gap-3 font-mono text-xs md:grid-cols-2">
        <div>
          <p className="text-muted">{t("optimal policy", "最优策略")}</p>
          <PolicyTree node={opt} />
        </div>
        <div>
          <p className="text-muted">{t("myopic policy", "短视策略")}</p>
          <PolicyTree node={myo} />
        </div>
      </div>
      <p className="text-sm">
        {gap > 1e-9
          ? t(
              `Looking ahead is worth ${f2(gap)} here. ${myo.choice !== "test" ? `At the start one test is worth ${f2(myo.oneTest)}, ${myo.oneTest <= cost ? "no more than" : "more than"} its cost of ${cost.toFixed(1)}, so the myopic agent stops at once, while the optimal plan tests because of what the later tests can then add.` : "Both agents start by testing, but somewhere down the tree the myopic agent stops where one more test is not worth its cost on its own, though two would be."}`,
              `这里向前看的价值是 ${f2(gap)}。${myo.choice !== "test" ? `开始时一次测试价值 ${f2(myo.oneTest)}，${myo.oneTest <= cost ? "不超过" : "超过"}它的成本 ${cost.toFixed(1)}，所以短视的智能体立即停下，而最优计划会测试，因为之后的测试能带来更多。` : "两个智能体一开始都测试，但在树的某处，短视的智能体在单独一次测试不值其成本、而两次却值得的地方停下了。"}`,
            )
          : t(
              "Here the myopic agent does as well as looking ahead: whenever it stops, no sequence of further tests would pay for itself either. Myopic value of information is a lower bound on the value of testing: when it is positive, testing is worth it, but when it is below the cost, a longer look may still say yes.",
              "这里短视的智能体和向前看的一样好：每当它停下时，任何后续测试序列也都不划算。短视的信息价值是测试价值的下界：它为正时测试值得做，但它低于成本时，看得更远可能仍然会说值得。",
            )}
      </p>
    </div>
  );
}

/** The recorded comparison over priors and costs. */
export function VoiTable() {
  const { t } = useT();
  return (
    <div className="space-y-2" data-voiseq-table={VOI_RECORDED.filter((r) => r[4] > r[3] + 1e-9).map((r) => `${r[0]}@${r[1]}`).join(" ")}>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `expected utility with no tests, with the myopic rule and with the optimal plan, and the mean number of tests each runs; accuracy ${VOI_ACCURACY}, up to ${VOI_TESTS} tests, priors ${VOI_PRIORS.join(", ")}, costs ${VOI_COSTS.join(", ")}`,
          `不测试、按短视规则和按最优计划的期望效用，以及各自平均做的测试次数；准确率 ${VOI_ACCURACY}，最多 ${VOI_TESTS} 次测试，先验 ${VOI_PRIORS.join("、")}，成本 ${VOI_COSTS.join("、")}`,
        )}
      </p>
      <div className="overflow-x-auto">
        <table className="min-w-max font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">{t("cost c", "成本 c")}</th>
              <th className="pr-3 font-normal">{t("P(sick)", "P(患病)")}</th>
              <th className="pr-3 font-normal">{t("no tests", "不测试")}</th>
              <th className="pr-3 font-normal">{t("myopic", "短视")}</th>
              <th className="pr-3 font-normal">{t("optimal", "最优")}</th>
              <th className="pr-3 font-normal">{t("tests, myopic", "测试次数，短视")}</th>
              <th className="pr-3 font-normal">{t("tests, optimal", "测试次数，最优")}</th>
            </tr>
          </thead>
          <tbody>
            {VOI_RECORDED.map((r) => (
              <tr key={`${r[1]}-${r[0]}`} className={`border-t border-line ${r[4] > r[3] + 1e-9 ? "text-warn" : ""}`}>
                <td className="pr-3">{r[1]}</td>
                <td className="pr-3">{r[0]}</td>
                <td className="pr-3">{f2(r[2])}</td>
                <td className="pr-3">{f2(r[3])}</td>
                <td className="pr-3">{f2(r[4])}</td>
                <td className="pr-3">{f2(r[5])}</td>
                <td className="pr-3">{f2(r[6])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          "Rows in amber are where looking ahead pays. Two patterns stand out. Below the treatment threshold (P(sick) 2% to 4%), one positive result barely moves the decision (at 2% it cannot move it at all, raising P(sick) only to 7.5%), so one test's myopic value is zero or small, yet the plan “test, and after a positive result test again” is worth its cost. Well above the threshold (30%), one negative result only just tips the decision (P(sick) falls to 9.7%), so one test is worth 0.20 on its own, but the plan “treat unless two tests come back negative” gains 1.78 after paying for its tests. The myopic rule never tests more than the optimal plan here and is never better; where it does test, it often stops one test too early. Myopic value of information is what most textbook systems compute, because the non-myopic calculation grows exponentially with the number of tests; this example is small enough to do both.",
          "琥珀色的行是向前看有回报的地方。有两种模式很突出。在治疗阈值下方（P(患病) 2% 到 4%），一个阳性结果几乎不改变决定（在 2% 时完全不能改变，P(患病) 只升到 7.5%），所以一次测试的短视价值为零或很小，但“测试，阳性后再测一次”的计划值得它的成本。远高于阈值时（30%），一个阴性结果只是刚好扭转决定（P(患病) 降到 9.7%），所以一次测试单独只值 0.20，但“除非两次测试都阴性否则治疗”的计划在付完测试费用后还多得 1.78。这里短视规则做的测试从不比最优计划多，也从不更好；它测试时往往早停一步。大多数教科书系统计算的是短视信息价值，因为非短视的计算随测试数指数增长；这个例子小到两者都能算。",
        )}
      </p>
    </div>
  );
}
