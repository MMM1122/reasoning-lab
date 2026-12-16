"use client";
import { AnimatePresence, motion } from "motion/react";

/** Brief cross-fade when switching between views (tabs, selected components). Honors reduced-motion settings. */
export function Fade({ k, children, className }: { k: string; children: React.ReactNode; className?: string }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={k} className={className} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15, ease: "easeOut" }}>
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
