import { mulberry32, shuffle } from "@/lib/random/rng";

/**
 * Two-sided stable matching with strict, complete preference lists and equal sides.
 * A matching is stable when no proposer–receiver pair would both rather be with each other than with their partners
 * (a blocking pair). Deferred acceptance (Gale and Shapley): free proposers propose down their lists; a receiver holds
 * the best proposal so far and rejects the rest. It always ends in a stable matching, the one every proposer likes
 * best among all stable matchings and every receiver likes least.
 */

export interface MatchInstance {
  proposers: string[];
  receivers: string[];
  /** pPrefs[i] = receiver indices, best first */
  pPrefs: number[][];
  /** rPrefs[j] = proposer indices, best first */
  rPrefs: number[][];
}

/** "A: X Y Z" lines; the side named in the first line's list is the receiving side, in the order its lists appear. */
export function parseMatching(text: string): MatchInstance {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const rows = lines.map((l) => {
    const m = l.match(/^([A-Za-z0-9]+)\s*:\s*(.+)$/);
    if (!m) throw new Error(`cannot read "${l}": write "name: first second …"`);
    return { name: m[1], list: m[2].split(/[\s,>]+/).filter(Boolean) };
  });
  if (!rows.length) throw new Error("no preference lists");
  const rSet = new Set(rows[0].list);
  const proposers = rows.filter((r) => !rSet.has(r.name));
  const receivers = rows.filter((r) => rSet.has(r.name));
  const P = proposers.map((r) => r.name),
    R = receivers.map((r) => r.name);
  if (receivers.length !== rSet.size) throw new Error(`every receiver (${[...rSet].join(", ")}) needs a list`);
  if (P.length !== R.length) throw new Error(`both sides need the same number of names (${P.length} and ${R.length})`);
  if (new Set(rows.map((r) => r.name)).size !== rows.length) throw new Error("a name has two lists");
  const perm = (list: string[], side: string[], who: string) => {
    if (list.length !== side.length || new Set(list).size !== list.length || !list.every((x) => side.includes(x))) throw new Error(`${who} must rank each of ${side.join(", ")} exactly once`);
    return list.map((x) => side.indexOf(x));
  };
  return {
    proposers: P,
    receivers: R,
    pPrefs: proposers.map((r) => perm(r.list, R, r.name)),
    rPrefs: R.map((name) => perm(receivers.find((r) => r.name === name)!.list, P, name)),
  };
}

export const formatMatching = (m: MatchInstance) =>
  [...m.proposers.map((p, i) => `${p}: ${m.pPrefs[i].map((j) => m.receivers[j]).join(" ")}`), ...m.receivers.map((r, j) => `${r}: ${m.rPrefs[j].map((i) => m.proposers[i]).join(" ")}`)].join("\n");

/** swap the roles of the two sides */
export const flip = (m: MatchInstance): MatchInstance => ({ proposers: m.receivers, receivers: m.proposers, pPrefs: m.rPrefs, rPrefs: m.pPrefs });

export interface Proposal {
  proposer: number;
  receiver: number;
  /** accepted onto an empty slot, replacing someone (who becomes free), or rejected */
  outcome: "accept" | "replace" | "reject";
  displaced?: number;
  /** receiver held by each proposer after this proposal (-1 if free) */
  held: number[];
}

export interface DaResult {
  /** match[i] = receiver index of proposer i */
  match: number[];
  proposals: Proposal[];
}

/** Deferred acceptance; the free proposer with the lowest index proposes next (the result does not depend on the order). */
export function deferredAcceptance(m: MatchInstance): DaResult {
  const n = m.proposers.length;
  const rank = m.rPrefs.map((list) => {
    const r = new Array(n);
    list.forEach((p, k) => (r[p] = k));
    return r as number[];
  });
  const next = new Array(n).fill(0);
  const held = new Array(n).fill(-1); // proposer -> receiver
  const holder = new Array(n).fill(-1); // receiver -> proposer
  const proposals: Proposal[] = [];
  for (;;) {
    const i = held.findIndex((h, k) => h === -1 && next[k] < n);
    if (i < 0) break;
    const j = m.pPrefs[i][next[i]++];
    const cur = holder[j];
    if (cur === -1) {
      holder[j] = i;
      held[i] = j;
      proposals.push({ proposer: i, receiver: j, outcome: "accept", held: [...held] });
    } else if (rank[j][i] < rank[j][cur]) {
      holder[j] = i;
      held[i] = j;
      held[cur] = -1;
      proposals.push({ proposer: i, receiver: j, outcome: "replace", displaced: cur, held: [...held] });
    } else proposals.push({ proposer: i, receiver: j, outcome: "reject", held: [...held] });
  }
  return { match: held, proposals };
}

/** pairs (proposer, receiver) that would both rather be together than with their partners in `match` */
export function blockingPairs(m: MatchInstance, match: number[]): [number, number][] {
  const n = match.length;
  const partner = new Array(n).fill(-1);
  match.forEach((j, i) => (partner[j] = i));
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      if (match[i] === j) continue;
      const pPrefers = m.pPrefs[i].indexOf(j) < m.pPrefs[i].indexOf(match[i]);
      const rPrefers = m.rPrefs[j].indexOf(i) < m.rPrefs[j].indexOf(partner[j]);
      if (pPrefers && rPrefers) out.push([i, j]);
    }
  return out;
}

