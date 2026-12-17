import type { AnswerSource, CompareOp, Question, QuestionKind, QuestionTag } from "@/data/questions/types";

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
  /** where the answer was computed from in that experiment (numeric: column/text; mcq: argbest; tf: compare) */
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
      ...(d.experimentId && d.answerSource && sourceFits(d.kind, d.answerSource) ? { answerSource: d.answerSource } : {}),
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
  if (q.answerSource !== undefined && !(isAnswerSource(q.answerSource) && sourceFits(q.kind, q.answerSource))) return false;
  if (q.kind === "mcq") return Array.isArray(q.options) && q.options.length >= 2 && q.options.every(bi) && typeof q.answer === "number" && q.answer >= 0 && q.answer < q.options.length;
  if (q.kind === "tf") return typeof q.answer === "boolean";
  return typeof q.answer === "number" && Number.isFinite(q.answer);
}

/* ---------------- Answers computed from a saved experiment ---------------- */

const REDUCES = ["mean", "sum", "min", "max", "first", "last"];
const OPS: CompareOp[] = ["<", "<=", ">", ">=", "="];

/** Which question kind each source answers. */
export function sourceFits(kind: QuestionKind, s: AnswerSource): boolean {
  if (kind === "numeric") return s.kind === "column" || s.kind === "text";
  if (kind === "mcq") return s.kind === "argbest";
  return s.kind === "compare";
}

function isAnswerSource(x: unknown): x is AnswerSource {
  if (typeof x !== "object" || x === null) return false;
  const s = x as AnswerSource;
  const filterOk = (f: unknown) => f === undefined || (typeof f === "object" && f !== null && typeof (f as { column: unknown }).column === "string" && typeof (f as { value: unknown }).value === "string");
  switch (s.kind) {
    case "text":
      return Number.isInteger(s.index) && s.index >= 0;
    case "column":
      return typeof s.column === "string" && REDUCES.includes(s.reduce) && filterOk(s.filter);
    case "argbest":
      return typeof s.column === "string" && typeof s.label === "string" && (s.best === "min" || s.best === "max");
    case "compare":
      return typeof s.column === "string" && REDUCES.includes(s.reduce) && filterOk(s.filter) && OPS.includes(s.op) && Number.isFinite(s.value);
    default:
      return false;
  }
}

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

type Entry = { results: string; resultRows?: Row[] };

function reduceColumn(rows: Row[], column: string, reduce: string, filter?: { column: string; value: string }): number | null {
  if (filter) rows = rows.filter((r) => String(r[filter.column]) === filter.value);
  const xs = rows.map((r) => r[column]).filter((v) => v !== "" && v !== undefined).map((v) => (typeof v === "boolean" ? (v ? 1 : 0) : Number(v)));
  if (!xs.length || xs.some((x) => !Number.isFinite(x))) return null;
  const v = reduce === "mean" ? xs.reduce((a, b) => a + b, 0) / xs.length : reduce === "sum" ? xs.reduce((a, b) => a + b, 0) : reduce === "min" ? Math.min(...xs) : reduce === "max" ? Math.max(...xs) : reduce === "first" ? xs[0] : xs[xs.length - 1];
  return Math.round(v * 1e6) / 1e6;
}

/** Columns whose values are all text: candidates for naming a row (e.g. algorithm, agent, schema). */
export function labelColumns(rows: Row[]): string[] {
  if (!rows.length) return [];
  return Object.keys(rows[0]).filter((k) => rows.every((r) => typeof r[k] === "string" && r[k] !== ""));
}

/**
 * Recompute a linked answer from an experiment's stored results. Numeric sources give a number, "argbest" the
 * label of the best row, "compare" a boolean. Returns null if the source no longer applies, and for "argbest"
 * also when two rows tie for best, because then no single option is right.
 */
export function computeLinked(source: AnswerSource, entry: Entry): number | string | boolean | null {
  if (source.kind === "text") {
    const ns = numbersInText(entry.results);
    return source.index < ns.length ? ns[source.index].value : null;
  }
  const rows = entry.resultRows ?? [];
  if (source.kind === "column") return reduceColumn(rows, source.column, source.reduce, source.filter);
  if (source.kind === "compare") {
    const v = reduceColumn(rows, source.column, source.reduce, source.filter);
    if (v === null) return null;
    const x = source.value;
    return source.op === "<" ? v < x : source.op === "<=" ? v <= x : source.op === ">" ? v > x : source.op === ">=" ? v >= x : Math.abs(v - x) <= 1e-9;
  }
  const scored = rows
    .map((r) => ({ label: r[source.label], v: typeof r[source.column] === "boolean" ? (r[source.column] ? 1 : 0) : r[source.column] === "" ? NaN : Number(r[source.column]) }))
    .filter((x) => typeof x.label === "string" && Number.isFinite(x.v));
  if (!scored.length) return null;
  const target = source.best === "min" ? Math.min(...scored.map((x) => x.v)) : Math.max(...scored.map((x) => x.v));
  const winners = [...new Set(scored.filter((x) => x.v === target).map((x) => x.label as string))];
  return winners.length === 1 ? winners[0] : null;
}

/** Numeric linked answer (column or text source); null for other sources or when it no longer applies. */
export function computeAnswer(source: AnswerSource, entry: Entry): number | null {
  const v = computeLinked(source, entry);
  return typeof v === "number" ? v : null;
}

const norm = (s: string) => s.trim().toLowerCase();

/** Index of the option whose text is the label (ignoring case and surrounding spaces), or -1. */
export function optionForLabel(options: string[], label: string): number {
  return options.findIndex((o) => o.trim() !== "" && norm(o) === norm(label));
}

/**
 * Does the stored answer still agree with the experiment? null when it cannot be recomputed.
 * For multiple choice, the option at the stored index must name the best row.
 */
export function linkedAnswerHolds(q: Pick<Question, "kind" | "answer" | "options" | "answerSource">, entry: Entry): boolean | null {
  if (!q.answerSource) return null;
  const v = computeLinked(q.answerSource, entry);
  if (v === null) return null;
  if (q.kind === "numeric") return typeof v === "number" && Math.abs(v - (q.answer as number)) <= 1e-9;
  if (q.kind === "tf") return v === q.answer;
  const opt = q.options?.[q.answer as number];
  return typeof v === "string" && !!opt && norm(opt.en) === norm(v);
}

export function describeSource(source: AnswerSource): string {
  const where = (f?: { column: string; value: string }) => (f ? ` where ${f.column} = ${f.value}` : "");
  switch (source.kind) {
    case "text":
      return `number #${source.index + 1} in the results text`;
    case "column":
      return `${source.reduce} of ${source.column}${where(source.filter)}`;
    case "argbest":
      return `${source.label} of the row with the ${source.best === "min" ? "lowest" : "highest"} ${source.column}`;
    case "compare":
      return `truth of “${source.reduce} of ${source.column}${where(source.filter)} ${source.op} ${source.value}”`;
  }
}
