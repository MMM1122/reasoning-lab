"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { GAMES, GAMES_3X3, distanceToEquilibrium, fictitiousPlay, iteratedElimination, mixedNash, type EliminationStep, type NormalFormGame } from "@/lib/algorithms/games";

export const DYN_GAMES: Record<string, { game: NormalFormGame; name: [string, string] }> = {
  solvable: { game: GAMES_3X3.solvable, name: ["3 × 3, solvable by dominance", "3 × 3，可用占优求解"] },
  prisoners: { game: GAMES.prisoners, name: ["Prisoner's Dilemma", "囚徒困境"] },
  pennies: { game: GAMES.pennies, name: ["Matching Pennies", "猜硬币"] },
  coordination: { game: GAMES.coordination, name: ["Coordination Game", "协调博弈"] },
  rps: { game: GAMES_3X3.rps, name: ["Rock-paper-scissors", "石头剪刀布"] },
  cyclic: { game: GAMES_3X3.cyclic, name: ["3 × 3 cyclic game", "3 × 3 循环博弈"] },
};
const ACTION_ZH: Record<string, string> = { Up: "上", Middle: "中", Down: "下", Left: "左", Centre: "中", Right: "右", Cooperate: "合作", Defect: "背叛", Heads: "正面", Tails: "反面", Rock: "石头", Paper: "布", Scissors: "剪刀", A: "甲", B: "乙", C: "丙" };
const ROUNDS = 2000;
const COLOURS = ["var(--series-1)", "var(--series-2)", "var(--series-3)"];

function useAct() {
  const { t } = useT();
  return (a: string) => t(a, `${ACTION_ZH[a] ?? a}（${a}）`);
}

