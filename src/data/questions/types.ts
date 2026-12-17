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
  /** learner questions: how the answer is computed from that experiment's stored results */
  answerSource?: AnswerSource;
}

export type Reduce = "mean" | "sum" | "min" | "max" | "first" | "last";
export type CompareOp = "<" | "<=" | ">" | ">=" | "=";

export type AnswerSource =
  /** numeric: a column of the result rows, combined over (optionally filtered) rows */
  | { kind: "column"; column: string; reduce: Reduce; filter?: { column: string; value: string } }
  /** numeric: the index-th number written in the results text */
  | { kind: "text"; index: number }
  /** multiple choice: the label of the row with the lowest or highest value of a column (the correct option names it) */
  | { kind: "argbest"; column: string; best: "min" | "max"; label: string }
  /** true / false: whether a combined column value compares to a threshold */
  | { kind: "compare"; column: string; reduce: Reduce; filter?: { column: string; value: string }; op: CompareOp; value: number };

/** Module id of a question id: `search-3` → `search`, `multi-agent-my-k3j2` → `multi-agent`. */
export const moduleOfQuestion = (qid: string) => qid.replace(/-my-[a-z0-9]+$/, "").replace(/-\d+$/, "");
export const isLearnerQuestionId = (qid: string) => /-my-[a-z0-9]+$/.test(qid);

export const B = (en: string, zh: string): Bi => ({ en, zh });
