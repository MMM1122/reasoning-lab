import { describe, expect, it } from "vitest";
import { PATHS } from "@/data/paths";
import { pathProgress, remedyFor, reviewSuggestions, stepDone, type ProgressSnapshot } from "@/lib/learning/paths";
import { withPreset } from "@/lib/learning/presetParam";
import { GRAPH_PRESETS } from "@/data/presets/search";
import { BN_PRESETS } from "@/data/presets/bayes";
import { MDP_PRESETS } from "@/lib/algorithms/mdp";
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

describe("suggestions from mistakes", () => {
  const rec = (lastCorrect: boolean, confidence = 2) => ({ attempts: 1, correct: lastCorrect ? 1 : 0, lastCorrect, confidence, box: 1, due: 0 });
  const byId = new Map(QUESTIONS.map((q) => [q.id, q]));
  const lookup = (id: string) => byId.get(id);

  it("every built-in question has a remedy experiment in its own module", () => {
    for (const q of QUESTIONS) {
      const r = remedyFor(q, PATHS);
      expect(r, q.id).not.toBeNull();
      expect(r!.step.kind).toBe("experiment");
      expect(r!.step.module).toBe(q.module);
    }
  });

  it("heuristic questions point to the heuristic experiment, uninformed-search questions to the comparison", () => {
    expect(remedyFor(byId.get("search-7")!, PATHS)!.step.id).toBe("search-heuristic");
    expect(remedyFor(byId.get("search-4")!, PATHS)!.step.id).toBe("search-heuristic");
    expect(remedyFor(byId.get("search-6")!, PATHS)!.step.id).toBe("search-compare");
  });

  it("ranks steps by wrong latest answers, counts confident errors twice, and forgets questions answered correctly since", () => {
    const qs = {
      "search-7": rec(false, 3), // heuristic, confident → 2
      "search-4": rec(true), // answered correctly last time → no vote
      "search-6": rec(false), // compare → 1
      "search-1": rec(false), // compare → 1 (total 2)
      "bayesian-1": rec(false), // → 1
      "search-my-1": rec(false), // learner question → ignored
    };
    const s = reviewSuggestions(PATHS, qs, lookup);
    expect(s.map((x) => [x.step.id, x.weight])).toEqual([
      ["search-compare", 2],
      ["search-heuristic", 2],
      ["bn-query", 1],
    ]);
    expect(s[0].missed.sort()).toEqual(["search-1", "search-6"]);
    expect(reviewSuggestions(PATHS, { "search-7": rec(true) }, lookup)).toEqual([]);
  });
});

describe("remedies open the lab on a preset", () => {
  const byId = new Map(QUESTIONS.map((q) => [q.id, q]));

  it("every preset a path step names exists in its lab", () => {
    const valid: Record<string, string[]> = {
      search: GRAPH_PRESETS.map((p) => p.id),
      bayesian: BN_PRESETS.map((p) => p.id),
      mdp: Object.keys(MDP_PRESETS),
      constraints: ["australia", "queens", "schedule"],
      planning: ["blocks", "sussman", "robot", "keydoor", "delivery"],
    };
    for (const path of PATHS)
      for (const step of path.steps)
        for (const p of step.presets ?? []) {
          expect(valid[step.module], `${step.id} in ${step.module}`).toBeDefined();
          expect(valid[step.module]).toContain(p.id);
        }
  });

  it("puts the preset into the link before the fragment", () => {
    expect(withPreset("/search#experiment", "misleading")).toBe("/search?preset=misleading#experiment");
    expect(withPreset("/exam?topic=search", "x")).toBe("/exam?topic=search&preset=x");
    expect(withPreset("/mdp#experiment", null)).toBe("/mdp#experiment");
  });

  it("routes missed questions to a fitting preset", () => {
    const r = remedyFor(byId.get("search-7")!, PATHS)!;
    expect(r.preset).toBe("misleading");
    expect(r.href).toBe("/search?preset=misleading#experiment");
    expect(remedyFor(byId.get("constraints-5")!, PATHS)!.preset).toBe("queens");
    const s = reviewSuggestions(PATHS, { "search-7": rec(false) }, (id) => byId.get(id));
    expect(s[0].href).toBe("/search?preset=misleading#experiment");
  });
});
