/**
 * Sealed-bid auctions for one item. Each of m rivals has a private value drawn uniformly from [0, 100] and bids a
 * fixed share k of it, so the highest rival bid M has CDF F(x) = (x / c)^m on [0, c] with c = 100k.
 * First-price: the highest bid wins and pays its own bid. Second-price (Vickrey): it pays the highest other bid.
 * Ties have probability zero. Expected profits are exact; a seeded simulation checks them.
 */
import { mulberry32 } from "@/lib/random/rng";

export type AuctionRule = "first" | "second";
export const AUCTION_RULES: AuctionRule[] = ["first", "second"];
export const RIVAL_COUNTS = [1, 3, 9] as const;
export const RIVAL_SHARES = [0.75, 1, 1.25] as const;
export const MY_VALUE = 70;
export const AUCTION_SIMS = 2000;

export interface AuctionSetup {
  rule: AuctionRule;
  /** number of rivals */
  rivals: number;
  /** each rival bids this share of its value */
  share: number;
  /** the learner's value for the item */
  value: number;
}

/** P(the highest rival bid is below x). */
export const rivalCdf = (x: number, rivals: number, share: number) => {
  const c = 100 * share;
  return x <= 0 ? 0 : x >= c ? 1 : (x / c) ** rivals;
};

/** P(win) with bid b: every rival bids less. */
export const winProbability = (s: AuctionSetup, bid: number) => rivalCdf(bid, s.rivals, s.share);

/**
 * Expected profit of bid b. First-price: (v − b) F(b). Second-price: E[(v − M) 1{M < b}]
 * = v F(b′) − m/(m + 1) · b′^(m+1) / c^m with b′ = min(b, c).
 */
export function expectedProfit(s: AuctionSetup, bid: number): number {
  const F = winProbability(s, bid);
  if (s.rule === "first") return (s.value - bid) * F;
  const c = 100 * s.share;
  const b = Math.max(0, Math.min(bid, c));
  const m = s.rivals;
  return s.value * F - (m / (m + 1)) * b ** (m + 1) / c ** m;
}

/**
 * The best bid. First-price: maximise (v − b)(b / c)^m, giving b = m v / (m + 1), or c if that is higher (then c
 * already wins for sure). Second-price: the value itself; if v > c every bid of at least c does as well.
 */
export function bestBid(s: AuctionSetup): number {
  const c = 100 * s.share;
  if (s.rule === "first") return Math.min((s.rivals * s.value) / (s.rivals + 1), c);
  return s.value;
}

/** Expected profit of each bid on a grid from 0 to `max`, for plotting. */
export const profitCurve = (s: AuctionSetup, max = 100, step = 1) => Array.from({ length: Math.round(max / step) + 1 }, (_, i) => ({ bid: i * step, profit: expectedProfit(s, i * step) }));

/** Seeded auctions with the given bid: average profit and share won. The same seed gives the same rival values for any bid. */
export function simulateAuctions(s: AuctionSetup, bid: number, n = AUCTION_SIMS, seed = 1) {
  const rng = mulberry32(seed);
  let profit = 0;
  let wins = 0;
  for (let i = 0; i < n; i++) {
    let top = 0;
    for (let r = 0; r < s.rivals; r++) top = Math.max(top, 100 * rng() * s.share);
    if (bid > top) {
      wins++;
      profit += s.value - (s.rule === "first" ? bid : top);
    }
  }
  return { profit: profit / n, winShare: wins / n };
}

/** The best bid under each rule for each number of rivals (rivals bid the given share of their value). */
export const bestBidTable = (share: number, value = MY_VALUE) =>
  RIVAL_COUNTS.map((m) => ({ rivals: m, first: bestBid({ rule: "first", rivals: m, share, value }), second: bestBid({ rule: "second", rivals: m, share, value }) }));
