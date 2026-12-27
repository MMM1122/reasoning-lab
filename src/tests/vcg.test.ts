import { describe, expect, it } from "vitest";
import { bestAllocation, bestMisreport, bundleValue, payYourBid, randomValuations, utility, VALUE_KINDS, vcg, VCG_PRESETS, vcgRow, type Valuation } from "@/lib/algorithms/vcg";
import { VCG_RECORDED } from "@/labs/multi-agent/VcgLab";
import { mulberry32 } from "@/lib/random/rng";

const randVals = (r: () => number): Valuation[] =>
  [0, 1, 2].map(() => {
    const a = Math.floor(r() * 101),
      b = Math.floor(r() * 101);
    return [a, b, Math.floor(r() * 251)] as Valuation;
  });

describe("the VCG mechanism", () => {
  it("the allocation maximises reported welfare over every assignment of the two items", () => {
    const r = mulberry32(1);
    for (let k = 0; k < 200; k++) {
      const v = randVals(r);
      const al = bestAllocation(v);
      for (let a = -1; a < 3; a++) for (let b = -1; b < 3; b++) expect(v.reduce((s, x, i) => s + bundleValue(x, a === i, b === i), 0)).toBeLessThanOrEqual(al.welfare);
    }
  });
  it("with one item VCG is the second-price auction", () => {
    const r = mulberry32(2);
    for (let k = 0; k < 100; k++) {
      const bids = [r(), r(), r()].map((x) => Math.floor(x * 100));
      const o = vcg(bids.map((b) => [b, 0, b] as Valuation));
      const top = Math.max(...bids);
      const winner = o.bundles.findIndex((b) => b !== null);
      if (top === 0) continue;
      expect(bids[winner]).toBe(top);
      expect(o.payments[winner]).toBe([...bids].sort((a, b) => b - a)[1]);
    }
  });
  it("payments are never negative or above the winner's reported value, and losers pay nothing", () => {
    const r = mulberry32(3);
    for (let k = 0; k < 300; k++) {
      const o = vcg(randVals(r));
      o.payments.forEach((p, i) => {
        expect(p).toBeGreaterThanOrEqual(0);
        expect(p).toBeLessThanOrEqual(o.reported[i]);
        if (o.bundles[i] === null) expect(p).toBe(0);
      });
    }
  });
  it("truth-telling is a best report under VCG; under pay-your-bid shading pays", () => {
    const r = mulberry32(4);
    for (let k = 0; k < 6; k++) {
      const truth = randVals(r);
      for (let i = 0; i < 3; i++) expect(bestMisreport("vcg", truth, i, 10).gain).toBeLessThanOrEqual(1e-9);
    }
    // random lies (off the grid too) never beat the truth under VCG
    for (let k = 0; k < 2000; k++) {
      const truth = randVals(r);
      const i = k % 3;
      const lie: Valuation = [Math.floor(r() * 120), Math.floor(r() * 120), Math.floor(r() * 300)];
      expect(utility("vcg", truth, i, lie)).toBeLessThanOrEqual(utility("vcg", truth, i, truth[i]) + 1e-9);
    }
    expect(bestMisreport("pay", VCG_PRESETS[0].vals, 1).gain).toBe(15);
    expect(payYourBid(VCG_PRESETS[0].vals).payments).toEqual([0, 60, 60]);
  });
  it("the examples: complements 40 + 40, zero revenue, substitutes", () => {
    const [c, z, s] = VCG_PRESETS.map((p) => vcg(p.vals));
    expect(c.payments).toEqual([0, 40, 40]);
    expect(z.payments).toEqual([0, 0, 0]);
    expect(z.alloc.welfare).toBe(200);
    expect(s.bundles).toEqual(["A", null, "B"]);
    expect(s.payments).toEqual([40, 0, 40]);
  });
  it("random valuations are multiples of 5 with the right bundle rule", () => {
    for (const kind of VALUE_KINDS)
      for (let s = 1; s <= 20; s++)
        for (const [a, b, ab] of randomValuations(kind, s)) {
          expect([a % 5, b % 5, ab % 5]).toEqual([0, 0, 0]);
          if (kind === "additive") expect(ab).toBe(a + b);
          if (kind === "substitutes") expect(ab).toBe(Math.max(a, b));
          if (kind === "complements") expect(ab - a - b >= 0 && ab - a - b <= 50).toBe(true);
        }
  });
  it("the recorded table matches a fresh run", () => {
    const fresh = VALUE_KINDS.map((k) => vcgRow(k)).map((r) => [r.kind, r.welfare, r.vcgRevenue, r.payTruthRevenue, r.vcgGain, r.payGain, r.vcgLiars, r.payLiars, r.of]);
    expect(fresh).toEqual(VCG_RECORDED);
  }, 120000);
});
