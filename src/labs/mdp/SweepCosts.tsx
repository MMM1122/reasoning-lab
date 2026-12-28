"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { ACTIONS, MDP_PRESETS, presetMDP, sweepCosts, type SweepCostReport } from "@/lib/algorithms/mdp";
import { PRESET_NAMES } from "./MDPLab";

type PresetId = keyof typeof MDP_PRESETS;
const kLabel = (k: number) => (Number.isFinite(k) ? String(k) : "∞");

/** Which k of modified policy iteration is cheapest: 0 = k = 1 (value iteration), 1 = an intermediate k, 2 = k = ∞. Ties go to the earlier k. */
export function cheapestKind(rep: SweepCostReport): number {
  const best = rep.mpi.reduce((b, r, i) => (r.backups < rep.mpi[b].backups ? i : b), 0);
  const k = rep.mpi[best].k;
  return k === 1 ? 0 : Number.isFinite(k) ? 1 : 2;
}

/** How much work each way of solving an MDP needs: value iteration in place or not, and modified policy iteration. */
export function SweepCosts() {
  const { t, tb } = useT();
  const [preset, setPreset] = useState<PresetId>("classic");
  const [revealed, setRevealed] = useState(false);
  const rep = useMemo(() => sweepCosts(presetMDP(preset)), [preset]);
  const answer = cheapestKind(rep);
  const best = rep.mpi.reduce((b, r) => (r.backups < b.backups ? r : b), rep.mpi[0]);
  return (
    <div className="space-y-3 border-t border-line pt-4" data-mdp-sweeps={preset}>
      <h3 className="font-medium">{t("Between value iteration and policy iteration: what each costs", "介于值迭代与策略迭代之间：各自的代价")}</h3>
      <p className="text-sm">
        {t(
          "Value iteration does one cheap improvement per sweep; policy iteration evaluates each policy fully before improving it. Modified policy iteration sits between them: make the policy greedy for the current values (that backup is itself one value-iteration sweep), then run k − 1 more evaluation sweeps of that policy. k = 1 is value iteration, and k = ∞ evaluates each policy until it settles, as policy iteration does. Work is counted in single-action backups: an improvement computes all four actions at every state, an evaluation sweep only the policy's action. Every run stops when its values change by less than 10⁻⁶.",
          "值迭代每次扫描做一次廉价的改进；策略迭代在改进之前把每个策略完全评估。修正策略迭代（modified policy iteration）介于两者之间：先让策略对当前值贪婪（这个备份本身就是一次值迭代扫描），再对该策略做 k − 1 次评估扫描。k = 1 就是值迭代，k = ∞ 则像策略迭代那样把每个策略评估到稳定。工作量按单个动作的备份（backup）计：一次改进要在每个状态计算全部四个动作，一次评估扫描只算策略的那个动作。每次运行在值的变化小于 10⁻⁶ 时停止。",
        )}
      </p>
      <label className="flex min-w-0 max-w-full items-center gap-2 text-sm">
        {t("Preset", "预设")}
        <select
          className={`${selectClass} max-w-full`}
          value={preset}
          onChange={(e) => {
            setPreset(e.target.value as PresetId);
            setRevealed(false);
          }}
        >
          {(Object.keys(MDP_PRESETS) as PresetId[]).map((id) => (
            <option key={id} value={id}>
              {tb(PRESET_NAMES[id])}
            </option>
          ))}
        </select>
      </label>
      <Predict
        key={preset}
        question={{ en: `On "${PRESET_NAMES[preset].en}", which k needs the fewest backups?`, zh: `在“${PRESET_NAMES[preset].zh}”上，哪个 k 需要的备份最少？` }}
        options={[
          { en: "k = 1 (value iteration)", zh: "k = 1（值迭代）" },
          { en: "An intermediate k (2 to 20)", zh: "中间的 k（2 到 20）" },
          { en: "k = ∞ (full evaluation, as in policy iteration)", zh: "k = ∞（像策略迭代那样完全评估）" },
        ]}
        answer={answer}
        explanation={{
          en: `k = ${kLabel(best.k)}, with ${best.backups.toLocaleString("en")} backups. ${answer === 1 ? "A few evaluation sweeps are cheap and carry values further than one improvement can, but evaluating each early, poor policy to the end is wasted work." : answer === 0 ? "Here extra evaluation sweeps do not pay: each improvement already moves the values as far as the evaluation sweeps would." : "Here each policy is worth evaluating fully."}`,
          zh: `k = ${kLabel(best.k)}，共 ${best.backups.toLocaleString("en")} 次备份。${answer === 1 ? "几次评估扫描很便宜，能把值传得比一次改进更远；但把每个早期的差策略评估到底是白费功夫。" : answer === 0 ? "这里额外的评估扫描不划算：每次改进已经把值推进到评估扫描能达到的程度。" : "这里每个策略都值得完全评估。"}`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <SweepCostView rep={rep} />}
    </div>
  );
}

export function SweepCostView({ rep }: { rep: SweepCostReport }) {
  const { t } = useT();
  const perSweep = rep.states * ACTIONS.length;
  const best = rep.mpi.reduce((b, r) => (r.backups < b.backups ? r : b), rep.mpi[0]);
  const vis = [
    { key: "sync", name: t("synchronous (all states read the old values)", "同步（所有状态读旧值）"), ...rep.vi.sync },
    { key: "forward", name: t("in place, row by row from the top left", "原地，从左上角逐行"), ...rep.vi.forward },
    { key: "backward", name: t("in place, from the bottom right back", "原地，从右下角倒着"), ...rep.vi.backward },
  ];
  const maxErr = Math.max(...vis.map((v) => v.error), ...rep.mpi.map((r) => r.error));
  return (
    <div className="space-y-3">
      <div className="max-w-full overflow-x-auto">
        <table className="w-full max-w-xl border border-line font-mono text-[11.5px]" data-mdp-vi-table={vis.map((v) => v.sweeps).join("|")}>
          <thead className="bg-surface text-muted">
            <tr>
              <th className="px-2 py-1 text-left font-normal">{t("value iteration", "值迭代")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("sweeps", "扫描次数")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("backups", "备份")}</th>
            </tr>
          </thead>
          <tbody>
            {vis.map((v) => (
              <tr key={v.key} className="border-t border-line">
                <td className="px-2 py-0.5 font-sans">{v.name}</td>
                <td className="px-2 py-0.5 text-right">{v.sweeps}</td>
                <td className="px-2 py-0.5 text-right">{(v.sweeps * perSweep).toLocaleString("en")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="max-w-full overflow-x-auto">
        <table className="w-full max-w-xl border border-line font-mono text-[11.5px]" data-mdp-mpi-table={rep.mpi.map((r) => `${kLabel(r.k)}:${r.rounds}|${r.evalSweeps}|${r.backups}`).join(";")}>
          <thead className="bg-surface text-muted">
            <tr>
              <th className="px-2 py-1 text-left font-normal">k</th>
              <th className="px-2 py-1 text-right font-normal">{t("improvements", "改进次数")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("evaluation sweeps", "评估扫描")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("backups", "备份")}</th>
            </tr>
          </thead>
          <tbody>
            {rep.mpi.map((r) => (
              <tr key={kLabel(r.k)} className={`border-t border-line ${r === best ? "text-accent" : ""}`}>
                <td className="px-2 py-0.5">{kLabel(r.k)}</td>
                <td className="px-2 py-0.5 text-right">{r.rounds}</td>
                <td className="px-2 py-0.5 text-right">{r.evalSweeps}</td>
                <td className="px-2 py-0.5 text-right">{r.backups.toLocaleString("en")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[12px] text-muted">
        {t(
          `${rep.states} states, so one value-iteration sweep is ${perSweep} backups. The cheapest k is in the accent colour. Every run ends within ${maxErr.toExponential(1)} of values converged to 10⁻¹², so the cheaper runs are not buying speed with accuracy.`,
          `${rep.states} 个状态，所以一次值迭代扫描是 ${perSweep} 次备份。最便宜的 k 用强调色标出。每次运行的结果与收敛到 10⁻¹² 的值相差都在 ${maxErr.toExponential(1)} 以内，所以更便宜的运行并不是用精度换速度。`,
        )}
      </p>
      <ResidualChart rep={rep} />
      <PrioritizedView rep={rep} />
      <p className="text-sm" data-mdp-inplace-note>
        {rep.vi.forward.sweeps < rep.vi.sync.sweeps || rep.vi.backward.sweeps < rep.vi.sync.sweeps
          ? t(
              `In place, a backup can use a neighbour's value from earlier in the same sweep, so news of a reward can cross several states in one sweep instead of one. The best order here needs ${Math.min(rep.vi.forward.sweeps, rep.vi.backward.sweeps)} sweeps against ${rep.vi.sync.sweeps}.${rep.vi.forward.sweeps > rep.vi.sync.sweeps || rep.vi.backward.sweeps > rep.vi.sync.sweeps ? " The other order is slower than synchronous: in-place updating is not guaranteed to help, and which order helps depends on where the rewards are." : ""}`,
              `原地更新时，备份可以用到同一次扫描中较早更新的邻居值，所以奖励的消息一次扫描能跨过几个状态，而不是一个。这里最好的顺序需要 ${Math.min(rep.vi.forward.sweeps, rep.vi.backward.sweeps)} 次扫描，同步版本需要 ${rep.vi.sync.sweeps} 次。${rep.vi.forward.sweeps > rep.vi.sync.sweeps || rep.vi.backward.sweeps > rep.vi.sync.sweeps ? "另一种顺序比同步还慢：原地更新并不保证有帮助，哪种顺序有用取决于奖励在哪里。" : ""}`,
            )
          : t(
              `Here neither in-place order needs fewer sweeps than synchronous value iteration (${rep.vi.sync.sweeps}): in-place updating is not guaranteed to help.`,
              `这里两种原地顺序都不比同步值迭代（${rep.vi.sync.sweeps} 次）需要更少的扫描：原地更新并不保证有帮助。`,
            )}
      </p>
    </div>
  );
}

const RES_KEYS = ["sync", "forward", "backward"] as const;
const RES_COLOURS = { sync: "var(--series-1)", forward: "var(--series-2)", backward: "var(--series-3)" };

/** The largest change per sweep, on a log scale, for the three ways of running value iteration. */
export function ResidualChart({ rep }: { rep: SweepCostReport }) {
  const { t } = useT();
  const names = { sync: t("synchronous", "同步"), forward: t("in place, from the top left", "原地，从左上角"), backward: t("in place, from the bottom right", "原地，从右下角") };
  const n = Math.max(...RES_KEYS.map((k) => rep.vi[k].deltas.length));
  // a change of exactly 0 cannot go on a log scale; the line simply ends there
  const data = Array.from({ length: n }, (_, i) => ({ sweep: i + 1, ...Object.fromEntries(RES_KEYS.map((k) => [k, rep.vi[k].deltas[i] > 0 ? rep.vi[k].deltas[i] : null])) }));
  const top = Math.max(...RES_KEYS.flatMap((k) => rep.vi[k].deltas));
  const hi = Math.pow(10, Math.ceil(Math.log10(top)));
  const lo = rep.theta / 10;
  const ticks: number[] = [];
  for (let v = lo; v <= hi * 1.0001; v *= 10) ticks.push(v);
  return (
    <div className="h-56 border border-line bg-surface/50 p-2" data-mdp-residual={RES_KEYS.map((k) => rep.vi[k].deltas.length).join("|")}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 8 }} title={t("Largest change per sweep", "每次扫描的最大变化")} desc={t("The largest change in any state's value in each sweep of value iteration, on a log scale, for the synchronous version and in place in two orders; each run stops below 10⁻⁶." + CHART_KEYS.en, "值迭代每次扫描中任一状态值的最大变化，对数刻度，分别为同步版本和两种顺序的原地版本；每次运行在低于 10⁻⁶ 时停止。" + CHART_KEYS.zh)}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
          <XAxis dataKey="sweep" stroke="var(--muted)" fontSize={11} label={{ value: t("sweep", "扫描"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
          <YAxis scale="log" domain={[lo, hi]} ticks={ticks} allowDataOverflow stroke="var(--muted)" fontSize={11} tickFormatter={(v: number) => `1e${Math.round(Math.log10(v))}`} />
          <Tooltip {...tooltipStyle} formatter={(v) => (typeof v === "number" ? v.toExponential(2) : String(v))} />
          <Legend wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
          {RES_KEYS.map((k) => (
            <Line key={k} type="linear" dataKey={k} name={names[k]} stroke={RES_COLOURS[k]} strokeWidth={2} dot={false} connectNulls={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Prioritised value iteration against full sweeps, and the stopping rule's guarantee. */
export function PrioritizedView({ rep }: { rep: SweepCostReport }) {
  const { t } = useT();
  const perSweep = rep.states * ACTIONS.length;
  const syncBackups = rep.vi.sync.sweeps * perSweep;
  const updatesOnly = rep.pvi.updates * ACTIONS.length;
  const bound = (rep.gamma * rep.theta) / (1 - rep.gamma);
  const cheaper = rep.pvi.backups < syncBackups;
  return (
    <div className="space-y-2">
      <div className="max-w-full overflow-x-auto">
        <table className="w-full max-w-xl border border-line font-mono text-[11.5px]" data-mdp-pvi-table={`${rep.vi.sync.sweeps * rep.states}|${syncBackups};${rep.pvi.updates}|${rep.pvi.backups}`}>
          <thead className="bg-surface text-muted">
            <tr>
              <th className="px-2 py-1 text-left font-normal">{t("method", "方法")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("state updates", "状态更新")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("backups, with checks", "备份（含检查）")}</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-line">
              <td className="px-2 py-0.5 font-sans">{t("value iteration, full sweeps", "值迭代，完整扫描")}</td>
              <td className="px-2 py-0.5 text-right">{(rep.vi.sync.sweeps * rep.states).toLocaleString("en")}</td>
              <td className="px-2 py-0.5 text-right">{syncBackups.toLocaleString("en")}</td>
            </tr>
            <tr className="border-t border-line">
              <td className="px-2 py-0.5 font-sans">{t("prioritised: largest residual first", "优先：残差最大者先")}</td>
              <td className="px-2 py-0.5 text-right">{rep.pvi.updates.toLocaleString("en")}</td>
              <td className="px-2 py-0.5 text-right">{rep.pvi.backups.toLocaleString("en")}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-sm" data-mdp-pvi-note>
        {t(
          `Prioritised value iteration always backs up the state whose residual |max_a Q(s, a) − V(s)| is largest, then rechecks the residuals of the states that can move into it. It makes ${rep.pvi.updates} updates against ${rep.vi.sync.sweeps * rep.states}, and the updates alone cost ${updatesOnly.toLocaleString("en")} backups. ${cheaper ? `With the rechecks it needs ${rep.pvi.backups.toLocaleString("en")} backups in all, still fewer than full sweeps' ${syncBackups.toLocaleString("en")}.` : `But keeping the priorities current costs more than it saves here: with the rechecks it needs ${rep.pvi.backups.toLocaleString("en")} backups in all, against ${syncBackups.toLocaleString("en")} for full sweeps. Priorities tend to pay when most states need few updates, as in large worlds where the reward is far from most of them, or when checks are cheaper than updates.`}`,
          `优先值迭代（prioritised value iteration）总是先备份残差 |max_a Q(s, a) − V(s)| 最大的状态，然后重新检查能移动到它的那些状态的残差。它做了 ${rep.pvi.updates} 次更新，完整扫描为 ${rep.vi.sync.sweeps * rep.states} 次，仅更新本身就要 ${updatesOnly.toLocaleString("en")} 次备份。${cheaper ? `算上重新检查，共需 ${rep.pvi.backups.toLocaleString("en")} 次备份，仍少于完整扫描的 ${syncBackups.toLocaleString("en")} 次。` : `但在这里维护优先级的代价超过了节省：算上重新检查，共需 ${rep.pvi.backups.toLocaleString("en")} 次备份，完整扫描为 ${syncBackups.toLocaleString("en")} 次。当大多数状态只需很少更新时（例如大世界里奖励离多数状态很远），或者检查比更新便宜时，优先级往往才划算。`}`,
        )}
      </p>
      <p className="text-sm text-muted" data-mdp-bound>
        {t(
          `When does value iteration stop? Here, when the largest change in a sweep falls below θ = 10⁻⁶. Because each sweep shrinks the distance to V* by at least a factor γ = ${rep.gamma}, that guarantees the result is within γθ / (1 − γ) = ${bound.toExponential(1)} of V*. The actual largest error is ${rep.vi.sync.error.toExponential(1)}. The bound is a guarantee, not an estimate, and with γ near 1 a small last change can still leave a large error.`,
          `值迭代何时停止？这里是在一次扫描中的最大变化低于 θ = 10⁻⁶ 时。因为每次扫描都把与 V* 的距离至少缩小到 γ = ${rep.gamma} 倍，这就保证结果与 V* 相差不超过 γθ / (1 − γ) = ${bound.toExponential(1)}。实际的最大误差为 ${rep.vi.sync.error.toExponential(1)}。这个界是保证而不是估计；γ 接近 1 时，即使最后一次变化很小，误差仍可能很大。`,
        )}
      </p>
    </div>
  );
}
