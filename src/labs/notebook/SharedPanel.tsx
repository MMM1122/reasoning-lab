"use client";
import { useT } from "@/hooks/useT";
import { useRouter } from "next/navigation";
import { PreregSummary } from "./PreregPanel";
import { moduleById } from "@/data/modules";
import { buttonClass } from "@/components/simulation/Controls";
import { stashReopen, useNotebook } from "@/store/notebook";
import { useMyQuestions } from "@/store/myQuestions";
import { describeSource } from "@/lib/assessment/learnerQuestions";
import { useState } from "react";
import type { Question } from "@/data/questions/types";
import { QuestionCard } from "@/components/assessment/QuestionCard";
import { shareItems, type ShareData, type ShareItem } from "@/lib/persistence/share";

/** Read-only view of shared experiments, with "reopen in the lab" and "add a copy to my notebook" for each. */
export function SharedPanel({ data, onDone, onAdded }: { data: ShareData; onDone: (newIds: string[]) => void; onAdded: (count: number) => void }) {
  const { t } = useT();
  const add = useNotebook((s) => s.add);
  const merge = useMyQuestions((s) => s.merge);
  const items = shareItems(data);
  const [added, setAdded] = useState<Record<number, string>>({});
  const many = items.length > 1;

  const importItem = (i: number): string => {
    const { entry, questions } = items[i];
    const id = add({ ...entry, name: `${entry.name} (shared)` });
    if (questions.length) merge(questions.map((q) => ({ ...q, experimentId: id })));
    return id;
  };
  const addOne = (i: number) => {
    const id = importItem(i);
    if (!many) return onDone([id]);
    setAdded((a) => ({ ...a, [i]: id }));
    onAdded(1);
  };
  const addAll = () => {
    const ids = items.map((_, i) => added[i] ?? importItem(i));
    onDone(ids);
  };
  const remaining = items.length - Object.keys(added).length;

  return (
    <section className="mb-6 border border-frontier bg-surface/70 p-4" data-shared-experiment aria-label={many ? t("Shared experiments", "分享的实验") : t("Shared experiment", "分享的实验")}>
      <div className="font-mono text-[11px] uppercase tracking-widest text-frontier">
        {many ? t(`${items.length} experiments shared with you · read-only until you add copies`, `分享给你的 ${items.length} 个实验 · 添加副本之前为只读`) : t("Shared with you · read-only until you add a copy", "分享给你 · 添加副本之前为只读")}
      </div>
      {many && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button className={buttonClass} onClick={addAll} disabled={remaining === 0}>
            + {t(`Add all ${remaining} to my notebook`, `把剩余 ${remaining} 个全部加入我的笔记本`)}
          </button>
          <button className={buttonClass} onClick={() => onDone(Object.values(added))}>
            {t("Dismiss", "关闭")}
          </button>
        </div>
      )}
      <div className={many ? "mt-3 space-y-4" : ""}>
        {items.map((it, i) => (
          <SharedItem key={i} item={it} many={many} added={added[i] !== undefined} onAdd={() => addOne(i)} onDismiss={() => onDone([])} />
        ))}
      </div>
    </section>
  );
}

