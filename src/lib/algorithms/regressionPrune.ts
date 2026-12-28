import { levelledOffLayer, pairKey } from "./graphplan";
import { blocksState, blocksWorld, keyAndDoor, packageDelivery, plan, robotNavigation, stateKey, sussmanAnomaly, type PlanningProblem, type StripsAction } from "./planning";

/**
 * Regression planning with and without pruning by state invariants.
 * Regressing subgoal G through a relevant action a (add(a) ∩ G ≠ ∅ and del(a) ∩ G = ∅) gives (G − add(a)) ∪ pre(a).
 * A subgoal is a set of atoms that must hold together. If it contains a fact that no reachable state contains, or a
 * pair of facts that are mutex in the levelled-off planning graph, no reachable state satisfies it, so no plan from
 * the initial state passes through it and it can be dropped without losing any plan.
 */

export type StepOutcome =
  | { kind: "irrelevant" }
  | { kind: "destroys"; atoms: string[] }
  | { kind: "ok"; removed: string[]; added: string[]; result: string[] };

export function regressStep(goal: string[], a: StripsAction): StepOutcome {
  const g = new Set(goal);
  const achieves = a.add.filter((x) => g.has(x));
  if (!achieves.length) return { kind: "irrelevant" };
  const destroys = a.del.filter((x) => g.has(x));
  if (destroys.length) return { kind: "destroys", atoms: destroys };
  const rest = goal.filter((x) => !a.add.includes(x));
  const added = a.pre.filter((p) => !rest.includes(p));
  return { kind: "ok", removed: achieves, added, result: [...new Set([...rest, ...a.pre])].sort() };
}

export interface Invariants {
  facts: Set<string>;
  factMutex: Set<string>;
  level: number;
}

export const invariantsOf = (p: PlanningProblem): Invariants => levelledOffLayer(p);

/** why a subgoal can never hold, or null if the invariants allow it */
export function impossible(goal: string[], inv: Invariants): { kind: "unreachable"; fact: string } | { kind: "mutex"; pair: [string, string] } | null {
  for (const f of goal) if (!inv.facts.has(f)) return { kind: "unreachable", fact: f };
  for (let i = 0; i < goal.length; i++) for (let j = i + 1; j < goal.length; j++) if (inv.factMutex.has(pairKey(goal[i], goal[j]))) return { kind: "mutex", pair: [goal[i], goal[j]] };
  return null;
}

export interface RegressionRun {
  plan: StripsAction[] | null;
  /** subgoals taken off the queue and regressed */
  expanded: number;
  /** distinct subgoals created (including the goal itself) */
  generated: number;
  /** subgoals dropped because no reachable state satisfies them (0 without pruning) */
  pruned: number;
  /** of the subgoals plain regression keeps, how many are impossible */
  impossibleKept: number;
  truncated: boolean;
}

/** Breadth-first regression; with `prune`, subgoals that the invariants rule out are dropped when generated. `collect` receives every kept subgoal after the goal. */
export function regressionSearch(p: PlanningProblem, prune: boolean, maxExpanded = 20000, inv: Invariants = invariantsOf(p), collect?: string[][]): RegressionRun {
  const init = new Set(p.init);
  type Node = { g: string[]; path: StripsAction[] };
  const goal = [...new Set(p.goal)].sort();
  const queue: Node[] = [{ g: goal, path: [] }];
  const seen = new Set([stateKey(goal)]);
  let expanded = 0,
    generated = 1,
    pruned = 0,
    impossibleKept = impossible(goal, inv) ? 1 : 0;
  for (let head = 0; head < queue.length; head++) {
    const node = queue[head];
    if (node.g.every((x) => init.has(x))) return { plan: node.path, expanded, generated, pruned, impossibleKept, truncated: false };
    if (expanded >= maxExpanded) return { plan: null, expanded, generated, pruned, impossibleKept, truncated: true };
    expanded++;
    for (const a of p.actions) {
      const r = regressStep(node.g, a);
      if (r.kind !== "ok") continue;
      const k = stateKey(r.result);
      if (seen.has(k)) continue;
      seen.add(k);
      const bad = impossible(r.result, inv);
      if (bad && prune) {
        pruned++;
        continue;
      }
      if (bad) impossibleKept++;
      generated++;
      collect?.push(r.result);
      queue.push({ g: r.result, path: [a, ...node.path] });
    }
  }
  return { plan: null, expanded, generated, pruned, impossibleKept, truncated: false };
}

export interface RegressionPreset {
  id: string;
  name: { en: string; zh: string };
  make: () => PlanningProblem;
}

export const REGRESSION_PRESETS: RegressionPreset[] = [
  { id: "sussman", name: { en: "Sussman anomaly (3 blocks)", zh: "Sussman 异常（Sussman anomaly，3 个积木）" }, make: sussmanAnomaly },
  {
    id: "tower4",
    name: { en: "Reverse a 4-block tower", zh: "翻转 4 个积木的塔" },
    make: () => blocksWorld(["A", "B", "C", "D"], blocksState({ A: "Table", B: "A", C: "B", D: "C" }), ["On(D,Table)", "On(C,D)", "On(B,C)", "On(A,B)"]),
  },
  {
    id: "onegoal5",
    name: { en: "One goal atom, 5 blocks", zh: "一个目标原子，5 个积木" },
    make: () => blocksWorld(["A", "B", "C", "D", "E"], blocksState({ A: "Table", B: "A", C: "Table", D: "C", E: "Table" }), ["On(A,E)"]),
  },
  { id: "robot", name: { en: "Robot navigation", zh: "机器人导航（Robot navigation）" }, make: robotNavigation },
  { id: "keydoor", name: { en: "Key and door", zh: "钥匙与门（Key and door）" }, make: keyAndDoor },
  { id: "delivery", name: { en: "Package delivery", zh: "包裹投递（Package delivery）" }, make: packageDelivery },
];

export interface DirectionRow {
  id: string;
  forwardExpanded: number;
  forwardGenerated: number;
  regression: RegressionRun;
  pruned: RegressionRun;
  invariantPairs: number;
  planLength: number | null;
}

export function directionRow(preset: RegressionPreset): DirectionRow {
  const p = preset.make();
  const inv = invariantsOf(p);
  const fwd = plan(p, "bfs");
  const regression = regressionSearch(p, false, 20000, inv);
  const pruned = regressionSearch(p, true, 20000, inv);
  return {
    id: preset.id,
    forwardExpanded: fwd.expanded,
    forwardGenerated: fwd.generated,
    regression,
    pruned,
    invariantPairs: inv.factMutex.size,
    planLength: fwd.plan ? fwd.plan.length : null,
  };
}

export const directionTable = () => REGRESSION_PRESETS.map(directionRow);

/**
 * directionTable() recorded, so the page does not run the 21,547-subgoal regression on load (a unit test recomputes it):
 * plan length, forward BFS generated, plain regression generated and how many of those are impossible,
 * pruned regression generated and dropped, invariant mutex pairs.
 */
export const REG_RECORDED: Record<string, [number, number, number, number, number, number, number]> = {
  sussman: [3, 13, 225, 212, 13, 27, 21],
  tower4: [4, 32, 21547, 21514, 33, 126, 54],
  onegoal5: [2, 47, 1628, 1375, 253, 715, 110],
  robot: [2, 5, 5, 0, 5, 0, 10],
  keydoor: [6, 14, 16, 7, 9, 4, 11],
  delivery: [6, 45, 113, 64, 49, 45, 15],
};
