/**
 * Gridworld Markov decision processes: value iteration, policy evaluation, policy iteration.
 *
 * Reward convention (stated explicitly in the UI):
 *   R(s, a, s') = stepReward + cellReward(s')
 * Terminal cells are absorbing: once entered, the episode ends and V(terminal) = 0.
 * Their payoff is the cellReward collected on the transition INTO them.
 * Moving into a wall or off the grid leaves the agent in place (it still pays stepReward + cellReward(s)).
 */

export type Action = "N" | "E" | "S" | "W";
export const ACTIONS: Action[] = ["N", "E", "S", "W"];
export const ARROW: Record<Action, string> = { N: "↑", E: "→", S: "↓", W: "←" };
const DELTA: Record<Action, [number, number]> = { N: [-1, 0], E: [0, 1], S: [1, 0], W: [0, -1] };
const PERP: Record<Action, [Action, Action]> = { N: ["W", "E"], S: ["E", "W"], E: ["N", "S"], W: ["S", "N"] };

export interface MDPCell {
  wall: boolean;
  terminal: boolean;
  reward: number;
}

export interface GridMDP {
  rows: number;
  cols: number;
  cells: MDPCell[][];
  gamma: number;
  /** probability the intended move happens; the rest splits equally between the two perpendicular moves */
  pIntended: number;
  stepReward: number;
}

export type Values = number[][];
export type Policy = (Action | null)[][];

export const isState = (m: GridMDP, r: number, c: number) => r >= 0 && c >= 0 && r < m.rows && c < m.cols && !m.cells[r][c].wall;

function move(m: GridMDP, r: number, c: number, a: Action): [number, number] {
  const [dr, dc] = DELTA[a];
  const nr = r + dr,
    nc = c + dc;
  return isState(m, nr, nc) ? [nr, nc] : [r, c];
}

export interface Outcome {
  r: number;
  c: number;
  p: number;
  reward: number;
}

/** P(s'|s,a) with associated rewards, merged by destination. */
export function transitions(m: GridMDP, r: number, c: number, a: Action): Outcome[] {
  const side = (1 - m.pIntended) / 2;
  const raw: [Action, number][] = [
    [a, m.pIntended],
    [PERP[a][0], side],
    [PERP[a][1], side],
  ];
  const out: Outcome[] = [];
  for (const [dir, p] of raw) {
    if (p <= 0) continue;
    const [nr, nc] = move(m, r, c, dir);
    const reward = m.stepReward + m.cells[nr][nc].reward;
    const ex = out.find((o) => o.r === nr && o.c === nc);
    if (ex) ex.p += p;
    else out.push({ r: nr, c: nc, p, reward });
  }
  return out;
}

export const zeros = (m: GridMDP): Values => Array.from({ length: m.rows }, () => Array(m.cols).fill(0));

/** Q(s,a) = Σ_{s'} P(s'|s,a) [R(s,a,s') + γ V(s')] */
export function qValue(m: GridMDP, V: Values, r: number, c: number, a: Action): number {
  let q = 0;
  for (const o of transitions(m, r, c, a)) q += o.p * (o.reward + m.gamma * V[o.r][o.c]);
  return q;
}

export interface BackupDetail {
  action: Action;
  terms: { to: [number, number]; p: number; reward: number; vNext: number; contribution: number }[];
  q: number;
}

export function bellmanDetail(m: GridMDP, V: Values, r: number, c: number): BackupDetail[] {
  return ACTIONS.map((a) => {
    const terms = transitions(m, r, c, a).map((o) => ({
      to: [o.r, o.c] as [number, number],
      p: o.p,
      reward: o.reward,
      vNext: V[o.r][o.c],
      contribution: o.p * (o.reward + m.gamma * V[o.r][o.c]),
    }));
    return { action: a, terms, q: terms.reduce((s, t) => s + t.contribution, 0) };
  });
}

export function greedyPolicy(m: GridMDP, V: Values): Policy {
  return m.cells.map((row, r) =>
    row.map((cell, c) => {
      if (cell.wall || cell.terminal) return null;
      let best: Action = "N",
        bq = -Infinity;
      for (const a of ACTIONS) {
        const q = qValue(m, V, r, c, a);
        if (q > bq + 1e-12) {
          bq = q;
          best = a;
        }
      }
      return best;
    }),
  );
}

