/**
 * Additional original algorithm-tracing and calculation questions. NOT official UBC examination questions.
 * Every answer is checked against the lab's algorithms in src/tests/questions.test.ts.
 */
import { B, type Question } from "./types";

const G1 = B(
  "Undirected graph: S–A (1), S–B (2), A–C (4), B–C (1), C–G (3), A–G (8). Heuristic h: S = 5, A = 6, B = 4, C = 3, G = 0. Graph search, goal test when a node is popped.",
  "无向图：S–A (1)、S–B (2)、A–C (4)、B–C (1)、C–G (3)、A–G (8)。启发式 h：S = 5、A = 6、B = 4、C = 3、G = 0。图搜索，节点弹出时做目标测试。",
);

export const TRACING_QUESTIONS: Question[] = [
  /* ---------------- Search ---------------- */
  {
    id: "search-10",
    module: "search",
    kind: "mcq",
    tags: ["tracing", "prediction"],
    prompt: B(`${G1.en} In which order does A* expand nodes before it pops G?`, `${G1.zh} A* 在弹出 G 之前按什么顺序扩展节点？`),
    options: [B("S, B, C", "S, B, C"), B("S, A, B, C", "S, A, B, C"), B("S, A, G", "S, A, G"), B("S, B, A, C", "S, B, A, C")],
    answer: 0,
    why: B(
      "f(S) = 0 + 5. Expanding S adds A with f = 1 + 6 = 7 and B with f = 2 + 4 = 6, so B is next. B adds C with f = 3 + 3 = 6, which beats A's 7. C adds G with f = 6 + 0 = 6, again below 7, so G is popped next and A is never expanded.",
      "f(S) = 0 + 5。扩展 S 加入 A（f = 1 + 6 = 7）和 B（f = 2 + 4 = 6），所以下一个是 B。B 加入 C（f = 3 + 3 = 6），优于 A 的 7。C 加入 G（f = 6 + 0 = 6），仍低于 7，于是接着弹出 G，A 从未被扩展。",
    ),
    whyNot: B(
      "S, A, B, C is the UCS order (A has the lowest g = 1). S, A, G follows the fewest edges, which is what BFS returns. S, B, A, C would require A's f = 7 to beat C's f = 6.",
      "S, A, B, C 是 UCS 的顺序（A 的 g = 1 最小）。S, A, G 是边数最少的路径，即 BFS 的结果。S, B, A, C 需要 A 的 f = 7 小于 C 的 f = 6。",
    ),
    assumption: B("A* orders the frontier by f(n) = g(n) + h(n); this h is consistent, so no node needs reopening.", "A* 按 f(n) = g(n) + h(n) 排序前沿；此处 h 一致，无需重新打开节点。"),
    misconception: B("A* expands the node with the smallest h(n). That is greedy best-first search; A* adds the cost already paid.", "A* 扩展 h(n) 最小的节点。那是贪婪最佳优先搜索；A* 还加上已付出的代价。"),
  },
  {
    id: "search-11",
    module: "search",
    kind: "numeric",
    tags: ["tracing", "comparison"],
    prompt: B(`${G1.en} UCS and A* both return S–B–C–G with cost 6. How many more nodes does UCS expand than A* before popping G?`, `${G1.zh} UCS 和 A* 都返回代价为 6 的 S–B–C–G。在弹出 G 之前，UCS 比 A* 多扩展几个节点？`),
    answer: 1,
    why: B(
      "UCS orders by g only: S (0), A (1), B (2), C (3), then G (6). That is 4 expansions. A* expands S, B, C (3 expansions) because A's f = 7 exceeds the solution cost 6. The difference is 1: the heuristic let A* skip A.",
      "UCS 只按 g 排序：S (0)、A (1)、B (2)、C (3)，然后是 G (6)，共 4 次扩展。A* 扩展 S、B、C（3 次），因为 A 的 f = 7 超过解代价 6。差值为 1：启发式让 A* 跳过了 A。",
    ),
    whyNot: B("0 assumes h adds no information. 2 or more would count the goal pop as an expansion or count duplicate frontier entries.", "0 假设 h 没有提供信息。2 或更多是把目标弹出算作扩展，或重复计数了前沿中的重复项。"),
    assumption: B("A* with a consistent heuristic never expands a node with f(n) greater than the optimal cost C*.", "使用一致启发式的 A* 不会扩展 f(n) 大于最优代价 C* 的节点。"),
    misconception: B("A better heuristic changes the answer A* returns. It changes how much work A* does, not which optimal cost it finds.", "更好的启发式会改变 A* 的答案。它改变的是工作量，而不是找到的最优代价。"),
  },
  {
    id: "search-12",
    module: "search",
    kind: "numeric",
    tags: ["tracing", "failure"],
    prompt: B(
      "Undirected edges: S–A (1), A–G (10), S–B (3), B–G (3). Heuristic: S = 6, A = 1, B = 2, G = 0. What is the cost of the path Greedy Best-First Search returns?",
      "无向边：S–A (1)、A–G (10)、S–B (3)、B–G (3)。启发式：S = 6、A = 1、B = 2、G = 0。贪婪最佳优先搜索返回的路径代价是多少？",
    ),
    answer: 11,
    why: B(
      "Greedy pops the frontier node with the smallest h. After S it chooses A (h = 1) over B (h = 2); A adds G (h = 0), which is popped immediately. Path S–A–G costs 1 + 10 = 11, while S–B–G costs 6.",
      "贪婪搜索弹出 h 最小的前沿节点。S 之后选择 A（h = 1）而非 B（h = 2）；A 加入 G（h = 0），G 随即被弹出。路径 S–A–G 代价 1 + 10 = 11，而 S–B–G 只需 6。",
    ),
    whyNot: B("6 is the optimal cost, which A* or UCS would return. Greedy never compares the cost already paid.", "6 是最优代价，A* 或 UCS 会返回它。贪婪搜索从不比较已付出的代价。"),
    assumption: B("Greedy ignores g(n). Even an admissible h does not make greedy optimal.", "贪婪搜索忽略 g(n)。即使 h 可采纳，贪婪搜索也不保证最优。"),
    misconception: B("“An admissible heuristic guarantees optimality for any best-first search.” Only when it is combined with g, as in A*.", "“可采纳启发式保证任何最佳优先搜索最优。”只有与 g 结合（如 A*）时才成立。"),
  },

  /* ---------------- CSP ---------------- */
  {
    id: "constraints-8",
    module: "constraints",
    kind: "numeric",
    tags: ["tracing", "calculation"],
    prompt: B("Variables X, Y, Z each have domain {1, 2, 3}. Constraints: X < Y and Y < Z. After AC-3 finishes, how many values remain in all three domains combined?", "变量 X、Y、Z 的定义域都是 {1, 2, 3}。约束：X < Y 且 Y < Z。AC-3 结束后，三个定义域合计还剩多少个值？"),
    answer: 3,
    why: B(
      "Revising X against Y removes 3 (no larger Y). Revising Y against X removes 1; Y against Z removes 3, leaving Y = {2}. That change puts (X, Y) back on the queue, and X loses 2 (needs Y > 2). Z against Y removes 1 and 2. Result: X = {1}, Y = {2}, Z = {3}, so 3 values.",
      "用 Y 修正 X 删去 3（没有更大的 Y）。用 X 修正 Y 删去 1；用 Z 修正 Y 删去 3，Y = {2}。这一变化让 (X, Y) 重新入队，X 删去 2（需要 Y > 2）。用 Y 修正 Z 删去 1 和 2。结果：X = {1}、Y = {2}、Z = {3}，共 3 个值。",
    ),
    whyNot: B("5 stops after one pass and misses the propagation from Y's change back to X. 9 assumes arc consistency never prunes binary inequalities.", "5 只做了一轮，漏掉了 Y 变化后传播回 X。9 假设弧一致性从不剪枝二元不等式。"),
    assumption: B("When D(Y) shrinks, every arc (Xk, Y) pointing into Y must be re-checked.", "当 D(Y) 缩小时，所有指向 Y 的弧 (Xk, Y) 都必须重新检查。"),
    misconception: B("One sweep over the arcs is enough. Propagation is what makes AC-3 stronger than a single pass.", "对所有弧扫描一遍就够了。正是传播使 AC-3 强于单遍检查。"),
  },

  /* ---------------- Bayesian ---------------- */
  {
    id: "bayesian-9",
    module: "bayesian",
    kind: "numeric",
    tags: ["calculation"],
    tolerance: 0.001,
    prompt: B("Chain A → B → C with P(a) = 0.2, P(b | a) = 0.9, P(b | ¬a) = 0.1, P(c | b) = 0.8, P(c | ¬b) = 0.3. What is P(c)?", "链 A → B → C，P(a) = 0.2，P(b | a) = 0.9，P(b | ¬a) = 0.1，P(c | b) = 0.8，P(c | ¬b) = 0.3。P(c) 是多少？"),
    answer: 0.43,
    why: B("First P(b) = 0.2·0.9 + 0.8·0.1 = 0.26. Then P(c) = P(b)·0.8 + P(¬b)·0.3 = 0.26·0.8 + 0.74·0.3 = 0.208 + 0.222 = 0.43.", "先求 P(b) = 0.2·0.9 + 0.8·0.1 = 0.26。再求 P(c) = P(b)·0.8 + P(¬b)·0.3 = 0.26·0.8 + 0.74·0.3 = 0.208 + 0.222 = 0.43。"),
    whyNot: B("0.8 or 0.3 uses one CPT row as if B were known. 0.26 is P(b), one step too early.", "0.8 或 0.3 把某一行 CPT 当作 B 已知。0.26 是 P(b)，少算了一步。"),
    assumption: B("Marginalising: P(c) = Σ_b P(c | b) P(b), which needs P(b) from the parent first.", "边缘化：P(c) = Σ_b P(c | b) P(b)，需要先由父节点求出 P(b)。"),
    misconception: B("A conditional probability P(c | b) is the same as the marginal P(c).", "条件概率 P(c | b) 等于边缘概率 P(c)。"),
  },
  {
    id: "bayesian-10",
    module: "bayesian",
    kind: "numeric",
    tags: ["calculation", "tracing"],
    tolerance: 0.002,
    prompt: B("Same chain A → B → C (P(a) = 0.2, P(b | a) = 0.9, P(b | ¬a) = 0.1, P(c | b) = 0.8, P(c | ¬b) = 0.3). We observe c. What is P(a | c)?", "同一条链 A → B → C（P(a) = 0.2，P(b | a) = 0.9，P(b | ¬a) = 0.1，P(c | b) = 0.8，P(c | ¬b) = 0.3）。观察到 c，P(a | c) 是多少？"),
    answer: 0.349,
    why: B(
      "Sum out B: P(c | a) = 0.9·0.8 + 0.1·0.3 = 0.75, so P(a, c) = 0.2·0.75 = 0.15. From the previous question P(c) = 0.43. Normalise: 0.15 / 0.43 ≈ 0.349. Evidence at the end of the chain raises the belief in A from 0.2.",
      "对 B 求和：P(c | a) = 0.9·0.8 + 0.1·0.3 = 0.75，所以 P(a, c) = 0.2·0.75 = 0.15。由上一题 P(c) = 0.43。归一化：0.15 / 0.43 ≈ 0.349。链末端的证据把对 A 的信念从 0.2 提高了。",
    ),
    whyNot: B("0.15 is the joint P(a, c), not yet divided by P(c). 0.75 is P(c | a), the reverse conditional.", "0.15 是联合概率 P(a, c)，尚未除以 P(c)。0.75 是 P(c | a)，方向反了。"),
    assumption: B("Bayes' rule with B summed out: P(a | c) = Σ_b P(a, b, c) / P(c).", "对 B 求和后的贝叶斯规则：P(a | c) = Σ_b P(a, b, c) / P(c)。"),
    misconception: B("P(a | c) and P(c | a) are interchangeable.", "P(a | c) 与 P(c | a) 可以互换。"),
  },
  {
    id: "bayesian-11",
    module: "bayesian",
    kind: "mcq",
    tags: ["concept", "assumption"],
    prompt: B("In the same chain A → B → C, B is observed true and then C is also observed true. What happens to P(a)?", "在同一条链 A → B → C 中，先观察到 B 为真，再观察到 C 为真。P(a) 会怎样？"),
    options: [B("It rises further", "进一步上升"), B("It falls", "下降"), B("It stays at P(a | b) ≈ 0.692", "保持在 P(a | b) ≈ 0.692"), B("It returns to the prior 0.2", "回到先验 0.2")],
    answer: 2,
    why: B("In a chain, observing the middle node blocks the path: A ⊥ C | B. So P(a | b, c) = P(a | b) = 0.18 / 0.26 ≈ 0.692. C carries no extra information about A once B is known.", "在链中，观察中间节点会阻断路径：A ⊥ C | B。因此 P(a | b, c) = P(a | b) = 0.18 / 0.26 ≈ 0.692。已知 B 后，C 不再提供关于 A 的额外信息。"),
    whyNot: B("“Rises further” would be right if B were unobserved (the previous question). “Falls” describes explaining away, which needs a collider. The prior is only recovered with no evidence at all.", "若 B 未被观察（上一题），“进一步上升”才对。“下降”描述的是解释消除，需要汇连结构。只有完全没有证据时才回到先验。"),
    assumption: B("d-separation: a chain is blocked by observing its middle node.", "d-分离：观察链的中间节点会阻断该链。"),
    misconception: B("Every additional observation changes every posterior.", "每多一个观察都会改变所有后验。"),
  },

  /* ---------------- MDP ---------------- */
  {
    id: "mdp-7",
    module: "mdp",
    kind: "numeric",
    tags: ["tracing", "calculation"],
    tolerance: 0.001,
    prompt: B(
      "A 1 × 3 corridor: cells L, M and a terminal G (reward +10 on entering). γ = 0.9, the intended move succeeds with probability 0.8 and otherwise the agent slips sideways into a wall and stays put. Step reward 0, V₀ = 0. After two synchronous sweeps of value iteration, what is V₂(L)?",
      "1 × 3 走廊：格子 L、M 和终止格 G（进入时奖励 +10）。γ = 0.9，预期移动以 0.8 成功，否则侧滑撞墙留在原地。步奖励 0，V₀ = 0。同步值迭代两轮后，V₂(L) 是多少？",
    ),
    answer: 5.76,
    why: B(
      "Sweep 1: V₁(M) = 0.8·(10 + 0.9·0) + 0.2·(0 + 0.9·0) = 8; V₁(L) = 0 because nothing is reachable yet. Sweep 2 uses V₁: V₂(L) = 0.8·(0 + 0.9·8) + 0.2·(0 + 0.9·0) = 5.76.",
      "第 1 轮：V₁(M) = 0.8·(10 + 0.9·0) + 0.2·(0 + 0.9·0) = 8；V₁(L) = 0，因为还到不了任何奖励。第 2 轮使用 V₁：V₂(L) = 0.8·(0 + 0.9·8) + 0.2·(0 + 0.9·0) = 5.76。",
    ),
    whyNot: B("7.2 ignores the 0.2 chance of slipping. 0 forgets that value propagates one step per sweep. 8 copies M's value without discounting.", "7.2 忽略了 0.2 的侧滑概率。0 忘了值每轮传播一步。8 直接照搬 M 的值而未折扣。"),
    assumption: B("Synchronous updates: every V₂ uses only V₁ values. Terminal states keep V = 0 and the reward is received on entering.", "同步更新：所有 V₂ 只使用 V₁。终止状态保持 V = 0，奖励在进入时获得。"),
    misconception: B("Value iteration reaches every state in one sweep. Information travels one transition per sweep.", "值迭代一轮就能到达所有状态。信息每轮只传播一次转移。"),
  },
  {
    id: "mdp-8",
    module: "mdp",
    kind: "numeric",
    tags: ["calculation"],
    tolerance: 0.001,
    prompt: B("A non-terminal state loops back to itself forever and pays reward 2 on every step. With γ = 0.8, what is its value?", "一个非终止状态永远回到自身，每步获得奖励 2。γ = 0.8 时，它的值是多少？"),
    answer: 10,
    why: B("V = 2 + 0.8·V, so V = 2 / (1 − 0.8) = 10. Equivalently, the geometric series 2 + 2·0.8 + 2·0.8² + … sums to 10.", "V = 2 + 0.8·V，所以 V = 2 / (1 − 0.8) = 10。等价地，几何级数 2 + 2·0.8 + 2·0.8² + … 之和为 10。"),
    whyNot: B("1.6 discounts the first reward. Infinity ignores discounting, which is exactly what γ < 1 prevents.", "1.6 把第一步奖励也折扣了。无穷大忽略了折扣，而 γ < 1 正是为了避免它。"),
    assumption: B("γ < 1 makes infinite-horizon returns finite when rewards are bounded.", "当奖励有界时，γ < 1 使无限时域的回报有限。"),
    misconception: B("An infinite stream of rewards always has infinite value.", "无限的奖励流总是有无穷大的值。"),
  },

  /* ---------------- RL ---------------- */
  {
    id: "reinforcement-7",
    module: "reinforcement",
    kind: "mcq",
    tags: ["tracing", "prediction"],
    prompt: B("UCB1 with c = 1 at step t = 25. Arm 1: Q = 0.6, pulled 20 times. Arm 2: Q = 0.4, pulled 5 times. Which arm does UCB choose?", "UCB1，c = 1，第 t = 25 步。臂 1：Q = 0.6，被拉 20 次。臂 2：Q = 0.4，被拉 5 次。UCB 选择哪个臂？"),
    options: [B("Arm 1, because its estimate is higher", "臂 1，因为估计值更高"), B("Arm 2, because its uncertainty bonus is larger", "臂 2，因为不确定性奖励更大"), B("Either, chosen at random", "随机二选一"), B("Neither; UCB stops exploring after 25 steps", "都不选；UCB 在 25 步后停止探索")],
    answer: 1,
    why: B("Score = Q + c·√(ln t / N). ln 25 ≈ 3.219. Arm 1: 0.6 + √(3.219/20) ≈ 0.6 + 0.401 = 1.001. Arm 2: 0.4 + √(3.219/5) ≈ 0.4 + 0.802 = 1.202. Arm 2 has the higher upper bound.", "得分 = Q + c·√(ln t / N)。ln 25 ≈ 3.219。臂 1：0.6 + √(3.219/20) ≈ 0.6 + 0.401 = 1.001。臂 2：0.4 + √(3.219/5) ≈ 0.4 + 0.802 = 1.202。臂 2 的上界更高。"),
    whyNot: B("Choosing arm 1 is the greedy rule. UCB is deterministic, so there is no coin flip, and its bonus shrinks with N but never switches off.", "选臂 1 是贪婪规则。UCB 是确定性的，没有抛硬币；其奖励项随 N 减小但不会关闭。"),
    assumption: B("Optimism in the face of uncertainty: rarely tried arms get a larger bonus.", "面对不确定性保持乐观：较少尝试的臂获得更大的奖励项。"),
    misconception: B("UCB always picks the arm with the best estimate so far.", "UCB 总是选择目前估计最好的臂。"),
  },
  {
    id: "reinforcement-8",
    module: "reinforcement",
    kind: "numeric",
    tags: ["calculation"],
    tolerance: 0.001,
    prompt: B("ε-greedy with ε = 0.1 and 4 arms. When it explores it picks uniformly among all 4 arms. What is the probability that it selects the current greedy arm?", "ε-贪婪，ε = 0.1，共 4 个臂。探索时在全部 4 个臂中均匀选择。它选中当前贪婪臂的概率是多少？"),
    answer: 0.925,
    why: B("With probability 0.9 it exploits and picks the greedy arm. With probability 0.1 it explores, and 1 of the 4 uniform choices is the greedy arm: 0.1 · 1/4 = 0.025. Total 0.925.", "以 0.9 的概率利用，选择贪婪臂。以 0.1 的概率探索，4 个均匀选项中有 1 个是贪婪臂：0.1 · 1/4 = 0.025。合计 0.925。"),
    whyNot: B("0.9 forgets that exploration can also land on the greedy arm. 0.1 confuses the exploration rate with a selection probability.", "0.9 忘了探索也可能选到贪婪臂。0.1 把探索率误当作选择概率。"),
    assumption: B("Exploration draws uniformly over all arms, including the greedy one (the convention used in this lab).", "探索在所有臂（包括贪婪臂）中均匀抽取（本实验室采用的约定）。"),
    misconception: B("ε is the probability of choosing a non-greedy arm.", "ε 是选择非贪婪臂的概率。"),
  },

  /* ---------------- Multi-agent ---------------- */
  {
    id: "multi-agent-6",
    module: "multi-agent",
    kind: "numeric",
    tags: ["tracing"],
    prompt: B("A MAX root has three MIN children with leaves (3, 12, 8), (2, 4, 6), (14, 5, 2), examined left to right. How many leaves does alpha-beta evaluate?", "MAX 根节点有三个 MIN 子节点，叶子分别为 (3, 12, 8)、(2, 4, 6)、(14, 5, 2)，从左到右检查。alpha-beta 评估多少个叶子？"),
    answer: 7,
    why: B(
      "The first MIN node needs all three leaves and returns 3, so α = 3 at the root. In the second MIN node the first leaf 2 ≤ α, so 4 and 6 are pruned. In the third, 14 and 5 are above α, and only the last leaf 2 settles it, so all three are read. 3 + 1 + 3 = 7.",
      "第一个 MIN 节点需要全部三个叶子，返回 3，于是根的 α = 3。第二个 MIN 节点的第一个叶子 2 ≤ α，因此剪掉 4 和 6。第三个节点中 14 和 5 都大于 α，直到最后的叶子 2 才确定，所以三个都要读。3 + 1 + 3 = 7。",
    ),
    whyNot: B("9 is plain minimax. 5 assumes the third subtree can be cut after its first leaf, but 14 > α gives no reason to stop.", "9 是普通 minimax。5 假设第三棵子树在第一个叶子后就能剪，但 14 > α 并不能提前停止。"),
    assumption: B("Pruning depends on move order; the minimax value (3) does not.", "剪枝效果取决于走法顺序；minimax 值（3）则不受影响。"),
    misconception: B("Alpha-beta can change the value the root receives. It only skips branches that cannot matter.", "alpha-beta 会改变根节点的值。它只跳过不可能影响结果的分支。"),
  },
  {
    id: "multi-agent-7",
    module: "multi-agent",
    kind: "numeric",
    tags: ["calculation"],
    tolerance: 0.002,
    prompt: B("Row chooses Top/Bottom, Column chooses Left/Right. Payoffs (row, col): (Top, Left) = (2, 1), (Bottom, Right) = (1, 2), all others (0, 0). In the fully mixed equilibrium, with what probability does Row play Top?", "行玩家选上/下，列玩家选左/右。收益（行, 列）：(上, 左) = (2, 1)，(下, 右) = (1, 2)，其余为 (0, 0)。在完全混合均衡中，行玩家以多大概率选上？"),
    answer: 0.667,
    why: B("Row mixes to make Column indifferent. Column's payoff from Left is p·1, from Right is (1 − p)·2. Setting p = 2(1 − p) gives p = 2/3 ≈ 0.667. (Column plays Left with 1/3, which makes Row indifferent.)", "行玩家的混合要让列玩家无差异。列玩家选左得 p·1，选右得 (1 − p)·2。令 p = 2(1 − p) 得 p = 2/3 ≈ 0.667。（列玩家以 1/3 选左，使行玩家无差异。）"),
    whyNot: B("1/3 is Column's probability of Left; each player's mix is set by the other player's payoffs. 1/2 ignores the payoffs entirely.", "1/3 是列玩家选左的概率；每个玩家的混合由对方的收益决定。1/2 完全忽略了收益。"),
    assumption: B("In a mixed equilibrium each player is indifferent among the actions it mixes over.", "在混合均衡中，每个玩家对其混合的各个行动无差异。"),
    misconception: B("A player mixes to maximise its own expected payoff directly. It mixes so the opponent cannot exploit it.", "玩家混合是为了直接最大化自己的期望收益。实际上是为了让对手无法利用自己。"),
  },

  /* ---------------- Logic ---------------- */
  {
    id: "logic-8",
    module: "logic",
    kind: "numeric",
    tags: ["calculation"],
    prompt: B("Over the atoms A, B, C, how many of the 8 models satisfy (A ∨ B) ∧ ¬C?", "在原子 A、B、C 上，8 个模型中有多少个满足 (A ∨ B) ∧ ¬C？"),
    answer: 3,
    why: B("¬C fixes C = false (4 models left). A ∨ B fails only when A = B = false, so 3 of those 4 remain.", "¬C 固定 C = 假（剩 4 个模型）。A ∨ B 只在 A = B = 假时不成立，因此其中 3 个满足。"),
    whyNot: B("6 counts the models of A ∨ B ignoring C. 4 counts the models of ¬C ignoring the disjunction.", "6 是忽略 C 时 A ∨ B 的模型数。4 是忽略析取时 ¬C 的模型数。"),
    assumption: B("A model assigns a truth value to every atom; a conjunction must hold in each conjunct.", "模型为每个原子赋真值；合取要求每个合取项都成立。"),
    misconception: B("Counting satisfying rows of each part separately and multiplying. The parts share atoms only through the model.", "分别数各部分的满足行再相乘。各部分只在同一模型中共同成立。"),
  },
  {
    id: "logic-9",
    module: "logic",
    kind: "numeric",
    tags: ["tracing"],
    prompt: B("Facts: A, B. Rules: A ∧ B → C, C → D, E → F, D ∧ F → G. After forward chaining reaches a fixed point, how many atoms are known to be true (including A and B)?", "事实：A、B。规则：A ∧ B → C、C → D、E → F、D ∧ F → G。前向链接到达不动点后，有多少个原子被确定为真（包括 A 和 B）？"),
    answer: 4,
    why: B("A ∧ B fires and adds C; C → D adds D. E is never established, so E → F cannot fire, and D ∧ F → G is blocked by the missing F. Known true: A, B, C, D.", "A ∧ B 触发并加入 C；C → D 加入 D。E 从未成立，所以 E → F 无法触发，D ∧ F → G 因缺少 F 而受阻。确定为真：A、B、C、D。"),
    whyNot: B("6 or 7 treats rules as if their heads were facts. Forward chaining only adds a head when every body atom is already known.", "6 或 7 把规则的结论当作事实。前向链接只在规则体的所有原子都已知时才加入结论。"),
    assumption: B("Definite Horn clauses with forward chaining are sound and complete for atoms entailed by the KB.", "对确定子句（Horn 子句）而言，前向链接对知识库蕴含的原子既可靠又完备。"),
    misconception: B("G is false. Forward chaining only shows G is not entailed; the KB does not say G is false.", "G 为假。前向链接只表明 G 不被蕴含；知识库并没有说 G 为假。"),
  },

  /* ---------------- Decision ---------------- */
  {
    id: "decision-6",
    module: "decision",
    kind: "numeric",
    tags: ["calculation"],
    prompt: B("Invest pays 100 if the market goes up (P = 0.4) and −50 if it goes down (P = 0.6). Safe pays 20 in both states. For a risk-neutral decision maker, what is the expected value of perfect information?", "投资在市场上涨（P = 0.4）时得 100，下跌（P = 0.6）时得 −50。保守方案两种情况都得 20。对风险中性的决策者，完全信息的期望价值是多少？"),
    answer: 32,
    why: B("Without information: EV(Invest) = 0.4·100 + 0.6·(−50) = 10, EV(Safe) = 20, so choose Safe (20). With perfect information: invest when up, Safe when down: 0.4·100 + 0.6·20 = 52. EVPI = 52 − 20 = 32.", "无信息：EV(投资) = 0.4·100 + 0.6·(−50) = 10，EV(保守) = 20，选保守（20）。有完全信息：上涨时投资，下跌时保守：0.4·100 + 0.6·20 = 52。EVPI = 52 − 20 = 32。"),
    whyNot: B("42 subtracts EV(Invest) instead of the best action without information. 52 is the value with information, before subtracting.", "42 减去的是 EV(投资)，而不是无信息时最优行动的值。52 是有信息时的值，还没有相减。"),
    assumption: B("EVPI compares the best decision made after learning the state with the best decision made now.", "EVPI 比较“得知状态后的最优决策”和“现在的最优决策”。"),
    misconception: B("Information is worth the full upside of the risky option.", "信息的价值等于风险选项的全部上行收益。"),
  },

  /* ---------------- Planning ---------------- */
  {
    id: "planning-6",
    module: "planning",
    kind: "mcq",
    tags: ["tracing"],
    prompt: B(
      "State: On(A,B), On(B,Table), Clear(A). Action Move(A, B, Table) has pre {On(A,B), Clear(A)}, add {On(A,Table), Clear(B)}, delete {On(A,B)}. What is the state after applying it?",
      "状态：On(A,B)、On(B,Table)、Clear(A)。动作 Move(A, B, Table) 的前提 {On(A,B), Clear(A)}，添加 {On(A,Table), Clear(B)}，删除 {On(A,B)}。执行后状态是什么？",
    ),
    options: [
      B("On(A,Table), On(B,Table), Clear(A), Clear(B)", "On(A,Table), On(B,Table), Clear(A), Clear(B)"),
      B("On(A,Table), Clear(B)", "On(A,Table), Clear(B)"),
      B("On(A,Table), On(B,Table), Clear(B)", "On(A,Table), On(B,Table), Clear(B)"),
      B("On(A,B), On(A,Table), On(B,Table), Clear(A), Clear(B)", "On(A,B), On(A,Table), On(B,Table), Clear(A), Clear(B)"),
    ],
    answer: 0,
    why: B("STRIPS: new state = (state − delete) ∪ add. Removing On(A,B) and adding On(A,Table) and Clear(B) leaves On(B,Table) and Clear(A) untouched.", "STRIPS：新状态 = (状态 − 删除) ∪ 添加。删去 On(A,B)，加入 On(A,Table) 与 Clear(B)，On(B,Table) 与 Clear(A) 保持不变。"),
    whyNot: B("The second option replaces the whole state with the add list. The third deletes Clear(A), which is not in the delete list. The fourth forgets to delete On(A,B).", "第二项用添加表替换了整个状态。第三项删去了不在删除表中的 Clear(A)。第四项忘了删除 On(A,B)。"),
    assumption: B("The STRIPS assumption: anything not mentioned in the action's effects stays as it was.", "STRIPS 假设：动作效果中未提及的事实保持不变。"),
    misconception: B("Preconditions are consumed when an action runs. Only the delete list removes facts.", "动作执行时会消耗前提条件。只有删除表会移除事实。"),
  },
];
