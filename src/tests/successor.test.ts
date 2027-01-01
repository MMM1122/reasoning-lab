import { describe, expect, it } from "vitest";
import { flippedCells, optimalMoves, srRows, srRun, srUpdate, SR_AFTER, SR_B, SR_BEFORE, SR_GAMMA, SR_N } from "@/lib/algorithms/successor";
import { SR_RECORDED } from "@/labs/reinforcement/SuccessorLab";

describe("the successor representation", () => {
  it("srUpdate moves a row towards e_s + γ M(s′)", () => {
    const r = srUpdate([1, 0.5, 0.2], 0, [0, 1, 0.6], 0.8, 0.5);
    expect(r.map((x) => +x.toFixed(12))).toEqual([1, 0.65, 0.34]);
    // a fixed point: the row of a deterministic walk to a terminal
    const walk = [1, 0.8, 0.64];
    expect(srUpdate(walk, 0, [0, 1, 0.8], 0.8, 0.3).map((x) => +x.toFixed(12))).toEqual(walk);
  });

  it("the optimal moves and the flipped cells follow the discounted comparison", () => {
    expect(optimalMoves(SR_BEFORE).slice(1, -1).join("")).toBe("00000001111");
    expect(optimalMoves(SR_AFTER).slice(1, -1).join("")).toBe("00011111111");
    expect(flippedCells()).toEqual([4, 5, 6, 7]);
    for (const s of flippedCells()) expect(SR_AFTER[1] * SR_GAMMA ** (SR_B - s - 1)).toBeGreaterThan(SR_GAMMA ** (s - 1));
  });

  it("after learning, the SR values equal M times w and the model-based planner is right everywhere at once", () => {
    const sr = srRun("sr", 3);
    const M = sr.M!;
    const w = sr.w!;
    expect(w[0]).toBe(SR_AFTER[0]);
    expect(w[SR_N - 1]).toBe(SR_AFTER[1]);
    // from the cell next to B, moving right visits the cell now and B once, discounted
    expect(M[SR_N - 2][1][SR_N - 2]).toBeGreaterThan(0.99);
    expect(M[SR_N - 2][1][SR_N - 1]).toBeGreaterThan(0.79);
    const model = srRun("model", 3);
    const opt = optimalMoves(SR_AFTER);
    expect(model.after.slice(1, -1)).toEqual(opt.slice(1, -1));
    expect(model.relearnEpisodes).toBe(0);
  });

  it("is reproducible and can keep a relearning history", () => {
    const a = srRun("q", 5, 20);
    const b = srRun("q", 5, 20);
    expect(a.after).toEqual(b.after);
    expect(a.history).toHaveLength(20);
    expect(a.relearnEpisodes).toBe(b.relearnEpisodes);
  });

  it("matches the recorded table", () => {
    expect(srRows()).toEqual(SR_RECORDED);
  }, 120000);
});
