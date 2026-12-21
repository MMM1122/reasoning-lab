"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BN_PRESETS } from "@/data/presets/bayes";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import {
  addEdge,
  dSeparated,
  enumerationAsk,
  fullJoint,
  parentConfigs,
  priorMarginals,
  posteriorMarginals,
  rejectionSampling,
  likelihoodWeighting,
  gibbsSampling,
  removeEdge,
  variableElimination,
  wouldCreateCycle,
  type BayesNet,
  type Factor,
} from "@/lib/algorithms/bayes";
import { buttonClass, btnActive, selectClass } from "@/components/simulation/Controls";
import { Metric, Panel, Slider } from "@/components/simulation/StatePanel";
import { useEasterEggs } from "@/store/eastereggs";
import { takeReopen } from "@/store/notebook";
import { readPresetParam } from "@/lib/learning/presetParam";
import { TeX } from "@/components/mathematics/TeX";
import { clamp, freeSpot, keyAction } from "@/components/visualization/keyboard";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";

const MAX_VARS = 8;
type Tool = "select" | "add" | "edge" | "delete" | "evidence";
type Method = "enumeration" | "ve" | "rejection" | "likelihood" | "gibbs";

interface Cfg {
  net: BayesNet;
  query: string;
  evidence: Record<string, boolean>;
}

const p3 = (x: number) => (Number.isFinite(x) ? x.toFixed(3) : "—");

