/**
 * Reward shaping for tabular Q-learning on a small deterministic gridworld with one sparse reward (+1 on reaching the goal).
 * The learner is trained on r + F, where F is an extra shaping reward:
 *   potential-based: F(s, s′) = γΦ(s′) − Φ(s), with Φ(s) = γ^(h(s) − 1) for a distance estimate h, and Φ(goal) = 0;
 *   naive bonus:     F = +b whenever a step reduces the Manhattan distance to the goal (and 0 otherwise).
 * Potential-based shaping telescopes along any path, Σ γ^t F_t = γ^T Φ(s_T) − Φ(s_0), so it shifts every Q-value of a state by
 * the same −Φ(s) and cannot change which policy is optimal. The naive bonus pays for a cycle of away-and-back steps, so
 * circling forever can be worth more than finishing.
 */
import { mulberry32 } from "@/lib/random/rng";

export const SHAPE_LAYOUT = ["S......", ".......", "..####.", "..#G.#.", "..#..#.", "..#..#.", "......."];
export const SHAPE_GAMMA = 0.95;
export const SHAPE_ALPHA = 0.5;
export const SHAPE_EPSILON = 0.1;
export const SHAPE_EPISODES = 200;
export const SHAPE_MAX_STEPS = 400;
export const NAIVE_BONUS = 0.5;

export type Shaping = "none" | "manhattan" | "true" | "naive";
export const SHAPINGS: Shaping[] = ["none", "manhattan", "true", "naive"];
export type Cell = [number, number];
const MOVES: Cell[] = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
];
export const ARROWS = ["↑", "→", "↓", "←"];

export interface ShapeGrid {
  rows: number;
  cols: number;
  wall: boolean[][];
  start: Cell;
  goal: Cell;
  /** shortest number of steps to the goal (Infinity for walls) */
  dist: number[][];
}

export function shapeGrid(layout: readonly string[] = SHAPE_LAYOUT): ShapeGrid {
  const rows = layout.length,
    cols = layout[0].length;
  let start: Cell = [0, 0],
    goal: Cell = [0, 0];
  const wall = layout.map((line, r) =>
    [...line].map((ch, c) => {
      if (ch === "S") start = [r, c];
      if (ch === "G") goal = [r, c];
      return ch === "#";
    }),
  );
  const dist = layout.map((l) => [...l].map(() => Infinity));
  dist[goal[0]][goal[1]] = 0;
  const queue: Cell[] = [goal];
  while (queue.length) {
    const [r, c] = queue.shift()!;
    for (const [dr, dc] of MOVES) {
      const nr = r + dr,
        nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= rows || nc >= cols || wall[nr][nc] || dist[nr][nc] !== Infinity) continue;
      dist[nr][nc] = dist[r][c] + 1;
      queue.push([nr, nc]);
    }
  }
  return { rows, cols, wall, start, goal, dist };
}

/** Moving into a wall or off the grid leaves the agent where it is. */
export function step(g: ShapeGrid, [r, c]: Cell, a: number): Cell {
  const nr = r + MOVES[a][0],
    nc = c + MOVES[a][1];
  return nr < 0 || nc < 0 || nr >= g.rows || nc >= g.cols || g.wall[nr][nc] ? [r, c] : [nr, nc];
}

export const manhattan = (g: ShapeGrid, [r, c]: Cell) => Math.abs(r - g.goal[0]) + Math.abs(c - g.goal[1]);
export const isGoal = (g: ShapeGrid, [r, c]: Cell) => r === g.goal[0] && c === g.goal[1];

/**
 * Φ(s) = γ^(h(s) − 1), the value of reaching the goal in h(s) steps, where h is a distance estimate: the Manhattan distance
 * (which ignores walls, so it is optimistic) or the true shortest distance (which makes Φ equal the optimal value V*).
 */
export function potential(g: ShapeGrid, kind: Shaping, s: Cell, gamma = SHAPE_GAMMA): number {
  if (isGoal(g, s)) return 0;
  if (kind === "manhattan") return powInt(gamma, manhattan(g, s) - 1);
  if (kind === "true") return powInt(gamma, g.dist[s[0]][s[1]] - 1);
  return 0;
}

/** γ^k by repeated multiplication, so the bits (and the ties between Q-values) are the same in every JavaScript engine. */
function powInt(x: number, k: number): number {
  let y = 1;
  for (let i = 0; i < k; i++) y *= x;
  return y;
}

/** The shaping reward F for the step s → s2. */
export function shapingReward(g: ShapeGrid, kind: Shaping, s: Cell, s2: Cell, gamma = SHAPE_GAMMA): number {
  if (kind === "naive") return manhattan(g, s2) < manhattan(g, s) ? NAIVE_BONUS : 0;
  if (kind === "none") return 0;
  return gamma * potential(g, kind, s2, gamma) - potential(g, kind, s, gamma);
}

export type Q = number[][][];

