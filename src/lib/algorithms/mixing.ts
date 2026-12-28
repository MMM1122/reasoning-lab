/**
 * Mixing of lazy random walks. On a graph, the simple random walk moves to a uniformly random neighbour; the lazy
 * walk first stays put with probability 1/2, which removes periodicity (a walk on an even cycle would otherwise
 * alternate between two halves forever). The stationary distribution is proportional to degree. The distance to
 * stationarity after t steps is d(t) = max over starts x of the total-variation distance ½ Σ_y |Pᵗ(x, y) − π(y)|,
 * and the mixing time is the first t with d(t) ≤ 1/4. The spectral gap is 1 − λ₂, where λ₂ is the second-largest
 * eigenvalue of P (all eigenvalues of a lazy walk are in [0, 1]); the relaxation time is 1 / gap. For a reversible
 * chain the standard bounds are (t_rel − 1) ln 2 ≤ t_mix ≤ t_rel ln(4 / π_min).
 */

export type Family = "path" | "cycle" | "complete";
export const FAMILIES: Family[] = ["path", "cycle", "complete"];

export function neighbours(family: Family, n: number): number[][] {
  return Array.from({ length: n }, (_, i) => {
    if (family === "complete") return Array.from({ length: n }, (_, j) => j).filter((j) => j !== i);
    if (family === "cycle") return [...new Set([(i + n - 1) % n, (i + 1) % n])].filter((j) => j !== i);
    return [i - 1, i + 1].filter((j) => j >= 0 && j < n);
  });
}

/** Lazy walk transition matrix. */
export function lazyMatrix(family: Family, n: number): number[][] {
  const nb = neighbours(family, n);
  return nb.map((ns, i) => Array.from({ length: n }, (_, j) => (j === i ? 0.5 : ns.includes(j) ? 0.5 / ns.length : 0)));
}

export function stationaryOf(family: Family, n: number): number[] {
  const deg = neighbours(family, n).map((ns) => ns.length);
  const total = deg.reduce((a, b) => a + b, 0);
  return deg.map((d) => d / total);
}

const stepDist = (P: number[][], mu: number[]) => P[0].map((_, j) => mu.reduce((s, m, i) => s + m * P[i][j], 0));
export const tv = (a: number[], b: number[]) => 0.5 * a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0);

export interface MixRun {
  /** d(t) for t = 0..T */
  distance: number[];
  /** the start that is furthest from stationarity at each t */
  worst: number[];
  /** the distribution from the worst start at each t (kept for the display) */
  dists: number[][];
  tMix: number | null;
}

export const MIX_EPS = 0.25;

/** d(t) from every start until it reaches eps (or maxT), keeping the worst start's distribution. */
export function mixRun(family: Family, n: number, maxT = 5000, keepUntil = maxT, eps = MIX_EPS): MixRun {
  const P = lazyMatrix(family, n);
  const pi = stationaryOf(family, n);
  let mus: number[][] = Array.from({ length: n }, (_, x) => Array.from({ length: n }, (_, y) => (x === y ? 1 : 0)));
  const distance: number[] = [];
  const worst: number[] = [];
  const dists: number[][] = [];
  let tMix: number | null = null;
  for (let t = 0; t <= maxT; t++) {
    let best = -1,
      arg = 0;
    mus.forEach((mu, x) => {
      const d = tv(mu, pi);
      if (d > best + 1e-15) {
        best = d;
        arg = x;
      }
    });
    distance.push(best);
    worst.push(arg);
    if (t <= keepUntil) dists.push(mus[arg]);
    if (best <= eps && tMix === null) {
      tMix = t;
      if (t >= keepUntil) break;
    }
    if (tMix !== null && t >= keepUntil) break;
    mus = mus.map((mu) => stepDist(P, mu));
  }
  return { distance, worst, dists, tMix };
}

/** Eigenvalues of a reversible chain via the symmetric matrix D^½ P D^−½ and cyclic Jacobi rotations, sorted descending. */
export function eigenvalues(P: number[][], pi: number[]): number[] {
  const n = P.length;
  const A = P.map((row, i) => row.map((p, j) => (Math.sqrt(pi[i]) * p) / Math.sqrt(pi[j])));
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] * A[i][j];
    if (off < 1e-22) break;
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(A[p][q]) < 1e-300) continue;
        const theta = (A[q][q] - A[p][p]) / (2 * A[p][q]);
        const tt = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(tt * tt + 1),
          s = tt * c;
        for (let k = 0; k < n; k++) {
          const akp = A[k][p],
            akq = A[k][q];
          A[k][p] = c * akp - s * akq;
          A[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = A[p][k],
            aqk = A[q][k];
          A[p][k] = c * apk - s * aqk;
          A[q][k] = s * apk + c * aqk;
        }
      }
  }
  return A.map((row, i) => row[i]).sort((a, b) => b - a);
}

export function spectralGap(family: Family, n: number): number {
  const ev = eigenvalues(lazyMatrix(family, n), stationaryOf(family, n));
  return 1 - ev[1];
}

export const MIX_SIZES = [4, 8, 16, 32];

export interface MixRow {
  family: Family;
  n: number;
  tMix: number;
  tRel: number;
  lower: number;
  upper: number;
}

const r2 = (x: number) => Math.round(x * 100) / 100;

export function mixRow(family: Family, n: number): MixRow {
  const tRel = 1 / spectralGap(family, n);
  const piMin = Math.min(...stationaryOf(family, n));
  return { family, n, tMix: mixRun(family, n, 20000, 0).tMix!, tRel: r2(tRel), lower: r2((tRel - 1) * Math.LN2), upper: r2(tRel * Math.log(4 / piMin)) };
}
