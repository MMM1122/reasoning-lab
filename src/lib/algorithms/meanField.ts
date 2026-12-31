/**
 * Two deterministic approximations to the marginals of the pixel-grid Markov network in mrf.ts, checked against the
 * exact marginals.
 *
 * Mean field replaces P(x | y) by a product of independent pixels q(x) = Π q_i(x_i) and picks the product closest to
 * P in KL(q ‖ P). Writing m_i = q_i(+1) − q_i(−1) for pixel i's mean, the best m_i with the others held fixed is
 *   m_i = tanh(J·Σ_{j ∈ N(i)} m_j + h·y_i),
 * so each sweep sets every pixel in turn from its neighbours' current means. Each such update can only raise
 *   ELBO = J·Σ_{(i,j)} m_i m_j + h·Σ_i y_i m_i + Σ_i H(q_i),
 * which is a lower bound on ln Z (ln Z − ELBO = KL(q ‖ P) ≥ 0), so the sweeps settle.
 *
 * Loopy belief propagation sends messages along the 24 edges as if the grid were a tree. In log-odds form the message
 * from i to j is u_{i→j} = atanh(tanh J · tanh(h·y_i + Σ_{k ∈ N(i), k ≠ j} u_{k→i})), and pixel i's belief is
 * P(x_i = +1) ≈ σ(2(h·y_i + Σ_k u_{k→i})). Every message is recomputed from the previous round's messages at once
 * (flooding); on a tree that would be exact after a few rounds, on the grid's loops it may settle on wrong values or
 * never settle.
 */
import { MRF_EDGES, MRF_H_FIELD, MRF_IMAGES, MRF_JS, MRF_N, MRF_NEIGHBOURS, MRF_SEED, exactPosterior, gibbs, noisyImage, pixelErrors, thresholdImage, toSpins } from "./mrf";

export const MF_TOL = 1e-6;
export const MF_MAX_SWEEPS = 200;

const entropy = (q: number) => (q <= 0 || q >= 1 ? 0 : -q * Math.log(q) - (1 - q) * Math.log(1 - q));

/** The mean-field lower bound on ln Z for pixel means m (m_i = 2·P(x_i = +1) − 1). */
export function elbo(m: number[], y: number, J: number, h = MRF_H_FIELD): number {
  const ys = toSpins(y);
  let e = 0;
  for (const [a, b] of MRF_EDGES) e += J * m[a] * m[b];
  for (let i = 0; i < MRF_N; i++) e += h * ys[i] * m[i] + entropy((1 + m[i]) / 2);
  return e;
}

export interface ApproxTrace {
  /** P(x_i = +1) after 0, 1, 2, … sweeps (index 0 = the starting point) */
  marginals: number[][];
  /** sweeps until the largest change fell below MF_TOL, or null if it never did */
  converged: number | null;
}

export interface MeanFieldTrace extends ApproxTrace {
  /** ELBO after each sweep, same indexing as marginals */
  elbo: number[];
}

/** Mean field from the independent-pixel posterior m_i = tanh(h·y_i), sweeping pixels in index order. */
export function meanField(y: number, J: number, maxSweeps = MF_MAX_SWEEPS, h = MRF_H_FIELD): MeanFieldTrace {
  const ys = toSpins(y);
  const m = ys.map((v) => Math.tanh(h * v));
  const marginals = [m.map((v) => (1 + v) / 2)];
  const bounds = [elbo(m, y, J, h)];
  let converged: number | null = null;
  for (let t = 1; t <= maxSweeps; t++) {
    let change = 0;
    for (let i = 0; i < MRF_N; i++) {
      const v = Math.tanh(J * MRF_NEIGHBOURS[i].reduce((a, j) => a + m[j], 0) + h * ys[i]);
      change = Math.max(change, Math.abs(v - m[i]));
      m[i] = v;
    }
    marginals.push(m.map((v) => (1 + v) / 2));
    bounds.push(elbo(m, y, J, h));
    if (change < MF_TOL) {
      converged = t;
      break;
    }
  }
  return { marginals, elbo: bounds, converged };
}

/** One mean-field update of a pixel: the new P(x_i = +1) given its neighbours' means and its observation. */
export const meanFieldUpdate = (neighbourMeans: number[], yi: number, J: number, h = MRF_H_FIELD) => (1 + Math.tanh(J * neighbourMeans.reduce((a, v) => a + v, 0) + h * yi)) / 2;

