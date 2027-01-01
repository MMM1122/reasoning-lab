"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { eesGrid, EES_DOMAINS, type EesDomain } from "@/lib/algorithms/ees";
import { ptsOptimal, ptsSearch, PTS_ALGOS, PTS_FACTORS, PTS_PROBLEMS, PTS_WEIGHT, type PtsAlgo, type PtsRow } from "@/lib/algorithms/potential";

/** ptsRows() (recomputed by a unit test). */
export const PTS_RECORDED: PtsRow[] = [
  { domain: "life", factor: 1.1, algo: "pts", expansions: 838.49, ratio: 1.048, fewest: 8, reexpanded: 0.547 },
  { domain: "life", factor: 1.1, algo: "astar", expansions: 265.62, ratio: 1.003, fewest: 71, reexpanded: 0 },
  { domain: "life", factor: 1.1, algo: "greedy", expansions: 1970.34, ratio: 1.085, fewest: 17, reexpanded: 0.699 },
  { domain: "life", factor: 1.1, algo: "wastar", expansions: 1103.11, ratio: 1.058, fewest: 4, reexpanded: 0.542 },
  { domain: "life", factor: 1.25, algo: "pts", expansions: 935.96, ratio: 1.135, fewest: 13, reexpanded: 0.547 },
  { domain: "life", factor: 1.25, algo: "astar", expansions: 265.62, ratio: 1.003, fewest: 58, reexpanded: 0 },
  { domain: "life", factor: 1.25, algo: "greedy", expansions: 1394.67, ratio: 1.194, fewest: 28, reexpanded: 0.601 },
  { domain: "life", factor: 1.25, algo: "wastar", expansions: 1007.84, ratio: 1.108, fewest: 5, reexpanded: 0.505 },
  { domain: "life", factor: 1.5, algo: "pts", expansions: 773.77, ratio: 1.233, fewest: 12, reexpanded: 0.506 },
  { domain: "life", factor: 1.5, algo: "astar", expansions: 265.62, ratio: 1.003, fewest: 38, reexpanded: 0 },
  { domain: "life", factor: 1.5, algo: "greedy", expansions: 783.34, ratio: 1.327, fewest: 49, reexpanded: 0.463 },
  { domain: "life", factor: 1.5, algo: "wastar", expansions: 867.25, ratio: 1.136, fewest: 3, reexpanded: 0.496 },
  { domain: "life", factor: 2, algo: "pts", expansions: 420.43, ratio: 1.366, fewest: 19, reexpanded: 0.417 },
  { domain: "life", factor: 2, algo: "astar", expansions: 265.62, ratio: 1.003, fewest: 21, reexpanded: 0 },
  { domain: "life", factor: 2, algo: "greedy", expansions: 255.99, ratio: 1.492, fewest: 71, reexpanded: 0.288 },
  { domain: "life", factor: 2, algo: "wastar", expansions: 833.82, ratio: 1.141, fewest: 3, reexpanded: 0.493 },
  { domain: "life", factor: 3, algo: "pts", expansions: 201.61, ratio: 1.48, fewest: 40, reexpanded: 0.295 },
  { domain: "life", factor: 3, algo: "astar", expansions: 265.62, ratio: 1.003, fewest: 11, reexpanded: 0 },
  { domain: "life", factor: 3, algo: "greedy", expansions: 149.26, ratio: 1.546, fewest: 79, reexpanded: 0.229 },
  { domain: "life", factor: 3, algo: "wastar", expansions: 833.82, ratio: 1.141, fewest: 3, reexpanded: 0.493 },
  { domain: "random", factor: 1.1, algo: "pts", expansions: 90.77, ratio: 1.024, fewest: 68, reexpanded: 0.099 },
  { domain: "random", factor: 1.1, algo: "astar", expansions: 356.6, ratio: 1, fewest: 0, reexpanded: 0 },
  { domain: "random", factor: 1.1, algo: "greedy", expansions: 399.75, ratio: 1.075, fewest: 31, reexpanded: 0.427 },
  { domain: "random", factor: 1.1, algo: "wastar", expansions: 287.93, ratio: 1, fewest: 1, reexpanded: 0 },
  { domain: "random", factor: 1.25, algo: "pts", expansions: 62.5, ratio: 1.085, fewest: 42, reexpanded: 0.069 },
  { domain: "random", factor: 1.25, algo: "astar", expansions: 356.6, ratio: 1, fewest: 0, reexpanded: 0 },
  { domain: "random", factor: 1.25, algo: "greedy", expansions: 139.42, ratio: 1.16, fewest: 68, reexpanded: 0.164 },
  { domain: "random", factor: 1.25, algo: "wastar", expansions: 287.93, ratio: 1, fewest: 0, reexpanded: 0 },
  { domain: "random", factor: 1.5, algo: "pts", expansions: 51.91, ratio: 1.137, fewest: 35, reexpanded: 0.052 },
  { domain: "random", factor: 1.5, algo: "astar", expansions: 356.6, ratio: 1, fewest: 0, reexpanded: 0 },
  { domain: "random", factor: 1.5, algo: "greedy", expansions: 55.28, ratio: 1.215, fewest: 92, reexpanded: 0.042 },
  { domain: "random", factor: 1.5, algo: "wastar", expansions: 287.93, ratio: 1, fewest: 0, reexpanded: 0 },
  { domain: "random", factor: 2, algo: "pts", expansions: 45.99, ratio: 1.204, fewest: 67, reexpanded: 0.039 },
  { domain: "random", factor: 2, algo: "astar", expansions: 356.6, ratio: 1, fewest: 0, reexpanded: 0 },
  { domain: "random", factor: 2, algo: "greedy", expansions: 42.86, ratio: 1.229, fewest: 96, reexpanded: 0.021 },
  { domain: "random", factor: 2, algo: "wastar", expansions: 287.93, ratio: 1, fewest: 0, reexpanded: 0 },
  { domain: "random", factor: 3, algo: "pts", expansions: 43.62, ratio: 1.218, fewest: 85, reexpanded: 0.027 },
  { domain: "random", factor: 3, algo: "astar", expansions: 356.6, ratio: 1, fewest: 0, reexpanded: 0 },
  { domain: "random", factor: 3, algo: "greedy", expansions: 42.86, ratio: 1.229, fewest: 98, reexpanded: 0.021 },
  { domain: "random", factor: 3, algo: "wastar", expansions: 287.93, ratio: 1, fewest: 0, reexpanded: 0 },
];

