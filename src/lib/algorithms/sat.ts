/**
 * DPLL for CNF formulas. Variables are 1..n; a literal is +v or −v; a clause is an array of literals.
 *
 * DPLL(F, assignment):
 *   1. unit propagation: while some clause has every literal false but one unassigned literal, set that literal true;
 *      if a clause has every literal false, backtrack (a conflict);
 *   2. if every clause has a true literal, the assignment satisfies F;
 *   3. choose an unassigned variable (here: the one occurring most often in the shortest open clauses), try it
 *      true, and on failure false.
 * It is complete: either a model is found or every branch ends in a conflict, which proves F unsatisfiable.
 */

export type Clause = number[];

export interface DpllStep {
  kind: "decide" | "propagate" | "conflict" | "backtrack" | "sat";
  literal?: number;
  /** for propagate: the clause that forced the literal; for conflict: the falsified clause */
  clause?: number;
  depth: number;
}

export interface DpllResult {
  sat: boolean;
  /** model[v] for v = 1..n (index 0 unused); null when unsatisfiable or stopped */
  model: boolean[] | null;
  decisions: number;
  propagations: number;
  conflicts: number;
  /** stopped by the decision cap before an answer */
  capped: boolean;
  /** the first steps of the search (for small formulas), when requested */
  trace: DpllStep[];
}

export function dpll(nVars: number, clauses: Clause[], opts: { maxDecisions?: number; traceLimit?: number } = {}): DpllResult {
  const maxDecisions = opts.maxDecisions ?? 1_000_000;
  const traceLimit = opts.traceLimit ?? 0;
  const value = new Int8Array(nVars + 1); // 0 unassigned, 1 true, -1 false
  const occurs: number[][] = Array.from({ length: nVars + 1 }, () => []);
  clauses.forEach((c, i) => {
    for (const l of c) occurs[Math.abs(l)].push(i);
  });
  const trail: number[] = [];
  const trace: DpllStep[] = [];
  let decisions = 0,
    propagations = 0,
    conflicts = 0,
    capped = false;
  const litVal = (l: number) => (l > 0 ? value[l] : -value[-l]);
  const assign = (l: number) => {
    value[Math.abs(l)] = l > 0 ? 1 : -1;
    trail.push(l);
  };
  const log = (s: DpllStep) => {
    if (trace.length < traceLimit) trace.push(s);
  };

  /** propagate from the clauses touching the variables assigned since `from`; false on a conflict */
  const propagate = (from: number, depth: number): boolean => {
    // the first call checks every clause (unit clauses and empty clauses of the input)
    const check = (ci: number): number | null | "conflict" => {
      let unassigned = 0,
        last = 0;
      for (const l of clauses[ci]) {
        const v = litVal(l);
        if (v === 1) return null;
        if (v === 0) {
          unassigned++;
          last = l;
          if (unassigned > 1) return null;
        }
      }
      if (unassigned === 0) return "conflict";
      return last;
    };
    let queue: number[] = from < 0 ? clauses.map((_, i) => i) : [];
    let head = from < 0 ? 0 : from;
    for (;;) {
      if (!queue.length) {
        if (head >= trail.length) return true;
        queue = occurs[Math.abs(trail[head++])];
      }
      const batch = queue;
      queue = [];
      for (const ci of batch) {
        const r = check(ci);
        if (r === null) continue;
        if (r === "conflict") {
          conflicts++;
          log({ kind: "conflict", clause: ci, depth });
          return false;
        }
        assign(r);
        propagations++;
        log({ kind: "propagate", literal: r, clause: ci, depth });
      }
    }
  };

  const allSatisfied = () => clauses.every((c) => c.some((l) => litVal(l) === 1));

  const choose = (): number => {
    // most occurrences in the shortest open clauses
    let best = 0,
      bestLen = Infinity;
    const score = new Map<number, number>();
    for (const c of clauses) {
      if (c.some((l) => litVal(l) === 1)) continue;
      const open = c.filter((l) => litVal(l) === 0);
      if (!open.length) continue;
      if (open.length < bestLen) {
        bestLen = open.length;
        score.clear();
      }
      if (open.length === bestLen) for (const l of open) score.set(Math.abs(l), (score.get(Math.abs(l)) ?? 0) + 1);
    }
    let top = -1;
    for (const [v, s] of score) if (s > top || (s === top && v < best)) [top, best] = [s, v];
    return best;
  };

  const undo = (to: number) => {
    while (trail.length > to) value[Math.abs(trail.pop()!)] = 0;
  };

  const search = (depth: number): boolean => {
    if (allSatisfied()) {
      log({ kind: "sat", depth });
      return true;
    }
    if (decisions >= maxDecisions) {
      capped = true;
      return false;
    }
    const v = choose();
    if (!v) return allSatisfied();
    for (const l of [v, -v]) {
      decisions++;
      const mark = trail.length;
      log({ kind: "decide", literal: l, depth });
      assign(l);
      if (propagate(mark, depth + 1) && search(depth + 1)) return true;
      undo(mark);
      if (capped) return false;
      log({ kind: "backtrack", literal: l, depth });
    }
    return false;
  };

  const ok = propagate(-1, 0) && search(0);
  const model = ok ? Array.from(value, (x) => x === 1) : null;
  return { sat: ok, model, decisions, propagations, conflicts, capped, trace };
}

/** Check a model against the clauses. */
export const satisfies = (model: boolean[], clauses: Clause[]) => clauses.every((c) => c.some((l) => (l > 0 ? model[l] : !model[-l])));

export type ClauseStatus = "satisfied" | "unit" | "conflict" | "open";

export interface DpllFrame {
  step: DpllStep | null;
  /** the assigned literals, in order */
  trail: number[];
  /** the trail position of each decision (for drawing decision levels) */
  decisions: number[];
  status: ClauseStatus[];
}

/** Replay a DPLL trace into immutable frames: the assignment after each logged step and every clause's status. */
export function dpllFrames(clauses: Clause[], trace: DpllStep[]): DpllFrame[] {
  const frames: DpllFrame[] = [];
  // a stack of decision levels; level 0 holds literals propagated before any decision
  const levels: number[][] = [[]];
  const snap = (step: DpllStep | null) => {
    const trail = levels.flat();
    const val = new Map<number, boolean>();
    for (const l of trail) val.set(Math.abs(l), l > 0);
    const lit = (l: number) => (val.has(Math.abs(l)) ? val.get(Math.abs(l)) === l > 0 : null);
    const status = clauses.map<ClauseStatus>((c) => {
      if (c.some((l) => lit(l) === true)) return "satisfied";
      const open = c.filter((l) => lit(l) === null).length;
      return open === 0 ? "conflict" : open === 1 ? "unit" : "open";
    });
    const decisions: number[] = [];
    let pos = levels[0].length;
    for (let i = 1; i < levels.length; i++) {
      decisions.push(pos);
      pos += levels[i].length;
    }
    frames.push({ step, trail, decisions, status });
  };
  snap(null);
  for (const s of trace) {
    if (s.kind === "decide") levels.push([s.literal!]);
    else if (s.kind === "propagate") levels[levels.length - 1].push(s.literal!);
    else if (s.kind === "backtrack") {
      // undo the level that started with this decision (deeper levels were already undone)
      while (levels.length > 1 && levels[levels.length - 1][0] !== s.literal) levels.pop();
      if (levels.length > 1) levels.pop();
    }
    snap(s);
  }
  return frames;
}
