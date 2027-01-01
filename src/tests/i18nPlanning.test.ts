import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { leftovers, visible } from "./zhRender";
import { CdclChoicePanel } from "@/labs/planning/CdclChoicePanel";
import { SensorlessPanel, SensorlessRun, SensorlessTable } from "@/labs/planning/SensorlessPanel";
import { RegressionPrunePanel, RegressionStepper, RegressionTable } from "@/labs/planning/RegressionPrunePanel";
import { REGRESSION_PRESETS } from "@/lib/algorithms/regressionPrune";
import { HtnExplorer, HtnPanel, HtnTable } from "@/labs/planning/HtnPanel";
import { PlanCspExplorer, PlanCspPanel, PlanCspTable } from "@/labs/planning/PlanCspPanel";
import { HTN_DOMAINS, htnPlan } from "@/lib/algorithms/htn";
import { EhcExplorer, EhcPanel, EhcTable } from "@/labs/planning/EhcPanel";
import { EHC_CASES, isRandomCase } from "@/lib/algorithms/ehc";
import { InferiorResultText, PoweredResultText, PilotSizeView, ReestimateCurveView, ReestimateResultText, ReestimateSimText, SequentialResultText, SpreadResultView } from "@/labs/planning/PlanTestResults";
import { pilotSizeCurves, reestimationCurve, type ReestimateSimResult } from "@/lib/statistics/reestimateSim";
import type { PlanInferiorReport, PlanPoweredReport, PlanReestimateReport, PlanSequentialReport, PlanSpreadReport } from "@/lib/simulation/planJobs";

// render in Chinese: the server snapshot of a zustand store is its initial state, so the language is mocked instead
vi.mock("@/store/settings", () => ({ useSettings: (sel: (s: { lang: string }) => unknown) => sel({ lang: "zh" }) }));

/** solver names, problem identifiers and abbreviations that stay as they are in Chinese text */
const ALLOWED = new Set(["CDCL", "SAT", "SPRT", "Luby", "Wald", "Sussman", "robot", "towers", "road", "log"]);

// fixtures shaped like the lab's real reports (robot with 4 balls; towers and road non-inferiority runs)
const iv = (ratio: number, lo: number, hi: number) => ({ ratio, lo, hi });
const powered: PlanPoweredReport = { cell: "robot-4", picked: "luby-16-all", pilot: iv(0.909, 0.862, 0.963), meanLog: -0.095, sdLog: 0.169, need: 25, needHalf: 99, testSeeds: [61, 85], test: iv(0.928, 0.88, 0.97), cheaper: 15, dearer: 10, signP: 0.42, winRatio: 0.85, lossRatio: 1.04 };
const failed: PlanPoweredReport = { ...powered, test: iv(0.98, 0.9, 1.06) };
const seq = (decision: PlanSequentialReport["decision"]): PlanSequentialReport => ({ cell: "robot-4", picked: "luby-16-all", pilotWins: 18, pilotLosses: 12, p1: 0.6, maxN: 200, decision, stoppedAt: 47, wins: 33, losses: 14, peek: 42 });
const inferior = (verdict: PlanInferiorReport["verdict"]): PlanInferiorReport => ({
  cell: "towers-5", margin: 0.1, pilot: iv(1.035, 0.977, 1.1), meanLog: 0.034, sdLog: 0.166, need: verdict === "unreachable" ? 200 : 59, power: verdict === "unreachable" ? 0.001 : 0.806,
  testSeeds: verdict === "unreachable" ? null : [301, 359], test: verdict === "unreachable" ? null : iv(1.053, 0.988, 1.135), verdict,
});
const spread: PlanSpreadReport = {
  cell: "road-5", margin: 0.2,
  windows: [1.128, 1.197, 1.343, 1.14, 1.133, 1.112].map((ratio, w) => ({ seeds: [31 + 30 * w, 60 + 30 * w] as [number, number], ratio, meanLog: Math.log(ratio), sdLog: 0.28, need: w === 0 ? 197 : 200, reachable: w === 0 })),
  pooled: iv(1.173, 1.126, 1.223), minRatio: 1.112, maxRatio: 1.343, reachableShare: 1 / 6,
};

