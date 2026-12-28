"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CATEGORIES, EXTRA_LINKS, MODULES } from "@/data/modules";
import { useT } from "@/hooks/useT";
import { useSettings } from "@/store/settings";
import { EasterEggToast } from "./EasterEggToast";
import { Toast } from "./Toast";

function NavContent({ onNavigate }: { onNavigate?: () => void }) {
  const { tb, t } = useT();
  const path = usePathname();
  const item = (href: string, label: string) => {
    const active = path === href || (href !== "/" && path.startsWith(href + "/"));
    return (
      <Link
        key={href}
        href={href}
        onClick={onNavigate}
        className={`block border-l py-1 pl-3 text-[13px] transition-colors ${active ? "border-accent text-accent" : "border-line text-muted hover:border-accent-2 hover:text-fg"}`}
      >
        {label}
      </Link>
    );
  };
  return (
    <nav aria-label={t("Laboratories", "实验室导航")} className="space-y-5">
      {CATEGORIES.map((c) => (
        <div key={c.id}>
          <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-accent-2">
            {c.numeral}. {tb(c.title)}
          </div>
          {MODULES.filter((m) => m.category === c.id).map((m) => item(m.href, tb(m.title)))}
        </div>
      ))}
      <div>
        <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-accent-2">{t("Practice", "练习")}</div>
        {EXTRA_LINKS.map((l) => item(l.href, tb(l.title)))}
      </div>
    </nav>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { t, lang } = useT();
  const { setLang, theme, setTheme } = useSettings();
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 print:hidden border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-12 max-w-[1500px] items-center gap-3 px-4">
          <button className="rounded border border-line px-2 py-0.5 text-sm lg:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={t("Toggle navigation", "切换导航")}>
            ☰
          </button>
          <Link href="/" className="flex items-baseline gap-2">
            <span className="font-serif text-lg tracking-tight text-fg">The Reasoning Lab</span>
            <span className="hidden font-mono text-[10px] uppercase tracking-widest text-muted sm:inline">{t("an instrument for thinking", "思考的仪器")}</span>
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <Link href="/notebook" className="hidden rounded border border-line px-2 py-1 font-mono text-[11px] text-muted hover:text-fg sm:inline">
              {t("Notebook", "笔记本")}
            </Link>
            <button
              onClick={() => setLang(lang === "en" ? "zh" : "en")}
              className="rounded border border-line px-2 py-1 font-mono text-[11px] text-muted hover:text-fg"
              aria-label={t("Switch to Chinese", "切换到英文")}
            >
              {lang === "en" ? "中文" : "EN"}
            </button>
            <button
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              className="rounded border border-line px-2 py-1 font-mono text-[11px] text-muted hover:text-fg"
              aria-label={t("Toggle colour theme", "切换主题")}
            >
              {theme === "dark" ? t("Light", "浅色") : t("Dark", "深色")}
            </button>
          </div>
        </div>
      </header>
      <div className="mx-auto flex max-w-[1500px]">
        <aside className="sticky top-12 hidden print:hidden h-[calc(100vh-3rem)] w-56 shrink-0 overflow-y-auto border-r border-line px-4 py-6 lg:block">
          <NavContent />
        </aside>
        {open && (
          <div className="fixed inset-0 top-12 z-30 overflow-y-auto bg-bg px-5 py-6 lg:hidden">
            <NavContent onNavigate={() => setOpen(false)} />
          </div>
        )}
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-8">{children}</main>
      </div>
      <footer className="border-t border-line px-6 py-6 text-center font-mono text-[11px] text-muted">
        {t(
          "Original educational material. Not an official UBC resource; topics are aligned with publicly available course information and may differ from your offering.",
          "原创教学材料。并非 UBC 官方资源；内容依据公开课程信息编排，可能与你所修的学期不同。",
        )}
      </footer>
      <EasterEggToast />
      <Toast />
    </div>
  );
}
