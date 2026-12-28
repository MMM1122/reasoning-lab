/**
 * Elimination orders for variable elimination. The order does not change the answer, only the work: eliminating a
 * variable multiplies every factor that mentions it, so the new factor's variables are the eliminated variable and all
 * its current neighbours in the interaction graph (variables that share a factor).
 *
 * Orders compared:
 *   default     reverse topological order (what the Bayesian network lab uses)
 *   minDegree   greedy: next, the hidden variable with the fewest current neighbours
 *   minFill     greedy: next, the hidden variable whose elimination adds the fewest new edges between its neighbours
 *   maxDegree   greedy the wrong way round: the hidden variable with the most neighbours (a deliberately bad order)
 *   best        an order with the smallest possible largest factor, found exactly by dynamic programming over subsets
 * Greedy ties go to the variable that comes first in the network's node list.
 */
import { makeNode, topologicalOrder, variableElimination, type Assignment, type BayesNet, type VEResult } from "./bayes";
import { BN_PRESETS } from "@/data/presets/bayes";

export type OrderKey = "default" | "minDegree" | "minFill" | "maxDegree" | "best";
export const ORDER_KEYS: OrderKey[] = ["default", "minDegree", "minFill", "maxDegree", "best"];

export interface ElimCase {
  key: "burglary" | "credit" | "star" | "ladder" | "grid";
  net: BayesNet;
  query: string;
  evidence: Assignment;
}

/** A hub with eight children: C1…C8 each depend only on Hub. */
function starNet(): BayesNet {
  const kids = Array.from({ length: 8 }, (_, i) => makeNode(`C${i + 1}`, ["Hub"], [0.1 + 0.05 * i, 0.7 - 0.05 * i], 10 + 11 * i, 50));
  return { nodes: [makeNode("Hub", [], [0.4], 50, 12), ...kids] };
}

/** Two chains X1→…→X6 and Y1→…→Y6 joined by rungs Xi→Yi. */
function ladderNet(): BayesNet {
  const nodes = [];
  for (let i = 1; i <= 6; i++) nodes.push(makeNode(`X${i}`, i === 1 ? [] : [`X${i - 1}`], i === 1 ? [0.5] : [0.3, 0.8], 10 + 16 * i, 15));
  for (let i = 1; i <= 6; i++) nodes.push(makeNode(`Y${i}`, i === 1 ? ["X1"] : [`X${i}`, `Y${i - 1}`], i === 1 ? [0.2, 0.7] : [0.1, 0.5, 0.6, 0.9], 10 + 16 * i, 45));
  return { nodes };
}

/** A 3 × 4 grid: each cell depends on the cell above it and the cell to its left. */
function gridNet(): BayesNet {
  const nodes = [];
  for (let r = 1; r <= 3; r++)
    for (let c = 1; c <= 4; c++) {
      const parents = [...(r > 1 ? [`G${r - 1}${c}`] : []), ...(c > 1 ? [`G${r}${c - 1}`] : [])];
      const cpt = parents.length === 0 ? [0.3] : parents.length === 1 ? [0.25, 0.75] : [0.1, 0.45, 0.55, 0.9];
      nodes.push(makeNode(`G${r}${c}`, parents, cpt, 12 + 22 * (c - 1), 12 + 25 * (r - 1)));
    }
  return { nodes };
}

const preset = (id: string) => BN_PRESETS.find((p) => p.id === id)!.net;

export const ELIM_CASES: ElimCase[] = [
  { key: "burglary", net: preset("burglary"), query: "Burglary", evidence: { JohnCalls: true, MaryCalls: true } },
  { key: "credit", net: preset("credit"), query: "Economy", evidence: { RiskAlert: true } },
  { key: "star", net: starNet(), query: "C1", evidence: {} },
  { key: "ladder", net: ladderNet(), query: "Y6", evidence: {} },
  { key: "grid", net: gridNet(), query: "G34", evidence: {} },
];

export const elimCase = (key: ElimCase["key"]) => ELIM_CASES.find((c) => c.key === key)!;

/** Variables of each initial factor (a CPT with the observed variables removed). */
export function initialScopes(c: ElimCase): string[][] {
  return c.net.nodes.map((n) => [...n.parents, n.id].filter((v) => !(v in c.evidence)));
}

export const hiddenVars = (c: ElimCase) => c.net.nodes.map((n) => n.id).filter((v) => v !== c.query && !(v in c.evidence));

/** The interaction graph: an edge between two variables that share a factor. */
function neighbours(scopes: string[][], v: string): Set<string> {
  const out = new Set<string>();
  for (const s of scopes) if (s.includes(v)) for (const u of s) if (u !== v) out.add(u);
  return out;
}

