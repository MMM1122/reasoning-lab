"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { eliminate, elimProblem, ELIM_ORDERS, ELIM_PROBLEMS, type ElimOrder, type ElimProblem } from "@/lib/algorithms/cspElim";

/** elimTable(): largest join and total rows of all joins per order; recomputed by a unit test. */
export const CSP_ELIM_RECORDED: { problem: ElimProblem; solvable: boolean; byOrder: Record<ElimOrder, [number, number]> }[] = [
  { problem: "australia", solvable: true, byOrder: { given: [24, 72], minDegree: [12, 60], minFill: [12, 60], maxDegree: [96, 192] } },
  { problem: "australia2", solvable: false, byOrder: { given: [2, 4], minDegree: [2, 4], minFill: [2, 4], maxDegree: [2, 4] } },
  { problem: "schedule", solvable: true, byOrder: { given: [162, 262], minDegree: [36, 109], minFill: [36, 105], maxDegree: [180, 475] } },
  { problem: "queens4", solvable: true, byOrder: { given: [28, 38], minDegree: [28, 38], minFill: [28, 38], maxDegree: [28, 38] } },
  { problem: "queens6", solvable: true, byOrder: { given: [5768, 6616], minDegree: [5768, 6616], minFill: [5768, 6616], maxDegree: [5768, 6616] } },
];

const fmt = (n: number) => n.toLocaleString("en-US");
const SHOW_ROWS = 12;

export const elimOrderName = (o: ElimOrder, t: (en: string, zh: string) => string) =>
  o === "given" ? t("the problem's own order", "问题本身的顺序") : o === "minDegree" ? t("min-degree", "最小度（min-degree）") : o === "minFill" ? t("min-fill", "最小填充（min-fill）") : t("max-degree (bad on purpose)", "最大度（故意选差的）");

export const elimProblemName = (p: ElimProblem, t: (en: string, zh: string) => string) =>
  p === "australia" ? t("Australia map, 3 colours", "澳大利亚地图，3 种颜色") : p === "australia2" ? t("Australia map, 2 colours", "澳大利亚地图，2 种颜色") : p === "schedule" ? t("course timetable, 4 slots", "课程时间表，4 个时段") : p === "queens4" ? t("4-queens", "4 皇后") : t("6-queens", "6 皇后");

