/**
 * Constraint weighting for variable ordering (dom/wdeg), after Boussemart, Hemery, Lecoutre and Sais, "Boosting
 * systematic search by weighting constraints" (ECAI 2004).
 *
 * The search is chronological backtracking with forward checking: after assigning a value, every constraint to an
 * unassigned variable removes the values it forbids from that variable's domain, and an emptied domain is a dead end.
 * Values are tried in increasing order. Only the variable ordering differs:
 *
 *   lex     the lowest-numbered unassigned variable (a fixed order);
 *   dom     the smallest current domain (ties: lowest number);
 *   domdeg  the smallest |dom| / ddeg, where ddeg counts constraints to other unassigned variables;
 *   domwdeg the smallest |dom| / wdeg, where wdeg sums the weights of those constraints.
 *
 * Every constraint starts with weight 1, and its weight grows by 1 each time it empties a domain during forward
 * checking. The weights are kept for the whole search, including after backtracking, so constraints that keep
 * causing dead ends pull their variables to the front of the order. A variable with no constraint to another
 * unassigned variable comes last (its ratio counts as infinite).
 *
 * The instances are model-B random CSPs: a fixed number of constraints between distinct random pairs, each forbidding
 * a fixed number of value pairs. A hidden assignment is planted (no constraint forbids its values), so the random part
 * is satisfiable. "Core" instances add three variables, outside every random constraint, with x < y, y < z and z < x:
 * no assignment satisfies all three, so the whole instance is unsatisfiable, and a search that does not reach the
 * three core variables early explores the random part again and again before it can prove that. "Pigeon" instances
 * (used by mac.ts) add four variables instead, every pair required to differ and to stay below 3: arc consistency
 * cannot refute that core, because every remaining value has a support in every neighbour.
 */
import { mulberry32 } from "@/lib/random/rng";
import { queensCsp, type BinaryCsp } from "./breakout";

export type WdegHeuristic = "lex" | "dom" | "domdeg" | "domwdeg";
export const WDEG_HEURISTICS: WdegHeuristic[] = ["lex", "dom", "domdeg", "domwdeg"];

export interface WdegInstance {
  csp: BinaryCsp;
  /** the three core variables (x, y, z), or [] */
  core: number[];
}

/** Model-B random CSP on n variables with d values, m constraints, t forbidden pairs each, planted solution; with core, three extra variables in a cyclic order. */
export function randomWdegCsp(n: number, d: number, m: number, t: number, seed: number, core: boolean | "pigeon"): WdegInstance {
  const rng = mulberry32(seed);
  const coreSize = core === "pigeon" ? 4 : core ? 3 : 0;
  const total = n + coreSize;
  // the core variables sit at random positions among the total
  const ids = Array.from({ length: total }, (_, i) => i);
  for (let k = ids.length - 1; k > 0; k--) {
    const j = Math.floor(rng() * (k + 1));
    [ids[k], ids[j]] = [ids[j], ids[k]];
  }
  const coreVars = core ? ids.slice(n).sort((a, b) => a - b) : [];
  const randomVars = ids.slice(0, n).sort((a, b) => a - b);
  const hidden = Array.from({ length: total }, () => Math.floor(rng() * d));
  const pairs: [number, number][] = [];
  const forbidden: Set<number>[] = [];
  const seen = new Set<number>();
  let guard = 0;
  while (pairs.length < m && guard++ < 1000000) {
    const a = randomVars[Math.floor(rng() * n)];
    const b = randomVars[Math.floor(rng() * n)];
    if (a === b) continue;
    const [i, j] = a < b ? [a, b] : [b, a];
    if (seen.has(i * total + j)) continue;
    seen.add(i * total + j);
    const f = new Set<number>();
    while (f.size < t) {
      const x = Math.floor(rng() * d);
      const y = Math.floor(rng() * d);
      if (x === hidden[i] && y === hidden[j]) continue;
      f.add(x * d + y);
    }
    pairs.push([i, j]);
    forbidden.push(f);
  }
  const kinds: ("table" | "lt" | "gt" | "pigeon")[] = pairs.map(() => "table");
  if (core === "pigeon") {
    // four variables, every pair different and both below 3: arc consistent once values 3 and up are gone, yet four variables cannot take three values
    for (let a = 0; a < 4; a++)
      for (let b = a + 1; b < 4; b++) {
        pairs.push([coreVars[a], coreVars[b]]);
        forbidden.push(new Set());
        kinds.push("pigeon");
      }
  } else if (core) {
    // x < y, y < z and z < x; each pair is stored with the lower-numbered variable first
    const [x, y, z] = coreVars;
    pairs.push([x, y], [y, z], [x, z]);
    kinds.push("lt", "lt", "gt");
  }
  const violated = (c: number, a: number, b: number) => (kinds[c] === "lt" ? !(a < b) : kinds[c] === "gt" ? !(a > b) : kinds[c] === "pigeon" ? a === b || a >= 3 || b >= 3 : forbidden[c].has(a * d + b));
  return { csp: { name: core === "pigeon" ? "pigeon" : core ? "core" : "random", n: total, size: d, pairs, violated }, core: coreVars };
}

