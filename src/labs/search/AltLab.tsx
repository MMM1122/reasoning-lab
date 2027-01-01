"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { ALT_COUNTS, ALT_MAPS, ALT_QUERIES, altH, altQueries, astarWith, landmarkSeed, placeLandmarks, type AltRow, type Placement } from "@/lib/algorithms/alt";
import { octile, randomMap, JPS_DENSITIES, JPS_SEED } from "@/lib/algorithms/jps";
import { MapView } from "./JpsLab";

const c = (placement: AltRow["cells"][number]["placement"], k: number, expanded: number, accuracy: number, pre: number, payback: number) => ({ placement, k, expanded, accuracy, pre, payback, mismatch: 0 });
/** altRow(di) for every density (4 d.p.); recomputed by a unit test. */
export const ALT_RECORDED: AltRow[] = [
  { density: 0, componentSize: 1024, queries: 600, cells: [c("octile", 0, 34.7767, 1, 0, 0), ...[1, 2, 4, 8].flatMap((k) => [c("random", k, 34.7767, 1, 1024 * k, Infinity)]), ...[1, 2, 4, 8].map((k) => c("farthest", k, 34.7767, 1, 1024 * k, Infinity))] },
  {
    density: 0.1,
    componentSize: 921.8,
    queries: 600,
    cells: [c("octile", 0, 42.5483, 0.9586, 0, 0), c("random", 1, 39.9917, 0.9628, 921.8, 361), c("random", 2, 38.4167, 0.9645, 1843.5, 447), c("random", 4, 34.98, 0.9689, 3687.1, 488), c("random", 8, 30.9433, 0.9743, 7374.1, 636), c("farthest", 1, 38.2917, 0.9666, 921.8, 217), c("farthest", 2, 36.325, 0.9701, 1843.5, 297), c("farthest", 4, 32.4217, 0.977, 3687.1, 365), c("farthest", 8, 28.845, 0.9823, 7374.1, 539)],
  },
  {
    density: 0.2,
    componentSize: 813.6,
    queries: 600,
    cells: [c("octile", 0, 70.0133, 0.8873, 0, 0), c("random", 1, 63.2967, 0.8995, 813.6, 122), c("random", 2, 57.61, 0.9096, 1627.3, 132), c("random", 4, 48.7933, 0.9253, 3254.5, 154), c("random", 8, 40.7583, 0.945, 6509.1, 223), c("farthest", 1, 61.1733, 0.9107, 813.6, 93), c("farthest", 2, 55.1367, 0.9266, 1627.3, 110), c("farthest", 4, 42.575, 0.953, 3254.5, 119), c("farthest", 8, 35.3317, 0.9671, 6509.1, 188)],
  },
  {
    density: 0.3,
    componentSize: 696,
    queries: 600,
    cells: [c("octile", 0, 100.4717, 0.7653, 0, 0), c("random", 1, 81.95, 0.8203, 696, 38), c("random", 2, 69.59, 0.8465, 1392, 46), c("random", 4, 57.6583, 0.885, 2784, 66), c("random", 8, 44.3283, 0.9216, 5568, 100), c("farthest", 1, 74.9983, 0.8449, 696, 28), c("farthest", 2, 60.5133, 0.8852, 1392, 35), c("farthest", 4, 44.1667, 0.9336, 2784, 50), c("farthest", 8, 35.9283, 0.9584, 5568, 87)],
  },
];

const MAPS_SHOWN = 30;

