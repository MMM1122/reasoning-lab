import { describe, expect, it } from "vitest";
import { FAMILY_KBS, forwardChainVars, lineProgram, parseAtom, parseProgram } from "@/lib/algorithms/fol";
import { adornment, magicEval, magicRewrite, showRule } from "@/lib/algorithms/magic";
import { magicRow } from "@/lib/algorithms/magicRow";
import { SLD_LENGTHS } from "@/lib/algorithms/sld";
import { tabled } from "@/lib/algorithms/tabling";
import { MAGIC_RECORDED } from "@/labs/logic/MagicLab";
import { SLD_QUERIES } from "@/labs/logic/SldLab";

const sorted = (xs: string[]) => [...xs].sort();

describe("magic sets", () => {
  it("adornments mark constants and already-bound variables as b", () => {
    expect(adornment(parseAtom("ancestor(ann, W)"), new Set())).toBe("bf");
    expect(adornment(parseAtom("ancestor(Y, Z)"), new Set(["Y"]))).toBe("bf");
    expect(adornment(parseAtom("ancestor(Y, Z)"), new Set(["Y", "Z"]))).toBe("bb");
    expect(adornment(parseAtom("ancestor(X, Y)"), new Set())).toBe("ff");
  });
  it("rewrites the right-recursive rule for a bound first argument as in the textbook form", () => {
    const m = magicRewrite(parseProgram(FAMILY_KBS.linear), parseAtom("ancestor(ann, W)"));
    expect(m.rules.map((r) => showRule(r.rule))).toEqual([
      "ancestor_bf(X, Y) :- magic_ancestor_bf(X), parent(X, Y).",
      "magic_ancestor_bf(Y) :- magic_ancestor_bf(X), parent(X, Y).",
      "ancestor_bf(X, Z) :- magic_ancestor_bf(X), parent(X, Y), ancestor_bf(Y, Z).",
    ]);
    expect(m.adorned).toEqual(["ancestor_bf"]);
  });
  it("gives exactly the answers forward chaining and tabling give, for every lab query and both rules", () => {
    for (const rule of ["linear", "doubling"] as const) {
      const p = parseProgram(FAMILY_KBS[rule]);
      const fc = forwardChainVars(p, "semi-naive").facts;
      for (const q of SLD_QUERIES) {
        const atom = parseAtom(q);
        const m = magicEval(p, atom);
        expect(sorted(m.answers)).toEqual(sorted(tabled(p, atom).answers));
        const name = q.slice(0, q.indexOf("("));
        const consts = atom.args.map((t) => (t.kind === "var" ? null : t.name));
        expect(sorted(m.answers)).toEqual(sorted(fc.filter((f) => f.startsWith(`${name}(`) && f.slice(name.length + 1, -1).split(", ").every((x, i) => consts[i] === null || consts[i] === x))));
      }
    }
  });
  it("derives no fact above the queried person", () => {
    const r = magicEval(lineProgram(8, "doubling"), parseAtom("ancestor(p4, W)"));
    const people = new Set([...r.magicFacts, ...r.derived].flatMap((f) => f.slice(f.indexOf("(") + 1, -1).split(", ")));
    expect(sorted([...people])).toEqual(["p4", "p5", "p6", "p7"]);
    expect(r.derived.length).toBe(6);
  });
  it("with no bound argument it falls back to deriving everything", () => {
    const p = lineProgram(8, "linear");
    const r = magicEval(p, parseAtom("ancestor(A, D)"));
    expect(r.magicFacts[0]).toBe("magic_ancestor_ff");
    expect(r.answers.length).toBe(28);
  });
  it("left-to-right binding passing: a left-recursive body loses the query's binding for a bound second argument", () => {
    const r = magicEval(parseProgram(FAMILY_KBS.doubling), parseAtom("ancestor(A, eve)"));
    expect(r.magicFacts).toContain("magic_ancestor_ff");
    expect(magicEval(parseProgram(FAMILY_KBS.linear), parseAtom("ancestor(A, eve)")).magicFacts).not.toContain("magic_ancestor_ff");
  });
  it("the recorded table is what the procedures produce", () => {
    const rows = (["linear", "doubling"] as const).flatMap((rule) => SLD_LENGTHS.map((n) => magicRow(n, rule)));
    expect(rows).toEqual(MAGIC_RECORDED);
  }, 300000);
});
