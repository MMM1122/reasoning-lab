"use client";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { nQueens, type CSP } from "@/lib/algorithms/csp";
import { RANDOM_CSP, RANDOM_SEEDS, randomBinaryCsp, solveOrdered, thrashExample, type JumpResult, type JumpRow } from "@/lib/algorithms/backjump";

/** [label, bt nodes, bt checks, bt backtracks, cbj nodes, cbj checks, cbj backtracks, cbj skipped], recomputed by a unit test */
const RAW: [string, number, number, number, number, number, number, number][] = [
  ["4", 26, 36, 4, 26, 36, 4, 0], ["6", 171, 355, 25, 161, 334, 21, 4], ["8", 876, 2438, 105, 765, 2142, 81, 18], ["10", 975, 3172, 92, 881, 2872, 71, 18], ["12", 3066, 11755, 249, 2586, 9956, 177, 55], ["14", 26495, 119080, 1885, 22860, 102829, 1399, 373],
  ["s1", 314, 716, 46, 89, 216, 5, 9], ["s2", 37, 81, 0, 37, 81, 0, 0], ["s3", 138, 331, 15, 59, 138, 1, 2], ["s4", 12403, 27971, 2058, 119, 310, 6, 11], ["s5", 9728, 26588, 1613, 187, 531, 14, 24],
  ["s6", 147, 455, 18, 73, 210, 4, 4], ["s7", 46, 110, 0, 46, 110, 0, 0], ["s8", 46625, 151750, 7764, 208, 626, 11, 38], ["s9", 41, 126, 0, 41, 126, 0, 0], ["s10", 1600, 4091, 259, 92, 223, 5, 7],
  ["s11", 7667, 21497, 1270, 96, 285, 3, 14], ["s12", 1383, 3252, 220, 236, 551, 20, 23], ["s13", 194720, 452989, 32445, 212, 500, 10, 50], ["s14", 79050, 191798, 13168, 148, 366, 7, 29], ["s15", 1102, 2669, 177, 94, 225, 5, 9],
  ["s16", 46, 134, 1, 46, 134, 1, 0], ["s17", 3243, 8708, 533, 109, 256, 5, 13], ["s18", 115043, 260038, 19164, 1866, 4304, 135, 330], ["s19", 5895, 14501, 975, 106, 289, 4, 15], ["s20", 621393, 1916831, 103557, 4030, 11488, 297, 864],
];
const toRow = ([label, a, b, c, d, e, f, g]: (typeof RAW)[number]): JumpRow => ({ label, bt: { nodes: a, checks: b, backtracks: c }, cbj: { nodes: d, checks: e, backtracks: f, skipped: g } });
export const JUMP_RECORDED = { queens: RAW.filter((r) => !r[0].startsWith("s")).map(toRow), random: RAW.filter((r) => r[0].startsWith("s")).map(toRow) };

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const fmt = (x: number) => x.toLocaleString("en-US");
const randomTotals = () => {
  const r = JUMP_RECORDED.random;
  const bt = sum(r.map((x) => x.bt.nodes));
  const cbj = sum(r.map((x) => x.cbj.nodes));
  return { bt, cbj, ratio: bt / cbj, medianRatio: median(r.map((x) => x.bt.nodes / x.cbj.nodes)), same: r.filter((x) => x.bt.nodes === x.cbj.nodes).length };
};
const queensTotals = () => {
  const q = JUMP_RECORDED.queens.find((x) => x.label === "14")!;
  return { bt: q.bt.nodes, cbj: q.cbj.nodes, saved: 1 - q.cbj.nodes / q.bt.nodes };
};

