import { describe, expect, it } from "vitest";
import { analyzeHeuristic, emptyGrid, gridHeuristic, gridToGraph, runSearch, trueCostToGoal, type SearchGraph, cellId, bfsGenerated, iddfsGenerated, frontierGrowth, uniformTree, pathCost } from "@/lib/algorithms/search";
import { GRAPH_PRESETS } from "@/data/presets/search";
import { andOrSearch, ND_PRESETS, optimisticLength, parseNd, planStats, policyReach, strongCyclic, strongLevels, type NdProblem, type Plan } from "@/lib/algorithms/andOr";
import { ANDOR_RECORDED } from "@/labs/search/AndOrLab";
import { mulberry32 } from "@/lib/random/rng";
import { astar8, effectiveBranching, GOAL8, manhattan, misplaced, neighbours8, PUZZLE8_HEURISTICS, puzzleSet, puzzleTable } from "@/lib/algorithms/puzzle8";
import { SMA_RECORDED, smaTable, smastar8 } from "@/lib/algorithms/smastar";
import { ida8, MEMORY_DEPTHS, MEMORY_RECORDED, memoryTable, RBFS_BOARDS, rbfs8, type RbfsEvent } from "@/lib/algorithms/rbfs";
import { PUZZLE8_RECORDED, PUZZLE8_SET } from "@/labs/search/EightPuzzle";
import { initialH, LRTA_GRIDS, runLrta, shortestLength } from "@/lib/algorithms/lrta";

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
    for (const algorithm of ["bfs", "dfs", "ucs", "greedy", "astar", "iddfs", "idastar", "bibfs"] as const) {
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
  it("iterative deepening finds a minimum-edge path, like BFS, on the presets and on random graphs", () => {
    const edges = (x: string[] | null) => (x ? x.length - 1 : null);
    const cases: { graph: SearchGraph; start: string; goal: string }[] = GRAPH_PRESETS.map((p) => ({ graph: p.graph, start: p.start, goal: p.goal }));
    const rng = mulberry32(90);
    for (let k = 0; k < 40; k++) {
      const n = 6 + Math.floor(rng() * 6);
      const nodes = Array.from({ length: n }, (_, i) => N(`n${i}`));
      const es: SearchGraph["edges"] = [];
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (rng() < 0.3) es.push({ from: `n${i}`, to: `n${j}`, cost: 1 + Math.floor(rng() * 5) });
      cases.push({ graph: { nodes, edges: es }, start: "n0", goal: `n${n - 1}` });
    }
    let found = 0;
    for (const c of cases) {
      const bfs = last(runSearch({ ...c, heuristic: {}, mode: "graph", algorithm: "bfs", maxExpansions: 5000 })).state;
      const id = last(runSearch({ ...c, heuristic: {}, mode: "graph", algorithm: "iddfs", maxExpansions: 5000 })).state;
      expect(id.status).toBe(bfs.status);
      expect(edges(id.solution)).toBe(edges(bfs.solution));
      if (id.status === "found") found++;
    }
    expect(found).toBeGreaterThan(20);
    // it is not cost-optimal: on the weighted graph it returns the 2-edge path costing 20, not UCS's 3
    const w = last(runSearch({ ...base, algorithm: "iddfs" })).state;
    expect([w.solution, w.solutionCost, w.depthLimit]).toEqual([["S", "A", "G"], 20, 2]);
  });
  it("iterative deepening repeats shallow expansions but keeps a DFS-sized frontier", () => {
    // a complete binary tree of depth 5, goal at the last leaf
    const nodes = Array.from({ length: 63 }, (_, i) => N(`t${i}`));
    const edges = Array.from({ length: 62 }, (_, i) => ({ from: `t${Math.floor(i / 2)}`, to: `t${i + 1}`, cost: 1 }));
    const tree: SearchGraph = { nodes, edges, directed: true };
    const cfg = { graph: tree, start: "t0", goal: "t62", heuristic: {}, mode: "graph" as const, maxExpansions: 5000 };
    const bfs = last(runSearch({ ...cfg, algorithm: "bfs" })).state;
    const frames = runSearch({ ...cfg, algorithm: "iddfs" });
    const id = last(frames).state;
    expect(id.solution).toEqual(bfs.solution);
    // limit L expands the nodes above depth L: none, then 1, 3, 7, 15, and at limit 5 all 31 internal nodes before the last leaf
    expect(id.expanded).toBe(0 + 1 + 3 + 7 + 15 + 31);
    expect(bfs.expanded).toBe(62);
    expect(id.maxFrontier).toBe(6);
    expect(bfs.maxFrontier).toBe(32);
    expect(frames.filter((f) => f.explanation.startsWith("Depth limit") && f.explanation.includes("Restart")).length).toBe(5);
    expect(frames.every((f) => f.metrics.depthLimit === f.state.depthLimit)).toBe(true);
  });
  it("iterative deepening in tree mode stops on a cycle only at the budget when the goal is unreachable", () => {
    const g: SearchGraph = { nodes: [N("S"), N("A"), N("G")], edges: [{ from: "S", to: "A", cost: 1 }, { from: "A", to: "S", cost: 1 }], directed: true };
    expect(last(runSearch({ graph: g, start: "S", goal: "G", heuristic: {}, mode: "tree", algorithm: "iddfs", maxExpansions: 50 })).state.status).toBe("limit");
    expect(last(runSearch({ graph: g, start: "S", goal: "G", heuristic: {}, mode: "graph", algorithm: "iddfs", maxExpansions: 50 })).state.status).toBe("failed");
  });
  it("counts generations for BFS and iterative deepening on a uniform tree", () => {
    expect(bfsGenerated(10, 5)).toBe(111111);
    expect(iddfsGenerated(10, 5)).toBe(6 + 50 + 400 + 3000 + 20000 + 100000);
    expect(iddfsGenerated(10, 5)).toBe(123456);
    expect(Math.round(100 * (iddfsGenerated(10, 5) / bfsGenerated(10, 5) - 1))).toBe(11);
    expect(iddfsGenerated(2, 0)).toBe(1);
  });
  it("IDA* returns a cheapest path with admissible heuristics, like UCS, on the presets and on random graphs", () => {
    const cases: { graph: SearchGraph; start: string; goal: string }[] = GRAPH_PRESETS.map((p) => ({ graph: p.graph, start: p.start, goal: p.goal }));
    const rng = mulberry32(91);
    for (let k = 0; k < 30; k++) {
      const n = 6 + Math.floor(rng() * 5);
      const nodes = Array.from({ length: n }, (_, i) => N(`n${i}`));
      const es: SearchGraph["edges"] = [];
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (rng() < 0.35) es.push({ from: `n${i}`, to: `n${j}`, cost: 1 + Math.floor(rng() * 4) });
      cases.push({ graph: { nodes, edges: es }, start: "n0", goal: `n${n - 1}` });
    }
    let found = 0;
    for (const c of cases) {
      const ucs = last(runSearch({ ...c, heuristic: {}, mode: "graph", algorithm: "ucs", maxExpansions: 50_000 })).state;
      const perfect = trueCostToGoal(c.graph, c.goal);
      for (const heuristic of [{}, perfect]) {
        const ida = last(runSearch({ ...c, heuristic, mode: "graph", algorithm: "idastar", maxExpansions: 50_000 })).state;
        expect(ida.status).toBe(ucs.status);
        expect(ida.solutionCost).toBe(ucs.solutionCost);
      }
      if (ucs.status === "found") {
        found++;
        // with the perfect heuristic the first bound is already the optimal cost: one pass
        const frames = runSearch({ ...c, heuristic: perfect, mode: "graph", algorithm: "idastar", maxExpansions: 50_000 });
        expect(new Set(frames.map((f) => f.state.fBound)).size).toBe(1);
      }
    }
    expect(found).toBeGreaterThan(15);
  });
  it("IDA* raises its bound to the smallest f that went over it, and can be wrong with an inadmissible heuristic", () => {
    const fr = runSearch({ ...base, algorithm: "idastar", heuristic: { S: 0, A: 0, B: 0, C: 0, G: 0 } });
    // with h = 0 the bounds are the distinct path costs reached in order: 0, 1, 2, 3
    expect([...new Set(fr.map((f) => f.state.fBound))]).toEqual([0, 1, 2, 3]);
    expect(last(fr).state.solutionCost).toBe(3);
    expect(fr.every((f) => f.metrics.fBound === f.state.fBound)).toBe(true);
    // h(B) = 50 hides the cheap route: IDA* returns the 20-cost path
    const bad = last(runSearch({ ...base, algorithm: "idastar", heuristic: { S: 0, A: 0, B: 50, C: 0, G: 0 } })).state;
    expect(bad.solutionCost).toBe(20);
  });
  it("frontier growth on binary trees: BFS's frontier doubles with depth, DFS and iterative deepening grow by one", () => {
    const rows = frontierGrowth(2, 8);
    expect(rows.map((r) => r.bfs)).toEqual([2, 4, 8, 16, 32, 64, 128, 256]);
    expect(rows.map((r) => r.dfs)).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
    expect(rows.map((r) => r.iddfs)).toEqual(rows.map((r) => r.dfs));
    // BFS generates every node once; iterative deepening regenerates each level in every later pass
    expect(rows.map((r) => r.bfsGenerated)).toEqual(rows.map((r) => 2 ** (r.depth + 1) - 1));
    expect(rows.map((r) => r.iddfsGenerated)).toEqual(rows.map((r) => Array.from({ length: r.depth + 1 }, (_, L) => 2 ** (L + 1) - 1).reduce((a, b) => a + b, 0)));
    expect(rows.map((r) => r.iddfsGenerated)).toEqual(rows.map((r) => iddfsGenerated(2, r.depth)));
    expect(uniformTree(3, 2).nodes).toHaveLength(13);
  });
  it("bidirectional BFS finds a fewest-edge path, like BFS, on the presets and on random directed and undirected graphs", () => {
    const edges = (x: string[] | null) => (x ? x.length - 1 : null);
    const cases: { graph: SearchGraph; start: string; goal: string }[] = GRAPH_PRESETS.map((p) => ({ graph: p.graph, start: p.start, goal: p.goal }));
    const rng = mulberry32(92);
    for (let k = 0; k < 60; k++) {
      const n = 6 + Math.floor(rng() * 8);
      const nodes = Array.from({ length: n }, (_, i) => N(`n${i}`));
      const es: SearchGraph["edges"] = [];
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j && (k % 2 === 0 || i < j) && rng() < 0.22) es.push({ from: `n${i}`, to: `n${j}`, cost: 1 + Math.floor(rng() * 5) });
      cases.push({ graph: { nodes, edges: es, directed: k % 2 === 0 }, start: "n0", goal: `n${n - 1}` });
    }
    let found = 0;
    for (const c of cases) {
      const bfs = last(runSearch({ ...c, heuristic: {}, mode: "graph", algorithm: "bfs", maxExpansions: 5000 })).state;
      const bi = last(runSearch({ ...c, heuristic: {}, mode: "graph", algorithm: "bibfs", maxExpansions: 5000 })).state;
      expect(bi.status).toBe(bfs.status);
      expect(edges(bi.solution)).toBe(edges(bfs.solution));
      if (bi.status === "found") {
        found++;
        // a real path: every step follows an edge, from the start to the goal, with its cost added up
        expect([bi.solution![0], bi.solution!.at(-1)]).toEqual([c.start, c.goal]);
        expect(Number.isFinite(pathCost(c.graph, bi.solution!))).toBe(true);
        expect(bi.solutionCost).toBe(pathCost(c.graph, bi.solution!));
        expect(bi.expanded).toBeLessThanOrEqual(bfs.expanded + 1);
      }
    }
    expect(found).toBeGreaterThan(30);
    const same = last(runSearch({ ...base, goal: "S", algorithm: "bibfs" })).state;
    expect([same.status, same.solution, same.solutionCost]).toEqual(["found", ["S"], 0]);
  });
  it("bidirectional BFS on a binary tree climbs from the goal and expands a handful of nodes where BFS expands hundreds", () => {
    const tree = uniformTree(2, 8);
    const cfg = { graph: tree, start: "t0", goal: tree.nodes.at(-1)!.id, heuristic: {}, mode: "graph" as const, maxExpansions: 5000 };
    const bfs = last(runSearch({ ...cfg, algorithm: "bfs" })).state;
    const frames = runSearch({ ...cfg, algorithm: "bibfs" });
    const bi = last(frames).state;
    expect(bi.solution).toEqual(bfs.solution);
    expect(bfs.expanded).toBe(510);
    // the root once forward, then the goal and its six ancestors below depth 1 backward
    expect(bi.expanded).toBe(8);
    expect(bi.meet).toBe("t2");
    expect(frames.some((f) => f.state.frontier.some((e) => e.back))).toBe(true);
  });
  it("playback frames are immutable snapshots", () => {
    const frames = runSearch({ ...base, algorithm: "ucs" });
    expect(frames[0].state.frontier.length).toBe(1);
    expect(frames[0].state.expanded).toBe(0);
    expect(frames.map((f) => f.step)).toEqual(frames.map((_, i) => i));
  });
});

