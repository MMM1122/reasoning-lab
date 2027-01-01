"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { nogoodSearch, NG_BUDGET, NG_CONFIGS, NG_PROBLEMS, type NogoodRow } from "@/lib/algorithms/nogood";
import { wdegInstance, WDEG_SEEDS } from "@/lib/algorithms/wdeg";

/** nogoodRows() (recomputed by a unit test). */
export const NG_RECORDED: NogoodRow[] = [
  { problem: "random", config: "fc", seeds: 30, finished: 30, nodes: 514, checks: 12581, ngChecks: 0, stored: 0, prunes: 0, total: 12581 },
  { problem: "random", config: "empty", seeds: 30, finished: 30, nodes: 514, checks: 12581, ngChecks: 0, stored: 0, prunes: 0, total: 12581 },
  { problem: "random", config: "size1", seeds: 30, finished: 30, nodes: 514, checks: 12581, ngChecks: 0, stored: 3, prunes: 0, total: 12581 },
  { problem: "random", config: "size2", seeds: 30, finished: 30, nodes: 513, checks: 12233, ngChecks: 19, stored: 16, prunes: 1, total: 12309 },
  { problem: "random", config: "size3", seeds: 30, finished: 30, nodes: 502, checks: 11776, ngChecks: 202, stored: 56, prunes: 10, total: 12132 },
  { problem: "random", config: "size4", seeds: 30, finished: 30, nodes: 484, checks: 11005, ngChecks: 617, stored: 92, prunes: 12, total: 11783 },
  { problem: "random", config: "size8", seeds: 30, finished: 30, nodes: 477, checks: 10737, ngChecks: 2912, stored: 223, prunes: 20, total: 13450 },
  { problem: "random", config: "all", seeds: 30, finished: 30, nodes: 477, checks: 10737, ngChecks: 3878, stored: 276, prunes: 20, total: 14373 },
  { problem: "core", config: "fc", seeds: 30, finished: 29, nodes: 6608, checks: 93021, ngChecks: 0, stored: 0, prunes: 0, total: 93021 },
  { problem: "core", config: "empty", seeds: 30, finished: 30, nodes: 426, checks: 9335, ngChecks: 0, stored: 0, prunes: 0, total: 9335 },
  { problem: "core", config: "size1", seeds: 30, finished: 30, nodes: 423, checks: 9335, ngChecks: 0, stored: 9, prunes: 0, total: 9335 },
  { problem: "core", config: "size2", seeds: 30, finished: 30, nodes: 423, checks: 9284, ngChecks: 6, stored: 16, prunes: 1, total: 9287 },
  { problem: "core", config: "size3", seeds: 30, finished: 30, nodes: 417, checks: 8690, ngChecks: 135, stored: 39, prunes: 7, total: 8829 },
  { problem: "core", config: "size4", seeds: 30, finished: 30, nodes: 414, checks: 8303, ngChecks: 440, stored: 79, prunes: 13, total: 8785 },
  { problem: "core", config: "size8", seeds: 30, finished: 30, nodes: 409, checks: 8280, ngChecks: 1922, stored: 177, prunes: 20, total: 10680 },
  { problem: "core", config: "all", seeds: 30, finished: 30, nodes: 381, checks: 8280, ngChecks: 2897, stored: 205, prunes: 20, total: 11108 },
  { problem: "pigeon", config: "fc", seeds: 30, finished: 29, nodes: 7039, checks: 94287, ngChecks: 0, stored: 0, prunes: 0, total: 94287 },
  { problem: "pigeon", config: "empty", seeds: 30, finished: 30, nodes: 639, checks: 13399, ngChecks: 0, stored: 0, prunes: 0, total: 13399 },
  { problem: "pigeon", config: "size1", seeds: 30, finished: 30, nodes: 639, checks: 13399, ngChecks: 0, stored: 6, prunes: 0, total: 13399 },
  { problem: "pigeon", config: "size2", seeds: 30, finished: 30, nodes: 639, checks: 13399, ngChecks: 21, stored: 23, prunes: 3, total: 13404 },
  { problem: "pigeon", config: "size3", seeds: 30, finished: 30, nodes: 631, checks: 12800, ngChecks: 210, stored: 57, prunes: 10, total: 12904 },
  { problem: "pigeon", config: "size4", seeds: 30, finished: 30, nodes: 618, checks: 11845, ngChecks: 747, stored: 118, prunes: 19, total: 12279 },
  { problem: "pigeon", config: "size8", seeds: 30, finished: 30, nodes: 545, checks: 11150, ngChecks: 2783, stored: 226, prunes: 21, total: 13191 },
  { problem: "pigeon", config: "all", seeds: 30, finished: 30, nodes: 541, checks: 11150, ngChecks: 5838, stored: 313, prunes: 21, total: 17199 },
];

