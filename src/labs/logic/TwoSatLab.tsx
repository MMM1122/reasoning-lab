"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { litNode, nodeLit, parseTwoCnf, solveTwoSat, TWOSAT_N, TWOSAT_SEEDS } from "@/lib/algorithms/twoSat";

export const TWOSAT_PRESETS: { key: string; en: string; zh: string; text: string }[] = [
  { key: "chain", en: "a chain that forces a false", zh: "迫使 a 为假的链", text: "¬a ∨ b\n¬b ∨ c\n¬c ∨ ¬a\nb ∨ d" },
  { key: "cycle", en: "all four clauses on a and b (unsatisfiable)", zh: "a、b 上的全部四个子句（不可满足）", text: "a ∨ b\n¬a ∨ b\na ∨ ¬b\n¬a ∨ ¬b" },
  { key: "schedule", en: "scheduling: who presents on which day", zh: "排程：谁在哪天报告", text: "mon ∨ tue\n¬mon ∨ ¬ann\ntue ∨ ann\n¬tue ∨ bob\n¬bob ∨ ¬ann\nann ∨ bob" },
  { key: "loop", en: "a long implication loop through x and ¬x", zh: "经过 x 与 ¬x 的长蕴涵环", text: "¬x ∨ p\n¬p ∨ q\n¬q ∨ ¬x\nx ∨ r\n¬r ∨ s\n¬s ∨ x" },
];

/** [clauses/variables, clauses, satisfiable of 50, mean SCC work, DPLL mean decisions, DPLL max decisions, DPLL mean propagations, agree]; n = 200; recomputed by a unit test. */
export const TWOSAT_RECORDED: [number, number, number, number, number, number, number, number][] = [
  [0.5, 100, 50, 600, 43.58, 52, 49.36, 50],
  [0.8, 160, 50, 720, 44.52, 54, 80.18, 50],
  [1, 200, 48, 800, 37.32, 54, 103.52, 50],
  [1.2, 240, 35, 880, 22.22, 48, 107.96, 50],
  [1.5, 300, 3, 1000, 3.24, 18, 95.58, 50],
  [2, 400, 0, 1200, 2, 2, 64.78, 50],
];

const lit = (names: string[], l: number) => (l > 0 ? names[l - 1] : `¬${names[-l - 1]}`);

