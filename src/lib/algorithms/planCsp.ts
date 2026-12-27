/**
 * Planning as a constraint satisfaction problem (as in Poole and Mackworth): fix a horizon k and ask for a plan of exactly
 * k actions, one per step.
 *
 * Variables   f@t  (true / false) for every fact f and time t = 0 … k
 *             A@t  (one of the actions) for every step t = 0 … k − 1
 * Constraints initial     f@0 is fixed by the initial state                      (unary)
 *             goal        g@k = true for every goal fact g                        (unary)
 *             precondition for each step t and each fact p that some action needs:
 *                         A@t = a with p ∈ pre(a) → p@t = true                    (binary: A@t, p@t)
 *             successor   for each step t and fact f:
 *                         f@t+1 = true if A@t adds f, false if it deletes f, and f@t otherwise (the frame condition)
 *                                                                                 (ternary: A@t, f@t, f@t+1)
 * The horizon starts at 0 and grows until the CSP has a solution; since each step holds exactly one action, the first
 * solvable horizon is the length of the shortest sequential plan.
 *
 * The solver is backtracking with forward checking (a constraint with one unassigned variable left prunes that
 * variable's domain) and minimum remaining values, ties to the earlier variable; action variables come first in the list.
 * Values are tried in domain order: false before true, and actions in the problem's order.
 */
import { packageDelivery, keyAndDoor, robotNavigation, sussmanAnomaly, type PlanningProblem } from "./planning";

export interface PcVar {
  name: string;
  domain: string[];
}

export interface PcConstraint {
  kind: "initial" | "goal" | "precondition" | "successor";
  scope: number[];
  test: (vals: string[]) => boolean;
}

export interface PlanCsp {
  facts: string[];
  horizon: number;
  vars: PcVar[];
  constraints: PcConstraint[];
  factVar: (f: string, t: number) => number;
  actionVar: (t: number) => number;
}

export function factsOf(p: PlanningProblem): string[] {
  const s = new Set<string>([...p.init, ...p.goal]);
  for (const a of p.actions) for (const f of [...a.pre, ...a.add, ...a.del]) s.add(f);
  return [...s];
}

export function planCsp(p: PlanningProblem, horizon: number): PlanCsp {
  const facts = factsOf(p);
  const names = p.actions.map((a) => a.name);
  const vars: PcVar[] = [];
  for (let t = 0; t < horizon; t++) vars.push({ name: `A@${t}`, domain: names.slice() });
  const fv = new Map<string, number>();
  for (let t = 0; t <= horizon; t++)
    for (const f of facts) {
      fv.set(`${f}@${t}`, vars.length);
      vars.push({ name: `${f}@${t}`, domain: ["F", "T"] });
    }
  const factVar = (f: string, t: number) => fv.get(`${f}@${t}`)!;
  const actionVar = (t: number) => t;
  const byName = new Map(p.actions.map((a) => [a.name, a]));
  const constraints: PcConstraint[] = [];
  const init = new Set(p.init);
  for (const f of facts) constraints.push({ kind: "initial", scope: [factVar(f, 0)], test: ([v]) => v === (init.has(f) ? "T" : "F") });
  for (const g of p.goal) constraints.push({ kind: "goal", scope: [factVar(g, horizon)], test: ([v]) => v === "T" });
  const needed = facts.filter((f) => p.actions.some((a) => a.pre.includes(f)));
  for (let t = 0; t < horizon; t++) {
    for (const f of needed) constraints.push({ kind: "precondition", scope: [actionVar(t), factVar(f, t)], test: ([a, v]) => !byName.get(a)!.pre.includes(f) || v === "T" });
    for (const f of facts)
      constraints.push({
        kind: "successor",
        scope: [actionVar(t), factVar(f, t), factVar(f, t + 1)],
        test: ([a, now, next]) => {
          const act = byName.get(a)!;
          return next === (act.add.includes(f) ? "T" : act.del.includes(f) ? "F" : now);
        },
      });
  }
  return { facts, horizon, vars, constraints, factVar, actionVar };
}

export interface PcSolve {
  solution: string[] | null;
  /** assignments tried */
  nodes: number;
  /** values removed by forward checking */
  pruned: number;
}

