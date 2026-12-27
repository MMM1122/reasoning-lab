"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { entails, parse, resolutionComparison, show, resolutionRefutation, RESOLUTION_EXAMPLES, showClause, type ResolutionResult } from "@/lib/algorithms/logic";

export const RESOLUTION_NAMES: Record<string, [string, string]> = {
  modusPonens: ["Modus ponens", "肯定前件（modus ponens）"],
  disjunction: ["A disjunction (not Horn)", "析取（非 Horn）"],
  rain: ["Rain chain", "下雨链"],
  cases: ["Proof by cases (not Horn)", "分情况证明（非 Horn）"],
  converse: ["The converse (not entailed)", "逆命题（不蕴涵）"],
};

/** Resolution refutation on small examples, with the proof picked out of everything generated. */
export function ResolutionLab() {
  const { t } = useT();
  const [id, setId] = useState("cases");
  const [revealed, setRevealed] = useState(false);
  const cases = useMemo(() => resolutionRefutation(RESOLUTION_EXAMPLES.cases.kb.map(parse), parse(RESOLUTION_EXAMPLES.cases.query)), []);
  return (
    <div className="space-y-3" data-resolution>
      <p className="text-sm">
        {t(
          "Forward and top-down chaining need Horn clauses. Resolution works on any clauses. To show KB ⊨ α, add ¬α to the KB, turn everything into clauses (CNF), and look for a contradiction: two clauses that contain a literal and its negation resolve into one clause with both literals removed and the rest joined. Deriving the empty clause □ means KB ∧ ¬α cannot be true, so α follows. If a whole round adds no new clause, there is no proof, and α does not follow.",
          "前向链接和自顶向下链接需要 Horn 子句，归结（resolution）则适用于任何子句。要证明 KB ⊨ α，就把 ¬α 加入 KB，把一切化为子句（CNF），然后寻找矛盾：两个子句若分别含有某个文字及其否定，就可归结为一个新子句，去掉这对文字，把其余文字合并。推出空子句 □ 意味着 KB ∧ ¬α 不可能为真，所以 α 成立。如果一整轮都没有新子句，就不存在证明，α 不成立。",
        )}
      </p>
      <Predict
        question={{ en: "KB: A ∨ B, A → C, B → C. Forward chaining cannot use A ∨ B, so it cannot derive C. Can resolution prove C?", zh: "KB：A ∨ B、A → C、B → C。前向链接无法利用 A ∨ B，所以推不出 C。归结能证明 C 吗？" }}
        options={[
          { en: "Yes", zh: "能" },
          { en: "No, it also needs Horn clauses", zh: "不能，它也需要 Horn 子句" },
        ]}
        answer={cases.entailed ? 0 : 1}
        explanation={{
          en: `Yes, in ${cases.proof.length} resolution steps: A ∨ B with ¬A ∨ C gives B ∨ C; that with ¬B ∨ C gives C; and C with the negated query ¬C gives □. Along the way the search generated ${cases.clauses.length - cases.inputCount} clauses, most of which the proof does not use. Resolution is refutation-complete for propositional logic: whenever KB ⊨ α, some sequence of resolutions reaches □.`,
          zh: `能，用 ${cases.proof.length} 步归结：A ∨ B 与 ¬A ∨ C 得到 B ∨ C；它再与 ¬B ∨ C 得到 C；C 与否定的查询 ¬C 得到 □。在此过程中搜索一共生成了 ${cases.clauses.length - cases.inputCount} 个子句，其中大部分证明并不使用。归结对命题逻辑是反驳完备的（refutation-complete）：只要 KB ⊨ α，总有一串归结能到达 □。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <label className="flex max-w-xs flex-col gap-0.5 font-mono text-xs text-muted">
            {t("Example", "例子")}
            <select className={selectClass} value={id} onChange={(e) => setId(e.target.value)}>
              {Object.keys(RESOLUTION_EXAMPLES).map((k) => (
                <option key={k} value={k}>
                  {t(...RESOLUTION_NAMES[k])}
                </option>
              ))}
            </select>
          </label>
          <ResolutionView id={id} />
          <ResolutionTable />
        </>
      )}
    </div>
  );
}

const origin = (r: ResolutionResult, i: number, t: (en: string, zh: string) => string) => {
  const f = r.clauses[i].from;
  if (f.kind === "kb") return t(`KB formula ${f.formula + 1}`, `KB 第 ${f.formula + 1} 条`);
  if (f.kind === "query") return t("negated query", "否定的查询");
  return t(`resolve ${f.parents[0] + 1} and ${f.parents[1] + 1} on ${r.vars[f.on - 1]} (round ${f.round})`, `${f.parents[0] + 1} 与 ${f.parents[1] + 1} 在 ${r.vars[f.on - 1]} 上归结（第 ${f.round} 轮）`);
};

/** The input clauses, the proof, and the verdict for one example. */
export function ResolutionView({ id }: { id: string }) {
  const { t } = useT();
  const ex = RESOLUTION_EXAMPLES[id];
  const r = useMemo(() => resolutionRefutation(ex.kb.map(parse), parse(ex.query)), [ex]);
  const generated = r.clauses.length - r.inputCount;
  const cex = useMemo(() => entails(ex.kb.map(parse), parse(ex.query)).counterexample, [ex]);
  const cexText = cex ? Object.entries(cex).map(([k, v]) => `${k} = ${v ? 1 : 0}`).join(", ") : "";
  const rows = (idx: number[]) =>
    idx.map((i) => (
      <li key={i} className="whitespace-nowrap">
        <span className="text-muted">{i + 1}.</span> {showClause(r.clauses[i].lits, r.vars)} <span className="text-muted">({origin(r, i, t)})</span>
      </li>
    ));
  return (
    <div className="space-y-2 text-sm" data-resolution-view={`${r.inputCount}|${generated}|${r.proof.length}|${r.entailed ? "yes" : "no"}`}>
      <p>
        {t("KB:", "KB：")} <span className="font-mono">{ex.kb.map((f) => show(parse(f))).join(t(", ", "、"))}</span>
        {t(". Query: ", "。查询：")}
        <span className="font-mono">{ex.query}</span>
        {t(".", "。")}
      </p>
      <div className="overflow-x-auto">
        <div className="text-xs text-muted">{t("Clauses of KB ∧ ¬query", "KB ∧ ¬查询 的子句")}</div>
        <ol className="list-none space-y-0.5 font-mono text-xs" data-resolution-inputs>
          {rows(r.clauses.slice(0, r.inputCount).map((_, i) => i))}
        </ol>
      </div>
      {r.entailed ? (
        <div className="overflow-x-auto">
          <div className="text-xs text-muted">{t("The proof (only the resolvents it uses)", "证明（只列出用到的归结式）")}</div>
          <ol className="list-none space-y-0.5 font-mono text-xs" data-resolution-proof>
            {rows(r.proof)}
          </ol>
        </div>
      ) : null}
      <p data-resolution-verdict>
        {r.entailed
          ? t(
              `□ derived in round ${r.rounds}: KB ∧ ¬${ex.query} is unsatisfiable, so KB ⊨ ${ex.query}. The search generated ${generated} new clauses; the proof uses ${r.proof.length} of them.`,
              `第 ${r.rounds} 轮推出 □：KB ∧ ¬${ex.query} 不可满足，所以 KB ⊨ ${ex.query}。搜索生成了 ${generated} 个新子句，证明用到其中 ${r.proof.length} 个。`,
            )
          : r.cutoff
            ? t(`Stopped at the clause limit without an answer.`, `达到子句上限仍无结论，已停止。`)
            : t(
                `Round ${r.rounds} added no new clause (${generated} generated in all), so □ cannot be derived: KB does not entail ${ex.query}. Model checking finds a model of KB ∧ ¬${ex.query}: ${cexText}.`,
                `第 ${r.rounds} 轮没有新子句（总共生成 ${generated} 个），所以推不出 □：KB 不蕴涵 ${ex.query}。模型检查找到 KB ∧ ¬${ex.query} 的一个模型：${cexText}。`,
              )}
      </p>
    </div>
  );
}

/** Resolution against model checking on every example. */
export function ResolutionTable() {
  const { t } = useT();
  const rows = useMemo(() => resolutionComparison(), []);
  return (
    <div className="space-y-1">
      <div className="overflow-x-auto">
        <table className="whitespace-nowrap border border-line font-mono text-[11.5px]" data-resolution-table={rows.map((r) => `${r.rows}:${r.generated}/${r.proofSteps}`).join("|")}>
          <thead>
            <tr className="text-muted">
              <th className="px-2 text-left font-normal">{t("example", "例子")}</th>
              <th className="px-2 text-right font-normal">{t("truth-table rows", "真值表行数")}</th>
              <th className="px-2 text-right font-normal">{t("input clauses", "输入子句")}</th>
              <th className="px-2 text-right font-normal">{t("clauses generated", "生成的子句")}</th>
              <th className="px-2 text-right font-normal">{t("used in the proof", "证明用到")}</th>
              <th className="px-2 text-left font-normal">{t("entailed?", "蕴涵？")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-line">
                <td className="px-2">{t(...RESOLUTION_NAMES[r.id])}</td>
                <td className="px-2 text-right">{r.rows}</td>
                <td className="px-2 text-right">{r.inputClauses}</td>
                <td className="px-2 text-right">{r.generated}</td>
                <td className="px-2 text-right">{r.entailed ? r.proofSteps : "–"}</td>
                <td className="px-2">{r.entailed === r.modelCheck ? (r.entailed ? t("yes (both agree)", "是（两者一致）") : t("no (both agree)", "否（两者一致）")) : t("they disagree", "两者不一致")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          "Model checking enumerates all 2ⁿ rows whatever the KB looks like; resolution's work depends on the clauses, and it generates many clauses that the final proof never uses. On examples this small both are cheap. In general neither escapes the worst case, since propositional entailment is co-NP-complete, but with a good order of resolutions a proof can be far shorter than a truth table.",
          "模型检查无论 KB 是什么样都要枚举全部 2ⁿ 行；归结的工作量取决于子句，而且会生成许多最终证明用不到的子句。在这么小的例子上两者都很便宜。一般情况下两者都逃不过最坏情形，因为命题蕴涵是 co-NP 完全的，但若归结的顺序选得好，证明可以比真值表短得多。",
        )}
      </p>
    </div>
  );
}
