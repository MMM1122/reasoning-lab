/**
 * LAO* (Hansen and Zilberstein, "LAO*: A heuristic search algorithm that finds solutions with loops", Artificial
 * Intelligence 129, 2001) on the MDP gridworld, against value iteration over every state and RTDP (rtdp.ts).
 *
 * The problem is the lab's: maximise discounted reward from one start state, with rewards for entering terminal
 * cells and a step reward. Values start at an admissible heuristic H ≥ V* (rtdpInitValues: "distance" or "loose").
 * LAO* keeps an explicit graph of expanded states. Following the current greedy (marked) action from the start
 * through expanded states gives the best partial solution graph; its unexpanded non-terminal states are its tips.
 *   LAO* (the paper's first version): expand the first tip found depth-first; collect Z = that state and every
 *     expanded state that reaches it through marked actions; run value iteration on Z (in place, in a fixed order)
 *     until no value changes by more than LAO_EPS; repeat.
 *   Improved LAO* (the paper's second version): traverse the best solution graph depth-first, expand every tip met,
 *     and back up each visited state once in postorder; repeat.
 * When the best solution graph has no tips, both run value iteration on its states; if that changes a marked action
 * so that a tip appears, search resumes, and they stop once a sweep over a tipless solution graph changes no value by
 * more than LAO_EPS. Ties between actions go to N, E, S, W order.
 */
import { mulberry32 } from "@/lib/random/rng";
import { ACTIONS, parseGrid, qValue, transitions, type Action, type GridMDP, type Values } from "./mdp";
import { rtdp, rtdpGrid, rtdpInitValues, rtdpOptimal, rtdpStates, settledIndex, type RtdpGrid, type RtdpInit } from "./rtdp";

export const LAO_EPS = 1e-4;
export const LAO_SIZE = 16;
export const LAO_SEED = 170000;
export const LAO_DENSITY = 0.2;
export type LaoAlgo = "lao" | "ilao";

export type LaoSet = "room" | "near" | "far";
export const LAO_NEAR = 6;

/** fewest moves from (r, c) to every cell, through non-terminal cells, ignoring slips */
function movesFrom(m: GridMDP, r0: number, c0: number): number[][] {
  const d = m.cells.map((row) => row.map(() => Infinity));
  d[r0][c0] = 0;
  const q: [number, number][] = [[r0, c0]];
  for (let k = 0; k < q.length; k++) {
    const [r, c] = q[k];
    if (m.cells[r][c].terminal) continue;
    for (const [dr, dc] of [[-1, 0], [0, 1], [1, 0], [0, -1]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nc >= 0 && nr < m.rows && nc < m.cols && !m.cells[nr][nc].wall && d[nr][nc] === Infinity) {
        d[nr][nc] = d[r][c] + 1;
        q.push([nr, nc]);
      }
    }
  }
  return d;
}

/**
 * A seeded 16 × 16 grid with 20% walls, a goal G (+1) and a pit P (−1); γ 0.95, intended move 0.8, step −0.04.
 * "far": start in the bottom-left corner, goal in the top-right 4 × 4 corner. "near": start anywhere, goal exactly
 * LAO_NEAR moves away (ignoring slips), so most of the grid is irrelevant to the start. The goal must be reachable
 * from the start without entering the pit.
 */
export function laoGrid(set: "near" | "far", s: number): RtdpGrid {
  const n = LAO_SIZE;
  for (let attempt = 0; ; attempt++) {
    const rng = mulberry32(LAO_SEED + (set === "near" ? 50000 : 0) + 1000 * attempt + s);
    const rows: string[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => (rng() < LAO_DENSITY ? "#" : ".")));
    const start: [number, number] = set === "far" ? [n - 1, 0] : [Math.floor(rng() * n), Math.floor(rng() * n)];
    rows[start[0]][start[1]] = ".";
    const pr = Math.floor(rng() * n);
    const pc = Math.floor(rng() * n);
    const pick = rng();
    const free = parseGrid(rows.map((r) => r.join("")), {});
    const d = movesFrom(free, start[0], start[1]);
    const goals: [number, number][] = [];
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) {
        if (d[r][c] === Infinity || (r === start[0] && c === start[1])) continue;
        if (set === "far" ? r < 4 && c >= n - 4 : d[r][c] === LAO_NEAR) goals.push([r, c]);
      }
    if (!goals.length) continue;
    const [gr, gc] = goals[Math.floor(pick * goals.length)];
    if ((pr === gr && pc === gc) || (pr === start[0] && pc === start[1])) continue;
    rows[gr][gc] = "G";
    rows[pr][pc] = "P";
    const m = parseGrid(rows.map((r) => r.join("")), { G: 1, P: -1 }, { gamma: 0.95, pIntended: 0.8, stepReward: -0.04 });
    if (movesFrom(m, start[0], start[1])[gr][gc] === Infinity) continue;
    return { m, start };
  }
}

