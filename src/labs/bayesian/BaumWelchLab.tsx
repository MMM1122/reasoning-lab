"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { Slider } from "@/components/simulation/StatePanel";
import { selectClass } from "@/components/simulation/Controls";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { baumWelch, bwObs, eStep, startHmm, BW_LENGTHS, BW_MAX_ITER, BW_STARTS, BW_TOL, TRUE_HMM, type BwStart } from "@/lib/algorithms/baumWelch";

const f3 = (x: number) => x.toFixed(3);

export const START_NAMES: Record<BwStart, { en: string; zh: string }> = {
  near: { en: "near the truth", zh: "接近真实值" },
  swapped: { en: "near the truth with the states swapped", zh: "接近真实值但两个状态互换" },
  random1: { en: "random start 1", zh: "随机起点 1" },
  random2: { en: "random start 2", zh: "随机起点 2" },
  random3: { en: "random start 3", zh: "随机起点 3" },
  identical: { en: "two identical states", zh: "两个相同的状态" },
};

/** [T, start, iterations, final log-likelihood, true model's log-likelihood, stay W, stay F, fail | W, fail | F (in the true labelling), swapped, identical, capped]; recomputed by a unit test. */
export const BW_RECORDED: [number, BwStart, number, number, number, number, number, number, number, boolean, boolean, boolean][] = [
  [50, "near", 158, -27.058, -28.23, 0.879, 0.942, 0, 0.472, false, false, false],
  [50, "swapped", 158, -27.058, -28.23, 0.879, 0.942, 0, 0.472, true, false, false],
  [50, "random1", 258, -28.596, -28.23, 0, 0.273, 0.054, 0.448, false, false, false],
  [50, "random2", 159, -27.058, -28.23, 0.879, 0.942, 0, 0.472, false, false, false],
  [50, "random3", 163, -27.058, -28.23, 0.879, 0.942, 0, 0.472, false, false, false],
  [50, "identical", 2, -29.648, -28.23, 0.5, 0.5, 0.28, 0.28, false, true, false],
  [200, "near", 79, -103.025, -105.24, 0.968, 0.931, 0.113, 0.489, false, false, false],
  [200, "swapped", 79, -103.025, -105.24, 0.968, 0.931, 0.113, 0.489, true, false, false],
  [200, "random1", 201, -103.025, -105.24, 0.968, 0.931, 0.113, 0.489, false, false, false],
  [200, "random2", 72, -103.025, -105.24, 0.968, 0.931, 0.113, 0.489, false, false, false],
  [200, "random3", 68, -103.025, -105.24, 0.968, 0.931, 0.113, 0.489, false, false, false],
  [200, "identical", 2, -109.05, -105.24, 0.5, 0.5, 0.235, 0.235, false, true, false],
  [1000, "near", 124, -581.85, -585.41, 0.922, 0.826, 0.14, 0.657, false, false, false],
  [1000, "swapped", 124, -581.85, -585.41, 0.922, 0.826, 0.14, 0.657, true, false, false],
  [1000, "random1", 1000, -612.529, -585.41, 0.57, 0.252, 0.293, 0.317, false, false, true],
  [1000, "random2", 105, -581.85, -585.41, 0.922, 0.826, 0.14, 0.657, false, false, false],
  [1000, "random3", 112, -581.85, -585.41, 0.922, 0.826, 0.14, 0.657, false, false, false],
  [1000, "identical", 2, -612.549, -585.41, 0.5, 0.5, 0.302, 0.302, false, true, false],
];

