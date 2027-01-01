/**
 * Monitoring an anytime algorithm (after Hansen and Zilberstein, "Monitoring and control of anytime algorithms: A
 * dynamic programming approach", Artificial Intelligence 126, 2001).
 *
 * The anytime algorithm: random-restart 2-opt on a tour of MON_CITIES random cities in the unit square. Each time
 * step runs one restart (a random tour improved by first-improvement 2-opt until no move shortens it) and keeps the
 * shortest tour so far, so the current length L_t can only fall. Stopping after t steps earns −(L_t + c·t).
 *
 * A conditional performance profile is learned from training runs: how an observed state moves from one step to the
 * next, and how much the length falls on the way. Stopping rules, tried on separate test runs:
 *  - fixed: stop after the t that minimises the training mean of L_t + c·t, whatever happens;
 *  - monitored: after each step, look at the state and stop unless the expected further fall in length is worth more
 *    than the steps it costs, computed by dynamic programming backwards from the last step over (step, state).
 *    Two states are tried: the current length in bins of MON_BIN (the quality itself, as in Hansen and Zilberstein),
 *    and, our own choice, how many restarts have found the current best tour (capped at MON_REP_CAP).
 * The hindsight oracle stops at the best step of each run; nobody can do that, it is the ceiling.
 * The profile treats the state as everything that matters (a Markov assumption); runs are not exactly Markov in it.
 */
import { mulberry32, type RNG } from "@/lib/random/rng";

export const MON_SEED = 150000;
export const MON_CITIES = 20;
export const MON_STEPS = 60;
export const MON_CHUNK = 200;
export const MON_BIN = 0.25;
export const MON_LO = 2.5;
export const MON_BINS = 32;
export const MON_TRAIN = 500;
export const MON_TEST = 1000;

export type Pt = [number, number];

export function monCities(s: number): Pt[] {
  const rng = mulberry32(MON_SEED + s);
  return Array.from({ length: MON_CITIES }, () => [rng(), rng()] as Pt);
}

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function tourLength(pts: Pt[], tour: number[]): number {
  let L = 0;
  for (let i = 0; i < tour.length; i++) L += dist(pts[tour[i]], pts[tour[(i + 1) % tour.length]]);
  return L;
}

/** first-improvement 2-opt from a tour; returns the local optimum and the number of moves tried */
export function twoOpt(pts: Pt[], start: number[]): { tour: number[]; tried: number } {
  const t = start.slice();
  const n = t.length;
  let tried = 0;
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 0; i < n - 1 && !improved; i++)
      for (let j = i + 2; j < n && !improved; j++) {
        if (i === 0 && j === n - 1) continue;
        tried++;
        const a = pts[t[i]];
        const b = pts[t[i + 1]];
        const c = pts[t[j]];
        const d = pts[t[(j + 1) % n]];
        if (dist(a, c) + dist(b, d) < dist(a, b) + dist(c, d) - 1e-12) {
          // reverse t[i+1..j]
          for (let x = i + 1, y = j; x < y; x++, y--) [t[x], t[y]] = [t[y], t[x]];
          improved = true;
        }
      }
  }
  return { tour: t, tried };
}

/** first-improvement 2-opt that reports the tour length after every improving move, with the moves tried so far */
export function twoOptTrace(pts: Pt[], start: number[], onImprove: (tried: number, length: number, tour: number[]) => void, triedBefore: number, limit: number): number {
  const t = start.slice();
  const n = t.length;
  let tried = triedBefore;
  let L = tourLength(pts, t);
  let improved = true;
  while (improved && tried < limit) {
    improved = false;
    for (let i = 0; i < n - 1 && !improved && tried < limit; i++)
      for (let j = i + 2; j < n && !improved && tried < limit; j++) {
        if (i === 0 && j === n - 1) continue;
        tried++;
        const a = pts[t[i]];
        const b = pts[t[i + 1]];
        const c = pts[t[j]];
        const d = pts[t[(j + 1) % n]];
        const delta = dist(a, c) + dist(b, d) - dist(a, b) - dist(c, d);
        if (delta < -1e-12) {
          for (let x = i + 1, y = j; x < y; x++, y--) [t[x], t[y]] = [t[y], t[x]];
          L += delta;
          improved = true;
          onImprove(tried, L, t);
        }
      }
  }
  return improved ? tried : tried;
}

function randomTour(rng: RNG, n: number): number[] {
  const t = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [t[i], t[j]] = [t[j], t[i]];
  }
  return t;
}

export interface MonRun {
  pts: Pt[];
  /** best[t − 1] = the shortest tour length seen after t steps of MON_CHUNK tried 2-opt moves; tours[t − 1] = that tour;
   * restarts[t − 1] = restarts begun by then */
  best: number[];
  tours: number[][];
  restarts: number[];
}

