import { actionCost, applicable, apply, hAdd, hFF, planCost, satisfiesGoal, stateKey, type PlanningProblem, type StripsAction } from "./planning";
import { hLmCut } from "./lmcut";
import { MinHeap } from "./heap";
import { groundReachable, toProblem } from "./schemas";
import { leagueInstance, type LeagueInstanceConfig } from "./league";
import { work } from "./work";
import { mulberry32 } from "@/lib/random/rng";

/**
 * A heuristic portfolio under a shared budget: the meta-reasoning question asked of planners.
 *
 * Three object-level searches, each resumable one expansion at a time:
 *   goal-count greedy (cheap and easily misled), h_FF greedy (informed, not optimal), A* with LM-cut (optimal, cautious).
 * Three controllers decide which search gets the next expansion:
 *   A · Fixed: one member for the whole budget.
 *   B · Round-robin: equal slices in turn, no monitoring (a classic portfolio baseline).
 *   C · Meta: every k expansions it pays c_meta to look at the current member's progress (how far its best h has
 *       fallen, relative to where it started, over the last window). If the member has stagnated and another
 *       member's last observed rate is higher (untried members count as promising), it pays c_switch and switches.
 *       Searches are paused, not restarted, so a switch loses no search work.
 *   D · Cost-aware: every k expansions it pays c_meta to estimate, for each member it has tried, the budget that
 *       member still needs: its best h divided by its observed pace (h removed per unit of budget spent on it).
 *       It stays while the current member's estimate fits in the budget left and no tried member's estimate plus
 *       c_switch is lower; otherwise it switches to the cheapest tried member, or, when the current one has also
 *       stalled (no fall in best h for `stagnation` expansions) and nothing tried looks cheaper, to an untried one. Unlike C it counts the budget left and
 *       the switch cost, and in the work unit its pace is per unit of work, so an expensive heuristic pays for it.
 *   E · Learned: D's estimates, but with a prior for each member learned on other seeds (the budget each member
 *       alone spent per unit of its own starting h). It starts with the member whose h(start) × prior is lowest,
 *       uses the prior until a member has had k expansions of its own, then its observed pace, and switches
 *       whenever another member's estimate plus c_switch is lower. The prior is learned on training seeds and
 *       the controller is tested on different seeds, so what it learned is kept apart from what it is tested on.
 * Everything is charged to one budget B: expansions + c_meta · evaluations + c_switch · switches ≤ B.
 * The budget unit is a choice. "expansions" charges one unit per expansion, so an LM-cut expansion costs the same
 * as a goal-count one, which favours the expensive heuristic. "work" charges what an expansion really costs, in
 * action checks divided by the number of actions (one unit = one pass over the action list): generating the
 * successors is one pass, and each heuristic evaluation adds its own passes (goal-count: |goal| / |A|; h_FF: one
 * per relaxed layer; LM-cut: one per h_max sweep and per cut search, in every round). The count is deterministic,
 * unlike wall-clock time, so seeded runs stay reproducible.
 */

export type MemberId = "gc" | "ff" | "lmcut";
export const MEMBERS: MemberId[] = ["gc", "ff", "lmcut"];
export type ControllerId = "fixed" | "round-robin" | "meta" | "cost" | "learned";
export const CONTROLLERS: ControllerId[] = ["fixed", "round-robin", "meta", "cost", "learned"];

const goalCount = (p: PlanningProblem, s: Iterable<string>) => {
  const set = s instanceof Set ? (s as Set<string>) : new Set(s);
  return p.goal.filter((g) => !set.has(g)).length;
};

/**
 * The search a member slot runs: the three standard members, plus two that can be put in a slot instead
 * (greedy best-first on h_add; weighted A* on h_FF with w = 5, i.e. g + 5h, ordered as 0.2 g + h).
 */
export type MemberKind = MemberId | "add" | "wff";
const SPEC: Record<MemberKind, { h: (p: PlanningProblem, s: Iterable<string>) => number; gWeight: number }> = {
  gc: { h: goalCount, gWeight: 0 },
  ff: { h: hFF, gWeight: 0 },
  lmcut: { h: hLmCut, gWeight: 1 },
  add: { h: hAdd, gWeight: 0 },
  wff: { h: hFF, gWeight: 0.2 },
};

/** A best-first search that can be paused after any expansion and resumed later. */
export class ResumableSearch {
  readonly id: MemberId;
  /** the search this slot runs (by default the member itself) */
  readonly kind: MemberKind;
  private frontier: MinHeap<{ s: Set<string>; path: StripsAction[]; g: number; h: number; order: number }>;
  private bestG = new Map<string, number>();
  private order = 0;
  expanded = 0;
  h0: number;
  bestH: number;
  /** expansions at which bestH last fell */
  lastImprovement = 0;
  /** work spent so far, in passes over the action list */
  work = 0;
  /** work of the last step */
  lastWork = 0;
  plan: StripsAction[] | null = null;
  exhausted = false;

  constructor(
    readonly problem: PlanningProblem,
    id: MemberId,
    kind: MemberKind = id,
  ) {
    this.id = id;
    this.kind = kind;
    const { h, gWeight } = SPEC[kind];
    this.frontier = new MinHeap((a, b) => gWeight * a.g + a.h - (gWeight * b.g + b.h) || a.h - b.h || a.order - b.order);
    const start = new Set(problem.init);
    this.h0 = h(problem, start);
    this.bestH = this.h0;
    this.bestG.set(stateKey(start), 0);
    if (Number.isFinite(this.h0)) this.frontier.push({ s: start, path: [], g: 0, h: this.h0, order: this.order++ });
    else this.exhausted = true;
  }

  get done() {
    return this.plan !== null || this.exhausted;
  }

  /** progress so far: the fraction of the initial h that the best h seen has removed (0 … 1) */
  get progress() {
    return this.h0 > 0 && Number.isFinite(this.h0) ? (this.h0 - this.bestH) / this.h0 : 1;
  }

  /** Expand one node (skipping stale entries). */
  step(): void {
    const { h } = SPEC[this.kind];
    const A = Math.max(1, this.problem.actions.length);
    const before = work.actionChecks;
    const charge = (extra: number) => {
      this.lastWork = (work.actionChecks - before + extra) / A;
      this.work += this.lastWork;
    };
    for (;;) {
      const node = this.frontier.pop();
      if (!node) {
        this.exhausted = true;
        charge(0);
        return;
      }
      if (node.g > (this.bestG.get(stateKey(node.s)) ?? Infinity)) continue;
      if (satisfiesGoal(node.s, this.problem.goal)) {
        this.plan = node.path;
        charge(0);
        return;
      }
      this.expanded++;
      let goalChecks = 0;
      for (const a of this.problem.actions) {
        if (!applicable(node.s, a)) continue;
        const n = apply(node.s, a);
        const k = stateKey(n);
        const g = node.g + actionCost(a);
        if (g >= (this.bestG.get(k) ?? Infinity)) continue;
        this.bestG.set(k, g);
        const hv = h(this.problem, n);
        if (this.kind === "gc") goalChecks += this.problem.goal.length;
        if (!Number.isFinite(hv)) continue;
        if (hv < this.bestH) {
          this.bestH = hv;
          this.lastImprovement = this.expanded;
        }
        this.frontier.push({ s: n, path: [...node.path, a], g, h: hv, order: this.order++ });
      }
      // successor generation examined every action once
      charge(A + goalChecks);
      return;
    }
  }
}

export type BudgetUnit = "expansions" | "work";

export interface PortfolioParams {
  budget: number;
  /** what one unit of budget is (default expansions) */
  unit?: BudgetUnit;
  /** the member the fixed controller uses */
  fixedMember: MemberId;
  /** round-robin slice, in expansions */
  slice: number;
  /** meta-evaluation every k expansions */
  metaEvery: number;
  metaCost: number;
  switchCost: number;
  /** expansions without a fall in best h before the meta controller considers switching */
  stagnation: number;
  /** learned controller: budget per unit of starting h for each member, learned on other seeds (default 1 each) */
  prior?: Record<MemberId, number>;
  /** learned controller: a prior per bin of the table's instance feature (default h_FF(start) / goal count(start)); overrides prior */
  priorTable?: PriorTable;
  /**
   * learned controller, switch-point form: no meta-level evaluation; run the cheapest expected start until this much
   * budget is spent, then switch once to the second cheapest expected start (Infinity: never switch)
   */
  switchAfter?: number;
  /** learned controller: switch only when the alternative's estimate (with the switch cost) times this margin is below the current one's (default 1) */
  switchMargin?: number;
  /**
   * learned controller: estimate a member's remaining cost as bestH × (prior · k + spent) / (k + removed), the prior
   * rate counted as k units of h already removed, so the estimate moves smoothly from the prior to the rate this
   * search has shown on this instance and never jumps to infinity on stagnation (default: off, the original rule)
   */
  shrinkageK?: number;
  /**
   * learned controller: instead of switching, split the next stretch of effort between the member with the lowest
   * estimate and the runner-up, in proportion to 1 / estimate, alternating between them for free like round-robin;
   * the switch cost is charged each time a member joins the pair that was not in it
   */
  splitBudget?: boolean;
  /**
   * learned controller with switchAfter = Infinity: from the first expansion, give the runner-up this share of the
   * effort and the start member the rest, alternating for free; one switch cost is charged when the runner-up joins
   */
  fixedSplit?: number;
  /** learned controller: start with the first member and treat the second as the runner-up, instead of the prior's ranking */
  startWith?: [MemberId, MemberId];
  /** run a different search in a member's slot (e.g. lmcut: "add"); the slot keeps its name, prior and share */
  memberKinds?: Partial<Record<MemberId, MemberKind>>;
}

/** Priors that depend on the instance: bin i holds features ≤ thresholds[i] (the last bin holds the rest). */
export interface PriorTable {
  /** the instance feature the bins are on (default "ff-gc") */
  feature?: PriorFeature;
  thresholds: number[];
  priors: Record<MemberId, number>[];
  /** training instances in each bin (bins with fewer than 3 use the global prior) */
  counts: number[];
  /** 95% half-width of each bin's mean ratio per member (normal approximation, 1.96·s/√n; null below 3 instances) */
  ci?: (Record<MemberId, number> | null)[];
}

/** Mean and 95% half-width by the normal approximation, 1.96 · s / √n (s the sample standard deviation). */
export function meanCI(xs: number[]): { mean: number; half: number } | null {
  if (!xs.length) return null;
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  if (xs.length < 2) return { mean, half: Infinity };
  const v = xs.reduce((a, x) => a + (x - mean) ** 2, 0) / (xs.length - 1);
  return { mean, half: (1.96 * Math.sqrt(v)) / Math.sqrt(xs.length) };
}

/**
 * Instance features for the conditional prior, both read at the start state:
 * "ff-gc": h_FF / goal count, how much more the relaxed plan says than the plain goal count;
 * "lmcut-ff": LM-cut / h_FF, how much of the (inadmissible) relaxed-plan length the admissible LM-cut bound confirms;
 * "gc": the goal count, how many goal facts are false (instance size as the planner sees it at the start);
 * "ff": h_FF itself, the relaxed plan's length;
 * "gap": (h_FF − LM-cut) / goal count, how far the relaxed plan runs past the admissible bound, per open goal.
 */
export type PriorFeature = "ff-gc" | "lmcut-ff" | "gc" | "ff" | "gap";
export const PRIOR_FEATURES: PriorFeature[] = ["ff-gc", "lmcut-ff", "gc", "ff", "gap"];
const featureFrom = (feature: PriorFeature, h: { gc: number; ff: number; lmcut: number }) => {
  if (feature === "gc") return h.gc;
  if (feature === "ff") return h.ff;
  if (feature === "gap") return Number.isFinite(h.ff) && Number.isFinite(h.lmcut) ? (h.ff - h.lmcut) / Math.max(1, h.gc) : Infinity;
  if (feature === "lmcut-ff") return Number.isFinite(h.ff) && Number.isFinite(h.lmcut) ? h.lmcut / Math.max(1, h.ff) : Infinity;
  return Number.isFinite(h.ff) ? h.ff / Math.max(1, h.gc) : Infinity;
};
export const instanceFeature = (problem: PlanningProblem, feature: PriorFeature = "ff-gc") =>
  featureFrom(feature, { gc: goalCount(problem, problem.init), ff: hFF(problem, problem.init), lmcut: feature === "lmcut-ff" || feature === "gap" ? hLmCut(problem, problem.init) : 0 });
export const binOf = (t: PriorTable, x: number) => {
  const i = t.thresholds.findIndex((th) => x <= th);
  return i < 0 ? t.thresholds.length : i;
};

export const DEFAULT_PORTFOLIO: PortfolioParams = { budget: 400, fixedMember: "gc", slice: 20, metaEvery: 10, metaCost: 1, switchCost: 5, stagnation: 20 };

export interface PortfolioEvent {
  at: number;
  kind: "evaluate" | "switch" | "solved";
  member: MemberId;
  to?: MemberId;
  note?: string;
}

export interface PortfolioRun {
  controller: ControllerId;
  solved: boolean;
  /** the member whose search found the plan */
  solver: MemberId | null;
  cost: number | null;
  expansions: number;
  evaluations: number;
  switches: number;
  /** c_meta · evaluations + c_switch · switches */
  overhead: number;
  /** work in passes over the action list (always measured, whatever the budget unit) */
  work: number;
  /** spent budget: expansions (or work, in the work unit) + overhead */
  total: number;
  /** expansions given to each member */
  share: Record<MemberId, number>;
  events: PortfolioEvent[];
}

/** Run one controller on one problem. */
export function runPortfolio(problem: PlanningProblem, controller: ControllerId, p: PortfolioParams): PortfolioRun {
  const kind = (m: MemberId) => p.memberKinds?.[m] ?? m;
  const searches: Record<MemberId, ResumableSearch> = { gc: new ResumableSearch(problem, "gc", kind("gc")), ff: new ResumableSearch(problem, "ff", kind("ff")), lmcut: new ResumableSearch(problem, "lmcut", kind("lmcut")) };
  const share: Record<MemberId, number> = { gc: 0, ff: 0, lmcut: 0 };
  const events: PortfolioEvent[] = [];
  let expansions = 0,
    evaluations = 0,
    switches = 0,
    workDone = 0;
  const byWork = p.unit === "work";
  const spent = () => (byWork ? workDone : expansions) + p.metaCost * evaluations + p.switchCost * switches;
  const order: MemberId[] = controller === "fixed" ? [p.fixedMember] : MEMBERS;
  let cur: MemberId = controller === "fixed" ? p.fixedMember : MEMBERS[0];
  let secondStart: MemberId | null = null;
  const prior = p.priorTable ? p.priorTable.priors[binOf(p.priorTable, featureFrom(p.priorTable.feature ?? "ff-gc", { gc: searches.gc.h0, ff: searches.ff.h0, lmcut: searches.lmcut.h0 }))] : (p.prior ?? { gc: 1, ff: 1, lmcut: 1 });
  if (controller === "learned") {
    // the cheapest expected start: h(start) × learned budget per unit of h
    const startEst = (m: MemberId) => searches[m].h0 * prior[m];
    const ranked = [...MEMBERS].filter((m) => Number.isFinite(searches[m].h0)).sort((a, b) => startEst(a) - startEst(b) || MEMBERS.indexOf(a) - MEMBERS.indexOf(b));
    cur = p.startWith?.[0] ?? ranked[0] ?? MEMBERS[0];
    secondStart = p.startWith ? p.startWith[1] : (ranked[1] ?? null);
    events.push({ at: 0, kind: "evaluate", member: cur, note: `start: ${MEMBERS.map((m) => `${m} ≈${Math.round(startEst(m))}`).join(", ")}` });
  }
  let sliceUsed = 0;
  // splitBudget: the pair sharing effort, the runner-up's share, and expansions each got since the split was set
  let split: { lead: MemberId; alt: MemberId; frac: number; leadRun: number; altRun: number } | null = null;
  if (controller === "learned" && p.fixedSplit !== undefined && p.fixedSplit > 0 && secondStart && secondStart !== cur) {
    split = { lead: cur, alt: secondStart, frac: p.fixedSplit, leadRun: 0, altRun: 0 };
    switches++;
    events.push({ at: 0, kind: "switch", member: cur, to: secondStart, note: `fixed split: ${secondStart} gets ${Math.round(100 * p.fixedSplit)}%` });
  }
  // the meta controller's observed rate per member (progress per expansion over its last window); untried = Infinity
  const rate: Record<MemberId, number> = { gc: Infinity, ff: Infinity, lmcut: Infinity };
  let windowStart = { at: 0, progress: 0 };
  const finish = (solver: MemberId | null): PortfolioRun => {
    const overhead = p.metaCost * evaluations + p.switchCost * switches;
    return {
      controller,
      solved: solver !== null,
      solver,
      cost: solver ? planCost(searches[solver].plan!) : null,
      expansions,
      evaluations,
      switches,
      overhead,
      work: workDone,
      total: (byWork ? workDone : expansions) + overhead,
      share,
      events,
    };
  };
  const live = () => order.filter((m) => !searches[m].done);
  for (;;) {
    if (searches[cur].plan) {
      events.push({ at: spent(), kind: "solved", member: cur });
      return finish(cur);
    }
    if (searches[cur].exhausted) {
      const next = live();
      if (!next.length) return finish(null);
      cur = next[0];
      sliceUsed = 0;
      windowStart = { at: share[cur], progress: searches[cur].progress };
    }
    if (split) {
      if (searches[split.alt].done || searches[split.lead].done) {
        cur = searches[split.lead].done ? (searches[split.alt].done ? cur : split.alt) : split.lead;
        split = null;
      } else {
        // the runner-up runs whenever it is behind its share of this split
        const altNext = split.altRun < split.frac * (split.leadRun + split.altRun + 1);
        cur = altNext ? split.alt : split.lead;
        if (altNext) split.altRun++;
        else split.leadRun++;
      }
    }
    // by expansions a step costs exactly 1; by work its cost is known only afterwards, so a step that starts
    // within the budget is allowed to finish (the overrun is at most one expansion's work)
    if (byWork ? spent() >= p.budget : spent() + 1 > p.budget) return finish(null);
    searches[cur].step();
    workDone += searches[cur].lastWork;
    if (searches[cur].plan) continue; // the goal was popped: no expansion was charged
    if (searches[cur].exhausted) continue;
    expansions++;
    share[cur]++;
    sliceUsed++;
    if (controller === "round-robin" && sliceUsed >= p.slice) {
      const ms = live();
      cur = ms[(ms.indexOf(cur) + 1) % ms.length] ?? cur;
      sliceUsed = 0;
    } else if (controller === "cost" && expansions % p.metaEvery === 0) {
      if (spent() + p.metaCost > p.budget) return finish(null);
      evaluations++;
      // budget spent on a member so far, in the budget unit
      const spentOn = (m: MemberId) => (byWork ? searches[m].work : share[m]);
      const estimate = (m: MemberId) => {
        const s = searches[m];
        if (s.bestH === 0) return 0;
        const removed = s.h0 - s.bestH;
        return removed > 0 ? (s.bestH * spentOn(m)) / removed : Infinity;
      };
      const left = p.budget - spent();
      const estCur = estimate(cur);
      const others = live().filter((m) => m !== cur);
      const tried = others.filter((m) => spentOn(m) > 0).map((m) => ({ m, est: estimate(m) + p.switchCost }));
      tried.sort((a, b) => a.est - b.est || MEMBERS.indexOf(a.m) - MEMBERS.indexOf(b.m));
      const untried = others.find((m) => spentOn(m) === 0);
      const fmt = (x: number) => (Number.isFinite(x) ? String(Math.round(x)) : "∞");
      let note = `needs ≈${fmt(estCur)}, ${fmt(left)} left`;
      let to: MemberId | undefined;
      // no h removed yet is no evidence until the member has also gone `stagnation` expansions without a fall
      const cs = searches[cur];
      const stagnated = cs.expanded - cs.lastImprovement >= p.stagnation;
      const judged = Number.isFinite(estCur) || stagnated;
      if (!judged) note = `no progress yet, waiting (${cs.expanded - cs.lastImprovement} of ${p.stagnation})`;
      else if (tried.length && tried[0].est < estCur) {
        to = tried[0].m;
        note += `; ${to} needs ≈${fmt(tried[0].est)} with the switch`;
      } else if (estCur > left && stagnated && untried) {
        // an untried member is a gamble, taken only when the current one has stalled and will not finish
        to = untried;
        note += `; stalled and will not finish, try ${to}`;
      }
      if (to && spent() + p.switchCost <= p.budget) {
        switches++;
        events.push({ at: spent(), kind: "switch", member: cur, to, note });
        cur = to;
        continue;
      }
      events.push({ at: spent(), kind: "evaluate", member: cur, note });
    } else if (controller === "learned" && p.switchAfter !== undefined) {
      if (!switches && secondStart && !searches[secondStart].done && spent() >= p.switchAfter && spent() + p.switchCost <= p.budget) {
        switches++;
        events.push({ at: spent(), kind: "switch", member: cur, to: secondStart, note: `switch point ${p.switchAfter} reached` });
        cur = secondStart;
        continue;
      }
    } else if (controller === "learned" && expansions % p.metaEvery === 0) {
      if (spent() + p.metaCost > p.budget) return finish(null);
      evaluations++;
      const spentOn = (m: MemberId) => (byWork ? searches[m].work : share[m]);
      const estimate = (m: MemberId) => {
        const s = searches[m];
        if (s.bestH === 0) return 0;
        if (p.shrinkageK !== undefined) return (s.bestH * (prior[m] * p.shrinkageK + spentOn(m))) / (p.shrinkageK + (s.h0 - s.bestH));
        // the prior until the member has had k expansions of its own, then what it showed
        if (share[m] < p.metaEvery) return s.bestH * prior[m];
        const removed = s.h0 - s.bestH;
        if (removed > 0) return (s.bestH * spentOn(m)) / removed;
        return s.expanded - s.lastImprovement >= p.stagnation ? Infinity : s.bestH * prior[m];
      };
      const fmt = (x: number) => (Number.isFinite(x) ? String(Math.round(x)) : "∞");
      const estCur = estimate(cur);
      const alt = live()
        .filter((m) => m !== cur)
        .map((m) => ({ m, est: estimate(m) + p.switchCost }))
        .sort((a, b) => a.est - b.est || MEMBERS.indexOf(a.m) - MEMBERS.indexOf(b.m))[0];
      if (p.splitBudget) {
        // rank by estimate; the lead and the runner-up share effort in proportion to 1 / estimate
        const lead0 = split ? split.lead : cur;
        const ranked = live()
          .map((m) => ({ m, est: estimate(m) }))
          .sort((a, b) => a.est - b.est || (a.m === lead0 ? -1 : b.m === lead0 ? 1 : MEMBERS.indexOf(a.m) - MEMBERS.indexOf(b.m)));
        const [lead, second] = ranked;
        const frac = lead && second && Number.isFinite(second.est) ? (lead.est === 0 ? 0 : (1 / second.est) / (1 / lead.est + 1 / second.est)) : 0;
        const pair = new Set(split ? [split.lead, ...(split.frac > 0 ? [split.alt] : [])] : [cur]);
        const next = [lead.m, ...(frac > 0 ? [second.m] : [])];
        const joins = next.filter((m) => !pair.has(m)).length;
        const note = `split: ${lead.m} ≈${fmt(lead.est)}` + (second ? `, ${second.m} ≈${fmt(second.est)}` : "") + ` → ${second && frac > 0 ? `${second.m} gets ${Math.round(100 * frac)}%` : `${lead.m} alone`}`;
        if (joins > 0 && spent() + p.switchCost * joins > p.budget) {
          events.push({ at: spent(), kind: "evaluate", member: cur, note: note + " (no budget for the switch)" });
          continue;
        }
        if (joins > 0) {
          switches += joins;
          events.push({ at: spent(), kind: "switch", member: cur, to: frac > 0 && !pair.has(second.m) ? second.m : lead.m, note });
        } else events.push({ at: spent(), kind: "evaluate", member: cur, note });
        split = frac > 0 ? { lead: lead.m, alt: second.m, frac, leadRun: 0, altRun: 0 } : null;
        cur = lead.m;
        continue;
      }
      const note = `needs ≈${fmt(estCur)}` + (alt ? `; ${alt.m} ≈${fmt(alt.est)} with the switch` : "");
      if (alt && alt.est * (p.switchMargin ?? 1) < estCur && spent() + p.switchCost <= p.budget) {
        switches++;
        events.push({ at: spent(), kind: "switch", member: cur, to: alt.m, note });
        cur = alt.m;
        continue;
      }
      events.push({ at: spent(), kind: "evaluate", member: cur, note });
    } else if (controller === "meta" && expansions % p.metaEvery === 0) {
      if (spent() + p.metaCost > p.budget) return finish(null);
      evaluations++;
      const s = searches[cur];
      const window = share[cur] - windowStart.at;
      if (window > 0) rate[cur] = (s.progress - windowStart.progress) / window;
      const stagnated = s.expanded - s.lastImprovement >= p.stagnation;
      let note = stagnated ? `stagnated ${s.expanded - s.lastImprovement}` : "progressing";
      if (stagnated) {
        const alt = live()
          .filter((m) => m !== cur)
          .sort((a, b) => rate[b] - rate[a] || MEMBERS.indexOf(a) - MEMBERS.indexOf(b))[0];
        if (alt && rate[alt] > rate[cur] && spent() + p.switchCost <= p.budget) {
          switches++;
          events.push({ at: spent(), kind: "switch", member: cur, to: alt, note });
          cur = alt;
          windowStart = { at: share[cur], progress: searches[cur].progress };
          continue;
        }
        note += ", no better alternative";
      }
      events.push({ at: spent(), kind: "evaluate", member: cur, note });
      // start a fresh window for the current member
      windowStart = { at: share[cur], progress: s.progress };
    }
  }
}

