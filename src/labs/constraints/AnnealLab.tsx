"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { acceptProb, boltzmann, costCounts, SA_EVERY, SA_FAST, SA_LOG_C, SA_N, SA_RUNS, SA_SLOW_END, SA_STEPS, SA_T0, SCHEDULES, temperature, type Schedule, type ScheduleRow } from "@/lib/algorithms/annealChain";

type RecordedRow = Omit<ScheduleRow, "finalT"> & { finalT: number };

/** scheduleRow() for every schedule on 6-queens (exact values to 4 d.p., curve every 50 steps); recomputed by a unit test. */
export const ANNEAL_RECORDED: RecordedRow[] = [
  { schedule: "fixed05", finalT: 0.5, exactEnd: 0.0557, exactSolved: 0.9380, sampledEnd: 0.061, stationary: 0.0557, curve: [0.0001, 0.0327, 0.0478, 0.0528, 0.0546, 0.0553, 0.0555, 0.0556, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557, 0.0557] },
  { schedule: "fixed025", finalT: 0.25, exactEnd: 0.4747, exactSolved: 0.9289, sampledEnd: 0.486, stationary: 0.4778, curve: [0.0001, 0.0642, 0.1289, 0.1752, 0.2126, 0.2446, 0.2725, 0.297, 0.3185, 0.3374, 0.354, 0.3687, 0.3816, 0.3929, 0.4029, 0.4117, 0.4195, 0.4264, 0.4324, 0.4377, 0.4424, 0.4466, 0.4502, 0.4534, 0.4563, 0.4588, 0.461, 0.463, 0.4647, 0.4662, 0.4675, 0.4687, 0.4698, 0.4707, 0.4715, 0.4722, 0.4729, 0.4734, 0.4739, 0.4744, 0.4747] },
  { schedule: "fixed01", finalT: 0.1, exactEnd: 0.8658, exactSolved: 0.8674, sampledEnd: 0.852, stationary: 0.9976, curve: [0.0001, 0.0697, 0.1449, 0.2007, 0.2476, 0.29, 0.3292, 0.3658, 0.4001, 0.4323, 0.4625, 0.491, 0.5177, 0.5428, 0.5664, 0.5887, 0.6096, 0.6292, 0.6477, 0.6651, 0.6815, 0.6969, 0.7114, 0.7251, 0.7379, 0.75, 0.7614, 0.7721, 0.7822, 0.7917, 0.8006, 0.809, 0.817, 0.8244, 0.8314, 0.8381, 0.8443, 0.8501, 0.8557, 0.8609, 0.8658] },
  { schedule: "fast", finalT: 3.728e-9, exactEnd: 0.8625, exactSolved: 0.8744, sampledEnd: 0.867, stationary: 1.0000, curve: [0.0001, 0.0026, 0.0098, 0.0356, 0.0932, 0.1644, 0.2237, 0.2717, 0.3138, 0.3524, 0.3883, 0.4219, 0.4534, 0.483, 0.5109, 0.537, 0.5616, 0.5847, 0.6065, 0.6269, 0.6462, 0.6643, 0.6813, 0.6974, 0.7125, 0.7267, 0.74, 0.7526, 0.7645, 0.7756, 0.7861, 0.796, 0.8053, 0.814, 0.8223, 0.83, 0.8373, 0.8442, 0.8507, 0.8568, 0.8625] },
  { schedule: "slow", finalT: 0.05, exactEnd: 0.7171, exactSolved: 0.8830, sampledEnd: 0.721, stationary: 1.0000, curve: [0.0001, 0.0011, 0.0014, 0.0017, 0.0021, 0.0027, 0.0035, 0.0045, 0.0059, 0.0078, 0.0104, 0.0139, 0.0187, 0.0251, 0.0335, 0.0446, 0.0588, 0.0766, 0.0983, 0.1242, 0.154, 0.1873, 0.2233, 0.2611, 0.2996, 0.3379, 0.3752, 0.4109, 0.4448, 0.4766, 0.5063, 0.5341, 0.56, 0.5843, 0.607, 0.6283, 0.6483, 0.6671, 0.6848, 0.7014, 0.7171] },
  { schedule: "log", finalT: 0.1316, exactEnd: 0.8559, exactSolved: 0.8836, sampledEnd: 0.873, stationary: 0.9741, curve: [0.0001, 0.0585, 0.1296, 0.1856, 0.233, 0.2755, 0.3145, 0.3509, 0.3848, 0.4166, 0.4465, 0.4746, 0.5011, 0.526, 0.5494, 0.5715, 0.5923, 0.612, 0.6305, 0.648, 0.6645, 0.68, 0.6947, 0.7086, 0.7217, 0.7341, 0.7457, 0.7568, 0.7672, 0.7771, 0.7864, 0.7952, 0.8035, 0.8114, 0.8189, 0.8259, 0.8326, 0.8389, 0.8449, 0.8505, 0.8559] },
];

