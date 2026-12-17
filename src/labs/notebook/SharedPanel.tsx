"use client";
import { useT } from "@/hooks/useT";
import { useRouter } from "next/navigation";
import { moduleById } from "@/data/modules";
import { buttonClass } from "@/components/simulation/Controls";
import { stashReopen, useNotebook } from "@/store/notebook";
import { useMyQuestions } from "@/store/myQuestions";
import { describeSource } from "@/lib/assessment/learnerQuestions";
import type { SharePayload } from "@/lib/persistence/share";

/** Read-only view of a shared experiment, with "reopen in the lab" and "add a copy to my notebook". */
export function SharedPanel({ payload, onDone }: { payload: SharePayload; onDone: (newId: string | null) => void }) {
  const { t, tb } = useT();
  const router = useRouter();
  const add = useNotebook((s) => s.add);
  const merge = useMyQuestions((s) => s.merge);
  const { entry, question } = payload;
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

  const importCopy = () => {
    const id = add({ ...entry, name: `${entry.name} (shared)` });
    if (question) merge([{ ...question, experimentId: id }]);
    onDone(id);
  };

  return (
    <section className="mb-6 border border-frontier bg-surface/70 p-4" data-shared-experiment aria-label={t("Shared experiment", "分享的实验")}>
      <div className="font-mono text-[11px] uppercase tracking-widest text-frontier">{t("Shared with you · read-only until you add a copy", "分享给你 · 添加副本之前为只读")}</div>
      <h2 className="mt-1 font-serif text-xl">{entry.name}</h2>
      <div className="font-mono text-[11px] text-muted">{mod ? tb(mod.title) : t("free-form entry", "自由条目")}</div>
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
      {question && (
        <div className="mt-3 border-l-2 border-accent pl-3 text-[13px]" data-shared-question>
          <div className="font-mono text-[10.5px] uppercase tracking-wider text-accent-2">{t("A question about this experiment", "关于这个实验的题目")}</div>
          <p>{question.prompt.en}</p>
          {question.answerSource && <p className="font-mono text-[11.5px] text-muted">{t(`Its answer is the ${describeSource(question.answerSource)} of the experiment.`, `答案取自该实验的 ${describeSource(question.answerSource)}。`)}</p>}
          <p className="text-[12px] text-muted">{t("Add a copy to answer it in the Exam Lab (your own questions are practice; they do not count as demonstrated mastery).", "添加副本后可在练习实验室中作答（自己的题目算练习，不计入“已证明掌握”）。")}</p>
        </div>
      )}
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
        <button className={buttonClass} onClick={importCopy}>
          + {question ? t("Add the experiment and its question to my notebook", "把实验及其题目加入我的笔记本") : t("Add a copy to my notebook", "把副本加入我的笔记本")}
        </button>
        <button className={buttonClass} onClick={() => onDone(null)}>
          {t("Dismiss", "关闭")}
        </button>
      </div>
    </section>
  );
}
