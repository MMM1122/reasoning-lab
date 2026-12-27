"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { buttonClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { adjustmentTerms, confoundTable, effects, expectedCounts, SIMPSON, withConfounding, type CausalParams } from "@/lib/algorithms/intervention";

const f2 = (x: number) => x.toFixed(2);
const f3 = (x: number) => (Math.abs(x) < 5e-10 ? 0 : x).toFixed(3);
const signed = (x: number) => `${x > 5e-10 ? "+" : ""}${f3(x)}`;

/** Sliders for the synthetic network in; seeing and doing side by side out. */
export function InterventionExplorer({ initial = SIMPSON }: { initial?: CausalParams }) {
  const { t } = useT();
  const [p, setP] = useState<CausalParams>(initial);
  const e = useMemo(() => effects(p), [p]);
  const counts = expectedCounts(p);
  const seeDiff = e.seeTreated - e.seeUntreated;
  const doDiff = e.doTreated - e.doUntreated;
  const paradox = seeDiff * doDiff < 0 && (p.r[1][0] - p.r[0][0] > 0) === (doDiff > 0) && (p.r[1][1] - p.r[0][1] > 0) === (doDiff > 0);
  const setR = (tt: 0 | 1, z: 0 | 1, v: number) => setP({ ...p, r: p.r.map((row, a) => row.map((old, b) => (a === tt && b === z ? v : old))) as CausalParams["r"] });
  const terms1 = adjustmentTerms(p, 1),
    terms0 = adjustmentTerms(p, 0);
  const group = (z: number) => (z ? t("severe", "重症") : t("mild", "轻症"));
  return (
    <div className="space-y-2 border border-line p-3 text-sm" data-cause={`${f2(p.pz)}|${f2(p.pt[0])}|${f2(p.pt[1])}|${f3(seeDiff)}|${f3(doDiff)}`}>
      <div className="flex flex-wrap gap-2 text-xs">
        <button className={buttonClass} onClick={() => setP(SIMPSON)}>
          {t("Simpson's paradox", "辛普森悖论")}
        </button>
        <button className={buttonClass} onClick={() => setP(withConfounding(0))}>
          {t("no confounding", "无混杂")}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
        <Slider label={t("P(severe)", "P(重症)")} value={p.pz} min={0.05} max={0.95} step={0.05} format={f2} onChange={(v) => setP({ ...p, pz: v })} />
        <Slider label={t("P(treated | mild)", "P(治疗 | 轻症)")} value={p.pt[0]} min={0.05} max={0.95} step={0.05} format={f2} onChange={(v) => setP({ ...p, pt: [v, p.pt[1]] })} />
        <Slider label={t("P(treated | severe)", "P(治疗 | 重症)")} value={p.pt[1]} min={0.05} max={0.95} step={0.05} format={f2} onChange={(v) => setP({ ...p, pt: [p.pt[0], v] })} />
        <span className="hidden sm:block" />
        <Slider label={t("P(recover | treated, mild)", "P(康复 | 治疗, 轻症)")} value={p.r[1][0]} min={0.05} max={0.95} step={0.05} format={f2} onChange={(v) => setR(1, 0, v)} />
        <Slider label={t("P(recover | untreated, mild)", "P(康复 | 未治疗, 轻症)")} value={p.r[0][0]} min={0.05} max={0.95} step={0.05} format={f2} onChange={(v) => setR(0, 0, v)} />
        <Slider label={t("P(recover | treated, severe)", "P(康复 | 治疗, 重症)")} value={p.r[1][1]} min={0.05} max={0.95} step={0.05} format={f2} onChange={(v) => setR(1, 1, v)} />
        <Slider label={t("P(recover | untreated, severe)", "P(康复 | 未治疗, 重症)")} value={p.r[0][1]} min={0.05} max={0.95} step={0.05} format={f2} onChange={(v) => setR(0, 1, v)} />
      </div>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">{t("expected, of 1,000", "期望人数（共 1,000）")}</th>
              <th className="pr-3 font-normal">{t("treated: recovered / patients", "治疗：康复 / 人数")}</th>
              <th className="font-normal">{t("untreated: recovered / patients", "未治疗：康复 / 人数")}</th>
            </tr>
          </thead>
          <tbody>
            {[0, 1].map((z) => (
              <tr key={z} className="border-t border-line">
                <td className="pr-3">{group(z)}</td>
                {[1, 0].map((tt) => (
                  <td key={tt} className="pr-3">
                    {Math.round(counts[z][tt].recovered)} / {Math.round(counts[z][tt].patients)} ({f2(p.r[tt][z])})
                  </td>
                ))}
              </tr>
            ))}
            <tr className="border-t border-line">
              <td className="pr-3">{t("everyone", "全体")}</td>
              <td className="pr-3">
                {Math.round(counts[0][1].recovered + counts[1][1].recovered)} / {Math.round(counts[0][1].patients + counts[1][1].patients)} ({f2(e.seeTreated)})
              </td>
              <td>
                {Math.round(counts[0][0].recovered + counts[1][0].recovered)} / {Math.round(counts[0][0].patients + counts[1][0].patients)} ({f2(e.seeUntreated)})
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 font-mono text-xs md:grid-cols-2">
        <div className="space-y-1 border border-line p-2">
          <div className="text-muted">{t("seeing: condition on T (Z → T, Z → R, T → R)", "观察：以 T 为条件（Z → T、Z → R、T → R）")}</div>
          <div>P(R | T=1) = {f3(e.seeTreated)}</div>
          <div>P(R | T=0) = {f3(e.seeUntreated)}</div>
          <div>{t(`difference ${signed(seeDiff)}`, `差 ${signed(seeDiff)}`)}</div>
          <div className="text-muted">{t(`severe among treated ${f2(e.severeGivenTreated)}, among untreated ${f2(e.severeGivenUntreated)}`, `治疗者中重症占 ${f2(e.severeGivenTreated)}，未治疗者中占 ${f2(e.severeGivenUntreated)}`)}</div>
        </div>
        <div className="space-y-1 border border-line p-2">
          <div className="text-muted">{t("doing: cut Z → T and set T for everyone", "干预：切断 Z → T，并为所有人设定 T")}</div>
          <div>
            P(R | do(T=1)) = {f2(p.r[1][0])}×{f2(1 - p.pz)} + {f2(p.r[1][1])}×{f2(p.pz)} = {f3(terms1[0] + terms1[1])}
          </div>
          <div>
            P(R | do(T=0)) = {f2(p.r[0][0])}×{f2(1 - p.pz)} + {f2(p.r[0][1])}×{f2(p.pz)} = {f3(terms0[0] + terms0[1])}
          </div>
          <div>{t(`difference ${signed(doDiff)}`, `差 ${signed(doDiff)}`)}</div>
          <div className="text-muted">{t(`checked by enumeration on the cut network: ${f3(e.doTreated)} and ${f3(e.doUntreated)}`, `在切断后的网络上用枚举核对：${f3(e.doTreated)} 和 ${f3(e.doUntreated)}`)}</div>
        </div>
      </div>
      <p className={paradox ? "text-warning" : ""}>
        {paradox
          ? t("Simpson's paradox: the treatment helps in both groups, yet the treated recover less often overall, because the treated group is mostly severe cases.", "辛普森悖论：治疗在两组中都有帮助，但总体上治疗者康复得更少，因为治疗组大多是重症病例。")
          : Math.abs(seeDiff - doDiff) < 1e-9
            ? t("Seeing and doing agree: treatment does not depend on severity here, so the treated and untreated groups have the same mix of cases.", "观察与干预一致：这里治疗不依赖病情，所以治疗组与未治疗组的病例构成相同。")
            : t(`Seeing and doing differ by ${f3(Math.abs(seeDiff - doDiff))}: the observed difference mixes the treatment's effect with the difference in severity between the groups.`, `观察与干预相差 ${f3(Math.abs(seeDiff - doDiff))}：观察到的差把治疗的效果与两组病情的差别混在了一起。`)}
      </p>
    </div>
  );
}

