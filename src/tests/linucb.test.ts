import { describe, expect, it } from "vitest";
import { cbRow, CONTEXT_LEARNERS, drawSequence, features, linUcbScore, means, N_ARMS, N_CONTEXTS, runContextual } from "@/lib/algorithms/linucb";
import { CB_RECORDED } from "@/labs/reinforcement/ContextualBandit";

/** Least-squares fit of y on the 16 feature vectors; returns the residual sum of squares. */
function residual(y: number[]): number {
  const X = Array.from({ length: N_CONTEXTS }, (_, c) => features(c));
  const d = X[0].length;
  const XtX = Array.from({ length: d }, (_, i) => Array.from({ length: d }, (_, j) => X.reduce((t, x) => t + x[i] * x[j], 0)));
  const Xty = Array.from({ length: d }, (_, i) => X.reduce((t, x, c) => t + x[i] * y[c], 0));
  // solve with the score helper's inverse: θ = (XᵀX)⁻¹ Xᵀy, read off θ·e_k for each k
  const theta = Array.from({ length: d }, (_, k) => linUcbScore(XtX, Xty, X[0].map((_, j) => (j === k ? 1 : 0)), 0).estimate);
  return X.reduce((t, x, c) => t + (x.reduce((u, v, j) => u + v * theta[j], 0) - y[c]) ** 2, 0);
}

describe("contextual bandits and LinUCB", () => {
  it("the linear model is exactly linear in the features and XOR is not representable", () => {
    for (let c = 0; c < N_CONTEXTS; c++) for (const m of ["linear", "xor"] as const) means(m, c).forEach((mu) => (expect(mu).toBeGreaterThan(0), expect(mu).toBeLessThan(1)));
    for (let a = 0; a < N_ARMS; a++) expect(residual(Array.from({ length: N_CONTEXTS }, (_, c) => means("linear", c)[a]))).toBeCloseTo(0, 9);
    // best linear fit of 0.2 + 0.5·XOR is the constant 0.45, leaving 0.25² in every context
    expect(residual(Array.from({ length: N_CONTEXTS }, (_, c) => means("xor", c)[0]))).toBeCloseTo(16 * 0.0625, 9);
  });
  it("a LinUCB score by hand: A = [[2, 1], [1, 2]], b = (2, 1), x = (1, 0), α = 0.5", () => {
    const s = linUcbScore(
      [
        [2, 1],
        [1, 2],
      ],
      [2, 1],
      [1, 0],
      0.5,
    );
    expect(s.estimate).toBeCloseTo(1, 12);
    expect(s.bonus).toBeCloseTo(0.5 * Math.sqrt(2 / 3), 12);
  });
  it("the Sherman–Morrison updates give the same scores as solving A θ = b afresh", () => {
    for (const model of ["linear", "xor"] as const) {
      const run = runContextual("linucb", model, 150, 61, 1, 150);
      const d = 5;
      const A = Array.from({ length: N_ARMS }, () => Array.from({ length: d }, (_, i) => Array.from({ length: d }, (_, j) => (i === j ? 1 : 0))));
      const b = Array.from({ length: N_ARMS }, () => new Array(d).fill(0));
      for (const st of run.steps) {
        const x = features(st.ctx);
        st.scores.forEach((sc, a) => {
          const fresh = linUcbScore(A[a], b[a], x, 1);
          expect(sc.estimate).toBeCloseTo(fresh.estimate, 9);
          expect(sc.bonus).toBeCloseTo(fresh.bonus, 9);
        });
        for (let i = 0; i < d; i++) {
          b[st.arm][i] += st.reward * x[i];
          for (let j = 0; j < d; j++) A[st.arm][i][j] += x[i] * x[j];
        }
      }
    }
  });
  it("the UCB baselines try every arm once, per context for the per-context learner", () => {
    const blind = runContextual("ucb", "linear", 50, 62, 1, 50);
    expect(blind.steps.slice(0, 3).map((s) => s.arm)).toEqual([0, 1, 2]);
    const per = runContextual("perContext", "linear", 400, 63, 1, 400);
    for (let c = 0; c < N_CONTEXTS; c++) expect(per.steps.filter((s) => s.ctx === c).slice(0, 3).map((s) => s.arm)).toEqual([0, 1, 2]);
  });
  it("all learners share the contexts and reward coins, and regret never decreases", () => {
    const seq = drawSequence(300, 64);
    for (const l of CONTEXT_LEARNERS) {
      const r = runContextual(l, "xor", 300, 64, 1, 300);
      expect(r.steps.map((s) => s.ctx)).toEqual(seq.ctx);
      r.steps.forEach((s, t) => expect(s.reward).toBe(seq.coins[t][s.arm] < means("xor", s.ctx)[s.arm] ? 1 : 0));
      r.cumRegret.forEach((x, t) => expect(x).toBeGreaterThanOrEqual(t ? r.cumRegret[t - 1] : 0));
      expect(runContextual(l, "xor", 300, 64).cumRegret).toEqual(r.cumRegret);
    }
  });
  it("on the linear model LinUCB's estimates for the arms it plays approach the true means", () => {
    const r = runContextual("linucb", "linear", 5000, 65, 1, 5000);
    const late = r.steps.slice(-500);
    const err = late.reduce((t, s) => t + Math.abs(s.scores[s.arm].estimate - means("linear", s.ctx)[s.arm]), 0) / late.length;
    expect(err).toBeLessThan(0.05);
    expect(late.filter((s) => s.regret > 0).length).toBeLessThan(25);
  });
  it("the recorded regret table is what the learners produce", () => {
    for (const m of ["linear", "xor"] as const) expect(cbRow(m).regret).toEqual(CB_RECORDED[m]);
  }, 120000);
});
