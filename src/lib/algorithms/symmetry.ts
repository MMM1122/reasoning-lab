/**
 * Symmetry breaking in constraint satisfaction. Many CSPs have symmetries that map solutions to solutions: an
 * n-queens board can be reflected or rotated (8 symmetries), and in map colouring the colours can be renamed (k!
 * symmetries). Search that ignores them finds every member of each symmetric group separately. Breaking a symmetry
 * adds constraints that keep at least one member of every group, so fewer nodes are searched and the full count can be
 * recovered.
 */

export interface CountResult {
  solutions: number;
  /** consistent assignments made (queens placed, regions coloured) */
  nodes: number;
  /** up to `keep` solutions, in the order found */
  found: number[][];
}

/**
 * Backtracking n-queens, one queen per row, columns tried left to right. With mirror breaking the first row's queen
 * stays in the left half; for odd n a queen in the middle column of row 0 is allowed only if row 1's queen is in the
 * left half (no solution has two queens in the middle column, so this keeps exactly one of each mirror pair).
 */
export function countQueens(n: number, mirror: boolean, keep = 0): CountResult {
  const cols: number[] = [];
  let solutions = 0;
  let nodes = 0;
  const found: number[][] = [];
  const half = Math.floor(n / 2);
  const ok = (r: number, c: number) => cols.every((cc, rr) => cc !== c && Math.abs(cc - c) !== r - rr);
  const allowed = (r: number, c: number) => {
    if (!mirror) return true;
    if (r === 0) return c < half || (n % 2 === 1 && c === half);
    if (r === 1 && n % 2 === 1 && cols[0] === half) return c < half;
    return true;
  };
  const go = (r: number) => {
    if (r === n) {
      solutions++;
      if (found.length < keep) found.push([...cols]);
      return;
    }
    for (let c = 0; c < n; c++) {
      if (!allowed(r, c) || !ok(r, c)) continue;
      nodes++;
      cols.push(c);
      go(r + 1);
      cols.pop();
    }
  };
  go(0);
  return { solutions, nodes, found };
}

/** The 8 symmetries of the square applied to a board given as column per row. */
export function boardImages(cols: number[]): number[][] {
  const n = cols.length;
  const toCells = (b: number[]) => b.map((c, r) => [r, c] as [number, number]);
  const fromCells = (cells: [number, number][]) => {
    const b = Array(n).fill(0);
    for (const [r, c] of cells) b[r] = c;
    return b;
  };
  const maps: ((r: number, c: number) => [number, number])[] = [
    (r, c) => [r, c],
    (r, c) => [c, n - 1 - r],
    (r, c) => [n - 1 - r, n - 1 - c],
    (r, c) => [n - 1 - c, r],
    (r, c) => [r, n - 1 - c],
    (r, c) => [n - 1 - r, c],
    (r, c) => [c, r],
    (r, c) => [n - 1 - c, n - 1 - r],
  ];
  return maps.map((m) => fromCells(toCells(cols).map(([r, c]) => m(r, c))));
}

const lexLess = (a: number[], b: number[]) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
};
/** The lexicographically smallest image: one representative per symmetric group. */
export const canonicalBoard = (cols: number[]) => boardImages(cols).reduce((m, b) => (lexLess(b, m) ? b : m));

/** Distinct solutions up to rotation and reflection, with how many distinct images each has. */
export function distinctQueens(n: number): { boards: number[][]; groupSizes: number[] } {
  const all = countQueens(n, false, Number.MAX_SAFE_INTEGER).found;
  const seen = new Map<string, { board: number[]; size: number }>();
  for (const b of all) {
    const c = canonicalBoard(b);
    const key = c.join(",");
    if (!seen.has(key)) seen.set(key, { board: c, size: new Set(boardImages(c).map((x) => x.join(","))).size });
  }
  const list = [...seen.values()].sort((a, b) => (lexLess(a.board, b.board) ? -1 : 1));
  return { boards: list.map((x) => x.board), groupSizes: list.map((x) => x.size) };
}

export interface MapProblem {
  key: string;
  en: string;
  zh: string;
  regions: string[];
  edges: [string, string][];
}

