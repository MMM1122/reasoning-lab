"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { HTN_DOMAINS, HTN_RECORDED, htnPlan, type HtnEvent, type TreeNode } from "@/lib/algorithms/htn";

function useNames() {
  const { t } = useT();
  return {
    domain: (id: string) =>
      id === "delivery"
        ? t("Package delivery", "包裹投递")
        : id === "nostay"
          ? t("Package delivery, no stay method", "包裹投递，没有 stay 方法")
          : id === "naive"
            ? t("Robot, travel by any step", "机器人，任意一步的 travel")
            : t("Robot, travel by route hints", "机器人，按路线提示的 travel"),
    event: (e: HtnEvent, planSoFar: number) => {
      const list = (xs: string[]) => (xs.length ? xs.join(", ") : t("nothing", "空"));
      switch (e.kind) {
        case "method":
          return t(`${e.task}: method ${e.method} applies; replace the task by ${list(e.subtasks)}`, `${e.task}：方法 ${e.method} 适用；把该任务替换为 ${list(e.subtasks)}`);
        case "apply":
          return t(`${e.task} is primitive and its preconditions hold: apply it`, `${e.task} 是原始任务，前提条件成立：执行它`);
        case "inapplicable":
          return t(`${e.task} is primitive but ${e.missing.join(", ")} does not hold: this branch fails`, `${e.task} 是原始任务，但 ${e.missing.join("、")} 不成立：这一分支失败`);
        case "no-method":
          return t(`No method for ${e.task} applies in this state: this branch fails`, `在这个状态下 ${e.task} 没有适用的方法：这一分支失败`);
        case "backtrack":
          return t(`Undo method ${e.method} for ${e.task} and try the next applicable one`, `撤销 ${e.task} 的方法 ${e.method}，尝试下一个适用的方法`);
        case "bound":
          return t(`The limit of 200 nodes is reached at ${e.task}: give up`, `在 ${e.task} 处达到 200 个节点的上限：放弃`);
        case "done":
          return t(`No tasks left: the plan is the ${planSoFar} actions applied`, `没有剩余任务：规划就是已执行的 ${planSoFar} 个动作`);
      }
    },
  };
}

function Tree({ nodes }: { nodes: TreeNode[] }) {
  return (
    <ul className="list-none space-y-0.5 border-l border-line pl-3">
      {nodes.map((n, i) => (
        <li key={i}>
          <span className={n.primitive ? "text-accent" : ""}>{n.task}</span>
          {n.method && <span className="text-muted"> · {n.method}</span>}
          {n.children.length > 0 && <Tree nodes={n.children} />}
        </li>
      ))}
    </ul>
  );
}

