/**
 * 2-SAT in linear time (Aspvall, Plass and Tarjan). Each clause (x ∨ y) says ¬x → y and ¬y → x, so a 2-CNF formula is
 * a directed implication graph on the 2n literals. The formula is unsatisfiable exactly when some variable and its
 * negation lie in the same strongly connected component (each implies the other). Otherwise, taking the components
 * in reverse topological order and setting each literal true when its component comes after its negation's in
 * topological order gives a model. Tarjan's algorithm finds the components in O(n + m).
 */
import { mulberry32 } from "../random/rng";
import { dpll, satisfies, type Clause } from "./sat";

/** Literal v > 0 is node 2(v − 1), ¬v is node 2(v − 1) + 1. */
export const litNode = (l: number) => 2 * (Math.abs(l) - 1) + (l < 0 ? 1 : 0);
export const nodeLit = (i: number) => (i % 2 === 0 ? i / 2 + 1 : -((i - 1) / 2 + 1));

export function implicationGraph(n: number, clauses: Clause[]): number[][] {
  const adj: number[][] = Array.from({ length: 2 * n }, () => []);
  for (const c of clauses) {
    const [x, y] = c.length === 1 ? [c[0], c[0]] : c;
    adj[litNode(-x)].push(litNode(y));
    if (x !== y) adj[litNode(-y)].push(litNode(x));
  }
  return adj;
}

export interface SccResult {
  /** comp[node] = index of its component in the order Tarjan finishes them (a reverse topological order) */
  comp: number[];
  components: number[][];
  /** nodes visited plus edges scanned */
  work: number;
}

/** Tarjan's strongly connected components, iteratively. */
export function tarjan(adj: number[][]): SccResult {
  const N = adj.length;
  const index = new Array(N).fill(-1),
    low = new Array(N).fill(0),
    onStack = new Array(N).fill(false),
    comp = new Array(N).fill(-1);
  const stack: number[] = [];
  const components: number[][] = [];
  let next = 0,
    work = 0;
  for (let s = 0; s < N; s++) {
    if (index[s] !== -1) continue;
    const call: [number, number][] = [[s, 0]];
    index[s] = low[s] = next++;
    stack.push(s);
    onStack[s] = true;
    work++;
    while (call.length) {
      const frame = call[call.length - 1];
      const [v, i] = frame;
      if (i < adj[v].length) {
        frame[1]++;
        work++;
        const w = adj[v][i];
        if (index[w] === -1) {
          index[w] = low[w] = next++;
          stack.push(w);
          onStack[w] = true;
          work++;
          call.push([w, 0]);
        } else if (onStack[w]) low[v] = Math.min(low[v], index[w]);
      } else {
        call.pop();
        if (call.length) low[call[call.length - 1][0]] = Math.min(low[call[call.length - 1][0]], low[v]);
        if (low[v] === index[v]) {
          const c: number[] = [];
          let w: number;
          do {
            w = stack.pop()!;
            onStack[w] = false;
            comp[w] = components.length;
            c.push(w);
          } while (w !== v);
          components.push(c);
        }
      }
    }
  }
  return { comp, components, work };
}

/** Shortest implication path from node a to node b (breadth-first), as literals; null if none. */
export function implicationPath(adj: number[][], a: number, b: number): number[] | null {
  const prev = new Array(adj.length).fill(-2);
  prev[a] = -1;
  const q = [a];
  for (let h = 0; h < q.length; h++) {
    const v = q[h];
    if (v === b) break;
    for (const w of adj[v])
      if (prev[w] === -2) {
        prev[w] = v;
        q.push(w);
      }
  }
  if (prev[b] === -2) return null;
  const path: number[] = [];
  for (let v = b; v !== -1; v = prev[v]) path.push(nodeLit(v));
  return path.reverse();
}

export interface TwoSatResult {
  sat: boolean;
  model: boolean[] | null;
  scc: SccResult;
  adj: number[][];
  /** the first variable whose two literals share a component, with both implication paths */
  witness: { v: number; toNeg: number[]; toPos: number[] } | null;
  /** literals forced false by a path l ⇝ ¬l (in a satisfiable formula) */
  forced: number[];
}

