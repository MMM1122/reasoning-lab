"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { ARROW } from "@/lib/algorithms/mdp";
import { rtdpOptimal, type RtdpInit } from "@/lib/algorithms/rtdp";
import { lao, laoSetGrids, LAO_EPS, LAO_INITS, LAO_METHODS, LAO_NEAR, LAO_PROBLEMS, LAO_RTDP_SEEDS, LAO_RTDP_TRIALS, LAO_SETS, type LaoAlgo, type LaoMethod, type LaoRow, type LaoSet } from "@/lib/algorithms/lao";
import { INIT_NAMES } from "./RtdpLab";

/** laoRows() (recomputed by a unit test, about 100 s). */
export const LAO_RECORDED: LaoRow[] = [
  { set: "room", init: "distance", method: "vi", settle: 633, touched: 92, settled: 1, runs: 1, states: 92, total: 2300, finalError: 0 },
  { set: "room", init: "distance", method: "rtdp", settle: 63.8, touched: 12.9, settled: 10, runs: 10, states: 92, total: 12393.9, finalError: 0.0001 },
  { set: "room", init: "distance", method: "lao", settle: 231, touched: 11, settled: 1, runs: 1, states: 92, total: 8032, finalError: 0 },
  { set: "room", init: "distance", method: "ilao", settle: 75, touched: 22, settled: 1, runs: 1, states: 92, total: 1334, finalError: 0 },
  { set: "room", init: "loose", method: "vi", settle: 5049, touched: 92, settled: 1, runs: 1, states: 92, total: 6808, finalError: 0 },
  { set: "room", init: "loose", method: "rtdp", settle: 5420, touched: 92, settled: 10, runs: 10, states: 92, total: 17642.2, finalError: 0.0001 },
  { set: "room", init: "loose", method: "lao", settle: 35938, touched: 92, settled: 1, runs: 1, states: 92, total: 38474, finalError: 0 },
  { set: "room", init: "loose", method: "ilao", settle: 5090, touched: 92, settled: 1, runs: 1, states: 92, total: 6521, finalError: 0 },
  { set: "near", init: "distance", method: "vi", settle: 1732.8, touched: 203.6, settled: 30, runs: 30, states: 203.6, total: 7856.2, finalError: 0 },
  { set: "near", init: "distance", method: "rtdp", settle: 241.1, touched: 21.8, settled: 300, runs: 300, states: 203.6, total: 16132.2, finalError: 0.0001 },
  { set: "near", init: "distance", method: "lao", settle: 4828.2, touched: 43.9, settled: 30, runs: 30, states: 203.6, total: 8616, finalError: 0 },
  { set: "near", init: "distance", method: "ilao", settle: 115.5, touched: 29.3, settled: 30, runs: 30, states: 203.6, total: 1346.4, finalError: 0 },
  { set: "near", init: "loose", method: "vi", settle: 11714, touched: 203.6, settled: 30, runs: 30, states: 203.6, total: 30501.4, finalError: 0 },
  { set: "near", init: "loose", method: "rtdp", settle: 13928.9, touched: 201.2, settled: 300, runs: 300, states: 203.6, total: 29453.1, finalError: 0.0001 },
  { set: "near", init: "loose", method: "lao", settle: 213090.3, touched: 201.2, settled: 30, runs: 30, states: 203.6, total: 222087.5, finalError: 0 },
  { set: "near", init: "loose", method: "ilao", settle: 37006.3, touched: 201.2, settled: 30, runs: 30, states: 203.6, total: 44549.5, finalError: 0 },
  { set: "far", init: "distance", method: "vi", settle: 6615.1, touched: 202.7, settled: 30, runs: 30, states: 202.7, total: 9037.2, finalError: 0.0001 },
  { set: "far", init: "distance", method: "rtdp", settle: 4012.2, touched: 176.4, settled: 300, runs: 300, states: 202.7, total: 68934.9, finalError: 0 },
  { set: "far", init: "distance", method: "lao", settle: 34678.7, touched: 124.5, settled: 30, runs: 30, states: 202.7, total: 62617.5, finalError: 0 },
  { set: "far", init: "distance", method: "ilao", settle: 3982.7, touched: 186.3, settled: 30, runs: 30, states: 202.7, total: 8357.4, finalError: 0 },
  { set: "far", init: "loose", method: "vi", settle: 17060.2, touched: 202.7, settled: 30, runs: 30, states: 202.7, total: 32481.3, finalError: 0 },
  { set: "far", init: "loose", method: "rtdp", settle: 19833.5, touched: 199.3, settled: 300, runs: 300, states: 202.7, total: 81817.8, finalError: 0 },
  { set: "far", init: "loose", method: "lao", settle: 212876.8, touched: 199.3, settled: 30, runs: 30, states: 202.7, total: 216195.6, finalError: 0 },
  { set: "far", init: "loose", method: "ilao", settle: 61336.1, touched: 199.3, settled: 30, runs: 30, states: 202.7, total: 67562.6, finalError: 0 },
];

