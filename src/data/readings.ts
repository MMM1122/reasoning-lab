/** Curated 2026-12-27. All papers are optional, even for calendar topics.
 * The final question in each entry is an original exercise for this site. */
export const checked = "2026-12-27";
export const book = "https://artint.info/3e/html/ArtInt3e";
export const historyUrl = "https://www.cs.ubc.ca/~poole/cs322/2020/";
export const timetable = "https://www.cs.ubc.ca/courses";
export const protocol = "https://modelcontextprotocol.io/docs/learn/architecture";
export type Pair = [en: string, zh: string];
type Guide = { chapter: string; start: Pair; extra: Pair };
export const guide = {
  agents: {
    chapter: "2",
    start: [
      "Trace a percept through memory to an action. What survives the next step?",
      "从一次感知追踪到行动。下一轮还能用到哪些信息？",
    ],
    extra: ["Belief filtering, paid verification, retrieval and tool reliability", "信念滤波、付费复核、检索与工具可靠性"],
  },
  logic: {
    chapter: "5",
    start: [
      "Separate truth in one model from entailment across all models.",
      "区分在一个模型中为真与在所有满足前提的模型中都成立。",
    ],
    extra: ["Resolution strategies, tabling and neural proposals for formal proofs", "归结策略、表格化推理和神经模型辅助证明"],
  },
  constraints: {
    chapter: "4",
    start: [
      "Remove unsupported values, then check whether a complete assignment exists.",
      "先删去缺少支持的取值，再检验是否存在完整赋值。",
    ],
    extra: ["AC-4, soft constraints and learned candidate improvement", "AC-4、软约束与学习式候选解改进"],
  },
  search: {
    chapter: "3",
    start: [
      "Compare frontier order, path cost and the conditions for optimality.",
      "比较边界队列的顺序、路径代价与最优性条件。",
    ],
    extra: ["Weighted A*, memory-bounded search, Tree of Thoughts and reranking", "加权 A*、内存受限搜索、思维树与检索重排"],
  },
  planning: {
    chapter: "6",
    start: [
      "Replay a plan and check each precondition before applying its effects.",
      "回放计划，每一步先核对前置条件，再应用动作效果。",
    ],
    extra: ["SAT planning, abstractions and tool-use benchmarks", "SAT 规划、抽象启发式与工具调用基准"],
  },
  bayesian: {
    chapter: "9",
    start: [
      "Factor a joint distribution, enter evidence and normalize the query.",
      "分解联合分布，代入证据，再归一化查询结果。",
    ],
    extra: ["Rejection sampling, intervention, causal bounds and filtering", "拒绝采样、干预、因果效应界与滤波"],
  },
  decision: {
    chapter: "12.S2",
    start: ["Compare actions using preferences, probabilities and expected utility.", "用偏好、概率与期望效用比较行动。"],
    extra: ["Value of information, prospect theory and active feature acquisition", "信息价值、前景理论与主动特征获取"],
  },
  mdp: {
    chapter: "12.S5",
    start: [
      "Trace a Bellman update. What must the state retain for a policy to work?",
      "追踪一次贝尔曼更新。策略正常工作要求状态保留什么？",
    ],
    extra: ["POMDPs, delayed observations and learned world models", "部分可观测决策、延迟观测与学习得到的世界模型"],
  },
  reinforcement: {
    chapter: "13",
    start: ["Use a sampled reward and next state to update action values.", "用采样得到的奖励和下一状态更新动作价值。"],
    extra: ["Actor–critic, policy gradients and language-model reasoning", "演员–评论家方法、策略梯度与语言模型推理"],
  },
  "multi-agent": {
    chapter: "14",
    start: [
      "Identify each player's objective and best response to the other player.",
      "找出每个参与者的目标和对另一方策略的最佳回应。",
    ],
    extra: ["Repeated games, regret matching and group reasoning", "重复博弈、遗憾匹配与群体推理"],
  },
  "meta-reasoning": {
    chapter: "1",
    start: [
      "Measure both the benefit of switching strategies and the cost of the monitor.",
      "同时衡量切换策略的收益和监控本身的代价。",
    ],
    extra: [
      "Entire lab, including the site's own experiments and selection study",
      "整个模块，包括本站的模拟实验与策略选择研究",
    ],
  },
} satisfies Record<string, Guide>;
export type Topic = keyof typeof guide;
export const topics = Object.keys(guide) as Topic[];
export function chapterURL(topic: Topic) {
  return book + ".Ch" + guide[topic].chapter + ".html";
}
export type Reading = {
  id: string;
  topic: Topic;
  year: number;
  venue: string;
  authors: string;
  title: string;
  url: string;
  status: "published" | "preprint";
  result: Pair;
  boundary: Pair;
  prompt: Pair;
};
export const readings: Reading[] = [
  {
    id: "trident",
    topic: "agents",
    year: 2026,
    venue: "Findings of EMNLP",
    authors: "Jiaqing Li et al.",
    status: "published",
    title: "Agent-Trident: A Three-Level Progressive Diagnostic Benchmark for Tool-Use Hallucination in LLM Agents",
    url: "https://aclanthology.org/2026.findings-emnlp.1862/",
    result: [
      "The benchmark separates deciding whether to use a tool, planning its use and executing the call.",
      "基准把工具使用拆成判断是否需要工具、安排调用步骤和执行调用，分别定位失败。",
    ],
    boundary: [
      "Task completion alone cannot identify the failed stage. The fog simulator isolates only a subset of these decisions.",
      "最终成功率不能定位错误发生在哪一步。雾中选路仅模拟其中部分决策。",
    ],
    prompt: [
      "Keep the same seed. Did a bad route come from skipping a check or trusting a bad report?",
      "固定种子。走错路是因为没有复核，还是复核后信了错误报告？",
    ],
  },
  {
    id: "react",
    topic: "agents",
    year: 2023,
    venue: "ICLR",
    authors: "Shunyu Yao et al.",
    status: "published",
    title: "ReAct: Synergizing Reasoning and Acting in Language Models",
    url: "https://openreview.net/pdf?id=WE_vluYUL-X",
    result: [
      "ReAct interleaves reasoning steps with actions that return new observations.",
      "ReAct 交替进行推理和行动，下一步可以用到行动带回的新观察。",
    ],
    boundary: [
      "The paper tests particular tasks and prompting strategies. A tool response can itself be wrong.",
      "实验针对特定任务和提示策略。工具返回的信息也可能出错。",
    ],
    prompt: [
      "Compare seeds 5 and 7. Which evidence justified changing the route before the outcome was known?",
      "对比种子 5 和 7。在揭晓结果之前，有什么证据支持改道？",
    ],
  },
  {
    id: "rag",
    topic: "agents",
    year: 2020,
    venue: "NeurIPS",
    authors: "Patrick Lewis et al.",
    status: "published",
    title: "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks",
    url: "https://proceedings.neurips.cc/paper/2020/hash/6b493230205f780e1bc26945df7481e5-Abstract.html",
    result: [
      "The model combines learned parameters with passages retrieved from an external index.",
      "模型结合参数中的知识和外部索引检索到的段落生成回答。",
    ],
    boundary: [
      "Passage retrieval does not establish freshness, source independence or a calibrated posterior.",
      "检索结果本身无法保证时效性、来源独立性或后验校准。",
    ],
    prompt: [
      "If two excerpts quote the same dispatch, how many independent observations do you have?",
      "若两段材料引用同一份调度单，你实际有几条独立观测？",
    ],
  },
  {
    id: "toolbench",
    topic: "agents",
    year: 2026,
    venue: "arXiv · 2606.25819",
    authors: "Yang Tian et al.",
    status: "preprint",
    title: "Beyond Function Calling: Benchmarking Tool-Using Agents under Tool-Environment Unreliability",
    url: "https://arxiv.org/abs/2606.25819",
    result: [
      "ToolBench-X tests whether agents recover from injected tool failures and cross-source conflicts.",
      "ToolBench-X 主动引入工具故障与来源冲突，测试智能体能否恢复。",
    ],
    boundary: [
      "These tasks have designed recovery paths. Some real failures leave no usable alternative.",
      "基准特意保留了恢复路径，真实故障可能没有可行替代方案。",
    ],
    prompt: [
      "What observable signal should trigger a retry, a different source or a stop?",
      "什么信号分别足以触发重试、换来源或停止？",
    ],
  },
  {
    id: "geometry",
    topic: "logic",
    year: 2024,
    venue: "Nature · 625, 476–482",
    authors: "Trieu H. Trinh et al.",
    status: "published",
    title: "Solving olympiad geometry without human demonstrations",
    url: "https://doi.org/10.1038/s41586-023-06747-5",
    result: [
      "AlphaGeometry uses a language model to propose auxiliary constructions that enable symbolic deduction.",
      "AlphaGeometry 用语言模型提出辅助构造，让符号演绎可以继续。",
    ],
    boundary: [
      "The formal geometry setting supplies precise rules for checking a proof. Open-ended text rarely supplies them.",
      "形式几何有精确的证明检查规则。开放文本通常不具备这个条件。",
    ],
    prompt: [
      "Add a proposed fact to a Horn-rule example. Which conclusions now rely on that unproved fact?",
      "给 Horn 规则例子加一条候选事实。哪些结论从此依赖这条尚未证明的事实？",
    ],
  },
  {
    id: "csp",
    topic: "constraints",
    year: 2025,
    venue: "ICML",
    authors: "Yudong Xu et al.",
    status: "published",
    title: "Self-Supervised Transformers as Iterative Solution Improvers for Constraint Satisfaction",
    url: "https://proceedings.mlr.press/v267/xu25q.html",
    result: [
      "The authors train a Transformer to improve candidate assignments using differentiable approximations to constraints.",
      "研究者以约束的可微近似引导训练，让 Transformer 迭代改进候选赋值。",
    ],
    boundary: [
      "Reducing violations does not certify feasibility or prove that no solution exists.",
      "减少违规数仍不足以证明解可行，也无法证明问题无解。",
    ],
    prompt: [
      "On the same colouring instance, what can complete backtracking certify after local repair stalls?",
      "在同一张染色图上，局部修复停滞时，完整回溯能再证明什么？",
    ],
  },
  {
    id: "tot",
    topic: "search",
    year: 2023,
    venue: "NeurIPS",
    authors: "Shunyu Yao et al.",
    status: "published",
    title: "Tree of Thoughts: Deliberate Problem Solving with Large Language Models",
    url: "https://proceedings.neurips.cc/paper_files/paper/2023/hash/271db9922b8d1f4dd7aaef84ed5ac703-Abstract-Conference.html",
    result: [
      "Candidate reasoning steps form branches. A model scores intermediate states to guide exploration and backtracking.",
      "候选推理步骤形成分支，模型对中间状态打分，引导继续探索或回溯。",
    ],
    boundary: [
      "A model score need not bound the true remaining cost. The usual A* guarantee cannot simply be transferred.",
      "模型评分未必是剩余代价的下界，不能直接沿用 A* 的最优性保证。",
    ],
    prompt: [
      "Construct a search tree where beam width one discards the only successful branch.",
      "构造一棵搜索树，让宽度为 1 的束搜索丢弃唯一能成功的分支。",
    ],
  },
  {
    id: "rerank",
    topic: "search",
    year: 2026,
    venue: "Findings of ACL",
    authors: "Sahel Sharifymoghaddam & Jimmy Lin",
    status: "published",
    title: "Rerank Before You Reason: Analyzing Reranking Tradeoffs through Effective Token Cost in Deep Search Agents",
    url: "https://aclanthology.org/2026.findings-acl.1289/",
    result: [
      "On BrowseComp-Plus the authors compare spending tokens on ranking retrieved evidence versus longer reasoning.",
      "作者在 BrowseComp-Plus 上比较把 token 用于证据重排与用于更长推理的效果。",
    ],
    boundary: [
      "Their cost measure depends on the pipeline. One graph expansion has no fixed token equivalent.",
      "成本指标依赖检索流程，一次图节点展开无法固定换算为多少 token。",
    ],
    prompt: [
      "At a fixed budget, when would better ordering beat expanding another level?",
      "固定预算下，何时改善排序比多展开一层更有用？",
    ],
  },
  {
    id: "plan",
    topic: "planning",
    year: 2023,
    venue: "NeurIPS · Datasets and Benchmarks",
    authors: "Karthik Valmeekam et al.",
    status: "published",
    title: "PlanBench: An Extensible Benchmark for Evaluating Large Language Models on Planning and Reasoning about Change",
    url: "https://proceedings.neurips.cc/paper_files/paper/2023/hash/7a92bcdede88c7afd108072faf5485c8-Abstract.html",
    result: [
      "PlanBench uses explicit action models to test plan generation and reasoning about state changes.",
      "PlanBench 用显式动作模型检验计划生成和状态变化推理。",
    ],
    boundary: [
      "Model results reflect the systems tested at publication. The evaluation design is reusable.",
      "论文的成绩对应发表时测试的系统，评测设计仍可复用。",
    ],
    prompt: [
      "Rename the blocks while preserving the rules. Should the shortest plan length change?",
      "只给积木改名，保持规则不变。最短计划长度应该改变吗？",
    ],
  },
  {
    id: "plan-xl",
    topic: "planning",
    year: 2026,
    venue: "EMNLP",
    authors: "Jiayu Liu et al.",
    status: "published",
    title: "PlanBench-XL: Evaluating Long-Horizon Planning of LLM Tool-Use Agents in Large-Scale Tool Ecosystems",
    url: "https://aclanthology.org/2026.emnlp-main.385/",
    result: [
      "Agents retrieve tools and use intermediate results to select later calls. Optional disruptions block planned routes.",
      "智能体需要检索工具，再用中间结果选择后续调用。可选的干扰会阻断原计划。",
    ],
    boundary: [
      "This is a retail tool environment. Directly comparing its scores with classical PlanBench would mix tasks and metrics.",
      "这里模拟零售工具环境。与经典 PlanBench 直接比较分数会混淆任务和指标。",
    ],
    prompt: [
      "Remove one action from a valid plan. Can you repair the suffix without replanning the prefix?",
      "从可行计划里撤掉一个动作。能否保留已执行的前缀，只修复后半段？",
    ],
  },
  {
    id: "causal",
    topic: "bayesian",
    year: 2024,
    venue: "UAI",
    authors: "Alexis Bellot",
    status: "published",
    title: "Towards Bounding Causal Effects under Markov Equivalence",
    url: "https://proceedings.mlr.press/v244/bellot24a.html",
    result: [
      "The paper studies bounds on intervention effects when several compatible graphs remain possible.",
      "多个相容因果图尚不能区分时，论文研究干预效应的上下界。",
    ],
    boundary: [
      "Observational agreement alone cannot generally orient every edge or identify a unique intervention effect.",
      "观测分布一致通常不足以确定每条边的方向，也未必能唯一识别干预效果。",
    ],
    prompt: [
      "Compare X → Y and X ← Y with the same joint table. What changes when you set X externally?",
      "为 X → Y 与 X ← Y 构造同一联合分布。外部设定 X 时结果有何差异？",
    ],
  },
  {
    id: "measure",
    topic: "decision",
    year: 2026,
    venue: "ICML",
    authors: "Yuta Kobayashi et al.",
    status: "published",
    title: "Learning-To-Measure: In-Context Active Feature Acquisition",
    url: "https://proceedings.mlr.press/v306/kobayashi26a.html",
    result: [
      "The acquisition agent uses uncertainty to choose which missing feature to measure next.",
      "系统根据不确定性，选择下一项值得测量的缺失特征。",
    ],
    boundary: [
      "High information gain can leave the best action unchanged. Net utility also depends on measurement cost.",
      "信息增益很高时，最优动作仍可能不变。净效用还取决于测量成本。",
    ],
    prompt: [
      "Find a paid test that changes a posterior but has zero gross decision value.",
      "找一个能改变后验、却在扣费前就没有决策价值的付费检测。",
    ],
  },
  {
    id: "delay",
    topic: "mdp",
    year: 2026,
    venue: "L4DC",
    authors: "Armin Karamzade et al.",
    status: "published",
    title: "Model-Based Reinforcement Learning under Random Observation Delays",
    url: "https://proceedings.mlr.press/v331/karamzade26a.html",
    result: [
      "A model-based filter updates beliefs as delayed observations arrive, including in a Dreamer world model.",
      "研究用模型滤波器处理陆续到达的延迟观测，并在 Dreamer 世界模型中验证方法。",
    ],
    boundary: [
      "The paper studies random delays. A wrong reading and a late reading require different observation models.",
      "论文研究随机延迟。读数错误与读数迟到需要不同的观测模型。",
    ],
    prompt: [
      "If a report is two steps old, what history must you retain to interpret it now?",
      "一条报告晚到了两步。为了在当下解释它，需要保留什么历史？",
    ],
  },
  {
    id: "r1",
    topic: "reinforcement",
    year: 2025,
    venue: "Nature · 645, 633–638",
    authors: "",
    status: "published",
    title: "DeepSeek-R1 incentivizes reasoning in LLMs through reinforcement learning",
    url: "https://doi.org/10.1038/s41586-025-09422-z",
    result: [
      "The study uses reinforcement learning with verifiable rewards to train language-model reasoning behaviours.",
      "研究使用可验证的奖励，通过强化学习训练语言模型的推理行为。",
    ],
    boundary: [
      "A reward for the final answer does not certify every intermediate step. Gridworld Q-learning is a conceptual bridge only.",
      "终点奖励无法证明每个中间步骤都有效。网站的表格 Q 学习仅用于对照基础概念。",
    ],
    prompt: [
      "If two paths receive the same terminal reward, what signal could distinguish their costs?",
      "两条路径的终点奖励相同。需要什么信号才能区分路径代价？",
    ],
  },
  {
    id: "debate",
    topic: "multi-agent",
    year: 2026,
    venue: "TACL",
    authors: "Jihwan Oh et al.",
    status: "published",
    title: "From Belief Entrenchment to Robust Reasoning in LLM Agents",
    url: "https://aclanthology.org/2026.tacl-1.58/",
    result: [
      "The paper studies how initial bias and converging debate dynamics can reinforce a shared error.",
      "论文研究初始偏差和讨论趋同如何让多个智能体共同强化错误。",
    ],
    boundary: [
      "The evaluation uses a particular debate setting. Agreement alone gives no guarantee of independent evidence.",
      "结论有特定辩论任务背景。意见一致并不保证证据独立。",
    ],
    prompt: [
      "Would three agents drawing on the same document count as three independent votes?",
      "三个智能体都依据同一份文件，能否按三张独立选票处理？",
    ],
  },
  {
    id: "compute",
    topic: "meta-reasoning",
    year: 2025,
    venue: "ICLR",
    authors: "Charlie Snell et al.",
    status: "published",
    title: "Scaling LLM Test-Time Compute Optimally Can be More Effective than Scaling Parameters for Reasoning",
    url: "https://proceedings.iclr.cc/paper_files/paper/2025/hash/1b623663fd9b874366f3ce019fdfdd44-Abstract-Conference.html",
    result: [
      "The authors compare ways to allocate inference computation according to the difficulty of math problems.",
      "研究者根据数学题难度，比较不同推理计算分配方法。",
    ],
    boundary: [
      "Their gains depend on the model, problem and verifier. Our threshold controller is an independent teaching example.",
      "收益取决于模型、任务和验证器。本站的阈值控制器是独立的教学例子。",
    ],
    prompt: [
      "Charge for the monitor. At what price does adaptive verification lose to using the current belief?",
      "给监控器计费。价格升到多高时，自适应复核会输给直接按信念行动？",
    ],
  },
];
