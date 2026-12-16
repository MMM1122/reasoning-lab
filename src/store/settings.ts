"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Lang = "en" | "zh";
export type Theme = "dark" | "light";

interface SettingsState {
  lang: Lang;
  theme: Theme;
  setLang: (l: Lang) => void;
  setTheme: (t: Theme) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      lang: "en",
      theme: "dark",
      setLang: (lang) => set({ lang }),
      setTheme: (theme) => set({ theme }),
    }),
    { name: "rl-settings", skipHydration: true },
  ),
);