export interface VIIteration {
  k: number;
  V: Values;
  delta: number;
  policy: Policy;
}

/** Synchronous value iteration: V_{k+1}(s) = max_a Σ P(s'|s,a)[R + γ V_k(s')]. */
export function valueIteration(m: GridMDP, theta = 1e-4, maxIter = 500): VIIteration[] {
  let V = zeros(m);
  const its: VIIteration[] = [{ k: 0, V, delta: Infinity, policy: greedyPolicy(m, V) }];
  for (let k = 1; k <= maxIter; k++) {
    const nv = zeros(m);
    let delta = 0;
    for (let r = 0; r < m.rows; r++)
      for (let c = 0; c < m.cols; c++) {
        const cell = m.cells[r][c];
        if (cell.wall || cell.terminal) continue;
        nv[r][c] = Math.max(...ACTIONS.map((a) => qValue(m, V, r, c, a)));
        delta = Math.max(delta, Math.abs(nv[r][c] - V[r][c]));
      }
    V = nv;
    its.push({ k, V, delta, policy: greedyPolicy(m, V) });
    if (delta < theta) break;
  }
  return its;
}

/** Iterative policy evaluation: V^π_{k+1}(s) = Σ P(s'|s,π(s))[R + γ V^π_k(s')]. */
export function policyEvaluation(m: GridMDP, pi: Policy, theta = 1e-6, maxIter = 1000, V0?: Values): { V: Values; sweeps: number; deltas: number[] } {
  let V = V0 ? V0.map((r) => r.slice()) : zeros(m);
  const deltas: number[] = [];
  let sweeps = 0;
  for (; sweeps < maxIter; ) {
    const nv = zeros(m);
    let delta = 0;
    for (let r = 0; r < m.rows; r++)
      for (let c = 0; c < m.cols; c++) {
        const a = pi[r][c];
        if (!a) continue;
        nv[r][c] = qValue(m, V, r, c, a);
        delta = Math.max(delta, Math.abs(nv[r][c] - V[r][c]));
      }
    V = nv;
    sweeps++;
    deltas.push(delta);
    if (delta < theta) break;
  }
  return { V, sweeps, deltas };
}

export interface PIIteration {
  k: number;
  policy: Policy;
  V: Values;
  evalSweeps: number;
  changed: number;
}

export function policyIteration(m: GridMDP, maxIter = 50): PIIteration[] {
  let pi: Policy = m.cells.map((row) => row.map((cell) => (cell.wall || cell.terminal ? null : "N")));
  const out: PIIteration[] = [];
  let V = zeros(m);
  for (let k = 0; k < maxIter; k++) {
    const ev = policyEvaluation(m, pi, 1e-8, 2000, V);
    V = ev.V;
    const improved: Policy = pi.map((row, r) =>
      row.map((a, c) => {
        if (!a) return null;
        // keep current action unless another is strictly better (prevents tie flip-flop)
        let best = a,
          bq = qValue(m, V, r, c, a);
        for (const b of ACTIONS) {
          const q = qValue(m, V, r, c, b);
          if (q > bq + 1e-9) {
            bq = q;
            best = b;
          }
        }
        return best;
      }),
    );
    let changed = 0;
    for (let r = 0; r < m.rows; r++) for (let c = 0; c < m.cols; c++) if (improved[r][c] !== pi[r][c]) changed++;
    out.push({ k, policy: pi, V, evalSweeps: ev.sweeps, changed });
    pi = improved;
    if (!changed) break;
  }
  return out;
}

/** The Bellman residual max_s |max_a Q(s, a) − V(s)|: how far V is from satisfying the optimality equation. */
export function bellmanResidual(m: GridMDP, V: Values): number {
  let res = 0;
  for (let r = 0; r < m.rows; r++)
    for (let c = 0; c < m.cols; c++) {
      const cell = m.cells[r][c];
      if (cell.wall || cell.terminal) continue;
      res = Math.max(res, Math.abs(Math.max(...ACTIONS.map((a) => qValue(m, V, r, c, a))) - V[r][c]));
    }
  return res;
}

