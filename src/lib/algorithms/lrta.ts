/**
 * Learning real-time A* (LRTA*) on a 4-connected grid with unit step costs. The agent looks one step ahead: at cell s
 * it scores each open neighbour n by 1 + h(n), raises h(s) to the best score if that is higher, and moves to the best
 * neighbour (ties broken up, right, down, left). h starts as the Manhattan distance, which is admissible, and is kept
 * from one trial to the next, so repeated trials from the same start converge to a shortest path.
 */

export interface LrtaGrid {
  rows: string[]; // "." open, "#" wall, "S" start, "G" goal
}

export interface LrtaTrial {
  path: [number, number][];
  /** cells whose h rose during the trial */
  updates: number;
  reachedGoal: boolean;
}

export interface LrtaRun {
  trials: LrtaTrial[];
  /** h after the last trial, row by row (Infinity on walls) */
  h: number[][];
  optimal: number;
  /** the first trial after which the path length stays at the optimum for the rest of the run, or null */
  settledAt: number | null;
}

const DIRS: [number, number][] = [[-1, 0], [0, 1], [1, 0], [0, -1]];

export function findCell(g: LrtaGrid, ch: string): [number, number] {
  for (let r = 0; r < g.rows.length; r++) {
    const c = g.rows[r].indexOf(ch);
    if (c >= 0) return [r, c];
  }
  throw new Error(`no ${ch}`);
}

export const isOpen = (g: LrtaGrid, r: number, c: number) => r >= 0 && r < g.rows.length && c >= 0 && c < g.rows[0].length && g.rows[r][c] !== "#";

export function neighbours(g: LrtaGrid, r: number, c: number): [number, number][] {
  return DIRS.map(([dr, dc]) => [r + dr, c + dc] as [number, number]).filter(([a, b]) => isOpen(g, a, b));
}

/** Shortest path length by breadth-first search (Infinity if the goal is unreachable). */
export function shortestLength(g: LrtaGrid): number {
  const [sr, sc] = findCell(g, "S");
  const [gr, gc] = findCell(g, "G");
  const dist = new Map<string, number>([[`${sr},${sc}`, 0]]);
  const q: [number, number][] = [[sr, sc]];
  while (q.length) {
    const [r, c] = q.shift()!;
    if (r === gr && c === gc) return dist.get(`${r},${c}`)!;
    for (const [a, b] of neighbours(g, r, c)) if (!dist.has(`${a},${b}`)) {
      dist.set(`${a},${b}`, dist.get(`${r},${c}`)! + 1);
      q.push([a, b]);
    }
  }
  return Infinity;
}

/** One LRTA* step at (r, c): the new h(s) and the neighbour moved to. */
export function lrtaStep(g: LrtaGrid, h: number[][], r: number, c: number): { newH: number; next: [number, number]; scores: { cell: [number, number]; f: number }[] } {
  const scores = neighbours(g, r, c).map((cell) => ({ cell, f: 1 + h[cell[0]][cell[1]] }));
  let best = scores[0];
  for (const s of scores) if (s.f < best.f) best = s;
  return { newH: Math.max(h[r][c], best.f), next: best.cell, scores };
}

export function initialH(g: LrtaGrid): number[][] {
  const [gr, gc] = findCell(g, "G");
  return g.rows.map((row, r) => [...row].map((ch, c) => (ch === "#" ? Infinity : Math.abs(r - gr) + Math.abs(c - gc))));
}

export function runLrta(g: LrtaGrid, trials: number, maxSteps = 2000): LrtaRun {
  const h = initialH(g);
  const [sr, sc] = findCell(g, "S");
  const [gr, gc] = findCell(g, "G");
  const out: LrtaTrial[] = [];
  for (let k = 0; k < trials; k++) {
    let r = sr, c = sc;
    const path: [number, number][] = [[r, c]];
    let updates = 0;
    while (!(r === gr && c === gc) && path.length <= maxSteps) {
      const st = lrtaStep(g, h, r, c);
      if (st.newH > h[r][c]) updates++;
      h[r][c] = st.newH;
      [r, c] = st.next;
      path.push([r, c]);
    }
    out.push({ path, updates, reachedGoal: r === gr && c === gc });
  }
  const optimal = shortestLength(g);
  let settledAt: number | null = null;
  for (let k = out.length - 1; k >= 0 && out[k].path.length - 1 === optimal; k--) settledAt = k + 1;
  return { trials: out, h, optimal, settledAt };
}

export const LRTA_GRIDS = {
  open: { rows: ["..........", "..........", "..S.......", "..........", ".......G..", ".........."] },
  cup: { rows: ["..........", ".######...", ".#....#...", ".#.S..#.G.", ".#....#...", ".#....#...", ".........."] },
  spiral: { rows: ["...........", ".#########.", ".#.......#.", ".#.#####.#.", ".#.#S..#.#.", ".#.#...#.#G", ".#.##.##.#.", ".#.......#.", ".#######.#.", "...........", "..........."] },
} satisfies Record<string, LrtaGrid>;
export type LrtaPreset = keyof typeof LRTA_GRIDS;
export const LRTA_TRIALS = 12;