function FactorTable({ f }: { f: Factor }) {
  const rows = f.vars.length ? parentConfigs(f.vars) : [{}];
  return (
    <div className="inline-block border border-line align-top">
      <div className="border-b border-line bg-surface px-2 py-0.5 font-mono text-[11px] text-accent">{f.name || "f"}</div>
      <table className="font-mono text-[10.5px]">
        <thead className="text-muted">
          <tr>
            {f.vars.map((v) => (
              <th key={v} className="px-1.5 font-normal">
                {v}
              </th>
            ))}
            <th className="px-1.5 font-normal">value</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((a, i) => (
            <tr key={i}>
              {f.vars.map((v) => (
                <td key={v} className="px-1.5 text-center">
                  {(a as Record<string, boolean>)[v] ? "T" : "F"}
                </td>
              ))}
              <td className="px-1.5 text-right">{f.values[i].toExponential(3)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function BayesLab() {
  const { t, tb } = useT();
  const lab = useLab("bayesian");
  const trigger = useEasterEggs((s) => s.trigger);
  const [presetId, setPresetId] = useState("burglary");
  const preset0 = BN_PRESETS[0];
  const [cfg, setCfg] = useState<Cfg>({ net: preset0.net, query: preset0.query, evidence: preset0.evidence });
  const [tool, setTool] = useState<Tool>("select");
  const [selected, setSelected] = useState<string | null>("Alarm");
  const [edgeFrom, setEdgeFrom] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [method, setMethod] = useState<Method>("enumeration");
  const [samples, setSamples] = useState(2000);
  const [seed, setSeed] = useState(1);
  const [drag, setDrag] = useState<string | null>(null);
  const [dsepZ, setDsepZ] = useState<string[]>([]);
  const [focused, setFocused] = useState<string | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const { net, query, evidence } = cfg;
  const set = (p: Partial<Cfg>) => setCfg((c) => ({ ...c, ...p }));

  useEffect(() => {
    const re = takeReopen<Cfg>("bayesian");
    if (re) {
      setCfg(re);
      setPresetId("");
    } else {
      const id = readPresetParam(BN_PRESETS.map((p) => p.id));
      if (id) {
        const p = BN_PRESETS.find((x) => x.id === id)!;
        setPresetId(id);
        setCfg({ net: p.net, query: p.query, evidence: p.evidence });
        setSelected(p.query);
      }
    }
  }, []);

  const loadPreset = (id: string) => {
    const p = BN_PRESETS.find((x) => x.id === id);
    if (!p) return;
    setPresetId(id);
    setCfg({ net: p.net, query: p.query, evidence: p.evidence });
    setSelected(p.query);
    setMessage(null);
  };

  const priors = useMemo(() => priorMarginals(net), [net]);
  const posts = useMemo(() => posteriorMarginals(net, evidence), [net, evidence]);
  const exact = useMemo(() => enumerationAsk(net, query, evidence), [net, query, evidence]);
  const ve = useMemo(() => variableElimination(net, query, evidence), [net, query, evidence]);
  const rs = useMemo(() => rejectionSampling(net, query, evidence, samples, seed), [net, query, evidence, samples, seed]);
  const lw = useMemo(() => (method === "likelihood" ? likelihoodWeighting(net, query, evidence, samples, seed) : null), [method, net, query, evidence, samples, seed]);
  const gibbs = useMemo(() => (method === "gibbs" ? gibbsSampling(net, query, evidence, samples, seed, 100) : null), [method, net, query, evidence, samples, seed]);
  const approx = method === "rejection" ? rs.estimate : method === "likelihood" ? lw?.estimate : method === "gibbs" ? gibbs?.estimate : undefined;
  const joint = useMemo(() => (net.nodes.length <= 6 ? fullJoint(net, evidence) : null), [net, evidence]);

  useEffect(() => {
    if (Object.keys(evidence).length && Math.abs(exact.posterior - priors[query]) > 0.5) trigger("bayesian-surprise");
  }, [exact.posterior, priors, query, evidence, trigger]);

  const sel = net.nodes.find((n) => n.id === selected) ?? null;
  const pos = (ev: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: ((ev.clientX - r.left) / r.width) * 100, y: ((ev.clientY - r.top) / r.height) * 64 };
  };

  const deleteNode = (id: string) => {
    if (net.nodes.length <= 1) return;
    let n2: BayesNet = net;
    for (const c of net.nodes) if (c.parents.includes(id)) n2 = removeEdge(n2, id, c.id);
    n2 = { nodes: n2.nodes.filter((n) => n.id !== id) };
    const ev = { ...evidence };
    delete ev[id];
    set({ net: n2, evidence: ev, query: query === id ? n2.nodes[0].id : query });
    setPresetId("");
  };

  const clickNode = (id: string) => {
    setMessage(null);
    if (tool === "edge") {
      if (!edgeFrom) return setEdgeFrom(id);
      if (edgeFrom !== id) {
        if (wouldCreateCycle(net, edgeFrom, id)) setMessage(t(`Rejected: ${edgeFrom} → ${id} would create a directed cycle. Bayesian networks must be acyclic.`, `已拒绝：${edgeFrom} → ${id} 会形成有向环。贝叶斯网络必须无环。`));
        else if (net.nodes.find((n) => n.id === id)!.parents.length >= 3) setMessage(t("Limit: at most 3 parents per variable in this editor (CPTs grow as 2^parents).", "限制：此编辑器中每个变量最多 3 个父节点（CPT 大小随 2^父节点数增长）。"));
        else {
          set({ net: addEdge(net, edgeFrom, id) });
          setPresetId("");
        }
      }
      setEdgeFrom(null);
    } else if (tool === "delete") {
      deleteNode(id);
    } else if (tool === "evidence") {
      const ev = { ...evidence };
      if (!(id in ev)) ev[id] = true;
      else if (ev[id]) ev[id] = false;
      else delete ev[id];
      set({ evidence: ev });
    } else setSelected(id);
  };

  const addVariable = (x: number, y: number) => {
    if (net.nodes.length >= MAX_VARS) return setMessage(t(`Exact inference here is limited to ${MAX_VARS} binary variables.`, `此处精确推断限于 ${MAX_VARS} 个二值变量。`));
    let k = 1;
    while (net.nodes.some((n) => n.id === `V${k}`)) k++;
    set({ net: { nodes: [...net.nodes, { id: `V${k}`, name: `V${k}`, parents: [], cpt: [0.5], x: Math.round(x), y: Math.round(y) }] } });
    setPresetId("");
  };
  const nodeKey = (ev: React.KeyboardEvent, id: string) => {
    const a = keyAction(ev.key, ev.shiftKey);
    if (!a || a.kind === "adjust") return;
    ev.preventDefault();
    if (a.kind === "activate") clickNode(id);
    else if (a.kind === "cancel") {
      setEdgeFrom(null);
      setMessage(null);
    } else if (a.kind === "move") set({ net: { nodes: net.nodes.map((n) => (n.id === id ? { ...n, x: clamp(n.x + a.dx, 8, 92), y: clamp(n.y + a.dy, 5, 59) } : n)) } });
    else if (a.kind === "delete") deleteNode(id);
  };

  const setCPT = (i: number, v: number) => {
    set({ net: { nodes: net.nodes.map((n) => (n.id === selected ? { ...n, cpt: n.cpt.map((x, k) => (k === i ? Math.max(0, Math.min(1, v)) : x)) } : n)) } });
    setPresetId("");
  };

  const queryEv = Object.entries(evidence)
    .map(([k, v]) => `${v ? "" : "\\neg "}\\text{${k}}`)
    .join(", ");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select className={selectClass} value={presetId} onChange={(e) => loadPreset(e.target.value)} aria-label={t("Scenario", "场景")}>
          <option value="">{t("— custom network —", "— 自定义网络 —")}</option>
          {BN_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {tb(p.title)}
            </option>
          ))}
        </select>
        <span className="mx-1 h-5 w-px bg-line" />
        {(
          [
            ["select", t("select / move", "选择/移动")],
            ["add", t("add variable", "添加变量")],
            ["edge", t("add edge", "添加边")],
            ["delete", t("delete", "删除")],
            ["evidence", t("set evidence (T/F/none)", "设置证据（真/假/无）")],
          ] as [Tool, string][]
        ).map(([k, l]) => (
          <button key={k} className={tool === k ? btnActive : buttonClass} onClick={() => setTool(k)}>
            {l}
          </button>
        ))}
        {tool === "add" && (
          <button
            className={buttonClass}
            onClick={() => {
              const p = freeSpot(net.nodes, 100, 64, 10);
              addVariable(p.x, p.y);
            }}
          >
            + {t("variable at a free spot", "在空位添加变量")}
          </button>
        )}
        <button className={buttonClass} onClick={() => set({ evidence: {} })}>
          {t("clear evidence", "清除证据")}
        </button>
      </div>
      {presetId && <p className="border-l-2 border-frontier pl-3 text-sm text-fg/85">{tb(BN_PRESETS.find((p) => p.id === presetId)!.lesson)}</p>}
      {message && <p className="border-l-2 border-err pl-3 font-mono text-xs text-err">{message}</p>}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div>
          <svg
            ref={svg}
            viewBox="0 0 100 64"
            className="w-full touch-none border border-line bg-bg/60"
            onPointerDown={(ev) => {
              if (ev.target !== svg.current || tool !== "add") return;
              const p = pos(ev);
              addVariable(p.x, p.y);
            }}
            onPointerMove={(ev) => {
              if (!drag) return;
              const p = pos(ev);
              set({ net: { nodes: net.nodes.map((n) => (n.id === drag ? { ...n, x: Math.max(8, Math.min(92, p.x)), y: Math.max(5, Math.min(59, p.y)) } : n)) } });
            }}
            onPointerUp={() => setDrag(null)}
            onPointerLeave={() => setDrag(null)}
            role="group"
            aria-label="Bayesian network editor. Tab to a variable or edge. Enter applies the current tool, arrow keys move a variable (Shift for larger steps), Delete removes, Escape cancels an edge in progress."
          >
            <defs>
              <marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                <path d="M0,0 L10,5 L0,10 z" fill="var(--accent-2)" />
              </marker>
            </defs>
            {net.nodes.flatMap((c) =>
              c.parents.map((pid) => {
                const p = net.nodes.find((n) => n.id === pid)!;
                const dx = c.x - p.x,
                  dy = c.y - p.y;
                const L = Math.hypot(dx, dy) || 1;
                const ux = dx / L,
                  uy = dy / L;
                return (
                  <line
                    key={pid + c.id}
                    x1={p.x + ux * 9}
                    y1={p.y + uy * 5}
                    x2={c.x - ux * 9.5}
                    y2={c.y - uy * 5.5}
                    stroke="var(--accent-2)"
                    strokeWidth={0.45}
                    markerEnd="url(#arrow)"
                    className={`outline-none ${tool === "delete" ? "cursor-pointer" : ""}`}
                    tabIndex={0}
                    role="button"
                    aria-label={`Edge ${pid} → ${c.id}. Press Delete to remove.`}
                    onFocus={() => setFocused(`${pid}>${c.id}`)}
                    onBlur={() => setFocused(null)}
                    onKeyDown={(ev) => {
                      const a = keyAction(ev.key);
                      if (a?.kind === "delete" || (a?.kind === "activate" && tool === "delete")) {
                        ev.preventDefault();
                        set({ net: removeEdge(net, pid, c.id) });
                        setPresetId("");
                      }
                    }}
                    style={focused === `${pid}>${c.id}` ? { stroke: "var(--current)", strokeWidth: 0.9 } : undefined}
                    onPointerDown={(ev) => {
                      if (tool !== "delete") return;
                      ev.stopPropagation();
                      set({ net: removeEdge(net, pid, c.id) });
                    }}
                  />
                );
              }),
            )}
            {net.nodes.map((n) => {
              const ev = evidence[n.id];
              const post = posts[n.id];
              const isQ = n.id === query;
              return (
                <g
                  key={n.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (tool === "select") setDrag(n.id);
                    clickNode(n.id);
                  }}
                  className="cursor-pointer outline-none"
                  tabIndex={0}
                  role="button"
                  aria-label={`${n.id}: ${ev !== undefined ? `observed ${ev ? "true" : "false"}` : `P(true | evidence) = ${post.toFixed(3)}`}${isQ ? ", query" : ""}`}
                  onKeyDown={(e) => nodeKey(e, n.id)}
                  onFocus={() => setFocused(n.id)}
                  onBlur={() => setFocused(null)}
                >
                  {focused === n.id && <rect x={n.x - 10.2} y={n.y - 6.2} width={20.4} height={12.4} rx={1.6} fill="none" stroke="var(--current)" strokeWidth={0.5} strokeDasharray="1 0.6" />}
                  <rect
                    x={n.x - 9}
                    y={n.y - 5}
                    width={18}
                    height={10}
                    rx={1}
                    fill={ev === undefined ? "var(--surface)" : ev ? "color-mix(in srgb, var(--accent) 30%, var(--surface))" : "color-mix(in srgb, var(--error) 30%, var(--surface))"}
                    stroke={isQ ? "var(--current)" : selected === n.id || edgeFrom === n.id ? "var(--accent)" : "var(--border)"}
                    strokeWidth={isQ ? 0.8 : 0.4}
                  />
                  <text x={n.x} y={n.y - 1.2} fontSize={2.5} textAnchor="middle" fill="var(--text)" fontFamily="var(--font-mono)">
                    {n.id.length > 11 ? n.id.slice(0, 10) + "…" : n.id}
                  </text>
                  <rect x={n.x - 7.5} y={n.y + 1} width={15} height={1.6} fill="var(--unvisited)" />
                  <rect x={n.x - 7.5} y={n.y + 1} width={15 * post} height={1.6} fill={isQ ? "var(--current)" : "var(--accent)"} />
                  <rect x={n.x - 7.5 + 15 * priors[n.id] - 0.15} y={n.y + 0.6} width={0.3} height={2.4} fill="var(--text)" opacity={0.7} />
                  <text x={n.x} y={n.y + 4.4} fontSize={1.9} textAnchor="middle" fill="var(--muted)" fontFamily="var(--font-mono)">
                    {ev !== undefined ? `= ${ev ? "T" : "F"}` : `P=${post.toFixed(3)}`}
                  </text>
                </g>
              );
            })}
          </svg>
          <p className="mt-1 font-mono text-[10.5px] text-muted">
            {t("Bar: posterior P(true | evidence). Tick: prior P(true). Green box = observed true, red = observed false, amber outline = query.", "条：后验 P(真 | 证据)。刻度：先验 P(真)。绿框=观察为真，红框=观察为假，琥珀色边框=查询变量。")} {t("Keyboard: Tab to a variable or edge · Enter applies the tool · arrows move (Shift = faster) · Delete removes · Esc cancels.", "键盘：Tab 选中变量或边 · Enter 执行当前工具 · 方向键移动（Shift 更快）· Delete 删除 · Esc 取消。")}
          </p>
        </div>

        <div className="space-y-3">
          <Panel title={t("Query & inference", "查询与推断")}>
            <div className="flex flex-wrap items-center gap-2">
              <label className="font-mono text-[11px] text-muted">
                {t("query", "查询")}{" "}
                <select className={selectClass} value={query} onChange={(e) => set({ query: e.target.value })} aria-label={t("Query variable", "查询变量")}>
                  {net.nodes.map((n) => (
                    <option key={n.id}>{n.id}</option>
                  ))}
                </select>
              </label>
              {(["enumeration", "ve", "rejection", "likelihood", "gibbs"] as Method[]).map((m) => (
                <button key={m} className={method === m ? btnActive : buttonClass} onClick={() => setMethod(m)}>
                  {
                    {
                      enumeration: t("enumeration", "枚举"),
                      ve: t("variable elimination", "变量消元"),
                      rejection: t("rejection sampling", "拒绝采样"),
                      likelihood: t("likelihood weighting", "似然加权 (likelihood weighting)"),
                      gibbs: t("Gibbs sampling", "吉布斯采样 (Gibbs sampling)"),
                    }[m]
                  }
                </button>
              ))}
            </div>
            <div className="mt-2">
              <TeX block>{`P(\\text{${query}} = T \\mid ${queryEv || "\\varnothing"}) = ${p3(approx ?? (method === "ve" ? ve.posterior : exact.posterior))}`}</TeX>
            </div>
            <div className="flex flex-wrap gap-2">
              <Metric label={t("prior", "先验")} value={p3(priors[query])} />
              <Metric label={t("posterior (exact)", "后验（精确）")} value={p3(exact.posterior)} tone="accent" />
              <Metric label={t("change", "变化")} value={`${exact.posterior >= priors[query] ? "+" : ""}${(exact.posterior - priors[query]).toFixed(3)}`} tone={Math.abs(exact.posterior - priors[query]) > 0.2 ? "warn" : undefined} />
              <Metric label="P(e)" value={exact.evidenceProb.toExponential(3)} />
            </div>
          </Panel>
          {sel && (
            <Panel title={t(`CPT of ${sel.id}: P(${sel.id} = true | parents)`, `${sel.id} 的条件概率表：P(${sel.id} = 真 | 父节点)`)}>
              <table className="w-full font-mono text-[11.5px]">
                <thead className="text-muted">
                  <tr>
                    {sel.parents.map((p) => (
                      <th key={p} className="text-left font-normal">
                        {p}
                      </th>
                    ))}
                    <th className="text-left font-normal">P(T)</th>
                    <th className="text-left font-normal">P(F)</th>
                  </tr>
                </thead>
                <tbody>
                  {parentConfigs(sel.parents).map((a, i) => (
                    <tr key={i}>
                      {sel.parents.map((p) => (
                        <td key={p}>{a[p] ? "T" : "F"}</td>
                      ))}
                      <td>
                        <input type="range" min={0} max={1} step={0.001} value={sel.cpt[i]} onChange={(e) => setCPT(i, Number(e.target.value))} className="w-24 align-middle" aria-label={`P(${sel.id}=T | config ${i})`} />
                        <input type="number" min={0} max={1} step={0.001} value={sel.cpt[i]} onChange={(e) => setCPT(i, Number(e.target.value))} className="ml-1 w-16 rounded border border-line bg-bg px-1" aria-label={`P(${sel.id}=T | config ${i}) value`} />
                      </td>
                      <td className="text-muted">{(1 - sel.cpt[i]).toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-1 text-[11px] text-muted">{t(`${sel.cpt.length} free parameters (2^${sel.parents.length}); each row of P(T), P(F) sums to 1.`, `${sel.cpt.length} 个自由参数（2^${sel.parents.length}）；每行 P(T)+P(F)=1。`)}</div>
            </Panel>
          )}
        </div>
      </div>

      {/* Inference details */}
      {method === "enumeration" && (
        <Panel title={t("Exact inference by enumeration: sum the joint over hidden variables, then normalise", "枚举精确推断：对隐藏变量求和联合分布，再归一化")}>
          <TeX block>{`P(q \\mid e) = \\alpha \\sum_{h} P(q, e, h), \\qquad \\alpha = \\frac{1}{P(e)}`}</TeX>
          <div className="space-y-1 font-mono text-[12px]">
            <div>
              P({query}=T, e) = Σ<sub>h</sub> Π<sub>i</sub> P(x<sub>i</sub> | parents) = {exact.unnormalized.true.toExponential(4)}
            </div>
            <div>
              P({query}=F, e) = {exact.unnormalized.false.toExponential(4)}
            </div>
            <div>
              P(e) = {exact.unnormalized.true.toExponential(4)} + {exact.unnormalized.false.toExponential(4)} = {exact.evidenceProb.toExponential(4)}
            </div>
            <div className="text-accent">
              P({query}=T | e) = {exact.unnormalized.true.toExponential(4)} / {exact.evidenceProb.toExponential(4)} = {p3(exact.posterior)}
            </div>
            <div className="text-muted">{t(`Full joint terms evaluated: ${exact.rowsSummed}`, `求值的联合分布项数：${exact.rowsSummed}`)}</div>
          </div>
          {joint && (
            <details className="mt-2">
              <summary className="cursor-pointer font-mono text-[11px] text-accent">{t(`Show the full joint distribution (${joint.length} rows; rows consistent with evidence highlighted)`, `显示完整联合分布（${joint.length} 行；与证据一致的行高亮）`)}</summary>
              <div className="mt-2 max-h-72 overflow-auto">
                <table className="font-mono text-[10.5px]">
                  <thead className="sticky top-0 bg-surface text-muted">
                    <tr>
                      {net.nodes.map((n) => (
                        <th key={n.id} className="px-1.5 font-normal">
                          {n.id.slice(0, 6)}
                        </th>
                      ))}
                      <th className="px-1.5 text-right font-normal">P</th>
                    </tr>
                  </thead>
                  <tbody>
                    {joint.map((r, i) => (
                      <tr key={i} className={r.consistent ? (r.assignment[query] ? "text-accent" : "text-fg") : "text-muted line-through decoration-muted/60"}>
                        {net.nodes.map((n) => (
                          <td key={n.id} className="px-1.5 text-center">
                            {r.assignment[n.id] ? "T" : "F"}
                          </td>
                        ))}
                        <td className="px-1.5 text-right">{r.p.toExponential(3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-1 font-mono text-[11px] text-muted">Σ P = {joint.reduce((s, r) => s + r.p, 0).toFixed(6)}</div>
              </div>
            </details>
          )}
        </Panel>
      )}
      {method === "ve" && (
        <Panel title={t("Variable elimination: multiply factors that mention a variable, then sum it out", "变量消元：乘起所有包含某变量的因子，然后把它求和消去")}>
          <div className="mb-2 font-mono text-[12px]">
            {t("elimination order", "消元顺序")}: {ve.order.length ? ve.order.join(" → ") : t("(no hidden variables)", "（无隐藏变量）")} · {t("largest factor", "最大因子")}: {ve.maxFactorSize} {t("variables", "个变量")}
          </div>
          <div className="mb-2 font-mono text-[11px] text-muted">{t("Initial factors (CPTs restricted to the evidence):", "初始因子（按证据限制后的 CPT）：")}</div>
          <div className="flex flex-wrap gap-2">
            {ve.initialFactors.map((f, i) => (
              <FactorTable key={i} f={f} />
            ))}
          </div>
          {ve.steps.map((s, i) => (
            <div key={i} className="mt-3 border-t border-line pt-2">
              <div className="mb-1 font-mono text-[12px]">
                {t("Step", "步骤")} {i + 1}: {t("eliminate", "消去")} <span className="text-current">{s.eliminate}</span> — {s.multiplied.join(" × ")} → Σ<sub>{s.eliminate}</sub> → <span className="text-accent">{s.result.name}</span>
              </div>
              <FactorTable f={s.result} />
            </div>
          ))}
          <div className="mt-3 border-t border-line pt-2 font-mono text-[12px]">
            {t("Final factor over the query, then normalise:", "查询变量上的最终因子，然后归一化：")}
            <div className="mt-1">
              <FactorTable f={ve.finalFactor} />
            </div>
            <div className="mt-1 text-accent">P = {p3(ve.posterior)} ({t("agrees with enumeration", "与枚举一致")}: {Math.abs(ve.posterior - exact.posterior) < 1e-9 ? "✓" : "✗"})</div>
          </div>
        </Panel>
      )}
      {method === "rejection" && (
        <Panel title={t("Rejection sampling: sample from the prior, discard samples inconsistent with the evidence", "拒绝采样：从先验采样，丢弃与证据不一致的样本")}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Slider label={t("samples", "样本数")} value={samples} min={100} max={50000} step={100} onChange={setSamples} />
            <Slider label="seed" value={seed} min={1} max={100} onChange={setSeed} />
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Metric label={t("accepted", "接受")} value={rs.accepted} />
            <Metric label={t("rejected", "拒绝")} value={rs.rejected} tone="warn" />
            <Metric label={t("acceptance rate", "接受率")} value={`${((rs.accepted / samples) * 100).toFixed(2)}%`} />
            <Metric label={t("estimate", "估计")} value={p3(rs.estimate)} tone="accent" />
            <Metric label={t("exact", "精确值")} value={p3(exact.posterior)} />
          </div>
          <div className="mt-2 h-52">
            <ResponsiveContainer>
              <LineChart data={rs.trace.filter((x) => Number.isFinite(x.estimate))} title={t("Sampling estimate against samples drawn", "抽样估计随样本数变化")} desc={t("The running estimate of the query probability as samples are drawn." + CHART_KEYS.en, "随着抽取样本，查询概率的累计估计。" + CHART_KEYS.zh)}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                <XAxis dataKey="n" stroke="var(--muted)" fontSize={10} />
                <YAxis domain={[0, 1]} stroke="var(--muted)" fontSize={10} />
                <Tooltip {...tooltipStyle} />
                <ReferenceLine y={exact.posterior} stroke="var(--current)" strokeDasharray="4 3" />
                <Line dataKey="estimate" stroke="var(--accent)" dot={false} strokeWidth={1.5} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[12px] text-muted">{t("Dashed line: exact answer. When P(evidence) is small, almost every sample is rejected and the estimate stays noisy.", "虚线：精确答案。当 P(证据) 很小时，几乎所有样本都被拒绝，估计一直有噪声。")}</p>
        </Panel>
      )}

      {method === "likelihood" && lw && (
        <Panel title={t("Likelihood weighting: fix the evidence, sample the rest, weight each sample by how well it explains the evidence", "似然加权：固定证据，采样其余变量，并按样本对证据的解释程度加权")}>
          <TeX block>{`w = \\prod_{E_i \\in \\mathbf{E}} P(e_i \\mid \\mathrm{parents}(E_i)) \\qquad \\hat P(q \\mid \\mathbf{e}) = \\frac{\\sum_{\\text{samples with } q} w}{\\sum_{\\text{all samples}} w}`}</TeX>
          <SamplerControls samples={samples} setSamples={setSamples} seed={seed} setSeed={setSeed} />
          <div className="mt-2 flex flex-wrap gap-2">
            <Metric label={t("samples used", "使用样本")} value={samples} />
            <Metric label={t("rejected", "拒绝")} value={0} />
            <Metric label={t("effective sample size", "有效样本量 (ESS)")} value={lw.ess.toFixed(0)} tone={lw.ess < samples * 0.05 ? "warn" : undefined} />
            <Metric label={t("estimate", "估计")} value={p3(lw.estimate)} tone="accent" />
            <Metric label={t("exact", "精确值")} value={p3(exact.posterior)} />
          </div>
          <table className="mt-2 font-mono text-[11px]">
            <thead>
              <tr className="text-left text-muted">
                <th className="pr-3">#</th>
                {net.nodes.map((n) => (
                  <th key={n.id} className="pr-2">
                    {n.id}
                  </th>
                ))}
                <th>w</th>
              </tr>
            </thead>
            <tbody>
              {lw.examples.map((e, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="pr-3 text-muted">{i + 1}</td>
                  {net.nodes.map((n) => (
                    <td key={n.id} className={`pr-2 ${n.id in evidence ? "text-current" : ""}`}>
                      {e.sample[n.id] ? "T" : "F"}
                    </td>
                  ))}
                  <td>{e.weight.toPrecision(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ConvergenceChart trace={lw.trace} exact={exact.posterior} />
          <p className="text-[12px] text-muted">{t("Amber columns are evidence: fixed, never sampled. No sample is wasted, but when the evidence is unlikely most weight concentrates on a few samples, so the effective sample size can be far smaller than the number drawn. Evidence downstream of the query does not influence how the query is sampled, only how it is weighted.", "琥珀色列是证据：固定、从不采样。没有样本被浪费，但当证据不太可能时，大部分权重集中在少数样本上，因此有效样本量可能远小于抽取数量。位于查询下游的证据不影响查询变量的采样方式，只影响其权重。")}</p>
        </Panel>
      )}
      {method === "gibbs" && gibbs && (
        <Panel title={t("Gibbs sampling: a Markov chain that resamples one variable at a time given its Markov blanket", "吉布斯采样：给定马尔可夫毯，每次重采样一个变量的马尔可夫链")}>
          <TeX block>{`P(X_i \\mid \\mathrm{mb}(X_i)) \\;\\propto\\; P(X_i \\mid \\mathrm{parents}(X_i)) \\prod_{Y \\in \\mathrm{children}(X_i)} P(y \\mid \\mathrm{parents}(Y))`}</TeX>
          <SamplerControls samples={samples} setSamples={setSamples} seed={seed} setSeed={setSeed} />
          <div className="mt-2 flex flex-wrap gap-2">
            <Metric label={t("burn-in sweeps", "预烧 (burn-in)")} value={gibbs.burnIn} />
            <Metric label={t("counted sweeps", "计数轮次")} value={samples} />
            <Metric label={t("estimate", "估计")} value={p3(gibbs.estimate)} tone="accent" />
            <Metric label={t("exact", "精确值")} value={p3(exact.posterior)} />
          </div>
          <div className="mt-2 font-mono text-[11px]">
            <div className="text-muted">{t("First resampling steps", "最初的重采样步骤")}</div>
            {gibbs.steps.map((st, i) => (
              <div key={i}>
                {i + 1}. P({st.variable} = T | mb) = {st.pTrue.toFixed(3)} → {st.variable} = {st.value ? "T" : "F"}
              </div>
            ))}
          </div>
          <ConvergenceChart trace={gibbs.trace} exact={exact.posterior} />
          <p className="text-[12px] text-muted">{t("Evidence variables never change. Consecutive states are correlated, so the chain can need many sweeps to move between regions, especially when CPT entries are close to 0 or 1 (for example, the burglary network).", "证据变量从不改变。相邻状态是相关的，因此链可能需要很多轮才能在不同区域之间移动，尤其是 CPT 项接近 0 或 1 时（例如盗窃网络）。")}</p>
        </Panel>
      )}

      <Panel title={t("d-separation checker", "d-分离检查器")}>
        <DSepChecker net={net} z={dsepZ} setZ={setDsepZ} />
      </Panel>

      <div className="flex flex-wrap gap-2">
        <button className={buttonClass} onClick={() => lab.save(`Bayesian query ${query}`, cfg, `P(${query}=T | ${JSON.stringify(evidence)}) = ${exact.posterior.toFixed(4)} (prior ${priors[query].toFixed(4)})`)}>
          ✎ {t("Save experiment", "保存实验")}
        </button>
        <button className={buttonClass} onClick={() => lab.exportJSON("network", cfg)}>
          ⤓ {t("Export network (JSON)", "导出网络 (JSON)")}
        </button>
      </div>
    </div>
  );
}

function DSepChecker({ net, z, setZ }: { net: BayesNet; z: string[]; setZ: (z: string[]) => void }) {
  const { t } = useT();
  const ids = net.nodes.map((n) => n.id);
  const [x, setX] = useState(ids[0]);
  const [y, setY] = useState(ids[ids.length - 1]);
  const xx = ids.includes(x) ? x : ids[0];
  const yy = ids.includes(y) ? y : ids[ids.length - 1];
  const zz = z.filter((v) => ids.includes(v) && v !== xx && v !== yy);
  const sep = xx !== yy && dSeparated(net, xx, yy, zz);
  return (
    <div className="space-y-2 font-mono text-[12px]">
      <div className="flex flex-wrap items-center gap-2">
        <select className={selectClass} value={xx} onChange={(e) => setX(e.target.value)} aria-label="X">
          {ids.map((i) => (
            <option key={i}>{i}</option>
          ))}
        </select>
        ⊥
        <select className={selectClass} value={yy} onChange={(e) => setY(e.target.value)} aria-label="Y">
          {ids.map((i) => (
            <option key={i}>{i}</option>
          ))}
        </select>
        | {"{"}
        {ids
          .filter((i) => i !== xx && i !== yy)
          .map((i) => (
            <label key={i} className="flex items-center gap-1">
              <input type="checkbox" checked={zz.includes(i)} onChange={(e) => setZ(e.target.checked ? [...zz, i] : zz.filter((v) => v !== i))} />
              {i}
            </label>
          ))}
        {"}"}
      </div>
      <div className={sep ? "text-solution" : "text-warn"}>
        {xx === yy
          ? t("Choose two different variables.", "请选择两个不同变量。")
          : sep
            ? t(`d-separated: every path between ${xx} and ${yy} is blocked, so ${xx} ⊥ ${yy} | {${zz.join(", ")}} for every choice of CPTs.`, `d-分离：${xx} 与 ${yy} 之间所有路径被阻断，因此对任意 CPT 都有 ${xx} ⊥ ${yy} | {${zz.join(", ")}}。`)
            : t(`d-connected: some path is active. ${xx} and ${yy} are dependent given {${zz.join(", ")}} for typical CPTs.`, `d-连通：存在活跃路径。对典型的 CPT，给定 {${zz.join(", ")}} 时 ${xx} 与 ${yy} 相关。`)}
      </div>
      <div className="text-[11px] text-muted">
        {t("Rules: a chain or fork is blocked by observing its middle node; a collider is blocked unless the collider or one of its descendants is observed.", "规则：链或叉在观察中间节点时被阻断；对撞结构默认阻断，除非观察了对撞节点或其后代。")}
      </div>
    </div>
  );
}

function SamplerControls({ samples, setSamples, seed, setSeed }: { samples: number; setSamples: (n: number) => void; seed: number; setSeed: (n: number) => void }) {
  const { t } = useT();
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Slider label={t("samples", "样本数")} value={samples} min={100} max={50000} step={100} onChange={setSamples} />
      <Slider label={t("seed", "种子")} value={seed} min={1} max={100} onChange={setSeed} />
    </div>
  );
}

function ConvergenceChart({ trace, exact }: { trace: { n: number; estimate: number }[]; exact: number }) {
  const { t } = useT();
  return (
    <div className="mt-2 h-48">
      <ResponsiveContainer>
        <LineChart data={trace.filter((x) => Number.isFinite(x.estimate))} title={t("Sampling estimate against samples drawn", "抽样估计随样本数变化")} desc={t("The running estimate of the query probability as samples are drawn." + CHART_KEYS.en, "随着抽取样本，查询概率的累计估计。" + CHART_KEYS.zh)}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
          <XAxis dataKey="n" stroke="var(--muted)" fontSize={10} />
          <YAxis domain={[0, 1]} stroke="var(--muted)" fontSize={10} />
          <Tooltip {...tooltipStyle} />
          <ReferenceLine y={exact} stroke="var(--current)" strokeDasharray="4 3" />
          <Line dataKey="estimate" stroke="var(--accent)" dot={false} strokeWidth={1.5} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
