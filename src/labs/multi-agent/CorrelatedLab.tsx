"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { buttonClass, selectClass } from "@/components/simulation/Controls";
import { bestCe, CE_GAMES, ceGame, ceTable, drawRecommendations, expectedPayoffs, incentiveChecks, isCorrelatedEq, normalize, productDist, type CeGameId, type Dist } from "@/lib/algorithms/correlated";
import { mixedNash, pureNash } from "@/lib/algorithms/games";

const ACTION_ZH: Record<string, string> = { Dare: "硬闯", Swerve: "避让", Go: "通行", Stop: "停下", Opera: "歌剧", Football: "足球", Cooperate: "合作", Defect: "背叛", Stag: "鹿", Hare: "兔", Heads: "正面", Tails: "反面" };
const f2 = (x: number) => x.toFixed(2);
const short = (x: number) => String(Number(x.toFixed(2)));
const DRAWS = 1000;

function useNames() {
  const { t } = useT();
  const act = (a: string) => t(a, `${ACTION_ZH[a] ?? a}（${a}）`);
  const game = (id: CeGameId) =>
    ({
      chicken: t("Chicken", "胆小鬼博弈（Chicken）"),
      intersection: t("Intersection", "十字路口（Intersection）"),
      battle: t("Battle of the sexes", "性别之战（Battle of the sexes）"),
      prisoners: t("Prisoner's Dilemma", "囚徒困境（Prisoner's Dilemma）"),
      stag: t("Stag Hunt", "猎鹿博弈（Stag Hunt）"),
      pennies: t("Matching Pennies", "匹配硬币（Matching Pennies）"),
    })[id];
  return { act, game };
}

const AUMANN: Dist = [
  [0, 1],
  [1, 1],
];

