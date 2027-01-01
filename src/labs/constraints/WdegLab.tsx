"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { neighbours, wdegInstance, wdegSearch, WDEG_BUDGET, WDEG_D, WDEG_HEURISTICS, WDEG_M, WDEG_N, WDEG_SEEDS, WDEG_T, type WdegHeuristic, type WdegRow } from "@/lib/algorithms/wdeg";

/** wdegRows() (recomputed by a unit test). */
export const WDEG_RECORDED: WdegRow[] = [
  { problem: "random", heuristic: "lex", seeds: 30, finished: 1, median: 100000, mean: 79030, coreDepth: null },
  { problem: "random", heuristic: "dom", seeds: 30, finished: 30, median: 888, mean: 2278, coreDepth: null },
  { problem: "random", heuristic: "domdeg", seeds: 30, finished: 30, median: 514, mean: 888, coreDepth: null },
  { problem: "random", heuristic: "domwdeg", seeds: 30, finished: 30, median: 625, mean: 1159, coreDepth: null },
  { problem: "core", heuristic: "lex", seeds: 30, finished: 1, median: 100000, mean: 29, coreDepth: 11.4 },
  { problem: "core", heuristic: "dom", seeds: 30, finished: 4, median: 100000, mean: 27760, coreDepth: 40.5 },
  { problem: "core", heuristic: "domdeg", seeds: 30, finished: 29, median: 6608, mean: 13286, coreDepth: 30.6 },
  { problem: "core", heuristic: "domwdeg", seeds: 30, finished: 30, median: 872, mean: 1313, coreDepth: 13.3 },
  { problem: "queens30", heuristic: "lex", seeds: 1, finished: 0, median: 100000, mean: null, coreDepth: null },
  { problem: "queens30", heuristic: "dom", seeds: 1, finished: 1, median: 147, mean: 147, coreDepth: null },
  { problem: "queens30", heuristic: "domdeg", seeds: 1, finished: 1, median: 147, mean: 147, coreDepth: null },
  { problem: "queens30", heuristic: "domwdeg", seeds: 1, finished: 1, median: 153, mean: 153, coreDepth: null },
  { problem: "queens60", heuristic: "lex", seeds: 1, finished: 0, median: 100000, mean: null, coreDepth: null },
  { problem: "queens60", heuristic: "dom", seeds: 1, finished: 1, median: 1725, mean: 1725, coreDepth: null },
  { problem: "queens60", heuristic: "domdeg", seeds: 1, finished: 1, median: 1725, mean: 1725, coreDepth: null },
  { problem: "queens60", heuristic: "domwdeg", seeds: 1, finished: 1, median: 2270, mean: 2270, coreDepth: null },
];

type T = (en: string, zh: string) => string;
export const heuristicLabel = (t: T, h: string) =>
  h === "lex" ? t("fixed order", "固定顺序") : h === "dom" ? t("smallest domain (dom)", "最小定义域（dom）") : h === "domdeg" ? t("dom/deg", "dom/deg") : t("dom/wdeg", "dom/wdeg");
const problemLabel = (t: T, p: string) =>
  p === "random"
    ? t("random, satisfiable", "随机，可满足")
    : p === "core"
      ? t("random + unsatisfiable core", "随机 + 不可满足核心")
      : t(`${p.slice(6)}-queens`, `${p.slice(6)} 皇后`);

const row = (p: string, h: string) => WDEG_RECORDED.find((r) => r.problem === p && r.heuristic === h);

