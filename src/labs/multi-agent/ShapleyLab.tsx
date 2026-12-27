"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { COOP_GAMES, COOP_KEYS, coopTable, coreEmpty, coreObjection, orderRows, shapley, type CoopGame, type CoopKey } from "@/lib/algorithms/shapley";

const NAMES: Record<CoopKey, [string, string]> = {
  glove: ["Glove market: one left glove, two right", "手套市场：一只左手套，两只右手套"],
  airport: ["Airport runway: planes needing cost 1, 2, 3", "机场跑道：飞机所需造价 1、2、3"],
  voting: ["Weighted vote: 50, 49 and 1 votes, 51 to pass", "加权投票：50、49、1 票，51 票通过"],
  majority: ["Majority of three: any two win 1", "三人多数：任意两人赢得 1"],
  gloves4: ["Glove market: two left gloves, two right", "手套市场：两只左手套，两只右手套"],
};

/** A number as a small fraction when it is one (2/3, 11/6), else to two decimals. */
export function frac(x: number): string {
  for (let d = 1; d <= 60; d++) {
    const n = Math.round(x * d);
    if (Math.abs(n / d - x) < 1e-9) {
      const g = (a: number, b: number): number => (b ? g(b, a % b) : Math.abs(a));
      const k = g(n, d) || 1;
      return d / k === 1 ? String(n / k) : `${n / k}/${d / k}`;
    }
  }
  return x.toFixed(2);
}

const coalition = (g: CoopGame, m: number) => `{${g.players.filter((_, i) => (m >> i) & 1).join(",")}}`;

/** Step through the joining orders, averaging each player's marginal contribution. */
export function ShapleyExplorer({ initialGame = "glove", initialStep }: { initialGame?: CoopKey; initialStep?: number }) {
  const { t } = useT();
  const [key, setKey] = useState<CoopKey>(initialGame);
  const g = useMemo(() => COOP_GAMES[key](), [key]);
  const rows = useMemo(() => orderRows(g), [g]);
  const [step, setStep] = useState(initialStep ?? 1);
  const at = Math.min(step, rows.length);
  const n = g.players.length;
  const avg = g.players.map((_, i) => (at ? rows.slice(0, at).reduce((s, r) => s + r.marginal[i], 0) / at : 0));
  const done = at === rows.length;
  const sh = shapley(g);
  const obj = coreObjection(g, sh);
  const empty = coreEmpty(g);
  const cost = g.kind === "cost";
  return (
    <div className="space-y-2 border border-line p-3" data-shapley={`${key}|${at}/${rows.length}|${avg.map(frac).join(",")}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("game", "博弈")}</span>
          <select className={selectClass} value={key} onChange={(e) => (setKey(e.target.value as CoopKey), setStep(1))}>
            {COOP_KEYS.map((k) => (
              <option key={k} value={k}>
                {t(...NAMES[k])}
              </option>
            ))}
          </select>
        </label>
        <div className="w-56">
          <Slider label={t("after order", "执行到第几个顺序后")} value={at} min={0} max={rows.length} onChange={setStep} />
        </div>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {cost ? t("cost of each coalition: ", "每个联盟的成本：") : t("worth of each coalition: ", "每个联盟的价值：")}
        {g.v
          .map((v, m) => [m, v] as const)
          .filter(([m]) => m > 0)
          .map(([m, v]) => `${coalition(g, m)} ${frac(v)}`)
          .join(", ")}
      </p>
      <div className="max-w-full overflow-x-auto">
        <table className="font-mono text-[11.5px]">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">{t("joining order", "加入顺序")}</th>
              {g.players.map((p) => (
                <th key={p} className="pr-3 font-normal">
                  {p}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, at).map((r, k) => (
              <tr key={k} className={`border-t border-line ${k === at - 1 ? "bg-accent/10" : ""}`}>
                <td className="whitespace-nowrap pr-3">{r.order.map((i) => g.players[i]).join(" → ")}</td>
                {r.marginal.map((m, i) => (
                  <td key={i} className="pr-3">
                    {frac(m)}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="border-t border-line text-accent">
              <td className="pr-3">{t(`average of ${at} of ${rows.length}`, `${rows.length} 个中前 ${at} 个的平均`)}</td>
              {avg.map((a, i) => (
                <td key={i} className="pr-3">
                  {at ? frac(a) : "–"}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {at === 0
          ? t(
              `The ${n} players can join in ${rows.length} orders. In each, a player is credited with what it adds to the coalition already there: ${cost ? "the extra cost it brings" : "the extra worth it brings"}.`,
              `${n} 个参与者有 ${rows.length} 种加入顺序。在每种顺序中，参与者获得它给已在场的联盟带来的增量：${cost ? "它带来的额外成本" : "它带来的额外价值"}。`,
            )
          : !done
            ? t(
                `Order ${rows[at - 1].order.map((i) => g.players[i]).join(" → ")}: each player's entry is ${cost ? "c" : "v"}(those before it and itself) − ${cost ? "c" : "v"}(those before it). The Shapley value is the average over all ${rows.length} orders.`,
                `顺序 ${rows[at - 1].order.map((i) => g.players[i]).join(" → ")}：每个参与者的数值为 ${cost ? "c" : "v"}(它之前的参与者和它自己) − ${cost ? "c" : "v"}(它之前的参与者)。沙普利值是全部 ${rows.length} 种顺序的平均。`,
              )
            : t(
                `Shapley value: ${g.players.map((p, i) => `${p} ${frac(sh[i])}`).join(", ")}. ${obj ? `Not in the core: ${coalition(g, obj.mask)} ${cost ? `would pay ${frac(obj.gets)} but could build alone for ${frac(obj.worth)}` : `gets ${frac(obj.gets)} but can make ${frac(obj.worth)} on its own`}.` : "In the core: no coalition can do better on its own."}${empty ? " In fact the core is empty: whatever the division, some pair objects." : ""}`,
                `沙普利值：${g.players.map((p, i) => `${p} ${frac(sh[i])}`).join("，")}。${obj ? `不在核中：${coalition(g, obj.mask)} ${cost ? `要付 ${frac(obj.gets)}，而自己建只需 ${frac(obj.worth)}` : `得到 ${frac(obj.gets)}，而单独行动能得 ${frac(obj.worth)}`}。` : "在核中：没有联盟能单独做得更好。"}${empty ? "事实上核是空的：无论怎样分配，总有某一对参与者反对。" : ""}`,
              )}
      </p>
    </div>
  );
}

