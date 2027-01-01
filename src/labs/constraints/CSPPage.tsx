"use client";
import { GacLab } from "./GacLab";
import { Ac4Lab } from "./Ac4Lab";
import { useMemo } from "react";
import { ScopeNote, TopicPapers } from "@/components/learning/ReadingDesk";
import { useT } from "@/hooks/useT";
import { Callout, FailureList, ModuleHeader, RepresentationTable, Section, SectionNav } from "@/components/learning/Section";
import { Equation } from "@/components/mathematics/Equation";
import { Predict } from "@/components/learning/Predict";
import { Practice } from "@/components/assessment/Practice";
import { CSPLab } from "./CSPLab";
import { LocalSearchCompare } from "./LocalSearchCompare";
import { TabuLab } from "./TabuLab";
import { BreakoutLab } from "./BreakoutLab";
import { DistributedBreakoutLab } from "./DistributedBreakoutLab";
import { AbtLab } from "./AbtLab";
import { AwcLab } from "./AwcLab";
import { LdsLab } from "./LdsLab";
import { RestartLab } from "./RestartLab";
import { IbLab } from "./IbLab";
import { WdegLab } from "./WdegLab";
import { MacLab } from "./MacLab";
import { NogoodLab } from "./NogoodLab";
import { AnnealLab } from "./AnnealLab";
import { CspElimLab } from "./CspElimLab";
import { TreeCspLab } from "./TreeCspLab";
import { SymmetryLab } from "./SymmetryLab";
import { BackjumpLab } from "./BackjumpLab";
import { SoftCspLab } from "./SoftCspLab";
import { GaLab } from "./GaLab";
import { PathConsistencyLab } from "./PathConsistencyLab";
import { DomainSplitLab } from "./DomainSplitLab";
import { australia, runAC3, solveCSP, type CSP } from "@/lib/algorithms/csp";

