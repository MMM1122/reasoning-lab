/**
 * Two-player games: normal-form analysis, minimax and alpha-beta on small trees, repeated Prisoner's Dilemma.
 */
import { mulberry32 } from "@/lib/random/rng";

/** payoffs[i][j] = [row player's payoff, column player's payoff] for row action i, column action j */
export interface NormalFormGame {
  name: string;
  rowActions: string[];
  colActions: string[];
  payoffs: [number, number][][];
}

export function rowBestResponses(g: NormalFormGame, j: number): number[] {
  const vals = g.rowActions.map((_, i) => g.payoffs[i][j][0]);
  const m = Math.max(...vals);
  return vals.flatMap((v, i) => (v === m ? [i] : []));
}
export function colBestResponses(g: NormalFormGame, i: number): number[] {
  const vals = g.colActions.map((_, j) => g.payoffs[i][j][1]);
  const m = Math.max(...vals);
  return vals.flatMap((v, j) => (v === m ? [j] : []));
}

/** A cell is a pure Nash equilibrium iff each action is a best response to the other. */
export function pureNash(g: NormalFormGame): [number, number][] {
  const out: [number, number][] = [];
  g.rowActions.forEach((_, i) =>
    g.colActions.forEach((_, j) => {
      if (rowBestResponses(g, j).includes(i) && colBestResponses(g, i).includes(j)) out.push([i, j]);
    }),
  );
  return out;
}

/** Strictly dominant strategy (better against every opponent action), or null. */
export function dominantStrategy(g: NormalFormGame, player: "row" | "col"): number | null {
  const n = player === "row" ? g.rowActions.length : g.colActions.length;
  const m = player === "row" ? g.colActions.length : g.rowActions.length;
  const pay = (mine: number, other: number) => (player === "row" ? g.payoffs[mine][other][0] : g.payoffs[other][mine][1]);
  for (let a = 0; a < n; a++) {
    let dom = true;
    for (let b = 0; b < n && dom; b++) {
      if (a === b) continue;
      for (let o = 0; o < m; o++) if (!(pay(a, o) > pay(b, o))) dom = false;
    }
    if (dom) return a;
  }
  return null;
}

/** Pareto-efficient outcomes: no other cell makes someone better off without making anyone worse off. */
export function paretoEfficient(g: NormalFormGame): [number, number][] {
  const cells: [number, number][] = [];
  g.rowActions.forEach((_, i) => g.colActions.forEach((_, j) => cells.push([i, j])));
  return cells.filter(([i, j]) => {
    const [a, b] = g.payoffs[i][j];
    return !cells.some(([k, l]) => {
      const [c, d] = g.payoffs[k][l];
      return c >= a && d >= b && (c > a || d > b);
    });
  });
}

export const GAMES: Record<string, NormalFormGame> = {
  prisoners: {
    name: "Prisoner's Dilemma",
    rowActions: ["Cooperate", "Defect"],
    colActions: ["Cooperate", "Defect"],
    payoffs: [
      [
        [3, 3],
        [0, 5],
      ],
      [
        [5, 0],
        [1, 1],
      ],
    ],
  },
  coordination: {
    name: "Coordination Game",
    rowActions: ["Left", "Right"],
    colActions: ["Left", "Right"],
    payoffs: [
      [
        [2, 2],
        [0, 0],
      ],
      [
        [0, 0],
        [1, 1],
      ],
    ],
  },
  pennies: {
    name: "Matching Pennies",
    rowActions: ["Heads", "Tails"],
    colActions: ["Heads", "Tails"],
    payoffs: [
      [
        [1, -1],
        [-1, 1],
      ],
      [
        [-1, 1],
        [1, -1],
      ],
    ],
  },
  stag: {
    name: "Stag Hunt",
    rowActions: ["Stag", "Hare"],
    colActions: ["Stag", "Hare"],
    payoffs: [
      [
        [4, 4],
        [0, 3],
      ],
      [
        [3, 0],
        [3, 3],
      ],
    ],
  },
};

