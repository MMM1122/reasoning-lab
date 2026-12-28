"use client";
import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { usePlayer } from "@/hooks/usePlayer";
import { useT } from "@/hooks/useT";
import { explainIn } from "@/lib/i18n/explain";
import { useLab } from "@/hooks/useLab";
import {
  minConflicts,
  MINCONFLICTS_PSEUDOCODE,
  AC3_PSEUDOCODE,
  BACKTRACK_PSEUDOCODE,
  australia,
  countSolutions,
  courseScheduling,
  nQueens,
  runAC3,
  searchSpaceSize,
  solveCSP,
  violations,
  type CSP,
  type CSPState,
  type Constraint,
} from "@/lib/algorithms/csp";
import { SimControls, buttonClass, btnActive, selectClass } from "@/components/simulation/Controls";
import { Pseudocode } from "@/components/simulation/Pseudocode";
import { Explanation, Metric, Panel, Slider, Toggle } from "@/components/simulation/StatePanel";
import { useEasterEggs } from "@/store/eastereggs";
import { takeReopen } from "@/store/notebook";
import { readPresetParam } from "@/lib/learning/presetParam";
import { toCSV } from "@/lib/statistics/stats";
import { download } from "@/lib/persistence/download";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";

type ProblemKind = "australia" | "queens" | "schedule";
type View = "backtrack" | "ac3" | "resources" | "local";

interface Cfg {
  problem: ProblemKind;
  colors: number;
  n: number;
  slots: number;
  disabled: string[];
  contradiction: boolean;
  fc: boolean;
  mrv: boolean;
  degree: boolean;
  lcv: boolean;
  ac3First: boolean;
}

const COLOR_NAMES = ["red", "green", "blue", "yellow"];
const COLOR_FILL: Record<string, string> = { red: "#c9776b", green: "#7fb48f", blue: "#7fa7d9", yellow: "#d8bd6a" };
const AUS_POS: Record<string, [number, number]> = { WA: [16, 42], NT: [40, 20], SA: [45, 52], Q: [70, 24], NSW: [76, 54], V: [64, 76], T: [72, 94] };

export function buildCSP(c: Cfg): CSP {
  let csp: CSP;
  if (c.problem === "australia") csp = australia(COLOR_NAMES.slice(0, c.colors));
  else if (c.problem === "queens") csp = nQueens(c.n);
  else csp = courseScheduling(c.slots);
  if (c.contradiction && c.problem === "schedule")
    csp = { ...csp, constraints: [...csp.constraints, { id: "ML-AI-lt", scope: ["ML", "AI"], relation: { kind: "lt" }, label: "ML before AI (contradicts AI before ML)", active: true }] };
  return { ...csp, constraints: csp.constraints.map((k) => ({ ...k, active: !c.disabled.includes(k.id) })) };
}

const INITIAL: Cfg = { problem: "australia", colors: 3, n: 6, slots: 4, disabled: [], contradiction: false, fc: true, mrv: true, degree: true, lcv: false, ac3First: false };

