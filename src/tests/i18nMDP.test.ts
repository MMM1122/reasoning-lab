import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { leftovers, visible } from "./zhRender";
import { SweepCostView, SweepCosts } from "@/labs/mdp/SweepCosts";
import { presetMDP, sweepCosts } from "@/lib/algorithms/mdp";

// render in Chinese: the server snapshot of a zustand store is its initial state, so the language is mocked instead
vi.mock("@/store/settings", () => ({ useSettings: (sel: (s: { lang: string }) => unknown) => sel({ lang: "zh" }) }));

describe("the cost of solving an MDP, in Chinese mode", () => {
  it("the introduction, prediction and both tables leave no English", () => {
    const intro = visible(createElement(SweepCosts));
    expect(leftovers(intro, new Set())).toEqual([]);
    expect(intro).toContain("修正策略迭代（modified policy iteration）");
    for (const name of ["classic", "riskyShortcut"] as const) {
      const view = visible(createElement(SweepCostView, { rep: sweepCosts(presetMDP(name)) }));
      expect(leftovers(view, new Set())).toEqual([]);
    }
    const classic = visible(createElement(SweepCostView, { rep: sweepCosts(presetMDP("classic")) }));
    expect(classic).toContain("这里最好的顺序需要 15 次扫描，同步版本需要 21 次");
    const risky = visible(createElement(SweepCostView, { rep: sweepCosts(presetMDP("riskyShortcut")) }));
    expect(risky).toContain("这里两种原地顺序都不比同步值迭代（86 次）需要更少的扫描");
  }, 60000);
});
