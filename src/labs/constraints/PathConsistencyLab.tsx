"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { pairKey, pathConsistency, pcCompareTable, PC_PROBLEM_KEYS, PC_PROBLEMS, type PcProblem, type PcTableKey } from "@/lib/algorithms/pathConsistency";

const NAMES: Record<PcTableKey, [string, string]> = {
  triangle: ["Triangle, all different, two colours", "三角形，两两不同，两种颜色"],
  cycle5: ["Ring of five, neighbours different, two colours", "五个变量的环，相邻不同，两种颜色"],
  chain: ["X < Y < Z, values 1–4", "X < Y < Z，取值 1–4"],
  k4: ["Four regions all adjacent, three colours", "四个两两相邻的区域，三种颜色"],
  queens4: ["4-queens", "4 皇后"],
  australia: ["Australia map, three colours", "澳大利亚地图，三种颜色"],
  queens5: ["5-queens", "5 皇后"],
};

const pairText = ([a, b]: [string, string]) => `(${a},${b})`;

/** Step through PC-2 on one small problem, with every relation's allowed pairs. */
export function PcExplorer({ initialProblem = "cycle5", initialStep }: { initialProblem?: PcProblem; initialStep?: number }) {
  const { t } = useT();
  const [key, setKey] = useState<PcProblem>(initialProblem);
  const csp = useMemo(() => PC_PROBLEMS[key](), [key]);
  const run = useMemo(() => pathConsistency(csp), [csp]);
  const [step, setStep] = useState(initialStep ?? 1);
  const at = Math.min(step, run.revisions.length);
  const gone = new Set<string>();
  for (const r of run.revisions.slice(0, at)) for (const [a, b] of r.removed) gone.add(`${pairKey(...r.pair)}:${a},${b}`);
  const cur = at > 0 ? run.revisions[at - 1] : null;
  const curKey = cur ? pairKey(...cur.pair) : "";
  const keys = Object.keys(run.initial);
  const sizes = keys.map((k) => run.initial[k].filter(([a, b]) => !gone.has(`${k}:${a},${b}`)).length);
  const done = at === run.revisions.length;
  return (
    <div className="space-y-2 border border-line p-3" data-pc={`${key}|${at}/${run.revisions.length}|${sizes.join(",")}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5">
          <span className="font-mono text-muted">{t("problem", "问题")}</span>
          <select className={`${selectClass} max-w-full`} value={key} onChange={(e) => (setKey(e.target.value as PcProblem), setStep(1))}>
            {PC_PROBLEM_KEYS.map((k) => (
              <option key={k} value={k}>
                {t(...NAMES[k])}
              </option>
            ))}
          </select>
        </label>
        <div className="w-56">
          <Slider label={t("after revision", "执行到第几次修订后")} value={at} min={0} max={run.revisions.length} onChange={setStep} />
        </div>
      </div>
      <p className="text-sm">
        {!cur
          ? t(
              `Every pair of the ${csp.variables.length} variables gets a relation, ${keys.length} in all; a pair with no constraint starts with every combination of values. The queue holds each relation once for every third variable it can be revised through.`,
              `${csp.variables.length} 个变量的每一对都有一个关系，共 ${keys.length} 个；没有约束的一对一开始允许所有取值组合。队列里每个关系对每个可以经过的第三个变量各出现一次。`,
            )
          : cur.removed.length === 0
            ? t(
                `Revise R(${cur.pair.join(",")}) through ${cur.via}: every allowed pair has a value of ${cur.via} that agrees with both, so nothing changes (${cur.checks} checks).`,
                `经过 ${cur.via} 修订 R(${cur.pair.join(",")})：每个允许的值对都有一个与两者都相容的 ${cur.via} 取值，没有变化（${cur.checks} 次检查）。`,
              )
            : t(
                `Revise R(${cur.pair.join(",")}) through ${cur.via}: remove ${cur.removed.map(pairText).join(" ")}, which no value of ${cur.via} agrees with${cur.left === 0 ? ". The relation is empty: no pair of values for these two variables can be part of a solution, so there is none." : `; ${cur.queued} revisions that read this relation join the queue (${cur.queue} waiting).`} (${cur.checks} checks)`,
                `经过 ${cur.via} 修订 R(${cur.pair.join(",")})：删去 ${cur.removed.map(pairText).join(" ")}，没有任何 ${cur.via} 的取值与它们相容${cur.left === 0 ? "。关系变空：这两个变量的任何取值对都不可能出现在解中，所以无解。" : `；读取这个关系的 ${cur.queued} 次修订加入队列（共 ${cur.queue} 个等待）。`}（${cur.checks} 次检查）`,
              )}
      </p>
      <div className="max-w-full overflow-x-auto">
        <table className="font-mono text-[11.5px]">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">{t("relation", "关系")}</th>
              <th className="pr-3 font-normal">{t("allowed pairs", "允许的值对")}</th>
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => {
              const [x, y] = k.split("|");
              const hot = k === curKey;
              return (
                <tr key={k} className={`border-t border-line align-top ${hot ? "bg-accent/10" : ""}`}>
                  <td className="whitespace-nowrap pr-3">
                    R({x},{y})
                  </td>
                  <td className="pr-3">
                    {run.initial[k].map((p) => {
                      const id = `${k}:${p[0]},${p[1]}`;
                      const justGone = hot && cur!.removed.some(([a, b]) => a === p[0] && b === p[1]);
                      if (gone.has(id) && !justGone) return null;
                      return (
                        <span key={id} className={`mr-1.5 inline-block ${justGone ? "text-[var(--warning)] line-through" : ""}`}>
                          {pairText(p)}
                        </span>
                      );
                    })}
                    {run.initial[k].every(([a, b]) => gone.has(`${k}:${a},${b}`) && !(hot && cur!.removed.some(([p, q]) => p === a && q === b))) && <span className="text-[var(--warning)]">∅</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {done && (
        <p className="text-sm" data-pc-verdict={run.wipeout ? "empty" : "consistent"}>
          {run.wipeout
            ? t(`Stopped after ${run.revisions.length} revisions and ${run.checks} checks: R(${run.wipeout.join(",")}) is empty, which proves there is no solution. AC-3 removes nothing from this problem.`, `${run.revisions.length} 次修订、${run.checks} 次检查后停止：R(${run.wipeout.join(",")}) 为空，证明无解。AC-3 在这个问题上什么都删不掉。`)
            : t(
                `The queue is empty after ${run.revisions.length} revisions and ${run.checks} checks: every allowed pair extends to every third variable. Values left: ${csp.variables.map((v) => `${v} {${run.domains[v].join(",")}}`).join(", ")}.`,
                `${run.revisions.length} 次修订、${run.checks} 次检查后队列为空：每个允许的值对都能扩展到任意第三个变量。剩下的取值：${csp.variables.map((v) => `${v} {${run.domains[v].join(",")}}`).join("，")}。`,
              )}
        </p>
      )}
    </div>
  );
}

/** What arc consistency and path consistency remove on seven problems. */
export function PcCompareTable() {
  const { t } = useT();
  const rows = pcCompareTable();
  return (
    <div className="space-y-2" data-pc-table={rows.map((r) => `${r.key}:${r.acRemoved}/${r.pcPairsRemoved}/${r.pcValuesRemoved}/${r.pcWipeout ? 1 : 0}/${r.solutions}`).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("problem", "问题")}</th>
              <th className="pr-3 font-normal">{t("AC-3: values removed", "AC-3：删去的值")}</th>
              <th className="pr-3 font-normal">{t("PC-2: pairs removed", "PC-2：删去的值对")}</th>
              <th className="pr-3 font-normal">{t("PC-2: values left out", "PC-2：落选的值")}</th>
              <th className="pr-3 font-normal">{t("revisions / checks", "修订 / 检查")}</th>
              <th className="font-normal">{t("solutions", "解的个数")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-t border-line">
                <td className="pr-3">{t(...NAMES[r.key as PcTableKey])}</td>
                <td className="pr-3">{r.acWipeout ? t("empty domain", "域被清空") : r.acRemoved}</td>
                <td className="pr-3">{r.pcWipeout ? t("empty relation", "关系变空") : `${r.pcPairsRemoved} / ${r.pcPairsStart}`}</td>
                <td className="pr-3">{r.pcWipeout ? t("all", "全部") : r.pcValuesRemoved}</td>
                <td className="pr-3">
                  {r.revisions} / {r.checks.toLocaleString("en-US")}
                </td>
                <td>{r.solutions}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "AC-3 and PC-2 each start from the original domains; pairs counted over every pair of variables, constrained or not; values left out = values that no longer appear in some relation; solutions counted by exhaustive backtracking",
          "AC-3 与 PC-2 都从原始值域开始；值对按所有变量对计数，无论是否有约束；落选的值 = 不再出现在某个关系中的值；解的个数由穷举回溯得到",
        )}
      </p>
      <p className="text-sm">
        {t(
          "Path consistency is strictly stronger than arc consistency: on the triangle and the ring of five with two colours AC-3 removes nothing, while PC-2 empties a relation and proves there is no colouring. On 4-queens AC-3 removes nothing and PC-2 leaves exactly the pairs of the two solutions, so every remaining value is part of one. But it is not a decision procedure. Four mutually adjacent regions cannot get three colours, and PC-2 removes nothing, because any two different colours leave a third for any third region; seeing the contradiction needs all four regions at once (4-consistency). It also costs more: it keeps a relation for every pair of variables, constrained or not, and its revisions cost O(d³) each against AC-3's O(d²), so it is used on small, tightly constrained problems such as temporal reasoning, not as a default step before search.",
          "路径一致性严格强于弧一致性：在两种颜色的三角形和五个变量的环上，AC-3 什么都删不掉，而 PC-2 使某个关系变空，证明无法着色。在 4 皇后上，AC-3 什么都删不掉，PC-2 只留下两个解中的值对，所以剩下的每个值都属于某个解。但它不是判定过程。四个两两相邻的区域无法用三种颜色着色，而 PC-2 什么都删不掉，因为任意两种不同的颜色都给任意第三个区域留下第三种颜色；要看出矛盾需要同时考虑四个区域（4-一致性, 4-consistency）。它的代价也更高：它为每一对变量保存一个关系，无论是否有约束，每次修订的代价是 O(d³)，而 AC-3 是 O(d²)；所以它用于小而约束紧的问题（例如时间推理），而不是作为搜索前的默认步骤。",
        )}
      </p>
    </div>
  );
}

/** Path consistency: tightening pairs of values through a third variable. */
export function PathConsistencyLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="space-y-3 border border-line p-3" data-pc-lab>
      <p className="text-sm">
        {t(
          "Arc consistency asks whether each value of one variable has a partner in a neighbour. Path consistency asks the same of pairs: an allowed pair (a, b) for X and Y must extend to every third variable Z, with some value c that R(X,Z) allows with a and R(Z,Y) allows with b. PC-2 revises R(X,Y) through Z by deleting the pairs that fail, R(X,Y) ← R(X,Y) ∩ (R(X,Z) ∘ R(Z,Y)), and when a relation shrinks it queues every revision that reads that relation. Pairs of variables with no constraint get a relation too, so path consistency can discover constraints that were never stated, such as X < Z − 1 from X < Y and Y < Z.",
          "弧一致性问的是：一个变量的每个值在邻居中有没有搭档。路径一致性（path consistency）对值对问同样的问题：X 与 Y 的一个允许值对 (a, b) 必须能扩展到每个第三个变量 Z，即存在某个值 c，使 R(X,Z) 允许它与 a 同时出现，R(Z,Y) 允许它与 b 同时出现。PC-2 经过 Z 修订 R(X,Y)，删去不满足的值对，R(X,Y) ← R(X,Y) ∩ (R(X,Z) ∘ R(Z,Y))；某个关系变小时，把读取这个关系的所有修订放入队列。没有约束的变量对也有一个关系，所以路径一致性能发现从未写出的约束，例如由 X < Y 与 Y < Z 得出 X < Z − 1。",
        )}
      </p>
      <PcExplorer />
      <Predict
        question={{
          en: "Four regions are all adjacent to each other and get three colours, so no colouring exists. AC-3 removes nothing. What does path consistency do?",
          zh: "四个区域两两相邻，可用三种颜色，所以不存在着色方案。AC-3 什么都删不掉。路径一致性会怎样？",
        }}
        options={[
          { en: "Empties a relation, proving there is no colouring", zh: "使某个关系变空，证明无法着色" },
          { en: "Removes some pairs without emptying a relation", zh: "删去一些值对，但没有关系变空" },
          { en: "Removes nothing at all", zh: "什么都删不掉" },
          { en: "Leaves only the pairs of colourings", zh: "只留下着色方案中的值对" },
        ]}
        answer={2}
        explanation={{
          en: "Nothing. Any pair of different colours for two regions leaves the third colour for any third region, and that colour differs from both, so every pair passes every revision (12 revisions, 144 checks, nothing removed). The contradiction only shows when all four regions are considered together. Path consistency proves unsatisfiability for the triangle with two colours, not for this one.",
          zh: "什么都删不掉。两个区域的任意一对不同颜色，都给任意第三个区域留下第三种颜色，而它与两者都不同，所以每个值对都通过每次修订（12 次修订、144 次检查，没有删除）。只有同时考虑全部四个区域时矛盾才会出现。路径一致性能证明两种颜色的三角形无解，却不能证明这个无解。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <PcCompareTable />}
    </div>
  );
}
