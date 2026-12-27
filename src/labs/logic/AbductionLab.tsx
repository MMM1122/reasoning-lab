"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { brokenIn, compareTable, explain, FAULT_CIRCUIT, switchFacts, toExplain } from "@/lib/algorithms/abduction";
import { bottomUpConflicts, diagnoses, obsKey, toComponents, type Component, type LightObs, type Observation } from "@/lib/algorithms/diagnosis";

const showSet = (s: string[]) => `{${s.join(", ")}}`;
const clauseText = (head: string, body: string[]) => (body.length ? `${head} ← ${body.join(" ∧ ")}` : `${head}.`);
const comps = (sets: Component[][]) => sets.map((s) => s.join("+") || "∅").join(";") || "-";

function useNames() {
  const { t } = useT();
  return {
    light: (v: LightObs) => (v === "lit" ? t("lit", "亮") : v === "dark" ? t("dark", "暗") : t("not observed", "未观测")),
    sw: (v: "up" | "down") => (v === "up" ? t("up", "上") : t("down", "下")),
    caseName: (id: string) =>
      ({
        bothDark: t("both lights dark", "两盏灯都暗"),
        oneDark: t("l1 dark, l2 lit", "l1 暗，l2 亮"),
        switchDown: t("s2 down, both dark", "s2 朝下，两盏都暗"),
        allWell: t("both lights lit", "两盏灯都亮"),
        unseen: t("l1 dark, l2 not observed", "l1 暗，l2 未观测"),
      })[id] ?? id,
    broken: (s: Component[]) => (s.length ? s.join(" + ") : t("nothing broken", "没有损坏")),
  };
}

