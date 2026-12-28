import { describe, expect, it } from "vitest";
import { FAMILY_KBS, forwardChainVars, lineProgram, parseAtom, parseProgram } from "@/lib/algorithms/fol";
import { sld, SLD_LENGTHS } from "@/lib/algorithms/sld";
import { tabled, tabRow, variantKey } from "@/lib/algorithms/tabling";
import { TAB_RECORDED } from "@/labs/logic/TablingLab";

const sorted = (xs: string[]) => [...xs].sort();

describe("tabled top-down evaluation", () => {
  it("variant keys ignore variable names but not their pattern", () => {
    expect(variantKey(parseAtom("p(X, Y, X)"))).toBe(variantKey(parseAtom("p(A, B, A)")));
    expect(variantKey(parseAtom("p(X, Y, X)"))).not.toBe(variantKey(parseAtom("p(X, Y, Y)")));
    expect(variantKey(parseAtom("ancestor(ann, W)"))).toBe("ancestor(ann, _0)");
  });
  it("on the family knowledge base, both rules give exactly forward chaining's answers", () => {
    for (const rule of ["linear", "doubling"] as const) {
      const p = parseProgram(FAMILY_KBS[rule]);
      const fc = forwardChainVars(p, "semi-naive").facts;
      for (const q of ["ancestor(A, D)", "grandparent(G, D)"]) {
        const r = tabled(p, parseAtom(q));
        expect(r.finished).toBe(true);
        expect(sorted(r.answers)).toEqual(sorted(fc.filter((f) => f.startsWith(q.slice(0, q.indexOf("("))))));
      }
    }
  });
  it("where SLD resolution finishes, the answers agree with it as a set", () => {
    const p = parseProgram(FAMILY_KBS.linear);
    for (const q of ["ancestor(ann, W)", "ancestor(ann, eve)", "ancestor(eve, ann)", "grandparent(G, dee)", "ancestor(A, eve)"]) {
      const s = sld(p, parseAtom(q));
      expect(s.finished).toBe(true);
      expect(sorted(tabled(p, parseAtom(q)).answers)).toEqual(sorted([...new Set(s.answers)]));
    }
  });
  it("the left-recursive false query that loops under SLD is refuted in one pass", () => {
    const p = lineProgram(4, "doubling");
    expect(sld(p, parseAtom("ancestor(p3, p0)"), "all", 100000, 0, 200).finished).toBe(false);
    const r = tabled(p, parseAtom("ancestor(p3, p0)"));
    expect(r.finished).toBe(true);
    expect(r.answers).toEqual([]);
    expect(r.passes.length).toBe(1);
    expect(r.passes[0].tables.map(([k]) => k)).toEqual(["ancestor(p3, p0)", "parent(p3, p0)", "ancestor(p3, _0)", "parent(p3, _0)"]);
  });
  it("answers grow monotonically pass by pass and the last pass adds nothing", () => {
    const r = tabled(lineProgram(8, "doubling"), parseAtom("ancestor(p0, W)"));
    expect(r.passes.at(-1)!.added).toEqual([]);
    for (let i = 1; i < r.passes.length; i++) {
      const before = new Map(r.passes[i - 1].tables);
      for (const [k, a] of r.passes[i].tables) expect(a.slice(0, (before.get(k) ?? []).length)).toEqual(before.get(k) ?? []);
    }
    expect(sorted(r.answers)).toEqual(sorted(Array.from({ length: 7 }, (_, i) => `ancestor(p0, p${i + 1})`)));
  });
  it("a pass cap reports an unfinished run instead of a wrong one", () => {
    const r = tabled(lineProgram(8, "doubling"), parseAtom("ancestor(p0, W)"), 1);
    expect(r.finished).toBe(false);
    expect(r.passes.length).toBe(1);
  });
  it("the recorded table is what the procedure produces", () => {
    const rows = (["linear", "doubling"] as const).flatMap((rule) => SLD_LENGTHS.map((n) => tabRow(n, rule, lineProgram(n, rule))));
    expect(rows).toEqual(TAB_RECORDED);
  }, 120000);
});
