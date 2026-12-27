"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { buttonClass, btnActive, selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { MOVES, PURSUIT_GAMMA, PURSUIT_LAYOUTS, pursuit, qMatrix, shapley, SG_SEEDS, solveMatrixGame } from "@/lib/algorithms/stochasticGame";

/** [game, Shapley value, naive forecast, naive against a best responder, Shapley's policy against a random chaser, share of states with a mixed strategy]: means over states; recomputed by a unit test. */
export const SG_RECORDED: [string, number, number, number, number, number][] = [
  ["open3", 1.974, 6.675, 1.367, 5.756, 0.208],
  ["open4", 3.546, 9.465, 2.54, 9.074, 0.104],
  ["pillar", 8.898, 9.785, 8.774, 9.677, 0.036],
  ["random-5x2", -0.325, 2.143, -1.523, 1.645, 0.29],
  ["random-5x3", -0.193, 2.799, -2.525, 1.781, 0.66],
  ["random-10x3", -0.663, 2.339, -3.08, 1.208, 0.685],
];

const MOVE_ZH: Record<string, string> = { stay: "不动", N: "北", S: "南", E: "东", W: "西" };
const f3 = (x: number) => (Math.abs(x) < 5e-4 ? 0 : x).toFixed(3);

/** Watch Shapley's value iteration on a pursuit grid, with the matrix game behind one state's backup. */
export function PursuitExplorer({ initialLayout = "open3" }: { initialLayout?: string }) {
  const { t } = useT();
  const [layout, setLayout] = useState(initialLayout);
  const g = useMemo(() => pursuit(PURSUIT_LAYOUTS[layout], PURSUIT_GAMMA), [layout]);
  const sh = useMemo(() => shapley(g), [g]);
  const sweeps = sh.history.length - 1;
  const [k, setK] = useState<number | null>(null);
  const kk = Math.min(k ?? sweeps, sweeps);
  const [runner, setRunner] = useState(0);
  const [chaser, setChaser] = useState(4);
  const [placing, setPlacing] = useState<"runner" | "chaser">("runner");
  const n = g.cells.length;
  const r = Math.min(runner, n - 1),
    c = Math.min(chaser, n - 1);
  const s = g.index(r, c);
  const V = sh.history[kk];
  const prev = sh.history[kk - 1];
  const Q = s >= 0 ? qMatrix(g, prev, s) : null;
  const sol = Q ? solveMatrixGame(Q) : null;
  const caught = (a: number, b: number) => s >= 0 && g.P(s, a, b).length === 0;
  const moveName = (m: number) => t(MOVES[m][2], `${MOVE_ZH[MOVES[m][2]]}（${MOVES[m][2]}）`);
  const layoutName: Record<string, string> = {
    open3: t("open 3 × 3", "空旷 3 × 3"),
    open4: t("open 4 × 4", "空旷 4 × 4"),
    pillar: t("3 × 4 with a pillar", "3 × 4，中间一根柱子"),
  };
  const cellAt = (row: number, col: number) => g.cells.findIndex(([y, x]) => y === row && x === col);
  const mixed = sol ? sol.p.filter((x) => x > 1e-6).length > 1 : false;
  return (
    <div className="space-y-3 border border-line p-3" data-sg={`${layout}|${kk}/${sweeps}|${s}|${sol ? `${f3(sol.value)}|${sol.p.map(f3).join(",")}|${sol.q.map(f3).join(",")}` : "none"}`}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("grid", "网格")}</span>
          <select
            className={`${selectClass} max-w-full`}
            value={layout}
            onChange={(e) => {
              setLayout(e.target.value);
              setK(null);
              setRunner(0);
              setChaser(e.target.value === "open3" ? 4 : e.target.value === "open4" ? 5 : 6);
            }}
          >
            {Object.keys(PURSUIT_LAYOUTS).map((key) => (
              <option key={key} value={key}>
                {layoutName[key]}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("a click places", "点击放置")}>
          <button className={placing === "runner" ? btnActive : buttonClass} onClick={() => setPlacing("runner")} aria-pressed={placing === "runner"}>
            {t("click places the runner (R)", "点击放置逃跑者（R）")}
          </button>
          <button className={placing === "chaser" ? btnActive : buttonClass} onClick={() => setPlacing("chaser")} aria-pressed={placing === "chaser"}>
            {t("click places the chaser (C)", "点击放置追捕者（C）")}
          </button>
        </div>
      </div>
      <div className="max-w-xs">
        <Slider label={t("sweep k", "第 k 轮扫描（sweep k）")} value={kk} min={1} max={sweeps} onChange={(v) => setK(v)} format={(v) => `${v} / ${sweeps}`} />
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <div className="shrink-0">
          <div className="grid gap-[2px]" style={{ gridTemplateColumns: `repeat(${g.cols}, 3rem)` }}>
            {Array.from({ length: g.rows * g.cols }, (_, i) => {
              const row = Math.floor(i / g.cols),
                col = i % g.cols;
              const cell = cellAt(row, col);
              if (cell < 0) return <div key={i} className="h-12 w-12 bg-[var(--muted)]/40" aria-hidden />;
              const st = cell === c ? -1 : g.index(cell, c);
              const v = st >= 0 ? V[st] : null;
              const label = cell === r ? "R" : cell === c ? "C" : "";
              return (
                <button
                  key={i}
                  className={`flex h-12 w-12 flex-col items-center justify-center border font-mono text-[10px] ${cell === r ? "border-[var(--current)]" : "border-line"}`}
                  style={v !== null ? { background: `color-mix(in srgb, var(--solution) ${Math.round((Math.max(0, v) / 10) * 60)}%, transparent)` } : undefined}
                  onClick={() => (placing === "runner" ? cell !== c && setRunner(cell) : cell !== r && setChaser(cell))}
                  aria-label={t(`row ${row + 1}, column ${col + 1}${label === "R" ? ", runner" : label === "C" ? ", chaser" : ""}${v !== null ? `, value ${v.toFixed(2)}` : ", caught at once"}`, `第 ${row + 1} 行第 ${col + 1} 列${label === "R" ? "，逃跑者" : label === "C" ? "，追捕者" : ""}${v !== null ? `，价值 ${v.toFixed(2)}` : "，立即被抓"}`)}
                >
                  <span className="text-xs font-medium">{label}</span>
                  <span>{v !== null ? v.toFixed(2) : cell === c ? "" : "×"}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-1 max-w-[14rem] font-mono text-[10px] text-muted">
            {t("each cell: V_k with the runner there and the chaser at C; × = within the chaser's reach, not a state", "每格：逃跑者在此、追捕者在 C 时的 V_k；× = 在追捕者够得着的范围内，不是状态")}
          </p>
        </div>
        <div className="min-w-0 flex-1 basis-64 space-y-2">
          {Q && sol ? (
            <>
              <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("matrix game at this state", "此状态的矩阵博弈")}>
                <table className="font-mono text-xs">
                  <thead>
                    <tr className="whitespace-nowrap text-left text-muted">
                      <th className="pr-3 font-normal">{t("runner ↓ chaser →", "逃跑者 ↓ 追捕者 →")}</th>
                      {g.movesB[s].map((m) => (
                        <th key={m} className="pr-3 font-normal">
                          {moveName(m)}
                        </th>
                      ))}
                      <th className="font-normal">{t("runner's p", "逃跑者的 p")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Q.map((row, a) => (
                      <tr key={a} className="whitespace-nowrap border-t border-line">
                        <td className="pr-3 text-muted">{moveName(g.movesA[s][a])}</td>
                        {row.map((x, b) => (
                          <td key={b} className={`pr-3 ${caught(a, b) ? "text-err" : ""}`}>
                            {caught(a, b) ? t("caught 0", "被抓 0") : x.toFixed(2)}
                          </td>
                        ))}
                        <td className={sol.p[a] > 1e-6 ? "text-accent" : ""}>{f3(sol.p[a])}</td>
                      </tr>
                    ))}
                    <tr className="whitespace-nowrap border-t border-line">
                      <td className="pr-3 text-muted">{t("chaser's q", "追捕者的 q")}</td>
                      {sol.q.map((x, b) => (
                        <td key={b} className={`pr-3 ${x > 1e-6 ? "text-accent" : ""}`}>
                          {f3(x)}
                        </td>
                      ))}
                      <td />
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="text-sm">
                {t(
                  `Sweep ${kk} backs up this state from V_${kk - 1}: each entry is 1 for surviving the step plus ${PURSUIT_GAMMA} × V_${kk - 1} of the position the two moves lead to, or 0 if the chaser catches the runner. The linear program gives the matrix game's value, ${sol.value.toFixed(3)}, which becomes V_${kk} here. The runner's best strategy is ${mixed ? "mixed" : "pure"}: ${sol.p.map((x, a) => (x > 1e-6 ? `${MOVES[g.movesA[s][a]][2]} ${f3(x)}` : null)).filter(Boolean).join(", ")}${mixed ? ", because any single move could be guessed and punished" : ""}.`,
                  `第 ${kk} 轮扫描用 V_${kk - 1} 备份这个状态：每项等于活过这一步得到的 1，加上 ${PURSUIT_GAMMA} × 两步移动后所到位置的 V_${kk - 1}；若追捕者抓住逃跑者则为 0。线性规划给出矩阵博弈的值 ${sol.value.toFixed(3)}，它就成为这里的 V_${kk}。逃跑者的最优策略是${mixed ? "混合的" : "纯的"}：${sol.p.map((x, a) => (x > 1e-6 ? `${MOVE_ZH[MOVES[g.movesA[s][a]][2]]}（${MOVES[g.movesA[s][a]][2]}）${f3(x)}` : null)).filter(Boolean).join("，")}${mixed ? "，因为任何单一的移动都可能被猜中并受到惩罚" : ""}。`,
                )}
              </p>
            </>
          ) : (
            <p className="text-sm">{t("The chaser is within one step of the runner, so this is not a state: the game has already ended.", "追捕者与逃跑者相距不超过一步，所以这不是状态：博弈已经结束。")}</p>
          )}
          <p className="font-mono text-[11px] text-muted">
            {t(
              `${g.states} states, γ = ${PURSUIT_GAMMA}; the largest change in the last sweep is ${Math.max(...sh.history[sweeps].map((x, i) => Math.abs(x - sh.history[sweeps - 1][i]))).toExponential(1)}; the most the runner can earn is 1 / (1 − γ) = 10`,
              `${g.states} 个状态，γ = ${PURSUIT_GAMMA}；最后一轮扫描的最大变化为 ${Math.max(...sh.history[sweeps].map((x, i) => Math.abs(x - sh.history[sweeps - 1][i]))).toExponential(1)}；逃跑者最多能得到 1 / (1 − γ) = 10`,
            )}
          </p>
        </div>
      </div>
    </div>
  );
}

/** Shapley's policy against value iteration that assumes a random opponent. */
export function StochasticGameTable() {
  const { t } = useT();
  const name: Record<string, string> = {
    open3: t("pursuit, open 3 × 3", "追逐，空旷 3 × 3"),
    open4: t("pursuit, open 4 × 4", "追逐，空旷 4 × 4"),
    pillar: t("pursuit, 3 × 4 with a pillar", "追逐，3 × 4 带柱子"),
    "random-5x2": t("random games, 5 states, 2 actions each", "随机博弈，5 个状态，各 2 个动作"),
    "random-5x3": t("random games, 5 states, 3 actions each", "随机博弈，5 个状态，各 3 个动作"),
    "random-10x3": t("random games, 10 states, 3 actions each", "随机博弈，10 个状态，各 3 个动作"),
  };
  const o3 = SG_RECORDED[0];
  return (
    <div className="space-y-2" data-sg-table={SG_RECORDED.map((r) => `${r[0]}:${r[1]}/${r[3]}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Shapley against a planner that assumes a random opponent", "Shapley 与假设对手随机的规划器对比")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("game", "博弈")}</th>
              <th className="pr-3 font-normal">{t("Shapley value (guaranteed)", "Shapley 值（有保证）")}</th>
              <th className="pr-3 font-normal">{t("naive plan: its own forecast", "朴素计划：它自己的预测")}</th>
              <th className="pr-3 font-normal">{t("naive plan against a best responder", "朴素计划对最优应对者")}</th>
              <th className="pr-3 font-normal">{t("Shapley policy against a random opponent", "Shapley 策略对随机对手")}</th>
              <th className="font-normal">{t("states where Shapley mixes", "Shapley 采用混合策略的状态")}</th>
            </tr>
          </thead>
          <tbody>
            {SG_RECORDED.map((r) => (
              <tr key={r[0]} className="border-t border-line">
                <td className="pr-3">{name[r[0]]}</td>
                <td className="pr-3">{r[1]}</td>
                <td className="pr-3">{r[2]}</td>
                <td className={`pr-3 ${r[3] < r[1] ? "text-err" : ""}`}>{r[3]}</td>
                <td className="pr-3">{r[4]}</td>
                <td>{Math.round(r[5] * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `values are means over states, γ = ${PURSUIT_GAMMA}; random games: rewards uniform on −1 to 1 and random transitions, ${SG_SEEDS} seeds per row; "best responder" = the opponent's optimal reply to the fixed policy, found by value iteration on the opponent's MDP`,
          `数值为对状态的平均，γ = ${PURSUIT_GAMMA}；随机博弈：奖励在 −1 到 1 上均匀分布，转移随机，每行 ${SG_SEEDS} 个种子；“最优应对者” = 对固定策略的最优回应，在对手的 MDP 上用价值迭代求得`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `The naive plan is single-agent value iteration that treats the opponent as a uniformly random part of the environment. It forecasts ${o3[2]} on the open 3 × 3 grid, but a chaser who learns its moves holds it to ${o3[3]}, less than the ${o3[1]} that Shapley's policy guarantees against any chaser. In every row the naive plan against a best responder falls below the Shapley value: no policy can do better than the value against a best responder, and a deterministic plan built for a random opponent does strictly worse here. The price of caution is the gap between the naive forecast and Shapley's policy against a truly random opponent (${o3[2]} against ${o3[4]} on the 3 × 3 grid): when the opponent really is random, Shapley's policy leaves value on the table. The pillar gives the runner a loop to circle, so nearly every state is worth close to the maximum of 10 and the plans differ little.`,
          `朴素计划是单智能体价值迭代，它把对手当作环境中均匀随机的一部分。它在空旷 3 × 3 网格上预测 ${o3[2]}，但一个摸清它动作的追捕者能把它压到 ${o3[3]}，低于 Shapley 策略对任何追捕者都能保证的 ${o3[1]}。每一行中，朴素计划对最优应对者的结果都低于 Shapley 值：面对最优应对者，没有策略能超过博弈的值，而为随机对手构建的确定性计划在这里严格更差。谨慎的代价是朴素计划的预测与 Shapley 策略对真正随机对手的结果之差（3 × 3 网格上为 ${o3[2]} 对 ${o3[4]}）：当对手确实随机时，Shapley 策略会少拿一些价值。柱子给逃跑者一个可以绕圈的环路，所以几乎每个状态的价值都接近最大值 10，两种计划差别不大。`,
        )}
      </p>
    </div>
  );
}

/** Zero-sum stochastic games solved by Shapley's value iteration. */
export function StochasticGameLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const below = SG_RECORDED.every((r) => r[3] < r[1]);
  return (
    <div className="space-y-3 border border-line p-3" data-sg-lab>
      <h3 className="font-medium">{t("Zero-sum stochastic games: value iteration with a matrix game in every state", "零和随机博弈（zero-sum stochastic games）：每个状态里解一个矩阵博弈的价值迭代")}</h3>
      <p className="text-sm">
        {t(
          "A stochastic game is an MDP with two players who choose their actions at the same time. In a zero-sum game the maximiser receives R(s, a, b) and the minimiser pays it. Single-agent value iteration takes a max over actions; here no single action is safe, because the opponent may anticipate it. Shapley's method replaces the max by the value of the matrix game whose entries are the one-step returns, solved for mixed strategies by linear programming. The update is still a γ-contraction, so it converges to the unique game value from any start.",
          "随机博弈是两个玩家同时选择动作的 MDP。在零和博弈中，最大化者得到 R(s, a, b)，最小化者付出它。单智能体价值迭代对动作取最大值；这里没有哪个动作是安全的，因为对手可能预料到它。Shapley 的方法用矩阵博弈的值代替最大值，矩阵的元素是一步回报，用线性规划（linear programming）求解混合策略。这个更新仍是 γ-压缩映射，所以从任何起点都收敛到唯一的博弈值。",
        )}
      </p>
      <TeX block>{"V_{k+1}(s) = \\max_{p \\in \\Delta(A)} \\min_{b \\in B} \\sum_{a} p(a) \\Big[ R(s,a,b) + \\gamma \\sum_{s'} P(s' \\mid s,a,b)\\, V_k(s') \\Big]"}</TeX>
      <p className="text-sm">
        {t(
          "Here p is the maximiser's mixed strategy over its actions A, b is the minimiser's action, and the inner bracket is the matrix entry Q(s, a, b). The minimiser only needs a pure reply against a fixed p, because a mix of columns cannot be worse for it than its best column. The pursuit grid below has a runner (maximiser) earning 1 for every step it survives and a chaser (minimiser) that wins when, after both move at once, it is within one step of the runner or the two have swapped cells.",
          "其中 p 是最大化者在其动作集 A 上的混合策略，b 是最小化者的动作，括号内是矩阵元素 Q(s, a, b)。面对固定的 p，最小化者只需纯策略回应，因为列的混合对它来说不会比它最好的那一列更好。下面的追逐网格中，逃跑者（最大化者）每活过一步得 1，追捕者（最小化者）在两者同时移动后与逃跑者相距不超过一步、或两者交换了位置时获胜。",
        )}
      </p>
      <PursuitExplorer />
      <Predict
        question={{
          en: "A second planner runs ordinary value iteration that assumes the chaser moves uniformly at random, and plays the deterministic policy it finds. Against a chaser who best-responds to that policy, how does the planner do compared with Shapley's guaranteed value?",
          zh: "第二个规划器运行普通的价值迭代，假设追捕者均匀随机地移动，并执行它求得的确定性策略。面对针对该策略做最优应对的追捕者，这个规划器的表现与 Shapley 的保证值相比如何？",
        }}
        options={[
          { en: "Better: it plans further ahead with a simpler model", zh: "更好：它用更简单的模型看得更远" },
          { en: "The same: both are optimal policies for the grid", zh: "相同：两者都是该网格的最优策略" },
          { en: "Worse: below Shapley's value, and far below its own forecast", zh: "更差：低于 Shapley 值，并远低于它自己的预测" },
        ]}
        answer={below ? 2 : 1}
        explanation={{
          en: `Worse. Shapley's value is the most any policy can guarantee against every chaser, so no policy beats it against a best responder, and the naive plan does strictly worse in all ${SG_RECORDED.length} rows below. Its forecast assumed a chaser who wanders; a chaser who aims at its predictable moves takes most of that away.`,
          zh: `更差。Shapley 值是任何策略面对所有追捕者时所能保证的最大值，所以面对最优应对者没有策略能超过它，而下表 ${SG_RECORDED.length} 行中朴素计划都严格更差。它的预测假设追捕者到处乱走；一个瞄准它可预测动作的追捕者会拿走其中大部分。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <StochasticGameTable />}
    </div>
  );
}
