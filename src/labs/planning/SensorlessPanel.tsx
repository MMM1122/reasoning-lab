"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { sensorlessBfs, unpack, VAC_SIZES, worstObservableLength, type StartKnowledge, type VacAction, type VacState } from "@/lib/algorithms/sensorless";

type Knowledge = "none" | "pos" | "dirt";
const KNOWLEDGE: Knowledge[] = ["none", "pos", "dirt"];
const SHOWN = 12;
const ZH_ACTION: Record<VacAction, string> = { Left: "左移（Left）", Right: "右移（Right）", Suck: "吸尘（Suck）" };

const toStart = (n: number, k: Knowledge): StartKnowledge => (k === "pos" ? { pos: 0, dirt: null } : k === "dirt" ? { pos: null, dirt: (1 << n) - 1 } : { pos: null, dirt: null });

function useNames() {
  const { t } = useT();
  return {
    knowledge: (k: Knowledge) => (k === "none" ? t("nothing known", "一无所知") : k === "pos" ? t("robot known to be in square 1", "已知机器人在第 1 格") : t("every square known to be dirty", "已知每格都脏")),
    short: (k: Knowledge) => (k === "none" ? t("nothing", "一无所知") : k === "pos" ? t("in square 1", "在第 1 格") : t("all dirty", "每格都脏")),
    action: (a: VacAction) => (a === "Left" ? t("Left", "左移（Left）") : a === "Right" ? t("Right", "右移（Right）") : t("Suck", "吸尘（Suck）")),
  };
}

/** One physical state drawn as a row of squares: shaded when dirty, a dot where the robot is. */
function StateRow({ n, s }: { n: number; s: VacState }) {
  const { pos, dirt } = unpack(n, s);
  return (
    <span className="inline-flex gap-px border border-line p-px">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className={`flex h-4 w-4 items-center justify-center text-[10px] leading-none ${dirt & (1 << i) ? "bg-[color-mix(in_srgb,var(--warning)_45%,var(--surface))]" : "bg-surface"}`}>
          {i === pos ? "●" : ""}
        </span>
      ))}
    </span>
  );
}

/** Sensorless planning for a vacuum robot: breadth-first search over belief states. */
export function SensorlessPanel() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const three = useMemo(() => sensorlessBfs(3, toStart(3, "none")), []);
  const len3 = three.plan!.length;
  return (
    <div className="space-y-3 border border-line p-3" data-sensorless-lab>
      <h3 className="font-medium">{t("Planning without sensors: search over belief states", "没有传感器的规划：在信念状态上搜索")}</h3>
      <p className="text-sm">
        {t(
          "A vacuum robot in a corridor of squares can move Left, move Right or Suck, and each action does exactly what it says; but it has no sensors, so it does not know where it is or which squares are dirty. A plan must work from every state it might be in. So the search runs over belief states, the sets of physical states consistent with what the robot knows: applying an action to a belief gives the set of results of applying it to each member, and a belief is a goal when every member is clean. Moving into the end wall does nothing, which is what lets a sensorless robot learn where it is.",
          "走廊里的吸尘机器人可以左移、右移或吸尘，每个动作都完全按说的执行；但它没有传感器，不知道自己在哪、哪些格子脏。规划必须从它可能处于的每个状态出发都有效。所以搜索在信念状态（belief state）上进行，即与机器人所知相符的物理状态集合：对一个信念施加动作，得到对其中每个成员施加动作的结果集合；当每个成员都干净时，这个信念就是目标。撞到尽头的墙什么也不做，正是这一点让没有传感器的机器人得知自己在哪里。",
        )}
      </p>
      <SensorlessRun />
      <Predict
        question={{
          en: "Three squares, and the robot knows nothing about where it is or where the dirt is. How many actions does the shortest plan that is guaranteed to clean every square take?",
          zh: "三个格子，机器人对自己的位置和脏污位置一无所知。保证清洁每一格的最短规划需要多少个动作？",
        }}
        options={[
          { en: "3: suck once per square", zh: "3：每格吸一次" },
          { en: "5", zh: "5" },
          { en: "7", zh: "7" },
          { en: "No plan can guarantee it without sensors", zh: "没有传感器就无法保证" },
        ]}
        answer={len3 === 3 ? 0 : len3 === 5 ? 1 : len3 === 7 ? 2 : 3}
        explanation={{
          en: `${len3}: ${three.plan!.join(", ")}. Two moves Left put the robot in square 1 whatever its start, shrinking the belief from 24 states to 8; then it sucks and moves right square by square. In general a corridor of n squares needs n − 1 moves to localise, n sucks and n − 1 moves between them: 3n − 2. A robot that could see would need at most ${worstObservableLength(3, { pos: null, dirt: null })} actions from its worst start.`,
          zh: `${len3}：${three.plan!.map((a) => ZH_ACTION[a]).join("、")}。两次左移无论从哪出发都把机器人带到第 1 格，信念从 24 个状态缩小到 8 个；然后它逐格吸尘并右移。一般来说 n 格的走廊需要 n − 1 次移动来定位、n 次吸尘和其间的 n − 1 次移动：共 3n − 2。能看见的机器人从最坏的起点出发最多只需 ${worstObservableLength(3, { pos: null, dirt: null })} 个动作。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <SensorlessTable />}
    </div>
  );
}

/** One sensorless plan: step through it and watch the belief shrink. */
export function SensorlessRun({ initialN = 2, initialK = "none" }: { initialN?: number; initialK?: Knowledge }) {
  const { t } = useT();
  const names = useNames();
  const [n, setN] = useState(initialN);
  const [k, setK] = useState<Knowledge>(initialK);
  const [step, setStep] = useState(0);
  const res = useMemo(() => sensorlessBfs(n, toStart(n, k)), [n, k]);
  const plan = res.plan ?? [];
  const at = Math.min(step, plan.length);
  const belief = res.beliefs[at];
  return (
    <div className="space-y-2 border border-line p-3" data-sensorless={`${n}|${k}|${plan.length}|${res.beliefs.map((b) => b.length).join(",")}|${at}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <div className="w-32">
          <Slider label={t("squares", "格数")} value={n} min={2} max={5} onChange={(v) => (setN(v), setStep(0))} />
        </div>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("start knowledge", "初始所知")}</span>
          <select className={selectClass} value={k} onChange={(e) => (setK(e.target.value as Knowledge), setStep(0))}>
            {KNOWLEDGE.map((x) => (
              <option key={x} value={x}>
                {names.knowledge(x)}
              </option>
            ))}
          </select>
        </label>
        <div className="w-44">
          <Slider label={t("after step", "执行到第几步后")} value={at} min={0} max={plan.length} onChange={setStep} />
        </div>
      </div>
      <p className="font-mono text-xs">
        {t("plan", "规划")}:{" "}
        {plan.map((a, i) => (
          <span key={i} className={i < at ? "text-accent" : "text-muted"}>
            {names.action(a)}
            {i < plan.length - 1 ? " → " : ""}
          </span>
        ))}
      </p>
      <div className="flex flex-wrap gap-1.5" role="img" aria-label={t(`Belief state after ${at} steps: ${belief.length} possible states`, `第 ${at} 步后的信念状态：${belief.length} 个可能状态`)}>
        {belief.slice(0, SHOWN).map((s) => (
          <StateRow key={s} n={n} s={s} />
        ))}
        {belief.length > SHOWN && <span className="font-mono text-xs text-muted">{t(`+${belief.length - SHOWN} more`, `另有 ${belief.length - SHOWN} 个`)}</span>}
      </div>
      <p className="font-mono text-[11px] text-muted">{t("each box row is one possible state: shaded squares are dirty, ● is the robot", "每排方格是一个可能状态：阴影格是脏的，● 是机器人")}</p>
      <p className="text-sm">
        {t(
          `After ${at} of ${plan.length} actions the robot could be in any of ${belief.length} state${belief.length === 1 ? "" : "s"}${at === plan.length ? ", all of them clean" : ""}. The belief sizes along the plan are ${res.beliefs.map((b) => b.length).join(", ")}; the search generated ${res.generated.toLocaleString("en-US")} distinct belief states, against ${n * (1 << n)} physical states.`,
          `执行 ${plan.length} 个动作中的 ${at} 个后，机器人可能处于 ${belief.length} 个状态中的任何一个${at === plan.length ? "，而且全都干净" : ""}。沿规划的信念大小依次为 ${res.beliefs.map((b) => b.length).join("、")}；搜索共生成 ${res.generated.toLocaleString("en-US")} 个不同的信念状态，而物理状态只有 ${n * (1 << n)} 个。`,
        )}
      </p>
    </div>
  );
}

