import { describe, expect, it } from "vitest";
import { buildAbstract, clusterOf, findEntrances, hpaQuery, hpaRow, CLUSTER, HPA_WIDE } from "@/lib/algorithms/hpa";
import { altQueries, astarWith } from "@/lib/algorithms/alt";
import { moves } from "@/lib/algorithms/biAstar";
import { octile, parseMap, randomMap } from "@/lib/algorithms/jps";
import { HPA_RECORDED } from "@/labs/search/HpaLab";

const legal = (map: ReturnType<typeof randomMap>, path: number[]) => {
  let cost = 0;
  for (let k = 1; k < path.length; k++) {
    const mv = moves(map, path[k - 1]).find(([j]) => j === path[k]);
    expect(mv).toBeDefined();
    cost += mv![1];
  }
  return cost;
};

describe("hierarchical pathfinding (HPA*)", () => {
  it("entrances are maximal free runs across borders, with 1 or 2 transitions by width", () => {
    for (let m = 0; m < 5; m++) {
      const map = randomMap(1, m);
      for (const e of findEntrances(map)) {
        expect(e.transitions.length).toBe(e.cells.length < HPA_WIDE ? 1 : 2);
        for (const [a, b] of e.transitions) {
          expect(map.blocked[a] + map.blocked[b]).toBe(0);
          expect(clusterOf(map, a)).not.toBe(clusterOf(map, b));
          expect(moves(map, a).some(([j, c]) => j === b && c === 1)).toBe(true);
        }
      }
    }
    // an empty 32 × 32 map: 24 borders, each one entrance of width 8 → 2 transitions
    const open = buildAbstract(randomMap(0, 0));
    expect(open.entrances).toHaveLength(2 * 4 * 3);
    // 96 transition cells, but the 4 cells around each of the 9 inner cluster corners end both a vertical and a
    // horizontal run, so 36 are shared
    expect(open.nodes).toHaveLength(2 * 2 * 24 - 4 * 9);
  });

  it("intra-cluster links are true in-cluster distances with stored legal paths", () => {
    const map = randomMap(2, 1);
    const G = buildAbstract(map);
    for (const [a, list] of G.edges)
      for (const [b, c, cells] of list) {
        expect(cells[0]).toBe(a);
        expect(cells[cells.length - 1]).toBe(b);
        expect(legal(map, cells)).toBeCloseTo(c, 9);
        if (clusterOf(map, a) === clusterOf(map, b)) for (const x of cells) expect(clusterOf(map, x)).toBe(clusterOf(map, a));
        expect(c).toBeGreaterThanOrEqual(octile(map, a, b) - 1e-9);
      }
  });

  it("finds a path exactly when A* does, legal and never shorter than optimal", () => {
    for (const di of [1, 2, 3])
      for (let m = 0; m < 10; m++) {
        const map = randomMap(di, m);
        const G = buildAbstract(map);
        for (const [s, g] of altQueries(map, di, m, 10)) {
          const a = astarWith(map, s, g, (x) => octile(map, x, g));
          const r = hpaQuery(map, G, s, g);
          expect(r.cost === Infinity).toBe(a.cost === Infinity);
          if (a.cost === Infinity) continue;
          expect(r.path[0]).toBe(s);
          expect(r.path[r.path.length - 1]).toBe(g);
          expect(legal(map, r.path)).toBeCloseTo(r.cost, 9);
          expect(r.cost).toBeGreaterThanOrEqual(a.cost - 1e-9);
        }
      }
  });

  it("a start and goal cut off from each other inside one cluster are still joined through a neighbour", () => {
    // a wall inside the top-left cluster separates S from G locally; the way round leaves the cluster
    const rows = Array.from({ length: 16 }, () => ".".repeat(16).split(""));
    for (let r = 0; r < 7; r++) rows[r][3] = "#";
    rows[0][0] = "S";
    rows[0][6] = "G";
    const map = parseMap(rows.map((r) => r.join("")));
    const r = hpaQuery(map, buildAbstract(map), map.start, map.goal);
    const a = astarWith(map, map.start, map.goal, (x) => octile(map, x, map.goal));
    expect(clusterOf(map, map.start)).toBe(clusterOf(map, map.goal));
    expect(r.cost).toBeGreaterThanOrEqual(a.cost - 1e-9);
    expect(r.cost).toBeLessThan(Infinity);
    expect(CLUSTER).toBe(8);
  });

  it("the recorded table matches a fresh computation", () => {
    HPA_RECORDED.forEach((rec, di) => {
      const r = hpaRow(di);
      for (const k of Object.keys(rec) as (keyof typeof rec)[]) expect(r[k]).toBeCloseTo(rec[k], 4);
      expect(r.missed).toBe(0);
    });
  }, 120000);
});
