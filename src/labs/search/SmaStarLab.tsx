"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { type Board } from "@/lib/algorithms/puzzle8";
import { RBFS_BOARDS } from "@/lib/algorithms/rbfs";
import { SMA_RECORDED, SMA_TABLE_CAP, smastar8, type SmaSnapshotNode } from "@/lib/algorithms/smastar";

const DEPTHS = [8, 12, 16];
const TRACE = 3000;
const fv = (x: number) => (x === Infinity ? "∞" : String(x));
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

/** depth-first order of the stored tree, with each node's depth */
function ordered(tree: SmaSnapshotNode[]): SmaSnapshotNode[] {
  const kids = new Map<number | null, SmaSnapshotNode[]>();
  for (const n of tree) kids.set(n.parent, [...(kids.get(n.parent) ?? []), n]);
  const out: SmaSnapshotNode[] = [];
  const walk = (p: number | null) => {
    for (const n of kids.get(p) ?? []) {
      out.push(n);
      walk(n.id);
    }
  };
  walk(null);
  return out;
}

/** Step through SMA* on one board with a chosen memory limit. */
export function SmaExplorer({ initialBoard = 0, initialLimit = 9, initialStep }: { initialBoard?: number; initialLimit?: number; initialStep?: number }) {
  const { t } = useT();
  const [bi, setBi] = useState(initialBoard);
  const [limit, setLimit] = useState(initialLimit);
  const [pick, setPick] = useState<number | null>(initialStep ?? null);
  const start = RBFS_BOARDS[bi];
  const run = useMemo(() => smastar8(start, limit, { trace: TRACE }), [start, limit]);
  const total = run.steps.length;
  const at = Math.min(pick ?? total, total);
  const st = at > 0 ? run.steps[at - 1] : null;
  const tree = st ? ordered(st.tree) : [{ id: 0, board: start, g: 0, f: run.steps[0]?.selected.f ?? 0, parent: null, open: true, forgotten: 0 }];
  const outcome = Number.isNaN(run.cost)
    ? t(`still searching after ${n1(run.generated)} generated nodes, the cap here`, `生成 ${n1(run.generated)} 个节点后仍在搜索（这里的上限）`)
    : run.cost === Infinity
      ? t(`reports failure after ${n1(run.generated)} generated nodes and ${n1(run.deleted)} deletions: the lowest f in memory is ∞`, `生成 ${n1(run.generated)} 个节点、删除 ${n1(run.deleted)} 次后报告失败：内存中最低的 f 为 ∞`)
      : t(`finds a solution of ${run.cost} slides after ${n1(run.generated)} generated nodes and ${n1(run.deleted)} deletions`, `生成 ${n1(run.generated)} 个节点、删除 ${n1(run.deleted)} 次后找到 ${run.cost} 步的解`);
  return (
    <div className="space-y-2 border border-line p-3" data-sma={`${bi}|${limit}|${at}/${total}|${Number.isNaN(run.cost) ? "cap" : fv(run.cost)}|${run.generated}|${run.deleted}|${st ? st.tree.length : 1}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("board", "棋盘")}</span>
          <select className={selectClass} value={bi} onChange={(e) => { setBi(Number(e.target.value)); setLimit(DEPTHS[Number(e.target.value)] + 1); setPick(null); }}>
            {DEPTHS.map((d, i) => (
              <option key={d} value={i}>
                {t(`optimal solution ${d} slides`, `最优解 ${d} 步`)}
              </option>
            ))}
          </select>
        </label>
        <div className="w-44">
          <Slider label={t("memory limit (nodes)", "内存上限（节点）")} value={limit} min={5} max={30} step={1} onChange={(v) => { setLimit(v); setPick(null); }} />
        </div>
        <div className="w-52">
          <Slider label={t("after step", "执行到第几步后")} value={at} min={0} max={total} step={1} onChange={setPick} />
        </div>
      </div>
      <p className="text-sm">
        {t(`With ${limit} nodes SMA* ${outcome}.`, `内存为 ${limit} 个节点时，SMA* ${outcome}。`)}
        {total < run.generated ? t(` The steps below are the first ${n1(TRACE)}.`, `下面的步骤是前 ${n1(TRACE)} 步。`) : ""}
      </p>
      <div className="space-y-1 font-mono text-[11.5px]">
        {st ? (
          <>
            <p>
              {t(`step ${at}: the open node at depth ${st.selected.g} with f = ${fv(st.selected.f)} (the lowest f, deepest on ties) generates a successor with f = ${fv(st.generated.f)}`, `第 ${at} 步：深度 ${st.selected.g}、f = ${fv(st.selected.f)} 的开放节点（f 最低，平局取最深）生成一个 f = ${fv(st.generated.f)} 的后继`)}
              {st.generated.f === Infinity ? t(` (∞: its path already fills memory and it is not the goal)`, `（∞：它的路径已占满内存且它不是目标）`) : ""}
            </p>
            {st.backups.map((b, i) => (
              <p key={i} className="text-[var(--warning)]">
                {t(`backed up: the node at depth ${tree.find((n) => n.id === b.id)?.g ?? "?"} now has f ${fv(b.from)} → ${fv(b.to)}`, `回传：深度 ${tree.find((n) => n.id === b.id)?.g ?? "?"} 的节点 f ${fv(b.from)} → ${fv(b.to)}`)}
              </p>
            ))}
            {st.deleted && (
              <p className="text-accent">
                {t(`memory over ${limit}: deleted the shallowest highest-f leaf (depth ${st.deleted.g}, f = ${fv(st.deleted.f)}); its parent remembers f = ${fv(st.deleted.f)}`, `超过内存上限 ${limit}：删除最浅的 f 最高的叶子（深度 ${st.deleted.g}，f = ${fv(st.deleted.f)}）；它的父节点记住 f = ${fv(st.deleted.f)}`)}
              </p>
            )}
          </>
        ) : (
          <p>{t("before the first step: only the start is stored", "第一步之前：只存储了起点")}</p>
        )}
      </div>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-[11px]">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">{t(`stored nodes (${tree.length} of ${limit})`, `存储的节点（${tree.length} / ${limit}）`)}</th>
              <th className="pr-3 font-normal">g</th>
              <th className="pr-3 font-normal">f</th>
              <th className="font-normal">{t("successors forgotten", "被遗忘的后继")}</th>
            </tr>
          </thead>
          <tbody>
            {tree.map((n) => (
              <tr key={n.id} className={`border-t border-line ${st && n.id === st.generated.id ? "text-[var(--solution)]" : st && n.id === st.selected.id ? "text-[var(--current)]" : ""}`}>
                <td className="pr-3" style={{ paddingLeft: `${n.g * 10}px` }}>
                  <Mini b={n.board} />
                </td>
                <td className="pr-3">{n.g}</td>
                <td className="pr-3">{fv(n.f)}</td>
                <td>{n.forgotten || ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("amber: the node chosen this step; green: the successor it generated; indentation shows depth", "琥珀色：这一步选中的节点；绿色：它生成的后继；缩进表示深度")}</p>
    </div>
  );
}

/** SMA* against A* and RBFS over memory limits. */
export function SmaTable() {
  const { t } = useT();
  return (
    <div className="space-y-2" data-sma-table={SMA_RECORDED.map((r) => `${r.depth}:${r.astarGenerated}/${r.rbfsGenerated}/${r.smaTight}/${r.sma50}/${r.tooSmallFail}/${r.tooSmallCapped}`).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("depth d", "深度 d")}</th>
              <th className="pr-3 font-normal">{t("A* (all stored)", "A*（全部存储）")}</th>
              <th className="pr-3 font-normal">{t("RBFS (stored)", "RBFS（存储）")}</th>
              <th className="pr-3 font-normal">{t("SMA*, d + 1", "SMA*，d + 1")}</th>
              <th className="pr-3 font-normal">{t("SMA*, 50", "SMA*，50")}</th>
              <th className="font-normal">{t("SMA*, d", "SMA*，d")}</th>
            </tr>
          </thead>
          <tbody>
            {SMA_RECORDED.map((r) => (
              <tr key={r.depth} className="border-t border-line">
                <td className="pr-3">{r.depth}</td>
                <td className="pr-3">{n1(r.astarGenerated)}</td>
                <td className="pr-3">
                  {n1(r.rbfsGenerated)} ({n1(r.rbfsMemory)})
                </td>
                <td className="pr-3">{n1(r.smaTight)}</td>
                <td className="pr-3">{n1(r.sma50)}</td>
                <td>{r.tooSmallCapped ? t(`searching at ${n1(SMA_TABLE_CAP)}`, `${n1(SMA_TABLE_CAP)} 时仍在搜索`) : t(`fails after ${n1(r.tooSmallGenerated)}`, `生成 ${n1(r.tooSmallGenerated)} 后失败`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `nodes generated with the memory limit in the column heading (SMA*), means over the same ten boards of each optimal depth as the RBFS table; RBFS's peak number of stored nodes in brackets; A* is a graph search that skips repeated states, while RBFS and SMA* are tree searches that only refuse to undo the previous slide; every SMA* run with at least d + 1 nodes returned an optimal solution; the last column gives the mean before failing, or that all ten were still searching at the cap`,
          `生成的节点数（SMA* 的内存上限见列标题），在与 RBFS 表相同的每个最优深度的十个棋盘上取平均；括号里是 RBFS 同时存储节点数的峰值；A* 是跳过重复状态的图搜索，而 RBFS 和 SMA* 是只拒绝撤销上一步的树搜索；每次至少有 d + 1 个节点的 SMA* 运行都返回了最优解；最后一列给出失败前的平均值，或者十个都在上限时仍在搜索`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "SMA* uses whatever memory it is given. With room for exactly the start and one optimal path (d + 1 nodes) it still returns an optimal solution every time, by forgetting the worst leaves and regenerating them when their remembered f becomes the best again; at depth 24 that costs 3,556.8 generated nodes, against 3,517.2 for RBFS with about 48 stored and 1,272.5 for A*, which stores every node it generates. More memory means less regeneration (3,377.5 with 50 nodes). One node fewer and no solution fits at all: it fails, after 481.3, 7,479.9 and 81,991.8 generated nodes on average at depths 8, 12 and 16, and on the deeper boards it is still searching after 100,000.",
          "SMA* 会用上给它的所有内存。当空间恰好够放起点和一条最优路径（d + 1 个节点）时，它仍然每次都返回最优解：忘掉最差的叶子，等它们记住的 f 再次成为最好时重新生成；在深度 24 这要生成 3,556.8 个节点，而 RBFS 为 3,517.2 个、存储约 48 个，A* 为 1,272.5 个，但它存储生成的每个节点。内存越多，重新生成越少（50 个节点时为 3,377.5）。少一个节点就什么解都放不下：它会失败，在深度 8、12 和 16 平均分别在生成 481.3、7,479.9 和 81,991.8 个节点后失败，在更深的棋盘上生成 100,000 个节点后仍在搜索。",
        )}
      </p>
    </div>
  );
}