/**
 * In-place (Gauss–Seidel) value iteration: one sweep visits the states row by row, left to right ("forward"; or
 * from the bottom-right corner back, "backward"), and each backup reads the newest values, including ones already
 * updated earlier in the same sweep.
 */
export function valueIterationInPlace(m: GridMDP, theta = 1e-4, maxIter = 500, order: "forward" | "backward" = "forward"): VIIteration[] {
  const cells: [number, number][] = [];
  for (let r = 0; r < m.rows; r++) for (let c = 0; c < m.cols; c++) if (!m.cells[r][c].wall && !m.cells[r][c].terminal) cells.push([r, c]);
  if (order === "backward") cells.reverse();
  let V = zeros(m);
  const its: VIIteration[] = [{ k: 0, V, delta: Infinity, policy: greedyPolicy(m, V) }];
  for (let k = 1; k <= maxIter; k++) {
    V = V.map((row) => row.slice());
    let delta = 0;
    for (const [r, c] of cells) {
      const v = Math.max(...ACTIONS.map((a) => qValue(m, V, r, c, a)));
      delta = Math.max(delta, Math.abs(v - V[r][c]));
      V[r][c] = v;
    }
    its.push({ k, V, delta, policy: greedyPolicy(m, V) });
    if (delta < theta) break;
  }
  return its;
}

export interface MPIResult {
  V: Values;
  policy: Policy;
  /** improvement steps, each a full max over actions at every state */
  rounds: number;
  /** evaluation sweeps after each improvement's own backup, summed over rounds */
  evalSweeps: number;
  /** single-action backups: |A| per state per improvement, 1 per state per evaluation sweep */
  backups: number;
}

/**
 * Modified policy iteration: make the policy greedy for V (that backup is one value-iteration sweep), then apply
 * k − 1 more evaluation sweeps of that policy; stop when the Bellman residual is below theta. k = 1 is value
 * iteration; k = Infinity evaluates each policy until its sweeps change V by less than theta / 10, as policy
 * iteration does.
 */
export function modifiedPolicyIteration(m: GridMDP, k: number, theta = 1e-6, maxRounds = 5000): MPIResult {
  let V = zeros(m);
  const nStates = m.cells.flat().filter((c) => !c.wall && !c.terminal).length;
  let rounds = 0,
    evalSweeps = 0;
  let policy = greedyPolicy(m, V);
  for (; rounds < maxRounds; ) {
    policy = greedyPolicy(m, V);
    const TV = V.map((row, r) => row.map((v, c) => (policy[r][c] ? qValue(m, V, r, c, policy[r][c]!) : v)));
    rounds++;
    const res = Math.max(0, ...TV.flatMap((row, r) => row.map((v, c) => (policy[r][c] ? Math.abs(v - V[r][c]) : 0))));
    V = TV;
    if (res < theta) break;
    for (let j = 1; j < k; j++) {
      const ev = policyEvaluation(m, policy, 0, 1, V);
      V = ev.V;
      evalSweeps++;
      if (!Number.isFinite(k) && ev.deltas[0] < theta / 10) break;
    }
  }
  return { V, policy, rounds, evalSweeps, backups: rounds * nStates * ACTIONS.length + evalSweeps * nStates };
}

/* ---------------- Presets ---------------- */

export function parseGrid(layout: string[], rewards: Record<string, number>, opts: Partial<Pick<GridMDP, "gamma" | "pIntended" | "stepReward">> = {}): GridMDP {
  const rows = layout.length,
    cols = layout[0].length;
  const cells: MDPCell[][] = layout.map((line) =>
    line.split("").map((ch) => {
      if (ch === "#") return { wall: true, terminal: false, reward: 0 };
      if (ch in rewards) return { wall: false, terminal: ch === ch.toUpperCase() && ch !== ".", reward: rewards[ch] };
      return { wall: false, terminal: false, reward: 0 };
    }),
  );
  return { rows, cols, cells, gamma: opts.gamma ?? 0.9, pIntended: opts.pIntended ?? 0.8, stepReward: opts.stepReward ?? 0 };
}

