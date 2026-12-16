import type { Bi } from "@/hooks/useT";
import type { SearchAlgorithm, SearchGraph } from "@/lib/algorithms/search";
import type { Cell, GridHeuristic } from "@/lib/algorithms/search";

export interface GraphPreset {
  id: string;
  title: Bi;
  lesson: Bi;
  graph: SearchGraph;
  start: string;
  goal: string;
  /** explicit heuristic values; when omitted the Euclidean heuristic (distance / 10) is used */
  heuristic?: Record<string, number>;
  compare: [SearchAlgorithm, SearchAlgorithm];
}

const n = (id: string, x: number, y: number) => ({ id, x, y });
const e = (from: string, to: string, cost: number) => ({ from, to, cost });

export const GRAPH_PRESETS: GraphPreset[] = [
  {
    id: "trap",
    title: { en: "Shortest Path Trap", zh: "最短路径陷阱" },
    lesson: {
      en: "BFS minimises the number of edges, not their cost. Compare BFS with UCS: the 2-edge route costs 30, the 4-edge route costs 12.",
      zh: "BFS 最小化边数而非代价。比较 BFS 与 UCS：2 条边的路线代价 30，4 条边的路线代价 12。",
    },
    graph: { nodes: [n("S", 6, 30), n("A", 50, 8), n("B", 25, 50), n("C", 50, 55), n("D", 75, 50), n("G", 94, 30)], edges: [e("S", "A", 15), e("A", "G", 15), e("S", "B", 3), e("B", "C", 3), e("C", "D", 3), e("D", "G", 3)] },
    start: "S",
    goal: "G",
    compare: ["bfs", "ucs"],
  },
  {
    id: "shortcut",
    title: { en: "Expensive Shortcut", zh: "昂贵的捷径" },
    lesson: {
      en: "Greedy best-first jumps to the goal because h(G) = 0, paying 20 for the direct edge. A* weighs the cost already paid and finds the route costing 11.",
      zh: "贪婪搜索因为 h(G) = 0 直接跳向目标，为直连边付出 20。A* 考虑已付代价，找到代价 11 的路线。",
    },
    graph: { nodes: [n("S", 10, 32), n("A", 30, 10), n("B", 55, 8), n("G", 90, 32), n("C", 45, 52)], edges: [e("S", "G", 20), e("S", "A", 3), e("A", "B", 3), e("B", "G", 5), e("S", "C", 6), e("C", "G", 9)] },
    start: "S",
    goal: "G",
    compare: ["greedy", "astar"],
  },
  {
    id: "misleading",
    title: { en: "Misleading Heuristic", zh: "误导性启发式" },
    lesson: {
      en: "The heuristic points toward A and D. Greedy follows it into a long detour (cost 16). A* with the same admissible h still finds cost 8. Now set h(B) = 20: h becomes inadmissible and A* also returns 16.",
      zh: "启发式指向 A 和 D。贪婪搜索沿它走进长弯路（代价 16）。使用同一可采纳 h 的 A* 仍找到代价 8。现在把 h(B) 设为 20：h 不再可采纳，A* 也返回 16。",
    },
    graph: { nodes: [n("S", 8, 30), n("A", 38, 10), n("D", 66, 6), n("B", 38, 50), n("C", 66, 52), n("G", 92, 30)], edges: [e("S", "A", 2), e("A", "D", 2), e("D", "G", 12), e("S", "B", 2), e("B", "C", 3), e("C", "G", 3)] },
    start: "S",
    goal: "G",
    heuristic: { S: 8, A: 1, D: 0.5, B: 6, C: 3, G: 0 },
    compare: ["greedy", "astar"],
  },
  {
    id: "deep",
    title: { en: "Deep Dead End", zh: "深层死胡同" },
    lesson: {
      en: "DFS commits to the first branch and explores the whole chain before backtracking. BFS reaches the shallow goal quickly.",
      zh: "DFS 先投入第一个分支，探索整条链后才回溯。BFS 很快到达浅层目标。",
    },
    graph: {
      nodes: [n("S", 8, 40), n("A1", 22, 14), n("A2", 38, 8), n("A3", 54, 8), n("A4", 70, 10), n("A5", 86, 14), n("A6", 92, 28), n("B", 30, 46), n("G", 52, 50)],
      edges: [e("S", "A1", 1), e("A1", "A2", 1), e("A2", "A3", 1), e("A3", "A4", 1), e("A4", "A5", 1), e("A5", "A6", 1), e("S", "B", 1), e("B", "G", 1)],
    },
    start: "S",
    goal: "G",
    heuristic: { S: 2, A1: 3, A2: 4, A3: 5, A4: 6, A5: 7, A6: 8, B: 1, G: 0 },
    compare: ["dfs", "bfs"],
  },
  {
    id: "multi",
    title: { en: "Multiple Optimal Paths", zh: "多条最优路径" },
    lesson: {
      en: "Three routes all cost 4. Every optimal algorithm returns one of them; which one depends only on tie-breaking (here: insertion order).",
      zh: "三条路线代价都是 4。每个最优算法都返回其中之一；返回哪条只取决于平局处理（此处为插入顺序）。",
    },
    graph: { nodes: [n("S", 8, 30), n("A", 50, 8), n("B", 50, 30), n("C", 50, 52), n("G", 92, 30)], edges: [e("S", "A", 2), e("A", "G", 2), e("S", "B", 3), e("B", "G", 1), e("S", "C", 1), e("C", "G", 3)] },
    start: "S",
    goal: "G",
    heuristic: { S: 4, A: 2, B: 1, C: 3, G: 0 },
    compare: ["ucs", "astar"],
  },
  {
    id: "unreachable",
    title: { en: "Unreachable Goal", zh: "不可达目标" },
    lesson: {
      en: "No path exists. A complete algorithm must exhaust every reachable state and report failure, rather than loop forever. Try tree search to see why pruning matters.",
      zh: "不存在路径。完备的算法必须穷尽所有可达状态并报告失败，而不是无限循环。试试树搜索，看看剪枝为何重要。",
    },
    graph: { nodes: [n("S", 10, 30), n("A", 30, 12), n("B", 30, 48), n("C", 50, 30), n("G", 88, 30), n("H", 72, 50)], edges: [e("S", "A", 1), e("S", "B", 1), e("A", "C", 1), e("B", "C", 1), e("A", "B", 1), e("G", "H", 1)] },
    start: "S",
    goal: "G",
    compare: ["bfs", "dfs"],
  },
  {
    id: "inconsistent",
    title: { en: "Inconsistent Heuristic", zh: "不一致启发式" },
    lesson: {
      en: "h is admissible but not consistent (h(B) = 5 > c(B,A) + h(A) = 2). A* first closes A via the worse path S→A. With reopening enabled it repairs this and returns cost 7; disable reopening to get cost 9.",
      zh: "h 可采纳但不一致（h(B) = 5 > c(B,A) + h(A) = 2）。A* 先经较差路径 S→A 关闭 A。开启重新打开后会修正并返回代价 7；关闭重新打开则得到 9。",
    },
    graph: { nodes: [n("S", 8, 30), n("B", 30, 52), n("A", 50, 22), n("G", 92, 30)], edges: [e("S", "A", 4), e("S", "B", 1), e("B", "A", 1), e("A", "G", 5)] },
    start: "S",
    goal: "G",
    heuristic: { S: 0, A: 1, B: 5, G: 0 },
    compare: ["astar", "ucs"],
  },
];

