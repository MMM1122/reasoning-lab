/**
 * Asynchronous weak-commitment search (Yokoo, CP 1995) for distributed binary constraint problems, one agent per
 * variable. It is asynchronous backtracking with changing priorities:
 *
 * - every agent has a priority, 0 at the start; a higher number ranks higher, and equal numbers rank by agent index
 *   (lower index higher);
 * - `ok?` messages carry an agent's value and priority to all its neighbours (links run both ways, because who ranks
 *   higher can change);
 * - an agent's value must agree with its constraints to higher-ranked agents and with the stored nogoods in which it
 *   ranks lowest; when the current value fails, it takes the passing value with the fewest conflicts with lower-ranked
 *   neighbours (ties: lowest value);
 * - when no value passes, it builds a nogood from the higher-ranked assignments that rule out its values. An empty
 *   nogood means no solution. A nogood it has not sent before goes to every agent it names; the agent then raises its
 *   own priority to one more than the highest priority among its neighbours and takes the value with the fewest
 *   conflicts with them all. If it has sent the same nogood before, it waits (this is what keeps the search complete).
 * - an agent receiving a nogood stores it and asks for a link to any agent in it that is not yet a neighbour.
 *
 * As in `abt.ts`, the run is simulated in synchronous cycles and ends at quiescence (a solution) or the empty nogood.
 */
import { queensCsp, type BinaryCsp } from "./breakout";
import { abt, abtInstance, abtStart, solvable, type NogoodKind, type Pairs } from "./abt";

export interface AwcMessage {
  cycle: number;
  from: number;
  to: number;
  kind: "ok" | "nogood" | "link";
  value?: number;
  priority?: number;
  nogood?: Pairs;
}

export interface AwcCycle {
  cycle: number;
  sent: AwcMessage[];
  values: number[];
  priorities: number[];
  stored: number[];
}

export interface AwcRun {
  start: number[];
  cycles: AwcCycle[];
  outcome: "solved" | "no solution" | "budget";
  endCycle: number | null;
  messages: { ok: number; nogood: number; link: number };
  /** nogoods first sent (each one raises the sender's priority) */
  raises: number;
  emptyBy: number | null;
  /** the nogoods each agent holds at the end */
  nogoods: Pairs[][];
}

const keyOf = (p: Pairs) => p.map(([a, v]) => `${a}=${v}`).join(",");

