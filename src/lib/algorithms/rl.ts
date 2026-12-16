/**
 * Reinforcement learning: multi-armed bandits (greedy, ε-greedy, UCB1) and tabular Q-learning.
 */
import { gaussian, mulberry32, type RNG } from "@/lib/random/rng";
import { ACTIONS, transitions, type Action, type GridMDP } from "./mdp";

/* ---------------- Bandits ---------------- */

export type BanditStrategy = "greedy" | "epsilon" | "ucb";

export interface BanditConfig {
  means: number[];
  sd: number;
  steps: number;
  strategy: BanditStrategy;
  epsilon: number;
  c: number;
  initialQ: number;
  seed: number;
}

export interface BanditStep {
  t: number;
  action: number;
  reward: number;
  Q: number[];
  N: number[];
  cumulativeReward: number;
  cumulativeRegret: number;
  explored: boolean;
}

export function selectArm(strategy: BanditStrategy, Q: number[], N: number[], t: number, epsilon: number, c: number, rng: RNG): { a: number; explored: boolean } {
  const argmax = (xs: number[]) => {
    let b = 0;
    for (let i = 1; i < xs.length; i++) if (xs[i] > xs[b]) b = i;
    return b;
  };
  if (strategy === "ucb") {
    const untried = N.findIndex((n) => n === 0);
    if (untried >= 0) return { a: untried, explored: true };
    const scores = Q.map((q, i) => q + c * Math.sqrt(Math.log(t) / N[i]));
    const a = argmax(scores);
    return { a, explored: a !== argmax(Q) };
  }
  if (strategy === "epsilon" && rng() < epsilon) return { a: Math.floor(rng() * Q.length), explored: true };
  return { a: argmax(Q), explored: false };
}

export function runBandit(cfg: BanditConfig): BanditStep[] {
  const rng = mulberry32(cfg.seed);
  const k = cfg.means.length;
  const Q = Array(k).fill(cfg.initialQ);
  const N = Array(k).fill(0);
  const best = Math.max(...cfg.means);
  let cr = 0,
    reg = 0;
  const out: BanditStep[] = [];
  for (let t = 1; t <= cfg.steps; t++) {
    const { a, explored } = selectArm(cfg.strategy, Q, N, t, cfg.epsilon, cfg.c, rng);
    const r = gaussian(rng, cfg.means[a], cfg.sd);
    N[a]++;
    Q[a] += (r - Q[a]) / N[a]; // incremental sample average
    cr += r;
    reg += best - cfg.means[a]; // expected (pseudo-)regret
    out.push({ t, action: a, reward: r, Q: Q.slice(), N: N.slice(), cumulativeReward: cr, cumulativeRegret: reg, explored });
  }
  return out;
}

/* ---------------- Q-learning ---------------- */

export interface QLearningConfig {
  alpha: number;
  gamma: number;
  epsilon: number;
  episodes: number;
  maxStepsPerEpisode: number;
  start: [number, number];
  seed: number;
}

export type QTable = Record<string, Record<Action, number>>;

export interface QTransition {
  s: [number, number];
  a: Action;
  r: number;
  s2: [number, number];
  terminal: boolean;
  target: number;
  oldQ: number;
  newQ: number;
}

export interface Episode {
  index: number;
  totalReward: number;
  steps: number;
  trajectory: [number, number][];
  reachedTerminal: boolean;
}

const key = (r: number, c: number) => `${r},${c}`;

export function emptyQ(m: GridMDP): QTable {
  const Q: QTable = {};
  for (let r = 0; r < m.rows; r++) for (let c = 0; c < m.cols; c++) if (!m.cells[r][c].wall) Q[key(r, c)] = { N: 0, E: 0, S: 0, W: 0 };
  return Q;
}

export function sampleTransition(m: GridMDP, r: number, c: number, a: Action, rng: RNG): { r: number; c: number; reward: number } {
  const outs = transitions(m, r, c, a);
  let u = rng();
  for (const o of outs) {
    if (u < o.p) return { r: o.r, c: o.c, reward: o.reward };
    u -= o.p;
  }
  const o = outs[outs.length - 1];
  return { r: o.r, c: o.c, reward: o.reward };
}

export function maxQ(q: Record<Action, number>): number {
  return Math.max(...ACTIONS.map((a) => q[a]));
}
export function argmaxQ(q: Record<Action, number>, rng?: RNG): Action {
  const m = maxQ(q);
  const best = ACTIONS.filter((a) => Math.abs(q[a] - m) < 1e-12);
  return rng ? best[Math.floor(rng() * best.length)] : best[0];
}

/**
 * One Q-learning update.
 *   non-terminal s':  Q(s,a) ← Q(s,a) + α [ r + γ max_a' Q(s',a') − Q(s,a) ]
 *   terminal s':      Q(s,a) ← Q(s,a) + α [ r − Q(s,a) ]   (no future value after the episode ends)
 */
export function qUpdate(Q: QTable, s: [number, number], a: Action, r: number, s2: [number, number], terminal: boolean, alpha: number, gamma: number): QTransition {
  const oldQ = Q[key(...s)][a];
  const target = terminal ? r : r + gamma * maxQ(Q[key(...s2)]);
  const newQ = oldQ + alpha * (target - oldQ);
  Q[key(...s)][a] = newQ;
  return { s, a, r, s2, terminal, target, oldQ, newQ };
}

export interface QLearningResult {
  Q: QTable;
  episodes: Episode[];
  /** snapshot of Q after selected episodes for replay */
  snapshots: { episode: number; Q: QTable }[];
  lastTransitions: QTransition[];
}

export function qLearning(m: GridMDP, cfg: QLearningConfig): QLearningResult {
  const rng = mulberry32(cfg.seed);
  const Q = emptyQ(m);
  const episodes: Episode[] = [];
  const snapshots: { episode: number; Q: QTable }[] = [];
  let lastTransitions: QTransition[] = [];
  const snapEvery = Math.max(1, Math.floor(cfg.episodes / 50));
  for (let ep = 0; ep < cfg.episodes; ep++) {
    let [r, c] = cfg.start;
    let total = 0,
      steps = 0,
      done = false;
    const traj: [number, number][] = [[r, c]];
    const trans: QTransition[] = [];
    while (!done && steps < cfg.maxStepsPerEpisode) {
      const a = rng() < cfg.epsilon ? ACTIONS[Math.floor(rng() * 4)] : argmaxQ(Q[key(r, c)], rng);
      const nx = sampleTransition(m, r, c, a, rng);
      done = m.cells[nx.r][nx.c].terminal;
      trans.push(qUpdate(Q, [r, c], a, nx.reward, [nx.r, nx.c], done, cfg.alpha, cfg.gamma));
      total += nx.reward * Math.pow(cfg.gamma, steps);
      r = nx.r;
      c = nx.c;
      steps++;
      traj.push([r, c]);
    }
    episodes.push({ index: ep, totalReward: total, steps, trajectory: traj, reachedTerminal: done });
    lastTransitions = trans;
    if (ep % snapEvery === 0 || ep === cfg.episodes - 1) snapshots.push({ episode: ep, Q: JSON.parse(JSON.stringify(Q)) });
  }
  return { Q, episodes, snapshots, lastTransitions };
}
