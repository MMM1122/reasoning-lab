import { mutexLevel } from "./graphplan";
import { MinHeap } from "./heap";
import { hLandmarkOCP } from "./landmarks";
import { hLmCut } from "./lmcut";
import { hPDB, hPDBGrown } from "./pdb";
import { hMAS } from "./mas";
import { work } from "./work";

/**
 * Simplified STRIPS planning: ground actions with preconditions, add and delete lists.
 * Forward state-space search with BFS (shortest plans) or greedy goal-count search.
 */

export interface StripsAction {
  name: string;
  pre: string[];
  add: string[];
  del: string[];
  /** action cost; 1 when absent (unit costs) */
  cost?: number;
}

export const actionCost = (a: StripsAction) => a.cost ?? 1;
export const planCost = (plan: StripsAction[]) => plan.reduce((s, a) => s + actionCost(a), 0);
const costCache = new WeakMap<PlanningProblem, boolean>();
/** true when some action costs other than 1 (then h_max is computed from costs, not from layers) */
export function hasCosts(problem: PlanningProblem): boolean {
  let v = costCache.get(problem);
  if (v === undefined) costCache.set(problem, (v = problem.actions.some((a) => actionCost(a) !== 1)));
  return v;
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

export type PlanStrategy = "bfs" | "ucs" | "greedy" | "regression" | "astar-hmax" | "astar-hlevel" | "greedy-hff" | "astar-hff" | "astar-hlm" | "astar-lmcut" | "astar-pdb" | "astar-pdbg" | "astar-mas";

/**
 * `weight` (w ≥ 1) turns the A* strategies into weighted A*: f = g + w·h. With an admissible h the plan found is
 * at most w times longer than a shortest one; w = 1 is plain A*.
 */
/** Called every PROGRESS_EVERY expansions with the expansions so far, the frontier size and the f (or depth) just expanded. */
export type SearchProgress = (expanded: number, frontier: number, f: number) => void;
export const PROGRESS_EVERY = 50;

export function plan(problem: PlanningProblem, strategy: PlanStrategy = "bfs", maxExpanded = 20000, ffRule: AchieverRule = "first", weight = 1, onProgress?: SearchProgress): PlanResult {
  const ff = ffRule === "ff" ? hFFBest : hFF;
  if (strategy === "regression") return regressionPlan(problem, maxExpanded);
  if (strategy === "ucs") return astarPlan(problem, maxExpanded, () => 0, 1, 1, onProgress);
  if (strategy === "astar-hmax") return astarPlan(problem, maxExpanded, hMax, 1, weight, onProgress);
  if (strategy === "astar-hlevel") return astarPlan(problem, maxExpanded, mutexLevel, 1, weight, onProgress);
  if (strategy === "astar-hff") return astarPlan(problem, maxExpanded, ff, 1, weight, onProgress);
  if (strategy === "astar-hlm") return astarPlan(problem, maxExpanded, hLandmarkOCP, 1, weight, onProgress);
  if (strategy === "astar-pdb") return astarPlan(problem, maxExpanded, hPDB, 1, weight, onProgress);
  if (strategy === "astar-pdbg") return astarPlan(problem, maxExpanded, hPDBGrown, 1, weight, onProgress);
  if (strategy === "astar-mas") return astarPlan(problem, maxExpanded, hMAS, 1, weight, onProgress);
  if (strategy === "astar-lmcut") return astarPlan(problem, maxExpanded, hLmCut, 1, weight, onProgress);
  if (strategy === "greedy-hff") return astarPlan(problem, maxExpanded, ff, 0, 1, onProgress);
  const start = new Set(problem.init);
  const unsatisfied = (s: Set<string>) => problem.goal.filter((g) => !s.has(g)).length;
  // BFS pops in insertion order; greedy pops the fewest unsatisfied goals, ties broken by insertion order.
  type Node = { s: Set<string>; path: StripsAction[]; order: number; h: number };
  let order = 0;
  const frontier = new MinHeap<Node>(strategy === "greedy" ? (a, b) => a.h - b.h || a.order - b.order : (a, b) => a.order - b.order);
  frontier.push({ s: start, path: [], order: order++, h: unsatisfied(start) });
  const seen = new Set([stateKey(start)]);
  let expanded = 0,
    generated = 1,
    maxFrontier = 1;
  const expansionOrder: PlanResult["expansionOrder"] = [];
  while (frontier.size) {
    const node = frontier.pop()!;
    expansionOrder.push({ state: [...node.s].sort(), depth: node.path.length, via: node.path.at(-1)?.name ?? null });
    if (satisfiesGoal(node.s, problem.goal)) return { plan: node.path, expanded, generated, maxFrontier, expansionOrder, truncated: false };
    if (expanded >= maxExpanded) return { plan: null, expanded, generated, maxFrontier, expansionOrder, truncated: true };
    expanded++;
    if (onProgress && expanded % PROGRESS_EVERY === 0) onProgress(expanded, frontier.size, strategy === "greedy" ? node.h : node.path.length);
    for (const a of problem.actions) {
      if (!applicable(node.s, a)) continue;
      const n = apply(node.s, a);
      const k = stateKey(n);
      if (seen.has(k)) continue;
      seen.add(k);
      generated++;
      frontier.push({ s: n, path: [...node.path, a], order: order++, h: strategy === "greedy" ? unsatisfied(n) : 0 });
    }
    maxFrontier = Math.max(maxFrontier, frontier.size);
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

/* ---------------- Relaxed planning graph ---------------- */

export interface RelaxedLevel {
  /** facts first reached at this level */
  newFacts: string[];
  /** actions that first become applicable at this level (they add facts to the next level) */
  newActions: string[];
}

export interface RelaxedGraph {
  levels: RelaxedLevel[];
  /** level at which each fact first appears */
  factLevel: Record<string, number>;
  /** h_max: the level by which every goal fact has appeared (Infinity if some goal is unreachable even ignoring delete lists) */
  hMax: number;
  /** h_add: the additive heuristic (each goal's cheapest relaxed cost, summed; informative but not admissible) */
  hAdd: number;
  goalsReachable: boolean;
}

/**
 * Build the relaxed planning graph from `state` by ignoring delete lists: fact layer 0 is the state,
 * and layer k+1 adds the add-effects of every action whose preconditions are all in layer k.
 * Facts never disappear, so the graph grows monotonically and stops at a fixed point or once all goals appear.
 */
export function relaxedPlanningGraph(problem: PlanningProblem, state: Iterable<string>, stopAtGoals = true): RelaxedGraph {
  const factLevel: Record<string, number> = {};
  const facts = new Set<string>();
  const levels: RelaxedLevel[] = [];
  const first: string[] = [];
  for (const f of state) {
    if (!facts.has(f)) first.push(f);
    facts.add(f);
    factLevel[f] = 0;
  }
  levels.push({ newFacts: first.sort(), newActions: [] });
  const used = new Set<string>();
  const goalsIn = () => problem.goal.every((g) => facts.has(g));
  for (let k = 0; !(stopAtGoals && goalsIn()); k++) {
    const acts = problem.actions.filter((a) => !used.has(a.name) && a.pre.every((p) => facts.has(p)));
    acts.forEach((a) => used.add(a.name));
    levels[k].newActions = acts.map((a) => a.name);
    const added: string[] = [];
    for (const a of acts) for (const f of a.add) if (!facts.has(f) && !added.includes(f)) added.push(f);
    if (!added.length) break;
    for (const f of added) {
      facts.add(f);
      factLevel[f] = k + 1;
    }
    levels.push({ newFacts: added.sort(), newActions: [] });
  }
  const goalsReachable = goalsIn();
  const hMax = goalsReachable ? Math.max(0, ...problem.goal.map((g) => factLevel[g])) : Infinity;
  const start = [...levels[0].newFacts];
  // h_add needs its own fixpoint; compute it only when someone reads it (h_max is called at every A* node).
  return {
    levels,
    factLevel,
    hMax,
    get hAdd() {
      return goalsReachable ? hAdd(problem, start) : Infinity;
    },
    goalsReachable,
  };
}

/** h_add costs of every fact, by a Bellman-Ford style fixpoint over the ground actions. */
export function hAddCosts(problem: PlanningProblem, state: Iterable<string>): Map<string, number> {
  const cost = new Map<string, number>();
  for (const f of state) cost.set(f, 0);
  let changed = true;
  while (changed) {
    changed = false;
    for (const a of problem.actions) {
      let c = actionCost(a);
      for (const p of a.pre) {
        const cp = cost.get(p);
        if (cp === undefined) {
          c = Infinity;
          break;
        }
        c += cp;
      }
      if (!Number.isFinite(c)) continue;
      for (const f of a.add) {
        if (c < (cost.get(f) ?? Infinity)) {
          cost.set(f, c);
          changed = true;
        }
      }
    }
  }
  return cost;
}

export function hAdd(problem: PlanningProblem, state: Iterable<string>): number {
  const cost = hAddCosts(problem, state);
  let h = 0;
  for (const g of problem.goal) {
    const c = cost.get(g);
    if (c === undefined) return Infinity;
    h += c;
  }
  return h;
}

/** h_max with action costs: the cost of a fact is the cheapest action adding it, plus its costliest precondition. */
export function hMaxCosts(problem: PlanningProblem, state: Iterable<string>): Map<string, number> {
  const cost = new Map<string, number>();
  for (const f of state) cost.set(f, 0);
  let changed = true;
  while (changed) {
    changed = false;
    for (const a of problem.actions) {
      let m = 0;
      for (const p of a.pre) {
        const cp = cost.get(p);
        if (cp === undefined) {
          m = Infinity;
          break;
        }
        if (cp > m) m = cp;
      }
      if (!Number.isFinite(m)) continue;
      const c = m + actionCost(a);
      for (const f of a.add)
        if (c < (cost.get(f) ?? Infinity)) {
          cost.set(f, c);
          changed = true;
        }
    }
  }
  return cost;
}

/**
 * h_max. Admissible: the relaxed problem can only be easier than the real one. With unit costs it is the last
 * layer of the relaxed planning graph where a goal first appears; with costs, the cost fixpoint above.
 */
export const hMax = (problem: PlanningProblem, state: Iterable<string>) => {
  if (!hasCosts(problem)) return relaxedPlanningGraph(problem, state).hMax;
  const cost = hMaxCosts(problem, state);
  let h = 0;
  for (const g of problem.goal) {
    const c = cost.get(g);
    if (c === undefined) return Infinity;
    if (c > h) h = c;
  }
  return h;
};

/**
 * The FF heuristic. Build the relaxed planning graph, remembering for each fact the first action (in action
 * order, at the earliest layer) that added it. Then work backwards from the goals: each goal fact that was not
 * true in the state needs its achiever, and the achiever's preconditions become subgoals at their own layers.
 * h_FF is the number of distinct actions chosen. The chosen actions, run in layer order with delete lists
 * ignored, reach the goals: a relaxed plan. h_FF is not admissible: the relaxed plan it extracts need not be
 * the shortest one, and even the shortest relaxed plan only bounds the real cost from below.
 */
export interface RelaxedPlan {
  /** achievers in layer order (an action at layer k needs only facts from layers ≤ k) */
  actions: StripsAction[];
  /** layer of each chosen action */
  layers: number[];
  h: number;
}

/**
 * How achievers are picked during extraction.
 *  - "first": the first action found that added the fact (cheap, but two subgoals may get two actions where one
 *    would do);
 *  - "ff": among the actions that first added the fact, prefer one that also achieves more of the open subgoals
 *    at this layer, then the easiest (smallest sum of its preconditions' levels, FF's difficulty), then the smallest
 *    name (so the ground and lifted versions, which find achievers in different orders, agree); subgoals an already chosen action adds at this layer are crossed off.
 */
export type AchieverRule = "first" | "ff";

export function relaxedPlanFrom(goal: string[], state: Iterable<string>, factLevel: Record<string, number>, achievers: Map<string, StripsAction[]>, rule: AchieverRule = "first"): RelaxedPlan {
  const start = new Set(state);
  if (!goal.every((g) => factLevel[g] !== undefined)) return { actions: [], layers: [], h: Infinity };
  const top = Math.max(0, ...goal.map((g) => factLevel[g]));
  const agenda: Set<string>[] = Array.from({ length: top + 1 }, () => new Set<string>());
  for (const g of goal) if (!start.has(g)) agenda[factLevel[g]].add(g);
  const chosen = new Map<string, { a: StripsAction; layer: number }>();
  const difficulty = (a: StripsAction) => a.pre.reduce((acc, p) => acc + (factLevel[p] ?? 0), 0);
  for (let l = top; l >= 1; l--) {
    const open = new Set(agenda[l]);
    for (const g of [...agenda[l]].sort()) {
      if (rule === "ff" && !open.has(g)) continue;
      const cands = achievers.get(g)!;
      let a = cands[0];
      if (rule === "ff") {
        const serves = (x: StripsAction) => x.add.filter((f) => open.has(f)).length;
        const better = (x: StripsAction) => serves(x) - serves(a) || difficulty(a) - difficulty(x) || (x.name < a.name ? 1 : 0);
        for (const x of cands) if (better(x) > 0) a = x;
        for (const f of a.add) open.delete(f);
      }
      if (chosen.has(a.name)) continue;
      chosen.set(a.name, { a, layer: l - 1 });
      for (const p of a.pre) if (!start.has(p)) agenda[factLevel[p]].add(p);
    }
  }
  const list = [...chosen.values()].sort((x, y) => x.layer - y.layer || x.a.name.localeCompare(y.a.name));
  // h_FF is the cost of the relaxed plan: its length with unit costs
  return { actions: list.map((x) => x.a), layers: list.map((x) => x.layer), h: list.reduce((acc, x) => acc + actionCost(x.a), 0) };
}

export function relaxedPlan(problem: PlanningProblem, state: Iterable<string>, rule: AchieverRule = "first"): RelaxedPlan {
  const facts = new Set(state);
  const factLevel: Record<string, number> = {};
  for (const f of facts) factLevel[f] = 0;
  const achievers = new Map<string, StripsAction[]>();
  const used = new Set<string>();
  const goalsIn = () => problem.goal.every((g) => facts.has(g));
  for (let k = 0; !goalsIn(); k++) {
    work.actionChecks += problem.actions.length;
    const acts = problem.actions.filter((a) => !used.has(a.name) && a.pre.every((p) => facts.has(p)));
    const added: string[] = [];
    for (const a of acts) {
      used.add(a.name);
      for (const f of a.add) {
        if (!facts.has(f) && !achievers.has(f)) {
          achievers.set(f, [a]);
          added.push(f);
        } else if (achievers.has(f) && added.includes(f)) achievers.get(f)!.push(a);
      }
    }
    if (!added.length) break;
    for (const f of added) {
      facts.add(f);
      factLevel[f] = k + 1;
    }
  }
  return relaxedPlanFrom(problem.goal, state, factLevel, achievers, rule);
}

export const hFF = (problem: PlanningProblem, state: Iterable<string>) => relaxedPlan(problem, state).h;
export const hFFBest = (problem: PlanningProblem, state: Iterable<string>) => relaxedPlan(problem, state, "ff").h;

/**
 * A* over world states with f = g + h_max, unit action costs. A state is re-queued whenever a strictly
 * cheaper path to it is found, so the returned plan is optimal for any admissible heuristic.
 * States whose relaxed graph cannot reach the goal are pruned (h = ∞): they are dead ends.
 */
export function astarPlan(problem: PlanningProblem, maxExpanded = 20000, heuristic: (p: PlanningProblem, s: Iterable<string>) => number = hMax, gWeight = 1, hWeight = 1, onProgress?: SearchProgress): PlanResult {
  type Node = { s: Set<string>; path: StripsAction[]; g: number; h: number; order: number };
  const start = new Set(problem.init);
  let order = 0;
  const h0 = heuristic(problem, start);
  // gWeight 1: A* (f = g + h); gWeight 0: greedy best-first on h alone; hWeight w > 1: weighted A* (f = g + w·h).
  const frontier = new MinHeap<Node>((a, b) => gWeight * a.g + hWeight * a.h - (gWeight * b.g + hWeight * b.h) || a.h - b.h || a.order - b.order);
  if (Number.isFinite(h0)) frontier.push({ s: start, path: [], g: 0, h: h0, order: order++ });
  const bestG = new Map<string, number>([[stateKey(start), 0]]);
  let expanded = 0,
    generated = 1,
    maxFrontier = frontier.size;
  const expansionOrder: PlanResult["expansionOrder"] = [];
  while (frontier.size) {
    const node = frontier.pop()!;
    if (node.g > (bestG.get(stateKey(node.s)) ?? Infinity)) continue; // stale entry
    expansionOrder.push({ state: [...node.s].sort(), depth: node.path.length, via: node.path.at(-1)?.name ?? null });
    if (satisfiesGoal(node.s, problem.goal)) return { plan: node.path, expanded, generated, maxFrontier, expansionOrder, truncated: false };
    if (expanded >= maxExpanded) return { plan: null, expanded, generated, maxFrontier, expansionOrder, truncated: true };
    expanded++;
    if (onProgress && expanded % PROGRESS_EVERY === 0) onProgress(expanded, frontier.size, gWeight * node.g + hWeight * node.h);
    for (const a of problem.actions) {
      if (!applicable(node.s, a)) continue;
      const n = apply(node.s, a);
      const k = stateKey(n);
      const g = node.g + actionCost(a);
      if (g >= (bestG.get(k) ?? Infinity)) continue;
      const h = heuristic(problem, n);
      bestG.set(k, g);
      if (!Number.isFinite(h)) continue;
      generated++;
      frontier.push({ s: n, path: [...node.path, a], g, h, order: order++ });
    }
    maxFrontier = Math.max(maxFrontier, frontier.size);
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
