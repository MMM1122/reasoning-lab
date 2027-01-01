/**
 * Bounded real-time dynamic programming (BRTDP), after McMahan, Likhachev and Gordon, "Bounded real-time dynamic
 * programming: RTDP with monotone upper bounds and performance guarantees" (ICML 2005).
 *
 * BRTDP keeps two value functions, an upper bound VU ≥ V* and a lower bound VL ≤ V*, and backs both up at every state
 * it visits. It acts greedily with respect to VU, like RTDP started from an upper bound, but it chooses the next state
 * differently: each successor y of the chosen action is weighted by P(y | x, a) · (VU(y) − VL(y)), the probability of
 * reaching y times how much is still unknown about it, and the trial samples y in proportion to that weight. A trial
 * ends when the total weight falls below (VU(s0) − VL(s0)) / τ, that is, when the successors are already known well
 * compared with the start; then the states of the trial are backed up again in reverse order. The whole run can stop
 * as soon as VU(s0) − VL(s0) is small, which certifies how close the greedy values are to V*; RTDP has no such test.
 *
 * Here the upper bound is the RTDP lab's (distance-aware or loose), and the lower bound is what any trajectory earns at
 * worst: the step reward c ≤ 0 on every step forever, plus the most negative terminal reward once:
 * c / (1 − γ) + min(0, R_min). Terminal cells have VU = VL = 0. One visit backs up both bounds, which counts here as
 * two backups.
 */
import { mulberry32 } from "@/lib/random/rng";
import { ACTIONS, qValue, transitions, zeros, type GridMDP, type Values } from "./mdp";
import { rtdpInitValues, rtdpOptimal, rtdpStates, settledIndex, RTDP_STEP_CAP, RTDP_TOL, type RtdpGrid, type RtdpInit } from "./rtdp";
import { laoSetGrids, LAO_INITS, LAO_PROBLEMS, LAO_SEED, LAO_SETS, type LaoSet } from "./lao";

export function brtdpLowerBound(m: GridMDP): Values {
  const V = zeros(m);
  let rMin = 0;
  for (let r = 0; r < m.rows; r++) for (let c = 0; c < m.cols; c++) if (m.cells[r][c].terminal) rMin = Math.min(rMin, m.cells[r][c].reward);
  const lo = Math.min(0, m.stepReward) / (1 - m.gamma) + rMin;
  for (const [r, c] of rtdpStates(m)) V[r][c] = lo;
  return V;
}

export interface BrtdpTrial {
  path: [number, number][];
  /** VU(s0), VL(s0) after the trial (including its backward backups) */
  upper: number;
  lower: number;
  backups: number;
  /** VU − VL for every cell (r · cols + c) after the trial */
  gaps: number[];
}

export interface BrtdpRun {
  /** VU(s0) and VL(s0) after every state visit (each visit is two backups), starting with the initial bounds */
  upperTrace: number[];
  lowerTrace: number[];
  /** the cell (r · cols + c) each visit backed up */
  cells: number[];
  trials: BrtdpTrial[];
  VU: Values;
  VL: Values;
  /** total backups (two per visit) */
  backups: number;
  /** true when VU(s0) − VL(s0) fell to the stopping gap */
  certified: boolean;
}

export const BRTDP_TAUS = [2, 10, 50];
export const BRTDP_GAP = RTDP_TOL;
export const BRTDP_MAX_VISITS = 50000;

/** BRTDP's successor weights P(y) · gap(y), their total, and the probability of sampling each successor */
export function gapShares(p: number[], gap: number[]): { w: number[]; total: number; share: number[] } {
  const w = p.map((x, i) => x * gap[i]);
  const total = w.reduce((x, y) => x + y, 0);
  return { w, total, share: w.map((x) => (total > 0 ? x / total : 0)) };
}

/** the successor weights P(y | x, a)(VU(y) − VL(y)) of the greedy action at (r, c), and their total */
export function gapWeights(m: GridMDP, VU: Values, VL: Values, r: number, c: number, a: (typeof ACTIONS)[number]) {
  const outs = transitions(m, r, c, a);
  const { w, total } = gapShares(
    outs.map((o) => o.p),
    outs.map((o) => VU[o.r][o.c] - VL[o.r][o.c]),
  );
  return { outs, w, total };
}

