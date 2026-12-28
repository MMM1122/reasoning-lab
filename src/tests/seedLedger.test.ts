import { describe, expect, it } from "vitest";
import { SEED_LEDGER, SEQUENTIAL_STOP, ledgerClashes, ledgerTotals, type LedgerEntry } from "@/data/seedLedger";
import { IMPROVED_TESTS, PREREG_PLANS, VARIANT_TESTS, WINDOW_ROWS } from "@/data/findings";
import { FIXED_RULE_TEST, GROWTH_TEST } from "@/lib/algorithms/portfolio";

describe("the seed ledger", () => {
  it("lists every range once, in the order the seeds were handed out, with no gap and no double use outside training", () => {
    expect(new Set(SEED_LEDGER.map((x) => x.id)).size).toBe(SEED_LEDGER.length);
    expect(SEED_LEDGER.every((x) => x.seeds[0] <= x.seeds[1])).toBe(true);
    const used = SEED_LEDGER.filter((x) => x.kind !== "train");
    expect(used[0].seeds[0]).toBe(181);
    expect(used.slice(1).filter((x, i) => x.seeds[0] !== used[i].seeds[1] + 1)).toEqual([]);
    expect(used[used.length - 2].seeds).toEqual(FIXED_RULE_TEST);
    expect(used[used.length - 1].seeds).toEqual([WINDOW_ROWS[0].seeds[0], WINDOW_ROWS[WINDOW_ROWS.length - 1].seeds[1]]);
    expect(SEED_LEDGER.find((x) => x.id === "growth")!.seeds).toEqual(GROWTH_TEST);
    expect(SEQUENTIAL_STOP).toBe(1532);
  });

  it("finds no planned test on seeds used earlier on the same size, and would flag one", () => {
    expect(ledgerClashes()).toEqual([]);
    const late: LedgerEntry = { id: "late", seeds: [100, 200], blocks: [10], kind: "test", label: { en: "x", zh: "x" } };
    expect(ledgerClashes([...SEED_LEDGER, late]).map((c) => [c.id, c.earlier, c.blocks])).toEqual([
      ["late", "train", [10]],
      ["late", "growthtrain", [10]],
    ]);
    // the same seeds on another size are other towers
    expect(ledgerClashes([...SEED_LEDGER, { ...late, seeds: [37293, 37300], blocks: [9] }])).toEqual([]);
    // a look may reuse seeds; only tests are checked
    expect(ledgerClashes([...SEED_LEDGER, { ...late, kind: "look" }])).toEqual([]);
  });

  it("covers every planned tower test in the record, and counts seeds per size", () => {
    const tests = SEED_LEDGER.filter((x) => x.kind === "test").map((x) => x.id);
    // every pre-registered plan but the one across domains (other domains, not towers), plus the sequential replication
    expect(tests.sort()).toEqual([...Object.keys(PREREG_PLANS).filter((k) => k !== "domains"), "sequential"].sort());
    // the records name two of these tests differently (their plans use the ledger's names)
    const alias: Record<string, string> = { improved1: "improved", threeway1: "threeway" };
    const recorded = [...IMPROVED_TESTS, ...VARIANT_TESTS].filter((y) => y.kind === "preregistered");
    expect(recorded).toHaveLength(11);
    for (const x of recorded) expect(SEED_LEDGER.find((e) => e.id === (alias[x.id] ?? x.id))?.seeds).toEqual(x.seeds);
    expect(ledgerTotals().map((x) => [x.blocks, x.train, x.look, x.test])).toEqual([
      [7, 180, 3000, 1450],
      [8, 180, 7000, 26712],
      [9, 180, 3000, 2400],
      [10, 1000, 6000, 2200],
    ]);
  });
});