/** Observational and interventional differences as confounding grows (the Simpson numbers otherwise). */
export function InterventionTable() {
  const { t } = useT();
  const rows = useMemo(() => confoundTable(), []);
  return (
    <div className="space-y-2 overflow-x-auto" data-cause-table={rows.map((r) => `${r.s}:${f3(r.see)}/${f3(r.do)}`).join(";")}>
      <table className="font-mono text-xs">
        <thead>
          <tr className="text-left align-bottom text-muted">
            <th className="pr-3 font-normal">{t("confounding s", "混杂强度 s")}</th>
            <th className="pr-3 font-normal">{t("P(treated | mild / severe)", "P(治疗 | 轻症 / 重症)")}</th>
            <th className="pr-3 font-normal">{t("seeing: difference", "观察：差")}</th>
            <th className="font-normal">{t("doing: difference", "干预：差")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.s} className={`border-t border-line ${r.see * r.do < 0 ? "text-warning" : ""}`}>
              <td className="pr-3">{r.s}</td>
              <td className="pr-3">
                {f2((1 - r.s) / 2)} / {f2((1 + r.s) / 2)}
              </td>
              <td className="pr-3">{signed(r.see)}</td>
              <td>{signed(r.do)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm">
        {t(
          "Recovery rates stay as in the Simpson preset (treatment adds 0.10 in each group, severity costs 0.50); only who gets treated changes. The interventional difference is +0.10 in every row, because doing T removes the link between severity and treatment. The observational difference falls by 0.05 for every 0.1 of confounding: at s = 0.2 the treatment looks useless, and from s = 0.4 on it looks harmful. No amount of data on these three variables alone tells the two numbers apart; it is the causal graph, here the assumption that severity affects treatment and not the other way round, that says to adjust for severity.",
          "康复率保持辛普森预设的数值（治疗在每组中加 0.10，重症减 0.50）；只改变谁接受治疗。干预差在每一行都是 +0.10，因为干预 T 去掉了病情与治疗之间的联系。观察差随混杂每增加 0.1 就下降 0.05：在 s = 0.2 时治疗看起来无用，从 s = 0.4 起看起来有害。仅凭这三个变量的数据，再多也无法区分这两个数；是因果图，也就是“病情影响治疗而不是反过来”这一假设，告诉我们要按病情调整。",
        )}
      </p>
    </div>
  );
}

export function InterventionLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="space-y-3" data-cause-lab>
      <p className="text-sm">
        {t(
          "A synthetic clinic: severity Z affects both whether a patient is treated (T) and whether they recover (R), and treatment affects recovery. Conditioning on T = 1 answers \"how often do treated patients recover?\", which depends on who chose to be treated. An intervention do(T = 1) answers \"how often would patients recover if everyone were treated?\": cut every arrow into T, set T = 1, and compute on the changed network. When Z is the only common cause, this equals the adjustment formula P(R | do(T = t)) = Σ_z P(R | t, z) P(z).",
          "一个虚构的诊所：病情 Z 既影响病人是否接受治疗（T），也影响是否康复（R），治疗也影响康复。以 T = 1 为条件回答的是“接受治疗的病人多常康复？”，这取决于谁选择了治疗。干预 do(T = 1) 回答的是“如果所有人都接受治疗，病人会多常康复？”：切断所有指向 T 的箭头，令 T = 1，在改变后的网络上计算。当 Z 是唯一的共同原因时，这等于调整公式（adjustment formula）P(R | do(T = t)) = Σ_z P(R | t, z) P(z)。",
        )}
      </p>
      <Predict
        question={{
          en: "Treated patients recover 50% of the time and untreated ones 70%. Within the mild cases and within the severe cases, the treated recover 10 points more often. Severity influences who gets treated, not the other way round. Which number should a doctor use to decide whether treating helps?",
          zh: "接受治疗的病人康复率为 50%，未治疗的为 70%。在轻症和重症中，治疗者的康复率都高 10 个百分点。病情影响谁接受治疗，而不是反过来。医生判断治疗是否有帮助应使用哪个数？",
        }}
        options={[
          { en: "The overall comparison: treatment lowers recovery by 20 points", zh: "总体比较：治疗使康复率降低 20 个百分点" },
          { en: "The within-group comparison: treatment raises recovery by 10 points", zh: "组内比较：治疗使康复率提高 10 个百分点" },
          { en: "Neither: the two disagree, so the data say nothing", zh: "都不用：两者矛盾，所以数据什么也说明不了" },
          { en: "Either: it is a matter of presentation", zh: "都可以：这只是呈现方式的问题" },
        ]}
        answer={1}
        onReveal={() => setRevealed(true)}
        explanation={{
          en: "The within-group comparison, +0.10, which is P(R | do(T = 1)) − P(R | do(T = 0)) = 0.65 − 0.55. The treated look worse overall because 80% of them are severe cases against 20% of the untreated. Had treatment caused the severity (a mediator rather than a common cause), the overall comparison would be the right one: the same numbers, a different graph, a different answer.",
          zh: "组内比较，+0.10，即 P(R | do(T = 1)) − P(R | do(T = 0)) = 0.65 − 0.55。治疗者总体上看起来更差，是因为他们中 80% 是重症，而未治疗者中只有 20%。如果是治疗导致了病情（中介而不是共同原因），总体比较才是对的：同样的数字，不同的图，不同的答案。",
        }}
      />
      {revealed && (
        <>
          <InterventionExplorer />
          <InterventionTable />
        </>
      )}
    </div>
  );
}
