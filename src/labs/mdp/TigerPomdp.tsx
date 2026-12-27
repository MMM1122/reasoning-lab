"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { buttonClass, selectClass } from "@/components/simulation/Controls";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { alphaValue, bestAt, beliefUpdate, candidateCounts, policyRegions, qValues, TIGER, TIGER_ACTIONS, tigerAlphas, type TigerAction, type TigerObs } from "@/lib/algorithms/pomdp";

const H_MAX = 3;
const f2 = (x: number) => x.toFixed(2);
const f3 = (x: number) => x.toFixed(3);

function useActionName() {
  const { t } = useT();
  return (a: TigerAction) => (a === "listen" ? t("listen", "倾听") : a === "openLeft" ? t("open left door", "开左门") : t("open right door", "开右门"));
}

/** The tiger problem: a belief tracker, then (behind a prediction) the optimal value functions for horizons 1–3. */
export function TigerPomdp() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const b1 = beliefUpdate(0.5, "hearLeft");
  const q = qValues(b1, 1);
  return (
    <div className="space-y-3" data-tiger-lab>
      <h3 className="font-medium">{t("When the state is hidden: the tiger problem (a POMDP)", "状态隐藏时：老虎问题（POMDP，部分可观测马尔可夫决策过程）")}</h3>
      <p className="text-sm">
        {t(
          `A tiger is behind one of two doors, equally likely either one. Opening the tiger's door costs ${TIGER.tigerCost}; opening the other pays ${TIGER.reward}; afterwards the tiger is placed again at random. Listening costs ${TIGER.listenCost} and you hear the tiger on its true side with probability ${TIGER.accuracy}. The agent never sees the state, so it plans over its belief b = P(tiger left), updated by Bayes' rule after each observation. That turns the problem into an MDP whose states are beliefs: a continuum, but the optimal value with h steps left is the upper envelope of finitely many lines (α-vectors), one per conditional plan.`,
          `老虎在两扇门之一的后面，两边可能性相同。打开老虎那扇门损失 ${TIGER.tigerCost}；打开另一扇得到 ${TIGER.reward}；之后老虎重新随机放置。倾听花费 ${TIGER.listenCost}，以概率 ${TIGER.accuracy} 听到老虎在它真实的一侧。智能体永远看不到状态，所以它在信念 b = P(老虎在左) 上做规划，每次观测后用贝叶斯法则更新。这把问题变成以信念为状态的 MDP：信念是连续的，但剩 h 步时的最优价值是有限条直线（α 向量，alpha-vector）的上包络，每条线对应一个条件计划。`,
        )}
      </p>
      <BeliefTracker />
      <Predict
        question={{
          en: `You listened once and heard the tiger on the left, so P(tiger left) = ${b1}. You have one action left. Which is best?`,
          zh: `你倾听了一次，听到老虎在左边，所以 P(老虎在左) = ${b1}。你只剩一个动作。哪个最好？`,
        }}
        options={[
          { en: "Open the right door: the tiger is probably on the left", zh: "开右门：老虎很可能在左边" },
          { en: "Listen again", zh: "再听一次" },
          { en: "Open the left door", zh: "开左门" },
        ]}
        answer={[q.openRight, q.listen, q.openLeft].indexOf(Math.max(q.openRight, q.listen, q.openLeft))}
        explanation={{
          en: `Listening: ${f2(q.listen)}. Opening the right door: ${b1} × ${TIGER.reward} + ${f2(1 - b1)} × (−${TIGER.tigerCost}) = ${f2(q.openRight)}. The 15% chance of the tiger outweighs the likely reward, so with one step left it is better to pay for listening and never open. Opening the right door beats listening only when P(tiger left) is above 0.9; after hearing "left" twice it is ${f3(beliefUpdate(b1, "hearLeft"))}, and opening the right door is worth ${f2(qValues(beliefUpdate(b1, "hearLeft"), 1).openRight)}.`,
          zh: `倾听：${f2(q.listen)}。开右门：${b1} × ${TIGER.reward} + ${f2(1 - b1)} × (−${TIGER.tigerCost}) = ${f2(q.openRight)}。15% 碰上老虎的风险压过了可能的回报，所以只剩一步时宁可花钱倾听而不开门。只有当 P(老虎在左) 高于 0.9 时开右门才胜过倾听；听到两次“左”之后它是 ${f3(beliefUpdate(b1, "hearLeft"))}，开右门价值 ${f2(qValues(beliefUpdate(b1, "hearLeft"), 1).openRight)}。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <TigerValueChart />
          <TigerPolicyTable />
        </>
      )}
    </div>
  );
}

/** Hear left or right, watch Bayes' rule move the belief, and read off the best action for each horizon. */
export function BeliefTracker({ initial = [] }: { initial?: TigerObs[] }) {
  const { t } = useT();
  const name = useActionName();
  const [obs, setObs] = useState<TigerObs[]>(initial);
  const [h, setH] = useState(1);
  const beliefs = useMemo(() => obs.reduce<number[]>((acc, o) => [...acc, beliefUpdate(acc[acc.length - 1], o)], [0.5]), [obs]);
  const b = beliefs[beliefs.length - 1];
  const prev = beliefs.length > 1 ? beliefs[beliefs.length - 2] : null;
  const last = obs[obs.length - 1];
  const q = useMemo(() => qValues(b, h), [b, h]);
  const best = TIGER_ACTIONS.reduce((x, a) => (q[a] > q[x] + 1e-9 ? a : x), "listen" as TigerAction);
  const p = TIGER.accuracy;
  const code = obs.map((o) => (o === "hearLeft" ? "L" : "R")).join("") || "-";
  return (
    <div className="space-y-2 border border-line p-3" data-tiger={`${code}|${b.toFixed(4)}|${h}|${best}`}>
      <div className="flex flex-wrap items-end gap-2 text-xs">
        <button className={buttonClass} onClick={() => setObs([...obs, "hearLeft"])}>
          {t("listen: hear left", "倾听：听到左边")}
        </button>
        <button className={buttonClass} onClick={() => setObs([...obs, "hearRight"])}>
          {t("listen: hear right", "倾听：听到右边")}
        </button>
        <button className={buttonClass} onClick={() => setObs([])}>
          {t("reset to 0.5", "重置为 0.5")}
        </button>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("steps left", "剩余步数")}</span>
          <select className={selectClass} value={h} onChange={(e) => setH(Number(e.target.value))}>
            {[1, 2, 3].map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="h-3 w-full border border-line" role="img" aria-label={t(`belief that the tiger is on the left: ${f3(b)}`, `老虎在左的信念：${f3(b)}`)}>
        <div className="h-full bg-[var(--series-1)]" style={{ width: `${b * 100}%` }} />
      </div>
      <p className="font-mono text-xs">
        {t("heard", "听到")}: {obs.length ? obs.map((o) => (o === "hearLeft" ? t("left", "左") : t("right", "右"))).join(", ") : "—"} · P({t("tiger left", "老虎在左")}) = {f3(b)}
      </p>
      {prev !== null && (
        <p className="font-mono text-xs">
          {last === "hearLeft"
            ? `b' = ${p}·${f3(prev)} / (${p}·${f3(prev)} + ${f2(1 - p)}·${f3(1 - prev)}) = ${f3(b)}`
            : `b' = ${f2(1 - p)}·${f3(prev)} / (${f2(1 - p)}·${f3(prev)} + ${p}·${f3(1 - prev)}) = ${f3(b)}`}
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="min-w-max font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-4 font-normal">{t("first action", "第一个动作")}</th>
              <th className="pr-4 font-normal">{t(`value with ${h} step${h > 1 ? "s" : ""} left`, `剩 ${h} 步时的价值`)}</th>
            </tr>
          </thead>
          <tbody>
            {TIGER_ACTIONS.map((a) => (
              <tr key={a} className={`border-t border-line ${a === best ? "text-accent" : ""}`}>
                <td className="pr-4">{name(a)}</td>
                <td className="pr-4">{f2(q[a])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          `Best now: ${name(best)}. Each value is the expected total reward when acting optimally afterwards; listening is valued over both things you might hear, weighted by how likely each is under your current belief.`,
          `当前最佳：${name(best)}。每个价值都是之后最优行动时的期望总回报；倾听的价值按你可能听到的两种结果加权，权重是当前信念下各自的可能性。`,
        )}
      </p>
    </div>
  );
}

/** Optimal value against the belief for horizons 1 to 3: each curve is the upper envelope of its α-vectors. */
export function TigerValueChart() {
  const { t } = useT();
  const alphas = useMemo(() => tigerAlphas(H_MAX), []);
  // a grid plus every kink of every envelope, so the piecewise-linear curves are drawn exactly
  const xs = new Set<number>(Array.from({ length: 51 }, (_, k) => k / 50));
  for (const vs of alphas)
    for (let i = 0; i < vs.length; i++)
      for (let j = i + 1; j < vs.length; j++) {
        const den = vs[i].left - vs[i].right - (vs[j].left - vs[j].right);
        if (Math.abs(den) < 1e-12) continue;
        const x = (vs[j].right - vs[i].right) / den;
        if (x > 0 && x < 1 && Math.abs(alphaValue(vs[i], x) - alphaValue(bestAt(vs, x), x)) < 1e-9) xs.add(Number(x.toFixed(4)));
      }
  const data = [...xs].sort((p, q) => p - q).map((b) => {
    const row: Record<string, number> = { b };
    alphas.forEach((vs, i) => (row[`h${i + 1}`] = Number(f2(alphaValue(bestAt(vs, b), b)))));
    return row;
  });
  const colours = ["var(--series-1)", "var(--series-2)", "var(--series-3)"];
  return (
    <figure className="space-y-1" data-tiger-values={alphas.map((vs) => `${vs.length}:${f2(alphaValue(bestAt(vs, 0.5), 0.5))}`).join("|")}>
      <figcaption className="font-mono text-[11px] text-muted">{t("optimal value against P(tiger left), for 1, 2 and 3 steps left", "最优价值与 P(老虎在左)，剩 1、2、3 步")}</figcaption>
      <div className="h-56 border border-line bg-surface/50 p-2">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Optimal value against the belief", "最优价值与信念")} desc={t("For beliefs from 0 to 1 that the tiger is on the left, the optimal expected total reward with 1, 2 and 3 steps left; each curve is piecewise linear, the upper envelope of its α-vectors." + CHART_KEYS.en, "对老虎在左的信念从 0 到 1，剩 1、2、3 步时的最优期望总回报；每条曲线分段线性，是其 α 向量的上包络。" + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="b" type="number" domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} stroke="var(--muted)" fontSize={11} label={{ value: t("P(tiger left)", "P(老虎在左)"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[-5, 12]} ticks={[-5, 0, 5, 10]} allowDataOverflow stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} itemSorter={null} />
            {alphas.map((_, i) => (
              <Line key={i} type="linear" dataKey={`h${i + 1}`} name={t(`${i + 1} step${i ? "s" : ""} left`, `剩 ${i + 1} 步`)} stroke={colours[i]} strokeWidth={2} dot={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

/** Where each first action is best, and how many plans survive pruning, for horizons 1 to 3. */
export function TigerPolicyTable() {
  const { t } = useT();
  const name = useActionName();
  const alphas = useMemo(() => tigerAlphas(H_MAX), []);
  const counts = candidateCounts(H_MAX);
  return (
    <div className="space-y-2" data-tiger-policy={alphas.map((vs) => policyRegions(vs).map((r) => f3(r.to)).join(",")).join("|")}>
      <div className="overflow-x-auto">
        <table className="min-w-max font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-4 font-normal">{t("steps left", "剩余步数")}</th>
              <th className="pr-4 font-normal">{t("best first action by P(tiger left)", "按 P(老虎在左) 划分的最佳第一个动作")}</th>
              <th className="pr-4 font-normal">{t("plans: generated → kept", "计划：生成 → 保留")}</th>
              <th className="pr-4 font-normal">{t("value at 0.5", "0.5 处的价值")}</th>
            </tr>
          </thead>
          <tbody>
            {alphas.map((vs, i) => (
              <tr key={i} className="border-t border-line align-top">
                <td className="pr-4">{i + 1}</td>
                <td className="whitespace-normal pr-4">
                  {policyRegions(vs).map((r, k) => (
                    <span key={k} className="block">
                      {f3(r.from)}–{f3(r.to)}: {name(r.action)}
                    </span>
                  ))}
                </td>
                <td className="pr-4">
                  {counts[i].candidates} → {counts[i].kept}
                </td>
                <td className="pr-4">{f2(alphaValue(bestAt(vs, 0.5), 0.5))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          "With one step left, open a door only when you are more than 90% sure. With more steps left the opening thresholds move further out (98.1% with two steps, 99.7% with three): a wrong guess wastes the steps that could have been spent listening, so the agent gathers information first. Each horizon's plans are built from the previous horizon's surviving plans, one for each possible observation, and pruned to those that are best for some belief; without pruning the count grows doubly exponentially with the horizon. Exact POMDP solving is hard in general, which is why larger problems use approximations such as point-based methods.",
          "只剩一步时，只有在超过 90% 确定时才开门。剩余步数更多时，开门阈值进一步外移（剩两步时 98.1%，剩三步时 99.7%）：猜错会浪费本可用来倾听的步数，所以智能体先收集信息。每个步数的计划由上一步数保留下来的计划构成，每种可能观测对应一个，再剪枝到在某个信念处最优的那些；不剪枝的话，数量随步数双重指数增长。精确求解 POMDP 一般来说很难，所以更大的问题使用近似方法，例如基于点的方法（point-based methods）。",
        )}
      </p>
    </div>
  );
}
