"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { BNB_SEEDS, branchAndBound, examSchedule, type BnbMode, type BnbRow } from "@/lib/algorithms/softCsp";

/**
 * bnbTable(), recorded because enumerating every consistent assignment of the 12-variable problems takes several
 * seconds. The unit tests recompute it and compare.
 */
export const BNB_RECORDED: BnbRow[] = [
  { n: 6, all: 3209, bnb: 476, bound: 241 },
  { n: 8, all: 24446, bnb: 2558, bound: 1124 },
  { n: 10, all: 135418, bnb: 9496, bound: 5063 },
  { n: 12, all: 1031056, bnb: 90227, bound: 41550 },
];

const SCHEDULE = examSchedule();
const MODES: BnbMode[] = ["all", "bnb", "bound"];

function useNames() {
  const { t } = useT();
  return {
    mode: (m: BnbMode) => (m === "all" ? t("enumerate every schedule", "枚举每个时间表") : m === "bnb" ? t("branch and bound: cost so far", "分支定界：已有代价") : t("branch and bound: cost so far + lower bound", "分支定界：已有代价 + 下界")),
    course: (i: number) => [t("Algebra", "代数"), t("Biology", "生物"), t("Chemistry", "化学"), t("Drama", "戏剧"), t("English", "英语"), t("French", "法语")][i],
    slot: (i: number) => [t("Mon AM", "周一上午"), t("Mon PM", "周一下午"), t("Tue AM", "周二上午"), t("Tue PM", "周二下午")][i],
    pref: (label: string) =>
      ({
        algebraMorning: t("Algebra in a morning (else 2)", "代数在上午（否则 2）"),
        dramaTuesday: t("Drama on Tuesday (else 3)", "戏剧在周二（否则 3）"),
        bioChemDays: t("Biology and Chemistry on different days (else 4)", "生物与化学不在同一天（否则 4）"),
        englishAfterDrama: t("English not before Drama (else 2)", "英语不早于戏剧（否则 2）"),
        frenchSlot: t("French: Mon AM 5, Mon PM 2, Tue AM 1, Tue PM 3", "法语：周一上午 5、周一下午 2、周二上午 1、周二下午 3"),
        algebraFrenchDays: t("Algebra and French on different days (else 1)", "代数与法语不在同一天（否则 1）"),
        biologyMonday: t("Biology on Monday (else 3)", "生物在周一（否则 3）"),
        chemistryMonday: t("Chemistry on Monday (else 3)", "化学在周一（否则 3）"),
        englishMorning: t("English in a morning (else 2)", "英语在上午（否则 2）"),
      })[label] ?? label,
  };
}

