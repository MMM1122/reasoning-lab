"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { Slider } from "@/components/simulation/StatePanel";
import { isEstimates, isRatio, OFF_COUNTS, OFF_SEEDS, OFF_START, offEpisodes, sampleSd, walkValues } from "@/lib/algorithms/offPolicy";
import { WALK_NAMES } from "@/lib/algorithms/tdPrediction";

const f2 = (x: number) => x.toFixed(2);
const f3 = (x: number) => x.toFixed(3);
const SHOWN = 8;

/** offTable() rounded to 3 decimals: [key, π right, b right, true v, sd of one sample (null = infinite), episodes, ordinary mean, ordinary RMS, ordinary > 1 runs, weighted mean, weighted RMS, weighted undefined runs]; recomputed by a unit test. */
export const OFF_RECORDED: [string, number, number, number, number | null, number, number, number, number, number, number, number][] = [
  ["onpolicy", 0.5, 0.5, 0.5, 0.5, 10, 0.495, 0.153, 0, 0.495, 0.153, 0],
  ["onpolicy", 0.5, 0.5, 0.5, 0.5, 100, 0.499, 0.047, 0, 0.499, 0.047, 0],
  ["onpolicy", 0.5, 0.5, 0.5, 0.5, 1000, 0.5, 0.016, 0, 0.5, 0.016, 0],
  ["lean", 0.7, 0.5, 0.927, 1.068, 10, 0.922, 0.339, 202, 0.908, 0.072, 0],
  ["lean", 0.7, 0.5, 0.927, 1.068, 100, 0.925, 0.103, 114, 0.925, 0.015, 0],
  ["lean", 0.7, 0.5, 0.927, 1.068, 1000, 0.925, 0.036, 12, 0.927, 0.005, 0],
  ["always", 1, 0.5, 1, 2.646, 10, 1.021, 0.836, 187, 1, 0, 128],
  ["always", 1, 0.5, 1, 2.646, 100, 0.995, 0.253, 242, 1, 0, 0],
  ["always", 1, 0.5, 1, 2.646, 1000, 0.998, 0.085, 231, 1, 0, 0],
  ["heavy", 0.5, 0.9, 0.5, null, 10, 0.514, 1.431, 30, 0.996, 0.5, 0],
  ["heavy", 0.5, 0.9, 0.5, null, 100, 0.462, 0.374, 21, 0.909, 0.483, 0],
  ["heavy", 0.5, 0.9, 0.5, null, 1000, 0.468, 0.162, 11, 0.683, 0.306, 0],
];