export interface PortfolioRow {
  seed: number;
  controller: ControllerId;
  solved: boolean;
  solver: MemberId | null;
  cost: number | null;
  total: number;
  expansions: number;
  overhead: number;
  switches: number;
  work: number;
}

export interface PortfolioSummary {
  controller: ControllerId;
  solved: number;
  meanTotalSolved: number | null;
  /** mean total work on the instances every controller solved */
  meanTotalCommon: number | null;
  meanCostCommon: number | null;
  meanOverhead: number;
  meanSwitches: number;
}

export interface PortfolioReport {
  seeds: number[];
  rows: PortfolioRow[];
  summary: PortfolioSummary[];
  /** instances solved by every controller (for a fair cost comparison) */
  common: number;
  /** the members alone with the full budget: how often each would have solved the instance */
  memberAlone: Record<MemberId, number>;
  /** the learned controller's prior and the seeds it was learned on (never the test seeds) */
  prior: Record<MemberId, number>;
  trainSeeds: number[];
}

/**
 * Learn the prior: run each member alone with the full budget on the training seeds and record the budget it
 * spent per unit of its own h(start) (an unsolved run counts the whole budget, so a member that runs out looks
 * expensive). The prior is the mean of that ratio over the seeds.
 */
export function learnPrior(cfg: LeagueInstanceConfig, trainSeeds: number[], p: PortfolioParams): Record<MemberId, number> {
  return aggregatePrior(trainSeeds.map((seed) => measureMembers(cfg, seed, p)).filter((x): x is MemberMeasure => x !== null));
}

/** Each member alone on one instance: budget spent per unit of its own h(start), and the instance feature. */
export interface MemberMeasure {
  seed: number;
  feature: number;
  /** each member's h at the start */
  h0?: Record<MemberId, number>;
  ratio: Record<MemberId, number>;
  solved: Record<MemberId, boolean>;
  /** budget each member spent alone (its whole budget when it failed) */
  total?: Record<MemberId, number>;
}
export function measureMembers(cfg: LeagueInstanceConfig, seed: number, p: PortfolioParams, feature: PriorFeature = "ff-gc"): MemberMeasure | null {
  const d = leagueInstance(cfg, seed);
  const problem = toProblem(d, groundReachable(d));
  const ratio = { gc: 0, ff: 0, lmcut: 0 },
    solved = { gc: false, ff: false, lmcut: false },
    total = { gc: 0, ff: 0, lmcut: 0 },
    h0s = { gc: 0, ff: 0, lmcut: 0 };
  for (const m of MEMBERS) {
    const h0 = new ResumableSearch(problem, m, p.memberKinds?.[m] ?? m).h0;
    if (!Number.isFinite(h0)) return null;
    h0s[m] = h0;
    const r = runPortfolio(problem, "fixed", { ...p, fixedMember: m, prior: undefined, priorTable: undefined });
    ratio[m] = (r.solved ? r.total : p.budget) / Math.max(1, h0);
    solved[m] = r.solved;
    total[m] = r.solved ? r.total : p.budget;
  }
  return { seed, feature: featureFrom(feature, h0s), h0: h0s, ratio, solved, total };
}
const aggregatePrior = (ms: MemberMeasure[]): Record<MemberId, number> => {
  const out = { gc: 0, ff: 0, lmcut: 0 };
  for (const m of MEMBERS) out[m] = ms.reduce((a, x) => a + x.ratio[m], 0) / Math.max(1, ms.length);
  return out;
};
/** The prior with failures priced: a failed member's ratio counts k budgets instead of one (k = 1 is the usual prior). */
export function pricedPrior(ms: MemberMeasure[], budget: number, k: number): Record<MemberId, number> {
  const out = { gc: 0, ff: 0, lmcut: 0 };
  for (const m of MEMBERS) out[m] = ms.reduce((a, x) => a + (x.solved[m] ? x.ratio[m] : (k * budget) / Math.max(1, x.h0![m])), 0) / Math.max(1, ms.length);
  return out;
}

/** Learn a prior per bin of the instance feature (tercile thresholds on the training instances). */
export function learnPriorTable(ms: MemberMeasure[], bins = 3, feature: PriorFeature = "ff-gc"): PriorTable {
  const global = aggregatePrior(ms);
  const fs = ms.map((x) => x.feature).sort((a, b) => a - b);
  const thresholds = Array.from({ length: bins - 1 }, (_, i) => fs[Math.min(fs.length - 1, Math.floor(((i + 1) * fs.length) / bins) - 1)] ?? 0);
  const table: PriorTable = { feature, thresholds, priors: [], counts: [], ci: [] };
  for (let b = 0; b < bins; b++) {
    const mine = ms.filter((x) => binOf(table, x.feature) === b);
    table.counts.push(mine.length);
    table.priors.push(mine.length >= 3 ? aggregatePrior(mine) : global);
    table.ci!.push(mine.length >= 3 ? (Object.fromEntries(MEMBERS.map((m) => [m, meanCI(mine.map((x) => x.ratio[m]))!.half])) as Record<MemberId, number>) : null);
  }
  return table;
}

/**
 * Percentile bootstrap for a mean: resample the values with replacement `resamples` times (seeded) and take the
 * 2.5th and 97.5th percentiles of the resampled means. It assumes nothing about the shape of the distribution,
 * only that the instances are independent draws.
 */
export function bootstrapCI(xs: number[], resamples = 2000, seed = 1): { lo: number; hi: number } | null {
  if (xs.length < 2) return null;
  const rng = mulberry32(seed);
  const means: number[] = [];
  for (let b = 0; b < resamples; b++) {
    let sum = 0;
    for (let i = 0; i < xs.length; i++) sum += xs[Math.floor(rng() * xs.length)];
    means.push(sum / xs.length);
  }
  means.sort((a, b) => a - b);
  return { lo: means[Math.floor(0.025 * resamples)], hi: means[Math.ceil(0.975 * resamples) - 1] };
}

/**
 * The same domain one size down and one size up (blocks, balls or packages ± 1): extra training instances for a
 * pooled prior. Pooling assumes the per-bin budgets transfer across sizes; that is the hypothesis being tested.
 */
export function poolConfigs(cfg: LeagueInstanceConfig): LeagueInstanceConfig[] {
  const key = cfg.domain === "blocks" ? "blocks" : cfg.domain === "gripper" ? "balls" : "packages";
  return [-1, 1].map((d) => ({ ...cfg, [key]: cfg[key] + d })).filter((c) => c[key] >= 2);
}
export const POOL_SEEDS = Array.from({ length: 15 }, (_, i) => 201 + i);

export interface PriorCvRow {
  seed: number;
  fold: number;
  feature: number;
  bin: number;
  global: { solved: boolean; total: number };
  conditional: { solved: boolean; total: number };
  /** pooled: the per-bin prior learned on the training folds plus instances of neighbouring sizes */
  pooled?: { solved: boolean; total: number };
}

export type PriorKind = "global" | "conditional" | "pooled";

export interface PriorCvReport {
  folds: number;
  rows: PriorCvRow[];
  /** solved, and mean budget on the instances every prior solved, with its 95% half-width */
  summary: { prior: PriorKind; solved: number; meanCommon: number | null; half: number | null; diff: { mean: number; half: number } | null; boot: { lo: number; hi: number } | null }[];
  common: number;
  /** instances where the conditional prior spent less / more than the global one (both solved) */
  better: number;
  worse: number;
  /** the table learned on all seeds, for display only (never used to score) */
  fullTable: PriorTable;
  /** pooled: the table learned on all seeds plus the pool, and how many pool instances were added */
  pooledTable?: PriorTable;
  poolSize?: number;
}

/**
 * k-fold cross-validation: for each fold, learn a global prior and a prior per feature bin on the other folds,
 * then run the learned controller with each on the fold's own seeds. No instance is ever scored by a prior
 * learned from it.
 */
export function priorCrossValidation(cfg: LeagueInstanceConfig, seeds: number[], p: PortfolioParams, folds = 5, onProgress?: (done: number, total: number) => void, opts: { pooled?: boolean; feature?: PriorFeature } = {}): PriorCvReport {
  const feature = opts.feature ?? "ff-gc";
  const pools = opts.pooled ? poolConfigs(cfg) : [];
  const total = 2 * seeds.length + pools.length * POOL_SEEDS.length;
  const measures = new Map<number, MemberMeasure>();
  seeds.forEach((seed, i) => {
    const m = measureMembers(cfg, seed, p, feature);
    if (m) measures.set(seed, m);
    onProgress?.(i + 1, total);
  });
  let done = seeds.length;
  // instances of the neighbouring sizes: never test instances, so pooling cannot leak a test seed
  const pool: MemberMeasure[] = [];
  for (const c of pools)
    for (const seed of POOL_SEEDS) {
      const m = measureMembers(c, seed, p, feature);
      if (m) pool.push(m);
      onProgress?.(++done, total);
    }
  const rows: PriorCvRow[] = [];
  for (let f = 0; f < folds; f++) {
    const test = seeds.filter((_, i) => i % folds === f);
    const train = [...measures.values()].filter((m) => !test.includes(m.seed));
    const prior = aggregatePrior(train);
    const table = learnPriorTable(train, 3, feature);
    const pooledTable = opts.pooled ? learnPriorTable([...train, ...pool], 3, feature) : null;
    for (const seed of test) {
      const d = leagueInstance(cfg, seed);
      const problem = toProblem(d, groundReachable(d));
      const x = measures.get(seed)?.feature ?? instanceFeature(problem, feature);
      const g = runPortfolio(problem, "learned", { ...p, prior, priorTable: undefined });
      const c = runPortfolio(problem, "learned", { ...p, prior: undefined, priorTable: table });
      const row: PriorCvRow = { seed, fold: f, feature: x, bin: binOf(table, x), global: { solved: g.solved, total: g.total }, conditional: { solved: c.solved, total: c.total } };
      if (pooledTable) {
        const q = runPortfolio(problem, "learned", { ...p, prior: undefined, priorTable: pooledTable });
        row.pooled = { solved: q.solved, total: q.total };
      }
      rows.push(row);
      onProgress?.(++done, total);
    }
  }
  rows.sort((a, b) => a.seed - b.seed);
  const kinds: PriorKind[] = opts.pooled ? ["global", "conditional", "pooled"] : ["global", "conditional"];
  const both = rows.filter((r) => kinds.every((k) => r[k]!.solved));
  const twoWay = rows.filter((r) => r.global.solved && r.conditional.solved);
  return {
    folds,
    rows,
    summary: kinds.map((k) => {
      const ci = meanCI(both.map((r) => r[k]!.total));
      // paired: this prior's spend minus the global prior's, instance by instance
      const diffs = both.map((r) => r[k]!.total - r.global.total);
      const diff = k === "global" ? null : meanCI(diffs);
      const boot = k === "global" ? null : bootstrapCI(diffs);
      return { prior: k, solved: rows.filter((r) => r[k]!.solved).length, meanCommon: ci?.mean ?? null, half: ci?.half ?? null, diff, boot };
    }),
    common: both.length,
    better: twoWay.filter((r) => r.conditional.total < r.global.total).length,
    worse: twoWay.filter((r) => r.conditional.total > r.global.total).length,
    fullTable: learnPriorTable([...measures.values()], 3, feature),
    ...(opts.pooled ? { pooledTable: learnPriorTable([...measures.values(), ...pool], 3, feature), poolSize: pool.length } : {}),
  };
}

/** Run all five controllers (and every member alone, as a reference) on identical seeded instances; the learned controller's prior comes from other seeds. */
export function portfolioBatch(cfg: LeagueInstanceConfig, seeds: number[], p: PortfolioParams, onProgress?: (done: number, total: number) => void, trainSeeds = seeds.map((s) => s + 100)): PortfolioReport {
  if (trainSeeds.some((s) => seeds.includes(s))) throw new Error("training seeds must differ from the test seeds");
  const prior = p.prior ?? learnPrior(cfg, trainSeeds, p);
  p = { ...p, prior };
  const rows: PortfolioRow[] = [];
  const memberAlone: Record<MemberId, number> = { gc: 0, ff: 0, lmcut: 0 };
  seeds.forEach((seed, i) => {
    const d = leagueInstance(cfg, seed);
    const problem = toProblem(d, groundReachable(d));
    for (const c of CONTROLLERS) {
      const r = runPortfolio(problem, c, p);
      rows.push({ seed, controller: c, solved: r.solved, solver: r.solver, cost: r.cost, total: r.total, expansions: r.expansions, overhead: r.overhead, switches: r.switches, work: r.work });
    }
    for (const m of MEMBERS) if (runPortfolio(problem, "fixed", { ...p, fixedMember: m }).solved) memberAlone[m]++;
    onProgress?.(i + 1, seeds.length);
  });
  const commonSeeds = seeds.filter((s) => CONTROLLERS.every((c) => rows.find((r) => r.seed === s && r.controller === c)!.solved));
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const summary = CONTROLLERS.map((c) => {
    const mine = rows.filter((r) => r.controller === c);
    const solved = mine.filter((r) => r.solved);
    return {
      controller: c,
      solved: solved.length,
      meanTotalSolved: mean(solved.map((r) => r.total)),
      meanTotalCommon: mean(mine.filter((r) => commonSeeds.includes(r.seed)).map((r) => r.total)),
      meanCostCommon: mean(mine.filter((r) => commonSeeds.includes(r.seed)).map((r) => r.cost!)),
      meanOverhead: mean(mine.map((r) => r.overhead)) ?? 0,
      meanSwitches: mean(mine.map((r) => r.switches)) ?? 0,
    };
  });
  return { seeds, rows, summary, common: commonSeeds.length, memberAlone, prior, trainSeeds };
}

/** One cell of the replication: the per-bin prior against the global one on one domain and seed range. */
export interface ReplicationRow {
  label: "original" | "fresh-seeds" | "other-domain";
  cfg: LeagueInstanceConfig;
  seeds: [number, number];
  common: number;
  meanGlobal: number | null;
  /** per-bin minus global, paired: normal 95% and bootstrap 95% */
  diff: { mean: number; half: number } | null;
  boot: { lo: number; hi: number } | null;
  better: number;
  worse: number;
  /** both intervals exclude 0 */
  clear: boolean;
  /** the two priors made the same choices on every instance (difference exactly 0) */
  identical: boolean;
}

/**
 * Replication: the 5-fold comparison on the original seeds 1–90, on fresh seeds 91–180 of the same domain, and on
 * seeds 1–90 of the two other league domains. A result that holds only on the seeds it was found on is weak.
 */
export function priorReplication(cfg: LeagueInstanceConfig, p: PortfolioParams, onProgress?: (done: number, total: number) => void, feature: PriorFeature = "ff-gc"): ReplicationRow[] {
  const range = (a: number) => Array.from({ length: 90 }, (_, i) => a + i);
  const others = (["blocks", "gripper", "road"] as const).filter((d) => d !== cfg.domain).map((domain) => ({ ...cfg, domain }));
  const cells: { label: ReplicationRow["label"]; cfg: LeagueInstanceConfig; from: number }[] = [
    { label: "original", cfg, from: 1 },
    { label: "fresh-seeds", cfg, from: 91 },
    ...others.map((c) => ({ label: "other-domain" as const, cfg: c, from: 1 })),
  ];
  return cells.map((c, i) => {
    const r = priorCrossValidation(c.cfg, range(c.from), p, 5, (d, t) => onProgress?.(i * t + d, cells.length * t), { feature });
    const s = r.summary.find((x) => x.prior === "conditional")!;
    const g = r.summary.find((x) => x.prior === "global")!;
    const normalClear = !!s.diff && Number.isFinite(s.diff.half) && Math.abs(s.diff.mean) > s.diff.half;
    const bootClear = !!s.boot && (s.boot.lo > 0 || s.boot.hi < 0);
    return {
      label: c.label,
      cfg: c.cfg,
      seeds: [c.from, c.from + 89],
      common: r.common,
      meanGlobal: g.meanCommon,
      diff: s.diff,
      boot: s.boot,
      better: r.better,
      worse: r.worse,
      clear: normalClear && bootClear,
      identical: r.better === 0 && r.worse === 0,
    };
  });
}

