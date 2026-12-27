/**
 * Q-learning with a linear function approximator: q̂(s, a) = w · φ(s, a).
 *
 * Semi-gradient update after a step s, a → r, s':
 *   δ = r + γ max_a' q̂(s', a') − q̂(s, a)      (δ = r − q̂(s, a) when s' is terminal)
 *   w ← w + (α / ‖φ(s, a)‖²) δ φ(s, a)
 * Dividing the step size by the squared length of the feature vector makes one update move q̂(s, a) by exactly α δ,
 * the same as the tabular rule. It is "semi" gradient because the target r + γ max q̂(s', ·) also depends on w but is
 * treated as a constant.
 *
 * Feature sets (each is repeated for each of the four actions, so the actions have separate weights):
 *   table        one indicator per cell: the update is exactly tabular Q-learning
 *   rows+cols    one indicator for the row and one for the column: q̂ = u_a[row] + v_a[col]
 *   coordinates  1, row/(rows − 1), col/(cols − 1): q̂ is a plane over the grid for each action
 */
import { mulberry32, type RNG } from "@/lib/random/rng";
import { ACTIONS, parseGrid, type Action, type GridMDP } from "./mdp";
import { sampleTransition } from "./rl";

export type FeatureKey = "table" | "rowcol" | "coords";
export const FEATURE_KEYS: FeatureKey[] = ["table", "rowcol", "coords"];

export interface ApproxGrid {
  key: "open" | "wall";
  layout: string[];
  start: [number, number];
}

export const APPROX_GRIDS: ApproxGrid[] = [
  { key: "open", layout: [".......", ".......", ".......", ".......", "......G"], start: [0, 0] },
  { key: "wall", layout: ["...#..G", "...#...", "...#...", "...#...", "......."], start: [0, 0] },
];

export const approxGrid = (key: ApproxGrid["key"]) => APPROX_GRIDS.find((g) => g.key === key)!;
export const approxMdp = (g: ApproxGrid): GridMDP => parseGrid(g.layout, { G: 0 }, { gamma: 1, pIntended: 1, stepReward: -1 });

/** Sparse features: indices of the nonzero entries and their values, for the per-action block. */
export interface Sparse {
  idx: number[];
  val: number[];
}

/** Number of weights per action. */
export function blockSize(m: GridMDP, f: FeatureKey): number {
  return f === "table" ? m.rows * m.cols : f === "rowcol" ? m.rows + m.cols : 3;
}

export function features(m: GridMDP, f: FeatureKey, r: number, c: number): Sparse {
  if (f === "table") return { idx: [r * m.cols + c], val: [1] };
  if (f === "rowcol") return { idx: [r, m.rows + c], val: [1, 1] };
  return { idx: [0, 1, 2], val: [1, r / (m.rows - 1), c / (m.cols - 1)] };
}

export type Weights = Record<Action, number[]>;

export const zeroWeights = (m: GridMDP, f: FeatureKey): Weights => Object.fromEntries(ACTIONS.map((a) => [a, new Array(blockSize(m, f)).fill(0)])) as Weights;

export function qHat(w: Weights, phi: Sparse, a: Action): number {
  let s = 0;
  for (let i = 0; i < phi.idx.length; i++) s += w[a][phi.idx[i]] * phi.val[i];
  return s;
}

/** Greedy action, ties broken by the order N, E, S, W. */
export function greedyAction(w: Weights, phi: Sparse): Action {
  let best: Action = ACTIONS[0];
  let bestQ = qHat(w, phi, best);
  for (let i = 1; i < 4; i++) {
    const q = qHat(w, phi, ACTIONS[i]);
    if (q > bestQ + 1e-12) {
      best = ACTIONS[i];
      bestQ = q;
    }
  }
  return best;
}

/** max over actions of q̂(s, ·). */
export function maxQHat(w: Weights, phi: Sparse): number {
  let m = -Infinity;
  for (const a of ACTIONS) m = Math.max(m, qHat(w, phi, a));
  return m;
}

export interface SemiGradientStep {
  qBefore: number;
  target: number;
  delta: number;
  qAfter: number;
}

/** One semi-gradient Q-learning update, in place. */
export function semiGradientUpdate(w: Weights, phi: Sparse, a: Action, reward: number, phiNext: Sparse | null, alpha: number, gamma: number): SemiGradientStep {
  const qBefore = qHat(w, phi, a);
  const target = phiNext ? reward + gamma * maxQHat(w, phiNext) : reward;
  const delta = target - qBefore;
  const norm = phi.val.reduce((s, v) => s + v * v, 0);
  for (let i = 0; i < phi.idx.length; i++) w[a][phi.idx[i]] += ((alpha * delta) / norm) * phi.val[i];
  return { qBefore, target, delta, qAfter: qHat(w, phi, a) };
}

export const APPROX_ALPHA = 0.5;
export const APPROX_EPSILON = 0.1;
export const APPROX_STEP_CAP = 200;
export const GREEDY_CAP = 50;

export interface GreedyRun {
  reached: boolean;
  steps: number;
  path: [number, number][];
}

