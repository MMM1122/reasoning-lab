import { describe, expect, it } from "vitest";
import { addEdge, dSeparated, enumerationAsk, fullJoint, gibbsSampling, likelihoodWeighting, makeNode, markovBlanketProbability, rejectionSampling, validate, variableElimination, type BayesNet } from "@/lib/algorithms/bayes";
import { countRows, cptError, hasFalseCertainty, laplaceEstimate, learnNet, learningCurve, mlEstimate, sampleCases } from "@/lib/algorithms/bnLearn";
import { BN_PRESETS } from "@/data/presets/bayes";
import { NB_SCENARIOS, nbPosterior, nbTable, sampleExamples, trainNb, truePosterior } from "@/lib/algorithms/naiveBayes";
import { BP_CASES, BP_KEYS, bpTable, factorGraph, fvKey, hasLoop, loopyBp, treeBp } from "@/lib/algorithms/bp";
import { posteriorMarginals } from "@/lib/algorithms/bayes";

// Classic burglary network (numbers from the widely used textbook example)
const burglary: BayesNet = {
  nodes: [
    makeNode("B", [], [0.001], 0, 0),
    makeNode("E", [], [0.002], 0, 0),
    makeNode("A", ["B", "E"], [0.001, 0.29, 0.94, 0.95], 0, 0),
    makeNode("J", ["A"], [0.05, 0.9], 0, 0),
    makeNode("M", ["A"], [0.01, 0.7], 0, 0),
  ],
};

describe("Bayesian networks", () => {
  it("joint distribution sums to one", () => {
    const total = fullJoint(burglary).reduce((s, r) => s + r.p, 0);
    expect(total).toBeCloseTo(1, 12);
  });
  it("enumeration matches the hand-calculated P(B | j, m) ≈ 0.284", () => {
    const r = enumerationAsk(burglary, "B", { J: true, M: true });
    expect(r.posterior).toBeCloseTo(0.2842, 3);
    expect(r.unnormalized.true + r.unnormalized.false).toBeCloseTo(r.evidenceProb, 12);
  });
  it("hand calculation: medical test posterior", () => {
    // P(D)=0.01, sensitivity 0.9, false positive 0.05 → P(D|+) = 0.009/(0.009+0.0495)
    const net: BayesNet = { nodes: [makeNode("D", [], [0.01], 0, 0), makeNode("T", ["D"], [0.05, 0.9], 0, 0)] };
    expect(enumerationAsk(net, "D", { T: true }).posterior).toBeCloseTo(0.009 / (0.009 + 0.0495), 10);
  });
  it("variable elimination agrees with enumeration", () => {
    for (const q of ["B", "E", "A"]) {
      const e = enumerationAsk(burglary, q, { J: true, M: false });
      const v = variableElimination(burglary, q, { J: true, M: false });
      expect(v.posterior).toBeCloseTo(e.posterior, 10);
    }
  });
  it("explaining away: learning E lowers P(B | A)", () => {
    const pBA = enumerationAsk(burglary, "B", { A: true }).posterior;
    const pBAE = enumerationAsk(burglary, "B", { A: true, E: true }).posterior;
    expect(pBAE).toBeLessThan(pBA);
  });
  it("rejects cyclic networks", () => {
    const net: BayesNet = { nodes: [makeNode("X", ["Y"], [0.5, 0.5], 0, 0), makeNode("Y", ["X"], [0.5, 0.5], 0, 0)] };
    expect(() => validate(net)).toThrow();
    expect(() => addEdge(burglary, "J", "B")).toThrow();
  });
  it("rejection sampling approximates the exact answer (seeded)", () => {
    const r = rejectionSampling(burglary, "A", { J: true }, 200000, 42);
    const exact = enumerationAsk(burglary, "A", { J: true }).posterior;
    expect(Math.abs(r.estimate - exact)).toBeLessThan(0.03);
    const again = rejectionSampling(burglary, "A", { J: true }, 200000, 42);
    expect(again.estimate).toBe(r.estimate);
  });
  it("d-separation on chain, fork and collider", () => {
    expect(dSeparated(burglary, "B", "J", [])).toBe(false); // chain open
    expect(dSeparated(burglary, "B", "J", ["A"])).toBe(true); // chain blocked
    expect(dSeparated(burglary, "J", "M", ["A"])).toBe(true); // fork blocked
    expect(dSeparated(burglary, "B", "E", [])).toBe(true); // collider blocks
    expect(dSeparated(burglary, "B", "E", ["A"])).toBe(false); // conditioning on collider opens
    expect(dSeparated(burglary, "B", "E", ["J"])).toBe(false); // descendant of collider opens
  });
});

