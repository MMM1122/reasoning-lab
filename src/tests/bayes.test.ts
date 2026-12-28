import { describe, expect, it } from "vitest";
import { addEdge, dSeparated, enumerationAsk, fullJoint, gibbsSampling, likelihoodWeighting, makeNode, markovBlanketProbability, rejectionSampling, validate, variableElimination, type BayesNet } from "@/lib/algorithms/bayes";
import { countRows, cptError, hasFalseCertainty, laplaceEstimate, learnNet, learningCurve, mlEstimate, sampleCases } from "@/lib/algorithms/bnLearn";
import { BN_PRESETS } from "@/data/presets/bayes";
import { agreement, kmeans, kmLabels, kmPoints, kmTable, means, nearest, startIndices, KM_KEYS } from "@/lib/algorithms/kmeans";
import { bestOrder, elimTable, ELIM_CASES, greedyOrder, hiddenVars, initialScopes, ORDER_KEYS, runOrder } from "@/lib/algorithms/elimOrder";
import { enumerationAsk as enumAsk, variableElimination as veRun } from "@/lib/algorithms/bayes";
import { allDags, classKey, edgeCount, logLik, paramCount, pick, scoreAll, slCounts, slTable, SL_TRUTHS, type SlGraph } from "@/lib/algorithms/structure";
import { kalman, kfTable, kfTrack, particleTrack, steadyGain, KF_STEPS } from "@/lib/algorithms/kalman";
import { autocorr, effectiveSize, metropolis, mhDensity, mhLogDensity, mhTable, MH_STEPS } from "@/lib/algorithms/metropolis";
import { biasVariance, bvBest, bvFit, bvGrid, bvSet, bvTable, bvTrue, growRegTree, knnRegress, regTreePredict, BV_SIGMA } from "@/lib/algorithms/biasVariance";
import { bagCurves, bagPredict, bagRow, bagTrees, growCart, singleTreeFresh, treeLeaves, treePredict, BAG_DEPTHS } from "@/lib/algorithms/bagging";
import { adaboost, boostCurves, boostData, boostTable, ensemblePredict, stumpPredict, BOOST_KEYS } from "@/lib/algorithms/adaboost";
import { knn, knnData, knnRegions, knnTable, KNN_KEYS } from "@/lib/algorithms/knn";
import { em, ellipse, emTable, hardAssign, logWeightedDensity, mStep, responsibilities } from "@/lib/algorithms/em";
import { perceptronData, perceptronFeatures, perceptronTable, score, trainPerceptron } from "@/lib/algorithms/perceptron";
import { aggregate, gradient, LOGISTIC_DEFAULTS, logisticProb, logisticTable, objective, sigmoid, trainLogistic } from "@/lib/algorithms/logistic";
import { entropy, growTree, informationGain, treeProb, treeStats, treeTable } from "@/lib/algorithms/decisionTree";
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

describe("decision-tree learning", () => {
  it("computes entropy and information gain, and splits on the word with the largest gain", () => {
    expect(entropy(4, 8)).toBe(1);
    expect(entropy(0, 5)).toBe(0);
    expect(entropy(3, 4)).toBeCloseTo(0.811278, 6);
    const toy = [
      ...[true, true, true, false].map((spam) => ({ spam, f: [true] })),
      ...[true, false, false, false].map((spam) => ({ spam, f: [false] })),
    ];
    expect(informationGain(toy, 0)).toBeCloseTo(1 - entropy(3, 4), 12);
    const s = NB_SCENARIOS.independent;
    const rows = sampleExamples(s, 200, 1);
    const gains = [0, 1, 2, 3].map((i) => informationGain(rows, i));
    expect(gains.map((g) => g.toFixed(4))).toEqual(["0.1607", "0.2685", "0.0989", "0.0328"]);
    const t2 = growTree(rows, 4, 2);
    expect(t2.kind === "split" && t2.feature).toBe(1);
    // every split node's gain is the best available at that node, and leaves hold Laplace-smoothed shares
    const check = (node: ReturnType<typeof growTree>, rs: typeof rows, used: number[]) => {
      if (node.kind === "leaf") return expect(node.p).toBeCloseTo((rs.filter((r) => r.spam).length + 1) / (rs.length + 2), 12);
      for (let i = 0; i < 4; i++) if (!used.includes(i)) expect(informationGain(rs, i)).toBeLessThanOrEqual(node.gain + 1e-12);
      check(node.yes, rs.filter((r) => r.f[node.feature]), [...used, node.feature]);
      check(node.no, rs.filter((r) => !r.f[node.feature]), [...used, node.feature]);
    };
    check(growTree(rows, 4, 4), rows, []);
    expect([1, 2, 3, 4].map((d) => treeStats(growTree(rows, 4, d)).leaves)).toEqual([2, 4, 7, 11]);
    // at depth 2, "free" without "offer" still lands on a not-spam leaf; with "offer" too it is spam
    expect(treeProb(t2, [false, true, false, false])).toBeLessThan(0.5);
    expect(treeProb(t2, [true, true, false, false])).toBeGreaterThan(0.5);
  });

  it("is unchanged by a copied word, unlike naive Bayes, and matches the recorded table", () => {
    const ind = sampleExamples(NB_SCENARIOS.independent, 500, 2);
    const cop = sampleExamples(NB_SCENARIOS.copied, 500, 2);
    expect(cop.map((r) => r.f.slice(0, 4))).toEqual(ind.map((r) => r.f));
    for (const d of [1, 2, 3, 4]) expect(JSON.stringify(growTree(cop, 5, d))).toBe(JSON.stringify(growTree(ind, 4, d)));
    expect(treeStats(growTree(cop, 5, 4)).features).not.toContain(4);
    const f3 = (x: number) => x.toFixed(4);
    expect(treeTable().map((r) => `${r.scenario}-${r.size}:${r.tree.map(f3).join("/")}/${f3(r.nb)}`)).toEqual([
      "independent-10:0.7500/0.8067/0.7903/0.7903/0.7825",
      "independent-50:0.7901/0.8212/0.8213/0.8290/0.8492",
      "independent-200:0.8085/0.8164/0.8513/0.8561/0.8636",
      "independent-1000:0.8064/0.8147/0.8608/0.8645/0.8682",
      "independent-5000:0.8049/0.8186/0.8608/0.8664/0.8683",
      "copied-10:0.7500/0.8067/0.7903/0.7903/0.7893",
      "copied-50:0.7901/0.8212/0.8213/0.8290/0.8290",
      "copied-200:0.8085/0.8164/0.8513/0.8561/0.8407",
      "copied-1000:0.8064/0.8147/0.8608/0.8645/0.8303",
      "copied-5000:0.8049/0.8186/0.8608/0.8664/0.8299",
    ]);
  });
});

