"use client";
import { useEffect, useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import { usePlayer } from "@/hooks/usePlayer";
import { applicable, apply, relaxedPlanningGraph, type PlanStrategy, blocksState, blocksWorld, keyAndDoor, packageDelivery, plan, robotNavigation, satisfiesGoal, simulatePlan, sussmanAnomaly, type PlanningProblem, type StripsAction } from "@/lib/algorithms/planning";
import { SimControls, buttonClass, btnActive, selectClass } from "@/components/simulation/Controls";
import { Metric, Panel, Explanation } from "@/components/simulation/StatePanel";
import { Pseudocode } from "@/components/simulation/Pseudocode";
import { takeReopen } from "@/store/notebook";
import { LiftedPopPanel } from "./LiftedPopPanel";
import { LiftedGraphPlanPanel } from "./LiftedGraphPlanPanel";
import { readPresetParam } from "@/lib/learning/presetParam";
import { minHittingSet, relaxedLandmarks } from "@/lib/algorithms/landmarks";
import { PopPanel } from "./PopPanel";
import { GraphPlanPanel } from "./GraphPlanPanel";

type PresetId = "blocks" | "sussman" | "robot" | "keydoor" | "delivery";
const PRESET_NAMES: Record<PresetId, { en: string; zh: string }> = {
  blocks: { en: "Blocks World (editable)", zh: "积木世界 Blocks World（可编辑）" },
  sussman: { en: "Sussman anomaly", zh: "Sussman 异常 (Sussman anomaly)" },
  robot: { en: "Robot Navigation", zh: "机器人导航 (Robot Navigation)" },
  keydoor: { en: "Key and Door (dead end)", zh: "钥匙与门 Key and Door（死路）" },
  delivery: { en: "Package Delivery", zh: "包裹配送 (Package Delivery)" },
};

const BLOCK_NAMES = ["A", "B", "C", "D"];
type Stacks = Record<string, string>; // block -> what it sits on

export const REGRESSION_PSEUDOCODE = [
  "function REGRESSION-PLAN(init, goal, actions):",
  "  frontier ← queue[(goal, [])]; seen ← {goal}",
  "  while frontier not empty:",
  "    (G, π) ← pop(frontier)              # G = atoms still to achieve",
  "    if G ⊆ init: return π",
  "    for a with add(a) ∩ G ≠ ∅ and del(a) ∩ G = ∅:",
  "      G' ← (G − add(a)) ∪ pre(a)",
  "      if G' ∉ seen: seen.add(G'); push(frontier, (G', [a] + π))",
  "  return failure",
];

export const PLAN_PSEUDOCODE = [
  "function FORWARD-PLAN(init, goal, actions):",
  "  frontier ← queue[(init, [])]; seen ← {init}",
  "  while frontier not empty:",
  "    (s, π) ← pop(frontier)          # BFS: FIFO · greedy: fewest unmet goals · A*: lowest |π| + h_max(s)",
  "    if goal ⊆ s: return π",
  "    for a in actions with pre(a) ⊆ s:",
  "      s' ← (s − del(a)) ∪ add(a)",
  "      if s' ∉ seen: seen.add(s'); push(frontier, (s', π + [a]))",
  "  return failure",
];

/** Validate a stack description: each block supports at most one block and there are no cycles. */
export function validStacks(on: Stacks): boolean {
  const blocks = Object.keys(on);
  const used = new Map<string, number>();
  for (const b of blocks) {
    if (on[b] === b) return false;
    if (on[b] !== "Table") used.set(on[b], (used.get(on[b]) ?? 0) + 1);
  }
  if ([...used.values()].some((v) => v > 1)) return false;
  for (const b of blocks) {
    let x = b,
      steps = 0;
    while (x !== "Table") {
      x = on[x];
      if (x === undefined || ++steps > blocks.length) return false;
    }
  }
  return true;
}

function stacksFromState(state: string[], blocks: string[]): string[][] {
  const on: Record<string, string> = {};
  for (const f of state) {
    const m = /^On\((\w+),(\w+)\)$/.exec(f);
    if (m) on[m[1]] = m[2];
  }
  const towers: string[][] = [];
  for (const b of blocks)
    if (on[b] === "Table") {
      const tower = [b];
      let top = b;
      for (;;) {
        const above = blocks.find((x) => on[x] === top);
        if (!above) break;
        tower.push(above);
        top = above;
      }
      towers.push(tower);
    }
  return towers;
}

function BlocksView({ state, blocks, highlight }: { state: string[]; blocks: string[]; highlight?: string }) {
  const towers = stacksFromState(state, blocks);
  const bw = 34,
    gap = 14,
    H = 30 * blocks.length + 16;
  const W = Math.max(towers.length, 1) * (bw + gap) + gap;
  return (
    <svg viewBox={`0 0 ${Math.max(W, 120)} ${H}`} className="h-36 w-full max-w-[260px]" role="img" aria-label="Blocks world state">
      <line x1={0} x2={Math.max(W, 120)} y1={H - 6} y2={H - 6} stroke="var(--muted)" strokeWidth={1} />
      {towers.map((tw, i) =>
        tw.map((b, j) => {
          const x = gap + i * (bw + gap),
            y = H - 6 - (j + 1) * 30;
          const hot = b === highlight;
          return (
            <g key={b}>
              <rect x={x} y={y + 1} width={bw} height={28} fill={hot ? "var(--current)" : "var(--surface)"} fillOpacity={hot ? 0.25 : 1} stroke={hot ? "var(--current)" : "var(--accent)"} strokeWidth={1} />
              <text x={x + bw / 2} y={y + 20} textAnchor="middle" className="fill-fg font-mono text-[13px]">
                {b}
              </text>
            </g>
          );
        }),
      )}
    </svg>
  );
}

function StackEditor({ label, blocks, on, setOn }: { label: string; blocks: string[]; on: Stacks; setOn: (s: Stacks) => void }) {
  const { t } = useT();
  const ok = validStacks(on);
  return (
    <div>
      <div className="mb-1 font-mono text-[11px] text-muted">{label}</div>
      <div className="flex flex-wrap gap-2">
        {blocks.map((b) => (
          <label key={b} className="flex items-center gap-1 font-mono text-xs">
            On({b},
            <select className={selectClass} value={on[b]} onChange={(e) => setOn({ ...on, [b]: e.target.value })} aria-label={`${label} ${b}`}>
              {["Table", ...blocks.filter((x) => x !== b)].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            )
          </label>
        ))}
      </div>
      {!ok && <div className="mt-1 font-mono text-[11px] text-err">{t("Invalid: a block can hold at most one block, and stacks cannot form a cycle.", "无效：每个积木上最多放一个积木，且不能形成环。")}</div>}
    </div>
  );
}

interface Cfg {
  preset: PresetId;
  nBlocks: number;
  init: Stacks;
  goal: Stacks;
  strategy: PlanStrategy;
}

const defaultInit: Stacks = { A: "Table", B: "Table", C: "A", D: "Table" };
const defaultGoal: Stacks = { A: "B", B: "C", C: "Table", D: "A" };

function sub(on: Stacks, blocks: string[]): Stacks {
  const r: Stacks = {};
  for (const b of blocks) r[b] = blocks.includes(on[b]) || on[b] === "Table" ? on[b] : "Table";
  return r;
}

export function PlanningLab() {
  const { t, tb } = useT();
  const lab = useLab("planning");
  const [preset, setPreset] = useState<PresetId>("blocks");
  const [nBlocks, setNBlocks] = useState(3);
  const [initOn, setInitOn] = useState<Stacks>(defaultInit);
  const [goalOn, setGoalOn] = useState<Stacks>(defaultGoal);
  const [strategy, setStrategy] = useState<PlanStrategy>("bfs");

  useEffect(() => {
    const re = takeReopen<Cfg>("planning");
    if (re) {
      setPreset(re.preset);
      setNBlocks(re.nBlocks);
      setInitOn(re.init);
      setGoalOn(re.goal);
      setStrategy(re.strategy);
    } else {
      const id = readPresetParam(Object.keys(PRESET_NAMES));
      if (id) setPreset(id as PresetId);
    }
  }, []);

  const blocks = BLOCK_NAMES.slice(0, nBlocks);
  const isBlocks = preset === "blocks" || preset === "sussman";
  const iOn = sub(initOn, blocks),
    gOn = sub(goalOn, blocks);
  const valid = preset !== "blocks" || (validStacks(iOn) && validStacks(gOn));

  const iKey = JSON.stringify(iOn),
    gKey = JSON.stringify(gOn);
  const problem: PlanningProblem | null = useMemo(() => {
    const blocks = BLOCK_NAMES.slice(0, nBlocks);
    const iOn = JSON.parse(iKey) as Stacks,
      gOn = JSON.parse(gKey) as Stacks;
    if (!valid) return null;
    switch (preset) {
      case "blocks":
        return blocksWorld(blocks, blocksState(iOn), blocks.map((b) => `On(${b},${gOn[b]})`));
      case "sussman":
        return sussmanAnomaly();
      case "robot":
        return robotNavigation();
      case "keydoor":
        return keyAndDoor();
      case "delivery":
        return packageDelivery();
    }
  }, [preset, valid, iKey, gKey, nBlocks]);
  const blocksUsed = preset === "sussman" ? ["A", "B", "C"] : blocks;

  const res = useMemo(() => (problem ? plan(problem, strategy) : null), [problem, strategy]);
  const other = useMemo(() => (problem ? plan(problem, strategy === "bfs" ? "greedy" : "bfs") : null), [problem, strategy]);
  const hmaxRun = useMemo(() => (problem && strategy === "astar-hlevel" ? plan(problem, "astar-hmax") : null), [problem, strategy]);
  const isReg = strategy === "regression";
  const states = useMemo(() => (problem && res?.plan ? simulatePlan(problem.init, res.plan) : problem ? [[...problem.init].sort()] : []), [problem, res]);
  const player = usePlayer(states.length, { initialSpeed: 2, resetKey: `${preset}|${strategy}|${JSON.stringify(problem?.init)}|${JSON.stringify(problem?.goal)}` });
  const searchPlayer = usePlayer(res?.expansionOrder.length ?? 0, { initialSpeed: 8, resetKey: `${preset}|${strategy}|${JSON.stringify(problem?.goal)}|${JSON.stringify(problem?.init)}` });

  const step = player.index;
  const cur = states[step] ?? [];
  const prev = step > 0 ? states[step - 1] : null;
  const action: StripsAction | undefined = step > 0 ? res?.plan?.[step - 1] : undefined;
  const nextAction: StripsAction | undefined = res?.plan?.[step];
  const movedBlock = action ? /Move\((\w+)/.exec(action.name)?.[1] : undefined;

  const cfg: Cfg = { preset, nBlocks, init: initOn, goal: goalOn, strategy };
  const summary = res
    ? `${tb(PRESET_NAMES[preset])} · ${strategy.toUpperCase()} · ${res.plan ? `${t("plan length", "规划长度")} ${res.plan.length}` : t("no plan", "无规划")} · ${t("expanded", "扩展")} ${res.expanded}`
    : "";

  const searchIdx = searchPlayer.index;
  const sNode = res?.expansionOrder[searchIdx];
  const searchLine = !res || !sNode ? 0 : searchIdx === res.expansionOrder.length - 1 && res.plan ? 4 : 5;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select className={selectClass} value={preset} onChange={(e) => setPreset(e.target.value as PresetId)} aria-label={t("Planning domain", "规划领域")}>
          {(Object.keys(PRESET_NAMES) as PresetId[]).map((k) => (
            <option key={k} value={k}>
              {tb(PRESET_NAMES[k])}
            </option>
          ))}
        </select>
        {(["bfs", "greedy", "regression", "astar-hmax", "astar-hlevel"] as const).map((s) => (
          <button key={s} className={strategy === s ? btnActive : buttonClass} onClick={() => setStrategy(s)}>
            {s === "bfs" ? t("Forward BFS (shortest plan)", "前向 BFS（最短规划）") : s === "greedy" ? t("Forward greedy goal-count", "前向贪心 (goal-count)") : s === "regression" ? t("Regression (backward BFS)", "回归规划（后向 BFS）") : s === "astar-hmax" ? t("Forward A* with h_max", "前向 A*（h_max 启发式）") : t("Forward A* with the GraphPlan level", "前向 A*（GraphPlan 层启发式）")}
          </button>
        ))}
      </div>

      {preset === "blocks" && (
        <Panel title={t("Define initial and goal state", "定义初始状态与目标状态")}>
          <div className="mb-2 flex items-center gap-2 font-mono text-xs">
            {t("blocks", "积木数")}
            {[2, 3, 4].map((n) => (
              <button key={n} className={nBlocks === n ? btnActive : buttonClass} onClick={() => setNBlocks(n)}>
                {n}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <StackEditor label={t("Initial state", "初始状态")} blocks={blocks} on={iOn} setOn={(s) => setInitOn({ ...initOn, ...s })} />
            <StackEditor label={t("Goal state", "目标状态")} blocks={blocks} on={gOn} setOn={(s) => setGoalOn({ ...goalOn, ...s })} />
          </div>
          <p className="mt-2 text-xs text-muted">{t("Clear(x) facts are derived automatically: a block is clear when nothing is on it. Each Move(b, x, y) action is a ground STRIPS operator.", "Clear(x) 事实自动推导：没有东西压在上面的积木为 clear。每个 Move(b, x, y) 都是一个具体的 STRIPS 算子。")}</p>
        </Panel>
      )}

      {problem && res && (
        <>
          <div className="flex flex-wrap gap-2">
            <Metric label={t("plan length", "规划长度")} value={res.plan ? res.plan.length : "—"} tone={res.plan ? "accent" : "err"} />
            <Metric label={t("states expanded", "扩展状态")} value={res.expanded} />
            <Metric label={t("states generated", "生成状态")} value={res.generated} />
            <Metric label={t("max frontier", "最大前沿")} value={res.maxFrontier} />
            <Metric label={t("ground actions", "具体动作数")} value={problem.actions.length} />
          </div>
          {other && (
            <p className="font-mono text-xs text-muted">
              {t("Same problem with", "同一问题用")} {strategy === "bfs" ? t("greedy", "贪心") : "BFS"}: {other.plan ? `${t("plan length", "规划长度")} ${other.plan.length}` : t("no plan", "无规划")}, {t("expanded", "扩展")} {other.expanded}.{" "}
              {other.plan && res.plan && other.plan.length !== res.plan.length && t("The plans differ in length: greedy is not guaranteed to find the shortest plan.", "两者规划长度不同：贪心不能保证找到最短规划。")}
              {strategy === "astar-hmax" && other.plan && res.plan && ` ${t(`A* with the planning-graph heuristic h_max found a plan of the same length after expanding ${res.expanded} states; BFS expanded ${other.expanded}.`, `使用规划图启发式 h_max 的 A* 扩展 ${res.expanded} 个状态后找到同样长度的规划；BFS 扩展了 ${other.expanded} 个。`)}`}
              {strategy === "astar-hlevel" && other.plan && res.plan && hmaxRun && ` ${t(`A* with the GraphPlan level heuristic expanded ${res.expanded} states, against ${hmaxRun.expanded} with h_max and ${other.expanded} for BFS; all three plans have the same length. Each GraphPlan-level evaluation builds a planning graph with mutexes, so fewer expansions do not automatically mean less computation.`, `使用 GraphPlan 层启发式的 A* 扩展了 ${res.expanded} 个状态，h_max 为 ${hmaxRun.expanded} 个，BFS 为 ${other.expanded} 个；三者规划长度相同。每次计算 GraphPlan 层都要构建带互斥的规划图，所以扩展更少并不自动意味着计算更少。`)}`}
              {isReg && other.plan && res.plan && ` ${t(`Regression and forward BFS both find shortest plans, but regression expanded ${res.expanded} subgoals versus ${other.expanded} states.`, `回归规划与前向 BFS 都能找到最短规划，但回归扩展了 ${res.expanded} 个子目标，而前向扩展了 ${other.expanded} 个状态。`)}`}
            </p>
          )}

          <h3 className="font-mono text-xs uppercase tracking-widest text-muted">{t("Plan execution · one action at a time", "规划执行 · 每次一个动作")}</h3>
          <SimControls player={player} onSave={() => lab.save(`Planning · ${tb(PRESET_NAMES[preset])}`, cfg, summary, res.plan?.map((a, i) => ({ step: i + 1, action: a.name })))} onExport={() => lab.exportJSON("plan", { problem: { init: problem.init, goal: problem.goal }, strategy, plan: res.plan?.map((a) => a.name) ?? null, stats: { expanded: res.expanded, generated: res.generated, maxFrontier: res.maxFrontier } })} />
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Panel title={t(`World state s${step}`, `世界状态 s${step}`)}>
              {isBlocks && <BlocksView state={cur} blocks={blocksUsed} highlight={movedBlock} />}
              <ul className="mt-2 flex list-none flex-wrap gap-1.5 pl-0 font-mono text-[12px]">
                {cur.map((f) => {
                  const added = prev && !prev.includes(f);
                  return (
                    <li key={f} className={`border px-1.5 py-0.5 ${added ? "border-solution text-solution" : "border-line"}`}>
                      {f}
                    </li>
                  );
                })}
                {prev
                  ?.filter((f) => !cur.includes(f))
                  .map((f) => (
                    <li key={`del-${f}`} className="border border-err/50 px-1.5 py-0.5 text-err line-through">
                      {f}
                    </li>
                  ))}
              </ul>
              <div className="mt-3 font-mono text-[11px] text-muted">{t("Goal conditions", "目标条件")}</div>
              <ul className="mt-1 flex list-none flex-wrap gap-1.5 pl-0 font-mono text-[12px]">
                {problem.goal.map((g) => (
                  <li key={g} className={cur.includes(g) ? "text-solution" : "text-muted"}>
                    {cur.includes(g) ? "✓" : "○"} {g}
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title={t("Action schema", "动作描述")}>
              {action ? (
                <ActionCard a={action} label={t(`Applied at step ${step}`, `第 ${step} 步执行`)} />
              ) : (
                <p className="text-xs text-muted">{t("Initial state. Step forward to apply the first action.", "初始状态。前进一步以执行第一个动作。")}</p>
              )}
              {nextAction && <ActionCard a={nextAction} label={t("Next action", "下一个动作")} faded />}
              {res.plan && (
                <ol className="mt-3 list-none space-y-0.5 pl-0 font-mono text-[12px]">
                  {res.plan.map((a, i) => (
                    <li key={i} className={i === step - 1 ? "text-current" : i < step - 1 ? "text-explored" : "text-muted"}>
                      {i + 1}. {a.name}
                    </li>
                  ))}
                </ol>
              )}
              {!res.plan && <p className="font-mono text-xs text-err">{res.truncated ? t("Search budget exhausted.", "搜索预算耗尽。") : t("Goal unreachable: every reachable state was explored.", "目标不可达：所有可达状态都已探索。")}</p>}
              {step === states.length - 1 && res.plan && satisfiesGoal(new Set(cur), problem.goal) && <p className="mt-2 font-mono text-xs text-solution">{t("Goal ⊆ state: plan complete.", "目标 ⊆ 状态：规划完成。")}</p>}
            </Panel>
          </div>

          <RelaxedGraphPanel problem={problem} state={cur} step={step} />

          <h3 className="font-mono text-xs uppercase tracking-widest text-muted">{isReg ? t("Algorithm explorer · regression over subgoals", "算法浏览器 · 子目标上的回归搜索") : t("Algorithm explorer · forward state-space search", "算法浏览器 · 前向状态空间搜索")}</h3>
          <SimControls player={searchPlayer} />
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Pseudocode lines={isReg ? REGRESSION_PSEUDOCODE : PLAN_PSEUDOCODE} active={searchLine} title={isReg ? "REGRESSION-PLAN · BFS" : strategy === "bfs" ? "FORWARD-PLAN · BFS" : strategy === "greedy" ? "FORWARD-PLAN · greedy" : strategy === "astar-hmax" ? "FORWARD-PLAN · A* (f = |π| + h_max)" : "FORWARD-PLAN · A* (f = |π| + mutex level)"} />
            <Panel title={t(`Expansion #${searchIdx + 1} of ${res.expansionOrder.length}`, `第 ${searchIdx + 1} / ${res.expansionOrder.length} 次扩展`)}>
              {sNode && (
                <>
                  <div className="font-mono text-xs text-muted">
                    {t("depth", "深度")} = {sNode.depth} · {isReg ? t("first action", "第一个动作") : t("reached via", "经由")} {sNode.via ?? "—"} · {isReg ? t(`subgoal atoms not true initially = ${sNode.state.filter((x) => !problem.init.includes(x)).length}`, `初始不成立的子目标原子 = ${sNode.state.filter((x) => !problem.init.includes(x)).length}`) : `${t("unmet goals", "未满足目标")} = ${problem.goal.filter((g) => !sNode.state.includes(g)).length}`}
                  </div>
                  {isBlocks && !isReg && <BlocksView state={sNode.state} blocks={blocksUsed} />}
                  <div className="mt-1 font-mono text-[11px] leading-relaxed">
                    {isReg && <span className="text-muted">{t("subgoal: ", "子目标：")}</span>}
                    {sNode.state.join(" ∧ ")}
                  </div>
                  <Explanation
                    text={
                      isReg
                        ? searchLine === 4
                          ? t("Every atom of this subgoal is true in the initial state, so the actions collected on the way back from the goal form the plan.", "这个子目标的每个原子在初始状态中都成立，因此从目标回溯时收集到的动作构成规划。")
                          : t("Pop this subgoal. For every action that achieves at least one of its atoms and deletes none, regress: remove what the action adds, then add its preconditions. Subgoals may describe impossible states (e.g. one block on two others), which wastes effort in Blocks World.", "弹出这个子目标。对每个至少达成其中一个原子且不删除任何原子的动作进行回归：去掉动作添加的原子，再加入其前提条件。子目标可能描述不可能的状态（例如一个积木同时在两个积木上），这在积木世界中会浪费计算。")
                        : searchLine === 4
                        ? t("This state satisfies every goal condition, so the path that reached it is returned as the plan.", "该状态满足所有目标条件，因此到达它的路径作为规划返回。")
                        : t(
                            `Pop this state, test the goal (fails), then generate successors from every action whose preconditions hold. ${strategy === "bfs" ? "BFS pops states in order of depth, so the first goal state found has the fewest actions." : strategy === "greedy" ? "Greedy pops the state with the fewest unmet goals; it may commit to a misleading direction." : strategy === "astar-hmax" ? "A* pops the state with the lowest plan length so far plus h_max; because h_max never overestimates, the first goal state popped has a shortest plan." : "A* pops the state with the lowest plan length so far plus the GraphPlan level (the first layer where all goals are present and pairwise non-mutex); it never overestimates and is never below h_max, so plans stay shortest."}`,
                            `弹出此状态，检验目标（未满足），然后对所有前提条件成立的动作生成后继。${strategy === "bfs" ? "BFS 按深度顺序弹出状态，所以最先找到的目标状态动作最少。" : strategy === "greedy" ? "贪心弹出未满足目标最少的状态；它可能朝误导方向前进。" : strategy === "astar-hmax" ? "A* 弹出“当前规划长度 + h_max”最小的状态；由于 h_max 从不高估，最先弹出的目标状态对应最短规划。" : "A* 弹出“当前规划长度 + GraphPlan 层（所有目标出现且两两不互斥的第一层）”最小的状态；它从不高估且不低于 h_max，因此规划仍是最短的。"}`,
                          )
                    }
                  />
                </>
              )}
            </Panel>
          </div>
        </>
      )}

      {problem && <GraphPlanPanel key={`${problem.name}|${problem.init.join()}|${problem.goal.join()}`} problem={problem} />}

      {problem && <PopPanel problem={problem} />}
      <LiftedPopPanel />
      <LiftedGraphPlanPanel />

      {problem && <ManualPlanner problem={problem} blocks={isBlocks ? blocksUsed : null} />}
    </div>
  );
}

function ActionCard({ a, label, faded }: { a: StripsAction; label: string; faded?: boolean }) {
  const { t } = useT();
  return (
    <div className={`mb-2 border border-line p-2 font-mono text-[12px] ${faded ? "border-dashed bg-transparent" : ""}`}>
      <div className="text-[10px] uppercase tracking-wider text-muted">{label}</div>
      <div className="text-accent">{a.name}</div>
      <div>
        <span className="text-muted">{t("pre", "前提")}:</span> {a.pre.join(", ") || "∅"}
      </div>
      <div>
        <span className="text-muted">{t("add", "添加")}:</span> <span className="text-solution">{a.add.join(", ") || "∅"}</span>
      </div>
      <div>
        <span className="text-muted">{t("del", "删除")}:</span> <span className="text-err">{a.del.join(", ") || "∅"}</span>
      </div>
    </div>
  );
}

/** Let the user choose actions by hand; after every action, BFS computes the optimal remaining plan length. */
function ManualPlanner({ problem, blocks }: { problem: PlanningProblem; blocks: string[] | null }) {
  const { t } = useT();
  const [history, setHistory] = useState<StripsAction[]>([]);
  useEffect(() => setHistory([]), [problem]);
  const state = useMemo(() => {
    let s = new Set(problem.init);
    for (const a of history) s = apply(s, a);
    return s;
  }, [problem, history]);
  const remaining = (s: Set<string>) => plan({ ...problem, init: [...s] }, "bfs").plan?.length ?? null;
  const optimal = useMemo(() => remaining(new Set(problem.init)), [problem]); // eslint-disable-line react-hooks/exhaustive-deps
  const rem = useMemo(() => remaining(state), [state]); // eslint-disable-line react-hooks/exhaustive-deps
  const options = problem.actions.filter((a) => applicable(state, a));
  const done = satisfiesGoal(state, problem.goal);
  const total = rem === null ? null : history.length + rem;
  return (
    <Panel title={t("Try it yourself · choose actions by hand", "亲自尝试 · 手动选择动作")}>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          {blocks && <BlocksView state={[...state].sort()} blocks={blocks} />}
          <div className="font-mono text-[11px] leading-relaxed">{[...state].sort().join(" ∧ ")}</div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Metric label={t("actions taken", "已执行动作")} value={history.length} />
            <Metric label={t("optimal remaining", "最优剩余步数")} value={rem === null ? t("dead end", "死路") : rem} tone={rem === null ? "err" : "accent"} />
            <Metric label={t("best total now", "当前最优总长")} value={total ?? "∞"} tone={total !== null && optimal !== null && total > optimal ? "warn" : undefined} />
            <Metric label={t("optimal from start", "起点最优")} value={optimal ?? "—"} />
          </div>
          {done && <p className="mt-2 font-mono text-xs text-solution">{t("Goal reached.", "已达成目标。")}</p>}
          {rem === null && <p className="mt-2 font-mono text-xs text-err">{t("No sequence of actions can reach the goal from here. The last action was irreversible.", "从这里没有任何动作序列能到达目标。上一个动作不可逆。")}</p>}
          {total !== null && optimal !== null && total > optimal && rem !== null && <p className="mt-2 font-mono text-xs text-warn">{t(`Your choices so far have made the best possible plan ${total - optimal} action(s) longer than optimal.`, `你目前的选择使最佳可能规划比最优长了 ${total - optimal} 步。`)}</p>}
          <div className="mt-2 flex gap-2">
            <button className={buttonClass} onClick={() => setHistory(history.slice(0, -1))} disabled={!history.length}>
              ◀ {t("Undo", "撤销")}
            </button>
            <button className={buttonClass} onClick={() => setHistory([])} disabled={!history.length}>
              ↺ {t("Reset", "重置")}
            </button>
          </div>
        </div>
        <div>
          <div className="mb-1 font-mono text-[11px] text-muted">{t(`Applicable actions (${options.length})`, `可执行动作（${options.length}）`)}</div>
          <div className="flex max-h-56 flex-wrap gap-1 overflow-auto">
            {options.map((a) => (
              <button key={a.name} className={buttonClass} onClick={() => setHistory([...history, a])} title={`pre: ${a.pre.join(", ")}\nadd: ${a.add.join(", ")}\ndel: ${a.del.join(", ")}`}>
                {a.name}
              </button>
            ))}
            {!options.length && <span className="font-mono text-xs text-muted">{t("none", "无")}</span>}
          </div>
          {history.length > 0 && <div className="mt-2 font-mono text-[11px] text-muted">{history.map((a) => a.name).join(" → ")}</div>}
        </div>
      </div>
    </Panel>
  );
}

/** Relaxed planning graph (delete lists ignored) from the state currently shown in plan execution. */
function RelaxedGraphPanel({ problem, state, step }: { problem: PlanningProblem; state: string[]; step: number }) {
  const { t } = useT();
  const g = useMemo(() => relaxedPlanningGraph(problem, state), [problem, state]);
  const lm = useMemo(() => {
    const info = relaxedLandmarks(problem, state);
    const hs = minHittingSet(info.landmarks.map((l) => info.achievers[l]));
    return { info, hs, set: new Set(info.landmarks) };
  }, [problem, state]);
  const goals = new Set(problem.goal);
  const [showActions, setShowActions] = useState(false);
  return (
    <Panel title={t(`Relaxed planning graph from s${step} · delete lists ignored`, `从 s${step} 出发的松弛规划图 · 忽略删除表`)}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Metric label="h_max" value={Number.isFinite(g.hMax) ? g.hMax : "∞"} tone="accent" />
        <Metric label="h_add" value={Number.isFinite(g.hAdd) ? g.hAdd : "∞"} />
        <Metric label={t("fact layers", "事实层数")} value={g.levels.length} />
        {!lm.info.unreachable && (
          <>
            <Metric label={t("landmarks ◆ (h_LM)", "地标 ◆（h_LM）")} value={lm.info.landmarks.length} />
            <Metric label={t("hitting set (h_LM-HS)", "命中集（h_LM-HS）")} value={lm.hs.size ?? "—"} tone="accent" />
          </>
        )}
        <button className={buttonClass} onClick={() => setShowActions((x) => !x)}>
          {showActions ? t("Hide actions", "隐藏动作") : t("Show actions per layer", "显示每层动作")}
        </button>
      </div>
      <ol className="list-none space-y-1.5 pl-0 font-mono text-[12px]">
        {g.levels.map((l, k) => (
          <li key={k} className="border-l-2 border-line pl-2">
            <span className="text-muted">F{k}</span>{" "}
            {k === 0 ? (
              <span className="text-muted">{t(`${l.newFacts.length} facts in s${step}`, `s${step} 中的 ${l.newFacts.length} 个事实`)}{l.newFacts.some((f) => goals.has(f)) && ` · ${t("goals already true", "已成立目标")}: ${l.newFacts.filter((f) => goals.has(f)).join(", ")}`}</span>
            ) : (
              l.newFacts.map((f) => (
                <span key={f} className={`mr-1 inline-block border px-1 ${goals.has(f) ? "border-solution text-solution" : lm.set.has(f) ? "border-dashed border-warn" : "border-line"}`} data-landmark={lm.set.has(f) ? "" : undefined} title={lm.set.has(f) ? t(`landmark: every plan must achieve it, by one of ${lm.info.achievers[f].join(", ")}`, `地标：每个规划都必须达成它，经由 ${lm.info.achievers[f].join("、")} 之一`) : undefined}>
                  {lm.set.has(f) ? "◆ " : ""}+{f}
                </span>
              ))
            )}
            {showActions && l.newActions.length > 0 && (
              <div className="mt-0.5 text-[11px] text-muted">
                A{k}: {l.newActions.slice(0, 12).join(" · ")}
                {l.newActions.length > 12 && t(` … and ${l.newActions.length - 12} more`, ` … 另有 ${l.newActions.length - 12} 个`)}
              </div>
            )}
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-muted">
        {g.goalsReachable
          ? t(
              `Layer F(k+1) adds every effect of the actions applicable in F(k), but nothing is ever deleted, so the relaxed problem is easier than the real one. h_max = the layer by which every goal (green) has appeared = ${g.hMax}; it never overestimates the remaining plan length, so A* with h_max returns shortest plans. h_add = ${g.hAdd} adds up, for each goal, the cheapest relaxed cost of reaching it (an action costs 1 plus the costs of its preconditions); sub-plans shared by several goals are counted once per goal, so it is often more informative but can overestimate.`,
              `第 F(k+1) 层加入 F(k) 中所有可用动作的效果，但从不删除事实，所以松弛问题比真实问题更容易。h_max = 所有目标（绿色）都出现时的层数 = ${g.hMax}；它从不高估剩余规划长度，因此使用 h_max 的 A* 返回最短规划。h_add = ${g.hAdd}，对每个目标累加到达它的最便宜松弛代价（一个动作的代价是 1 加上其前提条件的代价）；多个目标共用的子规划会按目标重复计算，所以它通常信息更多，但可能高估。`,
            )
          : t("Even with delete lists ignored, some goal never appears: no plan exists from this state (h = ∞), so A* prunes it as a dead end.", "即使忽略删除表，仍有目标永远不出现：从此状态不存在规划（h = ∞），A* 会把它作为死路剪掉。")}
      </p>
      {g.goalsReachable && lm.info.landmarks.length > 0 && (
        <p className="mt-1 text-xs text-muted" data-landmarks-note>
          {t(
            `◆ marks a landmark: a fact every plan from here must make true, found by deleting all actions that add it and checking that the goals become unreachable even in the relaxation (${lm.info.tests} such checks). Every unachieved goal is one; dashed amber boxes are the others. Counting them gives h_LM = ${lm.info.landmarks.length}, which can overestimate because one action may achieve several landmarks. Each landmark's achievers form a set of which every plan must use one, so the fewest actions that hit every set, ${lm.hs.size ?? "—"}${lm.hs.actions.length ? ` (e.g. ${lm.hs.actions.join(", ")})` : ""}, is a lower bound: admissible.`,
            `◆ 表示地标：从这里出发的每个规划都必须使之成立的事实。做法是删去所有添加它的动作，检查即使在松弛问题中目标也变得不可达（共 ${lm.info.tests} 次检查）。每个未达成的目标都是地标；虚线琥珀色框是其余的地标。数地标得到 h_LM = ${lm.info.landmarks.length}，它可能高估，因为一个动作可能同时达成多个地标。每个地标的达成动作构成一个集合，每个规划都必须用到其中之一，所以命中每个集合所需的最少动作数 ${lm.hs.size ?? "—"}${lm.hs.actions.length ? `（例如 ${lm.hs.actions.join("、")}）` : ""} 是下界：可采纳。`,
          )}
        </p>
      )}
    </Panel>
  );
}
