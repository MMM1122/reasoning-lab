import { describe, expect, it } from "vitest";
import { familyReport, outcomeFromRows, parseLooks, registeredReport, validPrereg, type Prereg } from "@/lib/persistence/prereg";
import { holmAdjust, sequentialSignTest } from "@/lib/statistics/power";
import { decodeShare, encodeShare, toSharedEntry } from "@/lib/persistence/share";
import { signTestP } from "@/lib/statistics/power";
import { emptyPrereg, fnv1a, lockPrereg, preregComplete, preregFingerprint, preregStatus, ratioTestPlan, resultsOpen, signTestPlan, spendAlpha, budgetRemaining, sequenceHolm, sequenceMarkdown, sequenceReport, BUDGET_TOTAL, type AlphaBudget } from "@/lib/persistence/prereg";
import { round } from "@/lib/statistics/stats";

const filled = { hypothesis: "The rule solves more", test: "Sign test on seeds 361–780", sampleSize: "420", decisionRule: "p < 0.05 and wins > losses" };

describe("the notebook's pre-registration", () => {
  it("can be locked only once all four fields are filled, and results open only after locking", () => {
    const p = emptyPrereg();
    expect(preregComplete(p)).toBe(false);
    expect(preregStatus(p)).toBe("draft");
    expect(resultsOpen(p)).toBe(false);
    expect(resultsOpen(undefined)).toBe(true);
    const q = { ...p, ...filled };
    expect(preregComplete(q)).toBe(true);
    const l = lockPrereg(q, "", 1000);
    expect(l.lockedAt).toBe(1000);
    expect(preregStatus(l)).toBe("locked");
    expect(resultsOpen(l)).toBe(true);
    // locking again changes nothing
    expect(lockPrereg(l, "results", 2000)).toBe(l);
  });

  it("is marked late when results were already there, and altered when its text changes after locking", () => {
    expect(preregStatus(lockPrereg({ ...emptyPrereg(), ...filled }, "14 rescued, 3 lost"))).toBe("late");
    const l = lockPrereg({ ...emptyPrereg(), ...filled }, "");
    expect(preregStatus({ ...l, sampleSize: "180" })).toBe("altered");
  });

  it("fingerprints are FNV-1a (published test vectors) and any edit changes them", () => {
    expect(fnv1a("")).toBe("811c9dc5");
    expect(fnv1a("a")).toBe("e40c292c");
    expect(fnv1a("foobar")).toBe("bf9cf968");
    expect(preregFingerprint(emptyPrereg())).not.toBe(preregFingerprint({ ...emptyPrereg(), hypothesis: "x" }));
    expect(preregFingerprint({ ...filled })).toBe(preregFingerprint({ ...filled }));
  });

  it("the calculator reproduces the lab's power numbers", () => {
    const s = signTestPlan(6, 1, 180);
    expect(round(s.powerAtPilot, 3)).toBe(0.315);
    expect(s.need).toBe(420);
    expect(signTestPlan(1, 1, 180).need).toBeNull();
    expect(ratioTestPlan(-0.1, 0.2)).toBe(32);
  });
});