const perms = (n: number): number[][] => {
  if (n === 0) return [[]];
  const out: number[][] = [];
  for (const p of perms(n - 1)) for (let k = 0; k <= p.length; k++) out.push([...p.slice(0, k), n - 1, ...p.slice(k)]);
  return out;
};

/** every stable matching, by checking all n! matchings (n ≤ 6), sorted by the proposers' total rank */
export function stableMatchings(m: MatchInstance): number[][] {
  const all = perms(m.proposers.length).filter((match) => blockingPairs(m, match).length === 0);
  return all.sort((a, b) => proposerRankSum(m, a) - proposerRankSum(m, b) || a.join().localeCompare(b.join()));
}

/** 1 = first choice */
export const proposerRank = (m: MatchInstance, match: number[], i: number) => m.pPrefs[i].indexOf(match[i]) + 1;
export const receiverRank = (m: MatchInstance, match: number[], j: number) => m.rPrefs[j].indexOf(match.indexOf(j)) + 1;
export const proposerRankSum = (m: MatchInstance, match: number[]) => match.reduce((s, _, i) => s + proposerRank(m, match, i), 0);
export const receiverRankSum = (m: MatchInstance, match: number[]) => match.reduce((s, _, j) => s + receiverRank(m, match, j), 0);

export interface Misreport {
  /** receiver (or proposer) index */
  who: number;
  honestRank: number;
  bestRank: number;
  /** the report that achieves bestRank (first found in permutation order), as indices of the other side */
  report: number[];
}

/**
 * For each receiver, try every ranking it could report while everyone else reports truthfully, run proposer-proposing
 * deferred acceptance, and score the partner it gets by its true list. side "proposer" does the same for proposers.
 */
export function bestMisreports(m: MatchInstance, side: "receiver" | "proposer"): Misreport[] {
  const n = m.proposers.length;
  const honest = deferredAcceptance(m).match;
  const out: Misreport[] = [];
  for (let w = 0; w < n; w++) {
    const trueList = side === "receiver" ? m.rPrefs[w] : m.pPrefs[w];
    const rankOf = (match: number[]) => (side === "receiver" ? trueList.indexOf(match.indexOf(w)) : trueList.indexOf(match[w])) + 1;
    const honestRank = rankOf(honest);
    let best = { rank: honestRank, report: trueList };
    for (const report of perms(n)) {
      const lied: MatchInstance = side === "receiver" ? { ...m, rPrefs: m.rPrefs.map((l, k) => (k === w ? report : l)) } : { ...m, pPrefs: m.pPrefs.map((l, k) => (k === w ? report : l)) };
      const r = rankOf(deferredAcceptance(lied).match);
      if (r < best.rank) best = { rank: r, report };
    }
    out.push({ who: w, honestRank, bestRank: best.rank, report: best.report });
  }
  return out;
}

export function randomInstance(n: number, seed: number): MatchInstance {
  const rng = mulberry32(seed);
  const idx = [...Array(n).keys()];
  return {
    proposers: ["A", "B", "C", "D", "E", "F"].slice(0, n),
    receivers: ["U", "V", "W", "X", "Y", "Z"].slice(6 - n),
    pPrefs: idx.map(() => shuffle(rng, idx)),
    rPrefs: idx.map(() => shuffle(rng, idx)),
  };
}

export const MATCH_PRESETS = [
  { id: "cycle", text: "A: X Y Z\nB: Y Z X\nC: Z X Y\nX: B C A\nY: C A B\nZ: A B C" },
  { id: "lie", text: "A: Y X Z\nB: X Z Y\nC: X Y Z\nX: A C B\nY: C A B\nZ: A C B" },
  { id: "random", text: formatMatching(randomInstance(5, 4)) },
] as const;

export interface BatchRow {
  n: number;
  instances: number;
  /** instances with exactly one stable matching */
  single: number;
  /** mean number of stable matchings */
  meanStable: number;
  /** instances where some receiver gains by misreporting */
  receiverGain: number;
  /** instances where some proposer gains by misreporting (strategy-proofness says 0) */
  proposerGain: number;
}

export function matchingBatch(n: number, instances: number, seed0 = 1): BatchRow {
  let single = 0,
    total = 0,
    receiverGain = 0,
    proposerGain = 0;
  for (let s = seed0; s < seed0 + instances; s++) {
    const m = randomInstance(n, s);
    const k = stableMatchings(m).length;
    total += k;
    if (k === 1) single++;
    if (bestMisreports(m, "receiver").some((x) => x.bestRank < x.honestRank)) receiverGain++;
    if (bestMisreports(m, "proposer").some((x) => x.bestRank < x.honestRank)) proposerGain++;
  }
  return { n, instances, single, meanStable: total / instances, receiverGain, proposerGain };
}

/** matchingBatch(n, 200) for n = 3, 4, 5 recorded for the page (a unit test recomputes it) */
export const MATCH_BATCH_RECORDED: BatchRow[] = [
  { n: 3, instances: 200, single: 141, meanStable: 1.34, receiverGain: 7, proposerGain: 0 },
  { n: 4, instances: 200, single: 133, meanStable: 1.445, receiverGain: 8, proposerGain: 0 },
  { n: 5, instances: 200, single: 94, meanStable: 1.735, receiverGain: 20, proposerGain: 0 },
];
