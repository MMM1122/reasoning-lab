import { describe, expect, it } from "vitest";
import {
  DEFAULT_FOG as c,
  MODES,
  STAGES,
  fitTransition,
  forecast,
  lookAhead,
  pairedFog,
  runFog,
  treeSize,
  update,
  weather,
} from "@/lib/algorithms/fog";
import { defaultAgentEnv, runAgent } from "@/lib/algorithms/agents";

describe("Fog crossing", () => {
  it("predicts with a symmetric transition matrix and normalizes both observations", () => {
    expect(forecast(0.8, 0.1)).toBeCloseTo(0.74);
    expect(forecast(0.99, 0.5)).toBeCloseTo(0.5);
    expect(update(0.75, "N", 0.75).posterior).toBeCloseTo(0.9);
    expect(update(0.75, "S", 0.75).posterior).toBeCloseTo(0.5);
    expect(update(0.4, "N", 0.9).prob + update(0.4, "S", 0.9).prob).toBeCloseTo(1);
  });
  it("reproduces the one-step value of information by hand", () => {
    const d = lookAhead(0.75, 1, 1, c.drift, c);
    expect(d.skip).toBeCloseTo(2.5);
    expect(d.scan).toBeCloseTo(1.6);
    expect(lookAhead(0.75, 1, 1, c.drift, { ...c, accuracy: 0.5 }).scan).toBeCloseTo(3.3);
  });
  it("skips an equally accurate paid check with one step left", () => {
    const first = runFog({ ...c, horizon: 1, accuracy: c.sensor }, "adaptive").frames[0];
    expect(first.tree?.scan).toBeCloseTo(2.5 + c.fee);
    expect(first.request).toBe(false);
  });
  it("can reserve the last call for a later junction", () => {
    const here = lookAhead(0.83, 1, 1, 0.5, c);
    const later = lookAhead(0.83, 2, 1, 0.5, c);
    expect(here.scan).toBeLessThan(here.skip);
    expect(later.scan).toBeGreaterThan(later.skip);
  });
  it("charges the exact number of expanded belief nodes", () => {
    for (const h of [1, 2, 3])
      for (const left of [0, 1, 2, 3]) {
        expect(lookAhead(0.8, h, left, c.drift, c).expanded).toBe(treeSize(h, left));
      }
    expect(treeSize(3, 3)).toBe(43);
    expect(runFog({ ...c, budget: 7 }, "adaptive").frames[0].depth).toBe(1);
    expect(runFog({ ...c, budget: 8 }, "adaptive").frames[0].depth).toBe(2);
  });
  it("respects hard caps and reconciles realized loss for every policy", () => {
    for (const budget of [0, 1, 5, 36, 90])
      for (const calls of [0, 1, 3, 8])
        for (const mode of MODES) {
          const r = runFog({ ...c, budget, calls, horizon: 3 }, mode);
          expect(r.work).toBeLessThanOrEqual(budget);
          expect(r.calls).toBeLessThanOrEqual(calls);
          expect(r.loss).toBeCloseTo(r.misses * 10 + r.work * c.price + r.calls * c.fee);
          expect(r.work).toEqual(r.frames.reduce((s, f) => s + f.monitor + (f.tree?.expanded ?? 0), 0));
          if (!budget || !calls) expect(r.calls).toBe(0);
        }
  });
  it("uses neither hidden outcomes nor unrequested tool reports", () => {
    const world = weather(c);
    const changed = world.map((f) => ({ ...f, clear: f.clear === "N" ? ("S" as const) : ("N" as const), scan: "N" as const }));
    const trace = (w: typeof world) => runFog({ ...c, calls: 0 }, "adaptive", w).frames.map((f) => [f.route, f.posterior]);
    expect(trace(world)).toEqual(trace(changed));
    expect(runFog(c, "adaptive", world).frames[0].request).toBe(runFog(c, "adaptive", changed).frames[0].request);
  });
  it("has both a useful and a misleading verification fixture", () => {
    const a = runFog(c, "adaptive").frames[0],
      b = runFog({ ...c, seed: 7 }, "adaptive").frames[0];
    expect([a.cue, a.report, a.clear]).toEqual(["N", "S", "S"]);
    expect([b.cue, b.report, b.clear]).toEqual(["N", "S", "N"]);
    expect([a.route, b.route]).toEqual(["S", "S"]);
  });
  it("does not treat a known copy as corroboration", () => {
    const echo = runFog({ ...c, source: "echo" }, "plan");
    const checked = runFog({ ...c, source: "dedup" }, "plan");
    expect(echo.frames[0].posterior).toBeCloseTo((0.75 * 0.92) / (0.75 * 0.92 + 0.25 * 0.08));
    expect(checked.frames[0].posterior).toBeCloseTo(0.75);
    expect(checked.calls).toBe(0);
  });
  it("fits on a fixed independent history", () => {
    const fit = fitTransition({ ...c, model: "fitted" });
    expect(fit.rate).toBe((fit.flips + 1) / 22);
    expect(fit).toEqual(fitTransition({ ...c, seed: 55, model: "fitted" }));
  });
  it("compares aligned seeds with deterministic results", () => {
    const rows = pairedFog(c);
    expect(rows).toEqual(pairedFog(c));
    expect(rows.flat()).toHaveLength(120);
    for (const [i, group] of rows.entries()) {
      expect(group.map((r) => r.mode)).toEqual(MODES);
      expect(group.every((r) => r.seed === i + c.seed && r.misses <= STAGES && r.brier >= 0 && r.brier <= 1)).toBe(true);
    }
  });
  it("keeps the four original grid examples tied to observability", () => {
    const check = (full: boolean) =>
      (["goal", "utility"] as const).map((mode) => {
        const frames = runAgent(mode, { ...defaultAgentEnv(), fullyObservable: full });
        return [frames.length - 1, frames[frames.length - 1].totalReward];
      });
    expect(check(false)).toEqual([
      [15, -25],
      [23, -23],
    ]);
    expect(check(true)).toEqual([
      [13, -23],
      [17, -17],
    ]);
  });
});
