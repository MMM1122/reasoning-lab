import type { Bi } from "@/hooks/useT";
import type { MasteryLevel, QuestionRecord } from "@/store/progress";
import { moduleMastery, MASTERY_ORDER } from "@/store/progress";
import { isLearnerQuestionId, moduleOfQuestion } from "@/data/questions/types";
import { withPreset } from "./presetParam";

/**
 * A learning path strings experiments across labs into an order that follows the course.
 * Every step is checked against evidence already recorded in progress, never against time spent:
 *  - visit: the module page was opened (seen);
 *  - experiment: an experiment from that module was saved or exported (optionally one whose name matches);
 *  - practice: at least `need` built-in questions of the module answered (only those in `questions`, when given), at least one correctly;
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
  /** practice: only these question ids count */
  questions?: string[];
  /** experiment: lowercase words that tie a missed question to this step (matched against its English text) */
  keywords?: string[];
  /** experiment: lab presets a remedy can open directly (`?preset=id`), each with its own keywords */
  presets?: { id: string; label: Bi; keywords: string[] }[];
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
      const qs = Object.entries(p.questions).filter(([id]) => moduleOfQuestion(id) === step.module && !isLearnerQuestionId(id) && (!step.questions || step.questions.includes(id)));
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

/* ---------------- Suggestions from mistakes ---------------- */

/** The parts of a question that remedies look at (kept structural so this file does not import the bank). */
export interface QuestionText {
  id: string;
  module: string;
  prompt: { en: string };
  why: { en: string };
  misconception: { en: string };
}

/**
 * The experiment step that best revisits a question's idea: among experiment steps of the same module (in any
 * path), the one whose keywords appear most often in the question's prompt, explanation and misconception;
 * ties and zero matches go to the first such step in path order. Null if the module has no experiment step.
 */
export interface Remedy {
  path: LearningPath;
  step: PathStep;
  /** the lab preset the link opens: the learner's remembered choice, else the best keyword match, else none */
  preset: string | null;
  /** the step's link, opening that preset when there is one */
  href: string;
  /** what the keywords alone suggest (null when no preset keyword appears) */
  suggested: string | null;
  /** true when the keywords cannot decide: two or more presets tie for the most hits, or none matches and the step has several */
  ambiguous: boolean;
  /** presets tied for the most hits (all of the step's presets when none matches), in step order */
  candidates: string[];
  /** where the preset came from */
  source: "question" | "step" | "keywords" | "none";
}

/**
 * Presets the learner chose for a remedy. A choice for a question always wins for that question; a choice for a
 * step applies to every question that routes to the step and whose keywords cannot decide between presets.
 * "" stands for "the lab's default setup, no preset".
 */
export interface RemedyPrefs {
  byQuestion: Record<string, string>;
  byStep: Record<string, string>;
}

export const NO_PREFS: RemedyPrefs = { byQuestion: {}, byStep: {} };

/** Keep only string-to-string entries of an imported preferences object (anything else becomes empty). */
export function sanitizePrefs(x: unknown): RemedyPrefs {
  const table = (v: unknown): Record<string, string> => {
    if (typeof v !== "object" || v === null || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v).filter(([k, s]) => typeof s === "string" && k.length <= 80 && s.length <= 80)) as Record<string, string>;
  };
  const o = typeof x === "object" && x !== null ? (x as Record<string, unknown>) : {};
  return { byQuestion: table(o.byQuestion), byStep: table(o.byStep) };
}

const questionText = (q: QuestionText) => `${q.prompt.en} ${q.why.en} ${q.misconception.en}`.toLowerCase();
const escapeRe = (k: string) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A keyword counts when it starts a word, so "nt" does not match inside "constraint" but "admissib" matches "admissible". */
const hasKeyword = (text: string, k: string) => new RegExp(`(^|[^a-z0-9])${escapeRe(k)}`).test(text);
const hits = (text: string, keywords: string[] = []) => keywords.reduce((acc, k) => acc + (hasKeyword(text, k) ? 1 : 0), 0);

/** Keyword hits for each of a step's presets, in step order. */
export function presetScores(step: PathStep, text: string): { id: string; score: number }[] {
  return (step.presets ?? []).map((p) => ({ id: p.id, score: hits(text, p.keywords) }));
}

/** Among a step's presets, the one with the most keyword hits (first wins ties); null when none matches. */
export function presetFor(step: PathStep, text: string): string | null {
  let best: { id: string; score: number } | null = null;
  for (const p of presetScores(step, text)) if (p.score > 0 && (!best || p.score > best.score)) best = p;
  return best?.id ?? null;
}

