"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { FAMILIES, MIX_EPS, MIX_SIZES, mixRun, spectralGap, stationaryOf, type Family, type MixRow } from "@/lib/algorithms/mixing";

/** mixRow for every family and size; recomputed by a unit test. */
export const MIX_RECORDED: MixRow[] = [
  { family: "path", n: 4, tMix: 4, tRel: 4, lower: 2.08, upper: 12.71 },
  { family: "path", n: 8, tMix: 19, tRel: 20.2, lower: 13.31, upper: 81.29 },
  { family: "path", n: 16, tMix: 86, tRel: 91.52, lower: 62.75, upper: 438.17 },
  { family: "path", n: 32, tMix: 365, tRel: 389.81, lower: 269.5, upper: 2149.2 },
  { family: "cycle", n: 4, tMix: 1, tRel: 2, lower: 0.69, upper: 5.55 },
  { family: "cycle", n: 8, tMix: 6, tRel: 6.83, lower: 4.04, upper: 23.67 },
  { family: "cycle", n: 16, tMix: 25, tRel: 26.27, lower: 17.52, upper: 109.27 },
  { family: "cycle", n: 32, tMix: 98, tRel: 104.09, lower: 71.45, upper: 505.03 },
  { family: "complete", n: 4, tMix: 2, tRel: 1.5, lower: 0.35, upper: 4.16 },
  { family: "complete", n: 8, tMix: 2, tRel: 1.75, lower: 0.52, upper: 6.07 },
  { family: "complete", n: 16, tMix: 2, tRel: 1.88, lower: 0.61, upper: 7.8 },
  { family: "complete", n: 32, tMix: 2, tRel: 1.94, lower: 0.65, upper: 9.4 },
];

