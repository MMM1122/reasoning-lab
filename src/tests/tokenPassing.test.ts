import { describe, expect, it } from "vitest";
import { tokenAt, tokenBlocks, tokenPassing, tokenRows } from "@/lib/algorithms/tokenPassing";
import { fixedGoals, lifelong, lifelongInstance, LIFELONG_STEPS } from "@/lib/algorithms/lifelong";
import { conflicts } from "@/lib/algorithms/mapf";
import { parseMap } from "@/lib/algorithms/jps";
import { TOKEN_RECORDED } from "@/labs/search/TokenLab";

describe("token passing", () => {
  it("the token blocks other agents' remaining cells, their swaps and their path ends from the time they are reached", () => {
    const b = tokenBlocks([[0], [5, 6, 7]], 0);
    expect([...b.vertex].sort((x, y) => x - y)).toEqual([5 * 65, 6 * 65 + 1]);
    expect([...b.edge].sort()).toEqual(["6,5,1", "7,6,2"]);
    expect([...b.parked]).toEqual([[7, 2]]);
  });

  it("the 3 × 3 question: agent 1 detours around agent 2's held cell, agent 2 goes straight down", () => {
    const r = tokenPassing(fixedGoals(parseMap(["...", "...", "..."]), [0, 1], [[2, 0], [7, 1]]), 6);
    expect(r.events.slice(0, 2).map((e) => [e.agent, e.kind, e.path])).toEqual([
      [0, "goal", [0, 3, 4, 5, 2]],
      [1, "goal", [1, 4, 7]],
    ]);
    expect(tokenAt(r, 0).map((x) => x.path)).toEqual([[0, 3, 4, 5, 2], [1, 4, 7]]);
    expect(tokenAt(r, 1).map((x) => x.path)).toEqual([[3, 4, 5, 2], [4, 7]]);
  });

  it("runs are collision-free, arrivals are real, and waits are counted", () => {
    for (const di of [0, 2, 3])
      for (const k of [4, 12, 20])
        for (const s of [0, 1]) {
          const inst = lifelongInstance(di, k, s);
          const r = tokenPassing(inst);
          expect(conflicts(r.paths)).toEqual([]);
          r.arrivals.forEach((times, i) => times.forEach((x, n) => expect(r.paths[i][x]).toBe(inst.goal(i, n))));
          expect(r.waits).toBe(r.events.filter((e) => e.kind === "wait").length);
          expect(r.paths[0].length).toBe(LIFELONG_STEPS + 1);
        }
  }, 120000);

  it("a lone agent reaches as many goals as windowed planning re-planning every step", () => {
    for (const di of [0, 3])
      for (const s of [0, 5]) {
        const inst = lifelongInstance(di, 1, s);
        expect(tokenPassing(inst).delivered).toBe(lifelong(inst, 2).delivered);
      }
  });

  it("the recorded token-passing table", () => {
    const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
    const rows = [0, 1, 2, 3].flatMap((di) => tokenRows(di));
    expect(rows.map((r) => ({ ...r, throughput: r4(r.throughput), waits: r4(r.waits) }))).toEqual(TOKEN_RECORDED);
  }, 300000);
});
