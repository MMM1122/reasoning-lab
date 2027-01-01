import { applicable, apply, astarPlan, hMax, keyAndDoor, packageDelivery, relaxedPlanFrom, satisfiesGoal, stateKey, sussmanAnomaly, type PlanningProblem, type StripsAction } from "./planning";
import { groundReachable, gripperDomain, roadDeliveryDomain, toProblem, type Domain } from "./schemas";
import { randomBlocks, randomGripper, randomRoad } from "./instances";

/**
 * Enforced hill-climbing (Hoffmann & Nebel, JAIR 2001, the FF planner).
 *
 * h_FF(s): build the relaxed planning graph from s (delete lists ignored) and extract a relaxed plan backwards
 * from the goals; h is its length. G_1(s) is the set of subgoals the extraction placed at fact layer 1: goals that
 * first appear there, and preconditions at layer 1 of the chosen achievers. An action applicable in s is
 * helpful when it adds a fact of G_1(s): it starts the relaxed plan.
 *
 * From the current state s, enforced hill-climbing runs a breadth-first search for any state s' with
 * h(s') < h(s), and commits to the path found. With helpful-action pruning, each state in that search only
 * generates successors through its own helpful actions. States with h = ∞ (goals unreachable even relaxed) are
 * dead ends and are dropped. If the breadth-first search runs out of states, it is stuck: it then restarts from
 * the initial state with greedy best-first search on h_FF over all actions, which is complete on finite state
 * spaces.
 */

export interface RelaxedInfo {
  h: number;
  /** the relaxed plan's actions, in layer order */
  plan: StripsAction[];
  /** subgoals at fact layer 1 */
  g1: string[];
  /** actions applicable in the state that add a fact of g1 */
  helpful: StripsAction[];
}

