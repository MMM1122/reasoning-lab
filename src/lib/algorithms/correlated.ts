/**
 * Correlated equilibria of two-player normal-form games. A mediator (a "traffic light") draws a joint
 * recommendation (i, j) from a public distribution x and tells the row player only i and the column player only j.
 * x is a correlated equilibrium when obeying is a best response for each player given what they were told:
 *   for every told action i and alternative i':  Σ_j x[i][j] (A(i,j) − A(i',j)) ≥ 0,  and likewise for the column player.
 * These constraints are linear in x, so the set of correlated equilibria is a polytope, and any linear objective
 * (such as the players' total payoff) is maximised at one of its vertices.
 */
import { GAMES, mixedNash, pureNash, type NormalFormGame } from "./games";
import { mulberry32 } from "@/lib/random/rng";

export type Dist = number[][];

export const CHICKEN: NormalFormGame = {
  name: "Chicken",
  rowActions: ["Dare", "Swerve"],
  colActions: ["Dare", "Swerve"],
  payoffs: [
    [
      [0, 0],
      [7, 2],
    ],
    [
      [2, 7],
      [6, 6],
    ],
  ],
};

export const INTERSECTION: NormalFormGame = {
  name: "Intersection",
  rowActions: ["Go", "Stop"],
  colActions: ["Go", "Stop"],
  payoffs: [
    [
      [-10, -10],
      [1, 0],
    ],
    [
      [0, 1],
      [0, 0],
    ],
  ],
};

export const BATTLE: NormalFormGame = {
  name: "Battle of the sexes",
  rowActions: ["Opera", "Football"],
  colActions: ["Opera", "Football"],
  payoffs: [
    [
      [2, 1],
      [0, 0],
    ],
    [
      [0, 0],
      [1, 2],
    ],
  ],
};

export const CE_GAMES = [
  { id: "chicken", game: CHICKEN },
  { id: "intersection", game: INTERSECTION },
  { id: "battle", game: BATTLE },
  { id: "prisoners", game: GAMES.prisoners },
  { id: "stag", game: GAMES.stag },
  { id: "pennies", game: GAMES.pennies },
] as const;
export type CeGameId = (typeof CE_GAMES)[number]["id"];
export const ceGame = (id: CeGameId) => CE_GAMES.find((c) => c.id === id)!.game;

/** Turn nonnegative weights into probabilities (all zero → uniform). */
export function normalize(w: number[][]): Dist {
  const s = w.flat().reduce((a, b) => a + Math.max(0, b), 0);
  return s > 0 ? w.map((r) => r.map((v) => Math.max(0, v) / s)) : w.map((r) => r.map(() => 1 / (w.length * r.length)));
}

export function expectedPayoffs(g: NormalFormGame, x: Dist): [number, number] {
  let a = 0,
    b = 0;
  x.forEach((r, i) => r.forEach((p, j) => ((a += p * g.payoffs[i][j][0]), (b += p * g.payoffs[i][j][1]))));
  return [a, b];
}

export interface IncentiveCheck {
  player: "row" | "col";
  told: number;
  alt: number;
  /** probability that this player is told `told` */
  pTold: number;
  /** the other player's action distribution given the recommendation (empty when pTold is 0) */
  belief: number[];
  /** conditional expected payoff from obeying and from switching to `alt` (NaN when pTold is 0) */
  obey: number;
  deviate: number;
  /** the unconditional constraint value Σ x (u(told) − u(alt)); ≥ 0 means the constraint holds */
  slack: number;
}

/** Every incentive constraint of x, one per (player, told action, alternative). */
export function incentiveChecks(g: NormalFormGame, x: Dist): IncentiveCheck[] {
  const m = g.rowActions.length,
    n = g.colActions.length;
  const out: IncentiveCheck[] = [];
  for (let i = 0; i < m; i++)
    for (let a = 0; a < m; a++) {
      if (a === i) continue;
      const pTold = x[i].reduce((s, v) => s + v, 0);
      const slack = x[i].reduce((s, v, j) => s + v * (g.payoffs[i][j][0] - g.payoffs[a][j][0]), 0);
      const belief = pTold > 0 ? x[i].map((v) => v / pTold) : [];
      const obey = pTold > 0 ? belief.reduce((s, q, j) => s + q * g.payoffs[i][j][0], 0) : NaN;
      const deviate = pTold > 0 ? belief.reduce((s, q, j) => s + q * g.payoffs[a][j][0], 0) : NaN;
      out.push({ player: "row", told: i, alt: a, pTold, belief, obey, deviate, slack });
    }
  for (let j = 0; j < n; j++)
    for (let b = 0; b < n; b++) {
      if (b === j) continue;
      const col = x.map((r) => r[j]);
      const pTold = col.reduce((s, v) => s + v, 0);
      const slack = col.reduce((s, v, i) => s + v * (g.payoffs[i][j][1] - g.payoffs[i][b][1]), 0);
      const belief = pTold > 0 ? col.map((v) => v / pTold) : [];
      const obey = pTold > 0 ? belief.reduce((s, q, i) => s + q * g.payoffs[i][j][1], 0) : NaN;
      const deviate = pTold > 0 ? belief.reduce((s, q, i) => s + q * g.payoffs[i][b][1], 0) : NaN;
      out.push({ player: "col", told: j, alt: b, pTold, belief, obey, deviate, slack });
    }
  return out;
}

