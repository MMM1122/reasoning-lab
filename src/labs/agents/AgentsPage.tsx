"use client";
import { useState } from "react";
import { FogLab, type FogSave } from "./FogLab";
import { ScopeNote, TopicPapers } from "@/components/learning/ReadingDesk";
import { useT } from "@/hooks/useT";
import { Callout, FailureList, ModuleHeader, RepresentationTable, Section, SectionNav } from "@/components/learning/Section";
import { Equation } from "@/components/mathematics/Equation";
import { Predict } from "@/components/learning/Predict";
import { Practice } from "@/components/assessment/Practice";
import { AgentsLab } from "./AgentsLab";
import { AgentBatch } from "./AgentBatch";
import { Localization } from "./Localization";
import { FrontierAgents } from "./FrontierAgents";

export function AgentsPage() {
  const { t } = useT();
  const [saved, restore] = useState<FogSave | null>(null);
  const env = [
    [t("Fully vs partially observable", "完全 vs 部分可观测"), t("Can the agent see the whole state? If not, it needs memory (an internal model) to act well.", "智能体能否看到完整状态？若不能，就需要记忆（内部模型）才能表现良好。")],
    [t("Deterministic vs stochastic", "确定 vs 随机"), t("Does an action always have the same effect? If not, the agent must weigh outcomes by probability: utility, not just goals.", "动作是否总有相同效果？若否，智能体需按概率权衡结果：需要效用，而不仅是目标。")],
    [t("Static vs dynamic", "静态 vs 动态"), t("Does the world change while the agent deliberates? If so, old plans go stale and must be revised.", "智能体思考时世界是否变化？若是，旧计划会过时，必须修正。")],
  ];
  return (
    <article>
      <ModuleHeader
        kicker={t("I · Representation · Laboratory 01", "I · 表示 · 实验室 01")}
        title={t("Intelligent Agent Laboratory", "智能体实验室 (Intelligent Agents)")}
        subtitle={t("An agent is a function from percept histories to actions. Architecture is how much of that history it keeps and how it uses it.", "智能体是从感知历史到动作的函数。架构决定它保留多少历史以及如何使用。")}
      />
      <ScopeNote topic="agents" />
      <SectionNav ids={["motivation", "representation", "math", "experiment", "explorer", "predict", "failure", "practice", "research"]} />
      <a className="mb-5 flex items-center justify-between gap-2 border-l-2 border-accent bg-surface px-4 py-3 text-sm hover:bg-surface-2" href="#explorer">
        <span>{t("Optional · When should an agent pay to double-check? Explore noisy tools and limited computation.", "课外拓展 · 智能体什么时候值得付费复核？在有噪声的工具和有限预算下试一试。")}</span>
        <span className="shrink-0 font-mono text-accent">E ↓</span>
      </a>
      <a className="mb-5 flex items-center justify-between gap-2 border-l-2 border-accent bg-surface px-4 py-3 text-sm hover:bg-surface-2" href="#frontier">
        <span>{t("Optional · Beyond classical agents: six modern design dimensions, experiments and research readings.", "课外拓展 · 超越经典智能体：六个现代设计维度、实验与研究阅读。")}</span>
        <span className="shrink-0 font-mono text-accent">↓</span>
      </a>
      <Section id="motivation">
        <p>{t("Every module in this laboratory studies one part of a single loop: an agent perceives its environment, maintains some internal representation, reasons, decides, and acts. Before studying search or probability, we need a vocabulary for what kind of agent a problem requires. A thermostat needs no memory; a robot in a building it cannot fully see does.", "本实验室的每个模块都研究同一个循环的一部分：智能体感知环境、维护内部表示、推理、决策并行动。在学习搜索或概率之前，我们需要描述问题需要何种智能体的词汇。恒温器不需要记忆；在无法完全看见的建筑中的机器人则需要。")}</p>
      </Section>
      <Section id="representation">
        <RepresentationTable
          rows={[
            { k: t("Input", "输入"), v: t("Percepts: the cells within the observation radius (or the whole grid when fully observable).", "感知：观测半径内的格子（完全可观测时为整个网格）。") },
            { k: t("Output", "输出"), v: t("One action per time step from the available set {N, E, S, W}.", "每个时间步从可用集合 {N, E, S, W} 中选择一个动作。") },
            { k: t("State", "状态"), v: t("World state: agent position, goal position, terrain. Agent state: whatever the architecture remembers.", "世界状态：智能体位置、目标位置、地形。智能体状态：架构所记住的一切。") },
            { k: t("Assumptions", "假设"), v: t("Discrete time and space; the agent knows its own position; unknown cells are treated optimistically as free by planning agents.", "离散时间与空间；智能体知道自身位置；规划型智能体将未知格子乐观地视为可通行。") },
            { k: t("Objective", "目标"), v: t("Reach the goal; the performance measure is total reward: −1 per move, −penalty per hazard entered.", "到达目标；性能度量为累计奖励：每步 −1，每次进入危险区 −惩罚。") },
          ]}
        />
        <table className="my-3 w-full border border-line text-sm">
          <tbody>
            {env.map(([a, b]) => (
              <tr key={a} className="border-t border-line">
                <td className="w-52 px-3 py-1.5 font-mono text-accent">{a}</td>
                <td className="px-3 py-1.5">{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Section id="math">
        <Equation
          tex="f : \mathcal{P}^{*} \to \mathcal{A} \qquad b_{t} = \mathrm{update}(b_{t-1}, a_{t-1}, p_t) \qquad a_t = \arg\max_{a} \mathbb{E}[\,U \mid b_t, a\,]"
          symbols={[
            { symbol: "\\mathcal{P}^{*}", meaning: t("the set of all percept sequences", "所有感知序列的集合") },
            { symbol: "\\mathcal{A}", meaning: t("the set of actions", "动作集合") },
            { symbol: "b_t", meaning: t("the agent's internal state (belief) at time t", "智能体在时刻 t 的内部状态（信念）") },
            { symbol: "p_t", meaning: t("the percept at time t", "时刻 t 的感知") },
            { symbol: "U", meaning: t("utility of the resulting outcome", "所得结果的效用") },
          ]}
        />
        <p>{t("A simple reflex agent uses only p_t. A model-based agent compresses the whole history into b_t. A goal-based agent searches over b_t for an action sequence that reaches a goal. A utility-based agent ranks those sequences by expected utility.", "简单反射智能体只用 p_t。基于模型的智能体把全部历史压缩为 b_t。基于目标的智能体在 b_t 上搜索到达目标的动作序列。基于效用的智能体按期望效用对这些序列排序。")}</p>
        <p>
          <strong>{t("Numerical example", "数值示例")}</strong>{" "}
          {t("In the default fully observable world the northern route takes 13 moves and passes one hazard (penalty 10): utility = −13 − 10 = −23. The southern route takes 17 moves with no hazard: utility = −17. The goal-based agent sees only path length (13 < 17) and goes north; the utility-based agent compares −17 > −23 and goes south. Toggle “Fully observable” on and compare the table.", "在默认的完全可观测世界中，北线需 13 步并经过一个危险区（惩罚 10）：效用 = −13 − 10 = −23。南线需 17 步且无危险：效用 = −17。基于目标的智能体只看路径长度（13 < 17）走北线；基于效用的智能体比较 −17 > −23 走南线。打开“完全可观测”并对比表格。")}
        </p>
        <Callout kind="established">{t("The four architectures (simple reflex, model-based, goal-based, utility-based) are a standard textbook taxonomy. The specific rules implemented here are simplified educational examples.", "四种架构（简单反射、基于模型、基于目标、基于效用）是标准教材分类。此处实现的具体规则是简化的教学示例。")}</Callout>
      </Section>
      <Section id="experiment" title={t("Agent environment", "智能体环境")}>
        <AgentsLab onFog={restore} />
        <p>{t("Default grid, no slip. With radius 2 the goal and utility agents take 15 and 23 steps (−25 and −23). With the whole map visible they take 13 and 17 (−23 and −17). Under slip the utility agent inflates hazard costs heuristically. It does not solve a stochastic control problem exactly.", "默认网格无打滑。视野半径为 2 时，目标型和效用型分别走 15 和 23 步（−25、−23）。完全可观测时分别走 13 和 17 步（−23、−17）。有打滑时，效用型用启发式方法提高危险区代价，未精确求解随机控制问题。")}</p>
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Which architecture for which environment: 30 seeded grids", "哪种架构适合哪种环境：30 个带种子的网格")}</h3>
        <AgentBatch />
        <Callout kind="example">{t("Experiments to try: (1) the default partially observable world: the reflex agent oscillates along the wall; (2) fully observable: the model-based agent knows where the goal is but its greedy rule traps it at the wall, while planning agents succeed; (3) turn on stochasticity and raise the hazard penalty: watch the utility-based agent keep further from hazards.", "可尝试：(1) 默认部分可观测世界：反射智能体沿墙来回摆动；(2) 完全可观测：基于模型的智能体知道目标在哪，但其贪心规则使它被困在墙边，而规划型智能体成功；(3) 打开随机性并提高危险惩罚：观察基于效用的智能体如何远离危险区。")}</Callout>
        <Localization />
      </Section>
      <Section id="explorer" title={t("Optional · Fog crossing and verification", "课外拓展 · 雾中选路与复核")}>
        <FogLab key={saved ? "reopened" : "new"} saved={saved}/>
      </Section>
      <Section id="frontier" title={t("Beyond Classical Agents · Research Frontier", "超越经典智能体 · 前沿研究拓展")}>
        <FrontierAgents />
      </Section>
      <Section id="predict">
        <Predict
          question={{ en: "Fully observable, deterministic, default world. Which agent collects the highest total reward?", zh: "完全可观测、确定性、默认世界。哪个智能体获得最高累计奖励？" }}
          options={[{ en: "Simple reflex", zh: "简单反射" }, { en: "Model-based", zh: "基于模型" }, { en: "Goal-based", zh: "基于目标" }, { en: "Utility-based", zh: "基于效用" }]}
          answer={3}
          explanation={{ en: "Utility-based: −17 (longer, hazard-free route). Goal-based reaches the goal in fewer moves but pays the hazard: −23. The reflex and model-based agents get stuck against the wall and run out of budget (−80).", zh: "基于效用：−17（更长但无危险的路线）。基于目标步数更少但承受危险惩罚：−23。反射与基于模型的智能体卡在墙边耗尽预算（−80）。" }}
        />
      </Section>
      <Section id="failure">
        <FailureList
          items={[
            { q: t("When does a simple reflex agent fail?", "简单反射智能体何时失效？"), a: t("Whenever the right action depends on something not in the current percept, e.g. which way it came from. It can loop forever in a dead end because each visit looks identical.", "当正确动作依赖于当前感知之外的信息（例如它从哪里来）时。它可能在死胡同中无限循环，因为每次访问看起来都一样。") },
            { q: t("When does memory not help?", "何时记忆也无济于事？"), a: t("When the decision rule is still greedy. The model-based agent remembers the goal but moves only in distance-reducing directions, so a wall between it and the goal is a local optimum.", "当决策规则仍是贪心时。基于模型的智能体记得目标，但只朝距离减小的方向移动，所以它与目标之间的墙就是局部最优。") },
            { q: t("When is a goal not enough?", "何时只有目标是不够的？"), a: t("When some routes to the goal are better than others (costs, risks). Goals are binary; utilities rank outcomes.", "当到达目标的某些路线优于其他路线（代价、风险）时。目标是二值的；效用对结果排序。") },
            { q: t("Misconception", "常见误解"), a: t("“More sophisticated agents are always better.” Planning costs computation; in a small, fully observable, static world a reflex rule may be optimal and far cheaper.", "“越复杂的智能体越好。”规划需要计算成本；在小型、完全可观测、静态的世界里，反射规则可能就是最优的且便宜得多。") },
          ]}
        />
      </Section>
      <Section id="practice">
        <Practice module="agents" limit={4} />
      </Section>
      <Section id="research" title={t("Further reading · Research extensions", "课外拓展 · 论文与研究问题")}>
        <TopicPapers topic="agents" />
        <Callout kind="speculative">{t("Try section E with a higher price per node. At what price does the adaptive policy lose to filtering alone? Test the threshold on a disjoint set of seeds.", "在 E 区提高节点单价。单价达到多少时，自适应策略开始输给只做滤波的策略？换一组不重叠的种子检验这个临界点。")}</Callout>
      </Section>
    </article>
  );
}