/** Differential (landmark) heuristics against the octile distance, over many queries on one map. */
export function AltLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const row = ALT_RECORDED[2];
  const oct = row.cells[0];
  const best = row.cells.find((x) => x.placement === "farthest" && x.k === 8)!;
  const share = best.expanded / oct.expanded;
  const answer = share < 0.25 ? 2 : share < 0.7 ? 1 : 0;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-alt-lab>
      <h3 className="font-medium">{t("Landmark heuristics: paying once for better estimates", "地标启发式：一次付出，换来更好的估计")}</h3>
      <p className="text-sm">
        {t(
          "The octile distance ignores walls, so on a cluttered map it underestimates and A* expands cells it did not need to. If many routes will be planned on the same map, it can pay to do some work up front. Pick a few landmark cells and compute, once, the true distance from each landmark to every cell. For any start and goal, the triangle inequality turns those stored distances into a lower bound on the true distance, often much closer than the octile distance. This is the differential heuristic, used by the ALT algorithm (A*, landmarks and the triangle inequality).",
          "八方向距离（octile distance）忽略墙，所以在障碍多的地图上它会低估，A* 会扩展本不需要的格子。如果要在同一张地图上规划很多条路线，预先做一些工作可能是值得的。选几个地标（landmark）格子，一次性算出每个地标到每个格子的真实距离。对任意起点和目标，三角不等式把这些存下的距离变成真实距离的一个下界，往往比八方向距离接近得多。这就是差分启发式（differential heuristic），ALT 算法（A*、地标与三角不等式）使用的就是它。",
        )}
      </p>
      <TeX block>{"d(s, g) \\ge |d(L, s) - d(L, g)|"}</TeX>
      <TeX block>{"h(s) = \\max\\big(\\mathrm{octile}(s, g),\\ \\max_{L} |d(L, s) - d(L, g)|\\big)"}</TeX>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `d(a, b): the true cheapest cost between cells a and b (the grid's moves go both ways at the same cost, so d(a, b) = d(b, a)); L: a landmark. The first line is the triangle inequality: going from L to g costs at most d(L, s) + d(s, g), so d(s, g) ≥ d(L, g) − d(L, s), and swapping the roles of s and g gives the other sign. Each term never overestimates and changes by at most a step's cost from one cell to the next, so their maximum is admissible and consistent, and A* still returns the cheapest path. The stored distances come from one uniform-cost search per landmark, which expands every cell of the region: that is the set-up cost. Goldberg and Harrelson (2005) introduced ALT for road networks; here landmarks and queries lie in each map's largest connected region of free cells, on the same ${JPS_DENSITIES.length} obstacle densities as above.`,
          `d(a, b)：格子 a 与 b 之间真实的最便宜代价（网格上的移动双向代价相同，所以 d(a, b) = d(b, a)）；L：一个地标。第一行是三角不等式：从 L 到 g 的代价至多为 d(L, s) + d(s, g)，所以 d(s, g) ≥ d(L, g) − d(L, s)，交换 s 与 g 的角色就得到另一个符号。每一项都从不高估，并且从一个格子到下一个格子最多变化一步的代价，所以它们的最大值是可采纳且一致的，A* 仍然返回最便宜的路径。存下的距离来自每个地标的一次一致代价搜索，它会扩展区域中的每个格子：这就是预处理代价。Goldberg 和 Harrelson（2005）为道路网络提出了 ALT；这里地标和查询都位于每张地图最大的连通空闲区域中，障碍密度与上面相同（${JPS_DENSITIES.length} 种）。`,
        )}
      </p>
      <AltExplorer />
      <Predict
        question={{
          en: `On maps with ${Math.round(100 * row.density)}% obstacles, 8 landmarks placed far apart raise h(start) from ${(100 * oct.accuracy).toFixed(1)}% to ${(100 * best.accuracy).toFixed(1)}% of the true cost, on average over ${row.queries} queries. What share of the octile A*'s expansions does A* with the landmarks still need?`,
          zh: `在障碍为 ${Math.round(100 * row.density)}% 的地图上，8 个相距较远的地标把 h(start) 从真实代价的 ${(100 * oct.accuracy).toFixed(1)}% 提高到 ${(100 * best.accuracy).toFixed(1)}%（${row.queries} 次查询的平均）。使用地标的 A* 还需要八方向 A* 多少比例的扩展？`,
        }}
        options={[
          { en: "About 90%: the estimate improved by only a few points", zh: "大约 90%：估计只提高了几个百分点" },
          { en: "About half", zh: "大约一半" },
          { en: "Under a quarter", zh: "不到四分之一" },
        ]}
        answer={answer}
        explanation={{
          en: `About half: ${best.expanded.toFixed(1)} cells per query against ${oct.expanded.toFixed(1)}, ${(100 * share).toFixed(1)}%. A few points of accuracy at the start matter because A* expands every cell whose f is below the true cost, and on a cluttered map there are many cells whose octile f is just below it. But the landmarks cost ${best.pre.toFixed(0)} expansions to set up, so on these maps it takes ${best.payback} queries before the saving covers that cost.`,
          zh: `大约一半：每次查询 ${best.expanded.toFixed(1)} 个格子，对比 ${oct.expanded.toFixed(1)} 个，即 ${(100 * share).toFixed(1)}%。起点处几个百分点的精度之所以重要，是因为 A* 会扩展每个 f 低于真实代价的格子，而在障碍多的地图上有很多格子的八方向 f 只比它低一点点。但这些地标需要 ${best.pre.toFixed(0)} 次扩展来预处理，所以在这些地图上要 ${best.payback} 次查询，节省下来的才能抵消这个代价。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <AltTable />}
    </div>
  );
}

/** One seeded map and query: A* with the octile distance beside A* with landmarks. */
export function AltExplorer({ initialDensity = 2, initialMap = 1, initialQuery = 5, initialCount = 4, initialPlacement = "farthest" }: { initialDensity?: number; initialMap?: number; initialQuery?: number; initialCount?: number; initialPlacement?: Placement }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const [m, setM] = useState(initialMap);
  const [q, setQ] = useState(initialQuery);
  const [k, setK] = useState(initialCount);
  const [placement, setPlacement] = useState<Placement>(initialPlacement);
  const map = randomMap(di, m);
  const queries = altQueries(map, di, m);
  const [s, g] = queries[Math.min(q, queries.length - 1)];
  const lm = placeLandmarks(map, k, placement, landmarkSeed(di, m));
  const base = astarWith(map, s, g, (x) => octile(map, x, g));
  const alt = astarWith(map, s, g, altH(map, lm, k, g));
  const hOct = octile(map, s, g);
  const terms = lm.cells.map((L, l) => ({ L, ds: lm.dist[l][s], dg: lm.dist[l][g], v: Math.abs(lm.dist[l][s] - lm.dist[l][g]) }));
  const pre = lm.cost.reduce((a, b) => a + b, 0);
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const rc = (i: number) => t(`(${Math.floor(i / map.w)}, ${i % map.w})`, `（${Math.floor(i / map.w)}, ${i % map.w}）`);
  const placementLabel = (p: Placement) => (p === "random" ? t("at random", "随机") : t("far apart (farthest-point)", "相距较远（最远点）"));
  return (
    <div className="space-y-2 border border-line p-3" data-alt={`${JPS_DENSITIES[di]}|${m + 1}|${q + 1}|${placement}|${k}|${base.cost.toFixed(4)}|${base.expanded},${alt.expanded}|${hOct.toFixed(4)},${alt.hStart.toFixed(4)}|${pre}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("obstacles on the landmark map", "地标地图上的障碍")}</span>
          <select className={`${selectClass} max-w-full`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
            {JPS_DENSITIES.map((dd, i) => (
              <option key={dd} value={i}>
                {`${Math.round(100 * dd)}%`}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("landmarks", "地标数")}</span>
          <select className={`${selectClass} max-w-full`} value={k} onChange={(e) => setK(Number(e.target.value))}>
            {ALT_COUNTS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("landmark placement", "地标放置")}</span>
          <select className={`${selectClass} max-w-full`} value={placement} onChange={(e) => setPlacement(e.target.value as Placement)}>
            {(["farthest", "random"] as Placement[]).map((p) => (
              <option key={p} value={p}>
                {placementLabel(p)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-48 flex-1">
          <Slider label={t("map for landmarks", "地标的地图")} value={m} min={0} max={MAPS_SHOWN - 1} onChange={setM} format={(v) => t(`${v + 1} (seed ${JPS_SEED + 1000 * di + v + 1})`, `${v + 1}（种子 ${JPS_SEED + 1000 * di + v + 1}）`)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("query on this map", "这张地图上的查询")} value={q} min={0} max={ALT_QUERIES - 1} onChange={setQ} format={(v) => t(`${v + 1}: ${rc(queries[v][0])} to ${rc(queries[v][1])}`, `${v + 1}：${rc(queries[v][0])} 到 ${rc(queries[v][1])}`)} />
        </div>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("Cells are written (row, column), counted from 0 at the top left.", "格子写作（行, 列），从左上角的 0 开始计数。")}</p>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("The heuristic at the start", "起点处的启发式")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className={`${head} min-w-36`}>{t("term at the start", "起点处的项")}</th>
              <th className={head}>{"d(L, s)"}</th>
              <th className={head}>{"d(L, g)"}</th>
              <th className={head}>{t("value", "值")}</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-line">
              <td className={cell}>{t("octile distance", "八方向距离")}</td>
              <td className={cell}>–</td>
              <td className={cell}>–</td>
              <td className={`${cell} ${hOct >= alt.hStart - 1e-9 ? "text-accent" : ""}`}>{hOct.toFixed(4)}</td>
            </tr>
            {terms.map((x, l) => (
              <tr key={x.L} className="border-t border-line">
                <td className={cell}>{t(`landmark ${l + 1} ${rc(x.L)}`, `地标 ${l + 1} ${rc(x.L)}`)}</td>
                <td className={cell}>{x.ds.toFixed(4)}</td>
                <td className={cell}>{x.dg.toFixed(4)}</td>
                <td className={`${cell} ${Math.abs(x.v - alt.hStart) < 1e-9 && alt.hStart > hOct + 1e-9 ? "text-accent" : ""}`}>{x.v.toFixed(4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          `From ${rc(s)} to ${rc(g)} the cheapest path costs ${base.cost.toFixed(4)}. The octile distance estimates ${hOct.toFixed(4)}; with the landmarks the estimate is the largest value in the table, ${alt.hStart.toFixed(4)}${alt.hStart > hOct + 1e-9 ? "" : " (no landmark beats the octile distance here)"}. A* expanded ${base.expanded} cells with the octile distance and ${alt.expanded} with the landmarks, whose ${k} searches cost ${pre} expansions once for the whole map.`,
          `从 ${rc(s)} 到 ${rc(g)} 最便宜的路径代价为 ${base.cost.toFixed(4)}。八方向距离估计为 ${hOct.toFixed(4)}；使用地标时，估计是表中最大的值 ${alt.hStart.toFixed(4)}${alt.hStart > hOct + 1e-9 ? "" : "（这里没有地标胜过八方向距离）"}。A* 用八方向距离扩展了 ${base.expanded} 个格子，用地标扩展了 ${alt.expanded} 个；这些地标的 ${k} 次搜索一共花费 ${pre} 次扩展，整张地图只需做一次。`,
        )}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <figure className="space-y-1">
          <MapView
            map={map}
            label={t(`A* with the octile distance: ${base.expanded} cells expanded`, `使用八方向距离的 A*：扩展了 ${base.expanded} 个格子`)}
            marks={[
              { cells: new Set(base.order), color: "var(--explored)" },
              { cells: new Set(base.path), color: "var(--solution)" },
            ]}
          />
          <figcaption className="font-mono text-[11px] text-muted">{t("octile distance: expanded cells (muted green) and the path (bright green)", "八方向距离：被扩展的格子（浅绿）和路径（亮绿）")}</figcaption>
        </figure>
        <figure className="space-y-1">
          <MapView
            map={map}
            label={t(`A* with ${k} landmarks: ${alt.expanded} cells expanded`, `使用 ${k} 个地标的 A*：扩展了 ${alt.expanded} 个格子`)}
            marks={[
              { cells: new Set(alt.order), color: "var(--explored)" },
              { cells: new Set(alt.path), color: "var(--solution)" },
              { cells: new Set(lm.cells), color: "var(--current)" },
            ]}
          />
          <figcaption className="font-mono text-[11px] text-muted">{t(`${k} landmarks (amber): expanded cells (muted green) and the same-cost path (bright green)`, `${k} 个地标（琥珀色）：被扩展的格子（浅绿）和代价相同的路径（亮绿）`)}</figcaption>
        </figure>
      </div>
    </div>
  );
}

/** Landmark counts and placements over the seeded maps, with the set-up cost. */
export function AltTable({ rows = ALT_RECORDED, initialDensity = 2 }: { rows?: AltRow[]; initialDensity?: number }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const r = rows[di];
  const oct = r.cells[0].expanded;
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  return (
    <div className="space-y-2" data-alt-table={`${r.density}:${r.cells.map((x) => `${x.expanded}/${x.payback}`).join(" ")}`}>
      <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
        <span className="font-mono text-muted">{t("obstacles in the table", "表中的障碍")}</span>
        <select className={`${selectClass} max-w-full self-start`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
          {rows.map((x, i) => (
            <option key={x.density} value={i}>
              {`${Math.round(100 * x.density)}%`}
            </option>
          ))}
        </select>
      </label>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Landmark heuristic table", "地标启发式表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-36`}>{t("heuristic", "启发式")}</th>
              <th className={head}>{t("expanded per query", "每次查询的扩展数")}</th>
              <th className={head}>{t("share of octile", "占八方向的比例")}</th>
              <th className={head}>{t("h(start) / true cost", "h(start) / 真实代价")}</th>
              <th className={head}>{t("set-up expansions per map", "每张地图的预处理扩展数")}</th>
              <th className={head}>{t("queries to pay back", "回本所需查询数")}</th>
            </tr>
          </thead>
          <tbody>
            {r.cells.map((x) => (
              <tr key={`${x.placement}${x.k}`} className="border-t border-line">
                <td className={cell}>{x.placement === "octile" ? t("octile distance", "八方向距离") : x.placement === "random" ? t(`${x.k} at random`, `${x.k} 个，随机`) : t(`${x.k} far apart`, `${x.k} 个，相距较远`)}</td>
                <td className={cell}>{x.expanded.toFixed(1)}</td>
                <td className={cell}>{`${((100 * x.expanded) / oct).toFixed(1)}%`}</td>
                <td className={cell}>{x.accuracy.toFixed(3)}</td>
                <td className={cell}>{x.pre.toFixed(0)}</td>
                <td className={cell}>{x.placement === "octile" ? "–" : x.payback === Infinity ? t("never", "永不") : x.payback}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${ALT_MAPS} seeded maps, ${ALT_QUERIES} seeded queries each (${r.queries} in all); largest free region ${r.componentSize.toFixed(1)} cells on average. Set-up: cells expanded by the landmarks' uniform-cost searches. Queries to pay back: set-up divided by the expansions saved per query, rounded up. Every landmark search returned the same path cost as the octile A*.`,
          `${ALT_MAPS} 张带种子地图，每张 ${ALT_QUERIES} 个带种子查询（共 ${r.queries} 个）；最大空闲区域平均 ${r.componentSize.toFixed(1)} 个格子。预处理：地标的一致代价搜索扩展的格子数。回本所需查询数：预处理除以每次查询节省的扩展数，向上取整。每次使用地标的搜索都返回与八方向 A* 相同的路径代价。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "Landmarks help more as the map gets more cluttered, because the octile distance gets worse: on the empty maps it is already exact and no landmark can improve on it. Placing landmarks far apart, near the edges of the region, beat random placement at every count and every obstacle density, because a landmark gives a tight bound for s and g that lie roughly in line with it, and landmarks on the outside line up with more pairs. More landmarks always cut expansions further, but each one costs a full search of the map, so on these small maps a single landmark pays back fastest. The set-up is worth it only when the map stays fixed over dozens or hundreds of queries, which is the situation ALT was designed for.",
          "地图障碍越多，地标帮助越大，因为八方向距离变得更差：在空地图上它已经是精确的，任何地标都无法改进。把地标放得相距较远、靠近区域边缘，在每个数量、每种障碍密度下都胜过随机放置，因为当 s 和 g 大致与地标在一条线上时，地标给出的界很紧，而位于外侧的地标能与更多的点对对齐。地标越多，扩展总是越少，但每个地标都要对整张地图做一次完整搜索，所以在这些小地图上，单个地标回本最快。只有当地图在几十或几百次查询中保持不变时，预处理才值得，这正是 ALT 所针对的情形。",
        )}
      </p>
    </div>
  );
}
