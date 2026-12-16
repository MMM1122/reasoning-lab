import { describe, expect, it } from "vitest";
import { euclidHeuristic, runSearch } from "@/lib/algorithms/search";
import { GRAPH_PRESETS } from "@/data/presets/search";
import { runEngine, type SimulationEngine } from "@/lib/simulation/types";
import { stashReopen, takeReopen } from "@/store/notebook";

describe("simulation playback", () => {
  it("frames are immutable snapshots: replaying from any index (reset, step back) gives identical states", () => {
    const p = GRAPH_PRESETS[0];
    const cfg = { graph: p.graph, start: p.start, goal: p.goal, algorithm: "astar" as const, heuristic: p.heuristic ?? euclidHeuristic(p.graph, p.goal, 10), mode: "graph" as const };
    const a = runSearch(cfg);
    const snapshot = JSON.stringify(a);
    const b = runSearch(cfg);
    expect(JSON.stringify(b)).toBe(snapshot); // reset = recompute gives the same run
    // stepping forward must not mutate earlier frames
    for (let i = 1; i < a.length; i++) expect(a[i - 1].state).not.toBe(a[i].state);
    expect(JSON.stringify(a)).toBe(snapshot);
    a.forEach((f, i) => expect(f.step).toBe(i));
  });

  it("runEngine stops at completion and respects the safety cap", () => {
    const counter: SimulationEngine<number, number> = { initialize: (c) => c, next: (s) => s + 1, isComplete: (s) => s >= 5 };
    expect(runEngine(counter, 0)).toEqual([0, 1, 2, 3, 4, 5]);
    const never: SimulationEngine<number, number> = { initialize: () => 0, next: (s) => s + 1, isComplete: () => false };
    expect(runEngine(never, 0, 50)).toHaveLength(50);
  });
});

describe("saved experiments", () => {
  it("a configuration stashed by the notebook is reopened exactly once by its lab", () => {
    const store = new Map<string, string>();
    const sessionStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    (globalThis as unknown as { window: unknown }).window = { sessionStorage };
    const cfg = { preset: "delivery", strategy: "greedy", nested: { a: [1, 2, 3] } };
    stashReopen("planning", cfg);
    expect(takeReopen("mdp")).toBeNull();
    expect(takeReopen("planning")).toEqual(cfg);
    expect(takeReopen("planning")).toBeNull();
    delete (globalThis as unknown as { window?: unknown }).window;
  });
});
