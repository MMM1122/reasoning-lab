/**
 * Real-time dynamic programming (RTDP; Barto, Bradtke and Singh, 1995) on the MDP gridworld.
 * A trial starts at the start state and follows the greedy policy for the current values. Each state the trial
 * visits gets one full Bellman backup just before the agent acts there; the next state is sampled from the model.
 * States the greedy trials never reach are never backed up at all.
 */
import { mulberry32 } from "@/lib/random/rng";
import { ACTIONS, isState, parseGrid, qValue, transitions as transitionsOf, valueIteration, zeros, MDP_PRESETS, type Action, type GridMDP, type Values } from "./mdp";

export type RtdpKey = "classic" | "riskyShortcut" | "room";
export type RtdpInit = "distance" | "loose";
export const RTDP_KEYS: RtdpKey[] = ["classic", "riskyShortcut", "room"];
export const RTDP_INITS: RtdpInit[] = ["distance", "loose"];
export const RTDP_TRIALS = 100;
export const RTDP_STEP_CAP = 200;
export const RTDP_SEEDS = 20;
export const RTDP_TOL = 0.01;

const ROOM = {
  layout: ["............", "............", "............", "............", "....#.......", "...G#.......", "....#.......", "............"],
  rewards: { G: 1 },
  gamma: 0.95,
  pIntended: 0.8,
  stepReward: -0.04,
  start: [7, 0] as [number, number],
};

export interface RtdpGrid {
  m: GridMDP;
  start: [number, number];
}

export function rtdpGrid(key: RtdpKey): RtdpGrid {
  const p = key === "room" ? ROOM : MDP_PRESETS[key];
  return { m: parseGrid(p.layout, p.rewards, { gamma: p.gamma, pIntended: p.pIntended, stepReward: p.stepReward }), start: p.start };
}

/** Non-terminal, non-wall cells: the states a backup can change. */
export function rtdpStates(m: GridMDP): [number, number][] {
  const out: [number, number][] = [];
  for (let r = 0; r < m.rows; r++) for (let c = 0; c < m.cols; c++) if (!m.cells[r][c].wall && !m.cells[r][c].terminal) out.push([r, c]);
  return out;
}

/** Fewest moves from (r, c) to each cell, ignoring slips (moves into walls or off the grid stay put). */
function movesFrom(m: GridMDP, r0: number, c0: number): number[][] {
  const d = m.cells.map((row) => row.map(() => Infinity));
  d[r0][c0] = 0;
  const q: [number, number][] = [[r0, c0]];
  while (q.length) {
    const [r, c] = q.shift()!;
    if (m.cells[r][c].terminal && (r !== r0 || c !== c0)) continue;
    for (const [dr, dc] of [
      [-1, 0],
      [0, 1],
      [1, 0],
      [0, -1],
    ]) {
      const nr = r + dr,
        nc = c + dc;
      if (isState(m, nr, nc) && d[nr][nc] === Infinity) {
        d[nr][nc] = d[r][c] + 1;
        q.push([nr, nc]);
      }
    }
  }
  return d;
}

/**
 * An upper bound on V*(s). Every transition earns the step reward c (≤ 0 here) plus the reward of the cell entered,
 * and only terminal cells carry rewards in these grids. Ending at terminal T needs at least d(s, T) moves, so a
 * trajectory that ends there earns at most c(1 − γ^d)/(1 − γ) + γ^(d−1) R_T; one that never ends earns c/(1 − γ).
 * "loose" ignores distance: the best transition reward, every step, forever.
 */
export function rtdpInitValues(m: GridMDP, init: RtdpInit): Values {
  const V = zeros(m);
  const terms: [number, number, number][] = [];
  let bestR = -Infinity;
  for (let r = 0; r < m.rows; r++)
    for (let c = 0; c < m.cols; c++) {
      const cell = m.cells[r][c];
      if (cell.terminal) terms.push([r, c, cell.reward]);
      if (!cell.wall) bestR = Math.max(bestR, m.stepReward + cell.reward);
    }
  const g = m.gamma,
    cst = m.stepReward;
  const loose = Math.max(bestR, 0) / (1 - g);
  for (const [r, c] of rtdpStates(m)) {
    if (init === "loose") {
      V[r][c] = loose;
      continue;
    }
    const d = movesFrom(m, r, c);
    let best = cst / (1 - g);
    for (const [tr, tc, R] of terms) {
      const k = d[tr][tc];
      if (k === Infinity) continue;
      let gk = 1;
      for (let i = 0; i < k - 1; i++) gk *= g;
      best = Math.max(best, (cst * (1 - gk * g)) / (1 - g) + gk * R);
    }
    V[r][c] = best;
  }
  return V;
}

/** One Bellman backup: the best action and its value; ties go to the first action in N, E, S, W order. */
export function rtdpBackup(m: GridMDP, V: Values, r: number, c: number): { action: Action; value: number; q: number[] } {
  const q = ACTIONS.map((a) => qValue(m, V, r, c, a));
  let bi = 0;
  for (let i = 1; i < 4; i++) if (q[i] > q[bi] + 1e-12) bi = i;
  return { action: ACTIONS[bi], value: q[bi], q };
}

export interface RtdpTrial {
  /** cells visited, in order, ending at a terminal or at the step cap */
  path: [number, number][];
  /** values after the trial */
  V: Values;
  /** backups of each cell so far (cumulative) */
  visits: number[][];
  /** total backups so far */
  backups: number;
  /** V(start) after the trial */
  startValue: number;
}

