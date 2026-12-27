"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { bestNashLeader, commitmentCurve, optimalCommitment, pureCommitment, respond, STACKELBERG_GAMES, stackelbergTable } from "@/lib/algorithms/stackelberg";

const ZH: Record<string, string> = {
  Up: "上",
  Down: "下",
  Left: "左",
  Right: "右",
  "Guard T1": "守 T1",
  "Guard T2": "守 T2",
  "Attack T1": "攻 T1",
  "Attack T2": "攻 T2",
  Dare: "硬闯",
  Swerve: "让路",
  Cooperate: "合作",
  Defect: "背叛",
  Heads: "正面",
  Tails: "反面",
};
const f2 = (x: number) => (Math.abs(x) < 5e-10 ? 0 : x).toFixed(2);

function useNames() {
  const { t } = useT();
  return {
    act: (a: string) => t(a, ZH[a] ?? a),
    game: (id: string) =>
      ({
        commit: t("commitment pays", "承诺有利"),
        security: t("guarding two targets", "守护两个目标"),
        chicken: t("Chicken", "胆小鬼博弈"),
        prisoners: t("Prisoner's Dilemma", "囚徒困境"),
        pennies: t("Matching Pennies", "猜硬币"),
      })[id] ?? id,
  };
}

/** Pick a game and a commitment, and see the follower's response and the leader's payoff. */
export function StackelbergExplorer({ initial = "commit", initialP = 0.5 }: { initial?: string; initialP?: number }) {
  const { t } = useT();
  const names = useNames();
  const [id, setId] = useState(initial);
  const [p, setP] = useState(initialP);
  const g = STACKELBERG_GAMES.find((x) => x.id === id)!.game;
  const r = respond(g, p);
  // a few breakpoints and 101 points: cheap enough to recompute on every render
  const opt = optimalCommitment(g);
  const nash = bestNashLeader(g);
  const data = commitmentCurve(g).map((d) => ({ p: d.p, leader: d.leader }));
  const [r0, r1] = g.rowActions.map(names.act);
  return (
    <div className="space-y-2 border border-line p-3" data-stack={`${id}|${p.toFixed(2)}|${r.response}|${f2(r.leader)}|${f2(opt.p)}|${f2(opt.leader)}|${f2(nash)}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("game", "博弈")}</span>
          <select className={selectClass} value={id} onChange={(e) => setId(e.target.value)}>
            {STACKELBERG_GAMES.map((x) => (
              <option key={x.id} value={x.id}>
                {names.game(x.id)}
              </option>
            ))}
          </select>
        </label>
        <div className="w-60">
          <Slider label={t(`leader plays ${g.rowActions[0]} with probability`, `领导者选 ${ZH[g.rowActions[0]]} 的概率`)} value={p} min={0} max={1} step={0.01} onChange={setP} />
        </div>
      </div>
      <table className="font-mono text-xs">
        <thead>
          <tr className="text-muted">
            <th className="pr-3 text-left font-normal">{t("leader \\ follower", "领导者 \\ 跟随者")}</th>
            {g.colActions.map((c, j) => (
              <th key={c} className={`pr-3 text-left font-normal ${j === r.response ? "text-accent" : ""}`}>
                {names.act(c)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {g.rowActions.map((a, i) => (
            <tr key={a} className="border-t border-line">
              <td className="pr-3">{names.act(a)}</td>
              {g.colActions.map((c, j) => (
                <td key={c} className="pr-3">
                  {g.payoffs[i][j][0]}, {g.payoffs[i][j][1]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="font-mono text-[11px] text-muted">{t("each cell: leader's payoff, follower's payoff", "每格：领导者收益，跟随者收益")}</p>
      <p className="text-sm">
        {t(
          `Committing to ${r0} with probability ${p.toFixed(2)} and ${r1} otherwise, the follower's best reply is ${names.act(g.colActions[r.response])} (it gets ${f2(r.follower)}), and the leader gets ${f2(r.leader)}. The best commitment is p = ${f2(opt.p)}, worth ${f2(opt.leader)} to the leader, against ${f2(nash)} in the leader's best Nash equilibrium.`,
          `以 ${p.toFixed(2)} 的概率承诺 ${r0}、否则 ${r1}，跟随者的最佳回应是 ${names.act(g.colActions[r.response])}（得到 ${f2(r.follower)}），领导者得到 ${f2(r.leader)}。最佳承诺是 p = ${f2(opt.p)}，领导者得 ${f2(opt.leader)}，而在对领导者最好的纳什均衡中只得 ${f2(nash)}。`,
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">{t("leader's payoff for every commitment p (the follower's reply switches at the jumps)", "每个承诺 p 下领导者的收益（跳变处跟随者的回应改变）")}</p>
      <div className="h-56">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Leader payoff against commitment", "领导者收益与承诺")} desc={t("The leader's payoff when it commits to playing its first action with probability p and the follower best-responds; dashed lines mark the best commitment and the best Nash payoff." + CHART_KEYS.en, "领导者以概率 p 承诺第一个动作、跟随者作最佳回应时领导者的收益；虚线标出最佳承诺与最佳纳什收益。" + CHART_KEYS.zh)}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="p" type="number" domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tick={{ fontSize: 10, fill: "var(--muted)" }} />
            <YAxis tick={{ fontSize: 10, fill: "var(--muted)" }} width={36} />
            <Tooltip {...tooltipStyle} />
            <ReferenceLine x={opt.p} stroke="var(--accent)" strokeDasharray="4 3" />
            <ReferenceLine y={nash} stroke="var(--warning)" strokeDasharray="4 3" />
            <Line type="linear" dataKey="leader" name={t("leader payoff", "领导者收益")} stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** The leader's best Nash payoff against pure and mixed commitment, for each game. */
export function StackelbergTable() {
  const { t } = useT();
  const names = useNames();
  const rows = useMemo(() => stackelbergTable(), []);
  return (
    <div className="space-y-2" data-stack-table={rows.map((r) => `${r.id}:${f2(r.nash)}/${f2(r.pure.leader)}/${f2(r.mixed.leader)}@${f2(r.mixed.p)}`).join(";")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("game", "博弈")}</th>
              <th className="pr-3 font-normal">{t("best Nash", "最佳纳什")}</th>
              <th className="pr-3 font-normal">{t("pure commitment", "纯策略承诺")}</th>
              <th className="font-normal">{t("mixed commitment (p, reply)", "混合承诺（p，回应）")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const g = STACKELBERG_GAMES.find((x) => x.id === r.id)!.game;
              return (
                <tr key={r.id} className="border-t border-line">
                  <td className="pr-3">{names.game(r.id)}</td>
                  <td className="pr-3">{f2(r.nash)}</td>
                  <td className="pr-3">
                    {f2(r.pure.leader)} ({names.act(g.rowActions[r.pure.p === 1 ? 0 : 1])})
                  </td>
                  <td>
                    {f2(r.mixed.leader)} ({f2(r.mixed.p)}, {names.act(g.colActions[r.mixed.response])})
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("leader's payoff; p = probability of the leader's first action; ties in the follower's reply broken in the leader's favour", "领导者的收益；p = 领导者第一个动作的概率；跟随者回应中的平局按对领导者有利的方式打破")}</p>
      <p className="text-sm">
        {t(
          "Commitment never hurts: the leader could always announce its Nash strategy, and with ties broken its way the follower's reply is then at least as good for it. It helps most when the follower would otherwise play against the leader's interest. In the first game Up dominates Down, so Nash gives the leader 1; announcing Down makes the follower play Right (2), and announcing a 50–50 mix keeps Right a best reply while adding Up's 3 half the time (2.5). The defender guarding two targets also gains from mixing (−0.60 against −0.67 in the Nash equilibrium), which is the idea behind randomised patrol schedules. In zero-sum games like Matching Pennies, commitment equals the minimax value, the same as Nash; in Chicken the leader simply grabs its favourite pure equilibrium; in the Prisoner's Dilemma a dominant strategy leaves nothing to gain. The optimum sits exactly where the follower is indifferent, so in practice a leader commits a little inside it to make the follower's choice strict.",
          "承诺永远不会有害：领导者总可以宣布自己的纳什策略，而平局按对它有利的方式打破时，跟随者的回应至少一样好。当跟随者原本会做出违背领导者利益的选择时，承诺帮助最大。在第一个博弈中，上严格优于下，所以纳什均衡给领导者 1；宣布下使跟随者选右（2）；宣布五五开的混合策略则让右仍是最佳回应，同时一半时间得到上的 3（2.5）。守护两个目标的防守者也能从混合中获益（−0.60 对纳什均衡的 −0.67），这正是随机巡逻排班背后的想法。在像猜硬币这样的零和博弈中，承诺等于极小极大值，与纳什相同；在胆小鬼博弈中领导者直接拿下自己最喜欢的纯策略均衡；在囚徒困境中，占优策略使承诺无利可图。最优点恰好在跟随者无差异之处，所以在实践中领导者会稍微往里承诺一点，让跟随者的选择变得严格。",
        )}
      </p>
    </div>
  );
}

/** Stackelberg commitment: announcing a mixed strategy first. */
export function StackelbergLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const c = STACKELBERG_GAMES[0].game;
  const pure = pureCommitment(c);
  return (
    <div className="space-y-3" data-stack-lab>
      <h3 className="font-medium">{t("Stackelberg commitment: moving first with a mixed strategy", "斯塔克尔伯格（Stackelberg）承诺：用混合策略先行动")}</h3>
      <p className="text-sm">
        {t(
          "In a Nash equilibrium both players choose at once. Suppose instead the leader announces, and is bound by, a mixed strategy: play its first action with probability p. The follower sees p and best-responds; if several replies are equally good, it is assumed to pick the one the leader prefers. For each follower reply, the commitments that make it a best reply form an interval of p, and on that interval the leader's payoff is linear, so the best commitment is at an end of one of those intervals: at 0, at 1, or where the follower is indifferent between two replies. Checking those few points is exact; with more leader actions the same idea becomes one linear program per follower reply.",
          "在纳什均衡中，双方同时选择。假设改为领导者宣布并受约束于一个混合策略：以概率 p 选第一个动作。跟随者看到 p 后作最佳回应；若几个回应一样好，假定它选领导者偏好的那个。对跟随者的每个回应，使它成为最佳回应的承诺构成 p 的一个区间，而在该区间上领导者的收益是线性的，所以最佳承诺在某个区间的端点上：0、1，或跟随者在两个回应之间无差异的地方。检查这几个点就是精确的；领导者动作更多时，同样的想法变成对跟随者每个回应解一个线性规划。",
        )}
      </p>
      <StackelbergExplorer />
      <Predict
        question={{
          en: `In the first game the leader's Up strictly dominates Down, so the only Nash equilibrium gives it 1, and committing to Down gives it ${pure.leader}. Can committing to a mixed strategy ever leave a leader worse off than its best Nash equilibrium?`,
          zh: `在第一个博弈中，领导者的上严格优于下，所以唯一的纳什均衡给它 1，而承诺下给它 ${pure.leader}。承诺一个混合策略，会不会让领导者比它最好的纳什均衡更差？`,
        }}
        options={[
          { en: "Yes: revealing your strategy lets the follower exploit it", zh: "会：公开策略会让跟随者利用它" },
          { en: "Only in zero-sum games such as Matching Pennies", zh: "只在像猜硬币这样的零和博弈中会" },
          { en: "Never, when the follower breaks ties in the leader's favour", zh: "不会，只要跟随者在平局时选对领导者有利的回应" },
          { en: "Never, and committing always strictly helps", zh: "不会，而且承诺总是严格有利" },
        ]}
        answer={2}
        explanation={{
          en: "Never, with that tie-breaking rule. The leader can commit to its own Nash strategy; every follower action in the Nash support is then a best reply, so the follower's leader-friendly choice gives the leader at least its Nash payoff. In zero-sum games commitment gives exactly the Nash (minimax) value, so it does not always strictly help either; in the first game it raises the leader from 1 to 2.5.",
          zh: "不会，在这个打破平局的规则下。领导者可以承诺自己的纳什策略；这时纳什支撑集中跟随者的每个动作都是最佳回应，所以跟随者对领导者有利的选择至少给领导者其纳什收益。在零和博弈中承诺恰好给出纳什（极小极大）值，所以它也并非总是严格有利；在第一个博弈中它把领导者从 1 提高到 2.5。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <StackelbergTable />}
    </div>
  );
}