/** One domain's screen of a prior feature: can a per-bin prior on it change any decision of the learned controller? */
export interface PriorScreen {
  cfg: LeagueInstanceConfig;
  feature: PriorFeature;
  instances: number;
  /** distinct feature values among the instances (1 means a single bin) */
  distinct: number;
  counts: number[];
  /** test instances whose first search differs between the per-bin and the global prior learned on the other folds */
  changedStart: number;
  /** as changedStart, but with one table learned on every instance (no folds): what a screen without folds would report */
  changedStartNoFolds: number;
  /** fold bins (holding a test instance) whose prior is not a multiple of that fold's global prior, so later switches could differ */
  unlikeBins: number;
  verdict: "cannot-change" | "switches-only" | "changes-starts";
  /** searches run: each member alone on each instance, against the 5-fold replication's member runs plus two learned runs per instance in four cells */
  screenRuns: number;
  replicationRuns: number;
}

/**
 * A cheap screen before a replication: measure each member alone on the seeds, and for each of the same 5 folds as
 * the cross-validation learn the global prior and the per-bin table on the other folds, then check two things
 * without running the learned controller.
 * The learned controller starts with the member of smallest h(start) × prior, and later compares best h × prior,
 * so a bin prior that is a positive multiple of the global one makes every decision the same. Instances whose
 * start differs are counted; bins whose prior is not such a multiple could still change later switches.
 */
export function priorScreen(cfg: LeagueInstanceConfig, seeds: number[], p: PortfolioParams, feature: PriorFeature, onProgress?: (done: number, total: number) => void, folds = 5): PriorScreen {
  const ms: MemberMeasure[] = [];
  seeds.forEach((seed, i) => {
    const m = measureMembers(cfg, seed, p, feature);
    if (m) ms.push(m);
    onProgress?.(i + 1, seeds.length);
  });
  return screenMeasures(cfg, seeds, ms, feature, folds);
}

/** The screen from members already measured: the feature is recomputed from each instance's h(start) values. */
export function screenMeasures(cfg: LeagueInstanceConfig, seeds: number[], measured: MemberMeasure[], feature: PriorFeature, folds = 5): PriorScreen {
  const ms = measured.map((m) => ({ ...m, feature: featureFrom(feature, m.h0!) }));
  const startOf = (h0: Record<MemberId, number>, prior: Record<MemberId, number>) =>
    [...MEMBERS].filter((m) => Number.isFinite(h0[m])).sort((a, b) => h0[a] * prior[a] - h0[b] * prior[b] || MEMBERS.indexOf(a) - MEMBERS.indexOf(b))[0];
  const proportional = (q: Record<MemberId, number>, global: Record<MemberId, number>) => {
    const k = q.gc / global.gc;
    return MEMBERS.every((m) => Math.abs(q[m] - k * global[m]) <= 1e-9 * Math.max(1, q[m]));
  };
  let changedStart = 0,
    unlikeBins = 0;
  for (let f = 0; f < folds; f++) {
    const test = ms.filter((m) => seeds.indexOf(m.seed) % folds === f);
    const train = ms.filter((m) => seeds.indexOf(m.seed) % folds !== f);
    const global = aggregatePrior(train);
    const t = learnPriorTable(train, 3, feature);
    changedStart += test.filter((m) => startOf(m.h0!, t.priors[binOf(t, m.feature)]) !== startOf(m.h0!, global)).length;
    unlikeBins += t.priors.filter((q, b) => test.some((m) => binOf(t, m.feature) === b) && !proportional(q, global)).length;
  }
  const table = learnPriorTable(ms, 3, feature),
    allGlobal = aggregatePrior(ms);
  const changedStartNoFolds = ms.filter((m) => startOf(m.h0!, table.priors[binOf(table, m.feature)]) !== startOf(m.h0!, allGlobal)).length;
  return {
    cfg,
    feature,
    instances: ms.length,
    distinct: new Set(ms.map((m) => m.feature)).size,
    counts: table.counts,
    changedStart,
    changedStartNoFolds,
    unlikeBins,
    verdict: changedStart > 0 ? "changes-starts" : unlikeBins > 0 ? "switches-only" : "cannot-change",
    screenRuns: MEMBERS.length * seeds.length,
    replicationRuns: 4 * (MEMBERS.length + 2) * seeds.length,
  };
}

/** Every candidate feature on seeds 1–90 of every league domain; each domain's members are measured once and shared. */
export function priorScreenFeatures(cfg: LeagueInstanceConfig, p: PortfolioParams, onProgress?: (done: number, total: number) => void): PriorScreen[] {
  const seeds = Array.from({ length: 90 }, (_, i) => i + 1);
  const domains = (["blocks", "gripper", "road"] as const).map((domain) => ({ ...cfg, domain }));
  const out: PriorScreen[] = [];
  domains.forEach((c, i) => {
    const ms: MemberMeasure[] = [];
    seeds.forEach((seed, k) => {
      const m = measureMembers(c, seed, p);
      if (m) ms.push(m);
      onProgress?.(i * seeds.length + k + 1, domains.length * seeds.length);
    });
    for (const f of PRIOR_FEATURES) out.push(screenMeasures(c, seeds, ms, f));
  });
  return out;
}

/** The screen on seeds 1–90 of every league domain, for one feature. */
export function priorScreenAll(cfg: LeagueInstanceConfig, p: PortfolioParams, feature: PriorFeature, onProgress?: (done: number, total: number) => void): PriorScreen[] {
  const seeds = Array.from({ length: 90 }, (_, i) => i + 1);
  const domains = (["blocks", "gripper", "road"] as const).map((domain) => ({ ...cfg, domain }));
  return domains.map((c, i) => priorScreen(c, seeds, p, feature, (d, t) => onProgress?.(i * t + d, domains.length * t)));
}

/** Candidate switch points (budget units); Infinity means never switch. */
export const SWITCH_POINTS = [Infinity, 25, 50, 100, 200];

export interface SwitchPointRow {
  seed: number;
  fold: number;
  bin: number;
  /** the learned controller with the global prior and its usual meta-level switching */
  learned: { solved: boolean; total: number };
  /** switch point chosen on the training folds: one for all instances, and one per feature bin */
  pointGlobal: { solved: boolean; total: number; at: number };
  pointBin: { solved: boolean; total: number; at: number };
}

export interface SwitchPointReport {
  rows: SwitchPointRow[];
  common: number;
  /** paired differences on instances all three solve: per-bin point minus the learned controller, and minus the single point */
  vsLearned: { mean: number; half: number } | null;
  vsLearnedBoot: { lo: number; hi: number } | null;
  vsGlobalPoint: { mean: number; half: number } | null;
  vsGlobalPointBoot: { lo: number; hi: number } | null;
  /** instances where the per-bin and the single switch point differ */
  pointsDiffer: number;
}

/**
 * A different kind of prior: when to give up on the first search. For each fold, the global prior is learned on the
 * other folds (it orders the searches), and the switch point that minimises mean spend (an unsolved instance costs
 * the budget) is chosen from SWITCH_POINTS on those folds, once for all instances and once per bin of the feature.
 * Test instances run with the point of their bin. No instance is scored by a point chosen on it.
 */
export function switchPointCV(cfg: LeagueInstanceConfig, seeds: number[], p: PortfolioParams, feature: PriorFeature = "ff-gc", folds = 5, onProgress?: (done: number, total: number) => void): SwitchPointReport {
  const problems = new Map<number, PlanningProblem>();
  const ms: MemberMeasure[] = [];
  seeds.forEach((seed, i) => {
    const m = measureMembers(cfg, seed, p, feature);
    if (m) {
      ms.push(m);
      const d = leagueInstance(cfg, seed);
      problems.set(seed, toProblem(d, groundReachable(d)));
    }
    onProgress?.(i + 1, 2 * seeds.length);
  });
  const rows: SwitchPointRow[] = [];
  let done = seeds.length;
  for (let f = 0; f < folds; f++) {
    const test = ms.filter((m) => seeds.indexOf(m.seed) % folds === f);
    const train = ms.filter((m) => seeds.indexOf(m.seed) % folds !== f);
    const prior = aggregatePrior(train);
    const table = learnPriorTable(train, 3, feature);
    const spend = new Map<number, number[]>();
    for (const m of train) spend.set(m.seed, SWITCH_POINTS.map((sw) => {
      const r = runPortfolio(problems.get(m.seed)!, "learned", { ...p, prior, priorTable: undefined, switchAfter: sw });
      return r.solved ? r.total : p.budget;
    }));
    const bestPoint = (xs: MemberMeasure[]) => {
      if (!xs.length) return Infinity;
      const means = SWITCH_POINTS.map((_, k) => xs.reduce((a, m) => a + spend.get(m.seed)![k], 0) / xs.length);
      let k = 0;
      for (let j = 1; j < means.length; j++) if (means[j] < means[k]) k = j;
      return SWITCH_POINTS[k];
    };
    const globalPoint = bestPoint(train);
    // bins with fewer than 3 training instances use the single point
    const binPoints = table.counts.map((_, b) => {
      const mine = train.filter((m) => binOf(table, m.feature) === b);
      return mine.length >= 3 ? bestPoint(mine) : globalPoint;
    });
    for (const m of test) {
      const problem = problems.get(m.seed)!;
      const bin = binOf(table, m.feature);
      const l = runPortfolio(problem, "learned", { ...p, prior, priorTable: undefined });
      const g = runPortfolio(problem, "learned", { ...p, prior, priorTable: undefined, switchAfter: globalPoint });
      const b = binPoints[bin] === globalPoint ? g : runPortfolio(problem, "learned", { ...p, prior, priorTable: undefined, switchAfter: binPoints[bin] });
      rows.push({ seed: m.seed, fold: f, bin, learned: { solved: l.solved, total: l.total }, pointGlobal: { solved: g.solved, total: g.total, at: globalPoint }, pointBin: { solved: b.solved, total: b.total, at: binPoints[bin] } });
      onProgress?.(++done, 2 * seeds.length);
    }
  }
  rows.sort((a, b) => a.seed - b.seed);
  const all = rows.filter((r) => r.learned.solved && r.pointGlobal.solved && r.pointBin.solved);
  const d1 = all.map((r) => r.pointBin.total - r.learned.total),
    d2 = all.map((r) => r.pointBin.total - r.pointGlobal.total);
  return {
    rows,
    common: all.length,
    vsLearned: meanCI(d1),
    vsLearnedBoot: bootstrapCI(d1),
    vsGlobalPoint: meanCI(d2),
    vsGlobalPointBoot: bootstrapCI(d2),
    pointsDiffer: rows.filter((r) => r.pointBin.at !== r.pointGlobal.at).length,
  };
}

export interface SwitchPointCell {
  label: ReplicationRow["label"];
  cfg: LeagueInstanceConfig;
  seeds: [number, number];
  report: SwitchPointReport;
  /** both intervals on per-bin point minus the learned controller exclude 0 */
  clearVsLearned: boolean;
  /** both intervals on per-bin point minus the single point exclude 0 (the effect of the bins themselves) */
  clearBin: boolean;
}

/** The switch-point comparison on the four replication cells (seeds 1–90, fresh seeds 91–180, the two other domains). */
export function switchPointReplication(cfg: LeagueInstanceConfig, p: PortfolioParams, feature: PriorFeature = "ff-gc", onProgress?: (done: number, total: number) => void): SwitchPointCell[] {
  const range = (a: number) => Array.from({ length: 90 }, (_, i) => a + i);
  const others = (["blocks", "gripper", "road"] as const).filter((d) => d !== cfg.domain).map((domain) => ({ ...cfg, domain }));
  const cells: { label: ReplicationRow["label"]; cfg: LeagueInstanceConfig; from: number }[] = [
    { label: "original", cfg, from: 1 },
    { label: "fresh-seeds", cfg, from: 91 },
    ...others.map((c) => ({ label: "other-domain" as const, cfg: c, from: 1 })),
  ];
  return cells.map((c, i) => {
    const report = switchPointCV(c.cfg, range(c.from), p, feature, 5, (d, t) => onProgress?.(i * t + d, cells.length * t));
    const isClear = (n: { mean: number; half: number } | null, b: { lo: number; hi: number } | null) => !!n && Number.isFinite(n.half) && Math.abs(n.mean) > n.half && !!b && (b.lo > 0 || b.hi < 0);
    return { label: c.label, cfg: c.cfg, seeds: [c.from, c.from + 89], report, clearVsLearned: isClear(report.vsLearned, report.vsLearnedBoot), clearBin: isClear(report.vsGlobalPoint, report.vsGlobalPointBoot) };
  });
}


/** Meta-evaluation intervals swept by metaSweep (expansions between evaluations). */
export const META_INTERVALS = [10, 25, 50, 100];

export interface MetaSweepPoint {
  metaEvery: number;
  /** instances both the learned controller (free evaluations) and never-switch solve */
  common: number;
  /** mean evaluations per instance on those, and the learned controller's mean total with free evaluations */
  meanEvaluations: number;
  meanLearnedFree: number;
  /** mean total of the never-switch point on the same instances */
  meanNever: number;
  /** paired learned (free evaluations) minus never-switch */
  freeDiff: { mean: number; half: number } | null;
  freeDiffBoot: { lo: number; hi: number } | null;
  /**
   * the evaluation cost at which the learned controller's mean total equals never-switch's: (never − learned free) /
   * evaluations. Negative: it loses even when evaluations are free. A cost below it makes the learned controller cheaper.
   */
  breakEven: number | null;
  /** check at the panel's own cost: learned minus never-switch on instances both solve (budget cut-offs make it not exactly linear) */
  atCost: { metaCost: number; common: number; mean: number } | null;
}

export interface MetaSweepCell {
  label: ReplicationRow["label"];
  cfg: LeagueInstanceConfig;
  seeds: [number, number];
  points: MetaSweepPoint[];
}

/**
 * When does meta-level evaluation pay? The learned controller's decisions do not depend on the evaluation cost (only
 * its budget checks do), so its total is its total with free evaluations plus cost × evaluations. Running it once with
 * free evaluations per interval gives the break-even cost against the never-switch point exactly, up to budget
 * cut-offs, which the run at the panel's own cost checks. The prior that orders the searches is learned on the other
 * folds, as in switchPointCV.
 */
export function metaSweep(cfg: LeagueInstanceConfig, seeds: number[], p: PortfolioParams, folds = 5, onProgress?: (done: number, total: number) => void): MetaSweepPoint[] {
  const problems = new Map<number, PlanningProblem>();
  const ms: MemberMeasure[] = [];
  seeds.forEach((seed, i) => {
    const m = measureMembers(cfg, seed, p);
    if (m) {
      ms.push(m);
      const d = leagueInstance(cfg, seed);
      problems.set(seed, toProblem(d, groundReachable(d)));
    }
    onProgress?.(i + 1, 2 * seeds.length);
  });
  type Obs = { never: { solved: boolean; total: number }; free: { solved: boolean; total: number; evaluations: number }[]; paid: { solved: boolean; total: number }[] };
  const obs: Obs[] = [];
  let done = seeds.length;
  for (let f = 0; f < folds; f++) {
    const test = ms.filter((m) => seeds.indexOf(m.seed) % folds === f);
    const prior = aggregatePrior(ms.filter((m) => seeds.indexOf(m.seed) % folds !== f));
    for (const m of test) {
      const problem = problems.get(m.seed)!;
      const base = { ...p, prior, priorTable: undefined };
      const n = runPortfolio(problem, "learned", { ...base, switchAfter: Infinity });
      obs.push({
        never: { solved: n.solved, total: n.total },
        free: META_INTERVALS.map((k) => {
          const r = runPortfolio(problem, "learned", { ...base, metaEvery: k, metaCost: 0 });
          return { solved: r.solved, total: r.total, evaluations: r.evaluations };
        }),
        paid: META_INTERVALS.map((k) => {
          const r = runPortfolio(problem, "learned", { ...base, metaEvery: k });
          return { solved: r.solved, total: r.total };
        }),
      });
      onProgress?.(++done, 2 * seeds.length);
    }
  }
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  return META_INTERVALS.map((metaEvery, k) => {
    const both = obs.filter((o) => o.never.solved && o.free[k].solved);
    const d = both.map((o) => o.free[k].total - o.never.total);
    const evals = mean(both.map((o) => o.free[k].evaluations));
    const paid = obs.filter((o) => o.never.solved && o.paid[k].solved);
    return {
      metaEvery,
      common: both.length,
      meanEvaluations: evals,
      meanLearnedFree: mean(both.map((o) => o.free[k].total)),
      meanNever: mean(both.map((o) => o.never.total)),
      freeDiff: meanCI(d),
      freeDiffBoot: bootstrapCI(d),
      breakEven: both.length && evals > 0 ? -mean(d) / evals : null,
      atCost: paid.length ? { metaCost: p.metaCost, common: paid.length, mean: mean(paid.map((o) => o.paid[k].total - o.never.total)) } : null,
    };
  });
}

/** metaSweep on the four replication cells (seeds 1–90, fresh seeds 91–180, the two other domains). */
export function metaSweepReplication(cfg: LeagueInstanceConfig, p: PortfolioParams, onProgress?: (done: number, total: number) => void): MetaSweepCell[] {
  const range = (a: number) => Array.from({ length: 90 }, (_, i) => a + i);
  const others = (["blocks", "gripper", "road"] as const).filter((d) => d !== cfg.domain).map((domain) => ({ ...cfg, domain }));
  const cells: { label: ReplicationRow["label"]; cfg: LeagueInstanceConfig; from: number }[] = [
    { label: "original", cfg, from: 1 },
    { label: "fresh-seeds", cfg, from: 91 },
    ...others.map((c) => ({ label: "other-domain" as const, cfg: c, from: 1 })),
  ];
  return cells.map((c, i) => ({ label: c.label, cfg: c.cfg, seeds: [c.from, c.from + 89], points: metaSweep(c.cfg, range(c.from), p, 5, (d, t) => onProgress?.(i * t + d, cells.length * t)) }));
}

/** Switching margins swept by marginSweep (1: the learned controller as it is). */
export const SWITCH_MARGINS = [1, 1.5, 2, 4];

export interface MarginPoint {
  margin: number;
  /** instances run (all with finite starting estimates) */
  instances: number;
  /** instances both the learned controller (at this margin) and never-switch solve */
  common: number;
  meanSwitches: number;
  /** switches made because the current search had stagnated (its estimate was infinite), which no margin can stop */
  stagnantSwitches: number;
  /** mean meta-level evaluations on the instances both solve */
  meanEvaluations: number;
  meanLearned: number;
  meanNever: number;
  /** paired learned minus never-switch, at the panel's evaluation cost */
  diff: { mean: number; half: number } | null;
  diffBoot: { lo: number; hi: number } | null;
  /** instances only one of the two solves: learned only, never-switch only */
  learnedOnly: number;
  neverOnly: number;
  /** instances never switching (staying with the first-ranked member) does not solve within the budget */
  neverFailed?: number;
}

/**
 * The most any meta level could gain on these instances: the virtual best solver picks, in hindsight and for free,
 * the cheapest member on each instance (each member run alone at the same budget, no evaluation or switching cost).
 */
export interface OracleGap {
  instances: number;
  /** instances no member solves alone within the budget: nothing can rescue them */
  vbsFailed: number;
  /** the best single member: fewest failures, then lowest mean spend with failures counted at the budget */
  best: MemberId;
  bestFailed: number;
  /** instances never switching fails but some member solves: the most a meta level could rescue */
  rescuable: number;
  /** instances never switching and the best single member both solve, and the mean spend of each and of the oracle there */
  common: number;
  meanNever: number;
  meanBest: number;
  meanVbs: number;
}

