"use client";
import { FolLab } from "./FolLab";
import { DiagnosisLab } from "./DiagnosisLab";
import { AbductionLab } from "./AbductionLab";
import { NafLab } from "./NafLab";
import { useEffect, useMemo, useState } from "react";
import { Fade } from "@/components/layout/Fade";
import { takeReopen } from "@/store/notebook";
import { useT } from "@/hooks/useT";
import { ResolutionLab } from "./ResolutionLab";
import { PhaseTransition } from "./PhaseTransition";
import { WalkSat } from "./WalkSat";
import { TwoSatLab } from "./TwoSatLab";
import { DavisPutnamLab } from "./DavisPutnamLab";
import { explainIn } from "@/lib/i18n/explain";
import { useLab } from "@/hooks/useLab";
import { usePlayer } from "@/hooks/usePlayer";
import { entails, equivalent, forwardChain, parse, parseHornKB, satisfiable, show, truthTable, valid, models, variables, evaluate, type Expr } from "@/lib/algorithms/logic";
import { SimControls, buttonClass, btnActive } from "@/components/simulation/Controls";
import { Metric, Panel, Explanation } from "@/components/simulation/StatePanel";
import { DpllLab } from "./DpllLab";
import { ChainingCompare, TopDownBlock } from "./TopDownLab";

function tryParse(s: string): { e: Expr | null; err: string | null } {
  try {
    return { e: parse(s), err: null };
  } catch (x) {
    return { e: null, err: (x as Error).message };
  }
}

const OP: Record<string, string> = { and: "∧", or: "∨", implies: "→", iff: "↔", not: "¬" };
function treeLayout(e: Expr) {
  const nodes: { id: number; label: string; x: number; y: number; parent: number | null }[] = [];
  let leaf = 0;
  let id = 0;
  const rec = (x: Expr, depth: number, parent: number | null): number => {
    const my = id++;
    let px: number;
    if (x.type === "var" || x.type === "const") px = leaf++;
    else if (x.type === "not") px = rec(x.arg, depth + 1, my);
    else {
      const a = rec(x.left, depth + 1, my);
      const b = rec(x.right, depth + 1, my);
      px = (a + b) / 2;
    }
    nodes.push({ id: my, label: x.type === "var" ? x.name : x.type === "const" ? (x.value ? "⊤" : "⊥") : OP[x.type], x: px, y: depth, parent });
    return px;
  };
  rec(e, 0, null);
  return { nodes, leaves: Math.max(1, leaf), depth: Math.max(...nodes.map((n) => n.y)) + 1 };
}

