import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { leftovers, visible } from "./zhRender";
import { SweepCostView, SweepCosts } from "@/labs/mdp/SweepCosts";
import { finiteHorizon, presetMDP, sweepCosts } from "@/lib/algorithms/mdp";
import { FiniteHorizon, HorizonChart, HorizonGrid } from "@/labs/mdp/FiniteHorizon";
import { RtdpExplorer, RtdpLab, RtdpTable } from "@/labs/mdp/RtdpLab";
import { LaoExplorer, LaoLab, LaoTable } from "@/labs/mdp/LaoLab";
import { BrtdpExplorer, BrtdpLab, BrtdpTable } from "@/labs/mdp/BrtdpLab";
import { LP_PRESETS, MdpLpExplorer, MdpLpLab, MdpLpTable } from "@/labs/mdp/MdpLpLab";
import { BeliefTracker, TigerPolicyTable, TigerPomdp, TigerValueChart } from "@/labs/mdp/TigerPomdp";

// render in Chinese: the server snapshot of a zustand store is its initial state, so the language is mocked instead
vi.mock("@/store/settings", () => ({ useSettings: (sel: (s: { lang: string }) => unknown) => sel({ lang: "zh" }) }));

describe("the cost of solving an MDP, in Chinese mode", () => {
  it("the introduction, prediction and both tables leave no English", () => {
    const intro = visible(createElement(SweepCosts));
    expect(leftovers(intro, new Set())).toEqual([]);
    expect(intro).toContain("修正策略迭代（modified policy iteration）");
    for (const name of ["classic", "riskyShortcut"] as const) {
      const view = visible(createElement(SweepCostView, { rep: sweepCosts(presetMDP(name)) }));
      expect(leftovers(view, new Set(["max"]))).toEqual([]);
    }
    const classic = visible(createElement(SweepCostView, { rep: sweepCosts(presetMDP("classic")) }));
    expect(classic).toContain("这里最好的顺序需要 15 次扫描，同步版本需要 21 次");
    const risky = visible(createElement(SweepCostView, { rep: sweepCosts(presetMDP("riskyShortcut")) }));
    expect(risky).toContain("这里两种原地顺序都不比同步值迭代（86 次）需要更少的扫描");
    expect(classic).toContain("但在这里维护优先级的代价超过了节省");
    expect(classic).toContain("γθ / (1 − γ) = 9.0e-6");
    const det = visible(createElement(SweepCostView, { rep: sweepCosts(presetMDP("shortVsLong")) }));
    expect(leftovers(det, new Set(["max"]))).toEqual([]);
    expect(det).toContain("仍少于完整扫描的 1,100 次");
  }, 60000);
  it("finite-horizon planning leaves no English outside parentheses", () => {
    const intro = visible(createElement(FiniteHorizon));
    expect(leftovers(intro, new Set())).toEqual([]);
    expect(intro).toContain("有限时域规划");
    const m = presetMDP("shortVsLong");
    const fh = finiteHorizon(m, 30);
    for (const k of [1, 5, 20]) expect(leftovers(visible(createElement(HorizonGrid, { m, step: fh.steps[k - 1], infinite: fh.infinite })), new Set())).toEqual([]);
    expect(visible(createElement(HorizonGrid, { m, step: fh.steps[4], infinite: fh.infinite }))).toContain("有 4 个状态");
    const chart = visible(createElement(HorizonChart, { steps: fh.steps, settledAt: fh.settledAt }));
    expect(leftovers(chart, new Set())).toEqual([]);
    expect(chart).toContain("从剩余 9 步起");
  });
});

describe("the tiger POMDP in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["POMDP", "MDP"]);
    const intro = visible(createElement(TigerPomdp));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("α 向量，alpha-vector");
    for (const initial of [[], ["hearLeft"], ["hearLeft", "hearRight", "hearRight"]] as ("hearLeft" | "hearRight")[][]) expect(leftovers(visible(createElement(BeliefTracker, { initial })), keep)).toEqual([]);
    expect(visible(createElement(BeliefTracker, { initial: ["hearLeft"] }))).toContain("当前最佳：倾听");
    const table = visible(createElement(TigerPolicyTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("15 → 5");
    expect(leftovers(visible(createElement(TigerValueChart)), keep)).toEqual([]);
  });
});