/** dom/wdeg: constraints that keep emptying domains pull their variables to the front of the order. */
export function WdegLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const dd = row("core", "domdeg");
  const dw = row("core", "domwdeg");
  const ratio = dd && dw ? dw.median / dd.median : 1;
  const answer = ratio > 1.25 ? 0 : ratio >= 0.75 ? 1 : ratio >= 0.2 ? 2 : 3;
  return (
    <div className="space-y-3 border border-line p-3" data-wdeg-lab>
      <h3 className="font-medium">{t("Learning from dead ends: weighting constraints", "从死路中学习：给约束加权")}</h3>
      <p className="text-sm">
        {t(
          "Smallest domain first (dom) and dom/deg look only at the current state: how many values a variable has left, and how many constraints tie it to unassigned variables. They forget where the search has failed before. dom/wdeg keeps a weight on every constraint, starting at 1, and adds 1 each time forward checking through that constraint empties a domain. It chooses the variable with the smallest domain size divided by the total weight of its constraints to unassigned variables. A constraint that keeps causing dead ends pulls its variables to the front, even after backtracking has undone the assignments that exposed it.",
          "最小定义域优先（dom）和 dom/deg 只看当前状态：一个变量还剩几个值，有几个约束把它和未赋值变量连在一起。它们不记得搜索以前在哪里失败过。dom/wdeg 给每个约束一个权重，初始为 1，每当通过该约束的前向检查清空一个定义域，就加 1。它选择定义域大小除以其与未赋值变量之间约束总权重最小的变量。一个反复造成死路的约束会把它的变量拉到前面，即使回溯已经撤销了暴露它的那些赋值。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `After Boussemart, Hemery, Lecoutre and Sais, "Boosting systematic search by weighting constraints" (ECAI 2004). Chronological backtracking with forward checking; values in increasing order; ties go to the lower-numbered variable; a variable with no constraint to another unassigned variable comes last. Random instances: ${WDEG_N} variables with ${WDEG_D} values, ${WDEG_M} constraints between random pairs, each forbidding ${WDEG_T} of the ${WDEG_D * WDEG_D} value pairs, with a planted solution so they are satisfiable. Core instances add three variables x, y, z at random positions, tied only to each other by x < y, y < z and z < x, so the instance has no solution. ${WDEG_SEEDS} instances each, ${WDEG_BUDGET.toLocaleString("en-US")} nodes (assignments tried) at most.`,
          `参照 Boussemart、Hemery、Lecoutre 和 Sais 的《Boosting systematic search by weighting constraints》（ECAI 2004）。带前向检查的按时间顺序回溯；值按从小到大尝试；平局时编号小的变量优先；与其他未赋值变量之间没有约束的变量排最后。随机实例：${WDEG_N} 个变量、每个 ${WDEG_D} 个值，${WDEG_M} 个约束连接随机的变量对，每个约束禁止 ${WDEG_D * WDEG_D} 个值对中的 ${WDEG_T} 个，并植入了一个解，所以可满足。核心实例在随机位置加入三个变量 x、y、z，它们只通过 x < y、y < z、z < x 相互约束，所以实例无解。每种 ${WDEG_SEEDS} 个实例，最多 ${WDEG_BUDGET.toLocaleString("en-US")} 个节点（尝试的赋值）。`,
        )}
      </p>
      <WdegExplorer />
      {dd && dw && (
        <Predict
          question={{
            en: `On the ${dd.seeds} instances with an unsatisfiable core, dom/deg needs a median of ${dd.median.toLocaleString("en-US")} nodes to prove there is no solution. What does dom/wdeg need?`,
            zh: `在 ${dd.seeds} 个带不可满足核心的实例上，dom/deg 证明无解所需节点数的中位数是 ${dd.median.toLocaleString("en-US")}。dom/wdeg 需要多少？`,
          }}
          options={[
            { en: "More than dom/deg", zh: "比 dom/deg 多" },
            { en: "About the same (within 25%)", zh: "差不多（相差 25% 以内）" },
            { en: "Between a fifth and three quarters as many", zh: "是它的五分之一到四分之三" },
            { en: "Less than a fifth as many", zh: "不到它的五分之一" },
          ]}
          answer={answer}
          explanation={{
            en: `A median of ${dw.median.toLocaleString("en-US")}, and it finishes all ${dw.seeds} instances (dom/deg: ${dd.finished}). Every refutation of the core empties a domain through one of its three constraints, so their weights grow with each failure, and after a backtrack the core variables win the ratio sooner. dom/wdeg chooses them at a mean depth of ${dw.coreDepth!.toFixed(1)} assigned variables, against ${dd.coreDepth!.toFixed(1)} for dom/deg, which keeps choosing random variables with small domains first. The shallower the core is refuted, the fewer partial assignments of the random part the search has to go back through, refuting the core again under each.`,
            zh: `中位数为 ${dw.median.toLocaleString("en-US")}，并且 ${dw.seeds} 个实例全部完成（dom/deg：${dd.finished} 个）。每次驳倒核心都会通过它的三个约束之一清空一个定义域，所以它们的权重随每次失败增长，回溯之后核心变量更早在比值上胜出。dom/wdeg 选它们时平均已有 ${dw.coreDepth!.toFixed(1)} 个变量赋值，dom/deg 则是 ${dd.coreDepth!.toFixed(1)} 个，因为它总是先选随机部分中定义域小的变量。核心在越浅处被驳倒，搜索需要退回重走的随机部分的部分赋值就越少，而在每个这样的部分赋值下都要再驳倒一次核心。`,
          }}
          onReveal={() => setRevealed(true)}
        />
      )}
      {revealed && <WdegTable />}
    </div>
  );
}

