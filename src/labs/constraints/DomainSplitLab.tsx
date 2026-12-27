"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { domainSplit, splitProblem, splitTable, SPLIT_PROBLEMS, type SplitProblemKey } from "@/lib/algorithms/domainSplit";

export const SPLIT_NAMES: Record<SplitProblemKey, [string, string]> = {
  australia: ["Australia map, three colours", "澳大利亚地图，三种颜色"],
  australia2: ["Australia map, two colours (no solution)", "澳大利亚地图，两种颜色（无解）"],
  schedule: ["course timetable, four slots", "课程时间表，四个时段"],
  queens4: ["4-queens", "4 皇后"],
  queens8: ["8-queens", "8 皇后"],
  queens12: ["12-queens", "12 皇后"],
};

/** Step through the split tree of one problem, node by node in the order they are visited. */
export function SplitExplorer({ initialProblem = "queens4", initialStep }: { initialProblem?: SplitProblemKey; initialStep?: number }) {
  const { t } = useT();
  const [key, setKey] = useState<SplitProblemKey>(initialProblem);
  const csp = useMemo(() => splitProblem(key), [key]);
  const run = useMemo(() => domainSplit(splitProblem(key)), [key]);
  const [step, setStep] = useState(initialStep ?? 1);
  const at = Math.max(1, Math.min(step, run.nodes.length));
  const node = run.nodes[at - 1];
  const parent = node.parent === null ? null : run.nodes[node.parent];
  const shown = run.nodes.slice(0, at);
  const sizes = csp.variables.map((v) => node.domains[v].length);
  return (
    <div className="space-y-2 border border-line p-3" data-split={`${key}|${at}/${run.nodes.length}|${node.status}|${node.splitVar ?? "-"}|${sizes.join(",")}|${run.solution ? "solved" : "none"}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("problem", "问题")}</span>
          <select className={selectClass} value={key} onChange={(e) => (setKey(e.target.value as SplitProblemKey), setStep(1))}>
            {SPLIT_PROBLEMS.map((k) => (
              <option key={k} value={k}>
                {t(...SPLIT_NAMES[k])}
              </option>
            ))}
          </select>
        </label>
        <div className="w-56">
          <Slider label={t("node", "节点")} value={at} min={1} max={run.nodes.length} onChange={setStep} />
        </div>
      </div>
      <p className="text-sm">
        {node.split === null
          ? t(`Node 1, the root: arc consistency on the original domains removes ${node.removedByAc} values.`, `节点 1，根：在原始定义域上做弧一致性，删去 ${node.removedByAc} 个值。`)
          : t(
              `Node ${at}: keep ${node.split.variable} ∈ {${node.split.half.join(", ")}} from node ${(parent?.id ?? 0) + 1}, then restore arc consistency starting from the arcs into ${node.split.variable}; it removes ${node.removedByAc} values.`,
              `节点 ${at}：从节点 ${(parent?.id ?? 0) + 1} 出发，保留 ${node.split.variable} ∈ {${node.split.half.join(", ")}}，再从指向 ${node.split.variable} 的弧开始恢复弧一致性；删去 ${node.removedByAc} 个值。`,
            )}{" "}
        {node.status === "fail"
          ? t("A domain is empty: this half has no solution, so the search moves to the next half.", "有定义域为空：这一半没有解，于是搜索转到下一半。")
          : node.status === "solution"
            ? t("Every domain has one value: this is a solution, and the search stops.", "每个定义域都只剩一个值：这是一个解，搜索停止。")
            : t(`Some domain still has more than one value, so ${node.splitVar}, the smallest such domain, is split in two.`, `仍有定义域多于一个值，于是把其中最小的 ${node.splitVar} 一分为二。`)}
      </p>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">{t("variable", "变量")}</th>
              <th className="font-normal">{t("domain at this node", "此节点的定义域")}</th>
            </tr>
          </thead>
          <tbody>
            {csp.variables.map((v) => (
              <tr key={v} className={`border-t border-line ${v === node.splitVar ? "text-warn" : node.domains[v].length === 0 ? "text-err" : node.domains[v].length === 1 ? "text-solution" : ""}`}>
                <td className="pr-3">{v}</td>
                <td>
                  {csp.domains[v].map((x) => (
                    <span key={x} className={`mr-1.5 ${node.domains[v].includes(x) ? "" : "text-muted line-through opacity-50"}`}>
                      {x}
                    </span>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="max-h-56 overflow-auto border border-line p-2 font-mono text-[11px] leading-5" tabIndex={0} role="region" aria-label={t("split tree so far", "到目前为止的分裂树")}>
        {shown.map((n) => (
          <div key={n.id} style={{ paddingLeft: `${n.depth * 1.1}rem` }} className={n.id === node.id ? "text-accent" : n.status === "fail" ? "text-err" : n.status === "solution" ? "text-solution" : ""}>
            {n.id + 1}. {n.split ? `${n.split.variable} ∈ {${n.split.half.join(",")}}` : t("root", "根")} → {n.status === "fail" ? t("empty domain", "定义域为空") : n.status === "solution" ? t("solution", "解") : t(`split ${n.splitVar}`, `分裂 ${n.splitVar}`)}
          </div>
        ))}
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${run.nodes.length} nodes and ${run.splits} splits in all, ${run.checks} consistency checks. Struck-through values were removed by arc consistency or by a split; the split variable is in amber, single values in green, an empty domain in red.`,
          `共 ${run.nodes.length} 个节点、${run.splits} 次分裂、${run.checks} 次一致性检查。划掉的值是被弧一致性或分裂删去的；被分裂的变量为琥珀色，只剩一个值的为绿色，空定义域为红色。`,
        )}
      </p>
    </div>
  );
}