describe("the 8-puzzle", () => {
  it("both heuristics are admissible and consistent, Manhattan dominates misplaced tiles, and the recorded table reruns", () => {
    expect(misplaced(GOAL8)).toBe(0);
    expect(manhattan("123456708")).toBe(1);
    expect(misplaced("123456708")).toBe(1);
    // every board within 12 slides of the goal: h₁ ≤ h₂ ≤ true distance, and both consistent across each slide
    const dist = new Map<string, number>([[GOAL8, 0]]);
    let frontier = [GOAL8];
    for (let d = 1; d <= 12; d++) {
      const next: string[] = [];
      for (const s of frontier) for (const n of neighbours8(s)) if (!dist.has(n)) { dist.set(n, d); next.push(n); }
      frontier = next;
    }
    for (const [s, d] of dist) {
      expect(misplaced(s)).toBeLessThanOrEqual(manhattan(s));
      expect(manhattan(s)).toBeLessThanOrEqual(d);
      for (const n of neighbours8(s)) {
        expect(Math.abs(manhattan(s) - manhattan(n))).toBeLessThanOrEqual(1);
        expect(Math.abs(misplaced(s) - misplaced(n))).toBeLessThanOrEqual(1);
      }
    }
    // the recorded puzzle set and table
    const set = puzzleSet();
    expect(set).toEqual(PUZZLE8_SET);
    for (const [d, boards] of Object.entries(set)) for (const b of boards) {
      const costs = PUZZLE8_HEURISTICS.map((k) => astar8(b, k).cost);
      expect(costs).toEqual([Number(d), Number(d), Number(d)]);
    }
    const rows = puzzleTable(set).map((r) => ({ depth: r.depth, none: Number(r.generated.none.toFixed(1)), misplaced: Number(r.generated.misplaced.toFixed(1)), manhattan: Number(r.generated.manhattan.toFixed(1)) }));
    expect(rows).toEqual(PUZZLE8_RECORDED);
    expect(effectiveBranching(560.2, 20)).toBeCloseTo(1.27, 2);
  }, 120000);
});

