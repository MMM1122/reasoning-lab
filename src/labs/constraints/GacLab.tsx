"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { decompose, gac, gacProblem, GAC_EXPLORE, SUDOKU_GIVENS, type GacProblemKey, type NaryConstraint, type NDomains } from "@/lib/algorithms/gac";

const NAMES: Record<GacProblemKey, [string, string]> = {
  hall3: ["X, Y in {1, 2}, Z in {1, 2, 3}, all different", "X、Y 取 {1, 2}，Z 取 {1, 2, 3}，两两不同"],
  hall5: ["Five variables, all different", "五个变量，两两不同"],
  kakuro: ["A 2 × 3 kakuro block", "2 × 3 的数和（kakuro）方块"],
  magic: ["3 × 3 magic square, lines add to 15", "3 × 3 幻方，每条线和为 15"],
  sudokuA: ["Sudoku A (23 givens)", "数独 A（23 个已知数）"],
  sudokuB: ["Sudoku B (24 givens)", "数独 B（24 个已知数）"],
};

/** [problem, values at start, left by AC on pairwise ≠, left by GAC, search nodes pairwise, search nodes GAC, revisions pairwise, revisions GAC, solutions]; recomputed by a unit test. */
export const GAC_RECORDED: [GacProblemKey, number, number, number, number, number, number, number, number][] = [
  ["hall3", 7, 7, 5, 34, 36, 6, 3, 2],
  ["hall5", 17, 17, 11, 152, 253, 20, 5, 6],
  ["kakuro", 54, 24, 18, 474, 315, 30, 12, 6],
  ["magic", 81, 81, 81, 3744, 5697, 96, 33, 8],
  ["sudokuA", 545, 217, 81, 23550, 338127, 2793, 942, 1],
  ["sudokuB", 537, 248, 81, 21829, 681937, 2504, 1043, 1],
];

const conLabel = (c: NaryConstraint, t: (en: string, zh: string) => string) =>
  c.kind === "alldiff"
    ? c.scope.length === 2
      ? `${c.scope[0]} ≠ ${c.scope[1]}`
      : t(`${c.scope.join(", ")} all different`, `${c.scope.join("、")} 两两不同`)
    : c.kind === "sum"
      ? `${c.scope.join(" + ")} = ${c.target}`
      : t(`${c.scope.join(" + ")} = ${c.target}, all different`, `${c.scope.join(" + ")} = ${c.target}，两两不同`);

const size = (d: NDomains) => Object.values(d).reduce((t, x) => t + x.length, 0);

