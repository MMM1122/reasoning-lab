"use client";
import Link from "next/link";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { MODULES, moduleById } from "@/data/modules";
import type { QuestionKind, QuestionTag } from "@/data/questions/types";
import { buttonClass, btnActive, selectClass } from "@/components/simulation/Controls";
import { draftToQuestion, emptyDraft, learnerQuestionId, questionToDraft, type DraftError, type QuestionDraft } from "@/lib/assessment/learnerQuestions";
import { useMyQuestions } from "@/store/myQuestions";
import { useNotebook } from "@/store/notebook";
import { ShareLink } from "@/components/learning/ShareLink";
import { toSharedEntry } from "@/lib/persistence/share";
import { computeLinked, filterColumns, labelColumns, numbersInText, numericColumns, optionForLabel, sourceFits } from "@/lib/assessment/learnerQuestions";
import type { AnswerSource, CompareOp, Reduce } from "@/data/questions/types";
import { useProgress, LEITNER_INTERVALS } from "@/store/progress";

const ASSESSED = MODULES.filter((m) => m.assessed);
const TAGS: { id: QuestionTag; en: string; zh: string }[] = [
  { id: "concept", en: "concept", zh: "概念" },
  { id: "calculation", en: "calculation", zh: "计算" },
  { id: "tracing", en: "tracing", zh: "算法追踪" },
  { id: "prediction", en: "prediction", zh: "预测" },
  { id: "counterexample", en: "counterexample", zh: "反例" },
  { id: "comparison", en: "comparison", zh: "比较" },
  { id: "assumption", en: "assumption", zh: "假设" },
  { id: "failure", en: "when does it fail?", zh: "何时失效？" },
];
const ERR: Record<DraftError, { en: string; zh: string }> = {
  module: { en: "Choose a module.", zh: "请选择模块。" },
  prompt: { en: "Write the question.", zh: "请写出题目。" },
  options: { en: "A multiple-choice question needs at least two non-empty options.", zh: "选择题至少需要两个非空选项。" },
  answer: { en: "Mark the correct answer (for multiple choice, the marked option must not be empty).", zh: "请标出正确答案（选择题中被标记的选项不能为空）。" },
  tolerance: { en: "Tolerance must be a nonnegative number.", zh: "容差必须是非负数。" },
  why: { en: "Explain why the answer is correct: this is where most of the learning happens.", zh: "请解释为何答案正确：大部分学习发生在这里。" },
};

const field = "w-full border border-line bg-bg p-2 font-mono text-[12.5px] text-fg";
const label = "font-mono text-[11px] uppercase tracking-wider text-muted";

