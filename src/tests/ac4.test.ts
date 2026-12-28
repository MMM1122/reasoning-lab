import { describe, expect, it } from "vitest";
import { allArcs, runAC3, satisfies, type Constraint, type CSP } from "@/lib/algorithms/csp";
import { randomBinaryCsp } from "@/lib/algorithms/backjump";
import { ac3Count, ac4, ac4Frames, ac4Problem, ac4RandomRow, ac4Row, AC4_PROBLEMS, AC4_RANDOM_CASES, counterKey, ltChain, type Domains } from "@/lib/algorithms/ac4";
import { AC4_RECORDED } from "@/labs/constraints/Ac4Lab";

const sorted = (d: Domains) => JSON.stringify(Object.fromEntries(Object.keys(d).sort().map((k) => [k, d[k].slice().sort()])));

function cases(): { csp: CSP; start: Domains }[] {
  const out = AC4_PROBLEMS.filter((k) => !k.startsWith("lt40")).map(ac4Problem);
  for (let s = 1; s <= 150; s++) {
    const csp = randomBinaryCsp(8, 2 + (s % 5), 0.5, 0.15 + (s % 7) * 0.08, 900 + s);
    out.push({ csp, start: csp.domains });
  }
  return out;
}

describe("AC-4", () => {
  it("ends with the same domains and verdict as AC-3, and as the CSP Lab's AC-3", () => {
    let wipeouts = 0;
    for (const { csp, start } of cases()) {
      const a4 = ac4(csp, start);
      const a3 = ac3Count(csp, start);
      const lab = runAC3(csp, start).at(-1)!.state;
      expect(a4.ok).toBe(a3.ok);
      expect(lab.status === "consistent").toBe(a3.ok);
      if (a3.ok) {
        expect(sorted(a4.domains)).toBe(sorted(a3.domains));
        expect(sorted(lab.domains)).toBe(sorted(a3.domains));
      } else wipeouts++;
      expect(a3.checks).toBe(lab.checks);
    }
    expect(wipeouts).toBeGreaterThan(10);
  });

  it("leaves each remaining value's counter equal to its supports in the final domains", () => {
    for (const { csp, start } of cases()) {
      const r = ac4(csp, start);
      if (!r.ok) continue;
      for (const [xi, xj] of allArcs(csp)) {
        const cs = csp.constraints.filter((c) => c.active && c.scope.includes(xi) && c.scope.includes(xj));
        for (const a of r.domains[xi]) {
          const supports = r.domains[xj].filter((b) => cs.every((c) => (c.scope[0] === xi ? satisfiesPair(c, a, b) : satisfiesPair(c, b, a)))).length;
          expect(r.counter[counterKey(xi, a, xj)]).toBe(supports);
          expect(supports).toBeGreaterThan(0);
        }
      }
    }
  });

  it("checks each pair at most once and decrements at most once per support entry", () => {
    for (const { csp, start } of cases()) {
      const r = ac4(csp, start);
      const bound = allArcs(csp).reduce((t, [a, b]) => t + start[a].length * start[b].length, 0);
      expect(r.initChecks).toBeLessThanOrEqual(bound);
      expect(r.decrements).toBeLessThanOrEqual(r.supportEntries);
      if (r.ok) expect(r.initRemoved + r.propRemoved).toBe(Object.values(start).flat().length - Object.values(r.domains).flat().length);
    }
    // with nothing to delete during counting, every pair is checked: 56 arcs × 64 pairs on 8-queens
    expect(ac4(ac4Problem("queens8").csp).initChecks).toBe(56 * 64);
  });

  it("traces the A < B < C example", () => {
    const r = ac4(ac4Problem("chain").csp);
    expect(r.events[0]).toEqual({ kind: "count", xi: "A", xj: "B", counts: { "1": 2, "2": 1, "3": 0 }, removed: ["3"], checks: 9 });
    expect(r.domains).toEqual({ A: ["1"], B: ["2"], C: ["3"] });
    expect([r.initRemoved, r.propRemoved, r.decrements, r.pops]).toEqual([5, 1, 2, 6]);
    const pop = r.events.find((e) => e.kind === "pop" && e.x === "B" && e.v === "3");
    expect(pop).toEqual({ kind: "pop", x: "B", v: "3", decrements: [{ xi: "A", a: "1", to: 1 }, { xi: "A", a: "2", to: 0 }], skipped: 0, removed: [{ xi: "A", a: "2" }] });
  });

  it("frames replay the run", () => {
    for (const k of ["chain", "australiaWaNt", "schedule", "lt5", "queens8q1"] as const) {
      const { csp, start } = ac4Problem(k);
      const r = ac4(csp, start);
      const f = ac4Frames(start, r);
      expect(f).toHaveLength(r.events.length + 1);
      const last = f.at(-1)!;
      expect(last.domains).toEqual(r.domains);
      expect(last.queue).toEqual([]);
      expect([last.checks, last.decrements]).toEqual([r.initChecks, r.decrements]);
      expect(last.counter).toEqual(r.counter);
    }
  });

  it("a chain in either constraint order ends at Xi = i", () => {
    for (const order of ["forward", "reverse"] as const) {
      const r = ac4(ltChain(12, 12, order));
      expect(Object.entries(r.domains).map(([v, d]) => `${v}:${d.join()}`)).toEqual(Array.from({ length: 12 }, (_, i) => `X${i + 1}:${i + 1}`));
    }
  });

  it("the recorded table is what the code computes", () => {
    const rows = [...AC4_PROBLEMS.map(ac4Row), ...AC4_RANDOM_CASES.map((c) => ac4RandomRow(c))];
    expect(rows.map((r) => [r.label, r.ac3Checks, r.ac3Revisions, r.ac4InitChecks, r.ac4Decrements, r.ac4Support, r.removed, r.wipeouts, r.ac4Ahead, r.of])).toEqual(AC4_RECORDED);
  }, 120000);
});

function satisfiesPair(c: Constraint, first: string, second: string) {
  return satisfies(c.relation, first, second);
}
