"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, ComposedChart, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { kalman, kfTable, kfTrack, steadyGain, KF_P0, KF_PARTICLES, KF_QS, KF_R, KF_SEEDS, KF_STEPS } from "@/lib/algorithms/kalman";

const f3 = (x: number) => x.toFixed(3);
const f4 = (x: number) => x.toFixed(4);
const rms = (a: number[], b: number[]) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0) / a.length);

/** Track a random walk from noisy readings, one predict–update step at a time. */
export function KfExplorer({ initialQ = 0.1, initialSeed = 1, initialStep = 1 }: { initialQ?: number; initialSeed?: number; initialStep?: number }) {
  const { t } = useT();
  const [q, setQ] = useState(initialQ);
  const [seed, setSeed] = useState(initialSeed);
  const [step, setStep] = useState(initialStep);
  const tr = useMemo(() => kfTrack(q, seed), [q, seed]);
  const ks = useMemo(() => kalman(kfTrack(q, seed).z, q), [q, seed]);
  const s = ks[step - 1];
  const z = tr.z[step - 1];
  const prevMean = step === 1 ? 0 : ks[step - 2].mean;
  const prevVar = step === 1 ? KF_P0 : ks[step - 2].variance;
  const errK = rms(
    ks.map((k) => k.mean),
    tr.x,
  );
  const errZ = rms(tr.z, tr.x);
  const kInf = steadyGain(q);
  const track = tr.x.map((x, i) => ({ t: i + 1, x, z: tr.z[i], mean: ks[i].mean, lo: ks[i].mean - 2 * Math.sqrt(ks[i].variance), hi: ks[i].mean + 2 * Math.sqrt(ks[i].variance) }));
  const gains = ks.map((k, i) => ({ t: i + 1, gain: k.gain }));
  return (
    <div className="space-y-2 border border-line p-3" data-kf={`${q}|${seed}|${step}|${f3(z)}|${f4(s.gain)}|${f3(s.mean)}|${f4(s.variance)}|${f4(errK)}|${f4(errZ)}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("motion noise q", "运动噪声 q")}</span>
          <select className={selectClass} value={q} onChange={(e) => setQ(Number(e.target.value))}>
            {KF_QS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <div className="w-28">
          <Slider label={t("seed", "种子")} value={seed} min={1} max={KF_SEEDS} step={1} onChange={setSeed} />
        </div>
        <div className="w-48">
          <Slider label={t("step", "步")} value={step} min={1} max={KF_STEPS} step={1} onChange={setStep} />
        </div>
      </div>
      <p className="text-sm">
        {t(
          `Step ${step}. Predict: μ⁻ = ${f3(prevMean)}, P⁻ = ${f4(prevVar)} + ${q} = ${f4(s.priorVar)}. Reading z = ${f3(z)}. Gain K = P⁻/(P⁻ + r) = ${f4(s.priorVar)}/${f4(s.priorVar + KF_R)} = ${f4(s.gain)}. Update: μ = μ⁻ + K(z − μ⁻) = ${f3(s.mean)}, P = (1 − K)P⁻ = ${f4(s.variance)}. Over all ${KF_STEPS} steps the filter's mean is off by ${f4(errK)} (root mean square), the latest reading alone by ${f4(errZ)}. The gain settles at ${f4(kInf)}.`,
          `第 ${step} 步。预测：μ⁻ = ${f3(prevMean)}，P⁻ = ${f4(prevVar)} + ${q} = ${f4(s.priorVar)}。读数 z = ${f3(z)}。增益 K = P⁻/(P⁻ + r) = ${f4(s.priorVar)}/${f4(s.priorVar + KF_R)} = ${f4(s.gain)}。更新：μ = μ⁻ + K(z − μ⁻) = ${f3(s.mean)}，P = (1 − K)P⁻ = ${f4(s.variance)}。在全部 ${KF_STEPS} 步上，滤波器的均值误差（均方根）为 ${f4(errK)}，只用最新读数的误差为 ${f4(errZ)}。增益最终稳定在 ${f4(kInf)}。`,
        )}
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <figure className="min-w-0 space-y-1">
          <figcaption className="font-mono text-[11px] text-muted">{t("true position, readings, and the filter's mean ± 2 standard deviations", "真实位置、读数，以及滤波器的均值 ± 2 个标准差")}</figcaption>
          <div className="h-60 border border-line bg-surface/50 p-2">
            <ResponsiveContainer>
              <ComposedChart data={track} margin={{ top: 8, right: 12, bottom: 14, left: 0 }} title={t("Kalman filter tracking", "卡尔曼滤波跟踪")} desc={t("The true position, the noisy readings as dots, and the filter's mean with a band of two standard deviations, for each of the 50 steps." + CHART_KEYS.en, "50 步中每一步的真实位置、带噪声的读数（圆点），以及滤波器的均值和两个标准差的范围。" + CHART_KEYS.zh)}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                <XAxis dataKey="t" type="number" domain={[1, KF_STEPS]} ticks={[1, 10, 20, 30, 40, 50]} stroke="var(--muted)" fontSize={11} label={{ value: t("step", "步"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
                <YAxis stroke="var(--muted)" fontSize={11} width={36} tickFormatter={(v: number) => v.toFixed(0)} />
                <Tooltip {...tooltipStyle} formatter={(v) => f3(Number(v))} />
                <Legend verticalAlign="top" height={24} wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
                <ReferenceLine x={step} stroke="var(--muted)" strokeDasharray="3 3" />
                <Line type="linear" dataKey="x" name={t("true position", "真实位置")} stroke="var(--text)" strokeDasharray="5 4" strokeWidth={1.5} dot={false} isAnimationActive={false} />
                <Scatter dataKey="z" name={t("reading", "读数")} fill="var(--series-1)" isAnimationActive={false} />
                <Line type="linear" dataKey="mean" name={t("filter mean", "滤波均值")} stroke="var(--series-2)" strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line type="linear" dataKey="lo" name="−2σ" stroke="var(--series-2)" strokeOpacity={0.5} strokeWidth={1} dot={false} isAnimationActive={false} legendType="none" />
                <Line type="linear" dataKey="hi" name="+2σ" stroke="var(--series-2)" strokeOpacity={0.5} strokeWidth={1} dot={false} isAnimationActive={false} legendType="none" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </figure>
        <figure className="min-w-0 space-y-1">
          <figcaption className="font-mono text-[11px] text-muted">{t("gain K after each update; dashed: the steady gain. With r = 1 the updated variance equals the gain, since P = (1 − K)P⁻ = K·r", "每次更新后的增益 K；虚线：稳态增益。r = 1 时更新后的方差等于增益，因为 P = (1 − K)P⁻ = K·r")}</figcaption>
          <div className="h-60 border border-line bg-surface/50 p-2">
            <ResponsiveContainer>
              <LineChart data={gains} margin={{ top: 8, right: 12, bottom: 14, left: 0 }} title={t("Kalman gain", "卡尔曼增益")} desc={t("The gain at each of the 50 steps, with the steady-state gain as a dashed line." + CHART_KEYS.en, "50 步中每一步的增益，稳态增益画成虚线。" + CHART_KEYS.zh)}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                <XAxis dataKey="t" type="number" domain={[1, KF_STEPS]} ticks={[1, 10, 20, 30, 40, 50]} stroke="var(--muted)" fontSize={11} label={{ value: t("step", "步"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
                <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} stroke="var(--muted)" fontSize={11} width={36} />
                <Tooltip {...tooltipStyle} formatter={(v) => f4(Number(v))} />
                <ReferenceLine y={kInf} stroke="var(--muted)" strokeDasharray="4 3" />
                <ReferenceLine x={step} stroke="var(--muted)" strokeDasharray="3 3" />
                <Line type="linear" dataKey="gain" name={t("gain K", "增益 K")} stroke="var(--series-2)" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </figure>
      </div>
    </div>
  );
}

/** Tracking error of the Kalman filter, the latest reading and a particle filter for each motion noise. */
export function KfTable() {
  const { t } = useT();
  const rows = useMemo(() => kfTable(), []);
  return (
    <div className="space-y-2" data-kf-table={rows.map((r) => `${r.q}:${f4(r.steady)}/${f4(r.kalman)}/${f4(r.reading)}/${f4(r.particle)}/${r.distinct.toFixed(1)}`).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">q</th>
              <th className="pr-3 font-normal">{t("steady gain", "稳态增益")}</th>
              <th className="pr-3 font-normal">{t("Kalman error", "卡尔曼误差")}</th>
              <th className="pr-3 font-normal">{t("latest reading", "最新读数")}</th>
              <th className="pr-3 font-normal">{t(`particle filter (${KF_PARTICLES})`, `粒子滤波（${KF_PARTICLES}）`)}</th>
              <th className="font-normal">{t("distinct particles at the end", "最后剩下的不同粒子")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.q} className="border-t border-line">
                <td className="pr-3">{r.q}</td>
                <td className="pr-3">{f4(r.steady)}</td>
                <td className="pr-3">{f4(r.kalman)}</td>
                <td className="pr-3">{f4(r.reading)}</td>
                <td className="pr-3">{f4(r.particle)}</td>
                <td>{r.distinct.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Sensor noise r = ${KF_R}; errors are root mean squared distances from the true position over ${KF_STEPS} steps and seeds 1–${KF_SEEDS}; the particle filter uses the same model with ${KF_PARTICLES} particles and resamples after every reading`,
          `传感器噪声 r = ${KF_R}；误差是 ${KF_STEPS} 步和种子 1–${KF_SEEDS} 上与真实位置距离的均方根；粒子滤波使用同一模型、${KF_PARTICLES} 个粒子，每次读数后重采样`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "Because the motion and the sensor are linear with Gaussian noise, the Kalman filter's belief is the exact posterior, and nothing does better on average. The particle filter approximates the same posterior with 100 samples and is slightly worse in every row. With q = 0 its particles are never moved apart, so each resampling copies the heaviest ones until about 2 distinct positions are left (sample impoverishment): it still finds a target that does not move, but its spread no longer says how uncertain it is. With q = 1 the steady gain is (√5 − 1)/2 ≈ 0.618, and with q = 10 it is 0.916: a target that moves that much makes the latest reading nearly all that matters, and the filter's error, 0.934, is close to the reading's 0.994. Every reading is equally noisy here, so the gains, and hence the variances, are the same for every seed; only the means depend on the data.",
          "因为运动和传感器都是线性的、噪声是高斯的，卡尔曼滤波的信念就是精确的后验，平均而言没有什么能做得更好。粒子滤波用 100 个样本去逼近同一个后验，在每一行都稍差。q = 0 时，粒子从不被移开，所以每次重采样都复制最重的那几个，直到只剩大约 2 个不同的位置（样本贫化，sample impoverishment）：它仍能找到一个不动的目标，但它的散布已不再说明它有多不确定。q = 1 时稳态增益为 (√5 − 1)/2 ≈ 0.618，q = 10 时为 0.916：目标移动得那么多，几乎只有最新读数要紧，滤波器的误差 0.934 接近读数的 0.994。这里每个读数的噪声都一样大，所以增益以及方差对每个种子都相同；只有均值取决于数据。",
        )}
      </p>
    </div>
  );
}

/** The Kalman filter: exact filtering when everything is Gaussian. */
export function KalmanLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-kf-lab>
      <h3 className="font-medium">{t("The Kalman filter: tracking with Gaussian beliefs", "卡尔曼滤波：用高斯信念跟踪")}</h3>
      <p className="text-sm">
        {t(
          "The hidden Markov model filter above keeps a probability for each of a few states. When the state is a continuous position, each step moves by a Gaussian amount and each reading adds Gaussian noise, the belief stays Gaussian forever, so two numbers carry it: a mean μ and a variance P. Here the position does a random walk, x_t = x_{t−1} + w with w ~ N(0, q), and a sensor reads z_t = x_t + v with v ~ N(0, r), r = 1. Predict: the mean stays put and the variance grows, μ⁻ = μ, P⁻ = P + q. Update: the gain K = P⁻/(P⁻ + r) says how far to move towards the reading, μ = μ⁻ + K(z − μ⁻), and the variance shrinks, P = (1 − K)P⁻. A precise belief (small P⁻) or a noisy sensor (large r) gives a small gain; the update is Bayes' rule for two Gaussians, a precision-weighted average of the prediction and the reading.",
          "上面的隐马尔可夫模型滤波器为少数几个状态各保留一个概率。当状态是连续的位置，每一步移动一个高斯量、每次读数加上高斯噪声时，信念永远保持高斯，于是两个数就能承载它：均值 μ 和方差 P。这里位置做随机游走，x_t = x_{t−1} + w，w ~ N(0, q)；传感器读数 z_t = x_t + v，v ~ N(0, r)，r = 1。预测：均值不变，方差增大，μ⁻ = μ，P⁻ = P + q。更新：增益（gain）K = P⁻/(P⁻ + r) 说明要朝读数移动多远，μ = μ⁻ + K(z − μ⁻)，方差缩小，P = (1 − K)P⁻。信念精确（P⁻ 小）或传感器噪声大（r 大）时增益小；这一更新就是两个高斯的贝叶斯法则，即预测和读数按精度加权的平均。",
        )}
      </p>
      <KfExplorer />
      <Predict
        question={{
          en: "Motion noise q = 0.1, sensor noise r = 1, starting from variance 1. The first gain is 1.1/2.1 ≈ 0.52. What happens to the gain as readings keep arriving?",
          zh: "运动噪声 q = 0.1，传感器噪声 r = 1，初始方差为 1。第一个增益是 1.1/2.1 ≈ 0.52。随着读数不断到来，增益会怎样？",
        }}
        options={[
          { en: "It falls towards 0: with enough readings, new ones stop mattering", zh: "它趋近 0：读数足够多后，新读数不再重要" },
          { en: "It settles at a positive value and stays there", zh: "它稳定在一个正值上并保持不变" },
          { en: "It stays at 0.52", zh: "它保持在 0.52" },
          { en: "It rises towards 1", zh: "它趋近 1" },
        ]}
        answer={1}
        explanation={{
          en: "It settles: 0.524, 0.384, 0.326, 0.299, 0.285, … and 0.2702 by step 50, the steady gain K = P⁻/(P⁻ + r) with P⁻ = (q + √(q² + 4qr))/2. Each update shrinks the variance, but each prediction adds q back, and the two balance. It falls to 0 only when q = 0, a target that never moves: then the gain is 1/(t + 1) and the filter becomes a running average of all the readings and the prior.",
          zh: "它会稳定下来：0.524、0.384、0.326、0.299、0.285……到第 50 步为 0.2702，即稳态增益（P⁻ = (q + √(q² + 4qr))/2，K = P⁻/(P⁻ + r)）。每次更新缩小方差，但每次预测又加回 q，两者达到平衡。只有当 q = 0、目标从不移动时，它才趋近 0：此时增益是 1/(t + 1)，滤波器变成所有读数和先验的累积平均。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <KfTable />}
    </div>
  );
}
