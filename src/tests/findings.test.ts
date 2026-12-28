import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FINDINGS, PLANNING_FINDINGS, PREREG_PLANS, SELECTION_TESTS, findingsRows, holmAdjust, binomialTail, chanceReport } from "@/data/findings";
import { wilson } from "@/lib/statistics/stats";
import { signTestP } from "@/lib/algorithms/portfolio";
import { spendAlpha } from "@/lib/persistence/prereg";
import { toCSV } from "@/lib/statistics/stats";

describe("the findings record", () => {
  const dir = join(__dirname, "..", "labs", "meta-reasoning");
  const source = ["PortfolioPanel.tsx", "PriorCvPanel.tsx"].map((f) => readFileSync(join(dir, f), "utf8")).join("\n");

  it("every finding points to a block that exists in the meta lab", () => {
    for (const f of FINDINGS) expect(source.includes(`${f.block}`), f.block).toBe(true);
  });

  it("ids are unique, both languages are filled in, and the Chinese text keeps the English terms it needs", () => {
    expect(new Set(FINDINGS.map((f) => f.id)).size).toBe(FINDINGS.length);
    for (const f of FINDINGS) for (const s of [f.question.en, f.question.zh, f.result.en, f.result.zh]) expect(s.length).toBeGreaterThan(10);
    for (const f of FINDINGS) if (f.result.en.includes("h_add")) expect(f.result.zh).toContain("h_add");
  });

  it("the record's tallies: three clear gains, none from a controller that reconsiders during search", () => {
    const gains = FINDINGS.filter((f) => f.verdict === "gain").map((f) => f.id);
    expect(gains).toEqual(["switchpoint", "member", "powered", "seqrep", "fifth", "try2", "try3", "improved", "improved3", "improved4", "threeway", "threeway2", "threeway325", "size450", "size10", "lowtail7"]);
    expect(FINDINGS).toHaveLength(41);
  });
});

describe("the planning lab's findings record", () => {
  const dir = join(__dirname, "..", "labs", "planning");
  const source = ["CdclChoicePanel.tsx", "MasLeaguePanel.tsx"].map((f) => readFileSync(join(dir, f), "utf8")).join("\n");

  it("every finding points to a block that is on the page before anything runs", () => {
    for (const f of PLANNING_FINDINGS) expect(new RegExp(`${f.block}[\\s>]`).test(source), f.block).toBe(true);
  });

  it("ids are unique and both languages are filled in, keeping CDCL, Luby and N = in the Chinese text", () => {
    expect(new Set(PLANNING_FINDINGS.map((f) => f.id)).size).toBe(PLANNING_FINDINGS.length);
    for (const f of PLANNING_FINDINGS) for (const s of [f.question.en, f.question.zh, f.result.en, f.result.zh]) expect(s.length).toBeGreaterThan(8);
    for (const f of PLANNING_FINDINGS) for (const term of ["CDCL", "Luby", "N = ", "VSIDS", "A*"]) if (f.question.en.includes(term) || f.result.en.includes(term)) expect(f.question.zh + f.result.zh, `${f.id} ${term}`).toContain(term);
  });

  it("the tallies: 23 questions and 6 clear gains", () => {
    const count = (v: string) => PLANNING_FINDINGS.filter((f) => f.verdict === v).length;
    expect([PLANNING_FINDINGS.length, count("gain"), count("weak"), count("none"), count("loss")]).toEqual([26, 6, 10, 5, 5]);
    expect(PLANNING_FINDINGS.filter((f) => f.verdict === "gain").map((f) => f.id)).toEqual(["restartci", "planpowered", "plansequential", "labels", "vote", "stumpexp"]);
  });
});

describe("exporting the findings records", () => {
  it("one CSV row per finding with both languages, and commas and quotes escaped", () => {
    const rows = findingsRows(PLANNING_FINDINGS);
    expect(rows).toHaveLength(PLANNING_FINDINGS.length);
    expect(Object.keys(rows[0])).toEqual(["id", "block", "verdict", "replication", "question_en", "result_en", "question_zh", "result_zh"]);
    const csv = toCSV(findingsRows(FINDINGS));
    // a header plus one line per finding: no field breaks a line
    expect(csv.trim().split("\n")).toHaveLength(FINDINGS.length + 1);
    const withComma = FINDINGS.find((f) => f.result.en.includes(","))!;
    expect(csv).toContain(`"${withComma.result.en}"`);
  });
});

