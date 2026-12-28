"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { neighborsOf } from "@/lib/algorithms/csp";
import { ac3Count, ac4, ac4Frames, ac4Problem, AC4_EXPLORE, AC4_RANDOM, counterKey, type Ac4ProblemKey } from "@/lib/algorithms/ac4";

const NAMES: Record<string, [string, string]> = {
  chain: ["A < B < C, values 1–3", "A < B < C，取值 1–3"],
  australiaWaNt: ["Australia, WA red and NT green", "澳大利亚，WA 红、NT 绿"],
  schedule: ["Course schedule, four slots", "课程排程，四个时段"],
  lt5: ["X1 < … < X5, values 1–5", "X1 < … < X5，取值 1–5"],
  queens8q1: ["8-queens with the first queen in row 1", "8 皇后，第一个皇后在第 1 行"],
  queens8: ["8-queens, nothing placed", "8 皇后，未放置"],
  lt20fwd: ["X1 < … < X20, values 1–20, constraints listed from X1", "X1 < … < X20，取值 1–20，约束从 X1 起列出"],
  lt20rev: ["the same chain, constraints listed from X20", "同一条链，约束从 X20 起列出"],
  lt40fwd: ["X1 < … < X40, values 1–40, listed from X1", "X1 < … < X40，取值 1–40，从 X1 起列出"],
  lt40rev: ["the same chain, listed from X40", "同一条链，从 X40 起列出"],
};

/** [problem, AC-3 checks, AC-3 revisions, AC-4 initial checks, AC-4 decrements, support-list entries, values removed, wipeouts, AC-4 ahead, of]; recomputed by a unit test. */
export const AC4_RECORDED: [string, number, number, number, number, number, number, number, number, number][] = [
  ["chain", 23, 5, 24, 2, 8, 6, 0, 0, 1],
  ["australiaWaNt", 37, 22, 42, 4, 26, 8, 0, 0, 1],
  ["schedule", 100, 19, 217, 9, 150, 3, 0, 0, 1],
  ["queens8q1", 427, 56, 1624, 0, 1100, 14, 0, 0, 1],
  ["queens8", 602, 56, 3584, 0, 2576, 0, 0, 0, 1],
  ["lt20fwd", 11685, 209, 7980, 1311, 2660, 380, 0, 1, 1],
  ["lt20rev", 5700, 209, 6840, 1311, 2660, 380, 0, 0, 1],
  ["lt40fwd", 145470, 819, 63960, 10621, 21320, 1560, 0, 1, 1],
  ["lt40rev", 44200, 819, 54080, 10621, 21320, 1560, 0, 0, 1],
  ["d6-t0.2", 842.4, 112.8, 4060.8, 0, 3247.1, 0, 0, 0, 20],
  ["d6-t0.4", 1221.9, 126.9, 4129.7, 37.9, 2512.9, 3.3, 0, 0, 20],
  ["d6-t0.6", 1260.7, 125.5, 2530.6, 75, 1048.4, 0, 20, 0, 20],
  ["d12-t0.2", 1792.3, 119.1, 17150.4, 0, 13681.9, 0, 0, 0, 20],
  ["d12-t0.4", 2278.9, 114.9, 16545.6, 0, 9961.2, 0, 0, 0, 20],
  ["d12-t0.6", 3690.7, 124.8, 16260.8, 53.4, 6511.8, 3.6, 0, 0, 20],
];

const rowName = (label: string, t: (en: string, zh: string) => string) => {
  if (NAMES[label]) return t(...NAMES[label]);
  const m = /^d(\d+)-t([\d.]+)$/.exec(label)!;
  return t(`random: ${AC4_RANDOM.n} variables, ${m[1]} values, density 0.3, tightness ${m[2]}`, `随机：${AC4_RANDOM.n} 个变量，${m[1]} 个取值，密度 0.3，紧度 ${m[2]}`);
};

