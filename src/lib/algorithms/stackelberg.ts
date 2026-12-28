import { CHICKEN } from "./correlated";
import { GAMES, mixedNash, type NormalFormGame } from "./games";

/**
 * Stackelberg commitment in a game where the leader (row player) has two actions. The leader announces a mixed
 * strategy, playing its first action with probability p, and the follower (column player) sees it and best-responds.
 * Ties among the follower's best responses are broken in the leader's favour (the strong Stackelberg convention).
 * Between the values of p where two follower actions give the follower equal payoff, the best response is fixed and
 * the leader's payoff is linear in p, so the optimal commitment is at 0, at 1, or at one of those breakpoints:
 * checking them all is exact (it is the one-LP-per-follower-action method, solved by hand for a one-dimensional simplex).
 */

const EPS = 1e-9;
const lv = (g: NormalFormGame, p: number, j: number) => p * g.payoffs[0][j][0] + (1 - p) * g.payoffs[1][j][0];
const fv = (g: NormalFormGame, p: number, j: number) => p * g.payoffs[0][j][1] + (1 - p) * g.payoffs[1][j][1];

/** follower best responses to commitment p */
export function followerBest(g: NormalFormGame, p: number): number[] {
  const vals = g.colActions.map((_, j) => fv(g, p, j));
  const top = Math.max(...vals);
  return vals.flatMap((v, j) => (v >= top - EPS ? [j] : []));
}

/** the follower's response under the strong convention, and the leader's payoff */
export function respond(g: NormalFormGame, p: number): { response: number; leader: number; follower: number } {
  const best = followerBest(g, p);
  const response = best.reduce((a, b) => (lv(g, p, b) > lv(g, p, a) + EPS ? b : a));
  return { response, leader: lv(g, p, response), follower: fv(g, p, response) };
}

/** values of p in [0, 1] where two follower actions tie, plus the endpoints, sorted */
export function breakpoints(g: NormalFormGame): number[] {
  const ps = new Set([0, 1]);
  const n = g.colActions.length;
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++) {
      // fv(a) − fv(b) = p (A0 − A1) + A1 with A0, A1 the differences at the leader's two actions
      const d0 = g.payoffs[0][a][1] - g.payoffs[0][b][1];
      const d1 = g.payoffs[1][a][1] - g.payoffs[1][b][1];
      if (Math.abs(d0 - d1) < EPS) continue;
      const p = d1 / (d1 - d0);
      if (p > EPS && p < 1 - EPS) ps.add(Math.round(p * 1e12) / 1e12);
    }
  return [...ps].sort((x, y) => x - y);
}

export interface Commitment {
  p: number;
  response: number;
  leader: number;
  follower: number;
}

export function optimalCommitment(g: NormalFormGame): Commitment {
  let best: Commitment | null = null;
  for (const p of breakpoints(g)) {
    const r = respond(g, p);
    if (!best || r.leader > best.leader + EPS) best = { p, ...r };
  }
  return best!;
}

/** the best the leader can do committing to a pure action */
export function pureCommitment(g: NormalFormGame): Commitment {
  const a = { p: 1, ...respond(g, 1) },
    b = { p: 0, ...respond(g, 0) };
  return b.leader > a.leader + EPS ? b : a;
}

/** the leader's payoff in its best Nash equilibrium (support enumeration) */
export const bestNashLeader = (g: NormalFormGame) => Math.max(...mixedNash(g).map((e) => e.rowValue));

/** leader payoff along p, with the breakpoints inserted so the jumps are drawn where they happen */
export function commitmentCurve(g: NormalFormGame, steps = 100): { p: number; leader: number; response: number }[] {
  const ps = new Set<number>();
  for (let k = 0; k <= steps; k++) ps.add(k / steps);
  for (const b of breakpoints(g)) ps.add(b);
  return [...ps].sort((x, y) => x - y).map((p) => ({ p, ...respond(g, p) }));
}

export const COMMIT_GAME: NormalFormGame = {
  name: "Commitment",
  rowActions: ["Up", "Down"],
  colActions: ["Left", "Right"],
  payoffs: [
    [
      [1, 1],
      [3, 0],
    ],
    [
      [0, 0],
      [2, 1],
    ],
  ],
};

/** a defender covers one of two targets (worth 2 and 1); an attacker who hits a covered target pays 1 */
export const SECURITY_GAME: NormalFormGame = {
  name: "Security",
  rowActions: ["Guard T1", "Guard T2"],
  colActions: ["Attack T1", "Attack T2"],
  payoffs: [
    [
      [0, -1],
      [-1, 1],
    ],
    [
      [-2, 2],
      [0, -1],
    ],
  ],
};

export const STACKELBERG_GAMES: { id: string; game: NormalFormGame }[] = [
  { id: "commit", game: COMMIT_GAME },
  { id: "security", game: SECURITY_GAME },
  { id: "chicken", game: CHICKEN },
  { id: "prisoners", game: GAMES.prisoners },
  { id: "pennies", game: GAMES.pennies },
];

export interface StackelbergRow {
  id: string;
  nash: number;
  pure: Commitment;
  mixed: Commitment;
}

export const stackelbergTable = (): StackelbergRow[] => STACKELBERG_GAMES.map(({ id, game }) => ({ id, nash: bestNashLeader(game), pure: pureCommitment(game), mixed: optimalCommitment(game) }));
