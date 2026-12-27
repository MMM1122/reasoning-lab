"use client";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { impossible, invariantsOf, REG_RECORDED, REGRESSION_PRESETS, regressStep } from "@/lib/algorithms/regressionPrune";

const atoms = (xs: string[]) => `{${xs.join(", ")}}`;
const n = (x: number) => x.toLocaleString("en-US");

function useWhy() {
  const { t } = useT();
  return (bad: ReturnType<typeof impossible>) =>
    !bad
      ? t("possible", "可能")
      : bad.kind === "unreachable"
        ? t(`impossible: ${bad.fact} is never reachable`, `不可能：${bad.fact} 永远达不到`)
        : t(`impossible: ${bad.pair[0]} and ${bad.pair[1]} never hold together`, `不可能：${bad.pair[0]} 与 ${bad.pair[1]} 从不同时成立`);
}

/** Regress the goal by hand: pick a relevant action at each step and see whether the new subgoal can ever hold. */
export function RegressionStepper({ initialPreset = "sussman", initialPath = [] as number[] }: { initialPreset?: string; initialPath?: number[] }) {
  const { t } = useT();
  const why = useWhy();
  const [id, setId] = useState(initialPreset);
  const [path, setPath] = useState<number[]>(initialPath);
  const preset = REGRESSION_PRESETS.find((p) => p.id === id)!;
  const p = useMemo(() => preset.make(), [preset]);
  const inv = useMemo(() => invariantsOf(p), [p]);
  const init = new Set(p.init);
  // replay the chosen actions from the goal
  let goal = [...new Set(p.goal)].sort();
  for (const i of path) {
    const r = regressStep(goal, p.actions[i]);
    if (r.kind === "ok") goal = r.result;
  }
  const holds = goal.every((x) => init.has(x));
  const here = impossible(goal, inv);
  const options = p.actions.map((a, i) => ({ a, i, r: regressStep(goal, a) })).filter((o) => o.r.kind !== "irrelevant");
  const ok = options.filter((o) => o.r.kind === "ok");
  const bad = ok.filter((o) => o.r.kind === "ok" && impossible(o.r.result, inv)).length;
  const example = [...inv.factMutex].slice(0, 2).map((k) => k.replace("|", " – "));
  return (
    <div className="space-y-2 border border-line p-3" data-reg-step={`${id}|${path.length}|${goal.join(",")}|${ok.length}/${options.length - ok.length}|${bad}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("problem", "问题")}</span>
          <select className={selectClass} value={id} onChange={(e) => (setId(e.target.value), setPath([]))}>
            {REGRESSION_PRESETS.map((x) => (
              <option key={x.id} value={x.id}>
                {t(x.name.en, x.name.zh)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="border border-line px-2 py-1 font-mono disabled:opacity-40" disabled={!path.length} onClick={() => setPath(path.slice(0, -1))}>
          {t("Back one step", "后退一步")}
        </button>
        <button type="button" className="border border-line px-2 py-1 font-mono disabled:opacity-40" disabled={!path.length} onClick={() => setPath([])}>
          {t("Back to the goal", "回到目标")}
        </button>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `initial state ${atoms(p.init)}; the planning graph levels off at layer ${inv.level} with ${inv.factMutex.size} mutex pairs, such as ${example.join(" and ")}`,
          `初始状态 ${atoms(p.init)}；规划图在第 ${inv.level} 层趋于稳定，有 ${inv.factMutex.size} 对互斥（mutex），例如 ${example.join(" 与 ")}`,
        )}
      </p>
      <p className="font-mono text-xs">
        {path.length === 0 ? t("goal", "目标") : t(`subgoal after ${path.length} regression step${path.length === 1 ? "" : "s"}`, `回归 ${path.length} 步后的子目标`)}: <span className={here ? "text-[var(--warning)]" : "text-accent"}>{atoms(goal)}</span> · {why(here)}
      </p>
      {path.length > 0 && (
        <p className="font-mono text-[11px] text-muted">
          {t("actions chosen, in execution order", "已选动作（按执行顺序）")}: {[...path].reverse().map((i) => p.actions[i].name).join(" → ")}
        </p>
      )}
      {holds ? (
        <p className="text-sm">
          {t(
            `Every atom of this subgoal holds in the initial state, so the search stops. Read forwards, the chosen actions are a plan of ${path.length} step${path.length === 1 ? "" : "s"}.`,
            `这个子目标的每个原子都在初始状态中成立，所以搜索停止。按正向读，所选动作就是一个 ${path.length} 步的规划。`,
          )}
        </p>
      ) : (
        <>
          <p className="text-sm">
            {here
              ? t(
                  "No reachable state satisfies this subgoal. Regressing it further cannot help: if a reachable state satisfied the next subgoal, applying the action would give a reachable state satisfying this one. Pruning drops it as soon as it is generated.",
                  "没有可达状态满足这个子目标。继续回归也无济于事：如果某个可达状态满足下一个子目标，执行该动作就会得到一个满足这个子目标的可达状态。剪枝会在它一生成时就把它丢掉。",
                )
              : t(
                  `${options.length} actions achieve an atom of this subgoal. ${options.length - ok.length} of them also delete one of its atoms, so they are not relevant; regressing through each of the other ${ok.length} gives a new subgoal, and ${bad} of those can never hold.`,
                  `有 ${options.length} 个动作达成这个子目标中的某个原子。其中 ${options.length - ok.length} 个同时删除它的某个原子，因此不相关（relevant）；经由其余 ${ok.length} 个动作回归各得到一个新子目标，其中 ${bad} 个永远不可能成立。`,
                )}
          </p>
          <ul className="max-h-72 space-y-1 overflow-y-auto font-mono text-xs">
            {options.map(({ a, i, r }) => (
              <li key={i} className="border-t border-line pt-1">
                {r.kind === "ok" ? (
                  <button type="button" className="text-left underline decoration-dotted underline-offset-2" onClick={() => setPath([...path, i])}>
                    {a.name}
                  </button>
                ) : (
                  <span className="text-muted">{a.name}</span>
                )}{" "}
                {r.kind === "destroys" ? (
                  <span className="text-muted">{t(`deletes ${r.atoms.join(", ")}: not relevant`, `删除 ${r.atoms.join("、")}：不相关`)}</span>
                ) : r.kind === "ok" ? (
                  <span>
                    → {atoms(r.result)} <span className={impossible(r.result, inv) ? "text-[var(--warning)]" : "text-muted"}>· {why(impossible(r.result, inv))}</span>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Forward BFS, plain regression and pruned regression on six problems. */
export function RegressionTable() {
  const { t } = useT();
  const rows = REGRESSION_PRESETS.map((p) => ({ p, r: REG_RECORDED[p.id] }));
  const short: Record<string, string> = { sussman: "Sussman", tower4: t("4 tower", "4 层塔"), onegoal5: t("1 goal", "1 个目标"), robot: t("robot", "机器人"), keydoor: t("key", "钥匙"), delivery: t("delivery", "投递") };
  const data = rows.map(({ p, r }) => ({ name: short[p.id], forward: r[1], regression: r[2], pruned: r[4] }));
  return (
    <div className="space-y-2" data-reg-table={rows.map(({ p, r }) => `${p.id}:${r[1]}/${r[2]}/${r[4]}`).join(";")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("problem", "问题")}</th>
              <th className="pr-3 font-normal">{t("plan", "规划长度")}</th>
              <th className="pr-3 font-normal">{t("forward", "前向")}</th>
              <th className="pr-3 font-normal">{t("regression (impossible)", "回归（其中不可能）")}</th>
              <th className="font-normal">{t("pruned (dropped)", "剪枝后（丢弃）")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ p, r }) => (
              <tr key={p.id} className="border-t border-line">
                <td className="pr-3">{t(p.name.en, p.name.zh)}</td>
                <td className="pr-3">{r[0]}</td>
                <td className="pr-3">{n(r[1])}</td>
                <td className="pr-3">
                  {n(r[2])} ({n(r[3])})
                </td>
                <td>
                  {n(r[4])} ({n(r[5])})
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "counts are states or subgoals generated by breadth-first search until the first plan is found; all three find a shortest plan; dropped = subgoals discarded because the levelled-off planning graph rules them out",
          "数字是广度优先搜索在找到第一个规划之前生成的状态或子目标数；三者都找到最短规划；丢弃 = 因稳定后的规划图排除而被丢掉的子目标",
        )}
      </p>
      <div className="h-64">
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Generated by search direction", "各搜索方向生成的数量")} desc={t("States or subgoals generated before the first plan by forward search, plain regression and pruned regression, on a logarithmic scale, per problem." + CHART_KEYS.en, "每个问题中，前向搜索、普通回归与剪枝回归在找到第一个规划前生成的状态或子目标数（对数刻度）。" + CHART_KEYS.zh)}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--muted)" }} />
            <YAxis scale="log" domain={[1, 100000]} allowDataOverflow ticks={[1, 10, 100, 1000, 10000, 100000]} tick={{ fontSize: 10, fill: "var(--muted)" }} />
            <Tooltip {...tooltipStyle} />
            <Legend itemSorter={null} wrapperStyle={{ fontSize: 11 }} />
            <Bar dataKey="forward" name={t("forward", "前向")} fill="var(--series-1)" />
            <Bar dataKey="regression" name={t("regression", "回归")} fill="var(--series-2)" />
            <Bar dataKey="pruned" name={t("pruned regression", "剪枝回归")} fill="var(--series-3)" />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm">
        {t(
          "In Blocks World almost every subgoal plain regression creates is impossible (21,514 of 21,547 when reversing a four-block tower), because a subgoal fixes only some atoms and regression happily asks for a block to be both clear and covered. Dropping the subgoals that the planning graph's invariants rule out brings regression down to about the size of forward search (33 against 32), and it never removes a plan. Regression is no cure-all, though: with a single goal atom among five blocks it still generates 253 subgoals against forward search's 47, because many partial subgoals stay possible. Where the actions are few and specific, as in the robot and key problems, the two directions cost about the same. Mutexes between pairs of facts can in general miss an impossible subgoal (three facts that cannot hold together although each pair can); on these six problems they missed none, checked against every reachable state.",
          "在积木世界中，普通回归生成的子目标几乎全都不可能（翻转四块积木的塔时，21,547 个中有 21,514 个），因为子目标只固定部分原子，回归会毫无顾忌地要求一个积木既是空的又被压着。丢掉被规划图不变式排除的子目标，使回归降到与前向搜索差不多的规模（33 对 32），而且永远不会删掉规划。不过回归也不是万能的：五个积木中只有一个目标原子时，它仍生成 253 个子目标，而前向搜索只有 47 个，因为许多部分子目标仍然可能。在动作少而具体的问题中，如机器人和钥匙问题，两个方向的代价差不多。成对事实之间的互斥一般可能漏掉不可能的子目标（三个事实不能同时成立，但其中每一对都可以）；在这六个问题上它一个也没有漏掉，这一点已对照每个可达状态核实。",
        )}
      </p>
    </div>
  );
}

/** Regression planning, and why most of the subgoals it creates can never hold. */
export function RegressionPrunePanel() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const s = REG_RECORDED.sussman;
  return (
    <div className="space-y-3 border border-line p-3" data-reg-lab>
      <h3 className="font-medium">{t("Regression and impossible subgoals", "回归与不可能的子目标")}</h3>
      <p className="text-sm">
        {t(
          "Regression searches backwards from the goal. A subgoal is a set of atoms that must hold together. An action is relevant to it if it adds at least one of those atoms and deletes none, and regressing through it removes what it adds and puts in its preconditions: (G − add(a)) ∪ pre(a). The search stops at a subgoal that already holds in the initial state. The catch is that a subgoal is a partial description, and nothing stops it describing a state that can never occur. The planning graph built forwards from the initial state until it levels off supplies invariants: a fact missing from the last layer is unreachable, and two facts still mutex there never hold together in any reachable state, so a subgoal containing either can be dropped.",
          "回归（regression）从目标向后搜索。子目标是必须同时成立的一组原子。若某个动作添加其中至少一个原子且不删除任何一个，它就与该子目标相关（relevant）；经由它回归时，去掉它添加的原子并加入它的前提条件：(G − add(a)) ∪ pre(a)。搜索在某个已于初始状态成立的子目标处停止。问题在于子目标只是部分描述，没有什么能阻止它描述一个永远不会出现的状态。从初始状态向前构建、直到趋于稳定的规划图提供了不变式（invariant）：最后一层中没有的事实不可达，在那里仍然互斥（mutex）的两个事实在任何可达状态中都不会同时成立，所以含有它们的子目标可以丢掉。",
        )}
      </p>
      <RegressionStepper />
      <Predict
        question={{
          en: `On the Sussman anomaly, breadth-first regression generates ${s[2]} distinct subgoals (counting the goal) before it finds the 3-step plan. How many of them describe something a reachable state can satisfy?`,
          zh: `在 Sussman 异常上，广度优先回归在找到 3 步规划之前生成了 ${s[2]} 个不同的子目标（含目标本身）。其中有多少个描述的是某个可达状态能满足的情形？`,
        }}
        options={[
          { en: "All of them: regression only produces subgoals that lead to the goal", zh: "全部：回归只产生通向目标的子目标" },
          { en: "Most of them, about 200", zh: "大多数，约 200 个" },
          { en: "About half", zh: "大约一半" },
          { en: `${s[2] - s[3]}`, zh: `${s[2] - s[3]}` },
        ]}
        answer={3}
        explanation={{
          en: `${s[2] - s[3]}: the other ${s[3]} each ask for something no reachable state has, such as a block that is clear and has another block on it, or two blocks on the same block. Regressing through a relevant action guarantees that the action would achieve the subgoal, not that its preconditions can be true together. Pruning those subgoals leaves ${s[4]}, as many as forward search generates (${s[1]}).`,
          zh: `${s[2] - s[3]}：其余 ${s[3]} 个都要求某种没有可达状态具备的情形，例如一个积木既是空的又压着另一个积木，或两个积木在同一个积木上。经由相关动作回归只保证该动作能达成子目标，并不保证它的前提条件能同时为真。剪掉这些子目标后剩下 ${s[4]} 个，与前向搜索生成的数量（${s[1]}）相同。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <RegressionTable />}
    </div>
  );
}
