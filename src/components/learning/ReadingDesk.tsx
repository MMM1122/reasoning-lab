"use client";
import { useState } from "react";
import Link from "next/link";
import { useT } from "@/hooks/useT";
import { moduleById } from "@/data/modules";
import alignment from "@/data/course-alignment.json";
import {
  chapterURL,
  guide,
  readings,
  topics,
  historyUrl,
  timetable,
  checked,
  type Topic,
  type Reading,
  type Pair,
} from "@/data/readings";
import { download } from "@/lib/persistence/download";

const caption = "text-xs font-mono tracking-wide text-muted";
const jump = "text-sm underline decoration-accent-2 underline-offset-4 hover:text-accent";
const control = "min-h-10 rounded border border-line bg-surface px-3 py-2 text-sm text-fg";
export const scope = (id: Topic) => alignment.topics.find((row) => row.module === id)!.alignment[0];
const scopeLabels: Record<string, Pair> = {
  "Official course description": ["Calendar topic", "官方目录主题"],
  "Historical CPSC 322 coverage": ["CPSC 322 · 2020", "往年覆盖 · 2020"],
  "Research extension": ["Optional research", "课外拓展"],
};
const zhArea: Record<Topic, string> = {
  agents: "智能体与知识表示",
  logic: "逻辑",
  constraints: "约束满足",
  search: "搜索",
  planning: "问题求解与规划",
  bayesian: "概率图模型",
  decision: "偏好模型",
  mdp: "马尔可夫决策过程",
  reinforcement: "强化学习",
  "multi-agent": "多智能体决策",
  "meta-reasoning": "元推理与策略切换",
};

function Area({ topic }: { topic: Topic }) {
  const { t } = useT();
  const s = scope(topic);
  const official = s === "Official course description",
    historical = s === "Historical CPSC 322 coverage";
  const url = official ? alignment.officialDescription.url : historical ? historyUrl : null;
  const area = alignment.topics.find((row) => row.module === topic)!.topic;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      {url ? (
        <a
          className={official ? "text-accent underline underline-offset-4" : "text-frontier underline underline-offset-4"}
          href={url}
          target="_blank"
          rel="noreferrer"
        >
          {t(...scopeLabels[s])} ↗
        </a>
      ) : (
        <span className="text-warn">{t(...scopeLabels[s])}</span>
      )}
      <span>{t(area, zhArea[topic])}</span>
    </span>
  );
}

function Chapter({ topic }: { topic: Topic }) {
  const { t } = useT();
  return (
    <a className={jump} href={chapterURL(topic)} target="_blank" rel="noreferrer">
      {t("Textbook", "参考教材")} §{guide[topic].chapter.replace(".S", ".")} ↗
    </a>
  );
}

export function ScopeNote({ topic }: { topic: Topic }) {
  const { t } = useT();
  return (
    <aside
      className="my-4 border-l-2 border-accent-2 bg-surface px-4 py-3 text-sm"
      aria-label={t("Scope and references", "范围与参考资料")}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Area topic={topic} />
        <div className="flex flex-wrap gap-4">
          <Chapter topic={topic} />
          <a className={jump} href="#research">
            {t("Optional papers", "课外论文")} ↓
          </a>
          <Link className={jump} href="/resources#reading">
            {t("Reading guide", "文献导读")}
          </Link>
        </div>
      </div>
      <div className="mt-2">{t(...guide[topic].start)}</div>
      <div className="mt-1 text-xs leading-relaxed text-muted">
        <span className="text-warn">{t("Beyond the course · ", "课外拓展 · ")}</span>
        {t(...guide[topic].extra)}
        {t(
          ". Specific algorithms and assessment coverage await the section syllabus.",
          "。具体算法与考核范围以当期教学大纲为准。",
        )}
      </div>
    </aside>
  );
}