function ExprTree({ e }: { e: Expr }) {
  const { nodes, leaves, depth } = treeLayout(e);
  const W = Math.max(30, leaves * 12),
    H = depth * 12 + 4;
  const X = (x: number) => (leaves === 1 ? W / 2 : 6 + (x * (W - 12)) / (leaves - 1));
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="max-h-64 w-full" role="img" aria-label="Expression tree">
      {nodes.map((n) => (n.parent !== null ? <line key={"l" + n.id} x1={X(byId[n.parent].x)} y1={byId[n.parent].y * 12 + 6} x2={X(n.x)} y2={n.y * 12 + 6} stroke="var(--border)" strokeWidth={0.4} /> : null))}
      {nodes.map((n) => (
        <g key={n.id}>
          <circle cx={X(n.x)} cy={n.y * 12 + 6} r={3.6} fill={/^[¬∧∨→↔]$/.test(n.label) ? "var(--surface-2)" : "var(--surface)"} stroke="var(--accent-2)" strokeWidth={0.3} />
          <text x={X(n.x)} y={n.y * 12 + 7.2} fontSize={n.label.length > 3 ? 2 : 3.2} textAnchor="middle" fill={/^[¬∧∨→↔]$/.test(n.label) ? "var(--accent)" : "var(--text)"} fontFamily="var(--font-mono)">
            {n.label.length > 6 ? n.label.slice(0, 5) + "…" : n.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

const TV = ({ v }: { v: boolean }) => <span className={v ? "text-accent" : "text-muted"}>{v ? "T" : "F"}</span>;

export function ExpressionLab() {
  const { t, lang } = useT();
  const [src, setSrc] = useState("(P -> Q) & P -> Q");
  const { e, err } = useMemo(() => tryParse(src), [src]);
  const tt = useMemo(() => (e && variables(e).length <= 6 ? truthTable(e) : null), [e]);
  const sat = e ? satisfiable(e) : null;
  const isValid = e ? valid(e) : false;
  const count = e ? models(variables(e)).filter((m) => evaluate(e, m)).length : 0;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input value={src} onChange={(ev) => setSrc(ev.target.value)} className="min-w-[18rem] flex-1 rounded border border-line bg-bg px-3 py-1.5 font-mono text-sm" aria-label={t("Logical expression", "逻辑表达式")} />
        {["P -> Q", "Q -> P", "!Q -> !P", "P & !P", "P | !P", "(P <-> Q) <-> ((P -> Q) & (Q -> P))"].map((x) => (
          <button key={x} className={buttonClass} onClick={() => setSrc(x)}>
            {x}
          </button>
        ))}
      </div>
      <div className="font-mono text-[11px] text-muted">{t("Syntax: ! ¬ not · & ∧ and · | ∨ or · -> → implies · <-> ↔ iff · parentheses. Precedence: ¬ > ∧ > ∨ > → (right-assoc.) > ↔.", "语法：! ¬ not · & ∧ and · | ∨ or · -> → implies · <-> ↔ iff · 括号。优先级：¬ > ∧ > ∨ > →（右结合）> ↔。")}</div>
      {err && <div className="font-mono text-xs text-err">{explainIn(lang, err)}</div>}
      {e && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <div className="space-y-2">
            <div className="font-mono text-sm text-accent">{show(e)}</div>
            <ExprTree e={e} />
            <div className="flex flex-wrap gap-2">
              <Metric label={t("valid (tautology)", "有效（重言式）")} value={isValid ? t("yes", "是") : t("no", "否")} tone={isValid ? "accent" : undefined} />
              <Metric label={t("satisfiable", "可满足")} value={sat ? t("yes", "是") : t("no", "否")} tone={sat ? "accent" : "err"} />
              <Metric label={t("models", "模型数")} value={`${count} / ${2 ** variables(e).length}`} />
            </div>
          </div>
          {tt ? (
            <div className="max-h-80 overflow-auto border border-line">
              <table className="w-full font-mono text-[12px]">
                <thead className="sticky top-0 bg-surface text-muted">
                  <tr>
                    {tt.vars.map((v) => (
                      <th key={v} className="px-2 py-1 font-normal">
                        {v}
                      </th>
                    ))}
                    {tt.columns.map((c, i) => (
                      <th key={i} className={`px-2 py-1 font-normal ${i === tt.columns.length - 1 ? "text-accent" : ""}`}>
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tt.rows.map((r, i) => (
                    <tr key={i} className="border-t border-line/50 text-center">
                      {tt.vars.map((v) => (
                        <td key={v}>
                          <TV v={r.model[v]} />
                        </td>
                      ))}
                      {r.values.map((v, j) => (
                        <td key={j} className={j === r.values.length - 1 ? "font-bold" : ""}>
                          <TV v={v} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-sm text-muted">{t("Truth table shown for up to 6 variables.", "最多为 6 个变量显示真值表。")}</div>
          )}
        </div>
      )}
    </div>
  );
}

export function EquivalenceLab() {
  const { t } = useT();
  const [a, setA] = useState("P -> Q");
  const [b, setB] = useState("Q -> P");
  const [kb, setKb] = useState("P -> Q\nQ");
  const [q, setQ] = useState("P");
  const A = tryParse(a),
    Bx = tryParse(b);
  const eq = A.e && Bx.e ? equivalent(A.e, Bx.e) : null;
  const kbParsed = kb
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map(tryParse);
  const Q = tryParse(q);
  const ent = kbParsed.every((x) => x.e) && Q.e ? entails(kbParsed.map((x) => x.e!), Q.e) : null;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Panel title={t("Logical equivalence: α ≡ β iff they agree in every model", "逻辑等价：α ≡ β 当且仅当它们在所有模型中一致")}>
        <div className="space-y-2">
          <input value={a} onChange={(e) => setA(e.target.value)} className="w-full rounded border border-line bg-bg px-2 py-1 font-mono text-sm" aria-label="α" />
          <input value={b} onChange={(e) => setB(e.target.value)} className="w-full rounded border border-line bg-bg px-2 py-1 font-mono text-sm" aria-label="β" />
          {eq && (
            <div className={`font-mono text-sm ${eq.equivalent ? "text-solution" : "text-warn"}`}>
              {eq.equivalent ? t("Equivalent ✓", "等价 ✓") : `${t("Not equivalent. Counter-model:", "不等价。反模型：")} ${Object.entries(eq.counterexample!).map(([k, v]) => `${k}=${v ? "T" : "F"}`).join(", ")}`}
            </div>
          )}
          <div className="flex flex-wrap gap-1">
            {[
              ["P -> Q", "Q -> P", t("converse", "逆命题")],
              ["P -> Q", "!Q -> !P", t("contrapositive", "逆否命题")],
              ["P -> Q", "!P -> !Q", t("inverse", "否命题")],
              ["!(P & Q)", "!P | !Q", "De Morgan"],
            ].map(([x, y, l]) => (
              <button key={l} className={buttonClass} onClick={() => (setA(x), setB(y))}>
                {l}
              </button>
            ))}
          </div>
        </div>
      </Panel>
      <Panel title={t("Entailment: KB ⊨ α iff α is true in every model of KB", "蕴涵：KB ⊨ α 当且仅当 α 在 KB 的每个模型中为真")}>
        <textarea value={kb} onChange={(e) => setKb(e.target.value)} rows={3} className="w-full rounded border border-line bg-bg px-2 py-1 font-mono text-sm" aria-label="KB" />
        <input value={q} onChange={(e) => setQ(e.target.value)} className="mt-1 w-full rounded border border-line bg-bg px-2 py-1 font-mono text-sm" aria-label="α" />
        {ent && (
          <div className={`mt-2 font-mono text-sm ${ent.entails ? "text-solution" : "text-warn"}`}>
            {ent.entails
              ? t(`KB ⊨ α ✓ (checked ${ent.modelsOfKB} model(s) of KB)`, `KB ⊨ α ✓（检查了 KB 的 ${ent.modelsOfKB} 个模型）`)
              : `${t("KB ⊭ α. Model of KB where α is false:", "KB ⊭ α。KB 为真而 α 为假的模型：")} ${Object.entries(ent.counterexample!).map(([k, v]) => `${k}=${v ? "T" : "F"}`).join(", ")}`}
          </div>
        )}
        <div className="mt-2 flex flex-wrap gap-1">
          <button className={buttonClass} onClick={() => (setKb("P -> Q\nP"), setQ("Q"))}>
            modus ponens
          </button>
          <button className={buttonClass} onClick={() => (setKb("P -> Q\nQ"), setQ("P"))}>
            {t("affirming the consequent", "肯定后件")}
          </button>
          <button className={buttonClass} onClick={() => (setKb("P\n!P"), setQ("Z"))}>
            {t("contradictory KB", "矛盾知识库")}
          </button>
        </div>
      </Panel>
    </div>
  );
}

export function ForwardChainingLab({ init }: { init?: string } = {}) {
  const { t, lang } = useT();
  const lab = useLab("logic");
  const [text, setText] = useState(init ?? "Rain\nRain -> WetGround\nWetGround -> SlipperyRoad\nSprinkler -> WetGround\nSlipperyRoad & Night -> Accident\nCold & WetGround -> Ice");
  const kb = useMemo(() => parseHornKB(text), [text]);
  const fc = useMemo(() => forwardChain(kb.facts, kb.rules), [kb]);
  const player = usePlayer(fc.steps.length + 1, { initialSpeed: 1.5, resetKey: text });
  const shown = fc.steps.slice(0, player.index);
  const derived = new Set(shown.map((s) => s.derived));
  const atoms = [...new Set([...kb.facts, ...kb.rules.flatMap((r) => [...r.body, r.head])])];
  // layered layout: depth = longest derivation chain
  const depth: Record<string, number> = {};
  for (const a of atoms) depth[a] = 0;
  for (let it = 0; it < atoms.length; it++) for (const r of kb.rules) depth[r.head] = Math.max(depth[r.head], ...r.body.map((b) => depth[b] + 1));
  const layers: Record<number, string[]> = {};
  for (const a of atoms) (layers[depth[a]] ??= []).push(a);
  const maxD = Math.max(0, ...Object.keys(layers).map(Number));
  const P: Record<string, [number, number]> = {};
  Object.entries(layers).forEach(([d, as]) => as.forEach((a, i) => (P[a] = [((i + 1) * 100) / (as.length + 1), 6 + Number(d) * (48 / Math.max(1, maxD))])));
  const last = shown[shown.length - 1];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} className="w-full rounded border border-line bg-bg px-2 py-1 font-mono text-[13px]" aria-label="Horn knowledge base" />
          <div className="font-mono text-[11px] text-muted">{t("One fact (Atom) or definite clause (A & B -> C) per line.", "每行一个事实（原子）或确定子句（A & B -> C）。")}</div>
          {kb.errors.map((e) => (
            <div key={e} className="font-mono text-[11px] text-err">
              {explainIn(lang, e)}
            </div>
          ))}
        </div>
        <svg viewBox="0 0 100 60" className="w-full border border-line bg-bg/60" role="img" aria-label="Derivation graph">
          {kb.rules.flatMap((r) =>
            r.body.map((b) => {
              const fired = derived.has(r.head) && fc.justification[r.head]?.rule === r.id;
              return <line key={r.id + b} x1={P[b][0]} y1={P[b][1]} x2={P[r.head][0]} y2={P[r.head][1]} stroke={fired ? "var(--accent)" : "var(--border)"} strokeWidth={fired ? 0.6 : 0.3} strokeDasharray={fired ? undefined : "1 1"} />;
            }),
          )}
          {atoms.map((a) => (
            <g key={a}>
              <rect x={P[a][0] - 10} y={P[a][1] - 3} width={20} height={6} rx={1} fill={last?.derived === a ? "var(--current)" : derived.has(a) ? "color-mix(in srgb, var(--accent) 35%, var(--surface))" : "var(--surface)"} stroke="var(--accent-2)" strokeWidth={0.25} />
              <text x={P[a][0]} y={P[a][1] + 1} fontSize={2.4} textAnchor="middle" fill="var(--text)" fontFamily="var(--font-mono)">
                {a}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <SimControls player={player} onSave={() => lab.save("forward chaining", { text }, `derived: ${[...fc.inferred].join(", ")}`)} />
      <Explanation
        text={
          last
            ? last.rule
              ? t(`Derive ${last.derived} using ${last.rule.body.join(" ∧ ")} → ${last.rule.head}; all premises already known.`, `由 ${last.rule.body.join(" ∧ ")} → ${last.rule.head} 推出 ${last.derived}；所有前提均已知。`)
              : t(`${last.derived} is a given fact.`, `${last.derived} 是已知事实。`)
            : t("Agenda starts with the given facts. Each step pops an atom, marks it inferred, and fires any rule whose premises are now all inferred.", "议程 (agenda) 从已知事实开始。每一步弹出一个原子，标记为已推出，并触发所有前提均已推出的规则。")
        }
      />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Panel title={t("Inferred atoms with justification", "已推出的原子及其依据")}>
          <ul className="font-mono text-[12px]">
            {shown.map((s) => (
              <li key={s.derived}>
                <span className="text-accent">{s.derived}</span> ← {s.rule ? `${s.rule.id}: ${s.rule.body.join(" ∧ ")} → ${s.rule.head}` : t("given fact", "已知事实")}
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title={t("Never derived (not entailed by this KB)", "从未推出（不被该知识库蕴涵）")}>
          <div className="font-mono text-[12px] text-muted">
            {player.atEnd ? atoms.filter((a) => !fc.inferred.has(a)).join(", ") || "∅" : t("run to the end to see", "运行到结束后显示")}
          </div>
          <div className="mt-2 text-[12px] text-muted">{t("Not derived ≠ false: Sprinkler is simply unknown. WetGround does not let us conclude Rain or Sprinkler (implication is not reversible).", "未推出 ≠ 假：Sprinkler 只是未知。WetGround 不能推出 Rain 或 Sprinkler（蕴含不可逆）。")}</div>
        </Panel>
      </div>
      <TopDownBlock text={text} facts={kb.facts} rules={kb.rules} atoms={atoms} />
      <ChainingCompare />
    </div>
  );
}

export function LogicTabs() {
  const { t } = useT();
  const [tab, setTab] = useState<"expr" | "eq" | "dpll" | "fc" | "fol" | "diag" | "res">("expr");
  const [init, setInit] = useState<{ k: number; text?: string }>({ k: 0 });
  useEffect(() => {
    const re = takeReopen<{ text: string }>("logic");
    if (re && typeof re.text === "string") {
      setTab("fc");
      setInit({ k: 1, text: re.text });
    }
  }, []);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button className={tab === "expr" ? btnActive : buttonClass} onClick={() => setTab("expr")}>
          {t("Expression editor & truth table", "表达式编辑器与真值表")}
        </button>
        <button className={tab === "eq" ? btnActive : buttonClass} onClick={() => setTab("eq")}>
          {t("Equivalence & entailment", "等价与蕴涵")}
        </button>
        <button className={tab === "dpll" ? btnActive : buttonClass} onClick={() => setTab("dpll")}>
          {t("DPLL on clauses (CNF)", "子句上的 DPLL（CNF）")}
        </button>
        <button className={tab === "fc" ? btnActive : buttonClass} onClick={() => setTab("fc")}>
          {t("Horn KB: forward and top-down", "Horn 知识库：前向与自顶向下")}
        </button>
        <button className={tab === "fol" ? btnActive : buttonClass} onClick={() => setTab("fol")}>
          {t("Variables: unification and chaining", "变量：合一与链接")}
        </button>
        <button className={tab === "diag" ? btnActive : buttonClass} onClick={() => setTab("diag")}>
          {t("Diagnosis with assumables", "用可假设项诊断")}
        </button>
        <button className={tab === "res" ? btnActive : buttonClass} onClick={() => setTab("res")}>
          {t("Resolution proofs", "归结证明（resolution）")}
        </button>
      </div>
      <Fade k={tab}>{tab === "expr" ? <ExpressionLab /> : tab === "eq" ? <EquivalenceLab /> : tab === "dpll" ? (
          <div className="space-y-6">
            <DpllLab />
            <PhaseTransition />
            <WalkSat />
            <TwoSatLab />
            <DavisPutnamLab />
          </div>
        ) : tab === "res" ? <ResolutionLab /> : tab === "fol" ? <FolLab /> : tab === "diag" ? (
          <div className="space-y-6">
            <DiagnosisLab />
            <AbductionLab />
          </div>
        ) : (
          <div className="space-y-6">
            <ForwardChainingLab key={init.k} init={init.text} />
            <NafLab />
          </div>
        )}</Fade>
    </div>
  );
}
