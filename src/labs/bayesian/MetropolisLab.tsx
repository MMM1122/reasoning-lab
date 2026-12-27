"use client";
import { useMemo, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { effectiveSize, metropolis, mhDensity, mhTable, MH_SEEDS, MH_STEPS, MH_TARGETS, MH_TRUE_MEAN, MH_WIDTHS, type MhRow, type MhTarget } from "@/lib/algorithms/metropolis";

const f3 = (x: number) => x.toFixed(3);
const f4 = (x: number) => x.toFixed(4);
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
const RANGE: Record<MhTarget, [number, number, number]> = { coin: [0, 1, 25], modes: [-7, 7, 28] };
export const STEP_MAX = 200;

/** Run one Metropolis–Hastings chain and inspect it step by step. */
export function MhExplorer({ initialTarget = "coin", initialWidth = 0.05, initialSeed = 1, initialStep = 1 }: { initialTarget?: MhTarget; initialWidth?: number; initialSeed?: number; initialStep?: number }) {
  const { t } = useT();
  const [target, setTarget] = useState<MhTarget>(initialTarget);
  const [width, setWidth] = useState(initialWidth);
  const [seed, setSeed] = useState(initialSeed);
  const [step, setStep] = useState(initialStep);
  const chain = useMemo(() => metropolis(target, width, seed), [target, width, seed]);
  const ess = useMemo(() => effectiveSize(chain.xs), [chain]);
  const s = chain.steps[step - 1];
  const mean = chain.xs.reduce((a, b) => a + b, 0) / chain.xs.length;
  const right = chain.xs.filter((x) => x > 0).length / chain.xs.length;
  const pAcc = Math.min(1, s.ratio);
  const trace = chain.xs.filter((_, i) => i % 5 === 4).map((x, i) => ({ step: (i + 1) * 5, x }));
  const [lo, hi, bins] = RANGE[target];
  const bw = (hi - lo) / bins;
  const counts = Array(bins).fill(0);
  for (const x of chain.xs) {
    const b = Math.floor((x - lo) / bw);
    if (b >= 0 && b < bins) counts[b]++;
  }
  const hist = counts.map((c, b) => {
    const mid = lo + (b + 0.5) * bw;
    return { mid: Number(mid.toFixed(3)), sampled: c / (chain.xs.length * bw), target: mhDensity(target, mid) };
  });
  return (
    <div className="space-y-2 border border-line p-3" data-mh={`${target}|${width}|${seed}|${step}|${f3(s.x)}|${f3(s.proposal)}|${f3(pAcc)}|${s.accepted ? 1 : 0}|${f4(chain.acceptance)}|${ess.toFixed(1)}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("target", "目标分布")}</span>
          <select
            className={selectClass}
            value={target}
            onChange={(e) => {
              const v = e.target.value as MhTarget;
              setTarget(v);
              setWidth(MH_WIDTHS[v][1]);
            }}
          >
            <option value="coin">{t("coin bias after 7 heads in 10", "10 次中 7 次正面后的硬币偏向")}</option>
            <option value="modes">{t("two separated modes", "两个分开的峰")}</option>
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("proposal width w", "提议宽度 w")}</span>
          <select className={selectClass} value={width} onChange={(e) => setWidth(Number(e.target.value))}>
            {MH_WIDTHS[target].map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        </label>
        <div className="w-28">
          <Slider label={t("seed", "种子")} value={seed} min={1} max={MH_SEEDS} step={1} onChange={setSeed} />
        </div>
        <div className="w-48">
          <Slider label={t("step", "步")} value={step} min={1} max={STEP_MAX} step={1} onChange={setStep} />
        </div>
      </div>
      <p className="text-sm">
        {t(
          `Step ${step}: at x = ${f3(s.x)} the proposal is x′ = ${f3(s.proposal)}. ${s.ratio === 0 ? "π(x′) = 0 there (outside the support), so the move is always rejected" : `π(x′)/π(x) = ${f3(s.ratio)}, so the move is accepted with probability min(1, ${f3(s.ratio)}) = ${f3(pAcc)}`}; u = ${f3(s.u)}, so it is ${s.accepted ? "accepted" : "rejected and the chain stays at x"}.`,
          `第 ${step} 步：在 x = ${f3(s.x)} 处提议 x′ = ${f3(s.proposal)}。${s.ratio === 0 ? "那里 π(x′) = 0（在支撑集之外），所以这一移动总被拒绝" : `π(x′)/π(x) = ${f3(s.ratio)}，所以以概率 min(1, ${f3(s.ratio)}) = ${f3(pAcc)} 接受`}；u = ${f3(s.u)}，所以${s.accepted ? "接受" : "拒绝，链停在 x"}。`,
        )}{" "}
        {t(
          `Over all ${MH_STEPS} steps: ${pct(chain.acceptance)} of proposals accepted, chain average ${f3(mean)} against the true mean ${f3(MH_TRUE_MEAN[target])}, effective sample size ${ess.toFixed(1)}.${target === "modes" ? ` ${pct(right)} of the samples are in the right-hand mode, which holds 70% of the probability.` : ""}`,
          `全部 ${MH_STEPS} 步：${pct(chain.acceptance)} 的提议被接受，链的平均值 ${f3(mean)}，真实均值 ${f3(MH_TRUE_MEAN[target])}，有效样本量（effective sample size）${ess.toFixed(1)}。${target === "modes" ? `${pct(right)} 的样本在右边的峰里，而那个峰占 70% 的概率。` : ""}`,
        )}
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <figure className="min-w-0 space-y-1">
          <figcaption className="font-mono text-[11px] text-muted">{t("trace: the chain's state over the steps (every 5th)", "轨迹：链在各步的状态（每 5 步取一个）")}</figcaption>
          <div className="h-52 border border-line bg-surface/50 p-2">
            <ResponsiveContainer>
              <LineChart data={trace} margin={{ top: 8, right: 12, bottom: 14, left: 0 }} title={t("Trace of the Markov chain", "马尔可夫链的轨迹")} desc={t("The chain's state after every fifth step, from step 5 to step 5000." + CHART_KEYS.en, "链每 5 步之后的状态，从第 5 步到第 5000 步。" + CHART_KEYS.zh)}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                <XAxis dataKey="step" type="number" domain={[0, MH_STEPS]} ticks={[0, 1000, 2000, 3000, 4000, 5000]} stroke="var(--muted)" fontSize={11} label={{ value: t("step", "步"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
                <YAxis domain={target === "coin" ? [0, 1] : [-7, 7]} stroke="var(--muted)" fontSize={11} width={36} />
                <Tooltip {...tooltipStyle} formatter={(v) => f3(Number(v))} />
                <ReferenceLine y={MH_TRUE_MEAN[target]} stroke="var(--muted)" strokeDasharray="4 3" />
                <Line type="linear" dataKey="x" name="x" stroke="var(--series-1)" strokeWidth={1} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </figure>
        <figure className="min-w-0 space-y-1">
          <figcaption className="font-mono text-[11px] text-muted">{t(`histogram of all ${MH_STEPS} samples against the target density`, `全部 ${MH_STEPS} 个样本的直方图与目标密度`)}</figcaption>
          <div className="h-52 border border-line bg-surface/50 p-2">
            <ResponsiveContainer>
              <ComposedChart data={hist} margin={{ top: 8, right: 12, bottom: 14, left: 0 }} barCategoryGap={1} title={t("Samples against the target", "样本与目标分布")} desc={t("Histogram of the chain's samples, scaled as a density, with the target density as a line." + CHART_KEYS.en, "链的样本的直方图（按密度缩放），目标密度画成折线。" + CHART_KEYS.zh)}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                <XAxis dataKey="mid" stroke="var(--muted)" fontSize={11} interval={target === "coin" ? 4 : 3} label={{ value: "x", position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
                <YAxis stroke="var(--muted)" fontSize={11} width={36} tickFormatter={(v: number) => v.toFixed(1)} />
                <Tooltip {...tooltipStyle} formatter={(v) => f3(Number(v))} />
                <Bar dataKey="sampled" name={t("samples", "样本")} fill="var(--series-1)" fillOpacity={0.6} isAnimationActive={false} />
                <Line type="monotone" dataKey="target" name={t("target", "目标")} stroke="var(--series-2)" strokeWidth={2} dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </figure>
      </div>
    </div>
  );
}

/** Acceptance, effective sample size and accuracy for every target and width. */
export function MhTable() {
  const { t } = useT();
  const rows = useMemo(() => mhTable(), []);
  const best = (tg: MhTarget) => rows.filter((r) => r.target === tg).reduce((b, r) => (r.ess > b.ess ? r : b));
  const top: Record<MhTarget, MhRow> = { coin: best("coin"), modes: best("modes") };
  return (
    <div className="space-y-2" data-mh-table={rows.map((r) => `${r.target}-${r.width}:${f4(r.acceptance)}/${r.ess.toFixed(1)}/${f4(r.meanError)}/${f4(r.rightShare)}`).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("target", "目标分布")}</th>
              <th className="pr-3 font-normal">w</th>
              <th className="pr-3 font-normal">{t("accepted", "接受率")}</th>
              <th className="pr-3 font-normal">{t("effective samples", "有效样本量")}</th>
              <th className="pr-3 font-normal">{t("error of the mean", "均值误差")}</th>
              <th className="font-normal">{t("share in right mode", "右峰占比")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.target}-${r.width}`} className={`border-t border-line ${top[r.target] === r ? "text-accent" : ""}`}>
                <td className="min-w-24 pr-3">{r.target === "coin" ? t("coin", "硬币") : t("two modes", "两个峰")}</td>
                <td className="pr-3">{r.width}</td>
                <td className="pr-3">{pct(r.acceptance)}</td>
                <td className="pr-3">{r.ess.toFixed(1)}</td>
                <td className="pr-3">{f4(r.meanError)}</td>
                <td>{r.target === "modes" ? pct(r.rightShare) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Averages over seeds 1–${MH_SEEDS}, ${MH_STEPS} steps each, no burn-in; the coin chain starts at 0.5 and the two-mode chain at −3, the centre of the smaller mode; error of the mean: |chain average − true mean|; accent: the most effective samples for each target`,
          `种子 1–${MH_SEEDS} 的平均，每条链 ${MH_STEPS} 步，不丢弃预热期；硬币链从 0.5 出发，两峰链从较小峰的中心 −3 出发；均值误差：|链的平均值 − 真实均值|；强调色：每个目标有效样本最多的宽度`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "A high acceptance rate is not the goal. On the coin, w = 0.01 accepts 97.6% of its proposals but each move is tiny, so neighbouring samples are nearly identical and 5,000 steps are worth about 12 independent draws. w = 1 rejects most proposals, many of them outside (0, 1), and the chain repeats itself. The two-mode target shows a worse failure. With w = 0.1 the chain never leaves the mode it started in for 8 of the 10 seeds, so its average is off by 3.54 on average, yet its effective sample size, about 13, says nothing about the missing mode: diagnostics computed from one chain only see where that chain has been. Wide proposals jump between the modes hundreds of times. Common remedies are running several chains from scattered starting points and comparing them, and tuning w during a burn-in period that is then discarded.",
          "高接受率并不是目标。在硬币上，w = 0.01 接受 97.6% 的提议，但每次移动都很小，相邻样本几乎一样，5,000 步只相当于大约 12 个独立样本。w = 1 拒绝了大多数提议（其中很多落在 (0, 1) 之外），链不断重复自己。两峰目标显示了更糟的失败。w = 0.1 时，10 个种子中有 8 个的链从没离开出发时所在的峰，所以它的平均值平均偏差 3.54，而它的有效样本量（约 13）对缺失的那个峰毫无提示：由一条链算出的诊断只能看到这条链去过的地方。宽的提议会在两个峰之间跳跃数百次。常用的补救办法是从分散的起点运行几条链并相互比较，以及在随后丢弃的预热期（burn-in）里调整 w。",
        )}
      </p>
    </div>
  );
}

/** Metropolis–Hastings: sampling from a density known only up to a constant. */
export function MetropolisLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-mh-lab>
      <h3 className="font-medium">{t("Metropolis–Hastings: a random walk that samples a distribution", "Metropolis–Hastings：对分布采样的随机游走")}</h3>
      <p className="text-sm">
        {t(
          "Gibbs sampling needs each variable's conditional distribution in a form you can sample from. Metropolis–Hastings needs only the target density π up to a constant, such as a likelihood times a prior before normalising. From the current state x, propose x′ = x + w·z with z drawn from a standard normal; accept the move with probability min(1, π(x′)/π(x)), otherwise stay at x and record x again. The unknown normalising constant cancels in the ratio. Because this proposal is symmetric, the move from x to x′ and back balance exactly when the chain is distributed as π, so π is the chain's stationary distribution and long-run averages of the samples converge to averages under π. Successive samples are correlated, so 5,000 steps are worth fewer independent draws; the effective sample size N / (1 + 2 Σ ρ_k), with ρ_k the autocorrelation at lag k summed until it first drops to 0, measures how many.",
          "Gibbs 采样要求每个变量的条件分布能直接采样。Metropolis–Hastings 只需要目标密度 π 的一个常数倍，例如归一化之前的似然乘先验。从当前状态 x 出发，提议 x′ = x + w·z，z 取自标准正态分布；以概率 min(1, π(x′)/π(x)) 接受这一移动，否则停在 x 并再记录一次 x。未知的归一化常数在比值中约掉。因为这个提议是对称的，当链按 π 分布时，从 x 到 x′ 和从 x′ 回到 x 恰好平衡，所以 π 是链的平稳分布，样本的长期平均收敛到 π 下的平均。相继的样本是相关的，所以 5,000 步相当于更少的独立样本；有效样本量 N / (1 + 2 Σ ρ_k)（ρ_k 是滞后 k 的自相关，一直加到它第一次降到 0）衡量相当于多少个。",
        )}
      </p>
      <pre className="overflow-x-auto border border-line bg-surface p-2 font-mono text-[11.5px] leading-relaxed">
        {t(
          "x ← start\nrepeat N times:\n  x′ ← x + w·z,  z ~ N(0, 1)\n  accept with probability min(1, π(x′)/π(x)):  draw u ~ U(0, 1), accept if u < π(x′)/π(x)\n  if accepted: x ← x′\n  record x",
          "x ← 起点\n重复 N 次：\n  x′ ← x + w·z，z ~ N(0, 1)\n  以概率 min(1, π(x′)/π(x)) 接受：抽 u ~ U(0, 1)，若 u < π(x′)/π(x) 则接受\n  若接受：x ← x′\n  记录 x",
        )}
      </pre>
      <MhExplorer />
      <Predict
        question={{
          en: "Sampling the coin's bias, θ^7(1 − θ)^3 on (0, 1). Which proposal width gives the most effective samples from 5,000 steps?",
          zh: "对硬币偏向 θ^7(1 − θ)^3（在 (0, 1) 上）采样。哪个提议宽度从 5,000 步中得到的有效样本最多？",
        }}
        options={[
          { en: "w = 0.01: it accepts almost every proposal", zh: "w = 0.01：它几乎接受每个提议" },
          { en: "w = 0.05", zh: "w = 0.05" },
          { en: "w = 0.2", zh: "w = 0.2" },
          { en: "w = 1: it can jump anywhere in one step", zh: "w = 1：它一步就能跳到任何地方" },
        ]}
        answer={2}
        explanation={{
          en: "w = 0.2: about 967 effective samples on average, with 59.6% of proposals accepted. w = 0.01 accepts 97.6% but gets about 12, and w = 0.05 about 150, because small steps leave each sample almost where the last one was. w = 1 gets about 519: its moves are bold, but it accepts only 16.5% of them, and every rejection repeats a sample. The target's standard deviation is about 0.13, and the best width is of that order.",
          zh: "w = 0.2：平均约 967 个有效样本，接受 59.6% 的提议。w = 0.01 接受 97.6% 却只得到约 12 个，w = 0.05 约 150 个，因为小步让每个样本几乎停在上一个的位置。w = 1 约 519 个：它的移动很大胆，但只接受 16.5%，每次拒绝都重复一个样本。目标分布的标准差约为 0.13，最好的宽度与它同一量级。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <MhTable />}
    </div>
  );
}
