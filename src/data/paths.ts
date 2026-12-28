import type { LearningPath } from "@/lib/learning/paths";
import { STUDY_PATH, STUDY_QUESTIONS } from "@/data/questions/sources";

/**
 * Guided learning paths. Each follows one course topic across the labs, in an order where every step
 * builds on the previous one. These are suggested orders written for this site, not a UBC syllabus.
 */
export const PATHS: LearningPath[] = [
  {
    id: "search",
    title: { en: "Search: what does a heuristic buy?", zh: "搜索：启发式能带来什么？" },
    question: { en: "When is informed search faster than blind search, and when does it stop being optimal?", zh: "有信息搜索何时比盲目搜索更快？又何时不再最优？" },
    steps: [
      { id: "search-read", kind: "visit", module: "search", href: "/search#motivation", title: { en: "Read why search needs a frontier", zh: "阅读为何搜索需要前沿" }, instruction: { en: "Read the motivation and representation sections: state, actions, path cost, and the goal test.", zh: "阅读动机与表示部分：状态、动作、路径代价与目标测试。" } },
      { id: "search-compare", kind: "experiment", presets: [{ id: "trap", label: { en: "Shortest Path Trap", zh: "最短路径陷阱" }, keywords: ["fewest edges", "fewest", "minimum-edge", "trap"] }, { id: "shortcut", label: { en: "Expensive Shortcut", zh: "昂贵的捷径" }, keywords: ["shortcut", "expensive", "nonnegative", "edge costs", "cheapest"] }, { id: "deep", label: { en: "Deep Dead End", zh: "深层死胡同" }, keywords: ["depth-first", "dfs", "dead end", "infinite", "complete"] }, { id: "unreachable", label: { en: "Unreachable Goal", zh: "不可达目标" }, keywords: ["unreachable", "no path", "failure"] }, { id: "multi", label: { en: "Multiple Optimal Paths", zh: "多条最优路径" }, keywords: ["multiple optimal", "tie", "ties"] }], keywords: ["bfs", "dfs", "ucs", "uniform-cost", "breadth", "depth-first", "frontier", "complete", "optimal", "fewest edges", "expanded"], module: "search", match: " vs ", href: "/search#experiment", title: { en: "Compare two algorithms on one graph", zh: "在同一张图上比较两种算法" }, instruction: { en: "Pick the Shortest Path Trap preset, set “Compare with” to a second algorithm (for example BFS against UCS), run both to the end, and save the run.", zh: "选择“最短路径陷阱”预设，将“对比”设为另一种算法（例如 BFS 对 UCS），运行到结束并保存。" } },
      { id: "search-heuristic", kind: "experiment", presets: [{ id: "misleading", label: { en: "Misleading Heuristic", zh: "误导性启发式" }, keywords: ["greedy", "misleading", "admissib", "overestimat"] }, { id: "inconsistent", label: { en: "Inconsistent Heuristic", zh: "不一致启发式" }, keywords: ["consistent", "consistency", "reopen", "monotone"] }], keywords: ["heuristic", "admissib", "consistent", "a*", "greedy", "h(n)", "f(n)", "overestimat"], module: "search", match: "^(astar|greedy)", href: "/search#experiment", title: { en: "Break a heuristic", zh: "破坏一个启发式" }, instruction: { en: "Run A* or Greedy on the Misleading Heuristic or Inconsistent Heuristic preset, edit h on one node until the path changes, and save the run.", zh: "在“误导性启发式”或“不一致启发式”预设上运行 A* 或贪心搜索，修改某个节点的 h 直到路径改变，然后保存。" } },
      { id: "search-practice", kind: "practice", module: "search", need: 4, href: "/exam?topic=search", title: { en: "Practise four search questions", zh: "练习四道搜索题" }, instruction: { en: "Answer at least four search questions in the Exam Lab, including one tracing question.", zh: "在练习实验室回答至少四道搜索题，其中包括一道追踪题。" } },
      { id: "search-mastery", kind: "mastery", module: "search", href: "/exam?topic=search", title: { en: "Demonstrate mastery", zh: "证明掌握" }, instruction: { en: "Get at least three search questions right on your latest attempt with 80% accuracy overall.", zh: "最近一次作答中至少答对三道搜索题，且总体准确率达到 80%。" } },
    ],
  },
  {
    id: "constraints",
    title: { en: "Constraints: structure as a resource", zh: "约束：把结构当作资源" },
    question: { en: "How do constraints shrink a search space, and when do they eliminate every solution?", zh: "约束如何缩小搜索空间？又何时会消除所有解？" },
    steps: [
      { id: "csp-read", kind: "visit", module: "constraints", href: "/constraints#representation", title: { en: "Read the CSP representation", zh: "阅读 CSP 的表示" }, instruction: { en: "Identify the variables, domains and constraints of map colouring before running anything.", zh: "在运行任何东西之前，先找出地图着色的变量、值域与约束。" } },
      { id: "csp-resources", kind: "experiment", presets: [{ id: "australia", label: { en: "Australia map colouring", zh: "澳大利亚地图着色" }, keywords: ["australia", "map", "colour", "color", "wa", "nt"] }, { id: "queens", label: { en: "N-Queens", zh: "N 皇后 (N-Queens)" }, keywords: ["queen"] }, { id: "schedule", label: { en: "Course scheduling", zh: "课程排课" }, keywords: ["schedul", "course", "contradict"] }], keywords: ["ac-3", "arc", "domain", "forward checking", "backtrack", "mrv", "degree", "least constraining", "unsatisf", "constraint"], module: "constraints", match: "constraints as resources", href: "/constraints#experiment", title: { en: "Constraints as computational resources", zh: "约束作为计算资源" }, instruction: { en: "Run the “Constraints as Computational Resources” experiment, switch constraints on one at a time, and save it.", zh: "运行“约束作为计算资源”实验，逐个开启约束，然后保存。" } },
      { id: "csp-local", kind: "experiment", presets: [{ id: "queens", label: { en: "N-Queens", zh: "N 皇后 (N-Queens)" }, keywords: ["queen"] }, { id: "australia", label: { en: "Australia map colouring", zh: "澳大利亚地图着色" }, keywords: ["australia", "map"] }], keywords: ["min-conflicts", "local search", "random walk", "conflicts", "plateau"], module: "constraints", match: "min-conflicts", href: "/constraints#experiment", title: { en: "Try local search", zh: "尝试局部搜索" }, instruction: { en: "Solve N-Queens with min-conflicts, then try an unsatisfiable map, and save a run.", zh: "用最小冲突法求解 N 皇后，再尝试一张无解地图，并保存一次运行。" } },
      { id: "csp-practice", kind: "practice", module: "constraints", need: 4, href: "/exam?topic=constraints", title: { en: "Practise four CSP questions", zh: "练习四道 CSP 题" }, instruction: { en: "Answer at least four constraint questions, including the AC-3 trace.", zh: "回答至少四道约束题，包括 AC-3 追踪题。" } },
      { id: "csp-mastery", kind: "mastery", module: "constraints", href: "/exam?topic=constraints", title: { en: "Demonstrate mastery", zh: "证明掌握" }, instruction: { en: "Meet the mastery rule for constraint satisfaction.", zh: "达到约束满足的掌握标准。" } },
    ],
  },
  {
    id: "uncertainty",
    title: { en: "Uncertainty: from beliefs to choices", zh: "不确定性：从信念到选择" },
    question: { en: "How should evidence change a belief, and how should a belief change a decision?", zh: "证据应如何改变信念？信念又应如何改变决策？" },
    steps: [
      { id: "bn-read", kind: "visit", module: "bayesian", href: "/bayesian#math", title: { en: "Work through Bayes' rule", zh: "推导贝叶斯法则" }, instruction: { en: "Read the derivation, then try the base-rate example with 1,000 simulated people below the network editor.", zh: "阅读推导过程，然后试试网络编辑器下方的 1,000 名模拟个体基础率示例。" } },
      { id: "bn-query", kind: "experiment", presets: [{ id: "burglary", label: { en: "Burglary alarm", zh: "盗窃警报" }, keywords: ["burglary", "alarm", "explaining away", "earthquake"] }, { id: "medical", label: { en: "Medical diagnosis", zh: "医学诊断" }, keywords: ["test", "disease", "prevalence", "base rate", "false positive"] }, { id: "credit", label: { en: "Credit risk", zh: "信用风险" }, keywords: ["credit", "default", "debt"] }, { id: "chain", label: { en: "Chain", zh: "链 (Chain)" }, keywords: ["chain"] }, { id: "fork", label: { en: "Fork", zh: "叉 (Fork)" }, keywords: ["fork", "common cause", "children", "root"] }, { id: "collider", label: { en: "Collider", zh: "对撞 (Collider)" }, keywords: ["collider", "common effect", "v-structure"] }], module: "bayesian", href: "/bayesian#experiment", title: { en: "Explain away a cause", zh: "体验“解释消除”" }, instruction: { en: "In the Burglary network, observe the alarm, then also observe the earthquake, and save the query.", zh: "在防盗网络中先观察警报，再观察地震，然后保存查询。" } },
      { id: "bn-practice", kind: "practice", module: "bayesian", need: 3, href: "/exam?topic=bayesian", title: { en: "Practise three probability questions", zh: "练习三道概率题" }, instruction: { en: "Answer at least three Bayesian network questions.", zh: "回答至少三道贝叶斯网络题。" } },
      { id: "dt-experiment", kind: "experiment", module: "decision", href: "/decision#experiment", title: { en: "Put a price on information", zh: "给信息定价" }, instruction: { en: "Open a decision scenario, compare the risk-neutral and risk-averse choices, check EVPI, and save or export it.", zh: "打开一个决策场景，比较风险中性与风险规避的选择，查看 EVPI，并保存或导出。" } },
      { id: "dt-practice", kind: "practice", module: "decision", need: 3, href: "/exam?topic=decision", title: { en: "Practise three decision questions", zh: "练习三道决策题" }, instruction: { en: "Answer at least three decision-theory questions.", zh: "回答至少三道决策论题。" } },
    ],
  },
  {
    id: "sequential",
    title: { en: "Sequential decisions: planning versus learning", zh: "序贯决策：规划与学习" },
    question: { en: "What changes when the agent no longer knows the transition model?", zh: "当智能体不再知道转移模型时，会发生什么变化？" },
    steps: [
      { id: "mdp-read", kind: "visit", module: "mdp", href: "/mdp#math", title: { en: "Read the Bellman update", zh: "阅读贝尔曼更新" }, instruction: { en: "Follow the worked Bellman update and the terminal-state convention.", zh: "跟着贝尔曼更新的计算示例与终止状态约定走一遍。" } },
      { id: "mdp-run", kind: "experiment", presets: [{ id: "stochastic", label: { en: "Stochastic actions", zh: "随机动作" }, keywords: ["stochastic", "slip", "intended direction", "noise", "succeeds", "perpendicular"] }, { id: "discount", label: { en: "Discount factor sensitivity", zh: "折扣因子敏感性" }, keywords: ["discount", "γ", "gamma"] }, { id: "riskyShortcut", label: { en: "Risky shortcut (cliff)", zh: "危险捷径（悬崖）" }, keywords: ["risky", "cliff", "penalty"] }, { id: "safeDetour", label: { en: "Safe detour", zh: "安全绕行" }, keywords: ["safe", "detour"] }, { id: "shortVsLong", label: { en: "Short-term vs long-term rewards", zh: "短期与长期奖励" }, keywords: ["short-term", "long-term", "sooner"] }], module: "mdp", href: "/mdp#experiment", title: { en: "Change the discount factor", zh: "改变折扣因子" }, instruction: { en: "Run value iteration on the Risky shortcut (cliff) preset with two discount factors and save one run.", zh: "在“危险捷径（悬崖）”预设上用两个折扣因子运行值迭代，并保存一次运行。" } },
      { id: "mdp-practice", kind: "practice", module: "mdp", need: 3, href: "/exam?topic=mdp", title: { en: "Practise three MDP questions", zh: "练习三道 MDP 题" }, instruction: { en: "Answer at least three MDP questions, including one value-iteration trace.", zh: "回答至少三道 MDP 题，包括一道值迭代追踪题。" } },
      { id: "rl-run", kind: "experiment", module: "reinforcement", match: "q-learning", href: "/reinforcement#experiment", title: { en: "Learn the same grid without a model", zh: "不用模型学习同一个网格" }, instruction: { en: "Train Q-learning on a gridworld, compare its policy with value iteration, and save the run.", zh: "在网格世界上训练 Q-learning，把它的策略与值迭代比较，并保存。" } },
      { id: "rl-practice", kind: "practice", module: "reinforcement", need: 3, href: "/exam?topic=reinforcement", title: { en: "Practise three RL questions", zh: "练习三道强化学习题" }, instruction: { en: "Answer at least three reinforcement-learning questions.", zh: "回答至少三道强化学习题。" } },
    ],
  },
  {
    id: "representation",
    title: { en: "Representation: agents, logic and plans", zh: "表示：智能体、逻辑与规划" },
    question: { en: "How does the choice of representation decide what an agent can reason about?", zh: "表示方式的选择如何决定智能体能推理什么？" },
    steps: [
      { id: "agents-run", kind: "experiment", module: "agents", href: "/agents#experiment", title: { en: "Make a reflex agent fail", zh: "让反射型智能体失败" }, instruction: { en: "Switch the environment to partially observable, watch how the simple reflex agent copes without memory, and save the run.", zh: "把环境切换为部分可观测，观察没有记忆的简单反射型智能体如何应对，并保存。" } },
      { id: "logic-run", kind: "experiment", module: "logic", href: "/logic#experiment", title: { en: "Chain Horn rules forward", zh: "前向链接 Horn 规则" }, instruction: { en: "Write a small Horn knowledge base, step through forward chaining, and save it.", zh: "写一个小的 Horn 知识库，逐步执行前向链接，并保存。" } },
      { id: "logic-practice", kind: "practice", module: "logic", need: 3, href: "/exam?topic=logic", title: { en: "Practise three logic questions", zh: "练习三道逻辑题" }, instruction: { en: "Answer at least three logic questions, including one on entailment.", zh: "回答至少三道逻辑题，包括一道关于蕴涵的题。" } },
      { id: "planning-run", kind: "experiment", presets: [{ id: "sussman", label: { en: "Sussman anomaly", zh: "Sussman 异常" }, keywords: ["sussman", "subgoal", "interleav", "mutex"] }, { id: "keydoor", label: { en: "Key and Door", zh: "钥匙与门 (Key and Door)" }, keywords: ["dead end", "irreversible", "key"] }, { id: "delivery", label: { en: "Package Delivery", zh: "包裹配送 (Package Delivery)" }, keywords: ["package", "delivery", "truck", "greedy"] }, { id: "robot", label: { en: "Robot Navigation", zh: "机器人导航 (Robot Navigation)" }, keywords: ["robot", "room", "navigation"] }], module: "planning", href: "/planning#experiment", title: { en: "Plan the Sussman anomaly", zh: "规划 Sussman 异常" }, instruction: { en: "Load the Sussman anomaly, compare BFS, A* with h_max and GraphPlan, and save the plan.", zh: "载入 Sussman 异常，比较 BFS、h_max 的 A* 与 GraphPlan，并保存规划。" } },
      { id: "planning-practice", kind: "practice", module: "planning", need: 3, href: "/exam?topic=planning", title: { en: "Practise three planning questions", zh: "练习三道规划题" }, instruction: { en: "Answer at least three planning questions.", zh: "回答至少三道规划题。" } },
    ],
  },
  {
    id: "games",
    title: { en: "Multiple agents: when your best move depends on theirs", zh: "多智能体：最佳行动取决于对方" },
    question: { en: "When does individually rational play lead to a collectively bad outcome?", zh: "个体理性的行动何时会导致集体不利的结果？" },
    steps: [
      { id: "games-read", kind: "visit", module: "multi-agent", href: "/multi-agent#motivation", title: { en: "Read best responses and equilibria", zh: "阅读最佳响应与均衡" }, instruction: { en: "Read how best responses define a Nash equilibrium.", zh: "阅读最佳响应如何定义纳什均衡。" } },
      { id: "games-run", kind: "experiment", module: "multi-agent", href: "/multi-agent#experiment", title: { en: "Edit a payoff matrix", zh: "编辑收益矩阵" }, instruction: { en: "Change the Prisoner's Dilemma payoffs until cooperation becomes an equilibrium, and save the game.", zh: "修改囚徒困境的收益直到合作成为均衡，并保存该博弈。" } },
      { id: "games-practice", kind: "practice", module: "multi-agent", need: 3, href: "/exam?topic=multi-agent", title: { en: "Practise three game questions", zh: "练习三道博弈题" }, instruction: { en: "Answer at least three multi-agent questions, including alpha-beta.", zh: "回答至少三道多智能体题，包括 alpha-beta。" } },
      { id: "games-mastery", kind: "mastery", module: "multi-agent", href: "/exam?topic=multi-agent", title: { en: "Demonstrate mastery", zh: "证明掌握" }, instruction: { en: "Meet the mastery rule for multi-agent systems.", zh: "达到多智能体系统的掌握标准。" } },
    ],
  },
  {
    id: "research",
    title: { en: "Research track: should the agent rethink its strategy?", zh: "研究路线：智能体是否应重新考虑策略？" },
    question: { en: "Is an improvement caused by meta-reasoning, or by extra computation? (Exploratory, not course content.)", zh: "改进是由元推理带来的，还是由额外计算带来的？（探索性内容，非课程内容。）" },
    steps: [
      { id: "meta-read", kind: "visit", module: "meta-reasoning", href: "/meta-reasoning#motivation", title: { en: "Read the research question", zh: "阅读研究问题" }, instruction: { en: "Read the sandbox's framing and note what it does not claim.", zh: "阅读沙盒的问题设定，并注意它没有声称什么。" } },
      { id: "meta-batch", kind: "experiment", keywords: ["seed", "batch", "overhead", "success rate"], module: "meta-reasoning", match: "^batch", href: "/meta-reasoning#experiment", title: { en: "Run a 30-seed batch", zh: "运行 30 个种子的批量实验" }, instruction: { en: "Write your hypothesis in the prompts, then run the batch on identical seeds.", zh: "先在提示中写下假设，再在相同的种子上运行批量实验。" } },
      { id: "meta-sweep", kind: "experiment", keywords: ["sweep", "switching cost", "reliability", "budget"], module: "meta-reasoning", match: "^sweep", href: "/meta-reasoning#experiment", title: { en: "Find where it loses", zh: "找到它失败的地方" }, instruction: { en: "Run a parameter sweep and find a setting where meta-reasoning does worse than the fixed strategy.", zh: "运行参数扫描，找到元推理比固定策略更差的设置。" } },
      { id: "meta-notebook", kind: "experiment", module: "meta-reasoning", match: "^batch-saved$", href: "/meta-reasoning#experiment", title: { en: "Record it in the notebook", zh: "记入笔记本" }, instruction: { en: "Save the batch with your notes, including one alternative explanation.", zh: "把批量结果连同笔记一起保存，并写下一个替代解释。" } },
      { id: "meta-study", kind: "practice", module: "meta-reasoning", need: 3, questions: STUDY_QUESTIONS, href: STUDY_PATH, title: { en: "Read the selection study, then practise it", zh: "阅读选择研究，然后练习" }, instruction: { en: "Read the walkthrough of the selection study, then use its “Practise this section” links to answer at least three of the questions drawn from it, at least one correctly.", zh: "阅读选择研究的演练页，然后用其中的“练习这一节”链接回答至少三道取自它的题，至少答对一道。" } },
    ],
  },
];
