import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { leftovers as leftoversOf, visible } from "./zhRender";
import { AchievedCurveView, PreregPanel, PreregSummary, TargetSearchView } from "@/labs/notebook/PreregPanel";
import type { AchievedCurve, TargetSearch } from "@/lib/statistics/achieved";
import { ReportTour } from "@/labs/notebook/ReportTour";
import { emptyPrereg, lockPrereg, type Prereg, type PreregPlan } from "@/lib/persistence/prereg";
import type { NotebookEntry } from "@/store/notebook";

// render in Chinese: the server snapshot of a zustand store is its initial state, so the language is mocked instead
vi.mock("@/store/settings", () => ({ useSettings: (sel: (s: { lang: string }) => unknown) => sel({ lang: "zh" }) }));

/** identifiers and abbreviations that stay as they are in Chinese text */
const ALLOWED = new Set(["SPRT", "CDCL", "Wald"]);
const leftovers = (text: string) => leftoversOf(text, ALLOWED);

const filled = { hypothesis: "假设", test: "检验", sampleSize: "样本", decisionRule: "规则" };
const noop = () => {};
const lockedWith = (plan: PreregPlan, outcome: Prereg["outcome"]): Prereg => ({ ...lockPrereg({ ...emptyPrereg(), ...filled, plan }, "", 1000), outcome });
const PLANS: [PreregPlan, Prereg["outcome"]][] = [
  [{ kind: "ratio", n: 10, alpha: 0.05, meanLog: -0.095, sdLog: 0.169, margin: 0.1, marginKind: "noninferiority" }, { kind: "ratio", ratio: 0.99, lo: 0.92, hi: 1.15, n: 6 }],
  [{ kind: "ratio", n: 47, alpha: 0.05, meanLog: 0, sdLog: 0.2, margin: 0.1, marginKind: "equivalence" }, { kind: "ratio", ratio: 0.96, lo: 0.93, hi: 0.98, n: 47 }],
  [{ kind: "ratio", n: 25, alpha: 0.05, meanLog: -0.095, sdLog: 0.169 }, { kind: "ratio", ratio: 0.97, lo: 0.9, hi: 1.04, n: 25 }],
  [{ kind: "sign", n: 420, alpha: 0.05, rescue: 6 / 180, loss: 1 / 180 }, { kind: "sign", wins: 9, losses: 3, n: 200 }],
  [{ kind: "sprt", n: 200, alpha: 0.05, beta: 0.2, p1: 0.6 }, { kind: "sprt", looks: "+ + - 0 + + + -", n: 8 }],
  // re-estimated plans: short of the re-estimated size, at it, and with no interim SD recorded
  [{ kind: "ratio", n: 58, alpha: 0.05, meanLog: 0.034, sdLog: 0.166, margin: 0.1, marginKind: "noninferiority", reestimate: true }, { kind: "ratio", ratio: 1.0, lo: 0.95, hi: 1.04, n: 200, interimSdLog: 0.34 }],
  [{ kind: "ratio", n: 58, alpha: 0.05, meanLog: 0.034, sdLog: 0.166, margin: 0.1, marginKind: "noninferiority", reestimate: true }, { kind: "ratio", ratio: 1.0, lo: 0.95, hi: 1.04, n: 242, interimSdLog: 0.34 }],
  [{ kind: "ratio", n: 58, alpha: 0.05, meanLog: 0.034, sdLog: 0.166, reestimate: true }, { kind: "ratio", ratio: 1.0, lo: 0.95, hi: 1.04, n: 58 }],
  // plans that record their pilot's size, so the locked line and the report carry achieved power
  [{ kind: "sign", n: 420, alpha: 0.05, rescue: 6 / 180, loss: 1 / 180, pilotN: 180 }, { kind: "sign", wins: 9, losses: 3, n: 420 }],
  [{ kind: "sprt", n: 200, alpha: 0.05, beta: 0.2, p1: 0.6, pilotN: 30 }, { kind: "sprt", looks: "+ + - 0 + + + -", n: 8 }],
  [{ kind: "ratio", n: 58, alpha: 0.05, meanLog: 0.034, sdLog: 0.166, margin: 0.1, marginKind: "noninferiority", reestimate: true, pilotN: 30 }, { kind: "ratio", ratio: 1.0, lo: 0.95, hi: 1.04, n: 242, interimSdLog: 0.34 }],
  // a plan sized for 90% power names its target
  [{ kind: "ratio", n: 43, alpha: 0.05, meanLog: -0.1, sdLog: 0.2, pilotN: 30, target: 0.9 }, { kind: "ratio", ratio: 0.9, lo: 0.85, hi: 0.95, n: 43 }],
  // plans that are one of several planned tries, with their share of a 5% budget (front-loaded and even)
  [{ kind: "sign", n: 900, alpha: 0.0125, rescue: 14 / 420, loss: 3 / 420, pilotN: 420, budget: { tries: 4, index: 2, rule: "front", name: "选择规则" } }, { kind: "sign", wins: 20, losses: 6, n: 900 }],
  [{ kind: "sprt", n: 60, alpha: 0.05 / 3, beta: 0.2, p1: 0.74, budget: { tries: 3, index: 3, rule: "even" } }, { kind: "sprt", looks: "+ + + + - + + +", n: 8 }],
];

