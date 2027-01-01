"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { lookaheadDomains, macSearch, LOOKAHEADS, MAC_BUDGET, MAC_CONFIGS, type Lookahead, type MacRow } from "@/lib/algorithms/mac";
import { wdegInstance, WDEG_SEEDS, type WdegHeuristic } from "@/lib/algorithms/wdeg";
import { heuristicLabel } from "./WdegLab";

/** macRows() (recomputed by a unit test). */
export const MAC_RECORDED: MacRow[] = [
  { problem: "random", look: "none", heuristic: "domwdeg", seeds: 30, finished: 0, nodes: 100000, checks: 168340 },
  { problem: "random", look: "fc", heuristic: "domdeg", seeds: 30, finished: 30, nodes: 514, checks: 12581 },
  { problem: "random", look: "fc", heuristic: "domwdeg", seeds: 30, finished: 30, nodes: 625, checks: 14545 },
  { problem: "random", look: "mac", heuristic: "domdeg", seeds: 30, finished: 30, nodes: 64, checks: 30199 },
  { problem: "random", look: "mac", heuristic: "domwdeg", seeds: 30, finished: 30, nodes: 60, checks: 27320 },
  { problem: "core", look: "none", heuristic: "domwdeg", seeds: 30, finished: 0, nodes: 100000, checks: 166483 },
  { problem: "core", look: "fc", heuristic: "domdeg", seeds: 30, finished: 29, nodes: 6608, checks: 93021 },
  { problem: "core", look: "fc", heuristic: "domwdeg", seeds: 30, finished: 30, nodes: 872, checks: 13365 },
  { problem: "core", look: "mac", heuristic: "domdeg", seeds: 30, finished: 30, nodes: 0, checks: 3876 },
  { problem: "core", look: "mac", heuristic: "domwdeg", seeds: 30, finished: 30, nodes: 0, checks: 3876 },
  { problem: "pigeon", look: "none", heuristic: "domwdeg", seeds: 30, finished: 0, nodes: 100000, checks: 172104 },
  { problem: "pigeon", look: "fc", heuristic: "domdeg", seeds: 30, finished: 29, nodes: 7039, checks: 94287 },
  { problem: "pigeon", look: "fc", heuristic: "domwdeg", seeds: 30, finished: 30, nodes: 1061, checks: 22933 },
  { problem: "pigeon", look: "mac", heuristic: "domdeg", seeds: 30, finished: 30, nodes: 418, checks: 83291 },
  { problem: "pigeon", look: "mac", heuristic: "domwdeg", seeds: 30, finished: 30, nodes: 152, checks: 46167 },
  { problem: "queens30", look: "none", heuristic: "domwdeg", seeds: 1, finished: 0, nodes: 100000, checks: 862032 },
  { problem: "queens30", look: "fc", heuristic: "domdeg", seeds: 1, finished: 1, nodes: 147, checks: 9132 },
  { problem: "queens30", look: "fc", heuristic: "domwdeg", seeds: 1, finished: 1, nodes: 153, checks: 9198 },
  { problem: "queens30", look: "mac", heuristic: "domdeg", seeds: 1, finished: 1, nodes: 54, checks: 191859 },
  { problem: "queens30", look: "mac", heuristic: "domwdeg", seeds: 1, finished: 1, nodes: 54, checks: 192080 },
  { problem: "queens60", look: "none", heuristic: "domwdeg", seeds: 1, finished: 0, nodes: 100000, checks: 1641990 },
  { problem: "queens60", look: "fc", heuristic: "domdeg", seeds: 1, finished: 1, nodes: 1725, checks: 91969 },
  { problem: "queens60", look: "fc", heuristic: "domwdeg", seeds: 1, finished: 1, nodes: 2270, checks: 107071 },
  { problem: "queens60", look: "mac", heuristic: "domdeg", seeds: 1, finished: 1, nodes: 511, checks: 2848237 },
  { problem: "queens60", look: "mac", heuristic: "domwdeg", seeds: 1, finished: 1, nodes: 658, checks: 2887248 },
];

