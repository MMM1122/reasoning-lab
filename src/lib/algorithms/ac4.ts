/**
 * AC-4 (Mohr and Henderson): arc consistency with support counters. For every arc (Xi, Xj) and value a of Xi it counts
 * the values of Xj that support a, and for every value b of Xj it lists the (Xi, a) it supports. Building these takes
 * every check once; after that no constraint is checked again. A value whose counter reaches zero is deleted and put
 * on a queue; taking (Xj, b) off the queue decrements the counter of each (Xi, a) that b supported and is still present.
 * The worst case is O(e d²) checks against AC-3's O(e d³), but AC-4 always pays the full e d² up front.
 */
import { allArcs, australia, check, constraintsBetween, courseScheduling, neighborsOf, nQueens, revise, type CSP } from "./csp";
import { randomBinaryCsp } from "./backjump";

export type Domains = Record<string, string[]>;

export type Ac4Event =
  | { kind: "count"; xi: string; xj: string; counts: Record<string, number>; removed: string[]; checks: number }
  | { kind: "pop"; x: string; v: string; decrements: { xi: string; a: string; to: number }[]; skipped: number; removed: { xi: string; a: string }[] };

export interface Ac4Result {
  domains: Domains;
  ok: boolean;
  /** counter[`${xi}|${a}|${xj}`] after the run */
  counter: Record<string, number>;
  events: Ac4Event[];
  initChecks: number;
  decrements: number;
  /** total entries of the support lists, the memory AC-4 keeps */
  supportEntries: number;
  /** values taken off the queue */
  pops: number;
  /** values deleted during initialisation and while processing the queue */
  initRemoved: number;
  propRemoved: number;
}

const key = (xi: string, a: string, xj: string) => `${xi}|${a}|${xj}`;

export function ac4(csp: CSP, start: Domains = csp.domains): Ac4Result {
  const D: Domains = Object.fromEntries(Object.entries(start).map(([k, v]) => [k, v.slice()]));
  const counter: Record<string, number> = {};
  const support = new Map<string, { xi: string; a: string }[]>();
  const queue: [string, string][] = [];
  const events: Ac4Event[] = [];
  let initChecks = 0,
    decrements = 0,
    supportEntries = 0,
    pops = 0,
    initRemoved = 0,
    propRemoved = 0,
    ok = true;
  for (const [xi, xj] of allArcs(csp)) {
    const cs = constraintsBetween(csp, xi, xj);
    const counts: Record<string, number> = {};
    const removed: string[] = [];
    let checks = 0;
    for (const a of D[xi]) {
      let total = 0;
      for (const b of D[xj]) {
        checks++;
        if (cs.every((c) => check(c, xi, a, xj, b))) {
          total++;
          const k = `${xj}|${b}`;
          if (!support.has(k)) support.set(k, []);
          support.get(k)!.push({ xi, a });
          supportEntries++;
        }
      }
      counts[a] = total;
      counter[key(xi, a, xj)] = total;
      if (total === 0) removed.push(a);
    }
    initChecks += checks;
    if (removed.length) {
      D[xi] = D[xi].filter((a) => !removed.includes(a));
      for (const a of removed) queue.push([xi, a]);
      initRemoved += removed.length;
    }
    events.push({ kind: "count", xi, xj, counts, removed, checks });
    if (!D[xi].length) {
      ok = false;
      break;
    }
  }
  while (ok && queue.length) {
    const [x, v] = queue.shift()!;
    pops++;
    const decs: { xi: string; a: string; to: number }[] = [];
    const removed: { xi: string; a: string }[] = [];
    let skipped = 0;
    for (const { xi, a } of support.get(`${x}|${v}`) ?? []) {
      if (!D[xi].includes(a)) {
        skipped++;
        continue;
      }
      const k = key(xi, a, x);
      counter[k]--;
      decrements++;
      decs.push({ xi, a, to: counter[k] });
      if (counter[k] === 0) {
        D[xi] = D[xi].filter((u) => u !== a);
        queue.push([xi, a]);
        removed.push({ xi, a });
        propRemoved++;
      }
    }
    events.push({ kind: "pop", x, v, decrements: decs, skipped, removed });
    if (removed.some(({ xi }) => !D[xi].length)) ok = false;
  }
  return { domains: D, ok, counter, events, initChecks, decrements, supportEntries, pops, initRemoved, propRemoved };
}

export interface Ac3Count {
  domains: Domains;
  ok: boolean;
  checks: number;
  /** arcs taken off the queue and revised */
  revisions: number;
  /** revisions that removed something */
  effective: number;
}

