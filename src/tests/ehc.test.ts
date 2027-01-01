import { describe, expect, it } from "vitest";
import { droneProblem, ehc, ehcRows, fuelProblem, relaxedInfo } from "@/lib/algorithms/ehc";
import { apply, packageDelivery, simulatePlan, satisfiesGoal } from "@/lib/algorithms/planning";
import { EHC_RECORDED } from "@/labs/planning/EhcPanel";

const names = (xs: { name: string }[]) => xs.map((a) => a.name).sort();

describe("enforced hill-climbing", () => {
  it("helpful actions in the delivery problem: the actions that start the relaxed plan", () => {
    const p = packageDelivery();
    const s = new Set(["Truck(A)", "InTruck(P1)", "Pkg(P2,A)"]);
    const info = relaxedInfo(p, s);
    expect(info.h).toBe(4);
    expect(info.g1).toEqual(["InTruck(P2)", "Truck(B)"]);
    expect(names(info.helpful)).toEqual(["Drive(A→B)", "Load(P2@A)"]);
  });

  it("Refuel is never helpful on the fuel line, so pruned hill-climbing gets stuck at the start", () => {
    const p = fuelProblem(3, 1, 3);
    const info = relaxedInfo(p, new Set(p.init));
    expect(info.h).toBe(3);
    expect(names(info.helpful)).toEqual(["Drive(S,M1,f1)"]);
    const r = ehc(p, true);
    expect(r.stuck).toBe(true);
    expect(r.episodes).toHaveLength(1);
    expect(r.episodes[0].missed).toEqual({ path: ["Refuel(f1)", "Drive(S,M1,f2)"], action: "Refuel(f1)", to: 2 });
    const all = ehc(p, false);
    expect(all.stuck).toBe(false);
    expect(all.plan).toHaveLength(9);
  });

  it("unpruned hill-climbing can commit to a dead end that h_FF does not see", () => {
    const r = ehc(droneProblem(), false);
    expect(r.episodes[0].path).toEqual(["Fly(B,L,c2)"]);
    expect(r.episodes[1]).toMatchObject({ from: 2, to: null });
    expect(r.stuck).toBe(true);
    expect(r.plan).toHaveLength(3);
  });

  it("every plan returned reaches the goal", () => {
    for (const p of [fuelProblem(4, 1, 4), fuelProblem(4, 2, 4), droneProblem(), packageDelivery()])
      for (const helpful of [true, false]) {
        const r = ehc(p, helpful);
        const states = simulatePlan(p.init, r.plan!);
        expect(satisfiesGoal(new Set(states[states.length - 1]), p.goal)).toBe(true);
        let s = new Set(p.init);
        for (const a of r.plan!) s = apply(s, a);
        expect(satisfiesGoal(s, p.goal)).toBe(true);
      }
  });

  it("the recorded table matches a fresh run", () => {
    expect(ehcRows()).toEqual(EHC_RECORDED);
  });
});
