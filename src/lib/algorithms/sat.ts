import { mulberry32 } from "@/lib/random/rng";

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
  /** literals read by unit propagation */
  reads: number;
  /** literals read outside propagation (DPLL: choosing a variable and testing for a model; CDCL: conflict analysis) */
  otherReads: number;
}

export function dpll(nVars: number, clauses: Clause[], opts: { maxDecisions?: number; traceLimit?: number; maxReads?: number } = {}): DpllResult {
  const maxDecisions = opts.maxDecisions ?? 1_000_000;
  const maxReads = opts.maxReads ?? Infinity;
  let reads = 0,
    otherReads = 0;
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
        reads++;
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

  const allSatisfied = () =>
    clauses.every((c) =>
      c.some((l) => {
        otherReads++;
        return litVal(l) === 1;
      }),
    );

  const choose = (): number => {
    // most occurrences in the shortest open clauses
    let best = 0,
      bestLen = Infinity;
    const score = new Map<number, number>();
    for (const c of clauses) {
      otherReads += c.length;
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
    if (decisions >= maxDecisions || reads + otherReads > maxReads) {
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
  return { sat: ok, model, decisions, propagations, conflicts, capped, trace, reads, otherReads };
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

/* ---------------- Conflict-driven clause learning ---------------- */

export interface CdclResult extends DpllResult {
  /** work spent choosing decision variables: variables scanned, or heap comparisons with the heap */
  choiceSteps: number;
  /** times the saved phases were replaced (rephasing) */
  rephases: number;
  /** walk rephasing: WalkSAT flips made, over all walks */
  walkFlips: number;
  /** partial restarts: decision levels kept, summed over restarts */
  reusedLevels: number;
  /** clauses learned from conflicts (all of them are implied by the input) */
  learnedCount: number;
  /** literals in all learned clauses (their mean length is learnedLits / learnedCount) */
  learnedLits: number;
  /** decayProbe: the decay chosen, and the literals read by the probes (included in reads / otherReads) */
  probeDecay?: number;
  probeReads?: number;
  /** the first learned clauses, kept for display */
  learned: Clause[];
  /** backjumps that skipped at least one decision level (plain backtracking never does) */
  longJumps: number;
  /** the largest number of decision levels undone by one backjump */
  maxJump: number;
  restarts: number;
  /** learned clauses removed by clause deletion */
  deleted: number;
  /** learned clauses kept at the end */
  learnedLive: number;
  /** sampled after conflicts: conflicts so far and learned clauses held at that moment */
  history: { conflicts: number; learnedLive: number; restart?: boolean; reduce?: boolean }[];
  /** clauses examined by unit propagation (each time one is looked at after a literal became false) */
  visits: number;
}

/** The Luby sequence 1, 1, 2, 1, 1, 2, 4, 1, 1, 2, 1, 1, 2, 4, 8, … (i from 1). */
export function luby(i: number): number {
  for (let k = 1; ; k++) {
    if (i === 2 ** k - 1) return 2 ** (k - 1);
    if (i < 2 ** k - 1) return luby(i - 2 ** (k - 1) + 1);
  }
}

export interface CdclOptions {
  maxConflicts?: number;
  keepLearned?: number;
  /** restart (keep the learned clauses, undo every decision) after luby(k) · restartUnit conflicts */
  restarts?: boolean;
  restartUnit?: number;
  /** geometric restarts instead of Luby: the k-th restart comes after restartUnit · restartGeometric^(k−1) conflicts */
  restartGeometric?: number;
  /**
   * adaptive (glucose-style) restarts instead of a schedule: restart when at least `restartWindow` conflicts have passed
   * since the last restart and the mean LBD (number of distinct decision levels) of the last `restartWindow` learned
   * clauses, times this factor, exceeds the mean LBD over the whole run, i.e. when recent clauses are worse than usual
   */
  restartGlucose?: number;
  /** window for restartGlucose (default 50) */
  restartWindow?: number;
  /** when the learned clauses exceed a limit, delete the less active half (never binary clauses or reasons) */
  deletion?: boolean;
  /** the first limit; it grows by 10% after each reduction */
  firstLimit?: number;
  /** keep one history point every this many conflicts */
  sampleEvery?: number;
  /**
   * Propagation scheme. Off: occurrence lists, so every clause containing ¬p is examined when p becomes true.
   * On: two watched literals, so a clause is examined only when one of its two watched literals becomes false,
   * and nothing is undone on backtracking.
   */
  watched?: boolean;
  /** stop (capped) once propagation and analysis together have read this many literals */
  maxReads?: number;
  /** choose the most active variable from a binary heap instead of scanning every variable (same choices, ties to the lower index) */
  heap?: boolean;
  /** decide a variable's last value instead of always trying true first */
  phaseSaving?: boolean;
  /** VSIDS decay: after each conflict the bump grows by 1 / decay, so older bumps count for less (default 0.95; 1 = no decay) */
  decay?: number;
  /**
   * choose the decay by a probe: run up to this many conflicts at each of DECAYS; if a probe finishes, keep the cheapest
   * finished one, otherwise restart from scratch with the decay whose probe learned the shortest clauses on average.
   * Every probe's reads and conflicts are added to the result.
   */
  decayProbe?: number;
  /**
   * race the decays: run all of DECAYS side by side, one conflict each in turn, and stop when the first finishes. The
   * result is the winner's; every other decay is charged the reads it makes up to the winner's conflict count (at most
   * one conflict more than an exact interleaving, so the charge errs high).
   */
  decayRace?: boolean;
  /** phase saving only for the variables v with phaseMask[v] true (the rest always try true first) */
  phaseMask?: ArrayLike<boolean>;
  /** phase saving only for variables bumped (seen in conflict analysis) within the last `phaseRecent` conflicts */
  phaseRecent?: number;
  /** phase saving, except for the variables of the most recent learned clause (they try true first) */
  phaseSkipLearned?: boolean;
  /**
   * rephasing, with restarts and phase saving: every `rephaseEvery` restarts, replace the saved phases by all-true
   * ("true") or by the longest partial assignment seen at a conflict ("best"; copying it is counted as reads), or
   * ("walk") by the result of a short seeded WalkSAT run on the input clauses that starts from that best assignment
   * (unassigned variables start true) and keeps the assignment with the fewest unsatisfied clauses it met; every
   * clause the walk touches counts as one read
   */
  rephase?: "true" | "best" | "walk";
  rephaseEvery?: number;
  /**
   * partial restarts: instead of going back to level 0, keep the decision levels whose decision variable is at least
   * as active as the variable the solver would decide next (finding it scans the variables, counted as choice steps);
   * those levels would most likely be rebuilt the same way right after a full restart
   */
  restartReuse?: boolean;
  /** walk rephasing: flips per walk (default the number of variables) and the seed of its random choices */
  walkFlips?: number;
  walkSeed?: number;
}

/**
 * CDCL: DPLL plus learning. On a conflict, walk the trail backwards, resolving the conflicting clause with the
 * reasons of the literals assigned at the current level, until one literal of that level is left (the first
 * unique implication point). The result is a new clause, implied by the input, that says which earlier choices
 * cannot hold together. Jump back to the second-highest level in it (possibly far below the current one), where
 * the clause becomes unit and forces the opposite of the implication point. Variables in recent conflicts are
 * preferred for decisions (a simple activity score, bumped on each learned clause and slowly decayed).
 */
export function cdcl(nVars: number, input: Clause[], opts: CdclOptions = {}): CdclResult {
  if (opts.decayRace) {
    const { decayRace: _race, decayProbe: _probe, ...rest } = opts;
    void _race;
    void _probe;
    const runs = DECAYS.map((decay) => ({ decay, r: cdcl(nVars, input, { ...rest, decay }) }));
    const done = runs.filter((x) => !x.r.capped);
    // nobody finished within the caps: every decay ran its whole budget, and the result is the first one's (capped)
    const win = done.length ? done.reduce((b, x) => (x.r.conflicts < b.r.conflicts ? x : b)) : runs[0];
    const others = runs.filter((x) => x !== win).map((x) => (done.length ? cdcl(nVars, input, { ...rest, decay: x.decay, maxConflicts: win.r.conflicts }) : x.r));
    const sum = (f: (r: CdclResult) => number) => others.reduce((a, r) => a + f(r), 0);
    return { ...win.r, reads: win.r.reads + sum((r) => r.reads), otherReads: win.r.otherReads + sum((r) => r.otherReads), conflicts: win.r.conflicts + sum((r) => r.conflicts), probeDecay: done.length ? win.decay : undefined, probeReads: sum((r) => r.reads + r.otherReads) };
  }
  if (opts.decayProbe) {
    const { decayProbe, ...rest } = opts;
    const probes = DECAYS.map((decay) => ({ decay, r: cdcl(nVars, input, { ...rest, decay, maxConflicts: Math.min(decayProbe, rest.maxConflicts ?? 200000) }) }));
    const cost = (r: CdclResult) => r.reads + r.otherReads;
    const probeReads = probes.reduce((a, p) => a + cost(p.r), 0);
    const probeConflicts = probes.reduce((a, p) => a + p.r.conflicts, 0);
    const finished = probes.filter((p) => !p.r.capped);
    // a finished probe is the answer (ties: the earlier decay); its own reads are already in probeReads
    if (finished.length) {
      const best = finished.reduce((b, p) => (cost(p.r) < cost(b.r) ? p : b));
      return { ...best.r, reads: best.r.reads + probeReads - cost(best.r), conflicts: probeConflicts, probeDecay: best.decay, probeReads: probeReads - cost(best.r) };
    }
    const meanLen = (r: CdclResult) => (r.learnedCount ? r.learnedLits / r.learnedCount : Infinity);
    const pick = probes.reduce((b, p) => (meanLen(p.r) < meanLen(b.r) ? p : b));
    const left = rest.maxReads !== undefined ? Math.max(0, rest.maxReads - probeReads) : undefined;
    const r = cdcl(nVars, input, { ...rest, decay: pick.decay, ...(left !== undefined ? { maxReads: left } : {}) });
    return { ...r, reads: r.reads + probeReads, conflicts: r.conflicts + probeConflicts, probeDecay: pick.decay, probeReads };
  }
  const maxConflicts = opts.maxConflicts ?? 200000;
  const keep = opts.keepLearned ?? 20;
  const clauses: Clause[] = input.map((c) => [...new Set(c)]);
  const nInput = clauses.length;
  const removed: boolean[] = [];
  const clauseAct: number[] = [];
  let clauseInc = 1;
  let restarts = 0,
    deleted = 0,
    live = 0,
    limit = opts.firstLimit ?? Math.max(50, Math.floor(nInput / 3)),
    restartAt = (opts.restartUnit ?? 32) * (opts.restartGeometric ? 1 : luby(1)),
    sinceRestart = 0;
  // glucose-style restarts: a ring of the last `win` LBDs and the run's LBD sum
  const win = opts.restartWindow ?? 50;
  const lbdRing = new Float64Array(win);
  let lbdRingSum = 0,
    lbdSum = 0,
    lbdCount = 0;
  const lbdLevels = new Int32Array(nVars + 2);
  let lbdStamp = 0;
  const every = opts.sampleEvery ?? 1;
  const history: CdclResult["history"] = [];
  const watchedMode = !!opts.watched;
  let visits = 0,
    reads = 0,
    otherReads = 0,
    choiceSteps = 0;
  const maxReads = opts.maxReads ?? Infinity;
  const useHeap = !!opts.heap;
  const saved = new Int8Array(nVars + 1);
  // rephasing: the longest partial assignment seen at a conflict
  const best = new Int8Array(nVars + 1);
  let bestLen = 0,
    rephases = 0,
    walkFlipsDone = 0,
    reusedLevels = 0;
  const walkRng = mulberry32(opts.walkSeed ?? 1);
  /** WalkSAT from `start` on the input clauses: noise 0.5, otherwise the flip that breaks fewest clauses */
  const walk = (start: Int8Array): Int8Array => {
    const a = new Int8Array(nVars + 1);
    for (let v = 1; v <= nVars; v++) a[v] = start[v] === -1 ? -1 : 1;
    const pos: number[][] = Array.from({ length: nVars + 1 }, () => []),
      neg: number[][] = Array.from({ length: nVars + 1 }, () => []);
    const tc = new Int32Array(nInput);
    const unsat: number[] = [],
      where = new Int32Array(nInput).fill(-1);
    const add = (ci: number) => {
      where[ci] = unsat.length;
      unsat.push(ci);
    };
    const drop = (ci: number) => {
      const i = where[ci],
        last = unsat.pop()!;
      if (last !== ci) {
        unsat[i] = last;
        where[last] = i;
      }
      where[ci] = -1;
    };
    for (let ci = 0; ci < nInput; ci++) {
      for (const l of clauses[ci]) {
        (l > 0 ? pos : neg)[Math.abs(l)].push(ci);
        if ((l > 0 ? 1 : -1) === a[Math.abs(l)]) tc[ci]++;
      }
      otherReads += clauses[ci].length;
      if (tc[ci] === 0) add(ci);
    }
    const bestA = a.slice();
    let bestUnsat = unsat.length;
    const flips = opts.walkFlips ?? nVars;
    for (let f = 0; f < flips && unsat.length; f++) {
      const c = clauses[unsat[Math.floor(walkRng() * unsat.length)]];
      otherReads++;
      let x: number;
      if (walkRng() < 0.5) x = Math.abs(c[Math.floor(walkRng() * c.length)]);
      else {
        // break count: clauses that x's current literal alone satisfies
        let bx = 0,
          bb = Infinity;
        for (const l of c) {
          const v = Math.abs(l);
          const mine = a[v] === 1 ? pos[v] : neg[v];
          let br = 0;
          for (const ci of mine) if (tc[ci] === 1) br++;
          otherReads += mine.length;
          if (br < bb) [bb, bx] = [br, v];
        }
        x = bx;
      }
      const was = a[x] === 1 ? pos[x] : neg[x],
        now = a[x] === 1 ? neg[x] : pos[x];
      a[x] = a[x] === 1 ? -1 : 1;
      walkFlipsDone++;
      for (const ci of was) if (--tc[ci] === 0) add(ci);
      for (const ci of now) if (tc[ci]++ === 0) drop(ci);
      otherReads += was.length + now.length;
      if (unsat.length < bestUnsat) {
        bestUnsat = unsat.length;
        bestA.set(a);
      }
    }
    return bestA;
  };
  const value = new Int8Array(nVars + 1);
  const level = new Int32Array(nVars + 1);
  const reason = new Int32Array(nVars + 1).fill(-1);
  const activity = new Float64Array(nVars + 1);
  // phaseRecent: the conflict at which each variable was last bumped (-Infinity: never)
  const lastBump = new Float64Array(nVars + 1).fill(-Infinity);
  let inc = 1;
  const occ: number[][] = Array.from({ length: 2 * nVars + 2 }, () => []);
  const li = (l: number) => 2 * Math.abs(l) + (l < 0 ? 1 : 0);
  // occurrence lists: every literal of every clause; watch lists: the first two literals of each clause
  const addOcc = (ci: number) => {
    const c = clauses[ci];
    if (watchedMode) {
      if (c.length >= 2) {
        occ[li(c[0])].push(ci);
        occ[li(c[1])].push(ci);
      }
    } else for (const l of c) occ[li(l)].push(ci);
  };
  clauses.forEach((_, i) => addOcc(i));
  const trail: number[] = [];
  const trailLim: number[] = [];
  const learned: Clause[] = [];
  let decisions = 0,
    propagations = 0,
    conflicts = 0,
    learnedCount = 0,
    learnedLits = 0,
    longJumps = 0,
    maxJump = 0,
    qhead = 0;
  const litVal = (l: number) => (l > 0 ? value[l] : -value[-l]);
  const dl = () => trailLim.length;
  const assign = (l: number, r: number) => {
    const v = Math.abs(l);
    value[v] = l > 0 ? 1 : -1;
    level[v] = dl();
    reason[v] = r;
    trail.push(l);
  };
  const result = (sat: boolean, capped = false): CdclResult => ({
    sat,
    model: sat ? Array.from(value, (x) => x === 1) : null,
    decisions,
    propagations,
    conflicts,
    capped,
    trace: [],
    learnedCount,
    learnedLits,
    learned,
    longJumps,
    maxJump,
    restarts,
    deleted,
    learnedLive: live,
    history,
    visits,
    reads,
    otherReads,
    choiceSteps,
    rephases,
    walkFlips: walkFlipsDone,
    reusedLevels,
  });
  // empty input clauses, then unit clauses at level 0
  for (let i = 0; i < clauses.length; i++) {
    const c = clauses[i];
    if (!c.length) return result(false);
    if (c.length === 1) {
      const v = litVal(c[0]);
      if (v === -1) return result(false);
      if (v === 0) assign(c[0], i);
    }
  }
  const check = (ci: number): number | null | "conflict" => {
    if (removed[ci]) return null;
    visits++;
    let open = 0,
      last = 0;
    for (const l of clauses[ci]) {
      reads++;
      const v = litVal(l);
      if (v === 1) return null;
      if (v === 0) {
        open++;
        last = l;
        if (open > 1) return null;
      }
    }
    return open === 0 ? "conflict" : last;
  };
  /** watched: -p has just become false; move each clause watching it to another literal, or propagate, or fail */
  const propagateWatched = (): number => {
    while (qhead < trail.length) {
      const p = trail[qhead++];
      const fl = -p;
      const ws = occ[li(fl)];
      let i = 0,
        j = 0;
      let confl = -1;
      while (i < ws.length) {
        const ci = ws[i++];
        if (removed[ci]) continue; // deleted: drop the watch
        visits++;
        const c = clauses[ci];
        if (c[0] === fl) [c[0], c[1]] = [c[1], c[0]];
        reads += 2;
        if (litVal(c[0]) === 1) {
          ws[j++] = ci;
          continue;
        }
        let moved = false;
        for (let k = 2; k < c.length; k++) {
          reads++;
          if (litVal(c[k]) !== -1) {
            [c[1], c[k]] = [c[k], c[1]];
            occ[li(c[1])].push(ci);
            moved = true;
            break;
          }
        }
        if (moved) continue;
        ws[j++] = ci;
        if (litVal(c[0]) === -1) {
          confl = ci;
          while (i < ws.length) ws[j++] = ws[i++];
          break;
        }
        assign(c[0], ci);
        propagations++;
      }
      ws.length = j;
      if (confl >= 0) return confl;
    }
    return -1;
  };
  const propagate = (): number => {
    if (watchedMode) return propagateWatched();
    while (qhead < trail.length) {
      const p = trail[qhead++];
      for (const ci of occ[li(-p)]) {
        const r = check(ci);
        if (r === null) continue;
        if (r === "conflict") return ci;
        assign(r, ci);
        propagations++;
      }
    }
    return -1;
  };
  // a binary max-heap of variables by activity (ties: lower index first), with each variable's position
  const heap: number[] = [];
  const pos = new Int32Array(nVars + 1).fill(-1);
  const better = (a: number, b: number) => activity[a] > activity[b] || (activity[a] === activity[b] && a < b);
  const swap = (i: number, j: number) => {
    [heap[i], heap[j]] = [heap[j], heap[i]];
    pos[heap[i]] = i;
    pos[heap[j]] = j;
  };
  const siftUp = (i: number) => {
    while (i > 0) {
      choiceSteps++;
      const parent = (i - 1) >> 1;
      if (!better(heap[i], heap[parent])) break;
      swap(i, parent);
      i = parent;
    }
  };
  const heapUp = (v: number) => {
    if (pos[v] >= 0) siftUp(pos[v]);
  };
  const heapInsert = (v: number) => {
    if (pos[v] >= 0) return;
    heap.push(v);
    pos[v] = heap.length - 1;
    siftUp(heap.length - 1);
  };
  const heapPop = (): number => {
    const top = heap[0];
    const last = heap.pop()!;
    pos[top] = -1;
    if (heap.length) {
      heap[0] = last;
      pos[last] = 0;
      let i = 0;
      for (;;) {
        choiceSteps++;
        const l = 2 * i + 1,
          r = l + 1;
        let m = i;
        if (l < heap.length && better(heap[l], heap[m])) m = l;
        if (r < heap.length && better(heap[r], heap[m])) m = r;
        if (m === i) break;
        swap(i, m);
        i = m;
      }
    }
    return top;
  };
  if (useHeap) for (let v = 1; v <= nVars; v++) heapInsert(v);
  const backtrack = (to: number) => {
    if (dl() <= to) return;
    const start = trailLim[to];
    for (let i = trail.length - 1; i >= start; i--) {
      const v = Math.abs(trail[i]);
      saved[v] = value[v];
      value[v] = 0;
      if (useHeap) heapInsert(v);
      reason[v] = -1;
    }
    trail.length = start;
    trailLim.length = to;
    qhead = Math.min(qhead, start);
  };
  const seen = new Uint8Array(nVars + 1);
  const analyze = (confl: number): { clause: Clause; back: number } => {
    const out: number[] = [0]; // slot 0 for the asserting literal
    let pathC = 0,
      p = 0,
      idx = trail.length - 1,
      c = confl;
    do {
      if (c >= nInput) clauseAct[c] = (clauseAct[c] ?? 0) + clauseInc;
      for (const q of clauses[c]) {
        otherReads++;
        if (q === p) continue;
        const v = Math.abs(q);
        if (seen[v] || level[v] === 0) continue;
        seen[v] = 1;
        activity[v] += inc;
        lastBump[v] = conflicts;
        if (useHeap) heapUp(v);
        if (level[v] === dl()) pathC++;
        else out.push(q);
      }
      while (!seen[Math.abs(trail[idx])]) idx--;
      p = trail[idx--];
      c = reason[Math.abs(p)];
      seen[Math.abs(p)] = 0;
      pathC--;
    } while (pathC > 0);
    out[0] = -p;
    for (const q of out) seen[Math.abs(q)] = 0;
    let back = 0;
    for (let i = 1; i < out.length; i++) back = Math.max(back, level[Math.abs(out[i])]);
    inc /= opts.decay ?? 0.95;
    clauseInc /= 0.999;
    if (inc > 1e100) {
      for (let v = 1; v <= nVars; v++) activity[v] *= 1e-100;
      inc *= 1e-100;
    }
    return { clause: out, back };
  };
  // phaseSkipLearned: variables stamped with the current stamp are in the most recent learned clause
  const inLastLearned = new Int32Array(nVars + 1);
  let lastLearnedStamp = 0;
  const pickHeap = (): number => {
    while (heap.length) {
      const v = heapPop();
      if (value[v] === 0) return v;
    }
    return 0;
  };
  const pick = (): number => {
    if (useHeap) return pickHeap();
    choiceSteps += nVars;
    let best = 0,
      act = -1;
    for (let v = 1; v <= nVars; v++) if (value[v] === 0 && activity[v] > act) [best, act] = [v, activity[v]];
    return best;
  };
  for (;;) {
    const confl = propagate();
    if (reads + otherReads > maxReads) return result(false, true);
    if (confl >= 0) {
      conflicts++;
      if (dl() === 0) return result(false);
      if (conflicts > maxConflicts) return result(false, true);
      if ((opts.rephase === "best" || opts.rephase === "walk") && trail.length > bestLen) {
        bestLen = trail.length;
        for (const l of trail) best[Math.abs(l)] = l > 0 ? 1 : -1;
        otherReads += trail.length;
      }
      const { clause, back } = analyze(confl);
      if (opts.restartGlucose !== undefined) {
        // LBD: distinct decision levels in the learned clause, read before the backjump undoes them
        lbdStamp++;
        let lbd = 0;
        for (const l of clause) {
          const lv = level[Math.abs(l)];
          if (lbdLevels[lv] !== lbdStamp) {
            lbdLevels[lv] = lbdStamp;
            lbd++;
          }
        }
        otherReads += clause.length;
        const slot = lbdCount % win;
        lbdRingSum += lbd - lbdRing[slot];
        lbdRing[slot] = lbd;
        lbdSum += lbd;
        lbdCount++;
      }
      const jump = dl() - back;
      if (jump > 1) longJumps++;
      maxJump = Math.max(maxJump, jump);
      backtrack(back);
      if (opts.phaseSkipLearned) {
        lastLearnedStamp++;
        for (const l of clause) inLastLearned[Math.abs(l)] = lastLearnedStamp;
      }
      clauses.push(clause);
      clauseAct.push(clauseInc);
      learnedCount++;
      learnedLits += clause.length;
      live++;
      sinceRestart++;
      let restarted = false,
        reduced = false;
      if (learned.length < keep) learned.push(clause);
      if (watchedMode && clause.length > 2) {
        // watch the asserting literal and a literal of the level we jump to, so the watches stay valid
        let w = 1;
        for (let k = 2; k < clause.length; k++) if (level[Math.abs(clause[k])] > level[Math.abs(clause[w])]) w = k;
        [clause[1], clause[w]] = [clause[w], clause[1]];
      }
      addOcc(clauses.length - 1);
      assign(clause[0], clauses.length - 1);
      if (opts.deletion && live > limit) {
        // locked clauses are reasons of current assignments; binary clauses are cheap and kept
        const locked = new Set<number>();
        for (const l of trail) if (reason[Math.abs(l)] >= nInput) locked.add(reason[Math.abs(l)]);
        const cand: number[] = [];
        for (let ci = nInput; ci < clauses.length; ci++) if (!removed[ci] && clauses[ci].length > 2 && !locked.has(ci)) cand.push(ci);
        cand.sort((a, b) => (clauseAct[a] ?? 0) - (clauseAct[b] ?? 0));
        for (const ci of cand.slice(0, Math.floor(cand.length / 2))) {
          removed[ci] = true;
          live--;
          deleted++;
        }
        if (!watchedMode) for (let k = 0; k < occ.length; k++) occ[k] = occ[k].filter((ci) => !removed[ci]);
        limit = Math.floor(limit * 1.1);
        reduced = true;
      }
      const glucoseDue = opts.restartGlucose !== undefined && sinceRestart >= win && lbdCount >= win && (lbdRingSum / win) * opts.restartGlucose > lbdSum / lbdCount;
      if (opts.restarts && (opts.restartGlucose !== undefined ? glucoseDue : sinceRestart >= restartAt)) {
        restarts++;
        sinceRestart = 0;
        restartAt = opts.restartGeometric ? Math.round((opts.restartUnit ?? 32) * opts.restartGeometric ** restarts) : (opts.restartUnit ?? 32) * luby(restarts + 1);
        let keepTo = 0;
        if (opts.restartReuse) {
          choiceSteps += nVars;
          let next = 0,
            act = -1;
          for (let v = 1; v <= nVars; v++) if (value[v] === 0 && activity[v] > act) [next, act] = [v, activity[v]];
          if (next) while (keepTo < dl() && activity[Math.abs(trail[trailLim[keepTo]])] >= act) keepTo++;
          reusedLevels += keepTo;
        }
        backtrack(keepTo);
        restarted = true;
        if (opts.rephase && restarts % (opts.rephaseEvery ?? 4) === 0) {
          rephases++;
          if (opts.rephase === "true") saved.fill(0);
          else if (opts.rephase === "walk") saved.set(walk(best));
          else saved.set(best);
        }
      }
      if (conflicts % every === 0 || restarted || reduced) history.push({ conflicts, learnedLive: live, ...(restarted ? { restart: true } : {}), ...(reduced ? { reduce: true } : {}) });
      continue;
    }
    const v = pick();
    if (!v) return result(true);
    decisions++;
    trailLim.push(trail.length);
    const usePhase = opts.phaseSaving && (!opts.phaseMask || opts.phaseMask[v]) && !(opts.phaseSkipLearned && inLastLearned[v] === lastLearnedStamp) && (opts.phaseRecent === undefined || conflicts - lastBump[v] <= opts.phaseRecent);
    assign(usePhase && saved[v] === -1 ? -v : v, -1);
  }
}

/* ---------------- Restarts and clause deletion, side by side ---------------- */

/** Uniform random 3-SAT: m clauses, each of 3 distinct variables with random signs (seeded). */
export function random3Sat(n: number, m: number, seed: number): Clause[] {
  const rng = mulberry32(seed);
  const out: Clause[] = [];
  for (let i = 0; i < m; i++) {
    const vs = new Set<number>();
    while (vs.size < 3) vs.add(1 + Math.floor(rng() * n));
    out.push([...vs].map((v) => (rng() < 0.5 ? -v : v)));
  }
  return out;
}

export type CdclVariant = "plain" | "restarts" | "deletion" | "both";
export const CDCL_VARIANTS: CdclVariant[] = ["plain", "restarts", "deletion", "both"];

export interface CdclVariantRow {
  variant: CdclVariant;
  sat: boolean;
  capped: boolean;
  conflicts: number;
  decisions: number;
  learned: number;
  live: number;
  deleted: number;
  restarts: number;
  /** clauses examined and literals read by unit propagation */
  visits: number;
  reads: number;
  /** learned clauses held, sampled every few conflicts (plus every restart and reduction) */
  history: CdclResult["history"];
}

/** Solve one formula four times: plain CDCL, with Luby restarts, with clause deletion, with both. */
export function cdclVariants(nVars: number, clauses: Clause[], maxConflicts = 100000, sampleEvery = 10, watched = false): CdclVariantRow[] {
  return CDCL_VARIANTS.map((variant) => {
    const r = cdcl(nVars, clauses, { maxConflicts, keepLearned: 0, restarts: variant === "restarts" || variant === "both", deletion: variant === "deletion" || variant === "both", sampleEvery, watched });
    if (r.sat && !satisfies(r.model!, clauses)) throw new Error("CDCL returned a non-model");
    return { variant, sat: r.sat, capped: r.capped, conflicts: r.conflicts, decisions: r.decisions, learned: r.learnedCount, live: r.learnedLive, deleted: r.deleted, restarts: r.restarts, visits: r.visits, reads: r.reads, history: r.history };
  });
}

export interface CdclBatchRow {
  seed: number;
  sat: boolean;
  conflicts: Record<CdclVariant, number>;
  live: Record<CdclVariant, number>;
  reads: Record<CdclVariant, number>;
}

/** The four variants on `seeds` random 3-SAT formulas with n variables and round(ratio·n) clauses. */
export function cdclBatch(n: number, ratio: number, seeds: number[], maxConflicts = 100000, onRow?: (done: number, total: number) => void, watched = false): CdclBatchRow[] {
  return seeds.map((seed, i) => {
    const rows = cdclVariants(n, random3Sat(n, Math.round(ratio * n), seed), maxConflicts, maxConflicts, watched);
    onRow?.(i + 1, seeds.length);
    const pick = (k: "conflicts" | "live" | "reads") => Object.fromEntries(rows.map((r) => [r.variant, r[k]])) as Record<CdclVariant, number>;
    return { seed, sat: rows[0].sat, conflicts: pick("conflicts"), live: pick("live"), reads: pick("reads") };
  });
}

/* ---------------- Choosing the next variable: a heap, and phase saving ---------------- */

/** scan or heap: how the most active variable is found; phase: decide its last value instead of true. */
export type ChoiceVariant = "scan" | "heap" | "scan-phase" | "heap-phase";
export const CHOICE_VARIANTS: ChoiceVariant[] = ["scan", "heap", "scan-phase", "heap-phase"];
export const choiceOptions = (v: ChoiceVariant): Pick<CdclOptions, "heap" | "phaseSaving"> => ({ heap: v.startsWith("heap"), phaseSaving: v.endsWith("phase") });

export interface ChoiceTotals {
  variant: ChoiceVariant;
  /** formulas (or planning problems) decided within the conflict cap */
  solved: number;
  conflicts: number;
  decisions: number;
  /** literals read by propagation and conflict analysis */
  reads: number;
  /** variables compared while choosing decisions: nVars per scan, or heap comparisons */
  choiceSteps: number;
}

export interface ChoiceBatchRow {
  /** the seed (random formulas) or the horizon (planning) */
  id: number;
  sat: boolean;
  conflicts: Record<ChoiceVariant, number>;
  reads: Record<ChoiceVariant, number>;
  choiceSteps: Record<ChoiceVariant, number>;
}

/** CDCL with watched literals, four ways of choosing, on `seeds` random 3-SAT formulas (same formulas for all four). */
export function cdclChoiceBatch(n: number, ratio: number, seeds: number[], restarts: boolean, maxConflicts = 100000, onRow?: (done: number, total: number) => void): { rows: ChoiceBatchRow[]; totals: ChoiceTotals[] } {
  const totals = CHOICE_VARIANTS.map((variant): ChoiceTotals => ({ variant, solved: 0, conflicts: 0, decisions: 0, reads: 0, choiceSteps: 0 }));
  const rows = seeds.map((seed, i) => {
    const clauses = random3Sat(n, Math.round(ratio * n), seed);
    const row: ChoiceBatchRow = { id: seed, sat: false, conflicts: {} as ChoiceBatchRow["conflicts"], reads: {} as ChoiceBatchRow["reads"], choiceSteps: {} as ChoiceBatchRow["choiceSteps"] };
    CHOICE_VARIANTS.forEach((v, k) => {
      const r = cdcl(n, clauses, { watched: true, keepLearned: 0, maxConflicts, restarts, ...choiceOptions(v) });
      if (r.sat && !satisfies(r.model!, clauses)) throw new Error("CDCL returned a non-model");
      if (k === 0) row.sat = r.sat;
      row.conflicts[v] = r.conflicts;
      row.reads[v] = r.reads + r.otherReads;
      row.choiceSteps[v] = r.choiceSteps;
      const t = totals[k];
      if (!r.capped) t.solved++;
      t.conflicts += r.conflicts;
      t.decisions += r.decisions;
      t.reads += r.reads + r.otherReads;
      t.choiceSteps += r.choiceSteps;
    });
    onRow?.(i + 1, seeds.length);
    return row;
  });
  return { rows, totals };
}

/** Rephasing on a random batch, with restarts: heap without and with phase saving, the three rephasing targets, and partial restarts without and with phase saving. */
export type RephaseMode = "none" | "all" | "rephase-true" | "rephase-best" | "rephase-walk" | "reuse-none" | "reuse-all" | "recent-8" | "recent-64";
export const REPHASE_MODES: RephaseMode[] = ["none", "all", "rephase-true", "rephase-best", "rephase-walk", "reuse-none", "reuse-all", "recent-8", "recent-64"];
export function cdclRephaseBatch(n: number, ratio: number, seeds: number[], maxConflicts = 100000, rephaseEvery = 4): { scope: RephaseMode; reads: number; conflicts: number; solved: number; walkFlips: number }[] {
  const totals = REPHASE_MODES.map((scope) => ({ scope, reads: 0, conflicts: 0, solved: 0, walkFlips: 0 }));
  for (const seed of seeds) {
    const clauses = random3Sat(n, Math.round(ratio * n), seed);
    REPHASE_MODES.forEach((mode, k) => {
      const rephase = mode.startsWith("rephase-") ? (mode.slice(8) as "true" | "best" | "walk") : undefined;
      const r = cdcl(n, clauses, { watched: true, keepLearned: 0, maxConflicts, restarts: true, heap: true, phaseSaving: mode !== "none" && mode !== "reuse-none", restartReuse: mode.startsWith("reuse-"), ...(mode.startsWith("recent-") ? { phaseRecent: Number(mode.slice(7)) } : {}), ...(rephase ? { rephase, rephaseEvery, walkSeed: seed } : {}) });
      if (r.sat && !satisfies(r.model!, clauses)) throw new Error("CDCL returned a non-model");
      const t = totals[k];
      t.reads += r.reads + r.otherReads;
      t.conflicts += r.conflicts;
      t.walkFlips += r.walkFlips;
      if (!r.capped) t.solved++;
    });
  }
  return totals;
}

/** VSIDS decay factors swept by the CDCL choosing panel (0.95 is the solver's default). */
export const DECAYS = [0.8, 0.9, 0.95, 0.99];

/**
 * The decay sweep on a random batch: heap choice with phase saving off and on, at each decay, with or without
 * restarts (the same settings as cdclRephaseBatch). Totals are summed over the seeds.
 */
export function cdclDecayBatch(n: number, ratio: number, seeds: number[], restarts: boolean, maxConflicts = 100000, probe?: number, race = false): { decay: number | "probe" | "race"; phase: "none" | "all"; reads: number; conflicts: number; solved: number }[] {
  // extra rows: the decay chosen by a probe of `probe` conflicts per decay, and the race of all decays
  const kinds: (number | "probe" | "race")[] = [...DECAYS, ...(probe ? ["probe" as const] : []), ...(race ? ["race" as const] : [])];
  const out = kinds.flatMap((decay) => (["none", "all"] as const).map((phase) => ({ decay, phase, reads: 0, conflicts: 0, solved: 0 })));
  for (const seed of seeds) {
    const clauses = random3Sat(n, Math.round(ratio * n), seed);
    for (const t of out) {
      const r = cdcl(n, clauses, { watched: true, keepLearned: 0, maxConflicts, restarts, heap: true, phaseSaving: t.phase === "all", ...(t.decay === "probe" ? { decayProbe: probe } : t.decay === "race" ? { decayRace: true } : { decay: t.decay }) });
      if (r.sat && !satisfies(r.model!, clauses)) throw new Error("CDCL returned a non-model");
      t.reads += r.reads + r.otherReads;
      t.conflicts += r.conflicts;
      if (!r.capped) t.solved++;
    }
  }
  return out;
}

/** Restart schedules swept by the CDCL choosing panel (Luby with unit 32 is the solver's default). */
export const RESTART_SCHEDULES = [
  { id: "luby-16", restartUnit: 16 },
  { id: "luby-32", restartUnit: 32 },
  { id: "luby-100", restartUnit: 100 },
  { id: "luby-400", restartUnit: 400 },
  { id: "geometric-32x1.2", restartUnit: 32, restartGeometric: 1.2 },
  { id: "glucose-0.8", restartGlucose: 0.8 },
  { id: "glucose-1-w20", restartGlucose: 1, restartWindow: 20 },
] as const;
export type RestartSchedule = (typeof RESTART_SCHEDULES)[number]["id"];

/** The restart-schedule sweep on a random batch: heap choice with phase saving off and on, under each schedule. */
export function cdclRestartBatch(n: number, ratio: number, seeds: number[], maxConflicts = 100000): { schedule: RestartSchedule; phase: "none" | "all"; reads: number; conflicts: number; restarts: number; solved: number }[] {
  const out = RESTART_SCHEDULES.flatMap((sc) => (["none", "all"] as const).map((phase) => ({ schedule: sc.id as RestartSchedule, sc, phase, reads: 0, conflicts: 0, restarts: 0, solved: 0 })));
  for (const seed of seeds) {
    const clauses = random3Sat(n, Math.round(ratio * n), seed);
    for (const t of out) {
      const { id: _id, ...sched } = t.sc;
      void _id;
      const r = cdcl(n, clauses, { watched: true, keepLearned: 0, maxConflicts, restarts: true, heap: true, phaseSaving: t.phase === "all", ...sched });
      if (r.sat && !satisfies(r.model!, clauses)) throw new Error("CDCL returned a non-model");
      t.reads += r.reads + r.otherReads;
      t.conflicts += r.conflicts;
      t.restarts += r.restarts;
      if (!r.capped) t.solved++;
    }
  }
  return out.map(({ schedule, phase, reads, conflicts, restarts, solved }) => ({ schedule, phase, reads, conflicts, restarts, solved }));
}

export interface RestartReliabilityRow {
  schedule: RestartSchedule;
  phase: "none" | "all";
  /** literals read, summed over the formulas */
  reads: number;
  /** geometric mean, over formulas, of this setting's reads ÷ the default's (Luby × 32, phase saving off) on the same formula */
  ratio: number;
  /** 95% bootstrap interval of that geometric mean (resampling formulas) */
  lo: number;
  hi: number;
  /** cheaper: the whole interval below 1; dearer: above 1; unclear otherwise; default: the reference itself */
  verdict: "cheaper" | "dearer" | "unclear" | "default";
}

/**
 * Which restart settings differ reliably from the default? Every schedule × phase setting on the same formulas, each
 * compared with Luby × 32 without phase saving formula by formula (log of the read ratio), with a bootstrap interval.
 */
export function cdclRestartReliability(n: number, ratio: number, seeds: number[], maxConflicts = 100000, onRow?: (done: number, total: number) => void): RestartReliabilityRow[] {
  const settings = RESTART_SCHEDULES.flatMap((sc) => (["none", "all"] as const).map((phase) => ({ sc, phase })));
  const reads = settings.map(() => [] as number[]);
  seeds.forEach((seed, k) => {
    const clauses = random3Sat(n, Math.round(ratio * n), seed);
    settings.forEach((s, i) => {
      const { id: _id, ...sched } = s.sc;
      void _id;
      const r = cdcl(n, clauses, { watched: true, keepLearned: 0, maxConflicts, restarts: true, heap: true, phaseSaving: s.phase === "all", ...sched });
      if (r.sat && !satisfies(r.model!, clauses)) throw new Error("CDCL returned a non-model");
      reads[i].push(r.reads + r.otherReads);
    });
    onRow?.(k + 1, seeds.length);
  });
  const base = settings.findIndex((s) => s.sc.id === "luby-32" && s.phase === "none");
  return settings.map((s, i) => {
    const { ratio: gm, lo, hi } = ratioInterval(reads[i], reads[base]);
    const verdict = i === base ? "default" : hi < 1 ? "cheaper" : lo > 1 ? "dearer" : "unclear";
    return { schedule: s.sc.id as RestartSchedule, phase: s.phase, reads: reads[i].reduce((a, x) => a + x, 0), ratio: gm, lo, hi, verdict };
  });
}

/**
 * Paired comparison of two cost lists on the same instances: the geometric mean of xs[j] / base[j] with a 95%
 * bootstrap interval from resampling instances (seeded, so the interval is reproducible).
 */
export function ratioInterval(xs: number[], base: number[]): { ratio: number; lo: number; hi: number } {
  const logs = xs.map((x, j) => Math.log(x / base[j]));
  const mean = logs.reduce((a, x) => a + x, 0) / logs.length;
  const rng = mulberry32(7);
  const means: number[] = [];
  for (let b = 0; b < 2000; b++) {
    let sum = 0;
    for (let j = 0; j < logs.length; j++) sum += logs[Math.floor(rng() * logs.length)];
    means.push(sum / logs.length);
  }
  means.sort((a, b) => a - b);
  return { ratio: Math.exp(mean), lo: Math.exp(means[50]), hi: Math.exp(means[1949]) };
}
