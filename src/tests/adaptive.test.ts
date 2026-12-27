import { describe, expect, it } from "vitest";
import { QUESTIONS } from "@/data/questions/bank";
import { adaptiveSet } from "@/lib/assessment/adaptive";
import { mulberry32 } from "@/lib/random/rng";
import type { QuestionRecord } from "@/store/progress";

const rec = (correct: boolean, confidence = 2, box = correct ? 3 : 1): QuestionRecord => ({ attempts: 1, correct: correct ? 1 : 0, lastCorrect: correct, confidence, box, due: 0 });

describe("adaptive practice selection", () => {
  it("puts confidently wrong answers first, then other wrong answers", () => {
    const records = { "search-3": rec(false, 3), "logic-1": rec(false, 1), "bayesian-1": rec(true), "bayesian-2": rec(true) };
    const set = adaptiveSet(QUESTIONS, records, 12, mulberry32(1));
    expect(set[0].question.id).toBe("search-3");
    expect(set[0].reasons).toContain("wrong-confident");
    expect(set[1].question.id).toBe("logic-1");
    expect(set.length).toBe(12);
  });
  it("prefers questions from weak modules over modules answered perfectly", () => {
    const records = { "search-3": rec(false), "bayesian-1": rec(true), "bayesian-2": rec(true) };
    const set = adaptiveSet(QUESTIONS, records, 20, mulberry32(2));
    const ids = set.map((p) => p.question.id);
    const firstBayes = ids.findIndex((id) => id.startsWith("bayesian-"));
    const searchCount = ids.filter((id) => id.startsWith("search-")).length;
    // every search question fits unless the module has more questions than the set holds
    expect(searchCount).toBe(Math.min(20, QUESTIONS.filter((q) => q.module === "search").length));
    expect(firstBayes === -1 || firstBayes > ids.lastIndexOf(ids.find((id) => id.startsWith("search-"))!)).toBe(true);
    expect(ids).not.toContain("bayesian-1");
  });
  it("is deterministic for a seed and covers untouched modules when there is no history", () => {
    const a = adaptiveSet(QUESTIONS, {}, 10, mulberry32(5)).map((p) => p.question.id);
    const b = adaptiveSet(QUESTIONS, {}, 10, mulberry32(5)).map((p) => p.question.id);
    expect(a).toEqual(b);
    expect(new Set(adaptiveSet(QUESTIONS, {}, 40, mulberry32(5)).map((p) => p.question.module)).size).toBeGreaterThan(5);
  });
});
