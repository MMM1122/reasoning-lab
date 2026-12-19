import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FINDINGS, PLANNING_FINDINGS, findingsRows } from "@/data/findings";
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
    expect(gains).toEqual(["switchpoint", "member", "powered"]);
    expect(FINDINGS).toHaveLength(18);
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

  it("the tallies: 21 questions and 4 clear gains", () => {
    const count = (v: string) => PLANNING_FINDINGS.filter((f) => f.verdict === v).length;
    expect([PLANNING_FINDINGS.length, count("gain"), count("weak"), count("none"), count("loss")]).toEqual([21, 4, 7, 5, 5]);
    expect(PLANNING_FINDINGS.filter((f) => f.verdict === "gain").map((f) => f.id)).toEqual(["restartci", "labels", "vote", "stumpexp"]);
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
