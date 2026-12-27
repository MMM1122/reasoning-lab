/**
 * The Vickrey–Clarke–Groves mechanism for two items A and B. Each bidder reports a value for A alone, B alone and
 * the pair AB and can win at most one of those bundles. The mechanism picks the allocation that maximises the sum of
 * reported values (by enumerating every way to give each item to a bidder or to nobody) and charges each winner the
 * Clarke payment: the best total the others could get without it, minus what the others get in the chosen allocation.
 * Pay-your-bid uses the same allocation but charges each winner its own reported value.
 */
import { mulberry32 } from "../random/rng";

export type Bundle = "A" | "B" | "AB";
export const BUNDLES: Bundle[] = ["A", "B", "AB"];
/** one bidder's values for A, B and AB */
export type Valuation = [number, number, number];

export const bundleValue = (v: Valuation, a: boolean, b: boolean) => (a && b ? v[2] : a ? v[0] : b ? v[1] : 0);

export interface Allocation {
  /** owner of A and of B: a bidder index or −1 for nobody */
  owner: [number, number];
  welfare: number;
}

/** Welfare-maximising allocation among the bidders not excluded; ties go to the first allocation in enumeration order. */
export function bestAllocation(vals: Valuation[], exclude = -1): Allocation {
  const n = vals.length;
  let best: Allocation = { owner: [-1, -1], welfare: 0 };
  for (let a = -1; a < n; a++)
    for (let b = -1; b < n; b++) {
      if (a === exclude && a >= 0) continue;
      if (b === exclude && b >= 0) continue;
      let w = 0;
      for (let i = 0; i < n; i++) w += bundleValue(vals[i], a === i, b === i);
      if (w > best.welfare) best = { owner: [a, b], welfare: w };
    }
  return best;
}

export const bundleOf = (al: Allocation, i: number): Bundle | null => {
  const a = al.owner[0] === i,
    b = al.owner[1] === i;
  return a && b ? "AB" : a ? "A" : b ? "B" : null;
};

export interface Outcome {
  alloc: Allocation;
  bundles: (Bundle | null)[];
  /** reported value of each bidder's bundle */
  reported: number[];
  payments: number[];
  /** for VCG: the others' best total without bidder i */
  without: number[];
}

export function vcg(vals: Valuation[]): Outcome {
  const alloc = bestAllocation(vals);
  const reported = vals.map((v, i) => bundleValue(v, alloc.owner[0] === i, alloc.owner[1] === i));
  const without = vals.map((_, i) => bestAllocation(vals, i).welfare);
  const payments = vals.map((_, i) => without[i] - (alloc.welfare - reported[i]));
  return { alloc, bundles: vals.map((_, i) => bundleOf(alloc, i)), reported, payments, without };
}

export function payYourBid(vals: Valuation[]): Outcome {
  const alloc = bestAllocation(vals);
  const reported = vals.map((v, i) => bundleValue(v, alloc.owner[0] === i, alloc.owner[1] === i));
  return { alloc, bundles: vals.map((_, i) => bundleOf(alloc, i)), reported, payments: reported.slice(), without: [] };
}

export type Mechanism = "vcg" | "pay";
export const runMechanism = (m: Mechanism, vals: Valuation[]) => (m === "vcg" ? vcg(vals) : payYourBid(vals));

/** Bidder i's true utility when it reports `report` and the others report as in `vals`. */
export function utility(m: Mechanism, truth: Valuation[], i: number, report: Valuation): number {
  const vals = truth.map((v, j) => (j === i ? report : v));
  const o = runMechanism(m, vals);
  return bundleValue(truth[i], o.alloc.owner[0] === i, o.alloc.owner[1] === i) - o.payments[i];
}

export const REPORT_STEP = 5;

/** The best report for bidder i over a grid (A, B up to 100 and AB up to 250 in steps of 5), others truthful. */
export function bestMisreport(m: Mechanism, truth: Valuation[], i: number, step = REPORT_STEP): { report: Valuation; utility: number; truthful: number; gain: number } {
  const truthful = utility(m, truth, i, truth[i]);
  let best = { report: truth[i], utility: truthful };
  for (let a = 0; a <= 100; a += step)
    for (let b = 0; b <= 100; b += step)
      for (let ab = 0; ab <= 250; ab += step) {
        const u = utility(m, truth, i, [a, b, ab]);
        if (u > best.utility + 1e-9) best = { report: [a, b, ab], utility: u };
      }
  return { ...best, truthful, gain: best.utility - truthful };
}

export const VCG_PRESETS: { id: string; vals: Valuation[] }[] = [
  {
    id: "complements",
    vals: [
      [0, 0, 100],
      [60, 0, 60],
      [0, 60, 60],
    ],
  },
  {
    id: "zeroRevenue",
    vals: [
      [0, 0, 100],
      [100, 0, 100],
      [0, 100, 100],
    ],
  },
  {
    id: "substitutes",
    vals: [
      [50, 50, 50],
      [40, 30, 40],
      [0, 45, 45],
    ],
  },
];

/* ---------------- Batch ---------------- */

export type ValueKind = "additive" | "complements" | "substitutes";
export const VALUE_KINDS: ValueKind[] = ["additive", "complements", "substitutes"];
export const VCG_SEEDS = 30;
export const VCG_SEED = 28000;

/** Three bidders; item values uniform on {0, 5, …, 100}; AB = A + B, A + B + a bonus of 0–50, or max(A, B). */
export function randomValuations(kind: ValueKind, seed: number): Valuation[] {
  const rng = mulberry32(seed);
  const u = (hi: number) => 5 * Math.floor(rng() * (hi / 5 + 1));
  return [0, 1, 2].map(() => {
    const a = u(100),
      b = u(100);
    return [a, b, kind === "additive" ? a + b : kind === "complements" ? a + b + u(50) : Math.max(a, b)] as Valuation;
  });
}

export interface VcgRow {
  kind: ValueKind;
  welfare: number;
  vcgRevenue: number;
  /** pay-your-bid revenue if everyone reported truthfully (= welfare) */
  payTruthRevenue: number;
  /** largest gain any bidder finds by misreporting, mean over runs */
  vcgGain: number;
  payGain: number;
  /** runs in which some bidder gains by misreporting */
  vcgLiars: number;
  payLiars: number;
  of: number;
}

export function vcgRow(kind: ValueKind, seeds = VCG_SEEDS): VcgRow {
  let w = 0,
    rev = 0,
    vg = 0,
    pg = 0,
    vl = 0,
    pl = 0;
  for (let s = 1; s <= seeds; s++) {
    const truth = randomValuations(kind, VCG_SEED + 1000 * VALUE_KINDS.indexOf(kind) + s);
    const o = vcg(truth);
    w += o.alloc.welfare;
    rev += o.payments.reduce((a, x) => a + x, 0);
    let bestV = 0,
      bestP = 0;
    for (let i = 0; i < 3; i++) {
      bestV = Math.max(bestV, bestMisreport("vcg", truth, i).gain);
      bestP = Math.max(bestP, bestMisreport("pay", truth, i).gain);
    }
    vg += bestV;
    pg += bestP;
    if (bestV > 1e-9) vl++;
    if (bestP > 1e-9) pl++;
  }
  const m = (x: number) => Math.round((10 * x) / seeds) / 10;
  return { kind, welfare: m(w), vcgRevenue: m(rev), payTruthRevenue: m(w), vcgGain: m(vg), payGain: m(pg), vcgLiars: vl, payLiars: pl, of: seeds };
}
