"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { buttonClass, selectClass } from "@/components/simulation/Controls";
import { bestMisreport, bundleValue, payYourBid, REPORT_STEP, vcg, VCG_PRESETS, VCG_SEEDS, type Valuation, type ValueKind } from "@/lib/algorithms/vcg";

/** [values, welfare, VCG revenue, pay-your-bid revenue if truthful, mean best VCG gain, mean best pay-your-bid gain, runs with a profitable VCG lie, with a profitable pay-your-bid lie, of]; recomputed by a unit test. */
export const VCG_RECORDED: [ValueKind, number, number, number, number, number, number, number, number][] = [
  ["additive", 148.3, 102.7, 148.3, 0, 33, 0, 30, 30],
  ["complements", 171.2, 126.7, 171.2, 0, 38.7, 0, 29, 30],
  ["substitutes", 157.3, 92.3, 157.3, 0, 40.8, 0, 30, 30],
];

const BUNDLE_ZH: Record<string, string> = { A: "A", B: "B", AB: "AB" };

/** Edit the bids and see the allocation, the VCG payments, pay-your-bid, and the most profitable lies. */
export function VcgExplorer({ initialPreset = "complements", initialSearch = false }: { initialPreset?: string; initialSearch?: boolean }) {
  const { t } = useT();
  const [preset, setPreset] = useState(initialPreset);
  const [vals, setVals] = useState<Valuation[]>(() => VCG_PRESETS.find((p) => p.id === initialPreset)!.vals.map((v) => [...v] as Valuation));
  const [searched, setSearched] = useState<string | null>(initialSearch ? JSON.stringify(vals) : null);
  const key = JSON.stringify(vals);
  const o = useMemo(() => vcg(vals), [vals]);
  const pay = useMemo(() => payYourBid(vals), [vals]);
  const lies = useMemo(() => (searched === key ? [0, 1, 2].map((i) => ({ v: bestMisreport("vcg", vals, i), p: bestMisreport("pay", vals, i) })) : null), [searched, key, vals]);
  const presetName: Record<string, string> = {
    complements: t("complements: bidder 1 wants the pair, bidders 2 and 3 one item each", "互补：竞拍者 1 要整对，竞拍者 2 和 3 各要一件"),
    zeroRevenue: t("zero revenue: the single-item bidders value their items at 100", "零收入：单件竞拍者对各自物品估值 100"),
    substitutes: t("substitutes: each bidder wants at most one item", "替代：每个竞拍者至多要一件"),
  };
  const bundleName = (b: string | null) => (b ? t(b, BUNDLE_ZH[b]) : t("nothing", "无"));
  const setVal = (i: number, j: number, x: number) => setVals((vs) => vs.map((v, k) => (k === i ? (v.map((y, l) => (l === j ? Math.max(0, Math.min(250, Math.round(x) || 0)) : y)) as Valuation) : v)));
  return (
    <div className="space-y-3 border border-line p-3" data-vcg={`${preset}|${o.alloc.welfare}|${o.bundles.map((b) => b ?? "-").join(",")}|${o.payments.join(",")}|${pay.payments.join(",")}${lies ? `|${lies.map((l) => `${l.v.gain}/${l.p.gain}`).join(",")}` : ""}`}>
      <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
        <span className="font-mono text-muted">{t("example", "示例")}</span>
        <select
          className={`${selectClass} max-w-full`}
          value={preset}
          onChange={(e) => {
            setPreset(e.target.value);
            setVals(VCG_PRESETS.find((p) => p.id === e.target.value)!.vals.map((v) => [...v] as Valuation));
            setSearched(null);
          }}
        >
          {VCG_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {presetName[p.id]}
            </option>
          ))}
          {preset === "custom" && <option value="custom">{t("your own bids", "你自己的出价")}</option>}
        </select>
      </label>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("bids and outcome", "出价与结果")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="whitespace-nowrap text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("bidder", "竞拍者")}</th>
              {["A", "B", "AB"].map((b) => (
                <th key={b} className="pr-3 font-normal">
                  {t(`value of ${b}`, `${b} 的估值`)}
                </th>
              ))}
              <th className="pr-3 font-normal">{t("wins", "赢得")}</th>
              <th className="pr-3 font-normal">{t("VCG pays", "VCG 支付")}</th>
              <th className="pr-3 font-normal">{t("VCG utility", "VCG 效用")}</th>
              <th className="font-normal">{t("pay-your-bid pays", "按出价支付")}</th>
            </tr>
          </thead>
          <tbody>
            {vals.map((v, i) => (
              <tr key={i} className="border-t border-line">
                <td className="pr-3">{i + 1}</td>
                {v.map((x, j) => (
                  <td key={j} className="pr-3">
                    <input type="number" min={0} max={250} step={5} value={x} onChange={(e) => (setVal(i, j, Number(e.target.value)), setPreset("custom"))} className="w-16 rounded border border-line bg-bg px-1 text-right" aria-label={t(`bidder ${i + 1}, value of ${["A", "B", "AB"][j]}`, `竞拍者 ${i + 1}，${["A", "B", "AB"][j]} 的估值`)} />
                  </td>
                ))}
                <td className="pr-3">{bundleName(o.bundles[i])}</td>
                <td className="pr-3">{o.payments[i]}</td>
                <td className="pr-3">{bundleValue(v, o.alloc.owner[0] === i, o.alloc.owner[1] === i) - o.payments[i]}</td>
                <td>{pay.payments[i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          `The best allocation gives ${o.bundles.map((b, i) => (b ? `${b} to bidder ${i + 1}` : null)).filter(Boolean).join(" and ") || "nothing to anyone"}, for a total reported value of ${o.alloc.welfare}. VCG charges each bidder the others' best total without it minus what the others get now: ${vals.map((_, i) => `bidder ${i + 1} pays ${o.without[i]} − ${o.alloc.welfare - o.reported[i]} = ${o.payments[i]}`).join("; ")}. Revenue: ${o.payments.reduce((a, x) => a + x, 0)} under VCG, ${pay.payments.reduce((a, x) => a + x, 0)} under pay-your-bid if everyone bid their true values.`,
          `最优分配是${o.bundles.map((b, i) => (b ? `把 ${b} 给竞拍者 ${i + 1}` : null)).filter(Boolean).join("、") || "什么也不分配"}，报告估值合计 ${o.alloc.welfare}。VCG 向每个竞拍者收取：没有它时其他人的最大合计减去其他人现在得到的：${vals.map((_, i) => `竞拍者 ${i + 1} 付 ${o.without[i]} − ${o.alloc.welfare - o.reported[i]} = ${o.payments[i]}`).join("；")}。收入：VCG 下 ${o.payments.reduce((a, x) => a + x, 0)}，若每人都按真实估值出价，按出价支付下为 ${pay.payments.reduce((a, x) => a + x, 0)}。`,
        )}
      </p>
      <button className={buttonClass} onClick={() => setSearched(key)} disabled={searched === key}>
        {t(`Search every report in steps of ${REPORT_STEP} for a profitable lie`, `以 ${REPORT_STEP} 为步长搜索所有报告，寻找有利可图的谎报`)}
      </button>
      {lies && (
        <ul className="space-y-1 font-mono text-xs">
          {lies.map((l, i) => (
            <li key={i}>
              {t(
                `bidder ${i + 1}: VCG best gain ${l.v.gain}${l.v.gain > 0 ? ` by reporting ${l.v.report.join("/")}` : " (truth is a best report)"}; pay-your-bid best gain ${l.p.gain}${l.p.gain > 0 ? ` by reporting ${l.p.report.join("/")}` : ""}`,
                `竞拍者 ${i + 1}：VCG 最大收益 ${l.v.gain}${l.v.gain > 0 ? `，报告 ${l.v.report.join("/")}` : "（说真话就是最优报告）"}；按出价支付最大收益 ${l.p.gain}${l.p.gain > 0 ? `，报告 ${l.p.report.join("/")}` : ""}`,
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** VCG against pay-your-bid on seeded valuations. */
export function VcgTable() {
  const { t } = useT();
  const kindName: Record<ValueKind, string> = { additive: t("additive: AB = A + B", "可加：AB = A + B"), complements: t("complements: AB = A + B + 0–50", "互补：AB = A + B + 0–50"), substitutes: t("substitutes: AB = max(A, B)", "替代：AB = max(A, B)") };
  return (
    <div className="space-y-2" data-vcg-table={VCG_RECORDED.map((r) => `${r[0]}:${r[2]}/${r[5]}/${r[7]}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("mechanism comparison", "机制比较")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("values", "估值")}</th>
              <th className="pr-3 font-normal">{t("welfare", "福利")}</th>
              <th className="pr-3 font-normal">{t("VCG revenue", "VCG 收入")}</th>
              <th className="pr-3 font-normal">{t("pay-your-bid revenue if truthful", "按出价支付（若说真话）的收入")}</th>
              <th className="pr-3 font-normal">{t("VCG: best gain from lying", "VCG：谎报的最大收益")}</th>
              <th className="pr-3 font-normal">{t("pay-your-bid: best gain from lying", "按出价支付：谎报的最大收益")}</th>
              <th className="font-normal">{t("runs where lying pays (VCG / pay-your-bid)", "谎报有利的运行数（VCG / 按出价）")}</th>
            </tr>
          </thead>
          <tbody>
            {VCG_RECORDED.map((r) => (
              <tr key={r[0]} className="border-t border-line">
                <td className="pr-3">{kindName[r[0]]}</td>
                <td className="pr-3">{r[1]}</td>
                <td className="pr-3">{r[2]}</td>
                <td className="pr-3">{r[3]}</td>
                <td className="pr-3">{r[4]}</td>
                <td className="pr-3">{r[5]}</td>
                <td>
                  {r[6]} / {r[7]} {t(`of ${r[8]}`, `（共 ${r[8]}）`)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${VCG_SEEDS} seeded runs per row, three bidders, item values uniform on 0, 5, …, 100; each bidder in turn searches every report with A and B up to 100 and AB up to 250 in steps of ${REPORT_STEP} while the others tell the truth; "best gain" is the largest gain over the three bidders, averaged over runs`,
          `每行 ${VCG_SEEDS} 次带种子的运行，三个竞拍者，物品估值在 0, 5, …, 100 上均匀分布；每个竞拍者轮流在其他人说真话时搜索所有报告（A、B 至多 100，AB 至多 250，步长 ${REPORT_STEP}）；“最大收益”是三个竞拍者中的最大收益，对运行取平均`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "Under VCG no bidder in any of the 90 runs finds a report that beats telling the truth: whatever it reports, its utility is the total value of the chosen allocation to everyone (by its true value) minus a term it cannot affect, and the mechanism already maximises that total for a truthful report. Under pay-your-bid someone gains by shading in 89 of the 90 runs, by 33 to 41 on average, so the truthful revenue in the fourth column is not what a seller would see. VCG's own revenue can be strikingly low: in the zero-revenue example two bidders win at price 0 while a third offered 100 for the same two items, because without either winner the remaining bidders could still reach only 100, which is what they already get.",
          "在 VCG 下，90 次运行中没有任何竞拍者找到胜过说真话的报告：无论它报告什么，它的效用都是所选分配对所有人的总价值（按它的真实估值计）减去一项它无法影响的量，而机制在它如实报告时已经最大化了这个总价值。在按出价支付下，90 次中有 89 次有人能靠压低出价获益，平均获益 33 到 41，所以第四列中说真话时的收入并不是卖方会看到的。VCG 自身的收入可能低得惊人：在零收入示例中，两个竞拍者以 0 价格赢得物品，而第三个竞拍者为同样两件物品出价 100，因为无论哪个赢家缺席，其余竞拍者最多也只能得到 100，而这正是他们现在已经得到的。",
        )}
      </p>
    </div>
  );
}

/** The Vickrey–Clarke–Groves mechanism. */
export function VcgLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const z = vcg(VCG_PRESETS.find((p) => p.id === "zeroRevenue")!.vals);
  const rev = z.payments.reduce((a, x) => a + x, 0);
  return (
    <div className="space-y-3 border border-line p-3" data-vcg-lab>
      <h3 className="font-medium">{t("The VCG mechanism: several items, and each winner pays the harm it does to the others", "VCG 机制（Vickrey–Clarke–Groves mechanism）：多件物品，每个赢家支付它给其他人造成的损害")}</h3>
      <p className="text-sm">
        {t(
          "A second-price auction makes bidding your true value a best strategy for one item. The Vickrey–Clarke–Groves mechanism extends it to several items and to values for bundles. It chooses the allocation that maximises the total reported value, then charges each bidder the Clarke payment: the most the other bidders could get if this bidder were absent, minus what they get in the chosen allocation. A bidder's utility is then its true value for its bundle plus the others' reported values, minus a term it cannot change; the mechanism maximises exactly that sum when the bidder reports truthfully, so lying cannot help. With one item the payment is the second-highest bid.",
          "第二价格拍卖使按真实估值出价成为单件物品的最优策略。VCG 机制把它推广到多件物品和对组合的估值。它选择使报告估值总和最大的分配，然后向每个竞拍者收取 Clarke 支付：如果这个竞拍者不在场，其他竞拍者最多能得到多少，减去他们在所选分配中得到的。于是竞拍者的效用等于它对自己所得组合的真实估值加上其他人的报告估值，再减去一项它无法改变的量；竞拍者如实报告时，机制恰好最大化这个和，所以谎报不会有帮助。只有一件物品时，支付就是第二高的出价。",
        )}
      </p>
      <VcgExplorer />
      <Predict
        question={{
          en: "Bidder 1 offers 100 for A and B together. Bidder 2 values A at 100 and bidder 3 values B at 100. Under VCG, bidders 2 and 3 win. How much does the seller collect in total?",
          zh: "竞拍者 1 为 A 和 B 一起出价 100。竞拍者 2 对 A 估值 100，竞拍者 3 对 B 估值 100。在 VCG 下竞拍者 2 和 3 获胜。卖方总共收到多少？",
        }}
        options={[
          { en: "200, the winners' values", zh: "200，赢家的估值" },
          { en: "100, the losing bid", zh: "100，落败的出价" },
          { en: "Nothing", zh: "什么也没有" },
        ]}
        answer={rev === 0 ? 2 : rev === 100 ? 1 : 0}
        explanation={{
          en: `Nothing. Without bidder 2 the best the others can do is ${z.without[1]} (bidder 3 alone, or bidder 1), and with bidder 2 present they already get 100 (bidder 3's B), so bidder 2 pays ${z.without[1]} − 100 = ${z.payments[1]}; bidder 3 likewise. Truthfulness does not guarantee the seller good revenue.`,
          zh: `什么也没有。没有竞拍者 2 时，其他人最多得到 ${z.without[1]}（竞拍者 3 单独，或竞拍者 1），而竞拍者 2 在场时他们已经得到 100（竞拍者 3 的 B），所以竞拍者 2 支付 ${z.without[1]} − 100 = ${z.payments[1]}；竞拍者 3 同理。如实报告并不保证卖方得到好的收入。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <VcgTable />}
    </div>
  );
}
