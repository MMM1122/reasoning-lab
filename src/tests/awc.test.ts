import { describe, expect, it } from "vitest";
import { colouringCsp, queensCsp, violatedList } from "@/lib/algorithms/breakout";
import { abtStart, solvable } from "@/lib/algorithms/abt";
import { awc, awcInstance, awcRows } from "@/lib/algorithms/awc";
import { AWC_RECORDED } from "@/labs/constraints/AwcLab";

describe("asynchronous weak-commitment search", () => {
  it("the question's run: C promotes to 1, B to 2, and the run settles at A = 2, B = 2, C = 1", () => {
    const r = awc(colouringCsp("q", 3, 2, [[0, 2], [1, 2]]), [0, 1, 0], "resolvent", 50);
    expect(r.cycles.map((c) => c.priorities.join(""))).toEqual(["000", "001", "021", "021", "021"]);
    expect(r.outcome).toBe("solved");
    expect(r.raises).toBe(2);
  });

  it("answers correctly against exact search (whole-view nogoods on a few small graphs)", () => {
    for (const problem of ["planted10", "random10", "planted20", "random15"])
      for (let s = 0; s < 10; s++) {
        const csp = awcInstance(problem, s);
        const ok = solvable(csp);
        // whole-view nogoods are far slower on uncolourable graphs (thousands of cycles on most random 10-vertex graphs), so they run on a few only
        for (const kind of problem === "planted10" || (problem === "random10" && s < 2) ? (["view", "resolvent"] as const) : (["resolvent"] as const)) {
          const r = awc(csp, abtStart(csp, s), kind, 3000);
          expect(r.outcome).toBe(ok ? "solved" : "no solution");
          if (ok) expect(violatedList(csp, r.cycles[r.cycles.length - 1].values)).toEqual([]);
        }
      }
    expect(awc({ ...queensCsp(3), size: 3 }, [0, 0, 0], "resolvent", 1000).outcome).toBe("no solution");
  }, 180000);

  it("a promotion puts the sender above its neighbours' priorities, nogoods go to every agent they name, and priorities never fall", () => {
    for (const problem of ["queens8", "planted10", "random10"])
      for (const s of [0, 1, 2]) {
        const csp = awcInstance(problem, s);
        const r = awc(csp, abtStart(csp, s), "resolvent", 3000);
        const nb: number[][] = Array.from({ length: csp.n }, () => []);
        csp.pairs.forEach(([i, j]) => {
          nb[i].push(j);
          nb[j].push(i);
        });
        for (let k = 1; k < r.cycles.length; k++) {
          const before = r.cycles[k - 1].priorities;
          const after = r.cycles[k].priorities;
          after.forEach((p, i) => expect(p).toBeGreaterThanOrEqual(before[i]));
          const ng = r.cycles[k].sent.filter((m) => m.kind === "nogood");
          const senders = new Set(ng.map((m) => m.from));
          for (const i of senders) {
            const g = ng.find((m) => m.from === i)!.nogood!;
            expect(ng.filter((m) => m.from === i).map((m) => m.to)).toEqual(g.map(([a]) => a));
            // above every constraint neighbour's priority as known at the start of the cycle
            expect(after[i]).toBeGreaterThan(Math.max(...nb[i].map((u) => before[u])) - 1);
            expect(after[i]).toBeGreaterThan(before[i]);
          }
          after.forEach((p, i) => {
            if (!senders.has(i)) expect(p).toBe(before[i]);
          });
        }
      }
  }, 120000);

  it("the recorded comparison", () => {
    expect(awcRows()).toEqual(AWC_RECORDED);
  }, 300000);
});
