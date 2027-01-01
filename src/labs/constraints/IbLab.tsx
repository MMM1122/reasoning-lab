"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { ibSearch, type IbMethod, type IbRow } from "@/lib/algorithms/broadening";
import { dfsSearch, ldsInstance, ldsSeed, LDS_BUDGETS, LDS_PROBLEMS, LDS_SEEDS } from "@/lib/algorithms/lds";
import { LDS_RECORDED } from "./LdsLab";

/** ibRows() (recomputed by a unit test). */
export const IB_RECORDED: IbRow[] = [
  { problem: "queens12", seeds: 30, breadth2: 30, cutShare: 0.337, methods: [{ method: "ib", within: [30, 30, 30, 30], median: 78 }, { method: "random", within: [29, 30, 30, 30], median: 29 }, { method: "doubling", within: [30, 30, 30, 30], median: 29 }] },
  { problem: "queens20", seeds: 30, breadth2: 30, cutShare: 0.32, methods: [{ method: "ib", within: [16, 25, 30, 30], median: 247 }, { method: "random", within: [27, 30, 30, 30], median: 45 }, { method: "doubling", within: [30, 30, 30, 30], median: 45 }] },
  { problem: "colour30", seeds: 30, breadth2: 30, cutShare: 0.062, methods: [{ method: "ib", within: [29, 30, 30, 30], median: 37 }, { method: "random", within: [30, 30, 30, 30], median: 42 }, { method: "doubling", within: [30, 30, 30, 30], median: 42 }] },
  { problem: "colour60", seeds: 30, breadth2: 28, cutShare: 0.036, methods: [{ method: "ib", within: [14, 23, 27, 30], median: 328 }, { method: "random", within: [15, 23, 25, 30], median: 297 }, { method: "doubling", within: [13, 23, 26, 30], median: 380 }] },
  { problem: "colour100", seeds: 30, breadth2: 24, cutShare: 0.059, methods: [{ method: "ib", within: [2, 5, 11, 25], median: 3773 }, { method: "random", within: [2, 5, 9, 25], median: 3921 }, { method: "doubling", within: [0, 2, 10, 22], median: 5672 }] },
];

const EXPLORER_BUDGET = LDS_BUDGETS[LDS_BUDGETS.length - 1];
type Shown = IbMethod | "dfs" | "lds";
const methodLabel = (t: (en: string, zh: string) => string, m: Shown) =>
  m === "dfs"
    ? t("depth-first backtracking", "深度优先回溯")
    : m === "lds"
      ? t("limited discrepancy search", "有限偏离搜索")
      : m === "ib"
        ? t("iterative broadening", "迭代加宽")
        : m === "random"
          ? t("random variable order, one run", "随机变量顺序，一次运行")
          : t("random order, doubling restarts", "随机顺序，翻倍重启");
const problemLabel = (t: (en: string, zh: string) => string, p: string) => {
  const n = p.replace(/\D+/, "");
  return p.startsWith("queens") ? t(`${n}-queens`, `${n} 皇后`) : t(`colouring, ${n} vertices`, `着色，${n} 个顶点`);
};

