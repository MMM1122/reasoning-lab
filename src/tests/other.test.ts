import { describe, expect, it } from "vitest";
import { phaseTransition, hardestRatio } from "@/lib/algorithms/satPhase";
import { approxGrid, approxMdp, approxQLearning, approxTable, features, qHat, semiGradientUpdate, zeroWeights, FEATURE_KEYS } from "@/lib/algorithms/approxQ";
import { emptyQ, qUpdate, sampleTransition } from "@/lib/algorithms/rl";
import { ACTIONS as GRID_ACTIONS } from "@/lib/algorithms/mdp";
import { mulberry32 as approxRng } from "@/lib/random/rng";
import { balancedValue, COOP_GAMES, coopTable, coreEmpty, coreObjection, makeGame, orderRows, permutations, shapley, shapleyFormula } from "@/lib/algorithms/shapley";
import { bestNashLeader, breakpoints, commitmentCurve, followerBest, optimalCommitment, respond, STACKELBERG_GAMES, stackelbergTable } from "@/lib/algorithms/stackelberg";
import { brokenIn, compareTable, explain, explainBrute } from "@/lib/algorithms/abduction";
import { bestMisreports, blockingPairs, deferredAcceptance, flip, formatMatching, MATCH_BATCH_RECORDED, MATCH_PRESETS, matchingBatch, parseMatching, proposerRank, randomInstance, receiverRank, stableMatchings, type MatchInstance } from "@/lib/algorithms/matching";
import { walkCell, walksat, walkTable, WALK_N } from "@/lib/algorithms/walksat";
import { bestBid, bestBidTable, expectedProfit, rivalCdf, simulateAuctions, winProbability } from "@/lib/algorithms/auctions";
import { legalMoves, minimaxValue, MCTS_BUDGETS, MCTS_POSITIONS, optimalMoves, optimalRateTable, uct, ucb1 } from "@/lib/algorithms/mcts";
import { MCTS_RECORDED } from "@/labs/multi-agent/MctsLab";
import { dlChoose, dlTable, dlValue, openLines, depthPolicy, perfectPolicy, playGameTrace, reachablePositions, WIN } from "@/lib/algorithms/depthLimited";
import { DL_POSITION_COUNT, DL_RECORDED } from "@/labs/multi-agent/DepthLimitedLab";
import { alphaBetaTtt, minimaxNodes, MOVE_ORDERS, orderedMoves, orderTable, positionsAfter, rootRun } from "@/lib/algorithms/moveOrder";
import { ORDER_RECORDED } from "@/labs/multi-agent/MoveOrderLab";
import { alphaValue, beliefTreeValue, beliefUpdate as tigerUpdate, bestAt, candidateCounts, observationProbability, policyRegions, qValues, tigerAlphas } from "@/lib/algorithms/pomdp";
import { bestArmCurves, preferenceUpdate as gradUpdate, runGradientBandit, softmax } from "@/lib/algorithms/gradientBandit";
import { GRADIENT_RECORDED } from "@/labs/reinforcement/GradientBandit";
import { backward as hmmBackward, jointProbability as hmmJoint, smooth as hmmSmooth, viterbi } from "@/lib/algorithms/hmmSmooth";
import { filter as hmmFilter, machineHMM as machine } from "@/lib/algorithms/hmm";
import { beliefResult as vacResult, initialBelief as vacStart, isGoalBelief, result as vacStep, sensorlessBfs, unpack as vacUnpack, VAC_ACTIONS, worstObservableLength } from "@/lib/algorithms/sensorless";
import { FAMILY_KBS, forwardChainVars, lineTable, parseProgram, parseTerm as folTerm, showSubst, showTerm as folShow, substitute as folSub, unify, UNIFY_PRESETS } from "@/lib/algorithms/fol";
import { LINE_RECORDED } from "@/labs/logic/FolLab";
import { isEstimates, isRatio, offEpisode, offEpisodes, offTable, sampleSd, secondMoment, walkValues } from "@/lib/algorithms/offPolicy";
import { OFF_RECORDED } from "@/labs/reinforcement/OffPolicyLab";
import { batchMc, batchMcSweeps, batchTable, batchTdSweeps, certaintyEquivalence, EPISODE_PRESETS, parseEpisodes, visitReturns, walkEpisodes } from "@/lib/algorithms/batchTd";
import { BATCH_TD_RECORDED } from "@/labs/reinforcement/BatchTdLab";
import { errorCurve, mcEpisode as mcStep, predictionRun, predictionTable, rms, tdEpisode as tdStep, trueValues, walkEpisode } from "@/lib/algorithms/tdPrediction";
import { mulberry32 as tdRng } from "@/lib/random/rng";
import { configurations, coughNet, COUGH_DEFAULT, fitNoisyOr, interactionTable, noisyOr, noisyOrCpt } from "@/lib/algorithms/noisyOr";
import { enumerationAsk as bnAsk, fullJoint } from "@/lib/algorithms/bayes";
import { bordaScores as vBorda, condorcetLoser, condorcetWinner as vCondorcet, instantRunoff, majorityCycle, pairwise as vPairwise, parseProfile, pluralityWinner as vPlurality, bordaWinner as vBordaWinner, runoffWinner, randomProfile, randomTable, VOTE_PRESETS, voters as vVoters } from "@/lib/algorithms/voting";
import { bnbTable, branchAndBound, consistent as softConsistent, examSchedule, randomSoftCsp, totalCost } from "@/lib/algorithms/softCsp";
import { BNB_RECORDED } from "@/labs/constraints/SoftCspLab";
import { best as mautBest, bestMargin, dominates, normalise as mautNorm, PROJECTS, randomWeights, utility as mautU, winTable } from "@/lib/algorithms/maut";
import { bottomUpConflicts as buConflicts, COMPONENTS, conflictsBrute, DIAGNOSIS_CASES, diagnoses as diagnosesOf, diagnosisTable, toComponents, type LightObs, type Observation } from "@/lib/algorithms/diagnosis";
import { bestCe, CE_GAMES, ceTable, ceVertices, CHICKEN, drawRecommendations, expectedPayoffs, incentiveChecks as ceChecks, isCorrelatedEq, normalize as normalizeDist, productDist } from "@/lib/algorithms/correlated";
import { mixedNash as mixedNashOf } from "@/lib/algorithms/games";
import { crossover as gaCross, fitness as gaFit, GA_DEFAULT, GA_RECORDED, gaTable, restartHillClimb, roulette, runGa } from "@/lib/algorithms/genetic";
import { atomsOf as nafAtoms, NAF_PRESETS, nafChangeTable, nafConsequences as nafRun, parseNaf as nafParse, satisfies as nafSatisfies, stratify } from "@/lib/algorithms/naf";
import { greedy as shapeGreedy, potential as shapePotential, runShaping, SHAPE_GAMMA, SHAPE_RECORDED, shapeGrid as shapeGridOf, shapingReward as shapeF, shapingTable, step as shapeStep, type Cell as ShapeCell } from "@/lib/algorithms/shaping";
import { adjustmentTerms, causalNet, confoundTable, effects as causal, expectedCounts, mutilated, SIMPSON, withConfounding } from "@/lib/algorithms/intervention";
import { enumerationAsk as enumAsk } from "@/lib/algorithms/bayes";
import { hurwiczCurve, hurwiczSegments, IGNORANCE_PROBLEMS, IGNORANCE_RULES, ignoranceTable, regretTable, ruleChoice, ruleScores, type IgnoranceProblem } from "@/lib/algorithms/ignorance";
import { best as bestOf, inputRange, sensitivityRows, sensProblem, sweep as sensSweep, threshold as sensTh, values as evs, withInput } from "@/lib/algorithms/oneWay";
import { jumpTable, randomBinaryCsp, solveOrdered, thrashExample } from "@/lib/algorithms/backjump";
import { JUMP_RECORDED } from "@/labs/constraints/BackjumpLab";
import { boardImages, canonicalBoard, coloursUsed, countColourings, countQueens, distinctQueens, fallingFactorial, SYM_MAPS, symTable } from "@/lib/algorithms/symmetry";
import { SYM_RECORDED } from "@/labs/constraints/SymmetryLab";
import { cdf, certaintyEquivalent, compare, crossingR, expectedUtility as lotEU, integratedCdf, makeLottery, mean, parseLottery, sdTable, type Lottery } from "@/lib/algorithms/stochDominance";
import { SD_RECORDED } from "@/labs/decision/DominanceLab";
import { actNow, expectedTests, myopicPolicy, oneTestValue, optimalPolicy, testOutcome, voiTable } from "@/lib/algorithms/voiSequence";
import { VOI_RECORDED } from "@/labs/decision/VoiSequenceLab";
import { allPolicies, backward, controlEU, controlTable, costSweep, outcomes, perfectInfoEU, policyEU, rankPolicies, TEST_TREAT, testWorth } from "@/lib/algorithms/decisionNetwork";
import { WALK_RECORDED } from "@/labs/logic/WalkSat";
import { PREDICT_RATIOS } from "@/labs/logic/PhaseTransition";
import { dpll, random3Sat, satisfies } from "@/lib/algorithms/sat";
import { bestAction, DECISION_PRESETS, expectedUtility, expectedValue, evpi, sampleInformation, evsiCurve, evsiThreshold, outcomeLevels, linearShare, elicitedUtility, allaisChoices } from "@/lib/algorithms/decision";
import { alphaBeta, buildTree, colBestResponses, dominantStrategy, GAMES, GAMES_3X3, minimax, mixedNash, paretoEfficient, pureNash, repeatedPD, rowBestResponses, iteratedElimination, fictitiousPlay, distanceToEquilibrium, regretMatching, regretMatchingStrategy, averageRegret, gapToEquilibria, pdExpected, pdPayoffMatrix, replicator, replicatorStep, invasionThreshold, PD_STRATEGIES, expectimax, expectimaxReport, playValue, EXPECTIMAX_TREES, type NormalFormGame } from "@/lib/algorithms/games";
import { driftCurve, filter, machineHMM, MACHINE_SEQUENCE, stationary, particleFilter, particleError, PARTICLE_COUNTS } from "@/lib/algorithms/hmm";
import { PARTICLE_ERROR_RECORDED, PF_SEEDS } from "@/labs/bayesian/ParticleFilter";
import { australiaWithoutSA, CUTSET_FEWER_RECORDED, cutsetComparison, orderingChain, solveTree } from "@/lib/algorithms/cspTree";
import { australia, countSolutions, isSolution, nQueens } from "@/lib/algorithms/csp";
import { attackingPairs, conflictsAt, localSearch, solvedByBudget, temperatureAt, LOCAL_METHODS } from "@/lib/algorithms/localSearch";
import { LOCAL_SOLVED_RECORDED } from "@/labs/constraints/LocalSearchCompare";
import { presetGrid, weightedSweep } from "@/lib/algorithms/weightedAstar";
import { beamSearch, beamTable, rankCandidates, BEAM_WIDTHS } from "@/lib/algorithms/beam";
import { gridToGraph, runSearch } from "@/lib/algorithms/search";
import { GRID_PRESETS } from "@/data/presets/search";
import { mulberry32 } from "@/lib/random/rng";
import { entails, equivalent, forwardChain, parse, parseHornKB, satisfiable, valid, truthTable, topDownProve, chainingComparison, HORN_EXAMPLES, resolve, resolutionRefutation, resolutionComparison, RESOLUTION_EXAMPLES, showClause } from "@/lib/algorithms/logic";
import { keyAndDoor, packageDelivery, plan, relaxedPlanningGraph, robotNavigation, simulatePlan, sussmanAnomaly, satisfiesGoal } from "@/lib/algorithms/planning";
import { argmax, CORRIDOR, entropyBits, localizeAccuracy, localizeRun, LOCALIZE_STEPS, mostLikely, moveUpdate, P_EXACT, P_OVER, P_UNDER, SENSOR_LEVELS, senseUpdate, uniformBelief } from "@/lib/algorithms/localize";
import { generateMetaEnv, runBatch, runMetaAgent, runSweep, runSweep2, withParam, SWEEP_VALUES } from "@/lib/algorithms/metareasoning";
import { defaultAgentEnv, runAgent, randomAgentEnv, agentBatch, slipSweep, AGENT_TYPES, BATCH_RECORDED, BATCH_SEEDS, BATCH_SETTINGS } from "@/lib/algorithms/agents";

describe("local search on n-queens", () => {
  it("costs, solutions checked against the CSP, hill climbing never worsens, annealing's acceptance rule, and the recorded solved counts", () => {
    expect(attackingPairs([0, 1, 2, 3])).toBe(6);
    expect(attackingPairs([1, 3, 0, 2])).toBe(0);
    expect(conflictsAt([1, 3, 0, 2], 0, 0)).toBe(1);
    const q8 = nQueens(8);
    for (let seed = 1; seed <= 30; seed++)
      for (const m of LOCAL_METHODS) {
        const r = localSearch(m, 8, seed, 1000);
        // the running cost is the true cost after every step, and a solved board satisfies the CSP
        expect(r.steps.at(-1)?.cost ?? attackingPairs(r.start)).toBe(attackingPairs(r.rows));
        if (r.solvedAt !== null) expect(isSolution(q8, Object.fromEntries(r.rows.map((row, c) => [`Q${c + 1}`, String(row + 1)])))).toBe(true);
        if (m === "hill") r.steps.forEach((st) => expect(st.delta).toBeLessThan(0));
        if (m === "anneal")
          r.steps.forEach((st) => {
            expect(st.temperature).toBeCloseTo(temperatureAt(st.step), 12);
            expect(st.pAccept).toBeCloseTo(st.delta <= 0 ? 1 : Math.exp(-st.delta / st.temperature!), 12);
            if (st.delta <= 0) expect(st.accepted).toBe(true);
          });
      }
    // all three methods start from the same board for a seed
    expect(localSearch("hill", 8, 5, 10).start).toEqual(localSearch("anneal", 8, 5, 10).start);
    for (const n of [8, 16]) {
      const shares = solvedByBudget(n);
      LOCAL_METHODS.forEach((m) => expect(shares[m].map((x) => Math.round(x * 30))).toEqual(LOCAL_SOLVED_RECORDED[n][m]));
    }
  }, 60000);
});

describe("beam search", () => {
  it("valid paths, at most k nodes per depth, never cheaper than A*, and the recorded non-monotone costs", () => {
    const rows = beamTable();
    expect(rows.map((r) => `${r.preset}:${r.astar.cost}:${r.beams.map((b) => b.cost ?? "x").join(",")}`)).toEqual(["maze:25:x,37,27,25,25", "mud:23:23,23,23,23,49", "pocket:23:33,47,23,23,23", "open:17:17,17,17,17,17"]);
    for (const r of rows) {
      const grid = presetGrid(r.preset);
      const graph = gridToGraph(grid);
      for (const k of BEAM_WIDTHS) {
        const b = beamSearch(grid, k);
        b.layers.forEach((l) => expect(l.kept.length).toBeLessThanOrEqual(k));
        if (!b.found) continue;
        // the path is connected, starts at S, ends at G, its cost is the sum of edge costs, and it is never cheaper than A*'s
        expect(b.path[0]).toBe(`${grid.start[0]},${grid.start[1]}`);
        expect(b.path.at(-1)).toBe(`${grid.goal[0]},${grid.goal[1]}`);
        let cost = 0;
        for (let i = 1; i < b.path.length; i++) {
          const e = graph.edges.find((x) => (x.from === b.path[i - 1] && x.to === b.path[i]) || (!graph.directed && x.to === b.path[i - 1] && x.from === b.path[i]));
          expect(e).toBeDefined();
          cost += e!.cost;
        }
        expect(cost).toBe(b.cost);
        expect(b.cost!).toBeGreaterThanOrEqual(r.astar.cost!);
      }
    }
    // the mud swamp at width 16: fewer steps than the cheapest path, through the mud
    const wide = beamSearch(presetGrid("mud"), 16),
      narrow = beamSearch(presetGrid("mud"), 8);
    expect(wide.path.length).toBeLessThan(narrow.path.length);
    expect(wide.cost).toBeGreaterThan(narrow.cost!);
    expect(rankCandidates([{ id: "A", g: 1, h: 5, parent: "S" }, { id: "B", g: 2, h: 3, parent: "S" }, { id: "C", g: 1, h: 4, parent: "S" }]).map((n) => n.id)).toEqual(["B", "C", "A"]);
  }, 60000);
});

describe("decision theory", () => {
  it("standard gambles: straight-line answers reproduce the risk-neutral choice; square-root answers are risk-averse and pick Bonds", () => {
    const p = DECISION_PRESETS.investment;
    const lv = outcomeLevels(p);
    expect(lv).toEqual([-80, 10, 25, 30, 40, 120]);
    const lin = lv.slice(1, -1).map((x) => linearShare(x, -80, 120));
    const n = elicitedUtility(p, lin);
    expect(n.shape).toBe("neutral");
    // with U a linear rescaling of money, EU = (EMV + 80) / 200, so the ranking is the risk-neutral one
    p.actions.forEach((_, a) => expect(n.eu[a]).toBeCloseTo((expectedValue(p, a) + 80) / 200, 12));
    expect(n.best).toBe(bestAction(p, "neutral").index);
    const sq = elicitedUtility(p, [0.67, 0.725, 0.74, 0.775]);
    expect(sq.shape).toBe("averse");
    expect(sq.eu.map((x) => x.toFixed(3))).toEqual(["0.670", "0.729", "0.670"]);
    expect(p.actions[sq.best]).toBe("Bonds");
    const conv = elicitedUtility(p, [0.2, 0.3, 0.3, 0.4]);
    expect([conv.shape, conv.nonMonotone]).toEqual(["seeking", false]);
    expect(elicitedUtility(p, [0.5, 0.4, 0.55, 0.6])).toMatchObject({ shape: "mixed", nonMonotone: true });
  });
  it("the Allais choices: both differences are 0.11u − 0.10, so 1A never goes with 2B", () => {
    for (let u = 0; u <= 1.0001; u += 0.01) {
      const c = allaisChoices(u);
      expect(c.diff1).toBeCloseTo(0.11 * u - 0.1, 12);
      expect(c.diff2).toBeCloseTo(c.diff1, 12);
      expect([c.first, c.second]).not.toEqual(["1A", "2B"]);
      expect([c.first, c.second]).not.toEqual(["1B", "2A"]);
    }
    expect(allaisChoices(0.95)).toMatchObject({ first: "1A", second: "2A" });
    expect(allaisChoices(0.5)).toMatchObject({ first: "1B", second: "2B" });
    expect(allaisChoices(10 / 11)).toMatchObject({ first: "tie", second: "tie" });
  });
  it("expected utility is computed correctly", () => {
    const p = DECISION_PRESETS.investment;
    expect(expectedValue(p, 0)).toBeCloseTo(0.3 * 120 + 0.5 * 30 + 0.2 * -80);
    expect(expectedUtility(p, 1, "neutral")).toBeCloseTo(0.3 * 40 + 0.5 * 25 + 0.2 * 10);
    expect(bestAction(p, "neutral").index).toBe(0);
  });
  it("risk aversion can change the optimal action", () => {
    const p = DECISION_PRESETS.investment;
    expect(bestAction(p, "averse", 30).index).not.toBe(0);
  });
  it("EVPI is non-negative and matches hand calculation", () => {
    const p = DECISION_PRESETS.information; // launch: 0.5*60 + 0.5*-40 = 10 ; perfect info: 0.5*60 + 0.5*0 = 30
    const r = evpi(p);
    expect(r.withoutInfo).toBeCloseTo(10);
    expect(r.withInfo).toBeCloseTo(30);
    expect(r.evpi).toBeCloseTo(20);
  });
  it("EVSI: the survey's hand values, zero until the test can change the action, never above EVPI, EVPI for a perfect test", () => {
    const p = DECISION_PRESETS.information;
    const s = sampleInformation(p, 0.8, 0.8);
    expect(s.branches.map((b) => [b.p, b.posterior, b.best, b.value].map((x) => +x.toFixed(6)))).toEqual([
      [0.5, 0.8, 0, 40],
      [0.5, 0.2, 1, 0],
    ]);
    expect(s.evsi).toBeCloseTo(10, 12);
    // symmetric accuracy a: EVSI = 50a − 30 above a = 0.6, and 0 below
    expect(evsiThreshold(p)).toBeCloseTo(0.6, 9);
    for (const r of evsiCurve(p)) {
      expect(r.evsi).toBeCloseTo(Math.max(0, 50 * r.accuracy - 30), 9);
      expect(r.evsi).toBeLessThanOrEqual(r.evpi + 1e-12);
      expect(r.evsi).toBeGreaterThanOrEqual(0);
    }
    expect(sampleInformation(p, 1, 1).evsi).toBeCloseTo(evpi(p).evpi, 12);
    expect(sampleInformation(p, 0.5, 0.5).evsi).toBe(0);
    // the medical preset: a 90%-sensitive, 80%-specific test
    const med = sampleInformation(DECISION_PRESETS.medical, 0.9, 0.8);
    expect([med.withTest, med.withoutInfo, med.evsi, med.evpi].map((x) => +x.toFixed(4))).toEqual([4.4, -1, 5.4, 9]);
    expect(evsiThreshold(DECISION_PRESETS.medical)!.toFixed(3)).toBe("0.667");
    // a test that cannot change the decision is worth nothing
    expect(evsiThreshold({ actions: ["A", "B"], states: ["s", "t"], probs: [0.5, 0.5], outcomes: [[10, 10], [0, 0]] })).toBeNull();
    expect(() => sampleInformation(DECISION_PRESETS.investment, 0.9, 0.9)).toThrow();
  });
});

