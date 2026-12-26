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
import { decodeShareAny, MAX_SHARE_ITEMS, shareFromHash, toSharedEntry, type ShareData } from "@/lib/persistence/share";
import { ShareLink } from "@/components/learning/ShareLink";
import { SharedPanel } from "./SharedPanel";
import { PreregPanel } from "./PreregPanel";
import { planAchieved } from "@/lib/statistics/achieved";
import { ReportTour } from "./ReportTour";
import { emptyPrereg, familyReport, sequenceHolm, sequenceMarkdown, sequenceReport, type AlphaBudget, type SequenceProblem, planPower, planSensitivity, preregStatus, sensitivityShort, sizedFor, registeredReport, resultsOpen, validPrereg } from "@/lib/persistence/prereg";
import { round } from "@/lib/statistics/stats";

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
    if (e.prereg) {
      const st = preregStatus(e.prereg);
      const lock = e.prereg.lockedAt ? `locked ${new Date(e.prereg.lockedAt).toISOString()}, fingerprint ${e.prereg.fingerprint}` : "not locked";
      out.push(`### Pre-registration (${st}; ${lock})`, "", `- Hypothesis: ${e.prereg.hypothesis}`, `- Test: ${e.prereg.test}`, `- Sample size: ${e.prereg.sampleSize}`, `- Decision rule: ${e.prereg.decisionRule}`);
      const pl = e.prereg.plan;
      if (pl) {
        const pw = planPower(pl);
        const margin = pl.kind === "ratio" && pl.margin !== undefined ? `, ${pl.marginKind} margin ${Math.round(100 * pl.margin)}%` : "";
        const re = pl.kind === "ratio" && pl.reestimate ? `, SD re-estimated after ${Math.ceil(pl.n / 2)}` : "";
        const sens = planSensitivity(pl);
        const ach = planAchieved(pl);
        const achText = ach ? `, achieved power ${Math.round(100 * (pl.kind === "ratio" && pl.reestimate ? ach.adjusted : ach.fixed))}% from fresh ${ach.pilotN}-instance pilots (${ach.studies ? "simulated" : "exact"})` : "";
        const sized = sizedFor(pl) !== 0.8 ? `, sized for ${Math.round(100 * sizedFor(pl))}% power` : "";
        out.push(`- Structured plan: ${pl.kind} test, n = ${pl.n}, alpha = ${pl.alpha}${margin}${re}${sized}${pw === null ? "" : `, planned power ${Math.round(100 * pw)}%`}${achText}${sens ? `, 80% power for effects ${sensitivityShort(sens)}` : ""}`);
      }
      const rr = registeredReport(e.prereg);
      if (rr) out.push(`- Registered report: ${rr.verdict}${rr.p !== undefined ? ` (p = ${rr.p.toFixed(4)})` : ""}; sample reached: ${rr.sizeReached ?? "not checked"}${rr.reestimatedN != null ? ` (re-estimated size ${rr.reestimatedN})` : ""}; test as planned: ${rr.testAsPlanned ?? "not checked"}${rr.withinMargin !== undefined ? `; within margin: ${rr.withinMargin}` : ""}${rr.powerUsed != null ? `; power at the size used: ${Math.round(100 * rr.powerUsed)}%` : ""}${rr.sensitivity ? `; detects (80% power) ${sensitivityShort(rr.sensitivity)}` : ""}`);
      out.push("");
    }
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
  const [shared, setShared] = useState<ShareData | null>(null);
  const [picking, setPicking] = useState(false);
  const [badShare, setBadShare] = useState(false);
  const [onlyReports, setOnlyReports] = useState(false);
  const reportEntries = entries.filter((e) => e.prereg);
  const listed = onlyReports ? reportEntries : entries;

  useEffect(() => {
    let alive = true;
    let ticket = 0;
    const pick = () => {
      const share = shareFromHash(window.location.hash);
      if (share !== null || window.location.hash.startsWith("#share=")) {
        const mine = ++ticket;
        const done = (p: ShareData | null) => {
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
      // a malformed pre-registration in an imported file is dropped rather than trusted
      const valid = list.filter(isEntry).map((e) => (e.prereg === undefined ? e : { ...e, prereg: validPrereg(e.prereg) ?? undefined }));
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
          data={shared}
          onAdded={() => setMsg(t("Added a copy of the shared experiment to your notebook.", "已把分享的实验副本加入你的笔记本。"))}
          onDone={(ids) => {
            setShared(null);
            const id = ids[0];
            history.replaceState(null, "", id ? `#${id}` : window.location.pathname);
            if (id) {
              setSel(id);
              setMsg(ids.length === 1 ? t("Added a copy of the shared experiment to your notebook.", "已把分享的实验副本加入你的笔记本。") : t(`Added copies of ${ids.length} shared experiments to your notebook.`, `已把 ${ids.length} 个分享实验的副本加入你的笔记本。`));
            }
          }}
        />
      )}
      {badShare && <p className="mb-4 border border-warn p-2 font-mono text-xs text-warn">{t("This share link is damaged or incomplete, so nothing was loaded.", "这个分享链接已损坏或不完整，因此没有加载任何内容。")}</p>}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button className={buttonClass} onClick={() => setSel(add({ name: t("Untitled experiment", "未命名实验"), module: "notebook" }))}>
          + {t("New entry", "新建条目")}
        </button>
        <button className={buttonClass} onClick={() => setSel(add({ name: t("Pre-registered experiment", "预注册实验"), module: "notebook", prereg: emptyPrereg() }))}>
          + {t("New pre-registered entry", "新建预注册条目")}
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
        <button className={picking ? btnActive : buttonClass} onClick={() => setPicking((v) => !v)} disabled={entries.length < 2} aria-pressed={picking}>
          ⧉ {t("Share several…", "分享多个…")}
        </button>
        {msg && <span className="font-mono text-xs text-muted">{msg}</span>}
      </div>
      <ReportTour
        entries={entries}
        onStart={() => setSel(add({ name: t("Registered report: powered CDCL pick", "注册报告：功效检验的 CDCL 选择"), module: "notebook", prereg: emptyPrereg() }))}
        onOpen={(id) => (setSel(id), history.replaceState(null, "", `#${id}`))}
      />
      {picking && <SharePicker entries={entries} questions={myQuestions} onClose={() => setPicking(false)} />}
      {reportEntries.length > 0 && (
        <ReportsPanel
          entries={entries}
          only={onlyReports}
          onToggle={() => setOnlyReports((v) => !v)}
          onOpen={(id) => (setSel(id), history.replaceState(null, "", `#${id}`))}
          onExport={() => download("reasoning-lab-registered-reports.md", toMarkdown(reportEntries, []), "text/markdown")}
        />
      )}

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
            {listed.map((e) => (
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
              {cur.prereg ? (
                <PreregPanel prereg={cur.prereg} results={cur.results} onChange={(p) => update(cur.id, { prereg: p })} onResults={(text) => update(cur.id, { results: cur.results ? `${cur.results}\n${text}` : text })} />
              ) : (
                <button className={buttonClass} onClick={() => update(cur.id, { prereg: emptyPrereg() })}>
                  + {t("Add a pre-registration", "添加预注册")}
                </button>
              )}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {FIELDS.map((f) => (
                  <label key={f.key} className={`flex flex-col gap-1 ${f.key === "results" ? "md:col-span-2" : ""}`}>
                    <span className="font-mono text-[11px] uppercase tracking-wider text-muted">{lang === "zh" ? `${f.zh} (${f.en})` : f.en}</span>
                    <textarea
                      className="min-h-20 border border-line bg-bg p-2 font-mono text-[12.5px] text-fg disabled:opacity-60"
                      placeholder={f.key === "results" && !resultsOpen(cur.prereg) && !cur.results ? t("Lock the pre-registration above before adding results.", "添加结果之前，先锁定上面的预注册。") : tb(f.hint)}
                      value={cur[f.key]}
                      disabled={f.key === "results" && !resultsOpen(cur.prereg) && !cur.results}
                      onChange={(e) => update(cur.id, { [f.key]: e.target.value })}
                    />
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

/** Pick several notebook entries (and the learner questions linked to them) to share in one link. */
function SharePicker({ entries, questions, onClose }: { entries: NotebookEntry[]; questions: Question[]; onClose: () => void }) {
  const { t, tb } = useT();
  const [chosen, setChosen] = useState<string[]>([]);
  const [withQuestions, setWithQuestions] = useState(true);
  const linked = (id: string) => questions.filter((q) => q.experimentId === id);
  const picked = entries.filter((e) => chosen.includes(e.id));
  const qCount = withQuestions ? picked.reduce((a, e) => a + linked(e.id).length, 0) : 0;
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length < MAX_SHARE_ITEMS ? [...c, id] : c));
  return (
    <section className="mb-4 border border-line p-3" data-share-picker aria-label={t("Share several experiments", "分享多个实验")}>
      <div className="mb-2 flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted">
        <span>{t(`Choose up to ${MAX_SHARE_ITEMS} experiments for one link.`, `为一个链接选择至多 ${MAX_SHARE_ITEMS} 个实验。`)}</span>
        <button className={buttonClass} onClick={() => setChosen(entries.slice(0, MAX_SHARE_ITEMS).map((e) => e.id))}>
          {t("Select all", "全选")}
        </button>
        <button className={buttonClass} onClick={() => setChosen([])}>
          {t("Clear", "清除")}
        </button>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={withQuestions} onChange={(e) => setWithQuestions(e.target.checked)} />
          {t("include the questions linked to them", "包含与之关联的题目")}
        </label>
        <button className={buttonClass} onClick={onClose}>
          {t("Close", "关闭")}
        </button>
      </div>
      <ul className="max-h-48 list-none space-y-0.5 overflow-auto pl-0 text-[13px]" tabIndex={0} aria-label={t("Experiments to share", "要分享的实验")}>
        {entries.map((e) => (
          <li key={e.id}>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={chosen.includes(e.id)} onChange={() => toggle(e.id)} aria-label={e.name} />
              <span className="truncate">{e.name}</span>
              <span className="font-mono text-[10px] text-muted">
                {moduleById(e.module) ? tb(moduleById(e.module)!.title) : e.module}
                {linked(e.id).length ? t(` · ${linked(e.id).length} question${linked(e.id).length > 1 ? "s" : ""}`, ` · ${linked(e.id).length} 道题`) : ""}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] text-muted">{t(`${picked.length} selected, ${qCount} linked question${qCount === 1 ? "" : "s"}`, `已选 ${picked.length} 个，关联题目 ${qCount} 道`)}</span>
        {picked.length > 0 && (
          <ShareLink
            key={`${chosen.join(",")}|${withQuestions}`}
            label={t(`Share ${picked.length} in one link`, `用一个链接分享 ${picked.length} 个`)}
            payload={() => ({ v: 2, items: picked.map((e) => ({ entry: toSharedEntry(e), questions: withQuestions ? linked(e.id) : [] })) })}
          />
        )}
      </div>
    </section>
  );
}

/** All pre-registered entries with status and verdict, Holm's correction across the locked ones, a list filter and an export. */
function ReportsPanel({ entries, only, onToggle, onOpen, onExport }: { entries: NotebookEntry[]; only: boolean; onToggle: () => void; onOpen: (id: string) => void; onExport: () => void }) {
  const { t, lang } = useT();
  const rows = familyReport(entries);
  const family = rows.filter((r) => r.holm !== null);
  const statusName: Record<string, string> = { draft: t("draft", "草稿"), locked: t("locked", "已锁定"), late: t("late", "事后"), altered: t("altered", "被改动") };
  const verdictName: Record<string, string> = { support: t("support", "支持"), against: t("against", "相反"), "no-effect": t("no effect", "无效果"), "non-inferior": t("non-inferior", "非劣效"), inconclusive: t("inconclusive", "不确定") };
  const pw = (x: number | null) => (x === null ? "—" : `${Math.round(100 * x)}%`);
  return (
    <section className="mb-4 border border-line p-3" data-reports-panel={`${rows.length}|${family.length}|${rows.filter((r) => r.survives).length}`}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-accent-2">{t("Registered reports", "注册报告")}</span>
        <button className={only ? btnActive : buttonClass} onClick={onToggle} aria-pressed={only}>
          {t(`Show only these (${rows.length})`, `只显示这些（${rows.length}）`)}
        </button>
        <button className={buttonClass} onClick={onExport}>
          ⤓ {t("Markdown (registered reports only)", "Markdown（仅注册报告）")}
        </button>
      </div>
      <div className="max-w-full overflow-x-auto">
        <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Registered reports", "注册报告")}>
          <thead>
            <tr className="border-b border-line text-left text-muted">
              <th className="px-2 py-1 font-normal">{t("entry", "条目")}</th>
              <th className="px-2 py-1 font-normal">{t("status", "状态")}</th>
              <th className="px-2 py-1 font-normal">{t("verdict", "结论")}</th>
              <th className="px-2 py-1 font-normal">{t("planned power", "计划功效 (planned power)")}</th>
              <th className="px-2 py-1 font-normal">{t("detects", "可检测 (detects)")}</th>
              <th className="px-2 py-1 font-normal">p</th>
              <th className="px-2 py-1 font-normal">{t("Holm p", "Holm p")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line/40" data-report-row={r.name} data-holm={r.holm === null ? "" : round(r.holm, 4)} data-survives={String(r.survives)}>
                <td className="px-2 py-0.5">
                  <button className="text-left text-accent underline" onClick={() => onOpen(r.id)}>
                    {r.name}
                  </button>
                </td>
                <td className={`px-2 py-0.5 ${r.status === "locked" ? "text-solution" : r.status === "draft" ? "text-muted" : "text-warn"}`}>{statusName[r.status]}</td>
                <td className="px-2 py-0.5">{r.verdict ? verdictName[r.verdict] : "—"}</td>
                <td className={`px-2 py-0.5 ${r.powerUsed !== null && r.plannedPower !== null && r.powerUsed < r.plannedPower - 0.005 ? "text-warn" : ""}`} data-report-planned-power={r.plannedPower === null ? "" : Math.round(100 * r.plannedPower)}>
                  {pw(r.plannedPower)}
                  {r.powerUsed !== null && r.plannedPower !== null && Math.abs(r.powerUsed - r.plannedPower) >= 0.005 ? ` → ${pw(r.powerUsed)}` : ""}
                  {r.sizedFor !== null && r.sizedFor !== 0.8 && (
                    <span className="text-muted" data-report-sized-for={Math.round(100 * r.sizedFor)}>
                      {t(` (sized for ${Math.round(100 * r.sizedFor)}%)`, `（按 ${Math.round(100 * r.sizedFor)}% 确定规模）`)}
                    </span>
                  )}
                </td>
                <td className="px-2 py-0.5" data-report-detects={r.sensitivity ? sensitivityShort(r.sensitivity) : ""}>{r.sensitivity ? sensitivityShort(r.sensitivity) : "—"}</td>
                <td className="px-2 py-0.5">{r.p === null ? "—" : round(r.p, 4)}</td>
                <td className={`px-2 py-0.5 ${r.survives ? "text-solution" : ""}`}>{r.holm === null ? "—" : round(r.holm, 4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-1 text-xs text-muted">
        {t(
          `Holm's correction runs over the ${family.length} report${family.length === 1 ? "" : "s"} that were locked before their results and have a sign-test p-value; ${rows.filter((r) => r.survives).length} still support their hypothesis after it. Late, altered and unlocked plans are listed but left out of the family, and interval reports are judged by their interval alone. Planned power is the plan's chance of finding the effect it was sized for (an arrow gives the power at the size actually used); an inconclusive result from a plan with low power says little. "Detects" is the smallest effect the test had 80% power for at the size used: a ratio at or below it for a saving or non-inferiority, a range for equivalence, a win share for sign and sequential tests. Each new test you register raises the bar for all of them.`,
          `Holm 校正作用于 ${family.length} 份在结果之前锁定且有符号检验 p 值的报告；校正后仍有 ${rows.filter((r) => r.survives).length} 份支持其假设。事后的、被改动的和未锁定的计划会列出，但不计入这一族；区间报告只按其区间判断。计划功效是计划找到其设定效果的概率（箭头给出按实际样本量的功效）；功效低的计划得出“不确定”，说明不了什么。“可检测 (detects)”是检验在实际样本量下有 80% 功效的最小效果：节省或非劣效时是不高于它的比率，等效时是一个范围，符号检验和序贯检验时是胜率。你每注册一个新检验，都会抬高所有检验的门槛。`,
        )}
      </p>
      {(() => {
        const locked = entries.filter((e) => e.prereg && preregStatus(e.prereg) === "locked");
        if (locked.length < 2) return null;
        const chance = 1 - locked.reduce((q, e) => q * (1 - (e.prereg!.plan?.alpha ?? 0.05)), 1);
        return (
          <p className="mt-1 text-xs text-muted" data-reports-anyfalse={`${locked.length}|${round(100 * chance, 1)}`}>
            {t(
              `The tries add up: if none of the ${locked.length} locked hypotheses were true, the chance that at least one would still pass at its own α is up to ${round(100 * chance, 1)}% (1 − ∏(1 − α)). To keep it at 5% overall, decide how many tries there will be before the first, and give each a share of the 5%.`,
              `尝试会累加：如果 ${locked.length} 个已锁定的假设都不成立，至少一个仍按其自身 α 通过的概率最高可达 ${round(100 * chance, 1)}%（1 − ∏(1 − α)）。要让总体保持在 5%，应在第一次之前决定尝试的次数，并给每次分配 5% 的一份。`,
            )}
          </p>
        );
      })()}
      {(() => {
        const items = entries
          .filter((e) => e.prereg?.plan && e.prereg.plan.kind !== "ratio" && preregStatus(e.prereg) === "locked")
          .map((e) => {
            const rep = registeredReport(e.prereg!);
            return { id: e.id, budget: (e.prereg!.plan as { budget?: AlphaBudget }).budget, alpha: e.prereg!.plan!.alpha, p: rep?.p ?? null, title: e.name, hypothesis: e.prereg!.hypothesis, n: e.prereg!.plan!.n, verdict: rep?.verdict ?? null };
          });
        const exportSeq = (q: (typeof seqs)[number]) => {
          const tries = items.filter((x) => x.budget?.name === q.name).map((x) => ({ index: x.budget!.index, title: x.title, hypothesis: x.hypothesis, alpha: x.alpha, n: x.n, p: x.p, verdict: x.verdict }));
          // the report follows the page's language; the file name says which
          download(`sequence-${q.name.replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "") || "unnamed"}${lang === "zh" ? ".zh" : ""}.md`, sequenceMarkdown(q, tries, undefined, t), "text/markdown");
        };
        // weighted Holm within each sequence, over the tries that have a p-value (not when a try number is used twice)
        const holmOf = (q: { name: string; tries: number; rule: AlphaBudget["rule"]; problems: SequenceProblem[] }) => {
          if (q.problems.includes("repeat") || q.problems.includes("tries") || q.problems.includes("rule")) return null;
          const ps = new Map<number, number>();
          for (const x of items) if (x.budget?.name === q.name && x.p !== null) ps.set(x.budget.index, x.p);
          return ps.size ? { ps, adj: sequenceHolm(q.tries, q.rule, ps) } : null;
        };
        const seqs = sequenceReport(items);
        if (!seqs.length) return null;
        const pname: Record<SequenceProblem, string> = { tries: t("tries differ", "尝试次数不一致"), rule: t("rules differ", "规则不一致"), repeat: t("a try number used twice", "尝试编号重复"), over: t("more than 5% spent", "花掉超过 5%") };
        return (
          <ul className="mt-1 space-y-0.5 text-xs" data-reports-sequences={seqs.length}>
            {seqs.map((q) => (
              <li key={q.name} className={q.problems.length ? "text-warn" : "text-muted"} data-reports-sequence={q.name} data-spent={round(100 * q.spent, 3)} data-problems={q.problems.join(",")}>
                {t(
                  `Sequence "${q.name}" (${q.tries} tries, ${q.rule === "even" ? "even shares" : "front-loaded"}): locked tries ${q.indexes.join(", ")} spent ${round(100 * q.spent, 3)}% of 5%, ${round(100 * q.left, 3)}% left.`,
                  `序列“${q.name}”（${q.tries} 次尝试，${q.rule === "even" ? "平均分配" : "前重"}）：已锁定的尝试 ${q.indexes.join("、")} 花掉 5% 中的 ${round(100 * q.spent, 3)}%，剩 ${round(100 * q.left, 3)}%。`,
                )}
                {q.problems.length > 0 && t(` Check: ${q.problems.map((x) => pname[x]).join("; ")}.`, ` 请检查：${q.problems.map((x) => pname[x]).join("；")}。`)}{" "}
                <button className="font-mono text-[11px] text-accent underline-offset-2 hover:underline" data-reports-sequence-md={q.name} data-lang={lang} onClick={() => exportSeq(q)} aria-label={t(`Download sequence ${q.name} as Markdown`, `把序列 ${q.name} 下载为 Markdown`)}>
                  ⤓ {t("sequence report (Markdown)", "序列报告 (Markdown)")}
                </button>
                <span className="block" data-reports-sequence-tries={q.name}>
                  {t("Tries: ", "各次尝试：")}
                  {items
                    .filter((x) => x.budget?.name === q.name)
                    .sort((a, b) => a.budget!.index - b.budget!.index || a.title.localeCompare(b.title))
                    .map((x, k) => (
                      <span key={x.id}>
                        {k > 0 && t("; ", "；")}
                        <button className="text-accent underline-offset-2 hover:underline" data-reports-sequence-try={x.budget!.index} onClick={() => onOpen(x.id)} aria-label={t(`Open try ${x.budget!.index}: ${x.title}`, `打开第 ${x.budget!.index} 次尝试：${x.title}`)}>
                          {t(`try ${x.budget!.index}`, `第 ${x.budget!.index} 次`)} · {x.title}
                        </button>
                      </span>
                    ))}
                </span>
                {(() => {
                  const h = holmOf(q);
                  if (!h) return null;
                  const list = [...h.adj.entries()].sort((a, b) => a[0] - b[0]);
                  return (
                    <span className="block font-mono text-[11px]" data-reports-sequence-holm={list.map(([i, v]) => `${i}:${round(v, 4)}`).join("|")}>
                      {t(
                        `Within the sequence (weighted Holm, each try weighted by its planned share, tries not yet run counted as p = 1): ${list.map(([i, v]) => `try ${i} p = ${round(h.ps.get(i)!, 4)} → ${round(v, 4)}${v < 0.05 ? " (passes)" : ""}`).join("; ")}.`,
                        `序列内（加权 Holm 校正 (weighted Holm)，每次尝试按计划份额加权，尚未运行的尝试按 p = 1 计）：${list.map(([i, v]) => `第 ${i} 次 p = ${round(h.ps.get(i)!, 4)} → ${round(v, 4)}${v < 0.05 ? "（通过）" : ""}`).join("；")}。`,
                      )}
                    </span>
                  );
                })()}
              </li>
            ))}
          </ul>
        );
      })()}
    </section>
  );
}

