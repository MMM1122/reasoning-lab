import type { Question, QuestionKind, QuestionTag } from "@/data/questions/types";

/** What the learner types into the question editor. Everything is text until it is validated. */
export interface QuestionDraft {
  module: string;
  kind: QuestionKind;
  tags: QuestionTag[];
  prompt: string;
  /** mcq only; blank options are dropped */
  options: string[];
  /** mcq: index of the correct option (as text); tf: "true" | "false"; numeric: the number */
  answer: string;
  /** numeric only; blank means exact (1e-6) */
  tolerance: string;
  why: string;
  whyNot: string;
  assumption: string;
  misconception: string;
}

export type DraftError = "module" | "prompt" | "options" | "answer" | "tolerance" | "why";

export const emptyDraft = (module = "search"): QuestionDraft => ({
  module,
  kind: "mcq",
  tags: ["concept"],
  prompt: "",
  options: ["", "", "", ""],
  answer: "0",
  tolerance: "",
  why: "",
  whyNot: "",
  assumption: "",
  misconception: "",
});

/** A fresh learner-question id: `${module}-my-${suffix}`. The `-my-` infix keeps it apart from the built-in bank. */
export const learnerQuestionId = (module: string, now: number, salt: number) => `${module}-my-${now.toString(36)}${Math.floor(salt * 1296).toString(36)}`;

const same = (s: string) => ({ en: s.trim(), zh: s.trim() });

/**
 * Validate a draft and turn it into a Question.
 * Learner questions hold the same text in both languages (they are written in one), and are marked `learner: true`.
 */
export function draftToQuestion(d: QuestionDraft, id: string, validModules: string[]): { question: Question | null; errors: DraftError[] } {
  const errors: DraftError[] = [];
  if (!validModules.includes(d.module)) errors.push("module");
  if (!d.prompt.trim()) errors.push("prompt");
  if (!d.why.trim()) errors.push("why");

  let answer: number | boolean = 0;
  let options: string[] | undefined;
  let tolerance: number | undefined;
  if (d.kind === "mcq") {
    // keep the learner's chosen option pointing at the same text after blank options are dropped
    const kept = d.options.map((o, i) => ({ o: o.trim(), i })).filter((x) => x.o);
    if (kept.length < 2) errors.push("options");
    const chosen = Number(d.answer);
    const at = kept.findIndex((x) => x.i === chosen);
    if (at < 0) errors.push("answer");
    options = kept.map((x) => x.o);
    answer = at;
  } else if (d.kind === "tf") {
    if (d.answer !== "true" && d.answer !== "false") errors.push("answer");
    answer = d.answer === "true";
  } else {
    const v = d.answer.trim() === "" ? NaN : Number(d.answer);
    if (!Number.isFinite(v)) errors.push("answer");
    answer = v;
    if (d.tolerance.trim() !== "") {
      const tol = Number(d.tolerance);
      if (!Number.isFinite(tol) || tol < 0) errors.push("tolerance");
      else tolerance = tol;
    }
  }
  if (errors.length) return { question: null, errors };

  const fallback = "(not written yet)";
  return {
    errors,
    question: {
      id,
      module: d.module,
      kind: d.kind,
      tags: d.tags.length ? d.tags : ["concept"],
      prompt: same(d.prompt),
      ...(options ? { options: options.map(same) } : {}),
      answer,
      ...(tolerance !== undefined ? { tolerance } : {}),
      why: same(d.why),
      whyNot: same(d.whyNot || fallback),
      assumption: same(d.assumption || fallback),
      misconception: same(d.misconception || fallback),
      learner: true,
    },
  };
}

/** Inverse of draftToQuestion, for editing a saved question. */
export function questionToDraft(q: Question): QuestionDraft {
  const blank = (s: string) => (s === "(not written yet)" ? "" : s);
  const options = q.options ? q.options.map((o) => o.en) : ["", "", "", ""];
  while (options.length < 4) options.push("");
  return {
    module: q.module,
    kind: q.kind,
    tags: q.tags,
    prompt: q.prompt.en,
    options,
    answer: q.kind === "tf" ? String(q.answer) : String(q.answer),
    tolerance: q.tolerance !== undefined ? String(q.tolerance) : "",
    why: q.why.en,
    whyNot: blank(q.whyNot.en),
    assumption: blank(q.assumption.en),
    misconception: blank(q.misconception.en),
  };
}

/** Structural check for imported learner questions (from a notebook JSON export). */
export function isLearnerQuestion(x: unknown): x is Question {
  if (typeof x !== "object" || x === null) return false;
  const q = x as Question;
  const bi = (b: unknown) => typeof b === "object" && b !== null && typeof (b as { en: unknown }).en === "string" && typeof (b as { zh: unknown }).zh === "string";
  if (typeof q.id !== "string" || !/-my-[a-z0-9]+$/.test(q.id) || typeof q.module !== "string") return false;
  if (!["mcq", "tf", "numeric"].includes(q.kind) || !Array.isArray(q.tags) || !bi(q.prompt) || !bi(q.why) || !bi(q.whyNot) || !bi(q.assumption) || !bi(q.misconception)) return false;
  if (q.kind === "mcq") return Array.isArray(q.options) && q.options.length >= 2 && q.options.every(bi) && typeof q.answer === "number" && q.answer >= 0 && q.answer < q.options.length;
  if (q.kind === "tf") return typeof q.answer === "boolean";
  return typeof q.answer === "number" && Number.isFinite(q.answer);
}
