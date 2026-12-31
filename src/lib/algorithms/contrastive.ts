/**
 * Contrastive divergence for the coupling J of the 4 × 4 pixel-grid Markov network (learnMrf.ts). Maximum likelihood
 * climbs the gradient S̄ − E_J[S]: the agreement in the data minus the agreement the model expects. The expectation
 * needs Z(J), a sum over every image, which is exact here only because the grid is tiny. Contrastive divergence
 * replaces E_J[S] by the mean agreement of samples made by k Gibbs sweeps at the current J, each chain started at a
 * training image (CD-k). Persistent contrastive divergence (PCD) keeps its chains from one step to the next and
 * gives each step one more sweep, so its chains can drift away from the data towards the model's own distribution.
 *
 * Every method takes the same number of gradient steps of the same size from J = 0, and reports the mean of the
 * second half of its iterates; exact maximum likelihood (the zero of the exact gradient) is the reference.
 */
import { mulberry32 } from "../random/rng";
import { MRF_EDGES, MRF_N, MRF_NEIGHBOURS, MRF_STATES, pairSums, toMask, toSpins } from "./mrf";
import { agreementCounts, dataset, meanAgreement, mlEstimate, partition, ML_SIZES } from "./learnMrf";

export type CdMethod = "cd1" | "cd10" | "pcd" | "exact";
export const CD_METHODS: CdMethod[] = ["cd1", "cd10", "pcd", "exact"];
/** training images: drawn from the grid model itself at J = 0.5, or two-block images the model cannot produce */
export type CdSource = "grid" | "blocks" | "noisyBlocks";
export const CD_SOURCES: CdSource[] = ["grid", "blocks", "noisyBlocks"];
export const CD_GRID_J = 0.5;
export const CD_BLOCK_FLIP = 0.1;
export const CD_STEPS = 200;
export const CD_RATE = 0.02;
export const CD_DATASETS = 30;
export const CD_SEED = 41000;
export const CD_SIZES = [ML_SIZES[1], ML_SIZES[2]];

/** the four two-block images: left, right, top or bottom half at +1 */
const LEFT = [0, 1, 4, 5, 8, 9, 12, 13].reduce((m, i) => m | (1 << i), 0);
export const CD_BLOCKS = [LEFT, (MRF_STATES - 1) ^ LEFT, 0xff, (MRF_STATES - 1) ^ 0xff];

/**
 * Dataset d (0-based) of n images. Grid: learnMrf's dataset at J = 0.5. Blocks: one of the four two-block images,
 * uniformly, with every pixel flipped with probability CD_BLOCK_FLIP for the noisy source; seed CD_SEED +
 * 1000·(2·source + size index) + d + 1.
 */
export function cdData(source: CdSource, n: number, d: number): number[] {
  if (source === "grid") return dataset(CD_GRID_J, n, d);
  const rng = mulberry32(CD_SEED + 1000 * (2 * CD_SOURCES.indexOf(source) + CD_SIZES.indexOf(n)) + d + 1);
  const flip = source === "noisyBlocks" ? CD_BLOCK_FLIP : 0;
  return Array.from({ length: n }, () => {
    let m = CD_BLOCKS[Math.floor(rng() * 4)];
    for (let i = 0; i < MRF_N; i++) if (rng() < flip) m ^= 1 << i;
    return m;
  });
}

/** One Gibbs sweep of the prior at coupling J, pixels in order, in place on spins x. */
export function gibbsSweep(x: number[], J: number, rng: () => number): void {
  for (let i = 0; i < MRF_N; i++) {
    let s = 0;
    for (const j of MRF_NEIGHBOURS[i]) s += x[j];
    x[i] = rng() < 1 / (1 + Math.exp(-2 * J * s)) ? 1 : -1;
  }
}

/** Agreement sum S of spins x. */
const agreementOf = (x: number[]) => pairSums()[toMask(x)];

export interface CdRun {
  /** J before each step and after the last: CD_STEPS + 1 values */
  path: number[];
  /** the gradient estimate used at each step */
  grads: number[];
  /** mean of the second half of the iterates */
  estimate: number;
}

