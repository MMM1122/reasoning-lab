"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { lpaCase, LPA_CORNER, LPA_DENSITY, LPA_DENSITY_VALUE, LPA_SCENARIOS, type LpaRegion, type LpaRow } from "@/lib/algorithms/lpa";
import { JPS_SEED, JPS_SIZE } from "@/lib/algorithms/jps";
import { MapView } from "./JpsLab";

/** lpaRow(si) for every scenario (4 d.p.); recomputed by a unit test. */
export const LPA_RECORDED: LpaRow[] = [
  { region: "path", count: 1, maps: 82, stillReachable: 77, repair: 191.0122, scratch: 323.9878, repairCheaper: 61, costChanged: 50, under: 83.7195, costMismatch: 0 },
  { region: "path", count: 5, maps: 82, stillReachable: 54, repair: 472.3171, scratch: 358.6951, repairCheaper: 33, costChanged: 76, under: 213.2195, costMismatch: 0 },
  { region: "start", count: 1, maps: 82, stillReachable: 81, repair: 105.561, scratch: 291.0976, repairCheaper: 70, costChanged: 14, under: 54.8659, costMismatch: 0 },
  { region: "start", count: 10, maps: 82, stillReachable: 64, repair: 467.2317, scratch: 228.561, repairCheaper: 13, costChanged: 67, under: 263.8537, costMismatch: 0 },
  { region: "anywhere", count: 1, maps: 82, stillReachable: 82, repair: 22.5244, scratch: 296.9024, repairCheaper: 79, costChanged: 6, under: 10.1951, costMismatch: 0 },
  { region: "anywhere", count: 10, maps: 82, stillReachable: 78, repair: 143.2561, scratch: 309.7805, repairCheaper: 71, costChanged: 32, under: 56.4634, costMismatch: 0 },
  { region: "goal", count: 1, maps: 82, stillReachable: 80, repair: 29.9878, scratch: 321.2439, repairCheaper: 82, costChanged: 22, under: 3.1707, costMismatch: 0 },
  { region: "goal", count: 10, maps: 82, stillReachable: 67, repair: 160.5976, scratch: 432.8659, repairCheaper: 82, costChanged: 67, under: 15.6463, costMismatch: 0 },
];

const MAPS_SHOWN = 30;

function useScenarioLabel() {
  const { t } = useT();
  return (region: LpaRegion, count: number) => {
    const cells = count === 1 ? t("1 cell", "1 个格子") : t(`${count} cells`, `${count} 个格子`);
    if (region === "path") return t(`block ${cells} on the path`, `挡住路径上的 ${cells}`);
    if (region === "start") return t(`toggle ${cells} near the start`, `切换起点附近的 ${cells}`);
    if (region === "goal") return t(`toggle ${cells} near the goal`, `切换目标附近的 ${cells}`);
    return t(`toggle ${cells} anywhere`, `切换任意位置的 ${cells}`);
  };
}