type T = (en: string, zh: string) => string;
export const configLabel = (t: T, k: string) =>
  k === "fc"
    ? t("forward checking only", "只用前向检查")
    : k === "empty"
      ? t("stop at an empty conflict set", "遇到空冲突集即停")
      : k === "all"
        ? t("store every nogood", "存储所有 nogood")
        : t(`store nogoods of size ≤ ${k.slice(4)}`, `存储大小 ≤ ${k.slice(4)} 的 nogood`);
const problemLabel = (t: T, p: string) => (p === "random" ? t("random, satisfiable", "随机，可满足") : p === "core" ? t("random + order core", "随机 + 次序核心") : t("random + pigeonhole core", "随机 + 鸽巢核心"));
const f = (x: number) => x.toLocaleString("en-US");

/** Nogood recording: remember why a dead end happened so the search does not walk into it again. */
export function NogoodLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const row = (p: string, c: string) => NG_RECORDED.find((r) => r.problem === p && r.config === c);
  const empty = row("pigeon", "empty");
  const all = row("pigeon", "all");
  const ratio = empty && all ? all.total / empty.total : 1;
  const answer = ratio < 0.9 ? 0 : ratio <= 1.1 ? 1 : 2;
  return (
    <div className="space-y-3 border border-line p-3" data-ng-lab>
      <h3 className="font-medium">{t("Learning nogoods: remembering why a dead end happened", "学习 nogood：记住死路为何发生")}</h3>
      <p className="text-sm">
        {t(
          "When every value of a variable fails, some of the earlier assignments are to blame. Keeping track of which assigned variable removed each value gives that set, the conflict set. The assignments in it can never be extended to the failed variable, whatever else is assigned, so they form a nogood. A search that stores nogoods and checks them like constraints will not walk into the same dead end twice. If the conflict set is empty, nothing can be extended to that variable and the problem has no solution at all. Stored nogoods cost memory and checking time, so a size limit keeps only the short ones.",
          "当一个变量的所有值都失败时，总有某些较早的赋值要负责。记下每个值是被哪个已赋值变量删去的，就得到这个集合，即冲突集。其中的赋值无论其他变量怎么赋值，都永远无法扩展到失败的变量，所以它们构成一个 nogood。存储 nogood 并像约束一样检查它们的搜索，不会两次走进同一条死路。如果冲突集为空，就没有任何赋值能扩展到这个变量，问题根本无解。存储的 nogood 要占内存、花检查时间，所以用大小上限只保留短的。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `After Dechter, "Enhancement schemes for constraint processing: backjumping, learning, and cutset decomposition" (Artificial Intelligence, 1990), which keeps nogoods up to a size i ("i-th order learning"). Chronological backtracking with forward checking and dom/deg; a value removed by forward checking remembers the variable that removed it. A wipeout's reason is the set of variables that removed the emptied domain's values; a broken nogood's reason is its other variables; a dead end's conflict set is the union of its values' reasons, without the variable itself, plus the variables that removed its other values. A nogood is checked whenever one of its values is assigned; each stored value compared with the assignment is one nogood check. The instances are the weighting and arc-consistency labs', ${WDEG_SEEDS} of each kind, ${f(NG_BUDGET)} nodes at most.`,
          `参照 Dechter 的《Enhancement schemes for constraint processing: backjumping, learning, and cutset decomposition》（Artificial Intelligence，1990），它保留大小不超过 i 的 nogood（"i 阶学习"）。带前向检查和 dom/deg 的按时间顺序回溯；被前向检查删去的值记住删去它的变量。一次清空的原因是删去该定义域各个值的变量集合；违反一个 nogood 的原因是它的其他变量；死路的冲突集是其各个值的原因之并（去掉该变量本身），再加上删去它其他值的变量。每当 nogood 中的某个值被赋值时就检查它；每把一个存储的值与当前赋值比对一次，算一次 nogood 检查。实例取自加权和弧一致性实验，每种 ${WDEG_SEEDS} 个，最多 ${f(NG_BUDGET)} 个节点。`,
        )}
      </p>
      <NogoodExplorer />
      {empty && all && (
        <Predict
          question={{
            en: `On the ${empty.seeds} pigeonhole-core instances, stopping at an empty conflict set but storing nothing needs a median of ${f(empty.nodes)} nodes and ${f(empty.total)} checks. Storing every nogood cuts the nodes to ${f(all.nodes)}. What happens to the checks (constraint checks plus nogood checks)?`,
            zh: `在 ${empty.seeds} 个鸽巢核心实例上，遇到空冲突集即停但不存储任何 nogood，节点数中位数为 ${f(empty.nodes)}，检查次数为 ${f(empty.total)}。存储所有 nogood 把节点数减到 ${f(all.nodes)}。检查次数（约束检查加 nogood 检查）会怎样？`,
          }}
          options={[
            { en: "Fewer (by more than 10%)", zh: "更少（少 10% 以上）" },
            { en: "About the same (within 10%)", zh: "差不多（相差 10% 以内）" },
            { en: "More (by more than 10%)", zh: "更多（多 10% 以上）" },
          ]}
          answer={answer}
          explanation={{
            en: `${f(all.total)}, ${ratio.toFixed(2)} times as many. The saved nodes save about ${f(empty.checks - all.checks)} constraint checks, but checking ${f(all.stored)} stored nogoods costs ${f(all.ngChecks)} nogood checks. Most of the gain over plain forward checking (${f(row("pigeon", "fc")!.nodes)} nodes) comes from noticing the empty conflict set, which needs no memory at all: the core's dead ends depend only on the core's own variables. A size limit of 4 keeps ${f(row("pigeon", "size4")!.stored)} nogoods and gives the fewest checks, ${f(row("pigeon", "size4")!.total)}.`,
            zh: `${f(all.total)} 次，是前者的 ${ratio.toFixed(2)} 倍。省下的节点省下了约 ${f(empty.checks - all.checks)} 次约束检查，但检查存储的 ${f(all.stored)} 个 nogood 花了 ${f(all.ngChecks)} 次 nogood 检查。相对于普通前向检查（${f(row("pigeon", "fc")!.nodes)} 个节点）的收益，大部分来自发现空冲突集，而这根本不需要内存：核心的死路只取决于核心自己的变量。大小上限为 4 时保留 ${f(row("pigeon", "size4")!.stored)} 个 nogood，检查次数最少，为 ${f(row("pigeon", "size4")!.total)}。`,
          }}
          onReveal={() => setRevealed(true)}
        />
      )}
      {revealed && <NogoodTable />}
    </div>
  );
}

