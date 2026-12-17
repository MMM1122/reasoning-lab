"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { choosePreset, forgetPreset, type Remedy, type RemedyPrefs } from "@/lib/learning/paths";

/** Which lab preset a "revisit in the lab" link opens, as chosen by the learner. Stored locally only. */
interface RemedyPrefsState extends RemedyPrefs {
  choose: (r: Pick<Remedy, "step" | "ambiguous">, questionId: string, preset: string) => void;
  forget: (questionId: string) => void;
  reset: () => void;
  replace: (p: RemedyPrefs) => void;
}

export const useRemedyPrefs = create<RemedyPrefsState>()(
  persist(
    (set) => ({
      byQuestion: {},
      byStep: {},
      choose: (r, questionId, preset) => set((s) => choosePreset(s, r, questionId, preset)),
      forget: (questionId) => set((s) => forgetPreset(s, questionId)),
      reset: () => set({ byQuestion: {}, byStep: {} }),
      replace: (p) => set({ byQuestion: p.byQuestion, byStep: p.byStep }),
    }),
    { name: "rl-remedy-prefs", skipHydration: true, partialize: (s) => ({ byQuestion: s.byQuestion, byStep: s.byStep }) },
  ),
);