const VIEW = 3000;

export function WdegExplorer({ initialHeuristic = "domwdeg" as WdegHeuristic, initialProblem = "core", initialSeed = 0 }) {
  const { t } = useT();
  const [h, setH] = useState<WdegHeuristic>(initialHeuristic);
  const [problem, setProblem] = useState(initialProblem);
  const [s, setS] = useState(initialSeed);
  const inst = useMemo(() => wdegInstance(problem, s), [problem, s]);
  const full = useMemo(() => wdegSearch(inst.csp, h, WDEG_BUDGET), [inst, h]);
  const trace = useMemo(() => wdegSearch(inst.csp, h, VIEW, true), [inst, h]);
  const shown = trace.picks!.length;
  const [kRaw, setK] = useState(shown);
  const k = Math.min(Math.max(1, kRaw), shown);
  const at = useMemo(() => wdegSearch(inst.csp, h, k, true), [inst, h, k]);
  const nb = useMemo(() => neighbours(inst.csp), [inst]);
  const n = inst.csp.n;
  const assigned = at.assignment!;
  const dom = at.domains!;
  const wdeg = (x: number) => nb[x].reduce((a, e) => a + (assigned[e.u] < 0 ? at.weights[e.c] : 0), 0);
  const next = at.next ?? -1;
  const heavy = at.weights
    .map((w, c) => ({ w, c }))
    .filter((x) => x.w > 1)
    .sort((a, b) => b.w - a.w || a.c - b.c)
    .slice(0, 5);
  const isCore = (x: number) => inst.core.includes(x);
  const W = 600;
  const H = 110;
  const px = (i: number) => 4 + ((W - 8) * i) / Math.max(1, shown - 1);
  const py = (d: number) => 6 + ((H - 12) * d) / n;
  const line = trace.depths!.map((d, i) => `${px(i).toFixed(1)},${py(d).toFixed(1)}`).join(" ");
  const outcome = full.finished ? (full.solution ? t("finds a solution", "找到解") : t("proves there is no solution", "证明无解")) : t("runs out of budget", "预算用完");
  return (
    <div className="space-y-2 border border-line p-3" data-wdeg={`${h}|${problem}|${s + 1}|${full.finished ? full.nodes : "-"}|${k}|${next}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("variable ordering", "变量排序")}</span>
          <select className={`${selectClass} max-w-full`} value={h} onChange={(e) => setH(e.target.value as WdegHeuristic)}>
            {WDEG_HEURISTICS.map((x) => (
              <option key={x} value={x}>
                {heuristicLabel(t, x)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("weighting instances", "加权实例")}</span>
          <select className={`${selectClass} max-w-full`} value={problem} onChange={(e) => setProblem(e.target.value)}>
            {["core", "random"].map((p) => (
              <option key={p} value={p}>
                {problemLabel(t, p)}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <Slider label={t("weighting instance", "加权实例编号")} value={s} min={0} max={WDEG_SEEDS - 1} onChange={setS} format={(v) => t(`${v + 1} of ${WDEG_SEEDS}`, `第 ${v + 1} 个，共 ${WDEG_SEEDS} 个`)} />
        </div>
      </div>
      <Slider label={t("weighting nodes shown", "显示的加权节点数")} value={k} min={1} max={shown} onChange={setK} format={(v) => `${v.toLocaleString("en-US")} / ${shown.toLocaleString("en-US")}`} />
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={t(`Depth of each node in the first ${shown} nodes; core variables marked`, `前 ${shown} 个节点各自的深度；核心变量已标出`)}>
        <rect x={0} y={0} width={W} height={H} fill="none" stroke="var(--border)" />
        <polyline points={line} fill="none" stroke="var(--frontier)" strokeWidth={1} />
        {trace.picks!.map((x, i) => (isCore(x) ? <circle key={i} cx={px(i)} cy={py(trace.depths![i])} r={1.6} fill="var(--current)" /> : null))}
        <line x1={px(k - 1)} x2={px(k - 1)} y1={0} y2={H} stroke="var(--text)" strokeDasharray="3 2" />
      </svg>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Blue: the number of variables already assigned (depth, top = 0, bottom = ${n}) at each of the first ${shown.toLocaleString("en-US")} nodes. Amber dots: nodes that assign a core variable. Dashed line: the node shown below.`,
          `蓝线：前 ${shown.toLocaleString("en-US")} 个节点中每个节点处已赋值的变量数（深度，顶部 = 0，底部 = ${n}）。琥珀色点：给核心变量赋值的节点。虚线：下方显示的节点。`,
        )}
      </p>
      <div className="flex flex-wrap gap-1" role="list" aria-label={t("Variables after the nodes shown", "所示节点之后的变量")}>
        {Array.from({ length: n }, (_, x) => {
          const a = assigned[x] >= 0;
          const label = a ? t(`x${x}: assigned ${assigned[x]}`, `x${x}：已赋值 ${assigned[x]}`) : t(`x${x}: ${dom[x].length} ${dom[x].length === 1 ? "value" : "values"} left, weight ${wdeg(x)}`, `x${x}：剩 ${dom[x].length} 个值，权重 ${wdeg(x)}`);
          return (
            <span
              key={x}
              role="listitem"
              title={label}
              aria-label={label}
              className={`flex h-7 w-7 items-center justify-center border font-mono text-[10px] ${x === next ? "bg-[var(--current)]/40" : a ? "bg-[var(--explored)]/30" : ""} ${isCore(x) ? "border-2 border-[var(--current)]" : "border-line"}`}
            >
              {a ? assigned[x] : dom[x].length}
            </span>
          );
        })}
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "One square per variable: the value if assigned (tinted), otherwise the number of values left. Thick amber border: core variable. Amber fill: the variable the heuristic chooses next.",
          "每个方格一个变量：已赋值的显示其值（着色），否则显示剩余值的个数。粗琥珀色边框：核心变量。琥珀色填充：启发式接下来选择的变量。",
        )}
      </p>
      <p className="text-sm">
        {next >= 0
          ? t(
              `After ${k.toLocaleString("en-US")} nodes, ${heuristicLabel(t, h)} chooses x${next}${isCore(next) ? " (a core variable)" : ""}: ${dom[next].length} ${dom[next].length === 1 ? "value" : "values"} left, constraint weight ${wdeg(next)} to unassigned variables.`,
              `${k.toLocaleString("en-US")} 个节点之后，${heuristicLabel(t, h)} 选择 x${next}${isCore(next) ? "（一个核心变量）" : ""}：剩 ${dom[next].length} 个值，与未赋值变量之间的约束权重为 ${wdeg(next)}。`,
            )
          : t(`The search ended within ${k.toLocaleString("en-US")} nodes.`, `搜索在 ${k.toLocaleString("en-US")} 个节点内结束。`)}{" "}
        {heavy.length
          ? t(
              `Heaviest constraints so far: ${heavy.map((x) => `x${inst.csp.pairs[x.c][0]}–x${inst.csp.pairs[x.c][1]} ${x.w}`).join(", ")}.`,
              `目前最重的约束：${heavy.map((x) => `x${inst.csp.pairs[x.c][0]}–x${inst.csp.pairs[x.c][1]} ${x.w}`).join("，")}。`,
            )
          : t("No constraint has emptied a domain yet.", "还没有约束清空过定义域。")}{" "}
        {t(
          `The whole search ${outcome}${full.finished ? ` after ${full.nodes.toLocaleString("en-US")} nodes` : ` (${WDEG_BUDGET.toLocaleString("en-US")} nodes)`}.`,
          `整个搜索${full.finished ? `在 ${full.nodes.toLocaleString("en-US")} 个节点后` : `（${WDEG_BUDGET.toLocaleString("en-US")} 个节点）`}${outcome}。`,
        )}
      </p>
    </div>
  );
}