describe("weighted A*", () => {
  it("sweeps the four grid presets: plain A* optimal, costs within w times the optimum, greedy unbounded", () => {
    const got = Object.fromEntries(GRID_PRESETS.map((p) => [p.id, weightedSweep(p.id).map((r) => `${r.w ?? "g"}:${r.expanded}/${r.cost}`).join(" ")]));
    expect(got).toEqual({
      maze: "1:102/25 1.25:75/25 1.5:81/25 2:69/29 3:69/29 5:69/29 g:63/33",
      mud: "1:93/23 1.25:47/23 1.5:48/23 2:44/23 3:51/23 5:17/49 g:17/49",
      pocket: "1:115/23 1.25:67/23 1.5:63/23 2:59/23 3:52/23 5:48/23 g:46/23",
      open: "1:17/17 1.25:17/17 1.5:17/17 2:17/17 3:17/17 5:17/17 g:17/17",
    });
    // w = 1 is A* with an admissible heuristic: its cost is UCS's
    for (const p of GRID_PRESETS) {
      const grid = presetGrid(p.id);
      const frames = runSearch({ graph: gridToGraph(grid), start: `${grid.start[0]},${grid.start[1]}`, goal: `${grid.goal[0]},${grid.goal[1]}`, algorithm: "ucs", heuristic: {}, mode: "graph" });
      expect(weightedSweep(p.id, [1])[0].cost).toBe(frames.at(-1)!.state.solutionCost);
    }
  });
});

describe("agents: batch comparison on seeded random grids", () => {
  it("random grids keep start and goal apart with the goal reachable, and the batch matches the recorded counts", () => {
    for (const s of BATCH_SEEDS) {
      const env = randomAgentEnv(s);
      expect(Math.abs(env.agent[0] - env.goal[0]) + Math.abs(env.agent[1] - env.goal[1])).toBeGreaterThanOrEqual(8);
      expect(env.terrain[env.agent[0]][env.agent[1]]).toBe("free");
      expect(JSON.stringify(randomAgentEnv(s))).toBe(JSON.stringify(env));
    }
    const rows = BATCH_SETTINGS.map((st) => ({ id: st.id, cells: agentBatch(st, BATCH_SEEDS) }));
    for (const r of rows) expect(r.cells.map((c) => c.successes)).toEqual(BATCH_RECORDED[r.id]);
    expect(rows.map((r) => r.cells.map((c) => c.meanReward.toFixed(1)).join(","))).toEqual(["-44.6,-37.8,-16.3,-10.7", "-77.2,-66.2,-40.7,-24.9", "-61.8,-55.1,-20.2,-15.8", "-89.9,-76.5,-50.4,-41.4"]);
    // an episode that does not reach the goal always ends at the step budget
    const env = { ...randomAgentEnv(1), fullyObservable: false };
    const f = runAgent("reflex", env);
    const last = f.at(-1)!;
    if (!(last.pos[0] === last.goal[0] && last.pos[1] === last.goal[1])) expect(last.t).toBe(env.maxSteps);
  }, 120000);
  it("the slip sweep: every agent loses reward, utility ahead on reward, goal-based ahead on goals reached at 0.4", () => {
    const pts = slipSweep();
    expect(pts.map((p) => AGENT_TYPES.map((a) => p.successes[a]).join(","))).toEqual(["8,24,30,30", "8,23,30,30", "11,23,30,30", "9,16,30,30", "9,19,27,26"]);
    expect(AGENT_TYPES.map((a) => pts.at(-1)!.successes[a])).toEqual(BATCH_RECORDED["slip-0.4"]);
    for (const p of pts) expect(p.reward.utility).toBeGreaterThan(p.reward.goal);
    for (const a of ["goal", "utility"] as const) for (let i = 1; i < pts.length; i++) expect(pts[i].reward[a]).toBeLessThan(pts[i - 1].reward[a]);
    const at04 = agentBatch({ fullyObservable: false, slip: 0.4 }, BATCH_SEEDS);
    expect([at04[2].meanSteps.toFixed(1), at04[3].meanSteps.toFixed(1), at04[3].meanReward.toFixed(1), at04[2].meanReward.toFixed(1)]).toEqual(["38.6", "42.5", "-64.2", "-77.8"]);
  }, 120000);
});

describe("tree-structured CSPs and cutset conditioning", () => {
  it("solves the tree examples with two passes and no backtracking, finds a cycle in the full map, and agrees with the solution count on random trees", () => {
    const chain = solveTree(orderingChain(4), "X1");
    expect(chain.steps.map((s) => (s.kind === "revise" ? `${s.parent}<${s.child}:${s.removed.join(",")}` : s.kind === "assign" ? `${s.variable}=${s.value}` : s.kind))).toEqual(["X3<X4:4", "X2<X3:3,4", "X1<X2:2,3,4", "X1=1", "X2=2", "X3=3", "X4=4"]);
    expect([chain.checks, chain.backtracks]).toEqual([41, 0]);
    const noSA = solveTree(australiaWithoutSA(), "WA");
    expect(noSA.order).toEqual(["WA", "NT", "Q", "NSW", "V", "T"]);
    expect(isSolution(australiaWithoutSA(), noSA.solution!)).toBe(true);
    expect(noSA.checks).toBe(22);
    const full = solveTree(australia(), "WA");
    expect(full).toMatchObject({ tree: false, cycle: ["NT", "WA", "SA"] });
    // random trees with random "forbid" constraints: a solution exactly when the brute-force count is positive, and every solution valid
    const rng = mulberry32(5);
    for (let k = 0; k < 60; k++) {
      const n = 3 + Math.floor(rng() * 4);
      const vars = Array.from({ length: n }, (_, i) => `V${i}`);
      const dom = ["a", "b", "c"];
      const constraints = vars.slice(1).flatMap((v, i) => {
        const p = vars[Math.floor(rng() * (i + 1))];
        return dom.flatMap((x) => dom.filter(() => rng() < 0.45).map((y) => ({ id: `${p}${v}${x}${y}`, scope: [p, v] as [string, string], relation: { kind: "forbid" as const, a: x, b: y }, label: "", active: true })));
      });
      const csp = { variables: vars, domains: Object.fromEntries(vars.map((v) => [v, dom])), constraints };
      const r = solveTree(csp, "V0");
      expect(r.tree).toBe(true);
      expect(r.solution !== null).toBe(countSolutions(csp).count > 0);
      if (r.solution) expect(isSolution(csp, r.solution)).toBe(true);
    }
  });
  it("cutset conditioning on SA against plain backtracking over all 5,040 orders, matching the recorded counts", () => {
    const rows = cutsetComparison();
    expect(rows.map((r) => [r.colors, r.solvable, r.backtracking.checks, r.backtracking.backtracks, r.cutset.checks, r.cutset.tries.length])).toEqual([
      [3, true, 15, 0, 33, 1],
      [2, false, 10, 4, 22, 2],
    ]);
    expect(isSolution(australia(), rows[0].cutset.solution!)).toBe(true);
    expect(rows.map((r) => [r.orders.backtracking.min, r.orders.backtracking.median, r.orders.backtracking.max, r.orders.backtracks.max, r.orders.cutset.min, r.orders.cutset.max])).toEqual([
      [14, 16, 179, 34, 33, 34],
      [10, 26, 84, 42, 22, 22],
    ]);
    for (const r of rows) expect(r.orders.cutsetFewer).toBe(CUTSET_FEWER_RECORDED[r.colors]);
  }, 60000);
});

describe("hidden Markov model filtering", () => {
  it("particle filtering: counts add up, runs repeat per seed, the error matches the recorded values and falls with N", () => {
    const h = machineHMM();
    const run = particleFilter(h, MACHINE_SEQUENCE, 100, mulberry32(1));
    expect(run).toHaveLength(MACHINE_SEQUENCE.length);
    for (const r of run) {
      expect(r.moved[0] + r.moved[1]).toBe(100);
      expect(r.resampled[0] + r.resampled[1]).toBe(100);
      expect(r.estimate[0] + r.estimate[1]).toBeCloseTo(1, 12);
      // the estimate is the weighted share of the moved particles
      const wF = r.moved[1] * h.emit[1][r.obs!],
        wW = r.moved[0] * h.emit[0][r.obs!];
      expect(r.estimate[1]).toBeCloseTo(wF / (wF + wW), 12);
    }
    expect(particleFilter(h, MACHINE_SEQUENCE, 100, mulberry32(1))).toEqual(run);
    expect(run.map((r) => r.estimate[1].toFixed(3)).slice(0, 3)).toEqual(["0.106", "0.568", "0.857"]);
    const errs = PARTICLE_COUNTS.map((n) => particleError(h, MACHINE_SEQUENCE, n, PF_SEEDS, mulberry32));
    expect(errs.map((e, i) => e.toFixed(i === 0 ? 3 : 4)).map(Number)).toEqual(PARTICLE_COUNTS.map((n) => PARTICLE_ERROR_RECORDED[n]));
    for (let i = 1; i < errs.length; i++) expect(errs[i]).toBeLessThan(errs[i - 1]);
    // ten times the particles: roughly √10 times smaller
    expect(errs[2] / errs[4]).toBeGreaterThan(2.5);
    expect(errs[2] / errs[4]).toBeLessThan(4);
    // with no observations the weights are all equal, so the estimate is just the moved share
    const blind = particleFilter(h, [null, null], 50, mulberry32(3));
    blind.forEach((r) => expect(r.estimate[1]).toBe(r.moved[1] / 50));
  }, 60000);
  it("the machine example: hand values for the first two checks, the default sequence, beliefs that normalise, and prediction alone without a check", () => {
    const h = machineHMM();
    const f = filter(h, MACHINE_SEQUENCE);
    expect(f[0].predicted[1]).toBeCloseTo(0.9 * 0.1 + 0.1 * 0.8, 12);
    expect(f[0].belief[1]).toBeCloseTo((0.17 * 0.4) / (0.17 * 0.4 + 0.83 * 0.9), 12);
    expect(f.map((s) => s.belief[1].toFixed(3))).toEqual(["0.083", "0.530", "0.842", "0.497", "0.265", "0.706", "0.394", "0.211", "0.128", "0.094"]);
    for (const s of f) {
      expect(s.belief[0] + s.belief[1]).toBeCloseTo(1, 12);
      expect(s.norm).toBeCloseTo(s.weighted[0] + s.weighted[1], 12);
    }
    // the product of the normalisers is the probability of the whole sequence, which brute-force enumeration over the 2^11 state paths agrees with
    let total = 0;
    for (let m = 0; m < 1 << 11; m++) {
      const path = [...Array(11)].map((_, k) => (m >> k) & 1);
      let p = h.prior[path[0]];
      for (let k = 1; k <= 10; k++) p *= h.trans[path[k - 1]][path[k]] * h.emit[path[k]][MACHINE_SEQUENCE[k - 1]];
      total += p;
    }
    expect(f.reduce((a, s) => a * s.norm, 1)).toBeCloseTo(total, 15);
    const gap = filter(h, [1, null]);
    expect(gap[1].belief).toEqual(gap[1].predicted);
  });
  it("with no checks the belief drifts to the stationary value 1/3, the gap shrinking by 0.7 an hour", () => {
    const h = machineHMM();
    expect(stationary(h)[1]).toBeCloseTo(1 / 3, 12);
    const d = driftCurve(h, MACHINE_SEQUENCE, 20);
    for (const p of d) expect(p.none - 1 / 3).toBeCloseTo((0.1 - 1 / 3) * 0.7 ** p.t, 12);
    expect(d.findIndex((p) => Math.abs(p.none - 1 / 3) < 0.01)).toBe(9);
    expect(d[10].filtered).toBeCloseTo(0.0941, 4);
    expect(d[11].filtered).toBeUndefined();
    expect(stationary(machineHMM(0.95, 0.5))[1]).toBeCloseTo(0.05 / 0.55, 12);
  });
});

describe("logic: resolution refutation", () => {
  it("resolve drops complementary pairs and tautologies; refutation agrees with model checking and every proof step is a real resolvent", () => {
    expect(resolve([1, 2], [-1, 3])).toEqual([{ lits: [2, 3], on: 1 }]);
    expect(resolve([1], [-1])).toEqual([{ lits: [], on: 1 }]);
    // two complementary pairs: each resolvent would be a tautology
    expect(resolve([1, -2], [-1, 2])).toEqual([]);
    expect(resolve([1, 2], [1, 3])).toEqual([]);
    const rows = resolutionComparison();
    expect(rows.map((r) => `${r.id}:${r.rows}:${r.generated}/${r.proofSteps}:${r.entailed}`)).toEqual(["modusPonens:4:3/2:true", "disjunction:4:3/2:true", "rain:8:6/3:true", "cases:8:8/3:true", "converse:4:0/0:false"]);
    rows.forEach((r) => expect(r.entailed).toBe(r.modelCheck));
    for (const ex of Object.values(RESOLUTION_EXAMPLES)) {
      const r = resolutionRefutation(ex.kb.map(parse), parse(ex.query));
      r.clauses.forEach((c) => {
        if (c.from.kind !== "resolvent") return;
        const [i, j] = c.from.parents;
        expect(i).toBeLessThan(j);
        expect(resolve(r.clauses[i].lits, r.clauses[j].lits).map((x) => x.lits.join(","))).toContain(c.lits.join(","));
      });
      if (r.entailed) expect(r.clauses[r.proof.at(-1)!].lits).toEqual([]);
    }
    const cases = resolutionRefutation(RESOLUTION_EXAMPLES.cases.kb.map(parse), parse(RESOLUTION_EXAMPLES.cases.query));
    expect(cases.proof.map((i) => showClause(cases.clauses[i].lits, cases.vars))).toEqual(["B ∨ C", "C", "□"]);
    // forward chaining cannot use the disjunction at all
    expect(entails(RESOLUTION_EXAMPLES.cases.kb.map(parse), parse("C")).entails).toBe(true);
    // an inconsistent KB entails anything, and resolution finds □ without the query's help
    const bad = resolutionRefutation([parse("P"), parse("~P")], parse("Z"));
    expect([bad.entailed, bad.proof.length]).toEqual([true, 1]);
  });
});

describe("logic: the top-down proof procedure", () => {
  it("agrees with forward chaining on every atom of the example knowledge bases when it uses the loop check", () => {
    for (const ex of Object.values(HORN_EXAMPLES)) {
      const kb = parseHornKB(ex.text);
      const fc = forwardChain(kb.facts, kb.rules);
      const atoms = [...new Set([...kb.facts, ...kb.rules.flatMap((r) => [...r.body, r.head])])];
      for (const a of atoms) {
        const r = topDownProve(kb.facts, kb.rules, [a], { loopCheck: true });
        expect(r.cutoff).toBe(false);
        expect(r.proved).toBe(fc.inferred.has(a));
      }
    }
    // a conjunctive query needs every conjunct
    const kb = parseHornKB(HORN_EXAMPLES.rain.text);
    expect(topDownProve(kb.facts, kb.rules, ["SlipperyRoad", "WetGround"]).proved).toBe(true);
    expect(topDownProve(kb.facts, kb.rules, ["SlipperyRoad", "Night"]).proved).toBe(false);
  });
  it("traces the rain and rooms examples step by step, and runs forever on the cyclic rules without the loop check", () => {
    const rain = parseHornKB(HORN_EXAMPLES.rain.text);
    const ok = topDownProve(rain.facts, rain.rules, ["SlipperyRoad"]);
    expect(ok.steps.map((s) => `${s.kind}:${s.clause ?? ""}:${(s.after ?? []).join(",")}`)).toEqual(["resolve:r2:WetGround", "resolve:r1:Rain", "resolve:fact:", "proved::"]);
    const fail = topDownProve(rain.facts, rain.rules, ["Accident"]);
    expect(fail.steps.map((s) => (s.kind === "resolve" ? s.clause : `${s.kind}:${s.selected}`))).toEqual(["r4", "r2", "r1", "fact", "fail:Night", "r3", "fail:Sprinkler"]);
    expect(fail).toMatchObject({ proved: false, cutoff: false, resolutions: 5 });
    const rows = chainingComparison();
    expect(rows.map((r) => [r.id, r.forwardAtoms, r.entailed, r.withCheck.resolutions, r.withCheck.selected.length, r.withoutCheck.cutoff ? "x" : r.withoutCheck.resolutions])).toEqual([
      ["rain", 3, true, 3, 3, 3],
      ["rainFail", 3, false, 5, 6, 5],
      ["many", 11, true, 4, 4, 4],
      ["rooms", 4, true, 5, 4, "x"],
    ]);
    const rooms = rows[3];
    expect(rooms.withCheck.steps.map((s) => s.kind)).toEqual(["resolve", "resolve", "resolve", "loop", "resolve", "resolve", "proved"]);
    expect(rooms.withoutCheck.resolutions).toBe(200);
    expect(rooms.withoutCheck.steps.at(-1)!.kind).toBe("cutoff");
  });
});