/** Step through GAC on one small n-ary problem. */
export function GacExplorer({ initialProblem = "hall5", initialStep }: { initialProblem?: GacProblemKey; initialStep?: number }) {
  const { t } = useT();
  const [key, setKey] = useState<GacProblemKey>(initialProblem);
  const csp = useMemo(() => gacProblem(key), [key]);
  const run = useMemo(() => gac(csp), [csp]);
  const pair = useMemo(() => gac(decompose(csp)), [csp]);
  const [step, setStep] = useState(initialStep ?? 1);
  const at = Math.min(step, run.revisions.length);
  const cur = at > 0 ? run.revisions[at - 1] : null;
  const gone = new Set<string>();
  for (const r of run.revisions.slice(0, at)) for (const a of r.removed) gone.add(`${r.x}=${a}`);
  const left = csp.variables.map((v) => csp.domains[v].filter((a) => !gone.has(`${v}=${a}`)).length);
  const con = cur ? csp.constraints.find((c) => c.id === cur.c)! : null;
  const nodesSoFar = run.revisions.slice(0, at).reduce((s, r) => s + r.nodes, 0);
  return (
    <div className="space-y-2 border border-line p-3" data-gac={`${key}|${at}/${run.revisions.length}|${nodesSoFar}|${left.join(",")}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5">
          <span className="font-mono text-muted">{t("problem", "问题")}</span>
          <select className={`${selectClass} max-w-full`} value={key} onChange={(e) => (setKey(e.target.value as GacProblemKey), setStep(1))}>
            {GAC_EXPLORE.map((k) => (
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
        {!cur || !con
          ? t(
              `The queue starts with every pair of a variable and a constraint on it, ${csp.constraints.reduce((s, c) => s + c.scope.length, 0)} in all. Revising X against a constraint looks, for each value of X, for one assignment of the constraint's other variables that works with it.`,
              `队列一开始包含每一对“变量与它所在的约束”，共 ${csp.constraints.reduce((s, c) => s + c.scope.length, 0)} 对。用一个约束修订 X，就是为 X 的每个值寻找约束中其他变量的一组能与它共存的取值。`,
            )
          : t(
              `Revise ${cur.x} against “${conLabel(con, t)}” (${cur.nodes} search nodes): ${cur.supports
                .map((s) => (s.tuple ? `${cur.x} = ${s.a} is supported by (${con.scope.join(", ")}) = (${s.tuple.join(", ")})` : `${cur.x} = ${s.a} has no support`))
                .join("; ")}.${cur.removed.length ? ` Remove ${cur.removed.join(", ")}${cur.queued ? `; ${cur.queued} pairs on other constraints join the queue` : ""}.` : ""}`,
              `用“${conLabel(con, t)}”修订 ${cur.x}（${cur.nodes} 个搜索节点）：${cur.supports
                .map((s) => (s.tuple ? `${cur.x} = ${s.a} 由 (${con.scope.join(", ")}) = (${s.tuple.join(", ")}) 支持` : `${cur.x} = ${s.a} 没有支持`))
                .join("；")}。${cur.removed.length ? `删去 ${cur.removed.join("、")}${cur.queued ? `；其他约束上的 ${cur.queued} 对加入队列` : ""}。` : ""}`,
            )}
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="min-w-0 space-y-0.5 font-mono text-[11.5px]">
          <div className="text-muted">{t("domains", "定义域")}</div>
          {csp.variables.map((v) => (
            <div key={v} className={cur?.x === v ? "text-accent" : ""}>
              {v}: {"{"}
              {csp.domains[v].map((a, k) => (
                <span key={a} className={gone.has(`${v}=${a}`) ? "text-muted line-through" : ""}>
                  {k ? ", " : ""}
                  {a}
                </span>
              ))}
              {"}"}
            </div>
          ))}
        </div>
        <div className="min-w-0 space-y-0.5 font-mono text-[11.5px]">
          <div className="text-muted">{t("constraints", "约束")}</div>
          {csp.constraints.map((c) => (
            <div key={c.id} className={c.id === cur?.c ? "text-accent" : ""}>
              {conLabel(c, t)}
            </div>
          ))}
        </div>
      </div>
      <p className="font-mono text-xs">
        {t(
          `GAC: ${size(csp.domains)} values at the start, ${run.ok ? size(run.domains) : 0} left after ${run.revisions.length} revisions and ${run.nodes} search nodes. With each all-different constraint split into pairwise ≠ (sums kept whole), arc consistency leaves ${pair.ok ? size(pair.domains) : 0} after ${pair.revisions.length} revisions.`,
          `GAC：开始有 ${size(csp.domains)} 个值，经过 ${run.revisions.length} 次修订、${run.nodes} 个搜索节点后剩 ${run.ok ? size(run.domains) : 0} 个。把每个“两两不同”约束拆成成对的 ≠（和约束保持整体）后，弧一致性经过 ${pair.revisions.length} 次修订剩 ${pair.ok ? size(pair.domains) : 0} 个。`,
        )}
      </p>
    </div>
  );
}

function Grid({ domains, givens, label }: { domains: NDomains; givens: string; label: string }) {
  return (
    <figure className="min-w-0">
      <div className="grid w-fit grid-cols-9 border border-[var(--text)] font-mono text-[11px]" role="img" aria-label={label}>
        {Array.from({ length: 81 }, (_, i) => {
          const r = Math.floor(i / 9),
            c = i % 9;
          const d = domains[`r${r + 1}c${c + 1}`];
          const given = givens[i] !== ".";
          return (
            <div
              key={i}
              className={`flex h-6 w-6 items-center justify-center border-line ${c % 3 === 2 && c < 8 ? "border-r-[var(--text)]" : ""} ${r % 3 === 2 && r < 8 ? "border-b-[var(--text)]" : ""} border-r border-b ${given ? "font-semibold" : d.length === 1 ? "text-accent" : "text-[10px] text-muted"}`}
            >
              {d.length === 1 ? d[0] : `·${d.length}`}
            </div>
          );
        })}
      </div>
      <figcaption className="mt-1 text-[12px] text-muted">{label}</figcaption>
    </figure>
  );
}

