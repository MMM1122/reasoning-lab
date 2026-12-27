/**
 * The gradient bandit (REINFORCE on a one-step problem): a softmax policy over arms with preferences H. After pulling
 * arm a and receiving reward R, H_a rises by α(R − b)(1 − π_a) and every other arm's H falls by α(R − b)π_other, where
 * the baseline b is the average of the rewards received before this one (0 at the first step), or 0 with no baseline.
 * In expectation this moves H along the gradient of the expected reward; the baseline does not change that
 * expectation, only the variance of the steps.
 */
import { gaussian, mulberry32 } from "@/lib/random/rng";
import { runBandit } from "./rl";

export function softmax(h: number[]): number[] {
  const m = Math.max(...h);
  const e = h.map((x) => Math.exp(x - m));
  const z = e.reduce((a, b) => a + b, 0);
  return e.map((x) => x / z);
}

export interface GradientStep {
  action: number;
  reward: number;
  baseline: number;
  /** preferences after the update */
  H: number[];
}

/** One preference update, exactly as in the rule above. */
export function preferenceUpdate(H: number[], a: number, reward: number, baseline: number, alpha: number): number[] {
  const pi = softmax(H);
  return H.map((h, i) => (i === a ? h + alpha * (reward - baseline) * (1 - pi[i]) : h - alpha * (reward - baseline) * pi[i]));
}

export interface GradientConfig {
  means: number[];
  sd: number;
  steps: number;
  alpha: number;
  baseline: boolean;
  seed: number;
}

export function runGradientBandit(cfg: GradientConfig): { steps: GradientStep[]; H: number[]; N: number[] } {
  const rng = mulberry32(cfg.seed);
  let H = Array(cfg.means.length).fill(0);
  const N = Array(cfg.means.length).fill(0);
  let mean = 0;
  const steps: GradientStep[] = [];
  for (let t = 1; t <= cfg.steps; t++) {
    const pi = softmax(H);
    let u = rng();
    let a = 0;
    while (a < pi.length - 1 && u >= pi[a]) {
      u -= pi[a];
      a++;
    }
    const r = gaussian(rng, cfg.means[a], cfg.sd);
    const b = cfg.baseline ? mean : 0;
    H = preferenceUpdate(H, a, r, b, cfg.alpha);
    N[a]++;
    mean += (r - mean) / t;
    steps.push({ action: a, reward: r, baseline: b, H: H.slice() });
  }
  return { steps, H, N };
}

export const GRADIENT_MEANS = [0.2, 0.5, 0.9, 0.4];
export const GRADIENT_SD = 1;
export const GRADIENT_STEPS = 1000;
export const GRADIENT_RUNS = 100;
export const GRADIENT_ALPHA = 0.1;
export const GRADIENT_BIN = 50;
export type GradientMethod = "gradBaseline" | "gradNoBaseline" | "epsilon" | "ucb";
export const GRADIENT_METHODS: GradientMethod[] = ["gradBaseline", "gradNoBaseline", "epsilon", "ucb"];

/**
 * Share of runs pulling the best arm, averaged over bins of GRADIENT_BIN steps, for each method, with every arm's mean
 * raised by `shift`. Run r uses seed 1000·(shift + 1) + r for every method.
 */
export function bestArmCurves(shift: number, runs = GRADIENT_RUNS): Record<GradientMethod, number[]> {
  const means = GRADIENT_MEANS.map((m) => m + shift);
  const best = means.indexOf(Math.max(...means));
  const bins = GRADIENT_STEPS / GRADIENT_BIN;
  const out = Object.fromEntries(GRADIENT_METHODS.map((m) => [m, Array(bins).fill(0)])) as Record<GradientMethod, number[]>;
  for (let r = 0; r < runs; r++) {
    const seed = 1000 * (shift + 1) + r;
    const actions: Record<GradientMethod, number[]> = {
      gradBaseline: runGradientBandit({ means, sd: GRADIENT_SD, steps: GRADIENT_STEPS, alpha: GRADIENT_ALPHA, baseline: true, seed }).steps.map((s) => s.action),
      gradNoBaseline: runGradientBandit({ means, sd: GRADIENT_SD, steps: GRADIENT_STEPS, alpha: GRADIENT_ALPHA, baseline: false, seed }).steps.map((s) => s.action),
      epsilon: runBandit({ means, sd: GRADIENT_SD, steps: GRADIENT_STEPS, strategy: "epsilon", epsilon: 0.1, c: 2, initialQ: 0, seed }).map((s) => s.action),
      ucb: runBandit({ means, sd: GRADIENT_SD, steps: GRADIENT_STEPS, strategy: "ucb", epsilon: 0.1, c: 2, initialQ: 0, seed }).map((s) => s.action),
    };
    for (const m of GRADIENT_METHODS) actions[m].forEach((a, t) => a === best && (out[m][Math.floor(t / GRADIENT_BIN)] += 1));
  }
  for (const m of GRADIENT_METHODS) out[m] = out[m].map((x) => Math.round((1000 * x) / (runs * GRADIENT_BIN)) / 1000);
  return out;
}