/** Write, edit and delete your own practice questions. Saved questions join the Exam Lab and its spaced review. */
export function QuestionEditor() {
  const { t, tb, lang } = useT();
  const { questions, save, remove } = useMyQuestions();
  const records = useProgress((s) => s.questions);
  const entries = useNotebook((s) => s.entries);
  const [draft, setDraft] = useState<QuestionDraft>(() => emptyDraft());
  const [editing, setEditing] = useState<string | null>(null);
  const [errors, setErrors] = useState<DraftError[]>([]);
  const [msg, setMsg] = useState("");
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const set = (p: Partial<QuestionDraft>) => setDraft((d) => ({ ...d, ...p }));

  const submit = () => {
    const id = editing ?? learnerQuestionId(draft.module, Date.now(), Math.random());
    // the module is part of the id; moving a question to another module gives it a new id
    const finalId = editing && !editing.startsWith(draft.module + "-my-") ? learnerQuestionId(draft.module, Date.now(), Math.random()) : id;
    const { question, errors } = draftToQuestion(draft, finalId, ASSESSED.map((m) => m.id));
    setErrors(errors);
    if (!question) return;
    if (editing && finalId !== editing) remove(editing);
    save(question);
    setMsg(editing ? t("Question updated.", "题目已更新。") : t("Question saved. It now appears in the Exam Lab.", "题目已保存，现在会出现在练习实验室中。"));
    setDraft(emptyDraft(draft.module));
    setEditing(null);
  };
  const setKind = (kind: QuestionKind) => set({ kind, answer: kind === "tf" ? "true" : kind === "mcq" ? "0" : "" });

  return (
    <section id="my-questions" className="mt-10 space-y-3">
      <h2 className="font-serif text-2xl">{t("Questions I wrote", "我写的题目")}</h2>
      <p className="max-w-3xl text-sm text-muted">
        {t("Writing a question is a test of understanding in its own right: a good wrong option needs a real misconception behind it. Saved questions join topic, mixed, adaptive and spaced-review practice in the Exam Lab.", "出题本身就是对理解的检验：一个好的错误选项背后需要一个真实的误解。保存的题目会加入练习实验室中的专题、混合、自适应与间隔复习练习。")}{" "}
        <Link href="/exam?mode=mine" className="text-accent underline">
          {t("Practise only my questions", "只练习我写的题目")}
        </Link>
      </p>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <form
          className="space-y-3 border border-line bg-surface/60 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <select className={selectClass} value={draft.module} onChange={(e) => set({ module: e.target.value })} aria-label={t("Module", "模块")}>
              {ASSESSED.map((m) => (
                <option key={m.id} value={m.id}>
                  {tb(m.title)}
                </option>
              ))}
            </select>
            <select className={selectClass} value={draft.kind} onChange={(e) => setKind(e.target.value as QuestionKind)} aria-label={t("Question format", "题目形式")}>
              <option value="mcq">{t("multiple choice", "选择题")}</option>
              <option value="tf">{t("true / false", "判断题")}</option>
              <option value="numeric">{t("numerical answer", "数值题")}</option>
            </select>
          </div>
          <fieldset className="flex flex-wrap gap-1.5">
            <legend className={`${label} mb-1`}>{t("Question type", "题型")}</legend>
            {TAGS.map((tg) => {
              const on = draft.tags.includes(tg.id);
              return (
                <button key={tg.id} type="button" aria-pressed={on} onClick={() => set({ tags: on ? draft.tags.filter((x) => x !== tg.id) : [...draft.tags, tg.id] })} className={on ? btnActive : buttonClass}>
                  {lang === "zh" ? tg.zh : tg.en}
                </button>
              );
            })}
          </fieldset>
          <label className="flex flex-col gap-1">
            <span className={label}>{t("Question", "题目")}</span>
            <textarea className={`${field} min-h-16`} value={draft.prompt} onChange={(e) => set({ prompt: e.target.value })} placeholder={t("e.g. Which node does A* expand after S if h(A) = 5?", "例如：若 h(A) = 5，A* 在 S 之后扩展哪个节点？")} />
          </label>

          {draft.kind === "mcq" && (
            <fieldset className="space-y-1.5">
              <legend className={`${label} mb-1`}>{t("Options (select the correct one)", "选项（选中正确的一项）")}</legend>
              {draft.options.map((o, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input type="radio" name="correct-option" checked={draft.answer === String(i)} onChange={() => set({ answer: String(i), answerSource: null })} aria-label={t(`Option ${i + 1} is correct`, `选项 ${i + 1} 正确`)} />
                  <input className={field} value={o} onChange={(e) => set({ options: draft.options.map((x, j) => (j === i ? e.target.value : x)), answerSource: null })} aria-label={t(`Option ${i + 1}`, `选项 ${i + 1}`)} />
                </div>
              ))}
            </fieldset>
          )}
          {draft.kind === "tf" && (
            <div className="flex items-center gap-2">
              <span className={label}>{t("Answer", "答案")}</span>
              {(["true", "false"] as const).map((v) => (
                <button key={v} type="button" aria-pressed={draft.answer === v} onClick={() => set({ answer: v, answerSource: null })} className={draft.answer === v ? btnActive : buttonClass}>
                  {v === "true" ? t("True", "正确") : t("False", "错误")}
                </button>
              ))}
            </div>
          )}
          {draft.kind === "numeric" && (
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1">
                <span className={label}>{t("Answer", "答案")}</span>
                <input type="number" step="any" className={`${field} w-36`} value={draft.answer} onChange={(e) => set({ answer: e.target.value, answerSource: null })} />
              </label>
              <label className="flex flex-col gap-1">
                <span className={label}>{t("Tolerance (±)", "容差 (±)")}</span>
                <input type="number" step="any" min={0} className={`${field} w-36`} value={draft.tolerance} placeholder="0" onChange={(e) => set({ tolerance: e.target.value })} />
              </label>
            </div>
          )}

          <ExperimentLink draft={draft} set={set} />

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {(
              [
                ["why", t("1 · Why it is correct (required)", "1 · 为何正确（必填）")],
                ["whyNot", t("2 · Why the alternatives fail", "2 · 为何其他选项错误")],
                ["assumption", t("3 · Assumption that matters", "3 · 关键假设")],
                ["misconception", t("4 · Misconception targeted", "4 · 针对的误解")],
              ] as const
            ).map(([k, l]) => (
              <label key={k} className="flex flex-col gap-1">
                <span className={label}>{l}</span>
                <textarea className={`${field} min-h-16`} value={draft[k]} onChange={(e) => set({ [k]: e.target.value })} />
              </label>
            ))}
          </div>

          {errors.length > 0 && (
            <ul role="alert" className="list-none space-y-0.5 pl-0 font-mono text-[12px] text-err">
              {errors.map((e) => (
                <li key={e}>{tb(ERR[e])}</li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className={btnActive}>
              {editing ? t("Update question", "更新题目") : t("Save question", "保存题目")}
            </button>
            {editing && (
              <button
                type="button"
                className={buttonClass}
                onClick={() => {
                  setEditing(null);
                  setDraft(emptyDraft(draft.module));
                  setErrors([]);
                }}
              >
                {t("Cancel editing", "取消编辑")}
              </button>
            )}
            {msg && <span className="font-mono text-xs text-muted">{msg}</span>}
          </div>
        </form>

        <div className="space-y-2">
          <div className={label}>
            {t("Saved", "已保存")} ({questions.length})
          </div>
          {!questions.length && <p className="text-xs text-muted">{t("None yet.", "还没有。")}</p>}
          <ul className="max-h-[32rem] list-none space-y-2 overflow-auto pl-0">
            {questions.map((q) => {
              const r = records[q.id];
              return (
                <li key={q.id} className="border border-line p-2 text-[12.5px]">
                  <div className="font-mono text-[10px] uppercase tracking-widest text-accent-2">
                    {moduleById(q.module) ? tb(moduleById(q.module)!.title) : q.module} · {q.kind}
                  </div>
                  <p className="mt-1 line-clamp-3">{q.prompt.en}</p>
                  <div className="mt-1 font-mono text-[10px] text-muted">{r ? t(`answered ${r.correct}/${r.attempts} · next review in ${LEITNER_INTERVALS[r.box]} day(s)`, `答对 ${r.correct}/${r.attempts} · ${LEITNER_INTERVALS[r.box]} 天后复习`) : t("not practised yet", "尚未练习")}</div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      className={buttonClass}
                      onClick={() => {
                        setEditing(q.id);
                        setDraft(questionToDraft(q));
                        setErrors([]);
                        setMsg("");
                      }}
                    >
                      {t("Edit", "编辑")}
                    </button>
                    {q.experimentId && entries.some((e) => e.id === q.experimentId) && (
                      <ShareLink
                        label={t("Share with its experiment", "连同实验一起分享")}
                        payload={() => ({ v: 1, entry: toSharedEntry(entries.find((e) => e.id === q.experimentId)!), question: q })}
                      />
                    )}
                    {confirmDel === q.id ? (
                      <>
                        <button
                          type="button"
                          className={buttonClass}
                          onClick={() => {
                            remove(q.id);
                            setConfirmDel(null);
                            if (editing === q.id) {
                              setEditing(null);
                              setDraft(emptyDraft(draft.module));
                            }
                          }}
                        >
                          {t("Yes, delete", "确认删除")}
                        </button>
                        <button type="button" className={buttonClass} onClick={() => setConfirmDel(null)}>
                          {t("Cancel", "取消")}
                        </button>
                      </>
                    ) : (
                      <button type="button" className={buttonClass} onClick={() => setConfirmDel(q.id)}>
                        {t("Delete", "删除")}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="text-[11px] text-muted">{t("Your questions are not checked against the algorithms, and answering them does not count towards demonstrated mastery, because you already know the answer you wrote. They do count as practice and follow the same Leitner review schedule.", "你写的题目不会与算法核对；回答它们也不计入“已掌握”，因为答案是你自己写的。但它们算作练习，并遵循相同的 Leitner 复习安排。")}</p>
        </div>
      </div>
    </section>
  );
}

const OPS: CompareOp[] = ["<", "<=", ">", ">=", "="];
const REDUCES: Reduce[] = ["mean", "sum", "min", "max", "first", "last"];

/** Link the question to a saved experiment, and for numeric questions compute the answer from its stored results. */
function ExperimentLink({ draft, set }: { draft: QuestionDraft; set: (p: Partial<QuestionDraft>) => void }) {
  const { t, tb } = useT();
  const entries = useNotebook((s) => s.entries);
  const entry = entries.find((e) => e.id === draft.experimentId) ?? null;
  const rows = entry?.resultRows ?? [];
  const cols = numericColumns(rows);
  const labels = labelColumns(rows);
  const filters = filterColumns(rows);
  const texts = entry ? numbersInText(entry.results) : [];
  const [column, setColumn] = useState("");
  const [reduce, setReduce] = useState<Reduce>("mean");
  const [filter, setFilter] = useState("");
  const [textIdx, setTextIdx] = useState(0);
  const [best, setBest] = useState<"min" | "max">("min");
  const [labelCol, setLabelCol] = useState("");
  const [op, setOp] = useState<CompareOp>("<");
  const [threshold, setThreshold] = useState("0");
  const col = cols.includes(column) ? column : (cols[0] ?? "");
  const lab = labels.includes(labelCol) ? labelCol : (labels[0] ?? "");
  const filt = filter ? { filter: { column: filter.split("=")[0], value: filter.split("=").slice(1).join("=") } } : {};
  const thr = Number(threshold);

  let source: AnswerSource | null = null;
  if (entry && draft.kind === "numeric") source = cols.length ? { kind: "column", column: col, reduce, ...filt } : texts.length ? { kind: "text", index: Math.min(textIdx, texts.length - 1) } : null;
  if (entry && draft.kind === "mcq" && cols.length && labels.length && rows.length >= 2) source = { kind: "argbest", column: col, best, label: lab };
  if (entry && draft.kind === "tf" && cols.length && threshold.trim() !== "" && Number.isFinite(thr)) source = { kind: "compare", column: col, reduce, ...filt, op, value: thr };
  const value = source && entry ? computeLinked(source, entry) : null;
  const matchIdx = typeof value === "string" ? optionForLabel(draft.options, value) : -1;
  const blankIdx = draft.options.findIndex((o) => !o.trim());
  const linked = draft.answerSource && sourceFits(draft.kind, draft.answerSource);

  const reduceSel = (
    <select className={selectClass} value={reduce} onChange={(e) => setReduce(e.target.value as Reduce)} aria-label={t("How to combine rows", "如何合并各行")}>
      {REDUCES.map((r) => (
        <option key={r} value={r}>
          {r}
        </option>
      ))}
    </select>
  );
  const columnSel = (
    <select className={selectClass} value={col} onChange={(e) => setColumn(e.target.value)} aria-label={t("Result column", "结果列")}>
      {cols.map((c) => (
        <option key={c} value={c}>
          {c}
        </option>
      ))}
    </select>
  );
  const filterSel = filters.length > 0 && (
    <select className={selectClass} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label={t("Only rows where", "仅限满足条件的行")}>
      <option value="">{t("all rows", "所有行")}</option>
      {filters.flatMap((f) =>
        f.values.map((v) => (
          <option key={`${f.column}=${v}`} value={`${f.column}=${v}`}>
            {f.column} = {v}
          </option>
        )),
      )}
    </select>
  );

  let use: { label: string; disabled: boolean; apply: () => void } | null = null;
  if (source && value !== null) {
    if (draft.kind === "numeric") use = { label: t("Use as the answer", "用作答案"), disabled: false, apply: () => set({ answer: String(value), answerSource: source }) };
    if (draft.kind === "tf") use = { label: t("Use as the answer", "用作答案"), disabled: false, apply: () => set({ answer: String(value), answerSource: source }) };
    if (draft.kind === "mcq" && typeof value === "string") {
      if (matchIdx >= 0) use = { label: t(`Mark option ${matchIdx + 1} correct`, `将选项 ${matchIdx + 1} 标为正确`), disabled: false, apply: () => set({ answer: String(matchIdx), answerSource: source }) };
      else
        use = {
          label: blankIdx >= 0 ? t(`Write “${value}” into option ${blankIdx + 1} and mark it correct`, `把“${value}”写入选项 ${blankIdx + 1} 并标为正确`) : t("Clear an option first: no option names it", "请先清空一个选项：没有选项提到它"),
          disabled: blankIdx < 0,
          apply: () => set({ options: draft.options.map((o, j) => (j === blankIdx ? value : o)), answer: String(blankIdx), answerSource: source }),
        };
    }
  }

  return (
    <fieldset className="min-w-0 max-w-full space-y-2 border border-line p-3">
      <legend className={`${label} px-1`}>{t("Linked experiment (optional)", "关联实验（可选）")}</legend>
      <select className={`${selectClass} max-w-full`} value={draft.experimentId} onChange={(e) => set({ experimentId: e.target.value, answerSource: null })} aria-label={t("Linked experiment", "关联实验")}>
        <option value="">{entries.length ? t("— none —", "— 无 —") : t("— no saved experiments yet —", "— 还没有保存的实验 —")}</option>
        {entries.map((e) => (
          <option key={e.id} value={e.id}>
            {e.name} · {moduleById(e.module) ? tb(moduleById(e.module)!.title) : e.module}
          </option>
        ))}
      </select>
      {entry && <p className="text-[12px] text-muted">{t("Whoever answers can reopen this experiment in its lab to check the answer for themselves.", "答题者可以在实验室中重新打开这个实验，自己核对答案。")}</p>}
      {entry && (
        <div className="space-y-2">
          {draft.kind === "numeric" &&
            (cols.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11.5px]">
                {reduceSel}
                <span className="text-muted">{t("of", "的")}</span>
                {columnSel}
                {filterSel}
              </div>
            ) : texts.length > 0 ? (
              <select className={selectClass} value={Math.min(textIdx, texts.length - 1)} onChange={(e) => setTextIdx(Number(e.target.value))} aria-label={t("Number from the results", "结果中的数字")}>
                {texts.map((x, i) => (
                  <option key={i} value={i}>
                    {x.value} · “…{x.context}…”
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-[12px] text-muted">{t("This experiment stored no numbers to compute an answer from.", "这个实验没有保存可用于计算答案的数字。")}</p>
            ))}
          {draft.kind === "mcq" &&
            (source ? (
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11.5px]">
                <span className="text-muted">{t("correct option: the", "正确选项：")}</span>
                <select className={selectClass} value={lab} onChange={(e) => setLabelCol(e.target.value)} aria-label={t("Column that names each row", "为每行命名的列")}>
                  {labels.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <span className="text-muted">{t("with the", "取")}</span>
                <select className={selectClass} value={best} onChange={(e) => setBest(e.target.value as "min" | "max")} aria-label={t("Lowest or highest", "最低或最高")}>
                  <option value="min">{t("lowest", "最低")}</option>
                  <option value="max">{t("highest", "最高")}</option>
                </select>
                {columnSel}
              </div>
            ) : (
              <p className="text-[12px] text-muted">{t("A multiple-choice answer needs saved result rows with a text column that names each row (such as algorithm or agent) and a numeric column to rank them by. Save a comparison, for example two search algorithms on one graph.", "多选题答案需要保存的结果行包含为每行命名的文本列（如 algorithm 或 agent）以及用于排序的数值列。请保存一个比较，例如在同一张图上比较两种搜索算法。")}</p>
            ))}
          {draft.kind === "tf" &&
            (cols.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11.5px]">
                <span className="text-muted">{t("true if the", "为真当且仅当")}</span>
                {reduceSel}
                <span className="text-muted">{t("of", "的")}</span>
                {columnSel}
                {filterSel}
                <select className={selectClass} value={op} onChange={(e) => setOp(e.target.value as CompareOp)} aria-label={t("Comparison", "比较")}>
                  {OPS.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
                <input type="number" step="any" className={`${field} w-24`} value={threshold} onChange={(e) => setThreshold(e.target.value)} aria-label={t("Threshold", "阈值")} />
              </div>
            ) : (
              <p className="text-[12px] text-muted">{t("A true/false answer needs saved result rows with a numeric column.", "判断题答案需要保存的结果行包含数值列。")}</p>
            ))}
          {source && (
            <div className="flex flex-wrap items-center gap-2 font-mono text-[12px]" data-linked-preview>
              <span>
                = {value === null ? (draft.kind === "mcq" ? t("— a tie, no single row is best", "— 平局，没有唯一最佳行") : "—") : String(value)}
              </span>
              {use && (
                <button type="button" className={buttonClass} disabled={use.disabled} onClick={use.apply}>
                  {use.label}
                </button>
              )}
              {linked && <span className="text-solution">{t("answer computed from this experiment", "答案由此实验计算")}</span>}
            </div>
          )}
        </div>
      )}
    </fieldset>
  );
}
