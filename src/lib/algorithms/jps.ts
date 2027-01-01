/**
 * Jump point search (Harabor and Grastien, 2011) on an 8-connected grid with uniform costs: a straight step costs 1,
 * a diagonal step √2, and a diagonal step is allowed only when both cells it passes between are free (no corner
 * cutting). On such grids many optimal paths are the same moves in different orders. Jump point search keeps one of
 * them: from each expanded cell it only continues in the directions an optimal path could need (pruning), and instead
 * of adding every cell along a direction to the open list it "jumps" along it until it reaches the goal, a dead end,
 * or a cell with a forced neighbour, a cell that an optimal path might have to turn at. Only those jump points enter
 * the open list. This is the variant for grids without corner cutting; its jump and pruning rules follow the common
 * open-source formulation. A* with the octile-distance heuristic, on the same map, is the reference: both return
 * optimal paths, so their costs must agree (a unit test checks this on thousands of maps).
 */
import { MinHeap } from "./heap";
import { mulberry32 } from "../random/rng";

export const JPS_SIZE = 32;
export const JPS_DENSITIES = [0, 0.1, 0.2, 0.3];
export const JPS_MAPS = 100;
export const JPS_SEED = 42000;
const SQRT2 = Math.SQRT2;

export interface GridMap {
  w: number;
  h: number;
  /** 1 = blocked, row-major (index = row·w + column) */
  blocked: Uint8Array;
  start: number;
  goal: number;
}

/** Map m (0-based) at obstacle density index di: seed JPS_SEED + 1000·di + m + 1; start top-left, goal bottom-right, both kept free. */
export function randomMap(di: number, m: number, size = JPS_SIZE): GridMap {
  const rng = mulberry32(JPS_SEED + 1000 * di + m + 1);
  const blocked = new Uint8Array(size * size);
  for (let i = 0; i < blocked.length; i++) blocked[i] = rng() < JPS_DENSITIES[di] ? 1 : 0;
  const start = 0;
  const goal = size * size - 1;
  blocked[start] = 0;
  blocked[goal] = 0;
  return { w: size, h: size, blocked, start, goal };
}

/** Parse rows of "." (free), "#" (blocked), "S" and "G". */
export function parseMap(rows: string[]): GridMap {
  const h = rows.length;
  const w = rows[0].length;
  const blocked = new Uint8Array(w * h);
  let start = 0;
  let goal = 0;
  rows.forEach((row, r) =>
    [...row].forEach((ch, c) => {
      const i = r * w + c;
      if (ch === "#") blocked[i] = 1;
      if (ch === "S") start = i;
      if (ch === "G") goal = i;
    }),
  );
  return { w, h, blocked, start, goal };
}

export const octile = (map: GridMap, a: number, b: number) => {
  const dx = Math.abs((a % map.w) - (b % map.w));
  const dy = Math.abs(Math.floor(a / map.w) - Math.floor(b / map.w));
  return Math.max(dx, dy) + (SQRT2 - 1) * Math.min(dx, dy);
};

/** Is (x, y) on the map and free? Every call is one cell test, counted in tests.n. */
const tester = (map: GridMap, tests: { n: number }) => (x: number, y: number) => {
  tests.n++;
  return x >= 0 && y >= 0 && x < map.w && y < map.h && !map.blocked[y * map.w + x];
};

export interface SearchResult {
  /** path cost, Infinity if the goal is unreachable */
  cost: number;
  /** cells of the path from start to goal (consecutive cells are neighbours) */
  path: number[];
  /** nodes taken off the open list and expanded */
  expanded: number;
  /** pushes onto the open list */
  generated: number;
  /** cell tests: every time either search asks whether a cell is free (neighbour checks, corner checks, jump steps, forced-neighbour checks) */
  tests: number;
  /** cells a jump stepped onto (jump point search only) */
  stepped: number;
  /** expansion order, and for jump point search the cells each expansion's jumps stepped over */
  order: number[];
  sweeps: number[][];
  /** jump points found (jump point search only) */
  jumpPoints: number[];
}

interface Entry {
  i: number;
  f: number;
  g: number;
}
/** smaller f first; among equal f, larger g (deeper) first; then the lower cell index */
const cmp = (a: Entry, b: Entry) => a.f - b.f || b.g - a.g || a.i - b.i;
const EPS = 1e-9;