describe("LRTA*", () => {
  it("h never falls, stays admissible, and repeated trials settle on a shortest path on every preset", () => {
    for (const g of Object.values(LRTA_GRIDS)) {
      const run = runLrta(g, 30);
      expect(run.trials.every((t) => t.reachedGoal)).toBe(true);
      expect(run.settledAt).not.toBeNull();
      expect(run.trials.at(-1)!.path.length - 1).toBe(shortestLength(g));
      const h0 = initialH(g);
      run.h.forEach((row, r) =>
        row.forEach((v, c) => {
          if (!Number.isFinite(v)) return;
          expect(v).toBeGreaterThanOrEqual(h0[r][c]);
          // admissible: never above the true distance to the goal from that cell
          const rows = g.rows.map((x) => x.replace(/[SG]/g, "."));
          const gp = g.rows.findIndex((x) => x.includes("G"));
          const gc = g.rows[gp].indexOf("G");
          const asStart = { rows: rows.map((x, i) => (i === r ? x.slice(0, c) + "S" + x.slice(c + 1) : x)).map((x, i) => (i === gp ? x.slice(0, gc) + (r === gp && c === gc ? "S" : "G") + x.slice(gc + 1) : x)) };
          if (!(r === gp && c === gc)) expect(v).toBeLessThanOrEqual(shortestLength(asStart));
        }),
      );
      // every step moves to an open neighbour
      for (const t of run.trials) for (let k = 1; k < t.path.length; k++) expect(Math.abs(t.path[k][0] - t.path[k - 1][0]) + Math.abs(t.path[k][1] - t.path[k - 1][1])).toBe(1);
    }
  });
  it("the recorded lengths: optimal at once in the open room, 37 then settling at trial 4 in the cup, 91 then trial 6 in the spiral", () => {
    const len = (k: keyof typeof LRTA_GRIDS) => runLrta(LRTA_GRIDS[k], 12).trials.map((t) => t.path.length - 1);
    expect(len("open")).toEqual(Array(12).fill(7));
    expect(len("cup").slice(0, 5)).toEqual([37, 25, 23, 11, 11]);
    expect(len("spiral").slice(0, 7)).toEqual([91, 17, 25, 29, 17, 15, 15]);
    expect([runLrta(LRTA_GRIDS.cup, 12).settledAt, runLrta(LRTA_GRIDS.spiral, 12).settledAt]).toEqual([4, 6]);
  });
});