describe("a false-alarm budget planned across tries", () => {
  it("each rule's shares add up to the whole 5%, and front-loading halves until the last two", () => {
    for (const tries of [2, 3, 4, 7, 20])
      for (const rule of ["even", "front"] as const) {
        let sum = 0;
        for (let i = 1; i <= tries; i++) sum += spendAlpha(tries, i, rule);
        expect(sum).toBeCloseTo(BUDGET_TOTAL, 12);
        expect(budgetRemaining({ tries, index: tries, rule })).toBeCloseTo(0, 12);
      }
    expect([1, 2, 3, 4].map((i) => spendAlpha(4, i, "front"))).toEqual([0.025, 0.0125, 0.00625, 0.00625]);
    expect(spendAlpha(4, 2, "even")).toBe(0.0125);
    expect(budgetRemaining({ tries: 4, index: 2, rule: "front" })).toBeCloseTo(0.0125, 12);
  });

  it("a smaller α asks for more instances from the same pilot", () => {
    const at5 = signTestPlan(14, 3, 420).need!;
    const at125 = signTestPlan(14, 3, 420, 0.8, spendAlpha(4, 2, "front")).need!;
    expect(at125).toBeGreaterThan(at5);
    expect(signTestPlan(14, 3, 420, 0.8, 0.0125).powerAtPilot).toBeLessThan(signTestPlan(14, 3, 420).powerAtPilot);
  });

  it("joins the fingerprint only when present, survives a round trip, and is rejected when α is not its share", () => {
    const plan = { kind: "sign" as const, n: 900, alpha: 0.0125 };
    const base = { ...emptyPrereg(), ...filled, plan };
    const withB = { ...base, plan: { ...plan, budget: { tries: 4, index: 2, rule: "front" as const } } };
    expect(preregFingerprint(withB)).not.toBe(preregFingerprint(base));
    expect(preregFingerprint({ ...withB, plan: { ...withB.plan, budget: { tries: 4, index: 2, rule: "even" as const } } })).not.toBe(preregFingerprint(withB));
    const l = lockPrereg(withB, "", 1000);
    expect(validPrereg(JSON.parse(JSON.stringify(l)))).toEqual(l);
    // α must be this try's share
    expect(validPrereg({ ...l, plan: { ...l.plan, alpha: 0.05 } })).toBeNull();
    // no budget on a ratio plan, and tries and index must make sense
    expect(validPrereg({ ...l, plan: { kind: "ratio", n: 30, alpha: 0.0125, budget: { tries: 4, index: 2, rule: "front" } } })).toBeNull();
    expect(validPrereg({ ...l, plan: { ...l.plan, budget: { tries: 4, index: 5, rule: "front" } } })).toBeNull();
    expect(validPrereg({ ...l, plan: { ...l.plan, budget: { tries: 1, index: 1, rule: "even" } } })).toBeNull();
    expect(validPrereg({ ...l, plan: { ...l.plan, budget: { tries: 4, index: 2, rule: "late" } } })).toBeNull();
    // a sequential plan can carry one too
    const sp = { kind: "sprt" as const, n: 37, alpha: spendAlpha(3, 3, "even"), beta: 0.2, p1: 0.741, budget: { tries: 3, index: 3, rule: "even" as const } };
    const ls = lockPrereg({ ...emptyPrereg(), ...filled, plan: sp }, "", 1000);
    expect(validPrereg(JSON.parse(JSON.stringify(ls)))).toEqual(ls);
  });
});