/** Lifelong Planning A*: repairing a search after the map changes, against A* from scratch. */
export function LpaLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const d = LPA_RECORDED[3];
  const ratio = d.repair / d.scratch;
  const answer = ratio < 0.5 ? 0 : ratio < 1.5 ? 1 : 2;
  const goal10 = LPA_RECORDED[7];
  const any1 = LPA_RECORDED[4];
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-lpa-lab>
      <h3 className="font-medium">{t("Replanning: LPA* repairs a search when the map changes", "重新规划：地图改变时 LPA* 修复搜索")}</h3>
      <p className="text-sm">
        {t(
          "A robot's map changes as it learns where the walls really are. Running A* again from scratch after every change throws away a search that is mostly still right. Lifelong Planning A* (LPA*; Koenig, Likhachev and Furcy, 2004) keeps two estimates of each cell's distance from the start: g, the value it last settled on, and rhs, a one-step lookahead from the neighbours' g values. A cell whose two estimates agree is locally consistent. Only the inconsistent cells sit in the priority queue. On the first run LPA* behaves much like A*. When cells are blocked or freed, only those cells and their neighbours get new rhs values, and the search repairs the g values outward from them, stopping as soon as the goal is consistent and nothing in the queue could still lower its cost.",
          "机器人在了解墙到底在哪里的过程中，地图会不断改变。每次改变后都从头重新运行 A*，会丢掉一个大部分仍然正确的搜索。终身规划 A*（Lifelong Planning A*，LPA*；Koenig、Likhachev 与 Furcy，2004）为每个格子保留两个到起点距离的估计：g，它上一次确定的值；rhs，根据邻居的 g 值向前看一步得到的值。两个估计一致的格子是局部一致的（locally consistent）。优先队列中只放不一致的格子。第一次运行时，LPA* 的行为与 A* 很像。当格子被挡住或放开时，只有这些格子及其邻居得到新的 rhs 值，搜索从它们出发向外修复 g 值，一旦目标一致、且队列中没有任何格子还能降低它的代价，就停止。",
        )}
      </p>
      <TeX block>{"\\mathrm{rhs}(s) = \\min_{s' \\in \\mathrm{nb}(s)} \\big(g(s') + c(s', s)\\big), \\quad \\mathrm{rhs}(\\mathrm{start}) = 0"}</TeX>
      <TeX block>{"\\mathrm{key}(s) = \\big[\\min(g(s), \\mathrm{rhs}(s)) + h(s);\\ \\min(g(s), \\mathrm{rhs}(s))\\big]"}</TeX>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `nb(s): the cells one step from s; c(s', s): 1 straight, √2 diagonal (no corner cutting, ∞ into a blocked cell); h: octile distance to the goal; keys compare by the first entry, then the second. Popping a cell with g > rhs (overconsistent) sets g := rhs, like an A* expansion. Popping a cell with g < rhs (underconsistent: its old route got worse) sets g := ∞, so that cells whose g relied on it must look again, and queues it once more if rhs is finite. Either way its neighbours' rhs values are recomputed. Maps: the ${JPS_SIZE} × ${JPS_SIZE} maps of the two labs above with ${Math.round(100 * LPA_DENSITY_VALUE)}% obstacles.`,
          `nb(s)：离 s 一步的格子；c(s', s)：直行 1，斜行 √2（不允许切角，进入被挡住的格子为 ∞）；h：到目标的八方向距离；键先比较第一项，再比较第二项。弹出一个 g > rhs 的格子（过一致，overconsistent）时令 g := rhs，就像 A* 的一次扩展。弹出一个 g < rhs 的格子（欠一致，underconsistent：它原来的路线变差了）时令 g := ∞，使 g 依赖于它的格子必须重新查看，如果 rhs 有限就再次放入队列。两种情况下都会重新计算它的邻居的 rhs。地图：上面两个实验中障碍为 ${Math.round(100 * LPA_DENSITY_VALUE)}% 的 ${JPS_SIZE} × ${JPS_SIZE} 地图。`,
        )}
      </p>
      <LpaExplorer />
      <Predict
        question={{
          en: `Ten cells within ${LPA_CORNER} steps of the start are toggled, each switching between free and blocked. On the ${d.maps} maps, A* from scratch on the changed map expands ${d.scratch.toFixed(1)} cells on average. How many cells does LPA* pop, on average, to repair its previous search?`,
          zh: `起点 ${LPA_CORNER} 步以内的十个格子被切换，每个都在空着与被挡住之间互换。在 ${d.maps} 张地图上，A* 在改变后的地图上从头搜索平均扩展 ${d.scratch.toFixed(1)} 个格子。LPA* 修复之前的搜索平均要弹出多少个格子？`,
        }}
        options={[
          { en: "Far fewer: most of the old search is reused", zh: "少得多：旧搜索的大部分被重用" },
          { en: "About as many", zh: "差不多" },
          { en: "Far more than starting over", zh: "比重新开始多得多" },
        ]}
        answer={answer}
        explanation={{
          en: `Far more: ${d.repair.toFixed(1)} pops, ${ratio.toFixed(1)} times A* from scratch, and cheaper on only ${d.repairCheaper} of ${d.maps} maps. Every g value is a distance from the start, so a change near the start can make most of them wrong. LPA* first raises the stale values to ∞ (${d.under.toFixed(1)} underconsistent pops on average) and then lowers them again, doing the work twice. The same number of changes near the goal costs ${goal10.repair.toFixed(1)} pops against ${goal10.scratch.toFixed(1)}, and a single change anywhere ${any1.repair.toFixed(1)} against ${any1.scratch.toFixed(1)}: repairing pays when the changes are far from where the search starts.`,
          zh: `多得多：平均弹出 ${d.repair.toFixed(1)} 次，是从头 A* 的 ${ratio.toFixed(1)} 倍，只在 ${d.maps} 张地图中的 ${d.repairCheaper} 张上更便宜。每个 g 值都是到起点的距离，所以起点附近的改变可能让其中大部分变错。LPA* 先把过时的值抬高到 ∞（平均 ${d.under.toFixed(1)} 次欠一致弹出），再把它们降下来，工作做了两遍。同样数量的改变发生在目标附近时，需要 ${goal10.repair.toFixed(1)} 次弹出，从头搜索为 ${goal10.scratch.toFixed(1)}；任意位置的单个改变为 ${any1.repair.toFixed(1)} 对 ${any1.scratch.toFixed(1)}：当改变远离搜索的起点时，修复才划算。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <LpaTable />}
    </div>
  );
}

const fmt = (x: number) => (x === Infinity ? "∞" : x.toFixed(4));

/** One seeded map and one change: LPA*'s repair pop by pop, beside A* from scratch on the changed map. */
export function LpaExplorer({ initialScenario = 0, initialMap = 4 }: { initialScenario?: number; initialMap?: number }) {
  const { t } = useT();
  const label = useScenarioLabel();
  const [si, setSi] = useState(initialScenario);
  const [m, setM] = useState(initialMap);
  const c = lpaCase(LPA_DENSITY, m, si);
  const key = `${si}|${m}`;
  const [stepState, setStep] = useState<{ key: string; step: number } | null>(null);
  const total = c.repair.pops.length;
  const step = stepState && stepState.key === key ? Math.min(stepState.step, total) : total;
  const shown = c.repair.pops.slice(0, step);
  const over = new Set(shown.filter((p) => p.kind === "over").map((p) => p.cell));
  const under = new Set(shown.filter((p) => p.kind === "under" && !over.has(p.cell)).map((p) => p.cell));
  const current = step > 0 ? new Set([shown[step - 1].cell]) : new Set<number>();
  const done = step === total;
  const reachable = c.first.cost < Infinity;
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const nUnder = c.repair.pops.filter((p) => p.kind === "under").length;
  return (
    <div className="space-y-2 border border-line p-3" data-lpa={`${si}|${m + 1}|${c.changed.join(",")}|${fmt(c.first.cost)}>${fmt(c.repair.cost)}|${c.first.pops.length},${c.astarFirst}|${total},${nUnder},${c.astar.expanded}|${step}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("change to the map", "对地图的改变")}</span>
          <select className={`${selectClass} max-w-full`} value={si} onChange={(e) => setSi(Number(e.target.value))}>
            {LPA_SCENARIOS.map((s, i) => (
              <option key={i} value={i}>
                {label(s.region, s.count)}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <Slider label={t("map for LPA*", "LPA* 的地图")} value={m} min={0} max={MAPS_SHOWN - 1} onChange={setM} format={(v) => t(`${v + 1} (seed ${JPS_SEED + 1000 * LPA_DENSITY + v + 1})`, `${v + 1}（种子 ${JPS_SEED + 1000 * LPA_DENSITY + v + 1}）`)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("repair pops shown", "显示的修复弹出数")} value={step} min={0} max={total} onChange={(v) => setStep({ key, step: v })} />
        </div>
      </div>
      {!reachable ? (
        <p className="text-sm">{t("This map has no path even before the change; pick another map.", "这张地图在改变之前就没有路径；请换一张地图。")}</p>
      ) : (
        <>
          <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Replanning effort", "重新规划的开销")}>
            <table className="font-mono text-xs">
              <thead>
                <tr className="text-left align-bottom text-muted">
                  <th className={`${head} min-w-36`}>{t("search", "搜索")}</th>
                  <th className={head}>{t("path cost", "路径代价")}</th>
                  <th className={head}>{t("cells popped or expanded", "弹出或扩展的格子")}</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-line">
                  <td className={cell}>{t("LPA*, first search", "LPA*，第一次搜索")}</td>
                  <td className={cell}>{fmt(c.first.cost)}</td>
                  <td className={cell}>{c.first.pops.length}</td>
                </tr>
                <tr className="border-t border-line">
                  <td className={cell}>{t("A* on the original map", "A*，原地图")}</td>
                  <td className={cell}>{fmt(c.first.cost)}</td>
                  <td className={cell}>{c.astarFirst}</td>
                </tr>
                <tr className="border-t border-line text-accent">
                  <td className={cell}>{t("LPA*, repair after the change", "LPA*，改变后的修复")}</td>
                  <td className={cell}>{fmt(c.repair.cost)}</td>
                  <td className={cell}>{t(`${total} (${nUnder} underconsistent)`, `${total}（${nUnder} 次欠一致）`)}</td>
                </tr>
                <tr className="border-t border-line">
                  <td className={cell}>{t("A* from scratch on the changed map", "A*，改变后的地图从头搜索")}</td>
                  <td className={cell}>{fmt(c.astar.cost)}</td>
                  <td className={cell}>{c.astar.expanded}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <figure className="space-y-1">
              <MapView
                map={c.after}
                label={t(`LPA* repair after ${step} of ${total} pops`, `LPA* 修复：${total} 次弹出中的前 ${step} 次`)}
                marks={[
                  { cells: new Set(c.changed), color: "var(--frontier)" },
                  { cells: under, color: "var(--error)" },
                  { cells: over, color: "var(--explored)" },
                  { cells: new Set(done ? c.repair.path : []), color: "var(--solution)" },
                  { cells: current, color: "var(--current)" },
                ]}
              />
              <figcaption className="font-mono text-[11px] text-muted">
                {t(
                  `LPA* repair after ${step} of ${total} pops: changed cells (blue), cells whose g was raised to ∞ and not yet lowered again (red), cells whose g was lowered (muted green), the cell just popped (amber), and the new path once done (bright green)`,
                  `LPA* 修复，${total} 次弹出中的前 ${step} 次：被改变的格子（蓝），g 被抬高到 ∞ 且尚未降回的格子（红），g 被降低的格子（浅绿），刚弹出的格子（琥珀色），完成后的新路径（亮绿）`,
                )}
              </figcaption>
            </figure>
            <figure className="space-y-1">
              <MapView
                map={c.after}
                label={t(`A* from scratch on the changed map: ${c.astar.expanded} cells expanded`, `改变后的地图上从头 A*：扩展了 ${c.astar.expanded} 个格子`)}
                marks={[
                  { cells: new Set(c.changed), color: "var(--frontier)" },
                  { cells: new Set(c.astar.order), color: "var(--explored)" },
                  { cells: new Set(c.astar.path), color: "var(--solution)" },
                ]}
              />
              <figcaption className="font-mono text-[11px] text-muted">{t("A* from scratch on the changed map: changed cells (blue), expanded cells (muted green) and its path (bright green)", "改变后的地图上从头 A*：被改变的格子（蓝），被扩展的格子（浅绿）和它的路径（亮绿）")}</figcaption>
            </figure>
          </div>
          <p className="text-sm">
            {t(
              `The change: ${label(LPA_SCENARIOS[si].region, LPA_SCENARIOS[si].count)} (${c.changed.length === 1 ? "cell" : "cells"} ${c.changed.map((x) => `(${Math.floor(x / JPS_SIZE)}, ${x % JPS_SIZE})`).join(", ")}, as row and column). The optimal cost went from ${fmt(c.first.cost)} to ${fmt(c.repair.cost)}. LPA* repaired its search with ${total} pops, ${nUnder} of them raising a stale g to ∞; A* from scratch expanded ${c.astar.expanded} cells and found the same cost.`,
              `改变：${label(LPA_SCENARIOS[si].region, LPA_SCENARIOS[si].count)}（格子 ${c.changed.map((x) => `(${Math.floor(x / JPS_SIZE)}, ${x % JPS_SIZE})`).join("、")}，按行、列）。最优代价从 ${fmt(c.first.cost)} 变为 ${fmt(c.repair.cost)}。LPA* 用 ${total} 次弹出修复了搜索，其中 ${nUnder} 次把过时的 g 抬高到 ∞；从头 A* 扩展了 ${c.astar.expanded} 个格子，找到相同的代价。`,
            )}
          </p>
        </>
      )}
    </div>
  );
}

/** Repair against starting over, by where the changes are and how many. */
export function LpaTable({ rows = LPA_RECORDED }: { rows?: LpaRow[] }) {
  const { t } = useT();
  const label = useScenarioLabel();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const p5 = rows[1];
  return (
    <div className="space-y-2" data-lpa-table={rows.map((r) => `${r.region}${r.count}:${r.maps}/${r.stillReachable}/${r.repair}/${r.scratch}/${r.repairCheaper}/${r.costMismatch}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("LPA* table", "LPA* 表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-44`}>{t("change", "改变")}</th>
              <th className={head}>{t("maps with a path: before", "有路径的地图：之前")}</th>
              <th className={head}>{t("after", "之后")}</th>
              <th className={head}>{t("LPA* repair pops", "LPA* 修复弹出")}</th>
              <th className={head}>{t("of them underconsistent", "其中欠一致")}</th>
              <th className={head}>{t("A* from scratch", "从头 A*")}</th>
              <th className={head}>{t("repair cheaper", "修复更便宜")}</th>
              <th className={head}>{t("cost changed", "代价改变")}</th>
              <th className={head}>{t("cost differs from A*", "代价与 A* 不同")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.region}${r.count}`} className="border-t border-line">
                <td className={cell}>{label(r.region, r.count)}</td>
                <td className={cell}>{r.maps}</td>
                <td className={cell}>{r.stillReachable}</td>
                <td className={cell}>{r.repair.toFixed(1)}</td>
                <td className={cell}>{r.under.toFixed(1)}</td>
                <td className={cell}>{r.scratch.toFixed(1)}</td>
                <td className={cell}>{`${r.repairCheaper}/${r.maps}`}</td>
                <td className={cell}>{`${r.costChanged}/${r.maps}`}</td>
                <td className={cell}>{r.costMismatch}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `The maps with a path among the first 100 seeded maps with ${Math.round(100 * LPA_DENSITY_VALUE)}% obstacles. Cells on the path are blocked; other changes pick cells at random (near the start or goal: within ${LPA_CORNER} steps, Chebyshev distance) and switch each between free and blocked; the start and goal never change. Repair pops: cells LPA* took off its queue after the change, both kinds; A* from scratch: cells expanded on the changed map (all reachable cells when the goal is cut off); means over the maps.`,
          `在前 100 张障碍为 ${Math.round(100 * LPA_DENSITY_VALUE)}% 的带种子地图中取有路径的地图。路径上的格子被挡住；其他改变随机选取格子（起点或目标附近：切比雪夫距离 ${LPA_CORNER} 步以内），让每个格子在空着与被挡住之间互换；起点和目标从不改变。修复弹出：改变之后 LPA* 从队列中取出的格子，两种都算；从头 A*：在改变后的地图上扩展的格子（目标被切断时为所有可达格子）；对地图取平均。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `Repairing wins by a wide margin when a change is far from the start: a single random change costs less than a tenth of a new search, and changes near the goal were cheaper to repair on every map. It loses when the changes are near the start or cut many routes at once: ten changes near the start, or five cells blocked on the path (${p5.repair.toFixed(1)} pops against ${p5.scratch.toFixed(1)}), make most g values stale, and LPA* spends much of its effort raising them to ∞ before lowering them again. The repaired cost matched A* from scratch on every map. This is why robots that replan while moving use D* Lite (Koenig and Likhachev, 2002), the same idea run backwards from the goal: the robot discovers changes near itself, which is then the far end of the search.`,
          `当改变远离起点时，修复以很大优势获胜：一个随机改变的代价不到一次新搜索的十分之一，目标附近的改变在每张地图上都修复得更便宜。当改变靠近起点，或一次切断很多路线时，修复就会输：起点附近的十个改变，或路径上被挡住的五个格子（${p5.repair.toFixed(1)} 次弹出对 ${p5.scratch.toFixed(1)}），会让大部分 g 值过时，LPA* 花很多力气先把它们抬高到 ∞，再降下来。修复后的代价在每张地图上都与从头 A* 一致。这就是边移动边重新规划的机器人使用 D* Lite（Koenig 与 Likhachev，2002）的原因：同样的思路，但从目标反向搜索；机器人发现的改变都在自己附近，而那里正是搜索的远端。`,
        )}
      </p>
    </div>
  );
}