export function WdegTable({ rows = WDEG_RECORDED }: { rows?: WdegRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const best = (p: string) => Math.min(...rows.filter((r) => r.problem === p).map((r) => r.median));
  const r = (p: string, h: string) => rows.find((x) => x.problem === p && x.heuristic === h)!;
  const f = (x: number) => x.toLocaleString("en-US");
  return (
    <div className="space-y-2" data-wdeg-table={rows.map((x) => `${x.problem}/${x.heuristic}:${x.finished}/${x.median}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Variable ordering comparison table", "变量排序对比表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-36`}>{t("instances", "实例")}</th>
              <th className={`${head} min-w-36`}>{t("ordering", "排序")}</th>
              <th className={head}>{t("finished", "完成")}</th>
              <th className={head}>{t("median nodes", "节点中位数")}</th>
              <th className={head}>{t("mean, finished", "均值（已完成）")}</th>
              <th className={head}>{t("depth of core choices", "核心变量被选时的深度")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={`${x.problem}${x.heuristic}`} className="border-t border-line">
                <td className={cell}>{problemLabel(t, x.problem)}</td>
                <td className={cell}>{heuristicLabel(t, x.heuristic)}</td>
                <td className={cell}>{`${x.finished}/${x.seeds}`}</td>
                <td className={`${cell} ${x.median === best(x.problem) ? "text-[var(--frontier)]" : ""}`}>{x.finished * 2 > x.seeds ? f(x.median) : `> ${f(WDEG_BUDGET)}`}</td>
                <td className={cell}>{x.mean === null ? "–" : f(x.mean)}</td>
                <td className={cell}>{x.coreDepth === null ? "–" : x.coreDepth.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Finished: the search found a solution or proved there is none within ${f(WDEG_BUDGET)} nodes. Median nodes counts unfinished runs as the budget; the lowest median for each kind of instance is highlighted. Depth of core choices: the mean number of variables already assigned when a core variable is chosen, over every node of every run. n-queens is one instance, so it has one run per ordering.`,
          `完成：在 ${f(WDEG_BUDGET)} 个节点内找到解或证明无解。节点中位数把未完成的运行按预算计；每类实例中位数最低者高亮。核心变量被选时的深度：在所有运行的所有节点上，核心变量被选时已赋值变量数的平均值。n 皇后只有一个实例，所以每种排序只运行一次。`,
        )}
      </p>
      {rows.length > 0 && (
        <p className="text-sm">
          {t(
            `A fixed order fails almost everywhere. On the core instances, smallest domain first finishes only ${r("core", "dom").finished} of ${r("core", "dom").seeds}: it chooses the core variables at a mean depth of ${r("core", "dom").coreDepth!.toFixed(1)}, after nearly the whole random part, so each refutation of the core sends it back into the random part for the next one. dom/deg finishes ${r("core", "domdeg").finished} at depth ${r("core", "domdeg").coreDepth!.toFixed(1)}; dom/wdeg finishes all of them at depth ${r("core", "domwdeg").coreDepth!.toFixed(1)}, with a median of ${f(r("core", "domwdeg").median)} nodes against ${f(r("core", "domdeg").median)}. The weights are not free: on the satisfiable random instances dom/wdeg needs a median of ${f(r("random", "domwdeg").median)} nodes against ${f(r("random", "domdeg").median)} for dom/deg, and on 60-queens ${f(r("queens60", "domwdeg").median)} against ${f(r("queens60", "dom").median)},. One possible reason, not tested here, is that dead ends met early keep steering the order after they stop mattering. The gain comes from a small part of the problem that causes every failure; these instances were built to have one.`,
            `固定顺序几乎处处失败。在核心实例上，最小定义域优先只完成 ${r("core", "dom").seeds} 个中的 ${r("core", "dom").finished} 个：它选核心变量时的平均深度为 ${r("core", "dom").coreDepth!.toFixed(1)}，几乎在整个随机部分之后，所以每次驳倒核心都把它送回随机部分去做下一次。dom/deg 完成 ${r("core", "domdeg").finished} 个，深度 ${r("core", "domdeg").coreDepth!.toFixed(1)}；dom/wdeg 全部完成，深度 ${r("core", "domwdeg").coreDepth!.toFixed(1)}，节点中位数 ${f(r("core", "domwdeg").median)}，对比 ${f(r("core", "domdeg").median)}。权重并非没有代价：在可满足的随机实例上，dom/wdeg 的节点中位数为 ${f(r("random", "domwdeg").median)}，dom/deg 为 ${f(r("random", "domdeg").median)}；在 60 皇后上为 ${f(r("queens60", "domwdeg").median)} 对 ${f(r("queens60", "dom").median)}。一个可能的原因（这里没有检验）是早期遇到的死路在不再重要之后仍在左右顺序。收益来自问题中造成所有失败的一小部分；这些实例就是特意构造成有这样一部分的。`,
          )}
        </p>
      )}
    </div>
  );
}
