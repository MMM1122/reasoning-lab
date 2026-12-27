import { describe, expect, it } from "vitest";
import { MDP_PRESETS, parseGrid, policyIteration, presetMDP, qValue, valueIteration, policyEvaluation, greedyPolicy, valueIterationInPlace, modifiedPolicyIteration, sweepCosts, bellmanResidual, prioritizedValueIteration, finiteHorizon } from "@/lib/algorithms/mdp";
import { cheapestKind } from "@/labs/mdp/SweepCosts";
import { rtdp, rtdpGrid, rtdpInitValues, rtdpOptimal, rtdpStates, rtdpSummary, rtdpTable, settledIndex, RTDP_KEYS, RTDP_STEP_CAP } from "@/lib/algorithms/rtdp";
import { armPosterior, selectArm, THOMPSON_PRIOR_SD } from "@/lib/algorithms/rl";
import { averageRegret, THOMPSON_RECORDED } from "@/labs/reinforcement/ThompsonView";
import { LAMBDA_COLLAPSE_RECORDED } from "@/labs/reinforcement/TraceLab";
import { mulberry32 } from "@/lib/random/rng";
import { emptyQ, qLearning, qUpdate, runBandit, sarsa, sarsaUpdate, cliffComparison, greedyPath, expectedSarsa, expectedSarsaUpdate, epsilonAt, cliffSweep, nStepSarsa, cliffNStep, cliffGrid, CLIFF, maxBiasExperiment, MAX_BIAS, dynaQ, cliffDyna, MAX_BIAS_ACTIONS, shortcutExperiment, DYNA_PLUS_KAPPA, prioritizedSweeping, sweepingComparison, SHORTCUT_MAZE, blockingExperiment, kappaSweep, slipperyModels, optimisticModels, slipperyCurves, slipperyStart, exploreRow, exploreSummary, slipperyTruth, qGreedyPolicy, sarsaLambda, lambdaSweep, LAMBDA_CURVE_EPISODES } from "@/lib/algorithms/rl";

describe("MDP", () => {
  it("finite horizon: V_k is value iteration's k-th iterate, the policy depends on the steps left, and it settles on the infinite-horizon one", () => {
    const m = presetMDP("shortVsLong");
    const fh = finiteHorizon(m, 30);
    const vi = valueIteration(m, 0, 30);
    fh.steps.forEach((s, i) => expect(s.V).toEqual(vi[i + 1].V));
    // two cells east of S: nothing in reach with 1 step, west to S for 2 to 5, east to L from 6 on
    const at = (k: number) => fh.steps[k - 1].policy[0][2];
    expect([1, 2, 3, 4, 5, 6, 7, 10].map(at)).toEqual([null, "W", "W", "W", "W", "E", "E", "E"]);
    expect(fh.infinite[0][2]).toBe("E");
    expect(fh.steps.map((s) => s.differ).slice(0, 9)).toEqual([23, 18, 13, 8, 4, 2, 1, 1, 0]);
    expect(fh.settledAt).toBe(9);
    const settled = Object.keys(MDP_PRESETS).map((p) => finiteHorizon(presetMDP(p as keyof typeof MDP_PRESETS), 30).settledAt);
    expect(settled).toEqual([5, 9, 9, 15, 4, 12]);
    // the count can rise again before it settles (safe detour, 5 → 6 steps left)
    const sd = finiteHorizon(presetMDP("safeDetour"), 30).steps.map((s) => s.differ);
    expect(sd[5]).toBeGreaterThan(sd[4]);
  });
  it("value iteration converges and agrees with policy iteration", () => {
    const m = presetMDP("classic");
    const vi = valueIteration(m, 1e-9, 2000);
    expect(vi.at(-1)!.delta).toBeLessThan(1e-9);
    const pi = policyIteration(m);
    const Vp = pi.at(-1)!.V;
    for (let r = 0; r < m.rows; r++) for (let c = 0; c < m.cols; c++) expect(vi.at(-1)!.V[r][c]).toBeCloseTo(Vp[r][c], 5);
  });
  it("deterministic corridor matches the closed form", () => {
    // A . . G with reward 1 on entering G, γ=0.9, no step cost → V(s) = γ^(d-1)
    const m = parseGrid(["...G"], { G: 1 }, { gamma: 0.9, pIntended: 1, stepReward: 0 });
    const V = valueIteration(m, 1e-12).at(-1)!.V;
    expect(V[0][2]).toBeCloseTo(1, 10);
    expect(V[0][1]).toBeCloseTo(0.9, 10);
    expect(V[0][0]).toBeCloseTo(0.81, 10);
    expect(V[0][3]).toBe(0); // terminal value is zero by convention
  });
  it("Bellman optimality holds at convergence", () => {
    const m = presetMDP("stochastic");
    const V = valueIteration(m, 1e-10, 5000).at(-1)!.V;
    const pol = greedyPolicy(m, V);
    const ev = policyEvaluation(m, pol, 1e-10, 5000).V;
    for (let r = 0; r < m.rows; r++) for (let c = 0; c < m.cols; c++) if (pol[r][c]) expect(ev[r][c]).toBeCloseTo(V[r][c], 6);
    expect(qValue(m, V, 2, 0, pol[2][0]!)).toBeCloseTo(V[2][0], 8);
  });
  it("discount factor changes the optimal choice", () => {
    const low = presetMDP("discount");
    const pLow = valueIteration({ ...low, gamma: 0.3 }, 1e-10).at(-1)!.policy[0][1];
    const pHigh = valueIteration({ ...low, gamma: 0.95 }, 1e-10).at(-1)!.policy[0][1];
    expect(pLow).toBe("W");
    expect(pHigh).toBe("E");
  });
});

