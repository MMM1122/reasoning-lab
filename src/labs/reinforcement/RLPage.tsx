"use client";
import { ScopeNote, TopicPapers } from "@/components/learning/ReadingDesk";
import { useT } from "@/hooks/useT";
import { Callout, FailureList, ModuleHeader, RepresentationTable, Section, SectionNav } from "@/components/learning/Section";
import { Equation } from "@/components/mathematics/Equation";
import { Predict } from "@/components/learning/Predict";
import { Practice } from "@/components/assessment/Practice";
import { RLTabs } from "./RLLab";

export function RLPage() {
  const { t } = useT();
  return (
    <article>
      <ModuleHeader
        kicker={t("III · Decision & Learning · Laboratory 09", "III · 决策与学习 · 实验室 09")}
        title={t("Reinforcement Learning Laboratory", "强化学习实验室 (Reinforcement Learning)")}
        subtitle={t("What if the agent does not know P(s′|s,a) or R? It must learn from experience — and decide how much to explore to learn well.", "如果智能体不知道 P(s′|s,a) 或 R 呢？它必须从经验中学习——并决定为学好而探索多少。")}
      />
      <ScopeNote topic="reinforcement" />
      <SectionNav ids={["motivation", "representation", "math", "experiment", "predict", "failure", "practice", "research"]} />
      <Section id="motivation">
        <p>
          {t(
            "Value iteration needs the model. Real agents often only see what happens after they act. Learning from experience introduces a new dilemma that planning never faces: exploit what currently looks best, or explore to find out whether something else is better.",
            "值迭代需要模型。真实的智能体通常只能看到行动之后发生的事。从经验中学习带来了规划从未面对的新困境：利用当前看起来最好的，还是探索以弄清别的是否更好。",
          )}
        </p>
      </Section>
      <Section id="representation">
        <RepresentationTable
          rows={[
            { k: t("Input", "输入"), v: t("Bandit: k arms with unknown reward distributions. Gridworld: states and actions, but P and R unknown; the agent only receives samples (s, a, r, s′).", "老虎机：k 个奖励分布未知的臂。网格世界：状态与动作已知，但 P 与 R 未知；智能体只能得到样本 (s, a, r, s′)。") },
            { k: t("Output", "输出"), v: t("Action-value estimates Q(a) or Q(s,a), and the greedy policy they induce.", "动作价值估计 Q(a) 或 Q(s,a)，以及由此导出的贪婪策略。") },
            { k: t("State", "状态"), v: t("The learner's table of estimates and visit counts.", "学习者的估计表与访问计数。") },
            { k: t("Assumptions", "假设"), v: t("Stationary environment; tabular (no function approximation); Markov states.", "平稳环境；表格表示（无函数逼近）；马尔可夫状态。") },
            { k: t("Objective", "目标"), v: t("Bandit: maximise cumulative reward (equivalently minimise regret). Gridworld: learn Q* to act optimally.", "老虎机：最大化累计奖励（等价于最小化遗憾）。网格世界：学到 Q* 以最优行动。") },
          ]}
        />
      </Section>
      <Section id="math">
        <Equation
          tex="Q_{n+1}(a) = Q_n(a) + \frac{1}{N(a)}\big[r - Q_n(a)\big] \qquad \text{UCB1: } a_t = \arg\max_a \Big[Q(a) + c\sqrt{\tfrac{\ln t}{N(a)}}\Big]"
          symbols={[
            { symbol: "N(a)", meaning: t("number of times arm a has been pulled", "臂 a 被拉动的次数") },
            { symbol: "r", meaning: t("the reward just observed", "刚观察到的奖励") },
            { symbol: "c\\sqrt{\\ln t / N(a)}", meaning: t("exploration bonus: large for rarely tried arms, shrinks as N(a) grows", "探索奖励：很少尝试的臂较大，随 N(a) 增大而减小") },
          ]}
        />
        <p>{t("The incremental mean is just the running average rewritten: new estimate = old + step size × (error). Q-learning applies the same idea, with a target that includes the estimated future:", "增量均值只是把滑动平均改写：新估计 = 旧估计 + 步长 × 误差。Q-learning 采用同样思路，目标中包含对未来的估计：")}</p>
        <Equation
          tex="Q(s,a) \leftarrow Q(s,a) + \alpha\big[r + \gamma \max_{a'} Q(s',a') - Q(s,a)\big]"
          symbols={[
            { symbol: "\\alpha", meaning: t("learning rate: how far to move toward the target", "学习率：向目标移动的幅度") },
            { symbol: "r + \\gamma \\max_{a'} Q(s',a')", meaning: t("TD target: a one-sample estimate of the Bellman backup", "TD 目标：Bellman 备份的单样本估计") },
            { symbol: "\\gamma", meaning: t("discount factor", "折扣因子") },
          ]}
        />
        <Callout kind="established">
          {t(
            "Terminal transitions: if s′ is terminal the episode ends, so there is no future value. The target is just r. Bootstrapping from Q(s′,·) at a terminal is a common bug; this lab's implementation and tests use the correct rule.",
            "终止转移：若 s′ 为终止状态则回合结束，没有未来价值，目标就是 r。在终止状态从 Q(s′,·) 自举是常见错误；本实验的实现与测试都使用正确规则。",
          )}
        </Callout>
        <p>
          <strong>{t("Numerical example", "数值示例")}</strong>{" "}
          {t("Q(s,a) = 2, α = 0.5, r = 1, γ = 0.9, max Q(s′,·) = 4: target = 1 + 3.6 = 4.6, error = 2.6, new Q = 2 + 1.3 = 3.3.", "Q(s,a) = 2，α = 0.5，r = 1，γ = 0.9，max Q(s′,·) = 4：目标 = 1 + 3.6 = 4.6，误差 = 2.6，新 Q = 2 + 1.3 = 3.3。")}
        </p>
        <Callout kind="derived">
          {t(
            "Planning vs learning: value iteration computes Σ_{s′} P(s′|s,a)[…] exactly using the model. Q-learning replaces that sum with the single s′ that actually happened, and averages over many visits via α. Same fixed point (Q*), different information.",
            "规划与学习：值迭代用模型精确计算 Σ_{s′} P(s′|s,a)[…]。Q-learning 用实际发生的那一个 s′ 替代这个求和，并通过 α 在多次访问中取平均。相同的不动点（Q*），不同的信息来源。",
          )}
        </Callout>
      </Section>
      <Section id="experiment" title={t("D–E · Bandits and Q-learning", "D–E · 老虎机与 Q-learning")}>
        <RLTabs />
      </Section>
      <Section id="predict">
        <Predict
          question={{ en: "Bandit with arm means (0.2, 0.5, 0.9, 0.4), noise σ = 1, initial Q = 0. Which strategy will have the highest regret after 1000 steps?", zh: "老虎机臂均值 (0.2, 0.5, 0.9, 0.4)，噪声 σ = 1，初始 Q = 0。1000 步后哪种策略遗憾最高？" }}
          options={[{ en: "Greedy", zh: "贪婪" }, { en: "ε-greedy", zh: "ε-贪婪" }, { en: "UCB1", zh: "UCB1" }]}
          answer={0}
          explanation={{ en: "Greedy commits to whichever arm first gets a positive estimate and often never tries the best arm. Check the averaged regret curve.", zh: "贪婪会锁定第一个估计为正的臂，常常从不尝试最佳臂。查看平均遗憾曲线。" }}
        />
        <Predict
          question={{ en: "Q-learning with ε = 0 (no exploration) on the classic grid. Will it reliably learn the optimal policy?", zh: "在经典网格上 ε = 0（不探索）的 Q-learning。它能可靠地学到最优策略吗？" }}
          options={[{ en: "Yes", zh: "能" }, { en: "No", zh: "不能" }]}
          answer={1}
          explanation={{ en: "Q-learning's convergence guarantee needs every state–action pair visited infinitely often. Set ε = 0 and watch the amber (disagreeing) arrows remain.", zh: "Q-learning 的收敛保证要求每个状态-动作对被无限次访问。把 ε 设为 0，观察琥珀色（不一致的）箭头依然存在。" }}
        />
      </Section>
      <Section id="failure">
        <FailureList
          items={[
            { q: t("When does Q-learning fail?", "Q-learning 何时失效？"), a: t("Insufficient exploration; learning rate never decreasing in noisy environments (estimates keep fluctuating); non-Markov state; too few episodes.", "探索不足；在噪声环境中学习率不衰减（估计持续波动）；非马尔可夫状态；回合太少。") },
            { q: t("Necessary vs sufficient", "必要与充分"), a: t("Convergence to Q* (tabular): sufficient conditions are visiting all pairs infinitely often and Σα = ∞, Σα² < ∞. A constant α works in practice but only converges in a weaker sense.", "收敛到 Q*（表格）：充分条件是所有对被无限次访问，且 Σα = ∞、Σα² < ∞。常数 α 在实践中可用，但只在较弱意义上收敛。") },
            { q: t("Common misconception", "常见误解"), a: t("“Exploration is wasted reward.” Some exploration is necessary to know what is best; the question is how much (that is what regret measures).", "“探索浪费奖励。”一定的探索对知道什么最好是必要的；问题是探索多少（这正是遗憾所衡量的）。") },
            { q: t("Alternatives", "替代方法"), a: t("If a model is available, plan with it (value iteration). SARSA learns the value of the exploring policy itself (safer near cliffs). Model-based RL learns P and R, then plans.", "若有模型就用它规划（值迭代）。SARSA 学习探索策略自身的价值（在悬崖附近更安全）。基于模型的 RL 先学习 P 与 R，再规划。") },
          ]}
        />
      </Section>
      <Section id="practice">
        <Practice module="reinforcement" limit={6} />
      </Section>
      <Section id="research" title={t("Further reading · Research extensions", "课外拓展 · 论文与研究问题")}>
        <TopicPapers topic="reinforcement" />
        <Callout kind="speculative">
          {t(
            "Exploration in bandits is a decision about information; meta-reasoning is a decision about computation. Both ask “is it worth spending a resource now to act better later?” Treating computation steps as bandit arms is one research framing; whether it helps in practice depends on overheads the Meta-Reasoning Lab lets you measure.",
            "老虎机中的探索是关于信息的决策；元推理是关于计算的决策。两者都在问“现在花费资源以便以后做得更好是否值得？”把计算步骤当作老虎机的臂是一种研究框架；它在实践中是否有效取决于开销，元推理实验室让你可以测量这些开销。",
          )}
        </Callout>
      </Section>
    </article>
  );
}