export function monRun(s: number, steps = MON_STEPS): MonRun {
  const pts = monCities(s);
  const rng = mulberry32(MON_SEED + 500000 + s);
  const limit = steps * MON_CHUNK;
  const events: { tried: number; length: number; tour: number[]; restart: boolean }[] = [];
  let tried = 0;
  while (tried < limit) {
    const start = randomTour(rng, MON_CITIES);
    events.push({ tried, length: tourLength(pts, start), tour: start, restart: true });
    const before = tried;
    tried = twoOptTrace(pts, start, (k, L, tour) => events.push({ tried: k, length: L, tour: tour.slice(), restart: false }), tried, limit);
    if (tried === before) break;
  }
  const best: number[] = [];
  const tours: number[][] = [];
  const restarts: number[] = [];
  let e = 0;
  let bestL = Infinity;
  let bestT: number[] = [];
  let r = 0;
  for (let t = 1; t <= steps; t++) {
    while (e < events.length && events[e].tried <= t * MON_CHUNK) {
      if (events[e].restart) r++;
      if (events[e].length < bestL - 1e-12) {
        bestL = events[e].length;
        bestT = events[e].tour;
      }
      e++;
    }
    best.push(bestL);
    tours.push(bestT);
    restarts.push(r);
  }
  return { pts, best, tours, restarts };
}

export const MON_REP_CAP = 5;
export type RunData = { best: number[]; mst: number };
export const binOf = (L: number) => Math.max(0, Math.min(MON_BINS - 1, Math.floor((L - MON_LO) / MON_BIN)));

export type MonState = "length" | "ratio" | "both";
export const MON_STATES: MonState[] = ["length", "ratio", "both"];
export const MON_RATIO_LO = 1;
export const MON_RATIO_BIN = 0.1;
export const MON_RATIO_BINS = 24;
export const stateCount = (k: MonState) => (k === "length" ? MON_BINS : k === "ratio" ? MON_RATIO_BINS : MON_RATIO_BINS * MON_REP_CAP);

/** length of a minimum spanning tree of the cities (Prim): every tour is longer, so L / mst is observable */
export function mstLength(pts: Pt[]): number {
  const n = pts.length;
  const inTree = Array(n).fill(false);
  const d = Array(n).fill(Infinity);
  d[0] = 0;
  let total = 0;
  for (let k = 0; k < n; k++) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!inTree[i] && (u === -1 || d[i] < d[u])) u = i;
    inTree[u] = true;
    total += d[u];
    for (let i = 0; i < n; i++) if (!inTree[i]) d[i] = Math.min(d[i], dist(pts[u], pts[i]));
  }
  return total;
}
export const ratioBin = (L: number, mst: number) => Math.max(0, Math.min(MON_RATIO_BINS - 1, Math.floor((L / mst - MON_RATIO_LO) / MON_RATIO_BIN)));

/** steps since the best length last fell (0 = it fell on this step), capped at MON_REP_CAP − 1 */
export function stalledAt(r: RunData, t: number): number {
  let k = 0;
  while (k < MON_REP_CAP - 1 && t - k - 1 >= 0 && r.best[t - k - 1] === r.best[t]) k++;
  return k;
}

export const stateAt = (k: MonState, r: RunData, t: number) =>
  k === "length" ? binOf(r.best[t]) : k === "ratio" ? ratioBin(r.best[t], r.mst) : ratioBin(r.best[t], r.mst) * MON_REP_CAP + stalledAt(r, t);

export interface Profile {
  kind: MonState;
  /** counts[t][s][s'] and summed falls in length for the move from step t + 1 to t + 2 (t from 0) */
  counts: number[][][];
  drop: number[][][];
  /** mean of L after each step over the training runs */
  mean: number[];
}

export function learnProfile(runs: RunData[], kind: MonState = "length"): Profile {
  const T = runs[0].best.length;
  const S = stateCount(kind);
  const grid = () => Array.from({ length: T - 1 }, () => Array.from({ length: S }, () => Array(S).fill(0)));
  const counts = grid();
  const drop = grid();
  const mean = Array(T).fill(0);
  for (const r of runs) {
    for (let t = 0; t < T; t++) mean[t] += r.best[t] / runs.length;
    for (let t = 0; t < T - 1; t++) {
      const a = stateAt(kind, r, t);
      const b = stateAt(kind, r, t + 1);
      counts[t][a][b]++;
      drop[t][a][b] += r.best[t] - r.best[t + 1];
    }
  }
  return { kind, counts, drop, mean };
}

export interface Policy {
  kind: MonState;
  /** stop[t][s]: stop after step t + 1 in state s */
  stop: boolean[][];
  /** gain[t][s] = expected fall in length minus the cost of further steps, from (t + 1, s) under the policy (≥ 0) */
  gain: number[][];
  fixed: number;
}

export const MON_MIN_COUNT = 10;

/** stopping policies from a profile and a cost per step; where the training runs reached a (step, state) pair fewer
 * than MON_MIN_COUNT times, the policy follows the fixed schedule there */