describe("logistic regression", () => {
  it("has the right gradient, lowers the objective every epoch and converges", () => {
    const s = NB_SCENARIOS.independent;
    const rows = sampleExamples(s, 200, 1);
    const pats = aggregate(rows);
    expect(pats.reduce((n, p) => n + p.spam + p.ham, 0)).toBe(200);
    // finite differences agree with the analytic gradient
    const w = [-0.5, 0.3, 1.2, -0.7, 0.1];
    const g = gradient(pats, w, 0.001);
    for (let i = 0; i < w.length; i++) {
      const h = 1e-6;
      const up = w.map((x, j) => (j === i ? x + h : x)),
        dn = w.map((x, j) => (j === i ? x - h : x));
      expect(g[i]).toBeCloseTo((objective(pats, up, 0.001) - objective(pats, dn, 0.001)) / (2 * h), 6);
    }
    const run = trainLogistic(rows, 4);
    expect(run.loss[0]).toBeCloseTo(Math.log(2), 12);
    for (let e = 1; e < run.loss.length; e++) expect(run.loss[e]).toBeLessThanOrEqual(run.loss[e - 1] + 1e-15);
    expect(Math.max(...gradient(pats, run.history.at(-1)!, LOGISTIC_DEFAULTS.lambda).map(Math.abs))).toBeLessThan(1e-9);
    expect(run.history.at(-1)!.map((x) => x.toFixed(3))).toEqual(["-2.153", "2.147", "3.605", "-2.348", "-1.178"]);
    expect(sigmoid(0)).toBe(0.5);
    expect(logisticProb([0, 1], [true])).toBeCloseTo(sigmoid(1), 12);
  });

  it("shares weight equally between a word and its copy, and matches the recorded table", () => {
    const run = trainLogistic(sampleExamples(NB_SCENARIOS.copied, 200, 1), 5);
    for (const w of run.history) expect(w[2]).toBe(w[5]);
    const last = run.history.at(-1)!;
    expect([last[2].toFixed(3), (last[2] + last[5]).toFixed(3)]).toEqual(["1.861", "3.721"]);
    const f3 = (x: number) => x.toFixed(4);
    expect(logisticTable().map((r) => `${r.scenario}-${r.size}:${f3(r.logistic)}/${f3(r.nb)}/${f3(r.tree)}/${f3(r.logisticGap)}`)).toEqual([
      "independent-10:0.7454/0.7825/0.7903/0.2057",
      "independent-50:0.8478/0.8492/0.8290/0.0836",
      "independent-200:0.8619/0.8636/0.8561/0.0323",
      "independent-1000:0.8680/0.8682/0.8645/0.0173",
      "independent-5000:0.8684/0.8683/0.8664/0.0121",
      "copied-10:0.7405/0.7893/0.7903/0.2151",
      "copied-50:0.8478/0.8290/0.8290/0.0837",
      "copied-200:0.8619/0.8407/0.8561/0.0322",
      "copied-1000:0.8675/0.8303/0.8645/0.0166",
      "copied-5000:0.8680/0.8299/0.8664/0.0107",
    ]);
  });
});

describe("perceptron", () => {
  it("updates only on mistakes, settles on separable labels and cycles on inseparable ones", () => {
    for (const n of [10, 50, 200, 1000]) {
      const rows = perceptronData("clean", n, 1);
      const run = trainPerceptron(rows, 4);
      expect(run.settled).not.toBeNull();
      const w = run.epochWeights.at(-1)!;
      for (const ex of rows) expect(score(w, ex.f) > 0).toBe(ex.spam);
      for (const u of run.updates) {
        const y = u.spam ? 1 : -1;
        expect(y * u.score).toBeLessThanOrEqual(0);
        expect(u.after).toEqual(u.before.map((x, i) => x + y * (i === 0 || u.f[i - 1] ? 1 : 0)));
      }
      expect(run.mistakes.reduce((a, b) => a + b, 0)).toBe(run.updates.length);
    }
    const run = trainPerceptron(perceptronData("noFree", 200, 1), perceptronFeatures("noFree").length);
    expect([run.settled, run.cycle, run.updates.length]).toEqual([null, { start: 1, length: 1 }, 1709]);
    expect(run.mistakes.slice(0, 4)).toEqual([43, 34, 34, 34]);
    for (let e = 1; e <= 50; e++) expect(run.epochWeights[e]).toEqual([1, 4, -2, -2]);
    const noisy = trainPerceptron(perceptronData("noisy", 200, 1), 4);
    expect(noisy.cycle).toEqual({ start: 1, length: 3 });
    for (let e = 1; e + 3 <= 50; e++) expect(noisy.epochWeights[e + 3]).toEqual(noisy.epochWeights[e]);
    expect(noisy.mistakes.slice(1, 7)).toEqual([42, 40, 36, 42, 40, 36]);
  });

  it("matches the recorded comparison with the averaged perceptron and logistic regression", () => {
    const f4 = (x: number) => x.toFixed(4);
    expect(perceptronTable().map((r) => `${r.key}-${r.size}:${r.settled}/${f4(r.perceptron)}/${f4(r.averaged)}/${f4(r.logistic)}`)).toEqual([
      "clean-10:10/0.9140/0.8960/0.8822",
      "clean-50:10/0.9905/0.9898/0.9931",
      "clean-200:10/0.9972/0.9972/0.9956",
      "clean-1000:10/1.0000/1.0000/0.9951",
      "clean-5000:10/1.0000/1.0000/0.9951",
      "noFree-10:6/0.8428/0.8270/0.8417",
      "noFree-50:0/0.8403/0.8468/0.8670",
      "noFree-200:0/0.8551/0.8563/0.8661",
      "noFree-1000:0/0.8709/0.8701/0.8703",
      "noFree-5000:0/0.8512/0.8711/0.8699",
      "noisy-10:6/0.7678/0.7803/0.7454",
      "noisy-50:0/0.8170/0.8271/0.8478",
      "noisy-200:0/0.8420/0.8576/0.8619",
      "noisy-1000:0/0.8239/0.8662/0.8680",
      "noisy-5000:0/0.8275/0.8675/0.8684",
    ]);
  });
});

