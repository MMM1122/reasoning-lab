"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { violatedList } from "@/lib/algorithms/breakout";
import { abtStart } from "@/lib/algorithms/abt";
import { awc, awcInstance, AWC_BUDGET, AWC_SEEDS, type AwcMessage, type AwcRow, type AwcStats } from "@/lib/algorithms/awc";
import { BoardView, GraphView } from "./BreakoutLab";

/** awcRows() (recomputed by a unit test). */
export const AWC_RECORDED: AwcRow[] = [
  { problem: "queens8", seeds: 30, solvable: 30, abt: { solved: 30, refuted: 0, budget: 0, medianCycles: 27, medianMessages: 145 }, awc: { solved: 30, refuted: 0, budget: 0, medianCycles: 18, medianMessages: 410, medianRaises: 13 } },
  { problem: "queens12", seeds: 30, solvable: 30, abt: { solved: 30, refuted: 0, budget: 0, medianCycles: 136, medianMessages: 925 }, awc: { solved: 30, refuted: 0, budget: 0, medianCycles: 51, medianMessages: 1902, medianRaises: 43 } },
  { problem: "queens16", seeds: 30, solvable: 30, abt: { solved: 28, refuted: 0, budget: 2, medianCycles: 261, medianMessages: 2146 }, awc: { solved: 30, refuted: 0, budget: 0, medianCycles: 42, medianMessages: 2675, medianRaises: 33 } },
  { problem: "planted10", seeds: 30, solvable: 30, abt: { solved: 30, refuted: 0, budget: 0, medianCycles: 5, medianMessages: 61 }, awc: { solved: 30, refuted: 0, budget: 0, medianCycles: 6, medianMessages: 168, medianRaises: 6 } },
  { problem: "planted20", seeds: 30, solvable: 30, abt: { solved: 30, refuted: 0, budget: 0, medianCycles: 12, medianMessages: 227 }, awc: { solved: 30, refuted: 0, budget: 0, medianCycles: 10, medianMessages: 539, medianRaises: 19 } },
  { problem: "planted40", seeds: 30, solvable: 30, abt: { solved: 30, refuted: 0, budget: 0, medianCycles: 37, medianMessages: 1462 }, awc: { solved: 30, refuted: 0, budget: 0, medianCycles: 46, medianMessages: 6373, medianRaises: 180 } },
  { problem: "random10", seeds: 30, solvable: 0, abt: { solved: 0, refuted: 30, budget: 0, medianCycles: 36, medianMessages: 380 }, awc: { solved: 0, refuted: 30, budget: 0, medianCycles: 80, medianMessages: 3054, medianRaises: 188 } },
  { problem: "random15", seeds: 30, solvable: 3, abt: { solved: 3, refuted: 27, budget: 0, medianCycles: 65, medianMessages: 896 }, awc: { solved: 3, refuted: 27, budget: 0, medianCycles: 101, medianMessages: 7254, medianRaises: 321 } },
  { problem: "random20", seeds: 30, solvable: 2, abt: { solved: 2, refuted: 28, budget: 0, medianCycles: 92, medianMessages: 1758 }, awc: { solved: 2, refuted: 28, budget: 0, medianCycles: 184, medianMessages: 16643, medianRaises: 647 } },
];

const problemLabel = (t: (en: string, zh: string) => string, p: string) => {
  const n = p.replace(/\D+/, "");
  return p.startsWith("queens") ? t(`${n}-queens`, `${n} 皇后`) : p.startsWith("planted") ? t(`planted, ${n} vertices`, `植入解，${n} 个顶点`) : t(`random, ${n} vertices`, `随机，${n} 个顶点`);
};

