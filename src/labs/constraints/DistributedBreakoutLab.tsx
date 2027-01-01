"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { breakoutInstance, violatedList, BREAKOUT_SEEDS } from "@/lib/algorithms/breakout";
import { dbStart, distributedBreakout, DB_BUDGET, type DbRow } from "@/lib/algorithms/distributedBreakout";
import { GraphView } from "./BreakoutLab";

/** dbRows() (recomputed by a unit test). */
export const DB_RECORDED: DbRow[] = [
  { problem: "queens8", seeds: 30, solved: 30, medianRounds: 15, moversPerRound: 0.63, medianChanges: 10, stillShare: 0.38, central: { solved: 30, median: 15, changes: 10 } },
  { problem: "queens16", seeds: 30, solved: 30, medianRounds: 23, moversPerRound: 0.64, medianChanges: 17, stillShare: 0.36, central: { solved: 30, median: 23, changes: 17 } },
  { problem: "colour30", seeds: 30, solved: 30, medianRounds: 22, moversPerRound: 1.28, medianChanges: 30, stillShare: 0.23, central: { solved: 30, median: 37, changes: 28 } },
  { problem: "colour60", seeds: 30, solved: 30, medianRounds: 96, moversPerRound: 1.58, medianChanges: 178, stillShare: 0.21, central: { solved: 30, median: 172, changes: 136 } },
  { problem: "colour100", seeds: 30, solved: 23, medianRounds: 192, moversPerRound: 1.78, medianChanges: 425, stillShare: 0.2, central: { solved: 25, median: 366, changes: 264 } },
];

const problemLabel = (t: (en: string, zh: string) => string, p: string) =>
  p.startsWith("queens") ? t(`${p.slice(6)}-queens`, `${p.slice(6)} 皇后`) : t(`colouring, ${p.slice(6)} vertices`, `着色，${p.slice(6)} 个顶点`);

