"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { AUCTION_SIMS, bestBid, bestBidTable, expectedProfit, MY_VALUE, profitCurve, RIVAL_COUNTS, RIVAL_SHARES, simulateAuctions, winProbability, type AuctionRule, type AuctionSetup } from "@/lib/algorithms/auctions";

const f2 = (x: number) => x.toFixed(2);
const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Sealed-bid auctions: first-price against second-price (Vickrey), with the learner bidding against seeded rivals. */
export function Auctions() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const truthful: AuctionSetup = { rule: "second", rivals: 3, share: 1, value: MY_VALUE };
  return (
    <div className="space-y-3" data-auctions>
      <h3 className="font-medium">{t("Bidding when others' values are private: sealed-bid auctions", "别人的估值保密时如何出价：密封出价拍卖（sealed-bid auction）")}</h3>
      <p className="text-sm">
        {t(
          `One item is for sale. You value it at ${MY_VALUE}; each rival's value is private, drawn uniformly from 0 to 100, and each rival bids a fixed share of its value. Everyone submits one sealed bid and the highest bid wins. In a first-price auction the winner pays its own bid; in a second-price (Vickrey) auction it pays the highest of the other bids. Your profit is your value minus what you pay if you win, and 0 if you lose. Expected profits here are computed exactly from the distribution of the highest rival bid, and checked against ${AUCTION_SIMS.toLocaleString()} seeded auctions.`,
          `拍卖一件物品。你对它的估值为 ${MY_VALUE}；每个对手的估值是保密的，在 0 到 100 之间均匀抽取，每个对手按自己估值的固定比例出价。每人提交一个密封出价，最高出价者获胜。第一价格拍卖中获胜者支付自己的出价；第二价格（维克里，Vickrey）拍卖中支付其他出价中的最高者。获胜时你的利润是估值减去所付价格，输了则为 0。这里的期望利润由最高对手出价的分布精确算出，并用 ${AUCTION_SIMS.toLocaleString()} 场带种子的拍卖核对。`,
        )}
      </p>
      <Predict
        question={{
          en: `Second-price auction, value ${MY_VALUE}, three rivals who bid their values. Which bid gives you the highest expected profit?`,
          zh: `第二价格拍卖，估值 ${MY_VALUE}，三个按自己估值出价的对手。哪个出价给你最高的期望利润？`,
        }}
        options={[
          { en: `Exactly ${MY_VALUE}, your value`, zh: `恰好 ${MY_VALUE}，你的估值` },
          { en: `Less than ${MY_VALUE}, to keep a margin`, zh: `低于 ${MY_VALUE}，留出利润空间` },
          { en: `More than ${MY_VALUE}, to win more often`, zh: `高于 ${MY_VALUE}，以便更常获胜` },
        ]}
        answer={0}
        explanation={{
          en: `${MY_VALUE}: expected profit ${f2(expectedProfit(truthful, MY_VALUE))}, against ${f2(expectedProfit(truthful, 60))} at 60 and ${f2(expectedProfit(truthful, 80))} at 80. Your bid only decides whether you win, never what you pay. Bidding below ${MY_VALUE} gives up auctions where the top rival bid is between your bid and ${MY_VALUE}, which were profitable; bidding above wins extra auctions only when the top rival bid is above ${MY_VALUE}, where you pay more than the item is worth to you. This holds whatever the rivals bid, so bidding your value is a dominant strategy.`,
          zh: `${MY_VALUE}：期望利润 ${f2(expectedProfit(truthful, MY_VALUE))}，对比出价 60 时的 ${f2(expectedProfit(truthful, 60))} 和 80 时的 ${f2(expectedProfit(truthful, 80))}。你的出价只决定你是否获胜，从不决定你付多少。低于 ${MY_VALUE} 出价会放弃最高对手出价介于你的出价与 ${MY_VALUE} 之间的拍卖，而那些本来有利可图；高于 ${MY_VALUE} 出价只在最高对手出价超过 ${MY_VALUE} 时多赢，这时你付的比物品对你的价值还多。无论对手怎么出价都是如此，所以按估值出价是占优策略。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <AuctionExplorer />}
    </div>
  );
}

/** Controls, the profit curve for both rules, the chosen bid's numbers and the best bids for each number of rivals. */
export function AuctionExplorer() {
  const { t } = useT();
  const [rule, setRule] = useState<AuctionRule>("second");
  const [rivals, setRivals] = useState(3);
  const [share, setShare] = useState(1);
  const [bid, setBid] = useState(MY_VALUE);
  const setup: AuctionSetup = { rule, rivals, share, value: MY_VALUE };
  const sim = useMemo(() => simulateAuctions({ rule, rivals, share, value: MY_VALUE }, bid), [rule, rivals, share, bid]);
  const ruleName = (r: AuctionRule) => (r === "first" ? t("first-price", "第一价格") : t("second-price", "第二价格"));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-0.5 font-mono text-xs text-muted">
          {t("rule", "规则")}
          <select className={selectClass} value={rule} onChange={(e) => setRule(e.target.value as AuctionRule)}>
            <option value="first">{ruleName("first")}</option>
            <option value="second">{ruleName("second")}</option>
          </select>
        </label>
        <label className="flex flex-col gap-0.5 font-mono text-xs text-muted">
          {t("rivals", "对手数")}
          <select className={selectClass} value={rivals} onChange={(e) => setRivals(Number(e.target.value))}>
            {RIVAL_COUNTS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5 font-mono text-xs text-muted">
          {t("rivals bid", "对手出价")}
          <select className={selectClass} value={share} onChange={(e) => setShare(Number(e.target.value))}>
            {RIVAL_SHARES.map((k) => (
              <option key={k} value={k}>
                {t(`${pct(k)} of their value`, `其估值的 ${pct(k)}`)}
              </option>
            ))}
          </select>
        </label>
        <div className="w-56">
          <Slider label={t("your bid", "你的出价")} value={bid} min={0} max={100} onChange={setBid} />
        </div>
      </div>
      <p className="text-sm" data-auction-bid={`${rule}|${rivals}|${share}|${bid}|${f2(expectedProfit(setup, bid))}|${f2(sim.profit)}`}>
        {t(
          `${ruleName(rule)[0].toUpperCase() + ruleName(rule).slice(1)}, bid ${bid}: you win with probability ${f2(winProbability(setup, bid))} and expect a profit of ${f2(expectedProfit(setup, bid))}. In ${AUCTION_SIMS.toLocaleString()} seeded auctions this bid won ${pct(sim.winShare)} of the time and made ${f2(sim.profit)} on average. The best bid here is ${f2(bestBid(setup))}, with expected profit ${f2(expectedProfit(setup, bestBid(setup)))}.`,
          `${ruleName(rule)}拍卖，出价 ${bid}：你获胜的概率为 ${f2(winProbability(setup, bid))}，期望利润为 ${f2(expectedProfit(setup, bid))}。在 ${AUCTION_SIMS.toLocaleString()} 场带种子的拍卖中，这个出价赢了 ${pct(sim.winShare)}，平均利润 ${f2(sim.profit)}。这里最好的出价是 ${f2(bestBid(setup))}，期望利润 ${f2(expectedProfit(setup, bestBid(setup)))}。`,
        )}
      </p>
      <ProfitChart rivals={rivals} share={share} bid={bid} />
      <BestBidTable share={share} />
    </div>
  );
}

/** Expected profit against the bid under both rules, for one rival setting. */
export function ProfitChart({ rivals, share, bid }: { rivals: number; share: number; bid: number }) {
  const { t } = useT();
  const first = profitCurve({ rule: "first", rivals, share, value: MY_VALUE });
  const second = profitCurve({ rule: "second", rivals, share, value: MY_VALUE });
  const data = first.map((p, i) => ({ bid: p.bid, first: Number(f2(p.profit)), second: Number(f2(second[i].profit)) }));
  return (
    <figure className="space-y-1">
      <figcaption className="font-mono text-[11px] text-muted">{t(`expected profit against your bid (value ${MY_VALUE}; losses below −10 run off the chart)`, `期望利润与你的出价（估值 ${MY_VALUE}；低于 −10 的亏损超出图表）`)}</figcaption>
      <div className="h-56 border border-line bg-surface/50 p-2">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("Expected profit against the bid", "期望利润与出价")} desc={t(`For each bid from 0 to 100, your expected profit with value ${MY_VALUE} against ${rivals} rivals bidding ${pct(share)} of their values, in a first-price and a second-price auction.` + CHART_KEYS.en, `对 0 到 100 的每个出价，估值 ${MY_VALUE} 时面对 ${rivals} 个按估值 ${pct(share)} 出价的对手，你在第一价格与第二价格拍卖中的期望利润。` + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="bid" type="number" domain={[0, 100]} ticks={[0, 20, 40, 60, 80, 100]} stroke="var(--muted)" fontSize={11} label={{ value: t("bid", "出价"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[-10, "auto"]} allowDataOverflow stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <ReferenceLine x={bid} stroke="var(--muted)" strokeDasharray="3 3" />
            <ReferenceLine y={0} stroke="var(--border)" />
            <Line type="monotone" dataKey="first" name={t("first-price", "第一价格")} stroke="var(--series-1)" strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="second" name={t("second-price", "第二价格")} stroke="var(--series-2)" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

/** The best bid under each rule for 1, 3 and 9 rivals: the second-price answer never moves. */
export function BestBidTable({ share }: { share: number }) {
  const { t } = useT();
  const rows = bestBidTable(share);
  const truthfulSecond: AuctionSetup = { rule: "second", rivals: 3, share: 1, value: MY_VALUE };
  const equilibriumFirst: AuctionSetup = { rule: "first", rivals: 3, share: 0.75, value: MY_VALUE };
  return (
    <div className="space-y-2" data-auction-best={rows.map((r) => `${r.rivals}:${f2(r.first)}|${f2(r.second)}`).join(";")}>
      <div className="overflow-x-auto">
        <table className="min-w-max font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-4 font-normal">{t("rivals", "对手数")}</th>
              <th className="pr-4 font-normal">{t("best first-price bid", "第一价格最佳出价")}</th>
              <th className="pr-4 font-normal">{t("best second-price bid", "第二价格最佳出价")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.rivals} className="border-t border-line">
                <td className="pr-4">{r.rivals}</td>
                <td className="pr-4">{f2(r.first)}</td>
                <td className="pr-4">{f2(r.second)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          `In the second-price auction the best bid is your value, ${MY_VALUE}, for every number of rivals and however they bid: a dominant strategy. In the first-price auction you must shade your bid, and by how much depends on the competition: with m rivals bidding a fixed share of uniform values the best bid is m/(m + 1) of your value (here the share they bid happens not to matter, only how many there are). If rivals in a first-price auction bid 75% of their values and in a second-price one bid their values, your best expected profit is the same, ${f2(expectedProfit(equilibriumFirst, bestBid(equilibriumFirst)))} against ${f2(expectedProfit(truthfulSecond, MY_VALUE))}: an instance of revenue equivalence, a textbook result for bidders with independent private values from the same distribution.`,
          `在第二价格拍卖中，无论对手有几个、怎么出价，最佳出价都是你的估值 ${MY_VALUE}：这是占优策略。在第一价格拍卖中你必须压低出价，压多少取决于竞争：m 个对手按均匀估值的固定比例出价时，最佳出价是你估值的 m/(m + 1)（这里对手出价的比例恰好无关紧要，只看人数）。如果第一价格拍卖中对手按估值的 75% 出价、第二价格拍卖中按估值出价，你的最佳期望利润相同，${f2(expectedProfit(equilibriumFirst, bestBid(equilibriumFirst)))} 对 ${f2(expectedProfit(truthfulSecond, MY_VALUE))}：这是收益等价（revenue equivalence）的一个例子，是关于估值独立、来自同一分布的私人估值竞拍者的教科书结论。`,
        )}
      </p>
    </div>
  );
}