const SHOWN = 8;

export function NogoodExplorer({ initialProblem = "pigeon", initialConfig = "size4", initialSeed = 0 }) {
  const { t } = useT();
  const [problem, setProblem] = useState(initialProblem);
  const [config, setConfig] = useState(initialConfig);
  const [s, setS] = useState(initialSeed);
  const c = NG_CONFIGS.find((x) => x.key === config)!;
  const inst = useMemo(() => wdegInstance(problem, s), [problem, s]);
  const r = useMemo(() => nogoodSearch(inst.csp, c.limit, NG_BUDGET, true, c.stopOnEmpty), [inst, c]);
  const learned = r.learned!;
  const outcome = r.finished ? (r.solution ? t("finds a solution", "找到解") : t("proves there is no solution", "证明无解")) : t("runs out of budget", "预算用完");
  const sizes = [1, 2, 3, 4].map((k) => learned.filter((g) => g.vars.length === k).length);
  return (
    <div className="space-y-2 border border-line p-3" data-ng={`${problem}|${config}|${s + 1}|${r.finished ? r.nodes : "-"}|${r.checks + r.ngChecks}|${r.stored}|${r.prunes}|${r.emptyStop ? "empty" : r.solution ? "solution" : "other"}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("nogood instances", "nogood 实例")}</span>
          <select className={`${selectClass} max-w-full`} value={problem} onChange={(e) => setProblem(e.target.value)}>
            {NG_PROBLEMS.map((p) => (
              <option key={p} value={p}>
                {problemLabel(t, p)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("nogood learning", "nogood 学习")}</span>
          <select className={`${selectClass} max-w-full`} value={config} onChange={(e) => setConfig(e.target.value)}>
            {NG_CONFIGS.map((x) => (
              <option key={x.key} value={x.key}>
                {configLabel(t, x.key)}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <Slider label={t("nogood instance", "nogood 实例编号")} value={s} min={0} max={WDEG_SEEDS - 1} onChange={setS} format={(v) => t(`${v + 1} of ${WDEG_SEEDS}`, `第 ${v + 1} 个，共 ${WDEG_SEEDS} 个`)} />
        </div>
      </div>
      <p className="text-sm">
        {t(
          `The search ${outcome}${r.finished ? ` after ${f(r.nodes)} nodes` : ` (${f(NG_BUDGET)} nodes)`}${r.emptyStop ? ", ending at a dead end whose conflict set is empty" : ""}. It makes ${f(r.checks)} constraint checks and ${f(r.ngChecks)} nogood checks, stores ${f(r.stored)} nogoods, and stored nogoods reject a value ${f(r.prunes)} times.`,
          `搜索${r.finished ? `在 ${f(r.nodes)} 个节点后` : `（${f(NG_BUDGET)} 个节点）`}${outcome}${r.emptyStop ? "，结束于一个冲突集为空的死路" : ""}。它做了 ${f(r.checks)} 次约束检查和 ${f(r.ngChecks)} 次 nogood 检查，存储了 ${f(r.stored)} 个 nogood，存储的 nogood 拒绝了 ${f(r.prunes)} 次取值。`,
        )}
      </p>
      {learned.length > 0 && (
        <>
          <p className="font-mono text-[11px] text-muted">
            {t(
              `Nogoods stored, by size: ${sizes.map((n, k) => `${k + 1}: ${n}`).join(", ")}${learned.some((g) => g.vars.length > 4) ? `, larger: ${learned.filter((g) => g.vars.length > 4).length}` : ""}. The first ${Math.min(SHOWN, learned.length)}, with the node at which each was learned (core variables: ${inst.core.map((x) => `x${x}`).join(", ") || "none"}):`,
              `按大小统计的已存储 nogood：${sizes.map((n, k) => `${k + 1}：${n}`).join("，")}${learned.some((g) => g.vars.length > 4) ? `，更大：${learned.filter((g) => g.vars.length > 4).length}` : ""}。前 ${Math.min(SHOWN, learned.length)} 个及各自被学到时的节点（核心变量：${inst.core.map((x) => `x${x}`).join("、") || "无"}）：`,
            )}
          </p>
          <ol className="list-none space-y-0.5 font-mono text-xs" aria-label={t("First nogoods learned", "最先学到的 nogood")}>
            {learned.slice(0, SHOWN).map((g, k) => (
              <li key={k} className={g.vars.every((x) => inst.core.includes(x)) && inst.core.length ? "text-warn" : ""}>
                {t(`node ${f(g.at)}: not (${g.vars.map((x, i) => `x${x} = ${g.vals[i]}`).join(" and ") || "anything"})`, `节点 ${f(g.at)}：不能（${g.vars.map((x, i) => `x${x} = ${g.vals[i]}`).join(" 且 ") || "任何赋值"}）`)}
              </li>
            ))}
          </ol>
          <p className="font-mono text-[11px] text-muted">{t("Amber: a nogood on core variables only.", "琥珀色：只涉及核心变量的 nogood。")}</p>
        </>
      )}
    </div>
  );
}

export function NogoodTable({ rows = NG_RECORDED }: { rows?: NogoodRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const r = (p: string, c: string) => rows.find((x) => x.problem === p && x.config === c)!;
  const best = (p: string) => Math.min(...rows.filter((x) => x.problem === p).map((x) => x.total));
  return (
    <div className="space-y-2" data-ng-table={rows.map((x) => `${x.problem}/${x.config}:${x.finished}/${x.nodes}/${x.total}/${x.stored}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Nogood recording comparison table", "nogood 记录对比表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-36`}>{t("instances", "实例")}</th>
              <th className={`${head} min-w-36`}>{t("learning", "学习")}</th>
              <th className={head}>{t("finished", "完成")}</th>
              <th className={head}>{t("nodes", "节点")}</th>
              <th className={head}>{t("constraint checks", "约束检查")}</th>
              <th className={head}>{t("nogood checks", "nogood 检查")}</th>
              <th className={head}>{t("all checks", "全部检查")}</th>
              <th className={head}>{t("stored", "已存储")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={`${x.problem}${x.config}`} className="border-t border-line">
                <td className={cell}>{problemLabel(t, x.problem)}</td>
                <td className={cell}>{configLabel(t, x.config)}</td>
                <td className={cell}>{`${x.finished}/${x.seeds}`}</td>
                <td className={cell}>{f(x.nodes)}</td>
                <td className={cell}>{f(x.checks)}</td>
                <td className={cell}>{f(x.ngChecks)}</td>
                <td className={`${cell} ${x.total === best(x.problem) ? "text-[var(--frontier)]" : ""}`}>{f(x.total)}</td>
                <td className={cell}>{f(x.stored)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "Medians over the instances; each column is its own median, so all checks is the median of the sum, not the sum of the medians. Unfinished runs count as the budget in nodes. The fewest checks for each kind of instance is highlighted.",
          "取各实例的中位数；每一列各自取中位数，所以全部检查是总和的中位数，而不是中位数之和。未完成的运行节点按预算计。每类实例中检查次数最少者高亮。",
        )}
      </p>
      {rows.length > 0 && (
        <p className="text-sm">
          {t(
            `On both unsatisfiable kinds, noticing the empty conflict set does most of the work: nodes fall from ${f(r("pigeon", "fc").nodes)} to ${f(r("pigeon", "empty").nodes)} on the pigeonhole core and from ${f(r("core", "fc").nodes)} to ${f(r("core", "empty").nodes)} on the order core, with nothing stored. Storing nogoods saves a few more nodes and constraint checks, and on the satisfiable instances it is the only gain (${f(r("random", "fc").nodes)} nodes down to ${f(r("random", "all").nodes)}). But nogood checks grow faster than the savings as the limit rises, so a limit of 4 gives the fewest checks on all three kinds (${f(r("random", "size4").total)}, ${f(r("core", "size4").total)} and ${f(r("pigeon", "size4").total)}), while storing everything costs more than storing nothing on the unsatisfiable kinds. These instances are small and search is short; with longer searches nogoods have more chances to be reused, and the balance may differ.`,
            `在两类不可满足实例上，发现空冲突集完成了大部分工作：在一个 nogood 也不存储的情况下，鸽巢核心的节点数从 ${f(r("pigeon", "fc").nodes)} 降到 ${f(r("pigeon", "empty").nodes)}，次序核心从 ${f(r("core", "fc").nodes)} 降到 ${f(r("core", "empty").nodes)}。存储 nogood 再省下少量节点和约束检查，在可满足实例上这是唯一的收益（节点从 ${f(r("random", "fc").nodes)} 降到 ${f(r("random", "all").nodes)}）。但随着上限提高，nogood 检查增长得比节省更快，所以上限为 4 时三类实例的检查次数都最少（${f(r("random", "size4").total)}、${f(r("core", "size4").total)} 和 ${f(r("pigeon", "size4").total)}），而在不可满足实例上存储全部比什么都不存还贵。这些实例很小，搜索很短；搜索更长时 nogood 被重用的机会更多，天平可能不同。`,
          )}
        </p>
      )}
    </div>
  );
}
