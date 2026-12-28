"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { rtdp, rtdpGrid, rtdpOptimal, rtdpStates, rtdpSummary, rtdpTable, settledIndex, RTDP_INITS, RTDP_KEYS, RTDP_SEEDS, RTDP_STEP_CAP, RTDP_TOL, RTDP_TRIALS, type RtdpInit, type RtdpKey } from "@/lib/algorithms/rtdp";
import { PRESET_NAMES } from "./MDPLab";

const C = 34;
const f2 = (x: number) => x.toFixed(2);
const f4 = (x: number) => x.toFixed(4);

export const RTDP_NAMES: Record<RtdpKey, { en: string; zh: string }> = {
  classic: PRESET_NAMES.classic,
  riskyShortcut: PRESET_NAMES.riskyShortcut,
  room: { en: "Open room, goal near the start", zh: "空旷房间，目标靠近起点" },
};
export const INIT_NAMES: Record<RtdpInit, { en: string; zh: string }> = {
  distance: { en: "bound from the distance to each terminal", zh: "按到各终止格距离算的上界" },
  loose: { en: "loose bound: the best reward on every step", zh: "宽松上界：每一步都拿最好的奖励" },
};

/** Step through RTDP trials on one grid. */
export function RtdpExplorer({ initialKey = "classic", initialInit = "distance", initialSeed = 1, initialTrial = 1 }: { initialKey?: RtdpKey; initialInit?: RtdpInit; initialSeed?: number; initialTrial?: number }) {
  const { t, tb } = useT();
  const [key, setKey] = useState<RtdpKey>(initialKey);
  const [init, setInit] = useState<RtdpInit>(initialInit);
  const [seed, setSeed] = useState(initialSeed);
  const [trial, setTrial] = useState(initialTrial);
  const run = useMemo(() => rtdp(rtdpGrid(key), init, seed), [key, init, seed]);
  const vStarGrid = useMemo(() => rtdpOptimal(rtdpGrid(key).m), [key]);
  const { m, start } = rtdpGrid(key);
  const tr = run.trials[trial - 1];
  const states = rtdpStates(m);
  const never = states.filter(([r, c]) => tr.visits[r][c] === 0).length;
  const vStar = vStarGrid[start[0]][start[1]];
  const settled = settledIndex(run.startTrace, vStar);
  const settledTrial = settled === null ? null : run.trials.findIndex((x) => x.backups >= settled) + 1;
  const steps = tr.path.length - 1;
  const [er, ec] = tr.path[tr.path.length - 1];
  const ended = m.cells[er][ec].terminal;
  const chart = run.trials.map((x, i) => ({ trial: i + 1, v: x.startValue }));
  const reward = (x: number) => (x > 0 ? `+${x}` : `−${Math.abs(x)}`);
  return (
    <div className="space-y-2 border border-line p-3" data-rtdp={`${key}|${init}|${seed}|${trial}|${steps}|${tr.backups}|${f4(tr.startValue)}|${never}|${settled ?? "none"}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5">
          <span className="font-mono text-muted">{t("grid", "网格")}</span>
          <select className={`${selectClass} max-w-full`} value={key} onChange={(e) => setKey(e.target.value as RtdpKey)}>
            {RTDP_KEYS.map((k) => (
              <option key={k} value={k}>
                {tb(RTDP_NAMES[k])}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5">
          <span className="font-mono text-muted">{t("starting values", "初始值")}</span>
          <select className={`${selectClass} max-w-full`} value={init} onChange={(e) => setInit(e.target.value as RtdpInit)}>
            {RTDP_INITS.map((i) => (
              <option key={i} value={i}>
                {tb(INIT_NAMES[i])}
              </option>
            ))}
          </select>
        </label>
        <div className="w-28">
          <Slider label={t("seed", "种子")} value={seed} min={1} max={RTDP_SEEDS} step={1} onChange={setSeed} />
        </div>
        <div className="w-48">
          <Slider label={t("trial", "试验")} value={trial} min={1} max={RTDP_TRIALS} step={1} onChange={setTrial} />
        </div>
      </div>
      <p className="text-sm">
        {t(
          `Trial ${trial} of ${RTDP_TRIALS} took ${steps} steps and ${ended ? "reached a terminal cell" : `stopped at the cap of ${RTDP_STEP_CAP} steps`}; ${tr.backups} backups so far. V(start) = ${f4(tr.startValue)}, against V*(start) = ${f4(vStar)}. ${never} of the ${states.length} states have never been backed up and still hold their starting bound. ${settled === null ? `After ${RTDP_TRIALS} trials V(start) is still more than ${RTDP_TOL} away from V*(start).` : `From backup ${settled} (trial ${settledTrial}) on, V(start) stays within ${RTDP_TOL} of V*(start).`}`,
          `第 ${trial} 次试验（共 ${RTDP_TRIALS} 次）走了 ${steps} 步，${ended ? "到达了终止格" : `在 ${RTDP_STEP_CAP} 步的上限处停下`}；到目前为止共 ${tr.backups} 次备份。V(start) = ${f4(tr.startValue)}，而 V*(start) = ${f4(vStar)}。${states.length} 个状态中有 ${never} 个从未被备份过，仍保持初始上界。${settled === null ? `${RTDP_TRIALS} 次试验之后，V(start) 与 V*(start) 仍相差超过 ${RTDP_TOL}。` : `从第 ${settled} 次备份（第 ${settledTrial} 次试验）起，V(start) 与 V*(start) 的差一直在 ${RTDP_TOL} 以内。`}`,
        )}
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <figure className="min-w-0">
          <svg viewBox={`0 0 ${m.cols * C} ${m.rows * C}`} className="w-full max-w-md" role="img" aria-label={t("grid with values, backup counts and this trial's path", "网格：值、备份次数和本次试验的路径")}>
            {m.cells.map((row, r) =>
              row.map((cell, c) => {
                const x = c * C,
                  y = r * C;
                if (cell.wall) return <rect key={`${r}-${c}`} x={x} y={y} width={C} height={C} fill="var(--muted)" fillOpacity={0.5} />;
                if (cell.terminal)
                  return (
                    <g key={`${r}-${c}`}>
                      <rect x={x} y={y} width={C} height={C} fill={cell.reward > 0 ? "var(--solution)" : "var(--warning)"} fillOpacity={0.3} stroke="var(--border)" />
                      <text x={x + C / 2} y={y + C / 2 + 4} textAnchor="middle" fontSize={11} fill="var(--text)" className="font-mono">
                        {reward(cell.reward)}
                      </text>
                    </g>
                  );
                const n = tr.visits[r][c];
                return (
                  <g key={`${r}-${c}`}>
                    <rect x={x} y={y} width={C} height={C} fill="var(--accent)" fillOpacity={n > 0 ? 0.18 : 0} stroke="var(--border)" strokeDasharray={n > 0 ? undefined : "2 2"} />
                    <text x={x + C / 2} y={y + C / 2 + 1} textAnchor="middle" fontSize={8.5} fill={n > 0 ? "var(--text)" : "var(--muted)"} className="font-mono">
                      {f2(tr.V[r][c])}
                    </text>
                    {n > 0 && (
                      <text x={x + C / 2} y={y + C - 4} textAnchor="middle" fontSize={7} fill="var(--muted)" className="font-mono">
                        ×{n}
                      </text>
                    )}
                    {r === start[0] && c === start[1] && (
                      <text x={x + 3} y={y + 9} fontSize={7} fill="var(--accent)" className="font-mono">
                        S
                      </text>
                    )}
                  </g>
                );
              }),
            )}
            <polyline points={tr.path.map(([r, c]) => `${c * C + C / 2},${r * C + C / 2}`).join(" ")} fill="none" stroke="var(--current)" strokeWidth={2} strokeOpacity={0.7} strokeLinejoin="round" />
          </svg>
          <figcaption className="mt-1 text-[12px] text-muted">
            {t(
              "Each cell shows V(s) after this trial and, below it, how many times it has been backed up. Dashed cells have never been backed up. The line is this trial's path from S.",
              "每格显示本次试验后的 V(s)，下方是它被备份的次数。虚线格从未被备份。折线是本次试验从 S 出发的路径。",
            )}
          </figcaption>
        </figure>
        <figure className="min-w-0">
          <figcaption className="mb-1 font-mono text-[11px] text-muted">{t("V(start) after each trial; dashed: V*(start)", "每次试验后的 V(start)；虚线：V*(start)")}</figcaption>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chart} margin={{ top: 8, right: 12, bottom: 16, left: 0 }} title={t("V(start) after each RTDP trial", "每次 RTDP 试验后的 V(start)")} desc={t("Line chart. " + CHART_KEYS.en, "折线图。" + CHART_KEYS.zh)}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                <XAxis dataKey="trial" type="number" domain={[1, RTDP_TRIALS]} ticks={[1, 25, 50, 75, 100]} stroke="var(--muted)" fontSize={11} label={{ value: t("trial", "试验"), position: "insideBottom", offset: -8, fontSize: 11, fill: "var(--muted)" }} />
                <YAxis domain={["auto", "auto"]} stroke="var(--muted)" fontSize={11} width={44} tickFormatter={(v: number) => f2(v)} />
                <Tooltip {...tooltipStyle} formatter={(v) => f4(Number(v))} labelFormatter={(l) => t(`trial ${l}`, `第 ${l} 次试验`)} />
                <ReferenceLine y={vStar} stroke="var(--muted)" strokeDasharray="4 3" />
                <ReferenceLine x={trial} stroke="var(--current)" strokeDasharray="2 3" />
                <Line type="linear" dataKey="v" name="V(start)" stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </figure>
      </div>
    </div>
  );
}

/** Backups needed by value iteration and RTDP on every grid and bound. */
export function RtdpTable() {
  const { t, tb } = useT();
  const rows = useMemo(() => rtdpTable().map((r) => ({ ...r, s: rtdpSummary(r) })), []);
  return (
    <div className="space-y-2">
      <div className="max-w-full overflow-x-auto">
        <table
          className="w-full border border-line font-mono text-[11.5px]"
          data-rtdp-table={rows.map((r) => `${r.key}:${r.init}:${r.viZero}|${r.viBound}|${r.s.median}|${r.s.settled}|${r.s.neverMin}-${r.s.neverMax}`).join(";")}
        >
          <thead className="bg-surface text-muted">
            <tr>
              <th className="px-2 py-1 text-left font-normal">{t("grid", "网格")}</th>
              <th className="px-2 py-1 text-left font-normal">{t("starting values", "初始值")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("states", "状态数")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("VI from 0", "从 0 的值迭代")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("VI from bound", "从上界的值迭代")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("RTDP median (range)", "RTDP 中位数（范围）")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("seeds settled", "收敛的种子")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("never backed up", "从未备份")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.key}-${r.init}`} className="border-t border-line">
                <td className="min-w-36 px-2 py-0.5 font-sans">{tb(RTDP_NAMES[r.key])}</td>
                <td className="min-w-36 px-2 py-0.5 font-sans">{r.init === "distance" ? t("distance bound", "距离上界") : t("loose bound", "宽松上界")}</td>
                <td className="whitespace-nowrap px-2 py-0.5 text-right">{r.states}</td>
                <td className="whitespace-nowrap px-2 py-0.5 text-right">{r.viZero.toLocaleString("en")}</td>
                <td className="whitespace-nowrap px-2 py-0.5 text-right">{r.viBound.toLocaleString("en")}</td>
                <td className="whitespace-nowrap px-2 py-0.5 text-right">
                  {r.s.median.toLocaleString("en")} ({r.s.min.toLocaleString("en")}–{r.s.max.toLocaleString("en")})
                </td>
                <td className="whitespace-nowrap px-2 py-0.5 text-right">
                  {r.s.settled}/{RTDP_SEEDS}
                </td>
                <td className="whitespace-nowrap px-2 py-0.5 text-right">{r.s.neverMin === r.s.neverMax ? r.s.neverMin : `${r.s.neverMin}–${r.s.neverMax}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[12px] text-muted">
        {t(
          `Backups are state backups: each computes all four actions' Q-values and keeps the largest. "Settled" means V(start) stays within ${RTDP_TOL} of V*(start) from that backup on; value iteration is counted in whole sweeps of every state. The RTDP columns cover seeds 1–${RTDP_SEEDS}, ${RTDP_TRIALS} trials each; the median and range are over the seeds that settled.`,
          `这里的备份指状态备份：每次计算全部四个动作的 Q 值并取最大。“收敛”指从那次备份起 V(start) 与 V*(start) 的差一直在 ${RTDP_TOL} 以内；值迭代按完整扫描所有状态来计数。RTDP 各列覆盖种子 1–${RTDP_SEEDS}，每个种子 ${RTDP_TRIALS} 次试验；中位数和范围只统计收敛了的种子。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "RTDP wins only when the starting values are tight enough to keep the trials near the states that matter. With the loose bound every unvisited state looks wonderful, so the trials go looking for them: on the open room RTDP then backs up all 92 states and needs a median of 5,455 backups, more than five times value iteration's 1,012. On the risky shortcut the distance bound ignores the cliff, so the start begins at 7.21 against a true value of −0.11, and what the cliff costs has to be learned from trials that slip into it: 3 of 20 seeds are still more than 0.01 away after 100 trials, while value iteration needs 360 backups. RTDP also has no built-in test that it has finished; labelled RTDP adds one by marking states whose values can no longer change much.",
          "只有当初始值足够紧、能把试验留在重要状态附近时，RTDP 才占优。用宽松上界时，每个没去过的状态看起来都极好，于是试验会去找它们：在空旷房间里，RTDP 因此备份了全部 92 个状态，中位数需要 5,455 次备份，是值迭代 1,012 次的五倍多。在危险捷径上，距离上界没有考虑悬崖，所以起点从 7.21 开始，而真实值是 −0.11，悬崖的代价只能从滑进去的试验中学到：20 个种子中有 3 个在 100 次试验后仍相差超过 0.01，而值迭代只需 360 次备份。RTDP 本身也没有判断自己已经完成的检验；带标记的 RTDP（labelled RTDP）通过标记值已不会再明显变化的状态来补上这一点。",
        )}
      </p>
    </div>
  );
}

/** Real-time dynamic programming: back up only the states that greedy trials from the start actually reach. */
export function RtdpLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="mt-8 space-y-3 border-t border-line pt-4" data-rtdp-lab>
      <h3 className="font-medium">{t("Real-time dynamic programming: back up only where the agent goes", "实时动态规划：只备份智能体去到的地方")}</h3>
      <p className="text-sm">
        {t(
          "Value iteration backs up every state in every sweep, including states the agent would never reach from where it starts. Real-time dynamic programming (RTDP) runs trials instead. A trial starts at the start state; at each state it does one Bellman backup, V(s) ← max_a Σ P(s′|s,a)[R + γV(s′)], takes the action that achieved the maximum, and samples the next state from the model. It still uses the full model; the trials only decide where to spend backups. If every starting value is an upper bound on V* (optimistic, like an admissible heuristic in A*), the greedy trials are drawn towards anything that has not been tried yet, and the values on the states the trials keep visiting converge to V* while the rest of the grid can stay untouched.",
          "值迭代在每次扫描中备份每个状态，包括智能体从起点永远到不了的状态。实时动态规划（real-time dynamic programming，RTDP）改为运行试验（trial）。每次试验从起点开始；在每个状态上做一次 Bellman 备份，V(s) ← max_a Σ P(s′|s,a)[R + γV(s′)]，执行取得最大值的动作，再从模型中采样下一个状态。它仍然使用完整的模型；试验只决定把备份花在哪里。如果每个初始值都是 V* 的上界（乐观的，就像 A* 中的可采纳启发式），贪婪的试验就会被还没试过的地方吸引，试验反复经过的状态上的值收敛到 V*，而网格的其余部分可以一直不被碰到。",
        )}
      </p>
      <pre className="overflow-x-auto border border-line bg-surface p-2 font-mono text-[11.5px] leading-relaxed">
        {t(
          `repeat for each trial:\n  s ← start\n  while s is not terminal (at most ${RTDP_STEP_CAP} steps):\n    Q(s,a) ← Σ P(s′|s,a)[R + γV(s′)] for every action a\n    V(s) ← max_a Q(s,a);  a* ← the first action achieving it (N, E, S, W)\n    s ← a successor sampled from P(·|s,a*)`,
          `对每次试验重复：\n  s ← 起点\n  当 s 不是终止格（最多 ${RTDP_STEP_CAP} 步）：\n    对每个动作 a：Q(s,a) ← Σ P(s′|s,a)[R + γV(s′)]\n    V(s) ← max_a Q(s,a)；a* ← 第一个取得最大值的动作（按 N、E、S、W 顺序）\n    s ← 从 P(·|s,a*) 中采样的后继状态`,
        )}
      </pre>
      <p className="text-sm">
        {t(
          "The distance bound: every move earns the step reward c (negative here) plus the reward of the cell entered, and only terminal cells carry rewards. Reaching terminal T takes at least d moves, where d is the shortest grid distance ignoring slips, so an episode that ends there earns at most c(1 − γ^d)/(1 − γ) + γ^(d−1) R_T, and one that never ends earns c/(1 − γ). The largest of these is an upper bound on V*(s). The loose bound ignores distance and assumes the best transition reward on every step forever.",
          "距离上界：每走一步得到步奖励 c（这里为负）加上进入的格子的奖励，且只有终止格有奖励。到达终止格 T 至少需要 d 步（d 是忽略滑动的最短网格距离），所以在那里结束的回合最多得到 c(1 − γ^d)/(1 − γ) + γ^(d−1) R_T，永不结束的回合得到 c/(1 − γ)。其中最大的就是 V*(s) 的上界。宽松上界不考虑距离，假设每一步都永远拿到最好的转移奖励。",
        )}
      </p>
      <RtdpExplorer />
      <Predict
        question={{
          en: "Open room with the distance bound, seed 1: the goal is 5 moves from the start, and there are 92 states. After 100 trials, how many states has RTDP never backed up?",
          zh: "空旷房间，距离上界，种子 1：目标离起点 5 步，共 92 个状态。100 次试验之后，RTDP 有多少个状态从未备份过？",
        }}
        options={[
          { en: "None: with enough trials every state gets backed up", zh: "没有：试验足够多时每个状态都会被备份" },
          { en: "About 20", zh: "大约 20 个" },
          { en: "About half", zh: "大约一半" },
          { en: "More than 70", zh: "超过 70 个" },
        ]}
        answer={3}
        explanation={{
          en: "81 of the 92. RTDP backs up only the 11 states its greedy trials pass through, and V(start) is within 0.01 of V*(start) from backup 73 on. Value iteration backs up all 92 states in each of 11 sweeps, 1,012 backups, to reach the same accuracy at the start. The 81 untouched states keep their bound values, which are wrong; that does not matter for an agent that starts at S and acts greedily, because it never goes there. The table shows how much this depends on the starting values.",
          zh: "92 个中的 81 个。RTDP 只备份了贪婪试验经过的 11 个状态，并且从第 73 次备份起 V(start) 与 V*(start) 的差在 0.01 以内。值迭代在 11 次扫描中每次备份全部 92 个状态，共 1,012 次备份，才在起点达到同样的精度。那 81 个未被碰过的状态保留着上界值，而这些值是错的；对一个从 S 出发、贪婪行动的智能体来说这无关紧要，因为它从不去那里。表格显示这在多大程度上取决于初始值。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <RtdpTable />}
    </div>
  );
}
