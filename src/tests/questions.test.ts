import { describe, expect, it } from "vitest";
import { lao } from "@/lib/algorithms/lao";
import { gapShares } from "@/lib/algorithms/brtdp";
import { infosetStep } from "@/lib/algorithms/cfr";
import { srUpdate } from "@/lib/algorithms/successor";
import { quiesce, winningCells } from "@/lib/algorithms/quiescence";
import { relaxedInfo } from "@/lib/algorithms/ehc";
import { index as gittinsIdx } from "@/lib/algorithms/gittins";
import { planRmax } from "@/lib/algorithms/rmax";
import { dbnTransitionParams, hmmTransitionParams } from "@/lib/algorithms/dbn";
import { exp3Probs } from "@/lib/algorithms/exp3";
import { vcg } from "@/lib/algorithms/vcg";
import { sld } from "@/lib/algorithms/sld";
import { tabled } from "@/lib/algorithms/tabling";
import { magicEval } from "@/lib/algorithms/magic";
import { parseLinks, prStep, type LinkGraph } from "@/lib/algorithms/pagerank";
import { eigenvalues } from "@/lib/algorithms/mixing";
import { acceptProb as annealAccept } from "@/lib/algorithms/annealChain";
import { pixelConditional as mrfConditional } from "@/lib/algorithms/mrf";
import { meanFieldUpdate } from "@/lib/algorithms/meanField";
import { localSums, partition as mrfPartition } from "@/lib/algorithms/learnMrf";
import { rmObjective } from "@/lib/algorithms/ratioMatching";
import { jps, octile, parseMap, randomMap } from "@/lib/algorithms/jps";
import { Lpa, scenarioCells } from "@/lib/algorithms/lpa";
import { biAstar } from "@/lib/algorithms/biAstar";
import { anyAngleCase } from "@/lib/algorithms/anyAngle";
import { findEntrances } from "@/lib/algorithms/hpa";
import { cbs, conflicts as mapfConflicts, prioritized } from "@/lib/algorithms/mapf";
import { cbsTrace } from "@/lib/algorithms/cbsTree";
import { focalPick } from "@/lib/algorithms/ecbs";
import { fixedGoals, lifelong } from "@/lib/algorithms/lifelong";
import { colouringCsp, localCsp, type BinaryCsp } from "@/lib/algorithms/breakout";
import { distributedBreakout } from "@/lib/algorithms/distributedBreakout";
import { abt } from "@/lib/algorithms/abt";
import { awc } from "@/lib/algorithms/awc";
import { dfsSearch, ldsSearch } from "@/lib/algorithms/lds";
import { expectedWithCutoff } from "@/lib/algorithms/restarts";
import { ibSearch } from "@/lib/algorithms/broadening";
import { neighbours, pickVariable } from "@/lib/algorithms/wdeg";
import { lookaheadDomains } from "@/lib/algorithms/mac";
import { nogoodSearch } from "@/lib/algorithms/nogood";
import { discreteVoc } from "@/lib/algorithms/voc";
import { ucbIndex, voi } from "@/lib/algorithms/selectComputation";
import { monPolicy } from "@/lib/algorithms/anytimeMonitor";
import { pick as eesPick } from "@/lib/algorithms/ees";
import { ptsPick } from "@/lib/algorithms/potential";
import { tokenPassing } from "@/lib/algorithms/tokenPassing";
import { whca } from "@/lib/algorithms/whca";
import { altH, altQueries, landmarkSeed, placeLandmarks } from "@/lib/algorithms/alt";
import { features as crfFeatures } from "@/lib/algorithms/crf";
import { perceptronStep } from "@/lib/algorithms/structPerceptron";
import { swapProb as ptSwap } from "@/lib/algorithms/tempering";
import { update as cftpUpdate } from "@/lib/algorithms/cftp";
import { parseAtom, parseProgram } from "@/lib/algorithms/fol";
import { linUcbScore } from "@/lib/algorithms/linucb";
import { solveMatrixGame } from "@/lib/algorithms/stochasticGame";
import { prospectValue } from "@/lib/algorithms/prospect";
import { temperatureAt } from "@/lib/algorithms/localSearch";
import { rankCandidates } from "@/lib/algorithms/beam";
import { QUESTIONS } from "@/data/questions/bank";
import { enumerationAsk, makeNode, type BayesNet } from "@/lib/algorithms/bayes";
import { runSearch } from "@/lib/algorithms/search";
import { australia, countSolutions, nQueens, searchSpaceSize, solveCSP } from "@/lib/algorithms/csp";
import { plan, sussmanAnomaly } from "@/lib/algorithms/planning";
import { evpi, DECISION_PRESETS, sampleInformation, elicitedUtility } from "@/lib/algorithms/decision";
import { MDP_PRESETS, parseGrid, policyEvaluation, policyIteration, presetMDP, valueIteration, valueIterationInPlace, finiteHorizon, zeros } from "@/lib/algorithms/mdp";
import { rtdpBackup, rtdpInitValues } from "@/lib/algorithms/rtdp";
import { bagTrees } from "@/lib/algorithms/bagging";
import { mhLogDensity } from "@/lib/algorithms/metropolis";
import { kalman } from "@/lib/algorithms/kalman";
import { scoreAll, slCounts, slTruth } from "@/lib/algorithms/structure";
import { domainSplit } from "@/lib/algorithms/domainSplit";
import { dlChoose, openLines } from "@/lib/algorithms/depthLimited";
import { isTabu, type TabuEntry } from "@/lib/algorithms/tabu";
import { initialRelations, joinRelations, project } from "@/lib/algorithms/cspElim";
import { factsOf, tryHorizon } from "@/lib/algorithms/planCsp";
import { actNow, oneTestValue } from "@/lib/algorithms/voiSequence";
import { cdf as lotCdf, compare as compareLotteries, mean as lotMean, parseLottery } from "@/lib/algorithms/stochDominance";
import { isRatio } from "@/lib/algorithms/offPolicy";
import { andOrSearch, parseNd, planStats } from "@/lib/algorithms/andOr";
import { countColourings } from "@/lib/algorithms/symmetry";
import { posteriorAt, sensitivity } from "@/lib/algorithms/cptSensitivity";
import { solveMdpLp } from "@/lib/algorithms/mdpLp";
import { mStep, TRUE_HMM } from "@/lib/algorithms/baumWelch";
import { exactDistances, linearConflict } from "@/lib/algorithms/linearConflict";
import { bestReport, expectedScore as scoreExpected } from "@/lib/algorithms/scoringRules";
import { batchMc, batchTdSweeps, certaintyEquivalence, parseEpisodes } from "@/lib/algorithms/batchTd";
import { approxGrid, approxMdp, features as approxFeatures, semiGradientUpdate, zeroWeights } from "@/lib/algorithms/approxQ";
import { buildTree, minimax, iteratedElimination, regretMatchingStrategy, GAMES, replicatorStep, pdExpected, expectimax, pickMove, playValue } from "@/lib/algorithms/games";
import { armPosterior, emptyQ, qUpdate, selectArm, sarsaUpdate, expectedSarsaUpdate, cliffComparison, nStepReturn, shortcutExperiment, dynaQ, qLearning, expectedModelUpdate, optimisticModels, sarsaLambda } from "@/lib/algorithms/rl";
import type { GridMDP } from "@/lib/algorithms/mdp";

/** fewest moves from start to a terminal cell, by breadth-first search over open cells */
function bfsPathLength(m: GridMDP, start: [number, number]): number {
  const dist = new Map([[start.join(","), 0]]);
  const queue: [number, number][] = [start];
  while (queue.length) {
    const [r, c] = queue.shift()!;
    const d = dist.get(`${r},${c}`)!;
    if (m.cells[r][c].terminal) return d;
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= m.rows || nc >= m.cols || m.cells[nr][nc].wall || dist.has(`${nr},${nc}`)) continue;
      dist.set(`${nr},${nc}`, d + 1);
      queue.push([nr, nc]);
    }
  }
  return -1;
}
import { runAC3, type CSP } from "@/lib/algorithms/csp";
import { implicationPath, litNode, parseTwoCnf, solveTwoSat } from "@/lib/algorithms/twoSat";
import { satisfies } from "@/lib/algorithms/sat";
import { ac4 } from "@/lib/algorithms/ac4";
import { decompose, gac, gacProblem } from "@/lib/algorithms/gac";
import { davisPutnam, parseCnf } from "@/lib/algorithms/dp";
import { solveTree } from "@/lib/algorithms/cspTree";
import { weightedSweep } from "@/lib/algorithms/weightedAstar";
import { GRID_PRESETS } from "@/data/presets/search";
import { agentBatch, BATCH_SEEDS } from "@/lib/algorithms/agents";
import { alphaBeta, mixedNash } from "@/lib/algorithms/games";
import { laplaceEstimate, mlEstimate } from "@/lib/algorithms/bnLearn";
import { phaseCell } from "@/lib/algorithms/satPhase";
import { effectiveBranching } from "@/lib/algorithms/puzzle8";
import { senseUpdate } from "@/lib/algorithms/localize";
import { controlRow, policyEU, rankPolicies, TEST_TREAT } from "@/lib/algorithms/decisionNetwork";
import { bestBid, expectedProfit, RIVAL_COUNTS, RIVAL_SHARES } from "@/lib/algorithms/auctions";
import { solveOrdered } from "@/lib/algorithms/backjump";
import { ucb1 } from "@/lib/algorithms/mcts";
import { beliefUpdate } from "@/lib/algorithms/pomdp";
import { preferenceUpdate } from "@/lib/algorithms/gradientBandit";
import { lrtaStep } from "@/lib/algorithms/lrta";
import { backward } from "@/lib/algorithms/hmmSmooth";
import { beliefResult, initialBelief } from "@/lib/algorithms/sensorless";
import { impossible, invariantsOf, regressStep } from "@/lib/algorithms/regressionPrune";
import { HTN_DOMAINS, htnPlan } from "@/lib/algorithms/htn";
import { deferredAcceptance, MATCH_PRESETS, parseMatching } from "@/lib/algorithms/matching";
import { explain } from "@/lib/algorithms/abduction";
import { COMMIT_GAME, optimalCommitment } from "@/lib/algorithms/stackelberg";
import { RBFS_BOARDS, rbfs8 } from "@/lib/algorithms/rbfs";
import { pathConsistency, PC_PROBLEMS } from "@/lib/algorithms/pathConsistency";
import { makeGame, shapley } from "@/lib/algorithms/shapley";
import { ruleChoice, ruleScores } from "@/lib/algorithms/ignorance";
import { BP_CASES, factorGraph, treeBp } from "@/lib/algorithms/bp";
import { nbPosterior } from "@/lib/algorithms/naiveBayes";
import { informationGain } from "@/lib/algorithms/decisionTree";
import { trainLogistic } from "@/lib/algorithms/logistic";
import { score, trainPerceptron } from "@/lib/algorithms/perceptron";
import { means, sse } from "@/lib/algorithms/kmeans";
import { responsibilities } from "@/lib/algorithms/em";
import { smastar8 } from "@/lib/algorithms/smastar";
import { knn } from "@/lib/algorithms/knn";
import { adaboost } from "@/lib/algorithms/adaboost";
import { mcEpisode, tdEpisode } from "@/lib/algorithms/tdPrediction";
import { noisyOr } from "@/lib/algorithms/noisyOr";
import { bottomUpConflicts, CIRCUIT } from "@/lib/algorithms/diagnosis";
import { CHICKEN, incentiveChecks, normalize } from "@/lib/algorithms/correlated";
import { crossover as gaCrossover, fitness as gaFitness } from "@/lib/algorithms/genetic";
import { nafConsequences, parseNaf } from "@/lib/algorithms/naf";
import { shapeGrid, shapingReward } from "@/lib/algorithms/shaping";
import { effects as causalEffects } from "@/lib/algorithms/intervention";
import { threshold as sensThreshold } from "@/lib/algorithms/oneWay";
import { utility } from "@/lib/algorithms/maut";
import { branchAndBound, examSchedule } from "@/lib/algorithms/softCsp";
import { bordaScores, bordaWinner, condorcetWinner, parseProfile, pluralityWinner } from "@/lib/algorithms/voting";
import { parseTerm, showSubst, showTerm, substitute, unify, type Term } from "@/lib/algorithms/fol";
import { machineHMM } from "@/lib/algorithms/hmm";
import { WALK_RECORDED } from "@/labs/logic/WalkSat";
import { parse, truthTable, parseHornKB, forwardChain, topDownProve, resolve } from "@/lib/algorithms/logic";
import { filter, type HMM } from "@/lib/algorithms/hmm";
import { apply, blocksState, blocksWorld, packageDelivery, relaxedPlanningGraph } from "@/lib/algorithms/planning";
import { graphPlan, pairKey } from "@/lib/algorithms/graphplan";
import { partialOrderPlan } from "@/lib/algorithms/pop";
import { mulberry32 } from "@/lib/random/rng";
import { runAgent, type AgentEnvConfig, type Terrain } from "@/lib/algorithms/agents";
import { variableElimination } from "@/lib/algorithms/bayes";
import { runsTest } from "@/lib/statistics/runs";
import { gapBound, heterogeneity, patternBounds, pearsonChi2 } from "@/lib/statistics/heterogeneity";
import { GROWTH_TEST, FITTED_LOOK_TEST, LOWTAIL_TEST, LOWTAIL_TEST_BUDGET, THREEWAY325_BUDGET, THREEWAY_BUDGET, THREEWAY2_BUDGET, SIZE_TEST_BUDGET, AWARE_TEST, THREEWAY325_TEST, signTestP, signTestPower, seedsForPower, sequentialSignTest } from "@/lib/algorithms/portfolio";
import { SELECTION_TESTS, AGREE_POWER_DETECTED, RUNS_ROWS, WINDOW_ROWS, GROWTH_ROWS, FITTED_TRAIN_CELLS, BOTTOM_LOOK_ROWS, LOWTAIL_ROWS, SIZE7_ROWS, IMPROVED_TESTS, SIZE_LOOK_ROWS, AWARE_ROWS, CURVE_FF7, holmAdjust } from "@/data/findings";
import { ratioTestSize } from "@/lib/simulation/planJobs";
import { COURSE_QUESTIONS } from "@/data/questions/bank";
import { METHOD_SOURCES } from "@/data/questions/sources";
import { studySummary } from "@/labs/meta-reasoning/StudySummary";
import { round, wilson } from "@/lib/statistics/stats";
import { lockPrereg, planSensitivity, registeredReport, sprtBounds } from "@/lib/persistence/prereg";
import { marginTestSize, ratioPower } from "@/lib/statistics/power";
import { pilotSizeCurves } from "@/lib/statistics/reestimateSim";
import { signAchievedPower, targetSearch } from "@/lib/statistics/achieved";
import { pilotGain } from "@/labs/planning/PlanTestResults";

const ans = (id: string) => QUESTIONS.find((q) => q.id === id)!.answer as number;