/** Loopy belief propagation with flooding updates, all messages starting at 0 (so round 0 is the independent-pixel posterior). */
export function loopyBp(y: number, J: number, maxRounds = MF_MAX_SWEEPS, h = MRF_H_FIELD): ApproxTrace {
  const ys = toSpins(y);
  // directed edges: msg[i][k] is the message from i to its k-th neighbour
  let msg = MRF_NEIGHBOURS.map((nb) => nb.map(() => 0));
  const incoming = (i: number, mm: number[][]) => MRF_NEIGHBOURS[i].map((k) => mm[k][MRF_NEIGHBOURS[k].indexOf(i)]);
  const beliefs = (mm: number[][]) => Array.from({ length: MRF_N }, (_, i) => 1 / (1 + Math.exp(-2 * (h * ys[i] + incoming(i, mm).reduce((a, v) => a + v, 0)))));
  const marginals = [beliefs(msg)];
  const tj = Math.tanh(J);
  let converged: number | null = null;
  for (let t = 1; t <= maxRounds; t++) {
    let change = 0;
    const next = MRF_NEIGHBOURS.map((nb, i) => {
      const inc = incoming(i, msg);
      const total = h * ys[i] + inc.reduce((a, v) => a + v, 0);
      return nb.map((_, k) => Math.atanh(tj * Math.tanh(total - inc[k])));
    });
    for (let i = 0; i < MRF_N; i++) for (let k = 0; k < next[i].length; k++) change = Math.max(change, Math.abs(next[i][k] - msg[i][k]));
    msg = next;
    marginals.push(beliefs(msg));
    if (change < MF_TOL) {
      converged = t;
      break;
    }
  }
  return { marginals, converged };
}

/** Mean |approximate − exact| over pixels. */
export const marginalGap = (approx: number[], exact: number[]) => approx.reduce((a, p, i) => a + Math.abs(p - exact[i]), 0) / MRF_N;

export interface ApproxRow {
  J: number;
  /** mean |P̂(x_i = +1) − exact| over pixels and images */
  mfGap: number;
  bpGap: number;
  gibbsGap: number;
  /** wrong pixels per image after thresholding at ½ */
  mfErrors: number;
  bpErrors: number;
  gibbsErrors: number;
  exactErrors: number;
  /** mean sweeps to converge (mean field always converged here) */
  mfSweeps: number;
  /** share of images where loopy BP converged, and its mean rounds over those */
  bpConverged: number;
  bpRounds: number;
  /** mean ln Z − ELBO at the final sweep */
  boundGap: number;
  /** largest single-pixel error of mean field and loopy BP over all images */
  mfWorst: number;
  bpWorst: number;
}

/** All three approximations at coupling J over the images of mrf.ts; Gibbs uses the same seeds as mrfRow. */
export function approxRow(J: number, images = MRF_IMAGES): ApproxRow {
  const ji = MRF_JS.indexOf(J);
  const out: ApproxRow = { J, mfGap: 0, bpGap: 0, gibbsGap: 0, mfErrors: 0, bpErrors: 0, gibbsErrors: 0, exactErrors: 0, mfSweeps: 0, bpConverged: 0, bpRounds: 0, boundGap: 0, mfWorst: 0, bpWorst: 0 };
  let bpDone = 0;
  for (let k = 0; k < images; k++) {
    const { truth, observed } = noisyImage(k);
    const ex = exactPosterior(observed, J);
    const mf = meanField(observed, J);
    const bp = loopyBp(observed, J);
    const g = gibbs(observed, J, MRF_SEED + 50000 + 1000 * ji + k + 1);
    const mfq = mf.marginals[mf.marginals.length - 1];
    const bpq = bp.marginals[bp.marginals.length - 1];
    out.mfGap += marginalGap(mfq, ex.marginals) / images;
    out.bpGap += marginalGap(bpq, ex.marginals) / images;
    out.gibbsGap += marginalGap(g, ex.marginals) / images;
    out.mfErrors += pixelErrors(thresholdImage(mfq, observed), truth) / images;
    out.bpErrors += pixelErrors(thresholdImage(bpq, observed), truth) / images;
    out.gibbsErrors += pixelErrors(thresholdImage(g, observed), truth) / images;
    out.exactErrors += pixelErrors(thresholdImage(ex.marginals, observed), truth) / images;
    out.mfSweeps += (mf.converged ?? MF_MAX_SWEEPS) / images;
    if (bp.converged !== null) {
      bpDone++;
      out.bpRounds += bp.converged;
    }
    out.boundGap += (ex.logZ - mf.elbo[mf.elbo.length - 1]) / images;
    for (let i = 0; i < MRF_N; i++) {
      out.mfWorst = Math.max(out.mfWorst, Math.abs(mfq[i] - ex.marginals[i]));
      out.bpWorst = Math.max(out.bpWorst, Math.abs(bpq[i] - ex.marginals[i]));
    }
  }
  out.bpConverged = bpDone / images;
  out.bpRounds = bpDone ? out.bpRounds / bpDone : 0;
  return out;
}