describe("k-means", () => {
  it("alternates nearest-centroid assignment and mean updates, never raising the sum of squares, and stops at a fixed point", () => {
    for (const key of KM_KEYS)
      for (const k of [2, 3, 4, 5])
        for (const start of [1, 2, 3]) {
          const pts = kmPoints(key);
          const frames = kmeans(pts, k, start);
          expect(new Set(startIndices(pts.length, k, start)).size).toBe(k);
          expect(frames[0].kind).toBe("init");
          for (let i = 2; i < frames.length; i++) expect(frames[i].sse!).toBeLessThanOrEqual(frames[i - 1].sse! + 1e-9);
          for (const f of frames.slice(1)) {
            if (f.kind === "assign") expect(f.assign).toEqual(pts.map((p) => nearest(p, f.centroids)));
          }
          for (let i = 1; i < frames.length; i++) if (frames[i].kind === "update") expect(frames[i].centroids).toEqual(means(pts, frames[i - 1].assign!, frames[i - 1].centroids));
          const last = frames.at(-1)!;
          expect([last.kind, last.changed]).toEqual(["assign", 0]);
          expect(means(pts, last.assign!, last.centroids).map((c) => [c.x.toFixed(9), c.y.toFixed(9)])).toEqual(last.centroids.map((c) => [c.x.toFixed(9), c.y.toFixed(9)]));
        }
    const pts = kmPoints("four");
    expect(pts.length).toBe(80);
    expect([kmeans(pts, 4, 1).at(-1)!.sse!.toFixed(3), kmeans(pts, 4, 3).at(-1)!.sse!.toFixed(3)]).toEqual(["75.019", "44.882"]);
  });

  it("matches the recorded table of random starts", () => {
    expect(kmTable().map((r) => `${r.key}-${r.k}:${r.best.toFixed(3)}/${r.worst.toFixed(3)}/${r.reach}/${r.near}/${r.distinct}/${r.steps.toFixed(2)}`)).toEqual([
      "three-2:396.481/523.701/36/89/4/3.20",
      "three-3:55.402/518.991/76/76/11/3.35",
      "three-4:46.373/385.904/8/36/29/3.98",
      "three-5:37.561/47.236/4/8/66/4.81",
      "four-2:447.730/869.548/63/63/3/3.00",
      "four-3:78.346/567.410/70/70/6/3.62",
      "four-4:44.882/410.877/21/53/25/4.29",
      "four-5:38.285/404.250/2/29/56/4.99",
      "uneven-2:370.493/536.510/56/56/5/4.26",
      "uneven-3:179.530/492.324/62/62/8/6.27",
      "uneven-4:114.202/297.358/6/39/28/6.54",
      "uneven-5:75.544/262.110/16/17/28/7.89",
    ]);
  });
});

