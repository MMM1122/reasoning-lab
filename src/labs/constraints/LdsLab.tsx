"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { ldsInstance, ldsSeed, runMethod, LDS_BUDGETS, LDS_METHODS, LDS_SEEDS, dfsSearch, ldsSearch, type LdsMethod, type LdsRow } from "@/lib/algorithms/lds";
import { BoardView, GraphView } from "./BreakoutLab";

/** ldsRows() (recomputed by a unit test). */
export const LDS_RECORDED: LdsRow[] = [
  { problem: "queens12", seeds: 30, methods: [{ method: "dfs", within: [28, 30, 30, 30], median: 222 }, { method: "lds", within: [17, 29, 30, 30], median: 241 }, { method: "ldsRank", within: [21, 30, 30, 30], median: 194 }] },
  { problem: "queens20", seeds: 30, methods: [{ method: "dfs", within: [10, 25, 29, 30], median: 458 }, { method: "lds", within: [0, 6, 22, 30], median: 1770 }, { method: "ldsRank", within: [7, 17, 25, 30], median: 754 }] },
  { problem: "colour30", seeds: 30, methods: [{ method: "dfs", within: [29, 30, 30, 30], median: 37 }, { method: "lds", within: [30, 30, 30, 30], median: 71 }, { method: "ldsRank", within: [30, 30, 30, 30], median: 64 }] },
  { problem: "colour60", seeds: 30, methods: [{ method: "dfs", within: [15, 24, 27, 30], median: 232 }, { method: "lds", within: [12, 18, 25, 30], median: 510 }, { method: "ldsRank", within: [12, 21, 27, 30], median: 388 }] },
  { problem: "colour100", seeds: 30, methods: [{ method: "dfs", within: [2, 3, 10, 27], median: 5821 }, { method: "lds", within: [2, 5, 5, 16], median: 4142 }, { method: "ldsRank", within: [2, 3, 7, 18], median: 4215 }] },
];

const methodLabel = (t: (en: string, zh: string) => string, m: LdsMethod) =>
  m === "dfs" ? t("depth-first backtracking", "深度优先回溯") : m === "lds" ? t("limited discrepancy search", "有限偏离搜索") : t("limited discrepancy, counted by rank", "有限偏离，按名次计数");
const problemLabel = (t: (en: string, zh: string) => string, p: string) => {
  const n = p.replace(/\D+/, "");
  return p.startsWith("queens") ? t(`${n}-queens`, `${n} 皇后`) : t(`colouring, ${n} vertices`, `着色，${n} 个顶点`);
};

