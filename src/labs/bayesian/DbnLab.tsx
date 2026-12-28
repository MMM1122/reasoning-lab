"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { bit, dbnSensorParams, dbnTransitionParams, DBN_SEEDS, DBN_T, hmmSensorParams, hmmTransitionParams, pNext, productJoint, runFilters, simulate } from "@/lib/algorithms/dbn";

/** [n, coupling, mean marginal error, largest, mean total variation, disagree %, error steps 1–10, error steps 41–50, exact mults/step, factored mults/step]; recomputed by a unit test. */
export const DBN_RECORDED: [number, number, number, number, number, number, number, number, number, number][] = [
  [3, 0, 0, 0, 0, 0, 0, 0, 80, 30],
  [3, 0.3, 0.0271, 0.1712, 0.0795, 3.1, 0.0284, 0.0267, 80, 30],
  [3, 0.6, 0.0428, 0.3124, 0.1269, 4.6, 0.0436, 0.0453, 80, 30],
  [3, 0.9, 0.0523, 0.3819, 0.1482, 4.6, 0.0589, 0.0558, 80, 30],
  [6, 0, 0, 0, 0, 0, 0, 0, 1216, 66],
  [6, 0.3, 0.0258, 0.1701, 0.1119, 2.6, 0.0263, 0.027, 1216, 66],
  [6, 0.6, 0.0364, 0.3051, 0.1597, 3.8, 0.035, 0.0369, 1216, 66],
  [6, 0.9, 0.0389, 0.413, 0.1803, 4.3, 0.0393, 0.0378, 1216, 66],
  [10, 0, 0, 0, 0, 0, 0, 0, 31744, 114],
  [10, 0.3, 0.0263, 0.19, 0.1497, 2.8, 0.0275, 0.0272, 31744, 114],
  [10, 0.6, 0.0337, 0.3111, 0.1926, 3.7, 0.0345, 0.0322, 31744, 114],
  [10, 0.9, 0.0276, 0.4209, 0.1801, 3.3, 0.0292, 0.0303, 31744, 114],
];

const NAMES: [string, string, string, string][] = [
  ["Wear", "磨损", "Noise", "噪声"],
  ["Heat", "过热", "Thermometer", "温度计"],
  ["Fault", "故障", "Alarm", "警报"],
];
const T_MAX = 20;
const f3 = (x: number) => x.toFixed(3);

