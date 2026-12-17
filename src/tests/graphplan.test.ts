import { describe, expect, it } from "vitest";
import { graphPlan, mutexLevel, pairKey } from "@/lib/algorithms/graphplan";
import { validLinearization } from "@/lib/algorithms/pop";
import { blocksState, blocksWorld, keyAndDoor, packageDelivery, plan, relaxedPlanningGraph, robotNavigation, sussmanAnomaly, type PlanningProblem, type StripsAction } from "@/lib/algorithms/planning";

const perms = <T,>(xs: T[]): T[][] => (xs.length <= 1 ? [xs] : xs.flatMap((x, i) => perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p])));
/** Every way of ordering the actions inside each parallel step must be a valid sequential plan. */
function everySerialisationValid(problem: PlanningProblem, layered: StripsAction[][]): boolean {
  let seqs: StripsAction[][] = [[]];
  for (const step of layered) seqs = seqs.flatMap((s) => perms(step).map((p) => [...s, ...p]));
  return seqs.every((s) => validLinearization(problem, s));
}
const four = () => blocksWorld(["A", "B", "C", "D"], blocksState({ A: "Table", B: "A", C: "B", D: "C" }), ["On(A,B)", "On(B,C)", "On(C,D)"]);

describe("GraphPlan", () => {
  it("Sussman anomaly: the goals appear at layer 2 but are mutex there, so the mutex level (3) is the true optimum while h_max says 2", () => {
    const p = sussmanAnomaly();
    const r = graphPlan(p);
    expect(relaxedPlanningGraph(p, p.init).hMax).toBe(2);
    expect(r.levels[2].facts).toEqual(expect.arrayContaining(["On(A,B)", "On(B,C)"]));
    expect(r.levels[2].factMutex.has(pairKey("On(A,B)", "On(B,C)"))).toBe(true);
    expect(r.goalLevel).toBe(3);
    expect(r.plan!.map((s) => s.map((a) => a.name))).toEqual([["Move(C, A, Table)"], ["Move(B, Table, C)"], ["Move(A, Table, B)"]]);
  });

  it("computes mutexes from their definitions", () => {
    const r = graphPlan(sussmanAnomaly());
    // inconsistent support: On(B,C) is only added by Move(B,Table,C), which deletes Clear(C)
    expect(r.levels[1].factMutex.has(pairKey("On(B,C)", "Clear(C)"))).toBe(true);
    // inconsistent effects: Move(B,Table,C) deletes Clear(C), which persist(Clear(C)) adds
    expect(r.levels[0].actionMutex.has(pairKey("Move(B, Table, C)", "persist(Clear(C))"))).toBe(true);
    // facts true together in the initial state are never mutex at layer 0
    expect(r.levels[0].factMutex.size).toBe(0);
  });

  it("returns valid plans on every preset; parallel steps never exceed the BFS length and actions never undercut it", () => {
    for (const p of [sussmanAnomaly(), keyAndDoor(), robotNavigation(), packageDelivery(), four()]) {
      const r = graphPlan(p);
      const bfs = plan(p, "bfs").plan!.length;
      expect(r.plan).not.toBeNull();
      expect(everySerialisationValid(p, r.plan!)).toBe(true);
      expect(r.plan!.length).toBeLessThanOrEqual(bfs);
      expect(r.plan!.flat().length).toBeGreaterThanOrEqual(bfs);
      expect(r.goalLevel!).toBeGreaterThanOrEqual(relaxedPlanningGraph(p, p.init).hMax);
    }
  });

  it("Package Delivery: unloading both packages happens in one parallel step, after a failed extraction at the first goal level", () => {
    const r = graphPlan(packageDelivery());
    expect(r.goalLevel).toBe(4);
    expect(r.attempts).toEqual([
      { level: 4, success: false },
      { level: 5, success: true },
    ]);
    expect(r.nogoods).toBeGreaterThan(0);
    expect(r.plan!.length).toBe(5);
    expect(r.plan!.at(-1)!.map((a) => a.name).sort()).toEqual(["Unload(P1@B)", "Unload(P2@B)"]);
  });

  it("every graph layer is a subset of the relaxed planning graph (mutexes only remove actions)", () => {
    const p = packageDelivery();
    const relaxed = relaxedPlanningGraph(p, p.init, false);
    const r = graphPlan(p);
    r.levels.forEach((lv, k) => lv.facts.forEach((f) => expect(relaxed.factLevel[f]).toBeLessThanOrEqual(k)));
  });

  it("detects unsolvable problems: unreachable goals, and goals that stay mutex after the graph levels off", () => {
    const unreachable: PlanningProblem = { name: "u", init: ["A"], goal: ["Z"], actions: [{ name: "a", pre: ["A"], add: ["B"], del: [] }] };
    expect(graphPlan(unreachable)).toMatchObject({ plan: null, leveledOff: true });
    const exclusive: PlanningProblem = {
      name: "x",
      init: ["S"],
      goal: ["X", "Y"],
      actions: [
        { name: "toX", pre: ["S"], add: ["X"], del: ["S"] },
        { name: "toY", pre: ["S"], add: ["Y"], del: ["S"] },
      ],
    };
    const r = graphPlan(exclusive);
    expect(r.plan).toBeNull();
    expect(r.leveledOff).toBe(true);
    expect(r.goalLevel).toBeNull();
  });
});

describe("A* with the GraphPlan level heuristic", () => {
  const presets = () => [sussmanAnomaly(), keyAndDoor(), robotNavigation(), packageDelivery(), four()];
  it("the mutex level lies between h_max and the true optimum on every state along the BFS plan", () => {
    for (const p of presets()) {
      const opt = plan(p, "bfs").plan!;
      let state = new Set(p.init);
      opt.forEach((a, i) => {
        const remaining = opt.length - i;
        const lvl = mutexLevel(p, state);
        expect(lvl).toBeGreaterThanOrEqual(relaxedPlanningGraph(p, state).hMax);
        expect(lvl).toBeLessThanOrEqual(remaining);
        state = new Set([...[...state].filter((f) => !a.del.includes(f)), ...a.add]);
      });
      expect(mutexLevel(p, state)).toBe(0);
    }
  });
  it("finds shortest plans and expands no more states than A* with h_max on these problems", () => {
    for (const p of presets()) {
      const lvl = plan(p, "astar-hlevel");
      const hm = plan(p, "astar-hmax");
      expect(lvl.plan!.length).toBe(plan(p, "bfs").plan!.length);
      expect(lvl.expanded).toBeLessThanOrEqual(hm.expanded);
    }
  });
});
