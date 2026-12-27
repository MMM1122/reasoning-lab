/**
 * Social choice from ranked ballots: plurality, Borda count, instant runoff and pairwise (Condorcet) comparison.
 * Ties are broken alphabetically (the earlier letter wins, and in instant runoff the later letter is eliminated),
 * a fixed rule so that every result is reproducible.
 */
import { mulberry32, shuffle } from "@/lib/random/rng";

export interface BallotGroup {
  count: number;
  /** Candidates from most to least preferred; every ballot ranks every candidate. */
  ranking: string[];
}
export interface Profile {
  candidates: string[];
  groups: BallotGroup[];
}

/** Parse lines such as "4: A > B > C". Every line must rank the same candidates. */
export function parseProfile(src: string): Profile {
  const groups: BallotGroup[] = [];
  for (const raw of src.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^(\d+)\s*:\s*(.+)$/.exec(line);
    if (!m) throw new Error(`expected "count: A > B > …" in "${line}"`);
    const ranking = m[2].split(">").map((x) => x.trim());
    if (ranking.some((x) => !/^[A-Za-z][A-Za-z0-9]*$/.test(x))) throw new Error(`bad candidate name in "${line}"`);
    if (new Set(ranking).size !== ranking.length) throw new Error(`a candidate appears twice in "${line}"`);
    groups.push({ count: Number(m[1]), ranking });
  }
  if (!groups.length) throw new Error("no ballots");
  const candidates = [...groups[0].ranking].sort();
  for (const g of groups) if (g.ranking.length !== candidates.length || [...g.ranking].sort().join() !== candidates.join()) throw new Error("every ballot must rank the same candidates");
  return { candidates, groups };
}

export const showProfile = (p: Profile) => p.groups.map((g) => `${g.count}: ${g.ranking.join(" > ")}`).join("\n");
export const voters = (p: Profile) => p.groups.reduce((a, g) => a + g.count, 0);

/** The candidate with the highest score; ties go to the alphabetically earlier candidate. */
const top = (scores: Record<string, number>) => Object.keys(scores).sort((a, b) => scores[b] - scores[a] || a.localeCompare(b))[0];

export function pluralityScores(p: Profile): Record<string, number> {
  const s = Object.fromEntries(p.candidates.map((c) => [c, 0]));
  for (const g of p.groups) s[g.ranking[0]] += g.count;
  return s;
}
export const pluralityWinner = (p: Profile) => top(pluralityScores(p));

/** Borda: with m candidates, a ballot gives m − 1 points to its first choice, m − 2 to its second, …, 0 to its last. */
export function bordaScores(p: Profile): Record<string, number> {
  const m = p.candidates.length;
  const s = Object.fromEntries(p.candidates.map((c) => [c, 0]));
  for (const g of p.groups) g.ranking.forEach((c, i) => (s[c] += g.count * (m - 1 - i)));
  return s;
}
export const bordaWinner = (p: Profile) => top(bordaScores(p));

export interface RunoffRound {
  /** First-choice counts among the candidates still in the race. */
  counts: Record<string, number>;
  eliminated: string | null;
  winner: string | null;
}
/**
 * Instant runoff: count each ballot for its highest-ranked remaining candidate; if someone has a strict majority they
 * win, otherwise eliminate the candidate with the fewest votes (ties: the alphabetically later one) and recount.
 */
export function instantRunoff(p: Profile): RunoffRound[] {
  let alive = [...p.candidates];
  const n = voters(p);
  const rounds: RunoffRound[] = [];
  for (;;) {
    const counts = Object.fromEntries(alive.map((c) => [c, 0]));
    for (const g of p.groups) counts[g.ranking.find((c) => alive.includes(c))!] += g.count;
    const lead = top(counts);
    if (counts[lead] * 2 > n || alive.length === 1) {
      rounds.push({ counts, eliminated: null, winner: lead });
      return rounds;
    }
    const out = [...alive].sort((a, b) => counts[a] - counts[b] || b.localeCompare(a))[0];
    rounds.push({ counts, eliminated: out, winner: null });
    alive = alive.filter((c) => c !== out);
  }
}
export const runoffWinner = (p: Profile) => instantRunoff(p).at(-1)!.winner!;