/** Step through exact and factored filtering on a three-variable machine. */
export function DbnExplorer({ initialCoupling = 0.6, initialStep = 3, initialSeed = 1 }: { initialCoupling?: number; initialStep?: number; initialSeed?: number }) {
  const { t } = useT();
  const [c, setC] = useState(initialCoupling);
  const [acc, setAcc] = useState(0.8);
  const [seed, setSeed] = useState(initialSeed);
  const [step, setStep] = useState(initialStep);
  const p = useMemo(() => ({ n: 3, coupling: c, accuracy: acc }), [c, acc]);
  const traj = useMemo(() => simulate(p, T_MAX, seed), [p, seed]);
  const run = useMemo(() => runFilters(p, traj), [p, traj]);
  const st = run.steps[step];
  const prod = productJoint(st.factored);
  const truth = traj.states[step];
  const nm = (i: number) => t(`${NAMES[i][0]}`, `${NAMES[i][1]}（${NAMES[i][0]}）`);
  const cpt = (i: number) =>
    i === 0
      ? [[t(`${NAMES[0][0]} = 0`, `磨损 = 0`), pNext(0, 0, 0, c)], [t(`${NAMES[0][0]} = 1`, `磨损 = 1`), pNext(0, 1, 0, c)]]
      : [0, 1].flatMap((self) => [0, 1].map((prev) => [t(`${NAMES[i][0]} = ${self}, ${NAMES[i - 1][0]} = ${prev}`, `${NAMES[i][1]} = ${self}，${NAMES[i - 1][1]} = ${prev}`), pNext(i, self, prev, c)] as [string, number]));
  return (
    <div className="space-y-3 border border-line p-3" data-dbn={`${c}|${acc}|${seed}|${step}|${st.exactMarg.map(f3).join(",")}|${st.factored.map(f3).join(",")}|${f3(st.tv)}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <div className="w-44">
          <Slider label={t("coupling c", "耦合 c")} value={c} min={0} max={1} step={0.1} onChange={(v) => setC(Math.round(v * 10) / 10)} />
        </div>
        <label className="flex min-w-0 flex-col gap-0.5">
          <span className="font-mono text-muted">{t("sensor accuracy", "传感器准确率")}</span>
          <select className={selectClass} value={acc} onChange={(e) => setAcc(Number(e.target.value))}>
            {[0.6, 0.8, 0.95].map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-0.5">
          <span className="font-mono text-muted">{t("run (seed)", "运行（种子）")}</span>
          <select className={selectClass} value={seed} onChange={(e) => setSeed(Number(e.target.value))}>
            {[1, 2, 3, 4, 5].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <div className="w-48">
          <Slider label={t("time step", "时间步")} value={step} min={0} max={T_MAX} onChange={setStep} />
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="min-w-0 border border-line p-2">
            <div className="text-sm font-medium">
              {t(`${NAMES[i][0]}′ given ${i ? `${NAMES[i][0]}, ${NAMES[i - 1][0]}` : NAMES[0][0]}`, `${NAMES[i][1]}′ 取决于${i ? `${NAMES[i][1]}、${NAMES[i - 1][1]}` : NAMES[0][1]}`)}
            </div>
            <table className="mt-1 font-mono text-[11px]">
              <tbody>
                {cpt(i).map(([k, v]) => (
                  <tr key={k as string}>
                    <td className="pr-2 text-muted">{k}</td>
                    <td>{(v as number).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-1 text-[11px] text-muted">{t(`sensor ${NAMES[i][2]} reads ${NAMES[i][0]} correctly with probability ${acc}`, `传感器${NAMES[i][3]}以概率 ${acc} 正确读出${NAMES[i][1]}`)}</div>
          </div>
        ))}
      </div>
      <p className="text-sm">
        {step === 0
          ? t("At step 0 nothing has been observed: every state has probability 1/8, and the factored belief, three marginals of 0.5, is exact.", "第 0 步还没有观测：每个状态的概率都是 1/8，因式分解的信念（三个 0.5 的边缘概率）是精确的。")
          : t(
              `Step ${step}: the true state is ${[0, 1, 2].map((i) => `${NAMES[i][0]} = ${bit(truth, i)}`).join(", ")}; the sensors read ${[0, 1, 2].map((i) => `${NAMES[i][2]} = ${bit(traj.obs[step], i)}`).join(", ")}.`,
              `第 ${step} 步：真实状态为 ${[0, 1, 2].map((i) => `${NAMES[i][1]} = ${bit(truth, i)}`).join("，")}；传感器读数为 ${[0, 1, 2].map((i) => `${NAMES[i][3]} = ${bit(traj.obs[step], i)}`).join("，")}。`,
            )}
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="min-w-0 max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("joint belief", "联合信念")}>
          <table className="font-mono text-xs">
            <thead>
              <tr className="text-left text-muted">
                <th className="pr-3 font-normal">{t("state (W H F)", "状态（W H F）")}</th>
                <th className="pr-3 font-normal">{t("exact", "精确")}</th>
                <th className="pr-3 font-normal">{t("product of factored marginals", "因式分解边缘概率之积")}</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 8 }, (_, s) => (
                <tr key={s} className={`border-t border-line ${s === truth && step > 0 ? "text-accent" : ""}`}>
                  <td className="pr-3">
                    {bit(s, 0)} {bit(s, 1)} {bit(s, 2)}
                  </td>
                  <td className="whitespace-nowrap pr-3">
                    <span className="mr-1 inline-block h-2 bg-[var(--solution)]" style={{ width: `${Math.round(st.exact[s] * 60)}px` }} />
                    {f3(st.exact[s])}
                  </td>
                  <td className="whitespace-nowrap pr-3">
                    <span className="mr-1 inline-block h-2 bg-[var(--frontier)]" style={{ width: `${Math.round(prod[s] * 60)}px` }} />
                    {f3(prod[s])}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="space-y-2">
          <table className="font-mono text-xs">
            <thead>
              <tr className="text-left text-muted">
                <th className="pr-3 font-normal">{t("variable", "变量")}</th>
                <th className="pr-3 font-normal">{t("exact P(= 1)", "精确 P(= 1)")}</th>
                <th className="pr-3 font-normal">{t("factored", "因式分解")}</th>
              </tr>
            </thead>
            <tbody>
              {[0, 1, 2].map((i) => (
                <tr key={i} className="border-t border-line">
                  <td className="pr-3">{nm(i)}</td>
                  <td className="pr-3">{f3(st.exactMarg[i])}</td>
                  <td className="pr-3">{f3(st.factored[i])}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="font-mono text-xs">
            {t(
              `largest marginal error ${f3(st.margErr)}; total variation from the exact joint ${f3(st.tv)}; for comparison, the exact joint is ${f3(st.tvOwn)} from the product of its own marginals, the correlation no factored belief can hold`,
              `最大边缘概率误差 ${f3(st.margErr)}；与精确联合分布的总变差 ${f3(st.tv)}；作为对照，精确联合分布与它自身边缘概率之积相距 ${f3(st.tvOwn)}，这是任何因式分解信念都保存不了的相关性`,
            )}
          </p>
          <p className="text-[12px] text-muted">
            {t(
              `Parameters to specify: the two-slice network needs ${dbnTransitionParams(3)} transition probabilities and ${dbnSensorParams(3)} sensor probabilities; the same model as a hidden Markov model over the 8 joint states needs ${hmmTransitionParams(3)} and ${hmmSensorParams(3)}.`,
              `需要给定的参数：两片网络需要 ${dbnTransitionParams(3)} 个转移概率和 ${dbnSensorParams(3)} 个传感器概率；把同一模型写成 8 个联合状态上的隐马尔可夫模型（hidden Markov model）需要 ${hmmTransitionParams(3)} 个和 ${hmmSensorParams(3)} 个。`,
            )}
          </p>
        </div>
      </div>
    </div>
  );
}

/** Exact against factored filtering on seeded runs, and parameter counts. */
export function DbnTable() {
  const { t } = useT();
  return (
    <div className="space-y-2" data-dbn-table={DBN_RECORDED.filter((r) => r[0] === 10).map((r) => `${r[1]}:${r[2]}/${r[6]}/${r[7]}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("filtering comparison", "滤波比较")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("variables", "变量数")}</th>
              <th className="pr-3 font-normal">{t("coupling", "耦合")}</th>
              <th className="pr-3 font-normal">{t("mean marginal error", "平均边缘误差")}</th>
              <th className="pr-3 font-normal">{t("largest", "最大")}</th>
              <th className="pr-3 font-normal">{t("steps 1–10", "第 1–10 步")}</th>
              <th className="pr-3 font-normal">{t("steps 41–50", "第 41–50 步")}</th>
              <th className="pr-3 font-normal">{t("other side of 0.5", "落在 0.5 另一侧")}</th>
              <th className="pr-3 font-normal">{t("total variation", "总变差")}</th>
              <th className="pr-3 font-normal">{t("exact work / step", "精确每步运算")}</th>
              <th className="font-normal">{t("factored work / step", "因式分解每步运算")}</th>
            </tr>
          </thead>
          <tbody>
            {DBN_RECORDED.map((r) => (
              <tr key={`${r[0]}-${r[1]}`} className={`border-t border-line ${r[1] === 0 ? "text-muted" : ""}`}>
                <td className="pr-3">{r[0]}</td>
                <td className="pr-3">{r[1]}</td>
                <td className="pr-3">{r[2]}</td>
                <td className="pr-3">{r[3]}</td>
                <td className="pr-3">{r[6]}</td>
                <td className="pr-3">{r[7]}</td>
                <td className="pr-3">{r[5]}%</td>
                <td className="pr-3">{r[4]}</td>
                <td className="pr-3">{r[8].toLocaleString("en-US")}</td>
                <td>{r[9]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${DBN_SEEDS} seeded runs of ${DBN_T} steps per row; sensor accuracy 0.8; errors are |exact − factored| in P(Xi = 1), averaged over steps, variables and runs; "other side of 0.5" counts the cells where the two disagree on the more likely value; work counts multiplications in this lab's code`,
          `每行 ${DBN_SEEDS} 次带种子的运行，每次 ${DBN_T} 步；传感器准确率 0.8；误差为 P(Xi = 1) 上的 |精确 − 因式分解|，对步、变量和运行取平均；“落在 0.5 另一侧”计两者对更可能取值判断不同的格子；运算数为本实验代码中的乘法次数`,
        )}
      </p>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("parameter counts", "参数个数")}>
        <table className="font-mono text-xs" data-dbn-params={[2, 3, 4, 6, 10].map((n) => `${dbnTransitionParams(n)}/${hmmTransitionParams(n)}`).join(" ")}>
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("variables", "变量数")}</th>
              <th className="pr-3 font-normal">{t("two-slice transitions", "两片网络转移")}</th>
              <th className="pr-3 font-normal">{t("hidden Markov model transitions", "隐马尔可夫模型转移")}</th>
              <th className="pr-3 font-normal">{t("two-slice sensors", "两片网络传感器")}</th>
              <th className="font-normal">{t("hidden Markov model sensors", "隐马尔可夫模型传感器")}</th>
            </tr>
          </thead>
          <tbody>
            {[2, 3, 4, 6, 10].map((n) => (
              <tr key={n} className="border-t border-line">
                <td className="pr-3">{n}</td>
                <td className="pr-3">{dbnTransitionParams(n)}</td>
                <td className="pr-3">{hmmTransitionParams(n).toLocaleString("en-US")}</td>
                <td className="pr-3">{dbnSensorParams(n)}</td>
                <td>{hmmSensorParams(n).toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          "With no coupling the variables evolve independently and the factored belief is exact. With coupling, the marginals are off by 0.03 to 0.05 on average and occasionally by up to 0.42, and in 3 to 5 per cent of cells the factored filter picks the less likely value. The error does not build up: steps 41–50 are no worse than steps 1–10, because the noisy transitions pull any two beliefs towards each other and the readings do not push them apart on average, so old errors shrink and the error settles at a level instead of growing. Meanwhile exact filtering's work doubles with each variable (31,744 multiplications a step at 10 variables against 114), and so does the joint table it must hold; the hidden Markov model's transition matrix grows with the square of that.",
          "没有耦合时变量独立演化，因式分解的信念是精确的。有耦合时，边缘概率平均偏差 0.03 到 0.05，偶尔高达 0.42，在 3% 到 5% 的格子中因式分解滤波选了不太可能的取值。误差不会累积：第 41–50 步并不比第 1–10 步差，因为有噪声的转移会把任意两个信念拉近，而读数平均而言不会把它们推开，所以旧误差会缩小，误差停留在某个水平而不是增长。与此同时，精确滤波的运算量每多一个变量就翻一倍（10 个变量时每步 31,744 次乘法，对比 114 次），它必须保存的联合表也一样；隐马尔可夫模型的转移矩阵则按其平方增长。",
        )}
      </p>
    </div>
  );
}

/** Dynamic Bayesian networks. */
export function DbnLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const r = DBN_RECORDED.find((x) => x[0] === 10 && x[1] === 0.9)!;
  const grows = r[7] > 1.5 * r[6];
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-dbn-lab>
      <h3 className="font-medium">{t("Dynamic Bayesian networks: a state made of several variables", "动态贝叶斯网络（dynamic Bayesian network）：由多个变量组成的状态")}</h3>
      <p className="text-sm">
        {t(
          "A hidden Markov model has one hidden variable. When the state is several variables, say a machine's wear, heat and fault, the joint state has 2^n values and its transition matrix 4^n entries. A dynamic Bayesian network writes the same process as a two-slice network: each variable at time t + 1 has a small table conditioned on a few variables at time t, and each sensor depends only on the variable it reads. Unrolling the two slices gives the network over all time steps. Filtering is still exact on the joint state, but that costs 2^n numbers; the fully factored approximation (Boyen–Koller with one variable per cluster) keeps only the n marginals, predicts each from its parents' marginals as if they were independent, and so forgets the correlations that the coupling creates.",
          "隐马尔可夫模型只有一个隐变量。当状态由多个变量组成，比如机器的磨损、过热和故障，联合状态有 2^n 个取值，转移矩阵有 4^n 个元素。动态贝叶斯网络把同一过程写成两片网络（two-slice network）：t + 1 时刻的每个变量都有一张以 t 时刻少数变量为条件的小表，每个传感器只依赖它读的那个变量。把两片展开就得到所有时间步上的网络。在联合状态上滤波仍然是精确的，但要 2^n 个数；完全因式分解近似（Boyen–Koller，每个变量自成一簇）只保留 n 个边缘概率，假设父变量相互独立，由它们的边缘概率预测每个变量，因而丢掉了耦合产生的相关性。",
        )}
      </p>
      <p className="font-mono text-xs">{t("P(Xi′ = 1 | Xi, Xi−1) = 0.1 + 0.8 · ((1 − c) · Xi + c · Xi−1);  P(Oi = Xi) = accuracy", "P(Xi′ = 1 | Xi, Xi−1) = 0.1 + 0.8 · ((1 − c) · Xi + c · Xi−1)；P(Oi = Xi) = 准确率")}</p>
      <DbnExplorer />
      <Predict
        question={{
          en: "Ten variables, coupling 0.9, 50 steps. The factored filter adds a little error every step when it throws away the correlations. How does its error in the marginals over steps 41–50 compare with steps 1–10?",
          zh: "10 个变量，耦合 0.9，50 步。因式分解滤波每一步丢掉相关性时都会引入一点误差。它在第 41–50 步的边缘概率误差与第 1–10 步相比如何？",
        }}
        options={[
          { en: "Several times larger: the errors pile up", zh: "大好几倍：误差会累积" },
          { en: "About the same: old errors fade as new ones arrive", zh: "差不多：旧误差在新误差到来时消退" },
          { en: "Zero by then: the readings correct everything", zh: "到那时为零：读数纠正了一切" },
        ]}
        answer={grows ? 0 : 1}
        explanation={{
          en: `About the same: ${r[6]} over steps 1–10 and ${r[7]} over steps 41–50. The noisy transitions pull any two beliefs towards each other and the readings do not push them apart on average, so an error made at one step shrinks over the next ones instead of adding up. It does not vanish either: every step makes a fresh one.`,
          zh: `差不多：第 1–10 步为 ${r[6]}，第 41–50 步为 ${r[7]}。有噪声的转移会把任意两个信念拉近，而读数平均而言不会把它们推开，所以某一步的误差在之后几步中会缩小，而不是叠加。它也不会消失：每一步都会产生新的误差。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <DbnTable />}
    </div>
  );
}
