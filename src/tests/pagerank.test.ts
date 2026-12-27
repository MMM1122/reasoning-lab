import { describe, expect, it } from "vitest";
import { directRank, parseLinks, powerIteration, prRow, prStep, PR_GRAPHS, type LinkGraph } from "@/lib/algorithms/pagerank";
import { PR_RECORDED } from "@/labs/bayesian/PageRankLab";

const graph = (id: string) => parseLinks(PR_GRAPHS.find((g) => g.id === id)!.src) as LinkGraph;

describe("PageRank as a Markov chain", () => {
  it("parses links, adds pages that only appear as targets, and rejects bad input", () => {
    const g = parseLinks("A: B C\nB: D") as LinkGraph;
    expect(g.pages).toEqual(["A", "B", "C", "D"]);
    expect(g.out).toEqual([[1, 2], [3], [], []]);
    expect("error" in parseLinks("A B")).toBe(true);
    expect("error" in parseLinks("A:")).toBe(true);
  });
  it("one step keeps total probability when dangling pages jump, and loses it when they do not", () => {
    const g = graph("dangling");
    const r = [0.2, 0.2, 0.2, 0.2, 0.2];
    expect(prStep(g, r, 0.85, "spread").reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    expect(prStep(g, r, 0.85, "drop").reduce((a, b) => a + b, 0)).toBeCloseTo(1 - 0.85 * 0.2, 12);
  });
  it("power iteration agrees with the direct linear solve on every graph below d = 1", () => {
    for (const { id } of PR_GRAPHS)
      for (const d of [0.5, 0.85, 0.95]) {
        const g = graph(id);
        const p = powerIteration(g, d, "spread");
        const x = directRank(g, d)!;
        expect(x.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
        x.forEach((v, i) => expect(Math.abs(v - p.rank[i])).toBeLessThan(1e-5));
      }
  });
  it("the stationary vector is a fixed point of one step", () => {
    const g = graph("web");
    const x = directRank(g, 0.85)!;
    prStep(g, x, 0.85, "spread").forEach((v, i) => expect(v).toBeCloseTo(x[i], 12));
  });
  it("with two closed groups or a cycle the contraction ratio equals d, and d = 1 never settles", () => {
    for (const id of ["traps", "cycle"]) {
      for (const d of [0.5, 0.85, 0.95]) expect(powerIteration(graph(id), d, "spread").ratio!).toBeCloseTo(d, 3);
      expect(powerIteration(graph(id), 1, "spread").converged).toBeNull();
    }
  });
  it("without damping the closed group the surfer starts in decides the ranks", () => {
    const g = graph("traps");
    // start on A (in A ↔ B) or on C (in C ↔ D); average two consecutive steps to remove the period-2 oscillation
    const avg = (start: number) => {
      const h = powerIteration(g, 1, "spread", start, 1e-9, 200).history;
      return h[199].map((x, i) => (x + h[200][i]) / 2);
    };
    expect(avg(0).map((x) => Math.round(x * 100) / 100)).toEqual([0.5, 0.5, 0, 0, 0]);
    expect(avg(2).map((x) => Math.round(x * 100) / 100)).toEqual([0, 0, 0.5, 0.5, 0]);
    expect(directRank(g, 1)).toBeNull();
  });
  it("the recorded table is what the procedures produce", () => {
    expect([prRow("web"), prRow("dangling"), prRow("dangling", "drop"), prRow("traps"), prRow("cycle")]).toEqual(PR_RECORDED);
  });
});
