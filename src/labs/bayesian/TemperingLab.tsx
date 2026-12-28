"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { selectClass } from "@/components/simulation/Controls";
import { ladder, leftShare, modeSwitches, ptDensity, ptRun, PT_BUDGET, PT_GAPS, PT_LEFT, ptTrueLeft, PT_SEED, PT_SEEDS, PT_SIZES, PT_TMAX, type PtRow } from "@/lib/algorithms/tempering";

/** ptRow(K, d) for every number of chains and both gaps; recomputed by a unit test. */
export const PT_RECORDED: PtRow[] = [
  { K: 1, d: 3, iterations: 20000, weightError: 0.0452, stuck: 0, switches: 62.09, swapRate: 0.0000 },
  { K: 2, d: 3, iterations: 10000, weightError: 0.0128, stuck: 0, switches: 1913.89, swapRate: 0.4583 },
  { K: 4, d: 3, iterations: 5000, weightError: 0.0227, stuck: 0, switches: 529.88, swapRate: 0.7974 },
  { K: 8, d: 3, iterations: 2500, weightError: 0.0449, stuck: 0, switches: 140.67, swapRate: 0.9114 },
  { K: 1, d: 5, iterations: 20000, weightError: 0.6498, stuck: 84, switches: 0.18, swapRate: 0.0000 },
  { K: 2, d: 5, iterations: 10000, weightError: 0.0225, stuck: 0, switches: 1800.61, swapRate: 0.4099 },
  { K: 4, d: 5, iterations: 5000, weightError: 0.0385, stuck: 0, switches: 539.32, swapRate: 0.7743 },
  { K: 8, d: 5, iterations: 2500, weightError: 0.0688, stuck: 0, switches: 131.78, swapRate: 0.9022 },
];

const SAMPLES = 20;
const get = (rows: PtRow[], K: number, d: number) => rows.find((r) => r.K === K && r.d === d)!;
const BINS = Array.from({ length: 36 }, (_, i) => -9 + i * 0.5);