export function solveTwoSat(n: number, clauses: Clause[]): TwoSatResult {
  if (clauses.some((c) => c.length < 1 || c.length > 2)) throw new Error("2-SAT needs clauses of one or two literals");
  const adj = implicationGraph(n, clauses);
  const scc = tarjan(adj);
  let witness: TwoSatResult["witness"] = null;
  for (let v = 1; v <= n && !witness; v++)
    if (scc.comp[litNode(v)] === scc.comp[litNode(-v)]) witness = { v, toNeg: implicationPath(adj, litNode(v), litNode(-v))!, toPos: implicationPath(adj, litNode(-v), litNode(v))! };
  if (witness) return { sat: false, model: null, scc, adj, witness, forced: [] };
  // Tarjan numbers components in reverse topological order: a smaller number is later in topological order
  const model = [false, ...Array.from({ length: n }, (_, k) => scc.comp[litNode(k + 1)] < scc.comp[litNode(-(k + 1))])];
  const forced: number[] = [];
  for (let v = 1; v <= n; v++)
    for (const l of [v, -v]) if (implicationPath(adj, litNode(l), litNode(-l))) forced.push(l);
  return { sat: true, model, scc, adj, witness: null, forced };
}

/** Parse lines like "a ∨ ¬b" (also "a | -b", "a, !b"); a line with one literal is a unit clause. */
export function parseTwoCnf(text: string): { names: string[]; clauses: Clause[] } | { error: string } {
  const names: string[] = [];
  const clauses: Clause[] = [];
  const lines = text
    .split(/[\n;]/)
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of lines) {
    const toks = line.split(/\s*(?:∨|\||,|\s)\s*/).filter(Boolean);
    if (toks.length < 1 || toks.length > 2) return { error: line };
    const c: number[] = [];
    for (const tk of toks) {
      const m = /^([¬!~-]?)([A-Za-z][A-Za-z0-9_]*)$/.exec(tk);
      if (!m) return { error: line };
      let i = names.indexOf(m[2]);
      if (i < 0) i = names.push(m[2]) - 1;
      c.push(m[1] ? -(i + 1) : i + 1);
    }
    clauses.push(c);
  }
  return { names, clauses };
}

/** Uniform random 2-SAT: m clauses of 2 distinct variables with random signs (seeded). */
export function random2Sat(n: number, m: number, seed: number): Clause[] {
  const rng = mulberry32(seed);
  return Array.from({ length: m }, () => {
    const a = 1 + Math.floor(rng() * n);
    let b = 1 + Math.floor(rng() * (n - 1));
    if (b >= a) b++;
    return [rng() < 0.5 ? -a : a, rng() < 0.5 ? -b : b];
  });
}

/* ---------------- Against DPLL on random formulas ---------------- */


export const TWOSAT_N = 200;
export const TWOSAT_RATIOS = [0.5, 0.8, 1, 1.2, 1.5, 2] as const;
export const TWOSAT_SEEDS = 50;
export const TWOSAT_SEED = 22000;

export interface TwoSatRow {
  ratio: number;
  clauses: number;
  satisfiable: number;
  /** mean nodes visited plus edges scanned by Tarjan's algorithm */
  work: number;
  dpllDecisions: number;
  dpllMaxDecisions: number;
  dpllPropagations: number;
  /** formulas where DPLL and the implication graph give the same answer (and every model checks) */
  agree: number;
}

export function twoSatRow(ratio: number, n = TWOSAT_N, seeds = TWOSAT_SEEDS): TwoSatRow {
  const m = Math.round(ratio * n);
  let sat = 0,
    agree = 0,
    work = 0,
    dec = 0,
    maxDec = 0,
    prop = 0;
  for (let s = 1; s <= seeds; s++) {
    const cl = random2Sat(n, m, TWOSAT_SEED + n * 10 + s);
    const a = solveTwoSat(n, cl);
    const d = dpll(n, cl);
    if (a.sat) sat++;
    if (!d.capped && d.sat === a.sat && (!a.sat || (satisfies(a.model!, cl) && satisfies(d.model!, cl)))) agree++;
    work += a.scc.work;
    dec += d.decisions;
    maxDec = Math.max(maxDec, d.decisions);
    prop += d.propagations;
  }
  return { ratio, clauses: m, satisfiable: sat, work: work / seeds, dpllDecisions: dec / seeds, dpllMaxDecisions: maxDec, dpllPropagations: prop / seeds, agree };
}