/** Eliminating v from a list of scopes: the factors mentioning v become one factor over v's neighbours. */
function eliminateScope(scopes: string[][], v: string): string[][] {
  const nb = [...neighbours(scopes, v)];
  return [...scopes.filter((s) => !s.includes(v)), nb];
}

function fillIn(scopes: string[][], v: string): number {
  const nb = [...neighbours(scopes, v)];
  let fill = 0;
  for (let i = 0; i < nb.length; i++)
    for (let j = i + 1; j < nb.length; j++) if (!neighbours(scopes, nb[i]).has(nb[j])) fill++;
  return fill;
}

/** A greedy order: repeatedly eliminate the hidden variable with the lowest score (ties: earliest in the node list). */
export function greedyOrder(c: ElimCase, rule: "minDegree" | "minFill" | "maxDegree"): string[] {
  let scopes = initialScopes(c);
  const left = hiddenVars(c);
  const order: string[] = [];
  while (left.length) {
    const score = (v: string) => (rule === "minFill" ? fillIn(scopes, v) : rule === "minDegree" ? neighbours(scopes, v).size : -neighbours(scopes, v).size);
    let best = left[0];
    for (const v of left) if (score(v) < score(best)) best = v;
    order.push(best);
    left.splice(left.indexOf(best), 1);
    scopes = eliminateScope(scopes, best);
  }
  return order;
}

/** Variables in the product built when eliminating v from these scopes (v and its neighbours). */
const productSize = (scopes: string[][], v: string) => neighbours(scopes, v).size + 1;

/**
 * An order whose largest product is as small as possible, by dynamic programming over the set of variables already
 * eliminated: the product built when eliminating v depends only on which variables went before it, not their order.
 */
export function bestOrder(c: ElimCase): string[] {
  const hidden = hiddenVars(c);
  const n = hidden.length;
  const init = initialScopes(c);
  const scopesAfter = new Map<number, string[][]>([[0, init]]);
  const scopesOf = (mask: number): string[][] => {
    const got = scopesAfter.get(mask);
    if (got) return got;
    // any order of the set gives the same final scopes up to duplicates; eliminate in index order
    let s = init;
    for (let i = 0; i < n; i++) if (mask & (1 << i)) s = eliminateScope(s, hidden[i]);
    scopesAfter.set(mask, s);
    return s;
  };
  const cost = new Array<number>(1 << n).fill(Infinity);
  const choice = new Array<number>(1 << n).fill(-1);
  cost[0] = 0;
  for (let mask = 1; mask < 1 << n; mask++)
    for (let i = 0; i < n; i++)
      if (mask & (1 << i)) {
        const prev = mask & ~(1 << i);
        const c2 = Math.max(cost[prev], productSize(scopesOf(prev), hidden[i]));
        if (c2 < cost[mask]) {
          cost[mask] = c2;
          choice[mask] = i;
        }
      }
  const order: string[] = [];
  for (let mask = (1 << n) - 1; mask; mask &= ~(1 << choice[mask])) order.unshift(hidden[choice[mask]]);
  return order;
}

export function orderFor(c: ElimCase, key: OrderKey): string[] {
  if (key === "default") {
    const hidden = hiddenVars(c);
    return topologicalOrder(c.net)!.slice().reverse().filter((v) => hidden.includes(v));
  }
  if (key === "best") return bestOrder(c);
  return greedyOrder(c, key);
}

export interface OrderRun {
  order: string[];
  ve: VEResult;
  /** variables in the largest factor built (products and initial factors) */
  largest: number;
  /** table entries computed in all products, Σ 2^(variables in each product) */
  entries: number;
}

export function runOrder(c: ElimCase, key: OrderKey): OrderRun {
  const order = orderFor(c, key);
  const ve = variableElimination(c.net, c.query, c.evidence, order);
  const entries = ve.steps.reduce((s, st) => s + 2 ** (st.result.vars.length + 1), 0);
  return { order, ve, largest: ve.maxFactorSize, entries };
}

export interface ElimRow {
  case: ElimCase["key"];
  hidden: number;
  largest: Record<OrderKey, number>;
  entries: Record<OrderKey, number>;
}

export const elimTable = (): ElimRow[] =>
  ELIM_CASES.map((c) => {
    const runs = Object.fromEntries(ORDER_KEYS.map((k) => [k, runOrder(c, k)])) as Record<OrderKey, OrderRun>;
    return {
      case: c.key,
      hidden: hiddenVars(c).length,
      largest: Object.fromEntries(ORDER_KEYS.map((k) => [k, runs[k].largest])) as Record<OrderKey, number>,
      entries: Object.fromEntries(ORDER_KEYS.map((k) => [k, runs[k].entries])) as Record<OrderKey, number>,
    };
  });