/** AC-3 with every arc revision counted (the same queue discipline as the CSP Lab's AC-3). */
export function ac3Count(csp: CSP, start: Domains = csp.domains): Ac3Count {
  const D: Domains = Object.fromEntries(Object.entries(start).map(([k, v]) => [k, v.slice()]));
  const q = allArcs(csp);
  const inQ = new Set(q.map(([a, b]) => `${a}|${b}`));
  let checks = 0,
    revisions = 0,
    effective = 0;
  while (q.length) {
    const [xi, xj] = q.shift()!;
    inQ.delete(`${xi}|${xj}`);
    const r = revise(csp, D, xi, xj);
    checks += r.checks;
    revisions++;
    if (!r.removed.length) continue;
    effective++;
    D[xi] = r.kept;
    if (!r.kept.length) return { domains: D, ok: false, checks, revisions, effective };
    for (const k of neighborsOf(csp, xi))
      if (k !== xj && !inQ.has(`${k}|${xi}`)) {
        q.push([k, xi]);
        inQ.add(`${k}|${xi}`);
      }
  }
  return { domains: D, ok: true, checks, revisions, effective };
}

/** The state after each event, replayed from the events: domains, queue and every counter set so far. */
export interface Ac4Frame {
  domains: Domains;
  queue: [string, string][];
  counter: Record<string, number>;
  checks: number;
  decrements: number;
}

export function ac4Frames(start: Domains, res: Ac4Result): Ac4Frame[] {
  let f: Ac4Frame = { domains: Object.fromEntries(Object.entries(start).map(([k, v]) => [k, v.slice()])), queue: [], counter: {}, checks: 0, decrements: 0 };
  const out = [f];
  for (const e of res.events) {
    const domains = { ...f.domains };
    const counter = { ...f.counter };
    let queue = f.queue.slice();
    if (e.kind === "count") {
      for (const [a, n] of Object.entries(e.counts)) counter[key(e.xi, a, e.xj)] = n;
      domains[e.xi] = domains[e.xi].filter((a) => !e.removed.includes(a));
      queue = [...queue, ...e.removed.map((a) => [e.xi, a] as [string, string])];
      f = { domains, queue, counter, checks: f.checks + e.checks, decrements: f.decrements };
    } else {
      queue = queue.slice(1);
      for (const d of e.decrements) counter[key(d.xi, d.a, e.x)] = d.to;
      for (const r of e.removed) {
        domains[r.xi] = domains[r.xi].filter((a) => a !== r.a);
        queue.push([r.xi, r.a]);
      }
      f = { domains, queue, counter, checks: f.checks, decrements: f.decrements + e.decrements.length };
    }
    out.push(f);
  }
  return out;
}

export const counterKey = key;

/* ---------------- Problems ---------------- */

/** X1 < X2 < … < Xn with domains 1..d; "forward" lists the constraints from X1 on, "reverse" from Xn back. */
export function ltChain(n: number, d: number, order: "forward" | "reverse"): CSP {
  const vars = Array.from({ length: n }, (_, i) => `X${i + 1}`);
  const cons = vars.slice(1).map((v, i) => ({ id: `${vars[i]}-${v}`, scope: [vars[i], v] as [string, string], relation: { kind: "lt" as const }, label: `${vars[i]} < ${v}`, active: true }));
  return { variables: vars, domains: Object.fromEntries(vars.map((v) => [v, Array.from({ length: d }, (_, k) => String(k + 1))])), constraints: order === "forward" ? cons : cons.reverse() };
}


export type Ac4ProblemKey = "chain" | "australiaWaNt" | "schedule" | "queens8q1" | "queens8" | "lt5" | "lt20fwd" | "lt20rev" | "lt40fwd" | "lt40rev";

export interface Ac4Problem {
  csp: CSP;
  start: Domains;
}

/** A < B < C with domains {1, 2, 3}: the hand example. */
export function chainCsp(): CSP {
  const vars = ["A", "B", "C"];
  return {
    variables: vars,
    domains: Object.fromEntries(vars.map((v) => [v, ["1", "2", "3"]])),
    constraints: [
      { id: "A-B", scope: ["A", "B"], relation: { kind: "lt" }, label: "A < B", active: true },
      { id: "B-C", scope: ["B", "C"], relation: { kind: "lt" }, label: "B < C", active: true },
    ],
  };
}

