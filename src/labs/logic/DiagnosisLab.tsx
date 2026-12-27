"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { bottomUpConflicts, CIRCUIT, diagnoses, diagnosisTable, obsKey, observationFacts, toComponents, type Component, type DiagnosisRow, type LightObs, type Observation } from "@/lib/algorithms/diagnosis";

const showSet = (s: string[]) => `{${s.join(", ")}}`;
const clauseText = (head: string, body: string[]) => (body.length ? `${head} ← ${body.join(" ∧ ")}` : `${head}.`);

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
  };
}

/** Choose observations, then watch bottom-up conflict finding and the diagnoses it implies. */
export function DiagnosisExplorer({ initial = { s1: "up", s2: "up", l1: "dark", l2: "dark" } }: { initial?: Observation }) {
  const { t } = useT();
  const names = useNames();
  const [obs, setObs] = useState<Observation>(initial);
  const res = useMemo(() => bottomUpConflicts(obs), [obs]);
  const conflicts = res.conflicts.map(toComponents);
  const diags = diagnoses(conflicts);
  const derived = res.steps.filter((s) => s.clause >= 0);
  const join = (sets: Component[][]) => sets.map((s) => s.join("+") || "∅").join(";") || "-";
  return (
    <div className="space-y-2 border border-line p-3" data-diagnosis={`${obsKey(obs)}|${join(conflicts)}|${join(diags)}`}>
      <p className="font-mono text-xs">{t("outside power → breaker cb1 → wire w1; w1 → switch s1 → w2 → light l1; w1 → switch s2 → w3 → light l2", "外部电源 → 断路器 cb1 → 导线 w1；w1 → 开关 s1 → w2 → 灯 l1；w1 → 开关 s2 → w3 → 灯 l2")}</p>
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
      <div className="grid gap-3 md:grid-cols-2">
        <div className="font-mono text-[11px]">
          <div className="text-muted">{t("knowledge base (assumables: ok_cb1, ok_s1, ok_s2, ok_l1, ok_l2)", "知识库（可假设项 assumables：ok_cb1、ok_s1、ok_s2、ok_l1、ok_l2）")}</div>
          <ul>
            {CIRCUIT.map((c, i) => (
              <li key={i}>{clauseText(c.head, c.body)}</li>
            ))}
          </ul>
          <div className="mt-1 text-muted">{t("observations", "观测")}</div>
          <div>{observationFacts(obs).join(", ") || "–"}</div>
        </div>
        <div className="font-mono text-[11px]">
          <div className="text-muted">{t("bottom-up conflict finding: atom, and the assumables it depends on", "自底向上找冲突：原子，以及它依赖的可假设项")}</div>
          <ol>
            {derived.map((s, i) => (
              <li key={i} className={s.atom === "false" ? "text-warning" : ""}>
                {s.atom} {showSet(s.assumptions)} <span className="text-muted">{t(`by clause ${s.clause + 1}`, `由第 ${s.clause + 1} 条子句`)}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
      <p className="font-mono text-xs">
        {t("minimal conflicts", "极小冲突")}: {conflicts.length ? conflicts.map((c) => showSet(c.map((x) => `ok_${x}`))).join("  ") : t("none", "无")}
      </p>
      <p className="font-mono text-xs">
        {t("diagnoses (minimal sets of abnormal components)", "诊断（异常部件的极小集合）")}: <span className="text-solution">{diags.map((d) => showSet(d)).join("  ")}</span>
      </p>
      <p className="text-sm">
        {conflicts.length === 0
          ? t("Nothing contradicts the assumption that every component is ok, so the only diagnosis is the empty set.", "没有任何东西与“每个部件都正常”的假设矛盾，所以唯一的诊断是空集。")
          : t(
              `Each conflict says that not all of its components can be working normally. A diagnosis picks at least one component from every conflict and is minimal: here ${diags.filter((d) => d.length === 1).length} single faults and ${diags.filter((d) => d.length > 1).length} larger diagnoses explain the observations.`,
              `每个冲突说明其中的部件不可能全都正常。诊断从每个冲突中至少选一个部件，并且是极小的：这里有 ${diags.filter((d) => d.length === 1).length} 个单一故障和 ${diags.filter((d) => d.length > 1).length} 个更大的诊断能解释这些观测。`,
            )}
      </p>
    </div>
  );
}

export function DiagnosisTable({ rows = diagnosisTable() }: { rows?: DiagnosisRow[] }) {
  const { t } = useT();
  const names = useNames();
  return (
    <div className="space-y-2" data-diagnosis-table={rows.map((r) => `${r.id}:${r.conflicts.length}/${r.diagnoses.length}/${r.singles}`).join(";")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("observed (switches up unless stated)", "观测（除注明外开关都朝上）")}</th>
              <th className="pr-3 font-normal">{t("conflicts", "冲突")}</th>
              <th className="font-normal">{t("diagnoses", "诊断")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-line align-top">
                <td className="pr-3">{names.caseName(r.id)}</td>
                <td className="pr-3">{r.conflicts.map((c) => showSet(c)).join(" ") || "–"}</td>
                <td>{r.diagnoses.map((d) => showSet(d)).join(" ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          "Seeing l2 lit does not clear the breaker, because the knowledge base only describes what ok components do: it never says that an abnormal breaker cuts the power, so a breaker that is abnormal but still conducts is consistent with everything observed. To use the lit light as evidence for the breaker, the model needs more, such as fault models (how broken components behave) or a probability for each fault. Turning a switch down removes the conflict that needed it, and not observing l2 has the same effect as seeing it lit: consistency-based diagnosis only reasons from contradictions.",
          "看到 l2 亮并不能排除断路器，因为知识库只描述正常部件会做什么：它从未说过异常的断路器会切断电源，所以一个异常但仍导电的断路器与所有观测都一致。要把亮着的灯作为断路器的证据，模型需要更多信息，例如故障模型（损坏的部件如何表现）或每种故障的概率。把开关拨下会去掉依赖它的冲突，而不观测 l2 与看到它亮效果相同：基于一致性的诊断只从矛盾出发推理。",
        )}
      </p>
    </div>
  );
}

/** Consistency-based diagnosis with assumables. */
export function DiagnosisLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const rows = useMemo(() => diagnosisTable(), []);
  const one = rows.find((r) => r.id === "oneDark")!;
  return (
    <div className="space-y-3" data-diagnosis-lab>
      <h3 className="font-medium">{t("Diagnosis: which components can explain what we see?", "诊断：哪些部件能解释我们看到的现象？")}</h3>
      <p className="text-sm">
        {t(
          "A Horn knowledge base can describe how a system behaves when its parts work. Make each part's normal working an assumable, an atom we are willing to assume unless it leads to a contradiction. When observations contradict the predictions, some set of assumables must be given up. A conflict is a set of assumables that, together with the knowledge base and the observations, implies false; a diagnosis is a minimal set of components which, if abnormal, leaves no conflict standing.",
          "霍恩（Horn）知识库可以描述一个系统在各部分正常工作时的行为。把每个部件的正常工作设为可假设项（assumable），即只要不导致矛盾就愿意假设的原子。当观测与预测矛盾时，必须放弃某些可假设项。冲突是这样一组可假设项：它与知识库和观测一起推出 false；诊断是部件的一个极小集合，若这些部件异常，就不再有冲突。",
        )}
      </p>
      <Predict
        question={{
          en: "A breaker feeds two switched lights. Both switches are up; light l1 is dark but light l2 is lit. The knowledge base says only how ok components behave. How many single-component diagnoses are there?",
          zh: "一个断路器为两盏带开关的灯供电。两个开关都朝上；灯 l1 暗，但灯 l2 亮。知识库只说明正常部件如何工作。有多少个单一部件诊断？",
        }}
        options={[
          { en: "1", zh: "1" },
          { en: "2: switch s1 or light l1, since l2 shows the breaker works", zh: "2：开关 s1 或灯 l1，因为 l2 说明断路器正常" },
          { en: "3", zh: "3" },
          { en: "None: a single fault cannot explain it", zh: "没有：单一故障无法解释" },
        ]}
        answer={one.singles === 3 ? 2 : one.singles === 2 ? 1 : one.singles === 1 ? 0 : 3}
        explanation={{
          en: `${one.singles}: {cb1}, {s1} and {l1}. The only conflict is {ok_cb1, ok_s1, ok_l1}, from the dark l1. The lit l2 is consistent with every component being ok, so it raises no conflict, and nothing in the knowledge base lets it vouch for the breaker.`,
          zh: `${one.singles} 个：{cb1}、{s1} 和 {l1}。唯一的冲突是由暗着的 l1 得出的 {ok_cb1, ok_s1, ok_l1}。亮着的 l2 与所有部件都正常相一致，所以不产生冲突，而知识库中也没有任何内容能让它为断路器作证。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <DiagnosisExplorer />
          <DiagnosisTable rows={rows} />
        </>
      )}
    </div>
  );
}
