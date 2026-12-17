"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { moduleOfQuestion, isLearnerQuestionId } from "@/data/questions/types";

/** Mastery is evidence-based, never time-based. */
export type MasteryLevel = "none" | "seen" | "understood" | "practiced" | "mastered";
export const MASTERY_ORDER: MasteryLevel[] = ["none", "seen", "understood", "practiced", "mastered"];

export interface QuestionRecord {
  attempts: number;
  correct: number;
  lastCorrect: boolean;
  confidence: number; // 1–3
  /** spaced repetition (Leitner box 1–5) */
  box: number;
  due: number; // epoch ms
  misconception?: string;
}

interface ProgressState {
  concepts: Record<string, MasteryLevel>;
  experiments: Record<string, number>; // experiment id -> times completed
  questions: Record<string, QuestionRecord>;
  lastVisited: string | null;
  markSeen: (moduleId: string) => void;
  setConcept: (id: string, level: MasteryLevel) => void;
  completeExperiment: (id: string) => void;
  recordAnswer: (qid: string, correct: boolean, confidence: number, misconception?: string) => void;
  reset: () => void;
  importState: (s: Partial<ProgressState>) => void;
}

const DAY = 24 * 3600 * 1000;
export const LEITNER_INTERVALS = [0, 1, 2, 4, 8, 16]; // days for boxes 1..5

const raise = (cur: MasteryLevel | undefined, to: MasteryLevel): MasteryLevel =>
  MASTERY_ORDER.indexOf(cur ?? "none") >= MASTERY_ORDER.indexOf(to) ? (cur as MasteryLevel) : to;

export const useProgress = create<ProgressState>()(
  persist(
    (set) => ({
      concepts: {},
      experiments: {},
      questions: {},
      lastVisited: null,
      markSeen: (id) => set((s) => ({ concepts: { ...s.concepts, [id]: raise(s.concepts[id], "seen") }, lastVisited: id })),
      setConcept: (id, level) => set((s) => ({ concepts: { ...s.concepts, [id]: level } })),
      completeExperiment: (id) =>
        set((s) => {
          const mod = id.split(":")[0];
          return { experiments: { ...s.experiments, [id]: (s.experiments[id] ?? 0) + 1 }, concepts: { ...s.concepts, [mod]: raise(s.concepts[mod], "understood") } };
        }),
      recordAnswer: (qid, correct, confidence, misconception) =>
        set((s) => {
          const prev = s.questions[qid] ?? { attempts: 0, correct: 0, lastCorrect: false, confidence: 2, box: 1, due: 0 };
          // Leitner scheduling: correct + confident → move up a box; wrong → back to box 1
          let box = correct ? Math.min(5, prev.box + (confidence >= 2 ? 1 : 0)) : 1;
          if (box < 1) box = 1;
          const rec: QuestionRecord = {
            attempts: prev.attempts + 1,
            correct: prev.correct + (correct ? 1 : 0),
            lastCorrect: correct,
            confidence,
            box,
            due: Date.now() + LEITNER_INTERVALS[box] * DAY,
            misconception: correct ? prev.misconception : misconception ?? prev.misconception,
          };
          const mod = moduleOfQuestion(qid);
          return { questions: { ...s.questions, [qid]: rec }, concepts: { ...s.concepts, [mod]: raise(s.concepts[mod], "practiced") } };
        }),
      reset: () => set({ concepts: {}, experiments: {}, questions: {}, lastVisited: null }),
      importState: (st) => set((s) => ({ ...s, ...st })),
    }),
    { name: "rl-progress", skipHydration: true },
  ),
);

/**
 * Demonstrated mastery: ≥ 3 distinct questions in the module answered correctly on the latest attempt with ≥ 80% accuracy overall.
 * Questions the learner wrote themselves are excluded: answering your own question is practice, not evidence of mastery.
 */
export function moduleMastery(questions: Record<string, QuestionRecord>, moduleId: string): { attempted: number; accuracy: number; mastered: boolean } {
  const qs = Object.entries(questions).filter(([k]) => moduleOfQuestion(k) === moduleId && !isLearnerQuestionId(k));
  const attempts = qs.reduce((a, [, q]) => a + q.attempts, 0);
  const correct = qs.reduce((a, [, q]) => a + q.correct, 0);
  const accuracy = attempts ? correct / attempts : 0;
  const lastRight = qs.filter(([, q]) => q.lastCorrect).length;
  return { attempted: qs.length, accuracy, mastered: lastRight >= 3 && accuracy >= 0.8 };
}
