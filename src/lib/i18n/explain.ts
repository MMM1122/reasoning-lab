/**
 * Chinese rendering of the English explanation strings that algorithms emit.
 * Algorithms stay language-independent (they emit canonical English); the UI translates on display.
 * Each rule matches one sentence template anywhere in the text, so composite explanations translate piecewise.
 * Identifiers (node names, variables, values, directions) are passed through unchanged.
 */
type Rule = [RegExp, string | ((...m: string[]) => string)];

const DIR_ZH: Record<string, string> = { N: "北 (N)", E: "东 (E)", S: "南 (S)", W: "西 (W)" };
const d = (x: string) => DIR_ZH[x] ?? x;

const RULES: Rule[] = [
  // ---------- search ----------
  [/Depth limit (\d+): initialize frontier with the start node (\S+?)\.(?=\s|$)/g, "深度限制 (depth limit) $1：以起点 $2 初始化前沿 (frontier)。"],
  [/Depth limit (\d+) cut paths off without reaching the goal\. Restart from (\S+) with depth limit (\d+)\./g, "深度限制 $1 截断了一些路径而没有到达目标。从 $2 以深度限制 $3 重新开始。"],
  [/Depth limit (\d+) cut nothing off and the goal was not reached: no deeper path exists\. No solution exists\./g, "深度限制 $1 没有截断任何路径，也没有到达目标：不存在更深的路径。不存在解。"],
  [/(\S+) is at the depth limit (\d+): do not expand it\./g, "$1 位于深度限制 $2：不扩展它。"],
  [/, depth (\d+) of limit (\d+)/g, "，深度 $1（限制为 $2）"],
  [/Initialize the forward frontier with (\S+) and the backward frontier with (\S+?)\.(?=\s|$)/g, "以 $1 初始化正向前沿 (forward frontier)，以 $2 初始化反向前沿 (backward frontier)。"],
  [/Expand the (forward|backward) layer at depth (\d+) \((\d+) nodes?\): it is the smaller frontier\./g, (_m, s, d, k) => `扩展深度 ${d} 的${s === "forward" ? "正向" : "反向"}层（${k} 个节点）：它是较小的前沿。`],
  [/Expand (\S+) \((forward|backward)\): add (.+?)\.(?=\s|$)/g, (_m, n, s, a) => `扩展 ${n}（${s === "forward" ? "正向" : "反向"}）：加入 ${a}。`],
  [/Expand (\S+) \((forward|backward)\): no new nodes to add\./g, (_m, n, s) => `扩展 ${n}（${s === "forward" ? "正向" : "反向"}）：没有新节点可加入。`],
  [/ ?(\S+(?:, \S+)*) was reached from the other side: a join\./g, "$1 已被另一侧到达：一个汇合点 (join)。"],
  [/The (forward|backward) layer at depth (\d+) is complete\. Join at (\S+): return path (.+?) with (\d+) edges and cost (\S+?)\.(?=\s|$)/g, (_m, s, d, j, p, e, c) => `深度 ${d} 的${s === "forward" ? "正向" : "反向"}层已完成。在 ${j} 汇合：返回路径 ${p}，共 ${e} 条边，代价为 ${c}。`],
  [/The (forward|backward) frontier is empty: the two searches cannot meet\. No solution exists\./g, (_m, s) => `${s === "forward" ? "正向" : "反向"}前沿为空：两个搜索无法相遇。不存在解。`],
  [/f bound (\S+) = h\((\S+?)\): initialize frontier with the start node (\S+?)\.(?=\s|$)/g, "f 界限 (bound) $1 = h($2)：以起点 $3 初始化前沿 (frontier)。"],
  [/No path went over the f bound (\S+) and the goal was not reached\. No solution exists\./g, "没有路径超过 f 界限 $1，也没有到达目标。不存在解。"],
  [/The smallest f over the bound (\S+) was (\S+?)\. Restart from (\S+) with f bound (\S+?)\.(?=\s|$)/g, "超过界限 $1 的最小 f 为 $2。从 $3 以 f 界限 $4 重新开始。"],
  [/, f = g \+ h = (\S+) \+ (\S+) = (\S+), bound (\S+?)(?=\.(?:\s|$))/g, "，f = g + h = $1 + $2 = $3，界限 $4"],
  [/(\S+) has f = (\S+) > bound (\S+): do not expand it \(smallest f over the bound so far: (\S+?)\)\./g, "$1 的 f = $2 > 界限 $3：不扩展它（目前超过界限的最小 f：$4）。"],
  [/Initialize frontier with the start node (\S+?)\.(?=\s|$)/g, "以起点 $1 初始化前沿 (frontier)。"],
  [/Frontier is empty: every reachable path has been considered\. No solution exists\./g, "前沿为空：所有可达路径都已考虑过。不存在解。"],
  [/Expansion budget of (\d+) reached\. The search was stopped \(it may never terminate\)\./g, "已达到 $1 次扩展的预算。搜索被停止（它可能永远不会终止）。"],
  [/oldest entry \(FIFO queue\)/g, "最早加入的条目（FIFO 队列）"],
  [/newest entry \(LIFO stack\)/g, "最新加入的条目（LIFO 栈）"],
  [/lowest ([ghf])(?= =)/g, "最小的 $1"],
  [/Pop path ending at (\S+?): (.+?)\.(?=\s|$)/g, "弹出以 $1 结尾的路径：$2。"],
  [/(\S+) is the goal\. Return path (.+?) with cost (\S+?)\.(?=\s|$)/g, "$1 是目标。返回路径 $2，代价为 $3。"],
  [/(\S+) was already expanded with cost (\S+) ≤ (\S+?)\. Prune this path\./g, "$1 已以代价 $2 ≤ $3 被扩展过。剪除这条路径。"],
  [/(\S+) was expanded before with cost (\S+), but this path costs only (\S+?)\. Reopen it\./g, "$1 之前以代价 $2 被扩展过，但这条路径的代价只有 $3。重新打开它 (reopen)。"],
  [/Expand (\S+?): no new paths to add\./g, "扩展 $1：没有新的路径可加入。"],
  [/Expand (\S+?): add (.+)\.$/g, "扩展 $1：加入 $2。"],

  // ---------- CSP / AC-3 ----------
  [/Queue initialised with (\d+) arcs\./g, "队列初始化为 $1 条弧 (arcs)。"],
  [/Arc (\S+) → (\S+): every value of \S+ has a supporting value in D\(\S+?\)\. Nothing removed\./g, "弧 $1 → $2：$1 的每个值在 D($2) 中都有支持值。没有删除任何值。"],
  [/Arc (\S+) → (\S+): removed \{(.*?)\}\. D\(\S+?\) is now empty, so the CSP has no solution\./g, "弧 $1 → $2：删除 {$3}。D($1) 现在为空，因此该 CSP 无解。"],
  [/Arc (\S+) → (\S+): removed \{(.*?)\} from D\(\S+?\) because no value of \S+ supports them\./g, "弧 $1 → $2：从 D($1) 中删除 {$3}，因为 $2 中没有值支持它们。"],
  [/ ?Re-check arcs (.+?)\.(?=\s|$)/g, "重新检查弧 $1。"],
  [/Queue empty: the network is arc consistent\./g, "队列为空：网络已弧一致 (arc consistent)。"],
  [/AC-3 preprocessing emptied a domain: no solution\./g, "AC-3 预处理清空了一个值域：无解。"],
  [/AC-3 preprocessing made every arc consistent before search\./g, "AC-3 预处理在搜索前使每条弧都一致。"],
  [/Failure: the CSP is unsatisfiable\./g, "失败：该 CSP 不可满足。"],
  [/Start with an empty assignment\./g, "从空赋值开始。"],
  [/Select (\S+?) \(MRV: (\d+) legal values? left\)\./g, "选择 $1（MRV：剩余 $2 个合法值）。"],
  [/Select (\S+?)\.(?=\s|$)/g, "选择 $1。"],
  [/(\S+) = (\S+) violates a constraint with (\S+) = (\S+?)\.(?=\s|$)/g, "$1 = $2 与 $3 = $4 违反约束。"],
  [/Forward checking: (\S+) = (\S+) leaves D\((\S+?)\) empty\. Undo immediately without searching deeper\./g, "前向检查 (forward checking)：$1 = $2 使 D($3) 为空。立即撤销，不再深入搜索。"],
  [/Forward checking removes (.+?)\.(?=\s|$)/g, (_m, list: string) => `前向检查删除：${list.replace(/(\S+) from D\((\S+?)\)/g, "从 D($2) 删除 $1")}。`],
  [/Backtrack: undo (\S+) = (\S+?)\.(?=\s|$)/g, "回溯：撤销 $1 = $2。"],
  [/Assign (\S+) = (\S+?)\.(?=\s|$)/g, "赋值 $1 = $2。"],
  [/Solution found after (\d+) assignments and (\d+) backtracks\./g, "经过 $1 次赋值和 $2 次回溯找到解。"],
  [/Search budget exhausted\./g, "搜索预算耗尽。"],
  [/Every branch failed: the CSP has no solution\./g, "所有分支都失败了：该 CSP 无解。"],

  [/Start from a random complete assignment with (\d+) violated constraints\./g, "从随机的完整赋值开始，有 $1 个约束被违反。"],
  [/No constraint is violated after (\d+) steps: solution found\./g, "经过 $1 步后没有约束被违反：找到解。"],
  [/Random walk: set (\S+) = (\S+) \(was (\S+?)\) to escape a plateau\./g, "随机游走 (random walk)：设 $1 = $2（原为 $3）以逃离平台区。"],
  [/(\S+) is in conflict\. Value conflicts: (.+?)\. Set (\S+) = (\S+) \(was (\S+?)\)\./g, "$1 处于冲突中。各取值的冲突数：$2。设 $3 = $4（原为 $5）。"],
  [/Step budget of (\d+) exhausted with (\d+) violated constraints\. Local search cannot tell whether a solution exists\./g, "$1 步预算耗尽，仍有 $2 个约束被违反。局部搜索无法判断是否存在解。"],

  // ---------- agents ----------
  [/(\d+) cells visible; goal seen at \((\d+),(\d+)\)/g, "可见 $1 个格子；看到目标位于 ($2,$3)"],
  [/(\d+) cells visible; goal not visible/g, "可见 $1 个格子；目标不可见"],
  [/none \(acts on the current percept only\)/g, "无（只依据当前感知行动）"],
  [/remembers (\d+) cells; visit counts; goal believed at \((\d+),(\d+)\)/g, "记住 $1 个格子与访问次数；认为目标位于 ($2,$3)"],
  [/remembers (\d+) cells; visit counts; goal unknown/g, "记住 $1 个格子与访问次数；目标未知"],
  [/map of (\d+) cells; goal at \((\d+),(\d+)\); plan length (\S+)/g, "地图含 $1 个格子；目标位于 ($2,$3)；计划长度 $4"],
  [/map of (\d+) cells; goal unknown → explore nearest unknown cell; plan length (\S+)/g, "地图含 $1 个格子；目标未知 → 探索最近的未知格子；计划长度 $2"],
  [/Goal reached\./g, "已到达目标。"],
  [/No available actions\./g, "没有可用动作。"],
  [/Step budget exhausted\./g, "步数预算耗尽。"],
  [/Episode ends at the goal\./g, "回合在目标处结束。"],
  [/Episode ends without reaching the goal\./g, "回合结束，未到达目标。"],
  [/IF goal visible AND (\w) reduces distance THEN move \w/g, (_m, x: string) => `如果 目标可见 且 ${d(x)} 能缩短距离 则 向${d(x)}移动`],
  [/IF goal visible but blocked THEN take first open direction \((\w)\)/g, (_m, x: string) => `如果 目标可见但被阻挡 则 走第一个可通行方向（${d(x)}）`],
  [/IF goal not visible THEN take first open direction in fixed order \[(.+?)\] → (\w)/g, (_m, o: string, x: string) => `如果 目标不可见 则 按固定顺序 [${o}] 走第一个可通行方向 → ${d(x)}`],
  [/IF goal location remembered THEN move closer, preferring less-visited cells → (\w)/g, (_m, x: string) => `如果 记得目标位置 则 靠近目标，优先访问次数少的格子 → ${d(x)}`],
  [/IF goal unknown THEN move to least-visited neighbouring cell → (\w)/g, (_m, x: string) => `如果 目标未知 则 移动到访问次数最少的相邻格子 → ${d(x)}`],
  [/Plan shortest path \(each step costs 1, hazards ignored\) to (goal|frontier); take first step (\w)/g, (_m, g: string, x: string) => `规划到${g === "goal" ? "目标" : "前沿"}的最短路径（每步代价 1，忽略危险区）；执行第一步 ${d(x)}`],
  [/Plan path maximizing expected utility: step −1, hazard −(\d+)(?: inflated for slip p=([\d.]+))?; take first step (\w)/g, (_m, h: string, p: string | undefined, x: string) => `规划最大化期望效用的路径：每步 −1，危险区 −${h}${p ? `（按滑动概率 p=${p} 放大）` : ""}；执行第一步 ${d(x)}`],
  [/No plan available; move randomly → (\w)/g, (_m, x: string) => `没有可用计划；随机移动 → ${d(x)}`],
  [/Bumped into an obstacle after slipping (\w); stayed in place\./g, (_m, x: string) => `滑向${d(x)}后撞上障碍；停在原地。`],
  [/Bumped into an obstacle; stayed in place\./g, "撞上障碍；停在原地。"],
  [/Slipped! Moved (\w) instead of (\w)\./g, (_m, a: string, b: string) => `滑动！向${d(a)}移动而不是向${d(b)}。`],
  [/Moved (\w)\./g, (_m, x: string) => `向${d(x)}移动。`],
  [/ ?Entered a hazard \(−(\d+)\)\./g, "进入危险区（−$1）。"],

  // ---------- logic ----------
  [/Line (\d+): body must be atoms joined by ∧/g, "第 $1 行：规则体必须是用 ∧ 连接的原子"],
  [/Line (\d+): not a fact or definite clause/g, "第 $1 行：既不是事实也不是确定子句 (definite clause)"],

  [/Unexpected character '(.)' at position (\d+)/g, "位置 $2 处出现意外字符 '$1'"],
  [/Unexpected end of expression/g, "表达式意外结束"],
  [/Missing closing parenthesis/g, "缺少右括号"],
  [/Expected a proposition or '\('/g, "此处应为命题或 '('"],
  [/Unexpected token after end of expression/g, "表达式结束后出现多余的符号"],

  // ---------- meta-reasoning controller ----------
  [/Already switched; keep the current strategy\./g, "已经切换过；保持当前策略。"],
  [/Signal still improving\./g, "信号仍在改进。"],
  [/Too little budget left to afford a switch\./g, "剩余预算不足以支付切换。"],
  [/Stagnation and repeated dead ends; global information available → switch heuristic\./g, "停滞且反复遇到死路；全局信息可用 → 切换启发式。"],
  [/Strong stagnation early in the budget and no global information → restart with systematic search\./g, "预算早期严重停滞且无全局信息 → 用系统搜索重启。"],
  [/Stagnation with dead ends → widen the search region from the current frontier\./g, "停滞并遇到死路 → 从当前前沿扩大搜索区域。"],
  [/Mild stagnation → split effort between local signal and the alternative\./g, "轻度停滞 → 在局部信号与替代方案之间分配精力。"],
  [/Interleaving is not improving → commit to the alternative\./g, "交替策略没有改进 → 转而专注替代方案。"],
];

export function zhExplain(text: string): string {
  let out = text;
  for (const [re, rep] of RULES) out = out.replace(re, rep as never);
  return out;
}

/** Translate when the active language is Chinese; otherwise return the canonical English. */
export const explainIn = (lang: string, text: string) => (lang === "zh" ? zhExplain(text) : text);