/** Virtual best solver against never switching and the best single member, from the members' solo runs. */
export function oracleGap(ms: MemberMeasure[], never: Map<number, PortfolioRun>): OracleGap {
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  const solo = ms.filter((m) => m.total && never.has(m.seed));
  const vbsSolved = (m: MemberMeasure) => MEMBERS.some((x) => m.solved[x]);
  const vbs = (m: MemberMeasure) => Math.min(...MEMBERS.filter((x) => m.solved[x]).map((x) => m.total![x]));
  const fails = (x: MemberId) => solo.filter((m) => !m.solved[x]).length;
  const best = [...MEMBERS].sort((a, b) => fails(a) - fails(b) || mean(solo.map((m) => m.total![a])) - mean(solo.map((m) => m.total![b])) || MEMBERS.indexOf(a) - MEMBERS.indexOf(b))[0];
  const common = solo.filter((m) => never.get(m.seed)!.solved && m.solved[best]);
  return {
    instances: solo.length,
    vbsFailed: solo.filter((m) => !vbsSolved(m)).length,
    best,
    bestFailed: fails(best),
    rescuable: solo.filter((m) => !never.get(m.seed)!.solved && vbsSolved(m)).length,
    common: common.length,
    meanNever: mean(common.map((m) => never.get(m.seed)!.total)),
    meanBest: mean(common.map((m) => m.total![best])),
    meanVbs: mean(common.map(vbs)),
  };
}

export interface MarginCell {
  label: ReplicationRow["label"];
  cfg: LeagueInstanceConfig;
  seeds: [number, number];
  points: MarginPoint[];
}

/** One learned-controller variant against never switching: the fields of MarginPoint without the variant's own value. */
type LearnedVsNever = Omit<MarginPoint, "margin"> & { oracle?: OracleGap };

/**
 * Run the learned controller with each parameter change in `variants`, and never switching, on the same instances,
 * with the prior learned on the other folds; everything else comes from p.
 */
function learnedVariantsVsNever(cfg: LeagueInstanceConfig, seeds: number[], p: PortfolioParams, variants: Partial<PortfolioParams>[], folds: number, onProgress?: (done: number, total: number) => void): LearnedVsNever[] {
  const problems = new Map<number, PlanningProblem>();
  const ms: MemberMeasure[] = [];
  seeds.forEach((seed, i) => {
    const m = measureMembers(cfg, seed, p);
    if (m) {
      ms.push(m);
      const d = leagueInstance(cfg, seed);
      problems.set(seed, toProblem(d, groundReachable(d)));
    }
    onProgress?.(i + 1, 2 * seeds.length);
  });
  const obs: { seed: number; never: PortfolioRun; runs: PortfolioRun[] }[] = [];
  let done = seeds.length;
  for (let f = 0; f < folds; f++) {
    const prior = aggregatePrior(ms.filter((m) => seeds.indexOf(m.seed) % folds !== f));
    for (const m of ms.filter((x) => seeds.indexOf(x.seed) % folds === f)) {
      const problem = problems.get(m.seed)!;
      const base = { ...p, prior, priorTable: undefined };
      obs.push({ seed: m.seed, never: runPortfolio(problem, "learned", { ...base, switchAfter: Infinity }), runs: variants.map((v) => runPortfolio(problem, "learned", { ...base, ...v })) });
      onProgress?.(++done, 2 * seeds.length);
    }
  }
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  const oracle = oracleGap(ms, new Map(obs.map((o) => [o.seed, o.never])));
  return variants.map((_, k) => {
    const both = obs.filter((o) => o.never.solved && o.runs[k].solved);
    const d = both.map((o) => o.runs[k].total - o.never.total);
    return {
      instances: obs.length,
      common: both.length,
      meanSwitches: mean(obs.map((o) => o.runs[k].switches)),
      stagnantSwitches: obs.reduce((a, o) => a + o.runs[k].events.filter((e) => e.kind === "switch" && e.note?.startsWith("needs ≈∞")).length, 0),
      meanEvaluations: mean(both.map((o) => o.runs[k].evaluations)),
      meanLearned: mean(both.map((o) => o.runs[k].total)),
      meanNever: mean(both.map((o) => o.never.total)),
      diff: meanCI(d),
      diffBoot: bootstrapCI(d),
      learnedOnly: obs.filter((o) => o.runs[k].solved && !o.never.solved).length,
      neverOnly: obs.filter((o) => !o.runs[k].solved && o.never.solved).length,
      neverFailed: obs.filter((o) => !o.never.solved).length,
      oracle,
    };
  });
}

/**
 * Make the learned controller switch less: it switches only when the alternative looks at least `margin` times
 * cheaper. Each margin is compared with never switching on the same instances, with the prior learned on the other
 * folds; the panel's evaluation cost and interval apply.
 */
export function marginSweep(cfg: LeagueInstanceConfig, seeds: number[], p: PortfolioParams, folds = 5, onProgress?: (done: number, total: number) => void): MarginPoint[] {
  return learnedVariantsVsNever(cfg, seeds, p, SWITCH_MARGINS.map((switchMargin) => ({ switchMargin })), folds, onProgress).map((x, k) => ({ margin: SWITCH_MARGINS[k], ...x }));
}

/** Stagnation thresholds swept by stagnationSweep (expansions without a fall in best h; Infinity: a search is never written off). */
export const STAGNATIONS = [20, 50, 100, Infinity];

export type StagnationPoint = LearnedVsNever & { stagnation: number };

export interface StagnationCell {
  label: ReplicationRow["label"];
  cfg: LeagueInstanceConfig;
  seeds: [number, number];
  points: StagnationPoint[];
}

/**
 * Stagnation triggers almost every switch of the learned controller: a search whose best h has not fallen for
 * `stagnation` expansions gets an infinite estimate. Sweep the threshold against never switching.
 */
export function stagnationSweep(cfg: LeagueInstanceConfig, seeds: number[], p: PortfolioParams, folds = 5, onProgress?: (done: number, total: number) => void): StagnationPoint[] {
  return learnedVariantsVsNever(cfg, seeds, p, STAGNATIONS.map((stagnation) => ({ stagnation })), folds, onProgress).map((x, k) => ({ stagnation: STAGNATIONS[k], ...x }));
}

/** stagnationSweep on the four replication cells. */
export function stagnationSweepReplication(cfg: LeagueInstanceConfig, p: PortfolioParams, onProgress?: (done: number, total: number) => void): StagnationCell[] {
  const range = (a: number) => Array.from({ length: 90 }, (_, i) => a + i);
  const others = (["blocks", "gripper", "road"] as const).filter((d) => d !== cfg.domain).map((domain) => ({ ...cfg, domain }));
  const cells: { label: ReplicationRow["label"]; cfg: LeagueInstanceConfig; from: number }[] = [
    { label: "original", cfg, from: 1 },
    { label: "fresh-seeds", cfg, from: 91 },
    ...others.map((c) => ({ label: "other-domain" as const, cfg: c, from: 1 })),
  ];
  return cells.map((c, i) => ({ label: c.label, cfg: c.cfg, seeds: [c.from, c.from + 89], points: stagnationSweep(c.cfg, range(c.from), p, 5, (d, t) => onProgress?.(i * t + d, cells.length * t)) }));
}

/** marginSweep on the four replication cells (seeds 1–90, fresh seeds 91–180, the two other domains). */
export function marginSweepReplication(cfg: LeagueInstanceConfig, p: PortfolioParams, onProgress?: (done: number, total: number) => void): MarginCell[] {
  const range = (a: number) => Array.from({ length: 90 }, (_, i) => a + i);
  const others = (["blocks", "gripper", "road"] as const).filter((d) => d !== cfg.domain).map((domain) => ({ ...cfg, domain }));
  const cells: { label: ReplicationRow["label"]; cfg: LeagueInstanceConfig; from: number }[] = [
    { label: "original", cfg, from: 1 },
    { label: "fresh-seeds", cfg, from: 91 },
    ...others.map((c) => ({ label: "other-domain" as const, cfg: c, from: 1 })),
  ];
  return cells.map((c, i) => ({ label: c.label, cfg: c.cfg, seeds: [c.from, c.from + 89], points: marginSweep(c.cfg, range(c.from), p, 5, (d, t) => onProgress?.(i * t + d, cells.length * t)) }));
}

/** The two fixes for the learned controller, alone and together, at the panel's evaluation cost, and together with free evaluations. */
export const COMBINED_VARIANTS = ["as-is", "stagnation-100", "every-100", "both", "both-free"] as const;
export type CombinedVariant = (typeof COMBINED_VARIANTS)[number];
const COMBINED_PARAMS: Record<CombinedVariant, Partial<PortfolioParams>> = {
  "as-is": {},
  "stagnation-100": { stagnation: 100 },
  "every-100": { metaEvery: 100 },
  both: { stagnation: 100, metaEvery: 100 },
  "both-free": { stagnation: 100, metaEvery: 100, metaCost: 0 },
};

export type CombinedPoint = LearnedVsNever & { variant: CombinedVariant };

export interface CombinedCell {
  label: ReplicationRow["label"];
  cfg: LeagueInstanceConfig;
  seeds: [number, number];
  points: CombinedPoint[];
  /**
   * break-even evaluation cost for both fixes together against never switching: (never − learned with free
   * evaluations) ÷ evaluations, as in metaSweep (negative: it loses even when evaluation is free; null: no evaluations)
   */
  breakEven: number | null;
}

/** Both fixes for the learned controller on the four replication cells, with the break-even evaluation cost. */
export function combinedReplication(cfg: LeagueInstanceConfig, p: PortfolioParams, onProgress?: (done: number, total: number) => void): CombinedCell[] {
  const range = (a: number) => Array.from({ length: 90 }, (_, i) => a + i);
  const others = (["blocks", "gripper", "road"] as const).filter((d) => d !== cfg.domain).map((domain) => ({ ...cfg, domain }));
  const cells: { label: ReplicationRow["label"]; cfg: LeagueInstanceConfig; from: number }[] = [
    { label: "original", cfg, from: 1 },
    { label: "fresh-seeds", cfg, from: 91 },
    ...others.map((c) => ({ label: "other-domain" as const, cfg: c, from: 1 })),
  ];
  return cells.map((c, i) => {
    const points = learnedVariantsVsNever(c.cfg, range(c.from), p, COMBINED_VARIANTS.map((v) => COMBINED_PARAMS[v]), 5, (d, t) => onProgress?.(i * t + d, cells.length * t)).map((x, k) => ({ variant: COMBINED_VARIANTS[k], ...x }));
    const free = points.find((x) => x.variant === "both-free")!;
    const breakEven = free.diff && free.meanEvaluations > 0 ? -free.diff.mean / free.meanEvaluations : null;
    return { label: c.label, cfg: c.cfg, seeds: [c.from, c.from + 89], points, breakEven };
  });
}
/** Learned-controller variants with the shrinkage estimate of a member's remaining cost (round 24). */
export const ESTIMATE_VARIANTS = ["as-is", "shrink-1", "shrink-4", "shrink-16", "shrink-4-every-100", "shrink-4-free"] as const;
export type EstimateVariant = (typeof ESTIMATE_VARIANTS)[number];
const ESTIMATE_PARAMS: Record<EstimateVariant, Partial<PortfolioParams>> = {
  "as-is": {},
  "shrink-1": { shrinkageK: 1 },
  "shrink-4": { shrinkageK: 4 },
  "shrink-16": { shrinkageK: 16 },
  "shrink-4-every-100": { shrinkageK: 4, metaEvery: 100 },
  "shrink-4-free": { shrinkageK: 4, metaCost: 0 },
};

export type EstimatePoint = LearnedVsNever & { variant: EstimateVariant };

export interface EstimateCell {
  label: ReplicationRow["label"];
  cfg: LeagueInstanceConfig;
  seeds: [number, number];
  points: EstimatePoint[];
}

/**
 * The learned controller with a shrinkage estimate of remaining cost, bestH × (prior · k + spent) / (k + removed),
 * against never switching on the four replication cells (original, fresh seeds, the two other domains).
 */
export function estimateReplication(cfg: LeagueInstanceConfig, p: PortfolioParams, onProgress?: (done: number, total: number) => void): EstimateCell[] {
  return variantReplication(cfg, p, ESTIMATE_VARIANTS, ESTIMATE_PARAMS, onProgress);
}

/** Learned-controller variants that split effort between the two best members instead of switching (round 25). */
export const SPLIT_VARIANTS = ["as-is", "split", "split-shrink-4", "split-every-100", "split-free"] as const;
export type SplitVariant = (typeof SPLIT_VARIANTS)[number];
const SPLIT_PARAMS: Record<SplitVariant, Partial<PortfolioParams>> = {
  "as-is": {},
  split: { splitBudget: true },
  "split-shrink-4": { splitBudget: true, shrinkageK: 4 },
  "split-every-100": { splitBudget: true, metaEvery: 100 },
  "split-free": { splitBudget: true, metaCost: 0, switchCost: 0 },
};
export type SplitPoint = LearnedVsNever & { variant: SplitVariant };
export interface SplitCell {
  label: ReplicationRow["label"];
  cfg: LeagueInstanceConfig;
  seeds: [number, number];
  points: SplitPoint[];
}

/** Splitting effort between the lead and the runner-up instead of switching, against never switching on the four cells. */
export function splitReplication(cfg: LeagueInstanceConfig, p: PortfolioParams, onProgress?: (done: number, total: number) => void): SplitCell[] {
  return variantReplication(cfg, p, SPLIT_VARIANTS, SPLIT_PARAMS, onProgress);
}

function variantReplication<V extends string>(cfg: LeagueInstanceConfig, p: PortfolioParams, variants: readonly V[], params: Record<V, Partial<PortfolioParams>>, onProgress?: (done: number, total: number) => void): { label: ReplicationRow["label"]; cfg: LeagueInstanceConfig; seeds: [number, number]; points: (LearnedVsNever & { variant: V })[] }[] {
  const range = (a: number) => Array.from({ length: 90 }, (_, i) => a + i);
  const others = (["blocks", "gripper", "road"] as const).filter((d) => d !== cfg.domain).map((domain) => ({ ...cfg, domain }));
  const cells: { label: ReplicationRow["label"]; cfg: LeagueInstanceConfig; from: number }[] = [
    { label: "original", cfg, from: 1 },
    { label: "fresh-seeds", cfg, from: 91 },
    ...others.map((c) => ({ label: "other-domain" as const, cfg: c, from: 1 })),
  ];
  return cells.map((c, i) => ({
    label: c.label,
    cfg: c.cfg,
    seeds: [c.from, c.from + 89] as [number, number],
    points: learnedVariantsVsNever(c.cfg, range(c.from), p, variants.map((v) => params[v]), 5, (d, t) => onProgress?.(i * t + d, cells.length * t)).map((x, k) => ({ variant: variants[k], ...x })),
  }));
}

/** Budgets swept by regimeSweep. */
export const REGIME_BUDGETS = [250, 1000];
/** One size up for regimeSweep: two more blocks, three more balls, two more locations and packages. */
export const regimeLarger = (c: LeagueInstanceConfig): LeagueInstanceConfig => ({ ...c, blocks: c.blocks + 2, balls: c.balls + 3, locations: c.locations + 2, packages: c.packages + 2 });
/** The meta-level controllers compared with never switching in each regime. */
export const REGIME_VARIANTS = ["switch", "switch-tuned", "split"] as const;
export type RegimeVariant = (typeof REGIME_VARIANTS)[number];
const REGIME_PARAMS: Record<RegimeVariant, Partial<PortfolioParams>> = {
  switch: {},
  "switch-tuned": { stagnation: 100, metaEvery: 100 },
  split: { splitBudget: true },
};
export type RegimePoint = LearnedVsNever & { variant: RegimeVariant };
export interface RegimeCell {
  cfg: LeagueInstanceConfig;
  size: "as-set" | "larger";
  budget: number;
  instances: number;
  /** instances the first-ranked member alone does not solve within the budget */
  neverFailed: number;
  /** the virtual best solver: what a perfect, free meta level could reach on the same instances */
  oracle: OracleGap;
  points: RegimePoint[];
}

/**
 * Is there a regime where the meta level pays? Each budget × the panel's size and one size up × each of the three
 * domains (seeds 1–90, prior learned on the other folds): switching as is, switching with stagnation 100 and
 * evaluation every 100, and splitting, each against never switching, with how often the first-ranked search fails.
 */
export function regimeSweep(cfg: LeagueInstanceConfig, p: PortfolioParams, onProgress?: (done: number, total: number) => void, memberKinds?: PortfolioParams["memberKinds"]): RegimeCell[] {
  const seeds = Array.from({ length: 90 }, (_, i) => i + 1);
  const domains = [cfg.domain, ...(["blocks", "gripper", "road"] as const).filter((d) => d !== cfg.domain)];
  const grid = (["as-set", "larger"] as const).flatMap((size) => domains.flatMap((domain) => REGIME_BUDGETS.map((budget) => ({ cfg: size === "larger" ? regimeLarger({ ...cfg, domain }) : { ...cfg, domain }, size, budget }))));
  return grid.map((g, i) => {
    const points = learnedVariantsVsNever(g.cfg, seeds, { ...p, budget: g.budget, ...(memberKinds ? { memberKinds } : {}) }, REGIME_VARIANTS.map((v) => REGIME_PARAMS[v]), 5, (d, t) => onProgress?.(i * t + d, grid.length * t)).map((x, k) => ({ variant: REGIME_VARIANTS[k], ...x }));
    return { cfg: g.cfg, size: g.size, budget: g.budget, instances: points[0].instances, neverFailed: points[0].neverFailed ?? 0, oracle: points[0].oracle!, points: points.map(({ oracle: _o, ...x }) => x) };
  });
}


/** A per-instance member choice by one split on a starting feature: `below` when feature ≤ threshold, else `above`. */
export interface SelectStump {
  feature: PriorFeature;
  threshold: number;
  below: MemberId;
  above: MemberId;
}
export interface SelectionRow {
  /** prior: the learned prior's first choice; single: the training set's best member; stump: one split on a feature; oracle: hindsight */
  selector: "prior" | "single" | "stump" | "chosen" | "oracle";
  feature?: PriorFeature;
  /** paired held-out spend minus the prior pick's, with a bootstrap interval */
  diff: { mean: number; half: number } | null;
  diffBoot: { lo: number; hi: number } | null;
  /** held-out instances only this selector solves, and only the prior pick solves */
  selOnly: number;
  priorOnly: number;
  /** chosen row: the feature each fold's training instances chose */
  features?: PriorFeature[];
  /** held-out instances the chosen member does not solve alone */
  failed: number;
  /** mean held-out spend, a failure counted at the whole budget */
  mean: number;
  /** share of the prior pick's excess over the oracle that this selector removes (null when there is no excess) */
  recovered: number | null;
  /** stump rows: the split chosen on each fold's training instances */
  stumps?: SelectStump[];
}
export interface SelectionReport {
  instances: number;
  /** never switching with its periodic evaluations, for reference (mean spend, failures counted at the budget) */
  never: { mean: number; failed: number };
  rows: SelectionRow[];
}

/** Choose one member per instance from features of the start state, by the lowest total training spend. */
export function trainSelectStump(ms: MemberMeasure[], feature: PriorFeature, budget: number, perFeature = 8, allowConstant = true): SelectStump & { trainTotal: number } {
  const f = (m: MemberMeasure) => featureFrom(feature, m.h0!);
  const spend = (m: MemberMeasure, x: MemberId) => (m.solved[x] ? m.total![x] : budget);
  const total = (s: SelectStump) => ms.reduce((a, m) => a + spend(m, f(m) <= s.threshold ? s.below : s.above), 0);
  let best: SelectStump = { feature, threshold: Infinity, below: MEMBERS[0], above: MEMBERS[0] };
  let bestT = Infinity;
  for (const x of allowConstant ? MEMBERS : []) {
    const s = { feature, threshold: Infinity, below: x, above: x };
    const t = total(s);
    if (t < bestT) [best, bestT] = [s, t];
  }
  const vals = [...new Set(ms.map(f).filter(Number.isFinite))].sort((a, b) => a - b);
  const mids = vals.slice(1).map((v, i) => (vals[i] + v) / 2);
  const picks = mids.length <= perFeature ? mids : Array.from({ length: perFeature }, (_, i) => mids[Math.floor(((i + 0.5) * mids.length) / perFeature)]);
  for (const threshold of picks)
    for (const below of MEMBERS)
      for (const above of MEMBERS) {
        if (below === above) continue;
        const s = { feature, threshold, below, above };
        const t = total(s);
        if (t < bestT) [best, bestT] = [s, t];
      }
  return { ...best, trainTotal: bestT };
}

/**
 * Algorithm selection instead of switching: on each fold's held-out instances, run one member chosen from the start
 * state alone (no evaluations, no switches) and compare the learned prior's first choice, the best single member on
 * the training folds, a one-split rule on each starting feature, and the oracle (the cheapest member in hindsight).
 */
