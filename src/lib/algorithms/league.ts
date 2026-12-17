import { plan, type PlanStrategy } from "./planning";
import { groundReachable, toProblem, type Domain } from "./schemas";
import { randomBlocks, randomGripper, randomRoad } from "./instances";

/**
 * A heuristic league: every guide runs A* (or BFS) on the same seeded random instances, so differences in
 * expansions come from the guide and not from a lucky choice of problem.
 */

export type LeagueGuide = Extract<PlanStrategy, "bfs" | "astar-hmax" | "astar-hlevel" | "astar-hlm" | "astar-lmcut" | "astar-hff">;
export const LEAGUE_GUIDES: LeagueGuide[] = ["bfs", "astar-hmax", "astar-hlevel", "astar-hlm", "astar-lmcut", "astar-hff"];
/** BFS is optimal for unit costs, so it counts with the admissible guides; h_FF can overestimate. */
export const leagueAdmissible = (g: LeagueGuide) => g !== "astar-hff";

export interface LeagueInstanceConfig {
  domain: "blocks" | "gripper" | "road";
  blocks: number;
  balls: number;
  locations: number;
  trucks: number;
  packages: number;
}

export function leagueInstance(c: LeagueInstanceConfig, seed: number): Domain {
  if (c.domain === "blocks") return randomBlocks(c.blocks, seed);
  if (c.domain === "gripper") return randomGripper(c.balls, seed);
  return randomRoad(c.locations, c.trucks, c.packages, seed);
}

export interface LeagueRow {
  seed: number;
  guide: LeagueGuide;
  solved: boolean;
  /** null when not solved within the cap */
  length: number | null;
  expanded: number;
  truncated: boolean;
  ms: number;
  /** the shortest length any admissible guide found on this seed (null if none solved it) */
  optimal: number | null;
}

export interface LeagueSummary {
  guide: LeagueGuide;
  admissible: boolean;
  solved: number;
  /** solved with a plan as short as the shortest */
  optimalCount: number;
  /** mean expansions over the seeds every guide solved, so all guides are averaged over the same problems */
  meanExpandedCommon: number | null;
  totalMs: number;
}

export interface LeagueReport {
  rows: LeagueRow[];
  summary: LeagueSummary[];
  /** seeds solved by every guide */
  common: number[];
  seeds: number[];
  guides: LeagueGuide[];
  /** the guide with the fewest mean expansions on the common seeds (ties: earlier in the list) */
  winner: LeagueGuide | null;
}

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

export function runLeague(
  cfg: LeagueInstanceConfig,
  guides: LeagueGuide[],
  seeds: number[],
  cap: number,
  onProgress?: (done: number, total: number) => void,
): LeagueReport {
  const rows: LeagueRow[] = [];
  const total = seeds.length * guides.length;
  let done = 0;
  for (const seed of seeds) {
    const domain = leagueInstance(cfg, seed);
    const problem = toProblem(domain, groundReachable(domain));
    const these: LeagueRow[] = [];
    for (const guide of guides) {
      const t0 = now();
      const r = plan(problem, guide, cap, "first", 1);
      these.push({ seed, guide, solved: !!r.plan, length: r.plan?.length ?? null, expanded: r.expanded, truncated: r.truncated, ms: now() - t0, optimal: null });
      onProgress?.(++done, total);
    }
    const lengths = these.filter((r) => leagueAdmissible(r.guide) && r.length !== null).map((r) => r.length!);
    const optimal = lengths.length ? Math.min(...lengths) : null;
    for (const r of these) rows.push({ ...r, optimal });
  }
  const common = seeds.filter((s) => rows.filter((r) => r.seed === s).every((r) => r.solved));
  const summary = guides.map((guide): LeagueSummary => {
    const mine = rows.filter((r) => r.guide === guide);
    const onCommon = mine.filter((r) => common.includes(r.seed));
    return {
      guide,
      admissible: leagueAdmissible(guide),
      solved: mine.filter((r) => r.solved).length,
      optimalCount: mine.filter((r) => r.length !== null && r.length === r.optimal).length,
      meanExpandedCommon: onCommon.length ? onCommon.reduce((a, r) => a + r.expanded, 0) / onCommon.length : null,
      totalMs: mine.reduce((a, r) => a + r.ms, 0),
    };
  });
  let winner: LeagueGuide | null = null;
  let best = Infinity;
  for (const s of summary) if (s.meanExpandedCommon !== null && s.meanExpandedCommon < best) [best, winner] = [s.meanExpandedCommon, s.guide];
  return { rows, summary, common, seeds, guides, winner };
}
