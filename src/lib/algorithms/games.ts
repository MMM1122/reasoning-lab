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