/** ptsSpread(): mean and coefficient of variation of h*(n)/h(n) over the same grids (recomputed by a unit test). */
export const PTS_SPREAD: { domain: EesDomain; mean: number; cv: number }[] = [
  { domain: "life", mean: 2.993, cv: 0.899 },
  { domain: "random", mean: 4.766, cv: 0.267 },
];

const EXPLORER_PROBLEMS = 30;
type T = (en: string, zh: string) => string;
const algoLabel = (t: T, a: PtsAlgo) => (a === "pts" ? t("potential search", "潜力搜索（potential search）") : a === "astar" ? "A*" : a === "greedy" ? t("greedy best-first", "贪婪最佳优先") : t(`weighted A* (w = ${PTS_WEIGHT})`, `加权 A*（w = ${PTS_WEIGHT}）`));
const shortAlgo = (t: T, a: PtsAlgo) => (a === "pts" ? t("potential", "潜力搜索") : a === "astar" ? "A*" : a === "greedy" ? t("greedy", "贪婪") : t(`weighted A*`, "加权 A*"));
const domainLabel = (t: T, d: EesDomain) => (d === "life" ? t("life costs (row y costs y + 1)", "life 代价（第 y 行代价为 y + 1）") : t("random cell costs 1–9", "随机格子代价 1–9"));
const pct = (x: number) => `${Math.round(x * 100)}%`;
const at = (rows: PtsRow[], d: EesDomain, f: number, a: PtsAlgo) => rows.find((r) => r.domain === d && r.factor === f && r.algo === a)!;

