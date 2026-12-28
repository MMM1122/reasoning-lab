import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { leftovers, visible } from "./zhRender";
import { AgentBatch, BatchTable, SlipChart } from "@/labs/agents/AgentBatch";
import { agentBatch, BATCH_SEEDS, BATCH_SETTINGS, slipSweep } from "@/lib/algorithms/agents";
import { AccuracyChart, BeliefView, Localization } from "@/labs/agents/Localization";
import { localizeRun } from "@/lib/algorithms/localize";

// render in Chinese: the server snapshot of a zustand store is its initial state, so the language is mocked instead
vi.mock("@/store/settings", () => ({ useSettings: (sel: (s: { lang: string }) => unknown) => sel({ lang: "zh" }) }));

describe("the agent batch comparison in Chinese mode", () => {
  it("the introduction, predictions, table and chart caption leave no English outside parentheses", () => {
    const lab = visible(createElement(AgentBatch));
    expect(leftovers(lab, new Set())).toEqual([]);
    expect(lab).toContain("不到三分之一");
    const rows = BATCH_SETTINGS.map((s) => ({ id: s.id, cells: agentBatch(s, BATCH_SEEDS) }));
    const table = visible(createElement(BatchTable, { rows }));
    expect(leftovers(table, new Set())).toEqual([]);
    expect(table).toContain("简单反射智能体只能看到周围两格时完成 30 个中的 8 个");
    const chart = visible(createElement(SlipChart, { points: slipSweep() }));
    expect(leftovers(chart, new Set())).toEqual([]);
    expect(chart).toContain("基于目标的智能体到达 27 次，基于效用的智能体 26 次");
  }, 120000);
});

describe("the localisation lab in Chinese mode", () => {
  it("the introduction, prediction, belief view and chart caption leave no English outside parentheses", () => {
    const intro = visible(createElement(Localization));
    expect(leftovers(intro, new Set())).toEqual([]);
    expect(intro).toContain("直方图滤波");
    const run = localizeRun(1);
    const tie = visible(createElement(BeliefView, { step: run[0] }));
    expect(leftovers(tie, new Set())).toEqual([]);
    expect(tie).toContain("有 9 个格子并列最可能");
    const one = visible(createElement(BeliefView, { step: run[14] }));
    expect(leftovers(one, new Set())).toEqual([]);
    expect(one).toContain("它认为最可能的格子是第 11 格，信念为 0.70，正是正确的那格");
    const chart = visible(createElement(AccuracyChart));
    expect(leftovers(chart, new Set())).toEqual([]);
    expect(chart).toContain("14.5%、40.5% 和 76.5%");
  }, 60000);
});
