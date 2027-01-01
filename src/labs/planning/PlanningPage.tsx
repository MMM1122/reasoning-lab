"use client";
import { ScopeNote, TopicPapers } from "@/components/learning/ReadingDesk";
import { useT } from "@/hooks/useT";
import { Callout, FailureList, ModuleHeader, RepresentationTable, Section, SectionNav } from "@/components/learning/Section";
import { Equation } from "@/components/mathematics/Equation";
import { Predict } from "@/components/learning/Predict";
import { Practice } from "@/components/assessment/Practice";
import { PlanningLab } from "./PlanningLab";
import { SchemaPanel } from "./SchemaPanel";
import { HeuristicLeaguePanel } from "./HeuristicLeaguePanel";
import { PatternDesignerPanel } from "./PatternDesignerPanel";
import { SatPlanPanel } from "./SatPlanPanel";
import { CdclRestartsPanel } from "./CdclRestartsPanel";
import { SatBudgetPanel } from "./SatBudgetPanel";
import { CdclChoicePanel } from "./CdclChoicePanel";
import { SensorlessPanel } from "./SensorlessPanel";
import { RegressionPrunePanel } from "./RegressionPrunePanel";
import { HtnPanel } from "./HtnPanel";
import { PlanCspPanel } from "./PlanCspPanel";
import { EhcPanel } from "./EhcPanel";
import { MergeShrinkPanel } from "./MergeShrinkPanel";
import { FindingsPanel } from "@/labs/meta-reasoning/FindingsPanel";

