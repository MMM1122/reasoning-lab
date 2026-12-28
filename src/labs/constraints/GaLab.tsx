"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { fitness, GA_BUDGETS, GA_DEFAULT, GA_METHODS, GA_RECORDED, GA_SEEDS, maxFitness, runGa, type GaMethod } from "@/lib/algorithms/genetic";

const EXPLORE_BUDGET = 3000;
const SHOWN_PAIRINGS = 4;
const board = (rows: number[]) => rows.join("");

function MiniBoard({ rows }: { rows: number[] }) {
  const n = rows.length;
  return (
    <div className="inline-grid border border-line font-mono text-[10px] leading-none" style={{ gridTemplateColumns: `repeat(${n}, 1rem)` }} aria-hidden>
      {Array.from({ length: n }, (_, r) =>
        rows.map((qr, c) => (
          <span key={`${r}-${c}`} className={`flex h-4 w-4 items-center justify-center ${(r + c) % 2 ? "bg-surface" : ""} ${qr === r ? "text-accent" : ""}`}>
            {qr === r ? "♛" : ""}
          </span>
        )),
      )}
    </div>
  );
}

/** Seed, crossover and mutation rate in; one GA run out, generation by generation. */
export function GaExplorer({ initialSeed = 1, initialCrossover = true }: { initialSeed?: number; initialCrossover?: boolean }) {
  const { t } = useT();
  const [seed, setSeed] = useState(initialSeed);
  const [cx, setCx] = useState(initialCrossover);
  const [pm, setPm] = useState(GA_DEFAULT.pMutate);
  const run = useMemo(() => runGa({ ...GA_DEFAULT, crossover: cx, pMutate: pm }, seed, EXPLORE_BUDGET), [seed, cx, pm]);
  const last = run.generations.length - 1;
  const [genPick, setGen] = useState<number | null>(null);
  const gen = Math.min(genPick ?? last, last);
  const G = run.generations[gen];
  const bestIdx = G.fitness.indexOf(G.best);
  const target = maxFitness(GA_DEFAULT.n);
  const data = run.generations.map((g, k) => ({ gen: k, best: g.best, mean: Number(g.mean.toFixed(2)) }));
  return (
    <div className="space-y-2 border border-line p-3 text-sm" data-ga={`${seed}|${cx ? "x" : "m"}|${pm}|${run.solvedAt ?? "-"}|${last}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <div className="w-32">
          <Slider label={t("seed", "种子")} value={seed} min={1} max={20} onChange={(v) => (setSeed(v), setGen(null))} />
        </div>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("children", "子代")}</span>
          <select className={selectClass} value={cx ? "x" : "m"} onChange={(e) => (setCx(e.target.value === "x"), setGen(null))}>
            <option value="x">{t("one-point crossover", "单点交叉（crossover）")}</option>
            <option value="m">{t("copies of the parents (mutation only)", "父代的副本（只有变异）")}</option>
          </select>
        </label>
        <div className="w-36">
          <Slider label={t("mutation rate", "变异率")} value={pm} min={0} max={1} step={0.1} onChange={(v) => (setPm(Number(v.toFixed(1))), setGen(null))} />
        </div>
        <div className="w-48">
          <Slider label={t("generation", "代")} value={gen} min={0} max={last} onChange={setGen} />
        </div>
      </div>
      <p className="font-mono text-xs">
        {run.solvedAt !== null
          ? t(`solved in generation ${last}, after ${run.solvedAt} fitness evaluations: ${board(run.solution!)}`, `在第 ${last} 代解出，用了 ${run.solvedAt} 次适应度评估：${board(run.solution!)}`)
          : t(`not solved within ${EXPLORE_BUDGET.toLocaleString()} evaluations (${last} generations)`, `${EXPLORE_BUDGET.toLocaleString()} 次评估内（${last} 代）没有解出`)}
      </p>
      <div className="grid gap-3 md:grid-cols-[auto_1fr]">
        <div className="space-y-1">
          <div className="font-mono text-[11px] text-muted">{t(`generation ${gen}: best ${G.best} of ${target}, mean ${G.mean.toFixed(2)}`, `第 ${gen} 代：最好 ${G.best}/${target}，平均 ${G.mean.toFixed(2)}`)}</div>
          <MiniBoard rows={G.pop[bestIdx]} />
          <div className="font-mono text-[11px]">
            {t("fittest", "最适应")} {board(G.pop[bestIdx])}
          </div>
        </div>
        <div className="space-y-1 font-mono text-[11px]">
          <div className="text-muted">{t("population (row of the queen in each column, fitness; * kept as elite)", "种群（每列皇后所在的行，适应度；* 作为精英保留）")}</div>
          <div className="grid grid-cols-2 gap-x-3 sm:grid-cols-4">
            {G.pop.map((p, i) => (
              <span key={i} className={G.elite.includes(i) ? "text-accent" : ""}>
                {String(i).padStart(2, " ")} {board(p)} {G.fitness[i]}
                {G.elite.includes(i) ? "*" : ""}
              </span>
            ))}
          </div>
        </div>
      </div>
      {G.pairings.length > 0 ? (
        <ul className="space-y-0.5 font-mono text-[11px]">
          <li className="list-none text-muted">{t(`breeding generation ${gen + 1} (first ${SHOWN_PAIRINGS} of ${G.pairings.length} pairs):`, `繁殖第 ${gen + 1} 代（${G.pairings.length} 对中的前 ${SHOWN_PAIRINGS} 对）：`)}</li>
          {G.pairings.slice(0, SHOWN_PAIRINGS).map((p, k) => (
            <li key={k}>
              #{p.a} ({G.fitness[p.a]}) × #{p.b} ({G.fitness[p.b]}) {p.cut === null ? t("copied", "复制") : t(`cut ${p.cut}`, `切点 ${p.cut}`)} →{" "}
              {p.children.map((c, j) => (
                <span key={j}>
                  {board(c)} ({fitness(c)}){p.mutations[j] ? t(` [column ${p.mutations[j]![0]} to row ${p.mutations[j]![1]}]`, ` [第 ${p.mutations[j]![0]} 列移到第 ${p.mutations[j]![1]} 行]`) : ""}
                  {j < p.children.length - 1 ? ", " : ""}
                </span>
              ))}
            </li>
          ))}
        </ul>
      ) : (
        <p className="font-mono text-[11px] text-muted">{t("last generation shown: nothing bred from it", "显示的是最后一代：没有从它繁殖")}</p>
      )}
      <figure className="space-y-1">
        <figcaption className="font-mono text-[11px] text-muted">{t("best and mean fitness per generation", "每代的最好与平均适应度")}</figcaption>
        <div className="h-48 border border-line bg-surface/50 p-2">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Fitness by generation", "适应度随代数变化")} desc={t(`Best and mean number of non-attacking pairs (maximum ${target}) in each generation of this run.` + CHART_KEYS.en, `本次运行每一代中不互相攻击的皇后对数（最大 ${target}）的最好值与平均值。` + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
              <XAxis dataKey="gen" type="number" domain={[0, Math.max(1, last)]} stroke="var(--muted)" fontSize={11} label={{ value: t("generation", "代"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
              <YAxis domain={[14, target]} stroke="var(--muted)" fontSize={11} />
              <Tooltip {...tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} itemSorter={null} />
              <Line type="linear" dataKey="best" name={t("best", "最好")} stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
              <Line type="linear" dataKey="mean" name={t("mean", "平均")} stroke="var(--series-2)" strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </figure>
    </div>
  );
}

/** Seeded runs solved within each evaluation budget (recorded; recomputed by a unit test). */
export function GaTable() {
  const { t } = useT();
  const name = (m: GaMethod) => (m === "ga" ? t("GA with crossover", "带交叉的遗传算法") : m === "mut" ? t("GA, mutation only", "只有变异的遗传算法") : t("restart hill climbing", "随机重启爬山法"));
  return (
    <div className="space-y-2 overflow-x-auto" data-ga-table={GA_METHODS.map((m) => `${m}:${GA_RECORDED[m].join("/")}`).join(";")}>
      <table className="font-mono text-xs">
        <thead>
          <tr className="text-left text-muted">
            <th className="pr-3 font-normal">{t("method", "方法")}</th>
            {GA_BUDGETS.map((b) => (
              <th key={b} className="pr-3 font-normal">
                {b.toLocaleString()}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {GA_METHODS.map((m) => (
            <tr key={m} className="border-t border-line">
              <td className="pr-3">{name(m)}</td>
              {GA_RECORDED[m].map((v, k) => (
                <td key={k} className="pr-3">
                  {v}%
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="font-mono text-[11px] text-muted">{t(`share of ${GA_SEEDS} seeded 8-queens runs solved within each number of fitness evaluations; population ${GA_DEFAULT.pop}, mutation rate ${GA_DEFAULT.pMutate}, ${GA_DEFAULT.elite} elite; hill climbing pays ${GA_DEFAULT.n * (GA_DEFAULT.n - 1)} evaluations per step`, `${GA_SEEDS} 次带种子的 8 皇后运行中，在给定适应度评估次数内解出的比例；种群 ${GA_DEFAULT.pop}，变异率 ${GA_DEFAULT.pMutate}，精英 ${GA_DEFAULT.elite} 个；爬山法每步花 ${GA_DEFAULT.n * (GA_DEFAULT.n - 1)} 次评估`)}</p>
      <p className="text-sm">
        {t(
          "Crossover helps the genetic algorithm here: with it, 35% of runs are solved within 3,000 evaluations against 22% from mutation alone, because a child can inherit a conflict-free left part from one parent and a conflict-free right part from the other. Random-restart hill climbing still wins clearly, 89% at the same budget, because each of its steps uses the structure of the problem: it looks at every single-queen move and takes the best one, while the genetic algorithm only ever learns a child's total score. Being inspired by evolution is not an argument that a method is efficient; the comparison has to be made at an equal budget, on the problem at hand.",
          "这里交叉对遗传算法有帮助：有交叉时，3,000 次评估内解出 35% 的运行，只有变异时为 22%，因为子代可以从一个父代继承没有冲突的左半部分、从另一个父代继承没有冲突的右半部分。但随机重启爬山法仍明显更好，同样预算下为 89%，因为它每一步都利用了问题的结构：查看每一种单个皇后的移动并取最好的，而遗传算法只知道子代的总得分。受进化启发并不能说明一个方法高效；比较必须在相同预算下、针对手头的问题进行。",
        )}
      </p>
    </div>
  );
}

export function GaLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="space-y-3" data-ga-lab>
      <p className="text-sm">
        {t(
          `A genetic algorithm keeps a population of complete assignments instead of one. Here each individual is an 8-queens board written as the row of the queen in each column, and its fitness is the number of pairs of queens that do not attack each other (${maxFitness(8)} for a solution). Each generation keeps the two fittest boards, then breeds the rest: two parents are drawn with probability proportional to fitness, a cut point is drawn, the children swap the parts after the cut (one-point crossover), and each child may have one queen moved at random (mutation).`,
          `遗传算法（genetic algorithm）维护一个完整赋值的种群，而不是只维护一个。这里每个个体是一个 8 皇后棋盘，写成每列皇后所在的行；它的适应度（fitness）是互不攻击的皇后对数（解为 ${maxFitness(8)}）。每一代保留两个最适应的棋盘，然后繁殖其余的：按与适应度成正比的概率抽出两个父代，抽一个切点，子代交换切点之后的部分（单点交叉，one-point crossover），每个子代还可能有一个皇后被随机移动（变异，mutation）。`,
        )}
      </p>
      <Predict
        question={{
          en: `On 8-queens, with the same number of fitness evaluations (3,000), which comes out ahead: a genetic algorithm with crossover, the same algorithm with mutation only, or random-restart hill climbing?`,
          zh: `在 8 皇后上，给相同的适应度评估次数（3,000），谁领先：带交叉的遗传算法、只有变异的同一算法，还是随机重启爬山法？`,
        }}
        options={[
          { en: "The GA with crossover: recombining good parts beats changing one queen at a time", zh: "带交叉的遗传算法：重组好的部分胜过一次改一个皇后" },
          { en: "Crossover helps the GA, but restart hill climbing beats both", zh: "交叉对遗传算法有帮助，但重启爬山法胜过两者" },
          { en: "Crossover makes no difference; only mutation matters", zh: "交叉没有区别；只有变异起作用" },
          { en: "Mutation only beats crossover, which breaks up good boards", zh: "只有变异胜过交叉，因为交叉会拆散好的棋盘" },
        ]}
        answer={1}
        onReveal={() => setRevealed(true)}
        explanation={{
          en: `Solved within 3,000 evaluations: ${GA_RECORDED.ga[1]}% with crossover, ${GA_RECORDED.mut[1]}% with mutation only, ${GA_RECORDED.hc[1]}% for restart hill climbing, over ${GA_SEEDS} seeds. Crossover does carry good parts from two parents into one child, but hill climbing spends each evaluation on a move it chose by looking at the board.`,
          zh: `3,000 次评估内解出的比例（${GA_SEEDS} 个种子）：带交叉 ${GA_RECORDED.ga[1]}%，只有变异 ${GA_RECORDED.mut[1]}%，重启爬山法 ${GA_RECORDED.hc[1]}%。交叉确实能把两个父代的好部分带进一个子代，但爬山法的每次评估都花在看过棋盘后选出的移动上。`,
        }}
      />
      {revealed && (
        <>
          <GaExplorer />
          <GaTable />
        </>
      )}
    </div>
  );
}
