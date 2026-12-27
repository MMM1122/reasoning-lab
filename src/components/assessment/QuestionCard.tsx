"use client";
import { useState } from "react";
import type { Question } from "@/data/questions/types";
import { useT } from "@/hooks/useT";
import { useProgress } from "@/store/progress";
import { useRouter } from "next/navigation";
import { stashReopen, useNotebook } from "@/store/notebook";
import { moduleById } from "@/data/modules";
import { computeLinked, describeSource, linkedAnswerHolds } from "@/lib/assessment/learnerQuestions";
import Link from "next/link";
import { PATHS } from "@/data/paths";
import { methodSourceHref } from "@/data/questions/sources";
import { presetLabel, remedyFor } from "@/lib/learning/paths";
import { useRemedyPrefs } from "@/store/remedyPrefs";
import { selectClass } from "@/components/simulation/Controls";

export function isCorrect(q: Question, response: number | boolean | null): boolean {
  if (response === null) return false;
  if (q.kind === "numeric") return Math.abs((response as number) - (q.answer as number)) <= (q.tolerance ?? 1e-6) + 1e-9;
  return response === q.answer;
}

const TAG: Record<string, { en: string; zh: string }> = {
  concept: { en: "concept", zh: "概念" },
  calculation: { en: "calculation", zh: "计算" },
  tracing: { en: "algorithm tracing", zh: "算法追踪" },
  prediction: { en: "next-step prediction", zh: "下一步预测" },
  counterexample: { en: "counterexample", zh: "反例" },
  comparison: { en: "comparison", zh: "算法比较" },
  assumption: { en: "assumption", zh: "假设识别" },
  failure: { en: "when does it fail?", zh: "何时失效？" },
};

/** An experiment shown outside the notebook (a shared link): enough to compute a linked answer and reopen it. */
export interface PreviewEntry {
  name: string;
  module: string;
  configuration: unknown;
  results: string;
  resultRows?: Record<string, string | number | boolean>[];
}

/**
 * One question with its four-part explanation. With `preview`, the card is a try-out: the answer is checked but
 * not recorded in progress, and a linked question takes its experiment from `preview` instead of the notebook.
 */
