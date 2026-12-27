"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { Slider } from "@/components/simulation/StatePanel";
import { enumerationAsk } from "@/lib/algorithms/bayes";
import { configurations, COUGH_CAUSES, INTERACTIONS, COUGH_DEFAULT, coughNet, fullParameters, interactionTable, noisyOr, noisyOrParameters, PARAMETER_KS, type InteractionRow } from "@/lib/algorithms/noisyOr";

const f3 = (x: number) => x.toFixed(3);

function useCauseName() {
  const { t } = useT();
  return (c: (typeof COUGH_CAUSES)[number]) => (c === "flu" ? t("flu", "流感（flu）") : c === "cold" ? t("cold", "感冒（cold）") : t("allergy", "过敏（allergy）"));
}

/** Build the cough's CPT from three cause probabilities and a leak, and see what it does to diagnosis. */
export function NoisyOrExplorer({ initialPresent = [true, true, false] }: { initialPresent?: boolean[] }) {
  const { t } = useT();
  const cause = useCauseName();
  const [probs, setProbs] = useState<number[]>(COUGH_DEFAULT.probs);
  const [leak, setLeak] = useState(COUGH_DEFAULT.leak);
  const [present, setPresent] = useState<boolean[]>(initialPresent);
  const rows = configurations(3);
  const bn = useMemo(() => coughNet(probs, leak), [probs, leak]);
  const pFlu = enumerationAsk(bn, "flu", { cough: true }).posterior;
  const pFluCold = enumerationAsk(bn, "flu", { cough: true, cold: true }).posterior;
  const value = noisyOr(probs, leak, present);
  const factors = [`(1 − ${leak})`, ...probs.flatMap((p, i) => (present[i] ? [`(1 − ${p})`] : []))];
  return (
    <div className="space-y-2 border border-line p-3" data-noisyor={`${probs.join(",")}|${leak}|${present.map((x) => (x ? 1 : 0)).join("")}|${f3(value)}|${f3(pFlu)}|${f3(pFluCold)}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        {COUGH_CAUSES.map((c, i) => (
          <div key={c} className="w-32">
            <Slider label={t(`p(${c})`, `p（${c}）`)} value={probs[i]} min={0} max={1} step={0.05} onChange={(v) => setProbs(probs.map((x, j) => (j === i ? Math.round(v * 100) / 100 : x)))} />
          </div>
        ))}
        <div className="w-32">
          <Slider label={t("leak λ", "泄漏 λ（leak）")} value={leak} min={0} max={0.5} step={0.01} onChange={(v) => setLeak(Math.round(v * 100) / 100)} />
        </div>
      </div>
      <div className="flex flex-wrap gap-3 text-xs">
        {COUGH_CAUSES.map((c, i) => (
          <label key={c} className="flex items-center gap-1 font-mono">
            <input type="checkbox" checked={present[i]} onChange={(e) => setPresent(present.map((x, j) => (j === i ? e.target.checked : x)))} />
            {t(`${c} present`, `有${cause(c)}`)}
          </label>
        ))}
      </div>
      <p className="font-mono text-xs">
        P({t("cough", "咳嗽")} | {present.some(Boolean) ? COUGH_CAUSES.filter((_, i) => present[i]).join(", ") : t("no cause", "无原因")}) = 1 − {factors.join(" × ")} = <span className="text-accent">{f3(value)}</span>
      </p>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              {COUGH_CAUSES.map((c) => (
                <th key={c} className="pr-3 font-normal">
                  {cause(c)}
                </th>
              ))}
              <th className="font-normal">P({t("cough", "咳嗽")} | …)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, k) => {
              const on = r.every((x, i) => x === present[i]);
              return (
                <tr key={k} className={`border-t border-line ${on ? "text-accent" : ""}`}>
                  {r.map((x, i) => (
                    <td key={i} className="pr-3">
                      {x ? "T" : "F"}
                    </td>
                  ))}
                  <td>{f3(noisyOr(probs, leak, r))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          `Four numbers fill all eight rows. With priors ${COUGH_CAUSES.map((c, i) => `P(${c}) = ${COUGH_DEFAULT.priors[i]}`).join(", ")}, chosen independently, exact inference gives P(flu | cough) = ${f3(pFlu)}, and once a cold is also known, P(flu | cough, cold) = ${f3(pFluCold)}: the cold explains the cough away, because noisy-OR makes the causes compete to explain the same effect.`,
          `四个数填满全部八行。各原因的先验为 ${COUGH_CAUSES.map((c, i) => `P（${c}）= ${COUGH_DEFAULT.priors[i]}`).join("，")}，彼此独立；精确推理给出 P（流感 | 咳嗽）= ${f3(pFlu)}，而一旦还知道有感冒，P（流感 | 咳嗽，感冒）= ${f3(pFluCold)}：感冒把咳嗽解释掉了（explaining away），因为在噪声或模型中，各原因竞争解释同一个结果。`,
        )}
      </p>
    </div>
  );
}

/** Parameter counts, and how far noisy-OR is from tables where the causes interact. */
export function NoisyOrTable({ rows = interactionTable() }: { rows?: InteractionRow[] }) {
  const { t } = useT();
  const name = (id: InteractionRow["id"]) => (id === "independent" ? t("independent causes", "独立的原因") : id === "synergy" ? t("synergy: together much stronger", "协同：同时出现时强得多") : t("saturation: one is as good as two", "饱和：一个和两个一样"));
  const syn = rows.find((r) => r.id === "synergy")!;
  const sat = rows.find((r) => r.id === "saturation")!;
  return (
    <div className="space-y-3" data-noisyor-table={rows.map((r) => `${r.id}:${f3(r.actualBoth)}/${f3(r.fittedBoth)}`).join(";")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">{t("causes k", "原因数 k")}</th>
              <th className="pr-3 font-normal">{t("full table: 2^k", "完整表：2^k")}</th>
              <th className="font-normal">{t("noisy-OR: k + 1", "噪声或（noisy-OR）：k + 1")}</th>
            </tr>
          </thead>
          <tbody>
            {PARAMETER_KS.map((k) => (
              <tr key={k} className="border-t border-line">
                <td className="pr-3">{k}</td>
                <td className="pr-3">{fullParameters(k).toLocaleString("en-US")}</td>
                <td>{noisyOrParameters(k)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("two causes A and B", "两个原因 A 与 B")}</th>
              <th className="pr-3 font-normal">{t("table: neither / B / A / both", "表：都无 / B / A / 都有")}</th>
              <th className="font-normal">{t("noisy-OR's both", "噪声或的“都有”")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id} className="border-t border-line">
                <td className="pr-3">{name(r.id)}</td>
                <td className="pr-3">{interactionCpt(i).map((x) => x.toFixed(2)).join(" / ")}</td>
                <td className={r.maxError > 0.005 ? "text-warning" : ""}>{f3(r.fittedBoth)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("noisy-OR fitted from the first three rows: the leak from 'neither', each p from the row with only that cause", "由前三行拟合噪声或：泄漏取自“都无”，每个 p 取自只有该原因的那一行")}</p>
      <p className="text-sm">
        {t(
          `With k causes a full table needs a number for every combination, 2^k of them (over a million for 20 causes), and each has to be estimated or elicited; noisy-OR needs k + 1. The price is an assumption: each cause acts independently, and nothing else interacts. Where that holds the fitted model reproduces the table exactly. Where causes reinforce each other, noisy-OR underestimates the effect of both together (${f3(syn.fittedBoth)} against ${f3(syn.actualBoth)}); where one cause already does everything a second can, it overestimates (${f3(sat.fittedBoth)} against ${f3(sat.actualBoth)}). Noisy-AND, noisy-MAX and context-specific tables are other compact forms for other kinds of interaction.`,
          `有 k 个原因时，完整表需要为每种组合给一个数，共 2^k 个（20 个原因就超过一百万），每个都要估计或征询；噪声或只需 k + 1 个。代价是一个假设：每个原因独立起作用，没有其他相互作用。在假设成立时，拟合的模型能准确重现该表。当原因相互增强时，噪声或会低估两者同时出现的效果（${f3(syn.fittedBoth)} 对 ${f3(syn.actualBoth)}）；当一个原因已经做到了第二个原因所能做的一切时，它会高估（${f3(sat.fittedBoth)} 对 ${f3(sat.actualBoth)}）。噪声与（noisy-AND）、噪声最大（noisy-MAX）和上下文相关的表是适合其他相互作用的紧凑形式。`,
        )}
      </p>
    </div>
  );
}

const interactionCpt = (i: number) => INTERACTIONS[i].cpt;

/** Noisy-OR in the Bayesian Universe. */
export function NoisyOrLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const both = noisyOr(COUGH_DEFAULT.probs, COUGH_DEFAULT.leak, [true, true, false]);
  return (
    <div className="space-y-3 border-t border-line pt-4" data-noisyor-lab>
      <h3 className="font-medium">{t("Noisy-OR: a whole table from one number per cause", "噪声或（noisy-OR）：每个原因一个数，得出整张表")}</h3>
      <p className="text-sm">
        {t(
          "A variable with many parents needs a probability for every combination of parent values, which grows as 2^k. Noisy-OR is a common shortcut when the parents are separate causes of one effect: each present cause produces the effect on its own with probability p_i, independently of the others, and a leak λ covers causes left out of the model. The effect is absent only when the leak and every present cause all fail, so P(e | causes present) = 1 − (1 − λ) × the product of (1 − p_i) over the present causes.",
          "一个有很多父节点的变量，需要为父节点取值的每种组合给出概率，数量按 2^k 增长。当父节点是同一结果的不同原因时，噪声或是常用的简化：每个出现的原因独立地以概率 p_i 单独产生该结果，泄漏 λ（leak）代表模型中遗漏的原因。只有当泄漏和每个出现的原因都失败时结果才不出现，所以 P（e | 出现的原因）= 1 − (1 − λ) × 所有出现原因的 (1 − p_i) 之积。",
        )}
      </p>
      <Predict
        question={{
          en: `A cough has three causes: flu with p = ${COUGH_DEFAULT.probs[0]}, cold with p = ${COUGH_DEFAULT.probs[1]}, allergy with p = ${COUGH_DEFAULT.probs[2]}, and a leak of ${COUGH_DEFAULT.leak}. Under noisy-OR, what is P(cough | flu and cold, no allergy)?`,
          zh: `咳嗽有三个原因：流感 p = ${COUGH_DEFAULT.probs[0]}，感冒 p = ${COUGH_DEFAULT.probs[1]}，过敏 p = ${COUGH_DEFAULT.probs[2]}，泄漏为 ${COUGH_DEFAULT.leak}。在噪声或下，P（咳嗽 | 流感且感冒，无过敏）是多少？`,
        }}
        options={[
          { en: "1: 0.6 + 0.5 is more than 1", zh: "1：0.6 + 0.5 已超过 1" },
          { en: "0.6: the stronger cause decides", zh: "0.6：由较强的原因决定" },
          { en: "0.81", zh: "0.81" },
          { en: "0.30: both must act", zh: "0.30：两者都必须起作用" },
        ]}
        answer={Math.abs(both - 0.81) < 0.005 ? 2 : 0}
        explanation={{
          en: `${f3(both)}: the cough is absent only if the leak, the flu and the cold all fail, with probability 0.95 × 0.4 × 0.5 = ${f3(1 - both)}. Adding the probabilities double-counts the cases where both causes act; 0.30 is the chance that both act, not that at least one does.`,
          zh: `${f3(both)}：只有当泄漏、流感和感冒都失败时才不咳嗽，概率为 0.95 × 0.4 × 0.5 = ${f3(1 - both)}。把概率相加会重复计算两个原因都起作用的情形；0.30 是两者都起作用的概率，而不是至少一个起作用的概率。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <NoisyOrExplorer />
          <NoisyOrTable />
        </>
      )}
    </div>
  );
}
