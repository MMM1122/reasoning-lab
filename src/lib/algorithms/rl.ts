/**
 * Reinforcement learning: multi-armed bandits (greedy, ε-greedy, UCB1, Thompson sampling) and tabular Q-learning.
 */
import { gaussian, mulberry32, type RNG } from "@/lib/random/rng";
import { ACTIONS, MDP_PRESETS, parseGrid, policyEvaluation, transitions, valueIteration, type Action, type GridMDP, type Policy } from "./mdp";

/* ---------------- Bandits ---------------- */

export type BanditStrategy = "greedy" | "epsilon" | "ucb" | "thompson";

/** Thompson sampling's prior on every arm's mean: normal with mean 0 and this standard deviation. */
export const THOMPSON_PRIOR_SD = 2;

/**
 * The posterior over an arm's mean after N pulls averaging Q, with rewards normal around the mean with known standard
 * deviation `noiseSd` and the prior N(0, THOMPSON_PRIOR_SD²): precisions add, and the posterior mean is the
 * precision-weighted average of the prior mean (0) and the sample mean.
 */
export function armPosterior(Q: number, N: number, noiseSd: number): { mean: number; sd: number } {
  const noiseVar = Math.max(noiseSd * noiseSd, 1e-6);
  const precision = 1 / (THOMPSON_PRIOR_SD * THOMPSON_PRIOR_SD) + N / noiseVar;
  return { mean: (N * Q) / noiseVar / precision, sd: 1 / Math.sqrt(precision) };
}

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

