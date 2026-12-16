"use client";
import Link from "next/link";
import { useEffect } from "react";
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
  if (!message) return null;
  return (
    <div role="status" className="fixed bottom-5 left-5 z-50 border border-accent bg-surface px-4 py-2 font-mono text-xs text-fg">
      {message}{" "}
      {href && (
        <Link href={href} className="ml-2 text-accent underline" onClick={clear}>
          {t("open", "打开")}
        </Link>
      )}
    </div>
  );
}
