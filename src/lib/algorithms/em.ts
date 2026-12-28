/**
 * Expectation–maximisation for a mixture of two-dimensional Gaussians, on the k-means data sets.
 *
 * Each component j has a weight πⱼ, a mean μⱼ and a full 2×2 covariance Σⱼ. The E step gives every
 * point a responsibility rᵢⱼ = πⱼ N(xᵢ; μⱼ, Σⱼ) / Σₗ πₗ N(xᵢ; μₗ, Σₗ); the M step refits each
 * component to the points weighted by their responsibilities. So that no component can collapse
 * onto a single point, the covariance update adds ε·I before dividing:
 * Σⱼ = (Σᵢ rᵢⱼ (xᵢ − μⱼ)(xᵢ − μⱼ)ᵀ + ε·I) / Nⱼ. That is the exact M step for the log-likelihood
 * minus the penalty (ε/2)·Σⱼ tr(Σⱼ⁻¹), so EM never lowers that objective.
 */
import { agreement, kmeans, kmLabels, kmPoints, kmTrueK, KM_KEYS, KM_STARTS, startIndices, type KmKey, type Pt } from "./kmeans";

export interface Gaussian {
  w: number;
  mu: Pt;
  /** covariance entries: [σxx, σxy, σyy] */
  cov: [number, number, number];
}

export const EM_EPS = 0.01;
export const EM_MAX = 300;
export const EM_TOL = 1e-6;

const det = (c: [number, number, number]) => c[0] * c[2] - c[1] * c[1];

/** log of πⱼ N(x; μⱼ, Σⱼ) */
export function logWeightedDensity(g: Gaussian, x: Pt): number {
  const [a, b, c] = g.cov;
  const d = det(g.cov);
  const dx = x.x - g.mu.x,
    dy = x.y - g.mu.y;
  const m = (c * dx * dx - 2 * b * dx * dy + a * dy * dy) / d;
  return Math.log(g.w) - Math.log(2 * Math.PI) - 0.5 * Math.log(d) - 0.5 * m;
}

const logSumExp = (v: number[]) => {
  const m = Math.max(...v);
  return m + Math.log(v.reduce((s, x) => s + Math.exp(x - m), 0));
};

export function responsibilities(points: Pt[], comps: Gaussian[]): number[][] {
  return points.map((p) => {
    const l = comps.map((g) => logWeightedDensity(g, p));
    const z = logSumExp(l);
    return l.map((x) => Math.exp(x - z));
  });
}

export function logLikelihood(points: Pt[], comps: Gaussian[]): number {
  return points.reduce((s, p) => s + logSumExp(comps.map((g) => logWeightedDensity(g, p))), 0);
}

/** The objective EM increases: log-likelihood minus (ε/2)·Σ tr(Σⱼ⁻¹). */
export function objective(points: Pt[], comps: Gaussian[], eps = EM_EPS): number {
  return logLikelihood(points, comps) - (eps / 2) * comps.reduce((s, g) => s + (g.cov[0] + g.cov[2]) / det(g.cov), 0);
}

export function mStep(points: Pt[], resp: number[][], eps = EM_EPS): Gaussian[] {
  const k = resp[0].length;
  return Array.from({ length: k }, (_, j) => {
    const nj = resp.reduce((s, r) => s + r[j], 0);
    const mx = resp.reduce((s, r, i) => s + r[j] * points[i].x, 0) / nj;
    const my = resp.reduce((s, r, i) => s + r[j] * points[i].y, 0) / nj;
    let sxx = eps,
      sxy = 0,
      syy = eps;
    resp.forEach((r, i) => {
      const dx = points[i].x - mx,
        dy = points[i].y - my;
      sxx += r[j] * dx * dx;
      sxy += r[j] * dx * dy;
      syy += r[j] * dy * dy;
    });
    return { w: nj / points.length, mu: { x: mx, y: my }, cov: [sxx / nj, sxy / nj, syy / nj] };
  });
}

export interface EmFrame {
  comps: Gaussian[];
  resp: number[][];
  logLik: number;
  objective: number;
}

/** Start like k-means (the same random data points as means), with unit covariances and equal weights. */
export function emStart(points: Pt[], k: number, start: number): Gaussian[] {
  return startIndices(points.length, k, start).map((i) => ({ w: 1 / k, mu: { ...points[i] }, cov: [1, 0, 1] }));
}

/** Frame t holds the parameters after t M steps and the responsibilities they give. */
export function em(points: Pt[], k: number, start: number, maxIter = EM_MAX, tol = EM_TOL): EmFrame[] {
  let comps = emStart(points, k, start);
  const frame = (c: Gaussian[]): EmFrame => ({ comps: c, resp: responsibilities(points, c), logLik: logLikelihood(points, c), objective: objective(points, c) });
  const frames = [frame(comps)];
  for (let it = 0; it < maxIter; it++) {
    comps = mStep(points, frames.at(-1)!.resp);
    frames.push(frame(comps));
    if (frames.at(-1)!.objective - frames.at(-2)!.objective < tol) break;
  }
  return frames;
}

export const hardAssign = (resp: number[][]) => resp.map((r) => r.indexOf(Math.max(...r)));

/** Points on the ellipse at Mahalanobis distance 2 around a component. */
export function ellipse(g: Gaussian, n = 48): Pt[] {
  const a = Math.sqrt(g.cov[0]);
  const b = g.cov[1] / a;
  const c = Math.sqrt(Math.max(g.cov[2] - b * b, 0));
  return Array.from({ length: n + 1 }, (_, i) => {
    const th = (2 * Math.PI * i) / n;
    return { x: g.mu.x + 2 * a * Math.cos(th), y: g.mu.y + 2 * (b * Math.cos(th) + c * Math.sin(th)) };
  });
}

export interface EmRow {
  key: KmKey;
  k: number;
  /** starts whose final grouping agrees with the generating blobs on at least 95% of points */
  kmGood: number;
  emGood: number;
  /** agreement of the start with the lowest sum of squares (k-means) or the highest objective (EM) */
  kmBest: number;
  emBest: number;
  /** mean assignment steps (k-means) and mean iterations (EM) */
  kmSteps: number;
  emSteps: number;
}

/** Both methods from the same 100 random starts, at each data set's true number of groups. */
export function emTable(starts = KM_STARTS): EmRow[] {
  return KM_KEYS.map((key) => {
    const pts = kmPoints(key),
      lab = kmLabels(key),
      k = kmTrueK(key);
    let kmGood = 0,
      emGood = 0,
      kmSteps = 0,
      emSteps = 0;
    let kb = { v: Infinity, a: 0 },
      eb = { v: -Infinity, a: 0 };
    for (let s = 1; s <= starts; s++) {
      const kfr = kmeans(pts, k, s);
      const kf = kfr.at(-1)!;
      const ka = agreement(kf.assign!, lab, k);
      if (ka >= 0.95) kmGood++;
      if (kf.sse! < kb.v - 1e-9) kb = { v: kf.sse!, a: ka };
      kmSteps += kfr.filter((f) => f.kind === "assign").length;
      const efr = em(pts, k, s);
      const ef = efr.at(-1)!;
      const ea = agreement(hardAssign(ef.resp), lab, k);
      if (ea >= 0.95) emGood++;
      if (ef.objective > eb.v + 1e-9) eb = { v: ef.objective, a: ea };
      emSteps += efr.length - 1;
    }
    return { key, k, kmGood, emGood, kmBest: kb.a, emBest: eb.a, kmSteps: kmSteps / starts, emSteps: emSteps / starts };
  });
}
