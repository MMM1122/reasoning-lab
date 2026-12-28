import { describe, expect, it } from "vitest";
import { acRow, AC_DEFAULTS, AC_METHODS, runAc } from "@/lib/algorithms/actorCritic";
import { corridorValue, corridorValues, P_STAR } from "@/lib/algorithms/reinforce";
import { AC_RECORDED } from "@/labs/reinforcement/ActorCriticLab";
import { PG_RECORDED } from "@/labs/reinforcement/PolicyGradientLab";

describe("one-step actor-critic on the switched corridor", () => {
  it("runs are reproducible from the seed and every episode ends at the goal", () => {
    const a = runAc("cells", { ...AC_DEFAULTS.cells, episodes: 50, seed: 7 });
    const b = runAc("cells", { ...AC_DEFAULTS.cells, episodes: 50, seed: 7 });
    expect(a).toEqual(b);
    expect(a.episodes.every((e) => e.ret === -e.length && e.length >= 3)).toBe(true);
  });
  it("the TD error of a step between cells is −1 under the aliased critic, so its mean is −1 until the final step", () => {
    const r = runAc("aliased", { ...AC_DEFAULTS.aliased, episodes: 1, seed: 33001 });
    const e = r.episodes[0];
    // all but the last step have δ = −1; the last has δ = −1 − V_before, so the mean exceeds −1 only through that step
    expect(e.v[0]).toBe(e.v[1]);
    expect(e.meanDelta).toBeGreaterThan(-1);
  });
  it("with the critic fixed at the true values and the actor frozen, the expected TD error from each cell is zero", () => {
    for (const p of [0.3, P_STAR, 0.8]) {
      const V = corridorValues(p);
      const next = [
        [0, 1],
        [2, 0],
        [1, 3],
      ];
      for (let s = 0; s < 3; s++) {
        const val = (c: number) => (c === 3 ? 0 : V[c]);
        const exp = (1 - p) * (-1 + val(next[s][0]) - V[s]) + p * (-1 + val(next[s][1]) - V[s]);
        expect(Math.abs(exp)).toBeLessThan(1e-9);
      }
    }
  });
  it("the critic that sees the cell learns values close to the true values of its final policy", () => {
    const r = runAc("cells", { ...AC_DEFAULTS.cells, episodes: 2000, seed: 33001 });
    const truth = corridorValues(r.p);
    r.episodes.at(-1)!.v.forEach((v, i) => expect(Math.abs(v - truth[i])).toBeLessThan(3));
    expect(Math.abs(r.p - P_STAR)).toBeLessThan(0.05);
  });
  it("the aliased critic drives π(right) towards 1", () => {
    const r = runAc("aliased", { ...AC_DEFAULTS.aliased, episodes: 500, seed: 33002 });
    expect(r.p).toBeGreaterThan(0.99);
    expect(corridorValue(r.p)).toBeLessThan(-100);
  });
  it("the REINFORCE rows agree with the policy-gradient lab's own table", () => {
    for (const m of ["reinforce", "baseline"] as const) {
      const row = AC_RECORDED.find((r) => r.critic === m)!;
      expect(row.p).toEqual(PG_RECORDED[m].p);
      expect(row.value).toEqual(PG_RECORDED[m].value);
    }
  });
  it("the recorded table is what the procedures produce", () => {
    expect(AC_METHODS.map((m) => acRow(m))).toEqual(AC_RECORDED);
  }, 120000);
});