describe("games: dominance and fictitious play", () => {
  it("iterated elimination: the 3 × 3 game down to Up, Left; the Prisoner's Dilemma to Defect, Defect; nothing removed in rock-paper-scissors; survivors include every pure equilibrium", () => {
    const s = iteratedElimination(GAMES_3X3.solvable);
    expect(s.steps.map((x) => `${x.player}:${x.removed}<${x.by}`)).toEqual(["col:1<2", "row:1<0", "row:2<0", "col:2<0"]);
    expect([s.rows, s.cols]).toEqual([[0], [0]]);
    expect(iteratedElimination(GAMES.prisoners)).toMatchObject({ rows: [1], cols: [1] });
    expect(iteratedElimination(GAMES_3X3.rps).steps).toEqual([]);
    for (const g of [...Object.values(GAMES), ...Object.values(GAMES_3X3)]) {
      const e = iteratedElimination(g);
      for (const [i, j] of pureNash(g)) expect(e.rows.includes(i) && e.cols.includes(j)).toBe(true);
    }
  });
  it("fictitious play: close to the equilibrium in zero-sum games, cycling in the 3 × 3 cyclic game, best responses every round", () => {
    const dist = (g: NormalFormGame, n: number) => distanceToEquilibrium(g, fictitiousPlay(g, n).at(-1)!);
    expect(dist(GAMES.pennies, 5000)).toBeLessThan(0.01);
    expect(dist(GAMES_3X3.rps, 5000)).toBeLessThan(0.01);
    expect(dist(GAMES.prisoners, 5000)).toBeLessThan(0.001);
    expect(dist(GAMES_3X3.cyclic, 1000)).toBeGreaterThan(0.1);
    expect(dist(GAMES_3X3.cyclic, 5000)).toBeGreaterThan(0.1);
    expect([1000, 5000].map((n) => dist(GAMES_3X3.cyclic, n).toFixed(3))).toEqual(["0.179", "0.191"]);
    // each move from round 2 on is a best response to the opponent's frequencies before it
    const g = GAMES_3X3.cyclic;
    const fp = fictitiousPlay(g, 200);
    for (let t = 1; t < fp.length; t++) {
      const prev = fp[t - 1];
      const rowVal = (i: number) => prev.colFreq.reduce((s, q, j) => s + q * g.payoffs[i][j][0], 0);
      expect(rowVal(fp[t].row)).toBeCloseTo(Math.max(...[0, 1, 2].map(rowVal)), 12);
    }
    expect(fp[0]).toMatchObject({ row: 0, col: 0 });
  });
  it("regret matching: average regret shrinks in every game, the average strategies reach equilibrium in zero-sum games but not in the cyclic game", () => {
    expect(regretMatchingStrategy([1, -2, 3])).toEqual([0.25, 0, 0.75]);
    expect(regretMatchingStrategy([0, -1])).toEqual([0.5, 0.5]);
    // first rounds of Matching Pennies, by hand: both start on Heads; Row (wants to match) wins, so Tails' regret is −2 and Column's Tails +2
    const p = regretMatching(GAMES.pennies, 2);
    expect(p[0]).toMatchObject({ rowStrategy: [1, 0], colStrategy: [1, 0], rowRegret: [0, -2], colRegret: [0, 2] });
    expect(p[1]).toMatchObject({ rowStrategy: [0.5, 0.5], colStrategy: [0, 1], rowRegret: [-1, -1], colRegret: [0, 2], rowFreq: [0.75, 0.25], colFreq: [0.5, 0.5] });
    const dist = (g: NormalFormGame, n: number) => distanceToEquilibrium(g, regretMatching(g, n).at(-1)!);
    expect(dist(GAMES.pennies, 5000)).toBeLessThan(0.01);
    expect(dist(GAMES_3X3.rps, 5000)).toBeLessThan(0.01);
    expect(dist(GAMES.prisoners, 5000)).toBeLessThan(0.001);
    expect(dist(GAMES_3X3.cyclic, 5000).toFixed(3)).toBe("0.189");
    for (const g of [GAMES.pennies, GAMES_3X3.rps, GAMES_3X3.cyclic]) {
      const rm = regretMatching(g, 5000);
      const avg = [99, 999, 4999].map((i) => Math.max(...averageRegret(rm[i])));
      expect(avg[1]).toBeLessThan(avg[0]);
      expect(avg[2]).toBeLessThan(avg[1]);
      expect(avg[2]).toBeLessThan(0.015);
      expect(gapToEquilibria(mixedNash(g), rm[4999])).toBe(distanceToEquilibrium(g, rm[4999]));
      for (const r of rm.slice(0, 50)) {
        expect(r.rowStrategy.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
        expect(r.colStrategy.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
      }
    }
    expect(Math.max(...averageRegret(regretMatching(GAMES_3X3.cyclic, 5000)[4999]))).toBeLessThan(0.002);
  });
});

describe("replicator dynamics for the repeated Prisoner's Dilemma", () => {
  it("exact expected payoffs match play, shares stay a distribution, and Tit for Tat invades Always Defect only above 1/17", () => {
    // deterministic pairs: the expectation is the score of one match divided by the rounds
    for (const a of ["alwaysC", "alwaysD", "titForTat"] as const)
      for (const b of ["alwaysC", "alwaysD", "titForTat"] as const) {
        const r = repeatedPD(a, b, 10, 1);
        expect(pdExpected(a, b, 10)).toEqual([r.scoreA / 10, r.scoreB / 10]);
      }
    // with Random, the average over many seeded matches is close to the exact expectation
    let sum = 0;
    for (let s = 1; s <= 2000; s++) sum += repeatedPD("titForTat", "random", 10, s).scoreA / 10;
    expect(sum / 2000).toBeCloseTo(pdExpected("titForTat", "random", 10)[0], 1);
    expect(pdExpected("titForTat", "random", 10)[0]).toBeCloseTo((1.5 + 9 * 2.25) / 10, 12);
    const M = pdPayoffMatrix();
    expect(M.map((r) => r.map((x) => +x.toFixed(3)))).toEqual([[3, 0, 3, 1.5], [5, 1, 1.4, 3], [3, 0.9, 3, 2.175], [4, 0.5, 2.425, 2.25]]);
    expect(invasionThreshold()).toBeCloseTo(1 / 17, 12);
    const run = (x0: number[]) => replicator(M, x0, 60);
    for (const x0 of [[0, 0.95, 0.05, 0], [0, 0.9, 0.1, 0], [0.25, 0.25, 0.25, 0.25], [0.1, 0.1, 0.1, 0.7]])
      run(x0).forEach((x) => expect(x.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12));
    const tft = PD_STRATEGIES.indexOf("titForTat");
    expect(run([0, 0.95, 0.05, 0]).at(-1)![tft]).toBeLessThan(0.01);
    expect(run([0, 0.9, 0.1, 0]).at(-1)![tft]).toBeGreaterThan(0.99);
    // just either side of the threshold, the first step already points the right way
    expect(replicatorStep(M, [0, 1 - 0.055, 0.055, 0]).next[tft]).toBeLessThan(0.055);
    expect(replicatorStep(M, [0, 1 - 0.062, 0.062, 0]).next[tft]).toBeGreaterThan(0.062);
    expect(run([0.25, 0.25, 0.25, 0.25]).at(-1)!.map((x) => x.toFixed(3))).toEqual(["0.023", "0.000", "0.977", "0.000"]);
  });
});

describe("games", () => {
  it("Nash equilibria match best-response analysis", () => {
    expect(pureNash(GAMES.prisoners)).toEqual([[1, 1]]);
    expect(pureNash(GAMES.coordination)).toEqual([[0, 0], [1, 1]]);
    expect(pureNash(GAMES.pennies)).toEqual([]);
    expect(pureNash(GAMES.stag)).toEqual([[0, 0], [1, 1]]);
    for (const g of Object.values(GAMES))
      for (const [i, j] of pureNash(g)) {
        expect(rowBestResponses(g, j)).toContain(i);
        expect(colBestResponses(g, i)).toContain(j);
      }
  });
  it("dominance and Pareto efficiency", () => {
    expect(dominantStrategy(GAMES.prisoners, "row")).toBe(1);
    expect(dominantStrategy(GAMES.coordination, "row")).toBeNull();
    expect(paretoEfficient(GAMES.prisoners)).toContainEqual([0, 0]);
    expect(paretoEfficient(GAMES.prisoners)).not.toContainEqual([1, 1]);
  });
  it("alpha-beta returns the minimax value and prunes", () => {
    const t = buildTree([3, 12, 8, 2, 4, 6, 14, 5, 2], 3);
    expect(minimax(t, true).value).toBe(3);
    const ab = alphaBeta(t, true);
    expect(ab.value).toBe(3);
    expect(ab.trace.pruned.length).toBeGreaterThan(0);
  });
  it("tit-for-tat vs always defect", () => {
    const r = repeatedPD("titForTat", "alwaysD", 10, 1);
    expect(r.scoreA).toBe(0 + 9 * 1);
    expect(r.scoreB).toBe(5 + 9 * 1);
  });
});

describe("logic", () => {
  it("parses and evaluates with precedence", () => {
    expect(valid(parse("P | !P"))).toBe(true);
    expect(satisfiable(parse("P & !P"))).toBeNull();
    expect(equivalent(parse("P -> Q"), parse("!P | Q")).equivalent).toBe(true);
    expect(equivalent(parse("P -> Q"), parse("Q -> P")).equivalent).toBe(false); // converse
    expect(equivalent(parse("P -> Q"), parse("!Q -> !P")).equivalent).toBe(true); // contrapositive
    expect(truthTable(parse("A & B")).rows.length).toBe(4);
  });
  it("entailment", () => {
    expect(entails([parse("P -> Q"), parse("P")], parse("Q")).entails).toBe(true);
    expect(entails([parse("P -> Q"), parse("Q")], parse("P")).entails).toBe(false); // affirming the consequent
  });
  it("forward chaining derives conclusions with justifications", () => {
    const kb = parseHornKB("Rain\nRain -> WetGround\nWetGround -> SlipperyRoad\nA & B -> C");
    const fc = forwardChain(kb.facts, kb.rules);
    expect([...fc.inferred].sort()).toEqual(["Rain", "SlipperyRoad", "WetGround"]);
    expect(fc.justification.SlipperyRoad.premises).toEqual(["WetGround"]);
    expect(fc.inferred.has("C")).toBe(false);
  });
});

describe("planning", () => {
  it("BFS plans are valid and shortest", () => {
    for (const p of [sussmanAnomaly(), robotNavigation(), keyAndDoor(), packageDelivery()]) {
      const r = plan(p);
      expect(r.plan).not.toBeNull();
      const states = simulatePlan(p.init, r.plan!);
      expect(satisfiesGoal(new Set(states.at(-1)!), p.goal)).toBe(true);
    }
    expect(plan(sussmanAnomaly()).plan!.length).toBe(3);
    expect(plan(keyAndDoor()).plan!.length).toBe(6);
  });
});

describe("meta-reasoning sandbox", () => {
  const ep = { size: 21, wallDensity: 0.18, reliability: 0.5, globalInfo: 0.7, radius: 2 };
  const ap = { budget: 400, metaFrequency: 15, metaCost: 2, switchCost: 10 };
  it("uses identical environments for all agents and charges overhead", () => {
    const env = generateMetaEnv(5, ep);
    const env2 = generateMetaEnv(5, ep);
    expect(env.goal).toEqual(env2.goal);
    const m = runMetaAgent(env, "meta", ap, 2);
    expect(m.totalCost).toBe(m.expansions + m.metaOverhead + m.switchOverhead);
    const f = runMetaAgent(env, "fixed", ap, 2);
    expect(f.metaOverhead).toBe(0);
    expect(f.totalCost).toBe(f.expansions);
  });
  it("batch runs are reproducible across 30 seeds", () => {
    const seeds = Array.from({ length: 30 }, (_, i) => i + 1);
    const a = runBatch(seeds, ep, ap);
    const b = runBatch(seeds, ep, ap);
    expect(a).toEqual(b);
    expect(a.length).toBe(90);
  });
  it("meta-reasoning can perform worse when overhead is high", () => {
    const seeds = Array.from({ length: 30 }, (_, i) => i + 1);
    const rows = runBatch(seeds, { ...ep, reliability: 1 }, { ...ap, metaFrequency: 2, metaCost: 6, switchCost: 40 });
    const cost = (k: string) => rows.filter((r) => r.agent === k).reduce((s, r) => s + r.totalCost, 0);
    expect(cost("meta")).toBeGreaterThan(cost("fixed"));
  });
});

describe("agents", () => {
  it("goal-based agent reaches the goal in a static deterministic world", () => {
    const f = runAgent("goal", defaultAgentEnv());
    expect(f.at(-1)!.done).toBe(true);
    expect(f.at(-1)!.pos).toEqual(defaultAgentEnv().goal);
  });
  it("runs are deterministic given a seed", () => {
    const cfg = { ...defaultAgentEnv(), slip: 0.2 };
    expect(runAgent("utility", cfg)).toEqual(runAgent("utility", cfg));
  });
});

describe("agents · utility vs goal", () => {
  it("utility-based agent detours around a hazard that the goal-based agent walks through", () => {
    const cfg = { ...defaultAgentEnv(), fullyObservable: true };
    const g = runAgent("goal", cfg).at(-1)!;
    const u = runAgent("utility", cfg).at(-1)!;
    expect(g.pos).toEqual(cfg.goal);
    expect(u.pos).toEqual(cfg.goal);
    expect(u.totalReward).toBeGreaterThan(g.totalReward);
  });
});

describe("mixed-strategy equilibria", () => {
  it("matching pennies has exactly one equilibrium, (1/2, 1/2), with value 0", () => {
    const eqs = mixedNash(GAMES.pennies);
    expect(eqs).toHaveLength(1);
    expect(eqs[0].p[0]).toBeCloseTo(0.5, 9);
    expect(eqs[0].q[0]).toBeCloseTo(0.5, 9);
    expect(eqs[0].rowValue).toBeCloseTo(0, 9);
    expect(pureNash(GAMES.pennies)).toHaveLength(0);
  });
  it("pure equilibria found by support enumeration agree with best-response analysis", () => {
    for (const g of Object.values(GAMES)) {
      const pure = mixedNash(g).filter((e) => e.pure).map((e) => [e.p.indexOf(1), e.q.indexOf(1)]);
      expect(pure.sort()).toEqual(pureNash(g).map(([i, j]) => [i, j]).sort());
    }
  });
  it("each mixed equilibrium makes the opponent indifferent across their support", () => {
    for (const g of Object.values(GAMES))
      for (const e of mixedNash(g).filter((x) => !x.pure)) {
        const rowPays = g.rowActions.map((_, i) => e.q.reduce((s, qj, j) => s + qj * g.payoffs[i][j][0], 0));
        e.p.forEach((pi, i) => pi > 1e-9 && expect(rowPays[i]).toBeCloseTo(e.rowValue, 9));
      }
  });
});

describe("regression planning", () => {
  it("finds valid plans of the same (optimal) length as forward BFS", () => {
    for (const p of [sussmanAnomaly(), keyAndDoor(), robotNavigation(), packageDelivery()]) {
      const f = plan(p, "bfs");
      const r = plan(p, "regression");
      expect(r.plan).not.toBeNull();
      expect(r.plan!.length).toBe(f.plan!.length);
      const states = simulatePlan(p.init, r.plan!);
      expect(p.goal.every((g) => states.at(-1)!.includes(g))).toBe(true);
    }
  });
});

describe("meta-reasoning parameter sweep", () => {
  const ep = { size: 24, wallDensity: 0.16, reliability: 0.5, globalInfo: 0.7, radius: 2 };
  const ap = { budget: 200, metaFrequency: 10, metaCost: 1, switchCost: 5 };
  const seeds = Array.from({ length: 30 }, (_, i) => i + 1);
  it("each sweep point equals a batch run at that configuration", () => {
    const pts = runSweep("metaCost", [0, 4], seeds, ep, ap);
    for (const v of [0, 4]) {
      const c = withParam(ep, ap, "metaCost", v);
      expect(c.ap.metaCost).toBe(v);
      const rows = runBatch(seeds, c.ep, c.ap).filter((r) => r.agent === "meta");
      const p = pts.find((x) => x.value === v && x.agent === "meta")!;
      expect(p.n).toBe(30);
      expect(p.successRate).toBeCloseTo(rows.filter((r) => r.success).length / 30, 12);
      expect(p.meanCost).toBeCloseTo(rows.reduce((a, r) => a + r.totalCost, 0) / 30, 12);
    }
  });
  it("environment parameters do not change the fixed agent's overhead, and meta overhead grows with its price", () => {
    const pts = runSweep("metaCost", [0, 8], seeds, ep, ap);
    const fixed = pts.filter((p) => p.agent === "fixed");
    expect(fixed[0].meanCost).toBeCloseTo(fixed[1].meanCost, 12);
    expect(fixed.every((p) => p.meanOverhead === 0)).toBe(true);
    const meta = pts.filter((p) => p.agent === "meta");
    expect(meta[0].meanOverhead).toBe(0);
    expect(meta[1].meanOverhead).toBeGreaterThan(0);
  });
});

describe("relaxed planning graph and A* with h_max", () => {
  const problems = [sussmanAnomaly(), keyAndDoor(), robotNavigation(), packageDelivery()];
  it("A* with h_max finds plans as short as BFS and never expands more states", () => {
    for (const p of problems) {
      const bfs = plan(p, "bfs");
      const astar = plan(p, "astar-hmax");
      expect(astar.plan!.length).toBe(bfs.plan!.length);
      expect(satisfiesGoal(new Set(simulatePlan(p.init, astar.plan!).at(-1)), p.goal)).toBe(true);
      expect(astar.expanded).toBeLessThanOrEqual(bfs.expanded);
    }
  });
  it("h_max never exceeds the optimal plan length and h_add can", () => {
    for (const p of problems) {
      const g = relaxedPlanningGraph(p, p.init);
      expect(g.goalsReachable).toBe(true);
      expect(g.hMax).toBeLessThanOrEqual(plan(p, "bfs").plan!.length);
      expect(g.hAdd).toBeGreaterThanOrEqual(g.hMax);
    }
  });
  it("the relaxed graph ignores delete lists, so facts only accumulate", () => {
    const p = sussmanAnomaly();
    const g = relaxedPlanningGraph(p, p.init);
    for (const f of p.init) expect(g.factLevel[f]).toBe(0);
    const all = g.levels.flatMap((l) => l.newFacts);
    expect(new Set(all).size).toBe(all.length);
  });
  it("an unreachable goal gives h = infinity and no plan", () => {
    const p = { name: "x", init: ["A"], goal: ["Z"], actions: [{ name: "a", pre: ["A"], add: ["B"], del: [] }] };
    expect(relaxedPlanningGraph(p, p.init).hMax).toBe(Infinity);
    expect(plan(p, "astar-hmax").plan).toBeNull();
  });
});

describe("two-factor meta-reasoning sweep", () => {
  const ep = { size: 24, wallDensity: 0.16, reliability: 0.5, globalInfo: 0.7, radius: 2 };
  const ap = { budget: 200, metaFrequency: 10, metaCost: 1, switchCost: 5 };
  const seeds = Array.from({ length: 30 }, (_, i) => i + 1);
  it("each cell equals a one-factor sweep at the other parameter's value", () => {
    const cells = runSweep2("reliability", [0.3, 0.9], "metaCost", [0, 4], seeds, ep, ap);
    expect(cells.length).toBe(4);
    for (const c of cells) {
      const one = runSweep("metaCost", [c.b], seeds, { ...ep, reliability: c.a }, ap);
      const meta = one.find((p) => p.agent === "meta")!, fixed = one.find((p) => p.agent === "fixed")!;
      expect(c.successGap).toBeCloseTo(meta.successRate - fixed.successRate, 12);
      expect(c.costGap).toBeCloseTo(meta.meanCost - fixed.meanCost, 12);
    }
  });
  it("rejects sweeping the same parameter twice", () => {
    expect(() => runSweep2("metaCost", [0], "metaCost", [1], seeds, ep, ap)).toThrow();
  });
});

describe("meta-reasoning sweeps over the environment generator", () => {
  const ep = { size: 24, wallDensity: 0.16, reliability: 0.5, globalInfo: 0.7, radius: 2 };
  const ap = { budget: 300, metaFrequency: 10, metaCost: 1, switchCost: 10 };
  it("every size and wall-density value generates solvable worlds for 30 seeds", () => {
    for (const size of SWEEP_VALUES.size)
      for (const wallDensity of SWEEP_VALUES.wallDensity)
        for (let seed = 1; seed <= 30; seed++) {
          const env = generateMetaEnv(seed, { ...ep, size, wallDensity });
          expect(env.size).toBe(size);
          expect(env.optimalLength).toBeGreaterThan(0);
        }
  });
  it("a size sweep changes the world but keeps all three agents on the same one", () => {
    const pts = runSweep("size", [12, 28], [1, 2, 3, 4, 5], ep, ap);
    expect(pts).toHaveLength(6);
    expect(generateMetaEnv(3, { ...ep, size: 12 }).walls.length).toBe(12);
    const rows = runBatch([3], { ...ep, size: 12 }, ap);
    expect(new Set(rows.map((r) => r.seed)).size).toBe(1);
    // with a fixed budget, the larger world is no easier for the fixed strategy
    const fixed = (v: number) => pts.find((p) => p.value === v && p.agent === "fixed")!;
    expect(fixed(28).meanCost).toBeGreaterThanOrEqual(fixed(12).meanCost);
  });
  it("withParam routes generator parameters to the environment", () => {
    expect(withParam(ep, ap, "size", 16).ep.size).toBe(16);
    expect(withParam(ep, ap, "wallDensity", 0.3).ep.wallDensity).toBe(0.3);
    expect(withParam(ep, ap, "wallDensity", 0.3).ap).toEqual(ap);
  });
});

describe("expectimax", () => {
  it("averages at chance nodes, can choose a different move from minimax, and each rule is best against the opponent it assumes", () => {
    const tree = (id: keyof typeof EXPECTIMAX_TREES) => buildTree([...EXPECTIMAX_TREES[id].leaves], EXPECTIMAX_TREES[id].branching);
    const g = expectimaxReport(tree("gamble"));
    expect(g.moves.map((m) => m.minimax)).toEqual([3, 1, 2]);
    expect(g.moves.map((m) => m.expectimax)).toEqual([10 / 3, 7, 2]);
    expect([g.minimaxMove, g.expectimaxMove]).toEqual([0, 1]);
    expect(g.score).toEqual({ minimax: { adversary: 3, random: 10 / 3 }, expectimax: { adversary: 1, random: 7 } });
    // against an adversary, the minimax player scores exactly the minimax value; against a random opponent, the expectimax player scores the expectimax value
    for (const id of Object.keys(EXPECTIMAX_TREES) as (keyof typeof EXPECTIMAX_TREES)[]) {
      const tr = tree(id);
      const r = expectimaxReport(tr);
      expect(r.score.minimax.adversary).toBe(minimax(tr, true).value);
      expect(r.score.expectimax.random).toBeCloseTo(expectimax(tr, true).value, 12);
      expect(r.score.minimax.adversary).toBeGreaterThanOrEqual(r.score.expectimax.adversary);
      expect(r.score.expectimax.random).toBeGreaterThanOrEqual(r.score.minimax.random - 1e-12);
    }
    // the lab's default tree: both rules play left; three plies: they split (6 vs 4 against an adversary, 7.5 vs 8 against random)
    const lab = expectimaxReport(tree("lab"));
    expect([lab.minimaxMove, lab.expectimaxMove]).toEqual([0, 0]);
    const deep = expectimaxReport(tree("deep"));
    expect([deep.minimaxMove, deep.expectimaxMove]).toEqual([0, 1]);
    expect(deep.score).toEqual({ minimax: { adversary: 6, random: 7.5 }, expectimax: { adversary: 4, random: 8 } });
    // a leaf is its own value
    expect(playValue({ id: "x", value: 5 }, "minimax", "random")).toBe(5);
  });
});

describe("the satisfiability phase transition", () => {
  it("the share satisfiable falls across the ratios, more steeply for larger n, and DPLL's work peaks near the crossover", () => {
    const rows = phaseTransition();
    const pin = rows.map((row) => `${row[0].n}:` + row.map((c) => `${c.sat}/${c.medianDecisions}`).join(",")).join(";");
    expect(pin).toBe("20:30/7.5,30/7,30/6.5,30/7,29/9,16/11,8/12,3/11,0/10,0/10,0/8;40:30/15,30/12,30/12,30/10.5,23/22,10/33,2/26,1/22,0/16,0/16,0/15;60:30/20.5,30/18.5,30/15.5,30/17.5,27/57.5,7/76,1/53,0/46,0/38,0/28,0/24");
    expect(rows.map(hardestRatio)).toEqual([5, 4.5, 4.5]);
    expect(PREDICT_RATIOS[1]).toBe(hardestRatio(rows[2]));
    expect(rows[2][0].m).toBe(120);
    // every model DPLL reports satisfies its problem
    const clauses = random3Sat(20, 80, 3);
    const r = dpll(20, clauses);
    if (r.sat) expect(satisfies(r.model!, clauses)).toBe(true);
  }, 60000);
});

describe("histogram-filter localisation", () => {
  it("a first door reading out of a uniform belief gives each door 0.8 / 4.2", () => {
    const b = senseUpdate(uniformBelief(CORRIDOR.length), CORRIDOR, "D");
    expect(b.reduce((a, x) => a + x, 0)).toBeCloseTo(1, 12);
    expect(b.map((x) => x.toFixed(4)).join(",")).toBe("0.0476,0.0476,0.1905,0.0476,0.0476,0.1905,0.0476,0.0476,0.0476,0.0476,0.1905,0.0476");
    expect(mostLikely(b)).toEqual([2, 5, 10]);
  });
  it("the motion model shifts by one, keeps the mass and wraps round", () => {
    const point = Array<number>(CORRIDOR.length).fill(0);
    point[11] = 1;
    const m = moveUpdate(point);
    expect(m.reduce((a, x) => a + x, 0)).toBeCloseTo(1, 12);
    expect([m[11], m[0], m[1]]).toEqual([P_UNDER, P_EXACT, P_OVER]);
    expect(entropyBits(m)).toBeLessThan(entropyBits(uniformBelief(12)));
    expect(entropyBits(uniformBelief(8))).toBeCloseTo(3, 12);
  });
  it("seeded runs: every belief sums to 1 and the readings follow the true cell", () => {
    for (const seed of [1, 2, 3]) {
      const run = localizeRun(seed);
      expect(run).toHaveLength(LOCALIZE_STEPS);
      for (const s of run) {
        expect(s.sensed.reduce((a, x) => a + x, 0)).toBeCloseTo(1, 9);
        expect(s.moved.reduce((a, x) => a + x, 0)).toBeCloseTo(1, 9);
      }
      for (let i = 1; i < run.length; i++) expect([0, 1, 2]).toContain((run[i].truth - run[i - 1].truth + 12) % 12);
    }
    const one = localizeRun(1);
    expect(one.map((s) => `${s.truth}${s.z}${mostLikely(s.sensed).join("+")}`).slice(0, 5)).toEqual(["7.0+1+3+4+6+7+8+9+11", "8D2+5+10", "10D10", "11.11", "0D5"]);
    expect(Math.max(...one[14].sensed).toFixed(2)).toBe("0.70");
    expect(argmax(one[19].sensed)).toBe(one[19].truth);
  });
  it("a better sensor localises more often: guesses of the most likely cell at step 20", () => {
    const end = SENSOR_LEVELS.map((p) => localizeAccuracy(p).at(-1)!.toFixed(3));
    expect(end).toEqual(["0.145", "0.405", "0.765"]);
    expect(localizeAccuracy(0.95)[0]).toBeCloseTo(0.153, 3);
  }, 30000);
});

describe("WalkSAT", () => {
  it("every model it reports satisfies the formula, and it agrees with DPLL whenever it finds one", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const f = random3Sat(20, 80, seed);
      const r = walksat(20, f, { seed, maxFlips: 5000 });
      if (r.sat) {
        expect(satisfies(r.model, f)).toBe(true);
        expect(dpll(20, f).sat).toBe(true);
      }
      expect(r.flips).toBeLessThanOrEqual(5000);
    }
  });
  it("never claims a model for an unsatisfiable formula, and uses the whole budget", () => {
    // x1 and ¬x1 forced through two clauses each
    const f = [[1, 2], [1, -2], [-1, 3], [-1, -3]];
    expect(dpll(3, f).sat).toBe(false);
    for (const noise of [0, 0.5, 1]) {
      const r = walksat(3, f, { seed: 7, noise, maxFlips: 300 });
      expect(r.sat).toBe(false);
      expect(r.flips).toBe(300);
    }
  });
  it("is reproducible per seed, and its trace counts the false clauses", () => {
    const f = random3Sat(40, 160, 1);
    const a = walksat(40, f, { seed: 1000, traceLimit: 50 });
    const b = walksat(40, f, { seed: 1000, traceLimit: 50 });
    expect(a).toEqual(b);
    expect([a.sat, a.flips]).toEqual([true, 107]);
    expect(a.trace.slice(0, 5)).toEqual([26, 25, 22, 19, 17]);
    expect(a.trace).toHaveLength(50);
    // a freebie never makes more clauses false: the count changes by at most the clauses one variable appears in
    for (let i = 1; i < a.trace.length; i++) expect(Math.abs(a.trace[i] - a.trace[i - 1])).toBeLessThanOrEqual(f.length);
  });
  it("the recorded table for n = 40 is what walkTable computes", () => {
    expect(walkTable()).toEqual(WALK_RECORDED);
    expect(walkCell(4, WALK_N, 30, [0.5]).solved).toEqual([23]);
  }, 180000);
});

