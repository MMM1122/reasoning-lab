import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { leftovers, visible } from "./zhRender";
import { DominanceLab, ElimView, FictitiousView, RegretView } from "@/labs/multi-agent/DominanceLab";
import { buildTree, EXPECTIMAX_TREES, expectimaxReport, GAMES_3X3, iteratedElimination, pdPayoffMatrix, replicator } from "@/lib/algorithms/games";
import { PayoffMatrixView, ReplicatorLab, ReplicatorView, startMix } from "@/labs/multi-agent/ReplicatorLab";
import { Expectimax, ExpectimaxView } from "@/labs/multi-agent/Expectimax";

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
  it("replicator dynamics: introduction, chart text and payoff matrix leave no English outside parentheses", () => {
    const intro = visible(createElement(ReplicatorLab));
    expect(leftovers(intro, new Set())).toEqual([]);
    expect(intro).toContain("复制者动态（replicator dynamics）");
    const M = pdPayoffMatrix();
    const v = visible(createElement(ReplicatorView, { traj: replicator(M, startMix("equal", 0), 60) }));
    expect(leftovers(v, new Set())).toEqual([]);
    expect(v).toContain("以牙还牙 0.977");
    const m = visible(createElement(PayoffMatrixView, { M }));
    expect(leftovers(m, new Set())).toEqual([]);
    expect(m).toContain("2.175");
  });
});

describe("expectimax in Chinese mode", () => {
  it("leaves no English outside parentheses except the algorithm names", () => {
    const NAMES = new Set(["minimax", "Minimax", "expectimax", "Expectimax", "MAX", "alpha", "beta"]);
    const intro = visible(createElement(Expectimax));
    expect(leftovers(intro, NAMES)).toEqual([]);
    expect(intro).toContain("机会节点（chance node）");
    for (const id of Object.keys(EXPECTIMAX_TREES) as (keyof typeof EXPECTIMAX_TREES)[]) {
      const tree = buildTree([...EXPECTIMAX_TREES[id].leaves], EXPECTIMAX_TREES[id].branching);
      const view = visible(createElement(ExpectimaxView, { tree, rep: expectimaxReport(tree) }));
      expect(leftovers(view, NAMES)).toEqual([]);
    }
    const g = buildTree([...EXPECTIMAX_TREES.gamble.leaves], 3);
    expect(visible(createElement(ExpectimaxView, { tree: g, rep: expectimaxReport(g) }))).toContain("Minimax 走左边，expectimax 走中间");
  });
});