/** Conflict-directed backjumping beside chronological backtracking, with a trace explorer and, behind a prediction, a table. */
export function BackjumpLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const rt = randomTotals();
  const qt = queensTotals();
  return (
    <div className="space-y-3" data-backjump-lab>
      <p className="text-sm">
        {t(
          "Plain backtracking goes back one variable when it reaches a dead end, even when that variable had nothing to do with the failure. It then tries every remaining value of the innocent variable, and of every variable between, before it reaches the real cause: this is called thrashing. Conflict-directed backjumping keeps, for each variable, a conflict set: the earlier variables whose values ruled out one of its values. When a variable runs out of values, the search jumps straight back to the latest variable in that set, and hands the rest of the set on to it, since those variables are now also to blame for the failure further down. Both methods here use the same variable order and try values in the same order, so they find the same first solution; backjumping only skips work that could not have helped.",
          "普通回溯在遇到死路时退回一个变量，即使那个变量与失败毫无关系。它接着尝试这个无辜变量以及中间每个变量的所有剩余取值，然后才回到真正的原因：这叫做抖动（thrashing）。冲突导向回跳（conflict-directed backjumping）为每个变量保存一个冲突集（conflict set）：那些取值排除了它某个取值的较早变量。当一个变量的取值用尽时，搜索直接跳回该集合中最近的变量，并把集合中其余变量交给它，因为它们现在也对更下层的失败负有责任。这里两种方法使用同样的变量顺序、按同样顺序尝试取值，所以找到同一个首个解；回跳只跳过不可能有帮助的工作。",
        )}
      </p>
      <JumpExplorer />
      <Predict
        question={{
          en: `${RANDOM_SEEDS} seeded random problems: ${RANDOM_CSP.n} variables with 6 values each, about ${Math.round(RANDOM_CSP.density * 100)}% of variable pairs constrained. Summed over all ${RANDOM_SEEDS}, how do the assignments tried compare?`,
          zh: `${RANDOM_SEEDS} 个带种子的随机问题：${RANDOM_CSP.n} 个变量，每个 6 个取值，约 ${Math.round(RANDOM_CSP.density * 100)}% 的变量对之间有约束。把 ${RANDOM_SEEDS} 个问题加总，两种方法尝试的赋值次数相比如何？`,
        }}
        options={[
          { en: "About the same: both explore the same tree", zh: "差不多：两者探索同一棵树" },
          { en: "Backjumping tries about half as many", zh: "回跳尝试的约为一半" },
          { en: "Backjumping tries over 100 times fewer", zh: "回跳尝试的少 100 倍以上" },
        ]}
        answer={rt.ratio > 100 ? 2 : rt.ratio > 1.5 ? 1 : 0}
        explanation={{
          en: `${fmt(rt.bt)} assignments for backtracking against ${fmt(rt.cbj)} for backjumping, ${Math.round(rt.ratio)} times fewer. The total is dominated by a few seeds where backtracking thrashed for hundreds of thousands of assignments; the median seed saves a factor of ${rt.medianRatio.toFixed(1)}, and on ${rt.same} seeds neither method ever went back far enough to differ. On n-queens the saving is small (${Math.round(qt.saved * 100)}% at 14 queens): every pair of queens is constrained, so the conflict set nearly always contains the variable just before, and the jump usually lands where backtracking would have gone anyway.`,
          zh: `回溯 ${fmt(rt.bt)} 次赋值，回跳 ${fmt(rt.cbj)} 次，少 ${Math.round(rt.ratio)} 倍。总数主要来自少数几个种子，回溯在那里抖动了几十万次赋值；中位数种子节省 ${rt.medianRatio.toFixed(1)} 倍，另有 ${rt.same} 个种子上两种方法从未退回到足以产生差别的地步。在 n 皇后上节省很少（14 皇后时 ${Math.round(qt.saved * 100)}%）：每对皇后之间都有约束，所以冲突集几乎总包含紧前面的变量，回跳落点通常与回溯本来会去的地方相同。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <JumpTable />
          <JumpChart />
        </>
      )}
    </div>
  );
}

type ProblemKind = "thrash" | "queens" | "random";

const jumpText = (r: JumpResult) => r.events.map((e) => `${e.from}→${e.to ?? "∅"}`).join(" ");

/** Pick a problem; both methods run on it, with their counts and first dead ends side by side. */
export function JumpExplorer({ initial = "thrash" }: { initial?: ProblemKind }) {
  const { t } = useT();
  const [kind, setKind] = useState<ProblemKind>(initial);
  const [queens, setQueens] = useState(8);
  const [seed, setSeed] = useState(1);
  const csp: CSP = useMemo(() => (kind === "thrash" ? thrashExample() : kind === "queens" ? nQueens(queens) : randomBinaryCsp(RANDOM_CSP.n, RANDOM_CSP.d, RANDOM_CSP.density, RANDOM_CSP.tightness, seed)), [kind, queens, seed]);
  const bt = useMemo(() => solveOrdered(csp, "bt", { eventLimit: 8 }), [csp]);
  const cbj = useMemo(() => solveOrdered(csp, "cbj", { eventLimit: 8 }), [csp]);
  const same = JSON.stringify(bt.solution) === JSON.stringify(cbj.solution);
  const first = cbj.events[0];
  const tag = kind === "thrash" ? "thrash" : kind === "queens" ? `queens${queens}` : `random${seed}`;
  const solution = bt.solution ? csp.variables.map((v) => `${v}=${bt.solution![v]}`).join(" ") : t("none", "无");
  return (
    <div className="space-y-2 border border-line p-3" data-backjump={`${tag}|${bt.nodes}|${cbj.nodes}|${bt.backtracks}|${cbj.backtracks}|${first ? `${first.from}>${first.to ?? "-"}` : "-"}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("problem", "问题")}</span>
          <select className={selectClass} value={kind} onChange={(e) => setKind(e.target.value as ProblemKind)}>
            <option value="thrash">{t("thrashing example (6 variables)", "抖动例子（thrashing，6 个变量）")}</option>
            <option value="queens">{t("n-queens", "n 皇后（n-queens）")}</option>
            <option value="random">{t("seeded random problem", "带种子的随机问题")}</option>
          </select>
        </label>
        {kind === "queens" && (
          <div className="w-40">
            <Slider label={t("queens", "皇后数")} value={queens} min={4} max={12} onChange={setQueens} />
          </div>
        )}
        {kind === "random" && (
          <div className="w-40">
            <Slider label={t("seed", "种子")} value={seed} min={1} max={RANDOM_SEEDS} onChange={setSeed} />
          </div>
        )}
      </div>
      {kind === "thrash" && (
        <p className="text-sm">
          {t(
            "Order A, B, C, D, E, F. A and F take 1 or 2; B to E take 1, 2 or 3 with B ≠ C, C ≠ D, D ≠ E; A ≠ F, and A = 1 also forbids F = 2. With A = 1 the last variable F has no value, but only A is to blame.",
            "顺序为 A、B、C、D、E、F。A 和 F 取 1 或 2；B 到 E 取 1、2 或 3，且 B ≠ C、C ≠ D、D ≠ E；A ≠ F，并且 A = 1 时还禁止 F = 2。A = 1 时最后的变量 F 没有可取的值，但该怪的只有 A。",
          )}
        </p>
      )}
      {kind === "random" && <p className="text-sm">{t(`${RANDOM_CSP.n} variables X1 to X${RANDOM_CSP.n} with values 1 to ${RANDOM_CSP.d}, taken in that order. Each pair of variables is constrained with probability ${RANDOM_CSP.density}, and a constrained pair forbids each pair of values with probability ${RANDOM_CSP.tightness}. The problem has ${csp.constraints.length} forbidden value pairs.`, `${RANDOM_CSP.n} 个变量 X1 到 X${RANDOM_CSP.n}，取值 1 到 ${RANDOM_CSP.d}，按此顺序处理。每对变量以概率 ${RANDOM_CSP.density} 有约束，有约束的变量对以概率 ${RANDOM_CSP.tightness} 禁止每一对取值。这个问题共有 ${csp.constraints.length} 个被禁止的取值对。`)}</p>}
      <div className="overflow-x-auto">
        <table className="min-w-max font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-4 font-normal">{t("method", "方法")}</th>
              <th className="pr-4 font-normal">{t("assignments tried", "尝试的赋值")}</th>
              <th className="pr-4 font-normal">{t("constraint checks", "约束检查")}</th>
              <th className="pr-4 font-normal">{t("dead ends", "死路")}</th>
            </tr>
          </thead>
          <tbody>
            {[
              [t("backtracking", "回溯（backtracking）"), bt],
              [t("backjumping", "回跳（backjumping）"), cbj],
            ].map(([name, r]) => (
              <tr key={name as string} className="border-t border-line align-top">
                <td className="pr-4">{name as string}</td>
                <td className="pr-4">{fmt((r as JumpResult).nodes)}</td>
                <td className="pr-4">{fmt((r as JumpResult).checks)}</td>
                <td className="pr-4">{fmt((r as JumpResult).backtracks)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-0.5 font-mono text-xs">
        <p className="text-muted">{t("first dead ends (from → to)", "前几个死路（从 → 到）")}</p>
        <p className="break-words">
          {t("backtracking", "回溯")}: {jumpText(bt) || "—"}
        </p>
        <p className="break-words">
          {t("backjumping", "回跳")}: {jumpText(cbj) || "—"}
        </p>
      </div>
      {first && (
        <p className="text-sm">
          {t(
            `Backjumping's first dead end: ${first.from} ran out of values with conflict set {${first.conflictSet.join(", ")}}, so the search went back to ${first.to ?? "nothing (no solution)"}${first.to ? `, the latest variable in that set` : ""}.`,
            `回跳的第一个死路：${first.from} 取值用尽，冲突集为 {${first.conflictSet.join(", ")}}，所以搜索退回到 ${first.to ?? "无处可退（无解）"}${first.to ? "，即该集合中最近的变量" : ""}。`,
          )}
        </p>
      )}
      <p className="text-sm">
        {t(`Solution: ${solution}. Both methods return the same solution: ${same ? "yes" : "no"}.`, `解：${solution}。两种方法返回同一个解：${same ? "是" : "否"}。`)}
      </p>
    </div>
  );
}

/** Both methods on n-queens and on the seeded random problems, from the recorded run. */
export function JumpTable() {
  const { t } = useT();
  const rt = randomTotals();
  const rows: JumpRow[] = [...JUMP_RECORDED.queens];
  return (
    <div className="space-y-2" data-backjump-table={`${rows.map((r) => `${r.label}:${r.bt.nodes}/${r.cbj.nodes}`).join(";")}|${rt.bt}/${rt.cbj}`}>
      <p className="font-mono text-[11px] text-muted">{t("each pair is backtracking / backjumping; the last column counts variables backjumping jumped over", "每对数字为 回溯 / 回跳；最后一列是回跳跳过的变量数")}</p>
      <div className="overflow-x-auto">
        <table className="min-w-max font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-4 font-normal">{t("problem", "问题")}</th>
              <th className="pr-4 font-normal">{t("assignments tried", "尝试的赋值")}</th>
              <th className="pr-4 font-normal">{t("dead ends", "死路")}</th>
              <th className="pr-4 font-normal">{t("jumped over", "跳过的变量")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t border-line">
                <td className="pr-4">{t(`${r.label} queens`, `${r.label} 皇后`)}</td>
                <td className="pr-4">{fmt(r.bt.nodes)} / {fmt(r.cbj.nodes)}</td>
                <td className="pr-4">{fmt(r.bt.backtracks)} / {fmt(r.cbj.backtracks)}</td>
                <td className="pr-4">{fmt(r.cbj.skipped)}</td>
              </tr>
            ))}
            <tr className="border-t border-line">
              <td className="pr-4">{t(`random, ${RANDOM_SEEDS} seeds (sum)`, `随机，${RANDOM_SEEDS} 个种子（总和）`)}</td>
              <td className="pr-4">{fmt(rt.bt)} / {fmt(rt.cbj)}</td>
              <td className="pr-4">{fmt(sum(JUMP_RECORDED.random.map((x) => x.bt.backtracks)))} / {fmt(sum(JUMP_RECORDED.random.map((x) => x.cbj.backtracks)))}</td>
              <td className="pr-4">{fmt(sum(JUMP_RECORDED.random.map((x) => x.cbj.skipped)))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          `How much backjumping saves depends on the structure, not on the problem's size. In n-queens every variable is constrained with every other, so a dead end almost always blames the variable just before it: 14 queens make ${fmt(JUMP_RECORDED.queens.find((x) => x.label === "14")!.cbj.backtracks)} dead ends but jump over only ${fmt(JUMP_RECORDED.queens.find((x) => x.label === "14")!.cbj.skipped)} variables in all. The random problems are sparse (each variable constrained with about ${Math.round(RANDOM_CSP.density * (RANDOM_CSP.n - 1))} others), so the culprit is often far back, and one jump replaces a long thrash. Forward checking and good variable ordering attack the same waste from the other side, by finding dead ends earlier, and they can be combined with backjumping.`,
          `回跳能节省多少取决于问题的结构，而不是规模。n 皇后中每个变量都与其他所有变量有约束，所以死路几乎总是怪到紧前面的变量：14 皇后有 ${fmt(JUMP_RECORDED.queens.find((x) => x.label === "14")!.cbj.backtracks)} 个死路，总共却只跳过 ${fmt(JUMP_RECORDED.queens.find((x) => x.label === "14")!.cbj.skipped)} 个变量。随机问题是稀疏的（每个变量约与 ${Math.round(RANDOM_CSP.density * (RANDOM_CSP.n - 1))} 个其他变量有约束），所以罪魁祸首常常在很远的前面，一次跳跃就替代了一长段抖动。前向检查（forward checking）和好的变量顺序从另一面对付同样的浪费，即更早发现死路，它们也可以与回跳结合使用。`,
        )}
      </p>
    </div>
  );
}

/** Assignments tried on each random seed under both methods, on a log scale. */
export function JumpChart() {
  const { t } = useT();
  const data = JUMP_RECORDED.random.map((r) => ({ seed: r.label.slice(1), bt: r.bt.nodes, cbj: r.cbj.nodes }));
  return (
    <figure className="space-y-1">
      <figcaption className="font-mono text-[11px] text-muted">{t("assignments tried on each random seed (log scale)", "每个随机种子上尝试的赋值次数（对数刻度）")}</figcaption>
      <div className="h-56 border border-line bg-surface/50 p-2">
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 8, right: 12, bottom: 8, left: 4 }} barGap={2} title={t("Assignments tried per seed", "每个种子尝试的赋值次数")} desc={t(`For each of the ${RANDOM_SEEDS} seeded random problems, the assignments tried by chronological backtracking and by conflict-directed backjumping, on a log scale.` + CHART_KEYS.en, `对 ${RANDOM_SEEDS} 个带种子的随机问题中的每一个，按时间顺序回溯与冲突导向回跳尝试的赋值次数，对数刻度。` + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
            <XAxis dataKey="seed" stroke="var(--muted)" fontSize={11} interval={0} label={{ value: t("seed", "种子"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis scale="log" domain={[10, 1000000]} ticks={[10, 100, 1000, 10000, 100000, 1000000]} allowDataOverflow stroke="var(--muted)" fontSize={11} tickFormatter={(v: number) => (v >= 1000000 ? "1M" : v >= 1000 ? `${v / 1000}k` : String(v))} />
            <Tooltip {...tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 11 }} itemSorter="dataKey" />
            <Bar dataKey="bt" name={t("backtracking", "回溯")} fill="var(--series-1)" radius={[2, 2, 0, 0]} />
            <Bar dataKey="cbj" name={t("backjumping", "回跳")} fill="var(--series-2)" radius={[2, 2, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
