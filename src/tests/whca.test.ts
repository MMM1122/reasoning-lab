import { describe, expect, it } from "vitest";
import { whca, whcaRow, whcaVariantRows, windowSearch, WHCA_MAX_STEPS, WHCA_VARIANTS, WHCA_WINDOWS } from "@/lib/algorithms/whca";
import { bfsFrom, conflicts, mapfInstance, steps4, MAPF_AGENTS } from "@/lib/algorithms/mapf";
import { parseMap } from "@/lib/algorithms/jps";
import { WHCA_RECORDED } from "@/labs/search/WhcaLab";
import { WHCA_VARIANT_RECORDED } from "@/labs/search/WhcaPriorityLab";

describe("windowed cooperative pathfinding", () => {
  it("a window search pays one per step, nothing for waiting on the goal, plus the distance left", () => {
    const map = parseMap(["S....G"]);
    const d = bfsFrom(map, 5);
    const p = windowSearch({ map, starts: [0], goals: [5] }, 0, 0, 2, d, new Set(), new Set(), { n: 0 });
    expect(p).toEqual([0, 1, 2]);
    // a reservation on cell 1 at τ = 1 makes it wait one step
    const q = windowSearch({ map, starts: [0], goals: [5] }, 0, 0, 2, d, new Set([1 * 3 + 1]), new Set(), { n: 0 });
    expect(q).toEqual([0, 0, 1]);
    // on its goal the agent stays put for free
    expect(windowSearch({ map, starts: [5], goals: [5] }, 0, 5, 4, d, new Set(), new Set(), { n: 0 })).toEqual([5, 5, 5, 5, 5]);
  });

  it("a short window pushes an agent past its goal where a long one steps aside", () => {
    const map = parseMap([".....", "#.###"]);
    const inst = { map, starts: [0, 1], goals: [3, 2] };
    const short = whca(inst, 2);
    expect(short.outcome).toBe("timeout");
    expect(short.paths[0].slice(0, 5)).toEqual([0, 1, 2, 3, 3]);
    expect(short.paths[1].slice(0, 5)).toEqual([1, 2, 3, 4, 4]);
    expect(short.paths[0]).toHaveLength(WHCA_MAX_STEPS + 1);
    const long = whca(inst, 16);
    expect(long.outcome).toBe("solved");
    expect(long.paths).toEqual([[0, 1, 2, 3], [1, 6, 1, 2]]);
    expect(long.cost).toBe(6);
  });

  it("runs never collide, move legally, and solved runs end with every agent home", () => {
    for (let di = 0; di < 4; di++)
      for (const k of MAPF_AGENTS.slice(0, 3))
        for (let s = 0; s < 5; s++) {
          const inst = mapfInstance(di, k, s);
          for (const W of WHCA_WINDOWS) {
            const r = whca(inst, W);
            expect(conflicts(r.paths)).toEqual([]);
            r.paths.forEach((p, a) => {
              expect(p[0]).toBe(inst.starts[a]);
              p.forEach((c, t) => t && expect(steps4(inst.map, p[t - 1])).toContain(c));
              if (r.outcome === "solved") expect(p[p.length - 1]).toBe(inst.goals[a]);
            });
            expect(r.paths[0].length - 1).toBeLessThanOrEqual(WHCA_MAX_STEPS);
          }
        }
  }, 120000);

  it("the recorded table", () => {
    const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
    const rows = [0, 1, 2, 3].flatMap((di) => MAPF_AGENTS.map((k) => whcaRow(di, k)));
    const round = (r: ReturnType<typeof whcaRow>) => ({ ...r, prioRatio: r4(r.prioRatio), windows: r.windows.map((c) => ({ ...c, ratio: r4(c.ratio), expanded: r4(c.expanded) })) });
    expect(rows.map(round)).toEqual(WHCA_RECORDED);
    const d = WHCA_RECORDED.find((r) => r.density === 0.1 && r.agents === 8)!;
    expect([d.prioFailed, d.windows[0].boxed + d.windows[0].timeout, d.windows[2].boxed + d.windows[2].timeout]).toEqual([3, 27, 3]);
    // failures never grow with the window
    for (const r of WHCA_RECORDED) {
      const f = r.windows.map((c) => c.boxed + c.timeout);
      for (let i = 1; i < f.length; i++) expect(f[i]).toBeLessThanOrEqual(f[i - 1]);
    }
  }, 300000);

  it("rotation changes who plans first each round; yielding moves resting agents to the end", () => {
    const inst = { map: parseMap([".....", "#.###"]), starts: [0, 1], goals: [3, 2] };
    const rot = whca(inst, 2, WHCA_MAX_STEPS, { rotate: true });
    expect(rot.rounds.slice(0, 6).map((r) => r.order)).toEqual([[0, 1], [1, 0], [0, 1], [1, 0], [0, 1], [1, 0]]);
    expect(rot.outcome).toBe("timeout");
    // from time 2 the two agents shuttle between the same cells
    expect(rot.paths[0].slice(0, 8)).toEqual([0, 1, 1, 2, 1, 2, 1, 2]);
    expect(rot.paths[1].slice(0, 8)).toEqual([1, 2, 2, 3, 2, 3, 2, 3]);
    const y = whca(inst, 2, WHCA_MAX_STEPS, { yieldGoal: true });
    for (const r of y.rounds) {
      const resting = r.order.map((i) => y.paths[i][r.t0] === inst.goals[i]);
      // no resting agent plans before a moving one
      expect(resting).toEqual([...resting].sort((a, b) => Number(a) - Number(b)));
    }
  });

  it("every variant runs collision-free", () => {
    for (let di = 0; di < 4; di++)
      for (const k of MAPF_AGENTS.slice(1, 4))
        for (let s = 0; s < 4; s++) {
          const inst = mapfInstance(di, k, s);
          for (const v of WHCA_VARIANTS) {
            const r = whca(inst, 4, WHCA_MAX_STEPS, v);
            expect(conflicts(r.paths)).toEqual([]);
            if (r.outcome === "solved") r.paths.forEach((p, a) => expect(p[p.length - 1]).toBe(inst.goals[a]));
          }
        }
  }, 120000);

  it("the recorded priority-variant table", () => {
    const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
    const rows = [0, 1, 2, 3].flatMap((di) => MAPF_AGENTS.flatMap((k) => whcaVariantRows(di, k)));
    expect(rows.map((r) => ({ ...r, variants: r.variants.map((c) => ({ ...c, ratio: r4(c.ratio) })) }))).toEqual(WHCA_VARIANT_RECORDED);
    // the fixed variant is the windowed table's run
    for (const r of WHCA_VARIANT_RECORDED) {
      const base = WHCA_RECORDED.find((x) => x.density === r.density && x.agents === r.agents)!.windows.find((c) => c.w === r.w)!;
      expect([r.variants[0].solved, r.variants[0].boxed, r.variants[0].timeout]).toEqual([base.solved, base.boxed, base.timeout]);
      // no variant fails more often than fixed priorities
      for (const c of r.variants) expect(c.boxed + c.timeout).toBeLessThanOrEqual(r.variants[0].boxed + r.variants[0].timeout);
    }
  }, 300000);
});
