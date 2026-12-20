import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : f.endsWith(".tsx") ? [join(dir, f)] : []));

describe("Recharts charts across the labs", () => {
  const sources = files("src/labs").map((f) => ({ f, s: readFileSync(f, "utf8") }));

  it("every tooltip uses the shared styling, so its words wear text tokens in both themes", () => {
    let count = 0;
    for (const { f, s } of sources)
      for (const m of s.matchAll(/<Tooltip\b[^>]*>/g)) {
        count++;
        expect(m[0], f).toContain("{...tooltipStyle}");
      }
    expect(count).toBeGreaterThanOrEqual(17);
  });

  it("no chart turns off Recharts' keyboard layer", () => {
    for (const { f, s } of sources) expect(s, f).not.toMatch(/accessibilityLayer=\{false\}/);
  });
});