export const ANNEAL_TEMPS = [5, 3, 2, 1.5, 1, 0.75, 0.5, 0.4, 0.3, 0.25, 0.2, 0.15, 0.1, 0.05];
const SIZES = [4, 5, 6, 7];
const rec = (s: Schedule) => ANNEAL_RECORDED.find((r) => r.schedule === s)!;
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;

/** Plain-language name of a schedule. */
export function useScheduleName() {
  const { t } = useT();
  return (s: Schedule) =>
    ({
      fixed05: t("fixed T = 0.5", "固定 T = 0.5"),
      fixed025: t("fixed T = 0.25", "固定 T = 0.25"),
      fixed01: t("fixed T = 0.1", "固定 T = 0.1"),
      fast: t(`fast geometric: ${SA_T0} × ${SA_FAST}^k`, `快速几何降温：${SA_T0} × ${SA_FAST}^k`),
      slow: t(`slow geometric: ${SA_T0} down to ${SA_SLOW_END} at step ${SA_STEPS}`, `慢速几何降温：从 ${SA_T0} 降到第 ${SA_STEPS} 步的 ${SA_SLOW_END}`),
      log: t(`logarithmic: ${SA_LOG_C} / ln(k + 1)`, `对数降温：${SA_LOG_C} / ln(k + 1)`),
    })[s];
}

