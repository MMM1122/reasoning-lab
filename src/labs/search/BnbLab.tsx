"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { BNB_SEEDS, dfbnb, randomTree, withoutH, type ChildOrder } from "@/lib/algorithms/dfbnb";

/** [tree, method, expansions, memory, first solution cost, final cost, solutions found, optimal, of]; means over 20 seeded trees; recomputed by a unit test. */
export const BNB_RECORDED: [string, string, number, number, number, number, number, number, number][] = [
  ["b3d6", "dfbnb-h0", 58.6, 19, 31.6, 13, 8.6, 20, 20],
  ["b3d6", "dfbnb", 38.8, 19, 31.6, 13, 8.6, 20, 20],
  ["b3d6", "dfbnb-cheapest", 20, 19, 16.1, 13, 2.2, 20, 20],
  ["b3d6", "astar", 18.4, 56.1, 13, 13, 1, 20, 20],
  ["b3d6", "ida", 47.9, 6, 13, 13, 1, 20, 20],
  ["b3d8", "dfbnb-h0", 186.7, 25, 42.1, 17.3, 11.9, 20, 20],
  ["b3d8", "dfbnb", 99.9, 25, 42.1, 17.3, 11.9, 20, 20],
  ["b3d8", "dfbnb-cheapest", 53, 25, 22.1, 17.3, 4.1, 20, 20],
  ["b3d8", "astar", 39.4, 119.1, 17.3, 17.3, 1, 20, 20],
  ["b3d8", "ida", 106.9, 8, 17.3, 17.3, 1, 20, 20],
  ["b3d10", "dfbnb-h0", 533.6, 31, 53.7, 21.2, 17.5, 20, 20],
  ["b3d10", "dfbnb", 228.3, 31, 53.7, 21.2, 17.5, 20, 20],
  ["b3d10", "dfbnb-cheapest", 102.4, 31, 26.7, 21.2, 4, 20, 20],
  ["b3d10", "astar", 79.2, 238.6, 21.2, 21.2, 1, 20, 20],
  ["b3d10", "ida", 216.7, 10, 21.2, 21.2, 1, 20, 20],
];

const B = 2,
  D = 4;