/** Episodes from one policy, values for another: every ratio, both estimates and the exact spread of one sample. */
export function OffExplorer({ initialTarget = 0.7, initialBehaviour = 0.5, initialEpisodes = 10 }: { initialTarget?: number; initialBehaviour?: number; initialEpisodes?: number }) {
  const { t } = useT();
  const [p, setP] = useState(initialTarget);
  const [b, setB] = useState(initialBehaviour);
  const [count, setCount] = useState(initialEpisodes);
  const [seed, setSeed] = useState(1);
  const eps = useMemo(() => offEpisodes(seed, b, count), [seed, b, count]);
  const est = isEstimates(eps, p, b);
  const truth = walkValues(p)[OFF_START];
  const sd = sampleSd(p, b);
  const rightF = p / b;
  const leftF = (1 - p) / (1 - b);
  const leftBig = leftF > rightF;
  const end = (g: number) => (g ? t("right end", "右端") : t("left end", "左端"));
  return (
    <div className="space-y-2 border border-line p-3" data-off={`${f2(p)}|${f2(b)}|${count}|${seed}|${f3(est.ordinary)}|${est.weighted === null ? "none" : f3(est.weighted)}|${f3(truth)}|${Number.isFinite(sd) ? f3(sd) : "inf"}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <div className="w-44">
          <Slider label={t("target π: P(right)", "目标策略 π：P(向右)")} value={p} min={0.05} max={1} step={0.05} onChange={(v) => setP(Math.round(v * 100) / 100)} format={f2} />
        </div>
        <div className="w-44">
          <Slider label={t("behaviour b: P(right)", "行为策略 b：P(向右)")} value={b} min={0.1} max={0.9} step={0.05} onChange={(v) => setB(Math.round(v * 100) / 100)} format={f2} />
        </div>
        <div className="w-40">
          <Slider label={t("episodes", "回合数")} value={count} min={1} max={200} onChange={setCount} />
        </div>
        <div className="w-28">
          <Slider label={t("seed", "种子")} value={seed} min={1} max={20} onChange={setSeed} />
        </div>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(`each step right multiplies ρ by π/b = ${f2(p)}/${f2(b)} = ${f3(rightF)}; each step left by ${f2(1 - p)}/${f2(1 - b)} = ${f3(leftF)}`, `每向右一步，ρ 乘以 π/b = ${f2(p)}/${f2(b)} = ${f3(rightF)}；每向左一步，乘以 ${f2(1 - p)}/${f2(1 - b)} = ${f3(leftF)}`)}
      </p>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">#</th>
              <th className="min-w-36 pr-3 font-normal">{t("walk (from b)", "游走（来自 b）")}</th>
              <th className="pr-3 font-normal">{t("right / left", "右 / 左")}</th>
              <th className="pr-3 font-normal">G</th>
              <th className="pr-3 font-normal">ρ</th>
              <th className="font-normal">ρG</th>
            </tr>
          </thead>
          <tbody>
            {eps.slice(0, SHOWN).map((ep, k) => {
              const r = isRatio(ep, p, b);
              return (
                <tr key={k} className="border-t border-line">
                  <td className="pr-3">{k + 1}</td>
                  <td className="pr-3">
                    {ep.path.map((s) => WALK_NAMES[s]).join(" ")} → {end(ep.g)}
                  </td>
                  <td className="pr-3">
                    {ep.rights} / {ep.lefts}
                  </td>
                  <td className="pr-3">{ep.g}</td>
                  <td className={`pr-3 ${r > 2 ? "text-warn" : r === 0 ? "text-muted" : ""}`}>{f3(r)}</td>
                  <td>{f3(r * ep.g)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {count > SHOWN && <p className="font-mono text-[11px] text-muted">{t(`… and ${count - SHOWN} more episodes; Σρ = ${f3(est.sumRho)}`, `……还有 ${count - SHOWN} 个回合；Σρ = ${f3(est.sumRho)}`)}</p>}
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <tbody>
            <tr>
              <td className="pr-4 text-muted">{t("ordinary: Σ ρG / n", "普通重要性采样：Σ ρG / n")}</td>
              <td className={est.ordinary > 1 + 1e-12 ? "text-warn" : ""}>{f3(est.ordinary)}</td>
            </tr>
            <tr className="border-t border-line">
              <td className="pr-4 text-muted">{t("weighted: Σ ρG / Σ ρ", "加权重要性采样：Σ ρG / Σ ρ")}</td>
              <td>{est.weighted === null ? t("undefined (Σρ = 0)", "无定义（Σρ = 0）") : f3(est.weighted)}</td>
            </tr>
            <tr className="border-t border-line">
              <td className="pr-4 text-muted">{t(`true value of ${WALK_NAMES[OFF_START]} under π`, `π 下 ${WALK_NAMES[OFF_START]} 的真值`)}</td>
              <td>{f3(truth)}</td>
            </tr>
            <tr className="border-t border-line">
              <td className="pr-4 text-muted">{t("spread of one ρG sample (exact)", "单个 ρG 样本的标准差（精确）")}</td>
              <td className={Number.isFinite(sd) ? "" : "text-warn"}>{Number.isFinite(sd) ? f3(sd) : t("infinite", "无穷大")}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {p === b
          ? t("π and b are the same policy, so every ratio is 1 and both estimates are the plain average of the returns.", "π 和 b 是同一个策略，所以每个比率都是 1，两个估计都是回报的简单平均。")
          : Number.isFinite(sd)
            ? t(
                `Episodes that π would take more often than b get ratios above 1, the others below 1${p === 1 ? ", and any episode with a step left gets 0 because π never steps left" : ""}. The ordinary estimate is unbiased, but one sample ρG has a spread of ${f3(sd)}, so with ${count} episode${count === 1 ? "" : "s"} it is ${f3(est.ordinary)}${est.ordinary > 1 + 1e-12 ? ", above 1, which no probability can be" : ""}. The weighted estimate ${est.weighted === null ? "has nothing to divide by yet" : `is ${f3(est.weighted)}, always between 0 and 1`}.`,
                `π 比 b 更常走的回合比率大于 1，其余小于 1${p === 1 ? "；任何向左走过一步的回合比率为 0，因为 π 从不向左" : ""}。普通估计无偏，但单个样本 ρG 的标准差为 ${f3(sd)}，所以 ${count} 个回合时它是 ${f3(est.ordinary)}${est.ordinary > 1 + 1e-12 ? "，大于 1，任何概率都不可能如此" : ""}。加权估计${est.weighted === null ? "还没有可以除的东西" : `为 ${f3(est.weighted)}，总在 0 与 1 之间`}。`,
              )
            : t(
                `Here one sample ρG has infinite variance: walks with many steps ${leftBig ? "left" : "right"} are rare under b but get enormous ratios, ×${f3(leftBig ? leftF : rightF)} per step ${leftBig ? "left" : "right"}, and longer walks keep adding more of them. The ordinary estimate is still unbiased, yet most runs miss the rare huge ratios and the occasional run that meets one jumps far off; with ${count} episode${count === 1 ? "" : "s"} it is ${f3(est.ordinary)} against the true ${f3(truth)}.`,
                `这里单个样本 ρG 的方差无穷大：多次向${leftBig ? "左" : "右"}的游走在 b 下很少见，但比率巨大，每向${leftBig ? "左" : "右"}一步乘以 ${f3(leftBig ? leftF : rightF)}，而越长的游走累积得越多。普通估计仍然无偏，但大多数运行碰不到那些罕见的巨大比率，偶尔碰到一个的运行则偏得很远；${count} 个回合时它是 ${f3(est.ordinary)}，真值为 ${f3(truth)}。`,
              )}
      </p>
    </div>
  );
}

function useSettingName() {
  const { t } = useT();
  return (key: string, p: number, b: number) => {
    const base = t(`π ${f2(p)}, b ${f2(b)}`, `π ${f2(p)}，b ${f2(b)}`);
    return key === "onpolicy" ? t(`${base} (same policy)`, `${base}（同一策略）`) : key === "always" ? t(`${base} (π always right)`, `${base}（π 总向右）`) : key === "heavy" ? t(`${base} (infinite variance)`, `${base}（方差无穷大）`) : base;
  };
}

/** Bias and spread of both estimators over seeded runs. */
export function OffTable() {
  const { t } = useT();
  const name = useSettingName();
  const r = (key: string, n: number) => OFF_RECORDED.find((x) => x[0] === key && x[5] === n)!;
  const lean10 = r("lean", 10);
  const always10 = r("always", 10);
  const heavy1000 = r("heavy", 1000);
  return (
    <div className="space-y-2" data-off-table={OFF_RECORDED.map((x) => `${x[0]}${x[5]}:${f3(x[7])}/${f3(x[10])}/${x[8]}/${x[11]}`).join(" ")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("policies (P(right))", "策略（P(向右)）")}</th>
              <th className="pr-3 font-normal">{t("true", "真值")}</th>
              <th className="pr-3 font-normal">{t("sd of ρG", "ρG 标准差")}</th>
              <th className="pr-3 font-normal">{t("episodes", "回合数")}</th>
              <th className="pr-3 font-normal">{t("ordinary mean", "普通 均值")}</th>
              <th className="pr-3 font-normal">{t("ordinary RMS", "普通 均方根误差")}</th>
              <th className="pr-3 font-normal">{t("ordinary > 1", "普通 > 1")}</th>
              <th className="pr-3 font-normal">{t("weighted mean", "加权 均值")}</th>
              <th className="pr-3 font-normal">{t("weighted RMS", "加权 均方根误差")}</th>
              <th className="font-normal">{t("weighted undefined", "加权 无定义")}</th>
            </tr>
          </thead>
          <tbody>
            {OFF_RECORDED.map((x) => (
              <tr key={`${x[0]}${x[5]}`} className="border-t border-line">
                <td className="pr-3">{x[5] === OFF_COUNTS[0] ? name(x[0], x[1], x[2]) : ""}</td>
                <td className="pr-3">{x[5] === OFF_COUNTS[0] ? f3(x[3]) : ""}</td>
                <td className="pr-3">{x[5] === OFF_COUNTS[0] ? (x[4] === null ? "∞" : f3(x[4])) : ""}</td>
                <td className="pr-3">{x[5]}</td>
                <td className="pr-3">{f3(x[6])}</td>
                <td className="pr-3">{f3(x[7])}</td>
                <td className="pr-3">{x[8]}</td>
                <td className="pr-3">{f3(x[9])}</td>
                <td className="pr-3">{f3(x[10])}</td>
                <td>{x[11]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(`value of ${WALK_NAMES[OFF_START]} under π estimated from episodes of b, ${OFF_SEEDS} seeded runs per row (the same episodes for every count); "> 1" and "undefined" count runs out of ${OFF_SEEDS}; weighted mean and RMS are over the runs where it is defined`, `由 b 的回合估计 π 下 ${WALK_NAMES[OFF_START]} 的价值，每行 ${OFF_SEEDS} 次带种子运行（各回合数共享同样的回合）；“> 1”和“无定义”是 ${OFF_SEEDS} 次运行中的次数；加权的均值和均方根误差只在有定义的运行上计算`)}
      </p>
      <p className="text-sm">
        {t(
          `When π leans right (0.7) and b is a fair coin, both estimators centre on the true ${f3(lean10[3])}, but after 10 episodes the ordinary estimate's error is ${f3(lean10[7])} against ${f3(lean10[10])} for the weighted one, and in ${lean10[8]} of ${OFF_SEEDS} runs the ordinary estimate is above 1. When π always steps right, only all-right walks count, each with ρ = 8: the weighted estimate is exactly 1 whenever one has been seen and undefined in the ${always10[11]} runs where none has. When b leans right (0.9) and π is a fair coin, the variance of ρG is infinite: after 1,000 episodes the weighted estimate still averages ${f3(heavy1000[9])} against the true ${f3(heavy1000[3])}, and the ordinary one, unbiased in theory, averages ${f3(heavy1000[6])} because most runs never meet the rare walks with huge ratios. Weighted importance sampling trades a bias that shrinks with more episodes for a much smaller spread; when b rarely does what π would, neither estimator can be trusted.`,
          `当 π 偏向右（0.7）而 b 是公平硬币时，两个估计都以真值 ${f3(lean10[3])} 为中心，但 10 个回合后普通估计的误差为 ${f3(lean10[7])}，加权估计为 ${f3(lean10[10])}，并且在 ${OFF_SEEDS} 次运行中有 ${lean10[8]} 次普通估计大于 1。当 π 总向右时，只有一路向右的游走才计数，每条 ρ = 8：只要见过一条，加权估计就正好是 1；在一条都没见过的 ${always10[11]} 次运行中则无定义。当 b 偏向右（0.9）而 π 是公平硬币时，ρG 的方差无穷大：1,000 个回合后加权估计的平均仍为 ${f3(heavy1000[9])}，真值为 ${f3(heavy1000[3])}；而理论上无偏的普通估计平均为 ${f3(heavy1000[6])}，因为大多数运行从未碰到那些比率巨大的罕见游走。加权重要性采样用一个随回合增多而缩小的偏差换来小得多的波动；当 b 很少做 π 会做的事时，两个估计都不可靠。`,
        )}
      </p>
    </div>
  );
}

