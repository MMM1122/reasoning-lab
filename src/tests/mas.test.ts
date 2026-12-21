import { describe, expect, it } from "vitest";
import { blocksDomain, gripperDomain, groundReachable, roadDeliveryDomain, toProblem } from "@/lib/algorithms/schemas";
import { actionCost, applicable, apply, astarPlan, keyAndDoor, packageDelivery, plan, planCost, satisfiesGoal, stateKey, sussmanAnomaly, type PlanningProblem } from "@/lib/algorithms/planning";
import { buildMas, masCompare, masLeague, masSearch, masSearchOracle, masSweep, masValue, mergeOrder, shrinksByFact, shrinksBySet, shrinksByDepth, trainStump, stumpCandidates, MERGE_STRATEGIES, SHRINK_STRATEGIES } from "@/lib/algorithms/mas";
import { leagueInstance } from "@/lib/algorithms/league";
import { round } from "@/lib/statistics/stats";
import { satProblem } from "@/lib/simulation/planJobs";
import { runPlanJob } from "@/lib/simulation/planJobs";

/** Every reachable state with its true cost-to-goal (∞ for dead ends), by exploration and backward Dijkstra. */
function exactDistances(p: PlanningProblem): Map<string, { state: string[]; h: number }> {
  const states = new Map<string, Set<string>>();
  const edges: [string, string, number][] = [];
  const queue = [new Set(p.init)];
  states.set(stateKey(p.init), queue[0]);
  while (queue.length) {
    const s = queue.pop()!;
    const k = stateKey(s);
    for (const a of p.actions)
      if (applicable(s, a)) {
        const n = apply(s, a);
        const nk = stateKey(n);
        if (!states.has(nk)) {
          states.set(nk, n);
          queue.push(n);
        }
        edges.push([k, nk, actionCost(a)]);
      }
  }
  const h = new Map<string, number>([...states].map(([k, s]) => [k, satisfiesGoal(s, p.goal) ? 0 : Infinity]));
  // Bellman-Ford style relaxation is enough at this size
  for (let changed = true; changed; ) {
    changed = false;
    for (const [a, b, c] of edges)
      if (h.get(b)! + c < h.get(a)!) {
        h.set(a, h.get(b)! + c);
        changed = true;
      }
  }
  return new Map([...states].map(([k, s]) => [k, { state: [...s], h: h.get(k)! }]));
}

const astarExpanded = (p: PlanningProblem, m: ReturnType<typeof buildMas>) => astarPlan(p, 20000, (_, st) => masValue(m, st), 1, 1).expanded;
const problems: [string, PlanningProblem][] = [
  ["sussman", sussmanAnomaly()],
  ["delivery", packageDelivery()],
  ["key", keyAndDoor()],
  ["blocks3", toProblem(blocksDomain(3), groundReachable(blocksDomain(3)))],
  ["gripper2", toProblem(gripperDomain(2), groundReachable(gripperDomain(2)))],
  ["road-costs", toProblem(roadDeliveryDomain(4, 1, 2, true), groundReachable(roadDeliveryDomain(4, 1, 2, true)))],
];

describe("merge-and-shrink", () => {
  it("is admissible at every bound and exact on every reachable state with no bound", () => {
    for (const [name, p] of problems) {
      const exact = exactDistances(p);
      for (const bound of [4, 16, 64, Infinity]) {
        const m = buildMas(p, bound);
        expect(m.peak, `${name} N=${bound}`).toBeLessThanOrEqual(bound === Infinity ? Infinity : bound);
        for (const { state, h } of exact.values()) {
          const v = masValue(m, state);
          if (bound === Infinity) expect(v, `${name} ${state}`).toBe(h);
          else expect(v, `${name} N=${bound}`).toBeLessThanOrEqual(h);
        }
      }
    }
  });

  it("the merge order starts with the goal facts and leaves out facts no precondition or goal mentions", () => {
    const p = packageDelivery();
    const { order, irrelevant } = mergeOrder(p);
    expect(order.slice(0, p.goal.length)).toEqual(p.goal);
    for (const f of irrelevant) {
      expect(p.goal).not.toContain(f);
      for (const a of p.actions) expect(a.pre).not.toContain(f);
    }
  });

  it("two-handed robot with 3 balls: N = 4 is lossy and weak, N = ∞ gives h* = 9 and A* expands only the plan", () => {
    const p = toProblem(gripperDomain(3), groundReachable(gripperDomain(3)));
    const r = masSweep(p, [4, 16, 64, 256, 1024, Infinity]);
    expect(r.hStar).toBe(9);
    expect(r.ucsExpanded).toBe(86);
    const [n4, n16, n64, n256, n1024, inf] = r.rows;
    // quoted in question planning-22: the bound does not help between 64 and 256
    expect(n64.hInit).toBe(4);
    expect(n256.hInit).toBe(4);
    expect(n4.lossy).toBe(true);
    expect(n4.hInit).toBe(1);
    expect(n16.lossy).toBe(false);
    expect(n1024.hInit).toBe(5);
    expect(n1024.expanded).toBe(64);
    expect(inf.hInit).toBe(9);
    expect(inf.expanded).toBe(9);
    expect(inf.peak).toBe(2032);
    for (const row of r.rows) expect(row.cost).toBe(9);
  });

  it("A* with merge-and-shrink finds cheapest plans, also with road costs", () => {
    for (const [, p] of problems) {
      const u = plan(p, "ucs", 50000);
      const m = plan(p, "astar-mas", 50000);
      expect(planCost(m.plan!)).toBe(planCost(u.plan!));
      expect(m.expanded).toBeLessThanOrEqual(u.expanded);
    }
  });

  it("an unreachable goal makes the initial state a recognised dead end", () => {
    const p: PlanningProblem = { name: "stuck", init: ["A"], goal: ["B"], actions: [{ name: "noop", pre: ["A"], add: ["A"], del: [] }] };
    expect(buildMas(p, 16).hInit).toBe(Infinity);
    expect(plan(p, "astar-mas", 100).plan).toBeNull();
  });

  it("a product past the hard limit is refused instead of exhausting memory", { timeout: 30000 }, () => {
    const d = roadDeliveryDomain(6, 2, 3, true);
    expect(() => buildMas(toProblem(d, groundReachable(d)), Infinity)).toThrow(/smaller bound/);
    const r = masSweep(toProblem(d, groundReachable(d)), [16, Infinity], 200);
    expect(r.rows[1].error).toMatch(/smaller bound/);
    expect(r.rows[0].error).toBeUndefined();
  });

  it("runs as a worker job", () => {
    const r = runPlanJob({ kind: "mas", source: { preset: "delivery" }, bounds: [16, Infinity] });
    expect(r.kind).toBe("mas");
    if (r.kind !== "mas") return;
    expect(r.result.hStar).toBe(6);
    expect(r.result.rows[1].hInit).toBe(6);
  });
});

