"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { restartRun, runLengths, strategyKey, RESTART_BUDGET, RESTART_SEEDS, STRATEGIES, type RestartRow } from "@/lib/algorithms/restarts";

/** restartRows() (recomputed by a unit test). */
export const RESTART_RECORDED: RestartRow[] = [
  { problem: "colour60", strategy: "none", seeds: 30, solved: 30, median: 297, mean: 1025, worst: 5128 },
  { problem: "colour60", strategy: "fixed100", seeds: 30, solved: 19, median: 397, mean: 37538, worst: 18089 },
  { problem: "colour60", strategy: "fixed300", seeds: 30, solved: 26, median: 297, mean: 15684, worst: 39569 },
  { problem: "colour60", strategy: "fixed1000", seeds: 30, solved: 27, median: 297, mean: 10535, worst: 3071 },
  { problem: "colour60", strategy: "fixed3000", seeds: 30, solved: 30, median: 297, mean: 1829, worst: 17071 },
  { problem: "colour60", strategy: "doubling100", seeds: 30, solved: 30, median: 380, mean: 1220, worst: 11825 },
  { problem: "colour100", strategy: "none", seeds: 30, solved: 29, median: 6465, mean: 13798, worst: 49497 },
  { problem: "colour100", strategy: "fixed100", seeds: 30, solved: 6, median: 100000, mean: 83877, worst: 68100 },
  { problem: "colour100", strategy: "fixed300", seeds: 30, solved: 16, median: 48721, mean: 55306, worst: 61099 },
  { problem: "colour100", strategy: "fixed1000", seeds: 30, solved: 20, median: 14861, mean: 42545, worst: 76942 },
  { problem: "colour100", strategy: "fixed3000", seeds: 30, solved: 27, median: 6505, mean: 26295, worst: 79640 },
  { problem: "colour100", strategy: "doubling100", seeds: 30, solved: 30, median: 8672, mean: 15367, worst: 47386 },
];

const strategyLabel = (t: (en: string, zh: string) => string, key: string) =>
  key === "none" ? t("one run, no cutoff", "一次运行，无截断") : key.startsWith("fixed") ? t(`restart every ${key.slice(5)} nodes`, `每 ${key.slice(5)} 个节点重启`) : t(`cutoff ${key.slice(8)}, doubling`, `截断 ${key.slice(8)}，逐次翻倍`);
const problemLabel = (t: (en: string, zh: string) => string, p: string) => t(`colouring, ${p.slice(6)} vertices`, `着色，${p.slice(6)} 个顶点`);