/* ---------------- Game trees ---------------- */

export interface GameTreeNode {
  id: string;
  value?: number; // leaves only
  children?: GameTreeNode[];
}

export interface SearchTrace {
  values: Record<string, number>;
  visited: string[];
  pruned: string[];
  alphaBeta: Record<string, { alpha: number; beta: number }>;
}

export function minimax(node: GameTreeNode, maximizing: boolean, trace: SearchTrace = { values: {}, visited: [], pruned: [], alphaBeta: {} }): { value: number; trace: SearchTrace } {
  trace.visited.push(node.id);
  if (!node.children?.length) {
    trace.values[node.id] = node.value!;
    return { value: node.value!, trace };
  }
  const vals = node.children.map((c) => minimax(c, !maximizing, trace).value);
  const v = maximizing ? Math.max(...vals) : Math.min(...vals);
  trace.values[node.id] = v;
  return { value: v, trace };
}

function collectIds(n: GameTreeNode, out: string[]) {
  out.push(n.id);
  n.children?.forEach((c) => collectIds(c, out));
}

export function alphaBeta(
  node: GameTreeNode,
  maximizing: boolean,
  alpha = -Infinity,
  beta = Infinity,
  trace: SearchTrace = { values: {}, visited: [], pruned: [], alphaBeta: {} },
): { value: number; trace: SearchTrace } {
  trace.visited.push(node.id);
  trace.alphaBeta[node.id] = { alpha, beta };
  if (!node.children?.length) {
    trace.values[node.id] = node.value!;
    return { value: node.value!, trace };
  }
  let v = maximizing ? -Infinity : Infinity;
  for (let k = 0; k < node.children.length; k++) {
    const child = node.children[k];
    const r = alphaBeta(child, !maximizing, alpha, beta, trace).value;
    if (maximizing) {
      v = Math.max(v, r);
      alpha = Math.max(alpha, v);
    } else {
      v = Math.min(v, r);
      beta = Math.min(beta, v);
    }
    trace.alphaBeta[node.id] = { alpha, beta };
    if (alpha >= beta) {
      for (const rest of node.children.slice(k + 1)) collectIds(rest, trace.pruned);
      break;
    }
  }
  trace.values[node.id] = v;
  return { value: v, trace };
}

/** Expectimax: MAX levels take the best child, the opponent's levels are chance nodes that average their children (uniform). */
export function expectimax(node: GameTreeNode, maximizing: boolean, values: Record<string, number> = {}): { value: number; values: Record<string, number> } {
  if (!node.children?.length) {
    values[node.id] = node.value!;
    return { value: node.value!, values };
  }
  const vals = node.children.map((c) => expectimax(c, !maximizing, values).value);
  const v = maximizing ? Math.max(...vals) : vals.reduce((a, b) => a + b, 0) / vals.length;
  values[node.id] = v;
  return { value: v, values };
}

export type TreePlayer = "minimax" | "expectimax";
export type TreeOpponent = "adversary" | "random";

/** The child a MAX player picks by its own model of the opponent (the first on ties). */
export function pickMove(node: GameTreeNode, player: TreePlayer): number {
  const vals = node.children!.map((c) => (player === "minimax" ? minimax(c, false).value : expectimax(c, false).value));
  return vals.indexOf(Math.max(...vals));
}

/**
 * What MAX actually scores when it plays by `player`'s model and the opponent is either an adversary that knows MAX's
 * strategy and minimises its score, or picks uniformly at random (an expected score).
 */
export function playValue(node: GameTreeNode, player: TreePlayer, opponent: TreeOpponent, maximizing = true): number {
  if (!node.children?.length) return node.value!;
  if (maximizing) return playValue(node.children[pickMove(node, player)], player, opponent, false);
  const vals = node.children.map((c) => playValue(c, player, opponent, true));
  return opponent === "adversary" ? Math.min(...vals) : vals.reduce((a, b) => a + b, 0) / vals.length;
}