export function memberSelection(cfg: LeagueInstanceConfig, seeds: number[], p: PortfolioParams, folds = 5, onProgress?: (done: number, total: number) => void): SelectionReport {
  const ms: MemberMeasure[] = [];
  const problems = new Map<number, PlanningProblem>();
  seeds.forEach((seed, i) => {
    const m = measureMembers(cfg, seed, p);
    if (m) {
      ms.push(m);
      const d = leagueInstance(cfg, seed);
      problems.set(seed, toProblem(d, groundReachable(d)));
    }
    onProgress?.(i + 1, 2 * seeds.length);
  });
  const spend = (m: MemberMeasure, x: MemberId) => (m.solved[x] ? m.total![x] : p.budget);
  type Pick = (m: MemberMeasure) => MemberId;
  const chosen: Record<string, { spend: number; failed: boolean }[]> = {};
  const stumps: Partial<Record<PriorFeature, SelectStump[]>> = {};
  const never: { spend: number; failed: boolean }[] = [];
  const chosenFeatures: PriorFeature[] = [];
  const add = (key: string, m: MemberMeasure, x: MemberId) => (chosen[key] ??= []).push({ spend: spend(m, x), failed: !m.solved[x] });
  let done = seeds.length;
  for (let f = 0; f < folds; f++) {
    const train = ms.filter((m) => seeds.indexOf(m.seed) % folds !== f);
    const test = ms.filter((m) => seeds.indexOf(m.seed) % folds === f);
    const prior = aggregatePrior(train);
    const fails = (x: MemberId) => train.filter((m) => !m.solved[x]).length;
    const single = [...MEMBERS].sort((a, b) => train.reduce((s, m) => s + spend(m, a) - spend(m, b), 0) || fails(a) - fails(b) || MEMBERS.indexOf(a) - MEMBERS.indexOf(b))[0];
    const priorPick: Pick = (m) => [...MEMBERS].sort((a, b) => m.h0![a] * prior[a] - m.h0![b] * prior[b] || MEMBERS.indexOf(a) - MEMBERS.indexOf(b))[0];
    const fs = PRIOR_FEATURES.map((feature) => trainSelectStump(train, feature, p.budget));
    fs.forEach((s) => (stumps[s.feature] ??= []).push(s));
    // the feature itself chosen on the training folds: the stump with the lowest training spend (ties: the earlier feature)
    const pick = fs.reduce((b, s) => (s.trainTotal < b.trainTotal ? s : b), fs[0]);
    chosenFeatures.push(pick.feature);
    for (const m of test) {
      add("prior", m, priorPick(m));
      add("single", m, single);
      fs.forEach((s) => add(`stump:${s.feature}`, m, featureFrom(s.feature, m.h0!) <= s.threshold ? s.below : s.above));
      add("chosen", m, featureFrom(pick.feature, m.h0!) <= pick.threshold ? pick.below : pick.above);
      const solving = MEMBERS.filter((x) => m.solved[x]);
      add("oracle", m, solving.length ? solving.sort((a, b) => m.total![a] - m.total![b])[0] : MEMBERS[0]);
      const r = runPortfolio(problems.get(m.seed)!, "learned", { ...p, prior, priorTable: undefined, switchAfter: Infinity });
      never.push({ spend: r.solved ? r.total : p.budget, failed: !r.solved });
      onProgress?.(++done, 2 * seeds.length);
    }
  }
  const mean = (xs: { spend: number }[]) => xs.reduce((a, x) => a + x.spend, 0) / Math.max(1, xs.length);
  const base = mean(chosen.prior ?? []);
  const best = mean(chosen.oracle ?? []);
  const row = (selector: SelectionRow["selector"], key: string, feature?: PriorFeature): SelectionRow => {
    const xs = chosen[key] ?? [];
    const m = mean(xs);
    const d = xs.map((x, i) => x.spend - chosen.prior[i].spend);
    return { selector, ...(feature ? { feature, stumps: stumps[feature] } : {}), ...(key === "chosen" ? { features: chosenFeatures } : {}), failed: xs.filter((x) => x.failed).length, selOnly: xs.filter((x, i) => !x.failed && chosen.prior[i].failed).length, priorOnly: xs.filter((x, i) => x.failed && !chosen.prior[i].failed).length, mean: m, recovered: base - best > 1e-9 ? (base - m) / (base - best) : null, diff: meanCI(d), diffBoot: bootstrapCI(d) };
  };
  return {
    instances: ms.length,
    never: { mean: mean(never), failed: never.filter((x) => x.failed).length },
    rows: [row("prior", "prior"), row("single", "single"), ...PRIOR_FEATURES.map((f) => row("stump", `stump:${f}`, f)), row("chosen", "chosen"), row("oracle", "oracle")],
  };
}

export interface SelectionCell {
  cfg: LeagueInstanceConfig;
  budget: number;
  report: SelectionReport;
}
/** Algorithm selection one size up at each regime budget (seeds 1–90, five folds): where switching had room but missed it. */
export function selectionCells(cfg: LeagueInstanceConfig, p: PortfolioParams, onProgress?: (done: number, total: number) => void): SelectionCell[] {
  const big = regimeLarger(cfg);
  const seeds = Array.from({ length: 90 }, (_, i) => i + 1);
  return REGIME_BUDGETS.map((budget, i) => ({ cfg: big, budget, report: memberSelection(big, seeds, { ...p, budget }, 5, (d, t) => onProgress?.(i * t + d, REGIME_BUDGETS.length * t)) }));
}

export interface SelectionReplicationCell {
  cfg: LeagueInstanceConfig;
  seeds: [number, number];
  report: SelectionReport;
}
/**
 * Does algorithm selection one size up at budget 250 replicate? The panel's domain on seeds 1–90 (the original
 * result), on fresh seeds 91–180 and on both pooled, and the other two domains on 1–90 and 91–180; five folds each.
 */
export function selectionReplication(cfg: LeagueInstanceConfig, p: PortfolioParams, onProgress?: (done: number, total: number) => void): SelectionReplicationCell[] {
  const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const others = (["blocks", "gripper", "road"] as const).filter((d) => d !== cfg.domain);
  const plan: { domain: LeagueInstanceConfig["domain"]; seeds: [number, number] }[] = [
    { domain: cfg.domain, seeds: [1, 90] },
    { domain: cfg.domain, seeds: [91, 180] },
    { domain: cfg.domain, seeds: [1, 180] },
    ...others.flatMap((domain) => [
      { domain, seeds: [1, 90] as [number, number] },
      { domain, seeds: [91, 180] as [number, number] },
    ]),
  ];
  const totalSeeds = plan.reduce((a, x) => a + x.seeds[1] - x.seeds[0] + 1, 0);
  let before = 0;
  return plan.map((x) => {
    const big = regimeLarger({ ...cfg, domain: x.domain });
    const seeds = range(x.seeds[0], x.seeds[1]);
    const report = memberSelection(big, seeds, { ...p, budget: 250 }, 5, (d, t) => onProgress?.(Math.round(before + (d / t) * seeds.length), totalSeeds));
    before += seeds.length;
    return { cfg: big, seeds: x.seeds, report };
  });
}

export interface FallbackPoint {
  /** share of the budget after which the run switches once to its runner-up (Infinity: never) */
  share: number;
  /** start with the member the selection rule picks, the runner-up being the prior's best other member */
  selected: { mean: number; failed: number; selOnly: number; priorOnly: number };
  /** start with the prior's first choice, the runner-up its second (the earlier switch-point form) */
  prior: { mean: number; failed: number; selOnly: number; priorOnly: number };
}
export interface FallbackCell {
  cfg: LeagueInstanceConfig;
  budget: number;
  instances: number;
  points: FallbackPoint[];
}

/**
 * Selection with one fallback: start with the member the one-split rule picks (feature and split chosen on the
 * training folds, as in memberSelection), then after a fixed share of the budget switch once to the prior's best
 * other member. The same switch points applied to the prior's own ranking are the comparison; every run is
 * compared with the prior's first choice alone (instances only one of the two solves, and mean spend with a failure
 * counted at the budget).
 */
export function selectionFallback(cfg: LeagueInstanceConfig, seeds: number[], p: PortfolioParams, shares = [Infinity, 0.25, 0.5, 0.75], folds = 5, onProgress?: (done: number, total: number) => void): FallbackPoint[] {
  const ms: MemberMeasure[] = [];
  const problems = new Map<number, PlanningProblem>();
  seeds.forEach((seed, i) => {
    const m = measureMembers(cfg, seed, p);
    if (m) {
      ms.push(m);
      const d = leagueInstance(cfg, seed);
      problems.set(seed, toProblem(d, groundReachable(d)));
    }
    onProgress?.(i + 1, 2 * seeds.length);
  });
  const runs: { base: PortfolioRun; sel: PortfolioRun[]; pri: PortfolioRun[] }[] = [];
  let done = seeds.length;
  for (let f = 0; f < folds; f++) {
    const train = ms.filter((m) => seeds.indexOf(m.seed) % folds !== f);
    const test = ms.filter((m) => seeds.indexOf(m.seed) % folds === f);
    const prior = aggregatePrior(train);
    const fs = PRIOR_FEATURES.map((feature) => trainSelectStump(train, feature, p.budget));
    const pick = fs.reduce((b, s) => (s.trainTotal < b.trainTotal ? s : b), fs[0]);
    for (const m of test) {
      const problem = problems.get(m.seed)!;
      const ranked = [...MEMBERS].sort((a, b) => m.h0![a] * prior[a] - m.h0![b] * prior[b] || MEMBERS.indexOf(a) - MEMBERS.indexOf(b));
      const first = featureFrom(pick.feature, m.h0!) <= pick.threshold ? pick.below : pick.above;
      const second = ranked.find((x) => x !== first)!;
      const base = { ...p, prior, priorTable: undefined };
      runs.push({
        base: runPortfolio(problem, "learned", { ...base, switchAfter: Infinity }),
        sel: shares.map((sh) => runPortfolio(problem, "learned", { ...base, switchAfter: sh * p.budget, startWith: [first, second] })),
        pri: shares.map((sh) => runPortfolio(problem, "learned", { ...base, switchAfter: sh * p.budget })),
      });
      onProgress?.(++done, 2 * seeds.length);
    }
  }
  const spend = (r: PortfolioRun) => (r.solved ? r.total : p.budget);
  const summary = (xs: PortfolioRun[]) => ({
    mean: xs.reduce((a, r) => a + spend(r), 0) / Math.max(1, xs.length),
    failed: xs.filter((r) => !r.solved).length,
    selOnly: xs.filter((r, i) => r.solved && !runs[i].base.solved).length,
    priorOnly: xs.filter((r, i) => !r.solved && runs[i].base.solved).length,
  });
  return shares.map((share, k) => ({ share, selected: summary(runs.map((r) => r.sel[k])), prior: summary(runs.map((r) => r.pri[k])) }));
}

/** Selection with one fallback one size up at both regime budgets, seeds 1–180. */
export function selectionFallbackCells(cfg: LeagueInstanceConfig, p: PortfolioParams, onProgress?: (done: number, total: number) => void): FallbackCell[] {
  const big = regimeLarger(cfg);
  const seeds = Array.from({ length: 180 }, (_, i) => i + 1);
  return REGIME_BUDGETS.map((budget, i) => {
    const points = selectionFallback(big, seeds, { ...p, budget }, undefined, 5, (d, t) => onProgress?.(i * t + d, REGIME_BUDGETS.length * t));
    return { cfg: big, budget, instances: seeds.length, points };
  });
}

export interface PreregisteredReport {
  /** the rule fixed before the test: feature and split chosen on every training instance */
  rule: SelectStump;
  /** the prior learned on the same training instances (for the prior's first choice) */
  trainSeeds: [number, number];
  testSeeds: [number, number];
  instances: number;
  /** on the test instances: instances only the rule's member solves, only the prior's first choice solves, and failures */
  selOnly: number;
  priorOnly: number;
  failedRule: number;
  failedPrior: number;
  /** instances some member solves that the prior's first choice does not */
  rescuable: number;
  /** paired spend, rule minus prior's first choice (a failure counted at the budget) */
  diff: { mean: number; half: number } | null;
  diffBoot: { lo: number; hi: number } | null;
  /** the same counts on the training instances the rule was chosen on (optimistic: in-sample) */
  trainInstances: number;
  trainSelOnly: number;
  trainPriorOnly: number;
  /** each test instance in seed order: 1 only the rule's member solves it, −1 only the prior's choice does, 0 a tie */
  outcomes: (1 | -1 | 0)[];
  /** the disagreements with each member's h at the start and the two members picked, for an exploratory look afterwards */
  disagreements?: SelectionDisagreement[];
}

export interface SelectionDisagreement {
  seed: number;
  /** 1 a rescue (only the rule's member solves it), −1 a loss */
  outcome: 1 | -1;
  h0: Record<MemberId, number>;
  rule: MemberId;
  prior: MemberId;
}

/**
 * A pre-registered test: the selection rule (feature and split) and the prior are fixed on the training seeds, then
 * applied once, unchanged, to fresh test seeds; the report is whatever that single test shows.
 */
export function preregisteredSelection(cfg: LeagueInstanceConfig, p: PortfolioParams, train: [number, number] = [1, 180], test: [number, number] = [181, 360], onProgress?: (done: number, total: number) => void): PreregisteredReport {
  const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const trainSeeds = range(...train);
  const testSeeds = range(...test);
  const total = trainSeeds.length + testSeeds.length;
  let done = 0;
  const measure = (seeds: number[]) =>
    seeds
      .map((seed) => {
        const m = measureMembers(cfg, seed, p);
        onProgress?.(++done, total);
        return m;
      })
      .filter((m): m is MemberMeasure => m !== null);
  const tr = measure(trainSeeds);
  const fs = PRIOR_FEATURES.map((feature) => trainSelectStump(tr, feature, p.budget));
  const rule = fs.reduce((b, s) => (s.trainTotal < b.trainTotal ? s : b), fs[0]);
  const prior = aggregatePrior(tr);
  const te = measure(testSeeds);
  const spend = (m: MemberMeasure, x: MemberId) => (m.solved[x] ? m.total![x] : p.budget);
  const ruleOf = (m: MemberMeasure) => (featureFrom(rule.feature, m.h0!) <= rule.threshold ? rule.below : rule.above);
  const priorOf = (m: MemberMeasure) => [...MEMBERS].sort((a, b) => m.h0![a] * prior[a] - m.h0![b] * prior[b] || MEMBERS.indexOf(a) - MEMBERS.indexOf(b))[0];
  const d = te.map((m) => spend(m, ruleOf(m)) - spend(m, priorOf(m)));
  const { trainTotal: _t, ...fixed } = rule;
  return {
    rule: fixed,
    trainSeeds: train,
    testSeeds: test,
    instances: te.length,
    selOnly: te.filter((m) => m.solved[ruleOf(m)] && !m.solved[priorOf(m)]).length,
    priorOnly: te.filter((m) => !m.solved[ruleOf(m)] && m.solved[priorOf(m)]).length,
    failedRule: te.filter((m) => !m.solved[ruleOf(m)]).length,
    failedPrior: te.filter((m) => !m.solved[priorOf(m)]).length,
    rescuable: te.filter((m) => !m.solved[priorOf(m)] && MEMBERS.some((x) => m.solved[x])).length,
    diff: meanCI(d),
    diffBoot: bootstrapCI(d),
    trainInstances: tr.length,
    trainSelOnly: tr.filter((m) => m.solved[ruleOf(m)] && !m.solved[priorOf(m)]).length,
    trainPriorOnly: tr.filter((m) => !m.solved[ruleOf(m)] && m.solved[priorOf(m)]).length,
    outcomes: te.map((m) => (m.solved[ruleOf(m)] === m.solved[priorOf(m)] ? 0 : m.solved[ruleOf(m)] ? 1 : -1)),
    disagreements: te.filter((m) => m.solved[ruleOf(m)] !== m.solved[priorOf(m)]).map((m) => ({ seed: m.seed, outcome: m.solved[ruleOf(m)] ? (1 as const) : (-1 as const), h0: { ...m.h0! }, rule: ruleOf(m), prior: priorOf(m) })),
  };
}

export { signTestP, signTestPower, seedsForPower, sequentialSignTest, peekingStop, type SequentialResult } from "@/lib/statistics/power";
import { sequentialSignTest, peekingStop, type SequentialResult } from "@/lib/statistics/power";
import { signTestP } from "@/lib/statistics/power";

/** The pre-registered selection test one size up at budget 250 (rule fixed on seeds 1–180, tested on 181–360). */
export function preregisteredSelectionCell(cfg: LeagueInstanceConfig, p: PortfolioParams, onProgress?: (done: number, total: number) => void, test: [number, number] = [181, 360]): PreregisteredReport & { cfg: LeagueInstanceConfig } {
  const big = regimeLarger(cfg);
  return { cfg: big, ...preregisteredSelection(big, { ...p, budget: 250 }, [1, 180], test, onProgress) };
}

/** The powered test: the same rule, fixed on seeds 1–180, applied once to the 420 fresh seeds 361–780 the power analysis asked for. */
export const POWERED_TEST: [number, number] = [361, 780];

/** The replication saved from the planning block: the same rule, still fixed on seeds 1–180, applied once to 600 fresh seeds 781–1380 (sized for 90% power from both pre-registered tests pooled). */
export const REPLICATION_TEST: [number, number] = [781, 1380];

/** The rule and prior of the pre-registered test, fixed on the training seeds at the given parameters. */
function fixSelectionRule(cfg: LeagueInstanceConfig, p: PortfolioParams, train: [number, number], onEach?: () => void) {
  const tr: MemberMeasure[] = [];
  for (let seed = train[0]; seed <= train[1]; seed++) {
    const m = measureMembers(cfg, seed, p);
    if (m) tr.push(m);
    onEach?.();
  }
  const fs = PRIOR_FEATURES.map((feature) => trainSelectStump(tr, feature, p.budget));
  const { trainTotal: _t, ...rule } = fs.reduce((b, x) => (x.trainTotal < b.trainTotal ? x : b), fs[0]);
  const prior = aggregatePrior(tr);
  const ruleOf = (m: MemberMeasure) => (featureFrom(rule.feature, m.h0!) <= rule.threshold ? rule.below : rule.above);
  const ranked = (m: MemberMeasure) => [...MEMBERS].sort((a, b) => m.h0![a] * prior[a] - m.h0![b] * prior[b] || MEMBERS.indexOf(a) - MEMBERS.indexOf(b));
  return { rule: rule as SelectStump, prior, ruleOf, priorOf: (m: MemberMeasure) => ranked(m)[0], ranked };
}

/**
 * The fifth try, the first of a new sequence planned in advance: 3 tries sharing a fresh 5% false-alarm budget,
 * front-loaded, so this one is judged at α = 2.5% (two-sided). Sized for 80% power from the three fixed tests pooled
 * and shrunk with a = 4 (1,120 seeds), on fresh seeds after the sequential replication's last.
 */
export const FIFTH_TEST: [number, number] = [1533, 2652];

/** Where the sequential next replication starts: the first seed after the failed replication's 781–1380. */
export const SEQUENTIAL_START = 1381;

export interface SequentialReplication {
  rule: SelectStump;
  /** the first and last seed run, and how many seeds that was */
  start: number;
  last: number;
  seeds: number;
  /** the disagreements in seed order (1: only the rule's member solves it, −1: only the prior's choice does) */
  looks: (1 | -1)[];
  decision: SequentialResult["decision"];
  rescues: number;
  losses: number;
  llr: number;
}

/**
 * The sequential next replication, run as it would be in practice: the rule and prior fixed on seeds 1–180 (one size
 * up, budget 250), then fresh seeds from `start` measured one at a time, and Wald's test updated after every
 * disagreement, stopping at the first bound crossed or after maxDecisive disagreements (undecided). Ties carry no
 * information and are skipped; maxSeeds only guards against a run that never sees enough disagreements.
 */
export function sequentialReplication(cfg: LeagueInstanceConfig, p: PortfolioParams, p1: number, maxDecisive: number, start = SEQUENTIAL_START, maxSeeds = 4000, onProgress?: (done: number, total: number) => void, alpha = 0.05, beta = 0.2): SequentialReplication {
  const big = regimeLarger(cfg);
  const q = { ...p, budget: 250 };
  // progress counts the training seeds, then disagreements out of the cap (the number of seeds is not known in advance)
  const total = 180 + maxDecisive;
  let done = 0;
  const fixed = fixSelectionRule(big, q, [1, 180], () => onProgress?.(++done, total));
  const looks: (1 | -1)[] = [];
  let seq: SequentialResult = { decision: "undecided", stoppedAt: 0, rescues: 0, losses: 0, llr: 0 };
  let seed = start;
  for (; seed < start + maxSeeds && looks.length < maxDecisive; seed++) {
    const m = measureMembers(big, seed, q);
    if (!m) continue;
    const a = m.solved[fixed.ruleOf(m)],
      b = m.solved[fixed.priorOf(m)];
    if (a === b) continue;
    looks.push(a ? 1 : -1);
    onProgress?.(++done, total);
    seq = sequentialSignTest(looks, p1, alpha, beta);
    if (seq.decision !== "undecided") {
      seed++;
      break;
    }
  }
  return { rule: fixed.rule, start, last: seed - 1, seeds: seed - start, looks, decision: seq.decision, rescues: seq.rescues, losses: seq.losses, llr: seq.llr };
}

