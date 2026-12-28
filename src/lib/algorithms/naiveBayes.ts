/**
 * A naive Bayes classifier for one binary class and binary features, learned by counting with
 * Laplace (add-one) smoothing. It assumes the features are independent given the class, so the
 * posterior odds are the prior odds times one likelihood ratio per feature:
 *   P(c | f) / P(¬c | f) = P(c)/P(¬c) · Π_i P(f_i | c)/P(f_i | ¬c).
 * The data come from a known generative model, so the learned posterior can be compared with the
 * true one, including when two features are copies of each other and the assumption fails.
 */
import { mulberry32 } from "@/lib/random/rng";

export interface NbScenario {
  features: string[];
  /** P(spam) */
  prior: number;
  /** P(feature present | spam) and P(feature present | not spam) for the independent features */
  pSpam: number[];
  pHam: number[];
  /** feature index → index of the feature it copies exactly (the copy is not drawn on its own) */
  copies: Record<number, number>;
}

const BASE = { prior: 0.3, pSpam: [0.6, 0.7, 0.1, 0.2], pHam: [0.1, 0.15, 0.5, 0.4] };

export const NB_SCENARIOS: Record<"independent" | "copied", NbScenario> = {
  independent: { features: ["offer", "free", "meeting", "report"], ...BASE, copies: {} },
  copied: { features: ["offer", "free", "meeting", "report", "free (copy)"], prior: BASE.prior, pSpam: [...BASE.pSpam, 0.7], pHam: [...BASE.pHam, 0.15], copies: { 4: 1 } },
};
export type NbKey = keyof typeof NB_SCENARIOS;

export interface Example {
  spam: boolean;
  f: boolean[];
}

export function sampleExamples(s: NbScenario, n: number, seed: number): Example[] {
  const rng = mulberry32(seed);
  return Array.from({ length: n }, () => {
    const spam = rng() < s.prior;
    const f = s.features.map(() => false);
    for (let i = 0; i < s.features.length; i++) if (!(i in s.copies)) f[i] = rng() < (spam ? s.pSpam[i] : s.pHam[i]);
    for (const [i, j] of Object.entries(s.copies)) f[Number(i)] = f[j];
    return { spam, f };
  });
}

export interface NbModel {
  n: number;
  nSpam: number;
  /** counts of each feature present among spam and among non-spam examples */
  countSpam: number[];
  countHam: number[];
  prior: number;
  pSpam: number[];
  pHam: number[];
}

export function trainNb(rows: Example[], k: number): NbModel {
  const n = rows.length;
  const nSpam = rows.filter((r) => r.spam).length;
  const countSpam = Array.from({ length: k }, (_, i) => rows.filter((r) => r.spam && r.f[i]).length);
  const countHam = Array.from({ length: k }, (_, i) => rows.filter((r) => !r.spam && r.f[i]).length);
  return {
    n,
    nSpam,
    countSpam,
    countHam,
    prior: (nSpam + 1) / (n + 2),
    pSpam: countSpam.map((c) => (c + 1) / (nSpam + 2)),
    pHam: countHam.map((c) => (c + 1) / (n - nSpam + 2)),
  };
}

export interface NbBreakdown {
  priorOdds: number;
  /** each feature's likelihood ratio for the observed value */
  ratios: number[];
  posteriorOdds: number;
  posterior: number;
}

/** The posterior odds as prior odds times one likelihood ratio per feature (for its observed value). */
export function nbPosterior(m: { prior: number; pSpam: number[]; pHam: number[] }, f: boolean[]): NbBreakdown {
  const priorOdds = m.prior / (1 - m.prior);
  const ratios = f.map((x, i) => (x ? m.pSpam[i] / m.pHam[i] : (1 - m.pSpam[i]) / (1 - m.pHam[i])));
  const posteriorOdds = ratios.reduce((o, r) => o * r, priorOdds);
  return { priorOdds, ratios, posteriorOdds, posterior: posteriorOdds / (1 + posteriorOdds) };
}

/** The true P(spam | f) under the generative model; impossible patterns (a copy that disagrees) give NaN. */
export function truePosterior(s: NbScenario, f: boolean[]): number {
  for (const [i, j] of Object.entries(s.copies)) if (f[Number(i)] !== f[j]) return NaN;
  const free = s.features.map((_, i) => i).filter((i) => !(i in s.copies));
  return nbPosterior({ prior: s.prior, pSpam: free.map((i) => s.pSpam[i]), pHam: free.map((i) => s.pHam[i]) }, free.map((i) => f[i])).posterior;
}

export const NB_SIZES = [10, 50, 200, 1000, 5000];
export const NB_SEEDS = 10;
export const NB_TEST = 2000;

export interface NbRow {
  scenario: NbKey;
  size: number;
  /** mean test accuracy (threshold 0.5) over the seeds */
  accuracy: number;
  /** mean |learned posterior − true posterior| over test examples and seeds */
  gap: number;
  /** accuracy of the true posterior on the same test sets (the best any classifier can do) */
  bayesAccuracy: number;
}

export function nbTable(sizes = NB_SIZES, seeds = NB_SEEDS): NbRow[] {
  const rows: NbRow[] = [];
  for (const scenario of ["independent", "copied"] as NbKey[]) {
    const s = NB_SCENARIOS[scenario];
    for (const size of sizes) {
      let acc = 0,
        gap = 0,
        bayes = 0;
      for (let seed = 1; seed <= seeds; seed++) {
        const m = trainNb(sampleExamples(s, size, seed), s.features.length);
        const test = sampleExamples(s, NB_TEST, 100000 + seed);
        for (const ex of test) {
          const p = nbPosterior(m, ex.f).posterior;
          const q = truePosterior(s, ex.f);
          acc += (p > 0.5) === ex.spam ? 1 : 0;
          bayes += (q > 0.5) === ex.spam ? 1 : 0;
          gap += Math.abs(p - q);
        }
      }
      const tot = seeds * NB_TEST;
      rows.push({ scenario, size, accuracy: acc / tot, gap: gap / tot, bayesAccuracy: bayes / tot });
    }
  }
  return rows;
}