describe("approximate inference", () => {
  // a network where the evidence is not rare, so all samplers converge with modest sample sizes
  const sprinkler: BayesNet = {
    nodes: [
      makeNode("C", [], [0.5], 0, 0),
      makeNode("S", ["C"], [0.5, 0.1], 0, 0),
      makeNode("R", ["C"], [0.2, 0.8], 0, 0),
      makeNode("W", ["S", "R"], [0.0, 0.9, 0.9, 0.99], 0, 0),
    ],
  };
  const ev = { W: true };
  const exact = enumerationAsk(sprinkler, "R", ev).posterior;

  it("likelihood weighting converges to the exact posterior and is reproducible", () => {
    const lw = likelihoodWeighting(sprinkler, "R", ev, 20000, 3);
    expect(Math.abs(lw.estimate - exact)).toBeLessThan(0.02);
    expect(likelihoodWeighting(sprinkler, "R", ev, 2000, 9)).toEqual(likelihoodWeighting(sprinkler, "R", ev, 2000, 9));
    expect(lw.ess).toBeGreaterThan(0);
    expect(lw.ess).toBeLessThanOrEqual(20000);
  });
  it("likelihood weighting never rejects: it handles rare evidence where rejection sampling starves", () => {
    const rej = rejectionSampling(burglary, "B", { J: true, M: true }, 5000, 1);
    const lw = likelihoodWeighting(burglary, "B", { J: true, M: true }, 5000, 1);
    expect(rej.accepted).toBeLessThan(50);
    expect(lw.totalWeight).toBeGreaterThan(0);
  });
  it("Markov blanket probability matches enumeration given all other variables", () => {
    const a = { C: true, S: false, W: true };
    const mb = markovBlanketProbability(sprinkler, "R", { ...a, R: false });
    expect(mb).toBeCloseTo(enumerationAsk(sprinkler, "R", a).posterior, 12);
  });
  it("Gibbs sampling converges to the exact posterior", () => {
    const g = gibbsSampling(sprinkler, "R", ev, 20000, 5, 200);
    expect(Math.abs(g.estimate - exact)).toBeLessThan(0.02);
    expect(g.steps.every((s) => s.variable !== "W")).toBe(true); // evidence is never resampled
  });
});

