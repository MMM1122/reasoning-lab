"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { GRAPH_PRESETS, GRID_PRESETS, parseGridLayout } from "@/data/presets/search";
import { usePlayer } from "@/hooks/usePlayer";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import {
  analyzeHeuristic,
  cellId,
  displayFrontier,
  emptyGrid,
  euclidHeuristic,
  fmt,
  gridHeuristic,
  gridToGraph,
  runSearch,
  SEARCH_PSEUDOCODE,
  IDDFS_PSEUDOCODE,
  IDASTAR_PSEUDOCODE,
  BIBFS_PSEUDOCODE,
  trueCostToGoal,
  type Cell,
  type GridHeuristic,
  type GridWorld,
  type SearchAlgorithm,
  type SearchGraph,
  type SearchMode,
  type SearchState,
} from "@/lib/algorithms/search";
import { mulberry32 } from "@/lib/random/rng";
import { SimControls, buttonClass, btnActive, selectClass } from "@/components/simulation/Controls";
import { Pseudocode } from "@/components/simulation/Pseudocode";
import { Explanation, Metric, Panel, Toggle } from "@/components/simulation/StatePanel";
import { useEasterEggs } from "@/store/eastereggs";
import { takeReopen } from "@/store/notebook";
import { readPresetParam } from "@/lib/learning/presetParam";
import { toCSV } from "@/lib/statistics/stats";
import { download } from "@/lib/persistence/download";
import { clamp, freeSpot, keyAction, moveCursor } from "@/components/visualization/keyboard";

const SHORT_NAMES: Record<SearchAlgorithm, string> = { bfs: "BFS", dfs: "DFS", ucs: "UCS", greedy: "Greedy", astar: "A*", iddfs: "IDDFS", idastar: "IDA*", bibfs: "BiBFS" };
export const ALGO_NAMES: Record<SearchAlgorithm, { en: string; zh: string }> = {
  bfs: { en: "Breadth-First (BFS)", zh: "广度优先 (BFS)" },
  dfs: { en: "Depth-First (DFS)", zh: "深度优先 (DFS)" },
  ucs: { en: "Uniform-Cost (UCS)", zh: "一致代价 (UCS)" },
  greedy: { en: "Greedy Best-First", zh: "贪婪最佳优先 (Greedy)" },
  astar: { en: "A*", zh: "A* 搜索" },
  iddfs: { en: "Iterative Deepening (IDDFS)", zh: "迭代加深 (IDDFS)" },
  idastar: { en: "Iterative Deepening A* (IDA*)", zh: "迭代加深 A* (IDA*)" },
  bibfs: { en: "Bidirectional BFS", zh: "双向广度优先 (bidirectional BFS)" },
};
const ALGOS = Object.keys(ALGO_NAMES) as SearchAlgorithm[];

type EnvKind = "graph" | "grid";
type GraphTool = "move" | "node" | "edge" | "delete" | "start" | "goal";
type GridTool = "wall" | "mud" | "erase" | "start" | "goal";

interface LabConfig {
  env: EnvKind;
  graph: SearchGraph;
  start: string;
  goal: string;
  hOverrides: Record<string, number>;
  grid: GridWorld;
  gridH: GridHeuristic;
  algorithm: SearchAlgorithm;
  compareWith: SearchAlgorithm | null;
  mode: SearchMode;
  allowReopen: boolean;
}

function presetConfig(id: string): Partial<LabConfig> {
  const p = GRAPH_PRESETS.find((x) => x.id === id)!;
  return { env: "graph", graph: p.graph, start: p.start, goal: p.goal, hOverrides: p.heuristic ?? {}, algorithm: p.compare[0], compareWith: p.compare[1] };
}
function gridPreset(id: string): GridWorld {
  const p = GRID_PRESETS.find((x) => x.id === id)!;
  const { cells, start, goal } = parseGridLayout(p.layout);
  return { rows: cells.length, cols: cells[0].length, cells, start, goal };
}

const INITIAL: LabConfig = {
  env: "graph",
  ...(presetConfig("trap") as Pick<LabConfig, "graph" | "start" | "goal" | "hOverrides" | "algorithm" | "compareWith">),
  grid: gridPreset("maze"),
  gridH: "manhattan",
  mode: "graph",
  allowReopen: true,
};

function nodeColor(id: string, s: SearchState): string {
  if (s.solution?.includes(id)) return "var(--solution)";
  if (s.current?.node === id) return "var(--current)";
  if (s.frontier.some((f) => f.node === id)) return "var(--frontier)";
  if (id in s.explored) return "var(--explored)";
  return "var(--unvisited)";
}

/* ---------------- Graph view & editor ---------------- */

