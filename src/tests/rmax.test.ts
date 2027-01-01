import { describe, expect, it } from "vitest";
import { valueIteration } from "@/lib/algorithms/mdp";
import { rmaxGrid, rmaxMethodRun, rmaxOptimalTarget, rmaxPolicyTarget, rmaxRows, rmaxRun, RMAX_CHECK, RMAX_METHODS, RMAX_PROBLEMS, RMAX_STEPS } from "@/lib/algorithms/rmax";
import { RMAX_RECORDED } from "@/labs/reinforcement/RmaxLab";

function movesFromStart(g: ReturnType<typeof rmaxGrid>): Map<string, number> {
  const d = new Map([[`${g.start}`, 0]]);
  const q = [g.start];
  for (let k = 0; k < q.length; k++) {
    const [r, c] = q[k];
    if (g.m.cells[r][c].terminal) continue;
    for (const [dr, dc] of [[-1, 0], [0, 1], [1, 0], [0, -1]]) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nc >= 0 && nr < 8 && nc < 8 && !g.m.cells[nr][nc].wall && !d.has(`${nr},${nc}`)) {
        d.set(`${nr},${nc}`, d.get(`${r},${c}`)! + 1);
        q.push([nr, nc] as [number, number]);
      }
    }
  }
  return d;
}

describe("R-max", () => {
  it("the grids put s 3 moves from the start and B at least 10, and the optimal policy heads for B", () => {
    for (let s = 0; s < RMAX_PROBLEMS; s++) {
      const g = rmaxGrid(s);
      const d = movesFromStart(g);
      const cells = g.m.cells.flatMap((row, r) => row.map((c, col) => ({ c, at: `${r},${col}` })));
      const small = cells.filter((x) => x.c.terminal && x.c.reward < 1);
      const big = cells.filter((x) => x.c.terminal && x.c.reward >= 1);
      expect(small).toHaveLength(1);
      expect(big).toHaveLength(1);
      expect(d.get(small[0].at)).toBe(3);
      expect(d.get(big[0].at)).toBeGreaterThanOrEqual(10);
      expect(rmaxOptimalTarget(g)).toBe("B");
    }
  });

  it("R-max makes each pair known once, in order, at its m-th try, and policy values never exceed V*", () => {
    const g = rmaxGrid(2);
    const vStar = valueIteration(g.m, 1e-10, 5000).at(-1)!.V[g.start[0]][g.start[1]];
    for (const mk of [1, 3, 10]) {
      const run = rmaxRun(g, "rmax", mk, 7, 5000);
      const pairs = run.knownAt.map(([k]) => k);
      expect(new Set(pairs).size).toBe(pairs.length);
      for (let i = 1; i < run.knownAt.length; i++) expect(run.knownAt[i][1]).toBeGreaterThan(run.knownAt[i - 1][1]);
      // the first pair tried is the start's greedy move under pure optimism (N, the first action), known after mk tries
      expect(run.knownAt[0][1]).toBeGreaterThanOrEqual(mk);
      expect(run.startPlan).toHaveLength(run.knownAt.length + 1);
      for (const v of run.checkValues) expect(v).toBeLessThanOrEqual(vStar + 1e-9);
      expect(run.checkValues).toHaveLength(5000 / RMAX_CHECK);
      expect(run.total).toBeCloseTo(run.episodeRewards.reduce((a, b) => a + b, 0), 9);
      // known counts in the last checkpoint match the pairs made known by then
      const knownCount = [...run.checkKnown[run.checkKnown.length - 1]].reduce((a, ch) => a + Number(ch), 0);
      expect(knownCount).toBe(run.knownAt.filter(([, t]) => t <= 5000).length);
    }
    // with m = 1 a pair is known right after its first try
    const one = rmaxRun(g, "rmax", 1, 7, 2000);
    expect(one.knownAt[0][1]).toBe(1);
  });

  it("Q-learning counts tried moves, and the policy target follows the most likely outcomes", () => {
    const g = rmaxGrid(0);
    const run = rmaxMethodRun(g, "qeps", 0);
    expect(run.knownAt).toEqual([]);
    expect(run.checkPolicies).toHaveLength(RMAX_STEPS / RMAX_CHECK);
    const last = run.checkPolicies[run.checkPolicies.length - 1];
    expect(["B", "s", "none"]).toContain(rmaxPolicyTarget(g, last));
    // on grid 0, going north from the bottom-left corner ends against the wall at the top of column 0, with no terminal on the way
    expect(rmaxPolicyTarget(g, "N".repeat(64))).toBe("none");
  });

  it("the recorded table is recomputed exactly, and the page's claims hold", () => {
    expect(rmaxRows()).toEqual(RMAX_RECORDED);
    const at = (m: string) => RMAX_RECORDED.find((r) => r.method === m)!;
    expect(RMAX_RECORDED.map((r) => r.method)).toEqual(RMAX_METHODS);
    expect(at("rmax30").total).toBeLessThan(at("rmax10").total * 0.95);
    expect(at("rmax30").near).toBeGreaterThan(at("rmax10").near);
    expect(at("rmax30").nearAt).toBeGreaterThan(at("rmax10").nearAt);
    expect(at("rmax1").near).toBe(1);
    expect(at("qeps").near).toBe(5);
    expect(at("qeps").toSmall).toBe(23);
    expect(at("qeps").finalRatio).toBeCloseTo(0.59, 2);
    expect(Math.min(...RMAX_RECORDED.map((r) => r.episodes))).toBe(at("qopt").episodes);
    expect(Math.min(...RMAX_RECORDED.map((r) => r.total))).toBe(at("qopt").total);
    const top2 = [...RMAX_RECORDED].sort((a, b) => b.total - a.total).slice(0, 2).map((r) => r.method).sort();
    expect(top2).toEqual(["rmax10", "rmax3"]);
    expect(Math.abs(at("rmax3").total - at("rmax10").total) / at("rmax10").total).toBeLessThan(0.02);
    expect([at("rmax3").near, at("rmax10").near, at("rmax30").near]).toEqual([12, 27, 29]);
  }, 300000);
});
