/**
 * Counterfactual regret minimization (Zinkevich, Johanson, Bowling and Piccione, NeurIPS 2007) on Kuhn poker
 * (Kuhn, "A simplified two-person poker", 1950), with the clipping and weighting of CFR+ (Tammelin 2014).
 *
 * Kuhn poker: cards J < Q < K, each player antes 1 and gets one card; the third card is unseen. Player 1 passes or
 * bets 1. After a pass, player 2 passes (showdown for 1) or bets 1, and player 1 then folds (loses 1) or calls
 * (showdown for 2). After a bet, player 2 folds (loses 1) or calls (showdown for 2). Every decision has two
 * actions: index 0 = pass / fold, index 1 = bet / call. Every traversal is exact (all six deals), so nothing here
 * is random.
 */

export const CARDS = ["J", "Q", "K"] as const;
export type Card = 0 | 1 | 2;
/** the four decision histories (p = pass / fold, b = bet / call) */
export const HISTORIES = ["", "p", "b", "pb"] as const;
export type History = (typeof HISTORIES)[number];
const TERMINAL = new Set(["pp", "pbp", "pbb", "bp", "bb"]);
export const DEALS: [Card, Card][] = [
  [0, 1],
  [0, 2],
  [1, 0],
  [1, 2],
  [2, 0],
  [2, 1],
];

/** the player to act after a history: 0 (player 1) after an even number of moves, 1 (player 2) after an odd one */
export const actor = (h: string) => h.length % 2;

/** the twelve information sets: the actor's card and the history, e.g. "Kpb" */
export const INFOSETS: string[] = HISTORIES.flatMap((h) => CARDS.map((c) => c + h));
export const infosetKey = (card: Card, h: string) => CARDS[card] + h;

/** player 1's winnings at a terminal history */
export function payoff(h: string, c1: Card, c2: Card): number {
  const win = c1 > c2 ? 1 : -1;
  if (h === "pp") return win;
  if (h === "pbp") return -1;
  if (h === "bp") return 1;
  return 2 * win; // pbb, bb
}

export type Strategy = Record<string, [number, number]>;

export const uniformStrategy = (): Strategy => Object.fromEntries(INFOSETS.map((k) => [k, [0.5, 0.5]]));

/** Regret matching: play each action in proportion to its positive regret; evenly when none is positive. */
export function matchRegrets(r: readonly number[]): number[] {
  const pos = r.map((x) => Math.max(0, x));
  const s = pos[0] + pos[1];
  return s > 0 ? pos.map((x) => x / s) : [0.5, 0.5];
}

/**
 * One regret update at one information set, as CFR does it: play the regret-matching strategy, compare each
 * action's counterfactual value with the strategy's, add the difference to the action's regret (clipped at 0 for
 * CFR+), and return the new regrets and the strategy they give next.
 */
export function infosetStep(regret: readonly number[], values: readonly number[], plus = false) {
  const strategy = matchRegrets(regret);
  const value = strategy[0] * values[0] + strategy[1] * values[1];
  const next = regret.map((r, a) => {
    const x = r + values[a] - value;
    return plus ? Math.max(0, x) : x;
  });
  return { strategy, value, regret: next, nextStrategy: matchRegrets(next) };
}

/** player 1's expected winnings per hand when both play the given behaviour strategies */
export function expectedValue(s1: Strategy, s2: Strategy): number {
  const walk = (h: string, c1: Card, c2: Card): number => {
    if (TERMINAL.has(h)) return payoff(h, c1, c2);
    const p = actor(h);
    const s = (p === 0 ? s1 : s2)[infosetKey(p === 0 ? c1 : c2, h)];
    return s[0] * walk(h + "p", c1, c2) + s[1] * walk(h + "b", c1, c2);
  };
  return DEALS.reduce((a, [c1, c2]) => a + walk("", c1, c2), 0) / DEALS.length;
}

/** a player's information sets, in a fixed order */
export const playerInfosets = (p: 0 | 1) => INFOSETS.filter((k) => actor(k.slice(1)) === p);

/** all 64 pure strategies of a player (each of its six information sets picks one action) */
export function pureStrategies(p: 0 | 1): Strategy[] {
  const keys = playerInfosets(p);
  const out: Strategy[] = [];
  for (let m = 0; m < 1 << keys.length; m++) out.push(Object.fromEntries(keys.map((k, i) => [k, (m >> i) & 1 ? [0, 1] : [1, 0]])) as Strategy);
  return out;
}
const PURE: [Strategy[], Strategy[]] = [pureStrategies(0), pureStrategies(1)];

/** What a best response earns against each side (exact, by trying all 64 pure strategies), and their mean. */
export function exploitability(s: Strategy): { br1: number; br2: number; value: number } {
  const br1 = Math.max(...PURE[0].map((x) => expectedValue(x, s)));
  const br2 = Math.max(...PURE[1].map((x) => -expectedValue(s, x)));
  return { br1, br2, value: (br1 + br2) / 2 };
}

export type CfrAlgo = "cfr" | "rmplus" | "cfrplus";
export const CFR_ALGOS: CfrAlgo[] = ["cfr", "rmplus", "cfrplus"];

export interface CfrSnapshot {
  t: number;
  /** the strategy played in iteration t + 1 (from the regrets after t iterations) */
  current: Strategy;
  /** the reach-weighted average of the strategies played in iterations 1..t */
  average: Strategy;
  regret: Record<string, [number, number]>;
  currentExpl: number;
  averageExpl: number;
}

