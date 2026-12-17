"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { PATHS } from "@/data/paths";
import { pathProgress, reviewSuggestions, type ProgressSnapshot } from "@/lib/learning/paths";
import { QUESTIONS } from "@/data/questions/bank";

const QUESTION_BY_ID = new Map(QUESTIONS.map((q) => [q.id, q]));
const lookup = (id: string) => QUESTION_BY_ID.get(id);

/** Experiment steps to revisit, ranked by the questions whose latest answer was wrong. */
export function useReviewSuggestions(limit = 3) {
  const questions = useProgress((s) => s.questions);
  const byQuestion = useRemedyPrefs((s) => s.byQuestion);
  const byStep = useRemedyPrefs((s) => s.byStep);
  return useMemo(() => reviewSuggestions(PATHS, questions, lookup, limit, { byQuestion, byStep }), [questions, limit, byQuestion, byStep]);
}
import { useProgress } from "@/store/progress";
import { useRemedyPrefs } from "@/store/remedyPrefs";
import { moduleById } from "@/data/modules";

const KIND: Record<string, { en: string; zh: string }> = {
  visit: { en: "read", zh: "阅读" },
  experiment: { en: "experiment", zh: "实验" },
  practice: { en: "practice", zh: "练习" },
  mastery: { en: "mastery", zh: "掌握" },
};

function useSnapshot(): ProgressSnapshot {
  const concepts = useProgress((s) => s.concepts);
  const experiments = useProgress((s) => s.experiments);
  const questions = useProgress((s) => s.questions);
  return useMemo(() => ({ concepts, experiments, questions }), [concepts, experiments, questions]);
}

/** The path the learner is furthest into without having finished it (else the first unfinished one). */
export function useCurrentPath() {
  const snap = useSnapshot();
  return useMemo(() => {
    const scored = PATHS.map((p) => ({ p, prog: pathProgress(p, snap) }));
    const open = scored.filter((x) => x.prog.next);
    const pick = open.sort((a, b) => b.prog.count / b.p.steps.length - a.prog.count / a.p.steps.length)[0] ?? scored[0];
    return pick;
  }, [snap]);
}

