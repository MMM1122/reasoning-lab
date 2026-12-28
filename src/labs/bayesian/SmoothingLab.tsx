"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { buttonClass } from "@/components/simulation/Controls";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { filter, machineHMM, MACHINE_SEQUENCE } from "@/lib/algorithms/hmm";
import { backward, smooth, viterbi } from "@/lib/algorithms/hmmSmooth";

const f3 = (x: number) => x.toFixed(3);
const HOUR = 6;

/** Smoothing (forward–backward) and Viterbi on the machine-monitoring HMM. */
export function SmoothingLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const h = useMemo(() => machineHMM(), []);
  const fil = filter(h, MACHINE_SEQUENCE)[HOUR - 1].belief[1];
  const sm = smooth(h, MACHINE_SEQUENCE)[HOUR - 1][1];
  const after = MACHINE_SEQUENCE.slice(HOUR);
  return (
    <div className="space-y-3" data-smoothing-lab>
      <h3 className="font-medium">{t("Looking back: smoothing and the most likely explanation", "回头看：平滑与最可能的解释")}</h3>
      <p className="text-sm">
        {t(
          "Filtering answers \"what is the state now, given everything so far?\". At the end of the day an engineer can ask about any earlier hour using every check, including the later ones: that is smoothing. The forward–backward algorithm multiplies each hour's filtered belief by a backward message β, the probability of all the later checks given each state at that hour, and normalises. A different question is \"which single sequence of states best explains the whole day?\"; the Viterbi algorithm answers it by dynamic programming, keeping for each state the best path that ends there.",
          "滤波回答“根据迄今的一切，现在处于什么状态？”。一天结束时，工程师可以用全部检查结果（包括之后的）询问之前任何一个小时：这就是平滑（smoothing）。前向–后向算法（forward–backward）把每小时的滤波信念乘以一个后向消息 β，即在该小时处于各状态时之后所有检查结果的概率，再归一化。另一个问题是“哪一个状态序列最能解释整天？”；维特比算法（Viterbi）用动态规划回答它，为每个状态保留以它结尾的最佳路径。",
        )}
      </p>
      <Predict
        question={{
          en: `The default day of checks. Hour ${HOUR}'s check failed and every check after it passed. Using the whole day, how does P(Faulty at hour ${HOUR}) compare with the filtered value at hour ${HOUR}?`,
          zh: `默认的一天检查结果。第 ${HOUR} 小时的检查失败，之后每次检查都通过。用整天的数据，P(第 ${HOUR} 小时故障) 与第 ${HOUR} 小时的滤波值相比如何？`,
        }}
        options={[
          { en: "Higher", zh: "更高" },
          { en: "Lower", zh: "更低" },
          { en: "The same: later checks cannot change what happened earlier", zh: "相同：之后的检查不能改变之前发生的事" },
        ]}
        answer={sm > fil + 1e-9 ? 0 : sm < fil - 1e-9 ? 1 : 2}
        explanation={{
          en: `Lower: ${f3(fil)} filtered, ${f3(sm)} smoothed. A faulty machine tends to stay faulty (0.8 per hour) and fails 60% of checks, so a fault at hour ${HOUR} would probably have shown up in some of the next ${after.length} checks. They all passed, which is evidence that hour ${HOUR}'s failure was a false alarm from a working machine (10% of checks). Later evidence does not change what happened, only what we can infer about it.`,
          zh: `更低：滤波 ${f3(fil)}，平滑 ${f3(sm)}。故障的机器往往保持故障（每小时 0.8），且 60% 的检查会失败，所以第 ${HOUR} 小时若真有故障，很可能会在之后 ${after.length} 次检查中的某些次显现出来。它们全都通过了，这是证据，说明第 ${HOUR} 小时的失败是正常机器的误报（10% 的检查）。之后的证据不改变发生了什么，只改变我们能推断出什么。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <SmoothExplorer />}
    </div>
  );
}

/** Edit the day's checks; see filtered, backward, smoothed and Viterbi side by side, and the chart. */
export function SmoothExplorer({ initial = MACHINE_SEQUENCE }: { initial?: number[] }) {
  const { t } = useT();
  const h = useMemo(() => machineHMM(), []);
  const [seq, setSeq] = useState<number[]>(initial);
  const fil = useMemo(() => filter(h, seq), [h, seq]);
  const beta = useMemo(() => backward(h, seq), [h, seq]);
  const sm = useMemo(() => smooth(h, seq), [h, seq]);
  const vit = useMemo(() => viterbi(h, seq), [h, seq]);
  const each = sm.map((b) => (b[1] > b[0] ? 1 : 0));
  const differ = each.some((s, i) => s !== vit.path[i]);
  const st = (s: number) => (s === 1 ? t("Faulty", "故障") : t("Working", "正常"));
  const data = seq.map((_, i) => ({ hour: i + 1, filtered: Number(f3(fil[i].belief[1])), smoothed: Number(f3(sm[i][1])) }));
  return (
    <div className="space-y-2 border border-line p-3" data-smooth={`${seq.join("")}|${vit.path.join("")}|${each.join("")}`}>
      <p className="font-mono text-[11px] text-muted">{t("click an hour to switch its check between pass and fail", "点击某小时可在通过与失败之间切换其检查结果")}</p>
      <div className="flex flex-wrap gap-1">
        {seq.map((o, i) => (
          <button key={i} className={`${buttonClass} min-w-[3.5rem] whitespace-nowrap ${o === 1 ? "border-[var(--warning)] text-[var(--warning)]" : ""}`} onClick={() => setSeq(seq.map((x, k) => (k === i ? 1 - x : x)))} aria-label={t(`hour ${i + 1}: ${o === 1 ? "fail" : "pass"}`, `第 ${i + 1} 小时：${o === 1 ? "失败" : "通过"}`)}>
            {i + 1}: {o === 1 ? t("fail", "败") : t("pass", "过")}
          </button>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-max font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">{t("hour", "小时")}</th>
              <th className="pr-3 font-normal">{t("check", "检查")}</th>
              <th className="pr-3 font-normal">{t("filtered P(F)", "滤波 P(故障)")}</th>
              <th className="pr-3 font-normal">{t("smoothed P(F)", "平滑 P(故障)")}</th>
              <th className="pr-3 font-normal">{t("likelier that hour", "该小时更可能")}</th>
              <th className="pr-3 font-normal">Viterbi</th>
              <th className="pr-3 font-normal">β (W, F)</th>
            </tr>
          </thead>
          <tbody>
            {seq.map((o, i) => (
              <tr key={i} className={`border-t border-line ${each[i] !== vit.path[i] ? "text-[var(--warning)]" : ""}`}>
                <td className="pr-3">{i + 1}</td>
                <td className="pr-3">{o === 1 ? t("fail", "失败") : t("pass", "通过")}</td>
                <td className="pr-3">{f3(fil[i].belief[1])}</td>
                <td className="pr-3">{f3(sm[i][1])}</td>
                <td className="pr-3">{st(each[i])}</td>
                <td className="pr-3">{st(vit.path[i])}</td>
                <td className="pr-3">
                  {beta[i][0].toPrecision(3)}, {beta[i][1].toPrecision(3)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {differ
          ? t(
              `The Viterbi path and the hour-by-hour most likely states disagree (highlighted rows). Each smoothed probability is about one hour on its own; Viterbi scores whole sequences, and a short fault costs two unlikely switches (0.1 into Faulty, 0.2 back out), so the best single story here is ${vit.path.every((x) => x === 0) ? "a machine that worked all day and had unlucky failed checks" : "different from stitching together each hour's likelier state"}.`,
              `维特比路径与逐小时最可能的状态不一致（高亮行）。每个平滑概率只关于单独一个小时；维特比给整个序列打分，而短暂故障要付出两次不太可能的切换（进入故障 0.1，恢复 0.2），所以这里最好的单一解释是${vit.path.every((x) => x === 0) ? "一台全天正常、只是检查运气不好的机器" : "与逐小时拼接更可能状态不同的序列"}。`,
            )
          : t("Here the Viterbi path agrees with the hour-by-hour most likely states. Try making a single failed check, or two in a row, to see where they part.", "这里维特比路径与逐小时最可能的状态一致。试试只让一次检查失败，或连续两次失败，看看它们在哪里分道扬镳。")}
      </p>
      <figure className="space-y-1" data-smooth-chart={sm.map((b) => f3(b[1])).join(",")}>
        <figcaption className="font-mono text-[11px] text-muted">{t("P(Faulty) each hour: filtered (checks so far) and smoothed (the whole day)", "每小时的 P(故障)：滤波（迄今的检查）与平滑（整天）")}</figcaption>
        <div className="h-52 border border-line bg-surface/50 p-2">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Filtered and smoothed P(Faulty)", "滤波与平滑的 P(故障)")} desc={t(`For each of the ${seq.length} hours, the probability that the machine is faulty given the checks up to that hour, and given all the day's checks.` + CHART_KEYS.en, `对 ${seq.length} 个小时中的每一个，给定截至该小时的检查与给定整天检查时，机器故障的概率。` + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
              <XAxis dataKey="hour" type="number" domain={[1, seq.length]} ticks={seq.map((_, i) => i + 1)} stroke="var(--muted)" fontSize={11} label={{ value: t("hour", "小时"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
              <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} stroke="var(--muted)" fontSize={11} />
              <Tooltip {...tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} itemSorter={null} />
              <Line type="linear" dataKey="filtered" name={t("filtered", "滤波")} stroke="var(--series-1)" strokeWidth={2} dot={{ r: 3 }} strokeDasharray="5 3" />
              <Line type="linear" dataKey="smoothed" name={t("smoothed", "平滑")} stroke="var(--series-2)" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </figure>
      <p className="text-sm">
        {t(
          "The two curves meet at the last hour, where there is no later evidence (β = 1). Elsewhere smoothing pulls each hour towards what its neighbours suggest: a failure surrounded by passes is discounted, and a pass just before a run of failures is suspected. Both are computed exactly here; with T hours and n states forward–backward and Viterbi each take O(T·n²) steps, rather than summing or maximising over all nᵀ sequences.",
          "两条曲线在最后一小时相交，因为那里没有之后的证据（β = 1）。在其他地方，平滑把每小时拉向邻近小时所暗示的方向：被通过包围的一次失败被打折扣，一连串失败之前的一次通过会被怀疑。这里两者都精确计算；对 T 个小时和 n 个状态，前向–后向和维特比各需 O(T·n²) 步，而不是对全部 nᵀ 个序列求和或取最大值。",
        )}
      </p>
    </div>
  );
}