describe("the test-then-treat decision network", () => {
  it("the chance outcomes sum to 1 for both choices of Test", () => {
    for (const test of [false, true]) expect(outcomes(TEST_TREAT, test).reduce((a, o) => a + o[2], 0)).toBeCloseTo(1, 12);
  });
  it("16 policies collapse to 6 distinct ones, ranked by expected utility", () => {
    expect(allPolicies()).toHaveLength(16);
    expect(rankPolicies(TEST_TREAT).map((r) => `${r.key}:${r.eu.toFixed(2)}`)).toEqual([
      "test, treat if positive:92.50",
      "no test, don't treat:90.00",
      "no test, treat:88.00",
      "test, never treat:88.00",
      "test, always treat:86.00",
      "test, treat if negative:81.50",
    ]);
  });
  it("backward induction agrees with checking every policy, on random parameters", () => {
    const rng = mulberry32(5);
    for (let i = 0; i < 200; i++) {
      const p = { ...TEST_TREAT, prior: rng() * 0.6, sensitivity: 0.5 + rng() / 2, falsePositive: rng() / 2, testCost: rng() * 10 };
      const best = Math.max(...allPolicies().map((x) => policyEU(p, x)));
      expect(backward(p).value).toBeCloseTo(best, 9);
      expect(rankPolicies(p)[0].eu).toBeCloseTo(best, 9);
    }
  });
  it("the test is worth 4.5: the best policy tests up to that cost and skips it beyond", () => {
    expect(testWorth(TEST_TREAT)).toBeCloseTo(4.5, 9);
    const b = backward(TEST_TREAT);
    expect(b.withTest.steps.map((s) => `${s.obs}:${s.posterior.toFixed(3)}:${s.treat}`)).toEqual(["pos:0.333:true", "neg:0.014:false"]);
    expect(costSweep(TEST_TREAT).map((c) => c.key)).toEqual([...Array(5).fill("test, treat if positive"), ...Array(4).fill("no test, don't treat")]);
    // a test whose result never changes the decision is worth nothing
    expect(testWorth({ ...TEST_TREAT, prior: 0.01, sensitivity: 0.6, falsePositive: 0.4 })).toBeCloseTo(0, 9);
  });
  it("value of perfect information and value of control for Disease: control is never worth less, and the recorded table", () => {
    // perfect information: solve the network with Disease observed before both decisions, by brute force over its policies
    const U = TEST_TREAT.utility;
    for (const prior of [0.01, 0.1, 0.3, 0.5, 0.9]) {
      const p = { ...TEST_TREAT, prior };
      let best = -Infinity;
      for (const ifSick of [false, true]) for (const ifHealthy of [false, true]) best = Math.max(best, prior * (ifSick ? U.sickTreat : U.sickNo) + (1 - prior) * (ifHealthy ? U.healthyTreat : U.healthyNo));
      expect(perfectInfoEU(p)).toBeCloseTo(best, 12);
      // control: Disease becomes a decision with no parents, chosen first
      expect(controlEU(p).eu).toBe(Math.max(Math.max(U.healthyNo, U.healthyTreat), Math.max(U.sickNo, U.sickTreat)));
      expect(controlEU(p).sick).toBe(false);
      expect(controlEU(p).eu).toBeGreaterThanOrEqual(perfectInfoEU(p));
      // information about Disease is worth at least as much as the test's information
      expect(perfectInfoEU(p) - backward({ ...p, testCost: 0 }).noTest.value).toBeGreaterThanOrEqual(testWorth(p) - 1e-9);
    }
    const f = (x: number) => x.toFixed(2);
    const show = (rows: ReturnType<typeof controlTable>) => rows.map((r) => `${r.prior}:${r.baseKey}:${f(r.base)}/${f(r.vpi)}/${f(r.voc)}/${f(r.test)}`);
    expect(show(controlTable())).toEqual([
      "0.01:no test, don't treat:99.00/0.70/1.00/0.00",
      "0.05:no test, don't treat:95.00/3.50/5.00/1.25",
      "0.1:test, treat if positive:92.50/4.50/7.50/4.50",
      "0.2:test, treat if positive:89.00/5.00/11.00/5.00",
      "0.3:test, treat if positive:85.50/5.50/14.50/3.50",
      "0.5:no test, treat:80.00/5.00/20.00/0.50",
    ]);
    expect(show(controlTable({ ...TEST_TREAT, sensitivity: 0.99, falsePositive: 0.01 }))).toEqual([
      "0.01:no test, don't treat:99.00/0.70/1.00/0.59",
      "0.05:test, treat if positive:96.37/2.13/3.63/3.37",
      "0.1:test, treat if positive:94.84/2.16/5.16/6.84",
      "0.2:test, treat if positive:91.78/2.22/8.22/7.78",
      "0.3:test, treat if positive:88.72/2.28/11.28/6.72",
      "0.5:test, treat if positive:82.60/2.40/17.40/4.60",
    ]);
    for (const r of controlTable()) expect(r.voc - r.vpi).toBeCloseTo(30 * r.prior, 9);
  });
});

describe("sealed-bid auctions", () => {
  it("the exact second-price profit matches a numerical integral, and the CDF is that of the top rival bid", () => {
    for (const [rivals, share] of [[1, 1], [3, 0.75], [9, 1.25]]) {
      const c = 100 * share;
      expect(rivalCdf(c, rivals, share)).toBe(1);
      expect(rivalCdf(c / 2, rivals, share)).toBeCloseTo(0.5 ** rivals, 12);
      for (const bid of [30, 70, 95]) {
        // ∫ (70 − x) dF(x) over [0, min(bid, c)] by the midpoint rule
        const top = Math.min(bid, c);
        const n = 20000;
        let sum = 0;
        for (let i = 0; i < n; i++) {
          const a = (i * top) / n;
          const b = ((i + 1) * top) / n;
          sum += (70 - (a + b) / 2) * (rivalCdf(b, rivals, share) - rivalCdf(a, rivals, share));
        }
        expect(expectedProfit({ rule: "second", rivals, share, value: 70 }, bid)).toBeCloseTo(sum, 4);
      }
    }
  });
  it("seeded auctions agree with the exact profits and win probabilities", () => {
    for (const rule of ["first", "second"] as const)
      for (const [rivals, share, bid] of [[3, 1, 70], [1, 0.75, 40], [9, 1.25, 90]]) {
        const s = { rule, rivals, share, value: 70 };
        const sim = simulateAuctions(s, bid, 20000, 3);
        expect(Math.abs(sim.profit - expectedProfit(s, bid))).toBeLessThan(0.35);
        expect(Math.abs(sim.winShare - winProbability(s, bid))).toBeLessThan(0.012);
      }
    expect(simulateAuctions({ rule: "second", rivals: 3, share: 1, value: 70 }, 70)).toEqual(simulateAuctions({ rule: "second", rivals: 3, share: 1, value: 70 }, 70));
  });
  it("first-price best bids shade by m/(m + 1) and beat every grid bid; second-price best bids stay at the value", () => {
    expect(bestBidTable(1).map((r) => `${r.rivals}:${r.first}|${r.second}`)).toEqual(["1:35|70", "3:52.5|70", "9:63|70"]);
    for (const share of [0.75, 1, 1.25]) {
      const s = { rule: "first" as const, rivals: 3, share, value: 70 };
      for (let b = 0; b <= 100; b += 0.5) expect(expectedProfit(s, b)).toBeLessThanOrEqual(expectedProfit(s, bestBid(s)) + 1e-12);
    }
    // rivals who bid at most 30 leave a first-price bidder winning for sure at 30
    expect(bestBid({ rule: "first", rivals: 3, share: 0.3, value: 70 })).toBe(30);
    // revenue equivalence in this instance: 6.00 both ways
    expect(expectedProfit({ rule: "first", rivals: 3, share: 0.75, value: 70 }, 52.5)).toBeCloseTo(expectedProfit({ rule: "second", rivals: 3, share: 1, value: 70 }, 70), 9);
  });
});

describe("symmetry breaking", () => {
  const valid = (b: number[]) => b.every((c, r) => b.every((c2, r2) => r2 === r || (c2 !== c && Math.abs(c2 - c) !== Math.abs(r2 - r))));
  it("n-queens counts match the known values, and mirror breaking keeps exactly one of each mirror pair", () => {
    const known = [2, 10, 4, 40, 92, 352, 724];
    [4, 5, 6, 7, 8, 9, 10].forEach((n, i) => {
      const all = countQueens(n, false, 10000);
      expect(all.solutions).toBe(known[i]);
      all.found.forEach((b) => expect(valid(b)).toBe(true));
      const half = countQueens(n, true, 10000);
      expect(2 * half.solutions).toBe(all.solutions);
      const keys = new Set(half.found.map((b) => b.join(",")));
      for (const b of half.found) expect(keys.has(b.map((c) => n - 1 - c).join(","))).toBe(false);
      expect(half.nodes).toBeLessThan(all.nodes);
    });
  });
  it("the eight images of a solution are solutions, and the families add up to the total", () => {
    for (const n of [5, 6, 8]) {
      const d = distinctQueens(n);
      for (const b of d.boards) {
        for (const im of boardImages(b)) expect(valid(im)).toBe(true);
        expect(canonicalBoard(b)).toEqual(b);
      }
      expect(d.groupSizes.reduce((a, x) => a + x, 0)).toBe(countQueens(n, false).solutions);
    }
    // 8-queens: 12 families, one of them symmetric under a half turn
    expect(distinctQueens(8).groupSizes.filter((g) => g === 4).length).toBe(1);
  });
  it("value precedence keeps one colouring per renaming, and renaming them back gives every colouring", () => {
    for (const m of SYM_MAPS)
      for (const k of [2, 3, 4, 5]) {
        const all = countColourings(m, k, false, 100000);
        const prec = countColourings(m, k, true, 100000);
        expect(prec.found.reduce((a, c) => a + fallingFactorial(k, coloursUsed(c)), 0)).toBe(all.solutions);
        // canonical form: relabel colours by first appearance; precedence colourings are already canonical
        const canon = (c: number[]) => {
          const map = new Map<number, number>();
          return c.map((x) => (map.has(x) ? map.get(x)! : (map.set(x, map.size), map.size - 1)));
        };
        expect(new Set(all.found.map((c) => canon(c).join(","))).size).toBe(prec.solutions);
        prec.found.forEach((c) => expect(canon(c)).toEqual(c));
      }
    // a 6-ring with 3 colours: chromatic polynomial (k − 1)^6 + (k − 1) = 66
    expect(countColourings(SYM_MAPS[1], 3, false).solutions).toBe(66);
  });
  it("the recorded table is what the searches produce", () => {
    expect(symTable().map((r) => [r.key, r.size, r.solutions, r.nodes, r.brokenSolutions, r.brokenNodes, r.distinct])).toEqual(SYM_RECORDED);
  });
});

describe("conflict-directed backjumping", () => {
  it("finds the same first solution as backtracking, never with more work, and the solutions are valid", () => {
    for (const csp of [thrashExample(), nQueens(6), nQueens(8), ...[1, 2, 3, 4, 5, 6].map((k) => randomBinaryCsp(12, 4, 0.4, 0.3, k))]) {
      const a = solveOrdered(csp, "bt");
      const b = solveOrdered(csp, "cbj");
      expect(b.solution).toEqual(a.solution);
      if (a.solution) expect(isSolution(csp, a.solution)).toBe(true);
      expect(b.nodes).toBeLessThanOrEqual(a.nodes);
      expect(b.backtracks).toBeLessThanOrEqual(a.backtracks);
    }
    // n-queens has no solution for 3 queens: both report failure
    expect(solveOrdered(nQueens(3), "bt").solution).toBeNull();
    expect(solveOrdered(nQueens(3), "cbj").solution).toBeNull();
  });
  it("on the thrashing example backjumping goes straight from F to A", () => {
    const a = solveOrdered(thrashExample(), "bt");
    const b = solveOrdered(thrashExample(), "cbj");
    expect([a.nodes, a.backtracks, b.nodes, b.backtracks]).toEqual([123, 46, 17, 1]);
    expect(a.events[0]).toEqual({ from: "F", to: "E", conflictSet: [] });
    expect(b.events).toEqual([{ from: "F", to: "A", conflictSet: ["A"] }]);
    expect(b.skipped).toBe(4);
    expect(b.solution).toEqual({ A: "2", B: "1", C: "2", D: "1", E: "2", F: "1" });
  });
  it("the recorded table is what the solvers produce", () => {
    expect(jumpTable()).toEqual(JUMP_RECORDED);
  }, 120000);
});

