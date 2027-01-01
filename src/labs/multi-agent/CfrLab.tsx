"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { cfr, CFR_ALGOS, CFR_CHECKPOINTS, CFR_ITERATIONS, CFR_TABLE_T, INFOSETS, KUHN_VALUE, type CfrAlgo, type CfrRow } from "@/lib/algorithms/cfr";

/** cfrRows() (recomputed by a unit test). */
export const CFR_RECORDED: CfrRow[] = [
  { algo: "cfr", kind: "average", expl: [0.096209, 0.025675, 0.007269, 0.002318], value: -0.055546 },
  { algo: "cfr", kind: "current", expl: [0.190972, 0.228304, 0.21505, 0.1495], value: 0.034333 },
  { algo: "rmplus", kind: "average", expl: [0.098026, 0.01949, 0.003781, 0.001297], value: -0.055545 },
  { algo: "rmplus", kind: "current", expl: [0.168792, 0.141998, 0.046561, 0.061738], value: -0.050253 },
  { algo: "cfrplus", kind: "average", expl: [0.032687, 0.001194, 0.000087, 0.00001], value: -0.055556 },
  { algo: "cfrplus", kind: "current", expl: [0.038973, 0.040624, 0.019432, 0.008542], value: -0.055772 },
];

type T = (en: string, zh: string) => string;
export const algoLabel = (t: T, a: CfrAlgo) => (a === "cfr" ? "CFR" : a === "rmplus" ? t("CFR, regrets clipped at 0", "CFR，遗憾截断于 0") : "CFR+");
const kindLabel = (t: T, k: "average" | "current") => (k === "average" ? t("average strategy", "平均策略") : t("current strategy", "当前策略"));
const f = (x: number, d = 4) => x.toFixed(d);
const HISTORY_NAMES: Record<string, { en: string; zh: string; who: 1 | 2 }> = {
  "": { en: "first to act", zh: "先行动", who: 1 },
  p: { en: "player 1 passed", zh: "玩家 1 过牌", who: 2 },
  b: { en: "facing a bet", zh: "面对下注", who: 2 },
  pb: { en: "passed, then facing a bet", zh: "过牌后面对下注", who: 1 },
};
/** equilibrium P(bet / call) at each information set, in terms of player 1's free α ∈ [0, 1/3] */
const EQUILIBRIUM: Record<string, string> = { J: "α", Q: "0", K: "3α", Jpb: "0", Qpb: "α + 1/3", Kpb: "1", Jp: "1/3", Qp: "0", Kp: "1", Jb: "0", Qb: "1/3", Kb: "1" };