export interface LaoEvent {
  /** "expand": LAO* expanded one tip and ran value iteration on its ancestors; "pass": one depth-first pass of
   * improved LAO*; "converge": value iteration on a tipless solution graph */
  kind: "expand" | "pass" | "converge";
  /** states expanded in this event */
  added: number[];
  /** total backups so far */
  backups: number;
  /** V(start) after the event */
  startValue: number;
  /** expanded states so far */
  expanded: number;
  /** when recorded: the best solution graph after the event, as [state, marked action] pairs, and its tips */
  graph?: [number, Action][];
  tips?: number[];
}

export interface LaoResult {
  V: Values;
  /** V(start) after every backup, starting with H(start) */
  startTrace: number[];
  /** the state each backup updated, in order */
  cells: number[];
  /** expanded states, in order of expansion */
  order: number[];
  events: LaoEvent[];
  /** states of the final best solution graph */
  solution: number[];
  backups: number;
}

function best(m: GridMDP, V: Values, r: number, c: number): { a: Action; v: number } {
  let a: Action = "N";
  let v = -Infinity;
  for (const x of ACTIONS) {
    const q = qValue(m, V, r, c, x);
    if (q > v + 1e-12) {
      v = q;
      a = x;
    }
  }
  return { a, v };
}

export function lao(g: RtdpGrid, init: RtdpInit, algo: LaoAlgo, record = false, maxBackups = 2_000_000): LaoResult {
  const { m, start } = g;
  const cols = m.cols;
  const V = rtdpInitValues(m, init);
  const rc = (i: number): [number, number] => [Math.floor(i / cols), i % cols];
  const isTerm = (i: number) => m.cells[Math.floor(i / cols)][i % cols].terminal;
  const expanded = new Set<number>();
  const order: number[] = [];
  const startTrace = [V[start[0]][start[1]]];
  const cells: number[] = [];
  const events: LaoEvent[] = [];
  const s0 = start[0] * cols + start[1];
  let backups = 0;
  const marked = new Map<number, Action>();
  const backup = (i: number) => {
    const [r, c] = rc(i);
    const b = best(m, V, r, c);
    const change = Math.abs(b.v - V[r][c]);
    V[r][c] = b.v;
    marked.set(i, b.a);
    backups++;
    cells.push(i);
    startTrace.push(V[start[0]][start[1]]);
    return change;
  };
  const succ = (i: number) => {
    const [r, c] = rc(i);
    return transitions(m, r, c, marked.get(i) ?? best(m, V, r, c).a).map((o) => o.r * cols + o.c);
  };
  /** the best solution graph: states in DFS preorder, and its tips */
  const solutionGraph = () => {
    const seen = new Set<number>();
    const states: number[] = [];
    const tips: number[] = [];
    const visit = (i: number) => {
      if (seen.has(i) || isTerm(i)) return;
      seen.add(i);
      if (!expanded.has(i)) {
        tips.push(i);
        return;
      }
      states.push(i);
      for (const j of succ(i)) visit(j);
    };
    visit(s0);
    return { states, tips };
  };
  const vi = (states: number[]) => {
    for (let sweep = 0; backups < maxBackups; sweep++) {
      let delta = 0;
      for (const i of states) delta = Math.max(delta, backup(i));
      if (delta <= LAO_EPS) return sweep;
    }
    return Infinity;
  };
  const pushEvent = (e: LaoEvent) => {
    if (record) {
      const sg = solutionGraph();
      e.graph = sg.states.map((i) => [i, marked.get(i) ?? "N"]);
      e.tips = sg.tips;
    }
    events.push(e);
  };
  const expand = (i: number) => {
    expanded.add(i);
    order.push(i);
  };
  while (backups < maxBackups) {
    const { tips } = solutionGraph();
    if (tips.length === 0) {
      // convergence test: value iteration on the solution graph; stop if its first sweep changes nothing by more
      // than LAO_EPS and the graph still has no tips
      const sweeps = vi(solutionGraph().states);
      pushEvent({ kind: "converge", added: [], backups, startValue: V[start[0]][start[1]], expanded: expanded.size });
      if (sweeps === 0 && solutionGraph().tips.length === 0) break;
      continue;
    }
    if (algo === "lao") {
      const t = tips[0];
      expand(t);
      // Z: t and every expanded state that reaches t through marked actions
      const Z = new Set([t]);
      for (let grew = true; grew; ) {
        grew = false;
        for (const i of expanded) if (!Z.has(i) && succ(i).some((j) => Z.has(j))) {
          Z.add(i);
          grew = true;
        }
      }
      vi(order.filter((i) => Z.has(i)).reverse());
      pushEvent({ kind: "expand", added: [t], backups, startValue: V[start[0]][start[1]], expanded: expanded.size });
    } else {
      // one depth-first pass: expand every tip met, back up each state once in postorder
      const seen = new Set<number>();
      const post: number[] = [];
      const visit = (i: number) => {
        if (seen.has(i) || isTerm(i)) return;
        seen.add(i);
        if (!expanded.has(i)) {
          expand(i);
          added.push(i);
        } else for (const j of succ(i)) visit(j);
        post.push(i);
      };
      const added: number[] = [];
      visit(s0);
      for (const i of post) backup(i);
      pushEvent({ kind: "pass", added, backups, startValue: V[start[0]][start[1]], expanded: expanded.size });
    }
  }
  const { states } = solutionGraph();
  return { V, startTrace, cells, order, events, solution: states, backups };
}