describe("merge strategies and label reduction", () => {
  it("every strategy, with and without label reduction, is admissible at every bound and exact with none", () => {
    for (const [name, p] of problems) {
      const exact = exactDistances(p);
      for (const strategy of MERGE_STRATEGIES)
        for (const labelReduction of [false, true])
          for (const bound of [8, 64, Infinity]) {
            const m = buildMas(p, bound, { strategy, labelReduction, seed: 2 });
            for (const { state, h } of exact.values()) {
              const v = masValue(m, state);
              if (bound === Infinity) expect(v, `${name} ${strategy} ${labelReduction}`).toBe(h);
              else expect(v, `${name} ${strategy} ${labelReduction} N=${bound}`).toBeLessThanOrEqual(h);
            }
          }
    }
  });

  it("label reduction leaves the unshrunk product exact and cuts the labels; the non-linear strategy merges composite systems", () => {
    const p = satProblem({ preset: "delivery" });
    const plain = buildMas(p, Infinity);
    const lr = buildMas(p, Infinity, { labelReduction: true });
    expect(lr.hInit).toBe(plain.hInit);
    expect(plain.labels).toBe(p.actions.length);
    expect(lr.labels).toBeLessThan(p.actions.length);
    const nl = buildMas(satProblem({ cfg: { domain: "road", blocks: 3, balls: 2, locations: 5, trucks: 1, packages: 2 } }), 64, { strategy: "shared-labels" });
    expect(nl.steps.some((st) => /\[\d+\] ⊗ \[\d+\]/.test(st.fact))).toBe(true);
  });

  it("road delivery at N = 64: the merge order matters (goal-first h = 6, random h = 4), and label reduction lifts the random order to 5", () => {
    const p = satProblem({ cfg: { domain: "road", blocks: 3, balls: 2, locations: 5, trucks: 1, packages: 2 } });
    const r = masCompare(p, 64, 20000, 1);
    const get = (s: string, lr: boolean) => r.rows.find((x) => x.strategy === s && x.labelReduction === lr)!;
    expect(r.hStar).toBe(7);
    expect(get("linear-goal", false).hInit).toBe(6);
    expect(get("linear-goal", false).expanded).toBe(10);
    expect(get("linear-random", false).hInit).toBe(4);
    expect(get("linear-random", true).hInit).toBe(5);
    expect(get("shared-labels", false).hInit).toBe(5);
    for (const row of r.rows) expect(row.cost).toBe(7);
  });

  it("the sweep carries its options, and the comparison runs as a worker job", () => {
    const sw = masSweep(satProblem({ preset: "key" }), [16], 20000, undefined, { strategy: "shared-labels", labelReduction: true });
    expect(sw.strategy).toBe("shared-labels");
    expect(sw.labelReduction).toBe(true);
    const j = runPlanJob({ kind: "mascompare", source: { preset: "key" }, bound: 16, seed: 1 });
    if (j.kind !== "mascompare") throw new Error("kind");
    expect(j.rows).toHaveLength(10);
    expect(j.hStar).toBe(6);
  });

  it("look-ahead: on road delivery it lifts h(start) above goal-first (5 vs 4 at N = 16; 7 = h* vs 6 at N = 256)", { timeout: 30000 }, () => {
    const p = satProblem({ cfg: { domain: "road", blocks: 3, balls: 2, locations: 5, trucks: 1, packages: 2 } });
    const at = (bound: number) => {
      const r = masCompare(p, bound, 20000, 1);
      return (s: string) => r.rows.find((x) => x.strategy === s && !x.labelReduction)!;
    };
    const a = at(16);
    expect([a("linear-goal").hInit, a("lookahead").hInit]).toEqual([4, 5]);
    expect([a("linear-goal").expanded, a("lookahead").expanded]).toEqual([19, 16]);
    expect(a("lookahead").trials).toBe(194);
    expect(a("linear-goal").trials).toBe(0);
    const b = at(256);
    expect([b("linear-goal").hInit, b("lookahead").hInit]).toEqual([6, 7]);
    // a higher h(start) is not fewer expansions: A* meets the heuristic at every other state too
    expect([b("linear-goal").expanded, b("lookahead").expanded]).toEqual([10, 16]);
  });

  it("look-ahead is greedy, one step deep: on Key and Door at N = 16 it ends lower than goal-first (5 vs 6 = h*)", () => {
    const r = masCompare(satProblem({ preset: "key" }), 16, 20000, 1);
    const get = (s: string) => r.rows.find((x) => x.strategy === s && !x.labelReduction)!;
    expect(get("linear-goal").hInit).toBe(6);
    expect(get("lookahead").hInit).toBe(5);
  });

  it("on 10 random two-handed-robot instances at N = 64, look-ahead saves expansions (33.4 against 38.7) but builds 6 times the abstract states", { timeout: 60000 }, () => {
    const cfg = { domain: "gripper" as const, blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 };
    const probs = Array.from({ length: 10 }, (_, i) => {
      const d = leagueInstance(cfg, i + 1);
      return { seed: i + 1, problem: toProblem(d, groundReachable(d)) };
    });
    const r = masLeague(probs, 64);
    expect(r.common).toBe(10);
    const by = Object.fromEntries(r.summary.map((x) => [x.variant, x]));
    const e = (k: string) => round(by[k].meanExpanded!, 1);
    expect([e("linear-goal"), e("lookahead"), e("lookahead-sampled")]).toEqual([38.7, 33.4, 33.4]);
    expect([Math.round(by["linear-goal"].meanBuilt), Math.round(by.lookahead.meanBuilt), Math.round(by["lookahead-sampled"].meanBuilt)]).toEqual([928, 6057, 5847]);
    // every strategy finds the same optimal cost on every instance
    for (const sd of probs) expect(new Set(r.rows.filter((x) => x.seed === sd.seed).map((x) => x.cost)).size).toBe(1);
  });

  it("the sampled look-ahead is seeded: the same seed builds the same abstraction", () => {
    const p = satProblem({ cfg: { domain: "road", blocks: 3, balls: 2, locations: 5, trucks: 1, packages: 2 } });
    const a = buildMas(p, 64, { strategy: "lookahead-sampled", seed: 3 });
    const b = buildMas(p, 64, { strategy: "lookahead-sampled", seed: 3 });
    expect(b.steps.map((x) => x.fact)).toEqual(a.steps.map((x) => x.fact));
    expect(b.hInit).toBe(a.hInit);
    expect(a.trials).toBeGreaterThan(0);
    expect(a.built).toBeGreaterThan(buildMas(p, 64).built);
  });

  it("every shrink strategy is admissible at every bound and exact with none", () => {
    for (const [name, p] of problems) {
      const exact = exactDistances(p);
      for (const shrink of SHRINK_STRATEGIES)
        for (const bound of [4, 16, Infinity]) {
          const m = buildMas(p, bound, { shrink, seed: 5 });
          for (const { state, h } of exact.values()) {
            const v = masValue(m, state);
            if (bound === Infinity) expect(v, `${name} ${shrink}`).toBe(h);
            else expect(v, `${name} ${shrink} N=${bound}`).toBeLessThanOrEqual(h);
          }
        }
    }
  });

  it("shrink strategies on 10 random robot instances at N = 64: goal distance 38.7 expansions, bisimulation alone 98.2, random groups 132.5 with h(start) = 0", { timeout: 60000 }, () => {
    const cfg = { domain: "gripper" as const, blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 };
    const probs = Array.from({ length: 10 }, (_, i) => {
      const d = leagueInstance(cfg, i + 1);
      return { seed: i + 1, problem: toProblem(d, groundReachable(d)) };
    });
    const r = masLeague(probs, 64, 20000, undefined, "shrink");
    const by = Object.fromEntries(r.summary.map((x) => [x.variant, x]));
    expect([round(by.h.meanExpanded!, 1), round(by.bisim.meanExpanded!, 1), round(by.random.meanExpanded!, 1)]).toEqual([38.7, 98.2, 132.5]);
    expect(by.random.meanRatio).toBe(0);
    expect(r.rows.every((x) => x.strategy === "linear-goal")).toBe(true);
    for (const sd of probs) expect(new Set(r.rows.filter((x) => x.seed === sd.seed).map((x) => x.cost)).size).toBe(1);
  });

  it("the per-step choice is admissible at every bound, records its choices, and reduces labels only on steps that shrink", () => {
    for (const [name, p] of problems) {
      const exact = exactDistances(p);
      for (const forcedThreshold of [0, 0.25, 1])
        for (const bound of [4, 16]) {
          const m = buildMas(p, bound, { perStep: true, forcedThreshold });
          expect(m.perStep).toBe(true);
          for (const { state, h } of exact.values()) expect(masValue(m, state), `${name} t=${forcedThreshold} N=${bound}`).toBeLessThanOrEqual(h);
          for (const st of m.steps) {
            expect(st.choice).toBeDefined();
            if (st.choice!.shrink !== null) expect(st.choice!.labels).toBe(true);
            if (!st.choice!.labels) expect(st.choice!.shrink).toBeNull();
            if (st.choice!.shrink === "bisim") expect(st.choice!.forced).toBeLessThanOrEqual(forcedThreshold);
            if (st.choice!.shrink === "h") expect(st.choice!.forced).toBeGreaterThan(forcedThreshold);
          }
        }
    }
  });

  it("per-step rules on 10 random robot instances at N = 64: labels only where shrinking keeps 37.6 expansions for a third less label work; bisimulation at 25% raises them to 43.9", { timeout: 60000 }, () => {
    const cfg = { domain: "gripper" as const, blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 };
    const probs = Array.from({ length: 10 }, (_, i) => {
      const d = leagueInstance(cfg, i + 1);
      return { seed: i + 1, problem: toProblem(d, groundReachable(d)) };
    });
    const r = masLeague(probs, 64, 20000, undefined, "step");
    expect(r.common).toBe(10);
    const by = Object.fromEntries(r.summary.map((x) => [x.variant, x]));
    const e = (k: string) => round(by[k].meanExpanded!, 1);
    expect([e("h"), e("h-labels"), e("step-10"), e("step-25")]).toEqual([38.7, 37.6, 37.6, 43.9]);
    expect(by.h.meanLabelWork).toBe(0);
    expect([Math.round(by["h-labels"].meanLabelWork), Math.round(by["step-10"].meanLabelWork)]).toEqual([29936, 20284]);
    const bis = (v: string) => r.rows.filter((x) => x.variant === v).reduce((a, x) => a + x.bisimShrinks, 0);
    expect([bis("step-10"), bis("step-25"), bis("step-spread")]).toEqual([2, 14, 0]);
    expect(e("step-spread")).toBe(37.6);
    for (const sd of probs) expect(new Set(r.rows.filter((x) => x.seed === sd.seed).map((x) => x.cost)).size).toBe(1);
  });

  it("the spread test is admissible, and picks bisimulation exactly when the limit is below the number of distinct h values", () => {
    for (const [name, p] of problems) {
      const exact = exactDistances(p);
      for (const bound of [4, 16]) {
        const m = buildMas(p, bound, { perStep: true, perStepTest: "spread" });
        for (const { state, h } of exact.values()) expect(masValue(m, state), `${name} N=${bound}`).toBeLessThanOrEqual(h);
        for (const st of m.steps) if (st.choice?.shrink) expect(st.choice.shrink === "bisim").toBe(st.choice.spread! > st.choice.limit!);
      }
    }
  });

  it("at N = 4 on the robot instances the spread test picks bisimulation on 28 of 180 shrinks and expands 98.2 against 122.4", { timeout: 60000 }, () => {
    const cfg = { domain: "gripper" as const, blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 };
    const probs = Array.from({ length: 10 }, (_, i) => {
      const d = leagueInstance(cfg, i + 1);
      return { seed: i + 1, problem: toProblem(d, groundReachable(d)) };
    });
    const r = masLeague(probs, 4, 20000, undefined, "step");
    const by = Object.fromEntries(r.summary.map((x) => [x.variant, x]));
    expect([round(by["h-labels"].meanExpanded!, 1), round(by["step-spread"].meanExpanded!, 1)]).toEqual([122.4, 98.2]);
    const rows = r.rows.filter((x) => x.variant === "step-spread");
    expect([rows.reduce((a, x) => a + x.bisimShrinks, 0), rows.reduce((a, x) => a + x.shrinks, 0)]).toEqual([28, 180]);
    expect(rows.every((x) => x.rule === "spread" && x.threshold === null)).toBe(true);
  });

  it("the one-step check is admissible and records the shrink it kept", () => {
    for (const [name, p] of problems) {
      const exact = exactDistances(p);
      for (const bound of [4, 16]) {
        const m = buildMas(p, bound, { perStep: true, perStepTest: "check", seed: 2 });
        for (const { state, h } of exact.values()) expect(masValue(m, state), `${name} N=${bound}`).toBeLessThanOrEqual(h);
        const shrunk = m.steps.filter((x) => x.choice?.limit !== undefined);
        for (const st of shrunk) expect(["h", "bisim"]).toContain(st.choice!.shrink);
        expect(m.trials).toBeGreaterThanOrEqual(shrunk.length);
      }
    }
  });

  it("the two-step check is admissible, records the shrink it kept and counts the losing product as built", () => {
    for (const [name, p] of problems) {
      const exact = exactDistances(p);
      for (const bound of [4, 16]) {
        const m = buildMas(p, bound, { perStep: true, perStepTest: "check2", seed: 2 });
        for (const { state, h } of exact.values()) expect(masValue(m, state), `${name} N=${bound}`).toBeLessThanOrEqual(h);
        const shrunk = m.steps.filter((x) => x.choice?.limit !== undefined);
        for (const st of shrunk) expect(["h", "bisim"]).toContain(st.choice!.shrink);
        expect(m.trials).toBe(shrunk.length);
        const plain = buildMas(p, bound, { perStep: true, perStepTest: "check", seed: 2 });
        if (shrunk.length) expect(m.built).toBeGreaterThan(plain.built);
      }
    }
  });

  it("checks scored on states along a cheapest plan: admissible, the plan search counted, the same as walks without a check", () => {
    for (const [name, p] of problems) {
      const exact = exactDistances(p);
      for (const test of ["check", "check2"] as const) {
        const m = buildMas(p, 4, { perStep: true, perStepTest: test, checkSamples: "plan", seed: 2 });
        for (const { state, h } of exact.values()) expect(masValue(m, state), `${name} ${test}`).toBeLessThanOrEqual(h);
        expect(m.sampleSearch, name).toBeGreaterThan(0);
      }
      // no check, no samples: the option changes nothing
      const a = buildMas(p, 4, { perStep: true, checkSamples: "plan", seed: 2 }),
        b = buildMas(p, 4, { perStep: true, seed: 2 });
      expect([a.sampleSearch, a.hInit, a.built]).toEqual([0, b.hInit, b.built]);
    }
  });

  it("a shrink plan forces the larger system's shrinks in order; masSearch counts every abstraction it builds and is admissible", () => {
    for (const [name, p] of problems) {
      const exact = exactDistances(p);
      const plain = buildMas(p, 4, { perStep: true, shrinkPlan: [], seed: 2 });
      const forced = buildMas(p, 4, { perStep: true, shrinkPlan: ["bisim", "bisim"], seed: 2 });
      const chosen = forced.steps.filter((x) => x.choice?.limit !== undefined).map((x) => x.choice!.shrink);
      expect(chosen.slice(0, 2), name).toEqual(chosen.length >= 2 ? ["bisim", "bisim"] : chosen.map(() => "bisim"));
      for (const c of chosen.slice(2)) expect(c).toBe("h");
      const m = masSearch(p, 4, 3, 2);
      for (const { state, h } of exact.values()) expect(masValue(m, state), name).toBeLessThanOrEqual(h);
      expect(m.combos).toBe(1 << Math.min(3, plain.steps.filter((x) => x.choice?.limit !== undefined).length));
      expect(m.built).toBeGreaterThanOrEqual(plain.built * (m.combos > 1 ? 2 : 1) - 1e-9);
      expect(masSearchOracle(p, 4, 3, 2).expanded).toBeLessThanOrEqual(astarExpanded(p, m));
    }
  });

  it("searching the first 4 shrinks on 10 random instances: road delivery at N = 4 still picks 95.0 though one of the 16 needs 84.5; the robot at N = 9 gains (58.6 against 69.3), the towers at N = 9 lose (29.3 against 27.6)", { timeout: 120000 }, () => {
    const probs = (domain: "blocks" | "gripper" | "road") => {
      const cfg = { domain, blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 };
      return Array.from({ length: 10 }, (_, i) => {
        const d = leagueInstance(cfg, i + 1);
        return { seed: i + 1, problem: toProblem(d, groundReachable(d)) };
      });
    };
    const mean = (xs: number[]) => round(xs.reduce((a, b) => a + b, 0) / xs.length, 1);
    const by = (domain: "blocks" | "gripper" | "road", N: number) => Object.fromEntries(masLeague(probs(domain), N, 20000, undefined, "step").summary.map((x) => [x.variant, round(x.meanExpanded!, 1)]));
    const r4 = by("road", 4);
    expect([r4["h-labels"], r4["step-search-4"]]).toEqual([86.6, 95]);
    expect(mean(probs("road").map(({ seed, problem }) => masSearchOracle(problem, 4, 4, seed).expanded))).toBe(84.5);
    const g9 = by("gripper", 9);
    expect([g9["step-check"], g9["step-search-4"]]).toEqual([69.3, 58.6]);
    const b9 = by("blocks", 9);
    expect([b9["step-check"], b9["step-search-4"]]).toEqual([27.6, 29.3]);
  });

  it("searching the first 4 shrinks scored by A* on sampled sub-problems: road delivery at N = 4 gets 84.7 (mean h: 95.0, best of 16: 84.5) and the towers at N = 4 85.8 (mean h: 110.8), at thousands of scoring expansions", { timeout: 180000 }, () => {
    const probs = (domain: "blocks" | "road") => {
      const cfg = { domain, blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 };
      return Array.from({ length: 10 }, (_, i) => {
        const d = leagueInstance(cfg, i + 1);
        return { seed: i + 1, problem: toProblem(d, groundReachable(d)) };
      });
    };
    const run = (domain: "blocks" | "road") => {
      const r = masLeague(probs(domain), 4, 20000, undefined, "step");
      const by = Object.fromEntries(r.summary.map((x) => [x.variant, round(x.meanExpanded!, 1)]));
      const work = r.rows.filter((x) => x.variant === "step-search-4-astar").reduce((a, x) => a + x.sampleSearch, 0) / 10;
      return { by, work };
    };
    const road = run("road");
    expect([road.by["step-search-4"], road.by["step-search-4-astar"]]).toEqual([95, 84.7]);
    expect(road.work).toBeGreaterThan(50 * road.by["step-search-4-astar"]);
    const towers = run("blocks");
    expect([towers.by["step-search-4"], towers.by["step-search-4-astar"]]).toEqual([110.8, 85.8]);
  });

  it("cheaper A* scoring: 2 sub-problems capped at 500 keep the towers at 86.9 for 3,649 scoring expansions, and the plan chosen on the first instance, reused, breaks even after 12 searches", { timeout: 120000 }, () => {
    const cfg = { domain: "blocks" as const, blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 };
    const probs = Array.from({ length: 10 }, (_, i) => {
      const d = leagueInstance(cfg, i + 1);
      return { seed: i + 1, problem: toProblem(d, groundReachable(d)) };
    });
    const r = masLeague(probs, 4, 20000, undefined, "step");
    const by = Object.fromEntries(r.summary.map((x) => [x.variant, round(x.meanExpanded!, 1)]));
    const work = (v: string) => Math.round(r.rows.filter((x) => x.variant === v).reduce((a, x) => a + x.sampleSearch, 0) / 10);
    expect([by.h, by["step-search-4-astar"], by["step-search-4-astar-2"], by["step-search-4-shared"]]).toEqual([123.9, 85.8, 86.9, 89.1]);
    expect([work("step-search-4-astar"), work("step-search-4-astar-2"), work("step-search-4-shared")]).toEqual([8295, 3649, 393]);
    // the shared rule pays its scoring on the first instance only, and that instance gets the full A*-scored choice
    const shared = r.rows.filter((x) => x.variant === "step-search-4-shared");
    expect(shared.slice(1).every((x) => x.sampleSearch === 0)).toBe(true);
    expect(shared[0].expanded).toBe(r.rows.find((x) => x.variant === "step-search-4-astar" && x.seed === 1)!.expanded);
    const breakEven = (v: string) => Math.ceil(work(v) / (r.summary.find((x) => x.variant === "h-labels")!.meanExpanded! - r.summary.find((x) => x.variant === v)!.meanExpanded!));
    expect([breakEven("step-search-4-astar"), breakEven("step-search-4-astar-2"), breakEven("step-search-4-shared")]).toEqual([218, 99, 12]);
  });

  it("a shrink plan voted on 3 training instances: on the towers at N = 4 it matches each held-out instance's own A*-scored search (58.6 against 87.1) and keeps a gain on 6-block towers (710.7 against 899.4)", { timeout: 180000 }, () => {
    const r = runPlanJob({ kind: "masvote", cfg: { domain: "blocks", blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 }, bound: 4 });
    if (r.kind !== "masvote") throw new Error("wrong job");
    expect(r.plans).toEqual([["h", "bisim", "h", "h"], ["h", "bisim", "bisim", "h"], ["h", "bisim", "h", "h"]]);
    expect(r.vote).toEqual(["h", "bisim", "h", "h"]);
    expect(r.largerCfg.blocks).toBe(6);
    expect(r.heldOut.map((x) => x.seed)).toEqual([4, 5, 6, 7, 8, 9, 10]);
    const mean = (xs: (number | null | undefined)[]) => round(xs.reduce((a: number, x) => a + (x as number), 0) / xs.length, 1);
    expect([mean(r.heldOut.map((x) => x.h)), mean(r.heldOut.map((x) => x.shared)), mean(r.heldOut.map((x) => x.own))]).toEqual([87.1, 58.6, 58.6]);
    expect([mean(r.larger.map((x) => x.h)), mean(r.larger.map((x) => x.shared))]).toEqual([899.4, 710.7]);
    expect(r.trainScoring).toBe(35322);
    // the robot at N = 64 votes goal distance everywhere, so the plan is the baseline itself
    const g = runPlanJob({ kind: "masvote", cfg: { domain: "gripper", blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 }, bound: 64 });
    if (g.kind !== "masvote") throw new Error("wrong job");
    expect(g.vote).toEqual(["h", "h", "h", "h"]);
    expect([...g.heldOut, ...g.larger].every((x) => x.shared === x.h)).toBe(true);
  });

  it("vote size: one training instance votes the same plan as five on the towers at N = 4, while five voters on the robot at N = 64 pick a bisimulation shrink that raises held-out expansions from 29.6 to 46.2", { timeout: 180000 }, () => {
    const run = (domain: "blocks" | "gripper", bound: number) => {
      const r = runPlanJob({ kind: "masvotesize", cfg: { domain, blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 }, bound });
      if (r.kind !== "masvotesize") throw new Error("wrong job");
      return { counts: r.rows.filter((x) => x.kind === "count"), weighted: r.rows.find((x) => x.kind === "weighted")!, transfer: r.rows.find((x) => x.kind === "transfer")! };
    };
    const { counts: towers, weighted: tw, transfer: tt } = run("blocks", 4);
    expect(towers.map((x) => x.n)).toEqual([1, 3, 5]);
    expect(towers.map((x) => x.vote.join(","))).toEqual(["h,bisim,h,h", "h,bisim,h,h", "h,bisim,h,h"]);
    expect(towers.map((x) => round(x.meanShared!, 1))).toEqual([30.2, 30.2, 30.2]);
    expect(round(towers[0].meanH!, 1)).toBe(43.6);
    // scoring grows with the voters; the 3-voter cost matches the masvote job's training cost
    expect(towers.map((x) => x.scoring)).toEqual([3928, 35322, 55026]);
    // weighting changes nothing here; the plan voted at N = 9 (goal distance everywhere) is the baseline at N = 4
    expect([round(tw.meanShared!, 1), tt.from, round(tt.meanShared!, 1)]).toEqual([30.2, 9, 43.6]);
    const { counts: robot, weighted: rw, transfer: rt } = run("gripper", 64);
    expect(robot.map((x) => x.vote.join(","))).toEqual(["", "h,h,h,h", "h,bisim,h,h"]);
    expect(robot.map((x) => round(x.meanShared!, 1))).toEqual([29.6, 29.6, 46.2]);
    // voters that found no gain weigh nothing, so weighting keeps the bad plan; the N = 4 plan is worse still at N = 64
    expect([rw.vote.join(","), round(rw.meanShared!, 1)]).toEqual(["h,bisim,h,h", 46.2]);
    expect([rt.from, round(rt.meanShared!, 1)]).toEqual([4, 57.8]);
  });

  it("weighting voters by their scored gain lets one voter decide: road at N = 4 goes from 76.2 to 85.4, and transferred plans hurt the towers from N = 4 to 9 (52.8 against 7.8)", { timeout: 180000 }, () => {
    const road = runPlanJob({ kind: "masvotesize", cfg: { domain: "road", blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 }, bound: 4 });
    if (road.kind !== "masvotesize") throw new Error("wrong job");
    const w = road.rows.find((x) => x.kind === "weighted")!;
    expect([w.vote.join(","), round(w.meanShared!, 1), round(w.meanH!, 1)]).toEqual(["bisim,bisim,h,h", 85.4, 76.2]);
    expect(road.rows.find((x) => x.kind === "count" && x.n === 5)!.vote.join(",")).toBe("h,h,h,h");
    const towers = runPlanJob({ kind: "masvotesize", cfg: { domain: "blocks", blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 }, bound: 9 });
    if (towers.kind !== "masvotesize") throw new Error("wrong job");
    const t = towers.rows.find((x) => x.kind === "transfer")!;
    expect([t.from, round(t.meanShared!, 1), round(t.meanH!, 1)]).toEqual([4, 52.8, 7.8]);
  });

  it("shrink choices keyed by the fact merged in: the robot at N = 4 gets 83.0 against 89.4 by position, and transfer from N = 4 to 9 hurts the towers less (27.4 against 52.8) but still more than goal distance (7.8)", { timeout: 180000 }, () => {
    const job = (domain: "blocks" | "gripper", bound: number) => {
      const r = runPlanJob({ kind: "masvotesize", cfg: { domain, blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 }, bound });
      if (r.kind !== "masvotesize") throw new Error("wrong job");
      const by = (k: string) => r.rows.find((x) => x.kind === k)!;
      return { by, count3: r.rows.find((x) => x.kind === "count" && x.n === 3)! };
    };
    const robot = job("gripper", 4);
    expect([round(robot.by("fact").meanShared!, 1), round(robot.count3.meanShared!, 1)]).toEqual([83, 89.4]);
    expect(Object.keys(robot.by("fact").byFact!).sort()).toEqual(["Ball(b4,RoomA)", "Free(Left)", "Robot(RoomA)"]);
    const towers = job("blocks", 9);
    expect([round(towers.by("fact-transfer").meanShared!, 1), round(towers.by("transfer").meanShared!, 1), round(towers.by("fact-transfer").meanH!, 1)]).toEqual([27.4, 52.8, 7.8]);
    // a fact plan with no bisimulation is goal distance itself
    expect(towers.by("fact").byFact).toEqual({});
    expect(towers.by("fact").meanShared).toBe(towers.by("fact").meanH);
  });

  it("shrink choices keyed by the whole merged set match fewer held-out steps, never agree across voters, and so vote goal distance everywhere", { timeout: 180000 }, () => {
    const job = (domain: "blocks" | "gripper" | "road", bound: number) => {
      const r = runPlanJob({ kind: "masvotesize", cfg: { domain, blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 }, bound });
      if (r.kind !== "masvotesize") throw new Error("wrong job");
      return (k: string) => r.rows.find((x) => x.kind === k)!;
    };
    const cases = [["blocks", 9, "46%"], ["gripper", 4, "58%"], ["road", 4, "15%"]] as const;
    for (const [domain, bound, share] of cases) {
      const by = job(domain, bound);
      for (const k of ["set", "set-transfer"]) {
        expect(by(k).bySet).toEqual({});
        expect(by(k).meanShared).toBe(by(k).meanH);
      }
      expect(`${Math.round(100 * by("set").matched!)}%`).toBe(share);
      expect(by("set").matched!).toBeLessThan(by("fact").matched!);
    }
  });

  it("shrink choices keyed by fact and depth sit between fact and set keys: best on the robot at N = 9, safe on the towers' transfer, not on the robot's", { timeout: 300000 }, () => {
    const job = (domain: "blocks" | "gripper", bound: number) => {
      const r = runPlanJob({ kind: "masvotesize", cfg: { domain, blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 }, bound });
      if (r.kind !== "masvotesize") throw new Error("wrong job");
      return (k: string) => r.rows.find((x) => x.kind === k)!;
    };
    const v = (row: { meanShared: number | null }) => round(row.meanShared!, 1);
    const r9 = job("gripper", 9);
    expect([v(r9("depth")), v(r9("fact")), round(r9("depth").meanH!, 1), v(r9("depth-transfer"))]).toEqual([48.4, 49.6, 52.4, 70.8]);
    const r4 = job("gripper", 4);
    expect([v(r4("depth")), v(r4("fact")), v(r4("set"))]).toEqual([89.8, 83, 107.8]);
    const t9 = job("blocks", 9);
    expect([v(t9("depth-transfer")), v(t9("fact-transfer"))]).toEqual([7.8, 27.4]);
    // reach: between the set key and the fact key
    for (const by of [r9, r4, t9]) {
      expect(by("depth").matched!).toBeGreaterThan(by("set").matched!);
      expect(by("depth").matched!).toBeLessThanOrEqual(by("fact").matched!);
    }
    // every depth key is the step's fact and the size of its merged set
    expect(Object.keys(r4("depth").byDepth!).every((k) => /@\d+$/.test(k))).toBe(true);
  });

  it("the stump trainer scores by balanced accuracy and falls back to the constant rule", () => {
    const f = (forced: number) => ({ forced, logProduct: 4, ratio: 2 });
    // a clean split on forced
    const clean = trainStump([{ features: f(0.1), shrink: "h" }, { features: f(0.2), shrink: "h" }, { features: f(0.8), shrink: "bisim" }]);
    expect(clean.stump).toEqual({ feature: "forced", threshold: 0.5, below: "h", above: "bisim" });
    expect(clean.balanced).toBe(1);
    // one label only: the constant rule
    const flat = trainStump([{ features: f(0.1), shrink: "h" }, { features: f(0.9), shrink: "h" }]);
    expect(flat.stump.threshold).toBe(Infinity);
    expect([flat.stump.below, flat.stump.above]).toEqual(["h", "h"]);
  });

  it("a stump on step features finds no useful split: none on the towers and road, a degenerate one that hurts the robot at N = 9 and 64", { timeout: 300000 }, () => {
    const job = (domain: "blocks" | "gripper" | "road", bound: number) => {
      const r = runPlanJob({ kind: "masvotesize", cfg: { domain, blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 }, bound });
      if (r.kind !== "masvotesize") throw new Error("wrong job");
      return (k: string) => r.rows.find((x) => x.kind === k)!;
    };
    for (const [d, b] of [["blocks", 4], ["road", 4]] as const) {
      const s = job(d, b)("stump");
      expect(s.stump!.threshold).toBe(Infinity);
      expect(s.meanShared).toBe(s.meanH);
    }
    const r9 = job("gripper", 9);
    expect([round(r9("stump").meanShared!, 1), round(r9("stump").meanH!, 1)]).toEqual([85.4, 52.4]);
    expect(r9("stump").stump!.feature).toBe("forced");
    expect(round(job("gripper", 4)("stump-transfer").meanShared!, 1)).toBe(85.4);
  });

  it("a stump chosen by training expansions never loses at its own bound but does not transfer between bounds", { timeout: 300000 }, () => {
    const job = (domain: "blocks" | "gripper" | "road", bound: number) => {
      const r = runPlanJob({ kind: "masvotesize", cfg: { domain, blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 }, bound });
      if (r.kind !== "masvotesize") throw new Error("wrong job");
      return (k: string) => r.rows.find((x) => x.kind === k)!;
    };
    const v = (row: { meanShared: number | null }) => round(row.meanShared!, 1);
    const r4 = job("gripper", 4);
    expect([r4("stump-exp").stump!.below, r4("stump-exp").stump!.threshold]).toEqual(["bisim", Infinity]);
    expect([v(r4("stump-exp")), round(r4("stump-exp").meanH!, 1)]).toEqual([85.4, 107.8]);
    expect(r4("stump-exp").stumpExp).toEqual({ total: 511, constant: 609, tried: 2 });
    const r64 = job("gripper", 64);
    expect([v(r64("stump-exp")), v(r64("stump-exp-transfer")), round(r64("stump-exp").meanH!, 1)]).toEqual([29.6, 76.2, 29.6]);
    expect(r64("stump-exp").stumpExp!.tried).toBe(26);
    const t9 = job("blocks", 9);
    expect([v(t9("stump-exp")), v(t9("stump-exp-transfer"))]).toEqual([7.8, 41]);
    // at its own bound the rule is never worse than goal distance on these instances
    for (const by of [r4, r64, t9, job("road", 4)]) expect(by("stump-exp").meanShared!).toBeLessThanOrEqual(by("stump-exp").meanH!);
  });

  it("a rule chosen at two bounds is harmless at a larger third bound, hurts at one between them, and misses the gain at a smaller one", { timeout: 300000 }, () => {
    const job = (domain: "blocks" | "gripper" | "road") => {
      const r = runPlanJob({ kind: "masbounds", cfg: { domain, blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 } });
      if (r.kind !== "masbounds") throw new Error("wrong job");
      return (test: number, train: string, set: "step" | "bound" = "step") => r.rows.find((x) => x.featureSet === set && x.testBound === test && x.trainBounds.join("+") === train)!;
    };
    const v = (row: { meanShared: number | null; meanH: number | null }) => [round(row.meanShared!, 1), round(row.meanH!, 1)];
    for (const [d, n64, n9, single64] of [["gripper", 29.6, [85.4, 52.4], 76.2], ["blocks", 5.4, [41, 7.8], 41]] as const) {
      const by = job(d);
      expect(v(by(64, "4+9"))).toEqual([n64, n64]);
      expect(round(by(64, "4").meanShared!, 1)).toBe(single64);
      expect(v(by(9, "4+64"))).toEqual(n9);
      expect(by(9, "4+64").stump.feature).toBe("logProduct");
      expect(by(4, "9+64").stump.threshold).toBe(Infinity);
      expect(by(4, "9+64").meanShared).toBe(by(4, "9+64").meanH);
      // two features that know the bound change nothing: the same results at every left-out bound
      for (const [tb, tr] of [[4, "9+64"], [9, "4+64"], [64, "4+9"]] as const) {
        expect(by(tb, tr, "bound").meanShared).toBe(by(tb, tr).meanShared);
        expect(by(tb, tr, "bound").tried).toBeGreaterThan(by(tb, tr).tried);
      }
    }
    // road: goal distance everywhere
    const road = job("road");
    for (const t of [4, 9, 64]) for (const tr of [[4, 9, 64].filter((b) => b !== t).join("+")]) expect(road(t, tr).meanShared).toBe(road(t, tr).meanH);
  });

  it("stump candidates start with the two constant rules and take at most four thresholds per feature", () => {
    const ex = Array.from({ length: 10 }, (_, i) => ({ features: { forced: i / 10, logProduct: 5, ratio: 1 + i } }));
    const c = stumpCandidates(ex);
    expect(c.slice(0, 2).map((x) => [x.below, x.above, x.threshold])).toEqual([["h", "h", Infinity], ["bisim", "bisim", Infinity]]);
    // logProduct has one value: no split; forced and ratio: four thresholds × two directions each
    expect(c.length).toBe(2 + 2 * 4 * 2);
    expect(c.filter((x) => x.feature === "logProduct" && Number.isFinite(x.threshold))).toEqual([]);
  });

  it("depth keys name the fact and the number of facts merged", () => {
    const d = leagueInstance({ domain: "gripper", blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 }, 1);
    const m = buildMas(toProblem(d, groundReachable(d)), 4, { perStep: true, shrinkPlan: [], seed: 1 });
    for (const st of m.steps) expect(st.depth).toBe(`${st.fact}@${st.set!.split("+").length}`);
    const key = Object.keys(shrinksByDepth(m))[0];
    const again = buildMas(toProblem(d, groundReachable(d)), 4, { perStep: true, seed: 1, shrinkByDepth: { [key]: "bisim" } });
    expect(again.steps.find((st) => st.depth === key)!.choice!.shrink).toBe("bisim");
  });

  it("a set-keyed plan applies its shrink only when exactly that set is merged", () => {
    const d = leagueInstance({ domain: "blocks", blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 }, 1);
    const p = toProblem(d, groundReachable(d));
    const m = buildMas(p, 4, { perStep: true, shrinkPlan: [], seed: 1 });
    const shrinking = m.steps.filter((st) => st.choice?.limit !== undefined && st.choice.shrink);
    expect(shrinking.length).toBeGreaterThan(0);
    for (const st of m.steps) expect(st.set!.split("+")).toContain(st.fact);
    const key = shrinking[0].set!;
    const withSet = buildMas(p, 4, { perStep: true, seed: 1, shrinkBySet: { [key]: "bisim" } });
    expect(withSet.steps.find((st) => st.set === key)!.choice!.shrink).toBe("bisim");
    for (const st of withSet.steps) if (st.set !== key && st.choice?.limit !== undefined && st.choice.shrink) expect(st.choice.shrink).toBe("h");
    expect(shrinksBySet(withSet)[key]).toBe("bisim");
  });

  it("a fact-keyed plan applies the chosen shrink when its fact is merged in, and is admissible", () => {
    const d = leagueInstance({ domain: "gripper", blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 }, 2);
    const p = toProblem(d, groundReachable(d));
    const m = masSearch(p, 4, 4, 2, "astar");
    const again = buildMas(p, 4, { perStep: true, shrinkByFact: shrinksByFact(m), seed: 2 });
    // replaying the facts' choices rebuilds the same abstraction
    expect(again.steps.map((x) => x.after)).toEqual(m.steps.map((x) => x.after));
    expect(again.hInit).toBe(m.hInit);
  });

  it("A*-scored search stays admissible, and mean-h scoring spends no scoring expansions", () => {
    for (const [name, p] of problems) {
      const exact = exactDistances(p);
      const m = masSearch(p, 4, 2, 3, "astar");
      for (const { state, h } of exact.values()) expect(masValue(m, state), name).toBeLessThanOrEqual(h);
      if (m.combos > 1) expect(m.scoreExpanded, name).toBeGreaterThanOrEqual(0);
      expect(masSearch(p, 4, 2, 3).scoreExpanded).toBe(0);
    }
  });

  it("plan-state check on 10 random instances: road delivery at N = 4 makes the same choices as with walks (95.0 against 86.6); the robot at N = 9 does slightly worse (71.7 against 69.3)", { timeout: 60000 }, () => {
    const league = (domain: "gripper" | "road", N: number) => {
      const cfg = { domain, blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 };
      const probs = Array.from({ length: 10 }, (_, i) => {
        const d = leagueInstance(cfg, i + 1);
        return { seed: i + 1, problem: toProblem(d, groundReachable(d)) };
      });
      return masLeague(probs, N, 20000, undefined, "step");
    };
    const r4 = league("road", 4);
    const by4 = Object.fromEntries(r4.summary.map((x) => [x.variant, round(x.meanExpanded!, 1)]));
    expect([by4["h-labels"], by4["step-check"], by4["step-check-plan"]]).toEqual([86.6, 95, 95]);
    const bis = (r: typeof r4, v: string) => r.rows.filter((x) => x.variant === v).map((x) => x.bisimShrinks);
    expect(bis(r4, "step-check-plan")).toEqual(bis(r4, "step-check"));
    expect(round(r4.rows.filter((x) => x.variant === "step-check-plan").reduce((a, x) => a + x.sampleSearch, 0) / 10, 1)).toBe(140.7);
    const g9 = Object.fromEntries(league("gripper", 9).summary.map((x) => [x.variant, round(x.meanExpanded!, 1)]));
    expect([g9["step-check"], g9["step-check-plan"]]).toEqual([69.3, 71.7]);
  });

  it("one-step check on 10 random instances: repairs the spread rule at N = 9 (towers 27.6 against 43.2) but keeps road delivery's loss at N = 4 (95.0 against 86.6); the two-step check makes the same choices there at about twice the states built", { timeout: 60000 }, () => {
    const league = (domain: "blocks" | "road", N: number) => {
      const cfg = { domain, blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 };
      const probs = Array.from({ length: 10 }, (_, i) => {
        const d = leagueInstance(cfg, i + 1);
        return { seed: i + 1, problem: toProblem(d, groundReachable(d)) };
      });
      const sum = masLeague(probs, N, 20000, undefined, "step").summary;
      return { ...Object.fromEntries(sum.map((x) => [x.variant, round(x.meanExpanded!, 1)])), built: Object.fromEntries(sum.map((x) => [x.variant, round(x.meanBuilt, 1)])) } as Record<string, number> & { built: Record<string, number> };
    };
    const b9 = league("blocks", 9);
    expect([b9["h-labels"], b9["step-spread"], b9["step-check"], b9["step-check2"]]).toEqual([27.6, 43.2, 27.6, 27.6]);
    expect([b9.built["step-check"], b9.built["step-check2"]]).toEqual([226.6, 441.4]);
    const r4 = league("road", 4);
    expect([r4["h-labels"], r4["step-spread"], r4["step-check"], r4["step-check2"]]).toEqual([86.6, 95, 95, 95]);
    expect([r4.built["step-check"], r4.built["step-check2"]]).toEqual([124, 200]);
  });
});