const reest = (final: number, reachable: boolean): PlanReestimateReport => ({
  cell: "towers-5", margin: 0.1, pilotMeanLog: 0.034, pilotSdLog: 0.166, planned: 59, interim: 30, interimSdLog: 0.34, reestimated: final, reestimatedReachable: reachable, final,
  fixed: { ...iv(1.053, 0.988, 1.135), verdict: "unclear" }, adjusted: { ...iv(1.001, 0.961, 1.046), verdict: "non-inferior" }, finalMeanLog: Math.log(1.001),
});

const simAt: ReestimateSimResult = { studies: 4000, tested: 591, fixedPasses: 15, adjustedPasses: 12, fixedMeanN: 107.5, adjustedMeanN: 112.4 };
const simNone: ReestimateSimResult = { studies: 4000, tested: 3355, fixedPasses: 2381, adjustedPasses: 2470, fixedMeanN: 58.2, adjustedMeanN: 60.1 };

describe("the planning lab's statistical tests in Chinese mode", () => {
  it("the panel's controls and introductions leave no English outside the kept terms", () => {
    expect(leftovers(visible(createElement(CdclChoicePanel)), ALLOWED)).toEqual([]);
  });

  it("the powered, sequential, non-inferiority and pilot-spread results leave no English outside the kept terms", () => {
    const texts = [
      visible(createElement(PoweredResultText, { r: powered, predictedSize: "few", predictedOutcome: "holds" })),
      visible(createElement(PoweredResultText, { r: failed, predictedSize: "many", predictedOutcome: "holds" })),
      ...(["effect", "none", "undecided", "skipped"] as const).map((d) => visible(createElement(SequentialResultText, { q: seq(d), r: powered, prediction: "effect" }))),
      ...(["better", "non-inferior", "inferior", "unclear", "unreachable"] as const).map((v) => visible(createElement(InferiorResultText, { r: inferior(v), prediction: "not-shown" }))),
      ...(["narrow", "wide"] as const).map((p) => visible(createElement(SpreadResultView, { r: spread, prediction: p }))),
      visible(createElement(ReestimateResultText, { r: reest(200, false), prediction: "same" })),
      visible(createElement(ReestimateResultText, { r: { ...reest(40, true), adjusted: { ...iv(1.2, 1.1, 1.3), verdict: "inferior" }, finalMeanLog: Math.log(1.08) }, prediction: "different" })),
      ...(["same", "higher"] as const).map((p) => visible(createElement(ReestimateSimText, { atMargin: simAt, noDiff: simNone, prediction: p }))),
      ...(["higher", "lower"] as const).map((p) => visible(createElement(ReestimateCurveView, { points: reestimationCurve(0.25, 0.1, 200), margin: 0.1, prediction: p }))),
      ...(["closer", "same"] as const).map((p) => visible(createElement(PilotSizeView, { curves: pilotSizeCurves(0.25, 0.1, 200), margin: 0.1, prediction: p }))),
    ];
    const bad = texts.map((x) => leftovers(x, ALLOWED)).filter((l) => l.length);
    expect(bad).toEqual([]);
  });

  it("keep the English statistical terms beside their translations", () => {
    const all = [visible(createElement(PoweredResultText, { r: powered, predictedSize: "few", predictedOutcome: "holds" })), visible(createElement(CdclChoicePanel))].join(" ");
    for (const term of ["pilot", "power calculation", "sign test", "non-inferiority test", "false-pass rate", "power curve"]) expect(all, term).toContain(term);
  });
});

describe("sensorless planning in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["POMDP"]);
    const intro = visible(createElement(SensorlessPanel));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("信念状态（belief state）");
    for (const initialN of [2, 5]) for (const initialK of ["none", "pos", "dirt"] as const) expect(leftovers(visible(createElement(SensorlessRun, { initialN, initialK })), keep)).toEqual([]);
    const table = visible(createElement(SensorlessTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("2,678 对 160");
  });
});