/** Follow the greedy policy from the start without exploring, for at most GREEDY_CAP steps. */
export function greedyRun(m: GridMDP, f: FeatureKey, w: Weights, start: [number, number]): GreedyRun {
  let [r, c] = start;
  const path: [number, number][] = [[r, c]];
  for (let k = 1; k <= GREEDY_CAP; k++) {
    const a = greedyAction(w, features(m, f, r, c));
    const o = sampleTransition(m, r, c, a, () => 0);
    [r, c] = [o.r, o.c];
    path.push([r, c]);
    if (m.cells[r][c].terminal) return { reached: true, steps: k, path };
  }
  return { reached: false, steps: GREEDY_CAP, path };
}

/** Return of a greedy run: −steps, or −GREEDY_CAP when it never arrives. */
export const greedyReturn = (g: GreedyRun) => -g.steps;

export interface ApproxResult {
  w: Weights;
  /** greedy return from the start after each episode */
  curve: number[];
  /** exploring steps taken in each episode */
  steps: number[];
}

/** ε-greedy semi-gradient Q-learning for a number of episodes (seed 14000 + s). */
export function approxQLearning(g: ApproxGrid, f: FeatureKey, episodes: number, s: number, alpha = APPROX_ALPHA, epsilon = APPROX_EPSILON): ApproxResult {
  const m = approxMdp(g);
  const rng: RNG = mulberry32(14000 + s);
  const w = zeroWeights(m, f);
  const curve: number[] = [];
  const steps: number[] = [];
  for (let ep = 0; ep < episodes; ep++) {
    let [r, c] = g.start;
    let k = 0;
    while (k < APPROX_STEP_CAP) {
      const phi = features(m, f, r, c);
      const a = rng() < epsilon ? ACTIONS[Math.floor(rng() * 4)] : greedyAction(w, phi);
      const o = sampleTransition(m, r, c, a, rng);
      const done = m.cells[o.r][o.c].terminal;
      semiGradientUpdate(w, phi, a, o.reward, done ? null : features(m, f, o.r, o.c), alpha, m.gamma);
      [r, c] = [o.r, o.c];
      k++;
      if (done) break;
    }
    steps.push(k);
    curve.push(greedyReturn(greedyRun(m, f, w, g.start)));
  }
  return { w, curve, steps };
}

/** Shortest number of steps from the start to the goal (breadth-first search). */
export function shortestSteps(g: ApproxGrid): number {
  const m = approxMdp(g);
  const dist = new Map<string, number>([[g.start.join(","), 0]]);
  const queue: [number, number][] = [g.start];
  while (queue.length) {
    const [r, c] = queue.shift()!;
    if (m.cells[r][c].terminal) return dist.get(`${r},${c}`)!;
    for (const a of ACTIONS) {
      const o = sampleTransition(m, r, c, a, () => 0);
      const k = `${o.r},${o.c}`;
      if (!dist.has(k)) {
        dist.set(k, dist.get(`${r},${c}`)! + 1);
        queue.push([o.r, o.c]);
      }
    }
  }
  return Infinity;
}

export const APPROX_EPISODES = [10, 25, 50, 100, 200, 500] as const;
export const APPROX_SEEDS = 10;

export interface ApproxRow {
  grid: ApproxGrid["key"];
  features: FeatureKey;
  weights: number;
  /** mean greedy return after each entry of APPROX_EPISODES episodes */
  meanReturn: number[];
  /** seeds whose greedy policy reaches the goal by the shortest route at each entry */
  optimal: number[];
  /** exploring episodes, of the last entry's, that reached the goal within the step cap, averaged over seeds */
  arrivals: number;
  /** times the greedy return changed from one episode to the next over the last 100 episodes, averaged over seeds */
  flips: number;
}

/** Rows of the table and, for the chart, the number of seeds on a shortest route after each episode, from one set of runs. */
export function approxStudy(seeds = APPROX_SEEDS): { rows: ApproxRow[]; curves: Record<ApproxGrid["key"], Record<FeatureKey, number[]>> } {
  const max = Math.max(...APPROX_EPISODES);
  const rows: ApproxRow[] = [];
  const curves = {} as Record<ApproxGrid["key"], Record<FeatureKey, number[]>>;
  for (const g of APPROX_GRIDS) {
    const best = -shortestSteps(g);
    const m = approxMdp(g);
    curves[g.key] = {} as Record<FeatureKey, number[]>;
    for (const f of FEATURE_KEYS) {
      const results = Array.from({ length: seeds }, (_, s) => approxQLearning(g, f, max, s + 1));
      const runs = results.map((r) => r.curve);
      rows.push({
        grid: g.key,
        features: f,
        weights: 4 * blockSize(m, f),
        meanReturn: APPROX_EPISODES.map((e) => runs.reduce((sum, c) => sum + c[e - 1], 0) / seeds),
        optimal: APPROX_EPISODES.map((e) => runs.filter((c) => c[e - 1] === best).length),
        arrivals: results.reduce((sum, r) => sum + r.steps.filter((k) => k < APPROX_STEP_CAP).length, 0) / seeds,
        flips: runs.reduce((sum, c) => sum + c.slice(max - 100).filter((x, i, a) => i > 0 && x !== a[i - 1]).length, 0) / seeds,
      });
      curves[g.key][f] = Array.from({ length: max }, (_, i) => runs.filter((c) => c[i] === best).length);
    }
  }
  return { rows, curves };
}

export const approxTable = () => approxStudy().rows;
