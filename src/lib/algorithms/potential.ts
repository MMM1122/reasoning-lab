/**
 * Potential search for bounded-cost search (after Stern, Puzis and Felner, "Potential Search: A Bounded-Cost Search
 * Algorithm", ICAPS 2011), against A*, greedy best-first search and weighted A*, on the grids of ees.ts.
 *
 * The task: given a budget C, return any path of cost at most C; its cost beyond that does not matter. Every
 * algorithm here prunes a node whose f = g + h exceeds C (h is admissible, so nothing below it fits), tests for the
 * goal when it is generated (any goal reached with g ≤ C is an answer), and reopens a closed node when a cheaper path
 * to it turns up, since a node first reached by a dear path may have had its descendants pruned. They differ only in
 * which open node they expand next:
 *   potential search  the greatest (C − g) / h,
 *   A*                the least g + h,
 *   greedy            the least h,
 *   weighted A*       the least g + 2h.
 * (C − g) / h is the ratio the paper derives: if the true cost-to-go is h times an unknown factor with the same
 * distribution at every node, the node with the largest ratio is the one most likely to lie on a path within C.
 * Ties go to the smaller g, then the lower cell index.
 */
import { eesGrid, estimates, neighbours, type EesDomain, type EesGrid } from "./ees";

export type PtsAlgo = "pts" | "astar" | "greedy" | "wastar";
export const PTS_ALGOS: PtsAlgo[] = ["pts", "astar", "greedy", "wastar"];
export const PTS_WEIGHT = 2;

export interface PtsCandidate {
  id: number;
  g: number;
  h: number;
}

/** the priority of an open node (smaller first) */
export function ptsKey(algo: PtsAlgo, c: PtsCandidate, budget: number): number {
  if (algo === "astar") return c.g + c.h;
  if (algo === "greedy") return c.h;
  if (algo === "wastar") return c.g + PTS_WEIGHT * c.h;
  // largest (C − g)/h first; h > 0 for every open node because goals are caught when generated
  return -(budget - c.g) / c.h;
}

/** the open node an algorithm expands next (pruned nodes never enter the open list) */
export function ptsPick(open: PtsCandidate[], algo: PtsAlgo, budget: number): number {
  let best: PtsCandidate | null = null;
  let bk = Infinity;
  for (const c of open) {
    const k = ptsKey(algo, c, budget);
    if (best === null || k < bk - 1e-9 || (Math.abs(k - bk) <= 1e-9 && (c.g < best.g || (c.g === best.g && c.id < best.id)))) {
      best = c;
      bk = k;
    }
  }
  return best!.id;
}

export interface PtsResult {
  cost: number;
  path: number[];
  expansions: number;
  /** generated successors dropped because g + h > C */
  pruned: number;
  /** expansions of a cell already expanded before */
  reexpansions: number;
  /** cells in the order expanded, when recorded */
  expanded: number[];
  /** when recorded: each pruned successor and the expansion (1-based) that generated it */
  prunes: { cell: number; at: number }[];
}

export function ptsSearch(grid: EesGrid, algo: PtsAlgo, budget: number, record = false): PtsResult {
  const N = grid.size * grid.size;
  const g = new Float64Array(N).fill(Infinity);
  const parent = new Int32Array(N).fill(-1);
  const inOpen = new Uint8Array(N);
  const timesExpanded = new Uint32Array(N);
  const h = (u: number) => estimates(grid, u).h;
  const open: number[] = [];
  const expanded: number[] = [];
  const prunes: { cell: number; at: number }[] = [];
  let expansions = 0;
  let pruned = 0;
  let reexpansions = 0;
  const done = (goal: number): PtsResult => {
    const path: number[] = [];
    for (let v = goal; v !== -1; v = parent[v]) path.push(v);
    path.reverse();
    let cost = 0;
    for (let i = 1; i < path.length; i++) cost += grid.cost[path[i]];
    return { cost, path, expansions, pruned, reexpansions, expanded, prunes };
  };
  g[grid.start] = 0;
  if (grid.start === grid.goal) return done(grid.start);
  open.push(grid.start);
  inOpen[grid.start] = 1;
  while (open.length) {
    const u = ptsPick(
      open.map((v) => ({ id: v, g: g[v], h: h(v) })),
      algo,
      budget,
    );
    open.splice(open.indexOf(u), 1);
    inOpen[u] = 0;
    expansions++;
    if (timesExpanded[u]++ > 0) reexpansions++;
    if (record) expanded.push(u);
    for (const v of neighbours(grid.size, u)) {
      if (grid.wall[v]) continue;
      const ng = g[u] + grid.cost[v];
      if (ng >= g[v] - 1e-9) continue;
      if (ng + h(v) > budget + 1e-9) {
        pruned++;
        if (record) prunes.push({ cell: v, at: expansions });
        continue;
      }
      g[v] = ng;
      parent[v] = u;
      if (v === grid.goal) return done(v);
      if (!inOpen[v]) {
        open.push(v);
        inOpen[v] = 1;
      }
    }
  }
  return { cost: Infinity, path: [], expansions, pruned, reexpansions, expanded, prunes };
}

