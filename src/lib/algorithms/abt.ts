/**
 * Asynchronous backtracking (Yokoo, Durfee, Ishida and Kuwabara, IEEE TKDE 1998) for distributed binary constraint
 * problems, one agent per variable. Agents have a fixed priority order (agent 0 highest). Every constraint is a link
 * from the higher- to the lower-priority agent.
 *
 * - An agent sends its value down its links in `ok?` messages and keeps an agent view: the latest values it has heard
 *   from higher-priority agents.
 * - Its value must agree with every constraint to an agent in its view and must not complete any nogood it has stored.
 *   When the current value fails, it takes the lowest value that passes; when none passes, it backtracks: it builds a
 *   nogood, a set of higher-priority assignments that rules out every value, sends it to the lowest-priority agent in
 *   it, removes that agent from its view and checks again. An empty nogood means the problem has no solution.
 * - An agent that receives a nogood stores it, asks for a link to any agent in it that it is not yet linked to (and
 *   adds that assignment to its view), checks its view, and if its value did not change sends `ok?` back so the
 *   sender learns the value was kept.
 *
 * Two ways to build the nogood: "view" sends the whole agent view (as in the paper's basic description); "resolvent"
 * sends only the union of one reason per value (for each value, the assignment or stored nogood that rules it out,
 * preferring the reason whose lowest-priority agent ranks highest).
 *
 * The simulation runs in synchronous cycles, the usual way to measure distributed algorithms: in cycle c every agent
 * reads all messages sent in cycle c − 1 (in the order sent), updates its view and nogoods, checks once, and sends.
 * The run ends at quiescence (a cycle with no messages), which is a solution, or with an empty nogood.
 */
import { mulberry32 } from "@/lib/random/rng";
import { colouringCsp, plantedColouring, randomAssignment, type BinaryCsp } from "./breakout";
import { distributedBreakout } from "./distributedBreakout";

export type NogoodKind = "view" | "resolvent";
/** a nogood or an agent view as [agent, value] pairs sorted by agent */
export type Pairs = [number, number][];

export interface AbtMessage {
  cycle: number;
  from: number;
  to: number;
  kind: "ok" | "nogood" | "link";
  value?: number;
  nogood?: Pairs;
}

export interface AbtCycle {
  cycle: number;
  /** messages sent in this cycle (delivered in the next) */
  sent: AbtMessage[];
  /** values after the cycle */
  values: number[];
  /** nogoods stored by each agent after the cycle */
  stored: number[];
}

export interface AbtRun {
  start: number[];
  cycles: AbtCycle[];
  outcome: "solved" | "no solution" | "budget";
  /** cycle of quiescence or of the empty nogood */
  endCycle: number | null;
  messages: { ok: number; nogood: number; link: number };
  /** largest nogood sent (number of assignments) */
  largestNogood: number;
  /** the nogoods each agent holds at the end */
  nogoods: Pairs[][];
  /** the agent that derived the empty nogood */
  emptyBy: number | null;
}

const keyOf = (p: Pairs) => p.map(([a, v]) => `${a}=${v}`).join(",");

