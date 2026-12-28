/**
 * Tabu search on n-queens (one queen per column, cost = attacking pairs), next to plain and random-restart hill climbing.
 *
 * Every step scans all n(n − 1) single-queen moves. Tabu search takes the best move that is not tabu, even when it makes
 * the board worse. After a queen in column c moves away from row a, moving it back to row a is tabu for the next
 * `tenure` steps (a move made at step t is forbidden at steps t + 1 … t + tenure). Aspiration: a tabu move is still
 * allowed if it reaches a cost lower than any seen so far. Ties go to the lowest column, then the lowest row, so a run
 * is fully determined by its starting board; with tenure 0 the search has no memory and can go round in a cycle.
 *
 * Steps are neighbourhood scans for every method: hill climbing stops at the first scan that finds no improving move;
 * random restarts begin again from a fresh random board after such a scan.
 */
import { mulberry32 } from "@/lib/random/rng";
import { attackingPairs, conflictsAt, randomBoard } from "./localSearch";

export interface TabuEntry {
  col: number;
  row: number;
  /** last step at which moving `col` back to `row` is forbidden */
  until: number;
}

export const isTabu = (list: TabuEntry[], step: number, col: number, row: number) => list.some((e) => e.col === col && e.row === row && step <= e.until);

export interface TabuStep {
  step: number;
  col: number;
  from: number;
  to: number;
  delta: number;
  cost: number;
  best: number;
  /** the move was tabu but allowed because it beat the best cost so far */
  aspiration: boolean;
  /** improving moves blocked by the tabu list at this step */
  blocked: number;
  /** tabu entries in force at this step, before the move */
  tabu: TabuEntry[];
}

export interface TabuRun {
  start: number[];
  boards: number[][];
  steps: TabuStep[];
  solvedAt: number | null;
  /** first step whose board repeats an earlier board of the run (the search is going round in a cycle), or null */
  repeatAt: number | null;
}

export function tabuSearch(n: number, seed: number, tenure: number, maxSteps: number, start = randomBoard(n, seed)): TabuRun {
  const rows = start.slice();
  let cost = attackingPairs(rows);
  let best = cost;
  const list: TabuEntry[] = [];
  const steps: TabuStep[] = [];
  const boards = [rows.slice()];
  let repeatAt: number | null = null;
  const seen = new Set<string>([rows.join(",")]);
  for (let step = 1; step <= maxSteps && cost > 0; step++) {
    const active = list.filter((e) => step <= e.until);
    let pick: { col: number; to: number; delta: number; aspiration: boolean } | null = null;
    let blocked = 0;
    for (let c = 0; c < n; c++) {
      const here = conflictsAt(rows, c, rows[c]);
      for (let r = 0; r < n; r++) {
        if (r === rows[c]) continue;
        const d = conflictsAt(rows, c, r) - here;
        const tabu = isTabu(active, step, c, r);
        const aspiration = tabu && cost + d < best;
        if (tabu && !aspiration) {
          if (d < 0) blocked++;
          continue;
        }
        if (!pick || d < pick.delta) pick = { col: c, to: r, delta: d, aspiration };
      }
    }
    if (!pick) break;
    const from = rows[pick.col];
    rows[pick.col] = pick.to;
    cost += pick.delta;
    best = Math.min(best, cost);
    if (tenure > 0) list.push({ col: pick.col, row: from, until: step + tenure });
    steps.push({ step, col: pick.col, from, to: pick.to, delta: pick.delta, cost, best, aspiration: pick.aspiration, blocked, tabu: active });
    boards.push(rows.slice());
    const key = rows.join(",");
    if (repeatAt === null && seen.has(key)) repeatAt = step;
    seen.add(key);
  }
  return { start, boards, steps, solvedAt: cost === 0 ? steps.length : null, repeatAt };
}

/** Steepest-ascent hill climbing from the same board; returns the scans used and whether it solved, or stopped stuck. */
export function hillScans(n: number, seed: number, maxSteps: number, start = randomBoard(n, seed)): { solvedAt: number | null; scans: number } {
  const rows = start.slice();
  let cost = attackingPairs(rows);
  for (let scan = 1; scan <= maxSteps; scan++) {
    if (cost === 0) return { solvedAt: scan - 1, scans: scan - 1 };
    const m = bestImproving(rows);
    if (!m) return { solvedAt: null, scans: scan };
    rows[m.col] = m.to;
    cost += m.delta;
  }
  return { solvedAt: cost === 0 ? maxSteps : null, scans: maxSteps };
}

function bestImproving(rows: number[]): { col: number; to: number; delta: number } | null {
  const n = rows.length;
  let best: { col: number; to: number; delta: number } | null = null;
  for (let c = 0; c < n; c++) {
    const here = conflictsAt(rows, c, rows[c]);
    for (let r = 0; r < n; r++) {
      if (r === rows[c]) continue;
      const d = conflictsAt(rows, c, r) - here;
      if (d < 0 && (!best || d < best.delta)) best = { col: c, to: r, delta: d };
    }
  }
  return best;
}

/** Random-restart hill climbing: after a scan with no improving move, start again from a fresh random board (seed 16000 + seed). */
export function restartScans(n: number, seed: number, maxSteps: number): { solvedAt: number | null; restarts: number } {
  const rng = mulberry32(16000 + seed);
  let rows = randomBoard(n, seed);
  let cost = attackingPairs(rows);
  let restarts = 0;
  for (let scan = 1; scan <= maxSteps; scan++) {
    if (cost === 0) return { solvedAt: scan - 1, restarts };
    const m = bestImproving(rows);
    if (!m) {
      rows = Array.from({ length: n }, () => Math.floor(rng() * n));
      cost = attackingPairs(rows);
      restarts++;
      continue;
    }
    rows[m.col] = m.to;
    cost += m.delta;
  }
  return { solvedAt: cost === 0 ? maxSteps : null, restarts };
}

export const TABU_SIZES = [8, 16] as const;
export const TABU_TENURES = [0, 1, 2, 5, 10, 20] as const;
export const TABU_SEEDS = 50;
export const TABU_BUDGET = 300;

export interface TabuRow {
  method: string;
  /** seeds solved within TABU_BUDGET scans, per size */
  solved: number[];
  /** mean scans over the solved seeds, per size (NaN if none) */
  meanScans: number[];
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);

export function tabuTable(): TabuRow[] {
  const seeds = Array.from({ length: TABU_SEEDS }, (_, i) => i + 1);
  const row = (method: string, f: (n: number, s: number) => number | null): TabuRow => {
    const per = TABU_SIZES.map((n) => seeds.map((s) => f(n, s)).filter((x): x is number => x !== null));
    return { method, solved: per.map((p) => p.length), meanScans: per.map(mean) };
  };
  return [
    row("hill", (n, s) => hillScans(n, s, TABU_BUDGET).solvedAt),
    row("restarts", (n, s) => restartScans(n, s, TABU_BUDGET).solvedAt),
    ...TABU_TENURES.map((k) => row(`tabu${k}`, (n, s) => tabuSearch(n, s, k, TABU_BUDGET).solvedAt)),
  ];
}
