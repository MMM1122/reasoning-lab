import { describe, expect, it } from "vitest";
import { BN_PRESETS } from "@/data/presets/bayes";
import { enumerationAsk } from "@/lib/algorithms/bayes";
import { allEntries, derivativeAt, entryLabel, posteriorAt, sensitivity, sensitivityRows, withEntry } from "@/lib/algorithms/cptSensitivity";
import { SENS_PRESETS, SENS_RECORDED } from "@/labs/bayesian/CptSensitivityLab";

const preset = (id: string) => BN_PRESETS.find((p) => p.id === id)!;

describe("posterior sensitivity to one CPT entry", () => {
  it("the ratio of two linear functions matches enumeration at every θ for every entry", () => {
    for (const id of SENS_PRESETS) {
      const p = preset(id);
      for (const e of allEntries(p.net)) {
        const s = sensitivity(p.net, p.query, p.evidence, e);
        for (const th of [0.03, 0.2, 0.5, 0.77, 0.99]) {
          const exact = enumerationAsk(withEntry(p.net, e, th), p.query, p.evidence);
          expect(posteriorAt(s, th)).toBeCloseTo(exact.posterior, 12);
          // P(e) itself is linear in θ
          expect(s.gamma * th + s.delta).toBeCloseTo(exact.evidenceProb, 14);
        }
      }
    }
  });

  it("the derivative agrees with a central finite difference and the posterior is monotone", () => {
    for (const id of SENS_PRESETS) {
      const p = preset(id);
      for (const e of allEntries(p.net)) {
        const s = sensitivity(p.net, p.query, p.evidence, e);
        for (const th of [0.1, 0.4, 0.8]) {
          const h = 1e-6;
          const fd = (posteriorAt(s, th + h) - posteriorAt(s, th - h)) / (2 * h);
          expect(Math.abs(derivativeAt(s, th) - fd)).toBeLessThan(1e-5 * Math.max(1, Math.abs(fd)));
        }
        const ys = Array.from({ length: 51 }, (_, i) => posteriorAt(s, 0.01 + (0.98 * i) / 50));
        const diffs = ys.slice(1).map((y, i) => y - ys[i]);
        expect(diffs.every((d) => d >= -1e-12) || diffs.every((d) => d <= 1e-12)).toBe(true);
      }
    }
  });

  it("an entry of a variable with no observed descendant leaves the posterior alone", () => {
    const p = preset("medical");
    for (const config of [0, 1]) {
      const s = sensitivity(p.net, p.query, p.evidence, { node: "Test2", config });
      expect(Math.abs(s.alpha)).toBeLessThan(1e-15);
      expect(Math.abs(s.gamma)).toBeLessThan(1e-15);
    }
  });

  it("the recorded table is the five steepest entries of each network", () => {
    const rows: typeof SENS_RECORDED = [];
    for (const id of SENS_PRESETS) {
      const p = preset(id);
      const sorted = sensitivityRows(p.net, p.query, p.evidence).sort((a, b) => Math.abs(b.derivative) - Math.abs(a.derivative));
      for (const r of sorted.slice(0, 5)) rows.push([id, entryLabel(p.net, r.entry), r.theta, Number(r.derivative.toFixed(3)), Number(r.down.toFixed(4)), Number(r.up.toFixed(4))]);
    }
    expect(rows.map((r) => r.map((x) => (typeof x === "number" ? Number(x.toFixed(4)) + 0 : x)))).toEqual(SENS_RECORDED.map((r) => r.map((x) => (typeof x === "number" ? x + 0 : x))));
  });

  it("in the burglary network the false-alarm rate matters far more than the alarm's reliability", () => {
    const p = preset("burglary");
    const rows = sensitivityRows(p.net, p.query, p.evidence);
    const fa = rows.find((r) => entryLabel(p.net, r.entry) === "P(Alarm | ¬Burglary, ¬Earthquake)")!;
    const rel = rows.find((r) => entryLabel(p.net, r.entry) === "P(Alarm | Burglary, ¬Earthquake)")!;
    expect(fa.posterior.toFixed(3)).toBe("0.284");
    expect(fa.up.toFixed(3)).toBe("0.071");
    expect(rel.up.toFixed(3)).toBe("0.286");
    expect(Math.abs(fa.up - fa.posterior)).toBeGreaterThan(50 * Math.abs(rel.up - rel.posterior));
  });
});