describe("Reinforcement learning", () => {
  it("SARSA(λ): λ = 0 is one-step SARSA, traces speed up learning on the cliff, and accumulating traces with a large α collapse", () => {
    const m = cliffGrid();
    const cfg = { alpha: 0.5, gamma: 1, epsilon: 0.1, episodes: 200, maxStepsPerEpisode: 200, start: CLIFF.start, seed: 3 };
    expect(sarsaLambda(m, cfg, 0).Q).toEqual(sarsa(m, cfg).Q);
    expect(sarsaLambda(m, cfg, 0, "accumulating").Q).toEqual(sarsa(m, cfg).Q);
    const f = (x: number) => (Math.round(x * 10) / 10).toFixed(1);
    const pin = (rows: ReturnType<typeof lambdaSweep>) => rows.map((r) => `${r.lambda}:${Number.isFinite(r.median) ? r.median : "never"}|${r.reached}|${f(r.first50)}|${f(r.last100)}|${f(r.falls)}`).join(";");
    const rep = lambdaSweep("replacing", 0.5);
    expect(pin(rep)).toBe("0:46.5|10|-56.0|-20.0|35.9;0.5:36|10|-51.7|-20.0|30.4;0.8:34|10|-51.5|-19.1|31.3;0.9:31|10|-55.3|-25.0|37.8;0.95:34.5|10|-57.5|-26.9|47.3");
    expect(rep[0].curve).toHaveLength(LAMBDA_CURVE_EPISODES);
    const acc = lambdaSweep("accumulating", 0.5);
    expect(pin(acc)).toBe("0:46.5|10|-56.0|-20.0|35.9;0.5:32|10|-47.3|-18.0|28.5;0.8:29|10|-48.3|-23.0|31.0;0.9:35|10|-58.7|-27.9|87.9;0.95:never|2|-96.6|-96.4|456.7");
    expect({ falls: Number(f(acc[4].falls)), reached: acc[4].reached }).toEqual(LAMBDA_COLLAPSE_RECORDED);
  }, 60000);
  it("Q-learning uses no bootstrap on terminal transitions", () => {
    const m = parseGrid([".G"], { G: 1 }, { gamma: 0.9, pIntended: 1 });
    const Q = emptyQ(m);
    Q["0,1"] = { N: 100, E: 100, S: 100, W: 100 }; // garbage at terminal must be ignored
    const t = qUpdate(Q, [0, 0], "E", 1, [0, 1], true, 0.5, 0.9);
    expect(t.target).toBe(1);
    expect(Q["0,0"].E).toBeCloseTo(0.5);
    const t2 = qUpdate(Q, [0, 0], "W", 0, [0, 0], false, 0.5, 0.9);
    expect(t2.target).toBeCloseTo(0.9 * 0.5);
  });
  it("Q-learning learns the optimal greedy policy on a small deterministic grid", () => {
    const m = parseGrid(["...G", "...."], { G: 1 }, { gamma: 0.9, pIntended: 1, stepReward: 0 });
    const res = qLearning(m, { alpha: 0.5, gamma: 0.9, epsilon: 0.3, episodes: 500, maxStepsPerEpisode: 100, start: [1, 0], seed: 3 });
    expect(res.Q["0,2"].E).toBeCloseTo(1, 2);
    expect(res.Q["0,1"].E).toBeCloseTo(0.9, 2);
  });
  it("SARSA's update bootstraps from the action it takes next, and not at a terminal transition", () => {
    const m = parseGrid(["..G"], { G: 10 }, { gamma: 0.9, pIntended: 1, stepReward: 0 });
    const Q = emptyQ(m);
    Q["0,1"] = { N: 4, E: 8, S: 0, W: 2 };
    // Q-learning would use max = 8; SARSA uses the action it chose, W = 2
    const t = sarsaUpdate(Q, [0, 0], "E", 0, [0, 1], "W", false, 0.5, 0.9);
    expect([t.target, t.newQ]).toEqual([0.9 * 2, 0.5 * 0.9 * 2]);
    const end = sarsaUpdate(Q, [0, 1], "E", 10, [0, 2], "E", true, 0.5, 0.9);
    expect([end.target, end.newQ]).toEqual([10, 8 + 0.5 * (10 - 8)]);
    // with no exploration SARSA and Q-learning take the same actions and learn the same table
    const cfg = { alpha: 0.5, gamma: 0.9, epsilon: 0, episodes: 30, maxStepsPerEpisode: 50, start: [0, 0] as [number, number], seed: 3 };
    const a = qLearning(m, cfg), b = sarsa(m, cfg);
    expect(b.episodes.map((e) => e.steps)).toEqual(a.episodes.map((e) => e.steps));
  });
  it("on the cliff, Q-learning learns the edge path and falls more; SARSA learns a safer path and earns more while exploring", () => {
    const { m, q, sarsa: s } = cliffComparison(1, 500, 0.1, 0.5);
    expect([Math.round(q.avgLast * 10) / 10, q.falls, q.path.length - 1]).toEqual([-27.3, 90, 9]);
    expect([Math.round(s.avgLast * 10) / 10, s.falls, s.path.length - 1]).toEqual([-17.3, 31, 13]);
    // Q-learning's path stays next to the cliff (row 2), SARSA's climbs higher
    expect(Math.min(...q.path.map(([r]) => r))).toBe(2);
    expect(Math.min(...s.path.map(([r]) => r))).toBeLessThan(2);
    for (const run of [q, s]) expect(m.cells[run.path.at(-1)![0]][run.path.at(-1)![1]].reward).toBe(0);
    expect(q.curve).toHaveLength(500);
    // the same pattern on other seeds
    for (const seed of [2, 3]) {
      const c = cliffComparison(seed, 500, 0.1, 0.5);
      expect(c.sarsa.avgLast).toBeGreaterThan(c.q.avgLast);
      expect(c.q.path.length).toBeLessThan(c.sarsa.path.length);
    }
    expect(greedyPath(m, emptyQ(m), [3, 0]).length).toBeGreaterThan(1);
  });
  it("Expected SARSA's target averages Q(s',·) over the ε-greedy policy, and equals Q-learning's at ε = 0", () => {
    const m = parseGrid(["..G"], { G: 10 }, { gamma: 0.9, pIntended: 1, stepReward: 0 });
    const Q = emptyQ(m);
    Q["0,1"] = { N: 4, E: 8, S: 0, W: 2 };
    // ε = 0.2: the greedy E has probability 0.8 + 0.05, each other action 0.05; mean Q = 3.5
    const t = expectedSarsaUpdate(Q, [0, 0], "E", 0, [0, 1], false, 0.5, 0.9, 0.2);
    expect(t.target).toBeCloseTo(0.9 * (0.85 * 8 + 0.05 * (4 + 0 + 2)), 12);
    expect(t.target).toBeCloseTo(0.9 * (0.8 * 8 + 0.2 * 3.5), 12);
    const end = expectedSarsaUpdate(Q, [0, 1], "E", 10, [0, 2], true, 0.5, 0.9, 0.2);
    expect(end.target).toBe(10);
    const cfg = { alpha: 0.5, gamma: 0.9, epsilon: 0, episodes: 30, maxStepsPerEpisode: 50, start: [0, 0] as [number, number], seed: 3 };
    expect(expectedSarsa(m, cfg).Q).toEqual(qLearning(m, cfg).Q);
  });
  it("ε can fall in a straight line to 0, and Q-learning's runs are unchanged without it", () => {
    [0.2, 0.15, 0].forEach((want, k) => expect(epsilonAt({ epsilon: 0.2, episodes: 5, epsilonDecay: true }, [0, 1, 4][k])).toBeCloseTo(want, 12));
    expect(epsilonAt({ epsilon: 0.2, episodes: 5 }, 4)).toBe(0.2);
    const m = parseGrid(["...", ".#G"], { G: 1 }, { gamma: 0.9, pIntended: 0.8, stepReward: -0.04 });
    const cfg = { alpha: 0.3, gamma: 0.9, epsilon: 0.2, episodes: 40, maxStepsPerEpisode: 60, start: [0, 0] as [number, number], seed: 11 };
    expect(qLearning(m, { ...cfg, epsilonDecay: false }).Q).toEqual(qLearning(m, cfg).Q);
    expect(qLearning(m, { ...cfg, epsilonDecay: true }).Q).not.toEqual(qLearning(m, cfg).Q);
  });
  it("on the cliff, Expected SARSA keeps a middle path, the sweep over ε ranks Q-learning last, and with ε falling to 0 SARSA keeps its long path", () => {
    const f = (x: number) => Math.round(x * 10) / 10;
    const base = cliffComparison(1, 500, 0.1, 0.5);
    expect([f(base.expected.avgLast), base.expected.falls, base.expected.path.length - 1]).toEqual([-20.5, 29, 11]);
    const sweep = cliffSweep(1);
    expect(sweep.map((r) => [r.epsilon, f(r.q), f(r.sarsa), f(r.expected)])).toEqual([
      [0, -9, -9, -9],
      [0.05, -16.2, -15.6, -14.3],
      [0.1, -27.3, -17.3, -20.5],
      [0.2, -39.7, -36.7, -20.5],
    ]);
    // Q-learning is last at every ε > 0, on three seeds
    for (const seed of [1, 2, 3]) for (const r of cliffSweep(seed).slice(1)) expect(r.q).toBeLessThan(Math.min(r.sarsa, r.expected));
    const d = cliffComparison(1, 500, 0.1, 0.5, true);
    expect([d.q, d.sarsa, d.expected].map((r) => [f(r.avgLast), r.falls, r.path.length - 1])).toEqual([
      [-10.1, 43, 9],
      [-13.2, 25, 13],
      [-11.2, 16, 11],
    ]);
  });
  it("n-step SARSA sums n rewards before bootstrapping, matches SARSA at n = 1, and stops at a terminal state", () => {
    // a corridor with a reward of 10 at the end: one episode of n = 3 reaches back three cells at once
    const m = parseGrid(["...G"], { G: 10 }, { gamma: 0.5, pIntended: 1, stepReward: 0 });
    const cfg = { alpha: 1, gamma: 0.5, epsilon: 0, episodes: 1, maxStepsPerEpisode: 20, start: [0, 0] as [number, number], seed: 1 };
    const one = nStepSarsa(m, cfg, 3);
    expect(one.episodes[0].reachedTerminal).toBe(true);
    // updates come in time order; the last three see the +10 within their 3 steps, and none bootstraps past the terminal:
    // 0 + 0.5·0 + 0.25·10, then 0 + 0.5·10, then 10
    expect(one.lastTransitions.slice(-3).map((t) => t.target)).toEqual([2.5, 5, 10]);
    expect(one.lastTransitions).toHaveLength(one.episodes[0].steps);
    // with n = 1 it is SARSA, update for update
    const g = cliffGrid();
    const c = { alpha: 0.5, gamma: 1, epsilon: 0.1, episodes: 300, maxStepsPerEpisode: 200, start: CLIFF.start, seed: 4 };
    expect(nStepSarsa(g, c, 1).Q).toEqual(sarsa(g, c).Q);
    expect(nStepSarsa(g, c, 1).episodes.map((e) => e.totalReward)).toEqual(sarsa(g, c).episodes.map((e) => e.totalReward));
  });
  it("on the cliff, two-step SARSA learns fastest early on three seeds, and longer lookahead is not better", () => {
    const f = (x: number) => Math.round(x * 10) / 10;
    expect(cliffNStep(1).map(({ n, run }) => [n, f(run.avgFirst), f(run.avgLast), run.falls])).toEqual([
      [1, -55, -17.3, 31],
      [2, -46.3, -21.9, 38],
      [4, -60.9, -41.4, 51],
      [8, -106.8, -20.8, 52],
    ]);
    for (const seed of [1, 2, 3]) {
      const rows = cliffNStep(seed);
      const best = rows.reduce((a, b) => (b.run.avgFirst > a.run.avgFirst ? b : a));
      expect(best.n).toBe(2);
      expect(rows[3].run.avgFirst).toBeLessThan(rows[0].run.avgFirst);
    }
  });
  it("the value grids: Q-learning's values along the edge count the steps left, SARSA's are lower over most of that row", () => {
    const { q, sarsa: s } = cliffComparison(1, 500, 0.1, 0.5);
    const best = (Q: Record<string, Record<string, number>>, c: number) => Math.round(Math.max(...Object.values(Q[`2,${c}`])));
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((c) => best(q.Q, c))).toEqual([-8, -7, -6, -5, -4, -3, -2, -1]);
    const lower = [0, 1, 2, 3, 4, 5, 6, 7].filter((c) => best(s.Q, c) < best(q.Q, c)).length;
    expect(lower).toBe(6);
  });
  it("the replay holds every update of the last episode, in order, each one chaining into the next state", () => {
    const { m, q, sarsa: s, expected } = cliffComparison(1, 500, 0.1, 0.5);
    for (const run of [q, s, expected]) {
      expect(run.last.length).toBeGreaterThan(0);
      expect(run.last[0].s).toEqual(CLIFF.start);
      for (let i = 1; i < run.last.length; i++) expect(run.last[i].s).toEqual(run.last[i - 1].s2);
      // each update moves halfway to its target (α = 0.5); the last one ends the episode with r alone
      for (const u of run.last) expect(u.newQ).toBeCloseTo(u.oldQ + 0.5 * (u.target - u.oldQ), 12);
      const end = run.last.at(-1)!;
      expect(end.terminal).toBe(true);
      expect(end.target).toBe(end.r);
      expect(m.cells[end.s2[0]][end.s2[1]].terminal).toBe(true);
    }
  });
  it("maximisation bias: Q-learning goes left from A far more often than Double Q-learning, and its estimate of A-left sits higher", () => {
    const pct = (x: number) => Math.round(x * 1000) / 10;
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const r = maxBiasExperiment(MAX_BIAS);
    expect([pct(Math.max(...r.leftQ)), pct(Math.max(...r.leftDouble))]).toEqual([94.7, 51.1]);
    expect([pct(mean(r.leftQ.slice(-50))), pct(mean(r.leftDouble.slice(-50)))]).toEqual([12.2, 7.1]);
    expect([r.qALeft.toFixed(3), r.doubleALeft.toFixed(3)]).toEqual(["-0.026", "-0.039"]);
    // both start from the same coin flip in episode 1, then split; the pattern holds on another seed
    expect(r.leftQ[0]).toBe(r.leftDouble[0]);
    const r2 = maxBiasExperiment({ ...MAX_BIAS, seed: 2 });
    expect(Math.max(...r2.leftQ)).toBeGreaterThan(0.9);
    expect(Math.max(...r2.leftDouble)).toBeLessThan(0.55);
    expect(r2.qALeft).toBeGreaterThan(r2.doubleALeft);
  }, 30000);
  it("Dyna-Q with no planning is Q-learning, and planning speeds early learning on the cliff on three seeds", () => {
    const g = cliffGrid();
    const c = { alpha: 0.5, gamma: 1, epsilon: 0.1, episodes: 200, maxStepsPerEpisode: 200, start: CLIFF.start, seed: 5 };
    expect(dynaQ(g, c, 0).Q).toEqual(qLearning(g, c).Q);
    const f = (x: number) => Math.round(x * 10) / 10;
    expect(cliffDyna(1).map(({ n, run }) => [n, f(run.avgFirst), f(run.avgLast), run.path.length - 1])).toEqual([
      [0, -58.5, -27.3, 9],
      [5, -39.2, -21.2, 9],
      [20, -40.8, -24.4, 9],
      [50, -43.2, -28.1, 9],
    ]);
    for (const seed of [1, 2, 3]) {
      const rows = cliffDyna(seed);
      for (const r of rows.slice(1)) expect(r.run.avgFirst).toBeGreaterThan(rows[0].run.avgFirst);
    }
  });
  it("maximisation bias grows with the number of actions at B; Double Q-learning's peak stays at the first episodes' coin flips", () => {
    const pct = (x: number) => Math.round(x * 1000) / 10;
    const peaks = MAX_BIAS_ACTIONS.map((b) => {
      const r = maxBiasExperiment({ ...MAX_BIAS, bActions: b });
      return [pct(Math.max(...r.leftQ)), pct(Math.max(...r.leftDouble))];
    });
    expect(peaks).toEqual([
      [50.6, 51.1],
      [65.7, 51.1],
      [94.7, 51.1],
      [97.1, 51.1],
    ]);
    // with 50 actions Q-learning still goes left most of the time at the end
    const many = maxBiasExperiment({ ...MAX_BIAS, bActions: 50 });
    expect(many.leftQ.slice(-50).reduce((a, b) => a + b, 0) / 50).toBeGreaterThan(0.8);
  }, 60000);
  it("Dyna-Q+ finds the shortcut that Dyna-Q misses, on three seeds, and with κ = 0 it is Dyna-Q", () => {
    const g = cliffGrid();
    const c = { alpha: 0.5, gamma: 1, epsilon: 0.1, episodes: 100, maxStepsPerEpisode: 200, start: CLIFF.start, seed: 5 };
    expect(dynaQ(g, c, 10, undefined, 0).Q).toEqual(dynaQ(g, c, 10).Q);
    const one = shortcutExperiment(1, [10, 50], DYNA_PLUS_KAPPA).rows;
    expect(one.map((r) => [r.n, r.plus, r.path.length - 1, Math.round(r.stepsLast * 10) / 10])).toEqual([
      [10, true, 10, 12.5],
      [50, true, 10, 12.5],
    ]);
    for (const seed of [1, 2, 3]) {
      const plain = shortcutExperiment(seed, [10, 50]).rows;
      const plus = shortcutExperiment(seed, [10, 50], DYNA_PLUS_KAPPA).rows;
      // over the last 50 episodes Dyna-Q+ takes about 12 to 14 steps per episode, Dyna-Q about 18
      for (const r of plus) expect(r.stepsLast).toBeLessThan(14);
      for (const r of plain) expect(r.stepsLast).toBeGreaterThan(17);
    }
  }, 60000);
  it("prioritised sweeping spends far fewer planning updates than Dyna-Q for the same result", () => {
    // the queue empties: with nothing left to change, a planning step is skipped
    const m = parseGrid(SHORTCUT_MAZE.before, { G: 1 }, { gamma: 0.95, pIntended: 1, stepReward: 0 });
    const cfg = { alpha: 0.5, gamma: 0.95, epsilon: 0.1, episodes: 1, maxStepsPerEpisode: 5000, start: SHORTCUT_MAZE.start, seed: 1 };
    const first = prioritizedSweeping(m, cfg, 5);
    // in the first episode nothing changes until the goal is reached, so only the last step's queue has work
    expect(first.backups).toBeLessThan(10);
    expect(sweepingComparison()).toEqual([
      { n: 5, dynaShortest: 7, sweepShortest: 7, dynaUpdates: 5042.5, sweepUpdates: 2382.5 },
      { n: 20, dynaShortest: 7, sweepShortest: 7, dynaUpdates: 21750, sweepUpdates: 7690 },
    ]);
  }, 60000);
  it("κ trades finding the shortcut against wasted checking; when the known route closes, Dyna-Q adapts and recovers faster than Q-learning", () => {
    const k = kappaSweep(1);
    expect(k.map(({ kappa, row }) => [kappa, Math.round(row.stepsBefore * 10) / 10, Math.round(row.stepsLast * 10) / 10])).toEqual([
      [0.0003, 17.6, 17.6],
      [0.001, 18.2, 12.5],
      [0.003, 61.3, 31.4],
    ]);
    expect(k[0].row.path.length - 1).toBe(16);
    expect(k[1].row.path.length - 1).toBe(10);
    for (const seed of [1, 2, 3]) {
      const { after, rows } = blockingExperiment(seed);
      const [q, d10, d50] = rows;
      // Q-learning hits the 5,000-step cap in each of the 10 episodes after the change; Dyna-Q recovers
      expect(q.stepsAfter).toBe(5000);
      for (const d of [d10, d50]) {
        expect(d.stepsAfter).toBeLessThan(2100);
        expect(d.path.length - 1).toBe(16);
        const [r, c] = d.path.at(-1)!;
        expect(after.cells[r][c].terminal).toBe(true);
      }
    }
    const one = blockingExperiment(1).rows;
    expect(one.map((r) => [r.n, r.path.length - 1, Math.round(r.stepsAfter * 10) / 10, Math.round(r.stepsLast * 10) / 10])).toEqual([
      [0, 18, 5000, 20.5],
      [10, 16, 2047.5, 18.2],
      [50, 16, 623.5, 17.4],
    ]);
  }, 60000);
  it("a counted model with expected updates lands near the true value where the last-outcome model is too high, except where a move was never tried", () => {
    const { truth, rows } = slipperyModels();
    expect(truth).toBeCloseTo(0.42, 3);
    expect(rows.map((r) => [r.seed, r.q.toFixed(3), r.last.toFixed(3), r.counted.toFixed(3)])).toEqual([
      [1, "0.371", "0.593", "0.412"],
      [2, "0.345", "0.589", "0.412"],
      [3, "0.367", "0.597", "0.204"],
      [4, "0.442", "0.630", "0.410"],
      [5, "0.420", "0.550", "0.410"],
    ]);
    for (const r of rows) expect(r.last).toBeGreaterThan(truth + 0.13);
    // seed 3: east from row 1, column 3 was never tried, so the top route's values stay low
    expect(rows[2].untried).toContain("0,2:E");
    // with counts and planning switched off, Dyna-Q is still Q-learning
    const g = cliffGrid();
    const c = { alpha: 0.5, gamma: 1, epsilon: 0.1, episodes: 100, maxStepsPerEpisode: 200, start: CLIFF.start, seed: 5 };
    expect(dynaQ(g, c, 0, undefined, 0, true).Q).toEqual(qLearning(g, c).Q);
  }, 60000);
  it("optimistic starting values of 1 leave no move untried and put the counted model within 0.02 on all five seeds, while 0.5 does not fix seed 3", () => {
    const { truth, topRange, rows } = optimisticModels();
    expect(topRange.map((v) => v.toFixed(3))).toEqual(["0.594", "0.911"]);
    expect(rows.map((r) => [r.seed, ...r.values.map((v) => v.toFixed(3))])).toEqual([
      [1, "0.412", "0.428", "0.427"],
      [2, "0.412", "0.421", "0.420"],
      [3, "0.204", "0.215", "0.421"],
      [4, "0.410", "0.406", "0.416"],
      [5, "0.410", "0.421", "0.402"],
    ]);
    for (const r of rows) {
      expect(Math.abs(r.values[2] - truth)).toBeLessThan(0.02);
      expect(r.untried[2]).toBe(0);
    }
    // seed 3 with q0 = 0.5: every move met was tried, but the top route was hardly visited
    expect(rows[2].untried[1]).toBe(0);
    expect(rows[2].topVisits).toEqual([52, 7, 522]);
    // q0 = 0 matches the plain counted model of the round before
    expect(rows.map((r) => r.values[0])).toEqual(slipperyModels().rows.map((r) => r.counted));
    // one seed is one exploration path: with 50 planning steps seed 3 lands near the truth even at q0 = 0
    expect(slipperyStart(3, 50)).toBeCloseTo(0.432, 3);
  }, 60000);
  it("the start value's error over episodes: the optimistic counted model lowest at every plotted point, the last-outcome model stalling", () => {
    const c = slipperyCurves();
    expect(c).toHaveLength(60);
    expect(c[0].episode).toBe(5);
    const end = c.at(-1)!;
    expect([end.q, end.last, end.counted, end.optimistic].map((v) => v.toFixed(3))).toEqual(["0.040", "0.172", "0.050", "0.006"]);
    for (const r of c) expect(r.optimistic).toBeLessThan(Math.min(r.q, r.last, r.counted));
    const later = c.filter((r) => r.episode >= 50).map((r) => r.last);
    expect([Math.min(...later), Math.max(...later)].map((v) => v.toFixed(2))).toEqual(["0.11", "0.18"]);
    expect(c.find((r) => r.episode === 50)!.q.toFixed(2)).toBe("0.44");
  }, 60000);
  it("a count-based bonus against optimistic starting values: optimism gives the best greedy policy on all 20 seeds, the bonus inflates the learned values", () => {
    const truth = slipperyTruth();
    const rows = Array.from({ length: 20 }, (_, i) => exploreRow(i + 1));
    const s = (n: number) => Object.fromEntries(Object.entries(exploreSummary(truth, rows.slice(0, n))).map(([k, v]) => [k, `${v.close}|${v.best}`]));
    expect(s(5)).toEqual({ counted: "4|2", optimistic: "5|5", bonus05: "5|4", bonus10: "1|3" });
    expect(s(10)).toEqual({ counted: "7|7", optimistic: "9|10", bonus05: "7|6", bonus10: "3|7" });
    expect(s(20)).toEqual({ counted: "14|13", optimistic: "16|20", bonus05: "10|15", bonus10: "4|14" });
    // the β = 0.1 bonus is in the values: every learned start value is above the truth
    expect(rows.every((r) => r.cells.bonus10.value > truth)).toBe(true);
    // the counted model as it is matches the earlier rows, and its policy value comes from policy evaluation of its greedy policy
    expect(rows.slice(0, 5).map((r) => r.cells.counted.value)).toEqual(slipperyModels().rows.map((r) => r.counted));
    expect(rows[2].cells.counted.policyValue.toFixed(3)).toBe("0.084");
    // with β = 0 the bonus run is the counted run
    const p = MDP_PRESETS.stochastic;
    const m = parseGrid(p.layout, p.rewards, { gamma: p.gamma, pIntended: p.pIntended, stepReward: p.stepReward });
    const cfg = { alpha: 0.1, gamma: p.gamma, epsilon: 0.1, episodes: 300, maxStepsPerEpisode: 200, start: p.start, seed: 2 };
    expect(dynaQ(m, cfg, 20, undefined, 0, true, { beta: 0 }).Q).toEqual(dynaQ(m, cfg, 20, undefined, 0, true).Q);
    // the greedy policy of an optimal Q table is optimal
    const vi = valueIteration(m, 1e-10, 5000).at(-1)!;
    expect(qGreedyPolicy(m, emptyQ(m)).flat().filter(Boolean).every((a) => a === "N")).toBe(true);
    expect(vi.V[2][0]).toBeCloseTo(truth, 12);
  }, 120000);
  it("modified policy iteration: k = 1 is value iteration, every k reaches the same values, and an intermediate k is cheapest on the stochastic presets", () => {
    const m = presetMDP("classic");
    // k = 1 makes exactly value iteration's sweeps
    const vi = valueIteration(m, 1e-6, 5000);
    const k1 = modifiedPolicyIteration(m, 1, 1e-6);
    expect(k1.rounds).toBe(vi.length - 1);
    expect(k1.evalSweeps).toBe(0);
    for (let r = 0; r < m.rows; r++) for (let c = 0; c < m.cols; c++) expect(k1.V[r][c]).toBeCloseTo(vi.at(-1)!.V[r][c], 12);
    const tab = (name: keyof typeof MDP_PRESETS) => {
      const rep = sweepCosts(presetMDP(name));
      return [[rep.vi.sync.sweeps, rep.vi.forward.sweeps, rep.vi.backward.sweeps].join("|"), rep.mpi.map((x) => `${x.rounds}|${x.evalSweeps}|${x.backups}`).join(";"), cheapestKind(rep)];
    };
    expect(tab("classic")).toEqual(["21|15|15", "21|0|756;12|11|531;6|20|396;4|27|387;3|38|450;3|96|972", 1]);
    expect(tab("stochastic")).toEqual(["78|55|55", "78|0|3432;40|39|2189;17|64|1452;10|81|1331;7|114|1562;4|259|3025", 1]);
    // in place is not always faster: on the risky shortcut, the backward order needs more sweeps than synchronous
    expect(tab("riskyShortcut")[0]).toBe("86|86|94");
    // on the deterministic short-versus-long preset, value iteration is cheapest (tied with k = 2)
    expect(tab("shortVsLong")[2]).toBe(0);
    // every run of every preset ends close to the converged values and nearly satisfies the Bellman equation
    for (const name of Object.keys(MDP_PRESETS) as (keyof typeof MDP_PRESETS)[]) {
      const rep = sweepCosts(presetMDP(name));
      for (const r of rep.mpi) {
        expect(r.error).toBeLessThan(1e-4);
        expect(bellmanResidual(presetMDP(name), r.V)).toBeLessThan(1e-5);
      }
      for (const v of Object.values(rep.vi)) expect(v.error).toBeLessThan(1e-4);
    }
    // the in-place sweep reads values updated earlier in the same sweep
    const line = parseGrid(["...G"], { G: 1 }, { gamma: 0.9, pIntended: 1, stepReward: -0.04 });
    expect(valueIterationInPlace(line, 0, 1, "backward")[1].V[0][0]).toBeCloseTo(-0.04 + 0.9 * (-0.04 + 0.9 * 0.96), 12);
  }, 60000);
  it("prioritised value iteration: fewer updates than full sweeps, more backups once the residual checks are counted, except on the deterministic presets", () => {
    const row = (name: keyof typeof MDP_PRESETS) => {
      const r = sweepCosts(presetMDP(name));
      return `${r.vi.sync.sweeps * r.states}|${r.vi.sync.sweeps * r.states * 4};${r.pvi.updates}|${r.pvi.backups}`;
    };
    expect(row("classic")).toBe("189|756;129|2104");
    expect(row("stochastic")).toBe("858|3432;402|6484");
    expect(row("shortVsLong")).toBe("275|1100;25|576");
    for (const name of Object.keys(MDP_PRESETS) as (keyof typeof MDP_PRESETS)[]) {
      const m = presetMDP(name);
      const p = prioritizedValueIteration(m, 1e-6);
      // stopped with every residual below theta: within theta / (1 − γ) of V*
      expect(bellmanResidual(m, p.V)).toBeLessThan(1e-6);
      expect(sweepCosts(m).pvi.error).toBeLessThanOrEqual(1e-6 / (1 - m.gamma));
      // and value iteration within its own stopping bound
      const rep = sweepCosts(m);
      expect(rep.vi.sync.error).toBeLessThanOrEqual((m.gamma * 1e-6) / (1 - m.gamma));
      expect(rep.vi.sync.deltas).toHaveLength(rep.vi.sync.sweeps);
    }
  }, 60000);
  it("Thompson sampling: the normal posterior, draws that follow it, and the recorded regret against UCB1", () => {
    // with no pulls the posterior is the prior; it narrows as 1/√(1/4 + N/σ²)
    expect(armPosterior(0, 0, 1)).toEqual({ mean: 0, sd: THOMPSON_PRIOR_SD });
    expect(armPosterior(0.5, 100, 1).sd).toBeCloseTo(1 / Math.sqrt(100.25), 12);
    expect(armPosterior(0.5, 100, 1).mean).toBeCloseTo(50 / 100.25, 12);
    // a well-sampled clearly better arm wins almost every draw; two arms with equal posteriors split about evenly
    const rng = mulberry32(3);
    let wins = 0;
    for (let i = 0; i < 2000; i++) if (selectArm("thompson", [0.9, 0.2], [400, 400], 801, 0, 0, rng, 1).a === 0) wins++;
    expect(wins).toBe(2000);
    let first = 0;
    for (let i = 0; i < 4000; i++) if (selectArm("thompson", [0.5, 0.5], [4, 4], 9, 0, 0, rng, 1).a === 0) first++;
    expect(first / 4000).toBeGreaterThan(0.47);
    expect(first / 4000).toBeLessThan(0.53);
    const rec = { ts1: averageRegret("thompson", 1), ucb1: averageRegret("ucb", 1), ts2: averageRegret("thompson", 2), ucb2: averageRegret("ucb", 2) };
    expect(Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, Number(v.toFixed(1))]))).toEqual(THOMPSON_RECORDED);
    // the other strategies' runs are unchanged by the new strategy (same seed, same draws)
    expect(averageRegret("epsilon", 1).toFixed(1)).toBe("87.4");
  });
  it("RTDP: both starting bounds are upper bounds on V*, trials back up only the states they visit, and the recorded table", () => {
    for (const k of RTDP_KEYS) {
      const { m, start } = rtdpGrid(k);
      const vs = rtdpOptimal(m);
      for (const init of ["distance", "loose"] as const) {
        const h = rtdpInitValues(m, init);
        for (const [r, c] of rtdpStates(m)) expect(h[r][c]).toBeGreaterThanOrEqual(vs[r][c] - 1e-9);
        const run = rtdp({ m, start }, init, 3, 30);
        // an upper bound stays an upper bound under backups
        const last = run.trials[29];
        for (const [r, c] of rtdpStates(m)) expect(last.V[r][c]).toBeGreaterThanOrEqual(vs[r][c] - 1e-9);
        // backups counted per visit: the trial paths, minus their final cells, add up to the visit counts
        let total = 0;
        for (const tr of run.trials) {
          expect(tr.path[0]).toEqual(start);
          const [er, ec] = tr.path[tr.path.length - 1];
          expect(m.cells[er][ec].terminal || tr.path.length - 1 === RTDP_STEP_CAP).toBe(true);
          total += tr.path.length - 1;
        }
        expect(last.backups).toBe(total);
        expect(rtdpStates(m).reduce((s, [r, c]) => s + last.visits[r][c], 0)).toBe(total);
        expect(run.startTrace).toHaveLength(total + 1);
      }
    }
    expect(settledIndex([5, 1, 0.995, 1.02, 1.005, 1.001], 1)).toBe(4);
    expect(settledIndex([5, 1, 2], 1)).toBeNull();
    const rows = rtdpTable().map((r) => `${r.key}:${r.init}:${r.states}|${r.viZero}|${r.viBound}|${JSON.stringify(rtdpSummary(r))}`);
    expect(rows).toEqual([
      'classic:distance:9|90|72|{"median":65.5,"min":56,"max":83,"settled":20,"neverMin":0,"neverMax":0}',
      'classic:loose:9|90|252|{"median":312.5,"min":297,"max":526,"settled":20,"neverMin":0,"neverMax":0}',
      'riskyShortcut:distance:15|360|990|{"median":1418,"min":907,"max":1934,"settled":17,"neverMin":0,"neverMax":0}',
      'riskyShortcut:loose:15|360|1860|{"median":2265,"min":1941,"max":2764,"settled":13,"neverMin":0,"neverMax":0}',
      'room:distance:92|1012|644|{"median":64,"min":57,"max":78,"settled":20,"neverMin":74,"neverMax":81}',
      'room:loose:92|1012|5060|{"median":5455,"min":5309,"max":5577,"settled":20,"neverMin":0,"neverMax":0}',
    ]);
    // the prediction's numbers: room, distance bound, seed 1
    const g = rtdpGrid("room");
    const run = rtdp(g, "distance", 1);
    const vs = rtdpOptimal(g.m)[7][0];
    expect(settledIndex(run.startTrace, vs)).toBe(73);
    expect(rtdpStates(g.m).filter(([r, c]) => run.trials[99].visits[r][c] === 0)).toHaveLength(81);
    expect(rtdpInitValues(rtdpGrid("riskyShortcut").m, "distance")[2][0].toFixed(2)).toBe("7.21");
    expect(rtdpOptimal(rtdpGrid("riskyShortcut").m)[2][0].toFixed(2)).toBe("-0.11");
  });
  it("UCB has lower regret than pure greedy on a deceptive bandit", () => {
    const cfg = { means: [0.2, 0.5, 0.9], sd: 1, steps: 2000, epsilon: 0.1, c: 2, initialQ: 0, seed: 11 };
    const greedy = runBandit({ ...cfg, strategy: "greedy" }).at(-1)!.cumulativeRegret;
    const ucb = runBandit({ ...cfg, strategy: "ucb" }).at(-1)!.cumulativeRegret;
    expect(ucb).toBeLessThanOrEqual(greedy);
  });
});
