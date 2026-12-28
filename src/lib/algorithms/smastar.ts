/**
 * SMA* (simplified memory-bounded A*) on the 8-puzzle with the Manhattan-distance heuristic, as a tree search that
 * never undoes the previous slide, holding at most `limit` nodes.
 *
 * Each step takes the open node (one with a successor not in memory) with the lowest f, the deepest on ties, and
 * generates its next missing successor s (one never generated before if there is one, otherwise the forgotten one
 * with the lowest remembered f), with f(s) = max(f(parent), g(s) + h(s), the f remembered for s if it was
 * forgotten). A non-goal successor at depth limit − 1 gets f = ∞, since its path already fills memory. Once every
 * successor of a node has been generated, its f is the lowest f among its successors, in memory or forgotten, and
 * the change is passed up to its ancestors. When memory overflows, the shallowest leaf with the highest f (other
 * than s) is deleted and its parent remembers its f. The search succeeds when it selects a goal and fails when the
 * lowest f is ∞.
 */
import { astar8, GOAL8, manhattan, neighbours8, type Board } from "./puzzle8";
import { rbfs8 } from "./rbfs";

interface SmaNode {
  id: number;
  board: Board;
  g: number;
  f: number;
  parent: SmaNode | null;
  children: SmaNode[];
  succ: Board[];
  /** successors generated at least once */
  seen: Set<Board>;
  forgotten: Map<Board, number>;
}

export interface SmaSnapshotNode {
  id: number;
  board: Board;
  g: number;
  f: number;
  parent: number | null;
  open: boolean;
  forgotten: number;
}

export interface SmaStep {
  /** the node chosen this step */
  selected: { id: number; board: Board; g: number; f: number };
  generated: { id: number; board: Board; f: number };
  /** f values changed by backing up, from the parent upwards */
  backups: { id: number; board: Board; from: number; to: number }[];
  deleted: { id: number; board: Board; g: number; f: number; parent: number } | null;
  /** the tree after the step */
  tree: SmaSnapshotNode[];
}

export interface SmaRun {
  /** solution length, or Infinity on failure, or NaN when the step cap was reached */
  cost: number;
  /** nodes generated, regenerations included */
  generated: number;
  /** nodes deleted to stay within the limit */
  deleted: number;
  /** the most nodes held at once */
  peakMemory: number;
  steps: SmaStep[];
}

export const SMA_STEP_CAP = 300000;

export function smastar8(start: Board, limit: number, opts: { trace?: number; cap?: number } = {}): SmaRun {
  const trace = opts.trace ?? 0,
    cap = opts.cap ?? SMA_STEP_CAP;
  let nextId = 0;
  const make = (board: Board, g: number, f: number, parent: SmaNode | null): SmaNode => ({
    id: nextId++,
    board,
    g,
    f,
    parent,
    children: [],
    succ: neighbours8(board).filter((n) => n !== parent?.board),
    seen: new Set(),
    forgotten: new Map(),
  });
  const root = make(start, 0, manhattan(start), null);
  const nodes = new Set<SmaNode>([root]);
  const isOpen = (n: SmaNode) => n.children.length < n.succ.length;
  const steps: SmaStep[] = [];
  let generated = 0,
    deleted = 0,
    peak = 1;
  const snapshot = (): SmaSnapshotNode[] =>
    [...nodes]
      .sort((a, b) => a.id - b.id)
      .map((n) => ({ id: n.id, board: n.board, g: n.g, f: n.f, parent: n.parent?.id ?? null, open: isOpen(n), forgotten: n.forgotten.size }));
  const backup = (n: SmaNode | null, log: SmaStep["backups"]) => {
    for (let m = n; m; m = m.parent) {
      if (m.seen.size < m.succ.length || m.succ.length === 0) break;
      const v = Math.min(...m.children.map((c) => c.f), ...m.forgotten.values());
      if (v === m.f) break;
      log.push({ id: m.id, board: m.board, from: m.f, to: v });
      m.f = v;
    }
  };
  for (let step = 0; step < cap; step++) {
    let best: SmaNode | null = null;
    for (const n of nodes) if ((isOpen(n) || n.board === GOAL8) && (!best || n.f < best.f || (n.f === best.f && (n.g > best.g || (n.g === best.g && n.id < best.id))))) best = n;
    if (!best || best.f === Infinity) return { cost: Infinity, generated, deleted, peakMemory: peak, steps };
    if (best.board === GOAL8) return { cost: best.g, generated, deleted, peakMemory: peak, steps };
    const n = best;
    const sel = { id: n.id, board: n.board, g: n.g, f: n.f };
    // a successor never generated before comes first; otherwise the forgotten one with the lowest remembered f
    const board =
      n.succ.find((b) => !n.seen.has(b)) ??
      n.succ
        .filter((b) => !n.children.some((c) => c.board === b))
        .reduce((x, y) => ((n.forgotten.get(y) ?? Infinity) < (n.forgotten.get(x) ?? Infinity) ? y : x));
    const g = n.g + 1;
    const remembered = n.forgotten.get(board) ?? -Infinity;
    n.forgotten.delete(board);
    const f = board !== GOAL8 && g >= limit - 1 ? Infinity : Math.max(n.f, g + manhattan(board), remembered);
    const s = make(board, g, f, n);
    n.children.push(s);
    n.seen.add(board);
    nodes.add(s);
    generated++;
    const backups: SmaStep["backups"] = [];
    backup(n, backups);
    let del: SmaStep["deleted"] = null;
    if (nodes.size > limit) {
      let worst: SmaNode | null = null;
      for (const m of nodes) if (m !== s && m !== root && m.children.length === 0 && (!worst || m.f > worst.f || (m.f === worst.f && (m.g < worst.g || (m.g === worst.g && m.id > worst.id))))) worst = m;
      if (worst) {
        const p = worst.parent!;
        p.children = p.children.filter((c) => c !== worst);
        p.forgotten.set(worst.board, worst.f);
        nodes.delete(worst);
        deleted++;
        del = { id: worst.id, board: worst.board, g: worst.g, f: worst.f, parent: p.id };
        backup(p, backups);
      }
    }
    peak = Math.max(peak, nodes.size);
    if (steps.length < trace) steps.push({ selected: sel, generated: { id: s.id, board, f }, backups, deleted: del, tree: snapshot() });
  }
  return { cost: NaN, generated, deleted, peakMemory: peak, steps };
}