/** A joint recommendation distribution in, every incentive constraint checked out. */
export function CeExplorer({ initialGame = "chicken", initialWeights = AUMANN }: { initialGame?: CeGameId; initialWeights?: Dist }) {
  const { t } = useT();
  const { act, game: gameName } = useNames();
  const [id, setId] = useState<CeGameId>(initialGame);
  const [w, setW] = useState<Dist>(initialWeights);
  const g = ceGame(id);
  const x = useMemo(() => normalize(w), [w]);
  const checks = incentiveChecks(g, x);
  const ok = isCorrelatedEq(g, x);
  const [pa, pb] = expectedPayoffs(g, x);
  const nashBest = Math.max(...mixedNash(g).map((e) => e.rowValue + e.colValue));
  const draws = drawRecommendations(g, x, DRAWS, 1);
  const presets: { label: string; w: () => Dist }[] = [
    { label: t("best total", "总收益最高"), w: () => bestCe(g).x },
    {
      label: t("a pure Nash equilibrium", "一个纯纳什均衡"),
      w: () => {
        const pn = pureNash(g)[0];
        return pn ? g.rowActions.map((_, i) => g.colActions.map((__, j) => (i === pn[0] && j === pn[1] ? 1 : 0))) : bestCe(g).x;
      },
    },
    { label: t("independent mixed Nash", "独立的混合纳什"), w: () => { const e = mixedNash(g).find((m) => !m.pure) ?? mixedNash(g)[0]; return productDist(e.p, e.q); } },
    { label: t("uniform", "均匀"), w: () => g.rowActions.map(() => g.colActions.map(() => 1)) },
  ];
  const broken = checks.find((c) => c.slack < -1e-9);
  return (
    <div className="space-y-2 border border-line p-3 text-sm" data-ce={`${id}|${x.flat().map((v) => v.toFixed(3)).join(",")}|${ok ? "ce" : "not"}|${f2(pa + pb)}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("game", "博弈")}</span>
          <select
            className={selectClass}
            value={id}
            onChange={(e) => {
              const nid = e.target.value as CeGameId;
              setId(nid);
              setW(ceGame(nid).rowActions.map(() => ceGame(nid).colActions.map(() => 1)));
            }}
          >
            {CE_GAMES.map((c) => (
              <option key={c.id} value={c.id}>
                {gameName(c.id)}
              </option>
            ))}
          </select>
        </label>
        {presets.map((p) => (
          <button key={p.label} className={buttonClass} onClick={() => setW(p.w())}>
            {p.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">{t("Each cell: row payoff, column payoff, and the weight the traffic light gives that pair of recommendations (weights are scaled to probabilities).", "每格：行玩家收益、列玩家收益，以及信号灯给这对推荐的权重（权重会缩放成概率）。")}</p>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr>
              <th className="p-1 text-left text-muted">{t("row \\ column", "行 \\ 列")}</th>
              {g.colActions.map((c) => (
                <th key={c} className="p-1 text-left font-normal">
                  {act(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {g.rowActions.map((r, i) => (
              <tr key={r}>
                <td className="p-1">{act(r)}</td>
                {g.colActions.map((c, j) => (
                  <td key={c} className="border border-line p-1">
                    <div>
                      {g.payoffs[i][j][0]}, {g.payoffs[i][j][1]}
                    </div>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        step="any"
                        className="w-16 rounded border border-line bg-surface px-1"
                        aria-label={t(`weight ${r} / ${c}`, `权重 ${ACTION_ZH[r] ?? r} / ${ACTION_ZH[c] ?? c}`)}
                        value={Number(w[i][j].toFixed(3))}
                        onChange={(e) => {
                          const v = Math.max(0, Number(e.target.value) || 0);
                          setW(w.map((row, a) => row.map((old, b) => (a === i && b === j ? v : old))));
                        }}
                      />
                      <span className="text-muted">p {f2(x[i][j])}</span>
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="space-y-1 font-mono text-xs">
        {checks.map((c, k) => {
          const mine = c.player === "row" ? g.rowActions : g.colActions;
          const theirs = c.player === "row" ? g.colActions : g.rowActions;
          const who = c.player === "row" ? t("row", "行玩家") : t("column", "列玩家");
          if (c.pTold === 0)
            return (
              <li key={k} className="text-muted">
                {t(`${who} is never told ${mine[c.told]}: no constraint`, `${who}从未被告知${act(mine[c.told])}：无约束`)}
              </li>
            );
          const belief = theirs.map((a, l) => `${act(a)} ${f2(c.belief[l])}`).join(", ");
          const holds = c.slack >= -1e-9;
          return (
            <li key={k} className={holds ? "" : "text-warning"}>
              {t(
                `${who} told ${mine[c.told]} (p ${f2(c.pTold)}) believes the other plays ${belief}; obeying earns ${f2(c.obey)}, switching to ${mine[c.alt]} ${f2(c.deviate)} ${holds ? "✓" : "✗"}`,
                `${who}被告知${act(mine[c.told])}（p ${f2(c.pTold)}），相信对方：${belief}；服从得 ${f2(c.obey)}，改为${act(mine[c.alt])}得 ${f2(c.deviate)} ${holds ? "✓" : "✗"}`,
              )}
            </li>
          );
        })}
      </ul>
      <p className="font-mono text-xs">
        {t(`expected payoffs: row ${f2(pa)}, column ${f2(pb)}, total ${f2(pa + pb)} (best Nash equilibrium total ${f2(nashBest)})`, `期望收益：行 ${f2(pa)}，列 ${f2(pb)}，合计 ${f2(pa + pb)}（最好的纳什均衡合计 ${f2(nashBest)}）`)}
      </p>
      <p className={ok ? "text-solution" : "text-warning"}>
        {ok
          ? t("A correlated equilibrium: whatever a player is told, obeying is a best response given what that tells them about the other's recommendation.", "这是相关均衡：无论玩家被告知什么，结合这条推荐透露的对方信息，服从都是最优反应。")
          : broken &&
            t(
              `Not a correlated equilibrium: the ${broken.player === "row" ? "row" : "column"} player told ${(broken.player === "row" ? g.rowActions : g.colActions)[broken.told]} would rather play ${(broken.player === "row" ? g.rowActions : g.colActions)[broken.alt]}.`,
              `不是相关均衡：被告知${act((broken.player === "row" ? g.rowActions : g.colActions)[broken.told])}的${broken.player === "row" ? "行玩家" : "列玩家"}更愿意改为${act((broken.player === "row" ? g.rowActions : g.colActions)[broken.alt])}。`,
            )}
      </p>
      <p className="font-mono text-xs text-muted">
        {t(
          `the traffic light, seed 1: first draws ${draws.first.map(([i, j]) => `(${g.rowActions[i]}, ${g.colActions[j]})`).join(" ")}; average payoffs over ${DRAWS.toLocaleString()} draws ${f2(draws.avg[0])} and ${f2(draws.avg[1])}`,
          `信号灯，种子 1：前几次抽取 ${draws.first.map(([i, j]) => `${ACTION_ZH[g.rowActions[i]] ?? g.rowActions[i]}/${ACTION_ZH[g.colActions[j]] ?? g.colActions[j]}`).join(" ")}；${DRAWS.toLocaleString()} 次抽取的平均收益 ${f2(draws.avg[0])} 和 ${f2(draws.avg[1])}`,
        )}
      </p>
    </div>
  );
}

/** Best total payoff from pure Nash, any Nash and correlated equilibria, game by game. */
export function CeTable() {
  const { t } = useT();
  const { game } = useNames();
  const rows = useMemo(() => ceTable(), []);
  return (
    <div className="space-y-2 overflow-x-auto" data-ce-table={rows.map((r) => `${r.id}:${r.bestPure === null ? "-" : short(r.bestPure)}/${short(r.bestNash)}/${short(r.bestCe)}/${r.vertices}`).join(";")}>
      <table className="w-full font-mono text-xs">
        <thead>
          <tr className="text-left text-muted">
            <th className="p-1 font-normal">{t("game", "博弈")}</th>
            <th className="p-1 font-normal">{t("best pure Nash", "最好的纯纳什")}</th>
            <th className="p-1 font-normal">{t("best Nash", "最好的纳什")}</th>
            <th className="p-1 font-normal">{t("best correlated", "最好的相关均衡")}</th>
            <th className="p-1 font-normal">{t("vertices", "顶点数")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={`border-t border-line ${r.bestCe > r.bestNash + 1e-9 ? "text-solution" : ""}`}>
              <td className="p-1">{game(r.id)}</td>
              <td className="p-1">{r.bestPure === null ? "–" : short(r.bestPure)}</td>
              <td className="p-1">{short(r.bestNash)}</td>
              <td className="p-1">{short(r.bestCe)}</td>
              <td className="p-1">{r.vertices}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm">
        {t(
          "Totals are the two players' expected payoffs added up. Only Chicken gains: its best cell, both swerving (6, 6), is not an equilibrium, but a light that sends both players to Swerve half the time and splits the rest between the two pure equilibria keeps both willing to obey, for a total of 10.5 against 9.33 for the best Nash equilibrium. In the intersection and the battle of the sexes the best totals already sit at pure equilibria, so a light can only coordinate on them, which removes the collisions and miscoordination of the mixed equilibrium but cannot add to the best Nash total. In the Prisoner's Dilemma and Matching Pennies the correlated equilibrium is unique and equals the Nash equilibrium. A correlated equilibrium is never worse than the best Nash equilibrium, because every Nash equilibrium, pure or mixed, is a correlated equilibrium whose recommendations happen to be independent.",
          "合计指两名玩家期望收益相加。只有胆小鬼博弈有提升：它最好的格子“双方都避让”（6, 6）不是均衡，但让信号灯一半时间让双方都避让、其余时间在两个纯均衡之间平分，就能让双方都愿意服从，合计 10.5，而最好的纳什均衡只有 9.33。在十字路口和性别之战中，最好的合计本来就在纯均衡上，信号灯只能在它们之间协调：这消除了混合均衡中的相撞和错配，但无法超过最好的纳什合计。在囚徒困境和匹配硬币中，相关均衡唯一且等于纳什均衡。相关均衡永远不比最好的纳什均衡差，因为每个纳什均衡（纯的或混合的）都是推荐恰好相互独立的相关均衡。",
        )}
      </p>
    </div>
  );
}

export function CorrelatedLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="space-y-3" data-ce-lab>
      <h3 className="font-medium">{t("Correlated equilibria: a traffic light that only gives advice", "相关均衡（correlated equilibrium）：只给建议的信号灯")}</h3>
      <p className="text-sm">
        {t(
          "A mediator draws a pair of recommendations from a distribution that everyone knows, then tells each player only their own. Nobody is forced to obey. The distribution is a correlated equilibrium when, for every recommendation a player can receive, obeying is a best response given what that recommendation reveals about the other player's. Each check is linear in the probabilities, so the correlated equilibria form a polytope, and the one with the highest total payoff is found by enumerating its vertices.",
          "调解者从一个人人都知道的分布中抽出一对推荐，然后只把各自的那一条告诉每位玩家。没有人被强迫服从。若对每条玩家可能收到的推荐，结合这条推荐透露的对方推荐信息，服从都是最优反应，这个分布就是相关均衡。每条检查对概率都是线性的，所以相关均衡构成一个多面体（polytope），总收益最高的那个可以通过枚举顶点（vertex）找到。",
        )}
      </p>
      <Predict
        question={{
          en: "Across Chicken, the intersection, the battle of the sexes, the Prisoner's Dilemma, the Stag Hunt and Matching Pennies, in which games can a traffic light reach a higher total payoff than every Nash equilibrium?",
          zh: "在胆小鬼博弈、十字路口、性别之战、囚徒困境、猎鹿博弈和匹配硬币中，在哪些博弈里信号灯能达到比所有纳什均衡都高的总收益？",
        }}
        options={[
          { en: "Every game with two pure equilibria", zh: "每个有两个纯均衡的博弈" },
          { en: "Only Chicken", zh: "只有胆小鬼博弈" },
          { en: "Chicken and the intersection", zh: "胆小鬼博弈和十字路口" },
          { en: "None: advice that nobody must follow cannot beat Nash", zh: "没有：没人必须遵守的建议无法胜过纳什" },
        ]}
        answer={1}
        onReveal={() => setRevealed(true)}
        explanation={{
          en: "Only Chicken: 10.5 against 9.33. A light gains only when a cell that is not an equilibrium, here both swerving, can be mixed in while a player told Swerve still believes the other may dare often enough to make swerving worth it. In the intersection and the battle of the sexes no cell beats the pure equilibria's totals, and in the Stag Hunt the best cell already is an equilibrium.",
          zh: "只有胆小鬼博弈：10.5 对 9.33。只有当一个不是均衡的格子（这里是双方都避让）可以掺进来，同时被告知避让的玩家仍认为对方硬闯的可能足够大、使避让值得时，信号灯才有提升。在十字路口和性别之战中没有格子的合计超过纯均衡，而在猎鹿博弈中最好的格子本身就是均衡。",
        }}
      />
      {revealed && (
        <>
          <CeExplorer />
          <CeTable />
        </>
      )}
    </div>
  );
}
