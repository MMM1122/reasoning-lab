import { describe, expect, it } from "vitest";
import { parseGrid, policyIteration, presetMDP, qValue, valueIteration, policyEvaluation, greedyPolicy } from "@/lib/algorithms/mdp";
import { emptyQ, qLearning, qUpdate, runBandit, sarsa, sarsaUpdate, cliffComparison, greedyPath } from "@/lib/algorithms/rl";

describe("MDP", () => {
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
  it("UCB has lower regret than pure greedy on a deceptive bandit", () => {
    const cfg = { means: [0.2, 0.5, 0.9], sd: 1, steps: 2000, epsilon: 0.1, c: 2, initialQ: 0, seed: 11 };
    const greedy = runBandit({ ...cfg, strategy: "greedy" }).at(-1)!.cumulativeRegret;
    const ucb = runBandit({ ...cfg, strategy: "ucb" }).at(-1)!.cumulativeRegret;
    expect(ucb).toBeLessThanOrEqual(greedy);
  });
});
