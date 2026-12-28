"use client";
import { useEffect, useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CUTSET_FEWER_RECORDED, cutsetComparison, solveTree, TREE_PROBLEMS, type CutsetRow, type TreeResult } from "@/lib/algorithms/cspTree";
import type { CSP } from "@/lib/algorithms/csp";

const PROBLEM_NAMES: Record<keyof typeof TREE_PROBLEMS, [string, string]> = {
  chain: ["Ordering chain X1 < X2 < X3 < X4, values 1–4", "顺序链 X1 < X2 < X3 < X4，取值 1–4"],
  noSA: ["Australia without South Australia (3 colours)", "去掉南澳的澳大利亚（3 种颜色）"],
  australia: ["Full Australia map (3 colours)", "完整澳大利亚地图（3 种颜色）"],
};
const COLOR_ZH: Record<string, string> = { red: "红", green: "绿", blue: "蓝", yellow: "黄" };

/** Domains after step `shown` of the tree algorithm (0 = before it starts), with what that step did. */
export function TreeStepView({ csp, res, shown }: { csp: CSP; res: TreeResult; shown: number }) {
  const { t, lang } = useT();
  const val = (v: string) => (lang === "zh" && COLOR_ZH[v] ? `${COLOR_ZH[v]}（${v}）` : v);
  const s = shown > 0 ? res.steps[shown - 1] : null;
  const domains = s ? s.domains : csp.domains;
  const assigned = new Map(res.steps.slice(0, shown).flatMap((x) => (x.kind === "assign" ? [[x.variable, x.value] as const] : [])));
  const vars = res.order.length ? res.order : csp.variables;
  return (
    <div className="space-y-2">
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap border border-line font-mono text-[11.5px]" data-tree-domains={vars.map((v) => domains[v].length).join("|")}>
          <thead className="bg-surface text-muted">
            <tr>
              <th className="px-2 py-1 text-left font-normal">{t("variable", "变量")}</th>
              <th className="px-2 py-1 text-left font-normal">{t("parent", "父节点")}</th>
              <th className="px-2 py-1 text-left font-normal">{t("domain", "值域")}</th>
              <th className="px-2 py-1 text-left font-normal">{t("value", "取值")}</th>
            </tr>
          </thead>
          <tbody>
            {vars.map((v) => {
              const hot = s && ((s.kind === "revise" && (s.parent === v || s.child === v)) || ((s.kind === "assign" || s.kind === "wipeout") && s.variable === v));
              return (
                <tr key={v} className={`border-t border-line ${hot ? "bg-accent/10" : ""}`}>
                  <td className="px-2 py-0.5">{v}</td>
                  <td className="px-2 py-0.5 text-muted">{res.parent[v] ?? "–"}</td>
                  <td className="px-2 py-0.5">{domains[v].length ? domains[v].map((x) => (lang === "zh" && COLOR_ZH[x] ? COLOR_ZH[x] : x)).join(", ") : "∅"}</td>
                  <td className="px-2 py-0.5 text-accent">{assigned.has(v) ? val(assigned.get(v)!) : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-sm" data-tree-step={s ? s.kind : "start"}>
        {!s
          ? t(
              `Order from the root: ${vars.join(", ")}. Pass 1 goes through it backwards, making each parent's domain consistent with its child; pass 2 goes forwards, giving each variable a value that agrees with its parent's.`,
              `从根开始的顺序：${vars.join("、")}。第 1 遍倒着走，使每个父节点的值域与其子节点一致；第 2 遍正着走，给每个变量一个与父节点取值相容的值。`,
            )
          : s.kind === "revise"
            ? s.removed.length
              ? t(`Revise ${s.parent} against its child ${s.child}: remove ${s.removed.map(val).join(", ")}, which no value of ${s.child} supports (${s.checks} checks).`, `用子节点 ${s.child} 修订 ${s.parent}：删去 ${s.removed.map(val).join("、")}，${s.child} 中没有值支持它们（${s.checks} 次检查）。`)
              : t(`Revise ${s.parent} against its child ${s.child}: every value is supported, nothing removed (${s.checks} checks).`, `用子节点 ${s.child} 修订 ${s.parent}：每个值都有支持，没有删除（${s.checks} 次检查）。`)
            : s.kind === "wipeout"
              ? t(`${s.variable}'s domain is empty: there is no solution, and the algorithm knows it without searching.`, `${s.variable} 的值域为空：无解，算法无需搜索就知道这一点。`)
              : s.parent === null
                ? t(`Assign ${s.variable} = ${val(s.value)}, the first value left in its domain (it has no parent).`, `赋值 ${s.variable} = ${val(s.value)}，即其值域中剩下的第一个值（它没有父节点）。`)
                : t(`Assign ${s.variable} = ${val(s.value)}, the first value consistent with its parent ${s.parent} (${s.checks} checks). Pass 1 guarantees one exists, so there is never a backtrack.`, `赋值 ${s.variable} = ${val(s.value)}，即第一个与父节点 ${s.parent} 相容的值（${s.checks} 次检查）。第 1 遍保证这样的值一定存在，所以从不回溯。`)}
      </p>
      {shown === res.steps.length && res.solution && (
        <p className="text-sm text-muted" data-tree-total={`${res.checks}|${res.backtracks}`}>
          {t(`Done with ${res.checks} constraint checks and ${res.backtracks} backtracks.`, `完成，共 ${res.checks} 次约束检查，${res.backtracks} 次回溯。`)}
        </p>
      )}
    </div>
  );
}

function TreeTrace({ csp, res }: { csp: CSP; res: TreeResult }) {
  const { t } = useT();
  const [shown, setShown] = useState(0);
  return (
    <div className="space-y-2">
      <div className="max-w-sm">
        <Slider label={t("tree algorithm steps", "树算法步骤")} value={shown} min={0} max={res.steps.length} onChange={setShown} />
      </div>
      <TreeStepView csp={csp} res={res} shown={shown} />
    </div>
  );
}

/** Plain backtracking against cutset conditioning on South Australia, in the usual order and over all variable orders. */
export function CutsetTable({ rows }: { rows: CutsetRow[] }) {
  const { t } = useT();
  const three = rows.find((r) => r.colors === 3)!;
  const two = rows.find((r) => r.colors === 2)!;
  return (
    <div className="space-y-2">
      <div className="max-w-full overflow-x-auto">
        <table className="border border-line text-[12px]" data-cutset-table={rows.map((r) => `${r.colors}:${r.backtracking.checks}/${r.cutset.checks}:${r.orders.backtracking.min}-${r.orders.backtracking.median}-${r.orders.backtracking.max}/${r.orders.cutset.min}-${r.orders.cutset.max}:${r.orders.cutsetFewer}`).join("|")}>
          <thead className="bg-surface text-muted">
            <tr>
              <th className="px-2 py-1 text-left font-normal">{t("colours", "颜色数")}</th>
              <th className="px-2 py-1 font-normal">{t("backtracking, usual order", "回溯，常规顺序")}</th>
              <th className="px-2 py-1 font-normal">{t("cutset {SA}, usual order", "割集 {SA}，常规顺序")}</th>
              <th className="px-2 py-1 font-normal">{t("backtracking over all orders: least / median / most", "回溯，所有顺序：最少 / 中位 / 最多")}</th>
              <th className="px-2 py-1 font-normal">{t("cutset over all orders", "割集，所有顺序")}</th>
              <th className="px-2 py-1 font-normal">{t("orders where cutset uses fewer checks", "割集检查更少的顺序数")}</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            {rows.map((r) => (
              <tr key={r.colors} className="border-t border-line">
                <td className="px-2 py-0.5">
                  {r.colors} {r.solvable ? "" : t("(no colouring)", "（无解）")}
                </td>
                <td className="px-2 py-0.5 text-center">{r.backtracking.checks}</td>
                <td className="px-2 py-0.5 text-center">{r.cutset.checks}</td>
                <td className="px-2 py-0.5 text-center">
                  {r.orders.backtracking.min} / {r.orders.backtracking.median} / {r.orders.backtracking.max}
                </td>
                <td className="px-2 py-0.5 text-center">{r.orders.cutset.min === r.orders.cutset.max ? r.orders.cutset.min : `${r.orders.cutset.min}–${r.orders.cutset.max}`}</td>
                <td className="px-2 py-0.5 text-center">
                  {r.orders.cutsetFewer.toLocaleString("en-US")} / {r.orders.total.toLocaleString("en-US")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          `Counts are constraint checks. On this small map, plain backtracking is usually cheap: ${three.orders.backtracking.median} checks in the median order for three colours, against ${three.orders.cutset.min}–${three.orders.cutset.max} for cutset conditioning, which pays for directed arc consistency even when no search would have been needed. But backtracking's cost depends on the variable order, up to ${three.orders.backtracking.max} checks and ${three.orders.backtracks.max} backtracks in the worst of the ${three.orders.total.toLocaleString("en-US")} orders, while cutset conditioning barely moves. With two colours there is no colouring: cutset conditioning proves it in ${two.cutset.checks} checks every time (one tree per value of SA), backtracking in ${two.orders.backtracking.min} to ${two.orders.backtracking.max}. Fixing a cutset of c variables costs at most d^c tree solves, each linear in the number of variables; that bound, not speed on easy cases, is what the method buys.`,
          `计数是约束检查次数。在这张小地图上，普通回溯通常很便宜：三种颜色时中位顺序只需 ${three.orders.backtracking.median} 次检查，而割集条件化（cutset conditioning）需要 ${three.orders.cutset.min}–${three.orders.cutset.max} 次，因为即使根本不需要搜索，它也要做定向弧一致。但回溯的代价取决于变量顺序：在 ${three.orders.total.toLocaleString("en-US")} 种顺序中最差的一种要 ${three.orders.backtracking.max} 次检查、${three.orders.backtracks.max} 次回溯，而割集条件化几乎不变。两种颜色时无解：割集条件化每次都用 ${two.cutset.checks} 次检查证明这一点（SA 的每个取值解一棵树），回溯则要 ${two.orders.backtracking.min} 到 ${two.orders.backtracking.max} 次。固定一个含 c 个变量的割集，最多解 d^c 棵树，每棵树的时间与变量数成线性；这个上界，而不是在简单问题上的速度，才是这种方法带来的好处。`,
        )}
      </p>
    </div>
  );
}

export function TreeCspLab() {
  const { t } = useT();
  const [id, setId] = useState<keyof typeof TREE_PROBLEMS>("chain");
  const csp = useMemo(() => TREE_PROBLEMS[id].make(), [id]);
  const res = useMemo(() => solveTree(csp, TREE_PROBLEMS[id].root), [csp, id]);
  const chain = useMemo(() => solveTree(TREE_PROBLEMS.chain.make(), "X1"), []);
  const [treeRevealed, setTreeRevealed] = useState(false);
  const [cutRevealed, setCutRevealed] = useState(false);
  const [rows, setRows] = useState<CutsetRow[] | null>(null);
  useEffect(() => {
    if (!cutRevealed || rows) return;
    const h = setTimeout(() => setRows(cutsetComparison()), 30);
    return () => clearTimeout(h);
  }, [cutRevealed, rows]);
  // the full count takes a few hundred milliseconds, so the answer uses the recorded count (a unit test reruns it)
  const fewer = CUTSET_FEWER_RECORDED[3];
  const cutAnswer = fewer === 0 ? 2 : fewer === 5040 ? 0 : 1;
  return (
    <div className="space-y-4" data-tree>
      <p className="text-sm">
        {t(
          "When the constraint graph has no cycles, a constraint problem can be solved without search. Pick a root and order the variables so each comes after its parent. Pass 1 goes backwards through that order, removing from each parent's domain the values its child cannot support (directed arc consistency). Pass 2 goes forwards: every variable takes a value that agrees with its parent's, and pass 1 has made sure one is always left. Each arc is revised once, so the work grows linearly with the number of variables.",
          "当约束图没有环时，约束问题无需搜索就能求解。选一个根，把变量排序使每个变量排在其父节点之后。第 1 遍倒序走，从每个父节点的值域中删去子节点无法支持的值（定向弧一致，directed arc consistency）。第 2 遍正序走：每个变量取一个与父节点相容的值，第 1 遍已保证总有这样的值剩下。每条弧只修订一次，所以工作量随变量数线性增长。",
        )}
      </p>
      <Predict
        question={{ en: "On the ordering chain X1 < X2 < X3 < X4 with values 1–4, after pass 1 the algorithm assigns values from X1 down. How many times does it backtrack?", zh: "在顺序链 X1 < X2 < X3 < X4（取值 1–4）上，第 1 遍之后算法从 X1 往下赋值。它要回溯几次？" }}
        options={[
          { en: "Never", zh: "从不" },
          { en: "Once, after trying X1 = 1", zh: "一次，在试过 X1 = 1 之后" },
          { en: "It depends on which values are tried first", zh: "取决于先试哪些值" },
        ]}
        answer={chain.backtracks === 0 && chain.solution ? 0 : 1}
        explanation={{
          en: "Never. Pass 1 trims X3 to {1, 2, 3}, X2 to {1, 2} and X1 to {1}: every value left in a parent's domain has a supporting value in its child's. So whatever value a parent takes in pass 2, its child still has a consistent value, and no choice is ever undone. This holds for any tree-structured problem, not just this chain.",
          zh: "从不。第 1 遍把 X3 削减到 {1, 2, 3}、X2 到 {1, 2}、X1 到 {1}：父节点值域中剩下的每个值，在子节点值域中都有支持值。所以第 2 遍中父节点无论取什么值，子节点都还有相容的值，没有哪个选择需要撤销。这对任何树结构问题都成立，不只是这条链。",
        }}
        onReveal={() => setTreeRevealed(true)}
      />
      {treeRevealed && (
        <div className="space-y-2">
          <label className="flex min-w-0 max-w-full items-center gap-2 text-sm">
            {t("Problem", "问题")}
            <select className={`${selectClass} max-w-full`} value={id} onChange={(e) => setId(e.target.value as keyof typeof TREE_PROBLEMS)}>
              {Object.entries(PROBLEM_NAMES).map(([k, v]) => (
                <option key={k} value={k}>
                  {t(v[0], v[1])}
                </option>
              ))}
            </select>
          </label>
          {res.tree ? (
            <TreeTrace key={id} csp={csp} res={res} />
          ) : (
            <p className="text-sm" data-tree-cycle={res.cycle.join("-")}>
              {t(
                `Not a tree: ${res.cycle.join(" – ")} – ${res.cycle[0]} is a cycle, so a value chosen early can still be ruled out by a constraint that comes back round, and the guarantee is gone. South Australia touches five regions; removing it (below) leaves a tree.`,
                `不是树：${res.cycle.join(" – ")} – ${res.cycle[0]} 构成一个环，所以早先选定的值仍可能被绕回来的约束排除，保证就不成立了。南澳与五个区域相邻；去掉它（见下文）就剩下一棵树。`,
              )}
            </p>
          )}
        </div>
      )}
      <div className="space-y-2 border-t border-line pt-3" data-cutset>
        <h3 className="font-medium">{t("Cutset conditioning", "割集条件化（cutset conditioning）")}</h3>
        <p className="text-sm">
          {t(
            "Cutset conditioning makes a graph with cycles into a tree by fixing a few variables (a cycle cutset). On the Australia map, every cycle passes through South Australia: try each colour for SA, remove that colour from its neighbours, and solve the remaining tree with the two passes above.",
            "割集条件化通过固定少数几个变量（环割集，cycle cutset）把有环的图变成树。在澳大利亚地图上，每个环都经过南澳：给 SA 依次试每种颜色，从其邻居中删去该颜色，再用上面的两遍方法解剩下的树。",
          )}
        </p>
        <Predict
          question={{ en: "Three colours, Australia map. Does cutset conditioning on SA use fewer constraint checks than plain backtracking (no forward checking, no heuristics)?", zh: "三种颜色的澳大利亚地图。以 SA 为割集的割集条件化，比普通回溯（无前向检查、无启发式）用的约束检查更少吗？" }}
          options={[
            { en: "Yes, whatever the variable order", zh: "是，无论变量顺序如何" },
            { en: "Only for some variable orders", zh: "只在某些变量顺序下" },
            { en: "No, never", zh: "否，从不" },
          ]}
          answer={cutAnswer}
          explanation={{
            en: "Only for some orders. In the usual order plain backtracking finds a colouring without a single backtrack, so the extra work of arc consistency is pure overhead. In unlucky orders backtracking thrashes, and there cutset conditioning, whose cost hardly depends on the order, wins. The table counts all 5,040 orders.",
            zh: "只在某些顺序下。在常规顺序中，普通回溯一次都不回溯就找到了着色，所以弧一致的额外工作纯属开销。在不走运的顺序中回溯反复折腾，这时代价几乎不随顺序变化的割集条件化就胜出了。表格统计了全部 5,040 种顺序。",
          }}
          onReveal={() => setCutRevealed(true)}
        />
        {cutRevealed && (rows ? <CutsetTable rows={rows} /> : <p className="text-sm text-muted">{t("Counting all 5,040 variable orders…", "正在统计全部 5,040 种变量顺序……")}</p>)}
      </div>
    </div>
  );
}
