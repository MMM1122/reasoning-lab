/** ln Γ(x) for x > 0 (Lanczos approximation, about 15 significant digits). */
function lnGamma(x: number): number {
  const g = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lnGamma(1 - x);
  const y = x - 1;
  let a = 0.99999999999980993;
  for (let i = 0; i < g.length; i++) a += g[i] / (y + i + 1);
  const t = y + g.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (y + 0.5) * Math.log(t) - t + Math.log(a);
}

/** The regularized upper incomplete gamma function Q(a, x): a series below a + 1, a continued fraction above. */
function gammaQ(a: number, x: number): number {
  if (x <= 0) return 1;
  const lead = -x + a * Math.log(x) - lnGamma(a);
  if (x < a + 1) {
    let term = 1 / a;
    let total = term;
    for (let n = 1; n < 500; n++) {
      term *= x / (a + n);
      total += term;
      if (Math.abs(term) < Math.abs(total) * 1e-15) break;
    }
    return Math.max(0, 1 - total * Math.exp(lead));
  }
  const tiny = 1e-300;
  let b = x + 1 - a;
  let c = 1 / tiny;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 500; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < tiny) d = tiny;
    c = b + an / c;
    if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-15) break;
  }
  return Math.exp(lead) * h;
}

/** P(χ² with df degrees of freedom ≥ x). */
export const chiSquareTail = (x: number, df: number) => gammaQ(df / 2, x / 2);

const lnChoose = (n: number, k: number) => lnGamma(n + 1) - lnGamma(k + 1) - lnGamma(n - k + 1);

export interface Heterogeneity {
  /** groups with at least one decisive tower (the others carry no information and are left out) */
  groups: number;
  won: number;
  lost: number;
  /** Pearson's χ² for "every group has the same share won", and its degrees of freedom */
  chi2: number;
  df: number;
  /** the χ² approximation to the p-value (rough when counts are small) */
  pApprox: number;
  /** the exact conditional p-value: over every way of dealing the same total wins to groups of the same sizes, the share of deals with a χ² at least as large */
  pExact: number;
}

/**
 * Do several groups of decisive towers (won, lost) share one win rate? Pearson's χ² test of homogeneity, with the exact
 * conditional p-value found by listing every table with the same group sizes and the same total wins (each weighted by its
 * multivariate hypergeometric probability), as in Fisher's exact test.
 */
export function heterogeneity(rows: [number, number][]): Heterogeneity {
  const used = rows.filter(([w, l]) => w + l > 0);
  const ns = used.map(([w, l]) => w + l);
  const won = used.reduce((a, [w]) => a + w, 0);
  const total = ns.reduce((a, b) => a + b, 0);
  const lost = total - won;
  const df = Math.max(0, used.length - 1);
  if (df === 0 || won === 0 || lost === 0) return { groups: used.length, won, lost, chi2: 0, df, pApprox: 1, pExact: 1 };
  const share = won / total;
  const part = (w: number, n: number) => (w - n * share) ** 2 / (n * share * (1 - share));
  const chi2 = used.reduce((a, [w], i) => a + part(w, ns[i]), 0);
  const lnAll = lnChoose(total, won);
  const lnC = ns.map((n) => Array.from({ length: n + 1 }, (_, k) => lnChoose(n, k)));
  const after = ns.map((_, i) => ns.slice(i + 1).reduce((a, b) => a + b, 0));
  const cut = chi2 - 1e-9;
  let p = 0;
  const walk = (i: number, left: number, stat: number, ln: number) => {
    const n = ns[i];
    if (i === ns.length - 1) {
      const s = stat + part(left, n);
      if (s >= cut) p += Math.exp(ln + lnC[i][left] - lnAll);
      return;
    }
    const lo = Math.max(0, left - after[i]);
    const hi = Math.min(n, left);
    for (let w = lo; w <= hi; w++) walk(i + 1, left - w, stat + part(w, n), ln + lnC[i][w]);
  };
  walk(0, won, 0, 0);
  return { groups: used.length, won, lost, chi2, df, pApprox: chiSquareTail(chi2, df), pExact: Math.min(1, p) };
}