/** Choose observations and compare their abductive explanations with the consistency-based diagnoses. */
export function AbductionExplorer({ initial = { s1: "up", s2: "up", l1: "dark", l2: "lit" } }: { initial?: Observation }) {
  const { t } = useT();
  const names = useNames();
  const [obs, setObs] = useState<Observation>(initial);
  const res = useMemo(() => explain(obs), [obs]);
  const cbd = useMemo(() => diagnoses(bottomUpConflicts(obs).conflicts.map(toComponents)), [obs]);
  const goals = toExplain(obs);
  return (
    <div className="space-y-2 border border-line p-3" data-abduce={`${obsKey(obs)}|${comps(res.explanations.map(brokenIn))}|${comps(cbd)}|${res.explanations.length}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        {(["s1", "s2"] as const).map((k) => (
          <label key={k} className="flex flex-col gap-0.5">
            <span className="font-mono text-muted">{t(`switch ${k}`, `开关 ${k}`)}</span>
            <select className={selectClass} value={obs[k]} onChange={(e) => setObs({ ...obs, [k]: e.target.value as "up" | "down" })}>
              {(["up", "down"] as const).map((v) => (
                <option key={v} value={v}>
                  {names.sw(v)}
                </option>
              ))}
            </select>
          </label>
        ))}
        {(["l1", "l2"] as const).map((k) => (
          <label key={k} className="flex flex-col gap-0.5">
            <span className="font-mono text-muted">{t(`light ${k}`, `灯 ${k}`)}</span>
            <select className={selectClass} value={obs[k]} onChange={(e) => setObs({ ...obs, [k]: e.target.value as LightObs })}>
              {(["lit", "dark", "unknown"] as const).map((v) => (
                <option key={v} value={v}>
                  {names.light(v)}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <details className="font-mono text-[11px]">
        <summary className="cursor-pointer text-muted">{t(`knowledge base with fault models (${FAULT_CIRCUIT.length} clauses; assumables ok_c and broken_c for each component c)`, `带故障模型的知识库（${FAULT_CIRCUIT.length} 条子句；每个部件 c 有可假设项 ok_c 和 broken_c）`)}</summary>
        <ul className="mt-1 list-none">
          {FAULT_CIRCUIT.map((c, i) => (
            <li key={i}>{clauseText(c.head, c.body)}</li>
          ))}
        </ul>
      </details>
      <div className="font-mono text-[11px]">
        <div className="text-muted">{t(`facts: ${switchFacts(obs).join(", ")}; to explain: ${goals.join(", ") || "nothing"}`, `事实：${switchFacts(obs).join(", ")}；待解释：${goals.join(", ") || "无"}`)}</div>
        {res.perObservation.map((p) => (
          <div key={p.atom}>
            {t(`minimal supports of ${p.atom}`, `${p.atom} 的极小支持集`)}: {p.sets.map(showSet).join(" ")}
          </div>
        ))}
        <div>
          {t("nogoods (sets implying false)", "矛盾集（推出 false 的集合）")}: {res.nogoods.map(showSet).join(" ")}
        </div>
        {res.rejected.length > 0 && (
          <div className="text-[var(--warning)]">
            {t("combinations rejected as inconsistent", "因不一致而被排除的组合")}: {res.rejected.map(showSet).join(" ")}
          </div>
        )}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="text-sm">
          <p className="font-mono text-xs text-muted">{t(`minimal explanations (${res.explanations.length})`, `极小解释（${res.explanations.length} 个）`)}</p>
          <ul className="list-none font-mono text-xs">
            {res.explanations.map((e) => (
              <li key={e.join()}>
                {showSet(e)} · {names.broken(brokenIn(e))}
              </li>
            ))}
            {!goals.length && <li>{t("nothing observed, nothing to explain", "什么也没观测到，无需解释")}</li>}
          </ul>
        </div>
        <div className="text-sm">
          <p className="font-mono text-xs text-muted">{t(`consistency-based diagnoses (${cbd.length})`, `基于一致性的诊断（${cbd.length} 个）`)}</p>
          <ul className="list-none font-mono text-xs">
            {cbd.map((d) => (
              <li key={d.join()}>{names.broken(d)}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/** Abduction and consistency-based diagnosis on the five observation cases. */
export function AbductionTable() {
  const { t } = useT();
  const names = useNames();
  const rows = useMemo(() => compareTable(), []);
  return (
    <div className="space-y-2" data-abduce-table={rows.map((r) => `${r.id}:${comps(r.abductive)}/${comps(r.consistency)}/${r.agree ? 1 : 0}`).join(";")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("observed", "观测")}</th>
              <th className="pr-3 font-normal">{t("abduction: broken", "溯因：损坏部件")}</th>
              <th className="pr-3 font-normal">{t("consistency-based", "基于一致性")}</th>
              <th className="font-normal">{t("same", "相同")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={`border-t border-line align-top ${r.agree ? "" : "text-[var(--warning)]"}`}>
                <td className="pr-3">{names.caseName(r.id)}</td>
                <td className="pr-3">{r.abductive.map(names.broken).join("; ")}</td>
                <td className="pr-3">{r.consistency.map(names.broken).join("; ")}</td>
                <td>{r.agree ? t("yes", "是") : t("no", "否")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          "The two methods agree whenever every observation is a fault, because a dark light is explained by exactly the components a conflict blames. They part when a working light is observed. Consistency-based diagnosis only asks that the assumptions not contradict the observations; with no model of how a broken breaker behaves, a breaker fault cannot contradict l2 being lit, so it stays a diagnosis. Abduction must produce l2 being lit, which needs ok_cb1, and the constraint that a component is not both ok and broken then rules the breaker out. The price is that abduction needs fault models: a fault nobody wrote down, or a lit light it cannot derive, leaves it with no explanation at all, while consistency-based diagnosis still names suspects.",
          "只要每个观测都是故障，两种方法就一致，因为一盏暗灯恰好由冲突所指责的部件来解释。一旦观测到正常工作的灯，二者就分道扬镳。基于一致性的诊断只要求假设不与观测矛盾；由于没有坏断路器如何表现的模型，断路器故障并不与 l2 亮相矛盾，所以它仍是一个诊断。溯因必须推出 l2 亮，这需要 ok_cb1，而“部件不能既正常又损坏”的约束随即排除了断路器。代价是溯因需要故障模型：没人写下的故障，或它推不出的亮灯，会让它根本给不出解释，而基于一致性的诊断仍能指出嫌疑部件。",
        )}
      </p>
    </div>
  );
}

/** Abduction: explaining observations with assumables. */
export function AbductionLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="space-y-3 border border-line p-3" data-abduce-lab>
      <h3 className="font-medium">{t("Abduction: explaining what was observed", "溯因：解释观测到的现象")}</h3>
      <p className="text-sm">
        {t(
          "Abduction reasons from effects back to causes. Given a Horn knowledge base and a set of assumables (hypotheses that may be assumed), an explanation of some observations is a set of assumables that, together with the knowledge base, implies every observation and does not imply false. The interesting explanations are the minimal ones. Here the circuit is modelled with two assumables per component, ok_c and broken_c, clauses saying how a broken component or a switch that is down darkens a light, and integrity constraints false ← ok_c ∧ broken_c. The explanations are found bottom-up: compute the minimal sets of assumables supporting each observed atom, take one per observation, drop the unions that contain a nogood, and keep the minimal ones.",
          "溯因（abduction）从结果反推原因。给定一个 Horn 知识库和一组可假设项（assumable，可以被假设的假说），一组观测的解释（explanation）是这样一组可假设项：它与知识库一起推出每个观测，并且推不出 false。值得关注的是极小的解释。这里电路的每个部件有两个可假设项 ok_c 和 broken_c，子句说明损坏的部件或朝下的开关如何让灯变暗，完整性约束为 false ← ok_c ∧ broken_c。解释自底向上求得：算出支持每个观测原子的极小可假设项集合，每个观测取一个，去掉含有矛盾集（nogood）的并集，保留极小的。",
        )}
      </p>
      <AbductionExplorer />
      <Predict
        question={{
          en: "Both switches are up, l1 is dark and l2 is lit. Consistency-based diagnosis names three single faults: the breaker cb1, switch s1 and light l1. Which of them appear as broken in a minimal abductive explanation?",
          zh: "两个开关都朝上，l1 暗，l2 亮。基于一致性的诊断给出三个单一故障：断路器 cb1、开关 s1 和灯 l1。其中哪些会作为损坏部件出现在极小的溯因解释中？",
        }}
        options={[
          { en: "All three, as in consistency-based diagnosis", zh: "三个都会，与基于一致性的诊断相同" },
          { en: "s1 and l1, but not the breaker", zh: "s1 和 l1，但没有断路器" },
          { en: "Only the breaker, because it explains the most", zh: "只有断路器，因为它解释得最多" },
          { en: "None: a lit light cannot be explained", zh: "一个也没有：亮着的灯无法解释" },
        ]}
        answer={1}
        explanation={{
          en: "s1 and l1. Explaining that l2 is lit needs ok_cb1, ok_s2 and ok_l2; adding broken_cb1 to explain the dark l1 would contain the nogood {ok_cb1, broken_cb1}, so that union is rejected. The two explanations are {ok_cb1, broken_s1, ok_s2, ok_l2} and {ok_cb1, ok_s2, broken_l1, ok_l2}. Consistency-based diagnosis keeps the breaker because nothing in its knowledge base says what a broken breaker does, so it cannot clash with a lit light.",
          zh: "s1 和 l1。解释 l2 亮需要 ok_cb1、ok_s2 和 ok_l2；再加上 broken_cb1 来解释暗的 l1，就会包含矛盾集 {ok_cb1, broken_cb1}，所以这个并集被排除。两个解释是 {ok_cb1, broken_s1, ok_s2, ok_l2} 和 {ok_cb1, ok_s2, broken_l1, ok_l2}。基于一致性的诊断保留断路器，因为它的知识库没有说坏断路器会怎样，所以它不会与亮灯冲突。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <AbductionTable />}
    </div>
  );
}
