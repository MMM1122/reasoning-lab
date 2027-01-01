"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { cbsTrace, type ChoiceRow, type ConflictChoice, type ConflictClass, type Constraint, type TreeNode } from "@/lib/algorithms/cbsTree";
import { CBS_CAP, MAPF_AGENTS, MAPF_DENSITIES, MAPF_INSTANCES, mapfInstance } from "@/lib/algorithms/mapf";
import { AgentsView } from "./MapfLab";

/** choiceRow(di, k) for every density and agent count (4 d.p.); recomputed by a unit test. */
export const CHOICE_RECORDED: ChoiceRow[] = [
  { density: 0, agents: 2, instances: 50, firstSolved: 50, cardinalSolved: 50, firstCapped: 0, cardinalCapped: 0, both: 50, firstNodes: 1.22, cardinalNodes: 1.22, firstLow: 20.94, cardinalLow: 20.94, cardinalMore: 0 },
  { density: 0, agents: 4, instances: 50, firstSolved: 49, cardinalSolved: 49, firstCapped: 1, cardinalCapped: 1, both: 49, firstNodes: 1.7143, cardinalNodes: 1.6939, firstLow: 46.449, cardinalLow: 45.4286, cardinalMore: 0 },
  { density: 0, agents: 6, instances: 50, firstSolved: 50, cardinalSolved: 50, firstCapped: 0, cardinalCapped: 0, both: 50, firstNodes: 49.3, cardinalNodes: 20.48, firstLow: 1429.38, cardinalLow: 1271.22, cardinalMore: 1 },
  { density: 0, agents: 8, instances: 50, firstSolved: 50, cardinalSolved: 50, firstCapped: 0, cardinalCapped: 0, both: 50, firstNodes: 25.72, cardinalNodes: 11.58, firstLow: 724.56, cardinalLow: 695.08, cardinalMore: 1 },
  { density: 0.1, agents: 2, instances: 50, firstSolved: 50, cardinalSolved: 50, firstCapped: 0, cardinalCapped: 0, both: 50, firstNodes: 1.32, cardinalNodes: 1.32, firstLow: 29.34, cardinalLow: 29.34, cardinalMore: 0 },
  { density: 0.1, agents: 4, instances: 50, firstSolved: 50, cardinalSolved: 50, firstCapped: 0, cardinalCapped: 0, both: 50, firstNodes: 3.88, cardinalNodes: 2.66, firstLow: 134.34, cardinalLow: 115.42, cardinalMore: 0 },
  { density: 0.1, agents: 6, instances: 50, firstSolved: 50, cardinalSolved: 50, firstCapped: 0, cardinalCapped: 0, both: 50, firstNodes: 11.42, cardinalNodes: 6.22, firstLow: 429.44, cardinalLow: 396.18, cardinalMore: 1 },
  { density: 0.1, agents: 8, instances: 50, firstSolved: 47, cardinalSolved: 50, firstCapped: 3, cardinalCapped: 0, both: 47, firstNodes: 62.4043, cardinalNodes: 21.617, firstLow: 2004.8298, cardinalLow: 2141.2979, cardinalMore: 2 },
  { density: 0.2, agents: 2, instances: 50, firstSolved: 50, cardinalSolved: 50, firstCapped: 0, cardinalCapped: 0, both: 50, firstNodes: 1.22, cardinalNodes: 1.22, firstLow: 29.62, cardinalLow: 29.62, cardinalMore: 0 },
  { density: 0.2, agents: 4, instances: 50, firstSolved: 50, cardinalSolved: 50, firstCapped: 0, cardinalCapped: 0, both: 50, firstNodes: 19.38, cardinalNodes: 9.18, firstLow: 1264.72, cardinalLow: 739.28, cardinalMore: 1 },
  { density: 0.2, agents: 6, instances: 50, firstSolved: 47, cardinalSolved: 50, firstCapped: 3, cardinalCapped: 0, both: 47, firstNodes: 99.3191, cardinalNodes: 15.4043, firstLow: 5228.6383, cardinalLow: 1691.8085, cardinalMore: 2 },
  { density: 0.2, agents: 8, instances: 50, firstSolved: 40, cardinalSolved: 45, firstCapped: 10, cardinalCapped: 5, both: 40, firstNodes: 250.25, cardinalNodes: 38.725, firstLow: 9227.05, cardinalLow: 5113.275, cardinalMore: 1 },
  { density: 0.3, agents: 2, instances: 50, firstSolved: 50, cardinalSolved: 50, firstCapped: 0, cardinalCapped: 0, both: 50, firstNodes: 1.62, cardinalNodes: 1.6, firstLow: 81.78, cardinalLow: 81.86, cardinalMore: 0 },
  { density: 0.3, agents: 4, instances: 50, firstSolved: 50, cardinalSolved: 50, firstCapped: 0, cardinalCapped: 0, both: 50, firstNodes: 82.6, cardinalNodes: 29.22, firstLow: 3973.2, cardinalLow: 2130.36, cardinalMore: 1 },
  { density: 0.3, agents: 6, instances: 50, firstSolved: 41, cardinalSolved: 45, firstCapped: 9, cardinalCapped: 5, both: 41, firstNodes: 459.9024, cardinalNodes: 99.8049, firstLow: 16754.4146, cardinalLow: 10180.2439, cardinalMore: 1 },
  { density: 0.3, agents: 8, instances: 50, firstSolved: 16, cardinalSolved: 27, firstCapped: 34, cardinalCapped: 23, both: 16, firstNodes: 447.75, cardinalNodes: 151.1875, firstLow: 15005.375, cardinalLow: 12816.8125, cardinalMore: 0 },
];