/** Distributed breakout: one agent per variable, parallel rounds, local weight raises. */
export function DistributedBreakoutLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const row = DB_RECORDED.find((r) => r.problem === "colour100")!;
  const ratio = (row.medianRounds ?? 0) / (row.central.median ?? 1);
  const answer = ratio > 1.3 ? 3 : ratio >= 0.7 ? 0 : ratio >= 0.3 ? 1 : 2;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-db-lab>
      <h3 className="font-medium">{t("Breakout without a centre: distributed breakout", "没有中心的突围法：分布式突围法")}</h3>
      <p className="text-sm">
        {t(
          "Sometimes no single program holds the whole problem: each variable belongs to an agent (a meeting room, a radio transmitter, a sensor) that knows only its own constraints and can talk only to its neighbours. Distributed breakout runs the breakout method in rounds. Each agent works out how much it could lower its own weighted cost and tells its neighbours. An agent changes value only if its improvement beats every neighbour's, so agents far apart can change in the same round. An agent that is stuck, and whose neighbours are all stuck too, raises its own copies of the weights of its violated constraints.",
          "有时没有哪个程序掌握整个问题：每个变量属于一个智能体（agent），比如一间会议室、一台无线发射机或一个传感器，它只知道自己的约束，只能和邻居通信。分布式突围法（distributed breakout）按轮运行突围法。每个智能体算出自己能把自己的加权代价降低多少，并告诉邻居。只有当它的改进胜过每个邻居时，它才改值，所以相距较远的智能体可以在同一轮里改值。一个卡住的智能体，如果邻居也全都卡住，就把自己那份被违反约束的权重加一。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `After Yokoo and Hirayama, "Distributed breakout algorithm for solving distributed constraint satisfaction problems" (1996), and Hirayama and Yokoo, "The distributed breakout algorithms" (Artificial Intelligence, vol. 161). Rounds are synchronous; an agent's best value breaks ties by lowest value, and equal improvements between neighbours go to the lower-numbered agent. The two ends of a constraint keep separate weight copies. Every round each agent sends two messages to each neighbour (its value and its improvement). Detecting that the whole problem is solved needs extra messages in a real system; this simulation checks it directly. Same instances, starts and budget (${DB_BUDGET} rounds or steps) as the breakout comparison above.`,
          `参照 Yokoo 和 Hirayama 的《Distributed breakout algorithm for solving distributed constraint satisfaction problems》（1996），以及 Hirayama 和 Yokoo 的《The distributed breakout algorithms》（Artificial Intelligence 第 161 卷）。各轮同步进行；智能体的最佳值平局时取最小的值，相邻智能体改进相等时由编号较小的那个改值。一个约束的两端各自保存一份权重。每轮每个智能体向每个邻居发两条消息（它的值和它的改进）。在真实系统里，判断整个问题已解出需要额外的消息；这个模拟直接检查。实例、起点和预算（${DB_BUDGET} 轮或步）与上面的突围法对比相同。`,
        )}
      </p>
      <DbExplorer />
      <Predict
        question={{
          en: `On 100-vertex colourings, centralised breakout needs a median of ${row.central.median} steps (one change or one raise each) on the runs it solves. Distributed breakout lets many agents change in one round. What is its median number of rounds?`,
          zh: `在 100 个顶点的着色上，集中式突围法在它解出的运行中需要的步数中位数是 ${row.central.median}（每步一次改动或一次加权）。分布式突围法允许许多智能体在一轮里改值。它的轮数中位数是多少？`,
        }}
        options={[
          { en: "About the same as the steps", zh: "和步数差不多" },
          { en: "About half as many", zh: "大约一半" },
          { en: "A tenth or less", zh: "十分之一或更少" },
          { en: "More rounds than steps", zh: "轮数比步数还多" },
        ]}
        answer={answer}
        explanation={{
          en: `${row.medianRounds} rounds against ${row.central.median} steps. The parallelism is modest: on average only ${row.moversPerRound} agents change per round, because an agent must beat every neighbour, and in ${Math.round(100 * row.stillShare)}% of rounds nobody changes at all. It also makes more changes in total (median ${row.medianChanges} against ${row.central.changes}) and solves ${row.solved} of ${row.seeds} runs against ${row.central.solved}.`,
          zh: `${row.medianRounds} 轮对 ${row.central.median} 步。并行度不高：平均每轮只有 ${row.moversPerRound} 个智能体改值，因为一个智能体必须胜过每个邻居；而且在 ${Math.round(100 * row.stillShare)}% 的轮里根本没人改值。它的改动总数也更多（中位数 ${row.medianChanges} 对 ${row.central.changes}），在 ${row.seeds} 次中解出 ${row.solved} 次，集中式为 ${row.central.solved} 次。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <DbTable />}
    </div>
  );
}

const DB_EXPLORER_PROBLEMS = ["colour30", "colour60"];

export function DbExplorer({ initialProblem = "colour30", initialSeed = 0 }: { initialProblem?: string; initialSeed?: number }) {
  const { t } = useT();
  const [problem, setProblem] = useState(initialProblem);
  const [s, setS] = useState(initialSeed);
  const csp = breakoutInstance(problem, s);
  const run = distributedBreakout(csp, DB_BUDGET, dbStart(csp, s));
  const T = run.rounds.length;
  const key = `${problem}|${s}`;
  const [rState, setRound] = useState<{ key: string; v: number } | null>(null);
  const r = rState && rState.key === key ? Math.min(rState.v, T) : Math.min(1, T);
  const a = run.assignments[r];
  const wc = csp.pairs.map((_, c) => Math.max(run.weights[r][2 * c], run.weights[r][2 * c + 1]));
  const ev = r > 0 ? run.rounds[r - 1] : null;
  const viol = violatedList(csp, a);
  const changes = run.rounds.slice(0, r).reduce((x, y) => x + y.moves.length, 0);
  const name = (v: number) => t(`vertex ${v + 1}`, `顶点 ${v + 1}`);
  const outcome = run.solvedAt !== null ? t(`solved in round ${run.solvedAt}`, `在第 ${run.solvedAt} 轮解出`) : t(`not solved within ${DB_BUDGET} rounds`, `${DB_BUDGET} 轮内没有解出`);
  const moved = ev ? ev.moves.map((m) => `${name(m.v)} ${m.from + 1}→${m.to + 1} (${m.improve})`).join(", ") : "";
  const improving = ev ? run.improves[r - 1].filter((x) => x > 0).length : 0;
  return (
    <div className="space-y-2 border border-line p-3" data-db={`${problem}|${s + 1}|${run.solvedAt ?? "-"}|${r}:${ev ? ev.moves.map((m) => m.v + 1).join(",") : ""}/${ev ? ev.raisers.length : 0}/${viol.length}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("distributed breakout problem", "分布式突围法问题")}</span>
          <select className={`${selectClass} max-w-full`} value={problem} onChange={(e) => setProblem(e.target.value)}>
            {DB_EXPLORER_PROBLEMS.map((p) => (
              <option key={p} value={p}>
                {problemLabel(t, p)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-48 flex-1">
          <Slider label={t("distributed breakout seed", "分布式突围法种子")} value={s} min={0} max={BREAKOUT_SEEDS - 1} onChange={setS} format={(v) => t(`${v + 1} of ${BREAKOUT_SEEDS}`, `第 ${v + 1} 个，共 ${BREAKOUT_SEEDS} 个`)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("round shown", "显示的轮次")} value={r} min={0} max={T} onChange={(v) => setRound({ key, v })} />
        </div>
      </div>
      <p className="text-sm">
        {!ev
          ? t(`Distributed breakout: ${outcome}. Shown: the random start, ${viol.length} constraints violated.`, `分布式突围法：${outcome}。显示：随机起点，${viol.length} 个约束被违反。`)
          : t(
              `Distributed breakout: ${outcome}. Round ${r}: ${improving} agent${improving === 1 ? "" : "s"} could improve; ${ev.moves.length ? `${ev.moves.length} changed (${moved})` : "none beat all its neighbours, so nobody changed"}; ${ev.raisers.length} stuck agent${ev.raisers.length === 1 ? "" : "s"} raised weights. ${viol.length} constraint${viol.length === 1 ? "" : "s"} violated after the round; ${changes} changes so far.`,
              `分布式突围法：${outcome}。第 ${r} 轮：${improving} 个智能体能改进；${ev.moves.length ? `${ev.moves.length} 个改值（${moved}）` : "没有谁胜过所有邻居，所以无人改值"}；${ev.raisers.length} 个卡住的智能体加了权重。这一轮后 ${viol.length} 个约束被违反；到目前为止共改值 ${changes} 次。`,
            )}
      </p>
      <figure className="space-y-1">
        <GraphView csp={csp} a={a} w={wc} label={t(`the graph after round ${r}`, `第 ${r} 轮后的图`)} moved={new Set(ev?.moves.map((m) => m.v) ?? [])} raised={new Set(ev?.raisers ?? [])} />
        <figcaption className="max-w-[20rem] font-mono text-[11px] text-muted">
          {t(
            "colours after the round shown; a solid ring marks an agent that changed in that round, a dashed amber ring one that raised weights; dashed red edges are violated, and thicker edges carry larger weights (the larger of the two copies)",
            "显示轮次之后的颜色；实线圈标出在该轮改值的智能体，琥珀色虚线圈标出加了权重的智能体；红色虚线边被违反，越粗的边权重越大（取两份中较大的一份）",
          )}
        </figcaption>
      </figure>
    </div>
  );
}

export function DbTable({ rows = DB_RECORDED }: { rows?: DbRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  return (
    <div className="space-y-2" data-db-table={rows.map((r) => `${r.problem}/${r.solved},${r.medianRounds ?? "-"}/${r.central.solved},${r.central.median ?? "-"}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Distributed breakout table", "分布式突围法表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-36`}>{t("problem", "问题")}</th>
              <th className={head}>{t("centralised: solved (median steps)", "集中式：解出（步数中位数）")}</th>
              <th className={head}>{t("distributed: solved (median rounds)", "分布式：解出（轮数中位数）")}</th>
              <th className={head}>{t("agents changing per round", "每轮改值的智能体数")}</th>
              <th className={head}>{t("rounds with no change", "无人改值的轮次")}</th>
              <th className={head}>{t("median changes: centralised / distributed", "改动次数中位数：集中式 / 分布式")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.problem} className="border-t border-line">
                <td className={cell}>{problemLabel(t, r.problem)}</td>
                <td className={cell}>{`${r.central.solved}/${r.seeds} (${r.central.median ?? "–"})`}</td>
                <td className={cell}>{`${r.solved}/${r.seeds} (${r.medianRounds ?? "–"})`}</td>
                <td className={cell}>{r.moversPerRound.toFixed(2)}</td>
                <td className={cell}>{`${Math.round(100 * r.stillShare)}%`}</td>
                <td className={cell}>{`${r.central.changes ?? "–"} / ${r.medianChanges ?? "–"}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${DB_BUDGET} rounds or steps per run; medians over the solved runs only; agents changing per round and rounds with no change are averaged over every round of every run.`,
          `每次运行 ${DB_BUDGET} 轮或步；中位数只在解出的运行上计算；每轮改值的智能体数和无人改值的轮次在所有运行的所有轮次上平均。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "On n-queens every pair of columns shares a constraint, so every agent is every other agent's neighbour: only the agent with the largest improvement can change, and when none can improve every violating agent raises its copies together. The distributed run then repeats the centralised run step for step (a unit test checks all 60 runs). On the sparse colouring graphs rounds fall to a little over half the centralised steps, yet the agents changing per round grow only from about 1.3 to 1.8 while the graph grows from 30 to 100 vertices; the total number of changes grows, and at 100 vertices it solves slightly fewer runs. Fewer rounds is what matters when each round means a round trip of messages; more changes matter when a change is costly.",
          "在 n 皇后上，每两列之间都有约束，所以每个智能体都是其他所有智能体的邻居：只有改进最大的那个能改值；当谁都不能改进时，每个违反约束的智能体一起加权。于是分布式运行与集中式运行一步一步完全相同（一个单元测试检查了全部 60 次运行）。在稀疏的着色图上，轮数降到集中式步数的一半多一点，但图从 30 个顶点增长到 100 个顶点时，每轮改值的智能体只从约 1.3 个增加到 1.8 个；改动总数在增加，而在 100 个顶点上它解出的运行略少。当每一轮意味着一次消息往返时，轮数少才重要；当每次改动代价高时，改动多就成了问题。",
        )}
      </p>
    </div>
  );
}