describe("the notebook's pre-registration, report and tour in Chinese mode", () => {
  it("leave no English outside the parenthesised terms, for every kind of plan and outcome", { timeout: 30000 }, () => {
    const texts = [visible(createElement(PreregPanel, { prereg: emptyPrereg(), results: "", onChange: noop, onResults: noop }))];
    for (const [plan, outcome] of PLANS) {
      const p = lockedWith(plan, outcome);
      texts.push(visible(createElement(PreregSummary, { prereg: p })), visible(createElement(PreregPanel, { prereg: p, results: "", onChange: noop, onResults: noop })));
    }
    const entry = (extra: Partial<NotebookEntry>): NotebookEntry => ({ id: "a", createdAt: 1, updatedAt: 1, name: "a", module: "notebook", researchQuestion: "", hypothesis: "", configuration: null, observations: "", results: "", interpretation: "", alternatives: "", nextExperiment: "", ...extra });
    // the tour at each step, so every step's instructions are rendered once
    for (const entries of [[], [entry({ prereg: emptyPrereg() })], [entry({ prereg: { ...emptyPrereg(), ...filled, plan: PLANS[2][0] } })], [entry({ prereg: lockedWith(PLANS[2][0], undefined) })]])
      texts.push(visible(createElement(ReportTour, { entries, onStart: noop, onOpen: noop })));
    // the achieved-power curve: a pilot size that reaches 80%, a ceiling below it, and none reached up to the largest
    const pts = [30, 60, 90].map((pilotN, i) => ({ pilotN, rate: 0.6 + 0.1 * i, testedShare: 0.9 }));
    const curves: [AchievedCurve, PreregPlan["kind"]][] = [
      [{ points: pts, first: 90, target: 0.8, ceiling: 0.81, studies: 1000 }, "sign"],
      [{ points: pts, first: null, target: 0.8, ceiling: 0.74, studies: 0 }, "sprt"],
      [{ points: pts, first: null, target: 0.8, ceiling: 0.81, studies: 2000 }, "ratio"],
    ];
    for (const [curve, kind] of curves) texts.push(visible(createElement(AchievedCurveView, { curve, kind, n: 200, unit: kind === "sprt" ? "个分出胜负的实例" : "个实例" })));
    // the planned-power search: one that reaches 80%, a sequential plan held back by its cap, and pilots that plan no test
    const rows = [0.8, 0.85, 0.9, 0.95].map((target, i) => ({ target, n: 420 + 40 * i, planned: target + 0.01, achieved: 0.6 + 0.07 * i, testedShare: 0.9 }));
    const searches: [TargetSearch, PreregPlan["kind"]][] = [
      [{ rows, first: 0.95 }, "ratio"],
      [{ rows: rows.map((r) => ({ ...r, achieved: 0.5 })), first: null }, "sprt"],
      [{ rows: rows.map((r) => ({ ...r, achieved: 0.6 })), first: null }, "sign"],
    ];
    for (const [search, kind] of searches) texts.push(visible(createElement(TargetSearchView, { search, kind, pilotN: 30, unit: kind === "sprt" ? "个分出胜负的实例" : "个实例" })));
    const bad = texts.map(leftovers).filter((l) => l.length);
    expect(bad).toEqual([]);
  });

  it("keep the English terms visible beside their translations", () => {
    const all = PLANS.map(([plan, outcome]) => visible(createElement(PreregPanel, { prereg: lockedWith(plan, outcome), results: "", onChange: noop, onResults: noop }))).join(" ");
    for (const term of ["Pre-registration", "registered report", "planned power", "sensitivity", "non-inferiority margin", "equivalence margin", "SPRT", "re-estimation", "interim SD", "achieved power"]) expect(all, term).toContain(term);
  });
});
