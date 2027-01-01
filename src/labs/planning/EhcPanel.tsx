"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { applicable } from "@/lib/algorithms/planning";
import { ehc, ehcProblems, EHC_CASES, isRandomCase, relaxedInfo, type EhcCase, type EhcMethod, type EhcRow } from "@/lib/algorithms/ehc";

/** ehcRows() (recomputed by a unit test). */
export const EHC_RECORDED: EhcRow[] = [
  { key: "sussman", problems: 1, cells: { "ehc-helpful": { expanded: 3, length: 3, solved: 1, stuck: 0, deadEnds: 0 }, "ehc-all": { expanded: 3, length: 3, solved: 1, stuck: 0, deadEnds: 0 }, gbfs: { expanded: 3, length: 3, solved: 1, stuck: 0, deadEnds: 0 }, astar: { expanded: 3, length: 3, solved: 1, stuck: 0, deadEnds: 0 } } },
  { key: "delivery", problems: 1, cells: { "ehc-helpful": { expanded: 6, length: 6, solved: 1, stuck: 0, deadEnds: 0 }, "ehc-all": { expanded: 6, length: 6, solved: 1, stuck: 0, deadEnds: 0 }, gbfs: { expanded: 6, length: 6, solved: 1, stuck: 0, deadEnds: 0 }, astar: { expanded: 12, length: 6, solved: 1, stuck: 0, deadEnds: 0 } } },
  { key: "key", problems: 1, cells: { "ehc-helpful": { expanded: 6, length: 6, solved: 1, stuck: 0, deadEnds: 0 }, "ehc-all": { expanded: 6, length: 6, solved: 1, stuck: 0, deadEnds: 0 }, gbfs: { expanded: 6, length: 6, solved: 1, stuck: 0, deadEnds: 0 }, astar: { expanded: 6, length: 6, solved: 1, stuck: 0, deadEnds: 0 } } },
  { key: "gripper3", problems: 1, cells: { "ehc-helpful": { expanded: 9, length: 9, solved: 1, stuck: 0, deadEnds: 0 }, "ehc-all": { expanded: 9, length: 9, solved: 1, stuck: 0, deadEnds: 0 }, gbfs: { expanded: 14, length: 9, solved: 1, stuck: 0, deadEnds: 0 }, astar: { expanded: 75, length: 9, solved: 1, stuck: 0, deadEnds: 0 } } },
  { key: "road", problems: 1, cells: { "ehc-helpful": { expanded: 11, length: 9, solved: 1, stuck: 0, deadEnds: 0 }, "ehc-all": { expanded: 12, length: 9, solved: 1, stuck: 0, deadEnds: 0 }, gbfs: { expanded: 12, length: 12, solved: 1, stuck: 0, deadEnds: 0 }, astar: { expanded: 17, length: 7, solved: 1, stuck: 0, deadEnds: 0 } } },
  { key: "blocks6", problems: 10, cells: { "ehc-helpful": { expanded: 70, length: 52, solved: 10, stuck: 0, deadEnds: 0 }, "ehc-all": { expanded: 104, length: 52, solved: 10, stuck: 0, deadEnds: 0 }, gbfs: { expanded: 81, length: 51, solved: 10, stuck: 0, deadEnds: 0 }, astar: { expanded: 1102, length: 50, solved: 10, stuck: 0, deadEnds: 0 } } },
  { key: "gripper5", problems: 10, cells: { "ehc-helpful": { expanded: 86, length: 80, solved: 10, stuck: 0, deadEnds: 0 }, "ehc-all": { expanded: 80, length: 80, solved: 10, stuck: 0, deadEnds: 0 }, gbfs: { expanded: 97, length: 80, solved: 10, stuck: 0, deadEnds: 0 }, astar: { expanded: 1943, length: 78, solved: 10, stuck: 0, deadEnds: 0 } } },
  { key: "road6", problems: 10, cells: { "ehc-helpful": { expanded: 95, length: 91, solved: 10, stuck: 0, deadEnds: 0 }, "ehc-all": { expanded: 131, length: 92, solved: 10, stuck: 0, deadEnds: 0 }, gbfs: { expanded: 133, length: 92, solved: 10, stuck: 0, deadEnds: 0 }, astar: { expanded: 1092, length: 81, solved: 10, stuck: 0, deadEnds: 0 } } },
  { key: "fuel3", problems: 1, cells: { "ehc-helpful": { expanded: 7, length: 5, solved: 1, stuck: 1, deadEnds: 1 }, "ehc-all": { expanded: 9, length: 9, solved: 1, stuck: 0, deadEnds: 4 }, gbfs: { expanded: 6, length: 5, solved: 1, stuck: 0, deadEnds: 0 }, astar: { expanded: 6, length: 5, solved: 1, stuck: 0, deadEnds: 0 } } },
  { key: "fuel4", problems: 1, cells: { "ehc-helpful": { expanded: 11, length: 7, solved: 1, stuck: 1, deadEnds: 1 }, "ehc-all": { expanded: 19, length: 7, solved: 1, stuck: 1, deadEnds: 5 }, gbfs: { expanded: 10, length: 7, solved: 1, stuck: 0, deadEnds: 0 }, astar: { expanded: 10, length: 7, solved: 1, stuck: 0, deadEnds: 0 } } },
  { key: "fuel4b", problems: 1, cells: { "ehc-helpful": { expanded: 11, length: 6, solved: 1, stuck: 1, deadEnds: 1 }, "ehc-all": { expanded: 17, length: 6, solved: 1, stuck: 1, deadEnds: 4 }, gbfs: { expanded: 9, length: 6, solved: 1, stuck: 0, deadEnds: 0 }, astar: { expanded: 9, length: 6, solved: 1, stuck: 0, deadEnds: 0 } } },
  { key: "drone", problems: 1, cells: { "ehc-helpful": { expanded: 6, length: 3, solved: 1, stuck: 1, deadEnds: 1 }, "ehc-all": { expanded: 6, length: 3, solved: 1, stuck: 1, deadEnds: 2 }, gbfs: { expanded: 4, length: 3, solved: 1, stuck: 0, deadEnds: 0 }, astar: { expanded: 3, length: 3, solved: 1, stuck: 0, deadEnds: 0 } } },
];

