/**
 * Local search on n-queens with one queen per column: a state is the row of each column's queen, and the cost is the
 * number of attacking pairs (same row or same diagonal). Three methods start from the same random board for a seed:
 * steepest-ascent hill climbing, min-conflicts, and simulated annealing.
 */
import { mulberry32 } from "@/lib/random/rng";

export type LocalMethod = "hill" | "minconf" | "anneal";
export const LOCAL_METHODS: LocalMethod[] = ["hill", "minconf", "anneal"];

/** Number of attacking pairs. */
export function attackingPairs(rows: number[]): number {
  let n = 0;
  for (let i = 0; i < rows.length; i++)
    for (let j = i + 1; j < rows.length; j++) if (rows[i] === rows[j] || Math.abs(rows[i] - rows[j]) === j - i) n++;
  return n;
}

/** Attacking pairs that involve column `col` if its queen were on `row`. */
export function conflictsAt(rows: number[], col: number, row: number): number {
  let n = 0;
  for (let j = 0; j < rows.length; j++) if (j !== col && (rows[j] === row || Math.abs(rows[j] - row) === Math.abs(j - col))) n++;
  return n;
}

export const randomBoard = (n: number, seed: number) => {
  const rng = mulberry32(seed * 7919 + n);
  return Array.from({ length: n }, () => Math.floor(rng() * n));
};

/** Annealing schedule: T = T0 · cooling^step. */
export const ANNEAL_T0 = 2;
export const ANNEAL_COOLING = 0.99;
export const temperatureAt = (step: number) => ANNEAL_T0 * ANNEAL_COOLING ** step;

export interface LocalStep {
  step: number;
  col: number;
  from: number;
  to: number;
  /** change in attacking pairs */
  delta: number;
  accepted: boolean;
  cost: number;
  /** annealing only */
  temperature?: number;
  pAccept?: number;
}

export interface LocalRun {
  method: LocalMethod;
  start: number[];
  rows: number[];
  steps: LocalStep[];
  /** steps taken when the cost reached 0, or null */
  solvedAt: number | null;
  /** hill climbing only: no move improves, so it stopped early */
  stuck: boolean;
}

/**
 * Run one method for up to `maxSteps` steps. A step is one considered move: hill climbing moves to the best neighbour
 * (any column, any row) if it strictly lowers the cost and otherwise stops; min-conflicts picks a random conflicted
 * column and moves its queen to a least-conflicted row (ties at random, possibly staying); annealing picks a random column
 * and a random other row and accepts with probability 1 if Δ ≤ 0, else e^(−Δ/T).
 */
export function localSearch(method: LocalMethod, n: number, seed: number, maxSteps: number): LocalRun {
  const start = randomBoard(n, seed);
  const rows = start.slice();
  const rng = mulberry32(seed * 104729 + (method === "hill" ? 1 : method === "minconf" ? 2 : 3));
  const steps: LocalStep[] = [];
  let cost = attackingPairs(rows);
  let stuck = false;
  for (let step = 1; step <= maxSteps && cost > 0; step++) {
    if (method === "hill") {
      let best = { col: -1, to: -1, delta: 0 };
      for (let c = 0; c < n; c++) {
        const here = conflictsAt(rows, c, rows[c]);
        for (let r = 0; r < n; r++) {
          if (r === rows[c]) continue;
          const d = conflictsAt(rows, c, r) - here;
          if (d < best.delta) best = { col: c, to: r, delta: d };
        }
      }
      if (best.col < 0) {
        stuck = true;
        break;
      }
      const from = rows[best.col];
      rows[best.col] = best.to;
      cost += best.delta;
      steps.push({ step, col: best.col, from, to: best.to, delta: best.delta, accepted: true, cost });
    } else if (method === "minconf") {
      const conflicted = rows.map((_, c) => c).filter((c) => conflictsAt(rows, c, rows[c]) > 0);
      const col = conflicted[Math.floor(rng() * conflicted.length)];
      const counts = rows.map((_, r) => conflictsAt(rows, col, r));
      const least = Math.min(...counts);
      const options = counts.map((k, r) => (k === least ? r : -1)).filter((r) => r >= 0);
      const to = options[Math.floor(rng() * options.length)];
      const from = rows[col];
      const delta = counts[to] - counts[from];
      rows[col] = to;
      cost += delta;
      steps.push({ step, col, from, to, delta, accepted: true, cost });
    } else {
      const col = Math.floor(rng() * n);
      const from = rows[col];
      let to = Math.floor(rng() * (n - 1));
      if (to >= from) to++;
      const delta = conflictsAt(rows, col, to) - conflictsAt(rows, col, from);
      const temperature = temperatureAt(step);
      const pAccept = delta <= 0 ? 1 : Math.exp(-delta / temperature);
      const accepted = delta <= 0 || rng() < pAccept;
      if (accepted) {
        rows[col] = to;
        cost += delta;
      }
      steps.push({ step, col, from, to, delta, accepted, cost, temperature, pAccept });
    }
  }
  return { method, start, rows, steps, solvedAt: cost === 0 ? steps.length : null, stuck };
}

export const LOCAL_SEEDS = 30;
export const LOCAL_BUDGETS = [10, 25, 50, 100, 250, 500, 1000];

/** For each method, the share of seeds 1..seeds solved within each step budget (each run once, at the largest budget). */
export function solvedByBudget(n: number, seeds = LOCAL_SEEDS, budgets = LOCAL_BUDGETS): Record<LocalMethod, number[]> {
  const max = Math.max(...budgets);
  const out = {} as Record<LocalMethod, number[]>;
  for (const m of LOCAL_METHODS) {
    const at = Array.from({ length: seeds }, (_, s) => localSearch(m, n, s + 1, max).solvedAt);
    out[m] = budgets.map((b) => at.filter((x) => x !== null && x <= b).length / seeds);
  }
  return out;
}