type T = (en: string, zh: string) => string;
export const lookLabel = (t: T, l: string) => (l === "none" ? t("no look-ahead", "不向前看") : l === "fc" ? t("forward checking", "前向检查") : t("maintaining arc consistency", "维持弧一致性"));
const problemLabel = (t: T, p: string) =>
  p === "random"
    ? t("random, satisfiable", "随机，可满足")
    : p === "core"
      ? t("random + order core", "随机 + 次序核心")
      : p === "pigeon"
        ? t("random + pigeonhole core", "随机 + 鸽巢核心")
        : t(`${p.slice(6)}-queens`, `${p.slice(6)} 皇后`);
const f = (x: number) => x.toLocaleString("en-US");

/** Maintaining arc consistency: how much propagation is worth its checks. */
export function MacLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const row = (p: string, l: string, h: string) => MAC_RECORDED.find((r) => r.problem === p && r.look === l && r.heuristic === h);
  const fc = row("pigeon", "fc", "domwdeg");
  const mac = row("pigeon", "mac", "domwdeg");
  const ratio = fc && mac ? mac.checks / fc.checks : 1;
  const answer = ratio < 0.5 ? 0 : ratio <= 1.25 ? 1 : ratio <= 3 ? 2 : 3;
  return (
    <div className="space-y-3 border border-line p-3" data-mac-lab>
      <h3 className="font-medium">{t("How far to propagate: forward checking against maintaining arc consistency", "传播多远：前向检查与维持弧一致性")}</h3>
      <p className="text-sm">
        {t(
          "Forward checking looks one step ahead: after an assignment, it removes the values the new value rules out, but only from the assigned variable's neighbours. Maintaining arc consistency (MAC) keeps going: whenever a domain shrinks, each unassigned neighbour of that variable drops the values left with no support in it, and so on until nothing changes. It detects dead ends sooner and so visits fewer nodes, but every node costs more constraint checks. Which is cheaper overall was long debated; Sabin and Freuder argued that MAC often wins.",
          "前向检查只向前看一步：赋值之后，它删去新值排除的那些值，但只在被赋值变量的邻居中删。维持弧一致性（MAC）继续往下做：每当一个定义域缩小，这个变量的每个未赋值邻居都删去在它那里找不到支持的值，如此反复，直到不再变化。它更早发现死路，所以访问的节点更少，但每个节点要做更多约束检查。哪种总体更便宜曾长期争论不休；Sabin 和 Freuder 认为 MAC 常常胜出。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `After Sabin and Freuder, "Contradicting conventional wisdom in constraint satisfaction" (PPCP 1994). MAC here is AC-3 with a queue of variables whose domain shrank, run once on the whole problem before the search and after forward checking at every node. No look-ahead checks a new value only against assigned variables. The variable order is dom/deg or dom/wdeg from the weighting lab above; a dead end (violated constraint or emptied domain) adds 1 to the weight of the constraint responsible. A constraint check is one test of one pair of values against one constraint. The instances are the weighting lab's, plus a pigeonhole core: four extra variables that must all differ and stay below 3. Arc consistency refutes the order core (x < y < z < x) outright, but not the pigeonhole core, where every value left has a support in every neighbour.`,
          `参照 Sabin 和 Freuder 的《Contradicting conventional wisdom in constraint satisfaction》（PPCP 1994）。这里的 MAC 是以"定义域缩小过的变量"为队列的 AC-3，在搜索前对整个问题运行一次，并在每个节点的前向检查之后运行。不向前看只把新值与已赋值变量比对。变量顺序采用上面加权实验中的 dom/deg 或 dom/wdeg；死路（违反约束或清空定义域）给造成它的约束权重加 1。一次约束检查是用一个约束检验一对值。实例取自加权实验，外加一个鸽巢核心：四个额外变量必须两两不同且都小于 3。弧一致性能直接驳倒次序核心（x < y < z < x），却驳不倒鸽巢核心，因为那里剩下的每个值在每个邻居中都有支持。`,
        )}
      </p>
      <MacExplorer />
      {fc && mac && (
        <Predict
          question={{
            en: `On the ${fc.seeds} pigeonhole-core instances with dom/wdeg, MAC proves there is no solution in a median of ${f(mac.nodes)} nodes against ${f(fc.nodes)} for forward checking. How do their constraint checks compare?`,
            zh: `在 ${fc.seeds} 个鸽巢核心实例上使用 dom/wdeg，MAC 证明无解所需节点数的中位数为 ${f(mac.nodes)}，前向检查为 ${f(fc.nodes)}。它们的约束检查次数相比如何？`,
          }}
          options={[
            { en: "MAC makes fewer than half as many", zh: "MAC 不到前向检查的一半" },
            { en: "About the same (within 25%)", zh: "差不多（相差 25% 以内）" },
            { en: "MAC makes 1.25 to 3 times as many", zh: "MAC 是前向检查的 1.25 到 3 倍" },
            { en: "MAC makes more than 3 times as many", zh: "MAC 超过前向检查的 3 倍" },
          ]}
          answer={answer}
          explanation={{
            en: `MAC makes ${f(mac.checks)} against ${f(fc.checks)}, ${ratio.toFixed(1)} times as many, despite visiting ${(fc.nodes / mac.nodes).toFixed(1)} times fewer nodes. After forward checking, each MAC node keeps revising arcs until nothing changes, and each revision tests values against the neighbour's whole remaining domain. With dom/deg the balance shifts: forward checking needs ${f(row("pigeon", "fc", "domdeg")!.nodes)} nodes and ${f(row("pigeon", "fc", "domdeg")!.checks)} checks, MAC ${f(row("pigeon", "mac", "domdeg")!.nodes)} nodes and ${f(row("pigeon", "mac", "domdeg")!.checks)} checks, so MAC is cheaper there. Whether propagation pays depends on how much search the variable order leaves for it to save.`,
            zh: `MAC 做了 ${f(mac.checks)} 次，前向检查 ${f(fc.checks)} 次，是它的 ${ratio.toFixed(1)} 倍，尽管节点数只有它的 1/${(fc.nodes / mac.nodes).toFixed(1)}。在前向检查之后，MAC 的每个节点还要继续修正弧直到不再变化，每次修正都要把值与邻居剩下的整个定义域逐一检验。换成 dom/deg，天平就倒向另一边：前向检查需要 ${f(row("pigeon", "fc", "domdeg")!.nodes)} 个节点、${f(row("pigeon", "fc", "domdeg")!.checks)} 次检查，MAC 需要 ${f(row("pigeon", "mac", "domdeg")!.nodes)} 个节点、${f(row("pigeon", "mac", "domdeg")!.checks)} 次检查，所以那里 MAC 更便宜。传播是否划算，取决于变量顺序留给它多少搜索可省。`,
          }}
          onReveal={() => setRevealed(true)}
        />
      )}
      {revealed && <MacTable />}
    </div>
  );
}