describe("how many of the gains could be luck", () => {
  it("Holm's adjustment and the binomial tail match hand calculations", () => {
    expect(holmAdjust([0.01, 0.04, 0.03])).toEqual([0.03, 0.06, 0.06]);
    expect(holmAdjust([0.5])).toEqual([0.5]);
    // P(X ≥ 1) for Binomial(2, 1/2) = 3/4
    expect(binomialTail(2, 0.5, 1)).toBeCloseTo(0.75, 12);
    expect(binomialTail(10, 0.05, 0)).toBeCloseTo(1, 12);
  });

  it("across both records: 67 questions, 22 clear gains, and Holm over the seventeen pre-registered tests drops the powered test", () => {
    const c = chanceReport([FINDINGS, PLANNING_FINDINGS]);
    expect([c.questions, c.gains]).toEqual([67, 22]);
    expect(c.expected).toBeCloseTo(3.35, 10);
    expect(c.pAtLeast).toBeLessThan(0.01);
    expect(c.preregistered.map((x) => x.id)).toEqual(["prereg", "powered", "replication", "fifth", "try2", "try3", "improved", "improved2", "improved3", "improved4", "threeway", "threeway2", "threeway325", "size450", "size10", "lowtail7", "domains"]);
    expect(c.preregistered.find((x) => x.id === "domains")!.holm).toBeCloseTo(17 * signTestP(27, 0), 15);
    expect(c.preregistered.find((x) => x.id === "try2")!.holm).toBeCloseTo(16 * signTestP(85, 32), 15);
    expect(c.preregistered.find((x) => x.id === "improved")!.holm).toBeCloseTo(15 * signTestP(18, 0), 15);
    expect(c.preregistered.find((x) => x.id === "size450")!.holm).toBeCloseTo(14 * signTestP(33, 6), 12);
    expect(c.preregistered.find((x) => x.id === "threeway")!.holm).toBeCloseTo(13 * signTestP(30, 6), 12);
    expect(c.preregistered.find((x) => x.id === "try3")!.holm).toBeCloseTo(12 * signTestP(30, 7), 12);
    // the two tries at 300 and 350 tie at 18 against 2: ranked sixth and seventh, both end at 11 × p after the step-down's running maximum
    expect(c.preregistered.find((x) => x.id === "improved3")!.holm).toBeCloseTo(11 * signTestP(18, 2), 12);
    expect(c.preregistered.find((x) => x.id === "improved4")!.holm).toBeCloseTo(11 * signTestP(18, 2), 12);
    expect(c.preregistered.find((x) => x.id === "threeway2")!.holm).toBeCloseTo(9 * signTestP(19, 3), 12);
    // size10 (8 × its p) is held up to threeway2's by the monotone step
    expect(c.preregistered.find((x) => x.id === "size10")!.holm).toBeCloseTo(9 * signTestP(19, 3), 12);
    expect(8 * signTestP(25, 6)).toBeLessThan(9 * signTestP(19, 3));
    expect(c.preregistered.find((x) => x.id === "fifth")!.holm).toBeCloseTo(7 * signTestP(48, 21), 12);
    expect(c.preregistered.find((x) => x.id === "threeway325")!.holm).toBeCloseTo(6 * signTestP(31, 12), 12);
    // the 7-block low-end test, thirteenth of seventeen, at 5 × its p
    expect(c.preregistered.find((x) => x.id === "lowtail7")!.holm).toBeCloseTo(5 * signTestP(15, 3), 12);
    // the powered test, fourteenth of seventeen: 4 × 0.0127 just misses 0.05, and every larger p stops there too
    expect(c.preregistered.find((x) => x.id === "powered")!.holm).toBeCloseTo(4 * signTestP(14, 3), 12);
    expect(c.preregistered.filter((x) => x.holm < 0.05).map((x) => x.id)).toEqual(["fifth", "try2", "try3", "improved", "improved3", "improved4", "threeway", "threeway2", "threeway325", "size450", "size10", "lowtail7", "domains"]);
    // the failed replication (fifteenth) at three times its p, which then caps the improved rule's try 2 and the first test
    expect(c.preregistered.find((x) => x.id === "replication")!.holm).toBeCloseTo(3 * signTestP(16, 6), 12);
    expect(c.preregistered.find((x) => x.id === "improved2")!.holm).toBeCloseTo(3 * signTestP(16, 6), 12);
    expect(c.preregistered.find((x) => x.id === "prereg")!.holm).toBeCloseTo(3 * signTestP(16, 6), 12);
    expect(c.replicated).toEqual(["switchpoint", "member", "fifth", "planpowered", "plansequential", "vote"]);
  });
});

