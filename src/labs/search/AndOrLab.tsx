"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { Slider } from "@/components/simulation/StatePanel";
import { selectClass } from "@/components/simulation/Controls";
import { andOrSearch, ND_PRESETS, optimisticLength, parseNd, planStats, policyReach, strongCyclic, strongLevels, type AoEvent, type NdProblem, type Plan } from "@/lib/algorithms/andOr";

/** Per preset: [key, optimistic length, best worst case of an acyclic plan (null = none), plan found: actions, leaves, worst case (nulls = none), OR nodes, strong cyclic action at the start (null = none)]; recomputed by a unit test. */
export const ANDOR_RECORDED: [string, number | null, number | null, number | null, number | null, number | null, number, string | null][] = [
  ["corridor", 2, 4, 7, 5, 4, 12, "leap"],
  ["door", 2, null, null, null, null, 7, "push"],
  ["bridge", 1, 3, 3, 1, 3, 7, "cross"],
  ["trap", 1, 2, 2, 1, 2, 5, "road"],
];

const parsePreset = (key: string): NdProblem => parseNd(ND_PRESETS.find((p) => p.key === key)!.text) as NdProblem;

function PlanTree({ plan, state }: { plan: Plan; state: string }) {
  const { t } = useT();
  if (plan.kind === "goal")
    return (
      <div>
        {state}: <span className="text-accent">{t("goal", "目标")}</span>
      </div>
    );
  return (
    <div>
      <div>
        {state}: <span className="text-warn">{plan.action}</span>
        {plan.branches.length > 1 && <span className="text-muted"> ({t("then, depending on the outcome:", "然后视结果而定：")})</span>}
      </div>
      <div className="ml-4 border-l border-line pl-3">
        {plan.branches.map((b) => (
          <PlanTree key={b.state} plan={b.plan} state={b.state} />
        ))}
      </div>
    </div>
  );
}

