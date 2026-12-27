"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { ACTIONS, ARROW, MDP_PRESETS, presetMDP, valueIteration } from "@/lib/algorithms/mdp";
import { maxDiff, solveMdpLp, viReference, LP_GAMMAS, type StartWeights } from "@/lib/algorithms/mdpLp";
import { PRESET_NAMES } from "./MDPLab";

const C = 40;
const f2 = (x: number) => x.toFixed(2);
const f3 = (x: number) => x.toFixed(3);
const f4 = (x: number) => x.toFixed(4);
const ACT_NAMES = { N: { en: "North", zh: "北" }, E: { en: "East", zh: "东" }, S: { en: "South", zh: "南" }, W: { en: "West", zh: "西" } } as const;

export const LP_PRESETS = ["classic", "riskyShortcut", "safeDetour", "stochastic", "shortVsLong", "discount"] as const;

/** [preset, γ, states, constraints, value-LP pivots, visit-LP pivots, VI sweeps to 10⁻⁶]; recomputed by a unit test. */
export const LP_RECORDED: [string, number, number, number, number, number, number][] = [
  ["classic", 0.5, 9, 36, 65, 22, 14],
  ["classic", 0.9, 9, 36, 70, 23, 21],
  ["classic", 0.99, 9, 36, 78, 21, 26],
  ["riskyShortcut", 0.5, 15, 60, 149, 51, 18],
  ["riskyShortcut", 0.9, 15, 60, 246, 54, 63],
  ["riskyShortcut", 0.99, 15, 60, 152, 55, 146],
  ["safeDetour", 0.5, 22, 88, 364, 79, 19],
  ["safeDetour", 0.9, 22, 88, 301, 80, 73],
  ["safeDetour", 0.99, 22, 88, 235, 75, 169],
  ["stochastic", 0.5, 11, 44, 73, 27, 16],
  ["stochastic", 0.9, 11, 44, 78, 25, 58],
  ["stochastic", 0.99, 11, 44, 76, 25, 97],
  ["shortVsLong", 0.5, 25, 100, 353, 36, 8],
  ["shortVsLong", 0.9, 25, 100, 381, 39, 11],
  ["shortVsLong", 0.99, 25, 100, 454, 39, 11],
  ["discount", 0.5, 4, 16, 19, 11, 5],
  ["discount", 0.9, 4, 16, 19, 11, 5],
  ["discount", 0.99, 4, 16, 19, 11, 5],
];