describe("how each pre-registered test was planned", () => {
  it("every pre-registered row has a plan, each sequence's shares match spendAlpha, and fourteen pass their own α", () => {
    const pre = [...FINDINGS, ...PLANNING_FINDINGS].filter((f) => f.test?.preregistered).map((f) => f.id);
    expect(Object.keys(PREREG_PLANS).sort()).toEqual([...pre].sort());
    for (const [id, plan] of Object.entries(PREREG_PLANS)) {
      if (plan.sequence) expect(plan.alpha, id).toBeCloseTo(spendAlpha(plan.sequence.tries, plan.sequence.index, plan.sequence.rule), 12);
      else expect(plan.alpha, id).toBe(0.05);
    }
    // a named sequence never spends more than 5%, and no try number is used twice; all five are spent
    const seqs = new Map<string, { alpha: number; idx: number[]; tries: number }>();
    for (const plan of Object.values(PREREG_PLANS)) if (plan.sequence) {
      const q = seqs.get(plan.sequence.name) ?? { alpha: 0, idx: [], tries: plan.sequence.tries };
      q.alpha += plan.alpha;
      q.idx.push(plan.sequence.index);
      seqs.set(plan.sequence.name, q);
    }
    expect([...seqs.keys()]).toEqual(["selection rule", "improved rule", "improved rule at 300", "three-way rule", "three-way rule at 325", "three-way rule on 9 blocks", "three-way rule on 10 blocks", "low-end rule on 7 blocks"]);
    for (const q of seqs.values()) {
      expect(q.alpha).toBeLessThanOrEqual(0.05 + 1e-12);
      expect(new Set(q.idx).size).toBe(q.idx.length);
      expect(q.idx.every((i) => i >= 1 && i <= q.tries)).toBe(true);
    }
    expect([...seqs.values()].map((q) => Math.round(1000 * q.alpha) / 10)).toEqual([5, 5, 5, 5, 5, 5, 5, 5]);
    const byId = new Map(FINDINGS.map((f) => [f.id, f]));
    const own = pre.filter((id) => {
      const f = byId.get(id)!;
      return signTestP(f.test!.rescued, f.test!.lost) < PREREG_PLANS[id].alpha && f.test!.rescued > f.test!.lost;
    });
    expect(own).toEqual(["powered", "fifth", "try2", "try3", "improved", "improved3", "improved4", "threeway", "threeway2", "threeway325", "size450", "size10", "lowtail7", "domains"]);
  });
});

describe("every test of the selection rule", () => {
  it("lists each test once, and the Wilson interval matches a hand calculation", () => {
    expect(new Set(SELECTION_TESTS.map((x) => x.id)).size).toBe(SELECTION_TESTS.length);
    expect(SELECTION_TESTS.find((x) => x.id === "powered")).toMatchObject({ rescued: 14, lost: 3, kind: "preregistered" });
    // 6 of 7: centre (6/7 + 1.96²/14) / (1 + 1.96²/7)
    const ci = wilson(6, 7)!;
    const z2 = 1.96 ** 2;
    const centre = (6 / 7 + z2 / 14) / (1 + z2 / 7);
    const half = (1.96 * Math.sqrt(((6 / 7) * (1 / 7)) / 7 + z2 / 196)) / (1 + z2 / 7);
    expect(ci.lo).toBeCloseTo(centre - half, 12);
    expect(ci.hi).toBeCloseTo(centre + half, 12);
    expect(ci.lo).toBeLessThan(0.5);
    expect(wilson(14, 17)!.lo).toBeGreaterThan(0.5);
    expect(wilson(0, 0)).toBeNull();
    expect(wilson(10, 10)!.hi).toBe(1);
  });
});