/** Run AND-OR search on a preset or a typed problem: the search trace, the conditional plan and the try-again policy. */
export function AndOrExplorer({ initialPreset = "corridor", initialStep }: { initialPreset?: string; initialStep?: number }) {
  const { t } = useT();
  const [preset, setPreset] = useState(initialPreset);
  const [text, setText] = useState(ND_PRESETS.find((p) => p.key === initialPreset)?.text ?? ND_PRESETS[0].text);
  const [step, setStep] = useState(initialStep ?? Number.MAX_SAFE_INTEGER);
  const calc = useMemo(() => {
    const p = parseNd(text);
    if ("error" in p) return { error: p };
    const r = andOrSearch(p);
    const cyc = strongCyclic(p);
    return { p, r, cyc, opt: optimisticLength(p), best: strongLevels(p).get(p.start)?.level ?? null, stats: r.plan ? planStats(r.plan) : null, reach: cyc ? policyReach(p, cyc.policy) : [] };
  }, [text]);
  const errText = (e: string, line: number) =>
    e === "start" || e === "nostart"
      ? t(line ? `line ${line}: write "start" and one state` : `a line "start" with one state is missing`, line ? `第 ${line} 行：写 "start" 和一个状态` : `缺少一行 "start" 加一个状态`)
      : e === "goal" || e === "nogoal"
        ? t(line ? `line ${line}: write "goal" and one or more states` : `a line "goal" with its states is missing`, line ? `第 ${line} 行：写 "goal" 和一个或多个状态` : `缺少一行 "goal" 加它的状态`)
        : e === "many"
          ? t("at most 24 states", "最多 24 个状态")
          : t(`line ${line}: write a state, an action, "->" and its outcomes`, `第 ${line} 行：写一个状态、一个动作、"->" 和它的结果`);
  const describe = (e: AoEvent) =>
    e.kind === "or"
      ? t(`OR node: at ${e.state}, choose an action`, `或节点：在 ${e.state}，选一个动作`)
      : e.kind === "goal"
        ? t(`${e.state} is a goal: this branch is done`, `${e.state} 是目标：这一支完成`)
        : e.kind === "loop"
          ? t(`${e.state} is already on this path: this branch fails`, `${e.state} 已在这条路径上：这一支失败`)
          : e.kind === "try"
            ? t(`AND node: try ${e.action}; every outcome (${e.outcomes.join(", ")}) must be solved`, `与节点：尝试 ${e.action}；每个结果（${e.outcomes.join("、")}）都必须解决`)
            : e.kind === "ok"
              ? t(`${e.action} works at ${e.state}`, `${e.action} 在 ${e.state} 可行`)
              : t(`no action at ${e.state} works: fail`, `${e.state} 没有可行的动作：失败`);
  if ("error" in calc) {
    const e = calc.error as { error: string; line: number };
    return (
      <div className="space-y-2 border border-line p-3" data-andor="error">
        <Controls preset={preset} setPreset={setPreset} text={text} setText={setText} setStep={setStep} />
        <p className="font-mono text-xs text-err">
          {t("Cannot read the problem: ", "无法读取问题：")}
          {errText(e.error, e.line)}
        </p>
      </div>
    );
  }
  const { p, r, cyc, opt, best, stats, reach } = calc;
  const at = Math.min(step, r.events.length);
  const shown = r.events.slice(0, at);
  const cycText = cyc ? reach.filter((s) => cyc.policy.has(s)).map((s) => `${s}:${cyc.policy.get(s)}`).join(",") : "none";
  return (
    <div className="space-y-2 border border-line p-3" data-andor={`${preset}|${opt ?? "none"}|${stats ? `${stats.actions}/${stats.leaves}/${stats.worst}` : "none"}|${r.orNodes}|${cycText}`}>
      <Controls preset={preset} setPreset={setPreset} text={text} setText={setText} setStep={setStep} />
      <div className="w-56 text-xs">
        <Slider label={t("search step", "搜索步")} value={at} min={0} max={r.events.length} onChange={setStep} />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="font-mono text-[11px]">
          <div className="text-muted">{t(`depth-first AND-OR search, step ${at} of ${r.events.length}`, `深度优先与或搜索，第 ${at} 步，共 ${r.events.length} 步`)}</div>
          <ul className="max-h-64 overflow-y-auto" tabIndex={0} aria-label={t("search trace", "搜索轨迹")}>
            {shown.slice(-14).map((e, k) => (
              <li key={k} className={`flex gap-2 ${e.kind === "loop" || e.kind === "fail" ? "text-err" : e.kind === "goal" || e.kind === "ok" ? "text-accent" : ""}`}>
                <span className="w-6 shrink-0 text-right text-muted">{shown.length - Math.min(14, shown.length) + k + 1}</span>
                <span style={{ paddingLeft: `${Math.min(e.depth, 8) * 10}px` }}>{describe(e)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="font-mono text-[11px]">
          <div className="text-muted">{t("conditional plan returned", "返回的条件计划")}</div>
          {at < r.events.length ? (
            <p className="text-muted">{t("(the search is still running)", "（搜索仍在进行）")}</p>
          ) : r.plan ? (
            <PlanTree plan={r.plan} state={p.start} />
          ) : (
            <p className="text-err">{t("failure: no acyclic plan handles every outcome", "失败：没有能处理所有结果的无环计划")}</p>
          )}
          <div className="mt-2 text-muted">{t("try-again policy (strong cyclic)", "再试一次策略（强循环，strong cyclic）")}</div>
          {cyc ? (
            <ul>
              {reach
                .filter((s) => cyc.policy.has(s))
                .map((s) => (
                  <li key={s}>
                    {s} → {cyc.policy.get(s)}
                  </li>
                ))}
            </ul>
          ) : (
            <p className="text-err">{t("none: from some reachable state the goal can become unreachable", "没有：从某个可达状态出发，目标可能变得不可达")}</p>
          )}
        </div>
      </div>
      <p className="text-sm">
        {t(
          `If every outcome went its way, the robot would need ${opt ?? "∞"} action${opt === 1 ? "" : "s"}. ${stats ? `AND-OR search, trying actions in the order listed, returns a plan with ${stats.actions} action node${stats.actions === 1 ? "" : "s"} and ${stats.leaves} branch${stats.leaves === 1 ? "" : "es"} ending at a goal; in the worst case it takes ${stats.worst} action${stats.worst === 1 ? "" : "s"}${best !== null && best < stats.worst ? `, while the best acyclic plan needs only ${best}` : ""}.` : "No acyclic plan exists: every choice leaves some outcome that the robot cannot be sure to recover from without repeating a state."} ${cyc ? (stats ? "The try-again policy may differ from the plan: it is allowed to repeat an action until the outcome it needs happens." : "A try-again policy still exists, but it only guarantees the goal if every outcome keeps having a chance to happen, not within a fixed number of actions.") : "Not even a try-again policy works: some action can lead where the goal is out of reach for good."}`,
          `如果每个结果都如愿，机器人需要 ${opt ?? "∞"} 个动作。${stats ? `按列出的顺序尝试动作，与或搜索返回的计划有 ${stats.actions} 个动作节点，${stats.leaves} 个分支到达目标；最坏情况下要 ${stats.worst} 个动作${best !== null && best < stats.worst ? `，而最好的无环计划只需 ${best} 个` : ""}。` : "不存在无环计划：每种选择都会留下某个结果，机器人不重复某个状态就无法保证从中恢复。"}${cyc ? (stats ? "再试一次策略可能与计划不同：它允许重复一个动作，直到需要的结果出现。" : "再试一次策略仍然存在，但它只在每个结果始终有机会发生时才保证到达目标，而且没有固定的动作数上限。") : "连再试一次策略也不行：某个动作可能把机器人带到永远到不了目标的地方。"}`,
        )}
      </p>
    </div>
  );
}

function Controls({ preset, setPreset, text, setText, setStep }: { preset: string; setPreset: (v: string) => void; text: string; setText: (v: string) => void; setStep: (v: number) => void }) {
  const { t } = useT();
  return (
    <>
      <label className="flex w-fit flex-col gap-0.5 text-xs">
        <span className="font-mono text-muted">{t("problem", "问题")}</span>
        <select
          className={selectClass}
          value={preset}
          onChange={(e) => {
            const v = e.target.value;
            setPreset(v);
            const q = ND_PRESETS.find((x) => x.key === v);
            if (q) setText(q.text);
            setStep(Number.MAX_SAFE_INTEGER);
          }}
        >
          {ND_PRESETS.map((q) => (
            <option key={q.key} value={q.key}>
              {t(q.en, q.zh)}
            </option>
          ))}
          <option value="custom">{t("typed in", "自己输入")}</option>
        </select>
      </label>
      <textarea
        aria-label={t("problem description", "问题描述")}
        className="h-32 w-full border border-line bg-surface p-2 font-mono text-xs"
        wrap="off"
        value={text}
        onChange={(e) => (setText(e.target.value), setPreset("custom"), setStep(Number.MAX_SAFE_INTEGER))}
      />
      <p className="font-mono text-[11px] text-muted">{t('one line "start S", one line "goal G …", then one line per action: state, action name, "->", and every state it might lead to; actions are tried in the order written', '一行 "start S"，一行 "goal G …"，然后每个动作一行：状态、动作名、"->"，以及它可能到达的每个状态；动作按书写顺序尝试')}</p>
    </>
  );
}

/** The four presets side by side. */
export function AndOrTable() {
  const { t } = useT();
  const name = (k: string) => {
    const q = ND_PRESETS.find((x) => x.key === k)!;
    return t(q.en, q.zh);
  };
  return (
    <div className="space-y-2" data-andor-table={ANDOR_RECORDED.map((r) => `${r[0]}:${r[1]}/${r[2] ?? "-"}/${r[5] ?? "-"}/${r[6]}/${r[7] ?? "-"}`).join(" ")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("problem", "问题")}</th>
              <th className="pr-3 font-normal">{t("if lucky", "运气好时")}</th>
              <th className="pr-3 font-normal">{t("best guaranteed", "最好的保证")}</th>
              <th className="pr-3 font-normal">{t("plan found: actions / branches / worst", "找到的计划：动作 / 分支 / 最坏")}</th>
              <th className="pr-3 font-normal">{t("OR nodes", "或节点")}</th>
              <th className="font-normal">{t("try-again policy starts with", "再试一次策略的第一步")}</th>
            </tr>
          </thead>
          <tbody>
            {ANDOR_RECORDED.map((r) => (
              <tr key={r[0]} className="border-t border-line">
                <td className="pr-3">{name(r[0])}</td>
                <td className="pr-3">{r[1] ?? "—"}</td>
                <td className="pr-3">{r[2] ?? t("none", "无")}</td>
                <td className="pr-3">{r[3] === null ? t("failure", "失败") : `${r[3]} / ${r[4]} / ${r[5]}`}</td>
                <td className="pr-3">{r[6]}</td>
                <td>{r[7] ?? t("none", "无")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t('"if lucky" treats every outcome as the robot\'s choice; "best guaranteed" is the smallest worst case of any acyclic plan, computed backwards; the plan found is the first one depth-first AND-OR search returns', '“运气好时”把每个结果都当作机器人的选择；“最好的保证”是任何无环计划的最小最坏情况，从目标倒推计算；找到的计划是深度优先与或搜索返回的第一个')}</p>
      <p className="text-sm">
        {t(
          "Planning as if the world were deterministic badly overstates what can be promised: one action on the bridge and on the shortcut, but a guarantee needs three and two. On the corridor, the plan that leaps first has the same worst case as walking (four actions) but finishes in two when the leaps land; AND-OR search found it because leap is listed first, not because it is better in the worst case, which depth-first search does not compare. The sticky door has no acyclic plan at all, since pushing might fail every time, and kicking risks breaking it, a dead end; the try-again policy pushes until the door opens, which works only if a push eventually succeeds. On the bridge the try-again policy crosses and swims back as often as needed, while the acyclic plan takes the detour. Which one is better is a question about how likely each outcome is, which these problems deliberately leave out; with probabilities it becomes an MDP.",
          "把世界当作确定的来规划，会严重高估能保证的结果：桥和捷径上只要一个动作，但要有保证分别需要三个和两个。在走廊上，先跳的计划最坏情况与步行相同（四个动作），但跳成功时两步就到；与或搜索找到它是因为跳排在前面，而不是因为它的最坏情况更好，深度优先搜索并不比较这一点。卡住的门根本没有无环计划，因为推门可能每次都失败，而踢门可能把门踢坏，那是死路；再试一次策略一直推到门开，这只有在推门最终会成功时才行。在桥上，再试一次策略过桥，落水就游回去再过，需要多少次就多少次，而无环计划绕道走。哪个更好取决于每个结果有多大可能，而这些问题刻意不给概率；有了概率，它就成了马尔可夫决策过程（MDP）。",
        )}
      </p>
    </div>
  );
}

/** AND-OR search for actions with several possible outcomes. */
export function AndOrLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const bridge = useMemo(() => andOrSearch(parsePreset("bridge")), []);
  const first = bridge.plan && bridge.plan.kind === "act" ? bridge.plan.action : null;
  return (
    <div className="space-y-3" data-andor-lab>
      <h3 className="font-medium">{t("When actions can go several ways: AND-OR search", "动作可能有多种结果时：与或搜索（AND-OR search）")}</h3>
      <p className="text-sm">
        {t(
          "The searches above assume each action has one known result. Here an action lists every state it might lead to, with no probabilities, and the robot finds out which happened only afterwards. A solution is then not a sequence but a conditional plan: at an OR node the robot picks one action; at the AND node below it, every possible outcome needs its own plan. Depth-first AND-OR search builds such a plan and gives up on a branch that comes back to a state already on its path, so what it returns never loops and reaches the goal within a fixed number of actions whatever happens. Some problems have no such plan; then the best available is a policy that tries again, which reaches the goal only if every outcome keeps having a chance to happen.",
          "上面的搜索假设每个动作只有一个已知结果。这里一个动作列出它可能到达的每个状态，不给概率，机器人只有在执行之后才知道发生了哪一个。于是解不再是一个序列，而是一个条件计划：在或节点（OR node），机器人选一个动作；在它下面的与节点（AND node），每个可能的结果都需要自己的计划。深度优先与或搜索构造这样的计划，并放弃回到本路径上已有状态的分支，所以它返回的计划从不循环，无论发生什么都能在固定的动作数内到达目标。有些问题没有这样的计划；那时能有的最好结果是一个再试一次的策略，它只有在每个结果始终有机会发生时才能到达目标。",
        )}
      </p>
      <AndOrExplorer />
      <Predict
        question={{
          en: "On the wobbly bridge, crossing reaches the far bank or drops the robot in the river, from which it can swim back. The detour over the hill always works but takes three actions. What does AND-OR search return?",
          zh: "在摇晃的桥上，过桥会到达对岸，或者让机器人落水，落水后可以游回来。绕过山的路总能走通，但要三个动作。与或搜索返回什么？",
        }}
        options={[
          { en: "Cross, and if it lands in the river, swim back and cross again", zh: "过桥，如果落水就游回去再过" },
          { en: "The three-action detour", zh: "三个动作的绕路" },
          { en: "Failure: crossing might never succeed", zh: "失败：过桥可能永远不成功" },
        ]}
        answer={first === "detour" ? 1 : first === "cross" ? 0 : 2}
        explanation={{
          en: "The detour. AND-OR search tries crossing first, but the river outcome leads back to the bank, a state already on the path, so that branch fails; a plan that retries could loop forever, and the search only returns plans that are guaranteed to finish. The detour has a single outcome at each step. The try-again policy, shown in the explorer for this problem, does cross, but its guarantee rests on crossing eventually succeeding.",
          zh: "三个动作的绕路。与或搜索先尝试过桥，但落水这个结果会回到河岸，而河岸已在路径上，所以这一支失败；重试的计划可能永远循环，而这个搜索只返回保证能结束的计划。绕路每一步只有一个结果。再试一次策略（在探索器里选这个问题可以看到）确实会过桥，但它的保证依赖于过桥最终会成功。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <AndOrTable />}
    </div>
  );
}
