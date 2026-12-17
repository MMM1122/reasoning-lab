import { describe, expect, it } from "vitest";
import { decodeShare, encodeShare, MAX_SHARE_CHARS, shareFragment, shareFromHash, toSharedEntry, type SharePayload } from "@/lib/persistence/share";
import { draftToQuestion, emptyDraft } from "@/lib/assessment/learnerQuestions";

const MODS = ["search", "bayesian", "notebook"];
const entry = toSharedEntry({
  name: "A* vs BFS on trap — 启发式",
  module: "search",
  configuration: { algorithm: "astar", compareWith: "bfs", graph: { nodes: [{ id: "S", x: 1, y: 2 }] } },
  results: "A*: cost 6 · 5 expanded\nBFS: cost 9 · 12 expanded",
  resultRows: [
    { algorithm: "A*", expanded: 5, optimal: true },
    { algorithm: "BFS", expanded: 12, optimal: false },
  ],
  hypothesis: "A* expands fewer nodes 节点",
});

describe("share links", () => {
  it("round-trips an experiment, including non-ASCII text, through a URL-safe string", () => {
    const s = encodeShare({ v: 1, entry });
    expect(s).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeShare(s, MODS)).toEqual({ v: 1, entry });
    expect(shareFromHash(shareFragment({ v: 1, entry }))).toBe(s);
    expect(shareFromHash("#exp-123")).toBeNull();
  });

  it("carries a linked question and marks its link for re-linking on import", () => {
    const q = draftToQuestion(
      { ...emptyDraft("search"), prompt: "Which expanded fewer?", why: "see rows", options: ["A*", "BFS", "", ""], answer: "0", experimentId: "exp-local-1", answerSource: { kind: "argbest", column: "expanded", best: "min", label: "algorithm" } },
      "search-my-abc",
      MODS,
    ).question!;
    const p = decodeShare(encodeShare({ v: 1, entry, question: q }), MODS)!;
    expect(p.question!.id).toBe("search-my-abc");
    expect(p.question!.experimentId).toBe("shared");
    expect(p.question!.answerSource).toEqual(q.answerSource);
  });

  it("rejects damaged, oversized, unknown-module and malformed payloads", () => {
    const good = encodeShare({ v: 1, entry });
    expect(decodeShare(good.slice(0, -7), MODS)).toBeNull();
    expect(decodeShare(good + "!", MODS)).toBeNull();
    expect(decodeShare("A".repeat(MAX_SHARE_CHARS + 1), MODS)).toBeNull();
    expect(decodeShare(good, ["bayesian"])).toBeNull();
    const raw = (x: unknown) => Buffer.from(JSON.stringify(x), "utf8").toString("base64url");
    expect(decodeShare(raw({ v: 2, entry }), MODS)).toBeNull();
    expect(decodeShare(raw({ v: 1, entry: { ...entry, results: 5 } }), MODS)).toBeNull();
    expect(decodeShare(raw({ v: 1, entry: { ...entry, resultRows: [{ a: { nested: 1 } }] } }), MODS)).toBeNull();
    expect(decodeShare(raw({ v: 1, entry: { ...entry, name: "  " } }), MODS)).toBeNull();
    expect(decodeShare(raw({ v: 1, entry, question: { id: "search-3", module: "search" } }), MODS)).toBeNull();
  });

  it("keeps only the shareable fields", () => {
    const e = toSharedEntry({ name: "x", module: "search", id: "exp-1", createdAt: 1 } as never);
    expect(Object.keys(e).sort()).toEqual(["alternatives", "configuration", "hypothesis", "interpretation", "module", "name", "nextExperiment", "observations", "researchQuestion", "results"]);
    expect(decodeShare(encodeShare({ v: 1, entry: e } as SharePayload), MODS)!.entry).toEqual(e);
  });
});
