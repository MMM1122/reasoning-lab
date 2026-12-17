import { describe, expect, it } from "vitest";
import { PATHS } from "@/data/paths";
import { pathProgress, stepDone, type ProgressSnapshot } from "@/lib/learning/paths";
import { MODULES } from "@/data/modules";
import { QUESTIONS } from "@/data/questions/bank";
import type { QuestionRecord } from "@/store/progress";

const empty = (): ProgressSnapshot => ({ concepts: {}, experiments: {}, questions: {} });
const rec = (ok: boolean): QuestionRecord => ({ attempts: 1, correct: ok ? 1 : 0, lastCorrect: ok, confidence: 2, box: 1, due: 0 });

describe("learning paths", () => {
  it("every step points at a real module, a real page section or exam topic, and has enough questions to practise", () => {
    const ids = new Set<string>();
    for (const p of PATHS) {
      expect(p.steps.length).toBeGreaterThanOrEqual(4);
      for (const s of p.steps) {
        expect(ids.has(s.id)).toBe(false);
        ids.add(s.id);
        const m = MODULES.find((x) => x.id === s.module);
        expect(m).toBeDefined();
        if (s.kind === "practice" || s.kind === "mastery") expect(s.href).toBe(`/exam?topic=${s.module}`);
        else expect(s.href).toMatch(new RegExp(`^${m!.href}#(motivation|representation|math|experiment)$`));
        if (s.kind === "practice") expect(QUESTIONS.filter((q) => q.module === s.module).length).toBeGreaterThanOrEqual(s.need ?? 3);
      }
    }
  });

  it("matches the experiment names the labs actually record", () => {
    const step = (id: string) => PATHS.flatMap((p) => p.steps).find((s) => s.id === id)!;
    const has = (id: string, key: string) => stepDone(step(id), { ...empty(), experiments: { [key]: 1 } });
    expect(has("search-compare", "search:ucs vs bfs on trap")).toBe(true);
    expect(has("search-compare", "search:ucs on trap")).toBe(false);
    expect(has("search-heuristic", "search:astar on misleading")).toBe(true);
    expect(has("search-heuristic", "search:bfs on misleading")).toBe(false);
    expect(has("csp-resources", "constraints:constraints as resources: australia")).toBe(true);
    expect(has("csp-local", "constraints:queens8 min-conflicts")).toBe(true);
    expect(has("rl-run", "reinforcement:Q-learning on classic")).toBe(true);
    expect(has("rl-run", "reinforcement:bandit comparison")).toBe(false);
    expect(has("meta-batch", "meta-reasoning:batch")).toBe(true);
    expect(has("meta-notebook", "meta-reasoning:batch")).toBe(false);
    expect(has("meta-notebook", "meta-reasoning:batch-saved")).toBe(true);
    // reopening an experiment from the notebook is not new evidence
    expect(has("mdp-run", "mdp:reopened")).toBe(false);
  });

  it("ticks steps only from evidence, and learner-written questions do not count as practice", () => {
    const search = PATHS.find((p) => p.id === "search")!;
    expect(pathProgress(search, empty())).toMatchObject({ count: 0, next: search.steps[0] });
    const p: ProgressSnapshot = { concepts: { search: "seen" }, experiments: { "search:ucs vs bfs on trap": 1 }, questions: { "search-my-a": rec(true), "search-my-b": rec(true), "search-my-c": rec(true), "search-my-d": rec(true) } };
    const pr = pathProgress(search, p);
    expect(pr.done).toEqual([true, true, false, false, false]);
    p.questions = { ...p.questions, "search-1": rec(true), "search-2": rec(true), "search-3": rec(true), "search-4": rec(false) };
    expect(pathProgress(search, p).done).toEqual([true, true, false, true, false]);
    p.questions["search-4"] = rec(true);
    expect(pathProgress(search, p).done).toEqual([true, true, false, true, true]);
    expect(pathProgress(search, p).next!.id).toBe("search-heuristic");
  });
});