/** Variable elimination for CSPs: join the constraints on a variable, project it out, repeat. */
export function CspElimLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const aus = CSP_ELIM_RECORDED[0].byOrder;
  return (
    <div className="space-y-3" data-cspelim-lab>
      <p className="text-sm">
        {t(
          "Search assigns variables one at a time; variable elimination removes them one at a time instead. To eliminate X, join every relation that mentions X into one relation R_X, whose rows are the assignments to X and its neighbours that satisfy all of them, then project X out: keep each assignment to the neighbours that some value of X can extend. The new relation replaces the old ones, and X is gone without losing any solution. When every variable is gone, a non-empty final relation means the problem has a solution, and going back through the joins in reverse, giving each variable a value that agrees with the ones already chosen, recovers one. The cost is the size of the joins, which depends on the order: eliminating a variable with many neighbours creates a relation over all of them.",
          "搜索一次给一个变量赋值；变量消元（variable elimination）则一次消去一个变量。要消去 X，把所有提到 X 的关系连接（join）成一个关系 R_X，它的每一行是 X 及其邻居满足所有这些关系的一种赋值，然后把 X 投影（project）掉：保留邻居的每一种能被 X 的某个值扩展的赋值。新关系取代旧关系，X 消失了而没有丢掉任何解。所有变量都消去后，最后的关系非空就说明问题有解；再按相反顺序回溯各次连接，给每个变量一个与已选值一致的值，就得到一个解。代价是连接的规模，它取决于顺序：消去一个邻居很多的变量会产生一个涵盖所有这些邻居的关系。",
        )}
      </p>
      <ElimExplorer />
      <Predict
        question={{
          en: `Australia with three colours. With the min-degree order the largest join has ${aus.minDegree[0]} rows. How large is it if SA, which borders five regions, is eliminated first and the rest follow by highest degree?`,
          zh: `三种颜色的澳大利亚地图。按最小度顺序，最大的连接有 ${aus.minDegree[0]} 行。如果先消去与五个地区相邻的 SA，其余按最大度依次消去，最大的连接有多大？`,
        }}
        options={[
          { en: `About the same (${aus.minDegree[0]} or so)`, zh: `差不多（${aus.minDegree[0]} 行左右）` },
          { en: "About twice as large", zh: "约两倍" },
          { en: "Eight times or more", zh: "八倍或更多" },
        ]}
        answer={aus.maxDegree[0] >= 8 * aus.minDegree[0] ? 2 : aus.maxDegree[0] >= 1.5 * aus.minDegree[0] ? 1 : 0}
        explanation={{
          en: `${aus.maxDegree[0]} rows, ${aus.maxDegree[0] / aus.minDegree[0]} times as many. Joining SA's five constraints makes a relation over SA, WA, NT, Q, NSW and V: every colouring of the six in which SA differs from the other five, 3 × 2⁵ = ${3 * 32} rows. Min-degree first removes T, which touches nothing, then WA with two neighbours, and never joins more than three regions at once. Both orders find that the map can be coloured.`,
          zh: `${aus.maxDegree[0]} 行，是 ${aus.maxDegree[0] / aus.minDegree[0]} 倍。连接 SA 的五个约束得到一个涵盖 SA、WA、NT、Q、NSW 和 V 的关系：六个地区中 SA 与其他五个都不同的每种着色，3 × 2⁵ = ${3 * 32} 行。最小度顺序先去掉不与任何地区相邻的 T，再去掉只有两个邻居的 WA，一次从不连接超过三个地区。两种顺序都发现地图可以着色。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <ElimCspTable />}
    </div>
  );
}

/** One elimination run, step by step: the relations joined, the join, and what is left. */
export function ElimExplorer({ initialProblem = "australia", initialOrder = "given", initialStep = 1 }: { initialProblem?: ElimProblem; initialOrder?: ElimOrder; initialStep?: number }) {
  const { t } = useT();
  const [problem, setProblem] = useState<ElimProblem>(initialProblem);
  const [order, setOrder] = useState<ElimOrder>(initialOrder);
  const [at, setAt] = useState(initialStep);
  const run = useMemo(() => eliminate(elimProblem(problem), order), [problem, order]);
  const n = run.steps.length;
  const k = Math.min(Math.max(at, 1), n);
  const step = run.steps[k - 1];
  const last = k === n;
  const join = step.join;
  return (
    <div className="space-y-2 border border-line p-3" data-cspelim={`${problem}|${order}|${k}/${n}|${step.variable}|${join.rows.length}|${step.result.rows.length}|${run.solvable ? "solvable" : "none"}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("problem", "问题")}</span>
          <select className={selectClass} value={problem} onChange={(e) => { setProblem(e.target.value as ElimProblem); setAt(1); }}>
            {ELIM_PROBLEMS.map((p) => (
              <option key={p} value={p}>
                {elimProblemName(p, t)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("elimination order", "消元顺序")}</span>
          <select className={selectClass} value={order} onChange={(e) => { setOrder(e.target.value as ElimOrder); setAt(1); }}>
            {ELIM_ORDERS.map((o) => (
              <option key={o} value={o}>
                {elimOrderName(o, t)}
              </option>
            ))}
          </select>
        </label>
        <div className="w-44">
          <Slider label={t("step", "步")} value={k} min={1} max={n} onChange={setAt} />
        </div>
      </div>
      <p className="font-mono text-xs">
        <span className="text-muted">{t("order", "顺序")}: </span>
        {run.order.map((v, i) => (
          <span key={v} className={i === k - 1 ? "text-warn" : i < k - 1 ? "text-muted line-through" : ""}>
            {v}
            {i < run.order.length - 1 ? " → " : ""}
          </span>
        ))}
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1 font-mono text-xs">
          <p className="text-muted">{t(`relations before step ${k} (scope: rows)`, `第 ${k} 步之前的关系（范围：行数）`)}</p>
          <ul className="space-y-0.5">
            {step.before.map((r, i) => {
              const on = r.scope.includes(step.variable);
              return (
                <li key={i} className={on ? "text-warn" : ""}>
                  {r.scope.length ? r.scope.join(", ") : t("(empty scope)", "（空范围）")}: {fmt(r.size)}
                  {on ? t(" ← joined", " ← 参与连接") : ""}
                </li>
              );
            })}
          </ul>
        </div>
        <div className="min-w-0 space-y-1 font-mono text-xs">
          <p className="text-muted">{t(`R_${step.variable}: the join, ${fmt(join.rows.length)} rows${join.rows.length > SHOW_ROWS ? `, first ${SHOW_ROWS} shown` : ""}`, `R_${step.variable}：连接结果，${fmt(join.rows.length)} 行${join.rows.length > SHOW_ROWS ? `，显示前 ${SHOW_ROWS} 行` : ""}`)}</p>
          <div className="overflow-x-auto">
            <table className="min-w-max">
              <thead>
                <tr className="text-left text-muted">
                  {join.scope.map((v) => (
                    <th key={v} className={`pr-3 font-normal ${v === step.variable ? "text-warn" : ""}`}>
                      {v}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {join.rows.slice(0, SHOW_ROWS).map((row, i) => (
                  <tr key={i} className="border-t border-line">
                    {row.map((x, j) => (
                      <td key={j} className={`pr-3 ${join.scope[j] === step.variable ? "text-muted" : ""}`}>
                        {x}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <p className="text-sm">
        {t(
          `Step ${k} of ${n}: eliminate ${step.variable}. ${step.joined.length} ${step.joined.length === 1 ? "relation mentions" : "relations mention"} it; their join has ${fmt(join.rows.length)} rows over ${join.scope.join(", ")}. Projecting ${step.variable} out leaves ${fmt(step.result.rows.length)} ${step.result.rows.length === 1 ? "row" : "rows"} over ${step.result.scope.length ? step.result.scope.join(", ") : "no variables"}${step.result.scope.length === 0 ? (step.result.rows.length ? ", the empty assignment, which means what came before can be extended" : ": nothing can be extended") : ""}. ${last ? (run.solvable ? `Every variable is gone and no relation is empty, so the problem has a solution. Going back through the joins in reverse gives ${Object.entries(run.solution!).sort(([a], [b]) => run.order.indexOf(a) - run.order.indexOf(b)).map(([v, x]) => `${v} = ${x}`).join(", ")}.` : "Every variable is gone and a relation is empty, so the problem has no solution.") : ""}`,
          `第 ${k} 步（共 ${n} 步）：消去 ${step.variable}。有 ${step.joined.length} 个关系提到它；它们的连接在 ${join.scope.join("、")} 上有 ${fmt(join.rows.length)} 行。把 ${step.variable} 投影掉后，${step.result.scope.length ? `在 ${step.result.scope.join("、")} 上` : "在空的变量集上"}剩下 ${fmt(step.result.rows.length)} 行${step.result.scope.length === 0 ? (step.result.rows.length ? "，即空赋值，说明前面的部分可以扩展" : "：没有任何东西可以扩展") : ""}。${last ? (run.solvable ? `所有变量都已消去且没有关系为空，所以问题有解。按相反顺序回溯各次连接得到 ${Object.entries(run.solution!).sort(([a], [b]) => run.order.indexOf(a) - run.order.indexOf(b)).map(([v, x]) => `${v} = ${x}`).join("，")}。` : "所有变量都已消去且有关系为空，所以问题无解。") : ""}`,
        )}
      </p>
    </div>
  );
}

/** The recorded largest joins by order. */
export function ElimCspTable() {
  const { t } = useT();
  const sched = CSP_ELIM_RECORDED.find((r) => r.problem === "schedule")!.byOrder;
  return (
    <div className="space-y-2" data-cspelim-table={CSP_ELIM_RECORDED.map((r) => `${r.problem}:${ELIM_ORDERS.map((o) => r.byOrder[o].join("/")).join(",")}`).join(" ")}>
      <p className="font-mono text-[11px] text-muted">{t("rows in the largest join R_X, and in all joins together, for each elimination order", "每种消元顺序下最大连接 R_X 的行数，以及所有连接的总行数")}</p>
      <div className="overflow-x-auto">
        <table className="min-w-max font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("problem", "问题")}</th>
              <th className="pr-3 font-normal">{t("solvable", "有解")}</th>
              {ELIM_ORDERS.map((o) => (
                <th key={o} className="pr-3 font-normal">
                  {elimOrderName(o, t)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {CSP_ELIM_RECORDED.map((r) => (
              <tr key={r.problem} className="border-t border-line">
                <td className="pr-3">{elimProblemName(r.problem, t)}</td>
                <td className="pr-3">{r.solvable ? t("yes", "是") : t("no", "否")}</td>
                {ELIM_ORDERS.map((o) => (
                  <td key={o} className="pr-3">
                    {fmt(r.byOrder[o][0])} ({fmt(r.byOrder[o][1])})
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          `The order changes the work, never the answer. On the timetable the problem's own order starts with AI, which has four neighbours, and its largest join has ${sched.given[0]} rows; min-degree and min-fill keep it to ${sched.minDegree[0]}. On n-queens every pair of queens is constrained, so the constraint graph is complete, every order is the same, and the first join already covers all the queens: ${fmt(CSP_ELIM_RECORDED[4].byOrder.given[0])} rows for 6-queens. That is the general picture: variable elimination is efficient when the constraint graph is sparse and tree-like (its cost is exponential only in the treewidth, one less than the number of variables in the largest join that the best order creates), and hopeless on dense graphs, where search with propagation does far better. Finding the best order is itself NP-hard; min-degree and min-fill are the usual greedy guesses.`,
          `顺序改变的是工作量，而不是答案。在课程表上，问题本身的顺序从有四个邻居的 AI 开始，最大连接有 ${sched.given[0]} 行；最小度和最小填充把它控制在 ${sched.minDegree[0]} 行。在 n 皇后上每对皇后之间都有约束，所以约束图是完全图，每种顺序都一样，第一次连接就已涵盖所有皇后：6 皇后有 ${fmt(CSP_ELIM_RECORDED[4].byOrder.given[0])} 行。这就是总体情况：约束图稀疏且接近树时变量消元很高效（其代价只在树宽（treewidth）上呈指数增长，树宽等于最佳顺序产生的最大连接所含变量数减一），在稠密图上则毫无希望，那里带传播的搜索好得多。找到最佳顺序本身是 NP 困难的；最小度和最小填充是常用的贪心猜测。`,
        )}
      </p>
    </div>
  );
}