/** Simulated annealing on n-queens as a Markov chain: the exact distribution at each temperature, and cooling schedules against it. */
export function AnnealLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const fixed = rec("fixed01").exactEnd;
  const slow = rec("slow").exactEnd;
  return (
    <div className="space-y-3" data-anneal-lab>
      <p className="text-sm">
        {t(
          "Simulated annealing is a Markov chain. On n-queens with one queen per column there are n^n boards. One step picks a column at random and a different row for its queen at random, then accepts the move with probability min(1, e^(−Δ/T)), where Δ is the change in the number of attacking pairs and T is the temperature. Moving a queen back is proposed with the same probability as moving it there, so at a fixed temperature the chain balances every pair of boards in the Boltzmann distribution π_T(s) ∝ e^(−cost(s)/T): that is where it ends up if it runs long enough. The distribution depends on a board only through its cost, so counting the boards at each cost gives it exactly.",
          "模拟退火（simulated annealing）是一条马尔可夫链（Markov chain）。在每列一个皇后的 n 皇后问题上共有 n^n 个棋盘。每一步随机选一列，再为该列的皇后随机选另一行，然后以概率 min(1, e^(−Δ/T)) 接受这次移动，其中 Δ 是攻击对数的变化，T 是温度（temperature）。把皇后移回去的提议概率与移过去相同，所以在固定温度下，这条链让每一对棋盘在玻尔兹曼分布（Boltzmann distribution）π_T(s) ∝ e^(−cost(s)/T) 中保持平衡：只要运行得足够久，它就停在这个分布上。这个分布只通过代价依赖于棋盘，所以数出每个代价有多少个棋盘就能精确算出它。",
        )}
      </p>
      <TeX block>{"\\pi_T(s) = \\frac{e^{-\\text{cost}(s)/T}}{Z_T},\\qquad Z_T = \\sum_{c} N(c)\\, e^{-c/T},\\qquad P_T(\\text{solution}) = \\frac{N(0)}{Z_T}"}</TeX>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "N(c): number of boards with c attacking pairs; Z_T: the normalising constant; a solution is a board of cost 0, whose weight is e^0 = 1",
          "N(c)：恰有 c 个攻击对的棋盘数；Z_T：归一化常数；解是代价为 0 的棋盘，它的权重是 e^0 = 1",
        )}
      </p>
      <BoltzmannExplorer />
      <ScheduleCurves />
      <Predict
        question={{
          en: `6-queens, ${SA_STEPS} steps from a random board, and the chain does not stop when it finds a solution. Which is more likely to be on a solution at the last step: a fixed temperature of 0.1, or slow cooling from ${SA_T0} down to ${SA_SLOW_END}?`,
          zh: `6 皇后，从随机棋盘出发走 ${SA_STEPS} 步，找到解后链也不停。最后一步时哪一种更可能停在解上：固定温度 0.1，还是从 ${SA_T0} 慢慢降到 ${SA_SLOW_END}？`,
        }}
        options={[
          { en: "Slow cooling, clearly", zh: "慢速降温，明显更高" },
          { en: "About the same", zh: "差不多" },
          { en: "The fixed temperature of 0.1", zh: "固定温度 0.1" },
        ]}
        answer={fixed > slow + 0.03 ? 2 : slow > fixed + 0.03 ? 0 : 1}
        explanation={{
          en: `The fixed temperature: ${pct(fixed)} against ${pct(slow)}, both computed exactly over all 46,656 boards. Slow cooling spends most of its ${SA_STEPS} steps hot, where the chain wanders over bad boards (halfway through it is on a solution with probability ${pct(rec("slow").curve[20])}), and it reaches low temperatures with too few steps left. Cooling only helps when there is time to follow the falling temperature; with a short budget the gain from starting cold is larger.`,
          zh: `固定温度：${pct(fixed)} 对 ${pct(slow)}，两者都是在全部 46,656 个棋盘上精确算出的。慢速降温把 ${SA_STEPS} 步中的大部分花在高温上，链在差棋盘之间游荡（走到一半时停在解上的概率只有 ${pct(rec("slow").curve[20])}），到达低温时剩下的步数已经太少。只有在有时间跟上下降的温度时，降温才有帮助；预算短时，从低温开始的收益更大。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <AnnealTable />}
    </div>
  );
}

/** The exact Boltzmann distribution over cost levels for n-queens at a chosen temperature. */
export function BoltzmannExplorer({ initialN = SA_N, initialTemp = 9 }: { initialN?: number; initialTemp?: number }) {
  const { t } = useT();
  const [n, setN] = useState(initialN);
  const [ti, setTi] = useState(initialTemp);
  const T = ANNEAL_TEMPS[ti];
  const counts = useMemo(() => costCounts(n), [n]);
  const total = n ** n;
  const dist = boltzmann(counts, T);
  const uniform = counts.map((k) => k / total);
  const levels = counts.map((k, c) => c).filter((c) => counts[c] > 0);
  const max = Math.max(...levels.map((c) => Math.max(dist[c], uniform[c])));
  const pSol = dist[0];
  const terms = levels.slice(0, 3).map((c) => (c === 0 ? counts[0].toLocaleString("en-US") : `${counts[c].toLocaleString("en-US")}·e^(−${c}/${T})`));
  const probFmt = (x: number) => (x >= 0.001 ? x.toFixed(4) : x.toExponential(1));
  const z = counts.reduce((a, k, c) => a + k * Math.exp(-c / T), 0);
  return (
    <div className="space-y-2 border border-line p-3" data-anneal={`${n}|${T}|${pSol.toFixed(4)}|${counts[0]}|${total}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("queens n", "皇后数 n")}</span>
          <select className={selectClass} value={n} onChange={(e) => setN(Number(e.target.value))}>
            {SIZES.map((k) => (
              <option key={k} value={k}>
                {t(`${k} (${(k ** k).toLocaleString("en-US")} boards)`, `${k}（${(k ** k).toLocaleString("en-US")} 个棋盘）`)}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <Slider label={t("temperature T", "温度 T")} value={ti} min={0} max={ANNEAL_TEMPS.length - 1} onChange={setTi} format={(v) => `${ANNEAL_TEMPS[v]}`} />
        </div>
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("distribution over the number of attacking pairs", "攻击对数的分布")}>
        <div className="flex h-28 items-end gap-1" style={{ minWidth: `${levels.length * 18}px` }} role="img" aria-label={t(`bars: the stationary distribution at temperature ${T} over the number of attacking pairs; ticks: a random board`, `柱：温度 ${T} 下攻击对数的平稳分布；刻度：随机棋盘`)}>
          {levels.map((c) => (
            <div key={c} className="relative flex h-full flex-1 items-end">
              <div className={c === 0 ? "w-full bg-[var(--solution)]" : "w-full bg-[var(--series-1)]"} style={{ height: `${(100 * dist[c]) / max}%` }} />
              <div className="absolute inset-x-0 h-0.5 bg-[var(--series-3)]" style={{ bottom: `${(100 * uniform[c]) / max}%` }} />
            </div>
          ))}
        </div>
        <div className="flex gap-1 font-mono text-[10px] text-muted" style={{ minWidth: `${levels.length * 18}px` }}>
          {levels.map((c) => (
            <span key={c} className="flex-1 text-center">
              {c}
            </span>
          ))}
        </div>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("number of attacking pairs; bars: stationary distribution at T; ticks: a random board (T = ∞)", "攻击对数；柱：温度 T 下的平稳分布；刻度：随机棋盘（T = ∞）")}</p>
      <p className="text-sm">
        {t(
          `${counts[0].toLocaleString("en-US")} of the ${total.toLocaleString("en-US")} boards are solutions, so a random board is one with probability ${(counts[0] / total).toPrecision(2)}. At T = ${T}, Z = ${terms.join(" + ")} + … = ${z.toPrecision(5)}, so the chain spends a share ${pSol.toFixed(4)} of its time on solutions once it has settled. A move that adds 1, 2 or 3 attacking pairs is accepted with probability ${[1, 2, 3].map((d) => probFmt(acceptProb(d, T))).join(", ")}.`,
          `${total.toLocaleString("en-US")} 个棋盘中有 ${counts[0].toLocaleString("en-US")} 个是解，所以随机棋盘是解的概率为 ${(counts[0] / total).toPrecision(2)}。在 T = ${T} 时，Z = ${terms.join(" + ")} + … = ${z.toPrecision(5)}，所以链稳定之后有 ${pSol.toFixed(4)} 的时间停在解上。增加 1、2、3 个攻击对的移动被接受的概率分别为 ${[1, 2, 3].map((d) => probFmt(acceptProb(d, T))).join("、")}。`,
        )}
      </p>
    </div>
  );
}

