import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { leftovers, visible } from "./zhRender";
import { DominanceLab, ElimView, FictitiousView, RegretView } from "@/labs/multi-agent/DominanceLab";
import { GAMES_3X3, iteratedElimination } from "@/lib/algorithms/games";

// render in Chinese: the server snapshot of a zustand store is its initial state, so the language is mocked instead
vi.mock("@/store/settings", () => ({ useSettings: (sel: (s: { lang: string }) => unknown) => sel({ lang: "zh" }) }));

describe("dominance and fictitious play in Chinese mode", () => {
  it("the introduction, predictions, elimination steps and chart leave no English outside the action names in parentheses", () => {
    const intro = visible(createElement(DominanceLab));
    expect(leftovers(intro, new Set())).toEqual([]);
    expect(intro).toContain("虚拟博弈（fictitious play）");
    const e = iteratedElimination(GAMES_3X3.solvable);
    const steps = visible(createElement(ElimView, { g: GAMES_3X3.solvable, steps: e.steps, shown: e.steps.length }));
    expect(leftovers(steps, new Set())).toEqual([]);
    expect(steps).toContain("列玩家：右（Right）在剩下的每一行下都胜过中（Centre）");
    const none = visible(createElement(ElimView, { g: GAMES_3X3.rps, steps: [], shown: 0 }));
    expect(leftovers(none, new Set())).toEqual([]);
    expect(none).toContain("没有动作是严格劣势的");
    const fp = visible(createElement(FictitiousView, { id: "cyclic" }));
    expect(leftovers(fp, new Set())).toEqual([]);
    expect(fp).toContain("5,000 轮后 0.191");
    expect(intro).toContain("遗憾匹配（regret matching）");
    const rm = visible(createElement(RegretView, { id: "pennies" }));
    expect(leftovers(rm, new Set())).toEqual([]);
    expect(rm).toContain("行 正面（Heads）、反面（Tails）");
  });
});
