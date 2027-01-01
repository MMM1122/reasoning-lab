/**
 * Explicit estimation search (after Thayer and Ruml, "Bounded suboptimal search: a direct approach using
 * inadmissible estimates", IJCAI 2011), against weighted A* and A*ε, on 4-connected grids where cost and distance
 * differ.
 *
 * Every node carries g, an admissible h (for the bound), an inadmissible cost-to-go estimate ĥ and a distance-to-go
 * estimate d̂ (steps left). With w the suboptimality bound, f = g + h and f̂ = g + ĥ, EES keeps three views of one open
 * list and expands
 *   best_d̂ (least d̂ among nodes with f̂ ≤ w·min f̂)   if f̂(best_d̂) ≤ w·min f,
 *   else best_f̂ (least f̂)                           if f̂(best_f̂) ≤ w·min f,
 *   else best_f (least f).
 * A goal is returned when it is selected for expansion, so its cost g = f̂ ≤ w·min f ≤ w·C*.
 * A*ε expands the least d̂ among nodes with f ≤ w·min f; weighted A* the least g + w·h. EES and A*ε reopen a closed
 * node when a cheaper path to it is found; weighted A* does not, as is usual (its bound still holds because h is
 * consistent, which a unit test checks). Ties go to the lower cell index.
 *
 * Our estimates are fixed formulas, not the online-corrected estimates of the paper: on "life" grids (entering row y
 * costs y + 1) h charges the rows that must be crossed plus 1 per column, ĥ charges the columns at the cheaper of the
 * two rows' costs; on "random" grids (entering a cell costs 1–9) h = Manhattan × 1 and ĥ = Manhattan × 5. d̂ is the
 * Manhattan distance in both.
 */
import { mulberry32 } from "@/lib/random/rng";

export const EES_SIZE = 24;
export const EES_SEED = 160000;
export const EES_DENSITY = 0.2;

export type EesDomain = "life" | "random";
export const EES_DOMAINS: EesDomain[] = ["life", "random"];

export interface EesGrid {
  size: number;
  wall: boolean[];
  /** cost of entering each cell */
  cost: number[];
  start: number;
  goal: number;
  domain: EesDomain;
}

function connected(size: number, wall: boolean[], a: number, b: number): boolean {
  const seen = new Uint8Array(size * size);
  const stack = [a];
  seen[a] = 1;
  while (stack.length) {
    const u = stack.pop()!;
    if (u === b) return true;
    for (const v of neighbours(size, u)) if (!wall[v] && !seen[v]) {
      seen[v] = 1;
      stack.push(v);
    }
  }
  return false;
}

export function neighbours(size: number, u: number): number[] {
  const x = u % size;
  const y = Math.floor(u / size);
  const out: number[] = [];
  if (y > 0) out.push(u - size);
  if (x + 1 < size) out.push(u + 1);
  if (y + 1 < size) out.push(u + size);
  if (x > 0) out.push(u - 1);
  return out;
}

export function eesGrid(domain: EesDomain, s: number, size = EES_SIZE): EesGrid {
  for (let attempt = 0; ; attempt++) {
    const rng = mulberry32(EES_SEED + (domain === "life" ? 0 : 50000) + 1000 * attempt + s);
    const wall = Array.from({ length: size * size }, () => rng() < EES_DENSITY);
    const cost = Array.from({ length: size * size }, (_, i) => (domain === "life" ? Math.floor(i / size) + 1 : 1 + Math.floor(rng() * 9)));
    const start = Math.floor(rng() * size) * size;
    const goal = Math.floor(rng() * size) * size + size - 1;
    wall[start] = false;
    wall[goal] = false;
    if (connected(size, wall, start, goal)) return { size, wall, cost, start, goal, domain };
  }
}

export interface Estimates {
  h: number;
  hHat: number;
  dHat: number;
}

export function estimates(g: EesGrid, u: number): Estimates {
  const n = g.size;
  const [x, y] = [u % n, Math.floor(u / n)];
  const [gx, gy] = [g.goal % n, Math.floor(g.goal / n)];
  const dx = Math.abs(x - gx);
  const dy = Math.abs(y - gy);
  if (g.domain === "random") return { h: dx + dy, hHat: 5 * (dx + dy), dHat: dx + dy };
  // life: entering row r costs r + 1; every row between y and gy (exclusive of y) must be entered at least once
  let vertical = 0;
  for (let r = Math.min(y, gy); r <= Math.max(y, gy); r++) if (r !== y) vertical += r + 1;
  return { h: vertical + dx, hHat: vertical + dx * (Math.min(y, gy) + 1), dHat: dx + dy };
}

export type EesAlgo = "wastar" | "aeps" | "ees";
export const EES_ALGOS: EesAlgo[] = ["wastar", "aeps", "ees"];

export interface EesEvent {
  node: number;
  /** which of EES's three choices fired, or the algorithm's single rule */
  rule: "d" | "fhat" | "f" | "wa" | "focal";
  minF: number;
  g: number;
}

export interface EesResult {
  cost: number;
  expansions: number;
  /** distinct cells expanded; expansions − distinct are re-expansions */
  distinct: number;
  path: number[];
  events: EesEvent[];
  expanded: number[];
}

interface Node {
  id: number;
  g: number;
  e: Estimates;
}

export interface Candidate {
  id: number;
  g: number;
  h: number;
  hHat: number;
  dHat: number;
}

