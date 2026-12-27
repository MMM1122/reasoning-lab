"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider, Toggle } from "@/components/simulation/StatePanel";
import { chainingComparison, forwardChain, HORN_EXAMPLES, topDownProve, type ChainingComparison, type HornRule, type TopDownResult } from "@/lib/algorithms/logic";

const clauseText = (rules: HornRule[], id: string | undefined) => {
  const r = rules.find((x) => x.id === id);
  return r ? `${r.id}: ${r.body.join(" ∧ ")} → ${r.head}` : "";
};
const answer = (goals: string[]) => `yes ← ${goals.length ? goals.join(" ∧ ") : "□"}`;

/** One step-by-step trace of the top-down procedure, as a list ending at step `shown`. Only the last 25 steps up to it are listed. */
export function TopDownView({ res, rules, shown }: { res: TopDownResult; rules: HornRule[]; shown: number }) {
  const { t } = useT();
  const upto = res.steps.slice(0, shown);
  const from = Math.max(0, upto.length - 25);
  const status = res.proved ? "proved" : res.cutoff ? "cutoff" : "failed";
  return (
    <div className="space-y-2">
      <ol className="list-none space-y-0.5 font-mono text-[12px]" start={from + 1} data-topdown-trace={res.steps.length}>
        {from > 0 && <li className="text-muted">{t(`… ${from} earlier steps`, `……前面还有 ${from} 步`)}</li>}
        {upto.slice(from).map((s, k) => {
          const i = from + k;
          const pad = { paddingLeft: `${Math.min(s.depth, 8) * 0.6}rem` };
          return (
            <li key={i} style={pad} className={i === shown - 1 ? "text-fg" : "text-muted"}>
              <span className="mr-1 text-muted">{i + 1}.</span>
              {s.kind === "resolve" ? (
                <>
                  {answer(s.goals)} · {t("select", "选择")} <span className="text-accent">{s.selected}</span> · {t("use", "使用")} {s.clause === "fact" ? t(`the fact ${s.selected}`, `事实 ${s.selected}`) : clauseText(rules, s.clause)} ⟶ {answer(s.after ?? [])}
                </>
              ) : s.kind === "fail" ? (
                <span className="text-[var(--error)]">{t(`no clause has ${s.selected} as its head: this branch fails, back to the last choice`, `没有以 ${s.selected} 为头的子句：此分支失败，回到上一个选择`)}</span>
              ) : s.kind === "loop" ? (
                <span className="text-[var(--warning)]">{t(`${s.selected} is already being proved higher up this branch (loop check): abandon the branch`, `${s.selected} 已在此分支更上层被证明中（环路检查，loop check）：放弃此分支`)}</span>
              ) : s.kind === "proved" ? (
                <span className="text-accent">{t("yes ← □: the answer clause is empty, so the query is proved", "yes ← □：回答子句为空，查询得证")}</span>
              ) : (
                <span className="text-[var(--warning)]">{t(`stopped after ${res.resolutions} clause uses without finishing`, `使用 ${res.resolutions} 次子句后仍未结束，已停止`)}</span>
              )}
            </li>
          );
        })}
      </ol>
      {shown >= res.steps.length && (
        <p className="text-sm" data-topdown-result={status} data-topdown-count={`${res.resolutions}|${res.selected.length}`}>
          {status === "proved"
            ? t(`Proved, with ${res.resolutions} clause uses; the procedure selected ${res.selected.length} different atoms.`, `得证，共使用子句 ${res.resolutions} 次；过程选择过 ${res.selected.length} 个不同的原子。`)
            : status === "failed"
              ? t(`Every choice failed after ${res.resolutions} clause uses, so the query does not follow from the knowledge base.`, `使用子句 ${res.resolutions} 次后所有选择都失败，所以该查询不能由知识库推出。`)
              : t(`Did not finish: depth-first search kept going down a cyclic branch and was stopped after ${res.resolutions} clause uses.`, `未结束：深度优先搜索一直沿着一个有环的分支往下走，在使用子句 ${res.resolutions} 次后被停止。`)}
        </p>
      )}
    </div>
  );
}

function TopDownTrace({ res, rules }: { res: TopDownResult; rules: HornRule[] }) {
  const { t } = useT();
  const [shown, setShown] = useState(1);
  return (
    <div className="space-y-2">
      <div className="max-w-sm">
        <Slider label={t("top-down steps shown", "显示的自顶向下步骤")} value={Math.min(shown, res.steps.length)} min={1} max={res.steps.length} onChange={setShown} />
      </div>
      <TopDownView res={res} rules={rules} shown={Math.min(shown, res.steps.length)} />
    </div>
  );
}

