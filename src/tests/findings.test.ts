import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FINDINGS } from "@/data/findings";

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

  it("the record's tallies: two clear gains, and neither comes from a smarter controller", () => {
    const gains = FINDINGS.filter((f) => f.verdict === "gain").map((f) => f.id);
    expect(gains).toEqual(["switchpoint", "member"]);
    expect(FINDINGS).toHaveLength(17);
  });
});