describe("Monte Carlo tree search", () => {
  it("minimax values: the empty board is a draw from every cell, and each lab position has one optimal move", () => {
    expect(minimaxValue(".........")).toBe(0);
    expect(optimalMoves(".........")).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(optimalMoves(MCTS_POSITIONS.hiddenWin)).toEqual([6]);
    expect(minimaxValue(MCTS_POSITIONS.hiddenWin)).toBe(1);
    expect(optimalMoves(MCTS_POSITIONS.onlyDraw)).toEqual([2]);
    expect(optimalMoves(MCTS_POSITIONS.centreDraw)).toEqual([4]);
    expect(minimaxValue(MCTS_POSITIONS.onlyDraw)).toBe(0);
    expect(minimaxValue(MCTS_POSITIONS.centreDraw)).toBe(0);
  });
  it("UCT's bookkeeping: every playout visits the root once, children cover the legal moves, runs repeat by seed", () => {
    for (const b of Object.values(MCTS_POSITIONS))
      for (const n of [10, 100, 1000]) {
        const r = uct(b, n, 7, { traceLimit: 5 });
        expect(r.children.reduce((a, c) => a + c.visits, 0)).toBe(n);
        expect(r.treeSize).toBeLessThanOrEqual(n + 1);
        if (n >= legalMoves(b).length) expect(r.children.map((c) => c.move)).toEqual(legalMoves(b));
        for (const c of r.children) expect(c.mean >= 0 && c.mean <= 1).toBe(true);
        expect(r.chosen).toBe(r.children.reduce((a, c) => (c.visits > a.visits ? c : a)).move);
        expect(r.iterations.length).toBe(5);
        expect(uct(b, n, 7, { traceLimit: 5 })).toEqual(r);
      }
    expect(ucb1(0.5, 0, 10)).toBe(Infinity);
    expect(ucb1(0.6, 10, 30)).toBeCloseTo(0.6 + Math.SQRT2 * Math.sqrt(Math.log(30) / 10), 12);
  });
  it("the recorded optimal-move table is what UCT produces, reaching every seed at 3,000 playouts", () => {
    expect(optimalRateTable()).toEqual(MCTS_RECORDED);
    for (const k of Object.keys(MCTS_RECORDED) as (keyof typeof MCTS_RECORDED)[]) expect(MCTS_RECORDED[k][MCTS_BUDGETS.length - 1]).toBe(30);
  }, 120000);
});

describe("depth-limited minimax with the open-lines evaluation", () => {
  it("the open-lines score counts lines free of the other player's marks", () => {
    expect(openLines(".........")).toEqual({ x: 8, o: 8, score: 0 });
    expect(openLines("....X....")).toEqual({ x: 8, o: 4, score: 4 });
    expect(openLines("O...X....")).toEqual({ x: 5, o: 4, score: 1 });
    expect(openLines("X...O...X")).toEqual({ x: 4, o: 3, score: 1 });
  });
  it("at full depth it agrees with exact minimax on every reachable position, and evaluates nothing", () => {
    const ps = reachablePositions();
    expect(ps.length).toBe(DL_POSITION_COUNT);
    for (const b of ps) {
      const r = dlValue(b, 9);
      expect(r.evaluated).toBe(0);
      expect(Math.sign(r.value)).toBe(minimaxValue(b));
      expect(Math.abs(r.value) === WIN || r.value === 0).toBe(true);
    }
  });
  it("depth 1 scores each move by the evaluation of the position it leads to, from the mover's side", () => {
    const c = dlChoose("X........", 1);
    for (const v of c.values) expect(v.value).toBe(-openLines("X" + ".".repeat(v.move - 1) + "O" + ".".repeat(8 - v.move)).score);
    expect(c.move).toBe(4);
    expect(c.evaluated).toBe(8);
  });
  it("counts match an unmemoised search: depth 2 from the empty board scores 72 positions", () => {
    const c = dlChoose(".........", 2);
    expect(c.evaluated).toBe(72);
    expect(c.nodes).toBe(1 + 9 + 72);
  });
  it("depths 4 and 5 lose as O to a perfect X by answering the corner badly; depth 6 sees it", () => {
    expect(playGameTrace(perfectPolicy, depthPolicy(4))).toEqual({ result: "X", moves: [0, 2, 3, 1, 4, 5, 6] });
    expect(playGameTrace(perfectPolicy, depthPolicy(5))).toEqual({ result: "X", moves: [0, 1, 3, 2, 4, 5, 6] });
    const d4 = dlChoose("X........", 4);
    expect(d4.values.find((v) => v.move === 2)!.value).toBe(d4.values.find((v) => v.move === 4)!.value);
    expect(dlChoose("X........", 6).values.filter((v) => v.value > -WIN).map((v) => v.move)).toEqual([4]);
    expect(optimalMoves("X........")).toEqual([4]);
  });
  it("the recorded depth table is what the search produces", () => {
    const rows = dlTable().map((r) => [r.depth, r.optimal, Math.round(r.meanEvaluated * 10) / 10, r.asX, r.asO, r.vsRandomX.join("/"), r.vsRandomO.join("/")]);
    expect(rows).toEqual(DL_RECORDED);
  }, 120000);
});

describe("move ordering for alpha-beta on tic-tac-toe", () => {
  it("every order returns the exact minimax value on every position after up to three moves", () => {
    for (const k of [0, 1, 2, 3]) for (const b of positionsAfter(k)) for (const o of MOVE_ORDERS) expect(alphaBetaTtt(b, o).value).toBe(minimaxValue(b));
  });
  it("orders are permutations of the legal moves, best and worst are each other's value order, and the tree has 549,946 nodes", () => {
    for (const b of ["X........", "....X....", "X...O...X"]) {
      for (const o of MOVE_ORDERS) expect([...orderedMoves(b, o)].sort((p, q) => p - q)).toEqual(legalMoves(b));
      const sign = b.split("X").length > b.split("O").length ? -1 : 1;
      const best = orderedMoves(b, "best").map((m) => sign * minimaxValue(b.slice(0, m) + (sign > 0 ? "X" : "O") + b.slice(m + 1)));
      expect([...best].sort((p, q) => q - p)).toEqual(best);
    }
    expect(minimaxNodes(".........")).toBe(549946);
    expect(positionsAfter(2).length).toBe(72);
    expect(positionsAfter(3).length).toBe(252);
  });
  it("at the root a move outside the window returns only a bound on the correct side, and a child's nodes add up", () => {
    const r = rootRun("X........", "heuristic");
    expect(r.children[0]).toMatchObject({ move: 4, kind: "exact", value: 0, exact: 0 });
    for (const c of r.children.slice(1)) {
      expect(c.kind).toBe("lower");
      expect(c.exact).toBeGreaterThanOrEqual(c.value);
    }
    expect(r.nodes).toBe(1 + r.children.reduce((a, c) => a + c.nodes, 0));
    expect(r.nodes).toBe(alphaBetaTtt("X........", "heuristic").nodes);
  });
  it("the recorded totals are what the searches produce", () => {
    expect(orderTable()).toEqual(ORDER_RECORDED);
  }, 120000);
});

describe("stochastic dominance", () => {
  const L = (text: string) => parseLottery(text) as Lottery;
  it("parses lotteries and refuses bad ones", () => {
    expect(L("100:0.6 0:0.4")).toEqual({ x: [0, 100], p: [0.4, 0.6] });
    expect(parseLottery("0:0.5 100:0.4")).toEqual({ error: "sum" });
    expect(parseLottery("0-0.5")).toEqual({ error: "format" });
    expect(parseLottery("0:0 100:1")).toEqual({ error: "prob" });
    expect(cdf(L("0:0.25 10:0.75"), 5)).toBe(0.25);
    expect(integratedCdf(L("0:0.25 10:0.75"), 10)).toBeCloseTo(2.5, 12);
  });
  it("first-order dominance means every threshold and every risk attitude agrees; second order every concave utility", () => {
    const rng = mulberry32(31);
    let seen = { first: 0, second: 0 };
    for (let k = 0; k < 400; k++) {
      const lot = (): Lottery => makeLottery(Array.from({ length: 1 + Math.floor(rng() * 3) }, () => [Math.floor(rng() * 6) * 20, 0.1 + rng()] as [number, number]));
      const a = lot();
      const b = lot();
      const c = compare(a, b);
      const ts = [-10, ...c.points, 200];
      if (c.aOverB === "first") {
        seen.first++;
        for (const t of ts) expect(lotEU(a, (x) => (x > t ? 1 : 0))).toBeGreaterThanOrEqual(lotEU(b, (x) => (x > t ? 1 : 0)) - 1e-12);
        for (const r of [-0.1, -0.02, 0, 0.02, 0.1]) expect(certaintyEquivalent(a, r)).toBeGreaterThanOrEqual(certaintyEquivalent(b, r) - 1e-9);
      }
      if (c.aOverB === "second") {
        seen.second++;
        expect(mean(a)).toBeGreaterThanOrEqual(mean(b) - 1e-12);
        for (const t of ts) expect(lotEU(a, (x) => Math.min(x, t))).toBeGreaterThanOrEqual(lotEU(b, (x) => Math.min(x, t)) - 1e-12);
        for (const r of [0.001, 0.02, 0.1]) expect(certaintyEquivalent(a, r)).toBeGreaterThanOrEqual(certaintyEquivalent(b, r) - 1e-9);
      }
      // when A fails a test, the witness utility really prefers B
      if (c.aOverB !== "first" && !c.identical && c.worstFirst.gap > 1e-12) {
        const t = c.worstFirst.t;
        expect(lotEU(b, (x) => (x > t ? 1 : 0))).toBeGreaterThan(lotEU(a, (x) => (x > t ? 1 : 0)));
      }
      if (c.aOverB === null && !c.identical) {
        const t = c.worstSecond.t;
        expect(c.worstSecond.gap).toBeGreaterThan(0);
        expect(lotEU(b, (x) => Math.min(x, t))).toBeGreaterThan(lotEU(a, (x) => Math.min(x, t)));
      }
    }
    expect(seen.first).toBeGreaterThan(20);
    expect(seen.second).toBeGreaterThan(5);
  });
  it("certainty equivalents: the mean at r = 0, the sure amount for a sure thing, and the 40-against-gamble crossing", () => {
    expect(certaintyEquivalent(L("0:0.5 100:0.5"), 0)).toBe(50);
    expect(certaintyEquivalent(L("40:1"), 0.3)).toBeCloseTo(40, 12);
    const r = crossingR(L("40:1"), L("0:0.5 100:0.5"))!;
    expect(certaintyEquivalent(L("0:0.5 100:0.5"), r)).toBeCloseTo(40, 6);
    // −ln(½ + ½e^(−100r))/r = 40, checked independently
    expect(-Math.log(0.5 + 0.5 * Math.exp(-100 * r)) / r).toBeCloseTo(40, 6);
    // a risk seeker values the gamble above its mean
    expect(certaintyEquivalent(L("0:0.5 100:0.5"), -0.02)).toBeGreaterThan(50);
  });
  it("the recorded table is what the comparisons produce", () => {
    const r1 = (x: number) => Math.round(x * 10) / 10 + 0;
    expect(sdTable().map((r) => [r.key, r.meanA, r.meanB, r.aOverB, r.bOverA, r.ceGap.map(r1), r.crossing === null ? null : Math.round(r.crossing * 10000) / 10000])).toEqual(SD_RECORDED);
  });
});

describe("myopic and non-myopic value of information", () => {
  it("test results update by Bayes' rule and average back to the prior", () => {
    for (const b of [0.02, 0.3, 0.7]) {
      const o = testOutcome(b, 0.8);
      expect(o.pPos * o.pos + (1 - o.pPos) * o.neg).toBeCloseTo(b, 12);
    }
    expect(testOutcome(0.04, 0.8)).toMatchObject({ pPos: expect.closeTo(0.224, 12), pos: expect.closeTo(0.032 / 0.224, 12) });
    expect(oneTestValue(0.04, 0.8)).toBeCloseTo(0.96, 12);
    // a single test from 2% cannot change the decision, so it is worth nothing
    expect(oneTestValue(0.02, 0.8)).toBeCloseTo(0, 12);
  });
  it("the optimal plan is never worse than myopic or no tests, and equals the best over all plans for two tests", () => {
    for (const p of [0.01, 0.04, 0.1, 0.3, 0.6]) for (const c of [0.2, 1, 3]) for (const n of [1, 2, 3]) {
      const o = optimalPolicy(p, n, 0.8, c).value;
      expect(o).toBeGreaterThanOrEqual(myopicPolicy(p, n, 0.8, c).value - 1e-12);
      expect(o).toBeGreaterThanOrEqual(actNow(p) - 1e-12);
    }
    // brute force over every plan with at most two tests: test or not, then for each result test or not, then act best
    const p = 0.04, c = 1, a = 0.8;
    const act = (b: number) => actNow(b);
    const after = (b: number, more: boolean) => {
      if (!more) return act(b);
      const o = testOutcome(b, a);
      return -c + o.pPos * act(o.pos) + (1 - o.pPos) * act(o.neg);
    };
    const o = testOutcome(p, a);
    let best = act(p);
    for (const morePos of [false, true]) for (const moreNeg of [false, true]) best = Math.max(best, -c + o.pPos * after(o.pos, morePos) + (1 - o.pPos) * after(o.neg, moreNeg));
    expect(optimalPolicy(p, 2, a, c).value).toBeCloseTo(best, 12);
  });
  it("at 4% with tests costing 1 the myopic agent does not test while the optimal plan tests, and again after a positive", () => {
    const m = myopicPolicy(0.04, 3, 0.8, 1);
    expect(m.choice).toBe("wait");
    const o = optimalPolicy(0.04, 3, 0.8, 1);
    expect(o.choice).toBe("test");
    expect(o.pos!.choice).toBe("test");
    expect(o.neg!.choice).toBe("wait");
    expect(expectedTests(o)).toBeCloseTo(1.224, 12);
  });
  it("the recorded table is what the policies produce", () => {
    const r3 = (x: number) => Math.round(x * 1000) / 1000 + 0;
    expect(voiTable().map((r) => [r.prior, r.cost, r3(r.none), r3(r.myopic), r3(r.optimal), r3(r.myopicTests), r3(r.optimalTests)])).toEqual(VOI_RECORDED);
  });
});

describe("the tiger POMDP", () => {
  it("belief updates follow Bayes' rule, observations' probabilities sum to 1, and opposite reports cancel", () => {
    expect(tigerUpdate(0.5, "hearLeft")).toBeCloseTo(0.85, 12);
    expect(tigerUpdate(tigerUpdate(0.5, "hearLeft"), "hearLeft")).toBeCloseTo(0.7225 / 0.745, 12);
    expect(tigerUpdate(tigerUpdate(0.3, "hearLeft"), "hearRight")).toBeCloseTo(0.3, 12);
    for (const b of [0, 0.2, 0.5, 0.9, 1]) expect(observationProbability(b, "hearLeft") + observationProbability(b, "hearRight")).toBeCloseTo(1, 12);
    // the posterior averages back to the prior
    const b = 0.37;
    expect(observationProbability(b, "hearLeft") * tigerUpdate(b, "hearLeft") + observationProbability(b, "hearRight") * tigerUpdate(b, "hearRight")).toBeCloseTo(b, 12);
  });
  it("the α-vector envelopes equal expectimax over the belief tree for horizons 1 to 5, and the counts and thresholds", () => {
    const A = tigerAlphas(5);
    A.forEach((vs, i) => {
      for (let k = 0; k <= 200; k++) expect(alphaValue(bestAt(vs, k / 200), k / 200)).toBeCloseTo(beliefTreeValue(k / 200, i + 1), 9);
    });
    expect(A.slice(0, 3).map((vs) => vs.length)).toEqual([3, 5, 7]);
    expect(candidateCounts(3)).toEqual([{ candidates: 3, kept: 3 }, { candidates: 15, kept: 5 }, { candidates: 35, kept: 7 }]);
    expect(policyRegions(A[0]).map((r) => [r.action, r.to.toFixed(4)])).toEqual([["openLeft", "0.1000"], ["listen", "0.9000"], ["openRight", "1.0000"]]);
    expect(policyRegions(A[1]).map((r) => r.to.toFixed(4))).toEqual(["0.0192", "0.9808", "1.0000"]);
    expect(policyRegions(A[2]).map((r) => r.to.toFixed(4))).toEqual(["0.0034", "0.9966", "1.0000"]);
    expect(A.slice(0, 3).map((vs) => alphaValue(bestAt(vs, 0.5), 0.5).toFixed(2))).toEqual(["-1.00", "-2.00", "2.72"]);
  });
  it("one step left after hearing left once: listen (−1) beats opening the right door (−6.5)", () => {
    const q = qValues(0.85, 1);
    expect(q.listen).toBe(-1);
    expect(q.openRight).toBeCloseTo(-6.5, 12);
    expect(qValues(tigerUpdate(0.85, "hearLeft"), 1).openRight).toBeGreaterThan(-1);
  });
});

describe("the gradient bandit", () => {
  it("softmax and the preference update: probabilities sum to 1, preferences keep summing to 0, a reward at the baseline changes nothing", () => {
    expect(softmax([0, 0, 0, 0])).toEqual([0.25, 0.25, 0.25, 0.25]);
    expect(softmax([1000, 0])[0]).toBeCloseTo(1, 12);
    let H = [0, 0, 0, 0];
    for (const [a, r] of [[2, 1.5], [0, -0.3], [2, 0.9], [3, 2]] as [number, number][]) {
      H = gradUpdate(H, a, r, 0.4, 0.2);
      expect(H.reduce((x, y) => x + y, 0)).toBeCloseTo(0, 12);
    }
    expect(gradUpdate([0.3, -0.1, 0.5], 1, 0.7, 0.7, 0.1)).toEqual([0.3, -0.1, 0.5]);
  });
  it("the expected update equals α times the exact gradient of the expected reward, with or without a baseline", () => {
    const means = [0.2, 0.5, 0.9, 0.4];
    const H = [0.3, -0.2, 0.1, 0];
    const pi = softmax(H);
    const alpha = 0.1;
    for (const b of [0, 0.7, 4]) {
      // expected step: sum over arms of π(a) × the update with R replaced by its mean
      const exp = H.map((_, i) => means.reduce((acc, m, a) => acc + pi[a] * (gradUpdate(H, a, m, b, alpha)[i] - H[i]), 0));
      // exact gradient of Σ π(a) m(a): ∂/∂H(i) = π(i)(m(i) − Σ π m)
      const avg = means.reduce((acc, m, a) => acc + pi[a] * m, 0);
      exp.forEach((e, i) => expect(e).toBeCloseTo(alpha * pi[i] * (means[i] - avg), 12));
    }
  });
  it("runs repeat by seed, and the recorded best-arm curves are what the methods produce", () => {
    const cfg = { means: [0.2, 0.5, 0.9, 0.4], sd: 1, steps: 200, alpha: 0.1, baseline: true, seed: 3 };
    expect(runGradientBandit(cfg)).toEqual(runGradientBandit(cfg));
    expect(runGradientBandit(cfg).N.reduce((a, b) => a + b, 0)).toBe(200);
    expect(bestArmCurves(0)).toEqual(GRADIENT_RECORDED[0]);
    expect(bestArmCurves(4)).toEqual(GRADIENT_RECORDED[4]);
  }, 120000);
});

describe("HMM smoothing and Viterbi", () => {
  const allPaths = (T: number) => Array.from({ length: 2 ** T }, (_, m) => Array.from({ length: T }, (_, t) => (m >> t) & 1));
  const seqs: (number | null)[][] = [MACHINE_SEQUENCE, [0, 0, 1, 1, 1, 0, 1, 0, 0, 0], [1, null, 1, 0, null, 0, 0, 1], [0]];
  it("smoothed beliefs equal brute-force enumeration over every state sequence, and equal the filtered belief at the last hour", () => {
    for (const p of [machine(), machine(0.7, 0.6, 0.2, 0.5, 0.3)])
      for (const seq of seqs) {
        const paths = allPaths(seq.length);
        const joint = paths.map((s) => hmmJoint(p, seq, s));
        const z = joint.reduce((a, b) => a + b, 0);
        const sm = hmmSmooth(p, seq);
        for (let t = 0; t < seq.length; t++) expect(sm[t][1]).toBeCloseTo(paths.reduce((a, s, k) => a + (s[t] === 1 ? joint[k] : 0), 0) / z, 12);
        expect(sm.at(-1)![1]).toBeCloseTo(hmmFilter(p, seq).at(-1)!.belief[1], 12);
        expect(hmmBackward(p, seq).at(-1)).toEqual([1, 1]);
      }
  });
  it("Viterbi finds the sequence with the highest joint probability", () => {
    for (const seq of seqs) {
      const p = machine();
      const paths = allPaths(seq.length);
      const best = Math.max(...paths.map((s) => hmmJoint(p, seq, s)));
      const v = viterbi(p, seq);
      expect(v.prob).toBeCloseTo(best, 15);
      expect(hmmJoint(p, seq, v.path)).toBeCloseTo(best, 15);
    }
  });
  it("on the default day Viterbi says Working all day while hours 2 and 3 are each more likely Faulty", () => {
    const p = machine();
    expect(viterbi(p, MACHINE_SEQUENCE).path).toEqual(Array(10).fill(0));
    expect(hmmSmooth(p, MACHINE_SEQUENCE).map((b) => (b[1] > 0.5 ? 1 : 0))).toEqual([0, 1, 1, 0, 0, 0, 0, 0, 0, 0]);
    // hour 6: filtered 0.706, smoothed 0.469
    expect(hmmFilter(p, MACHINE_SEQUENCE)[5].belief[1].toFixed(3)).toBe("0.706");
    expect(hmmSmooth(p, MACHINE_SEQUENCE)[5][1].toFixed(3)).toBe("0.469");
  });
});

