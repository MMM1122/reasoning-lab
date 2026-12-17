import { describe, expect, it } from "vitest";
import { decodeShare, decodeShareAny, encodeShare, encodeShareCompressed, MAX_INFLATED_BYTES, MAX_SHARE_CHARS, MAX_SHARE_ITEMS, shareItems, type ShareBundle, shareFragment, shareFragmentCompressed, shareFromHash, toSharedEntry, type SharePayload } from "@/lib/persistence/share";
import { deflateRawSync } from "node:zlib";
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
    const p = decodeShare(encodeShare({ v: 1, entry, question: q }), MODS) as SharePayload;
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
    expect((decodeShare(encodeShare({ v: 1, entry: e } as SharePayload), MODS) as SharePayload).entry).toEqual(e);
  });

  describe("compressed links", () => {
    // A meta-reasoning batch: 30 seeds × 3 agents of repetitive rows, the kind of payload that outgrows a plain link.
    const big = toSharedEntry({
      ...entry,
      module: "bayesian",
      resultRows: Array.from({ length: 90 }, (_, i) => ({ seed: Math.floor(i / 3) + 1, agent: ["A fixed", "B local", "C meta"][i % 3], success: i % 4 !== 0, steps: 100 + ((i * 37) % 60), cost: 120 + ((i * 13) % 40), switches: i % 3 === 2 ? i % 5 : 0 })),
    });

    it("round-trips through the z. format and is much shorter for a large payload", async () => {
      const z = await encodeShareCompressed({ v: 1, entry: big });
      const plain = encodeShare({ v: 1, entry: big });
      expect(z.startsWith("z.")).toBe(true);
      expect(z.length).toBeLessThan(plain.length / 2);
      expect(await decodeShareAny(z, MODS)).toEqual({ v: 1, entry: big });
      expect(shareFromHash(await shareFragmentCompressed({ v: 1, entry: big }))).toBe(z);
    });

    it("still reads plain links made before compression existed", async () => {
      const plain = encodeShare({ v: 1, entry });
      expect(await decodeShareAny(plain, MODS)).toEqual({ v: 1, entry });
    });

    it("falls back to the plain format when compression would not make the link shorter", async () => {
      const tiny = toSharedEntry({ name: "x", module: "search" });
      const s = await encodeShareCompressed({ v: 1, entry: tiny });
      expect(s.length).toBeLessThanOrEqual(encodeShare({ v: 1, entry: tiny }).length);
      expect(await decodeShareAny(s, MODS)).toEqual({ v: 1, entry: tiny });
    });

    it("validates a compressed payload exactly like a plain one", async () => {
      const z = await encodeShareCompressed({ v: 1, entry: big });
      expect(await decodeShareAny(z, ["search"])).toBeNull();
      const zip = (x: unknown) => "z." + deflateRawSync(Buffer.from(JSON.stringify(x), "utf8")).toString("base64url");
      expect(await decodeShareAny(zip({ v: 1, entry }), MODS)).toEqual({ v: 1, entry });
      expect(await decodeShareAny(zip({ v: 2, entry }), MODS)).toBeNull();
      expect(await decodeShareAny(zip({ v: 1, entry: { ...entry, results: 5 } }), MODS)).toBeNull();
    });

    it("rejects damaged and garbage compressed links", async () => {
      const z = await encodeShareCompressed({ v: 1, entry: big });
      expect(await decodeShareAny(z.slice(0, Math.floor(z.length / 2)), MODS)).toBeNull();
      expect(await decodeShareAny("z.not-deflate-data", MODS)).toBeNull();
      expect(await decodeShareAny("z.", MODS)).toBeNull();
      expect(await decodeShareAny("z.abc!", MODS)).toBeNull();
      expect(await decodeShareAny("z." + Buffer.from("plain text, not deflate").toString("base64url"), MODS)).toBeNull();
    });

    it("refuses a link that would inflate past the size limit (a decompression bomb)", async () => {
      // Valid JSON that would be accepted if it were small: only the inflate limit can reject it.
      const zipJson = (pad: number) => "z." + deflateRawSync(Buffer.from(JSON.stringify({ v: 1, entry, pad: " ".repeat(pad) }), "utf8")).toString("base64url");
      expect(await decodeShareAny(zipJson(1000), MODS)).toEqual({ v: 1, entry });
      const bomb = zipJson(MAX_INFLATED_BYTES);
      expect(bomb.length).toBeLessThan(MAX_SHARE_CHARS);
      expect(await decodeShareAny(bomb, MODS)).toBeNull();
    });
  });

  describe("several experiments in one link", () => {
    const q = draftToQuestion(
      { ...emptyDraft("search"), prompt: "Which expanded fewer?", why: "see rows", options: ["A*", "BFS", "", ""], answer: "0", experimentId: "exp-local-1", answerSource: { kind: "argbest", column: "expanded", best: "min", label: "algorithm" } },
      "search-my-abc",
      MODS,
    ).question!;
    const second = toSharedEntry({ name: "Burglary — explaining away", module: "bayesian", results: "P(B|a) = 0.37" });
    const bundle: ShareBundle = { v: 2, items: [{ entry, questions: [q] }, { entry: second, questions: [] }] };

    it("round-trips plain and compressed, unlinking each question for re-linking on import", async () => {
      const plain = decodeShare(encodeShare(bundle), MODS) as ShareBundle;
      expect(plain.items.map((i) => i.entry)).toEqual([entry, second]);
      expect(plain.items[0].questions[0].experimentId).toBe("shared");
      expect(plain.items[0].questions[0].answerSource).toEqual(q.answerSource);
      const z = await encodeShareCompressed(bundle);
      expect(await decodeShareAny(z, MODS)).toEqual(plain);
    });

    it("lists the items of either version the same way", () => {
      expect(shareItems({ v: 1, entry, question: q })).toEqual([{ entry, questions: [q] }]);
      expect(shareItems({ v: 1, entry })).toEqual([{ entry, questions: [] }]);
      expect(shareItems(bundle)).toBe(bundle.items);
    });

    it("rejects an empty or oversized bundle, and a bundle with any bad item", () => {
      const raw = (x: unknown) => Buffer.from(JSON.stringify(x), "utf8").toString("base64url");
      expect(decodeShare(raw({ v: 2, items: [] }), MODS)).toBeNull();
      expect(decodeShare(raw({ v: 2, items: Array.from({ length: MAX_SHARE_ITEMS + 1 }, () => ({ entry, questions: [] })) }), MODS)).toBeNull();
      expect(decodeShare(raw({ v: 2, items: Array.from({ length: MAX_SHARE_ITEMS }, () => ({ entry, questions: [] })) }), MODS)).not.toBeNull();
      expect(decodeShare(raw({ v: 2, items: [{ entry, questions: [] }, { entry: { ...second, module: "elsewhere" }, questions: [] }] }), MODS)).toBeNull();
      expect(decodeShare(raw({ v: 2, items: [{ entry, questions: "none" }] }), MODS)).toBeNull();
      expect(decodeShare(raw({ v: 2, items: [{ entry, questions: [{ id: "search-3" }] }] }), MODS)).toBeNull();
      expect(decodeShare(raw({ v: 2, items: [null] }), MODS)).toBeNull();
      expect(decodeShare(raw({ v: 2, items: [{ entry: { ...entry, name: "" }, questions: [] }] }), MODS)).toBeNull();
    });
  });
});