/** Limited discrepancy search: trust the heuristic, and go against it a few times before going against it often. */
export function LdsLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const row = LDS_RECORDED.find((r) => r.problem === "queens20")!;
  const bi = LDS_BUDGETS.indexOf(1000);
  const dfs = row.methods.find((m) => m.method === "dfs")!;
  const lds = row.methods.find((m) => m.method === "lds")!;
  const diff = dfs.within[bi] - lds.within[bi];
  const answer = diff >= 5 ? 2 : diff <= -5 ? 0 : 1;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-lds-lab>
      <h3 className="font-medium">{t("Trusting the heuristic: limited discrepancy search", "信任启发式：有限偏离搜索")}</h3>
      <p className="text-sm">
        {t(
          "Depth-first backtracking with a good value ordering usually follows the heuristic, but when the heuristic's first choice near the root is wrong, it only finds out after exhausting the whole subtree below it. Limited discrepancy search takes a different bet: most wrong turns are few. It runs iterations. Iteration 0 follows the heuristic all the way down; iteration k explores every path that goes against the heuristic at most k times, trying the discrepancies near the root first. A single early mistake is then repaired in iteration 1, however deep the tree.",
          "带好的取值顺序的深度优先回溯通常跟着启发式走，但当启发式在靠近根的第一选择错了时，它要把下面整棵子树搜完才会发现。有限偏离搜索（limited discrepancy search）下了不同的赌注：错误的转向大多只有几次。它分轮运行。第 0 轮一路跟着启发式；第 k 轮探索所有最多违背启发式 k 次的路径，先尝试靠近根的偏离。于是不管树有多深，一个早期错误都会在第 1 轮得到修正。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `After Harvey and Ginsberg, "Limited discrepancy search" (IJCAI 1995). Both searches use forward checking, a fixed variable order (columns for n-queens, highest degree first for colouring) and least-constraining-value ordering, with ties broken by a seeded random ranking, so each of the ${LDS_SEEDS} seeds gives a different heuristic of the same quality. Taking any value but the first is one discrepancy; the third variant counts by rank instead (the third value costs two). Nodes are assignments tried, and each limited discrepancy iteration counts the nodes it repeats from earlier iterations. Colouring draws a new planted 3-colouring with 2.3 edges per vertex for each seed.`,
          `参照 Harvey 和 Ginsberg 的《Limited discrepancy search》（IJCAI 1995）。两种搜索都用前向检查、固定的变量顺序（n 皇后按列，着色按度数从高到低）和最少约束值排序，平局由带种子的随机排名打破，所以 ${LDS_SEEDS} 个种子各给出一个质量相同但不同的启发式。取第一个以外的任何值算一次偏离；第三种变体改为按名次计数（第三个值算两次）。节点数是尝试的赋值数，每轮有限偏离搜索都计入它重复前几轮的节点。着色为每个种子抽一个新的植入 3 着色图，每个顶点 2.3 条边。`,
        )}
      </p>
      <LdsExplorer />
      <Predict
        question={{
          en: `On 20-queens, which solves more of the ${row.seeds} seeds within 1,000 nodes: depth-first backtracking or limited discrepancy search?`,
          zh: `在 20 皇后上，在 1,000 个节点以内，深度优先回溯和有限偏离搜索哪个解出的种子更多（共 ${row.seeds} 个）？`,
        }}
        options={[
          { en: "Limited discrepancy search, clearly", zh: "有限偏离搜索，明显更多" },
          { en: "About the same", zh: "差不多" },
          { en: "Depth-first backtracking, clearly", zh: "深度优先回溯，明显更多" },
        ]}
        answer={answer}
        explanation={{
          en: `Depth-first backtracking solves ${dfs.within[bi]} and limited discrepancy search ${lds.within[bi]} (median nodes ${dfs.median} against ${lds.median}). With forward checking and this ordering, depth-first search rarely has to back up far: its mistakes are cheap to undo. Limited discrepancy search pays for its bet. A column has up to 20 values, so one discrepancy allows 19 alternatives at each of 20 levels, and every iteration starts again from the root. Counting discrepancies by rank narrows iteration 1 to the second-best value at each level and recovers about half of the gap.`,
          zh: `深度优先回溯解出 ${dfs.within[bi]} 个，有限偏离搜索 ${lds.within[bi]} 个（节点数中位数 ${dfs.median} 对 ${lds.median}）。有前向检查和这种排序时，深度优先搜索很少需要退回很远：它的错误撤销起来代价很小。有限偏离搜索要为它的赌注买单。一列最多有 20 个值，所以一次偏离允许在 20 层中的每一层尝试 19 个替代值，而且每一轮都从根重新开始。按名次计数偏离会把第 1 轮收窄到每层的次优值，挽回了大约一半的差距。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <LdsTable />}
    </div>
  );
}

const LDS_EXPLORER = ["queens12", "queens20", "colour30", "colour60"];

export function LdsExplorer({ initialProblem = "queens12", initialMethod = "lds" as LdsMethod, initialSeed = 0 }: { initialProblem?: string; initialMethod?: LdsMethod; initialSeed?: number }) {
  const { t } = useT();
  const [problem, setProblem] = useState(initialProblem);
  const [method, setMethod] = useState<LdsMethod>(initialMethod);
  const [s, setS] = useState(initialSeed);
  const { csp, order } = ldsInstance(problem, s);
  const budget = LDS_BUDGETS[LDS_BUDGETS.length - 1];
  const r = runMethod(method, problem, s);
  const other = method === "dfs" ? ldsSearch(csp, ldsSeed(s), budget, order) : dfsSearch(csp, ldsSeed(s), budget, order);
  const iters = method === "dfs" ? [] : ldsSearch(csp, ldsSeed(s), budget, order, undefined, false, method === "lds" ? "one" : "rank").perIteration;
  const queens = problem.startsWith("queens");
  const outcome = r.solution ? t(`solution after ${r.nodes} nodes and ${r.leaves} leaves`, `在 ${r.nodes} 个节点、${r.leaves} 个叶子后找到解`) : t(`no solution within ${budget} nodes`, `${budget} 个节点内没有找到解`);
  const cmp = method === "dfs" ? t("limited discrepancy search", "有限偏离搜索") : t("depth-first backtracking", "深度优先回溯");
  return (
    <div className="space-y-2 border border-line p-3" data-lds={`${problem}|${method}|${s + 1}|${r.solution ? r.nodes : "-"},${r.iteration ?? "-"}|${other.solution ? other.nodes : "-"}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("discrepancy problem", "偏离搜索问题")}</span>
          <select className={`${selectClass} max-w-full`} value={problem} onChange={(e) => setProblem(e.target.value)}>
            {LDS_EXPLORER.map((p) => (
              <option key={p} value={p}>
                {problemLabel(t, p)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("tree search method", "树搜索方法")}</span>
          <select className={`${selectClass} max-w-full`} value={method} onChange={(e) => setMethod(e.target.value as LdsMethod)}>
            {LDS_METHODS.map((m) => (
              <option key={m} value={m}>
                {methodLabel(t, m)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="min-w-48">
        <Slider label={t("heuristic seed", "启发式种子")} value={s} min={0} max={LDS_SEEDS - 1} onChange={setS} format={(v) => t(`${v + 1} of ${LDS_SEEDS}`, `第 ${v + 1} 个，共 ${LDS_SEEDS} 个`)} />
      </div>
      <p className="text-sm">
        {t(
          `${methodLabel(t, method)}: ${outcome}${r.iteration !== undefined ? ` in iteration ${r.iteration}` : ""}. On the same heuristic, ${cmp} needs ${other.solution ? `${other.nodes} nodes` : `more than ${budget} nodes`}.`,
          `${methodLabel(t, method)}：${outcome}${r.iteration !== undefined ? `，在第 ${r.iteration} 轮` : ""}。用同一个启发式，${cmp}需要 ${other.solution ? `${other.nodes} 个节点` : `超过 ${budget} 个节点`}。`,
        )}
      </p>
      {iters.length > 0 && (
        <ol className="list-none font-mono text-[11px] text-muted">
          {iters.map((x, k) => (
            <li key={k}>{t(`iteration ${k}: ${x.nodes} node${x.nodes === 1 ? "" : "s"}, ${x.leaves} ${x.leaves === 1 ? "leaf" : "leaves"}`, `第 ${k} 轮：${x.nodes} 个节点，${x.leaves} 个叶子`)}</li>
          ))}
        </ol>
      )}
      {r.solution && (
        <figure className="space-y-1">
          {queens ? <BoardView n={csp.n} a={r.solution} csp={csp} label={t("the solution found", "找到的解")} /> : <GraphView csp={csp} a={r.solution} w={csp.pairs.map(() => 1)} label={t("the colouring found", "找到的着色")} />}
          <figcaption className="max-w-[20rem] font-mono text-[11px] text-muted">{t("the solution this method found", "这种方法找到的解")}</figcaption>
        </figure>
      )}
    </div>
  );
}

export function LdsTable({ rows = LDS_RECORDED }: { rows?: LdsRow[] }) {
  const { t } = useT();
  const big = LDS_BUDGETS[LDS_BUDGETS.length - 1];
  const c100 = (m: LdsMethod) => rows.find((r) => r.problem === "colour100")!.methods.find((x) => x.method === m)!.within[LDS_BUDGETS.length - 1];
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  return (
    <div className="space-y-2" data-lds-table={rows.map((r) => `${r.problem}/${r.methods.map((m) => m.within.join(":")).join(",")}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Limited discrepancy search table", "有限偏离搜索表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-36`}>{t("problem", "问题")}</th>
              {LDS_METHODS.map((m) => (
                <th key={m} className={head}>
                  {t(`${methodLabel(t, m)}: solved within ${LDS_BUDGETS.join(" / ")} nodes (median)`, `${methodLabel(t, m)}：在 ${LDS_BUDGETS.join(" / ")} 个节点内解出（中位数）`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.problem} className="border-t border-line">
                <td className={cell}>{problemLabel(t, r.problem)}</td>
                {r.methods.map((m) => (
                  <td key={m.method} className={cell}>{`${m.within.join(" / ")} (${m.median ?? "–"})`}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${LDS_SEEDS} seeds per row; the median is over the runs solved within ${LDS_BUDGETS[LDS_BUDGETS.length - 1]} nodes.`,
          `每行 ${LDS_SEEDS} 个种子；中位数在 ${LDS_BUDGETS[LDS_BUDGETS.length - 1]} 个节点内解出的运行上计算。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `Here depth-first backtracking is never clearly beaten. Limited discrepancy search counting one per discrepancy falls furthest behind on 20-queens, where the branching is widest. On the 30- and 60-vertex colourings the gap is small, and counting by rank helps a little on most rows; at 100 vertices depth-first search solves ${c100("dfs")} seeds within ${big} nodes against ${c100("lds")} and ${c100("ldsRank")}. The argument for limited discrepancy search assumes a heuristic that rarely errs on trees close to binary; with forward checking and a good ordering, depth-first search already undoes most of its mistakes cheaply, and the repeated iterations cost more than they save. Heavy tails remain for both: on 100-vertex colourings some seeds need more than ${big} nodes whichever method runs.`,
          `在这里深度优先回溯从未被明显击败。每次偏离算一次的有限偏离搜索在分支最宽的 20 皇后上落后最多。在 30 和 60 个顶点的着色上差距很小，按名次计数在多数行上略有帮助；在 100 个顶点上，深度优先搜索在 ${big} 个节点内解出 ${c100("dfs")} 个种子，另两种为 ${c100("lds")} 和 ${c100("ldsRank")} 个。有限偏离搜索的论证假设启发式很少出错、树接近二叉；有前向检查和好的排序时，深度优先搜索已经能低成本地撤销大多数错误，而重复的各轮花费多于节省。两者都仍有重尾：在 100 个顶点的着色上，无论用哪种方法，有些种子都需要超过 ${big} 个节点。`,
        )}
      </p>
    </div>
  );
}