describe("sensorless vacuum planning", () => {
  const starts = (n: number) => [{ pos: null, dirt: null }, { pos: 0, dirt: null }, { pos: null, dirt: (1 << n) - 1 }];
  it("every plan cleans every square from every start the robot considers possible, with lengths 3n − 2 (or 2n − 1 when the square is known)", () => {
    for (const n of [2, 3, 4, 5])
      for (const k of starts(n)) {
        const r = sensorlessBfs(n, k);
        for (const s0 of vacStart(n, k)) expect(vacUnpack(n, r.plan!.reduce((s, a) => vacStep(n, s, a), s0)).dirt).toBe(0);
        expect(r.plan!.length).toBe(k.pos === 0 ? 2 * n - 1 : 3 * n - 2);
        expect(r.beliefs.length).toBe(r.plan!.length + 1);
        expect(r.beliefs.at(-1)!.length).toBe(1);
      }
  });
  it("no shorter plan exists (checked by trying every action sequence one shorter for 2 and 3 squares)", () => {
    for (const n of [2, 3])
      for (const k of starts(n)) {
        const L = sensorlessBfs(n, k).plan!.length - 1;
        const b0 = vacStart(n, k);
        for (let m = 0; m < 3 ** L; m++) {
          let b = b0;
          let x = m;
          for (let i = 0; i < L; i++) {
            b = vacResult(n, b, VAC_ACTIONS[x % 3]);
            x = Math.floor(x / 3);
          }
          expect(isGoalBelief(n, b)).toBe(false);
        }
      }
  });
  it("the recorded counts: beliefs generated and the worst observable plan", () => {
    expect([2, 3, 4, 5].map((n) => sensorlessBfs(n, { pos: null, dirt: null }).generated)).toEqual([11, 62, 386, 2678]);
    expect([2, 3, 4, 5].map((n) => worstObservableLength(n, { pos: null, dirt: null }))).toEqual([3, 6, 8, 11]);
  });
});

describe("unification and forward chaining with variables", () => {
  it("every preset either unifies both atoms into the same atom or fails for the stated reason", () => {
    const out = UNIFY_PRESETS.map((p) => {
      const a = folTerm(p.a);
      const b = folTerm(p.b);
      const r = unify(a, b);
      if (r.mgu) expect(folShow(folSub(a, r.mgu))).toBe(folShow(folSub(b, r.mgu)));
      return r.mgu ? showSubst(r.mgu) : r.failure;
    });
    expect(out).toEqual(["{Y/john, X/mother(john)}", "clash", "occurs", "{X/a, Y/a, Z/a}", "{X/a, Z/b, Y/g(b)}"]);
  });
  it("the unifier is most general: unifying an instance of the two atoms succeeds, and X = f(X) is rejected by the occurs check", () => {
    const r = unify(folTerm("p(X, Y)"), folTerm("p(Y, X)"));
    expect(showSubst(r.mgu!)).toBe("{X/Y}");
    expect(unify(folTerm("X"), folTerm("f(X)")).failure).toBe("occurs");
    expect(unify(folTerm("f(a, b)"), folTerm("f(a)")).failure).toBe("clash");
    expect(() => parseProgram("ancestor(X, Z) :- parent(X, Y).")).toThrow(/unsafe/);
    expect(() => parseProgram("parent(X, bob).")).toThrow(/variable/);
  });
  it("the family knowledge base: rounds, new facts per round, and naive and semi-naive evaluation agree on the facts", () => {
    for (const k of ["linear", "doubling"] as const) {
      const naive = forwardChainVars(parseProgram(FAMILY_KBS[k]), "naive");
      const semi = forwardChainVars(parseProgram(FAMILY_KBS[k]), "semi-naive");
      expect([...semi.facts].sort()).toEqual([...naive.facts].sort());
      expect(semi.rounds.map((r) => r.added.length)).toEqual(naive.rounds.map((r) => r.added.length));
      expect(naive.fixpoint).toBe(true);
    }
    const lin = forwardChainVars(parseProgram(FAMILY_KBS.linear));
    expect(lin.rounds.map((r) => r.added.length)).toEqual([9, 4, 2, 1, 0]);
    expect(lin.derivedIn.get("ancestor(ann, eve)")).toBe(4);
    expect(forwardChainVars(parseProgram(FAMILY_KBS.doubling)).derivedIn.get("ancestor(ann, eve)")).toBe(3);
    expect(lin.facts.filter((f) => f.startsWith("ancestor")).length).toBe(12);
  });
  it("the recorded line table matches a fresh run", () => {
    expect(lineTable()).toEqual(LINE_RECORDED);
    for (const r of LINE_RECORDED) expect(r.facts).toBe(r.n - 1 + (r.n * (r.n - 1)) / 2);
  }, 120000);
});

describe("off-policy prediction with importance sampling", () => {
  it("true values solve the walk, and the ratio follows the steps", () => {
    expect(walkValues(0.5).map((x) => +x.toFixed(12))).toEqual([1, 2, 3, 4, 5].map((i) => +(i / 6).toFixed(12)));
    // gambler's ruin from C with p = 0.7: 1 / (1 + (3/7)^3) = 343/370
    expect(walkValues(0.7)[2]).toBeCloseTo(343 / 370, 12);
    expect(isRatio({ rights: 4, lefts: 1 }, 0.7, 0.5)).toBeCloseTo(1.4 ** 4 * 0.6, 12);
    expect(isRatio({ rights: 2, lefts: 3 }, 0.5, 0.5)).toBe(1);
    expect(isRatio({ rights: 3, lefts: 1 }, 1, 0.5)).toBe(0);
    const ep = offEpisode(mulberry32(5), 0.5);
    expect(ep.path[0]).toBe(2);
    expect(ep.rights - ep.lefts).toBe(ep.g ? 3 : -3);
  });
  it("ordinary is the mean of ρG, weighted divides by Σρ, and weighted is undefined until a ratio is positive", () => {
    const eps = offEpisodes(17001, 0.5, 10);
    const rho = eps.map((e) => isRatio(e, 0.7, 0.5));
    const e = isEstimates(eps, 0.7, 0.5);
    expect(e.ordinary).toBeCloseTo(rho.reduce((a, r, i) => a + r * eps[i].g, 0) / 10, 12);
    expect(e.weighted!).toBeCloseTo(rho.reduce((a, r, i) => a + r * eps[i].g, 0) / rho.reduce((a, r) => a + r, 0), 12);
    const noRight = offEpisodes(3, 0.5, 40).filter((x) => x.lefts > 0).slice(0, 3);
    expect(isEstimates(noRight, 1, 0.5).weighted).toBeNull();
  });
  it("the exact second moment matches simulation, and blows up exactly when the spectral radius reaches 1", () => {
    const eps = offEpisodes(99, 0.5, 100000);
    let m2 = 0;
    for (const x of eps) m2 += (isRatio(x, 0.7, 0.5) * x.g) ** 2;
    expect(m2 / eps.length).toBeCloseTo(secondMoment(0.7, 0.5), 1);
    // π always right: ρG = 8 with probability 1/8, so E[(ρG)²] = 8
    expect(secondMoment(1, 0.5)).toBeCloseTo(8, 12);
    expect(sampleSd(1, 0.5)).toBeCloseTo(Math.sqrt(7), 12);
    expect(sampleSd(0.5, 0.5)).toBeCloseTo(0.5, 12);
    expect(secondMoment(0.5, 0.9)).toBe(Infinity);
    // on-policy the moment is just P(right end) = 0.5
    expect(secondMoment(0.5, 0.5)).toBeCloseTo(0.5, 12);
  });
  it("the recorded table is what the estimators produce, and the heavy case mostly lands below the truth", () => {
    const r3 = (x: number) => Math.round(x * 1000) / 1000 + 0;
    expect(offTable().map((r) => [r.key, r.pRight, r.bRight, r3(r.truth), Number.isFinite(r.sd) ? r3(r.sd) : null, r.episodes, r3(r.ordinaryMean), r3(r.ordinaryRms), r.ordinaryAboveOne, r3(r.weightedMean), r3(r.weightedRms), r.undefinedRuns])).toEqual(OFF_RECORDED);
    const below = Array.from({ length: 500 }, (_, i) => isEstimates(offEpisodes(17001 + i, 0.9, 1000), 0.5, 0.9).ordinary).filter((x) => x < 0.5).length;
    expect(below).toBeGreaterThan(350);
  });
});

describe("batch TD(0) and batch Monte Carlo", () => {
  const parse = (text: string) => {
    const r = parseEpisodes(text);
    if ("error" in r) throw new Error(r.error);
    return r;
  };
  it("parses episodes and rejects bad lines", () => {
    const r = parse("X 0 Y 1\n\nY 0");
    expect(r.names).toEqual(["X", "Y"]);
    expect(r.episodes).toEqual([[{ s: 0, r: 0, next: 1 }, { s: 1, r: 1, next: null }], [{ s: 1, r: 0, next: null }]]);
    expect(parseEpisodes("X 0 Y")).toEqual({ error: "odd", line: 1 });
    expect(parseEpisodes("X 0\n1 0")).toEqual({ error: "state", line: 2 });
    expect(parseEpisodes("X a")).toEqual({ error: "reward", line: 1 });
    expect(parseEpisodes(" \n")).toEqual({ error: "empty", line: 0 });
    expect(visitReturns(parse("L 0 L 1 M 2").episodes[0])).toEqual([{ s: 0, g: 3, first: true }, { s: 0, g: 3, first: false }, { s: 1, g: 2, first: true }]);
  });
  it("the presets settle where the hand calculation says", () => {
    const [two, fork, loop] = EPISODE_PRESETS.map((p) => parse(p.text));
    // Y's five returns are 0, 1, 1, 1, 0; X's only return is 0, but TD gives X the value of Y
    expect(batchMc(two.episodes, 2, false)).toEqual([0, 0.6]);
    expect(certaintyEquivalence(two.episodes, 2).map((x) => +x.toFixed(12))).toEqual([0.6, 0.6]);
    expect(batchMc(fork.episodes, 3, true)).toEqual([1, 0.4, 0]);
    expect(certaintyEquivalence(fork.episodes, 3).map((x) => +x.toFixed(12))).toEqual([0.4, 0.4, 0.4]);
    // one state with a self-loop: TD = total reward / episodes = first-visit MC; every visit weights long episodes more
    expect(batchMc(loop.episodes, 1, true)[0]).toBeCloseTo(0.6, 12);
    expect(batchMc(loop.episodes, 1, false)[0]).toBeCloseTo(0.5, 12);
    expect(certaintyEquivalence(loop.episodes, 1)[0]).toBeCloseTo(0.6, 12);
  });
  it("replaying by sweeps reaches the same fixed points as the closed forms", () => {
    for (const eps of [...EPISODE_PRESETS.map((p) => parse(p.text)), { names: ["A", "B", "C", "D", "E"], episodes: walkEpisodes(3, 20) }]) {
      const n = eps.names.length;
      const a = 0.5 / Math.max(...eps.episodes.flat().reduce((c, x) => (c[x.s]++, c), Array(n).fill(0)));
      const td = batchTdSweeps(eps.episodes, n, a);
      expect(td.sweeps).toBeLessThan(200000);
      td.v.forEach((x, s) => expect(x).toBeCloseTo(certaintyEquivalence(eps.episodes, n)[s], 7));
      for (const first of [false, true]) batchMcSweeps(eps.episodes, n, first, a).v.forEach((x, s) => expect(x).toBeCloseTo(batchMc(eps.episodes, n, first)[s], 7));
    }
    // a step size too large for the batch makes the sweeps blow up rather than settle
    const big = batchTdSweeps(walkEpisodes(3, 20), 5, 0.5, 1e-10, 2000);
    expect(big.sweeps).toBe(2000);
  });
  it("on the random walk unvisited states keep 0.5 and the recorded table is what the methods produce", () => {
    const one = walkEpisodes(1, 1);
    const seen = new Set(one[0].map((x) => x.s));
    certaintyEquivalence(one, 5).forEach((x, s) => (seen.has(s) ? null : expect(x).toBe(0.5)));
    const r3 = (x: number) => Math.round(x * 1000) / 1000;
    expect(batchTable().rows.map((r) => ({ method: r.method, at: r.at.map(r3), beatsTd: r.beatsTd }))).toEqual(BATCH_TD_RECORDED);
  });
});

describe("TD(0) and Monte Carlo prediction on the random walk", () => {
  it("the true values solve the Bellman equations of the walk, and episodes start in the middle and end at an edge", () => {
    const v = trueValues();
    const ext = [0, ...v, 1];
    for (let i = 1; i <= 5; i++) expect(ext[i]).toBeCloseTo((ext[i - 1] + ext[i + 1]) / 2, 12);
    const rng = tdRng(3);
    for (let k = 0; k < 50; k++) {
      const ep = walkEpisode(rng);
      expect(ep[0].s).toBe(2);
      for (let i = 0; i + 1 < ep.length; i++) expect(ep[i].next).toBe(ep[i + 1].s);
      const end = ep.at(-1)!;
      expect(end.next).toBe(null);
      expect(end.r).toBe(end.s === 4 ? 1 : 0);
      expect([0, 4]).toContain(end.s);
    }
  });
  it("the updates by hand: TD(0) in the first episode only changes the last state; Monte Carlo moves every visit toward G", () => {
    const ep = [{ s: 2, r: 0, next: 3 }, { s: 3, r: 0, next: 4 }, { s: 4, r: 1, next: null }];
    const td = tdStep([0.5, 0.5, 0.5, 0.5, 0.5], ep, 0.1);
    expect(td.v.map((x) => +x.toFixed(6))).toEqual([0.5, 0.5, 0.5, 0.5, 0.55]);
    const mc = mcStep([0.5, 0.5, 0.5, 0.5, 0.5], ep, 0.1);
    expect(mc.v.map((x) => +x.toFixed(6))).toEqual([0.5, 0.5, 0.55, 0.55, 0.55]);
    expect(mc.updates.map((u) => u.g)).toEqual([1, 1, 1]);
  });
  it("with a small step size both methods approach the true values", () => {
    for (const m of ["td", "mc"] as const) {
      const run = predictionRun(m, 0.01, 7, 3000);
      const tail = run.values.slice(2000);
      const mean = [0, 1, 2, 3, 4].map((i) => tail.reduce((a, v) => a + v[i], 0) / tail.length);
      expect(rms(mean)).toBeLessThan(0.03);
    }
  });
  it("the table: TD(0) beats Monte Carlo at every step size tried, after 10 and after 100 episodes", () => {
    const { rows } = predictionTable();
    expect(rows.map((r) => `${r.method}${r.alpha}:${r.at10.toFixed(3)}/${r.at100.toFixed(3)}/${r.bestAt}`).join(";")).toBe("td0.05:0.175/0.035/90;td0.1:0.128/0.054/45;td0.15:0.094/0.069/25;mc0.01:0.212/0.094/100;mc0.02:0.196/0.079/87;mc0.04:0.177/0.103/87");
    const td = rows.filter((r) => r.method === "td");
    const mc = rows.filter((r) => r.method === "mc");
    expect(Math.max(...td.map((r) => r.at100))).toBeLessThan(Math.min(...mc.map((r) => r.at100)));
    expect(errorCurve("td", 0.1)[10]).toBeLessThan(errorCurve("mc", 0.1)[10]);
  });
});

describe("noisy-OR tables", () => {
  it("the table equals the probability that not every present cause and the leak fail, simulated by brute force over which ones act", () => {
    const probs = [0.6, 0.5, 0.3];
    const leak = 0.05;
    const cpt = noisyOrCpt(probs, leak);
    configurations(3).forEach((present, row) => {
      // sum over every pattern of which causes (and the leak) would act
      let pEffect = 0;
      for (let m = 0; m < 16; m++) {
        const acts = [0, 1, 2, 3].map((i) => Boolean((m >> i) & 1));
        const pr = [...probs, leak].reduce((a, p, i) => a * (acts[i] ? p : 1 - p), 1);
        if (acts[3] || acts.slice(0, 3).some((x, i) => x && present[i])) pEffect += pr;
      }
      expect(cpt[row]).toBeCloseTo(pEffect, 12);
    });
    expect(cpt[0]).toBeCloseTo(leak, 12);
    // adding a cause never lowers the probability
    configurations(3).forEach((c, row) => c.forEach((x, i) => { if (!x) expect(cpt[row | (1 << (2 - i))]).toBeGreaterThanOrEqual(cpt[row]); }));
  });
  it("fitting recovers the parameters of a noisy-OR table, and the interaction examples differ only in the both row", () => {
    const fit = fitNoisyOr(noisyOrCpt([0.6, 0.5, 0.3], 0.05), 3)!;
    fit.probs.forEach((p, i) => expect(p).toBeCloseTo([0.6, 0.5, 0.3][i], 12));
    expect(fit.leak).toBeCloseTo(0.05, 12);
    expect(interactionTable().map((r) => `${r.id}:${r.fittedBoth.toFixed(3)}/${r.maxError.toFixed(3)}`)).toEqual(["independent:0.772/0.000", "synergy:0.147/0.753", "saturation:0.958/0.158"]);
  });
  it("the cough network normalises and shows explaining away", () => {
    const bn = coughNet(COUGH_DEFAULT.probs, COUGH_DEFAULT.leak);
    expect(fullJoint(bn).reduce((a, r) => a + r.p, 0)).toBeCloseTo(1, 12);
    const flu = bnAsk(bn, "flu", { cough: true }).posterior;
    const fluCold = bnAsk(bn, "flu", { cough: true, cold: true }).posterior;
    expect(flu.toFixed(3)).toBe("0.290");
    expect(fluCold.toFixed(3)).toBe("0.143");
    expect(fluCold).toBeLessThan(flu);
    expect(noisyOr(COUGH_DEFAULT.probs, COUGH_DEFAULT.leak, [true, true, false])).toBeCloseTo(0.81, 12);
  });
});

describe("voting rules", () => {
  const preset = (id: string) => parseProfile(VOTE_PRESETS.find((p) => p.id === id)!.text);
  it("the presets: four methods with four winners, a majority cycle, and plurality electing the Condorcet loser", () => {
    const d = preset("disagree");
    expect([vPlurality(d), vBordaWinner(d), runoffWinner(d), vCondorcet(d)]).toEqual(["A", "B", "C", "D"]);
    expect(vBorda(d)).toEqual({ A: 22, B: 31, C: 19, D: 30 });
    expect(instantRunoff(d).map((r) => r.eliminated ?? r.winner)).toEqual(["B", "D", "C"]);
    const c = preset("cycle");
    expect(vCondorcet(c)).toBe(null);
    expect(majorityCycle(c)).toEqual(["A", "B", "C"]);
    const l = preset("loser");
    expect(vPlurality(l)).toBe("A");
    expect(condorcetLoser(l)).toBe("A");
    expect(vCondorcet(l)).toBe("B");
  });
  it("pairwise counts add up to the number of voters, Borda scores to n·m(m−1)/2, and a Condorcet winner is never in a cycle", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const p = randomProfile(4, 25, seed);
      const pw = vPairwise(p);
      for (const a of p.candidates) for (const b of p.candidates) if (a !== b) expect(pw[a][b] + pw[b][a]).toBe(vVoters(p));
      expect(Object.values(vBorda(p)).reduce((x, y) => x + y, 0)).toBe((25 * 4 * 3) / 2);
      const cw = vCondorcet(p);
      const cyc = majorityCycle(p);
      if (cw && cyc) expect(cyc).not.toContain(cw);
      // instant runoff's winner has a strict majority in the last round, or is the last one standing
      const last = instantRunoff(p).at(-1)!;
      expect(last.counts[last.winner!] * 2 > 25 || Object.keys(last.counts).length === 1).toBe(true);
    }
  });
  it("the random-election table", () => {
    expect(randomTable().map((r) => `${r.m}:${r.condorcet}/${r.plurality}/${r.borda}/${r.runoff}/${r.allAgree}/${r.allDiffer}`)).toEqual(["3:903/735/818/875/704/18", "4:853/588/747/791/578/37", "5:781/500/670/684/502/80"]);
  });
  it("parsing rejects ballots that do not rank the same candidates", () => {
    expect(() => parseProfile("2: A > B\n1: A > C")).toThrow(/same candidates/);
    expect(() => parseProfile("2: A > A > B")).toThrow(/twice/);
  });
});

