"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { factsOf, planCspProblem, PLAN_CSP_PRESETS, tryHorizon, type PlanCspPreset } from "@/lib/algorithms/planCsp";

/** raiseHorizon() for each preset; recomputed by a unit test.
 *  facts, actions, the first solvable horizon, variables and constraints there, search nodes there, and nodes summed over the failing horizons below it. */
export const PLAN_CSP_RECORDED: { preset: PlanCspPreset; facts: number; actions: number; horizon: number; variables: number; constraints: number; nodes: number; failNodes: number }[] = [
  { preset: "sussman", facts: 12, actions: 18, horizon: 3, variables: 51, constraints: 86, nodes: 126, failNodes: 49 },
  { preset: "robot", facts: 5, actions: 10, horizon: 2, variables: 17, constraints: 26, nodes: 23, failNodes: 6 },
  { preset: "key", facts: 8, actions: 8, horizon: 6, variables: 62, constraints: 93, nodes: 159, failNodes: 292 },
  { preset: "delivery", facts: 11, actions: 18, horizon: 6, variables: 83, constraints: 145, nodes: 1475, failNodes: 1238 },
];

const fmt = (n: number) => n.toLocaleString("en-US");
const rec = (p: PlanCspPreset) => PLAN_CSP_RECORDED.find((r) => r.preset === p)!;

export const planCspName = (p: PlanCspPreset, t: (en: string, zh: string) => string) =>
  p === "sussman" ? t("Blocks world: Sussman anomaly", "积木世界：Sussman 异常") : p === "robot" ? t("Robot navigation", "机器人导航") : p === "key" ? t("Key and door", "钥匙与门") : t("Package delivery", "包裹投递");