/** The top-down procedure on the knowledge base typed above, for a query chosen from its atoms. */
export function TopDownBlock({ text, facts, rules, atoms }: { text: string; facts: string[]; rules: HornRule[]; atoms: string[] }) {
  const { t } = useT();
  const [pick, setPick] = useState(HORN_EXAMPLES.rain.query);
  const [loopCheck, setLoopCheck] = useState(true);
  const query = atoms.includes(pick) ? pick : (atoms[atoms.length - 1] ?? "");
  const res = useMemo(() => topDownProve(facts, rules, query ? [query] : [], { loopCheck }), [facts, rules, query, loopCheck]);
  const forwardAtoms = useMemo(() => forwardChain(facts, rules).inferred.size, [facts, rules]);
  return (
    <div className="space-y-3 border-t border-line pt-3" data-topdown>
      <h3 className="font-medium">{t("Top-down proof (backward chaining)", "自顶向下证明（backward chaining，反向链接）")}</h3>
      <p className="text-sm">
        {t(
          "Forward chaining starts from the facts and derives everything it can. The top-down procedure starts from the query instead. Its answer clause, yes ← query, says what is left to prove; each step selects the leftmost atom and replaces it by the body of a clause with that atom as its head (a fact has an empty body). When the answer clause becomes empty, the query is proved. When no clause fits, the search backs up to its last choice and tries the next clause: facts first, then rules in the order written.",
          "前向链接从事实出发，推出能推出的一切。自顶向下过程则从查询出发。它的回答子句（answer clause）yes ← 查询，记录还剩什么要证明；每一步选择最左边的原子，并用以该原子为头的某个子句的体替换它（事实的体为空）。回答子句变空时，查询得证。没有子句可用时，搜索退回到上一个选择，改试下一个子句：先试事实，再按书写顺序试规则。",
        )}
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex min-w-0 max-w-full items-center gap-2 text-sm">
          {t("Query", "查询")}
          <select className={`${selectClass} max-w-full`} value={query} onChange={(e) => setPick(e.target.value)}>
            {atoms.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <Toggle label={t("loop check", "环路检查（loop check）")} checked={loopCheck} onChange={setLoopCheck} />
      </div>
      {query && <TopDownTrace key={`${text}|${query}|${loopCheck}`} res={res} rules={rules} />}
      {query && (
        <p className="text-[12.5px] text-muted" data-topdown-vs={`${forwardAtoms}|${res.selected.length}`}>
          {t(
            `For comparison, forward chaining derives ${forwardAtoms} atoms from this knowledge base whatever the query; the top-down procedure selected ${res.selected.length} atoms for ${query}, including any it failed to prove.`,
            `作为对照，无论查询是什么，前向链接都从这个知识库推出 ${forwardAtoms} 个原子；自顶向下过程为 ${query} 选择了 ${res.selected.length} 个原子，包括没能证明的。`,
          )}
        </p>
      )}
    </div>
  );
}

const EXAMPLE_NAMES: Record<string, [string, string]> = {
  rain: ["Rain example", "下雨例子"],
  rainFail: ["Rain example", "下雨例子"],
  many: ["Rain example with more facts", "事实更多的下雨例子"],
  rooms: ["Rooms with a two-way door", "有双向门的房间"],
};

/** Forward chaining against the top-down procedure, with and without the loop check, on fixed knowledge bases. */
export function ChainingTable({ rows }: { rows: ChainingComparison[] }) {
  const { t } = useT();
  const td = (r: TopDownResult) => (r.cutoff ? t(`did not finish (stopped at ${r.resolutions})`, `未结束（在 ${r.resolutions} 处停止）`) : `${r.resolutions} / ${r.selected.length}`);
  const many = rows.find((r) => r.id === "many")!;
  const fail = rows.find((r) => r.id === "rainFail")!;
  const rooms = rows.find((r) => r.id === "rooms")!;
  return (
    <div className="space-y-2">
      <div className="max-w-full overflow-x-auto">
        <table className="border border-line text-[12px]" data-chaining-table={rows.map((r) => `${r.forwardAtoms}:${r.withCheck.resolutions}/${r.withCheck.selected.length}:${r.withoutCheck.cutoff ? "x" : r.withoutCheck.resolutions}`).join("|")}>
          <thead className="bg-surface text-muted">
            <tr>
              <th className="px-2 py-1 text-left font-normal">{t("Knowledge base, query", "知识库，查询")}</th>
              <th className="px-2 py-1 font-normal">{t("Follows?", "能推出？")}</th>
              <th className="px-2 py-1 font-normal">{t("Forward: atoms derived", "前向：推出的原子")}</th>
              <th className="px-2 py-1 font-normal">{t("Top-down with loop check: clause uses / atoms", "自顶向下带环路检查：子句次数 / 原子")}</th>
              <th className="px-2 py-1 font-normal">{t("Without loop check", "不带环路检查")}</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-line">
                <td className="px-2 py-0.5">
                  {t(EXAMPLE_NAMES[r.id][0], EXAMPLE_NAMES[r.id][1])}, {r.query}
                </td>
                <td className="px-2 py-0.5 text-center">{r.entailed ? t("yes", "是") : t("no", "否")}</td>
                <td className="px-2 py-0.5 text-center">{r.forwardAtoms}</td>
                <td className="px-2 py-0.5 text-center">{td(r.withCheck)}</td>
                <td className="px-2 py-0.5 text-center">{td(r.withoutCheck)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          `Forward chaining derives everything it can, whatever the query: ${many.forwardAtoms} atoms in the knowledge base with more facts, where the top-down procedure touches only ${many.withCheck.selected.length} atoms to prove ${many.query}. The top-down procedure pays in other cases. When the query does not follow, it must try every way before it can say no (${fail.query}: ${fail.withCheck.resolutions} clause uses, reaching WetGround by a second route, Sprinkler, after Night fails). On the rooms knowledge base, without the loop check it never finishes; with it, ${rooms.withCheck.resolutions} clause uses. Forward chaining adds each atom at most once, so it always stops.`,
          `无论查询是什么，前向链接都推出它能推出的一切：在事实更多的知识库中推出 ${many.forwardAtoms} 个原子，而自顶向下过程证明 ${many.query} 只需 ${many.withCheck.selected.length} 个。自顶向下在别的情况下要付出代价。查询不能推出时，它必须试遍所有途径才能说“否”（${fail.query}：使用子句 ${fail.withCheck.resolutions} 次，在 Night 失败后又经第二条路线 Sprinkler 去证明 WetGround）。在房间知识库中，不带环路检查时它永远不会结束；带上环路检查则使用子句 ${rooms.withCheck.resolutions} 次。前向链接每个原子最多加入一次，所以总会停止。`,
        )}
      </p>
    </div>
  );
}