/** Walk parent pointers from goal to start, filling in the cells of straight and diagonal segments. */
function unwind(map: GridMap, parent: Int32Array, goal: number): number[] {
  const nodes: number[] = [];
  for (let i = goal; i !== -1; i = parent[i]) nodes.push(i);
  nodes.reverse();
  const path = [nodes[0]];
  for (let k = 1; k < nodes.length; k++) {
    let x = nodes[k - 1] % map.w;
    let y = Math.floor(nodes[k - 1] / map.w);
    const tx = nodes[k] % map.w;
    const ty = Math.floor(nodes[k] / map.w);
    const dx = Math.sign(tx - x);
    const dy = Math.sign(ty - y);
    while (x !== tx || y !== ty) {
      x += dx;
      y += dy;
      path.push(y * map.w + x);
    }
  }
  return path;
}

/** A* with the octile heuristic, 8 moves, no corner cutting. */
export function astarGrid(map: GridMap): SearchResult {
  const n = map.w * map.h;
  const g = new Float64Array(n).fill(Infinity);
  const parent = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const open = new MinHeap<Entry>(cmp);
  const res: SearchResult = { cost: Infinity, path: [], expanded: 0, generated: 1, tests: 0, stepped: 0, order: [], sweeps: [], jumpPoints: [] };
  const counter = { n: 0 };
  const free = tester(map, counter);
  g[map.start] = 0;
  open.push({ i: map.start, f: octile(map, map.start, map.goal), g: 0 });
  while (open.size) {
    const e = open.pop()!;
    if (closed[e.i] || e.g > g[e.i] + EPS) continue;
    closed[e.i] = 1;
    res.expanded++;
    res.order.push(e.i);
    if (e.i === map.goal) {
      res.cost = g[e.i];
      res.path = unwind(map, parent, e.i);
      res.tests = counter.n;
      return res;
    }
    const x = e.i % map.w;
    const y = Math.floor(e.i / map.w);
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        if (!free(x + dx, y + dy)) continue;
        if (dx && dy && !(free(x + dx, y) && free(x, y + dy))) continue;
        const j = (y + dy) * map.w + x + dx;
        const ng = e.g + (dx && dy ? SQRT2 : 1);
        if (ng < g[j] - EPS) {
          g[j] = ng;
          parent[j] = e.i;
          open.push({ i: j, f: ng + octile(map, j, map.goal), g: ng });
          res.generated++;
        }
      }
  }
  res.tests = counter.n;
  return res;
}

