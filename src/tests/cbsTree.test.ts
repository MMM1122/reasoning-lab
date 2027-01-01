import { describe, expect, it } from "vitest";
import { cbsTrace, choiceRow, MAPF_AGENTS } from "@/lib/algorithms/cbsTree";
import { cbs, conflicts, independent, mapfInstance, prioritized } from "@/lib/algorithms/mapf";
import { parseMap } from "@/lib/algorithms/jps";
import { CHOICE_RECORDED } from "@/labs/search/CbsLab";

describe("conflict-based search's constraint tree", () => {
  it("the two children of a cardinal conflict", () => {
    const map = parseMap(["S..G", "#.##"]);
    const tr = cbsTrace({ map, starts: [0, 2], goals: [1, 5] });
    expect(tr.expanded).toEqual([0, 1]);
    expect(tr.nodes[0].splitClass).toBe("cardinal");
    expect(tr.nodes[0].split).toEqual({ a: 0, b: 1, t: 1, kind: "vertex", cells: [1] });
    expect(tr.nodes.map((n) => n.cost)).toEqual([3, 4, 4]);
    expect(tr.nodes[1].added).toEqual({ agent: 0, kind: "vertex", cells: [1], t: 1 });
    expect(conflicts(tr.nodes[1].paths)).toEqual([]);
    expect(tr.nodes[2].paths[1]).toEqual([2, 2, 1, 5]);
    expect(conflicts(tr.nodes[2].paths)).toHaveLength(1);
  });

  it("the first-conflict rule is the plain CBS of the multi-agent lab, node for node", () => {
    for (let di = 0; di < 4; di++)
      for (const k of MAPF_AGENTS.slice(0, 3))
        for (let s = 0; s < 6; s++) {
          const inst = mapfInstance(di, k, s);
          const a = cbs(inst);
          const b = cbsTrace(inst, "first");
          expect(b.expanded.length).toBe(a.nodes);
          expect(b.solution === null ? Infinity : b.nodes[b.solution].cost).toBe(a.cost);
        }
  }, 120000);

  it("both rules return the same optimal cost, with every node a valid tree node", () => {
    for (let di = 0; di < 4; di++)
      for (const k of MAPF_AGENTS.slice(0, 3))
        for (let s = 0; s < 6; s++) {
          const inst = mapfInstance(di, k, s);
          const f = cbsTrace(inst, "first");
          const c = cbsTrace(inst, "cardinal");
          if (f.solution === null || c.solution === null) continue;
          expect(c.nodes[c.solution].cost).toBe(f.nodes[f.solution].cost);
          const lower = independent(inst).cost;
          const p = prioritized(inst);
          if (p.paths) expect(c.nodes[c.solution].cost).toBeLessThanOrEqual(p.cost);
          for (const tr of [f, c]) {
            // costs never fall from parent to child, and expansion order is by cost
            for (const n of tr.nodes) if (n.parent !== null) expect(n.cost).toBeGreaterThanOrEqual(tr.nodes[n.parent].cost);
            const costs = tr.expanded.map((id) => tr.nodes[id].cost);
            expect(costs).toEqual([...costs].sort((x, y) => x - y));
            expect(costs[0]).toBe(lower);
            // a cardinal split raises both children
            for (const id of tr.expanded) {
              const n = tr.nodes[id];
              if (n.splitClass === "cardinal") for (const ch of n.children!) expect(tr.nodes[ch].cost).toBeGreaterThan(n.cost);
            }
          }
        }
  }, 120000);

  it("the recorded table", () => {
    const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
    const rows = [0, 1, 2, 3].flatMap((di) => MAPF_AGENTS.map((k) => choiceRow(di, k)));
    expect(rows.map((r) => Object.fromEntries(Object.entries(r).map(([a, v]) => [a, r4(v)])))).toEqual(CHOICE_RECORDED);
    const d = CHOICE_RECORDED.find((r) => r.density === 0.2 && r.agents === 6)!;
    expect([d.both, d.firstSolved, d.cardinalSolved]).toEqual([47, 47, 50]);
    expect(d.cardinalNodes / d.firstNodes).toBeLessThan(0.2);
  }, 600000);
});
