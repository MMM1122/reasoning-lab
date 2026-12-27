"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { filter, machineHMM, MACHINE_SEQUENCE, PARTICLE_COUNTS, particleFilter } from "@/lib/algorithms/hmm";
import { mulberry32 } from "@/lib/random/rng";

const f3 = (x: number) => x.toFixed(3);
export const PF_SEEDS = 30;
/**
 * particleError(machineHMM(), MACHINE_SEQUENCE, n, 30, mulberry32) for each of PARTICLE_COUNTS, recorded so the page does
 * not rerun 30 seeds × 5 sizes on mount; a unit test reruns it and checks these values.
 */
export const PARTICLE_ERROR_RECORDED: Record<number, number> = { 10: 0.147, 30: 0.0778, 100: 0.0372, 300: 0.0201, 1000: 0.0129 };
const VIEW_COUNTS = [10, 100, 1000];

/** Particle filtering on the machine model, beside the exact filter. */
export function ParticleFilter() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const ratio = PARTICLE_ERROR_RECORDED[100] / PARTICLE_ERROR_RECORDED[1000];
  // the option whose shrink factor is closest to the recorded one, on a log scale
  const answer = [10, Math.sqrt(10), 1].map((r) => Math.abs(Math.log(ratio / r))).reduce((best, d, i, all) => (d < all[best] ? i : best), 0);
  return (
    <div className="space-y-3 border-t border-line pt-4" data-pf>
      <h3 className="font-medium">{t("Particle filtering: the same belief from samples", "粒子滤波：用样本得到同样的信念")}</h3>
      <p className="text-sm">
        {t(
          "With two states the exact filter is cheap, but with many states, or continuous ones, summing over every state is not. A particle filter keeps N sampled states (particles) instead. Each hour every particle moves by a random draw from the transition model; each is weighted by how likely it makes the check's result; the weighted shares are the estimate of the belief; then N particles are drawn again in proportion to their weights (resampling), so likely states multiply and unlikely ones die out. Here it runs on the machine model with its default settings and checks, so it can be compared with the exact belief.",
          "两个状态时精确滤波很便宜，但状态很多或是连续的时候，对每个状态求和就不行了。粒子滤波（particle filter）改为保留 N 个采样得到的状态（粒子）。每小时，每个粒子按转移模型随机移动一步；每个粒子按它使检查结果出现的可能性加权；加权份额就是对信念的估计；然后按权重重新抽取 N 个粒子（重采样），于是可能的状态增多，不太可能的状态消失。这里它在机器模型的默认设置和默认检查序列上运行，因此可以与精确信念比较。",
        )}
      </p>
      <Predict
        question={{ en: `Averaged over the ${MACHINE_SEQUENCE.length} hours and ${PF_SEEDS} seeds, 100 particles miss the exact P(Faulty) by ${f3(PARTICLE_ERROR_RECORDED[100])}. With ten times as many particles, 1,000, how much smaller is the average error?`, zh: `在 ${MACHINE_SEQUENCE.length} 个小时和 ${PF_SEEDS} 个种子上平均，100 个粒子与精确 P(故障) 相差 ${f3(PARTICLE_ERROR_RECORDED[100])}。粒子数增加十倍到 1,000 时，平均误差小多少？` }}
        options={[
          { en: "About 10 times smaller", zh: "大约小 10 倍" },
          { en: "About 3 times smaller", zh: "大约小 3 倍" },
          { en: "Hardly smaller at all", zh: "几乎没有变小" },
        ]}
        answer={answer}
        explanation={{
          en: `About 3 times: ${f3(PARTICLE_ERROR_RECORDED[1000])} against ${f3(PARTICLE_ERROR_RECORDED[100])}, a factor of ${ratio.toFixed(2)}. A share estimated from N samples has a standard error proportional to 1/√N, so ten times the particles buys about √10 ≈ 3.2 times the accuracy, for ten times the work. Resampling adds some noise of its own, but the 1/√N rate is what dominates.`,
          zh: `大约 3 倍：${f3(PARTICLE_ERROR_RECORDED[1000])} 对 ${f3(PARTICLE_ERROR_RECORDED[100])}，相差 ${ratio.toFixed(2)} 倍。用 N 个样本估计的份额，其标准误差与 1/√N 成正比，所以粒子数增加十倍，只换来约 √10 ≈ 3.2 倍的精度，而计算量增加了十倍。重采样本身也会带来一些噪声，但起主导作用的是 1/√N 的速度。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <ParticleRun />
          <ParticleErrorChart />
        </>
      )}
    </div>
  );
}

/** One run, hour by hour: the exact belief, the particles after moving, the weighted estimate, and the particles after resampling. */
export function ParticleRun() {
  const { t } = useT();
  const [n, setN] = useState(100);
  const [seed, setSeed] = useState(1);
  const h = useMemo(() => machineHMM(), []);
  const exact = useMemo(() => filter(h, MACHINE_SEQUENCE), [h]);
  const run = useMemo(() => particleFilter(h, MACHINE_SEQUENCE, n, mulberry32(seed)), [h, n, seed]);
  const err = run.reduce((s, r, i) => s + Math.abs(r.estimate[1] - exact[i].belief[1]), 0) / run.length;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-0.5 font-mono text-xs text-muted">
          {t("particles N", "粒子数 N")}
          <select className={selectClass} value={n} onChange={(e) => setN(Number(e.target.value))}>
            {VIEW_COUNTS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <div className="w-48">
          <Slider label={t("seed", "种子")} value={seed} min={1} max={PF_SEEDS} onChange={setSeed} />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="whitespace-nowrap border border-line font-mono text-[11.5px]" data-pf-run={run.map((r) => f3(r.estimate[1])).join("|")}>
          <thead>
            <tr className="text-muted">
              <th className="px-2 text-left font-normal">{t("hour", "小时")}</th>
              <th className="px-2 text-left font-normal">{t("check", "检查")}</th>
              <th className="px-2 text-right font-normal">{t("exact P(Faulty)", "精确 P(故障)")}</th>
              <th className="px-2 text-right font-normal">{t("Faulty after moving", "移动后故障数")}</th>
              <th className="px-2 text-right font-normal">{t("weighted estimate", "加权估计")}</th>
              <th className="px-2 text-right font-normal">{t("Faulty after resampling", "重采样后故障数")}</th>
            </tr>
          </thead>
          <tbody>
            {run.map((r, i) => (
              <tr key={r.t} className="border-t border-line">
                <td className="px-2">{r.t}</td>
                <td className={`px-2 ${r.obs === 1 ? "text-[var(--error)]" : ""}`}>{r.obs === 1 ? t("fail", "未通过") : r.obs === 0 ? t("pass", "通过") : t("no check", "未检查")}</td>
                <td className="px-2 text-right">{f3(exact[i].belief[1])}</td>
                <td className="px-2 text-right">
                  {r.moved[1]} / {n}
                </td>
                <td className="px-2 text-right">{f3(r.estimate[1])}</td>
                <td className="px-2 text-right">
                  {r.resampled[1]} / {n}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm" data-pf-err={f3(err)}>
        {t(
          `This run's average error: ${f3(err)}. A failed check gives each Faulty particle six times the weight of a Working one (0.6 against 0.1), so after resampling the Faulty count jumps; a pass gives Working particles 2.25 times the weight (0.9 against 0.4). With N = 10 the estimate can only move in coarse steps, and a state with no particles left gets no weight at all until a transition puts some back.`,
          `本次运行的平均误差：${f3(err)}。检查未通过时，每个故障粒子的权重是正常粒子的六倍（0.6 对 0.1），所以重采样后故障数会跃升；检查通过时，正常粒子的权重是故障粒子的 2.25 倍（0.9 对 0.4）。N = 10 时估计只能粗略地跳动，而一个没有粒子的状态完全得不到权重，直到某次转移再把粒子放回去。`,
        )}
      </p>
    </div>
  );
}

