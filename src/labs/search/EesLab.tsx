"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { eesGrid, eesSearch, EES_ALGOS, EES_BOUNDS, EES_DOMAINS, EES_PROBLEMS, type EesAlgo, type EesDomain, type EesRow } from "@/lib/algorithms/ees";

/** eesRows() (recomputed by a unit test). */
export const EES_RECORDED: EesRow[] = [
  { domain: "life", w: 1.2, algo: "wastar", expansions: 256.68, ratio: 1.01, worst: 1.079, reexpanded: 0, astar: 273.93 },
  { domain: "life", w: 1.2, algo: "aeps", expansions: 772.48, ratio: 1.018, worst: 1.131, reexpanded: 0.674, astar: 273.93 },
  { domain: "life", w: 1.2, algo: "ees", expansions: 201.32, ratio: 1.004, worst: 1.08, reexpanded: 0.042, astar: 273.93 },
  { domain: "life", w: 1.5, algo: "wastar", expansions: 232.2, ratio: 1.047, worst: 1.247, reexpanded: 0, astar: 273.93 },
  { domain: "life", w: 1.5, algo: "aeps", expansions: 1119.77, ratio: 1.044, worst: 1.201, reexpanded: 0.795, astar: 273.93 },
  { domain: "life", w: 1.5, algo: "ees", expansions: 147.51, ratio: 1.019, worst: 1.18, reexpanded: 0.049, astar: 273.93 },
  { domain: "life", w: 2, algo: "wastar", expansions: 186.52, ratio: 1.127, worst: 1.491, reexpanded: 0, astar: 273.93 },
  { domain: "life", w: 2, algo: "aeps", expansions: 641.94, ratio: 1.122, worst: 1.552, reexpanded: 0.734, astar: 273.93 },
  { domain: "life", w: 2, algo: "ees", expansions: 114.11, ratio: 1.062, worst: 1.549, reexpanded: 0.083, astar: 273.93 },
  { domain: "life", w: 3, algo: "wastar", expansions: 132.57, ratio: 1.259, worst: 2.168, reexpanded: 0, astar: 273.93 },
  { domain: "life", w: 3, algo: "aeps", expansions: 545.94, ratio: 1.2, worst: 1.776, reexpanded: 0.768, astar: 273.93 },
  { domain: "life", w: 3, algo: "ees", expansions: 79.3, ratio: 1.137, worst: 1.776, reexpanded: 0.07, astar: 273.93 },
  { domain: "random", w: 1.2, algo: "wastar", expansions: 359, ratio: 1, worst: 1, reexpanded: 0, astar: 371.09 },
  { domain: "random", w: 1.2, algo: "aeps", expansions: 394.69, ratio: 1.006, worst: 1.073, reexpanded: 0.138, astar: 371.09 },
  { domain: "random", w: 1.2, algo: "ees", expansions: 290.08, ratio: 1.01, worst: 1.073, reexpanded: 0.001, astar: 371.09 },
  { domain: "random", w: 1.5, algo: "wastar", expansions: 339.42, ratio: 1, worst: 1, reexpanded: 0, astar: 371.09 },
  { domain: "random", w: 1.5, algo: "aeps", expansions: 440.54, ratio: 1.021, worst: 1.242, reexpanded: 0.296, astar: 371.09 },
  { domain: "random", w: 1.5, algo: "ees", expansions: 203.89, ratio: 1.03, worst: 1.126, reexpanded: 0.008, astar: 371.09 },
  { domain: "random", w: 2, algo: "wastar", expansions: 302.58, ratio: 1, worst: 1.008, reexpanded: 0, astar: 371.09 },
  { domain: "random", w: 2, algo: "aeps", expansions: 485.44, ratio: 1.032, worst: 1.308, reexpanded: 0.418, astar: 371.09 },
  { domain: "random", w: 2, algo: "ees", expansions: 128.86, ratio: 1.056, worst: 1.202, reexpanded: 0.039, astar: 371.09 },
  { domain: "random", w: 3, algo: "wastar", expansions: 212.31, ratio: 1.002, worst: 1.032, reexpanded: 0, astar: 371.09 },
  { domain: "random", w: 3, algo: "aeps", expansions: 1352.29, ratio: 1.012, worst: 1.214, reexpanded: 0.782, astar: 371.09 },
  { domain: "random", w: 3, algo: "ees", expansions: 88.55, ratio: 1.091, worst: 1.309, reexpanded: 0.126, astar: 371.09 },
];

