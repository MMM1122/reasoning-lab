import type { Bi } from "@/hooks/useT";
import type { MasteryLevel, QuestionRecord } from "@/store/progress";
import { moduleMastery, MASTERY_ORDER } from "@/store/progress";
import { isLearnerQuestionId, moduleOfQuestion } from "@/data/questions/types";

/**
 * A learning path strings experiments across labs into an order that follows the course.
 * Every step is checked against evidence already recorded in progress, never against time spent:
 *  - visit: the module page was opened (seen);
 *  - experiment: an experiment from that module was saved or exported (optionally one whose name matches);
 *  - practice: at least `need` built-in questions of the module answered, at least one correctly;
 *  - mastery: the module's demonstrated-mastery rule holds.
 */
export type StepKind = "visit" | "experiment" | "practice" | "mastery";

export interface PathStep {
  id: string;
  kind: StepKind;
  module: string;
  title: Bi;
  instruction: Bi;
  href: string;
  /** experiment: a regular expression the experiment name must match (after "module:") */
  match?: string;
  /** practice: number of distinct questions needed */
  need?: number;
}

export interface LearningPath {
  id: string;
  title: Bi;
  question: Bi;
  steps: PathStep[];
}

export interface ProgressSnapshot {
  concepts: Record<string, MasteryLevel>;
  experiments: Record<string, number>;
  questions: Record<string, QuestionRecord>;
}

export function stepDone(step: PathStep, p: ProgressSnapshot): boolean {
  switch (step.kind) {
    case "visit":
      return MASTERY_ORDER.indexOf(p.concepts[step.module] ?? "none") >= MASTERY_ORDER.indexOf("seen");
    case "experiment": {
      const re = step.match ? new RegExp(step.match, "i") : null;
      return Object.entries(p.experiments).some(([k, n]) => {
        if (n <= 0 || !k.startsWith(step.module + ":")) return false;
        const name = k.slice(step.module.length + 1);
        return name !== "reopened" && (!re || re.test(name));
      });
    }
    case "practice": {
      const qs = Object.entries(p.questions).filter(([id]) => moduleOfQuestion(id) === step.module && !isLearnerQuestionId(id));
      return qs.length >= (step.need ?? 3) && qs.some(([, r]) => r.correct > 0);
    }
    case "mastery":
      return moduleMastery(p.questions, step.module).mastered;
  }
}

export function pathProgress(path: LearningPath, p: ProgressSnapshot): { done: boolean[]; count: number; next: PathStep | null } {
  const done = path.steps.map((s) => stepDone(s, p));
  const i = done.indexOf(false);
  return { done, count: done.filter(Boolean).length, next: i < 0 ? null : path.steps[i] };
}