export function ac4Problem(k: Ac4ProblemKey): Ac4Problem {
  switch (k) {
    case "australiaWaNt": {
      const csp = australia();
      return { csp, start: { ...csp.domains, WA: ["red"], NT: ["green"] } };
    }
    case "schedule": {
      const csp = courseScheduling(4);
      return { csp, start: csp.domains };
    }
    case "queens8q1": {
      const csp = nQueens(8);
      return { csp, start: { ...csp.domains, Q1: ["1"] } };
    }
    case "queens8": {
      const csp = nQueens(8);
      return { csp, start: csp.domains };
    }
    case "chain": {
      const csp = chainCsp();
      return { csp, start: csp.domains };
    }
    default: {
      const n = k === "lt5" ? 5 : k.startsWith("lt20") ? 20 : 40;
      const csp = ltChain(n, n, k.endsWith("rev") ? "reverse" : "forward");
      return { csp, start: csp.domains };
    }
  }
}

/** problems in the explorer */
export const AC4_EXPLORE: Ac4ProblemKey[] = ["chain", "australiaWaNt", "schedule", "lt5", "queens8q1"];
/** problems in the table */
export const AC4_PROBLEMS: Ac4ProblemKey[] = ["chain", "australiaWaNt", "schedule", "queens8q1", "queens8", "lt20fwd", "lt20rev", "lt40fwd", "lt40rev"];

export interface Ac4Row {
  label: string;
  ac3Checks: number;
  ac3Revisions: number;
  ac4InitChecks: number;
  ac4Decrements: number;
  ac4Support: number;
  /** values removed (mean over problems without a wipeout) */
  removed: number;
  wipeouts: number;
  /** problems (of seeds) where AC-4's checks plus decrements are fewer than AC-3's checks */
  ac4Ahead: number;
  of: number;
}

function compareOne(csp: CSP, start: Domains) {
  const a3 = ac3Count(csp, start);
  const a4 = ac4(csp, start);
  const before = Object.values(start).reduce((t, d) => t + d.length, 0);
  const after3 = a3.ok ? Object.values(a3.domains).reduce((t, d) => t + d.length, 0) : 0;
  return { a3, a4, removed: before - after3 };
}

export function ac4Row(k: Ac4ProblemKey): Ac4Row {
  const { csp, start } = ac4Problem(k);
  const { a3, a4, removed } = compareOne(csp, start);
  return { label: k, ac3Checks: a3.checks, ac3Revisions: a3.revisions, ac4InitChecks: a4.initChecks, ac4Decrements: a4.decrements, ac4Support: a4.supportEntries, removed: a3.ok ? removed : 0, wipeouts: a3.ok ? 0 : 1, ac4Ahead: a4.initChecks + a4.decrements < a3.checks ? 1 : 0, of: 1 };
}

export const AC4_RANDOM = { n: 20, seeds: 20, seed: 23000 } as const;
export const AC4_RANDOM_CASES: { d: number; density: number; tightness: number }[] = [
  { d: 6, density: 0.3, tightness: 0.2 },
  { d: 6, density: 0.3, tightness: 0.4 },
  { d: 6, density: 0.3, tightness: 0.6 },
  { d: 12, density: 0.3, tightness: 0.2 },
  { d: 12, density: 0.3, tightness: 0.4 },
  { d: 12, density: 0.3, tightness: 0.6 },
];

export function ac4RandomRow(c: { d: number; density: number; tightness: number }, seeds: number = AC4_RANDOM.seeds): Ac4Row {
  let ac3Checks = 0,
    ac3Revisions = 0,
    ac4InitChecks = 0,
    ac4Decrements = 0,
    ac4Support = 0,
    removed = 0,
    wipe = 0,
    ahead = 0;
  for (let s = 1; s <= seeds; s++) {
    const csp = randomBinaryCsp(AC4_RANDOM.n, c.d, c.density, c.tightness, AC4_RANDOM.seed + 100 * c.d + Math.round(100 * c.tightness) + s * 1000);
    const r = compareOne(csp, csp.domains);
    ac3Checks += r.a3.checks;
    ac3Revisions += r.a3.revisions;
    ac4InitChecks += r.a4.initChecks;
    ac4Decrements += r.a4.decrements;
    ac4Support += r.a4.supportEntries;
    if (r.a3.ok) removed += r.removed;
    else wipe++;
    if (r.a4.initChecks + r.a4.decrements < r.a3.checks) ahead++;
  }
  const m = (x: number) => Math.round((10 * x) / seeds) / 10;
  return { label: `d${c.d}-t${c.tightness}`, ac3Checks: m(ac3Checks), ac3Revisions: m(ac3Revisions), ac4InitChecks: m(ac4InitChecks), ac4Decrements: m(ac4Decrements), ac4Support: m(ac4Support), removed: wipe === seeds ? 0 : Math.round((10 * removed) / (seeds - wipe)) / 10, wipeouts: wipe, ac4Ahead: ahead, of: seeds };
}
