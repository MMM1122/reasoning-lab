"use client";
import { ScopeNote, TopicPapers } from "@/components/learning/ReadingDesk";
import { useT } from "@/hooks/useT";
import { Callout, FailureList, ModuleHeader, RepresentationTable, Section, SectionNav } from "@/components/learning/Section";
import { Equation } from "@/components/mathematics/Equation";
import { Predict } from "@/components/learning/Predict";
import { MetaLab } from "./MetaLab";
import { PortfolioPanel } from "./PortfolioPanel";
import { FindingsPanel } from "./FindingsPanel";
import { VocLab } from "./VocLab";
import { SelectComputationLab } from "./SelectComputationLab";
import { AnytimeMonitorLab } from "./AnytimeMonitorLab";

export function MetaPage() {
  const { t } = useT();
  return (
    <article>
      <ModuleHeader
        kicker={t("IV · Research · Exploratory sandbox", "IV · 研究 · 探索性沙盒")}
        title={t("Meta-Reasoning Research Laboratory", "元推理研究实验室 (Meta-Reasoning)")}
        subtitle={t("How can an intelligent agent recognize that its current search direction may be fundamentally wrong?", "智能体如何意识到它当前的搜索方向可能根本是错的？")}
      />
      <Callout kind="speculative" title={t("Exploratory research sandbox — not verified course content", "探索性研究沙盒——非经验证的课程内容")}>
        {t("The environment, the three agents and the meta-controller below are original educational constructions designed to make a research question testable. They are not a published algorithm, and their results should not be read as general claims about meta-reasoning. Rational metareasoning and bounded rationality are established research areas; this simple heuristic controller is not a faithful implementation of any of them.", "下面的环境、三个智能体与元控制器是为使研究问题可检验而设计的原创教学构造。它们不是已发表的算法，其结果不应被解读为关于元推理的一般结论。理性元推理 (rational metareasoning) 与有限理性 (bounded rationality) 是成熟的研究领域；这个简单的启发式控制器并不是对其中任何一个的忠实实现。")}
      </Callout>
      <ScopeNote topic="meta-reasoning" />
      <SectionNav ids={["motivation", "representation", "math", "experiment", "predict", "failure", "research"]} />
      <Section id="motivation">
        <p>{t("Every search algorithm in this laboratory commits to a strategy: a frontier order, a heuristic, a budget. When the heuristic is misleading, A* and greedy search keep expanding in the wrong place, efficiently. The object-level algorithm cannot notice this, because “am I searching in the right place?” is not a question about any single node. It is a question about the search process itself.", "本实验室中的每个搜索算法都承诺了一个策略：前沿顺序、启发式、预算。当启发式具有误导性时，A* 与贪心搜索会高效地在错误的地方持续扩展。对象层算法无法察觉这一点，因为“我在正确的地方搜索吗？”不是关于任何单个节点的问题，而是关于搜索过程本身的问题。")}</p>
        <p>{t("Meta-reasoning adds a second loop that monitors the first. But monitoring costs computation, and switching strategies throws away work. The interesting question is not whether meta-reasoning can help, but when its benefit exceeds its cost.", "元推理增加了监控第一个循环的第二个循环。但监控需要计算，切换策略会丢弃已完成的工作。有意思的问题不是元推理能否有帮助，而是它的收益何时超过其代价。")}</p>
      </Section>
      <Section id="representation">
        <RepresentationTable
          rows={[
            { k: t("Environment", "环境"), v: t("A 24×24 grid with random walls, a hidden goal, and a decoy inside a U-shaped dead-end pocket placed in the opposite corner.", "24×24 网格，带随机障碍、隐藏目标，以及位于对角、处于 U 形死路口袋中的诱饵。") },
            { k: t("Local signal", "局部信号"), v: t("A heuristic pointing to the goal with probability = reliability, otherwise to the decoy. The agents cannot tell which.", "以“可靠性”概率指向目标、否则指向诱饵的启发式。智能体无法分辨。") },
            { k: t("Global information", "全局信息"), v: t("With some probability, the coarse region (one ninth of the map) containing the goal is known.", "以一定概率，已知包含目标的粗略区域（地图的九分之一）。") },
            { k: t("Budget", "预算"), v: t("Each expansion costs 1; each meta-evaluation costs c_meta; each switch costs c_switch. All share one budget B.", "每次扩展代价 1；每次元评估代价 c_meta；每次切换代价 c_switch。共享同一预算 B。") },
            { k: t("Meta features", "元特征"), v: t("Stagnation (expansions since the signal last improved), dead ends, remaining budget fraction, estimated value of the alternative.", "停滞（自信号上次改进以来的扩展数）、死路数、剩余预算比例、替代方案的估计价值。") },
            { k: t("Outputs", "输出"), v: t("Success, expansions, total cost, time in the dead-end pocket, switches, meta overhead, solution quality.", "成功与否、扩展数、总代价、在死路口袋中的时间、切换次数、元开销、解质量。") },
          ]}
        />
      </Section>
      <Section id="math">
        <Equation
          tex="C_{\text{total}} = N_{\text{exp}} + c_{\text{meta}}\,N_{\text{eval}} + c_{\text{switch}}\,N_{\text{switch}} \;\le\; B \qquad\quad \text{switch if } \widehat{V}_{\text{alt}} - \widehat{V}_{\text{cur}} > c_{\text{switch}}"
          symbols={[
            { symbol: "N_{\\text{exp}}", meaning: t("number of node expansions", "节点扩展次数") },
            { symbol: "N_{\\text{eval}}", meaning: t("number of meta-evaluations = ⌊N_exp / k⌋", "元评估次数 = ⌊N_exp / k⌋") },
            { symbol: "c_{\\text{meta}},\\,c_{\\text{switch}}", meaning: t("cost of one evaluation / one switch", "一次评估 / 一次切换的代价") },
            { symbol: "\\widehat{V}", meaning: t("estimated value of continuing vs switching (here: crude heuristic proxies)", "继续与切换的估计价值（此处为粗略的启发式代理）") },
          ]}
        />
        <p>{t("The inequality on the right is the idealized principle: change strategy only when the expected gain exceeds the cost of changing. The agent cannot compute these values exactly, so it uses proxies: long stagnation and repeated dead ends lower the estimated value of the current strategy; available global information raises the estimated value of the alternative.", "右侧不等式是理想化原则：只有当预期收益超过改变的代价时才改变策略。智能体无法精确计算这些值，因此使用代理：长时间停滞与反复死路降低当前策略的估计价值；可用的全局信息提高替代方案的估计价值。")}</p>
        <p>
          <strong>{t("Numerical example", "数值示例")}</strong>{" "}
          {t("B = 200, k = 10, c_meta = 1. After 120 expansions the agent has paid 12 evaluations = 12 units of overhead. If it switched once (c_switch = 5), C_total = 120 + 12 + 5 = 137, leaving 63 units. A fixed agent with the same 137 units would have made 137 expansions instead of 120. Meta-reasoning must find the goal with 17 fewer expansions to break even.", "B = 200，k = 10，c_meta = 1。扩展 120 次后，智能体已支付 12 次评估 = 12 单位开销。若切换一次（c_switch = 5），C_total = 120 + 12 + 5 = 137，剩余 63 单位。固定策略用同样 137 单位可以扩展 137 次而不是 120 次。元推理必须少用 17 次扩展找到目标才能持平。")}
        </p>
      </Section>
      <Section id="experiment" title={t("D–E · Three Agents, Identical Worlds", "D–E · 三个智能体，相同世界")}>
        <MetaLab />
        <Callout kind="example">{t("Seed 5 (default) has a misleading signal: agents A and B exhaust the budget near the decoy, while C switches to the global heuristic once and succeeds. Now try seed 13: there is no global information, C abandons the signal and runs out of budget, while the fixed agent eventually escapes the pocket and succeeds. Then run the 30-seed batch before drawing any conclusion.", "种子 5（默认）的信号具有误导性：A 与 B 在诱饵附近耗尽预算，而 C 切换一次到全局启发式后成功。再试种子 13：没有全局信息，C 放弃信号后耗尽预算，而固定策略最终逃出口袋并成功。在得出任何结论之前，先运行 30 种子的批量实验。")}</Callout>
        <div className="mt-4">
          <PortfolioPanel />
        </div>
        <VocLab />
        <SelectComputationLab />
        <AnytimeMonitorLab />
      </Section>
      <Section id="predict">
        <Predict
          question={{ en: "Set signal reliability to 1.0 (the signal is never misleading), meta frequency k = 2, meta cost = 6, switching cost = 40, then run the batch. Which agent has the highest mean total cost?", zh: "把信号可靠性设为 1.0（信号永不误导），元评估频率 k = 2，元评估代价 = 6，切换代价 = 40，然后运行批量实验。哪个智能体平均总代价最高？" }}
          options={[{ en: "A · Fixed", zh: "A · 固定" }, { en: "B · Local", zh: "B · 局部" }, { en: "C · Meta", zh: "C · 元推理" }]}
          answer={2}
          explanation={{ en: "With a reliable signal there is nothing to fix, so every meta-evaluation is pure overhead: an evaluation costing 6 every 2 expansions quadruples the cost of the search. Meta-reasoning is only worth its price when the object-level strategy has a real chance of being wrong.", zh: "信号可靠时没有需要纠正的问题，因此每次元评估都是纯开销：每 2 次扩展一次代价为 6 的评估使搜索代价增至约四倍。只有当对象层策略确实可能出错时，元推理才物有所值。" }}
        />
      </Section>
      <Section id="failure">
        <FailureList
          items={[
            { q: t("When does meta-reasoning perform worse?", "元推理何时表现更差？"), a: t("When the signal is reliable (nothing to correct), when evaluations are frequent or expensive, when switching discards useful work (restart), or when the stagnation threshold fires on ordinary detours around walls.", "当信号可靠（无需纠正）、评估频繁或昂贵、切换丢弃有用工作（重启），或停滞阈值在正常绕墙时被误触发时。") },
            { q: t("Is the improvement caused by meta-reasoning or by extra computation?", "改进来自元推理还是额外计算？"), a: t("In this sandbox all agents share one budget and overhead is charged, so meta-reasoning never gets extra computation. But it does get extra information: the global region. A fair control is a fixed agent that uses the global heuristic from the start; compare it by setting reliability to 0 or 1.", "在此沙盒中所有智能体共享一个预算并计入开销，因此元推理从不获得额外计算。但它确实获得额外信息：全局区域。公平对照是一开始就使用全局启发式的固定智能体；可通过把可靠性设为 0 或 1 进行比较。") },
            { q: t("Alternative explanations", "替代解释"), a: t("Gains may come from the specific geometry (a single pocket), from a lucky threshold choice, or from the randomization in Agent B rather than from monitoring itself. Vary one parameter at a time and use many seeds.", "收益可能来自特定几何（单一口袋）、幸运的阈值选择，或 B 智能体中的随机化，而非监控本身。每次只改变一个参数，并使用多个种子。") },
            { q: t("Misconception", "常见误解"), a: t("“Thinking about thinking always helps.” Meta-reasoning is itself a computation with a cost and its own errors. An infinite regress of monitors is avoided only by making the top level cheap and fixed.", "“思考如何思考总是有益的。”元推理本身是有代价且会出错的计算。只有让最高层既便宜又固定，才能避免监控的无限倒退。") },
          ]}
        />
      </Section>
      <Section id="research" title={t("Further reading · Research extensions", "课外拓展 · 论文与研究问题")}>
        <TopicPapers topic="meta-reasoning" />
        <h3 className="font-mono text-[11px] uppercase tracking-widest text-accent-2">{t("The record so far", "目前的记录")}</h3>
        <FindingsPanel />
        <Callout kind="established">{t("Established background: bounded rationality (agents with limited computation), anytime algorithms, and rational metareasoning (choosing computations by their expected value) are recognized research areas. Poole & Mackworth discuss agents with limited computational resources; see the Resources page.", "既有背景：有限理性（计算受限的智能体）、随时算法 (anytime algorithms) 以及理性元推理（按期望价值选择计算）是公认的研究领域。Poole 与 Mackworth 讨论了计算资源有限的智能体；参见资源页。")}</Callout>
        <Callout kind="speculative">{t("Hypotheses you can test here: (H1) meta-reasoning helps most when signal reliability is low and global information is available; (H2) there is an optimal evaluation frequency that shrinks as evaluation cost rises; (H3) restarts are only worthwhile early in the budget. Record your hypothesis, independent and dependent variables, and a falsification criterion in the prompts above before running the batch.", "可在此检验的假设：(H1) 当信号可靠性低且全局信息可得时，元推理帮助最大；(H2) 存在最优评估频率，且随评估代价上升而降低；(H3) 只有在预算早期重启才值得。运行批量实验前，在上面的提示中记录你的假设、自变量与因变量以及证伪标准。")}</Callout>
      </Section>
    </article>
  );
}
