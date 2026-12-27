/**
 * Monte Carlo tree search with the UCT selection rule on tic-tac-toe, checked against exact minimax values.
 * Cells are numbered 0–8 row by row; X moves first. Rewards are 1 for a win, ½ for a draw and 0 for a loss.
 */
import { mulberry32 } from "@/lib/random/rng";

export type Cell = "X" | "O" | ".";
export type Board = string; // nine characters from "XO."
export type Player = "X" | "O";

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

export function winner(b: Board): Player | null {
  for (const [a, c, d] of LINES) if (b[a] !== "." && b[a] === b[c] && b[a] === b[d]) return b[a] as Player;
  return null;
}
export const legalMoves = (b: Board): number[] => (winner(b) ? [] : [...b].flatMap((c, i) => (c === "." ? [i] : [])));
export const toMove = (b: Board): Player => ([...b].filter((c) => c === "X").length > [...b].filter((c) => c === "O").length ? "O" : "X");
export const play = (b: Board, i: number): Board => b.slice(0, i) + toMove(b) + b.slice(i + 1);
export const isTerminal = (b: Board) => winner(b) !== null || !b.includes(".");

const memo = new Map<Board, number>();
/** Exact value with perfect play, from X's point of view: +1 X wins, 0 draw, −1 O wins. */
export function minimaxValue(b: Board): number {
  const hit = memo.get(b);
  if (hit !== undefined) return hit;
  const w = winner(b);
  let v: number;
  if (w) v = w === "X" ? 1 : -1;
  else if (!b.includes(".")) v = 0;
  else {
    const vals = legalMoves(b).map((i) => minimaxValue(play(b, i)));
    v = toMove(b) === "X" ? Math.max(...vals) : Math.min(...vals);
  }
  memo.set(b, v);
  return v;
}

/** The value of each legal move for the player to move (+1 win, 0 draw, −1 loss), and the moves that keep the best value. */
export function moveValues(b: Board): { move: number; value: number }[] {
  const sign = toMove(b) === "X" ? 1 : -1;
  return legalMoves(b).map((move) => ({ move, value: sign * minimaxValue(play(b, move)) }));
}
export function optimalMoves(b: Board): number[] {
  const mv = moveValues(b);
  const best = Math.max(...mv.map((m) => m.value));
  return mv.filter((m) => m.value === best).map((m) => m.move);
}

interface Node {
  board: Board;
  move: number; // the move that led here (−1 at the root)
  parent: Node | null;
  children: Node[];
  untried: number[];
  visits: number;
  /** reward summed from the point of view of the player who made `move` */
  reward: number;
}

export interface ChildStat {
  move: number;
  visits: number;
  /** mean reward for the player to move at the root */
  mean: number;
  /** the UCB1 score the selection rule would give this child now */
  ucb: number;
}

export interface UctIteration {
  /** moves chosen by the selection rule, then the expanded move */
  path: number[];
  /** reward of the random playout for the root player */
  reward: number;
}

export interface UctResult {
  children: ChildStat[];
  /** the most visited root move (ties go to the lower cell number) */
  chosen: number;
  treeSize: number;
  depth: number;
  iterations: UctIteration[];
}

export const UCT_C = Math.SQRT2;

export function ucb1(mean: number, visits: number, parentVisits: number, c = UCT_C): number {
  return visits === 0 ? Infinity : mean + c * Math.sqrt(Math.log(parentVisits) / visits);
}

function rewardFor(b: Board, player: Player): number {
  const w = winner(b);
  return w === null ? 0.5 : w === player ? 1 : 0;
}

/** UCT from position b: `playouts` iterations of select, expand, simulate (uniformly random play) and back up. */
export function uct(b: Board, playouts: number, seed: number, opts: { c?: number; traceLimit?: number } = {}): UctResult {
  const { c = UCT_C, traceLimit = 0 } = opts;
  const rng = mulberry32(seed);
  const pick = <T,>(xs: T[]): T => xs[Math.floor(rng() * xs.length)];
  const rootPlayer = toMove(b);
  const root: Node = { board: b, move: -1, parent: null, children: [], untried: legalMoves(b), visits: 0, reward: 0 };
  let treeSize = 1;
  let depth = 0;
  const iterations: UctIteration[] = [];
  for (let it = 0; it < playouts; it++) {
    let node = root;
    const path: number[] = [];
    // selection
    while (node.untried.length === 0 && node.children.length > 0) {
      const parent = node;
      let best = parent.children[0];
      let bestScore = -Infinity;
      for (const ch of parent.children) {
        const s = ucb1(ch.reward / ch.visits, ch.visits, parent.visits, c);
        if (s > bestScore) {
          bestScore = s;
          best = ch;
        }
      }
      node = best;
      path.push(node.move);
    }
    // expansion
    if (node.untried.length > 0) {
      const k = Math.floor(rng() * node.untried.length);
      const m = node.untried.splice(k, 1)[0];
      const nb = play(node.board, m);
      const child: Node = { board: nb, move: m, parent: node, children: [], untried: legalMoves(nb), visits: 0, reward: 0 };
      node.children.push(child);
      node = child;
      path.push(m);
      treeSize++;
    }
    depth = Math.max(depth, path.length);
    // simulation
    let sb = node.board;
    while (!isTerminal(sb)) sb = play(sb, pick(legalMoves(sb)));
    // backup: each node is credited from the point of view of the player who moved into it
    for (let n: Node | null = node; n; n = n.parent) {
      n.visits++;
      if (n.parent) n.reward += rewardFor(sb, toMove(n.parent.board));
    }
    if (iterations.length < traceLimit) iterations.push({ path, reward: rewardFor(sb, rootPlayer) });
  }
  const children = root.children
    .map((ch) => ({ move: ch.move, visits: ch.visits, mean: ch.reward / ch.visits, ucb: ucb1(ch.reward / ch.visits, ch.visits, root.visits, c) }))
    .sort((x, y) => x.move - y.move);
  let chosen = children[0]?.move ?? -1;
  let most = -1;
  for (const ch of children) if (ch.visits > most) {
    most = ch.visits;
    chosen = ch.move;
  }
  return { children, chosen, treeSize, depth, iterations };
}

export const MCTS_POSITIONS = {
  hiddenWin: "O......X.",
  onlyDraw: ".X....X.O",
  centreDraw: "X....O.X.",
} as const;
export type MctsPosition = keyof typeof MCTS_POSITIONS;
export const MCTS_BUDGETS = [10, 30, 100, 300, 1000, 3000];
export const MCTS_SEEDS = 30;

/** For each position and playout budget, how many of the seeds 1..MCTS_SEEDS make UCT choose a minimax-optimal move. */
export function optimalRateTable(): Record<MctsPosition, number[]> {
  const out = {} as Record<MctsPosition, number[]>;
  for (const key of Object.keys(MCTS_POSITIONS) as MctsPosition[]) {
    const b = MCTS_POSITIONS[key];
    const best = new Set(optimalMoves(b));
    out[key] = MCTS_BUDGETS.map((n) => {
      let ok = 0;
      for (let s = 1; s <= MCTS_SEEDS; s++) if (best.has(uct(b, n, s).chosen)) ok++;
      return ok;
    });
  }
  return out;
}