/** Potential search: bounded-cost search that expands the node most likely to lie on a path within the budget. */
export function PtsLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const p = at(PTS_RECORDED, "random", 1.1, "pts");
  const a = at(PTS_RECORDED, "random", 1.1, "astar");
  const g = at(PTS_RECORDED, "random", 1.1, "greedy");
  const lp = at(PTS_RECORDED, "life", 1.1, "pts");
  const la = at(PTS_RECORDED, "life", 1.1, "astar");
  const ratio = p.expansions / a.expansions;
  const answer = ratio < 0.5 ? 0 : ratio <= 1 ? 1 : 2;
  const spread = (d: EesDomain) => PTS_SPREAD.find((s) => s.domain === d)!;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-pts-lab>
      <h3 className="font-medium">{t("Bounded-cost search: any path within a budget", "有界代价搜索：预算之内的任意路径")}</h3>
      <p className="text-sm">
        {t(
          "Sometimes the question is not \"what is the cheapest path?\" but \"is there a path that costs at most C?\", for a budget C fixed in advance. Any path within the budget will do, so spending effort to prove optimality is waste. Potential search expands the open node with the greatest (C − g)/h: the budget left over, divided by the admissible estimate of what is still to pay. A node with much budget left and little left to pay is the one most likely to lead to a path that fits.",
          "有时问题不是“最便宜的路径是什么？”，而是“是否有代价至多为 C 的路径？”，预算 C 事先给定。预算之内的任何路径都可以，所以花力气证明最优是浪费。潜力搜索（potential search，PTS）扩展 (C − g)/h 最大的开放节点：剩余的预算除以仍需支付代价的可采纳估计。剩余预算多、还需支付少的节点，最可能通向一条符合预算的路径。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `After Stern, Puzis and Felner, "Potential Search: A Bounded-Cost Search Algorithm" (ICAPS 2011). If the true cost-to-go h*(n) equals h(n) times a factor drawn from the same distribution at every node, the chance that n lies on a path within C grows with (C − g(n))/h(n), so the ratio ranks nodes without knowing the distribution. All four searches here prune a successor with g + h > C, stop as soon as a goal is generated with g ≤ C, and reopen a closed node when a cheaper path to it is found (otherwise a node first reached by a dear path could cut off every path within the budget). They differ only in which open node comes next: potential search the greatest (C − g)/h, A* the least g + h, greedy the least h, weighted A* the least g + ${PTS_WEIGHT}h. Same grids as the explicit estimation search above; h is the admissible heuristic used there.`,
          `参照 Stern、Puzis 和 Felner 的《Potential Search: A Bounded-Cost Search Algorithm》（ICAPS 2011）。如果真实剩余代价 h*(n) 等于 h(n) 乘以一个在每个节点分布都相同的因子，那么 n 位于代价不超过 C 的路径上的概率随 (C − g(n))/h(n) 增大，所以不必知道这个分布就能用该比值给节点排序。这里的四种搜索都剪掉 g + h > C 的后继，一生成 g ≤ C 的目标就停止，并在找到更便宜的路径时重新打开已关闭的节点（否则一个最先经由昂贵路径到达的节点可能切断预算内的所有路径）。它们只在下一个扩展哪个开放节点上不同：潜力搜索取 (C − g)/h 最大者，A* 取 g + h 最小者，贪婪取 h 最小者，加权 A* 取 g + ${PTS_WEIGHT}h 最小者。网格与上面的显式估计搜索相同；h 是那里使用的可采纳启发式。`,
        )}
      </p>
      <PtsExplorer />
      <Predict
        question={{
          en: `On grids with random cell costs and a budget of 1.1 times the optimal cost, how many nodes does potential search expand, averaged over ${PTS_PROBLEMS} seeded grids, compared with A* under the same budget?`,
          zh: `在随机格子代价的网格上、预算为最优代价的 1.1 倍时，潜力搜索在 ${PTS_PROBLEMS} 个带种子网格上平均扩展多少个节点，与同样预算下的 A* 相比如何？`,
        }}
        options={[
          { en: "Less than half as many", zh: "不到一半" },
          { en: "Between half as many and as many", zh: "在一半与相同之间" },
          { en: "More than A*", zh: "比 A* 多" },
        ]}
        answer={answer}
        explanation={{
          en: `Less than half: ${p.expansions.toFixed(1)} against ${a.expansions.toFixed(1)} for A* (greedy expands ${g.expansions.toFixed(1)}), with paths ${((p.ratio - 1) * 100).toFixed(1)}% above optimal on average, inside the 10% allowed. A* gains nothing from the budget: it expands in order of f, so it reaches the goal only after every node with f below the optimum. But the ratio's assumption matters. On life grids at the same budget potential search expands ${lp.expansions.toFixed(1)} nodes against A*'s ${la.expansions.toFixed(1)}, ${pct(lp.reexpanded)} of them re-expansions. There h charges 1 per column, which is right only in row 0, while a column crossed in row y costs y + 1, so h*/h varies far more from node to node (coefficient of variation ${spread("life").cv.toFixed(2)}, against ${spread("random").cv.toFixed(2)} on random grids).`,
          zh: `不到一半：${p.expansions.toFixed(1)} 对 A* 的 ${a.expansions.toFixed(1)}（贪婪扩展 ${g.expansions.toFixed(1)} 个），路径平均比最优高 ${((p.ratio - 1) * 100).toFixed(1)}%，在允许的 10% 之内。A* 从预算中得不到任何好处：它按 f 的顺序扩展，所以只有扩展完所有 f 低于最优值的节点之后才到达目标。但比值的假设很重要。在 life 网格上、同样的预算下，潜力搜索扩展 ${lp.expansions.toFixed(1)} 个节点，A* 为 ${la.expansions.toFixed(1)} 个，其中 ${pct(lp.reexpanded)} 是重复扩展。那里 h 每列只计 1，这只在第 0 行是对的，而在第 y 行穿过一列要花 y + 1，所以 h*/h 在节点之间的变化要大得多（变异系数 ${spread("life").cv.toFixed(2)}，随机网格上为 ${spread("random").cv.toFixed(2)}）。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <PtsTable />}
    </div>
  );
}

export function PtsExplorer({ initialDomain = "random" as EesDomain, initialFactor = 1.1, initialAlgo = "pts" as PtsAlgo, initialProblem = 0 }: { initialDomain?: EesDomain; initialFactor?: number; initialAlgo?: PtsAlgo; initialProblem?: number }) {
  const { t } = useT();
  const [domain, setDomain] = useState<EesDomain>(initialDomain);
  const [factor, setFactor] = useState(initialFactor);
  const [algo, setAlgo] = useState<PtsAlgo>(initialAlgo);
  const [s, setS] = useState(initialProblem);
  const [stepRaw, setStepRaw] = useState(Infinity);
  const grid = useMemo(() => eesGrid(domain, s), [domain, s]);
  const opt = useMemo(() => ptsOptimal(grid), [grid]);
  const budget = Math.floor(factor * opt);
  const run = useMemo(() => ptsSearch(grid, algo, budget, true), [grid, algo, budget]);
  const last = run.expanded.length;
  const step = Math.min(stepRaw, last);
  const reset = <V,>(set: (v: V) => void) => (v: V) => {
    set(v);
    setStepRaw(Infinity);
  };
  const n = grid.size;
  const cell = 10;
  const maxCost = Math.max(...grid.cost);
  const expandedNow = new Map<number, number>();
  run.expanded.slice(0, step).forEach((u) => expandedNow.set(u, (expandedNow.get(u) ?? 0) + 1));
  const prunedNow = new Set(run.prunes.filter((q) => q.at <= step).map((q) => q.cell));
  const reopened = [...expandedNow.values()].filter((k) => k > 1).length;
  const current = step < last ? run.expanded[step] : null;
  const onPath = new Set(step === last ? run.path : []);
  return (
    <div className="space-y-2 border border-line p-3" data-pts={`${domain}|${factor}|${algo}|${s + 1}|${budget},${opt}|${run.expansions},${run.cost}|${step}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("grid costs", "网格代价")}</span>
          <select className={`${selectClass} max-w-full`} value={domain} onChange={(e) => reset(setDomain)(e.target.value as EesDomain)}>
            {EES_DOMAINS.map((d) => (
              <option key={d} value={d}>
                {domainLabel(t, d)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("budget C", "预算 C")}</span>
          <select className={`${selectClass} max-w-full`} value={factor} onChange={(e) => reset(setFactor)(Number(e.target.value))}>
            {PTS_FACTORS.map((v) => (
              <option key={v} value={v}>{t(`${v} × optimal`, `最优的 ${v} 倍`)}</option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("bounded-cost search", "有界代价搜索")}</span>
          <select className={`${selectClass} max-w-full`} value={algo} onChange={(e) => reset(setAlgo)(e.target.value as PtsAlgo)}>
            {PTS_ALGOS.map((a) => (
              <option key={a} value={a}>
                {algoLabel(t, a)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Slider label={t("bounded-cost grid", "有界代价网格")} value={s} min={0} max={EXPLORER_PROBLEMS - 1} onChange={reset(setS)} format={(v) => t(`${v + 1} of ${EXPLORER_PROBLEMS}`, `第 ${v + 1} 个，共 ${EXPLORER_PROBLEMS} 个`)} />
        <Slider label={t("bounded-cost expansions", "有界代价扩展数")} value={step} min={0} max={last} onChange={setStepRaw} format={(v) => t(`${v} of ${last}`, `${v}，共 ${last}`)} />
      </div>
      <figure className="space-y-1">
        <svg viewBox={`0 0 ${n * cell} ${n * cell}`} className="w-full max-w-[24rem] border border-line" role="img" aria-label={t("grid with cell costs, expanded and pruned cells and the path", "带格子代价、已扩展和被剪枝格子以及路径的网格")}>
          {grid.wall.map((wl, i) => {
            const x = (i % n) * cell;
            const y = Math.floor(i / n) * cell;
            const fill = wl
              ? "var(--text)"
              : onPath.has(i)
                ? "var(--solution)"
                : i === current
                  ? "var(--current)"
                  : expandedNow.has(i)
                    ? expandedNow.get(i)! > 1
                      ? "var(--error)"
                      : "var(--explored)"
                    : "var(--surface)";
            const plain = !wl && !onPath.has(i) && !expandedNow.has(i) && i !== current;
            return (
              <g key={i}>
                <rect x={x} y={y} width={cell} height={cell} fill={fill} />
                {plain && <rect x={x} y={y} width={cell} height={cell} fill="var(--muted)" fillOpacity={(0.45 * grid.cost[i]) / maxCost} />}
                {plain && prunedNow.has(i) && <path d={`M${x + 2} ${y + 2}L${x + cell - 2} ${y + cell - 2}M${x + cell - 2} ${y + 2}L${x + 2} ${y + cell - 2}`} stroke="var(--error)" strokeWidth={1.2} />}
              </g>
            );
          })}
          {[grid.start, grid.goal].map((u, k) => (
            <text key={k} x={(u % n) * cell + cell / 2} y={Math.floor(u / n) * cell + cell / 2 + 3} fontSize={8} textAnchor="middle" fill="var(--text)" fontWeight={700}>
              {k === 0 ? "S" : "G"}
            </text>
          ))}
        </svg>
        <figcaption className="max-w-[24rem] font-mono text-[11px] text-muted">
          {t(
            "Grey tint: cost of entering a cell (the stronger the tint, the dearer); solid squares in the text colour: walls; green tint: expanded once; red: expanded again after a cheaper path reopened it; red cross: reached but pruned, because even h says the path through it would exceed C; amber: the next expansion; bright green: the path found.",
            "灰色色调：进入格子的代价（色调越浓越贵）；与文字同色的实心方格：墙；淡绿色：扩展过一次；红色：更便宜的路径重新打开后再次扩展；红色叉：到达过但被剪枝，因为连 h 都表明经过它的路径会超过 C；琥珀色：下一次扩展；亮绿色：找到的路径。",
          )}
        </figcaption>
      </figure>
      <p className="font-mono text-xs">
        {t(
          `budget C = ${budget} (optimal ${opt}); expansions ${step}, cells expanded more than once ${reopened}, cells pruned ${prunedNow.size}`,
          `预算 C = ${budget}（最优 ${opt}）；扩展 ${step} 次，扩展不止一次的格子 ${reopened} 个，被剪枝的格子 ${prunedNow.size} 个`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `${algoLabel(t, algo)} expands ${run.expansions} nodes and returns a path of cost ${run.cost}, within the budget of ${budget}; the cheapest path costs ${opt}.`,
          `${algoLabel(t, algo)} 扩展 ${run.expansions} 个节点，返回代价为 ${run.cost} 的路径，在预算 ${budget} 之内；最便宜的路径代价为 ${opt}。`,
        )}
      </p>
    </div>
  );
}

export function PtsTable({ rows = PTS_RECORDED }: { rows?: PtsRow[] }) {
  const { t } = useT();
  const groups = EES_DOMAINS.flatMap((d) => PTS_FACTORS.map((f) => ({ d, f, cells: PTS_ALGOS.map((a) => at(rows, d, f, a)) })));
  const fewest = (cells: PtsRow[]) => cells.reduce((x, y) => (y.expansions < x.expansions ? y : x));
  return (
    <div className="space-y-2" data-pts-table={groups.map((g) => `${g.d}/${g.f}:${fewest(g.cells).algo}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Bounded-cost search table", "有界代价搜索表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("grid costs, budget", "网格代价，预算")}</th>
              {PTS_ALGOS.map((a) => (
                <th key={a} className="whitespace-nowrap pr-3 font-normal">
                  {shortAlgo(t, a)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => {
              const best = fewest(g.cells);
              return (
                <tr key={`${g.d}${g.f}`} className="border-t border-line">
                  <td className="whitespace-nowrap pr-3">{`${g.d === "life" ? "life" : t("random", "随机")}, ${g.f} C*`}</td>
                  {g.cells.map((c) => (
                    <td key={c.algo} className={`whitespace-nowrap pr-3 ${c === best ? "font-semibold text-[var(--frontier)]" : ""}`}>
                      {`${c.expansions.toFixed(1)} · ${c.ratio.toFixed(3)} · ${c.fewest}`}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Each cell: mean expansions · mean path cost / optimal · grids (of ${PTS_PROBLEMS}) on which this search expanded the fewest nodes, ties counted for each. The budget is rounded down to a whole number. The lowest mean in each row is highlighted. Every path is within its budget.`,
          `每格：平均扩展数 · 平均路径代价 / 最优 · 该搜索扩展节点最少的网格数（共 ${PTS_PROBLEMS} 个，并列时各计一次）。预算向下取整。每行最低的平均值高亮显示。每条路径都在其预算之内。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `On random grids potential search has the lowest mean at budgets of 1.1 to 1.5 times optimal, a quarter of A*'s work at 1.1; as the budget loosens, greedy search, which ignores g, catches up and passes it at 2 and 3. On life grids the ranking turns over: A* does least at 1.1 to 1.5 and greedy at 2 and 3, while potential search expands three times as many nodes as A* at 1.1, over half of them re-expansions. A* does the same work at every budget, since no goal appears before it has expanded the nodes with f below the optimum; weighted A* with w = ${PTS_WEIGHT} stops changing once the budget is above the cost of the path it finds without one. The measured spread of h*/h (coefficient of variation ${PTS_SPREAD[0].cv.toFixed(2)} on life grids, ${PTS_SPREAD[1].cv.toFixed(2)} on random ones) fits the ratio's assumption, but we have not tested it as a cause on other domains.`,
          `在随机网格上，预算为最优的 1.1 到 1.5 倍时潜力搜索的平均值最低，1.1 倍时只有 A* 工作量的四分之一；预算放宽后，忽略 g 的贪婪搜索追上来，并在 2 倍和 3 倍时超过它。在 life 网格上排名反转：1.1 到 1.5 倍时 A* 做得最少，2 倍和 3 倍时贪婪最少，而潜力搜索在 1.1 倍时扩展的节点是 A* 的三倍，其中一半以上是重复扩展。A* 在每个预算下做同样的工作，因为在扩展完 f 低于最优值的节点之前不会出现目标；一旦预算高于 w = ${PTS_WEIGHT} 的加权 A* 在无预算时找到的路径代价，它的工作量就不再变化。测得的 h*/h 离散程度（life 网格变异系数 ${PTS_SPREAD[0].cv.toFixed(2)}，随机网格 ${PTS_SPREAD[1].cv.toFixed(2)}）符合比值的假设，但我们没有在其他领域检验它是否是原因。`,
        )}
      </p>
    </div>
  );
}
