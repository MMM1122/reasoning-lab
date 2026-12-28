/** Two hidden weather states. A checkpoint has a free cue, an optional
 * observation action, then a route choice. Delay is audited only at the end. */
import { mulberry32 } from "@/lib/random/rng";

export const MODES = ["cue", "filter", "plan", "adaptive"] as const;
export type Mode = (typeof MODES)[number];
export type Side = "N" | "S";
export interface FogConfig {
  seed: number;
  drift: number;
  model: "known" | "fitted" | "static";
  sensor: number;
  accuracy: number;
  source: "fresh" | "echo" | "dedup";
  fee: number;
  calls: number;
  budget: number;
  price: number;
  horizon: number;
  threshold: number;
}
export const DEFAULT_FOG: FogConfig = {
  seed: 5,
  drift: 0.15,
  model: "known",
  sensor: 0.75,
  accuracy: 0.92,
  source: "fresh",
  fee: 0.8,
  calls: 3,
  budget: 36,
  price: 0.04,
  horizon: 2,
  threshold: 0.22,
};
/** Accept only bounded settings from an imported notebook. */
export function restoreFog(raw?: FogConfig): FogConfig {
  if (!raw) return DEFAULT_FOG;
  const limits = {
    seed: [1, 9999],
    drift: [0, 0.5],
    sensor: [0.5, 0.95],
    accuracy: [0.5, 0.99],
    fee: [0, 5],
    calls: [0, 8],
    budget: [0, 100],
    price: [0, 0.5],
    horizon: [1, 3],
    threshold: [0, 0.5],
  };
  const cfg = { ...DEFAULT_FOG };
  for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
    const value = raw[key],
      [lo, hi] = limits[key];
    if (!Number.isFinite(value) || value < lo || value > hi) return DEFAULT_FOG;
    if (["seed", "calls", "budget", "horizon"].includes(key) && !Number.isInteger(value)) return DEFAULT_FOG;
    cfg[key] = value;
  }
  if (["fresh", "echo", "dedup"].includes(raw.source)) cfg.source = raw.source;
  if (["known", "fitted", "static"].includes(raw.model)) cfg.model = raw.model;
  return cfg;
}
export const STAGES = 8;
export const MISS = 10;
const other = (x: Side) => (x === "N" ? "S" : "N");
const side = (b: number): Side => (b >= 0.5 ? "N" : "S");
const risk = (b: number) => Math.min(b, 1 - b);
export const forecast = (b: number, flip: number) => b * (1 - flip) + (1 - b) * flip;

export function update(b: number, cue: Side, accuracy: number) {
  const likelihood = cue === "N" ? accuracy : 1 - accuracy;
  const jointN = b * likelihood,
    jointS = (1 - b) * (1 - likelihood);
  return { jointN, jointS, prob: jointN + jointS, posterior: jointN / (jointN + jointS) };
}

/** All methods see the same potential observations. No RNG depends on a policy. */
export function weather(c: FogConfig) {
  const rng = mulberry32(c.seed);
  let clear: Side = rng() < 0.5 ? "N" : "S";
  return Array.from({ length: STAGES }, (_, i) => {
    if (i > 0 && rng() < c.drift) clear = other(clear);
    const cue: Side = rng() < c.sensor ? clear : other(clear);
    const scan: Side = rng() < c.accuracy ? clear : other(clear);
    return { clear, cue, scan: c.source === "fresh" ? scan : cue };
  });
}

/** Fit a symmetric transition matrix from a separate labelled history.
 * The same 20 historical transitions are used for every test seed. */
export function fitTransition(c: FogConfig) {
  const rng = mulberry32(931041);
  let flips = 0;
  for (let i = 0; i < 20; i++) if (rng() < c.drift) flips++;
  const rate = c.model === "known" ? c.drift : c.model === "static" ? 0 : (flips + 1) / 22;
  return { rate, flips };
}

// Count belief decision nodes, including forced skips after calls run out.
// A skip leads to two cues. A scan leads to two reports × two cues.
export function treeSize(h: number, left: number): number {
  if (h <= 1) return 1;
  return 1 + 2 * treeSize(h - 1, left) + (left ? 4 * treeSize(h - 1, left - 1) : 0);
}

function expectation(b: number, accuracy: number, value: (p: number) => number) {
  const n = update(b, "N", accuracy),
    s = update(b, "S", accuracy);
  return n.prob * value(n.posterior) + s.prob * value(s.posterior);
}