export function greedy(q: number[]): number {
  let best = 0;
  for (let a = 1; a < 4; a++) if (q[a] > q[best]) best = a;
  return best;
}

/** Follow the greedy policy (ties to the first action) from the start, for at most `max` steps. */
export function greedyPath(g: ShapeGrid, Q: Q, max = 60): Cell[] {
  const path: Cell[] = [g.start];
  let s = g.start;
  for (let k = 0; k < max && !isGoal(g, s); k++) {
    s = step(g, s, greedy(Q[s[0]][s[1]]));
    path.push(s);
  }
  return path;
}

export const pathReachesOptimally = (g: ShapeGrid, path: Cell[]) => isGoal(g, path[path.length - 1]) && path.length - 1 === g.dist[g.start[0]][g.start[1]];

export interface ShapeRun {
  /** steps taken in each episode */
  steps: number[];
  /** greedy path length after each episode (Infinity if it does not reach the goal within 60 steps) */
  greedyLength: number[];
  /** first episode from which the greedy path is optimal through the last episode, or null */
  optimalFrom: number | null;
  Q: Q;
  /** greedy action of every cell after each episode, row by row (only when recorded) */
  policies: number[][];
}

export function runShaping(g: ShapeGrid, kind: Shaping, seed: number, episodes = SHAPE_EPISODES, recordPolicies = false): ShapeRun {
  const rng = mulberry32(seed * 7243 + SHAPINGS.indexOf(kind));
  const Q: Q = g.wall.map((row) => row.map(() => [0, 0, 0, 0]));
  const steps: number[] = [],
    greedyLength: number[] = [];
  const policies: number[][] = [];
  const optimal = g.dist[g.start[0]][g.start[1]];
  for (let ep = 0; ep < episodes; ep++) {
    let s = g.start,
      n = 0;
    while (!isGoal(g, s) && n < SHAPE_MAX_STEPS) {
      const q = Q[s[0]][s[1]];
      let a: number;
      if (rng() < SHAPE_EPSILON) a = Math.floor(rng() * 4);
      else {
        const m = Math.max(...q);
        const ties = [0, 1, 2, 3].filter((k) => q[k] === m);
        a = ties[Math.floor(rng() * ties.length)];
      }
      const s2 = step(g, s, a);
      const done = isGoal(g, s2);
      const r = (done ? 1 : 0) + shapingReward(g, kind, s, s2);
      const target = r + (done ? 0 : SHAPE_GAMMA * Math.max(...Q[s2[0]][s2[1]]));
      q[a] += SHAPE_ALPHA * (target - q[a]);
      s = s2;
      n++;
    }
    steps.push(n);
    const p = greedyPath(g, Q);
    greedyLength.push(isGoal(g, p[p.length - 1]) ? p.length - 1 : Infinity);
    if (recordPolicies) policies.push(Q.flatMap((row) => row.map((q) => greedy(q))));
  }
  let optimalFrom: number | null = null;
  for (let ep = episodes - 1; ep >= 0 && greedyLength[ep] === optimal; ep--) optimalFrom = ep + 1;
  return { steps, greedyLength, optimalFrom, Q, policies };
}

export const SHAPE_SEEDS = 50;

export interface ShapeRow {
  kind: Shaping;
  /** mean steps per episode over the first 20 episodes */
  first20: number;
  /** runs whose greedy policy is optimal after the last episode */
  optimalAtEnd: number;
  /** median of optimalFrom over runs that end optimal (null if none) */
  medianFrom: number | null;
}

export function shapingTable(seeds = SHAPE_SEEDS): ShapeRow[] {
  const g = shapeGrid();
  return SHAPINGS.map((kind) => {
    const runs = Array.from({ length: seeds }, (_, s) => runShaping(g, kind, s + 1));
    const first20 = runs.reduce((a, r) => a + r.steps.slice(0, 20).reduce((x, y) => x + y, 0) / 20, 0) / seeds;
    const froms = runs.map((r) => r.optimalFrom).filter((x): x is number => x !== null).sort((a, b) => a - b);
    const medianFrom = froms.length ? (froms.length % 2 ? froms[(froms.length - 1) / 2] : (froms[froms.length / 2 - 1] + froms[froms.length / 2]) / 2) : null;
    return { kind, first20, optimalAtEnd: froms.length, medianFrom };
  });
}

/** shapingTable() as computed (about 3 s), first20 to one decimal; a unit test recomputes it. */
export const SHAPE_RECORDED: ShapeRow[] = [
  { kind: "none", first20: 191.6, optimalAtEnd: 39, medianFrom: 23 },
  { kind: "manhattan", first20: 64.6, optimalAtEnd: 50, medianFrom: 57 },
  { kind: "true", first20: 18.4, optimalAtEnd: 50, medianFrom: 6 },
  { kind: "naive", first20: 397.3, optimalAtEnd: 0, medianFrom: null },
];
