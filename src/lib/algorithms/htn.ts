import { applicable, apply, packageDelivery, plan as forwardPlan, robotNavigation, type PlanningProblem, type StripsAction } from "./planning";

/**
 * Hierarchical task network (HTN) planning, totally ordered, by forward decomposition (in the style of SHOP).
 * A task is primitive when it names a STRIPS action, and compound otherwise. A method says how to do a compound
 * task: when its preconditions hold in the current state, the task may be replaced by the method's subtasks, in order.
 * The planner keeps a list of tasks still to do and the current state; it takes the first task, applies it if it is
 * primitive (failing if its preconditions do not hold), or tries each applicable method in turn, backtracking
 * depth-first on failure. The plan is the sequence of primitive tasks applied, the leaves of the decomposition tree.
 * There is no goal test: the planner finds only plans that its methods describe.
 */

export interface Method {
  name: string;
  task: string;
  pre: string[];
  subtasks: string[];
}

export interface HtnDomain {
  id: string;
  /** the STRIPS problem the same actions solve, for comparison with forward search */
  problem: PlanningProblem;
  methods: Method[];
  /** the initial task list */
  tasks: string[];
}

export interface TreeNode {
  task: string;
  primitive: boolean;
  method?: string;
  children: TreeNode[];
}

export type HtnEvent =
  | { kind: "method"; task: string; method: string; subtasks: string[] }
  | { kind: "apply"; task: string }
  | { kind: "inapplicable"; task: string; missing: string[] }
  | { kind: "no-method"; task: string }
  | { kind: "backtrack"; task: string; method: string }
  | { kind: "bound"; task: string }
  | { kind: "done" };

export interface HtnStep {
  event: HtnEvent;
  /** tasks still to do after the event */
  agenda: string[];
  /** state after the event */
  state: string[];
  /** primitive actions applied so far on this branch */
  planSoFar: number;
}

export interface HtnResult {
  outcome: "plan" | "none" | "bound";
  plan: StripsAction[] | null;
  /** method applications plus primitive applications */
  nodes: number;
  backtracks: number;
  trace: HtnStep[];
  tree: TreeNode[];
}

export function htnPlan(d: HtnDomain, maxNodes = 200): HtnResult {
  const actions = new Map(d.problem.actions.map((a) => [a.name, a]));
  const byTask = new Map<string, Method[]>();
  for (const m of d.methods) byTask.set(m.task, [...(byTask.get(m.task) ?? []), m]);
  const node = (task: string): TreeNode => ({ task, primitive: actions.has(task), children: [] });
  const tree = d.tasks.map(node);
  const trace: HtnStep[] = [];
  let nodes = 0,
    backtracks = 0,
    bound = false;
  const log = (event: HtnEvent, agenda: TreeNode[], state: Set<string>, planSoFar: number) => trace.push({ event, agenda: agenda.map((n) => n.task), state: [...state].sort(), planSoFar });
  const rec = (state: Set<string>, agenda: TreeNode[], plan: StripsAction[]): StripsAction[] | null => {
    if (!agenda.length) {
      log({ kind: "done" }, agenda, state, plan.length);
      return plan;
    }
    const [first, ...rest] = agenda;
    const a = actions.get(first.task);
    if (a) {
      if (!applicable(state, a)) {
        log({ kind: "inapplicable", task: a.name, missing: a.pre.filter((p) => !state.has(p)) }, agenda, state, plan.length);
        return null;
      }
      if (nodes >= maxNodes) {
        bound = true;
        log({ kind: "bound", task: first.task }, agenda, state, plan.length);
        return null;
      }
      nodes++;
      const next = apply(state, a);
      log({ kind: "apply", task: a.name }, rest, next, plan.length + 1);
      return rec(next, rest, [...plan, a]);
    }
    const ms = (byTask.get(first.task) ?? []).filter((m) => m.pre.every((p) => state.has(p)));
    if (!ms.length) {
      log({ kind: "no-method", task: first.task }, agenda, state, plan.length);
      return null;
    }
    for (const m of ms) {
      if (nodes >= maxNodes) {
        bound = true;
        log({ kind: "bound", task: first.task }, agenda, state, plan.length);
        return null;
      }
      nodes++;
      first.method = m.name;
      first.children = m.subtasks.map(node);
      log({ kind: "method", task: first.task, method: m.name, subtasks: m.subtasks }, [...first.children, ...rest], state, plan.length);
      const r = rec(state, [...first.children, ...rest], plan);
      if (r || bound) return r;
      backtracks++;
      first.method = undefined;
      first.children = [];
      log({ kind: "backtrack", task: first.task, method: m.name }, agenda, state, plan.length);
    }
    return null;
  };
  const plan = rec(new Set(d.problem.init), tree, []);
  return { outcome: plan ? "plan" : bound ? "bound" : "none", plan, nodes, backtracks, trace, tree };
}

