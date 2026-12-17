import type { AnswerSource, Question, QuestionKind, QuestionTag } from "@/data/questions/types";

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
  /** id of a saved notebook experiment the question is about ("" for none) */
  experimentId: string;
  /** numeric questions: where the answer was computed from in that experiment */
  answerSource: AnswerSource | null;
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
  experimentId: "",
  answerSource: null,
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
      ...(d.experimentId ? { experimentId: d.experimentId } : {}),
      ...(d.experimentId && d.kind === "numeric" && d.answerSource ? { answerSource: d.answerSource } : {}),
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
    experimentId: q.experimentId ?? "",
    answerSource: q.answerSource ?? null,
  };
}

/** Structural check for imported learner questions (from a notebook JSON export). */
export function isLearnerQuestion(x: unknown): x is Question {
  if (typeof x !== "object" || x === null) return false;
  const q = x as Question;
  const bi = (b: unknown) => typeof b === "object" && b !== null && typeof (b as { en: unknown }).en === "string" && typeof (b as { zh: unknown }).zh === "string";
  if (typeof q.id !== "string" || !/-my-[a-z0-9]+$/.test(q.id) || typeof q.module !== "string") return false;
  if (!["mcq", "tf", "numeric"].includes(q.kind) || !Array.isArray(q.tags) || !bi(q.prompt) || !bi(q.why) || !bi(q.whyNot) || !bi(q.assumption) || !bi(q.misconception)) return false;
  if (q.experimentId !== undefined && typeof q.experimentId !== "string") return false;
  if (q.answerSource !== undefined && !(typeof q.answerSource === "object" && q.answerSource && (q.answerSource.kind === "text" ? Number.isInteger(q.answerSource.index) : q.answerSource.kind === "column" && typeof q.answerSource.column === "string"))) return false;
  if (q.kind === "mcq") return Array.isArray(q.options) && q.options.length >= 2 && q.options.every(bi) && typeof q.answer === "number" && q.answer >= 0 && q.answer < q.options.length;
  if (q.kind === "tf") return typeof q.answer === "boolean";
  return typeof q.answer === "number" && Number.isFinite(q.answer);
}

/* ---------------- Answers computed from a saved experiment ---------------- */

type Row = Record<string, string | number | boolean>;

/** Columns of the result rows that hold numbers (booleans count as 0/1, e.g. success). */
export function numericColumns(rows: Row[]): string[] {
  if (!rows.length) return [];
  return Object.keys(rows[0]).filter((k) => rows.every((r) => typeof r[k] === "number" || typeof r[k] === "boolean" || r[k] === ""));
}

/** Columns with a few distinct text values, usable as a filter (e.g. agent = meta). */
export function filterColumns(rows: Row[]): { column: string; values: string[] }[] {
  if (!rows.length) return [];
  return Object.keys(rows[0])
    .map((column) => ({ column, values: [...new Set(rows.map((r) => String(r[column])))] }))
    .filter((c) => typeof rows[0][c.column] === "string" && c.values.length > 1 && c.values.length <= 12);
}

/** Every number written in a results text, with a little context so the learner can pick the right one. */
export function numbersInText(text: string): { value: number; context: string }[] {
  const out: { value: number; context: string }[] = [];
  const re = /-?\d+(?:\.\d+)?(?:e-?\d+)?/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    // skip digits that are part of a word or identifier, such as "s1" or "P2"
    if (m.index > 0 && /[A-Za-z_]/.test(text[m.index - 1])) continue;
    out.push({ value: Number(m[0]), context: text.slice(Math.max(0, m.index - 24), m.index + m[0].length + 8).replace(/\s+/g, " ") });
  }
  return out;
}

/** Recompute an answer from an experiment's stored results. Returns null if the source no longer applies. */
export function computeAnswer(source: AnswerSource, entry: { results: string; resultRows?: Row[] }): number | null {
  if (source.kind === "text") {
    const ns = numbersInText(entry.results);
    return source.index < ns.length ? ns[source.index].value : null;
  }
  let rows = entry.resultRows ?? [];
  if (source.filter) rows = rows.filter((r) => String(r[source.filter!.column]) === source.filter!.value);
  const xs = rows.map((r) => r[source.column]).filter((v) => v !== "" && v !== undefined).map((v) => (typeof v === "boolean" ? (v ? 1 : 0) : Number(v)));
  if (!xs.length || xs.some((x) => !Number.isFinite(x))) return null;
  const v = source.reduce === "mean" ? xs.reduce((a, b) => a + b, 0) / xs.length : source.reduce === "sum" ? xs.reduce((a, b) => a + b, 0) : source.reduce === "min" ? Math.min(...xs) : source.reduce === "max" ? Math.max(...xs) : source.reduce === "first" ? xs[0] : xs[xs.length - 1];
  return Math.round(v * 1e6) / 1e6;
}

export function describeSource(source: AnswerSource): string {
  if (source.kind === "text") return `number #${source.index + 1} in the results text`;
  return `${source.reduce} of ${source.column}${source.filter ? ` where ${source.filter.column} = ${source.filter.value}` : ""}`;
}
