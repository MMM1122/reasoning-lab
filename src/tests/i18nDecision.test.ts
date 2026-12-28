import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { leftovers, visible } from "./zhRender";
import { EvsiChart, InfoValue, InfoValueView } from "@/labs/decision/InfoValue";
import { AllaisBlock, AllaisView, GambleView, StandardGamble, AVERSE_PS } from "@/labs/decision/StandardGamble";
import { DECISION_PRESETS, elicitedUtility, sampleInformation } from "@/lib/algorithms/decision";
import { CostChart, DecisionNetwork, NetworkView } from "@/labs/decision/DecisionNetwork";
import { ControlExplorer, ControlLab, ControlTable } from "@/labs/decision/ControlLab";
import { VoiExplorer, VoiSequenceLab, VoiTable } from "@/labs/decision/VoiSequenceLab";
import { DominanceExplorer, DominanceLab, DominanceTable } from "@/labs/decision/DominanceLab";
import { ForecastRun, ScoreExplorer, ScoringRulesLab, ScoringTable } from "@/labs/decision/ScoringRulesLab";
import { ProspectExplorer, ProspectLab, ProspectTable } from "@/labs/decision/ProspectLab";
import { TEST_TREAT } from "@/lib/algorithms/decisionNetwork";
import { MautExplorer, MautLab, MautTable } from "@/labs/decision/MautLab";
import { SensExplorer, SensitivityLab, SensTable } from "@/labs/decision/SensitivityLab";
import { IgnoranceExplorer, IgnoranceLab, IgnoranceTable } from "@/labs/decision/IgnoranceLab";
import { IGNORANCE_KEYS } from "@/lib/algorithms/ignorance";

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

describe("the decision network in Chinese mode", () => {
  it("leaves no English outside parentheses except EU and U", () => {
    const keep = new Set([...ALLOWED]);
    const intro = visible(createElement(DecisionNetwork));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("决策网络（decision network）");
    const view = visible(createElement(NetworkView, { params: TEST_TREAT }));
    expect(leftovers(view, keep)).toEqual([]);
    expect(view).toContain("检测，阳性才治疗");
    expect(view).toContain("检测最多值 4.50");
    const chart = visible(createElement(CostChart, { params: TEST_TREAT }));
    expect(leftovers(chart, keep)).toEqual([]);
    expect(chart).toContain("两条线在成本 4.50 处相交");
  });
});

describe("multi-attribute utility in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set<string>();
    const intro = visible(createElement(MautLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("多属性效用（multi-attribute utility）");
    for (const initialWeights of [[5, 5, 5, 5], [0, 10, 0, 0], [10, 0, 0, 0]]) expect(leftovers(visible(createElement(MautExplorer, { initialWeights })), keep)).toEqual([]);
    const table = visible(createElement(MautTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("它相对所有其他选项的最大优势为 0.00");
  });
});

describe("sensitivity analysis in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set<string>();
    const intro = visible(createElement(SensitivityLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("敏感性分析（sensitivity analysis）");
    for (const initial of ["investment", "research", "medical"] as const) expect(leftovers(visible(createElement(SensExplorer, { initial })), keep)).toEqual([]);
    const ex = visible(createElement(SensExplorer, {}));
    expect(ex).toContain("达到 0.269");
    const table = visible(createElement(SensTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("91.67");
  });
});

describe("decisions without probabilities in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set<string>();
    const intro = visible(createElement(IgnoranceLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("最小最大遗憾（minimax regret）");
    for (const initialProblem of IGNORANCE_KEYS) for (const initialAlpha of [0, 0.5, 1]) expect(leftovers(visible(createElement(IgnoranceExplorer, { initialProblem, initialAlpha })), keep)).toEqual([]);
    expect(visible(createElement(IgnoranceExplorer, {}))).toContain("赫维茨准则在 α = 0.53 以下选债券，在此之上选股票。");
    const table = visible(createElement(IgnoranceTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("9/17 ≈ 0.53");
  });
});

describe("value of control in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["P"]);
    const intro = visible(createElement(ControlLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("控制价值（value of control）");
    for (const initialPrior of [0.01, 0.1, 0.5]) expect(leftovers(visible(createElement(ControlExplorer, { initialPrior })), keep)).toEqual([]);
    expect(visible(createElement(ControlExplorer))).toContain("所以控制价值为 7.500");
    const table = visible(createElement(ControlTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("两者之差总是 30 × P(患病)");
  });
});

describe("myopic value of information in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["P", "EU", "E", "N", "c", "a"]);
    const intro = visible(createElement(VoiSequenceLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("信息价值（value of information）");
    for (const [initialPrior, initialCost] of [[0.04, 1], [0.3, 1], [0.08, 0.5], [0.01, 2]]) expect(leftovers(visible(createElement(VoiExplorer, { initialPrior, initialCost })), keep)).toEqual([]);
    expect(visible(createElement(VoiExplorer))).toContain("所以短视的智能体立即停下");
    const table = visible(createElement(VoiTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("多得 1.78");
  });
});

describe("stochastic dominance in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["A", "B", "F", "x", "r", "u", "e", "E", "P", "max", "min", "F_A", "F_B"]);
    const intro = visible(createElement(DominanceLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("随机占优（stochastic dominance）");
    for (const initialPreset of ["odds", "spread", "sure40", "floor", "shifted"]) expect(leftovers(visible(createElement(DominanceExplorer, { initialPreset })), keep)).toEqual([]);
    expect(visible(createElement(DominanceExplorer, { initialPreset: "sure40" }))).toContain("互不占优");
    const table = visible(createElement(DominanceTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("一阶占优是唯一对所有风险态度都成立的结论");
  });
});

describe("proper scoring rules in Chinese mode", () => {
  it("leaves no English outside parentheses apart from formal names", () => {
    const keep = new Set(["S", "E", "Brier", "ln"]);
    const intro = visible(createElement(ScoringRulesLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("恰当评分规则（proper scoring rules）");
    for (const [initialP, initialQ] of [[0.5, 0.5], [0.7, 0.9], [0.3, 0], [0.95, 1]]) expect(leftovers(visible(createElement(ScoreExplorer, { initialP, initialQ })), keep)).toEqual([]);
    for (const initialN of [20, 100, 500]) expect(leftovers(visible(createElement(ForecastRun, { initialN, initialSeed: 7 })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(ScoringTable)), keep)).toEqual([]);
  }, 60000);
});

describe("prospect theory in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["Tversky", "Kahneman", "v", "w", "x", "p", "V"]);
    const intro = visible(createElement(ProspectLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("前景理论（prospect theory）");
    for (const initial of [{ alpha: 0.88, lambda: 2.25, gamma: 0.61 }, { alpha: 1, lambda: 1, gamma: 1 }, { alpha: 0.3, lambda: 1, gamma: 0.3 }]) expect(leftovers(visible(createElement(ProspectExplorer, { initial })), keep)).toEqual([]);
    const table = visible(createElement(ProspectTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("72 种设置中的 67 种");
  });
});