const VIEW = 3000;
const EXPLORER_PROBLEMS = ["pigeon", "random", "core", "queens30"];

export function MacExplorer({ initialLook = "mac" as Lookahead, initialHeuristic = "domwdeg" as WdegHeuristic, initialProblem = "pigeon", initialSeed = 0 }) {
  const { t } = useT();
  const [look, setLook] = useState<Lookahead>(initialLook);
  const [h, setH] = useState<WdegHeuristic>(initialHeuristic);
  const [problem, setProblem] = useState(initialProblem);
  const [s, setS] = useState(initialSeed);
  const inst = useMemo(() => wdegInstance(problem, s), [problem, s]);
  const full = useMemo(() => macSearch(inst.csp, look, h, MAC_BUDGET), [inst, look, h]);
  const shown = Math.min(full.nodes, VIEW);
  const [kRaw, setK] = useState<number | null>(null);
  const k = shown === 0 ? 0 : Math.min(Math.max(1, kRaw ?? Math.ceil(shown / 2)), shown);
  const at = useMemo(() => macSearch(inst.csp, look, h, k, true), [inst, look, h, k]);
  const assignment = at.assignment!;
  const la = useMemo(() => lookaheadDomains(inst.csp, assignment), [inst, assignment]);
  const n = inst.csp.n;
  const assignedCount = assignment.filter((v) => v >= 0).length;
  const left = (d: number[][] | null) => (d ? d.reduce((a, x, i) => a + (assignment[i] < 0 ? x.length : 0), 0) : 0);
  const fcLeft = left(la.fc);
  const macLeft = left(la.mac);
  const outcome = full.finished ? (full.solution ? t("finds a solution", "找到解") : t("proves there is no solution", "证明无解")) : t("runs out of budget", "预算用完");
  const sel = (label: string, value: string, set: (v: string) => void, opts: [string, string][]) => (
    <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
      <span className="font-mono text-muted">{label}</span>
      <select className={`${selectClass} max-w-full`} value={value} onChange={(e) => set(e.target.value)}>
        {opts.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="space-y-2 border border-line p-3" data-mac={`${look}|${h}|${problem}|${s + 1}|${full.finished ? full.nodes : "-"}|${full.checks}|${k}|${la.fc ? fcLeft : "wipe"}|${la.mac ? macLeft : "wipe"}`}>
      <div className="flex flex-wrap items-end gap-4">
        {sel(t("look-ahead", "向前看"), look, (v) => setLook(v as Lookahead), LOOKAHEADS.map((l) => [l, lookLabel(t, l)]))}
        {sel(t("look-ahead ordering", "向前看的变量排序"), h, (v) => setH(v as WdegHeuristic), (["domdeg", "domwdeg"] as const).map((x) => [x, heuristicLabel(t, x)]))}
        {sel(t("look-ahead instances", "向前看的实例"), problem, setProblem, EXPLORER_PROBLEMS.map((p) => [p, problemLabel(t, p)]))}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Slider label={t("look-ahead instance", "向前看的实例编号")} value={s} min={0} max={problem.startsWith("queens") ? 0 : WDEG_SEEDS - 1} onChange={setS} format={(v) => (problem.startsWith("queens") ? t("one board", "一个棋盘") : t(`${v + 1} of ${WDEG_SEEDS}`, `第 ${v + 1} 个，共 ${WDEG_SEEDS} 个`))} />
        {shown > 0 && <Slider label={t("look-ahead node", "向前看的节点")} value={k} min={1} max={shown} onChange={setK} format={(v) => `${f(v)} / ${f(shown)}`} />}
      </div>
      <div className="flex flex-wrap gap-1" role="list" aria-label={t("Unassigned domains under forward checking and arc consistency", "前向检查与弧一致性下的未赋值定义域")}>
        {Array.from({ length: n }, (_, x) => {
          const a = assignment[x] >= 0;
          const fx = la.fc ? la.fc[x].length : 0;
          const mx = la.mac ? la.mac[x].length : 0;
          const label = a
            ? t(`x${x}: assigned ${assignment[x]}`, `x${x}：已赋值 ${assignment[x]}`)
            : t(`x${x}: ${fx} left after forward checking, ${mx} after arc consistency`, `x${x}：前向检查后剩 ${fx} 个，弧一致性后剩 ${mx} 个`);
          return (
            <span
              key={x}
              role="listitem"
              title={label}
              aria-label={label}
              className={`flex h-8 w-9 flex-col items-center justify-center border font-mono text-[10px] leading-tight ${a ? "bg-[var(--explored)]/30" : ""} ${!a && la.fc && la.mac && mx < fx ? "border-2 border-[var(--frontier)]" : inst.core.includes(x) ? "border-[var(--current)]" : "border-line"}`}
            >
              {a ? (
                assignment[x]
              ) : (
                <>
                  <span>{fx}</span>
                  <span className="text-muted">{la.mac ? mx : "∅"}</span>
                </>
              )}
            </span>
          );
        })}
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "One square per variable at the node shown: the value if assigned (tinted); otherwise the values left after forward checking (top) and after arc consistency (bottom, ∅ = some domain emptied). Thick blue border: arc consistency removes more there. Amber border: core variable.",
          "所示节点处每个变量一个方格：已赋值的显示其值（着色）；否则上面是前向检查后剩下的值数，下面是弧一致性后剩下的值数（∅ = 有定义域被清空）。粗蓝色边框：弧一致性在那里删得更多。琥珀色边框：核心变量。",
        )}
      </p>
      <p className="text-sm">
        {shown > 0
          ? t(
              `After ${f(k)} nodes, ${assignedCount} variables are assigned. On that partial assignment forward checking leaves ${fcLeft} values in the unassigned domains (${f(la.fcChecks)} checks)${la.mac ? `; arc consistency leaves ${macLeft} (${f(la.macChecks)} checks in all)` : `; arc consistency empties a domain (${f(la.macChecks)} checks in all), so MAC would back up here`}. `,
              `${f(k)} 个节点之后，有 ${assignedCount} 个变量已赋值。在这个部分赋值上，前向检查在未赋值定义域中留下 ${fcLeft} 个值（${f(la.fcChecks)} 次检查）${la.mac ? `；弧一致性留下 ${macLeft} 个（共 ${f(la.macChecks)} 次检查）` : `；弧一致性清空了一个定义域（共 ${f(la.macChecks)} 次检查），所以 MAC 会在这里回退`}。`,
            )
          : t("Arc consistency before the search already empties a domain, so no node is needed. ", "搜索之前的弧一致性就已清空一个定义域，所以一个节点也不需要。")}
        {t(
          `The whole search with ${lookLabel(t, look)} and ${heuristicLabel(t, h)} ${outcome}${full.finished ? ` after ${f(full.nodes)} nodes` : ` (${f(MAC_BUDGET)} nodes)`} and ${f(full.checks)} constraint checks.`,
          `使用${lookLabel(t, look)}和 ${heuristicLabel(t, h)} 的整个搜索${full.finished ? `在 ${f(full.nodes)} 个节点后` : `（${f(MAC_BUDGET)} 个节点）`}${outcome}，共 ${f(full.checks)} 次约束检查。`,
        )}
      </p>
    </div>
  );
}

