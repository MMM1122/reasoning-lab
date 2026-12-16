"use client";
import { useSettings } from "@/store/settings";

export type Bi = { en: string; zh: string };

/** t(en, zh) picks the active language. Chinese strings keep English terms in parentheses by convention. */
export function useT() {
  const lang = useSettings((s) => s.lang);
  const t = (en: string, zh: string) => (lang === "zh" ? zh : en);
  const tb = (b: Bi) => (lang === "zh" ? b.zh : b.en);
  return { t, tb, lang };
}