/** Exact finite-horizon expected route + call losses in the assumed model.
 * The outer controller pays for building this tree. Future planning effort
 * isn't forecast by the inner planner. Replan after each real observation. */
export function lookAhead(b: number, h: number, left: number, rate: number, c: FogConfig) {
  let expanded = 0;
  function solve(p: number, depth: number, calls: number): { skip: number; scan: number } {
    expanded++;
    function move(q: number, remaining: number): number {
      const loss = MISS * risk(q);
      if (depth === 1) return loss;
      return (
        loss +
        expectation(forecast(q, rate), c.sensor, (next) => {
          const v = solve(next, depth - 1, remaining);
          return Math.min(v.skip, v.scan);
        })
      );
    }
    const skip = move(p, calls);
    const scan = calls ? c.fee + expectation(p, c.accuracy, (q) => move(q, calls - 1)) : Infinity;
    return { skip, scan };
  }
  return { ...solve(b, h, left), expanded };
}

export type Reason =
  "cue" | "filter" | "duplicate" | "no-calls" | "no-budget" | "certain" | "conflict" | "uncertain" | "scheduled";

/** Decision only sees the current cue, memory and budgets. No hidden state,
 * unrequested tool result, realised reward or future cue is an input. */
export function decide(
  c: FogConfig,
  mode: Mode,
  previous: number,
  cue: Side,
  rate: number,
  budget: number,
  left: number,
  stages: number,
) {
  const prior = mode === "cue" ? 0.5 : forecast(previous, rate);
  const { posterior: b, jointN, jointS } = update(prior, cue, c.sensor);
  const conflict = Math.abs(prior - 0.5) > 1e-10 && side(prior) !== cue;
  let reason: Reason,
    monitor = 0,
    depth = 0;
  if (mode === "cue" || mode === "filter") reason = mode;
  else if (!left) reason = "no-calls";
  else if (!budget) reason = "no-budget";
  else {
    monitor = mode === "adaptive" ? 1 : 0;
    if (c.source === "dedup") reason = "duplicate";
    else if (monitor && !conflict && risk(b) + 1e-10 < c.threshold) reason = "certain";
    else {
      depth = Math.min(c.horizon, stages);
      while (depth && treeSize(depth, left) > budget - monitor) depth--;
      reason = !depth ? "no-budget" : !monitor ? "scheduled" : conflict ? "conflict" : "uncertain";
    }
  }
  const tree = depth ? lookAhead(b, depth, left, rate, c) : null;
  const request = !!tree && tree.scan + 1e-10 < tree.skip;
  return {
    prior,
    b,
    jointN,
    jointS,
    reason,
    monitor,
    depth,
    tree,
    request,
    work: monitor + (tree?.expanded ?? 0),
    initial: side(b),
  };
}

export function runFog(c: FogConfig, mode: Mode, world = weather(c)) {
  const { rate } = fitTransition(c);
  let memory = 0.5,
    budget = c.budget,
    left = c.calls;
  const frames = world.map(({ clear, cue, scan }, i) => {
    const d = decide(c, mode, memory, cue, rate, budget, left, world.length - i);
    const report = d.request ? scan : null;
    const posterior = report ? update(d.b, report, c.accuracy).posterior : d.b;
    const route = mode === "cue" ? cue : side(posterior);
    const debit = d.work * c.price + (report ? c.fee : 0);
    const before = memory;
    memory = posterior;
    budget -= d.work;
    if (report) left--;
    return {
      ...d,
      before,
      cue,
      report,
      posterior,
      route,
      budget,
      left,
      debit,
      clear,
      loss: debit + (route === clear ? 0 : MISS),
    };
  });
  const sum = (fn: (f: (typeof frames)[number]) => number) => frames.reduce((s, f) => s + fn(f), 0);
  return {
    mode,
    frames,
    misses: sum((f) => Number(f.route !== f.clear)),
    calls: c.calls - left,
    work: c.budget - budget,
    loss: sum((f) => f.loss),
    brier: sum((f) => (f.posterior - Number(f.clear === "N")) ** 2) / frames.length,
  };
}

export function pairedFog(c: FogConfig) {
  return Array.from({ length: 30 }, (_, i) => {
    const cfg = { ...c, seed: c.seed + i };
    const world = weather(cfg);
    return MODES.map((mode) => {
      const { misses, calls, work, loss, brier } = runFog(cfg, mode, world);
      return { ...cfg, mode, misses, callsUsed: calls, work, loss, brier };
    });
  });
}