export function abt(csp: BinaryCsp, start: number[], kind: NogoodKind, maxCycles: number): AbtRun {
  const n = csp.n;
  const nb: { u: number; c: number; first: boolean }[][] = Array.from({ length: n }, () => []);
  csp.pairs.forEach(([i, j], c) => {
    nb[i].push({ u: j, c, first: true });
    nb[j].push({ u: i, c, first: false });
  });
  const viol = (e: { c: number; first: boolean }, x: number, y: number) => (e.first ? csp.violated(e.c, x, y) : csp.violated(e.c, y, x));
  const value = start.slice();
  const view: Map<number, number>[] = Array.from({ length: n }, () => new Map());
  const lower: Set<number>[] = Array.from({ length: n }, (_, i) => new Set(nb[i].filter((e) => e.u > i).map((e) => e.u)));
  const higher: Set<number>[] = Array.from({ length: n }, (_, i) => new Set(nb[i].filter((e) => e.u < i).map((e) => e.u)));
  const nogoods: Pairs[][] = Array.from({ length: n }, () => []);
  const seen: Set<string>[] = Array.from({ length: n }, () => new Set());
  const run: AbtRun = { start: start.slice(), cycles: [], outcome: "budget", endCycle: null, messages: { ok: 0, nogood: 0, link: 0 }, largestNogood: 0, nogoods, emptyBy: null };
  let inbox: AbtMessage[] = [];
  const first: AbtMessage[] = [];
  for (let i = 0; i < n; i++) for (const j of lower[i]) first.push({ cycle: 0, from: i, to: j, kind: "ok", value: value[i] });
  run.cycles.push({ cycle: 0, sent: first, values: value.slice(), stored: nogoods.map((x) => x.length) });
  inbox = first;
  const count = (ms: AbtMessage[]) => {
    for (const m of ms) run.messages[m.kind]++;
  };
  count(first);

  /** reasons that rule out value d for agent i under its current view (each reason is a set of view assignments) */
  const reasons = (i: number, d: number): Pairs[] => {
    const out: Pairs[] = [];
    for (const e of nb[i]) if (e.u < i && view[i].has(e.u) && viol(e, d, view[i].get(e.u)!)) out.push([[e.u, view[i].get(e.u)!]]);
    for (const g of nogoods[i]) {
      const own = g.find(([a]) => a === i);
      if (!own || own[1] !== d) continue;
      if (g.every(([a, v]) => a === i || view[i].get(a) === v)) out.push(g.filter(([a]) => a !== i));
    }
    return out;
  };

  for (let cycle = 1; cycle <= maxCycles; cycle++) {
    const sent: AbtMessage[] = [];
    const byAgent: AbtMessage[][] = Array.from({ length: n }, () => []);
    for (const m of inbox) byAgent[m.to].push(m);
    let empty = false;
    for (let i = 0; i < n && !empty; i++) {
      if (!byAgent[i].length) continue;
      const before = value[i];
      const replyTo = new Set<number>();
      for (const m of byAgent[i]) {
        if (m.kind === "ok") view[i].set(m.from, m.value!);
        else if (m.kind === "link") {
          lower[i].add(m.from);
          replyTo.add(m.from);
        } else {
          const g = m.nogood!;
          const k = keyOf(g);
          if (!seen[i].has(k)) {
            seen[i].add(k);
            nogoods[i].push(g);
          }
          for (const [a, v] of g) {
            if (a === i || higher[i].has(a)) continue;
            higher[i].add(a);
            view[i].set(a, v);
            sent.push({ cycle, from: i, to: a, kind: "link" });
          }
          replyTo.add(m.from);
        }
      }
      // check the agent view, backtracking until some value passes or the nogood is empty
      for (;;) {
        if (reasons(i, value[i]).length === 0) break;
        let pick = -1;
        for (let d = 0; d < csp.size && pick < 0; d++) if (reasons(i, d).length === 0) pick = d;
        if (pick >= 0) {
          value[i] = pick;
          break;
        }
        let nogood: Pairs;
        if (kind === "view") nogood = [...view[i].entries()].sort((p, q) => p[0] - q[0]);
        else {
          const union = new Map<number, number>();
          for (let d = 0; d < csp.size; d++) {
            const rs = reasons(i, d).map((r) => ({ r, worst: Math.max(...r.map(([a]) => a), -1) }));
            rs.sort((p, q) => p.worst - q.worst);
            for (const [a, v] of rs[0].r) union.set(a, v);
          }
          nogood = [...union.entries()].sort((p, q) => p[0] - q[0]);
        }
        if (nogood.length === 0) {
          empty = true;
          run.emptyBy = i;
          break;
        }
        const j = nogood[nogood.length - 1][0];
        // the receiver checks the nogood against its own value, so it carries the receiver's assignment
        sent.push({ cycle, from: i, to: j, kind: "nogood", nogood });
        run.largestNogood = Math.max(run.largestNogood, nogood.length);
        view[i].delete(j);
      }
      if (empty) break;
      if (value[i] !== before) for (const j of lower[i]) sent.push({ cycle, from: i, to: j, kind: "ok", value: value[i] });
      else for (const j of replyTo) sent.push({ cycle, from: i, to: j, kind: "ok", value: value[i] });
    }
    count(sent);
    run.cycles.push({ cycle, sent, values: value.slice(), stored: nogoods.map((x) => x.length) });
    if (empty) {
      run.outcome = "no solution";
      run.endCycle = cycle;
      break;
    }
    if (sent.length === 0) {
      run.outcome = "solved";
      run.endCycle = cycle;
      break;
    }
    inbox = sent;
  }
  return run;
}

/** Exact colourability by backtracking with forward checking (small instances only). */
export function solvable(csp: BinaryCsp): boolean {
  const nb: { u: number; c: number; first: boolean }[][] = Array.from({ length: csp.n }, () => []);
  csp.pairs.forEach(([i, j], c) => {
    nb[i].push({ u: j, c, first: true });
    nb[j].push({ u: i, c, first: false });
  });
  const a: number[] = Array(csp.n).fill(-1);
  const go = (i: number): boolean => {
    if (i === csp.n) return true;
    for (let d = 0; d < csp.size; d++) {
      if (nb[i].some((e) => a[e.u] >= 0 && (e.first ? csp.violated(e.c, d, a[e.u]) : csp.violated(e.c, a[e.u], d)))) continue;
      a[i] = d;
      if (go(i + 1)) return true;
      a[i] = -1;
    }
    return false;
  };
  return go(0);
}