/** Step through DFBnB on a small random tree. */
export function BnbExplorer({ initialSeed = 1, initialStep }: { initialSeed?: number; initialStep?: number }) {
  const { t } = useT();
  const [seed, setSeed] = useState(initialSeed);
  const [order, setOrder] = useState<ChildOrder>("natural");
  const [useH, setUseH] = useState(true);
  const tree = useMemo(() => randomTree(B, D, seed), [seed]);
  const run = useMemo(() => dfbnb(useH ? tree.problem : withoutH(tree.problem), { order }), [tree, useH, order]);
  const [step, setStep] = useState(initialStep ?? 1);
  const at = Math.min(step, run.events.length);
  const shown = run.events.slice(0, at);
  const cur = at > 0 ? run.events[at - 1] : null;
  const expanded = new Set(shown.filter((e) => e.kind === "expand").map((e) => e.path.at(-1)!));
  const pruned = new Set(shown.filter((e) => e.kind === "prune").map((e) => e.path.at(-1)!));
  const sols = shown.filter((e) => e.kind === "solution");
  const best = sols.at(-1);
  const bestSet = new Set(best?.path ?? []);
  const curSet = new Set(cur?.path ?? []);
  const bound = best ? best.g : Infinity;
  const n = (B ** (D + 1) - 1) / (B - 1);
  const depthOf = (i: number) => Math.floor(Math.log2(i + 1));
  const W = 560,
    H = 220;
  const pos = (i: number) => {
    const k = depthOf(i);
    const j = i - (2 ** k - 1);
    return [((j + 0.5) / 2 ** k) * W, 18 + k * 46];
  };
  const name = (s: string) => s.slice(1);
  const pathText = (p: string[]) => p.map(name).join("→");
  return (
    <div className="space-y-2 border border-line p-3" data-bnb={`${seed}|${order}|${useH ? "h" : "0"}|${at}/${run.events.length}|${bound === Infinity ? "inf" : bound}|${run.cost}|${run.expansions}|${run.pruned}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex min-w-0 flex-col gap-0.5">
          <span className="font-mono text-muted">{t("tree (seed)", "树（种子）")}</span>
          <select className={selectClass} value={seed} onChange={(e) => (setSeed(Number(e.target.value)), setStep(1))}>
            {[1, 2, 3, 4, 5].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5">
          <span className="font-mono text-muted">{t("children tried", "子节点尝试顺序")}</span>
          <select className={`${selectClass} max-w-full`} value={order} onChange={(e) => (setOrder(e.target.value as ChildOrder), setStep(1))}>
            <option value="natural">{t("left to right", "从左到右")}</option>
            <option value="cheapest">{t("lowest f first", "f 最小的先")}</option>
          </select>
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={useH} onChange={(e) => (setUseH(e.target.checked), setStep(1))} />
          <span>{t("heuristic h = remaining depth", "启发式 h = 剩余深度")}</span>
        </label>
        <div className="w-56">
          <Slider label={t("after event", "执行到第几个事件后")} value={at} min={0} max={run.events.length} onChange={setStep} />
        </div>
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("search tree", "搜索树")}>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[480px] max-w-2xl" role="img" aria-label={t("search tree: costs on the edges, every leaf is a solution", "搜索树：边上是代价，每个叶子都是解")}>
          {Array.from({ length: n - 1 }, (_, k) => {
            const i = k + 1,
              par = Math.floor((i - 1) / B);
            const [x1, y1] = pos(par),
              [x2, y2] = pos(i);
            const id = `n${i}`;
            const onBest = bestSet.has(id) && bestSet.has(`n${par}`);
            const onCur = curSet.has(id) && curSet.has(`n${par}`);
            return (
              <g key={i}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={onBest ? "var(--solution)" : onCur ? "var(--current)" : pruned.has(id) ? "var(--error)" : "var(--border)"} strokeWidth={onBest || onCur ? 2.4 : 1} strokeDasharray={pruned.has(id) ? "4 3" : undefined} />
                <text x={(x1 + x2) / 2 + 4} y={(y1 + y2) / 2} fontSize={10} fill="var(--muted)" className="font-mono">
                  {tree.cost(id)}
                </text>
              </g>
            );
          })}
          {Array.from({ length: n }, (_, i) => {
            const [x, y] = pos(i);
            const id = `n${i}`;
            const fill = bestSet.has(id) ? "var(--solution)" : curSet.has(id) ? "var(--current)" : expanded.has(id) ? "var(--explored)" : "var(--surface)";
            return <circle key={i} cx={x} cy={y} r={6} fill={fill} stroke={pruned.has(id) ? "var(--error)" : "var(--border)"} strokeWidth={pruned.has(id) ? 2 : 1} />;
          })}
        </svg>
      </div>
      <p className="text-sm">
        {!cur
          ? t("The search starts at the root with no solution yet, so the bound is ∞ and nothing can be pruned.", "搜索从根开始，还没有解，所以界是 ∞，什么也不能剪掉。")
          : cur.kind === "expand"
            ? t(`Expand ${pathText(cur.path)}: g = ${cur.g}, f = ${cur.f} < bound ${cur.bound === Infinity ? "∞" : cur.bound}, so its children go on the stack.`, `扩展 ${pathText(cur.path)}：g = ${cur.g}，f = ${cur.f} < 界 ${cur.bound === Infinity ? "∞" : cur.bound}，它的子节点压入栈。`)
            : cur.kind === "prune"
              ? t(`Prune ${pathText(cur.path)}: f = g + h = ${cur.g} + ${cur.f - cur.g} = ${cur.f} is not below the bound ${cur.bound}, so nothing under it can beat the best solution.`, `剪掉 ${pathText(cur.path)}：f = g + h = ${cur.g} + ${cur.f - cur.g} = ${cur.f} 不小于界 ${cur.bound}，它下面的任何解都不可能更好。`)
              : t(`Solution ${pathText(cur.path)} with cost ${cur.g}: it becomes the best so far and the new bound.`, `解 ${pathText(cur.path)}，代价 ${cur.g}：它成为目前最好的解和新的界。`)}
      </p>
      <p className="font-mono text-xs">
        {t(
          `solutions so far: ${sols.length ? sols.map((s) => s.g).join(" → ") : "none"}; bound ${bound === Infinity ? "∞" : bound}. Whole run: ${run.expansions} expansions, ${run.pruned} pruned, optimal cost ${run.cost}, at most ${run.maxMemory} nodes held.`,
          `目前的解：${sols.length ? sols.map((s) => s.g).join(" → ") : "无"}；界 ${bound === Infinity ? "∞" : bound}。整次运行：${run.expansions} 次扩展，剪掉 ${run.pruned} 个，最优代价 ${run.cost}，最多同时保存 ${run.maxMemory} 个节点。`,
        )}
      </p>
      <p className="text-[12px] text-muted">{t("Amber: the path being looked at. Green: the best solution so far. Pale green: expanded. Dashed red: pruned.", "琥珀色：正在看的路径。绿色：目前最好的解。浅绿：已扩展。红色虚线：被剪掉。")}</p>
    </div>
  );
}

const METHOD: Record<string, [string, string]> = {
  "dfbnb-h0": ["DFBnB, h = 0, left to right", "DFBnB，h = 0，从左到右"],
  dfbnb: ["DFBnB, left to right", "DFBnB，从左到右"],
  "dfbnb-cheapest": ["DFBnB, lowest f first", "DFBnB，f 最小的先"],
  astar: ["A*", "A*"],
  ida: ["IDA*", "IDA*"],
};

/** DFBnB against A* and IDA* on seeded random trees. */
export function BnbTable() {
  const { t } = useT();
  return (
    <div className="space-y-2" data-bnb-table={BNB_RECORDED.filter((r) => r[0] === "b3d10").map((r) => `${r[1]}:${r[2]}/${r[3]}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("comparison table", "比较表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("depth", "深度")}</th>
              <th className="min-w-36 pr-3 font-normal">{t("method", "方法")}</th>
              <th className="pr-3 font-normal">{t("expansions", "扩展")}</th>
              <th className="pr-3 font-normal">{t("most nodes held", "最多保存节点")}</th>
              <th className="pr-3 font-normal">{t("first solution cost", "第一个解的代价")}</th>
              <th className="pr-3 font-normal">{t("final cost", "最终代价")}</th>
              <th className="pr-3 font-normal">{t("solutions found", "找到的解")}</th>
              <th className="font-normal">{t("optimal", "最优")}</th>
            </tr>
          </thead>
          <tbody>
            {BNB_RECORDED.map((r) => (
              <tr key={r[0] + r[1]} className={`border-t border-line ${r[1] === "dfbnb-cheapest" ? "text-accent" : ""}`}>
                <td className="pr-3">{r[0].slice(3)}</td>
                <td className="pr-3">{t(...METHOD[r[1]])}</td>
                <td className="pr-3">{r[2]}</td>
                <td className="pr-3">{r[3]}</td>
                <td className="pr-3">{r[4]}</td>
                <td className="pr-3">{r[5]}</td>
                <td className="pr-3">{r[6]}</td>
                <td>
                  {r[7]} / {r[8]}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `means over ${BNB_SEEDS} seeded trees per depth, 3 children per node; edge costs 1–9; every leaf is a solution; h = remaining depth (admissible, since every edge costs at least 1); "most nodes held" counts the current path and the siblings waiting on the stack for DFBnB, the path for IDA*, and the open and closed lists for A*`,
          `每个深度 ${BNB_SEEDS} 棵带种子的树取平均，每个节点 3 个子节点；边代价 1–9；每个叶子都是解；h = 剩余深度（可采纳，因为每条边至少代价 1）；“最多保存节点”对 DFBnB 计当前路径和栈上等待的兄弟节点，对 IDA* 计路径，对 A* 计开放表与封闭表`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "All three find the optimal cost on every tree. DFBnB's first solution is poor when it dives left to right (53.7 against an optimum of 21.2 on the deepest trees), and it finds 17.5 solutions on average, each cheaper than the last; the heuristic cuts its expansions by more than half without changing which solutions it finds. Trying the lowest-f child first makes the first dive almost good (26.7) and brings DFBnB within 1.3 times A*'s expansions while holding 31 nodes against A*'s 239. IDA* holds even less, only the path, but re-expands every contour and needs more than twice A*'s work. On graphs with many paths to the same state, DFBnB and IDA* re-explore states that A*'s closed list would skip; their advantage is on trees and on problems such as scheduling, where every leaf is a solution and a good answer early is useful in itself.",
          "三者在每棵树上都找到最优代价。DFBnB 从左到右下潜时第一个解很差（最深的树上为 53.7，最优为 21.2），它平均找到 17.5 个解，一个比一个便宜；启发式使它的扩展减少一半以上，但不改变它找到哪些解。先试 f 最小的子节点使第一次下潜几乎就很好（26.7），并使 DFBnB 的扩展数在 A* 的 1.3 倍以内，而只保存 31 个节点，A* 则要 239 个。IDA* 保存得更少，只有路径，但要重复扩展每一层等值线，工作量是 A* 的两倍多。在有许多路径通向同一状态的图上，DFBnB 和 IDA* 会重新探索 A* 的封闭表本会跳过的状态；它们的优势在树上，以及像排程这样每个叶子都是解、早得到一个好答案本身就有用的问题上。",
        )}
      </p>
    </div>
  );
}

/** Depth-first branch and bound. */
export function BnbLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const row = (m: string) => BNB_RECORDED.find((r) => r[0] === "b3d10" && r[1] === m)!;
  const ratio = row("dfbnb-cheapest")[2] / row("astar")[2];
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-bnb-lab>
      <h3 className="font-medium">{t("Depth-first branch and bound: a bound from the best solution so far", "深度优先分支定界（depth-first branch and bound）：以目前最好的解为界")}</h3>
      <p className="text-sm">
        {t(
          "A* needs memory for every node it has generated. Depth-first branch and bound keeps only a depth-first stack. It dives to a solution, records its cost as a bound, and from then on abandons every path whose f = g + h is not below the bound. Each new solution lowers the bound and prunes more. With an admissible h, nothing pruned could lead to a cheaper solution, so when the stack empties the last solution found is optimal. It also has an answer early, which can be stopped at any time.",
          "A* 要为它生成过的每个节点占用内存。深度优先分支定界（depth-first branch and bound）只保留一个深度优先的栈。它先下潜到一个解，把它的代价记为界，此后放弃每条 f = g + h 不小于界的路径。每个新解都会降低界、剪掉更多。启发式可采纳时，被剪掉的路径都不可能通向更便宜的解，所以栈空时最后找到的解就是最优的。它还能很早给出答案，可以随时停下。",
        )}
      </p>
      <BnbExplorer />
      <Predict
        question={{
          en: "On random trees with 3 children per node and depth 10, DFBnB tries the child with the lowest f first. Compared with A* using the same heuristic, how many nodes does it expand?",
          zh: "在每个节点 3 个子节点、深度 10 的随机树上，DFBnB 先试 f 最小的子节点。与使用同一启发式的 A* 相比，它扩展多少个节点？",
        }}
        options={[
          { en: "Many times more: depth-first search wanders into bad subtrees", zh: "多很多倍：深度优先搜索会钻进差的子树" },
          { en: "Within about 1.5 times A*'s count, while holding far fewer nodes", zh: "在 A* 的约 1.5 倍以内，而保存的节点少得多" },
          { en: "Fewer than A*: it never expands a node twice", zh: "比 A* 少：它从不重复扩展节点" },
        ]}
        answer={ratio <= 1.5 && ratio >= 1 ? 1 : ratio < 1 ? 2 : 0}
        explanation={{
          en: `About 1.3 times: ${row("dfbnb-cheapest")[2]} expansions against A*'s ${row("astar")[2]}, holding at most ${row("dfbnb-cheapest")[3]} nodes against ${row("astar")[3]}. It expands some nodes A* never would, those with f below the bound but above the optimum, until its bound comes down. Left to right instead, it needs ${row("dfbnb")[2]}.`,
          zh: `约 1.3 倍：${row("dfbnb-cheapest")[2]} 次扩展，A* 为 ${row("astar")[2]} 次；最多保存 ${row("dfbnb-cheapest")[3]} 个节点，A* 为 ${row("astar")[3]} 个。在界降下来之前，它会扩展一些 A* 永远不会扩展的节点，即 f 低于界但高于最优值的节点。若从左到右，它需要 ${row("dfbnb")[2]} 次。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <BnbTable />}
    </div>
  );
}
