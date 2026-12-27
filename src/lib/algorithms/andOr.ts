/**
 * AND-OR search for problems whose actions can have several outcomes (nondeterministic, no probabilities). A solution
 * is a conditional plan: at an OR node the agent chooses one action; at an AND node every possible outcome must be
 * handled. Depth-first AND-OR search fails a branch that revisits a state on its own path, so it returns an acyclic
 * plan whenever one exists. Some problems have none; a strong cyclic policy ("try again") can still be guaranteed to
 * reach the goal if every outcome keeps happening eventually, which is computed separately by a fixpoint.
 */

export interface NdProblem {
  start: string;
  goals: string[];
  /** actions in the order they are tried, per state */
  actions: Record<string, { name: string; outcomes: string[] }[]>;
  /** every state mentioned */
  states: string[];
}

export type Plan = { kind: "goal" } | { kind: "act"; action: string; branches: { state: string; plan: Plan }[] };

export type AoEvent =
  | { kind: "or"; state: string; depth: number }
  | { kind: "goal"; state: string; depth: number }
  | { kind: "loop"; state: string; depth: number }
  | { kind: "try"; state: string; action: string; outcomes: string[]; depth: number }
  | { kind: "fail"; state: string; depth: number }
  | { kind: "ok"; state: string; action: string; depth: number };

export interface AoResult {
  plan: Plan | null;
  events: AoEvent[];
  /** OR nodes visited */
  orNodes: number;
}

/** Depth-first AND-OR search, actions in listed order, outcomes in listed order. */
export function andOrSearch(p: NdProblem, maxEvents = 20000): AoResult {
  const events: AoEvent[] = [];
  let orNodes = 0;
  const goals = new Set(p.goals);
  const orSearch = (s: string, path: string[]): Plan | null => {
    orNodes++;
    const depth = path.length;
    if (events.length < maxEvents) events.push({ kind: "or", state: s, depth });
    if (goals.has(s)) {
      if (events.length < maxEvents) events.push({ kind: "goal", state: s, depth });
      return { kind: "goal" };
    }
    if (path.includes(s)) {
      if (events.length < maxEvents) events.push({ kind: "loop", state: s, depth });
      return null;
    }
    for (const a of p.actions[s] ?? []) {
      if (events.length < maxEvents) events.push({ kind: "try", state: s, action: a.name, outcomes: a.outcomes, depth });
      const branches: { state: string; plan: Plan }[] = [];
      let ok = true;
      for (const o of a.outcomes) {
        const sub = orSearch(o, [...path, s]);
        if (!sub) {
          ok = false;
          break;
        }
        branches.push({ state: o, plan: sub });
      }
      if (ok) {
        if (events.length < maxEvents) events.push({ kind: "ok", state: s, action: a.name, depth });
        return { kind: "act", action: a.name, branches };
      }
    }
    if (events.length < maxEvents) events.push({ kind: "fail", state: s, depth });
    return null;
  };
  const plan = orSearch(p.start, []);
  return { plan, events, orNodes };
}

/** Number of action nodes, goal leaves and the worst-case number of actions of a plan tree. */
export function planStats(plan: Plan): { actions: number; leaves: number; worst: number } {
  if (plan.kind === "goal") return { actions: 0, leaves: 1, worst: 0 };
  let actions = 1;
  let leaves = 0;
  let worst = 0;
  for (const b of plan.branches) {
    const s = planStats(b.plan);
    actions += s.actions;
    leaves += s.leaves;
    worst = Math.max(worst, s.worst);
  }
  return { actions, leaves, worst: worst + 1 };
}

/** The fewest actions to a goal if every outcome went the agent's way (outcomes treated as choices), or null. */
export function optimisticLength(p: NdProblem): number | null {
  const goals = new Set(p.goals);
  const dist = new Map([[p.start, 0]]);
  const queue = [p.start];
  while (queue.length) {
    const s = queue.shift()!;
    if (goals.has(s)) return dist.get(s)!;
    for (const a of p.actions[s] ?? [])
      for (const o of a.outcomes)
        if (!dist.has(o)) {
          dist.set(o, dist.get(s)! + 1);
          queue.push(o);
        }
  }
  return null;
}

/**
 * The best worst case: states from which some acyclic plan reaches a goal within k actions, computed backwards
 * (a state joins at level k + 1 when one of its actions has every outcome already at level ≤ k). Returns the level of
 * every solvable state (goals 0) and, for each, the first listed action achieving it.
 */
export function strongLevels(p: NdProblem): Map<string, { level: number; action: string | null }> {
  const lv = new Map<string, { level: number; action: string | null }>(p.goals.map((g) => [g, { level: 0, action: null }]));
  for (let k = 1; k <= p.states.length; k++) {
    const add: [string, string][] = [];
    for (const s of p.states) {
      if (lv.has(s)) continue;
      const a = (p.actions[s] ?? []).find((x) => x.outcomes.every((o) => lv.has(o)));
      if (a) add.push([s, a.name]);
    }
    if (!add.length) break;
    for (const [s, a] of add) lv.set(s, { level: k, action: a });
  }
  return lv;
}