/** Guided learning paths: one per course topic, with steps checked against recorded evidence. */
export function LearningPaths() {
  const { t, tb } = useT();
  const snap = useSnapshot();
  const current = useCurrentPath();
  const [sel, setSel] = useState<string | null>(null);
  const path = PATHS.find((p) => p.id === (sel ?? current.p.id))!;
  const prog = pathProgress(path, snap);

  return (
    <section id="paths" className="mt-10 space-y-3 scroll-mt-20">
      <h2 className="font-serif text-2xl">{t("Learning paths", "学习路径")}</h2>
      <p className="max-w-3xl text-sm text-muted">
        {t("Each path strings experiments across the labs into one order for a course topic. A step is ticked only from evidence already in your progress: a page you opened, an experiment you saved or exported, questions you answered, or the mastery rule. Time spent never counts. The orders are suggestions written for this site, not a UBC syllabus.", "每条路径把各实验室中的实验串成一个主题的学习顺序。只有进度中已有的证据才会勾选一步：打开过的页面、保存或导出的实验、回答过的题目，或达到掌握标准。从不计算花费的时间。这些顺序是本站给出的建议，而非 UBC 教学大纲。")}
      </p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4" role="group" aria-label={t("Choose a learning path", "选择学习路径")}>
        {PATHS.map((p) => {
          const pr = pathProgress(p, snap);
          const active = p.id === path.id;
          return (
            <button key={p.id} aria-pressed={active} onClick={() => setSel(p.id)} className={`border p-2 text-left ${active ? "border-accent bg-accent/5" : "border-line hover:border-accent-2"}`}>
              <div className="text-[13px] font-medium leading-snug">{tb(p.title)}</div>
              <div className="mt-1 flex items-center gap-2 font-mono text-[10.5px] text-muted">
                <span className="inline-block h-1.5 w-20 border border-line">
                  <span className="block h-full bg-accent" style={{ width: `${(pr.count / p.steps.length) * 100}%` }} />
                </span>
                {pr.count}/{p.steps.length}
                {!pr.next && <span className="text-solution">✓ {t("complete", "完成")}</span>}
              </div>
            </button>
          );
        })}
      </div>
      <ReviewBox />
      <div className="border border-line bg-surface/60 p-4">
        <div className="font-serif text-lg">{tb(path.title)}</div>
        <p className="mt-1 text-sm italic text-muted">{tb(path.question)}</p>
        <ol className="mt-3 list-none space-y-2 pl-0" aria-label={t("Steps", "步骤")}>
          {path.steps.map((s, i) => {
            const done = prog.done[i];
            const isNext = prog.next?.id === s.id;
            return (
              <li key={s.id} className={`flex gap-3 border-l-2 pl-3 ${done ? "border-solution" : isNext ? "border-accent" : "border-line"}`} data-step={s.id} data-done={done ? "1" : "0"}>
                <span className={`mt-0.5 font-mono text-sm ${done ? "text-solution" : "text-muted"}`} aria-hidden>
                  {done ? "✓" : isNext ? "→" : "○"}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className={`text-[14px] ${done ? "text-muted line-through decoration-1" : "font-medium"}`}>
                      {i + 1}. {tb(s.title)}
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">
                      {tb(KIND[s.kind])} · {moduleById(s.module) ? tb(moduleById(s.module)!.title) : s.module}
                    </span>
                    <span className="sr-only">{done ? t("done", "已完成") : t("not done", "未完成")}</span>
                  </div>
                  <p className="text-[13px] text-muted">{tb(s.instruction)}</p>
                  {!done && (
                    <Link href={s.href} className="font-mono text-[11.5px] text-accent underline">
                      {s.kind === "practice" || s.kind === "mastery" ? t("Open the Exam Lab →", "打开练习实验室 →") : t("Open the lab →", "打开实验室 →")}
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/** Steps to revisit because of recent wrong answers (shown only when there are some). */
function ReviewBox() {
  const { t, tb } = useT();
  const sugg = useReviewSuggestions();
  if (!sugg.length) return null;
  return (
    <div className="border border-warn/50 bg-surface/60 p-3" data-review-suggestions>
      <div className="font-mono text-[11px] uppercase tracking-widest text-warn">{t("Revisit after mistakes", "根据错题回顾")}</div>
      <p className="mt-1 text-[12.5px] text-muted">{t("Each question whose latest answer was wrong points to the experiment that revisits its idea; confident mistakes count twice. A question drops out once you answer it correctly.", "每道最近一次答错的题目都会指向复习其思想的实验；高信心的错误计两次。题目一旦答对就不再计入。")}</p>
      <ol className="mt-2 list-none space-y-2 pl-0">
        {sugg.map((s) => (
          <li key={s.step.id} className="border-l-2 border-warn pl-3" data-review-step={s.step.id}>
            <Link href={s.href} className="text-[14px] font-medium text-accent underline">
              {tb(s.step.title)}
            </Link>
            <span className="ml-2 font-mono text-[10.5px] text-muted">
              {t(`${s.missed.length} missed: ${s.missed.join(", ")}`, `答错 ${s.missed.length} 题：${s.missed.join("、")}`)} · {tb(s.path.title)}
            </span>
            <p className="text-[12.5px] text-muted">{tb(s.step.instruction)}</p>
            {QUESTION_BY_ID.get(s.missed[0]) && <p className="text-[12px] italic text-muted">{t("Misconception to check: ", "需要检查的误解：")}{tb(QUESTION_BY_ID.get(s.missed[0])!.misconception)}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Compact "next step" card for the home page. */
export function NextPathStep() {
  const { t, tb } = useT();
  const { p, prog } = useCurrentPath();
  const review = useReviewSuggestions(1)[0];
  if (review)
    return (
      <Link href={review.href} className="block hover:text-accent" data-review-step={review.step.id}>
        <div className="font-mono text-warn">{t("Revisit", "回顾")} · {tb(review.step.title)} →</div>
        <div className="text-xs text-muted">{t(`Suggested by ${review.missed.length} recently missed question${review.missed.length > 1 ? "s" : ""}`, `由最近答错的 ${review.missed.length} 道题推荐`)}</div>
      </Link>
    );
  if (!prog.next)
    return (
      <Link href="/knowledge-map#paths" className="block hover:text-accent">
        <div className="font-mono text-accent">{t("Every learning path is complete →", "所有学习路径都已完成 →")}</div>
      </Link>
    );
  return (
    <Link href={prog.next.href} className="block hover:text-accent">
      <div className="font-mono text-accent">{tb(prog.next.title)} →</div>
      <div className="text-xs text-muted">
        {tb(p.title)} · {t(`step ${p.steps.indexOf(prog.next) + 1} of ${p.steps.length}`, `第 ${p.steps.indexOf(prog.next) + 1} / ${p.steps.length} 步`)}
      </div>
    </Link>
  );
}