function AustraliaView({ csp, assignment, highlight, arc }: { csp: CSP; assignment: Record<string, string>; highlight?: string | null; arc?: [string, string] | null }) {
  return (
    <svg viewBox="0 0 100 104" className="w-full max-w-sm border border-line bg-bg/60" role="img" aria-label="Australia constraint graph">
      {csp.constraints.map((c) => {
        const [a, b] = c.scope;
        const pa = AUS_POS[a],
          pb = AUS_POS[b];
        const isArc = arc && ((arc[0] === a && arc[1] === b) || (arc[0] === b && arc[1] === a));
        const violated = a in assignment && b in assignment && assignment[a] === assignment[b] && c.active;
        return (
          <line key={c.id} x1={pa[0]} y1={pa[1]} x2={pb[0]} y2={pb[1]} stroke={isArc ? "var(--current)" : violated ? "var(--error)" : c.active ? "var(--border)" : "transparent"} strokeWidth={isArc ? 1.4 : 0.7} strokeDasharray={c.active ? undefined : "1 1"} />
        );
      })}
      {csp.constraints
        .filter((c) => !c.active)
        .map((c) => {
          const pa = AUS_POS[c.scope[0]],
            pb = AUS_POS[c.scope[1]];
          return <line key={c.id + "off"} x1={pa[0]} y1={pa[1]} x2={pb[0]} y2={pb[1]} stroke="var(--muted)" strokeWidth={0.4} strokeDasharray="1 1.5" opacity={0.5} />;
        })}
      {csp.variables.map((v) => {
        const [x, y] = AUS_POS[v];
        const col = assignment[v];
        return (
          <g key={v}>
            <circle cx={x} cy={y} r={7} fill={col ? COLOR_FILL[col] : "var(--surface)"} stroke={highlight === v ? "var(--current)" : arc && arc[0] === v ? "var(--current)" : "var(--accent-2)"} strokeWidth={highlight === v ? 1.6 : 0.6} />
            <text x={x} y={y + 1.4} fontSize={4} textAnchor="middle" fill={col ? "#101713" : "var(--text)"} fontFamily="var(--font-mono)" fontWeight={600}>
              {v}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function QueensView({ n, assignment, domains, highlight }: { n: number; assignment: Record<string, string>; domains: Record<string, string[]>; highlight?: string | null }) {
  const S = 10;
  return (
    <svg viewBox={`0 0 ${n * S} ${n * S}`} className="w-full max-w-sm border border-line" role="img" aria-label="N-Queens board">
      {Array.from({ length: n }, (_, c) =>
        Array.from({ length: n }, (_, r) => {
          const v = `Q${c + 1}`;
          const row = String(r + 1);
          const queen = assignment[v] === row;
          const legal = domains[v]?.includes(row);
          return (
            <g key={`${r}-${c}`}>
              <rect x={c * S} y={r * S} width={S} height={S} fill={(r + c) % 2 ? "var(--surface-2)" : "var(--surface)"} />
              {!queen && !(v in assignment) && !legal && <rect x={c * S + 3.5} y={r * S + 3.5} width={3} height={3} fill="var(--error)" opacity={0.55} />}
              {queen && (
                <text x={c * S + S / 2} y={r * S + S * 0.72} fontSize={7} textAnchor="middle" fill={highlight === v ? "var(--current)" : "var(--accent)"}>
                  ♛
                </text>
              )}
            </g>
          );
        }),
      )}
    </svg>
  );
}

function ScheduleView({ csp, assignment, slots, highlight }: { csp: CSP; assignment: Record<string, string>; slots: number; highlight?: string | null }) {
  const bad = new Set(violations(csp, assignment).flatMap((c) => c.scope));
  return (
    <table className="w-full max-w-lg border border-line font-mono text-xs">
      <thead>
        <tr className="bg-surface text-muted">
          <th className="px-2 py-1 text-left font-normal">course</th>
          {Array.from({ length: slots }, (_, i) => (
            <th key={i} className="px-2 py-1 font-normal">
              slot {i + 1}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {csp.variables.map((v) => (
          <tr key={v} className={`border-t border-line ${highlight === v ? "bg-[var(--current)]/10" : ""}`}>
            <td className="px-2 py-1">{v}</td>
            {Array.from({ length: slots }, (_, i) => (
              <td key={i} className="px-2 py-1 text-center">
                {assignment[v] === String(i + 1) ? <span className={bad.has(v) ? "text-err" : "text-accent"}>■</span> : <span className="text-unvisited">·</span>}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function DomainTable({ csp, state }: { csp: CSP; state: { domains: Record<string, string[]>; assignment?: Record<string, string>; pruned?: { variable: string; value: string }[]; removed?: string[]; arc?: [string, string] | null } }) {
  const all = (v: string) => csp.domains[v];
  return (
    <table className="w-full font-mono text-[11.5px]">
      <tbody>
        {csp.variables.map((v) => (
          <tr key={v} className="border-t border-line/60">
            <td className="w-14 py-1 pr-2 text-muted">{v}</td>
            <td className="py-1">
              {all(v).map((val) => {
                const live = state.domains[v]?.includes(val);
                const justPruned = state.pruned?.some((p) => p.variable === v && p.value === val) || (state.arc?.[0] === v && state.removed?.includes(val));
                const assigned = state.assignment?.[v] === val;
                return (
                  <span
                    key={val}
                    className={`mr-1.5 inline-block ${assigned ? "font-bold text-accent" : justPruned ? "text-err line-through" : live ? "text-fg" : "text-muted line-through opacity-80"}`}
                  >
                    {val}
                  </span>
                );
              })}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function CSPLab() {
  const { t, lang } = useT();
  const lab = useLab("constraints");
  const trigger = useEasterEggs((s) => s.trigger);
  const [cfg, setCfg] = useState<Cfg>(INITIAL);
  const [view, setView] = useState<View>("backtrack");
  const set = (p: Partial<Cfg>) => setCfg((c) => ({ ...c, ...p }));
  useEffect(() => {
    const re = takeReopen<Cfg>("constraints");
    if (re) setCfg({ ...INITIAL, ...re });
    else {
      const id = readPresetParam(["australia", "queens", "schedule"]);
      if (id) setCfg({ ...INITIAL, problem: id as ProblemKind });
    }
  }, []);

  const csp = useMemo(() => buildCSP(cfg), [cfg]);
  const bt = useMemo(() => solveCSP(csp, { forwardChecking: cfg.fc, mrv: cfg.mrv, degree: cfg.degree, lcv: cfg.lcv, ac3First: cfg.ac3First, maxFrames: 3000 }), [csp, cfg.fc, cfg.mrv, cfg.degree, cfg.lcv, cfg.ac3First]);
  const plain = useMemo(() => solveCSP(csp, { forwardChecking: false, mrv: false, degree: false, lcv: false, ac3First: false, recordFrames: false }), [csp]);
  const ac3 = useMemo(() => runAC3(csp), [csp]);
  const frames = view === "ac3" ? ac3 : bt.frames;
  const player = usePlayer(frames.length, { initialSpeed: 4, resetKey: view });
  const idx = Math.min(player.index, frames.length - 1);

  // Constraint paradox: a constraint toggled on that drastically reduces plain backtracking effort
  const [prevEffort, setPrevEffort] = useState<{ key: string; assignments: number } | null>(null);
  useEffect(() => {
    const key = cfg.disabled.join(",");
    if (prevEffort && prevEffort.key !== key && plain.solution && plain.assignments < prevEffort.assignments * 0.5) trigger("constraint-paradox");
    setPrevEffort({ key, assignments: plain.assignments });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plain]);

  const toggleConstraint = (c: Constraint) => set({ disabled: c.active ? [...cfg.disabled, c.id] : cfg.disabled.filter((x) => x !== c.id) });

  const resources = useMemo(() => {
    if (view !== "resources") return [];
    const base = buildCSP({ ...cfg, disabled: [] });
    const rows: { k: number; label: string; space: number; solutions: number; capped: boolean; enumerationNodes: number; plainAssignments: number; fcAssignments: number }[] = [];
    for (let k = 0; k <= base.constraints.length; k++) {
      const sub: CSP = { ...base, constraints: base.constraints.map((c, i) => ({ ...c, active: i < k })) };
      const cnt = countSolutions(sub, 50000);
      const p = solveCSP(sub, { forwardChecking: false, mrv: false, degree: false, lcv: false, ac3First: false, recordFrames: false, maxAssignments: 50000 });
      const f = solveCSP(sub, { forwardChecking: true, mrv: true, degree: true, lcv: false, ac3First: false, recordFrames: false, maxAssignments: 50000 });
      rows.push({ k, label: k === 0 ? "none" : base.constraints[k - 1].label, space: searchSpaceSize(sub), solutions: cnt.count, capped: cnt.capped, enumerationNodes: cnt.nodes, plainAssignments: p.assignments, fcAssignments: f.assignments });
    }
    return rows;
  }, [view, cfg]);

  const frame = frames[idx];
  const btState = view !== "ac3" ? (frame.state as CSPState) : null;
  const acState = view === "ac3" ? (frame.state as (typeof ac3)[number]["state"]) : null;
  const assignment = btState?.assignment ?? {};
  const highlight = btState?.variable ?? acState?.arc?.[0] ?? null;

  const exportCSV = () => {
    const rows =
      view === "resources"
        ? resources.map((r) => ({ ...r }))
        : [
            { solver: `FC=${cfg.fc} MRV=${cfg.mrv} degree=${cfg.degree} LCV=${cfg.lcv} AC3=${cfg.ac3First}`, solved: !!bt.solution, assignments: bt.assignments, backtracks: bt.backtracks, checks: bt.checks },
            { solver: "plain backtracking", solved: !!plain.solution, assignments: plain.assignments, backtracks: plain.backtracks, checks: plain.checks },
          ];
    download(`csp-${cfg.problem}-${view}.csv`, toCSV(rows), "text/csv");
    lab.completeExperiment("export");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 border border-line bg-surface/50 p-3">
        <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
          {t("problem", "问题")}
          <select className={selectClass} value={cfg.problem} onChange={(e) => set({ problem: e.target.value as ProblemKind, disabled: [], contradiction: false })}>
            <option value="australia">{t("Australia map colouring", "澳大利亚地图着色")}</option>
            <option value="queens">N-Queens</option>
            <option value="schedule">{t("Course scheduling (synthetic)", "课程排课（合成数据）")}</option>
          </select>
        </label>
        {cfg.problem === "australia" && <div className="w-40"><Slider label={t("colours", "颜色数")} value={cfg.colors} min={2} max={4} onChange={(v) => set({ colors: v })} /></div>}
        {cfg.problem === "queens" && <div className="w-40"><Slider label="N" value={cfg.n} min={4} max={10} onChange={(v) => set({ n: v, disabled: [] })} /></div>}
        {cfg.problem === "schedule" && (
          <>
            <div className="w-40"><Slider label={t("time slots", "时间段")} value={cfg.slots} min={2} max={5} onChange={(v) => set({ slots: v })} /></div>
            <Toggle label={t("add contradictory constraint (ML before AI)", "添加矛盾约束（ML 先于 AI）")} checked={cfg.contradiction} onChange={(v) => set({ contradiction: v })} />
          </>
        )}
        <div className="flex flex-wrap gap-3">
          <Toggle label={t("forward checking", "前向检查")} checked={cfg.fc} onChange={(v) => set({ fc: v })} />
          <Toggle label="MRV" checked={cfg.mrv} onChange={(v) => set({ mrv: v })} />
          <Toggle label={t("degree", "度启发式")} checked={cfg.degree} onChange={(v) => set({ degree: v })} />
          <Toggle label="LCV" checked={cfg.lcv} onChange={(v) => set({ lcv: v })} />
          <Toggle label={t("AC-3 before search", "搜索前 AC-3")} checked={cfg.ac3First} onChange={(v) => set({ ac3First: v })} />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button className={view === "backtrack" ? btnActive : buttonClass} onClick={() => setView("backtrack")}>
          {t("Backtracking explorer", "回溯探索器")}
        </button>
        <button className={view === "ac3" ? btnActive : buttonClass} onClick={() => setView("ac3")}>
          {t("AC-3 explorer", "AC-3 探索器")}
        </button>
        <button className={view === "local" ? btnActive : buttonClass} onClick={() => setView("local")}>
          {t("Local search: min-conflicts", "局部搜索：最小冲突 (min-conflicts)")}
        </button>
        <button className={view === "resources" ? btnActive : buttonClass} onClick={() => setView("resources")}>
          {t("Experiment: constraints as computational resources", "实验：约束作为计算资源")}
        </button>
      </div>

      {view === "local" && <LocalSearchView csp={csp} cfg={cfg} />}
      {view !== "resources" && view !== "local" && (
        <>
          <SimControls
            player={player}
            onSave={() =>
              lab.save(
                `${cfg.problem} ${view}`,
                cfg,
                view === "ac3"
                  ? `AC-3: ${ac3[ac3.length - 1].state.status}, ${ac3[ac3.length - 1].state.revisions} revisions`
                  : `${bt.solution ? "solved" : "unsatisfiable"}; assignments ${bt.assignments}, backtracks ${bt.backtracks}, checks ${bt.checks} (plain backtracking: ${plain.assignments} assignments)`,
              )
            }
            onExport={exportCSV}
          />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="space-y-3">
              {cfg.problem === "australia" && <AustraliaView csp={csp} assignment={assignment} highlight={highlight} arc={acState?.arc} />}
              {cfg.problem === "queens" && <QueensView n={cfg.n} assignment={assignment} domains={(btState ?? acState)!.domains} highlight={highlight} />}
              {cfg.problem === "schedule" && <ScheduleView csp={csp} assignment={assignment} slots={cfg.slots} highlight={highlight} />}
              <Explanation text={frame.explanation} />
              <div className="flex flex-wrap gap-2">
                {view === "backtrack" ? (
                  <>
                    <Metric label={t("assignments", "赋值次数")} value={btState!.assignments} />
                    <Metric label={t("backtracks", "回溯次数")} value={btState!.backtracks} tone={btState!.backtracks ? "warn" : undefined} />
                    <Metric label={t("checks", "约束检查")} value={btState!.checks} />
                    <Metric label={t("depth", "深度")} value={btState!.depth} />
                    <Metric label={t("plain BT total", "朴素回溯总计")} value={`${plain.assignments} ${t("assign.", "次")}`} />
                    <Metric label={t("result", "结果")} value={bt.solution ? t("solved", "已解") : bt.truncated ? t("budget", "预算") : t("no solution", "无解")} tone={bt.solution ? "accent" : "err"} />
                  </>
                ) : (
                  <>
                    <Metric label={t("queue", "队列")} value={acState!.queue.length} />
                    <Metric label={t("revisions", "修订次数")} value={acState!.revisions} />
                    <Metric label={t("checks", "检查次数")} value={acState!.checks} />
                    <Metric label={t("status", "状态")} value={acState!.status} tone={acState!.status === "wipeout" ? "err" : acState!.status === "consistent" ? "accent" : undefined} />
                  </>
                )}
              </div>
            </div>
            <div className="space-y-3">
              <Pseudocode lines={view === "ac3" ? AC3_PSEUDOCODE : BACKTRACK_PSEUDOCODE} active={frame.activeLine} title={view === "ac3" ? "AC-3" : t("Backtracking search", "回溯搜索")} />
              <Panel title={t("Variables & current domains (struck = pruned, red = removed this step)", "变量与当前域（删除线=已剪枝，红色=本步移除）")}>
                <DomainTable csp={csp} state={view === "ac3" ? { domains: acState!.domains, removed: acState!.removed, arc: acState!.arc } : { domains: btState!.domains, assignment, pruned: btState!.pruned }} />
              </Panel>
              {view === "ac3" ? (
                <Panel title={t("Arc queue (front first)", "弧队列（队首在前）")}>
                  <div className="max-h-32 overflow-y-auto font-mono text-[11.5px]">
                    {acState!.arc && <span className="mr-2 text-warn">[{acState!.arc.join("→")}]</span>}
                    {acState!.queue.map(([a, b], i) => (
                      <span key={i} className="mr-2 text-fg/80">
                        {a}→{b}
                      </span>
                    ))}
                    {!acState!.queue.length && !acState!.arc && "∅"}
                  </div>
                </Panel>
              ) : (
                <Panel title={t("Backtracking history (latest last)", "回溯历史（最新在后）")}>
                  <ol className="max-h-40 space-y-0.5 overflow-y-auto font-mono text-[11px]">
                    {btState!.log.map((l, i) => (
                      <li key={i} className={l.startsWith("Backtrack") ? "text-warn" : l.includes("violates") || l.includes("empty") ? "text-err" : "text-fg/80"}>
                        {explainIn(lang, l)}
                      </li>
                    ))}
                  </ol>
                </Panel>
              )}
            </div>
          </div>
        </>
      )}

      {view === "resources" && (
        <div className="space-y-3">
          <p className="text-sm text-fg/85">
            {t(
              "Constraints are added one at a time (in the order listed below). Watch the raw space stay fixed while the feasible set shrinks, and see how much work it takes to enumerate every solution versus to find the first one.",
              "按下方列表顺序逐个添加约束。观察原始空间保持不变而可行集缩小，并比较枚举全部解与找到第一个解所需的工作量。",
            )}
          </p>
          <div className="h-72 border border-line bg-surface/50 p-2">
            <ResponsiveContainer>
              <LineChart data={resources.map((r) => ({ ...r, solutions: Math.max(r.solutions, 0.5), enumerationNodes: r.enumerationNodes }))} title={t("Feasible solutions and enumeration nodes", "可行解与枚举节点")} desc={t("Feasible solutions (log scale) and the nodes needed to enumerate them all, for each number of active constraints." + CHART_KEYS.en, "对每个启用约束数，可行解数（对数刻度）及枚举全部所需节点。" + CHART_KEYS.zh)}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                <XAxis dataKey="k" stroke="var(--muted)" fontSize={11} label={{ value: t("constraints active", "已启用约束数"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
                <YAxis scale="log" domain={[0.5, "auto"]} allowDataOverflow stroke="var(--muted)" fontSize={11} />
                <Tooltip {...tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="solutions" name={t("feasible solutions (log)", "可行解数（对数）")} stroke="var(--accent)" dot={false} strokeWidth={2} />
                <Line type="monotone" dataKey="enumerationNodes" name={t("nodes to enumerate all", "枚举全部所需节点")} stroke="var(--frontier)" dot={false} strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="h-56 border border-line bg-surface/50 p-2">
            <ResponsiveContainer>
              <BarChart data={resources} title={t("Assignments to the first solution", "找到首解的赋值次数")} desc={t("Assignments plain backtracking and forward checking with MRV need, for each number of active constraints." + CHART_KEYS.en, "对每个启用约束数，朴素回溯与使用 MRV 的前向检查所需的赋值次数。" + CHART_KEYS.zh)}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                <XAxis dataKey="k" stroke="var(--muted)" fontSize={11} />
                <YAxis stroke="var(--muted)" fontSize={11} />
                <Tooltip {...tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="plainAssignments" name={t("assignments to first solution (plain)", "找到首解的赋值次数（朴素）")} fill="var(--muted)" />
                <Bar dataKey="fcAssignments" name={t("… with FC + MRV", "……使用 FC + MRV")} fill="var(--accent-2)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border border-line font-mono text-[11.5px]">
              <thead className="bg-surface text-muted">
                <tr>
                  <th className="px-2 py-1 text-left font-normal">#</th>
                  <th className="px-2 py-1 text-left font-normal">{t("constraint added", "新增约束")}</th>
                  <th className="px-2 py-1 text-right font-normal">{t("search space", "搜索空间")}</th>
                  <th className="px-2 py-1 text-right font-normal">{t("solutions", "解数")}</th>
                  <th className="px-2 py-1 text-right font-normal">{t("enumeration nodes", "枚举节点")}</th>
                  <th className="px-2 py-1 text-right font-normal">{t("plain → first", "朴素→首解")}</th>
                  <th className="px-2 py-1 text-right font-normal">{t("FC+MRV → first", "FC+MRV→首解")}</th>
                </tr>
              </thead>
              <tbody>
                {resources.map((r) => (
                  <tr key={r.k} className={`border-t border-line ${r.solutions === 0 ? "text-err" : ""}`}>
                    <td className="px-2 py-1">{r.k}</td>
                    <td className="px-2 py-1">{r.label}</td>
                    <td className="px-2 py-1 text-right">{r.space.toLocaleString()}</td>
                    <td className="px-2 py-1 text-right">{r.capped ? "≥ " : ""}{r.solutions.toLocaleString()}</td>
                    <td className="px-2 py-1 text-right">{r.enumerationNodes.toLocaleString()}</td>
                    <td className="px-2 py-1 text-right">{r.plainAssignments}</td>
                    <td className="px-2 py-1 text-right">{r.fcAssignments}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex gap-2">
            <button className={buttonClass} onClick={exportCSV}>
              ⤓ {t("Export CSV", "导出 CSV")}
            </button>
            <button className={buttonClass} onClick={() => lab.save(`constraints as resources: ${cfg.problem}`, cfg, `final: ${resources.at(-1)?.solutions} solutions`, resources)}>
              ✎ {t("Save to notebook", "保存到笔记本")}
            </button>
          </div>
        </div>
      )}

      <Panel title={t("Constraints (toggle to deactivate / reactivate)", "约束（勾选以停用/启用）")}>
        <div className="grid grid-cols-1 max-h-48 gap-1 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
          {csp.constraints.map((c) => (
            <Toggle key={c.id} label={c.label} checked={c.active} onChange={() => toggleConstraint(c)} />
          ))}
        </div>
        <div className="mt-2 font-mono text-[11px] text-muted">
          {t("search space", "搜索空间")} = {searchSpaceSize(csp).toLocaleString()} · {t("active constraints", "启用约束")} = {csp.constraints.filter((c) => c.active).length}/{csp.constraints.length}
        </div>
      </Panel>
    </div>
  );
}

function LocalSearchView({ csp, cfg }: { csp: CSP; cfg: Cfg }) {
  const { t } = useT();
  const lab = useLab("constraints");
  const [seed, setSeed] = useState(1);
  const [walk, setWalk] = useState(0.1);
  const [maxSteps, setMaxSteps] = useState(500);
  const run = useMemo(() => minConflicts(csp, { maxSteps, seed, walk }), [csp, maxSteps, seed, walk]);
  const player = usePlayer(run.frames.length, { initialSpeed: 6, resetKey: `${seed}|${walk}|${maxSteps}|${JSON.stringify(cfg)}` });
  const f = run.frames[Math.min(player.index, run.frames.length - 1)];
  const st = f.state;
  const curve = run.frames.map((x) => ({ step: x.step, violated: x.state.violated }));
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Slider label={t("random seed", "随机种子")} value={seed} min={1} max={100} onChange={setSeed} />
        <Slider label={t("random-walk probability", "随机游走概率")} value={walk} min={0} max={0.5} step={0.05} onChange={setWalk} format={(v) => v.toFixed(2)} />
        <Slider label={t("max steps", "最大步数")} value={maxSteps} min={50} max={3000} step={50} onChange={setMaxSteps} />
      </div>
      <SimControls player={player} onRandomize={() => setSeed((s) => (s % 100) + 1)} onSave={() => lab.save(`${cfg.problem} min-conflicts`, cfg, `${run.solution ? `solved in ${run.steps} steps` : `no solution within ${maxSteps} steps`} (seed ${seed}, walk ${walk})`, curve)} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-3">
          {cfg.problem === "australia" && <AustraliaView csp={csp} assignment={st.assignment} highlight={st.variable} />}
          {cfg.problem === "queens" && <QueensView n={cfg.n} assignment={st.assignment} domains={csp.domains} highlight={st.variable} />}
          {cfg.problem === "schedule" && <ScheduleView csp={csp} assignment={st.assignment} slots={cfg.slots} highlight={st.variable} />}
          <Explanation text={f.explanation} />
          <div className="flex flex-wrap gap-2">
            <Metric label={t("violated constraints", "违反的约束")} value={st.violated} tone={st.violated ? "warn" : "accent"} />
            <Metric label={t("conflicted variables", "冲突变量")} value={st.conflicted.length} />
            <Metric label={t("result", "结果")} value={run.solution ? t(`solved in ${run.steps} steps`, `${run.steps} 步解出`) : t("not found", "未找到")} tone={run.solution ? "accent" : "err"} />
          </div>
        </div>
        <div className="space-y-3">
          <Pseudocode lines={MINCONFLICTS_PSEUDOCODE} active={f.activeLine} title="MIN-CONFLICTS" />
          {st.variable && st.valueConflicts && (
            <Panel title={t(`Conflicts for each value of ${st.variable}`, `${st.variable} 各取值的冲突数`)}>
              <div className="flex flex-wrap gap-1.5 font-mono text-[12px]">
                {Object.entries(st.valueConflicts).map(([v, n]) => (
                  <span key={v} className={`border px-1.5 py-0.5 ${v === st.chosen ? "border-accent text-accent" : "border-line"}`}>
                    {v}: {n}
                  </span>
                ))}
              </div>
            </Panel>
          )}
          <Panel title={t("Violated constraints over time", "违反约束数随时间变化")}>
            <div className="h-40">
              <ResponsiveContainer>
                <LineChart data={curve} title={t("Violated constraints over time", "违反约束数随时间变化")} desc={t("Constraints violated after each min-conflicts step." + CHART_KEYS.en, "每次最小冲突 (min-conflicts) 步骤后违反的约束数。" + CHART_KEYS.zh)}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                  <XAxis dataKey="step" stroke="var(--muted)" fontSize={10} />
                  <YAxis allowDecimals={false} stroke="var(--muted)" fontSize={10} />
                  <ReferenceLine x={f.step} stroke="var(--current)" />
                  <Line dataKey="violated" stroke="var(--accent)" dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>
      </div>
      <p className="text-[12.5px] text-muted">{t("Min-conflicts is incomplete: on N-Queens it is remarkably fast even for large N, but when the CSP has no solution (try 2 colours on the Australia map) it can only run out of steps. Unlike backtracking with AC-3, it can never prove unsatisfiability. Without random walk it can stall on plateaus where every move keeps the same number of conflicts.", "最小冲突是不完备的：在 N 皇后问题上即使 N 很大也非常快，但当 CSP 无解时（试试澳大利亚地图只用 2 种颜色）它只能耗尽步数。与带 AC-3 的回溯不同，它永远无法证明不可满足。没有随机游走时，它可能停滞在每步冲突数都不变的平台区。")}</p>
    </div>
  );
}