/** SMA*: A* that forgets. */
export function SmaStarLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-sma-lab>
      <h3 className="font-medium">{t("SMA*: A* that forgets when memory is full", "SMA*：内存满时会遗忘的 A*")}</h3>
      <p className="text-sm">
        {t(
          "IDA* and RBFS use very little memory and pay for it by re-expanding nodes even when more memory is free. SMA* (simplified memory-bounded A*) behaves like A* until a fixed number of nodes is stored. Each step it takes the open node with the lowest f, the deepest on ties, and generates one successor; once all of a node's successors have been generated, its f becomes the lowest f below it. When memory overflows it deletes the shallowest leaf with the highest f, and that leaf's parent remembers its f, so the forgotten subtree is only regenerated when it looks best again. A successor at the last depth memory can hold that is not the goal gets f = ∞, since nothing below it would fit.",
          "IDA* 和 RBFS 用很少的内存，代价是即使还有空闲内存也要重复扩展节点。SMA*（simplified memory-bounded A*，简化的内存受限 A*）在存储的节点达到固定数量之前与 A* 一样。每一步它取 f 最低的开放节点（平局取最深），生成一个后继；一个节点的所有后继都生成过之后，它的 f 变为其下方最低的 f。内存溢出时，它删除最浅的 f 最高的叶子，该叶子的父节点记住它的 f，所以被遗忘的子树只在它再次看起来最好时才被重新生成。在内存能容纳的最后一层上、不是目标的后继得到 f = ∞，因为它下面什么都放不下。",
        )}
      </p>
      <SmaExplorer />
      <Predict
        question={{
          en: "Give SMA* a limit equal to the optimal number of slides d: one node too few to hold the start and an optimal path. What does it return?",
          zh: "给 SMA* 的上限等于最优步数 d：比容纳起点和一条最优路径少一个节点。它返回什么？",
        }}
        options={[
          { en: "A longer solution that does fit", zh: "一个放得下的更长的解" },
          { en: "The optimal solution, after more regenerating", zh: "最优解，只是要多重新生成一些" },
          { en: "Failure: no solution fits in memory", zh: "失败：没有解放得进内存" },
          { en: "Whichever solution it reaches first", zh: "最先到达的任何一个解" },
        ]}
        answer={2}
        explanation={{
          en: "No solution fits, so it can only fail. Every solution of the 8-puzzle is at least d slides long, so its path needs at least d + 1 nodes; every node at depth d − 1 that is not the goal gets f = ∞, and once those values have been backed up to the start, the lowest f in memory is ∞. On the depth-8 board above that takes 391 generated nodes with 8 nodes of memory (try it); on the boards of the table it takes 481.3 to 81,991.8 on average at depths 8 to 16, and the deeper ones are still going after 100,000. SMA* returns the best solution that fits in memory, and here none does.",
          zh: "没有解放得下，所以它只能失败。8 数码的每个解至少 d 步，所以它的路径至少需要 d + 1 个节点；深度 d − 1 上不是目标的节点都得到 f = ∞，这些值回传到起点后，内存中最低的 f 就是 ∞。在上面深度 8 的棋盘上，8 个节点的内存需要生成 391 个节点（可以试试）；在表中的棋盘上，深度 8 到 16 平均需要 481.3 到 81,991.8 个，更深的在生成 100,000 个后仍在继续。SMA* 返回放得进内存的最好的解，而这里一个都没有。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <SmaTable />}
    </div>
  );
}