/** Iterated elimination of dominated strategies, and fictitious play, on small games. */
export function DominanceLab() {
  const { t } = useT();
  const [id, setId] = useState("solvable");
  const [step, setStep] = useState(0);
  const [elimRevealed, setElimRevealed] = useState(false);
  const [fpRevealed, setFpRevealed] = useState(false);
  const g = DYN_GAMES[id].game;
  const elim = useMemo(() => iteratedElimination(g), [g]);
  const solv = useMemo(() => iteratedElimination(GAMES_3X3.solvable), []);
  const solvCell = solv.rows.length === 1 && solv.cols.length === 1 ? solv.rows[0] : -1;
  const cyc = useMemo(() => fictitiousPlay(GAMES_3X3.cyclic, 5000), []);
  const cycDist = [999, 4999].map((i) => distanceToEquilibrium(GAMES_3X3.cyclic, cyc[i]));
  const shown = Math.min(step, elim.steps.length);
  return (
    <div className="space-y-4" data-dominance={id}>
      <p className="text-sm">
        {t(
          "Two ways of reasoning about what players will do without computing an equilibrium directly. Iterated elimination removes, one at a time, actions that are strictly dominated: some other action of the same player does better against every action the opponent still has. A rational player never plays such an action, and if each knows the other is rational the removal can be repeated. Fictitious play is a learning rule instead: each round, each player best-responds to how often the other has played each action so far.",
          "两种不直接计算均衡、推断玩家会怎么做的方法。重复剔除（iterated elimination）一次去掉一个严格劣势的动作：同一玩家的某个其他动作在对手剩下的每个动作下都更好。理性的玩家从不选这样的动作；如果双方都知道对方理性，剔除就可以一再进行。虚拟博弈（fictitious play）则是一种学习规则：每一轮，每个玩家都对对方到目前为止各动作出现的频率做最佳应对。",
        )}
      </p>
      <label className="flex min-w-0 max-w-full items-center gap-2 text-sm">
        {t("Game", "博弈")}
        <select
          className={`${selectClass} max-w-full`}
          value={id}
          onChange={(e) => {
            setId(e.target.value);
            setStep(0);
          }}
        >
          {Object.entries(DYN_GAMES).map(([k, v]) => (
            <option key={k} value={k}>
              {t(v.name[0], v.name[1])}
            </option>
          ))}
        </select>
      </label>
      <div className="space-y-2 border-t border-line pt-3" data-dominance-elim>
        <h3 className="font-medium">{t("Iterated elimination of strictly dominated strategies", "重复剔除严格劣势策略")}</h3>
        <Predict
          question={{ en: "In the 3 × 3 game solvable by dominance, which cell survives iterated elimination?", zh: "在可用占优求解的 3 × 3 博弈中，哪个格子能在重复剔除后留下？" }}
          options={[
            { en: "Up, Left", zh: "上、左" },
            { en: "Middle, Centre", zh: "中、中" },
            { en: "Down, Right", zh: "下、右" },
          ]}
          answer={solvCell === 0 && solv.cols[0] === 0 ? 0 : solvCell === 1 ? 1 : 2}
          explanation={{
            en: "Up, Left. Centre is removed first, even though Middle and Down score best against it: Right beats Centre for the column player in every row. Without Centre, Up beats Middle and Down, and then Left beats Right. Note that the cell with the largest payoffs, Down, Centre, is not where reasoning ends up.",
            zh: "上、左。首先去掉中列，尽管中行和下行在它下面得分最高：对列玩家来说，右列在每一行都胜过中列。去掉中列后，上行胜过中行和下行，接着左列胜过右列。注意收益最大的格子（下、中）并不是推理的落点。",
          }}
          onReveal={() => setElimRevealed(true)}
        />
        {elimRevealed && (
          <>
            {elim.steps.length > 0 && (
              <div className="w-56">
                <Slider label={t("steps shown", "显示的步数")} value={shown} min={0} max={elim.steps.length} onChange={setStep} />
              </div>
            )}
            <ElimView g={g} steps={elim.steps} shown={shown} />
          </>
        )}
      </div>
      <div className="space-y-2 border-t border-line pt-3" data-dominance-fp>
        <h3 className="font-medium">{t("Fictitious play", "虚拟博弈")}</h3>
        <Predict
          question={{ en: "In the 3 × 3 cyclic game (row wants to match, column wants to be one step ahead), do the empirical frequencies settle at the mixed equilibrium, 1/3 each?", zh: "在 3 × 3 循环博弈中（行玩家想匹配，列玩家想领先一步），经验频率会稳定在混合均衡（各 1/3）吗？" }}
          options={[
            { en: "Yes, as in Matching Pennies", zh: "会，像猜硬币那样" },
            { en: "No, they keep cycling", zh: "不会，它们一直循环" },
          ]}
          answer={cycDist[1] > 0.05 ? 1 : 0}
          explanation={{
            en: `No. After 1,000 rounds the frequencies are still ${cycDist[0].toFixed(2)} from the equilibrium, and after 5,000 rounds ${cycDist[1].toFixed(2)}: each player keeps chasing the other's recent play, and the frequencies swing round in cycles instead of settling. Fictitious play is known to converge in two-player zero-sum games such as Matching Pennies and rock-paper-scissors, but not in every game, and this one is not zero-sum.`,
            zh: `不会。1,000 轮后频率离均衡仍有 ${cycDist[0].toFixed(2)}，5,000 轮后为 ${cycDist[1].toFixed(2)}：每个玩家都在追逐对方最近的出招，频率一圈圈摆动而不稳定下来。已知虚拟博弈在猜硬币、石头剪刀布这样的两人零和博弈中会收敛，但并非在所有博弈中都收敛，而这个博弈不是零和的。`,
          }}
          onReveal={() => setFpRevealed(true)}
        />
        {fpRevealed && <FictitiousView id={id} />}
      </div>
    </div>
  );
}

