/**
 * Cooperative (transferable-utility) games: the Shapley value and the core.
 *
 * A game gives every coalition S of players a worth v(S) (or, for a cost game, a cost c(S)). The
 * Shapley value pays each player its marginal contribution v(S ∪ {i}) − v(S) averaged over all n!
 * orders in which the players could join. A division is in the core when no coalition could do
 * better on its own: Σ_{i∈S} x_i ≥ v(S) for every S (≤ c(S) for costs), with the whole worth shared.
 */
import { maximize } from "./lp";

export interface CoopGame {
  players: string[];
  /** worth (or cost) of each coalition, indexed by bitmask: bit i set = player i is in it */
  v: number[];
  kind: "profit" | "cost";
  /** a size for each player, for the "split by size" division (gloves held, runway needed, votes) */
  size: number[];
}

const bits = (m: number) => {
  let c = 0;
  for (let x = m; x; x &= x - 1) c++;
  return c;
};

export function makeGame(players: string[], worth: (members: number[]) => number, kind: CoopGame["kind"], size: number[]): CoopGame {
  const n = players.length;
  const v = Array.from({ length: 1 << n }, (_, m) => worth(players.map((_, i) => i).filter((i) => (m >> i) & 1)));
  return { players, v, kind, size };
}

/** All orders of the players, in lexicographic order of their indices. */
export function permutations(n: number): number[][] {
  const out: number[][] = [];
  const rec = (pre: number[], rest: number[]) => {
    if (!rest.length) return void out.push(pre);
    rest.forEach((r, k) => rec([...pre, r], [...rest.slice(0, k), ...rest.slice(k + 1)]));
  };
  rec([], Array.from({ length: n }, (_, i) => i));
  return out;
}

export interface OrderRow {
  order: number[];
  /** marginal contribution of each player (indexed by player) when the players join in this order */
  marginal: number[];
}

export function orderRows(g: CoopGame): OrderRow[] {
  const n = g.players.length;
  return permutations(n).map((order) => {
    const marginal = new Array(n).fill(0);
    let m = 0;
    for (const i of order) {
      marginal[i] = g.v[m | (1 << i)] - g.v[m];
      m |= 1 << i;
    }
    return { order, marginal };
  });
}

/** The Shapley value by averaging over every order. */
export function shapley(g: CoopGame): number[] {
  const rows = orderRows(g);
  return g.players.map((_, i) => rows.reduce((s, r) => s + r.marginal[i], 0) / rows.length);
}

/** The Shapley value by the subset formula Σ_S |S|!(n−|S|−1)!/n! · (v(S∪{i}) − v(S)), as a check. */
export function shapleyFormula(g: CoopGame): number[] {
  const n = g.players.length;
  const fact = (k: number): number => (k <= 1 ? 1 : k * fact(k - 1));
  return g.players.map((_, i) => {
    let s = 0;
    for (let m = 0; m < 1 << n; m++) if (!((m >> i) & 1)) s += ((fact(bits(m)) * fact(n - bits(m) - 1)) / fact(n)) * (g.v[m | (1 << i)] - g.v[m]);
    return s;
  });
}

const EPS = 1e-9;

/** The first coalition (by bitmask) that objects to the division x, or null if x is in the core. */
export function coreObjection(g: CoopGame, x: number[]): { mask: number; gets: number; worth: number } | null {
  const n = g.players.length;
  const full = (1 << n) - 1;
  const total = x.reduce((a, b) => a + b, 0);
  if (Math.abs(total - g.v[full]) > 1e-6) return { mask: full, gets: total, worth: g.v[full] };
  for (let m = 1; m < full; m++) {
    const gets = x.reduce((s, xi, i) => s + ((m >> i) & 1 ? xi : 0), 0);
    if (g.kind === "profit" ? gets < g.v[m] - EPS : gets > g.v[m] + EPS) return { mask: m, gets, worth: g.v[m] };
  }
  return null;
}

/**
 * Whether the core is empty, by the Bondareva–Shapley theorem: it is nonempty exactly when no
 * balanced collection of coalitions earns more than the grand coalition, i.e. when
 * max Σ_S λ_S w(S) subject to Σ_{S∋i} λ_S ≤ 1 and λ ≥ 0 equals w(N). A cost game is turned into
 * its savings game w(S) = Σ_{i∈S} c({i}) − c(S) first.
 */
export function balancedValue(g: CoopGame): { value: number; grand: number } {
  const n = g.players.length;
  const full = (1 << n) - 1;
  const w = g.v.map((c, m) => (g.kind === "profit" ? c : g.players.reduce((s, _, i) => s + ((m >> i) & 1 ? g.v[1 << i] : 0), 0) - c));
  const masks = Array.from({ length: full }, (_, k) => k + 1);
  const A = g.players.map((_, i) => masks.map((m) => ((m >> i) & 1 ? 1 : 0)));
  const res = maximize(
    masks.map((m) => w[m]),
    A,
    g.players.map(() => 1),
  );
  return { value: res.value, grand: w[full] };
}

export const coreEmpty = (g: CoopGame) => {
  const { value, grand } = balancedValue(g);
  return value > grand + 1e-7;
};

/* ---------------- Games ---------------- */

export const COOP_GAMES = {
  glove: () => makeGame(["L", "R1", "R2"], (s) => Math.min(s.filter((i) => i === 0).length, s.filter((i) => i > 0).length), "profit", [1, 1, 1]),
  airport: () => makeGame(["A", "B", "C"], (s) => (s.length ? Math.max(...s.map((i) => [1, 2, 3][i])) : 0), "cost", [1, 2, 3]),
  voting: () => makeGame(["P50", "P49", "P1"], (s) => (s.reduce((t, i) => t + [50, 49, 1][i], 0) >= 51 ? 1 : 0), "profit", [50, 49, 1]),
  majority: () => makeGame(["A", "B", "C"], (s) => (s.length >= 2 ? 1 : 0), "profit", [1, 1, 1]),
  gloves4: () => makeGame(["L1", "L2", "R1", "R2"], (s) => Math.min(s.filter((i) => i < 2).length, s.filter((i) => i >= 2).length), "profit", [1, 1, 1, 1]),
} as const;
export type CoopKey = keyof typeof COOP_GAMES;
export const COOP_KEYS = Object.keys(COOP_GAMES) as CoopKey[];

export interface CoopRow {
  key: CoopKey;
  shapley: number[];
  equal: number[];
  bySize: number[];
  shapleyInCore: boolean;
  equalInCore: boolean;
  bySizeInCore: boolean;
  coreEmpty: boolean;
}

export function coopTable(): CoopRow[] {
  return COOP_KEYS.map((key) => {
    const g = COOP_GAMES[key]();
    const n = g.players.length;
    const total = g.v[(1 << n) - 1];
    const sh = shapley(g);
    const equal = g.players.map(() => total / n);
    const sz = g.size.reduce((a, b) => a + b, 0);
    const bySize = g.size.map((s) => (total * s) / sz);
    return { key, shapley: sh, equal, bySize, shapleyInCore: !coreObjection(g, sh), equalInCore: !coreObjection(g, equal), bySizeInCore: !coreObjection(g, bySize), coreEmpty: coreEmpty(g) };
  });
}
