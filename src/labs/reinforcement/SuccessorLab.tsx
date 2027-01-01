"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { Slider } from "@/components/simulation/StatePanel";
import { flippedCells, optimalMoves, srRun, SR_AFTER, SR_AGENTS, SR_ALPHA, SR_BEFORE, SR_EPISODES, SR_EPS, SR_GAMMA, SR_N, SR_RELEARN_CAP, SR_SEEDS, SR_SHOW, type SrAgent, type SrRow } from "@/lib/algorithms/successor";

/** srRows() (recomputed by a unit test). */
export const SR_RECORDED: SrRow[] = [
  { agent: "sr", beforeRight: 11, flippedRight: 1.03, perCell: [0, 0, 0.03, 1], alreadyRight: [0, 0, 0, 0], relearnMean: 1405.03, relearnMedian: 1408.5, relearned: 30, runs: 30 },
  { agent: "q", beforeRight: 11, flippedRight: 0, perCell: [0, 0, 0, 0], alreadyRight: [0, 0, 0, 0], relearnMean: 1654, relearnMedian: 1652, relearned: 28, runs: 30 },
  { agent: "model", beforeRight: 11, flippedRight: 4, perCell: [1, 1, 1, 1], alreadyRight: [0, 0, 0, 0], relearnMean: 0, relearnMedian: 0, relearned: 30, runs: 30 },
];

type T = (en: string, zh: string) => string;
export const agentLabel = (t: T, a: SrAgent) => (a === "sr" ? t("successor representation", "后继表示") : a === "q" ? t("Q-learning", "Q 学习") : t("model-based planner", "基于模型的规划器"));
const arrow = (x: number) => (x === 0 ? "←" : x === 1 ? "→" : x === 2 ? "·" : "");
const moves = (c: number[]) => c.map((x) => (x === 0 ? "L" : x === 1 ? "R" : x === 2 ? "T" : "")).join("");