/** Gradient ascent on J from 0 with the given gradient estimate; images are the training set. */
export function runCd(images: number[], method: CdMethod, seed: number, steps = CD_STEPS, rate = CD_RATE): CdRun {
  const rng = mulberry32(seed);
  const sBar = meanAgreement(images);
  const persistent = images.map(toSpins);
  let J = 0;
  const path = [J];
  const grads: number[] = [];
  for (let t = 0; t < steps; t++) {
    let model: number;
    if (method === "exact") model = partition(J).mean;
    else {
      let sum = 0;
      for (let c = 0; c < images.length; c++) {
        const x = method === "pcd" ? persistent[c] : toSpins(images[c]);
        const k = method === "cd10" ? 10 : 1;
        for (let r = 0; r < k; r++) gibbsSweep(x, J, rng);
        sum += agreementOf(x);
      }
      model = sum / images.length;
    }
    const g = sBar - model;
    grads.push(g);
    J += rate * g;
    path.push(J);
  }
  const half = path.slice(Math.floor(steps / 2) + 1);
  return { path, grads, estimate: half.reduce((a, v) => a + v, 0) / half.length };
}

/** Seed of the Gibbs sweeps of method m on dataset d: CD_SEED + 100000 + 1000·(6·method + 2·source + size index) + d + 1. */
export const cdSeed = (method: CdMethod, source: CdSource, n: number, d: number) => CD_SEED + 100000 + 1000 * (6 * CD_METHODS.indexOf(method) + 2 * CD_SOURCES.indexOf(source) + CD_SIZES.indexOf(n)) + d + 1;

/** Probability that the model at J draws an image that is all one colour (S = 24), exactly. */
export function oneColourShare(J: number): number {
  const c = agreementCounts();
  const E = MRF_EDGES.length;
  return (c[2 * E] * Math.exp(J * E)) / Math.exp(partition(J).logZ);
}

export interface CdRow {
  source: CdSource;
  n: number;
  /** mean agreement of the training images, averaged over datasets */
  sBar: number;
  /** mean (sd) over datasets of each method's estimate; ml = the exact maximum-likelihood J */
  ml: [number, number];
  cd1: [number, number];
  cd10: [number, number];
  pcd: [number, number];
  /** root mean square distance of each of cd1, cd10, pcd from the dataset's own ML estimate */
  fromMl: [number, number, number];
  /** share of the model's images that are all one colour at the mean CD-1 J and at the mean ML J */
  oneColour: [number, number];
}

export function cdRow(source: CdSource, n: number, datasets = CD_DATASETS): CdRow {
  const vals: Record<"ml" | "cd1" | "cd10" | "pcd", number[]> = { ml: [], cd1: [], cd10: [], pcd: [] };
  const dist = [0, 0, 0];
  let sBar = 0;
  for (let d = 0; d < datasets; d++) {
    const images = cdData(source, n, d);
    const sb = meanAgreement(images);
    sBar += sb / datasets;
    const ml = mlEstimate(sb);
    vals.ml.push(ml);
    (["cd1", "cd10", "pcd"] as const).forEach((m, i) => {
      const e = runCd(images, m, cdSeed(m, source, n, d)).estimate;
      vals[m].push(e);
      dist[i] += (e - ml) ** 2 / datasets;
    });
  }
  const ms = (v: number[]): [number, number] => {
    const mean = v.reduce((a, x) => a + x, 0) / v.length;
    return [mean, Math.sqrt(v.reduce((a, x) => a + (x - mean) ** 2, 0) / (v.length - 1))];
  };
  const row = { source, n, sBar, ml: ms(vals.ml), cd1: ms(vals.cd1), cd10: ms(vals.cd10), pcd: ms(vals.pcd), fromMl: dist.map(Math.sqrt) as [number, number, number] };
  return { ...row, oneColour: [oneColourShare(row.cd1[0]), oneColourShare(row.ml[0])] };
}
