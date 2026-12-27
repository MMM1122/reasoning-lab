/** The comparison rows for magic sets against plain forward chaining, tabling and SLD resolution on lines of descent. */
import { forwardChainVars, lineProgram, type Atom, type Term } from "./fol";
import { magicEval } from "./magic";
import { sld, SLD_BUDGET, SLD_DEPTH_CAP } from "./sld";
import { tabled } from "./tabling";

const anc = (a: string, b: string): Atom => ({ name: "ancestor", args: [a, b].map((x): Term => (/^[A-Z]/.test(x) ? { kind: "var", name: x } : { kind: "fn", name: x, args: [] })) });

export interface MagicCell {
  /** facts derived by magic sets, magic facts included (the seed is given, not derived) */
  facts: number;
  magic: number;
  tabled: number;
  sld: number;
  sldFinished: boolean;
  answers: number;
}
export interface MagicRow {
  n: number;
  rule: "linear" | "doubling";
  forwardFacts: number;
  forward: number;
  start: MagicCell;
  middle: MagicCell;
  refute: MagicCell;
}

export const middleOf = (n: number) => n / 2;

export function magicRow(n: number, rule: "linear" | "doubling"): MagicRow {
  const p = lineProgram(n, rule);
  const st = { unifications: 0 };
  const fc = forwardChainVars(p, "semi-naive", 200, st);
  const cell = (q: Atom): MagicCell => {
    const m = magicEval(p, q);
    const s = sld(p, q, "all", SLD_BUDGET, 0, SLD_DEPTH_CAP);
    return { facts: m.derived.length + m.magicFacts.length - 1, magic: m.unifications, tabled: tabled(p, q).unifications, sld: s.unifications, sldFinished: s.finished, answers: m.answers.length };
  };
  return {
    n,
    rule,
    forwardFacts: fc.facts.length - p.facts.length,
    forward: st.unifications,
    start: cell(anc("p0", "W")),
    middle: cell(anc(`p${middleOf(n)}`, "W")),
    refute: cell(anc(`p${n - 1}`, "p0")),
  };
}
