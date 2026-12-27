/**
 * Reinforcement learning: multi-armed bandits (greedy, ε-greedy, UCB1) and tabular Q-learning.
 */
import { gaussian, mulberry32, type RNG } from "@/lib/random/rng";
import { ACTIONS, parseGrid, transitions, type Action, type GridMDP } from "./mdp";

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
  /** when set, ε falls in a straight line from its value in the first episode to 0 in the last */
  epsilonDecay?: boolean;
}

/** The exploration rate used in episode ep (counted from 0). */
export function epsilonAt(cfg: Pick<QLearningConfig, "epsilon" | "episodes" | "epsilonDecay">, ep: number): number {
  if (!cfg.epsilonDecay || cfg.episodes <= 1) return cfg.epsilon;
  return (cfg.epsilon * (cfg.episodes - 1 - ep)) / (cfg.episodes - 1);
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

/**
 * One SARSA update, for the action a' the agent will actually take next (on-policy).
 *   non-terminal s':  Q(s,a) ← Q(s,a) + α [ r + γ Q(s',a') − Q(s,a) ]
 *   terminal s':      Q(s,a) ← Q(s,a) + α [ r − Q(s,a) ]
 */
export function sarsaUpdate(Q: QTable, s: [number, number], a: Action, r: number, s2: [number, number], a2: Action, terminal: boolean, alpha: number, gamma: number): QTransition {
  const oldQ = Q[key(...s)][a];
  const target = terminal ? r : r + gamma * Q[key(...s2)][a2];
  const newQ = oldQ + alpha * (target - oldQ);
  Q[key(...s)][a] = newQ;
  return { s, a, r, s2, terminal, target, oldQ, newQ };
}

/**
 * Expected SARSA update: the target averages Q(s′,·) over the ε-greedy policy instead of using one sampled next action,
 * r + γ[(1 − ε) max Q(s′,·) + ε · mean Q(s′,·)], or r at a terminal transition.
 */
export function expectedSarsaUpdate(Q: QTable, s: [number, number], a: Action, r: number, s2: [number, number], terminal: boolean, alpha: number, gamma: number, epsilon: number): QTransition {
  const oldQ = Q[key(...s)][a];
  const q2 = Q[key(...s2)];
  const mean = ACTIONS.reduce((t, b) => t + q2[b], 0) / ACTIONS.length;
  const target = terminal ? r : r + gamma * ((1 - epsilon) * maxQ(q2) + epsilon * mean);
  const newQ = oldQ + alpha * (target - oldQ);
  Q[key(...s)][a] = newQ;
  return { s, a, r, s2, terminal, target, oldQ, newQ };
}

/** A small cliff walk: the bottom row between start and goal is a cliff (−100, episode ends); every step costs 1; moves are deterministic. */
export const CLIFF = { layout: ["........", "........", "........", ".PPPPPPG"], rewards: { P: -100, G: 0 }, gamma: 1, pIntended: 1, stepReward: -1, start: [3, 0] as [number, number] };

/** The path the greedy policy of Q follows from start (most likely outcome of each move), stopping at a terminal cell, a repeat or maxSteps. */
export function greedyPath(m: GridMDP, Q: QTable, start: [number, number], maxSteps = 60): [number, number][] {
  const path: [number, number][] = [start];
  const seen = new Set([key(...start)]);
  let [r, c] = start;
  for (let k = 0; k < maxSteps && !m.cells[r][c].terminal; k++) {
    const o = transitions(m, r, c, argmaxQ(Q[key(r, c)])).reduce((a, b) => (b.p > a.p ? b : a));
    [r, c] = [o.r, o.c];
    path.push([r, c]);
    if (seen.has(key(r, c))) break;
    seen.add(key(r, c));
  }
  return path;
}

export interface CliffRun {
  /** mean reward per episode over the last 100 episodes, while still exploring */
  avgLast: number;
  /** episodes that ended in the cliff */
  falls: number;
  /** the greedy policy's path after training */
  path: [number, number][];
  /** reward per episode, moving average over 20 episodes */
  curve: number[];
}

/** Q-learning and SARSA on the same cliff with the same settings and seed. */
export function cliffComparison(seed = 1, episodes = 500, epsilon = 0.1, alpha = 0.5, epsilonDecay = false): { m: GridMDP; q: CliffRun; sarsa: CliffRun; expected: CliffRun } {
  const m = parseGrid(CLIFF.layout, CLIFF.rewards, { gamma: CLIFF.gamma, pIntended: CLIFF.pIntended, stepReward: CLIFF.stepReward });
  const cfg = { alpha, gamma: CLIFF.gamma, epsilon, episodes, maxStepsPerEpisode: 200, start: CLIFF.start, seed, epsilonDecay };
  const summarise = (res: QLearningResult): CliffRun => {
    const rewards = res.episodes.map((e) => e.totalReward);
    const tail = rewards.slice(-100);
    return {
      avgLast: tail.reduce((a, b) => a + b, 0) / tail.length,
      falls: res.episodes.filter((e) => e.reachedTerminal && m.cells[e.trajectory.at(-1)![0]][e.trajectory.at(-1)![1]].reward < 0).length,
      path: greedyPath(m, res.Q, CLIFF.start),
      curve: rewards.map((_, i) => {
        const w = rewards.slice(Math.max(0, i - 19), i + 1);
        return w.reduce((a, b) => a + b, 0) / w.length;
      }),
    };
  };
  return { m, q: summarise(qLearning(m, cfg)), sarsa: summarise(sarsa(m, cfg)), expected: summarise(expectedSarsa(m, cfg)) };
}

export const CLIFF_EPSILONS = [0, 0.05, 0.1, 0.2] as const;

/** Reward per episode over the last 100 episodes for the three methods at each ε (fixed, seed 1, 500 episodes). */
export function cliffSweep(seed = 1, epsilons: readonly number[] = CLIFF_EPSILONS): { epsilon: number; q: number; sarsa: number; expected: number }[] {
  return epsilons.map((epsilon) => {
    const c = cliffComparison(seed, 500, epsilon, 0.5);
    return { epsilon, q: c.q.avgLast, sarsa: c.sarsa.avgLast, expected: c.expected.avgLast };
  });
}

export function qLearning(m: GridMDP, cfg: QLearningConfig): QLearningResult {
  return tdControl(m, cfg, "q");
}

/** SARSA: like Q-learning, but its target uses the next action it really takes (ε-greedy), not the greedy one. */
export function sarsa(m: GridMDP, cfg: QLearningConfig): QLearningResult {
  return tdControl(m, cfg, "sarsa");
}

/** Expected SARSA: the target averages over the ε-greedy policy at the next state, so no single random next action moves it. */
export function expectedSarsa(m: GridMDP, cfg: QLearningConfig): QLearningResult {
  return tdControl(m, cfg, "expected");
}

function tdControl(m: GridMDP, cfg: QLearningConfig, rule: "q" | "sarsa" | "expected"): QLearningResult {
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
    const eps = epsilonAt(cfg, ep);
    const choose = (r: number, c: number): Action => (rng() < eps ? ACTIONS[Math.floor(rng() * 4)] : argmaxQ(Q[key(r, c)], rng));
    // Q-learning chooses each action when it is taken; SARSA has already chosen it, for its previous update
    let next: Action | null = null;
    while (!done && steps < cfg.maxStepsPerEpisode) {
      const a: Action = next ?? choose(r, c);
      next = null;
      const nx = sampleTransition(m, r, c, a, rng);
      done = m.cells[nx.r][nx.c].terminal;
      if (rule === "q") trans.push(qUpdate(Q, [r, c], a, nx.reward, [nx.r, nx.c], done, cfg.alpha, cfg.gamma));
      else if (rule === "expected") trans.push(expectedSarsaUpdate(Q, [r, c], a, nx.reward, [nx.r, nx.c], done, cfg.alpha, cfg.gamma, eps));
      else {
        const a2: Action = done ? a : choose(nx.r, nx.c);
        trans.push(sarsaUpdate(Q, [r, c], a, nx.reward, [nx.r, nx.c], a2, done, cfg.alpha, cfg.gamma));
        next = a2;
      }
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