/** Distance to stationarity of a lazy walk, step by step from the worst start. */
export function MixingExplorer({ initialFamily = "path" as Family, initialN = 12, initialT = 0 }: { initialFamily?: Family; initialN?: number; initialT?: number }) {
  const { t } = useT();
  const [family, setFamily] = useState<Family>(initialFamily);
  const [n, setN] = useState(initialN);
  const [step, setStep] = useState(initialT);
  const { run, tMix, gap, pi } = useMemo(() => {
    const first = mixRun(family, n, 20000, 0);
    const T = Math.max(10, 2 * (first.tMix ?? 10));
    return { run: mixRun(family, n, T, T), tMix: first.tMix!, gap: spectralGap(family, n), pi: stationaryOf(family, n) };
  }, [family, n]);
  const T = run.distance.length - 1;
  const k = Math.min(step, T);
  const mu = run.dists[k];
  const tRel = 1 / gap;
  const piMin = Math.min(...pi);
  const every = Math.max(1, Math.ceil(T / 120));
  const data = run.distance.map((d, i) => ({ t: i, d: Number(d.toFixed(4)) })).filter((x) => x.t % every === 0 || x.t === T);
  const name: Record<Family, string> = { path: t("path", "路径"), cycle: t("cycle", "环"), complete: t("complete graph", "完全图") };
  const max = Math.max(...mu, ...pi);
  return (
    <div className="space-y-3 border border-line p-3" data-mix={`${family}|${n}|${k}/${T}|${tMix}|${tRel.toFixed(2)}|${run.distance[k].toFixed(4)}|${run.worst[k]}`}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("graph", "图")}</span>
          <select className={selectClass} value={family} onChange={(e) => (setFamily(e.target.value as Family), setStep(0))}>
            {FAMILIES.map((f) => (
              <option key={f} value={f}>
                {name[f]}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-40">
          <Slider label={t("states n", "状态数 n")} value={n} min={3} max={32} onChange={(v) => (setN(v), setStep(0))} format={(v) => `${v}`} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("step t", "步数 t")} value={k} min={0} max={T} onChange={setStep} format={(v) => `${v} / ${T}`} />
        </div>
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("distribution from the worst start", "从最差起点出发的分布")}>
        <div className="flex h-24 items-end gap-px" style={{ minWidth: `${n * 10}px` }} role="img" aria-label={t(`bars: the walk's distribution after ${k} steps from state ${run.worst[k]}; ticks: the stationary distribution`, `柱：从状态 ${run.worst[k]} 出发 ${k} 步后游走的分布；刻度：平稳分布`)}>
          {mu.map((m, i) => (
            <div key={i} className="relative flex h-full flex-1 items-end">
              <div className="w-full bg-[var(--series-1)]" style={{ height: `${(100 * m) / max}%` }} />
              <div className="absolute inset-x-0 h-0.5 bg-[var(--series-3)]" style={{ bottom: `${(100 * pi[i]) / max}%` }} />
            </div>
          ))}
        </div>
      </div>
      <p className="text-sm">
        {t(
          `After ${k} step${k === 1 ? "" : "s"} the worst start is state ${run.worst[k]}, and its distribution (bars) is at total-variation distance ${run.distance[k].toFixed(4)} from the stationary distribution (ticks, proportional to degree). The distance first drops to ${MIX_EPS} or below at step ${tMix}: that is the mixing time. The spectral gap is ${gap.toFixed(4)}, so the relaxation time is ${tRel.toFixed(2)}, and the standard bounds put the mixing time between ${((tRel - 1) * Math.LN2).toFixed(2)} and ${(tRel * Math.log(4 / piMin)).toFixed(2)}.`,
          `${k} 步之后最差的起点是状态 ${run.worst[k]}，它的分布（柱）与平稳分布（刻度，与度数成正比）之间的总变差距离为 ${run.distance[k].toFixed(4)}。距离在第 ${tMix} 步首次降到 ${MIX_EPS} 或以下：这就是混合时间。谱间隙为 ${gap.toFixed(4)}，所以弛豫时间为 ${tRel.toFixed(2)}，标准界把混合时间限定在 ${((tRel - 1) * Math.LN2).toFixed(2)} 与 ${(tRel * Math.log(4 / piMin)).toFixed(2)} 之间。`,
        )}
      </p>
      <div className="h-56 w-full">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 14, left: 4 }} title={t("Distance to stationarity over time", "随时间变化的到平稳分布的距离")} desc={t("The largest total-variation distance to the stationary distribution over all starting states, after each step of the lazy walk, with the 1/4 threshold that defines the mixing time." + CHART_KEYS.en, "懒惰游走每一步之后，所有起点中到平稳分布的最大总变差距离，并标出定义混合时间的 1/4 阈值。" + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
            <XAxis dataKey="t" type="number" domain={[0, T]} stroke="var(--muted)" fontSize={11} label={{ value: t("step t", "步数 t"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[0, 1]} stroke="var(--muted)" fontSize={11} label={{ value: t("d(t)", "d(t)"), angle: -90, position: "insideLeft", fill: "var(--muted)", fontSize: 11, dy: 10 }} />
            <Tooltip {...tooltipStyle} labelFormatter={(l) => t(`step ${l}`, `第 ${l} 步`)} />
            <ReferenceLine y={MIX_EPS} stroke="var(--muted)" strokeDasharray="4 4" label={{ value: t("1/4", "1/4"), position: "insideTopRight", fill: "var(--muted)", fontSize: 11 }} />
            <ReferenceLine x={k} stroke="var(--current)" strokeDasharray="2 2" />
            <Line dataKey="d" name={t("worst-start distance d(t)", "最差起点距离 d(t)")} stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Mixing times against relaxation times and the standard bounds. */
export function MixingTable({ rows = MIX_RECORDED }: { rows?: MixRow[] }) {
  const { t } = useT();
  const name: Record<Family, string> = { path: t("path", "路径"), cycle: t("cycle", "环"), complete: t("complete graph", "完全图") };
  const get = (f: Family, n: number) => rows.find((r) => r.family === f && r.n === n)!;
  return (
    <div className="space-y-2" data-mix-table={rows.map((r) => `${r.family}${r.n}:${r.tMix}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("mixing time table", "混合时间表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("graph", "图")}</th>
              {MIX_SIZES.map((n) => (
                <th key={n} className="min-w-36 pr-3 font-normal">
                  {t(`n = ${n}: t_mix / t_rel [bounds]`, `n = ${n}：t_mix / t_rel [界]`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {FAMILIES.map((f) => (
              <tr key={f} className="border-t border-line">
                <td className="whitespace-nowrap pr-3">{name[f]}</td>
                {MIX_SIZES.map((n) => {
                  const r = get(f, n);
                  return (
                    <td key={n} className="whitespace-nowrap pr-3">
                      {r.tMix} / {r.tRel} [{r.lower}, {r.upper}]
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "t_mix: first step at which the worst-start total-variation distance is at most 1/4; t_rel = 1 / spectral gap, with the gap computed from the eigenvalues; bounds: (t_rel − 1) ln 2 and t_rel ln(4 / π_min)",
          "t_mix：最差起点总变差距离首次不超过 1/4 的步数；t_rel = 1 / 谱间隙，间隙由特征值算出；界：(t_rel − 1) ln 2 与 t_rel ln(4 / π_min)",
        )}
      </p>
      <p className="text-sm">
        {t(
          `Doubling the length of a path or cycle roughly quadruples the mixing time (path ${get("path", 16).tMix} → ${get("path", 32).tMix}, cycle ${get("cycle", 16).tMix} → ${get("cycle", 32).tMix}): a random walk spreads like a diffusion, covering a distance of about √t in t steps, so crossing n states takes about n² steps. The cycle mixes three to four times faster than the path of the same size, because its farthest point is half as far away. The complete graph mixes in ${get("complete", 32).tMix} steps at any size, since a single move already lands anywhere; the second step is only the price of the lazy coin. In every row the relaxation time tracks the mixing time closely and both bounds hold; the upper bound is loose by a factor of about ln(4/π_min), which grows only slowly with n.`,
          `把路径或环的长度加倍，混合时间大约变为四倍（路径 ${get("path", 16).tMix} → ${get("path", 32).tMix}，环 ${get("cycle", 16).tMix} → ${get("cycle", 32).tMix}）：随机游走像扩散一样传播，t 步大约走出 √t 的距离，所以跨越 n 个状态大约需要 n² 步。环比同样大小的路径混合快三到四倍，因为它最远的点只有一半远。完全图无论大小都在 ${get("complete", 32).tMix} 步内混合，因为一次移动就能落到任何地方；第二步只是懒惰硬币的代价。每一行中弛豫时间都与混合时间很接近，两个界也都成立；上界宽松了大约 ln(4/π_min) 倍，而它随 n 增长得很慢。`,
        )}
      </p>
    </div>
  );
}

/** Mixing times of lazy random walks. */
export function MixingLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const a = MIX_RECORDED.find((r) => r.family === "path" && r.n === 16)!.tMix,
    b = MIX_RECORDED.find((r) => r.family === "path" && r.n === 32)!.tMix;
  const ratio = b / a;
  return (
    <div className="space-y-3 border-t border-line pt-4" data-mix-lab>
      <h3 className="font-medium">{t("Mixing time: how fast a random walk forgets where it started", "混合时间（mixing time）：随机游走多快忘记起点")}</h3>
      <p className="text-sm">
        {t(
          "PageRank, Gibbs sampling and Metropolis–Hastings all rely on a Markov chain reaching its stationary distribution, but they never say how long that takes. The mixing time answers it: the number of steps after which, from the worst possible start, the chain's distribution is within total-variation distance 1/4 of stationarity. Here the chains are lazy random walks, which stay put with probability 1/2 and otherwise move to a random neighbour.",
          "PageRank、吉布斯采样和 Metropolis–Hastings 都依赖马尔可夫链到达平稳分布，却都没说需要多久。混合时间回答了这个问题：从最差的起点出发，经过多少步后链的分布与平稳分布的总变差距离不超过 1/4。这里的链是懒惰随机游走：以 1/2 的概率留在原地，否则移到一个随机邻居。",
        )}
      </p>
      <TeX block>{"d(t) = \\max_x \\tfrac12 \\sum_y \\big|P^t(x, y) - \\pi(y)\\big|,\\qquad t_{\\text{mix}} = \\min\\{t : d(t) \\le \\tfrac14\\},\\qquad t_{\\text{rel}} = \\frac{1}{1 - \\lambda_2}"}</TeX>
      <p className="text-sm">
        {t(
          "Pᵗ(x, y) is the probability of being at y after t steps from x, π is the stationary distribution, and λ₂ is the second-largest eigenvalue of the transition matrix. The distance to stationarity shrinks roughly like λ₂ᵗ in the long run, so the relaxation time 1/(1 − λ₂) sets the time scale of mixing.",
          "Pᵗ(x, y) 是从 x 出发 t 步后位于 y 的概率，π 是平稳分布，λ₂ 是转移矩阵的第二大特征值。长期来看到平稳分布的距离大致按 λ₂ᵗ 缩小，所以弛豫时间 1/(1 − λ₂) 决定了混合的时间尺度。",
        )}
      </p>
      <MixingExplorer />
      <Predict
        question={{
          en: `A lazy random walk on a path of 16 states mixes in ${a} steps. How long does a path of 32 states take?`,
          zh: `16 个状态的路径上的懒惰随机游走在 ${a} 步内混合。32 个状态的路径需要多久？`,
        }}
        options={[
          { en: "About twice as long", zh: "大约两倍" },
          { en: "About four times as long", zh: "大约四倍" },
          { en: "About the same: each step still moves at most one state", zh: "差不多：每一步仍最多移动一个状态" },
        ]}
        answer={ratio > 3 && ratio < 5 ? 1 : ratio > 1.5 ? 0 : 2}
        explanation={{
          en: `${b} steps, ${ratio.toFixed(1)} times as long. A random walk does not travel in a straight line: after t steps it has typically wandered about √t states from where it started, so reaching the far end of a path of n states takes on the order of n² steps. Doubling n multiplies the mixing time by about 4.`,
          zh: `${b} 步，是原来的 ${ratio.toFixed(1)} 倍。随机游走不走直线：t 步之后它通常只离起点约 √t 个状态，所以到达 n 个状态的路径的另一端大约需要 n² 量级的步数。把 n 加倍，混合时间大约乘以 4。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <MixingTable />}
    </div>
  );
}
