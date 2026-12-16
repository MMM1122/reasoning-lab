import { describe, expect, it } from "vitest";
import { parseGrid, policyIteration, presetMDP, qValue, valueIteration, policyEvaluation, greedyPolicy } from "@/lib/algorithms/mdp";
import { emptyQ, qLearning, qUpdate, runBandit } from "@/lib/algorithms/rl";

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
  it("UCB has lower regret than pure greedy on a deceptive bandit", () => {
    const cfg = { means: [0.2, 0.5, 0.9], sd: 1, steps: 2000, epsilon: 0.1, c: 2, initialQ: 0, seed: 11 };
    const greedy = runBandit({ ...cfg, strategy: "greedy" }).at(-1)!.cumulativeRegret;
    const ucb = runBandit({ ...cfg, strategy: "ucb" }).at(-1)!.cumulativeRegret;
    expect(ucb).toBeLessThanOrEqual(greedy);
  });
});