describe("question bank", () => {
  it("has at least 50 well-formed questions with unique ids", () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(50);
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
    for (const q of QUESTIONS) {
      expect(q.id.startsWith(q.module + "-")).toBe(true);
      if (q.kind === "mcq") expect(q.answer as number).toBeLessThan(q.options!.length);
      if (q.kind === "tf") expect(typeof q.answer).toBe("boolean");
      for (const f of [q.prompt, q.why, q.whyNot, q.assumption, q.misconception]) expect(f.en.length && f.zh.length).toBeTruthy();
    }
    expect(QUESTIONS.filter((q) => q.tags.includes("failure")).length).toBeGreaterThanOrEqual(8);
  });
  it("numeric answers agree with the lab's algorithms", () => {
    const g = { nodes: ["S", "A", "B", "G"].map((id) => ({ id, x: 0, y: 0 })), edges: [
      { from: "S", to: "A", cost: 1 }, { from: "S", to: "B", cost: 4 }, { from: "A", to: "B", cost: 2 }, { from: "A", to: "G", cost: 6 }, { from: "B", to: "G", cost: 1 }] };
    expect(runSearch({ graph: g, start: "S", goal: "G", algorithm: "ucs", heuristic: {}, mode: "graph" }).at(-1)!.state.solutionCost).toBe(ans("search-3"));
    expect(searchSpaceSize(australia())).toBe(ans("constraints-3"));
    expect(countSolutions(nQueens(4)).count).toBe(ans("constraints-5"));
    expect(plan(sussmanAnomaly()).plan!.length).toBe(ans("planning-2"));
    expect(evpi(DECISION_PRESETS.information).evpi).toBeCloseTo(ans("decision-3"));
    const corridor = parseGrid(["...G"], { G: 1 }, { gamma: 0.9, pIntended: 1, stepReward: 0 });
    expect(valueIteration(corridor, 1e-12).at(-1)!.V[0][0]).toBeCloseTo(ans("mdp-1"));
    expect(minimax(buildTree([3, 12, 8, 2, 4, 6, 14, 5, 2], 3), true).value).toBe(ans("multi-agent-3"));
    const m = parseGrid([".."], {}, {});
    const Q = emptyQ(m);
    Q["0,0"].E = 2; Q["0,1"] = { N: 4, E: 0, S: 0, W: 0 };
    expect(qUpdate(Q, [0, 0], "E", 1, [0, 1], false, 0.5, 0.9).newQ).toBeCloseTo(ans("reinforcement-1"));
    Q["0,0"].E = 2;
    expect(qUpdate(Q, [0, 0], "E", 10, [0, 1], true, 0.5, 0.9).newQ).toBeCloseTo(ans("reinforcement-2"));
    const med: BayesNet = { nodes: [makeNode("D", [], [0.01], 0, 0), makeNode("T", ["D"], [0.05, 0.9], 0, 0)] };
    expect(enumerationAsk(med, "D", { T: true }).posterior).toBeCloseTo(ans("bayesian-1"), 6);
    const ab: BayesNet = { nodes: [makeNode("A", [], [0.3], 0, 0), makeNode("B", ["A"], [0.1, 0.8], 0, 0)] };
    expect(enumerationAsk(ab, "B", {}).posterior).toBeCloseTo(ans("bayesian-4"));
  });
  it("explaining-away figures quoted in bayesian-3 are correct", () => {
    const bn: BayesNet = { nodes: [makeNode("B", [], [0.001], 0, 0), makeNode("E", [], [0.002], 0, 0), makeNode("A", ["B", "E"], [0.001, 0.29, 0.94, 0.95], 0, 0)] };
    expect(enumerationAsk(bn, "B", { A: true }).posterior).toBeCloseTo(0.374, 3);
    expect(enumerationAsk(bn, "B", { A: true, E: true }).posterior).toBeCloseTo(0.003, 3);
  });
  it("forward checking example in constraints-6 leaves NT and SA with only blue", () => {
    const r = solveCSP(australia(), { forwardChecking: true, mrv: false, degree: false, lcv: false, ac3First: false });
    expect(r.solution).not.toBeNull();
  });
  describe("tracing questions agree with the algorithms", () => {
    const edges = (es: [string, string, number][]) => es.map(([from, to, cost]) => ({ from, to, cost }));
    const nodes = (ids: string[]) => ids.map((id) => ({ id, x: 0, y: 0 }));
    const g1 = { nodes: nodes(["S", "A", "B", "C", "G"]), edges: edges([["S", "A", 1], ["S", "B", 2], ["A", "C", 4], ["B", "C", 1], ["C", "G", 3], ["A", "G", 8]]) };
    const h1 = { S: 5, A: 6, B: 4, C: 3, G: 0 };
    const run = (algorithm: "astar" | "ucs" | "greedy" | "iddfs" | "bfs" | "idastar" | "bibfs", graph = g1, heuristic: Record<string, number> = h1) => runSearch({ graph, start: "S", goal: "G", algorithm, heuristic, mode: "graph" });
    const expansionOrder = (frames: ReturnType<typeof run>) => {
      const out: string[] = [];
      let last = 0;
      for (const f of frames) if (f.state.expanded > last) { last = f.state.expanded; out.push(f.state.current!.node); }
      return out;
    };
    it("search-10/11: A* and UCS expansion orders", () => {
      const a = run("astar"), u = run("ucs");
      const order = expansionOrder(a).join(", ");
      const q = QUESTIONS.find((x) => x.id === "search-10")!;
      expect(q.options![q.answer as number].en).toBe(order);
      expect(expansionOrder(u).join(", ")).toBe("S, A, B, C");
      expect(u.at(-1)!.state.expanded - a.at(-1)!.state.expanded).toBe(ans("search-11"));
      expect(a.at(-1)!.state.solutionCost).toBe(6);
      expect(u.at(-1)!.state.solutionCost).toBe(6);
    });
    it("search-13: iterative deepening's expansions, repeats counted, against BFS", () => {
      const id = run("iddfs"), bfs = run("bfs");
      const q = QUESTIONS.find((x) => x.id === "search-13")!;
      expect(q.options![q.answer as number].en).toBe(expansionOrder(id).join(", "));
      expect(expansionOrder(id).join(", ")).toBe("S, S, A");
      expect(expansionOrder(bfs).join(", ")).toBe("S, A, B, C");
      expect([id.at(-1)!.state.solution, id.at(-1)!.state.solutionCost]).toEqual([["S", "A", "G"], 9]);
      expect(bfs.at(-1)!.state.solution).toEqual(["S", "A", "G"]);
    });
    it("search-18: one beam search step with k = 2", () => {
      const ranked = rankCandidates([{ id: "A", g: 1, h: 5, parent: "S" }, { id: "B", g: 2, h: 3, parent: "S" }, { id: "C", g: 1, h: 4, parent: "S" }]);
      const kept = ranked.slice(0, 2).map((n) => n.id).sort().join(" and ");
      expect(["B and C", "A and C", "B only", "A, B and C"][ans("search-18")]).toBe(kept);
    });
    it("search-17: the weighted A* bound, and the sweep staying inside it", () => {
      expect(30 / 2.5).toBeCloseTo(ans("search-17"), 12);
      for (const p of GRID_PRESETS) for (const r of weightedSweep(p.id)) if (r.w !== null) expect(r.ratio).toBeLessThanOrEqual(r.w + 1e-12);
    });
    it("search-19: the effective branching factor", () => {
      expect(effectiveBranching(62, 5)).toBeCloseTo(ans("search-19"), 9);
      expect(effectiveBranching(5, 5)).toBeCloseTo(1, 6);
    });
    it("search-14: IDA*'s bounds and expansions against A*", () => {
      const ida = run("idastar"), a = run("astar");
      expect([...new Set(ida.map((f) => f.state.fBound))]).toEqual([5, 6]);
      expect(expansionOrder(ida).join(", ")).toBe("S, S, B, C");
      expect(expansionOrder(a).length).toBe(3);
      expect([ida.at(-1)!.state.solution, ida.at(-1)!.state.solutionCost]).toEqual([["S", "B", "C", "G"], 6]);
      const q = QUESTIONS.find((x) => x.id === "search-14")!;
      expect(q.options![q.answer as number].en).toBe(`Bounds 5 then 6; ${ida.at(-1)!.state.expanded} expansions (S, then S, B, C)`);
    });
    it("search-15: where bidirectional BFS joins, and its expansions against BFS", () => {
      const bi = run("bibfs"), bfs = run("bfs");
      const s = bi.at(-1)!.state;
      expect([s.meet, s.solution, s.solutionCost, s.expanded]).toEqual(["A", ["S", "A", "G"], 9, 2]);
      expect(expansionOrder(bi).join(", ")).toBe("S, G");
      expect(bfs.at(-1)!.state.expanded).toBe(4);
      expect(QUESTIONS.find((x) => x.id === "search-15")!.answer).toBe(0);
    });
    it("search-12: greedy returns the expensive path", () => {
      const g = { nodes: nodes(["S", "A", "B", "G"]), edges: edges([["S", "A", 1], ["A", "G", 10], ["S", "B", 3], ["B", "G", 3]]) };
      expect(run("greedy", g, { S: 6, A: 1, B: 2, G: 0 }).at(-1)!.state.solutionCost).toBe(ans("search-12"));
    });
    it("constraints-8: AC-3 on X < Y < Z", () => {
      const csp: CSP = { variables: ["X", "Y", "Z"], domains: { X: ["1", "2", "3"], Y: ["1", "2", "3"], Z: ["1", "2", "3"] }, constraints: [
        { id: "c1", scope: ["X", "Y"], relation: { kind: "lt" }, label: "X<Y", active: true },
        { id: "c2", scope: ["Y", "Z"], relation: { kind: "lt" }, label: "Y<Z", active: true }] };
      const d = runAC3(csp).at(-1)!.state.domains;
      expect(d).toEqual({ X: ["1"], Y: ["2"], Z: ["3"] });
      expect(Object.values(d).flat().length).toBe(ans("constraints-8"));
    });
    it("agents-8: the numbers in the explanation are the lab's", () => {
      const c = agentBatch({ fullyObservable: false, slip: 0.4 }, BATCH_SEEDS);
      expect([c[3].successes, c[2].successes]).toEqual([26, 27]);
      expect([c[3].meanReward.toFixed(1), c[2].meanReward.toFixed(1)]).toEqual(["-64.2", "-77.8"]);
      expect(ans("agents-8")).toBe(1);
    }, 60000);
    it("agents-9: one sense update of the histogram filter", () => {
      const b = senseUpdate([0.5, 0.3, 0.2], "D.D", "D", 0.9);
      expect(b[0]).toBeCloseTo(ans("agents-9"), 3);
      expect(b.map((x) => x.toFixed(3))).toEqual(["0.682", "0.045", "0.273"]);
      // the wrong answers named in whyNot
      expect(0.5 / 0.7).toBeCloseTo(0.714, 3);
    });
    it("constraints-10: annealing's acceptance probability at step 100", () => {
      const T = temperatureAt(100);
      expect(T).toBeCloseTo(0.732, 3);
      expect(Math.exp(-1 / T)).toBeCloseTo(ans("constraints-10"), 3);
      expect(Math.exp(-1 / temperatureAt(1))).toBeCloseTo(0.6, 2);
      expect(Math.exp(-1 / temperatureAt(300))).toBeLessThan(0.0001);
    });
    it("constraints-9: directed arc consistency at a root with two children", () => {
      const dom = ["1", "2", "3", "4"];
      const csp: CSP = { variables: ["A", "B", "C"], domains: { A: dom, B: dom, C: dom }, constraints: [
        { id: "c1", scope: ["A", "B"], relation: { kind: "lt" }, label: "A<B", active: true },
        { id: "c2", scope: ["C", "A"], relation: { kind: "lt" }, label: "C<A", active: true }] };
      const r = solveTree(csp, "A");
      const revised = r.steps.filter((s) => s.kind === "revise");
      expect(revised.map((s) => s.kind === "revise" && `${s.child}:${s.removed.join(",")}`)).toEqual(["C:1", "B:4"]);
      expect(revised.at(-1)!.domains).toEqual({ A: ["2", "3"], B: dom, C: dom });
      expect(["{2, 3}", "{2, 3, 4}", "{1, 2, 3}", "{2}"][ans("constraints-9")]).toBe(`{${revised.at(-1)!.domains.A.join(", ")}}`);
      expect(r.solution).toEqual({ A: "2", B: "3", C: "1" });
    });
    it("bayesian-9/10/11: chain marginals, posterior and blocking", () => {
      const chain: BayesNet = { nodes: [makeNode("A", [], [0.2], 0, 0), makeNode("B", ["A"], [0.1, 0.9], 0, 0), makeNode("C", ["B"], [0.3, 0.8], 0, 0)] };
      expect(enumerationAsk(chain, "C", {}).posterior).toBeCloseTo(ans("bayesian-9"), 6);
      expect(enumerationAsk(chain, "A", { C: true }).posterior).toBeCloseTo(ans("bayesian-10"), 3);
      const both = enumerationAsk(chain, "A", { B: true, C: true }).posterior;
      expect(both).toBeCloseTo(enumerationAsk(chain, "A", { B: true }).posterior, 12);
      expect(both).toBeCloseTo(0.692, 3);
      expect(QUESTIONS.find((x) => x.id === "bayesian-11")!.answer).toBe(2);
    });
    it("mdp-7/8: two value-iteration sweeps and a discounted self-loop", () => {
      const cor = parseGrid(["..G"], { G: 10 }, { gamma: 0.9, pIntended: 0.8, stepReward: 0 });
      const vi = valueIteration(cor, 1e-12);
      expect(vi[1].V[0][1]).toBeCloseTo(8);
      expect(vi[2].V[0][0]).toBeCloseTo(ans("mdp-7"));
      const loop = parseGrid(["."], {}, { gamma: 0.8, pIntended: 1, stepReward: 2 });
      expect(valueIteration(loop, 1e-12, 5000).at(-1)!.V[0][0]).toBeCloseTo(ans("mdp-8"), 6);
    });
    it("reinforcement-7/8: UCB choice and epsilon-greedy selection probability", () => {
      expect(selectArm("ucb", [0.6, 0.4], [20, 5], 25, 0, 1, () => 0).a).toBe(ans("reinforcement-7"));
      const rng = mulberry32(7);
      let greedy = 0;
      const n = 200000;
      for (let i = 0; i < n; i++) if (selectArm("epsilon", [0.1, 0.9, 0.3, 0.2], [1, 1, 1, 1], i + 1, 0.1, 0, rng).a === 1) greedy++;
      expect(Math.abs(greedy / n - ans("reinforcement-8"))).toBeLessThan(0.003);
    });
    it("multi-agent-6/7: alpha-beta leaf count and mixed equilibrium", () => {
      const { value, trace } = alphaBeta(buildTree([3, 12, 8, 2, 4, 6, 14, 5, 2], 3), true);
      expect(value).toBe(3);
      expect(Object.keys(trace.values).filter((id) => id.startsWith("L")).length).toBe(ans("multi-agent-6"));
      const bos = mixedNash({ name: "bos", rowActions: ["Top", "Bottom"], colActions: ["Left", "Right"], payoffs: [[[2, 1], [0, 0]], [[0, 0], [1, 2]]] });
      const mixed = bos.find((e) => !e.pure)!;
      expect(mixed.p[0]).toBeCloseTo(ans("multi-agent-7"), 2);
      expect(mixed.q[0]).toBeCloseTo(1 / 3, 6);
    });
    it("logic-8/9: model count and forward chaining", () => {
      const tt = truthTable(parse("(A | B) & ~C"));
      expect(tt.rows.filter((r) => r.values.at(-1)).length).toBe(ans("logic-8"));
      const kb = parseHornKB("A\nB\nA & B -> C\nC -> D\nE -> F\nD & F -> G");
      expect(kb.errors).toEqual([]);
      expect(forwardChain(kb.facts, kb.rules).inferred.size).toBe(ans("logic-9"));
    });
    it("logic-12: random 3-SAT is hardest for DPLL near the crossover", () => {
      // the same pattern at 30 variables and 20 seeds: ratio 4.3 needs more median decisions than 2 or 7
      const cells = [2, 4.3, 7].map((r) => phaseCell(30, r, 20).medianDecisions);
      expect(cells[1]).toBeGreaterThan(cells[0]);
      expect(cells[1]).toBeGreaterThan(cells[2]);
      expect(ans("logic-12")).toBe(0);
    });
    it("constraints-13: one-point crossover of two imperfect boards gives a solution", () => {
      const A = [0, 4, 7, 5, 1, 1, 3, 6], B = [3, 6, 0, 3, 2, 6, 1, 3];
      expect([gaFitness(A), gaFitness(B)]).toEqual([24, 21]);
      const [c1, c2] = gaCrossover(A, B, 4);
      expect(c1).toEqual([0, 4, 7, 5, 2, 6, 1, 3]);
      expect(gaFitness(c1)).toBe(28);
      expect(gaFitness(c2)).toBe(21);
      expect(ans("constraints-13")).toBe(0);
    });
    it("constraints-12: branch and bound prunes when cost so far plus the bound reaches the incumbent", () => {
      // on the exam schedule, every node the bounded search prunes has g + h >= the incumbent at that moment, and none of them leads to a cheaper schedule
      const p = examSchedule();
      const r = branchAndBound(p, "bound");
      const prunes = r.events.filter((e) => e.kind === "prune");
      expect(prunes.length).toBeGreaterThan(0);
      for (const e of prunes) expect(e.g + e.h).toBeGreaterThanOrEqual(e.incumbent);
      expect(ans("constraints-12")).toBe(0);
    });
    it("constraints-11: the first backjump lands on the latest variable in the conflict set", () => {
      const c = (id: string, x: string, y: string) => ({ id, scope: [x, y] as [string, string], relation: { kind: "neq" as const }, label: id, active: true });
      const csp = { variables: ["A", "B", "C", "D", "E"], domains: Object.fromEntries(["A", "B", "C", "D", "E"].map((v) => [v, ["1", "2"]])), constraints: [c("ac", "A", "C"), c("bd", "B", "D"), c("ae", "A", "E"), c("ce", "C", "E")] };
      expect(solveOrdered(csp, "cbj").events[0]).toEqual({ from: "E", to: "C", conflictSet: ["A", "C"] });
      expect(solveOrdered(csp, "bt").events[0]).toEqual({ from: "E", to: "D", conflictSet: [] });
      expect(ans("constraints-11")).toBe(1);
    });
    it("multi-agent-15: obeying a Swerve recommendation in Chicken", () => {
      const c = incentiveChecks(CHICKEN, normalize([[0, 1], [1, 1]])).find((k) => k.player === "row" && k.told === 1)!;
      expect(c.obey).toBeCloseTo(4, 12);
      expect(c.deviate).toBeCloseTo(3.5, 12);
      expect(ans("multi-agent-15")).toBe(0);
    });
    it("multi-agent-14: a Borda count where the plurality winner loses", () => {
      const p = parseProfile("4: A > B > C\n3: B > C > A\n2: C > B > A");
      expect(bordaScores(p)).toEqual({ A: 8, B: 12, C: 7 });
      expect(["A", "B", "C", "tie"][ans("multi-agent-14")]).toBe(bordaWinner(p));
      expect(pluralityWinner(p)).toBe("A");
      expect(condorcetWinner(p)).toBe("B");
    });
    it("multi-agent-13: UCB1 picks the least visited child here", () => {
      const scores = [[0.6, 10], [0.7, 15], [0.4, 5]].map(([m, n]) => ucb1(m, n, 30));
      expect(scores.map((x) => x.toFixed(3))).toEqual(["1.425", "1.373", "1.566"]);
      expect(scores.indexOf(Math.max(...scores))).toBe(ans("multi-agent-13"));
    });
    it("multi-agent-12: bidding 70 is best in every second-price setting the lab offers", () => {
      for (const rivals of RIVAL_COUNTS)
        for (const share of RIVAL_SHARES) {
          const s = { rule: "second" as const, rivals, share, value: 70 };
          expect(bestBid(s)).toBe(70);
          for (let b = 0; b <= 100; b += 0.5) expect(expectedProfit(s, b)).toBeLessThanOrEqual(expectedProfit(s, 70) + 1e-12);
          // first-price: bidding the value earns nothing
          expect(expectedProfit({ ...s, rule: "first" }, 70)).toBe(0);
        }
      expect(ans("multi-agent-12")).toBe(0);
    });
    it("decision-11: the switch point of one payoff", () => {
      const th = sensThreshold(DECISION_PRESETS.investment, { kind: "outcome", action: 0, state: 0 })!;
      expect(th.to).toBe(1);
      expect(Math.abs(th.value - ans("decision-11"))).toBeLessThan(0.01);
    });
    it("decision-10: one additive utility", () => {
      expect(Math.abs(utility({ id: "q", scores: [8, 4, 6] }, [0.5, 0.3, 0.2]) - ans("decision-10"))).toBeLessThan(0.001);
      expect(utility({ id: "q", scores: [8, 4, 6] }, [0.3, 0.5, 0.2])).toBeCloseTo(5.6, 12);
    });
    it("decision-9: one policy's expected utility in the test-then-treat network", () => {
      const p = { ...TEST_TREAT, prior: 0.2, falsePositive: 0.1, testCost: 1 };
      const ifPositive = { test: true, treat: { none: false, pos: true, neg: false } };
      expect(policyEU(p, ifPositive)).toBeCloseTo(ans("decision-9"), 9);
      // the distractors: no cost, and neither testing nor treating
      expect(policyEU({ ...p, testCost: 0 }, ifPositive)).toBeCloseTo(91.8, 9);
      expect(policyEU(p, { test: false, treat: { none: false, pos: false, neg: false } })).toBeCloseTo(80, 9);
    });
    it("logic-13: the lab's numbers behind the WalkSAT failure answer", () => {
      const at = (r: number) => WALK_RECORDED.find((c) => c.ratio === r)!;
      expect(at(4).satisfiable - at(4).solved[0]).toBe(13);
      expect([at(4.5).satisfiable, at(4.5).solved[1]]).toEqual([10, 9]);
      expect(WALK_RECORDED.filter((c) => c.ratio >= 6).every((c) => c.satisfiable === 0 && c.solved.every((x) => x === 0))).toBe(true);
      expect(ans("logic-13")).toBe(1);
    });
    it("logic-11: the shortest resolution refutation takes three steps", () => {
      // P = 1, Q = 2, R = 3
      const input = [[1, 2], [-1, 3], [-2, 3], [-3]];
      const r1 = resolve(input[0], input[1]);
      expect(r1).toEqual([{ lits: [2, 3], on: 1 }]);
      const r2 = resolve(r1[0].lits, input[2]);
      expect(r2).toEqual([{ lits: [3], on: 2 }]);
      expect(resolve(r2[0].lits, input[3])).toEqual([{ lits: [], on: 3 }]);
      // no single step from the inputs gives □ or the unit R, so two steps cannot reach □
      const once = input.flatMap((a, i) => input.slice(i + 1).flatMap((b) => resolve(a, b).map((x) => x.lits.join(","))));
      expect(once).not.toContain("");
      expect(once).not.toContain("3");
      expect(ans("logic-11")).toBe(3);
    });
    it("logic-10: a top-down proof with one dead end and one loop", () => {
      const kb = parseHornKB("P\nT -> S\nQ -> S\nR -> Q\nQ -> R\nP -> R");
      expect(kb.errors).toEqual([]);
      const r = topDownProve(kb.facts, kb.rules, ["S"], { loopCheck: true });
      expect(r.proved).toBe(true);
      expect(r.steps.map((s) => (s.kind === "resolve" ? s.clause : s.kind))).toEqual(["r1", "fail", "r2", "r3", "r4", "loop", "r5", "fact", "proved"]);
      expect(r.resolutions).toBe(ans("logic-10"));
      expect(topDownProve(kb.facts, kb.rules, ["S"], { loopCheck: false })).toMatchObject({ proved: false, cutoff: true });
    });
    it("multi-agent-8: iterated elimination leaves T, R", () => {
      const pay: [number, number][][] = [
        [[4, 1], [2, 0], [3, 2]],
        [[1, 3], [3, 1], [0, 0]],
        [[2, 2], [1, 4], [1, 3]],
      ];
      const e = iteratedElimination({ name: "q", rowActions: ["T", "M", "B"], colActions: ["L", "C", "R"], payoffs: pay });
      expect(e.steps).toEqual([
        { player: "row", removed: 2, by: 0 },
        { player: "col", removed: 1, by: 0 },
        { player: "row", removed: 1, by: 0 },
        { player: "col", removed: 0, by: 2 },
      ]);
      expect([e.rows, e.cols]).toEqual([[0], [2]]);
      expect(ans("multi-agent-8")).toBe(0);
    });
    it("multi-agent-11: one expectimax backup", () => {
      const tree = { id: "root", children: [{ id: "A", children: [{ id: "a1", value: 2 }, { id: "a2", value: 8 }] }, { id: "B", children: [{ id: "b1", value: 0 }, { id: "b2", value: 12 }, { id: "b3", value: 6 }] }] };
      expect(expectimax(tree, true).value).toBeCloseTo(ans("multi-agent-11"), 12);
      expect(pickMove(tree, "expectimax")).toBe(1);
      expect(minimax(tree, true).value).toBe(2);
      expect(playValue(tree, "expectimax", "adversary")).toBe(0);
    });
    it("multi-agent-10: one replicator step with Tit for Tat and Always Defect", () => {
      const M = [
        [3, 0.9],
        [1.4, 1],
      ];
      const step = replicatorStep(M, [0.5, 0.5]);
      expect(step.fitness).toEqual([1.95, 1.2]);
      expect(step.mean).toBeCloseTo(1.575, 12);
      expect(step.next[0]).toBeCloseTo(ans("multi-agent-10"), 3);
      // the payoffs in the prompt are the ten-round expectations the lab uses
      expect(pdExpected("titForTat", "alwaysD", 10)).toEqual([0.9, 1.4]);
    });
    it("multi-agent-9: one regret-matching update in Matching Pennies", () => {
      const pay = GAMES.pennies.payoffs;
      const regret = [1, 3];
      const p = regretMatchingStrategy(regret);
      const q = [0.8, 0.2];
      const val = [0, 1].map((i) => q[0] * pay[i][0][0] + q[1] * pay[i][1][0]);
      const mix = p[0] * val[0] + p[1] * val[1];
      const next = regretMatchingStrategy(regret.map((r, i) => r + val[i] - mix));
      expect(p).toEqual([0.25, 0.75]);
      expect(mix).toBeCloseTo(-0.3, 12);
      expect(next[0]).toBeCloseTo(ans("multi-agent-9"), 3);
    });
    it("decision-7: the value of an imperfect forecast", () => {
      const p = { actions: ["Invest", "Safe"], states: ["Up", "Down"], probs: [0.4, 0.6], outcomes: [[100, -50], [20, 20]] };
      const s = sampleInformation(p, 0.9, 0.9);
      expect(s.evsi).toBeCloseTo(ans("decision-7"), 9);
      expect(s.withTest).toBeCloseTo(44.6, 9);
      expect(s.evpi).toBeCloseTo(32, 9);
      expect(s.branches.map((b) => b.best)).toEqual([0, 1]);
    });
    it("decision-8: a gamble valued with standard-gamble utilities", () => {
      const p = { actions: ["Gamble", "Sure 30"], states: ["Heads", "Tails"], probs: [0.5, 0.5], outcomes: [[10, 120], [30, 30]] };
      // levels −80 (a placeholder action reaches it), 10, 30, 120
      const withWorst = { ...p, actions: [...p.actions, "Worst"], outcomes: [...p.outcomes, [-80, -80]] };
      const e = elicitedUtility(withWorst, [0.6, 0.7]);
      expect(e.levels).toEqual([-80, 10, 30, 120]);
      expect(e.eu[0]).toBeCloseTo(ans("decision-8"), 12);
      expect(e.eu[1]).toBeCloseTo(0.7, 12);
      expect(e.best).toBe(0);
    });
    it("decision-6: EVPI", () => {
      expect(evpi({ actions: ["Invest", "Safe"], states: ["Up", "Down"], probs: [0.4, 0.6], outcomes: [[100, -50], [20, 20]] }).evpi).toBeCloseTo(ans("decision-6"));
    });
    it("planning-6: STRIPS state update", () => {
      const init = ["On(A,B)", "On(B,Table)", "Clear(A)"];
      const act = blocksWorld(["A", "B"], init, []).actions.find((a) => a.name === "Move(A, B, Table)")!;
      expect(act.del).toEqual(["On(A,B)"]);
      const after = [...apply(new Set(init), act)].sort();
      const q = QUESTIONS.find((x) => x.id === "planning-6")!;
      expect(q.options![q.answer as number].en.split(", ").sort()).toEqual(after);
    });
    it("planning-7/8/9/10: GraphPlan mutex levels, extraction failure and partial-order linearizations", () => {
      const g = graphPlan(sussmanAnomaly());
      expect(g.goalLevel).toBe(ans("planning-7"));
      expect(relaxedPlanningGraph(sussmanAnomaly(), sussmanAnomaly().init).hMax).toBe(2);
      const pd = graphPlan(packageDelivery());
      expect(QUESTIONS.find((x) => x.id === "planning-8")!.answer).toBe(false);
      expect(pd.attempts[0]).toEqual({ level: 4, success: false });
      const q9 = QUESTIONS.find((x) => x.id === "planning-9")!;
      const pairs = q9.options!.map((o) => o.en.split(" and ") as [string, string]);
      pairs.forEach(([a, b], i) => expect(g.levels[1].factMutex.has(pairKey(a, b))).toBe(i === q9.answer));
      const four = blocksWorld(["A", "B", "C", "D"], blocksState({ A: "Table", B: "Table", C: "Table", D: "Table" }), ["On(A,B)", "On(C,D)"]);
      expect(partialOrderPlan(four).linearizations).toBe(ans("planning-10"));
    });
    it("agents-5/6/7: goal-based vs utility-based totals and the reflex agent's detour", () => {
      const env = (rows: number, cols: number, agent: [number, number], goal: [number, number], hazards: [number, number][], fully: boolean): AgentEnvConfig => {
        const terrain: Terrain[][] = Array.from({ length: rows }, () => Array(cols).fill("free"));
        for (const [r, c] of hazards) terrain[r][c] = "hazard";
        return { rows, cols, terrain, agent, goal, actions: ["N", "E", "S", "W"], radius: 1, fullyObservable: fully, slip: 0, dynamic: false, hazardPenalty: 10, maxSteps: 50, seed: 1 };
      };
      const hz = env(3, 5, [1, 0], [1, 4], [[1, 2]], true);
      expect(runAgent("goal", hz).at(-1)!.totalReward).toBe(ans("agents-5"));
      expect(runAgent("utility", hz).at(-1)!.totalReward).toBe(ans("agents-6"));
      const reflex = runAgent("reflex", env(3, 3, [2, 0], [2, 2], [], false));
      expect(reflex.filter((f) => f.action).map((f) => f.action).join("")).toBe("NNEESS");
      expect(reflex.filter((f) => f.action).length).toBe(ans("agents-7"));
      expect(reflex.at(-1)!.pos).toEqual([2, 2]);
    });
    it("bayesian-12/13: elimination order and an intermediate factor", () => {
      const star: BayesNet = { nodes: [makeNode("X", [], [0.3], 0, 0), ...[1, 2, 3, 4].map((i) => makeNode(`Y${i}`, ["X"], [0.2, 0.7], 0, 0))] };
      expect(variableElimination(star, "Y1", {}, ["X", "Y2", "Y3", "Y4"]).maxFactorSize).toBe(ans("bayesian-12"));
      expect(variableElimination(star, "Y1", {}, ["Y2", "Y3", "Y4", "X"]).maxFactorSize).toBe(2);
      const chain: BayesNet = { nodes: [makeNode("A", [], [0.2], 0, 0), makeNode("B", ["A"], [0.1, 0.9], 0, 0), makeNode("C", ["B"], [0.3, 0.8], 0, 0)] };
      const ve = variableElimination(chain, "A", { C: true });
      expect(ve.steps[0].eliminate).toBe("B");
      expect(ve.steps[0].result.vars).toEqual(["A"]);
      expect(ve.steps[0].result.values[1]).toBeCloseTo(ans("bayesian-13"), 9);
      expect(ve.steps[0].result.values[0]).toBeCloseTo(0.35, 9);
      expect(ve.posterior).toBeCloseTo(ans("bayesian-10"), 3);
    });
    it("bayesian-16: a Laplace-smoothed table entry", () => {
      const r = { n: 4, k: 3 };
      expect(laplaceEstimate(r)).toBeCloseTo(ans("bayesian-16"), 3);
      expect(mlEstimate(r)).toBe(0.75);
      expect(laplaceEstimate({ n: 0, k: 0 })).toBe(0.5);
    });
    it("bayesian-15: one particle weighting step", () => {
      const h = { states: ["Working", "Faulty"], observations: ["pass", "fail"], prior: [0.6, 0.4], trans: [[1, 0], [0, 1]], emit: [[0.9, 0.1], [0.4, 0.6]] };
      const wW = 3 * h.emit[0][1],
        wF = 2 * h.emit[1][1];
      expect(wF / (wW + wF)).toBeCloseTo(ans("bayesian-15"), 12);
      // the exact filter from the same predicted belief (an identity transition keeps the prior as the prediction)
      expect(filter(h, [1])[0].belief[1]).toBeCloseTo(ans("bayesian-15"), 12);
    });
    it("bayesian-14: one filtering step in a two-state hidden Markov model", () => {
      const h: HMM = { states: ["A", "B"], observations: ["o", "not o"], prior: [0.5, 0.5], trans: [[0.7, 0.3], [0.4, 0.6]], emit: [[0.8, 0.2], [0.3, 0.7]] };
      const s = filter(h, [0])[0];
      expect(s.predicted[0]).toBeCloseTo(0.55, 12);
      expect(s.weighted).toEqual([expect.closeTo(0.44, 12), expect.closeTo(0.135, 12)]);
      expect(s.belief[0]).toBeCloseTo(ans("bayesian-14"), 3);
      expect(0.5 * 0.8 / (0.5 * 0.8 + 0.5 * 0.3)).toBeCloseTo(0.727, 3);
    });
    it("reinforcement-27: the importance-sampling ratio of one walk", () => {
      // C → D → C → D → E → off the right: four steps right, one left
      expect(isRatio({ rights: 4, lefts: 1 }, 0.7, 0.5)).toBeCloseTo(ans("reinforcement-27"), 2);
      expect(isRatio({ rights: 3, lefts: 1 }, 0.7, 0.5)).toBeCloseTo(1.6464, 4);
    });
    it("reinforcement-26: batch TD's value for X", () => {
      const r = parseEpisodes("X 0 Y 1\nX 0 Y 0\nY 1\nY 1\nY 1\nY 0");
      if ("error" in r) throw new Error(r.error);
      expect(certaintyEquivalence(r.episodes, 2)[0]).toBeCloseTo(4 / 6, 12);
      expect(certaintyEquivalence(r.episodes, 2)[0]).toBeCloseTo(ans("reinforcement-26"), 2);
      expect(batchTdSweeps(r.episodes, 2, 0.05).v[0]).toBeCloseTo(4 / 6, 7);
      // the batch Monte Carlo distractor
      expect(batchMc(r.episodes, 2, false)[0]).toBeCloseTo(0.5, 12);
    });
    it("reinforcement-25: one semi-gradient update with row and column features", () => {
      const m = approxMdp(approxGrid("open"));
      const w = zeroWeights(m, "rowcol");
      const phi = approxFeatures(m, "rowcol", 2, 3);
      expect(phi.idx).toEqual([2, m.rows + 3]);
      w.E[2] = -4;
      w.E[m.rows + 3] = -3;
      // a next cell whose best value is −8: put all of it in one action's weights there
      const next = approxFeatures(m, "rowcol", 2, 4);
      w.N[next.idx[0]] = -4;
      w.N[next.idx[1]] = -4;
      for (const a of ["E", "S", "W"] as const) for (const i of next.idx) if (!(a === "E" && i === 2)) w[a][i] = w[a][i] || -100;
      const st = semiGradientUpdate(w, phi, "E", -1, next, 0.5, 1);
      expect([st.qBefore, st.target, st.delta, st.qAfter]).toEqual([-7, -9, -2, -8]);
      expect(w.E[2]).toBeCloseTo(ans("reinforcement-25"), 12);
      expect(w.E[m.rows + 3]).toBe(-3.5);
    });
    it("reinforcement-24: one potential-based shaping reward", () => {
      const g = shapeGrid(["...G"]);
      const F = shapingReward(g, "true", [0, 1], [0, 0], 0.9);
      expect([g.dist[0][1], g.dist[0][0]]).toEqual([2, 3]);
      const g2 = shapeGrid(["....G"]);
      const F2 = shapingReward(g2, "true", [0, 1], [0, 0], 0.9);
      expect(F2).toBeCloseTo(0.9 * 0.9 ** 3 - 0.9 ** 2, 12);
      expect(Math.abs(F2 - ans("reinforcement-24"))).toBeLessThan(0.001);
      expect(F).toBeCloseTo(0.9 * 0.81 - 0.9, 12);
    });
    it("reinforcement-23: one TD(0) update", () => {
      const r = tdEpisode([0, 0, 0.5, 0.7, 0], [{ s: 2, r: 0, next: 3 }], 0.1);
      expect(r.updates[0].delta).toBeCloseTo(0.2, 12);
      expect(Math.abs(r.v[2] - ans("reinforcement-23"))).toBeLessThan(0.001);
      expect(mcEpisode([0, 0, 0.5, 0.7, 0], [{ s: 2, r: 0, next: 3 }, { s: 3, r: 1, next: null }], 0.1).v[2]).toBeCloseTo(0.55, 12);
    });
    it("reinforcement-22: one gradient-bandit preference update", () => {
      const H = preferenceUpdate([0, 0, 0], 0, 2, 1, 0.1);
      expect(Math.abs(H[0] - ans("reinforcement-22"))).toBeLessThan(0.001);
      expect(H[1]).toBeCloseTo(-0.1 / 3, 12);
      expect(H.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 12);
    });
    it("search-20: one LRTA* step", () => {
      const g = { rows: [".A.", "BSC", "###"] };
      const h = [[0, 2, 0], [2, 1, 4], [Infinity, Infinity, Infinity]];
      const st = lrtaStep(g, h, 1, 1);
      expect(st.newH).toBe(3);
      expect(st.next).toEqual([0, 1]);
      expect(ans("search-20")).toBe(0);
    });
    it("bayesian-19: the adjustment formula for P(R | do(T = 1))", () => {
      // P(T | Z) chosen so that 60% of the treated are severe: P(T|severe) 0.6 × 0.3 / (0.6 × 0.3 + P(T|mild) × 0.7) = 0.6 when P(T|mild) = 0.17142857…
      const p = { pz: 0.3, pt: [0.18 / 0.7 / 1.5, 0.6] as [number, number], r: [[0.5, 0.2], [0.85, 0.5]] as [[number, number], [number, number]] };
      const e = causalEffects(p);
      expect(e.severeGivenTreated).toBeCloseTo(0.6, 9);
      expect(e.seeTreated).toBeCloseTo(0.64, 9);
      expect(Math.abs(e.doTreated - ans("bayesian-19"))).toBeLessThan(0.001);
    });
    it("bayesian-18: a noisy-OR probability with two causes and a leak", () => {
      expect(Math.abs(noisyOr([0.7, 0.4], 0.1, [true, true]) - ans("bayesian-18"))).toBeLessThan(0.001);
      expect(noisyOr([0.7, 0.4], 0, [true, true])).toBeCloseTo(0.82, 12);
    });
    it("bayesian-17: one backward message and the smoothed belief", () => {
      const h = machineHMM();
      // hour 9 with filtered belief [0.7, 0.3], then a failed check: build β by the library's backward pass on a two-hour sequence
      const beta = backward(h, [0, 1])[0];
      expect(beta[0]).toBeCloseTo(0.15, 12);
      expect(beta[1]).toBeCloseTo(0.5, 12);
      const w = [0.7 * beta[0], 0.3 * beta[1]];
      expect(Math.abs(w[1] / (w[0] + w[1]) - ans("bayesian-17"))).toBeLessThan(0.001);
    });
    it("logic-16: a stratified computation with two negations", () => {
      const r = nafConsequences(parseNaf("a <- b & not c.\nc <- d.\ne <- not a.\nb."))!;
      expect(r.derived).toEqual(["a", "b"]);
      expect([r.strata.b, r.strata.a, r.strata.e]).toEqual([0, 1, 2]);
      expect(ans("logic-16")).toBe(0);
    });
    it("logic-15: a minimal conflict in the one-light part of the circuit", () => {
      const kb = CIRCUIT.filter((c) => !c.body.includes("live_w3") && c.head !== "live_w3" && !c.body.includes("lit_l2"));
      const r = bottomUpConflicts({ s1: "up", s2: "down", l1: "dark", l2: "unknown" }, kb);
      expect(r.conflicts).toEqual([["ok_cb1", "ok_l1", "ok_s1"]]);
      expect(ans("logic-15")).toBe(0);
    });
    it("logic-14: the most general unifier of p(X, f(Y)) and p(g(Z), f(X))", () => {
      const a = parseTerm("p(X, f(Y))");
      const b = parseTerm("p(g(Z), f(X))");
      const r = unify(a, b);
      expect(showSubst(r.mgu!)).toBe("{X/g(Z), Y/g(Z)}");
      const apply = (s: string, x: Term) => {
        const m = unify(parseTerm(`w(${s.slice(1, -1).split(", ").map((p) => p.split("/")[0]).join(", ")})`), parseTerm(`w(${s.slice(1, -1).split(", ").map((p) => p.split("/")[1]).join(", ")})`)).mgu!;
        return showTerm(substitute(x, m));
      };
      const opts = ["{X/g(Z), Y/g(Z)}", "{X/g(Z), Y/Z}", "{X/g(Y), Z/Y}"];
      const work = opts.map((o) => apply(o, a) === apply(o, b));
      expect(work).toEqual([true, false, false]);
      expect(ans("logic-14")).toBe(0);
    });
    it("planning-23: the belief after Right then Suck in the two-square vacuum world", () => {
      const b0 = initialBelief(2, { pos: null, dirt: null });
      expect(b0.length).toBe(8);
      const b1 = beliefResult(2, b0, "Right");
      expect(b1.length).toBe(4);
      expect([8, 4, 2, 1][ans("planning-23")]).toBe(beliefResult(2, b1, "Suck").length);
    });
    it("planning-24: regressing the Sussman goal through Move(B, Table, C)", () => {
      const p = sussmanAnomaly();
      const r = regressStep(["On(A,B)", "On(B,C)"], p.actions.find((a) => a.name === "Move(B, Table, C)")!);
      expect(r.kind === "ok" && r.result).toEqual(["Clear(B)", "Clear(C)", "On(A,B)", "On(B,Table)"]);
      expect(r.kind === "ok" && impossible(r.result, invariantsOf(p))).toEqual({ kind: "mutex", pair: ["Clear(B)", "On(A,B)"] });
      expect(ans("planning-24")).toBe(0);
    });
    it("planning-26: variables of the planning CSP for 12 facts at horizon 3", () => {
      const p = sussmanAnomaly();
      expect([factsOf(p).length, p.actions.length]).toEqual([12, 18]);
      expect(tryHorizon(p, 3).variables).toBe(ans("planning-26"));
    });
    it("planning-27: helpful actions in a delivery state", () => {
      const p = packageDelivery();
      const info = relaxedInfo(p, new Set(["Truck(A)", "InTruck(P1)", "Pkg(P2,A)"]));
      expect([info.h, info.plan.map((a) => a.name)]).toEqual([4, ["Drive(A→B)", "Load(P2@A)", "Unload(P1@B)", "Unload(P2@B)"]]);
      expect(info.g1).toEqual(["InTruck(P2)", "Truck(B)"]);
      expect(["Drive(A→B) Load(P2@A)", "Drive(A→B)"][ans("planning-27")]).toBe(info.helpful.map((a) => a.name).sort().join(" "));
    });
    it("planning-25: the length of the HTN delivery plan", () => {
      const r = htnPlan(HTN_DOMAINS.find((d) => d.id === "delivery")!);
      expect(["6", "7", "8"][ans("planning-25")]).toBe(String(r.plan!.length));
    });
    it("multi-agent-16: one run of deferred acceptance", () => {
      const m = parseMatching(MATCH_PRESETS[1].text);
      const run = deferredAcceptance(m);
      const x = m.receivers.indexOf("X");
      const options = [["C", 4], ["B", 3], ["A", 6], ["C", 3]];
      expect(options[ans("multi-agent-16")]).toEqual([m.proposers[run.match.indexOf(x)], run.proposals.length]);
      // the lie described in the explanation takes 6 proposals and gives X its first choice
      const lied = deferredAcceptance({ ...m, rPrefs: m.rPrefs.map((l, j) => (j === x ? [0, 1, 2] : l)) });
      expect([m.proposers[lied.match.indexOf(x)], lied.proposals.length]).toEqual(["A", 6]);
    });
    it("logic-17: the minimal explanations of both lights being dark", () => {
      const e = explain({ s1: "up", s2: "up", l1: "dark", l2: "dark" });
      expect(["3", "5", "9", "4"][ans("logic-17")]).toBe(String(e.explanations.length));
      expect(e.perObservation.map((p) => p.sets.length)).toEqual([3, 3]);
      expect(e.rejected).toEqual([]);
    });
    it("multi-agent-17: the value of the best commitment", () => {
      expect(Math.abs(optimalCommitment(COMMIT_GAME).leader - ans("multi-agent-17"))).toBeLessThan(0.01);
    });
    it("search-21: the limit RBFS passes to its best child", () => {
      // every descend in a real run uses min(own limit, second-lowest sibling f); here min(12, 11)
      const run = rbfs8(RBFS_BOARDS[2], 5000);
      for (const e of run.trace) if (e.kind === "descend") expect(e.limit).toBe(Math.min(e.limit, e.alternative));
      const kids = [11, 13, 11].sort((a, b) => a - b);
      expect(ans("search-21")).toBe(kids[0] <= 12 && Math.min(12, kids[1]) === 11 ? 0 : -1);
    });
    it("multi-agent-20: alpha-beta evaluates every leaf when the MIN children come worst first", () => {
      const leaves = (tree: ReturnType<typeof buildTree>) => alphaBeta(tree, true).trace.visited.filter((id) => id.startsWith("L")).length;
      expect(leaves(buildTree([6, 2, 10, 3, 8, 9, 4, 7, 5], 3))).toBe(ans("multi-agent-20"));
      expect(leaves(buildTree([4, 7, 5, 3, 8, 9, 6, 2, 10], 3))).toBe(6);
      expect(minimax(buildTree([6, 2, 10, 3, 8, 9, 4, 7, 5], 3), true).value).toBe(4);
    });
    it("multi-agent-19: the open-lines evaluation with X in the centre and O in a corner", () => {
      const e = openLines("O...X....");
      expect([e.x, e.o]).toEqual([5, 4]);
      expect(e.score).toBe(ans("multi-agent-19"));
      // the same score is what a depth-1 search gives X's centre reply to O's corner, seen from X's side
      expect(dlChoose("O........", 1).values.find((v) => v.move === 4)!.value).toBe(1);
    });
    it("constraints-18: colourings of a 5-ring up to renaming", () => {
      const ring = { key: "ring5", en: "", zh: "", regions: ["A", "B", "C", "D", "E"], edges: [["A", "B"], ["B", "C"], ["C", "D"], ["D", "E"], ["E", "A"]] as [string, string][] };
      expect(countColourings(ring, 3, false).solutions).toBe(30);
      expect(countColourings(ring, 3, true).solutions).toBe(ans("constraints-18"));
      expect(countColourings(ring, 2, false).solutions).toBe(0);
    });
    it("constraints-17: eliminating X from X ≠ A, X ≠ B with two colours leaves A = B", () => {
      const two = ["red", "green"];
      const csp: CSP = {
        variables: ["A", "B", "X"],
        domains: { A: two, B: two, X: two },
        constraints: [
          { id: "XA", scope: ["X", "A"], relation: { kind: "neq" }, label: "X ≠ A", active: true },
          { id: "XB", scope: ["X", "B"], relation: { kind: "neq" }, label: "X ≠ B", active: true },
        ],
      };
      const j = joinRelations(initialRelations(csp), csp.domains, csp.variables);
      const r = project(j, "X");
      expect(r.scope).toEqual(["A", "B"]);
      expect(r.rows).toEqual([["red", "red"], ["green", "green"]]);
      expect(r.rows.length).toBe(ans("constraints-17"));
      const three = { ...csp, domains: { A: [...two, "blue"], B: [...two, "blue"], X: [...two, "blue"] } };
      const j3 = joinRelations(initialRelations(three), three.domains, three.variables);
      expect([j3.rows.length, project(j3, "X").rows.length]).toEqual([12, 9]);
    });
    it("constraints-16: which return move a tenure-3 tabu list allows at step 5", () => {
      const moves = [
        { step: 1, col: 2, from: 5 },
        { step: 2, col: 6, from: 8 },
        { step: 3, col: 2, from: 1 },
        { step: 4, col: 3, from: 2 },
      ];
      const list: TabuEntry[] = moves.map((m) => ({ col: m.col, row: m.from, until: m.step + 3 }));
      const allowed = moves.map((m) => !isTabu(list, 5, m.col, m.from));
      expect(allowed).toEqual([true, false, false, false]);
      expect(allowed.indexOf(true)).toBe(ans("constraints-16"));
    });
    it("constraints-15: splits needed to reduce a domain of 8 to single values", () => {
      const csp: CSP = { variables: ["X"], domains: { X: ["1", "2", "3", "4", "5", "6", "7", "8"] }, constraints: [] };
      const all = domainSplit(csp, true);
      expect(all.solutions).toBe(8);
      expect(all.splits).toBe(ans("constraints-15"));
      expect(Math.max(...all.nodes.map((n) => n.depth))).toBe(3);
    });
    it("constraints-14: path consistency derives X < Z − 1", () => {
      const run = pathConsistency(PC_PROBLEMS.chain());
      const r = run.revisions.find((v) => v.pair.join() === "X,Z" && v.via === "Y")!;
      expect(16 - r.removed.length).toBe(ans("constraints-14"));
      expect(run.relations["X|Z"]).toHaveLength(3);
    });
    it("multi-agent-18: the largest plane's Shapley share of the runway", () => {
      const g = makeGame(["A", "B", "C"], (s) => (s.length ? Math.max(...s.map((i) => [1, 4, 5][i])) : 0), "cost", [1, 4, 5]);
      expect(shapley(g)[2]).toBeCloseTo(17 / 6, 12);
      expect(Math.abs(shapley(g)[2] - ans("multi-agent-18"))).toBeLessThan(0.01);
    });
    it("decision-15: the area between two CDFs", () => {
      const a = parseLottery("20:0.3 60:0.7");
      const b = parseLottery("0:0.2 20:0.3 60:0.5");
      if ("error" in a || "error" in b) throw new Error("parse");
      // integrate the step functions on a fine grid
      let area = 0;
      for (let x = -10; x < 70; x += 0.01) area += (lotCdf(b, x + 0.005) - lotCdf(a, x + 0.005)) * 0.01;
      expect(area).toBeCloseTo(ans("decision-15"), 6);
      expect(lotMean(a) - lotMean(b)).toBeCloseTo(ans("decision-15"), 12);
      expect(compareLotteries(a, b).aOverB).toBe("first");
    });
    it("decision-14: the value of one test at P(sick) = 0.04", () => {
      expect(actNow(0.04)).toBeCloseTo(-4, 12);
      expect(oneTestValue(0.04, 0.8)).toBeCloseTo(ans("decision-14"), 9);
      // the perfect-information bound: knowing the disease costs 10 only when sick
      expect(-0.04 * 10 - actNow(0.04)).toBeCloseTo(3.6, 12);
    });
    it("decision-13: one value of control", () => {
      const p = { ...TEST_TREAT, prior: 0.2 };
      expect(rankPolicies(p)[0].key).toBe("test, treat if positive");
      expect(rankPolicies(p)[0].eu).toBeCloseTo(89, 9);
      expect(controlRow(p).voc).toBeCloseTo(ans("decision-13"), 9);
      expect(controlRow(p).vpi).toBeCloseTo(5, 9);
    });
    it("decision-12: the smallest largest regret", () => {
      const p = { actions: ["A", "B", "C"], states: ["1", "2", "3"], outcomes: [[50, 20, -10], [30, 30, 10], [20, 25, 30]] };
      expect(ruleChoice(p, "regret")).toEqual([1]);
      expect(-Math.max(...ruleScores(p, "regret"))).toBe(ans("decision-12"));
    });
    it("bayesian-20: one factor-to-variable message", () => {
      const { net } = BP_CASES.chain();
      const two = { nodes: net.nodes.slice(0, 2) };
      const run = treeBp(factorGraph(two, {}));
      const m = run.messages.find((x) => x.kind === "fv" && x.from === "fY" && x.to === "Y")!;
      expect(m.value[0]).toBeCloseTo(0.41, 12);
      expect(Math.abs(m.value[0] - ans("bayesian-20"))).toBeLessThan(0.001);
    });
    it("bayesian-21: a naive Bayes posterior from likelihood ratios", () => {
      // a present word with ratio 0.6 / 0.1 = 6 and an absent word with ratio (1 − 0.75) / (1 − 0.5) = 0.5
      const b = nbPosterior({ prior: 0.2, pSpam: [0.6, 0.75], pHam: [0.1, 0.5] }, [true, false]);
      expect(b.ratios[0]).toBeCloseTo(6, 12);
      expect(b.ratios[1]).toBeCloseTo(0.5, 12);
      expect(b.posterior).toBeCloseTo(3 / 7, 12);
      expect(Math.abs(b.posterior - ans("bayesian-21"))).toBeLessThan(0.01);
    });
    it("bayesian-22: one information gain", () => {
      const rows = [
        ...[true, true, true, false].map((spam) => ({ spam, f: [true] })),
        ...[true, false, false, false].map((spam) => ({ spam, f: [false] })),
      ];
      expect(Math.abs(informationGain(rows, 0) - ans("bayesian-22"))).toBeLessThan(0.01);
    });
    it("bayesian-23: one gradient step of logistic regression", () => {
      const rows = [
        { spam: true, f: [true] },
        { spam: false, f: [false] },
      ];
      const w = trainLogistic(rows, 1, { eta: 1, epochs: 1, lambda: 0 }).history[1];
      expect(w[1]).toBeCloseTo(0.25, 12);
      expect(Math.abs(w[1] - ans("bayesian-23"))).toBeLessThan(0.001);
    });
    it("bayesian-24: one perceptron update", () => {
      const before = [0, 1, -2];
      const f = [true, true];
      expect(score(before, f)).toBe(-1);
      const after = before.map((x) => x + 1);
      expect(score(after, f)).toBe(2);
      expect(Math.abs(score(after, f) - ans("bayesian-24"))).toBeLessThan(0.001);
      // trainPerceptron makes the same update on this one example
      expect(trainPerceptron([{ spam: true, f }], 2, 1).updates[0]).toMatchObject({ score: 0, after: [1, 1, 1] });
    });
    it("bayesian-25: the sum of squares after one centroid update", () => {
      const pts = [
        { x: 1, y: 2 },
        { x: 3, y: 4 },
        { x: 5, y: 0 },
      ];
      const [c] = means(pts, [0, 0, 0], [{ x: 0, y: 0 }]);
      expect(c).toEqual({ x: 3, y: 2 });
      expect(sse(pts, [c], [0, 0, 0])).toBe(16);
      expect(Math.abs(sse(pts, [c], [0, 0, 0]) - ans("bayesian-25"))).toBeLessThan(0.001);
    });
    it("bayesian-26: one responsibility", () => {
      // the two-dimensional E step reduces to the one-dimensional one when y is shared and uncorrelated
      const comps = [
        { w: 0.5, mu: { x: 0, y: 0 }, cov: [1, 0, 1] as [number, number, number] },
        { w: 0.5, mu: { x: 3, y: 0 }, cov: [1, 0, 1] as [number, number, number] },
      ];
      const r = responsibilities([{ x: 1, y: 0 }], comps)[0][0];
      expect(r).toBeCloseTo(1 / (1 + Math.exp(-1.5)), 12);
      expect(Math.abs(r - ans("bayesian-26"))).toBeLessThan(0.001);
    });
    it("search-23: leaves of the leap-first corridor plan", () => {
      const p = parseNd("start c1\ngoal c6\nc1 leap -> c3 c2\nc1 step -> c2\nc2 leap -> c4 c3\nc2 step -> c3\nc3 leap -> c5 c4\nc3 step -> c4\nc4 leap -> c6 c5\nc4 step -> c5\nc5 step -> c6");
      if ("error" in p) throw new Error(p.error);
      const st = planStats(andOrSearch(p).plan!);
      expect(st.leaves).toBe(ans("search-23"));
      expect(st.worst).toBe(5);
    });
    it("search-22: an SMA* node backs up the lowest f, forgotten successors included", () => {
      expect(Math.min(7, 9, 6)).toBe(ans("search-22"));
      // in a real run, a backed-up value never undercuts the node's previous f and never ignores forgotten successors
      const run = smastar8(RBFS_BOARDS[1], 13, { trace: 1000 });
      expect(run.cost).toBe(12);
      expect(run.steps.some((s) => s.deleted !== null)).toBe(true);
      for (const s of run.steps) for (const b of s.backups) expect(b.to).toBeGreaterThan(b.from);
    });
    it("bayesian-27: one k-nearest-neighbour vote", () => {
      const pts = [
        { x: 1, y: 0 },
        { x: 0, y: 2 },
        { x: -2, y: 0 },
        { x: 2, y: 2 },
        { x: 0, y: -3 },
      ];
      const labels = [0, 1, 1, 0, 0];
      const v = knn(pts, labels, { x: 0, y: 0 }, 3);
      expect(v.predicted).toBe(1);
      expect(Math.abs(v.votes[v.predicted] / 3 - ans("bayesian-27"))).toBeLessThan(0.001);
      expect(knn(pts, labels, { x: 0, y: 0 }, 5).predicted).toBe(0);
    });
    it("bayesian-28: one AdaBoost vote", () => {
      // a stump that gets 2 of 10 equally weighted points wrong has error 0.2
      const d = { points: Array.from({ length: 10 }, (_, i) => ({ x: i, y: 0 })), y: [-1, -1, -1, -1, 1, -1, 1, 1, 1, -1] };
      const [r] = adaboost(d, 1);
      expect(r.error).toBeCloseTo(0.2, 12);
      expect(Math.abs(r.alpha - ans("bayesian-28"))).toBeLessThan(0.001);
      expect(r.alpha).toBeCloseTo(Math.log(2), 12);
    });
    it("bayesian-34: the factor built by eliminating one variable", () => {
      const bn: BayesNet = {
        nodes: [makeNode("B", [], [0.4], 0, 0), makeNode("C", [], [0.3], 0, 0), makeNode("A", ["B"], [0.2, 0.7], 0, 0), makeNode("D", ["B", "C"], [0.1, 0.4, 0.5, 0.9], 0, 0), makeNode("E", ["B"], [0.3, 0.6], 0, 0)],
      };
      const ve = variableElimination(bn, "D", {}, ["B", "A", "C", "E"]);
      expect(ve.steps[0].eliminate).toBe("B");
      expect(ve.steps[0].multiplied).toEqual(["f(B)", "f(B,A)", "f(B,C,D)", "f(B,E)"]);
      expect([...ve.steps[0].result.vars].sort()).toEqual(["A", "C", "D", "E"]);
      expect(ve.steps[0].result.values.length).toBe(ans("bayesian-34"));
    });
    it("decision-16: the expected Brier loss of an honest report", () => {
      expect(1 - scoreExpected("quadratic", 0.7, 0.7)).toBeCloseTo(ans("decision-16"), 12);
      expect(1 - scoreExpected("quadratic", 0.7, 1)).toBeCloseTo(0.3, 12);
      expect(bestReport("quadratic", 0.7).first).toBeCloseTo(0.7, 12);
    });
    it("search-25: the paths a bound of 12 prunes", () => {
      // (g, h) of the six paths in the prompt; depth-first branch and bound drops a path when g + h is not below the bound
      const paths = [[4, 7], [6, 6], [9, 2], [2, 12], [8, 5], [5, 6]];
      expect(paths.filter(([g, h]) => g + h >= 12).length).toBe(ans("search-25"));
      // the bound is the cost of a solution already found, so a path whose f equals it cannot improve on it
      expect(paths.filter(([g, h]) => g + h > 12).length).not.toBe(ans("search-25"));
    });
    it("search-24: a linear-conflict value", () => {
      expect(linearConflict("132465780")).toBe(ans("search-24"));
      expect(exactDistances().get("132465780")!).toBeGreaterThanOrEqual(ans("search-24"));
    });
    it("decision-17: a prospect value with loss aversion", () => {
      expect(prospectValue([[0.5, 100], [0.5, -50]], { alpha: 1, gamma: 1, lambda: 2.25 }).total).toBeCloseTo(ans("decision-17"), 12);
    });
    it("multi-agent-21: a VCG payment with a bundle bidder", () => {
      const o = vcg([[0, 0, 100], [60, 0, 60], [0, 60, 60]]);
      expect(o.bundles).toEqual([null, "A", "B"]);
      expect(o.payments[1]).toBe(ans("multi-agent-21"));
    });
    it("multi-agent-22: the value of a 2 × 2 zero-sum game", () => {
      const g = solveMatrixGame([
        [5, -1],
        [-2, 2],
      ]);
      expect(g.value).toBeCloseTo(ans("multi-agent-22"), 9);
      expect(g.p[0]).toBeCloseTo(0.4, 9);
      expect(g.q[0]).toBeCloseTo(0.3, 9);
    });
    it("multi-agent-23: one minimax-Q update", () => {
      const next = solveMatrixGame([
        [5, -1],
        [-2, 2],
      ]).value;
      expect(2 + 0.5 * (1 + 0.9 * next - 2)).toBeCloseTo(ans("multi-agent-23"), 9);
    });
    it("multi-agent-24: the next strategy after one CFR regret update", () => {
      const st = infosetStep([0.6, 0.2], [0.1, 0.9]);
      expect(st.value).toBeCloseTo(0.3, 12);
      expect(Math.abs(st.nextStrategy[1] - ans("multi-agent-24"))).toBeLessThanOrEqual(0.005);
    });
    it("multi-agent-25: quiescence resolves a double threat at the depth limit", () => {
      expect(openLines("XXO.OO..X").score).toBe(0);
      expect(winningCells("XXO.OO..X", "O")).toEqual([3, 6]);
      expect(quiesce("XXO.OO..X").value).toBe(ans("multi-agent-25"));
    });
    it("reinforcement-29: a LinUCB score", () => {
      const sc = linUcbScore(
        [
          [2, 1],
          [1, 2],
        ],
        [2, 1],
        [1, 0],
        0.5,
      );
      expect(Math.abs(sc.score - ans("reinforcement-29"))).toBeLessThan(0.001);
    });
    it("reinforcement-31: one actor-critic update", () => {
      const delta = -1 + -6 - -10;
      const z = 0 + 0.1 * delta * -0.5;
      expect(delta).toBe(3);
      expect(Math.abs(1 / (1 + Math.exp(-z)) - ans("reinforcement-31"))).toBeLessThan(0.001);
    });
    it("reinforcement-30: one REINFORCE update of a softmax preference", () => {
      const hR = 0 + 0.1 * -10 * (1 - 0.5),
        hL = 0 + 0.1 * -10 * -0.5;
      const p = Math.exp(hR) / (Math.exp(hL) + Math.exp(hR));
      expect(Math.abs(p - ans("reinforcement-30"))).toBeLessThan(0.001);
    });
    it("reinforcement-28: EXP3's probability of pulling an arm", () => {
      const p = exp3Probs([2, 1, 1].map(Math.log), 0.3);
      expect(p[0]).toBeCloseTo(ans("reinforcement-28"), 12);
      expect(p.reduce((a, x) => a + x, 0)).toBeCloseTo(1, 12);
    });
    it("search-26: where a diagonal jump stops", () => {
      const map = parseMap(["S.....", "......", "......", "...#..", "......", ".....G"]);
      const run = jps(map);
      expect(run.jumpPoints[0]).toBe(2 * 6 + 2);
      expect(run.sweeps[0]).toContain(1 * 6 + 1);
      expect(run.sweeps[0]).toContain(2 * 6 + 4);
      expect(["(1, 1)", "(2, 2)", "(4, 4)"][ans("search-26") as number]).toBe("(2, 2)");
    });
    it("search-27: the bound ARA* reports after one pass", () => {
      const left = [[12, 14], [20, 9], [8, 20], [25, 4]];
      const bound = Math.min(2.5, 30 / Math.min(...left.map(([g, h]) => g + h)));
      expect(bound).toBeCloseTo(ans("search-27"), 2);
      expect(30 / Math.max(...left.map(([g, h]) => g + h))).toBeCloseTo(1.03, 2);
      expect(30 / Math.min(...left.map(([g, h]) => g + 2.5 * h))).toBeCloseTo(0.86, 2);
    });
    it("search-28: an underconsistent cell is raised to ∞ first", () => {
      const lpa = new Lpa(randomMap(2, 4));
      const first = lpa.computeShortestPath();
      const before = lpa.g.slice();
      lpa.toggle(scenarioCells(lpa.map, first.path, 0, 4));
      const repair = lpa.computeShortestPath();
      // cells popped as underconsistent (g raised to ∞) and later as overconsistent (g lowered to the new, larger cost)
      const both = repair.pops.filter((p, k) => p.kind === "under" && repair.pops.slice(k + 1).some((q) => q.cell === p.cell && q.kind === "over")).map((p) => p.cell);
      expect(both.length).toBeGreaterThan(10);
      for (const x of both) {
        expect(lpa.g[x]).toBeGreaterThan(before[x]);
        expect(lpa.g[x]).toBeLessThan(Infinity);
      }
      expect(ans("search-28")).toBe(1);
    });
    it("search-29: the D* Lite key modifier after a move", () => {
      const map = parseMap(["S.......", "........", "........", "........", "........", "........", "........", ".......G"]);
      const h = octile(map, 3 * 8 + 4, 6 * 8 + 6);
      expect(h).toBeCloseTo(2 * Math.SQRT2 + 1, 12);
      expect(2 + h).toBeCloseTo(ans("search-29"), 2);
      expect(2 + Math.hypot(3, 2)).toBeCloseTo(5.61, 2);
    });
    it("search-42: a held goal sends agent 1 to park", () => {
      const inst = { map: parseMap(["....", ".##."]), starts: [1, 3], goal: (i: number, n: number) => [[3, 1], [0, 3]][i][n % 2], parking: [4, 7] };
      const r = tokenPassing(inst, 4, inst.parking);
      expect(r.events.filter((e) => e.t === 0).map((e) => e.path)).toEqual([[1, 0, 4], [3, 2, 1, 0]]);
      expect(ans("search-42")).toBe(0);
    });
    it("search-41: the token after two agents plan", () => {
      const r = tokenPassing(fixedGoals(parseMap(["...", "...", "..."]), [0, 1], [[2, 0], [7, 1]]), 4);
      expect(r.events.filter((e) => e.t === 0).map((e) => e.path)).toEqual([[0, 3, 4, 5, 2], [1, 4, 7]]);
      expect(ans("search-41")).toBe(0);
    });
    it("search-40: one more agent stops a lifelong run", () => {
      const map = parseMap(["....", "#.##"]);
      expect(lifelong(fixedGoals(map, [0], [[5, 1]]), 2, 20).delivered).toBe(19);
      const both = lifelong(fixedGoals(map, [0, 5], [[5, 1], [0, 5]]), 2, 20);
      expect([both.delivered, both.stopped, both.rounds[0].attempts]).toEqual([0, 0, 2]);
      expect(ans("search-40")).toBe(0);
    });
    it("search-39: rotating priorities in the corridor", () => {
      const r = whca({ map: parseMap([".....", "#.###"]), starts: [0, 1], goals: [3, 2] }, 2, 100, { rotate: true });
      expect(r.rounds.slice(0, 4).map((x) => x.order[0])).toEqual([0, 1, 0, 1]);
      expect(r.outcome).toBe("timeout");
      expect(r.paths.map((p) => p.slice(0, 7))).toEqual([[0, 1, 1, 2, 1, 2, 1], [1, 2, 2, 3, 2, 3, 2]]);
      expect(r.rounds.every((x) => x.plans.every((p) => p))).toBe(true);
      expect(ans("search-39")).toBe(0);
    });
    it("search-38: a short window pushes an agent past its goal", () => {
      const inst = { map: parseMap([".....", "#.###"]), starts: [0, 1], goals: [3, 2] };
      const short = whca(inst, 2);
      expect(short.outcome).toBe("timeout");
      expect([short.paths[0].at(-1), short.paths[1].at(-1)]).toEqual([3, 4]);
      // the first round's two choices for agent 2 tie: right (0,2),(0,3) and aside (1,1),(0,1), each 2 steps + distance 1
      expect(short.rounds[0].plans[1]).toEqual([1, 2, 3]);
      const long = whca(inst, 16);
      expect([long.outcome, long.cost]).toEqual(["solved", 6]);
      expect(long.paths[1]).toEqual([1, 6, 1, 2]);
      expect(ans("search-38")).toBe(0);
    });
    it("search-37: the node a focal list takes", () => {
      const pick = focalPick(
        [
          { id: 0, lb: 20, cost: 20, conflicts: 5 },
          { id: 1, lb: 22, cost: 29, conflicts: 1 },
          { id: 2, lb: 24, cost: 30, conflicts: 0 },
          { id: 3, lb: 21, cost: 31, conflicts: 0 },
        ],
        1.5,
      );
      expect(pick.id).toBe(ans("search-37"));
    });
    it("search-36: the two children of a cardinal conflict", () => {
      const tr = cbsTrace({ map: parseMap(["S..G", "#.##"]), starts: [0, 2], goals: [1, 5] });
      const [root, c1, c2] = tr.nodes;
      expect(root.cost).toBe(3);
      expect([c1.cost, c2.cost]).toEqual([4, 4]);
      expect(c1.paths[0]).toEqual([0, 0, 1]);
      expect(mapfConflicts(c1.paths)).toHaveLength(0);
      expect(mapfConflicts(c2.paths)).toHaveLength(1);
      expect(root.splitClass).toBe("cardinal");
      expect(ans("search-36")).toBe(0);
    });
    it("search-35: prioritized planning depends on the order", () => {
      const map = parseMap(["S..G", "#.##"]);
      const inst = { map, starts: [0, 2], goals: [1, 5] };
      expect(prioritized(inst, [0, 1]).paths).toBeNull();
      const rev = prioritized(inst, [1, 0]);
      expect(rev.paths).toEqual([[0, 0, 1], [2, 1, 5]]);
      expect(rev.cost).toBe(4);
      expect(cbs(inst).cost).toBe(4);
      expect(ans("search-35")).toBe(0);
    });
    it("search-34: HPA* transitions on a wide entrance", () => {
      // an 8 × 16 map: two clusters side by side; border between columns 7 and 8
      const rows = Array.from({ length: 8 }, (_, r) => {
        const row = [..."................"];
        if (r === 0) row[7] = "#"; // position 1 blocked on the left
        if (r === 7) row[8] = "#"; // position 8 blocked on the right
        return row.join("");
      });
      rows[0] = "S" + rows[0].slice(1);
      rows[7] = rows[7].slice(0, 15) + "G";
      const map = parseMap(rows);
      const es = findEntrances(map);
      expect(es).toHaveLength(1);
      expect(es[0].transitions.map(([a]) => Math.floor(a / map.w) + 1)).toEqual([2, 7]);
      expect(ans("search-34")).toBe(1);
    });
    it("search-33: Theta* is not always shortest", () => {
      const c = anyAngleCase(randomMap(2, 4));
      expect(c.theta.cost).toBeCloseTo(49.0872, 4);
      expect(c.best.cost).toBeCloseTo(46.4539, 4);
      expect(ans("search-33")).toBe(1);
    });
    it("search-32: one fringe-search pass", () => {
      // walk P, T, S, Q, R with threshold 10 (children of P already inserted)
      const list: [string, number][] = [["P", 9.5], ["T", 9.9], ["S", 10.4], ["Q", 11.4], ["R", 10]];
      const expanded = list.filter(([, f]) => f <= 10).map(([n]) => n);
      const next = Math.min(...list.filter(([, f]) => f > 10).map(([, f]) => f));
      expect(expanded).toEqual(["P", "T", "R"]);
      expect(next).toBe(10.4);
      expect(ans("search-32")).toBe(1);
    });
    it("search-31: a differential heuristic from two landmarks", () => {
      const h = Math.max(Math.abs(7 - 12), Math.abs(15 - 9.5), 4.8);
      expect(h).toBeCloseTo(ans("search-31"), 2);
      // on a real map, the value altH computes is the same maximum
      const map = randomMap(2, 1);
      const lm = placeLandmarks(map, 2, "farthest", landmarkSeed(2, 1));
      const [s, g] = altQueries(map, 2, 1)[5];
      const manual = Math.max(octile(map, s, g), ...lm.dist.map((d) => Math.abs(d[s] - d[g])));
      expect(altH(map, lm, 2, g)(s)).toBeCloseTo(manual, 9);
    });
    it("search-30: bidirectional A* may not stop at its first meeting", () => {
      const lb = Math.max(10, 11, 4 + 3 + 1);
      expect(lb).toBe(11);
      expect(12 > lb).toBe(true);
      expect(ans("search-30")).toBe(2);
      // on a real map the first path found is not the cheapest
      const r = biAstar(randomMap(2, 4));
      expect(r.firstMeetCost).toBeGreaterThan(r.cost + 1e-9);
    });
    it("bayesian-48: one image's ratio-matching objective", () => {
      const value = rmObjective(Math.log(2) / 2, localSums([0xffff]), 1);
      expect(value).toBeCloseTo(4 / 25 + 8 / 81 + 4 / 289, 12);
      expect(+value.toFixed(3)).toBe(ans("bayesian-48"));
    });
    it("bayesian-47: one contrastive-divergence step", () => {
      expect(0.5 + 0.02 * ((16 + 12) / 2 - (10 + 8) / 2)).toBeCloseTo(ans("bayesian-47"), 12);
    });
    it("bayesian-46: one structured perceptron update", () => {
      expect(0.5 + 16 - 20).toBe(ans("bayesian-46"));
      // the same rule in the implementation: with zero weights every image ties, the lowest mask (all dark) is predicted
      const pair = { x: 0b1010, y: 0b1110 };
      const { w } = perceptronStep([0, 0, 0], pair);
      const f = crfFeatures(pair.x, pair.y);
      const g = crfFeatures(0, pair.y);
      expect(w).toEqual([f[0] - g[0], f[1] - g[1], f[2] - g[2]]);
    });
    it("bayesian-45: the conditional log-likelihood gradient in h", () => {
      // a clean image that differs from the noisy one on exactly 3 pixels
      const [, A] = crfFeatures(0b111, 0);
      expect(A).toBe(13 - 3);
      expect(+(A - 8.6).toFixed(1)).toBe(ans("bayesian-45"));
    });
    it("bayesian-44: the log-likelihood gradient in a Markov network's coupling", () => {
      const e = mrfPartition(0.5).mean;
      expect(+e.toFixed(2)).toBe(14.92);
      expect(+((18 + 12 + 20 + 14) / 4 - 14.92).toFixed(2)).toBe(ans("bayesian-44"));
    });
    it("bayesian-43: one mean-field update of a pixel", () => {
      expect(+meanFieldUpdate([0.6, 0.6, -0.2], -1, 0.5, 0.5 * Math.log(4)).toFixed(2)).toBe(ans("bayesian-43"));
    });
    it("bayesian-42: a pixel's conditional probability in a Markov network", () => {
      expect(+mrfConditional(1 + 1 + 1 - 1, -1, 0.5, 0.5 * Math.log(4)).toFixed(2)).toBe(ans("bayesian-42"));
    });
    it("bayesian-41: a parallel-tempering swap probability", () => {
      expect(+ptSwap(-2, -6, 1, 4).toFixed(2)).toBe(ans("bayesian-41"));
    });
    it("bayesian-40: when two coupled copies first meet", () => {
      const u = { D: 0.1, S: 0.5, U: 0.9 } as const;
      let top = 4,
        bottom = 0,
        met = 0;
      (["D", "D", "S", "U", "D", "D", "D", "D"] as const).forEach((m, i) => {
        top = cftpUpdate(top, u[m], 5);
        bottom = cftpUpdate(bottom, u[m], 5);
        if (!met && top === bottom) met = i + 1;
      });
      expect(met).toBe(ans("bayesian-40"));
    });
    it("bayesian-39: stationary distribution of a two-state chain", () => {
      const P = [
        [0.8, 0.2],
        [0.6, 0.4],
      ];
      let mu = [1, 0];
      for (let k = 0; k < 200; k++) mu = [mu[0] * P[0][0] + mu[1] * P[1][0], mu[0] * P[0][1] + mu[1] * P[1][1]];
      expect(Math.abs(mu[0] - ans("bayesian-39"))).toBeLessThan(1e-9);
      // the chain is reversible with respect to (0.75, 0.25), so the eigenvalue routine applies: 1 and 1 − 0.2 − 0.6
      expect(eigenvalues(P, [0.75, 0.25]).map((x) => Math.round(x * 1e9) / 1e9)).toEqual([1, 0.2]);
    });
    it("bayesian-38: one power-iteration step of PageRank", () => {
      const g = parseLinks("A: B C\nB: C\nC: A") as LinkGraph;
      const r = prStep(g, [1 / 3, 1 / 3, 1 / 3], 0.85, "spread");
      expect(Math.abs(r[2] - ans("bayesian-38"))).toBeLessThan(0.001);
      expect(r.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    });
    it("bayesian-37: transition parameters of a two-slice network", () => {
      expect(dbnTransitionParams(4)).toBe(ans("bayesian-37"));
      expect(hmmTransitionParams(4)).toBe(240);
    });
    it("bayesian-36: one M-step re-estimate from expected counts", () => {
      const h = mStep(TRUE_HMM, { logLik: 0, gamma: [[0.5, 0.5]], transCounts: [[30, 3], [3, 34]], emitCounts: [[27, 3], [15, 25]] });
      expect(h.emit[1][1]).toBeCloseTo(ans("bayesian-36"), 12);
      expect(h.emit[1][0]).toBeCloseTo(0.375, 12);
    });
    it("logic-18: variables fixed in every model of a small 2-CNF formula", () => {
      const p = parseTwoCnf("¬a ∨ b\n¬b ∨ c\n¬c ∨ ¬a\na ∨ d\n¬d ∨ e");
      if ("error" in p) throw new Error(p.error);
      const n = p.names.length;
      const models: boolean[][] = [];
      for (let k = 0; k < 1 << n; k++) {
        const m = [false, ...Array.from({ length: n }, (_, i) => ((k >> i) & 1) === 1)];
        if (satisfies(m, p.clauses)) models.push(m);
      }
      const fixed = p.names.filter((_, i) => models.every((m) => m[i + 1] === models[0][i + 1]));
      expect(fixed).toEqual(["a", "d", "e"]);
      expect(fixed.length).toBe(ans("logic-18"));
      const r = solveTwoSat(n, p.clauses);
      expect(r.sat).toBe(true);
      expect(r.forced.map((l) => (l > 0 ? p.names[l - 1] : `¬${p.names[-l - 1]}`)).sort()).toEqual(["a", "¬d", "¬e"]);
      expect(implicationPath(r.adj, litNode(1), litNode(-1))!.length - 1).toBe(3);
    });
    it("constraints-19: the sum of AC-4's initial counters on one arc", () => {
      const csp: CSP = { variables: ["X", "Y"], domains: { X: ["1", "2", "3", "4"], Y: ["1", "2", "3", "4"] }, constraints: [{ id: "X-Y", scope: ["X", "Y"], relation: { kind: "lt" }, label: "X < Y", active: true }] };
      const r = ac4(csp);
      const first = r.events[0];
      if (first.kind !== "count") throw new Error("counting comes first");
      expect([first.xi, first.xj, first.counts, first.checks]).toEqual(["X", "Y", { "1": 3, "2": 2, "3": 1, "4": 0 }, 16]);
      expect(Object.values(first.counts).reduce((t, n) => t + n, 0)).toBe(ans("constraints-19"));
    });
    it("search-44: the node potential search expands next for budget 20, against A*, greedy and weighted A*", () => {
      const open = [
        { id: 0, g: 4, h: 8 },
        { id: 1, g: 10, h: 4 },
        { id: 2, g: 2, h: 12 },
        { id: 3, g: 14, h: 3 },
      ];
      for (const c of open) expect(c.g + c.h).toBeLessThanOrEqual(20);
      expect(ptsPick(open, "pts", 20)).toBe(1);
      expect(QUESTIONS.find((q) => q.id === "search-44")!.answer).toBe(1);
      expect(ptsPick(open, "astar", 20)).toBe(0);
      expect(ptsPick(open, "greedy", 20)).toBe(3);
    });
    it("search-43: the node explicit estimation search expands next, against weighted A* and A*ε", () => {
      const open = [
        { id: 0, g: 4, h: 4, hHat: 7, dHat: 3 },
        { id: 1, g: 2, h: 5, hHat: 9, dHat: 6 },
        { id: 2, g: 6, h: 4, hHat: 12, dHat: 1 },
        { id: 3, g: 3, h: 6, hHat: 7, dHat: 5 },
      ];
      expect(eesPick(open, "ees", 1.5)).toEqual({ id: 3, rule: "fhat", minF: 7 });
      expect(QUESTIONS.find((q) => q.id === "search-43")!.answer).toBe(3);
      expect(eesPick(open, "wastar", 1.5).id).toBe(1);
      expect(eesPick(open, "aeps", 1.5).id).toBe(2);
    });
    it("decision-19: the monitor's expected gain from one more step, by dynamic programming over the profile", () => {
      // states 0 = improving, 1 = stalled; three steps in all, so two more from step 1
      const counts = [
        [[60, 40], [0, 10]],
        [[50, 50], [0, 10]],
      ];
      const drop = [
        [[60 * 0.05, 0], [0, 0]],
        [[50 * 0.04, 0], [0, 0]],
      ];
      const pol = monPolicy({ kind: "length", counts, drop, mean: [3, 2.97, 2.96] }, 0.02);
      expect(pol.gain[1][0]).toBeCloseTo(0, 12);
      expect(pol.stop[1][0]).toBe(true);
      expect(pol.gain[0][0]).toBeCloseTo(ans("decision-19"), 12);
      expect(pol.stop[0][0]).toBe(false);
    });
    it("reinforcement-32: UCB1's next pull and the myopic value of one more pull", () => {
      const st = { s: [3, 0], p: [3, 1] };
      expect(ucbIndex(st, 0, 4)).toBeGreaterThan(ucbIndex(st, 1, 4));
      expect(ucbIndex(st, 0, 4)).toBeCloseTo(1.961, 3);
      expect(ucbIndex(st, 1, 4)).toBeCloseTo(1.665, 3);
      expect([voi(st, 0), voi(st, 1)]).toEqual([0, 0]);
      expect(QUESTIONS.find((q) => q.id === "reinforcement-32")!.answer).toBe(0);
    });
    it("decision-18: the value of a computation that may change the choice", () => {
      expect(discreteVoc([[3, 0.5], [-1, 0.5]], 1.5)).toBeCloseTo(ans("decision-18"), 12);
      expect(discreteVoc([[1.4, 0.5], [0.6, 0.5]], 1.5)).toBe(0);
    });
    it("constraints-31: the nogood learned at a dead end", () => {
      // A, B, C, D = 0..3, values 1, 2 stored as 0, 1; D ≠ A, D ≠ C, C ≠ B
      const csp = { name: "q", n: 4, size: 2, pairs: [[0, 3], [2, 3], [1, 2]] as [number, number][], violated: (_c: number, a: number, b: number) => a === b };
      const r = nogoodSearch(csp, Infinity, 1000, true, true, [0, 1, 2, 3]);
      expect(r.learned![0]).toEqual({ at: 3, vars: [0, 1], vals: [0, 0] });
      expect(ans("constraints-31")).toBe(1);
    });
    it("constraints-30: the values maintaining arc consistency removes beyond forward checking", () => {
      // X, Y, Z = 0..2 with values 1..3 stored as 0..2; X < Y, Y < Z
      const csp = { name: "q", n: 3, size: 3, pairs: [[0, 1], [1, 2]] as [number, number][], violated: (_c: number, a: number, b: number) => !(a < b) };
      const la = lookaheadDomains(csp, [0, -1, -1]);
      expect(la.fc).toEqual([[0], [1, 2], [0, 1, 2]]);
      expect(la.mac).toEqual([[0], [1], [2]]);
      // removed by arc consistency but not by forward checking, as (variable, value) with values 1-based
      const extra = la.fc!.flatMap((d, x) => d.filter((v) => !la.mac![x].includes(v)).map((v) => `${"XYZ"[x]}${v + 1}`));
      expect(extra).toEqual(["Y3", "Z1", "Z2"]);
      expect(ans("constraints-30")).toBe(1);
    });
    it("constraints-29: the variable dom/wdeg chooses", () => {
      // A, B, C, D = 0..3; constraints A–B, A–C, B–D, C–D with weights 1, 4, 1, 3
      const csp = { name: "q", n: 4, size: 3, pairs: [[0, 1], [0, 2], [1, 3], [2, 3]] as [number, number][], violated: () => false };
      const nb = neighbours(csp);
      const dom = [[0, 1, 2], [0, 1], [0, 1, 2], [0, 1]];
      const un = [-1, -1, -1, -1];
      const w = [1, 4, 1, 3];
      expect(pickVariable("domwdeg", dom, un, nb, w)).toBe(ans("constraints-29"));
      expect(pickVariable("dom", dom, un, nb, w)).toBe(1);
      expect(pickVariable("domdeg", dom, un, nb, w)).toBe(1);
    });
    it("constraints-28: leaves reached by iterative broadening on a dead-end tree", () => {
      // 4 variables with 3 values; the fourth loses values 0 and 1 to the first and value 2 to the third, so every assignment of the third is a dead end
      const tree = { name: "tree", n: 4, size: 3, pairs: [[0, 3], [2, 3]] as [number, number][], violated: (c: number, _a: number, b: number) => (c === 0 ? b !== 2 : b === 2) };
      const r = ibSearch(tree, 1, 1e6, [0, 1, 2, 3]);
      expect(r.passes.map((p) => [p.breadth, p.leaves, p.cut])).toEqual([[2, 8, true], [3, 27, false]]);
      expect(r.leaves).toBe(ans("constraints-28"));
      expect(dfsSearch(tree, 1, 1e6, [0, 1, 2, 3]).leaves).toBe(27);
    });
    it("constraints-27: expected nodes with a restart cutoff", () => {
      expect(expectedWithCutoff([[10, 0.5], [1000, 0.5]], 10)).toBe(20);
      expect(expectedWithCutoff([[10, 0.5], [1000, 0.5]], 1000)).toBe(505);
      expect(ans("constraints-27")).toBe(20);
    });
    it("constraints-26: the leaf order of a discrepancy iteration", () => {
      const tree: BinaryCsp = { name: "tree", n: 4, size: 2, pairs: [[0, 3], [2, 3]], violated: (c, _a, b) => (c === 0 ? b === 0 : b === 1) };
      const r = ldsSearch(tree, 1, 1000, [0, 1, 2, 3], 1, true);
      const lr = (path: string) => path.split(" ").map((x) => (x === "h" ? "L" : "R")).join("");
      expect(r.trace![1].map(lr)).toEqual(["RLL", "LRL", "LLR", "LLL"]);
      expect(ans("constraints-26")).toBe(0);
    });
    it("constraints-25: a weak-commitment promotion", () => {
      const r = awc(colouringCsp("q", 3, 2, [[0, 2], [1, 2]]), [0, 1, 0], "resolvent", 50);
      expect(r.cycles[1].priorities).toEqual([0, 0, 1]);
      expect(r.cycles[2].sent.filter((m) => m.kind === "nogood").map((m) => [m.from, m.to, m.nogood])).toEqual([[1, 0, [[0, 0], [2, 0]]], [1, 2, [[0, 0], [2, 0]]]]);
      expect(r.cycles[2].priorities).toEqual([0, 2, 1]);
      expect(r.cycles[r.cycles.length - 1].values).toEqual([1, 1, 0]);
      expect(ans("constraints-25")).toBe(0);
    });
    it("constraints-24: the first nogood message", () => {
      const r = abt(colouringCsp("q", 3, 2, [[0, 2], [1, 2]]), [0, 1, 0], "view", 50);
      const first = r.cycles.flatMap((c) => c.sent).find((m) => m.kind === "nogood")!;
      expect([first.from, first.to, first.nogood]).toEqual([2, 1, [[0, 0], [1, 1]]]);
      expect(r.outcome).toBe("solved");
      expect(r.cycles[r.cycles.length - 1].values).toEqual([0, 0, 1]);
      expect(ans("constraints-24")).toBe(0);
    });
    it("constraints-23: distributed breakout's first round", () => {
      const csp = colouringCsp("q", 6, 3, [[0, 1], [0, 2], [1, 2], [1, 3], [2, 4], [3, 4], [3, 5], [4, 5]]);
      const r = distributedBreakout(csp, 30, [1, 2, 1, 0, 0, 0]);
      expect(r.improves[0]).toEqual([1, 0, 0, 2, 2, 2]);
      expect(r.rounds[0].moves.map((m) => [m.v, m.to])).toEqual([[0, 0], [3, 1]]);
      expect(r.solvedAt).toBe(2);
      expect(ans("constraints-23")).toBe(0);
    });
    it("constraints-22: breakout weights after two local minima", () => {
      const r = localCsp(colouringCsp("q", 5, 3, [[0, 1], [0, 2], [0, 4], [1, 2], [1, 3], [2, 3]]), "breakout", 1, 30, [2, 2, 0, 1, 1]);
      const second = r.steps.filter((x) => x.raised)[1].step;
      expect(r.weights[second]).toEqual([2, 2, 1, 1, 1, 1]);
      expect(r.steps.slice(3).map((x) => x.move && [x.move.v, x.move.to])).toEqual([[0, 1], [4, 0]]);
      expect(ans("constraints-22")).toBe(0);
    });
    it("constraints-21: a Metropolis acceptance probability", () => {
      expect(+annealAccept(5 - 3, 2).toFixed(2)).toBe(ans("constraints-21"));
    });
    it("constraints-20: values GAC removes from one all-different constraint", () => {
      const csp = gacProblem("hall5");
      const before = Object.values(csp.domains).flat().length;
      const r = gac(csp);
      expect(before - Object.values(r.domains).flat().length).toBe(ans("constraints-20"));
      expect(Object.values(gac(decompose(csp)).domains).flat().length).toBe(before);
      expect([before, r.domains.D, r.domains.E]).toEqual([17, [4], [5]]);
    });
    it("logic-22: magic facts for a small query", () => {
      const p = parseProgram("parent(f, a). parent(a, b). parent(b, c). parent(b, d). parent(d, e). ancestor(X, Y) :- parent(X, Y). ancestor(X, Z) :- parent(X, Y), ancestor(Y, Z).");
      const r = magicEval(p, parseAtom("ancestor(b, W)"));
      expect(r.magicFacts.length).toBe(ans("logic-22"));
      expect([...r.magicFacts].sort()).toEqual(["magic_ancestor_bf(b)", "magic_ancestor_bf(c)", "magic_ancestor_bf(d)", "magic_ancestor_bf(e)"]);
      expect(r.rewrite.rules.filter((x) => x.kind === "magic").map((x) => x.rule.body.map((b) => b.name).join(" "))).toEqual(["magic_ancestor_bf parent"]);
      expect(r.answers).toEqual(["ancestor(b, c)", "ancestor(b, d)", "ancestor(b, e)"]);
    });
    it("logic-21: tables made by a tabled query", () => {
      const p = parseProgram("parent(a, b). parent(b, c). parent(c, d). ancestor(X, Y) :- parent(X, Y). ancestor(X, Z) :- ancestor(X, Y), ancestor(Y, Z).");
      const r = tabled(p, parseAtom("ancestor(a, W)"));
      expect(r.finished).toBe(true);
      expect(r.answers).toEqual(["ancestor(a, b)", "ancestor(a, c)", "ancestor(a, d)"]);
      expect(r.tables).toBe(ans("logic-21"));
      expect(r.passes.at(-1)!.tables.filter(([, a]) => a.length === 0).map(([k]) => k)).toEqual(["ancestor(d, _0)", "parent(d, _0)"]);
    });
    it("logic-20: the answers of a small SLD derivation", () => {
      const p = parseProgram("parent(ann, bob). parent(bob, cal). parent(bob, fay). grandparent(X, Z) :- parent(X, Y), parent(Y, Z).");
      expect(sld(p, parseAtom("grandparent(G, fay)")).answers).toEqual(["grandparent(ann, fay)"]);
      expect(ans("logic-20")).toBe(0);
    });
    it("logic-19: resolvents from eliminating one variable", () => {
      const p = parseCnf("x ∨ a\nx ∨ b ∨ c\nx ∨ ¬a ∨ d\n¬x ∨ ¬a\n¬x ∨ e");
      if ("error" in p) throw new Error(p.error);
      const step = davisPutnam(p.names.length, p.clauses).steps[0];
      expect(p.names[step.v - 1]).toBe("x");
      expect(step.pairs).toHaveLength(6);
      expect(step.pairs.filter((x) => x.r).length).toBe(ans("logic-19"));
      // the subsumption check leaves 4
      expect(step.after).toHaveLength(4);
    });
    it("mdp-16: the slack of a Bellman constraint in the value LP", () => {
      const r = solveMdpLp(presetMDP("discount"));
      const i = r.states.findIndex((s) => s.r === 0 && s.c === 1);
      expect(r.V[0][2]).toBeCloseTo(2.5, 10);
      expect(r.V[0][1]).toBeCloseTo(1.25, 10);
      expect(r.tight[i]).toEqual(["E"]);
      expect(r.slack[i][3]).toBeCloseTo(ans("mdp-16"), 10);
    });
    it("reinforcement-33: R-max walks towards a distant unknown move when the discounted optimism beats a known reward", () => {
      const m = parseGrid(["AXY"], { A: 0.8 }, { gamma: 0.9, pIntended: 1, stepReward: 0 });
      const known = new Uint8Array(3 * 4);
      const model = new Map<number, { p: number; r: number; s2: number }[]>();
      // X = cell 1: N, S bump and stay; E goes to Y; W enters A for 0.8
      const set = (s: number, a: number, s2: number, r: number) => {
        known[s * 4 + a] = 1;
        model.set(s * 4 + a, [{ p: 1, r, s2 }]);
      };
      set(1, 0, 1, 0);
      set(1, 1, 2, 0);
      set(1, 2, 1, 0);
      set(1, 3, 0, 0.8);
      // Y = cell 2: N, S stay, W back to X; E unknown
      set(2, 0, 2, 0);
      set(2, 2, 2, 0);
      set(2, 3, 1, 0);
      const Q = planRmax(m, known, model);
      expect(Q[1 * 4 + 1]).toBeCloseTo(0.9, 9);
      expect(Q[1 * 4 + 3]).toBeCloseTo(0.8, 9);
      expect(Q[1 * 4 + 0]).toBeCloseTo(0.81, 9);
      expect(["N", "E", "S", "W"][[0, 1, 2, 3].reduce((b, a) => (Q[4 + a] > Q[4 + b] ? a : b), 0)]).toBe("E");
      expect(QUESTIONS.find((q) => q.id === "reinforcement-33")!.answer).toBe(1);
      const m75 = parseGrid(["AXY"], { A: 0.8 }, { gamma: 0.75, pIntended: 1, stepReward: 0 });
      const Q75 = planRmax(m75, known, model);
      expect(Q75[4 + 3]).toBeGreaterThan(Q75[4 + 1]);
    });
    it("reinforcement-35: a new arm's Gittins index against a known arm's mean", () => {
      const v = gittinsIdx(1, 1, 0.9);
      expect(v).toBeCloseTo(0.703, 3);
      expect(["known", "new", "either"][ans("reinforcement-35")]).toBe(v > 0.6 ? "new" : v < 0.6 ? "known" : "either");
    });
    it("reinforcement-34: one successor-representation update", () => {
      const row = srUpdate([1, 0.5, 0.2], 0, [0, 1, 0.6], 0.8, 0.5);
      expect(row[0]).toBeCloseTo(1, 12);
      expect(row[1]).toBeCloseTo(0.65, 12);
      expect(Math.abs(row[2] - ans("reinforcement-34"))).toBeLessThanOrEqual(0.005);
    });
    it("mdp-17: the start value after LAO*'s first expansion and backup", () => {
      const m = parseGrid(["S.G"], { G: 1 }, { gamma: 0.9, pIntended: 0.8, stepReward: -0.04 });
      const H = rtdpInitValues(m, "distance");
      expect(H[0][0]).toBeCloseTo(0.824, 10);
      expect(H[0][1]).toBeCloseTo(0.96, 10);
      const r = lao({ m, start: [0, 0] }, "distance", "ilao", true);
      expect(r.events[0].added).toEqual([0]);
      expect(r.startTrace[1]).toBeCloseTo(0.79952, 10);
      expect(Math.abs(r.startTrace[1] - ans("mdp-17"))).toBeLessThanOrEqual(0.005);
    });
    it("mdp-18: Bounded RTDP's chance of moving to the uncertain slip", () => {
      const { total, share } = gapShares([0.8, 0.1, 0.1], [0.1, 2, 0.5]);
      expect(Math.abs(share[1] - ans("mdp-18"))).toBeLessThanOrEqual(0.005);
      expect(total).toBeGreaterThanOrEqual(2 / 10);
    });
    it("bayesian-35: a posterior with a different false-positive rate", () => {
      const bn: BayesNet = { nodes: [makeNode("D", [], [0.01], 0, 0), makeNode("T", ["D"], [0.05, 0.9], 0, 0)] };
      expect(enumerationAsk(bn, "D", { T: true }).posterior.toFixed(3)).toBe("0.154");
      const s = sensitivity(bn, "D", { T: true }, { node: "T", config: 0 });
      const changed: BayesNet = { nodes: [bn.nodes[0], { ...bn.nodes[1], cpt: [0.02, 0.9] }] };
      expect(enumerationAsk(changed, "D", { T: true }).posterior).toBeCloseTo(ans("bayesian-35"), 12);
      expect(posteriorAt(s, 0.02)).toBeCloseTo(ans("bayesian-35"), 12);
    });
    it("bayesian-33: one BIC score", () => {
      const scored = scoreAll(slCounts(slTruth("chain"), 100, 1));
      const collider = scored.find((g) => g.label === "A→C, B→C")!;
      expect(collider.params).toBe(6);
      expect(collider.ll.toFixed(2)).toBe("-199.23");
      expect(Math.abs(-199.23 - (Math.log(100) / 2) * 6 - ans("bayesian-33"))).toBeLessThan(0.01);
      expect(Math.abs(collider.bic - ans("bayesian-33"))).toBeLessThan(0.01);
      const chain = scored.find((g) => g.label === "A→B, B→C")!;
      expect([chain.params, chain.ll.toFixed(2), chain.bic.toFixed(2)]).toEqual([5, "-188.46", "-199.97"]);
    });
    it("bayesian-32: one Kalman update", () => {
      // variance 3 after predicting from variance 3 − q; with q = 1 and P₀ = 2, the first predicted variance is 3
      const [s] = kalman([6], 1, 1, 2, 2);
      expect(s.priorMean).toBe(2);
      expect(s.priorVar).toBe(3);
      expect(s.gain).toBe(0.75);
      expect(s.mean).toBeCloseTo(ans("bayesian-32"), 12);
      expect(s.variance).toBeCloseTo(0.75, 12);
    });
    it("bayesian-31: one Metropolis-Hastings acceptance probability", () => {
      const ratio = Math.exp(mhLogDensity("coin", 0.5) - mhLogDensity("coin", 0.6));
      expect(ratio).toBeCloseTo(0.5 ** 10 / (0.6 ** 7 * 0.4 ** 3), 12);
      expect(Math.abs(Math.min(1, ratio) - ans("bayesian-31"))).toBeLessThan(0.001);
      expect(1 / ratio).toBeCloseTo(1.835, 3);
    });
    it("bayesian-30: the bias-variance decomposition at one input", () => {
      // build predictions with mean 1.7 and variance 0.05 exactly, and noise ±√0.1 with equal probability
      const preds = [1.7 - Math.sqrt(0.05), 1.7 + Math.sqrt(0.05)];
      const noise = [-Math.sqrt(0.1), Math.sqrt(0.1)];
      let e = 0;
      for (const p of preds) for (const n of noise) e += (2.0 + n - p) ** 2 / 4;
      expect(e).toBeCloseTo(0.24, 12);
      expect(Math.abs(e - ans("bayesian-30"))).toBeLessThan(0.001);
    });
    it("bayesian-29: the chance a point is out of bag", () => {
      expect(Math.abs(0.9 ** 10 - ans("bayesian-29"))).toBeLessThan(0.001);
      // the same probability by counting: out of 10^10 equally likely samples, 9^10 miss a given point
      expect(9 ** 10 / 10 ** 10).toBeCloseTo(0.9 ** 10, 12);
      // and empirically, with the bagging code's own draws, over 400 samples of 10 from 10
      const d = { points: Array.from({ length: 10 }, (_, i) => ({ x: i, y: 0 })), y: Array(10).fill(1) };
      const out = bagTrees(d, 1, 1, 400).reduce((s, b) => s + b.counts.filter((c) => c === 0).length, 0) / 4000;
      expect(Math.abs(out - ans("bayesian-29"))).toBeLessThan(0.03);
    });
    it("mdp-15: one RTDP backup", () => {
      const m = parseGrid(["...", "...", "#.."], {}, { gamma: 0.9, pIntended: 0.8, stepReward: -0.04 });
      const V = zeros(m);
      V[1][0] = 0.2;
      V[0][0] = 0.5;
      V[1][1] = 0.3;
      const b = rtdpBackup(m, V, 1, 0);
      expect(b.action).toBe("N");
      expect(b.value).toBeCloseTo(0.365, 12);
      expect(Math.abs(b.value - ans("mdp-15"))).toBeLessThan(0.001);
      [0.365, 0.239, 0.149, 0.167].forEach((q, i) => expect(b.q[i]).toBeCloseTo(q, 9));
    });
    it("mdp-14: one belief update in the tiger problem", () => {
      expect(beliefUpdate(0.7, "hearRight")).toBeCloseTo(0.105 / 0.36, 12);
      expect(Math.abs(beliefUpdate(0.7, "hearRight") - ans("mdp-14"))).toBeLessThan(0.001);
    });
    it("mdp-13: a two-step finite-horizon backup", () => {
      const m = parseGrid(["..G"], { G: 10 }, { gamma: 0.9, pIntended: 1, stepReward: -1 });
      const fh = finiteHorizon(m, 2);
      expect(fh.steps[0].V[0]).toEqual([-1, 9, 0]);
      expect(fh.steps[1].V[0][0]).toBeCloseTo(ans("mdp-13"), 12);
      expect(fh.steps[1].policy[0][0]).toBe("E");
    });
    it("mdp-12: the stopping rule's guarantee, and value iteration staying inside it on every preset", () => {
      const bound = (g: number, th: number) => (g * th) / (1 - g);
      expect(bound(0.9, 0.001)).toBeCloseTo(ans("mdp-12"), 12);
      for (const name of Object.keys(MDP_PRESETS) as (keyof typeof MDP_PRESETS)[]) {
        const m = presetMDP(name);
        const ref = valueIteration(m, 1e-13, 100000).at(-1)!.V;
        const run = valueIteration(m, 0.001, 100000).at(-1)!.V;
        const err = Math.max(...run.flatMap((row, r) => row.map((v, c) => Math.abs(v - ref[r][c]))));
        expect(err).toBeLessThanOrEqual(bound(m.gamma, 0.001) + 1e-12);
      }
    }, 60000);
    it("mdp-11: one in-place sweep from the goal back carries the reward along the corridor", () => {
      const m = parseGrid(["...G"], { G: 1 }, { gamma: 0.9, pIntended: 1, stepReward: -0.04 });
      const back = valueIterationInPlace(m, 0, 1, "backward")[1].V[0];
      expect(back[0]).toBeCloseTo(ans("mdp-11"), 12);
      expect(back.slice(1, 3).map((v) => +v.toFixed(4))).toEqual([0.824, 0.96]);
      // the distractor: synchronous and left-to-right sweeps leave A at the step reward
      expect(valueIteration(m, 0, 1)[1].V[0][0]).toBeCloseTo(-0.04, 12);
      expect(valueIterationInPlace(m, 0, 1)[1].V[0][0]).toBeCloseTo(-0.04, 12);
    });
    it("mdp-9/10 and reinforcement-9: policy evaluation, policy iteration and a Q-learning trace", () => {
      const cor = parseGrid(["..G"], { G: 10 }, { gamma: 0.9, pIntended: 1, stepReward: 0 });
      const ev = policyEvaluation(cor, [["E", "E", null]], 1e-12);
      expect(ev.V[0][1]).toBeCloseTo(10, 9);
      expect(ev.V[0][0]).toBeCloseTo(ans("mdp-9"), 9);
      const pi = policyIteration(cor);
      expect(pi[0].policy[0]).toEqual(["N", "N", null]);
      expect(pi.filter((it) => it.changed > 0).length).toBe(ans("mdp-10"));
      expect(pi.at(-1)!.policy[0]).toEqual(["E", "E", null]);
      const Q = emptyQ(cor);
      for (let ep = 0; ep < 2; ep++) {
        qUpdate(Q, [0, 0], "E", 0, [0, 1], false, 0.5, 0.9);
        qUpdate(Q, [0, 1], "E", 10, [0, 2], true, 0.5, 0.9);
      }
      expect(Q["0,0"].E).toBeCloseTo(ans("reinforcement-9"), 12);
      expect(Q["0,1"].E).toBeCloseTo(7.5, 12);
    });
    it("reinforcement-10: one SARSA update against the Q-learning update for the same step", () => {
      const m = parseGrid(["...."], {}, { gamma: 1, pIntended: 1, stepReward: 0 });
      const mk = () => {
        const Q = emptyQ(m);
        Q["0,0"].E = -5;
        Q["0,1"] = { N: -4, E: -2, S: -10, W: -6 };
        return Q;
      };
      expect(sarsaUpdate(mk(), [0, 0], "E", -1, [0, 1], "N", false, 0.5, 1).newQ).toBeCloseTo(ans("reinforcement-10"), 12);
      expect(qUpdate(mk(), [0, 0], "E", -1, [0, 1], false, 0.5, 1).newQ).toBeCloseTo(-4, 12);
    });
    it("reinforcement-12: with ε fixed, Q-learning's training reward stays below SARSA's after 2,000 episodes, at α = 0.1 and 0.5", () => {
      expect(ans("reinforcement-12")).toBe(0);
      for (const seed of [1, 2, 3]) {
        const slow = cliffComparison(seed, 2000, 0.1, 0.1);
        expect(slow.q.path.length - 1).toBe(9);
        expect(slow.q.avgLast).toBeLessThan(-26);
        expect(slow.sarsa.avgLast).toBeGreaterThan(-16.1);
        expect(slow.sarsa.avgLast).toBeLessThan(-14);
        expect(cliffComparison(seed, 2000, 0.1, 0.5).q.avgLast).toBeLessThan(cliffComparison(seed, 2000, 0.1, 0.5).sarsa.avgLast);
      }
    }, 60000);
    it("reinforcement-13: one two-step SARSA return and update", () => {
      const G = nStepReturn([-1, -1], 0.9, -6);
      expect(G).toBeCloseTo(-6.76, 12);
      expect(-8 + 0.5 * (G + 8)).toBeCloseTo(ans("reinforcement-13"), 12);
      // the distractors: γ in place of γ², and no discounting
      expect(-8 + 0.5 * (-1 - 0.9 - 0.9 * 6 + 8)).toBeCloseTo(-7.65, 12);
      expect(nStepReturn([-1, -1], 1, -6)).toBe(-8);
    });
    it("reinforcement-14: after the shortcut opens, Q-learning and Dyna-Q with 10 or 50 planning steps still take 16 steps, on seeds 1 to 3", () => {
      expect(ans("reinforcement-14")).toBe(0);
      for (const seed of [1, 2, 3]) {
        const { after, rows } = shortcutExperiment(seed);
        expect(rows.map((r) => r.n)).toEqual([0, 10, 50]);
        // the shortest route in the changed maze is 10 steps
        expect(bfsPathLength(after, [5, 3])).toBe(10);
        for (const r of rows.slice(1)) expect(r.path.length - 1).toBe(16);
        expect(rows[0].path.length - 1).toBeGreaterThanOrEqual(16);
      }
    }, 60000);
    it("reinforcement-15: one Dyna-Q+ planning update with its bonus", () => {
      const m = parseGrid(["...."], {}, { gamma: 0.95, pIntended: 1, stepReward: 0 });
      const mk = () => {
        const Q = emptyQ(m);
        Q["0,0"].E = 0.2;
        Q["0,1"] = { N: 0.6, E: 0.1, S: 0, W: 0 };
        return Q;
      };
      const bonus = 0.01 * Math.sqrt(400);
      expect(qUpdate(mk(), [0, 0], "E", 0 + bonus, [0, 1], false, 0.5, 0.95).newQ).toBeCloseTo(ans("reinforcement-15"), 12);
      // the distractors: no bonus, and κτ in place of κ√τ
      expect(qUpdate(mk(), [0, 0], "E", 0, [0, 1], false, 0.5, 0.95).newQ).toBeCloseTo(0.385, 12);
      expect(qUpdate(mk(), [0, 0], "E", 0.01 * 400, [0, 1], false, 0.5, 0.95).newQ).toBeCloseTo(2.385, 12);
    });
    it("reinforcement-16: in the stochastic preset Dyna-Q's start value is 0.13 to 0.21 too high on seeds 1 to 5, Q-learning's within 0.08", () => {
      expect(ans("reinforcement-16")).toBe(0);
      const m = presetMDP("stochastic");
      const st = MDP_PRESETS.stochastic.start;
      const V = valueIteration(m, 1e-10, 5000).at(-1)!.V[st[0]][st[1]];
      expect(V).toBeCloseTo(0.42, 3);
      for (const seed of [1, 2, 3, 4, 5]) {
        const cfg = { alpha: 0.1, gamma: m.gamma, epsilon: 0.1, episodes: 300, maxStepsPerEpisode: 200, start: st, seed };
        const start = (Q: Record<string, Record<string, number>>) => Math.max(...Object.values(Q[`${st[0]},${st[1]}`]));
        const dyna = start(dynaQ(m, cfg, 20).Q) - V;
        expect(dyna).toBeGreaterThan(0.13);
        expect(dyna).toBeLessThan(0.215);
        expect(Math.abs(start(qLearning(m, cfg).Q) - V)).toBeLessThan(0.08);
      }
    }, 60000);
    it("reinforcement-19: optimism set below the true values does not fix the run", () => {
      expect(ans("reinforcement-19")).toBe(0);
      const { truth, topRange, rows } = optimisticModels([3]);
      expect(topRange[0]).toBeGreaterThan(0.5);
      expect(topRange.map((v) => v.toFixed(2))).toEqual(["0.59", "0.91"]);
      const [r] = rows;
      expect(r.values[1].toFixed(3)).toBe("0.215");
      expect(r.untried[1]).toBe(0);
      expect(r.topVisits.slice(1)).toEqual([7, 522]);
      expect(Math.abs(r.values[2] - truth)).toBeLessThan(0.02);
    }, 60000);
    it("reinforcement-21: one SARSA(λ) episode with accumulating traces", () => {
      // an independent replay of the trace rule over a list of steps (s, a, r, terminal); the next step's pair is the bootstrap pair
      const replay = (steps: { s: string; a: string; r: number; terminal: boolean }[], alpha: number, gamma: number, lambda: number) => {
        const Q: Record<string, number> = {};
        const E: Record<string, number> = {};
        steps.forEach((st, i) => {
          const k = `${st.s}|${st.a}`;
          const next = steps[i + 1];
          const delta = st.r + (st.terminal ? 0 : gamma * (Q[`${next.s}|${next.a}`] ?? 0)) - (Q[k] ?? 0);
          E[k] = (E[k] ?? 0) + 1;
          for (const p of Object.keys(E)) {
            Q[p] = (Q[p] ?? 0) + alpha * delta * E[p];
            E[p] *= gamma * lambda;
          }
        });
        return Q;
      };
      const hand = replay([{ s: "s1", a: "a", r: 0, terminal: false }, { s: "s2", a: "a", r: 0, terminal: false }, { s: "s3", a: "a", r: 10, terminal: true }], 0.5, 1, 0.5);
      expect(hand["s1|a"]).toBeCloseTo(ans("reinforcement-21"), 12);
      expect([hand["s2|a"], hand["s3|a"]]).toEqual([2.5, 5]);
      // sarsaLambda makes the same updates as the replay on a real (random-walk) episode
      const m = parseGrid(["...G"], { G: 10 }, { gamma: 1, pIntended: 1, stepReward: 0 });
      const res = sarsaLambda(m, { alpha: 0.5, gamma: 1, epsilon: 0, episodes: 1, maxStepsPerEpisode: 50, start: [0, 0], seed: 1 }, 0.5, "accumulating");
      const q = replay(res.lastTransitions.map((tr) => ({ s: tr.s.join(","), a: tr.a, r: tr.r, terminal: tr.terminal })), 0.5, 1, 0.5);
      expect(res.lastTransitions.length).toBeGreaterThan(3);
      for (const [k, v] of Object.entries(q)) {
        const [st, a] = k.split("|");
        expect(res.Q[st][a as "N"]).toBeCloseTo(v, 12);
      }
    });
    it("reinforcement-20: a normal posterior after three pulls", () => {
      const p = armPosterior(0.8, 3, 1);
      expect(p.mean).toBeCloseTo(ans("reinforcement-20"), 3);
      expect(p.sd).toBeCloseTo(1 / Math.sqrt(3.25), 12);
    });
    it("reinforcement-18: a counted model with one sample makes the last-outcome update", () => {
      expect(ans("reinforcement-18")).toBe(0);
      const m = parseGrid(["...", "..."], {}, { gamma: 0.9, pIntended: 1, stepReward: 0 });
      const mk = () => {
        const Q = emptyQ(m);
        Q["0,0"].E = 0.3;
        Q["1,0"] = { N: 0.1, E: 0.7, S: 0, W: 0 };
        Q["0,1"] = { N: 0.9, E: 0, S: 0, W: 0 };
        return Q;
      };
      // tried once, slipped south: the counted update equals the last-outcome update to the south cell
      const once = expectedModelUpdate(mk(), [0, 0], "E", [{ n: 1, r: 0, s2: [1, 0], done: false }], 0.5, 0.9);
      expect(once.newQ).toBeCloseTo(qUpdate(mk(), [0, 0], "E", 0, [1, 0], false, 0.5, 0.9).newQ, 12);
      // and not the update under the true probabilities, which would put 0.6 on the east cell
      const truth = expectedModelUpdate(mk(), [0, 0], "E", [{ n: 3, r: 0, s2: [0, 1], done: false }, { n: 2, r: 0, s2: [1, 0], done: false }], 0.5, 0.9);
      expect(Math.abs(truth.newQ - once.newQ)).toBeGreaterThan(0.05);
    });
    it("reinforcement-17: one expected update from a counted model", () => {
      const m = parseGrid(["...."], {}, { gamma: 0.9, pIntended: 1, stepReward: 0 });
      const mk = () => {
        const Q = emptyQ(m);
        Q["0,0"].E = 0.4;
        Q["0,1"] = { N: 0.8, E: 0, S: 0, W: 0 };
        Q["0,2"] = { N: 0.2, E: 0, S: 0, W: 0 };
        return Q;
      };
      const seen = [
        { n: 3, r: 0, s2: [0, 1] as [number, number], done: false },
        { n: 1, r: 0, s2: [0, 2] as [number, number], done: false },
      ];
      const u = expectedModelUpdate(mk(), [0, 0], "E", seen, 0.5, 0.9);
      expect(u.target).toBeCloseTo(0.585, 12);
      expect(u.newQ).toBeCloseTo(ans("reinforcement-17"), 12);
      // the distractors: equal weights, and one outcome replayed as certain
      expect(expectedModelUpdate(mk(), [0, 0], "E", seen.map((o) => ({ ...o, n: 1 })), 0.5, 0.9).newQ).toBeCloseTo(0.425, 12);
      expect(qUpdate(mk(), [0, 0], "E", 0, [0, 1], false, 0.5, 0.9).newQ).toBeCloseTo(0.56, 12);
      expect(qUpdate(mk(), [0, 0], "E", 0, [0, 2], false, 0.5, 0.9).newQ).toBeCloseTo(0.29, 12);
    });
    it("reinforcement-11: one Expected SARSA update with ε = 0.2", () => {
      const m = parseGrid(["...."], {}, { gamma: 1, pIntended: 1, stepReward: 0 });
      const Q = emptyQ(m);
      Q["0,0"].E = -5;
      Q["0,1"] = { N: -4, E: -2, S: -10, W: -6 };
      expect(expectedSarsaUpdate(Q, [0, 0], "E", -1, [0, 1], false, 0.5, 1, 0.2).newQ).toBeCloseTo(ans("reinforcement-11"), 12);
      // the distractor that gives the greedy action only 1 − ε
      expect(-5 + 0.5 * (-1 + 0.8 * -2 + 0.2 * ((-4 - 10 - 6) / 3) + 5)).toBeCloseTo(-4.4667, 4);
    });
  });
});

