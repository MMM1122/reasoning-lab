/**
 * Two-player zero-sum stochastic games. In state s the maximiser picks a, the minimiser picks b at the same time; the
 * maximiser receives R(s, a, b) and the game moves to s′ with probability P(s′ | s, a, b), or ends. Shapley's value
 * iteration replaces the max of single-agent value iteration by the value of a matrix game:
 *     V(s) ← val[ R(s, a, b) + γ Σ_s′ P(s′ | s, a, b) V(s′) ]_(a, b),
 * each matrix game solved for mixed strategies by linear programming.
 */
import { maximize } from "./lp";
import { mulberry32 } from "../random/rng";

export interface MatrixSolution {
  value: number;
  /** maximiser's (row) mixed strategy */
  p: number[];
  /** minimiser's (column) mixed strategy */
  q: number[];
}

/** The column player's optimal strategy of a game with all-positive payoffs N: maximise Σy subject to N y ≤ 1. */
function columnLp(N: number[][]): { value: number; q: number[] } {
  const r = maximize(N[0].map(() => 1), N, N.map(() => 1));
  const s = r.x.reduce((a, x) => a + x, 0);
  return { value: 1 / s, q: r.x.map((x) => x / s) };
}

export function solveMatrixGame(M: number[][]): MatrixSolution {
  const lo = Math.min(...M.flat()),
    hi = Math.max(...M.flat());
  const k = 1 - lo;
  const col = columnLp(M.map((row) => row.map((x) => x + k)));
  // the row player is the column player of c − Mᵀ
  const c = hi + 1;
  const rowSide = columnLp(M[0].map((_, j) => M.map((row) => c - row[j])));
  return { value: col.value - k, p: rowSide.q, q: col.q };
}

export interface StochasticGame {
  states: number;
  /** actions per state for each player */
  nA: number[];
  nB: number[];
  R: (s: number, a: number, b: number) => number;
  /** successor distribution; an empty list ends the game */
  P: (s: number, a: number, b: number) => [number, number][];
  gamma: number;
}

export function qMatrix(g: StochasticGame, V: number[], s: number): number[][] {
  return Array.from({ length: g.nA[s] }, (_, a) => Array.from({ length: g.nB[s] }, (_, b) => g.R(s, a, b) + g.gamma * g.P(s, a, b).reduce((t, [s2, p]) => t + p * V[s2], 0)));
}

export interface ShapleyResult {
  /** V_0 = 0, V_1, …: the values after every sweep */
  history: number[][];
  V: number[];
  policyA: number[][];
  policyB: number[][];
  iterations: number;
}

export function shapley(g: StochasticGame, tol = 1e-8, maxIter = 1000): ShapleyResult {
  let V = new Array(g.states).fill(0);
  const history = [V.slice()];
  let it = 0;
  for (; it < maxIter; it++) {
    const next = V.map((_, s) => solveMatrixGame(qMatrix(g, V, s)).value);
    const d = Math.max(...next.map((x, s) => Math.abs(x - V[s])));
    V = next;
    history.push(V.slice());
    if (d < tol) {
      it++;
      break;
    }
  }
  const sols = V.map((_, s) => solveMatrixGame(qMatrix(g, V, s)));
  return { history, V, policyA: sols.map((x) => x.p), policyB: sols.map((x) => x.q), iterations: it };
}

/** Single-agent value iteration for the maximiser, assuming the minimiser plays uniformly at random. Deterministic policy, lowest action on ties. */
export function naiveMax(g: StochasticGame, tol = 1e-10): { V: number[]; policy: number[][] } {
  let V = new Array(g.states).fill(0);
  const backup = (s: number) => qMatrix(g, V, s).map((row) => row.reduce((t, x) => t + x, 0) / row.length);
  for (let it = 0; it < 5000; it++) {
    const next = V.map((_, s) => Math.max(...backup(s)));
    const d = Math.max(...next.map((x, s) => Math.abs(x - V[s])));
    V = next;
    if (d < tol) break;
  }
  const policy = V.map((_, s) => {
    const b = backup(s);
    let best = 0;
    for (let a = 1; a < b.length; a++) if (b[a] > b[best] + 1e-12) best = a;
    return b.map((_, a) => (a === best ? 1 : 0));
  });
  return { V, policy };
}

