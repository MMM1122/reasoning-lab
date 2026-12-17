import { actionCost, type PlanningProblem } from "./planning";
import { work } from "./work";

/**
 * LM-cut (Helmert & Domshlak, 2009), for nonnegative action costs (unit costs unless an action says otherwise).
 *
 * Repeat until h_max of the goal is 0:
 *  1. compute h_max with the current (reduced) action costs;
 *  2. give every action one "supporter": its precondition with the largest h_max (an artificial fact ⊤ for an
 *     action with no preconditions), and draw the justification graph, with an edge supporter → effect per action;
 *  3. the goal zone is every fact from which the goal is reachable through zero-cost actions; the cut is every
 *     action whose supporter can be reached from the state without entering the goal zone and which adds a fact
 *     inside it. Every plan must use one of these actions, so the cut is a disjunctive action landmark;
 *  4. add the cheapest remaining cost in the cut to h, and subtract it from every action of the cut.
 * Because costs are subtracted, no action pays twice across cuts: the sum is admissible, and h_max ≤ LM-cut ≤ h⁺.
 */
export interface LmCutResult {
  h: number;
  /** each cut (action names) with the cost it contributed */
  cuts: { actions: string[]; cost: number }[];
}

const TOP = "⊤";
const GOAL = "⊥goal";

export function lmCut(problem: PlanningProblem, state: Iterable<string>, maxRounds = 1000): LmCutResult {
  const start = new Set(state);
  // the goal becomes one artificial action END: pre = goals, add = GOAL, cost 0
  type Act = { name: string; pre: string[]; add: string[]; cost: number };
  const acts: Act[] = problem.actions.map((a) => ({ name: a.name, pre: a.pre.length ? a.pre : [TOP], add: a.add, cost: actionCost(a) }));
  acts.push({ name: "END", pre: problem.goal.length ? problem.goal : [TOP], add: [GOAL], cost: 0 });
  const cuts: LmCutResult["cuts"] = [];
  let h = 0;
  for (let round = 0; round < maxRounds; round++) {
    // 1. h_max with current costs (generalised Bellman-Ford)
    const hm = new Map<string, number>([[TOP, 0]]);
    for (const f of start) hm.set(f, 0);
    let changed = true;
    while (changed) {
      changed = false;
      work.actionChecks += acts.length;
      for (const a of acts) {
        let m = 0;
        for (const p of a.pre) {
          const v = hm.get(p);
          if (v === undefined) {
            m = Infinity;
            break;
          }
          if (v > m) m = v;
        }
        if (!Number.isFinite(m)) continue;
        const c = m + a.cost;
        for (const f of a.add)
          if (c < (hm.get(f) ?? Infinity)) {
            hm.set(f, c);
            changed = true;
          }
      }
    }
    const hg = hm.get(GOAL);
    if (hg === undefined) return { h: Infinity, cuts };
    if (hg === 0) return { h, cuts };
    // 2. supporters (largest h_max precondition, ties by name) of the reachable actions
    const reach = acts.filter((a) => a.pre.every((p) => hm.has(p)));
    const supporter = new Map<Act, string>();
    for (const a of reach) supporter.set(a, a.pre.reduce((best, p) => (hm.get(p)! > hm.get(best)! || (hm.get(p) === hm.get(best) && p < best) ? p : best)));
    // 3a. goal zone: backwards from GOAL along zero-cost edges supporter → effect
    const zone = new Set([GOAL]);
    let grew = true;
    while (grew) {
      grew = false;
      work.actionChecks += reach.length;
      for (const a of reach) {
        if (a.cost !== 0) continue;
        const s = supporter.get(a)!;
        if (!zone.has(s) && a.add.some((f) => zone.has(f))) {
          zone.add(s);
          grew = true;
        }
      }
    }
    // 3b. facts reachable from the state (and ⊤) without entering the goal zone
    const before = new Set<string>([TOP, ...start].filter((f) => !zone.has(f)));
    grew = true;
    while (grew) {
      grew = false;
      work.actionChecks += reach.length;
      for (const a of reach) {
        if (!before.has(supporter.get(a)!)) continue;
        for (const f of a.add)
          if (!zone.has(f) && !before.has(f)) {
            before.add(f);
            grew = true;
          }
      }
    }
    const cut = reach.filter((a) => before.has(supporter.get(a)!) && a.add.some((f) => zone.has(f)));
    // 4. the cheapest action of the cut pays for it
    const m = Math.min(...cut.map((a) => a.cost));
    if (!cut.length || !Number.isFinite(m) || m <= 0) return { h, cuts }; // cannot happen with positive costs; guard anyway
    for (const a of cut) a.cost -= m;
    h += m;
    cuts.push({ actions: cut.map((a) => a.name).sort(), cost: m });
  }
  return { h, cuts };
}

export const hLmCut = (problem: PlanningProblem, state: Iterable<string>) => lmCut(problem, state).h;