/** The pre-registered test in the other two domains: the rule and prior fitted per domain on seeds 1–180 (one size up, budget 250), tested once on the powered test's seeds. */
export function selectionDomains(cfg: LeagueInstanceConfig, p: PortfolioParams, domains: LeagueInstanceConfig["domain"][] = ["gripper", "road"], onProgress?: (done: number, total: number) => void): (PreregisteredReport & { cfg: LeagueInstanceConfig })[] {
  return domains.map((domain, i) => preregisteredSelectionCell({ ...cfg, domain }, p, (d, t) => onProgress?.(i * t + d, domains.length * t), POWERED_TEST));
}

export interface RoadPricedRow {
  k: number;
  /** how often the priced prior's first choice is each member on the test instances */
  picks: Record<MemberId, number>;
  /** against always goal count: instances only goal count solves, and only the priced prior's first choice solves */
  gcOnly: number;
  priorOnly: number;
}
export interface RoadSplitResult {
  /** the best rule that really splits (no constant), chosen by training spend over every feature */
  rule: SelectStump;
  trainTotal: number;
  /** training spend of always goal count, for comparison */
  constTotal: number;
  /** on the test instances, against always goal count */
  splitOnly: number;
  gcOnly: number;
}
export interface RoadReport {
  cfg: LeagueInstanceConfig;
  instances: number;
  priced: RoadPricedRow[];
  split: RoadSplitResult;
  /** test instances goal count fails that some member solves (the most any rule could rescue over it) */
  headroom: number;
}

/**
 * Two follow-ups on road delivery one size up at budget 250, both fixed on seeds 1–180 and tested once on 361–780:
 * does a prior that prices failures (a failure counted as k budgets) stop losing to "always goal count", and is
 * there a rule that really splits (no constant allowed) that beats it?
 */
export function roadSelection(cfg: LeagueInstanceConfig, p: PortfolioParams, ks = [1, 2, 5, 10], train: [number, number] = [1, 180], test: [number, number] = POWERED_TEST, onProgress?: (done: number, total: number) => void): RoadReport {
  const big = regimeLarger({ ...cfg, domain: "road" });
  const q = { ...p, budget: 250 };
  const total = train[1] - train[0] + 1 + (test[1] - test[0] + 1);
  let done = 0;
  const measure = (r: [number, number]) => {
    const out: MemberMeasure[] = [];
    for (let seed = r[0]; seed <= r[1]; seed++) {
      const m = measureMembers(big, seed, q);
      if (m) out.push(m);
      onProgress?.(++done, total);
    }
    return out;
  };
  const tr = measure(train);
  const te = measure(test);
  const first = (m: MemberMeasure, prior: Record<MemberId, number>) => [...MEMBERS].sort((a, b) => m.h0![a] * prior[a] - m.h0![b] * prior[b] || MEMBERS.indexOf(a) - MEMBERS.indexOf(b))[0];
  const priced = ks.map((k) => {
    const prior = pricedPrior(tr, q.budget, k);
    const picks = { gc: 0, ff: 0, lmcut: 0 };
    let gcOnly = 0,
      priorOnly = 0;
    for (const m of te) {
      const x = first(m, prior);
      picks[x]++;
      if (m.solved.gc && !m.solved[x]) gcOnly++;
      if (!m.solved.gc && m.solved[x]) priorOnly++;
    }
    return { k, picks, gcOnly, priorOnly };
  });
  const fs = PRIOR_FEATURES.map((feature) => trainSelectStump(tr, feature, q.budget, 8, false));
  const { trainTotal, ...rule } = fs.reduce((b, x) => (x.trainTotal < b.trainTotal ? x : b), fs[0]);
  const spend = (m: MemberMeasure, x: MemberId) => (m.solved[x] ? m.total![x] : q.budget);
  const pick = (m: MemberMeasure) => (featureFrom(rule.feature, m.h0!) <= rule.threshold ? rule.below : rule.above);
  return {
    cfg: big,
    instances: te.length,
    priced,
    split: {
      rule,
      trainTotal,
      constTotal: tr.reduce((a, m) => a + spend(m, "gc"), 0),
      splitOnly: te.filter((m) => m.solved[pick(m)] && !m.solved.gc).length,
      gcOnly: te.filter((m) => !m.solved[pick(m)] && m.solved.gc).length,
    },
    headroom: te.filter((m) => !m.solved.gc && MEMBERS.some((x) => m.solved[x])).length,
  };
}

export const BOUNDARY_BUDGETS = [250, 375, 500, 750, 1000];
export interface BoundaryRow {
  budget: number;
  selOnly: number;
  priorOnly: number;
  rescuable: number;
  failedRule: number;
  failedPrior: number;
  /** rule-only and prior-only solves by h_FF(start), for an exploratory look at where the edge fades */
  byFF?: { ff: number; rescued: number; lost: number }[];
}
export interface BoundaryReport {
  cfg: LeagueInstanceConfig;
  rule: SelectStump;
  instances: number;
  rows: BoundaryRow[];
}

/**
 * Where does the selection effect end? The rule and prior are fixed exactly as in the pre-registered test (seeds 1–180
 * at budget 250, one size up), and applied unchanged to the powered test's seeds at several budgets. Each member is run
 * once at the largest budget: a fixed search is deterministic, so it solves within a smaller budget b exactly when it
 * solved with total spend below b (checked against direct runs in the tests).
 */
export function selectionBudgetBoundary(cfg: LeagueInstanceConfig, p: PortfolioParams, budgets = BOUNDARY_BUDGETS, train: [number, number] = [1, 180], test: [number, number] = POWERED_TEST, onProgress?: (done: number, total: number) => void, threshold?: number): BoundaryReport {
  const big = regimeLarger(cfg);
  const total = train[1] - train[0] + 1 + (test[1] - test[0] + 1);
  let done = 0;
  const tick = () => onProgress?.(++done, total);
  const base = fixSelectionRule(big, { ...p, budget: 250 }, train, tick);
  // with a threshold given, the rule as fixed but split there (the improved rule at 6.5)
  const rule: SelectStump = threshold === undefined ? base.rule : { ...base.rule, threshold };
  const fixed = threshold === undefined ? base : { ...base, rule, ruleOf: (m: MemberMeasure) => (featureFrom(rule.feature, m.h0!) <= rule.threshold ? rule.below : rule.above) };
  const top = Math.max(...budgets);
  const te: MemberMeasure[] = [];
  for (let seed = test[0]; seed <= test[1]; seed++) {
    const m = measureMembers(big, seed, { ...p, budget: top });
    if (m) te.push(m);
    tick();
  }
  const rows = budgets.map((b) => {
    const ok = (m: MemberMeasure, x: MemberId) => m.solved[x] && m.total![x] < b;
    return {
      budget: b,
      selOnly: te.filter((m) => ok(m, fixed.ruleOf(m)) && !ok(m, fixed.priorOf(m))).length,
      priorOnly: te.filter((m) => !ok(m, fixed.ruleOf(m)) && ok(m, fixed.priorOf(m))).length,
      rescuable: te.filter((m) => !ok(m, fixed.priorOf(m)) && MEMBERS.some((x) => ok(m, x))).length,
      failedRule: te.filter((m) => !ok(m, fixed.ruleOf(m))).length,
      failedPrior: te.filter((m) => !ok(m, fixed.priorOf(m))).length,
      byFF: [...new Set(te.map((m) => m.h0!.ff))]
        .sort((a, b) => a - b)
        .map((ff) => {
          const at = te.filter((m) => m.h0!.ff === ff);
          return { ff, rescued: at.filter((m) => ok(m, fixed.ruleOf(m)) && !ok(m, fixed.priorOf(m))).length, lost: at.filter((m) => !ok(m, fixed.ruleOf(m)) && ok(m, fixed.priorOf(m))).length };
        })
        .filter((x) => x.rescued + x.lost > 0),
    };
  });
  return { cfg: big, rule: fixed.rule, instances: te.length, rows };
}

export interface CellRow {
  seed: number;
  rule: MemberId;
  prior: MemberId;
  /** work each choice spends to solve the tower alone, or null when it fails within the top budget */
  workRule: number | null;
  workPrior: number | null;
}

export interface CellLook {
  cfg: LeagueInstanceConfig;
  rule: SelectStump;
  ff: number;
  budgets: number[];
  testSeeds: [number, number];
  instances: number;
  /** towers whose h_FF(start) is in the cell */
  inCell: number;
  /** how often the prior picks each member there */
  priorPicks: Record<MemberId, number>;
  /** the towers in the cell where the two choices differ */
  rows: CellRow[];
}

/**
 * An exploratory look at one h_FF(start) cell of a curve: the rule and prior fixed as in the curve, the members
 * measured once at the top budget, and for every tower in the cell where the rule's choice and the prior's differ,
 * the work each choice needs alone. A tower counts as rescued at budget b when only the rule's choice solves it in
 * less than b, and as lost when only the prior's does, as in the curve.
 */
export function selectionCellLook(cfg: LeagueInstanceConfig, p: PortfolioParams, ff = 7, budgets = [250, 375], test: [number, number] = CURVE_TEST, train: [number, number] = [1, 180], onProgress?: (done: number, total: number) => void, threshold?: number): CellLook {
  const big = regimeLarger(cfg);
  const total = train[1] - train[0] + 1 + (test[1] - test[0] + 1);
  let done = 0;
  const tick = () => onProgress?.(++done, total);
  const base = fixSelectionRule(big, { ...p, budget: 250 }, train, tick);
  const rule: SelectStump = threshold === undefined ? base.rule : { ...base.rule, threshold };
  const ruleOf = (m: MemberMeasure) => (featureFrom(rule.feature, m.h0!) <= rule.threshold ? rule.below : rule.above);
  const top = Math.max(...budgets);
  const te: MemberMeasure[] = [];
  for (let seed = test[0]; seed <= test[1]; seed++) {
    const m = measureMembers(big, seed, { ...p, budget: top });
    if (m) te.push(m);
    tick();
  }
  const cell = te.filter((m) => m.h0!.ff === ff);
  const priorPicks = { gc: 0, ff: 0, lmcut: 0 } as Record<MemberId, number>;
  for (const m of cell) priorPicks[base.priorOf(m)]++;
  const work = (m: MemberMeasure, x: MemberId) => (m.solved[x] && m.total![x] < top ? m.total![x] : null);
  const rows = cell
    .filter((m) => ruleOf(m) !== base.priorOf(m))
    .map((m) => ({ seed: m.seed, rule: ruleOf(m), prior: base.priorOf(m), workRule: work(m, ruleOf(m)), workPrior: work(m, base.priorOf(m)) }));
  return { cfg: big, rule, ff, budgets, testSeeds: test, instances: te.length, inCell: cell.length, priorPicks, rows };
}

/** Rescued and lost at one budget among a cell's rows, by the same rule as the curve (solved in less than the budget). */
export function cellCounts(rows: CellRow[], b: number) {
  const ok = (w: number | null) => w !== null && w < b;
  return { rescued: rows.filter((r) => ok(r.workRule) && !ok(r.workPrior)).length, lost: rows.filter((r) => !ok(r.workRule) && ok(r.workPrior)).length };
}

/**
 * Try 2 of the fresh sequence: the rule and prior fixed on seeds 1–180 at budget 250 (as in every earlier test), applied
 * once at budget 300 to fresh seeds after the fifth try's. Planned from a pilot at 300 on seeds 361–780 (10 rescues,
 * 2 losses) shrunk with a = 4, at this try's share α = 1.25%.
 */
export const TRY2_BUDGET = 300;
export const TRY2_TEST: [number, number] = [2653, 5192];

export interface BudgetTryReport {
  cfg: LeagueInstanceConfig;
  rule: SelectStump;
  budget: number;
  trainSeeds: [number, number];
  testSeeds: [number, number];
  instances: number;
  selOnly: number;
  priorOnly: number;
  rescuable: number;
  outcomes: (1 | -1 | 0)[];
}

/** The rule fixed at budget 250 on the training seeds, run once at another budget on the test seeds. */
export function selectionAtBudget(cfg: LeagueInstanceConfig, p: PortfolioParams, budget = TRY2_BUDGET, test: [number, number] = TRY2_TEST, train: [number, number] = [1, 180], onProgress?: (done: number, total: number) => void, threshold?: number): BudgetTryReport {
  const big = regimeLarger(cfg);
  const total = train[1] - train[0] + 1 + (test[1] - test[0] + 1);
  let done = 0;
  const tick = () => onProgress?.(++done, total);
  const base = fixSelectionRule(big, { ...p, budget: 250 }, train, tick);
  // with a threshold given, the rule as fixed but split there (the improved rule at 6.5)
  const rule: SelectStump = threshold === undefined ? base.rule : { ...base.rule, threshold };
  const fixed = threshold === undefined ? base : { ...base, rule, ruleOf: (m: MemberMeasure) => (featureFrom(rule.feature, m.h0!) <= rule.threshold ? rule.below : rule.above) };
  const te: MemberMeasure[] = [];
  for (let seed = test[0]; seed <= test[1]; seed++) {
    const m = measureMembers(big, seed, { ...p, budget });
    if (m) te.push(m);
    tick();
  }
  const ok = (m: MemberMeasure, x: MemberId) => m.solved[x] && m.total![x] < budget;
  return {
    cfg: big,
    rule: fixed.rule,
    budget,
    trainSeeds: train,
    testSeeds: test,
    instances: te.length,
    selOnly: te.filter((m) => ok(m, fixed.ruleOf(m)) && !ok(m, fixed.priorOf(m))).length,
    priorOnly: te.filter((m) => !ok(m, fixed.ruleOf(m)) && ok(m, fixed.priorOf(m))).length,
    rescuable: te.filter((m) => !ok(m, fixed.priorOf(m)) && MEMBERS.some((x) => ok(m, x))).length,
    outcomes: te.map((m) => (ok(m, fixed.ruleOf(m)) === ok(m, fixed.priorOf(m)) ? 0 : ok(m, fixed.ruleOf(m)) ? 1 : -1)),
  };
}

/**
 * Try 3: the rule with one threshold moved, against the rule as fixed. Both are fixed on seeds 1–180 at budget 250;
 * the variant moves the split from 5.5 to 6.5, so the two differ only on instances with h_FF = 6 (where the variant
 * picks h_FF's search instead of goal count). Counts instances only the variant's member solves and only the
 * original's does.
 */
export const TRY3_THRESHOLD = 6.5;
export const TRY3_START = 5193;
/** 1,120 seeds: the size the plan gives from the pilot on the fifth try's seeds (28 against 4), at α = 1.25%. */
export const TRY3_TEST: [number, number] = [5193, 6312];
/** The estimation curve: one fresh set of seeds measured once at 375 and read at each budget up to it. */
export const CURVE_TEST: [number, number] = [6313, 7312];
export const CURVE_BUDGETS = [250, 300, 325, 350, 375];
/**
 * The improved rule (threshold 6.5) against the prior's first choice: try 1 of a new sequence of 2 ("improved rule",
 * front-loaded, α = 2.5%), sized from its counts on try 3's seeds (67 against 6) shrunk with a = 4: 260 fresh seeds.
 */
export const IMPROVED_TEST: [number, number] = [7313, 7572];
/** Try 2 of "improved rule" (α = 2.5%): the improved rule against the prior at budget 300, 270 seeds sized from its counts at 300 on the curve's seeds (56 against 4). */
export const IMPROVED2_BUDGET = 300;
export const IMPROVED2_TEST: [number, number] = [7573, 7842];
/** One large fresh sample for an estimate (not a test) of the improved rule's share against the prior at 250. */
export const ESTIMATE_TEST: [number, number] = [7843, 9842];
/** The improved rule's estimation curve: one fresh set of seeds, read at the same budgets as the original's curve. */
export const IMPROVED_CURVE_TEST: [number, number] = [9843, 10842];
/**
 * Try 1 of a new sequence of 2 ("improved rule at 300", front-loaded, α = 2.5%): the improved rule against the prior at
 * budget 300, sized from the improved curve's 300 row (54 against 7 on fresh seeds, an estimate) shrunk with a = 4: 350 seeds.
 */
export const IMPROVED3_TEST: [number, number] = [10843, 11192];
/** Try 2 of "improved rule at 300" (its last 2.5%): the edge at budget 350, sized from the improved curve's 350 row (57 against 11): 400 seeds. */
export const IMPROVED4_BUDGET = 350;
export const IMPROVED4_TEST: [number, number] = [11193, 11592];

export interface VariantReport {
  cfg: LeagueInstanceConfig;
  rule: SelectStump;
  variant: SelectStump;
  testSeeds: [number, number];
  instances: number;
  /** instances on which the two rules pick different members */
  differ: number;
  variantOnly: number;
  originalOnly: number;
  outcomes: (1 | -1 | 0)[];
  /** the variant against the prior's first choice on the same instances: only the variant's member solves / only the prior's */
  vsPrior: { rescued: number; lost: number };
}

export function selectionVariant(cfg: LeagueInstanceConfig, p: PortfolioParams, test: [number, number], threshold = TRY3_THRESHOLD, train: [number, number] = [1, 180], onProgress?: (done: number, total: number) => void): VariantReport {
  const big = regimeLarger(cfg);
  const q = { ...p, budget: 250 };
  const total = train[1] - train[0] + 1 + (test[1] - test[0] + 1);
  let done = 0;
  const tick = () => onProgress?.(++done, total);
  const fixed = fixSelectionRule(big, q, train, tick);
  const variant: SelectStump = { ...fixed.rule, threshold };
  const variantOf = (m: MemberMeasure) => (featureFrom(variant.feature, m.h0!) <= variant.threshold ? variant.below : variant.above);
  const te: MemberMeasure[] = [];
  for (let seed = test[0]; seed <= test[1]; seed++) {
    const m = measureMembers(big, seed, q);
    if (m) te.push(m);
    tick();
  }
  const outcomes = te.map((m) => (m.solved[variantOf(m)] === m.solved[fixed.ruleOf(m)] ? 0 : m.solved[variantOf(m)] ? 1 : -1));
  return {
    cfg: big,
    rule: fixed.rule,
    variant,
    testSeeds: test,
    instances: te.length,
    differ: te.filter((m) => variantOf(m) !== fixed.ruleOf(m)).length,
    variantOnly: outcomes.filter((o) => o === 1).length,
    originalOnly: outcomes.filter((o) => o === -1).length,
    outcomes,
    vsPrior: { rescued: te.filter((m) => m.solved[variantOf(m)] && !m.solved[fixed.priorOf(m)]).length, lost: te.filter((m) => !m.solved[variantOf(m)] && m.solved[fixed.priorOf(m)]).length },
  };
}

/**
 * The three-way rule suggested by the look inside the h_FF = 7 cell: the improved rule everywhere except where h_FF(start)
 * is one of `defer`, where it takes the prior's first choice instead. Try 1 of "three-way rule" (front-loaded, α = 2.5%)
 * compares it with the improved rule at budget 350, sized from both curves' h_FF = 7 cells at 350 (14 against 3 on
 * seeds already used, shrunk with a = 4): 6,050 fresh seeds.
 */
export const THREEWAY_BUDGET = 350;
export const THREEWAY_TEST: [number, number] = [11593, 17642];

export interface ThreeWayReport {
  cfg: LeagueInstanceConfig;
  rule: SelectStump;
  defer: number[];
  budget: number;
  testSeeds: [number, number];
  instances: number;
  /** towers where the two rules choose differently */
  differ: number;
  /** solved within the budget only by the three-way rule's choice, and only by the improved rule's */
  threeOnly: number;
  improvedOnly: number;
  outcomes: (1 | -1 | 0)[];
}

export function selectionThreeWay(cfg: LeagueInstanceConfig, p: PortfolioParams, budget = THREEWAY_BUDGET, test: [number, number] = THREEWAY_TEST, defer: number[] = [7], threshold = TRY3_THRESHOLD, train: [number, number] = [1, 180], onProgress?: (done: number, total: number) => void): ThreeWayReport {
  const big = regimeLarger(cfg);
  const total = train[1] - train[0] + 1 + (test[1] - test[0] + 1);
  let done = 0;
  const tick = () => onProgress?.(++done, total);
  const base = fixSelectionRule(big, { ...p, budget: 250 }, train, tick);
  const rule: SelectStump = { ...base.rule, threshold };
  const improvedOf = (m: MemberMeasure) => (featureFrom(rule.feature, m.h0!) <= rule.threshold ? rule.below : rule.above);
  const threeOf = (m: MemberMeasure) => (defer.includes(m.h0!.ff) ? base.priorOf(m) : improvedOf(m));
  const te: MemberMeasure[] = [];
  for (let seed = test[0]; seed <= test[1]; seed++) {
    const m = measureMembers(big, seed, { ...p, budget });
    if (m) te.push(m);
    tick();
  }
  const ok = (m: MemberMeasure, x: MemberId) => m.solved[x] && m.total![x] < budget;
  const outcomes = te.map((m) => (ok(m, threeOf(m)) === ok(m, improvedOf(m)) ? 0 : ok(m, threeOf(m)) ? 1 : -1));
  return {
    cfg: big,
    rule,
    defer,
    budget,
    testSeeds: test,
    instances: te.length,
    differ: te.filter((m) => threeOf(m) !== improvedOf(m)).length,
    threeOnly: outcomes.filter((o) => o === 1).length,
    improvedOnly: outcomes.filter((o) => o === -1).length,
    outcomes,
  };
}

