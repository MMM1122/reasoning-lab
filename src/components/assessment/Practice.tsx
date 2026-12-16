"use client";
import Link from "next/link";
import { questionsFor } from "@/data/questions/bank";
import { useT } from "@/hooks/useT";
import { QuestionCard } from "./QuestionCard";

export function Practice({ module, limit = 4 }: { module: string; limit?: number }) {
  const { t } = useT();
  const qs = questionsFor(module).slice(0, limit);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        {t("Original practice questions (not official exam questions). Answers update your progress and spaced-repetition schedule.", "原创练习题（非官方考题）。作答会更新你的进度与间隔重复计划。")}
      </p>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {qs.map((q, i) => (
          <QuestionCard key={q.id} q={q} index={i} />
        ))}
      </div>
      <Link href={`/exam?topic=${module}`} className="inline-block font-mono text-xs text-accent underline">
        {t(`All ${module} questions in the Exam Lab →`, `在练习实验室中查看全部 ${module} 题目 →`)}
      </Link>
    </div>
  );
}
