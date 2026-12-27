/**
 * Simulated annealing on n-queens viewed as a Markov chain. A state is a board with one queen per column (n^n
 * states) and its cost is the number of attacking pairs. One step picks a column uniformly and a different row for
 * its queen uniformly (so each of the n(n − 1) moves has probability 1/(n(n − 1)), and the reverse move has the same
 * probability), then accepts the move with probability min(1, e^(−Δ/T)), where Δ is the change in cost.
 * Because the proposal is symmetric, a chain at a fixed temperature T satisfies detailed balance for the Boltzmann
 * distribution π_T(s) ∝ e^(−cost(s)/T), so that is its stationary distribution. π_T depends on a board only through
 * its cost, so it can be computed exactly from the number of boards at each cost.
 * For small n (n ≤ 5 here) the chain's own distribution after k steps can also be computed exactly by pushing the
 * whole distribution over all n^n boards through k steps, starting from the uniform distribution (a random board).
 */
import { mulberry32 } from "../random/rng";

/** Number of attacking pairs on a board given as the row of each column's queen. */
export function boardCost(rows: number[]): number {
  let k = 0;
  for (let i = 0; i < rows.length; i++)
    for (let j = i + 1; j < rows.length; j++) if (rows[i] === rows[j] || Math.abs(rows[i] - rows[j]) === j - i) k++;
  return k;
}

/** Board for an index: column c holds digit c of the index in base n. */
export function boardOf(index: number, n: number): number[] {
  const rows: number[] = [];
  for (let c = 0; c < n; c++) {
    rows.push(index % n);
    index = Math.floor(index / n);
  }
  return rows;
}

/** counts[c] = number of boards with exactly c attacking pairs, by enumerating all n^n boards. */
export function costCounts(n: number): number[] {
  const counts = new Array<number>((n * (n - 1)) / 2 + 1).fill(0);
  const rows = new Array<number>(n).fill(0);
  const total = n ** n;
  for (let i = 0; i < total; i++) {
    counts[boardCost(rows)]++;
    for (let c = 0; c < n; c++) {
      rows[c]++;
      if (rows[c] < n) break;
      rows[c] = 0;
    }
  }
  return counts;
}

/** The Boltzmann distribution over cost levels: P(cost = c) = counts[c]·e^(−c/T) / Z. T = Infinity gives the uniform distribution over boards. */
export function boltzmann(counts: number[], T: number): number[] {
  // weights relative to cost 0 keep e^(−c/T) in range for small T
  const w = counts.map((k, c) => (T === Infinity ? k : k * Math.exp(-c / T)));
  const z = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / z);
}

/** Acceptance probability of a move that changes the cost by Δ at temperature T. */
export const acceptProb = (delta: number, T: number) => (delta <= 0 ? 1 : T <= 0 ? 0 : Math.exp(-delta / T));

export type Schedule = "fixed05" | "fixed025" | "fixed01" | "fast" | "slow" | "log";
export const SCHEDULES: Schedule[] = ["fixed05", "fixed025", "fixed01", "fast", "slow", "log"];
export const SA_T0 = 2;
export const SA_STEPS = 2000;
export const SA_FAST = 0.99;
/** the slow geometric schedule reaches this temperature at the last step */
export const SA_SLOW_END = 0.05;
export const SA_FIXED: Record<"fixed05" | "fixed025" | "fixed01", number> = { fixed05: 0.5, fixed025: 0.25, fixed01: 0.1 };
/** c in the logarithmic schedule c / ln(k + 1): the depth of the deepest non-solution local minimum of 6-queens (checked by a unit test) */
export const SA_LOG_C = 1;

/**
 * Temperature used at step k = 1..steps. Fixed schedules keep one temperature; fast geometric is T0·0.99^k;
 * slow geometric is T0·r^k with r chosen so that the last step is at SA_SLOW_END; logarithmic is c / ln(k + 1).
 */
export function temperature(schedule: Schedule, k: number, steps = SA_STEPS, logC = SA_LOG_C): number {
  if (schedule === "fixed05" || schedule === "fixed025" || schedule === "fixed01") return SA_FIXED[schedule];
  if (schedule === "fast") return SA_T0 * SA_FAST ** k;
  if (schedule === "slow") return SA_T0 * Math.exp((Math.log(SA_SLOW_END / SA_T0) * k) / steps);
  return logC / Math.log(k + 1);
}