/** Shapley value, equal split and split by size, and which of them are in the core. */
export function ShapleyTable() {
  const { t } = useT();
  const rows = coopTable();
  const mark = (ok: boolean) => (ok ? "✓" : "✗");
  const list = (xs: number[]) => xs.map(frac).join(", ");
  return (
    <div className="space-y-2" data-shapley-table={rows.map((r) => `${r.key}:${list(r.shapley)}|${mark(r.shapleyInCore)}${mark(r.equalInCore)}${mark(r.bySizeInCore)}|${r.coreEmpty ? "empty" : "core"}`).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("game", "博弈")}</th>
              <th className="pr-3 font-normal">{t("Shapley value", "沙普利值")}</th>
              <th className="pr-3 font-normal">{t("equal split", "平分")}</th>
              <th className="pr-3 font-normal">{t("split by size", "按规模分")}</th>
              <th className="font-normal">{t("core", "核")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-t border-line align-top">
                <td className="min-w-36 pr-3">{t(...NAMES[r.key])}</td>
                <td className="whitespace-nowrap pr-3">
                  {list(r.shapley)} {mark(r.shapleyInCore)}
                </td>
                <td className="whitespace-nowrap pr-3">
                  {list(r.equal)} {mark(r.equalInCore)}
                </td>
                <td className="whitespace-nowrap pr-3">
                  {list(r.bySize)} {mark(r.bySizeInCore)}
                </td>
                <td className="whitespace-nowrap">{r.coreEmpty ? t("empty", "空") : t("not empty", "非空")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "shares in player order; ✓ = in the core, ✗ = some coalition objects; size = gloves held, runway needed or votes; core emptiness by the Bondareva–Shapley linear program (cost games via their savings)",
          "份额按参与者顺序；✓ = 在核中，✗ = 某个联盟反对；规模 = 持有的手套、所需的跑道或票数；核是否为空由邦达列娃–沙普利（Bondareva–Shapley）线性规划判断（成本博弈先换成节省额）",
        )}
      </p>
      <p className="text-sm">
        {t(
          "The Shapley value always exists, is unique and shares out the whole worth; it is the only division that treats symmetric players alike, gives nothing to a player who adds nothing, and adds up across games. The core asks something else: that no group could do better by leaving. The two can disagree. With one left glove and two right ones, the core gives the left-glove holder everything, because the two right-glove holders compete for it, while the Shapley value gives it 2/3 and each right-glove holder 1/6, so the left-glove holder and either partner would rather split 1 between themselves. The weighted vote is the same game in disguise: 50 votes is 50% of the weight but 2/3 of the power, and 1 vote is as pivotal as 49. In the majority of three the core is empty, since the three pairs each demand 1 and together would need 1.5 of the 1 available. In the airport game, where costs grow less than additively, the core is never empty and the Shapley value lies in it: the smallest plane pays a third of the first segment it uses, the largest pays for the last segment alone.",
          "沙普利值总是存在、唯一，并把全部价值分完；它是唯一一种对称参与者待遇相同、不贡献者一无所得、并且跨博弈可加的分配。核问的是另一回事：没有哪个群体离开后能做得更好。两者可能不一致。在一只左手套、两只右手套时，核把全部给左手套持有者，因为两位右手套持有者在争夺它；而沙普利值给它 2/3，每位右手套持有者 1/6，于是左手套持有者与任一搭档更愿意两人分掉 1。加权投票是同一个博弈的伪装：50 票占权重的 50%，却有 2/3 的权力，而 1 票与 49 票同样关键。在三人多数博弈中核是空的，因为三对参与者各要求 1，合起来需要 1.5，而总共只有 1。在机场博弈中，成本的增长小于可加，核从不为空，沙普利值就在其中：最小的飞机为它使用的第一段跑道付三分之一，最大的飞机独自为最后一段付费。",
        )}
      </p>
    </div>
  );
}