export function brtdp(g: RtdpGrid, init: RtdpInit, seed: number, tau = 10, opts: { gap?: number; maxVisits?: number; keepTrials?: boolean } = {}): BrtdpRun {
  const { m, start } = g;
  const gapStop = opts.gap ?? BRTDP_GAP;
  const maxVisits = opts.maxVisits ?? BRTDP_MAX_VISITS;
  const rng = mulberry32(seed);
  const VU = rtdpInitValues(m, init);
  const VL = brtdpLowerBound(m);
  const [sr, sc] = start;
  const upperTrace = [VU[sr][sc]];
  const lowerTrace = [VL[sr][sc]];
  const cells: number[] = [];
  const trials: BrtdpTrial[] = [];
  const backup = (r: number, c: number) => {
    let bu = -Infinity;
    let bl = -Infinity;
    let ba = ACTIONS[0];
    for (const a of ACTIONS) {
      const qu = qValue(m, VU, r, c, a);
      if (qu > bu + 1e-12) {
        bu = qu;
        ba = a;
      }
      bl = Math.max(bl, qValue(m, VL, r, c, a));
    }
    // both bounds only move towards V*: keep them monotone
    VU[r][c] = Math.min(VU[r][c], bu);
    VL[r][c] = Math.max(VL[r][c], bl);
    cells.push(r * m.cols + c);
    upperTrace.push(VU[sr][sc]);
    lowerTrace.push(VL[sr][sc]);
    return ba;
  };
  while (VU[sr][sc] - VL[sr][sc] > gapStop && cells.length < maxVisits) {
    let [r, c] = start;
    const path: [number, number][] = [];
    for (let step = 0; step < RTDP_STEP_CAP && !m.cells[r][c].terminal && cells.length < maxVisits; step++) {
      path.push([r, c]);
      const a = backup(r, c);
      const { outs, w, total } = gapWeights(m, VU, VL, r, c, a);
      if (total < (VU[sr][sc] - VL[sr][sc]) / tau) break;
      const u = rng() * total;
      let acc = 0;
      let k = w.length - 1;
      for (let i = 0; i < w.length; i++) {
        acc += w[i];
        if (u < acc) {
          k = i;
          break;
        }
      }
      r = outs[k].r;
      c = outs[k].c;
    }
    for (let i = path.length - 1; i >= 0 && cells.length < maxVisits; i--) backup(path[i][0], path[i][1]);
    if (opts.keepTrials) trials.push({ path, upper: VU[sr][sc], lower: VL[sr][sc], backups: 2 * cells.length, gaps: VU.flatMap((row, r) => row.map((u, c) => u - VL[r][c])) });
    if (!path.length) break;
  }
  return { upperTrace, lowerTrace, cells, trials, VU, VL, backups: 2 * cells.length, certified: VU[sr][sc] - VL[sr][sc] <= gapStop };
}

export interface BrtdpCell {
  /** backups until VU(s0) settles within RTDP_TOL of V*, or null */
  settle: number | null;
  /** distinct states backed up by then */
  touched: number | null;
  /** backups until the gap at s0 reached the stopping gap, or null */
  certify: number | null;
  total: number;
  states: number;
}

export function brtdpCell(g: RtdpGrid, init: RtdpInit, tau: number, vStar: number, seed: number): BrtdpCell {
  const run = brtdp(g, init, seed, tau);
  const k = settledIndex(run.upperTrace, vStar);
  return {
    settle: k === null ? null : 2 * k,
    touched: k === null ? null : new Set(run.cells.slice(0, k)).size,
    certify: run.certified ? run.backups : null,
    total: run.backups,
    states: new Set(run.cells).size,
  };
}

export const BRTDP_SEEDS = 5;

export interface BrtdpRow {
  set: LaoSet;
  init: RtdpInit;
  tau: number;
  /** mean backups until VU(s0) settles within RTDP_TOL of V*, over runs that settled */
  settle: number;
  touched: number;
  settled: number;
  /** mean backups until the gap at s0 reached BRTDP_GAP, over runs that did, and how many did */
  certify: number;
  certified: number;
  runs: number;
}

const r1 = (x: number) => Math.round(x * 10) / 10;

export function brtdpRows(problems = LAO_PROBLEMS, seeds = BRTDP_SEEDS): BrtdpRow[] {
  const rows: BrtdpRow[] = [];
  for (const set of LAO_SETS) {
    const grids = laoSetGrids(set, problems);
    const vStars = grids.map((g) => rtdpOptimal(g.m)[g.start[0]][g.start[1]]);
    for (const init of LAO_INITS)
      for (const tau of BRTDP_TAUS) {
        let settle = 0, touched = 0, settled = 0, certify = 0, certified = 0, runs = 0;
        grids.forEach((g, gi) => {
          for (let s = 0; s < seeds; s++) {
            const c = brtdpCell(g, init, tau, vStars[gi], LAO_SEED + 200000 + 1000 * gi + s + 1);
            runs++;
            if (c.settle !== null) {
              settle += c.settle;
              touched += c.touched!;
              settled++;
            }
            if (c.certify !== null) {
              certify += c.certify;
              certified++;
            }
          }
        });
        rows.push({ set, init, tau, settle: r1(settle / Math.max(1, settled)), touched: r1(touched / Math.max(1, settled)), settled, certify: r1(certify / Math.max(1, certified)), certified, runs });
      }
  }
  return rows;
}
