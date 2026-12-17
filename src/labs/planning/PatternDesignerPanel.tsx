"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import { CANCELLED, usePlanJobs } from "@/hooks/usePlanJobs";
import { buildSchemaDomain, type SchemaConfig } from "@/lib/simulation/planJobs";
import { groundReachable, toProblem } from "@/lib/algorithms/schemas";
import { goalPatterns, type PatternExperiment } from "@/lib/algorithms/pdb";
import { Metric, Panel, Slider } from "@/components/simulation/StatePanel";
import { buttonClass, selectClass } from "@/components/simulation/Controls";

type Result = { r: PatternExperiment; key: string; ms: number };

/**
 * Pattern designer: the learner ticks the facts of one pattern, then sees the size of its abstract space, the
 * distances in its table, its value at the start, and how A* fares with it next to h_max and uniform-cost search.
 */
export function PatternDesignerPanel() {
  const { t } = useT();
  const lab = useLab("planning");
  const jobs = usePlanJobs();
  const [cfg, setCfg] = useState<SchemaConfig>({ domain: "gripper", blocks: 3, balls: 2, locations: 5, trucks: 1, packages: 2 });
  const domain = useMemo(() => buildSchemaDomain(cfg), [cfg]);
  const problem = useMemo(() => toProblem(domain, groundReachable(domain)), [domain]);
  const facts = useMemo(() => {
    const all = new Set<string>([...problem.init, ...problem.goal]);
    for (const a of problem.actions) for (const f of [...a.pre, ...a.add, ...a.del]) all.add(f);
    return [...all].filter((f) => problem.actions.some((a) => a.add.includes(f) || a.del.includes(f))).sort();
  }, [problem]);
  const byPred = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const f of facts) {
      const p = f.slice(0, f.indexOf("("));
      (m.get(p) ?? m.set(p, []).get(p)!).push(f);
    }
    return [...m.entries()];
  }, [facts]);
  const firstGoal = useMemo(() => goalPatterns(problem)[0], [problem]);
  const [picked, setPicked] = useState<string[]>([]);
  const [prediction, setPrediction] = useState<"" | "never" | "sometimes">("");
  const [res, setRes] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<{ facts: number; hInit: number; states: number; expanded: number }[]>([]);
  const running = jobs.busy === "pattern";
  const key = JSON.stringify({ cfg, picked });
  const shown = res && res.key === key ? res : null;
  const set = (patch: Partial<SchemaConfig>) => {
    setCfg((c) => ({ ...c, ...patch }));
    setPicked([]);
    setHistory([]);
  };
  const toggle = (f: string) => setPicked((ps) => (ps.includes(f) ? ps.filter((x) => x !== f) : [...ps, f].sort()));
  const togglePred = (fs: string[]) => setPicked((ps) => (fs.every((f) => ps.includes(f)) ? ps.filter((x) => !fs.includes(x)) : [...new Set([...ps, ...fs])].sort()));

  const build = () => {
    setError(null);
    const k = key;
    const n = picked.length;
    jobs.run({ kind: "pattern", cfg, facts: picked }).then(
      (r) => {
        if (r.kind !== "pattern") return;
        setRes({ r: r.result, key: k, ms: r.ms });
        setHistory((h) => [...h, { facts: n, hInit: r.result.hInit, states: r.result.states, expanded: r.result.astar.expanded }].slice(-8));
      },
      (e: Error) => {
        if (e.message !== CANCELLED) setError(e.message);
      },
    );
  };

  const fmt = (d: number) => (Number.isFinite(d) ? String(d) : "∞");

  return (
    <Panel title={t("Pattern designer · build an abstraction by hand", "模式设计器 · 亲手构造一个抽象")}>
      <div className="space-y-3 text-[13px]" data-pattern-designer>
        <p className="max-w-3xl text-xs text-muted">
          {t(
            "Tick the facts to keep. Every other fact is forgotten: preconditions and effects on it vanish, so actions that needed it become free to apply. The abstract space is explored from the start, every abstract state's distance to the abstract goal is stored, and A* uses that table as its heuristic. Facts that no action changes are left out of the list: they never move, so keeping them changes nothing.",
            "勾选要保留的事实。其他事实都被遗忘：针对它们的前提条件和效果消失，因此需要它们的动作变得可以自由执行。从初始状态出发探索抽象空间，存下每个抽象状态到抽象目标的距离，A* 把这张表用作启发式。没有任何动作会改变的事实不在列表中：它们从不变化，保留它们不会改变任何东西。",
          )}
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
            {t("Domain", "领域")}
            <select className={selectClass} value={cfg.domain} onChange={(e) => set({ domain: e.target.value as SchemaConfig["domain"] })} aria-label={t("Designer domain", "设计器领域")}>
              <option value="gripper">{t("Two-handed robot", "双手机器人")}</option>
              <option value="blocks">{t("Blocks World", "积木世界")}</option>
              <option value="road">{t("Road delivery", "道路配送")}</option>
            </select>
          </label>
          {cfg.domain === "blocks" && <div className="w-32"><Slider label={t("blocks (designer)", "积木数（设计器）")} value={cfg.blocks} min={3} max={4} onChange={(v) => set({ blocks: v })} /></div>}
          {cfg.domain === "gripper" && <div className="w-32"><Slider label={t("balls (designer)", "球数（设计器）")} value={cfg.balls} min={2} max={4} onChange={(v) => set({ balls: v })} /></div>}
          {cfg.domain === "road" && (
            <>
              <div className="w-32"><Slider label={t("locations (designer)", "地点（设计器）")} value={cfg.locations} min={4} max={6} onChange={(v) => set({ locations: v })} /></div>
              <div className="w-32"><Slider label={t("packages (designer)", "包裹（设计器）")} value={cfg.packages} min={1} max={2} onChange={(v) => set({ packages: v })} /></div>
            </>
          )}
          <button className={buttonClass} onClick={() => setPicked(firstGoal ? [...firstGoal.facts].filter((f) => facts.includes(f)).sort() : [])}>
            {t("Start from the first goal's pattern", "从第一个目标的模式开始")}
          </button>
          <button className={buttonClass} onClick={() => setPicked([])}>
            {t("Clear", "清空")}
          </button>
        </div>
        <p className="font-mono text-[11px] text-muted">
          {t(`Goal: ${problem.goal.join(", ")}`, `目标：${problem.goal.join(", ")}`)}
        </p>
        <div className="grid gap-2 md:grid-cols-2" role="group" aria-label={t("Facts in the pattern", "模式中的事实")}>
          {byPred.map(([pred, fs]) => (
            <fieldset key={pred} className="border border-line p-2">
              <legend className="px-1 font-mono text-[11px]">
                <button className="underline decoration-dotted" onClick={() => togglePred(fs)}>
                  {pred} ({fs.filter((f) => picked.includes(f)).length}/{fs.length})
                </button>
              </legend>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5">
                {fs.map((f) => (
                  <label key={f} className="flex items-center gap-1 font-mono text-[11px]">
                    <input type="checkbox" checked={picked.includes(f)} onChange={() => toggle(f)} />
                    {f}
                    {problem.goal.includes(f) ? <span className="text-accent"> ★</span> : null}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        <div className="border border-line bg-surface/70 p-3">
          <div className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</div>
          <label className="mt-1 flex flex-wrap items-center gap-2">
            <span>{t("Can ticking one more fact ever lower the pattern's value at the start?", "多勾选一个事实，会不会让模式在初始状态的值变小？")}</span>
            <select className={selectClass} value={prediction} onChange={(e) => setPrediction(e.target.value as typeof prediction)} aria-label={t("Pattern prediction", "模式预测")}>
              <option value="">{t("— choose —", "— 选择 —")}</option>
              <option value="never">{t("Never: it can only stay or rise", "不会：只会不变或变大")}</option>
              <option value="sometimes">{t("Sometimes it falls", "有时会变小")}</option>
            </select>
          </label>
          {prediction && (
            <p className={`mt-1 text-xs ${prediction === "never" ? "text-solution" : "text-warn"}`} data-pattern-prediction>
              {t(
                "It never falls. Keeping more facts is a finer abstraction: every abstract plan of the larger pattern projects onto an abstract plan of the smaller one with the same cost, so the larger pattern's distances are at least as large. Try it: add facts one at a time and watch the history below.",
                "不会变小。保留更多事实是更细的抽象：较大模式的每个抽象规划投影到较小模式上都是代价相同的抽象规划，所以较大模式的距离至少一样大。试试看：一次添加一个事实，观察下方的历史。",
              )}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className={buttonClass} onClick={build} disabled={running || !picked.length}>
            {running ? t("Building…", "构建中…") : t(`▶ Build the table and run A* (${picked.length} facts)`, `▶ 构建表格并运行 A*（${picked.length} 个事实）`)}
          </button>
          {running && (
            <button className={buttonClass} onClick={jobs.cancel}>
              {t("■ Stop", "■ 停止")}
            </button>
          )}
          {shown && (
            <button
              className={buttonClass}
              onClick={() =>
                lab.save(
                  `Planning · hand-picked pattern · ${domain.name}`,
                  { ...cfg, experiment: "pattern-designer", facts: picked },
                  `${picked.length} facts, ${shown.r.states} abstract states, h(start) = ${shown.r.hInit}; A* with it expanded ${shown.r.astar.expanded}, with h_max ${shown.r.hmax.expanded}, uniform-cost search ${shown.r.ucs.expanded}.`,
                  shown.r.histogram.map((h) => ({ distance: Number.isFinite(h.distance) ? h.distance : "∞", states: h.count })),
                )
              }
            >
              {t("Save to notebook", "保存到笔记本")}
            </button>
          )}
        </div>
        {error && <p className="text-err">{error}</p>}
        {shown && (
          <div className="space-y-2" data-pattern-result>
            {shown.r.dropped ? (
              <p className="text-warn">{t(`The abstract space passed ${shown.r.states.toLocaleString()} states, so the table was not built. Keep fewer facts.`, `抽象空间超过 ${shown.r.states.toLocaleString()} 个状态，因此没有建表。请保留更少的事实。`)}</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Metric label={t("abstract states", "抽象状态")} value={shown.r.states.toLocaleString()} />
                <Metric label={t("h(start)", "h（初始）")} value={shown.r.hInit} tone="accent" />
                <Metric label={t("h* (cheapest)", "h*（最便宜）")} value={shown.r.ucs.cost ?? "—"} />
                <Metric label={t("A* with this pattern", "A*（此模式）")} value={t(`${shown.r.astar.expanded} expanded`, `扩展 ${shown.r.astar.expanded}`)} tone="accent" />
                <Metric label={t("A* with h_max", "A*（h_max）")} value={t(`${shown.r.hmax.expanded} expanded`, `扩展 ${shown.r.hmax.expanded}`)} />
                <Metric label={t("uniform-cost search", "一致代价搜索")} value={t(`${shown.r.ucs.expanded} expanded`, `扩展 ${shown.r.ucs.expanded}`)} />
              </div>
            )}
            {!shown.r.dropped && (
              <div className="overflow-x-auto">
                <table className="border-collapse font-mono text-[11.5px]" aria-label={t("Abstract states by distance to the abstract goal", "按到抽象目标距离划分的抽象状态")}>
                  <tbody>
                    <tr>
                      <th className="pr-3 text-left font-normal text-muted">{t("distance", "距离")}</th>
                      {shown.r.histogram.map((h) => (
                        <td key={h.distance} className="px-2 text-right">
                          {fmt(h.distance)}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <th className="pr-3 text-left font-normal text-muted">{t("abstract states", "抽象状态")}</th>
                      {shown.r.histogram.map((h) => (
                        <td key={h.distance} className="px-2 text-right">
                          {h.count}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
        {history.length > 1 && (
          <div className="overflow-x-auto" data-pattern-history>
            <table className="border-collapse font-mono text-[11.5px]" aria-label={t("Patterns tried", "尝试过的模式")}>
              <thead>
                <tr className="text-left text-muted">
                  <th className="pr-3 font-normal">{t("facts", "事实")}</th>
                  <th className="pr-3 font-normal">{t("abstract states", "抽象状态")}</th>
                  <th className="pr-3 font-normal">h(start)</th>
                  <th className="font-normal">{t("A* expanded", "A* 扩展")}</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h, i) => (
                  <tr key={i}>
                    <td className="pr-3">{h.facts}</td>
                    <td className="pr-3">{h.states}</td>
                    <td className="pr-3">{h.hInit}</td>
                    <td>{h.expanded}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Panel>
  );
}