type T = (en: string, zh: string) => string;
const EXPLORER_CASES = EHC_CASES.filter((c) => !isRandomCase(c));

export function ehcCaseName(c: EhcCase, t: T): string {
  switch (c) {
    case "sussman":
      return t("Sussman anomaly", "Sussman 异常");
    case "delivery":
      return t("Package Delivery", "包裹配送");
    case "key":
      return t("Key and Door", "钥匙与门");
    case "gripper3":
      return t("Two-handed robot, 3 balls", "双手机器人，3 个球");
    case "road":
      return t("Road delivery, 5 places, 2 packages", "道路配送，5 个地点、2 个包裹");
    case "blocks6":
      return t("Random blocks, 6 blocks (10 instances)", "随机积木，6 块（10 个实例）");
    case "gripper5":
      return t("Random two-handed robot, 5 balls (10)", "随机双手机器人，5 个球（10 个）");
    case "road6":
      return t("Random roads, 6 places, 2 trucks, 2 packages (10)", "随机道路，6 个地点、2 辆卡车、2 个包裹（10 个）");
    case "fuel3":
      return t("Fuel line, 3 roads, 1 unit, tank 3", "燃料线路，3 段路、1 单位、油箱 3");
    case "fuel4":
      return t("Fuel line, 4 roads, 1 unit, tank 4", "燃料线路，4 段路、1 单位、油箱 4");
    case "fuel4b":
      return t("Fuel line, 4 roads, 2 units, tank 4", "燃料线路，4 段路、2 单位、油箱 4");
    case "drone":
      return t("Drone with two charges", "有两格电的无人机");
  }
}