/** Type a 2-CNF formula and see its implication graph, components and answer. */
export function TwoSatExplorer({ initialText = TWOSAT_PRESETS[0].text }: { initialText?: string }) {
  const { t, tb } = useT();
  const [text, setText] = useState(initialText);
  const parsed = useMemo(() => parseTwoCnf(text), [text]);
  const res = useMemo(() => ("error" in parsed || !parsed.names.length ? null : solveTwoSat(parsed.names.length, parsed.clauses)), [parsed]);
  const preset = TWOSAT_PRESETS.find((p) => p.text === text);
  if ("error" in parsed || !res)
    return (
      <div className="space-y-2 border border-line p-3" data-twosat="error">
        <textarea className="h-28 w-full border border-line bg-bg p-2 font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} aria-label={t("2-CNF formula, one clause per line", "2-CNF 公式，每行一个子句")} />
        <p className="text-err text-sm">{"error" in parsed ? t(`Could not read “${parsed.error}”: write one or two literals per line, like a ∨ ¬b.`, `无法读取“${parsed.error}”：每行写一个或两个文字，如 a ∨ ¬b。`) : t("Type at least one clause.", "请至少输入一个子句。")}</p>
      </div>
    );
  const { names, clauses } = parsed;
  const n = names.length;
  const N = 2 * n;
  const R = 110,
    cx = 140,
    cy = 130;
  const pos = (i: number) => {
    const a = (2 * Math.PI * i) / N - Math.PI / 2;
    return [cx + R * Math.cos(a), cy + R * Math.sin(a)];
  };
  const bad = res.witness ? res.scc.comp[litNode(res.witness.v)] : -1;
  const big = new Set(res.scc.components.filter((c) => c.length > 1).flat());
  const modelText = res.model ? names.map((nm, i) => `${nm} = ${res.model![i + 1] ? t("true", "真") : t("false", "假")}`).join(", ") : "";
  return (
    <div className="space-y-2 border border-line p-3" data-twosat={`${n}|${clauses.length}|${res.sat ? "sat" : "unsat"}|${res.scc.components.length}|${res.scc.work}|${res.sat ? names.map((_, i) => (res.model![i + 1] ? 1 : 0)).join("") : names[res.witness!.v - 1]}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5">
          <span className="font-mono text-muted">{t("example", "示例")}</span>
          <select className={`${selectClass} max-w-full`} value={preset?.key ?? ""} onChange={(e) => setText(TWOSAT_PRESETS.find((p) => p.key === e.target.value)!.text)}>
            {!preset && <option value="">{t("your formula", "你的公式")}</option>}
            {TWOSAT_PRESETS.map((p) => (
              <option key={p.key} value={p.key}>
                {tb(p)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <textarea className="h-32 w-full border border-line bg-bg p-2 font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} aria-label={t("2-CNF formula, one clause per line", "2-CNF 公式，每行一个子句")} />
          <ul className="font-mono text-xs">
            {clauses.map((c, i) => (
              <li key={i}>
                ({c.map((l) => lit(names, l)).join(" ∨ ")}){"  "}
                <span className="text-muted">
                  ⇒ {c.length === 1 ? `${lit(names, -c[0])} → ${lit(names, c[0])}` : `${lit(names, -c[0])} → ${lit(names, c[1])}, ${lit(names, -c[1])} → ${lit(names, c[0])}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <figure className="min-w-0">
          {n <= 10 ? (
            <svg viewBox="0 0 280 260" className="w-full max-w-sm" role="img" aria-label={t("implication graph on the literals", "文字上的蕴涵图")}>
              <defs>
                <marker id="twosat-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--muted)" />
                </marker>
              </defs>
              {res.adj.map((out, v) =>
                out.map((w, k) => {
                  const [x1, y1] = pos(v),
                    [x2, y2] = pos(w);
                  if (v === w) return null;
                  const d = Math.hypot(x2 - x1, y2 - y1);
                  const sx = x1 + ((x2 - x1) * 13) / d,
                    sy = y1 + ((y2 - y1) * 13) / d,
                    ex = x2 - ((x2 - x1) * 15) / d,
                    ey = y2 - ((y2 - y1) * 15) / d;
                  const hot = res.scc.comp[v] === res.scc.comp[w] && res.scc.comp[v] === bad;
                  return <line key={`${v}-${k}`} x1={sx} y1={sy} x2={ex} y2={ey} stroke={hot ? "var(--error)" : "var(--muted)"} strokeWidth={hot ? 1.8 : 1} strokeOpacity={hot ? 0.9 : 0.6} markerEnd="url(#twosat-arrow)" />;
                }),
              )}
              {Array.from({ length: N }, (_, i) => {
                const [x, y] = pos(i);
                const l = nodeLit(i);
                const isTrue = res.model ? (l > 0 ? res.model[l] : !res.model[-l]) : null;
                return (
                  <g key={i}>
                    <circle cx={x} cy={y} r={12} fill={isTrue ? "var(--solution)" : "var(--surface)"} fillOpacity={isTrue ? 0.3 : 1} stroke={res.scc.comp[i] === bad ? "var(--error)" : big.has(i) ? "var(--accent)" : "var(--border)"} strokeWidth={res.scc.comp[i] === bad || big.has(i) ? 2 : 1} />
                    <text x={x} y={y + 3.5} textAnchor="middle" fontSize={9} fill="var(--text)" className="font-mono">
                      {lit(names, l)}
                    </text>
                  </g>
                );
              })}
            </svg>
          ) : (
            <p className="text-xs text-muted">{t("The graph is drawn for up to 10 variables.", "最多 10 个变量时才画图。")}</p>
          )}
          <figcaption className="mt-1 text-[12px] text-muted">
            {t("Each clause adds two arrows. Outlined literals share a component with others (red: a variable and its negation together); green literals are true in the model found.", "每个子句加两条箭头。加框的文字与别的文字同在一个分量中（红色：变量与其否定在一起）；绿色文字在找到的模型中为真。")}
          </figcaption>
        </figure>
      </div>
      <p className="font-mono text-xs">
        {t(`${n} variables, ${clauses.length} clauses, ${2 * n} literal nodes, ${res.adj.reduce((s, a) => s + a.length, 0)} arrows; Tarjan found ${res.scc.components.length} strongly connected component${res.scc.components.length === 1 ? "" : "s"} in ${res.scc.work} steps`, `${n} 个变量，${clauses.length} 个子句，${2 * n} 个文字节点，${res.adj.reduce((s, a) => s + a.length, 0)} 条箭头；Tarjan 算法用 ${res.scc.work} 步找到 ${res.scc.components.length} 个强连通分量`)}
      </p>
      {res.sat ? (
        <p className="text-sm">
          {t(`Satisfiable. No variable shares a component with its negation, so the component order gives a model: ${modelText}.`, `可满足。没有变量与其否定同在一个分量中，所以分量的次序给出一个模型：${modelText}。`)}
          {res.forced.length
            ? t(` Some literals imply their own negation and so must be false in every model: ${res.forced.map((l) => lit(names, l)).join(", ")}.`, ` 有些文字蕴涵自己的否定，所以在每个模型中都必须为假：${res.forced.map((l) => lit(names, l)).join("、")}。`)
            : ""}
        </p>
      ) : (
        <p className="text-sm">
          {t(
            `Unsatisfiable: ${names[res.witness!.v - 1]} and ¬${names[res.witness!.v - 1]} are in the same component. ${res.witness!.toNeg.map((l) => lit(names, l)).join(" → ")} shows ${names[res.witness!.v - 1]} cannot be true, and ${res.witness!.toPos.map((l) => lit(names, l)).join(" → ")} shows it cannot be false.`,
            `不可满足：${names[res.witness!.v - 1]} 与 ¬${names[res.witness!.v - 1]} 在同一个分量中。${res.witness!.toNeg.map((l) => lit(names, l)).join(" → ")} 说明 ${names[res.witness!.v - 1]} 不能为真，${res.witness!.toPos.map((l) => lit(names, l)).join(" → ")} 说明它不能为假。`,
          )}
        </p>
      )}
    </div>
  );
}

/** Random 2-SAT around the threshold, against DPLL. */
export function TwoSatTable() {
  const { t } = useT();
  return (
    <div className="space-y-2" data-twosat-table={TWOSAT_RECORDED.map((r) => `${r[0]}:${r[2]}/${r[3]}/${r[5]}`).join(" ")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("clauses / variables", "子句数 / 变量数")}</th>
              <th className="pr-3 font-normal">{t("clauses", "子句数")}</th>
              <th className="pr-3 font-normal">{t("satisfiable", "可满足")}</th>
              <th className="pr-3 font-normal">{t("SCC steps", "强连通分量步数")}</th>
              <th className="pr-3 font-normal">{t("DPLL decisions (mean / max)", "DPLL 决策（平均 / 最多）")}</th>
              <th className="pr-3 font-normal">{t("DPLL propagations", "DPLL 传播")}</th>
              <th className="font-normal">{t("same answer", "答案一致")}</th>
            </tr>
          </thead>
          <tbody>
            {TWOSAT_RECORDED.map((r) => (
              <tr key={r[0]} className="border-t border-line">
                <td className="pr-3">{r[0]}</td>
                <td className="pr-3">{r[1]}</td>
                <td className="pr-3">
                  {r[2]} / {TWOSAT_SEEDS}
                </td>
                <td className="pr-3">{r[3]}</td>
                <td className="pr-3">
                  {r[4]} / {r[5]}
                </td>
                <td className="pr-3">{r[6]}</td>
                <td>
                  {r[7]} / {TWOSAT_SEEDS}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t(`${TWOSAT_SEEDS} seeded random formulas per row with ${TWOSAT_N} variables, each clause on two distinct variables with random signs; every model found is checked against every clause`, `每行 ${TWOSAT_SEEDS} 个带种子的随机公式，${TWOSAT_N} 个变量，每个子句含两个不同变量、符号随机；找到的每个模型都对每个子句做了检查`)}</p>
      <p className="text-sm">
        {t(
          "Random 2-SAT has its own threshold at one clause per variable: below it almost every formula is satisfiable, above it almost none. The implication-graph method takes exactly 2n + 2m steps on every formula, satisfiable or not, so its cost grows in a straight line with the clauses. DPLL agrees on every formula and is also cheap here, because unit propagation on two-literal clauses follows exactly the implication arrows; what the component method adds is a guarantee of linear time whatever the formula, and a short certificate when the answer is no. Neither carries over to 3-SAT, where no polynomial algorithm is known and DPLL's work peaks near 4.26 clauses per variable (see the phase-transition experiment above).",
          "随机 2-SAT 有自己的阈值，即每个变量一个子句：低于它几乎每个公式都可满足，高于它几乎没有。蕴涵图方法在每个公式上恰好用 2n + 2m 步，无论是否可满足，所以它的代价随子句数线性增长。DPLL 在每个公式上答案一致，在这里也很便宜，因为在两文字子句上做单元传播恰好就是沿蕴涵箭头走；分量方法多给的是一个保证：无论什么公式都是线性时间，并且在答案为否时给出简短的证书。两者都不能推广到 3-SAT：那里没有已知的多项式算法，DPLL 的工作量在每个变量约 4.26 个子句附近达到峰值（见上面的相变实验）。",
        )}
      </p>
    </div>
  );
}

/** 2-SAT through the implication graph. */
export function TwoSatLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const chain = useMemo(() => {
    const p = parseTwoCnf(TWOSAT_PRESETS[0].text);
    if ("error" in p) throw new Error(p.error);
    return solveTwoSat(p.names.length, p.clauses);
  }, []);
  return (
    <div className="space-y-3 border-t border-line pt-4" data-twosat-lab>
      <h3 className="font-medium">{t("2-SAT in linear time: the implication graph", "线性时间的 2-SAT：蕴涵图（implication graph）")}</h3>
      <p className="text-sm">
        {t(
          "When every clause has at most two literals, satisfiability stops being hard. A clause (x ∨ y) says: if x is false then y must be true, and if y is false then x must be true, two implications ¬x → y and ¬y → x. Following arrows chains these forced choices. If some x can reach ¬x and ¬x can reach x, both values of x lead to a contradiction, so the formula is unsatisfiable; this is exactly x and ¬x lying in one strongly connected component. Otherwise a model can be read off the components in topological order. Tarjan's algorithm finds all the components in one depth-first pass.",
          "当每个子句最多含两个文字时，可满足性就不再困难。子句 (x ∨ y) 是说：如果 x 为假，则 y 必须为真；如果 y 为假，则 x 必须为真，即两条蕴涵 ¬x → y 和 ¬y → x。沿箭头走就把这些被迫的选择串了起来。如果某个 x 能到达 ¬x，而 ¬x 也能到达 x，那么 x 取哪个值都会导致矛盾，公式不可满足；这正是 x 与 ¬x 在同一个强连通分量（strongly connected component）中。否则可以按分量的拓扑序读出一个模型。Tarjan 算法用一次深度优先遍历找出全部分量。",
        )}
      </p>
      <TwoSatExplorer />
      <Predict
        question={{
          en: "In the implication graph of a 2-CNF formula there is a path from a to ¬a, but no path from ¬a back to a. What does that tell you?",
          zh: "在一个 2-CNF 公式的蕴涵图中，有一条从 a 到 ¬a 的路径，但没有从 ¬a 回到 a 的路径。这说明什么？",
        }}
        options={[
          { en: "The formula is unsatisfiable", zh: "公式不可满足" },
          { en: "a must be false in every model", zh: "在每个模型中 a 都必须为假" },
          { en: "a must be true in every model", zh: "在每个模型中 a 都必须为真" },
        ]}
        answer={chain.sat && chain.model && !chain.model[1] ? 1 : 0}
        explanation={{
          en: "a must be false. Setting a true would force ¬a true along the path, a contradiction, so a is false; nothing forces ¬a to make a true, so the formula can still be satisfiable. The first example is like this: a → b → c → ¬a, and a model sets a false. Unsatisfiability needs paths both ways.",
          zh: "a 必须为假。令 a 为真会沿路径迫使 ¬a 为真，产生矛盾，所以 a 为假；而没有什么迫使 ¬a 推出 a，所以公式仍可能可满足。第一个示例就是这样：a → b → c → ¬a，模型令 a 为假。不可满足需要两个方向都有路径。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <TwoSatTable />}
    </div>
  );
}