/** Try 2 of "three-way rule" (α = 2.5%, the sequence's last): the same comparison at budget 375, sized from both curves'
 * h_FF = 7 cells at 375 (15 against 2 on seeds already used, shrunk with a = 4): 4,300 fresh seeds. */
export const THREEWAY2_BUDGET = 375;
export const THREEWAY2_TEST: [number, number] = [17643, 21942];

/**
 * A budget-aware rule: the improved rule at budgets up to `switchAbove`, and the three-way rule (the prior's choice where
 * h_FF(start) is in `defer`) above it. An estimate, not a test: its rescues and losses against the prior, and against the
 * improved rule, at each budget on one fresh set of seeds.
 */
export const AWARE_TEST: [number, number] = [21943, 23942];
/** The three-way rule at 325, a one-try sequence at 5%, sized from the budget-aware estimate's 325 row (11 against 3): 8,950 fresh seeds. */
export const THREEWAY325_BUDGET = 325;
export const THREEWAY325_TEST: [number, number] = [23943, 32892];
export interface AwareRow {
  budget: number;
  /** the budget-aware rule's member solves the tower and the prior's does not, and the reverse */
  rescued: number;
  lost: number;
  /** the same against the improved rule (zero at budgets where the two rules agree) */
  vsImproved: { rescued: number; lost: number };
  /** the improved rule against the prior, for reference */
  improved: { rescued: number; lost: number };
  differ: number;
}
export interface AwareReport {
  cfg: LeagueInstanceConfig;
  rule: SelectStump;
  defer: number[];
  switchAbove: number;
  testSeeds: [number, number];
  instances: number;
  rows: AwareRow[];
}

export function selectionBudgetAware(cfg: LeagueInstanceConfig, p: PortfolioParams, budgets = CURVE_BUDGETS, test: [number, number] = AWARE_TEST, switchAbove = 300, defer: number[] = [7], threshold = TRY3_THRESHOLD, train: [number, number] = [1, 180], onProgress?: (done: number, total: number) => void): AwareReport {
  const big = regimeLarger(cfg);
  const total = train[1] - train[0] + 1 + (test[1] - test[0] + 1);
  let done = 0;
  const tick = () => onProgress?.(++done, total);
  const base = fixSelectionRule(big, { ...p, budget: 250 }, train, tick);
  const rule: SelectStump = { ...base.rule, threshold };
  const improvedOf = (m: MemberMeasure) => (featureFrom(rule.feature, m.h0!) <= rule.threshold ? rule.below : rule.above);
  const top = Math.max(...budgets);
  const te: MemberMeasure[] = [];
  for (let seed = test[0]; seed <= test[1]; seed++) {
    const m = measureMembers(big, seed, { ...p, budget: top });
    if (m) te.push(m);
    tick();
  }
  const rows = budgets.map((b) => {
    const ok = (m: MemberMeasure, x: MemberId) => m.solved[x] && m.total![x] < b;
    const awareOf = (m: MemberMeasure) => (b > switchAbove && defer.includes(m.h0!.ff) ? base.priorOf(m) : improvedOf(m));
    const pair = (a: (m: MemberMeasure) => MemberId, c: (m: MemberMeasure) => MemberId) => ({ rescued: te.filter((m) => ok(m, a(m)) && !ok(m, c(m))).length, lost: te.filter((m) => !ok(m, a(m)) && ok(m, c(m))).length });
    const vsPrior = pair(awareOf, base.priorOf);
    return { budget: b, ...vsPrior, vsImproved: pair(awareOf, improvedOf), improved: pair(improvedOf, base.priorOf), differ: te.filter((m) => awareOf(m) !== improvedOf(m)).length };
  });
  return { cfg: big, rule, defer, switchAbove, testSeeds: test, instances: te.length, rows };
}

/**
 * An exploratory look at the three-way rule on another tower size: the rule fitted on that size's seeds 1–180 (split at
 * `threshold` when one is given, as the improved rule is), and the same rule deferring to the prior where h_FF(start) is in
 * `defer`, at each budget on one set of fresh seeds. A pilot, not a test.
 */
export const SIZE_LOOK_TEST: [number, number] = [32893, 33892];
/** Towers of 9 blocks (the larger regime one size up); the budgets reach 500 because larger towers need more work. */
export const SIZE_LOOK_BLOCKS = 9;
export const SIZE_LOOK_BUDGETS = [250, 300, 350, 400, 450, 500];
/** The planned test on 9-block towers: the three-way rule against the refitted rule at budget 450, one try at 5%, sized from the look's 450 row (12 against 1, shrunk with a = 4): 2,400 fresh seeds. */
export const SIZE_TEST_BUDGET = 450;
export const SIZE_TEST: [number, number] = [33893, 36292];
export const sizeLookCfg = (c: LeagueInstanceConfig): LeagueInstanceConfig => ({ ...regimeLarger(c), blocks: SIZE_LOOK_BLOCKS });
/** The larger regime at another tower size, for the looks on 7- and 10-block towers. */
export const sizeCfg = (c: LeagueInstanceConfig, blocks: number): LeagueInstanceConfig => ({ ...regimeLarger(c), blocks });
/** Exploratory looks at two more sizes, each with the rule refitted on that size's seeds 1–180 (its own form and threshold). */
export const SIZE10_TEST: [number, number] = [37293, 38292];
export const SIZE7_TEST: [number, number] = [38293, 39292];
export interface SizeLookRow {
  budget: number;
  threeOnly: number;
  ruleOnly: number;
  /** the rule against the prior, for reference */
  vsPrior: { rescued: number; lost: number };
}
export interface SizeLookReport {
  cfg: LeagueInstanceConfig;
  rule: SelectStump;
  defer: number[];
  testSeeds: [number, number];
  instances: number;
  /** towers whose h_FF(start) is in `defer`, and of those where the prior's first choice differs from the rule's */
  deferTowers: number;
  differ: number;
  /** how many test towers start at each h_FF */
  ffCounts: { ff: number; n: number }[];
  rows: SizeLookRow[];
  /** the rule against the prior at each budget, split by h_FF(start) (cells with no disagreement left out) */
  byFF: { budget: number; cells: { ff: number; rescued: number; lost: number }[] }[];
}

/** threshold: the stump's threshold after refitting (the improved rule's 6.5 by default), or null to keep the refit's own. */
export function selectionSizeLook(cfg: LeagueInstanceConfig, p: PortfolioParams, budgets = CURVE_BUDGETS, test: [number, number] = SIZE_LOOK_TEST, defer: number[] = [7], threshold: number | null = TRY3_THRESHOLD, train: [number, number] = [1, 180], onProgress?: (done: number, total: number) => void): SizeLookReport {
  const total = train[1] - train[0] + 1 + (test[1] - test[0] + 1);
  let done = 0;
  const tick = () => onProgress?.(++done, total);
  const base = fixSelectionRule(cfg, { ...p, budget: 250 }, train, tick);
  const rule: SelectStump = threshold === null ? base.rule : { ...base.rule, threshold };
  const ruleOf = (m: MemberMeasure) => (featureFrom(rule.feature, m.h0!) <= rule.threshold ? rule.below : rule.above);
  const threeOf = (m: MemberMeasure) => (defer.includes(m.h0!.ff) ? base.priorOf(m) : ruleOf(m));
  const top = Math.max(...budgets);
  const te: MemberMeasure[] = [];
  for (let seed = test[0]; seed <= test[1]; seed++) {
    const m = measureMembers(cfg, seed, { ...p, budget: top });
    if (m) te.push(m);
    tick();
  }
  const ffs = [...new Set(te.map((m) => m.h0!.ff))].sort((a, b) => a - b);
  const rows = budgets.map((b) => {
    const ok = (m: MemberMeasure, x: MemberId) => m.solved[x] && m.total![x] < b;
    return {
      budget: b,
      threeOnly: te.filter((m) => ok(m, threeOf(m)) && !ok(m, ruleOf(m))).length,
      ruleOnly: te.filter((m) => !ok(m, threeOf(m)) && ok(m, ruleOf(m))).length,
      vsPrior: { rescued: te.filter((m) => ok(m, ruleOf(m)) && !ok(m, base.priorOf(m))).length, lost: te.filter((m) => !ok(m, ruleOf(m)) && ok(m, base.priorOf(m))).length },
    };
  });
  return {
    cfg,
    rule,
    defer,
    testSeeds: test,
    instances: te.length,
    deferTowers: te.filter((m) => defer.includes(m.h0!.ff)).length,
    differ: te.filter((m) => threeOf(m) !== ruleOf(m)).length,
    ffCounts: ffs.map((ff) => ({ ff, n: te.filter((m) => m.h0!.ff === ff).length })),
    rows,
    byFF: budgets.map((b) => {
      const ok = (m: MemberMeasure, x: MemberId) => m.solved[x] && m.total![x] < b;
      return {
        budget: b,
        cells: ffs
          .map((ff) => {
            const at = te.filter((m) => m.h0!.ff === ff);
            return { ff, rescued: at.filter((m) => ok(m, ruleOf(m)) && !ok(m, base.priorOf(m))).length, lost: at.filter((m) => !ok(m, ruleOf(m)) && ok(m, base.priorOf(m))).length };
          })
          .filter((c) => c.rescued + c.lost > 0),
      };
    }),
  };
}

/** The planned test on 10-block towers: the three-way rule against the refitted rule at budget 500, one try at 5%, 2,200 fresh seeds (sized from the look's 15 against 3, shrunk). */
export const SIZE10_TEST_BUDGET = 500;
export const SIZE10_PLANNED: [number, number] = [39293, 41492];
/** Exploratory pilot on 7-block towers: defer to the prior on the low end of h_FF(start), 1 to 6, the part of that size's range where h_FF = 7 sits on larger towers (and where its refitted rule loses to the prior). */
export const LOWTAIL_TEST: [number, number] = [41493, 42492];
export const LOWTAIL_DEFER = [1, 2, 3, 4, 5, 6];