export interface LaoCell {
  /** backups until V(start) stays within RTDP_TOL of V*(start); null if never */
  settle: number | null;
  /** distinct states backed up by then */
  touched: number | null;
  /** backups and expanded (or backed-up) states at termination */
  total: number;
  states: number;
  /** V(start) at termination */
  final: number;
}

export type LaoMethod = "vi" | "rtdp" | "lao" | "ilao";
export const LAO_METHODS: LaoMethod[] = ["vi", "rtdp", "lao", "ilao"];
export const LAO_INITS: RtdpInit[] = ["distance", "loose"];
export const LAO_PROBLEMS = 30;
export const LAO_RTDP_SEEDS = 10;
export const LAO_RTDP_TRIALS = 2000;

function touchedBy(cells: number[], k: number): number {
  return new Set(cells.slice(0, k)).size;
}

/** one method on one grid and heuristic */
export function laoCell(g: RtdpGrid, init: RtdpInit, method: LaoMethod, vStar: number, seed = 0): LaoCell {
  const { m, start } = g;
  if (method === "vi") {
    const states = rtdpStates(m);
    const V = rtdpInitValues(m, init);
    const trace = [V[start[0]][start[1]]];
    const cells: number[] = [];
    for (let sweep = 0; sweep < 5000; sweep++) {
      const nv = V.map((row) => [...row]);
      let delta = 0;
      for (const [r, c] of states) {
        nv[r][c] = Math.max(...ACTIONS.map((a) => qValue(m, V, r, c, a)));
        delta = Math.max(delta, Math.abs(nv[r][c] - V[r][c]));
      }
      for (const [r, c] of states) {
        V[r][c] = nv[r][c];
        cells.push(r * m.cols + c);
        trace.push(V[start[0]][start[1]]);
      }
      if (delta <= LAO_EPS) break;
    }
    const k = settledIndex(trace, vStar);
    return { settle: k, touched: k === null ? null : touchedBy(cells, k), total: cells.length, states: states.length, final: trace[trace.length - 1] };
  }
  if (method === "rtdp") {
    const run = rtdp(g, init, seed, LAO_RTDP_TRIALS, false);
    const k = settledIndex(run.startTrace, vStar);
    return { settle: k, touched: k === null ? null : touchedBy(run.cells, k), total: run.cells.length, states: new Set(run.cells).size, final: run.startTrace[run.startTrace.length - 1] };
  }
  const r = lao(g, init, method);
  const k = settledIndex(r.startTrace, vStar);
  return { settle: k, touched: k === null ? null : touchedBy(r.cells, k), total: r.backups, states: r.order.length, final: r.startTrace[r.startTrace.length - 1] };
}

export interface LaoRow {
  set: LaoSet;
  init: RtdpInit;
  method: LaoMethod;
  /** mean backups until V(start) settles within RTDP_TOL, over runs that settled */
  settle: number;
  /** mean distinct states backed up by then */
  touched: number;
  /** runs that settled / runs */
  settled: number;
  runs: number;
  /** mean non-terminal states in the grid, for scale */
  states: number;
  /** mean backups at termination */
  total: number;
  /** mean |V(start) − V*(start)| at termination */
  finalError: number;
}

const r1 = (x: number) => Math.round(x * 10) / 10;
const r4 = (x: number) => Math.round(x * 10000) / 10000;

export function laoSetGrids(set: LaoSet, problems = LAO_PROBLEMS): RtdpGrid[] {
  return set === "room" ? [rtdpGrid("room")] : Array.from({ length: problems }, (_, s) => laoGrid(set, s));
}

export const LAO_SETS: LaoSet[] = ["room", "near", "far"];

export function laoRows(problems = LAO_PROBLEMS): LaoRow[] {
  const rows: LaoRow[] = [];
  for (const set of LAO_SETS) {
    const grids = laoSetGrids(set, problems);
    const vStars = grids.map((g) => rtdpOptimal(g.m)[g.start[0]][g.start[1]]);
    for (const init of LAO_INITS)
      for (const method of LAO_METHODS) {
        let settle = 0, touched = 0, settled = 0, runs = 0, err = 0, states = 0, total = 0;
        grids.forEach((g, gi) => {
          const seeds = method === "rtdp" ? LAO_RTDP_SEEDS : 1;
          states += rtdpStates(g.m).length;
          for (let s = 0; s < seeds; s++) {
            const cell = laoCell(g, init, method, vStars[gi], LAO_SEED + 100000 + 1000 * gi + s + 1);
            runs++;
            total += cell.total;
            err += Math.abs(cell.final - vStars[gi]);
            if (cell.settle !== null) {
              settled++;
              settle += cell.settle;
              touched += cell.touched!;
            }
          }
        });
        rows.push({ set, init, method, settle: r1(settle / Math.max(1, settled)), touched: r1(touched / Math.max(1, settled)), settled, runs, states: r1(states / grids.length), total: r1(total / runs), finalError: r4(err / runs) });
      }
  }
  return rows;
}