export function MacTable({ rows = MAC_RECORDED }: { rows?: MacRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const r = (p: string, l: string, h: string) => rows.find((x) => x.problem === p && x.look === l && x.heuristic === h)!;
  const bestChecks = (p: string) => Math.min(...rows.filter((x) => x.problem === p && x.finished * 2 > x.seeds).map((x) => x.checks));
  return (
    <div className="space-y-2" data-mac-table={rows.map((x) => `${x.problem}/${x.look}/${x.heuristic}:${x.finished}/${x.nodes}/${x.checks}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Look-ahead comparison table", "向前看对比表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-36`}>{t("instances", "实例")}</th>
              <th className={`${head} min-w-36`}>{t("look-ahead", "向前看")}</th>
              <th className={head}>{t("ordering", "排序")}</th>
              <th className={head}>{t("finished", "完成")}</th>
              <th className={head}>{t("median nodes", "节点中位数")}</th>
              <th className={head}>{t("median checks", "检查次数中位数")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={`${x.problem}${x.look}${x.heuristic}`} className="border-t border-line">
                <td className={cell}>{problemLabel(t, x.problem)}</td>
                <td className={cell}>{lookLabel(t, x.look)}</td>
                <td className={cell}>{heuristicLabel(t, x.heuristic)}</td>
                <td className={cell}>{`${x.finished}/${x.seeds}`}</td>
                <td className={cell}>{x.finished * 2 > x.seeds ? f(x.nodes) : `> ${f(MAC_BUDGET)}`}</td>
                <td className={`${cell} ${x.finished * 2 > x.seeds && x.checks === bestChecks(x.problem) ? "text-[var(--frontier)]" : ""}`}>{x.finished * 2 > x.seeds ? f(x.checks) : `> ${f(x.checks)}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Finished: a solution found or none proved within ${f(MAC_BUDGET)} nodes. Medians over the runs; unfinished runs count as the budget in nodes and with the checks made so far. The fewest checks among the configurations that finish most runs is highlighted for each kind of instance. n-queens is one board, so one run per configuration. No look-ahead is shown only with dom/wdeg (${MAC_CONFIGS.length} configurations in all).`,
          `完成：在 ${f(MAC_BUDGET)} 个节点内找到解或证明无解。取各次运行的中位数；未完成的运行节点按预算计，检查次数按已做的计。每类实例中，在多数运行中完成的配置里检查次数最少者高亮。n 皇后只有一个棋盘，所以每种配置运行一次。不向前看只配 dom/wdeg 显示（共 ${MAC_CONFIGS.length} 种配置）。`,
        )}
      </p>
      {rows.length > 0 && (
        <p className="text-sm">
          {t(
            `Without look-ahead nothing finishes within the budget. MAC always visits the fewest nodes, and on the order core it needs none: arc consistency before the search refutes x < y < z < x in ${f(r("core", "mac", "domwdeg").checks)} checks. Elsewhere the checks decide. On the satisfiable random instances MAC visits ${f(r("random", "mac", "domdeg").nodes)} nodes against ${f(r("random", "fc", "domdeg").nodes)} with dom/deg but makes ${f(r("random", "mac", "domdeg").checks)} checks against ${f(r("random", "fc", "domdeg").checks)}. On n-queens every pair of columns is constrained, so each revision is long: on 60-queens MAC makes ${f(r("queens60", "mac", "domdeg").checks)} checks against ${f(r("queens60", "fc", "domdeg").checks)}. On the pigeonhole core, MAC beats forward checking in checks with dom/deg but not with dom/wdeg, which already finds the core with forward checking. Counting checks ignores other costs, such as copying domains and managing the queue, so these ratios are one way of weighing the work, not running times.`,
            `不向前看在预算内一个也完成不了。MAC 访问的节点总是最少，在次序核心上一个节点也不需要：搜索前的弧一致性用 ${f(r("core", "mac", "domwdeg").checks)} 次检查就驳倒了 x < y < z < x。其他地方由检查次数决定。在可满足的随机实例上，用 dom/deg 时 MAC 访问 ${f(r("random", "mac", "domdeg").nodes)} 个节点，前向检查 ${f(r("random", "fc", "domdeg").nodes)} 个，但 MAC 做了 ${f(r("random", "mac", "domdeg").checks)} 次检查，前向检查 ${f(r("random", "fc", "domdeg").checks)} 次。在 n 皇后上每对列之间都有约束，所以每次修正都很长：60 皇后上 MAC 做了 ${f(r("queens60", "mac", "domdeg").checks)} 次检查，前向检查 ${f(r("queens60", "fc", "domdeg").checks)} 次。在鸽巢核心上，用 dom/deg 时 MAC 的检查次数少于前向检查，用 dom/wdeg 时则不然，因为 dom/wdeg 配前向检查已经能找到核心。只数检查次数忽略了其他开销，比如复制定义域和维护队列，所以这些比值只是衡量工作量的一种方式，不是运行时间。`,
          )}
        </p>
      )}
    </div>
  );
}