/** The successor representation: stored visit counts that make a changed reward cheap to re-evaluate, where they reach it. */
export function SuccessorLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const flipped = flippedCells();
  const sr = SR_RECORDED.find((r) => r.agent === "sr");
  const answer = !sr ? 0 : sr.flippedRight >= flipped.length - 0.5 ? 0 : sr.flippedRight >= 0.5 ? 1 : 2;
  return (
    <div className="mt-8 space-y-3 border-t border-line pt-4" data-sr-lab>
      <h3 className="font-medium">{t("The successor representation: storing where you will go, not how much you will get", "后继表示：记住你会去哪里，而不是会得到多少")}</h3>
      <p className="text-sm">
        {t(
          "Q-learning stores one number per state and action: the reward to come. When a reward changes, every stored number that depended on it is wrong, and experience must carry the news back step by step. A model-based planner stores the map and re-plans at once, at the cost of planning. The successor representation sits between them: for each state and action it stores how often, with discounting, each state will be visited from there, M(s, a, x). The value is then the visits times the rewards, Q(s, a) = Σₓ M(s, a, x) w(x), so a new reward w only needs a new product. The catch is that the visits were counted under the old policy: where that policy never leads to the changed reward, the product cannot see it.",
          "Q 学习为每个状态和动作存一个数：未来的奖励。奖励一变，所有依赖它的存储数都错了，必须靠经验一步一步把消息传回去。基于模型的规划器存下地图并立即重新规划，代价是规划本身。后继表示（successor representation）介于两者之间：对每个状态和动作，它存下从那里出发、带折扣地会访问每个状态多少次，即 M(s, a, x)。于是价值就是访问次数乘以奖励，Q(s, a) = Σₓ M(s, a, x) w(x)，新的奖励 w 只需要重新做一次乘积。问题在于访问次数是在旧策略下统计的：旧策略从不通往改变了的奖励的地方，这个乘积就看不到它。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `After Dayan, "Improving generalization for temporal difference learning: the successor representation" (Neural Computation 1993); the test of changing a reward after learning follows Momennejad et al., "The successor representation in human reinforcement learning" (Nature Human Behaviour 2017). A corridor of ${SR_N} cells with ends A (left) and B (right) that pay on entry; moves are deterministic; γ = ${SR_GAMMA}. The representation is learned for state–action pairs by temporal differences, M(s, a) ← M(s, a) + α(e_s + γ M(s′, a′) − M(s, a)), with a′ the greedy action in s′ (as Q-learning uses the best next action). Each agent learns for ${SR_EPISODES.toLocaleString("en-US")} episodes from random starts with A = ${SR_BEFORE[0]} and B = ${SR_BEFORE[1]} (ε-greedy, ε = ${SR_EPS}, α = ${SR_ALPHA}); then B becomes ${SR_AFTER[1]}, and each agent learns this by entering each end once from next to it; then it keeps learning from random starts until its greedy move is right in every cell (at most ${SR_RELEARN_CAP.toLocaleString("en-US")} episodes). ${SR_SEEDS} seeds.`,
          `参照 Dayan 的《Improving generalization for temporal difference learning: the successor representation》（Neural Computation 1993）；学习后改变奖励的测试参照 Momennejad 等人的《The successor representation in human reinforcement learning》（Nature Human Behaviour 2017）。一条 ${SR_N} 格的走廊，两端 A（左）和 B（右）在进入时给奖励；移动是确定性的；γ = ${SR_GAMMA}。后继表示按状态–动作对用时间差分学习：M(s, a) ← M(s, a) + α(e_s + γ M(s′, a′) − M(s, a))，其中 a′ 是 s′ 处的贪婪动作（就像 Q 学习用最好的下一个动作）。每个智能体先在 A = ${SR_BEFORE[0]}、B = ${SR_BEFORE[1]} 下从随机起点学习 ${SR_EPISODES.toLocaleString("en-US")} 个回合（ε-贪婪，ε = ${SR_EPS}，α = ${SR_ALPHA}）；然后 B 变为 ${SR_AFTER[1]}，每个智能体从两端旁边各进入一次端点，由此得知这一变化；之后继续从随机起点学习，直到每一格的贪婪动作都正确（至多 ${SR_RELEARN_CAP.toLocaleString("en-US")} 个回合）。${SR_SEEDS} 个种子。`,
        )}
      </p>
      <SuccessorExplorer />
      <Predict
        question={{
          en: `When B rises from ${SR_BEFORE[1]} to ${SR_AFTER[1]}, the best move flips from left to right in ${flipped.length} cells (cells ${flipped.join(", ")}). Right after learning the new reward, before any new trip, in how many of them does the successor-representation agent move right?`,
          zh: `当 B 从 ${SR_BEFORE[1]} 升到 ${SR_AFTER[1]} 时，有 ${flipped.length} 格（第 ${flipped.join("、")} 格）的最佳移动从向左变为向右。在刚得知新奖励、还没有任何新的行程时，后继表示智能体在其中多少格会向右走？`,
        }}
        options={[
          { en: `All ${flipped.length}`, zh: `全部 ${flipped.length} 格` },
          { en: "About one, next to where it already went right", zh: "大约一格，就在它原本已经向右走的地方旁边" },
          { en: "None: it must relearn like Q-learning", zh: "一格也没有：它必须像 Q 学习那样重新学习" },
        ]}
        answer={answer}
        explanation={{
          en: sr
            ? `${sr.flippedRight} on average: cell ${flipped[flipped.length - 1]} in ${Math.round(sr.perCell[flipped.length - 1] * SR_SEEDS)} of ${SR_SEEDS} runs. From cell ${flipped[flipped.length - 1]}, one step right reaches a cell whose old policy already went to B, so M(${flipped[flipped.length - 1]}, →, ·) already counts visits to B, and the new w makes it the better move at once. From cells further left, one step right reaches a cell whose old policy went back to A, so the stored visits never reach B and the product still says left. Q-learning fixes none of them; the planner fixes all ${flipped.length} by re-planning.`
            : "",
          zh: sr
            ? `平均 ${sr.flippedRight} 格：第 ${flipped[flipped.length - 1]} 格在 ${SR_SEEDS} 次运行中有 ${Math.round(sr.perCell[flipped.length - 1] * SR_SEEDS)} 次。从第 ${flipped[flipped.length - 1]} 格向右一步，到达的格子在旧策略下本来就去 B，所以 M(${flipped[flipped.length - 1]}, →, ·) 已经计入了对 B 的访问，新的 w 立刻让它成为更好的移动。从更靠左的格子向右一步，到达的格子在旧策略下会回到 A，所以存下的访问从不到达 B，乘积仍然说向左。Q 学习一格也没修正；规划器通过重新规划修正了全部 ${flipped.length} 格。`
            : "",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <SuccessorTable />}
    </div>
  );
}