describe("learning network tables from data", () => {
  const net = (id: string) => BN_PRESETS.find((p) => p.id === id)!.net;
  it("counts per parent configuration, ML and Laplace estimates, and both converge to the truth", () => {
    const bn = net("credit");
    const cases = sampleCases(bn, 100, 1);
    expect(cases).toHaveLength(100);
    // seed 1: 49 stable-income, low-debt borrowers and no default among them
    const def = countRows(bn, cases, "Default");
    expect(def).toEqual([{ n: 15, k: 3 }, { n: 7, k: 6 }, { n: 49, k: 0 }, { n: 29, k: 7 }]);
    expect(def.reduce((s, r) => s + r.n, 0)).toBe(100);
    expect(mlEstimate(def[2])).toBe(0);
    expect(laplaceEstimate(def[2])).toBeCloseTo(1 / 51, 12);
    expect(mlEstimate({ n: 0, k: 0 })).toBeNull();
    const ml = learnNet(bn, cases, "ml");
    expect(hasFalseCertainty(bn, ml)).toBe(true);
    expect(hasFalseCertainty(bn, learnNet(bn, cases, "laplace"))).toBe(false);
    expect(cptError(bn, bn)).toBe(0);
    const pin = (rows: ReturnType<typeof learningCurve>) => rows.map((r) => `${r.n}:${r.ml.toFixed(4)}/${r.laplace.toFixed(4)}/${r.mlCertain}`).join(" ");
    expect(pin(learningCurve(bn))).toBe("10:0.1877/0.1311/20 30:0.1267/0.0953/20 100:0.0655/0.0579/6 300:0.0329/0.0320/0 1000:0.0185/0.0182/0 3000:0.0110/0.0109/0");
    // rare parent configurations: the burglary network's tables stay poor, and smoothing hurts at 10 cases
    const b = learningCurve(net("burglary"));
    expect(b[0].laplace).toBeGreaterThan(b[0].ml);
    expect(b.at(-1)!.mlCertain).toBe(19);
    expect(pin(learningCurve(net("medical")))).toBe("10:0.2008/0.2126/20 30:0.1586/0.1667/20 100:0.1331/0.1443/19 300:0.0625/0.0740/19 1000:0.0356/0.0357/13 3000:0.0174/0.0188/3");
  });
});

describe("belief propagation", () => {
  it("is exact on polytrees, sends two messages per edge, and uses the presets' tables", () => {
    for (const key of ["burglary", "medical", "chain"]) {
      const { net, evidence } = BP_CASES[key]();
      const preset = BN_PRESETS.find((p) => p.id === key)!;
      expect(net.nodes.map((n) => [n.id, n.parents, n.cpt])).toEqual(preset.net.nodes.map((n) => [n.id, n.parents, n.cpt]));
      const g = factorGraph(net, evidence);
      expect(hasLoop(g)).toBe(false);
      const run = treeBp(g);
      expect(run.messages).toHaveLength(2 * g.edges.length);
      const exact = posteriorMarginals(net, evidence);
      for (const v of g.vars) expect(run.beliefs[v]).toBeCloseTo(exact[v], 12);
      // the same holds for every single-variable evidence pattern
      for (const v of g.vars)
        for (const x of [true, false]) {
          const ev = { [v]: x };
          const r = treeBp(factorGraph(net, ev)).beliefs;
          const ex = posteriorMarginals(net, ev);
          for (const w of g.vars) expect(r[w]).toBeCloseTo(ex[w], 10);
        }
    }
    // each message is sent only after its sender has heard from all its other neighbours
    const { net, evidence } = BP_CASES.burglary();
    const run = treeBp(factorGraph(net, evidence));
    const sent = new Set<string>();
    const g = factorGraph(net, evidence);
    for (const m of run.messages) {
      if (m.kind === "vf") for (const [fi, w] of g.edges) if (w === m.from && g.factors[fi].id !== m.to) expect(sent.has(`${g.factors[fi].id}>${w}`)).toBe(true);
      if (m.kind === "fv") for (const w of g.factors.find((f) => f.id === m.from)!.scope) if (w !== m.to) expect(sent.has(`${w}>${m.from}`)).toBe(true);
      sent.add(`${m.from}>${m.to}`);
    }
    expect(fvKey(2, "Alarm")).toBe("f2>Alarm");
    expect(() => treeBp(factorGraph(BP_CASES.credit().net, {}))).toThrow(/loop/);
  });

  it("finds loopy belief propagation close on the credit network and off on the diamond", () => {
    const credit = BP_CASES.credit();
    const r = loopyBp(factorGraph(credit.net, credit.evidence));
    expect(r.converged).toBe(true);
    const exact = posteriorMarginals(credit.net, credit.evidence);
    expect(Math.abs(r.history.at(-1)!.Default - exact.Default)).toBeGreaterThan(0.003);
    expect(Math.abs(r.history.at(-1)!.Default - exact.Default)).toBeLessThan(0.01);
    expect(r.history[0].Economy).toBe(0.5);
    const d = BP_CASES.diamond();
    expect(posteriorMarginals(d.net, d.evidence).A).toBeCloseTo(0.905, 12);
    expect(BP_KEYS).toEqual(["burglary", "medical", "chain", "credit", "diamond"]);
    expect(bpTable().map((x) => `${x.key}:${+x.loop}/${x.iterations}/${x.maxError.toFixed(4)}/${x.worst}`)).toEqual([
      "burglary:0/6/0.0000/Earthquake",
      "medical:0/5/0.0000/Test2",
      "chain:0/6/0.0000/Y",
      "credit:1/20/0.0039/Default",
      "diamond:1/69/0.0908/C",
    ]);
  });
});