export function ElimView({ g, steps, shown }: { g: NormalFormGame; steps: EliminationStep[]; shown: number }) {
  const { t } = useT();
  const act = useAct();
  const done = steps.slice(0, shown);
  const goneRows = new Set(done.filter((s) => s.player === "row").map((s) => s.removed));
  const goneCols = new Set(done.filter((s) => s.player === "col").map((s) => s.removed));
  return (
    <div className="space-y-2">
      <div className="max-w-full overflow-x-auto">
        <table className="border border-line font-mono text-[11.5px]" data-dominance-matrix={`${g.rowActions.length - goneRows.size}x${g.colActions.length - goneCols.size}`}>
          <thead className="bg-surface text-muted">
            <tr>
              <th className="px-2 py-1" />
              {g.colActions.map((c, j) => (
                <th key={j} className={`px-2 py-1 font-normal ${goneCols.has(j) ? "line-through opacity-40" : ""}`}>
                  {act(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {g.rowActions.map((r, i) => (
              <tr key={i} className="border-t border-line">
                <th className={`px-2 py-0.5 text-left font-normal text-muted ${goneRows.has(i) ? "line-through opacity-40" : ""}`}>{act(r)}</th>
                {g.colActions.map((_, j) => (
                  <td key={j} className={`px-2 py-0.5 text-center ${goneRows.has(i) || goneCols.has(j) ? "opacity-30" : ""}`}>
                    ({g.payoffs[i][j][0]}, {g.payoffs[i][j][1]})
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {steps.length === 0 ? (
        <p className="text-sm" data-dominance-steps="0">{t("No action is strictly dominated, so elimination removes nothing: this game has to be solved another way, for example by its mixed equilibrium.", "没有动作是严格劣势的，所以剔除什么也去不掉：这个博弈只能用别的方法求解，例如它的混合均衡。")}</p>
      ) : (
        <ol className="list-decimal space-y-1 pl-5 text-sm" data-dominance-steps={steps.length}>
          {done.map((s, k) => {
            const names = s.player === "row" ? g.rowActions : g.colActions;
            return (
              <li key={k}>
                {s.player === "row"
                  ? t(`Row player: ${names[s.by]} beats ${names[s.removed]} against every remaining column, so ${names[s.removed]} goes.`, `行玩家：${act(names[s.by])}在剩下的每一列下都胜过${act(names[s.removed])}，所以去掉${act(names[s.removed])}。`)
                  : t(`Column player: ${names[s.by]} beats ${names[s.removed]} against every remaining row, so ${names[s.removed]} goes.`, `列玩家：${act(names[s.by])}在剩下的每一行下都胜过${act(names[s.removed])}，所以去掉${act(names[s.removed])}。`)}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

export function FictitiousView({ id }: { id: string }) {
  const { t } = useT();
  const act = useAct();
  const g = DYN_GAMES[id].game;
  const fp = useMemo(() => fictitiousPlay(g, 5000), [g]);
  const data = useMemo(() => fp.filter((r) => r.round % 10 === 0 && r.round <= ROUNDS).map((r) => ({ round: r.round, ...Object.fromEntries(g.rowActions.map((_, i) => [`a${i}`, r.rowFreq[i]])) })), [fp, g]);
  const d = [99, 999, 4999].map((i) => distanceToEquilibrium(g, fp[i]));
  const eqs = mixedNash(g);
  return (
    <div className="space-y-2">
      <div className="h-56 border border-line bg-surface/50 p-2" data-dominance-fp-dist={d.map((x) => x.toFixed(3)).join("|")}>
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("Row player's action frequencies under fictitious play", "虚拟博弈下行玩家各动作的频率")} desc={t(`How often the row player has played each action after each round of fictitious play, for ${ROUNDS} rounds.` + CHART_KEYS.en, `虚拟博弈每一轮之后行玩家各动作的出现频率，共 ${ROUNDS} 轮。` + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="round" stroke="var(--muted)" fontSize={11} label={{ value: t("round", "轮"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} formatter={(v) => (typeof v === "number" ? v.toFixed(3) : String(v))} />
            <Legend wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
            {g.rowActions.map((a, i) => (
              <Line key={a} type="linear" dataKey={`a${i}`} name={act(a)} stroke={COLOURS[i]} strokeWidth={2} dot={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm">
        {t(
          `Largest gap between both players' frequencies and the nearest equilibrium: ${d[0].toFixed(3)} after 100 rounds, ${d[1].toFixed(3)} after 1,000 and ${d[2].toFixed(3)} after 5,000. The equilibria found by support enumeration: ${eqs.map((e) => `(${e.p.map((x) => x.toFixed(2)).join(", ")}) against (${e.q.map((x) => x.toFixed(2)).join(", ")})`).join("; ")}.`,
          `双方频率与最近均衡的最大差距：100 轮后 ${d[0].toFixed(3)}，1,000 轮后 ${d[1].toFixed(3)}，5,000 轮后 ${d[2].toFixed(3)}。支撑枚举找到的均衡：${eqs.map((e) => `(${e.p.map((x) => x.toFixed(2)).join(", ")}) 对 (${e.q.map((x) => x.toFixed(2)).join(", ")})`).join("；")}。`,
        )}
      </p>
    </div>
  );
}