describe("named sequences of tries", () => {
  const b = (index: number, extra: Partial<AlphaBudget> = {}): AlphaBudget => ({ tries: 3, index, rule: "front", name: "sel", ...extra });
  const item = (x: AlphaBudget) => ({ budget: x, alpha: spendAlpha(x.tries, x.index, x.rule) });

  it("adds up what each named sequence has spent and flags disagreements", () => {
    const one = sequenceReport([item(b(1)), item(b(2))]);
    expect(one).toHaveLength(1);
    expect(one[0]).toMatchObject({ name: "sel", tries: 3, rule: "front", indexes: [1, 2], problems: [] });
    expect(one[0].spent).toBeCloseTo(0.0375, 12);
    expect(one[0].left).toBeCloseTo(0.0125, 12);
    // unnamed budgets and other names stay apart
    const two = sequenceReport([item(b(1)), item({ tries: 2, index: 1, rule: "even" }), item(b(1, { name: "other", tries: 2, rule: "even" }))]);
    expect(two.map((x) => `${x.name}:${x.indexes.join(",")}`)).toEqual(["sel:1", "other:1"]);
    expect(sequenceReport([item(b(1)), item(b(1))])[0].problems).toEqual(["repeat"]);
    expect(sequenceReport([item(b(1)), item(b(2, { tries: 4 }))])[0].problems).toEqual(["tries"]);
    expect(sequenceReport([item(b(1)), item(b(2, { rule: "even" }))])[0].problems).toEqual(["rule"]);
    // the first try sets the sequence's terms, whatever order the entries come in
    expect(sequenceReport([item(b(2, { tries: 4 })), item(b(1))])[0].tries).toBe(3);
    const over = sequenceReport([item(b(1)), item(b(1)), item(b(2))])[0];
    expect(over.problems).toEqual(["repeat", "over"]);
    expect(over.left).toBe(0);
  });

  it("weighted Holm within a sequence: Holm's procedure for even shares, and never stricter than each try's own share", () => {
    // even shares over three tries, all run: plain Holm
    const even = sequenceHolm(3, "even", new Map([[1, 0.01], [2, 0.04], [3, 0.03]]));
    holmAdjust([0.01, 0.04, 0.03]).forEach((h, i) => expect(even.get(i + 1)!).toBeCloseTo(h, 12));
    // front-loaded (weights 1/2, 1/4, 1/4) with only the first two run: by hand
    const front = sequenceHolm(3, "front", new Map([[1, 0.00155], [2, 0.000001]]));
    // order by p / w: try 2 (0.000004) first with all weight left, then try 1 (0.0031) with 3/4 left
    expect(front.get(2)!).toBeCloseTo(0.000004, 12);
    expect(front.get(1)!).toBeCloseTo((0.00155 / 0.5) * 0.75, 12);
    expect(front.has(3)).toBe(false);
    // a try passing its own share always passes after the adjustment
    for (const p1 of [0.001, 0.02, 0.024]) expect(sequenceHolm(3, "front", new Map([[1, p1], [2, 0.5]])).get(1)!).toBeLessThan(0.05);
  });

  it("a sequence as one page of Markdown: shares, sizes, p-values, weighted Holm, what is left, and problems", () => {
    const b = (index: number): AlphaBudget => ({ tries: 3, index, rule: "front", name: "selection rule" });
    const q = sequenceReport([{ budget: b(1), alpha: 0.025 }, { budget: b(2), alpha: 0.0125 }])[0];
    const md = sequenceMarkdown(q, [
      { index: 2, title: "Try 2 | budget 300", hypothesis: "It reaches 300.", alpha: 0.0125, n: 2540, p: 0.000001, verdict: "support" },
      { index: 1, title: "Fifth try", hypothesis: "It works at 250.", alpha: 0.025, n: 1120, p: 0.00155, verdict: "support" },
    ]);
    expect(md.startsWith('# Sequence "selection rule"')).toBe(true);
    expect(md).toContain("try 1 2.5%, try 2 1.25%, try 3 1.25%");
    // rows in try order, a pipe in a title escaped, and the weighted Holm values from sequenceHolm
    expect(md.indexOf("| 1 | Fifth try |")).toBeLessThan(md.indexOf("| 2 | Try 2 \\| budget 300 |"));
    expect(md).toContain("| 1 | Fifth try | 2.5% | 1120 | 0.0016 | 0.0023 | support |");
    expect(md).toContain("| 2 | Try 2 \\| budget 300 | 1.25% | 2540 | 1.0e-6 | 4.0e-6 | support |");
    expect(md).toContain("spent 3.75% of 5%; 1.25% is left.");
    expect(md).toContain("No problems found");
    // a repeated try: problems listed and Holm left out
    const bad = sequenceReport([{ budget: b(1), alpha: 0.025 }, { budget: b(1), alpha: 0.025 }])[0];
    const md2 = sequenceMarkdown(bad, [
      { index: 1, title: "A", hypothesis: "", alpha: 0.025, n: 10, p: 0.01, verdict: "support" },
      { index: 1, title: "B", hypothesis: "", alpha: 0.025, n: 10, p: null, verdict: null },
    ]);
    expect(md2).toContain("a try number is used twice");
    expect(md2).toContain("Weighted Holm is left out");
    expect(md2).toContain("| 1 | A | 2.5% | 10 | 0.01 | — | support |");
    expect(md2).toContain("| no results yet |");
    expect(md2).toContain("(no hypothesis written)");
    // in Chinese: the same numbers, Chinese headers and verdicts, English kept only in parentheses
    const zt = (_en: string, zh: string) => zh;
    const zh = sequenceMarkdown(q, [
      { index: 2, title: "Try 2 | budget 300", hypothesis: "It reaches 300.", alpha: 0.0125, n: 2540, p: 0.000001, verdict: "support" },
      { index: 1, title: "Fifth try", hypothesis: "It works at 250.", alpha: 0.025, n: 1120, p: 0.00155, verdict: "support" },
    ], undefined, zt);
    expect(zh.startsWith("# 序列“selection rule”")).toBe(true);
    expect(zh).toContain("第 1 次 2.5%，第 2 次 1.25%，第 3 次 1.25%");
    expect(zh).toContain("| 尝试 | 条目 | α 份额 | 计划 n | p | 加权 Holm | 结论 |");
    expect(zh).toContain("| 1 | Fifth try | 2.5% | 1120 | 0.0016 | 0.0023 | 支持 |");
    expect(zh).toContain("花掉 5% 中的 3.75%；剩 1.25%。");
    expect(zh).toContain("计划中没有发现问题");
    expect(zh).toContain("(weighted Holm)");
    // outside the user's own titles and hypotheses, no English words are left
    const rest = zh.replace(/selection rule|Fifth try|Try 2 \\\| budget 300|It reaches 300\.|It works at 250\./g, "").replace(/\([^)]*\)/g, "");
    expect(rest.replace(/Holm/g, "").match(/[A-Za-z]{3,}/g)).toBeNull();
    const zh2 = sequenceMarkdown(bad, [
      { index: 1, title: "A", hypothesis: "", alpha: 0.025, n: 10, p: 0.01, verdict: "support" },
      { index: 1, title: "B", hypothesis: "", alpha: 0.025, n: 10, p: null, verdict: null },
    ], undefined, zt);
    expect(zh2).toContain("某个尝试编号用了两次");
    expect(zh2).toContain("修正之前不给出加权 Holm 校正");
    expect(zh2).toContain("| 尚无结果 |");
    expect(zh2).toContain("（未写假设）");
  });

  it("a name joins the fingerprint, survives a round trip, and must be short and trimmed", () => {
    const plan = { kind: "sign" as const, n: 1120, alpha: 0.025, budget: { tries: 3, index: 1, rule: "front" as const } };
    const base = { ...emptyPrereg(), ...filled, plan };
    const named = { ...base, plan: { ...plan, budget: { ...plan.budget, name: "selection rule" } } };
    expect(preregFingerprint(named)).not.toBe(preregFingerprint(base));
    const l = lockPrereg(named, "", 1000);
    expect(validPrereg(JSON.parse(JSON.stringify(l)))).toEqual(l);
    for (const name of ["", "  ", " padded", "x".repeat(61), 7]) expect(validPrereg({ ...l, plan: { ...l.plan, budget: { ...plan.budget, name } } }), String(name)).toBeNull();
  });
});