describe("naive Bayes", () => {
  it("counts with Laplace smoothing and multiplies likelihood ratios into the exact Bayes posterior", () => {
    const s = NB_SCENARIOS.independent;
    const rows = sampleExamples(s, 200, 1);
    const m = trainNb(rows, 4);
    expect([m.n, m.nSpam, m.countSpam, m.countHam]).toEqual([200, 56, [33, 45, 7, 11], [17, 23, 73, 60]]);
    expect(m.prior).toBeCloseTo(57 / 202, 12);
    expect(m.pSpam[1]).toBeCloseTo(46 / 58, 12);
    // the odds product equals Bayes' rule computed directly from the learned tables
    for (let mask = 0; mask < 16; mask++) {
      const f = [0, 1, 2, 3].map((i) => Boolean((mask >> i) & 1));
      let ps = m.prior,
        ph = 1 - m.prior;
      f.forEach((x, i) => {
        ps *= x ? m.pSpam[i] : 1 - m.pSpam[i];
        ph *= x ? m.pHam[i] : 1 - m.pHam[i];
      });
      expect(nbPosterior(m, f).posterior).toBeCloseTo(ps / (ps + ph), 12);
    }
    // the true posterior is the empirical frequency in a large sample
    const big = sampleExamples(s, 200000, 7).filter((r) => r.f.join() === [false, true, false, false].join());
    expect(big.filter((r) => r.spam).length / big.length).toBeCloseTo(truePosterior(s, [false, true, false, false]), 2);
    // the copy always equals "free"
    expect(sampleExamples(NB_SCENARIOS.copied, 500, 3).every((r) => r.f[4] === r.f[1])).toBe(true);
    expect(truePosterior(NB_SCENARIOS.copied, [false, true, false, false, false])).toBeNaN();
  });

  it("double-counts a copied word, and more data does not fix it", () => {
    const c = NB_SCENARIOS.copied;
    const m = trainNb(sampleExamples(c, 200, 1), 5);
    const once = nbPosterior(trainNb(sampleExamples(NB_SCENARIOS.independent, 200, 1), 4), [false, true, false, false]);
    const twice = nbPosterior(m, [false, true, false, false, true]);
    expect(twice.posteriorOdds).toBeCloseTo(once.posteriorOdds * twice.ratios[1], 10);
    expect([once.posterior.toFixed(3), twice.posterior.toFixed(3), truePosterior(c, [false, true, false, false, true]).toFixed(3)]).toEqual(["0.681", "0.911", "0.681"]);
    const table = nbTable();
    expect(table.map((r) => `${r.scenario}-${r.size}:${r.accuracy.toFixed(4)}/${r.gap.toFixed(4)}`)).toEqual([
      "independent-10:0.7825/0.1449",
      "independent-50:0.8492/0.0752",
      "independent-200:0.8636/0.0305",
      "independent-1000:0.8682/0.0113",
      "independent-5000:0.8683/0.0055",
      "copied-10:0.7893/0.1495",
      "copied-50:0.8290/0.0999",
      "copied-200:0.8407/0.0840",
      "copied-1000:0.8303/0.0970",
      "copied-5000:0.8299/0.0979",
    ]);
    expect(new Set(table.map((r) => r.bayesAccuracy.toFixed(4)))).toEqual(new Set(["0.8681"]));
  });
});
