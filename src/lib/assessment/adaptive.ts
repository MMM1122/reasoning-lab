import type { Question, QuestionTag } from "@/data/questions/types";
import type { QuestionRecord } from "@/store/progress";
import type { RNG } from "@/lib/random/rng";

export type AdaptiveReason = "wrong-confident" | "wrong" | "weak-module" | "weak-type" | "new-module" | "unseen" | "review";

export interface AdaptivePick {
  question: Question;
  score: number;
  reasons: AdaptiveReason[];
}

const moduleOf = (qid: string) => qid.replace(/-\d+$/, "");

/**
 * Choose practice questions from the learner's own evidence, weakest areas first:
 *  +4 latest answer wrong with high confidence (a misconception, not a guess), +3 latest answer wrong otherwise;
 *  +2·(1 − accuracy) for the module, +1 for a module never practised;
 *  +1 if the question shares a type (tracing, calculation, …) with a currently wrong answer in the same module;
 *  +0.5 for a question never attempted; −0.5 per Leitner box for questions already answered correctly.
 * Ties are broken by a seeded shuffle so a new set can be drawn.
 */
export function adaptiveSet(questions: Question[], records: Record<string, QuestionRecord>, n: number, rng: RNG): AdaptivePick[] {
  const modAcc = new Map<string, { a: number; c: number }>();
  const wrongTypes = new Map<string, Set<QuestionTag>>();
  for (const [qid, r] of Object.entries(records)) {
    const m = moduleOf(qid);
    const x = modAcc.get(m) ?? { a: 0, c: 0 };
    modAcc.set(m, { a: x.a + r.attempts, c: x.c + r.correct });
    if (!r.lastCorrect) {
      const q = questions.find((y) => y.id === qid);
      if (q) {
        const s = wrongTypes.get(m) ?? new Set<QuestionTag>();
        q.tags.forEach((tg) => s.add(tg));
        wrongTypes.set(m, s);
      }
    }
  }
  const picks = questions.map((q) => {
    const r = records[q.id];
    const reasons: AdaptiveReason[] = [];
    let score = 0;
    if (r && !r.lastCorrect) {
      if (r.confidence >= 3) {
        score += 4;
        reasons.push("wrong-confident");
      } else {
        score += 3;
        reasons.push("wrong");
      }
    }
    const acc = modAcc.get(q.module);
    if (!acc) {
      score += 1;
      reasons.push("new-module");
    } else if (acc.a > 0 && acc.c / acc.a < 1) {
      score += 2 * (1 - acc.c / acc.a);
      reasons.push("weak-module");
    }
    if (!(r && !r.lastCorrect) && q.tags.some((tg) => wrongTypes.get(q.module)?.has(tg))) {
      score += 1;
      reasons.push("weak-type");
    }
    if (!r) {
      score += 0.5;
      reasons.push("unseen");
    } else if (r.lastCorrect) {
      score -= 0.5 * r.box;
      reasons.push("review");
    }
    return { question: q, score, reasons, tie: rng() };
  });
  picks.sort((a, b) => b.score - a.score || a.tie - b.tie);
  return picks.slice(0, n).map(({ question, score, reasons }) => ({ question, score, reasons }));
}
