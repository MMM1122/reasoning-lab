/**
 * Constraint optimisation: hard constraints that must hold, and soft constraints that add a cost when violated.
 * The goal is a complete assignment satisfying every hard constraint with the lowest total soft cost, found by
 * depth-first branch and bound (DFBnB): search like backtracking, keep the best complete solution so far (the
 * incumbent), and prune any partial assignment whose cost so far, plus a lower bound on the cost still to come,
 * cannot beat the incumbent.
 */
import { mulberry32 } from "@/lib/random/rng";

export interface SoftConstraint {
  /** One or two variable indices. */
  scope: number[];
  /** Cost of the constraint for the values of its scope, in scope order. */
  cost: (vals: number[]) => number;
  label: string;
}
export interface SoftCsp {
  names: string[];
  domain: string[];
  /** Pairs that may not take the same value. */
  hard: [number, number][];
  soft: SoftConstraint[];
}

export type BnbMode = "all" | "bnb" | "bound";

export interface BnbEvent {
  kind: "assign" | "hard" | "prune" | "solution" | "best";
  assignment: number[];
  /** Cost of the soft constraints whose variables are all assigned. */
  g: number;
  /** Lower bound on the cost of the remaining soft constraints (0 unless mode is "bound"). */
  h: number;
  incumbent: number;
}
export interface BnbResult {
  best: number[] | null;
  bestCost: number;
  /** Partial assignments generated (each value tried for a variable counts once). */
  nodes: number;
  solutions: number;
  events: BnbEvent[];
}

export function totalCost(p: SoftCsp, a: number[]): number {
  return p.soft.reduce((s, c) => s + c.cost(c.scope.map((v) => a[v])), 0);
}
export const consistent = (p: SoftCsp, a: number[]) => p.hard.every(([x, y]) => a[x] === undefined || a[y] === undefined || a[x] !== a[y]);

/**
 * Variables are assigned in index order, values in domain order. Mode "all" never prunes on cost (it must see every
 * consistent complete assignment); "bnb" prunes when the cost so far g reaches the incumbent; "bound" prunes when
 * g + h reaches it, where h sums, over each soft constraint not yet fully assigned, its cheapest cost given the values
 * already fixed (each constraint minimised on its own, so the sum never overestimates).
 */
export function branchAndBound(p: SoftCsp, mode: BnbMode, maxEvents = 4000): BnbResult {
  const n = p.names.length;
  const d = p.domain.length;
  let best: number[] | null = null;
  let bestCost = Infinity;
  let nodes = 0;
  let solutions = 0;
  const events: BnbEvent[] = [];
  const log = (e: BnbEvent) => {
    if (events.length < maxEvents) events.push(e);
  };
  const costs = (a: number[], k: number) => {
    let g = 0;
    let h = 0;
    for (const c of p.soft) {
      const done = c.scope.every((v) => v < k);
      if (done) g += c.cost(c.scope.map((v) => a[v]));
      else if (mode === "bound") {
        const free = c.scope.filter((v) => v >= k);
        let m = Infinity;
        for (let x = 0; x < d ** free.length; x++) {
          const vals = c.scope.map((v) => (v < k ? a[v] : Math.floor(x / d ** free.indexOf(v)) % d));
          m = Math.min(m, c.cost(vals));
        }
        h += m;
      }
    }
    return { g, h };
  };
  const go = (a: number[], k: number) => {
    if (k === n) {
      solutions++;
      const { g } = costs(a, k);
      log({ kind: "solution", assignment: [...a], g, h: 0, incumbent: bestCost });
      if (g < bestCost) {
        bestCost = g;
        best = [...a];
        log({ kind: "best", assignment: [...a], g, h: 0, incumbent: bestCost });
      }
      return;
    }
    for (let v = 0; v < d; v++) {
      const b = [...a];
      b[k] = v;
      nodes++;
      if (!consistent(p, b)) {
        log({ kind: "hard", assignment: b, g: 0, h: 0, incumbent: bestCost });
        continue;
      }
      const { g, h } = costs(b, k + 1);
      if (mode !== "all" && g + h >= bestCost) {
        log({ kind: "prune", assignment: b, g, h, incumbent: bestCost });
        continue;
      }
      log({ kind: "assign", assignment: b, g, h, incumbent: bestCost });
      go(b, k + 1);
    }
  };
  go([], 0);
  return { best, bestCost, nodes, solutions, events };
}