export const isCorrelatedEq = (g: NormalFormGame, x: Dist, eps = 1e-9) => incentiveChecks(g, x).every((c) => c.slack >= -eps);

/** The product distribution of two independent mixed strategies. */
export const productDist = (p: number[], q: number[]): Dist => p.map((pi) => q.map((qj) => pi * qj));

function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (Math.abs(M[piv][c]) < 1e-10) return null;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

/** The constraint rows a with a·x ≥ 0 (incentive constraints, then nonnegativity), x flattened row by row. */
export function constraintRows(g: NormalFormGame): number[][] {
  const m = g.rowActions.length,
    n = g.colActions.length,
    k = m * n;
  const rows: number[][] = [];
  for (let i = 0; i < m; i++)
    for (let a = 0; a < m; a++) {
      if (a === i) continue;
      const r = Array(k).fill(0);
      for (let j = 0; j < n; j++) r[i * n + j] = g.payoffs[i][j][0] - g.payoffs[a][j][0];
      rows.push(r);
    }
  for (let j = 0; j < n; j++)
    for (let b = 0; b < n; b++) {
      if (b === j) continue;
      const r = Array(k).fill(0);
      for (let i = 0; i < m; i++) r[i * n + j] = g.payoffs[i][j][1] - g.payoffs[i][b][1];
      rows.push(r);
    }
  for (let l = 0; l < k; l++) rows.push(Array.from({ length: k }, (_, t) => (t === l ? 1 : 0)));
  return rows;
}

function combos(n: number, k: number): number[][] {
  const out: number[][] = [];
  const rec = (s: number, cur: number[]) => {
    if (cur.length === k) return void out.push(cur.slice());
    for (let i = s; i < n; i++) rec(i + 1, [...cur, i]);
  };
  rec(0, []);
  return out;
}

/**
 * Vertices of the correlated-equilibrium polytope: every choice of k − 1 constraints held with equality, plus Σx = 1,
 * that has a unique solution satisfying all the other constraints.
 */
export function ceVertices(g: NormalFormGame): Dist[] {
  const m = g.rowActions.length,
    n = g.colActions.length,
    k = m * n;
  const rows = constraintRows(g);
  const found: number[][] = [];
  for (const S of combos(rows.length, k - 1)) {
    const x = solve([...S.map((s) => rows[s]), Array(k).fill(1)], [...S.map(() => 0), 1]);
    if (!x || rows.some((r) => r.reduce((s, v, t) => s + v * x[t], 0) < -1e-9)) continue;
    const clean = x.map((v) => (Math.abs(v) < 1e-12 ? 0 : v));
    if (found.some((f) => f.every((v, t) => Math.abs(v - clean[t]) < 1e-9))) continue;
    found.push(clean);
  }
  return found.map((f) => Array.from({ length: m }, (_, i) => f.slice(i * n, i * n + n)));
}

const total = (g: NormalFormGame, x: Dist) => expectedPayoffs(g, x).reduce((a, b) => a + b, 0);

/** The correlated equilibrium with the largest total payoff (a vertex, since the objective is linear). */
export function bestCe(g: NormalFormGame): { x: Dist; total: number; vertices: number } {
  const vs = ceVertices(g);
  let best = vs[0];
  for (const v of vs) if (total(g, v) > total(g, best) + 1e-12) best = v;
  return { x: best, total: total(g, best), vertices: vs.length };
}

export interface CeRow {
  id: CeGameId;
  bestPure: number | null;
  bestNash: number;
  bestCe: number;
  vertices: number;
}

export function ceTable(): CeRow[] {
  return CE_GAMES.map(({ id, game }) => {
    const pures = pureNash(game).map(([i, j]) => game.payoffs[i][j][0] + game.payoffs[i][j][1]);
    const nash = mixedNash(game).map((e) => e.rowValue + e.colValue);
    const b = bestCe(game);
    return { id, bestPure: pures.length ? Math.max(...pures) : null, bestNash: Math.max(...nash), bestCe: b.total, vertices: b.vertices };
  });
}

/** Seeded draws from the mediator: how often each recommendation pair comes up, and the realised average payoffs. */
export function drawRecommendations(g: NormalFormGame, x: Dist, n: number, seed: number) {
  const rng = mulberry32(seed);
  const flat = x.flat();
  const nCols = x[0].length;
  const counts = flat.map(() => 0);
  let a = 0,
    b = 0;
  const first: [number, number][] = [];
  for (let t = 0; t < n; t++) {
    let u = rng(),
      l = 0;
    while (l < flat.length - 1 && u >= flat[l]) u -= flat[l++];
    counts[l]++;
    const i = Math.floor(l / nCols),
      j = l % nCols;
    if (first.length < 8) first.push([i, j]);
    a += g.payoffs[i][j][0];
    b += g.payoffs[i][j][1];
  }
  return { counts, first, avg: [a / n, b / n] as [number, number] };
}