/** Jump point search on the same moves, costs and heuristic. */
export function jps(map: GridMap): SearchResult {
  const n = map.w * map.h;
  const g = new Float64Array(n).fill(Infinity);
  const parent = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const open = new MinHeap<Entry>(cmp);
  const res: SearchResult = { cost: Infinity, path: [], expanded: 0, generated: 1, tests: 0, stepped: 0, order: [], sweeps: [], jumpPoints: [] };
  const counter = { n: 0 };
  const free = tester(map, counter);
  const goalX = map.goal % map.w;
  const goalY = Math.floor(map.goal / map.w);
  let sweep: number[] = [];

  const jump = (x: number, y: number, px: number, py: number): number => {
    const dx = x - px;
    const dy = y - py;
    if (!free(x, y)) return -1;
    res.stepped++;
    sweep.push(y * map.w + x);
    if (x === goalX && y === goalY) return y * map.w + x;
    if (dx && dy) {
      // a diagonal move stops where a straight jump from here would find something
      if (jump(x + dx, y, x, y) !== -1 || jump(x, y + dy, x, y) !== -1) return y * map.w + x;
    } else if (dx) {
      if ((free(x, y - 1) && !free(x - dx, y - 1)) || (free(x, y + 1) && !free(x - dx, y + 1))) return y * map.w + x;
    } else if ((free(x - 1, y) && !free(x - 1, y - dy)) || (free(x + 1, y) && !free(x + 1, y - dy))) return y * map.w + x;
    if (free(x + dx, y) && free(x, y + dy)) return jump(x + dx, y + dy, x, y);
    return -1;
  };

  /** directions an optimal path through cell i, arrived at from its parent, could continue in */
  const neighbours = (i: number): [number, number][] => {
    const x = i % map.w;
    const y = Math.floor(i / map.w);
    const out: [number, number][] = [];
    const p = parent[i];
    if (p === -1) {
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          if (!free(x + dx, y + dy)) continue;
          if (dx && dy && !(free(x + dx, y) && free(x, y + dy))) continue;
          out.push([x + dx, y + dy]);
        }
      return out;
    }
    const dx = Math.sign(x - (p % map.w));
    const dy = Math.sign(y - Math.floor(p / map.w));
    if (dx && dy) {
      if (free(x, y + dy)) out.push([x, y + dy]);
      if (free(x + dx, y)) out.push([x + dx, y]);
      if (free(x, y + dy) && free(x + dx, y)) out.push([x + dx, y + dy]);
    } else if (dx) {
      const next = free(x + dx, y);
      const up = free(x, y - 1);
      const down = free(x, y + 1);
      if (next) {
        out.push([x + dx, y]);
        if (up) out.push([x + dx, y - 1]);
        if (down) out.push([x + dx, y + 1]);
      }
      if (up) out.push([x, y - 1]);
      if (down) out.push([x, y + 1]);
    } else {
      const next = free(x, y + dy);
      const left = free(x - 1, y);
      const right = free(x + 1, y);
      if (next) {
        out.push([x, y + dy]);
        if (left) out.push([x - 1, y + dy]);
        if (right) out.push([x + 1, y + dy]);
      }
      if (left) out.push([x - 1, y]);
      if (right) out.push([x + 1, y]);
    }
    return out;
  };

  g[map.start] = 0;
  open.push({ i: map.start, f: octile(map, map.start, map.goal), g: 0 });
  while (open.size) {
    const e = open.pop()!;
    if (closed[e.i] || e.g > g[e.i] + EPS) continue;
    closed[e.i] = 1;
    res.expanded++;
    res.order.push(e.i);
    sweep = [];
    if (e.i === map.goal) {
      res.sweeps.push(sweep);
      res.cost = g[e.i];
      res.path = unwind(map, parent, e.i);
      res.tests = counter.n;
      return res;
    }
    const x = e.i % map.w;
    const y = Math.floor(e.i / map.w);
    for (const [nx, ny] of neighbours(e.i)) {
      const j = jump(nx, ny, x, y);
      if (j === -1) continue;
      if (!res.jumpPoints.includes(j)) res.jumpPoints.push(j);
      if (closed[j]) continue;
      const ng = e.g + octile(map, e.i, j);
      if (ng < g[j] - EPS) {
        g[j] = ng;
        parent[j] = e.i;
        open.push({ i: j, f: ng + octile(map, j, map.goal), g: ng });
        res.generated++;
      }
    }
    res.sweeps.push(sweep);
  }
  res.tests = counter.n;
  return res;
}

export interface JpsRow {
  density: number;
  /** maps with a path, of JPS_MAPS */
  reachable: number;
  /** means over reachable maps */
  cost: number;
  astar: { expanded: number; generated: number; tests: number };
  jps: { expanded: number; generated: number; tests: number };
  /** maps (of the reachable) where JPS expanded fewer nodes / made fewer cell tests than A* */
  fewerExpanded: number;
  fewerTests: number;
  /** maps where the two costs differ by more than 1e-9 (must be 0) */
  costMismatch: number;
}

export function jpsRow(di: number, maps = JPS_MAPS): JpsRow {
  const sum = { cost: 0, a: [0, 0, 0], j: [0, 0, 0] };
  let reachable = 0;
  let fewerExpanded = 0;
  let fewerTests = 0;
  let costMismatch = 0;
  for (let m = 0; m < maps; m++) {
    const map = randomMap(di, m);
    const a = astarGrid(map);
    const j = jps(map);
    if (Math.abs(a.cost - j.cost) > 1e-9 && !(a.cost === Infinity && j.cost === Infinity)) costMismatch++;
    if (a.cost === Infinity) continue;
    reachable++;
    sum.cost += a.cost;
    [a.expanded, a.generated, a.tests].forEach((v, k) => (sum.a[k] += v));
    [j.expanded, j.generated, j.tests].forEach((v, k) => (sum.j[k] += v));
    if (j.expanded < a.expanded) fewerExpanded++;
    if (j.tests < a.tests) fewerTests++;
  }
  const mean = (v: number) => (reachable ? v / reachable : 0);
  return {
    density: JPS_DENSITIES[di],
    reachable,
    cost: mean(sum.cost),
    astar: { expanded: mean(sum.a[0]), generated: mean(sum.a[1]), tests: mean(sum.a[2]) },
    jps: { expanded: mean(sum.j[0]), generated: mean(sum.j[1]), tests: mean(sum.j[2]) },
    fewerExpanded,
    fewerTests,
    costMismatch,
  };
}
