import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { leftovers, visible } from "./zhRender";
import { CutsetTable, TreeCspLab, TreeStepView } from "@/labs/constraints/TreeCspLab";
import { cutsetComparison, solveTree, TREE_PROBLEMS } from "@/lib/algorithms/cspTree";

// render in Chinese: the server snapshot of a zustand store is its initial state, so the language is mocked instead
vi.mock("@/store/settings", () => ({ useSettings: (sel: (s: { lang: string }) => unknown) => sel({ lang: "zh" }) }));

// variable names are the problem's own identifiers
const VARS = new Set(["WA", "NT", "SA", "NSW"]);

describe("tree-structured CSPs in Chinese mode", () => {
  it("the lab, every step of the tree traces and the cutset table leave no English outside parentheses", () => {
    expect(leftovers(visible(createElement(TreeCspLab)), VARS)).toEqual([]);
    for (const id of ["chain", "noSA"] as const) {
      const csp = TREE_PROBLEMS[id].make();
      const res = solveTree(csp, TREE_PROBLEMS[id].root);
      for (let k = 0; k <= res.steps.length; k++) expect(leftovers(visible(createElement(TreeStepView, { csp, res, shown: k })), VARS)).toEqual([]);
    }
    const csp = TREE_PROBLEMS.noSA.make();
    const res = solveTree(csp, "WA");
    expect(visible(createElement(TreeStepView, { csp, res, shown: res.steps.length }))).toContain("赋值 T = 红（red）");
    const table = visible(createElement(CutsetTable, { rows: cutsetComparison() }));
    expect(leftovers(table, VARS)).toEqual([]);
    expect(table).toContain("最差的一种要 179 次检查");
  }, 60000);
});
