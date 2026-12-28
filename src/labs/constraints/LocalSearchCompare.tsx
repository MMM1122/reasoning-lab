"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { ANNEAL_COOLING, ANNEAL_T0, conflictsAt, LOCAL_BUDGETS, LOCAL_METHODS, LOCAL_SEEDS, localSearch, type LocalMethod, type LocalRun } from "@/lib/algorithms/localSearch";

export const LOCAL_NAMES: Record<LocalMethod, [string, string]> = {
  hill: ["hill climbing", "爬山法（hill climbing）"],
  minconf: ["min-conflicts", "最少冲突（min-conflicts）"],
  anneal: ["simulated annealing", "模拟退火（simulated annealing）"],
};
const COLOURS: Record<LocalMethod, string> = { hill: "var(--series-1)", minconf: "var(--series-2)", anneal: "var(--series-3)" };
/**
 * Seeds solved (of 30) within each of LOCAL_BUDGETS, from solvedByBudget(n), recorded so the page does not run
 * 3 methods × 30 seeds on mount; a unit test reruns it and checks these counts.
 */
export const LOCAL_SOLVED_RECORDED: Record<number, Record<LocalMethod, number[]>> = {
  8: { hill: [4, 4, 4, 4, 4, 4, 4], minconf: [3, 7, 19, 22, 24, 26, 26], anneal: [0, 0, 0, 0, 3, 20, 24] },
  16: { hill: [2, 2, 2, 2, 2, 2, 2], minconf: [0, 2, 9, 22, 29, 30, 30], anneal: [0, 0, 0, 0, 0, 1, 3] },
};
const SIZES = [8, 16];
const MAX_STEPS = 1000;
const TRACE_ROWS = 10;

