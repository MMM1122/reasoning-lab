/**
 * Tree-structured CSPs and cutset conditioning. When the constraint graph has no cycles, making every arc
 * parent ← child consistent from the leaves up (directed arc consistency) guarantees that values can then be assigned
 * from the root down without ever backtracking, in time linear in the number of variables (times d² checks per arc).
 * A graph with cycles can be turned into a tree by fixing the values of a cycle cutset.
 */
import { activeConstraints, australia, constraintsBetween, check, revise, solveCSP, type CSP } from "./csp";

export type TreeStep =
  | { kind: "revise"; parent: string; child: string; removed: string[]; checks: number; domains: Record<string, string[]> }
  | { kind: "wipeout"; variable: string; domains: Record<string, string[]> }
  | { kind: "assign"; variable: string; value: string; parent: string | null; checks: number; domains: Record<string, string[]> };

export interface TreeResult {
  /** false when the active constraints contain a cycle */
  tree: boolean;
  /** a cycle found when tree is false, as a list of variables */
  cycle: string[];
  /** variables in the order they are reached from the roots (parents before children) */
  order: string[];
  parent: Record<string, string | null>;
  steps: TreeStep[];
  solution: Record<string, string> | null;
  checks: number;
  /** always 0 for a tree: the point of the method */
  backtracks: number;
}

const copy = (d: Record<string, string[]>) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.slice()]));

/** Neighbours in the graph of active constraints. */
function adjacency(csp: CSP): Record<string, string[]> {
  const adj: Record<string, string[]> = Object.fromEntries(csp.variables.map((v) => [v, []]));
  for (const c of activeConstraints(csp)) {
    const [a, b] = c.scope;
    if (!adj[a].includes(b)) adj[a].push(b);
    if (!adj[b].includes(a)) adj[b].push(a);
  }
  return adj;
}

/** Breadth-first order from the roots (first the given root, then the first unreached variable of each other component). */
function forest(csp: CSP, root?: string): { order: string[]; parent: Record<string, string | null>; cycle: string[] } {
  const adj = adjacency(csp);
  const parent: Record<string, string | null> = {};
  const order: string[] = [];
  const starts = root ? [root, ...csp.variables.filter((v) => v !== root)] : csp.variables;
  for (const s of starts) {
    if (s in parent) continue;
    parent[s] = null;
    const queue = [s];
    while (queue.length) {
      const x = queue.shift()!;
      order.push(x);
      for (const y of adj[x]) {
        if (y === parent[x]) continue;
        if (y in parent) {
          // a non-tree edge closes a cycle: walk both ends up to their common ancestor
          const up = (v: string) => {
            const p: string[] = [];
            for (let u: string | null = v; u !== null; u = parent[u]) p.push(u);
            return p;
          };
          const px = up(x);
          const py = up(y);
          const common = px.find((v) => py.includes(v))!;
          return { order, parent, cycle: [...px.slice(0, px.indexOf(common) + 1), ...py.slice(0, py.indexOf(common)).reverse()] };
        }
        parent[y] = x;
        queue.push(y);
      }
    }
  }
  return { order, parent, cycle: [] };
}

/** Solve a tree-structured CSP: directed arc consistency from the leaves up, then backtrack-free assignment from the root down. */
export function solveTree(csp: CSP, root?: string, initialDomains?: Record<string, string[]>): TreeResult {
  const { order, parent, cycle } = forest(csp, root);
  const empty: TreeResult = { tree: false, cycle, order, parent, steps: [], solution: null, checks: 0, backtracks: 0 };
  if (cycle.length) return empty;
  const domains = copy(initialDomains ?? csp.domains);
  const steps: TreeStep[] = [];
  let checks = 0;
  for (const x of csp.variables) {
    if (!domains[x].length) {
      steps.push({ kind: "wipeout", variable: x, domains: copy(domains) });
      return { ...empty, tree: true, steps };
    }
  }
  for (let i = order.length - 1; i > 0; i--) {
    const child = order[i];
    const p = parent[child];
    if (p === null) continue;
    const r = revise(csp, domains, p, child);
    checks += r.checks;
    domains[p] = r.kept;
    steps.push({ kind: "revise", parent: p, child, removed: r.removed, checks: r.checks, domains: copy(domains) });
    if (!domains[p].length) {
      steps.push({ kind: "wipeout", variable: p, domains: copy(domains) });
      return { ...empty, tree: true, steps, checks };
    }
  }
  const solution: Record<string, string> = {};
  for (const x of order) {
    const p = parent[x];
    let c = 0;
    let value = domains[x][0];
    if (p !== null) {
      const cs = constraintsBetween(csp, p, x);
      value = domains[x].find((v) => {
        c++;
        return cs.every((k) => check(k, p, solution[p], x, v));
      })!;
    }
    checks += c;
    solution[x] = value;
    steps.push({ kind: "assign", variable: x, value, parent: p, checks: c, domains: copy(domains) });
  }
  return { tree: true, cycle: [], order, parent, steps, solution, checks, backtracks: 0 };
}

/** Tree-structured examples. */
export function orderingChain(n = 4): CSP {
  const vars = Array.from({ length: n }, (_, i) => `X${i + 1}`);
  const dom = Array.from({ length: n }, (_, i) => String(i + 1));
  return {
    variables: vars,
    domains: Object.fromEntries(vars.map((v) => [v, dom.slice()])),
    constraints: vars.slice(1).map((v, i) => ({ id: `${vars[i]}<${v}`, scope: [vars[i], v] as [string, string], relation: { kind: "lt" as const }, label: `${vars[i]} < ${v}`, active: true })),
  };
}

