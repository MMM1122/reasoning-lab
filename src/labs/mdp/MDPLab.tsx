"use client";
import { useEffect, useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { usePlayer } from "@/hooks/usePlayer";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import {
  ACTIONS,
  ARROW,
  MDP_PRESETS,
  bellmanDetail,
  parseGrid,
  policyEvaluation,
  policyIteration,
  qValue,
  valueIteration,
  type Action,
  type GridMDP,
  type Policy,
  type Values,
} from "@/lib/algorithms/mdp";
import { sampleTransition } from "@/lib/algorithms/rl";
import { mulberry32 } from "@/lib/random/rng";
import { SimControls, buttonClass, btnActive, selectClass } from "@/components/simulation/Controls";
import { Explanation, Metric, Panel, Slider, Toggle } from "@/components/simulation/StatePanel";
import { takeReopen } from "@/store/notebook";
import { readPresetParam } from "@/lib/learning/presetParam";
import { toCSV } from "@/lib/statistics/stats";
import { download } from "@/lib/persistence/download";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";

type Algo = "vi" | "pi" | "pe";
type Tool = "inspect" | "wall" | "terminal" | "reward" | "empty" | "start" | "policy";

export const PRESET_NAMES: Record<string, { en: string; zh: string }> = {
  classic: { en: "Classic 4×3 world", zh: "经典 4×3 世界" },
  shortVsLong: { en: "Short-term vs long-term rewards", zh: "短期与长期奖励" },
  riskyShortcut: { en: "Risky shortcut (cliff)", zh: "危险捷径（悬崖）" },
  safeDetour: { en: "Safe detour", zh: "安全绕行" },
  discount: { en: "Discount factor sensitivity", zh: "折扣因子敏感性" },
  stochastic: { en: "Stochastic actions", zh: "随机动作" },
};

interface Cfg {
  mdp: GridMDP;
  start: [number, number];
  preset: string;
}

function fromPreset(id: string): Cfg {
  const p = MDP_PRESETS[id];
  return { mdp: parseGrid(p.layout, p.rewards, { gamma: p.gamma, pIntended: p.pIntended, stepReward: p.stepReward }), start: p.start, preset: id };
}

function heat(v: number, lo: number, hi: number): string {
  if (!Number.isFinite(v)) return "var(--surface)";
  const span = Math.max(1e-9, Math.max(Math.abs(lo), Math.abs(hi)));
  const x = Math.max(-1, Math.min(1, v / span));
  return x >= 0 ? `color-mix(in srgb, var(--accent) ${Math.round(x * 70)}%, var(--surface))` : `color-mix(in srgb, var(--error) ${Math.round(-x * 70)}%, var(--surface))`;
}

export function MDPLab() {
  const { t, tb } = useT();
  const lab = useLab("mdp");
  const [cfg, setCfg] = useState<Cfg>(() => fromPreset("classic"));
  const [algo, setAlgo] = useState<Algo>("vi");
  const [tool, setTool] = useState<Tool>("inspect");
  const [rewardInput, setRewardInput] = useState(1);
  const [detailed, setDetailed] = useState(false);
  const [showQ, setShowQ] = useState(false);
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [userPolicy, setUserPolicy] = useState<Policy | null>(null);
  const [episodeSeed, setEpisodeSeed] = useState(0);
  const m = cfg.mdp;
  const setM = (p: Partial<GridMDP>) => setCfg((c) => ({ ...c, mdp: { ...c.mdp, ...p }, preset: c.preset }));

  useEffect(() => {
    const re = takeReopen<Cfg>("mdp");
    if (re) setCfg(re);
    else {
      const id = readPresetParam(Object.keys(MDP_PRESETS));
      if (id) setCfg(fromPreset(id));
    }
  }, []);

  const states = useMemo(() => {
    const s: [number, number][] = [];
    for (let r = 0; r < m.rows; r++) for (let c = 0; c < m.cols; c++) if (!m.cells[r][c].wall && !m.cells[r][c].terminal) s.push([r, c]);
    return s;
  }, [m]);

  const basePolicy: Policy = useMemo(() => userPolicy && userPolicy.length === m.rows && userPolicy[0].length === m.cols ? userPolicy.map((row, r) => row.map((a, c) => (m.cells[r][c].wall || m.cells[r][c].terminal ? null : a ?? "E"))) : m.cells.map((row) => row.map((cell) => (cell.wall || cell.terminal ? null : ("E" as Action)))), [userPolicy, m]);

  // Each algorithm produces a list of snapshots {V, policy, label, delta}
  const snaps = useMemo(() => {
    if (algo === "vi") return valueIteration(m, 1e-4, 300).map((it) => ({ V: it.V, policy: it.policy, delta: it.delta, label: `k = ${it.k}`, note: it.k === 0 ? "V₀ = 0 everywhere." : `Sweep ${it.k}: max change Δ = ${it.delta.toExponential(2)}.` }));
    if (algo === "pi")
      return policyIteration(m).map((it) => ({ V: it.V, policy: it.policy, delta: it.changed, label: `iteration ${it.k}`, note: `Evaluate π${it.k} (${it.evalSweeps} sweeps), then improve greedily: ${it.changed} state${it.changed === 1 ? "" : "s"} change action.` }));
    // policy evaluation: snapshots of iterative evaluation of the user's fixed policy
    const out: { V: Values; policy: Policy; delta: number; label: string; note: string }[] = [];
    let V = m.cells.map((row) => row.map(() => 0));
    out.push({ V, policy: basePolicy, delta: Infinity, label: "k = 0", note: "Evaluate a fixed policy π (edit arrows with the policy tool)." });
    for (let k = 1; k <= 300; k++) {
      const ev = policyEvaluation(m, basePolicy, 0, 1, V);
      const delta = ev.deltas[0];
      V = ev.V;
      out.push({ V, policy: basePolicy, delta, label: `k = ${k}`, note: `Sweep ${k} of V^π: Δ = ${delta.toExponential(2)}.` });
      if (delta < 1e-4) break;
    }
    return out;
  }, [m, algo, basePolicy]);

  // Frame list: either one per iteration, or one per individual state update (Jacobi sweep), for the first iterations
  const frames = useMemo(() => {
    if (!detailed || algo === "pi") return snaps.map((_, k) => ({ k, j: -1 }));
    const f: { k: number; j: number }[] = [{ k: 0, j: -1 }];
    for (let k = 1; k < snaps.length; k++) {
      if (k <= 6) for (let j = 0; j < states.length; j++) f.push({ k, j });
      else f.push({ k, j: -1 });
    }
    return f;
  }, [snaps, detailed, algo, states]);

  const player = usePlayer(frames.length, { initialSpeed: detailed ? 12 : 4, resetKey: `${algo}-${detailed}` });
  const fr = frames[Math.min(player.index, frames.length - 1)];
  const snap = snaps[fr.k];
  const prev = snaps[Math.max(0, fr.k - 1)];
  // display V: in detailed mode, states up to j show V_k, others still V_{k-1}
  const V: Values = useMemo(() => {
    if (fr.j < 0) return snap.V;
    const done = new Set(states.slice(0, fr.j + 1).map(([r, c]) => `${r},${c}`));
    return snap.V.map((row, r) => row.map((v, c) => (done.has(`${r},${c}`) ? v : prev.V[r][c])));
  }, [fr, snap, prev, states]);
  const current: [number, number] | null = fr.j >= 0 ? states[fr.j] : null;
  const focus = current ?? selected;
  const policy = algo === "pe" ? basePolicy : fr.j >= 0 ? prev.policy : snap.policy;

  let lo = 0,
    hi = 0;
  V.forEach((row) => row.forEach((v) => ((lo = Math.min(lo, v)), (hi = Math.max(hi, v)))));
  for (const row of m.cells) for (const cell of row) if (cell.terminal) ((lo = Math.min(lo, cell.reward)), (hi = Math.max(hi, cell.reward)));

  const detail = focus && !m.cells[focus[0]][focus[1]].wall && !m.cells[focus[0]][focus[1]].terminal ? bellmanDetail(m, fr.j >= 0 ? prev.V : algo === "vi" ? prev.V : snap.V, focus[0], focus[1]) : null;

  const episode = useMemo(() => {
    if (!episodeSeed) return null;
    const rng = mulberry32(episodeSeed);
    let [r, c] = cfg.start;
    const path: [number, number][] = [[r, c]];
    let ret = 0;
    for (let k = 0; k < 60; k++) {
      if (m.cells[r][c].terminal) break;
      const a = policy[r][c];
      if (!a) break;
      const nx = sampleTransition(m, r, c, a, rng);
      ret += Math.pow(m.gamma, k) * nx.reward;
      r = nx.r;
      c = nx.c;
      path.push([r, c]);
    }
    return { path, ret };
  }, [episodeSeed, cfg.start, m, policy]);

  const clickCell = (r: number, c: number) => {
    const cells = m.cells.map((row) => row.map((x) => ({ ...x })));
    if (tool === "inspect") return setSelected([r, c]);
    if (tool === "start") return !cells[r][c].wall && setCfg({ ...cfg, start: [r, c] });
    if (tool === "policy") {
      if (cells[r][c].wall || cells[r][c].terminal) return;
      const pol = basePolicy.map((row) => row.slice());
      const curA = pol[r][c] ?? "N";
      pol[r][c] = ACTIONS[(ACTIONS.indexOf(curA) + 1) % 4];
      setUserPolicy(pol);
      setAlgo("pe");
      return;
    }
    if (r === cfg.start[0] && c === cfg.start[1] && tool === "wall") return;
    cells[r][c] = tool === "wall" ? { wall: true, terminal: false, reward: 0 } : tool === "terminal" ? { wall: false, terminal: true, reward: rewardInput } : tool === "reward" ? { wall: false, terminal: false, reward: rewardInput } : { wall: false, terminal: false, reward: 0 };
    setCfg({ ...cfg, mdp: { ...m, cells }, preset: "" });
  };

  const S = 64;
  const deltas = snaps.slice(1).map((s, i) => ({ k: i + 1, delta: Math.max(s.delta, 1e-9) }));
  const startPolicyValue = snap.V[cfg.start[0]][cfg.start[1]];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 border border-line bg-surface/50 p-3">
        <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
          {t("experiment", "实验")}
          <select
            className={selectClass}
            value={cfg.preset}
            onChange={(e) => {
              setCfg(fromPreset(e.target.value));
              setUserPolicy(null);
              setSelected(null);
              setEpisodeSeed(0);
            }}
          >
            <option value="" disabled>
              {t("— custom —", "— 自定义 —")}
            </option>
            {Object.keys(MDP_PRESETS).map((k) => (
              <option key={k} value={k}>
                {tb(PRESET_NAMES[k])}
              </option>
            ))}
          </select>
        </label>
        <div className="w-36">
          <Slider label="γ (discount)" value={m.gamma} min={0} max={0.99} step={0.01} onChange={(v) => setM({ gamma: v })} />
        </div>
        <div className="w-36">
          <Slider label={t("P(intended move)", "P(按预期移动)")} value={m.pIntended} min={0.34} max={1} step={0.01} onChange={(v) => setM({ pIntended: v })} />
        </div>
        <div className="w-36">
          <Slider label={t("step reward", "每步奖励")} value={m.stepReward} min={-2} max={0.5} step={0.01} onChange={(v) => setM({ stepReward: v })} />
        </div>
        <div className="flex gap-1">
          {(["vi", "pi", "pe"] as Algo[]).map((a) => (
            <button key={a} className={algo === a ? btnActive : buttonClass} onClick={() => setAlgo(a)}>
              {a === "vi" ? t("Value Iteration", "值迭代") : a === "pi" ? t("Policy Iteration", "策略迭代") : t("Policy Evaluation", "策略评估")}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-[11px] text-muted">{t("tool:", "工具：")}</span>
        {(
          [
            ["inspect", t("inspect state", "查看状态")],
            ["wall", t("obstacle", "障碍")],
            ["terminal", t("terminal", "终止状态")],
            ["reward", t("reward cell", "奖励格")],
            ["empty", t("clear", "清除")],
            ["start", t("episode start", "回合起点")],
            ["policy", t("edit policy π", "编辑策略 π")],
          ] as [Tool, string][]
        ).map(([k, l]) => (
          <button key={k} className={tool === k ? btnActive : buttonClass} onClick={() => setTool(k)}>
            {l}
          </button>
        ))}
        {(tool === "terminal" || tool === "reward") && (
          <label className="ml-1 font-mono text-[11px]">
            {t("reward", "奖励")} <input type="number" step="0.5" value={rewardInput} onChange={(e) => setRewardInput(Number(e.target.value))} className="w-16 rounded border border-line bg-bg px-1" />
          </label>
        )}
        <span className="mx-1 h-5 w-px bg-line" />
        <Toggle label={t("animate individual Bellman updates", "逐状态动画显示 Bellman 更新")} checked={detailed} onChange={setDetailed} />
        <Toggle label={t("show Q(s,a)", "显示 Q(s,a)")} checked={showQ} onChange={setShowQ} />
      </div>

      <SimControls
        player={player}
        onSave={() => lab.save(`${algo.toUpperCase()} on ${cfg.preset || "custom grid"}`, cfg, `γ=${m.gamma}, p=${m.pIntended}, step=${m.stepReward}; converged after ${snaps.length - 1} ${algo === "pi" ? "policy iterations" : "sweeps"}; V(start)=${startPolicyValue.toFixed(3)}`)}
        onExport={() => {
          const rows: Record<string, string | number>[] = [];
          for (let r = 0; r < m.rows; r++) for (let c = 0; c < m.cols; c++) if (!m.cells[r][c].wall) rows.push({ row: r, col: c, terminal: String(m.cells[r][c].terminal), V: snap.V[r][c].toFixed(5), policy: snap.policy[r][c] ?? "", ...Object.fromEntries(ACTIONS.map((a) => [`Q_${a}`, m.cells[r][c].terminal ? "" : qValue(m, snap.V, r, c, a).toFixed(5)])) });
          download("mdp-values.csv", toCSV(rows), "text/csv");
          lab.completeExperiment("export");
        }}
        extra={
          <button className={buttonClass} onClick={() => setEpisodeSeed((s) => s + 1)}>
            ↝ {t("sample episode", "采样回合")}
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div>
          <svg viewBox={`0 0 ${m.cols * S} ${m.rows * S}`} className="w-full border border-line" role="img" aria-label="Gridworld values and policy">
            {m.cells.map((row, r) =>
              row.map((cell, c) => {
                const v = V[r][c];
                const isCur = current && current[0] === r && current[1] === c;
                const isSel = selected && selected[0] === r && selected[1] === c;
                return (
                  <g key={`${r}-${c}`} onClick={() => clickCell(r, c)} className="cursor-pointer">
                    <rect x={c * S + 1} y={r * S + 1} width={S - 2} height={S - 2} fill={cell.wall ? "var(--text)" : cell.terminal ? heat(cell.reward, lo, hi) : heat(v, lo, hi)} opacity={cell.wall ? 0.7 : 1} stroke={isCur ? "var(--current)" : isSel ? "var(--accent)" : cell.terminal ? "var(--text)" : "var(--border)"} strokeWidth={isCur || isSel ? 3 : cell.terminal ? 1.5 : 0.6} strokeDasharray={cell.terminal ? "4 3" : undefined} style={{ transition: "fill 200ms" }} />
                    {!cell.wall && cell.terminal && (
                      <text x={c * S + S / 2} y={r * S + S / 2 + 5} fontSize={14} textAnchor="middle" fill="var(--text)" fontFamily="var(--font-mono)">
                        {cell.reward > 0 ? "+" : ""}
                        {cell.reward}
                      </text>
                    )}
                    {!cell.wall && !cell.terminal && !showQ && (
                      <>
                        <text x={c * S + S / 2} y={r * S + 22} fontSize={11} textAnchor="middle" fill="var(--text)" fontFamily="var(--font-mono)">
                          {v.toFixed(2)}
                        </text>
                        {policy[r][c] && (
                          <text x={c * S + S / 2} y={r * S + 48} fontSize={20} textAnchor="middle" fill="var(--text)" opacity={0.85}>
                            {ARROW[policy[r][c]!]}
                          </text>
                        )}
                        {cell.reward !== 0 && (
                          <text x={c * S + 5} y={r * S + S - 5} fontSize={8} fill="var(--warning)" fontFamily="var(--font-mono)">
                            r={cell.reward}
                          </text>
                        )}
                      </>
                    )}
                    {!cell.wall && !cell.terminal && showQ && (
                      <>
                        {ACTIONS.map((a) => {
                          const q = qValue(m, fr.j >= 0 ? prev.V : snap.V, r, c, a);
                          const pos = { N: [S / 2, 13], S: [S / 2, S - 6], E: [S - 4, S / 2 + 3], W: [4, S / 2 + 3] }[a];
                          const anchor = a === "E" ? "end" : a === "W" ? "start" : "middle";
                          return (
                            <text key={a} x={c * S + pos[0]} y={r * S + pos[1]} fontSize={8.5} textAnchor={anchor} fill={policy[r][c] === a ? "var(--accent)" : "var(--muted)"} fontFamily="var(--font-mono)">
                              {q.toFixed(2)}
                            </text>
                          );
                        })}
                        <line x1={c * S + 8} y1={r * S + 8} x2={c * S + S - 8} y2={r * S + S - 8} stroke="var(--border)" strokeWidth={0.5} />
                        <line x1={c * S + S - 8} y1={r * S + 8} x2={c * S + 8} y2={r * S + S - 8} stroke="var(--border)" strokeWidth={0.5} />
                      </>
                    )}
                    {cfg.start[0] === r && cfg.start[1] === c && (
                      <circle cx={c * S + 9} cy={r * S + 9} r={4} fill="none" stroke="var(--frontier)" strokeWidth={1.5} />
                    )}
                  </g>
                );
              }),
            )}
            {episode && (
              <polyline
                points={episode.path.map(([r, c], i) => `${c * S + S / 2 + ((i % 3) - 1) * 3},${r * S + S / 2 + ((i % 3) - 1) * 3}`).join(" ")}
                fill="none"
                stroke="var(--frontier)"
                strokeWidth={2}
                strokeDasharray="4 2"
                pointerEvents="none"
              />
            )}
          </svg>
          <div className="mt-1 font-mono text-[11px] text-muted">
            {snap.label} · {t("green = positive value, red = negative", "绿色=正价值，红色=负价值")} · {t("blue ring = episode start", "蓝圈=回合起点")}
            {episode && ` · ${t("sampled episode", "采样回合")}: ${episode.path.length - 1} ${t("steps", "步")}, ${t("discounted return", "折扣回报")} ${episode.ret.toFixed(3)}`}
          </div>
        </div>
        <div className="space-y-3">
          <Explanation text={fr.j >= 0 && current ? `Updating state (${current[0]},${current[1]}) in sweep ${fr.k}: V_${fr.k}(s) = max over actions of the expected one-step reward plus γ·V_${fr.k - 1}(s').` : snap.note} />
          <div className="flex flex-wrap gap-2">
            <Metric label={algo === "pi" ? t("policy iterations", "策略迭代次数") : t("iteration k", "迭代 k")} value={fr.k} />
            <Metric label={algo === "pi" ? t("actions changed", "改变的动作") : "Δ = max|V_k − V_{k−1}|"} value={fr.k === 0 ? "—" : algo === "pi" ? snap.delta : snap.delta.toExponential(2)} />
            <Metric label={t("total to converge", "收敛所需")} value={snaps.length - 1} />
            <Metric label="V(start)" value={snap.V[cfg.start[0]][cfg.start[1]].toFixed(3)} tone="accent" />
          </div>
          <Panel title={t(`Bellman backup ${focus ? `at (${focus[0]},${focus[1]})` : "(click a state)"}`, `Bellman 备份 ${focus ? `于 (${focus[0]},${focus[1]})` : "（点击一个状态）"}`)}>
            {detail ? (
              <table className="w-full font-mono text-[11px]">
                <tbody>
                  {detail.map((d) => {
                    const best = Math.max(...detail.map((x) => x.q));
                    return (
                      <tr key={d.action} className={`border-t border-line/50 ${Math.abs(d.q - best) < 1e-12 ? "text-accent" : ""}`}>
                        <td className="py-1 pr-2 align-top">
                          {ARROW[d.action]} {d.action}
                        </td>
                        <td className="py-1 align-top">
                          {d.terms.map((tm, i) => (
                            <span key={i}>
                              {i > 0 && " + "}
                              {tm.p.toFixed(2)}·[{tm.reward.toFixed(2)} + {m.gamma.toFixed(2)}·{tm.vNext.toFixed(2)}]
                            </span>
                          ))}
                        </td>
                        <td className="py-1 pl-2 text-right align-top">= {d.q.toFixed(3)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <span className="text-muted">{t("Select a non-terminal state with the inspect tool.", "用“查看状态”工具选择一个非终止状态。")}</span>
            )}
            <div className="mt-2 text-[11px] text-muted">{t("Each term: P(s′|s,a)·[R(s,a,s′) + γ·V(s′)], using the previous iteration's values. The maximum (green) becomes the new V(s).", "每项：P(s′|s,a)·[R(s,a,s′) + γ·V(s′)]，使用上一轮的值。最大者（绿色）成为新的 V(s)。")}</div>
          </Panel>
          {algo !== "pi" && deltas.length > 1 && (
            <div className="h-44 border border-line bg-surface/50 p-1">
              <ResponsiveContainer>
                <LineChart data={deltas} title={t("Convergence of the Bellman updates", "贝尔曼 (Bellman) 更新的收敛")} desc={t("The largest change in any state value at each iteration, on a log scale." + CHART_KEYS.en, "每次迭代中任一状态值的最大变化，对数刻度。" + CHART_KEYS.zh)}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                  <XAxis dataKey="k" stroke="var(--muted)" fontSize={10} />
                  <YAxis scale="log" domain={["auto", "auto"]} stroke="var(--muted)" fontSize={10} tickFormatter={(v: number) => v.toExponential(0)} />
                  <Tooltip {...tooltipStyle} formatter={(v) => Number(v).toExponential(3)} />
                  <Line dataKey="delta" name="Δ" stroke="var(--accent)" dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
      <p className="text-[12px] text-muted">
        {t(
          "Conventions: R(s,a,s′) = step reward + reward of the cell entered. Terminal cells (dashed) are absorbing with V = 0; their number is the reward collected on entering them. Bumping into a wall or the edge leaves the agent in place. Unintended moves go to the two perpendicular directions with equal probability.",
          "约定：R(s,a,s′) = 每步奖励 + 进入格子的奖励。终止格（虚线框）为吸收态，V = 0；其数字是进入时获得的奖励。撞墙或边界则原地不动。非预期移动以相同概率偏向两个垂直方向。",
        )}
      </p>
    </div>
  );
}