const validChoice = (step: PathStep, id: string | undefined): id is string => id !== undefined && (id === "" || (step.presets ?? []).some((p) => p.id === id));

export function remedyFor(q: QuestionText, paths: LearningPath[], prefs: RemedyPrefs = NO_PREFS): Remedy | null {
  const text = questionText(q);
  let best: { path: LearningPath; step: PathStep; score: number } | null = null;
  for (const path of paths)
    for (const step of path.steps) {
      if (step.kind !== "experiment" || step.module !== q.module) continue;
      const score = hits(text, step.keywords);
      if (!best || score > best.score) best = { path, step, score };
    }
  if (!best) return null;
  const { path, step } = best;
  const scores = presetScores(step, text);
  const top = Math.max(0, ...scores.map((p) => p.score));
  const candidates = top > 0 ? scores.filter((p) => p.score === top).map((p) => p.id) : scores.map((p) => p.id);
  const ambiguous = candidates.length > 1;
  const suggested = presetFor(step, text);
  let preset = suggested;
  let source: Remedy["source"] = suggested ? "keywords" : "none";
  const qPref = prefs.byQuestion[q.id];
  const sPref = prefs.byStep[step.id];
  if (validChoice(step, qPref)) {
    preset = qPref || null;
    source = "question";
  } else if (ambiguous && validChoice(step, sPref)) {
    preset = sPref || null;
    source = "step";
  }
  return { path, step, preset, href: withPreset(step.href, preset), suggested, ambiguous, candidates, source };
}

/** A preset's label for display, or null for "no preset". */
export const presetLabel = (step: PathStep, id: string | null) => (id ? (step.presets ?? []).find((p) => p.id === id)?.label ?? null : null);

/** Remember a remedy choice. Choosing for an ambiguous question also becomes the step's default for other ambiguous questions. */
export function choosePreset(prefs: RemedyPrefs, r: Pick<Remedy, "step" | "ambiguous">, questionId: string, preset: string): RemedyPrefs {
  return {
    byQuestion: { ...prefs.byQuestion, [questionId]: preset },
    byStep: r.ambiguous ? { ...prefs.byStep, [r.step.id]: preset } : prefs.byStep,
  };
}

/** Forget the choice for one question (the step default, if any, stays). */
export function forgetPreset(prefs: RemedyPrefs, questionId: string): RemedyPrefs {
  const byQuestion = { ...prefs.byQuestion };
  delete byQuestion[questionId];
  return { ...prefs, byQuestion };
}

export interface ReviewSuggestion {
  path: LearningPath;
  step: PathStep;
  /** built-in questions whose latest answer was wrong and that point to this step */
  missed: string[];
  /** misconceptions recorded on those questions */
  misconceptions: string[];
  /** missed questions, with confident errors (confidence 3) counted twice */
  weight: number;
  /** link to the step, on the preset most of the missed questions point to */
  href: string;
}

/**
 * Steps worth revisiting, from evidence only: each built-in question whose latest answer was wrong votes for its
 * remedy step. A confident wrong answer counts twice, since it signals a misconception rather than a guess.
 * A question answered correctly since then no longer votes.
 */
export function reviewSuggestions(paths: LearningPath[], questions: Record<string, QuestionRecord>, lookup: (id: string) => QuestionText | undefined, limit = 3, prefs: RemedyPrefs = NO_PREFS): ReviewSuggestion[] {
  const byStep = new Map<string, ReviewSuggestion & { votes: Map<string, number> }>();
  for (const [id, rec] of Object.entries(questions)) {
    if (rec.lastCorrect || rec.attempts === 0 || isLearnerQuestionId(id)) continue;
    const q = lookup(id);
    if (!q) continue;
    const r = remedyFor(q, paths, prefs);
    if (!r) continue;
    const cur = byStep.get(r.step.id) ?? { path: r.path, step: r.step, missed: [], misconceptions: [], weight: 0, href: r.step.href, votes: new Map<string, number>() };
    if (r.preset) cur.votes.set(r.preset, (cur.votes.get(r.preset) ?? 0) + (rec.confidence >= 3 ? 2 : 1));
    cur.missed.push(id);
    if (rec.misconception && !cur.misconceptions.includes(rec.misconception)) cur.misconceptions.push(rec.misconception);
    cur.weight += rec.confidence >= 3 ? 2 : 1;
    byStep.set(r.step.id, cur);
  }
  return [...byStep.values()]
    .sort((a, b) => b.weight - a.weight || a.step.id.localeCompare(b.step.id))
    .slice(0, limit)
    .map(({ votes, ...s }) => {
      const top = [...votes].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
      return { ...s, href: withPreset(s.step.href, top?.[0]) };
    });
}
