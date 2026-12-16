"use client";
import Link from "next/link";
import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useToast } from "@/store/toast";
import { useT } from "@/hooks/useT";

export function Toast() {
  const { message, href, clear } = useToast();
  const { t } = useT();
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(clear, 5000);
    return () => clearTimeout(id);
  }, [message, clear]);
  return (
    <AnimatePresence>
      {message && (
        <motion.div
          key={message}
          role="status"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed bottom-5 left-5 z-50 border border-accent bg-surface px-4 py-2 font-mono text-xs text-fg"
        >
          {message}{" "}
          {href && (
            <Link href={href} className="ml-2 text-accent underline" onClick={clear}>
              {t("open", "打开")}
            </Link>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