export const scheduleTemps = (schedule: Schedule, steps = SA_STEPS, logC = SA_LOG_C) => Array.from({ length: steps }, (_, k) => temperature(schedule, k + 1, steps, logC));

export interface ChainTable {
  n: number;
  states: number;
  cost: Int32Array;
  /** neighbour[s·m + j] for the m = n(n − 1) moves of state s */
  neighbour: Int32Array;
  moves: number;
}

/** All boards, their costs and their n(n − 1) neighbours. */
export function chainTable(n: number): ChainTable {
  const states = n ** n;
  const moves = n * (n - 1);
  const cost = new Int32Array(states);
  const neighbour = new Int32Array(states * moves);
  const pow = Array.from({ length: n }, (_, c) => n ** c);
  for (let s = 0; s < states; s++) {
    const rows = boardOf(s, n);
    cost[s] = boardCost(rows);
    let j = 0;
    for (let c = 0; c < n; c++)
      for (let r = 0; r < n; r++) {
        if (r === rows[c]) continue;
        neighbour[s * moves + j++] = s + (r - rows[c]) * pow[c];
      }
  }
  return { n, states, cost, neighbour, moves };
}

export interface ExactRun {
  /** P(the board at step k is a solution), for k = 0..steps */
  pSolution: number[];
  /** P(a solution has been visited at some step ≤ k), for k = 0..steps */
  pSolved: number[];
  /** expected cost at step k */
  meanCost: number[];
}

/**
 * The chain's exact distribution over all boards after each step, from a uniform random board. pSolved runs a
 * second copy in which solutions are absorbing (a solver that stops at its first solution).
 */
export function exactRun(table: ChainTable, temps: number[]): ExactRun {
  const { states, cost, neighbour, moves } = table;
  let p = new Float64Array(states).fill(1 / states);
  let q = new Float64Array(states).fill(1 / states);
  const solMass = (x: Float64Array) => {
    let m = 0;
    for (let s = 0; s < states; s++) if (cost[s] === 0) m += x[s];
    return m;
  };
  const mean = (x: Float64Array) => {
    let m = 0;
    for (let s = 0; s < states; s++) m += x[s] * cost[s];
    return m;
  };
  const pSolution = [solMass(p)];
  const pSolved = [solMass(q)];
  const meanCost = [mean(p)];
  const maxCost = Math.max(...cost);
  for (const T of temps) {
    const acc = Array.from({ length: 2 * maxCost + 1 }, (_, i) => acceptProb(i - maxCost, T) / moves);
    const np = new Float64Array(states);
    const nq = new Float64Array(states);
    for (let s = 0; s < states; s++) {
      const ps = p[s];
      const qs = q[s];
      const absorbed = cost[s] === 0;
      let stayP = ps;
      let stayQ = qs;
      const base = s * moves;
      for (let j = 0; j < moves; j++) {
        const t = neighbour[base + j];
        const a = acc[cost[t] - cost[s] + maxCost];
        np[t] += ps * a;
        stayP -= ps * a;
        if (!absorbed) {
          nq[t] += qs * a;
          stayQ -= qs * a;
        }
      }
      np[s] += stayP;
      nq[s] += stayQ;
    }
    // flush masses below 1e-250 so that subnormal arithmetic does not slow the loop (they cannot change any reported digit)
    for (let s = 0; s < states; s++) {
      if (np[s] < 1e-250) np[s] = 0;
      if (nq[s] < 1e-250) nq[s] = 0;
    }
    p = np;
    q = nq;
    pSolution.push(solMass(p));
    pSolved.push(solMass(q));
    meanCost.push(mean(p));
  }
  return { pSolution, pSolved, meanCost };
}

export interface SampledRun {
  end: number[];
  solvedAt: number | null;
}

