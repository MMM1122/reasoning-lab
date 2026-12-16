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
}

export const B = (en: string, zh: string): Bi => ({ en, zh });
