import { describe, expect, it } from "vitest";
import { graphPlan, mutexLevel, pairKey } from "@/lib/algorithms/graphplan";
import { validLinearization } from "@/lib/algorithms/pop";
import { applicable, apply, blocksState, blocksWorld, keyAndDoor, packageDelivery, plan, regressionPlan, relaxedPlanningGraph, robotNavigation, satisfiesGoal, simulatePlan, stateKey, sussmanAnomaly, type PlanningProblem, type StripsAction } from "@/lib/algorithms/planning";
import { factsOf, planCsp, planCspProblem, PLAN_CSP_PRESETS, raiseHorizon, solvePlanCsp, tryHorizon } from "@/lib/algorithms/planCsp";
import { PLAN_CSP_RECORDED } from "@/labs/planning/PlanCspPanel";
import { HTN_DOMAINS, HTN_RECORDED, htnPlan, htnTable, leaves } from "@/lib/algorithms/htn";
import { directionTable, impossible, invariantsOf, REG_RECORDED, REGRESSION_PRESETS, regressionSearch, regressStep } from "@/lib/algorithms/regressionPrune";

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

describe("regression with invariant pruning", () => {
  it("regresses through relevant actions and flags subgoals no reachable state satisfies", () => {
    const p = sussmanAnomaly();
    const inv = invariantsOf(p);
    const act = (name: string) => p.actions.find((a) => a.name === name)!;
    const goal = ["On(A,B)", "On(B,C)"];
    expect(regressStep(goal, act("Move(C, A, B)"))).toEqual({ kind: "irrelevant" });
    expect(regressStep(["On(A,B)", "Clear(C)"], act("Move(B, Table, C)"))).toEqual({ kind: "irrelevant" });
    expect(regressStep(["On(B,C)", "Clear(C)"], act("Move(B, Table, C)"))).toEqual({ kind: "destroys", atoms: ["Clear(C)"] });
    const r = regressStep(goal, act("Move(B, Table, C)"));
    expect(r).toEqual({ kind: "ok", removed: ["On(B,C)"], added: ["On(B,Table)", "Clear(B)", "Clear(C)"], result: ["Clear(B)", "Clear(C)", "On(A,B)", "On(B,Table)"] });
    expect(impossible(r.kind === "ok" ? r.result : [], inv)).toEqual({ kind: "mutex", pair: ["Clear(B)", "On(A,B)"] });
    const good = regressStep(goal, act("Move(A, Table, B)"));
    expect(good.kind === "ok" && impossible(good.result, inv)).toBe(null);
    const two = regressStep(goal, act("Move(A, C, B)"));
    expect(two.kind === "ok" && impossible(two.result, inv)).toEqual({ kind: "mutex", pair: ["On(A,C)", "On(B,C)"] });
    expect(impossible(["KeyLost", "At(Treasure)"], invariantsOf(keyAndDoor()))).toBe(null);
    expect(impossible(["Ghost"], inv)).toEqual({ kind: "unreachable", fact: "Ghost" });
    expect(inv.factMutex.size).toBe(21);
  });

  it("prunes only impossible subgoals, keeps shortest plans, and matches the recorded table", () => {
    const table = directionTable();
    for (const row of table) {
      const preset = REGRESSION_PRESETS.find((x) => x.id === row.id)!;
      const p = preset.make();
      expect([row.planLength, row.forwardGenerated, row.regression.generated, row.regression.impossibleKept, row.pruned.generated, row.pruned.pruned, row.invariantPairs]).toEqual(REG_RECORDED[row.id]);
      expect(row.regression.plan!.length).toBe(row.planLength);
      expect(row.pruned.plan!.length).toBe(row.planLength);
      expect(satisfiesGoal(new Set(simulatePlan(p.init, row.pruned.plan!).at(-1)!), p.goal)).toBe(true);
      // the plain search's expanded count matches the lab's existing regression planner
      const old = regressionPlan(p);
      expect([row.regression.expanded, row.regression.generated]).toEqual([old.expanded, old.generated]);
      // every reachable state, by breadth-first search forwards
      const states = [new Set(p.init)];
      const seen = new Set([stateKey(p.init)]);
      for (let h = 0; h < states.length; h++)
        for (const a of p.actions)
          if (applicable(states[h], a)) {
            const s = apply(states[h], a);
            if (!seen.has(stateKey(s))) (seen.add(stateKey(s)), states.push(s));
          }
      const inv = invariantsOf(p);
      const kept: string[][] = [];
      regressionSearch(p, false, 20000, inv, kept);
      let flagged = 0;
      for (const g of kept) {
        const real = states.some((s) => g.every((x) => s.has(x)));
        const bad = impossible(g, inv) !== null;
        if (bad) expect(real).toBe(false); // sound: a flagged subgoal is satisfied by no reachable state
        expect(bad).toBe(!real); // and on these problems nothing impossible slips through
        if (bad) flagged++;
      }
      expect(flagged).toBe(row.regression.impossibleKept);
    }
  }, 120000);
});