describe("memory-bounded search on the 8-puzzle", () => {
  it("IDA* and RBFS find optimal solutions with memory linear in the depth", () => {
    const set = puzzleSet(MEMORY_DEPTHS);
    for (const [d, boards] of Object.entries(set))
      for (const b of boards) {
        const ida = ida8(b),
          rb = rbfs8(b);
        expect(ida.cost).toBe(Number(d));
        expect(rb.cost).toBe(Number(d));
        expect(ida.peakMemory).toBe(Number(d) + 1);
        expect(rb.peakMemory).toBeLessThanOrEqual(1 + 4 + 3 * (Number(d) - 1));
        expect(ida.bounds[0]).toBe(manhattan(b));
        expect(ida.bounds.at(-1)).toBe(Number(d));
      }
    expect(memoryTable(set)).toEqual(MEMORY_RECORDED);
    expect(RBFS_BOARDS).toEqual([set[8][0], set[12][0], set[16][0]]);
  }, 60000);

  it("RBFS descends within the best alternative and backs up the lowest f when it unwinds", () => {
    const run = rbfs8(RBFS_BOARDS[1], 5000);
    expect(run.traceCut).toBe(false);
    expect(run.trace.at(-1)!.kind).toBe("goal");
    let lastExpand: Extract<RbfsEvent, { kind: "expand" }> | null = null;
    for (const e of run.trace) {
      if (e.kind === "expand") {
        lastExpand = e;
        for (const c of e.children) expect(c.f).toBeGreaterThanOrEqual(e.depth + manhattan(e.board)); // f never drops below the parent's own g + h
      }
      if (e.kind === "descend") {
        expect(e.limit).toBeLessThanOrEqual(e.alternative);
        expect(e.f).toBeLessThanOrEqual(e.limit);
      }
      if (e.kind === "back") expect(e.f).toBeGreaterThan(e.limit);
    }
    expect(lastExpand).not.toBeNull();
    // replaying descends and unwinds ends with the solution path on the stack: its length is the solution depth + 1
    let depth = 0;
    for (const e of run.trace) depth += e.kind === "descend" ? 1 : e.kind === "back" ? -1 : 0;
    expect(depth).toBe(run.cost);
    expect(run.expanded).toBeGreaterThanOrEqual(astar8(RBFS_BOARDS[1], "manhattan").expanded);
  });
});

