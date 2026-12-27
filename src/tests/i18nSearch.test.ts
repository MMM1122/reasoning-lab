import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { leftovers, visible } from "./zhRender";
import { WeightedAstar, WeightedView } from "@/labs/search/WeightedAstar";
import { GRID_PRESETS } from "@/data/presets/search";
import { weightedSweep } from "@/lib/algorithms/weightedAstar";

// render in Chinese: the server snapshot of a zustand store is its initial state, so the language is mocked instead
vi.mock("@/store/settings", () => ({ useSettings: (sel: (s: { lang: string }) => unknown) => sel({ lang: "zh" }) }));

describe("weighted A* in Chinese mode", () => {
  it("the introduction, prediction, table and caption leave no English outside parentheses", () => {
    expect(leftovers(visible(createElement(WeightedAstar)), new Set())).toEqual([]);
    for (const p of GRID_PRESETS) expect(leftovers(visible(createElement(WeightedView, { rows: weightedSweep(p.id) })), new Set())).toEqual([]);
    const mud = visible(createElement(WeightedView, { rows: weightedSweep("mud") }));
    expect(mud).toContain("扩展节点最少的是 w = 5，17 个");
    expect(mud).toContain("w 更大并不总是意味着节点更少");
  });
});