/** The leaves of a decomposition tree, left to right: the primitive tasks, which are the plan. */
export const leaves = (tree: TreeNode[]): string[] => tree.flatMap((n) => (n.primitive ? [n.task] : leaves(n.children)));

const LOCS = ["Depot", "A", "B"];
function deliveryMethods(withStay: boolean): Method[] {
  const ms: Method[] = [];
  for (const p of ["P1", "P2"]) {
    ms.push({ name: "here", task: `deliver(${p},B)`, pre: [`Pkg(${p},B)`], subtasks: [] });
    for (const l of LOCS) if (l !== "B") ms.push({ name: `carry[${l}]`, task: `deliver(${p},B)`, pre: [`Pkg(${p},${l})`], subtasks: [`goto(${l})`, `Load(${p}@${l})`, "goto(B)", `Unload(${p}@B)`] });
  }
  for (const l of LOCS) {
    if (withStay) ms.push({ name: "stay", task: `goto(${l})`, pre: [`Truck(${l})`], subtasks: [] });
    for (const x of LOCS) if (x !== l) ms.push({ name: `drive[${x}]`, task: `goto(${l})`, pre: [`Truck(${x})`], subtasks: [`Drive(${x}→${l})`] });
  }
  return ms;
}

const LINKS: [string, string][] = [
  ["Hall", "Lab"],
  ["Hall", "Office"],
  ["Office", "Library"],
  ["Lab", "Kitchen"],
  ["Kitchen", "Library"],
];
/** the next room on a shortest route to the Library, as static facts */
const NEXT_HOP: [string, string][] = [
  ["Hall", "Office"],
  ["Office", "Library"],
  ["Lab", "Kitchen"],
  ["Kitchen", "Library"],
];

function robotMethods(route: boolean): Method[] {
  const ms: Method[] = [{ name: "arrived", task: "travel(Library)", pre: ["At(Library)"], subtasks: [] }];
  for (const [a, b] of LINKS)
    for (const [x, y] of [
      [a, b],
      [b, a],
    ]) {
      if (route && !NEXT_HOP.some(([p, q]) => p === x && q === y)) continue;
      ms.push({ name: route ? `hop[${x}]` : `step[${x}→${y}]`, task: "travel(Library)", pre: route ? [`At(${x})`, `NextHop(${x},${y})`] : [`At(${x})`], subtasks: [`Go(${x}→${y})`, "travel(Library)"] });
    }
  return ms;
}

export const HTN_DOMAINS: HtnDomain[] = [
  { id: "delivery", problem: packageDelivery(), methods: deliveryMethods(true), tasks: ["deliver(P1,B)", "deliver(P2,B)"] },
  { id: "nostay", problem: packageDelivery(), methods: deliveryMethods(false), tasks: ["deliver(P1,B)", "deliver(P2,B)"] },
  { id: "naive", problem: robotNavigation(), methods: robotMethods(false), tasks: ["travel(Library)"] },
  {
    id: "route",
    problem: (() => {
      const p = robotNavigation();
      return { ...p, init: [...p.init, ...NEXT_HOP.map(([x, y]) => `NextHop(${x},${y})`)] };
    })(),
    methods: robotMethods(true),
    tasks: ["travel(Library)"],
  },
];

export interface HtnRow {
  id: string;
  outcome: HtnResult["outcome"];
  planLength: number | null;
  nodes: number;
  backtracks: number;
  bfsGenerated: number;
  bfsLength: number | null;
  methods: number;
}

export function htnRow(d: HtnDomain): HtnRow {
  const r = htnPlan(d);
  const f = forwardPlan(d.problem, "bfs");
  return { id: d.id, outcome: r.outcome, planLength: r.plan ? r.plan.length : null, nodes: r.nodes, backtracks: r.backtracks, bfsGenerated: f.generated, bfsLength: f.plan ? f.plan.length : null, methods: d.methods.length };
}

export const htnTable = () => HTN_DOMAINS.map(htnRow);

/** htnTable() recorded for the page (a unit test recomputes it): outcome, plan length, nodes, BFS generated, BFS plan length, methods. */
export const HTN_RECORDED: Record<string, [HtnResult["outcome"], number | null, number, number, number, number]> = {
  delivery: ["plan", 7, 13, 45, 6, 15],
  nostay: ["none", null, 1, 45, 6, 12],
  naive: ["bound", null, 200, 5, 2, 11],
  route: ["plan", 2, 5, 5, 2, 5],
};
