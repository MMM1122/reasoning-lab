/**
 * Depth-limited minimax on tic-tac-toe with a heuristic evaluation at the depth limit.
 *
 *   value(b, d) = +WIN / −WIN / 0      if b is won by X / won by O / a full-board draw
 *               = eval(b)              if d = 0
 *               = max or min over the moves m of value(play(b, m), d − 1), for X or O to move
 *
 * eval(b) = (lines with no O, still open to X) − (lines with no X, still open to O), the classic open-lines score.
 * WIN = 100, larger than any open-lines score, so a forced win found within the limit always beats a heuristic score.
 * Ties between moves go to the lowest-numbered cell (cells 0–8 row by row).
 */
import { mulberry32 } from "@/lib/random/rng";
import { isTerminal, legalMoves, optimalMoves, play, toMove, winner, type Board } from "./mcts";

const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];
export const WIN = 100;

/** Open lines for X minus open lines for O. */
export function openLines(b: Board): { x: number; o: number; score: number } {
  let x = 0,
    o = 0;
  for (const l of LINES) {
    const cells = l.map((i) => b[i]);
    if (!cells.includes("O")) x++;
    if (!cells.includes("X")) o++;
  }
  return { x, o, score: x - o };
}

export interface DlResult {
  value: number;
  /** positions scored by the evaluation function (at the depth limit) */
  evaluated: number;
  /** nodes visited, the root included */
  nodes: number;
}

const dlMemo = new Map<string, DlResult>();
/** Memoised on (board, depth): the counts are those of the plain, unmemoised search of the subtree. */
export function dlValue(b: Board, depth: number): DlResult {
  const key = b + depth;
  const hit = dlMemo.get(key);
  if (hit) return hit;
  const r = dlSearch(b, depth);
  dlMemo.set(key, r);
  return r;
}
function dlSearch(b: Board, depth: number): DlResult {
  const w = winner(b);
  if (w) return { value: w === "X" ? WIN : -WIN, evaluated: 0, nodes: 1 };
  if (!b.includes(".")) return { value: 0, evaluated: 0, nodes: 1 };
  if (depth === 0) return { value: openLines(b).score, evaluated: 1, nodes: 1 };
  const maxing = toMove(b) === "X";
  let best = maxing ? -Infinity : Infinity,
    evaluated = 0,
    nodes = 1;
  for (const m of legalMoves(b)) {
    const r = dlValue(play(b, m), depth - 1);
    evaluated += r.evaluated;
    nodes += r.nodes;
    if (maxing ? r.value > best : r.value < best) best = r.value;
  }
  return { value: best, evaluated, nodes };
}

export interface DlChoice {
  move: number;
  /** each legal move's backed-up value from the mover's point of view (higher is better for the mover) */
  values: { move: number; value: number }[];
  evaluated: number;
  nodes: number;
}

/** The move chosen with a depth limit of `depth` plies, counting the move itself as the first ply. */
export function dlChoose(b: Board, depth: number): DlChoice {
  const sign = toMove(b) === "X" ? 1 : -1;
  let evaluated = 0,
    nodes = 1;
  const values = legalMoves(b).map((move) => {
    const r = dlValue(play(b, move), depth - 1);
    evaluated += r.evaluated;
    nodes += r.nodes;
    return { move, value: sign * r.value };
  });
  let best = values[0];
  for (const v of values) if (v.value > best.value) best = v;
  return { move: best.move, values, evaluated, nodes };
}

/** Every position reachable from the empty board in which the game is not over, in breadth-first order. */
export function reachablePositions(): Board[] {
  const seen = new Set<Board>(["........."]);
  const out: Board[] = [];
  const queue: Board[] = ["........."];
  while (queue.length) {
    const b = queue.shift()!;
    if (isTerminal(b)) continue;
    out.push(b);
    for (const m of legalMoves(b)) {
      const c = play(b, m);
      if (!seen.has(c)) {
        seen.add(c);
        queue.push(c);
      }
    }
  }
  return out;
}

export type Policy = (b: Board) => number;
export const depthPolicy = (d: number): Policy => (b) => dlChoose(b, d).move;
export const perfectPolicy: Policy = (b) => optimalMoves(b)[0];
export const randomPolicy = (seed: number): Policy => {
  const rng = mulberry32(seed);
  return (b) => {
    const ms = legalMoves(b);
    return ms[Math.floor(rng() * ms.length)];
  };
};

/** Play one game; returns the result and the moves in order. */
export function playGameTrace(x: Policy, o: Policy, start: Board = "........."): { result: "X" | "O" | "draw"; moves: number[] } {
  let b = start;
  const moves: number[] = [];
  while (!isTerminal(b)) {
    const m = toMove(b) === "X" ? x(b) : o(b);
    moves.push(m);
    b = play(b, m);
  }
  return { result: winner(b) ?? "draw", moves };
}
export const playGame = (x: Policy, o: Policy, start: Board = ".........") => playGameTrace(x, o, start).result;

export const DL_DEPTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
export const DL_RANDOM_GAMES = 100;

export interface DlRow {
  depth: number;
  /** positions (of all reachable, unfinished ones) where the chosen move is minimax-optimal */
  optimal: number;
  positions: number;
  /** mean positions evaluated per decision, over all positions */
  meanEvaluated: number;
  /** as X and as O against a perfect opponent */
  asX: "X" | "O" | "draw";
  asO: "X" | "O" | "draw";
  /** as X against a uniformly random O, and as O against a random X: [wins, draws, losses] over DL_RANDOM_GAMES games each */
  vsRandomX: [number, number, number];
  vsRandomO: [number, number, number];
}

export function dlRow(depth: number, positions = reachablePositions()): DlRow {
  let optimal = 0,
    evaluated = 0;
  for (const b of positions) {
    const c = dlChoose(b, depth);
    evaluated += c.evaluated;
    if (optimalMoves(b).includes(c.move)) optimal++;
  }
  const me = depthPolicy(depth);
  const tally = (asX: boolean): [number, number, number] => {
    const r: [number, number, number] = [0, 0, 0];
    for (let g = 1; g <= DL_RANDOM_GAMES; g++) {
      const res = asX ? playGame(me, randomPolicy(15000 + g)) : playGame(randomPolicy(15000 + g), me);
      const mine = asX ? "X" : "O";
      r[res === mine ? 0 : res === "draw" ? 1 : 2]++;
    }
    return r;
  };
  return { depth, optimal, positions: positions.length, meanEvaluated: evaluated / positions.length, asX: playGame(me, perfectPolicy), asO: playGame(perfectPolicy, me), vsRandomX: tally(true), vsRandomO: tally(false) };
}

export const dlTable = () => {
  const positions = reachablePositions();
  return DL_DEPTHS.map((d) => dlRow(d, positions));
};

export const DL_POSITIONS = {
  corner: "X........",
  fork: "X...O...X",
  block: "XX..O....",
  empty: ".........",
} as const;
export type DlPosition = keyof typeof DL_POSITIONS;
