/** Optional research extension. This is a composable design map, not an official AI 322 taxonomy. */
export const frontierReviewed = "2026-12-30";
export type Pair = [string, string];
export type Source = { title: string; label: string; zhLabel: string; url: string; note: Pair };
export type Axis = "world" | "belief" | "compute" | "shield" | "multi" | "memory";
export type Control = { label: Pair; min: number; max: number; step: number; initial: number };
export type Frontier = {
  id: Axis; title: Pair; question: Pair; bridge: Pair; mechanism: Pair; distinction: Pair;
  failure: Pair; equation: string; experiment: Pair; controls: Control[]; sources: Source[];
  links: { href: string; label: Pair }[];
};
export const frontiers: Frontier[] = [
  {
    id: "world", title: ["Learned dynamics & world models", "学习式动力学与世界模型"],
    question: ["What will happen if I act differently?", "如果换一个行动，未来会怎样？"],
    bridge: ["From a fixed transition model and MDP planning to learned dynamics and imagined rollouts.", "从固定转移模型与马尔可夫决策过程规划，到学习动力学及想象轨迹。"],
    mechanism: ["Fit a predictive model from interaction, choose policies or evaluate candidate actions in its latent space, then replan after observing reality. Dreamer learns a latent dynamics/reward model for imagination-trained control; action-conditioned JEPA predicts future embeddings.", "从交互中学习预测模型，在潜空间训练策略或评估候选动作，观察现实后重新规划。Dreamer 学习潜在动力学和奖励模型，利用想象训练控制策略；动作条件联合嵌入预测架构预测未来表示。"],
    distinction: ["Model-free RL learns a policy/value without an explicit predictive dynamics model. JEPA is a representation/prediction objective, not a complete agent; a VLA may directly map vision and language to actions without planning in a world model.", "无模型强化学习不需要显式预测动力学。联合嵌入预测架构是一种表示和预测目标，不等于完整智能体；视觉语言动作模型也可以直接输出动作，而不通过世界模型规划。"],
    failure: ["Latent prediction can omit control-relevant variables; compounding rollout error, distribution shift and exploitation of model errors undermine planning. Prediction conditioned on an action is not automatically an identified causal counterfactual.", "潜空间预测可能遗漏控制相关变量；长轨迹误差累积、分布变化及利用模型误差都会损害规划。动作条件预测并不天然等于可识别的因果反事实。"],
    equation: String.raw`\hat z_{t+1}=f_\theta(z_t,a_t),\quad \hat G=\sum_{k=0}^{H-1}\gamma^k\hat r_{t+k}`,
    experiment: ["A learned tabular transition estimate sees 20 past crossings; route A costs 2 plus 10 on failure, route B costs 5. Change the training failures and the true test failure chance independently. This is a one-step analogue, not a neural world model.", "学习式表格转移估计使用过去 20 次穿越。路线甲代价为 2，失败另加 10；路线乙代价为 5。独立调节训练失败数和测试真实失败概率。这只是单步类比，不是神经世界模型。"],
    controls: [
      { label: ["Training failures (out of 20)", "训练失败次数（共 20 次）"], min: 0, max: 20, step: 1, initial: 3 },
      { label: ["Test failure probability", "测试失败概率"], min: 0, max: 1, step: .05, initial: .55 }
    ],
    sources: [
      { title: "UC Berkeley CS 285 — Deep Reinforcement Learning (Spring 2026)", label: "Public course · 2026", zhLabel: "公开课程 · 2026", url: "https://rail.eecs.berkeley.edu/deeprlcourse-sp26/", note: ["Start with model-based RL and model-based policy learning.", "先学习基于模型的强化学习与基于模型的策略学习。"] },
      { title: "Hafner et al. — Mastering diverse control tasks through world models", label: "Nature · 2025", zhLabel: "期刊论文 · 2025", url: "https://www.nature.com/articles/s41586-025-08744-2", note: ["DreamerV3: learn imagined trajectories for control; compare model learning and actor learning.", "研究想象轨迹如何训练控制策略；区分模型学习与行动策略学习。"] },
      { title: "V-JEPA 2: Self-Supervised Video Models Enable Understanding, Prediction and Planning", label: "arXiv · 2025 (preprint link)", zhLabel: "预印本链接 · 2025", url: "https://arxiv.org/abs/2506.09985", note: ["Read the action-conditioned planning experiments; latent prediction alone is not a controller.", "重点阅读动作条件规划实验；潜空间预测本身不是控制器。"] },
      { title: "The Planning Limits of Latent World Models", label: "arXiv · 2026 (preprint)", zhLabel: "预印本 · 2026", url: "https://arxiv.org/abs/2609.39235", note: ["A useful counterpoint: study the effect of rollout horizon on action ranking; claims remain provisional.", "反面视角：研究预测时域如何影响动作排序；结论仍待进一步验证。"] },
      { title: "Kim et al. — OpenVLA: An Open-Source Vision-Language-Action Model", label: "CoRL 2024 · PMLR 2025", zhLabel: "会议论文 · 2024（文集 2025）", url: "https://proceedings.mlr.press/v270/kim25c.html", note: ["Contrast an action-output policy with predictive model-based planning.", "对比直接输出动作的策略与基于预测模型的规划。"] }
    ],
    links: [{ href: "/reinforcement", label: ["Dyna and reinforcement learning", "强化学习与模型学习"] }, { href: "/mdp", label: ["MDP planning", "马尔可夫决策规划"] }]
  },
  {
    id: "belief", title: ["Belief-space planning & information acquisition", "信念空间规划与信息获取"],
    question: ["Is paying for another observation worthwhile?", "再买一次观测值得吗？"],
    bridge: ["From Bayes, decision networks and expected utility to sequential sensing and POMDP planning.", "从贝叶斯、决策网络与期望效用到序贯观测与部分可观测决策规划。"],
    mechanism: ["Maintain a posterior over hidden states, model observation-generating actions and plan over future beliefs. POMDP agents can optimize the instrumental value of information; active inference uses a generative model and an expected-free-energy objective combining preference and epistemic terms.", "维护隐藏状态的后验分布，建模产生观测的动作并对未来信念规划。部分可观测决策可以优化信息的工具性价值；主动推理采用生成模型及结合偏好与认知项的期望自由能目标。"],
    distinction: ["Neither POMDPs nor active inference is newly invented. They are related but not interchangeable: maximizing expected reward is not generally equivalent to minimizing expected free energy. Information gain alone is not decision value.", "部分可观测决策与主动推理并非新发明，两者相关但不可互换：最大化期望奖励通常不等于最小化期望自由能；信息增益也不等于决策价值。"],
    failure: ["Wrong likelihoods, dependent evidence, miscalibrated priors or overly expensive sensing can make additional observations harmful in practice.", "错误的似然、相关证据、失准的先验或过高的观测成本，都可能让额外观测在实际中有害。"],
    equation: String.raw`b'(s')\propto P(o\mid s',a)\sum_sP(s'\mid s,a)b(s),\quad \mathrm{EVSI}=\mathbb E_o[\max_a EU(a\mid o)]-\max_a EU(a)`,
    experiment: ["Hidden hazard prior 35%. A risky crossing loses 10 if unsafe; a detour costs 4. A binary test has symmetric accuracy; inspect only when its expected loss reduction exceeds its price. This exact one-step decision is not a full POMDP or active-inference solver.", "隐藏危险先验为 35%。直接穿越在不安全时损失 10；绕行代价 4。二元检测具有对称准确率，只有期望损失降幅超过价格才复核。这是精确单步决策，并非完整求解器。"],
    controls: [
      { label: ["Test accuracy", "检测准确率"], min: .5, max: 1, step: .05, initial: .8 },
      { label: ["Test price", "检测价格"], min: 0, max: 4, step: .1, initial: .5 }
    ],
    sources: [
      { title: "Kochenderfer, Wheeler & Wray — Algorithms for Decision Making", label: "Open textbook · MIT Press 2022", zhLabel: "公开教材 · 2022", url: "https://www.algorithmsbook.com/files/dm.pdf", note: ["Read partial observability, belief updates and online planning.", "学习部分可观测性、信念更新及在线规划。"] },
      { title: "Silver & Veness — Monte-Carlo Planning in Large POMDPs", label: "NeurIPS · 2010", zhLabel: "经典会议论文 · 2010", url: "https://papers.nips.cc/paper_files/paper/2010/hash/edfbe1afcf9246bb0d40eb4d8027d90f-Abstract.html", note: ["POMCP combines belief sampling and Monte Carlo tree search.", "理解信念采样与蒙特卡洛树搜索的结合。"] },
      { title: "Parr, Pezzulo & Friston — Active Inference", label: "MIT Press textbook · 2022", zhLabel: "教材 · 2022", url: "https://mitpress.mit.edu/9780262045353/active-inference/", note: ["Study the objective and generative model separately from POMDP expected reward.", "将其目标函数及生成模型与部分可观测决策的期望奖励区分开。"] },
      { title: "Nuijten et al. — What Type of Inference is Active Inference?", label: "UAI · 2026", zhLabel: "会议论文 · 2026", url: "https://proceedings.mlr.press/v337/nuijten26a.html", note: ["Compare inference-based planning objectives and epistemic channels in tested grid environments.", "对比推断式规划目标及测试网格中的认知信息通道。"] }
    ],
    links: [{ href: "#explorer", label: ["Fog crossing", "雾中选路"] }, { href: "/decision", label: ["Value of information", "信息价值"] }, { href: "/mdp", label: ["Tiger POMDP", "老虎部分可观测决策"] }]
  },
  {
    id: "compute", title: ["Adaptive computation & metareasoning", "自适应计算与元推理"],
    question: ["When is another unit of thinking worth its cost?", "再多一步思考何时值得？"],
    bridge: ["From heuristic search and bounded resources to decisions about which computation to perform.", "从启发式搜索与资源限制，到决定执行哪项计算。"],
    mechanism: ["An object-level policy solves the task; a metalevel controller decides whether to search, sample, verify, switch algorithms or stop. Estimate expected improvement in the decision and subtract time/compute cost.", "对象层策略求解任务；元层控制器决定是否搜索、采样、验证、切换算法或停止。估计决策的期望改善，再扣除时间和计算成本。"],
    distinction: ["Test-time compute usually changes inference, not model weights. MCTS is one possible search mechanism, not synonymous with LLM reasoning; System 2 is an analogy rather than evidence of human cognition.", "测试时计算一般改变推断过程而非模型权重。蒙特卡洛树搜索是可能的搜索机制之一，不等于语言模型推理；双系统中的慢思考是类比，不是人类认知机制的证据。"],
    failure: ["A verifier can be miscalibrated or biased toward the generator's errors. More samples may be correlated; latency, wrong stopping rules and monitoring overhead can outweigh their benefit.", "验证器可能失准或与生成器共享错误；更多样本可能相互相关，延迟、错误停止规则与监控成本可能超过收益。"],
    equation: String.raw`\mathrm{VOC}(c)=\mathbb E[V(b\mid c)]-V(b)-\mathrm{cost}(c)`,
    experiment: ["Independent candidates each have a fixed 35% chance of success, perfectly recognized by an oracle. Failure costs 10. Compare a single attempt with the optimal fixed number under a budget, accounting for every attempt. The oracle and independence assumptions are deliberately unrealistic.", "每个独立候选有固定 35% 成功率，由理想验证器完美识别；失败损失为 10。将单次尝试与预算内最佳固定次数比较，计入每次尝试成本。独立性及完美验证是假设。"],
    controls: [
      { label: ["Cost per candidate", "每个候选的成本"], min: 0, max: 5, step: .1, initial: .5 },
      { label: ["Maximum candidates", "最多候选数"], min: 1, max: 12, step: 1, initial: 8 }
    ],
    sources: [
      { title: "Snell et al. — Scaling LLM Test-Time Compute Optimally Can Be More Effective Than Scaling Parameters for Reasoning", label: "ICLR · 2025", zhLabel: "会议论文 · 2025", url: "https://proceedings.iclr.cc/paper_files/paper/2025/file/1b623663fd9b874366f3ce019fdfdd44-Paper-Conference.pdf", note: ["Study how difficulty changes the usefulness of verifier-guided search and adaptive sampling.", "研究难度如何影响验证器引导搜索及自适应采样的价值。"] },
      { title: "Bilal et al. — What If We Allocate Test-Time Compute Adaptively?", label: "ICML · 2026", zhLabel: "会议论文 · 2026", url: "https://proceedings.mlr.press/v306/bilal26a.html", note: ["Contemporary verifier-guided adaptive computation; examine benchmark and resource assumptions.", "现代验证器引导的自适应计算；检查基准与资源假设。"] },
      { title: "Plan and Budget: Effective and Efficient Test-Time Scaling on Reasoning Large Language Models", label: "ICLR · 2026", zhLabel: "会议论文 · 2026", url: "https://proceedings.iclr.cc/paper_files/paper/2026/hash/ae8d4084f418bb51575c2ca6c658a05b-Abstract-Conference.html", note: ["Compare explicit budgeting with fixed inference strategies.", "对比显式预算规划与固定推断策略。"] }
    ],
    links: [{ href: "/meta-reasoning", label: ["Metareasoning laboratory", "元推理实验室"] }, { href: "/search", label: ["Search and cost", "搜索与成本"] }]
  },
  {
    id: "shield", title: ["Neuro-symbolic control & runtime safety", "神经符号控制与运行时安全"],
    question: ["What must never happen, even if reward is high?", "即使收益很高，什么也绝不能发生？"],
    bridge: ["From CSP, logic and planning preconditions to learned proposals constrained by formal specifications.", "从约束满足、逻辑与规划前置条件，到受形式化规范约束的学习式候选动作。"],
    mechanism: ["Generate a candidate using a learned policy, then validate against a specification before execution; use an allowed fallback, replan or abstain if invalid. A shield may be synthesized from temporal logic or a safety game.", "用学习式策略生成候选动作，执行前按规范验证；无效时选择允许的后备动作、重新规划或拒绝行动。屏蔽器可通过时序逻辑或安全博弈合成。"],
    distinction: ["A heuristic guard, a formal shield and a proof checker are different. A hard rule is not just a large negative reward; formal guarantees apply only under the specified model, properties and enforcement assumptions.", "启发式护栏、形式化屏蔽器与证明检查器不同。硬约束不只是一个很大的负奖励；形式化保证只在规定的模型、属性和实施假设下成立。"],
    failure: ["An incomplete specification or inaccurate observed state can pass unsafe actions. Blocking every action can guarantee a narrow safety property while failing the task.", "不完整的规范或不准确的观测状态可能放行危险动作。阻止所有动作可能满足狭义安全属性，却无法完成任务。"],
    equation: String.raw`a^*=\arg\max_{a\in\mathcal A_{\mathrm{allowed}}(s)}Q(s,a)`,
    experiment: ["A robot has 6 energy units and must retain at least 2. It proposes a high-reward route needing a predicted energy draw; its fallback uses 2. The shield checks the prediction, while actual draw may differ by an unmodeled amount. This is a single-step rule, not a formally synthesized shield.", "机器人有 6 单位能量，必须保留至少 2。它提出一条高收益路线，预测消耗可调；后备路线消耗 2。屏蔽器检查预测值，而实际消耗可能存在未建模误差。这是单步规则，不是形式化合成屏蔽器。"],
    controls: [
      { label: ["Predicted draw of proposed action", "候选动作的预测消耗"], min: 1, max: 6, step: 1, initial: 4 },
      { label: ["Unmodeled extra draw on proposed action", "候选动作未建模额外消耗"], min: 0, max: 3, step: 1, initial: 1 }
    ],
    sources: [
      { title: "Alshiekh et al. — Safe Reinforcement Learning via Shielding", label: "AAAI · 2018", zhLabel: "经典会议论文 · 2018", url: "https://mlanthology.org/aaai/2018/alshiekh2018aaai-safe/", note: ["Understand how a synthesized reactive shield enforces specified temporal-logic properties.", "理解合成的反应式屏蔽器如何实施给定时序逻辑属性。"] },
      { title: "Safe Reinforcement Learning via Shielding under Partial Observability", label: "AAAI · 2023", zhLabel: "会议论文 · 2023", url: "https://ojs.aaai.org/index.php/AAAI/article/download/26723/26495", note: ["Explore what changes when the true state is hidden.", "研究真实状态隐藏后如何改变安全控制问题。"] },
      { title: "Soteria: Formally Verified Planning with Runtime Enforcement for Safe LLM Agents", label: "arXiv · 2026 (preprint link)", zhLabel: "预印本链接 · 2026", url: "https://arxiv.org/abs/2611.17880", note: ["Examines structured plans and enforcement for tool agents; read the specification assumptions.", "探讨工具智能体的结构化计划与运行时实施机制；阅读规范假设。"] }
    ],
    links: [{ href: "/logic", label: ["Logic and entailment", "逻辑与蕴涵"] }, { href: "/constraints", label: ["Constraint satisfaction", "约束满足"] }, { href: "/planning", label: ["Planning and preconditions", "规划与前置条件"] }]
  },
  {
    id: "multi", title: ["Multi-agent interaction & delegation", "多智能体互动与委派"],
    question: ["Who knows what, and whose objective is being optimized?", "谁掌握什么信息，又在优化谁的目标？"],
    bridge: ["From game theory and stochastic games to learned coordination, decentralized decisions and accountable delegation.", "从博弈论与随机博弈到学习式协作、分散决策及可问责委派。"],
    mechanism: ["Choose an interaction model: cooperative, competitive or mixed incentives. In MARL, agents learn interacting policies; centralized training and decentralized execution is one approach. Tool/LLM delegation additionally needs scope, permissions, evidence origin, success criteria and transfer of responsibility.", "先定义合作、竞争或混合激励。在多智能体强化学习中，各智能体学习相互作用的策略；集中训练与分散执行是一种方法。工具或语言模型委派还需要范围、权限、证据来源、成功标准及责任转移。"],
    distinction: ["A group of LLMs exchanging messages is not automatically MARL, and agreement is not equivalent to independent evidence or equilibrium. Model the data-generating process and incentives explicitly.", "多个语言模型交换消息不自动构成多智能体强化学习；一致意见也不等于独立证据或均衡。必须明确建模数据生成过程与激励。"],
    failure: ["Shared sources, correlated errors, conflicting incentives, nonstationarity and unaudited delegation can amplify mistakes instead of correcting them.", "同源信息、相关错误、激励冲突、非平稳性及未审计委派都可能放大错误，而非纠正错误。"],
    equation: String.raw`P(H\mid e_1,\ldots,e_n)\propto P(H)P(e_1,\ldots,e_n\mid H)`,
    experiment: ["Prior hazard chance 20%; independent source accuracy 70%. Several agents repeat one positive report exactly. Compare treating all messages as independent evidence with using the single original source. This is a provenance demonstration, not a MARL simulation.", "危险先验 20%，独立来源准确率 70%。多个智能体逐字转述一份阳性报告。比较把所有消息视为独立证据与只计算原始来源。这是来源追踪示例，不是多智能体强化学习模拟。"],
    controls: [{ label: ["Number of identical forwarded reports", "相同转述报告数量"], min: 1, max: 8, step: 1, initial: 4 }],
    sources: [
      { title: "Albrecht, Christianos & Schäfer — Multi-Agent Reinforcement Learning: Foundations and Modern Approaches", label: "Open textbook · MIT Press 2024", zhLabel: "公开教材 · 2024", url: "https://marl-book.com/", note: ["Read game models, solution concepts and centralized training/decentralized execution before deep MARL.", "先学习博弈模型、解概念与集中训练分散执行，再进入深度多智能体强化学习。"] },
      { title: "Li, Naito & Shirado — Systematic Failures in Collective Reasoning under Distributed Information in Multi-Agent LLMs", label: "ICML · 2026", zhLabel: "会议论文 · 2026", url: "https://proceedings.mlr.press/v306/li26ej.html", note: ["Tests distributed information and premature agreement: agents may fail to seek facts held by others.", "检验分布式信息与过早达成共识：智能体可能没有主动寻找他方掌握的事实。"] },
      { title: "Pappu et al. — Multi-Agent Teams Hold Experts Back", label: "ICML · 2026", zhLabel: "会议论文 · 2026", url: "https://proceedings.mlr.press/v306/pappu26a.html", note: ["Compare teams against their strongest single-agent baseline rather than assuming collaboration improves performance.", "将团队与其中最强的单智能体基线比较，而非假定协作一定提高表现。"] },
      { title: "Tomašev, Franklin & Osindero — Intelligent AI Delegation", label: "arXiv · 2026 (preprint)", zhLabel: "预印本 · 2026", url: "https://arxiv.org/abs/2602.11865", note: ["A proposed framework for authority, accountability, trust and tasks; not an established universal protocol.", "关于权限、问责、信任与任务的提议框架，并非已确立的通用协议。"] }
    ],
    links: [{ href: "/multi-agent", label: ["Games and multi-agent algorithms", "博弈与多智能体算法"] }, { href: "#explorer", label: ["Source independence in fog", "雾中来源独立性"] }]
  },
  {
    id: "memory", title: ["Structured memory & reflection", "结构化记忆与反思"],
    question: ["What should be stored, revised, retrieved or forgotten?", "什么应被保存、修订、检索或遗忘？"],
    bridge: ["From an internal state to episodic logs, semantic knowledge, procedural skills and memory control.", "从内部状态到情景日志、语义知识、程序性技能与记忆控制。"],
    mechanism: ["Use a working context plus selected durable records. Store source/time metadata, resolve contradictions with explicit update rules, retrieve relevant records and allow uncertainty or abstention. Reflection can propose revisions but should be grounded in outcomes.", "使用工作上下文与经过选择的持久记录。存储来源和时间元数据，按明确更新规则解决冲突，检索相关记录并允许不确定或弃权。反思可以提出修订，但需以结果为依据。"],
    distinction: ["Retrieval is not belief revision or continual parameter learning. Episodic, semantic and procedural memory are useful functional distinctions, not mandatory physical stores or guaranteed cognitive equivalents.", "检索不等于信念修订或持续参数学习。情景、语义与程序性记忆是有用的功能划分，并非强制的物理存储或认知等价物。"],
    failure: ["Stale/conflicting records, missing provenance, retrieval omissions, memory poisoning and self-reinforcing summaries can make a larger memory worse.", "过时或冲突记录、缺失来源、检索遗漏、记忆污染及自我强化摘要可能让更大的记忆表现更差。"],
    equation: String.raw`M_{t+1}=\mathrm{write}(M_t,e_t),\quad r_t=\mathrm{retrieve}(M_t,q_t)`,
    experiment: ["An old record says a route is open (age 10), a newer observation says closed. Change the newer observation's age and the allowed freshness window. The naive memory returns the first record; the structured memory chooses the latest fresh record or abstains. Freshness does not prove truth.", "旧记录称路线开放（记录已存在 10 单位时间），较新的观测称路线关闭。调节新观测的记录年龄与允许的时效窗口。简单记忆返回首条记录；结构化记忆选择最新有效记录或弃权。时效不证明真实性。"],
    controls: [
      { label: ["Age of newer observation", "新观测的记录年龄"], min: 0, max: 9, step: 1, initial: 2 },
      { label: ["Freshness window", "时效窗口"], min: 0, max: 10, step: 1, initial: 3 }
    ],
    sources: [
      { title: "Sumers et al. — Cognitive Architectures for Language Agents", label: "TMLR · 2024", zhLabel: "期刊论文 · 2024", url: "https://openreview.net/pdf?id=1i6ZCvflQJ", note: ["CoALA organizes memory, internal/external actions and decision procedures.", "认知架构框架组织记忆、内部外部动作与决策过程。"] },
      { title: "LongMemEval: Benchmarking Chat Assistants on Long-Term Interactive Memory", label: "ICLR · 2025", zhLabel: "会议论文 · 2025", url: "https://proceedings.iclr.cc/paper_files/paper/2025/hash/d813d324dbf0598bbdc9c8e79740ed01-Abstract-Conference.html", note: ["Separate recall, temporal reasoning, knowledge updates and abstention.", "区分回忆、时间推理、知识更新及弃权。"] },
      { title: "He et al. — Benchmarking Agent Memory in Interdependent Multi-Session Agentic Tasks", label: "ICML · 2026", zhLabel: "会议论文 · 2026", url: "https://proceedings.mlr.press/v306/he26am.html", note: ["MemoryArena assesses memory and future action jointly across sessions.", "记忆环境基准跨会话联合评估记忆与未来行动。"] },
      { title: "Shutova et al. — Evaluating Memory Structure in LLM Agents", label: "arXiv · 2026 (preprint)", zhLabel: "预印本 · 2026", url: "https://arxiv.org/abs/2602.11243", note: ["Tests organization of information rather than recall alone; treat initial results as provisional.", "检验信息组织而非单纯回忆；初步结果仍需验证。"] }
    ],
    links: [{ href: "/bayesian", label: ["Belief updates", "信念更新"] }, { href: "#explorer", label: ["Retrieval and reliability", "检索与可靠性"] }]
  }
];