describe("the registered report and shared pre-registrations", () => {
  const plan = { kind: "sign" as const, n: 420, alpha: 0.05 };
  const locked = (extra: Partial<Prereg> = {}) => lockPrereg({ ...emptyPrereg(), ...filled, plan, ...extra }, "", 1000);

  it("a structured plan joins the fingerprint, and plans without one keep their old print", () => {
    const base = { ...emptyPrereg(), ...filled };
    expect(preregFingerprint({ ...base, plan })).not.toBe(preregFingerprint(base));
    const l = locked();
    expect(preregStatus({ ...l, plan: { ...plan, n: 180 } })).toBe("altered");
    // the outcome is entered after locking and does not alter it
    expect(preregStatus({ ...l, outcome: { kind: "sign", wins: 14, losses: 3, n: 420 } })).toBe("locked");
  });

  it("checks the sample, the test and the outcome against the plan", () => {
    expect(registeredReport(locked())).toBeNull();
    expect(registeredReport({ ...emptyPrereg(), ...filled, outcome: { kind: "sign", wins: 14, losses: 3, n: 420 } })).toBeNull();
    const powered = registeredReport({ ...locked(), outcome: { kind: "sign", wins: 14, losses: 3, n: 420 } })!;
    expect(powered).toMatchObject({ sizeReached: true, testAsPlanned: true, verdict: "support" });
    expect(powered.p).toBeCloseTo(signTestP(14, 3), 12);
    expect(registeredReport({ ...locked(), outcome: { kind: "sign", wins: 6, losses: 1, n: 180 } })).toMatchObject({ sizeReached: false, verdict: "inconclusive" });
    expect(registeredReport({ ...locked(), outcome: { kind: "sign", wins: 2, losses: 15, n: 420 } })!.verdict).toBe("against");
    const ratio = registeredReport({ ...locked(), outcome: { kind: "ratio", ratio: 0.928, lo: 0.88, hi: 0.97, n: 25 } })!;
    expect(ratio).toMatchObject({ sizeReached: false, testAsPlanned: false, verdict: "support" });
    expect(registeredReport({ ...locked(), outcome: { kind: "ratio", ratio: 1.1, lo: 1.02, hi: 1.2, n: 500 } })!.verdict).toBe("against");
    const noPlan = lockPrereg({ ...emptyPrereg(), ...filled }, "");
    expect(registeredReport({ ...noPlan, outcome: { kind: "ratio", ratio: 0.97, lo: 0.9, hi: 1.04, n: 30 } })).toMatchObject({ sizeReached: null, testAsPlanned: null, verdict: "inconclusive" });
  });

  it("validates pre-registrations from links and files, refusing malformed ones", () => {
    const l = { ...locked(), outcome: { kind: "sign" as const, wins: 14, losses: 3, n: 420 } };
    expect(validPrereg(JSON.parse(JSON.stringify(l)))).toEqual(l);
    expect(validPrereg({ ...l, fingerprint: "nothex!!" })).toBeNull();
    expect(validPrereg({ ...l, lockedAt: "yesterday" })).toBeNull();
    expect(validPrereg({ ...l, plan: { kind: "t", n: 1, alpha: 0.05 } })).toBeNull();
    expect(validPrereg({ ...l, outcome: { kind: "sign", wins: "x", losses: 1, n: 2 } })).toBeNull();
    expect(validPrereg({ ...l, hypothesis: 3 })).toBeNull();
    expect(validPrereg(null)).toBeNull();
    // unknown keys are dropped
    expect(Object.keys(validPrereg({ ...emptyPrereg(), extra: 1 })!)).toEqual(["hypothesis", "test", "sampleSize", "decisionRule"]);
  });

  it("travels in a share link with its lock, and a link with a damaged one is refused", () => {
    const l = locked();
    const entry = toSharedEntry({ name: "Powered test", module: "meta-reasoning", prereg: l });
    const back = decodeShare(encodeShare({ v: 1, entry }), ["meta-reasoning"])!;
    expect(back.v === 1 && back.entry.prereg).toEqual(l);
    expect(back.v === 1 && preregStatus(back.entry.prereg!)).toBe("locked");
    const tampered = toSharedEntry({ name: "Powered test", module: "meta-reasoning", prereg: { ...l, sampleSize: "180" } });
    const t2 = decodeShare(encodeShare({ v: 1, entry: tampered }), ["meta-reasoning"])!;
    expect(t2.v === 1 && preregStatus(t2.entry.prereg!)).toBe("altered");
    const broken = { ...entry, prereg: { ...l, fingerprint: 42 } } as unknown as typeof entry;
    expect(decodeShare(encodeShare({ v: 1, entry: broken }), ["meta-reasoning"])).toBeNull();
    // entries without one are unchanged
    expect("prereg" in toSharedEntry({ name: "x", module: "search" })).toBe(false);
  });
});