describe("SMA* on the 8-puzzle", () => {
  it("is optimal whenever an optimal path fits, stays within its limit, and fails when none fits", () => {
    const set = puzzleSet(MEMORY_DEPTHS);
    for (const [d, boards] of Object.entries(set))
      for (const b of boards.slice(0, 4))
        for (const limit of [Number(d) + 1, Number(d) + 4, 50]) {
          const r = smastar8(b, limit);
          expect(r.cost).toBe(Number(d));
          expect(r.peakMemory).toBeLessThanOrEqual(limit);
        }
    for (const b of [...set[8], ...set[12].slice(0, 3)]) expect(smastar8(b, 8).cost).toBe(Infinity);
    const run = smastar8(RBFS_BOARDS[0], 9, { trace: 1000 });
    expect([run.cost, run.generated, run.deleted]).toEqual([8, 14, 6]);
    const fail = smastar8(RBFS_BOARDS[0], 8, { trace: 1000 });
    expect([fail.cost, fail.generated, fail.deleted]).toEqual([Infinity, 391, 384]);
    for (const r of [run, fail])
      for (const st of r.steps) {
        expect(st.tree.length).toBeLessThanOrEqual(r === run ? 9 : 8);
        const g = st.tree.find((n) => n.id === st.generated.id)!;
        expect(g.g).toBe(st.selected.g + 1);
        expect(st.generated.f).toBeGreaterThanOrEqual(Math.max(st.selected.f, g.g + manhattan(g.board)));
        if (st.generated.f === Infinity) expect(g.g).toBe((r === run ? 9 : 8) - 1);
        if (st.deleted) {
          expect(st.tree.some((n) => n.id === st.deleted!.id)).toBe(false);
          expect(st.tree.some((n) => n.parent === st.deleted!.id)).toBe(false);
          expect(st.tree.find((n) => n.id === st.deleted!.parent)!.forgotten).toBeGreaterThan(0);
        }
        // a node whose f was backed up holds the lowest f among its stored children unless some are forgotten
        for (const b of st.backups) {
          const node = st.tree.find((n) => n.id === b.id);
          const kids = st.tree.filter((n) => n.parent === b.id);
          if (node && node.forgotten === 0 && kids.length) expect(node.f).toBe(Math.min(...kids.map((k) => k.f)));
          expect(b.to).toBeGreaterThan(b.from);
        }
      }
  }, 60000);

  it("matches the recorded comparison with A* and RBFS", () => {
    expect(smaTable(puzzleSet(MEMORY_DEPTHS))).toEqual(SMA_RECORDED);
  }, 120000);
});

