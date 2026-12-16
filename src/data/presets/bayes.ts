import type { Bi } from "@/hooks/useT";
import { makeNode, type BayesNet } from "@/lib/algorithms/bayes";

export interface BNPreset {
  id: string;
  title: Bi;
  lesson: Bi;
  net: BayesNet;
  query: string;
  evidence: Record<string, boolean>;
  names?: Record<string, Bi>;
}

export const BN_PRESETS: BNPreset[] = [
  {
    id: "burglary",
    title: { en: "Burglary alarm (explaining away)", zh: "盗窃警报（解释消除）" },
    lesson: {
      en: "Set Alarm = true and note P(Burglary). Then also set Earthquake = true: the earthquake explains the alarm, so burglary becomes less likely, even though burglaries and earthquakes are independent a priori.",
      zh: "设 Alarm = 真，记下 P(Burglary)。再设 Earthquake = 真：地震解释了警报，因此盗窃变得不太可能，尽管盗窃与地震先验上相互独立。",
    },
    net: {
      nodes: [
        makeNode("Burglary", [], [0.001], 22, 12),
        makeNode("Earthquake", [], [0.002], 78, 12),
        makeNode("Alarm", ["Burglary", "Earthquake"], [0.001, 0.29, 0.94, 0.95], 50, 32),
        makeNode("JohnCalls", ["Alarm"], [0.05, 0.9], 24, 52),
        makeNode("MaryCalls", ["Alarm"], [0.01, 0.7], 76, 52),
      ],
    },
    query: "Burglary",
    evidence: { JohnCalls: true, MaryCalls: true },
  },
  {
    id: "medical",
    title: { en: "Medical diagnosis", zh: "医学诊断" },
    lesson: {
      en: "Edit the CPTs: P(Disease) is the prevalence; P(Test | Disease) the sensitivity; P(Test | ¬Disease) the false-positive rate. Observe how the posterior after a positive test depends heavily on prevalence. A second, independent test can be added as evidence.",
      zh: "编辑 CPT：P(Disease) 为患病率；P(Test | Disease) 为灵敏度；P(Test | ¬Disease) 为假阳性率。观察阳性后的后验如何强烈依赖患病率。还可以把第二个独立检测作为证据。",
    },
    net: {
      nodes: [makeNode("Disease", [], [0.01], 50, 12), makeNode("Test1", ["Disease"], [0.05, 0.9], 28, 44), makeNode("Test2", ["Disease"], [0.05, 0.9], 72, 44)],
    },
    query: "Disease",
    evidence: { Test1: true },
  },
  {
    id: "credit",
    title: { en: "Credit risk (synthetic data)", zh: "信用风险（合成数据）" },
    lesson: {
      en: "Entirely synthetic numbers for teaching. Compare the default probability for different evidence: an unstable income alone, a risk alert alone, or a strong economy that explains away part of the debt burden.",
      zh: "完全为教学合成的数值。比较不同证据下的违约概率：仅收入不稳定、仅风险警报，或强劲经济在一定程度上解释了债务负担。",
    },
    net: {
      nodes: [
        makeNode("Economy", [], [0.7], 22, 10), // true = good economy
        makeNode("IncomeStable", ["Economy"], [0.6, 0.85], 22, 34),
        makeNode("DebtBurden", ["Economy"], [0.45, 0.25], 62, 12), // true = high debt
        makeNode("Default", ["IncomeStable", "DebtBurden"], [0.25, 0.55, 0.03, 0.15], 50, 52),
        makeNode("RiskAlert", ["Default"], [0.08, 0.75], 84, 44),
      ],
    },
    query: "Default",
    evidence: { RiskAlert: true },
  },
  {
    id: "chain",
    title: { en: "Chain: X → Y → Z", zh: "链：X → Y → Z" },
    lesson: { en: "Information flows from X to Z through Y. Observe Y and the flow is blocked: P(Z | X, Y) = P(Z | Y).", zh: "信息经 Y 从 X 流向 Z。观察 Y 后信息流被阻断：P(Z | X, Y) = P(Z | Y)。" },
    net: { nodes: [makeNode("X", [], [0.3], 18, 30), makeNode("Y", ["X"], [0.2, 0.9], 50, 30), makeNode("Z", ["Y"], [0.1, 0.8], 82, 30)] },
    query: "Z",
    evidence: { X: true },
  },
  {
    id: "fork",
    title: { en: "Fork: X ← Y → Z", zh: "叉：X ← Y → Z" },
    lesson: { en: "A common cause makes X and Z dependent. Observing the cause Y makes them independent.", zh: "共同原因使 X 与 Z 相关。观察原因 Y 后它们变得独立。" },
    net: { nodes: [makeNode("Y", [], [0.4], 50, 12), makeNode("X", ["Y"], [0.1, 0.8], 22, 46), makeNode("Z", ["Y"], [0.2, 0.9], 78, 46)] },
    query: "Z",
    evidence: { X: true },
  },
  {
    id: "collider",
    title: { en: "Collider: X → Y ← Z", zh: "对撞：X → Y ← Z" },
    lesson: { en: "X and Z are independent until their common effect Y (or a descendant of it) is observed. Then they become dependent.", zh: "X 与 Z 在其共同结果 Y（或其后代）被观察之前相互独立；之后它们变得相关。" },
    net: { nodes: [makeNode("X", [], [0.3], 22, 12), makeNode("Z", [], [0.3], 78, 12), makeNode("Y", ["X", "Z"], [0.05, 0.8, 0.8, 0.95], 50, 46)] },
    query: "Z",
    evidence: { X: true },
  },
];
