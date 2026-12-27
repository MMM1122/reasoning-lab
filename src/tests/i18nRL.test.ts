import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { leftovers, visible } from "./zhRender";
import { CliffLab, CliffResults } from "@/labs/reinforcement/CliffLab";
import { cliffComparison } from "@/lib/algorithms/rl";

// render in Chinese: the server snapshot of a zustand store is its initial state, so the language is mocked instead
vi.mock("@/store/settings", () => ({ useSettings: (sel: (s: { lang: string }) => unknown) => sel({ lang: "zh" }) }));

/** algorithm names that stay as they are in Chinese text */
const ALLOWED = new Set(["Q", "learning", "SARSA"]);

describe("the cliff comparison in Chinese mode", () => {
  it("the introduction, prediction and results leave no English outside the algorithm names", () => {
    const intro = visible(createElement(CliffLab));
    expect(leftovers(intro, ALLOWED)).toEqual([]);
    expect(intro).toContain("悬崖行走");
    const { m, q, sarsa } = cliffComparison(1, 500, 0.1, 0.5);
    const results = visible(createElement(CliffResults, { m, q, sarsa }));
    expect(leftovers(results, ALLOWED)).toEqual([]);
    expect(results).toContain(`SARSA 的贪婪路径：${sarsa.path.length - 1} 步`);
    expect(results).toContain("最后 100 回合奖励");
  });
});
