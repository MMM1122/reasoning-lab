"use client";
import { useEffect, useState } from "react";
import { MotionConfig } from "motion/react";
import { useSettings } from "@/store/settings";
import { useProgress } from "@/store/progress";
import { useNotebook } from "@/store/notebook";
import { useMyQuestions } from "@/store/myQuestions";
import { useRemedyPrefs } from "@/store/remedyPrefs";

export function Providers({ children }: { children: React.ReactNode }) {
  const theme = useSettings((s) => s.theme);
  const lang = useSettings((s) => s.lang);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    Promise.all([useSettings.persist.rehydrate(), useProgress.persist.rehydrate(), useNotebook.persist.rehydrate(), useMyQuestions.persist.rehydrate(), useRemedyPrefs.persist.rehydrate()]).then(() => setReady(true));
  }, []);
  useEffect(() => {
    const el = document.documentElement;
    el.classList.toggle("light", theme === "light");
    el.classList.toggle("dark", theme === "dark");
    el.lang = lang === "zh" ? "zh-CN" : "en";
  }, [theme, lang]);
  return (
    <MotionConfig reducedMotion="user">
      <div data-ready={ready ? "1" : "0"}>{children}</div>
    </MotionConfig>
  );
}
