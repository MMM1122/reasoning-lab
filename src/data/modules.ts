import type { Bi } from "@/hooks/useT";

export interface ModuleInfo {
  id: string;
  href: string;
  title: Bi;
  blurb: Bi;
  category: "representation" | "reasoning" | "decision" | "research";
  /** whether this module has questions in the exam bank */
  assessed: boolean;
}

export const CATEGORIES: { id: ModuleInfo["category"]; title: Bi; numeral: string }[] = [
  { id: "representation", numeral: "I", title: { en: "Representation", zh: "表示 (Representation)" } },
  { id: "reasoning", numeral: "II", title: { en: "Reasoning", zh: "推理 (Reasoning)" } },
  { id: "decision", numeral: "III", title: { en: "Decision & Learning", zh: "决策与学习 (Decision & Learning)" } },
  { id: "research", numeral: "IV", title: { en: "Research", zh: "研究 (Research)" } },
];

export const MODULES: ModuleInfo[] = [
  { id: "agents", href: "/agents", category: "representation", assessed: true, title: { en: "Intelligent Agents", zh: "智能体 (Intelligent Agents)" }, blurb: { en: "Percepts, internal state, and four agent architectures in a grid world.", zh: "在网格世界中比较感知、内部状态与四种智能体架构。" } },
  { id: "logic", href: "/logic", category: "representation", assessed: true, title: { en: "Logic", zh: "命题逻辑 (Logic)" }, blurb: { en: "Truth tables, entailment, and forward chaining over Horn clauses.", zh: "真值表、蕴涵 (entailment) 与 Horn 子句的前向链接。" } },
  { id: "constraints", href: "/constraints", category: "representation", assessed: true, title: { en: "Constraint Satisfaction", zh: "约束满足 (Constraint Satisfaction)" }, blurb: { en: "Backtracking, forward checking, AC-3, and variable-ordering heuristics.", zh: "回溯、前向检查 (forward checking)、AC-3 与变量排序启发式。" } },
  { id: "search", href: "/search", category: "reasoning", assessed: true, title: { en: "Search", zh: "搜索 (Search)" }, blurb: { en: "BFS, DFS, UCS, Greedy and A* on editable graphs and grids.", zh: "在可编辑的图与网格上运行 BFS、DFS、UCS、贪婪搜索与 A*。" } },
  { id: "planning", href: "/planning", category: "reasoning", assessed: true, title: { en: "Planning", zh: "规划 (Planning)" }, blurb: { en: "STRIPS actions and forward state-space planning in Blocks World.", zh: "积木世界中的 STRIPS 动作与前向状态空间规划。" } },
  { id: "bayesian", href: "/bayesian", category: "reasoning", assessed: true, title: { en: "Bayesian Networks", zh: "贝叶斯网络 (Bayesian Networks)" }, blurb: { en: "Build networks, set evidence, and watch exact and approximate inference.", zh: "构建网络、设置证据，观察精确与近似推断。" } },
  { id: "decision", href: "/decision", category: "decision", assessed: true, title: { en: "Decision Theory", zh: "决策论 (Decision Theory)" }, blurb: { en: "Expected utility, risk attitudes, and the value of information.", zh: "期望效用、风险态度与信息价值。" } },
  { id: "mdp", href: "/mdp", category: "decision", assessed: true, title: { en: "Markov Decision Processes", zh: "马尔可夫决策过程 (MDP)" }, blurb: { en: "Value iteration and policy iteration on an editable gridworld.", zh: "在可编辑网格世界上进行值迭代与策略迭代。" } },
  { id: "reinforcement", href: "/reinforcement", category: "decision", assessed: true, title: { en: "Reinforcement Learning", zh: "强化学习 (Reinforcement Learning)" }, blurb: { en: "Bandits and tabular Q-learning: learning without a model.", zh: "多臂老虎机与表格 Q-learning：无模型的学习。" } },
  { id: "multi-agent", href: "/multi-agent", category: "decision", assessed: true, title: { en: "Multi-Agent Systems", zh: "多智能体系统 (Multi-Agent Systems)" }, blurb: { en: "Normal-form games, Nash equilibria, minimax and alpha-beta.", zh: "标准型博弈、纳什均衡、极小极大与 alpha-beta 剪枝。" } },
  { id: "meta-reasoning", href: "/meta-reasoning", category: "research", assessed: false, title: { en: "Meta-Reasoning Lab", zh: "元推理实验室 (Meta-Reasoning)" }, blurb: { en: "Exploratory sandbox: when should an agent reconsider its own strategy?", zh: "探索性沙盒：智能体何时应重新考虑自己的策略？" } },
  { id: "notebook", href: "/notebook", category: "research", assessed: false, title: { en: "Experiment Notebook", zh: "实验笔记本 (Notebook)" }, blurb: { en: "A local-first research notebook for your saved experiments.", zh: "本地优先的研究笔记本，保存你的实验。" } },
  { id: "knowledge-map", href: "/knowledge-map", category: "research", assessed: false, title: { en: "Knowledge Map", zh: "知识图谱 (Knowledge Map)" }, blurb: { en: "How the concepts of the course depend on each other.", zh: "课程概念之间的依赖关系。" } },
];

export const EXTRA_LINKS: { href: string; title: Bi }[] = [
  { href: "/exam", title: { en: "Exam Laboratory", zh: "练习实验室 (Exam Lab)" } },
  { href: "/resources", title: { en: "Resources", zh: "参考资料 (Resources)" } },
];

export const moduleById = (id: string) => MODULES.find((m) => m.id === id);
