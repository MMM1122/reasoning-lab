import { describe, expect, it } from "vitest";
import { australia, countSolutions, courseScheduling, isSolution, minConflicts, nQueens, revise, runAC3, solveCSP, violations, type CSP } from "@/lib/algorithms/csp";

const opts = { forwardChecking: false, mrv: false, degree: false, lcv: false, ac3First: false };

describe("CSP", () => {
  it("AC-3 removes unsupported values", () => {
    const csp: CSP = {
      variables: ["X", "Y"],
      domains: { X: ["1", "2", "3"], Y: ["1", "2", "3"] },
      constraints: [{ id: "c", scope: ["X", "Y"], relation: { kind: "lt" }, label: "X<Y", active: true }],
    };
    const r = revise(csp, csp.domains, "X", "Y");
    expect(r.removed).toEqual(["3"]);
    const last = runAC3(csp).at(-1)!.state;
    expect(last.domains.X).toEqual(["1", "2"]);
    expect(last.domains.Y).toEqual(["2", "3"]);
    expect(last.status).toBe("consistent");
  });
  it("solvers return valid assignments under every heuristic combination", () => {
    for (const problem of [australia(), nQueens(6), courseScheduling(4)]) {
      for (const fc of [false, true])
        for (const mrv of [false, true])
          for (const lcv of [false, true]) {
            const r = solveCSP(problem, { ...opts, forwardChecking: fc, mrv, lcv, degree: mrv, recordFrames: false });
            expect(r.solution).not.toBeNull();
            expect(isSolution(problem, r.solution!)).toBe(true);
          }
    }
  });
  it("contradictory CSPs are identified as unsatisfiable", () => {
    const twoColors = australia(["red", "green"]);
    expect(solveCSP(twoColors, { ...opts, recordFrames: false }).solution).toBeNull();
    expect(runAC3(nQueens(3)).at(-1)!.state.status === "wipeout" || solveCSP(nQueens(3), { ...opts, recordFrames: false }).solution === null).toBe(true);
    expect(countSolutions(twoColors).count).toBe(0);
  });
  it("counts N-Queens solutions correctly", () => {
    expect(countSolutions(nQueens(4)).count).toBe(2);
    expect(countSolutions(nQueens(6)).count).toBe(4);
    expect(countSolutions(nQueens(8)).count).toBe(92);
  });
  it("forward checking + MRV reduces backtracks on 8-queens", () => {
    const plain = solveCSP(nQueens(8), { ...opts, recordFrames: false });
    const smart = solveCSP(nQueens(8), { ...opts, forwardChecking: true, mrv: true, recordFrames: false });
    expect(smart.backtracks).toBeLessThan(plain.backtracks);
  });
  it("Australia with 3 colours has 18 solutions", () => {
    expect(countSolutions(australia()).count).toBe(18);
  });
});

describe("min-conflicts local search", () => {
  it("solves 8-queens and returns a valid assignment", () => {
    const csp = nQueens(8);
    const r = minConflicts(csp, { maxSteps: 2000, seed: 4 });
    expect(r.solution).not.toBeNull();
    expect(violations(csp, r.solution!)).toHaveLength(0);
    expect(minConflicts(csp, { maxSteps: 200, seed: 4 }).frames.length).toBe(minConflicts(csp, { maxSteps: 200, seed: 4 }).frames.length);
  });
  it("cannot prove unsatisfiability: it simply runs out of steps on a contradictory CSP", () => {
    const r = minConflicts(australia(["red", "green"]), { maxSteps: 300, seed: 1, walk: 0.1 });
    expect(r.solution).toBeNull();
    expect(r.frames.at(-1)!.state.violated).toBeGreaterThan(0);
  });
});