export function relaxedInfo(problem: PlanningProblem, state: Set<string>): RelaxedInfo {
  const facts = new Set(state);
  const factLevel: Record<string, number> = {};
  for (const f of facts) factLevel[f] = 0;
  const achievers = new Map<string, StripsAction[]>();
  const used = new Set<string>();
  for (let k = 0; !problem.goal.every((g) => facts.has(g)); k++) {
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
  const rp = relaxedPlanFrom(problem.goal, state, factLevel, achievers, "ff");
  if (rp.h === Infinity) return { h: Infinity, plan: [], g1: [], helpful: [] };
  const g1 = new Set<string>();
  for (const g of problem.goal) if (factLevel[g] === 1) g1.add(g);
  for (const a of rp.actions) for (const p of a.pre) if (factLevel[p] === 1) g1.add(p);
  const helpful = problem.actions.filter((a) => applicable(state, a) && a.add.some((f) => g1.has(f)));
  return { h: rp.h, plan: rp.actions, g1: [...g1].sort(), helpful };
}

/** One breadth-first search from a state on a plateau (or one step down a slope). */
export interface EhcEpisode {
  /** the state the search started from (sorted facts) */
  state: string[];
  /** h at the state the search started from */
  from: number;
  /** h of the better state found, or null when stuck */
  to: number | null;
  /** actions from the start of this search to the better state */
  path: string[];
  /** states expanded in this search */
  expanded: number;
  /** for a stuck helpful-only search: the shortest path to a better state when every action may be used, and
   * the first action on it that was not helpful where it was taken (null if none exists within the cap) */
  missed?: { path: string[]; action: string; to: number } | null;
}

export interface EhcResult {
  plan: StripsAction[] | null;
  /** states expanded by enforced hill-climbing itself */
  expanded: number;
  /** states expanded by the fallback best-first search (0 when it was not needed) */
  fallbackExpanded: number;
  /** h evaluations during hill-climbing */
  evaluations: number;
  /** successors dropped because h = ∞ */
  deadEnds: number;
  episodes: EhcEpisode[];
  stuck: boolean;
  /** hill-climbing reached a state from which the goal is unreachable but h was finite, or was stuck */
  truncated: boolean;
}

interface Node {
  s: Set<string>;
  path: StripsAction[];
  info: RelaxedInfo;
}

function climbFrom(problem: PlanningProblem, start: Node, helpful: boolean, cap: number, counters: { expanded: number; evaluations: number; deadEnds: number }): Node | null | "cap" {
  const queue: Node[] = [start];
  const seen = new Set([stateKey(start.s)]);
  for (let qi = 0; qi < queue.length; qi++) {
    const node = queue[qi];
    if (counters.expanded >= cap) return "cap";
    counters.expanded++;
    const acts = helpful ? node.info.helpful : problem.actions.filter((a) => applicable(node.s, a));
    for (const a of acts) {
      const n = apply(node.s, a);
      const k = stateKey(n);
      if (seen.has(k)) continue;
      seen.add(k);
      const info = relaxedInfo(problem, n);
      counters.evaluations++;
      if (info.h === Infinity) {
        counters.deadEnds++;
        continue;
      }
      const child = { s: n, path: [...node.path, a], info };
      if (info.h < start.info.h) return child;
      queue.push(child);
    }
  }
  return null;
}

/** For a stuck helpful-only search: look for a better state with all actions, and name the first unhelpful step. */
function missedStep(problem: PlanningProblem, start: Node, cap: number): EhcEpisode["missed"] {
  const c = { expanded: 0, evaluations: 0, deadEnds: 0 };
  const found = climbFrom(problem, { ...start, path: [] }, false, cap, c);
  if (!found || found === "cap") return null;
  let s = start.s;
  for (const a of found.path) {
    if (!relaxedInfo(problem, s).helpful.some((x) => x.name === a.name)) return { path: found.path.map((x) => x.name), action: a.name, to: found.info.h };
    s = apply(s, a);
  }
  return { path: found.path.map((x) => x.name), action: "", to: found.info.h };
}

export function ehc(problem: PlanningProblem, helpful: boolean, cap = 20000): EhcResult {
  const init = new Set(problem.init);
  const counters = { expanded: 0, evaluations: 1, deadEnds: 0 };
  let cur: Node = { s: init, path: [], info: relaxedInfo(problem, init) };
  const episodes: EhcEpisode[] = [];
  const fallback = (truncated: boolean): EhcResult => {
    const fb = astarPlan(problem, cap, (p, s) => relaxedInfo(p, new Set(s)).h, 0, 1);
    return { plan: fb.plan, expanded: counters.expanded, fallbackExpanded: fb.expanded, evaluations: counters.evaluations, deadEnds: counters.deadEnds, episodes, stuck: true, truncated };
  };
  if (cur.info.h === Infinity) return { plan: null, expanded: 0, fallbackExpanded: 0, evaluations: 1, deadEnds: 0, episodes, stuck: false, truncated: false };
  while (!satisfiesGoal(cur.s, problem.goal)) {
    const before = counters.expanded;
    const found = climbFrom(problem, { ...cur, path: [] }, helpful, cap, counters);
    if (found === "cap") return fallback(true);
    if (!found) {
      episodes.push({ state: [...cur.s].sort(), from: cur.info.h, to: null, path: [], expanded: counters.expanded - before, ...(helpful ? { missed: missedStep(problem, cur, cap) } : {}) });
      return fallback(false);
    }
    episodes.push({ state: [...cur.s].sort(), from: cur.info.h, to: found.info.h, path: found.path.map((a) => a.name), expanded: counters.expanded - before });
    cur = { s: found.s, path: [...cur.path, ...found.path], info: found.info };
  }
  return { plan: cur.path, expanded: counters.expanded, fallbackExpanded: 0, evaluations: counters.evaluations, deadEnds: counters.deadEnds, episodes, stuck: false, truncated: false };
}

/**
 * Fuel: a truck on a line of places S – M1 – … – G with a fuel gauge f0 … fcap. Each move uses one unit
 * (deletes f_k, adds f_{k−1}); Refuel at S adds one unit. The relaxation never deletes f_k, so one unit looks
 * like an endless supply: the relaxed plan never refuels, and Refuel is never a helpful action.
 */
export function fuelProblem(length: number, startFuel: number, cap: number): PlanningProblem {
  const places = ["S", ...Array.from({ length: length - 1 }, (_, i) => `M${i + 1}`), "G"];
  const actions: StripsAction[] = [];
  for (let i = 0; i + 1 < places.length; i++)
    for (const [x, y] of [
      [places[i], places[i + 1]],
      [places[i + 1], places[i]],
    ])
      for (let k = 1; k <= cap; k++) actions.push({ name: `Drive(${x},${y},f${k})`, pre: [`at(${x})`, `f${k}`], add: [`at(${y})`, `f${k - 1}`], del: [`at(${x})`, `f${k}`] });
  for (let k = 0; k < cap; k++) actions.push({ name: `Refuel(f${k})`, pre: ["at(S)", `f${k}`], add: [`f${k + 1}`], del: [`f${k}`] });
  return { name: `fuel ${length}/${startFuel}/${cap}`, init: ["at(S)", `f${startFuel}`], goal: ["at(G)"], actions };
}

/**
 * Drone: a drone with two charges must bring a sample from the crater C back to the lab L. Every flight uses
 * one charge. Flying to the lab first satisfies a goal, so h drops, but the one charge left then only reaches the
 * crater: a dead end the relaxation cannot see, because it never spends the last charge.
 */
export function droneProblem(): PlanningProblem {
  const actions: StripsAction[] = [];
  const spots = ["B", "L", "C"];
  for (const x of spots)
    for (const y of spots)
      if (x !== y) for (const k of [2, 1]) actions.push({ name: `Fly(${x},${y},c${k})`, pre: [`at(${x})`, `c${k}`], add: [`at(${y})`, `c${k - 1}`], del: [`at(${x})`, `c${k}`] });
  actions.push({ name: "Pick(sample)", pre: ["at(C)", "sample(C)"], add: ["has(sample)"], del: ["sample(C)"] });
  return { name: "drone", init: ["at(B)", "c2", "sample(C)"], goal: ["at(L)", "has(sample)"], actions };
}

const fromDomain = (d: Domain) => toProblem(d, groundReachable(d));

/** The explorer's problems and the table's cases: one problem, or ten seeded random instances. */
export const EHC_CASES = ["sussman", "delivery", "key", "gripper3", "road", "blocks6", "gripper5", "road6", "fuel3", "fuel4", "fuel4b", "drone"] as const;
export type EhcCase = (typeof EHC_CASES)[number];
export const EHC_SEEDS = Array.from({ length: 10 }, (_, i) => i + 1);
export const isRandomCase = (c: EhcCase) => c === "blocks6" || c === "gripper5" || c === "road6";

export function ehcProblems(c: EhcCase): PlanningProblem[] {
  switch (c) {
    case "sussman":
      return [sussmanAnomaly()];
    case "delivery":
      return [packageDelivery()];
    case "key":
      return [keyAndDoor()];
    case "gripper3":
      return [fromDomain(gripperDomain(3))];
    case "road":
      return [fromDomain(roadDeliveryDomain(5, 1, 2))];
    case "blocks6":
      return EHC_SEEDS.map((s) => fromDomain(randomBlocks(6, s)));
    case "gripper5":
      return EHC_SEEDS.map((s) => fromDomain(randomGripper(5, s)));
    case "road6":
      return EHC_SEEDS.map((s) => fromDomain(randomRoad(6, 2, 2, s, false)));
    case "fuel3":
      return [fuelProblem(3, 1, 3)];
    case "fuel4":
      return [fuelProblem(4, 1, 4)];
    case "fuel4b":
      return [fuelProblem(4, 2, 4)];
    case "drone":
      return [droneProblem()];
  }
}

export type EhcMethod = "ehc-helpful" | "ehc-all" | "gbfs" | "astar";
export const EHC_METHODS: EhcMethod[] = ["ehc-helpful", "ehc-all", "gbfs", "astar"];

export interface EhcCell {
  /** states expanded (for hill-climbing: its own plus the fallback's), summed over the case's problems */
  expanded: number;
  /** plan length summed over solved problems */
  length: number;
  solved: number;
  /** problems on which hill-climbing got stuck and fell back */
  stuck: number;
  /** successors dropped because h = ∞ */
  deadEnds: number;
}

export interface EhcRow {
  key: EhcCase;
  problems: number;
  cells: Record<EhcMethod, EhcCell>;
}

export const hFFInfo = (p: PlanningProblem, s: Iterable<string>) => relaxedInfo(p, new Set(s)).h;

export function ehcRow(c: EhcCase, cap = 20000): EhcRow {
  const probs = ehcProblems(c);
  const empty = (): EhcCell => ({ expanded: 0, length: 0, solved: 0, stuck: 0, deadEnds: 0 });
  const cells: Record<EhcMethod, EhcCell> = { "ehc-helpful": empty(), "ehc-all": empty(), gbfs: empty(), astar: empty() };
  for (const p of probs) {
    for (const m of ["ehc-helpful", "ehc-all"] as const) {
      const r = ehc(p, m === "ehc-helpful", cap);
      const cell = cells[m];
      cell.expanded += r.expanded + r.fallbackExpanded;
      cell.stuck += +r.stuck;
      cell.deadEnds += r.deadEnds;
      if (r.plan) {
        cell.solved++;
        cell.length += r.plan.length;
      }
    }
    for (const m of ["gbfs", "astar"] as const) {
      const r = m === "gbfs" ? astarPlan(p, cap, hFFInfo, 0, 1) : astarPlan(p, cap, hMax, 1, 1);
      const cell = cells[m];
      cell.expanded += r.expanded;
      if (r.plan) {
        cell.solved++;
        cell.length += r.plan.length;
      }
    }
  }
  return { key: c, problems: probs.length, cells };
}

export const ehcRows = () => EHC_CASES.map((c) => ehcRow(c));