/** the node an algorithm takes from an open list, and which rule chose it; ties go to the lower id */
export function pick(open: Candidate[], algo: EesAlgo, w: number): { id: number; rule: EesEvent["rule"]; minF: number } {
  const argmin = (key: (c: Candidate) => number, filter?: (c: Candidate) => boolean) => {
    let best: Candidate | null = null;
    let bk = Infinity;
    for (const c of open) {
      if (filter && !filter(c)) continue;
      const k = key(c);
      if (best === null || k < bk - 1e-9 || (Math.abs(k - bk) <= 1e-9 && c.id < best.id)) {
        bk = k;
        best = c;
      }
    }
    return best!;
  };
  const f = (c: Candidate) => c.g + c.h;
  const fh = (c: Candidate) => c.g + c.hHat;
  const minF = f(argmin(f));
  if (algo === "wastar") return { id: argmin((c) => c.g + w * c.h).id, rule: "wa", minF };
  if (algo === "aeps") return { id: argmin((c) => c.dHat, (c) => f(c) <= w * minF + 1e-9).id, rule: "focal", minF };
  const bestFh = argmin(fh);
  const minFh = fh(bestFh);
  const bestD = argmin((c) => c.dHat, (c) => fh(c) <= w * minFh + 1e-9);
  if (fh(bestD) <= w * minF + 1e-9) return { id: bestD.id, rule: "d", minF };
  if (minFh <= w * minF + 1e-9) return { id: bestFh.id, rule: "fhat", minF };
  return { id: argmin(f).id, rule: "f", minF };
}

/** A*, weighted A*, A*ε or EES with bound w (A* is weighted A* with w = 1) */
export function eesSearch(grid: EesGrid, algo: EesAlgo, w: number, record = false): EesResult {
  const N = grid.size * grid.size;
  const g = new Float64Array(N).fill(Infinity);
  const parent = new Int32Array(N).fill(-1);
  const inOpen = new Uint8Array(N);
  const closed = new Uint8Array(N);
  const reopen = algo !== "wastar";
  const est: (Estimates | null)[] = Array(N).fill(null);
  const open: number[] = [];
  const events: EesEvent[] = [];
  const expanded: number[] = [];
  const E = (u: number) => (est[u] ??= estimates(grid, u));
  g[grid.start] = 0;
  open.push(grid.start);
  inOpen[grid.start] = 1;
  let expansions = 0;
  while (open.length) {
    const cands = open.map((v) => {
      const e = E(v);
      return { id: v, g: g[v], h: e.h, hHat: e.hHat, dHat: e.dHat };
    });
    const { id: u, rule, minF } = pick(cands, algo, w);
    open.splice(open.indexOf(u), 1);
    inOpen[u] = 0;
    if (record) events.push({ node: u, rule, minF, g: g[u] });
    if (u === grid.goal) {
      const path: number[] = [];
      for (let v = u; v !== -1; v = parent[v]) path.push(v);
      path.reverse();
      // with reopening, an ancestor may have been improved after the goal's g was set, so the
      // path the parent pointers now trace can be cheaper than g(goal): report the path's own cost
      let cost = 0;
      for (let i = 1; i < path.length; i++) cost += grid.cost[path[i]];
      return { cost, expansions, distinct: closed.reduce((a, b) => a + b, 0), path, events, expanded };
    }
    expansions++;
    closed[u] = 1;
    if (record) expanded.push(u);
    for (const v of neighbours(grid.size, u)) {
      if (grid.wall[v] || (closed[v] && !reopen)) continue;
      const ng = g[u] + grid.cost[v];
      if (ng < g[v] - 1e-9) {
        g[v] = ng;
        parent[v] = u;
        if (!inOpen[v]) {
          open.push(v);
          inOpen[v] = 1;
        }
      }
    }
  }
  return { cost: Infinity, expansions, distinct: closed.reduce((a, b) => a + b, 0), path: [], events, expanded };
}

export const EES_BOUNDS = [1.2, 1.5, 2, 3];
export const EES_PROBLEMS = 100;

export interface EesRow {
  domain: EesDomain;
  w: number;
  algo: EesAlgo;
  /** mean expansions, mean cost / optimal, worst cost / optimal (three decimals) */
  expansions: number;
  ratio: number;
  worst: number;
  /** share of expansions that re-expand a cell reopened by a cheaper path */
  reexpanded: number;
  /** expansions of A* (the same for every algorithm and bound, repeated for reading) */
  astar: number;
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;

export function eesRows(problems = EES_PROBLEMS): EesRow[] {
  const rows: EesRow[] = [];
  for (const domain of EES_DOMAINS) {
    const grids = Array.from({ length: problems }, (_, s) => eesGrid(domain, s));
    const opt = grids.map((gr) => eesSearch(gr, "wastar", 1));
    const astar = r3(opt.reduce((a, r) => a + r.expansions, 0) / problems);
    for (const w of EES_BOUNDS)
      for (const algo of EES_ALGOS) {
        let ex = 0;
        let ratio = 0;
        let worst = 0;
        let distinct = 0;
        grids.forEach((gr, i) => {
          const r = eesSearch(gr, algo, w);
          ex += r.expansions;
          distinct += r.distinct;
          ratio += r.cost / opt[i].cost;
          worst = Math.max(worst, r.cost / opt[i].cost);
        });
        rows.push({ domain, w, algo, expansions: r3(ex / problems), ratio: r3(ratio / problems), worst: r3(worst), reexpanded: r3((ex - distinct) / ex), astar });
      }
  }
  return rows;
}