/** Depth-first branch and bound on the exam schedule, event by event. */
export function BnbExplorer({ initialMode = "bound", initialStep }: { initialMode?: BnbMode; initialStep?: number }) {
  const { t } = useT();
  const names = useNames();
  const [mode, setMode] = useState<BnbMode>(initialMode);
  const res = useMemo(() => branchAndBound(SCHEDULE, mode), [mode]);
  const [step, setStep] = useState(initialStep ?? 99999);
  const at = Math.min(step, res.events.length);
  const ev = at > 0 ? res.events[at - 1] : null;
  const seen = res.events.slice(0, at);
  const pruned = seen.filter((e) => e.kind === "prune").length;
  const clashes = seen.filter((e) => e.kind === "hard").length;
  const message = (() => {
    if (!ev) return t("Nothing assigned yet; the incumbent cost is ∞.", "尚未赋值；当前最优代价为 ∞。");
    const k = ev.assignment.length - 1;
    const what = `${names.course(k)} = ${names.slot(ev.assignment[k])}`;
    const inc = Number.isFinite(ev.incumbent) ? String(ev.incumbent) : "∞";
    switch (ev.kind) {
      case "hard":
        return t(`${what} clashes with a course that shares students: skip it.`, `${what} 与有共同学生的课程冲突：跳过。`);
      case "prune":
        return t(`${what}: cost so far ${ev.g}${mode === "bound" ? ` + lower bound ${ev.h}` : ""} = ${ev.g + ev.h} ≥ incumbent ${inc}, so nothing below can be cheaper: prune.`, `${what}：已有代价 ${ev.g}${mode === "bound" ? ` + 下界 ${ev.h}` : ""} = ${ev.g + ev.h} ≥ 当前最优 ${inc}，下面不可能更便宜：剪枝。`);
      case "assign":
        return t(`${what}: cost so far ${ev.g}${mode === "bound" ? `, lower bound ${ev.h}` : ""}; incumbent ${inc}. Go deeper.`, `${what}：已有代价 ${ev.g}${mode === "bound" ? `，下界 ${ev.h}` : ""}；当前最优 ${inc}。继续深入。`);
      case "solution":
        return t(`A complete schedule with cost ${ev.g}.`, `一个完整的时间表，代价 ${ev.g}。`);
      case "best":
        return t(`New incumbent: cost ${ev.g}.`, `新的当前最优：代价 ${ev.g}。`);
    }
  })();
  const shown = ev ? ev.assignment : [];
  return (
    <div className="space-y-2 border border-line p-3" data-bnb={`${mode}|${res.bestCost}|${res.nodes}|${res.events.length}|${at}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("search", "搜索方式")}</span>
          <select
            className={selectClass}
            value={mode}
            onChange={(e) => {
              setMode(e.target.value as BnbMode);
              setStep(99999);
            }}
          >
            {MODES.map((m) => (
              <option key={m} value={m}>
                {names.mode(m)}
              </option>
            ))}
          </select>
        </label>
        <div className="w-56">
          <Slider label={t("event", "事件")} value={at} min={0} max={res.events.length} onChange={setStep} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-1 font-mono text-xs sm:grid-cols-4">
        {SCHEDULE.domain.map((_, s) => (
          <div key={s} className="border border-line p-1.5">
            <div className="text-muted">{names.slot(s)}</div>
            <div className="min-h-8">
              {shown.map((v, i) => (v === s ? <div key={i}>{names.course(i)}</div> : null))}
            </div>
          </div>
        ))}
      </div>
      <p className={`font-mono text-xs ${ev?.kind === "best" ? "text-solution" : ev?.kind === "prune" || ev?.kind === "hard" ? "text-muted" : ""}`}>{message}</p>
      <p className="text-sm">
        {t(
          `So far: ${seen.filter((e) => e.kind !== "solution" && e.kind !== "best").length} partial assignments, ${clashes} hard clashes, ${pruned} pruned by cost. In all, this search generates ${res.nodes.toLocaleString("en-US")} partial assignments, reaches ${res.solutions} complete schedule${res.solutions === 1 ? "" : "s"}, and proves that the cheapest costs ${res.bestCost}.`,
          `目前：${seen.filter((e) => e.kind !== "solution" && e.kind !== "best").length} 个部分赋值，${clashes} 次硬冲突，${pruned} 次因代价剪枝。整个搜索共生成 ${res.nodes.toLocaleString("en-US")} 个部分赋值，到达 ${res.solutions} 个完整时间表，并证明最便宜的代价为 ${res.bestCost}。`,
        )}
      </p>
      <details className="text-xs">
        <summary className="cursor-pointer font-mono text-muted">{t("hard constraints and preferences", "硬约束与偏好")}</summary>
        <p className="mt-1 font-mono">
          {t("not in the same slot", "不在同一时段")}: {SCHEDULE.hard.map(([a, b]) => `${names.course(a)}–${names.course(b)}`).join(", ")}
        </p>
        <ul className="mt-1 font-mono">
          {SCHEDULE.soft.map((c) => (
            <li key={c.label}>
              {names.pref(c.label)}
              {ev && c.scope.every((v) => v < shown.length) ? <span className="text-muted"> → {c.cost(c.scope.map((v) => shown[v]))}</span> : null}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

export function BnbTable({ rows = BNB_RECORDED }: { rows?: BnbRow[] }) {
  const { t } = useT();
  const last = rows[rows.length - 1];
  return (
    <div className="space-y-2" data-bnb-table={rows.map((r) => `${r.n}:${r.all}/${r.bnb}/${r.bound}`).join(";")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("variables", "变量数")}</th>
              <th className="pr-3 font-normal">{t("enumerate all", "全部枚举")}</th>
              <th className="pr-3 font-normal">{t("cost so far", "已有代价")}</th>
              <th className="font-normal">{t("+ lower bound", "+ 下界")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.n} className="border-t border-line">
                <td className="pr-3">{r.n}</td>
                <td className="pr-3">{r.all.toLocaleString("en-US")}</td>
                <td className="pr-3">{r.bnb.toLocaleString("en-US")}</td>
                <td>{r.bound.toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(`mean partial assignments generated over ${BNB_SEEDS} seeded random problems per row: domain 4, a "not equal" hard constraint on each pair with probability 0.25, random costs 0–3 on every variable and on 30% of the other pairs; all three find the same optimum`, `每行对 ${BNB_SEEDS} 个带种子的随机问题取平均的部分赋值数：值域 4，每对变量以 0.25 的概率有“不相等”硬约束，每个变量以及其余 30% 的变量对有 0–3 的随机代价；三种方式找到相同的最优解`)}
      </p>
      <p className="text-sm">
        {t(
          `Enumerating every schedule that satisfies the hard constraints is the only way to be sure without bounds, and it grows like the number of solutions. Branch and bound needs the same search tree, but once it holds a good incumbent it can discard whole subtrees: with 12 variables it generates ${Math.round(last.all / last.bnb)} times fewer partial assignments, and the lower bound halves that again (${last.bound.toLocaleString("en-US")}). The bound must never overestimate the remaining cost, or the search could prune the optimum; it plays the role an admissible heuristic plays in A*. Good incumbents found early prune more, which is why value-ordering heuristics matter here too.`,
          `枚举每个满足硬约束的时间表，是没有界时唯一能确定最优的办法，其代价随解的数量增长。分支定界需要同一棵搜索树，但一旦持有好的当前最优解，就能丢弃整棵子树：12 个变量时，它生成的部分赋值少 ${Math.round(last.all / last.bnb)} 倍，而下界又把它减半（${last.bound.toLocaleString("en-US")}）。下界决不能高估剩余代价，否则搜索可能剪掉最优解；它的作用相当于 A* 中的可采纳启发式。越早找到好的当前最优解，剪枝越多，所以取值顺序启发式在这里同样重要。`,
        )}
      </p>
    </div>
  );
}

/** Soft constraints and depth-first branch and bound. */
export function SoftCspLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const all = useMemo(() => branchAndBound(SCHEDULE, "all", 0), []);
  const bound = useMemo(() => branchAndBound(SCHEDULE, "bound"), []);
  const opts = [all.nodes, Math.round(all.nodes / 2), Math.round(bound.nodes / 10) * 10, 20];
  return (
    <div className="space-y-3" data-softcsp-lab>
      <p className="text-sm">
        {t(
          "Real scheduling mixes rules that must hold with preferences that merely cost something when broken. A constraint optimisation problem keeps the hard constraints and gives each soft constraint a cost; the goal is the satisfying assignment with the lowest total cost. Six exams go into four slots: courses that share students may not share a slot, and nine preferences pull in different directions, so no schedule satisfies them all. Depth-first branch and bound searches like backtracking, keeps the cheapest complete schedule found so far (the incumbent), and abandons a partial schedule as soon as its cost cannot beat it.",
          "真实的排程把必须成立的规则和违反时只是付出代价的偏好混在一起。约束优化问题保留硬约束，并给每个软约束一个代价；目标是总代价最低的满足赋值。六门考试排进四个时段：有共同学生的课程不能在同一时段，九条偏好方向各异，所以没有时间表能满足全部偏好。深度优先分支定界（depth-first branch and bound）像回溯一样搜索，保存目前找到的最便宜完整时间表（当前最优解，incumbent），一旦某个部分时间表的代价不可能胜过它就放弃。",
        )}
      </p>
      <Predict
        question={{
          en: `Enumerating every schedule that satisfies the hard constraints generates ${all.nodes.toLocaleString("en-US")} partial assignments. Roughly how many does branch and bound with a lower bound generate to find the cheapest schedule and prove it is the cheapest?`,
          zh: `枚举每个满足硬约束的时间表要生成 ${all.nodes.toLocaleString("en-US")} 个部分赋值。带下界的分支定界要找到最便宜的时间表并证明它最便宜，大约要生成多少个？`,
        }}
        options={[
          { en: `${all.nodes.toLocaleString("en-US")}: to prove optimality it must look at every schedule`, zh: `${all.nodes.toLocaleString("en-US")}：要证明最优就必须看每个时间表` },
          { en: `About ${opts[1]}`, zh: `约 ${opts[1]}` },
          { en: `About ${opts[2]}`, zh: `约 ${opts[2]}` },
          { en: "About 20: it goes straight to the best schedule", zh: "约 20：它直接找到最佳时间表" },
        ]}
        answer={2}
        explanation={{
          en: `${bound.nodes}. Proving optimality does not require looking at every schedule, only showing that every unexplored part of the tree cannot do better than the incumbent; whole subtrees are discarded at once. It still has to search: the first complete schedule it reaches costs ${bound.events.find((e) => e.kind === "best")!.g}, and it improves the incumbent ${bound.events.filter((e) => e.kind === "best").length - 1} times before reaching the optimum, ${bound.bestCost}.`,
          zh: `${bound.nodes}。证明最优不需要查看每个时间表，只需说明搜索树中每个未探索的部分都不可能比当前最优解更好；整棵子树可以一次丢弃。它仍需搜索：它到达的第一个完整时间表代价为 ${bound.events.find((e) => e.kind === "best")!.g}，在达到最优值 ${bound.bestCost} 之前，它改进了 ${bound.events.filter((e) => e.kind === "best").length - 1} 次当前最优解。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <BnbExplorer />
          <BnbTable />
        </>
      )}
    </div>
  );
}
