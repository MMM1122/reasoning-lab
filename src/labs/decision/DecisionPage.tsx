"use client";
import { ScopeNote, TopicPapers } from "@/components/learning/ReadingDesk";
import { useT } from "@/hooks/useT";
import { Callout, FailureList, ModuleHeader, RepresentationTable, Section, SectionNav } from "@/components/learning/Section";
import { Equation } from "@/components/mathematics/Equation";
import { Predict } from "@/components/learning/Predict";
import { Practice } from "@/components/assessment/Practice";
import { DecisionLab } from "./DecisionLab";
import { InfoValue } from "./InfoValue";
import { StandardGamble } from "./StandardGamble";
import { ProspectLab } from "./ProspectLab";
import { DecisionNetwork } from "./DecisionNetwork";
import { ControlLab } from "./ControlLab";
import { MautLab } from "./MautLab";
import { DominanceLab } from "./DominanceLab";
import { ScoringRulesLab } from "./ScoringRulesLab";
import { SensitivityLab } from "./SensitivityLab";
import { IgnoranceLab } from "./IgnoranceLab";
import { VoiSequenceLab } from "./VoiSequenceLab";
import { DECISION_PRESETS, bestAction } from "@/lib/algorithms/decision";

export function DecisionPage() {
  const { t } = useT();
  const neutral = bestAction(DECISION_PRESETS.investment, "neutral").index;
  const averse = bestAction(DECISION_PRESETS.investment, "averse", 30).index;
  const acts = DECISION_PRESETS.investment.actions;
  return (
    <article>
      <ModuleHeader
        kicker={t("III · Decision & Learning · Laboratory 07", "III · 决策与学习 · 实验室 07")}
        title={t("Decision Theory Laboratory", "决策论实验室 (Decision Theory)")}
        subtitle={t("Beliefs (probabilities) and preferences (utilities) combine into a single rule for acting: maximise expected utility.", "信念（概率）与偏好（效用）结合为一条行动规则：最大化期望效用。")}
      />
      <ScopeNote topic="decision" />
      <SectionNav ids={["motivation", "representation", "math", "experiment", "predict", "failure", "practice", "research"]} />
      <Section id="motivation">
        <p>
          {t(
            "Bayesian networks tell an agent what to believe. They do not tell it what to do. Choosing an action requires weighing how likely each outcome is against how much each outcome matters — and two agents with the same beliefs can rationally choose differently if their preferences differ.",
            "贝叶斯网络告诉智能体该相信什么，但不告诉它该做什么。选择动作需要权衡每个结果的可能性与其重要程度——信念相同的两个智能体，若偏好不同，也可以理性地做出不同选择。",
          )}
        </p>
        <p>{t("“Pick the most likely outcome” ignores stakes; “pick the best possible outcome” ignores probability. Expected utility combines both.", "“选最可能的结果”忽略了得失大小；“选最好的可能结果”忽略了概率。期望效用把两者结合。")}</p>
      </Section>
      <Section id="representation">
        <RepresentationTable
          rows={[
            { k: t("Input", "输入"), v: t("Actions a, mutually exclusive states s with probabilities P(s), outcomes x(a,s), and a utility function U.", "动作 a、互斥状态 s 及其概率 P(s)、结果 x(a,s) 和效用函数 U。") },
            { k: t("Output", "输出"), v: t("The action maximising expected utility, and the value of information.", "最大化期望效用的动作，以及信息价值。") },
            { k: t("Assumptions", "假设"), v: t("The state does not depend on the action chosen; probabilities are known; preferences satisfy the von Neumann–Morgenstern axioms.", "状态不依赖所选动作；概率已知；偏好满足冯·诺依曼–摩根斯坦公理。") },
            { k: t("Objective", "目标"), v: t("max_a EU(a).", "max_a EU(a)。") },
          ]}
        />
      </Section>
      <Section id="math">
        <Equation
          tex="EU(a) = \sum_{s} P(s)\, U\big(x(a,s)\big) \qquad a^* = \arg\max_a EU(a)"
          symbols={[
            { symbol: "P(s)", meaning: t("probability of state s (beliefs)", "状态 s 的概率（信念）") },
            { symbol: "x(a,s)", meaning: t("outcome (e.g. money) of action a if s is true", "若 s 为真，动作 a 的结果（如金钱）") },
            { symbol: "U(x)", meaning: t("utility: how much the agent values outcome x (preferences)", "效用：智能体对结果 x 的看重程度（偏好）") },
          ]}
        />
        <p>
          <strong>{t("Numerical example", "数值示例")}</strong>{" "}
          {t("Investment preset, risk-neutral: EU(Stocks) = 0.3·120 + 0.5·30 + 0.2·(−80) = 36 + 15 − 16 = 35; EU(Bonds) = 0.3·40 + 0.5·25 + 0.2·10 = 26.5; EU(Savings) = 10. Stocks win — unless the agent is risk-averse.", "投资预设，风险中性：EU(股票) = 0.3·120 + 0.5·30 + 0.2·(−80) = 36 + 15 − 16 = 35；EU(债券) = 0.3·40 + 0.5·25 + 0.2·10 = 26.5；EU(储蓄) = 10。股票胜出——除非智能体风险厌恶。")}
        </p>
        <Equation
          tex="\mathrm{EVPI} = \sum_s P(s) \max_a U(x(a,s)) \;-\; \max_a \sum_s P(s)\, U(x(a,s))"
          symbols={[{ symbol: "\\mathrm{EVPI}", meaning: t("expected value of perfect information: choose after seeing s, minus choose before", "完全信息期望价值：看到 s 后再选，减去事先就选") }]}
        />
        <Callout kind="established">{t("EVPI ≥ 0 always: knowing s can never hurt, since you could ignore it. It equals 0 exactly when the same action is best in every state.", "EVPI 总是 ≥ 0：知道 s 不会有害，因为你可以忽略它。当同一动作在所有状态下都最优时，EVPI 恰好为 0。")}</Callout>
        <Callout kind="derived">{t("Risk aversion is curvature: a concave U makes a sure 50 worth more than a 50/50 gamble on 0 or 100, because U(50) > ½U(0) + ½U(100) (Jensen's inequality).", "风险厌恶就是曲率：凹的 U 使确定的 50 比 0 或 100 各半的赌局更有价值，因为 U(50) > ½U(0) + ½U(100)（詹森不等式）。")}</Callout>
      </Section>
      <Section id="experiment" title={t("D–E · Decision Table, Tree and Sensitivity", "D–E · 决策表、决策树与敏感性")}>
        <DecisionLab />
        <InfoValue />
        <StandardGamble />
        <ProspectLab />
        <DominanceLab />
        <ScoringRulesLab />
        <DecisionNetwork />
        <ControlLab />
        <VoiSequenceLab />
        <MautLab />
        <SensitivityLab />
        <IgnoranceLab />
      </Section>
      <Section id="predict">
        <Predict
          question={{ en: "Investment preset. A strongly risk-averse agent (k = 30). Which action does it choose?", zh: "投资预设。强风险厌恶的智能体（k = 30）选择哪个动作？" }}
          options={acts.map((a) => ({ en: a, zh: a }))}
          answer={averse}
          explanation={{ en: `It picks ${acts[averse]} (risk-neutral picks ${acts[neutral]}). The −80 recession loss weighs far more under a concave utility.`, zh: `它选 ${acts[averse]}（风险中性选 ${acts[neutral]}）。在凹效用下，衰退时 −80 的损失权重大得多。` }}
        />
      </Section>
      <Section id="failure">
        <FailureList
          items={[
            { q: t("When does expected utility mislead?", "期望效用何时误导？"), a: t("When probabilities are wrong or unknown (ambiguity), when actions influence the states, or when outcomes are not captured by a single number.", "当概率错误或未知（模糊性）、动作影响状态，或结果无法用单个数字概括时。") },
            { q: t("Assumptions", "假设"), a: t("Necessary: comparable outcomes and probabilistic beliefs. Sufficient (for EU representation): the vNM axioms — completeness, transitivity, continuity, independence.", "必要：结果可比较且信念为概率。充分（EU 表示）：vNM 公理——完备性、传递性、连续性、独立性。") },
            { q: t("Common misconceptions", "常见误解"), a: t("“Expected value = what you will get.” It is a long-run average; a single draw can be very different. “Risk aversion is irrational.” It is a preference encoded in U.", "“期望值就是你会得到的。”它是长期平均；单次结果可能非常不同。“风险厌恶不理性。”它是编码在 U 中的偏好。") },
          ]}
        />
      </Section>
      <Section id="practice">
        <Practice module="decision" limit={5} />
      </Section>
      <Section id="research" title={t("Further reading · Research extensions", "课外拓展 · 论文与研究问题")}>
        <TopicPapers topic="decision" />
        <Callout kind="speculative">{t("Meta-reasoning can be framed as a decision about computation: is the expected improvement in decision quality from thinking longer worth its cost? This is the value of computation, an analogue of EVPI for deliberation.", "元推理可以表述为关于计算的决策：多思考带来的决策质量期望提升是否值得其代价？这就是计算价值，是 EVPI 在深思上的类比。")}</Callout>
      </Section>
    </article>
  );
}