const TREE_MAX = 63;

/** Tidy layout: leaves left to right in depth-first order, parents centred over their children. */
function layout(nodes: TreeNode[], visible: Set<number>) {
  const pos = new Map<number, { x: number; y: number }>();
  let leaf = 0;
  const place = (id: number): number => {
    const kids = (nodes[id].children ?? []).filter((c) => visible.has(c));
    const x = kids.length ? kids.map(place).reduce((a, b) => a + b, 0) / kids.length : leaf++;
    pos.set(id, { x, y: nodes[id].depth });
    return x;
  };
  place(0);
  return { pos, leaves: Math.max(leaf, 1) };
}

/** Conflict-based search's constraint tree, node by node, under either conflict-choice rule. */
export function CbsLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const d = CHOICE_RECORDED.find((r) => r.density === 0.2 && r.agents === 6)!;
  const ratio = d.cardinalNodes / d.firstNodes;
  const answer = ratio > 0.8 ? 0 : ratio > 0.35 ? 1 : 2;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-cbs-lab>
      <h3 className="font-medium">{t("Inside conflict-based search: the constraint tree", "基于冲突的搜索内部：约束树")}</h3>
      <p className="text-sm">
        {t(
          "Conflict-based search works on two levels. Each node of its constraint tree holds a set of constraints (“agent 2 may not be in cell (3, 4) at time 5”) and one path per agent that respects them. Expanding a node finds a conflict between two agents and makes two children, each forbidding the conflict for one of the two agents and replanning only that agent. The tree is searched best first by sum of costs, so the first conflict-free node is optimal. Which conflict to split on is a free choice, and it can change the size of the tree a great deal.",
          "基于冲突的搜索（conflict-based search, CBS）分两层工作。约束树（constraint tree）的每个节点保存一组约束（“智能体 2 在时刻 5 不能在格子 (3, 4)”）以及每个智能体一条满足这些约束的路径。扩展一个节点时，找出两个智能体之间的一个冲突，生成两个子节点，每个都对两个智能体中的一个禁止这个冲突，并且只为该智能体重新规划。约束树按代价之和最佳优先搜索，所以第一个无冲突节点就是最优的。选哪个冲突来分支是自由的，而这一选择可以大大改变树的大小。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Two rules. First conflict: the earliest conflict in time, as in Sharon, Stern, Felner and Sturtevant (2015). Cardinal first: replan both agents for every conflict of the node; a conflict is cardinal if both children cost more than the node, semi-cardinal if one does, non-cardinal if neither; split on a cardinal conflict if there is one, else a semi-cardinal one, else the first (the rule of Boyarski et al.'s improved CBS, 2015, which classifies conflicts more cheaply with decision diagrams). Ties in the tree go to the node created first. Low-level work counts every space-time A* expansion, including the replans done only to classify. Same seeded instances as the multi-agent lab above; both rules stop after ${CBS_CAP.toLocaleString("en-US")} expanded nodes.`,
          `两种规则。最早冲突：时间上最早的冲突，与 Sharon、Stern、Felner 与 Sturtevant（2015）相同。关键冲突优先：为节点的每个冲突重新规划两个智能体；如果两个子节点的代价都高于该节点，冲突是关键的（cardinal），只有一个更高是半关键的（semi-cardinal），都不更高是非关键的（non-cardinal）；有关键冲突就在关键冲突上分支，否则选半关键冲突，再否则选最早冲突（这是 Boyarski 等人的改进 CBS（2015）的规则，他们用决策图（decision diagram）更便宜地分类冲突）。树中平局交给先创建的节点。底层工作量计入每一次时空 A*（space-time A*）扩展，包括只为分类而做的重新规划。实例与上面的多智能体实验相同；两种规则都在扩展 ${CBS_CAP.toLocaleString("en-US")} 个节点后停止。`,
        )}
      </p>
      <CbsExplorer />
      <Predict
        question={{
          en: `With ${d.agents} agents on maps with ${Math.round(100 * d.density)}% obstacles, both rules solved ${d.both} of ${d.instances} instances. On those, the first-conflict rule expanded ${d.firstNodes.toFixed(1)} tree nodes per instance on average. About how many does the cardinal-first rule expand?`,
          zh: `在障碍为 ${Math.round(100 * d.density)}% 的地图上有 ${d.agents} 个智能体时，两种规则都解出了 ${d.instances} 个实例中的 ${d.both} 个。在这些实例上，最早冲突规则平均每个实例扩展 ${d.firstNodes.toFixed(1)} 个树节点。关键冲突优先规则大约扩展多少个？`,
        }}
        options={[
          { en: "About the same: each node still splits one conflict into two children", zh: "差不多：每个节点仍然把一个冲突分成两个子节点" },
          { en: "About half", zh: "大约一半" },
          { en: "About a sixth", zh: "大约六分之一" },
        ]}
        answer={answer}
        explanation={{
          en: `About a sixth: ${d.cardinalNodes.toFixed(1)} against ${d.firstNodes.toFixed(1)} (${(100 * ratio).toFixed(0)}%). Splitting on a cardinal conflict raises the cost of both children, so the best-first search moves up a cost level at once instead of exploring many equally cheap nodes that each push the same collision somewhere else. The saving in low-level work is smaller, ${d.cardinalLow.toFixed(0)} against ${d.firstLow.toFixed(0)} space-time A* expansions, because classifying every conflict costs two replans each. The cardinal-first rule also solved ${d.cardinalSolved} instances within the budget against ${d.firstSolved}.`,
          zh: `大约六分之一：${d.cardinalNodes.toFixed(1)} 对 ${d.firstNodes.toFixed(1)}（${(100 * ratio).toFixed(0)}%）。在关键冲突上分支会让两个子节点的代价都上升，所以最佳优先搜索立刻升到下一个代价层，而不是探索许多同样便宜、只是把同一次碰撞推到别处的节点。底层工作量的节省较小，时空 A* 扩展 ${d.cardinalLow.toFixed(0)} 次对 ${d.firstLow.toFixed(0)} 次，因为给每个冲突分类要各做两次重新规划。关键冲突优先规则在预算内解出了 ${d.cardinalSolved} 个实例，而最早冲突规则是 ${d.firstSolved} 个。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <CbsChoiceTable />}
    </div>
  );
}

/** One seeded instance: its constraint tree, one expanded node at a time. */
export function CbsExplorer({ initialDensity = 2, initialAgents = 4, initialInstance = 37, initialChoice = "first" }: { initialDensity?: number; initialAgents?: number; initialInstance?: number; initialChoice?: ConflictChoice }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const [k, setK] = useState(initialAgents);
  const [s, setS] = useState(initialInstance);
  const [choice, setChoice] = useState<ConflictChoice>(initialChoice);
  const inst = mapfInstance(di, k, s);
  const trace = cbsTrace(inst, choice);
  const E = trace.expanded.length;
  const key = `${di}|${k}|${s}|${choice}`;
  const [stepState, setStep] = useState<{ key: string; v: number } | null>(null);
  const step = stepState && stepState.key === key ? Math.min(stepState.v, Math.max(E - 1, 0)) : 0;
  const rc = (i: number) => `(${Math.floor(i / inst.map.w)}, ${i % inst.map.w})`;
  const consText = (c: Constraint) =>
    c.kind === "vertex"
      ? t(`agent ${c.agent + 1} not at ${rc(c.cells[0])} at time ${c.t}`, `智能体 ${c.agent + 1} 在时刻 ${c.t} 不在 ${rc(c.cells[0])}`)
      : t(`agent ${c.agent + 1} not moving ${rc(c.cells[0])} → ${rc(c.cells[1])} at time ${c.t}`, `智能体 ${c.agent + 1} 在时刻 ${c.t} 不从 ${rc(c.cells[0])} 移到 ${rc(c.cells[1])}`);
  const classText = (c: ConflictClass | undefined) => (c === "cardinal" ? t("cardinal", "关键") : c === "semi" ? t("semi-cardinal", "半关键") : t("non-cardinal", "非关键"));
  const choiceLabel = (c: ConflictChoice) => (c === "first" ? t("first conflict", "最早冲突") : t("cardinal first", "关键冲突优先"));
  if (!E) return <p className="text-sm">{t("Some agent cannot reach its goal at all.", "某个智能体根本到不了目标。")}</p>;
  const node = trace.nodes[trace.expanded[step]];
  const cons: Constraint[] = [];
  for (let n: TreeNode | null = node; n && n.added; n = n.parent === null ? null : trace.nodes[n.parent]) cons.unshift(n.added);
  const visible = new Set(trace.nodes.filter((n) => n.parent === null || (trace.nodes[n.parent].order ?? Infinity) <= step).map((n) => n.id));
  const drawn = visible.size <= TREE_MAX;
  const { pos, leaves } = layout(trace.nodes, visible);
  const maxDepth = Math.max(...[...visible].map((id) => trace.nodes[id].depth));
  const W = 30;
  const Hh = 40;
  const cf = node.split;
  const clash = new Set(cf ? cf.cells : []);
  const endCost = trace.solution !== null ? trace.nodes[trace.solution].cost : null;
  const head = "pr-3 font-normal";
  const cell = "pr-3 align-top";
  return (
    <div className="space-y-2 border border-line p-3" data-cbs={`${MAPF_DENSITIES[di]}|${k}|${s + 1}|${choice}|${E},${trace.nodes.length},${endCost ?? (trace.capped ? "capped" : "none")}|${step + 1}:${node.id},${node.cost},${node.conflictCount},${node.splitClass ?? "-"}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("obstacles for the tree", "约束树地图的障碍")}</span>
          <select className={`${selectClass} max-w-full`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
            {MAPF_DENSITIES.map((dd, i) => (
              <option key={dd} value={i}>
                {`${Math.round(100 * dd)}%`}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("agents in the tree", "约束树中的智能体")}</span>
          <select className={`${selectClass} max-w-full`} value={k} onChange={(e) => setK(Number(e.target.value))}>
            {MAPF_AGENTS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("conflict to split on", "用来分支的冲突")}</span>
          <select className={`${selectClass} max-w-full`} value={choice} onChange={(e) => setChoice(e.target.value as ConflictChoice)}>
            {(["first", "cardinal"] as ConflictChoice[]).map((c) => (
              <option key={c} value={c}>
                {choiceLabel(c)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-48 flex-1">
          <Slider label={t("tree instance", "约束树实例")} value={s} min={0} max={MAPF_INSTANCES - 1} onChange={setS} format={(v) => t(`${v + 1} of ${MAPF_INSTANCES}`, `第 ${v + 1} 个，共 ${MAPF_INSTANCES} 个`)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("expanded node shown", "显示的已扩展节点")} value={step} min={0} max={E - 1} onChange={(v) => setStep({ key, v })} format={(v) => t(`${v + 1} of ${E}`, `第 ${v + 1} 个，共 ${E} 个`)} />
        </div>
      </div>
      <p className="text-sm">
        {t(
          `${choiceLabel(choice)}: ${E} node${E === 1 ? "" : "s"} expanded, ${trace.nodes.length} generated, ${trace.lowLevel.toLocaleString("en-US")} low-level expansions; ${endCost !== null ? `optimal sum of costs ${endCost}` : trace.capped ? "stopped at the budget" : "no solution"}.`,
          `${choiceLabel(choice)}：扩展 ${E} 个节点，生成 ${trace.nodes.length} 个，底层扩展 ${trace.lowLevel.toLocaleString("en-US")} 次；${endCost !== null ? `最优代价之和 ${endCost}` : trace.capped ? "在预算处停止" : "无解"}。`,
        )}
      </p>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Node shown", "显示的节点")}>
        <table className="font-mono text-xs">
          <tbody>
            <tr className="border-t border-line">
              <th className={`${head} min-w-36 text-left text-muted`}>{t("node", "节点")}</th>
              <td className={cell}>{t(`#${node.id}${node.parent !== null ? ` (child of #${node.parent})` : " (root)"}, depth ${node.depth}, sum of costs ${node.cost}`, `#${node.id}${node.parent !== null ? `（#${node.parent} 的子节点）` : "（根）"}，深度 ${node.depth}，代价之和 ${node.cost}`)}</td>
            </tr>
            <tr className="border-t border-line">
              <th className={`${head} text-left text-muted`}>{t("constraints", "约束")}</th>
              <td className={cell}>{cons.length ? cons.map((c, i) => <div key={i}>{consText(c)}</div>) : t("none", "无")}</td>
            </tr>
            <tr className="border-t border-line">
              <th className={`${head} text-left text-muted`}>{t("conflicts", "冲突")}</th>
              <td className={cell}>
                {cf
                  ? t(
                      `${node.conflictCount}; split on agents ${cf.a + 1} and ${cf.b + 1} ${cf.kind === "vertex" ? `both at ${rc(cf.cells[0])}` : `swapping ${rc(cf.cells[0])} and ${rc(cf.cells[1])}`} at time ${cf.t} (${classText(node.splitClass)})`,
                      `${node.conflictCount} 个；在智能体 ${cf.a + 1} 和 ${cf.b + 1} 于时刻 ${cf.t} ${cf.kind === "vertex" ? `同在 ${rc(cf.cells[0])}` : `互换 ${rc(cf.cells[0])} 和 ${rc(cf.cells[1])}`} 的冲突上分支（${classText(node.splitClass)}）`,
                    )
                  : node.id === trace.solution
                    ? t("none: this is the solution", "没有：这就是解")
                    : t("not split: the budget ran out", "未分支：预算用完")}
              </td>
            </tr>
            <tr className="border-t border-line">
              <th className={`${head} text-left text-muted`}>{t("children", "子节点")}</th>
              <td className={cell}>
                {node.children?.length
                  ? node.children.map((c) => <div key={c}>{t(`#${c}: ${consText(trace.nodes[c].added!)}, sum of costs ${trace.nodes[c].cost}`, `#${c}：${consText(trace.nodes[c].added!)}，代价之和 ${trace.nodes[c].cost}`)}</div>)
                  : t("none", "无")}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <figure className="min-w-0 space-y-1">
          <AgentsView inst={inst} paths={node.paths} t={cf ? cf.t : 0} clash={clash} label={t(`node #${node.id}'s paths at time ${cf ? cf.t : 0}`, `节点 #${node.id} 的路径在时刻 ${cf ? cf.t : 0}`)} />
          <figcaption className="max-w-[18rem] font-mono text-[11px] text-muted">{t("this node's paths, shown at the time of the conflict it splits on", "这个节点的路径，显示在它分支所用冲突的时刻")}</figcaption>
        </figure>
        {drawn ? (
          <figure className="min-w-0 max-w-full flex-1 space-y-1">
            <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Constraint tree", "约束树")}>
              <svg width={leaves * W + 10} height={(maxDepth + 1) * Hh + 10} role="img" aria-label={t(`constraint tree after ${step + 1} expansions`, `${step + 1} 次扩展后的约束树`)}>
                {[...visible].map((id) => {
                  const n = trace.nodes[id];
                  if (n.parent === null) return null;
                  const a = pos.get(n.parent)!;
                  const b = pos.get(id)!;
                  return <line key={`e${id}`} x1={a.x * W + W / 2 + 5} y1={a.y * Hh + 20} x2={b.x * W + W / 2 + 5} y2={b.y * Hh + 20} stroke="var(--muted)" strokeWidth={1} />;
                })}
                {[...visible].map((id) => {
                  const n = trace.nodes[id];
                  const p = pos.get(id)!;
                  const done = n.order !== undefined && n.order <= step;
                  const fill = id === node.id ? "var(--current)" : id === trace.solution && done ? "var(--solution)" : done ? "var(--explored)" : "var(--frontier)";
                  return (
                    <g key={`n${id}`}>
                      <circle cx={p.x * W + W / 2 + 5} cy={p.y * Hh + 20} r={11} fill={fill} />
                      <text x={p.x * W + W / 2 + 5} y={p.y * Hh + 24} textAnchor="middle" fontSize={10} fontWeight={600} fill="var(--surface)">
                        {n.cost}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
            <figcaption className="font-mono text-[11px] text-muted">
              {t("each node shows its sum of costs: amber = the node shown, muted green = expanded, blue = waiting in the open list, bright green = the solution", "每个节点显示它的代价之和：琥珀色 = 显示的节点，暗绿色 = 已扩展，蓝色 = 在开放表中等待，亮绿色 = 解")}
            </figcaption>
          </figure>
        ) : (
          <p className="max-w-xs text-sm">{t(`The tree has ${visible.size} nodes at this point, too many to draw; the table above still shows each expanded node.`, `此时树有 ${visible.size} 个节点，太多画不下；上面的表仍然显示每个已扩展节点。`)}</p>
        )}
      </div>
    </div>
  );
}

/** The two conflict-choice rules over the seeded instances, for one obstacle density. */
export function CbsChoiceTable({ rows = CHOICE_RECORDED, initialDensity = 2 }: { rows?: ChoiceRow[]; initialDensity?: number }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const density = MAPF_DENSITIES[di];
  const shown = rows.filter((r) => r.density === density);
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  return (
    <div className="space-y-2" data-cbs-table={`${density}:${shown.map((r) => `${r.agents}/${r.firstSolved}/${r.cardinalSolved}/${r.firstNodes.toFixed(1)}/${r.cardinalNodes.toFixed(1)}/${r.cardinalMore}`).join(" ")}`}>
      <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
        <span className="font-mono text-muted">{t("obstacles in the tree table", "约束树表中的障碍")}</span>
        <select className={`${selectClass} max-w-full self-start`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
          {MAPF_DENSITIES.map((dd, i) => (
            <option key={dd} value={i}>
              {`${Math.round(100 * dd)}%`}
            </option>
          ))}
        </select>
      </label>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Conflict choice table", "冲突选择表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-20`}>{t("agents", "智能体")}</th>
              <th className={head}>{t("solved: first / cardinal", "求解：最早 / 关键")}</th>
              <th className={head}>{t("tree nodes: first / cardinal", "树节点：最早 / 关键")}</th>
              <th className={head}>{t("low-level: first / cardinal", "底层：最早 / 关键")}</th>
              <th className={head}>{t("cardinal expanded more", "关键规则扩展更多")}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.agents} className="border-t border-line">
                <td className={cell}>{r.agents}</td>
                <td className={cell}>{`${r.firstSolved} / ${r.cardinalSolved}`}</td>
                <td className={cell}>{`${r.firstNodes.toFixed(1)} / ${r.cardinalNodes.toFixed(1)}`}</td>
                <td className={cell}>{`${r.firstLow.toFixed(0)} / ${r.cardinalLow.toFixed(0)}`}</td>
                <td className={cell}>{`${r.cardinalMore}/${r.both}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${MAPF_INSTANCES} seeded instances per row. Solved: within ${CBS_CAP.toLocaleString("en-US")} expanded nodes. Tree nodes and low-level expansions are means over the instances both rules solved; the last column counts those where the cardinal-first rule expanded more tree nodes.`,
          `每行 ${MAPF_INSTANCES} 个带种子实例。求解：在 ${CBS_CAP.toLocaleString("en-US")} 个扩展节点以内。树节点和底层扩展是两种规则都求解的实例上的平均；最后一列统计其中关键冲突优先规则扩展树节点更多的实例。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "Choosing cardinal conflicts shrinks the tree on every row with more than two agents, by about two to six and a half times at 20% and 30% obstacles, and it solved at least as many instances within the budget on every row, more on five of the six rows where the first-conflict rule ran out. It was not better on every instance: on a few it expanded more nodes. The low-level saving is smaller because each expansion replans two agents for every conflict just to classify it, and on two rows (eight agents at 10% obstacles, two agents at 30%) it did slightly more low-level work than the first-conflict rule. Real implementations classify with cheaper structures (decision diagrams of each agent's optimal paths) for exactly this reason.",
          "选择关键冲突在每个多于两个智能体的行上都缩小了约束树，在障碍为 20% 和 30% 时缩小约二到六倍半；它在每一行都在预算内解出至少同样多的实例，在最早冲突规则用完预算的六行中有五行解出更多。它并非在每个实例上都更好：在少数实例上它扩展了更多节点。底层的节省较小，因为每次扩展仅为了分类就要为每个冲突重新规划两个智能体；在两行上（障碍 10% 时八个智能体，障碍 30% 时两个智能体），它的底层工作量比最早冲突规则略多。正因如此，实际实现用更便宜的结构（每个智能体最优路径的决策图）来分类。",
        )}
      </p>
    </div>
  );
}
