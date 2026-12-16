"use client";
import { useEffect } from "react";
import { EGG_TEXT, useEasterEggs } from "@/store/eastereggs";
import { useT } from "@/hooks/useT";

export function EasterEggToast() {
  const { active, dismiss } = useEasterEggs();
  const { tb, t } = useT();
  useEffect(() => {
    if (!active) return;
    const id = setTimeout(dismiss, 9000);
    return () => clearTimeout(id);
  }, [active, dismiss]);
  if (!active) return null;
  const egg = EGG_TEXT[active];
  return (
    <div role="status" className="fixed bottom-5 right-5 z-50 max-w-sm border border-accent-2 bg-surface p-4 shadow-lg">
      <div className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{tb(egg.title)}</div>
      <p className="mt-1 font-serif text-[15px] italic text-fg">“{tb(egg)}”</p>
      <button onClick={dismiss} className="mt-2 font-mono text-[11px] text-muted underline hover:text-fg">
        {t("dismiss", "关闭")}
      </button>
    </div>
  );
}