export interface GridPreset {
  id: string;
  title: Bi;
  lesson: Bi;
  layout: string[]; // # wall, ~ mud, S start, G goal, . empty
  heuristic: GridHeuristic;
}

export const GRID_PRESETS: GridPreset[] = [
  {
    id: "maze",
    title: { en: "Wall maze", zh: "墙壁迷宫" },
    lesson: { en: "Compare how many cells BFS, UCS and A* (Manhattan) expand before reaching the goal.", zh: "比较 BFS、UCS 与 A*（曼哈顿）到达目标前各扩展多少格。" },
    heuristic: "manhattan",
    layout: ["....................", "..........#.........", "..........#.........", "...####...#...####..", "...#......#......#..", ".S.#......#......#G.", "...#......#......#..", "...####......#####..", "..........#.........", "..........#........."],
  },
  {
    id: "mud",
    title: { en: "Mud swamp", zh: "泥沼" },
    lesson: { en: "Mud cells (~) cost 5 to enter. BFS walks straight through the swamp; UCS and A* go around.", zh: "进入泥格 (~) 代价为 5。BFS 直接穿过泥沼；UCS 与 A* 绕道而行。" },
    heuristic: "manhattan",
    layout: ["....................", "....................", "......~~~~~~~~......", "......~~~~~~~~......", ".S....~~~~~~~~....G.", "......~~~~~~~~......", "......~~~~~~~~......", "....................", "....................", "...................."],
  },
  {
    id: "pocket",
    title: { en: "Dead-end pocket", zh: "死胡同口袋" },
    lesson: { en: "A U-shaped wall faces the goal. Greedy best-first rushes into the pocket; A* also enters it but recovers sooner.", zh: "U 形墙朝向目标。贪婪搜索冲进口袋；A* 也会进入，但更快恢复。" },
    heuristic: "manhattan",
    layout: ["....................", "....................", "........######......", ".............#......", ".S...........#....G.", ".............#......", "........######......", "....................", "....................", "...................."],
  },
  {
    id: "open",
    title: { en: "Open field", zh: "空旷场地" },
    lesson: { en: "No obstacles: watch the frontier shapes. BFS grows a diamond, A* a narrow corridor toward the goal.", zh: "没有障碍：观察前沿形状。BFS 扩展为菱形，A* 则形成指向目标的窄通道。" },
    heuristic: "manhattan",
    layout: ["....................", "....................", "....................", "....................", ".S................G.", "....................", "....................", "....................", "....................", "...................."],
  },
];

export function parseGridLayout(layout: string[]): { cells: Cell[][]; start: [number, number]; goal: [number, number] } {
  let start: [number, number] = [0, 0],
    goal: [number, number] = [0, 0];
  const cells = layout.map((row, r) =>
    row.split("").map((ch, c) => {
      if (ch === "S") start = [r, c];
      if (ch === "G") goal = [r, c];
      return ch === "#" ? "wall" : ch === "~" ? "mud" : ("empty" as Cell);
    }),
  );
  return { cells, start, goal };
}