describe("regression pruning in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    // predicate and action names, and add/pre in the regression formula, are formal identifiers and stay as written
    const keep = new Set(["Sussman", "add", "pre", "On", "Clear", "Move", "At", "Go", "KeyAt", "HasKey", "DoorOpen", "PickUpKey", "Unlock", "DropKeyInWell", "KeyLost", "Truck", "Pkg", "InTruck", "Load", "Unload", "Drive"]);
    const intro = visible(createElement(RegressionPrunePanel));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("不变式（invariant）");
    for (const p of REGRESSION_PRESETS) expect(leftovers(visible(createElement(RegressionStepper, { initialPreset: p.id })), keep)).toEqual([]);
    const acts = REGRESSION_PRESETS[0].make().actions;
    for (const name of ["Move(B, Table, C)", "Move(A, Table, B)"]) {
      const deep = visible(createElement(RegressionStepper, { initialPreset: "sussman", initialPath: [acts.findIndex((a) => a.name === name)] }));
      expect(leftovers(deep, keep)).toEqual([]);
      expect(deep).toContain("回归 1 步后的子目标");
    }
    const table = visible(createElement(RegressionTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("33 对 32");
  });
});

describe("HTN planning in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    // task, method, action, predicate and place names (method names carry places in brackets) are formal identifiers and stay as written
    const keep = new Set(["HTN", "BFS", "STRIPS", "deliver", "goto", "travel", "carry", "stay", "drive", "here", "arrived", "step", "hop", "Load", "Unload", "Drive", "Go", "Truck", "Pkg", "InTruck", "At", "NextHop", "Depot", "Hall", "Lab", "Office", "Kitchen", "Library"]);
    const intro = visible(createElement(HtnPanel));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("方法（method）");
    for (const d of HTN_DOMAINS) {
      const n = htnPlan(d).trace.length;
      for (const initialStep of [0, 1, 2, n - 1, n]) expect(leftovers(visible(createElement(HtnExplorer, { initialDomain: d.id, initialStep })), keep)).toEqual([]);
    }
    const table = visible(createElement(HtnTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("13 个节点");
  });
});

describe("planning as a CSP in Chinese mode", () => {
  it("leaves no English outside parentheses apart from facts, actions and variable names", () => {
    const keep = new Set(["CSP", "SAT", "k", "f", "p", "g", "A", "T", "F", "Sussman"]);
    const strip = (s: string) => s.replace(/[A-Za-z]+\([^)]*\)(@\d+)?/g, "").replace(/\b(?:HasKey|DoorOpen|KeyLost|PickUpKey|Unlock)\b/g, "").replace(/\b[A-Za-z]@(?:t\+1|t|k|0|\d+)\b/g, "");
    const intro = visible(createElement(PlanCspPanel));
    expect(leftovers(strip(intro), keep)).toEqual([]);
    expect(intro).toContain("约束满足问题（constraint satisfaction problem）");
    for (const initialPreset of ["sussman", "robot", "key", "delivery"] as const) for (const initialHorizon of [0, 1, 3, 7]) expect(leftovers(strip(visible(createElement(PlanCspExplorer, { initialPreset, initialHorizon }))), keep)).toEqual([]);
    const table = visible(createElement(PlanCspTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("1,475");
  });
});

describe("enforced hill-climbing in Chinese mode", () => {
  it("leaves no English outside parentheses apart from facts, actions and symbols", () => {
    const keep = new Set(["FF", "h_FF", "h_max", "max", "Sussman", "Refuel", "PickUpKey", "Unlock", "DropKeyInWell", "HasKey", "DoorOpen", "A", "Journal", "of", "Artificial", "Intelligence", "Research"]);
    const strip = (s: string) => s.replace(/[A-Za-z]+\([^)]*\)/g, "").replace(/\b[a-zA-Z]+\d*\b(?=[,，、 ]|$)/g, (w) => (/^(?:f|c)\d+$|^[A-Z]\d*$/.test(w) ? "" : w));
    const intro = visible(createElement(EhcPanel));
    expect(leftovers(strip(intro), keep)).toEqual([]);
    expect(intro).toContain("有益动作（helpful actions）");
    for (const initial of EHC_CASES.filter((c) => !isRandomCase(c)))
      for (const initialHelpful of [true, false]) for (const initialStep of [1, 2, 9]) expect(leftovers(strip(visible(createElement(EhcExplorer, { initial, initialHelpful, initialStep }))), keep)).toEqual([]);
    const table = visible(createElement(EhcTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("1102");
  });
});
