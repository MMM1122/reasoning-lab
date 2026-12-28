/**
 * Davis–Putnam variable elimination: the 1960 procedure before DPLL. To remove variable v, replace every clause that
 * contains v or ¬v by all resolvents on v of a clause with v and a clause with ¬v (tautologies dropped). The new set
 * is satisfiable exactly when the old one is. An empty resolvent proves unsatisfiability; an empty clause set proves
 * satisfiability, and a model is rebuilt by assigning the eliminated variables in reverse order. The price is space:
 * |P| clauses with v and |N| with ¬v become up to |P|·|N| resolvents.
 */
import { dpll, random3Sat, satisfies, type Clause } from "./sat";

const norm = (c: Clause): Clause | null => {
  const s = [...new Set(c)].sort((a, b) => Math.abs(a) - Math.abs(b) || a - b);
  for (let i = 0; i + 1 < s.length; i++) if (s[i] === -s[i + 1]) return null;
  return s;
};
const keyOf = (c: Clause) => c.join(",");
const subsumes = (a: Clause, b: Clause) => a.length <= b.length && a.every((l) => b.includes(l));

/** Drop duplicates and every clause that contains another clause of the set. */
export function reduce(clauses: Clause[]): Clause[] {
  const uniq = [...new Map(clauses.map((c) => [keyOf(c), c])).values()].sort((a, b) => a.length - b.length);
  const out: Clause[] = [];
  for (const c of uniq) if (!out.some((d) => subsumes(d, c))) out.push(c);
  return out;
}

export interface DpStep {
  v: number;
  pos: Clause[];
  neg: Clause[];
  /** every pair's resolvent, null for a tautology */
  pairs: { p: Clause; n: Clause; r: Clause | null }[];
  /** clause set after the step (reduced) */
  after: Clause[];
  /** the step was not carried out: it would have exceeded the cap */
  stopped?: boolean;
}

export type DpOrder = "given" | "fewest";

export interface DpResult {
  sat: boolean | null;
  steps: DpStep[];
  model: boolean[] | null;
  /** non-tautological resolvents produced over all steps */
  resolvents: number;
  tautologies: number;
  /** clauses after removing tautologies, duplicates and subsumed clauses from the input */
  initialClauses: number;
  maxClauses: number;
  capped: boolean;
}

export const DP_CAP = 20000;

export function davisPutnam(n: number, input: Clause[], order: DpOrder = "given", cap = DP_CAP): DpResult {
  let F = reduce(input.map(norm).filter((c): c is Clause => c !== null));
  const steps: DpStep[] = [];
  let resolvents = 0,
    tautologies = 0,
    maxClauses = F.length;
  const left = new Set(Array.from({ length: n }, (_, i) => i + 1));
  const initialClauses = F.length;
  const result = (sat: boolean | null, capped = false): DpResult => ({ sat, steps, model: sat ? rebuild(n, steps) : null, resolvents, tautologies, initialClauses, maxClauses, capped });
  while (true) {
    if (F.some((c) => c.length === 0)) return result(false);
    if (F.length === 0) return result(true);
    const present = [...left].filter((v) => F.some((c) => c.includes(v) || c.includes(-v)));
    let v = present[0];
    if (order === "fewest") {
      let best = Infinity;
      for (const u of present) {
        const p = F.filter((c) => c.includes(u)).length,
          q = F.filter((c) => c.includes(-u)).length;
        if (p * q - p - q < best) (best = p * q - p - q), (v = u);
      }
    }
    left.delete(v);
    const pos = F.filter((c) => c.includes(v)),
      neg = F.filter((c) => c.includes(-v)),
      rest = F.filter((c) => !c.includes(v) && !c.includes(-v));
    const pairs: DpStep["pairs"] = [];
    for (const p of pos)
      for (const q of neg) {
        const r = norm([...p.filter((l) => l !== v), ...q.filter((l) => l !== -v)]);
        pairs.push({ p, n: q, r });
        if (r) resolvents++;
        else tautologies++;
      }
    if (rest.length + pairs.length > cap) {
      steps.push({ v, pos, neg, pairs: [], after: F, stopped: true });
      return result(null, true);
    }
    F = reduce([...rest, ...pairs.map((x) => x.r).filter((c): c is Clause => c !== null)]);
    maxClauses = Math.max(maxClauses, F.length);
    steps.push({ v, pos, neg, pairs, after: F });
  }
}