/** A random graph with `m` distinct edges on `n` vertices, 3 colours, no planted solution. */
export function randomColouring(n: number, m: number, seed: number) {
  const rng = mulberry32(seed);
  const seen = new Set<number>();
  const pairs: [number, number][] = [];
  while (pairs.length < m) {
    const a = Math.floor(rng() * n);
    const b = Math.floor(rng() * n);
    if (a === b) continue;
    const [i, j] = a < b ? [a, b] : [b, a];
    if (seen.has(i * n + j)) continue;
    seen.add(i * n + j);
    pairs.push([i, j]);
  }
  pairs.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  return colouringCsp(`random${n}`, n, 3, pairs);
}

export const ABT_SIZES = [10, 15, 20];
export const ABT_FAMILIES = ["planted", "random"] as const;
export type AbtFamily = (typeof ABT_FAMILIES)[number];
export const ABT_SEEDS = 30;
export const ABT_BUDGET = 5000;

/** Planted graphs have 2.3 edges per vertex and a hidden 3-colouring; random graphs 2.35 edges per vertex and no guarantee. */
export function abtInstance(family: AbtFamily, n: number, s: number) {
  return family === "planted" ? plantedColouring(n, 3, Math.round(2.3 * n), 72000 + 1000 * n + s) : randomColouring(n, Math.round(2.35 * n), 80000 + 1000 * (n - 10) + s);
}
export const abtStart = (csp: BinaryCsp, s: number) => randomAssignment(csp, mulberry32(95000 + s));

export interface AbtMethodStats {
  /** runs that ended with a solution, runs that ended with "no solution", runs out of budget */
  solved: number;
  refuted: number;
  budget: number;
  /** median cycles (ABT) or rounds (DB) over runs that ended */
  medianCycles: number | null;
  /** median messages over runs that ended (DB: two messages per edge direction per round) */
  medianMessages: number | null;
  /** ABT: largest nogood sent in any run */
  largestNogood: number;
}

export interface AbtRow {
  family: AbtFamily;
  n: number;
  seeds: number;
  /** instances with a 3-colouring (exact check) */
  solvable: number;
  view: AbtMethodStats;
  resolvent: AbtMethodStats;
  db: AbtMethodStats;
}

const med = (xs: number[]) => {
  if (!xs.length) return null;
  const s = xs.slice().sort((x, y) => x - y);
  return s[Math.floor((s.length - 1) / 2)];
};

export function abtRows(seeds = ABT_SEEDS, budget = ABT_BUDGET): AbtRow[] {
  const rows: AbtRow[] = [];
  for (const family of ABT_FAMILIES)
    for (const n of ABT_SIZES) {
      let solvableCount = 0;
      const acc = { view: [] as AbtRun[], resolvent: [] as AbtRun[] };
      const db = { solved: 0, rounds: [] as number[], messages: [] as number[] };
      for (let s = 0; s < seeds; s++) {
        const csp = abtInstance(family, n, s);
        if (solvable(csp)) solvableCount++;
        const start = abtStart(csp, s);
        acc.view.push(abt(csp, start, "view", budget));
        acc.resolvent.push(abt(csp, start, "resolvent", budget));
        const d = distributedBreakout(csp, budget, start);
        if (d.solvedAt !== null) {
          db.solved++;
          db.rounds.push(d.solvedAt);
          db.messages.push(d.solvedAt * 4 * csp.pairs.length);
        }
      }
      const stats = (runs: AbtRun[]): AbtMethodStats => {
        const ended = runs.filter((r) => r.endCycle !== null);
        return {
          solved: runs.filter((r) => r.outcome === "solved").length,
          refuted: runs.filter((r) => r.outcome === "no solution").length,
          budget: runs.filter((r) => r.outcome === "budget").length,
          medianCycles: med(ended.map((r) => r.endCycle!)),
          medianMessages: med(ended.map((r) => r.messages.ok + r.messages.nogood + r.messages.link)),
          largestNogood: Math.max(0, ...runs.map((r) => r.largestNogood)),
        };
      };
      rows.push({ family, n, seeds, solvable: solvableCount, view: stats(acc.view), resolvent: stats(acc.resolvent), db: { solved: db.solved, refuted: 0, budget: seeds - db.solved, medianCycles: med(db.rounds), medianMessages: med(db.messages), largestNogood: 0 } });
    }
  return rows;
}
