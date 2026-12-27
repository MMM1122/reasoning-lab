/**
 * Smoothing and the most likely explanation for a hidden Markov model, with the same time convention as `filter`:
 * the prior is P(S_0), and observation o_t (t = 1..T) depends on S_t.
 * Forward–backward: P(S_t | o_1..o_T) ∝ P(S_t | o_1..o_t) · β_t, where β_T = 1 and
 * β_t(i) = Σ_j P(S_{t+1} = j | S_t = i) · P(o_{t+1} | S_{t+1} = j) · β_{t+1}(j).
 * Viterbi: the single state sequence with the highest joint probability given all the observations.
 */
import { filter, predict, type HMM } from "./hmm";

const like = (h: HMM, j: number, o: number | null) => (o === null ? 1 : h.emit[j][o]);

/** Backward messages β_1..β_T (unnormalised). */
export function backward(h: HMM, seq: (number | null)[]): number[][] {
  const T = seq.length;
  const n = h.states.length;
  const out: number[][] = Array.from({ length: T }, () => Array(n).fill(1));
  for (let t = T - 2; t >= 0; t--) out[t] = h.states.map((_, i) => h.states.reduce((s, __, j) => s + h.trans[i][j] * like(h, j, seq[t + 1]) * out[t + 1][j], 0));
  return out;
}

/** Smoothed beliefs P(S_t | o_1..o_T) for t = 1..T. */
export function smooth(h: HMM, seq: (number | null)[]): number[][] {
  const f = filter(h, seq);
  const b = backward(h, seq);
  return f.map((s, t) => {
    const w = s.belief.map((x, i) => x * b[t][i]);
    const z = w.reduce((a, c) => a + c, 0);
    return w.map((x) => x / z);
  });
}

/** The most likely state sequence S_1..S_T and its joint probability with the observations. */
export function viterbi(h: HMM, seq: (number | null)[]): { path: number[]; prob: number } {
  const n = h.states.length;
  const p1 = predict(h, h.prior);
  let delta = p1.map((p, i) => p * like(h, i, seq[0]));
  const back: number[][] = [];
  for (let t = 1; t < seq.length; t++) {
    const ptr: number[] = [];
    delta = h.states.map((_, j) => {
      let best = 0, bv = -1;
      for (let i = 0; i < n; i++) {
        const v = delta[i] * h.trans[i][j];
        if (v > bv) {
          bv = v;
          best = i;
        }
      }
      ptr.push(best);
      return bv * like(h, j, seq[t]);
    });
    back.push(ptr);
  }
  let last = 0;
  for (let i = 1; i < n; i++) if (delta[i] > delta[last]) last = i;
  const path = [last];
  for (let t = back.length - 1; t >= 0; t--) path.unshift(back[t][path[0]]);
  return { path, prob: delta[last] };
}

/** Joint probability P(s_1..s_T, o_1..o_T) of one state sequence (for checking Viterbi by brute force). */
export function jointProbability(h: HMM, seq: (number | null)[], states: number[]): number {
  const p1 = predict(h, h.prior);
  let p = p1[states[0]] * like(h, states[0], seq[0]);
  for (let t = 1; t < seq.length; t++) p *= h.trans[states[t - 1]][states[t]] * like(h, states[t], seq[t]);
  return p;
}