export interface ExpectimaxReport {
  /** For each root move: its value if the opponent minimises, and if it picks at random. */
  moves: { minimax: number; expectimax: number }[];
  minimaxMove: number;
  expectimaxMove: number;
  /** score[player][opponent] */
  score: Record<TreePlayer, Record<TreeOpponent, number>>;
}

export function expectimaxReport(tree: GameTreeNode): ExpectimaxReport {
  const players: TreePlayer[] = ["minimax", "expectimax"];
  const score = Object.fromEntries(players.map((p) => [p, { adversary: playValue(tree, p, "adversary"), random: playValue(tree, p, "random") }])) as ExpectimaxReport["score"];
  return {
    moves: tree.children!.map((c) => ({ minimax: minimax(c, false).value, expectimax: expectimax(c, false).value })),
    minimaxMove: pickMove(tree, "minimax"),
    expectimaxMove: pickMove(tree, "expectimax"),
    score,
  };
}

/** Trees for the expectimax comparison: leaves left to right and the branching factor. */
export const EXPECTIMAX_TREES = {
  gamble: { leaves: [3, 3, 4, 1, 10, 10, 2, 2, 2], branching: 3 },
  lab: { leaves: [3, 12, 8, 2, 4, 6, 14, 5, 2], branching: 3 },
  deep: { leaves: [5, 6, 1, 9, 4, 4, 0, 12], branching: 2 },
} as const;

/** Build a complete tree of given branching factor from a flat list of leaf values. */
export function buildTree(leaves: number[], branching: number): GameTreeNode {
  let level: GameTreeNode[] = leaves.map((v, i) => ({ id: `L${i}`, value: v }));
  let depth = 0;
  while (level.length > 1) {
    const next: GameTreeNode[] = [];
    for (let i = 0; i < level.length; i += branching) next.push({ id: `N${depth}_${i / branching}`, children: level.slice(i, i + branching) });
    level = next;
    depth++;
  }
  level[0].id = "root";
  return level[0];
}

/* ---------------- Repeated Prisoner's Dilemma ---------------- */

export type PDStrategy = "alwaysC" | "alwaysD" | "titForTat" | "random";
export type Move = "C" | "D";

export function pdMove(s: PDStrategy, oppHistory: Move[], rng: () => number): Move {
  switch (s) {
    case "alwaysC":
      return "C";
    case "alwaysD":
      return "D";
    case "titForTat":
      return oppHistory.length ? oppHistory[oppHistory.length - 1] : "C";
    case "random":
      return rng() < 0.5 ? "C" : "D";
  }
}

export function repeatedPD(a: PDStrategy, b: PDStrategy, rounds: number, seed: number, g: NormalFormGame = GAMES.prisoners) {
  const rng = mulberry32(seed);
  const ha: Move[] = [],
    hb: Move[] = [];
  let sa = 0,
    sb = 0;
  const history: { round: number; a: Move; b: Move; scoreA: number; scoreB: number }[] = [];
  for (let r = 1; r <= rounds; r++) {
    const ma = pdMove(a, hb, rng),
      mb = pdMove(b, ha, rng);
    const [pa, pb] = g.payoffs[ma === "C" ? 0 : 1][mb === "C" ? 0 : 1];
    sa += pa;
    sb += pb;
    ha.push(ma);
    hb.push(mb);
    history.push({ round: r, a: ma, b: mb, scoreA: sa, scoreB: sb });
  }
  return { scoreA: sa, scoreB: sb, history };
}

/** Round-robin tournament including self-play. */
export function tournament(strategies: PDStrategy[], rounds: number, seed: number): Record<PDStrategy, number> {
  const total = Object.fromEntries(strategies.map((s) => [s, 0])) as Record<PDStrategy, number>;
  strategies.forEach((a, i) =>
    strategies.forEach((b, j) => {
      if (j < i) return;
      const r = repeatedPD(a, b, rounds, seed + i * 31 + j);
      total[a] += r.scoreA;
      if (i !== j) total[b] += r.scoreB;
    }),
  );
  return total;
}

