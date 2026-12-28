import { ACTIONS, transitions, valueIteration, zeros, type Action, type GridMDP, type Policy, type Values } from "./mdp";

/**
 * Solving a finite discounted MDP as a linear program.
 *
 * Value LP (the "primal"):   minimise Σ_s μ(s) V(s)
 *                            subject to V(s) ≥ Σ_{s'} P(s'|s,a) [R(s,a,s') + γ V(s')]   for every state s and action a.
 * Its LP dual (occupancy):   maximise Σ_{s,a} x(s,a) r(s,a),  r(s,a) = Σ_{s'} P(s'|s,a) R(s,a,s')
 *                            subject to Σ_a x(s',a) − γ Σ_{s,a} P(s'|s,a) x(s,a) = μ(s')  for every s',  x ≥ 0.
 * With μ > 0 the value LP's unique solution is V*, and x(s,a) is the expected discounted number of times action a is
 * taken in s when the start state is drawn from μ (scaled by Σμ) and the optimal policy is followed. Terminal states
 * have V = 0 and no variables; walls are not states.
 */

const EPS = 1e-9;

export interface StdResult {
  status: "optimal" | "infeasible" | "unbounded" | "pivot-limit";
  x: number[];
  value: number;
  pivots: { phase1: number; phase2: number };
  /** y with Aᵀy ≤ c at the optimum (shadow prices of the equality rows) */
  duals: number[];
}

/**
 * Two-phase dense simplex for  minimise cᵀx  subject to  A x = b,  x ≥ 0.
 * Rows with b < 0 are negated first; phase one minimises the sum of artificial variables; Bland's rule
 * (smallest index enters, smallest basic index breaks ratio ties) prevents cycling.
 */
export function minimizeStandard(c: number[], A: number[][], b: number[], maxPivots = 50000): StdResult {
  const m = A.length;
  const n = c.length;
  const sign = b.map((v) => (v < 0 ? -1 : 1));
  const width = n + m + 1;
  const T: number[][] = A.map((row, i) => {
    const r = new Array(width).fill(0);
    for (let j = 0; j < n; j++) r[j] = sign[i] * (row[j] ?? 0);
    r[n + i] = 1;
    r[width - 1] = sign[i] * b[i];
    return r;
  });
  const basis = Array.from({ length: m }, (_, i) => n + i);
  const pivots = { phase1: 0, phase2: 0 };

  const pivot = (pr: number, pc: number) => {
    const row = T[pr];
    const pv = row[pc];
    for (let j = 0; j < width; j++) row[j] /= pv;
    for (let i = 0; i < m; i++) {
      if (i === pr) continue;
      const f = T[i][pc];
      if (Math.abs(f) < 1e-15) continue;
      const ri = T[i];
      for (let j = 0; j < width; j++) ri[j] -= f * row[j];
    }
    basis[pr] = pc;
  };

  /** Run simplex with the cost vector `cost` over columns < allowed; returns "optimal" | "unbounded" | "pivot-limit". */
  const run = (cost: number[], allowed: number, phase: "phase1" | "phase2") => {
    while (pivots.phase1 + pivots.phase2 < maxPivots) {
      let enter = -1;
      for (let j = 0; j < allowed; j++) {
        if (basis.includes(j)) continue;
        let d = cost[j];
        for (let i = 0; i < m; i++) d -= cost[basis[i]] * T[i][j];
        if (d < -EPS) {
          enter = j;
          break;
        }
      }
      if (enter < 0) return "optimal" as const;
      let leave = -1;
      let best = Infinity;
      for (let i = 0; i < m; i++) {
        const a = T[i][enter];
        if (a <= EPS) continue;
        const ratio = T[i][width - 1] / a;
        if (ratio < best - EPS || (Math.abs(ratio - best) <= EPS && basis[i] < basis[leave])) {
          best = ratio;
          leave = i;
        }
      }
      if (leave < 0) return "unbounded" as const;
      pivot(leave, enter);
      pivots[phase]++;
    }
    return "pivot-limit" as const;
  };

  const cost1 = Array.from({ length: n + m }, (_, j) => (j < n ? 0 : 1));
  const s1 = run(cost1, n + m, "phase1");
  const empty = (status: StdResult["status"]): StdResult => ({ status, x: [], value: NaN, pivots, duals: [] });
  if (s1 !== "optimal") return empty(s1);
  const infeas = basis.reduce((s, bj, i) => s + (bj >= n ? T[i][width - 1] : 0), 0);
  if (infeas > 1e-7) return empty("infeasible");
  // drive zero-level artificials out of the basis where a real column can replace them
  for (let i = 0; i < m; i++) {
    if (basis[i] < n) continue;
    for (let j = 0; j < n; j++)
      if (!basis.includes(j) && Math.abs(T[i][j]) > EPS) {
        pivot(i, j);
        break;
      }
  }
  const cost2 = Array.from({ length: n + m }, (_, j) => (j < n ? c[j] : 0));
  const s2 = run(cost2, n, "phase2");
  if (s2 !== "optimal") return empty(s2);
  const x = new Array(n).fill(0);
  basis.forEach((bj, i) => {
    if (bj < n) x[bj] = T[i][width - 1];
  });
  // the artificial columns hold B⁻¹ (of the sign-adjusted rows): y = c_Bᵀ B⁻¹
  const duals = Array.from({ length: m }, (_, k) => sign[k] * basis.reduce((s, bj, i) => s + cost2[bj] * T[i][n + k], 0));
  return { status: "optimal", x, value: x.reduce((s, v, j) => s + v * c[j], 0), pivots, duals };
}