const EXPLORER_PROBLEMS = 30;
const algoLabel = (t: (en: string, zh: string) => string, a: EesAlgo) => (a === "wastar" ? t("weighted A*", "加权 A*") : a === "aeps" ? "A*ε" : t("explicit estimation search", "显式估计搜索（EES）"));
const shortAlgo = (t: (en: string, zh: string) => string, a: EesAlgo) => (a === "wastar" ? t("weighted A*", "加权 A*") : a === "aeps" ? "A*ε" : "EES");
const pct = (x: number) => `${Math.round(x * 100)}%`;
const domainLabel = (t: (en: string, zh: string) => string, d: EesDomain) => (d === "life" ? t("life costs (row y costs y + 1)", "life 代价（第 y 行代价为 y + 1）") : t("random cell costs 1–9", "随机格子代价 1–9"));

/** Explicit estimation search: bounded-suboptimal search guided by inadmissible estimates of cost and distance. */
export function EesLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const at = (d: EesDomain, w: number, a: EesAlgo) => EES_RECORDED.find((r) => r.domain === d && r.w === w && r.algo === a)!;
  const wa = at("life", 2, "wastar");
  const ae = at("life", 2, "aeps");
  const ee = at("life", 2, "ees");
  const ratio = ae.expansions / wa.expansions;
  const answer = ratio < 0.8 ? 0 : ratio > 1.2 ? 2 : 1;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-ees-lab>
      <h3 className="font-medium">{t("Bounded-suboptimal search with inadmissible estimates", "用不可采纳估计的有界次优搜索")}</h3>
      <p className="text-sm">
        {t(
          "Weighted A* promises a path within w times the optimal cost by inflating an admissible heuristic. But the inflated heuristic is a poor guide when cost and distance disagree: a cheap path may be long, and a short one dear. Explicit estimation search keeps the admissible heuristic only to enforce the bound, and lets two other estimates steer: an inadmissible guess ĥ of the remaining cost and a guess d̂ of the remaining number of steps. Among nodes whose estimated total f̂ = g + ĥ is within w of the best, it expands the one nearest the goal, as long as the bound allows.",
          "加权 A* 通过放大一个可采纳启发式来保证路径代价不超过最优代价的 w 倍。但当代价与距离不一致时，放大的启发式是糟糕的向导：便宜的路径可能很长，短的路径可能很贵。显式估计搜索（explicit estimation search，EES）只用可采纳启发式来保证界限，让另外两个估计来引导：剩余代价的不可采纳猜测 ĥ 和剩余步数的猜测 d̂。在估计总代价 f̂ = g + ĥ 与最好者相差不超过 w 倍的节点中，只要界限允许，它就扩展离目标最近的那个。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `After Thayer and Ruml, "Bounded suboptimal search: a direct approach using inadmissible estimates" (IJCAI 2011). With f = g + h (h admissible): EES expands best_d̂, the least d̂ among nodes with f̂ ≤ w·min f̂, if f̂(best_d̂) ≤ w·min f; otherwise the node of least f̂ if that is ≤ w·min f; otherwise the node of least f. A goal is returned when selected, so its cost is at most w·min f ≤ w·C*. A*ε (Pearl and Kim, 1982) expands the least d̂ among nodes with f ≤ w·min f; weighted A* the least g + w·h, without reopening closed nodes. Our ĥ and d̂ are fixed formulas, not the paper's online-corrected estimates: on life grids ĥ prices the columns at the cheaper end row, on random grids ĥ = 5 × Manhattan; d̂ = Manhattan distance. 24 × 24 grids, 20% walls, 4-connected.`,
          `参照 Thayer 和 Ruml 的《Bounded suboptimal search: a direct approach using inadmissible estimates》（IJCAI 2011）。记 f = g + h（h 可采纳）：若 f̂(best_d̂) ≤ w·min f，EES 扩展 best_d̂，即 f̂ ≤ w·min f̂ 的节点中 d̂ 最小者；否则若 f̂ 最小的节点满足 ≤ w·min f 就扩展它；否则扩展 f 最小的节点。目标在被选中时返回，所以其代价至多为 w·min f ≤ w·C*。A*ε（Pearl 和 Kim，1982）在 f ≤ w·min f 的节点中扩展 d̂ 最小者；加权 A* 扩展 g + w·h 最小者，且不重新打开已关闭的节点。我们的 ĥ 和 d̂ 是固定公式，而不是论文中在线修正的估计：在 life 网格上 ĥ 按较便宜一端的行给列计价，在随机网格上 ĥ = 5 × 曼哈顿距离（Manhattan）；d̂ = 曼哈顿距离。24 × 24 网格，20% 墙，四连通。`,
        )}
      </p>
      <EesExplorer />
      <Predict
        question={{
          en: `On life grids with bound w = 2, A*ε expands, among the nodes with f within a factor 2 of the best, the one nearest the goal. Over ${EES_PROBLEMS} seeded grids, does it expand fewer nodes than weighted A*?`,
          zh: `在 life 网格上、界限 w = 2 时，A*ε 在 f 与最好者相差不超过 2 倍的节点中扩展离目标最近的那个。在 ${EES_PROBLEMS} 个带种子的网格上，它扩展的节点比加权 A* 少吗？`,
        }}
        options={[
          { en: "Fewer (by more than 20%)", zh: "更少（少 20% 以上）" },
          { en: "About the same (within 20%)", zh: "差不多（相差 20% 以内）" },
          { en: "More (by more than 20%)", zh: "更多（多 20% 以上）" },
        ]}
        answer={answer}
        explanation={{
          en: `More: ${ae.expansions.toFixed(1)} against ${wa.expansions.toFixed(1)} on average. Its focus on the nodes nearest the goal reaches many cells first by dear paths, and when cheaper paths turn up it expands them again: ${pct(ae.reexpanded)} of its expansions here are re-expansions, against ${pct(ee.reexpanded)} for EES. EES, whose window is set by f̂, expands ${ee.expansions.toFixed(1)} nodes and returns paths ${((ee.ratio - 1) * 100).toFixed(1)}% above optimal on average, against ${((wa.ratio - 1) * 100).toFixed(1)}% for weighted A*.`,
          zh: `更多：平均 ${ae.expansions.toFixed(1)} 对 ${wa.expansions.toFixed(1)}。它专注于离目标最近的节点，许多格子最先是经由昂贵的路径到达的，当更便宜的路径出现时它会再次扩展它们：这里它的扩展中有 ${pct(ae.reexpanded)} 是重复扩展，EES 只有 ${pct(ee.reexpanded)}。EES 的窗口由 f̂ 决定，扩展 ${ee.expansions.toFixed(1)} 个节点，返回的路径平均比最优高 ${((ee.ratio - 1) * 100).toFixed(1)}%，加权 A* 为 ${((wa.ratio - 1) * 100).toFixed(1)}%。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <EesTable />}
    </div>
  );
}

export function EesExplorer({ initialDomain = "life" as EesDomain, initialW = 2, initialAlgo = "ees" as EesAlgo, initialProblem = 0 }: { initialDomain?: EesDomain; initialW?: number; initialAlgo?: EesAlgo; initialProblem?: number }) {
  const { t } = useT();
  const [domain, setDomain] = useState<EesDomain>(initialDomain);
  const [w, setW] = useState(initialW);
  const [algo, setAlgo] = useState<EesAlgo>(initialAlgo);
  const [s, setS] = useState(initialProblem);
  const [stepRaw, setStepRaw] = useState(Infinity);
  const grid = useMemo(() => eesGrid(domain, s), [domain, s]);
  const opt = useMemo(() => eesSearch(grid, "wastar", 1), [grid]);
  const run = useMemo(() => eesSearch(grid, algo, w, true), [grid, algo, w]);
  const last = run.expanded.length;
  const step = Math.min(stepRaw, last);
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setStepRaw(Infinity);
  };
  const n = grid.size;
  const cell = 10;
  const maxCost = Math.max(...grid.cost);
  const expandedNow = new Map<number, number>();
  run.expanded.slice(0, step).forEach((u) => expandedNow.set(u, (expandedNow.get(u) ?? 0) + 1));
  const reopened = [...expandedNow.values()].filter((k) => k > 1).length;
  const current = step < last ? run.expanded[step] : null;
  const ev = step < last ? run.events[step] : run.events[run.events.length - 1];
  const rules = { d: 0, fhat: 0, f: 0 };
  for (const e of run.events.slice(0, Math.min(step + 1, run.events.length))) if (e.rule in rules) rules[e.rule as keyof typeof rules]++;
  const onPath = new Set(step === last ? run.path : []);
  return (
    <div className="space-y-2 border border-line p-3" data-ees={`${domain}|${w}|${algo}|${s + 1}|${run.expansions},${run.cost},${opt.cost}|${step}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("cost model", "代价模型")}</span>
          <select className={`${selectClass} max-w-full`} value={domain} onChange={(e) => reset(setDomain)(e.target.value as EesDomain)}>
            {EES_DOMAINS.map((d) => (
              <option key={d} value={d}>
                {domainLabel(t, d)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("suboptimality bound", "次优界限")}</span>
          <select className={`${selectClass} max-w-full`} value={w} onChange={(e) => reset(setW)(Number(e.target.value))}>
            {EES_BOUNDS.map((v) => (
              <option key={v} value={v}>{`w = ${v}`}</option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("bounded search", "有界搜索")}</span>
          <select className={`${selectClass} max-w-full`} value={algo} onChange={(e) => reset(setAlgo)(e.target.value as EesAlgo)}>
            {EES_ALGOS.map((a) => (
              <option key={a} value={a}>
                {algoLabel(t, a)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Slider label={t("bounded-search grid", "有界搜索网格")} value={s} min={0} max={EXPLORER_PROBLEMS - 1} onChange={reset(setS)} format={(v) => t(`${v + 1} of ${EXPLORER_PROBLEMS}`, `第 ${v + 1} 个，共 ${EXPLORER_PROBLEMS} 个`)} />
        <Slider label={t("bounded-search expansions", "有界搜索扩展数")} value={step} min={0} max={last} onChange={setStepRaw} format={(v) => t(`${v} of ${last}`, `${v}，共 ${last}`)} />
      </div>
      <figure className="space-y-1">
        <svg viewBox={`0 0 ${n * cell} ${n * cell}`} className="w-full max-w-[24rem] border border-line" role="img" aria-label={t("grid with cell costs, expanded cells and the path", "带格子代价、已扩展格子和路径的网格")}>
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
            return (
              <g key={i}>
                <rect x={x} y={y} width={cell} height={cell} fill={fill} />
                {!wl && !onPath.has(i) && !expandedNow.has(i) && i !== current && <rect x={x} y={y} width={cell} height={cell} fill="var(--muted)" fillOpacity={(0.45 * grid.cost[i]) / maxCost} />}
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
            "Grey tint: cost of entering a cell (the stronger the tint, the dearer); solid squares in the text colour: walls; green tint: expanded once; red: expanded again after a cheaper path reopened it; amber: the next expansion; bright green: the path found.",
            "灰色色调：进入格子的代价（色调越浓越贵）；与文字同色的实心方格：墙；淡绿色：扩展过一次；红色：更便宜的路径重新打开后再次扩展；琥珀色：下一次扩展；亮绿色：找到的路径。",
          )}
        </figcaption>
      </figure>
      <p className="font-mono text-xs">
        {t(
          `expansions ${step}, cells expanded more than once ${reopened}; min f ${ev ? ev.minF : "-"}${algo === "ees" ? `; EES rules so far: best d̂ ${rules.d}, best f̂ ${rules.fhat}, best f ${rules.f}` : ""}`,
          `扩展 ${step} 次，扩展不止一次的格子 ${reopened} 个；min f ${ev ? ev.minF : "-"}${algo === "ees" ? `；目前 EES 规则：best d̂ ${rules.d} 次，best f̂ ${rules.fhat} 次，best f ${rules.f} 次` : ""}`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `${algoLabel(t, algo)} with w = ${w} expands ${run.expansions} nodes and finds a path of cost ${run.cost}; the optimal cost is ${opt.cost} (A* expands ${opt.expansions}), so the path is ${(run.cost / opt.cost).toFixed(3)} × optimal, within the bound of ${w}.`,
          `${algoLabel(t, algo)} 在 w = ${w} 时扩展 ${run.expansions} 个节点，找到代价为 ${run.cost} 的路径；最优代价为 ${opt.cost}（A* 扩展 ${opt.expansions} 个），所以路径是最优的 ${(run.cost / opt.cost).toFixed(3)} 倍，在界限 ${w} 之内。`,
        )}
      </p>
    </div>
  );
}

export function EesTable({ rows = EES_RECORDED }: { rows?: EesRow[] }) {
  const { t } = useT();
  const groups = EES_DOMAINS.flatMap((d) => EES_BOUNDS.map((w) => ({ d, w, cells: EES_ALGOS.map((a) => rows.find((r) => r.domain === d && r.w === w && r.algo === a)!) })));
  const fewest = (cells: EesRow[]) => cells.reduce((a, b) => (b.expansions < a.expansions ? b : a));
  const astar = (d: EesDomain) => rows.find((r) => r.domain === d)!.astar;
  return (
    <div className="space-y-2" data-ees-table={groups.map((g) => `${g.d}/${g.w}:${fewest(g.cells).algo}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Bounded-suboptimal search table", "有界次优搜索表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("cost model, bound", "代价模型，界限")}</th>
              {EES_ALGOS.map((a) => (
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
                <tr key={`${g.d}${g.w}`} className="border-t border-line">
                  <td className="whitespace-nowrap pr-3">{`${g.d === "life" ? "life" : t("random", "随机")}, w = ${g.w}`}</td>
                  {g.cells.map((c) => (
                    <td key={c.algo} className={`whitespace-nowrap pr-3 ${c === best ? "font-semibold text-[var(--frontier)]" : ""}`}>
                      {`${c.expansions.toFixed(1)} · ${c.ratio.toFixed(3)} · ${c.worst.toFixed(3)}`}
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
          `Each cell: mean expansions · mean cost / optimal · worst cost / optimal, over ${EES_PROBLEMS} seeded grids per cost model; the fewest expansions in each row are highlighted. A* expands ${astar("life").toFixed(1)} nodes on life grids and ${astar("random").toFixed(1)} on random ones. Every path is within its bound.`,
          `每格：平均扩展数 · 平均代价 / 最优 · 最差代价 / 最优，每种代价模型 ${EES_PROBLEMS} 个带种子网格；每行扩展最少的一项高亮显示。A* 在 life 网格上扩展 ${astar("life").toFixed(1)} 个节点，在随机网格上扩展 ${astar("random").toFixed(1)} 个。每条路径都在其界限之内。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "EES expands the fewest nodes in every row: about 20% fewer than weighted A* at w = 1.2 and 40–58% fewer at w = 3. On life grids its paths are also cheaper than weighted A*'s at every bound, but on random grids weighted A* returns nearly optimal paths (at most 3.2% above) while EES spends more of the allowance (up to 30.9% above). A*ε is the worst of the three on both, largely through re-expansions at the looser bounds: at w = 3 on random grids it expands 1,352 nodes, more than A* itself, 78% of them cells it had expanded before. Our estimates are simple formulas; how EES fares with the paper's online-corrected estimates, or on other domains, is not tested here.",
          "EES 在每一行都扩展最少的节点：w = 1.2 时比加权 A* 少约 20%，w = 3 时少 40–58%。在 life 网格上，它的路径在每个界限下也比加权 A* 的便宜；但在随机网格上，加权 A* 返回几乎最优的路径（最多高 3.2%），而 EES 用掉更多的余量（最多高 30.9%）。A*ε 在两种网格上都是三者中最差的，在较宽的界限下主要是因为重复扩展：在随机网格、w = 3 时它扩展 1,352 个节点，比 A* 本身还多，其中 78% 是之前扩展过的格子。我们的估计是简单的公式；EES 用论文中在线修正的估计、或在其他领域表现如何，这里没有测试。",
        )}
      </p>
    </div>
  );
}