/** The recorded average error for each particle count, with the 1/√N curve through N = 100 for comparison. */
export function ParticleErrorChart() {
  const { t } = useT();
  const at100 = PARTICLE_ERROR_RECORDED[100];
  const data = PARTICLE_COUNTS.map((n) => ({ n: String(n), err: PARTICLE_ERROR_RECORDED[n], root: at100 * Math.sqrt(100 / n) }));
  return (
    <div className="space-y-2">
      <div className="h-56 border border-line bg-surface/50 p-2" data-pf-errors={PARTICLE_COUNTS.map((n) => PARTICLE_ERROR_RECORDED[n]).join("|")}>
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("Particle filter error by number of particles", "粒子滤波误差与粒子数")} desc={t(`For 10 to 1,000 particles, the error of the particle estimate of P(Faulty) against the exact filter, averaged over ${MACHINE_SEQUENCE.length} hours and ${PF_SEEDS} seeds, next to a curve falling as 1/√N through the value at 100 particles.` + CHART_KEYS.en, `粒子数从 10 到 1,000 时，P(故障) 的粒子估计相对精确滤波的误差（在 ${MACHINE_SEQUENCE.length} 个小时和 ${PF_SEEDS} 个种子上平均），旁边是一条经过 100 个粒子处的值、按 1/√N 下降的曲线。` + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="n" stroke="var(--muted)" fontSize={11} label={{ value: t("particles N", "粒子数 N"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[0, 0.15]} ticks={[0, 0.05, 0.1, 0.15]} tickFormatter={(v: number) => v.toFixed(2)} stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} formatter={(v) => (typeof v === "number" ? v.toFixed(4) : String(v))} />
            <Legend wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
            <Line type="linear" dataKey="err" name={t("average error", "平均误差")} stroke="var(--series-1)" strokeWidth={2} dot={{ r: 4 }} />
            <Line type="linear" dataKey="root" name={t("1/√N through N = 100", "经过 N = 100 的 1/√N")} stroke="var(--series-2)" strokeWidth={2} strokeDasharray="4 4" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm">
        {t(
          `Average error: ${PARTICLE_COUNTS.map((n) => `${n} particles ${PARTICLE_ERROR_RECORDED[n]}`).join(", ")}. The x-axis is not to scale: each step multiplies N by about 3, and the error falls by about √3 each time. At 10 and 30 particles the error is above the curve: with so few particles a state can be left with none after resampling, and the estimate stays wrong until a transition puts some back.`,
          `平均误差：${PARTICLE_COUNTS.map((n) => `${n} 个粒子 ${PARTICLE_ERROR_RECORDED[n]}`).join("，")}。横轴不按比例：每一步 N 大约乘以 3，误差每次大约下降 √3 倍。在 10 和 30 个粒子时误差高于这条曲线：粒子这么少时，重采样后某个状态可能一个粒子也不剩，估计会一直错，直到某次转移再把粒子放回去。`,
        )}
      </p>
    </div>
  );
}