/** Six courses into four exam slots (Mon AM, Mon PM, Tue AM, Tue PM): shared students forbid some clashes, and preferences cost points. */
export function examSchedule(): SoftCsp {
  const day = (s: number) => (s < 2 ? 0 : 1);
  return {
    names: ["Algebra", "Biology", "Chemistry", "Drama", "English", "French"],
    domain: ["Mon AM", "Mon PM", "Tue AM", "Tue PM"],
    hard: [
      [0, 1],
      [0, 2],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [1, 5],
    ],
    soft: [
      { scope: [0], cost: ([a]) => (a % 2 === 1 ? 2 : 0), label: "algebraMorning" },
      { scope: [3], cost: ([x]) => (day(x) === 0 ? 3 : 0), label: "dramaTuesday" },
      { scope: [1, 2], cost: ([b, c]) => (day(b) === day(c) ? 4 : 0), label: "bioChemDays" },
      { scope: [3, 4], cost: ([x, e]) => (e < x ? 2 : 0), label: "englishAfterDrama" },
      { scope: [5], cost: ([f]) => [5, 2, 1, 3][f], label: "frenchSlot" },
      { scope: [0, 5], cost: ([a, f]) => (day(a) === day(f) ? 1 : 0), label: "algebraFrenchDays" },
      { scope: [1], cost: ([b]) => (day(b) === 1 ? 3 : 0), label: "biologyMonday" },
      { scope: [2], cost: ([c]) => (day(c) === 1 ? 3 : 0), label: "chemistryMonday" },
      { scope: [4], cost: ([e]) => (e % 2 === 1 ? 2 : 0), label: "englishMorning" },
    ],
  };
}

/** A random problem: n variables with domain d, hard "not equal" constraints with probability pHard per pair, and random costs. */
export function randomSoftCsp(n: number, d: number, seed: number, pHard = 0.25, pSoft = 0.3): SoftCsp {
  const rng = mulberry32(seed);
  const hard: [number, number][] = [];
  const soft: SoftConstraint[] = [];
  for (let i = 0; i < n; i++) {
    const t = Array.from({ length: d }, () => Math.floor(rng() * 4));
    soft.push({ scope: [i], cost: ([x]) => t[x], label: `u${i}` });
  }
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      if (rng() < pHard) hard.push([i, j]);
      else if (rng() < pSoft) {
        const t = Array.from({ length: d * d }, () => Math.floor(rng() * 4));
        soft.push({ scope: [i, j], cost: ([x, y]) => t[x * d + y], label: `b${i}_${j}` });
      }
    }
  return { names: Array.from({ length: n }, (_, i) => `X${i + 1}`), domain: Array.from({ length: d }, (_, i) => String(i + 1)), hard, soft };
}

export const BNB_SIZES = [6, 8, 10, 12];
export const BNB_SEEDS = 20;
export interface BnbRow {
  n: number;
  /** Mean partial assignments generated by each mode over the seeds (all reach the same optimum). */
  all: number;
  bnb: number;
  bound: number;
}
export function bnbTable(): BnbRow[] {
  return BNB_SIZES.map((n) => {
    const sum = { all: 0, bnb: 0, bound: 0 };
    for (let s = 1; s <= BNB_SEEDS; s++) {
      const p = randomSoftCsp(n, 4, s * 101 + n);
      for (const m of ["all", "bnb", "bound"] as const) sum[m] += branchAndBound(p, m, 0).nodes;
    }
    return { n, all: Math.round(sum.all / BNB_SEEDS), bnb: Math.round(sum.bnb / BNB_SEEDS), bound: Math.round(sum.bound / BNB_SEEDS) };
  });
}