export function PlanningPage() {
  const { t } = useT();
  return (
    <article>
      <ModuleHeader
        kicker={t("II · Reasoning · Laboratory 05", "II · 推理 · 实验室 05")}
        title={t("Planning Laboratory", "规划实验室 (Planning)")}
        subtitle={t("Search where states are sets of facts and actions are described by what they require and what they change.", "一种搜索：状态是事实的集合，动作由其所需条件与所做改变来描述。")}
      />
      <ScopeNote topic="planning" />
      <SectionNav ids={["motivation", "representation", "math", "experiment", "predict", "failure", "practice", "research"]} />
      <Section id="motivation">
        <p>{t("In the Search Laboratory every state was an opaque node and the successor function was a black box. Real domains have structure: moving block C changes only the facts about C and the blocks it touches. Writing actions as preconditions and effects lets a planner reason about which facts an action affects, describe millions of states with a handful of operator schemas, and compute heuristics from the action descriptions themselves.", "在搜索实验室中，每个状态是不透明的节点，后继函数是黑箱。真实领域有结构：移动积木 C 只改变与 C 及其接触积木相关的事实。用前提条件与效果描述动作，使规划器能推理一个动作影响哪些事实，用少量算子模式描述数百万个状态，并从动作描述本身计算启发式。")}</p>
        <p>{t("Planning is search: a forward planner is exactly BFS (or A*, or greedy search) over the space of world states. What changes is the representation of states and actions.", "规划就是搜索：前向规划器正是在世界状态空间上的 BFS（或 A*、贪心搜索）。改变的是状态与动作的表示。")}</p>
      </Section>
      <Section id="representation">
        <RepresentationTable
          rows={[
            { k: t("Input", "输入"), v: t("An initial state (set of true ground atoms), a goal (set of atoms that must hold), and STRIPS actions ⟨pre, add, del⟩.", "初始状态（为真的基原子集合）、目标（必须成立的原子集合）以及 STRIPS 动作 ⟨pre, add, del⟩。") },
            { k: t("Output", "输出"), v: t("A plan: a sequence of actions a₁…aₙ whose execution from the initial state reaches a state containing the goal.", "规划：动作序列 a₁…aₙ，从初始状态执行后到达包含目标的状态。") },
            { k: t("State", "状态"), v: t("A set of atoms such as On(A,B), Clear(C). Atoms not in the set are false (closed-world assumption).", "原子集合，如 On(A,B)、Clear(C)。不在集合中的原子为假（封闭世界假设 closed-world assumption）。") },
            { k: t("Assumptions", "假设"), v: t("Deterministic actions, fully observable state, a single agent, instantaneous actions, and nothing changes unless an action changes it (the STRIPS assumption).", "确定性动作、完全可观测、单智能体、瞬时动作，并且除非动作改变否则一切不变（STRIPS 假设）。") },
            { k: t("Objective", "目标"), v: t("Find any plan, or the plan with the fewest actions (BFS) when all actions cost the same.", "找到任一规划，或在所有动作代价相同时找到动作最少的规划（BFS）。") },
          ]}
        />
      </Section>
      <Section id="math">
        <Equation
          tex="a \text{ applicable in } s \iff \mathrm{pre}(a) \subseteq s \qquad\quad \mathrm{result}(s,a) = \big(s \setminus \mathrm{del}(a)\big) \cup \mathrm{add}(a)"
          symbols={[
            { symbol: "s", meaning: t("current state: the set of true atoms", "当前状态：为真的原子集合") },
            { symbol: "\\mathrm{pre}(a)", meaning: t("atoms that must be true before a", "执行 a 之前必须为真的原子") },
            { symbol: "\\mathrm{del}(a)", meaning: t("atoms a makes false", "a 使其变为假的原子") },
            { symbol: "\\mathrm{add}(a)", meaning: t("atoms a makes true", "a 使其变为真的原子") },
          ]}
        />
        <p>{t("Why delete before add: if an atom is in both lists, the action should leave it true. Order matters only in that edge case, but stating it makes the semantics unambiguous.", "为何先删后加：若一个原子同时在两个列表中，动作应使其为真。顺序只在这一边界情况下有影响，但写明它可使语义无歧义。")}</p>
        <p>
          <strong>{t("Worked example", "计算示例")}</strong>{" "}
          {t("s = {On(C,A), On(A,Table), On(B,Table), Clear(C), Clear(B)}. Action Move(C, A, Table) has pre = {On(C,A), Clear(C)} ⊆ s, so it is applicable. del = {On(C,A)}, add = {On(C,Table), Clear(A)}. Result: {On(A,Table), On(B,Table), Clear(C), Clear(B), On(C,Table), Clear(A)}.", "s = {On(C,A), On(A,Table), On(B,Table), Clear(C), Clear(B)}。动作 Move(C, A, Table) 的 pre = {On(C,A), Clear(C)} ⊆ s，因此可执行。del = {On(C,A)}，add = {On(C,Table), Clear(A)}。结果：{On(A,Table), On(B,Table), Clear(C), Clear(B), On(C,Table), Clear(A)}。")}
        </p>
        <p>{t("Size of the problem: with n atoms there are up to 2ⁿ states. Blocks World with 4 blocks has 73 legal states; with 10 blocks it has 58,941,091. This is why planners need heuristics.", "问题规模：n 个原子最多有 2ⁿ 个状态。4 块积木的积木世界有 73 个合法状态；10 块时有 58,941,091 个。这就是规划器需要启发式的原因。")}</p>
        <Callout kind="established">{t("Forward BFS planning is complete for finite state spaces and returns a plan with the fewest actions. The goal-count heuristic (number of unsatisfied goal atoms) is not admissible in general, because one action can achieve several goals.", "前向 BFS 规划在有限状态空间中是完备的，并返回动作最少的规划。目标计数启发式（未满足目标原子数）一般不可采纳，因为一个动作可同时达成多个目标。")}</Callout>
        <Equation
          tex="h_{\max}(s) = \max_{g \in \text{goal}} \; \mathrm{level}_s(g) \qquad\quad F_{k+1} = F_k \cup \bigcup_{a:\, \mathrm{pre}(a) \subseteq F_k} \mathrm{add}(a), \quad F_0 = s"
          symbols={[
            { symbol: "F_k", meaning: t("fact layer k of the relaxed planning graph: every atom reachable in at most k steps if nothing were ever deleted", "松弛规划图的第 k 层事实：若从不删除任何事实，k 步内可达的所有原子") },
            { symbol: "\\mathrm{level}_s(g)", meaning: t("the first layer that contains goal atom g", "首次包含目标原子 g 的层") },
            { symbol: "h_{\\max}(s)", meaning: t("the layer by which every goal atom has appeared", "所有目标原子都已出现的层") },
          ]}
        />
        <p>{t("Why it is admissible: ignoring delete lists can only make more atoms true sooner, so any real plan of length n also reaches every goal within n relaxed layers. Each goal therefore appears by layer n, and h_max ≤ n. Summing the goal levels instead (h_add) counts shared work twice, so it can overestimate.", "为何可采纳：忽略删除表只会让更多原子更早成立，因此任何长度为 n 的真实规划也会在 n 个松弛层内达成每个目标。所以每个目标都在第 n 层之前出现，h_max ≤ n。把目标层数相加（h_add）会重复计算共享的工作，因此可能高估。")}</p>
        <p>
          <strong>{t("Worked example (Sussman anomaly)", "计算示例（Sussman 异常）")}</strong>{" "}
          {t("F₀ = {On(C,A), On(A,Table), On(B,Table), Clear(C), Clear(B)}. Move(B, Table, C) is applicable, so On(B,C) is in F₁; Move(C, A, Table) makes Clear(A) true in F₁. On(A,B) needs Clear(A), so it first appears in F₂. h_max = max(2, 1) = 2 and h_add = 2 + 1 = 3, while the shortest real plan has 3 actions. Switch the workbench to “Forward A* with h_max” to watch the graph shrink as the plan executes.", "F₀ = {On(C,A), On(A,Table), On(B,Table), Clear(C), Clear(B)}。Move(B, Table, C) 可执行，所以 On(B,C) 在 F₁；Move(C, A, Table) 使 Clear(A) 在 F₁ 中为真。On(A,B) 需要 Clear(A)，因此首次出现在 F₂。h_max = max(2, 1) = 2，h_add = 2 + 1 = 3，而最短的真实规划有 3 个动作。把工作台切换到“前向 A*（h_max 启发式）”，观察规划执行时图如何缩小。")}
        </p>
        <p>
          <strong>{t("Mutexes and GraphPlan", "互斥关系与 GraphPlan")}</strong>{" "}
          {t("GraphPlan keeps the layers of the relaxed graph but adds mutual exclusion. Two actions at the same layer are mutex if one deletes a precondition or an effect of the other, or if their preconditions are mutex. Two facts are mutex at the next layer if every pair of actions that could achieve them is mutex. In the Sussman anomaly both goals appear in layer 2 (that is why h_max = 2), but On(A,B) and On(B,C) are mutex there: making A sit on B needs A cleared first, which uses the step that B would need. They first become non-mutex in layer 3, which equals the length of the shortest plan. Mutexes only prove impossibility; a non-mutex layer can still fail backward extraction, and GraphPlan then extends the graph and tries again. The first non-mutex layer is itself an admissible heuristic that is never below h_max: try “Forward A* with the GraphPlan level” on Package Delivery, where it expands 7 states against 12 for h_max, at the price of building a mutex graph for every state it evaluates.", "GraphPlan 保留松弛图的分层，但加入互斥关系。同一层的两个动作若一个删除另一个的前提条件或效果，或它们的前提条件互斥，则二者互斥。若能达成两个事实的每一对动作都互斥，则这两个事实在下一层互斥。在 Sussman 异常中，两个目标都在第 2 层出现（所以 h_max = 2），但 On(A,B) 与 On(B,C) 在那里互斥：让 A 放到 B 上需要先清空 A，而这一步正是 B 所需的。它们在第 3 层才首次不互斥，恰好等于最短规划的长度。互斥只能证明“不可能”；不互斥的层在反向提取时仍可能失败，此时 GraphPlan 会扩展一层再试。第一个不互斥层本身就是一个可采纳且不低于 h_max 的启发式：在包裹递送上试试“前向 A*（GraphPlan 层启发式）”，它扩展 7 个状态，而 h_max 需要 12 个，代价是对每个被评估的状态都要构建带互斥的规划图。")}
        </p>
        <p>
          <strong>{t("Partial-order planning", "偏序规划 (partial-order planning)")}</strong>{" "}
          {t("A partial plan is a tuple (S, ≺, L, O): steps S, ordering constraints ≺, causal links L and open conditions O. A causal link a —p→ b records that step a achieves precondition p of step b. A step c threatens that link if c deletes p and c could be ordered between a and b; the planner resolves the threat by demotion (c ≺ a) or promotion (b ≺ c). A partial plan with no open conditions and no threats is a solution, and every total order consistent with ≺ is a valid plan. In the Sussman anomaly, Move(A, Table, B) deletes Clear(B), which Move(B, Table, C) needs, so the planner orders Move(B, Table, C) first; Move(B, Table, C) in turn deletes Clear(C), which Move(C, A, Table) needs, so that move comes first of all.", "部分规划是一个四元组 (S, ≺, L, O)：步骤 S、顺序约束 ≺、因果链接 L 和开放条件 O。因果链接 a —p→ b 记录步骤 a 为步骤 b 达成前提 p。若步骤 c 删除 p 且可能排在 a 与 b 之间，则 c 威胁 (threat) 该链接；规划器通过降级 (demotion, c ≺ a) 或升级 (promotion, b ≺ c) 消解威胁。没有开放条件且没有威胁的部分规划就是解，与 ≺ 一致的每个全序都是合法规划。在 Sussman 异常中，Move(A, Table, B) 删除 Clear(B)，而 Move(B, Table, C) 需要它，所以规划器把 Move(B, Table, C) 排在前面；Move(B, Table, C) 又删除 Clear(C)，而 Move(C, A, Table) 需要它，所以后者排在最前。")}
        </p>
        <p>
          <strong>{t("Schemas and grounding", "动作模式与实例化 (grounding)")}</strong>{" "}
          {t("A schema such as Drive(?t: truck, ?x: loc, ?y: loc) with pre = {TruckAt(?t,?x), Road(?x,?y)} stands for one ground action per substitution θ of objects for its parameters. With 2 trucks and 8 locations, types allow 2 · 8 · 7 = 112 substitutions (x ≠ y). Road is static: no schema adds or deletes it, so its truth is fixed by the initial state. On a ring of 8 locations only 16 ordered pairs are roads, so only 2 · 16 = 32 Drive actions can ever be applicable. Reachability grounding finds them by matching preconditions against the facts reachable in the delete relaxation, layer by layer, until no new ground action appears. A lifted planner skips that step: at each expanded state it solves the same matching problem against that state's facts only, so it creates just the actions applicable there. Both produce the same successors; they differ in when the work is done.", "像 Drive(?t: truck, ?x: loc, ?y: loc)、pre = {TruckAt(?t,?x), Road(?x,?y)} 这样的模式，对参数的每个对象代换 θ 都代表一个基动作。有 2 辆卡车和 8 个地点时，类型允许 2 · 8 · 7 = 112 个代换（x ≠ y）。Road 是静态的：没有模式添加或删除它，因此它的真值由初始状态固定。在 8 个地点的环上只有 16 个有序对是道路，因此只有 2 · 16 = 32 个 Drive 动作可能被执行。基于可达性的实例化把前提条件与删除松弛中可达的事实逐层匹配，直到不再出现新的基动作，从而找到它们。提升式 (lifted) 规划器跳过这一步：在每个被扩展的状态，它只针对该状态的事实求解同样的匹配问题，因此只创建在那里可执行的动作。两者产生相同的后继；区别在于工作在何时完成。")}
        </p>
        <p>
          <strong>{t("Lifted GraphPlan", "提升式 GraphPlan")}</strong>{" "}
          {t("The same matching can build a planning graph. Action layer A_k is the set of substitutions θ, over all schemas, with every precondition of θ in fact layer P_k and no two of them mutex there. Matching the schemas against P_k enumerates exactly the type-correct θ whose preconditions are in P_k, which is the set ground GraphPlan finds by scanning its action list, so both graphs and both extracted plan lengths are the same. For the Sussman anomaly, P_0 has 5 facts and A_0 holds 3 applicable moves (ToTable(C, A), FromTable(B, C), Move(C, A, B)) plus 5 no-ops; the goals first appear pairwise non-mutex in P_3, and extraction succeeds there with three single-action steps.", "同样的匹配也能用来构建规划图。动作层 A_k 是所有模式上满足以下条件的代换 θ 的集合：θ 的每个前提条件都在事实层 P_k 中，且其中任意两个在该层不互斥。把模式与 P_k 匹配，恰好枚举出前提条件都在 P_k 中的类型正确的 θ，这正是基础 GraphPlan 扫描其动作列表得到的集合，因此两张图以及提取出的规划长度都相同。在 Sussman 异常中，P_0 有 5 个事实，A_0 含 3 个可执行的移动（ToTable(C, A)、FromTable(B, C)、Move(C, A, B)）以及 5 个保持动作；目标在 P_3 首次两两不互斥地出现，并在那里成功提取出三个单动作步骤。")}
        </p>
      </Section>
      <Section id="experiment" title={t("D–E · Planning Workbench", "D–E · 规划工作台")}>
        <PlanningLab />
        <Callout kind="example">{t("Try Package Delivery: BFS finds a 6-action plan, while greedy goal-count search delivers P1 first (a locally satisfying move) and needs 7 actions. In Key and Door, use the manual planner: DropKeyInWell is applicable and looks harmless, but it makes the goal unreachable.", "试试包裹配送：BFS 找到 6 步规划，而贪心目标计数搜索先送 P1（局部看来令人满意的动作），需要 7 步。在钥匙与门中使用手动规划器：DropKeyInWell 可以执行且看似无害，但它让目标不可达。")}</Callout>
        <div className="mt-4">
          <SchemaPanel />
        </div>
        <div className="mt-4">
          <HeuristicLeaguePanel />
        </div>
        <div className="mt-4">
          <PatternDesignerPanel />
        </div>
        <div className="mt-4">
          <MergeShrinkPanel />
        </div>
        <div className="mt-4">
          <SatPlanPanel />
        </div>
        <div className="mt-4">
          <SatBudgetPanel />
        </div>
        <div className="mt-4">
          <CdclRestartsPanel />
        </div>
        <div className="mt-4">
          <CdclChoicePanel />
        </div>
        <div className="mt-4">
          <SensorlessPanel />
        </div>
        <div className="mt-4">
          <RegressionPrunePanel />
        </div>
        <div className="mt-4">
          <HtnPanel />
        </div>
        <div className="mt-4">
          <PlanCspPanel />
        </div>
        <div className="mt-4">
          <EhcPanel />
        </div>
      </Section>
      <Section id="predict">
        <Predict
          question={{ en: "Sussman anomaly: C is on A; A and B are on the table. Goal: On(A,B) ∧ On(B,C). If you first achieve On(B,C) by moving B onto C, how long is the shortest complete plan from there (including that first move)?", zh: "Sussman 异常：C 在 A 上；A、B 在桌上。目标：On(A,B) ∧ On(B,C)。若先把 B 移到 C 上达成 On(B,C)，那么从开始算（包括这一步）最短的完整规划有多长？" }}
          options={[{ en: "3 actions", zh: "3 步" }, { en: "4 actions", zh: "4 步" }, { en: "5 actions", zh: "5 步" }]}
          answer={2}
          explanation={{ en: "After Move(B, Table, C), A is buried under C which is under B. You must undo: B to table, C to table, then B onto C and A onto B — 5 actions in total versus the optimal 3. Achieving one subgoal can destroy the possibility of achieving the other cheaply.", zh: "执行 Move(B, Table, C) 后，A 被压在 C 下，C 又在 B 下。必须撤销：B 到桌上、C 到桌上，再 B 放到 C 上、A 放到 B 上——共 5 步，而最优为 3 步。达成一个子目标可能破坏廉价达成另一个子目标的可能性。" }}
        />
        <p className="mt-2 text-xs text-muted">{t("Verify it in the manual planner above with the Sussman preset.", "在上面的手动规划器中选择 Sussman 预设进行验证。")}</p>
      </Section>
      <Section id="failure">
        <FailureList
          items={[
            { q: t("When does forward BFS planning become infeasible?", "前向 BFS 规划何时不可行？"), a: t("The state space grows exponentially in the number of objects. BFS stores every generated state, so memory runs out first. Use A* with domain-independent heuristics such as h_max from the relaxed planning graph (try “Forward A* with h_max” in the workbench).", "状态空间随对象数指数增长。BFS 存储所有生成的状态，因此先耗尽内存。应使用带领域无关启发式的 A*，例如松弛规划图给出的 h_max（可在工作台中试试“前向 A*（h_max 启发式）”）。") },
            { q: t("Which assumptions are necessary?", "哪些假设是必要的？"), a: t("Determinism and full observability: the plan is an open-loop sequence. If actions can fail, a fixed sequence can break and you need contingent plans or an MDP policy.", "确定性与完全可观测：规划是开环序列。若动作可能失败，固定序列会失效，需要条件规划或 MDP 策略。") },
            { q: t("Why can subgoals interfere?", "为什么子目标会相互干扰？"), a: t("Achieving goals one at a time (linear planning) assumes they are independent. The Sussman anomaly shows that no ordering of the two subgoals works without undoing one of them.", "一次达成一个目标（线性规划）假设目标相互独立。Sussman 异常表明两个子目标的任何顺序都需要撤销其中之一。") },
            { q: t("Misconceptions", "常见误解"), a: t("“The action that satisfies the most goals now is best.” Greedy goal-count can lengthen plans or walk into irreversible dead ends. “A plan found means the shortest plan” — only BFS (unit costs) or A* with admissible heuristics guarantee that.", "“当下满足最多目标的动作最好。”贪心目标计数可能使规划变长或走入不可逆的死路。“找到规划就是最短规划”——只有 BFS（单位代价）或带可采纳启发式的 A* 才能保证。") },
            { q: t("When is a partial-order planner the better tool?", "偏序规划器何时更合适？"), a: t("When many actions are independent, a total-order planner explores every interleaving of them, while a partial-order planner leaves them unordered and explores one partial plan. When actions interact heavily (as in the Sussman anomaly), the ordering constraints pile up and the advantage shrinks; every candidate plan must also be checked for threats. The workbench's partial-order panel shows the plan graph, the causal links and each threat resolution for the current problem.", "当许多动作相互独立时，全序规划器会探索它们的每一种交错顺序，而偏序规划器让它们保持无序，只探索一个部分规划。当动作相互作用强烈时（如 Sussman 异常），顺序约束不断累积，优势缩小；而且每个候选规划都必须检查威胁。工作台中的偏序规划面板展示当前问题的规划图、因果链接与每次威胁消解。") },
          ]}
        />
      </Section>
      <Section id="practice">
        <Practice module="planning" limit={5} />
      </Section>
      <Section id="research" title={t("Further reading · Research extensions", "课外拓展 · 论文与研究问题")}>
        <TopicPapers topic="planning" />
        <h3 className="font-mono text-[11px] uppercase tracking-widest text-accent-2">{t("The record so far", "目前的记录")}</h3>
        <FindingsPanel kind="planning" />
        <Callout kind="speculative">{t("Open question: can an agent learn which subgoal orderings are dangerous from a few failed plans, and transfer that knowledge to new domains? This connects planning to meta-reasoning: deciding how much to plan before acting.", "开放问题：智能体能否从少数失败的规划中学到哪些子目标顺序是危险的，并把这种知识迁移到新领域？这把规划与元推理联系起来：决定行动之前要规划多少。")}</Callout>
      </Section>
    </article>
  );
}