/**
 * Strong cyclic policy by fixpoint: keep state-action pairs whose outcomes all stay inside the kept states or goals,
 * then keep only states from which a goal is reachable through kept pairs for some outcomes; repeat until stable.
 * The policy picks, in each kept state, the first listed kept action with an outcome closer to a goal. Returns null
 * when the start is not covered.
 */
export function strongCyclic(p: NdProblem): { policy: Map<string, string>; distance: Map<string, number> } | null {
  const goals = new Set(p.goals);
  let pairs = p.states.filter((s) => !goals.has(s)).flatMap((s) => (p.actions[s] ?? []).map((a) => ({ s, a })));
  for (;;) {
    const before = pairs.length;
    // closure: every outcome must be a goal or a state that still has a pair
    for (;;) {
      const inside = new Set(pairs.map((x) => x.s));
      const next = pairs.filter((x) => x.a.outcomes.every((o) => goals.has(o) || inside.has(o)));
      if (next.length === pairs.length) break;
      pairs = next;
    }
    // weak reachability of a goal through the kept pairs
    const dist = new Map<string, number>([...goals].map((g) => [g, 0]));
    for (let k = 1; ; k++) {
      const add = [...new Set(pairs.filter((x) => !dist.has(x.s) && x.a.outcomes.some((o) => dist.has(o) && dist.get(o)! < k)).map((x) => x.s))];
      if (!add.length) break;
      for (const s of add) dist.set(s, k);
    }
    pairs = pairs.filter((x) => dist.has(x.s));
    if (pairs.length === before) {
      if (!goals.has(p.start) && !dist.has(p.start)) return null;
      const policy = new Map<string, string>();
      for (const x of pairs) if (!policy.has(x.s) && x.a.outcomes.some((o) => dist.get(o)! < dist.get(x.s)!)) policy.set(x.s, x.a.name);
      return { policy, distance: dist };
    }
  }
}

/** States reachable from the start when following a policy (every outcome). */
export function policyReach(p: NdProblem, policy: Map<string, string>): string[] {
  const seen = [p.start];
  for (let i = 0; i < seen.length; i++) {
    const a = (p.actions[seen[i]] ?? []).find((x) => x.name === policy.get(seen[i]));
    for (const o of a?.outcomes ?? []) if (!seen.includes(o)) seen.push(o);
  }
  return seen;
}

/**
 * Parse "start S", "goal G [H …]" and lines "state action -> outcome outcome …". Names are letters, digits, "_" or "-".
 */
export function parseNd(text: string): NdProblem | { error: string; line: number } {
  let start: string | null = null;
  let goals: string[] | null = null;
  const actions: Record<string, { name: string; outcomes: string[] }[]> = {};
  const states: string[] = [];
  const note = (s: string) => {
    if (!states.includes(s)) states.push(s);
  };
  const word = /^[A-Za-z0-9_-]+$/;
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const tok = lines[i].trim().split(/\s+/).filter(Boolean);
    if (!tok.length) continue;
    if (tok[0] === "start") {
      if (tok.length !== 2 || !word.test(tok[1])) return { error: "start", line: i + 1 };
      start = tok[1];
      note(start);
      continue;
    }
    if (tok[0] === "goal") {
      if (tok.length < 2 || !tok.slice(1).every((x) => word.test(x))) return { error: "goal", line: i + 1 };
      goals = tok.slice(1);
      goals.forEach(note);
      continue;
    }
    if (tok.length < 4 || tok[2] !== "->" || ![tok[0], tok[1], ...tok.slice(3)].every((x) => word.test(x))) return { error: "action", line: i + 1 };
    const outcomes = [...new Set(tok.slice(3))];
    note(tok[0]);
    outcomes.forEach(note);
    (actions[tok[0]] ??= []).push({ name: tok[1], outcomes });
  }
  if (start === null) return { error: "nostart", line: 0 };
  if (goals === null) return { error: "nogoal", line: 0 };
  if (states.length > 24) return { error: "many", line: 0 };
  return { start, goals, actions, states };
}

export const ND_PRESETS: { key: string; en: string; zh: string; text: string }[] = [
  {
    key: "corridor",
    en: "slippery corridor",
    zh: "湿滑的走廊",
    text: "start c1\ngoal c5\nc1 leap -> c3 c2\nc1 step -> c2\nc2 leap -> c4 c3\nc2 step -> c3\nc3 leap -> c5 c4\nc3 step -> c4\nc4 step -> c5",
  },
  {
    key: "door",
    en: "sticky door",
    zh: "卡住的门",
    text: "start shut\ngoal through\nshut kick -> open broken\nshut push -> open shut\nopen walk -> through",
  },
  {
    key: "bridge",
    en: "wobbly bridge",
    zh: "摇晃的桥",
    text: "start bank\ngoal far\nbank cross -> far river\nriver swim -> bank\nbank detour -> hill\nhill climb -> pass\npass descend -> far",
  },
  {
    key: "trap",
    en: "shortcut with a trap",
    zh: "带陷阱的捷径",
    text: "start home\ngoal shop\nhome shortcut -> shop pit\nhome road -> corner\ncorner road -> shop",
  },
];