/* ---------------- The MDP as an LP ---------------- */

export interface LpState {
  r: number;
  c: number;
}
export const lpStates = (m: GridMDP): LpState[] => m.cells.flatMap((row, r) => row.flatMap((cell, c) => (cell.wall || cell.terminal ? [] : [{ r, c }])));

export type StartWeights = "all" | { r: number; c: number };

export interface MdpLpResult {
  states: LpState[];
  /** values from the value LP (terminal cells 0) */
  V: Values;
  /** occupancy x(s,a) from the occupancy LP, indexed [state][action] */
  x: number[][];
  /** the same occupancies read as the value LP's shadow prices */
  xFromDuals: number[][];
  /** the values read as the occupancy LP's shadow prices */
  VFromDuals: Values;
  primalObjective: number;
  dualObjective: number;
  primalPivots: { phase1: number; phase2: number };
  dualPivots: { phase1: number; phase2: number };
  /** number of constraints and variables of each LP */
  primalSize: { rows: number; cols: number };
  dualSize: { rows: number; cols: number };
  /** slack of every Bellman constraint V(s) − Q(s,a), [state][action] */
  slack: number[][];
  /** actions whose constraint is tight (slack < 1e-7) */
  tight: Action[][];
  /** the policy read from the occupancies: the action with x > 0 (null if the state gets no weight) */
  policy: Policy;
}

function model(m: GridMDP, states: LpState[]) {
  const index = new Map(states.map((s, i) => [`${s.r},${s.c}`, i]));
  // for each (s, a): expected reward and P to nonterminal states
  const sa = states.map((s) =>
    ACTIONS.map((a) => {
      const outs = transitions(m, s.r, s.c, a);
      const reward = outs.reduce((t, o) => t + o.p * o.reward, 0);
      const next = outs.filter((o) => index.has(`${o.r},${o.c}`)).map((o) => ({ j: index.get(`${o.r},${o.c}`)!, p: o.p }));
      return { reward, next };
    }),
  );
  return sa;
}

export function startVector(m: GridMDP, states: LpState[], start: StartWeights): number[] {
  return states.map((s) => (start === "all" ? 1 : s.r === start.r && s.c === start.c ? 1 : 0));
}

