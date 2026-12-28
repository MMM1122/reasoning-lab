import type { Bi } from "@/hooks/useT";

export interface Concept {
  id: string;
  title: Bi;
  definition: Bi;
  /** module whose progress this concept reports */
  module: string;
  /** links to experiments that exercise this concept */
  experiments: { href: string; label: Bi }[];
}

const b = (en: string, zh: string): Bi => ({ en, zh });

export const CONCEPTS: Concept[] = [
  { id: "agents", module: "agents", title: b("Agents & Environments", "智能体与环境"), definition: b("An agent maps percept histories to actions; environment properties (observability, determinism, dynamics) decide which architecture is needed.", "智能体把感知历史映射为动作；环境属性（可观测性、确定性、动态性）决定所需的架构。"), experiments: [{ href: "/agents", label: b("Four agent architectures", "四种智能体架构") }] },
  { id: "state", module: "search", title: b("State Representation", "状态表示"), definition: b("Choosing what a state records, which actions change it, and what counts as a goal. Every later algorithm operates on this abstraction.", "选择状态记录什么、哪些动作改变它、什么算作目标。之后的所有算法都在这一抽象上运行。"), experiments: [{ href: "/search", label: b("Graph and grid editors", "图与网格编辑器") }] },
  { id: "search", module: "search", title: b("Uninformed Search", "无信息搜索"), definition: b("Systematic exploration of a state space with a frontier: BFS, DFS, UCS. Guarantees depend on costs and on tree vs graph search.", "用前沿系统地探索状态空间：BFS、DFS、UCS。保证取决于代价以及树搜索与图搜索的区别。"), experiments: [{ href: "/search", label: b("Compare BFS, DFS, UCS", "比较 BFS、DFS、UCS") }] },
  { id: "heuristics", module: "search", title: b("Heuristics & A*", "启发式与 A*"), definition: b("f(n) = g(n) + h(n). Admissible h gives optimal tree search; consistent h gives optimal graph search without reopening.", "f(n) = g(n) + h(n)。可采纳的 h 使树搜索最优；一致的 h 使图搜索无需重新打开即可最优。"), experiments: [{ href: "/search", label: b("Misleading and inconsistent heuristics", "误导性与不一致启发式") }] },
  { id: "csp", module: "constraints", title: b("Constraint Satisfaction", "约束满足"), definition: b("Variables, domains and constraints. Propagation (AC-3) and ordering heuristics (MRV, LCV) prune the search space.", "变量、值域与约束。传播（AC-3）与排序启发式（MRV、LCV）修剪搜索空间。"), experiments: [{ href: "/constraints", label: b("Australia, N-Queens, scheduling", "澳大利亚着色、N 皇后、排课") }] },
  { id: "logic", module: "logic", title: b("Propositional Logic", "命题逻辑"), definition: b("Sentences, models and entailment. Forward chaining is sound and complete for definite Horn clauses.", "语句、模型与蕴涵。前向链接对确定 Horn 子句可靠且完备。"), experiments: [{ href: "/logic", label: b("Truth tables and forward chaining", "真值表与前向链接") }] },
  { id: "planning", module: "planning", title: b("Planning", "规划"), definition: b("States as sets of facts; actions with preconditions, add and delete lists (STRIPS). Planning is search over these states.", "状态是事实集合；动作带前提条件、添加与删除列表（STRIPS）。规划就是在这些状态上搜索。"), experiments: [{ href: "/planning", label: b("Blocks World and dead ends", "积木世界与死路") }] },
  { id: "probability", module: "bayesian", title: b("Probability", "概率"), definition: b("Degrees of belief that obey the axioms; conditioning and Bayes' rule update beliefs with evidence.", "服从公理的信念程度；条件化与贝叶斯法则用证据更新信念。"), experiments: [{ href: "/bayesian", label: b("Base rate neglect with 1,000 people", "1,000 人的基率忽视") }] },
  { id: "bayesnets", module: "bayesian", title: b("Bayesian Networks", "贝叶斯网络"), definition: b("A DAG plus conditional probability tables encoding a joint distribution compactly; d-separation reads independences off the graph.", "DAG 加条件概率表，紧凑编码联合分布；d-分离从图中读出独立性。"), experiments: [{ href: "/bayesian", label: b("Explaining away, variable elimination", "解释消除、变量消元") }] },
  { id: "utility", module: "decision", title: b("Utility", "效用"), definition: b("A numerical measure of preference; its curvature encodes attitude to risk.", "偏好的数值度量；其曲率编码风险态度。"), experiments: [{ href: "/decision", label: b("Risk attitudes", "风险态度") }] },
  { id: "decision", module: "decision", title: b("Decision Theory", "决策论"), definition: b("Choose the action maximizing expected utility; EVPI bounds what information is worth.", "选择最大化期望效用的动作；EVPI 给出信息价值的上界。"), experiments: [{ href: "/decision", label: b("Decision table and EVPI", "决策表与 EVPI") }] },
  { id: "mdp", module: "mdp", title: b("Markov Decision Processes", "马尔可夫决策过程"), definition: b("Sequential decisions with stochastic transitions; the Bellman equation defines optimal values; value iteration computes them.", "带随机转移的序列决策；Bellman 方程定义最优值；值迭代计算它们。"), experiments: [{ href: "/mdp", label: b("Value iteration heatmap", "值迭代热力图") }] },
  { id: "rl", module: "reinforcement", title: b("Reinforcement Learning", "强化学习"), definition: b("Learning a policy from sampled experience when the model is unknown; exploration vs exploitation.", "在模型未知时从采样经验中学习策略；探索与利用的权衡。"), experiments: [{ href: "/reinforcement", label: b("Bandits and Q-learning", "老虎机与 Q-learning") }] },
  { id: "games", module: "multi-agent", title: b("Game Theory", "博弈论"), definition: b("Several utility-maximizing agents; best responses, dominant strategies and Nash equilibria.", "多个最大化效用的智能体；最优反应、占优策略与纳什均衡。"), experiments: [{ href: "/multi-agent", label: b("Payoff matrix editor", "收益矩阵编辑器") }] },
  { id: "adversarial", module: "multi-agent", title: b("Adversarial Search", "对抗搜索"), definition: b("Minimax search in zero-sum game trees; alpha-beta prunes branches that cannot affect the decision.", "零和博弈树中的极小极大搜索；alpha-beta 剪去不影响决策的分支。"), experiments: [{ href: "/multi-agent", label: b("Minimax and alpha-beta", "极小极大与 alpha-beta") }] },
  { id: "multiagent", module: "multi-agent", title: b("Multi-Agent Decision-Making", "多智能体决策"), definition: b("Agents whose outcomes depend on each other's choices, including repeated interaction and strategies like Tit for Tat.", "结果依赖彼此选择的智能体，包括重复交互与以牙还牙等策略。"), experiments: [{ href: "/multi-agent", label: b("Repeated Prisoner's Dilemma", "重复囚徒困境") }] },
  { id: "meta", module: "meta-reasoning", title: b("Meta-Reasoning", "元推理"), definition: b("Reasoning about one's own reasoning: deciding whether to continue, switch or stop a computation. (Research extension.)", "对自身推理进行推理：决定继续、切换还是停止计算。（研究扩展）"), experiments: [{ href: "/meta-reasoning", label: b("Three-agent comparison", "三智能体比较") }, { href: "/meta-reasoning/study", label: b("How the selection study was run", "选择研究是怎样进行的") }] },
];