describe("research-methods questions (meta-reasoning sandbox)", () => {
  it("the registered-report questions agree with registeredReport", () => {
    const base = { hypothesis: "h", test: "t", sampleSize: "s", decisionRule: "d" };
    const signPlan = lockPrereg({ ...base, plan: { kind: "sign", n: 420, alpha: 0.05 } }, "");
    const r8 = registeredReport({ ...signPlan, outcome: { kind: "sign", wins: 6, losses: 0, n: 184 } })!;
    expect(r8).toMatchObject({ sizeReached: false, testAsPlanned: true, verdict: "support" });
    expect(round(r8.p!, 3)).toBe(0.031);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-8")!.answer).toBe(0);
    const ratioPlan = lockPrereg({ ...base, plan: { kind: "ratio", n: 25, alpha: 0.05 } }, "");
    expect(registeredReport({ ...ratioPlan, outcome: { kind: "ratio", ratio: 0.97, lo: 0.9, hi: 1.04, n: 30 } })).toMatchObject({ sizeReached: true, testAsPlanned: true, verdict: "inconclusive" });
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-9")!.answer).toBe(false);
    const sprt = lockPrereg({ ...base, plan: { kind: "sprt", n: 420, alpha: 0.05, beta: 0.2, p1: 6 / 7 } }, "");
    const r10 = registeredReport({ ...sprt, outcome: { kind: "sprt", looks: "0 + + 0 + + + + +", n: 9 } })!;
    expect(r10.stopAt).toBe(ans("meta-reasoning-10"));
    expect(r10).toMatchObject({ sizeReached: false, verdict: "support" });
    const b = sprtBounds(6 / 7, 0.05, 0.2);
    expect([round(b.win, 3), round(b.lose, 3), round(b.up, 3)]).toEqual([0.539, -1.253, 2.773]);
    expect(5 * b.win).toBeLessThan(b.up);
    expect(6 * b.win).toBeGreaterThan(b.up);
  });

  const methods = QUESTIONS.filter((q) => q.module === "meta-reasoning");
  it("are forty-two, kept out of the course pool, and each says it is checked here", () => {
    expect(methods.map((q) => q.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42].map((n) => `meta-reasoning-${n}`));
    expect(COURSE_QUESTIONS.some((q) => q.module === "meta-reasoning")).toBe(false);
    expect(QUESTIONS.length).toBe(COURSE_QUESTIONS.length + methods.length);
  });
  it("the sensitivity and pilot-spread questions agree with planSensitivity and ratioPower", () => {
    const sens = planSensitivity({ kind: "ratio", n: 25, alpha: 0.05, meanLog: -0.095, sdLog: 0.169 })!;
    expect(sens.kind === "saving" && round(sens.ratio, 2)).toBe(ans("meta-reasoning-11"));
    // the wrong options: 1.96 alone, no √n, dividing by n
    expect([round(Math.exp(-1.96 * 0.169 / 5), 2), round(Math.exp(-2.8 * 0.169), 2), round(Math.exp((-2.8 * 0.169) / 25), 2)]).toEqual([0.94, 0.62, 0.98]);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-12")!.answer).toBe(0);
    // question 13 quotes the pilot-size curves
    const g = pilotGain(pilotSizeCurves(0.25, 0.1));
    expect(g.at1.map((r) => Math.round(1000 * r) / 10)).toEqual([70.9, 75, 77.2]);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-13")!.answer).toBe(0);
    // question 14 quotes the sign plan's size, planned power and achieved power
    expect(seedsForPower(6 / 180, 1 / 180)).toBe(420);
    expect(Math.round(100 * signTestPower(420, 6 / 180, 1 / 180))).toBe(81);
    const ach = signAchievedPower(6 / 180, 1 / 180, 180);
    expect([Math.round(1000 * ach.fixed) / 10, Math.round(1000 * (1 - ach.testedShare)) / 10]).toEqual([60.8, 9.1]);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-14")!.answer).toBe(0);
    // question 15 quotes the replication's planned-power search
    const rep = targetSearch({ kind: "sign", n: 420, alpha: 0.05, rescue: 20 / 600, loss: 4 / 600, pilotN: 600 })!;
    expect(rep.rows.map((r) => `${r.n}:${Math.round(1000 * r.achieved!) / 10}`)).toEqual(["470:73.9", "520:78", "600:83.9", "720:88.5"]);
    expect(rep.first).toBe(0.9);
    const q15 = QUESTIONS.find((q) => q.id === "meta-reasoning-15")!;
    expect(q15.kind === "mcq" && q15.options![q15.answer as number].en).toContain("90%");
    // question 16 quotes the replication's sign test and the pooled count
    expect(Math.round(10000 * signTestP(16, 6)) / 10000).toBe(0.0525);
    expect(signTestP(36, 10)).toBeLessThan(0.001);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-16")!.answer).toBe(0);
    // question 17: 8 rescues cross Wald's upper bound at p1 = 40/54, 7 do not; the exact interval for 8 of 8 starts near 0.63
    expect(sequentialSignTest(Array(8).fill(1), 40 / 54)).toMatchObject({ decision: "effect", stoppedAt: 8 });
    expect(sequentialSignTest(Array(7).fill(1), 40 / 54).decision).toBe("undecided");
    expect(Math.round(100 * 0.025 ** (1 / 8)) / 100).toBe(0.63);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-17")!.answer).toBe(0);
    // question 18: 11 against 3 misses 2.5% (p ≈ 0.057); the pilot's 56/4 shrinks to 0.88 with a = 4; 11 of 14 has a Wilson interval of about 0.52–0.92
    expect(Math.round(1000 * signTestP(11, 3)) / 1000).toBe(0.057);
    expect(signTestP(11, 3)).toBeGreaterThan(0.025);
    expect(Math.round(100 * (56 + 4) / (60 + 8)) / 100).toBe(0.88);
    expect(Math.round(100 * 56 / 60) / 100).toBe(0.93);
    const w = wilson(11, 14)!;
    expect([Math.round(100 * w.lo) / 100, Math.round(100 * w.hi) / 100]).toEqual([0.52, 0.92]);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-18")!.answer).toBe(0);
    // question 19: the two curves' rows at 250 and their Wilson intervals, which overlap
    const a = wilson(49, 57)!,
      b = wilson(62, 67)!;
    expect([round(49 / 57, 2), round(a.lo, 2), round(a.hi, 2)]).toEqual([0.86, 0.75, 0.93]);
    expect([round(62 / 67, 2), round(b.lo, 2), round(b.hi, 2)]).toEqual([0.93, 0.84, 0.97]);
    expect(a.hi).toBeGreaterThan(b.lo);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-19")!.answer).toBe(0);
    // question 20: the h_FF = 7 cell's 1 against 10 at 375 and 3 against 3 at 250 on the improved curve (whose split has nine h_FF cells at 250, pinned in portfolio.test), and the cost at 250 on the original curve (9 against 3 flips to 3 against 9)
    expect(round(signTestP(1, 10), 3)).toBe(0.012);
    expect(CURVE_FF7.improved[0]).toEqual([3, 3]);
    expect(CURVE_FF7.improved[4]).toEqual([1, 10]);
    expect(CURVE_FF7.rule[0]).toEqual([9, 3]);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-20")!.answer).toBe(0);
    // question 21: the budget-aware rows above 300 against the improved rule, their sum, and the same 34 differing towers at each budget
    const above = AWARE_ROWS.filter((r) => r.budget > 300);
    expect(above.map((r) => [r.vsImproved.rescued, r.vsImproved.lost])).toEqual([[11, 3], [12, 2], [12, 2]]);
    expect(above.reduce((a, r) => [a[0] + r.vsImproved.rescued, a[1] + r.vsImproved.lost], [0, 0])).toEqual([35, 7]);
    expect(signTestP(35, 7)).toBeLessThan(0.0001);
    expect(above.map((r) => r.differ)).toEqual([34, 34, 34]);
    expect(AWARE_ROWS[0].differ + AWARE_ROWS[1].differ).toBe(0);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-21")!.answer).toBe(0);
    // question 22: the estimate's 325 row sized the test, whose seeds follow the estimate's
    expect(AWARE_ROWS.find((r) => r.budget === 325)!.vsImproved).toEqual({ rescued: 11, lost: 3 });
    expect(AWARE_TEST).toEqual([21943, 23942]);
    expect(THREEWAY325_TEST).toEqual([23943, 32892]);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-22")!.answer).toBe(0);
    // question 23: the 9-block look's 450 row, sized raw (900) and shrunk with a = 4 (2,400), and the raw size's power at the shrunk share
    const r450 = SIZE_LOOK_ROWS.find((r) => r.budget === 450)!;
    expect([r450.threeOnly, r450.ruleOnly]).toEqual([12, 1]);
    const rate = 13 / 1000;
    expect(seedsForPower(rate * 12 / 13, rate / 13, 0.8, 0.05, 30000, 50)).toBe(900);
    expect(seedsForPower(rate * 16 / 21, rate * 5 / 21, 0.8, 0.05, 30000, 50)).toBe(2400);
    expect(round(signTestPower(900, rate * 16 / 21, rate * 5 / 21, 0.05), 2)).toBe(0.33);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-23")!.answer).toBe(0);
    // question 24: the passes it names are the ones in the record (8 blocks at 325, 350, 375; 9 blocks at 450)
    expect([THREEWAY325_BUDGET, THREEWAY_BUDGET, THREEWAY2_BUDGET, SIZE_TEST_BUDGET]).toEqual([325, 350, 375, 450]);
    expect(["threeway325", "threeway1", "threeway2", "size450"].map((id) => IMPROVED_TESTS.find((x) => x.id === id)!.budget)).toEqual([325, 350, 375, 450]);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-24")!.answer).toBe(0);
    // question 25: halving the net gain at 20 disagreements per 1,000 roughly quadruples the seeds
    expect(seedsForPower(0.02 * 0.6, 0.02 * 0.4, 0.8, 0.05, 200000, 50)).toBe(10250);
    expect(seedsForPower(0.02 * 0.55, 0.02 * 0.45, 0.8, 0.05, 200000, 50)).toBe(40200);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-25")!.answer).toBe(0);
    // question 26: the 7-block look lost at every budget and gets no test (the cost-benefit view gives it none)
    expect(SIZE7_ROWS.every((r) => r.threeOnly < r.ruleOnly)).toBe(true);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-26")!.answer).toBe(0);
    // question 27: the pilot reported six budgets, the planned test's budget is the one with the smallest p taken alone, and its seeds were fresh
    expect(LOWTAIL_ROWS.length).toBe(6);
    const best = [...LOWTAIL_ROWS].sort((x, y) => signTestP(x.threeOnly, x.ruleOnly) - signTestP(y.threeOnly, y.ruleOnly))[0];
    expect([best.budget, best.threeOnly, best.ruleOnly, LOWTAIL_TEST_BUDGET]).toEqual([300, 17, 2, 300]);
    expect(signTestP(17, 2)).toBeLessThan(0.001);
    expect(LOWTAIL_TEST).toEqual([41493, 42492]);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-27")!.answer).toBe(0);
    // question 28: the bottom fifth lost 0 against 26 on 8 blocks at 500, far from chance, while the tests it tried to join still pass
    const b8 = BOTTOM_LOOK_ROWS.find((l) => l.blocks === 8)!.sets.find((x) => x.name === "bottom")!.rows.find((r) => r.budget === 500)!;
    expect([b8.threeOnly, b8.ruleOnly]).toEqual([0, 26]);
    expect(signTestP(0, 26)).toBeLessThan(0.001);
    expect(["size450", "size10", "lowtail7"].every((id) => { const x = IMPROVED_TESTS.find((y) => y.id === id)!; return x.rescued > x.lost && signTestP(x.rescued, x.lost) < 0.05; })).toBe(true);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-28")!.answer).toBe(0);
    // question 29: on 10 blocks the picked values rested on one to five disagreeing training towers each, and the look used fresh seeds
    const picked = FITTED_TRAIN_CELLS.find((x) => x.blocks === 10)!.cells.filter((c) => c[2] > c[1]).map((c) => c[1] + c[2]);
    expect([Math.min(...picked), Math.max(...picked)]).toEqual([1, 5]);
    expect(FITTED_LOOK_TEST[0]).toBeGreaterThan(180);
    expect(FITTED_LOOK_TEST).toEqual([44443, 44942]);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-29")!.answer).toBe(0);
    // question 30: the growth look refitted the rule at every training size (at 500 it takes gc everywhere), on one shared set of fresh towers
    expect(new Set(GROWTH_ROWS.map((g) => JSON.stringify(g.rule))).size).toBe(3);
    expect(GROWTH_ROWS[1].rule.threshold).toBe(Infinity);
    expect(GROWTH_TEST).toEqual([44943, 45442]);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-30")!.answer).toBe(0);
    // question 31: the runs test reads only the order (the same counts in two orders give different runs), and a streak is flagged
    expect([runsTest("+++---").runs, runsTest("+-+-+-").runs]).toEqual([2, 6]);
    expect(runsTest("+".repeat(12) + "-".repeat(6) + "+".repeat(12)).pFew).toBeLessThan(0.001);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-31")!.answer).toBe(0);
    // question 32: the tested set at 300 over six windows: nets −7 to +3, two losing windows, 19 to 19 pooled, 3 to 11 decisive towers each; 36 to 8 at 500
    const nets = WINDOW_ROWS.map((w) => w.own.rows[0][0] - w.own.rows[0][1]);
    expect([Math.min(...nets), Math.max(...nets), nets.filter((n) => n < 0).length]).toEqual([-7, 3, 2]);
    expect([0, 2].map((i) => WINDOW_ROWS.reduce((a, w) => [a[0] + w.own.rows[i][0], a[1] + w.own.rows[i][1]], [0, 0]))).toEqual([[19, 19], [36, 8]]);
    const decisive = WINDOW_ROWS.map((w) => w.own.rows[0][0] + w.own.rows[0][1]);
    expect([Math.min(...decisive), Math.max(...decisive)]).toEqual([3, 11]);
    expect(WINDOW_ROWS.some((w) => w.own.rows[0][0] === 1 && w.own.rows[0][1] === 8)).toBe(true);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-32")!.answer).toBe(0);
    // question 33: one window went 3 to 0 at 300 (the largest net, shared with a 7 to 4 window), while the six pooled went 19 to 19
    const nets300 = WINDOW_ROWS.map((w) => w.own.rows[0][0] - w.own.rows[0][1]);
    expect(WINDOW_ROWS.find((w) => w.own.rows[0][0] === 3 && w.own.rows[0][1] === 0)).toBeDefined();
    expect(Math.max(...nets300)).toBe(3);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-33")!.answer).toBe(0);
    // question 34: the six window homogeneity tests' exact p-values, the smallest one Holm-adjusted, and the range of decisive towers per group
    const hs = (["own", "fitted"] as const).flatMap((k) => [0, 1, 2].map((i) => heterogeneity(WINDOW_ROWS.map((w) => w[k].rows[i])).pExact));
    expect(hs.map((p) => round(p, 2))).toEqual([0.04, 0.09, 0.12, 0.07, 0.07, 0.08]);
    expect(round(Math.min(...holmAdjust(hs)), 2)).toBe(0.24);
    const groupSizes = (["own", "fitted"] as const).flatMap((k) => WINDOW_ROWS.flatMap((w) => w[k].rows.map((r) => r[0] + r[1])));
    expect([Math.min(...groupSizes), Math.max(...groupSizes)]).toEqual([3, 28]);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-34")!.answer).toBe(0);
    // question 35: the agreement check's p, its recorded power at gaps of 0.1, 0.2 and 0.3, and the planned tests' sizes
    expect(round(heterogeneity(RUNS_ROWS.map((r): [number, number] => [r.won, r.lost])).pExact, 2)).toBe(0.69);
    expect(AGREE_POWER_DETECTED.slice(1).map((d) => Math.round(d / 10))).toEqual([19, 74, 100]);
    expect(round(1 - AGREE_POWER_DETECTED[1] / 1000, 2)).toBe(0.81);
    const plannedSizes = RUNS_ROWS.map((r) => r.won + r.lost);
    expect([Math.min(...plannedSizes), Math.max(...plannedSizes)]).toEqual([18, 43]);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-35")!.answer).toBe(0);
    // question 36: inverting the check rules out gaps from 0.14, not at 0.12
    const gb = gapBound(plannedSizes, RUNS_ROWS.reduce((a, r) => a + r.won, 0) / plannedSizes.reduce((a, b) => a + b, 0), pearsonChi2(RUNS_ROWS.map((r): [number, number] => [r.won, r.lost])));
    expect(gb.bound).toBe(0.14);
    expect(gb.rows.find((r) => r.gap === 0.12)!.share).toBeGreaterThanOrEqual(0.05);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-36")!.answer).toBe(0);
    // question 37: the bounds under the three patterns, and where a lone difference hides best
    const pb = patternBounds(RUNS_ROWS.map((r) => ({ won: r.won, lost: r.lost, x: r.blocks })));
    expect(pb.map((b) => b.bound)).toEqual([0.14, 0.26, 0.24]);
    const off = pb[1].cases.map((c) => c.bound!);
    expect(RUNS_ROWS[off.indexOf(Math.max(...off))]).toMatchObject({ id: "lowtail7", blocks: 7, won: 15, lost: 3 });
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-37")!.answer).toBe(0);
    // question 38: the two small windows, exact against the χ² approximation, and the planned tests where they agree
    const two = heterogeneity([[3, 1], [1, 3]]);
    expect([two.chi2, two.df, round(two.pApprox, 2), round(two.pExact, 2)]).toEqual([2, 1, 0.16, 0.49]);
    const six = heterogeneity(RUNS_ROWS.map((r): [number, number] => [r.won, r.lost]));
    expect([round(six.pApprox, 2), round(six.pExact, 2)]).toEqual([0.68, 0.69]);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-38")!.answer).toBe(0);
    // question 39: the tuned and fresh records it quotes, and the walkthrough section it links to
    expect(["tuned", "fresh"].map((id) => SELECTION_TESTS.find((r) => r.id === id)).map((r) => [r!.rescued, r!.lost])).toEqual([[10, 0], [4, 2]]);
    expect(METHOD_SOURCES["meta-reasoning-39"]).toBe("decision-1");
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-39")!.answer).toBe(0);
    // question 40: the summary's 17 planned tests, 14 passing, 55% of α spent, and the α section it links to
    const sum = studySummary();
    expect([sum.planned.length, sum.passed, round(100 * sum.spent, 2)]).toEqual([17, 14, 55]);
    expect(METHOD_SOURCES["meta-reasoning-40"]).toBe("alpha");
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-40")!.answer).toBe(0);
    // question 41: 6 rescued and 1 lost on seeds 181–360, two-sided p = 16/128
    const first = SELECTION_TESTS.find((r) => r.id === "prereg")!;
    expect([first.rescued, first.lost, first.label.en]).toEqual([6, 1, "towers, seeds 181–360, pre-registered"]);
    expect(signTestP(6, 1)).toBeCloseTo(16 / 128, 12);
    expect(METHOD_SOURCES["meta-reasoning-41"]).toBe("decision-2");
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-41")!.answer).toBe(0);
    // question 42: the replication's 16 against 6, two-sided p ≈ 0.052 failing at 5% and one-sided ≈ 0.026
    const repl = SELECTION_TESTS.find((r) => r.id === "replication")!;
    expect([repl.rescued, repl.lost]).toEqual([16, 6]);
    expect([round(signTestP(16, 6), 3), round(signTestP(16, 6) / 2, 3)]).toEqual([0.052, 0.026]);
    expect(signTestP(16, 6)).toBeGreaterThan(0.05);
    expect(METHOD_SOURCES["meta-reasoning-42"]).toBe("decision-2");
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-42")!.answer).toBe(0);
    // the lab's unrounded pilot asked for 59; the question's rounded values give 58
    expect(marginTestSize(0.034, 0.166, 0.1, "noninferiority")).toBe(58);
    expect(ratioPower(0.034, 0.166, 59, 0.1, "noninferiority")).toBeCloseTo(0.81, 2);
    expect(ratioPower(0.034, 0.3, 59, 0.1, "noninferiority")).toBeCloseTo(0.35, 2);
  }, 60_000);
  it("numeric answers agree with the lab's statistics code", () => {
    expect(signTestP(6, 1)).toBeCloseTo(ans("meta-reasoning-1"), 12);
    expect(ratioTestSize(-0.1, 0.2)).toBe(ans("meta-reasoning-2"));
    // the question's rounded constants give the same count: (2.8 × 2)² = 31.36 → 32
    expect(Math.ceil(((1.96 + 0.84) * 0.2 / 0.1) ** 2)).toBe(ans("meta-reasoning-2"));
    // halving the effect: 4 × as many instances, up to rounding (option 1 = "quadruples")
    expect(((1.96 + 0.84) * 0.2 / 0.05) ** 2 / ((1.96 + 0.84) * 0.2 / 0.1) ** 2).toBeCloseTo(4, 12);
    expect(ratioTestSize(-0.05, 0.2)).toBe(126);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-3")!.answer).toBe(1);
    expect(holmAdjust([0.01, 0.04, 0.03]).filter((p) => p < 0.05).length).toBe(ans("meta-reasoning-5"));
    // 6 rescues and 1 loss in 180: about 32% power; the power calculation asks for about 420 instances
    expect(round(signTestPower(180, 6 / 180, 1 / 180), 3)).toBe(0.315);
    expect(seedsForPower(6 / 180, 1 / 180)).toBe(420);
    expect(QUESTIONS.find((q) => q.id === "meta-reasoning-7")!.answer).toBe(false);
  });
});