const citation = (r: Reading) => [r.authors, r.venue, r.year].filter(Boolean).join(" · ");
function Paper({ r, expanded = false }: { r: Reading; expanded?: boolean }) {
  const { t } = useT();
  return (
    <details key={r.id} open={expanded || undefined} className="group border-t border-line py-3" data-reading={r.id}>
      <summary className="cursor-pointer text-base leading-snug marker:text-accent">
        <span className="font-medium text-fg">{r.title}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 pl-4 text-xs text-muted">
          <span className={r.status === "preprint" ? "text-warn" : "text-accent"}>
            {r.status === "preprint" ? t("Preprint", "预印本") : t("Peer reviewed", "同行评审")}
          </span>
          {citation(r)}
        </span>
      </summary>
      <div className="mt-3 space-y-2 rounded bg-surface-2/60 p-4 text-sm leading-relaxed">
        <div>
          <span className="mr-2 font-medium text-accent">{t("Study", "论文研究")}</span>
          {t(...r.result)}
        </div>
        <div>
          <span className="mr-2 font-medium text-warn">{t("Limit", "适用边界")}</span>
          {t(...r.boundary)}
        </div>
        <div>
          <span className="mr-2 font-medium text-frontier">{t("Try it", "本站思考题")}</span>
          {t(...r.prompt)}
        </div>
        <div className="pt-1">
          <a className={jump} href={r.url} target="_blank" rel="noreferrer">
            {t("Open source", "查看原文")} ↗
          </a>
        </div>
      </div>
    </details>
  );
}

export function TopicPapers({ topic }: { topic: Topic }) {
  const { t } = useT();
  return (
    <div className="mb-5">
      <div className="mb-3 text-sm text-muted">
        {t(
          "These papers are optional. The exercises are original prompts for this lab.",
          "以下论文均属课外拓展，思考题由本站设计。",
        )}
      </div>
      {readings
        .filter((r) => r.topic === topic)
        .map((r, i) => (
          <Paper key={r.id} r={r} expanded={i === 0} />
        ))}
    </div>
  );
}

type Filter = "all" | "official" | "past" | "published" | "recent" | "preprint";
const filters: Record<Filter, Pair> = {
  all: ["All", "全部"],
  official: ["Calendar topics only", "仅官方目录主题"],
  past: ["Historical topics", "往年主题"],
  published: ["Peer reviewed", "同行评审"],
  recent: ["2026 publications", "2026 已发表"],
  preprint: ["Preprints", "预印本"],
};
export function selectReadings(filter: Filter, topic: string, query: string) {
  const q = query.trim().toLowerCase();
  const results = topics.flatMap((id) => {
    if (topic !== "all" && id !== topic) return [];
    if (filter === "official" && scope(id) !== "Official course description") return [];
    if (filter === "past" && scope(id) !== "Historical CPSC 322 coverage") return [];
    const title = moduleById(id)!.title;
    const matchesTopic = [id, title.zh, title.en, zhArea[id], ...guide[id].start, ...guide[id].extra]
      .join(" ")
      .toLowerCase()
      .includes(q);
    const papers = readings.filter(
      (r) =>
        r.topic === id &&
        (filter === "preprint"
          ? r.status === "preprint"
          : filter === "published"
            ? r.status === "published"
            : filter === "recent"
              ? r.year === 2026 && r.status === "published"
              : true) &&
        (matchesTopic || [citation(r), r.title, ...r.result, ...r.boundary, ...r.prompt].join(" ").toLowerCase().includes(q)),
    );
    const basics = filter === "official" || filter === "past";
    if (basics ? !matchesTopic : !papers.length) return [];
    return [{ id, papers: basics ? [] : papers }];
  });
  return results;
}