/** The exact chance of being on a solution, step by step, for one schedule, against the stationary chance at the current temperature. */
export function ScheduleCurves({ initialSchedule = "fast" }: { initialSchedule?: Schedule }) {
  const { t } = useT();
  const name = useScheduleName();
  const [schedule, setSchedule] = useState<Schedule>(initialSchedule);
  const counts = useMemo(() => costCounts(SA_N), []);
  const row = rec(schedule);
  const data = row.curve.map((p, i) => {
    const k = i * SA_EVERY;
    return { k, exact: p, stationary: k === 0 ? +(counts[0] / SA_N ** SA_N).toFixed(4) : +boltzmann(counts, temperature(schedule, k)).at(0)!.toFixed(4) };
  });
  const finalT = temperature(schedule, SA_STEPS);
  const tText = finalT < 1e-4 ? t("almost 0", "几乎为 0") : `${+finalT.toPrecision(3)}`;
  return (
    <div className="space-y-2 border border-line p-3" data-anneal-run={`${schedule}|${row.exactEnd}|${row.stationary}`}>
      <label className="flex flex-col gap-0.5 text-xs">
        <span className="font-mono text-muted">{t("schedule on 6-queens", "6 皇后上的降温方案")}</span>
        <select className={`${selectClass} max-w-full`} value={schedule} onChange={(e) => setSchedule(e.target.value as Schedule)}>
          {SCHEDULES.map((s) => (
            <option key={s} value={s}>
              {name(s)}
            </option>
          ))}
        </select>
      </label>
      <div className="h-56 w-full">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 14, left: 4 }} title={t("Chance of being on a solution, step by step", "逐步停在解上的概率")} desc={t("For the chosen schedule on 6-queens: the exact probability that the chain is on a solution after each step, computed over all boards from a random start, and the probability the stationary distribution at that step's temperature would give." + CHART_KEYS.en, "对 6 皇后上选定的降温方案：从随机起点出发、在全部棋盘上精确算出的每一步之后链停在解上的概率，以及该步温度下平稳分布给出的概率。" + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
            <XAxis dataKey="k" type="number" domain={[0, SA_STEPS]} stroke="var(--muted)" fontSize={11} label={{ value: t("step k", "步数 k"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[0, 1]} stroke="var(--muted)" fontSize={11} label={{ value: t("P(solution)", "P(解)"), angle: -90, position: "insideLeft", fill: "var(--muted)", fontSize: 11, dy: 30 }} />
            <Tooltip {...tooltipStyle} labelFormatter={(l) => t(`step ${l}`, `第 ${l} 步`)} />
            <Legend verticalAlign="top" itemSorter={null} wrapperStyle={{ fontSize: 11, paddingBottom: 6 }} formatter={(value) => <span style={{ color: "var(--text)" }}>{value}</span>} />
            <ReferenceLine y={1} stroke="var(--border)" />
            <Line dataKey="exact" name={t("the chain (exact)", "链（精确）")} stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line dataKey="stationary" name={t("stationary at the current T", "当前 T 下的平稳分布")} stroke="var(--series-3)" strokeWidth={2} strokeDasharray="5 3" dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm">
        {t(
          `At step ${SA_STEPS} the temperature is ${tText}. The chain is on a solution with probability ${row.exactEnd.toFixed(4)}, while the stationary distribution at that temperature puts ${row.stationary.toFixed(4)} on solutions. ${row.stationary - row.exactEnd > 0.02 ? "The gap is the chain lagging behind: at low temperature it needs a long time to climb out of boards with one attacking pair." : "The chain has caught up with the stationary distribution."}`,
          `第 ${SA_STEPS} 步时温度为 ${tText}。链停在解上的概率为 ${row.exactEnd.toFixed(4)}，而该温度下平稳分布放在解上的概率为 ${row.stationary.toFixed(4)}。${row.stationary - row.exactEnd > 0.02 ? "差距来自链跟不上：低温下它要很久才能爬出只有一个攻击对的棋盘。" : "链已经追上了平稳分布。"}`,
        )}
      </p>
    </div>
  );
}

/** Fixed temperatures against cooling schedules on 6-queens. */
export function AnnealTable({ rows = ANNEAL_RECORDED }: { rows?: RecordedRow[] }) {
  const { t } = useT();
  const name = useScheduleName();
  const get = (s: Schedule) => rows.find((r) => r.schedule === s)!;
  const tFmt = (x: number) => (x < 1e-4 ? "≈ 0" : `${+x.toPrecision(3)}`);
  return (
    <div className="space-y-2" data-anneal-table={rows.map((r) => `${r.schedule}:${r.exactEnd}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("annealing schedule table", "降温方案表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("schedule", "方案")}</th>
              <th className="pr-3 font-normal">{t("final T", "最终 T")}</th>
              <th className="pr-3 font-normal">{t("on a solution at the end: exact · measured", "最后停在解上：精确 · 实测")}</th>
              <th className="pr-3 font-normal">{t("visited a solution", "到过解")}</th>
              <th className="pr-3 font-normal">{t("stationary at final T", "最终 T 下的平稳值")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.schedule} className="border-t border-line">
                <td className="pr-3">{name(r.schedule)}</td>
                <td className="whitespace-nowrap pr-3">{tFmt(r.finalT)}</td>
                <td className="whitespace-nowrap pr-3">
                  {r.exactEnd.toFixed(4)} · {r.sampledEnd.toFixed(3)}
                </td>
                <td className="whitespace-nowrap pr-3">{r.exactSolved.toFixed(4)}</td>
                <td className="whitespace-nowrap pr-3">{r.stationary.toFixed(4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `6-queens, ${SA_STEPS} steps from a random board; "exact" pushes the distribution over all 46,656 boards through every step; "measured" is the share of ${SA_RUNS.toLocaleString("en-US")} seeded runs (the same seeds for every schedule); "visited" is the exact chance that a solver which stops at its first solution would have stopped`,
          `6 皇后，从随机棋盘出发走 ${SA_STEPS} 步；“精确”把全部 46,656 个棋盘上的分布逐步推下去；“实测”是 ${SA_RUNS.toLocaleString("en-US")} 次带种子运行（每个方案用同一批种子）中的比例；“到过解”是一个找到第一个解就停的求解器已经停下的精确概率`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `Lower temperatures put more stationary probability on solutions, but the chain has to get there. At T = 0.5 it settles within a few hundred steps, yet the stationary distribution gives solutions only ${pct(get("fixed05").stationary)}. At T = 0.1 the stationary value is ${pct(get("fixed01").stationary)}, but after ${SA_STEPS} steps the chain is at ${pct(get("fixed01").exactEnd)}: boards with one attacking pair are local minima (escaping takes at least one uphill move, accepted with probability e^(−1/0.1) ≈ 0.00005), and the chain stays wherever it first got stuck. None of the cooling schedules beats the cold fixed temperature on this budget: fast cooling (${pct(get("fast").exactEnd)}) is nearly the same chain, slow cooling (${pct(get("slow").exactEnd)}) wastes steps while hot, and logarithmic cooling with c = ${SA_LOG_C}, the depth of the deepest trap, has the classical guarantee of reaching a solution with probability tending to 1 (Hajek's theorem) but is still at ${pct(get("log").exactEnd)} against a stationary ${pct(get("log").stationary)}: the guarantee is about the limit, not about ${SA_STEPS} steps. A solver that stops at its first solution sees a different ranking: the warm chain at T = 0.5 has visited a solution with probability ${pct(get("fixed05").exactSolved)}, the best in the table, because it keeps moving instead of settling.`,
          `温度越低，平稳分布放在解上的概率越大，但链得先到达那里。T = 0.5 时链几百步内就稳定下来，可平稳分布只给解 ${pct(get("fixed05").stationary)}。T = 0.1 时平稳值为 ${pct(get("fixed01").stationary)}，但走完 ${SA_STEPS} 步链只有 ${pct(get("fixed01").exactEnd)}：只有一个攻击对的棋盘是局部极小（逃出至少要一次上坡移动，被接受的概率为 e^(−1/0.1) ≈ 0.00005），链停在它第一次卡住的地方。在这个预算下，没有哪种降温方案胜过低温固定温度：快速降温（${pct(get("fast").exactEnd)}）几乎是同一条链，慢速降温（${pct(get("slow").exactEnd)}）在高温时浪费了步数，c = ${SA_LOG_C}（最深陷阱的深度）的对数降温有经典的保证——到达解的概率趋于 1（Hajek 定理）——但仍只有 ${pct(get("log").exactEnd)}，而平稳值为 ${pct(get("log").stationary)}：保证说的是极限，不是 ${SA_STEPS} 步。一个找到第一个解就停的求解器看到的排名不同：T = 0.5 的暖链到过解的概率为 ${pct(get("fixed05").exactSolved)}，是表中最高的，因为它一直在移动而不是安顿下来。`,
        )}
      </p>
    </div>
  );
}
