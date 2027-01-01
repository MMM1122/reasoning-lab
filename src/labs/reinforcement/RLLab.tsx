"use client";
import { GittinsLab } from "./GittinsLab";
import { ShapingLab } from "./ShapingLab";
import { ApproxQLab } from "./ApproxQLab";
import { TdPrediction } from "./TdPrediction";
import { BatchTdLab } from "./BatchTdLab";
import { OffPolicyLab } from "./OffPolicyLab";
import { useEffect, useMemo, useState } from "react";
import { Fade } from "@/components/layout/Fade";
import { takeReopen } from "@/store/notebook";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import { runBandit, qLearning, argmaxQ, maxQ, type BanditStrategy } from "@/lib/algorithms/rl";
import { ACTIONS, ARROW, MDP_PRESETS, parseGrid, valueIteration } from "@/lib/algorithms/mdp";
import { buttonClass, btnActive, selectClass } from "@/components/simulation/Controls";
import { Metric, Panel, Slider } from "@/components/simulation/StatePanel";
import { toCSV } from "@/lib/statistics/stats";
import { mulberry32 } from "@/lib/random/rng";
import { download } from "@/lib/persistence/download";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { CliffLab } from "./CliffLab";
import { MaxBiasLab } from "./MaxBiasLab";
import { DynaLab } from "./DynaLab";
import { SuccessorLab } from "./SuccessorLab";
import { RmaxLab } from "./RmaxLab";
import { GradientBandit } from "./GradientBandit";
import { AdversarialBandit } from "./AdversarialBandit";
import { ContextualBandit } from "./ContextualBandit";
import { PolicyGradientLab } from "./PolicyGradientLab";
import { ActorCriticLab } from "./ActorCriticLab";
import { ThompsonPredict, ThompsonView } from "./ThompsonView";

const STRATS: { id: BanditStrategy; en: string; zh: string; color: string }[] = [
  { id: "greedy", en: "Greedy", zh: "贪婪", color: "var(--error)" },
  { id: "epsilon", en: "ε-greedy", zh: "ε-贪婪", color: "var(--frontier)" },
  { id: "ucb", en: "UCB1", zh: "UCB1", color: "var(--accent)" },
  { id: "thompson", en: "Thompson sampling", zh: "汤普森采样 (Thompson sampling)", color: "var(--warning)" },
];