/** One seeded run of the chain (it does not stop at a solution); returns the final board and the first step at a solution. */
export function sampleRun(n: number, temps: number[], seed: number): SampledRun {
  const rng = mulberry32(seed);
  const rows = Array.from({ length: n }, () => Math.floor(rng() * n));
  let c = boardCost(rows);
  let solvedAt: number | null = c === 0 ? 0 : null;
  temps.forEach((T, i) => {
    const col = Math.floor(rng() * n);
    let to = Math.floor(rng() * (n - 1));
    if (to >= rows[col]) to++;
    const from = rows[col];
    rows[col] = to;
    const nc = boardCost(rows);
    if (rng() < acceptProb(nc - c, T)) c = nc;
    else rows[col] = from;
    if (c === 0 && solvedAt === null) solvedAt = i + 1;
  });
  return { end: rows, solvedAt };
}

/**
 * Depth of the deepest local minimum that is not a solution: for every board, the least extra cost a path of single
 * moves must climb (above the board's own cost) to reach a board of strictly lower cost, maximised over boards that
 * are not solutions. Computed by adding boards in order of cost and joining neighbours (union–find).
 * With logarithmic cooling c / ln(k + 1), c at least this depth is the condition under which annealing converges in
 * probability to the solutions (Hajek's theorem).
 */
export function deepestLocalMin(table: ChainTable): number {
  const { states, cost, neighbour, moves } = table;
  const parent = Int32Array.from({ length: states }, (_, i) => i);
  const low = new Int32Array(states).fill(1 << 30);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const order = Array.from({ length: states }, (_, i) => i).sort((a, b) => cost[a] - cost[b]);
  const added = new Uint8Array(states);
  let depth = 0;
  let i = 0;
  while (i < states) {
    const h = cost[order[i]];
    let j = i;
    while (j < states && cost[order[j]] === h) {
      const s = order[j];
      added[s] = 1;
      low[s] = h;
      j++;
    }
    for (let k = i; k < j; k++) {
      const s = order[k];
      for (let m = 0; m < moves; m++) {
        const t = neighbour[s * moves + m];
        if (!added[t]) continue;
        const a = find(s);
        const b = find(t);
        if (a === b) continue;
        // the component with the higher minimum has to climb to level h to reach the lower one
        if (low[a] !== low[b]) depth = Math.max(depth, h - Math.max(low[a], low[b]));
        if (low[a] < low[b]) parent[b] = a;
        else parent[a] = b;
      }
    }
    i = j;
  }
  return depth;
}

export const SA_N = 6;
export const SA_SEED = 35000;
export const SA_RUNS = 1000;
/** the curves keep P(solution) every SA_EVERY steps */
export const SA_EVERY = 50;

export interface ScheduleRow {
  schedule: Schedule;
  /** temperature at the last step */
  finalT: number;
  /** exact P(the board at the last step is a solution) */
  exactEnd: number;
  /** exact P(a solution was visited by the last step) */
  exactSolved: number;
  /** share of SA_RUNS seeded runs ending on a solution */
  sampledEnd: number;
  /** stationary P(solution) at the final temperature */
  stationary: number;
  /** exact P(solution) at steps 0, SA_EVERY, 2·SA_EVERY, ..., SA_STEPS */
  curve: number[];
}

/** One schedule on SA_N-queens for SA_STEPS steps: exact and sampled chances of ending on a solution, against the stationary chance at the final temperature. Seeds SA_SEED + s + 1 are shared by all schedules. */
export function scheduleRow(schedule: Schedule, table = chainTable(SA_N), steps = SA_STEPS, runs = SA_RUNS): ScheduleRow {
  const temps = scheduleTemps(schedule, steps);
  const ex = exactRun(table, temps);
  let ends = 0;
  for (let s = 0; s < runs; s++) if (boardCost(sampleRun(table.n, temps, SA_SEED + s + 1).end) === 0) ends++;
  const finalT = temps[steps - 1];
  return {
    schedule,
    finalT,
    exactEnd: ex.pSolution[steps],
    exactSolved: ex.pSolved[steps],
    sampledEnd: ends / runs,
    stationary: boltzmann(costCounts(table.n), finalT)[0],
    curve: ex.pSolution.filter((_, k) => k % SA_EVERY === 0),
  };
}