export function ReadingDesk() {
  const { t, tb } = useT();
  const [filter, setFilter] = useState<Filter>("all");
  const [topic, setTopic] = useState("all");
  const [query, setQuery] = useState("");
  const groups = selectReadings(filter, topic, query);
  const count = groups.reduce((n, g) => n + g.papers.length, 0);
  function reset() {
    setQuery("");
    setTopic("all");
    setFilter("all");
  }
  function save() {
    const lines = [
      "# AI 322 · " + t("Reading guide", "文献导读"),
      checked,
      "",
      t(
        "Calendar topics do not confirm exam content. All papers are optional.",
        "课程目录未确认考试范围，研究论文均为课外拓展。",
      ),
      alignment.officialDescription.url,
      historyUrl,
      timetable,
    ];
    for (const { id, papers } of groups) {
      lines.push("", "## " + tb(moduleById(id)!.title), t(...scopeLabels[scope(id)]), t(...guide[id].start), chapterURL(id));
      for (const r of papers)
        lines.push(
          "",
          "### " + r.title,
          t("Optional · ", "课外拓展 · ") +
            (r.status === "published" ? t("Peer reviewed", "同行评审") : t("Preprint", "预印本")) +
            " · " +
            citation(r),
          r.url,
          "",
          t(...r.result),
          "",
          t("Limit · ", "边界 · ") + t(...r.boundary),
          "",
          t("Lab prompt · ", "本站思考题 · ") + t(...r.prompt),
        );
    }
    download("AI-322-readings.md", lines.join("\n\n"), "text/markdown;charset=utf-8");
  }
  return (
    <section className="my-6 scroll-mt-16" id="reading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-serif text-2xl">{t("From the textbook to current research", "从教材到当代研究")}</h2>
        <span className={caption}>
          {t("Reviewed", "资料核对")} · {checked}
        </span>
      </div>
      <p className="my-3 max-w-4xl text-sm leading-relaxed">
        {t(
          "The calendar names broad areas. The 2020 course offers historical context. The public timetable for 2026W section 201 lists no detailed syllabus link. All papers and advanced examples below are optional study choices.",
          "课程目录列出大方向，2020 年的课程页提供往年参考。2026W 第 201 班的公开课表尚未链接详细教学大纲。下列研究论文与进阶例子均按课外拓展处理。",
        )}
      </p>
      <div className="mb-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <a href={alignment.officialDescription.url} className={jump} target="_blank" rel="noreferrer">
          UBC Calendar ↗
        </a>
        <a href={timetable} className={jump} target="_blank" rel="noreferrer">
          2026W · 201 ↗
        </a>
        <a href={historyUrl} className={jump} target="_blank" rel="noreferrer">
          CPSC 322 · 2020 ↗
        </a>
      </div>
      <div className="border border-line bg-surface p-4">
        <div className="flex flex-wrap gap-2">
          {(Object.keys(filters) as Filter[]).map((k) => (
            <button
              key={k}
              className={filter === k ? control + " !border-accent bg-accent/10 text-accent" : control + " hover:border-accent"}
              aria-pressed={filter === k}
              onClick={() => setFilter(k)}
            >
              {t(...filters[k])}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <select
            className={control + " max-w-full"}
            aria-label={t("Module", "模块")}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          >
            <option value="all">{t("All modules", "全部模块")}</option>
            {topics.map((id) => (
              <option key={id} value={id}>
                {tb(moduleById(id)!.title)}
              </option>
            ))}
          </select>
          <input
            type="search"
            aria-label={t("Search readings", "搜索文献")}
            placeholder={t("Concept, author, paper or venue", "搜概念、作者、论文或会议")}
            className={control + " min-w-0 flex-auto"}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button className={control} onClick={reset}>
            {t("Clear", "清空筛选")}
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className={caption} aria-live="polite">
            {groups.length} {t("modules", "个模块")} · {count} {t("optional papers", "篇课外论文")}
          </span>
          <button className={jump + " disabled:opacity-40"} disabled={!groups.length} onClick={save}>
            {t("Export selection · Markdown", "导出当前清单 · Markdown")} ↓
          </button>
        </div>
      </div>
      {!groups.length && (
        <p className="py-6 text-muted">
          {t("No matches. Clear the filters or try a broader term.", "未找到匹配项。请清空筛选或换个关键词。")}
        </p>
      )}
      {groups.map(({ id, papers }) => (
        <article key={id} className="my-5 border border-line bg-surface/80 p-4 sm:p-5" data-topic={id}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-serif text-xl">{tb(moduleById(id)!.title)}</h3>
            <Area topic={id} />
          </div>
          <p className="my-2 text-sm leading-relaxed">{t(...guide[id].start)}</p>
          <div className="flex flex-wrap gap-4">
            <Chapter topic={id} />
            <Link className={jump} href={"/" + id + "#experiment"}>
              {t("Open laboratory", "进入实验室")} →
            </Link>
          </div>
          {papers.length > 0 && (
            <>
              <div className="mt-4 mb-2 text-sm text-muted">
                <span className="text-warn">{t("Optional · ", "课外拓展 · ")}</span>
                {t(...guide[id].extra)}
              </div>
              {papers.map((r) => (
                <Paper r={r} key={r.id} expanded={!!query.trim() || count === 1} />
              ))}
            </>
          )}
        </article>
      ))}
      <a className={jump} href="#reading">
        {t("Back to filters", "返回筛选")} ↑
      </a>
    </section>
  );
}