/* ---------------- Mixed-strategy Nash equilibria (support enumeration) ---------------- */

export interface MixedEquilibrium {
  /** probability of each row action */
  p: number[];
  /** probability of each column action */
  q: number[];
  rowValue: number;
  colValue: number;
  pure: boolean;
}

/** Solve a small linear system by Gaussian elimination with partial pivoting; null if singular. */
function solveLinear(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (Math.abs(M[piv][c]) < 1e-12) return null;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

function subsets(n: number, k: number): number[][] {
  const out: number[][] = [];
  const rec = (start: number, cur: number[]) => {
    if (cur.length === k) return void out.push(cur.slice());
    for (let i = start; i < n; i++) rec(i + 1, [...cur, i]);
  };
  rec(0, []);
  return out;
}

/**
 * All Nash equilibria found by support enumeration over equal-size supports (exact for nondegenerate
 * games; degenerate games may have extra equilibria not listed). In an equilibrium each player mixes only
 * over actions that are best responses, which makes the OTHER player indifferent among their support.
 */
export function mixedNash(g: NormalFormGame): MixedEquilibrium[] {
  const m = g.rowActions.length,
    n = g.colActions.length;
  const A = (i: number, j: number) => g.payoffs[i][j][0];
  const B = (i: number, j: number) => g.payoffs[i][j][1];
  const eps = 1e-9;
  const found: MixedEquilibrium[] = [];
  for (let k = 1; k <= Math.min(m, n); k++)
    for (const I of subsets(m, k))
      for (const J of subsets(n, k)) {
        // column mix q on J makes the row player indifferent over I (value u)
        const qSol = solveLinear([...I.map((i) => [...J.map((j) => A(i, j)), -1]), [...J.map(() => 1), 0]], [...I.map(() => 0), 1]);
        // row mix p on I makes the column player indifferent over J (value v)
        const pSol = solveLinear([...J.map((j) => [...I.map((i) => B(i, j)), -1]), [...I.map(() => 1), 0]], [...J.map(() => 0), 1]);
        if (!qSol || !pSol) continue;
        const qv = qSol.slice(0, k),
          u = qSol[k];
        const pv = pSol.slice(0, k),
          v = pSol[k];
        if (qv.some((x) => x < -eps) || pv.some((x) => x < -eps)) continue;
        const p = Array(m).fill(0),
          q = Array(n).fill(0);
        I.forEach((i, t) => (p[i] = Math.max(0, pv[t])));
        J.forEach((j, t) => (q[j] = Math.max(0, qv[t])));
        // no profitable deviation to an action outside the support
        const rowPay = (i: number) => q.reduce((s, qj, j) => s + qj * A(i, j), 0);
        const colPay = (j: number) => p.reduce((s, pi, i) => s + pi * B(i, j), 0);
        if (g.rowActions.some((_, i) => rowPay(i) > u + eps) || g.colActions.some((_, j) => colPay(j) > v + eps)) continue;
        if (found.some((e) => e.p.every((x, i) => Math.abs(x - p[i]) < 1e-7) && e.q.every((x, j) => Math.abs(x - q[j]) < 1e-7))) continue;
        found.push({ p, q, rowValue: u, colValue: v, pure: k === 1 });
      }
  return found;
}

/* ---------------- Iterated elimination of strictly dominated strategies ---------------- */

export interface EliminationStep {
  player: "row" | "col";
  /** the action removed, as an index into the original game */
  removed: number;
  /** a remaining action of the same player that does strictly better against every remaining opponent action */
  by: number;
}

/**
 * Iterated elimination of strictly dominated (pure) strategies, one action per step: look for a dominated row
 * action first, then a column action, among the actions still in play. The order of removal does not change
 * what survives when only strict dominance is used.
 */
export function iteratedElimination(g: NormalFormGame): { steps: EliminationStep[]; rows: number[]; cols: number[] } {
  let rows = g.rowActions.map((_, i) => i);
  let cols = g.colActions.map((_, j) => j);
  const steps: EliminationStep[] = [];
  const dominated = (player: "row" | "col"): EliminationStep | null => {
    const mine = player === "row" ? rows : cols;
    const other = player === "row" ? cols : rows;
    const pay = (a: number, o: number) => (player === "row" ? g.payoffs[a][o][0] : g.payoffs[o][a][1]);
    for (const a of mine) for (const b of mine) if (a !== b && other.every((o) => pay(b, o) > pay(a, o))) return { player, removed: a, by: b };
    return null;
  };
  for (;;) {
    const s = dominated("row") ?? dominated("col");
    if (!s) break;
    steps.push(s);
    if (s.player === "row") rows = rows.filter((i) => i !== s.removed);
    else cols = cols.filter((j) => j !== s.removed);
  }
  return { steps, rows, cols };
}

/** 3 × 3 games for the dominance and learning experiments. */
export const GAMES_3X3: Record<string, NormalFormGame> = {
  solvable: {
    name: "Solvable by dominance",
    rowActions: ["Up", "Middle", "Down"],
    colActions: ["Left", "Centre", "Right"],
    payoffs: [
      [
        [4, 3],
        [5, 1],
        [6, 2],
      ],
      [
        [2, 1],
        [8, 4],
        [3, 6],
      ],
      [
        [3, 0],
        [9, 6],
        [2, 8],
      ],
    ],
  },
  rps: {
    name: "Rock-paper-scissors",
    rowActions: ["Rock", "Paper", "Scissors"],
    colActions: ["Rock", "Paper", "Scissors"],
    payoffs: [
      [
        [0, 0],
        [-1, 1],
        [1, -1],
      ],
      [
        [1, -1],
        [0, 0],
        [-1, 1],
      ],
      [
        [-1, 1],
        [1, -1],
        [0, 0],
      ],
    ],
  },
  cyclic: {
    name: "Cyclic coordination",
    rowActions: ["A", "B", "C"],
    colActions: ["A", "B", "C"],
    payoffs: [
      [
        [1, 0],
        [0, 0],
        [0, 1],
      ],
      [
        [0, 1],
        [1, 0],
        [0, 0],
      ],
      [
        [0, 0],
        [0, 1],
        [1, 0],
      ],
    ],
  },
};

/* ---------------- Fictitious play ---------------- */

export interface FictitiousRound {
  round: number;
  row: number;
  col: number;
  /** empirical frequency of each player's actions after this round */
  rowFreq: number[];
  colFreq: number[];
}

/**
 * Fictitious play: both players start with their first actions; from then on each best-responds to the
 * frequencies of the other's past actions (ties go to the lowest index). Returns every round.
 */
export function fictitiousPlay(g: NormalFormGame, rounds: number): FictitiousRound[] {
  const m = g.rowActions.length,
    n = g.colActions.length;
  const rc = Array(m).fill(0),
    cc = Array(n).fill(0);
  const out: FictitiousRound[] = [];
  let row = 0,
    col = 0;
  for (let t = 1; t <= rounds; t++) {
    if (t > 1) {
      const rowVal = (i: number) => cc.reduce((s, c, j) => s + c * g.payoffs[i][j][0], 0);
      const colVal = (j: number) => rc.reduce((s, c, i) => s + c * g.payoffs[i][j][1], 0);
      row = 0;
      for (let i = 1; i < m; i++) if (rowVal(i) > rowVal(row) + 1e-12) row = i;
      col = 0;
      for (let j = 1; j < n; j++) if (colVal(j) > colVal(col) + 1e-12) col = j;
    }
    rc[row]++;
    cc[col]++;
    out.push({ round: t, row, col, rowFreq: rc.map((c) => c / t), colFreq: cc.map((c) => c / t) });
  }
  return out;
}

/** The largest gap between the empirical frequencies after `round` rounds and the nearest equilibrium found by support enumeration. */
export function distanceToEquilibrium(g: NormalFormGame, r: Pick<FictitiousRound, "rowFreq" | "colFreq">): number {
  return gapToEquilibria(mixedNash(g), r);
}

/** The same gap, against equilibria already found (so a chart need not re-run support enumeration for every point). */
export function gapToEquilibria(eqs: { p: number[]; q: number[] }[], r: Pick<FictitiousRound, "rowFreq" | "colFreq">): number {
  return Math.min(...eqs.map((e) => Math.max(...e.p.map((x, i) => Math.abs(x - r.rowFreq[i])), ...e.q.map((x, j) => Math.abs(x - r.colFreq[j])))));
}

export interface RegretRound {
  round: number;
  /** each player's mixed strategy this round */
  rowStrategy: number[];
  colStrategy: number[];
  /** cumulative regret of each action after this round */
  rowRegret: number[];
  colRegret: number[];
  /** the average of the strategies played so far (what converges), named like fictitious play's frequencies */
  rowFreq: number[];
  colFreq: number[];
}

/** Play each action in proportion to its positive cumulative regret; uniformly when no regret is positive. */
export function regretMatchingStrategy(regret: number[]): number[] {
  const pos = regret.map((r) => Math.max(r, 0));
  const s = pos.reduce((a, b) => a + b, 0);
  return s > 0 ? pos.map((p) => p / s) : regret.map(() => 1 / regret.length);
}

/**
 * Regret matching in self-play, with expected payoffs (no sampling, so it is deterministic). Both players start with
 * their first action, as in fictitious play; from then on, each round both players
 * mix in proportion to their positive cumulative regrets, then each action's regret grows by how much better it would
 * have done than the mix, against the other player's mix. The average strategies are what approach an equilibrium in
 * two-player zero-sum games.
 */
export function regretMatching(g: NormalFormGame, rounds: number): RegretRound[] {
  const m = g.rowActions.length,
    n = g.colActions.length;
  const rr = Array(m).fill(0),
    cr = Array(n).fill(0);
  const rs = Array(m).fill(0),
    cs = Array(n).fill(0);
  const out: RegretRound[] = [];
  for (let t = 1; t <= rounds; t++) {
    // round 1: both players start with their first action, as in fictitious play
    const p = t === 1 ? rr.map((_, i) => (i === 0 ? 1 : 0)) : regretMatchingStrategy(rr);
    const q = t === 1 ? cr.map((_, j) => (j === 0 ? 1 : 0)) : regretMatchingStrategy(cr);
    const rowVal = (i: number) => q.reduce((s, qj, j) => s + qj * g.payoffs[i][j][0], 0);
    const colVal = (j: number) => p.reduce((s, pi, i) => s + pi * g.payoffs[i][j][1], 0);
    const rowMix = p.reduce((s, pi, i) => s + pi * rowVal(i), 0);
    const colMix = q.reduce((s, qj, j) => s + qj * colVal(j), 0);
    for (let i = 0; i < m; i++) rr[i] += rowVal(i) - rowMix;
    for (let j = 0; j < n; j++) cr[j] += colVal(j) - colMix;
    p.forEach((x, i) => (rs[i] += x));
    q.forEach((x, j) => (cs[j] += x));
    out.push({ round: t, rowStrategy: p, colStrategy: q, rowRegret: rr.slice(), colRegret: cr.slice(), rowFreq: rs.map((x) => x / t), colFreq: cs.map((x) => x / t) });
  }
  return out;
}

/** Each player's average regret after a round: the largest cumulative regret (0 if none is positive) divided by the rounds played. */
export function averageRegret(r: RegretRound): [number, number] {
  return [Math.max(0, ...r.rowRegret) / r.round, Math.max(0, ...r.colRegret) / r.round];
}

/* ---------------- Replicator dynamics for the repeated Prisoner's Dilemma ---------------- */

export const PD_STRATEGIES: PDStrategy[] = ["alwaysC", "alwaysD", "titForTat", "random"];
export const REPLICATOR_ROUNDS = 10;

/** P(cooperate) for a strategy given the opponent's previous move (null in round 1). */
function pCooperate(s: PDStrategy, oppLast: Move | null): number {
  switch (s) {
    case "alwaysC":
      return 1;
    case "alwaysD":
      return 0;
    case "titForTat":
      return oppLast === "D" ? 0 : 1;
    case "random":
      return 0.5;
  }
}

/**
 * Exact expected payoff per round of strategy a against b over `rounds` rounds. Each strategy looks only at the
 * opponent's last move, so the pair of last moves is a Markov chain; its distribution is pushed forward round by round
 * (Random's coin flips are averaged, not sampled).
 */
export function pdExpected(a: PDStrategy, b: PDStrategy, rounds = REPLICATOR_ROUNDS, g: NormalFormGame = GAMES.prisoners): [number, number] {
  const moves: Move[] = ["C", "D"];
  let dist = new Map<string, number>([["-", 1]]); // key: last moves "ab", or "-" before round 1
  let sa = 0,
    sb = 0;
  for (let r = 0; r < rounds; r++) {
    const next = new Map<string, number>();
    for (const [k, p] of dist) {
      const lastA = k === "-" ? null : (k[0] as Move),
        lastB = k === "-" ? null : (k[1] as Move);
      const ca = pCooperate(a, lastB),
        cb = pCooperate(b, lastA);
      for (const ma of moves)
        for (const mb of moves) {
          const q = p * (ma === "C" ? ca : 1 - ca) * (mb === "C" ? cb : 1 - cb);
          if (q === 0) continue;
          const [pa, pb] = g.payoffs[ma === "C" ? 0 : 1][mb === "C" ? 0 : 1];
          sa += q * pa;
          sb += q * pb;
          next.set(ma + mb, (next.get(ma + mb) ?? 0) + q);
        }
    }
    dist = next;
  }
  return [sa / rounds, sb / rounds];
}

/** M[i][j] = expected payoff per round of strategy i against strategy j. */
export function pdPayoffMatrix(strategies: PDStrategy[] = PD_STRATEGIES, rounds = REPLICATOR_ROUNDS): number[][] {
  return strategies.map((a) => strategies.map((b) => pdExpected(a, b, rounds)[0]));
}

/** One discrete replicator step: x_i ← x_i · f_i / f̄, with f_i = Σ_j M[i][j] x_j and f̄ = Σ_i x_i f_i. */
export function replicatorStep(M: number[][], x: number[]): { next: number[]; fitness: number[]; mean: number } {
  const fitness = x.map((_, i) => M[i].reduce((s, m, j) => s + m * x[j], 0));
  const mean = x.reduce((s, xi, i) => s + xi * fitness[i], 0);
  return { next: x.map((xi, i) => (xi * fitness[i]) / mean), fitness, mean };
}

/** Shares of each strategy for generations 0..`generations`. */
export function replicator(M: number[][], x0: number[], generations: number): number[][] {
  const out = [x0];
  let x = x0;
  for (let k = 0; k < generations; k++) {
    x = replicatorStep(M, x).next;
    out.push(x);
  }
  return out;
}

/**
 * With only Tit for Tat (share e) and Always Defect, Tit for Tat does better exactly when
 * e·M[T][T] + (1 − e)·M[T][D] > e·M[D][T] + (1 − e)·M[D][D]; this returns the e where the two are equal.
 */
export function invasionThreshold(rounds = REPLICATOR_ROUNDS): number {
  const [tt] = pdExpected("titForTat", "titForTat", rounds),
    [td, dt] = pdExpected("titForTat", "alwaysD", rounds),
    [dd] = pdExpected("alwaysD", "alwaysD", rounds);
  return (dd - td) / (tt - td - dt + dd);
}