describe("sequential plans and outcomes read from saved experiments", () => {
  const base = { hypothesis: "h", test: "t", sampleSize: "s", decisionRule: "d" };
  const sprt = lockPrereg({ ...base, plan: { kind: "sprt", n: 420, alpha: 0.05, beta: 0.2, p1: 6 / 7 } }, "");

  it("parses looks, ignoring spaces and commas and refusing anything else", () => {
    expect(parseLooks("+ -,0+")).toEqual([1, -1, 0, 1]);
    expect(parseLooks("")).toEqual([]);
    expect(parseLooks("++x")).toBeNull();
  });

  it("checks that a sequential study stopped where its bounds said, and reads 'no effect' as its own verdict", () => {
    const stopRight = registeredReport({ ...sprt, outcome: { kind: "sprt", looks: "0++0+++++".slice(0, 8), n: 8 } })!;
    expect(stopRight).toMatchObject({ stopAt: 8, sizeReached: true, testAsPlanned: true, verdict: "support" });
    // two losses push the ratio below ln(0.2 / 0.95) ≈ −1.558: the plan says stop for no effect at look 2
    expect(registeredReport({ ...sprt, outcome: { kind: "sprt", looks: "--", n: 2 } })).toMatchObject({ stopAt: 2, sizeReached: true, verdict: "no-effect" });
    // never crossing a bound: the plan says run to its maximum
    const small = lockPrereg({ ...base, plan: { kind: "sprt", n: 4, alpha: 0.05, beta: 0.2, p1: 6 / 7 } }, "");
    expect(registeredReport({ ...small, outcome: { kind: "sprt", looks: "+-+0", n: 4 } })).toMatchObject({ stopAt: 4, sizeReached: true, verdict: "inconclusive" });
    expect(registeredReport({ ...small, outcome: { kind: "sprt", looks: "+-", n: 2 } })!.sizeReached).toBe(false);
    // looks against a fixed-size plan fall back to the sign test and mark the test as switched
    const fixed = lockPrereg({ ...base, plan: { kind: "sign", n: 420, alpha: 0.05 } }, "");
    expect(registeredReport({ ...fixed, outcome: { kind: "sprt", looks: "++++++", n: 6 } })).toMatchObject({ testAsPlanned: false, sizeReached: null, verdict: "support" });
    // the report agrees with the lab's own sequential test on the powered selection outcomes' pattern
    const outs = Array.from({ length: 300 }, (_, i) => (i % 13 === 0 ? 1 : i % 61 === 0 ? -1 : 0) as 1 | -1 | 0);
    const looks = outs.map((x) => (x === 1 ? "+" : x === -1 ? "-" : "0")).join("");
    const seq = sequentialSignTest(outs, 6 / 7);
    expect(registeredReport({ ...sprt, outcome: { kind: "sprt", looks, n: outs.length } })!.stopAt).toBe(seq.decision === "undecided" ? 420 : seq.stoppedAt);
  });

  it("the sequential plan joins the fingerprint and is validated", () => {
    expect(preregStatus({ ...sprt, plan: { kind: "sprt", n: 420, alpha: 0.05, beta: 0.2, p1: 0.8 } })).toBe("altered");
    expect(validPrereg(JSON.parse(JSON.stringify(sprt)))).toEqual(sprt);
    expect(validPrereg({ ...sprt, plan: { kind: "sprt", n: 420, alpha: 0.05, beta: 0.2, p1: 0.4 } })).toBeNull();
    expect(validPrereg({ ...sprt, outcome: { kind: "sprt", looks: "++?", n: 3 } })).toBeNull();
  });

  it("reads outcomes from saved result rows by kind", () => {
    const planning = [{ test: "powered", cell: "robot-4", ratio: 0.9279, lo: 0.8821, hi: 0.9722, n: 25, wins: 15, losses: 10 }];
    expect(outcomeFromRows(planning, "ratio")).toEqual({ kind: "ratio", ratio: 0.9279, lo: 0.8821, hi: 0.9722, n: 25 });
    expect(outcomeFromRows(planning, "sign")).toEqual({ kind: "sign", wins: 15, losses: 10, n: 25 });
    expect(outcomeFromRows(planning, "sprt")).toBeNull();
    const meta = [{ test: "powered", wins: 14, losses: 3, n: 420, looks: "0+0-" }];
    expect(outcomeFromRows(meta, "sprt")).toEqual({ kind: "sprt", looks: "0+0-", n: 4 });
    expect(outcomeFromRows([{ wins: "14", losses: 3, n: 420 }], "sign")).toBeNull();
    expect(outcomeFromRows(undefined, "sign")).toBeNull();
  });
});

