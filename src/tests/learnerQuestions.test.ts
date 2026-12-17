import { describe, expect, it } from "vitest";
import { computeAnswer, draftToQuestion, emptyDraft, filterColumns, isLearnerQuestion, learnerQuestionId, numbersInText, numericColumns, questionToDraft } from "@/lib/assessment/learnerQuestions";
import { moduleOfQuestion, isLearnerQuestionId } from "@/data/questions/types";
import { moduleMastery, type QuestionRecord } from "@/store/progress";
import { adaptiveSet } from "@/lib/assessment/adaptive";
import { mulberry32 } from "@/lib/random/rng";

const MODS = ["search", "multi-agent", "bayesian"];

describe("learner-written questions", () => {
  it("ids keep the module recoverable and stay apart from the built-in bank", () => {
    const id = learnerQuestionId("multi-agent", 1_700_000_000_000, 0.5);
    expect(id).toMatch(/^multi-agent-my-[a-z0-9]+$/);
    expect(moduleOfQuestion(id)).toBe("multi-agent");
    expect(moduleOfQuestion("multi-agent-6")).toBe("multi-agent");
    expect(isLearnerQuestionId(id)).toBe(true);
    expect(isLearnerQuestionId("search-3")).toBe(false);
  });

  it("rejects incomplete drafts with specific errors", () => {
    const { question, errors } = draftToQuestion(emptyDraft("search"), "search-my-a", MODS);
    expect(question).toBeNull();
    expect(errors).toEqual(expect.arrayContaining(["prompt", "why", "options", "answer"]));
    const bad = draftToQuestion({ ...emptyDraft("nowhere"), kind: "numeric", prompt: "x", why: "y", answer: "abc", tolerance: "-1" }, "x-my-a", MODS);
    expect(bad.errors).toEqual(expect.arrayContaining(["module", "answer"]));
  });

  it("drops blank options but keeps the marked answer on the same text", () => {
    const d = { ...emptyDraft("search"), prompt: "Which?", why: "because", options: ["", "BFS", "", "UCS"], answer: "3" };
    const { question } = draftToQuestion(d, "search-my-a", MODS);
    expect(question!.options!.map((o) => o.en)).toEqual(["BFS", "UCS"]);
    expect(question!.answer).toBe(1);
    expect(question!.learner).toBe(true);
    // marking a blank option is an error
    expect(draftToQuestion({ ...d, answer: "0" }, "search-my-a", MODS).errors).toContain("answer");
  });

  it("round-trips numeric and true/false questions through the editor", () => {
    const num = draftToQuestion({ ...emptyDraft("bayesian"), kind: "numeric", prompt: "P(B|j)?", why: "Bayes", answer: "0.284", tolerance: "0.001" }, "bayesian-my-b", MODS).question!;
    expect(num.answer).toBeCloseTo(0.284);
    expect(num.tolerance).toBe(0.001);
    expect(isLearnerQuestion(num)).toBe(true);
    const back = questionToDraft(num);
    expect(draftToQuestion(back, num.id, MODS).question).toEqual(num);
    const tf = draftToQuestion({ ...emptyDraft("search"), kind: "tf", prompt: "DFS is optimal.", why: "No", answer: "false" }, "search-my-c", MODS).question!;
    expect(tf.answer).toBe(false);
    expect(questionToDraft(tf).whyNot).toBe("");
    expect(draftToQuestion(questionToDraft(tf), tf.id, MODS).question).toEqual(tf);
  });

  it("import check rejects built-in ids and malformed answers", () => {
    const q = draftToQuestion({ ...emptyDraft("search"), kind: "tf", prompt: "p", why: "w", answer: "true" }, "search-my-z", MODS).question!;
    expect(isLearnerQuestion(q)).toBe(true);
    expect(isLearnerQuestion({ ...q, id: "search-1" })).toBe(false);
    expect(isLearnerQuestion({ ...q, kind: "mcq", answer: 5, options: [{ en: "a", zh: "a" }, { en: "b", zh: "b" }] })).toBe(false);
    expect(isLearnerQuestion(null)).toBe(false);
  });

  it("answering your own questions is practice but not demonstrated mastery", () => {
    const rec = (ok: boolean): QuestionRecord => ({ attempts: 1, correct: ok ? 1 : 0, lastCorrect: ok, confidence: 3, box: 2, due: 0 });
    const records = { "search-my-a": rec(true), "search-my-b": rec(true), "search-my-c": rec(true) };
    expect(moduleMastery(records, "search")).toEqual({ attempted: 0, accuracy: 0, mastered: false });
    const withCore = { ...records, "search-1": rec(true), "search-2": rec(true), "search-3": rec(true) };
    expect(moduleMastery(withCore, "search").mastered).toBe(true);
    expect(moduleMastery(withCore, "search").attempted).toBe(3);
  });

  it("adaptive practice prioritises a learner question answered wrong", () => {
    const q = draftToQuestion({ ...emptyDraft("multi-agent"), kind: "tf", prompt: "p", why: "w", answer: "true" }, "multi-agent-my-q", MODS).question!;
    const records = { [q.id]: { attempts: 1, correct: 0, lastCorrect: false, confidence: 3, box: 1, due: 0 } };
    const picks = adaptiveSet([q], records, 1, mulberry32(1));
    expect(picks[0].reasons).toContain("wrong-confident");
  });
});