/** Parallel tempering against one Metropolis chain on a two-mode target. */
export function TemperingLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const e = (K: number) => get(PT_RECORDED, K, 5).weightError;
  const best = PT_SIZES.filter((K) => K > 1).reduce((a, K) => (e(K) < e(a) ? K : a), 2);
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-pt-lab>
      <h3 className="font-medium">{t("Parallel tempering: hot chains carry the cold one between modes", "并行回火：热链把冷链带过模式之间")}</h3>
      <p className="text-sm">
        {t(
          `A random-walk Metropolis chain on 0.3 N(−d, 1) + 0.7 N(d, 1) has to cross the valley between the modes one small step at a time, and each step into the valley is accepted with probability π(x′)/π(x), which is tiny when the modes are far apart. Parallel tempering (also called replica exchange) runs K chains at once. Chain k samples π(x)^(1/T_k) at temperature T_k, from T_1 = 1 up to T_K = ${PT_TMAX}; raising π to the power 1/T flattens the valley, so the hot chains cross easily. After every round of ordinary Metropolis steps (width √T_k), one neighbouring pair of chains, chosen at random, proposes to swap their states. The swap is accepted with the probability below, which keeps the product of all the tempered targets stationary, so the chain at T = 1 still samples π itself; only its samples are kept. The cost is counted in density evaluations: K per round, so at a fixed budget of ${PT_BUDGET.toLocaleString("en-US")} evaluations, K chains get ${PT_BUDGET.toLocaleString("en-US")}/K rounds. A swap reuses densities already computed and costs nothing extra.`,
          `在 0.3 N(−d, 1) + 0.7 N(d, 1) 上的随机游走 Metropolis 链必须一小步一小步地穿过两个模式之间的山谷，每一步走进山谷被接受的概率是 π(x′)/π(x)，模式相距很远时它非常小。并行回火（parallel tempering，也叫副本交换 replica exchange）同时运行 K 条链。第 k 条链在温度 T_k 下对 π(x)^(1/T_k) 采样，T_1 = 1，一直到 T_K = ${PT_TMAX}；把 π 取 1/T 次方会压平山谷，所以热链很容易穿过。每轮普通的 Metropolis 步（宽度 √T_k）之后，随机选一对相邻的链，提议交换它们的状态。交换按下面的概率接受，这样所有回火目标的乘积保持平稳，于是 T = 1 的链仍然对 π 本身采样；只保留它的样本。代价按密度计算次数计：每轮 K 次，所以在 ${PT_BUDGET.toLocaleString("en-US")} 次计算的固定预算下，K 条链只有 ${PT_BUDGET.toLocaleString("en-US")}/K 轮。交换复用已经算好的密度，不额外花费。`,
        )}
      </p>
      <TeX block>{"P(\\text{swap } x_k \\leftrightarrow x_{k+1}) = \\min\\Big(1,\\ \\exp\\big[(1/T_k - 1/T_{k+1})(\\log \\pi(x_{k+1}) - \\log \\pi(x_k))\\big]\\Big)"}</TeX>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "x_k: state of the chain at temperature T_k; a swap that moves the higher-density state to the colder chain is always accepted; the reverse is accepted with probability below 1",
          "x_k：温度 T_k 下链的状态；把密度较高的状态换到较冷的链的交换总被接受；反过来则以小于 1 的概率接受",
        )}
      </p>
      <TemperingExplorer />
      <Predict
        question={{
          en: `Wide gap (d = 5), ${PT_BUDGET.toLocaleString("en-US")} density evaluations in total, temperatures spaced evenly on a log scale from 1 to ${PT_TMAX}. Which number of chains estimates the weight of the smaller mode (${PT_LEFT}) best, averaged over ${PT_SEEDS} seeds?`,
          zh: `宽间隔（d = 5），总共 ${PT_BUDGET.toLocaleString("en-US")} 次密度计算，温度在对数尺度上从 1 到 ${PT_TMAX} 均匀分布。在 ${PT_SEEDS} 个种子上平均，几条链对较小模式权重（${PT_LEFT}）的估计最好？`,
        }}
        options={[
          { en: "2 chains", zh: "2 条链" },
          { en: "4 chains", zh: "4 条链" },
          { en: "8 chains: the most swaps are accepted", zh: "8 条链：被接受的交换最多" },
        ]}
        answer={[2, 4, 8].indexOf(best)}
        explanation={{
          en: `${best} chains: a mean error of ${e(best).toFixed(4)}, against ${e(4).toFixed(4)} for 4 and ${e(8).toFixed(4)} for 8 (one chain: ${e(1).toFixed(4)}, stuck in its starting mode on ${get(PT_RECORDED, 1, 5).stuck} of ${PT_SEEDS} seeds). Swaps between 1 and ${PT_TMAX} are already accepted ${(100 * get(PT_RECORDED, 2, 5).swapRate).toFixed(0)}% of the time, so extra rungs buy little, while each one takes a share of the budget away from the cold chain and makes a state climb more rungs, one random swap at a time, to get from the hot end to the cold end.`,
          zh: `${best} 条链：平均误差 ${e(best).toFixed(4)}，4 条为 ${e(4).toFixed(4)}，8 条为 ${e(8).toFixed(4)}（单条链：${e(1).toFixed(4)}，在 ${PT_SEEDS} 个种子中有 ${get(PT_RECORDED, 1, 5).stuck} 个困在起始模式里）。1 与 ${PT_TMAX} 之间的交换已经有 ${(100 * get(PT_RECORDED, 2, 5).swapRate).toFixed(0)}% 被接受，所以多加梯级收益很小，而每加一级都从冷链那里分走一份预算，还让一个状态要一次一次地随机交换、爬过更多梯级才能从热端到达冷端。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <TemperingTable />}
    </div>
  );
}

/** One parallel-tempering run: the cold chain's trace and histogram against the exact density, and the swap rates. */
export function TemperingExplorer({ initialGap = 5, initialK = 2, initialSample = 0 }: { initialGap?: number; initialK?: number; initialSample?: number }) {
  const { t } = useT();
  const [d, setD] = useState(initialGap);
  const [K, setK] = useState(initialK);
  const [sample, setSample] = useState(initialSample);
  const seed = PT_SEED + 1000 * d + 100 * K + sample + 1;
  const run = useMemo(() => ptRun(K, d, seed), [K, d, seed]);
  const share = leftShare(run.cold);
  const switches = modeSwitches(run.cold);
  const n = run.cold.length;
  const W = 600;
  const H = 120;
  const y = (x: number) => H / 2 - (x / 9) * (H / 2 - 4);
  const stride = Math.max(1, Math.floor(n / W));
  const pts = (xs: number[]) => xs.filter((_, i) => i % stride === 0).map((x, i) => `${((i * stride) / n) * W},${y(Math.max(-9, Math.min(9, x)))}`).join(" ");
  const hist = BINS.map((b) => run.cold.filter((x) => x >= b && x < b + 0.5).length / n / 0.5);
  const dens = BINS.map((b) => ptDensity(b + 0.25, d));
  const hmax = Math.max(...hist, ...dens);
  const rates = run.swapRate.map((r) => r.toFixed(3));
  return (
    <div className="space-y-2 border border-line p-3" data-pt={`${d}|${K}|${sample + 1}|${share.toFixed(4)}|${switches}|${rates.join("/")}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("gap d", "间隔 d")}</span>
          <select className={`${selectClass} max-w-full`} value={d} onChange={(e) => setD(Number(e.target.value))}>
            {PT_GAPS.map((g) => (
              <option key={g} value={g}>
                {g === 3 ? t("3 (the Metropolis target)", "3（Metropolis 的目标）") : t(`${g} (wide)`, `${g}（宽）`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("chains K", "链数 K")}</span>
          <select className={`${selectClass} max-w-full`} value={K} onChange={(e) => setK(Number(e.target.value))}>
            {PT_SIZES.map((k) => (
              <option key={k} value={k}>
                {k === 1 ? t("1 (plain Metropolis)", "1（普通 Metropolis）") : t(`${k} (T = ${ladder(k).map((x) => +x.toFixed(2)).join(", ")})`, `${k}（T = ${ladder(k).map((x) => +x.toFixed(2)).join("、")}）`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("run", "运行")}</span>
          <select className={`${selectClass} max-w-full`} value={sample} onChange={(e) => setSample(Number(e.target.value))}>
            {Array.from({ length: SAMPLES }, (_, i) => (
              <option key={i} value={i}>
                {t(`run ${i + 1} (seed ${PT_SEED + 1000 * d + 100 * K + i + 1})`, `第 ${i + 1} 次（种子 ${PT_SEED + 1000 * d + 100 * K + i + 1}）`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-32 w-full" preserveAspectRatio="none" role="img" aria-label={t(`trace of the T = 1 chain over ${n} rounds${K > 1 ? ", with the hottest chain in grey" : ""}`, `T = 1 链在 ${n} 轮中的轨迹${K > 1 ? "，最热的链为灰色" : ""}`)}>
        {[d, -d].map((m) => (
          <line key={m} x1={0} x2={W} y1={y(m)} y2={y(m)} stroke="var(--border)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
        ))}
        <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="var(--muted)" strokeWidth={0.5} vectorEffect="non-scaling-stroke" />
        {K > 1 && <polyline points={pts(run.hot)} fill="none" stroke="var(--muted)" strokeOpacity={0.5} strokeWidth={1} vectorEffect="non-scaling-stroke" />}
        <polyline points={pts(run.cold)} fill="none" stroke="var(--series-1)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      </svg>
      <p className="font-mono text-[11px] text-muted">{t(`x of the T = 1 chain (blue) over ${n.toLocaleString("en-US")} rounds; dashed lines at ±${d}, the centres of the modes${K > 1 ? `; grey: the chain at T = ${PT_TMAX}` : ""}`, `T = 1 链（蓝）在 ${n.toLocaleString("en-US")} 轮中的 x；虚线在 ±${d}，两个模式的中心${K > 1 ? `；灰色：T = ${PT_TMAX} 的链` : ""}`)}</p>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("histogram of the T = 1 chain against the exact density", "T = 1 链的直方图与精确密度")}>
        <div className="flex h-24 min-w-[360px] items-end gap-px" role="img" aria-label={t("bars: share of the T = 1 chain's samples in each bin of width 0.5; ticks: the exact density", "柱：T = 1 链的样本落在每个宽 0.5 的区间里的比例；刻度：精确密度")}>
          {BINS.map((b, i) => (
            <div key={b} className="relative flex h-full flex-1 items-end">
              <div className="w-full bg-[var(--series-1)]" style={{ height: `${(100 * hist[i]) / hmax}%` }} />
              <div className="absolute inset-x-0 h-0.5 bg-[var(--series-3)]" style={{ bottom: `${(100 * dens[i]) / hmax}%` }} />
            </div>
          ))}
        </div>
        <div className="flex min-w-[360px] justify-between font-mono text-[10px] text-muted">
          <span>−9</span>
          <span>0</span>
          <span>9</span>
        </div>
      </div>
      <p className="text-sm">
        {t(
          `The T = 1 chain spends ${(100 * share).toFixed(1)}% of its ${n.toLocaleString("en-US")} rounds below 0, the left mode (the exact share is ${(100 * ptTrueLeft(d)).toFixed(2)}%) and moves between the modes ${switches.toLocaleString("en-US")} time${switches === 1 ? "" : "s"}. ${K === 1 ? (switches === 0 ? "It never leaves the mode it started in, so its estimate of the weights is simply wrong, however long its trace looks settled." : "Each crossing needs a run of unlikely steps through the valley.") : `Swaps between neighbouring temperatures are accepted at rates ${rates.join(", ")} (coldest pair first); ${run.coldSwaps.toLocaleString("en-US")} accepted swaps brought a new state into the T = 1 chain, which is how it jumps between the modes.`}`,
          `T = 1 链在 ${n.toLocaleString("en-US")} 轮中有 ${(100 * share).toFixed(1)}% 的时间在 0 以下，即左边的模式（精确比例为 ${(100 * ptTrueLeft(d)).toFixed(2)}%），在两个模式之间移动了 ${switches.toLocaleString("en-US")} 次。${K === 1 ? (switches === 0 ? "它从未离开起始的模式，所以无论轨迹看起来多么稳定，它对权重的估计都是错的。" : "每次穿越都需要连续几步不太可能的移动穿过山谷。") : `相邻温度之间的交换接受率为 ${rates.join("、")}（最冷的一对在前）；有 ${run.coldSwaps.toLocaleString("en-US")} 次被接受的交换把新状态带进了 T = 1 的链，它就是这样在两个模式之间跳跃的。`}`,
        )}
      </p>
    </div>
  );
}

/** One chain against parallel tempering with 2, 4 and 8 temperatures, at equal cost. */
export function TemperingTable({ rows = PT_RECORDED }: { rows?: PtRow[] }) {
  const { t } = useT();
  const name = (K: number) => (K === 1 ? t("one chain (plain Metropolis)", "单条链（普通 Metropolis）") : t(`${K} temperatures`, `${K} 个温度`));
  return (
    <div className="space-y-2" data-pt-table={rows.map((r) => `${r.d}-${r.K}:${r.weightError}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("parallel tempering table", "并行回火表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("sampler", "采样器")}</th>
              <th className="pr-3 font-normal">{t("rounds", "轮数")}</th>
              {PT_GAPS.map((d) => (
                <th key={d} className="min-w-36 pr-3 font-normal">
                  {t(`d = ${d}: weight error · stuck · switches · swaps accepted`, `d = ${d}：权重误差 · 困住 · 切换 · 交换接受率`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PT_SIZES.map((K) => (
              <tr key={K} className="border-t border-line">
                <td className="pr-3">{name(K)}</td>
                <td className="whitespace-nowrap pr-3">{get(rows, K, 3).iterations.toLocaleString("en-US")}</td>
                {PT_GAPS.map((d) => {
                  const r = get(rows, K, d);
                  return (
                    <td key={d} className={`whitespace-nowrap pr-3 ${r.weightError > 0.1 ? "text-err" : ""}`}>
                      {r.weightError.toFixed(4)} · {r.stuck} · {r.switches.toLocaleString("en-US")} · {K === 1 ? "–" : r.swapRate.toFixed(3)}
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
          `${PT_BUDGET.toLocaleString("en-US")} density evaluations per run and ${PT_SEEDS} seeded runs per cell; weight error: mean |share of T = 1 samples below 0 − exact P(x < 0)|, which is ${ptTrueLeft(3).toFixed(4)} for d = 3 and ${ptTrueLeft(5).toFixed(4)} for d = 5; stuck: runs whose T = 1 chain never reached the other mode; switches: mean moves of the T = 1 chain between x < −1 and x > 1; swaps accepted: mean over neighbouring pairs`,
          `每次运行 ${PT_BUDGET.toLocaleString("en-US")} 次密度计算，每格 ${PT_SEEDS} 次带种子运行；权重误差：|T = 1 样本中小于 0 的比例 − 精确的 P(x < 0)| 的平均，d = 3 时为 ${ptTrueLeft(3).toFixed(4)}，d = 5 时为 ${ptTrueLeft(5).toFixed(4)}；困住：T = 1 链从未到达另一个模式的运行数；切换：T = 1 链在 x < −1 与 x > 1 之间移动次数的平均；交换接受率：相邻各对的平均`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `With the modes 6 apart, one chain is merely slow: it crosses about ${Math.round(get(rows, 1, 3).switches)} times and gets the weight within ${get(rows, 1, 3).weightError.toFixed(3)} on average. With the modes 10 apart it fails outright: ${get(rows, 1, 5).stuck} of ${PT_SEEDS} runs never leave the starting mode and report a left weight of 100%. Two temperatures fix this at the same cost (error ${get(rows, 2, 5).weightError.toFixed(4)}), because the T = ${PT_TMAX} chain crosses freely and ${(100 * get(rows, 2, 5).swapRate).toFixed(0)}% of swaps hand its state down. More rungs raise the swap acceptance (to ${(100 * get(rows, 8, 5).swapRate).toFixed(0)}% with 8), but here they make things worse: the cold chain gets fewer rounds, and a state has to drift through every rung by random swaps. On the narrow gap, 8 temperatures end up no better than one chain (${get(rows, 8, 3).weightError.toFixed(4)} against ${get(rows, 1, 3).weightError.toFixed(4)}). The ladder needs enough rungs for swaps to be accepted and no more; how many that is depends on the target, and a plain chain gives no warning when it is stuck.`,
          `模式相距 6 时，单条链只是慢：它大约穿越 ${Math.round(get(rows, 1, 3).switches)} 次，权重平均误差为 ${get(rows, 1, 3).weightError.toFixed(3)}。模式相距 10 时它彻底失败：${PT_SEEDS} 次运行中有 ${get(rows, 1, 5).stuck} 次从未离开起始模式，报告左侧权重为 100%。两个温度在同样代价下解决了这个问题（误差 ${get(rows, 2, 5).weightError.toFixed(4)}），因为 T = ${PT_TMAX} 的链自由穿越，${(100 * get(rows, 2, 5).swapRate).toFixed(0)}% 的交换把它的状态传下来。更多梯级提高交换接受率（8 级时为 ${(100 * get(rows, 8, 5).swapRate).toFixed(0)}%），但在这里反而更差：冷链的轮数更少，一个状态还要靠随机交换漂过每一级。在窄间隔上，8 个温度最终不比单条链好（${get(rows, 8, 3).weightError.toFixed(4)} 对 ${get(rows, 1, 3).weightError.toFixed(4)}）。梯子需要足够的梯级让交换被接受，但不能更多；需要多少取决于目标，而普通的链被困住时不会发出任何警告。`,
        )}
      </p>
    </div>
  );
}