/** Value of a fixed maximiser policy when the minimiser best-responds (an MDP for the minimiser). */
export function againstBestResponse(g: StochasticGame, pol: number[][], tol = 1e-10): number[] {
  let V = new Array(g.states).fill(0);
  for (let it = 0; it < 5000; it++) {
    const next = V.map((_, s) => {
      const Q = qMatrix(g, V, s);
      return Math.min(...Q[0].map((_, b) => Q.reduce((t, row, a) => t + pol[s][a] * row[b], 0)));
    });
    const d = Math.max(...next.map((x, s) => Math.abs(x - V[s])));
    V = next;
    if (d < tol) break;
  }
  return V;
}

/** Value of a fixed maximiser policy against a uniformly random minimiser. */
export function againstUniform(g: StochasticGame, pol: number[][], tol = 1e-10): number[] {
  let V = new Array(g.states).fill(0);
  for (let it = 0; it < 5000; it++) {
    const next = V.map((_, s) => {
      const Q = qMatrix(g, V, s);
      return Q.reduce((t, row, a) => t + pol[s][a] * (row.reduce((u, x) => u + x, 0) / row.length), 0);
    });
    const d = Math.max(...next.map((x, s) => Math.abs(x - V[s])));
    V = next;
    if (d < tol) break;
  }
  return V;
}

/* ---------------- Pursuit on a grid ---------------- */

export const MOVES: [number, number, string][] = [
  [0, 0, "stay"],
  [-1, 0, "N"],
  [1, 0, "S"],
  [0, 1, "E"],
  [0, -1, "W"],
];

export interface Pursuit extends StochasticGame {
  rows: number;
  cols: number;
  cells: [number, number][];
  /** state index for runner cell r and chaser cell c (r ≠ c) */
  index: (r: number, c: number) => number;
  pair: (s: number) => [number, number];
  movesA: number[][];
  movesB: number[][];
}

/**
 * The runner (maximiser) earns 1 for every step it is not caught; the chaser (minimiser) catches it by ending a step
 * within `reach` (Manhattan distance) of the runner, or by swapping cells with it, which ends the game. Both move at
 * once: stay or one step N, S, E, W inside the grid and off the walls (#). States are the positions more than `reach` apart.
 */
export function pursuit(layout: string[], gamma: number, reach = 1): Pursuit {
  const rows = layout.length,
    cols = layout[0].length;
  const cells: [number, number][] = [];
  const id = new Map<string, number>();
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (layout[r][c] !== "#") (id.set(`${r},${c}`, cells.length), cells.push([r, c]));
  const n = cells.length;
  const moves = cells.map(([r, c]) => MOVES.map(([dr, dc], m) => [m, id.get(`${r + dr},${c + dc}`)] as const).filter(([, to]) => to !== undefined).map(([m]) => m));
  const step = (cell: number, m: number) => id.get(`${cells[cell][0] + MOVES[m][0]},${cells[cell][1] + MOVES[m][1]}`)!;
  const dist = (x: number, y: number) => Math.abs(cells[x][0] - cells[y][0]) + Math.abs(cells[x][1] - cells[y][1]);
  const pairs: [number, number][] = [];
  const pairIndex = new Map<number, number>();
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (dist(r, c) > reach) (pairIndex.set(r * n + c, pairs.length), pairs.push([r, c]));
  const index = (r: number, c: number) => pairIndex.get(r * n + c) ?? -1;
  const pair = (s: number) => pairs[s];
  const movesA = pairs.map(([r]) => moves[r]);
  const movesB = pairs.map(([, c]) => moves[c]);
  const result = (s: number, a: number, b: number) => {
    const [r, c] = pairs[s];
    const r2 = step(r, movesA[s][a]),
      c2 = step(c, movesB[s][b]);
    const caught = dist(r2, c2) <= reach || (r2 === c && c2 === r);
    return { caught, r2, c2 };
  };
  return {
    states: pairs.length,
    nA: movesA.map((m) => m.length),
    nB: movesB.map((m) => m.length),
    R: (s, a, b) => (result(s, a, b).caught ? 0 : 1),
    P: (s, a, b) => {
      const x = result(s, a, b);
      return x.caught ? [] : [[index(x.r2, x.c2), 1]];
    },
    gamma,
    rows,
    cols,
    cells,
    index,
    pair,
    movesA,
    movesB,
  };
}