describe("soft constraints and branch and bound", () => {
  const brute = (p: ReturnType<typeof examSchedule>) => {
    let best = Infinity;
    let count = 0;
    const n = p.names.length;
    const d = p.domain.length;
    for (let m = 0; m < d ** n; m++) {
      const a = Array.from({ length: n }, (_, i) => Math.floor(m / d ** i) % d);
      if (!softConsistent(p, a)) continue;
      count++;
      best = Math.min(best, totalCost(p, a));
    }
    return { best, count };
  };
  it("all three searches find the brute-force optimum of the exam schedule, and enumeration reaches every consistent schedule", () => {
    const p = examSchedule();
    const b = brute(p);
    for (const m of ["all", "bnb", "bound"] as const) {
      const r = branchAndBound(p, m);
      expect(r.bestCost).toBe(b.best);
      expect(totalCost(p, r.best!)).toBe(b.best);
      expect(softConsistent(p, r.best!)).toBe(true);
    }
    expect(branchAndBound(p, "all").solutions).toBe(b.count);
    expect([b.best, b.count]).toEqual([6, 480]);
    expect(["all", "bnb", "bound"].map((m) => branchAndBound(p, m as "all").nodes)).toEqual([1316, 380, 184]);
  });
  it("on random problems the bounded searches agree with enumeration and never generate more nodes", () => {
    for (let s = 1; s <= 15; s++) {
      const p = randomSoftCsp(7, 3, s);
      const b = brute(p);
      const r = ["all", "bnb", "bound"].map((m) => branchAndBound(p, m as "all", 0));
      for (const x of r) expect(x.bestCost).toBe(b.best);
      expect(r[1].nodes).toBeLessThanOrEqual(r[0].nodes);
      expect(r[2].nodes).toBeLessThanOrEqual(r[1].nodes);
    }
  });
  it("the recorded node table matches a fresh run", () => {
    expect(bnbTable()).toEqual(BNB_RECORDED);
  }, 180000);
});

describe("multi-attribute utility", () => {
  it("dominance: only the survey is dominated, and a dominated option never beats its dominator under any non-negative weights", () => {
    const dominated = PROJECTS.filter((o) => PROJECTS.some((p) => dominates(p, o))).map((o) => o.id);
    expect(dominated).toEqual(["survey"]);
    const rng = tdRng(9);
    const survey = PROJECTS.find((o) => o.id === "survey")!;
    for (let s = 0; s < 2000; s++) {
      const w = randomWeights(4, rng);
      for (const p of PROJECTS) if (dominates(p, survey)) expect(mautU(p, w)).toBeGreaterThan(mautU(survey, w));
    }
  });
  it("the tool is undominated but never strictly best: on a 1/60 grid its best margin is 0, a tie at (2/3, 1/3, 0, 0)", () => {
    const tool = PROJECTS.find((o) => o.id === "tool")!;
    const m = bestMargin(tool);
    expect(m.margin).toBeCloseTo(0, 9);
    m.at.forEach((x, i) => expect(x).toBeCloseTo([2 / 3, 1 / 3, 0, 0][i], 9));
    for (const id of ["theory", "benchmark", "replication"]) expect(bestMargin(PROJECTS.find((o) => o.id === id)!).margin).toBeGreaterThan(0);
  });
  it("the win table: shares sum to 1, the tool and the survey never win, and equal weights give the theory paper 6.5", () => {
    const rows = winTable();
    expect(rows.reduce((a, r) => a + r.wins, 0)).toBeCloseTo(1, 9);
    expect(rows.map((r) => `${r.id}:${r.wins}`)).toEqual(["theory:0.668", "benchmark:0.122", "replication:0.21", "tool:0", "survey:0"]);
    expect(rows.map((r) => r.equal)).toEqual([6.5, 5.5, 6, 6, 4.25]);
    expect(mautBest(mautNorm([1, 1, 1, 1])).id).toBe("theory");
  });
});

describe("consistency-based diagnosis", () => {
  const all: Observation[] = [];
  for (const s1 of ["up", "down"] as const) for (const s2 of ["up", "down"] as const) for (const l1 of ["lit", "dark", "unknown"] as const) for (const l2 of ["lit", "dark", "unknown"] as const) all.push({ s1, s2, l1, l2 });
  it("bottom-up conflict finding gives exactly the brute-force minimal conflicts for all 36 observations", () => {
    for (const o of all) {
      const bu = buConflicts(o).conflicts.map(toComponents).map((c) => c.join("+")).sort();
      expect(bu).toEqual(conflictsBrute(o).map((c) => c.join("+")).sort());
    }
  });
  it("every diagnosis hits every conflict, and no proper subset of a diagnosis does", () => {
    for (const o of all) {
      const cs = conflictsBrute(o);
      for (const d of diagnosesOf(cs)) {
        expect(cs.every((c) => c.some((x) => d.includes(x)))).toBe(true);
        for (const x of d) expect(cs.every((c) => c.some((y) => y !== x && d.includes(y)))).toBe(false);
      }
    }
    expect(COMPONENTS.length).toBe(5);
  });
  it("the table of cases", () => {
    expect(diagnosisTable().map((r) => `${r.id}:${r.conflicts.length}/${r.diagnoses.length}/${r.singles}`)).toEqual(["bothDark:2/5/1", "oneDark:1/3/3", "switchDown:1/3/3", "allWell:0/1/0", "unseen:1/3/3"]);
  });
});

describe("correlated equilibria", () => {
  it("in Chicken the thirds light is an equilibrium and the best one totals 10.5", () => {
    const thirds = normalizeDist([[0, 1], [1, 1]]);
    expect(ceChecks(CHICKEN, thirds).map((c) => c.slack)).toEqual([1 / 3, 1 / 3, 1 / 3, 1 / 3].map((v) => expect.closeTo(v, 12)));
    expect(expectedPayoffs(CHICKEN, thirds)).toEqual([expect.closeTo(5, 12), expect.closeTo(5, 12)]);
    const b = bestCe(CHICKEN);
    expect(b.total).toBeCloseTo(10.5, 12);
    expect(b.x.flat()).toEqual([0, 0.25, 0.25, 0.5].map((v) => expect.closeTo(v, 12)));
    expect(isCorrelatedEq(CHICKEN, [[0, 0], [0, 1]])).toBe(false);
  });
  it("every Nash equilibrium is a correlated equilibrium, every vertex satisfies the constraints, and no grid point beats the best vertex", () => {
    for (const { game } of CE_GAMES) {
      for (const e of mixedNashOf(game)) expect(isCorrelatedEq(game, productDist(e.p, e.q), 1e-9)).toBe(true);
      for (const v of ceVertices(game)) expect(isCorrelatedEq(game, v, 1e-9)).toBe(true);
      const best = bestCe(game).total;
      let gridBest = -Infinity;
      const N = 20;
      for (let a = 0; a <= N; a++)
        for (let b = 0; a + b <= N; b++)
          for (let c = 0; a + b + c <= N; c++) {
            const x = [[a / N, b / N], [c / N, (N - a - b - c) / N]];
            if (isCorrelatedEq(game, x, 1e-9)) gridBest = Math.max(gridBest, expectedPayoffs(game, x)[0] + expectedPayoffs(game, x)[1]);
          }
      expect(gridBest).toBeLessThanOrEqual(best + 1e-9);
      expect(gridBest).toBeGreaterThan(best - 0.5);
    }
  });
  it("the table and the seeded traffic light", () => {
    const fmt = (v: number) => String(Number(v.toFixed(2)));
    expect(ceTable().map((r) => `${r.id}:${r.bestPure === null ? "-" : fmt(r.bestPure)}/${fmt(r.bestNash)}/${fmt(r.bestCe)}/${r.vertices}`)).toEqual(["chicken:9/9.33/10.5/5", "intersection:1/1/1/5", "battle:3/3/3/5", "prisoners:2/2/2/1", "stag:8/8/8/5", "pennies:-/0/0/1"]);
    const d = drawRecommendations(CHICKEN, normalizeDist([[0, 1], [1, 1]]), 1000, 1);
    expect(d.counts).toEqual([0, 342, 344, 314]);
    expect(d.avg).toEqual([4.966, 4.976]);
  });
});

describe("genetic algorithm on n-queens", () => {
  it("roulette picks in proportion to fitness, crossover swaps tails, and the run keeps its elite and counts evaluations", () => {
    expect([0, 0.24, 0.25, 0.99].map((u) => roulette([1, 2, 1], u))).toEqual([0, 0, 1, 2]);
    expect(gaCross([1, 2, 3, 4], [5, 6, 7, 8], 1)).toEqual([[1, 6, 7, 8], [5, 2, 3, 4]]);
    const r = runGa(GA_DEFAULT, 1, 3000);
    expect(r.solvedAt).toBe(799);
    expect(gaFit(r.solution!)).toBe(28);
    for (let k = 0; k + 1 < r.generations.length; k++) {
      const g = r.generations[k],
        next = r.generations[k + 1];
      expect(next.pop.slice(0, 2)).toEqual(g.elite.map((i) => g.pop[i]));
      expect(next.best).toBeGreaterThanOrEqual(g.best);
      expect(next.fitness).toEqual(next.pop.map(gaFit));
    }
    const off = runGa({ ...GA_DEFAULT, crossover: false, pMutate: 0 }, 2, 200);
    for (const p of off.generations[0].pairings) expect(p.children).toEqual([off.generations[0].pop[p.a], off.generations[0].pop[p.b]].slice(0, p.children.length));
    expect(restartHillClimb(8, 1, 30000).solvedAt).not.toBeNull();
  });
  it("the recorded table matches a fresh computation", () => {
    expect(gaTable()).toEqual(GA_RECORDED);
  }, 120000);
});

describe("negation as failure", () => {
  it("parses, stratifies, rejects negative loops and derives the presets' conclusions", () => {
    const kb = (id: string) => nafParse(NAF_PRESETS.find((p) => p.id === id)!.clauses);
    expect(nafParse("a <- b & not c.")).toEqual([{ head: "a", pos: ["b"], neg: ["c"] }]);
    expect(() => nafParse("a <- B.")).toThrow();
    expect(nafRun(kb("birds"))!.derived).toEqual(["bird", "flies", "sparrow"]);
    expect(nafRun(kb("lights"))!.derived).toEqual(["lit_l1", "live_outside", "live_w1", "live_w2", "up_s1"]);
    expect(stratify(kb("lights"))).toEqual({ strata: expect.objectContaining({ dark_l1: 2, lit_l1: 1, live_w1: 1, tripped_cb1: 0 }) });
    expect(stratify(kb("loop"))).toEqual({ cycle: ["p", "q"] });
    expect(nafRun(kb("loop"))).toBeNull();
  });
  it("on small random stratified knowledge bases the result is the unique stable model", () => {
    // brute force: m is stable when m equals the least model of the reduct (clauses whose negated atoms are all false in m, with the negations dropped)
    const leastModel = (cl: { head: string; pos: string[] }[]) => {
      const m = new Set<string>();
      let ch = true;
      while (ch) {
        ch = false;
        for (const c of cl) if (!m.has(c.head) && c.pos.every((a) => m.has(a))) (m.add(c.head), (ch = true));
      }
      return m;
    };
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const letters = ["a", "b", "c", "d", "e"];
    let checked = 0;
    for (let trial = 0; trial < 300; trial++) {
      const kb = Array.from({ length: 2 + Math.floor(rnd() * 5) }, () => {
        const head = letters[Math.floor(rnd() * 5)];
        const lits = letters.filter(() => rnd() < 0.3);
        return { head, pos: lits.filter(() => rnd() < 0.5), neg: [] as string[] };
      }).map((c) => ({ ...c, neg: letters.filter((l) => !c.pos.includes(l) && rnd() < 0.15) }));
      const r = nafRun(kb);
      if (!r) continue;
      checked++;
      const atoms = nafAtoms(kb);
      const stable: string[][] = [];
      for (let mask = 0; mask < 1 << atoms.length; mask++) {
        const m = new Set(atoms.filter((_, i) => mask & (1 << i)));
        const lm = leastModel(kb.filter((c) => c.neg.every((a) => !m.has(a))));
        if (lm.size === m.size && [...m].every((a) => lm.has(a))) stable.push([...m].sort());
      }
      expect(stable).toEqual([r.derived]);
      expect(nafSatisfies(kb, new Set(r.derived))).toBe(true);
    }
    expect(checked).toBeGreaterThan(100);
  });
  it("the table of added facts", () => {
    expect(nafChangeTable().map((r) => `${r.preset}+${r.added}:${r.lost.join(",") || "-"}/${r.gained.join(",") || "-"}`)).toEqual([
      "birds+abnormal:flies/-",
      "birds+penguin:flies/abnormal",
      "lights+broken_l1:lit_l1/dark_l1",
      "lights+broken_s1:lit_l1,live_w2/dark_l1",
      "lights+tripped_cb1:lit_l1,live_w1,live_w2/dark_l1",
    ]);
  });
});

describe("reward shaping", () => {
  const g = shapeGridOf();
  it("potential-based terms telescope along any path, and the true-distance potential is the optimal value", () => {
    let s: ShapeCell = g.start,
      sum = 0,
      disc = 1;
    const moves = [2, 2, 1, 1, 1, 0, 3, 2, 2, 2, 2, 1, 1, 1, 0, 0, 0];
    for (const a of moves) {
      const s2 = shapeStep(g, s, a);
      sum += disc * shapeF(g, "manhattan", s, s2);
      disc *= SHAPE_GAMMA;
      s = s2;
    }
    expect(sum).toBeCloseTo(disc * shapePotential(g, "manhattan", s) - shapePotential(g, "manhattan", g.start), 12);
    // along a shortest path the true-distance shaping reward is 0
    expect(shapeF(g, "true", [6, 3], [5, 3])).toBeCloseTo(0, 12);
    expect(shapePotential(g, "true", g.start)).toBeCloseTo(SHAPE_GAMMA ** 11, 12);
    expect(shapeF(g, "naive", [1, 3], [1, 3])).toBe(0);
    expect(shapeF(g, "naive", [0, 3], [1, 3])).toBe(0.5);
  });
  it("runs are reproducible and the naive bonus learns a policy that never reaches the goal", () => {
    const r = runShaping(g, "true", 1);
    expect(r.optimalFrom).toBe(10);
    expect(runShaping(g, "true", 1).steps).toEqual(r.steps);
    expect(runShaping(g, "naive", 1).optimalFrom).toBeNull();
    const rec = runShaping(g, "manhattan", 1, 200, true);
    expect(rec.policies.at(-1)).toEqual(rec.Q.flatMap((row) => row.map((q) => shapeGreedy(q))));
  });
  it("the recorded table matches a fresh computation", () => {
    expect(shapingTable().map((r) => ({ ...r, first20: Number(r.first20.toFixed(1)) }))).toEqual(SHAPE_RECORDED);
  }, 120000);
});

describe("interventions", () => {
  it("in the Simpson preset conditioning and intervening disagree in sign, and enumeration on the cut network equals the adjustment formula", () => {
    const e = causal(SIMPSON);
    expect([e.seeTreated, e.seeUntreated, e.doTreated, e.doUntreated].map((x) => Number(x.toFixed(12)))).toEqual([0.5, 0.7, 0.65, 0.55]);
    expect(e.severeGivenTreated).toBeCloseTo(0.8, 12);
    for (const tt of [0, 1] as const) expect(adjustmentTerms(SIMPSON, tt).reduce((a, b) => a + b, 0)).toBeCloseTo(tt ? e.doTreated : e.doUntreated, 12);
    // cutting Z → T leaves Z at its prior
    expect(enumAsk(mutilated(SIMPSON, true), "Z", { T: true }).posterior).toBeCloseTo(SIMPSON.pz, 12);
    expect(enumAsk(causalNet(SIMPSON), "Z", { T: true }).posterior).toBeCloseTo(0.8, 12);
    const c = expectedCounts(SIMPSON);
    expect(c.flat().reduce((a, x) => a + x.patients, 0)).toBeCloseTo(1000, 9);
    expect((c[0][1].recovered + c[1][1].recovered) / (c[0][1].patients + c[1][1].patients)).toBeCloseTo(e.seeTreated, 12);
  });
  it("without confounding seeing equals doing, and the table falls by 0.05 per 0.1 of confounding", () => {
    const e = causal(withConfounding(0));
    expect(e.seeTreated - e.seeUntreated).toBeCloseTo(e.doTreated - e.doUntreated, 12);
    const rows = confoundTable();
    expect(rows.map((r) => [r.s, Number(r.see.toFixed(9)), Number(r.do.toFixed(9))])).toEqual([[0, 0.1, 0.1], [0.2, 0, 0.1], [0.4, -0.1, 0.1], [0.6, -0.2, 0.1], [0.8, -0.3, 0.1]]);
  });
});

describe("one-way sensitivity analysis", () => {
  it("moving a probability rescales the others, and each switch point is a tie between the two actions", () => {
    const p = sensProblem("investment");
    expect(withInput(p, { kind: "prob", state: 2 }, 0.3).probs.map((x) => Number(x.toFixed(12)))).toEqual([0.2625, 0.4375, 0.3]);
    for (const p2 of ["investment", "research", "medical"] as const) {
      const q = sensProblem(p2);
      const b = bestOf(evs(q));
      for (const r of sensitivityRows(q)) {
        if (!r.threshold) continue;
        const at = evs(withInput(q, r.ref, r.threshold.value));
        expect(at[r.threshold.to]).toBeCloseTo(at[b], 9);
        // no switch between the base and the switch point: check a fine grid
        const steps = 50;
        for (let k = 1; k < steps; k++) {
          const v = r.base + ((r.threshold.value - r.base) * k) / steps;
          expect(bestOf(evs(withInput(q, r.ref, v)))).toBe(b);
        }
      }
    }
  });
  it("the best value over a range is extreme at its ends, and the investment ranking", () => {
    const p = sensProblem("investment");
    for (const r of sensitivityRows(p)) {
      const bests = sensSweep(p, r.ref).map((s) => Math.max(...s.values));
      expect(Math.max(...bests)).toBeCloseTo(Math.max(r.atLow, r.atHigh), 9);
      expect(inputRange(p, r.ref)).toEqual(r.range);
    }
    const rows = sensitivityRows(p);
    expect(rows.slice(0, 3).map((r) => [r.ref, Number(r.swing.toFixed(2))])).toEqual([[{ kind: "prob", state: 2 }, 24.94], [{ kind: "prob", state: 0 }, 22.57], [{ kind: "outcome", action: 0, state: 1 }, 18.5]]);
    expect(sensTh(p, { kind: "prob", state: 2 })!.value).toBeCloseTo(0.269036, 5);
    expect(sensTh(p, { kind: "prob", state: 1 })).toBeNull();
  });
});

