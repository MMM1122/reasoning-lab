"use client";
import { useMemo } from "react";
import { ScopeNote, TopicPapers } from "@/components/learning/ReadingDesk";
import { useT } from "@/hooks/useT";
import { Callout, FailureList, ModuleHeader, RepresentationTable, Section, SectionNav } from "@/components/learning/Section";
import { Equation } from "@/components/mathematics/Equation";
import { Predict } from "@/components/learning/Predict";
import { Practice } from "@/components/assessment/Practice";
import { MDPLab } from "./MDPLab";
import { SweepCosts } from "./SweepCosts";
import { RtdpLab } from "./RtdpLab";
import { MdpLpLab } from "./MdpLpLab";
import { LaoLab } from "./LaoLab";
import { BrtdpLab } from "./BrtdpLab";
import { FiniteHorizon } from "./FiniteHorizon";
import { TigerPomdp } from "./TigerPomdp";
import { presetMDP, valueIteration } from "@/lib/algorithms/mdp";

export function MDPPage() {
  const { t } = useT();
  const pred = useMemo(() => {
    const d = presetMDP("discount");
    const low = valueIteration({ ...d, gamma: 0.3 }, 1e-10).at(-1)!.policy[0][1];
    const high = valueIteration({ ...d, gamma: 0.95 }, 1e-10).at(-1)!.policy[0][1];
    const c = presetMDP("classic");
    const harsh = valueIteration({ ...c, stepReward: -2 }, 1e-8).at(-1)!.policy[1][2];
    return { low, high, harsh };
  }, []);
  return (
    <article>
      <ModuleHeader
        kicker={t("III · Decision & Learning · Laboratory 08", "III · 决策与学习 · 实验室 08")}
        title={t("Markov Decision Process Laboratory", "马尔可夫决策过程实验室 (MDP)")}
        subtitle={t("Sequential decisions under uncertainty: actions have stochastic outcomes, rewards arrive over time, and the agent needs a policy rather than a single plan.", "不确定性下的序贯决策：动作结果随机，奖励随时间到来，智能体需要的是策略而非单一计划。")}
      />
      <ScopeNote topic="mdp" />
      <SectionNav ids={["motivation", "representation", "math", "experiment", "predict", "failure", "practice", "research"]} />
      <Section id="motivation">
        <p>
          {t(
            "A plan says “do A, then B, then C”. If A sometimes slips and lands you somewhere else, the plan breaks. What the agent needs is a rule for every state it might end up in: a policy π(s). And because rewards arrive over many steps, it must trade immediate payoff against future payoff.",
            "计划说“先做 A，再做 B，然后 C”。如果 A 有时会滑到别处，计划就失效了。智能体需要的是对每个可能到达的状态都有一条规则：策略 π(s)。由于奖励在多步中到来，它还必须在即时回报与未来回报之间权衡。",
          )}
        </p>
        <p>
          {t(
            "Search (one deterministic plan) and one-shot decision theory (one choice) are both special cases. MDPs combine them: decision theory at every step, with the future summarised by a value function.",
            "搜索（一个确定性计划）与单步决策论（一次选择）都是特例。MDP 将两者结合：每一步都做决策论计算，未来由价值函数概括。",
          )}
        </p>
      </Section>
      <Section id="representation">
        <RepresentationTable
          rows={[
            { k: t("Input", "输入"), v: t("States S, actions A, transition model P(s′|s,a), reward R(s,a,s′), discount γ ∈ [0,1).", "状态 S、动作 A、转移模型 P(s′|s,a)、奖励 R(s,a,s′)、折扣 γ ∈ [0,1)。") },
            { k: t("Output", "输出"), v: t("An optimal policy π*(s) and its value V*(s).", "最优策略 π*(s) 及其价值 V*(s)。") },
            { k: t("State", "状态"), v: t("Grid cell (row, col). The algorithm's state is the current value table Vₖ.", "网格单元 (行, 列)。算法的状态是当前价值表 Vₖ。") },
            { k: t("Assumptions", "假设"), v: t("Markov property: the next state depends only on the current state and action. Fully observable. Model known.", "马尔可夫性：下一状态只依赖当前状态和动作。完全可观察。模型已知。") },
            { k: t("Constraints", "约束"), v: t("Walls block movement; terminal states end the episode.", "墙阻挡移动；终止状态结束回合。") },
            { k: t("Objective", "目标"), v: t("Maximise expected discounted return E[Σₜ γᵗ rₜ₊₁].", "最大化期望折扣回报 E[Σₜ γᵗ rₜ₊₁]。") },
          ]}
        />
      </Section>
      <Section id="math">
        <Equation
          tex="V_{k+1}(s) = \max_{a} \sum_{s'} P(s' \mid s, a)\,\big[R(s,a,s') + \gamma\, V_k(s')\big]"
          symbols={[
            { symbol: "V_k(s)", meaning: t("estimated value of s after k sweeps: the best expected return over the next k steps", "第 k 轮后 s 的估计价值：未来 k 步内的最佳期望回报") },
            { symbol: "P(s'|s,a)", meaning: t("probability that action a in state s leads to s′", "在状态 s 执行 a 到达 s′ 的概率") },
            { symbol: "R(s,a,s')", meaning: t("reward received on that transition", "该转移获得的奖励") },
            { symbol: "\\gamma", meaning: t("discount factor: a reward one step later is worth γ times as much", "折扣因子：晚一步的奖励价值乘以 γ") },
            { symbol: "\\max_a", meaning: t("the agent picks the best action; the sum averages over what nature does", "智能体选最佳动作；求和对“自然”的结果取平均") },
          ]}
        />
        <p>
          {t(
            "Where it comes from: the return from s is the first reward plus γ times the return from wherever we land. Taking expectations over s′ and choosing the best action gives the Bellman optimality equation V*(s) = maxₐ Σ P[R + γV*(s′)]. Value iteration turns that fixed-point equation into an update rule.",
            "来源：从 s 出发的回报等于第一个奖励加上 γ 乘以落点处的回报。对 s′ 取期望并选择最佳动作，就得到 Bellman 最优方程 V*(s) = maxₐ Σ P[R + γV*(s′)]。值迭代把这个不动点方程变成更新规则。",
          )}
        </p>
        <p>
          <strong>{t("Numerical example", "数值示例")}</strong>{" "}
          {t(
            "Classic world, state (0,2) next to the +1 terminal, γ = 0.9, p = 0.8, step reward −0.04, V₀ = 0. Action E: 0.8·(−0.04 + 1) + 0.1·(−0.04 + 0) [slip N, bump, stay] + 0.1·(−0.04 + 0) [slip S] = 0.768 − 0.008 = 0.76. So V₁(0,2) = 0.76. Click that cell with the inspect tool at k = 1 to see the same numbers.",
            "经典世界，状态 (0,2) 紧邻 +1 终止格，γ = 0.9、p = 0.8、每步奖励 −0.04、V₀ = 0。动作 E：0.8·(−0.04 + 1) + 0.1·(−0.04 + 0)［滑向北，撞墙原地］+ 0.1·(−0.04 + 0)［滑向南］= 0.768 − 0.008 = 0.76。所以 V₁(0,2) = 0.76。在 k = 1 时用“查看状态”点击该格可看到相同数字。",
          )}
        </p>
        <Callout kind="established">
          {t(
            "For γ < 1 the Bellman update is a contraction: max_s |V_{k+1}(s) − V*(s)| ≤ γ · max_s |V_k(s) − V*(s)|. So value iteration converges to the unique V* from any start, and the error shrinks geometrically — visible as a straight line on the log-scale convergence plot.",
            "当 γ < 1 时 Bellman 更新是压缩映射：max_s |V_{k+1}(s) − V*(s)| ≤ γ · max_s |V_k(s) − V*(s)|。因此值迭代从任意初值都收敛到唯一的 V*，误差几何级数衰减——在对数坐标收敛图上表现为直线。",
          )}
        </Callout>
        <Equation
          tex="\text{Policy evaluation: } V^{\pi}_{k+1}(s) = \sum_{s'} P(s' \mid s, \pi(s))\big[R + \gamma V^{\pi}_k(s')\big] \qquad \text{Improvement: } \pi'(s) = \arg\max_a Q^{\pi}(s,a)"
          symbols={[{ symbol: "Q^{\\pi}(s,a)", meaning: t("value of taking a in s and then following π", "在 s 执行 a 之后遵循 π 的价值") }]}
        />
      </Section>
      <Section id="experiment" title={t("D–E · Gridworld Editor & Bellman Explorer", "D–E · 网格世界编辑器与 Bellman 探索器")}>
        <MDPLab />
        <SweepCosts />
        <RtdpLab />
        <LaoLab />
        <BrtdpLab />
        <MdpLpLab />
        <FiniteHorizon />
        <TigerPomdp />
      </Section>
      <Section id="predict">
        <Predict
          question={{ en: "Discount sensitivity preset (A = +1 one step west, B = +10 four steps east). With γ = 0.3, which way does the agent go from the second cell?", zh: "折扣敏感性预设（A = +1 在西边一步，B = +10 在东边四步）。γ = 0.3 时，智能体从第二格往哪走？" }}
          options={[{ en: "West, to +1", zh: "向西，去 +1" }, { en: "East, to +10", zh: "向东，去 +10" }]}
          answer={pred.low === "W" ? 0 : 1}
          explanation={{ en: `Policy: ${pred.low}. Reaching B takes 4 moves, so East is worth 10·γ³ = 10·0.027 = 0.27, while West gives 1 immediately. With γ = 0.95 (10·0.857 ≈ 8.6) the policy is ${pred.high}. The crossover is where 10·γ³ = 1, i.e. γ ≈ 0.46: try the slider.`, zh: `策略：${pred.low}。到达 B 需 4 步，向东价值 10·γ³ = 10·0.027 = 0.27，而向西立即得 1。γ = 0.95 时（10·0.857 ≈ 8.6）策略为 ${pred.high}。转折点在 10·γ³ = 1，即 γ ≈ 0.46：拖动滑块试试。` }}
        />
        <Predict
          question={{ en: "Classic world with step reward −2 (living is very costly). Next to the −1 pit at (1,2), what does the optimal policy do?", zh: "经典世界，每步奖励 −2（活着代价极高）。在 −1 陷阱 (1,2) 旁，最优策略怎么做？" }}
          options={[{ en: "Walk into the −1 pit", zh: "走进 −1 陷阱" }, { en: "Avoid the pit", zh: "避开陷阱" }]}
          answer={pred.harsh === "E" ? 0 : 1}
          explanation={{ en: `The policy at (1,2) is ${pred.harsh}. Ending the episode at −1 −2 = −3 beats wandering at −2 per step. The agent optimises the reward we wrote, not the one we meant.`, zh: `(1,2) 处策略为 ${pred.harsh}。以 −1 −2 = −3 结束回合好过每步 −2 地游荡。智能体优化的是我们写下的奖励，而不是我们想要的。` }}
        />
      </Section>
      <Section id="failure">
        <FailureList
          items={[
            { q: t("When does value iteration not converge?", "值迭代何时不收敛？"), a: t("With γ = 1 and policies that never reach a terminal, values can grow without bound. Finite convergence also needs a finite state space.", "当 γ = 1 且策略永不到达终止状态时，价值可能无界增长。有限收敛还需要有限状态空间。") },
            { q: t("When is the MDP model wrong?", "MDP 模型何时出错？"), a: t("If the next state depends on history (non-Markov) or the agent cannot observe its state (then you need a POMDP).", "若下一状态依赖历史（非马尔可夫），或智能体无法观察其状态（此时需要 POMDP）。") },
            { q: t("Assumptions that matter", "关键假设"), a: t("A known model P and R. Without them, use reinforcement learning (next lab). Reward design matters: the optimal policy optimises exactly what you specified.", "已知模型 P 与 R。没有它们就用强化学习（下一个实验）。奖励设计很重要：最优策略精确地优化你所指定的东西。") },
            { q: t("Common misconceptions", "常见误解"), a: t("“γ only affects speed.” It changes the optimal policy. “The policy is a path.” It is a mapping from every state to an action.", "“γ 只影响速度。”它会改变最优策略。“策略是一条路径。”它是从每个状态到动作的映射。") },
            { q: t("Scaling", "可扩展性"), a: t("Each sweep costs O(|S|²|A|). Large problems need approximation (function approximation, sampling, real-time dynamic programming).", "每轮代价 O(|S|²|A|)。大问题需要近似（函数逼近、采样、实时动态规划）。") },
          ]}
        />
      </Section>
      <Section id="practice">
        <Practice module="mdp" limit={6} />
      </Section>
      <Section id="research" title={t("Further reading · Research extensions", "课外拓展 · 论文与研究问题")}>
        <TopicPapers topic="mdp" />
        <Callout kind="speculative">
          {t(
            "Value iteration spends equal effort on every state each sweep. An agent with limited computation could prioritise updates where values change most (prioritised sweeping) — a form of deciding where to think. Formalising “where to think” as its own decision problem is a meta-reasoning question.",
            "值迭代每轮在每个状态上花同样的力气。计算有限的智能体可以优先更新价值变化最大的状态（优先扫描）——这是一种“决定在哪里思考”。把“在哪里思考”形式化为一个决策问题，是一个元推理问题。",
          )}
        </Callout>
      </Section>
    </article>
  );
}