describe("hierarchical task network planning", () => {
  it("decomposes tasks into valid plans, and fails or loops when the methods do", () => {
    const table = htnTable();
    for (const row of table) expect([row.outcome, row.planLength, row.nodes, row.bfsGenerated, row.bfsLength, row.methods]).toEqual(HTN_RECORDED[row.id]);
    const [delivery, nostay, naive, route] = HTN_DOMAINS.map((d) => ({ d, r: htnPlan(d) }));
    for (const { d, r } of [delivery, route]) {
      const states = simulatePlan(d.problem.init, r.plan!);
      expect(satisfiesGoal(new Set(states.at(-1)!), d.problem.goal)).toBe(true);
      expect(leaves(r.tree)).toEqual(r.plan!.map((a) => a.name));
      expect(r.trace.at(-1)!.event).toEqual({ kind: "done" });
    }
    expect(delivery.r.plan!.map((a) => a.name)).toEqual(["Load(P1@Depot)", "Drive(Depot→B)", "Unload(P1@B)", "Drive(B→A)", "Load(P2@A)", "Drive(A→B)", "Unload(P2@B)"]);
    expect(route.r.plan!.map((a) => a.name)).toEqual(["Go(Hall→Office)", "Go(Office→Library)"]);
    expect(nostay.r.trace.map((s) => s.event.kind)).toEqual(["method", "no-method", "backtrack"]);
    expect(naive.r.outcome).toBe("bound");
    const applied = naive.r.trace.filter((s) => s.event.kind === "apply").map((s) => (s.event.kind === "apply" ? s.event.task : ""));
    expect(applied.length).toBe(100);
    expect(new Set(applied)).toEqual(new Set(["Go(Hall→Lab)", "Go(Lab→Hall)"]));
  });

  it("backtracks to the next method when a branch fails, and the trace replays to the plan", () => {
    const problem = robotNavigation();
    const r = htnPlan({
      id: "test",
      problem,
      tasks: ["travel(Library)"],
      methods: [
        { name: "via-lab", task: "travel(Library)", pre: ["At(Hall)"], subtasks: ["Go(Hall→Lab)", "Go(Office→Library)"] },
        { name: "via-office", task: "travel(Library)", pre: ["At(Hall)"], subtasks: ["Go(Hall→Office)", "Go(Office→Library)"] },
      ],
    });
    expect(r.outcome).toBe("plan");
    expect(r.backtracks).toBe(1);
    expect(r.trace.map((s) => s.event.kind)).toEqual(["method", "apply", "inapplicable", "backtrack", "method", "apply", "apply", "done"]);
    expect(r.trace[2].event).toEqual({ kind: "inapplicable", task: "Go(Office→Library)", missing: ["At(Office)"] });
    expect(r.tree[0].method).toBe("via-office");
    expect(r.nodes).toBe(5);
    // replaying the applied actions of the successful branch from the initial state ends in the last recorded state
    const plan = r.plan!;
    expect(simulatePlan(problem.init, plan).at(-1)!.sort()).toEqual(r.trace.at(-1)!.state);
    for (const s of HTN_DOMAINS.flatMap((d) => htnPlan(d).trace)) if (s.event.kind === "method") expect(s.agenda.length).toBeGreaterThanOrEqual(s.event.subtasks.length);
  });
});

describe("planning as a CSP", () => {
  it("the first solvable horizon is the breadth-first plan length, and the plan found is valid", () => {
    for (const k of PLAN_CSP_PRESETS) {
      const p = planCspProblem(k);
      const tries = raiseHorizon(p);
      const last = tries.at(-1)!;
      expect(last.solvable).toBe(true);
      expect(tries.slice(0, -1).every((r) => !r.solvable)).toBe(true);
      expect(last.horizon).toBe(plan(p, "bfs").plan!.length);
      const byName = new Map(p.actions.map((a) => [a.name, a]));
      let state = new Set(p.init);
      last.plan!.forEach((name, t) => {
        const a = byName.get(name)!;
        expect(applicable(state, a)).toBe(true);
        state = apply(state, a);
        // the CSP's state at t + 1 is exactly the state reached by applying the plan
        expect(factsOf(p).filter((_, i) => last.states![t + 1][i]).sort()).toEqual([...state].sort());
      });
      expect(satisfiesGoal(state, p.goal)).toBe(true);
    }
  });
  it("variables and constraints follow the formulas, and one more step than the shortest plan is still solvable", () => {
    const p = planCspProblem("sussman");
    const F = factsOf(p).length;
    const needed = factsOf(p).filter((f) => p.actions.some((a) => a.pre.includes(f))).length;
    for (const k of [0, 1, 3]) {
      const c = planCsp(p, k);
      expect(c.vars.length).toBe(F * (k + 1) + k);
      expect(c.constraints.length).toBe(F + p.goal.length + k * (needed + F));
    }
    for (const k of PLAN_CSP_PRESETS) expect(tryHorizon(planCspProblem(k), PLAN_CSP_RECORDED.find((r) => r.preset === k)!.horizon + 1).solvable).toBe(true);
  });
  it("a successor constraint carries an untouched fact over and applies add and delete effects", () => {
    const p = planCspProblem("robot");
    const c = planCsp(p, 1);
    const succ = c.constraints.filter((x) => x.kind === "successor");
    const at = (f: string) => succ.find((x) => x.scope[1] === c.factVar(f, 0))!;
    expect(at("At(Office)").test(["Go(Hall→Office)", "F", "T"])).toBe(true);
    expect(at("At(Hall)").test(["Go(Hall→Office)", "T", "T"])).toBe(false);
    expect(at("At(Lab)").test(["Go(Hall→Office)", "F", "F"])).toBe(true);
    expect(at("At(Lab)").test(["Go(Hall→Office)", "F", "T"])).toBe(false);
    expect(solvePlanCsp(planCsp(p, 1)).solution).toBeNull();
  });
  it("the recorded table is what the solver produces", () => {
    const rows = PLAN_CSP_PRESETS.map((preset) => {
      const p = planCspProblem(preset);
      const tries = raiseHorizon(p);
      const last = tries.at(-1)!;
      return { preset, facts: factsOf(p).length, actions: p.actions.length, horizon: last.horizon, variables: last.variables, constraints: last.constraints, nodes: last.nodes, failNodes: tries.slice(0, -1).reduce((a, r) => a + r.nodes, 0) };
    });
    expect(rows).toEqual(PLAN_CSP_RECORDED);
  });
});