/** Step through Baum–Welch iterations. */
export function BwExplorer({ initialT = 200, initialStart = "near", initialIter }: { initialT?: number; initialStart?: BwStart; initialIter?: number }) {
  const { t, tb } = useT();
  const [T, setT] = useState(initialT);
  const [start, setStart] = useState<BwStart>(initialStart);
  const [iter, setIter] = useState<number | null>(initialIter ?? null);
  const { obs, its, trueLL } = useMemo(() => {
    const o = bwObs(T);
    return { obs: o, its: baumWelch(startHmm(start), o, BW_TOL, BW_MAX_ITER), trueLL: eStep(TRUE_HMM, o).logLik };
  }, [T, start]);
  const K = its.length - 1;
  const k = Math.min(iter ?? K, K);
  const it = its[k];
  const h = it.hmm;
  const fails = obs.filter((o) => o === 1).length;
  const chart = useMemo(() => its.map((x) => ({ k: x.k, ll: Math.round(x.logLik * 1000) / 1000 })), [its]);
  const lo = Math.floor(Math.min(trueLL, ...chart.map((c) => c.ll)) / 10) * 10;
  const hi = Math.ceil(Math.max(trueLL, ...chart.map((c) => c.ll)) / 10) * 10;
  const st = (i: number) => (i === 0 ? t("state A", "状态 A") : t("state B", "状态 B"));
  return (
    <div className="space-y-2 border border-line p-3" data-bw={`${T}|${start}|${k}|${K}|${f3(it.logLik)}|${f3(h.trans[0][0])}|${f3(h.emit[1][1])}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("checks observed", "观察到的检查次数")}</span>
          <select
            className={selectClass}
            value={T}
            onChange={(e) => {
              setT(Number(e.target.value));
              setIter(null);
            }}
          >
            {BW_LENGTHS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5">
          <span className="font-mono text-muted">{t("starting guess", "初始猜测")}</span>
          <select
            className={`${selectClass} max-w-full`}
            value={start}
            onChange={(e) => {
              setStart(e.target.value as BwStart);
              setIter(null);
            }}
          >
            {BW_STARTS.map((s) => (
              <option key={s} value={s}>
                {tb(START_NAMES[s])}
              </option>
            ))}
          </select>
        </label>
        <div className="w-56">
          <Slider label={t("iteration", "迭代")} value={k} min={0} max={K} step={1} onChange={(v) => setIter(Math.round(v))} format={(v) => `${v} / ${K}`} />
        </div>
      </div>
      <p className="font-mono text-xs">{t(`${T} hourly checks sampled from the true machine model (seed ${20000 + T}): ${fails} failed. The hidden states are not given to the learner.`, `从真实机器模型抽样的 ${T} 次每小时检查（种子 ${20000 + T}）：${fails} 次未通过。学习者拿不到隐藏状态。`)}</p>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <table className="font-mono text-xs">
            <thead>
              <tr className="text-left text-muted">
                <th className="pr-3 font-normal" />
                <th className="pr-3 font-normal">{st(0)}</th>
                <th className="pr-3 font-normal">{st(1)}</th>
                <th className="font-normal">{t("true (Working, Faulty)", "真实值（正常, 故障）")}</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-line">
                <td className="pr-3 text-muted">{t("P(stay)", "P(保持)")}</td>
                <td className="pr-3">{f3(h.trans[0][0])}</td>
                <td className="pr-3">{f3(h.trans[1][1])}</td>
                <td>0.900, 0.800</td>
              </tr>
              <tr className="border-t border-line">
                <td className="pr-3 text-muted">{t("P(check fails)", "P(检查未通过)")}</td>
                <td className="pr-3">{f3(h.emit[0][1])}</td>
                <td className="pr-3">{f3(h.emit[1][1])}</td>
                <td>0.100, 0.600</td>
              </tr>
              <tr className="border-t border-line">
                <td className="pr-3 text-muted">{t("expected hours in state", "在该状态的期望小时数")}</td>
                <td className="pr-3">{f3(it.emitCounts[0][0] + it.emitCounts[0][1])}</td>
                <td className="pr-3">{f3(it.emitCounts[1][0] + it.emitCounts[1][1])}</td>
                <td />
              </tr>
              <tr className="border-t border-line">
                <td className="pr-3 text-muted">{t("… of which failed checks", "……其中未通过的检查")}</td>
                <td className="pr-3">{f3(it.emitCounts[0][1])}</td>
                <td className="pr-3">{f3(it.emitCounts[1][1])}</td>
                <td />
              </tr>
              <tr className="border-t border-line">
                <td className="pr-3 text-muted">{t("expected stays / leaves", "期望保持 / 离开次数")}</td>
                <td className="pr-3">
                  {f3(it.transCounts[0][0])} / {f3(it.transCounts[0][1])}
                </td>
                <td className="pr-3">
                  {f3(it.transCounts[1][1])} / {f3(it.transCounts[1][0])}
                </td>
                <td />
              </tr>
            </tbody>
          </table>
          <p className="font-mono text-[11px] text-muted">
            {t(
              "The expected counts come from forward–backward under this iteration's model; the next iteration's probabilities are these counts divided by their totals.",
              "期望计数来自本次迭代模型下的前向–后向算法；下一次迭代的概率就是这些计数除以各自的总数。",
            )}
          </p>
          <p className="font-mono text-xs">
            {t(`log-likelihood ln P(checks) = ${f3(it.logLik)}; the true model scores ${f3(trueLL)}`, `对数似然 ln P(检查) = ${f3(it.logLik)}；真实模型得 ${f3(trueLL)}`)}
          </p>
        </div>
        <figure className="min-w-0 space-y-1">
          <figcaption className="font-mono text-[11px] text-muted">{t("log-likelihood after each iteration; the dashed line is the true model's", "每次迭代后的对数似然；虚线是真实模型的")}</figcaption>
          <div className="h-48 border border-line bg-surface/50 p-2">
            <ResponsiveContainer>
              <LineChart data={chart} margin={{ top: 8, right: 16, bottom: 14, left: 8 }} title={t("Baum–Welch log-likelihood", "Baum–Welch 对数似然")} desc={t(`The log-likelihood of the ${T} observed checks after each of ${K} Baum–Welch iterations from the chosen start, with the true model's log-likelihood as a reference line.` + CHART_KEYS.en, `从所选起点出发，${K} 次 Baum–Welch 迭代中每次之后 ${T} 次观察到的检查的对数似然，真实模型的对数似然作为参考线。` + CHART_KEYS.zh)}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                <XAxis dataKey="k" type="number" domain={[0, Math.max(1, K)]} stroke="var(--muted)" fontSize={11} label={{ value: t("iteration", "迭代"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
                <YAxis domain={[lo, hi]} stroke="var(--muted)" fontSize={11} width={48} />
                <Tooltip {...tooltipStyle} />
                <ReferenceLine y={trueLL} stroke="var(--muted)" strokeDasharray="4 3" />
                <ReferenceLine x={k} stroke="var(--current)" strokeOpacity={0.6} />
                <Line type="monotone" dataKey="ll" name={t("log-likelihood", "对数似然")} stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </figure>
      </div>
    </div>
  );
}

/** Learned parameters from every start and length. */
export function BwTable() {
  const { t, tb } = useT();
  const yes = (b: boolean, en: string, zh: string) => (b ? t(en, zh) : "");
  return (
    <div className="space-y-2" data-bw-table={BW_RECORDED.map((r) => `${r[0]}${r[1]}:${r[2]}/${r[3]}`).join(" ")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("checks", "检查数")}</th>
              <th className="min-w-36 pr-3 font-normal">{t("start", "起点")}</th>
              <th className="pr-3 font-normal">{t("iterations", "迭代次数")}</th>
              <th className="pr-3 font-normal">{t("final ln P", "最终 ln P")}</th>
              <th className="pr-3 font-normal">{t("true ln P", "真实 ln P")}</th>
              <th className="pr-3 font-normal">{t("stay W", "保持正常")}</th>
              <th className="pr-3 font-normal">{t("stay F", "保持故障")}</th>
              <th className="pr-3 font-normal">{t("fail | W", "未通过 | 正常")}</th>
              <th className="pr-3 font-normal">{t("fail | F", "未通过 | 故障")}</th>
              <th className="min-w-28 font-normal">{t("note", "备注")}</th>
            </tr>
          </thead>
          <tbody>
            {BW_RECORDED.map((r) => (
              <tr key={`${r[0]}${r[1]}`} className={`border-t border-line ${r[10] || r[11] || r[3] < Math.max(...BW_RECORDED.filter((x) => x[0] === r[0]).map((x) => x[3])) - 1e-6 ? "text-warn" : ""}`}>
                <td className="pr-3">{r[1] === "near" ? r[0] : ""}</td>
                <td className="pr-3">{tb(START_NAMES[r[1]])}</td>
                <td className="pr-3">{r[2]}</td>
                <td className="pr-3">{f3(r[3])}</td>
                <td className="pr-3">{f3(r[4])}</td>
                <td className="pr-3">{f3(r[5])}</td>
                <td className="pr-3">{f3(r[6])}</td>
                <td className="pr-3">{f3(r[7])}</td>
                <td className="pr-3">{f3(r[8])}</td>
                <td>{[yes(r[9], "labels swapped", "标签互换"), yes(r[10], "stuck: states identical", "卡住：状态相同"), yes(r[11], `not converged after ${BW_MAX_ITER}`, `${BW_MAX_ITER} 次后仍未收敛`)].filter(Boolean).join("; ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t(`parameters shown in the true model's labelling (W = Working, F = Faulty), after matching the learned states to the true ones; stops when ln P changes by less than 10⁻⁸ or after ${BW_MAX_ITER} iterations; amber rows end below the best fit for their sequence`, `参数按真实模型的标签显示（正常、故障），已把学到的状态与真实状态对应；当 ln P 变化小于 10⁻⁸ 或满 ${BW_MAX_ITER} 次迭代时停止；琥珀色行结束时低于该序列的最佳拟合`)}</p>
      <p className="text-sm">
        {t(
          "Most starts reach the same fit for each sequence, and the swapped start reaches it with the two states' names exchanged: the likelihood cannot tell which hidden state is which, so the labels are arbitrary. The best fit for each sequence scores higher than the true model on that sequence, because it was fitted to it. With 50 checks the fit is far from the truth (a Working machine that never fails a check), and one random start stops at a different, lower local maximum; with 1,000 checks the estimates come close to 0.9, 0.8, 0.1 and 0.6. Starting with two identical states is a fixed point: both states get the same expected counts, so the M step keeps them identical and EM never learns that there are two. Random start 1 on 1,000 checks ends up near that symmetric point (−612.53 against the identical states' −612.55) and is still creeping upward after 1,000 iterations. In practice EM is run from several starts and the best log-likelihood is kept.",
          "对每个序列，大多数起点都到达同一个拟合，而互换起点到达的是两个状态名字互换的同一个拟合：似然无法分辨哪个隐藏状态是哪个，所以标签是任意的。每个序列的最佳拟合在该序列上的得分都高于真实模型，因为它就是对这个序列拟合的。只有 50 次检查时，拟合离真相很远（正常的机器从不出现检查未通过），而且一个随机起点停在另一个更低的局部最大值；有 1,000 次检查时，估计值接近 0.9、0.8、0.1 和 0.6。从两个相同的状态出发是一个不动点：两个状态得到相同的期望计数，所以 M 步让它们保持相同，EM 永远学不到有两个状态。1,000 次检查上的随机起点 1 最终停在那个对称点附近（−612.53，相同状态为 −612.55），1,000 次迭代之后仍在缓慢上升。实践中会从多个起点运行 EM，保留对数似然最好的那个。",
        )}
      </p>
    </div>
  );
}

/** Learning an HMM with Baum–Welch. */
export function BaumWelchLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const stuck = BW_RECORDED.find((r) => r[0] === 200 && r[1] === "identical")!;
  return (
    <div className="space-y-3" data-bw-lab>
      <h3 className="font-medium">{t("Learning the machine's model from checks alone: Baum–Welch", "只从检查结果学习机器的模型：Baum–Welch 算法")}</h3>
      <p className="text-sm">
        {t(
          "The filtering lab above assumes the transition and check probabilities are known. Baum–Welch learns them from the checks alone, by expectation–maximisation. The E step runs forward–backward under the current guess to get, for every hour, the probability of each hidden state, and from these the expected number of hours in each state, of failed checks in each state, and of each state-to-state transition. The M step sets every probability to its expected count divided by the matching total, as if the expected counts had been observed. Each iteration never lowers the log-likelihood of the checks, but it can stop at a local maximum.",
          "上面的滤波实验假设转移概率和检查概率是已知的。Baum–Welch 只从检查结果出发，用期望最大化（expectation–maximisation，EM）来学习它们。E 步在当前猜测下运行前向–后向算法，得到每个小时每个隐藏状态的概率，再由此得到在每个状态的期望小时数、每个状态下检查未通过的期望次数，以及每种状态转移的期望次数。M 步把每个概率设为它的期望计数除以相应的总数，就好像这些期望计数是观察到的一样。每次迭代都不会降低检查结果的对数似然，但可能停在局部最大值。",
        )}
      </p>
      <BwExplorer />
      <Predict
        question={{
          en: "Start Baum–Welch with two identical states: both stay put with probability 0.5 and both fail a check with probability 0.3. What happens on 200 checks?",
          zh: "让 Baum–Welch 从两个相同的状态出发：两者都以 0.5 的概率保持不变，都以 0.3 的概率检查未通过。在 200 次检查上会怎样？",
        }}
        options={[
          { en: "It finds the same fit as the other starts", zh: "它找到与其他起点相同的拟合" },
          { en: "The states stay identical for ever", zh: "两个状态永远保持相同" },
          { en: "It finds the fit with the labels swapped", zh: "它找到标签互换的拟合" },
        ]}
        answer={stuck[10] ? 1 : 0}
        explanation={{
          en: `They stay identical. With identical states, forward–backward gives both the same probability every hour, so both get the same expected counts, and the M step turns equal counts into equal probabilities again. After one step both fail with probability ${f3(stuck[7])}, the overall failure rate, and nothing changes after that: a fixed point with log-likelihood ${f3(stuck[3])}, below the ${f3(BW_RECORDED.find((r) => r[0] === 200 && r[1] === "near")![3])} the other starts reach.`,
          zh: `它们保持相同。状态相同时，前向–后向算法每个小时给两者相同的概率，所以两者得到相同的期望计数，而 M 步又把相同的计数变成相同的概率。一步之后两者检查未通过的概率都是 ${f3(stuck[7])}，即总的未通过率，此后不再变化：一个对数似然为 ${f3(stuck[3])} 的不动点，低于其他起点到达的 ${f3(BW_RECORDED.find((r) => r[0] === 200 && r[1] === "near")![3])}。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <BwTable />}
    </div>
  );
}