export const SYM_MAPS: MapProblem[] = [
  {
    key: "australia",
    en: "Australia",
    zh: "澳大利亚",
    regions: ["WA", "NT", "SA", "Q", "NSW", "V", "T"],
    edges: [["WA", "NT"], ["WA", "SA"], ["NT", "SA"], ["NT", "Q"], ["SA", "Q"], ["SA", "NSW"], ["SA", "V"], ["Q", "NSW"], ["NSW", "V"]],
  },
  { key: "cycle6", en: "a ring of six", zh: "六个区域成环", regions: ["R1", "R2", "R3", "R4", "R5", "R6"], edges: [["R1", "R2"], ["R2", "R3"], ["R3", "R4"], ["R4", "R5"], ["R5", "R6"], ["R6", "R1"]] },
  {
    key: "wheel",
    en: "a hub and a ring of five",
    zh: "一个中心加五个区域的环",
    regions: ["H", "S1", "S2", "S3", "S4", "S5"],
    edges: [["H", "S1"], ["H", "S2"], ["H", "S3"], ["H", "S4"], ["H", "S5"], ["S1", "S2"], ["S2", "S3"], ["S3", "S4"], ["S4", "S5"], ["S5", "S1"]],
  },
];

/**
 * Backtracking colouring in the listed region order, colours 0..k−1 tried in order. With value precedence (breaking
 * the renaming of colours) a region may use colour j only if colours 0..j−1 already appear earlier, i.e. at most one
 * colour beyond the largest used so far.
 */
export function countColourings(m: MapProblem, k: number, precedence: boolean, keep = 0): CountResult {
  const idx = new Map(m.regions.map((r, i) => [r, i]));
  const nbrs = m.regions.map(() => [] as number[]);
  for (const [a, b] of m.edges) {
    nbrs[idx.get(a)!].push(idx.get(b)!);
    nbrs[idx.get(b)!].push(idx.get(a)!);
  }
  const col: number[] = [];
  let solutions = 0;
  let nodes = 0;
  const found: number[][] = [];
  const go = (i: number, maxUsed: number) => {
    if (i === m.regions.length) {
      solutions++;
      if (found.length < keep) found.push([...col]);
      return;
    }
    const limit = precedence ? Math.min(k - 1, maxUsed + 1) : k - 1;
    for (let c = 0; c <= limit; c++) {
      if (nbrs[i].some((j) => j < i && col[j] === c)) continue;
      nodes++;
      col.push(c);
      go(i + 1, Math.max(maxUsed, c));
      col.pop();
    }
  };
  go(0, -1);
  return { solutions, nodes, found };
}

/** Number of distinct colours in a colouring. */
export const coloursUsed = (c: number[]) => new Set(c).size;

/** k!/(k − j)!: the renamings that turn one precedence colouring with j colours into all its relabellings. */
export function fallingFactorial(k: number, j: number): number {
  let r = 1;
  for (let i = 0; i < j; i++) r *= k - i;
  return r;
}

export const SYM_QUEENS = [4, 5, 6, 7, 8, 9, 10];
export interface SymRow {
  kind: "queens" | "map";
  key: string;
  size: number;
  solutions: number;
  nodes: number;
  brokenSolutions: number;
  brokenNodes: number;
  distinct: number;
}
export function symTable(): SymRow[] {
  const q = SYM_QUEENS.map((n) => {
    const plain = countQueens(n, false);
    const m = countQueens(n, true);
    return { kind: "queens" as const, key: `queens${n}`, size: n, solutions: plain.solutions, nodes: plain.nodes, brokenSolutions: m.solutions, brokenNodes: m.nodes, distinct: distinctQueens(n).boards.length };
  });
  const maps = SYM_MAPS.flatMap((mp) =>
    [3, 4].map((k) => {
      const plain = countColourings(mp, k, false);
      const p = countColourings(mp, k, true);
      return { kind: "map" as const, key: mp.key, size: k, solutions: plain.solutions, nodes: plain.nodes, brokenSolutions: p.solutions, brokenNodes: p.nodes, distinct: p.solutions };
    }),
  );
  return [...q, ...maps];
}
