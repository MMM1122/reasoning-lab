/**
 * Simplified STRIPS planning: ground actions with preconditions, add and delete lists.
 * Forward state-space search with BFS (shortest plans) or greedy goal-count search.
 */

export interface StripsAction {
  name: string;
  pre: string[];
  add: string[];
  del: string[];
}

export interface PlanningProblem {
  name: string;
  init: string[];
  goal: string[];
  actions: StripsAction[];
}

export const stateKey = (s: Iterable<string>) => [...s].sort().join("|");
export const applicable = (s: Set<string>, a: StripsAction) => a.pre.every((p) => s.has(p));
export function apply(s: Set<string>, a: StripsAction): Set<string> {
  const n = new Set(s);
  for (const d of a.del) n.delete(d);
  for (const x of a.add) n.add(x);
  return n;
}
export const satisfiesGoal = (s: Set<string>, goal: string[]) => goal.every((g) => s.has(g));

export interface PlanResult {
  plan: StripsAction[] | null;
  expanded: number;
  generated: number;
  maxFrontier: number;
  /** order in which states were expanded (for visualization) */
  expansionOrder: { state: string[]; depth: number; via: string | null }[];
  truncated: boolean;
}

export type PlanStrategy = "bfs" | "greedy" | "regression";

export function plan(problem: PlanningProblem, strategy: PlanStrategy = "bfs", maxExpanded = 20000): PlanResult {
  if (strategy === "regression") return regressionPlan(problem, maxExpanded);
  const start = new Set(problem.init);
  type Node = { s: Set<string>; path: StripsAction[]; order: number };
  let order = 0;
  const frontier: Node[] = [{ s: start, path: [], order: order++ }];
  const seen = new Set([stateKey(start)]);
  let expanded = 0,
    generated = 1,
    maxFrontier = 1;
  const expansionOrder: PlanResult["expansionOrder"] = [];
  const unsatisfied = (s: Set<string>) => problem.goal.filter((g) => !s.has(g)).length;
  while (frontier.length) {
    let idx = 0;
    if (strategy === "greedy") for (let i = 1; i < frontier.length; i++) if (unsatisfied(frontier[i].s) < unsatisfied(frontier[idx].s)) idx = i;
    const node = frontier.splice(idx, 1)[0];
    expansionOrder.push({ state: [...node.s].sort(), depth: node.path.length, via: node.path.at(-1)?.name ?? null });
    if (satisfiesGoal(node.s, problem.goal)) return { plan: node.path, expanded, generated, maxFrontier, expansionOrder, truncated: false };
    if (expanded >= maxExpanded) return { plan: null, expanded, generated, maxFrontier, expansionOrder, truncated: true };
    expanded++;
    for (const a of problem.actions) {
      if (!applicable(node.s, a)) continue;
      const n = apply(node.s, a);
      const k = stateKey(n);
      if (seen.has(k)) continue;
      seen.add(k);
      generated++;
      frontier.push({ s: n, path: [...node.path, a], order: order++ });
    }
    maxFrontier = Math.max(maxFrontier, frontier.length);
  }
  return { plan: null, expanded, generated, maxFrontier, expansionOrder, truncated: false };
}

/**
 * Regression (backward) planning with BFS over subgoals.
 * An action a is relevant to subgoal G if it achieves part of G (add(a) ∩ G ≠ ∅) and destroys none of it
 * (del(a) ∩ G = ∅). The regressed subgoal is (G − add(a)) ∪ pre(a). Search stops when G ⊆ init.
 * In expansionOrder, `state` holds the subgoal (the atoms that must still be achieved).
 */
export function regressionPlan(problem: PlanningProblem, maxExpanded = 20000): PlanResult {
  const init = new Set(problem.init);
  type Node = { g: Set<string>; path: StripsAction[] };
  const frontier: Node[] = [{ g: new Set(problem.goal), path: [] }];
  const seen = new Set([stateKey(problem.goal)]);
  let expanded = 0,
    generated = 1,
    maxFrontier = 1;
  const expansionOrder: PlanResult["expansionOrder"] = [];
  while (frontier.length) {
    const node = frontier.shift()!;
    expansionOrder.push({ state: [...node.g].sort(), depth: node.path.length, via: node.path[0]?.name ?? null });
    if ([...node.g].every((x) => init.has(x))) return { plan: node.path, expanded, generated, maxFrontier, expansionOrder, truncated: false };
    if (expanded >= maxExpanded) return { plan: null, expanded, generated, maxFrontier, expansionOrder, truncated: true };
    expanded++;
    for (const a of problem.actions) {
      if (!a.add.some((x) => node.g.has(x)) || a.del.some((x) => node.g.has(x))) continue;
      const g = new Set([...node.g].filter((x) => !a.add.includes(x)));
      for (const p of a.pre) g.add(p);
      const k = stateKey(g);
      if (seen.has(k)) continue;
      seen.add(k);
      generated++;
      frontier.push({ g, path: [a, ...node.path] });
    }
    maxFrontier = Math.max(maxFrontier, frontier.length);
  }
  return { plan: null, expanded, generated, maxFrontier, expansionOrder, truncated: false };
}