export function CSPPage() {
  const { t } = useT();
  const pred = useMemo(() => {
    // Triangle with two colours: arc consistent, yet unsatisfiable.
    const tri: CSP = {
      variables: ["X", "Y", "Z"],
      domains: { X: ["r", "g"], Y: ["r", "g"], Z: ["r", "g"] },
      constraints: [
        ["X", "Y"],
        ["Y", "Z"],
        ["X", "Z"],
      ].map(([a, b]) => ({ id: a + b, scope: [a, b] as [string, string], relation: { kind: "neq" as const }, label: "", active: true })),
    };
    const acStatus = runAC3(tri).at(-1)!.state.status;
    const sol = solveCSP(tri, { forwardChecking: false, mrv: false, degree: false, lcv: false, ac3First: false, recordFrames: false }).solution;
    const two = solveCSP(australia(["red", "green"]), { forwardChecking: true, mrv: true, degree: true, lcv: false, ac3First: false, recordFrames: false });
    return { acStatus, triSolvable: !!sol, twoSolvable: !!two.solution };
  }, []);

  return (
    <article>
      <ModuleHeader
        kicker={t("I · Representation · Laboratory 03", "I · 表示 · 实验室 03")}
        title={t("Constraint Satisfaction Laboratory", "约束满足实验室 (CSP)")}
        subtitle={t(
          "When states have internal structure (variables with values), we can reason about partial assignments and prune whole families of candidates without trying them.",
          "当状态有内部结构（变量与取值）时，我们可以对部分赋值进行推理，在不尝试的情况下剪掉整族候选。",
        )}
      />
      <ScopeNote topic="constraints" />
      <SectionNav ids={["motivation", "representation", "math", "experiment", "predict", "failure", "practice", "research"]} />
      <Section id="motivation">
        <p>
          {t(
            "Generic search treats a state as a black box: it can only test whether a complete state is a goal. Many problems — colouring maps, placing queens, building timetables — are about choosing values for variables subject to constraints. If we can see the variables, we can detect a violation as soon as two variables conflict, long before the assignment is complete.",
            "通用搜索把状态当作黑箱：它只能测试完整状态是否为目标。许多问题——地图着色、放置皇后、排课——是在约束下为变量选值。如果能看到变量，就能在两个变量冲突时立即发现违规，而不必等到赋值完整。",
          )}
        </p>
        <p>
          {t(
            "Generate-and-test over 8-Queens examines up to 8⁸ ≈ 16.7 million boards. Backtracking with consistency checks explores a few thousand nodes; with forward checking and MRV, a few dozen. The difference is not a faster computer but better use of the problem's structure.",
            "对 8 皇后进行生成-测试最多要检查 8⁸ ≈ 1670 万个棋盘。带一致性检查的回溯只探索几千个节点；加上前向检查与 MRV 只需几十个。差别不在于更快的计算机，而在于更好地利用问题结构。",
          )}
        </p>
      </Section>
      <Section id="representation">
        <RepresentationTable
          rows={[
            { k: t("Input", "输入"), v: t("Variables X₁…Xₙ, a finite domain Dᵢ for each, and constraints restricting combinations of values.", "变量 X₁…Xₙ、每个变量的有限域 Dᵢ，以及限制取值组合的约束。") },
            { k: t("Output", "输出"), v: t("A complete assignment satisfying every constraint, or a proof that none exists.", "满足所有约束的完整赋值，或不存在解的证明。") },
            { k: t("State", "状态"), v: t("A partial assignment plus the current (pruned) domains.", "部分赋值加当前（剪枝后的）域。") },
            { k: t("Assumptions", "假设"), v: t("Finite domains; constraints here are binary (between two variables).", "有限域；此处约束为二元（两个变量之间）。") },
            { k: t("Constraints", "约束"), v: t("Australia: neighbouring regions differ. Queens: no shared row or diagonal. Scheduling: shared students → different slots; prerequisites → earlier slot.", "澳大利亚：相邻区域颜色不同。皇后：不同行、不在同一对角线。排课：有共同学生 → 不同时间段；先修 → 更早时间段。") },
            { k: t("Objective", "目标"), v: t("Feasibility, not optimisation: any solution is as good as any other.", "可行性而非最优化：任何解都一样好。") },
          ]}
        />
      </Section>
      <Section id="math">
        <Equation
          tex="|\text{search space}| = \prod_{i=1}^{n} |D_i| \qquad \text{e.g. Australia: } 3^7 = 2187"
          symbols={[
            { symbol: "n", meaning: t("number of variables", "变量数") },
            { symbol: "|D_i|", meaning: t("number of values variable i may take", "变量 i 可取值的个数") },
          ]}
        />
        <p>{t("A constraint C between Xᵢ and Xⱼ is a relation: the set of allowed value pairs.", "Xᵢ 与 Xⱼ 之间的约束 C 是一个关系：允许的取值对集合。")}</p>
        <Equation
          tex="\text{arc } (X_i, X_j) \text{ is consistent} \iff \forall x \in D_i\;\; \exists y \in D_j : (x, y) \in C_{ij}"
          symbols={[
            { symbol: "C_{ij}", meaning: t("set of value pairs allowed by the constraint between Xᵢ and Xⱼ", "Xᵢ 与 Xⱼ 之间约束允许的取值对集合") },
            { symbol: "x, y", meaning: t("candidate values; y is called a support for x", "候选值；y 称为 x 的支持") },
          ]}
        />
        <p>
          <strong>{t("Worked example", "算例")}</strong>{" "}
          {t(
            "X, Y ∈ {1, 2, 3} with X < Y. Revise(X, Y): x = 1 has support y = 2; x = 2 has support y = 3; x = 3 has none, so remove it: D(X) = {1, 2}. Revise(Y, X): y = 1 has no x < 1, remove it: D(Y) = {2, 3}. Both arcs are now consistent, but the CSP still has 3 solutions — AC-3 narrows, search decides.",
            "X, Y ∈ {1, 2, 3}，约束 X < Y。Revise(X, Y)：x = 1 有支持 y = 2；x = 2 有支持 y = 3；x = 3 没有，删去：D(X) = {1, 2}。Revise(Y, X)：y = 1 没有 x < 1，删去：D(Y) = {2, 3}。两条弧现已一致，但 CSP 仍有 3 个解——AC-3 负责缩小，搜索负责决定。",
          )}
        </p>
        <Callout kind="established">
          {t(
            "AC-3 runs in O(c·d³) time for c binary constraints and domain size d: each arc re-enters the queue at most d times (once per value removed from its target's domain), and each revision costs O(d²) checks. A tree-structured problem with n variables is solved in O(n·d²) time with no backtracking: directed arc consistency from the leaves up, then assignment from the root down.",
            "对 c 个二元约束、域大小 d，AC-3 运行时间为 O(c·d³)：每条弧最多重新入队 d 次（其目标域每删一个值一次），每次修订需 O(d²) 次检查。n 个变量的树结构问题可在 O(n·d²) 时间内无回溯地解出：先从叶到根做定向弧一致，再从根往下赋值。",
          )}
        </Callout>
        <Callout kind="derived">
          {t(
            "Heuristics do not change which solutions exist; they change the order of exploration. MRV (choose the variable with fewest legal values) fails early on dead ends; the degree heuristic breaks ties by most constraints on unassigned variables; LCV (try the value that rules out the fewest neighbour values) succeeds early when a solution exists.",
            "启发式不改变解的存在，只改变探索顺序。MRV（选合法值最少的变量）在死路上尽早失败；度启发式以“对未赋值变量约束最多”打破平局；LCV（尝试排除邻居取值最少的值）在有解时尽早成功。",
          )}
        </Callout>
      </Section>
      <Section id="experiment" title={t("D–E · Interactive Experiment & Algorithm Explorer", "D–E · 交互实验与算法探索器")}>
        <CSPLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("AC-4: arc consistency with support counters", "AC-4：带支持计数器的弧一致性")}</h3>
        <Ac4Lab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Generalised arc consistency: constraints on more than two variables", "广义弧一致性：多于两个变量的约束")}</h3>
        <GacLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Tree-structured problems and cutset conditioning", "树结构问题与割集条件化")}</h3>
        <TreeCspLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Path consistency: checking pairs of values against a third variable", "路径一致性：用第三个变量检查值对")}</h3>
        <PathConsistencyLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Domain splitting: halve a domain, restore arc consistency, repeat", "域分裂：把定义域减半，恢复弧一致性，重复")}</h3>
        <DomainSplitLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Variable elimination: removing variables instead of assigning them", "变量消元：消去变量而不是给它赋值")}</h3>
        <CspElimLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Backjumping: going back to the cause of a dead end", "回跳：退回到死路的原因")}</h3>
        <BackjumpLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Symmetry breaking: searching each family of mirror-image solutions once", "打破对称：每个镜像解家族只搜索一次")}</h3>
        <SymmetryLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Limited discrepancy search: how often to go against the heuristic", "有限偏离搜索：违背启发式多少次")}</h3>
        <LdsLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Randomised restarts: abandoning long runs", "随机重启：放弃长运行")}</h3>
        <RestartLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Iterative broadening: a growing breadth limit", "迭代加宽：逐步放宽的宽度限制")}</h3>
        <IbLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Constraint weighting: an order that learns from dead ends", "约束加权：从死路中学习的变量顺序")}</h3>
        <WdegLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Maintaining arc consistency: propagating past the neighbours", "维持弧一致性：传播到邻居之外")}</h3>
        <MacLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Nogood recording: learning from each dead end", "nogood 记录：从每条死路中学习")}</h3>
        <NogoodLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Soft constraints: the cheapest schedule by branch and bound", "软约束：用分支定界找最便宜的时间表")}</h3>
        <SoftCspLab />
        <LocalSearchCompare />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Simulated annealing as a Markov chain: where the probability goes at each temperature", "作为马尔可夫链的模拟退火：每个温度下概率落在哪里")}</h3>
        <AnnealLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Tabu search: local search with a short memory", "禁忌搜索：带短期记忆的局部搜索")}</h3>
        <TabuLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("The breakout method: weights that remember where search gets stuck", "突围法：记住搜索在哪里卡住的权重")}</h3>
        <BreakoutLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Distributed breakout: agents that each hold one variable", "分布式突围法：每个智能体只掌握一个变量")}</h3>
        <DistributedBreakoutLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Asynchronous backtracking: a complete search spread over agents", "异步回溯：分散在智能体之间的完备搜索")}</h3>
        <AbtLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Weak-commitment search: agents that promote themselves when stuck", "弱承诺搜索：卡住时提升自己的智能体")}</h3>
        <AwcLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Genetic algorithms: breeding n-queens boards", "遗传算法：繁殖 n 皇后棋盘")}</h3>
        <GaLab />
      </Section>
      <Section id="predict">
        <Predict
          question={{ en: "Three variables, all pairwise different, each with domain {r, g}. What does AC-3 report?", zh: "三个两两不同的变量，域都是 {r, g}。AC-3 报告什么？" }}
          options={[{ en: "A domain is wiped out", zh: "某个域被清空" }, { en: "Arc consistent", zh: "弧一致" }]}
          answer={pred.acStatus === "wipeout" ? 0 : 1}
          explanation={{
            en: `AC-3 says “${pred.acStatus}”: every r has a supporting g and vice versa. Yet backtracking finds ${pred.triSolvable ? "a" : "no"} solution. Arc consistency is a local property.`,
            zh: `AC-3 结果为“${pred.acStatus}”：每个 r 都有支持值 g，反之亦然。但回溯${pred.triSolvable ? "找到了" : "找不到"}解。弧一致性是局部性质。`,
          }}
        />
        <Predict
          question={{ en: "Can mainland Australia be coloured with only two colours?", zh: "澳大利亚大陆能否只用两种颜色着色？" }}
          options={[{ en: "Yes", zh: "能" }, { en: "No", zh: "不能" }]}
          answer={pred.twoSolvable ? 0 : 1}
          explanation={{ en: "No: WA, NT and SA are mutually adjacent (a triangle), which needs three colours. Set colours = 2 in the lab and watch backtracking exhaust every branch.", zh: "不能：WA、NT、SA 两两相邻（三角形），需要三种颜色。在实验中把颜色数设为 2，观察回溯穷尽所有分支。" }}
        />
      </Section>
      <Section id="failure">
        <FailureList
          items={[
            { q: t("When does backtracking blow up?", "回溯何时爆炸？"), a: t("When failures are detected late: with static variable order and no propagation, a conflict between the first and last variable is rediscovered in every branch (thrashing).", "当失败被发现得太晚：静态变量顺序且无传播时，首尾变量之间的冲突会在每个分支中被重新发现（颠簸）。") },
            { q: t("What does AC-3 guarantee — and not guarantee?", "AC-3 保证什么、不保证什么？"), a: t("If it empties a domain, no solution exists (sound). If it does not, a solution may or may not exist (incomplete) — except on tree-structured constraint graphs.", "若清空某个域则必无解（可靠）。若没有，解可能存在也可能不存在（不完备）——树结构约束图除外。") },
            { q: t("Necessary assumptions", "必要假设"), a: t("Finite domains for termination; binary constraints for AC-3 as written (higher-order constraints need generalised arc consistency).", "有限域保证终止；所写 AC-3 需要二元约束（高阶约束需要广义弧一致性）。") },
            { q: t("Common misconception", "常见误解"), a: t("“More constraints always make a problem harder.” Constraints are also information: with propagation they prune the search. But contradictory constraints make the problem unsatisfiable.", "“约束越多问题越难。”约束也是信息：配合传播能剪枝。但矛盾的约束使问题无解。") },
            { q: t("Alternatives", "替代方法"), a: t("Local search (min-conflicts) for very large satisfiable problems such as million-queens; conflict-directed backjumping; SAT solvers.", "局部搜索（最小冲突）用于超大可满足问题，如百万皇后；冲突导向回跳；SAT 求解器。") },
          ]}
        />
      </Section>
      <Section id="practice">
        <Practice module="constraints" limit={6} />
      </Section>
      <Section id="research" title={t("Further reading · Research extensions", "课外拓展 · 论文与研究问题")}>
        <TopicPapers topic="constraints" />
        <Callout kind="speculative">
          {t(
            "Constraints can be viewed as a computational resource: each one trades expressive freedom for tractability. An open design question for reasoning systems is how to choose which constraints to impose (or relax) when the problem statement itself is uncertain — e.g. a planner deciding which soft preferences to treat as hard constraints to make search feasible.",
            "约束可以看作一种计算资源：每个约束都以表达自由换取可处理性。推理系统的一个开放设计问题是：当问题陈述本身不确定时，应施加（或放松）哪些约束——例如规划器决定把哪些软偏好当作硬约束以使搜索可行。",
          )}
        </Callout>
      </Section>
    </article>
  );
}