/** Off-policy Monte Carlo prediction: ordinary against weighted importance sampling. */
export function OffPolicyLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const lean10 = OFF_RECORDED.find((x) => x[0] === "lean" && x[5] === 10)!;
  return (
    <div className="space-y-3" data-off-lab>
      <h3 className="font-medium">{t("Learning about one policy from another: importance sampling", "从一个策略学习另一个策略：重要性采样（importance sampling）")}</h3>
      <p className="text-sm">
        {t(
          "Off-policy prediction: the episodes come from a behaviour policy b, but we want values under a different target policy π, for example a cautious policy that explores while we evaluate the greedy one. On the same random walk, b steps right with some probability and π with another, and we estimate the value of C under π: its chance of leaving on the right. Each episode is reweighted by how much more (or less) likely π was to produce it than b, the importance-sampling ratio ρ = Π π(action)/b(action). Ordinary importance sampling averages ρG over the n episodes; weighted importance sampling divides Σ ρG by Σ ρ instead. This needs b to give a positive probability to every action π might take (coverage).",
          "离策略预测（off-policy prediction）：回合来自行为策略 b，但我们想要另一个目标策略 π 下的价值，例如在评估贪心策略时用一个谨慎的策略去探索。在同一个随机游走上，b 以某个概率向右，π 以另一个概率向右，我们估计 π 下 C 的价值：它从右边离开的概率。每个回合按 π 产生它的可能性是 b 的多少倍来重新加权，即重要性采样比率 ρ = Π π(动作)/b(动作)。普通重要性采样（ordinary importance sampling）对 n 个回合的 ρG 取平均；加权重要性采样（weighted importance sampling）则用 Σ ρG 除以 Σ ρ。这要求 b 对 π 可能采取的每个动作都给出正概率（覆盖，coverage）。",
        )}
      </p>
      <OffExplorer />
      <Predict
        question={{
          en: `π steps right with probability 0.7, b is a fair coin, and each estimate uses 10 episodes. Over ${OFF_SEEDS} seeded runs, which has the lower RMS error?`,
          zh: `π 以 0.7 的概率向右，b 是公平硬币，每个估计用 10 个回合。在 ${OFF_SEEDS} 次带种子运行中，哪个的均方根误差更低？`,
        }}
        options={[
          { en: "Weighted importance sampling", zh: "加权重要性采样" },
          { en: "Ordinary importance sampling: it is unbiased", zh: "普通重要性采样：它是无偏的" },
          { en: "About the same", zh: "差不多" },
        ]}
        answer={lean10[10] < lean10[7] - 0.01 ? 0 : lean10[7] < lean10[10] - 0.01 ? 1 : 2}
        explanation={{
          en: `Weighted: ${f3(lean10[10])} against ${f3(lean10[7])}. Ordinary importance sampling is unbiased (its average over the runs is ${f3(lean10[6])}, close to the true ${f3(lean10[3])}), but a walk with many steps right gets a large ratio, and a few of those push a 10-episode average well above 1. Weighted importance sampling divides by the same ratios, so it stays between 0 and 1; its bias (average ${f3(lean10[9])}) is small next to the spread it removes.`,
          zh: `加权：${f3(lean10[10])}，普通为 ${f3(lean10[7])}。普通重要性采样无偏（它在各次运行上的平均为 ${f3(lean10[6])}，接近真值 ${f3(lean10[3])}），但向右步数多的游走比率很大，少数几条就能把 10 个回合的平均推到远高于 1。加权重要性采样除以同样的比率，所以保持在 0 与 1 之间；它的偏差（平均 ${f3(lean10[9])}）与它消除的波动相比很小。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <OffTable />}
    </div>
  );
}
