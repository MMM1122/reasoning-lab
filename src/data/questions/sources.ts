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
};
export const STUDY_PATH = "/meta-reasoning/study";
/** The walkthrough-page link for a question, or null when its numbers do not come from the study. */
export const methodSourceHref = (id: string) => (METHOD_SOURCES[id] ? `${STUDY_PATH}#${METHOD_SOURCES[id]}` : null);
