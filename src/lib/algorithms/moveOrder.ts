/**
 * Move ordering for alpha-beta pruning on full tic-tac-toe (no depth limit, values +1 / 0 / −1 from X's side).
 *
 * The same alpha-beta search (fail-hard, full window at the root) is run with the moves at every node tried in one of
 * four orders:
 *   natural   cells 0–8 in turn
 *   heuristic best first by the open-lines score of the position each move leads to (a one-ply look), ties natural
 *   best      best first by the exact minimax value of each move (an oracle: the best case alpha-beta can reach)
 *   worst     worst first by the exact minimax value (an oracle for the worst case)
 * and compared with plain minimax, which visits every node of the tree. A node is any position visited, the root included.
 */
import { legalMoves, minimaxValue, play, toMove, winner, type Board } from "./mcts";
import { openLines } from "./depthLimited";

export type MoveOrder = "natural" | "heuristic" | "best" | "worst";
export const MOVE_ORDERS: MoveOrder[] = ["natural", "heuristic", "best", "worst"];

const terminalValue = (b: Board): number | null => {
  const w = winner(b);
  if (w) return w === "X" ? 1 : -1;
  return b.includes(".") ? null : 0;
};

/** The moves of b in the given order (the mover's best first for heuristic and best). */
export function orderedMoves(b: Board, order: MoveOrder): number[] {
  const ms = legalMoves(b);
  if (order === "natural") return ms;
  const sign = toMove(b) === "X" ? 1 : -1;
  const score = (m: number) => (order === "heuristic" ? sign * openLines(play(b, m)).score : sign * minimaxValue(play(b, m)));
  const keyed = ms.map((m) => ({ m, s: score(m) }));
  keyed.sort((p, q) => (order === "worst" ? p.s - q.s : q.s - p.s) || p.m - q.m);
  return keyed.map((k) => k.m);
}

const mmMemo = new Map<Board, number>();
/** Nodes in the full game tree below b (b included): what plain minimax visits. */
export function minimaxNodes(b: Board): number {
  const hit = mmMemo.get(b);
  if (hit !== undefined) return hit;
  let n = 1;
  if (terminalValue(b) === null) for (const m of legalMoves(b)) n += minimaxNodes(play(b, m));
  mmMemo.set(b, n);
  return n;
}

export interface AbResult {
  value: number;
  nodes: number;
  cutoffs: number;
}

/** Alpha-beta from b with the window (alpha, beta); counts are those of this search alone. */
export function alphaBetaTtt(b: Board, order: MoveOrder, alpha = -Infinity, beta = Infinity): AbResult {
  const tv = terminalValue(b);
  if (tv !== null) return { value: tv, nodes: 1, cutoffs: 0 };
  const maxing = toMove(b) === "X";
  let v = maxing ? -Infinity : Infinity;
  let nodes = 1,
    cutoffs = 0;
  for (const m of orderedMoves(b, order)) {
    const r = alphaBetaTtt(play(b, m), order, alpha, beta);
    nodes += r.nodes;
    cutoffs += r.cutoffs;
    if (maxing) {
      v = Math.max(v, r.value);
      alpha = Math.max(alpha, v);
    } else {
      v = Math.min(v, r.value);
      beta = Math.min(beta, v);
    }
    if (alpha >= beta) {
      cutoffs++;
      break;
    }
  }
  return { value: v, nodes, cutoffs };
}

export interface RootChild {
  move: number;
  /** the window passed down when this move was searched */
  alpha: number;
  beta: number;
  /** the value returned */
  value: number;
  /** "exact", or "upper" / "lower" when the search failed low or high and the value is only a bound */
  kind: "exact" | "upper" | "lower";
  /** exact minimax value of the move */
  exact: number;
  nodes: number;
}

export interface RootRun {
  value: number;
  nodes: number;
  /** cut-offs below the root (the root's own window is (−∞, +∞), so it never cuts) */
  cutoffs: number;
  children: RootChild[];
}

/** Alpha-beta at the root, child by child, for the explorer. A child searched with a finite bound on the mover's side can
 *  fail: for X, a result ≤ α is only an upper bound; for O, a result ≥ β is only a lower bound. */
export function rootRun(b: Board, order: MoveOrder): RootRun {
  const maxing = toMove(b) === "X";
  let alpha = -Infinity,
    beta = Infinity,
    v = maxing ? -Infinity : Infinity,
    nodes = 1,
    cutoffs = 0;
  const children: RootChild[] = [];
  for (const m of orderedMoves(b, order)) {
    const r = alphaBetaTtt(play(b, m), order, alpha, beta);
    const kind = maxing && r.value <= alpha ? "upper" : !maxing && r.value >= beta ? "lower" : "exact";
    children.push({ move: m, alpha, beta, value: r.value, kind, exact: minimaxValue(play(b, m)), nodes: r.nodes });
    nodes += r.nodes;
    cutoffs += r.cutoffs;
    if (maxing) {
      v = Math.max(v, r.value);
      alpha = Math.max(alpha, v);
    } else {
      v = Math.min(v, r.value);
      beta = Math.min(beta, v);
    }
  }
  return { value: v, nodes, cutoffs, children };
}

/** Positions after k moves from the empty board where the game is not over, in breadth-first order, without repeats. */
export function positionsAfter(k: number): Board[] {
  let layer: Board[] = ["........."];
  for (let i = 0; i < k; i++) {
    const next = new Set<Board>();
    for (const b of layer) if (terminalValue(b) === null) for (const m of legalMoves(b)) next.add(play(b, m));
    layer = [...next];
  }
  return layer.filter((b) => terminalValue(b) === null);
}

export const ORDER_GROUPS = [0, 1, 2, 3] as const;

export interface OrderRow {
  /** moves already played */
  plies: number;
  positions: number;
  minimax: number;
  /** total nodes over the group's positions, per order */
  nodes: Record<MoveOrder, number>;
}

export function orderTable(): OrderRow[] {
  return ORDER_GROUPS.map((k) => {
    const ps = positionsAfter(k);
    const nodes = {} as Record<MoveOrder, number>;
    for (const o of MOVE_ORDERS) nodes[o] = ps.reduce((a, b) => a + alphaBetaTtt(b, o).nodes, 0);
    return { plies: k, positions: ps.length, minimax: ps.reduce((a, b) => a + minimaxNodes(b), 0), nodes };
  });
}

export const ORDER_POSITIONS = {
  empty: ".........",
  corner: "X........",
  centre: "....X....",
  midgame: "X...O...X",
} as const;
export type OrderPosition = keyof typeof ORDER_POSITIONS;