describe("real-time dynamic programming in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["RTDP", "V", "S", "Q", "N", "E", "W", "s", "a", "R", "c", "d", "T", "max_a", "max", "Bellman", "P", "VI"]);
    const intro = visible(createElement(RtdpLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("实时动态规划（real-time dynamic programming，RTDP）");
    for (const initialKey of ["classic", "riskyShortcut", "room"] as const)
      for (const initialInit of ["distance", "loose"] as const) expect(leftovers(visible(createElement(RtdpExplorer, { initialKey, initialInit, initialTrial: 100 })), keep)).toEqual([]);
    expect(visible(createElement(RtdpExplorer, { initialKey: "room", initialTrial: 100 }))).toContain("92 个状态中有 81 个从未被备份过");
    expect(visible(createElement(RtdpExplorer, { initialKey: "riskyShortcut", initialTrial: 100 }))).toContain("100 次试验之后，V(start) 与 V*(start) 仍相差超过 0.01");
    const table = visible(createElement(RtdpTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("5,455 (5,309–5,577)");
  }, 60000);
});

describe("MDPs as linear programs in Chinese mode", () => {
  it("leaves no English outside parentheses apart from formal names", () => {
    const keep = new Set(["V", "Q", "S", "P", "R", "s", "a", "x", "r", "Bland"]);
    const intro = visible(createElement(MdpLpLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("对偶问题（dual）");
    for (const initialPreset of LP_PRESETS) for (const initialStart of ["all", "start"] as const) expect(leftovers(visible(createElement(MdpLpExplorer, { initialPreset, initialStart, initialCell: 3 })), keep)).toEqual([]);
    expect(visible(createElement(MdpLpExplorer, { initialPreset: "shortVsLong", initialStart: "start" }))).toContain("有 11 个值偏高");
    expect(leftovers(visible(createElement(MdpLpTable)), keep)).toEqual([]);
  }, 60000);
});

describe("LAO* in Chinese mode", () => {
  it("leaves no English outside the kept terms", () => {
    const keep = new Set(["LAO", "RTDP", "Hansen", "Zilberstein", "A", "heuristic", "search", "algorithm", "that", "finds", "solutions", "with", "loops", "Artificial", "Intelligence", "V", "H", "G", "Z", "t", "s", "S", "P", "N", "E", "W", "MDP", "start"]);
    const intro = visible(createElement(LaoLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("最佳部分解图（best partial solution graph）");
    for (const initialSet of ["room", "near", "far"] as const)
      for (const initialAlgo of ["lao", "ilao"] as const) expect(leftovers(visible(createElement(LaoExplorer, { initialSet, initialAlgo })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(LaoExplorer, { initialInit: "loose" })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(LaoTable)), keep)).toEqual([]);
  }, 60000);
});

describe("Bounded RTDP in Chinese mode", () => {
  it("leaves no English outside the kept terms", () => {
    const keep = new Set(["Bounded", "RTDP", "McMahan", "Likhachev", "Gordon", "real", "time", "dynamic", "programming", "with", "monotone", "upper", "bounds", "and", "performance", "guarantees", "ICML", "LAO", "VU", "VL", "V", "P", "y", "s0", "start", "G", "S"]);
    const intro = visible(createElement(BrtdpLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("有界 RTDP（Bounded RTDP）");
    for (const initialSet of ["room", "near", "far"] as const) expect(leftovers(visible(createElement(BrtdpExplorer, { initialSet })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(BrtdpExplorer, { initialInit: "loose", initialTau: 2 })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(BrtdpTable)), keep)).toEqual([]);
  }, 120000);
});