/** Uppercase letters = terminal cells; lowercase = non-terminal reward cells; # = wall. */
export const MDP_PRESETS: Record<string, { layout: string[]; rewards: Record<string, number>; gamma: number; pIntended: number; stepReward: number; start: [number, number] }> = {
  classic: { layout: ["...G", ".#.P", "...."], rewards: { G: 1, P: -1 }, gamma: 0.9, pIntended: 0.8, stepReward: -0.04, start: [2, 0] },
  shortVsLong: { layout: ["S.......L", ".........", "........."], rewards: { S: 1, L: 10 }, gamma: 0.9, pIntended: 1, stepReward: 0, start: [1, 2] },
  riskyShortcut: { layout: [".......", ".PPPPP.", "......G"], rewards: { P: -10, G: 10 }, gamma: 0.95, pIntended: 0.8, stepReward: -0.1, start: [2, 0] },
  safeDetour: { layout: [".......", ".......", ".PPPPP.", "......G"], rewards: { P: -10, G: 10 }, gamma: 0.95, pIntended: 0.8, stepReward: -0.1, start: [3, 0] },
  discount: { layout: ["A....B"], rewards: { A: 1, B: 10 }, gamma: 0.5, pIntended: 1, stepReward: 0, start: [0, 1] },
  stochastic: { layout: ["....G", ".##..", "....P"], rewards: { G: 1, P: -1 }, gamma: 0.95, pIntended: 0.6, stepReward: -0.02, start: [2, 0] },
};

export function presetMDP(name: keyof typeof MDP_PRESETS): GridMDP {
  const p = MDP_PRESETS[name];
  return parseGrid(p.layout, p.rewards, { gamma: p.gamma, pIntended: p.pIntended, stepReward: p.stepReward });
}

export const MPI_KS = [1, 2, 5, 10, 20, Infinity] as const;

export interface SweepCostReport {
  states: number;
  /** sweeps until the largest change is below theta, and the largest error against a tightly converged reference */
  vi: { sync: ViCost; forward: ViCost; backward: ViCost };
  mpi: (MPIResult & { k: number; error: number })[];
  /** prioritised value iteration, run to the same theta */
  pvi: PrioritizedVIResult & { error: number };
  gamma: number;
  theta: number;
}

export interface ViCost {
  sweeps: number;
  error: number;
  /** the largest change in each sweep, from the first */
  deltas: number[];
}

/** Value iteration (synchronous and in place, both orders) and modified policy iteration for each k, on one MDP. */
export function sweepCosts(m: GridMDP, theta = 1e-6): SweepCostReport {
  const ref = valueIteration(m, 1e-12, 100000).at(-1)!.V;
  const err = (V: Values) => Math.max(0, ...V.flatMap((row, r) => row.map((v, c) => Math.abs(v - ref[r][c]))));
  const run = (its: VIIteration[]): ViCost => ({ sweeps: its.length - 1, error: err(its.at(-1)!.V), deltas: its.slice(1).map((x) => x.delta) });
  const pvi = prioritizedValueIteration(m, theta);
  return {
    states: m.cells.flat().filter((c) => !c.wall && !c.terminal).length,
    vi: { sync: run(valueIteration(m, theta, 100000)), forward: run(valueIterationInPlace(m, theta, 100000)), backward: run(valueIterationInPlace(m, theta, 100000, "backward")) },
    mpi: MPI_KS.map((k) => {
      const r = modifiedPolicyIteration(m, k, theta);
      return { ...r, k, error: err(r.V) };
    }),
    pvi: { ...pvi, error: err(pvi.V) },
    gamma: m.gamma,
    theta,
  };
}

export interface PrioritizedVIResult {
  V: Values;
  /** state updates, each setting V(s) to max_a Q(s, a) */
  updates: number;
  /** single-action backups, counting both the updates and the residual checks that keep the priorities current */
  backups: number;
}

/**
 * Prioritised value iteration: always back up the state whose Bellman residual |max_a Q(s, a) − V(s)| is largest,
 * then recompute the residuals of the states that can move into it. Stops when every residual is below theta.
 * The residual checks are real work and are counted: each costs |A| backups, like an update.
 */
