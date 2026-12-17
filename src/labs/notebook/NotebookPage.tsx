"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/hooks/useT";
import { useNotebook, stashReopen, type NotebookEntry } from "@/store/notebook";
import { moduleById } from "@/data/modules";
import { buttonClass, btnActive } from "@/components/simulation/Controls";
import { ModuleHeader, Callout } from "@/components/learning/Section";
import { download, downloadJSON } from "@/lib/persistence/download";
import { toCSV } from "@/lib/statistics/stats";
import { useProgress } from "@/store/progress";
import { useMyQuestions } from "@/store/myQuestions";
import { isLearnerQuestion } from "@/lib/assessment/learnerQuestions";
import { QuestionEditor } from "@/components/assessment/QuestionEditor";
import type { Question } from "@/data/questions/types";
import { MODULES } from "@/data/modules";
import { decodeShareAny, shareFromHash, toSharedEntry, type SharePayload } from "@/lib/persistence/share";
import { ShareLink } from "@/components/learning/ShareLink";
import { SharedPanel } from "./SharedPanel";

const SHARE_MODULES = [...MODULES.map((m) => m.id), "notebook"];

type Field = "researchQuestion" | "hypothesis" | "observations" | "results" | "interpretation" | "alternatives" | "nextExperiment";
const FIELDS: { key: Field; en: string; zh: string; hint: { en: string; zh: string } }[] = [
  { key: "researchQuestion", en: "Research question", zh: "研究问题", hint: { en: "What do you want to find out?", zh: "你想弄清楚什么？" } },
  { key: "hypothesis", en: "Hypothesis", zh: "假设", hint: { en: "A prediction that could turn out to be false.", zh: "一个可能被证伪的预测。" } },
  { key: "observations", en: "Observations", zh: "观察", hint: { en: "What did you see while the algorithm ran?", zh: "算法运行时你看到了什么？" } },
  { key: "results", en: "Results", zh: "结果", hint: { en: "Measured outcomes (filled automatically when saved from a lab).", zh: "测得的结果（从实验室保存时自动填写）。" } },
  { key: "interpretation", en: "Interpretation", zh: "解释", hint: { en: "What do the results mean? Which assumption explains them?", zh: "结果意味着什么？哪个假设可以解释它们？" } },
  { key: "alternatives", en: "Alternative explanations", zh: "替代解释", hint: { en: "What else could produce the same results?", zh: "还有什么可能产生同样的结果？" } },
  { key: "nextExperiment", en: "Next experiment", zh: "下一个实验", hint: { en: "What would you change, and what would you expect?", zh: "你会改变什么，预期会怎样？" } },
];

function toMarkdown(entries: NotebookEntry[], questions: Question[]): string {
  const out = ["# The Reasoning Lab — Experiment Notebook", "", `Exported ${new Date().toISOString()}`, ""];
  for (const e of entries) {
    out.push(`## ${e.name}`, "", `- Module: ${e.module}`, `- Created: ${new Date(e.createdAt).toISOString()}`, "");
    for (const f of FIELDS) if (e[f.key]) out.push(`### ${f.en}`, "", e[f.key], "");
    out.push("### Configuration", "", "```json", JSON.stringify(e.configuration, null, 2), "```", "");
  }
  if (questions.length) {
    out.push("## Questions I wrote", "");
    questions.forEach((q, i) => {
      const ans = q.kind === "mcq" ? q.options![q.answer as number].en : q.kind === "tf" ? String(q.answer) : `${q.answer}${q.tolerance ? ` ± ${q.tolerance}` : ""}`;
      out.push(`### Q${i + 1} (${q.module}, ${q.kind})`, "", q.prompt.en, "");
      if (q.options) q.options.forEach((o, j) => out.push(`${j + 1}. ${o.en}`));
      out.push("", `**Answer:** ${ans}`, "", `**Why:** ${q.why.en}`, "", `**Why not the others:** ${q.whyNot.en}`, "", `**Assumption:** ${q.assumption.en}`, "", `**Misconception:** ${q.misconception.en}`, "");
    });
  }
  return out.join("\n");
}

const isEntry = (x: unknown): x is NotebookEntry => typeof x === "object" && x !== null && typeof (x as NotebookEntry).id === "string" && typeof (x as NotebookEntry).name === "string" && typeof (x as NotebookEntry).module === "string";

