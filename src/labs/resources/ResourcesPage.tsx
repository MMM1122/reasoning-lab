"use client";
import { ReadingDesk } from "@/components/learning/ReadingDesk";
import Link from "next/link";
import { useT } from "@/hooks/useT";
import alignment from "@/data/course-alignment.json";
import { moduleById } from "@/data/modules";
import { Callout, ModuleHeader } from "@/components/learning/Section";

const REFS = [
  {
    title: "Artificial Intelligence: Foundations of Computational Agents, 3rd edition",
    who: "David L. Poole and Alan K. Mackworth (Cambridge University Press, 2023)",
    url: "https://artint.info/3e/html/ArtInt3e.html",
    en: "Free online textbook and the primary reference for this site. Chapters 1–6 (agents, search, constraints, propositions, planning), 9 (uncertainty), 12–14 (planning with uncertainty, reinforcement learning, multiagent systems).",
    zh: "免费在线教材，也是本站的主要参考。第 1–6 章（智能体、搜索、约束、命题、规划）、第 9 章（不确定性）、第 12–14 章（不确定性下的规划、强化学习、多智能体系统）。",
  },
  {
    title: "AISpace2",
    who: "Interactive Jupyter notebooks accompanying Poole & Mackworth",
    url: "https://aispace2.github.io/AISpace2/index.html",
    en: "Interactive visualizations of search, CSPs (arc consistency, backtracking, local search), planning and Bayesian networks.",
    zh: "搜索、CSP（弧一致性、回溯、局部搜索）、规划与贝叶斯网络的交互式可视化。",
  },
  {
    title: "CPSC 322 — Introduction to AI (September–December 2020)",
    who: "David Poole, UBC Computer Science",
    url: "https://www.cs.ubc.ca/~poole/cs322/2020/",
    en: "Historical course page. Topics: agents and representation, search, constraint satisfaction, planning, logic, reasoning under uncertainty, decision making under uncertainty.",
    zh: "历史课程页面。主题：智能体与表示、搜索、约束满足、规划、逻辑、不确定性推理、不确定性决策。",
  },
  {
    title: "UBC Vancouver Academic Calendar — AI_V courses",
    who: "The University of British Columbia",
    url: "https://vancouver.calendar.ubc.ca/course-descriptions/subject/aiv",
    en: "Official course description of AI_V 322 (equivalent to CPSC_V 322), including prerequisites.",
    zh: "AI_V 322（等同于 CPSC_V 322）的官方课程描述，包括先修要求。",
  },
];

const LABELS:Record<string,string>={
 "Official course description":"官方目录主题","Historical CPSC 322 coverage":"往年覆盖",
 "Recommended supplementary material":"课外拓展 · 补充材料","Research extension":"课外拓展 · 研究",
 "Pending instructor syllabus confirmation":"待当期大纲确认",
};
const CAT_COLOR: Record<string, string> = {
  "Official course description": "text-solution border-solution/50",
  "Historical CPSC 322 coverage": "text-accent border-accent/50",
  "Recommended supplementary material": "text-frontier border-frontier/50",
  "Research extension": "text-warn border-warn/50",
  "Pending instructor syllabus confirmation": "text-muted border-line",
};

