import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { leftovers, visible } from "./zhRender";
import { EvsiChart, InfoValue, InfoValueView } from "@/labs/decision/InfoValue";
import { AllaisBlock, AllaisView, GambleView, StandardGamble, AVERSE_PS } from "@/labs/decision/StandardGamble";
import { DECISION_PRESETS, elicitedUtility, sampleInformation } from "@/lib/algorithms/decision";

// render in Chinese: the server snapshot of a zustand store is its initial state, so the language is mocked instead
vi.mock("@/store/settings", () => ({ useSettings: (sel: (s: { lang: string }) => unknown) => sel({ lang: "zh" }) }));

const ALLOWED = new Set(["EVPI", "EVSI", "EU"]);

describe("the value of an imperfect test, in Chinese mode", () => {
  it("the introduction, prediction, table and chart leave no English outside the kept terms", () => {
    const intro = visible(createElement(InfoValue));
    expect(leftovers(intro, ALLOWED)).toEqual([]);
    expect(intro).toContain("样本信息期望值（EVSI）");
    const view = visible(createElement(InfoValueView, { id: "information", info: sampleInformation(DECISION_PRESETS.information, 0.8, 0.8) }));
    expect(leftovers(view, ALLOWED)).toEqual([]);
    expect(view).toContain("立即发布（Launch now）");
    expect(view).toContain("EVSI = 10.00，EVPI = 20.00");
    const same = visible(createElement(InfoValueView, { id: "medical", info: sampleInformation(DECISION_PRESETS.medical, 0.6, 0.6) }));
    expect(leftovers(same, ALLOWED)).toEqual([]);
    expect(same).toContain("两种结果导向同一个动作");
    const chart = visible(createElement(EvsiChart, { id: "information" }));
    expect(leftovers(chart, ALLOWED)).toEqual([]);
    expect(chart).toContain("准确度超过 0.600 之前 EVSI 恰好为 0");
  });
  it("the standard gamble and the Allais choices leave no English outside the kept terms", () => {
    const intro = visible(createElement(StandardGamble));
    expect(leftovers(intro, ALLOWED)).toEqual([]);
    expect(intro).toContain("标准博彩（standard gamble）");
    const view = visible(createElement(GambleView, { e: elicitedUtility(DECISION_PRESETS.investment, AVERSE_PS) }));
    expect(leftovers(view, ALLOWED)).toEqual([]);
    expect(view).toContain("因此选择债券（Bonds）");
    const odd = visible(createElement(GambleView, { e: elicitedUtility(DECISION_PRESETS.investment, [0.5, 0.4, 0.55, 0.6]) }));
    expect(leftovers(odd, ALLOWED)).toEqual([]);
    expect(odd).toContain("更喜欢少拿钱");
    const allais = visible(createElement(AllaisBlock));
    expect(leftovers(allais, ALLOWED)).toEqual([]);
    expect(allais).toContain("阿莱悖论（Allais paradox）");
    const av = visible(createElement(AllaisView, { u1: 0.95 }));
    expect(leftovers(av, ALLOWED)).toEqual([]);
    expect(av).toContain("选择为 1A 和 2A");
  });
});