export function QuestionCard({ q, onAnswered, index, preview }: { q: Question; onAnswered?: (correct: boolean) => void; index?: number; preview?: PreviewEntry }) {
  const { tb, t } = useT();
  const record = useProgress((s) => s.recordAnswer);
  const [resp, setResp] = useState<number | boolean | null>(null);
  const [numText, setNumText] = useState("");
  const [confidence, setConfidence] = useState(2);
  const [submitted, setSubmitted] = useState(false);
  const correct = submitted && isCorrect(q, resp);

  const submit = () => {
    if (resp === null) return;
    setSubmitted(true);
    const ok = isCorrect(q, resp);
    if (!preview) record(q.id, ok, confidence, ok ? undefined : q.misconception.en);
    onAnswered?.(ok);
  };

  const optionBtn = (label: string, value: number | boolean, i: number) => {
    let cls = "border-line";
    if (submitted) {
      if (value === q.answer) cls = "border-solution text-solution";
      else if (value === resp) cls = "border-err text-err";
      else cls = "border-line text-muted";
    } else if (value === resp) cls = "border-accent text-accent";
    return (
      <button key={i} disabled={submitted} onClick={() => setResp(value)} className={`block w-full rounded border px-3 py-1.5 text-left text-sm ${cls}`}>
        {label}
      </button>
    );
  };

  return (
    <div className="border border-line bg-surface/70 p-4">
      <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-muted">
        {index !== undefined && <span>Q{index + 1}</span>}
        <span className="text-accent-2">{q.module}</span>
        {q.learner && <span className="text-warn">· {t("written by you", "你写的题目")}</span>}
        {q.tags.map((tag) => (
          <span key={tag} className={tag === "failure" ? "text-warn" : ""}>
            · {tb(TAG[tag])}
          </span>
        ))}
      </div>
      <p className="mt-2 font-medium leading-relaxed">{tb(q.prompt)}</p>
      <div className="mt-3 space-y-1.5">
        {q.kind === "mcq" && q.options!.map((o, i) => optionBtn(tb(o), i, i))}
        {q.kind === "tf" && [optionBtn(t("True", "正确"), true, 0), optionBtn(t("False", "错误"), false, 1)]}
        {q.kind === "numeric" && (
          <input
            type="number"
            step="any"
            disabled={submitted}
            value={numText}
            onChange={(e) => {
              setNumText(e.target.value);
              setResp(e.target.value === "" ? null : Number(e.target.value));
            }}
            className="w-40 rounded border border-line bg-bg px-2 py-1 font-mono text-sm"
            aria-label={t("Numeric answer", "数值答案")}
          />
        )}
      </div>
      {!submitted && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <span className="font-mono text-[11px] text-muted">{t("confidence", "信心")}</span>
          {[1, 2, 3].map((c) => (
            <button key={c} onClick={() => setConfidence(c)} className={`rounded border px-2 py-0.5 font-mono text-[11px] ${confidence === c ? "border-accent text-accent" : "border-line text-muted"}`}>
              {[t("guess", "猜测"), t("fairly sure", "比较确定"), t("certain", "确定")][c - 1]}
            </button>
          ))}
          <button disabled={resp === null} onClick={submit} className="ml-auto rounded border border-accent px-3 py-1 font-mono text-xs text-accent disabled:opacity-40">
            {t("Check answer", "检查答案")}
          </button>
        </div>
      )}
      {submitted && (
        <div className="mt-3 space-y-2 border-t border-line pt-3 text-[14px]">
          <div className={correct ? "text-solution" : "text-err"}>
            {correct ? t("Correct.", "正确。") : t("Incorrect.", "错误。")} {q.kind === "numeric" && <span className="font-mono">{t("Answer", "答案")}: {Number((q.answer as number).toFixed(4))}</span>}
            {!correct && confidence === 3 && <span className="ml-2 text-warn">{t("High-confidence error: worth revisiting.", "高信心错误：值得重点复习。")}</span>}
          </div>
          <p>
            <b className="font-mono text-[11px] uppercase text-accent-2">1 · {t("Why it is correct", "为何正确")}</b> {tb(q.why)}
          </p>
          <p>
            <b className="font-mono text-[11px] uppercase text-accent-2">2 · {t("Why the alternatives fail", "为何其他选项错误")}</b> {tb(q.whyNot)}
          </p>
          <p>
            <b className="font-mono text-[11px] uppercase text-accent-2">3 · {t("Assumption that matters", "关键假设")}</b> {tb(q.assumption)}
          </p>
          <p>
            <b className="font-mono text-[11px] uppercase text-accent-2">4 · {t("Misconception targeted", "针对的误解")}</b> {tb(q.misconception)}
          </p>
          {methodSourceHref(q.id) && (
            <p>
              <Link href={methodSourceHref(q.id)!} className="font-mono text-[11.5px] text-accent underline" data-question-source={q.id}>
                {t("Where these numbers come from: the study walkthrough →", "这些数字的出处：研究演练页 →")}
              </Link>
            </p>
          )}
          {preview ? <LinkedExperiment q={q} preview={preview} /> : q.experimentId && <LinkedExperiment q={q} />}
          {preview && <p className="font-mono text-[11px] text-muted">{t("Try-out only: this answer was not recorded in your progress. Add the experiment to your notebook to practise the question in the Exam Lab.", "仅供试答：这次作答没有记入你的进度。把实验加入笔记本后，可在练习实验室中练习这道题。")}</p>}
          {!correct && !q.learner && <Remedy q={q} />}
        </div>
      )}
    </div>
  );
}

/** For a learner question linked to a saved experiment: show where the answer came from and reopen the experiment. */
function LinkedExperiment({ q, preview }: { q: Question; preview?: PreviewEntry }) {
  const { t } = useT();
  const router = useRouter();
  const saved = useNotebook((s) => s.entries.find((e) => e.id === q.experimentId));
  const entry = preview ?? saved;
  if (!entry) return <p className="font-mono text-[11.5px] text-warn">{t("The linked experiment is no longer in your notebook.", "关联的实验已不在你的笔记本中。")}</p>;
  const mod = moduleById(entry.module);
  const now = q.answerSource ? computeLinked(q.answerSource, entry) : null;
  const stale = q.answerSource && linkedAnswerHolds(q, entry) !== true;
  const shownNow = now === null ? null : String(now);
  return (
    <div className="border-l-2 border-frontier pl-3 text-[13px]" data-linked-experiment>
      <b className="font-mono text-[11px] uppercase text-accent-2">{t("Check it in the lab", "在实验室中核对")}</b> {entry.name}
      {q.answerSource && (
        <span className="block font-mono text-[11.5px] text-muted">
          {preview
            ? t(`The answer is the ${describeSource(q.answerSource)} of the shared experiment.`, `答案取自所分享实验的 ${describeSource(q.answerSource)}。`)
            : t(`The answer is the ${describeSource(q.answerSource)} of this saved experiment.`, `答案取自该保存实验的 ${describeSource(q.answerSource)}。`)}
          {stale && <span className="ml-1 text-warn">{t(`Its stored results now give ${shownNow ?? "no single answer"}, so the experiment changed after the question was written.`, `其保存结果现在给出 ${shownNow ?? "无唯一答案"}，说明出题后实验已改变。`)}</span>}
        </span>
      )}
      {mod && entry.configuration !== null && (
        <button
          className="mt-1 rounded border border-line px-2 py-0.5 font-mono text-[11px] hover:border-accent"
          onClick={() => {
            stashReopen(entry.module, entry.configuration);
            router.push(mod.href);
          }}
        >
          ↗ {t("Reopen the experiment", "重新打开该实验")}
        </button>
      )}
    </div>
  );
}

