"use client";
import { useEffect, useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { explainIn } from "@/lib/i18n/explain";
import { useLab } from "@/hooks/useLab";
import { usePlayer } from "@/hooks/usePlayer";
import { DIRS, defaultAgentEnv, runAgent, type AgentEnvConfig, type AgentType, type Dir, type Terrain } from "@/lib/algorithms/agents";
import { mulberry32 } from "@/lib/random/rng";
import { SimControls, buttonClass, btnActive } from "@/components/simulation/Controls";
import { Explanation, Metric, Panel, Slider, Toggle } from "@/components/simulation/StatePanel";
import type { FogSave } from "./FogLab";
import { takeReopen } from "@/store/notebook";
import { useEasterEggs } from "@/store/eastereggs";

export const AGENT_NAMES: Record<AgentType, { en: string; zh: string }> = {
  reflex: { en: "Simple Reflex", zh: "简单反射 (Simple Reflex)" },
  model: { en: "Model-Based", zh: "基于模型 (Model-Based)" },
  goal: { en: "Goal-Based", zh: "基于目标 (Goal-Based)" },
  utility: { en: "Utility-Based", zh: "基于效用 (Utility-Based)" },
};
const AGENT_RULE: Record<AgentType, { en: string; zh: string }> = {
  reflex: { en: "condition → action rules on the current percept; no memory", zh: "基于当前感知的“条件 → 动作”规则；无记忆" },
  model: { en: "rules over an internal state updated from percept history (map + visit counts)", zh: "基于由感知历史更新的内部状态（地图 + 访问次数）的规则" },
  goal: { en: "searches its believed map for the shortest path to the goal", zh: "在其信念地图中搜索到目标的最短路径" },
  utility: { en: "plans to maximize expected utility: −1 per step, −penalty per hazard, inflated by slip risk", zh: "规划以最大化期望效用：每步 −1，危险区 −惩罚，并按滑动风险放大" },
};
type Tool = "wall" | "hazard" | "free" | "agent" | "goal";
const ARROW: Record<Dir, string> = { N: "↑", E: "→", S: "↓", W: "←" };

export function AgentsLab({ onFog }: { onFog?: (s: FogSave) => void } = {}) {
  const { t, tb } = useT();
  const lab = useLab("agents");
  const trigger = useEasterEggs((s) => s.trigger);
  const [cfg, setCfg] = useState<AgentEnvConfig>(defaultAgentEnv);
  const [type, setType] = useState<AgentType>("reflex");
  const [tool, setTool] = useState<Tool>("wall");

  useEffect(() => {
    const re = takeReopen<FogSave | { cfg: AgentEnvConfig; type: AgentType }>("agents");
    if (re && typeof re === "object" && "kind" in re) {
      if (re.kind === "fog" && re.config && onFog) {
        onFog(re);
        requestAnimationFrame(() => document.getElementById("explorer")?.scrollIntoView());
      }
    } else if (re && re.cfg) {
      setCfg(re.cfg);
      setType(re.type);
    }
  }, [onFog]);

  const frames = useMemo(() => runAgent(type, cfg), [type, cfg]);
  const comparison = useMemo(
    () =>
      (Object.keys(AGENT_NAMES) as AgentType[]).map((a) => {
        const f = runAgent(a, cfg);
        const last = f[f.length - 1];
        return { agent: a, reached: last.pos[0] === last.goal[0] && last.pos[1] === last.goal[1], steps: f.length - 1, reward: last.totalReward, hazards: f.filter((x) => x.outcome.includes("hazard")).length };
      }),
    [cfg],
  );
  const player = usePlayer(frames.length, { initialSpeed: 6, resetKey: `${type}|${JSON.stringify(cfg)}` });
  const fr = frames[player.index];
  const last = frames[frames.length - 1];

  useEffect(() => {
    if (!player.atEnd) return;
    const reached = last.pos[0] === last.goal[0] && last.pos[1] === last.goal[1];
    const maxVisits = Math.max(...Object.values(last.visits));
    if (!reached && maxVisits >= 6) trigger("local-optimum");
  }, [player.atEnd, last, trigger]);

  const paint = (r: number, c: number) => {
    const terrain = cfg.terrain.map((row) => row.slice());
    if (tool === "agent") {
      if (terrain[r][c] === "wall" || (r === cfg.goal[0] && c === cfg.goal[1])) return;
      setCfg({ ...cfg, agent: [r, c] });
    } else if (tool === "goal") {
      if (terrain[r][c] === "wall" || (r === cfg.agent[0] && c === cfg.agent[1])) return;
      setCfg({ ...cfg, goal: [r, c] });
    } else {
      if ((r === cfg.agent[0] && c === cfg.agent[1]) || (r === cfg.goal[0] && c === cfg.goal[1])) return;
      terrain[r][c] = terrain[r][c] === tool ? "free" : (tool as Terrain);
      setCfg({ ...cfg, terrain });
    }
  };
  const randomize = () => {
    const rng = mulberry32(cfg.seed + 101);
    const terrain: Terrain[][] = Array.from({ length: cfg.rows }, () => Array(cfg.cols).fill("free"));
    for (let r = 0; r < cfg.rows; r++) for (let c = 0; c < cfg.cols; c++) {
      const x = rng();
      terrain[r][c] = x < 0.2 ? "wall" : x < 0.27 ? "hazard" : "free";
    }
    const agent: [number, number] = [Math.floor(rng() * cfg.rows), 0];
    const goal: [number, number] = [Math.floor(rng() * cfg.rows), cfg.cols - 1];
    terrain[agent[0]][agent[1]] = "free";
    terrain[goal[0]][goal[1]] = "free";
    setCfg({ ...cfg, terrain, agent, goal, seed: cfg.seed + 1 });
  };
  const set = <K extends keyof AgentEnvConfig>(k: K, v: AgentEnvConfig[K]) => setCfg({ ...cfg, [k]: v });
  const summary = comparison.map((r) => `${tb(AGENT_NAMES[r.agent])}: ${r.reached ? "✓" : "✗"} ${r.steps} steps, reward ${r.reward}`).join("; ");

  const visible = new Set(fr.visible);
  const planned = new Set(fr.plannedPath);
  const cell = 34;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(Object.keys(AGENT_NAMES) as AgentType[]).map((a) => (
          <button key={a} className={type === a ? btnActive : buttonClass} onClick={() => setType(a)}>
            {tb(AGENT_NAMES[a])}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-muted">
            {t("edit:", "编辑：")}
            {(["wall", "hazard", "free", "agent", "goal"] as Tool[]).map((x) => (
              <button key={x} className={tool === x ? btnActive : buttonClass} onClick={() => setTool(x)}>
                {{ wall: t("Obstacle", "障碍"), hazard: t("Hazard", "危险区"), free: t("Erase", "擦除"), agent: t("Agent", "智能体"), goal: t("Goal", "目标") }[x]}
              </button>
            ))}
          </div>
          <svg viewBox={`0 0 ${cfg.cols * cell} ${cfg.rows * cell}`} className="w-full touch-none border border-line" role="img" aria-label={t("Agent environment grid", "智能体环境网格")}>
            {cfg.terrain.map((row, r) =>
              row.map((tt, c) => {
                const key = `${r},${c}`;
                const vis = visible.has(key);
                const known = key in fr.known;
                const visits = fr.visits[key] ?? 0;
                const fill = tt === "wall" ? "var(--muted)" : tt === "hazard" ? "var(--error)" : visits ? "var(--explored)" : "var(--surface)";
                const op = tt === "wall" ? 0.7 : tt === "hazard" ? 0.55 : visits ? Math.min(0.15 + visits * 0.12, 0.8) : 1;
                return (
                  <g key={key} onClick={() => paint(r, c)} className="cursor-pointer">
                    <rect x={c * cell} y={r * cell} width={cell} height={cell} fill={fill} fillOpacity={op} stroke="var(--border)" strokeWidth={0.5} />
                    {!vis && <rect x={c * cell} y={r * cell} width={cell} height={cell} fill="var(--bg)" fillOpacity={type !== "reflex" && known ? 0.25 : 0.45} pointerEvents="none" />}
                    {planned.has(key) && <circle cx={c * cell + cell / 2} cy={r * cell + cell / 2} r={3} fill="var(--frontier)" pointerEvents="none" />}
                    {visits > 1 && (
                      <text x={c * cell + 3} y={r * cell + 10} className="fill-muted font-mono text-[8px]" pointerEvents="none">
                        {visits}
                      </text>
                    )}
                  </g>
                );
              }),
            )}
            <text x={fr.goal[1] * cell + cell / 2} y={fr.goal[0] * cell + cell / 2 + 6} textAnchor="middle" className="fill-solution font-mono text-[18px]" pointerEvents="none">
              ★
            </text>
            <circle cx={fr.pos[1] * cell + cell / 2} cy={fr.pos[0] * cell + cell / 2} r={cell / 3} fill="var(--current)" stroke="var(--bg)" pointerEvents="none" />
            {fr.action && (
              <text x={fr.pos[1] * cell + cell / 2} y={fr.pos[0] * cell + cell / 2 + 4} textAnchor="middle" className="fill-bg font-mono text-[12px]" pointerEvents="none">
                {ARROW[fr.action]}
              </text>
            )}
          </svg>
          <div className="flex flex-wrap gap-3 font-mono text-[10px] text-muted">
            <span>● {t("agent", "智能体")}</span>
            <span className="text-solution">★ {t("goal", "目标")}</span>
            <span>{t("shaded = outside observation", "阴影 = 观测范围外")}</span>
            <span className="text-explored">{t("green = visited (number = visits)", "绿色 = 已访问（数字 = 次数）")}</span>
            <span className="text-frontier">• {t("planned path", "计划路径")}</span>
            <span className="text-err">{t("red = hazard", "红色 = 危险区")}</span>
          </div>
          <SimControls player={player} onRandomize={randomize} onSave={() => lab.save(`Agents · ${tb(AGENT_NAMES[type])}`, { cfg, type }, summary, comparison.map((r) => ({ agent: r.agent, reached: r.reached, steps: r.steps, reward: r.reward })))} onExport={() => lab.exportJSON("agent-run", { cfg, type, frames: frames.map((f) => ({ t: f.t, pos: f.pos, action: f.action, outcome: f.outcome, reward: f.reward })) })} />
        </div>

        <div className="space-y-3">
          <Panel title={t(`Agent state · t = ${fr.t}`, `智能体状态 · t = ${fr.t}`)}>
            <dl className="space-y-1.5 font-mono text-[12px]">
              <Row k={t("Observation", "观测")} v={fr.observation} />
              <Row k={t("Internal state", "内部状态")} v={fr.internal || "—"} />
              <Row k={t("Available actions", "可用动作")} v={cfg.actions.join(", ") || "∅"} />
              <Row k={t("Decision rule", "决策规则")} v={fr.rule} />
              <Row k={t("Selected action", "选择动作")} v={fr.action ?? "—"} />
              <Row k={t("Outcome", "结果")} v={fr.outcome} />
            </dl>
          </Panel>
          <div className="flex flex-wrap gap-2">
            <Metric label={t("reward this step", "本步奖励")} value={fr.reward} />
            <Metric label={t("total reward", "累计奖励")} value={fr.totalReward} tone={fr.totalReward < -30 ? "warn" : undefined} />
            <Metric label={t("status", "状态")} value={fr.done ? (fr.pos[0] === fr.goal[0] && fr.pos[1] === fr.goal[1] ? t("goal", "到达") : t("stopped", "停止")) : t("running", "运行中")} tone={fr.done ? "accent" : undefined} />
          </div>
          <Explanation text={tb(AGENT_RULE[type])} />
          <Panel title={t("Environment properties", "环境属性")}>
            <div className="space-y-2">
              <Toggle label={t("Fully observable", "完全可观测 (fully observable)")} checked={cfg.fullyObservable} onChange={(v) => set("fullyObservable", v)} />
              <Toggle label={t("Stochastic (moves may slip)", "随机 (stochastic，移动可能滑动)")} checked={cfg.slip > 0} onChange={(v) => set("slip", v ? 0.2 : 0)} />
              <Toggle label={t("Dynamic (goal drifts every 6 steps)", "动态 (dynamic，目标每 6 步漂移)")} checked={cfg.dynamic} onChange={(v) => set("dynamic", v)} />
              <Slider label={t("observation radius", "观测半径")} value={cfg.radius} min={1} max={6} onChange={(v) => set("radius", v)} />
              {cfg.slip > 0 && <Slider label={t("slip probability", "滑动概率")} value={cfg.slip} min={0.05} max={0.5} step={0.05} onChange={(v) => set("slip", v)} />}
              <Slider label={t("hazard penalty", "危险惩罚")} value={cfg.hazardPenalty} min={0} max={30} onChange={(v) => set("hazardPenalty", v)} />
              <Slider label={t("step budget", "步数预算")} value={cfg.maxSteps} min={20} max={200} step={10} onChange={(v) => set("maxSteps", v)} />
              <Slider label={t("random seed", "随机种子")} value={cfg.seed} min={1} max={99} onChange={(v) => set("seed", v)} />
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-muted">
                {t("actions:", "动作：")}
                {DIRS.map((d) => (
                  <button key={d} className={cfg.actions.includes(d) ? btnActive : buttonClass} onClick={() => set("actions", cfg.actions.includes(d) ? cfg.actions.filter((x) => x !== d) : DIRS.filter((x) => x === d || cfg.actions.includes(x)))}>
                    {ARROW[d]} {d}
                  </button>
                ))}
              </div>
            </div>
          </Panel>
        </div>
      </div>

      <Panel title={t("Same environment, four architectures (same seed)", "同一环境、四种架构（相同种子）")}>
        <div className="overflow-x-auto">
          <table className="w-full font-mono text-[12px]">
            <thead>
              <tr className="text-left text-muted">
                <th className="py-1 pr-3">{t("agent", "智能体")}</th>
                <th className="pr-3">{t("reached goal", "到达目标")}</th>
                <th className="pr-3">{t("steps", "步数")}</th>
                <th className="pr-3">{t("hazard entries", "进入危险区")}</th>
                <th>{t("total reward", "累计奖励")}</th>
              </tr>
            </thead>
            <tbody>
              {comparison.map((r) => (
                <tr key={r.agent} className={`border-t border-line ${r.agent === type ? "text-accent" : ""}`}>
                  <td className="py-1 pr-3">{tb(AGENT_NAMES[r.agent])}</td>
                  <td className={`pr-3 ${r.reached ? "text-solution" : "text-err"}`}>{r.reached ? "✓" : "✗"}</td>
                  <td className="pr-3">{r.steps}</td>
                  <td className="pr-3">{r.hazards}</td>
                  <td>{r.reward}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted">{t("Reward: −1 per move, −penalty for entering a hazard. All four runs use the same environment and the same random seed, so differences come from the architecture (and from how each architecture's actions interact with the random slips).", "奖励：每次移动 −1，进入危险区 −惩罚。四次运行使用相同环境与随机种子，因此差异来自架构（以及各架构的动作如何与随机滑动相互作用）。")}</p>
      </Panel>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  const { lang } = useT();
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-2">
      <dt className="text-muted">{k}</dt>
      <dd className="break-words">{explainIn(lang, v)}</dd>
    </div>
  );
}