/** Solve one grid as a linear program and look at its constraints and visit counts. */
export function MdpLpExplorer({ initialPreset = "classic", initialGamma = "preset", initialStart = "all", initialCell = 0 }: { initialPreset?: string; initialGamma?: string; initialStart?: "all" | "start"; initialCell?: number }) {
  const { t, tb } = useT();
  const [preset, setPreset] = useState(initialPreset);
  const [gammaKey, setGammaKey] = useState(initialGamma);
  const [startKey, setStartKey] = useState<"all" | "start">(initialStart);
  const [cell, setCell] = useState(initialCell);
  const p = MDP_PRESETS[preset];
  const gamma = gammaKey === "preset" ? p.gamma : Number(gammaKey);
  const { m, res, vi, sweeps } = useMemo(() => {
    const mm = { ...presetMDP(preset), gamma };
    const start: StartWeights = startKey === "all" ? "all" : { r: p.start[0], c: p.start[1] };
    return { m: mm, res: solveMdpLp(mm, start), vi: viReference(mm), sweeps: valueIteration(mm, 1e-6, 100000).length - 1 };
  }, [preset, gamma, startKey, p]);
  const sel = Math.min(cell, res.states.length - 1);
  const st = res.states[sel];
  const wrong = res.states.filter((s) => Math.abs(res.V[s.r][s.c] - vi.V[s.r][s.c]) > 1e-7);
  const unvisited = res.states.filter((_, i) => res.x[i].every((v) => v < 1e-9)).length;
  const occ = res.x.map((row) => row.reduce((a, b) => a + b, 0));
  const maxOcc = Math.max(...occ);
  const tightHere = res.tight[sel];
  const reward = (x: number) => (x > 0 ? `+${x}` : `−${Math.abs(x)}`);
  const name = (s: { r: number; c: number }) => `(${s.r + 1}, ${s.c + 1})`;
  return (
    <div className="space-y-2 border border-line p-3" data-mdplp={`${preset}|${gamma}|${startKey}|${name(st)}|${f4(res.V[st.r][st.c])}|${tightHere.join("")}|${res.primalPivots.phase1 + res.primalPivots.phase2}|${res.dualPivots.phase1 + res.dualPivots.phase2}|${wrong.length}|${unvisited}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5">
          <span className="font-mono text-muted">{t("grid", "网格")}</span>
          <select
            className={`${selectClass} max-w-full`}
            value={preset}
            onChange={(e) => {
              setPreset(e.target.value);
              setCell(0);
            }}
          >
            {LP_PRESETS.map((k) => (
              <option key={k} value={k}>
                {tb(PRESET_NAMES[k])}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("discount γ", "折扣 γ")}</span>
          <select className={selectClass} value={gammaKey} onChange={(e) => setGammaKey(e.target.value)}>
            <option value="preset">{t(`grid's own (${p.gamma})`, `网格自带（${p.gamma}）`)}</option>
            {LP_GAMMAS.map((g) => (
              <option key={g} value={String(g)}>
                {g}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("weights μ in the objective", "目标函数中的权重 μ")}</span>
          <select className={selectClass} value={startKey} onChange={(e) => setStartKey(e.target.value as "all" | "start")}>
            <option value="all">{t("1 on every state", "每个状态都为 1")}</option>
            <option value="start">{t("1 on the start cell S only", "只有起点 S 为 1")}</option>
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("state (row, column)", "状态（行, 列）")}</span>
          <select className={selectClass} value={sel} onChange={(e) => setCell(Number(e.target.value))}>
            {res.states.map((s, i) => (
              <option key={i} value={i}>
                {name(s)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <figure className="min-w-0">
          <svg viewBox={`0 0 ${m.cols * C} ${m.rows * C}`} className="w-full max-w-md" role="img" aria-label={t("grid with LP values, the policy read from the visit counts, and shading by visits", "网格：线性规划的值、由访问次数读出的策略，以及按访问次数着色")}>
            {m.cells.map((row, r) =>
              row.map((cl, c) => {
                const x = c * C,
                  y = r * C;
                if (cl.wall) return <rect key={`${r}-${c}`} x={x} y={y} width={C} height={C} fill="var(--muted)" fillOpacity={0.5} />;
                if (cl.terminal)
                  return (
                    <g key={`${r}-${c}`}>
                      <rect x={x} y={y} width={C} height={C} fill={cl.reward > 0 ? "var(--solution)" : "var(--warning)"} fillOpacity={0.3} stroke="var(--border)" />
                      <text x={x + C / 2} y={y + C / 2 + 4} textAnchor="middle" fontSize={11} fill="var(--text)" className="font-mono">
                        {reward(cl.reward)}
                      </text>
                    </g>
                  );
                const i = res.states.findIndex((s) => s.r === r && s.c === c);
                const bad = Math.abs(res.V[r][c] - vi.V[r][c]) > 1e-7;
                const a = res.policy[r][c];
                return (
                  <g key={`${r}-${c}`} onClick={() => setCell(i)} className="cursor-pointer">
                    <rect x={x} y={y} width={C} height={C} fill="var(--accent)" fillOpacity={maxOcc > 0 ? (0.45 * occ[i]) / maxOcc : 0} stroke={i === sel ? "var(--current)" : "var(--border)"} strokeWidth={i === sel ? 2 : 1} strokeDasharray={occ[i] < 1e-9 ? "2 2" : undefined} />
                    <text x={x + C / 2} y={y + 15} textAnchor="middle" fontSize={9} fill={bad ? "var(--error)" : "var(--text)"} className="font-mono">
                      {f2(res.V[r][c])}
                    </text>
                    <text x={x + C / 2} y={y + 28} textAnchor="middle" fontSize={11} fill="var(--text)">
                      {a ? ARROW[a] : "·"}
                    </text>
                    <text x={x + C / 2} y={y + C - 3} textAnchor="middle" fontSize={7} fill="var(--muted)" className="font-mono">
                      {f2(occ[i])}
                    </text>
                    {r === p.start[0] && c === p.start[1] && (
                      <text x={x + 3} y={y + 9} fontSize={7} fill="var(--accent)" className="font-mono">
                        S
                      </text>
                    )}
                  </g>
                );
              }),
            )}
          </svg>
          <figcaption className="mt-1 text-[12px] text-muted">
            {t(
              "Each cell shows V(s) from the value LP (red where it differs from value iteration), the action with a nonzero visit count, and at the bottom Σₐ x(s, a), the discounted visits; darker means more visits, dashed means none. Click a cell to see its constraints.",
              "每格显示价值线性规划得到的 V(s)（与价值迭代不同时为红色）、访问次数非零的动作，底部是 Σₐ x(s, a)，即折扣访问次数；颜色越深访问越多，虚线表示没有访问。点击格子查看它的约束。",
            )}
          </figcaption>
        </figure>
        <div className="min-w-0 space-y-2">
          <p className="font-mono text-xs">{t(`constraints of state ${name(st)}: V(s) ≥ Q(s, a)`, `状态 ${name(st)} 的约束：V(s) ≥ Q(s, a)`)}</p>
          <table className="font-mono text-xs">
            <thead>
              <tr className="text-left text-muted">
                <th className="pr-3 font-normal">{t("action a", "动作 a")}</th>
                <th className="pr-3 font-normal">Q(s, a)</th>
                <th className="pr-3 font-normal">{t("slack V(s) − Q(s, a)", "松弛 V(s) − Q(s, a)")}</th>
                <th className="font-normal">x(s, a)</th>
              </tr>
            </thead>
            <tbody>
              {ACTIONS.map((a, k) => (
                <tr key={a} className={`border-t border-line ${tightHere.includes(a) ? "text-accent" : ""}`}>
                  <td className="pr-3">
                    {ARROW[a]} {tb(ACT_NAMES[a])}
                  </td>
                  <td className="pr-3">{f4(res.V[st.r][st.c] - res.slack[sel][k])}</td>
                  <td className="pr-3">{Math.abs(res.slack[sel][k]) < 1e-7 ? t("0 (tight)", "0（紧）") : f4(res.slack[sel][k])}</td>
                  <td>{f3(res.x[sel][k])}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <table className="font-mono text-xs">
            <tbody>
              <tr>
                <td className="pr-3 text-muted">{t("value LP", "价值线性规划")}</td>
                <td>{t(`${res.primalSize.rows} constraints, ${res.primalSize.cols} variables, ${res.primalPivots.phase1} + ${res.primalPivots.phase2} pivots`, `${res.primalSize.rows} 个约束，${res.primalSize.cols} 个变量，${res.primalPivots.phase1} + ${res.primalPivots.phase2} 次转轴`)}</td>
              </tr>
              <tr className="border-t border-line">
                <td className="pr-3 text-muted">{t("visit-count LP", "访问次数线性规划")}</td>
                <td>{t(`${res.dualSize.rows} constraints, ${res.dualSize.cols} variables, ${res.dualPivots.phase1} + ${res.dualPivots.phase2} pivots`, `${res.dualSize.rows} 个约束，${res.dualSize.cols} 个变量，${res.dualPivots.phase1} + ${res.dualPivots.phase2} 次转轴`)}</td>
              </tr>
              <tr className="border-t border-line">
                <td className="pr-3 text-muted">{t("objectives Σ μV and Σ r x", "目标值 Σ μV 与 Σ r x")}</td>
                <td>
                  {f4(res.primalObjective)} = {f4(res.dualObjective)}
                </td>
              </tr>
              <tr className="border-t border-line">
                <td className="pr-3 text-muted">{t("value iteration to 10⁻⁶", "价值迭代到 10⁻⁶")}</td>
                <td>{t(`${sweeps} sweeps`, `${sweeps} 轮`)}</td>
              </tr>
              <tr className="border-t border-line">
                <td className="pr-3 text-muted">{t("largest |V_LP − V_VI|", "线性规划与价值迭代之差的最大绝对值")}</td>
                <td className={wrong.length ? "text-err" : ""}>{maxDiff(res.V, vi.V) < 1e-7 ? "< 10⁻⁷" : f4(maxDiff(res.V, vi.V))}</td>
              </tr>
            </tbody>
          </table>
          <p className="text-sm">
            {wrong.length
              ? t(
                  `With weight only on S, the objective only cares about V(S) and the values S depends on. ${unvisited} states get no visits under the optimal policy from S, and ${wrong.length} values are left too high: any value that satisfies every constraint is allowed there, and V(S) = ${f4(res.V[p.start[0]][p.start[1]])} is still right.`,
                  `只在 S 上有权重时，目标函数只关心 V(S) 和 S 所依赖的那些值。从 S 出发按最优策略，有 ${unvisited} 个状态得不到访问，有 ${wrong.length} 个值偏高：在那里任何满足全部约束的值都可以，而 V(S) = ${f4(res.V[p.start[0]][p.start[1]])} 仍然正确。`,
                )
              : t(
                  `Every value matches value iteration. In each state at least one constraint is tight (slack 0): that action is optimal, and exactly one action per state has a nonzero visit count, so the basic solution of the visit-count LP is a deterministic policy.${unvisited ? ` ${unvisited} states get no visits from S here, yet their values happen to come out right; with these weights the LP does not guarantee it.` : ""}`,
                  `每个值都与价值迭代一致。每个状态至少有一个约束是紧的（松弛为 0）：那个动作是最优的；每个状态恰有一个动作的访问次数非零，所以访问次数线性规划的基本解就是一个确定性策略。${unvisited ? `这里有 ${unvisited} 个状态从 S 出发得不到访问，但它们的值碰巧是对的；在这种权重下线性规划并不保证这一点。` : ""}`,
                )}
          </p>
        </div>
      </div>
    </div>
  );
}

/** The LP against value iteration over discount factors. */
export function MdpLpTable() {
  const { t, tb } = useT();
  return (
    <div className="space-y-2" data-mdplp-table={LP_RECORDED.map((r) => `${r[0]}${r[1]}:${r[4]}/${r[5]}/${r[6]}`).join(" ")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("grid", "网格")}</th>
              <th className="pr-3 font-normal">γ</th>
              <th className="pr-3 font-normal">{t("states", "状态数")}</th>
              <th className="pr-3 font-normal">{t("constraints", "约束数")}</th>
              <th className="pr-3 font-normal">{t("value-LP pivots", "价值线性规划转轴")}</th>
              <th className="pr-3 font-normal">{t("visit-LP pivots", "访问线性规划转轴")}</th>
              <th className="font-normal">{t("VI sweeps to 10⁻⁶", "价值迭代到 10⁻⁶ 的轮数")}</th>
            </tr>
          </thead>
          <tbody>
            {LP_RECORDED.map((r) => (
              <tr key={`${r[0]}${r[1]}`} className="border-t border-line">
                <td className="pr-3">{r[1] === 0.5 ? tb(PRESET_NAMES[r[0]]) : ""}</td>
                <td className="pr-3">{r[1]}</td>
                <td className="pr-3">{r[2]}</td>
                <td className="pr-3">{r[3]}</td>
                <td className="pr-3">{r[4]}</td>
                <td className="pr-3">{r[5]}</td>
                <td>{r[6]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("pivots count both phases of the simplex method with Bland's rule; every LP's values agree with value iteration run to 10⁻¹⁰ within 10⁻⁸", "转轴次数包括单纯形法（使用 Bland 规则）的两个阶段；每个线性规划的值都与运行到 10⁻¹⁰ 的价值迭代相差不到 10⁻⁸")}</p>
      <p className="text-sm">
        {t(
          "Value iteration's sweeps grow as γ approaches 1, because errors shrink by a factor of γ per sweep: on the safe detour, 19 sweeps at γ = 0.5 become 169 at 0.99. The simplex method does not iterate toward the answer; it moves between corners of the feasible region and stops at an exact one, so its pivot count does not climb with γ (75 to 80 for the visit-count LP on the same grid). The visit-count LP has one row per state instead of one per state and action, which makes it the cheaper of the two here. Pivot counts depend on the pivoting rule, and Bland's rule is chosen to prevent cycling, not for speed. In the worst case the simplex method can need exponentially many pivots, while each value-iteration sweep is cheap and easy to parallelise, so neither wins everywhere.",
          "价值迭代的轮数随 γ 接近 1 而增长，因为误差每轮只缩小为原来的 γ 倍：在安全绕行上，γ = 0.5 时的 19 轮在 0.99 时变成 169 轮。单纯形法并不是逐步逼近答案；它在可行域的顶点之间移动，停在一个精确的顶点上，所以转轴次数不会随 γ 上升（同一网格上访问次数线性规划为 75 到 80 次）。访问次数线性规划每个状态一行，而不是每个状态和动作一行，所以在这里两者中它更便宜。转轴次数取决于转轴规则，选 Bland 规则是为了防止循环，而不是为了速度。最坏情况下单纯形法可能需要指数多次转轴，而价值迭代每一轮都便宜且容易并行，所以没有谁处处占优。",
        )}
      </p>
    </div>
  );
}

/** MDPs as linear programs. */
export function MdpLpLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const r9 = LP_RECORDED.find((r) => r[0] === "riskyShortcut" && r[1] === 0.9)!;
  const r99 = LP_RECORDED.find((r) => r[0] === "riskyShortcut" && r[1] === 0.99)!;
  const ratio = r99[5] / r9[5];
  return (
    <div className="space-y-3" data-mdplp-lab>
      <h3 className="font-medium">{t("Solving an MDP as a linear program", "把马尔可夫决策过程当作线性规划（linear programming）求解")}</h3>
      <p className="text-sm">
        {t(
          "V* is the smallest function that satisfies V(s) ≥ Q(s, a) for every state and action, so it is the solution of a linear program: minimise Σ μ(s)V(s) subject to V(s) ≥ Σ P(s′|s, a)[R + γV(s′)], one inequality per state and action. With μ(s) > 0 everywhere, pushing the sum down forces each V(s) onto its largest Q(s, a), which is exactly the Bellman optimality equation. The LP dual has a variable x(s, a) ≥ 0 per state and action and one equality per state, Σₐ x(s′, a) − γ Σ P(s′|s, a) x(s, a) = μ(s′): x(s, a) is the discounted number of times action a is taken in s, and the dual maximises total expected reward. Both are solved here by the two-phase simplex method, and each one's shadow prices reproduce the other's solution.",
          "V* 是满足所有状态和动作的 V(s) ≥ Q(s, a) 的最小函数，所以它是一个线性规划的解：在约束 V(s) ≥ Σ P(s′|s, a)[R + γV(s′)]（每个状态和动作一条不等式）下最小化 Σ μ(s)V(s)。当处处 μ(s) > 0 时，把总和压低会迫使每个 V(s) 落在它最大的 Q(s, a) 上，这正是贝尔曼最优方程（Bellman optimality equation）。线性规划的对偶问题（dual）对每个状态和动作有一个变量 x(s, a) ≥ 0，对每个状态有一条等式 Σₐ x(s′, a) − γ Σ P(s′|s, a) x(s, a) = μ(s′)：x(s, a) 是在 s 中采取动作 a 的折扣次数，对偶问题最大化总期望奖励。这里两者都用两阶段单纯形法（simplex method）求解，每一个的影子价格（shadow price）都重现另一个的解。",
        )}
      </p>
      <MdpLpExplorer />
      <Predict
        question={{
          en: `Risky shortcut grid. Raising γ from 0.9 to 0.99 makes value iteration need ${r99[6]} sweeps instead of ${r9[6]} to get within 10⁻⁶. What happens to the simplex pivots of the visit-count LP (${r9[5]} at γ = 0.9)?`,
          zh: `危险捷径网格。把 γ 从 0.9 提高到 0.99，价值迭代要达到 10⁻⁶ 以内需要 ${r99[6]} 轮而不是 ${r9[6]} 轮。访问次数线性规划的单纯形转轴次数（γ = 0.9 时为 ${r9[5]}）会怎样？`,
        }}
        options={[
          { en: "They more than double too", zh: "也会增加一倍以上" },
          { en: "They stay about the same", zh: "基本不变" },
          { en: "They fall to about half", zh: "降到大约一半" },
        ]}
        answer={ratio > 2 ? 0 : ratio < 0.6 ? 2 : 1}
        explanation={{
          en: `About the same: ${r99[5]} pivots instead of ${r9[5]}. Value iteration contracts errors by γ per sweep, so it slows down as γ → 1. The simplex method walks between corners of the feasible region and ends at an exact optimum; γ changes the numbers in the constraints, not how many corners lie on the way.`,
          zh: `基本不变：${r99[5]} 次转轴而不是 ${r9[5]} 次。价值迭代每轮把误差缩小为 γ 倍，所以 γ → 1 时会变慢。单纯形法在可行域的顶点之间走，停在精确的最优点；γ 改变的是约束中的数字，而不是途中有多少个顶点。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <MdpLpTable />}
    </div>
  );
}