/** Plan lengths and search effort for 2 to 5 squares under each kind of start knowledge. */
export function SensorlessTable() {
  const { t } = useT();
  const names = useNames();
  const rows = useMemo(() => VAC_SIZES.flatMap((n) => KNOWLEDGE.map((k) => ({ n, k, r: sensorlessBfs(n, toStart(n, k)), obs: worstObservableLength(n, toStart(n, k)) }))), []);
  return (
    <div className="space-y-2" data-sensorless-table={rows.map((x) => `${x.n}${x.k[0]}:${x.r.plan!.length}/${x.obs}/${x.r.generated}`).join(";")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">n</th>
              <th className="pr-3 font-normal">{t("known at start", "初始所知")}</th>
              <th className="pr-3 font-normal">{t("plan: blind / seeing", "规划：无传感器 / 能看见")}</th>
              <th className="font-normal">{t("beliefs / states", "信念 / 物理状态")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={`${x.n}${x.k}`} className="border-t border-line">
                <td className="pr-3">{x.n}</td>
                <td className="pr-3">{names.short(x.k)}</td>
                <td className="pr-3">
                  {x.r.plan!.length} / {x.obs}
                </td>
                <td>
                  {x.r.generated.toLocaleString("en-US")} / {x.n * (1 << x.n)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "n = squares; blind = shortest sensorless plan; seeing = longest optimal plan from any single start for a robot that can see; beliefs = belief states the search generated; states = physical states n·2ⁿ",
          "n = 格数；无传感器 = 最短的无传感器规划；能看见 = 能看见的机器人从任一起点出发的最优规划中最长的那个；信念 = 搜索生成的信念状态数；物理状态 = n·2ⁿ",
        )}
      </p>
      <p className="text-sm">
        {t(
          "Not knowing the robot's square costs the moves that localise it; knowing that every square is dirty does not shorten the plan at all, because the robot still has to visit every square in case it is dirty. The price of planning without sensors shows in the search too: a belief state is a set of physical states, so there can be up to 2^(n·2ⁿ) of them, and the number the search generates grows much faster than the number of physical states (with 5 squares and nothing known, 2,678 against 160). Sensing (contingent planning) or partial observability with probabilities (POMDPs) trade that blow-up for other costs.",
          "不知道机器人所在的格子，要多付出定位所需的移动；知道每格都脏则完全不能缩短规划，因为机器人仍然必须走遍每一格，以防它脏。无传感器规划的代价也体现在搜索上：一个信念状态是物理状态的集合，所以最多可能有 2^(n·2ⁿ) 个，搜索生成的信念数量也比物理状态数量增长得快得多（5 格且一无所知时，2,678 对 160）。感知（条件规划，contingent planning）或带概率的部分可观测（POMDP）用其他代价换取这种爆炸。",
        )}
      </p>
    </div>
  );
}