export function ResourcesPage() {
  const { t, tb } = useT();
  return (
    <article>
      <ModuleHeader kicker={t("Practice · Resources", "练习 · 资源")} title={t("Resources & Course Alignment", "参考资料与课程对应")} subtitle={t("Where the content of this laboratory comes from, and how it relates to the official course.", "本实验室内容的来源，以及它与官方课程的关系。")} />
      <ReadingDesk />
      <h2 className="mb-2 font-serif text-2xl">{t("Primary references", "主要参考资料")}</h2>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {REFS.map((r) => (
          <a key={r.url} href={r.url} target="_blank" rel="noopener noreferrer" className="block border border-line bg-surface p-3 hover:border-accent">
            <div className="font-serif text-lg text-fg">{r.title} ↗</div>
            <div className="font-mono text-[11px] text-muted">{r.who}</div>
            <p className="mt-1 text-[13px]">{t(r.en, r.zh)}</p>
            <div className="mt-1 break-all font-mono text-[10.5px] text-accent-2">{r.url}</div>
          </a>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">{t("The third edition is this site’s reference. The 2020 course used the second edition.", "本站参考第三版教材，2020 年课程使用第二版。")}</p>

      <h2 className="mb-2 mt-8 font-serif text-2xl">{t("Official course description", "官方课程描述")}</h2>
      <blockquote className="border-l-2 border-accent bg-surface px-4 py-3 text-[14px]">
        <div className="font-mono text-[11px] text-muted">{alignment.officialDescription.course}</div>
        <p className="mt-1">{t("The calendar covers representation and reasoning through search, planning, logic, graphical probability models, preferences, Markov decision processes, reinforcement learning and multi-agent decisions.","目录以表示与推理为主线，列举搜索、问题求解与规划、逻辑、概率图模型、偏好模型、马尔可夫决策过程、强化学习和多智能体决策。")}</p>
        <a href={alignment.officialDescription.url} target="_blank" rel="noopener noreferrer" className="font-mono text-[11px] text-accent underline">
          {t("UBC Academic Calendar ↗", "UBC 学术日历 ↗")}
        </a>
      </blockquote>

      <h2 className="mb-2 mt-8 font-serif text-2xl">{t("Topic alignment", "主题对应")}</h2>
      <div className="overflow-x-auto">
        <table className="w-full border border-line text-[13px]">
          <thead>
            <tr className="text-left font-mono text-[11px] text-muted">
              <th className="px-2 py-1.5">{t("Topic", "主题")}</th>
              <th className="px-2">{t("Alignment", "对应类别")}</th>
              <th className="px-2">{t("Source", "来源")}</th>
              <th className="px-2">{t("Prerequisites", "先修")}</th>
              <th className="px-2">{t("Related", "相关")}</th>
            </tr>
          </thead>
          <tbody>
            {alignment.topics.map((tp) => {
              const m = moduleById(tp.module);
              return (
                <tr key={tp.topic} className="border-t border-line align-top">
                  <td className="px-2 py-1.5">
                    {m ? (
                      <Link href={m.href} className="text-accent underline">
                        {tp.topic}
                      </Link>
                    ) : (
                      tp.topic
                    )}
                  </td>
                  <td className="px-2 py-1.5">
                    <div className="flex flex-wrap gap-1">
                      {tp.alignment.map((a) => (
                        <span key={a} className={`border px-1 font-mono text-[10px] ${CAT_COLOR[a] ?? ""}`}>
                          {t(a,LABELS[a]??a)}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-2 py-1.5 text-[12px] text-fg/85">{tp.source}</td>
                  <td className="px-2 py-1.5 font-mono text-[11px]">{tp.prerequisites.map((p) => (moduleById(p) ? tb(moduleById(p)!.title) : p)).join(", ") || "—"}</td>
                  <td className="px-2 py-1.5 font-mono text-[11px]">{tp.relatedModules.map((p) => (moduleById(p) ? tb(moduleById(p)!.title) : p)).join(", ")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-4 space-y-3">
        <Callout kind="note" title={t("What “Official course description” means here", "此处“官方课程描述”的含义")}>
          {t("Only that the topic area is named in the calendar description. It does not confirm that any specific algorithm, notation or question style on this site is examination material for the upcoming AI 322 offering. Check your instructor's syllabus.", "仅表示该主题领域在日历描述中被提及。它并不确认本站的任何具体算法、记号或题型是即将开设的 AI 322 的考试内容。请以任课教师的教学大纲为准。")}
        </Callout>
        <Callout kind="derived" title={t("How content on this site is labelled", "本站内容的标注方式")}>
          {t("Callouts distinguish (A) established textbook knowledge, (B) explanations derived from it, (C) educational examples, and (D) speculative research extensions. The Meta-Reasoning Lab is optional. Publication status is shown separately for each paper.", "提示框区分：(A) 既有教材知识，(B) 由其推导的解释，(C) 教学示例，(D) 推测性的研究扩展。元推理实验室属于课外拓展，文献的发表状态单独标注。")}
        </Callout>
      </div>
      <p className="mt-4 font-mono text-[11px] text-muted">
        {t("Machine-readable version:", "机器可读版本：")} src/data/course-alignment.json
      </p>
    </article>
  );
}
