"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/hooks/useT";
import { COURSE_QUESTIONS, QUESTIONS } from "@/data/questions/bank";
import type { Question, QuestionTag } from "@/data/questions/types";
import { MODULES, moduleById } from "@/data/modules";
import { QuestionCard } from "@/components/assessment/QuestionCard";
import { buttonClass, btnActive, selectClass } from "@/components/simulation/Controls";
import { Metric, Panel } from "@/components/simulation/StatePanel";
import { Callout, ModuleHeader } from "@/components/learning/Section";
import { adaptiveSet, type AdaptiveReason } from "@/lib/assessment/adaptive";
import { useRemedyPrefs } from "@/store/remedyPrefs";
import { sanitizePrefs } from "@/lib/learning/paths";
import { useProgress, moduleMastery, LEITNER_INTERVALS } from "@/store/progress";
import { mulberry32, shuffle } from "@/lib/random/rng";
import { downloadJSON } from "@/lib/persistence/download";
import { useMastery, MASTERY_LABEL } from "@/labs/knowledge-map/KnowledgeMap";
import { useMyQuestions } from "@/store/myQuestions";
import Link from "next/link";
import { METHOD_SOURCES, SECTION_LABEL, STUDY_PATH, missedStudyQuestions, sectionScore } from "@/data/questions/sources";

type Mode = "topic" | "mixed" | "timed" | "failure" | "review" | "incorrect" | "adaptive" | "mine";
const REASON_LABEL: Record<AdaptiveReason, { en: string; zh: string }> = {
  "wrong-confident": { en: "answered wrong with high confidence", zh: "高信心却答错" },
  wrong: { en: "latest answer was wrong", zh: "最近一次答错" },
  "weak-module": { en: "lower accuracy in this module", zh: "本模块准确率较低" },
  "weak-type": { en: "same question type as a current mistake", zh: "与当前错题题型相同" },
  "new-module": { en: "module not practised yet", zh: "尚未练习的模块" },
  unseen: { en: "not attempted yet", zh: "尚未作答" },
  review: { en: "answered correctly before (lower priority)", zh: "曾答对（优先级较低）" },
};
const TAG_LABEL: Record<QuestionTag, { en: string; zh: string }> = {
  concept: { en: "conceptual", zh: "概念" },
  calculation: { en: "calculation", zh: "计算" },
  tracing: { en: "algorithm tracing", zh: "算法追踪" },
  prediction: { en: "next-step prediction", zh: "下一步预测" },
  counterexample: { en: "counterexample", zh: "反例" },
  comparison: { en: "algorithm comparison", zh: "算法比较" },
  assumption: { en: "assumption identification", zh: "假设识别" },
  failure: { en: "when does it fail?", zh: "何时失效？" },
};
const TIMED_N = 10,
  TIMED_SECONDS = 15 * 60;

