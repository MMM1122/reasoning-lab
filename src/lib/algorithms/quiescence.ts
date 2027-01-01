/**
 * Quiescence search for depth-limited tic-tac-toe. Searching on past the depth limit until the position is quiet is
 * the idea Shannon described for chess ("Programming a computer for playing chess", Philosophical Magazine 1950);
 * here "not quiet" means that a win is one move away.
 *
 * At the depth limit, instead of scoring the position at once:
 *   - if the player to move can complete a line, the position is a win for them (they will);
 *   - else, if the opponent has cells that would complete a line, every other move loses at once, so only the
 *     blocking moves are searched, in the same way, without a depth limit (with two such cells, the opponent wins
 *     after either block);
 *   - else the position is quiet and the open-lines evaluation is used.
 * Above the limit the search is the plain depth-limited minimax of depthLimited.ts, with the same tie-break (lowest
 * cell).
 */
import { legalMoves, optimalMoves, play, toMove, winner, type Board } from "./mcts";
import { depthPolicy, dlChoose, openLines, playGame, perfectPolicy, randomPolicy, reachablePositions, DL_DEPTHS, DL_RANDOM_GAMES, WIN, type Policy } from "./depthLimited";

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

/** cells where `who` would complete a line (two of theirs and an empty third) */
export function winningCells(b: Board, who: "X" | "O"): number[] {
  const out = new Set<number>();
  for (const l of LINES) {
    const mine = l.filter((i) => b[i] === who).length;
    const empty = l.filter((i) => b[i] === ".");
    if (mine === 2 && empty.length === 1) out.add(empty[0]);
  }
  return [...out].sort((a, b) => a - b);
}

export interface QResult {
  value: number;
  /** positions scored by the evaluation function */
  evaluated: number;
  /** nodes visited, the root included, and how many of them lie beyond the depth limit */
  nodes: number;
  qNodes: number;
}

/** The value of a position at the depth limit, resolving pending wins and forced blocks first. */
export function quiesce(b: Board): QResult {
  const w = winner(b);
  if (w) return { value: w === "X" ? WIN : -WIN, evaluated: 0, nodes: 1, qNodes: 0 };
  if (!b.includes(".")) return { value: 0, evaluated: 0, nodes: 1, qNodes: 0 };
  const me = toMove(b);
  const opp = me === "X" ? "O" : "X";
  if (winningCells(b, me).length > 0) return { value: me === "X" ? WIN : -WIN, evaluated: 0, nodes: 1, qNodes: 0 };
  const blocks = winningCells(b, opp);
  if (blocks.length === 0) return { value: openLines(b).score, evaluated: 1, nodes: 1, qNodes: 0 };
  let best = me === "X" ? -Infinity : Infinity,
    evaluated = 0,
    nodes = 1;
  for (const m of blocks) {
    const r = quiesce(play(b, m));
    evaluated += r.evaluated;
    nodes += r.nodes;
    if (me === "X" ? r.value > best : r.value < best) best = r.value;
  }
  // every node below the leaf lies beyond the depth limit
  return { value: best, evaluated, nodes, qNodes: nodes - 1 };
}

const memo = new Map<string, QResult>();
/** depth-limited minimax with quiescence at the limit; memoised on (board, depth), counts as for the unmemoised search */
export function qValue(b: Board, depth: number): QResult {
  const key = b + depth;
  const hit = memo.get(key);
  if (hit) return hit;
  let r: QResult;
  const w = winner(b);
  if (w) r = { value: w === "X" ? WIN : -WIN, evaluated: 0, nodes: 1, qNodes: 0 };
  else if (!b.includes(".")) r = { value: 0, evaluated: 0, nodes: 1, qNodes: 0 };
  else if (depth === 0) r = quiesce(b);
  else {
    const maxing = toMove(b) === "X";
    let best = maxing ? -Infinity : Infinity,
      evaluated = 0,
      nodes = 1,
      qNodes = 0;
    for (const m of legalMoves(b)) {
      const c = qValue(play(b, m), depth - 1);
      evaluated += c.evaluated;
      nodes += c.nodes;
      qNodes += c.qNodes;
      if (maxing ? c.value > best : c.value < best) best = c.value;
    }
    r = { value: best, evaluated, nodes, qNodes };
  }
  memo.set(key, r);
  return r;
}

export interface QChoice {
  move: number;
  values: { move: number; value: number }[];
  evaluated: number;
  nodes: number;
  qNodes: number;
}

/** The move chosen with a depth limit of `depth` plies plus quiescence (ties to the lowest cell). */
export function qChoose(b: Board, depth: number): QChoice {
  const sign = toMove(b) === "X" ? 1 : -1;
  let evaluated = 0,
    nodes = 1,
    qNodes = 0;
  const values = legalMoves(b).map((move) => {
    const r = qValue(play(b, move), depth - 1);
    evaluated += r.evaluated;
    nodes += r.nodes;
    qNodes += r.qNodes;
    return { move, value: sign * r.value };
  });
  let best = values[0];
  for (const v of values) if (v.value > best.value) best = v;
  return { move: best.move, values, evaluated, nodes, qNodes };
}

export const quiescencePolicy = (d: number): Policy => (b) => qChoose(b, d).move;

type Result = "X" | "O" | "draw";
export interface QRow {
  depth: number;
  quiescence: boolean;
  /** positions (of the 4,520 reachable unfinished ones) where the chosen move is minimax-optimal */
  optimal: number;
  /** mean positions visited per decision, and the part beyond the depth limit */
  meanNodes: number;
  meanQNodes: number;
  asX: Result;
  asO: Result;
  /** [wins, draws, losses] against a uniformly random opponent, DL_RANDOM_GAMES games each, the same seeds as the depth-limited table */
  vsRandomX: [number, number, number];
  vsRandomO: [number, number, number];
}

const r1 = (x: number) => Math.round(x * 10) / 10;

export function qRow(depth: number, quiescence: boolean, positions = reachablePositions()): QRow {
  let optimal = 0,
    nodes = 0,
    qNodes = 0;
  for (const b of positions) {
    const c = quiescence ? qChoose(b, depth) : { ...dlChoose(b, depth), qNodes: 0 };
    nodes += c.nodes;
    qNodes += c.qNodes;
    if (optimalMoves(b).includes(c.move)) optimal++;
  }
  const me = quiescence ? quiescencePolicy(depth) : depthPolicy(depth);
  const tally = (asX: boolean): [number, number, number] => {
    const r: [number, number, number] = [0, 0, 0];
    for (let g = 1; g <= DL_RANDOM_GAMES; g++) {
      const res = asX ? playGame(me, randomPolicy(15000 + g)) : playGame(randomPolicy(15000 + g), me);
      const mine = asX ? "X" : "O";
      r[res === mine ? 0 : res === "draw" ? 1 : 2]++;
    }
    return r;
  };
  return { depth, quiescence, optimal, meanNodes: r1(nodes / positions.length), meanQNodes: r1(qNodes / positions.length), asX: playGame(me, perfectPolicy), asO: playGame(perfectPolicy, me), vsRandomX: tally(true), vsRandomO: tally(false) };
}

export const Q_DEPTHS = DL_DEPTHS.slice(0, 6);

export function qRows(): QRow[] {
  const positions = reachablePositions();
  return Q_DEPTHS.flatMap((d) => [qRow(d, false, positions), qRow(d, true, positions)]);
}

/** positions where plain search and quiescence choose differently at a depth, in breadth-first order */
export function disagreements(depth: number, positions = reachablePositions()): Board[] {
  return positions.filter((b) => qChoose(b, depth).move !== dlChoose(b, depth).move);
}
