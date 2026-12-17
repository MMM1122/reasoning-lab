/**
 * A small dense simplex solver for
 *     maximise cᵀx  subject to  A x ≤ b,  x ≥ 0,  with b ≥ 0,
 * so the origin is feasible and no phase one is needed. Bland's rule (smallest index enters and leaves)
 * prevents cycling. Meant for the few dozen variables and constraints of a landmark cost partitioning.
 */
export interface LPResult {
  status: "optimal" | "unbounded";
  value: number;
  x: number[];
  pivots: number;
}

const EPS = 1e-9;

export function maximize(c: number[], A: number[][], b: number[], maxPivots = 10000): LPResult {
  const m = A.length;
  const n = c.length;
  if (b.some((v) => v < -EPS)) throw new Error("maximize: b must be nonnegative");
  // tableau rows 0..m-1: [A | I | b]; row m: [-c | 0 | 0]
  const width = n + m + 1;
  const T: number[][] = A.map((row, i) => {
    const r = new Array(width).fill(0);
    for (let j = 0; j < n; j++) r[j] = row[j] ?? 0;
    r[n + i] = 1;
    r[width - 1] = b[i];
    return r;
  });
  const obj = new Array(width).fill(0);
  for (let j = 0; j < n; j++) obj[j] = -c[j];
  T.push(obj);
  const basis = Array.from({ length: m }, (_, i) => n + i);
  let pivots = 0;
  while (pivots < maxPivots) {
    let enter = -1;
    for (let j = 0; j < width - 1; j++)
      if (T[m][j] < -EPS) {
        enter = j;
        break;
      }
    if (enter < 0) break;
    let leave = -1;
    let best = Infinity;
    for (let i = 0; i < m; i++) {
      if (T[i][enter] <= EPS) continue;
      const ratio = T[i][width - 1] / T[i][enter];
      if (ratio < best - EPS || (Math.abs(ratio - best) <= EPS && leave >= 0 && basis[i] < basis[leave])) {
        best = ratio;
        leave = i;
      }
    }
    if (leave < 0) return { status: "unbounded", value: Infinity, x: [], pivots };
    const p = T[leave][enter];
    for (let j = 0; j < width; j++) T[leave][j] /= p;
    for (let i = 0; i <= m; i++) {
      if (i === leave || Math.abs(T[i][enter]) <= EPS) continue;
      const f = T[i][enter];
      for (let j = 0; j < width; j++) T[i][j] -= f * T[leave][j];
    }
    basis[leave] = enter;
    pivots++;
  }
  const x = new Array(n).fill(0);
  basis.forEach((v, i) => {
    if (v < n) x[v] = T[i][width - 1];
  });
  return { status: "optimal", value: T[m][width - 1], x, pivots };
}
