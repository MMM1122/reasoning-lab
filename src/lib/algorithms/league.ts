import { plan, planCost, type PlanStrategy } from "./planning";
import { groundReachable, toProblem, type Domain } from "./schemas";
import { randomBlocks, randomGripper, randomRoad } from "./instances";

/**
 * A heuristic league: every guide runs A* (or BFS) on the same seeded random instances, so differences in
 * expansions come from the guide and not from a lucky choice of problem.
 */

export type LeagueGuide = Extract<PlanStrategy, "bfs" | "ucs" | "astar-hmax" | "astar-hlevel" | "astar-hlm" | "astar-lmcut" | "astar-pdb" | "astar-mas" | "astar-hff">;
export const LEAGUE_GUIDES: LeagueGuide[] = ["bfs", "ucs", "astar-hmax", "astar-hlevel", "astar-hlm", "astar-lmcut", "astar-pdb", "astar-mas", "astar-hff"];
/**
 * Guides guaranteed to return a cheapest plan. BFS finds the fewest actions, which is the cheapest plan only with
 * unit costs; uniform-cost search and A* with an admissible heuristic are optimal for any costs ≥ 0 (the GraphPlan
 * level counts steps, so it stays admissible while every action costs at least 1). h_FF can overestimate.
 */
export const leagueAdmissible = (g: LeagueGuide, costs = false) => g !== "astar-hff" && !(costs && g === "bfs");

export interface LeagueInstanceConfig {
  domain: "blocks" | "gripper" | "road";
  blocks: number;
  balls: number;
  locations: number;
  trucks: number;
  packages: number;
  /** road delivery only: Drive costs the road's seeded length (1–5) */
  costs?: boolean;
}

export const usesCosts = (c: LeagueInstanceConfig) => c.domain === "road" && !!c.costs;

export function leagueInstance(c: LeagueInstanceConfig, seed: number): Domain {
  if (c.domain === "blocks") return randomBlocks(c.blocks, seed);
  if (c.domain === "gripper") return randomGripper(c.balls, seed);
  return randomRoad(c.locations, c.trucks, c.packages, seed, usesCosts(c));
}

export interface LeagueRow {
  seed: number;
  guide: LeagueGuide;
  solved: boolean;
  /** null when not solved within the cap */
  length: number | null;
  /** plan cost (= length with unit costs); null when not solved */
  cost: number | null;
  expanded: number;
  truncated: boolean;
  ms: number;
  /** the cheapest cost any optimal guide found on this seed (null if none solved it) */
  optimal: number | null;
}

export interface LeagueSummary {
  guide: LeagueGuide;
  admissible: boolean;
  solved: number;
  /** solved with a plan as cheap as the cheapest (as short as the shortest, with unit costs) */
  optimalCount: number;
  /** mean expansions over the seeds every guide solved, so all guides are averaged over the same problems */
  meanExpandedCommon: number | null;
  /** mean milliseconds per search over the same seeds */
  meanMsCommon: number | null;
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
  const costs = usesCosts(cfg);
  const total = seeds.length * guides.length;
  let done = 0;
  for (const seed of seeds) {
    const domain = leagueInstance(cfg, seed);
    const problem = toProblem(domain, groundReachable(domain));
    const these: LeagueRow[] = [];
    for (const guide of guides) {
      const t0 = now();
      const r = plan(problem, guide, cap, "first", 1);
      these.push({ seed, guide, solved: !!r.plan, length: r.plan?.length ?? null, cost: r.plan ? planCost(r.plan) : null, expanded: r.expanded, truncated: r.truncated, ms: now() - t0, optimal: null });
      onProgress?.(++done, total);
    }
    const found = these.filter((r) => leagueAdmissible(r.guide, costs) && r.cost !== null).map((r) => r.cost!);
    const optimal = found.length ? Math.min(...found) : null;
    for (const r of these) rows.push({ ...r, optimal });
  }
  const common = seeds.filter((s) => rows.filter((r) => r.seed === s).every((r) => r.solved));
  const summary = guides.map((guide): LeagueSummary => {
    const mine = rows.filter((r) => r.guide === guide);
    const onCommon = mine.filter((r) => common.includes(r.seed));
    return {
      guide,
      admissible: leagueAdmissible(guide, costs),
      solved: mine.filter((r) => r.solved).length,
      optimalCount: mine.filter((r) => r.cost !== null && r.cost === r.optimal).length,
      meanExpandedCommon: onCommon.length ? onCommon.reduce((a, r) => a + r.expanded, 0) / onCommon.length : null,
      meanMsCommon: onCommon.length ? onCommon.reduce((a, r) => a + r.ms, 0) / onCommon.length : null,
      totalMs: mine.reduce((a, r) => a + r.ms, 0),
    };
  });
  let winner: LeagueGuide | null = null;
  let best = Infinity;
  for (const s of summary) if (s.meanExpandedCommon !== null && s.meanExpandedCommon < best) [best, winner] = [s.meanExpandedCommon, s.guide];
  return { rows, summary, common, seeds, guides, winner };
}

/** The size that a sweep varies: blocks, balls, or packages on the road network. */
export const sweepDimension = (c: LeagueInstanceConfig): "blocks" | "balls" | "packages" => (c.domain === "blocks" ? "blocks" : c.domain === "gripper" ? "balls" : "packages");

export interface SweepPoint {
  size: number;
  guide: LeagueGuide;
  solved: number;
  /** seeds every guide solved at this size */
  common: number;
  meanExpanded: number | null;
  meanMs: number | null;
}

/**
 * The league at each size in turn, on the same seeds. A guide that hit the cap on some seed at a size is still
 * reported, but the means only cover the seeds every guide solved, so they stay comparable within a size.
 */
export function leagueSweep(
  cfg: LeagueInstanceConfig,
  guides: LeagueGuide[],
  seeds: number[],
  cap: number,
  sizes: number[],
  onProgress?: (done: number, total: number) => void,
): { points: SweepPoint[]; dimension: "blocks" | "balls" | "packages"; sizes: number[] } {
  const dimension = sweepDimension(cfg);
  const per = guides.length * seeds.length;
  const total = per * sizes.length;
  const points: SweepPoint[] = [];
  sizes.forEach((size, i) => {
    const r = runLeague({ ...cfg, [dimension]: size }, guides, seeds, cap, onProgress && ((d) => onProgress(i * per + d, total)));
    for (const s of r.summary) points.push({ size, guide: s.guide, solved: s.solved, common: r.common.length, meanExpanded: s.meanExpandedCommon, meanMs: s.meanMsCommon });
  });
  return { points, dimension, sizes };
}