export function awc(csp: BinaryCsp, start: number[], kind: NogoodKind, maxCycles: number): AwcRun {
  const n = csp.n;
  const nb: { u: number; c: number; first: boolean }[][] = Array.from({ length: n }, () => []);
  csp.pairs.forEach(([i, j], c) => {
    nb[i].push({ u: j, c, first: true });
    nb[j].push({ u: i, c, first: false });
  });
  const viol = (e: { c: number; first: boolean }, x: number, y: number) => (e.first ? csp.violated(e.c, x, y) : csp.violated(e.c, y, x));
  const value = start.slice();
  const prio = Array(n).fill(0);
  /** what each agent has heard: value and priority of other agents */
  const view: Map<number, { v: number; p: number }>[] = Array.from({ length: n }, () => new Map());
  const links: Set<number>[] = Array.from({ length: n }, (_, i) => new Set(nb[i].map((e) => e.u)));
  const nogoods: Pairs[][] = Array.from({ length: n }, () => []);
  const stored: Set<string>[] = Array.from({ length: n }, () => new Set());
  const sentBefore: Set<string>[] = Array.from({ length: n }, () => new Set());
  const run: AwcRun = { start: start.slice(), cycles: [], outcome: "budget", endCycle: null, messages: { ok: 0, nogood: 0, link: 0 }, raises: 0, emptyBy: null, nogoods: [] };
  const count = (ms: AwcMessage[]) => {
    for (const m of ms) run.messages[m.kind]++;
  };
  const okTo = (i: number, cycle: number, to: Iterable<number>): AwcMessage[] => [...to].map((j) => ({ cycle, from: i, to: j, kind: "ok" as const, value: value[i], priority: prio[i] }));
  const first: AwcMessage[] = [];
  for (let i = 0; i < n; i++) first.push(...okTo(i, 0, links[i]));
  count(first);
  run.cycles.push({ cycle: 0, sent: first, values: value.slice(), priorities: prio.slice(), stored: nogoods.map((x) => x.length) });
  let inbox = first;

  /** true when agent a (known to i with priority p) ranks above i */
  const above = (i: number, a: number) => {
    const pa = view[i].get(a)?.p ?? 0;
    return pa > prio[i] || (pa === prio[i] && a < i);
  };
  const reasons = (i: number, d: number): Pairs[] => {
    const out: Pairs[] = [];
    for (const e of nb[i]) if (view[i].has(e.u) && above(i, e.u) && viol(e, d, view[i].get(e.u)!.v)) out.push([[e.u, view[i].get(e.u)!.v]]);
    for (const g of nogoods[i]) {
      const own = g.find(([a]) => a === i);
      if (!own || own[1] !== d) continue;
      if (g.every(([a, v]) => a === i || (view[i].get(a)?.v === v && above(i, a)))) out.push(g.filter(([a]) => a !== i));
    }
    return out;
  };
  const lowerConflicts = (i: number, d: number, all: boolean) => nb[i].filter((e) => view[i].has(e.u) && (all || !above(i, e.u)) && viol(e, d, view[i].get(e.u)!.v)).length;
  const minConflict = (i: number, candidates: number[], all: boolean) => {
    let best = candidates[0];
    let bc = Infinity;
    for (const d of candidates) {
      const c = lowerConflicts(i, d, all);
      if (c < bc) {
        bc = c;
        best = d;
      }
    }
    return best;
  };

  for (let cycle = 1; cycle <= maxCycles; cycle++) {
    const sent: AwcMessage[] = [];
    const byAgent: AwcMessage[][] = Array.from({ length: n }, () => []);
    for (const m of inbox) byAgent[m.to].push(m);
    let empty = false;
    for (let i = 0; i < n && !empty; i++) {
      if (!byAgent[i].length) continue;
      const before = { v: value[i], p: prio[i] };
      const replyTo = new Set<number>();
      for (const m of byAgent[i]) {
        if (m.kind === "ok") view[i].set(m.from, { v: m.value!, p: m.priority! });
        else if (m.kind === "link") {
          links[i].add(m.from);
          replyTo.add(m.from);
        } else {
          const g = m.nogood!;
          const k = keyOf(g);
          if (!stored[i].has(k)) {
            stored[i].add(k);
            nogoods[i].push(g);
          }
          for (const [a, v] of g) {
            if (a === i || links[i].has(a)) continue;
            links[i].add(a);
            if (!view[i].has(a)) view[i].set(a, { v, p: 0 });
            sent.push({ cycle, from: i, to: a, kind: "link" });
          }
        }
      }
      if (reasons(i, value[i]).length > 0) {
        const passing = Array.from({ length: csp.size }, (_, d) => d).filter((d) => reasons(i, d).length === 0);
        if (passing.length) value[i] = minConflict(i, passing, false);
        else {
          let nogood: Pairs;
          if (kind === "view") nogood = [...view[i].entries()].filter(([a]) => above(i, a)).map(([a, x]) => [a, x.v] as [number, number]);
          else {
            const union = new Map<number, number>();
            for (let d = 0; d < csp.size; d++) {
              const rs = reasons(i, d).map((r) => ({ r, size: r.length }));
              rs.sort((p, q) => p.size - q.size);
              for (const [a, v] of rs[0].r) union.set(a, v);
            }
            nogood = [...union.entries()];
          }
          nogood.sort((p, q) => p[0] - q[0]);
          if (nogood.length === 0) {
            empty = true;
            run.emptyBy = i;
            break;
          }
          const k = keyOf(nogood);
          if (!sentBefore[i].has(k)) {
            sentBefore[i].add(k);
            run.raises++;
            for (const [a] of nogood) sent.push({ cycle, from: i, to: a, kind: "nogood", nogood });
            prio[i] = 1 + Math.max(0, ...[...links[i]].map((a) => view[i].get(a)?.p ?? 0));
            // now above every linked agent, only nogoods naming no one else (unary ones) can still rule a value out
            const open = Array.from({ length: csp.size }, (_, d) => d).filter((d) => reasons(i, d).length === 0);
            value[i] = minConflict(i, open.length ? open : [value[i]], true);
          }
        }
      }
      if (value[i] !== before.v || prio[i] !== before.p) sent.push(...okTo(i, cycle, links[i]));
      else sent.push(...okTo(i, cycle, replyTo));
    }
    count(sent);
    run.cycles.push({ cycle, sent, values: value.slice(), priorities: prio.slice(), stored: nogoods.map((x) => x.length) });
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
  run.nogoods = nogoods;
  return run;
}

export const AWC_PROBLEMS = ["queens8", "queens12", "queens16", "planted10", "planted20", "planted40", "random10", "random15", "random20"];
export const AWC_SEEDS = 30;
export const AWC_BUDGET = 3000;

export function awcInstance(problem: string, s: number): BinaryCsp {
  const n = Number(problem.replace(/\D+/, ""));
  if (problem.startsWith("queens")) return queensCsp(n);
  return abtInstance(problem.startsWith("planted") ? "planted" : "random", n, s);
}

export interface AwcStats {
  solved: number;
  refuted: number;
  budget: number;
  /** medians over the runs that ended */
  medianCycles: number | null;
  medianMessages: number | null;
}

export interface AwcRow {
  problem: string;
  seeds: number;
  /** instances with a solution (n-queens: every start of the one instance) */
  solvable: number;
  abt: AwcStats;
  awc: AwcStats & { medianRaises: number | null };
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = xs.slice().sort((x, y) => x - y);
  return s[Math.floor((s.length - 1) / 2)];
};

export function awcRows(seeds = AWC_SEEDS, budget = AWC_BUDGET): AwcRow[] {
  return AWC_PROBLEMS.map((problem) => {
    const a: AwcRun[] = [];
    const b: ReturnType<typeof abt>[] = [];
    let solvableCount = 0;
    for (let s = 0; s < seeds; s++) {
      const csp = awcInstance(problem, s);
      if (solvable(csp)) solvableCount++;
      const start = abtStart(csp, s);
      a.push(awc(csp, start, "resolvent", budget));
      b.push(abt(csp, start, "resolvent", budget));
    }
    const stats = (runs: { outcome: string; endCycle: number | null; messages: { ok: number; nogood: number; link: number } }[]): AwcStats => {
      const ended = runs.filter((r) => r.endCycle !== null);
      return {
        solved: runs.filter((r) => r.outcome === "solved").length,
        refuted: runs.filter((r) => r.outcome === "no solution").length,
        budget: runs.filter((r) => r.outcome === "budget").length,
        medianCycles: median(ended.map((r) => r.endCycle!)),
        medianMessages: median(ended.map((r) => r.messages.ok + r.messages.nogood + r.messages.link)),
      };
    };
    return { problem, seeds, solvable: solvableCount, abt: stats(b), awc: { ...stats(a), medianRaises: median(a.filter((r) => r.endCycle !== null).map((r) => r.raises)) } };
  });
}
