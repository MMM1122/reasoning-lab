import { describe, expect, it } from "vitest";
import { againstBestResponse, naiveMax, pursuit, PURSUIT_GAMMA, PURSUIT_LAYOUTS, randomGame, shapley, solveMatrixGame, type StochasticGame } from "@/lib/algorithms/stochasticGame";
import { learn, MQ_DEFAULTS, mqRow } from "@/lib/algorithms/minimaxQ";
import { MQ_EPISODES, MQ_RECORDED } from "@/labs/multi-agent/MinimaxQLab";

const mean = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / xs.length;
const open3 = pursuit(PURSUIT_LAYOUTS.open3, PURSUIT_GAMMA);

describe("minimax-Q and independent Q-learning", () => {
  it("a matrix game with one column is a max, so with one opponent action minimax-Q is Q-learning", () => {
    const g0 = randomGame(4, 3, 0.8, 51);
    const single: StochasticGame = { ...g0, nB: g0.nB.map(() => 1) };
    expect(solveMatrixGame([[1], [4], [2]]).value).toBeCloseTo(4, 9);
    const cfg = { ...MQ_DEFAULTS, episodes: 300, epsilon: 1, seed: 52 };
    const m = learn(single, "minimax", cfg),
      i = learn(single, "independent", cfg);
    m.V.forEach((v, s) => expect(v).toBeCloseTo(i.V[s], 9));
  });
  it("the first update of an entry replaces it by its target (α = 1), and runs are reproducible", () => {
    const one = learn(open3, "minimax", { ...MQ_DEFAULTS, episodes: 1, maxSteps: 1, seed: 53 });
    // one step from Q ≡ 0: the touched entry becomes r ∈ {0, 1}, so every state value stays in [0, 1]
    one.V.forEach((v) => (expect(v).toBeGreaterThanOrEqual(0), expect(v).toBeLessThanOrEqual(1)));
    expect(one.steps).toBe(1);
    const a = learn(open3, "minimax", { ...MQ_DEFAULTS, episodes: 200, every: 10, seed: 54 }),
      b = learn(open3, "minimax", { ...MQ_DEFAULTS, episodes: 200, every: 10, seed: 54 });
    expect(a.V).toEqual(b.V);
    expect(a.checkpoints.map((c) => c.episode)).toEqual(Array.from({ length: 20 }, (_, k) => 10 * (k + 1)));
  });
  it("minimax-Q's values and strategies approach Shapley's on the 3 × 3 grid, though it trained only against a random chaser", () => {
    const star = shapley(open3);
    const m = learn(open3, "minimax", { ...MQ_DEFAULTS, episodes: 16000, seed: 55 });
    expect(mean(m.V.map((v, s) => Math.abs(v - star.V[s])))).toBeLessThan(0.01);
    const corner = open3.index(0, 4);
    m.policy[corner].forEach((x, a) => expect(x).toBeCloseTo(star.policyA[corner][a], 1));
    expect(m.checkpoints.at(-1)!.vsBest).toBeCloseTo(mean(star.V), 1);
  }, 60000);
  it("independent Q-learning approaches the values against the random chaser it trained with", () => {
    const naive = naiveMax(open3);
    const i = learn(open3, "independent", { ...MQ_DEFAULTS, episodes: 16000, seed: 56 });
    expect(mean(i.V.map((v, s) => Math.abs(v - naive.V[s])))).toBeLessThan(0.1);
    expect(i.checkpoints.at(-1)!.vsBest).toBeCloseTo(mean(againstBestResponse(open3, naive.policy)), 1);
  }, 60000);
  it("a frozen policy never beats Shapley's value against a best responder", () => {
    const star = mean(shapley(open3).V);
    for (const kind of ["minimax", "independent"] as const) for (const episodes of [100, 1000]) for (const c of learn(open3, kind, { ...MQ_DEFAULTS, episodes, every: episodes / 5, seed: 57 }).checkpoints) expect(c.vsBest).toBeLessThanOrEqual(star + 1e-6);
  }, 60000);
  it("the recorded table covers every grid and training length", () => {
    expect(MQ_RECORDED.map((r) => `${r[0]}-${r[1]}`)).toEqual(Object.keys(PURSUIT_LAYOUTS).flatMap((k) => MQ_EPISODES.map((e) => `${k}-${e}`)));
  });
  it("the recorded table is what the learners produce", () => {
    const rows = Object.entries(PURSUIT_LAYOUTS).flatMap(([k, l]) => MQ_EPISODES.map((e) => mqRow(k, pursuit(l, PURSUIT_GAMMA), e)));
    expect(rows.map((r) => [r.game, r.episodes, r.shapley, r.minimax, r.independent, r.valueError])).toEqual(MQ_RECORDED);
  }, 400000);
});