export interface RtdpRun {
  trials: RtdpTrial[];
  /** V(start) after every backup, starting with the initial value */
  startTrace: number[];
  /** the cell (r · cols + c) each backup updated, in order */
  cells: number[];
}

/** Run RTDP for a number of trials with the given seed. */
export function rtdp(g: RtdpGrid, init: RtdpInit, seed: number, trials = RTDP_TRIALS, keepTrials = true): RtdpRun {
  const { m, start } = g;
  const rng = mulberry32(seed);
  const V = rtdpInitValues(m, init);
  const visits = m.cells.map((row) => row.map(() => 0));
  const out: RtdpTrial[] = [];
  const startTrace = [V[start[0]][start[1]]];
  const cells: number[] = [];
  let backups = 0;
  for (let t = 0; t < trials; t++) {
    let [r, c] = start;
    const path: [number, number][] = [[r, c]];
    for (let step = 0; step < RTDP_STEP_CAP && !m.cells[r][c].terminal; step++) {
      const b = rtdpBackup(m, V, r, c);
      V[r][c] = b.value;
      visits[r][c]++;
      backups++;
      cells.push(r * m.cols + c);
      startTrace.push(V[start[0]][start[1]]);
      const u = rng();
      const outs = transitionsOf(m, r, c, b.action);
      let acc = 0,
        next = outs[outs.length - 1];
      for (const o of outs) {
        acc += o.p;
        if (u < acc) {
          next = o;
          break;
        }
      }
      r = next.r;
      c = next.c;
      path.push([r, c]);
    }
    if (keepTrials) out.push({ path, V: V.map((row) => [...row]), visits: visits.map((row) => [...row]), backups, startValue: V[start[0]][start[1]] });
  }
  return { trials: out, startTrace, cells };
}

/** V* to 1e-12 by value iteration. */
export function rtdpOptimal(m: GridMDP): Values {
  const its = valueIteration(m, 1e-12, 5000);
  return its[its.length - 1].V;
}

/** First index from which every later value of the trace stays within tol of target; null if the last one is not within. */
export function settledIndex(trace: number[], target: number, tol = RTDP_TOL): number | null {
  if (Math.abs(trace[trace.length - 1] - target) > tol) return null;
  let i = trace.length - 1;
  while (i > 0 && Math.abs(trace[i - 1] - target) <= tol) i--;
  return i;
}

/** Synchronous value iteration from given values, recording V(start) after each sweep. */
export function viStartTrace(m: GridMDP, start: [number, number], V0: Values, sweeps: number): number[] {
  let V = V0.map((row) => [...row]);
  const out = [V[start[0]][start[1]]];
  const states = rtdpStates(m);
  for (let k = 0; k < sweeps; k++) {
    const nv = V.map((row) => [...row]);
    for (const [r, c] of states) nv[r][c] = Math.max(...ACTIONS.map((a) => qValue(m, V, r, c, a)));
    V = nv;
    out.push(V[start[0]][start[1]]);
  }
  return out;
}

export interface RtdpRow {
  key: RtdpKey;
  init: RtdpInit;
  states: number;
  /** state backups for synchronous value iteration from zero to settle V(start) within tol */
  viZero: number;
  /** same, starting from the bound */
  viBound: number;
  /** RTDP backups to settle V(start), per seed (null if not within tol after RTDP_TRIALS trials) */
  rtdp: (number | null)[];
  /** states never backed up after RTDP_TRIALS trials, per seed */
  never: number[];
}

export function rtdpRow(key: RtdpKey, init: RtdpInit): RtdpRow {
  const g = rtdpGrid(key);
  const { m, start } = g;
  const states = rtdpStates(m);
  const vStar = rtdpOptimal(m)[start[0]][start[1]];
  const sweeps = (tr: number[]) => settledIndex(tr, vStar)!;
  const viZero = sweeps(viStartTrace(m, start, zeros(m), 400)) * states.length;
  const viBound = sweeps(viStartTrace(m, start, rtdpInitValues(m, init), 400)) * states.length;
  const rt: (number | null)[] = [];
  const never: number[] = [];
  for (let s = 1; s <= RTDP_SEEDS; s++) {
    const run = rtdp(g, init, s);
    rt.push(settledIndex(run.startTrace, vStar));
    const last = run.trials[run.trials.length - 1];
    never.push(states.filter(([r, c]) => last.visits[r][c] === 0).length);
  }
  return { key, init, states: states.length, viZero, viBound, rtdp: rt, never };
}

export interface RtdpSummary {
  /** median RTDP backups over the seeds that settled */
  median: number;
  min: number;
  max: number;
  settled: number;
  neverMin: number;
  neverMax: number;
}

export function rtdpSummary(row: RtdpRow): RtdpSummary {
  const ok = row.rtdp.filter((x): x is number => x !== null).sort((a, b) => a - b);
  const n = ok.length;
  const median = n === 0 ? NaN : n % 2 ? ok[(n - 1) / 2] : (ok[n / 2 - 1] + ok[n / 2]) / 2;
  return { median, min: ok[0] ?? NaN, max: ok[n - 1] ?? NaN, settled: n, neverMin: Math.min(...row.never), neverMax: Math.max(...row.never) };
}

/** Every grid with every starting bound. */
export function rtdpTable(): RtdpRow[] {
  return RTDP_KEYS.flatMap((k) => RTDP_INITS.map((i) => rtdpRow(k, i)));
}
