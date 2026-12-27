"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { manhattan, type Board } from "@/lib/algorithms/puzzle8";
import { ida8, MEMORY_RECORDED, RBFS_BOARDS, rbfs8, type RbfsEvent } from "@/lib/algorithms/rbfs";

const lim = (x: number) => (x === Infinity ? "∞" : String(x));
const n1 = (x: number) => (Number.isInteger(x) ? x.toLocaleString("en-US") : x.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));

function Mini({ b }: { b: Board }) {
  return (
    <span className="inline-grid grid-cols-3 border border-line align-middle font-mono text-[9px] leading-none">
      {b.split("").map((c, i) => (
        <span key={i} className={`flex h-3.5 w-3.5 items-center justify-center ${c === "0" ? "bg-surface" : ""}`}>
          {c === "0" ? "" : c}
        </span>
      ))}
    </span>
  );
}

/** Step through recursive best-first search on one board, with the recursion stack and its f-limits. */
export function RbfsExplorer({ initialBoard = 1, initialStep }: { initialBoard?: number; initialStep?: number }) {
  const { t } = useT();
  const [bi, setBi] = useState(initialBoard);
  const start = RBFS_BOARDS[bi];
  const run = useMemo(() => rbfs8(start, 5000), [start]);
  const ida = useMemo(() => ida8(start), [start]);
  const [step, setStep] = useState(initialStep ?? 1);
  const at = Math.min(step, run.trace.length);
  // replay the events to rebuild the recursion stack
  const stack: { board: Board; f: number; limit: number }[] = [{ board: start, f: manhattan(start), limit: Infinity }];
  for (const e of run.trace.slice(0, at)) {
    if (e.kind === "descend") stack.push({ board: e.board, f: e.f, limit: e.limit });
    else if (e.kind === "back" && stack.length > 1) stack.pop();
  }
  const cur: RbfsEvent | null = at > 0 ? run.trace[at - 1] : null;
  const describe = (e: RbfsEvent) =>
    e.kind === "expand"
      ? t(`Expand the node at depth ${e.depth} (limit ${lim(e.limit)}): its children get f = ${e.children.map((c) => c.f).join(", ")}, each at least the parent's f.`, `展开深度 ${e.depth} 的节点（上限 ${lim(e.limit)}）：子节点的 f = ${e.children.map((c) => c.f).join("、")}，每个都不低于父节点的 f。`)
      : e.kind === "descend"
        ? t(`Descend into the best child (f = ${e.f}). Its limit is the smaller of the parent's limit and the best alternative (${lim(e.alternative)}): ${lim(e.limit)}.`, `进入最好的子节点（f = ${e.f}）。它的上限取父节点上限与最好的备选（${lim(e.alternative)}）中较小者：${lim(e.limit)}。`)
        : e.kind === "back"
          ? t(`The best child here has f = ${e.f}, over the limit ${lim(e.limit)}: unwind, and the parent remembers f = ${e.f} for this node.`, `这里最好的子节点 f = ${e.f}，超过上限 ${lim(e.limit)}：回溯，父节点为这个节点记住 f = ${e.f}。`)
          : t(`Goal reached at depth ${e.depth}.`, `在深度 ${e.depth} 到达目标。`);
  return (
    <div className="space-y-2 border border-line p-3" data-rbfs={`${bi}|${at}/${run.trace.length}|${stack.length}|${run.expanded}|${ida.expanded}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("puzzle", "谜题")}</span>
          <select className={selectClass} value={bi} onChange={(e) => (setBi(Number(e.target.value)), setStep(1))}>
            {RBFS_BOARDS.map((b, i) => (
              <option key={b} value={i}>
                {t(`${[8, 12, 16][i]} moves from the goal`, `离目标 ${[8, 12, 16][i]} 步`)}
              </option>
            ))}
          </select>
        </label>
        <div className="w-56">
          <Slider label={t("after event", "执行到第几个事件后")} value={at} min={0} max={run.trace.length} onChange={setStep} />
        </div>
      </div>
      <p className="text-sm">{cur ? describe(cur) : t("Start at the root with an unlimited f-limit.", "从根节点开始，f 上限为无穷。")}</p>
      <div className="font-mono text-[11px]">
        <div className="text-muted">{t("recursion stack: depth, board, f, limit", "递归栈：深度、棋盘、f、上限")}</div>
        <ul className="list-none space-y-0.5">
          {stack.map((s, d) => (
            <li key={d} className="flex items-center gap-2">
              <span className="w-5 text-right">{d}</span>
              <Mini b={s.board} />
              <span>f {s.f}</span>
              <span className="text-muted">{t("limit", "上限")} {lim(s.limit)}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `whole run: ${run.trace.length} events, ${run.expanded} expansions, at most ${run.peakMemory} nodes held, solution ${run.cost} moves; IDA* on the same board: ${ida.expanded} expansions over bounds ${ida.bounds.join(", ")}`,
          `整个运行：${run.trace.length} 个事件，${run.expanded} 次展开，同时最多保存 ${run.peakMemory} 个节点，解长 ${run.cost} 步；同一棋盘上的 IDA*：${ida.expanded} 次展开，上界依次为 ${ida.bounds.join("、")}`,
        )}
      </p>
    </div>
  );
}

/** A*, IDA* and RBFS on ten boards of each depth: work against memory. */
export function MemoryTable() {
  const { t } = useT();
  return (
    <div className="space-y-2" data-memory-table={MEMORY_RECORDED.map((r) => `${r.depth}:${r.astarExpanded}/${r.astarMemory}/${r.idaExpanded}/${r.idaMemory}/${r.rbfsExpanded}/${r.rbfsMemory}`).join(";")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("depth", "深度")}</th>
              <th className="pr-3 font-normal">{t("A*: expanded / held", "A*：展开 / 保存")}</th>
              <th className="pr-3 font-normal">{t("IDA*: expanded / held", "IDA*：展开 / 保存")}</th>
              <th className="font-normal">{t("RBFS: expanded / held", "RBFS：展开 / 保存")}</th>
            </tr>
          </thead>
          <tbody>
            {MEMORY_RECORDED.map((r) => (
              <tr key={r.depth} className="border-t border-line">
                <td className="pr-3">{r.depth}</td>
                <td className="pr-3">
                  {n1(r.astarExpanded)} / {n1(r.astarMemory)}
                </td>
                <td className="pr-3">
                  {n1(r.idaExpanded)} / {n1(r.idaMemory)}
                </td>
                <td>
                  {n1(r.rbfsExpanded)} / {n1(r.rbfsMemory)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "means over ten boards per optimal depth (the Eight Puzzle's scrambles); Manhattan heuristic; held = nodes stored at the worst moment (A*: every node generated; IDA*: the current path; RBFS: the siblings along the current path)",
          "每个最优深度十个棋盘的平均（八数码的打乱盘面）；曼哈顿启发式；保存 = 最坏时刻存储的节点数（A*：生成的每个节点；IDA*：当前路径；RBFS：当前路径上的兄弟节点）",
        )}
      </p>
      <p className="text-sm">
        {t(
          "All three find optimal solutions, and A* expands the fewest nodes because it never forgets one. The others trade work for memory: at depth 24 A* holds 1,272.5 nodes on average, IDA* 25 and RBFS 47.6, while A* expands 791.8 against about 2,100 for both. RBFS re-expands less than IDA* at middling depths (566 against 753.7 at depth 20) because it remembers the backed-up f of the best subtree it abandons, so it can return to it without restarting from the root; at depth 24 the advantage is gone. On the 8-puzzle, with only 181,440 reachable boards, memory is no problem and A* is the right choice; on the 15-puzzle, whose state space has about 10¹³ boards, A* runs out of memory and linear-space searches are what solve it.",
          "三者都找到最优解，A* 展开的节点最少，因为它从不忘记任何节点。其余两个用计算换内存：在深度 24，A* 平均保存 1,272.5 个节点，IDA* 25 个，RBFS 47.6 个，而 A* 展开 791.8 个，二者都约 2,100 个。在中等深度，RBFS 的重复展开比 IDA* 少（深度 20 时 566 对 753.7），因为它记住了所放弃的最好子树的回传 f 值，可以不从根重新开始就回到那里；到深度 24 这个优势就消失了。在八数码上只有 181,440 个可达棋盘，内存不成问题，A* 是正确的选择；在状态空间约有 10¹³ 个棋盘的十五数码上，A* 会耗尽内存，能解决它的正是线性空间的搜索。",
        )}
      </p>
    </div>
  );
}

/** Recursive best-first search, and what memory-bounded search costs. */
export function RbfsLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const r20 = MEMORY_RECORDED.find((r) => r.depth === 20)!;
  return (
    <div className="space-y-3 border border-line p-3" data-rbfs-lab>
      <h3 className="font-medium">{t("Searching in linear memory: IDA* and recursive best-first search", "线性内存中的搜索：IDA* 与递归最佳优先搜索")}</h3>
      <p className="text-sm">
        {t(
          "A* keeps every node it generates, so its memory grows as fast as its work. Two searches keep only the current path and get the same optimal answers. IDA* runs depth-first searches cut off where f = g + h exceeds a bound, raising the bound each time to the smallest f that went over. Recursive best-first search (RBFS) behaves like best-first search in linear space: at each node it descends into the child with the lowest f, but only while that f stays within the best alternative anywhere above; when it goes over, it unwinds and stores, in place of the abandoned child, the lowest f found below it, so a better-looking subtree is tried next and the abandoned one can be resumed later. A child's f is never lower than its parent's, which keeps those backed-up values consistent.",
          "A* 保存它生成的每个节点，所以内存增长得和计算一样快。有两种搜索只保存当前路径，并得到同样的最优解。IDA* 运行深度优先搜索，在 f = g + h 超过上界处截断，每次把上界提高到超出上界的最小 f。递归最佳优先搜索（recursive best-first search, RBFS）在线性空间中模仿最佳优先搜索：在每个节点进入 f 最低的子节点，但只在该 f 不超过上方任何地方最好的备选时；一旦超过就回溯，并在被放弃的子节点处存下其下方找到的最低 f，于是接下来尝试看起来更好的子树，被放弃的子树以后还可以继续。子节点的 f 从不低于父节点的 f，这让这些回传值保持一致。",
        )}
      </p>
      <RbfsExplorer />
      <Predict
        question={{
          en: `On ten 20-move puzzles, A* expands ${r20.astarExpanded} nodes on average and holds ${r20.astarMemory} in memory at once. What is the most RBFS holds at once, on average?`,
          zh: `在十个 20 步的谜题上，A* 平均展开 ${r20.astarExpanded} 个节点，同时保存 ${r20.astarMemory} 个。RBFS 平均同时最多保存多少个？`,
        }}
        options={[
          { en: "About as many as A*: best-first search needs the frontier", zh: "和 A* 差不多：最佳优先搜索需要边界" },
          { en: "About half as many", zh: "大约一半" },
          { en: "About 40", zh: "大约 40 个" },
          { en: "About 4: one board per level is enough", zh: "大约 4 个：每层一个棋盘就够了" },
        ]}
        answer={2}
        explanation={{
          en: `About 40 (${r20.rbfsMemory}): the siblings of each node on the current path, at most three per level for 20 levels. It pays in work instead, ${r20.rbfsExpanded} expansions against A*'s ${r20.astarExpanded}, because abandoned subtrees are expanded again when RBFS returns to them. IDA* holds even less (${r20.idaMemory}, just the path) and expands more (${r20.idaExpanded}).`,
          zh: `大约 40 个（${r20.rbfsMemory}）：当前路径上每个节点的兄弟节点，20 层每层最多三个。它改用计算来付代价：${r20.rbfsExpanded} 次展开，而 A* 只有 ${r20.astarExpanded} 次，因为 RBFS 回到被放弃的子树时要再次展开它们。IDA* 保存得更少（${r20.idaMemory} 个，只是路径），展开得更多（${r20.idaExpanded} 次）。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <MemoryTable />}
    </div>
  );
}