/** Counterfactual regret minimization on Kuhn poker. */
export function CfrLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const plain = (k: "average" | "current") => CFR_RECORDED.find((r) => r.algo === "cfr" && r.kind === k)!;
  const cur = plain("current").expl;
  const answer = cur[cur.length - 1] > 0.5 * cur[0] ? 2 : cur[cur.length - 1] < 0.01 ? 0 : 1;
  return (
    <div className="space-y-3" data-cfr-lab>
      <h3 className="font-medium">{t("Counterfactual regret minimization: learning to bluff in Kuhn poker", "反事实遗憾最小化：在 Kuhn 扑克中学会诈唬")}</h3>
      <p className="text-sm">
        {t(
          "In a matrix game each player sees the whole situation. In poker a player sees only their own card, so a decision is made at an information set: every situation that looks the same to the player. Counterfactual regret minimization (CFR) runs regret matching at every information set at once. It walks the whole game tree with the current strategies, and at each information set asks how much better each action would have done than the strategy actually played there, weighting each situation by how likely the other player and chance were to lead to it (the counterfactual part: the player's own choices on the way are treated as if they had aimed for this point). The strategies it plays keep changing; their average converges to a Nash equilibrium in two-player zero-sum games.",
          "在矩阵博弈中，每个玩家都能看到全部情形。在扑克中，玩家只看到自己的牌，因此决策是在信息集（information set）上做出的：即所有在该玩家看来相同的情形。反事实遗憾最小化（counterfactual regret minimization，CFR）同时在每个信息集上运行遗憾匹配。它用当前策略遍历整棵博弈树，在每个信息集上问：每个动作比那里实际所玩的策略好多少，并按对手和机会把局面带到这里的可能性给每种情形加权（这就是「反事实」：玩家自己在途中的选择被当作一直瞄准这里）。它所玩的策略不断变化；在二人零和博弈中，这些策略的平均收敛到纳什均衡。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `After Zinkevich, Johanson, Bowling and Piccione, "Regret minimization in games with incomplete information" (NeurIPS 2007); Kuhn poker from Kuhn, "A simplified two-person poker" (Contributions to the Theory of Games, 1950); CFR+ after Tammelin, "Solving large imperfect information games using CFR+" (2014). Cards J < Q < K, one each, ante 1, bets of 1; twelve information sets with two actions each. Every iteration traverses all six deals exactly, so the runs involve no randomness. Exploitability: the mean of what a best response to each player's strategy earns above the game's value (player 1's value is −1/18 ≈ ${f(KUHN_VALUE)}), in chips per hand, found by trying all 64 pure strategies of each player.`,
          `参照 Zinkevich、Johanson、Bowling 和 Piccione 的《Regret minimization in games with incomplete information》（NeurIPS 2007）；Kuhn 扑克出自 Kuhn 的《A simplified two-person poker》（Contributions to the Theory of Games，1950）；CFR+ 参照 Tammelin 的《Solving large imperfect information games using CFR+》（2014）。牌 J < Q < K，每人一张，底注 1，下注 1；共十二个信息集，每个有两个动作。每次迭代都精确遍历全部六种发牌，所以运行中没有随机性。可被利用度（exploitability）：对每个玩家策略的最佳应对比博弈值多赢多少的平均（玩家 1 的博弈值为 −1/18 ≈ ${f(KUHN_VALUE)}），单位为每手筹码，通过尝试每个玩家的全部 64 个纯策略求得。`,
        )}
      </p>
      <CfrExplorer />
      <Predict
        question={{
          en: `After ${CFR_TABLE_T[0]} iterations of plain CFR the average strategy is ${f(plain("average").expl[0])} chips per hand from an equilibrium, and the strategy it would play next is ${f(cur[0])}. By ${CFR_ITERATIONS.toLocaleString("en-US")} iterations the average is within ${f(plain("average").expl[3])}. What happens to the strategy it plays?`,
          zh: `普通 CFR 迭代 ${CFR_TABLE_T[0]} 次后，平均策略离均衡 ${f(plain("average").expl[0])} 筹码每手，它下一次要玩的策略离均衡 ${f(cur[0])}。到 ${CFR_ITERATIONS.toLocaleString("en-US")} 次迭代时，平均策略已在 ${f(plain("average").expl[3])} 以内。它所玩的策略会怎样？`,
        }}
        options={[
          { en: "It converges too, about as fast", zh: "它也收敛，速度差不多" },
          { en: "It converges, but more slowly", zh: "它收敛，但更慢" },
          { en: "It never settles", zh: "它始终不稳定" },
        ]}
        answer={answer}
        explanation={{
          en: `After ${CFR_ITERATIONS.toLocaleString("en-US")} iterations it is still ${f(cur[3])} from an equilibrium, no better than after ${CFR_TABLE_T[0]}. Each player's regret matching responds to what the other has been doing, so the two current strategies can keep chasing each other; the average smooths the chase out. Clipping regrets at 0 lets an action come back as soon as it starts doing well, instead of first working off a large negative regret, and CFR+ (clipping, alternating updates and later iterations weighted more) brings even its current strategy to ${f(CFR_RECORDED.find((r) => r.algo === "cfrplus" && r.kind === "current")!.expl[3])}.`,
          zh: `${CFR_ITERATIONS.toLocaleString("en-US")} 次迭代后它仍离均衡 ${f(cur[3])}，并不比 ${CFR_TABLE_T[0]} 次后更好。每个玩家的遗憾匹配都在回应对方一直以来的做法，所以双方的当前策略可能一直互相追逐；平均把这种追逐抹平。把遗憾截断于 0 让一个动作一开始表现好就能回来，而不必先抵消一大笔负遗憾；而 CFR+（截断、交替更新、后期迭代权重更大）甚至把它的当前策略带到了 ${f(CFR_RECORDED.find((r) => r.algo === "cfrplus" && r.kind === "current")!.expl[3])}。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <CfrTable />}
    </div>
  );
}

export function CfrExplorer({ initialAlgo = "cfr" as CfrAlgo, initialIndex = CFR_CHECKPOINTS.indexOf(100) }) {
  const { t } = useT();
  const [algo, setAlgo] = useState<CfrAlgo>(initialAlgo);
  const [i, setI] = useState(initialIndex);
  const snaps = useMemo(() => cfr(algo), [algo]);
  const s = snaps[i];
  const alpha = s.average.J[1];
  // log-log chart of exploitability
  const W = 320;
  const H = 150;
  const lx = (x: number) => 30 + ((W - 36) * Math.log10(x)) / Math.log10(CFR_ITERATIONS);
  const ly = (y: number) => 6 + ((H - 24) * (0 - Math.log10(Math.max(1e-6, y)))) / 6;
  const line = (k: "averageExpl" | "currentExpl") => snaps.map((x) => `${lx(x.t)},${ly(x[k])}`).join(" ");
  const who = (k: string) => HISTORY_NAMES[k.slice(1)].who;
  return (
    <div className="space-y-2 border border-line p-3" data-cfr={`${algo}|${s.t}|${f(s.averageExpl)}|${f(s.currentExpl)}|${alpha.toFixed(3)}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("CFR version", "CFR 版本")}</span>
          <select className={`${selectClass} max-w-full`} value={algo} onChange={(e) => setAlgo(e.target.value as CfrAlgo)}>
            {CFR_ALGOS.map((a) => (
              <option key={a} value={a}>
                {algoLabel(t, a)}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <Slider label={t("CFR iterations", "CFR 迭代次数")} value={i} min={0} max={CFR_CHECKPOINTS.length - 1} onChange={setI} format={(v) => CFR_CHECKPOINTS[v].toLocaleString("en-US")} />
        </div>
      </div>
      <div className="space-y-3">
        <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("information sets: regrets and strategies", "信息集：遗憾与策略")}>
          <table className="font-mono text-xs">
            <thead>
              <tr className="text-left align-bottom text-muted">
                <th className="min-w-36 pr-3 font-normal">{t("information set", "信息集")}</th>
                <th className="pr-3 font-normal">{t("regret pass / bet", "遗憾 过牌 / 下注")}</th>
                <th className="pr-3 font-normal">{t("current P(bet)", "当前 P(下注)")}</th>
                <th className="pr-3 font-normal">{t("average P(bet)", "平均 P(下注)")}</th>
                <th className="pr-3 font-normal">{t("equilibrium", "均衡")}</th>
              </tr>
            </thead>
            <tbody>
              {INFOSETS.map((k) => (
                <tr key={k} className="border-t border-line">
                  <td className="pr-3">
                    {t(`P${who(k)} ${k[0]}, ${HISTORY_NAMES[k.slice(1)].en}`, `玩家 ${who(k)} ${k[0]}，${HISTORY_NAMES[k.slice(1)].zh}`)}
                  </td>
                  <td className="whitespace-nowrap pr-3">
                    {f(s.regret[k][0], 3)} / {f(s.regret[k][1], 3)}
                  </td>
                  <td className="pr-3">{f(s.current[k][1], 3)}</td>
                  <td className="pr-3">{f(s.average[k][1], 3)}</td>
                  <td className="whitespace-nowrap pr-3">{EQUILIBRIUM[k]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <figure className="min-w-0 space-y-1">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[22rem]" role="img" aria-label={t("exploitability of the average and current strategies against iterations, both on log scales", "平均策略和当前策略的可被利用度随迭代次数的变化，两轴均为对数刻度")}>
            <rect x={30} y={6} width={W - 36} height={H - 24} fill="none" stroke="var(--border)" />
            {[0, -2, -4, -6].map((e) => (
              <g key={e}>
                <line x1={30} x2={W - 6} y1={ly(10 ** e)} y2={ly(10 ** e)} stroke="var(--border)" strokeDasharray="2 3" />
                <text x={26} y={ly(10 ** e) + 3} fontSize={8} textAnchor="end" fill="var(--muted)">
                  {`1e${e}`}
                </text>
              </g>
            ))}
            {[1, 10, 100, 1000, 10000].map((x) => (
              <text key={x} x={lx(x)} y={H - 6} fontSize={8} textAnchor={x === 1 ? "start" : x === 10000 ? "end" : "middle"} fill="var(--muted)">
                {x.toLocaleString("en-US")}
              </text>
            ))}
            <polyline points={line("averageExpl")} fill="none" stroke="var(--frontier)" strokeWidth={2} />
            <polyline points={line("currentExpl")} fill="none" stroke="var(--current)" strokeWidth={2} />
            <line x1={lx(s.t)} x2={lx(s.t)} y1={6} y2={H - 18} stroke="var(--text)" strokeDasharray="3 2" />
          </svg>
          <figcaption className="max-w-[22rem] font-mono text-[11px] text-muted">
            {t(
              `Blue: exploitability of the average strategy; amber: of the current strategy (the one played next); dashed: iteration ${s.t.toLocaleString("en-US")}. Both axes are logarithmic.`,
              `蓝色：平均策略的可被利用度；琥珀色：当前策略（下一次要玩的）的可被利用度；虚线：第 ${s.t.toLocaleString("en-US")} 次迭代。两轴均为对数刻度。`,
            )}
          </figcaption>
        </figure>
      </div>
      <p className="text-sm">
        {t(
          `After ${s.t.toLocaleString("en-US")} iterations of ${algoLabel(t, algo)}, the average strategy is ${f(s.averageExpl)} chips per hand from an equilibrium and the current one ${f(s.currentExpl)}. The average bluffs with the jack with probability α = ${alpha.toFixed(3)}; in every equilibrium player 1 bets the king with 3α = ${(3 * alpha).toFixed(3)} (the average: ${s.average.K[1].toFixed(3)}) and calls with the queen with α + 1/3 = ${(alpha + 1 / 3).toFixed(3)} (the average: ${s.average.Qpb[1].toFixed(3)}), while player 2's equilibrium strategy is the same in all of them.`,
          `${algoLabel(t, algo)} 迭代 ${s.t.toLocaleString("en-US")} 次后，平均策略离均衡 ${f(s.averageExpl)} 筹码每手，当前策略离均衡 ${f(s.currentExpl)}。平均策略拿 J 诈唬的概率为 α = ${alpha.toFixed(3)}；在每个均衡中，玩家 1 拿 K 下注的概率为 3α = ${(3 * alpha).toFixed(3)}（平均策略：${s.average.K[1].toFixed(3)}），拿 Q 跟注的概率为 α + 1/3 = ${(alpha + 1 / 3).toFixed(3)}（平均策略：${s.average.Qpb[1].toFixed(3)}），而玩家 2 的均衡策略在所有均衡中都相同。`,
        )}
      </p>
    </div>
  );
}

export function CfrTable({ rows = CFR_RECORDED }: { rows?: CfrRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  return (
    <div className="space-y-2" data-cfr-table={rows.map((r) => `${r.algo}/${r.kind}:${r.expl.join(",")}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("CFR exploitability table", "CFR 可被利用度表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-36`}>{t("version", "版本")}</th>
              <th className={`${head} min-w-36`}>{t("strategy", "策略")}</th>
              {CFR_TABLE_T.map((x) => (
                <th key={x} className={head}>
                  {t(`after ${x.toLocaleString("en-US")}`, `${x.toLocaleString("en-US")} 次后`)}
                </th>
              ))}
              <th className={head}>{t("value to player 1", "玩家 1 的值")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.algo + r.kind} className="border-t border-line">
                <td className="pr-3">{algoLabel(t, r.algo)}</td>
                <td className="pr-3">{kindLabel(t, r.kind)}</td>
                {r.expl.map((x, j) => (
                  <td key={j} className="pr-3">
                    {x.toFixed(6)}
                  </td>
                ))}
                <td className="pr-3">{r.value.toFixed(4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Exploitability in chips per hand after ${CFR_TABLE_T.map((x) => x.toLocaleString("en-US")).join(", ")} iterations, and player 1's winnings per hand when the last strategy plays itself (the game's value is ${f(KUHN_VALUE)}).`,
          `${CFR_TABLE_T.map((x) => x.toLocaleString("en-US")).join("、")} 次迭代后的可被利用度（筹码每手），以及最后的策略与自己对局时玩家 1 每手的收益（博弈值为 ${f(KUHN_VALUE)}）。`,
        )}
      </p>
      {rows.length === 6 && (
        <p className="text-sm">
          {t(
            `Every average strategy converges; CFR+ gets there fastest, to ${rows[4].expl[3].toFixed(6)} after ${CFR_ITERATIONS.toLocaleString("en-US")} iterations against ${rows[0].expl[3].toFixed(6)} for plain CFR. Plain CFR's current strategy never settles (${rows[1].expl.map((x) => x.toFixed(4)).join(", ")}), and even the value it earns against itself, ${rows[1].value.toFixed(4)}, is far from ${f(KUHN_VALUE)}. Clipping alone brings the current strategy to about ${rows[3].expl[3].toFixed(2)}, still not steadily falling; with CFR+ it reaches ${rows[5].expl[3].toFixed(4)}. Which of CFR+'s three changes matters most for the current strategy is not separated here beyond clipping.`,
            `每个平均策略都收敛；CFR+ 最快，${CFR_ITERATIONS.toLocaleString("en-US")} 次迭代后达到 ${rows[4].expl[3].toFixed(6)}，而普通 CFR 为 ${rows[0].expl[3].toFixed(6)}。普通 CFR 的当前策略始终不稳定（${rows[1].expl.map((x) => x.toFixed(4)).join("、")}），甚至它与自己对局的收益 ${rows[1].value.toFixed(4)} 也远离 ${f(KUHN_VALUE)}。仅截断遗憾就把当前策略带到约 ${rows[3].expl[3].toFixed(2)}，但仍不是稳定下降；用 CFR+ 则达到 ${rows[5].expl[3].toFixed(4)}。除截断外，这里没有分离 CFR+ 三项改动中哪一项对当前策略最重要。`,
          )}
        </p>
      )}
    </div>
  );
}
