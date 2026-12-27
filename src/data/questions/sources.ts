import type { QuestionRecord } from "@/store/progress";

/**
 * Research-methods questions whose numbers come from the selection study: the anchor of the walkthrough-page section
 * they quote, so the explanation can link to it.
 */
export const METHOD_SOURCES: Record<string, string> = {
  "meta-reasoning-18": "decision-4",
  "meta-reasoning-19": "decision-5",
  "meta-reasoning-20": "decision-6",
  "meta-reasoning-21": "aware",
  "meta-reasoning-22": "decision-7",
  "meta-reasoning-23": "decision-8",
  "meta-reasoning-24": "sizes",
  "meta-reasoning-25": "next",
  "meta-reasoning-26": "decision-10",
  "meta-reasoning-27": "decision-10",
  "meta-reasoning-28": "bottom",
  "meta-reasoning-29": "fitted",
  "meta-reasoning-30": "growth",
  "meta-reasoning-31": "runs",
  "meta-reasoning-32": "windows",
  "meta-reasoning-33": "windows",
  "meta-reasoning-34": "hetero",
  "meta-reasoning-35": "agree-power",
  "meta-reasoning-36": "gap-bound",
  "meta-reasoning-37": "patterns",
  "meta-reasoning-38": "agree",
  "meta-reasoning-39": "decision-1",
  "meta-reasoning-40": "alpha",
  "meta-reasoning-41": "decision-2",
  "meta-reasoning-42": "decision-2",
};
export const STUDY_PATH = "/meta-reasoning/study";
/** The walkthrough-page link for a question, or null when its numbers do not come from the study. */
export const methodSourceHref = (id: string) => (METHOD_SOURCES[id] ? `${STUDY_PATH}#${METHOD_SOURCES[id]}` : null);
/** The questions that quote one walkthrough section, in question order. */
export const sectionQuestions = (section: string) => Object.keys(METHOD_SOURCES).filter((q) => METHOD_SOURCES[q] === section);
/** The Exam Lab link that practises one walkthrough section's questions. */
export const practiceHref = (section: string) => `/exam?topic=meta-reasoning&section=${section}`;
/** The questions drawn from the study, whichever section they quote. */
export const STUDY_QUESTIONS = Object.keys(METHOD_SOURCES);
/** The study questions whose latest saved answer was wrong, in question order. */
export const missedStudyQuestions = (records: Record<string, Pick<QuestionRecord, "lastCorrect">>) => STUDY_QUESTIONS.filter((q) => records[q] && !records[q].lastCorrect);
/** How a section's questions stand in saved progress: how many there are, how many were tried, and how many were right at their latest answer. */
export function sectionScore(section: string, records: Record<string, Pick<QuestionRecord, "lastCorrect">>) {
  const qs = sectionQuestions(section);
  const tried = qs.filter((q) => records[q]);
  return { n: qs.length, tried: tried.length, right: tried.filter((q) => records[q].lastCorrect).length };
}

/** The walkthrough sections that questions quote, in page order, with their titles (decision titles match the page's). */
export const SECTION_LABEL: Record<string, { en: string; zh: string }> = {
  "decision-1": { en: "1. Fit a rule, then look at new seeds", zh: "1. 拟合一条规则，然后看新种子" },
  "decision-2": { en: "2. Test it, one test at a time, each at 5%", zh: "2. 检验它，一次一个，每次 5%" },
  "decision-4": { en: "4. A new budget for the improved rule", zh: "4. 为改进规则开一份新预算" },
  "decision-5": { en: "5. Estimate first, then ask again", zh: "5. 先估计，再问一次" },
  "decision-6": { en: "6. A mechanism from one cell", zh: "6. 从一格里找到的机制" },
  "decision-7": { en: "7. One rule for every budget, and its gap at 325", zh: "7. 一条适用于各预算的规则，以及它在 325 的缺口" },
  "decision-8": { en: "8. Does it carry over to larger towers?", zh: "8. 它能推广到更大的积木塔吗？" },
  "decision-10": { en: "10. Why not on 7 blocks, and a test of the answer", zh: "10. 为什么 7 块不行，以及对这个答案的检验" },
  alpha: { en: "How the α was spent", zh: "α 是怎样花掉的" },
  aware: { en: "The budget-aware estimate", zh: "随预算规则的估计" },
  bottom: { en: "The bottom fifth of each size", zh: "每种尺寸的最低五分之一" },
  fitted: { en: "Fitted deferral sets", zh: "拟合的让步集合" },
  growth: { en: "More training seeds", zh: "更多训练种子" },
  windows: { en: "Six windows of fresh towers", zh: "六个新塔窗口" },
  hetero: { en: "Do the windows disagree?", zh: "各窗口是否不一致？" },
  sizes: { en: "What the size results support", zh: "尺寸结果支持什么" },
  runs: { en: "Wins and losses in seed order", zh: "按种子顺序的胜负" },
  agree: { en: "Do the planned tests agree?", zh: "计划检验是否一致？" },
  "agree-power": { en: "Could the agreement check see a gap?", zh: "一致性检验能看到差距吗？" },
  "gap-bound": { en: "Which gaps the data rule out", zh: "数据排除了哪些差距" },
  patterns: { en: "Other patterns of gaps", zh: "其他差距模式" },
  next: { en: "What to test next", zh: "接下来检验什么" },
};
