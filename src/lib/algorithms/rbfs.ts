import { astar8, GOAL8, manhattan, neighbours8, puzzleSet, type Board } from "./puzzle8";

/**
 * Memory-bounded alternatives to A* on the 8-puzzle, all with the Manhattan-distance heuristic and all tree searches
 * that never undo the previous slide.
 * IDA*: depth-first search cut off where f = g + h exceeds a bound, restarted with the smallest f that went over it.
 * RBFS (recursive best-first search): expand the child with the lowest f, but only while its f stays within the best
 * alternative found anywhere above it; when it goes over, unwind and remember the child's backed-up f (the lowest f
 * below it), so the subtree can be re-entered later if it becomes the best again. Both keep memory linear in the depth;
 * the price is re-expanding nodes.
 */

export interface BoundedRun {
  cost: number;
  /** nodes whose successors were generated, re-expansions included */
  expanded: number;
  /** the most nodes held in memory at once */
  peakMemory: number;
}

export function ida8(start: Board): BoundedRun & { bounds: number[] } {
  let bound = manhattan(start);
  let expanded = 0,
    peak = 1;
  const bounds: number[] = [];
  const path: Board[] = [start];
  const dfs = (s: Board, g: number, prev: Board | null): number => {
    const f = g + manhattan(s);
    if (f > bound) return f;
    if (s === GOAL8) return -1;
    expanded++;
    let next = Infinity;
    for (const n of neighbours8(s)) {
      if (n === prev) continue;
      path.push(n);
      peak = Math.max(peak, path.length);
      const r = dfs(n, g + 1, s);
      if (r === -1) return -1;
      path.pop();
      next = Math.min(next, r);
    }
    return next;
  };
  for (;;) {
    bounds.push(bound);
    const r = dfs(start, 0, null);
    if (r === -1) return { cost: path.length - 1, expanded, peakMemory: peak, bounds };
    if (r === Infinity) return { cost: Infinity, expanded, peakMemory: peak, bounds };
    bound = r;
  }
}

export type RbfsEvent =
  | { kind: "expand"; depth: number; board: Board; limit: number; children: { board: Board; f: number }[] }
  | { kind: "descend"; depth: number; board: Board; f: number; limit: number; alternative: number }
  | { kind: "back"; depth: number; board: Board; f: number; limit: number }
  | { kind: "goal"; depth: number; board: Board };

export interface RbfsRun extends BoundedRun {
  /** child nodes created, regenerations included */
  generated: number;
  trace: RbfsEvent[];
  /** the trace stopped growing at its cap (the search itself still ran to the end) */
  traceCut: boolean;
}

export function rbfs8(start: Board, traceCap = 0): RbfsRun {
  let expanded = 0,
    generated = 0,
    held = 1,
    peak = 1,
    cost = Infinity;
  const trace: RbfsEvent[] = [];
  let traceCut = false;
  const log = (e: RbfsEvent) => {
    if (trace.length < traceCap) trace.push(e);
    else if (traceCap > 0) traceCut = true;
  };
  /** returns the backed-up f of s when it fails, or -1 on reaching the goal */
  const rec = (s: Board, g: number, f: number, limit: number, prev: Board | null): number => {
    if (s === GOAL8) {
      cost = g;
      log({ kind: "goal", depth: g, board: s });
      return -1;
    }
    expanded++;
    const kids = neighbours8(s)
      .filter((n) => n !== prev)
      .map((n) => ({ board: n, f: Math.max(g + 1 + manhattan(n), f) }));
    held += kids.length;
    generated += kids.length;
    peak = Math.max(peak, held);
    log({ kind: "expand", depth: g, board: s, limit, children: kids.map((k) => ({ ...k })) });
    try {
      for (;;) {
        kids.sort((a, b) => a.f - b.f);
        const best = kids[0];
        if (best.f > limit) {
          log({ kind: "back", depth: g, board: s, f: best.f, limit });
          return best.f;
        }
        const alternative = kids.length > 1 ? kids[1].f : Infinity;
        log({ kind: "descend", depth: g + 1, board: best.board, f: best.f, limit: Math.min(limit, alternative), alternative });
        const r = rec(best.board, g + 1, best.f, Math.min(limit, alternative), s);
        if (r === -1) return -1;
        best.f = r;
      }
    } finally {
      held -= kids.length;
    }
  };
  rec(start, 0, manhattan(start), Infinity, null);
  return { cost, expanded, generated, peakMemory: peak, trace, traceCut };
}

export interface MemoryRow {
  depth: number;
  astarExpanded: number;
  astarMemory: number;
  idaExpanded: number;
  idaMemory: number;
  rbfsExpanded: number;
  rbfsMemory: number;
}

/** means over the ten boards of each optimal depth in puzzleSet() */
export function memoryTable(set: Record<number, Board[]> = puzzleSet()): MemoryRow[] {
  return Object.entries(set).map(([d, boards]) => {
    const mean = (f: (b: Board) => number) => boards.reduce((s, b) => s + f(b), 0) / boards.length;
    return {
      depth: Number(d),
      astarExpanded: mean((b) => astar8(b, "manhattan").expanded),
      astarMemory: mean((b) => astar8(b, "manhattan").generated),
      idaExpanded: mean((b) => ida8(b).expanded),
      idaMemory: mean((b) => ida8(b).peakMemory),
      rbfsExpanded: mean((b) => rbfs8(b).expanded),
      rbfsMemory: mean((b) => rbfs8(b).peakMemory),
    };
  });
}

export const MEMORY_DEPTHS = [8, 12, 16, 20, 24] as const;

/** memoryTable(puzzleSet(MEMORY_DEPTHS)) recorded for the page (a unit test recomputes it) */
export const MEMORY_RECORDED: MemoryRow[] = [
  { depth: 8, astarExpanded: 9.8, astarMemory: 20.6, idaExpanded: 11.6, idaMemory: 9, rbfsExpanded: 9.5, rbfsMemory: 17.4 },
  { depth: 12, astarExpanded: 17.7, astarMemory: 33.1, idaExpanded: 25.9, idaMemory: 13, rbfsExpanded: 21, rbfsMemory: 24 },
  { depth: 16, astarExpanded: 123.9, astarMemory: 208.3, idaExpanded: 241.4, idaMemory: 17, rbfsExpanded: 187, rbfsMemory: 31.6 },
  { depth: 20, astarExpanded: 345.4, astarMemory: 560.2, idaExpanded: 753.7, idaMemory: 21, rbfsExpanded: 566, rbfsMemory: 39.6 },
  { depth: 24, astarExpanded: 791.8, astarMemory: 1272.5, idaExpanded: 2147.3, idaMemory: 25, rbfsExpanded: 2118.2, rbfsMemory: 47.6 },
];

/** the boards the explorer steps through: the first board of optimal depth 8, 12 and 16 */
export const RBFS_BOARDS: Board[] = ["430216758", "345106728", "425871063"];