describe("answers computed from a saved experiment", () => {
  const rows = [
    { seed: 1, agent: "fixed", success: true, totalCost: 120 },
    { seed: 1, agent: "meta", success: false, totalCost: 200 },
    { seed: 2, agent: "fixed", success: false, totalCost: 300 },
    { seed: 2, agent: "meta", success: true, totalCost: 150 },
    { seed: 3, agent: "meta", success: true, totalCost: 100 },
  ];
  it("finds numeric and filter columns", () => {
    expect(numericColumns(rows)).toEqual(["seed", "success", "totalCost"]);
    expect(filterColumns(rows)).toEqual([{ column: "agent", values: ["fixed", "meta"] }]);
  });
  it("reduces a column, with an optional filter; booleans count as 0/1", () => {
    const e = { results: "", resultRows: rows };
    expect(computeAnswer({ kind: "column", column: "success", reduce: "mean", filter: { column: "agent", value: "meta" } }, e)).toBeCloseTo(2 / 3, 6);
    expect(computeAnswer({ kind: "column", column: "totalCost", reduce: "sum" }, e)).toBe(870);
    expect(computeAnswer({ kind: "column", column: "totalCost", reduce: "min", filter: { column: "agent", value: "fixed" } }, e)).toBe(120);
    expect(computeAnswer({ kind: "column", column: "totalCost", reduce: "last" }, e)).toBe(100);
    expect(computeAnswer({ kind: "column", column: "nothing", reduce: "mean" }, e)).toBeNull();
  });
  it("picks numbers out of a results text, skipping digits inside names", () => {
    const text = "P(Burglary=T | {\"JohnCalls\":true}) = 0.0163 (prior 0.0010); s1 → s2 cost 12";
    const ns = numbersInText(text).map((n) => n.value);
    expect(ns).toEqual([0.0163, 0.001, 12]);
    expect(computeAnswer({ kind: "text", index: 0 }, { results: text })).toBe(0.0163);
    expect(computeAnswer({ kind: "text", index: 5 }, { results: text })).toBeNull();
  });
  it("keeps the link and source through editing and import", () => {
    const d = { ...emptyDraft("bayesian"), kind: "numeric" as const, prompt: "P?", why: "enumeration", answer: "0.0163", experimentId: "exp-1", answerSource: { kind: "text" as const, index: 0 } };
    const q = draftToQuestion(d, "bayesian-my-x", MODS).question!;
    expect(q.experimentId).toBe("exp-1");
    expect(q.answerSource).toEqual({ kind: "text", index: 0 });
    expect(questionToDraft(q).answerSource).toEqual({ kind: "text", index: 0 });
    expect(isLearnerQuestion(q)).toBe(true);
    expect(isLearnerQuestion({ ...q, answerSource: { kind: "column" } })).toBe(false);
    // a non-numeric question keeps the link but has no computed answer
    const tf = draftToQuestion({ ...d, kind: "tf", answer: "true" }, "bayesian-my-y", MODS).question!;
    expect(tf.experimentId).toBe("exp-1");
    expect(tf.answerSource).toBeUndefined();
  });
});