/** Enforced hill-climbing with and without helpful-action pruning. */
export function EhcPanel() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const row = (k: EhcCase) => EHC_RECORDED.find((r) => r.key === k)!;
  const f3 = row("fuel3");
  const answer = f3.cells["ehc-helpful"].stuck > 0 && f3.cells["ehc-all"].stuck === 0 ? 1 : 0;
  return (
    <div className="space-y-3 border border-line p-3" data-ehc-lab>
      <h3 className="font-medium">{t("Enforced hill-climbing and helpful actions", "强制爬山（enforced hill-climbing）与有益动作（helpful actions）")}</h3>
      <p className="text-sm">
        {t(
          "Greedy best-first search keeps every state it has generated in a priority queue. Enforced hill-climbing keeps almost nothing. From the current state s it runs a breadth-first search for any state whose h_FF is strictly smaller than h_FF(s), commits to the path that reaches it, and starts again from there. On a slope the breadth-first search ends after one step; on a plateau, where no neighbour is better, it searches outwards until it finds an exit. A second trick cuts the branching: an action is helpful in s when it is applicable and adds one of the facts that the relaxed plan needs at layer 1, the subgoals its first step must achieve. With pruning, each state in the breadth-first search generates successors only through its own helpful actions.",
          "贪婪最佳优先搜索把生成过的每个状态都放在优先队列里。强制爬山几乎什么都不保留。它从当前状态 s 出发做一次广度优先搜索，寻找任何 h_FF 严格小于 h_FF(s) 的状态，承诺走到那里的路径，然后从那里重新开始。在斜坡上，广度优先搜索一步就结束；在平台（plateau）上，没有更好的邻居，它就向外搜索，直到找到出口。第二个技巧减少分支：如果一个动作在 s 中可执行，并且添加了松弛规划在第 1 层需要的某个事实（即其第一步必须达成的子目标），它就是有益的。剪枝后，广度优先搜索中的每个状态只通过它自己的有益动作生成后继。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Both ideas come from the FF planner (Hoffmann and Nebel, "The FF planning system: fast plan generation through heuristic search", Journal of Artificial Intelligence Research, 2001). Here h_FF is the relaxed plan extracted from the relaxed planning graph, preferring achievers that serve more open subgoals; states with h_FF = ∞ are dropped as dead ends. When the breadth-first search runs out of states, hill-climbing is stuck, and this implementation restarts from the initial state with greedy best-first search on h_FF over all actions, which is complete on these finite problems. Counts are states expanded, the fallback's included; plan length is the number of actions.`,
          `这两个想法都来自 FF 规划器（Hoffmann 和 Nebel，《The FF planning system: fast plan generation through heuristic search》，Journal of Artificial Intelligence Research，2001）。这里 h_FF 是从松弛规划图中提取的松弛规划，优先选择能服务更多未完成子目标的达成者；h_FF = ∞ 的状态作为死路被丢弃。当广度优先搜索没有状态可扩展时，爬山就卡住了，这个实现会从初始状态出发，在全部动作上用 h_FF 做贪婪最佳优先搜索，它在这些有限问题上是完备的。计数是扩展的状态数（包括回退搜索的）；规划长度是动作数。`,
        )}
      </p>
      <EhcExplorer />
      <Predict
        question={{
          en: "Helpful actions are the applicable actions that add a subgoal at layer 1 of the relaxed plan. On which kind of problem can searching only through them miss every way forward?",
          zh: "有益动作是那些添加了松弛规划第 1 层某个子目标的可执行动作。在哪类问题上，只通过它们搜索会错过所有前进的路？",
        }}
        options={[
          { en: "None: the relaxed plan always starts with an action a real plan needs", zh: "没有：松弛规划总是以真实规划需要的动作开始" },
          { en: "Problems where a needed action only restores something the state still has, such as refuelling while some fuel is left", zh: "需要的动作只是恢复状态中仍然存在的东西的问题，比如还剩一些燃料时加油" },
          { en: "Only problems that have no solution at all", zh: "只有根本无解的问题" },
          { en: "Problems with many actions, where the relaxed plan is long", zh: "动作很多、松弛规划很长的问题" },
        ]}
        answer={answer}
        explanation={{
          en: `The relaxation never deletes a fact, so one unit of fuel looks like an endless supply: the relaxed plan just drives, and Refuel adds nothing it needs, so Refuel is never helpful. On the fuel line with 3 roads and 1 unit, the only helpful action drives into a dead end, and pruned hill-climbing is stuck at once (${f3.cells["ehc-helpful"].expanded} states with the fallback). With every action allowed, the breadth-first search refuels and finds a way, but its plan has ${f3.cells["ehc-all"].length} actions where ${f3.cells.astar.length} suffice.`,
          zh: `松弛从不删除事实，所以一单位燃料看起来就像取之不尽：松弛规划只管开车，而 Refuel 添加的东西它不需要，所以 Refuel 从来不是有益动作。在 3 段路、1 单位燃料的燃料线路上，唯一的有益动作开进了死路，剪枝的爬山立刻卡住（连同回退搜索共 ${f3.cells["ehc-helpful"].expanded} 个状态）。允许全部动作时，广度优先搜索会加油并找到出路，但它的规划有 ${f3.cells["ehc-all"].length} 个动作，而 ${f3.cells.astar.length} 个就够了。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <EhcTable />}
    </div>
  );
}

export function EhcExplorer({ initial = "fuel3" as EhcCase, initialHelpful = true, initialStep = 1 }) {
  const { t } = useT();
  const [c, setC] = useState<EhcCase>(initial);
  const [helpful, setHelpful] = useState(initialHelpful);
  const [step, setStep] = useState(initialStep);
  const problem = useMemo(() => ehcProblems(c)[0], [c]);
  const r = useMemo(() => ehc(problem, helpful), [problem, helpful]);
  const i = Math.min(step, r.episodes.length) - 1;
  const ep = r.episodes[i];
  const info = useMemo(() => relaxedInfo(problem, new Set(ep.state)), [problem, ep]);
  const state = new Set(ep.state);
  const acts = problem.actions.filter((a) => applicable(state, a));
  const helpfulNames = new Set(info.helpful.map((a) => a.name));
  return (
    <div className="space-y-2 border border-line p-3" data-ehc={`${c}|${helpful ? "helpful" : "all"}|${r.plan?.length ?? "none"}|${r.expanded}|${r.fallbackExpanded}|${r.stuck ? 1 : 0}|${r.episodes.length}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5">
          <span className="font-mono text-muted">{t("hill-climbing problem", "爬山问题")}</span>
          <select className={`${selectClass} max-w-full`} value={c} onChange={(e) => { setC(e.target.value as EhcCase); setStep(1); }}>
            {EXPLORER_CASES.map((k) => (
              <option key={k} value={k}>
                {ehcCaseName(k, t)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5">
          <span className="font-mono text-muted">{t("successors", "后继")}</span>
          <select className={`${selectClass} max-w-full`} value={helpful ? "helpful" : "all"} onChange={(e) => { setHelpful(e.target.value === "helpful"); setStep(1); }}>
            <option value="helpful">{t("helpful actions only", "只用有益动作")}</option>
            <option value="all">{t("all applicable actions", "全部可执行动作")}</option>
          </select>
        </label>
        {r.episodes.length > 1 && (
          <div className="w-48">
            <Slider label={t("breadth-first search number", "广度优先搜索序号")} value={i + 1} min={1} max={r.episodes.length} onChange={setStep} />
          </div>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0 space-y-1 font-mono text-xs">
          <p>
            <span className="text-muted">{t(`search ${i + 1} of ${r.episodes.length} starts in`, `第 ${i + 1} 次搜索（共 ${r.episodes.length} 次）的起点`)}</span> {ep.state.join(", ")}
          </p>
          <p>
            <span className="text-muted">h_FF =</span> {ep.from} <span className="text-muted">{t("relaxed plan:", "松弛规划：")}</span> {info.plan.map((a) => a.name).join(", ")}
          </p>
          <p>
            <span className="text-muted">{t("subgoals at layer 1:", "第 1 层子目标：")}</span> {info.g1.join(", ") || t("none", "无")}
          </p>
        </div>
        <div className="min-w-0 overflow-x-auto" tabIndex={0} role="region" aria-label={t("applicable actions and whether each is helpful", "可执行动作以及各自是否有益")}>
          <table className="min-w-max font-mono text-xs">
            <thead>
              <tr className="text-left text-muted">
                <th className="pr-3 font-normal">{t("applicable action", "可执行动作")}</th>
                <th className="pr-3 font-normal">{t("adds", "添加")}</th>
                <th className="pr-3 font-normal">{t("helpful", "有益")}</th>
              </tr>
            </thead>
            <tbody>
              {acts.map((a) => (
                <tr key={a.name} className="border-t border-line">
                  <td className="pr-3">{a.name}</td>
                  <td className="pr-3">{a.add.join(", ")}</td>
                  <td className={`pr-3 ${helpfulNames.has(a.name) ? "" : "text-muted"}`}>{helpfulNames.has(a.name) ? t("yes", "是") : t("no", "否")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-sm" data-ehc-step>
        {ep.to !== null
          ? t(
              `The breadth-first search expanded ${ep.expanded} state${ep.expanded === 1 ? "" : "s"} and found h_FF = ${ep.to} after ${ep.path.length} action${ep.path.length === 1 ? "" : "s"}: ${ep.path.join(", ")}. Hill-climbing commits to them${ep.path.length > 1 ? "; this was a plateau" : ""}.`,
              `广度优先搜索扩展了 ${ep.expanded} 个状态，在 ${ep.path.length} 个动作之后找到 h_FF = ${ep.to}：${ep.path.join("、")}。爬山承诺走这些动作${ep.path.length > 1 ? "；这是一个平台" : ""}。`,
            )
          : ep.missed
            ? t(
                `Stuck: after ${ep.expanded} state${ep.expanded === 1 ? "" : "s"}, no state with h_FF below ${ep.from} is reachable through helpful actions. With every action allowed, ${ep.missed.path.join(", ")} reaches h_FF = ${ep.missed.to}; its step ${ep.missed.action} was not helpful where it was taken, so pruning cut it.`,
                `卡住：扩展 ${ep.expanded} 个状态后，只通过有益动作到达不了任何 h_FF 低于 ${ep.from} 的状态。允许全部动作时，${ep.missed.path.join("、")} 能到达 h_FF = ${ep.missed.to}；其中的 ${ep.missed.action} 在它被执行的状态里不是有益动作，所以被剪掉了。`,
              )
            : t(
                `Stuck: after ${ep.expanded} state${ep.expanded === 1 ? "" : "s"}, no state with h_FF below ${ep.from} is reachable at all. This state is a dead end that h_FF did not detect: the relaxation does not see that the fuel or charge left has run out.`,
                `卡住：扩展 ${ep.expanded} 个状态后，根本到达不了任何 h_FF 低于 ${ep.from} 的状态。这个状态是 h_FF 没有发现的死路：松弛看不到剩下的燃料或电量已经用完。`,
              )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {r.stuck
          ? t(
              `Hill-climbing expanded ${r.expanded} state${r.expanded === 1 ? "" : "s"} and got stuck; greedy best-first search from the start then expanded ${r.fallbackExpanded} more and found a plan of ${r.plan?.length ?? "no"} actions.`,
              `爬山扩展了 ${r.expanded} 个状态后卡住；接着从起点出发的贪婪最佳优先搜索又扩展了 ${r.fallbackExpanded} 个，找到 ${r.plan?.length ?? "无"} 个动作的规划。`,
            )
          : t(`Hill-climbing reached the goal after expanding ${r.expanded} states, with a plan of ${r.plan!.length} actions.`, `爬山在扩展 ${r.expanded} 个状态后到达目标，规划有 ${r.plan!.length} 个动作。`)}
      </p>
    </div>
  );
}

const sum = (keys: EhcCase[], m: EhcMethod, f: "expanded" | "length") => keys.reduce((s, k) => s + EHC_RECORDED.find((r) => r.key === k)!.cells[m][f], 0);

export function EhcTable() {
  const { t } = useT();
  const methods: { m: EhcMethod; name: string; stuck: boolean }[] = [
    { m: "ehc-helpful", name: t("hill-climbing, helpful only", "爬山，只用有益动作"), stuck: true },
    { m: "ehc-all", name: t("hill-climbing, all actions", "爬山，全部动作"), stuck: true },
    { m: "gbfs", name: t("greedy best-first, h_FF", "贪婪最佳优先，h_FF"), stuck: false },
    { m: "astar", name: t("A*, h_max (optimal)", "A*，h_max（最优）"), stuck: false },
  ];
  const random: EhcCase[] = ["blocks6", "gripper5", "road6"];
  const traps: EhcCase[] = ["fuel3", "fuel4", "fuel4b", "drone"];
  const row = (k: EhcCase) => EHC_RECORDED.find((r) => r.key === k)!;
  const lower = random.filter((k) => row(k).cells["ehc-helpful"].expanded < row(k).cells["ehc-all"].expanded);
  const higher = random.filter((k) => row(k).cells["ehc-helpful"].expanded > row(k).cells["ehc-all"].expanded);
  const stuckH = traps.filter((k) => row(k).cells["ehc-helpful"].stuck > 0).length;
  const stuckA = traps.filter((k) => row(k).cells["ehc-all"].stuck > 0).length;
  const gbfsTraps = sum(traps, "gbfs", "expanded");
  const helpTraps = sum(traps, "ehc-helpful", "expanded");
  const name = (k: EhcCase) => ehcCaseName(k, t);
  const short = (k: EhcCase) => (k === "blocks6" ? t("random blocks", "随机积木") : k === "gripper5" ? t("the random two-handed robot", "随机双手机器人") : t("random roads", "随机道路"));
  const pair = (k: EhcCase) => `${row(k).cells["ehc-helpful"].expanded} / ${row(k).cells["ehc-all"].expanded}`;
  return (
    <div className="space-y-2" data-ehc-table>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t("enforced hill-climbing compared with greedy best-first and A*", "强制爬山与贪婪最佳优先和 A* 的比较")}>
        <table className="min-w-max font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">{t("problem", "问题")}</th>
              {methods.map((x) => (
                <th key={x.m} colSpan={x.stuck ? 3 : 2} className="border-l border-line px-2 font-normal">
                  {x.name}
                </th>
              ))}
            </tr>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal" />
              {methods.map((x) => [
                <th key={`${x.m}e`} className="border-l border-line px-2 font-normal">{t("expanded", "扩展")}</th>,
                <th key={`${x.m}l`} className="px-2 font-normal">{t("length", "长度")}</th>,
                ...(x.stuck ? [<th key={`${x.m}s`} className="px-2 font-normal">{t("stuck", "卡住")}</th>] : []),
              ])}
            </tr>
          </thead>
          <tbody>
            {EHC_RECORDED.map((r) => (
              <tr key={r.key} className="border-t border-line">
                <td className="min-w-36 pr-3">{name(r.key)}</td>
                {methods.map((x) => [
                  <td key={`${x.m}e`} className="border-l border-line px-2 text-right">{r.cells[x.m].expanded}</td>,
                  <td key={`${x.m}l`} className={`px-2 text-right ${r.cells[x.m].length > r.cells.astar.length ? "text-warn" : ""}`}>{r.cells[x.m].solved === r.problems ? r.cells[x.m].length : "—"}</td>,
                  ...(x.stuck ? [<td key={`${x.m}s`} className={`px-2 text-right ${r.cells[x.m].stuck ? "text-err" : "text-muted"}`}>{r.cells[x.m].stuck}</td>] : []),
                ])}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "States expanded and plan length, summed over the instances of a row (10 seeded random instances for the random rows); stuck: problems on which hill-climbing found no better state and fell back to greedy best-first search, whose expansions are included. Amber: a longer plan than A*'s optimal one. Hill-climbing also computes h_FF for every successor it generates, so states expanded understates its work as much as it does greedy search's.",
          "扩展的状态数和规划长度，对一行中的所有实例求和（随机行是 10 个带种子的随机实例）；卡住：爬山找不到更好状态而回退到贪婪最佳优先搜索的问题数，回退的扩展已计入。琥珀色：规划比 A* 的最优规划长。爬山也为它生成的每个后继计算 h_FF，所以扩展状态数对它和对贪婪搜索一样低估了工作量。",
        )}
      </p>
      <p className="text-sm">
        {t(
          `On the random problems, helpful-action pruning cut the states expanded on ${lower.map(short).join(" and ")} (${lower.map(pair).join(", ")}, pruned against unpruned) but not on ${higher.map(short).join(", ") || "any"} (${higher.map(pair).join(", ")}): pruning makes each breadth-first search narrower, but the climb can take a different route. Every method without an optimality guarantee expands far fewer states than A* with h_max and returns somewhat longer plans. On the four problems built around a resource that the relaxation never spends, pruned hill-climbing got stuck on ${stuckH} and unpruned on ${stuckA}; once it falls back, its total (${helpTraps} states for the pruned version) exceeds what greedy best-first search needs alone (${gbfsTraps}). Hill-climbing is fast when h_FF points the right way and pays twice when it does not: these four problems were built to show the failure, so the table says nothing about how often it happens in practice.`,
          `在随机问题上，有益动作剪枝在${lower.map(short).join("和")}上减少了扩展的状态（${lower.map(pair).join("，")}，剪枝对不剪枝），但在${higher.map(short).join("、") || "任何问题"}上没有（${higher.map(pair).join("，")}）：剪枝让每次广度优先搜索更窄，但爬升可能走不同的路线。所有不保证最优的方法扩展的状态都远少于用 h_max 的 A*，返回的规划稍长。在四个围绕松弛从不消耗的资源构造的问题上，剪枝的爬山卡住 ${stuckH} 次，不剪枝的卡住 ${stuckA} 次；一旦回退，它的总数（剪枝版本 ${helpTraps} 个状态）超过贪婪最佳优先搜索单独所需的（${gbfsTraps} 个）。当 h_FF 指对方向时爬山很快，指错时要付两次代价：这四个问题是为了展示失败而构造的，所以表格并不说明这种情况在实践中有多常见。`,
        )}
      </p>
    </div>
  );
}
