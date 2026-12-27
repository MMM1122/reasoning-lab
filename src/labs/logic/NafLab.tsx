"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { nafChangeTable, nafConsequences, NAF_PRESETS, parseNaf, stratify, type NafClause, type NafPresetId } from "@/lib/algorithms/naf";

type PresetId = NafPresetId | "custom";
const preset = (id: NafPresetId) => NAF_PRESETS.find((p) => p.id === id)!;
const list = (xs: readonly string[]) => (xs.length ? xs.join(", ") : "–");
const clauseText = (c: NafClause) => (c.pos.length + c.neg.length ? `${c.head} <- ${[...c.pos, ...c.neg.map((a) => `not ${a}`)].join(" & ")}` : `${c.head}.`);

/** A knowledge base with `not` in; strata, the bottom-up derivation and the effect of one added fact out. */
export function NafExplorer({ initial = "lights", initialAdd = "" }: { initial?: NafPresetId; initialAdd?: string }) {
  const { t, tb } = useT();
  const textOf = (id: NafPresetId) => `% ${tb(preset(id).comment)}\n${preset(id).clauses}`;
  const [pid, setPid] = useState<PresetId>(initial);
  const [text, setText] = useState(() => textOf(initial));
  const [add, setAdd] = useState(initialAdd);
  const parsed = useMemo(() => {
    try {
      return { kb: parseNaf(text), error: null };
    } catch (e) {
      return { kb: null, error: (e as Error).message };
    }
  }, [text]);
  const kb = parsed.kb;
  const st = kb ? stratify(kb) : null;
  const res = kb ? nafConsequences(kb) : null;
  const candidates = kb && res ? [...new Set(kb.flatMap((c) => [...c.pos, ...c.neg]))].filter((a) => !res.derived.includes(a)).sort() : [];
  const adding = candidates.includes(add) ? add : "";
  const after = kb && res && adding ? nafConsequences([...kb, { head: adding, pos: [], neg: [] }]) : null;
  const lost = after ? res!.derived.filter((x) => !after.derived.includes(x)) : [];
  const gained = after ? after.derived.filter((x) => !res!.derived.includes(x) && x !== adding) : [];
  const name = (id: PresetId) => (id === "birds" ? t("birds and penguins", "鸟与企鹅") : id === "lights" ? t("lights with default assumptions", "带默认假设的电灯") : id === "loop" ? t("a negative loop", "否定循环") : t("edited", "已编辑"));
  const tag = !kb ? "error" : !res ? `${pid}|not-stratified|${"cycle" in st! ? st.cycle.join(",") : ""}` : `${pid}|${list(res.derived)}|${adding || "-"}|${list(lost)}|${list(gained)}`;
  const top = res ? Math.max(0, ...Object.values(res.strata)) : 0;
  return (
    <div className="space-y-2 border border-line p-3 text-sm" data-naf={tag}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("example", "示例")}</span>
          <select
            className={selectClass}
            value={pid}
            onChange={(e) => {
              const id = e.target.value as PresetId;
              setPid(id);
              setAdd("");
              if (id !== "custom") setText(textOf(id));
            }}
          >
            {(["birds", "lights", "loop", "custom"] as PresetId[]).map((id) => (
              <option key={id} value={id}>
                {name(id)}
              </option>
            ))}
          </select>
        </label>
        {res && (
          <label className="flex flex-col gap-0.5">
            <span className="font-mono text-muted">{t("add a fact", "加入一个事实")}</span>
            <select className={selectClass} value={adding} onChange={(e) => setAdd(e.target.value)}>
              <option value="">{t("none", "无")}</option>
              {candidates.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <textarea
        aria-label={t("knowledge base", "知识库")}
        className="h-36 w-full border border-line bg-surface p-2 font-mono text-xs"
        wrap="off"
        value={text}
        spellCheck={false}
        onChange={(e) => {
          setText(e.target.value);
          setPid("custom");
        }}
      />
      {parsed.error && <p className="font-mono text-xs text-err">{t(`Cannot read the knowledge base: ${parsed.error}`, `无法读取知识库：${parsed.error}`)}</p>}
      {kb && !res && st && "cycle" in st && (
        <p className="text-warning">
          {t(
            `Not stratified: ${st.cycle.join(" and ")} depend negatively on themselves through a cycle, so there is no order in which every "not" is decided before it is used. Bottom-up evaluation stops here; such knowledge bases need a different semantics, such as stable models, under which this one has two answers.`,
            `不可分层：${st.cycle.join(" 和 ")} 通过一个循环否定地依赖于自身，所以不存在一个顺序能让每个 not 在使用前就被确定。自底向上求值到此为止；这样的知识库需要别的语义，例如稳定模型（stable model），在它之下这个知识库有两个答案。`,
          )}
        </p>
      )}
      {res && kb && (
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1 font-mono text-xs">
            <div className="text-muted">{t("strata (an atom under not sits in a lower stratum than the head)", "分层（not 之下的原子所在的层低于头部）")}</div>
            {Array.from({ length: top + 1 }, (_, s) => (
              <div key={s}>
                {t(`stratum ${s}:`, `第 ${s} 层：`)} {Object.keys(res.strata).filter((a) => res.strata[a] === s).join(", ")}
              </div>
            ))}
          </div>
          <ul className="list-none space-y-0.5 font-mono text-xs">
            <li className="list-none text-muted">{t("bottom-up, one stratum at a time", "自底向上，一次一层")}</li>
            {res.steps.map((s, k) => (
              <li key={k} className="list-none">
                {k + 1}. {t(`stratum ${s.stratum}: ${s.atom} by "${clauseText(kb[s.clause])}"`, `第 ${s.stratum} 层：${s.atom}，由“${clauseText(kb[s.clause])}”`)}
                {s.failed.length > 0 && <span className="text-muted">{t(` (${s.failed.join(", ")} failed)`, `（${s.failed.join("、")} 已失败）`)}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {res && (
        <p className="font-mono text-xs">
          {t("conclusions:", "结论：")} {list(res.derived)}
        </p>
      )}
      {after && (
        <p className={lost.length ? "text-warning" : ""}>
          {t(`Adding ${adding} as a fact: lost ${list(lost)}; gained ${list(gained)}.`, `把 ${adding} 作为事实加入：失去 ${list(lost)}；得到 ${list(gained)}。`)}{" "}
          {lost.length > 0 && t("A new fact removed a conclusion, which definite clauses can never do.", "一个新事实去掉了一个结论，这是确定子句永远做不到的。")}
        </p>
      )}
    </div>
  );
}

/** Every single added fact for the two stratified examples, and what it does to the conclusions. */
export function NafTable() {
  const { t } = useT();
  const rows = useMemo(() => nafChangeTable(), []);
  return (
    <div className="space-y-2 overflow-x-auto" data-naf-table={rows.map((r) => `${r.preset}+${r.added}:${r.lost.join(",") || "-"}/${r.gained.join(",") || "-"}`).join(";")}>
      <table className="font-mono text-xs">
        <thead>
          <tr className="text-left text-muted">
            <th className="pr-3 font-normal">{t("added fact", "加入的事实")}</th>
            <th className="pr-3 font-normal">{t("conclusions lost", "失去的结论")}</th>
            <th className="font-normal">{t("conclusions gained", "得到的结论")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.preset}${r.added}`} className="border-t border-line">
              <td className="pr-3">{r.added}</td>
              <td className="pr-3">{list(r.lost)}</td>
              <td>{list(r.gained)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm">
        {t(
          "Every added fact removes something. In the bird example, learning penguin adds abnormal, so flies, which rested on abnormal having failed, is withdrawn. In the light example, a tripped breaker withdraws three conclusions and adds dark_l1, because dark_l1 was itself derived from lit_l1 failing. With definite clauses alone, adding a fact can only add conclusions (the consequences are monotonic); negation as failure makes reasoning non-monotonic. That is what the complete-knowledge assumption buys and costs: an agent can act on defaults without listing every exception, but each default conclusion is only as good as the claim that the knowledge base mentions everything relevant.",
          "每个加入的事实都会去掉一些东西。在鸟的例子中，得知 penguin 会加入 abnormal，于是依赖“abnormal 已失败”的 flies 被撤回。在电灯的例子中，断路器跳闸撤回三个结论并加入 dark_l1，因为 dark_l1 本身就是从 lit_l1 失败推出的。只用确定子句时，加入事实只会增加结论（推论是单调的，monotonic）；否定即失败使推理变得非单调（non-monotonic）。这正是完全知识假设的收益与代价：智能体可以按默认行事而不必列出所有例外，但每个默认结论的可靠程度，只取决于“知识库提到了所有相关事物”这一说法有多可靠。",
        )}
      </p>
    </div>
  );
}

export function NafLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="space-y-3 border-t border-line pt-4" data-naf-lab>
      <h3 className="font-medium">{t("Negation as failure: concluding from what cannot be derived", "否定即失败（negation as failure）：从推不出的东西得出结论")}</h3>
      <p className="text-sm">
        {t(
          'Definite clauses cannot say "unless". Negation as failure adds body literals "not c", read under the complete-knowledge assumption: the knowledge base mentions every way an atom can be true, so an atom that cannot be derived is false. To keep this well defined, each atom gets a stratum, at least that of the atoms in its positive body literals and above that of every atom under "not". The consequences are then derived bottom-up one stratum at a time, so "not c" is used only after every clause that could derive c has been tried.',
          "确定子句无法表达“除非”。否定即失败加入形如 not c 的体部文字，并按完全知识假设（complete-knowledge assumption）解读：知识库列出了一个原子为真的所有方式，所以推不出的原子为假。为使其良定义，每个原子都有一个层（stratum），不低于它正体部文字中原子的层，且高于每个 not 之下原子的层。然后一次一层地自底向上推导结论，这样 not c 只在所有可能推出 c 的子句都试过之后才被使用。",
        )}
      </p>
      <Predict
        question={{
          en: "In the light example the conclusions are live_outside, up_s1, live_w1, live_w2 and lit_l1. What happens when the fact tripped_cb1 (the breaker has tripped) is added?",
          zh: "在电灯的例子中，结论是 live_outside、up_s1、live_w1、live_w2 和 lit_l1。加入事实 tripped_cb1（断路器跳闸了）后会怎样？",
        }}
        options={[
          { en: "Nothing is lost: adding a fact never removes a conclusion", zh: "什么都不会失去：加入事实从不去掉结论" },
          { en: "live_w1, live_w2 and lit_l1 are lost, and dark_l1 is gained", zh: "失去 live_w1、live_w2 和 lit_l1，并得到 dark_l1" },
          { en: "Only live_w1 is lost", zh: "只失去 live_w1" },
          { en: "The knowledge base becomes inconsistent", zh: "知识库变得不一致" },
        ]}
        answer={1}
        onReveal={() => setRevealed(true)}
        explanation={{
          en: "live_w1 needed tripped_cb1 to fail; with it a fact, live_w1 cannot be derived, and live_w2 and lit_l1 depended on live_w1. dark_l1, which needs lit_l1 to fail, is now derived in the top stratum. Nothing is inconsistent: there is no clause with false as its head.",
          zh: "live_w1 需要 tripped_cb1 失败；它成为事实后，live_w1 推不出来，而 live_w2 和 lit_l1 都依赖 live_w1。需要 lit_l1 失败的 dark_l1 现在在最高层被推出。并没有不一致：没有以 false 为头的子句。",
        }}
      />
      {revealed && (
        <>
          <NafExplorer />
          <NafTable />
        </>
      )}
    </div>
  );
}