/** h_FF at the start of each solvable tower (every member's h0 finite), counted by value: cheap, no search. */
export function startFFCounts(cfg: LeagueInstanceConfig, seeds: [number, number]): { ff: number; n: number }[] {
  const counts = new Map<number, number>();
  for (let seed = seeds[0]; seed <= seeds[1]; seed++) {
    const d = leagueInstance(cfg, seed);
    const problem = toProblem(d, groundReachable(d));
    const ff = hFF(problem, problem.init);
    if (!Number.isFinite(ff) || !Number.isFinite(hLmCut(problem, problem.init))) continue;
    counts.set(ff, (counts.get(ff) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => a[0] - b[0]).map(([ff, n]) => ({ ff, n }));
}

/** The planned test the cost-benefit table picked next: deferring at h_FF 1 to 6 on 7-block towers against the refitted rule at budget 300, one try at 5%, 1,450 fresh seeds (sized from the pilot's 17 against 2, shrunk). */
export const LOWTAIL_TEST_BUDGET = 300;
export const LOWTAIL_PLANNED: [number, number] = [42493, 43942];

/** A deferral rule with no fixed number: defer on every h_FF(start) value whose cumulative share of the training towers stays at or below `share` (the bottom fifth by default). */
export const BOTTOM_SHARE = 0.2;
export function bottomShareSet(counts: { ff: number; n: number }[], share = BOTTOM_SHARE): number[] {
  const n = counts.reduce((s, c) => s + c.n, 0);
  const out: number[] = [];
  let cum = 0;
  for (const c of [...counts].sort((x, y) => x.ff - y.ff)) {
    cum += c.n;
    if (cum > share * n) break;
    out.push(c.ff);
  }
  return out;
}

export const BOTTOM_LOOK_TEST: [number, number] = [43943, 44442];
export const BOTTOM_LOOK_BUDGETS = [300, 400, 500];
export interface DeferSetsReport {
  cfg: LeagueInstanceConfig;
  rule: SelectStump;
  instances: number;
  sets: { name: string; defer: number[]; deferTowers: number; differ: number; rows: { budget: number; threeOnly: number; ruleOnly: number; order?: string }[] }[];
}

/** Several deferral sets against the same refitted rule on the same fresh towers, measured once. */
export function selectionDeferSets(cfg: LeagueInstanceConfig, p: PortfolioParams, budgets: number[], test: [number, number], sets: { name: string; defer: number[] }[], threshold: number | null = TRY3_THRESHOLD, train: [number, number] = [1, 180], onProgress?: (done: number, total: number) => void, withOrder = false): DeferSetsReport {
  const total = train[1] - train[0] + 1 + (test[1] - test[0] + 1);
  let done = 0;
  const tick = () => onProgress?.(++done, total);
  const base = fixSelectionRule(cfg, { ...p, budget: 250 }, train, tick);
  const rule: SelectStump = threshold === null ? base.rule : { ...base.rule, threshold };
  const ruleOf = (m: MemberMeasure) => (featureFrom(rule.feature, m.h0!) <= rule.threshold ? rule.below : rule.above);
  const top = Math.max(...budgets);
  const te: MemberMeasure[] = [];
  for (let seed = test[0]; seed <= test[1]; seed++) {
    const m = measureMembers(cfg, seed, { ...p, budget: top });
    if (m) te.push(m);
    tick();
  }
  return {
    cfg,
    rule,
    instances: te.length,
    sets: sets.map(({ name, defer }) => {
      const threeOf = (m: MemberMeasure) => (defer.includes(m.h0!.ff) ? base.priorOf(m) : ruleOf(m));
      return {
        name,
        defer,
        deferTowers: te.filter((m) => defer.includes(m.h0!.ff)).length,
        differ: te.filter((m) => threeOf(m) !== ruleOf(m)).length,
        rows: budgets.map((b) => {
          const ok = (m: MemberMeasure, x: MemberId) => m.solved[x] && m.total![x] < b;
          const row = { budget: b, threeOnly: te.filter((m) => ok(m, threeOf(m)) && !ok(m, ruleOf(m))).length, ruleOnly: te.filter((m) => !ok(m, threeOf(m)) && ok(m, ruleOf(m))).length };
          if (!withOrder) return row;
          // the towers where exactly one of the two choices solves, in seed order: + for the deferring rule, − for the refitted rule
          const order = te
            .filter((m) => ok(m, threeOf(m)) !== ok(m, ruleOf(m)))
            .map((m) => (ok(m, threeOf(m)) ? "+" : "-"))
            .join("");
          return { ...row, order };
        }),
      };
    }),
  };
}

/** Each size's own deferral set, as tested: h_FF = 7 on 8 to 10 blocks, h_FF 1 to 6 on 7 blocks. */
export const ownDeferSet = (blocks: number): number[] => (blocks === 7 ? LOWTAIL_DEFER : [7]);
/** The configuration each size's tests used: 8 blocks is the larger regime, the others change its block count. */
export const sizeConfigOf = (c: LeagueInstanceConfig, blocks: number): LeagueInstanceConfig => (blocks === 8 ? regimeLarger(c) : sizeCfg(c, blocks));
/**
 * The size-free rule on one size: defer on the bottom fifth of h_FF(start), read off the training seeds' counts, against the refitted
 * rule (with the improved rule's threshold on 8 and 9 blocks, as fitted on 7 and 10), with the size's own tested set beside it.
 */
export function bottomShareLook(base: LeagueInstanceConfig, p: PortfolioParams, blocks: number, test: [number, number] = BOTTOM_LOOK_TEST, budgets = BOTTOM_LOOK_BUDGETS, train: [number, number] = [1, 180], onProgress?: (done: number, total: number) => void): DeferSetsReport {
  const cfg = sizeConfigOf(base, blocks);
  const bottom = bottomShareSet(startFFCounts(cfg, train));
  return selectionDeferSets(cfg, p, budgets, test, [{ name: "bottom", defer: bottom }, { name: "own", defer: ownDeferSet(blocks) }], blocks === 8 || blocks === 9 ? TRY3_THRESHOLD : null, train, onProgress);
}

/**
 * A deferral set fitted on the training seeds instead of a fixed share: the h_FF(start) values where, at `budget`, the prior's choice
 * solved more training towers than the refitted rule's (each size's threshold as in bottomShareLook).
 */
export const FITTED_BUDGET = 500;
export function fittedDeferSet(base: LeagueInstanceConfig, p: PortfolioParams, blocks: number, budget = FITTED_BUDGET, train: [number, number] = [1, 180]): { defer: number[]; cells: { ff: number; rescued: number; lost: number }[] } {
  const cfg = sizeConfigOf(base, blocks);
  const r = selectionSizeLook(cfg, p, [budget], train, [7], blocks === 8 || blocks === 9 ? TRY3_THRESHOLD : null, train);
  const cells = r.byFF[0].cells;
  return { defer: cells.filter((c) => c.lost > c.rescued).map((c) => c.ff), cells };
}
export const FITTED_LOOK_TEST: [number, number] = [44443, 44942];
/** The fitted set against the refitted rule on fresh seeds, with the size's own tested set beside it on the same towers. */
export function fittedSetLook(base: LeagueInstanceConfig, p: PortfolioParams, blocks: number, test: [number, number] = FITTED_LOOK_TEST, budgets = BOTTOM_LOOK_BUDGETS, train: [number, number] = [1, 180], onProgress?: (done: number, total: number) => void): DeferSetsReport {
  const fitted = fittedDeferSet(base, p, blocks, FITTED_BUDGET, train).defer;
  return selectionDeferSets(sizeConfigOf(base, blocks), p, budgets, test, [{ name: "fitted", defer: fitted }, { name: "own", defer: ownDeferSet(blocks) }], blocks === 8 || blocks === 9 ? TRY3_THRESHOLD : null, train, onProgress);
}

/** Training sizes for the growth look, and its fresh seeds: the fitted set is refitted on seeds 1–n for each n. */
export const GROWTH_TRAINS = [180, 500, 1000];
export const GROWTH_TEST: [number, number] = [44943, 45442];
export interface GrowthReport {
  cfg: LeagueInstanceConfig;
  instances: number;
  rows: { train: number; rule: SelectStump; defer: number[]; cells: { ff: number; rescued: number; lost: number }[]; sets: DeferSetsReport["sets"] }[];
}
/**
 * The fitted deferral set as the training set grows: for each n, refit the rule on seeds 1–n (at 250), read the h_FF cells where the
 * prior beat it at FITTED_BUDGET on those seeds, and compare that set and the size's tested set with the rule on one shared set of
 * fresh towers (measured once). Gives the same numbers as fittedDeferSet followed by selectionDeferSets for each n.
 */
export function fittedGrowthLook(base: LeagueInstanceConfig, p: PortfolioParams, blocks: number, trains = GROWTH_TRAINS, test: [number, number] = GROWTH_TEST, budgets = BOTTOM_LOOK_BUDGETS, onProgress?: (done: number, total: number) => void, ruleTrain?: number): GrowthReport {
  const cfg = sizeConfigOf(base, blocks);
  const threshold = blocks === 8 || blocks === 9 ? TRY3_THRESHOLD : null;
  const total = trains.reduce((a, n) => a + (ruleTrain === undefined ? 2 * n : n), 0) + (ruleTrain ?? 0) + (test[1] - test[0] + 1);
  let done = 0;
  const tick = () => onProgress?.(++done, total);
  const top = Math.max(...budgets, FITTED_BUDGET);
  const te: MemberMeasure[] = [];
  for (let seed = test[0]; seed <= test[1]; seed++) {
    const m = measureMembers(cfg, seed, { ...p, budget: top });
    if (m) te.push(m);
    tick();
  }
  const own = ownDeferSet(blocks);
  const fixed = ruleTrain === undefined ? null : fixSelectionRule(cfg, { ...p, budget: 250 }, [1, ruleTrain], tick);
  const rows = trains.map((n) => {
    const base2 = fixed ?? fixSelectionRule(cfg, { ...p, budget: 250 }, [1, n], tick);
    const rule: SelectStump = threshold === null ? base2.rule : { ...base2.rule, threshold };
    const ruleOf = (m: MemberMeasure) => (featureFrom(rule.feature, m.h0!) <= rule.threshold ? rule.below : rule.above);
    const tr: MemberMeasure[] = [];
    for (let seed = 1; seed <= n; seed++) {
      const m = measureMembers(cfg, seed, { ...p, budget: FITTED_BUDGET });
      if (m) tr.push(m);
      tick();
    }
    const okAt = (b: number) => (m: MemberMeasure, x: MemberId) => m.solved[x] && m.total![x] < b;
    const ok5 = okAt(FITTED_BUDGET);
    const ffs = [...new Set(tr.map((m) => m.h0!.ff))].sort((a, b) => a - b);
    const cells = ffs
      .map((ff) => {
        const at = tr.filter((m) => m.h0!.ff === ff);
        return { ff, rescued: at.filter((m) => ok5(m, ruleOf(m)) && !ok5(m, base2.priorOf(m))).length, lost: at.filter((m) => !ok5(m, ruleOf(m)) && ok5(m, base2.priorOf(m))).length };
      })
      .filter((c) => c.rescued + c.lost > 0);
    const defer = cells.filter((c) => c.lost > c.rescued).map((c) => c.ff);
    const sets = [{ name: "fitted", defer }, { name: "own", defer: own }].map(({ name, defer: d }) => {
      const threeOf = (m: MemberMeasure) => (d.includes(m.h0!.ff) ? base2.priorOf(m) : ruleOf(m));
      return {
        name,
        defer: d,
        deferTowers: te.filter((m) => d.includes(m.h0!.ff)).length,
        differ: te.filter((m) => threeOf(m) !== ruleOf(m)).length,
        rows: budgets.map((b) => {
          const ok = okAt(b);
          return { budget: b, threeOnly: te.filter((m) => ok(m, threeOf(m)) && !ok(m, ruleOf(m))).length, ruleOnly: te.filter((m) => !ok(m, threeOf(m)) && ok(m, ruleOf(m))).length };
        }),
      };
    });
    return { train: n, rule, defer, cells, sets };
  });
  return { cfg, instances: te.length, rows };
}

/** Fresh seeds for the growth look with the rule and prior held at their tested 180-seed fit, so only the deferral set changes. */
export const FIXED_RULE_TEST: [number, number] = [45443, 45942];
export const FIXED_RULE_TRAIN = 180;
/** The growth look with one factor changed at a time: the rule and prior stay fitted on seeds 1–180, and only the set is refitted on 1–n. */
export const fixedRuleGrowthLook = (base: LeagueInstanceConfig, p: PortfolioParams, blocks: number, trains = GROWTH_TRAINS, test: [number, number] = FIXED_RULE_TEST, onProgress?: (done: number, total: number) => void): GrowthReport =>
  fittedGrowthLook(base, p, blocks, trains, test, BOTTOM_LOOK_BUDGETS, onProgress, FIXED_RULE_TRAIN);

/** The planned three-way and size tests, as each was run: tower size, budget, seeds, deferral set and threshold (null keeps the refit). */
export const ORDER_TESTS: Record<string, { blocks: number; budget: number; test: [number, number]; defer: number[]; threshold: number | null }> = {
  threeway: { blocks: 8, budget: THREEWAY_BUDGET, test: THREEWAY_TEST, defer: [7], threshold: TRY3_THRESHOLD },
  threeway2: { blocks: 8, budget: THREEWAY2_BUDGET, test: THREEWAY2_TEST, defer: [7], threshold: TRY3_THRESHOLD },
  threeway325: { blocks: 8, budget: THREEWAY325_BUDGET, test: THREEWAY325_TEST, defer: [7], threshold: TRY3_THRESHOLD },
  size450: { blocks: 9, budget: SIZE_TEST_BUDGET, test: SIZE_TEST, defer: [7], threshold: TRY3_THRESHOLD },
  size10: { blocks: 10, budget: SIZE10_TEST_BUDGET, test: SIZE10_PLANNED, defer: [7], threshold: null },
  lowtail7: { blocks: 7, budget: LOWTAIL_TEST_BUDGET, test: LOWTAIL_PLANNED, defer: LOWTAIL_DEFER, threshold: null },
};
/** Replay one planned test tower by tower: its counts and the order of its decisive towers (+ deferring rule, − refitted rule). */
export function plannedTestOrder(base: LeagueInstanceConfig, p: PortfolioParams, id: string, onProgress?: (done: number, total: number) => void): { id: string; blocks: number; budget: number; won: number; lost: number; order: string } {
  const x = ORDER_TESTS[id];
  const r = selectionDeferSets(sizeConfigOf(base, x.blocks), p, [x.budget], x.test, [{ name: id, defer: x.defer }], x.threshold, [1, 180], onProgress, true);
  const row = r.sets[0].rows[0];
  return { id, blocks: x.blocks, budget: x.budget, won: row.threeOnly, lost: row.ruleOnly, order: row.order! };
}

/** Six disjoint 500-seed windows of fresh 10-block towers, for the spread of a single look. */
export const WINDOW_START = 45943;
export const WINDOW_SIZE = 500;
export const WINDOW_COUNT = 6;
/** One window: the tested set and the 180-seed fitted set against the 180-seed rule on 500 fresh towers. */
export function windowLook(base: LeagueInstanceConfig, p: PortfolioParams, w: number, onProgress?: (done: number, total: number) => void) {
  const seeds: [number, number] = [WINDOW_START + WINDOW_SIZE * w, WINDOW_START + WINDOW_SIZE * (w + 1) - 1];
  const r = selectionDeferSets(sizeConfigOf(base, 10), p, BOTTOM_LOOK_BUDGETS, seeds, [{ name: "own", defer: [7] }, { name: "fitted", defer: [6, 7, 8] }], null, [1, 180], onProgress);
  const pick = (name: string) => {
    const x = r.sets.find((y) => y.name === name)!;
    return { deferTowers: x.deferTowers, differ: x.differ, rows: x.rows.map((y): [number, number] => [y.threeOnly, y.ruleOnly]) };
  };
  return { seeds, own: pick("own"), fitted: pick("fitted") };
}

export const DEFER_LOOK_TEST: [number, number] = [36293, 37292];
export const DEFER_LOOK_BUDGETS = [400, 450, 500];
export interface DeferLookReport {
  cfg: LeagueInstanceConfig;
  rule: SelectStump;
  /** the wider deferral set (e.g. h_FF 7 and 8) and the narrower one it is compared with (h_FF 7 alone) */
  wide: number[];
  narrow: number[];
  testSeeds: [number, number];
  instances: number;
  /** towers where the two choose different members (only where the wider set adds a value and the prior and rule disagree) */
  differ: number;
  /** towers whose starting h_FF is in the wider set but not the narrower one */
  addedTowers: number;
  rows: { budget: number; wideOnly: number; narrowOnly: number }[];
}

/**
 * Exploratory: on fresh seeds, defer to the prior on a wider set of starting h_FF values (wide) and compare it, tower by
 * tower, with deferring on a narrower set (narrow). The rule and prior are fixed on seeds 1-180 at budget 250, as in
 * the 9-block look. Each row counts towers only the wide version solves within the budget, and only the narrow one.
 */
export function selectionDeferLook(cfg: LeagueInstanceConfig, p: PortfolioParams, budgets = DEFER_LOOK_BUDGETS, test: [number, number] = DEFER_LOOK_TEST, wide: number[] = [7, 8], narrow: number[] = [7], threshold: number | undefined = TRY3_THRESHOLD, train: [number, number] = [1, 180], onProgress?: (done: number, total: number) => void): DeferLookReport {
  const total = train[1] - train[0] + 1 + (test[1] - test[0] + 1);
  let done = 0;
  const tick = () => onProgress?.(++done, total);
  const base = fixSelectionRule(cfg, { ...p, budget: 250 }, train, tick);
  const rule: SelectStump = threshold === undefined ? base.rule : { ...base.rule, threshold };
  const ruleOf = (m: MemberMeasure) => (featureFrom(rule.feature, m.h0!) <= rule.threshold ? rule.below : rule.above);
  const pick = (set: number[]) => (m: MemberMeasure) => (set.includes(m.h0!.ff) ? base.priorOf(m) : ruleOf(m));
  const wideOf = pick(wide);
  const narrowOf = pick(narrow);
  const top = Math.max(...budgets);
  const te: MemberMeasure[] = [];
  for (let seed = test[0]; seed <= test[1]; seed++) {
    const m = measureMembers(cfg, seed, { ...p, budget: top });
    if (m) te.push(m);
    tick();
  }
  return {
    cfg,
    rule,
    wide,
    narrow,
    testSeeds: test,
    instances: te.length,
    differ: te.filter((m) => wideOf(m) !== narrowOf(m)).length,
    addedTowers: te.filter((m) => wide.includes(m.h0!.ff) && !narrow.includes(m.h0!.ff)).length,
    rows: budgets.map((b) => {
      const ok = (m: MemberMeasure, x: MemberId) => m.solved[x] && m.total![x] < b;
      return { budget: b, wideOnly: te.filter((m) => ok(m, wideOf(m)) && !ok(m, narrowOf(m))).length, narrowOnly: te.filter((m) => !ok(m, wideOf(m)) && ok(m, narrowOf(m))).length };
    }),
  };
}

export interface ReconsiderRow {
  budget: number;
  /** selection alone: the rule's member runs to the end */
  alone: { mean: number; failed: number };
  /** selection, then the learned controller's usual evaluations and switches (to the prior's best other member first) */
  reconsider: { mean: number; failed: number; switches: number; evaluations: number };
  /** instances only reconsidering solves, and only selection alone solves */
  recOnly: number;
  aloneOnly: number;
  /** paired spend, reconsidering minus alone (a failure counted at the budget) */
  diff: { mean: number; half: number } | null;
  diffBoot: { lo: number; hi: number } | null;
}
export interface ReconsiderReport {
  cfg: LeagueInstanceConfig;
  rule: SelectStump;
  instances: number;
  rows: ReconsiderRow[];
}

/**
 * Does reconsidering during search add anything to choosing once at the start? The rule and prior are fixed as in the
 * pre-registered test; on each fresh instance the learned controller starts with the rule's member (and the prior's
 * best other member as its first alternative) and evaluates and switches as usual, paying for every evaluation and
 * switch. It is compared, instance by instance, with selection alone at each budget.
 */
export function selectionReconsider(cfg: LeagueInstanceConfig, p: PortfolioParams, budgets = REGIME_BUDGETS, train: [number, number] = [1, 180], test: [number, number] = POWERED_TEST, onProgress?: (done: number, total: number) => void): ReconsiderReport {
  const big = regimeLarger(cfg);
  const total = train[1] - train[0] + 1 + (test[1] - test[0] + 1);
  let done = 0;
  const tick = () => onProgress?.(++done, total);
  const fixed = fixSelectionRule(big, { ...p, budget: 250 }, train, tick);
  const top = Math.max(...budgets);
  const te: { m: MemberMeasure; problem: PlanningProblem }[] = [];
  for (let seed = test[0]; seed <= test[1]; seed++) {
    const m = measureMembers(big, seed, { ...p, budget: top });
    if (m) {
      const d = leagueInstance(big, seed);
      te.push({ m, problem: toProblem(d, groundReachable(d)) });
    }
    tick();
  }
  const rows = budgets.map((b) => {
    const alone = te.map(({ m }) => {
      const x = fixed.ruleOf(m);
      const ok = m.solved[x] && m.total![x] < b;
      return { ok, spend: ok ? m.total![x] : b };
    });
    const rec = te.map(({ m, problem }) => {
      const first = fixed.ruleOf(m);
      const second = fixed.ranked(m).find((x) => x !== first)!;
      // no switchAfter: the learned controller's own evaluations (every metaEvery expansions) decide when to switch
      return runPortfolio(problem, "learned", { ...p, budget: b, prior: fixed.prior, priorTable: undefined, switchAfter: undefined, startWith: [first, second] });
    });
    const recSpend = rec.map((r) => (r.solved ? r.total : b));
    const d = recSpend.map((x, i) => x - alone[i].spend);
    const n = Math.max(1, te.length);
    return {
      budget: b,
      alone: { mean: alone.reduce((a, x) => a + x.spend, 0) / n, failed: alone.filter((x) => !x.ok).length },
      reconsider: { mean: recSpend.reduce((a, x) => a + x, 0) / n, failed: rec.filter((r) => !r.solved).length, switches: rec.reduce((a, r) => a + r.switches, 0), evaluations: rec.reduce((a, r) => a + r.evaluations, 0) },
      recOnly: rec.filter((r, i) => r.solved && !alone[i].ok).length,
      aloneOnly: rec.filter((r, i) => !r.solved && alone[i].ok).length,
      diff: meanCI(d),
      diffBoot: bootstrapCI(d),
    };
  });
  return { cfg: big, rule: fixed.rule, instances: te.length, rows };
}


export interface SequentialOperating {
  /** the rates the simulated instances were drawn with */
  rescue: number;
  loss: number;
  n: number;
  sims: number;
  /** share of runs the sequential test stopped for an effect, for none, or ran out undecided, and its mean stopping point */
  effect: number;
  none: number;
  undecided: number;
  meanStop: number;
  /** share of runs where the fixed-n test looked at after every instance ever said p < alpha (rescues ahead) */
  peeking: number;
  /** the fixed-n test run once at n */
  fixed: number;
}

/** Operating characteristics of the sequential test and of peeking, from seeded simulated sequences of n instances. */
export function sequentialOperating(n: number, rescue: number, loss: number, p1: number, sims = 2000, seed = 1, alpha = 0.05, beta = 0.2): SequentialOperating {
  const rng = mulberry32(seed);
  let effect = 0,
    none = 0,
    stop = 0,
    peeking = 0,
    fixed = 0;
  const seq: (1 | -1 | 0)[] = new Array(n);
  for (let k = 0; k < sims; k++) {
    let a = 0,
      b = 0;
    for (let i = 0; i < n; i++) {
      const u = rng();
      seq[i] = u < rescue ? 1 : u < rescue + loss ? -1 : 0;
      if (seq[i] === 1) a++;
      else if (seq[i] === -1) b++;
    }
    const r = sequentialSignTest(seq, p1, alpha, beta);
    if (r.decision === "effect") effect++;
    else if (r.decision === "none") none++;
    stop += r.stoppedAt;
    if (peekingStop(seq, alpha) !== null) peeking++;
    if (a > b && signTestP(a, b) < alpha) fixed++;
  }
  return { rescue, loss, n, sims, effect: effect / sims, none: none / sims, undecided: (sims - effect - none) / sims, meanStop: stop / sims, peeking: peeking / sims, fixed: fixed / sims };
}

export interface SplitStartPoint {
  /** the runner-up's share of effort from the first expansion (0: selection alone); "chosen": picked on the training folds; "prior": the prior's first choice alone */
  share: number | "chosen" | "prior";
  mean: number;
  failed: number;
  /** against the prior's first choice alone */
  selOnly: number;
  priorOnly: number;
  /** chosen row: the share each fold picked */
  shares?: number[];
}

/**
 * Split effort from the start: the member the selection rule picks leads and the prior's best other member gets a
 * fixed share of the effort from the first expansion (no evaluations, one switch cost when it joins). Each share is
 * compared with the prior's first choice alone; the "chosen" row picks the share with the least training spend on
 * each fold, using that fold's rule and prior on its training instances.
 */
export function selectionSplitStart(cfg: LeagueInstanceConfig, seeds: number[], p: PortfolioParams, shares = [0, 0.1, 0.25, 0.5], folds = 5, onProgress?: (done: number, total: number) => void): SplitStartPoint[] {
  const ms: MemberMeasure[] = [];
  const problems = new Map<number, PlanningProblem>();
  seeds.forEach((seed, i) => {
    const m = measureMembers(cfg, seed, p);
    if (m) {
      ms.push(m);
      const d = leagueInstance(cfg, seed);
      problems.set(seed, toProblem(d, groundReachable(d)));
    }
    onProgress?.(i + 1, 2 * seeds.length);
  });
  const spendOf = (r: PortfolioRun) => (r.solved ? r.total : p.budget);
  const cache = new Map<string, PortfolioRun>();
  const run = (m: MemberMeasure, lead: MemberId, alt: MemberId, share: number, prior: Record<MemberId, number>) => {
    const key = `${m.seed}:${lead}:${alt}:${share}`;
    if (!cache.has(key)) cache.set(key, runPortfolio(problems.get(m.seed)!, "learned", { ...p, prior, priorTable: undefined, switchAfter: Infinity, startWith: [lead, alt], fixedSplit: share }));
    return cache.get(key)!;
  };
  const rows: { base: PortfolioRun; byShare: PortfolioRun[]; chosen: PortfolioRun }[] = [];
  const chosenShares: number[] = [];
  let done = seeds.length;
  for (let f = 0; f < folds; f++) {
    const train = ms.filter((m) => seeds.indexOf(m.seed) % folds !== f);
    const test = ms.filter((m) => seeds.indexOf(m.seed) % folds === f);
    const prior = aggregatePrior(train);
    const fs = PRIOR_FEATURES.map((feature) => trainSelectStump(train, feature, p.budget));
    const rule = fs.reduce((b, s) => (s.trainTotal < b.trainTotal ? s : b), fs[0]);
    const pair = (m: MemberMeasure): [MemberId, MemberId] => {
      const lead = featureFrom(rule.feature, m.h0!) <= rule.threshold ? rule.below : rule.above;
      const ranked = [...MEMBERS].sort((a, b) => m.h0![a] * prior[a] - m.h0![b] * prior[b] || MEMBERS.indexOf(a) - MEMBERS.indexOf(b));
      return [lead, ranked.find((x) => x !== lead)!];
    };
    const trainSpend = shares.map((sh) => train.reduce((a, m) => a + spendOf(run(m, ...pair(m), sh, prior)), 0));
    const best = shares[trainSpend.reduce((b, x, i) => (x < trainSpend[b] ? i : b), 0)];
    chosenShares.push(best);
    for (const m of test) {
      rows.push({
        base: runPortfolio(problems.get(m.seed)!, "learned", { ...p, prior, priorTable: undefined, switchAfter: Infinity }),
        byShare: shares.map((sh) => run(m, ...pair(m), sh, prior)),
        chosen: run(m, ...pair(m), best, prior),
      });
      onProgress?.(++done, 2 * seeds.length);
    }
  }
  const summary = (xs: PortfolioRun[]) => ({
    mean: xs.reduce((a, r) => a + spendOf(r), 0) / Math.max(1, xs.length),
    failed: xs.filter((r) => !r.solved).length,
    selOnly: xs.filter((r, i) => r.solved && !rows[i].base.solved).length,
    priorOnly: xs.filter((r, i) => !r.solved && rows[i].base.solved).length,
  });
  return [{ share: "prior" as const, ...summary(rows.map((r) => r.base)) }, ...shares.map((share, k) => ({ share, ...summary(rows.map((r) => r.byShare[k])) })), { share: "chosen" as const, ...summary(rows.map((r) => r.chosen)), shares: chosenShares }];
}

export interface SplitStartCell {
  cfg: LeagueInstanceConfig;
  budget: number;
  /** the prior's first choice alone, for reference */
  priorFailed: number;
  points: SplitStartPoint[];
}
/** Split from the start one size up at both regime budgets, seeds 1–180. */
export function selectionSplitStartCells(cfg: LeagueInstanceConfig, p: PortfolioParams, onProgress?: (done: number, total: number) => void): SplitStartCell[] {
  const big = regimeLarger(cfg);
  const seeds = Array.from({ length: 180 }, (_, i) => i + 1);
  return REGIME_BUDGETS.map((budget, i) => {
    const q = { ...p, budget };
    const points = selectionSplitStart(big, seeds, q, undefined, 5, (d, t) => onProgress?.(i * t + d, REGIME_BUDGETS.length * t));
    // the prior's first choice alone: selection alone with its rescues and losses undone
    const alone = points.find((x) => x.share === 0)!;
    return { cfg: big, budget, priorFailed: alone.failed - alone.priorOnly + alone.selOnly, points };
  });
}

/**
 * Price a failure at k × the budget: each row's mean spend with failures re-priced (its mean already counts a
 * failure at the budget, so k − 1 more budgets are added per failure), and the price at which one row breaks even
 * with another (null when the cheaper row also fails no less often, so no price makes the other one pay).
 */
export function pricedMean(pt: { mean: number; failed: number }, n: number, budget: number, k: number): number {
  return pt.mean + ((k - 1) * budget * pt.failed) / Math.max(1, n);
}
export function breakEvenPrice(safe: { mean: number; failed: number }, cheap: { mean: number; failed: number }, n: number, budget: number): number | null {
  if (cheap.failed <= safe.failed) return null;
  return 1 + ((safe.mean - cheap.mean) * n) / (budget * (cheap.failed - safe.failed));
}