/** pairwise[a][b] = number of voters ranking a above b. */
export function pairwise(p: Profile): Record<string, Record<string, number>> {
  const m: Record<string, Record<string, number>> = Object.fromEntries(p.candidates.map((a) => [a, Object.fromEntries(p.candidates.map((b) => [b, 0]))]));
  for (const g of p.groups) g.ranking.forEach((a, i) => g.ranking.slice(i + 1).forEach((b) => (m[a][b] += g.count)));
  return m;
}
/** The candidate who beats every other in a head-to-head majority, or null (there may be a cycle, or ties). */
export function condorcetWinner(p: Profile): string | null {
  const m = pairwise(p);
  return p.candidates.find((a) => p.candidates.every((b) => a === b || m[a][b] > m[b][a])) ?? null;
}
/** The candidate who loses every head-to-head majority, or null. */
export function condorcetLoser(p: Profile): string | null {
  const m = pairwise(p);
  return p.candidates.find((a) => p.candidates.every((b) => a === b || m[a][b] < m[b][a])) ?? null;
}
/** A majority cycle among three candidates (a beats b beats c beats a), or null. */
export function majorityCycle(p: Profile): string[] | null {
  const m = pairwise(p);
  const beats = (a: string, b: string) => m[a][b] > m[b][a];
  for (const a of p.candidates) for (const b of p.candidates) for (const c of p.candidates) if (a < b && a < c && b !== c && beats(a, b) && beats(b, c) && beats(c, a)) return [a, b, c];
  return null;
}

export const VOTE_PRESETS: { id: "disagree" | "cycle" | "loser"; text: string }[] = [
  // four methods, four winners: the smallest tie-free such profile found by a seeded search
  { id: "disagree", text: "6: A > B > D > C\n5: C > D > B > A\n4: D > B > C > A\n2: B > A > D > C" },
  { id: "cycle", text: "4: A > B > C\n3: B > C > A\n2: C > A > B" },
  { id: "loser", text: "4: A > B > C\n3: B > C > A\n2: C > B > A" },
];

/** Impartial culture: every voter draws a ranking uniformly at random. */
export function randomProfile(m: number, n: number, seed: number): Profile {
  const rng = mulberry32(seed);
  const candidates = "ABCDEFG".slice(0, m).split("");
  const groups = Array.from({ length: n }, () => ({ count: 1, ranking: shuffle(rng, candidates) }));
  return { candidates, groups };
}

export const RANDOM_VOTERS = 25;
export const RANDOM_PROFILES = 1000;
export const RANDOM_MS = [3, 4, 5];
export interface RandomRow {
  m: number;
  condorcet: number;
  /** Among profiles with a Condorcet winner, how many times each method elects them. */
  plurality: number;
  borda: number;
  runoff: number;
  /** Profiles where plurality, Borda and instant runoff all elect the same candidate. */
  allAgree: number;
  /** Profiles where the three methods elect three different candidates. */
  allDiffer: number;
}
export function randomTable(profiles = RANDOM_PROFILES, n = RANDOM_VOTERS): RandomRow[] {
  return RANDOM_MS.map((m) => {
    const row: RandomRow = { m, condorcet: 0, plurality: 0, borda: 0, runoff: 0, allAgree: 0, allDiffer: 0 };
    for (let seed = 1; seed <= profiles; seed++) {
      const p = randomProfile(m, n, seed * 7919 + m);
      const w = [pluralityWinner(p), bordaWinner(p), runoffWinner(p)];
      const cw = condorcetWinner(p);
      if (cw) {
        row.condorcet++;
        if (w[0] === cw) row.plurality++;
        if (w[1] === cw) row.borda++;
        if (w[2] === cw) row.runoff++;
      }
      if (new Set(w).size === 1) row.allAgree++;
      if (new Set(w).size === 3) row.allDiffer++;
    }
    return row;
  });
}
