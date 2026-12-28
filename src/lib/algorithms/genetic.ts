/**
 * A genetic algorithm on n-queens (one queen per column; an individual is the row of each column's queen).
 * Fitness is the number of NON-attacking pairs, n(n−1)/2 − attacking pairs, so a solution has the maximum fitness.
 * Each generation keeps the `elite` fittest individuals, then fills the rest of the population with children:
 * two parents are picked with probability proportional to fitness (roulette wheel), a cut point c is drawn in 1..n−1,
 * the children are a[0..c) + b[c..n) and b[0..c) + a[c..n) (or plain copies when crossover is off), and each child
 * has one random column moved to a random row with probability pMutate.
 */
import { mulberry32 } from "@/lib/random/rng";
import { attackingPairs, conflictsAt } from "./localSearch";

export interface GaConfig {
  n: number;
  pop: number;
  pMutate: number;
  crossover: boolean;
  elite: number;
}
export const GA_DEFAULT: GaConfig = { n: 8, pop: 20, pMutate: 0.3, crossover: true, elite: 2 };

export const maxFitness = (n: number) => (n * (n - 1)) / 2;
export const fitness = (rows: number[]) => maxFitness(rows.length) - attackingPairs(rows);

export interface Pairing {
  a: number;
  b: number;
  /** cut point, or null when crossover is off */
  cut: number | null;
  children: number[][];
  /** per child: [column, new row] or null */
  mutations: ([number, number] | null)[];
}

export interface Generation {
  pop: number[][];
  fitness: number[];
  best: number;
  mean: number;
  /** how this generation's population was bred into the next (empty for the last one) */
  elite: number[];
  pairings: Pairing[];
}

export interface GaRun {
  generations: Generation[];
  /** fitness evaluations used when a solution first appeared, or null */
  solvedAt: number | null;
  evaluations: number;
  solution: number[] | null;
}

/** Roulette-wheel pick: index i with probability f_i / Σf. */
export function roulette(f: number[], u: number): number {
  const total = f.reduce((a, b) => a + b, 0);
  let x = u * total;
  for (let i = 0; i < f.length; i++) {
    if (x < f[i]) return i;
    x -= f[i];
  }
  return f.length - 1;
}

/** One-point crossover at cut c: the two children swap tails. */
export const crossover = (a: number[], b: number[], c: number): [number[], number[]] => [[...a.slice(0, c), ...b.slice(c)], [...b.slice(0, c), ...a.slice(c)]];

export function runGa(cfg: GaConfig, seed: number, maxEvaluations: number, keepGenerations = Infinity): GaRun {
  const { n, pop: P } = cfg;
  const rng = mulberry32(seed * 6151 + n * 31 + (cfg.crossover ? 1 : 2));
  const target = maxFitness(n);
  let pop = Array.from({ length: P }, () => Array.from({ length: n }, () => Math.floor(rng() * n)));
  let fit = pop.map(fitness);
  let evaluations = P;
  const generations: Generation[] = [];
  const found = () => fit.findIndex((f) => f === target);
  let solvedAt: number | null = found() >= 0 ? evaluations : null;
  for (;;) {
    const gen: Generation = { pop, fitness: fit, best: Math.max(...fit), mean: fit.reduce((a, b) => a + b, 0) / P, elite: [], pairings: [] };
    if (generations.length < keepGenerations) generations.push(gen);
    if (solvedAt !== null || evaluations + (P - cfg.elite) > maxEvaluations) break;
    const order = fit.map((_, i) => i).sort((x, y) => fit[y] - fit[x] || x - y);
    gen.elite = order.slice(0, cfg.elite);
    const next = gen.elite.map((i) => pop[i]);
    const nextFit = gen.elite.map((i) => fit[i]);
    while (next.length < P) {
      const a = roulette(fit, rng()),
        b = roulette(fit, rng());
      const cut = cfg.crossover ? 1 + Math.floor(rng() * (n - 1)) : null;
      const kids = cut === null ? [pop[a].slice(), pop[b].slice()] : crossover(pop[a], pop[b], cut);
      const mutations: ([number, number] | null)[] = [];
      for (const k of kids) {
        if (rng() < cfg.pMutate) {
          const col = Math.floor(rng() * n),
            row = Math.floor(rng() * n);
          k[col] = row;
          mutations.push([col, row]);
        } else mutations.push(null);
      }
      const room = Math.min(2, P - next.length);
      for (let k = 0; k < room; k++) {
        next.push(kids[k]);
        nextFit.push(fitness(kids[k]));
        evaluations++;
        if (solvedAt === null && nextFit.at(-1) === target) solvedAt = evaluations;
      }
      gen.pairings.push({ a, b, cut, children: kids.slice(0, room), mutations: mutations.slice(0, room) });
    }
    pop = next;
    fit = nextFit;
  }
  const i = found();
  return { generations, solvedAt, evaluations, solution: i >= 0 ? pop[i] : null };
}