/** Step through AC-4: the counting pass, then the queue of deleted values. */
export function Ac4Explorer({ initialProblem = "chain", initialStep }: { initialProblem?: Ac4ProblemKey; initialStep?: number }) {
  const { t } = useT();
  const [key, setKey] = useState<Ac4ProblemKey>(initialProblem);
  const { csp, start } = useMemo(() => ac4Problem(key), [key]);
  const res = useMemo(() => ac4(csp, start), [csp, start]);
  const frames = useMemo(() => ac4Frames(start, res), [start, res]);
  const a3 = useMemo(() => ac3Count(csp, start), [csp, start]);
  const [step, setStep] = useState(initialStep ?? 1);
  const at = Math.min(step, res.events.length);
  const f = frames[at];
  const ev = at > 0 ? res.events[at - 1] : null;
  const [pick, setPick] = useState<string | null>(null);
  const focus = pick && csp.variables.includes(pick) ? pick : ev ? (ev.kind === "count" ? ev.xi : ev.decrements[0]?.xi ?? ev.x) : csp.variables[0];
  const nbrs = neighborsOf(csp, focus);
  const done = at === res.events.length;
  return (
    <div className="space-y-2 border border-line p-3" data-ac4={`${key}|${at}/${res.events.length}|${f.checks}|${f.decrements}|${csp.variables.map((v) => f.domains[v].length).join(",")}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5">
          <span className="font-mono text-muted">{t("problem", "问题")}</span>
          <select className={`${selectClass} max-w-full`} value={key} onChange={(e) => (setKey(e.target.value as Ac4ProblemKey), setStep(1), setPick(null))}>
            {AC4_EXPLORE.map((k) => (
              <option key={k} value={k}>
                {t(...NAMES[k])}
              </option>
            ))}
          </select>
        </label>
        <div className="w-56">
          <Slider label={t("after event", "执行到第几个事件后")} value={at} min={0} max={res.events.length} onChange={setStep} />
        </div>
        <label className="flex min-w-0 flex-col gap-0.5">
          <span className="font-mono text-muted">{t("counters of", "查看计数器")}</span>
          <select className={selectClass} value={focus} onChange={(e) => setPick(e.target.value)}>
            {csp.variables.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-sm">
        {!ev
          ? t(
              `Initialisation visits each of the ${res.events.filter((e) => e.kind === "count").length} arcs once and checks every pair of values, counting the supports of each value instead of stopping at the first one.`,
              `初始化对 ${res.events.filter((e) => e.kind === "count").length} 条弧各访问一次，检查每一对取值，为每个值数出全部支持，而不是找到第一个就停。`,
            )
          : ev.kind === "count"
            ? t(
                `Count arc ${ev.xi} → ${ev.xj} (${ev.checks} checks): ${Object.entries(ev.counts)
                  .map(([a, n]) => `${ev.xi} = ${a} has ${n}`)
                  .join(", ")}.${ev.removed.length ? ` Counter 0: delete ${ev.removed.map((a) => `${ev.xi} = ${a}`).join(", ")} and queue ${ev.removed.length === 1 ? "it" : "them"}.` : ""}`,
                `统计弧 ${ev.xi} → ${ev.xj}（${ev.checks} 次检查）：${Object.entries(ev.counts)
                  .map(([a, n]) => `${ev.xi} = ${a} 有 ${n} 个`)
                  .join("，")}。${ev.removed.length ? `计数为 0：删去 ${ev.removed.map((a) => `${ev.xi} = ${a}`).join("、")} 并放入队列。` : ""}`,
              )
            : t(
                `Take ${ev.x} = ${ev.v} off the queue. ${ev.decrements.length ? `It supported ${ev.decrements.map((d) => `${d.xi} = ${d.a} (counter now ${d.to})`).join(", ")}.` : "No value still present relied on it."}${ev.skipped ? ` ${ev.skipped} value${ev.skipped === 1 ? " it supported was" : "s it supported were"} already deleted and skipped.` : ""}${ev.removed.length ? ` Delete ${ev.removed.map((r) => `${r.xi} = ${r.a}`).join(", ")} and queue ${ev.removed.length === 1 ? "it" : "them"}.` : ""} No constraint is checked.`,
                `从队列取出 ${ev.x} = ${ev.v}。${ev.decrements.length ? `它曾支持 ${ev.decrements.map((d) => `${d.xi} = ${d.a}（计数变为 ${d.to}）`).join("、")}。` : "仍在定义域中的值都不依赖它。"}${ev.skipped ? `它支持的 ${ev.skipped} 个值已被删去，跳过。` : ""}${ev.removed.length ? `删去 ${ev.removed.map((r) => `${r.xi} = ${r.a}`).join("、")} 并放入队列。` : ""}不检查任何约束。`,
              )}
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="min-w-0 space-y-1 font-mono text-[11.5px]">
          <div className="text-muted">{t("domains", "定义域")}</div>
          {csp.variables.map((v) => (
            <div key={v} className={v === focus ? "text-accent" : ""}>
              {v}: {"{"}
              {start[v].map((a, k) => (
                <span key={a} className={f.domains[v].includes(a) ? "" : "text-muted line-through"}>
                  {k ? ", " : ""}
                  {a}
                </span>
              ))}
              {"}"}
            </div>
          ))}
          <div className="pt-1 text-muted">
            {t("queue", "队列")}: {f.queue.length ? f.queue.map(([x, a]) => `${x}=${a}`).join(" ") : t("empty", "空")}
          </div>
        </div>
        <div className="min-w-0 max-w-full overflow-x-auto">
          <table className="font-mono text-[11.5px]" aria-label={t(`support counters of ${focus}`, `${focus} 的支持计数`)}>
            <thead>
              <tr className="text-left text-muted">
                <th className="pr-3 font-normal">{focus}</th>
                {nbrs.map((n) => (
                  <th key={n} className="pr-3 font-normal">
                    → {n}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {start[focus].map((a) => (
                <tr key={a} className={`border-t border-line ${f.domains[focus].includes(a) ? "" : "text-muted line-through"}`}>
                  <td className="pr-3">{a}</td>
                  {nbrs.map((n) => {
                    const c = f.counter[counterKey(focus, a, n)];
                    return (
                      <td key={n} className={`pr-3 ${c === 0 ? "text-err" : ""}`}>
                        {c ?? "–"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-[12px] text-muted">{t("Each cell counts the values of the neighbour that support this value (– not counted yet).", "每格是邻居中支持这个值的取值个数（– 表示尚未统计）。")}</p>
        </div>
      </div>
      <p className="font-mono text-xs">
        {t(
          `AC-4 so far: ${f.checks} checks, ${f.decrements} counter decrement${f.decrements === 1 ? "" : "s"}; it stores ${res.supportEntries} support-list entries. AC-3 on the same problem: ${a3.checks} checks over ${a3.revisions} arc revisions.`,
          `AC-4 目前：${f.checks} 次检查，${f.decrements} 次计数递减；它存储 ${res.supportEntries} 个支持表条目。同一问题上的 AC-3：${a3.revisions} 次弧修订共 ${a3.checks} 次检查。`,
        )}
      </p>
      {done && (
        <p className="text-sm">
          {res.ok
            ? t("Done: the queue is empty and every remaining value has a support on every arc. AC-3 ends with exactly the same domains, because both compute the largest arc-consistent domains, which are unique.", "完成：队列为空，剩下的每个值在每条弧上都有支持。AC-3 得到完全相同的定义域，因为两者计算的都是最大的弧一致定义域，它是唯一的。")
            : t("A domain is empty: the problem has no solution. AC-3 reaches the same verdict.", "有定义域变空：问题无解。AC-3 得到同样的结论。")}
        </p>
      )}
    </div>
  );
}

/** AC-3 against AC-4 on the lab's problems and random binary CSPs. */
export function Ac4Table() {
  const { t } = useT();
  return (
    <div className="space-y-2" data-ac4-table={AC4_RECORDED.map((r) => `${r[0]}:${r[1]}/${r[3]}+${r[4]}`).join(" ")}>
      <div className="max-w-full overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("problem", "问题")}</th>
              <th className="pr-3 font-normal">{t("AC-3 checks", "AC-3 检查")}</th>
              <th className="pr-3 font-normal">{t("AC-3 revisions", "AC-3 修订")}</th>
              <th className="pr-3 font-normal">{t("AC-4 checks", "AC-4 检查")}</th>
              <th className="pr-3 font-normal">{t("AC-4 decrements", "AC-4 递减")}</th>
              <th className="pr-3 font-normal">{t("support entries", "支持表条目")}</th>
              <th className="pr-3 font-normal">{t("values removed", "删去的值")}</th>
              <th className="pr-3 font-normal">{t("no solution", "无解")}</th>
              <th className="font-normal">{t("AC-4 cheaper", "AC-4 更省")}</th>
            </tr>
          </thead>
          <tbody>
            {AC4_RECORDED.map((r) => (
              <tr key={r[0]} className="border-t border-line">
                <td className="pr-3">{rowName(r[0], t)}</td>
                <td className="pr-3">{r[1]}</td>
                <td className="pr-3">{r[2]}</td>
                <td className="pr-3">{r[3]}</td>
                <td className="pr-3">{r[4]}</td>
                <td className="pr-3">{r[5]}</td>
                <td className="pr-3">{r[7] === r[9] ? "–" : r[6]}</td>
                <td className="pr-3">
                  {r[7]} / {r[9]}
                </td>
                <td>
                  {r[8]} / {r[9]}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `random rows: means over ${AC4_RANDOM.seeds} seeded problems; values removed is the mean over problems where no domain empties; "AC-4 cheaper" counts problems where AC-4's checks plus decrements are fewer than AC-3's checks`,
          `随机行：${AC4_RANDOM.seeds} 个带种子问题的平均；删去的值是对没有定义域变空的问题取平均；“AC-4 更省”统计 AC-4 的检查加递减少于 AC-3 检查的问题个数`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "AC-4's counting pass checks every pair of values on every arc, so it starts with e·d² checks however little there is to remove; AC-3 stops at the first support it finds and often finishes before AC-4 has finished counting. AC-4 pays off when values are removed again and again along long propagation chains: on X1 < … < X40 with the constraints listed from X1, AC-3 makes 145,470 checks against AC-4's 74,581 operations. List the same constraints from X40 and AC-3 needs only 44,200, fewer than AC-4's 64,701. AC-3's cost depends heavily on the order arcs reach its queue; AC-4's changes much less, because the order only decides which values are already deleted when an arc is counted. AC-4 also keeps every support list in memory, tens of thousands of entries on the larger problems.",
          "AC-4 的计数阶段要检查每条弧上的每一对取值，所以无论要删的值多少，它一开始就要 e·d² 次检查；AC-3 找到第一个支持就停，常常在 AC-4 还没数完时就结束了。当值沿着长的传播链被反复删除时，AC-4 才划算：在 X1 < … < X40 上、约束从 X1 起列出时，AC-3 用 145,470 次检查，而 AC-4 只用 74,581 次操作。把同样的约束从 X40 起列出，AC-3 只需 44,200 次，比 AC-4 的 64,701 次还少。AC-3 的代价在很大程度上取决于弧进入队列的次序；AC-4 的变化小得多，因为次序只决定统计一条弧时哪些值已被删去。AC-4 还要把每个支持表留在内存中，大问题上有好几万个条目。",
        )}
      </p>
    </div>
  );
}

/** AC-4: arc consistency with support counters. */
export function Ac4Lab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const fwd = AC4_RECORDED.find((r) => r[0] === "lt40fwd")!;
  const rev = AC4_RECORDED.find((r) => r[0] === "lt40rev")!;
  const depends = fwd[1] > fwd[3] + fwd[4] && rev[1] < rev[3] + rev[4];
  return (
    <div className="space-y-3" data-ac4-lab>
      <p className="text-sm">
        {t(
          "AC-3 revises a whole arc whenever a neighbouring domain shrinks, and checks values it has checked before. AC-4 does the checking once: for every value on every arc it counts how many values of the neighbour support it, and remembers which values each value supports. After that, deleting a value only decrements the counters of the values it supported; a counter that reaches zero means that value has lost its last support on that arc and is deleted in turn. The worst case drops from O(e·d³) checks for AC-3 to O(e·d²) for AC-4, where e is the number of constraints and d the domain size.",
          "AC-3 只要相邻定义域缩小就重新修订整条弧，会检查以前检查过的值。AC-4 只检查一次：对每条弧上的每个值，它数出邻居中有多少个值支持它，并记住每个值支持哪些值。之后，删去一个值只需把它所支持的值的计数减一；计数降到零说明那个值在这条弧上失去了最后的支持，也被删去。最坏情况从 AC-3 的 O(e·d³) 次检查降到 AC-4 的 O(e·d²)，其中 e 是约束个数，d 是定义域大小。",
        )}
      </p>
      <Ac4Explorer />
      <Predict
        question={{
          en: "On the chain X1 < X2 < … < X40 with values 1–40, arc consistency leaves Xi = i. Which does less work: AC-3's checks, or AC-4's checks plus counter decrements?",
          zh: "在链 X1 < X2 < … < X40（取值 1–40）上，弧一致性最后留下 Xi = i。哪个工作量更少：AC-3 的检查，还是 AC-4 的检查加计数递减？",
        }}
        options={[
          { en: "AC-4, whatever order the constraints come in", zh: "AC-4，无论约束按什么次序给出" },
          { en: "AC-3, whatever order the constraints come in", zh: "AC-3，无论约束按什么次序给出" },
          { en: "It depends on the order the constraints come in", zh: "取决于约束给出的次序" },
        ]}
        answer={depends ? 2 : 0}
        explanation={{
          en: "It depends on the order. Listed from X1, AC-3 makes 145,470 checks against AC-4's 63,960 checks + 10,621 decrements. Listed from X40, AC-3 needs 44,200 checks and wins against AC-4's 54,080 + 10,621. AC-4 never checks a pair twice, so the order moves its total much less than AC-3's.",
          zh: "取决于次序。从 X1 起列出时，AC-3 用 145,470 次检查，而 AC-4 为 63,960 次检查 + 10,621 次递减。从 X40 起列出时，AC-3 只需 44,200 次检查，胜过 AC-4 的 54,080 + 10,621。AC-4 从不重复检查同一对取值，所以次序对它总量的影响比对 AC-3 小得多。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <Ac4Table />}
    </div>
  );
}