/** After a wrong answer to a built-in question: the learning-path experiment that revisits the same idea. */
function Remedy({ q }: { q: Question }) {
  const { t, tb } = useT();
  const byQuestion = useRemedyPrefs((s) => s.byQuestion);
  const byStep = useRemedyPrefs((s) => s.byStep);
  const choose = useRemedyPrefs((s) => s.choose);
  const forget = useRemedyPrefs((s) => s.forget);
  const r = remedyFor(q, PATHS, { byQuestion, byStep });
  if (!r) return null;
  const label = presetLabel(r.step, r.preset);
  const presets = r.step.presets ?? [];
  return (
    <div className="space-y-1 border-l-2 border-[var(--current)] pl-3 text-[13px]" data-remedy={r.step.id} data-remedy-preset={r.preset ?? ""} data-remedy-source={r.source}>
      <div>
        <b className="font-mono text-[11px] uppercase text-accent-2">{t("Revisit in the lab", "回到实验室复习")}</b> {tb(r.step.title)}
        <span className="block text-muted">{tb(r.step.instruction)}</span>
      </div>
      <div>
        <Link href={r.href} className="font-mono text-[11.5px] text-accent underline">
          {label ? t(`Open it on the “${label.en}” preset →`, `在“${label.zh}”预设上打开 →`) : t("Open the experiment →", "打开实验 →")}
        </Link>
        <span className="ml-2 font-mono text-[10.5px] text-muted">{t(`from the path “${r.path.title.en}”`, `来自学习路径“${r.path.title.zh}”`)}</span>
      </div>
      {presets.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted">
          <label className="flex items-center gap-2">
            {t("setup to open", "要打开的设置")}
            <select
              className={`${selectClass} max-w-full`}
              value={r.preset ?? ""}
              onChange={(e) => choose(r, q.id, e.target.value)}
            >
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {tb(p.label)}
                  {p.id === r.suggested ? t(" · suggested", " · 推荐") : r.suggested && r.candidates.includes(p.id) ? t(" · also fits", " · 同样相关") : ""}
                </option>
              ))}
              <option value="">{t("the lab's default setup", "实验室默认设置")}</option>
            </select>
          </label>
          {r.source === "question" && (
            <button type="button" className="underline" onClick={() => forget(q.id)}>
              {t("forget my choice", "忘记我的选择")}
            </button>
          )}
          <span className="basis-full">
            {r.source === "question"
              ? t("Your choice for this question, remembered on this device.", "你为这道题做的选择，已保存在本设备上。")
              : r.source === "step"
                ? t("Your earlier choice for this experiment: this question's wording fits several setups equally.", "沿用你之前为该实验做的选择：这道题的措辞同样适合多个设置。")
                : r.ambiguous
                  ? r.suggested
                    ? t("The question's wording fits several setups equally, so the first was picked. Choose one and it is remembered for similar questions.", "题目的措辞同样适合多个设置，因此选了第一个。选择一个后，类似的题目会沿用它。")
                    : t("The question names none of these setups. Choose one and it is remembered for similar questions.", "题目没有提到这些设置。选择一个后，类似的题目会沿用它。")
                  : t("Picked from the words in the question. You can choose another; it is remembered for this question.", "根据题目中的词语选出。你可以换一个；该选择会为这道题保存。")}
          </span>
        </div>
      )}
    </div>
  );
}
