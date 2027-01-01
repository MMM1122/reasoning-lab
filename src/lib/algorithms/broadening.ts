/**
 * Iterative broadening (Ginsberg and Harvey, "Iterative broadening", Artificial Intelligence 55, 1992): a sequence of
 * depth-first searches with a breadth cutoff b = 2, 3, …; pass b tries at most the first b values (in the value
 * ordering) at every node. If a pass cuts no node off, it has searched the whole tree, and a failure is final.
 *
 * The node visits the same depth-first backtracking as `lds.ts` would make (forward checking, fixed variable order,
 * least constraining value with seeded tie-breaking), so the comparison isolates the breadth limit. Every pass starts
 * from the root and repeats the paths of the narrower passes, which the node counts include.
 */
import { children, ldsInstance, ldsSeed, narrow, setup, LDS_BUDGETS, LDS_PROBLEMS, LDS_SEEDS, type TreeStats } from "./lds";
import { restartRun } from "./restarts";
import type { BinaryCsp } from "./breakout";

export interface PassStats {
  breadth: number;
  nodes: number;
  leaves: number;
  /** whether some node had more than `breadth` values left, so this pass did not search the whole tree */
  cut: boolean;
  /** nodes whose values were listed (expanded), and how many of them had more than `breadth` values left */
  expanded: number;
  cutNodes: number;
}

export function ibSearch(csp: BinaryCsp, seed: number, budget: number, order?: number[], first = 2): TreeStats & { passes: PassStats[]; breadth?: number } {
  const ctx = setup(csp, seed, budget, order);
  const a = Array(csp.n).fill(-1);
  let expanded = 0;
  let cutNodes = 0;
  const go = (i: number, dom: number[][], b: number): boolean => {
    if (i === csp.n) return true;
    const ch = children(ctx, i, dom);
    expanded++;
    if (ch.length > b) cutNodes++;
    for (const c of ch.slice(0, b)) {
      if (ctx.nodes >= ctx.budget) return false;
      ctx.nodes++;
      a[ctx.order[i]] = c.v;
      if (c.dead) {
        ctx.leaves++;
        continue;
      }
      if (i + 1 === csp.n) ctx.leaves++;
      if (go(i + 1, narrow(ctx, i, dom, c.v), b)) return true;
    }
    a[ctx.order[i]] = -1;
    return false;
  };
  const dom = Array.from({ length: csp.n }, () => Array.from({ length: csp.size }, (_, d) => d));
  const passes: PassStats[] = [];
  for (let b = Math.max(1, first); ; b++) {
    expanded = 0;
    cutNodes = 0;
    const n0 = ctx.nodes;
    const l0 = ctx.leaves;
    const found = go(0, dom, b);
    const cut = cutNodes > 0;
    passes.push({ breadth: b, nodes: ctx.nodes - n0, leaves: ctx.leaves - l0, cut, expanded, cutNodes });
    if (found) return { nodes: ctx.nodes, leaves: ctx.leaves, solution: a.slice(), exhausted: false, passes, breadth: b };
    if (ctx.nodes >= budget) return { nodes: ctx.nodes, leaves: ctx.leaves, solution: null, exhausted: true, passes };
    if (!cut) return { nodes: ctx.nodes, leaves: ctx.leaves, solution: null, exhausted: false, passes };
  }
}


export const IB_METHODS = ["ib", "random", "doubling"] as const;
export type IbMethod = (typeof IB_METHODS)[number];

/** Nodes to a solution (Infinity if none within the largest budget): iterative broadening on the discrepancy table's
 * instances and heuristics, or one run / doubling restarts of the randomised-order backtracking from `restarts.ts`. */
export function ibMethodNodes(method: IbMethod, problem: string, s: number, budget = LDS_BUDGETS[LDS_BUDGETS.length - 1]): number {
  if (method === "ib") {
    const { csp, order } = ldsInstance(problem, s);
    const r = ibSearch(csp, ldsSeed(s), budget, order);
    return r.solution ? r.nodes : Infinity;
  }
  const r = restartRun(problem, s, method === "random" ? { kind: "none" } : { kind: "doubling", first: 100 }, budget);
  return r.solved ? r.total : Infinity;
}

export interface IbRow {
  problem: string;
  seeds: number;
  /** runs solved within each budget in LDS_BUDGETS, and median nodes of the runs solved within the largest */
  methods: { method: IbMethod; within: number[]; median: number | null }[];
  /** iterative broadening: solutions found in the pass with breadth 2 */
  breadth2: number;
  /** share of the nodes expanded in the breadth-2 passes that had a third value to cut off (three decimals) */
  cutShare: number;
}

export function ibRows(seeds = LDS_SEEDS): IbRow[] {
  return LDS_PROBLEMS.map((problem) => {
    let breadth2 = 0;
    let expanded = 0;
    let cutNodes = 0;
    for (let s = 0; s < seeds; s++) {
      const { csp, order } = ldsInstance(problem, s);
      const r = ibSearch(csp, ldsSeed(s), LDS_BUDGETS[LDS_BUDGETS.length - 1], order);
      if (r.breadth === 2) breadth2++;
      expanded += r.passes[0].expanded;
      cutNodes += r.passes[0].cutNodes;
    }
    return {
      problem,
      seeds,
      breadth2,
      cutShare: Math.round((1000 * cutNodes) / expanded) / 1000,
      methods: IB_METHODS.map((method) => {
        const nodes = Array.from({ length: seeds }, (_, s) => ibMethodNodes(method, problem, s));
        const solved = nodes.filter((x) => x < Infinity).sort((a, b) => a - b);
        return { method, within: LDS_BUDGETS.map((b) => nodes.filter((x) => x <= b).length), median: solved.length ? solved[Math.floor((solved.length - 1) / 2)] : null };
      }),
    };
  });
}
