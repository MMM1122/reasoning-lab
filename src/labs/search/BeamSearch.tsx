"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { GRID_PRESETS } from "@/data/presets/search";
import { BEAM_WIDTHS, beamSearch, beamTable, type BeamResult } from "@/lib/algorithms/beam";
import { presetGrid } from "@/lib/algorithms/weightedAstar";
import type { GridWorld } from "@/lib/algorithms/search";

const LAYERS_SHOWN = 5;
const title = (id: string, t: (en: string, zh: string) => string) => {
  const p = GRID_PRESETS.find((x) => x.id === id)!;
  return t(p.title.en, p.title.zh);
};

/** Beam search on the grid presets, against A*. */
export function BeamSearch() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const table = useMemo(() => beamTable(), []);
  const mud = table.find((r) => r.preset === "mud")!;
  const cost = (k: number) => mud.beams.find((b) => b.k === k)!.cost;
  const monotone = table.every((r) => r.beams.every((b, i) => i === 0 || r.beams[i - 1].cost === null || (b.cost !== null && b.cost <= r.beams[i - 1].cost!)));
  return (
    <div className="space-y-3 border-t border-line pt-4" data-beam>
      <h3 className="font-medium">{t("Beam search: A*'s ranking with a fixed memory", "束搜索：用固定内存做 A* 的排序")}</h3>
      <p className="text-sm">
        {t(
          "A* can hold a huge frontier. Beam search caps it: it goes depth by depth, generates the successors of every node in the beam, ranks them by f = g + h (Manhattan distance), keeps the best k as the next beam and throws the rest away for good. It stops at the first depth where the goal enters the beam. Memory stays at about k nodes per depth, but nothing guarantees that the path found is the cheapest, or that one is found at all.",
          "A* 的前沿可能非常大。束搜索（beam search）给它设了上限：它一层一层地进行，生成束中每个节点的后继，按 f = g + h（曼哈顿距离）排序，保留最好的 k 个作为下一层的束，其余永久丢弃。目标第一次进入束的那一层它就停止。每层内存约为 k 个节点，但不能保证找到的路径最便宜，甚至不能保证找到路径。",
        )}
      </p>
      <Predict
        question={{ en: `Beam widths ${BEAM_WIDTHS.join(", ")} on the four grid presets. Does a wider beam always find a path at least as cheap as a narrower one?`, zh: `在四个网格预设上使用束宽 ${BEAM_WIDTHS.join("、")}。更宽的束找到的路径总是至少和更窄的束一样便宜吗？` }}
        options={[
          { en: "Yes, more memory never hurts", zh: "是，内存更多不会更差" },
          { en: "No, sometimes it finds a dearer path", zh: "不，有时会找到更贵的路径" },
        ]}
        answer={monotone ? 0 : 1}
        explanation={{
          en: `No. In the mud swamp, widths 1 to 8 find the cheapest path (cost ${cost(8)}), but width 16 returns one costing ${cost(16)}. Beam search stops at the first depth where the goal is in the beam, and depth counts steps, not cost: a 16-wide beam has room for paths straight through the mud, which reach the goal in fewer steps than the detour, so they arrive first. A* has no such problem, because it orders the whole search by f.`,
          zh: `不。在泥沼中，束宽 1 到 8 都找到最便宜的路径（代价 ${cost(8)}），束宽 16 却返回代价 ${cost(16)} 的路径。束搜索在目标第一次进入束的那一层就停止，而层数计的是步数而不是代价：宽 16 的束容得下直接穿过泥地的路径，它们比绕道的路径步数更少，于是先到达目标。A* 没有这个问题，因为它按 f 安排整个搜索。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <BeamRun />
          <BeamTable />
        </>
      )}
    </div>
  );
}

function BeamRun() {
  const { t } = useT();
  const [preset, setPreset] = useState("mud");
  const [k, setK] = useState(16);
  const grid = useMemo(() => presetGrid(preset), [preset]);
  const res = useMemo(() => beamSearch(grid, k), [grid, k]);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-0.5 font-mono text-xs text-muted">
          {t("Grid", "网格")}
          <select className={selectClass} value={preset} onChange={(e) => setPreset(e.target.value)}>
            {GRID_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {title(p.id, t)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5 font-mono text-xs text-muted">
          {t("beam width k", "束宽 k")}
          <select className={selectClass} value={k} onChange={(e) => setK(Number(e.target.value))}>
            {BEAM_WIDTHS.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        </label>
      </div>
      <BeamView grid={grid} res={res} k={k} />
    </div>
  );
}

/** The grid with every node the beam kept and the path found, and the first layers' kept and pruned nodes. */
export function BeamView({ grid, res, k }: { grid: GridWorld; res: BeamResult; k: number }) {
  const { t } = useT();
  const kept = new Set(res.layers.flatMap((l) => l.kept.map((n) => n.id)));
  const onPath = new Set(res.path);
  const node = (n: { id: string; g: number; h: number }) => `(${n.id}) ${n.g}+${n.h}=${n.g + n.h}`;
  return (
    <div className="space-y-2" data-beam-run={res.found ? `${res.cost}|${res.path.length - 1}|${res.expanded}` : `none|${res.expanded}`}>
      <div className="overflow-x-auto">
        <div className="inline-grid gap-px bg-line p-px" style={{ gridTemplateColumns: `repeat(${grid.cols}, 14px)` }} role="img" aria-label={t(`Grid with the ${kept.size} cells the beam kept${res.found ? ` and the path found, ${res.path.length - 1} steps` : ""}.`, `网格：束保留过的 ${kept.size} 个格子${res.found ? `，以及找到的 ${res.path.length - 1} 步路径` : ""}。`)}>
          {grid.cells.flatMap((row, r) =>
            row.map((cell, c) => {
              const id = `${r},${c}`;
              const isS = r === grid.start[0] && c === grid.start[1],
                isG = r === grid.goal[0] && c === grid.goal[1];
              const bg = cell === "wall" ? "bg-fg/70" : onPath.has(id) ? "bg-solution" : kept.has(id) ? "bg-explored" : cell === "mud" ? "bg-[var(--warning)]/30" : "bg-surface";
              return (
                <span key={id} className={`flex h-[14px] w-[14px] items-center justify-center font-mono text-[9px] ${bg} ${onPath.has(id) ? "text-bg" : ""}`}>
                  {isS ? "S" : isG ? "G" : cell === "mud" ? "~" : ""}
                </span>
              );
            }),
          )}
        </div>
      </div>
      <p className="text-sm">
        {res.found
          ? t(
              `Width ${k}: path of ${res.path.length - 1} steps, cost ${res.cost}, after expanding ${res.expanded} nodes; at most ${res.maxHeld} nodes held at once. Dark green: every cell the beam ever kept; bright green: the path; ~ or amber: mud (cost 5 to enter).`,
              `束宽 ${k}：路径 ${res.path.length - 1} 步，代价 ${res.cost}，共扩展 ${res.expanded} 个节点；同时最多保存 ${res.maxHeld} 个节点。深绿：束保留过的格子；亮绿：路径；~ 或琥珀色：泥地（进入代价 5）。`,
            )
          : t(
              `Width ${k}: no path found after expanding ${res.expanded} nodes. Every successor of the last beam had been used already, so the beam emptied, though a path exists for A*.`,
              `束宽 ${k}：扩展 ${res.expanded} 个节点后没有找到路径。最后一层束的后继都已经用过，于是束变空了，尽管 A* 能找到路径。`,
            )}
      </p>
      <div className="overflow-x-auto">
        <table className="whitespace-nowrap border border-line font-mono text-[11px]">
          <caption className="sr-only">{t("The first depths of the beam: nodes kept and nodes pruned, as (row,column) g+h=f", "束的前几层：保留和剪掉的节点，格式为 (行,列) g+h=f")}</caption>
          <thead>
            <tr className="text-muted">
              <th className="px-2 text-left font-normal">{t("depth", "层")}</th>
              <th className="px-2 text-left font-normal">{t("kept (row,col) g+h=f", "保留 (行,列) g+h=f")}</th>
              <th className="px-2 text-left font-normal">{t("pruned", "剪掉")}</th>
            </tr>
          </thead>
          <tbody>
            {res.layers.slice(1, LAYERS_SHOWN + 1).map((l) => (
              <tr key={l.depth} className="border-t border-line align-top">
                <td className="px-2">{l.depth}</td>
                <td className="px-2">{l.kept.slice(0, 3).map(node).join(", ") + (l.kept.length > 3 ? t(` … ${l.kept.length - 3} more`, ` … 另 ${l.kept.length - 3} 个`) : "")}</td>
                <td className="px-2">{l.pruned.length ? (l.pruned.length <= 2 ? l.pruned.map(node).join(", ") : t(`${l.pruned.length} nodes, best ${node(l.pruned[0])}`, `${l.pruned.length} 个，最好的 ${node(l.pruned[0])}`)) : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Cost and nodes expanded for every width against A* on every preset. */
export function BeamTable() {
  const { t } = useT();
  const rows = useMemo(() => beamTable(), []);
  const cell = (c: number | null, e: number, opt: number | null) => (
    <span className={c !== null && opt !== null && c > opt ? "text-warn" : ""}>{c === null ? t(`failed (${e})`, `失败（${e}）`) : `${c} (${e})`}</span>
  );
  return (
    <div className="space-y-1">
      <div className="overflow-x-auto">
        <table className="whitespace-nowrap border border-line font-mono text-[11.5px]" data-beam-table={rows.map((r) => r.beams.map((b) => b.cost ?? "x").join(",")).join("|")}>
          <thead>
            <tr className="text-muted">
              <th className="px-2 text-left font-normal">{t("grid", "网格")}</th>
              <th className="px-2 text-right font-normal">A*</th>
              {BEAM_WIDTHS.map((k) => (
                <th key={k} className="px-2 text-right font-normal">
                  k = {k}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.preset} className="border-t border-line">
                <td className="px-2">{title(r.preset, t)}</td>
                <td className="px-2 text-right">{cell(r.astar.cost, r.astar.expanded, r.astar.cost)}</td>
                {r.beams.map((b) => (
                  <td key={b.k} className="px-2 text-right">
                    {cell(b.cost, b.expanded, r.astar.cost)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          "Each cell is path cost (nodes expanded); amber marks a path dearer than A*'s. Width 1 is greedy hill climbing on f, and fails in the wall maze when it walks into a dead end. Widening helps on the whole, but not steadily: in the dead-end pocket width 2 does worse than width 1, and in the mud swamp width 16 does worse than width 8. Nodes expanded grow with k: width 1 expands one node per depth.",
          "每格是路径代价（扩展节点数）；琥珀色表示比 A* 的路径更贵。束宽 1 就是对 f 的贪心爬山，在墙壁迷宫里走进死胡同而失败。加宽总体上有帮助，但并不稳定：在死胡同口袋中束宽 2 比束宽 1 更差，在泥沼中束宽 16 比束宽 8 更差。扩展节点数随 k 增长：束宽 1 每层只扩展一个节点。",
        )}
      </p>
    </div>
  );
}