/** Planning as a CSP: state variables at each time, one action variable per step, and a horizon raised until solvable. */
export function PlanCspPanel() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const key = rec("key");
  return (
    <div className="space-y-3 border border-line p-3" data-plancsp-lab>
      <h3 className="font-medium">{t("Planning as a constraint satisfaction problem", "把规划看作约束满足问题（constraint satisfaction problem）")}</h3>
      <p className="text-sm">
        {t(
          "Fix a horizon k and ask for a plan of exactly k actions. That question is a CSP. There is a true/false variable f@t for every fact f at every time t from 0 to k, and a variable A@t for the action taken at each step t from 0 to k − 1, whose domain is all the actions. The initial state fixes every f@0 and the goal fixes g@k for each goal fact. A precondition constraint says that if A@t is an action that needs p, then p@t is true. A successor constraint on A@t, f@t and f@t+1 says that f becomes true if the action adds it, false if it deletes it, and otherwise keeps its value: the frame condition. Any CSP solver can then look for a plan; if there is none, the horizon goes up by one and the solver tries again, so the first solvable horizon is the length of the shortest plan. The solver here is backtracking with forward checking and minimum remaining values.",
          "固定一个视界（horizon）k，问是否存在恰好 k 个动作的规划。这个问题就是一个 CSP。每个事实 f 在 0 到 k 的每个时刻 t 有一个真/假变量 f@t，每一步 t（0 到 k − 1）有一个表示所选动作的变量 A@t，其定义域是全部动作。初始状态固定每个 f@0，目标固定每个目标事实的 g@k。前提条件约束（precondition constraint）说：如果 A@t 是需要 p 的动作，那么 p@t 为真。作用在 A@t、f@t 和 f@t+1 上的后继约束（successor constraint）说：动作添加 f 则 f 变真，删除 f 则变假，否则保持原值：这就是框架条件（frame condition）。于是任何 CSP 求解器都可以寻找规划；如果没有，视界加一再试，所以第一个有解的视界就是最短规划的长度。这里的求解器是带前向检查和最少剩余值的回溯。",
        )}
      </p>
      <PlanCspExplorer />
      <Predict
        question={{
          en: `Key and door needs ${key.horizon} actions, so the solver first fails at horizons 0 to ${key.horizon - 1}. Proving those horizons have no plan takes how much search, compared with finding the plan at horizon ${key.horizon} (${key.nodes} assignments tried)?`,
          zh: `钥匙与门需要 ${key.horizon} 个动作，所以求解器先在视界 0 到 ${key.horizon - 1} 上失败。证明这些视界没有规划所需的搜索，与在视界 ${key.horizon} 上找到规划（尝试了 ${key.nodes} 次赋值）相比如何？`,
        }}
        options={[
          { en: "Much less: a failure is found quickly", zh: "少得多：失败很快就能发现" },
          { en: "As much or more", zh: "一样多或更多" },
        ]}
        answer={key.failNodes >= key.nodes ? 1 : 0}
        explanation={{
          en: `${key.failNodes} assignments over the six failing horizons, more than the ${key.nodes} at the successful one. To show there is no plan of length k the solver has to rule out every branch, while to find one it can stop at the first success. The failing horizons are not wasted: they are what proves the plan found is a shortest one.`,
          zh: `六个失败的视界共尝试了 ${key.failNodes} 次赋值，多于成功的视界上的 ${key.nodes} 次。要证明不存在长度为 k 的规划，求解器必须排除每一个分支；而要找到一个规划，在第一次成功时就可以停下。失败的视界并没有白费：正是它们证明了找到的规划是最短的。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <PlanCspTable />}
    </div>
  );
}

/** One horizon of one preset: the solution grid (facts × time, with the action row), or a proof that there is none. */
export function PlanCspExplorer({ initialPreset = "robot", initialHorizon }: { initialPreset?: PlanCspPreset; initialHorizon?: number }) {
  const { t } = useT();
  const [preset, setPreset] = useState<PlanCspPreset>(initialPreset);
  const [horizon, setHorizon] = useState(initialHorizon ?? rec(initialPreset).horizon);
  const problem = useMemo(() => planCspProblem(preset), [preset]);
  const facts = useMemo(() => factsOf(problem), [problem]);
  const r = useMemo(() => tryHorizon(problem, horizon), [problem, horizon]);
  const max = rec(preset).horizon + 1;
  const times = Array.from({ length: horizon + 1 }, (_, i) => i);
  return (
    <div className="space-y-2 border border-line p-3" data-plancsp={`${preset}|${horizon}|${r.variables}|${r.constraints}|${r.solvable ? "plan" : "none"}|${r.nodes}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("problem", "问题")}</span>
          <select className={selectClass} value={preset} onChange={(e) => { const p = e.target.value as PlanCspPreset; setPreset(p); setHorizon(rec(p).horizon); }}>
            {PLAN_CSP_PRESETS.map((p) => (
              <option key={p} value={p}>
                {planCspName(p, t)}
              </option>
            ))}
          </select>
        </label>
        <div className="w-44">
          <Slider label={t("horizon k", "视界 k")} value={horizon} min={0} max={max} onChange={setHorizon} />
        </div>
      </div>
      <p className="font-mono text-xs">
        {t(
          `${fmt(r.variables)} variables (${facts.length} facts × ${horizon + 1} times + ${horizon} actions) · ${fmt(r.constraints)} constraints: ${r.byKind.initial} initial, ${r.byKind.goal} goal, ${r.byKind.precondition} precondition, ${r.byKind.successor} successor · ${fmt(r.nodes)} assignments tried, ${fmt(r.pruned)} values pruned`,
          `${fmt(r.variables)} 个变量（${facts.length} 个事实 × ${horizon + 1} 个时刻 + ${horizon} 个动作）· ${fmt(r.constraints)} 个约束：初始 ${r.byKind.initial} 个，目标 ${r.byKind.goal} 个，前提条件 ${r.byKind.precondition} 个，后继 ${r.byKind.successor} 个 · 尝试了 ${fmt(r.nodes)} 次赋值，剪掉 ${fmt(r.pruned)} 个值`,
        )}
      </p>
      {r.solvable ? (
        <div className="overflow-x-auto">
          <table className="min-w-max font-mono text-xs">
            <thead>
              <tr className="text-left text-muted">
                <th className="pr-3 font-normal">{t("fact / time", "事实 / 时刻")}</th>
                {times.map((k) => (
                  <th key={k} className="w-10 pr-2 text-center font-normal">
                    {k}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {facts.map((f, i) => (
                <tr key={f} className="border-t border-line">
                  <td className={`pr-3 ${problem.goal.includes(f) ? "text-accent" : ""}`}>{f}</td>
                  {times.map((k) => {
                    const v = r.states![k][i];
                    const changed = k > 0 && v !== r.states![k - 1][i];
                    return (
                      <td key={k} className={`pr-2 text-center ${changed ? "text-warn" : v ? "" : "text-muted"}`}>
                        {v ? "T" : changed ? "F" : "·"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {r.solvable ? (
        <p className="font-mono text-xs">
          <span className="text-muted">{t("actions A@t", "动作 A@t")}: </span>
          {r.plan!.map((a, k) => `${k}: ${a}`).join(" · ") || t("none needed", "不需要")}
        </p>
      ) : null}
      <p className="text-sm">
        {r.solvable
          ? t(
              `A plan of exactly ${horizon} ${horizon === 1 ? "action" : "actions"}: ${r.plan!.join(", ") || "none, the goal already holds"}. Each column is the state at one time (T true, · false); a value in amber changed at that step, by the action's effect (F where it became false), and every other value was carried over by a successor constraint. Goal facts are in green.${horizon > rec(preset).horizon ? " This horizon is longer than the shortest plan, so the CSP must fit in an extra action that does no harm." : ""}`,
              `恰好 ${horizon} 个动作的规划：${r.plan!.join("、") || "不需要动作，目标已经成立"}。每一列是某一时刻的状态（T 为真，· 为假）；琥珀色的值在那一步因动作的效果而改变（变假处显示 F），其余每个值都由后继约束延续下来。目标事实为绿色。${horizon > rec(preset).horizon ? "这个视界比最短规划长，所以 CSP 必须塞进一个无害的额外动作。" : ""}`,
            )
          : t(
              `No plan of exactly ${horizon} ${horizon === 1 ? "action" : "actions"}: ${horizon === 0 ? "the goal does not hold in the initial state, which the unary constraints show before any search" : `the solver ruled out every assignment after ${fmt(r.nodes)} tries`}. Raise the horizon to ${rec(preset).horizon} to find the shortest plan.`,
              `不存在恰好 ${horizon} 个动作的规划：${horizon === 0 ? "目标在初始状态下不成立，一元约束在搜索之前就表明了这一点" : `求解器在尝试 ${fmt(r.nodes)} 次后排除了所有赋值`}。把视界提高到 ${rec(preset).horizon} 就能找到最短规划。`,
            )}
      </p>
    </div>
  );
}

/** The recorded comparison over the four presets. */
export function PlanCspTable() {
  const { t } = useT();
  return (
    <div className="space-y-2" data-plancsp-table={PLAN_CSP_RECORDED.map((r) => `${r.preset}:${r.horizon}/${r.variables}/${r.constraints}/${r.nodes}/${r.failNodes}`).join(" ")}>
      <p className="font-mono text-[11px] text-muted">{t("horizons raised from 0 until the CSP has a solution; the first solvable horizon equals the length of the plan breadth-first search finds", "视界从 0 开始提高，直到 CSP 有解；第一个有解的视界等于广度优先搜索找到的规划长度")}</p>
      <div className="overflow-x-auto">
        <table className="min-w-max font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("problem", "问题")}</th>
              <th className="pr-3 font-normal">{t("facts", "事实")}</th>
              <th className="pr-3 font-normal">{t("actions", "动作")}</th>
              <th className="pr-3 font-normal">{t("plan length", "规划长度")}</th>
              <th className="pr-3 font-normal">{t("variables", "变量")}</th>
              <th className="pr-3 font-normal">{t("constraints", "约束")}</th>
              <th className="pr-3 font-normal">{t("nodes, last horizon", "节点，最后视界")}</th>
              <th className="pr-3 font-normal">{t("nodes, shorter horizons", "节点，更短视界")}</th>
            </tr>
          </thead>
          <tbody>
            {PLAN_CSP_RECORDED.map((r) => (
              <tr key={r.preset} className="border-t border-line">
                <td className="pr-3">{planCspName(r.preset, t)}</td>
                <td className="pr-3">{r.facts}</td>
                <td className="pr-3">{r.actions}</td>
                <td className="pr-3">{r.horizon}</td>
                <td className="pr-3">{r.variables}</td>
                <td className="pr-3">{r.constraints}</td>
                <td className="pr-3">{fmt(r.nodes)}</td>
                <td className="pr-3">{fmt(r.failNodes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          "The CSP grows linearly with the horizon, one copy of the facts and one action variable per step, but the search inside it does not: package delivery needs 1,475 assignments at horizon 6, against 126 for the three-block anomaly at horizon 3, because two packages and a truck can be interleaved in many orders that all look possible until late in the plan. Unlike forward search, the CSP is not tied to the order of time: the solver may fix the goal end, a middle state or an action first, wherever the domains are smallest. The SAT planner above uses a similar encoding with a Boolean for every fact and every action at each step, and lets several independent actions share a step; the CSP keeps the action as one variable with many values, so exactly one action per step comes for free.",
          "CSP 随视界线性增长，每一步多一份事实副本和一个动作变量，但其中的搜索并非如此：包裹投递在视界 6 需要 1,475 次赋值，而三块积木的异常在视界 3 只需 126 次，因为两个包裹和一辆卡车可以按许多顺序交错，而这些顺序直到规划后期都看似可行。与前向搜索不同，CSP 不受时间顺序的束缚：求解器可以先固定目标端、中间状态或某个动作，哪里的定义域最小就先定哪里。上面的 SAT 规划器用类似的编码，每一步给每个事实和每个动作各一个布尔变量，并允许几个互不干扰的动作共用一步；CSP 把动作保留为一个有许多值的变量，所以每步恰好一个动作是自然成立的。",
        )}
      </p>
    </div>
  );
}
