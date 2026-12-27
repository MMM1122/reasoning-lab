import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { leftovers, visible } from "./zhRender";
import { CliffLab, CliffResults, CliffSweepView } from "@/labs/reinforcement/CliffLab";
import { cliffComparison, cliffSweep } from "@/lib/algorithms/rl";

// render in Chinese: the server snapshot of a zustand store is its initial state, so the language is mocked instead
vi.mock("@/store/settings", () => ({ useSettings: (sel: (s: { lang: string }) => unknown) => sel({ lang: "zh" }) }));

/** algorithm names that stay as they are in Chinese text */
const ALLOWED = new Set(["Q", "learning", "SARSA"]);

describe("the cliff comparison in Chinese mode", () => {
  it("the introduction, prediction and results leave no English outside the algorithm names", () => {
    const intro = visible(createElement(CliffLab));
    expect(leftovers(intro, ALLOWED)).toEqual([]);
    expect(intro).toContain("悬崖行走");
    const { m, q, sarsa, expected } = cliffComparison(1, 500, 0.1, 0.5);
    const results = visible(createElement(CliffResults, { m, q, sarsa, expected, epsilon: 0.1, decay: false }));
    expect(leftovers(results, ALLOWED)).toEqual([]);
    expect(results).toContain(`SARSA 的贪婪路径：${sarsa.path.length - 1} 步`);
    expect(results).toContain("期望 SARSA 的贪婪路径：11 步");
    expect(results).toContain("最后 100 回合奖励");
    // the note on ε falling to 0, and the sweep over ε
    const d = cliffComparison(1, 500, 0.1, 0.5, true);
    const decayed = visible(createElement(CliffResults, { m: d.m, q: d.q, sarsa: d.sarsa, expected: d.expected, epsilon: 0.1, decay: true }));
    expect(leftovers(decayed, ALLOWED)).toEqual([]);
    expect(decayed).toContain("500 个回合后 SARSA 的贪婪路径仍是 13 步");
    const sweep = visible(createElement(CliffSweepView, { rows: cliffSweep(1) }));
    expect(leftovers(sweep, ALLOWED)).toEqual([]);
    expect(sweep).toContain("-20.5 ★");
  });
});