type T = (en: string, zh: string) => string;
const EXPLORER_PROBLEMS = 10;
export const setLabel = (t: T, s: LaoSet) => (s === "room" ? t("open room, goal 5 moves away", "空旷房间，目标 5 步之外") : s === "near" ? t(`16 × 16, goal ${LAO_NEAR} moves away`, `16 × 16，目标 ${LAO_NEAR} 步之外`) : t("16 × 16, goal in the far corner", "16 × 16，目标在对角"));
export const methodLabel = (t: T, m: LaoMethod) => (m === "vi" ? t("value iteration", "值迭代") : m === "rtdp" ? "RTDP" : m === "lao" ? "LAO*" : t("improved LAO*", "改进 LAO*"));
const at = (rows: LaoRow[], s: LaoSet, i: RtdpInit, m: LaoMethod) => rows.find((r) => r.set === s && r.init === i && r.method === m)!;

/** LAO*: heuristic search for an MDP from one start state. */
export function LaoLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const il = at(LAO_RECORDED, "near", "distance", "ilao");
  const vi = at(LAO_RECORDED, "near", "distance", "vi");
  const rt = at(LAO_RECORDED, "near", "distance", "rtdp");
  const answer = il.touched < 50 ? 0 : il.touched < 150 ? 1 : 2;
  return (
    <div className="mt-8 space-y-3 border-t border-line pt-4" data-lao-lab>
      <h3 className="font-medium">{t("LAO*: heuristic search that finds policies with loops", "LAO*：能找到带环策略的启发式搜索")}</h3>
      <p className="text-sm">
        {t(
          "A* finds a path from one start state without looking at most of the graph, because an admissible heuristic tells it what it can skip. LAO* does the same for an MDP, where the answer is not a path but a policy, and where slips can bring the agent back to a state it left, so the solution can contain loops. It keeps an explicit graph of expanded states; following the current best action from the start through that graph gives the best partial solution graph, whose unexpanded states are its tips. It expands tips and revises values by dynamic programming on the expanded states only. Values start at an upper bound on V*, the MDP version of an admissible heuristic, so a part of the grid the bound already rules out is never expanded.",
          "A* 从一个起点找路径时不必看图的大部分，因为可采纳启发式告诉它哪些可以跳过。LAO* 为 MDP 做同样的事，这里的答案不是路径而是策略，而且滑动可能把智能体带回它离开过的状态，所以解可以包含环。它维护一个由已扩展状态组成的显式图；从起点沿当前最佳动作穿过这个图，就得到最佳部分解图（best partial solution graph），其中未扩展的状态是它的叶端（tip）。它扩展叶端，并只在已扩展状态上用动态规划修正值。值从 V* 的上界开始，这是可采纳启发式在 MDP 中的对应物，所以上界已经排除的网格部分永远不会被扩展。",
        )}
      </p>
      <pre className="overflow-x-auto border border-line bg-surface p-2 font-mono text-[11.5px] leading-relaxed">
        {t(
          `V(s) ← upper bound H(s) for every s;  expanded ← {}\nrepeat:\n  G ← states reached from start by marked (greedy) actions through expanded states\n  if G has unexpanded non-terminal states (tips):\n    LAO*:          expand the first tip t; Z ← t and its ancestors in G\n                   value iteration on Z until no change > ${LAO_EPS}\n    improved LAO*: depth-first over G, expand every tip met,\n                   back up each visited state once in postorder\n  else:\n    value iteration on G; stop if its first sweep changes nothing > ${LAO_EPS}`,
          `对每个 s：V(s) ← 上界 H(s)；已扩展 ← {}\n重复：\n  G ← 从起点沿标记（贪婪）动作穿过已扩展状态能到达的状态\n  若 G 中有未扩展的非终止状态（叶端）：\n    LAO*：    扩展第一个叶端 t；Z ← t 及其在 G 中的祖先\n              在 Z 上做值迭代，直到没有变化 > ${LAO_EPS}\n    改进 LAO*：深度优先遍历 G，扩展遇到的每个叶端，\n              按后序对每个访问过的状态备份一次\n  否则：\n    在 G 上做值迭代；若第一次扫描没有变化 > ${LAO_EPS} 就停止`,
        )}
      </pre>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `After Hansen and Zilberstein, "LAO*: A heuristic search algorithm that finds solutions with loops" (Artificial Intelligence 129, 2001), which gives both versions. The problem is the lab's: maximise discounted reward, γ = 0.95, intended move 0.8, step reward −0.04, goal +1, pit −1. The bounds are the RTDP lab's. Ties between actions go to N, E, S, W order.`,
          `参照 Hansen 和 Zilberstein 的《LAO*: A heuristic search algorithm that finds solutions with loops》（Artificial Intelligence 129，2001），其中给出了两个版本。问题与本实验室相同：最大化折扣奖励，γ = 0.95，按意图移动的概率 0.8，步奖励 −0.04，目标 +1，陷阱 −1。上界与 RTDP 实验相同。动作相同时按 N、E、S、W 顺序取。`,
        )}
      </p>
      <LaoExplorer />
      <Predict
        question={{
          en: `On ${LAO_PROBLEMS} seeded 16 × 16 grids with the goal ${LAO_NEAR} moves from the start (about ${Math.round(il.states)} states each) and the distance bound, how many different states does improved LAO* back up before V(start) stays within 0.01 of V*(start)?`,
          zh: `在 ${LAO_PROBLEMS} 个带种子的 16 × 16 网格上（目标离起点 ${LAO_NEAR} 步，每个约 ${Math.round(il.states)} 个状态），使用距离上界，在 V(start) 稳定在 V*(start) 的 0.01 以内之前，改进 LAO* 备份了多少个不同的状态？`,
        }}
        options={[
          { en: "Fewer than 50", zh: "少于 50 个" },
          { en: "50 to 150", zh: "50 到 150 个" },
          { en: "Nearly all of them", zh: "几乎全部" },
        ]}
        answer={answer}
        explanation={{
          en: `Fewer than 50: ${il.touched.toFixed(1)} on average, with ${il.settle.toFixed(1)} backups. Value iteration from the same bound needs ${vi.settle.toFixed(1)} backups, touching every state, and RTDP ${rt.settle.toFixed(1)} backups over ${rt.touched.toFixed(1)} states. The bound says that states far from the start and the goal cannot be worth reaching, so the search never expands them. The table shows where that stops being true.`,
          zh: `少于 50 个：平均 ${il.touched.toFixed(1)} 个，备份 ${il.settle.toFixed(1)} 次。从同样的上界出发，值迭代需要 ${vi.settle.toFixed(1)} 次备份，碰遍每个状态，RTDP 需要在 ${rt.touched.toFixed(1)} 个状态上做 ${rt.settle.toFixed(1)} 次。上界表明远离起点和目标的状态不值得去，所以搜索从不扩展它们。表格显示这在什么情况下不再成立。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <LaoTable />}
    </div>
  );
}

export function LaoExplorer({ initialSet = "near" as LaoSet, initialProblem = 0, initialInit = "distance" as RtdpInit, initialAlgo = "ilao" as LaoAlgo }: { initialSet?: LaoSet; initialProblem?: number; initialInit?: RtdpInit; initialAlgo?: LaoAlgo }) {
  const { t } = useT();
  const [set, setSet] = useState<LaoSet>(initialSet);
  const [p, setP] = useState(initialProblem);
  const [init, setInit] = useState<RtdpInit>(initialInit);
  const [algo, setAlgo] = useState<LaoAlgo>(initialAlgo);
  const [kRaw, setKRaw] = useState(Infinity);
  const grid = useMemo(() => laoSetGrids(set, EXPLORER_PROBLEMS)[set === "room" ? 0 : p], [set, p]);
  const run = useMemo(() => lao(grid, init, algo, true), [grid, init, algo]);
  const vStar = useMemo(() => rtdpOptimal(grid.m)[grid.start[0]][grid.start[1]], [grid]);
  const last = run.events.length;
  const k = Math.min(kRaw, last);
  const reset = <V,>(set: (v: V) => void) => (v: V) => {
    set(v);
    setKRaw(Infinity);
  };
  const { m, start } = grid;
  const ev = k > 0 ? run.events[k - 1] : null;
  const expandedNow = new Set(run.order.slice(0, ev ? ev.expanded : 0));
  const graph = new Map(ev ? ev.graph : []);
  const tips = new Set(ev ? ev.tips : [start[0] * m.cols + start[1]]);
  const added = new Set(ev ? ev.added : []);
  const startValue = ev ? ev.startValue : run.startTrace[0];
  const cell = 20;
  const kindText = !ev ? t("start: nothing expanded", "开始：尚未扩展") : ev.kind === "converge" ? t("convergence test on the solution graph", "在解图上做收敛测试") : ev.kind === "pass" ? t(`one pass: ${ev.added.length} tips expanded`, `一次遍历：扩展了 ${ev.added.length} 个叶端`) : t("one tip expanded, values revised on its ancestors", "扩展了一个叶端，并在其祖先上修正值");
  return (
    <div className="space-y-2 border border-line p-3" data-lao={`${set}|${set === "room" ? 1 : p + 1}|${init}|${algo}|${last},${run.order.length},${run.backups}|${k}|${startValue.toFixed(4)}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("LAO* grid", "LAO* 网格")}</span>
          <select className={`${selectClass} max-w-full`} value={set} onChange={(e) => reset(setSet)(e.target.value as LaoSet)}>
            {LAO_SETS.map((s) => (
              <option key={s} value={s}>
                {setLabel(t, s)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("LAO* starting values", "LAO* 初始值")}</span>
          <select className={`${selectClass} max-w-full`} value={init} onChange={(e) => reset(setInit)(e.target.value as RtdpInit)}>
            {LAO_INITS.map((i) => (
              <option key={i} value={i}>
                {t(INIT_NAMES[i].en, INIT_NAMES[i].zh)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("LAO* version", "LAO* 版本")}</span>
          <select className={`${selectClass} max-w-full`} value={algo} onChange={(e) => reset(setAlgo)(e.target.value as LaoAlgo)}>
            {(["lao", "ilao"] as LaoAlgo[]).map((a) => (
              <option key={a} value={a}>
                {methodLabel(t, a)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {set !== "room" && <Slider label={t("LAO* problem", "LAO* 问题")} value={p} min={0} max={EXPLORER_PROBLEMS - 1} onChange={reset(setP)} format={(v) => t(`${v + 1} of ${EXPLORER_PROBLEMS}`, `第 ${v + 1} 个，共 ${EXPLORER_PROBLEMS} 个`)} />}
        <Slider label={t("LAO* step", "LAO* 步骤")} value={k} min={0} max={last} onChange={setKRaw} format={(v) => t(`${v} of ${last}`, `${v}，共 ${last}`)} />
      </div>
      <figure className="space-y-1">
        <svg viewBox={`0 0 ${m.cols * cell} ${m.rows * cell}`} className="w-full max-w-[24rem] border border-line" role="img" aria-label={t("grid with expanded states, the best solution graph and its tips", "带已扩展状态、最佳解图及其叶端的网格")}>
          {m.cells.flatMap((row, r) =>
            row.map((c, col) => {
              const i = r * m.cols + col;
              const x = col * cell;
              const y = r * cell;
              const fill = c.wall ? "var(--text)" : c.terminal ? (c.reward > 0 ? "var(--solution)" : "var(--error)") : tips.has(i) ? "var(--current)" : graph.has(i) ? "var(--frontier)" : expandedNow.has(i) ? "var(--explored)" : "var(--surface)";
              return (
                <g key={i}>
                  <rect x={x} y={y} width={cell} height={cell} fill={fill} fillOpacity={graph.has(i) && !tips.has(i) ? 0.55 : 1} stroke="var(--border)" strokeWidth={0.5} />
                  {added.has(i) && <rect x={x + 2} y={y + 2} width={cell - 4} height={cell - 4} fill="none" stroke="var(--text)" strokeWidth={1.2} />}
                  {graph.has(i) && (
                    <text x={x + cell / 2} y={y + cell / 2 + 4} fontSize={11} textAnchor="middle" fill="var(--text)">
                      {ARROW[graph.get(i)!]}
                    </text>
                  )}
                  {c.terminal && (
                    <text x={x + cell / 2} y={y + cell / 2 + 4} fontSize={10} textAnchor="middle" fill="var(--bg)" fontWeight={700}>
                      {c.reward > 0 ? "G" : "P"}
                    </text>
                  )}
                  {r === start[0] && col === start[1] && (
                    <text x={graph.has(i) ? x + 4 : x + cell / 2} y={graph.has(i) ? y + 7 : y + cell / 2 + 4} fontSize={graph.has(i) ? 6 : 10} textAnchor="middle" fill="var(--text)" fontWeight={700}>
                      S
                    </text>
                  )}
                </g>
              );
            }),
          )}
        </svg>
        <figcaption className="max-w-[24rem] font-mono text-[11px] text-muted">
          {t(
            "Blue with arrows: the best solution graph and its marked actions (S marks the start, its first state); amber: its tips; green tint: expanded but off the solution graph; outlined: expanded in this step; bright green G: goal; red P: pit; solid squares in the text colour: walls.",
            "带箭头的蓝色：最佳解图及其标记动作（S 标出起点，即它的第一个状态）；琥珀色：它的叶端；淡绿色：已扩展但不在解图上；描边：本步扩展；亮绿色 G：目标；红色 P：陷阱；与文字同色的实心方格：墙。",
          )}
        </figcaption>
      </figure>
      <p className="font-mono text-xs">
        {t(
          `${kindText}; expanded ${expandedNow.size}, solution graph ${graph.size}, tips ${ev ? ev.tips!.length : 1}, backups ${ev ? ev.backups : 0}; V(start) ${startValue.toFixed(4)}, V*(start) ${vStar.toFixed(4)}`,
          `${kindText}；已扩展 ${expandedNow.size}，解图 ${graph.size}，叶端 ${ev ? ev.tips!.length : 1}，备份 ${ev ? ev.backups : 0}；V(start) ${startValue.toFixed(4)}，V*(start) ${vStar.toFixed(4)}`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `${methodLabel(t, algo)} stops after ${run.backups} backups, having expanded ${run.order.length} of ${m.cells.flat().filter((c) => !c.wall && !c.terminal).length} states; its final solution graph has ${run.solution.length}. V(start) never drops below V*(start), because every value starts at an upper bound and a backup of upper bounds is again an upper bound.`,
          `${methodLabel(t, algo)} 在 ${run.backups} 次备份后停止，扩展了 ${m.cells.flat().filter((c) => !c.wall && !c.terminal).length} 个状态中的 ${run.order.length} 个；最终的解图有 ${run.solution.length} 个状态。V(start) 从不低于 V*(start)，因为每个值都从上界开始，而对上界做备份得到的仍是上界。`,
        )}
      </p>
    </div>
  );
}

export function LaoTable({ rows = LAO_RECORDED }: { rows?: LaoRow[] }) {
  const { t } = useT();
  const groups = LAO_SETS.flatMap((s) => LAO_INITS.map((i) => ({ s, i, cells: LAO_METHODS.map((m) => at(rows, s, i, m)) })));
  const fewest = (cells: LaoRow[]) => cells.reduce((x, y) => (y.settle < x.settle ? y : x));
  return (
    <div className="space-y-2" data-lao-table={groups.map((g) => `${g.s}/${g.i}:${fewest(g.cells).method}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("LAO* comparison table", "LAO* 比较表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("grids (states), bound", "网格（状态数），上界")}</th>
              {LAO_METHODS.map((m) => (
                <th key={m} className="whitespace-nowrap pr-3 font-normal">
                  {methodLabel(t, m)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => {
              const best = fewest(g.cells);
              return (
                <tr key={`${g.s}${g.i}`} className="border-t border-line">
                  <td className="whitespace-nowrap pr-3">{`${g.s === "room" ? t("room", "房间") : g.s === "near" ? t("near", "近") : t("far", "远")} (${Math.round(g.cells[0].states)}), ${g.i === "distance" ? t("distance", "距离") : t("loose", "宽松")}`}</td>
                  {g.cells.map((c) => (
                    <td key={c.method} className={`whitespace-nowrap pr-3 ${c === best ? "font-semibold text-[var(--frontier)]" : ""}`}>
                      {`${c.settle.toFixed(1)} · ${c.touched.toFixed(1)}`}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Each cell: mean backups until V(start) stays within 0.01 of V*(start) · mean different states backed up by then. Room: one grid; near and far: ${LAO_PROBLEMS} seeded grids each; RTDP: ${LAO_RTDP_SEEDS} seeds per grid, ${LAO_RTDP_TRIALS} trials. Every run settled. Value iteration is synchronous and starts from the same bound. The fewest backups in each row are highlighted. At termination the mean error in V(start) is at most 0.0001 for every method.`,
          `每格：V(start) 稳定在 V*(start) 的 0.01 以内之前的平均备份次数 · 到那时备份过的不同状态的平均数。房间：一个网格；近和远：各 ${LAO_PROBLEMS} 个带种子网格；RTDP：每个网格 ${LAO_RTDP_SEEDS} 个种子，${LAO_RTDP_TRIALS} 次试验。每次运行都稳定了。值迭代是同步的，从同样的上界出发。每行最少的备份次数高亮显示。结束时每种方法的 V(start) 平均误差至多为 0.0001。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "With the distance bound, improved LAO* settles the start's value with far fewer backups than value iteration when the goal is near: 75 against 633 in the room and 115.5 against 1,732.8 on the near grids, touching 22 of 92 and 29.3 of 204 states. When the goal is in the far corner, slips spread the best solution graph over most of the grid (186.3 of 203 states) and the saving shrinks to 3,982.7 against 6,615.1, level with RTDP. The first version of LAO* touches the fewest states on two of the three sets but does 3 to 42 times the backups of the improved one, because it runs value iteration to convergence on all the ancestors after every single expansion. With the loose bound nothing can be ruled out: every heuristic method touches nearly every state, value iteration has the fewest backups in every row, and the first version of LAO* needs 7 to 18 times as many. RTDP has no test for when to stop; LAO* does.",
          "使用距离上界、目标较近时，改进 LAO* 让起点的值稳定下来所用的备份远少于值迭代：房间里 75 对 633，近网格上 115.5 对 1,732.8，只碰了 92 个中的 22 个、204 个中的 29.3 个状态。当目标在对角时，滑动使最佳解图铺满网格的大部分（203 个中的 186.3 个），节省缩小到 3,982.7 对 6,615.1，与 RTDP 持平。LAO* 的第一个版本在三组中的两组上碰的状态最少，但备份次数是改进版的 3 到 42 倍，因为它每扩展一个状态都要在所有祖先上把值迭代跑到收敛。用宽松上界时什么都排除不了：每种启发式方法几乎碰遍所有状态，值迭代在每一行的备份都最少，LAO* 第一个版本需要 7 到 18 倍。RTDP 没有何时停止的检验；LAO* 有。",
        )}
      </p>
    </div>
  );
}