/** Three local searches on n-queens from the same random boards. */
export function LocalSearchCompare() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const hill8 = LOCAL_SOLVED_RECORDED[8].hill.at(-1)!;
  return (
    <div className="space-y-3 border-t border-line pt-4" data-local>
      <h3 className="font-medium">{t("Local search on n-queens: hill climbing, min-conflicts, simulated annealing", "n 皇后上的局部搜索：爬山法、最少冲突、模拟退火")}</h3>
      <p className="text-sm">
        {t(
          "Local search keeps one complete board (one queen per column) and changes it a queen at a time, aiming for zero attacking pairs. Hill climbing looks at every possible move and takes the one that lowers the cost most, stopping when no move lowers it. Min-conflicts picks a random queen that is under attack and moves it to the row in its column with the fewest attacks. Simulated annealing picks a random move: it always accepts a move that does not make things worse, and accepts a worse one (Δ > 0 more attacking pairs) with probability e^(−Δ/T), where the temperature T starts high and falls each step. All three start from the same random board for each seed.",
          "局部搜索保留一个完整棋盘（每列一个皇后），每次改动一个皇后，目标是没有互相攻击的皇后对。爬山法查看所有可能的移动，选使代价下降最多的一个；没有移动能降低代价时就停止。最少冲突随机挑一个受到攻击的皇后，把它移到本列受攻击最少的那一行。模拟退火随机挑一个移动：不会更差的移动一律接受，更差的移动（多出 Δ > 0 对攻击）以概率 e^(−Δ/T) 接受，温度 T 起初较高、每步下降。对每个种子，三种方法都从同一个随机棋盘出发。",
        )}
      </p>
      <Predict
        question={{ en: `8-queens, ${LOCAL_SEEDS} random boards. Hill climbing stops as soon as no single move lowers the number of attacking pairs. How many of the ${LOCAL_SEEDS} boards does it solve?`, zh: `8 皇后，${LOCAL_SEEDS} 个随机棋盘。一旦没有任何单步移动能减少攻击对数，爬山法就停止。它能解出 ${LOCAL_SEEDS} 个棋盘中的多少个？` }}
        options={[
          { en: "Most of them (over 20)", zh: "大部分（超过 20 个）" },
          { en: "About half", zh: "大约一半" },
          { en: "Only a few (under 6)", zh: "只有几个（少于 6 个）" },
        ]}
        answer={hill8 > 20 ? 0 : hill8 >= 10 ? 1 : 2}
        explanation={{
          en: `Only ${hill8}. From most boards it reaches a local minimum, where every move keeps or raises the cost but a few queens still attack each other, and it stops there, usually within a handful of steps. Min-conflicts solves ${LOCAL_SOLVED_RECORDED[8].minconf.at(-1)} within ${MAX_STEPS.toLocaleString("en")} steps because it also makes sideways moves, and annealing ${LOCAL_SOLVED_RECORDED[8].anneal.at(-1)} because it sometimes accepts worse moves; neither is guaranteed to finish, and neither can show that no solution exists.`,
          zh: `只有 ${hill8} 个。从大多数棋盘出发，它会到达局部极小值：每一步移动都使代价不变或上升，但仍有几个皇后互相攻击，于是它停在那里，通常只走了几步。最少冲突在 ${MAX_STEPS.toLocaleString("en")} 步内解出 ${LOCAL_SOLVED_RECORDED[8].minconf.at(-1)} 个，因为它也会做横向移动；模拟退火解出 ${LOCAL_SOLVED_RECORDED[8].anneal.at(-1)} 个，因为它有时接受更差的移动。两者都不保证结束，也都不能证明无解。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <LocalSearchRuns />}
    </div>
  );
}

function LocalSearchRuns() {
  const { t } = useT();
  const [n, setN] = useState(8);
  const [seed, setSeed] = useState(1);
  const runs = useMemo(() => LOCAL_METHODS.map((m) => localSearch(m, n, seed, MAX_STEPS)), [n, seed]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-0.5 font-mono text-xs text-muted">
          {t("queens n", "皇后数 n")}
          <select className={selectClass} value={n} onChange={(e) => setN(Number(e.target.value))}>
            {SIZES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <div className="w-48">
          <Slider label={t("seed", "种子")} value={seed} min={1} max={LOCAL_SEEDS} onChange={setSeed} />
        </div>
      </div>
      <LocalRunsView runs={runs} />
      <AnnealTrace run={runs[2]} />
      <LocalSolvedChart n={n} />
    </div>
  );
}

/** Each method's outcome on one seed, with its final board. */
export function LocalRunsView({ runs }: { runs: LocalRun[] }) {
  const { t } = useT();
  const outcome = (r: LocalRun) =>
    r.solvedAt !== null
      ? t(`solved in ${r.solvedAt} steps`, `${r.solvedAt} 步解出`)
      : r.stuck
        ? t(`stuck at a local minimum after ${r.steps.length} steps, ${r.steps.at(-1)?.cost ?? attacking(r)} attacking pairs`, `${r.steps.length} 步后困在局部极小值，仍有 ${r.steps.at(-1)?.cost ?? attacking(r)} 对攻击`)
        : t(`not solved in ${MAX_STEPS.toLocaleString("en")} steps, ${r.steps.at(-1)?.cost} attacking pairs left`, `${MAX_STEPS.toLocaleString("en")} 步内未解出，剩 ${r.steps.at(-1)?.cost} 对攻击`);
  return (
    <div className="grid gap-3 md:grid-cols-3" data-local-runs={runs.map((r) => (r.solvedAt !== null ? r.solvedAt : r.stuck ? "stuck" : "no")).join("|")}>
      {runs.map((r) => (
        <div key={r.method} className="space-y-1 border border-line p-2">
          <div className="text-sm font-medium">{t(...LOCAL_NAMES[r.method])}</div>
          <div className="text-xs">{outcome(r)}</div>
          <Board rows={r.rows} />
        </div>
      ))}
    </div>
  );
}

const attacking = (r: LocalRun) => r.rows.reduce((s, row, c) => s + conflictsAt(r.rows, c, row), 0) / 2;

function Board({ rows }: { rows: number[] }) {
  const { t } = useT();
  const n = rows.length;
  return (
    <div className="overflow-x-auto">
      <div className="inline-grid font-mono text-[11px] leading-[1.1]" style={{ gridTemplateColumns: `repeat(${n}, 1.1em)` }} role="img" aria-label={t(`final board: queens in rows ${rows.map((r) => r + 1).join(", ")} of columns 1 to ${n}`, `最终棋盘：第 1 到 ${n} 列的皇后分别在第 ${rows.map((r) => r + 1).join("、")} 行`)}>
        {Array.from({ length: n * n }, (_, k) => {
          const r = Math.floor(k / n),
            c = k % n;
          const q = rows[c] === r;
          const hit = q && conflictsAt(rows, c, r) > 0;
          return (
            <span key={k} className={`text-center ${q ? (hit ? "text-[var(--error)]" : "text-solution") : "text-muted/50"}`}>
              {q ? "♛" : "·"}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** The first annealing steps: proposed move, Δ, temperature, acceptance probability and outcome. */
export function AnnealTrace({ run }: { run: LocalRun }) {
  const { t } = useT();
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted">
        {t(
          `Simulated annealing's first ${TRACE_ROWS} steps. T = ${ANNEAL_T0} × ${ANNEAL_COOLING}^step; a worse move is accepted when a uniform random number falls below e^(−Δ/T). Columns and rows count from 1.`,
          `模拟退火的前 ${TRACE_ROWS} 步。T = ${ANNEAL_T0} × ${ANNEAL_COOLING}^步数；当一个均匀随机数小于 e^(−Δ/T) 时接受更差的移动。列和行从 1 开始计数。`,
        )}
      </p>
      <div className="overflow-x-auto">
        <table className="whitespace-nowrap border border-line font-mono text-[11.5px]" data-anneal-trace={run.steps.slice(0, TRACE_ROWS).map((s) => `${s.delta}:${s.accepted ? 1 : 0}`).join("|")}>
          <thead>
            <tr className="text-muted">
              <th className="px-2 text-left font-normal">{t("step", "步")}</th>
              <th className="px-2 text-left font-normal">{t("move", "移动")}</th>
              <th className="px-2 text-right font-normal">Δ</th>
              <th className="px-2 text-right font-normal">T</th>
              <th className="px-2 text-right font-normal">{t("P(accept)", "P(接受)")}</th>
              <th className="px-2 text-left font-normal">{t("outcome", "结果")}</th>
              <th className="px-2 text-right font-normal">{t("attacking pairs", "攻击对数")}</th>
            </tr>
          </thead>
          <tbody>
            {run.steps.slice(0, TRACE_ROWS).map((s) => (
              <tr key={s.step} className="border-t border-line">
                <td className="px-2">{s.step}</td>
                <td className="px-2">{t(`column ${s.col + 1}: row ${s.from + 1} → ${s.to + 1}`, `第 ${s.col + 1} 列：第 ${s.from + 1} 行 → 第 ${s.to + 1} 行`)}</td>
                <td className="px-2 text-right">{s.delta > 0 ? `+${s.delta}` : s.delta}</td>
                <td className="px-2 text-right">{s.temperature!.toFixed(3)}</td>
                <td className="px-2 text-right">{s.pAccept!.toFixed(3)}</td>
                <td className={`px-2 ${s.accepted ? "" : "text-muted"}`}>{s.accepted ? t("accepted", "接受") : t("rejected", "拒绝")}</td>
                <td className="px-2 text-right">{s.cost}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** The recorded share of seeds solved within each step budget. */
export function LocalSolvedChart({ n }: { n: number }) {
  const { t } = useT();
  const rec = LOCAL_SOLVED_RECORDED[n];
  const data = LOCAL_BUDGETS.map((b, i) => ({ budget: String(b), ...Object.fromEntries(LOCAL_METHODS.map((m) => [m, rec[m][i] / LOCAL_SEEDS])) }));
  return (
    <div className="space-y-2">
      <div className="h-56 border border-line bg-surface/50 p-2" data-local-solved={LOCAL_METHODS.map((m) => rec[m].at(-1)).join("|")}>
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("Share of seeds solved by step budget", "按步数预算解出的种子比例")} desc={t(`For ${n}-queens, the share of ${LOCAL_SEEDS} random boards that hill climbing, min-conflicts and simulated annealing solve within 10 to 1,000 steps.` + CHART_KEYS.en, `${n} 皇后时，爬山法、最少冲突和模拟退火在 10 到 1,000 步内解出的 ${LOCAL_SEEDS} 个随机棋盘的比例。` + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="budget" stroke="var(--muted)" fontSize={11} label={{ value: t("step budget", "步数预算"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} formatter={(v) => (typeof v === "number" ? v.toFixed(2) : String(v))} />
            <Legend wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
            {LOCAL_METHODS.map((m) => (
              <Line key={m} type="linear" dataKey={m} name={t(LOCAL_NAMES[m][0], LOCAL_NAMES[m][1].split("（")[0])} stroke={COLOURS[m]} strokeWidth={2} dot={{ r: 3 }} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm">
        {t(
          `Solved within 1,000 steps, of ${LOCAL_SEEDS}: ${LOCAL_METHODS.map((m) => `${LOCAL_NAMES[m][0]} ${rec[m].at(-1)}`).join(", ")}. The x-axis is not to scale. A hill-climbing step examines all n(n − 1) moves, while the other two look at one column per step, so equal budgets are not equal work. This annealing schedule takes a few hundred steps to cool before it rarely accepts a worse move. On 16 queens it solves only a few boards in 1,000 steps: it proposes random moves, and late in a run almost all of them are rejected, so the schedule and the budget have to be tuned to the problem.`,
          `1,000 步内解出的数目（共 ${LOCAL_SEEDS} 个）：${LOCAL_METHODS.map((m) => `${LOCAL_NAMES[m][1].split("（")[0]} ${rec[m].at(-1)}`).join("，")}。横轴不按比例。爬山法每一步要检查全部 n(n − 1) 个移动，另外两种方法每步只看一列，所以相同的预算并不是相同的工作量。这个退火日程要冷却几百步后才很少接受更差的移动。在 16 皇后上它 1,000 步内只解出几个棋盘：它提出的是随机移动，而在运行后期几乎所有移动都被拒绝，所以日程和预算都必须针对问题调整。`,
        )}
      </p>
    </div>
  );
}
