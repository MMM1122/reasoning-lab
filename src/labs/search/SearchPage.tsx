"use client";
import { useMemo } from "react";
import { ScopeNote, TopicPapers } from "@/components/learning/ReadingDesk";
import { useT } from "@/hooks/useT";
import { Callout, FailureList, ModuleHeader, RepresentationTable, Section, SectionNav } from "@/components/learning/Section";
import { Equation } from "@/components/mathematics/Equation";
import { TeX } from "@/components/mathematics/TeX";
import { Predict } from "@/components/learning/Predict";
import { Practice } from "@/components/assessment/Practice";
import { SearchLab } from "./SearchLab";
import { GRAPH_PRESETS } from "@/data/presets/search";
import { runSearch, euclidHeuristic, iddfsGenerated, bfsGenerated } from "@/lib/algorithms/search";
import { FrontierGrowth } from "./FrontierGrowth";
import { WeightedAstar } from "./WeightedAstar";
import { BeamSearch } from "./BeamSearch";
import { JpsLab } from "./JpsLab";
import { AraLab } from "./AraLab";
import { LpaLab } from "./LpaLab";
import { DstarLab } from "./DstarLab";
import { BiAstarLab } from "./BiAstarLab";
import { AltLab } from "./AltLab";
import { FringeLab } from "./FringeLab";
import { AnyAngleLab } from "./AnyAngleLab";
import { HpaLab } from "./HpaLab";
import { MapfLab } from "./MapfLab";
import { CbsLab } from "./CbsLab";
import { EcbsLab } from "./EcbsLab";
import { WhcaLab } from "./WhcaLab";
import { WhcaPriorityLab } from "./WhcaPriorityLab";
import { LifelongLab } from "./LifelongLab";
import { TokenLab } from "./TokenLab";
import { ParkingLab } from "./ParkingLab";
import { EesLab } from "./EesLab";
import { PtsLab } from "./PtsLab";
import { EightPuzzle } from "./EightPuzzle";
import { LinearConflictLab } from "./LinearConflictLab";
import { RbfsLab } from "./RbfsLab";
import { SmaStarLab } from "./SmaStarLab";
import { BnbLab } from "./BnbLab";
import { AndOrLab } from "./AndOrLab";
import { LrtaLab } from "./LrtaLab";