/** Iterative broadening: depth-first passes that may try only the first b values at each node, with b growing. */
export function IbLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const row = IB_RECORDED.find((r) => r.problem === "queens20")!;
  const lrow = LDS_RECORDED.find((r) => r.problem === "queens20")!;
  const ib = row.methods.find((m) => m.method === "ib")!.within[0];
  const dfs = lrow.methods.find((m) => m.method === "dfs")!.within[0];
  const lds = lrow.methods.find((m) => m.method === "lds")!.within[0];
  const random = row.methods.find((m) => m.method === "random")!.within[0];
  const answer = ib < dfs - 2 ? 0 : ib <= dfs + 2 ? 1 : ib < 25 ? 2 : 3;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-ib-lab>
      <h3 className="font-medium">{t("Narrow first: iterative broadening", "先窄后宽：迭代加宽")}</h3>
      <p className="text-sm">
        {t(
          "Limited discrepancy search counts how often a path leaves the heuristic's first choice. Iterative broadening limits something else: how many values a path may try at each node. Pass b is depth-first backtracking that tries at most the first b values of every variable, in the heuristic's order. The passes run with b = 2, 3, and so on, until one finds a solution or cuts nothing off, in which case it has searched the whole tree. If solutions are common, a narrow pass finds one after visiting only a small part of the tree (about bᵈ leaves on a tree of depth d), without getting stuck below one early choice the way full-width backtracking can.",
          "有限偏离搜索计算的是一条路径离开启发式首选的次数。迭代加宽（iterative broadening）限制的是另一样东西：一条路径在每个节点最多能尝试几个值。第 b 遍是深度优先回溯，每个变量最多按启发式顺序尝试前 b 个值。各遍依次取 b = 2、3 等，直到某一遍找到解，或者没有截掉任何分支（这时它已经搜完整棵树）。如果解很常见，窄的一遍只访问树的一小部分（深度为 d 的树上约 bᵈ 片叶子）就能找到一个解，而不会像全宽回溯那样困在某个早期选择下面。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `After Ginsberg and Harvey, "Iterative broadening" (Artificial Intelligence 55, 1992). The passes use exactly the heuristic of the discrepancy table (forward checking, a fixed variable order, least constraining value with seeded tie-breaking, the same ${LDS_SEEDS} seeds and instances), so only the breadth limit differs from depth-first backtracking. Nodes are assignments tried, over all passes; every pass starts again from the root.`,
          `参照 Ginsberg 和 Harvey 的《Iterative broadening》（Artificial Intelligence 55，1992）。各遍用的正是偏离搜索表中的启发式（前向检查、固定的变量顺序、带种子平局规则的最少约束值，同样的 ${LDS_SEEDS} 个种子和实例），所以与深度优先回溯相比只有宽度限制不同。节点数是所有各遍中尝试的赋值数；每一遍都从根重新开始。`,
        )}
      </p>
      <BreadthTree />
      <IbExplorer />
      <Predict
        question={{
          en: `On 20-queens, depth-first backtracking solves ${dfs} of ${lrow.seeds} seeds within 300 nodes (limited discrepancy search: ${lds}). How many does iterative broadening solve within 300 nodes, with the same heuristic?`,
          zh: `在 20 皇后上，深度优先回溯在 300 个节点以内解出 ${lrow.seeds} 个种子中的 ${dfs} 个（有限偏离搜索：${lds} 个）。用同样的启发式，迭代加宽在 300 个节点以内能解出多少个？`,
        }}
        options={[
          { en: "Fewer: the repeated passes cost too much", zh: "更少：重复的各遍代价太大" },
          { en: `About the same, ${Math.max(0, dfs - 2)} to ${dfs + 2}`, zh: `差不多，${Math.max(0, dfs - 2)} 到 ${dfs + 2} 个` },
          { en: `More, between ${dfs + 3} and 24`, zh: `更多，${dfs + 3} 到 24 个之间` },
          { en: "Nearly all, 25 or more", zh: "几乎全部，25 个或更多" },
        ]}
        answer={answer}
        explanation={{
          en: `${ib}. On 20-queens every seed is solved in the pass with breadth 2: the board has so many solutions that trying only two values per row still meets one. The gain over full-width backtracking is modest, though. A different change does far more here: with the columns taken in a random order instead of left to right, a single backtracking run solves ${random} of 30 within 300 nodes (the table's restart rows).`,
          zh: `${ib} 个。在 20 皇后上，每个种子都在宽度为 2 的那一遍中解出：棋盘的解非常多，每行只试两个值也能碰到一个。不过比起全宽回溯，收益不大。这里另一种改变的作用大得多：把列按随机顺序而不是从左到右处理，一次回溯运行在 300 个节点内就能解出 30 个中的 ${random} 个（见表中重启的几行）。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <IbTable />}
    </div>
  );
}

/** A uniform tree with three values per node and depth three: the leaves a pass with breadth b reaches. */
export function BreadthTree() {
  const { t } = useT();
  const [b, setB] = useState(2);
  const W = 300;
  const leafX = (k: number) => 8 + ((W - 16) * k) / 26;
  const nodes: { d: number; k: number; x: number; reached: boolean }[] = [];
  const edges: { x1: number; y1: number; x2: number; y2: number; reached: boolean }[] = [];
  const y = (d: number) => 10 + d * 22;
  for (let d = 0; d <= 3; d++) {
    const count = 3 ** d;
    const span = 27 / count;
    for (let k = 0; k < count; k++) {
      const x = (leafX(k * span) + leafX(k * span + span - 1)) / 2;
      let reached = true;
      for (let q = k, level = d; level > 0; level--, q = Math.floor(q / 3)) if (q % 3 >= b) reached = false;
      nodes.push({ d, k, x, reached });
      if (d > 0) {
        const pk = Math.floor(k / 3);
        const pspan = 27 / 3 ** (d - 1);
        const px = (leafX(pk * pspan) + leafX(pk * pspan + pspan - 1)) / 2;
        edges.push({ x1: px, y1: y(d - 1), x2: x, y2: y(d), reached });
      }
    }
  }
  const leaves = b ** 3;
  return (
    <figure className="space-y-1 border border-line p-3" data-breadth-tree={`${b}|${leaves}`}>
      <div className="max-w-[24rem]">
        <Slider label={t("tree pass breadth", "树的这一遍宽度")} value={b} min={1} max={3} onChange={setB} format={(v) => `b = ${v}`} />
      </div>
      <svg viewBox={`0 0 ${W} 84`} className="w-full max-w-[24rem]" role="img" aria-label={t(`pass with breadth ${b} on a tree with three values per node: ${leaves} of 27 leaves reached`, `在每个节点有三个值的树上，宽度为 ${b} 的一遍：到达 27 片叶子中的 ${leaves} 片`)}>
        {edges.map((e, i) => (
          <line key={i} x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} stroke={e.reached ? "var(--frontier)" : "var(--border)"} strokeWidth={e.reached ? 1.5 : 1} />
        ))}
        {nodes.map((n) => (
          <circle key={`${n.d}-${n.k}`} cx={n.x} cy={y(n.d)} r={n.d === 3 ? 2.5 : 3} fill={n.reached ? "var(--frontier)" : "var(--surface)"} stroke={n.reached ? "var(--frontier)" : "var(--muted)"} />
        ))}
      </svg>
      <figcaption className="max-w-[24rem] font-mono text-[11px] text-muted">
        {t(
          `Values in heuristic order, left to right. The pass with breadth ${b} reaches ${leaves} of the 27 leaves${b === 3 ? ", the whole tree, so it cuts nothing off" : ` and cuts off the rest; if none of its leaves is a solution, the next pass starts again from the root`}.`,
          `值按启发式顺序从左到右排列。宽度为 ${b} 的这一遍到达 27 片叶子中的 ${leaves} 片${b === 3 ? "，即整棵树，所以没有截掉任何分支" : "，其余被截掉；如果它的叶子都不是解，下一遍从根重新开始"}。`,
        )}
      </figcaption>
    </figure>
  );
}

export function IbExplorer({ initialProblem = "queens20", initialSeed = 0 }: { initialProblem?: string; initialSeed?: number }) {
  const { t } = useT();
  const [problem, setProblem] = useState(initialProblem);
  const [s, setS] = useState(initialSeed);
  const { csp, order } = ldsInstance(problem, s);
  const r = ibSearch(csp, ldsSeed(s), EXPLORER_BUDGET, order);
  const d = dfsSearch(csp, ldsSeed(s), EXPLORER_BUDGET, order);
  return (
    <div className="space-y-2 border border-line p-3" data-ib={`${problem}|${s + 1}|${r.solution ? r.nodes : "-"},${r.breadth ?? "-"}|${d.solution ? d.nodes : "-"}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("broadening problem", "加宽问题")}</span>
          <select className={`${selectClass} max-w-full`} value={problem} onChange={(e) => setProblem(e.target.value)}>
            {LDS_PROBLEMS.map((p) => (
              <option key={p} value={p}>
                {problemLabel(t, p)}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <Slider label={t("broadening seed", "加宽种子")} value={s} min={0} max={LDS_SEEDS - 1} onChange={setS} format={(v) => t(`${v + 1} of ${LDS_SEEDS}`, `第 ${v + 1} 个，共 ${LDS_SEEDS} 个`)} />
        </div>
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Iterative broadening passes", "迭代加宽的各遍")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="min-w-24 pr-3 font-normal">{t("breadth b", "宽度 b")}</th>
              <th className="pr-3 font-normal">{t("nodes", "节点")}</th>
              <th className="pr-3 font-normal">{t("leaves", "叶子")}</th>
              <th className="pr-3 font-normal">{t("outcome", "结果")}</th>
            </tr>
          </thead>
          <tbody>
            {r.passes.map((p, k) => (
              <tr key={p.breadth} className="border-t border-line">
                <td className="pr-3">{p.breadth}</td>
                <td className="pr-3">{p.nodes.toLocaleString("en-US")}</td>
                <td className="pr-3">{p.leaves.toLocaleString("en-US")}</td>
                <td className="pr-3">
                  {k === r.passes.length - 1 && r.solution
                    ? t("solution", "找到解")
                    : k === r.passes.length - 1 && r.exhausted
                      ? t("budget spent", "预算用完")
                      : p.cut
                        ? t("no solution among these, some values cut off", "其中无解，有值被截掉")
                        : t("whole tree searched, no solution", "整棵树已搜完，无解")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          `${r.solution ? `Iterative broadening: solution in the pass with breadth ${r.breadth}, ${r.nodes.toLocaleString("en-US")} nodes in all.` : `Iterative broadening: no solution within ${EXPLORER_BUDGET.toLocaleString("en-US")} nodes.`} Depth-first backtracking with the same heuristic: ${d.solution ? `${d.nodes.toLocaleString("en-US")} nodes` : `no solution within ${EXPLORER_BUDGET.toLocaleString("en-US")} nodes`}.`,
          `${r.solution ? `迭代加宽：在宽度为 ${r.breadth} 的一遍中找到解，共 ${r.nodes.toLocaleString("en-US")} 个节点。` : `迭代加宽：${EXPLORER_BUDGET.toLocaleString("en-US")} 个节点内没有找到解。`}同样启发式的深度优先回溯：${d.solution ? `${d.nodes.toLocaleString("en-US")} 个节点` : `${EXPLORER_BUDGET.toLocaleString("en-US")} 个节点内没有找到解`}。`,
        )}
      </p>
    </div>
  );
}

export function IbTable({ rows = IB_RECORDED }: { rows?: IbRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const pct = (p: string) => `${(100 * (rows.find((r) => r.problem === p)?.cutShare ?? 0)).toFixed(1)}%`;
  const lines = rows.flatMap((r) => {
    const l = LDS_RECORDED.find((x) => x.problem === r.problem)!;
    const from = (m: Shown) => (m === "dfs" || m === "lds" ? l.methods.find((x) => x.method === m)! : r.methods.find((x) => x.method === m)!);
    return (["dfs", "lds", "ib", "random", "doubling"] as Shown[]).map((m) => ({ problem: r.problem, m, ...from(m), seeds: r.seeds }));
  });
  return (
    <div className="space-y-2" data-ib-table={rows.map((r) => `${r.problem}/${r.breadth2}/${r.cutShare}/${r.methods.map((m) => m.within.join(":")).join(",")}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Iterative broadening comparison table", "迭代加宽对比表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-36`}>{t("problem", "问题")}</th>
              <th className={`${head} min-w-36`}>{t("search", "搜索")}</th>
              {LDS_BUDGETS.map((b) => (
                <th key={b} className={`${head} whitespace-nowrap`}>
                  {t(`≤ ${b.toLocaleString("en-US")}`, `≤ ${b.toLocaleString("en-US")}`)}
                </th>
              ))}
              <th className={head}>{t("median nodes", "节点中位数")}</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((x) => (
              <tr key={`${x.problem}${x.m}`} className={`border-t border-line ${x.m === "ib" ? "text-[var(--frontier)]" : ""}`}>
                <td className={cell}>{problemLabel(t, x.problem)}</td>
                <td className={cell}>{methodLabel(t, x.m)}</td>
                {x.within.map((w, k) => (
                  <td key={k} className={cell}>{`${w}/${x.seeds}`}</td>
                ))}
                <td className={cell}>{x.median === null ? "–" : x.median.toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "Seeds solved within each node budget. The first three searches share the variable order and the seeded value ordering; the last two are the restart lab's backtracking, which also shuffles ties in the variable order (on n-queens every column has the same degree, so the order is fully random).",
          "每个节点预算内解出的种子数。前三种搜索共用变量顺序和带种子的取值顺序；后两种是重启实验中的回溯，它还打乱变量顺序中的平局（n 皇后上每一列的度数相同，所以顺序完全随机）。",
        )}
      </p>
      <p className="text-sm">
        {t(
          `Iterative broadening is never worse than depth-first backtracking by more than a seed or two here, and it finds almost every solution in its first pass (breadth 2: ${rows.map((r) => `${r.breadth2}/${r.seeds}`).join(", ")} in the order of the table). On 3-colouring the two searches differ by at most two seeds in any column, because a breadth of two cuts little off: after forward checking, only ${pct("colour30")}, ${pct("colour60")} and ${pct("colour100")} of the nodes expanded in the first pass still had all three colours, against ${pct("queens20")} on 20-queens. On n-queens the domains are wide and the breadth limit matters; it helps at small budgets, but a random column order helps far more. Limiting the breadth is a guess that solutions are dense near the heuristic's first few choices; where they are not, later passes repeat the earlier ones in full.`,
          `这里迭代加宽从不比深度优先回溯差一两个种子以上，而且几乎所有解都在第一遍（宽度 2）中找到（按表中顺序：${rows.map((r) => `${r.breadth2}/${r.seeds}`).join("、")}）。在 3 着色上，两种搜索在任一列上最多相差两个种子，因为宽度 2 截掉的很少：前向检查之后，第一遍展开的节点中只有 ${pct("colour30")}、${pct("colour60")} 和 ${pct("colour100")} 仍有三种颜色可选，而 20 皇后上是 ${pct("queens20")}。在 n 皇后上域很宽，宽度限制起了作用；它在小预算下有帮助，但随机的列顺序帮助大得多。限制宽度是在赌解集中在启发式的前几个选择附近；如果不是，后面的各遍会把前面的完整重复一遍。`,
        )}
      </p>
    </div>
  );
}