describe("stable matching", () => {
  it("runs deferred acceptance to the proposer-optimal stable matching and reads preference lists", () => {
    const cycle = parseMatching(MATCH_PRESETS[0].text);
    expect(cycle.receivers).toEqual(["X", "Y", "Z"]);
    const da = deferredAcceptance(cycle);
    expect(da.match).toEqual([0, 1, 2]);
    expect(da.proposals.map((p) => p.outcome)).toEqual(["accept", "accept", "accept"]);
    expect(stableMatchings(cycle)).toEqual([
      [0, 1, 2],
      [1, 2, 0],
      [2, 0, 1],
    ]);
    // receivers proposing get the receiver-optimal one: X–B, Y–C, Z–A
    expect(deferredAcceptance(flip(cycle)).match).toEqual([1, 2, 0]);
    const lie = parseMatching(MATCH_PRESETS[1].text);
    const run = deferredAcceptance(lie);
    expect(run.match).toEqual([1, 2, 0]); // A–Y, B–Z, C–X
    expect(run.proposals.map((p) => `${lie.proposers[p.proposer]}${lie.receivers[p.receiver]}:${p.outcome}`)).toEqual(["AY:accept", "BX:accept", "CX:replace", "BZ:accept"]);
    expect(run.proposals[2].displaced).toBe(1);
    expect(blockingPairs(lie, [0, 1, 2])).toEqual([
      [0, 1],
      [2, 1],
    ]);
    expect(formatMatching(parseMatching(formatMatching(lie)))).toBe(formatMatching(lie));
    expect(() => parseMatching("A: X Y\nB: X Y\nX: A B")).toThrow(/needs a list/);
    expect(() => parseMatching("A: X Y\nB: X X\nX: A B\nY: A B")).toThrow(/exactly once/);
    expect(() => parseMatching("A: X Y\nX: A\nY: A")).toThrow(/same number/);
  });

  it("is stable on random instances, never rewards a proposer's lie, and matches the recorded batch", () => {
    for (let s = 1; s <= 60; s++) {
      const m = randomInstance(4, s);
      const da = deferredAcceptance(m);
      expect(blockingPairs(m, da.match)).toEqual([]);
      const all = stableMatchings(m);
      // every proposer does at least as well as in any stable matching, every receiver at least as badly
      for (const other of all)
        for (let i = 0; i < 4; i++) {
          expect(proposerRank(m, da.match, i)).toBeLessThanOrEqual(proposerRank(m, other, i));
          expect(receiverRank(m, da.match, i)).toBeGreaterThanOrEqual(receiverRank(m, other, i));
        }
      // the order in which free proposers move does not change the result: run with the proposers listed in reverse
      const rev: MatchInstance = { proposers: [...m.proposers].reverse(), receivers: m.receivers, pPrefs: [...m.pPrefs].reverse(), rPrefs: m.rPrefs.map((l) => l.map((i) => 3 - i)) };
      expect(deferredAcceptance(rev).match.reverse()).toEqual(da.match);
    }
    const lie = parseMatching(MATCH_PRESETS[1].text);
    expect(bestMisreports(lie, "receiver").map((x) => [x.honestRank, x.bestRank])).toEqual([
      [2, 1],
      [2, 2],
      [3, 3],
    ]);
    expect(MATCH_BATCH_RECORDED.map((r) => matchingBatch(r.n, r.instances))).toEqual(MATCH_BATCH_RECORDED);
  }, 60000);
});

describe("abduction", () => {
  it("finds the minimal consistent explanations bottom-up, equal to a brute-force search", () => {
    const sw = (l1: LightObs, l2: LightObs, s1: "up" | "down" = "up", s2: "up" | "down" = "up"): Observation => ({ s1, s2, l1, l2 });
    const cases = [...DIAGNOSIS_CASES.map((c) => c.obs), sw("lit", "dark", "down"), sw("dark", "lit", "up", "down"), sw("unknown", "unknown"), sw("lit", "unknown", "down")];
    for (const o of cases) expect(explain(o).explanations).toEqual(explainBrute(o));
    const one = explain(sw("dark", "lit"));
    expect(one.explanations).toEqual([
      ["ok_cb1", "broken_s1", "ok_s2", "ok_l2"],
      ["ok_cb1", "ok_s2", "broken_l1", "ok_l2"],
    ]);
    expect(one.rejected).toEqual([["ok_cb1", "broken_cb1", "ok_s2", "ok_l2"]]);
    expect(explain(sw("dark", "dark")).explanations.map(brokenIn)).toEqual([["cb1"], ["l1", "l2"], ["s1", "l2"], ["s1", "s2"], ["s2", "l1"]]);
    // a switch that is down explains its dark light with no assumption at all
    expect(explain(sw("dark", "dark", "up", "down")).explanations).toEqual([["broken_cb1"], ["broken_l1"], ["broken_s1"]]);
    // a lit light behind a switch that is down cannot be explained
    expect(explain(sw("lit", "unknown", "down")).explanations).toEqual([]);
    expect(explain(sw("unknown", "unknown")).explanations).toEqual([[]]);
  });

  it("agrees with consistency-based diagnosis except when a working light is observed", () => {
    const rows = compareTable();
    expect(rows.map((r) => [r.id, r.agree])).toEqual([
      ["bothDark", true],
      ["oneDark", false],
      ["switchDown", true],
      ["allWell", true],
      ["unseen", true],
    ]);
    const one = rows.find((r) => r.id === "oneDark")!;
    expect(one.consistency).toEqual([["cb1"], ["s1"], ["l1"]]);
    expect(one.abductive).toEqual([["s1"], ["l1"]]);
  });
});

describe("Stackelberg commitment", () => {
  it("finds the optimal commitment exactly, matching a fine grid, and never below the best Nash payoff", () => {
    const table = stackelbergTable();
    expect(table.map((r) => [r.id, r.nash, r.pure.leader, r.mixed.leader, r.mixed.p].map((x) => (typeof x === "number" ? Math.round(x * 1e6) / 1e6 + 0 : x)))).toEqual([
      ["commit", 1, 2, 2.5, 0.5],
      ["security", -0.666667, -1, -0.6, 0.6],
      ["chicken", 7, 7, 7, 1],
      ["prisoners", 1, 1, 1, 0],
      ["pennies", 0, -1, 0, 0.5],
    ]);
    for (const { game } of STACKELBERG_GAMES) {
      const opt = optimalCommitment(game);
      let grid = -Infinity;
      for (let k = 0; k <= 20000; k++) grid = Math.max(grid, respond(game, k / 20000).leader);
      expect(opt.leader).toBeGreaterThanOrEqual(grid - 1e-9);
      expect(opt.leader).toBeGreaterThanOrEqual(bestNashLeader(game) - 1e-9);
      expect(followerBest(game, opt.p)).toContain(opt.response);
    }
    // random 2 × 3 games: breakpoints suffice, and commitment is never worse than any Nash equilibrium
    const rng = mulberry32(5);
    for (let s = 0; s < 200; s++) {
      const g = { name: "r", rowActions: ["a", "b"], colActions: ["x", "y", "z"], payoffs: [0, 1].map(() => [0, 1, 2].map(() => [Math.floor(rng() * 9), Math.floor(rng() * 9)] as [number, number])) };
      const opt = optimalCommitment(g);
      for (let k = 0; k <= 1000; k++) expect(respond(g, k / 1000).leader).toBeLessThanOrEqual(opt.leader + 1e-9);
      expect(opt.leader).toBeGreaterThanOrEqual(bestNashLeader(g) - 1e-9);
    }
  });

  it("breaks follower ties in the leader's favour and draws the curve through the breakpoints", () => {
    const g = STACKELBERG_GAMES[0].game;
    expect(breakpoints(g)).toEqual([0, 0.5, 1]);
    expect(followerBest(g, 0.5)).toEqual([0, 1]);
    expect(respond(g, 0.5)).toEqual({ response: 1, leader: 2.5, follower: 0.5 });
    expect(respond(g, 0.51).response).toBe(0);
    expect(respond(g, 0.51).leader).toBeCloseTo(0.51, 10);
    const curve = commitmentCurve(g);
    expect(curve.length).toBe(101);
    expect(curve.find((d) => d.p === 0.5)!.leader).toBe(2.5);
    expect(commitmentCurve(STACKELBERG_GAMES[1].game).some((d) => d.p === 0.6)).toBe(true);
  });
});

describe("cooperative games: Shapley value and core", () => {
  it("averages marginal contributions over every order, agrees with the subset formula and satisfies the axioms", () => {
    expect(permutations(4)).toHaveLength(24);
    for (const f of Object.values(COOP_GAMES)) {
      const g = f();
      const n = g.players.length;
      const sh = shapley(g);
      const total = g.v[(1 << n) - 1];
      sh.forEach((x, i) => expect(x).toBeCloseTo(shapleyFormula(g)[i], 12));
      expect(sh.reduce((a, b) => a + b, 0)).toBeCloseTo(total, 12); // efficiency
      // in every order the marginals add up to the grand coalition's worth
      for (const r of orderRows(g)) expect(r.marginal.reduce((a, b) => a + b, 0)).toBeCloseTo(total, 12);
      // symmetric players get the same; a null player gets nothing
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          let sym = true;
          for (let m = 0; m < 1 << n; m++) if (!((m >> i) & 1) && !((m >> j) & 1) && g.v[m | (1 << i)] !== g.v[m | (1 << j)]) sym = false;
          if (sym) expect(sh[i]).toBeCloseTo(sh[j], 12);
        }
    }
    const withNull = makeGame(["A", "B", "N"], (s) => (s.includes(0) && s.includes(1) ? 6 : 0), "profit", [1, 1, 1]);
    expect(shapley(withNull)).toEqual([3, 3, 0]);
    // additivity: the value of a sum of games is the sum of the values
    const a = COOP_GAMES.glove(), b = COOP_GAMES.majority();
    const sum = { ...a, v: a.v.map((x, m) => x + b.v[m]) };
    shapley(sum).forEach((x, i) => expect(x).toBeCloseTo(shapley(a)[i] + shapley(b)[i], 12));
  });

  it("finds the glove market's and vote's core outside the Shapley value, an empty core for majority, and the airport's Shapley value inside", () => {
    const glove = COOP_GAMES.glove();
    expect(shapley(glove).map((x) => Math.round(x * 6))).toEqual([4, 1, 1]);
    expect(coreObjection(glove, [1, 0, 0])).toBeNull();
    expect(coreObjection(glove, [0.9, 0.1, 0])).toEqual({ mask: 0b101, gets: 0.9, worth: 1 });
    expect(shapley(COOP_GAMES.voting())).toEqual(shapley(glove));
    expect(shapley(COOP_GAMES.airport()).map((x) => Math.round(x * 6))).toEqual([2, 5, 11]);
    expect(balancedValue(COOP_GAMES.majority())).toEqual({ value: 1.5, grand: 1 });
    expect(coreEmpty(COOP_GAMES.majority())).toBe(true);
    expect(COOP_GAMES.majority().v.length).toBe(8);
    // airport costs are submodular (concave), so its Shapley value is in the core
    const ap = COOP_GAMES.airport();
    for (let s = 0; s < 8; s++) for (let t = 0; t < 8; t++) expect(ap.v[s | t] + ap.v[s & t]).toBeLessThanOrEqual(ap.v[s] + ap.v[t]);
    const fmt = (xs: number[]) => xs.map((x) => +x.toFixed(4)).join(",");
    expect(coopTable().map((r) => `${r.key}:${fmt(r.shapley)}|${fmt(r.equal)}|${fmt(r.bySize)}|${+r.shapleyInCore}${+r.equalInCore}${+r.bySizeInCore}|${+r.coreEmpty}`)).toEqual([
      "glove:0.6667,0.1667,0.1667|0.3333,0.3333,0.3333|0.3333,0.3333,0.3333|000|0",
      "airport:0.3333,0.8333,1.8333|1,1,1|0.5,1,1.5|111|0",
      "voting:0.6667,0.1667,0.1667|0.3333,0.3333,0.3333|0.5,0.49,0.01|000|0",
      "majority:0.3333,0.3333,0.3333|0.3333,0.3333,0.3333|0.3333,0.3333,0.3333|000|1",
      "gloves4:0.5,0.5,0.5,0.5|0.5,0.5,0.5,0.5|0.5,0.5,0.5,0.5|111|0",
    ]);
  });
});

describe("decisions without probabilities", () => {
  it("computes the five rules, the regret table and the Hurwicz switch points exactly", () => {
    const inv = IGNORANCE_PROBLEMS.investment;
    expect(regretTable(inv)).toEqual([
      [0, 0, 90],
      [80, 5, 0],
      [110, 20, 0],
    ]);
    expect(ruleScores(inv, "regret")).toEqual([-90, -80, -110]);
    expect(ruleChoice(inv, "maximin")).toEqual([1, 2]);
    expect(ruleChoice(inv, "hurwicz", 0)).toEqual(ruleChoice(inv, "maximin"));
    expect(ruleChoice(inv, "hurwicz", 1)).toEqual(ruleChoice(inv, "maximax"));
    const segs = hurwiczSegments(inv);
    expect(segs.map((s) => s.action)).toEqual([1, 0]);
    expect(segs[1].from).toBeCloseTo(9 / 17, 12);
    // the segments agree with a fine scan of α, away from the switch points
    for (const p of Object.values(IGNORANCE_PROBLEMS)) {
      const ss = hurwiczSegments(p);
      expect(ss[0].from).toBe(0);
      expect(ss.at(-1)!.to).toBe(1);
      for (let k = 0; k <= 1000; k++) {
        const a = k / 1000;
        const seg = ss.find((s) => a > s.from + 1e-6 && a < s.to - 1e-6);
        if (seg) expect(ruleChoice(p, "hurwicz", a)).toEqual([seg.action]);
      }
      const curve = hurwiczCurve(p, 11);
      expect(curve[5].alpha).toBe(0.5);
      p.actions.forEach((name, i) => expect(curve[5][name]).toBeCloseTo(ruleScores(p, "hurwicz", 0.5)[i], 12));
    }
    // Laplace counts a state twice when it is split; maximin does not notice
    const split: IgnoranceProblem = { ...inv, states: [...inv.states, "Recession again"], outcomes: inv.outcomes.map((r) => [...r, r[2]]) };
    expect(ruleChoice(inv, "laplace")).toEqual([1]);
    expect(ruleScores(split, "laplace")[0]).toBeLessThan(ruleScores(inv, "laplace")[0]);
    expect(ruleChoice(split, "maximin")).toEqual(ruleChoice(inv, "maximin"));
  });

  it("shows minimax regret changing its choice between A and B when an unchosen plan is added", () => {
    expect(ruleChoice(IGNORANCE_PROBLEMS.twoPlans, "regret")).toEqual([0]);
    expect(ruleChoice(IGNORANCE_PROBLEMS.threePlans, "regret")).toEqual([1]);
    expect(ruleScores(IGNORANCE_PROBLEMS.threePlans, "regret")).toEqual([-10, -6, -8]);
    // maximin, maximax and Hurwicz rank A against B the same with or without C
    for (const r of ["maximin", "maximax", "hurwicz", "laplace"] as const) {
      const two = ruleScores(IGNORANCE_PROBLEMS.twoPlans, r),
        three = ruleScores(IGNORANCE_PROBLEMS.threePlans, r);
      expect(Math.sign(three[0] - three[1])).toBe(Math.sign(two[0] - two[1]));
    }
    expect(ignoranceTable().map((r) => `${r.key}:${IGNORANCE_RULES.map((x) => r.choice[x].join("=")).join(",")}|${r.switches.map((s) => s.toFixed(4)).join(",")}`)).toEqual([
      "investment:1=2,0,1,1,1|0.5294",
      "research:1,0,0,0,0|0.3000",
      "information:1,0,0,0,0|0.4000",
      "medical:0,0,0,0,0|",
      "twoPlans:1,0,0,0,0|0.3333",
      "threePlans:1,2,2,1,2|0.2500",
    ]);
  });
});

describe("Q-learning with linear features", () => {
  it("indicator features per cell reproduce tabular Q-learning, and every update moves q̂(s, a) by exactly α δ", () => {
    for (const key of ["open", "wall"] as const) {
      const m = approxMdp(approxGrid(key));
      const rng = approxRng(3);
      const Q = emptyQ(m);
      const ws = Object.fromEntries(FEATURE_KEYS.map((f) => [f, zeroWeights(m, f)]));
      let [r, c] = [0, 0];
      for (let k = 0; k < 3000; k++) {
        const a = GRID_ACTIONS[Math.floor(rng() * 4)];
        const o = sampleTransition(m, r, c, a, rng);
        const done = m.cells[o.r][o.c].terminal;
        const tab = qUpdate(Q, [r, c], a, o.reward, [o.r, o.c], done, 0.5, 1);
        for (const f of FEATURE_KEYS) {
          const st = semiGradientUpdate(ws[f], features(m, f, r, c), a, o.reward, done ? null : features(m, f, o.r, o.c), 0.5, 1);
          expect(st.qAfter - st.qBefore).toBeCloseTo(0.5 * st.delta, 9);
          if (f === "table") {
            expect(st.qBefore).toBeCloseTo(tab.oldQ, 9);
            expect(st.qAfter).toBeCloseTo(tab.newQ, 9);
          }
        }
        [r, c] = done ? [0, 0] : [o.r, o.c];
      }
      // the table's weights equal the Q-table everywhere
      for (const cell of Object.keys(Q)) {
        const [rr, cc] = cell.split(",").map(Number);
        for (const a of GRID_ACTIONS) expect(qHat(ws.table, features(m, "table", rr, cc), a)).toBeCloseTo(Q[cell][a], 9);
      }
    }
  });
  it("rows + columns can hold the open room's true values exactly, but not the wall room's", () => {
    const qStar = (key: "open" | "wall") => {
      const m = approxMdp(approxGrid(key));
      // distances to the goal by breadth-first search backwards over the deterministic moves
      const d: number[][] = m.cells.map((row) => row.map(() => Infinity));
      const goal = m.cells.flatMap((row, r) => row.map((cell, c) => (cell.terminal ? [r, c] : null))).find((x) => x)!;
      d[goal[0]][goal[1]] = 0;
      for (let changed = true; changed; ) {
        changed = false;
        for (let r = 0; r < m.rows; r++)
          for (let c = 0; c < m.cols; c++)
            if (!m.cells[r][c].wall && !m.cells[r][c].terminal)
              for (const a of GRID_ACTIONS) {
                const o = sampleTransition(m, r, c, a, () => 0);
                if (d[o.r][o.c] + 1 < d[r][c]) {
                  d[r][c] = d[o.r][o.c] + 1;
                  changed = true;
                }
              }
      }
      return { m, q: (r: number, c: number, a: (typeof GRID_ACTIONS)[number]) => {
        const o = sampleTransition(m, r, c, a, () => 0);
        return -1 - d[o.r][o.c];
      } };
    };
    // a function of (row, col) is a row part plus a column part exactly when every 2×2 rectangle of cells satisfies f(r1,c1) + f(r2,c2) = f(r1,c2) + f(r2,c1)
    const separable = (key: "open" | "wall") => {
      const { m, q } = qStar(key);
      const ok = (r: number, c: number) => !m.cells[r][c].wall && !m.cells[r][c].terminal;
      for (const a of GRID_ACTIONS)
        for (let r1 = 0; r1 < m.rows; r1++)
          for (let r2 = r1 + 1; r2 < m.rows; r2++)
            for (let c1 = 0; c1 < m.cols; c1++)
              for (let c2 = c1 + 1; c2 < m.cols; c2++)
                if (ok(r1, c1) && ok(r1, c2) && ok(r2, c1) && ok(r2, c2) && q(r1, c1, a) + q(r2, c2, a) !== q(r1, c2, a) + q(r2, c1, a)) return false;
      return true;
    };
    expect(separable("open")).toBe(true);
    expect(separable("wall")).toBe(false);
  });
  it("the recorded table", () => {
    expect(approxTable().map((r) => `${r.grid}-${r.features}:${r.weights}|${r.optimal.join("/")}|${r.meanReturn.map((x) => x.toFixed(1)).join("/")}|${r.arrivals.toFixed(1)}|${r.flips.toFixed(1)}`)).toEqual([
      "open-table:140|0/1/1/8/10/10|-50.0/-46.0/-42.2/-18.0/-10.0/-10.0|499.8|0.2",
      "open-rowcol:48|3/10/10/10/10/10|-38.0/-10.0/-10.0/-10.0/-10.0/-10.0|499.8|0.0",
      "open-coords:12|0/0/0/0/0/0|-50.0/-50.0/-50.0/-50.0/-50.0/-50.0|0.0|0.0",
      "wall-table:140|0/0/1/8/10/10|-50.0/-50.0/-46.4/-21.2/-14.0/-14.0|500.0|0.0",
      "wall-rowcol:48|0/6/6/7/6/7|-50.0/-28.4/-28.4/-24.8/-28.4/-24.8|499.8|36.4",
      "wall-coords:12|0/0/0/0/0/0|-50.0/-50.0/-50.0/-50.0/-50.0/-50.0|0.0|0.0",
    ]);
    const coords = approxQLearning(approxGrid("open"), "coords", 500, 1);
    expect(coords.steps.every((k) => k === 200)).toBe(true);
  }, 60000);
});