/** Asynchronous weak-commitment search: a stuck agent moves itself to the top. */
export function AwcLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const row = AWC_RECORDED.find((r) => r.problem === "queens16")!;
  const ratio = (row.awc.medianCycles ?? 0) / (row.abt.medianCycles ?? 1);
  const answer = row.awc.budget === row.seeds && row.abt.budget === row.seeds ? 3 : ratio < 0.5 ? 1 : ratio > 2 ? 2 : 0;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-awc-lab>
      <h3 className="font-medium">{t("Changing who gives way: asynchronous weak-commitment search", "改变由谁让步：异步弱承诺搜索")}</h3>
      <p className="text-sm">
        {t(
          "In asynchronous backtracking the priority order never changes, so a poor value chosen by a high-priority agent can only be repaired from below, one nogood at a time. Weak-commitment search lets the order move. An agent that cannot find an acceptable value sends its nogood to every agent it names and then promotes itself: its priority becomes one more than the highest among its neighbours, so it now ranks above them and they must adapt to it. Values are chosen to break as few constraints with lower-ranked agents as possible. The stored nogoods keep it complete: an agent that would send a nogood it has already sent waits instead of promoting itself again.",
          "在异步回溯中，优先级顺序从不改变，所以高优先级智能体选了一个差的值，只能从下面一条无解组合一条无解组合地修补。弱承诺搜索（weak-commitment search）允许顺序变化。一个找不到可接受值的智能体把无解组合发给其中提到的每个智能体，然后提升自己：它的优先级变为邻居中最高优先级加一，于是它排在邻居之上，由邻居来适应它。取值时尽量少违反与低优先级智能体之间的约束。存储的无解组合保证了完备性：如果一个智能体要发的无解组合以前已经发过，它就等待，而不再提升自己。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `After Yokoo, "Asynchronous weak-commitment search for solving distributed constraint satisfaction problems" (CP 1995). Priorities start at 0; a higher number ranks higher, and ties go to the lower agent number. ok? messages carry a value and a priority to every neighbour. Nogoods here hold only the reasons that rule out each value, and asynchronous backtracking in the table uses the same nogoods, which is a stronger baseline than sending the whole view. Synchronous cycles, quiescence or the empty nogood ends a run, ${AWC_BUDGET} cycles at most; the same starts for both methods.`,
          `参照 Yokoo 的《Asynchronous weak-commitment search for solving distributed constraint satisfaction problems》（CP 1995）。优先级从 0 开始；数字越大排名越高，相等时编号小的智能体在前。ok? 消息把值和优先级发给每个邻居。这里的无解组合只包含排除每个值的理由，表中的异步回溯也用同样的无解组合，这比发送整个视图是更强的对照。各周期同步，静止或推出空的无解组合时运行结束，最多 ${AWC_BUDGET} 个周期；两种方法用相同的起点。`,
        )}
      </p>
      <AwcExplorer />
      <Predict
        question={{
          en: `On 16-queens from ${row.seeds} random starts, asynchronous backtracking needs a median of ${row.abt.medianCycles} cycles on the runs that finish. How does weak-commitment search compare?`,
          zh: `在 16 皇后上，从 ${row.seeds} 个随机起点出发，异步回溯在结束的运行中需要的周期数中位数为 ${row.abt.medianCycles}。弱承诺搜索相比如何？`,
        }}
        options={[
          { en: "About the same, within half again either way", zh: "差不多，上下不超过一半" },
          { en: "Weak commitment needs less than half as many", zh: "弱承诺搜索不到一半" },
          { en: "Weak commitment needs more than twice as many", zh: "弱承诺搜索超过两倍" },
          { en: "Neither finishes within the budget", zh: "两者都不能在预算内结束" },
        ]}
        answer={answer}
        explanation={{
          en: `A median of ${row.awc.medianCycles} cycles against ${row.abt.medianCycles}, and asynchronous backtracking ran out of budget on ${row.abt.budget} of ${row.seeds} starts while weak commitment finished all of them. In n-queens every column constrains every other, and a queen placed early by a high-priority agent can force long repairs underneath it; promotion lets the stuck agent take the lead instead. It is not free: weak commitment sent ${row.awc.medianMessages} messages against ${row.abt.medianMessages}, because every ok? now goes to every neighbour. The table shows the gain does not carry over to every problem.`,
          zh: `周期数中位数 ${row.awc.medianCycles} 对 ${row.abt.medianCycles}，而且异步回溯在 ${row.seeds} 个起点中有 ${row.abt.budget} 个耗尽预算，弱承诺搜索全部结束。在 n 皇后中每一列都约束其他每一列，高优先级智能体早早放下的皇后可能迫使它下面进行漫长的修补；提升让卡住的智能体转而领头。这并非没有代价：弱承诺搜索发了 ${row.awc.medianMessages} 条消息，对 ${row.abt.medianMessages} 条，因为现在每条 ok? 都发给每个邻居。表格显示这一收益并不适用于所有问题。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <AwcTable />}
    </div>
  );
}

const AWC_EXPLORER = ["queens8", "planted10", "random10"];

export function AwcExplorer({ initialProblem = "queens8", initialSeed = 0 }: { initialProblem?: string; initialSeed?: number }) {
  const { t } = useT();
  const [problem, setProblem] = useState(initialProblem);
  const [s, setS] = useState(initialSeed);
  const csp = awcInstance(problem, s);
  const run = awc(csp, abtStart(csp, s), "resolvent", AWC_BUDGET);
  const T = run.cycles.length - 1;
  const key = `${problem}|${s}`;
  const [cState, setCycle] = useState<{ key: string; v: number } | null>(null);
  const c = cState && cState.key === key ? Math.min(cState.v, T) : T;
  const cyc = run.cycles[c];
  const prev = c > 0 ? run.cycles[c - 1] : cyc;
  const queens = problem.startsWith("queens");
  const pairs = (p: [number, number][]) => `{${p.map(([a, v]) => `${a + 1}=${v + 1}`).join(", ")}}`;
  const describe = (m: AwcMessage) =>
    m.kind === "ok"
      ? t(`ok? ${m.from + 1}→${m.to + 1}: value ${m.value! + 1}, priority ${m.priority}`, `ok? ${m.from + 1}→${m.to + 1}：值 ${m.value! + 1}，优先级 ${m.priority}`)
      : m.kind === "link"
        ? t(`link ${m.from + 1}→${m.to + 1}`, `连接请求 ${m.from + 1}→${m.to + 1}`)
        : t(`nogood ${m.from + 1}→${m.to + 1}: ${pairs(m.nogood!)}`, `无解组合 ${m.from + 1}→${m.to + 1}：${pairs(m.nogood!)}`);
  const counts = { ok: 0, nogood: 0, link: 0 };
  for (const m of cyc.sent) counts[m.kind]++;
  const total = run.messages.ok + run.messages.nogood + run.messages.link;
  const maxP = Math.max(...cyc.priorities);
  const viol = violatedList(csp, cyc.values).length;
  const name = (v: number) => (queens ? t(`column ${v + 1}`, `第 ${v + 1} 列`) : t(`vertex ${v + 1}`, `顶点 ${v + 1}`));
  const outcome =
    run.outcome === "solved"
      ? t(`quiescent in cycle ${run.endCycle}: a solution`, `第 ${run.endCycle} 周期静止：得到一个解`)
      : run.outcome === "no solution"
        ? t(`${name(run.emptyBy!)} derived the empty nogood in cycle ${run.endCycle}: no solution exists`, `${name(run.emptyBy!)} 在第 ${run.endCycle} 周期推出空的无解组合：无解`)
        : t(`still running after ${AWC_BUDGET} cycles`, `${AWC_BUDGET} 个周期后仍在运行`);
  const promoted = cyc.priorities.map((p, i) => (p !== prev.priorities[i] ? i : -1)).filter((i) => i >= 0);
  const ranking = cyc.priorities
    .map((p, i) => [p, i])
    .sort((x, y) => y[0] - x[0] || x[1] - y[1])
    .slice(0, 5)
    .map(([p, i]) => `${name(i)} ${p}`)
    .join(", ");
  const shown = cyc.sent.slice(0, 8).map(describe);
  return (
    <div className="space-y-2 border border-line p-3" data-awc={`${problem}|${s + 1}|${run.outcome},${run.endCycle ?? "-"},${total},${run.raises}|${c}:${counts.ok},${counts.nogood},${counts.link}/${maxP}/${viol}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("weak-commitment problem", "弱承诺问题")}</span>
          <select className={`${selectClass} max-w-full`} value={problem} onChange={(e) => setProblem(e.target.value)}>
            {AWC_EXPLORER.map((p) => (
              <option key={p} value={p}>
                {problemLabel(t, p)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-48 flex-1">
          <Slider label={t("weak-commitment seed", "弱承诺种子")} value={s} min={0} max={AWC_SEEDS - 1} onChange={setS} format={(v) => t(`${v + 1} of ${AWC_SEEDS}`, `第 ${v + 1} 个，共 ${AWC_SEEDS} 个`)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("weak-commitment cycle shown", "显示的弱承诺周期")} value={c} min={0} max={T} onChange={(v) => setCycle({ key, v })} />
        </div>
      </div>
      <p className="text-sm">
        {t(
          `Weak-commitment search: ${outcome}; ${total} messages and ${run.raises} promotions in all. Cycle ${c}: ${counts.ok} ok?, ${counts.nogood} nogood and ${counts.link} link message${counts.link === 1 ? "" : "s"} sent; ${promoted.length ? `promoted: ${promoted.map(name).join(", ")}` : "nobody promoted"}; highest priority ${maxP}; ${viol} constraint${viol === 1 ? "" : "s"} violated by the current values.`,
          `弱承诺搜索：${outcome}；共 ${total} 条消息，提升 ${run.raises} 次。第 ${c} 周期：发出 ${counts.ok} 条 ok?、${counts.nogood} 条无解组合和 ${counts.link} 条连接请求；${promoted.length ? `提升了：${promoted.map(name).join("、")}` : "无人提升"}；最高优先级 ${maxP}；当前取值违反 ${viol} 个约束。`,
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t("highest priorities: ", "最高的优先级：")}
        {ranking}
      </p>
      {shown.length > 0 && (
        <ul className="font-mono text-[11px] text-muted">
          {shown.map((x, k) => (
            <li key={k}>{x}</li>
          ))}
          {cyc.sent.length > 8 && <li>{t(`… and ${cyc.sent.length - 8} more`, `……另有 ${cyc.sent.length - 8} 条`)}</li>}
        </ul>
      )}
      <figure className="space-y-1">
        {queens ? (
          <BoardView n={csp.n} a={cyc.values} csp={csp} label={t(`the board after cycle ${c}`, `第 ${c} 周期后的棋盘`)} />
        ) : (
          <GraphView csp={csp} a={cyc.values} w={csp.pairs.map(() => 1)} label={t(`the graph after cycle ${c}`, `第 ${c} 周期后的图`)} moved={new Set(promoted)} />
        )}
        <figcaption className="max-w-[20rem] font-mono text-[11px] text-muted">
          {queens
            ? t("queens after the cycle shown, one agent per column; dashed red lines join attacking queens", "显示周期之后的皇后，每列一个智能体；红色虚线连接互相攻击的皇后")
            : t("colours after the cycle shown; a solid ring marks an agent that promoted itself in that cycle; dashed red edges are violated", "显示周期之后的颜色；实线圈标出在该周期提升自己的智能体；红色虚线边被违反")}
        </figcaption>
      </figure>
    </div>
  );
}

const statCell = (m: AwcStats) => `${m.solved}/${m.refuted}/${m.budget} · ${m.medianCycles ?? "–"} · ${m.medianMessages ?? "–"}`;

export function AwcTable({ rows = AWC_RECORDED }: { rows?: AwcRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const q = rows.find((r) => r.problem === "queens16")!;
  const p40 = rows.find((r) => r.problem === "planted40")!;
  const r20 = rows.find((r) => r.problem === "random20")!;
  return (
    <div className="space-y-2" data-awc-table={rows.map((r) => `${r.problem}/${r.abt.medianCycles ?? "-"},${r.awc.medianCycles ?? "-"}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Weak-commitment search table", "弱承诺搜索表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-36`}>{t("problem", "问题")}</th>
              <th className={head}>{t("with a solution", "有解")}</th>
              <th className={head}>{t("asynchronous backtracking: solved/no solution/out of budget · cycles · messages", "异步回溯：解出/无解/超预算 · 周期 · 消息")}</th>
              <th className={head}>{t("weak commitment: solved/no solution/out of budget · cycles · messages", "弱承诺：解出/无解/超预算 · 周期 · 消息")}</th>
              <th className={head}>{t("promotions", "提升次数")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.problem} className="border-t border-line">
                <td className={cell}>{problemLabel(t, r.problem)}</td>
                <td className={cell}>{`${r.solvable}/${r.seeds}`}</td>
                <td className={cell}>{statCell(r.abt)}</td>
                <td className={cell}>{statCell(r.awc)}</td>
                <td className={cell}>{r.awc.medianRaises ?? "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${AWC_SEEDS} runs per row (n-queens: one board, ${AWC_SEEDS} random starts; graphs: a new graph per run), ${AWC_BUDGET} cycles at most. Cycles, messages and promotions are medians over the runs that ended, including proofs of no solution.`,
          `每行 ${AWC_SEEDS} 次运行（n 皇后：一个棋盘，${AWC_SEEDS} 个随机起点；图：每次运行一张新图），最多 ${AWC_BUDGET} 个周期。周期、消息和提升次数是结束了的运行上的中位数，包括证明无解的运行。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `Which method is faster depends on the problem. On n-queens weak commitment wins clearly (16-queens: ${q.awc.medianCycles} cycles against ${q.abt.medianCycles}). On the planted colourings the two are close at 10 and 20 vertices, and at 40 vertices backtracking is ahead (${p40.abt.medianCycles} against ${p40.awc.medianCycles} cycles). On the random graphs, almost all without a colouring, weak commitment is clearly slower to prove there is no solution (${r20.awc.medianCycles} cycles and ${r20.awc.medianMessages} messages against ${r20.abt.medianCycles} and ${r20.abt.medianMessages} at 20 vertices). A likely reason, not tested here: every promotion reshuffles the order, and the proof has to be rebuilt around the new one. Weak commitment always sends more messages. Yokoo's experiments found large gains from weak commitment on much larger n-queens and colouring problems; this small table, with different instances and a backtracking baseline that uses the same reasons-only nogoods, does not repeat that setting.`,
          `哪种方法更快取决于问题。在 n 皇后上弱承诺搜索明显胜出（16 皇后：${q.awc.medianCycles} 个周期对 ${q.abt.medianCycles} 个）。在植入解的着色上，10 和 20 个顶点时两者接近，40 个顶点时回溯领先（${p40.abt.medianCycles} 对 ${p40.awc.medianCycles} 个周期）。在随机图上（几乎都不可着色），弱承诺搜索证明无解明显更慢（20 个顶点时 ${r20.awc.medianCycles} 个周期、${r20.awc.medianMessages} 条消息，对 ${r20.abt.medianCycles} 和 ${r20.abt.medianMessages}）。一个可能的原因（这里没有检验）：每次提升都会打乱顺序，证明必须围绕新的顺序重建。弱承诺搜索的消息总是更多。Yokoo 的实验发现，在大得多的 n 皇后和着色问题上弱承诺搜索收益很大；这张小表用的是不同的实例，而且作对照的回溯也使用同样只含理由的无解组合，并没有重复那种设置。`,
        )}
      </p>
    </div>
  );
}
