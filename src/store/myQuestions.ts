"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Question } from "@/data/questions/types";

/** Questions the learner wrote in the notebook. They join the exam lab and its spaced review. */
interface MyQuestionsState {
  questions: Question[];
  save: (q: Question) => void;
  remove: (id: string) => void;
  merge: (qs: Question[]) => number;
}

export const useMyQuestions = create<MyQuestionsState>()(
  persist(
    (set, get) => ({
      questions: [],
      save: (q) => set((s) => ({ questions: s.questions.some((x) => x.id === q.id) ? s.questions.map((x) => (x.id === q.id ? q : x)) : [q, ...s.questions] })),
      remove: (id) => set((s) => ({ questions: s.questions.filter((x) => x.id !== id) })),
      merge: (qs) => {
        const known = new Set(get().questions.map((q) => q.id));
        const fresh = qs.filter((q) => !known.has(q.id));
        set((s) => ({ questions: [...fresh, ...s.questions] }));
        return fresh.length;
      },
    }),
    { name: "rl-my-questions", skipHydration: true },
  ),
);