export function solvePlanCsp(csp: PlanCsp, cap = 200000): PcSolve {
  const n = csp.vars.length;
  const byVar: number[][] = Array.from({ length: n }, () => []);
  csp.constraints.forEach((c, i) => c.scope.forEach((v) => byVar[v].push(i)));
  const domains = csp.vars.map((v) => v.domain.slice());
  const value: (string | undefined)[] = new Array(n);
  let nodes = 0,
    pruned = 0;
  const holds = (c: PcConstraint) => c.test(c.scope.map((v) => value[v]!));
  // unary constraints restrict the domains before search
  for (const c of csp.constraints)
    if (c.scope.length === 1) {
      const v = c.scope[0];
      const before = domains[v].length;
      domains[v] = domains[v].filter((x) => c.test([x]));
      pruned += before - domains[v].length;
    }
  if (domains.some((d) => d.length === 0)) return { solution: null, nodes, pruned };
  const rec = (): boolean => {
    let pick = -1;
    for (let v = 0; v < n; v++) if (value[v] === undefined && (pick < 0 || domains[v].length < domains[pick].length)) pick = v;
    if (pick < 0) return true;
    for (const x of domains[pick]) {
      if (nodes >= cap) return false;
      nodes++;
      value[pick] = x;
      if (byVar[pick].every((ci) => csp.constraints[ci].scope.some((v) => value[v] === undefined) || holds(csp.constraints[ci]))) {
        // forward checking: constraints left with one unassigned variable prune it
        const saved: [number, string[]][] = [];
        let wipeout = false;
        for (const ci of byVar[pick]) {
          const c = csp.constraints[ci];
          const open = c.scope.filter((v) => value[v] === undefined);
          if (open.length !== 1) continue;
          const u = open[0];
          const keep = domains[u].filter((y) => {
            value[u] = y;
            const ok = holds(c);
            value[u] = undefined;
            return ok;
          });
          if (keep.length < domains[u].length) {
            saved.push([u, domains[u]]);
            pruned += domains[u].length - keep.length;
            domains[u] = keep;
            if (!keep.length) {
              wipeout = true;
              break;
            }
          }
        }
        if (!wipeout && rec()) return true;
        for (let i = saved.length - 1; i >= 0; i--) domains[saved[i][0]] = saved[i][1];
      }
      value[pick] = undefined;
    }
    return false;
  };
  const ok = rec();
  return { solution: ok ? (value as string[]) : null, nodes, pruned };
}

export interface HorizonTry {
  horizon: number;
  variables: number;
  constraints: number;
  byKind: Record<PcConstraint["kind"], number>;
  solvable: boolean;
  nodes: number;
  pruned: number;
  /** the plan, when solvable */
  plan: string[] | null;
  /** fact values at each time, when solvable: values[t][i] for fact i */
  states: boolean[][] | null;
}

export function tryHorizon(p: PlanningProblem, horizon: number): HorizonTry {
  const csp = planCsp(p, horizon);
  const r = solvePlanCsp(csp);
  const byKind = { initial: 0, goal: 0, precondition: 0, successor: 0 };
  for (const c of csp.constraints) byKind[c.kind]++;
  const sol = r.solution;
  return {
    horizon,
    variables: csp.vars.length,
    constraints: csp.constraints.length,
    byKind,
    solvable: sol !== null,
    nodes: r.nodes,
    pruned: r.pruned,
    plan: sol ? Array.from({ length: horizon }, (_, t) => sol[csp.actionVar(t)]) : null,
    states: sol ? Array.from({ length: horizon + 1 }, (_, t) => csp.facts.map((f) => sol[csp.factVar(f, t)] === "T")) : null,
  };
}

/** Horizons 0, 1, 2, … until the first solvable one (at most maxHorizon). */
export function raiseHorizon(p: PlanningProblem, maxHorizon = 10): HorizonTry[] {
  const out: HorizonTry[] = [];
  for (let k = 0; k <= maxHorizon; k++) {
    const r = tryHorizon(p, k);
    out.push(r);
    if (r.solvable) break;
  }
  return out;
}

export const PLAN_CSP_PRESETS = ["sussman", "robot", "key", "delivery"] as const;
export type PlanCspPreset = (typeof PLAN_CSP_PRESETS)[number];
export function planCspProblem(k: PlanCspPreset): PlanningProblem {
  return k === "sussman" ? sussmanAnomaly() : k === "robot" ? robotNavigation() : k === "key" ? keyAndDoor() : packageDelivery();
}