export interface WdegState {
  /** assignments tried */
  nodes: number;
  /** dead ends (a domain emptied by forward checking) */
  wipeouts: number;
  solution: number[] | null;
  /** true when the search finished (found a solution or proved there is none) within the budget */
  finished: boolean;
  /** the constraint weights at the end */
  weights: number[];
  /** the variable chosen at each node, in order, and the number of variables already assigned then (only when recording) */
  picks?: number[];
  depths?: number[];
  /** the assignment and domains when the search stopped (only when recording) */
  assignment?: number[];
  domains?: number[][];
  /** the variable chosen when the budget ran out, or −1 (only when recording) */
  next?: number;
}

interface Nb {
  u: number;
  c: number;
  first: boolean;
}

/** The variable each heuristic picks, given the current domains, assignment and weights. */
export function pickVariable(h: WdegHeuristic, dom: number[][], assigned: number[], nb: Nb[][], weights: number[]): number {
  let best = -1;
  let bestNum = 0;
  let bestDen = 0;
  for (let x = 0; x < dom.length; x++) {
    if (assigned[x] >= 0) continue;
    if (h === "lex") return x;
    const num = dom[x].length;
    let den = 1;
    if (h !== "dom") {
      den = 0;
      for (const e of nb[x]) if (assigned[e.u] < 0) den += h === "domdeg" ? 1 : weights[e.c];
    }
    if (best < 0) {
      best = x;
      bestNum = num;
      bestDen = den;
      continue;
    }
    // compare num / den with bestNum / bestDen; den 0 counts as infinite
    let better: boolean;
    if (den === 0 && bestDen === 0) better = num < bestNum;
    else if (den === 0) better = false;
    else if (bestDen === 0) better = true;
    else better = num * bestDen < bestNum * den;
    if (better) {
      best = x;
      bestNum = num;
      bestDen = den;
    }
  }
  return best;
}

export function neighbours(csp: BinaryCsp): Nb[][] {
  const nb: Nb[][] = Array.from({ length: csp.n }, () => []);
  csp.pairs.forEach(([i, j], c) => {
    nb[i].push({ u: j, c, first: true });
    nb[j].push({ u: i, c, first: false });
  });
  return nb;
}