/**
 * Random-restart steepest-ascent hill climbing, counted in fitness evaluations: a fresh random board costs 1, and each
 * step looks at all n(n−1) single-queen moves. When no move strictly improves, it restarts.
 */
export function restartHillClimb(n: number, seed: number, maxEvaluations: number): { solvedAt: number | null; restarts: number } {
  const rng = mulberry32(seed * 6151 + n * 31 + 3);
  let evaluations = 0,
    restarts = 0;
  for (;;) {
    if (evaluations + 1 > maxEvaluations) return { solvedAt: null, restarts };
    const rows = Array.from({ length: n }, () => Math.floor(rng() * n));
    evaluations++;
    let cost = attackingPairs(rows);
    while (cost > 0) {
      if (evaluations + n * (n - 1) > maxEvaluations) return { solvedAt: null, restarts };
      evaluations += n * (n - 1);
      let best = { col: -1, to: -1, delta: 0 };
      for (let c = 0; c < n; c++) {
        const here = conflictsAt(rows, c, rows[c]);
        for (let r = 0; r < n; r++) {
          if (r === rows[c]) continue;
          const d = conflictsAt(rows, c, r) - here;
          if (d < best.delta) best = { col: c, to: r, delta: d };
        }
      }
      if (best.col < 0) break;
      rows[best.col] = best.to;
      cost += best.delta;
    }
    if (cost === 0) return { solvedAt: evaluations, restarts };
    restarts++;
  }
}

export const GA_SEEDS = 100;
export const GA_BUDGETS = [1000, 3000, 10000, 30000];
export type GaMethod = "ga" | "mut" | "hc";
export const GA_METHODS: GaMethod[] = ["ga", "mut", "hc"];

/** Runs (out of GA_SEEDS) solved within each evaluation budget: GA with crossover, GA with mutation only, restart hill climbing. */
export function gaTable(seeds = GA_SEEDS, budgets = GA_BUDGETS): Record<GaMethod, number[]> {
  const max = Math.max(...budgets);
  const at: Record<GaMethod, (number | null)[]> = {
    ga: Array.from({ length: seeds }, (_, s) => runGa(GA_DEFAULT, s + 1, max, 0).solvedAt),
    mut: Array.from({ length: seeds }, (_, s) => runGa({ ...GA_DEFAULT, crossover: false }, s + 1, max, 0).solvedAt),
    hc: Array.from({ length: seeds }, (_, s) => restartHillClimb(GA_DEFAULT.n, s + 1, max).solvedAt),
  };
  return Object.fromEntries(GA_METHODS.map((m) => [m, budgets.map((b) => at[m].filter((x) => x !== null && x <= b).length)])) as Record<GaMethod, number[]>;
}

/** gaTable() as computed (about 5 s); a unit test recomputes it. */
export const GA_RECORDED: Record<GaMethod, number[]> = { ga: [16, 35, 54, 60], mut: [9, 22, 30, 42], hc: [35, 89, 100, 100] };
