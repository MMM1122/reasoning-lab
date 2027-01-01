"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { policyKey, vocProblem, vocRun, VOC_COSTS, VOC_K, VOC_MAX, VOC_POLICIES, VOC_SEEDS, VOC_SIGMAS, type VocRow } from "@/lib/algorithms/voc";

/** vocRows() (recomputed by a unit test). */
export const VOC_RECORDED: VocRow[] = [
  { sigma: 1, cost: 0.001, policy: "myopic", net: 0.933, regret: 0.091, computations: 9.816, best: 0.771 },
  { sigma: 1, cost: 0.001, policy: "lookahead", net: 0.958, regret: 0.061, computations: 13.825, best: 0.821 },
  { sigma: 1, cost: 0.001, policy: "fixed0", net: 0.012, regret: 1.021, computations: 0, best: 0.236 },
  { sigma: 1, cost: 0.001, policy: "fixed4", net: 0.727, regret: 0.302, computations: 4, best: 0.575 },
  { sigma: 1, cost: 0.001, policy: "fixed12", net: 0.877, regret: 0.144, computations: 12, best: 0.704 },
  { sigma: 1, cost: 0.001, policy: "fixed40", net: 0.943, regret: 0.05, computations: 40, best: 0.835 },
  { sigma: 1, cost: 0.01, policy: "myopic", net: 0.821, regret: 0.149, computations: 6.306, best: 0.707 },
  { sigma: 1, cost: 0.01, policy: "lookahead", net: 0.826, regret: 0.142, computations: 6.624, best: 0.712 },
  { sigma: 1, cost: 0.01, policy: "fixed0", net: 0.012, regret: 1.021, computations: 0, best: 0.236 },
  { sigma: 1, cost: 0.01, policy: "fixed4", net: 0.691, regret: 0.302, computations: 4, best: 0.575 },
  { sigma: 1, cost: 0.01, policy: "fixed12", net: 0.769, regret: 0.144, computations: 12, best: 0.704 },
  { sigma: 1, cost: 0.01, policy: "fixed40", net: 0.583, regret: 0.05, computations: 40, best: 0.835 },
  { sigma: 1, cost: 0.03, policy: "myopic", net: 0.683, regret: 0.211, computations: 4.653, best: 0.653 },
  { sigma: 1, cost: 0.03, policy: "lookahead", net: 0.683, regret: 0.211, computations: 4.653, best: 0.653 },
  { sigma: 1, cost: 0.03, policy: "fixed0", net: 0.012, regret: 1.021, computations: 0, best: 0.236 },
  { sigma: 1, cost: 0.03, policy: "fixed4", net: 0.611, regret: 0.302, computations: 4, best: 0.575 },
  { sigma: 1, cost: 0.03, policy: "fixed12", net: 0.529, regret: 0.144, computations: 12, best: 0.704 },
  { sigma: 1, cost: 0.03, policy: "fixed40", net: -0.217, regret: 0.05, computations: 40, best: 0.835 },
  { sigma: 1, cost: 0.1, policy: "myopic", net: 0.413, regret: 0.328, computations: 2.918, best: 0.566 },
  { sigma: 1, cost: 0.1, policy: "lookahead", net: 0.413, regret: 0.328, computations: 2.918, best: 0.566 },
  { sigma: 1, cost: 0.1, policy: "fixed0", net: 0.012, regret: 1.021, computations: 0, best: 0.236 },
  { sigma: 1, cost: 0.1, policy: "fixed4", net: 0.331, regret: 0.302, computations: 4, best: 0.575 },
  { sigma: 1, cost: 0.1, policy: "fixed12", net: -0.311, regret: 0.144, computations: 12, best: 0.704 },
  { sigma: 1, cost: 0.1, policy: "fixed40", net: -3.017, regret: 0.05, computations: 40, best: 0.835 },
  { sigma: 3, cost: 0.001, policy: "myopic", net: 0.63, regret: 0.39, computations: 13.126, best: 0.522 },
  { sigma: 3, cost: 0.001, policy: "lookahead", net: 0.774, regret: 0.226, computations: 33.514, best: 0.645 },
  { sigma: 3, cost: 0.001, policy: "fixed0", net: 0.012, regret: 1.021, computations: 0, best: 0.236 },
  { sigma: 3, cost: 0.001, policy: "fixed4", net: 0.325, regret: 0.704, computations: 4, best: 0.37 },
  { sigma: 3, cost: 0.001, policy: "fixed12", net: 0.504, regret: 0.517, computations: 12, best: 0.448 },
  { sigma: 3, cost: 0.001, policy: "fixed40", net: 0.696, regret: 0.298, computations: 40, best: 0.6 },
  { sigma: 3, cost: 0.01, policy: "myopic", net: 0.439, regret: 0.523, computations: 7.117, best: 0.454 },
  { sigma: 3, cost: 0.01, policy: "lookahead", net: 0.475, regret: 0.463, computations: 9.492, best: 0.485 },
  { sigma: 3, cost: 0.01, policy: "fixed0", net: 0.012, regret: 1.021, computations: 0, best: 0.236 },
  { sigma: 3, cost: 0.01, policy: "fixed4", net: 0.289, regret: 0.704, computations: 4, best: 0.37 },
  { sigma: 3, cost: 0.01, policy: "fixed12", net: 0.396, regret: 0.517, computations: 12, best: 0.448 },
  { sigma: 3, cost: 0.01, policy: "fixed40", net: 0.336, regret: 0.298, computations: 40, best: 0.6 },
  { sigma: 3, cost: 0.03, policy: "myopic", net: 0.269, regret: 0.635, computations: 4.29, best: 0.405 },
  { sigma: 3, cost: 0.03, policy: "lookahead", net: 0.272, regret: 0.631, computations: 4.332, best: 0.406 },
  { sigma: 3, cost: 0.03, policy: "fixed0", net: 0.012, regret: 1.021, computations: 0, best: 0.236 },
  { sigma: 3, cost: 0.03, policy: "fixed4", net: 0.209, regret: 0.704, computations: 4, best: 0.37 },
  { sigma: 3, cost: 0.03, policy: "fixed12", net: 0.156, regret: 0.517, computations: 12, best: 0.448 },
  { sigma: 3, cost: 0.03, policy: "fixed40", net: -0.464, regret: 0.298, computations: 40, best: 0.6 },
  { sigma: 3, cost: 0.1, policy: "myopic", net: 0.027, regret: 0.804, computations: 2.027, best: 0.326 },
  { sigma: 3, cost: 0.1, policy: "lookahead", net: 0.027, regret: 0.804, computations: 2.027, best: 0.326 },
  { sigma: 3, cost: 0.1, policy: "fixed0", net: 0.012, regret: 1.021, computations: 0, best: 0.236 },
  { sigma: 3, cost: 0.1, policy: "fixed4", net: -0.071, regret: 0.704, computations: 4, best: 0.37 },
  { sigma: 3, cost: 0.1, policy: "fixed12", net: -0.684, regret: 0.517, computations: 12, best: 0.448 },
  { sigma: 3, cost: 0.1, policy: "fixed40", net: -3.264, regret: 0.298, computations: 40, best: 0.6 },
];