describe("AND-OR search for nondeterministic actions", () => {
  const parse = (text: string) => {
    const p = parseNd(text);
    if ("error" in p) throw new Error(p.error);
    return p;
  };
  /** every outcome sequence the plan allows ends at a goal, without repeating a state */
  const handles = (p: NdProblem, plan: Plan, s: string, path: string[]): boolean => {
    if (plan.kind === "goal") return p.goals.includes(s);
    if (path.includes(s)) return false;
    const a = p.actions[s].find((x) => x.name === plan.action)!;
    return a.outcomes.length === plan.branches.length && plan.branches.every((b, i) => b.state === a.outcomes[i] && handles(p, b.plan, b.state, [...path, s]));
  };
  it("parses problems and reports bad lines", () => {
    const p = parse("start a\ngoal z\na go -> b z b");
    expect(p.actions.a).toEqual([{ name: "go", outcomes: ["b", "z"] }]);
    expect(p.states).toEqual(["a", "z", "b"]);
    expect(parseNd("start a\ngoal z\na go b")).toEqual({ error: "action", line: 3 });
    expect(parseNd("goal z")).toEqual({ error: "nostart", line: 0 });
    expect(parseNd("start a b")).toEqual({ error: "start", line: 1 });
  });
  it("returns plans that handle every outcome, and fails exactly when no acyclic plan exists", () => {
    for (const q of ND_PRESETS) {
      const p = parse(q.text);
      const r = andOrSearch(p);
      const best = strongLevels(p).get(p.start);
      expect(r.plan === null, q.key).toBe(best === undefined);
      if (r.plan) {
        expect(handles(p, r.plan, p.start, [])).toBe(true);
        expect(planStats(r.plan).worst).toBeGreaterThanOrEqual(best!.level);
      }
    }
  });
  it("the leap-first corridor plan branches like the Fibonacci numbers", () => {
    const corridor = (n: number) => {
      const lines = [`start c1`, `goal c${n}`];
      for (let c = 1; c < n; c++) {
        if (c + 2 <= n) lines.push(`c${c} leap -> c${c + 2} c${c + 1}`);
        lines.push(`c${c} step -> c${c + 1}`);
      }
      return parse(lines.join("\n"));
    };
    const fib = [1, 1, 2, 3, 5, 8, 13, 21];
    for (let n = 2; n <= 8; n++) {
      const st = planStats(andOrSearch(corridor(n)).plan!);
      expect(st.leaves).toBe(fib[n - 1]);
      expect(st.worst).toBe(n - 1);
      expect(optimisticLength(corridor(n))).toBe(Math.floor(n / 2));
    }
  });
  it("the try-again policy stays inside states that can still reach the goal", () => {
    for (const q of ND_PRESETS) {
      const p = parse(q.text);
      const c = strongCyclic(p);
      expect(c).not.toBeNull();
      for (const s of policyReach(p, c!.policy)) {
        if (p.goals.includes(s)) continue;
        const a = p.actions[s].find((x) => x.name === c!.policy.get(s))!;
        expect(a.outcomes.some((o) => c!.distance.get(o)! < c!.distance.get(s)!)).toBe(true);
        for (const o of a.outcomes) expect(c!.distance.has(o)).toBe(true);
      }
    }
    // a dead end on every route: no policy at all
    expect(strongCyclic(parse("start a\ngoal z\na go -> z pit"))).toBeNull();
  });
  it("the recorded table is what the searches produce", () => {
    expect(
      ND_PRESETS.map((q) => {
        const p = parse(q.text);
        const r = andOrSearch(p);
        const st = r.plan ? planStats(r.plan) : null;
        return [q.key, optimisticLength(p), strongLevels(p).get(p.start)?.level ?? null, st?.actions ?? null, st?.leaves ?? null, st?.worst ?? null, r.orNodes, strongCyclic(p)?.policy.get(p.start) ?? null];
      }),
    ).toEqual(ANDOR_RECORDED);
  });
});