export function ChainingCompare() {
  const { t } = useT();
  const rows = useMemo(() => chainingComparison(), []);
  const rooms = rows.find((r) => r.id === "rooms")!;
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="space-y-3 border-t border-line pt-3" data-chaining>
      <h3 className="font-medium">{t("Forward chaining against the top-down procedure", "前向链接与自顶向下过程对比")}</h3>
      <pre className="max-w-full overflow-x-auto border border-line bg-bg/60 px-2 py-1 font-mono text-[12px]">{HORN_EXAMPLES.rooms.text}</pre>
      <Predict
        question={{ en: "On this rooms knowledge base, the top-down procedure without a loop check is asked for InGarden. What happens?", zh: "在这个房间知识库上，不带环路检查的自顶向下过程被问到 InGarden。会发生什么？" }}
        options={[
          { en: "It proves InGarden", zh: "它证明了 InGarden" },
          { en: "It reports that InGarden does not follow", zh: "它报告 InGarden 不能推出" },
          { en: "It never finishes", zh: "它永远不会结束" },
        ]}
        answer={rooms.withoutCheck.cutoff ? 2 : rooms.withoutCheck.proved ? 0 : 1}
        explanation={{
          en: `It never finishes. To prove InHall it tries the first rule with InHall as its head, InKitchen → InHall, which asks for InKitchen, which asks for InHall again, and so on. Depth-first search follows this branch forever and never reaches the second rule, InStudy → InHall; here it was stopped after ${rooms.withoutCheck.resolutions} clause uses. With the loop check, the branch is abandoned as soon as InKitchen appears below itself, and the proof takes ${rooms.withCheck.resolutions} clause uses. InGarden does follow: forward chaining derives it.`,
          zh: `它永远不会结束。为了证明 InHall，它先试第一条以 InHall 为头的规则 InKitchen → InHall，这要求证明 InKitchen，而 InKitchen 又要求证明 InHall，如此往复。深度优先搜索永远沿着这个分支走下去，到不了第二条规则 InStudy → InHall；这里在使用子句 ${rooms.withoutCheck.resolutions} 次后被停止。带上环路检查，InKitchen 一出现在自己下方，该分支就被放弃，证明只需使用子句 ${rooms.withCheck.resolutions} 次。InGarden 确实能推出：前向链接推出了它。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <ChainingTable rows={rows} />}
    </div>
  );
}