function SharedItem({ item, many, added, onAdd, onDismiss }: { item: ShareItem; many: boolean; added: boolean; onAdd: () => void; onDismiss: () => void }) {
  const { t, tb } = useT();
  const router = useRouter();
  const { entry, questions } = item;
  const mod = moduleById(entry.module);
  const rows = entry.resultRows ?? [];
  const cols = rows.length ? Object.keys(rows[0]) : [];
  const notes = (
    [
      ["researchQuestion", t("Research question", "研究问题")],
      ["hypothesis", t("Hypothesis", "假设")],
      ["observations", t("Observations", "观察")],
      ["interpretation", t("Interpretation", "解释")],
      ["alternatives", t("Alternative explanations", "替代解释")],
      ["nextExperiment", t("Next experiment", "下一个实验")],
    ] as const
  ).filter(([k]) => entry[k].trim());

  return (
    <div className={many ? "border-t border-line pt-3" : ""} data-shared-item={entry.name}>
      <h2 className="mt-1 font-serif text-xl">{entry.name}</h2>
      <div className="font-mono text-[11px] text-muted">{mod ? tb(mod.title) : t("free-form entry", "自由条目")}</div>
      {entry.prereg && <PreregSummary prereg={entry.prereg} />}
      {entry.results && <pre className="mt-2 whitespace-pre-wrap border border-line p-2 font-mono text-[12px]">{entry.results}</pre>}
      {rows.length > 0 && (
        <div className="mt-2 max-w-full overflow-auto" tabIndex={0} aria-label={t("Shared result rows", "分享的结果行")}>
          <table className="border-collapse font-mono text-[11.5px]">
            <thead>
              <tr>
                {cols.map((c) => (
                  <th key={c} className="border-b border-line px-2 py-0.5 text-left font-normal text-muted">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 12).map((r, i) => (
                <tr key={i}>
                  {cols.map((c) => (
                    <td key={c} className="px-2 py-0.5">
                      {String(r[c])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > 12 && <p className="text-[11px] text-muted">{t(`…and ${rows.length - 12} more rows.`, `……另有 ${rows.length - 12} 行。`)}</p>}
        </div>
      )}
      {notes.length > 0 && (
        <dl className="mt-2 grid grid-cols-1 gap-2 text-[13px] md:grid-cols-2">
          {notes.map(([k, label]) => (
            <div key={k}>
              <dt className="font-mono text-[10.5px] uppercase tracking-wider text-muted">{label}</dt>
              <dd className="whitespace-pre-wrap">{entry[k]}</dd>
            </div>
          ))}
        </dl>
      )}
      {questions.map((question) => (
        <SharedQuestion key={question.id} question={question} entry={entry} />
      ))}
      <div className="mt-3 flex flex-wrap gap-2">
        {mod && entry.configuration !== null && (
          <button
            className={buttonClass}
            onClick={() => {
              stashReopen(entry.module, entry.configuration);
              router.push(mod.href);
            }}
          >
            ↗ {t("Open it in the lab", "在实验室中打开")}
          </button>
        )}
        {added ? (
          <span className="font-mono text-[11.5px] text-solution" role="status">
            ✓ {t("Added to your notebook", "已加入你的笔记本")}
          </span>
        ) : (
          <button className={buttonClass} onClick={onAdd}>
            + {questions.length ? (questions.length === 1 ? t("Add the experiment and its question to my notebook", "把实验及其题目加入我的笔记本") : t(`Add the experiment and its ${questions.length} questions to my notebook`, `把实验及其 ${questions.length} 道题目加入我的笔记本`)) : t("Add a copy to my notebook", "把副本加入我的笔记本")}
          </button>
        )}
        {!many && (
          <button className={buttonClass} onClick={onDismiss}>
            {t("Dismiss", "关闭")}
          </button>
        )}
      </div>
    </div>
  );
}

/** A question that came with the shared experiment: read it, or try answering it here without recording anything. */
function SharedQuestion({ question, entry }: { question: Question; entry: ShareItem["entry"] }) {
  const { t } = useT();
  const [trying, setTrying] = useState(false);
  return (
    <div className="mt-3 border-l-2 border-accent pl-3 text-[13px]" data-shared-question>
      <div className="font-mono text-[10.5px] uppercase tracking-wider text-accent-2">{t("A question about this experiment", "关于这个实验的题目")}</div>
      {trying ? (
        <div className="mt-1">
          <QuestionCard q={question} preview={entry} />
        </div>
      ) : (
        <>
          <p>{question.prompt.en}</p>
          {question.answerSource && <p className="font-mono text-[11.5px] text-muted">{t(`Its answer is the ${describeSource(question.answerSource)} of the experiment.`, `答案取自该实验的 ${describeSource(question.answerSource)}。`)}</p>}
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <button className={buttonClass} onClick={() => setTrying(true)}>
              ✎ {t("Try answering it here", "在这里试答")}
            </button>
            <span className="text-[12px] text-muted">{t("Nothing is recorded. Add a copy to practise it in the Exam Lab (your own questions are practice; they do not count as demonstrated mastery).", "不会记录任何内容。添加副本后可在练习实验室中练习（自己的题目算练习，不计入“已证明掌握”）。")}</span>
          </div>
        </>
      )}
    </div>
  );
}
