import { describe, expect, it } from "vitest";
import { jobRuns, runJob } from "@/lib/simulation/metaJobs";
import { runBatch, runSweep, runSweep2 } from "@/lib/algorithms/metareasoning";

const ep = { size: 16, wallDensity: 0.12, reliability: 0.5, globalInfo: 0.7, radius: 2 };
const ap = { budget: 200, metaFrequency: 10, metaCost: 1, switchCost: 10 };
const seeds = Array.from({ length: 23 }, (_, i) => i + 1);

describe("meta-reasoning jobs (worker and main-thread fallback)", () => {
  it("splitting a batch into chunks gives exactly the same rows", () => {
    const progress: number[] = [];
    const r = runJob({ kind: "batch", seeds, ep, ap }, (d) => progress.push(d));
    expect(r).toEqual({ kind: "batch", rows: runBatch(seeds, ep, ap) });
    expect(progress).toEqual([30, 60, 69]);
  });
  it("one- and two-factor sweeps run value by value but match the direct computation", () => {
    const s = runJob({ kind: "sweep", param: "metaCost", values: [0, 4], seeds: seeds.slice(0, 5), ep, ap });
    expect(s).toEqual({ kind: "sweep", points: runSweep("metaCost", [0, 4], seeds.slice(0, 5), ep, ap) });
    const job = { kind: "sweep2" as const, paramA: "reliability" as const, valuesA: [0.1, 0.9], paramB: "switchCost" as const, valuesB: [0, 20], seeds: seeds.slice(0, 4), ep, ap };
    const progress: [number, number][] = [];
    const s2 = runJob(job, (d, t) => progress.push([d, t]));
    expect(s2).toEqual({ kind: "sweep2", cells: runSweep2("reliability", [0.1, 0.9], "switchCost", [0, 20], seeds.slice(0, 4), ep, ap) });
    expect(jobRuns(job)).toBe(4 * 3 * 2 * 2);
    expect(progress.at(-1)).toEqual([48, 48]);
  });
});