describe("Holm's correction across the notebook's registered reports", () => {
  const base = { hypothesis: "h", test: "t", sampleSize: "s", decisionRule: "d" };
  const sign = (wins: number, losses: number, n: number) => ({ ...lockPrereg({ ...base }, ""), outcome: { kind: "sign" as const, wins, losses, n } });
  it("adjusts only locked reports with a p-value, and lists the rest", () => {
    const rows = familyReport([
      { id: "a", name: "powered", prereg: sign(14, 3, 420) },
      { id: "b", name: "prereg", prereg: sign(6, 1, 180) },
      { id: "c", name: "late", prereg: { ...lockPrereg({ ...base }, "already"), outcome: { kind: "sign", wins: 27, losses: 0, n: 414 } } },
      { id: "d", name: "ratio", prereg: { ...lockPrereg({ ...base }, ""), outcome: { kind: "ratio", ratio: 0.93, lo: 0.88, hi: 0.97, n: 25 } } },
      { id: "e", name: "draft", prereg: { ...base } },
      { id: "f", name: "plain" },
    ]);
    expect(rows.map((r) => r.name)).toEqual(["powered", "prereg", "late", "ratio", "draft"]);
    expect(rows[0].holm).toBeCloseTo(2 * signTestP(14, 3), 12);
    expect(rows[1].holm).toBeCloseTo(signTestP(6, 1), 12);
    expect(rows.map((r) => r.survives)).toEqual([true, false, false, false, false]);
    expect(rows.slice(2).map((r) => r.holm)).toEqual([null, null, null]);
    expect(rows.map((r) => r.status)).toEqual(["locked", "locked", "late", "locked", "draft"]);
    expect(rows[3].verdict).toBe("support");
  });
});