export function selectArm(strategy: BanditStrategy, Q: number[], N: number[], t: number, epsilon: number, c: number, rng: RNG, noiseSd = 1): { a: number; explored: boolean } {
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
  if (strategy === "thompson") {
    // draw one plausible mean per arm from its posterior and pull the arm whose draw is largest
    const draws = Q.map((q, i) => {
      const p = armPosterior(q, N[i], noiseSd);
      return gaussian(rng, p.mean, p.sd);
    });
    const a = argmax(draws);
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
    const { a, explored } = selectArm(cfg.strategy, Q, N, t, cfg.epsilon, cfg.c, rng, cfg.sd);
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
  /** max Q at the start state after each episode, when asked for */
  startValues?: number[];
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
  /** the learned action values */
  Q: QTable;
  /** mean reward per episode over the first 50 episodes */
  avgFirst: number;
  /** every update of the last training episode, in order */
  last: QTransition[];
}

/** Summarise a run on the cliff grid m. */
export function summariseCliff(m: GridMDP, res: QLearningResult): CliffRun {
  const rewards = res.episodes.map((e) => e.totalReward);
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  return {
    avgLast: mean(rewards.slice(-100)),
    avgFirst: mean(rewards.slice(0, 50)),
    falls: res.episodes.filter((e) => e.reachedTerminal && m.cells[e.trajectory.at(-1)![0]][e.trajectory.at(-1)![1]].reward < 0).length,
    path: greedyPath(m, res.Q, CLIFF.start),
    curve: rewards.map((_, i) => mean(rewards.slice(Math.max(0, i - 19), i + 1))),
    Q: res.Q,
    last: res.lastTransitions,
  };
}

/** The cliff grid itself. */
export const cliffGrid = (): GridMDP => parseGrid(CLIFF.layout, CLIFF.rewards, { gamma: CLIFF.gamma, pIntended: CLIFF.pIntended, stepReward: CLIFF.stepReward });

/** Q-learning and SARSA on the same cliff with the same settings and seed. */
export function cliffComparison(seed = 1, episodes = 500, epsilon = 0.1, alpha = 0.5, epsilonDecay = false): { m: GridMDP; q: CliffRun; sarsa: CliffRun; expected: CliffRun } {
  const m = cliffGrid();
  const cfg = { alpha, gamma: CLIFF.gamma, epsilon, episodes, maxStepsPerEpisode: 200, start: CLIFF.start, seed, epsilonDecay };
  const summarise = (res: QLearningResult) => summariseCliff(m, res);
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

/**
 * n-step SARSA: each update looks n rewards ahead before bootstrapping from Q(S_{τ+n}, A_{τ+n}),
 * G = R_{τ+1} + γR_{τ+2} + … + γ^{n−1}R_{τ+n} + γ^n Q(S_{τ+n}, A_{τ+n}), with no bootstrap past a terminal state.
 * With n = 1 it makes exactly the same choices and updates as sarsa().
 */
export function nStepSarsa(m: GridMDP, cfg: QLearningConfig, n: number): QLearningResult {
  const rng = mulberry32(cfg.seed);
  const Q = emptyQ(m);
  const episodes: Episode[] = [];
  let lastTransitions: QTransition[] = [];
  for (let ep = 0; ep < cfg.episodes; ep++) {
    const eps = epsilonAt(cfg, ep);
    const choose = (r: number, c: number): Action => (rng() < eps ? ACTIONS[Math.floor(rng() * 4)] : argmaxQ(Q[key(r, c)], rng));
    const S: [number, number][] = [cfg.start];
    const A: Action[] = [choose(...cfg.start)];
    const R: number[] = [0];
    const trans: QTransition[] = [];
    let t = 0,
      total = 0,
      done = false;
    // update Q(S_τ, A_τ) from the rewards up to time `upto`, bootstrapping there unless the episode ended
    const update = (tau: number, upto: number, bootstrap: boolean) => {
      const G = nStepReturn(R.slice(tau + 1, upto + 1), cfg.gamma, bootstrap ? Q[key(...S[upto])][A[upto]] : null);
      const cell = Q[key(...S[tau])];
      const oldQ = cell[A[tau]];
      const newQ = oldQ + cfg.alpha * (G - oldQ);
      cell[A[tau]] = newQ;
      trans.push({ s: S[tau], a: A[tau], r: R[tau + 1], s2: S[tau + 1], terminal: !bootstrap && upto === tau + 1, target: G, oldQ, newQ });
    };
    while (!done && t < cfg.maxStepsPerEpisode) {
      const nx = sampleTransition(m, S[t][0], S[t][1], A[t], rng);
      done = m.cells[nx.r][nx.c].terminal;
      total += nx.reward * Math.pow(cfg.gamma, t);
      R.push(nx.reward);
      S.push([nx.r, nx.c]);
      A.push(done ? A[t] : choose(nx.r, nx.c));
      t++;
      if (t - n >= 0) update(t - n, t, !done);
    }
    // the last n − 1 updates of the episode (or of a cut-off run, which still bootstraps)
    for (let tau = Math.max(0, t - n + 1); tau < t; tau++) update(tau, t, !done);
    episodes.push({ index: ep, totalReward: total, steps: t, trajectory: S, reachedTerminal: done });
    lastTransitions = trans;
  }
  return { Q, episodes, snapshots: [{ episode: cfg.episodes - 1, Q: JSON.parse(JSON.stringify(Q)) }], lastTransitions };
}

/** The n-step return R₁ + γR₂ + … + γⁿ⁻¹Rₙ, plus γⁿ·bootstrap unless the episode ended (bootstrap null). */
export function nStepReturn(rewards: number[], gamma: number, bootstrap: number | null): number {
  const sum = rewards.reduce((g, r, i) => g + Math.pow(gamma, i) * r, 0);
  return bootstrap === null ? sum : sum + Math.pow(gamma, rewards.length) * bootstrap;
}

export const CLIFF_NSTEPS = [1, 2, 4, 8] as const;

/** n-step SARSA on the cliff for each n, with the same α, ε and seed as the comparison. */
export function cliffNStep(seed = 1, ns: readonly number[] = CLIFF_NSTEPS, epsilon = 0.1, alpha = 0.5, episodes = 500): { n: number; run: CliffRun }[] {
  const m = cliffGrid();
  const cfg = { alpha, gamma: CLIFF.gamma, epsilon, episodes, maxStepsPerEpisode: 200, start: CLIFF.start, seed };
  return ns.map((n) => ({ n, run: summariseCliff(m, nStepSarsa(m, cfg, n)) }));
}

export type TraceKind = "accumulating" | "replacing";

/**
 * SARSA(λ) with eligibility traces: every step's TD error δ = R + γQ(S′, A′) − Q(S, A) (no bootstrap past a terminal state)
 * updates every pair in proportion to its trace e, Q ← Q + αδe, and then all traces decay by γλ. The visited pair's trace
 * is raised by 1 (accumulating) or set to 1 (replacing) before the update; traces start at 0 in each episode.
 * With λ = 0 it makes exactly the same choices and updates as sarsa().
 */
export function sarsaLambda(m: GridMDP, cfg: QLearningConfig, lambda: number, kind: TraceKind = "replacing"): QLearningResult {
  const rng = mulberry32(cfg.seed);
  const Q = emptyQ(m);
  const episodes: Episode[] = [];
  let lastTransitions: QTransition[] = [];
  for (let ep = 0; ep < cfg.episodes; ep++) {
    const eps = epsilonAt(cfg, ep);
    const choose = (r: number, c: number): Action => (rng() < eps ? ACTIONS[Math.floor(rng() * 4)] : argmaxQ(Q[key(r, c)], rng));
    const E = new Map<string, number>(); // "r,c|a" → trace
    let s: [number, number] = cfg.start;
    let a = choose(...s);
    const traj: [number, number][] = [s];
    const trans: QTransition[] = [];
    let t = 0,
      total = 0,
      done = false;
    while (!done && t < cfg.maxStepsPerEpisode) {
      const nx = sampleTransition(m, s[0], s[1], a, rng);
      done = m.cells[nx.r][nx.c].terminal;
      total += nx.reward * Math.pow(cfg.gamma, t);
      const s2: [number, number] = [nx.r, nx.c];
      const a2 = done ? a : choose(...s2);
      const oldQ = Q[key(...s)][a];
      const target = nx.reward + (done ? 0 : cfg.gamma * Q[key(...s2)][a2]);
      const delta = target - oldQ;
      const k = `${key(...s)}|${a}`;
      E.set(k, kind === "accumulating" ? (E.get(k) ?? 0) + 1 : 1);
      for (const [ek, e] of E) {
        const [sk, ak] = ek.split("|");
        Q[sk][ak as Action] += cfg.alpha * delta * e;
        E.set(ek, e * cfg.gamma * lambda);
      }
      trans.push({ s, a, r: nx.reward, s2, terminal: done, target, oldQ, newQ: Q[key(...s)][a] });
      s = s2;
      a = a2;
      traj.push(s);
      t++;
    }
    episodes.push({ index: ep, totalReward: total, steps: t, trajectory: traj, reachedTerminal: done });
    lastTransitions = trans;
  }
  return { Q, episodes, snapshots: [{ episode: cfg.episodes - 1, Q: JSON.parse(JSON.stringify(Q)) }], lastTransitions };
}

export const LAMBDAS = [0, 0.5, 0.8, 0.9, 0.95] as const;
export const LAMBDA_SEEDS = 10;
/** The reward per episode (20-episode moving average) that counts as having learned a route: the safe route scores −17. */
export const LAMBDA_TARGET = -30;
export const LAMBDA_CURVE_EPISODES = 150;

export interface LambdaRow {
  lambda: number;
  /** seeds whose moving average reached LAMBDA_TARGET within the run */
  reached: number;
  /** median episode (1-based) at which the moving average first reached LAMBDA_TARGET; Infinity when half or more never did */
  median: number;
  first50: number;
  last100: number;
  falls: number;
  /** moving-average reward per episode, averaged over the seeds, for the first LAMBDA_CURVE_EPISODES episodes */
  curve: number[];
}

/** SARSA(λ) on the cliff for each λ over seeds 1…LAMBDA_SEEDS (ε = 0.1, 500 episodes). */
export function lambdaSweep(kind: TraceKind, alpha: number, lambdas: readonly number[] = LAMBDAS, seeds = LAMBDA_SEEDS, episodes = 500): LambdaRow[] {
  const m = cliffGrid();
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  return lambdas.map((lambda) => {
    const runs = Array.from({ length: seeds }, (_, i) =>
      summariseCliff(m, sarsaLambda(m, { alpha, gamma: CLIFF.gamma, epsilon: 0.1, episodes, maxStepsPerEpisode: 200, start: CLIFF.start, seed: i + 1 }, lambda, kind)),
    );
    const hit = runs.map((r) => r.curve.findIndex((v) => v >= LAMBDA_TARGET)).map((i) => (i < 0 ? Infinity : i + 1));
    const sorted = [...hit].sort((a, b) => a - b);
    const median = seeds % 2 ? sorted[(seeds - 1) / 2] : (sorted[seeds / 2 - 1] + sorted[seeds / 2]) / 2;
    return {
      lambda,
      reached: hit.filter(Number.isFinite).length,
      median,
      first50: mean(runs.map((r) => r.avgFirst)),
      last100: mean(runs.map((r) => r.avgLast)),
      falls: mean(runs.map((r) => r.falls)),
      curve: Array.from({ length: Math.min(LAMBDA_CURVE_EPISODES, episodes) }, (_, e) => mean(runs.map((r) => r.curve[e]))),
    };
  });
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

/**
 * The maximisation-bias example: from A, "right" ends the episode with reward 0; "left" moves to B with reward 0,
 * and each of B's actions ends the episode with a reward drawn from N(−0.1, 1). Going left is worth −0.1, so the
 * best policy goes right, yet max over B's noisy estimates is usually above −0.1, which lures Q-learning left.
 */
export interface MaxBiasConfig {
  /** number of actions at B */
  bActions: number;
  alpha: number;
  epsilon: number;
  episodes: number;
  runs: number;
  seed: number;
}

export interface MaxBiasResult {
  /** share of runs that went left in each episode, for Q-learning and Double Q-learning */
  leftQ: number[];
  leftDouble: number[];
  /** mean over runs of the final estimate of Q(A, left); its true value is −0.1 */
  qALeft: number;
  doubleALeft: number;
}

/** Q-learning and Double Q-learning on the maximisation-bias example, each run with its own seeded stream. */
export function maxBiasExperiment(cfg: MaxBiasConfig): MaxBiasResult {
  const leftQ = new Array(cfg.episodes).fill(0);
  const leftDouble = new Array(cfg.episodes).fill(0);
  let qALeft = 0,
    doubleALeft = 0;
  const greedy = (vals: number[], rng: RNG) => {
    const m = Math.max(...vals);
    const best = vals.map((v, i) => [v, i]).filter(([v]) => Math.abs(v - m) < 1e-12);
    return best[Math.floor(rng() * best.length)][1];
  };
  const pick = (vals: number[], rng: RNG) => (rng() < cfg.epsilon ? Math.floor(rng() * vals.length) : greedy(vals, rng));
  for (let run = 0; run < cfg.runs; run++) {
    // Q-learning: one table; A has [right, left]
    {
      const rng = mulberry32(cfg.seed * 100003 + run);
      const A = [0, 0];
      const B = new Array(cfg.bActions).fill(0);
      for (let ep = 0; ep < cfg.episodes; ep++) {
        const a = pick(A, rng);
        if (a === 0) {
          A[0] += cfg.alpha * (0 - A[0]);
          continue;
        }
        leftQ[ep]++;
        A[1] += cfg.alpha * (0 + Math.max(...B) - A[1]);
        const b = pick(B, rng);
        B[b] += cfg.alpha * (gaussian(rng, -0.1, 1) - B[b]);
      }
      qALeft += A[1];
    }
    // Double Q-learning: two tables; act on their sum, update one at random using the other's value of its own best action
    {
      const rng = mulberry32(cfg.seed * 100003 + run);
      const A1 = [0, 0],
        A2 = [0, 0];
      const B1 = new Array(cfg.bActions).fill(0),
        B2 = new Array(cfg.bActions).fill(0);
      const sum = (x: number[], y: number[]) => x.map((v, i) => v + y[i]);
      for (let ep = 0; ep < cfg.episodes; ep++) {
        const a = pick(sum(A1, A2), rng);
        const first = rng() < 0.5;
        const [Au, Ao, Bu, Bo] = first ? [A1, A2, B1, B2] : [A2, A1, B2, B1];
        if (a === 0) {
          Au[0] += cfg.alpha * (0 - Au[0]);
          continue;
        }
        leftDouble[ep]++;
        const star = greedy(Bu, rng);
        Au[1] += cfg.alpha * (0 + Bo[star] - Au[1]);
        const b = pick(sum(B1, B2), rng);
        const second = rng() < 0.5;
        const [Bu2] = second ? [B1] : [B2];
        Bu2[b] += cfg.alpha * (gaussian(rng, -0.1, 1) - Bu2[b]);
      }
      doubleALeft += (A1[1] + A2[1]) / 2;
    }
  }
  return { leftQ: leftQ.map((n) => n / cfg.runs), leftDouble: leftDouble.map((n) => n / cfg.runs), qALeft: qALeft / cfg.runs, doubleALeft: doubleALeft / cfg.runs };
}

export const MAX_BIAS: MaxBiasConfig = { bActions: 10, alpha: 0.1, epsilon: 0.1, episodes: 300, runs: 1000, seed: 1 };

/**
 * Dyna-Q: Q-learning that also remembers each observed transition (a deterministic model, the last outcome seen)
 * and, after every real step, replays `planning` remembered transitions picked at random, updating Q from each.
 * With planning = 0 it makes exactly the same choices and updates as qLearning(). If `changed` is given, the
 * environment becomes `changed` from episode `changeAt` on, while Q and the model carry over.
 */
export function dynaQ(
  m: GridMDP,
  cfg: QLearningConfig,
  planning: number,
  change?: { changeAt: number; changed: GridMDP },
  kappa = 0,
  counted = false,
  extra: { q0?: number; trace?: boolean; beta?: number } = {},
): QLearningResult {
  const rng = mulberry32(cfg.seed);
  const Q = emptyQ(m);
  // cells that open up when the environment changes need entries too
  if (change) for (const [k, v] of Object.entries(emptyQ(change.changed))) if (!(k in Q)) Q[k] = v;
  // optimistic starting values: every move of a non-terminal cell starts at q0 until it is updated
  if (extra.q0)
    for (const [k, q] of Object.entries(Q)) {
      const [r, c] = k.split(",").map(Number);
      if (!(change?.changed ?? m).cells[r]?.[c]?.terminal && !m.cells[r]?.[c]?.terminal) for (const a of ACTIONS) q[a] = extra.q0;
    }
  const startValues: number[] = [];
  const episodes: Episode[] = [];
  let lastTransitions: QTransition[] = [];
  const model = new Map<string, { s: [number, number]; a: Action; r: number; s2: [number, number]; done: boolean }>();
  const seen: string[] = [];
  // Dyna-Q+ (kappa > 0): when each real move of (s, a) was last made, counted in real steps
  const lastTried = new Map<string, number>();
  let clock = 0;
  // counted model: how often each move led to each outcome; planning then uses the expected update over them
  const counts = new Map<string, Map<string, { n: number; r: number; s2: [number, number]; done: boolean }>>();
  for (let ep = 0; ep < cfg.episodes; ep++) {
    const env = change && ep >= change.changeAt ? change.changed : m;
    const eps = epsilonAt(cfg, ep);
    let [r, c] = cfg.start;
    let total = 0,
      steps = 0,
      done = false;
    const traj: [number, number][] = [[r, c]];
    const trans: QTransition[] = [];
    while (!done && steps < cfg.maxStepsPerEpisode) {
      const a: Action = rng() < eps ? ACTIONS[Math.floor(rng() * 4)] : argmaxQ(Q[key(r, c)], rng);
      const nx = sampleTransition(env, r, c, a, rng);
      done = env.cells[nx.r][nx.c].terminal;
      trans.push(qUpdate(Q, [r, c], a, nx.reward, [nx.r, nx.c], done, cfg.alpha, cfg.gamma));
      clock++;
      if (kappa > 0)
        // Dyna-Q+ lets planning try moves never made from a visited cell, modelled as staying put with reward 0
        for (const b of ACTIONS) {
          const kb = `${r},${c},${b}`;
          if (!model.has(kb)) {
            seen.push(kb);
            model.set(kb, { s: [r, c], a: b, r: 0, s2: [r, c], done: false });
            lastTried.set(kb, clock);
          }
        }
      const k = `${r},${c},${a}`;
      if (!model.has(k)) seen.push(k);
      model.set(k, { s: [r, c], a, r: nx.reward, s2: [nx.r, nx.c], done });
      lastTried.set(k, clock);
      if (counted) {
        if (!counts.has(k)) counts.set(k, new Map());
        const ok = `${nx.r},${nx.c}`;
        const entry = counts.get(k)!.get(ok);
        if (entry) entry.n++;
        else counts.get(k)!.set(ok, { n: 1, r: nx.reward, s2: [nx.r, nx.c], done });
      }
      for (let p = 0; p < planning; p++) {
        const pk = seen[Math.floor(rng() * seen.length)];
        const t = model.get(pk)!;
        // the bonus κ√τ grows with the real steps τ since the move was last made
        const bonus = kappa > 0 ? kappa * Math.sqrt(clock - lastTried.get(pk)!) : 0;
        const outcomes = counted ? counts.get(pk) : undefined;
        // count-based bonus β/√n: the fewer real tries of the move, the larger the bonus its planning updates get
        const tries = outcomes && extra.beta ? [...outcomes.values()].reduce((n, o) => n + o.n, 0) : 0;
        const countBonus = tries > 0 ? extra.beta! / Math.sqrt(tries) : 0;
        if (outcomes) expectedModelUpdate(Q, t.s, t.a, [...outcomes.values()], cfg.alpha, cfg.gamma, bonus + countBonus);
        else qUpdate(Q, t.s, t.a, t.r + bonus, t.s2, t.done, cfg.alpha, cfg.gamma);
      }
      total += nx.reward * Math.pow(cfg.gamma, steps);
      r = nx.r;
      c = nx.c;
      steps++;
      traj.push([r, c]);
    }
    episodes.push({ index: ep, totalReward: total, steps, trajectory: traj, reachedTerminal: done });
    lastTransitions = trans;
    if (extra.trace) startValues.push(maxQ(Q[key(...cfg.start)]));
  }
  return { Q, episodes, snapshots: [{ episode: cfg.episodes - 1, Q: JSON.parse(JSON.stringify(Q)) }], lastTransitions, ...(extra.trace ? { startValues } : {}) };
}

export const DYNA_PLANNING = [0, 5, 20, 50] as const;

/** Dyna-Q on the cliff for each number of planning steps, with the comparison's α, ε and seed. */
export function cliffDyna(seed = 1, plans: readonly number[] = DYNA_PLANNING): { n: number; run: CliffRun }[] {
  const m = cliffGrid();
  const cfg = { alpha: 0.5, gamma: CLIFF.gamma, epsilon: 0.1, episodes: 500, maxStepsPerEpisode: 200, start: CLIFF.start, seed };
  return plans.map((n) => ({ n, run: summariseCliff(m, dynaQ(m, cfg, n)) }));
}

/** A maze whose wall has one gap on the left; later a second gap opens on the right, making a shorter way to the goal. */
export const SHORTCUT_MAZE = {
  before: ["........G", ".........", ".........", ".########", ".........", "........."],
  after: ["........G", ".........", ".........", ".#######.", ".........", "........."],
  start: [5, 3] as [number, number],
  changeAt: 100,
  episodes: 400,
};

export interface ShortcutResult {
  n: number;
  /** Dyna-Q+ (with its exploration bonus) rather than Dyna-Q */
  plus: boolean;
  /** the greedy path at the end, in the changed maze */
  path: [number, number][];
  /** mean steps per episode over the 10 episodes before the change and the last 50 */
  stepsBefore: number;
  stepsLast: number;
}

/** Q-learning and Dyna-Q in the shortcut maze: 100 episodes before the gap opens, 300 after (reward 1 at the goal, γ = 0.95, α = ε = 0.1). */
export function shortcutExperiment(seed = 1, plans: readonly number[] = [0, 10, 50], kappa = 0): { before: GridMDP; after: GridMDP; rows: ShortcutResult[] } {
  const opts = { gamma: 0.95, pIntended: 1, stepReward: 0 };
  const before = parseGrid(SHORTCUT_MAZE.before, { G: 1 }, opts);
  const after = parseGrid(SHORTCUT_MAZE.after, { G: 1 }, opts);
  const cfg = { alpha: 0.1, gamma: 0.95, epsilon: 0.1, episodes: SHORTCUT_MAZE.episodes, maxStepsPerEpisode: 2000, start: SHORTCUT_MAZE.start, seed };
  const rows = plans.map((n) => {
    const res = dynaQ(before, cfg, n, { changeAt: SHORTCUT_MAZE.changeAt, changed: after }, n > 0 ? kappa : 0);
    const steps = res.episodes.map((e) => e.steps);
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    return { n, plus: n > 0 && kappa > 0, path: greedyPath(after, res.Q, SHORTCUT_MAZE.start), stepsBefore: mean(steps.slice(SHORTCUT_MAZE.changeAt - 10, SHORTCUT_MAZE.changeAt)), stepsLast: mean(steps.slice(-50)) };
  });
  return { before, after, rows };
}

export const MAX_BIAS_ACTIONS = [1, 2, 10, 50] as const;

/**
 * Prioritised sweeping: like Dyna-Q with a deterministic model, but planning replays the remembered moves whose
 * values would change most first. After a real step, (s, a) enters a queue with priority |δ| if that exceeds θ; each
 * planning step updates the top of the queue, then queues every remembered move that leads into its state.
 */
export function prioritizedSweeping(m: GridMDP, cfg: QLearningConfig, planning: number, theta = 1e-4): QLearningResult & { backups: number } {
  const rng = mulberry32(cfg.seed);
  const Q = emptyQ(m);
  const episodes: Episode[] = [];
  let lastTransitions: QTransition[] = [];
  const model = new Map<string, { s: [number, number]; a: Action; r: number; s2: [number, number]; done: boolean }>();
  // moves remembered as leading into each cell
  const into = new Map<string, Set<string>>();
  const queue = new Map<string, number>();
  let backups = 0;
  const delta = (t: { s: [number, number]; a: Action; r: number; s2: [number, number]; done: boolean }) => Math.abs((t.done ? t.r : t.r + cfg.gamma * maxQ(Q[key(...t.s2)])) - Q[key(...t.s)][t.a]);
  const push = (k: string, p: number) => {
    if (p > theta && p > (queue.get(k) ?? 0)) queue.set(k, p);
  };
  for (let ep = 0; ep < cfg.episodes; ep++) {
    const eps = epsilonAt(cfg, ep);
    let [r, c] = cfg.start;
    let total = 0,
      steps = 0,
      done = false;
    const traj: [number, number][] = [[r, c]];
    const trans: QTransition[] = [];
    while (!done && steps < cfg.maxStepsPerEpisode) {
      const a: Action = rng() < eps ? ACTIONS[Math.floor(rng() * 4)] : argmaxQ(Q[key(r, c)], rng);
      const nx = sampleTransition(m, r, c, a, rng);
      done = m.cells[nx.r][nx.c].terminal;
      const k = `${r},${c},${a}`;
      const t = { s: [r, c] as [number, number], a, r: nx.reward, s2: [nx.r, nx.c] as [number, number], done };
      model.set(k, t);
      const k2 = key(nx.r, nx.c);
      if (!into.has(k2)) into.set(k2, new Set());
      into.get(k2)!.add(k);
      push(k, delta(t));
      for (let p = 0; p < planning && queue.size > 0; p++) {
        let top = "",
          best = -1;
        for (const [qk, qp] of queue) if (qp > best) [top, best] = [qk, qp];
        queue.delete(top);
        const u = model.get(top)!;
        const tr = qUpdate(Q, u.s, u.a, u.r, u.s2, u.done, cfg.alpha, cfg.gamma);
        backups++;
        if (top === k) trans.push(tr);
        for (const pk of into.get(key(...u.s)) ?? []) push(pk, delta(model.get(pk)!));
      }
      total += nx.reward * Math.pow(cfg.gamma, steps);
      r = nx.r;
      c = nx.c;
      steps++;
      traj.push([r, c]);
    }
    episodes.push({ index: ep, totalReward: total, steps, trajectory: traj, reachedTerminal: done });
    lastTransitions = trans;
  }
  return { Q, episodes, snapshots: [{ episode: cfg.episodes - 1, Q: JSON.parse(JSON.stringify(Q)) }], lastTransitions, backups };
}

/**
 * The expected update from a counted model: the target averages r + γ max Q(s′, ·) over the outcomes seen for (s, a),
 * each weighted by how often it happened (no bootstrap past a terminal outcome), plus an optional bonus.
 */
export function expectedModelUpdate(Q: QTable, s: [number, number], a: Action, outcomes: { n: number; r: number; s2: [number, number]; done: boolean }[], alpha: number, gamma: number, bonus = 0): QTransition {
  const total = outcomes.reduce((t, o) => t + o.n, 0);
  const target = bonus + outcomes.reduce((t, o) => t + (o.n / total) * (o.done ? o.r : o.r + gamma * maxQ(Q[key(...o.s2)])), 0);
  const oldQ = Q[key(...s)][a];
  const newQ = oldQ + alpha * (target - oldQ);
  Q[key(...s)][a] = newQ;
  const first = outcomes[0];
  return { s, a, r: first.r, s2: first.s2, terminal: false, target, oldQ, newQ };
}

/** Dyna-Q+'s bonus weight in the shortcut maze. */
export const DYNA_PLUS_KAPPA = 0.001;

export interface SweepRow {
  n: number;
  /** seeds (of 10) whose greedy path is the shortest after 20 episodes */
  dynaShortest: number;
  sweepShortest: number;
  /** median planning updates used over the 20 episodes */
  dynaUpdates: number;
  sweepUpdates: number;
}

/** Dyna-Q against prioritised sweeping in the maze before its shortcut opens: 20 episodes, α = 0.5, ε = 0.1, seeds 1–10. */
export function sweepingComparison(plans: readonly number[] = [5, 20], seeds = 10, episodes = 20): SweepRow[] {
  const m = parseGrid(SHORTCUT_MAZE.before, { G: 1 }, { gamma: 0.95, pIntended: 1, stepReward: 0 });
  const median = (xs: number[]) => {
    const s = [...xs].sort((a, b) => a - b);
    return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  };
  const shortest = 16;
  return plans.map((n) => {
    let dynaShortest = 0,
      sweepShortest = 0;
    const du: number[] = [],
      su: number[] = [];
    for (let seed = 1; seed <= seeds; seed++) {
      const cfg = { alpha: 0.5, gamma: 0.95, epsilon: 0.1, episodes, maxStepsPerEpisode: 5000, start: SHORTCUT_MAZE.start, seed };
      const d = dynaQ(m, cfg, n);
      const p = prioritizedSweeping(m, cfg, n);
      if (greedyPath(m, d.Q, SHORTCUT_MAZE.start).length - 1 === shortest) dynaShortest++;
      if (greedyPath(m, p.Q, SHORTCUT_MAZE.start).length - 1 === shortest) sweepShortest++;
      du.push(n * d.episodes.reduce((t, e) => t + e.steps, 0));
      su.push(p.backups);
    }
    return { n, dynaShortest, sweepShortest, dynaUpdates: median(du), sweepUpdates: median(su) };
  });
}

/** The opposite change: the wall's gap on the right, on the short route, closes and a gap opens on the left. */
export const BLOCKING_MAZE = {
  before: ["........G", ".........", ".........", "########.", ".........", "........."],
  after: ["........G", ".........", ".........", ".########", ".........", "........."],
  start: [5, 3] as [number, number],
  changeAt: 100,
  episodes: 400,
  maxSteps: 5000,
};

export interface BlockingResult {
  n: number;
  path: [number, number][];
  /** mean steps per episode: the 10 before the change, the 10 right after it, and the last 50 */
  stepsBefore: number;
  stepsAfter: number;
  stepsLast: number;
}

/** Q-learning and Dyna-Q when the route they learned is blocked (reward 1 at the goal, γ = 0.95, α = ε = 0.1, at most 5,000 steps per episode). */
export function blockingExperiment(seed = 1, plans: readonly number[] = [0, 10, 50]): { after: GridMDP; rows: BlockingResult[] } {
  const opts = { gamma: 0.95, pIntended: 1, stepReward: 0 };
  const before = parseGrid(BLOCKING_MAZE.before, { G: 1 }, opts);
  const after = parseGrid(BLOCKING_MAZE.after, { G: 1 }, opts);
  const cfg = { alpha: 0.1, gamma: 0.95, epsilon: 0.1, episodes: BLOCKING_MAZE.episodes, maxStepsPerEpisode: BLOCKING_MAZE.maxSteps, start: BLOCKING_MAZE.start, seed };
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const k = BLOCKING_MAZE.changeAt;
  const rows = plans.map((n) => {
    const steps = dynaQ(before, cfg, n, { changeAt: k, changed: after });
    const st = steps.episodes.map((e) => e.steps);
    return { n, path: greedyPath(after, steps.Q, BLOCKING_MAZE.start), stepsBefore: mean(st.slice(k - 10, k)), stepsAfter: mean(st.slice(k, k + 10)), stepsLast: mean(st.slice(-50)) };
  });
  return { after, rows };
}

export const DYNA_PLUS_KAPPAS = [0.0003, 0.001, 0.003] as const;

/** Dyna-Q+ with 10 planning steps in the shortcut maze at each κ. */
export function kappaSweep(seed = 1, kappas: readonly number[] = DYNA_PLUS_KAPPAS): { kappa: number; row: ShortcutResult }[] {
  return kappas.map((kappa) => ({ kappa, row: shortcutExperiment(seed, [10], kappa).rows[0] }));
}

export interface SlipperyRow {
  seed: number;
  q: number;
  last: number;
  counted: number;
  /** moves at visited cells that the counted run never tried */
  untried: string[];
}

/** Start-state values in the stochastic preset after 300 episodes: Q-learning, and Dyna-Q (20 planning steps) with a last-outcome or a counted model. */
export function slipperyModels(seeds: readonly number[] = [1, 2, 3, 4, 5]): { truth: number; rows: SlipperyRow[] } {
  const p = MDP_PRESETS.stochastic;
  const m = parseGrid(p.layout, p.rewards, { gamma: p.gamma, pIntended: p.pIntended, stepReward: p.stepReward });
  const truth = valueIteration(m, 1e-10, 5000).at(-1)!.V[p.start[0]][p.start[1]];
  const at = (Q: QTable) => maxQ(Q[key(...p.start)]);
  const rows = seeds.map((seed) => {
    const cfg = { alpha: 0.1, gamma: p.gamma, epsilon: 0.1, episodes: 300, maxStepsPerEpisode: 200, start: p.start, seed };
    const counted = dynaQ(m, cfg, 20, undefined, 0, true);
    const untried = Object.entries(counted.Q).flatMap(([k, q]) => {
      const [r, c] = k.split(",").map(Number);
      if (m.cells[r][c].terminal) return [];
      const all = ACTIONS.filter((a) => q[a] === 0);
      return all.length === ACTIONS.length ? [] : all.map((a) => `${k}:${a}`);
    });
    return { seed, q: at(qLearning(m, cfg).Q), last: at(dynaQ(m, cfg, 20).Q), counted: at(counted.Q), untried };
  });
  return { truth, rows };
}

export const SLIPPERY_Q0 = [0, 0.5, 1] as const;

export interface OptimisticRow {
  seed: number;
  /** the counted model's start value after 300 episodes, one per starting value in SLIPPERY_Q0 */
  values: number[];
  /** real visits to row 1, column 2 (the top route's second cell), one per starting value */
  topVisits: number[];
  /** moves at visited non-terminal cells still at their starting value, so never updated, one per starting value */
  untried: number[];
}

function slipperySetup() {
  const p = MDP_PRESETS.stochastic;
  const m = parseGrid(p.layout, p.rewards, { gamma: p.gamma, pIntended: p.pIntended, stepReward: p.stepReward });
  const V = valueIteration(m, 1e-10, 5000).at(-1)!.V;
  const truth = V[p.start[0]][p.start[1]];
  const cfg = (seed: number) => ({ alpha: 0.1, gamma: p.gamma, epsilon: 0.1, episodes: 300, maxStepsPerEpisode: 200, start: p.start, seed });
  return { m, truth, cfg, V };
}

/** The counted Dyna-Q model (20 planning steps) in the stochastic preset with every move starting at q0 instead of 0. */
export function optimisticModels(seeds: readonly number[] = [1, 2, 3, 4, 5], q0s: readonly number[] = SLIPPERY_Q0): { truth: number; topRange: [number, number]; rows: OptimisticRow[] } {
  const { m, truth, cfg, V } = slipperySetup();
  const top = V[0].filter((_, c) => !m.cells[0][c].terminal && !m.cells[0][c].wall);
  const rows = seeds.map((seed) => {
    const runs = q0s.map((q0) => dynaQ(m, cfg(seed), 20, undefined, 0, true, { q0, trace: true }));
    return {
      seed,
      values: runs.map((r) => r.startValues!.at(-1)!),
      topVisits: runs.map((r) => r.episodes.reduce((n, e) => n + e.trajectory.filter(([y, x]) => y === 0 && x === 1).length, 0)),
      untried: runs.map((r, i) => {
        const visited = new Set(r.episodes.flatMap((e) => e.trajectory.map(([y, x]) => key(y, x))));
        return [...visited].filter((k) => {
          const [y, x] = k.split(",").map(Number);
          return !m.cells[y][x].terminal;
        }).reduce((n, k) => n + ACTIONS.filter((a) => r.Q[k][a] === q0s[i]).length, 0);
      }),
    };
  });
  return { truth, topRange: [Math.min(...top), Math.max(...top)], rows };
}

export type SlipperyCurveKey = "q" | "last" | "counted" | "optimistic";
export const SLIPPERY_CURVE_KEYS: readonly SlipperyCurveKey[] = ["q", "last", "counted", "optimistic"];

/** The start value's error |V̂ − V| averaged over seeds, every `every` episodes: Q-learning, Dyna-Q with each model, and the counted model started at 1. */
export function slipperyCurves(seeds: readonly number[] = [1, 2, 3, 4, 5], every = 5): ({ episode: number } & Record<SlipperyCurveKey, number>)[] {
  const { m, truth, cfg } = slipperySetup();
  const traces: Record<SlipperyCurveKey, number[][]> = { q: [], last: [], counted: [], optimistic: [] };
  for (const seed of seeds) {
    traces.q.push(dynaQ(m, cfg(seed), 0, undefined, 0, false, { trace: true }).startValues!);
    traces.last.push(dynaQ(m, cfg(seed), 20, undefined, 0, false, { trace: true }).startValues!);
    traces.counted.push(dynaQ(m, cfg(seed), 20, undefined, 0, true, { trace: true }).startValues!);
    traces.optimistic.push(dynaQ(m, cfg(seed), 20, undefined, 0, true, { q0: 1, trace: true }).startValues!);
  }
  const out: ({ episode: number } & Record<SlipperyCurveKey, number>)[] = [];
  for (let ep = every - 1; ep < traces.q[0].length; ep += every) {
    const mean = (k: SlipperyCurveKey) => traces[k].reduce((s, tr) => s + Math.abs(tr[ep] - truth), 0) / seeds.length;
    out.push({ episode: ep + 1, q: mean("q"), last: mean("last"), counted: mean("counted"), optimistic: mean("optimistic") });
  }
  return out;
}

/** The counted Dyna-Q model's start value in the stochastic preset after 300 episodes, for one seed, planning count and starting value. */
export function slipperyStart(seed: number, planning: number, q0 = 0): number {
  const { m, cfg } = slipperySetup();
  return dynaQ(m, cfg(seed), planning, undefined, 0, true, { q0, trace: true }).startValues!.at(-1)!;
}

export type ExploreKey = "counted" | "optimistic" | "bonus05" | "bonus10";
export const EXPLORE_METHODS: { key: ExploreKey; q0?: number; beta?: number }[] = [{ key: "counted" }, { key: "optimistic", q0: 1 }, { key: "bonus05", beta: 0.05 }, { key: "bonus10", beta: 0.1 }];

export interface ExploreCell {
  /** the learned start value, max Q at the start */
  value: number;
  /** the true value at the start of the learned greedy policy, from policy evaluation */
  policyValue: number;
}

export interface ExploreRow {
  seed: number;
  cells: Record<ExploreKey, ExploreCell>;
}

/** The true start value in the stochastic preset (value iteration). */
export function slipperyTruth(): number {
  return slipperySetup().truth;
}

/** The greedy policy of a Q table (ties go to the first action in N, E, S, W order). */
export function qGreedyPolicy(m: GridMDP, Q: QTable): Policy {
  return m.cells.map((row, r) => row.map((cell, c) => (cell.wall || cell.terminal ? null : ACTIONS.reduce((b, a) => (Q[key(r, c)][a] > Q[key(r, c)][b] ? a : b), ACTIONS[0]))));
}

/** One seed of the exploration comparison: the counted Dyna-Q model as it is, started at 1, and with a count-based bonus β/√n in planning. */
export function exploreRow(seed: number): ExploreRow {
  const { m, cfg } = slipperySetup();
  const start = MDP_PRESETS.stochastic.start;
  const cells = {} as Record<ExploreKey, ExploreCell>;
  for (const meth of EXPLORE_METHODS) {
    const r = dynaQ(m, cfg(seed), 20, undefined, 0, true, { q0: meth.q0, beta: meth.beta, trace: true });
    cells[meth.key] = { value: r.startValues!.at(-1)!, policyValue: policyEvaluation(m, qGreedyPolicy(m, r.Q), 1e-10, 5000).V[start[0]][start[1]] };
  }
  return { seed, cells };
}

/** How many rows put each method's value within 0.02 of the truth, and how many give a greedy policy whose true value is within 0.001 of the best. */
export function exploreSummary(truth: number, rows: ExploreRow[]): Record<ExploreKey, { close: number; best: number }> {
  return Object.fromEntries(EXPLORE_METHODS.map(({ key: k }) => [k, { close: rows.filter((r) => Math.abs(r.cells[k].value - truth) < 0.02).length, best: rows.filter((r) => Math.abs(r.cells[k].policyValue - truth) < 0.001).length }])) as Record<ExploreKey, { close: number; best: number }>;
}