export const PURSUIT_LAYOUTS: Record<string, string[]> = {
  open3: ["...", "...", "..."],
  open4: ["....", "....", "....", "...."],
  pillar: ["....", ".#..", "...."],
};
export const PURSUIT_GAMMA = 0.9;

/* ---------------- Random games ---------------- */

export function randomGame(states: number, actions: number, gamma: number, seed: number): StochasticGame {
  const rng = mulberry32(seed);
  const R: number[][][] = [],
    P: [number, number][][][][] = [];
  for (let s = 0; s < states; s++) {
    R.push([]);
    P.push([]);
    for (let a = 0; a < actions; a++) {
      R[s].push([]);
      P[s].push([]);
      for (let b = 0; b < actions; b++) {
        R[s][a].push(Math.round((2 * rng() - 1) * 100) / 100);
        const w = Array.from({ length: states }, () => rng());
        const z = w.reduce((t, x) => t + x, 0);
        P[s][a].push(w.map((x, s2): [number, number] => [s2, x / z]));
      }
    }
  }
  return { states, nA: Array(states).fill(actions), nB: Array(states).fill(actions), R: (s, a, b) => R[s][a][b], P: (s, a, b) => P[s][a][b], gamma };
}

export interface SgRow {
  game: string;
  /** Shapley's guaranteed value, mean over states */
  shapley: number;
  /** what the naive policy expects (against a uniform opponent) */
  naiveExpects: number;
  /** what it gets against a best-responding opponent */
  naiveExploited: number;
  /** Shapley's policy against the uniform opponent */
  shapleyVsUniform: number;
  /** share of states whose Shapley strategy for the maximiser is mixed */
  mixedShare: number;
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;
const mean = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / xs.length;

export function sgRow(name: string, g: StochasticGame): SgRow {
  const sh = shapley(g);
  const nv = naiveMax(g);
  return {
    game: name,
    shapley: r3(mean(sh.V)),
    naiveExpects: r3(mean(nv.V)),
    naiveExploited: r3(mean(againstBestResponse(g, nv.policy))),
    shapleyVsUniform: r3(mean(againstUniform(g, sh.policyA))),
    mixedShare: r3(mean(sh.policyA.map((p) => (p.filter((x) => x > 1e-6).length > 1 ? 1 : 0)))),
  };
}

export const SG_SEEDS = 20;
export const SG_SEED = 29000;

export function randomGamesRow(states: number, actions: number, gamma = 0.9, seeds = SG_SEEDS): SgRow {
  const rows = Array.from({ length: seeds }, (_, s) => sgRow("", randomGame(states, actions, gamma, SG_SEED + 100 * states + 10 * actions + s + 1)));
  const m = (k: keyof SgRow) => r3(mean(rows.map((r) => r[k] as number)));
  return { game: `random-${states}x${actions}`, shapley: m("shapley"), naiveExpects: m("naiveExpects"), naiveExploited: m("naiveExploited"), shapleyVsUniform: m("shapleyVsUniform"), mixedShare: m("mixedShare") };
}