function GraphView({
  graph,
  start,
  goal,
  heuristic,
  state,
  editable,
  tool,
  onChange,
  selected,
  setSelected,
  showH,
}: {
  graph: SearchGraph;
  start: string;
  goal: string;
  heuristic: Record<string, number>;
  state: SearchState | null;
  editable: boolean;
  tool: GraphTool;
  onChange?: (g: SearchGraph, start?: string, goal?: string) => void;
  selected?: { kind: "node" | "edge"; id: string } | null;
  setSelected?: (s: { kind: "node" | "edge"; id: string } | null) => void;
  showH: boolean;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [edgeFrom, setEdgeFrom] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const pos = (ev: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: ((ev.clientX - r.left) / r.width) * 100, y: ((ev.clientY - r.top) / r.height) * 60 };
  };
  const deleteNode = (id: string) => {
    if (!onChange || id === start || id === goal) return;
    onChange({ ...graph, nodes: graph.nodes.filter((n) => n.id !== id), edges: graph.edges.filter((e) => e.from !== id && e.to !== id) });
  };
  const nodeKey = (ev: React.KeyboardEvent, id: string) => {
    const a = keyAction(ev.key, ev.shiftKey);
    if (!a || !editable || !onChange) return;
    ev.preventDefault();
    if (a.kind === "activate") clickNode(id);
    else if (a.kind === "delete") deleteNode(id);
    else if (a.kind === "cancel") {
      setEdgeFrom(null);
      setSelected?.(null);
    } else if (a.kind === "move") onChange({ ...graph, nodes: graph.nodes.map((n) => (n.id === id ? { ...n, x: clamp(n.x + a.dx, 3, 97), y: clamp(n.y + a.dy, 3, 57) } : n)) });
  };
  const edgeKey = (ev: React.KeyboardEvent, e: SearchGraph["edges"][number]) => {
    const a = keyAction(ev.key, ev.shiftKey);
    if (!a || !editable || !onChange || a.kind === "move") return;
    ev.preventDefault();
    const eid = `${e.from}|${e.to}`;
    if (a.kind === "delete" || (a.kind === "activate" && tool === "delete")) onChange({ ...graph, edges: graph.edges.filter((x) => x !== e) });
    else if (a.kind === "activate") setSelected?.({ kind: "edge", id: eid });
    else if (a.kind === "cancel") setSelected?.(null);
    else if (a.kind === "adjust") onChange({ ...graph, edges: graph.edges.map((x) => (x === e ? { ...x, cost: Math.max(0, x.cost + a.delta) } : x)) });
  };
  const nodeAt = (id: string) => graph.nodes.find((n) => n.id === id)!;
  const sol = state?.solution ?? [];
  const onEdgeOfSolution = (a: string, b: string) => sol.some((x, i) => i > 0 && ((sol[i - 1] === a && x === b) || (sol[i - 1] === b && x === a)));

  const clickBackground = (ev: React.PointerEvent) => {
    if (!editable || tool !== "node" || !onChange) return;
    const p = pos(ev);
    let k = 1;
    while (graph.nodes.some((n) => n.id === `N${k}`)) k++;
    onChange({ ...graph, nodes: [...graph.nodes, { id: `N${k}`, x: Math.round(p.x), y: Math.round(p.y) }] });
  };
  const clickNode = (id: string) => {
    if (!editable || !onChange) return;
    if (tool === "delete") deleteNode(id);
    else if (tool === "edge") {
      if (!edgeFrom) setEdgeFrom(id);
      else {
        if (edgeFrom !== id && !graph.edges.some((e) => (e.from === edgeFrom && e.to === id) || (e.from === id && e.to === edgeFrom))) {
          const a = nodeAt(edgeFrom),
            b = nodeAt(id);
          const cost = Math.max(1, Math.round(Math.hypot(a.x - b.x, a.y - b.y) / 10));
          onChange({ ...graph, edges: [...graph.edges, { from: edgeFrom, to: id, cost }] });
          setSelected?.({ kind: "edge", id: `${edgeFrom}|${id}` });
        }
        setEdgeFrom(null);
      }
    } else if (tool === "start") onChange(graph, id, undefined);
    else if (tool === "goal") onChange(graph, undefined, id);
    else setSelected?.({ kind: "node", id });
  };

  return (
    <svg
      ref={svg}
      viewBox="0 0 100 60"
      className={`w-full border border-line bg-bg/60 ${editable ? "touch-none" : ""}`}
      onPointerDown={(ev) => {
        if (ev.target === svg.current) clickBackground(ev);
      }}
      onPointerMove={(ev) => {
        if (!drag || !onChange) return;
        const p = pos(ev);
        onChange({ ...graph, nodes: graph.nodes.map((n) => (n.id === drag ? { ...n, x: Math.max(3, Math.min(97, Math.round(p.x))), y: Math.max(3, Math.min(57, Math.round(p.y))) } : n)) });
      }}
      onPointerUp={() => setDrag(null)}
      onPointerLeave={() => setDrag(null)}
      role={editable ? "group" : "img"}
      aria-label={editable ? "Search graph editor. Tab to a node or edge. Enter applies the current tool, arrow keys move a node (Shift for larger steps), Delete removes, + and − change an edge cost, Escape cancels." : "Search graph"}
    >
      {graph.edges.map((e) => {
        const a = graph.nodes.find((n) => n.id === e.from),
          b = graph.nodes.find((n) => n.id === e.to);
        if (!a || !b) return null;
        const eid = `${e.from}|${e.to}`;
        const isSel = selected?.kind === "edge" && selected.id === eid;
        const onSol = onEdgeOfSolution(e.from, e.to);
        return (
          <g
            key={eid}
            onPointerDown={(ev) => {
              ev.stopPropagation();
              if (!editable || !onChange) return;
              if (tool === "delete") onChange({ ...graph, edges: graph.edges.filter((x) => x !== e) });
              else setSelected?.({ kind: "edge", id: eid });
            }}
            className={editable ? "cursor-pointer outline-none" : ""}
            tabIndex={editable ? 0 : undefined}
            role={editable ? "button" : undefined}
            aria-label={editable ? `Edge ${e.from}–${e.to}, cost ${e.cost}` : undefined}
            onKeyDown={(ev) => edgeKey(ev, e)}
            onFocus={() => setFocused(eid)}
            onBlur={() => setFocused(null)}
          >
            {focused === eid && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--current)" strokeWidth={1.6} opacity={0.6} />}
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={3} />
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={onSol ? "var(--solution)" : isSel ? "var(--accent)" : "var(--border)"} strokeWidth={onSol ? 0.9 : 0.45} />
            <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 1} fontSize={2.6} textAnchor="middle" fill={isSel ? "var(--accent)" : "var(--muted)"} fontFamily="var(--font-mono)">
              {e.cost}
            </text>
          </g>
        );
      })}
      {graph.nodes.map((n) => {
        const fill = state ? nodeColor(n.id, state) : "var(--unvisited)";
        const isSel = selected?.kind === "node" && selected.id === n.id;
        return (
          <g
            key={n.id}
            onPointerDown={(ev) => {
              ev.stopPropagation();
              if (editable && tool === "move") setDrag(n.id);
              clickNode(n.id);
            }}
            className={editable ? "cursor-pointer outline-none" : ""}
            tabIndex={editable ? 0 : undefined}
            role={editable ? "button" : undefined}
            aria-label={editable ? `Node ${n.id}${n.id === start ? " (start)" : ""}${n.id === goal ? " (goal)" : ""}, h = ${fmt(heuristic[n.id] ?? 0)}` : undefined}
            onKeyDown={(ev) => nodeKey(ev, n.id)}
            onFocus={() => setFocused(n.id)}
            onBlur={() => setFocused(null)}
          >
            {focused === n.id && <circle cx={n.x} cy={n.y} r={4.6} fill="none" stroke="var(--current)" strokeWidth={0.6} />}
            <circle cx={n.x} cy={n.y} r={3.4} fill={fill} stroke={edgeFrom === n.id || isSel ? "var(--accent)" : n.id === goal || n.id === start ? "var(--text)" : "var(--bg)"} strokeWidth={n.id === goal ? 0.7 : 0.4} strokeDasharray={n.id === goal ? "0.8 0.5" : undefined} />
            <text x={n.x} y={n.y + 1} fontSize={2.8} textAnchor="middle" fill="var(--bg)" fontWeight={700} fontFamily="var(--font-mono)" pointerEvents="none">
              {n.id}
            </text>
            {showH && (
              <text x={n.x} y={n.y + 6.6} fontSize={2.2} textAnchor="middle" fill="var(--muted)" fontFamily="var(--font-mono)" pointerEvents="none">
                h={fmt(heuristic[n.id] ?? 0)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/* ---------------- Grid view & editor ---------------- */

function GridView({ grid, state, editable, tool, onChange }: { grid: GridWorld; state: SearchState | null; editable: boolean; tool: GridTool; onChange?: (g: GridWorld) => void }) {
  const [painting, setPainting] = useState(false);
  const [cursor, setCursor] = useState<[number, number] | null>(null);
  const [hasFocus, setHasFocus] = useState(false);
  const paint = (r: number, c: number) => {
    if (!editable || !onChange) return;
    const isStart = grid.start[0] === r && grid.start[1] === c;
    const isGoal = grid.goal[0] === r && grid.goal[1] === c;
    if (tool === "start") return !grid.cells[r][c].startsWith("wall") && onChange({ ...grid, start: [r, c] });
    if (tool === "goal") return grid.cells[r][c] !== "wall" && onChange({ ...grid, goal: [r, c] });
    if (isStart || isGoal) return;
    const v: Cell = tool === "wall" ? "wall" : tool === "mud" ? "mud" : "empty";
    if (grid.cells[r][c] === v) return;
    onChange({ ...grid, cells: grid.cells.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row)) });
  };
  const S = 10;
  const sol = new Set(state?.solution ?? []);
  const cur = cursor ?? grid.start;
  const describeCell = ([r, c]: [number, number]) => `row ${r + 1}, column ${c + 1}: ${grid.start[0] === r && grid.start[1] === c ? "start" : grid.goal[0] === r && grid.goal[1] === c ? "goal" : grid.cells[r][c]}`;
  const onKey = (ev: React.KeyboardEvent) => {
    const a = keyAction(ev.key, ev.shiftKey, 1, 5);
    if (!a || !editable) return;
    if (a.kind === "move") {
      ev.preventDefault();
      setCursor(moveCursor(cur, a.dx, a.dy, grid.rows, grid.cols));
    } else if (a.kind === "activate") {
      ev.preventDefault();
      paint(cur[0], cur[1]);
    }
  };
  return (
    <>
    <svg
      viewBox={`0 0 ${grid.cols * S} ${grid.rows * S}`}
      className="w-full touch-none select-none border border-line bg-bg/60 outline-none focus-visible:border-accent"
      onPointerUp={() => setPainting(false)}
      onPointerLeave={() => setPainting(false)}
      role={editable ? "group" : "img"}
      tabIndex={editable ? 0 : undefined}
      onKeyDown={onKey}
      onFocus={() => setHasFocus(true)}
      onBlur={() => setHasFocus(false)}
      aria-label={editable ? "Search grid editor. Arrow keys move the cursor (Shift moves 5 cells), Enter or Space paints the cell with the current tool." : "Search grid"}
    >
      {grid.cells.map((row, r) =>
        row.map((cell, c) => {
          const id = cellId(r, c);
          let fill = cell === "wall" ? "var(--text)" : cell === "mud" ? "color-mix(in srgb, var(--warning) 22%, var(--surface))" : "var(--surface)";
          let opacity = 1;
          if (state && cell !== "wall") {
            if (sol.has(id)) fill = "var(--solution)";
            else if (state.current?.node === id) fill = "var(--current)";
            else if (state.frontier.some((f) => f.node === id)) fill = "var(--frontier)";
            else if (id in state.explored) {
              fill = "var(--explored)";
              opacity = cell === "mud" ? 0.6 : 0.85;
            }
          }
          return (
            <rect
              key={id}
              x={c * S + 0.4}
              y={r * S + 0.4}
              width={S - 0.8}
              height={S - 0.8}
              fill={fill}
              opacity={cell === "wall" ? 0.75 : opacity}
              onPointerDown={() => {
                setPainting(true);
                paint(r, c);
              }}
              onPointerEnter={() => painting && paint(r, c)}
            />
          );
        }),
      )}
      {[
        [grid.start, "S"],
        [grid.goal, "G"],
      ].map(([p, l]) => (
        <text key={l as string} x={(p as number[])[1] * S + S / 2} y={(p as number[])[0] * S + S / 2 + 3} fontSize={8} textAnchor="middle" fill="var(--bg)" fontWeight={700} pointerEvents="none" fontFamily="var(--font-mono)">
          {l as string}
        </text>
      ))}
      {[
        [grid.start, "var(--accent)"],
        [grid.goal, "var(--text)"],
      ].map(([p, col], i) => (
        <rect key={i} x={(p as number[])[1] * S + 0.4} y={(p as number[])[0] * S + 0.4} width={S - 0.8} height={S - 0.8} fill="none" stroke={col as string} strokeWidth={1.2} pointerEvents="none" />
      ))}
      {editable && hasFocus && <rect x={cur[1] * S + 0.2} y={cur[0] * S + 0.2} width={S - 0.4} height={S - 0.4} fill="none" stroke="var(--current)" strokeWidth={1.6} strokeDasharray="2 1.2" pointerEvents="none" />}
    </svg>
    {editable && (
      <p className="sr-only" aria-live="polite">
        {hasFocus ? describeCell(cur) : ""}
      </p>
    )}
    </>
  );
}

/* ---------------- Lab ---------------- */

export function SearchLab() {
  const { t, tb } = useT();
  const lab = useLab("search");
  const trigger = useEasterEggs((s) => s.trigger);
  const [cfg, setCfg] = useState<LabConfig>(INITIAL);
  const [presetId, setPresetId] = useState<string>("trap");
  const [gridPresetId, setGridPresetId] = useState("maze");
  const [tool, setTool] = useState<GraphTool>("move");
  const [gridTool, setGridTool] = useState<GridTool>("wall");
  const [selected, setSelected] = useState<{ kind: "node" | "edge"; id: string } | null>(null);
  const [seed, setSeed] = useState(1);
  const set = (p: Partial<LabConfig>) => setCfg((c) => ({ ...c, ...p }));

  useEffect(() => {
    const re = takeReopen<LabConfig>("search");
    if (re) setCfg({ ...INITIAL, ...re });
    else {
      const id = readPresetParam(GRAPH_PRESETS.map((p) => p.id));
      if (id) {
        setPresetId(id);
        setCfg({ ...INITIAL, ...presetConfig(id), allowReopen: true, mode: "graph" });
      }
    }
  }, []);

  // Build the actual problem the algorithm sees
  const problem = useMemo(() => {
    if (cfg.env === "graph") {
      const base = euclidHeuristic(cfg.graph, cfg.goal, 10);
      const heuristic = { ...base, ...cfg.hOverrides };
      return { graph: cfg.graph, start: cfg.start, goal: cfg.goal, heuristic };
    }
    const graph = gridToGraph(cfg.grid);
    return { graph, start: cellId(...cfg.grid.start), goal: cellId(...cfg.grid.goal), heuristic: gridHeuristic(cfg.grid, cfg.gridH) };
  }, [cfg.env, cfg.graph, cfg.goal, cfg.start, cfg.hOverrides, cfg.grid, cfg.gridH]);

  const frames = useMemo(
    () => runSearch({ ...problem, algorithm: cfg.algorithm, mode: cfg.mode, allowReopen: cfg.allowReopen, maxExpansions: cfg.env === "grid" ? 2000 : 300 }),
    [problem, cfg.algorithm, cfg.mode, cfg.allowReopen, cfg.env],
  );
  const frames2 = useMemo(
    () => (cfg.compareWith ? runSearch({ ...problem, algorithm: cfg.compareWith, mode: cfg.mode, allowReopen: cfg.allowReopen, maxExpansions: cfg.env === "grid" ? 2000 : 300 }) : null),
    [problem, cfg.compareWith, cfg.mode, cfg.allowReopen, cfg.env],
  );
  const total = Math.max(frames.length, frames2?.length ?? 0);
  // Restart playback whenever the computed run changes (edited graph, costs, heuristic or algorithm).
  const runKey = useMemo(() => [frames, frames2], [frames, frames2]);
  const player = usePlayer(total, { initialSpeed: cfg.env === "grid" ? 20 : 3, resetKey: runKey });
  const f = frames[Math.min(player.index, frames.length - 1)];
  const f2 = frames2 ? frames2[Math.min(player.index, frames2.length - 1)] : null;
  const s = f.state;
  const report = useMemo(() => analyzeHeuristic(problem.graph, problem.goal, problem.heuristic), [problem]);
  const optimal = useMemo(() => trueCostToGoal(problem.graph, problem.goal)[problem.start], [problem]);
  const final = frames[frames.length - 1].state;

  // Easter eggs (non-blocking)
  useEffect(() => {
    if (!player.atEnd) return;
    if (final.status === "limit") trigger("infinite-search");
    else if (final.status === "found" && optimal < Infinity && (final.solutionCost ?? 0) > optimal * 1.5 && cfg.algorithm === "greedy") trigger("local-optimum");
  }, [player.atEnd, final, optimal, cfg.algorithm, trigger]);

  const randomize = () => {
    const rng = mulberry32(seed * 977 + 13);
    setSeed((x) => x + 1);
    if (cfg.env === "grid") {
      const g = emptyGrid(cfg.grid.rows, cfg.grid.cols);
      for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) g.cells[r][c] = rng() < 0.27 ? "wall" : rng() < 0.08 ? "mud" : "empty";
      g.start = [Math.floor(rng() * g.rows), 0];
      g.goal = [Math.floor(rng() * g.rows), g.cols - 1];
      g.cells[g.start[0]][g.start[1]] = "empty";
      g.cells[g.goal[0]][g.goal[1]] = "empty";
      set({ grid: g });
    } else {
      const nodes = Array.from({ length: 8 }, (_, i) => ({ id: String.fromCharCode(65 + i), x: Math.round(8 + rng() * 84), y: Math.round(6 + rng() * 48) }));
      nodes[0] = { ...nodes[0], id: "S", x: 6, y: 30 };
      nodes[7] = { ...nodes[7], id: "G", x: 94, y: 30 };
      const edges: SearchGraph["edges"] = [];
      for (let i = 0; i < nodes.length; i++)
        for (let j = i + 1; j < nodes.length; j++) {
          const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
          if (d < 40 && rng() < 0.6) edges.push({ from: nodes[i].id, to: nodes[j].id, cost: Math.max(1, Math.round(d / 10 + rng() * 4)) });
        }
      set({ graph: { nodes, edges }, start: "S", goal: "G", hOverrides: {} });
      setPresetId("");
    }
  };

  const exportResults = () => {
    const rows = [frames, frames2].filter(Boolean).map((fr, k) => {
      const st = fr![fr!.length - 1].state;
      return {
        algorithm: k === 0 ? cfg.algorithm : cfg.compareWith!,
        mode: cfg.mode,
        status: st.status,
        pathCost: st.solutionCost ?? "",
        pathEdges: st.solution ? st.solution.length - 1 : "",
        expanded: st.expanded,
        generated: st.generated,
        maxFrontier: st.maxFrontier,
        reopened: st.reopened,
        optimalCost: optimal === Infinity ? "unreachable" : optimal,
      };
    });
    download("search-results.csv", toCSV(rows), "text/csv");
    lab.completeExperiment("export");
  };

  const selNode = selected?.kind === "node" ? cfg.graph.nodes.find((n) => n.id === selected.id) : null;
  const selEdge = selected?.kind === "edge" ? cfg.graph.edges.find((e) => `${e.from}|${e.to}` === selected.id) : null;
  const showH = [cfg.algorithm, cfg.compareWith].some((a) => a === "astar" || a === "greedy" || a === "idastar");
  const preset = GRAPH_PRESETS.find((p) => p.id === presetId);
  const gp = GRID_PRESETS.find((p) => p.id === gridPresetId);
  const frontierList = displayFrontier(cfg.algorithm, s.frontier);

  /** One row per algorithm in saved experiments, so questions can be checked against a comparison. */
  const resultRow = (st: SearchState, alg: SearchAlgorithm) => ({
    algorithm: SHORT_NAMES[alg],
    found: st.status === "found",
    cost: st.status === "found" ? st.solutionCost! : "",
    edges: st.status === "found" ? st.solution!.length - 1 : "",
    expanded: st.expanded,
    maxFrontier: st.maxFrontier,
    optimal: st.status === "found" && st.solutionCost! <= optimal + 1e-9,
  });
  const resultLine = (st: SearchState, alg: SearchAlgorithm) =>
    st.status === "found"
      ? `${tb(ALGO_NAMES[alg])}: ${t("cost", "代价")} ${fmt(st.solutionCost!)} · ${st.solution!.length - 1} ${t("edges", "条边")} · ${st.expanded} ${t("expanded", "次扩展")}${st.solutionCost! > optimal + 1e-9 ? ` · ${t("SUBOPTIMAL", "非最优")}` : ""}`
      : st.status === "running"
        ? `${tb(ALGO_NAMES[alg])}: ${t("running…", "运行中…")} ${st.expanded} ${t("expanded", "次扩展")}`
        : `${tb(ALGO_NAMES[alg])}: ${st.status === "failed" ? t("failure reported", "报告失败") : t("budget exhausted", "预算耗尽")} · ${st.expanded} ${t("expanded", "次扩展")}`;

  return (
    <div className="space-y-4">
      {/* environment selection */}
      <div className="flex flex-wrap items-center gap-2">
        <button className={cfg.env === "graph" ? btnActive : buttonClass} onClick={() => set({ env: "graph" })}>
          {t("Graph editor", "图编辑器")}
        </button>
        <button className={cfg.env === "grid" ? btnActive : buttonClass} onClick={() => set({ env: "grid", algorithm: cfg.algorithm, compareWith: cfg.compareWith })}>
          {t("Grid world", "网格世界")}
        </button>
        <span className="mx-2 h-5 w-px bg-line" />
        {cfg.env === "graph" ? (
          <select
            className={selectClass}
            value={presetId}
            onChange={(e) => {
              setPresetId(e.target.value);
              if (e.target.value) {
                set({ ...presetConfig(e.target.value), allowReopen: true, mode: "graph" });
                setSelected(null);
              }
            }}
            aria-label={t("Experiment preset", "实验预设")}
          >
            <option value="">{t("— custom graph —", "— 自定义图 —")}</option>
            {GRAPH_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {tb(p.title)}
              </option>
            ))}
          </select>
        ) : (
          <select
            className={selectClass}
            value={gridPresetId}
            onChange={(e) => {
              setGridPresetId(e.target.value);
              set({ grid: gridPreset(e.target.value) });
            }}
            aria-label={t("Grid preset", "网格预设")}
          >
            {GRID_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {tb(p.title)}
              </option>
            ))}
          </select>
        )}
      </div>
      {cfg.env === "graph" && preset && <p className="border-l-2 border-frontier pl-3 text-sm text-fg/85">{tb(preset.lesson)}</p>}
      {cfg.env === "grid" && gp && <p className="border-l-2 border-frontier pl-3 text-sm text-fg/85">{tb(gp.lesson)}</p>}

      {/* algorithm configuration */}
      <div className="flex flex-wrap items-end gap-3 border border-line bg-surface/50 p-3">
        <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
          {t("algorithm", "算法")}
          <select className={selectClass} value={cfg.algorithm} aria-label={t("Algorithm", "算法")} onChange={(e) => set({ algorithm: e.target.value as SearchAlgorithm })}>
            {ALGOS.map((a) => (
              <option key={a} value={a}>
                {tb(ALGO_NAMES[a])}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
          {t("compare with", "对比算法")}
          <select className={selectClass} value={cfg.compareWith ?? ""} aria-label={t("Compare with", "对比算法")} onChange={(e) => set({ compareWith: (e.target.value || null) as SearchAlgorithm | null })}>
            <option value="">{t("— none —", "— 无 —")}</option>
            {ALGOS.map((a) => (
              <option key={a} value={a}>
                {tb(ALGO_NAMES[a])}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
          {t("search mode", "搜索模式")}
          <select className={selectClass} value={cfg.mode} onChange={(e) => set({ mode: e.target.value as SearchMode })}>
            <option value="graph">{t("graph search (prune expanded)", "图搜索（剪枝已扩展）")}</option>
            <option value="tree">{t("tree search (no pruning)", "树搜索（无剪枝）")}</option>
          </select>
        </label>
        {cfg.env === "grid" && (
          <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
            {t("heuristic h(n)", "启发式 h(n)")}
            <select className={selectClass} value={cfg.gridH} onChange={(e) => set({ gridH: e.target.value as GridHeuristic })}>
              <option value="manhattan">{t("Manhattan (admissible)", "曼哈顿（可采纳）")}</option>
              <option value="euclidean">{t("Euclidean (admissible)", "欧几里得（可采纳）")}</option>
              <option value="zero">{t("h = 0 (A* becomes UCS)", "h = 0（A* 退化为 UCS）")}</option>
              <option value="inflated">{t("3 × Manhattan (inadmissible)", "3 × 曼哈顿（不可采纳）")}</option>
              <option value="misleading">{t("Misleading (prefers top rows)", "误导性（偏好顶部）")}</option>
            </select>
          </label>
        )}
        <Toggle label={t("A*/UCS: reopen closed nodes when a cheaper path appears", "A*/UCS：发现更便宜路径时重新打开已关闭节点")} checked={cfg.allowReopen} onChange={(v) => set({ allowReopen: v })} />
      </div>

      {/* editors */}
      {cfg.env === "graph" ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[11px] text-muted">{t("edit:", "编辑：")}</span>
          {(
            [
              ["move", t("select / move", "选择/移动")],
              ["node", t("add node", "添加节点")],
              ["edge", t("add edge", "添加边")],
              ["delete", t("delete", "删除")],
              ["start", t("set start", "设为起点")],
              ["goal", t("set goal", "设为目标")],
            ] as [GraphTool, string][]
          ).map(([k, l]) => (
            <button key={k} className={tool === k ? btnActive : buttonClass} onClick={() => setTool(k)}>
              {l}
            </button>
          ))}
          {tool === "node" && (
            <button
              className={buttonClass}
              onClick={() => {
                let k = 1;
                while (cfg.graph.nodes.some((n) => n.id === `N${k}`)) k++;
                const p = freeSpot(cfg.graph.nodes, 100, 60, 6);
                set({ graph: { ...cfg.graph, nodes: [...cfg.graph.nodes, { id: `N${k}`, x: p.x, y: p.y }] } });
                setPresetId("");
              }}
            >
              + {t("node at a free spot", "在空位添加节点")}
            </button>
          )}
          {selNode && (
            <label className="ml-2 flex items-center gap-1 font-mono text-[11px]">
              h({selNode.id}) =
              <input
                type="number"
                step="0.5"
                className="w-16 rounded border border-line bg-bg px-1 py-0.5"
                value={problem.heuristic[selNode.id] ?? 0}
                onChange={(e) => set({ hOverrides: { ...cfg.hOverrides, [selNode.id]: Number(e.target.value) } })}
              />
            </label>
          )}
          {selEdge && (
            <label className="ml-2 flex items-center gap-1 font-mono text-[11px]">
              c({selEdge.from},{selEdge.to}) =
              <input
                type="number"
                min={0}
                step="1"
                className="w-16 rounded border border-line bg-bg px-1 py-0.5"
                value={selEdge.cost}
                onChange={(e) => set({ graph: { ...cfg.graph, edges: cfg.graph.edges.map((x) => (x === selEdge ? { ...x, cost: Math.max(0, Number(e.target.value)) } : x)) } })}
              />
            </label>
          )}
          {Object.keys(cfg.hOverrides).length > 0 && (
            <button className={buttonClass} onClick={() => set({ hOverrides: {} })}>
              {t("reset h to Euclidean", "重置 h 为欧氏距离")}
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[11px] text-muted">{t("paint:", "绘制：")}</span>
          {(
            [
              ["wall", t("wall", "墙")],
              ["mud", t("mud (cost 5)", "泥（代价 5）")],
              ["erase", t("erase", "擦除")],
              ["start", t("start", "起点")],
              ["goal", t("goal", "目标")],
            ] as [GridTool, string][]
          ).map(([k, l]) => (
            <button key={k} className={gridTool === k ? btnActive : buttonClass} onClick={() => setGridTool(k)}>
              {l}
            </button>
          ))}
        </div>
      )}

      <SimControls
        player={player}
        onRandomize={randomize}
        onSave={() =>
          lab.save(
            `${cfg.algorithm}${cfg.compareWith ? ` vs ${cfg.compareWith}` : ""} on ${cfg.env === "graph" ? presetId || "custom graph" : gridPresetId}`,
            cfg,
            [resultLine(final, cfg.algorithm), frames2 ? resultLine(frames2[frames2.length - 1].state, cfg.compareWith!) : ""].filter(Boolean).join("\n"),
            [resultRow(final, cfg.algorithm), ...(frames2 ? [resultRow(frames2[frames2.length - 1].state, cfg.compareWith!)] : [])],
          )
        }
        onExport={exportResults}
      />

      <div className={`grid gap-4 ${frames2 ? "xl:grid-cols-2" : ""}`}>
        <div>
          <div className="mb-1 flex items-center justify-between font-mono text-[11px] text-muted">
            <span className="text-fg">{tb(ALGO_NAMES[cfg.algorithm])}</span>
            <span>{resultLine(s, cfg.algorithm).split(": ").slice(1).join(": ")}</span>
          </div>
          {cfg.env === "graph" ? (
            <GraphView
              graph={cfg.graph}
              start={cfg.start}
              goal={cfg.goal}
              heuristic={problem.heuristic}
              state={s}
              editable
              tool={tool}
              selected={selected}
              setSelected={setSelected}
              showH={showH}
              onChange={(g, st, go) => {
                set({ graph: g, ...(st ? { start: st } : {}), ...(go ? { goal: go } : {}) });
                setPresetId("");
              }}
            />
          ) : (
            <GridView grid={cfg.grid} state={s} editable tool={gridTool} onChange={(g) => set({ grid: g })} />
          )}
          <p className="mt-1 font-mono text-[10.5px] text-muted">
            {cfg.env === "graph"
              ? t("Keyboard: Tab to a node or edge · Enter applies the tool · arrows move a node (Shift = faster) · Delete removes · + / − change an edge cost · Esc cancels.", "键盘：Tab 选中节点或边 · Enter 执行当前工具 · 方向键移动节点（Shift 更快）· Delete 删除 · + / − 修改边代价 · Esc 取消。")
              : t("Keyboard: Tab to the grid · arrows move the cursor (Shift = 5 cells) · Enter or Space paints with the current tool.", "键盘：Tab 选中网格 · 方向键移动光标（Shift 一次 5 格）· Enter 或空格用当前工具绘制。")}
          </p>
        </div>
        {frames2 && f2 && (
          <div>
            <div className="mb-1 flex items-center justify-between font-mono text-[11px] text-muted">
              <span className="text-fg">{tb(ALGO_NAMES[cfg.compareWith!])}</span>
              <span>{resultLine(f2.state, cfg.compareWith!).split(": ").slice(1).join(": ")}</span>
            </div>
            {cfg.env === "graph" ? (
              <GraphView graph={cfg.graph} start={cfg.start} goal={cfg.goal} heuristic={problem.heuristic} state={f2.state} editable={false} tool="move" showH={showH} />
            ) : (
              <GridView grid={cfg.grid} state={f2.state} editable={false} tool="wall" />
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-3 font-mono text-[11px] text-muted">
        {[
          ["var(--unvisited)", t("unvisited", "未访问")],
          ["var(--frontier)", t("frontier", "前沿")],
          ["var(--current)", t("current", "当前")],
          ["var(--explored)", t("explored", "已探索")],
          ["var(--solution)", t("solution", "解")],
        ].map(([c, l]) => (
          <span key={l} className="flex items-center gap-1">
            <span className="inline-block h-3 w-3" style={{ background: c }} /> {l}
          </span>
        ))}
      </div>

      <Explanation text={f.explanation} />

      <div className="flex flex-wrap gap-2">
        <Metric label={t("expanded", "已扩展")} value={s.expanded} />
        <Metric label={t("frontier", "前沿")} value={s.frontier.length} />
        <Metric label={t("max frontier", "最大前沿")} value={s.maxFrontier} />
        <Metric label={t("generated", "已生成")} value={s.generated} />
        {cfg.algorithm === "iddfs" ? <Metric label={t("depth limit", "深度限制")} value={s.depthLimit ?? 0} /> : cfg.algorithm === "idastar" ? <Metric label={t("f bound", "f 界限")} value={fmt(s.fBound ?? 0)} /> : cfg.algorithm === "bibfs" ? <Metric label={t("join", "汇合点")} value={s.meet ?? "—"} /> : <Metric label={t("reopened", "重新打开")} value={s.reopened} tone={s.reopened ? "warn" : undefined} />}
        <Metric label={t("path cost", "路径代价")} value={s.solutionCost ?? (s.current ? `g=${fmt(s.current.g)}` : "—")} tone="accent" />
        <Metric label={t("optimal cost", "最优代价")} value={optimal === Infinity ? "∞" : fmt(optimal)} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {cfg.algorithm === "iddfs" ? (
          <Pseudocode lines={IDDFS_PSEUDOCODE} active={f.activeLine} title={t("Iterative deepening (goal test on pop)", "迭代加深（弹出时目标测试）")} />
        ) : cfg.algorithm === "idastar" ? (
          <Pseudocode lines={IDASTAR_PSEUDOCODE} active={f.activeLine} title={t("IDA* (bound on f, goal test on pop)", "IDA*（f 的界限，弹出时目标测试）")} />
        ) : cfg.algorithm === "bibfs" ? (
          <Pseudocode lines={BIBFS_PSEUDOCODE} active={f.activeLine} title={t("Bidirectional BFS (layer by layer)", "双向广度优先（逐层）")} />
        ) : (
          <Pseudocode lines={SEARCH_PSEUDOCODE} active={f.activeLine} title={t("Generic search (goal test on pop)", "通用搜索（弹出时目标测试）")} />
        )}
        <Panel title={t(`Frontier — next pop first (${cfg.algorithm === "bibfs" ? "two FIFO queues, backward paths marked ←" : cfg.algorithm === "bfs" ? "FIFO queue" : cfg.algorithm === "dfs" || cfg.algorithm === "iddfs" || cfg.algorithm === "idastar" ? "LIFO stack" : "priority queue"})`, `前沿 — 最先弹出者在前（${cfg.algorithm === "bibfs" ? "两个 FIFO 队列，反向路径标为 ←" : cfg.algorithm === "bfs" ? "FIFO 队列" : cfg.algorithm === "dfs" || cfg.algorithm === "iddfs" || cfg.algorithm === "idastar" ? "LIFO 栈" : "优先队列"}）`)}>
          <div className="max-h-60 overflow-y-auto">
            <table className="w-full font-mono text-[11.5px]">
              <thead className="text-muted">
                <tr>
                  <th className="text-left font-normal">{t("path", "路径")}</th>
                  <th className="text-right font-normal">g</th>
                  <th className="text-right font-normal">h</th>
                  <th className="text-right font-normal">f=g+h</th>
                </tr>
              </thead>
              <tbody>
                {frontierList.slice(0, 40).map((e, i) => (
                  <tr key={e.order} className={i === 0 ? "text-current" : s.justAdded.includes(e.node) ? "text-frontier" : ""}>
                    <td className="truncate pr-2">{cfg.env === "grid" ? `${e.back ? "← " : ""}(${e.node}) · ${e.path.length - 1} ${t("steps", "步")}` : e.back ? `← ${[...e.path].reverse().join("→")}` : e.path.join("→")}</td>
                    <td className="text-right">{fmt(e.g)}</td>
                    <td className="text-right">{fmt(e.h)}</td>
                    <td className="text-right">{fmt(e.f)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {frontierList.length === 0 && <div className="text-muted">∅</div>}
            {frontierList.length > 40 && <div className="text-muted">… +{frontierList.length - 40}</div>}
          </div>
        </Panel>
        <Panel title={t("Explored set (node : g at expansion)", "已探索集合（节点：扩展时的 g）")}>
          <div className="max-h-40 overflow-y-auto font-mono text-[11.5px] leading-relaxed">
            {Object.entries(s.explored).length ? Object.entries(s.explored).map(([k, g]) => `${k}:${fmt(g)}`).join("  ") : "∅"}
          </div>
        </Panel>
        <Panel title={t("Parent pointers", "父指针")}>
          <div className="max-h-40 overflow-y-auto font-mono text-[11.5px] leading-relaxed">
            {Object.entries(s.parents)
              .filter(([, p]) => p)
              .map(([k, p]) => `${k}←${p}`)
              .join("  ") || "∅"}
          </div>
        </Panel>
      </div>

      <Panel title={t("Heuristic analysis (computed against true costs h*)", "启发式分析（与真实代价 h* 对比）")}>
        <div className="space-y-1 font-mono text-[12px]">
          <div>
            {t("admissible", "可采纳")} (h ≤ h*):{" "}
            <span className={report.admissible ? "text-solution" : "text-err"}>{report.admissible ? t("yes", "是") : t("no", "否")}</span>
            {!report.admissible && ` — ${report.overestimates.slice(0, 4).map((o) => `h(${o.node})=${fmt(o.h)} > h*=${fmt(o.hStar)}`).join("; ")}${report.overestimates.length > 4 ? " …" : ""}`}
          </div>
          <div>
            {t("consistent", "一致")} (h(n) ≤ c(n,m) + h(m)):{" "}
            <span className={report.consistent ? "text-solution" : "text-warn"}>{report.consistent ? t("yes", "是") : t("no", "否")}</span>
            {!report.consistent && report.inconsistentEdges.length > 0 && ` — ${report.inconsistentEdges.slice(0, 3).map((x) => `h(${x.from})=${fmt(x.hFrom)} > ${fmt(x.cost)}+h(${x.to})=${fmt(x.cost + x.hTo)}`).join("; ")}${report.inconsistentEdges.length > 3 ? " …" : ""}`}
          </div>
          <div className="text-muted">
            {t(
              "Guarantee: A* tree search is optimal if h is admissible; A* graph search without reopening needs h consistent.",
              "保证：h 可采纳时 A* 树搜索最优；不重新打开节点的 A* 图搜索需要 h 一致。",
            )}
          </div>
        </div>
      </Panel>
    </div>
  );
}