export const CFR_CHECKPOINTS = [1, 2, 3, 5, 10, 20, 30, 50, 100, 200, 300, 500, 1000, 2000, 3000, 5000, 10000];
export const CFR_ITERATIONS = 10000;

/**
 * Run CFR for `iterations` iterations and take a snapshot at each checkpoint.
 * cfr: both players update from the same strategies (simultaneous), regrets unclipped, average weighted by reach.
 * rmplus: the same, but each regret is clipped at 0 after every update (regret matching+).
 * cfrplus: clipping, player 1 then player 2 updates (alternating, so player 2 sees player 1's new strategy), and
 * iteration t's strategy weighted by t in the average.
 */
export function cfr(algo: CfrAlgo, iterations = CFR_ITERATIONS, checkpoints = CFR_CHECKPOINTS): CfrSnapshot[] {
  const regret: Record<string, [number, number]> = Object.fromEntries(INFOSETS.map((k) => [k, [0, 0]]));
  const stratSum: Record<string, [number, number]> = Object.fromEntries(INFOSETS.map((k) => [k, [0, 0]]));
  const plus = algo !== "cfr";
  const current = (): Strategy => Object.fromEntries(INFOSETS.map((k) => [k, matchRegrets(regret[k]) as [number, number]]));
  const average = (): Strategy =>
    Object.fromEntries(
      INFOSETS.map((k) => {
        const [a, b] = stratSum[k];
        return [k, a + b > 0 ? [a / (a + b), b / (a + b)] : [0.5, 0.5]];
      }),
    );
  // one traversal: values from player 1's view; regret and strategy-sum changes for the players in `upd`
  const traverse = (sigma: Strategy, upd: boolean[], w: number, dR: Record<string, [number, number]>) => {
    const walk = (h: string, c: [Card, Card], r: [number, number]): number => {
      if (TERMINAL.has(h)) return payoff(h, c[0], c[1]);
      const p = actor(h);
      const key = infosetKey(c[p], h);
      const s = sigma[key];
      const v = [0, 1].map((a) => walk(h + (a ? "b" : "p"), c, (p === 0 ? [r[0] * s[a], r[1]] : [r[0], r[1] * s[a]]) as [number, number]));
      const node = s[0] * v[0] + s[1] * v[1];
      if (upd[p]) {
        const sign = p === 0 ? 1 : -1;
        const opp = r[1 - p] / DEALS.length;
        for (const a of [0, 1]) {
          dR[key][a] += opp * sign * (v[a] - node);
          stratSum[key][a] += w * r[p] * s[a];
        }
      }
      return node;
    };
    for (const d of DEALS) walk("", d, [1, 1]);
  };
  const apply = (dR: Record<string, [number, number]>) => {
    for (const k of INFOSETS)
      for (const a of [0, 1]) {
        regret[k][a] += dR[k][a];
        if (plus) regret[k][a] = Math.max(0, regret[k][a]);
      }
  };
  const zero = () => Object.fromEntries(INFOSETS.map((k) => [k, [0, 0]])) as Record<string, [number, number]>;
  const out: CfrSnapshot[] = [];
  const want = new Set(checkpoints);
  for (let t = 1; t <= iterations; t++) {
    const w = algo === "cfrplus" ? t : 1;
    if (algo === "cfrplus") {
      for (const p of [0, 1]) {
        const dR = zero();
        traverse(current(), [p === 0, p === 1], w, dR);
        apply(dR);
      }
    } else {
      const dR = zero();
      traverse(current(), [true, true], w, dR);
      apply(dR);
    }
    if (want.has(t)) {
      const cur = current();
      const avg = average();
      out.push({ t, current: cur, average: avg, regret: Object.fromEntries(INFOSETS.map((k) => [k, [regret[k][0], regret[k][1]]])), currentExpl: exploitability(cur).value, averageExpl: exploitability(avg).value });
    }
  }
  return out;
}

/** Kuhn's equilibria for player 1 (one for each α in [0, 1/3]) and player 2's unique equilibrium strategy, as P(bet / call). */
export function kuhnEquilibrium(alpha: number): Strategy {
  const s: Record<string, number> = {
    J: alpha,
    Q: 0,
    K: 3 * alpha,
    Jpb: 0,
    Qpb: alpha + 1 / 3,
    Kpb: 1,
    Jp: 1 / 3,
    Qp: 0,
    Kp: 1,
    Jb: 0,
    Qb: 1 / 3,
    Kb: 1,
  };
  return Object.fromEntries(INFOSETS.map((k) => [k, [1 - s[k], s[k]]]));
}

export const KUHN_VALUE = -1 / 18;

export interface CfrRow {
  algo: CfrAlgo;
  kind: "average" | "current";
  /** exploitability (mean best-response gain, chips per hand) after each of CFR_TABLE_T iterations */
  expl: number[];
  /** player 1's value when the profile plays itself at the last iteration */
  value: number;
}

export const CFR_TABLE_T = [10, 100, 1000, 10000];

const r6 = (x: number) => Math.round(x * 1e6) / 1e6;

export function cfrRows(): CfrRow[] {
  const rows: CfrRow[] = [];
  for (const algo of CFR_ALGOS) {
    const snaps = cfr(algo, CFR_ITERATIONS, CFR_TABLE_T);
    for (const kind of ["average", "current"] as const) {
      const last = snaps[snaps.length - 1];
      const s = kind === "average" ? last.average : last.current;
      rows.push({ algo, kind, expl: snaps.map((x) => r6(kind === "average" ? x.averageExpl : x.currentExpl)), value: r6(expectedValue(s, s)) });
    }
  }
  return rows;
}