/** Assign eliminated variables in reverse order so that each one's clauses at elimination time are satisfied. */
function rebuild(n: number, steps: DpStep[]): boolean[] {
  const m = new Array(n + 1).fill(false);
  const val = (l: number) => (l > 0 ? m[l] : !m[-l]);
  for (let k = steps.length - 1; k >= 0; k--) {
    const { v, pos } = steps[k];
    // v = false satisfies every clause with ¬v; it fails only if a clause with v has no other true literal
    m[v] = pos.some((c) => !c.some((l) => l !== v && val(l)));
  }
  return m;
}

/** Parse one clause per line: literals separated by ∨, |, commas or spaces; ¬, !, - or ~ negates. */
export function parseCnf(text: string): { names: string[]; clauses: Clause[] } | { error: string } {
  const names: string[] = [];
  const clauses: Clause[] = [];
  for (const line of text.split(/[\n;]/).map((l) => l.trim()).filter(Boolean)) {
    const c: number[] = [];
    for (const tk of line.split(/\s*(?:∨|\||,|\s)\s*/).filter(Boolean)) {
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

/** p pigeons, h holes: every pigeon in a hole, no hole with two pigeons. Variable (i, j) is i·h + j + 1. */
export function pigeonhole(p: number, h: number): Clause[] {
  const x = (i: number, j: number) => i * h + j + 1;
  const out: Clause[] = [];
  for (let i = 0; i < p; i++) out.push(Array.from({ length: h }, (_, j) => x(i, j)));
  for (let j = 0; j < h; j++) for (let i = 0; i < p; i++) for (let k = i + 1; k < p; k++) out.push([-x(i, j), -x(k, j)]);
  return out;
}

/** A chain of implications x1 → x2 → … → xn with x1 true: DP removes it with no growth at all. */
export function implicationChain(n: number): Clause[] {
  return [[1], ...Array.from({ length: n - 1 }, (_, i) => [-(i + 1), i + 2])];
}

/* ---------------- Against DPLL ---------------- */

export interface DpRow {
  label: string;
  /** satisfiable formulas (of) */
  sat: number;
  of: number;
  given: { resolvents: number; maxClauses: number; capped: number };
  fewest: { resolvents: number; maxClauses: number; capped: number };
  dpllDecisions: number;
  /** formulas where every finished DP run agrees with DPLL (and its model checks) */
  agree: number;
}

export const DP_RANDOM = { n: 20, seeds: 10, seed: 24000 } as const;
export const DP_RATIOS = [2, 4.26, 6] as const;
export const DP_PIGEONS: [number, number][] = [
  [4, 3],
  [5, 4],
  [6, 5],
];

function rowOf(label: string, formulas: { n: number; clauses: Clause[] }[]): DpRow {
  const acc = { given: { resolvents: 0, maxClauses: 0, capped: 0 }, fewest: { resolvents: 0, maxClauses: 0, capped: 0 } };
  let sat = 0,
    dec = 0,
    agree = 0;
  for (const { n, clauses } of formulas) {
    const d = dpll(n, clauses);
    if (d.sat) sat++;
    dec += d.decisions;
    let ok = true;
    for (const order of ["given", "fewest"] as const) {
      const r = davisPutnam(n, clauses, order);
      acc[order].resolvents += r.resolvents;
      acc[order].maxClauses = Math.max(acc[order].maxClauses, r.maxClauses);
      if (r.capped) acc[order].capped++;
      else if (r.sat !== d.sat || (r.sat && !satisfies(r.model!, clauses))) ok = false;
    }
    if (ok) agree++;
  }
  const k = formulas.length;
  const mean = (x: number) => Math.round((10 * x) / k) / 10;
  return {
    label,
    sat,
    of: k,
    given: { ...acc.given, resolvents: mean(acc.given.resolvents) },
    fewest: { ...acc.fewest, resolvents: mean(acc.fewest.resolvents) },
    dpllDecisions: mean(dec),
    agree,
  };
}

export const dpRandomRow = (ratio: number) =>
  rowOf(`random-${ratio}`, Array.from({ length: DP_RANDOM.seeds }, (_, s) => ({ n: DP_RANDOM.n, clauses: random3Sat(DP_RANDOM.n, Math.round(DP_RANDOM.n * ratio), DP_RANDOM.seed + 100 * DP_RANDOM.n + s + 1) })));
export const dpPigeonRow = ([p, h]: [number, number]) => rowOf(`php-${p}-${h}`, [{ n: p * h, clauses: pigeonhole(p, h) }]);
export const dpChainRow = () => rowOf("chain-30", [{ n: 30, clauses: implicationChain(30) }]);
export const dpTable = () => [...DP_RATIOS.map(dpRandomRow), ...DP_PIGEONS.map(dpPigeonRow), dpChainRow()];