export function prioritizedValueIteration(m: GridMDP, theta = 1e-6, maxUpdates = 1_000_000): PrioritizedVIResult {
  const V = zeros(m);
  const states: [number, number][] = [];
  for (let r = 0; r < m.rows; r++) for (let c = 0; c < m.cols; c++) if (!m.cells[r][c].wall && !m.cells[r][c].terminal) states.push([r, c]);
  const id = (r: number, c: number) => r * m.cols + c;
  const preds = new Map<number, [number, number][]>();
  for (const [r, c] of states)
    for (const a of ACTIONS)
      for (const o of transitions(m, r, c, a)) {
        const k = id(o.r, o.c);
        const list = preds.get(k) ?? [];
        if (!list.some(([pr, pc]) => pr === r && pc === c)) list.push([r, c]);
        preds.set(k, list);
      }
  const best = (r: number, c: number) => Math.max(...ACTIONS.map((a) => qValue(m, V, r, c, a)));
  const res = new Map<number, number>();
  let backups = 0;
  for (const [r, c] of states) {
    res.set(id(r, c), Math.abs(best(r, c) - V[r][c]));
    backups += ACTIONS.length;
  }
  let updates = 0;
  while (updates < maxUpdates) {
    let top: [number, number] | null = null,
      topRes = -1;
    for (const [r, c] of states) {
      const x = res.get(id(r, c))!;
      if (x > topRes) {
        topRes = x;
        top = [r, c];
      }
    }
    if (!top || topRes < theta) break;
    const [r, c] = top;
    V[r][c] = best(r, c);
    updates++;
    backups += ACTIONS.length;
    res.set(id(r, c), 0);
    for (const [pr, pc] of preds.get(id(r, c)) ?? []) {
      res.set(id(pr, pc), Math.abs(best(pr, pc) - V[pr][pc]));
      backups += ACTIONS.length;
    }
  }
  return { V, updates, backups };
}

/* ---------------- Finite horizon ---------------- */

export interface HorizonStep {
  /** steps left */
  k: number;
  /** V_k: the best expected return with k steps left (V_0 = 0) */
  V: Values;
  /** the best action with k steps left, greedy on V_{k−1}; null where every action ties (nothing reachable matters yet) */
  policy: Policy;
  /** states whose best action with k steps left is not the infinite-horizon one (ties count as different) */
  differ: number;
}

/** Greedy on V, but null where all actions tie. */
function strictGreedy(m: GridMDP, V: Values): Policy {
  return m.cells.map((row, r) =>
    row.map((cell, c) => {
      if (cell.wall || cell.terminal) return null;
      const qs = ACTIONS.map((a) => qValue(m, V, r, c, a));
      const hi = Math.max(...qs);
      if (hi - Math.min(...qs) < 1e-12) return null;
      return ACTIONS[qs.findIndex((q) => q > hi - 1e-12)];
    }),
  );
}

/**
 * With k steps left, the agent maximises the expected (discounted) reward of its next k transitions, and nothing after.
 * V_k is exactly value iteration's k-th iterate from V_0 = 0, and the best action with k steps left is greedy on V_{k−1},
 * so the optimal policy depends on the time left as well as the state.
 */
export function finiteHorizon(m: GridMDP, H: number): { steps: HorizonStep[]; infinite: Policy; settledAt: number | null } {
  const vi = valueIteration(m, 1e-9, 2000);
  const infinite = greedyPolicy(m, vi[vi.length - 1].V);
  const steps: HorizonStep[] = [];
  let prev = zeros(m);
  for (let k = 1; k <= H; k++) {
    const policy = strictGreedy(m, prev);
    const V = zeros(m);
    for (let r = 0; r < m.rows; r++)
      for (let c = 0; c < m.cols; c++) {
        const cell = m.cells[r][c];
        if (cell.wall || cell.terminal) continue;
        V[r][c] = Math.max(...ACTIONS.map((a) => qValue(m, prev, r, c, a)));
      }
    let differ = 0;
    for (let r = 0; r < m.rows; r++) for (let c = 0; c < m.cols; c++) if (infinite[r][c] && policy[r][c] !== infinite[r][c]) differ++;
    steps.push({ k, V, policy, differ });
    prev = V;
  }
  let settledAt: number | null = null;
  for (let i = steps.length - 1; i >= 0 && steps[i].differ === 0; i--) settledAt = steps[i].k;
  return { steps, infinite, settledAt };
}