type BanditCfg = { means: number[]; sd: number; steps: number; eps: number; c: number; runs: number; seed: number };
export function BanditLab({ init }: { init?: BanditCfg } = {}) {
  const { t } = useT();
  const lab = useLab("reinforcement");
  const [means, setMeans] = useState(init?.means ?? [0.2, 0.5, 0.9, 0.4]);
  const [sd, setSd] = useState(init?.sd ?? 1);
  const [steps, setSteps] = useState(init?.steps ?? 1000);
  const [eps, setEps] = useState(init?.eps ?? 0.1);
  const [c, setC] = useState(init?.c ?? 2);
  const [runs, setRuns] = useState(init?.runs ?? 20);
  const [seed, setSeed] = useState(init?.seed ?? 1);
  const [tView, setTView] = useState(1000);

  const results = useMemo(() => {
    const out: Record<BanditStrategy, ReturnType<typeof runBandit>[]> = { greedy: [], epsilon: [], ucb: [], thompson: [] };
    for (const s of STRATS) for (let r = 0; r < runs; r++) out[s.id].push(runBandit({ means, sd, steps, strategy: s.id, epsilon: eps, c, initialQ: 0, seed: seed * 1000 + r }));
    return out;
  }, [means, sd, steps, eps, c, runs, seed]);

  const curve = useMemo(() => {
    const every = Math.max(1, Math.floor(steps / 100));
    const rows: Record<string, number>[] = [];
    for (let i = every - 1; i < steps; i += every) {
      const row: Record<string, number> = { t: i + 1 };
      for (const s of STRATS) row[s.id] = results[s.id].reduce((a, r) => a + r[i].cumulativeRegret, 0) / runs;
      rows.push(row);
    }
    return rows;
  }, [results, steps, runs]);

  const T = Math.min(tView, steps) - 1;
  const first = (s: BanditStrategy) => results[s][0][T];
  const freq = means.map((m, a) => {
    const row: Record<string, number | string> = { arm: `arm ${a + 1} (μ=${m})` };
    for (const s of STRATS) row[s.id] = Math.round((results[s.id].reduce((acc, r) => acc + r[T].N[a], 0) / runs / (T + 1)) * 1000) / 10;
    return row;
  });

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 border border-line bg-surface/50 p-3 sm:grid-cols-2 lg:grid-cols-4">
        {means.map((m, i) => (
          <Slider key={i} label={t(`arm ${i + 1} true mean μ`, `臂 ${i + 1} 真实均值 μ`)} value={m} min={-1} max={2} step={0.05} onChange={(v) => setMeans(means.map((x, k) => (k === i ? v : x)))} />
        ))}
        <Slider label={t("reward noise σ", "奖励噪声 σ")} value={sd} min={0} max={3} step={0.1} onChange={setSd} />
        <Slider label={t("steps", "步数")} value={steps} min={100} max={3000} step={100} onChange={(v) => (setSteps(v), setTView(v))} />
        <Slider label="ε" value={eps} min={0} max={0.5} step={0.01} onChange={setEps} />
        <Slider label={t("UCB c", "UCB 系数 c")} value={c} min={0} max={4} step={0.1} onChange={setC} />
        <Slider label={t("independent runs averaged", "平均的独立运行次数")} value={runs} min={1} max={50} onChange={setRuns} />
        <Slider label="seed" value={seed} min={1} max={50} onChange={setSeed} />
        <Slider label={t("inspect time t", "查看时刻 t")} value={Math.min(tView, steps)} min={1} max={steps} onChange={setTView} />
        <div className="flex items-end gap-2">
          <button className={buttonClass} onClick={() => {
            const rng = mulberry32(seed * 7919 + Math.round(means.reduce((a, b) => a + b, 0) * 100));
            setMeans(means.map(() => Math.round((rng() * 2 - 0.5) * 20) / 20));
          }}>
            ⚄ {t("Randomize means", "随机均值")}
          </button>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Panel title={t(`Average cumulative regret over ${runs} runs (lower is better)`, `${runs} 次运行的平均累计遗憾（越低越好）`)}>
          <div className="h-60">
            <ResponsiveContainer>
              <LineChart data={curve} title={t("Average cumulative regret", "平均累计遗憾")} desc={t("Cumulative regret of each strategy over time, averaged over runs; lower is better." + CHART_KEYS.en, "各策略随时间的累计遗憾，按运行次数平均；越低越好。" + CHART_KEYS.zh)}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                <XAxis dataKey="t" stroke="var(--muted)" fontSize={10} />
                <YAxis stroke="var(--muted)" fontSize={10} />
                <Tooltip {...tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {STRATS.map((s) => (
                  <Line key={s.id} dataKey={s.id} name={t(s.en, s.zh)} stroke={s.color} dot={false} strokeWidth={2} isAnimationActive={false} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title={t(`Action selection frequency up to t = ${T + 1} (%)`, `截至 t = ${T + 1} 的动作选择频率 (%)`)}>
          <div className="h-60">
            <ResponsiveContainer>
              <BarChart data={freq} title={t("Action selection frequency", "动作选择频率")} desc={t("How often each strategy pulled each arm, in percent." + CHART_KEYS.en, "每种策略拉动每个臂的频率（百分比）。" + CHART_KEYS.zh)}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                <XAxis dataKey="arm" stroke="var(--muted)" fontSize={10} />
                <YAxis stroke="var(--muted)" fontSize={10} />
                <Tooltip {...tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {STRATS.map((s) => (
                  <Bar key={s.id} dataKey={s.id} name={t(s.en, s.zh)} fill={s.color} isAnimationActive={false} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>
      <Panel title={t(`Run #1 at t = ${T + 1}: estimated Q(a) vs true μ`, `第 1 次运行 t = ${T + 1}：估计 Q(a) 与真实 μ`)}>
        <table className="w-full font-mono text-[12px]">
          <thead className="text-muted">
            <tr>
              <th className="text-left font-normal">{t("strategy", "策略")}</th>
              {means.map((m, i) => (
                <th key={i} className="text-right font-normal">
                  arm {i + 1} (μ={m})
                </th>
              ))}
              <th className="text-right font-normal">{t("cum. reward", "累计奖励")}</th>
              <th className="text-right font-normal">{t("cum. regret", "累计遗憾")}</th>
            </tr>
          </thead>
          <tbody>
            {STRATS.map((s) => {
              const st = first(s.id);
              return (
                <tr key={s.id} className="border-t border-line/60">
                  <td style={{ color: s.color }}>{t(s.en, s.zh)}</td>
                  {st.Q.map((q, i) => (
                    <td key={i} className="text-right">
                      {q.toFixed(2)} <span className="text-muted">({st.N[i]})</span>
                    </td>
                  ))}
                  <td className="text-right">{st.cumulativeReward.toFixed(1)}</td>
                  <td className="text-right">{st.cumulativeRegret.toFixed(1)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="mt-1 text-[11px] text-muted">{t("Numbers in parentheses: N(a), times the arm was pulled. Regret here is expected (pseudo-)regret: Σ (μ* − μ_{aₜ}).", "括号内：N(a)，该臂被拉动次数。此处遗憾为期望（伪）遗憾：Σ (μ* − μ_{aₜ})。")}</div>
      </Panel>
      <Panel title={t(`Thompson sampling, run #1 at t = ${T + 1}: what it believes about each arm`, `汤普森采样，第 1 次运行 t = ${T + 1}：它对每个臂的信念`)}>
        <ThompsonPredict>
          <ThompsonView means={means} Q={first("thompson").Q} N={first("thompson").N} sd={sd} t={T + 1} />
        </ThompsonPredict>
      </Panel>
      <div className="flex gap-2">
        <button className={buttonClass} onClick={() => lab.save("bandit comparison", { means, sd, steps, eps, c, runs, seed }, STRATS.map((s) => `${s.en}: avg regret ${curve.at(-1)?.[s.id].toFixed(1)}`).join("; "), curve)}>
          ✎ {t("Save experiment", "保存实验")}
        </button>
        <button className={buttonClass} onClick={() => download("bandit-regret.csv", toCSV(curve), "text/csv")}>
          ⤓ {t("Export CSV", "导出 CSV")}
        </button>
      </div>
    </div>
  );
}

type QCfg = { preset: string; alpha: number; gamma: number; epsilon: number; episodes: number; seed: number };
export function QLearningLab({ init }: { init?: QCfg } = {}) {
  const { t } = useT();
  const lab = useLab("reinforcement");
  const [preset, setPreset] = useState(init?.preset ?? "classic");
  const [alpha, setAlpha] = useState(init?.alpha ?? 0.3);
  const [gamma, setGamma] = useState(init?.gamma ?? 0.9);
  const [epsilon, setEpsilon] = useState(init?.epsilon ?? 0.2);
  const [episodes, setEpisodes] = useState(init?.episodes ?? 300);
  const [seed, setSeed] = useState(init?.seed ?? 1);
  const [snapIdx, setSnapIdx] = useState(-1);
  const p = MDP_PRESETS[preset];
  const m = useMemo(() => parseGrid(p.layout, p.rewards, { gamma, pIntended: p.pIntended, stepReward: p.stepReward }), [p, gamma]);
  const res = useMemo(() => qLearning(m, { alpha, gamma, epsilon, episodes, maxStepsPerEpisode: 200, start: p.start, seed }), [m, alpha, gamma, epsilon, episodes, p.start, seed]);
  const vi = useMemo(() => valueIteration(m, 1e-8, 2000).at(-1)!, [m]);
  const si = snapIdx < 0 || snapIdx >= res.snapshots.length ? res.snapshots.length - 1 : snapIdx;
  const snap = res.snapshots[si];
  const Q = snap.Q;
  const ep = res.episodes[snap.episode];
  const curve = useMemo(() => {
    const w = Math.max(1, Math.floor(episodes / 30));
    return res.episodes.map((e, i) => {
      const lo = Math.max(0, i - w + 1);
      const win = res.episodes.slice(lo, i + 1);
      return { episode: i + 1, ret: Math.round(e.totalReward * 1000) / 1000, avg: Math.round((win.reduce((a, x) => a + x.totalReward, 0) / win.length) * 1000) / 1000 };
    });
  }, [res, episodes]);
  let agree = 0,
    total = 0;
  for (let r = 0; r < m.rows; r++)
    for (let c = 0; c < m.cols; c++) {
      const cell = m.cells[r][c];
      if (cell.wall || cell.terminal) continue;
      total++;
      const a = argmaxQ(Q[`${r},${c}`]);
      const qa = vi.policy[r][c];
      if (a === qa) agree++;
    }
  const S = 56;
  let lo = 0,
    hi = 0;
  for (const k in Q) ((lo = Math.min(lo, maxQ(Q[k]))), (hi = Math.max(hi, maxQ(Q[k]))));
  const span = Math.max(Math.abs(lo), Math.abs(hi), 1e-9);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3 border border-line bg-surface/50 p-3">
        <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
          {t("world", "世界")}
          <select className={selectClass} value={preset} onChange={(e) => (setPreset(e.target.value), setSnapIdx(-1))}>
            <option value="classic">{t("Classic 4×3", "经典 4×3")}</option>
            <option value="riskyShortcut">{t("Cliff (risky shortcut)", "悬崖（危险捷径）")}</option>
            <option value="stochastic">{t("Stochastic actions", "随机动作")}</option>
            <option value="shortVsLong">{t("Short vs long reward", "短期与长期奖励")}</option>
          </select>
        </label>
        <div className="w-32"><Slider label="α" value={alpha} min={0.01} max={1} step={0.01} onChange={setAlpha} /></div>
        <div className="w-32"><Slider label="γ" value={gamma} min={0} max={0.99} step={0.01} onChange={setGamma} /></div>
        <div className="w-32"><Slider label="ε" value={epsilon} min={0} max={1} step={0.01} onChange={setEpsilon} /></div>
        <div className="w-40"><Slider label={t("episodes", "回合数")} value={episodes} min={10} max={2000} step={10} onChange={(v) => (setEpisodes(v), setSnapIdx(-1))} /></div>
        <div className="w-28"><Slider label="seed" value={seed} min={1} max={50} onChange={setSeed} /></div>
      </div>
      <Slider label={t(`replay: Q-table after episode ${snap.episode + 1}`, `回放：第 ${snap.episode + 1} 回合后的 Q 表`)} value={si} min={0} max={res.snapshots.length - 1} onChange={setSnapIdx} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <svg viewBox={`0 0 ${m.cols * S} ${m.rows * S}`} className="w-full border border-line" role="img" aria-label="Q-learning grid">
            {m.cells.map((row, r) =>
              row.map((cell, c) => {
                const q = Q[`${r},${c}`];
                const v = q ? maxQ(q) : 0;
                const x = v / span;
                const fill = cell.wall ? "var(--text)" : cell.terminal ? (cell.reward >= 0 ? "color-mix(in srgb, var(--accent) 55%, var(--surface))" : "color-mix(in srgb, var(--error) 55%, var(--surface))") : x >= 0 ? `color-mix(in srgb, var(--accent) ${Math.round(x * 65)}%, var(--surface))` : `color-mix(in srgb, var(--error) ${Math.round(-x * 65)}%, var(--surface))`;
                const a = q && !cell.terminal && !cell.wall ? argmaxQ(q) : null;
                return (
                  <g key={`${r}-${c}`}>
                    <rect x={c * S + 1} y={r * S + 1} width={S - 2} height={S - 2} fill={fill} opacity={cell.wall ? 0.7 : 1} stroke="var(--border)" strokeWidth={0.6} />
                    {cell.terminal && (
                      <text x={c * S + S / 2} y={r * S + S / 2 + 5} fontSize={13} textAnchor="middle" fill="var(--text)" fontFamily="var(--font-mono)">
                        {cell.reward}
                      </text>
                    )}
                    {a && (
                      <>
                        <text x={c * S + S / 2} y={r * S + 20} fontSize={9.5} textAnchor="middle" fill="var(--text)" fontFamily="var(--font-mono)">
                          {v.toFixed(2)}
                        </text>
                        <text x={c * S + S / 2} y={r * S + 44} fontSize={17} textAnchor="middle" fill={vi.policy[r][c] === a ? "var(--text)" : "var(--warning)"}>
                          {ARROW[a]}
                        </text>
                      </>
                    )}
                  </g>
                );
              }),
            )}
            <polyline points={ep.trajectory.map(([r, c], i) => `${c * S + S / 2 + ((i % 3) - 1) * 3},${r * S + S / 2 + ((i % 3) - 1) * 3}`).join(" ")} fill="none" stroke="var(--frontier)" strokeWidth={1.8} strokeDasharray="4 2" />
          </svg>
          <div className="mt-1 font-mono text-[11px] text-muted">
            {t("Cell: max_a Q(s,a) and greedy action (amber arrow = disagrees with value iteration's optimal policy). Dashed: trajectory of that episode.", "格子：max_a Q(s,a) 与贪婪动作（琥珀色箭头=与值迭代最优策略不一致）。虚线：该回合的轨迹。")}
          </div>
        </div>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Metric label={t("episode", "回合")} value={snap.episode + 1} />
            <Metric label={t("steps", "步数")} value={ep.steps} />
            <Metric label={t("discounted return", "折扣回报")} value={ep.totalReward.toFixed(3)} />
            <Metric label={t("agrees with VI policy", "与值迭代策略一致")} value={`${agree}/${total}`} tone={agree === total ? "accent" : "warn"} />
          </div>
          <Panel title={t("Episode returns (thin) and moving average (thick)", "回合回报（细线）与移动平均（粗线）")}>
            <div className="h-48">
              <ResponsiveContainer>
                <LineChart data={curve} title={t("Episode returns", "回合回报")} desc={t("The return of every episode (thin) and its moving average (thick)." + CHART_KEYS.en, "每个回合的回报（细线）及其移动平均（粗线）。" + CHART_KEYS.zh)}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                  <XAxis dataKey="episode" stroke="var(--muted)" fontSize={10} />
                  <YAxis stroke="var(--muted)" fontSize={10} />
                  <Tooltip {...tooltipStyle} />
                  <Line dataKey="ret" stroke="var(--muted)" dot={false} strokeWidth={0.6} isAnimationActive={false} />
                  <Line dataKey="avg" stroke="var(--accent)" dot={false} strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>
          <Panel title={t("Last updates of the final episode", "最后一回合的最后几次更新")}>
            <div className="max-h-40 overflow-y-auto font-mono text-[11px]">
              {res.lastTransitions.slice(-8).map((tr, i) => (
                <div key={i} className={tr.terminal ? "text-warn" : ""}>
                  Q({tr.s.join(",")},{tr.a}) ← {tr.oldQ.toFixed(3)} + {alpha}·[{tr.terminal ? `${tr.r.toFixed(2)} (terminal: no bootstrap)` : `${tr.r.toFixed(2)} + ${gamma}·${((tr.target - tr.r) / (gamma || 1)).toFixed(3)}`} − {tr.oldQ.toFixed(3)}] = {tr.newQ.toFixed(3)}
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>
      <Panel title={t("Q-table (selected snapshot)", "Q 表（当前快照）")}>
        <div className="max-h-56 overflow-auto">
          <table className="w-full font-mono text-[11px]">
            <thead className="sticky top-0 bg-surface text-muted">
              <tr>
                <th className="text-left font-normal">s</th>
                {ACTIONS.map((a) => (
                  <th key={a} className="text-right font-normal">
                    Q(s,{a})
                  </th>
                ))}
                <th className="text-right font-normal">V*(s) {t("from VI", "（值迭代）")}</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(Q)
                .filter(([k]) => {
                  const [r, c] = k.split(",").map(Number);
                  return !m.cells[r][c].terminal;
                })
                .map(([k, q]) => {
                  const [r, c] = k.split(",").map(Number);
                  const best = argmaxQ(q);
                  return (
                    <tr key={k} className="border-t border-line/40">
                      <td>({k})</td>
                      {ACTIONS.map((a) => (
                        <td key={a} className={`text-right ${a === best ? "text-accent" : ""}`}>
                          {q[a].toFixed(3)}
                        </td>
                      ))}
                      <td className="text-right text-muted">{vi.V[r][c].toFixed(3)}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </Panel>
      <div className="flex gap-2">
        <button className={buttonClass} onClick={() => lab.save(`Q-learning on ${preset}`, { preset, alpha, gamma, epsilon, episodes, seed }, `policy agreement with VI ${agree}/${total}; last-30 avg return ${curve.at(-1)?.avg}`, curve)}>
          ✎ {t("Save experiment", "保存实验")}
        </button>
        <button className={buttonClass} onClick={() => download("qlearning-episodes.csv", toCSV(curve), "text/csv")}>
          ⤓ {t("Export CSV", "导出 CSV")}
        </button>
      </div>
    </div>
  );
}

export function RLTabs() {
  const { t } = useT();
  const [tab, setTab] = useState<RLTab>("bandit");
  const [init, setInit] = useState<{ k: number; b?: BanditCfg; q?: QCfg }>({ k: 0 });
  useEffect(() => {
    const re = takeReopen<BanditCfg & QCfg>("reinforcement");
    if (re && "means" in re) {
      setTab("bandit");
      setInit({ k: 1, b: re });
    } else if (re && "alpha" in re) {
      setTab("q");
      setInit({ k: 1, q: re });
    }
  }, []);
  return (
    <div className="space-y-3">
      <RLGuide onPick={setTab} />
      <div className="flex flex-wrap gap-2">
        <button className={tab === "bandit" ? btnActive : buttonClass} onClick={() => setTab("bandit")}>
          {t("Multi-armed bandit", "多臂老虎机")}
        </button>
        <button className={tab === "q" ? btnActive : buttonClass} onClick={() => setTab("q")}>
          {t("Gridworld Q-learning", "网格世界 Q-learning")}
        </button>
        <button className={tab === "td" ? btnActive : buttonClass} onClick={() => setTab("td")}>
          {t("TD vs Monte Carlo prediction", "TD 与蒙特卡洛预测")}
        </button>
        <button className={tab === "cliff" ? btnActive : buttonClass} onClick={() => setTab("cliff")}>
          {t("Cliff: SARSA vs Q-learning", "悬崖：SARSA 对 Q-learning")}
        </button>
        <button className={tab === "bias" ? btnActive : buttonClass} onClick={() => setTab("bias")}>
          {t("Maximisation bias: Double Q-learning", "最大化偏差：双 Q 学习")}
        </button>
        <button className={tab === "dyna" ? btnActive : buttonClass} onClick={() => setTab("dyna")}>
          {t("Planning with a model: Dyna-Q", "用模型规划：Dyna-Q")}
        </button>
        <button className={tab === "pg" ? btnActive : buttonClass} onClick={() => setTab("pg")}>
          {t("Policy gradient", "策略梯度")}
        </button>
      </div>
      <Fade k={tab}>{tab === "bandit" ? (
          <div className="space-y-6">
            <BanditLab key={init.k} init={init.b} />
            <GradientBandit />
            <AdversarialBandit />
            <ContextualBandit />
            <GittinsLab />
          </div>
        ) : tab === "q" ? (
          <div className="space-y-6">
            <QLearningLab key={init.k} init={init.q} />
            <ShapingLab />
            <ApproxQLab />
          </div>
        ) : tab === "cliff" ? <CliffLab /> : tab === "bias" ? <MaxBiasLab /> : tab === "td" ? (
          <div className="space-y-6">
            <TdPrediction />
            <BatchTdLab />
            <OffPolicyLab />
          </div>
        ) : tab === "pg" ? (
          <div className="space-y-4">
            <PolicyGradientLab />
            <ActorCriticLab />
          </div>
        ) : (
          <div className="space-y-6">
            <DynaLab />
            <RmaxLab />
            <SuccessorLab />
          </div>
        )}</Fade>
    </div>
  );
}

export type RLTab = "bandit" | "q" | "td" | "cliff" | "bias" | "dyna" | "pg";

/** A reading order for the six tabs, with what each adds to the one before. */
export function RLGuide({ onPick }: { onPick: (tab: RLTab) => void }) {
  const { t } = useT();
  const steps: { tab: RLTab; name: [string, string]; adds: [string, string] }[] = [
    { tab: "bandit", name: ["Multi-armed bandit", "多臂老虎机"], adds: ["One state, many actions: the trade-off between exploring and exploiting, with nothing to plan.", "一个状态、多个动作：探索与利用之间的权衡，没有需要规划的东西。"] },
    { tab: "q", name: ["Gridworld Q-learning", "网格世界 Q-learning"], adds: ["States and delayed reward: learning action values from experience, without a model, and comparing them with value iteration's; then shaping rewards that speed learning up or change the task.", "状态与延迟奖励：不用模型、从经验中学习动作值，并与值迭代的结果比较；然后是加快学习或改变任务的塑形奖励。"] },
    { tab: "td", name: ["TD vs Monte Carlo prediction", "TD 与蒙特卡洛预测"], adds: ["Evaluating one fixed policy from episodes: Monte Carlo waits for the outcome, TD(0) learns from its own next estimate, and which is closer after a given number of episodes.", "从回合中评估一个固定策略：蒙特卡洛等待结果，TD(0) 从自己对下一状态的估计中学习，以及在给定回合数后哪个更接近真值。"] },
    { tab: "cliff", name: ["Cliff", "悬崖"], adds: ["What the update's target should be: Q-learning, SARSA, Expected SARSA and n-step SARSA, and why learning the best policy is not the same as behaving well while learning.", "更新的目标应该是什么：Q-learning、SARSA、期望 SARSA 与 n 步 SARSA，以及为什么学到最佳策略不等于学习时表现好。"] },
    { tab: "bias", name: ["Maximisation bias", "最大化偏差"], adds: ["A flaw in every max over noisy estimates, and how Double Q-learning removes it.", "所有对带噪声估计取最大值都有的缺陷，以及双 Q 学习如何消除它。"] },
    { tab: "dyna", name: ["Planning with a model", "用模型规划"], adds: ["Using experience twice: Dyna-Q, Dyna-Q+ and prioritised sweeping, and what happens when the world or the model is wrong.", "把经验用两次：Dyna-Q、Dyna-Q+ 与优先扫描，以及当世界或模型出错时会怎样。"] },
  ];
  return (
    <details className="border border-line bg-surface/50 p-3 text-sm" data-rl-guide={steps.length}>
      <summary className="cursor-pointer font-medium">{t("Reading guide: the six tabs in order", "阅读指南：按顺序看六个标签页")}</summary>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5">
        {steps.map((st) => (
          <li key={st.tab}>
            <button className="text-accent underline-offset-2 hover:underline" onClick={() => onPick(st.tab)}>
              {t(st.name[0], st.name[1])}
            </button>
            <span className="text-muted"> — {t(st.adds[0], st.adds[1])}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-[12px] text-muted">{t("The first two are this lab's core experiments; the last three go further and are supplementary material, not confirmed course content.", "前两个是本实验室的核心实验；后三个更进一步，属于补充材料，并非已确认的课程内容。")}</p>
    </details>
  );
}
