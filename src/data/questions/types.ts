import type { Bi } from "@/hooks/useT";

export type QuestionKind = "mcq" | "tf" | "numeric";
export type QuestionTag = "concept" | "calculation" | "tracing" | "prediction" | "counterexample" | "comparison" | "assumption" | "failure";

export interface Question {
  /** `${module}-${n}`; the module prefix links the question to progress tracking */
  id: string;
  module: string;
  kind: QuestionKind;
  tags: QuestionTag[];
  prompt: Bi;
  options?: Bi[];
  /** mcq: option index; tf: boolean; numeric: number */
  answer: number | boolean;
  tolerance?: number;
  why: Bi;
  whyNot: Bi;
  assumption: Bi;
  misconception: Bi;
  /** written by the learner in the notebook; not checked against the algorithms and not counted as demonstrated mastery */
  learner?: boolean;
  /** learner questions: the saved notebook experiment this question is about */
  experimentId?: string;
  /** learner numeric questions: how the answer is computed from that experiment's stored results */
  answerSource?: AnswerSource;
}

export type AnswerSource =
  | { kind: "column"; column: string; reduce: "mean" | "sum" | "min" | "max" | "first" | "last"; filter?: { column: string; value: string } }
  | { kind: "text"; index: number };

/** Module id of a question id: `search-3` → `search`, `multi-agent-my-k3j2` → `multi-agent`. */
export const moduleOfQuestion = (qid: string) => qid.replace(/-my-[a-z0-9]+$/, "").replace(/-\d+$/, "");
export const isLearnerQuestionId = (qid: string) => /-my-[a-z0-9]+$/.test(qid);

export const B = (en: string, zh: string): Bi => ({ en, zh });
