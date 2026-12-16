import { describe, expect, it } from "vitest";
import { analyzeHeuristic, emptyGrid, gridHeuristic, gridToGraph, runSearch, trueCostToGoal, type SearchGraph, cellId } from "@/lib/algorithms/search";

const N = (id: string, x = 0, y = 0) => ({ id, x, y });
// S—A—G costs 10+10 ; S—B—C—G costs 1+1+1
const weighted: SearchGraph = {
  nodes: [N("S"), N("A"), N("B"), N("C"), N("G")],
  edges: [
    { from: "S", to: "A", cost: 10 },
    { from: "A", to: "G", cost: 10 },
    { from: "S", to: "B", cost: 1 },
    { from: "B", to: "C", cost: 1 },
    { from: "C", to: "G", cost: 1 },
  ],
};
const last = <T,>(xs: T[]) => xs[xs.length - 1];
const base = { graph: weighted, start: "S", goal: "G", heuristic: {}, mode: "graph" as const };

describe("search", () => {
  it("BFS finds a minimum-edge path in an unweighted sense", () => {
    const s = last(runSearch({ ...base, algorithm: "bfs" })).state;
    expect(s.status).toBe("found");
    expect(s.solution).toEqual(["S", "A", "G"]);
  });
  it("UCS finds the minimum-cost path with nonnegative costs", () => {
    const s = last(runSearch({ ...base, algorithm: "ucs" })).state;
    expect(s.solution).toEqual(["S", "B", "C", "G"]);
    expect(s.solutionCost).toBe(3);
  });
  it("A* agrees with UCS with an admissible, consistent heuristic", () => {
    const h = trueCostToGoal(weighted, "G");
    const rep = analyzeHeuristic(weighted, "G", h);
    expect(rep.admissible && rep.consistent).toBe(true);
    const a = last(runSearch({ ...base, algorithm: "astar", heuristic: h })).state;
    expect(a.solutionCost).toBe(3);
  });
  it("A* with an inadmissible heuristic can return a suboptimal solution", () => {
    const h = { S: 0, A: 0, B: 100, C: 100, G: 0 };
    expect(analyzeHeuristic(weighted, "G", h).admissible).toBe(false);
    const a = last(runSearch({ ...base, algorithm: "astar", heuristic: h })).state;
    expect(a.solutionCost).toBe(20);
  });
  it("A* reopens a node when an inconsistent heuristic is used", () => {
    // classic inconsistent example: h(B) is large so A is closed via a worse path first
    const g: SearchGraph = {
      nodes: [N("S"), N("A"), N("B"), N("G")],
      edges: [
        { from: "S", to: "A", cost: 4 },
        { from: "S", to: "B", cost: 1 },
        { from: "B", to: "A", cost: 1 },
        { from: "A", to: "G", cost: 5 },
      ],
    };
    const h = { S: 0, A: 1, B: 5, G: 0 }; // admissible (h*(B)=6) but inconsistent on B→A
    const rep = analyzeHeuristic(g, "G", h);
    expect(rep.admissible).toBe(true);
    expect(rep.consistent).toBe(false);
    const withReopen = last(runSearch({ graph: g, start: "S", goal: "G", heuristic: h, mode: "graph", algorithm: "astar", allowReopen: true })).state;
    expect(withReopen.solutionCost).toBe(7);
    expect(withReopen.reopened).toBeGreaterThan(0);
    const noReopen = last(runSearch({ graph: g, start: "S", goal: "G", heuristic: h, mode: "graph", algorithm: "astar", allowReopen: false })).state;
    expect(noReopen.solutionCost).toBe(9);
  });
  it("reports failure for an unreachable goal", () => {
    const g: SearchGraph = { nodes: [N("S"), N("A"), N("G")], edges: [{ from: "S", to: "A", cost: 1 }] };
    for (const algorithm of ["bfs", "dfs", "ucs", "greedy", "astar"] as const) {
      expect(last(runSearch({ graph: g, start: "S", goal: "G", heuristic: {}, mode: "graph", algorithm })).state.status).toBe("failed");
    }
  });
  it("tree-search DFS can loop forever on a cyclic graph (budget stop)", () => {
    const g: SearchGraph = {
      nodes: [N("S"), N("A"), N("G")],
      edges: [
        { from: "S", to: "A", cost: 1 },
        { from: "A", to: "S", cost: 1 },
        { from: "S", to: "G", cost: 1 },
      ],
      directed: true,
    };
    const s = last(runSearch({ graph: g, start: "S", goal: "G", heuristic: {}, mode: "tree", algorithm: "dfs", maxExpansions: 50 })).state;
    expect(s.status).toBe("limit");
  });
  it("grid A* with Manhattan distance matches UCS cost, expanding no more nodes", () => {
    const grid = emptyGrid(8, 10);
    for (let r = 1; r < 7; r++) grid.cells[r][5] = "wall";
    grid.cells[0][3] = "mud";
    const graph = gridToGraph(grid);
    const start = cellId(...grid.start), goal = cellId(...grid.goal);
    const ucs = last(runSearch({ graph, start, goal, heuristic: {}, mode: "graph", algorithm: "ucs" })).state;
    const astar = last(runSearch({ graph, start, goal, heuristic: gridHeuristic(grid, "manhattan"), mode: "graph", algorithm: "astar" })).state;
    expect(astar.solutionCost).toBe(ucs.solutionCost);
    expect(astar.expanded).toBeLessThanOrEqual(ucs.expanded);
  });
  it("playback frames are immutable snapshots", () => {
    const frames = runSearch({ ...base, algorithm: "ucs" });
    expect(frames[0].state.frontier.length).toBe(1);
    expect(frames[0].state.expanded).toBe(0);
    expect(frames.map((f) => f.step)).toEqual(frames.map((_, i) => i));
  });
});