export function solveMdpLp(m: GridMDP, start: StartWeights = "all"): MdpLpResult {
  const states = lpStates(m);
  const n = states.length;
  const k = ACTIONS.length;
  const mu = startVector(m, states, start);
  const sa = model(m, states);

  // value LP in standard form: variables V⁺ (n), V⁻ (n), surplus (n·k); one row per (s, a)
  const pc = [...mu, ...mu.map((v) => -v), ...new Array(n * k).fill(0)];
  const pA: number[][] = [];
  const pb: number[] = [];
  states.forEach((_, i) =>
    ACTIONS.forEach((__, a) => {
      const row = new Array(2 * n + n * k).fill(0);
      row[i] += 1;
      row[n + i] -= 1;
      for (const { j, p } of sa[i][a].next) {
        row[j] -= m.gamma * p;
        row[n + j] += m.gamma * p;
      }
      row[2 * n + i * k + a] = -1;
      pA.push(row);
      pb.push(sa[i][a].reward);
    }),
  );
  const primal = minimizeStandard(pc, pA, pb);

  // occupancy LP: variables x(s, a); one row per state; minimise −Σ r x
  const dc = sa.flatMap((row) => row.map((o) => -o.reward));
  const dA: number[][] = states.map(() => new Array(n * k).fill(0));
  states.forEach((_, i) =>
    ACTIONS.forEach((__, a) => {
      dA[i][i * k + a] += 1;
      for (const { j, p } of sa[i][a].next) dA[j][i * k + a] -= m.gamma * p;
    }),
  );
  const dual = minimizeStandard(dc, dA, mu);

  const V = zeros(m);
  const VFromDuals = zeros(m);
  states.forEach((s, i) => {
    V[s.r][s.c] = primal.x[i] - primal.x[n + i];
    VFromDuals[s.r][s.c] = -dual.duals[i];
  });
  const x = states.map((_, i) => ACTIONS.map((__, a) => dual.x[i * k + a]));
  const xFromDuals = states.map((_, i) => ACTIONS.map((__, a) => primal.duals[i * k + a]));
  const slack = states.map((s, i) =>
    ACTIONS.map((_, a) => {
      const q = sa[i][a].reward + m.gamma * sa[i][a].next.reduce((t, { j, p }) => t + p * V[states[j].r][states[j].c], 0);
      return V[s.r][s.c] - q;
    }),
  );
  const tight = slack.map((row) => ACTIONS.filter((_, a) => Math.abs(row[a]) < 1e-7));
  const policy: Policy = m.cells.map((row) => row.map(() => null));
  states.forEach((s, i) => {
    const a = x[i].findIndex((v) => v > 1e-9);
    policy[s.r][s.c] = a >= 0 ? ACTIONS[a] : null;
  });
  return {
    states,
    V,
    x,
    xFromDuals,
    VFromDuals,
    primalObjective: primal.value,
    dualObjective: -dual.value,
    primalPivots: primal.pivots,
    dualPivots: dual.pivots,
    primalSize: { rows: pA.length, cols: pc.length },
    dualSize: { rows: dA.length, cols: dc.length },
    slack,
    tight,
    policy,
  };
}

/** Value iteration to a tight tolerance, for comparison. */
export function viReference(m: GridMDP, theta = 1e-10) {
  const its = valueIteration(m, theta, 100000);
  return { V: its[its.length - 1].V, sweeps: its.length - 1 };
}

export function maxDiff(a: Values, b: Values): number {
  let d = 0;
  for (let r = 0; r < a.length; r++) for (let c = 0; c < a[r].length; c++) d = Math.max(d, Math.abs(a[r][c] - b[r][c]));
  return d;
}

/* ---------------- Comparison table ---------------- */

export const LP_GAMMAS = [0.5, 0.9, 0.99] as const;

export interface LpRow {
  preset: string;
  gamma: number;
  states: number;
  /** constraints of the value LP (one per state and action) */
  constraints: number;
  /** pivots of the value LP and of the visit-count LP (both phases) */
  primalPivots: number;
  dualPivots: number;
  /** synchronous value-iteration sweeps until the largest change is below 10⁻⁶ */
  viSweeps: number;
  /** largest |V_LP − V_VI| against value iteration run to 10⁻¹⁰ */
  diff: number;
}

export function lpRow(preset: string, m: GridMDP): LpRow {
  const r = solveMdpLp(m);
  const vi6 = valueIteration(m, 1e-6, 100000).length - 1;
  return {
    preset,
    gamma: m.gamma,
    states: r.states.length,
    constraints: r.primalSize.rows,
    primalPivots: r.primalPivots.phase1 + r.primalPivots.phase2,
    dualPivots: r.dualPivots.phase1 + r.dualPivots.phase2,
    viSweeps: vi6,
    diff: maxDiff(r.V, viReference(m).V),
  };
}