export function monPolicy(p: Profile, c: number): Policy {
  const T = p.mean.length;
  const S = p.counts[0][0].length;
  let fixed = 1;
  for (let t = 1; t <= T; t++) if (p.mean[t - 1] + c * t < p.mean[fixed - 1] + c * fixed - 1e-12) fixed = t;
  const gain = Array.from({ length: T }, () => Array(S).fill(0));
  const stop = Array.from({ length: T }, () => Array(S).fill(true));
  for (let t = T - 2; t >= 0; t--)
    for (let s = 0; s < S; s++) {
      const row = p.counts[t][s];
      const n = row.reduce((x, y) => x + y, 0);
      let go = -c;
      for (let s2 = 0; s2 < S; s2++) if (row[s2]) go += (row[s2] / n) * (p.drop[t][s][s2] / row[s2] + gain[t + 1][s2]);
      if (n < MON_MIN_COUNT) {
        stop[t][s] = t + 1 >= fixed;
        gain[t][s] = n > 0 ? Math.max(0, go) : 0;
      } else {
        stop[t][s] = go <= 0;
        gain[t][s] = Math.max(0, go);
      }
    }
  return { kind: p.kind, stop, gain, fixed };
}

export const monitoredStop = (pol: Policy, r: RunData) => {
  for (let t = 1; t <= r.best.length; t++) if (pol.stop[t - 1][stateAt(pol.kind, r, t - 1)]) return t;
  return r.best.length;
};

export const oracleStop = (best: number[], c: number) => {
  let s = 1;
  for (let t = 1; t <= best.length; t++) if (best[t - 1] + c * t < best[s - 1] + c * s - 1e-12) s = t;
  return s;
};

export const MON_COSTS = [0.001, 0.003, 0.01, 0.03];
export type MonRule = "fixed" | MonState | "oracle";
export const MON_RULES: MonRule[] = ["fixed", ...MON_STATES, "oracle"];

export interface MonRow {
  cost: number;
  rule: MonRule;
  /** means over the test runs of L + c·t (lower is better), of L, and of the stop time */
  total: number;
  length: number;
  steps: number;
  /** share of test runs on which this rule does at least as well as stopping at the fixed time */
  atLeastFixed: number;
}

const r4 = (x: number) => Math.round(x * 10000) / 10000;

type Runs = RunData[];
const strip = (r: MonRun): RunData => ({ best: r.best, mst: mstLength(r.pts) });
const cache = new Map<string, Runs>();
function runsFrom(from: number, count: number): Runs {
  const key = `${from}:${count}`;
  if (!cache.has(key)) cache.set(key, Array.from({ length: count }, (_, s) => strip(monRun(from + s))));
  return cache.get(key)!;
}
export const monTraining = () => runsFrom(0, MON_TRAIN);
/** test runs: "tuned" = the runs the bins and minimum count were chosen on; "fresh" = later seeds, looked at once */
export const MON_FRESH_FROM = MON_TRAIN + MON_TEST;
export function monData(set: "tuned" | "fresh" = "tuned") {
  return { train: monTraining(), test: set === "tuned" ? runsFrom(MON_TRAIN, MON_TEST) : runsFrom(MON_FRESH_FROM, MON_TEST) };
}

export function monStops(c: number, d = monData()): Record<MonRule, number[]> & { policies: Record<MonState, Policy> } {
  const policies = Object.fromEntries(MON_STATES.map((k) => [k, monPolicy(learnProfile(d.train, k), c)])) as Record<MonState, Policy>;
  const out = { policies, fixed: d.test.map(() => policies.length.fixed), oracle: d.test.map((r) => oracleStop(r.best, c)) } as Record<MonRule, number[]> & { policies: Record<MonState, Policy> };
  for (const k of MON_STATES) out[k] = d.test.map((r) => monitoredStop(policies[k], r));
  return out;
}

export function monRows(set: "tuned" | "fresh" = "tuned"): MonRow[] {
  const d = monData(set);
  const rows: MonRow[] = [];
  for (const c of MON_COSTS) {
    const stops = monStops(c, d);
    const tot = (r: MonRule, i: number) => d.test[i].best[stops[r][i] - 1] + c * stops[r][i];
    for (const rule of MON_RULES) {
      let total = 0;
      let length = 0;
      let steps = 0;
      let ok = 0;
      d.test.forEach((r, i) => {
        total += tot(rule, i);
        length += r.best[stops[rule][i] - 1];
        steps += stops[rule][i];
        if (tot(rule, i) <= tot("fixed", i) + 1e-12) ok++;
      });
      rows.push({ cost: c, rule, total: r4(total / d.test.length), length: r4(length / d.test.length), steps: Math.round((steps / d.test.length) * 100) / 100, atLeastFixed: Math.round((ok / d.test.length) * 1000) / 1000 });
    }
  }
  return rows;
}
