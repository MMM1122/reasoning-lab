import { describe, expect, it } from "vitest";
import { activeConstraints, australia, check, countSolutions, courseScheduling, isSolution, minConflicts, neighborsOf, nQueens, revise, runAC3, solveCSP, violations, type CSP } from "@/lib/algorithms/csp";
import { arcConsistency, domainSplit, halves, splitProblem, splitTable, SPLIT_PROBLEMS } from "@/lib/algorithms/domainSplit";
import { pairKey, pathConsistency, pcCompareTable, PC_PROBLEMS, pcProblem, PC_TABLE_KEYS } from "@/lib/algorithms/pathConsistency";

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

describe("path consistency (PC-2)", () => {
  const solutionsOf = (csp: CSP) => {
    const out: Record<string, string>[] = [];
    const rec = (i: number, a: Record<string, string>) => {
      if (i === csp.variables.length) return void out.push({ ...a });
      const x = csp.variables[i];
      for (const v of csp.domains[x]) if (activeConstraints(csp).every((c) => !(c.scope.includes(x)) || c.scope.some((s) => s !== x && !(s in a)) || check(c, c.scope[0], c.scope[0] === x ? v : a[c.scope[0]], c.scope[1], c.scope[1] === x ? v : a[c.scope[1]]))) {
        a[x] = v;
        rec(i + 1, a);
        delete a[x];
      }
    };
    rec(0, {});
    return out;
  };

  it("never removes a pair used by a solution, and leaves every relation path consistent", () => {
    for (const key of PC_TABLE_KEYS) {
      const csp = pcProblem(key);
      const run = pathConsistency(csp);
      const sols = solutionsOf(csp);
      expect(sols.length).toBe(countSolutions(csp).count);
      const vs = csp.variables;
      for (const s of sols)
        for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) expect(run.relations[pairKey(vs[i], vs[j])]).toContainEqual([s[vs[i]], s[vs[j]]]);
      if (run.wipeout) continue;
      const has = (x: string, a: string, y: string, b: string) => (vs.indexOf(x) < vs.indexOf(y) ? run.relations[pairKey(x, y)].some(([p, q]) => p === a && q === b) : run.relations[pairKey(y, x)].some(([p, q]) => p === b && q === a));
      for (let i = 0; i < vs.length; i++)
        for (let j = i + 1; j < vs.length; j++)
          for (const [a, b] of run.relations[pairKey(vs[i], vs[j])])
            for (const z of vs) if (z !== vs[i] && z !== vs[j]) expect(csp.domains[z].some((c) => has(vs[i], a, z, c) && has(z, c, vs[j], b))).toBe(true);
    }
  });

  it("proves the odd cycles unsatisfiable, derives X < Z − 1, finds 4-queens' solutions and misses K4", () => {
    const tri = pathConsistency(PC_PROBLEMS.triangle());
    expect(tri.wipeout).toEqual(["X", "Y"]);
    expect(tri.revisions).toHaveLength(1);
    expect(runAC3(PC_PROBLEMS.triangle()).at(-1)!.state.status).not.toBe("wipeout");
    const ring = pathConsistency(PC_PROBLEMS.cycle5());
    expect(ring.wipeout).toEqual(["A", "D"]);
    expect(ring.relations["A|C"]).toEqual([["r", "r"], ["g", "g"]]);
    const chain = pathConsistency(PC_PROBLEMS.chain());
    expect(chain.relations["X|Z"]).toEqual([["1", "3"], ["1", "4"], ["2", "4"]]);
    expect(chain.domains).toEqual({ X: ["1", "2"], Y: ["2", "3"], Z: ["3", "4"] });
    const k4 = pathConsistency(PC_PROBLEMS.k4());
    expect([k4.revisions.length, k4.checks, k4.revisions.every((r) => r.removed.length === 0)]).toEqual([12, 144, true]);
    const q4 = pathConsistency(PC_PROBLEMS.queens4());
    const sols = [["2", "4", "1", "3"], ["3", "1", "4", "2"]];
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) expect(q4.relations[pairKey(`Q${i + 1}`, `Q${j + 1}`)]).toEqual(sols.map((s) => [s[i], s[j]]).sort());
    expect(pcCompareTable().map((r) => `${r.key}:${r.acRemoved}/${r.pcPairsRemoved}/${r.pcPairsStart}/${r.pcValuesRemoved}/${r.pcWipeout ? 1 : 0}/${r.revisions}/${r.checks}/${r.solutions}`)).toEqual([
      "triangle:0/2/6/6/1/1/4/0",
      "cycle5:0/6/30/10/1/9/38/0",
      "chain:6/19/28/6/0/5/115/4",
      "k4:0/0/36/0/0/12/144/0",
      "queens4:0/32/44/8/0/22/260/2",
      "australia:0/0/162/0/0/105/1071/18",
      "queens5:0/40/140/0/0/68/2332/10",
    ]);
  });
});

describe("domain splitting with arc consistency", () => {
  it("finds valid solutions, counts all of them correctly, and agrees with backtracking on which problems are solvable", () => {
    for (const k of SPLIT_PROBLEMS) {
      const csp = splitProblem(k);
      const run = domainSplit(csp);
      const bt = solveCSP(csp, { forwardChecking: true, mrv: false, degree: false, lcv: false, ac3First: false, recordFrames: false });
      expect(run.solution === null).toBe(bt.solution === null);
      if (run.solution) expect(isSolution(csp, run.solution)).toBe(true);
      expect(run.truncated).toBe(false);
      // every node's domains are arc consistent unless one is empty
      for (const n of run.nodes) if (n.status !== "fail") expect(arcConsistency(csp, n.domains).revisions).toBe(0);
    }
    expect(domainSplit(nQueens(8), true).solutions).toBe(92);
    expect(domainSplit(nQueens(6), true).solutions).toBe(4);
    expect(domainSplit(australia(), true).solutions).toBe(18);
    expect(domainSplit(courseScheduling(4), true).solutions).toBe(countSolutions(courseScheduling(4)).count);
  });
  it("restarting arc consistency from the arcs into the split variable gives the same domains as a full AC-3", () => {
    const csp = nQueens(6);
    const root = arcConsistency(csp, csp.domains).domains;
    const [h] = halves(root.Q1);
    const d = { ...root, Q1: h };
    const partial = arcConsistency(csp, d, neighborsOf(csp, "Q1").map((y) => [y, "Q1"] as [string, string]));
    const full = arcConsistency(csp, d);
    expect(partial.domains).toEqual(full.domains);
    expect(partial.checks).toBeLessThan(full.checks);
  });
  it("two colours: arc consistency removes nothing, and one split proves there is no solution", () => {
    const run = domainSplit(australia(["red", "green"]));
    expect(run.nodes.map((n) => n.status)).toEqual(["split", "fail", "fail"]);
    expect(run.nodes[0].removedByAc).toBe(0);
    expect(run.nodes[0].splitVar).toBe("WA");
    expect(run.solution).toBeNull();
  });
  it("the recorded table", () => {
    expect(splitTable().map((r) => `${r.problem}:${r.splitNodes}/${r.splitChecks},${r.fcNodes}/${r.fcChecks},${r.btNodes}/${r.btChecks}`)).toEqual([
      "australia:6/133,7/32,7/15",
      "australia2:3/64,4/12,4/10",
      "schedule:9/183,6/37,6/20",
      "queens4:4/157,8/48,8/36",
      "queens8:25/3392,88/1128,113/2438",
      "queens12:65/14329,193/3652,261/11755",
    ]);
  });
});