describe("EM for a Gaussian mixture", () => {
  it("has responsibilities that sum to 1, never lowers its objective, and refits by weighted means", () => {
    for (const key of KM_KEYS)
      for (const k of [2, 3, 4])
        for (const start of [1, 2]) {
          const pts = kmPoints(key);
          const frames = em(pts, k, start);
          for (const f of frames) for (const r of f.resp) expect(r.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
          for (let i = 1; i < frames.length; i++) expect(frames[i].objective).toBeGreaterThanOrEqual(frames[i - 1].objective - 1e-9);
          const f = frames[1];
          expect(f.comps.reduce((s, g) => s + g.w, 0)).toBeCloseTo(1, 12);
          const r0 = frames[0].resp;
          const n0 = r0.reduce((s, r) => s + r[0], 0);
          expect(f.comps[0].mu.x).toBeCloseTo(r0.reduce((s, r, i) => s + r[0] * pts[i].x, 0) / n0, 12);
          expect(mStep(pts, r0)).toEqual(f.comps);
        }
    // a responsibility is the normalised weighted density
    const pts = kmPoints("uneven");
    const frames = em(pts, 3, 29);
    const last = frames.at(-1)!;
    const l = last.comps.map((g) => Math.exp(logWeightedDensity(g, pts[0])));
    expect(responsibilities([pts[0]], last.comps)[0][1]).toBeCloseTo(l[1] / (l[0] + l[1] + l[2]), 12);
    const h = hardAssign(last.resp);
    expect([0, 1, 2].map((j) => h.filter((a) => a === j).length)).toEqual([50, 10, 10]);
    expect(agreement(h, kmLabels("uneven"), 3)).toBe(1);
    expect([frames.length - 1, last.logLik.toFixed(3), last.objective.toFixed(3)]).toEqual([8, "-239.417", "-239.678"]);
    // the drawn ellipse is at Mahalanobis distance 2
    const g = last.comps[0];
    const d = g.cov[0] * g.cov[2] - g.cov[1] ** 2;
    for (const p of ellipse(g, 12)) {
      const dx = p.x - g.mu.x,
        dy = p.y - g.mu.y;
      expect((g.cov[2] * dx * dx - 2 * g.cov[1] * dx * dy + g.cov[0] * dy * dy) / d).toBeCloseTo(4, 9);
    }
  });

  it("matches the recorded comparison with k-means from the same starts", () => {
    expect(emTable().map((r) => `${r.key}-${r.k}:${r.kmGood}/${r.emGood}/${r.kmBest.toFixed(4)}/${r.emBest.toFixed(4)}/${r.kmSteps.toFixed(2)}/${r.emSteps.toFixed(2)}`)).toEqual(["three-3:76/84/1.0000/1.0000/3.35/20.17", "four-4:53/22/0.9750/0.7125/4.29/67.60", "uneven-3:62/32/0.9714/1.0000/6.27/77.40"]);
  });
});

describe("k-nearest neighbours", () => {
  it("votes among the k closest points, breaks ties by the nearest neighbour, and memorises the training data at k = 1", () => {
    for (const key of KNN_KEYS) {
      const { points, labels } = knnData(key);
      for (const k of [1, 4, 9]) {
        const q = { x: 5, y: 5 };
        const v = knn(points, labels, q, k);
        expect(v.votes.reduce((a, b) => a + b, 0)).toBe(k);
        const d = v.neighbours.map((i) => (points[i].x - q.x) ** 2 + (points[i].y - q.y) ** 2);
        for (let j = 1; j < d.length; j++) expect(d[j]).toBeGreaterThanOrEqual(d[j - 1]);
        const kth = d.at(-1)!;
        expect(points.filter((p, i) => !v.neighbours.includes(i) && (p.x - q.x) ** 2 + (p.y - q.y) ** 2 < kth).length).toBe(0);
        expect(v.votes[v.predicted]).toBe(Math.max(...v.votes));
      }
      points.forEach((p, i) => {
        expect(knn(points, labels, p, 1).predicted).toBe(labels[i]);
        expect(knn(points, labels, p, 1, i).neighbours).not.toContain(i);
      });
      expect(knnRegions(key, 3, 10).length).toBe(100);
    }
    // a 1–1 tie goes to the nearer neighbour's class
    const pts = [
      { x: 0, y: 0 },
      { x: 3, y: 0 },
    ];
    expect(knn(pts, [0, 1], { x: 2, y: 0 }, 2).predicted).toBe(1);
    expect(knn(pts, [0, 1], { x: 1, y: 0 }, 2).predicted).toBe(0);
  });

  it("matches the recorded table of training, leave-one-out and fresh-point accuracy", () => {
    const p4 = (x: number) => x.toFixed(4);
    expect(knnTable().map((r) => `${r.key}-${r.k}:${p4(r.train)}/${p4(r.loo)}/${p4(r.test)}`)).toEqual([
      "three-1:1.0000/1.0000/1.0000",
      "three-3:1.0000/1.0000/1.0000",
      "three-5:1.0000/1.0000/1.0000",
      "three-7:1.0000/1.0000/1.0000",
      "three-9:1.0000/1.0000/1.0000",
      "three-15:1.0000/1.0000/1.0000",
      "three-25:1.0000/1.0000/1.0000",
      "uneven-1:1.0000/0.9857/1.0000",
      "uneven-3:0.9857/0.9857/1.0000",
      "uneven-5:0.9857/0.9857/1.0000",
      "uneven-7:0.9857/0.9857/1.0000",
      "uneven-9:0.9857/0.9857/1.0000",
      "uneven-15:0.9857/0.9714/0.9964",
      "uneven-25:0.7143/0.7143/0.7143",
      "overlap-1:1.0000/0.8100/0.7525",
      "overlap-3:0.9000/0.8400/0.7600",
      "overlap-5:0.8500/0.8100/0.7900",
      "overlap-7:0.8500/0.7700/0.7875",
      "overlap-9:0.8000/0.7600/0.8025",
      "overlap-15:0.8300/0.8100/0.8025",
      "overlap-25:0.8300/0.8300/0.7900",
    ]);
  });
});

describe("AdaBoost with decision stumps", () => {
  it("reweights so that each stump has error exactly one half on the next round's weights", () => {
    for (const key of BOOST_KEYS) {
      const d = boostData(key);
      const rounds = adaboost(d, 60);
      for (let t = 0; t < rounds.length; t++) {
        const r = rounds[t];
        expect(r.weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
        expect(r.error).toBeLessThanOrEqual(0.5);
        expect(r.alpha).toBeCloseTo(0.5 * Math.log((1 - r.error) / r.error), 12);
        const err = d.points.reduce((s, p, i) => s + (stumpPredict(r.stump, p) !== d.y[i] ? r.weights[i] : 0), 0);
        expect(err).toBeCloseTo(r.error, 12);
        if (t + 1 < rounds.length) {
          const next = rounds[t + 1].weights;
          expect(d.points.reduce((s, p, i) => s + (stumpPredict(r.stump, p) !== d.y[i] ? next[i] : 0), 0)).toBeCloseTo(0.5, 12);
        }
      }
      const c = boostCurves(key, rounds);
      for (const t of [1, 7, 30, 60]) expect(c.train[t - 1]).toBe(d.points.filter((p, i) => ensemblePredict(rounds, t, p) === d.y[i]).length / d.points.length);
    }
    const box = boostCurves("box", adaboost(boostData("box")));
    expect(box.test[26]).toBe(0.9775);
    for (let t = 37; t <= 200; t++) expect(box.test[t - 1]).toBe(0.9875);
    const ov = boostData("overlap");
    expect(ov.points.filter((p, i) => (p.x > 5 ? 1 : -1) !== ov.y[i]).length).toBe(13);
  });

  it("matches the recorded table of accuracy and margins", () => {
    const { rows, settled } = boostTable();
    expect(settled).toEqual({ box: 27, diagonal: 27, overlap: 171 });
    expect(rows.map((r) => `${r.key}-${r.rounds}:${r.train.toFixed(4)}/${r.test.toFixed(4)}/${r.margin.toFixed(4)}`)).toEqual([
      "box-1:0.8700/0.8400/-1.0000",
      "box-10:0.8700/0.8400/-0.1982",
      "box-25:1.0000/0.9725/0.0286",
      "box-50:1.0000/0.9875/0.0627",
      "box-100:1.0000/0.9875/0.0997",
      "box-200:1.0000/0.9875/0.1203",
      "diagonal-1:0.8200/0.7425/-1.0000",
      "diagonal-10:0.9500/0.8500/-0.0427",
      "diagonal-25:1.0000/0.9350/0.0170",
      "diagonal-50:1.0000/0.9325/0.0559",
      "diagonal-100:1.0000/0.9275/0.0673",
      "diagonal-200:1.0000/0.9250/0.0794",
      "overlap-1:0.8800/0.8525/-1.0000",
      "overlap-10:0.8800/0.8525/-0.4035",
      "overlap-25:0.9100/0.8500/-0.1098",
      "overlap-50:0.9300/0.8400/-0.0501",
      "overlap-100:0.9800/0.8375/-0.0155",
      "overlap-200:1.0000/0.8250/0.0106",
    ]);
  });
});

describe("bagging decision trees", () => {
  it("trees fit their samples, bootstrap counts add up, out-of-bag votes use only the trees that missed a point", () => {
    const d = boostData("diagonal");
    const all = d.points.map((_, i) => i);
    // a tree with no depth limit separates the training points, since no two share both coordinates with different labels
    const full = growCart(d, all, Infinity);
    d.points.forEach((p, i) => expect(treePredict(full, p)).toBe(d.y[i]));
    expect(treeLeaves(growCart(d, all, 1))).toBe(2);
    expect(treeLeaves(growCart(d, all, 2))).toBeLessThanOrEqual(4);
    const trees = bagTrees(d, Infinity, 2, 30);
    for (const bt of trees) {
      expect(bt.counts.reduce((a, b) => a + b, 0)).toBe(100);
      // each tree fits every point its sample drew
      d.points.forEach((p, i) => {
        if (bt.counts[i] > 0) expect(treePredict(bt.tree, p)).toBe(d.y[i]);
      });
    }
    const c = bagCurves("diagonal", trees);
    // recompute out-of-bag accuracy after 30 trees by hand
    let ok = 0,
      cov = 0;
    d.points.forEach((p, i) => {
      const voters = trees.filter((bt) => bt.counts[i] === 0);
      if (!voters.length) return;
      cov++;
      if ((voters.reduce((s, bt) => s + treePredict(bt.tree, p), 0) >= 0 ? 1 : -1) === d.y[i]) ok++;
    });
    expect(c.oobCovered[29]).toBe(cov);
    expect(c.oob[29]).toBeCloseTo(ok / cov, 12);
    // and fresh accuracy after 30 trees agrees with bagPredict
    const fresh = [1, 2, 3, 4].map((k) => boostData("diagonal", k));
    const acc = fresh.reduce((s, f) => s + f.points.filter((p, i) => bagPredict(trees, 30, p) === f.y[i]).length, 0) / 400;
    expect(c.fresh[29]).toBeCloseTo(acc, 12);
  });
  it("the recorded table: bagging helps full-depth trees more than stumps on the diagonal, but not on the square", () => {
    const pct = (x: number) => (100 * x).toFixed(2);
    const rows = BOOST_KEYS.flatMap((k) => BAG_DEPTHS.map((dp) => bagRow(k, dp))).map((r) => `${r.key}-${r.depth}:${r.leaves}|${pct(r.single)}|${r.bagged.map(pct).join("/")}|${pct(r.oob)}`);
    expect(rows).toEqual([
      "box-1:2|84.00|84.00/84.00/84.00|87.00",
      "box-2:3|84.00|82.90/86.05/84.00|86.20",
      "box-4:7|94.25|90.60/94.80/93.90|96.00",
      "box-Infinity:7|94.25|90.75/95.65/94.00|96.00",
      "diagonal-1:2|74.25|73.30/77.25/75.45|80.00",
      "diagonal-2:4|85.00|82.60/87.85/87.10|86.60",
      "diagonal-4:9|88.00|89.85/93.65/92.25|89.80",
      "diagonal-Infinity:11|87.50|89.45/93.75/92.10|89.80",
      "overlap-1:2|85.25|86.05/85.60/85.25|85.80",
      "overlap-2:4|85.25|86.05/85.65/85.25|85.80",
      "overlap-4:11|83.75|81.65/85.55/85.65|85.60",
      "overlap-Infinity:20|82.75|79.55/84.95/84.65|83.00",
    ]);
    // the text's claims
    const rs = BOOST_KEYS.flatMap((k) => BAG_DEPTHS.map((dp) => bagRow(k, dp)));
    for (const r of rs) expect(Math.abs(r.oob - r.bagged[2])).toBeLessThan(0.05);
    expect(singleTreeFresh("box", 1).acc).toBe(0.84);
    expect(boostCurves("box", adaboost(boostData("box"))).test[99]).toBe(0.9875);
    expect((1 - (1 - 1 / 100) ** 100).toFixed(3)).toBe("0.634");
  }, 60000);
});

describe("the bias-variance decomposition", () => {
  it("regression trees and k-NN fit as described, and bias² + variance equals the mean squared distance from the truth", () => {
    const d = bvSet(3);
    // a tree with no depth limit and 1-NN both reproduce the training targets
    const full = growRegTree(d.x, d.y, Infinity);
    d.x.forEach((x, i) => {
      expect(regTreePredict(full, x)).toBeCloseTo(d.y[i], 12);
      expect(knnRegress(d, 1, x)).toBe(d.y[i]);
    });
    // depth 0 and k = n both predict the mean
    const m = d.y.reduce((a, b) => a + b, 0) / d.y.length;
    expect(bvFit(d, "tree", 0, [0.2, 0.7])).toEqual([m, m]);
    expect(knnRegress(d, 30, 0.5)).toBeCloseTo(m, 12);
    // a depth-1 tree's split is the best single split by squared error
    const one = growRegTree(d.x, d.y, 1);
    expect(one.leaf).toBe(false);
    const sse = (k: number) => {
      const l = d.y.slice(0, k),
        r = d.y.slice(k);
      const ml = l.reduce((a, b) => a + b, 0) / l.length,
        mr = r.reduce((a, b) => a + b, 0) / r.length;
      return l.reduce((a, v) => a + (v - ml) ** 2, 0) + r.reduce((a, v) => a + (v - mr) ** 2, 0);
    };
    const bestK = Array.from({ length: 29 }, (_, i) => i + 1).reduce((b, k) => (sse(k) < sse(b) ? k : b));
    if (!one.leaf) expect(one.threshold).toBeCloseTo((d.x[bestK - 1] + d.x[bestK]) / 2, 12);
    // the decomposition identity, recomputed directly over 40 training sets
    const r = biasVariance("knn", 4, 40);
    const grid = bvGrid();
    let mse = 0;
    for (let s = 1; s <= 40; s++) {
      const p = bvFit(bvSet(s), "knn", 4, grid);
      grid.forEach((x, j) => (mse += (p[j] - bvTrue(x)) ** 2 / 40 / grid.length));
    }
    expect(r.bias2 + r.variance).toBeCloseTo(mse, 10);
    // and against fresh noisy targets, the error approaches noise + bias² + variance
    let fresh = 0,
      cnt = 0;
    let seed = 1;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let s = 1; s <= 40; s++) {
      const p = bvFit(bvSet(s), "knn", 4, grid);
      grid.forEach((x, j) => {
        for (let rep = 0; rep < 20; rep++) {
          const z = Math.sqrt(-2 * Math.log(rnd() || 1e-12)) * Math.cos(2 * Math.PI * rnd());
          fresh += (bvTrue(x) + BV_SIGMA * z - p[j]) ** 2;
          cnt++;
        }
      });
    }
    expect(Math.abs(fresh / cnt - r.total)).toBeLessThan(0.01);
  });
  it("the recorded table: U-shaped test error, training error falling to 0, and the two extremes equal", () => {
    const rows = bvTable();
    const f = (x: number) => x.toFixed(4);
    expect(rows.map((r) => `${r.family}-${r.level}:${f(r.train)}/${f(r.bias2)}/${f(r.variance)}/${f(r.total)}`)).toEqual([
      "tree-0:0.5677/0.5000/0.0193/0.6093",
      "tree-1:0.1597/0.0686/0.0533/0.2120",
      "tree-2:0.0980/0.0226/0.0737/0.1863",
      "tree-3:0.0532/0.0036/0.0695/0.1631",
      "tree-4:0.0308/0.0017/0.0789/0.1706",
      "tree-6:0.0064/0.0016/0.0979/0.1895",
      "tree-Infinity:0.0000/0.0016/0.1029/0.1945",
      "knn-30:0.5677/0.5000/0.0193/0.6093",
      "knn-15:0.1774/0.0872/0.0291/0.2063",
      "knn-8:0.1165/0.0380/0.0260/0.1540",
      "knn-4:0.0797/0.0115/0.0353/0.1368",
      "knn-2:0.0496/0.0036/0.0547/0.1483",
      "knn-1:0.0000/0.0016/0.1029/0.1945",
    ]);
    expect(bvBest(rows, "tree").level).toBe(3);
    expect(bvBest(rows, "knn").level).toBe(4);
    const byKey = (fam: string, l: number) => rows.find((r) => r.family === fam && r.level === l)!;
    expect(byKey("tree", Infinity).total).toBeCloseTo(byKey("knn", 1).total, 12);
    expect(byKey("tree", 0).total).toBeCloseTo(byKey("knn", 30).total, 12);
    for (const fam of ["tree", "knn"]) {
      const tr = rows.filter((r) => r.family === fam).map((r) => r.train);
      for (let i = 1; i < tr.length; i++) expect(tr[i]).toBeLessThan(tr[i - 1]);
      for (const r of rows) expect(r.total).toBeGreaterThan(BV_SIGMA ** 2);
    }
  }, 60000);
});

describe("Metropolis-Hastings", () => {
  it("the chain follows its accept/reject record, the densities normalise, and the effective sample size behaves", () => {
    for (const target of ["coin", "modes"] as const) {
      // densities integrate to 1 and agree with the log densities up to a constant
      const [lo, hi] = target === "coin" ? [0, 1] : [-12, 12];
      let area = 0;
      for (let i = 0; i < 24000; i++) area += mhDensity(target, lo + ((i + 0.5) * (hi - lo)) / 24000) * ((hi - lo) / 24000);
      expect(area).toBeCloseTo(1, 6);
      expect(Math.log(mhDensity(target, 0.3)) - mhLogDensity(target, 0.3)).toBeCloseTo(Math.log(mhDensity(target, 0.7)) - mhLogDensity(target, 0.7), 9);
      const c = metropolis(target, target === "coin" ? 0.2 : 2.5, 4, 2000);
      expect(c.xs).toHaveLength(2000);
      c.steps.forEach((s, i) => {
        expect(s.accepted).toBe(s.u < Math.min(1, s.ratio));
        expect(c.xs[i]).toBe(s.accepted ? s.proposal : s.x);
        if (i > 0) expect(s.x).toBe(c.xs[i - 1]);
        if (s.ratio > 0) expect(s.ratio).toBeCloseTo(Math.exp(mhLogDensity(target, s.proposal) - mhLogDensity(target, s.x)), 9);
      });
      expect(c.acceptance).toBe(c.steps.filter((s) => s.accepted).length / 2000);
    }
    // proposals outside (0, 1) are always rejected
    expect(metropolis("coin", 1, 1, 500).steps.filter((s) => s.proposal <= 0 || s.proposal >= 1).every((s) => !s.accepted && s.ratio === 0)).toBe(true);
    // independent draws have an effective size near N; repeating every draw twice gives ρ_1 = 1/2 and halves it
    const iid = Array.from({ length: 4000 }, (_, i) => Math.sin(i * 12.9898) * 43758.5453 - Math.floor(Math.sin(i * 12.9898) * 43758.5453));
    expect(effectiveSize(iid)).toBeGreaterThan(3000);
    expect(autocorr(iid, 0)).toBeCloseTo(1, 12);
    const pairs = iid.flatMap((x) => [x, x]);
    expect(effectiveSize(pairs) / pairs.length).toBeGreaterThan(0.4);
    expect(effectiveSize(pairs) / pairs.length).toBeLessThan(0.6);
  });
  it("the recorded table: intermediate widths give the most effective samples, and a narrow chain misses a mode", () => {
    const rows = mhTable().map((r) => `${r.target}-${r.width}:${r.acceptance.toFixed(4)}/${r.ess.toFixed(1)}/${r.meanError.toFixed(4)}/${r.rightShare.toFixed(4)}`);
    expect(rows).toEqual([
      "coin-0.01:0.9755/12.3/0.0425/1.0000",
      "coin-0.05:0.8837/150.4/0.0100/1.0000",
      "coin-0.2:0.5965/966.5/0.0047/1.0000",
      "coin-1:0.1650/519.1/0.0046/1.0000",
      "modes-0.1:0.9680/13.3/3.5444/0.1067",
      "modes-0.5:0.8461/8.3/0.7781/0.6693",
      "modes-2.5:0.4773/226.7/0.1142/0.7049",
      "modes-10:0.2085/507.4/0.1028/0.6957",
    ]);
    const stuck = Array.from({ length: 10 }, (_, i) => metropolis("modes", 0.1, i + 1)).filter((c) => c.xs.every((x) => x < 0));
    expect(stuck).toHaveLength(8);
    for (const w of [2.5, 10]) {
      const c = metropolis("modes", w, 1);
      expect(c.xs.filter((x, j) => j > 0 && x > 0 !== c.xs[j - 1] > 0).length).toBeGreaterThan(100);
    }
    expect(MH_STEPS).toBe(5000);
  }, 60000);
});

describe("the Kalman filter", () => {
  it("matches Bayes' rule for two Gaussians, settles at the steady gain, and agrees with a large particle filter", () => {
    const tr = kfTrack(0.1, 3);
    expect(tr.x).toHaveLength(KF_STEPS);
    const ks = kalman(tr.z, 0.1);
    let mu = 0,
      P = 1;
    ks.forEach((s, i) => {
      const pm = mu,
        pv = P + 0.1;
      // precision-weighted average of the prediction and the reading
      expect(s.mean).toBeCloseTo((pm / pv + tr.z[i] / 1) / (1 / pv + 1), 10);
      expect(s.variance).toBeCloseTo(1 / (1 / pv + 1), 12);
      mu = s.mean;
      P = s.variance;
    });
    expect(ks[KF_STEPS - 1].gain).toBeCloseTo(steadyGain(0.1), 6);
    expect(steadyGain(1)).toBeCloseTo((Math.sqrt(5) - 1) / 2, 12);
    expect(steadyGain(0)).toBe(0);
    // with q = 0 the gain is 1/(t + 1): a running average of the prior and the readings
    const still = kfTrack(0, 2);
    kalman(still.z, 0).forEach((s, i) => {
      expect(s.gain).toBeCloseTo(1 / (i + 2), 12);
      expect(s.mean).toBeCloseTo(still.z.slice(0, i + 1).reduce((a, b) => a + b, 0) / (i + 2), 10);
    });
    // a particle filter with many particles approaches the exact posterior mean
    const pf = particleTrack(tr.z, 0.1, 3000, 1);
    const gap = Math.max(...pf.mean.map((m, i) => Math.abs(m - ks[i].mean)));
    expect(gap).toBeLessThan(0.1);
  });
  it("the recorded table", () => {
    const f = (x: number) => x.toFixed(4);
    expect(kfTable().map((r) => `${r.q}:${f(r.steady)}/${f(r.kalman)}/${f(r.reading)}/${f(r.particle)}/${r.distinct.toFixed(1)}`)).toEqual([
      "0:0.0000/0.2318/0.9936/0.2598/2.4",
      "0.01:0.0951/0.3285/0.9936/0.3476/63.5",
      "0.1:0.2702/0.4958/0.9936/0.5068/61.1",
      "1:0.6180/0.7494/0.9936/0.7600/50.3",
      "10:0.9161/0.9343/0.9936/0.9788/28.8",
    ]);
    expect(kalman(kfTrack(0.1, 1).z, 0.1).slice(0, 5).map((s) => s.gain.toFixed(3))).toEqual(["0.524", "0.384", "0.326", "0.299", "0.285"]);
  }, 60000);
});

describe("structure learning by score", () => {
  const sub = (g: SlGraph, h: SlGraph) => (["A", "B", "C"] as const).every((v) => g[v].every((p) => h[v].includes(p)));
  it("enumerates the 25 DAGs over three variables in 11 equivalence classes", () => {
    const dags = allDags();
    expect(dags.length).toBe(25);
    expect(new Set(dags.map(classKey)).size).toBe(11);
    // class sizes: the empty graph 1, each single edge 2 (×3), each chain-or-fork skeleton 3 (×3), each collider 1 (×3), the complete graph 6
    const sizes = new Map<string, number>();
    for (const g of dags) sizes.set(classKey(g), (sizes.get(classKey(g)) ?? 0) + 1);
    expect([...sizes.values()].sort((a, b) => a - b)).toEqual([1, 1, 1, 1, 2, 2, 2, 3, 3, 3, 6]);
    expect(dags.map(edgeCount)).toEqual([...dags.map(edgeCount)].sort((a, b) => a - b));
  });
  it("log-likelihood: matches the case-by-case sum, never drops when an edge is added, and is equal across an equivalence class", () => {
    for (const truth of SL_TRUTHS)
      for (const n of [20, 200]) {
        const counts = slCounts(truth, n, 3);
        expect(counts.reduce((a, b) => a + b, 0)).toBe(n);
        const dags = allDags();
        for (const g of dags) {
          // brute force: estimate each CPT entry from the counts, then add ln P̂(case) over all cases
          const est = (v: "A" | "B" | "C", row: number) => {
            const bit = (x: string) => 2 - ["A", "B", "C"].indexOf(x);
            const match = (r: number) => g[v].every((p) => ((r >> bit(p)) & 1) === ((row >> bit(p)) & 1));
            let nj = 0,
              nt = 0;
            counts.forEach((c, r) => {
              if (match(r)) {
                nj += c;
                if ((r >> bit(v)) & 1) nt += c;
              }
            });
            return (row >> bit(v)) & 1 ? nt / nj : 1 - nt / nj;
          };
          let brute = 0;
          counts.forEach((c, row) => {
            if (c) brute += c * Math.log(est("A", row) * est("B", row) * est("C", row));
          });
          expect(logLik(g, counts)).toBeCloseTo(brute, 9);
          for (const h of dags) if (sub(g, h)) expect(logLik(h, counts)).toBeGreaterThanOrEqual(logLik(g, counts) - 1e-9);
        }
        const scored = scoreAll(counts);
        for (const a of scored)
          for (const b of scored)
            if (a.cls === b.cls) {
              expect(a.ll).toBeCloseTo(b.ll, 9);
              expect(a.params).toBe(b.params);
            }
        // the likelihood's pick always has all three edges, or ties with the graph it picks
        const full = scored.filter((s) => edgeCount(s.graph) === 3)[0];
        expect(pick(scored, "ll").ll).toBeCloseTo(full.ll, 9);
        expect(pick(scored, "bic").bic).toBe(Math.max(...scored.map((s) => s.bic)));
        expect(scored.every((s) => s.params === paramCount(s.graph))).toBe(true);
      }
  });
  it("cases are nested: a seed's first 20 cases are part of its first 50", () => {
    const a = slCounts(SL_TRUTHS[1], 20, 5),
      b = slCounts(SL_TRUTHS[1], 50, 5);
    a.forEach((c, i) => expect(b[i]).toBeGreaterThanOrEqual(c));
  });
  it("the recorded table", () => {
    expect(slTable().map((r) => `${r.truth}-${r.n}:${r.ll}/${r.aic}/${r.bic}/${r.bicFewer}/${r.aicMore}`)).toEqual([
      "chain-20:0/6/6/10/1",
      "chain-50:0/17/18/1/0",
      "chain-100:0/15/19/0/4",
      "chain-200:0/19/20/0/1",
      "chain-500:0/17/20/0/3",
      "chain-1000:0/15/20/0/5",
      "chain-2000:0/16/20/0/4",
      "chain-5000:0/16/20/0/4",
      "collider-20:2/5/2/14/0",
      "collider-50:0/9/7/8/2",
      "collider-100:1/15/13/0/2",
      "collider-200:1/18/17/0/1",
      "collider-500:0/20/20/0/0",
      "collider-1000:0/18/20/0/2",
      "collider-2000:0/17/20/0/3",
      "collider-5000:0/15/20/0/5",
      "weak-20:1/3/2/16/0",
      "weak-50:0/8/7/12/0",
      "weak-100:0/9/10/8/0",
      "weak-200:0/12/10/9/0",
      "weak-500:0/15/16/2/1",
      "weak-1000:0/13/18/1/5",
      "weak-2000:0/17/20/0/2",
      "weak-5000:0/16/20/0/4",
    ]);
  }, 60000);
});

describe("elimination orders for variable elimination", () => {
  it("every order gives the enumeration answer, and the scope bookkeeping matches the factors variable elimination builds", () => {
    for (const c of ELIM_CASES) {
      const exact = enumAsk(c.net, c.query, c.evidence).posterior;
      for (const k of ORDER_KEYS) {
        const run = runOrder(c, k);
        expect([...run.order].sort()).toEqual([...hiddenVars(c)].sort());
        expect(run.ve.posterior).toBeCloseTo(exact, 10);
        // largest = max of the initial factors and every product (the new factor plus the eliminated variable)
        const init = Math.max(...initialScopes(c).map((s) => s.length));
        expect(run.largest).toBe(Math.max(init, ...run.ve.steps.map((st) => st.result.vars.length + 1)));
      }
    }
  });
  it("the dynamic-programming order is optimal: no permutation does better on the star, and no greedy order beats it anywhere", () => {
    const star = ELIM_CASES.find((c) => c.key === "star")!;
    const hidden = hiddenVars(star);
    const largestOf = (order: string[]) => veRun(star.net, star.query, star.evidence, order).maxFactorSize;
    const best = largestOf(bestOrder(star));
    // all 8! orders would be slow through full variable elimination; the children are interchangeable, so the hub's position decides
    for (let pos = 0; pos < hidden.length; pos++) {
      const kids = hidden.filter((v) => v !== "Hub");
      const order = [...kids.slice(0, pos), "Hub", ...kids.slice(pos)];
      expect(largestOf(order)).toBeGreaterThanOrEqual(best);
      expect(largestOf(order)).toBe(pos === hidden.length - 1 ? 2 : hidden.length - pos + 1);
    }
    for (const c of ELIM_CASES) {
      const b = runOrder(c, "best").largest;
      for (const k of ORDER_KEYS) expect(runOrder(c, k).largest).toBeGreaterThanOrEqual(b);
    }
    expect(greedyOrder(ELIM_CASES.find((c) => c.key === "ladder")!, "minFill").slice(0, 4)).toEqual(["X1", "Y1", "X2", "Y2"]);
  });
  it("the recorded table", () => {
    expect(elimTable().map((r) => `${r.case}:${ORDER_KEYS.map((k) => `${r.largest[k]}/${r.entries[k]}`).join(",")}`)).toEqual([
      "burglary:3/12,3/12,3/12,3/12,3/12",
      "credit:3/20,3/20,3/20,4/28,3/20",
      "star:2/32,2/32,2/32,9/1020,2/32",
      "ladder:5/220,3/84,3/84,8/988,3/84",
      "grid:6/332,4/140,4/140,9/2172,4/148",
    ]);
  });
});
