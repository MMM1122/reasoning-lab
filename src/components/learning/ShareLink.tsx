"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { buttonClass } from "@/components/simulation/Controls";
import { shareFragment, type SharePayload } from "@/lib/persistence/share";

/** A button that reveals a read-only share link for a payload, with a copy button and a privacy note. */
export function ShareLink({ payload, label }: { payload: () => SharePayload; label: string }) {
  const { t } = useT();
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const open = () => {
    setUrl(`${window.location.origin}/notebook${shareFragment(payload())}`);
    setCopied(false);
  };
  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  if (!url)
    return (
      <button type="button" className={buttonClass} onClick={open}>
        ⧉ {label}
      </button>
    );
  return (
    <div className="w-full space-y-1 border border-line p-2" data-share-link>
      <div className="flex flex-wrap items-center gap-2">
        <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 border border-line bg-bg px-2 py-1 font-mono text-[11px] text-fg" aria-label={t("Share link", "分享链接")} />
        <button type="button" className={buttonClass} onClick={copy}>
          {copied ? t("Copied", "已复制") : t("Copy", "复制")}
        </button>
        <button type="button" className={buttonClass} onClick={() => setUrl(null)}>
          {t("Close", "关闭")}
        </button>
      </div>
      <p className="text-[11.5px] text-muted">
        {t(
          `Everything is inside the link (${url.length.toLocaleString()} characters), after the # sign, which browsers do not send to the server: nothing is uploaded. Anyone you give the link to can read the experiment, its notes and the question, and can add a copy to their own notebook.`,
          `所有内容都在链接中（${url.length.toLocaleString()} 个字符），位于 # 号之后，浏览器不会把这部分发送给服务器：没有任何上传。收到链接的人都能读到实验、笔记和题目，并可把副本加入自己的笔记本。`,
        )}
      </p>
    </div>
  );
}