export function SuccessorExplorer({ initialSeed = 1, initialCell = 6, initialShow = 0 }) {
  const { t } = useT();
  const [seed, setSeed] = useState(initialSeed);
  const [cell, setCell] = useState(initialCell);
  const [k, setK] = useState(initialShow);
  const runs = useMemo(() => Object.fromEntries(SR_AGENTS.map((a) => [a, srRun(a, seed, SR_SHOW[SR_SHOW.length - 1])])) as Record<SrAgent, ReturnType<typeof srRun>>, [seed]);
  const ep = SR_SHOW[k];
  const at = (a: SrAgent) => (ep === 0 ? runs[a].after : runs[a].history[ep - 1] ?? runs[a].relearned);
  const oldOpt = optimalMoves(SR_BEFORE);
  const newOpt = optimalMoves(SR_AFTER);
  const sr = runs.sr;
  const M = sr.M!;
  const w = sr.w!;
  const q = [0, 1].map((a) => M[cell][a].reduce((s, m, x) => s + m * w[x], 0));
  const maxM = Math.max(...M[cell][0], ...M[cell][1], 1e-9);
  const cw = 100 / SR_N;
  const rowCells = (c: number[], opt?: number[]) =>
    c.map((x, s) => (
      <td key={s} className={`w-6 text-center ${opt && s > 0 && s < SR_N - 1 && x !== opt[s] ? "text-err" : ""}`}>
        {s === 0 ? "A" : s === SR_N - 1 ? "B" : arrow(x)}
      </td>
    ));
  return (
    <div className="space-y-2 border border-line p-3" data-sr={`${seed}|${cell}|${ep}|${SR_AGENTS.map((a) => moves(at(a))).join("|")}|${q.map((x) => x.toFixed(3)).join(",")}`}>
      <div className="grid gap-2 sm:grid-cols-3">
        <Slider label={t("successor seed", "后继种子")} value={seed} min={1} max={SR_SEEDS} onChange={setSeed} format={(v) => t(`${v} of ${SR_SEEDS}`, `第 ${v} 个，共 ${SR_SEEDS} 个`)} />
        <Slider label={t("relearning episodes", "重新学习回合")} value={k} min={0} max={SR_SHOW.length - 1} onChange={setK} format={(v) => SR_SHOW[v].toLocaleString("en-US")} />
        <Slider label={t("visit-count cell", "访问次数格")} value={cell} min={1} max={SR_N - 2} onChange={setCell} format={(v) => t(`cell ${v}`, `第 ${v} 格`)} />
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("greedy moves in each cell", "每一格的贪婪移动")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-muted">
              <th className="min-w-36 pr-3 text-left font-normal">{t("cell", "格")}</th>
              {Array.from({ length: SR_N }, (_, s) => (
                <th key={s} className="w-6 text-center font-normal">
                  {s}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-line text-muted">
              <td className="pr-3">{t(`best before (B = ${SR_BEFORE[1]})`, `改变前最佳（B = ${SR_BEFORE[1]}）`)}</td>
              {rowCells(oldOpt)}
            </tr>
            <tr className="border-t border-line text-muted">
              <td className="pr-3">{t(`best after (B = ${SR_AFTER[1]})`, `改变后最佳（B = ${SR_AFTER[1]}）`)}</td>
              {rowCells(newOpt)}
            </tr>
            {SR_AGENTS.map((a) => (
              <tr key={a} className="border-t border-line">
                <td className="pr-3">{agentLabel(t, a)}</td>
                {rowCells(at(a), newOpt)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Each agent's greedy move ${ep === 0 ? "right after it learns that B now pays " + SR_AFTER[1] : `after ${ep.toLocaleString("en-US")} more episodes`}; red: not the new best move; a dot: a tie. Relearning took ${SR_AGENTS.map((a) => `${agentLabel(t, a)} ${runs[a].relearnEpisodes === null ? `more than ${SR_RELEARN_CAP.toLocaleString("en-US")}` : runs[a].relearnEpisodes!.toLocaleString("en-US")}`).join(", ")} episodes.`,
          `每个智能体的贪婪移动（${ep === 0 ? "刚得知 B 现在给 " + SR_AFTER[1] + " 时" : `再学习 ${ep.toLocaleString("en-US")} 个回合后`}）；红色：不是新的最佳移动；圆点：平局。重新学习用了：${SR_AGENTS.map((a) => `${agentLabel(t, a)} ${runs[a].relearnEpisodes === null ? `超过 ${SR_RELEARN_CAP.toLocaleString("en-US")}` : runs[a].relearnEpisodes!.toLocaleString("en-US")}`).join("，")} 个回合。`,
        )}
      </p>
      <figure className="space-y-1">
        <svg viewBox="0 0 100 34" className="w-full max-w-[32rem]" role="img" aria-label={t(`successor representation rows M(${cell}, ←, ·) and M(${cell}, →, ·) right after the change`, `改变后的后继表示行 M(${cell}, ←, ·) 和 M(${cell}, →, ·)`)}>
          {[0, 1].map((a) =>
            M[cell][a].map((m, x) => {
              const h = (14 * m) / maxM;
              const y0 = a === 0 ? 16 : 33;
              return <rect key={`${a}-${x}`} x={x * cw + 0.6} y={y0 - h} width={cw - 1.2} height={h} fill={a === 0 ? "var(--frontier)" : "var(--current)"} />;
            }),
          )}
          <line x1={0} x2={100} y1={16.5} y2={16.5} stroke="var(--border)" strokeWidth={0.3} />
          <line x1={0} x2={100} y1={33.5} y2={33.5} stroke="var(--border)" strokeWidth={0.3} />
        </svg>
        <figcaption className="max-w-[32rem] font-mono text-[11px] text-muted">
          {t(
            `Discounted visits to each cell (left to right, cells 0 to ${SR_N - 1}) after starting in cell ${cell}: top, blue, moving left first; bottom, amber, moving right first. With w(A) = ${w[0]} and w(B) = ${w[SR_N - 1]}: Q(${cell}, ←) = ${q[0].toFixed(3)}, Q(${cell}, →) = ${q[1].toFixed(3)}.`,
            `从第 ${cell} 格出发后对每一格（从左到右，第 0 到 ${SR_N - 1} 格）的折扣访问次数：上方蓝色为先向左，下方琥珀色为先向右。取 w(A) = ${w[0]}、w(B) = ${w[SR_N - 1]}：Q(${cell}, ←) = ${q[0].toFixed(3)}，Q(${cell}, →) = ${q[1].toFixed(3)}。`,
          )}
        </figcaption>
      </figure>
    </div>
  );
}

export function SuccessorTable({ rows = SR_RECORDED }: { rows?: SrRow[] }) {
  const { t } = useT();
  const flipped = flippedCells();
  const head = "pr-3 font-normal";
  const by = (a: SrAgent) => rows.find((r) => r.agent === a)!;
  return (
    <div className="space-y-2" data-sr-table={rows.map((r) => `${r.agent}:${r.beforeRight}/${r.flippedRight}/${r.perCell.join(",")}/${r.relearnMedian}/${r.relearned}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("successor representation comparison table", "后继表示对比表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-36`}>{t("agent", "智能体")}</th>
              <th className={head}>{t("cells right before (of 11)", "改变前正确的格（共 11）")}</th>
              {flipped.map((c) => (
                <th key={c} className={head}>
                  {t(`cell ${c} fixed at once`, `第 ${c} 格立即修正`)}
                </th>
              ))}
              <th className={head}>{t("episodes to relearn (median)", "重新学习回合（中位数）")}</th>
              <th className={head}>{t("relearned", "重新学会")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.agent} className="border-t border-line">
                <td className="pr-3">{agentLabel(t, r.agent)}</td>
                <td className="pr-3">{r.beforeRight}</td>
                {r.perCell.map((x, i) => (
                  <td key={i} className="pr-3">
                    {Math.round(x * r.runs)}/{r.runs}
                  </td>
                ))}
                <td className="pr-3">{r.relearnMedian.toLocaleString("en-US")}</td>
                <td className="pr-3">
                  {r.relearned}/{r.runs}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Over ${SR_SEEDS} seeds: how many of the 11 cells had the old best move after learning; in how many runs each flipped cell moved right immediately after the new reward was learned (${rows.every((r) => r.alreadyRight.every((x) => x === 0)) ? "no flipped cell moved right before the change in any run" : "some flipped cells already moved right before the change"}); and the episodes from random starts until every cell's greedy move was the new best, counting only runs that got there within ${SR_RELEARN_CAP.toLocaleString("en-US")}.`,
          `在 ${SR_SEEDS} 个种子上：学习后 11 格中有几格是旧的最佳移动；每个翻转格在得知新奖励后立即向右的运行次数（${rows.every((r) => r.alreadyRight.every((x) => x === 0)) ? "任何运行中都没有翻转格在改变前就向右" : "有些翻转格在改变前就已向右"}）；以及从随机起点出发、直到每一格的贪婪移动都是新最佳所需的回合数，只统计在 ${SR_RELEARN_CAP.toLocaleString("en-US")} 个回合内做到的运行。`,
        )}
      </p>
      {rows.length === 3 && (
        <p className="text-sm">
          {t(
            `The planner re-plans and is right at once everywhere. The successor representation is right at once only next to where its old policy already went to B, then has to relearn the rest from experience like Q-learning does, though it got there in fewer episodes here (median ${by("sr").relearnMedian.toLocaleString("en-US")} against ${by("q").relearnMedian.toLocaleString("en-US")}; Q-learning relearned in ${by("q").relearned} of ${by("q").runs} runs within the limit). One likely reason relearning is slow for both, not tested here: cell ${flipped[0]}'s two choices differ by only about a fifth, so its estimates must be accurate before the right one wins. By the same algebra (not run here), a reward change that leaves the best policy unchanged, such as B's value changing where the policy already goes to B, needs only the new product.`,
            `规划器重新规划，立即处处正确。后继表示只在其旧策略原本已经去 B 的地方旁边立即正确，其余的必须像 Q 学习那样从经验中重新学习，不过在这里它用的回合更少（中位数 ${by("sr").relearnMedian.toLocaleString("en-US")} 对 ${by("q").relearnMedian.toLocaleString("en-US")}；Q 学习在 ${by("q").runs} 次运行中有 ${by("q").relearned} 次在上限内重新学会）。两者重新学习都很慢的一个可能原因（这里没有检验）：第 ${flipped[0]} 格的两个选择只相差约五分之一，估计必须足够准确，正确的那个才会胜出。按同样的代数（这里没有运行），不改变最佳策略的奖励变化，比如在策略本来就去 B 的地方 B 的值改变，只需要新的乘积。`,
          )}
        </p>
      )}
    </div>
  );
}