/** Step through one decomposition: the event, the task list and the state after it, and the final tree. */
export function HtnExplorer({ initialDomain = "delivery", initialStep }: { initialDomain?: string; initialStep?: number }) {
  const { t } = useT();
  const names = useNames();
  const [id, setId] = useState(initialDomain);
  const d = HTN_DOMAINS.find((x) => x.id === id)!;
  const r = useMemo(() => htnPlan(d), [d]);
  const [step, setStep] = useState(initialStep ?? r.trace.length);
  const at = Math.min(step, r.trace.length);
  const cur = at > 0 ? r.trace[at - 1] : null;
  const agenda = cur ? cur.agenda : d.tasks;
  const state = cur ? cur.state : [...d.problem.init].sort();
  return (
    <div className="space-y-2 border border-line p-3" data-htn={`${id}|${r.outcome}|${r.plan ? r.plan.length : "-"}|${r.nodes}|${at}/${r.trace.length}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("domain", "领域")}</span>
          <select className={selectClass} value={id} onChange={(e) => (setId(e.target.value), setStep(Number.MAX_SAFE_INTEGER))}>
            {HTN_DOMAINS.map((x) => (
              <option key={x.id} value={x.id}>
                {names.domain(x.id)}
              </option>
            ))}
          </select>
        </label>
        <div className="w-56">
          <Slider label={t("after event", "执行到第几个事件后")} value={at} min={0} max={r.trace.length} onChange={setStep} />
        </div>
      </div>
      <details className="text-xs">
        <summary className="cursor-pointer font-mono text-muted">{t(`the ${d.methods.length} methods`, `${d.methods.length} 个方法`)}</summary>
        <ul className="mt-1 list-none space-y-0.5 font-mono">
          {d.methods.map((m, i) => (
            <li key={i}>
              {m.task} · {m.name} · {t("if", "若")} {m.pre.join(", ")} → {m.subtasks.length ? m.subtasks.join(", ") : t("nothing", "空")}
            </li>
          ))}
        </ul>
      </details>
      <p className="text-sm">{cur ? names.event(cur.event, cur.planSoFar) : t(`Start with the task list ${d.tasks.join(", ")} in the initial state.`, `从初始状态和任务列表 ${d.tasks.join(", ")} 开始。`)}</p>
      <p className="font-mono text-xs">
        {t("tasks to do", "待做任务")}: {agenda.length ? agenda.join(", ") : t("none", "无")}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t("state", "状态")}: {state.filter((x) => !x.startsWith("NextHop")).join(", ")}
      </p>
      {at === r.trace.length && (
        <div className="space-y-1">
          <p className="text-sm">
            {r.outcome === "plan"
              ? t(
                  `Plan of ${r.plan!.length} actions after ${r.nodes} nodes and ${r.backtracks} backtracks: ${r.plan!.map((a) => a.name).join(", ")}. Forward BFS on the same actions finds a plan of ${HTN_RECORDED[id][4]}.`,
                  `经过 ${r.nodes} 个节点和 ${r.backtracks} 次回溯，得到 ${r.plan!.length} 个动作的规划：${r.plan!.map((a) => a.name).join(", ")}。在相同动作上，前向 BFS 找到 ${HTN_RECORDED[id][4]} 步的规划。`,
                )
              : r.outcome === "none"
                ? t(
                    `No plan: every method was tried after ${r.nodes} node${r.nodes === 1 ? "" : "s"}, yet forward BFS on the same actions finds a plan of ${HTN_RECORDED[id][4]}. An HTN planner can only find plans its methods describe.`,
                    `没有规划：在 ${r.nodes} 个节点后所有方法都试过了，但在相同动作上前向 BFS 能找到 ${HTN_RECORDED[id][4]} 步的规划。分层任务网络规划器只能找到其方法所描述的规划。`,
                  )
                : t(
                    `Gave up after ${r.nodes} nodes. The method takes the first applicable step, which goes back and forth between the Hall and the Lab forever: depth-first decomposition has no loop check unless the methods supply one.`,
                    `在 ${r.nodes} 个节点后放弃。这个方法取第一个适用的步骤，于是在大厅和实验室之间永远来回：除非方法自己提供，深度优先分解没有环路检测。`,
                  )}
          </p>
          {r.outcome === "plan" && (
            <div className="font-mono text-xs">
              <p className="text-muted">{t("decomposition tree (leaves are the plan)", "分解树（叶子就是规划）")}</p>
              <Tree nodes={r.tree} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** The four domains against forward BFS. */
export function HtnTable() {
  const { t } = useT();
  const names = useNames();
  const out = (o: string, len: number | null) => (o === "plan" ? String(len) : o === "none" ? t("none", "无") : t("gave up", "放弃"));
  return (
    <div className="space-y-2" data-htn-table={HTN_DOMAINS.map((d) => `${d.id}:${HTN_RECORDED[d.id].map((x) => x ?? "-").join("/")}`).join(";")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("domain", "领域")}</th>
              <th className="pr-3 font-normal">{t("methods", "方法")}</th>
              <th className="pr-3 font-normal">{t("HTN plan / nodes", "HTN 规划 / 节点")}</th>
              <th className="font-normal">{t("BFS plan / generated", "BFS 规划 / 生成")}</th>
            </tr>
          </thead>
          <tbody>
            {HTN_DOMAINS.map((d) => {
              const [o, len, nodes, gen, bfs, methods] = HTN_RECORDED[d.id];
              return (
                <tr key={d.id} className="border-t border-line">
                  <td className="pr-3">{names.domain(d.id)}</td>
                  <td className="pr-3">{methods}</td>
                  <td className="pr-3">
                    {out(o, len)} / {nodes}
                  </td>
                  <td>
                    {bfs} / {gen}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t("nodes = method applications plus primitive actions applied, with a limit of 200; generated = states forward breadth-first search generated before its shortest plan", "节点 = 方法应用次数加上执行的原始动作数，上限 200；生成 = 前向广度优先搜索在找到最短规划前生成的状态数")}
      </p>
      <p className="text-sm">
        {t(
          "Good methods make HTN planning cheap: 13 nodes against 45 for delivery, with no search at all. But the planner is only as good as its methods. They decide plan quality (the delivery methods carry one package at a time, so the plan has 7 actions where 6 suffice), completeness (without the stay method there is no plan, though one exists), and termination (a travel method that may take any step loops forever, while one that follows route hints, written as static facts, goes straight to the goal). HTN planning trades the generality of searching over all action sequences for domain knowledge written by a person, which is why it is popular in practice and why its failures are failures of the method library.",
          "好的方法让分层任务网络规划很便宜：投递问题只要 13 个节点，而前向搜索要 45 个，而且完全不用搜索。但规划器的好坏取决于它的方法。方法决定规划质量（投递方法一次只运一个包裹，所以规划有 7 个动作，而 6 个就够了）、完备性（没有 stay 方法就没有规划，尽管规划存在）以及能否终止（可以走任意一步的 travel 方法会永远循环，而按路线提示——写成静态事实——走的方法直达目标）。分层任务网络规划用人写的领域知识，换掉了在所有动作序列上搜索的通用性；这正是它在实践中受欢迎的原因，也是它的失败都归结为方法库失败的原因。",
        )}
      </p>
    </div>
  );
}

/** Hierarchical task network planning: decompose tasks with methods instead of searching over actions. */
export function HtnPanel() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="space-y-3 border border-line p-3" data-htn-lab>
      <h3 className="font-medium">{t("Hierarchical task networks: planning by decomposition", "分层任务网络：通过分解来规划")}</h3>
      <p className="text-sm">
        {t(
          "Instead of a goal, a hierarchical task network (HTN) planner gets a list of tasks. A primitive task is a STRIPS action. A compound task, such as delivering a package, is done by a method: when the method's preconditions hold, the task is replaced by the method's subtasks, in order. The planner takes the first task in the list, applies it if it is primitive, or tries each applicable method, backtracking depth-first when a branch fails. The plan is the sequence of primitive tasks applied, the leaves of the decomposition tree. There is no goal test and no search over all actions, only over the choices the methods allow.",
          "分层任务网络（hierarchical task network, HTN）规划器得到的不是目标，而是一个任务列表。原始任务（primitive task）就是一个 STRIPS 动作。复合任务（compound task），例如投递一个包裹，由方法（method）完成：当方法的前提条件成立时，任务被替换为该方法的子任务，按顺序排列。规划器取列表中的第一个任务：若是原始任务就执行它，否则尝试每个适用的方法，某一分支失败时深度优先回溯。规划就是已执行的原始任务序列，即分解树的叶子。没有目标测试，也不在所有动作上搜索，只在方法允许的选择上搜索。",
        )}
      </p>
      <HtnExplorer />
      <Predict
        question={{
          en: "In the delivery domain, goto(l) has a method stay (if the truck is already at l, do nothing) and methods drive (if the truck is elsewhere, drive to l). Delete the stay method. The truck and package P1 start at the Depot. What does the planner return?",
          zh: "在投递领域中，goto(l) 有一个方法 stay（若卡车已在 l，什么也不做）和若干方法 drive（若卡车在别处，开到 l）。删掉 stay 方法。卡车和包裹 P1 都从仓库（Depot）出发。规划器返回什么？",
        }}
        options={[
          { en: "The same 7-action plan: stay never changed anything", zh: "同样的 7 步规划：stay 本来就什么也不改变" },
          { en: "A longer plan with an extra drive away and back", zh: "一个更长的规划，多了一次开出去再开回来" },
          { en: "No plan at all, although a 6-action plan exists", zh: "完全没有规划，尽管存在 6 步的规划" },
          { en: "It loops forever", zh: "永远循环" },
        ]}
        answer={2}
        explanation={{
          en: "No plan. Delivering P1 has only one applicable method, carry from the Depot, whose first subtask is goto(Depot). With the truck already at the Depot, every drive method needs the truck somewhere else, so no method for goto(Depot) applies; the planner backtracks, finds no other way to deliver P1, and fails after 1 node. Driving away and back would work, but no method describes it. An HTN planner is complete only relative to its methods.",
          zh: "没有规划。投递 P1 只有一个适用的方法：从仓库 carry，它的第一个子任务是 goto(Depot)。卡车已经在仓库，而每个 drive 方法都要求卡车在别处，所以 goto(Depot) 没有适用的方法；规划器回溯，找不到投递 P1 的其他办法，在 1 个节点后失败。开出去再开回来本来可行，但没有方法描述它。分层任务网络规划器的完备性只相对于它的方法而言。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <HtnTable />}
    </div>
  );
}
