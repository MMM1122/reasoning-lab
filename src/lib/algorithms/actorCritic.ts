/**
 * One-step actor-critic on the short corridor with switched actions (see reinforce.ts). The actor is the same
 * two-action softmax as REINFORCE: one preference difference z, so π(right) = σ(z) in every cell, because the agent
 * cannot tell the cells apart. The critic learns state values by TD(0), and after every step the actor moves along
 * δ ∇ ln π(a), where δ = r + V(s′) − V(s) is the TD error (γ = 1, V(goal) = 0). Two critics:
 *  - "cells": the critic sees which cell it is in (three values), although the actor does not. This is an
 *    asymmetric actor-critic, a common design when extra information is available during training only.
 *  - "aliased": the critic sees what the actor sees, so it has one value for all three cells.
 */
import { mulberry32 } from "../random/rng";
import { corridorStep, corridorValue, PG_DEFAULTS, PG_SEED, runPg } from "./reinforce";

export type AcCritic = "cells" | "aliased";
export const AC_CRITICS: AcCritic[] = ["cells", "aliased"];

export interface AcConfig {
  episodes: number;
  alpha: number;
  alphaW: number;
  p0: number;
  maxSteps: number;
  seed: number;
}

export const AC_DEFAULTS: Record<AcCritic, Omit<AcConfig, "seed" | "episodes">> = {
  cells: { alpha: 2 ** -7, alphaW: 2 ** -5, p0: 0.05, maxSteps: 10000 },
  aliased: { alpha: 2 ** -7, alphaW: 2 ** -5, p0: 0.05, maxSteps: 10000 },
};

export interface AcEpisode {
  episode: number;
  length: number;
  ret: number;
  /** π(right) after the episode */
  p: number;
  /** critic values after the episode (three cells, or the same value three times) */
  v: number[];
  /** mean TD error over the episode's steps */
  meanDelta: number;
}

export interface AcRun {
  critic: AcCritic;
  episodes: AcEpisode[];
  p: number;
}

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

export function runAc(critic: AcCritic, cfg: AcConfig): AcRun {
  const rng = mulberry32(cfg.seed);
  let z = Math.log(cfg.p0 / (1 - cfg.p0));
  const w = critic === "cells" ? [0, 0, 0] : [0];
  const idx = (s: number) => (critic === "cells" ? s : 0);
  const episodes: AcEpisode[] = [];
  for (let ep = 1; ep <= cfg.episodes; ep++) {
    let s = 0,
      T = 0,
      sumDelta = 0;
    while (s !== 3 && T < cfg.maxSteps) {
      const pi = sigmoid(z);
      const a = rng() < pi ? 1 : 0;
      const s2 = corridorStep(s, a);
      const delta = -1 + (s2 === 3 ? 0 : w[idx(s2)]) - w[idx(s)];
      w[idx(s)] += cfg.alphaW * delta;
      z += cfg.alpha * delta * (a === 1 ? 1 - pi : -pi);
      sumDelta += delta;
      s = s2;
      T++;
    }
    episodes.push({ episode: ep, length: T, ret: -T, p: sigmoid(z), v: critic === "cells" ? [...w] : [w[0], w[0], w[0]], meanDelta: sumDelta / T });
  }
  return { critic, episodes, p: sigmoid(z) };
}

export const AC_SEED = 33000;
export const AC_SEEDS = 20;
export const AC_EPISODES = [100, 500, 2000];

export interface AcRow {
  critic: AcMethod;
  p: number[];
  value: number[];
  /** standard deviation across seeds of the final J at each length */
  spread: number[];
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;
const r2 = (x: number) => Math.round(x * 100) / 100;

export type AcMethod = AcCritic | "reinforce" | "baseline";
export const AC_METHODS: AcMethod[] = ["reinforce", "baseline", "cells", "aliased"];

/** Actor-critic rows use AC_SEED; the REINFORCE rows rerun reinforce.ts on the same seeds as its own table (PG_SEED). */
export function acRow(critic: AcMethod, seeds = AC_SEEDS, cfg?: Omit<AcConfig, "seed" | "episodes">): AcRow {
  const E = AC_EPISODES[AC_EPISODES.length - 1];
  const runs: { episodes: { p: number }[] }[] =
    critic === "reinforce" || critic === "baseline"
      ? Array.from({ length: seeds }, (_, s) => runPg(critic, { ...PG_DEFAULTS[critic], episodes: E, seed: PG_SEED + s + 1 }))
      : Array.from({ length: seeds }, (_, s) => runAc(critic, { ...(cfg ?? AC_DEFAULTS[critic]), episodes: E, seed: AC_SEED + s + 1 }));
  const at = (e: number) => runs.map((r) => corridorValue(r.episodes[e - 1].p));
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const sd = (xs: number[]) => Math.sqrt(mean(xs.map((x) => (x - mean(xs)) ** 2)));
  return { critic, p: AC_EPISODES.map((e) => r3(mean(runs.map((r) => r.episodes[e - 1].p)))), value: AC_EPISODES.map((e) => r2(mean(at(e)))), spread: AC_EPISODES.map((e) => r2(sd(at(e)))) };
}