export function wdegSearch(csp: BinaryCsp, h: WdegHeuristic, budget: number, record = false): WdegState {
  const nb = neighbours(csp);
  const weights = Array(csp.pairs.length).fill(1);
  const assigned = Array(csp.n).fill(-1);
  let nodes = 0;
  let wipeouts = 0;
  const picks: number[] = [];
  const depths: number[] = [];
  let stopDom: number[][] | null = null;
  let stopAssigned: number[] | null = null;
  let stopVar = -1;
  let out = false;
  const go = (dom: number[][], depth: number): boolean => {
    if (depth === csp.n) return true;
    const x = pickVariable(h, dom, assigned, nb, weights);
    for (const v of dom[x]) {
      if (nodes >= budget) {
        out = true;
        if (record && !stopDom) {
          stopDom = dom.map((d) => d.slice());
          stopAssigned = assigned.slice();
          stopVar = x;
        }
        return false;
      }
      nodes++;
      if (record) {
        picks.push(x);
        depths.push(depth);
      }
      assigned[x] = v;
      const next = dom.slice();
      next[x] = [v];
      let dead = false;
      for (const e of nb[x]) {
        if (assigned[e.u] >= 0) continue;
        const kept = dom[e.u].filter((y) => !(e.first ? csp.violated(e.c, v, y) : csp.violated(e.c, y, v)));
        if (!kept.length) {
          weights[e.c]++;
          wipeouts++;
          dead = true;
          break;
        }
        next[e.u] = kept;
      }
      if (!dead && go(next, depth + 1)) return true;
      assigned[x] = -1;
      if (out) return false;
    }
    return false;
  };
  const dom0 = Array.from({ length: csp.n }, () => Array.from({ length: csp.size }, (_, d) => d));
  const found = go(dom0, 0);
  const solution = found ? assigned.slice() : null;
  const res: WdegState = { nodes, wipeouts, solution, finished: found || !out, weights };
  if (record) {
    res.picks = picks;
    res.depths = depths;
    res.assignment = stopAssigned ?? assigned.slice();
    res.domains = stopDom ?? dom0;
    res.next = stopVar;
  }
  return res;
}

export const WDEG_SEED = 190000;
export const WDEG_BUDGET = 100000;
export const WDEG_SEEDS = 30;
export const WDEG_N = 40;
export const WDEG_D = 8;
export const WDEG_M = 120;
export const WDEG_T = 30;
export const WDEG_PROBLEMS = ["random", "core", "queens30", "queens60"];

export function wdegInstance(problem: string, s: number): WdegInstance {
  if (problem.startsWith("queens")) return { csp: queensCsp(Number(problem.slice(6))), core: [] };
  return randomWdegCsp(WDEG_N, WDEG_D, WDEG_M, WDEG_T, WDEG_SEED + 1000 * s + 1, problem === "pigeon" ? "pigeon" : problem === "core");
}

export interface WdegRow {
  problem: string;
  heuristic: WdegHeuristic;
  seeds: number;
  /** runs finished within the budget */
  finished: number;
  /** median nodes (unfinished runs count as the budget) */
  median: number;
  /** mean nodes over the finished runs, or null */
  mean: number | null;
  /** core instances: over all runs, the mean number of variables already assigned when a core variable is chosen; otherwise null */
  coreDepth: number | null;
}

/** the node (1-based) at which a core variable is first chosen, or null if never within the budget */
export function firstCorePick(inst: WdegInstance, h: WdegHeuristic, budget = WDEG_BUDGET): number | null {
  const r = wdegSearch(inst.csp, h, budget, true);
  const k = r.picks!.findIndex((x) => inst.core.includes(x));
  return k < 0 ? null : k + 1;
}

export function wdegRows(seeds = WDEG_SEEDS, budget = WDEG_BUDGET): WdegRow[] {
  const rows: WdegRow[] = [];
  for (const problem of WDEG_PROBLEMS) {
    const runs = problem.startsWith("queens") ? 1 : seeds;
    for (const heuristic of WDEG_HEURISTICS) {
      const insts = Array.from({ length: runs }, (_, s) => wdegInstance(problem, s));
      const res = insts.map((inst) => wdegSearch(inst.csp, heuristic, budget, problem === "core"));
      let corePicks = 0;
      let coreDepths = 0;
      if (problem === "core")
        res.forEach((r, s) =>
          r.picks!.forEach((x, k) => {
            if (!insts[s].core.includes(x)) return;
            corePicks++;
            coreDepths += r.depths![k];
          }),
        );
      const nodes = res.map((r) => (r.finished ? r.nodes : budget)).sort((a, b) => a - b);
      const fin = res.filter((r) => r.finished);
      rows.push({
        problem,
        heuristic,
        seeds: runs,
        finished: fin.length,
        median: nodes[Math.floor((runs - 1) / 2)],
        mean: fin.length ? Math.round(fin.reduce((a, r) => a + r.nodes, 0) / fin.length) : null,
        coreDepth: problem === "core" ? Math.round((10 * coreDepths) / corePicks) / 10 : null,
      });
    }
  }
  return rows;
}