/** The Australia map with every constraint on South Australia switched off: what is left is a tree (plus Tasmania). */
export function australiaWithoutSA(colors = ["red", "green", "blue"]): CSP {
  const a = australia(colors);
  return { ...a, variables: a.variables.filter((v) => v !== "SA"), domains: Object.fromEntries(Object.entries(a.domains).filter(([k]) => k !== "SA")), constraints: a.constraints.filter((c) => !c.scope.includes("SA")) };
}

export const TREE_PROBLEMS = {
  chain: { make: () => orderingChain(4), root: "X1" },
  noSA: { make: () => australiaWithoutSA(), root: "WA" },
  australia: { make: () => australia(), root: "WA" },
} as const;

export interface CutsetResult {
  cutset: string;
  /** values of the cutset variable tried, in order, and whether the rest then had a solution */
  tries: { value: string; pruned: number; solved: boolean; checks: number }[];
  solution: Record<string, string> | null;
  checks: number;
}

/**
 * Cutset conditioning with a one-variable cutset: for each value of `cutset`, remove the values of its neighbours that
 * conflict with it, then solve the rest, which must be a tree, with solveTree. Stops at the first solution.
 */
export function cutsetConditioning(csp: CSP, cutset: string): CutsetResult {
  const rest: CSP = { variables: csp.variables.filter((v) => v !== cutset), domains: Object.fromEntries(Object.entries(csp.domains).filter(([k]) => k !== cutset)), constraints: csp.constraints.filter((c) => !c.scope.includes(cutset)) };
  const tries: CutsetResult["tries"] = [];
  let checks = 0;
  for (const value of csp.domains[cutset]) {
    let c = 0;
    let pruned = 0;
    const doms = copy(rest.domains);
    for (const x of rest.variables) {
      const cs = constraintsBetween(csp, cutset, x);
      if (!cs.length) continue;
      doms[x] = doms[x].filter((v) => {
        c++;
        const ok = cs.every((k) => check(k, cutset, value, x, v));
        if (!ok) pruned++;
        return ok;
      });
    }
    const r = solveTree(rest, undefined, doms);
    if (!r.tree) throw new Error("the rest is not a tree");
    c += r.checks;
    checks += c;
    tries.push({ value, pruned, solved: r.solution !== null, checks: c });
    if (r.solution) return { cutset, tries, solution: { [cutset]: value, ...r.solution }, checks };
  }
  return { cutset, tries, solution: null, checks };
}

const permutations = (a: string[]): string[][] => (a.length <= 1 ? [a] : a.flatMap((x, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])));
const plain = (csp: CSP) => solveCSP(csp, { forwardChecking: false, mrv: false, degree: false, lcv: false, ac3First: false, recordFrames: false });

export interface Spread {
  min: number;
  median: number;
  max: number;
  mean: number;
}
const spread = (xs: number[]): Spread => {
  const y = [...xs].sort((a, b) => a - b);
  return { min: y[0], median: y[Math.floor(y.length / 2)], max: y[y.length - 1], mean: y.reduce((a, b) => a + b, 0) / y.length };
};

/** Orders (of 5,040) where cutset conditioning on SA uses fewer checks than plain backtracking, by number of colours, as cutsetComparison counts them. */
export const CUTSET_FEWER_RECORDED: Record<number, number> = { 3: 1106, 2: 2856 };

export interface CutsetRow {
  colors: number;
  solvable: boolean;
  /** plain chronological backtracking (no forward checking, no ordering heuristics) in the map's usual variable order */
  backtracking: { checks: number; assignments: number; backtracks: number };
  /** cutset conditioning on South Australia in the usual order */
  cutset: CutsetResult;
  /** constraint checks over all 5,040 variable orders */
  orders: { total: number; backtracking: Spread; backtracks: Spread; cutset: Spread; cutsetFewer: number };
}

/** Plain backtracking against cutset conditioning on South Australia, with 2 and 3 colours, in the usual order and over every variable order. */
export function cutsetComparison(colorCounts = [3, 2]): CutsetRow[] {
  const COLORS = ["red", "green", "blue", "yellow"];
  return colorCounts.map((k) => {
    const base = australia(COLORS.slice(0, k));
    const bt = plain(base);
    const btChecks: number[] = [];
    const btBack: number[] = [];
    const cut: number[] = [];
    let fewer = 0;
    for (const order of permutations(base.variables)) {
      const csp = { ...base, variables: order };
      const b = plain(csp);
      const c = cutsetConditioning(csp, "SA").checks;
      btChecks.push(b.checks);
      btBack.push(b.backtracks);
      cut.push(c);
      if (c < b.checks) fewer++;
    }
    return {
      colors: k,
      solvable: bt.solution !== null,
      backtracking: { checks: bt.checks, assignments: bt.assignments, backtracks: bt.backtracks },
      cutset: cutsetConditioning(base, "SA"),
      orders: { total: cut.length, backtracking: spread(btChecks), backtracks: spread(btBack), cutset: spread(cut), cutsetFewer: fewer },
    };
  });
}