export function SearchPage() {
  const { t } = useT();
  // Predictions are computed from the real algorithm so the reveal always matches the lab.
  const pred = useMemo(() => {
    const p = GRAPH_PRESETS.find((x) => x.id === "shortcut")!;
    const h = { ...euclidHeuristic(p.graph, p.goal, 10), ...(p.heuristic ?? {}) };
    const greedy = runSearch({ graph: p.graph, start: p.start, goal: p.goal, heuristic: h, mode: "graph", algorithm: "greedy" }).at(-1)!.state.solutionCost!;
    const astar = runSearch({ graph: p.graph, start: p.start, goal: p.goal, heuristic: h, mode: "graph", algorithm: "astar" }).at(-1)!.state.solutionCost!;
    const m = GRAPH_PRESETS.find((x) => x.id === "misleading")!;
    const mh = { ...m.heuristic!, B: 20 };
    const astarBad = runSearch({ graph: m.graph, start: m.start, goal: m.goal, heuristic: mh, mode: "graph", algorithm: "astar" }).at(-1)!.state.solutionCost!;
    return { greedy, astar, astarBad };
  }, []);

  return (
    <article>
      <ModuleHeader
        kicker={t("II · Reasoning · Laboratory 04", "II · 推理 · 实验室 04")}
        title={t("Search Laboratory", "搜索实验室 (Search)")}
        subtitle={t(
          "Finding a sequence of actions is finding a path in a graph. Every search algorithm is the same loop with a different rule for which path to extend next.",
          "寻找动作序列就是在图中寻找路径。每种搜索算法都是同一个循环，只是“下一步扩展哪条路径”的规则不同。",
        )}
      />
      <ScopeNote topic="search" />
      <SectionNav ids={["motivation", "representation", "math", "experiment", "predict", "failure", "practice", "research"]} />

      <Section id="motivation">
        <p>
          {t(
            "Many problems have no formula for the answer, only a way to check one: a route reaches the destination, a puzzle is solved, a schedule is valid. When we can describe the states, the actions between them and the goal, the problem becomes systematic exploration.",
            "很多问题没有直接给出答案的公式，只有检验答案的方法：路线到达目的地、谜题被解开、日程有效。当我们能描述状态、状态之间的动作以及目标时，问题就变成了系统化的探索。",
          )}
        </p>
        <p>
          {t(
            "Trying random action sequences is hopeless: with branching factor b there are b^d sequences of length d. Search algorithms organise this exploration so that nothing is missed (completeness), the best answer is found first (optimality), and as little is explored as possible (efficiency). No single algorithm wins on all three; the lab below lets you see the trade-offs.",
            "随机尝试动作序列毫无希望：分支因子为 b 时长度为 d 的序列有 b^d 个。搜索算法组织这种探索，使其不遗漏（完备性）、先找到最优答案（最优性）、尽量少探索（效率）。没有算法能在三者上全胜；下面的实验让你看到其中的权衡。",
          )}
        </p>
      </Section>

      <Section id="representation">
        <RepresentationTable
          rows={[
            { k: t("Input", "输入"), v: t("A graph (states as nodes, actions as edges with nonnegative costs), a start node and a goal test.", "一个图（状态为节点，动作为带非负代价的边）、起始节点和目标测试。") },
            { k: t("Output", "输出"), v: t("A path from start to a goal node, or failure if none exists.", "从起点到目标节点的路径；若不存在则返回失败。") },
            { k: t("State", "状态"), v: t("Here: a node id, or a grid cell (row, col). The algorithm's own state is the frontier plus the explored set.", "此处为节点编号或网格单元 (行, 列)。算法自身的状态是前沿与已探索集合。") },
            { k: t("Assumptions", "假设"), v: t("Fully observable, deterministic, known, static world; finite branching; edge costs ≥ 0.", "完全可观察、确定性、已知、静态的世界；有限分支；边代价 ≥ 0。") },
            { k: t("Constraints", "约束"), v: t("Only actions that exist as edges may be used; walls are missing edges.", "只能使用作为边存在的动作；墙就是缺失的边。") },
            { k: t("Objective", "目标"), v: t("Find any path (BFS, DFS, Greedy) or a minimum-cost path (UCS, A*).", "找到任意路径（BFS、DFS、贪婪），或最小代价路径（UCS、A*）。") },
          ]}
        />
        <Callout kind="derived">
          {t(
            "Tree search vs graph search: the state graph may have cycles, so the tree of paths it unfolds into can be infinite. Graph search remembers expanded states and prunes paths that reach them again; tree search does not. This single choice changes completeness (DFS) and memory use.",
            "树搜索与图搜索：状态图可能有环，因此展开得到的路径树可能是无限的。图搜索记住已扩展的状态，并剪掉再次到达它们的路径；树搜索不这样做。这一选择会改变完备性（DFS）与内存使用。",
          )}
        </Callout>
      </Section>

      <Section id="math">
        <p>{t("All five algorithms pop the frontier path that minimises a priority:", "五种算法都弹出使优先级最小的前沿路径：")}</p>
        <table className="my-2 w-full border border-line text-sm">
          <tbody>
            {[
              ["BFS", "\\text{insertion order (FIFO)}", t("shallowest first", "最浅优先")],
              ["DFS", "-\\text{insertion order (LIFO)}", t("deepest first", "最深优先")],
              ["UCS", "g(n)", t("cheapest path so far", "当前最便宜路径")],
              ["Greedy", "h(n)", t("closest-looking to goal", "看起来离目标最近")],
              ["A*", "f(n) = g(n) + h(n)", t("cheapest estimated total", "估计总代价最小")],
            ].map(([a, f, d]) => (
              <tr key={a} className="border-t border-line">
                <td className="px-3 py-1.5 font-mono text-accent">{a}</td>
                <td className="px-3 py-1.5">
                  <TeX>{f}</TeX>
                </td>
                <td className="px-3 py-1.5 text-muted">{d}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Equation
          tex="f(n) = g(n) + h(n)"
          symbols={[
            { symbol: "n", meaning: t("the last node of a frontier path", "前沿路径的最后一个节点") },
            { symbol: "g(n)", meaning: t("cost actually paid from start to n along this path: the sum of its edge costs", "沿这条路径从起点到 n 实际付出的代价：其边代价之和") },
            { symbol: "h(n)", meaning: t("heuristic estimate of the cheapest remaining cost from n to a goal", "从 n 到目标的最低剩余代价的启发式估计") },
            { symbol: "h^*(n)", meaning: t("the true cheapest remaining cost (unknown to the algorithm; computed here by Dijkstra for analysis)", "真实的最低剩余代价（算法不知道；此处用 Dijkstra 计算以便分析）") },
            { symbol: "f(n)", meaning: t("estimated cost of the cheapest solution that extends this path", "延伸这条路径的最便宜解的估计代价") },
          ]}
        />
        <p>
          {t("Why add them? g alone (UCS) ignores where the goal is; h alone (Greedy) ignores what the path already cost. Their sum estimates the total cost of a complete solution through n, which is exactly the quantity we want to minimise.", "为什么相加？只看 g（UCS）忽略了目标在哪里；只看 h（贪婪）忽略了路径已付出的代价。两者之和估计了经过 n 的完整解的总代价，这正是我们想最小化的量。")}
        </p>
        <p>
          <strong>{t("Numerical example", "数值示例")}</strong>{" "}
          {t("(Expensive Shortcut preset). From S, the frontier holds G with g = 20, h = 0, f = 20, and A with g = 3, h ≈ 6.4, f ≈ 9.4. Greedy pops G (h = 0 is smallest) and pays 20. A* pops A (f = 9.4 < 20), then B (f ≈ 10.2), then reaches G with g = 11 < 20.", "（昂贵捷径预设）。从 S 出发，前沿有 G：g = 20、h = 0、f = 20；以及 A：g = 3、h ≈ 6.4、f ≈ 9.4。贪婪弹出 G（h = 0 最小）付出 20。A* 弹出 A（f = 9.4 < 20），再弹出 B（f ≈ 10.2），最后以 g = 11 < 20 到达 G。")}
        </p>
        <Equation
          tex="\text{admissible: } \forall n,\; h(n) \le h^*(n) \qquad \text{consistent: } \forall (n,m),\; h(n) \le c(n,m) + h(m)"
          symbols={[{ symbol: "c(n,m)", meaning: t("cost of the edge from n to m", "从 n 到 m 的边代价") }]}
        />
        <Callout kind="established">
          {t(
            "Why admissibility gives optimality (tree search): suppose a suboptimal goal path with cost C > C* is popped. Some node n on an optimal path is still on the frontier with f(n) = g(n) + h(n) ≤ g(n) + h*(n) = C* < C, so n would have been popped first. Contradiction.",
            "为什么可采纳性带来最优性（树搜索）：假设一条代价 C > C* 的次优目标路径被弹出。最优路径上某节点 n 仍在前沿，且 f(n) = g(n) + h(n) ≤ g(n) + h*(n) = C* < C，因此 n 应先被弹出。矛盾。",
          )}
        </Callout>
        <Callout kind="derived">
          {t(
            "Consistency adds: f never decreases along a path (f(m) = g(n) + c + h(m) ≥ g(n) + h(n) = f(n)), so the first time A* expands a node it has found the cheapest path to it. That is what makes pruning expanded nodes safe in graph search.",
            "一致性进一步保证：沿路径 f 不减（f(m) = g(n) + c + h(m) ≥ g(n) + h(n) = f(n)），因此 A* 首次扩展某节点时已找到到它的最便宜路径。这正是图搜索中剪掉已扩展节点安全的原因。",
          )}
        </Callout>
        <div className="my-3 overflow-x-auto">
        <table className="w-full border border-line text-sm">
          <thead className="bg-surface font-mono text-[11px] text-muted">
            <tr>
              <th className="px-2 py-1 text-left">{t("algorithm", "算法")}</th>
              <th className="px-2 py-1 text-left">{t("complete?", "完备？")}</th>
              <th className="px-2 py-1 text-left">{t("optimal?", "最优？")}</th>
              <th className="px-2 py-1 text-left">{t("time", "时间")}</th>
              <th className="px-2 py-1 text-left">{t("space", "空间")}</th>
            </tr>
          </thead>
          <tbody className="font-mono text-[12px]">
            {[
              ["BFS", t("yes (finite b)", "是（有限 b）"), t("for unit costs", "单位代价时"), "O(b^d)", "O(b^d)"],
              ["DFS", t("no (cycles, infinite depth)", "否（环、无限深度）"), t("no", "否"), "O(b^m)", "O(bm)"],
              ["UCS", t("yes (costs ≥ ε > 0)", "是（代价 ≥ ε > 0）"), t("yes", "是"), "O(b^{1+⌊C*/ε⌋})", "O(b^{1+⌊C*/ε⌋})"],
              ["IDDFS", t("yes (finite b)", "是（有限 b）"), t("for unit costs", "单位代价时"), "O(b^d)", "O(bd)"],
              [t("Bidirectional BFS", "双向 BFS"), t("yes (finite b)", "是（有限 b）"), t("for unit costs", "单位代价时"), "O(b^{d/2})", "O(b^{d/2})"],
              ["IDA*", t("yes (costs ≥ ε > 0)", "是（代价 ≥ ε > 0）"), t("h admissible", "h 可采纳"), t("depends on h", "取决于 h"), "O(bd)"],
              ["Greedy", t("graph search on finite graphs", "有限图上的图搜索"), t("no", "否"), "O(b^m)", "O(b^m)"],
              ["A*", t("yes (costs ≥ ε > 0)", "是（代价 ≥ ε > 0）"), t("h admissible (tree) / consistent (graph)", "h 可采纳（树）/一致（图）"), t("depends on h", "取决于 h"), t("depends on h", "取决于 h")],
            ].map((r) => (
              <tr key={r[0]} className="border-t border-line">
                {r.map((c, i) => (
                  <td key={i} className="px-2 py-1">
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <p className="text-xs text-muted">{t("b: branching factor, d: depth of the shallowest goal, m: maximum depth, C*: optimal cost, ε: smallest edge cost.", "b：分支因子，d：最浅目标深度，m：最大深度，C*：最优代价，ε：最小边代价。")}</p>
        <p className="mt-2 text-sm" data-iddfs-overhead={`${iddfsGenerated(10, 5)}|${bfsGenerated(10, 5)}`}>
          {t(
            `Iterative deepening runs depth-limited DFS with limits 0, 1, 2, … until a goal appears, so it keeps DFS's small frontier and still finds the shallowest goal first. It repeats the shallow work: a node at depth k is generated once in every iteration whose limit is k or more, that is d − k + 1 times. With b = 10 and d = 5 that makes ${iddfsGenerated(10, 5).toLocaleString("en-US")} generations against ${bfsGenerated(10, 5).toLocaleString("en-US")} for BFS, about ${Math.round(100 * (iddfsGenerated(10, 5) / bfsGenerated(10, 5) - 1))}% more, because most nodes sit at the deepest level.`,
            `迭代加深以限制 0、1、2、… 运行深度受限的 DFS，直到出现目标，因此它保留了 DFS 的小前沿，又仍能最先找到最浅的目标。它会重复浅层的工作：深度为 k 的节点在每一次限制不小于 k 的迭代中各生成一次，即 d − k + 1 次。当 b = 10、d = 5 时共生成 ${iddfsGenerated(10, 5).toLocaleString("en-US")} 次，而 BFS 为 ${bfsGenerated(10, 5).toLocaleString("en-US")} 次，约多 ${Math.round(100 * (iddfsGenerated(10, 5) / bfsGenerated(10, 5) - 1))}%，因为大多数节点位于最深的一层。`,
          )}
        </p>
        <FrontierGrowth />
        <p className="mt-2 text-sm">
          {t(
            "Bidirectional BFS runs a second search backwards from the goal, along edges in reverse, and grows whichever frontier is smaller by one whole layer. When a layer reaches a node the other side has reached, the shortest join in that layer is a path with the fewest edges. Each side only goes about half the depth, so with branching factor b both time and memory fall from about b^d to about 2·b^{d/2}; it needs a single known goal and a way to list predecessors.",
            "双向 BFS 从目标沿反向的边再运行一个搜索，每次把较小的前沿扩展一整层。当某一层到达了另一侧已到达的节点时，该层中最短的汇合路径就是边数最少的路径。每一侧只需走大约一半的深度，因此当分支因子为 b 时，时间和内存都从约 b^d 降到约 2·b^{d/2}；它需要一个确定的目标，以及列出前驱的方法。",
          )}
        </p>
        <p className="mt-2 text-sm">
          {t(
            "IDA* applies the same idea to A*: instead of a depth limit it bounds f = g + h, starting at h(start). A pass does not expand any path whose f is over the bound, and the next pass uses the smallest f that went over. With an admissible h the first goal it pops within the bound is a cheapest one, and it keeps only a DFS-sized frontier; the price is repeated passes, many of them when the costs take many different values.",
            "IDA* 把同样的思路用于 A*：它不设深度限制，而是给 f = g + h 设界限，从 h(start) 开始。一轮中不扩展 f 超过界限的路径，下一轮用超过界限的最小 f。若 h 可采纳，它在界限内弹出的第一个目标就是代价最小的，而且只保留 DFS 大小的前沿；代价是重复多轮，当代价取值很多样时轮数很多。",
          )}
        </p>
      </Section>

      <Section id="experiment" title={t("D–E · Interactive Experiment & Algorithm Explorer", "D–E · 交互实验与算法探索器")}>
        <SearchLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Weighted A*: trading optimality for speed", "加权 A*：用最优性换速度")}</h3>
        <WeightedAstar />
        <BeamSearch />
        <JpsLab />
        <AraLab />
        <EesLab />
        <PtsLab />
        <LpaLab />
        <DstarLab />
        <BiAstarLab />
        <AltLab />
        <FringeLab />
        <AnyAngleLab />
        <HpaLab />
        <MapfLab />
        <CbsLab />
        <EcbsLab />
        <WhcaLab />
        <WhcaPriorityLab />
        <LifelongLab />
        <TokenLab />
        <ParkingLab />
        <EightPuzzle />
        <LinearConflictLab />
        <RbfsLab />
        <SmaStarLab />
        <BnbLab />
        <LrtaLab />
        <AndOrLab />
      </Section>

      <Section id="predict">
        <Predict
          question={{ en: "Expensive Shortcut: what path cost will Greedy Best-First return?", zh: "昂贵捷径：贪婪最佳优先会返回多少路径代价？" }}
          options={[{ en: "11", zh: "11" }, { en: "15", zh: "15" }, { en: "20", zh: "20" }]}
          answer={[11, 15, 20].indexOf(pred.greedy)}
          explanation={{ en: `Greedy returns ${pred.greedy}: after expanding S, G has h = 0 and is popped immediately, regardless of its g. A* returns ${pred.astar}.`, zh: `贪婪返回 ${pred.greedy}：扩展 S 后 G 的 h = 0，立即被弹出，不管其 g。A* 返回 ${pred.astar}。` }}
        />
        <Predict
          question={{ en: "Misleading Heuristic with h(B) changed to 20. Will A* still find the optimal cost 8?", zh: "误导性启发式中把 h(B) 改为 20。A* 还能找到最优代价 8 吗？" }}
          options={[{ en: "Yes, A* is always optimal", zh: "能，A* 总是最优" }, { en: "No", zh: "不能" }]}
          answer={pred.astarBad > 8 ? 1 : 0}
          explanation={{ en: `A* returns ${pred.astarBad}. h(B) = 20 > h*(B) = 6 is inadmissible: f(B) = 22 keeps B on the frontier until the detour via D completes. Optimality is a property of A* *with an admissible heuristic*.`, zh: `A* 返回 ${pred.astarBad}。h(B) = 20 > h*(B) = 6 不可采纳：f(B) = 22 使 B 一直留在前沿，直到经 D 的弯路完成。最优性是“使用可采纳启发式的 A*”的性质。` }}
        />
        <Predict
          question={{ en: "On an open grid, which explores fewer cells before reaching the goal: BFS or A* with Manhattan distance?", zh: "在空旷网格上，到达目标前哪个探索的格子更少：BFS 还是使用曼哈顿距离的 A*？" }}
          options={[{ en: "BFS", zh: "BFS" }, { en: "A*", zh: "A*" }, { en: "Same", zh: "相同" }]}
          answer={1}
          explanation={{ en: "A* focuses on cells with low g + h, a narrow band toward the goal; BFS expands every cell closer than the goal in every direction. Check it with the Open field grid preset and comparison mode.", zh: "A* 聚焦于 g + h 较低的格子，形成指向目标的窄带；BFS 会扩展所有比目标近的格子，无论方向。用“空旷场地”预设和对比模式验证。" }}
        />
      </Section>

      <Section id="failure">
        <FailureList
          items={[
            { q: t("When does BFS fail to be optimal?", "BFS 何时不最优？"), a: t("When edge costs differ. It minimises the number of edges (Shortest Path Trap preset).", "当边代价不同时。它最小化边数（最短路径陷阱预设）。") },
            { q: t("When does DFS fail to terminate?", "DFS 何时不终止？"), a: t("Tree search on graphs with cycles, or infinite-depth spaces. Switch to tree mode on any cyclic preset to watch the budget run out.", "在有环图上的树搜索，或无限深度空间。在任何有环预设上切换到树搜索模式，观察预算耗尽。") },
            { q: t("When does A* return a suboptimal path?", "A* 何时返回次优路径？"), a: t("With an inadmissible heuristic, or an inconsistent one in graph search without reopening (Inconsistent Heuristic preset).", "使用不可采纳启发式，或在不重新打开节点的图搜索中使用不一致启发式（不一致启发式预设）。") },
            { q: t("Necessary vs sufficient assumptions", "必要与充分假设"), a: t("Admissibility is sufficient for A* tree-search optimality but not necessary: an inadmissible h can still find the optimum on a lucky graph. Consistency is sufficient for graph search without reopening; reopening removes the need for it at extra cost.", "可采纳性对 A* 树搜索的最优性是充分但非必要的：在“幸运”的图上不可采纳的 h 也可能找到最优。一致性对不重新打开节点的图搜索是充分的；重新打开节点则以额外代价消除这一要求。") },
            { q: t("Common misconception", "常见误解"), a: t("“A* is fast.” A* can still expand exponentially many nodes; with h = 0 it is exactly UCS. Its efficiency is only as good as its heuristic.", "“A* 很快。”A* 仍可能扩展指数级节点；h = 0 时它就是 UCS。它的效率取决于启发式的质量。") },
            { q: t("What might work better?", "什么可能更好？"), a: t("Iterative deepening (DFS memory, BFS completeness), IDA*, bidirectional search, or a better-informed heuristic from a relaxed problem.", "迭代加深（DFS 的内存，BFS 的完备性）、IDA*、双向搜索，或由松弛问题得到的更有信息量的启发式。") },
          ]}
        />
      </Section>

      <Section id="practice">
        <Practice module="search" limit={6} />
      </Section>

      <Section id="research" title={t("Further reading · Research extensions", "课外拓展 · 论文与研究问题")}>
        <TopicPapers topic="search" />
        <Callout kind="speculative">
          {t(
            "Search algorithms assume the problem formulation is right. A searcher with a misleading heuristic can be perfectly efficient and still explore the wrong region. Can an agent detect, from its own search statistics (stagnating best f, repeated dead ends), that its heuristic is misleading? This question is explored in the Meta-Reasoning Lab as a sandbox, not as an established result.",
            "搜索算法假设问题表述是正确的。带误导性启发式的搜索者可能非常高效，却在错误的区域探索。智能体能否从自身的搜索统计（最佳 f 停滞、反复的死胡同）中察觉启发式具有误导性？元推理实验室以沙盒形式探讨这一问题，而非既定结论。",
          )}
        </Callout>
      </Section>
    </article>
  );
}