const EXPLORER_SEEDS = 30;
const policyLabel = (t: (en: string, zh: string) => string, key: string) =>
  key === "myopic" ? t("myopic value of computation", "短视（myopic）的计算价值") : key === "lookahead" ? t("value of computation with look-ahead", "带前瞻（look-ahead）的计算价值") : key === "fixed0" ? t("no computation", "不计算") : t(`always ${key.slice(5)} computations`, `总是计算 ${key.slice(5)} 次`);
const shortLabel = (t: (en: string, zh: string) => string, key: string) =>
  key === "myopic" ? t("myopic", "短视（myopic）") : key === "lookahead" ? t("look-ahead", "前瞻（look-ahead）") : key === "fixed0" ? t("none", "不计算") : t(`always ${key.slice(5)}`, `总是 ${key.slice(5)} 次`);
const actionName = (i: number) => String.fromCharCode(65 + i);
const f3 = (x: number) => (Math.abs(x) < 0.0005 ? 0 : x).toFixed(3);

/** The value of computation: deliberate only while a computation is expected to improve the decision by more than it costs. */
export function VocLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const at = (sigma: number, cost: number, policy: string) => VOC_RECORDED.find((r) => r.sigma === sigma && r.cost === cost && r.policy === policy)!;
  const my = at(3, 0.001, "myopic");
  const fx = at(3, 0.001, "fixed40");
  const la = at(3, 0.001, "lookahead");
  const diff = fx.net - my.net;
  const answer = diff > 0.03 ? 2 : diff < -0.03 ? 0 : 1;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-voc-lab>
      <h3 className="font-medium">{t("When to stop thinking: the value of computation", "何时停止思考：计算的价值（value of computation）")}</h3>
      <p className="text-sm">
        {t(
          `The sandbox above charges a fixed price for every meta-evaluation. Rational metareasoning asks a sharper question: what is this particular computation worth? Here an agent must pick one of ${VOC_K} actions whose values it only estimates. Each computation refines the estimate of one action and costs c. A computation is worth something only if it might change which action the agent picks: refining an action that is far behind, or far ahead, almost never does. The myopic controller computes wherever one more computation has the highest expected gain, and stops when no single computation is worth its cost.`,
          `上面的沙盒为每次元评估收取固定代价。理性元推理（rational metareasoning）问的是一个更尖锐的问题：这一次计算值多少？这里智能体必须在 ${VOC_K} 个行动中选一个，而它只知道这些行动价值的估计。每次计算改进一个行动的估计，代价为 c。只有当一次计算可能改变智能体的选择时，它才有价值：改进一个远远落后或远远领先的行动的估计几乎从不改变选择。短视的（myopic）控制器总是在再算一次期望收益最高的地方计算，并在没有哪一次计算值得其代价时停止。`,
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `After Russell and Wefald, "Principles of metareasoning" (Artificial Intelligence 49, 1991), in a simple Gaussian setting of our own. True values μ are drawn from N(0, 1), which is also the agent's prior. A computation on an action returns its value plus N(0, σ²) noise and updates the belief by Bayes' rule. Before the computation, the new mean is normal around the old one with variance s² (the drop in variance), and the expected gain is s·ψ(−|m − m_o|/s), where m_o is the best mean among the other actions and ψ(u) = φ(u) + uΦ(u). The look-ahead variant also values up to 20 computations in a row on one action. At most ${VOC_MAX} computations; all controllers see the same observations.`,
          `参照 Russell 和 Wefald 的《Principles of metareasoning》（Artificial Intelligence 49，1991），放在我们自己设定的简单高斯情形中。真实价值 μ 取自 N(0, 1)，这也是智能体的先验。对一个行动计算一次，返回它的价值加上 N(0, σ²) 噪声，并按贝叶斯规则更新信念。计算之前，新的均值以旧均值为中心正态分布，方差为 s²（方差的下降量），期望收益为 s·ψ(−|m − m_o|/s)，其中 m_o 是其他行动中最高的均值，ψ(u) = φ(u) + uΦ(u)。带前瞻的变体还估计对同一行动连续计算至多 20 次的价值。最多 ${VOC_MAX} 次计算；所有控制器看到相同的观测。`,
        )}
      </p>
      <VocExplorer />
      <Predict
        question={{
          en: `With noisy computations (σ = 3) that cost 0.001 each, which earns more on average over ${VOC_SEEDS.toLocaleString("en-US")} problems: the myopic controller, or always doing 40 computations (10 per action)?`,
          zh: `计算噪声大（σ = 3）、每次代价 0.001 时，在 ${VOC_SEEDS.toLocaleString("en-US")} 个问题上平均哪个收益更高：短视的控制器，还是总是计算 40 次（每个行动 10 次）？`,
        }}
        options={[
          { en: "The myopic controller, clearly", zh: "短视的控制器，明显更高" },
          { en: "About the same (within 0.03)", zh: "差不多（相差 0.03 以内）" },
          { en: "Always 40 computations, clearly", zh: "总是计算 40 次，明显更高" },
        ]}
        answer={answer}
        explanation={{
          en: `Always 40: ${f3(fx.net)} against ${f3(my.net)}. The myopic controller stops after ${my.computations.toFixed(1)} computations on average. With noise this large, one observation moves an estimate so little that it can rarely change the choice on its own, so its value drops below even this small cost while ten more observations of the same action would still be worth much more than they cost. Valuing runs of computations fixes this: the look-ahead variant makes ${la.computations.toFixed(1)} computations and earns ${f3(la.net)}. At higher costs the myopic controller beats every fixed count.`,
          zh: `总是计算 40 次：${f3(fx.net)}，而短视控制器为 ${f3(my.net)}。短视控制器平均在 ${my.computations.toFixed(1)} 次计算后停止。噪声这么大时，一次观测对估计的改变很小，单独很少能改变选择，于是它的价值低于这样小的代价，而同一行动再观测十次的价值仍远高于其代价。为连续多次计算估值可以解决这个问题：带前瞻的变体计算 ${la.computations.toFixed(1)} 次，收益 ${f3(la.net)}。代价更高时，短视控制器胜过任何固定次数。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <VocTable />}
    </div>
  );
}

export function VocExplorer({ initialSigma = 3, initialCost = 0.001, initialPolicy = "myopic", initialSeed = 2 }: { initialSigma?: number; initialCost?: number; initialPolicy?: string; initialSeed?: number }) {
  const { t } = useT();
  const [sigma, setSigma] = useState(initialSigma);
  const [cost, setCost] = useState(initialCost);
  const [key, setKey] = useState(initialPolicy);
  const [s, setS] = useState(initialSeed);
  const [stepRaw, setStepRaw] = useState(Infinity);
  const pb = vocProblem(s, sigma);
  const run = vocRun(pb, sigma, cost, VOC_POLICIES.find((p) => policyKey(p) === key)!);
  const last = run.steps.length - 1;
  const step = Math.min(stepRaw, last);
  const st = run.steps[step];
  const bestMean = st.belief.m.indexOf(Math.max(...st.belief.m));
  const W = 300;
  const x = (v: number) => 10 + ((W - 20) * (Math.max(-3, Math.min(3, v)) + 3)) / 6;
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setStepRaw(Infinity);
  };
  return (
    <div className="space-y-2 border border-line p-3" data-voc={`${sigma}|${cost}|${key}|${s + 1}|${run.computations},${actionName(run.choice)},${f3(run.net)}|${step}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("computation noise", "计算噪声")}</span>
          <select className={`${selectClass} max-w-full`} value={sigma} onChange={(e) => reset(setSigma)(Number(e.target.value))}>
            {VOC_SIGMAS.map((v) => (
              <option key={v} value={v}>{`σ = ${v}`}</option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("computation cost", "计算代价")}</span>
          <select className={`${selectClass} max-w-full`} value={cost} onChange={(e) => reset(setCost)(Number(e.target.value))}>
            {VOC_COSTS.map((v) => (
              <option key={v} value={v}>{`c = ${v}`}</option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("deliberation policy", "思考策略")}</span>
          <select className={`${selectClass} max-w-full`} value={key} onChange={(e) => reset(setKey)(e.target.value)}>
            {VOC_POLICIES.map((p) => (
              <option key={policyKey(p)} value={policyKey(p)}>
                {policyLabel(t, policyKey(p))}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Slider label={t("decision problem", "决策问题")} value={s} min={0} max={EXPLORER_SEEDS - 1} onChange={reset(setS)} format={(v) => t(`${v + 1} of ${EXPLORER_SEEDS}`, `第 ${v + 1} 个，共 ${EXPLORER_SEEDS} 个`)} />
        <Slider label={t("deliberation step", "思考步")} value={step} min={0} max={last} onChange={setStepRaw} format={(v) => t(`${v} of ${last}`, `第 ${v} 步，共 ${last} 步`)} />
      </div>
      <figure className="space-y-1">
        <svg viewBox={`0 0 ${W} ${18 + 18 * VOC_K}`} className="w-full max-w-[26rem] border border-line" role="img" aria-label={t("beliefs about each action's value at this step", "这一步对每个行动价值的信念")}>
          {[-3, -2, -1, 0, 1, 2, 3].map((v) => (
            <g key={v}>
              <line x1={x(v)} x2={x(v)} y1={4} y2={6 + 18 * VOC_K} stroke="var(--border)" />
              <text x={x(v)} y={15 + 18 * VOC_K} fontSize={7} textAnchor="middle" fill="var(--muted)">
                {v}
              </text>
            </g>
          ))}
          {st.belief.m.map((m, i) => {
            const sd = Math.sqrt(st.belief.v[i]);
            const yy = 12 + 18 * i;
            const chosen = step === last && i === run.choice;
            return (
              <g key={i}>
                <text x={2} y={yy + 3} fontSize={8} fill="var(--text)">
                  {actionName(i)}
                </text>
                <line x1={x(m - 2 * sd)} x2={x(m + 2 * sd)} y1={yy} y2={yy} stroke={st.action === i ? "var(--current)" : "var(--frontier)"} strokeWidth={3} strokeOpacity={0.6} />
                <circle cx={x(m)} cy={yy} r={3} fill={chosen ? "var(--solution)" : "var(--frontier)"} />
                <path d={`M ${x(pb.mu[i])} ${yy - 5} l 4 5 l -4 5 l -4 -5 z`} fill="none" stroke="var(--text)" strokeWidth={1} />
              </g>
            );
          })}
        </svg>
        <figcaption className="max-w-[26rem] font-mono text-[11px] text-muted">
          {t(
            "Dot and bar: the agent's mean and a band of two standard deviations; outlined diamond: the true value, which the agent never sees. The action computed on at this step is drawn in amber.",
            "点和条：智能体的均值和两个标准差的范围；空心菱形：真实价值，智能体看不到。这一步计算的行动画成琥珀色。",
          )}
        </figcaption>
      </figure>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Value of one more computation per action", "每个行动再算一次的价值")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="min-w-16 pr-3 font-normal">{t("action", "行动")}</th>
              <th className="pr-3 font-normal">{t("mean", "均值")}</th>
              <th className="pr-3 font-normal">{t("sd", "标准差")}</th>
              <th className="pr-3 font-normal">{t("value of one computation", "再算一次的价值")}</th>
            </tr>
          </thead>
          <tbody>
            {st.belief.m.map((m, i) => (
              <tr key={i} className={`border-t border-line ${st.action === i ? "text-warn" : ""}`}>
                <td className="pr-3">{actionName(i)}</td>
                <td className="pr-3">{f3(m)}</td>
                <td className="pr-3">{Math.sqrt(st.belief.v[i]).toFixed(3)}</td>
                <td className="pr-3">{st.gains[i].toFixed(4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {st.action === null
          ? t(
              `Stop after ${run.computations} computation${run.computations === 1 ? "" : "s"} and take ${actionName(run.choice)} (true value ${f3(pb.mu[run.choice])}; the best action was ${actionName(pb.mu.indexOf(Math.max(...pb.mu)))}, ${f3(Math.max(...pb.mu))}). Net: ${f3(run.net)} after paying ${f3(cost * run.computations)} for computation.`,
              `在 ${run.computations} 次计算后停止，选择 ${actionName(run.choice)}（真实价值 ${f3(pb.mu[run.choice])}；最好的行动是 ${actionName(pb.mu.indexOf(Math.max(...pb.mu)))}，${f3(Math.max(...pb.mu))}）。扣除计算代价 ${f3(cost * run.computations)} 后净得 ${f3(run.net)}。`,
            )
          : t(
              `Step ${step}: ${actionName(bestMean)} looks best. ${key.startsWith("fixed") ? `The fixed policy computes on ${actionName(st.action)} next, whatever it is worth.` : `Computing on ${actionName(st.action)} next is worth ${st.gains[st.action].toFixed(4)} against a cost of ${cost}.`}`,
              `第 ${step} 步：${actionName(bestMean)} 看起来最好。${key.startsWith("fixed") ? `固定策略接下来计算 ${actionName(st.action)}，不管它值多少。` : `接下来计算 ${actionName(st.action)} 的价值为 ${st.gains[st.action].toFixed(4)}，代价为 ${cost}。`}`,
            )}
      </p>
    </div>
  );
}

export function VocTable({ rows = VOC_RECORDED }: { rows?: VocRow[] }) {
  const { t } = useT();
  const keys = VOC_POLICIES.map(policyKey);
  const groups = VOC_SIGMAS.flatMap((sigma) => VOC_COSTS.map((cost) => ({ sigma, cost, cells: keys.map((k) => rows.find((r) => r.sigma === sigma && r.cost === cost && r.policy === k)!) })));
  const bestOf = (cells: VocRow[]) => cells.reduce((a, b) => (b.net > a.net ? b : a));
  return (
    <div className="space-y-2" data-voc-table={groups.map((g) => `${g.sigma}/${g.cost}:${bestOf(g.cells).policy}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Value of computation table", "计算价值表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-24 pr-3 font-normal">{t("noise, cost", "噪声，代价")}</th>
              {keys.map((k) => (
                <th key={k} className="whitespace-nowrap pr-3 font-normal">
                  {shortLabel(t, k)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => {
              const best = bestOf(g.cells);
              return (
                <tr key={`${g.sigma}${g.cost}`} className="border-t border-line">
                  <td className="whitespace-nowrap pr-3">{`σ = ${g.sigma}, c = ${g.cost}`}</td>
                  {g.cells.map((c) => (
                    <td key={c.policy} className={`whitespace-nowrap pr-3 ${c === best ? "font-semibold text-[var(--frontier)]" : ""}`}>
                      {`${f3(c.net)} (${c.computations.toFixed(1)})`}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Mean net value (true value of the chosen action minus the cost of computation) over ${VOC_SEEDS.toLocaleString("en-US")} seeded problems, with the mean number of computations in parentheses (myopic and look-ahead: the value-of-computation controllers; none and always n: a fixed number of computations, round-robin over the actions); the best in each row is highlighted. In expectation, choosing without computing earns 0, and always choosing the best of the four actions earns about 1.03.`,
          `${VOC_SEEDS.toLocaleString("en-US")} 个带种子的问题上的平均净价值（所选行动的真实价值减去计算代价），括号中为平均计算次数（短视与前瞻：按计算价值决定的控制器；不计算与总是 n 次：固定次数的计算，轮流分给各行动）；每行最好的一项高亮显示。按期望计，不计算直接选择得 0，总是选到四个行动中最好的约得 1.03。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "A fixed amount of deliberation is right for at most one cost: 40 computations are nearly the best when computation is almost free and disastrous at c = 0.1. The myopic controller adapts its effort to the cost and to how close the race is, and beats every fixed count except at the lowest cost, where it stops too early (40 computations earn 0.01 more at σ = 1 and 0.07 more at σ = 3). Valuing runs of computations removes that loss. None of this makes metareasoning free: the gains here are computed exactly from a model the agent is given, and outside such models the value of a computation must itself be estimated, at a cost.",
          "固定的思考量至多只适合一种代价：计算几乎免费时，40 次计算接近最好，而在 c = 0.1 时却是灾难。短视的控制器按代价和竞争的接近程度调整投入，除了在最低代价下停得太早之外（σ = 1 时 40 次计算多得 0.01，σ = 3 时多得 0.07），胜过任何固定次数。为连续多次计算估值消除了这一损失。这并不意味着元推理是免费的：这里的收益是从给定给智能体的模型中精确算出的，离开这样的模型，一次计算的价值本身也必须花代价去估计。",
        )}
      </p>
    </div>
  );
}