/** Replay a plan and return each intermediate state. Throws if an action is not applicable. */
export function simulatePlan(init: string[], actions: StripsAction[]): string[][] {
  let s = new Set(init);
  const states = [[...s].sort()];
  for (const a of actions) {
    if (!applicable(s, a)) throw new Error(`Action ${a.name} is not applicable`);
    s = apply(s, a);
    states.push([...s].sort());
  }
  return states;
}

/* ---------------- Domains ---------------- */

/** Blocks world with move(b, from, to) actions. Locations: other blocks or "Table". */
export function blocksWorld(blocks: string[], init: string[], goal: string[]): PlanningProblem {
  const actions: StripsAction[] = [];
  const places = [...blocks, "Table"];
  for (const b of blocks)
    for (const x of places)
      for (const y of places) {
        if (b === x || b === y || x === y) continue;
        const pre = [`On(${b},${x})`, `Clear(${b})`];
        if (y !== "Table") pre.push(`Clear(${y})`);
        const add = [`On(${b},${y})`];
        if (x !== "Table") add.push(`Clear(${x})`);
        const del = [`On(${b},${x})`];
        if (y !== "Table") del.push(`Clear(${y})`);
        actions.push({ name: `Move(${b}, ${x}, ${y})`, pre, add, del });
      }
  return { name: "Blocks World", init, goal, actions };
}

/** Derive Clear(·) facts for a stack description like { A: "Table", B: "A" }. */
export function blocksState(on: Record<string, string>): string[] {
  const blocks = Object.keys(on);
  const covered = new Set(Object.values(on));
  return [...blocks.map((b) => `On(${b},${on[b]})`), ...blocks.filter((b) => !covered.has(b)).map((b) => `Clear(${b})`)];
}

export function sussmanAnomaly(): PlanningProblem {
  return blocksWorld(["A", "B", "C"], blocksState({ A: "Table", B: "Table", C: "A" }), ["On(A,B)", "On(B,C)"]);
}

export function robotNavigation(): PlanningProblem {
  const rooms = ["Hall", "Lab", "Office", "Library", "Kitchen"];
  const links: [string, string][] = [
    ["Hall", "Lab"],
    ["Hall", "Office"],
    ["Office", "Library"],
    ["Lab", "Kitchen"],
    ["Kitchen", "Library"],
  ];
  const actions: StripsAction[] = [];
  for (const [a, b] of links)
    for (const [x, y] of [
      [a, b],
      [b, a],
    ])
      actions.push({ name: `Go(${x}→${y})`, pre: [`At(${x})`], add: [`At(${y})`], del: [`At(${x})`] });
  return { name: "Robot Navigation", init: ["At(Hall)"], goal: ["At(Library)"], actions };
}

export function keyAndDoor(): PlanningProblem {
  return {
    name: "Key and Door",
    init: ["At(Start)", "KeyAt(Shelf)"],
    goal: ["At(Treasure)"],
    actions: [
      { name: "Go(Start→Shelf)", pre: ["At(Start)"], add: ["At(Shelf)"], del: ["At(Start)"] },
      { name: "Go(Shelf→Start)", pre: ["At(Shelf)"], add: ["At(Start)"], del: ["At(Shelf)"] },
      { name: "Go(Start→Door)", pre: ["At(Start)"], add: ["At(Door)"], del: ["At(Start)"] },
      { name: "Go(Door→Start)", pre: ["At(Door)"], add: ["At(Start)"], del: ["At(Door)"] },
      { name: "PickUpKey", pre: ["At(Shelf)", "KeyAt(Shelf)"], add: ["HasKey"], del: ["KeyAt(Shelf)"] },
      { name: "Unlock", pre: ["At(Door)", "HasKey"], add: ["DoorOpen"], del: [] },
      { name: "Go(Door→Treasure)", pre: ["At(Door)", "DoorOpen"], add: ["At(Treasure)"], del: ["At(Door)"] },
      // dead-end trap: irreversible
      { name: "DropKeyInWell", pre: ["At(Start)", "HasKey"], add: ["KeyLost"], del: ["HasKey"] },
    ],
  };
}

export function packageDelivery(): PlanningProblem {
  const locs = ["Depot", "A", "B"];
  const pkgs = ["P1", "P2"];
  const actions: StripsAction[] = [];
  for (const x of locs)
    for (const y of locs) if (x !== y) actions.push({ name: `Drive(${x}→${y})`, pre: [`Truck(${x})`], add: [`Truck(${y})`], del: [`Truck(${x})`] });
  for (const p of pkgs)
    for (const l of locs) {
      actions.push({ name: `Load(${p}@${l})`, pre: [`Truck(${l})`, `Pkg(${p},${l})`], add: [`InTruck(${p})`], del: [`Pkg(${p},${l})`] });
      actions.push({ name: `Unload(${p}@${l})`, pre: [`Truck(${l})`, `InTruck(${p})`], add: [`Pkg(${p},${l})`], del: [`InTruck(${p})`] });
    }
  return { name: "Package Delivery", init: ["Truck(Depot)", "Pkg(P1,Depot)", "Pkg(P2,A)"], goal: ["Pkg(P1,B)", "Pkg(P2,B)"], actions };
}