/** The two sudokus after AC on pairwise ≠ and after GAC. */
export function SudokuCompare() {
  const { t } = useT();
  const [key, setKey] = useState<"sudokuA" | "sudokuB">("sudokuA");
  const csp = useMemo(() => gacProblem(key), [key]);
  const g = useMemo(() => gac(csp), [csp]);
  const p = useMemo(() => gac(decompose(csp)), [csp]);
  return (
    <div className="space-y-2 border border-line p-3" data-sudoku={`${key}|${size(p.domains)}|${size(g.domains)}`}>
      <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
        <span className="font-mono text-muted">{t("puzzle", "谜题")}</span>
        <select className={`${selectClass} w-fit max-w-full`} value={key} onChange={(e) => setKey(e.target.value as "sudokuA" | "sudokuB")}>
          {(["sudokuA", "sudokuB"] as const).map((k) => (
            <option key={k} value={k}>
              {t(...NAMES[k])}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-4">
        <Grid domains={p.domains} givens={SUDOKU_GIVENS[key]} label={t(`pairwise ≠ with arc consistency: ${size(p.domains)} candidates`, `成对 ≠ 加弧一致性：${size(p.domains)} 个候选`)} />
        <Grid domains={g.domains} givens={SUDOKU_GIVENS[key]} label={t(`GAC on the 27 all-different constraints: ${size(g.domains)} candidates`, `对 27 个两两不同约束做 GAC：${size(g.domains)} 个候选`)} />
      </div>
      <p className="text-[12px] text-muted">{t("Bold digits are givens, green digits are cells reduced to one value, ·n marks a cell with n candidates left.", "粗体数字是已知数，绿色数字是只剩一个值的格子，·n 表示还剩 n 个候选的格子。")}</p>
    </div>
  );
}

/** GAC against pairwise decomposition on every problem. */
export function GacTable() {
  const { t } = useT();
  return (
    <div className="space-y-2" data-gac-table={GAC_RECORDED.map((r) => `${r[0]}:${r[2]}/${r[3]}`).join(" ")}>
      <div className="max-w-full overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("problem", "问题")}</th>
              <th className="pr-3 font-normal">{t("values at start", "开始的值")}</th>
              <th className="pr-3 font-normal">{t("left, pairwise ≠", "剩余，成对 ≠")}</th>
              <th className="pr-3 font-normal">{t("left, GAC", "剩余，GAC")}</th>
              <th className="pr-3 font-normal">{t("search nodes (pairwise / GAC)", "搜索节点（成对 / GAC）")}</th>
              <th className="pr-3 font-normal">{t("revisions (pairwise / GAC)", "修订（成对 / GAC）")}</th>
              <th className="font-normal">{t("solutions", "解的个数")}</th>
            </tr>
          </thead>
          <tbody>
            {GAC_RECORDED.map((r) => (
              <tr key={r[0]} className="border-t border-line">
                <td className="pr-3">{t(...NAMES[r[0]])}</td>
                <td className="pr-3">{r[1]}</td>
                <td className="pr-3">{r[2]}</td>
                <td className="pr-3">{r[3]}</td>
                <td className="pr-3">
                  {r[4]} / {r[5]}
                </td>
                <td className="pr-3">
                  {r[6]} / {r[7]}
                </td>
                <td>{r[8]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          "Pairwise ≠ removes a value only when some other variable is already fixed to it. GAC on the whole all-different constraint also finds groups of k variables that share only k values between them and takes those values from everyone else: X and Y use up 1 and 2, so Z is 3; A, B and C use up 1, 2 and 3, so D is 4 and then E is 5. On both sudokus that is enough to solve the puzzle with no search at all, while pairwise ≠ leaves more than 200 candidates. Keeping a kakuro run's sum and its all-different together prunes more than keeping them apart (18 values against 24). GAC is still local, one constraint at a time: in the magic square it removes nothing, although all 8 solutions have 5 in the centre, which follows only from several lines together. Its support search is also costly, 338,127 nodes on sudoku A against 23,550 for the pairwise version; practical solvers use a dedicated all-different propagator based on bipartite matching that reaches the same domains without enumerating tuples.",
          "成对 ≠ 只有在别的变量已经固定为某个值时才删去这个值。对整个“两两不同”约束做 GAC，还能找出 k 个变量只共享 k 个值的组，把这些值从其他变量中删去：X 和 Y 用掉了 1 和 2，所以 Z 是 3；A、B、C 用掉了 1、2、3，所以 D 是 4，接着 E 是 5。在两个数独上，这已足以不经任何搜索就解出谜题，而成对 ≠ 还剩 200 多个候选。把数和一条线的和约束与两两不同约束放在一起，比分开时删得更多（18 个值对 24 个）。GAC 仍然是局部的，一次只看一个约束：在幻方中它什么也删不掉，尽管 8 个解的中心都是 5，这要几条线一起才能推出。它的支持搜索也很贵，数独 A 上用了 338,127 个节点，而成对版本只用 23,550 个；实用的求解器用基于二分图匹配的专门“两两不同”传播器，不枚举元组就能得到同样的定义域。",
        )}
      </p>
    </div>
  );
}

/** Generalised arc consistency. */
export function GacLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const a = GAC_RECORDED.find((r) => r[0] === "sudokuA")!;
  return (
    <div className="space-y-3" data-gac-lab>
      <p className="text-sm">
        {t(
          "AC-3 handles constraints on two variables. Many natural constraints involve more: all the digits in a sudoku row are different, the cells of a kakuro run add up to a clue. Generalised arc consistency (GAC) asks, for each value of each variable in such a constraint, whether some combination of values for the constraint's other variables makes it true. A value with no such combination cannot be part of any solution and is removed. Rewriting an all-different constraint as pairwise ≠ keeps the same solutions but loses pruning, because each ≠ sees only two variables.",
          "AC-3 处理两个变量上的约束。许多自然的约束涉及更多变量：数独一行中的数字两两不同，数和一条线上的格子加起来等于提示数。广义弧一致性（generalised arc consistency，GAC）对这种约束中每个变量的每个值问：约束中其他变量是否有某种取值组合能使它成立。没有这种组合的值不可能出现在任何解中，于是被删去。把“两两不同”改写成成对的 ≠ 保留同样的解，但会损失剪枝，因为每个 ≠ 只看到两个变量。",
        )}
      </p>
      <GacExplorer />
      <Predict
        question={{
          en: `On sudoku A, arc consistency on the pairwise ≠ constraints leaves ${a[2]} candidates in the 81 cells. What does GAC on the 27 all-different constraints leave?`,
          zh: `在数独 A 上，对成对 ≠ 约束做弧一致性后，81 个格子里还剩 ${a[2]} 个候选。对 27 个两两不同约束做 GAC 后剩多少？`,
        }}
        options={[
          { en: "The same: an all-different constraint is just its pairwise ≠ constraints", zh: "一样多：两两不同约束就是它的成对 ≠ 约束" },
          { en: "Fewer, but the puzzle still needs search", zh: "更少，但谜题仍需要搜索" },
          { en: "Exactly 81: one value per cell, the solution", zh: "恰好 81 个：每格一个值，就是解" },
        ]}
        answer={a[3] === 81 ? 2 : a[3] < a[2] ? 1 : 0}
        explanation={{
          en: `Exactly 81: GAC solves it outright. Both versions have the same solutions, but GAC sees each row, column and box whole and removes a value whenever the other cells cannot then be filled with different digits, which pairwise ≠ cannot see. The puzzle was built this way: givens were removed from a full grid for as long as GAC alone still solved it.`,
          zh: `恰好 81 个：GAC 直接解出了它。两个版本的解相同，但 GAC 把每行、每列、每宫作为整体，只要删掉某个值后其他格子就无法填入互不相同的数字，它就删去这个值，这是成对 ≠ 看不到的。这个谜题就是这样造出来的：从完整的盘面上逐个去掉已知数，只要 GAC 仍能单独解出就继续去掉。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <SudokuCompare />
          <GacTable />
        </>
      )}
    </div>
  );
}