/** the optimal cost C*, by A* with a budget no path can exceed */
export function ptsOptimal(grid: EesGrid): number {
  let total = 0;
  for (let i = 0; i < grid.cost.length; i++) if (!grid.wall[i]) total += grid.cost[i];
  // A* with an unreachable budget is plain A* with goal test on generation; that is not optimal in general,
  // so raise the budget from the admissible bound until A* with budget = f succeeds: the first success is C*
  const lo = estimates(grid, grid.start).h;
  for (let c = Math.ceil(lo); c <= total; c++) if (ptsSearch(grid, "astar", c).cost <= c) return c;
  return Infinity;
}

export const PTS_FACTORS = [1.1, 1.25, 1.5, 2, 3];
export const PTS_PROBLEMS = 100;

export interface PtsRow {
  domain: EesDomain;
  factor: number;
  algo: PtsAlgo;
  /** mean expansions */
  expansions: number;
  /** mean cost of the path found / C* */
  ratio: number;
  /** problems on which this algorithm expanded the fewest nodes (ties count for every tied algorithm) */
  fewest: number;
  /** mean share of expansions that were re-expansions */
  reexpanded: number;
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;
const r2 = (x: number) => Math.round(x * 100) / 100;

export function ptsRows(problems = PTS_PROBLEMS): PtsRow[] {
  const rows: PtsRow[] = [];
  for (const domain of ["life", "random"] as EesDomain[]) {
    const grids = Array.from({ length: problems }, (_, s) => eesGrid(domain, s));
    const opts = grids.map(ptsOptimal);
    for (const factor of PTS_FACTORS) {
      const runs = PTS_ALGOS.map((algo) => grids.map((grid, s) => ptsSearch(grid, algo, Math.floor(factor * opts[s]))));
      PTS_ALGOS.forEach((algo, a) => {
        let ex = 0;
        let ratio = 0;
        let re = 0;
        let fewest = 0;
        runs[a].forEach((r, s) => {
          ex += r.expansions;
          ratio += r.cost / opts[s];
          re += r.expansions ? r.reexpansions / r.expansions : 0;
          if (runs.every((other) => other[s].expansions >= r.expansions)) fewest++;
        });
        rows.push({ domain, factor, algo, expansions: r2(ex / problems), ratio: r3(ratio / problems), fewest, reexpanded: r3(re / problems) });
      });
    }
  }
  return rows;
}

/** true cost-to-go h*(n) for every cell, by Dijkstra backwards from the goal (moving v → u costs cost[u]) */
export function costToGo(grid: EesGrid): Float64Array {
  const N = grid.size * grid.size;
  const d = new Float64Array(N).fill(Infinity);
  const done = new Uint8Array(N);
  d[grid.goal] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < N; i++) if (!done[i] && d[i] < Infinity && (u === -1 || d[i] < d[u])) u = i;
    if (u === -1) return d;
    done[u] = 1;
    for (const v of neighbours(grid.size, u)) if (!grid.wall[v] && d[u] + grid.cost[u] < d[v]) d[v] = d[u] + grid.cost[u];
  }
}

/** how uniform h's relative error is: mean and coefficient of variation of h*(n)/h(n) over reachable cells n ≠ goal */
export function errorSpread(grid: EesGrid): { mean: number; cv: number } {
  const hs = costToGo(grid);
  const ratios: number[] = [];
  for (let u = 0; u < hs.length; u++) if (u !== grid.goal && !grid.wall[u] && hs[u] < Infinity) ratios.push(hs[u] / estimates(grid, u).h);
  const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
  const sd = Math.sqrt(ratios.reduce((a, b) => a + (b - mean) ** 2, 0) / ratios.length);
  return { mean, cv: sd / mean };
}

/** errorSpread averaged over the table's grids, per cost model */
export function ptsSpread(problems = PTS_PROBLEMS): { domain: EesDomain; mean: number; cv: number }[] {
  return (["life", "random"] as EesDomain[]).map((domain) => {
    let mean = 0;
    let cv = 0;
    for (let s = 0; s < problems; s++) {
      const e = errorSpread(eesGrid(domain, s));
      mean += e.mean;
      cv += e.cv;
    }
    return { domain, mean: r3(mean / problems), cv: r3(cv / problems) };
  });
}
