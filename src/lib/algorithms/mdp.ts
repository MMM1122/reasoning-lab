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
