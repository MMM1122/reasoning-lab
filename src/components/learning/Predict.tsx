"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useT, type Bi } from "@/hooks/useT";

/**
 * Predict-before-running: the learner commits to a prediction; only then is the outcome revealed.
 * `answer` may be computed live from the actual algorithm so the reveal always matches the experiment.
 */
export function Predict({ question, options, answer, explanation, onReveal }: { question: Bi; options: Bi[]; answer: number; explanation: Bi; onReveal?: () => void }) {
  const { tb, t } = useT();
  const [choice, setChoice] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="my-3 border border-line bg-surface/70 p-4">
      <div className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</div>
      <p className="mt-1 font-medium">{tb(question)}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((o, i) => {
          const state = revealed ? (i === answer ? "border-solution text-solution" : i === choice ? "border-err text-err" : "border-line text-muted") : i === choice ? "border-accent text-accent" : "border-line";
          return (
            <button key={i} disabled={revealed} onClick={() => setChoice(i)} className={`rounded border px-3 py-1 text-sm ${state}`}>
              {tb(o)}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex gap-2">
        <button
          disabled={choice === null || revealed}
          onClick={() => {
            setRevealed(true);
            onReveal?.();
          }}
          className="rounded border border-accent px-3 py-1 font-mono text-xs text-accent disabled:opacity-40"
        >
          {t("Commit & reveal", "确认并揭晓")}
        </button>
        {revealed && (
          <button
            onClick={() => {
              setRevealed(false);
              setChoice(null);
            }}
            className="rounded border border-line px-3 py-1 font-mono text-xs text-muted"
          >
            {t("Try again", "重试")}
          </button>
        )}
      </div>
      <AnimatePresence>
        {revealed && (
          <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.25 }} className="mt-3 overflow-hidden text-sm">
            <span className={choice === answer ? "text-solution" : "text-err"}>{choice === answer ? t("Correct. ", "正确。") : t("Not quite. ", "不完全对。")}</span>
            {tb(explanation)}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