/** Cooperative games: how to share what a coalition makes. */
export function ShapleyLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="space-y-3 border border-line p-3" data-shapley-lab>
      <h3 className="font-medium">{t("Sharing the gains of cooperation: the Shapley value and the core", "分享合作的收益：沙普利值与核")}</h3>
      <p className="text-sm">
        {t(
          "In a cooperative game players can sign binding agreements, so the question is not which strategy each plays but how to divide what a coalition earns. A characteristic function gives each coalition S its worth v(S). The Shapley value lines the players up in every possible order, credits each with what it adds when it joins, v(S ∪ {i}) − v(S), and averages over the orders. The core is the set of divisions of v(N) that every coalition accepts: those in which each coalition S gets at least v(S) between its members.",
          "在合作博弈中，参与者可以签订有约束力的协议，所以问题不是每人选什么策略，而是如何分配联盟赚到的东西。特征函数（characteristic function）给每个联盟 S 一个价值 v(S)。沙普利值（Shapley value）把参与者按每一种可能的顺序排队，记下每个人加入时带来的增量 v(S ∪ {i}) − v(S)，再对所有顺序取平均。核（core）是所有联盟都接受的 v(N) 分配方案的集合：每个联盟 S 的成员合起来至少得到 v(S)。",
        )}
      </p>
      <ShapleyExplorer />
      <Predict
        question={{
          en: "One player holds a left glove, two others hold a right glove each, and a pair of gloves is worth 1. What is the left-glove holder's Shapley value?",
          zh: "一位参与者持有一只左手套，另外两位各持有一只右手套，一双手套值 1。左手套持有者的沙普利值是多少？",
        }}
        options={[
          { en: "1: it is indispensable", zh: "1：它不可或缺" },
          { en: "2/3", zh: "2/3" },
          { en: "1/2: half of every pair", zh: "1/2：每双的一半" },
          { en: "1/3: three players share 1", zh: "1/3：三人分 1" },
        ]}
        answer={1}
        explanation={{
          en: "2/3. Of the 6 joining orders, the left-glove holder comes first in 2 and adds nothing; in the other 4 a right glove is already there and it adds 1, so it averages 4/6. Each right-glove holder adds 1 only when it arrives straight after the left glove with the other right glove not yet there: 1 order of 6, so 1/6. The core, by contrast, gives the left-glove holder all of it.",
          zh: "2/3。在 6 种加入顺序中，左手套持有者有 2 次排在第一，什么也没带来；其余 4 次已有一只右手套在场，它带来 1，所以平均 4/6。每位右手套持有者只有在紧跟左手套之后、另一只右手套尚未到场时才带来 1：6 种中 1 种，所以是 1/6。相比之下，核把全部都给左手套持有者。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <ShapleyTable />}
    </div>
  );
}