/** Randomised restarts: cut long runs short and start again with a fresh tie-breaking. */
export function RestartLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const one = RESTART_RECORDED.find((r) => r.problem === "colour100" && r.strategy === "none")!;
  const k1000 = RESTART_RECORDED.find((r) => r.problem === "colour100" && r.strategy === "fixed1000")!;
  const dbl = RESTART_RECORDED.find((r) => r.problem === "colour100" && r.strategy === "doubling100")!;
  const answer = k1000.solved === k1000.seeds ? 0 : k1000.solved >= 27 ? 1 : k1000.solved >= 15 ? 2 : 3;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-restart-lab>
      <h3 className="font-medium">{t("Cutting the tail: randomised restarts", "截掉长尾：随机重启")}</h3>
      <p className="text-sm">
        {t(
          "The discrepancy table showed heavy tails: on the same kind of instance, most runs of backtracking finish quickly and a few take enormously long. The length of a run depends on small choices, such as how ties in the heuristic are broken. So instead of waiting out a long run, stop it after a cutoff and start again with fresh random tie-breaking. If short runs are common, a few restarts find one. If the cutoff is shorter than every successful run on an instance, restarting never succeeds there.",
          "偏离搜索的表显示了重尾：在同一类实例上，回溯的大多数运行很快结束，少数却要极长时间。一次运行的长短取决于一些小选择，比如启发式中的平局如何打破。所以与其等完一次长运行，不如在截断点停下，用新的随机平局规则重新开始。如果短运行很常见，几次重启就能碰到一个。如果截断比某个实例上每次成功的运行都短，在那里重启就永远不会成功。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `After Gomes, Selman and Kautz, "Boosting combinatorial search through randomization" (AAAI 1998). Depth-first backtracking with forward checking, highest degree first and least constraining value, with ties in both orders broken at random; each restart draws a new ranking. Every instance gets at most ${RESTART_BUDGET.toLocaleString("en-US")} nodes in all. The doubling strategy uses cutoffs 100, 200, 400 and so on. With a fixed cutoff c and success probability q = P(run ≤ c), the expected total is (E[run; run ≤ c] + (1 − q)c) / q.`,
          `参照 Gomes、Selman 和 Kautz 的《Boosting combinatorial search through randomization》（AAAI 1998）。带前向检查的深度优先回溯，度数高者优先、最少约束值优先，两种顺序中的平局都随机打破；每次重启抽一个新的排名。每个实例总共最多 ${RESTART_BUDGET.toLocaleString("en-US")} 个节点。翻倍策略的截断依次为 100、200、400 等。截断固定为 c、成功概率 q = P(运行 ≤ c) 时，期望总量为 (E[运行; 运行 ≤ c] + (1 − q)c) / q。`,
        )}
      </p>
      <RestartExplorer />
      <Predict
        question={{
          en: `On 100-vertex colourings, one run without a cutoff solves ${one.solved} of ${one.seeds} instances within ${RESTART_BUDGET.toLocaleString("en-US")} nodes. How many does restarting every 1,000 nodes solve within the same budget?`,
          zh: `在 100 个顶点的着色上，不设截断的一次运行在 ${RESTART_BUDGET.toLocaleString("en-US")} 个节点内解出 ${one.seeds} 个实例中的 ${one.solved} 个。每 1,000 个节点重启一次，在同样预算内能解出多少个？`,
        }}
        options={[
          { en: "All of them", zh: "全部" },
          { en: "About the same, 27 to 29", zh: "差不多，27 到 29 个" },
          { en: "Between half and nine tenths", zh: "一半到九成之间" },
          { en: "Fewer than half", zh: "不到一半" },
        ]}
        answer={answer}
        explanation={{
          en: `Only ${k1000.solved}. On the other ${k1000.seeds - k1000.solved} instances not one of the ${RESTART_BUDGET / 1000} attempts finished within 1,000 nodes, so the whole budget went on restarts. A cutoff helps only when it is longer than the short runs of that particular instance, and the right length differs from instance to instance. Doubling the cutoff gets round this: it solves ${dbl.solved} of ${dbl.seeds}, with a mean of ${dbl.mean.toLocaleString("en-US")} nodes against ${one.mean.toLocaleString("en-US")} for one run.`,
          zh: `只有 ${k1000.solved} 个。在其余 ${k1000.seeds - k1000.solved} 个实例上，${RESTART_BUDGET / 1000} 次尝试没有一次在 1,000 个节点内结束，于是整个预算都耗在了重启上。只有当截断比该实例的短运行更长时才有帮助，而合适的长度因实例而异。把截断逐次翻倍可以绕过这一点：它解出 ${dbl.seeds} 个中的 ${dbl.solved} 个，平均 ${dbl.mean.toLocaleString("en-US")} 个节点，一次运行为 ${one.mean.toLocaleString("en-US")} 个。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <RestartTable />}
    </div>
  );
}

const EXPLORER_PROBLEMS = ["colour60", "colour100"];
const DIST_RUNS = 30;
const DIST_CAP = 20000;

export function RestartExplorer({ initialProblem = "colour100", initialStrategy = "doubling100", initialSeed = 1 }: { initialProblem?: string; initialStrategy?: string; initialSeed?: number }) {
  const { t } = useT();
  const [problem, setProblem] = useState(initialProblem);
  const [key, setKey] = useState(initialStrategy);
  const [s, setS] = useState(initialSeed);
  const st = STRATEGIES.find((x) => strategyKey(x) === key)!;
  const run = restartRun(problem, s, st);
  const lengths = runLengths(problem, s, DIST_RUNS, DIST_CAP).sort((a, b) => a - b);
  const finished = lengths.filter((x) => x < Infinity);
  const shortest = finished.length ? finished[0] : null;
  const med = lengths[Math.floor((DIST_RUNS - 1) / 2)];
  const W = 300;
  const x = (v: number) => 10 + ((W - 20) * Math.log10(Math.max(10, Math.min(v, DIST_CAP)) / 10)) / Math.log10(DIST_CAP / 10);
  const shown = run.attempts.slice(0, 12);
  return (
    <div className="space-y-2 border border-line p-3" data-restart={`${problem}|${key}|${s + 1}|${run.solved ? run.total : "-"},${run.attempts.length}|${shortest ?? "-"},${finished.length}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("restart problem", "重启问题")}</span>
          <select className={`${selectClass} max-w-full`} value={problem} onChange={(e) => setProblem(e.target.value)}>
            {EXPLORER_PROBLEMS.map((p) => (
              <option key={p} value={p}>
                {problemLabel(t, p)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("restart strategy", "重启策略")}</span>
          <select className={`${selectClass} max-w-full`} value={key} onChange={(e) => setKey(e.target.value)}>
            {STRATEGIES.map((x) => (
              <option key={strategyKey(x)} value={strategyKey(x)}>
                {strategyLabel(t, strategyKey(x))}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="min-w-48">
        <Slider label={t("restart instance", "重启实例")} value={s} min={0} max={RESTART_SEEDS - 1} onChange={setS} format={(v) => t(`${v + 1} of ${RESTART_SEEDS}`, `第 ${v + 1} 个，共 ${RESTART_SEEDS} 个`)} />
      </div>
      <p className="text-sm">
        {t(
          `${strategyLabel(t, key)}: ${run.solved ? `solved after ${run.attempts.length} attempt${run.attempts.length === 1 ? "" : "s"} and ${run.total.toLocaleString("en-US")} nodes in all` : `not solved within ${RESTART_BUDGET.toLocaleString("en-US")} nodes (${run.attempts.length} attempts)`}. Attempts: ${shown.map((v) => v.toLocaleString("en-US")).join(", ")}${run.attempts.length > shown.length ? ` and ${run.attempts.length - shown.length} more` : ""}.`,
          `${strategyLabel(t, key)}：${run.solved ? `尝试 ${run.attempts.length} 次后解出，共 ${run.total.toLocaleString("en-US")} 个节点` : `${RESTART_BUDGET.toLocaleString("en-US")} 个节点内没有解出（尝试 ${run.attempts.length} 次）`}。各次尝试：${shown.map((v) => v.toLocaleString("en-US")).join("、")}${run.attempts.length > shown.length ? `，另有 ${run.attempts.length - shown.length} 次` : ""}。`,
        )}
      </p>
      <figure className="space-y-1">
        <svg viewBox={`0 0 ${W} 70`} className="w-full max-w-[24rem] border border-line" role="img" aria-label={t("run lengths of single runs on this instance", "这个实例上单次运行的长度")}>
          {[10, 100, 1000, 10000].map((v) => (
            <g key={v}>
              <line x1={x(v)} x2={x(v)} y1={8} y2={52} stroke="var(--border)" />
              <text x={x(v)} y={64} fontSize={8} textAnchor="middle" fill="var(--muted)">
                {v.toLocaleString("en-US")}
              </text>
            </g>
          ))}
          {lengths.map((v, k) => (
            <circle key={k} cx={v < Infinity ? x(v) : W - 6} cy={12 + (k % 8) * 5} r={2.5} fill={v < Infinity ? "var(--frontier)" : "var(--error)"} />
          ))}
        </svg>
        <figcaption className="max-w-[24rem] font-mono text-[11px] text-muted">
          {t(
            `${DIST_RUNS} single runs on this instance with different tie-breaking, nodes on a log scale; red at the right edge = not finished within ${DIST_CAP.toLocaleString("en-US")}. Shortest ${shortest === null ? "–" : shortest.toLocaleString("en-US")}, median ${med < Infinity ? med.toLocaleString("en-US") : `over ${DIST_CAP.toLocaleString("en-US")}`}, ${finished.length} of ${DIST_RUNS} finished.`,
            `这个实例上 ${DIST_RUNS} 次平局规则不同的单次运行，节点数取对数刻度；右端红点 = ${DIST_CAP.toLocaleString("en-US")} 内未结束。最短 ${shortest === null ? "–" : shortest.toLocaleString("en-US")}，中位数 ${med < Infinity ? med.toLocaleString("en-US") : `超过 ${DIST_CAP.toLocaleString("en-US")}`}，${DIST_RUNS} 次中 ${finished.length} 次结束。`,
          )}
        </figcaption>
      </figure>
    </div>
  );
}

export function RestartTable({ rows = RESTART_RECORDED }: { rows?: RestartRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  return (
    <div className="space-y-2" data-restart-table={rows.map((r) => `${r.problem}:${r.strategy}/${r.solved}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Restart strategies table", "重启策略表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-36`}>{t("problem", "问题")}</th>
              <th className={`${head} min-w-36`}>{t("strategy", "策略")}</th>
              <th className={head}>{t("solved", "解出")}</th>
              <th className={head}>{t("median nodes", "节点中位数")}</th>
              <th className={head}>{t("mean nodes", "平均节点")}</th>
              <th className={head}>{t("worst solved", "解出中最差")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.problem}${r.strategy}`} className="border-t border-line">
                <td className={cell}>{problemLabel(t, r.problem)}</td>
                <td className={cell}>{strategyLabel(t, r.strategy)}</td>
                <td className={cell}>{`${r.solved}/${r.seeds}`}</td>
                <td className={cell}>{r.median.toLocaleString("en-US")}</td>
                <td className={cell}>{r.mean.toLocaleString("en-US")}</td>
                <td className={cell}>{r.worst === null ? "–" : r.worst.toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${RESTART_SEEDS} instances per problem (the planted colourings of the discrepancy table); an unsolved instance counts as the whole budget of ${RESTART_BUDGET.toLocaleString("en-US")} nodes in the median and mean.`,
          `每个问题 ${RESTART_SEEDS} 个实例（即偏离搜索表中的植入着色）；未解出的实例在中位数和平均数中按整个预算 ${RESTART_BUDGET.toLocaleString("en-US")} 个节点计。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "No fixed cutoff in the table does well on every instance: short cutoffs fail on instances where no run is short, and even the longest, 3,000, does no better than a single run. Doubling the cutoff solves everything on both sizes at a modest cost in mean nodes, because it eventually reaches each instance's own good cutoff. The gain from restarts depends on how much the run length varies across tie-breakings on the same instance; the explorer's strip shows that some instances vary by orders of magnitude and others much less. With these small instances and a generous budget, a single run is already a strong baseline.",
          "表中没有哪个固定截断在每个实例上都表现好：短截断在没有短运行的实例上失败，即使最长的 3,000 也不比一次运行更好。把截断逐次翻倍在两种规模上都全部解出，平均节点数只付出不大的代价，因为它最终会达到每个实例自己合适的截断。重启的收益取决于同一实例上不同平局规则下运行长度的变化有多大；探索器中的点条显示，有些实例相差几个数量级，有些则小得多。在这些小实例和宽松的预算下，一次运行本身已经是很强的对照。",
        )}
      </p>
    </div>
  );
}