/** Nodes and consistency checks for domain splitting and two kinds of backtracking. */
export function SplitTable() {
  const { t } = useT();
  const rows = useMemo(() => splitTable(), []);
  return (
    <div className="space-y-2" data-split-table={rows.map((r) => `${r.problem}:${r.splitNodes}/${r.splitChecks},${r.fcNodes}/${r.fcChecks},${r.btNodes}/${r.btChecks}`).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("problem", "问题")}</th>
              <th className="pr-3 font-normal">{t("splitting + arc consistency", "分裂 + 弧一致性")}</th>
              <th className="pr-3 font-normal">{t("backtracking + forward checking", "回溯 + 前向检查")}</th>
              <th className="font-normal">{t("plain backtracking", "普通回溯")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.problem} className="border-t border-line">
                <td className="pr-3">{t(...SPLIT_NAMES[r.problem])}</td>
                <td className="pr-3">
                  {r.splitNodes} / {r.splitChecks}
                </td>
                <td className="pr-3">
                  {r.fcNodes} / {r.fcChecks}
                </td>
                <td>
                  {r.btNodes} / {r.btChecks}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "Each cell: nodes / consistency checks until the first solution, or until the search proves there is none. A node of the split tree is one call of SOLVE; a node of backtracking is one value tried for one variable. Backtracking takes variables and values in their listed order, with no heuristics.",
          "每格：节点数 / 一致性检查数，直到找到第一个解，或证明无解。分裂树的一个节点是一次 SOLVE 调用；回溯的一个节点是给一个变量试一个值。回溯按列出的顺序取变量和值，不用启发式。",
        )}
      </p>
      <p className="text-sm">
        {t(
          "Domain splitting visits far fewer nodes on the larger problems, 25 against 88 and 113 on 8-queens and 65 against 193 and 261 on 12-queens, because arc consistency after each split often settles several variables at once. But each node runs arc consistency over every affected arc, so it does more consistency checks than forward checking on every problem here, about three times as many on 8-queens. On the two-colour map, arc consistency alone removes nothing, since every value of every region has a partner in each neighbour; one split of WA, followed by arc consistency on each half, proves that there is no solution. Which method is cheaper depends on what a check costs compared with a node, and splitting in halves is most useful when domains are large, as with numbers or times, where trying one value at a time would be slow.",
          "在较大的问题上，域分裂访问的节点少得多：8 皇后 25 个对 88 和 113 个，12 皇后 65 个对 193 和 261 个，因为每次分裂后的弧一致性常常一次确定好几个变量。但每个节点都要对所有受影响的弧做弧一致性，所以在这里每个问题上它的一致性检查都比前向检查多，8 皇后上约为三倍。在两种颜色的地图上，单靠弧一致性一个值也删不掉，因为每个区域的每个值在每个邻居中都有搭档；分裂一次 WA，再对每一半做弧一致性，就证明了无解。哪种方法更便宜取决于一次检查与一个节点的代价之比；当定义域很大时，例如数字或时间，一次只试一个值会很慢，对半分裂最有用。",
        )}
      </p>
    </div>
  );
}

/** Domain splitting with arc consistency. */
export function DomainSplitLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="space-y-3 border border-line p-3" data-split-lab>
      <p className="text-sm">
        {t(
          "Backtracking assigns one variable at a time. Domain splitting instead keeps a domain for every variable and alternates two steps: make the domains arc consistent, then, if some domain still has more than one value, split it into two halves and solve each half separately. A branch ends when a domain becomes empty (no solution there) or when every domain has a single value (a solution). After a split only the arcs pointing into the split variable can have lost support, so arc consistency restarts from just those arcs. Here the variable split is the one with the smallest domain that still has more than one value.",
          "回溯每次给一个变量赋值。域分裂（domain splitting）则为每个变量保留定义域，交替做两步：让定义域弧一致；如果仍有定义域多于一个值，就把它分成两半，分别求解每一半。当某个定义域变空（这里无解）或每个定义域都只剩一个值（一个解）时，这一分支结束。分裂后只有指向被分裂变量的弧可能失去支持，所以弧一致性只从这些弧重新开始。这里分裂的是仍多于一个值的定义域中最小的那个变量。",
        )}
      </p>
      <SplitExplorer />
      <Predict
        question={{
          en: "8-queens, variables and values in order. Backtracking with forward checking tries 88 values before it finds its first solution. How many nodes does domain splitting with arc consistency visit?",
          zh: "8 皇后，变量和值按顺序取。回溯加前向检查在找到第一个解之前试了 88 个值。域分裂加弧一致性要访问多少个节点？",
        }}
        options={[
          { en: "About the same, 88", zh: "差不多，88 个" },
          { en: "Fewer: 25", zh: "更少：25 个" },
          { en: "More: about 200, since each split only halves one domain", zh: "更多：约 200 个，因为每次分裂只把一个定义域减半" },
          { en: "It has to split down to every combination, 8⁸ leaves", zh: "它必须分裂到每种组合，8⁸ 个叶子" },
        ]}
        answer={1}
        explanation={{
          en: "25 nodes and 14 splits. Arc consistency does much of the work: after a split, the values that lose all support are removed from every domain at once, so many nodes settle several queens. It is not free, though: the 25 nodes take 3,392 consistency checks, against 1,128 for forward checking's 88 nodes.",
          zh: "25 个节点、14 次分裂。弧一致性承担了大部分工作：分裂后，失去全部支持的值会从所有定义域中一次删去，所以许多节点一下确定好几个皇后。但这不是免费的：这 25 个节点用了 3,392 次一致性检查，而前向检查的 88 个节点只用了 1,128 次。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <SplitTable />}
    </div>
  );
}
