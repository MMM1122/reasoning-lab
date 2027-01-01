/**
 * Distributed breakout (Yokoo and Hirayama, 1996): the breakout method run by agents, one per variable, that see only
 * their neighbours. Rounds are synchronous. In every round each agent
 *
 * 1. computes its own weighted cost: the total weight of its violated constraints, using its own copy of each weight
 *    (the two ends of a constraint keep separate copies, which can differ);
 * 2. finds the value that lowers that cost most (ties: lowest value) and the improvement it would bring (0 when the
 *    current value is already among the best), and tells its neighbours the improvement;
 * 3. changes value only when its improvement is positive and larger than every neighbour's (equal improvements go to
 *    the lower-numbered agent), so two neighbours never change in the same round;
 * 4. if it violates some constraint while its own improvement and every neighbour's are 0 (a quasi-local minimum),
 *    adds one to its copies of the weights of its violated constraints.
 *
 * Many agents that are not neighbours can change in the same round. The run is solved when no constraint is violated;
 * detecting that takes extra messages in a real distributed system, which this simulation does not count.
 */
import { mulberry32 } from "@/lib/random/rng";
import { breakoutInstance, breakoutSeed, localCsp, randomAssignment, violatedList, type BinaryCsp } from "./breakout";

export interface DbRound {
  round: number;
  /** agents that changed value, with old and new values */
  moves: { v: number; from: number; to: number; improve: number }[];
  /** agents in a quasi-local minimum, which raised their copies */
  raisers: number[];
  violated: number;
}

export interface DbRun {
  start: number[];
  assignments: number[][];
  /** weight copies after every round: index 2c is the copy held by pairs[c][0], 2c + 1 the copy held by pairs[c][1] */
  weights: number[][];
  /** improvements every agent announced in each round (index r − 1 for round r) */
  improves: number[][];
  rounds: DbRound[];
  solvedAt: number | null;
}

export function distributedBreakout(csp: BinaryCsp, maxRounds: number, start: number[]): DbRun {
  const a = start.slice();
  const adj: { u: number; c: number; first: boolean }[][] = Array.from({ length: csp.n }, () => []);
  csp.pairs.forEach(([i, j], c) => {
    adj[i].push({ u: j, c, first: true });
    adj[j].push({ u: i, c, first: false });
  });
  const w = csp.pairs.flatMap(() => [1, 1]);
  const viol = (c: number, first: boolean, x: number, y: number) => (first ? csp.violated(c, x, y) : csp.violated(c, y, x));
  const own = (v: number, x: number) => adj[v].reduce((s, e) => s + (viol(e.c, e.first, x, a[e.u]) ? w[2 * e.c + (e.first ? 0 : 1)] : 0), 0);
  const run: DbRun = { start: a.slice(), assignments: [a.slice()], weights: [w.slice()], improves: [], rounds: [], solvedAt: violatedList(csp, a).length === 0 ? 0 : null };
  for (let round = 1; round <= maxRounds && run.solvedAt === null; round++) {
    const cur = a.map((_, v) => own(v, a[v]));
    const best = a.map((_, v) => {
      let bx = a[v];
      let bc = cur[v];
      for (let x = 0; x < csp.size; x++) {
        if (x === a[v]) continue;
        const c = own(v, x);
        if (c < bc) {
          bc = c;
          bx = x;
        }
      }
      return { x: bx, improve: cur[v] - bc };
    });
    const improve = best.map((b) => b.improve);
    const moves: DbRound["moves"] = [];
    const raisers: number[] = [];
    for (let v = 0; v < csp.n; v++) {
      if (improve[v] > 0 && adj[v].every((e) => improve[v] > improve[e.u] || (improve[v] === improve[e.u] && v < e.u))) moves.push({ v, from: a[v], to: best[v].x, improve: improve[v] });
      else if (cur[v] > 0 && improve[v] === 0 && adj[v].every((e) => improve[e.u] === 0)) raisers.push(v);
    }
    for (const v of raisers) for (const e of adj[v]) if (viol(e.c, e.first, a[v], a[e.u])) w[2 * e.c + (e.first ? 0 : 1)]++;
    for (const m of moves) a[m.v] = m.to;
    const violated = violatedList(csp, a).length;
    run.rounds.push({ round, moves, raisers, violated });
    run.improves.push(improve);
    run.assignments.push(a.slice());
    run.weights.push(w.slice());
    if (violated === 0) run.solvedAt = round;
  }
  return run;
}

export const DB_BUDGET = 1000;
export const DB_PROBLEMS = ["queens8", "queens16", "colour30", "colour60", "colour100"];
/** The same start as the centralised run with the same seed (localCsp draws its start first). */
export const dbStart = (csp: BinaryCsp, s: number) => randomAssignment(csp, mulberry32(breakoutSeed(s)));

export interface DbRow {
  problem: string;
  seeds: number;
  solved: number;
  /** median rounds over solved runs */
  medianRounds: number | null;
  /** mean agents changing per round, over all rounds of all runs */
  moversPerRound: number;
  /** median value changes over solved runs */
  medianChanges: number | null;
  /** share of rounds in which nobody changed value (only weights went up) */
  stillShare: number;
  /** centralised breakout from the same starts with the same budget: solved, median steps, median value changes */
  central: { solved: number; median: number | null; changes: number | null };
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = xs.slice().sort((x, y) => x - y);
  return s[Math.floor((s.length - 1) / 2)];
};

export function dbRows(seeds = 30, budget = DB_BUDGET): DbRow[] {
  return DB_PROBLEMS.map((problem) => {
    const rounds: number[] = [];
    const changes: number[] = [];
    let movers = 0;
    let total = 0;
    let still = 0;
    let solved = 0;
    const cSteps: number[] = [];
    const cChanges: number[] = [];
    for (let s = 0; s < seeds; s++) {
      const csp = breakoutInstance(problem, s);
      const c = localCsp(csp, "breakout", breakoutSeed(s), budget);
      if (c.solvedAt !== null) {
        cSteps.push(c.solvedAt);
        cChanges.push(c.steps.filter((x) => x.move).length);
      }
      const r = distributedBreakout(csp, budget, dbStart(csp, s));
      const ch = r.rounds.reduce((x, y) => x + y.moves.length, 0);
      movers += ch;
      total += r.rounds.length;
      still += r.rounds.filter((x) => x.moves.length === 0).length;
      if (r.solvedAt !== null) {
        solved++;
        rounds.push(r.solvedAt);
        changes.push(ch);
      }
    }
    return { problem, seeds, solved, medianRounds: median(rounds), moversPerRound: Math.round((100 * movers) / Math.max(1, total)) / 100, medianChanges: median(changes), stillShare: Math.round((100 * still) / Math.max(1, total)) / 100, central: { solved: cSteps.length, median: median(cSteps), changes: median(cChanges) } };
  });
}