export interface SmaRow {
  depth: number;
  astarGenerated: number;
  rbfsGenerated: number;
  rbfsMemory: number;
  /** SMA* with room for exactly the start and an optimal path */
  smaTight: number;
  /** SMA* with 50 nodes */
  sma50: number;
  /** with a limit equal to the depth: how many boards end in failure, the mean nodes generated by those, and how many hit the step cap */
  tooSmallFail: number;
  tooSmallGenerated: number;
  tooSmallCapped: number;
}

export const SMA_TABLE_CAP = 100000;

/** means over the ten boards of each optimal depth in puzzleSet() */
export function smaTable(set: Record<number, Board[]>): SmaRow[] {
  return Object.entries(set).map(([d, boards]) => {
    const depth = Number(d);
    const mean = (f: (b: Board) => number) => boards.reduce((s, b) => s + f(b), 0) / boards.length;
    const small = boards.map((b) => smastar8(b, depth, { cap: SMA_TABLE_CAP }));
    const failed = small.filter((r) => r.cost === Infinity);
    return {
      depth,
      astarGenerated: mean((b) => astar8(b, "manhattan").generated),
      rbfsGenerated: mean((b) => rbfs8(b).generated),
      rbfsMemory: mean((b) => rbfs8(b).peakMemory),
      smaTight: mean((b) => smastar8(b, depth + 1).generated),
      sma50: mean((b) => smastar8(b, 50).generated),
      tooSmallFail: failed.length,
      tooSmallGenerated: failed.length ? failed.reduce((s, r) => s + r.generated, 0) / failed.length : 0,
      tooSmallCapped: small.filter((r) => Number.isNaN(r.cost)).length,
    };
  });
}

/** smaTable(puzzleSet(MEMORY_DEPTHS)) recorded for the page (a unit test recomputes it) */
export const SMA_RECORDED: SmaRow[] = [
  { depth: 8, astarGenerated: 20.6, rbfsGenerated: 18.9, rbfsMemory: 17.4, smaTight: 16.1, sma50: 16, tooSmallFail: 10, tooSmallGenerated: 481.3, tooSmallCapped: 0 },
  { depth: 12, astarGenerated: 33.1, rbfsGenerated: 37.5, rbfsMemory: 24, smaTight: 27.6, sma50: 27.6, tooSmallFail: 10, tooSmallGenerated: 7479.9, tooSmallCapped: 0 },
  { depth: 16, astarGenerated: 208.3, rbfsGenerated: 318.4, rbfsMemory: 31.6, smaTight: 359.9, sma50: 294.9, tooSmallFail: 10, tooSmallGenerated: 81991.8, tooSmallCapped: 0 },
  { depth: 20, astarGenerated: 560.2, rbfsGenerated: 956.9, rbfsMemory: 39.6, smaTight: 1209.2, sma50: 1007.3, tooSmallFail: 0, tooSmallGenerated: 0, tooSmallCapped: 10 },
  { depth: 24, astarGenerated: 1272.5, rbfsGenerated: 3517.2, rbfsMemory: 47.6, smaTight: 3556.8, sma50: 3377.5, tooSmallFail: 0, tooSmallGenerated: 0, tooSmallCapped: 10 },
];
