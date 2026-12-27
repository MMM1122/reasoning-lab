/**
 * Decisions under ignorance: choosing an action when the states have no probabilities.
 *
 * maximin (the best worst case), maximax (the best best case), the Hurwicz criterion
 * α·max + (1 − α)·min with optimism weight α, minimax regret (Savage: the smallest worst shortfall
 * from the best action in each state) and the Laplace rule (treat the states as equally likely).
 */

export interface IgnoranceProblem {
  actions: string[];
  states: string[];
  outcomes: number[][];
}

export type IgnoranceRule = "maximin" | "maximax" | "hurwicz" | "regret" | "laplace";
export const IGNORANCE_RULES: IgnoranceRule[] = ["maximin", "maximax", "hurwicz", "regret", "laplace"];

const EPS = 1e-9;

/** regret[a][s] = best outcome in state s minus the outcome of a in s */
export function regretTable(p: IgnoranceProblem): number[][] {
  const best = p.states.map((_, s) => Math.max(...p.outcomes.map((row) => row[s])));
  return p.outcomes.map((row) => row.map((x, s) => best[s] - x));
}

/** The score each rule gives each action; larger is better (regret is negated). */
export function ruleScores(p: IgnoranceProblem, rule: IgnoranceRule, alpha = 0.5): number[] {
  const rows = p.outcomes;
  switch (rule) {
    case "maximin":
      return rows.map((r) => Math.min(...r));
    case "maximax":
      return rows.map((r) => Math.max(...r));
    case "hurwicz":
      return rows.map((r) => alpha * Math.max(...r) + (1 - alpha) * Math.min(...r));
    case "regret":
      return regretTable(p).map((r) => -Math.max(...r));
    case "laplace":
      return rows.map((r) => r.reduce((a, b) => a + b, 0) / r.length);
  }
}

/** The actions with the best score under a rule (more than one when tied). */
export function ruleChoice(p: IgnoranceProblem, rule: IgnoranceRule, alpha = 0.5): number[] {
  const sc = ruleScores(p, rule, alpha);
  const top = Math.max(...sc);
  return sc.flatMap((v, i) => (v >= top - EPS ? [i] : []));
}

export interface HurwiczSegment {
  from: number;
  to: number;
  /** the best action on this stretch of α */
  action: number;
}

/**
 * Which action the Hurwicz criterion picks as α runs from 0 to 1. Each action's score is a line in α,
 * min + α·(max − min), so the best action changes only where the upper envelope of the lines bends.
 * At a tie the action with the steeper line is taken, since it is better just to the right.
 */
export function hurwiczSegments(p: IgnoranceProblem): HurwiczSegment[] {
  const lines = p.outcomes.map((r) => ({ b: Math.min(...r), s: Math.max(...r) - Math.min(...r) }));
  const better = (i: number, j: number, a: number) => {
    const vi = lines[i].b + lines[i].s * a,
      vj = lines[j].b + lines[j].s * a;
    if (Math.abs(vi - vj) > EPS) return vi > vj;
    if (Math.abs(lines[i].s - lines[j].s) > EPS) return lines[i].s > lines[j].s;
    return i < j;
  };
  let cur = 0;
  for (let i = 1; i < lines.length; i++) if (better(i, cur, 0)) cur = i;
  const segs: HurwiczSegment[] = [];
  let at = 0;
  for (;;) {
    let next = Infinity,
      who = -1;
    for (let j = 0; j < lines.length; j++) {
      if (lines[j].s <= lines[cur].s + EPS) continue;
      const x = (lines[cur].b - lines[j].b) / (lines[j].s - lines[cur].s);
      if (x > at + EPS && x < 1 - EPS && (x < next - EPS || (Math.abs(x - next) <= EPS && lines[j].s > lines[who].s))) {
        next = x;
        who = j;
      }
    }
    if (who < 0) {
      segs.push({ from: at, to: 1, action: cur });
      return segs;
    }
    segs.push({ from: at, to: next, action: cur });
    at = next;
    cur = who;
  }
}

export function hurwiczCurve(p: IgnoranceProblem, points = 21): { alpha: number; [action: string]: number }[] {
  return Array.from({ length: points }, (_, k) => {
    const alpha = k / (points - 1);
    const sc = ruleScores(p, "hurwicz", alpha);
    return { alpha, ...Object.fromEntries(p.actions.map((a, i) => [a, sc[i]])) };
  });
}

/* ---------------- Problems ---------------- */

export const IGNORANCE_PROBLEMS: Record<string, IgnoranceProblem> = {
  investment: {
    actions: ["Stocks", "Bonds", "Savings"],
    states: ["Boom", "Stable", "Recession"],
    outcomes: [
      [120, 30, -80],
      [40, 25, 10],
      [10, 10, 10],
    ],
  },
  research: {
    actions: ["Ambitious project", "Incremental project"],
    states: ["Breakthrough", "Partial result", "Nothing works"],
    outcomes: [
      [100, 30, -20],
      [30, 25, 10],
    ],
  },
  information: {
    actions: ["Launch now", "Cancel"],
    states: ["Market likes it", "Market rejects it"],
    outcomes: [
      [60, -40],
      [0, 0],
    ],
  },
  medical: {
    actions: ["Treat", "Don't treat"],
    states: ["Disease", "Healthy"],
    outcomes: [
      [80, -10],
      [-100, 0],
    ],
  },
  twoPlans: {
    actions: ["Plan A", "Plan B"],
    states: ["Wet", "Dry"],
    outcomes: [
      [8, 0],
      [2, 4],
    ],
  },
  threePlans: {
    actions: ["Plan A", "Plan B", "Plan C"],
    states: ["Wet", "Dry"],
    outcomes: [
      [8, 0],
      [2, 4],
      [0, 10],
    ],
  },
};
export const IGNORANCE_KEYS = Object.keys(IGNORANCE_PROBLEMS);

export interface IgnoranceRow {
  key: string;
  /** chosen action indices per rule (Hurwicz at α = 0.5) */
  choice: Record<IgnoranceRule, number[]>;
  /** α values where the Hurwicz choice changes */
  switches: number[];
}

export function ignoranceTable(): IgnoranceRow[] {
  return IGNORANCE_KEYS.map((key) => {
    const p = IGNORANCE_PROBLEMS[key];
    return {
      key,
      choice: Object.fromEntries(IGNORANCE_RULES.map((r) => [r, ruleChoice(p, r)])) as Record<IgnoranceRule, number[]>,
      switches: hurwiczSegments(p)
        .slice(1)
        .map((s) => s.from),
    };
  });
}