export function NotebookPage() {
  const { t, tb, lang } = useT();
  const router = useRouter();
  const { entries, add, update, remove, replaceAll } = useNotebook();
  const myQuestions = useMyQuestions((s) => s.questions);
  const mergeQuestions = useMyQuestions((s) => s.merge);
  const completeExperiment = useProgress((s) => s.completeExperiment);
  const [sel, setSel] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const [msg, setMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [shared, setShared] = useState<SharePayload | null>(null);
  const [badShare, setBadShare] = useState(false);

  useEffect(() => {
    let alive = true;
    let ticket = 0;
    const pick = () => {
      const share = shareFromHash(window.location.hash);
      if (share !== null || window.location.hash.startsWith("#share=")) {
        const mine = ++ticket;
        const done = (p: SharePayload | null) => {
          if (!alive || mine !== ticket) return;
          setShared(p);
          setBadShare(!p);
        };
        if (!share) done(null);
        else decodeShareAny(share, SHARE_MODULES).then(done, () => done(null));
        return;
      }
      const h = window.location.hash.slice(1);
      if (h) setSel(h);
    };
    pick();
    window.addEventListener("hashchange", pick);
    return () => {
      alive = false;
      window.removeEventListener("hashchange", pick);
    };
  }, []);
  const cur = entries.find((e) => e.id === sel) ?? entries[0] ?? null;
  useEffect(() => setConfirmDel(false), [cur?.id]);

  const reopen = (e: NotebookEntry) => {
    const mod = moduleById(e.module);
    if (!mod) return;
    stashReopen(e.module, e.configuration);
    completeExperiment(`${e.module}:reopened`);
    router.push(mod.href);
  };
  const importJSON = async (f: File) => {
    try {
      const data = JSON.parse(await f.text());
      const list: unknown[] = Array.isArray(data) ? data : Array.isArray(data?.entries) ? data.entries : [];
      const valid = list.filter(isEntry);
      const qs: Question[] = Array.isArray(data?.questions) ? data.questions.filter(isLearnerQuestion) : [];
      if (!valid.length && !qs.length) throw new Error("none");
      const known = new Set(entries.map((e) => e.id));
      const merged = [...valid.filter((e) => !known.has(e.id)), ...entries];
      replaceAll(merged);
      const newQ = mergeQuestions(qs);
      setMsg(t(`Imported ${valid.length} entr${valid.length === 1 ? "y" : "ies"} (${valid.filter((e) => known.has(e.id)).length} already present were kept as they were) and ${newQ} new question${newQ === 1 ? "" : "s"}.`, `已导入 ${valid.length} 条（其中 ${valid.filter((e) => known.has(e.id)).length} 条已存在，保持不变）以及 ${newQ} 道新题目。`));
    } catch {
      setMsg(t("That file does not contain notebook entries or questions.", "该文件不包含笔记条目或题目。"));
    }
  };

  return (
    <article>
      <ModuleHeader kicker={t("IV · Research · Experiment Notebook", "IV · 研究 · 实验笔记本")} title={t("Experiment Notebook", "实验笔记本 (Notebook)")} subtitle={t("A local-first research notebook. Save configurations from any laboratory, write down what you expected and what happened, and reopen the exact experiment later.", "本地优先的研究笔记本。从任何实验室保存配置，记下你的预期与实际结果，日后可重新打开完全相同的实验。")} />
      {shared && (
        <SharedPanel
          payload={shared}
          onDone={(id) => {
            setShared(null);
            history.replaceState(null, "", id ? `#${id}` : window.location.pathname);
            if (id) {
              setSel(id);
              setMsg(t("Added a copy of the shared experiment to your notebook.", "已把分享的实验副本加入你的笔记本。"));
            }
          }}
        />
      )}
      {badShare && <p className="mb-4 border border-warn p-2 font-mono text-xs text-warn">{t("This share link is damaged or incomplete, so nothing was loaded.", "这个分享链接已损坏或不完整，因此没有加载任何内容。")}</p>}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button className={buttonClass} onClick={() => setSel(add({ name: t("Untitled experiment", "未命名实验"), module: "notebook" }))}>
          + {t("New entry", "新建条目")}
        </button>
        <button className={buttonClass} onClick={() => downloadJSON("reasoning-lab-notebook.json", { version: 2, entries, questions: myQuestions })} disabled={!entries.length && !myQuestions.length}>
          ⤓ JSON
        </button>
        <button className={buttonClass} onClick={() => download("reasoning-lab-notebook.md", toMarkdown(entries, myQuestions), "text/markdown")} disabled={!entries.length && !myQuestions.length}>
          ⤓ Markdown
        </button>
        <button className={buttonClass} onClick={() => fileRef.current?.click()}>
          ⤒ {t("Import JSON", "导入 JSON")}
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && importJSON(e.target.files[0])} />
        {msg && <span className="font-mono text-xs text-muted">{msg}</span>}
      </div>

      {!entries.length ? (
        <div className="border border-line p-6 text-sm text-muted">
          <p>{t("No experiments yet. Every laboratory has a “Save experiment” button that stores its configuration and results here.", "还没有实验。每个实验室都有“保存实验”按钮，会把配置与结果保存到这里。")}</p>
          <p className="mt-2">
            {t("A good first entry: ", "一个不错的开始：")}
            <Link href="/search" className="text-accent underline">
              {t("compare A* and greedy search on the Misleading Heuristic preset", "在“误导性启发式”预设上比较 A* 与贪心搜索")}
            </Link>
            .
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
          <ul className="max-h-[70vh] list-none space-y-1 overflow-auto pl-0">
            {entries.map((e) => (
              <li key={e.id}>
                <button onClick={() => (setSel(e.id), history.replaceState(null, "", `#${e.id}`))} className={`w-full text-left ${cur?.id === e.id ? btnActive : buttonClass} block`}>
                  <div className="truncate">{e.name}</div>
                  <div className="text-[10px] text-muted">
                    {moduleById(e.module) ? tb(moduleById(e.module)!.title) : e.module} · <time suppressHydrationWarning>{new Date(e.createdAt).toLocaleDateString(lang === "zh" ? "zh-CN" : "en-CA")}</time>
                  </div>
                </button>
              </li>
            ))}
          </ul>
          {cur && (
            <div className="space-y-3">
              <input className="w-full border border-line bg-surface px-3 py-2 font-serif text-xl text-fg" value={cur.name} onChange={(e) => update(cur.id, { name: e.target.value })} aria-label={t("Experiment name", "实验名称")} />
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted">
                <span>{moduleById(cur.module) ? tb(moduleById(cur.module)!.title) : t("free-form entry", "自由条目")}</span>
                {moduleById(cur.module) && cur.configuration !== null && cur.module !== "notebook" && (
                  <button className={buttonClass} onClick={() => reopen(cur)}>
                    ↗ {t("Reopen this experiment in its laboratory", "在实验室中重新打开此实验")}
                  </button>
                )}
                <ShareLink key={cur.id} label={t("Share link", "分享链接")} payload={() => ({ v: 1, entry: toSharedEntry(cur) })} />
                {cur.resultRows?.length ? (
                  <button className={buttonClass} onClick={() => download(`${cur.name.replace(/[^\w-]+/g, "_")}.csv`, toCSV(cur.resultRows!), "text/csv")}>
                    ⤓ {t(`Results CSV (${cur.resultRows.length} rows)`, `结果 CSV（${cur.resultRows.length} 行）`)}
                  </button>
                ) : null}
                {!confirmDel ? (
                  <button className={buttonClass} onClick={() => setConfirmDel(true)}>
                    ✕ {t("Delete", "删除")}
                  </button>
                ) : (
                  <>
                    <span className="text-warn">{t("Delete this entry?", "删除此条目？")}</span>
                    <button
                      className={buttonClass}
                      onClick={() => {
                        remove(cur.id);
                        setSel(null);
                      }}
                    >
                      {t("Yes, delete", "确认删除")}
                    </button>
                    <button className={buttonClass} onClick={() => setConfirmDel(false)}>
                      {t("Cancel", "取消")}
                    </button>
                  </>
                )}
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {FIELDS.map((f) => (
                  <label key={f.key} className={`flex flex-col gap-1 ${f.key === "results" ? "md:col-span-2" : ""}`}>
                    <span className="font-mono text-[11px] uppercase tracking-wider text-muted">{lang === "zh" ? `${f.zh} (${f.en})` : f.en}</span>
                    <textarea className="min-h-20 border border-line bg-bg p-2 font-mono text-[12.5px] text-fg" placeholder={tb(f.hint)} value={cur[f.key]} onChange={(e) => update(cur.id, { [f.key]: e.target.value })} />
                  </label>
                ))}
              </div>
              <details className="border border-line">
                <summary className="cursor-pointer px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-muted">{t("Configuration (as saved)", "配置（保存时）")}</summary>
                <pre className="max-h-72 overflow-auto p-3 font-mono text-[11px] text-fg/90">{JSON.stringify(cur.configuration, null, 2)}</pre>
              </details>
            </div>
          )}
        </div>
      )}
      <QuestionEditor />
      <div className="mt-6">
        <Callout kind="derived" title={t("Doing science with simulations", "用模拟做科学")}>
          {t("A saved run is an observation, not a conclusion. Before you interpret a result, ask: would it survive a different random seed? Would it survive a different environment? Is the difference caused by the factor you changed, or by extra computation, information or luck?", "保存的一次运行是一个观察，而不是结论。在解释结果之前先问：换一个随机种子它还成立吗？换一个环境呢？差异是由你改变的因素造成的，还是由额外的计算、信息或运气造成的？")}
        </Callout>
        <p className="mt-2 text-xs text-muted">{t("Entries are stored only in this browser (LocalStorage). Export JSON regularly if they matter to you.", "条目仅保存在此浏览器中（LocalStorage）。如果它们对你重要，请定期导出 JSON。")}</p>
      </div>
    </article>
  );
}
