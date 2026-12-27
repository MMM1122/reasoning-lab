"use client";
import { ScopeNote, TopicPapers } from "@/components/learning/ReadingDesk";
import { useT } from "@/hooks/useT";
import { Callout, FailureList, ModuleHeader, RepresentationTable, Section, SectionNav } from "@/components/learning/Section";
import { Equation } from "@/components/mathematics/Equation";
import { Predict } from "@/components/learning/Predict";
import { Practice } from "@/components/assessment/Practice";
import { GamesTabs } from "./GamesLab";
import { GAMES, pureNash } from "@/lib/algorithms/games";

export function GamesPage() {
  const { t } = useT();
  const stag = pureNash(GAMES.stag).length;
  return (
    <article>
      <ModuleHeader
        kicker={t("III · Decision & Learning · Laboratory 10", "III · 决策与学习 · 实验室 10")}
        title={t("Multi-Agent Laboratory", "多智能体实验室 (Multi-Agent Systems)")}
        subtitle={t("When the outcome depends on what other agents do, and they are reasoning about you too, “the best action” becomes “the best response”.", "当结果取决于其他智能体的行动，而他们也在推理你时，“最佳动作”就变成了“最佳回应”。")}
      />
      <ScopeNote topic="multi-agent" />
      <SectionNav ids={["motivation", "representation", "math", "experiment", "predict", "failure", "practice", "research"]} />
      <Section id="motivation">
        <p>{t("Decision theory treats uncertainty as nature: indifferent to your choice. Other agents are not indifferent — they adapt. A probability distribution over their actions is no longer given; it must be consistent with their own rational reasoning about you.", "决策论把不确定性当作“自然”：对你的选择漠不关心。其他智能体则不然——它们会适应。对其行动的概率分布不再是给定的；它必须与它们对你的理性推理相一致。")}</p>
      </Section>
      <Section id="representation">
        <RepresentationTable
          rows={[
            { k: t("Input", "输入"), v: t("Players, their actions, and a payoff for every player in every action profile (matrix); or a game tree with leaf utilities.", "玩家、他们的动作，以及每个动作组合下每个玩家的收益（矩阵）；或带叶子效用的博弈树。") },
            { k: t("Output", "输出"), v: t("Equilibria (stable profiles), dominant strategies, Pareto-efficient outcomes; or the minimax value and move.", "均衡（稳定的组合）、占优策略、帕累托有效结果；或极小极大值与走法。") },
            { k: t("Assumptions", "假设"), v: t("Players are rational and know the game (common knowledge). Normal form: simultaneous moves. Trees: zero-sum, alternating, perfect information.", "玩家理性且了解博弈（共同知识）。标准型：同时行动。博弈树：零和、轮流、完美信息。") },
            { k: t("Objective", "目标"), v: t("Each player maximises its own payoff given the others' strategies.", "每个玩家在给定他人策略下最大化自身收益。") },
          ]}
        />
      </Section>
      <Section id="math">
        <Equation
          tex="(a_1^*, a_2^*) \text{ is a Nash equilibrium} \iff u_1(a_1^*, a_2^*) \ge u_1(a_1, a_2^*)\;\forall a_1 \;\text{ and }\; u_2(a_1^*, a_2^*) \ge u_2(a_1^*, a_2)\;\forall a_2"
          symbols={[
            { symbol: "u_i", meaning: t("payoff of player i", "玩家 i 的收益") },
            { symbol: "a_i^*", meaning: t("player i's equilibrium action: a best response to the other's", "玩家 i 的均衡动作：对对方的最佳回应") },
          ]}
        />
        <p>{t("Algorithm (pure equilibria): for each column, mark the row player's best responses; for each row, mark the column player's; cells marked twice are equilibria. The lab does exactly this.", "算法（纯均衡）：对每一列标出行玩家的最佳回应；对每一行标出列玩家的最佳回应；被标两次的格子就是均衡。实验正是这样做的。")}</p>
        <p>
          <strong>{t("Example", "示例")}</strong> {t("Prisoner's Dilemma: if Column cooperates, Row gets 3 (C) vs 5 (D); if Column defects, 0 vs 1. Defect is better either way, so it is dominant; by symmetry (D, D) is the unique equilibrium with payoff (1, 1), even though (C, C) gives (3, 3).", "囚徒困境：若列合作，行得 3（合作）对 5（背叛）；若列背叛，0 对 1。无论如何背叛都更好，所以它是占优策略；由对称性 (D, D) 是唯一均衡，收益 (1, 1)，尽管 (C, C) 给出 (3, 3)。")}
        </p>
        <Equation tex="V(n) = \begin{cases} u(n) & n \text{ leaf} \\ \max_{c} V(c) & n \text{ MAX} \\ \min_{c} V(c) & n \text{ MIN} \end{cases}" symbols={[{ symbol: "V(n)", meaning: t("minimax value: payoff to MAX if both play optimally from n", "极小极大值：双方从 n 起都最优时 MAX 的收益") }]} />
        <Callout kind="established">{t("Alpha-beta keeps α (best value MAX can guarantee so far) and β (best for MIN). When α ≥ β at a node, no remaining child can affect the root decision, so they are skipped. The root value is identical to minimax; with perfect ordering, the nodes examined drop from O(bᵈ) to O(b^{d/2}).", "Alpha-beta 维护 α（MAX 目前能保证的最佳值）与 β（MIN 的最佳值）。当某节点 α ≥ β 时，剩余子节点不可能影响根决策，因此跳过。根值与极小极大相同；在完美排序下，检查的节点从 O(bᵈ) 降到 O(b^{d/2})。")}</Callout>
      </Section>
      <Section id="experiment" title={t("D–E · Games Explorer", "D–E · 博弈探索器")}>
        <GamesTabs />
      </Section>
      <Section id="predict">
        <Predict
          question={{ en: "How many pure-strategy Nash equilibria does the Stag Hunt have?", zh: "猎鹿博弈有几个纯策略纳什均衡？" }}
          options={[{ en: "0", zh: "0" }, { en: "1", zh: "1" }, { en: "2", zh: "2" }]}
          answer={stag}
          explanation={{ en: "Two: (Stag, Stag) is payoff-dominant, (Hare, Hare) is safer (risk-dominant). Equilibrium analysis alone does not say which one agents will coordinate on.", zh: "两个：(鹿, 鹿) 收益占优，(兔, 兔) 更安全（风险占优）。仅靠均衡分析无法说明智能体会协调到哪一个。" }}
        />
      </Section>
      <Section id="failure">
        <FailureList
          items={[
            { q: t("When does equilibrium analysis fail to predict behaviour?", "均衡分析何时无法预测行为？"), a: t("Multiple equilibria (coordination), bounded rationality, players who don't know the payoffs, or repeated interaction where reputation matters.", "多重均衡（协调）、有限理性、不知道收益的玩家，或声誉重要的重复互动。") },
            { q: t("When is minimax wrong?", "极小极大何时不对？"), a: t("When the opponent is not optimal (it may be too cautious), the game is not zero-sum, or the tree is cut off and leaf values are only heuristic estimates.", "当对手不最优（它可能过于谨慎）、博弈非零和，或树被截断而叶值只是启发式估计时。") },
            { q: t("Misconceptions", "误解"), a: t("“Nash equilibria are good outcomes.” They are stable, not necessarily efficient. “Every game has a pure equilibrium.” Matching Pennies has none.", "“纳什均衡是好结果。”它们是稳定的，不一定有效。“每个博弈都有纯均衡。”猜硬币就没有。") },
          ]}
        />
      </Section>
      <Section id="practice">
        <Practice module="multi-agent" limit={5} />
      </Section>
      <Section id="research" title={t("Further reading · Research extensions", "课外拓展 · 论文与研究问题")}>
        <TopicPapers topic="multi-agent" />
        <Callout kind="speculative">{t("Agents that model other agents' reasoning face a regress: I think that you think that I think… Level-k models cut this off at a fixed depth. When to stop modelling others is itself a meta-reasoning decision.", "建模他人推理的智能体面临无穷回归：我认为你认为我认为……Level-k 模型在固定深度截断。何时停止建模他人本身就是一个元推理决策。")}</Callout>
      </Section>
    </article>
  );
}