export function ExamLab() {
  const { t, tb } = useT();
  const records = useProgress((s) => s.questions);
  const mine = useMyQuestions((s) => s.questions);
  // the learner's own questions join every practice mode; the built-in bank stays first
  const all = useMemo(() => [...QUESTIONS, ...mine], [mine]);
  // mixed, timed, failure and adaptive practice draw only on the course modules, not the research-methods questions
  const course = useMemo(() => [...COURSE_QUESTIONS, ...mine], [mine]);
  const [mode, setMode] = useState<Mode>("topic");
  const [topic, setTopic] = useState("search");
  const [tag, setTag] = useState<QuestionTag | "all">("all");
  const [section, setSection] = useState("all");
  const [seed, setSeed] = useState(1);
  const [session, setSession] = useState(0); // remount cards for a fresh attempt
  const [score, setScore] = useState({ answered: 0, correct: 0 });
  const [timer, setTimer] = useState<{ start: number; now: number } | null>(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const p = params.get("topic");
    if (p && moduleById(p)) {
      setTopic(p);
      setMode("topic");
    }
    if (params.get("mode") === "mine") setMode("mine");
    const sec = params.get("section");
    if (sec && (sec === "none" || sec === "missed" || SECTION_LABEL[sec])) setSection(sec);
    setSeed(Math.floor(Math.random() * 1e6));
  }, []);

  // snapshot the review / incorrect lists when the mode starts, so answering does not reshuffle the page
  const snapshot = useRef<Record<string, string[]>>({});
  // a walkthrough section in the menu: its question count, and how many were right at the latest answers once any were tried
  const sectionOption = (k: string) => {
    const sc = sectionScore(k, records);
    return `${tb(SECTION_LABEL[k])} (${sc.n}${sc.tried ? t(`; ${sc.right} right`, `；答对 ${sc.right}`) : ""})`;
  };
  const reasons = useRef<Record<string, AdaptiveReason[]>>({});
  const list: Question[] = useMemo(() => {
    const rng = mulberry32(seed);
    let qs: Question[];
    switch (mode) {
      case "topic":
        qs = all.filter((q) => q.module === topic);
        if (topic === "meta-reasoning" && section === "missed") {
          // snapshot the missed questions once saved progress has loaded, so answering one does not remove its card
          const key = `missed-${session}`;
          if (!snapshot.current[key] && useProgress.persist.hasHydrated()) snapshot.current[key] = missedStudyQuestions(records);
          const ids = new Set(snapshot.current[key] ?? []);
          qs = qs.filter((q) => ids.has(q.id));
        } else if (topic === "meta-reasoning" && section !== "all") qs = qs.filter((q) => (section === "none" ? !METHOD_SOURCES[q.id] : METHOD_SOURCES[q.id] === section));
        break;
      case "mixed":
        qs = shuffle(rng, course.slice()).slice(0, 12);
        break;
      case "timed":
        qs = shuffle(rng, course.slice()).slice(0, TIMED_N);
        break;
      case "failure":
        qs = course.filter((q) => q.tags.includes("failure"));
        break;
      case "mine":
        qs = mine;
        break;
      case "adaptive": {
        const key = `adaptive-${session}`;
        if (!snapshot.current[key]) {
          const picks = adaptiveSet(course, useProgress.getState().questions, 12, rng);
          snapshot.current[key] = picks.map((p) => p.question.id);
          for (const p of picks) reasons.current[p.question.id] = p.reasons;
        }
        qs = snapshot.current[key].map((id) => all.find((q) => q.id === id)).filter((q): q is Question => !!q);
        break;
      }
      case "review":
      case "incorrect": {
        const key = `${mode}-${session}`;
        if (!snapshot.current[key]) {
          const r = useProgress.getState().questions;
          snapshot.current[key] = Object.entries(r)
            .filter(([, v]) => (mode === "review" ? v.due <= Date.now() : !v.lastCorrect))
            .map(([k]) => k);
        }
        const ids = new Set(snapshot.current[key]);
        qs = all.filter((q) => ids.has(q.id));
        break;
      }
    }
    return tag === "all" ? qs : qs.filter((q) => q.tags.includes(tag));
  }, [mode, topic, seed, session, tag, all, mine, section, records]);

  const start = (m: Mode) => {
    setMode(m);
    setSession((s) => s + 1);
    setScore({ answered: 0, correct: 0 });
    setSeed(Math.floor(Math.random() * 1e6));
    setTimer(m === "timed" ? { start: Date.now(), now: Date.now() } : null);
  };
  useEffect(() => {
    if (!timer) return;
    const id = setInterval(() => setTimer((x) => (x ? { ...x, now: Date.now() } : x)), 1000);
    return () => clearInterval(id);
  }, [timer?.start]); // eslint-disable-line react-hooks/exhaustive-deps
  const remaining = timer ? Math.max(0, TIMED_SECONDS - Math.floor((timer.now - timer.start) / 1000)) : 0;
  const timeUp = mode === "timed" && timer !== null && (remaining === 0 || score.answered >= TIMED_N);

  // count only records whose question still exists (a deleted learner question leaves its record behind)
  const live = Object.entries(records).filter(([id]) => all.some((q) => q.id === id)).map(([, r]) => r);
  const due = live.filter((r) => r.due <= now).length;
  const wrong = live.filter((r) => !r.lastCorrect).length;

  const modes: { id: Mode; label: string; count?: number }[] = [
    { id: "topic", label: t("Topic practice", "专题练习") },
    { id: "mixed", label: t("Mixed practice (12)", "混合练习（12）") },
    { id: "timed", label: t(`Timed (${TIMED_N} in 15 min)`, `限时（15 分钟 ${TIMED_N} 题）`) },
    { id: "failure", label: t("When does this algorithm fail?", "这个算法何时失效？") },
    { id: "adaptive", label: t("Adaptive (weakest areas first)", "自适应（先练薄弱处）") },
    { id: "review", label: t("Spaced review (due)", "间隔复习（到期）"), count: due },
    { id: "incorrect", label: t("Incorrect-question notebook", "错题本"), count: wrong },
    { id: "mine", label: t("My questions", "我写的题目"), count: mine.length },
  ];

  return (
    <article>
      <ModuleHeader kicker={t("Practice · Exam Laboratory", "练习 · 练习实验室")} title={t("Exam Laboratory", "练习实验室 (Exam Lab)")} subtitle={t(`${QUESTIONS.length} original questions. Every explanation says why the answer is right, why the others are wrong, which assumption matters, and which misconception is targeted.`, `${QUESTIONS.length} 道原创题。每个解析都说明为何答案正确、其他选项为何错误、哪个假设关键，以及针对哪种误解。`)} />
      <Callout kind="note" title={t("Not official examination material", "非官方考试材料")}>
        {t("These questions were written for this site and checked against the implemented algorithms. They are not UBC examination questions and do not indicate what any AI 322 exam will contain.", "这些题目为本站编写，并用已实现的算法核对过。它们不是 UBC 考题，也不代表任何 AI 322 考试的内容。")}
      </Callout>

      <div className="mb-3 flex flex-wrap gap-2">
        {modes.map((m) => (
          <button key={m.id} className={mode === m.id ? btnActive : buttonClass} onClick={() => start(m.id)}>
            {m.label}
            {m.count !== undefined && <span className="ml-1 text-muted">({m.count})</span>}
          </button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2 font-mono text-xs text-muted">
        {mode === "topic" && (
          <select className={`${selectClass} min-w-0 max-w-full`} value={topic} onChange={(e) => setTopic(e.target.value)} aria-label={t("Topic", "主题")}>
            {MODULES.filter((m) => m.assessed).map((m) => (
              <option key={m.id} value={m.id}>
                {tb(m.title)} ({all.filter((q) => q.module === m.id).length})
              </option>
            ))}
            <option value="meta-reasoning">
              {t("Research methods (sandbox, not course)", "研究方法（沙盒，非课程）")} ({all.filter((q) => q.module === "meta-reasoning").length})
            </option>
          </select>
        )}
        {mode === "topic" && topic === "meta-reasoning" && (
          <select className={`${selectClass} min-w-0 max-w-full`} value={section}
            onChange={(e) => {
              setSection(e.target.value);
              // a fresh look at the missed questions each time it is chosen
              if (e.target.value === "missed") setSession((s) => s + 1);
            }}
            aria-label={t("Walkthrough section", "演练页章节")}
          >
            <option value="all">{t("every section", "所有章节")}</option>
            {Object.keys(SECTION_LABEL)
              .filter((k) => Object.values(METHOD_SOURCES).includes(k))
              .map((k) => (
              <option key={k} value={k}>
                {sectionOption(k)}
              </option>
            ))}
            <option value="missed">
              {t("study questions you missed", "你答错的研究题")} ({missedStudyQuestions(records).length})
            </option>
            <option value="none">
              {t("not from the study", "非来自这项研究")} ({all.filter((q) => q.module === "meta-reasoning" && !METHOD_SOURCES[q.id]).length})
            </option>
          </select>
        )}
        {mode === "topic" && topic === "meta-reasoning" && SECTION_LABEL[section] && (
          <Link href={`${STUDY_PATH}#${section}`} className="text-accent underline" data-exam-section-link={section}>
            {t("Read this section first →", "先读这一节 →")}
          </Link>
        )}
        <select className={selectClass} value={tag} onChange={(e) => setTag(e.target.value as QuestionTag | "all")} aria-label={t("Question type", "题型")}>
          <option value="all">{t("all question types", "所有题型")}</option>
          {(Object.keys(TAG_LABEL) as QuestionTag[]).map((k) => (
            <option key={k} value={k}>
              {tb(TAG_LABEL[k])}
            </option>
          ))}
        </select>
        {(mode === "mixed" || mode === "timed" || mode === "adaptive") && (
          <button className={buttonClass} onClick={() => start(mode)}>
            ↻ {t("New set", "换一组")}
          </button>
        )}
        <span>
          {t("this session", "本轮")}: {score.correct}/{score.answered}
        </span>
        {mode === "timed" && timer && (
          <span className={remaining < 60 ? "text-err" : "text-accent"}>
            ⏱ {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}
          </span>
        )}
      </div>

      {timeUp && (
        <div className="mb-4 border border-accent bg-accent/10 p-3 font-mono text-sm">
          {t(`Timed set finished: ${score.correct} of ${score.answered} answered correctly (${TIMED_N} questions, ${Math.round((TIMED_SECONDS - remaining) / 60)} min used). Unanswered questions count as not attempted, not as wrong.`, `限时练习结束：答对 ${score.correct}/${score.answered}（共 ${TIMED_N} 题，用时 ${Math.round((TIMED_SECONDS - remaining) / 60)} 分钟）。未答题目计为未作答，而非答错。`)}
        </div>
      )}

      {list.length === 0 ? (
        <p className="border border-line p-4 text-sm text-muted">
          {mode === "mine" ? (
            <>
              {t("You have not written any questions yet. ", "你还没有写过题目。")}
              <Link href="/notebook#my-questions" className="text-accent underline">
                {t("Write one in the Experiment Notebook", "在实验笔记本中写一道")}
              </Link>
              .
            </>
          ) : mode === "review" ? t("Nothing is due for review. Questions you answer are scheduled with a Leitner system: a wrong answer returns to box 1 (review today); a confident correct answer moves up one box (1, 2, 4, 8, 16 days).", "没有到期需复习的题目。你回答的题目用 Leitner 系统安排：答错回到第 1 盒（今天复习）；有把握的正确回答升一盒（1、2、4、8、16 天）。") : mode === "incorrect" ? t("No incorrect questions yet. Questions whose latest answer was wrong appear here until you answer them correctly.", "还没有错题。最近一次答错的题目会出现在这里，直到你答对为止。") : t("No questions match this filter.", "没有符合筛选条件的题目。")}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {list.map((q, i) => (
            <fieldset key={`${session}-${q.id}`} disabled={timeUp && mode === "timed"} className="min-w-0">
              <QuestionCard q={q} index={i} onAnswered={(ok) => setScore((s) => ({ answered: s.answered + 1, correct: s.correct + (ok ? 1 : 0) }))} />
              {mode === "adaptive" && reasons.current[q.id] && (
                <div className="mt-0.5 font-mono text-[10px] text-accent-2">
                  {t("why this question", "为何选这题")}: {reasons.current[q.id].map((r) => tb(REASON_LABEL[r])).join(" · ")}
                </div>
              )}
              {records[q.id] && (
                <div className="mt-0.5 font-mono text-[10px] text-muted">
                  {t("history", "记录")}: {records[q.id].correct}/{records[q.id].attempts} · {t("box", "盒")} {records[q.id].box} · {t("next review in", "下次复习")} {LEITNER_INTERVALS[records[q.id].box]} {t("day(s)", "天")}
                </div>
              )}
            </fieldset>
          ))}
        </div>
      )}

      <ProgressPanel />
    </article>
  );
}

function ProgressPanel() {
  const { t, tb } = useT();
  const s = useProgress();
  const mastery = useMastery();
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState("");
  const recs = Object.entries(s.questions);
  const attempts = recs.reduce((a, [, r]) => a + r.attempts, 0);
  const correct = recs.reduce((a, [, r]) => a + r.correct, 0);
  const overconfident = recs.filter(([, r]) => !r.lastCorrect && r.confidence === 3);
  const misconceptions = new Map<string, number>();
  for (const [, r] of recs) if (r.misconception && !r.lastCorrect) misconceptions.set(r.misconception, (misconceptions.get(r.misconception) ?? 0) + 1);
  const byConf = [1, 2, 3].map((c) => {
    const rs = recs.filter(([, r]) => r.confidence === c);
    return { c, n: rs.length, acc: rs.length ? rs.filter(([, r]) => r.lastCorrect).length / rs.length : null };
  });

  const importFile = async (f: File) => {
    try {
      const data = JSON.parse(await f.text());
      if (typeof data !== "object" || !data || !("questions" in data)) throw new Error("bad");
      s.importState({ concepts: data.concepts ?? {}, experiments: data.experiments ?? {}, questions: data.questions ?? {}, lastVisited: data.lastVisited ?? null });
      if ("remedyPrefs" in data) useRemedyPrefs.getState().replace(sanitizePrefs(data.remedyPrefs));
      setMsg(t("Progress imported.", "进度已导入。"));
    } catch {
      setMsg(t("That file is not a Reasoning Lab progress export.", "该文件不是 Reasoning Lab 的进度导出文件。"));
    }
  };

  return (
    <section id="progress" className="mt-10 space-y-3">
      <h2 className="font-serif text-2xl">{t("Learning progress", "学习进度")}</h2>
      <div className="flex flex-wrap gap-2">
        <Metric label={t("concepts seen", "已浏览概念")} value={Object.values(s.concepts).filter((x) => x !== "none").length} />
        <Metric label={t("experiments completed", "完成实验")} value={Object.values(s.experiments).reduce((a, b) => a + b, 0)} />
        <Metric label={t("questions attempted", "答题次数")} value={attempts} />
        <Metric label={t("accuracy", "准确率")} value={attempts ? `${Math.round((correct / attempts) * 100)}%` : "—"} tone="accent" />
        <Metric label={t("confident but wrong", "自信却答错")} value={overconfident.length} tone={overconfident.length ? "warn" : undefined} />
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Panel title={t("By module", "按模块")}>
          <table className="w-full font-mono text-[12px]">
            <thead>
              <tr className="text-left text-muted">
                <th className="py-1 pr-2">{t("module", "模块")}</th>
                <th className="pr-2">{t("level", "层级")}</th>
                <th className="pr-2">{t("questions", "题目")}</th>
                <th>{t("accuracy", "准确率")}</th>
              </tr>
            </thead>
            <tbody>
              {MODULES.filter((m) => m.assessed).map((m) => {
                const mm = moduleMastery(s.questions, m.id);
                return (
                  <tr key={m.id} className="border-t border-line">
                    <td className="py-1 pr-2">{tb(m.title)}</td>
                    <td className="pr-2 text-accent">{tb(MASTERY_LABEL[mastery(m.id)])}</td>
                    <td className="pr-2">
                      {mm.attempted}/{QUESTIONS.filter((q) => q.module === m.id).length}
                    </td>
                    <td>{mm.attempted ? `${Math.round(mm.accuracy * 100)}%` : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
        <div className="space-y-3">
          <Panel title={t("Confidence calibration (latest answers)", "信心校准（最近一次作答）")}>
            <div className="space-y-1 font-mono text-[12px]">
              {byConf.map((b) => (
                <div key={b.c} className="flex justify-between">
                  <span>{[t("guess", "猜测"), t("fairly sure", "比较确定"), t("certain", "确定")][b.c - 1]}</span>
                  <span>{b.acc === null ? "—" : t(`${Math.round(b.acc * 100)}% correct (${b.n} questions)`, `正确率 ${Math.round(b.acc * 100)}%（${b.n} 题）`)}</span>
                </div>
              ))}
              <p className="pt-1 text-[11px] text-muted">{t("Well-calibrated learners are right more often when they feel certain. “Certain but wrong” answers usually point to a misconception rather than a slip.", "校准良好的学习者在感到确定时更常答对。“确定却答错”通常指向误解而非粗心。")}</p>
            </div>
          </Panel>
          <Panel title={t("Repeated misconceptions", "反复出现的误解")}>
            {misconceptions.size ? (
              <ul className="list-none space-y-1 pl-0 text-[12.5px]">
                {[...misconceptions.entries()]
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 6)
                  .map(([m, n]) => (
                    <li key={m}>
                      <span className="font-mono text-warn">×{n}</span> {m}
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="text-xs text-muted">{t("None recorded. Misconceptions appear here when you answer a question incorrectly.", "暂无记录。答错题目时，相关误解会显示在这里。")}</p>
            )}
          </Panel>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button className={buttonClass} onClick={() => downloadJSON("reasoning-lab-progress.json", { concepts: s.concepts, experiments: s.experiments, questions: s.questions, lastVisited: s.lastVisited, remedyPrefs: { byQuestion: useRemedyPrefs.getState().byQuestion, byStep: useRemedyPrefs.getState().byStep }, exportedAt: new Date().toISOString() })}>
          ⤓ {t("Export progress (JSON)", "导出进度（JSON）")}
        </button>
        <button className={buttonClass} onClick={() => fileRef.current?.click()}>
          ⤒ {t("Import progress", "导入进度")}
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])} />
        {!confirmReset ? (
          <button className={buttonClass} onClick={() => setConfirmReset(true)}>
            ✕ {t("Reset progress", "重置进度")}
          </button>
        ) : (
          <>
            <span className="font-mono text-xs text-warn">{t("Erase all progress on this device, including remembered “revisit” setups?", "清除本设备上的所有进度（包括记住的复习设置）？")}</span>
            <button
              className={buttonClass}
              onClick={() => {
                s.reset();
                useRemedyPrefs.getState().reset();
                setConfirmReset(false);
                setMsg(t("Progress reset.", "进度已重置。"));
              }}
            >
              {t("Yes, reset", "确认重置")}
            </button>
            <button className={buttonClass} onClick={() => setConfirmReset(false)}>
              {t("Cancel", "取消")}
            </button>
          </>
        )}
        {msg && <span className="font-mono text-xs text-muted">{msg}</span>}
      </div>
      <p className="text-xs text-muted">{t("Progress is stored only in this browser (LocalStorage). Nothing is sent to a server.", "进度仅保存在此浏览器中（LocalStorage），不会发送到任何服务器。")}</p>
    </section>
  );
}