/** Prerequisite edges: [from, to] means `from` should be understood before `to`. */
export const DEPENDENCIES: [string, string][] = [
  ["agents", "state"],
  ["state", "search"],
  ["state", "logic"],
  ["state", "csp"],
  ["search", "heuristics"],
  ["search", "csp"],
  ["search", "planning"],
  ["logic", "planning"],
  ["state", "mdp"],
  ["probability", "bayesnets"],
  ["probability", "decision"],
  ["probability", "mdp"],
  ["utility", "decision"],
  ["utility", "mdp"],
  ["decision", "mdp"],
  ["mdp", "rl"],
  ["utility", "rl"],
  ["utility", "games"],
  ["search", "adversarial"],
  ["games", "multiagent"],
  ["adversarial", "multiagent"],
  ["heuristics", "meta"],
  ["search", "meta"],
  ["decision", "meta"],
];

/** Conceptual (non-prerequisite) relationships, labelled. */
export const RELATIONS: { a: string; b: string; label: Bi }[] = [
  { a: "csp", b: "logic", label: b("SAT is a CSP over Boolean variables", "SAT 是布尔变量上的 CSP") },
  { a: "planning", b: "search", label: b("forward planning is BFS / A* over fact sets", "前向规划是事实集合上的 BFS / A*") },
  { a: "mdp", b: "planning", label: b("MDPs are planning under uncertainty", "MDP 是不确定性下的规划") },
  { a: "bayesnets", b: "decision", label: b("decision networks add actions and utilities", "决策网络增加动作与效用") },
  { a: "heuristics", b: "csp", label: b("MRV and LCV are search heuristics", "MRV 与 LCV 是搜索启发式") },
  { a: "rl", b: "multiagent", label: b("learning agents in repeated games", "重复博弈中的学习智能体") },
  { a: "meta", b: "decision", label: b("value of computation ~ value of information", "计算的价值 ~ 信息的价值") },
  { a: "agents", b: "rl", label: b("an RL agent closes the perception–action loop with learning", "强化学习智能体用学习闭合感知—行动循环") },
  { a: "adversarial", b: "search", label: b("minimax is depth-first search with backed-up values", "极小极大是回传值的深度优先搜索") },
  { a: "probability", b: "rl", label: b("bandit reward estimates are sample means", "老虎机奖励估计是样本均值") },
];

export const conceptById = (id: string) => CONCEPTS.find((c) => c.id === id);

/** Longest-path layering of the dependency DAG (for a left-to-right layout). */
export function dependencyLayers(): Record<string, number> {
  const layer: Record<string, number> = {};
  const preds = (id: string) => DEPENDENCIES.filter(([, t]) => t === id).map(([f]) => f);
  const visit = (id: string): number => {
    if (layer[id] !== undefined) return layer[id];
    const p = preds(id);
    layer[id] = p.length ? Math.max(...p.map(visit)) + 1 : 0;
    return layer[id];
  };
  CONCEPTS.forEach((c) => visit(c.id));
  return layer;
}
