import { describe, expect, it } from "vitest";
import { FAMILY_KBS, forwardChainVars, lineProgram, parseAtom, parseProgram } from "@/lib/algorithms/fol";
import { answerSubst, clauses, sld, sldRow, SLD_LENGTHS } from "@/lib/algorithms/sld";
import { SLD_RECORDED } from "@/labs/logic/SldLab";

const sorted = (xs: string[]) => [...xs].sort();

describe("SLD resolution with variables", () => {
  it("answers on the family knowledge base agree with forward chaining", () => {
    for (const rule of ["linear", "doubling"] as const) {
      const p = parseProgram(FAMILY_KBS[rule]);
      const fc = forwardChainVars(p, "semi-naive").facts;
      const r = sld(p, parseAtom("grandparent(G, D)"));
      expect(r.finished).toBe(true);
      expect(sorted(r.answers)).toEqual(sorted(fc.filter((f) => f.startsWith("grandparent("))));
    }
    const lin = parseProgram(FAMILY_KBS.linear);
    const all = sld(lin, parseAtom("ancestor(A, D)"));
    expect(sorted(all.answers)).toEqual(sorted(forwardChainVars(lin, "semi-naive").facts.filter((f) => f.startsWith("ancestor("))));
  });
  it("answers come in depth-first order with the answer substitution for the query's variables", () => {
    const p = parseProgram(FAMILY_KBS.linear);
    const q = parseAtom("ancestor(ann, W)");
    const r = sld(p, q);
    expect(r.answers.map((a) => answerSubst(q, parseAtom(a)))).toEqual(["{W/bob}", "{W/cal}", "{W/fay}", "{W/dee}", "{W/eve}"]);
    expect(sld(p, parseAtom("ancestor(eve, ann)")).answers).toEqual([]);
  });
  it("facts are tried before rules, and clause variables are renamed apart", () => {
    const p = parseProgram(FAMILY_KBS.linear);
    const cl = clauses(p);
    expect(cl.slice(0, 5).every((c) => c.body.length === 0)).toBe(true);
    const r = sld(p, parseAtom("ancestor(X_1, W)"));
    // the query's own X_1 must not clash with the first renamed clause variable
    expect(r.answers.length).toBe(sld(p, parseAtom("ancestor(Q, W)")).answers.length);
  });
  it("first mode stops at the first proof, and on the right-recursive rule the full search is linear in the answers", () => {
    const p = lineProgram(8, "linear");
    const first = sld(p, parseAtom("ancestor(p0, p7)"), "first");
    expect(first.answers).toEqual(["ancestor(p0, p7)"]);
    for (const n of SLD_LENGTHS) {
      const row = SLD_RECORDED.find((r) => r.rule === "linear" && r.n === n)!;
      expect(row.all.answers).toBe(n - 1);
      expect(row.refute.unifications).toBe(2 * n);
    }
  });
  it("left recursion: the first proof succeeds but a false query and the full search never end", () => {
    const p = lineProgram(4, "doubling");
    expect(sld(p, parseAtom("ancestor(p0, p3)"), "first").answers).toEqual(["ancestor(p0, p3)"]);
    const neg = sld(p, parseAtom("ancestor(p3, p0)"), "all", 100000, 0, 200);
    expect(neg.finished).toBe(false);
    expect(neg.answers).toEqual([]);
    expect(forwardChainVars(p, "semi-naive").fixpoint).toBe(true);
  });
  it("the forward-chaining counter does not change what forward chaining derives", () => {
    const p = lineProgram(8, "doubling");
    const stats = { unifications: 0 };
    const a = forwardChainVars(p, "semi-naive", 200, stats);
    const b = forwardChainVars(p, "semi-naive");
    expect(a.facts).toEqual(b.facts);
    expect(a.rounds.map((r) => r.matches)).toEqual(b.rounds.map((r) => r.matches));
    expect(stats.unifications).toBeGreaterThan(b.rounds.reduce((s, r) => s + r.matches, 0));
  });
  it("the recorded table is what the procedures produce", () => {
    const rows = (["linear", "doubling"] as const).flatMap((rule) => SLD_LENGTHS.map((n) => sldRow(n, rule)));
    expect(rows).toEqual(SLD_RECORDED);
  }, 120000);
});
