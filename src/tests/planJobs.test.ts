import { describe, expect, it } from "vitest";
import { buildSchemaDomain, runPlanJob, type SchemaConfig } from "@/lib/simulation/planJobs";
import { liftedMutexLevel, liftedPlan } from "@/lib/algorithms/schemas";
import { satisfiesGoal, simulatePlan } from "@/lib/algorithms/planning";

const tower4: SchemaConfig = { domain: "blocks", blocks: 4, balls: 4, locations: 8, trucks: 2, packages: 3 };
const road6: SchemaConfig = { domain: "road", blocks: 6, balls: 4, locations: 6, trucks: 2, packages: 3 };

describe("schema planning jobs (what the background worker runs)", () => {
  it("rebuild the same domain from plain data, so results match a direct call", () => {
    const d = buildSchemaDomain(road6);
    const r = runPlanJob({ kind: "plan", cfg: road6, mode: "lifted", strategy: "astar-hff", cap: 2000, ffRule: "ff" });
    if (r.kind !== "plan") throw new Error("wrong kind");
    expect(r.run.plan!.map((a) => a.name)).toEqual(liftedPlan(d, "astar-hff", 2000, "ff").plan!.map((a) => a.name));
    expect(satisfiesGoal(new Set(simulatePlan(d.init, r.run.plan!).at(-1)), d.goal)).toBe(true);
    expect(r.run.ms).toBeGreaterThanOrEqual(0);
  });

  it("ground and lifted runs of the same optimal strategy give plans of equal length", () => {
    const g = runPlanJob({ kind: "plan", cfg: tower4, mode: "ground", strategy: "astar-hmax", cap: 2000, ffRule: "first" });
    const l = runPlanJob({ kind: "plan", cfg: tower4, mode: "lifted", strategy: "astar-hmax", cap: 2000, ffRule: "first" });
    if (g.kind !== "plan" || l.kind !== "plan") throw new Error("wrong kind");
    expect(g.run.plan!.length).toBe(4);
    expect(l.run.plan!.length).toBe(4);
    expect(g.run.work).toBe(g.run.expanded * g.run.instantiated);
  });

  it("compute the GraphPlan level and the accuracy report", () => {
    const lv = runPlanJob({ kind: "level", cfg: tower4 });
    if (lv.kind !== "level") throw new Error("wrong kind");
    expect(lv.level).toBe(liftedMutexLevel(buildSchemaDomain(tower4), buildSchemaDomain(tower4).init));
    expect(lv.mutex).toBeGreaterThan(0);
    const acc = runPlanJob({ kind: "accuracy", cfg: tower4, withLevel: true, maxExpanded: 2000 });
    if (acc.kind !== "accuracy") throw new Error("wrong kind");
    expect(acc.report.plan!.length).toBe(4);
    expect(acc.report.rows[0]).toMatchObject({ step: 0, remaining: 4, hffFirst: 5, hffFF: 4 });
  });

  it("report a truncated search without a ground truth", () => {
    const acc = runPlanJob({ kind: "accuracy", cfg: road6, withLevel: false, maxExpanded: 3 });
    if (acc.kind !== "accuracy") throw new Error("wrong kind");
    expect(acc.report.plan).toBeNull();
    expect(acc.report.truncated).toBe(true);
    expect(acc.report.rows).toEqual([]);
  });
});
