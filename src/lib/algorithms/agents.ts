/**
 * Grid environment and four classic agent architectures:
 * simple reflex, model-based reflex, goal-based, utility-based.
 */
import { mulberry32, type RNG } from "@/lib/random/rng";

export type Dir = "N" | "E" | "S" | "W";
export const DIRS: Dir[] = ["N", "E", "S", "W"];
const D: Record<Dir, [number, number]> = { N: [-1, 0], E: [0, 1], S: [1, 0], W: [0, -1] };

export type AgentType = "reflex" | "model" | "goal" | "utility";
export type Terrain = "free" | "wall" | "hazard";

export interface AgentEnvConfig {
  rows: number;
  cols: number;
  terrain: Terrain[][];
  agent: [number, number];
  goal: [number, number];
  actions: Dir[];
  /** Manhattan observation radius when partially observable */
  radius: number;
  fullyObservable: boolean;
  /** probability that a move slips to a random perpendicular direction */
  slip: number;
  /** dynamic: the goal drifts every few steps */
  dynamic: boolean;
  hazardPenalty: number;
  maxSteps: number;
  seed: number;
}

export interface AgentFrame {
  t: number;
  pos: [number, number];
  goal: [number, number];
  visible: string[];
  known: Record<string, Terrain | "goal">;
  visits: Record<string, number>;
  observation: string;
  internal: string;
  rule: string;
  action: Dir | null;
  outcome: string;
  reward: number;
  totalReward: number;
  done: boolean;
  plannedPath: string[];
}

const k = (r: number, c: number) => `${r},${c}`;
const inside = (cfg: AgentEnvConfig, r: number, c: number) => r >= 0 && c >= 0 && r < cfg.rows && c < cfg.cols;
const manhattan = (a: [number, number], b: [number, number]) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

function visibleCells(cfg: AgentEnvConfig, pos: [number, number]): [number, number][] {
  const out: [number, number][] = [];
  for (let r = 0; r < cfg.rows; r++)
    for (let c = 0; c < cfg.cols; c++) if (cfg.fullyObservable || manhattan(pos, [r, c]) <= cfg.radius) out.push([r, c]);
  return out;
}

function step(cfg: AgentEnvConfig, terrain: Terrain[][], pos: [number, number], a: Dir, rng: RNG): { pos: [number, number]; slipped: Dir | null; blocked: boolean } {
  let dir = a;
  let slipped: Dir | null = null;
  if (cfg.slip > 0 && rng() < cfg.slip) {
    const perp: Dir[] = a === "N" || a === "S" ? ["E", "W"] : ["N", "S"];
    dir = perp[Math.floor(rng() * 2)];
    slipped = dir;
  }
  const [dr, dc] = D[dir];
  const nr = pos[0] + dr,
    nc = pos[1] + dc;
  if (!inside(cfg, nr, nc) || terrain[nr][nc] === "wall") return { pos, slipped, blocked: true };
  return { pos: [nr, nc], slipped, blocked: false };
}

/** Dijkstra on the agent's believed map. Unknown cells are optimistically assumed free. */
function plan(cfg: AgentEnvConfig, known: Record<string, Terrain | "goal">, from: [number, number], isTarget: (r: number, c: number) => boolean, hazardCost: number): string[] | null {
  const dist: Record<string, number> = { [k(...from)]: 0 };
  const prev: Record<string, string> = {};
  const open: [number, number][] = [from];
  const done = new Set<string>();
  while (open.length) {
    open.sort((a, b) => dist[k(...a)] - dist[k(...b)]);
    const cur = open.shift()!;
    const ck = k(...cur);
    if (done.has(ck)) continue;
    done.add(ck);
    if (isTarget(...cur) && ck !== k(...from)) {
      const path = [ck];
      while (prev[path[0]]) path.unshift(prev[path[0]]);
      return path;
    }
    for (const d of cfg.actions) {
      const nr = cur[0] + D[d][0],
        nc = cur[1] + D[d][1];
      if (!inside(cfg, nr, nc)) continue;
      const t = known[k(nr, nc)];
      if (t === "wall") continue;
      const cost = 1 + (t === "hazard" ? hazardCost : 0);
      const nk = k(nr, nc);
      if (dist[nk] === undefined || dist[ck] + cost < dist[nk]) {
        dist[nk] = dist[ck] + cost;
        prev[nk] = ck;
        open.push([nr, nc]);
      }
    }
  }
  return null;
}

function dirTo(from: [number, number], to: string): Dir {
  const [r, c] = to.split(",").map(Number);
  if (r < from[0]) return "N";
  if (r > from[0]) return "S";
  if (c > from[1]) return "E";
  return "W";
}

export function runAgent(type: AgentType, cfg: AgentEnvConfig): AgentFrame[] {
  const rng = mulberry32(cfg.seed);
  const terrain = cfg.terrain.map((r) => r.slice());
  let pos: [number, number] = [...cfg.agent];
  let goal: [number, number] = [...cfg.goal];
  const known: Record<string, Terrain | "goal"> = {};
  const visits: Record<string, number> = { [k(...pos)]: 1 };
  let believedGoal: [number, number] | null = null;
  let total = 0;
  const frames: AgentFrame[] = [];

  for (let t = 0; t <= cfg.maxSteps; t++) {
    // ---- perceive
    const vis = visibleCells(cfg, pos);
    let goalSeen = false;
    for (const [r, c] of vis) {
      const isGoal = r === goal[0] && c === goal[1];
      if (isGoal) goalSeen = true;
      if (type !== "reflex") known[k(r, c)] = isGoal ? "goal" : terrain[r][c];
    }
    if (type !== "reflex") {
      if (goalSeen) believedGoal = [...goal];
      else if (believedGoal && vis.some(([r, c]) => r === believedGoal![0] && c === believedGoal![1])) {
        known[k(...believedGoal)] = terrain[believedGoal[0]][believedGoal[1]];
        believedGoal = null; // the goal moved away
      }
    }
    const atGoal = pos[0] === goal[0] && pos[1] === goal[1];
    const observation = `${vis.length} cells visible; goal ${goalSeen ? `seen at (${goal[0]},${goal[1]})` : "not visible"}`;
    const base = { t, pos: [...pos] as [number, number], goal: [...goal] as [number, number], visible: vis.map(([r, c]) => k(r, c)), known: { ...known }, visits: { ...visits }, observation };
    if (atGoal || t === cfg.maxSteps || cfg.actions.length === 0) {
      frames.push({
        ...base,
        internal: "",
        rule: atGoal ? "Goal reached." : cfg.actions.length === 0 ? "No available actions." : "Step budget exhausted.",
        action: null,
        outcome: atGoal ? "Episode ends at the goal." : "Episode ends without reaching the goal.",
        reward: 0,
        totalReward: total,
        done: true,
        plannedPath: [],
      });
      break;
    }

    // ---- decide
    let action: Dir = cfg.actions[0];
    let rule = "";
    let internal = "";
    let plannedPath: string[] = [];
    const passable = (d: Dir) => {
      const nr = pos[0] + D[d][0],
        nc = pos[1] + D[d][1];
      return inside(cfg, nr, nc) && terrain[nr][nc] !== "wall" && vis.some(([r, c]) => r === nr && c === nc);
    };
    if (type === "reflex") {
      internal = "none (acts on the current percept only)";
      if (goalSeen) {
        const opts = cfg.actions.filter((d) => passable(d) && manhattan([pos[0] + D[d][0], pos[1] + D[d][1]], goal) < manhattan(pos, goal));
        if (opts.length) {
          action = opts[0];
          rule = `IF goal visible AND ${action} reduces distance THEN move ${action}`;
        } else {
          action = cfg.actions.find(passable) ?? cfg.actions[0];
          rule = `IF goal visible but blocked THEN take first open direction (${action})`;
        }
      } else {
        const order = cfg.actions;
        action = order.find(passable) ?? order[0];
        rule = `IF goal not visible THEN take first open direction in fixed order [${order.join(",")}] → ${action}`;
      }
    } else if (type === "model") {
      internal = `remembers ${Object.keys(known).length} cells; visit counts; goal ${believedGoal ? `believed at (${believedGoal.join(",")})` : "unknown"}`;
      if (believedGoal) {
        const opts = cfg.actions.filter((d) => passable(d) && manhattan([pos[0] + D[d][0], pos[1] + D[d][1]], believedGoal!) < manhattan(pos, believedGoal!));
        if (opts.length) {
          action = opts.sort((a, b) => (visits[k(pos[0] + D[a][0], pos[1] + D[a][1])] ?? 0) - (visits[k(pos[0] + D[b][0], pos[1] + D[b][1])] ?? 0))[0];
          rule = `IF goal location remembered THEN move closer, preferring less-visited cells → ${action}`;
        }
      }
      if (!rule) {
        const opts = cfg.actions.filter(passable);
        if (opts.length) {
          const v = (d: Dir) => visits[k(pos[0] + D[d][0], pos[1] + D[d][1])] ?? 0;
          opts.sort((a, b) => v(a) - v(b));
          action = opts[0];
        }
        rule = `IF goal unknown THEN move to least-visited neighbouring cell → ${action}`;
      }
    } else {
      const hazardCost = type === "utility" ? cfg.hazardPenalty * (1 + cfg.slip * 2) : 0;
      const target = believedGoal;
      const path = target ? plan(cfg, known, pos, (r, c) => r === target[0] && c === target[1], hazardCost) : plan(cfg, known, pos, (r, c) => !(k(r, c) in known), hazardCost);
      plannedPath = path ?? [];
      internal = `map of ${Object.keys(known).length} cells; ${target ? `goal at (${target.join(",")})` : "goal unknown → explore nearest unknown cell"}; plan length ${path ? path.length - 1 : "—"}`;
      if (path && path.length > 1) {
        action = dirTo(pos, path[1]);
        if (!cfg.actions.includes(action)) action = cfg.actions[0];
        rule =
          type === "goal"
            ? `Plan shortest path (each step costs 1, hazards ignored) to ${target ? "goal" : "frontier"}; take first step ${action}`
            : `Plan path maximizing expected utility: step −1, hazard −${cfg.hazardPenalty}${cfg.slip ? ` inflated for slip p=${cfg.slip}` : ""}; take first step ${action}`;
      } else {
        const opts = cfg.actions.filter(passable);
        action = opts.length ? opts[Math.floor(rng() * opts.length)] : cfg.actions[0];
        rule = `No plan available; move randomly → ${action}`;
      }
    }

    // ---- act
    const res = step(cfg, terrain, pos, action, rng);
    pos = res.pos;
    visits[k(...pos)] = (visits[k(...pos)] ?? 0) + 1;
    let reward = -1;
    if (terrain[pos[0]][pos[1]] === "hazard") reward -= cfg.hazardPenalty;
    total += reward;
    const outcome = res.blocked ? `Bumped into an obstacle${res.slipped ? ` after slipping ${res.slipped}` : ""}; stayed in place.` : res.slipped ? `Slipped! Moved ${res.slipped} instead of ${action}.` : `Moved ${action}.`;
    frames.push({ ...base, internal, rule, action, outcome: outcome + (terrain[pos[0]][pos[1]] === "hazard" ? ` Entered a hazard (−${cfg.hazardPenalty}).` : ""), reward, totalReward: total, done: false, plannedPath });

    // ---- dynamic environment: goal drifts every 6 steps
    if (cfg.dynamic && t % 6 === 5) {
      const opts = DIRS.map((d) => [goal[0] + D[d][0], goal[1] + D[d][1]] as [number, number]).filter(([r, c]) => inside(cfg, r, c) && terrain[r][c] === "free" && !(r === pos[0] && c === pos[1]));
      if (opts.length) goal = opts[Math.floor(rng() * opts.length)];
    }
  }
  return frames;
}

export function defaultAgentEnv(): AgentEnvConfig {
  const rows = 8,
    cols = 10;
  const terrain: Terrain[][] = Array.from({ length: rows }, () => Array(cols).fill("free"));
  for (let r = 1; r < 6; r++) terrain[r][4] = "wall";
  for (let c = 6; c < 9; c++) terrain[5][c] = "wall";
  terrain[2][7] = "hazard";
  terrain[3][7] = "hazard";
  terrain[6][5] = "hazard";
  terrain[0][4] = "hazard"; // the short northern route passes through a hazard
  return {
    rows,
    cols,
    terrain,
    agent: [3, 1],
    goal: [3, 8],
    actions: ["N", "E", "S", "W"],
    radius: 2,
    fullyObservable: false,
    slip: 0,
    dynamic: false,
    hazardPenalty: 10,
    maxSteps: 80,
    seed: 7,
  };
}

/* ---------------- Batch comparison on seeded random grids ---------------- */

/** A random 8 × 10 grid: about 18% walls and 6% hazards, start and goal at least 8 steps apart, goal reachable. */
export function randomAgentEnv(seed: number): AgentEnvConfig {
  const rng = mulberry32(seed * 7919 + 17);
  const base = defaultAgentEnv();
  for (let attempt = 0; ; attempt++) {
    const terrain: Terrain[][] = Array.from({ length: base.rows }, () => Array.from({ length: base.cols }, () => {
      const u = rng();
      return u < 0.18 ? "wall" : u < 0.24 ? "hazard" : "free";
    }));
    const free: [number, number][] = [];
    for (let r = 0; r < base.rows; r++) for (let c = 0; c < base.cols; c++) if (terrain[r][c] === "free") free.push([r, c]);
    const agent = free[Math.floor(rng() * free.length)];
    const far = free.filter((g) => manhattan(g, agent) >= 8);
    if (!far.length) continue;
    const goal = far[Math.floor(rng() * far.length)];
    // reachable without walls (hazards are passable)
    const seen = new Set([k(...agent)]);
    const queue: [number, number][] = [agent];
    while (queue.length) {
      const [r, c] = queue.shift()!;
      for (const d of DIRS) {
        const nr = r + D[d][0],
          nc = c + D[d][1];
        if (inside(base, nr, nc) && terrain[nr][nc] !== "wall" && !seen.has(k(nr, nc))) {
          seen.add(k(nr, nc));
          queue.push([nr, nc]);
        }
      }
    }
    if (!seen.has(k(...goal))) continue;
    return { ...base, terrain, agent, goal, seed: seed + attempt * 1000 };
  }
}

export const AGENT_TYPES: AgentType[] = ["reflex", "model", "goal", "utility"];

export interface BatchCell {
  type: AgentType;
  /** runs that reached the goal within the step budget */
  successes: number;
  runs: number;
  /** mean steps over the successful runs (NaN when none) */
  meanSteps: number;
  /** mean total reward over all runs: −1 a step, minus the hazard penalty for each hazard entered */
  meanReward: number;
}

export function agentBatch(settings: { fullyObservable: boolean; slip: number }, seeds: number[]): BatchCell[] {
  const envs = seeds.map((s) => ({ ...randomAgentEnv(s), ...settings }));
  return AGENT_TYPES.map((type) => {
    let successes = 0;
    let steps = 0;
    let reward = 0;
    for (const env of envs) {
      const f = runAgent(type, env);
      const last = f[f.length - 1];
      const ok = last.pos[0] === last.goal[0] && last.pos[1] === last.goal[1];
      if (ok) {
        successes++;
        steps += last.t;
      }
      reward += last.totalReward;
    }
    return { type, successes, runs: envs.length, meanSteps: successes ? steps / successes : NaN, meanReward: reward / envs.length };
  });
}

export const BATCH_SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);
export const BATCH_SETTINGS = [
  { id: "full-det", fullyObservable: true, slip: 0 },
  { id: "partial-det", fullyObservable: false, slip: 0 },
  { id: "full-slip", fullyObservable: true, slip: 0.2 },
  { id: "partial-slip", fullyObservable: false, slip: 0.2 },
] as const;
export const SLIP_LEVELS = [0, 0.1, 0.2, 0.3, 0.4];

/** Goals reached (of 30) per agent type, reflex/model/goal/utility, as agentBatch counts them: checked by a unit test, used for predictions so the page need not run the batch first. */
export const BATCH_RECORDED: Record<string, number[]> = {
  "full-det": [17, 25, 30, 30],
  "partial-det": [8, 24, 30, 30],
  "full-slip": [18, 24, 30, 30],
  "partial-slip": [11, 23, 30, 30],
  "slip-0.4": [9, 19, 27, 26],
};

export interface SlipPoint {
  slip: number;
  successes: Record<AgentType, number>;
  reward: Record<AgentType, number>;
}

/** The four agent types on the 30 grids, partially observable, at each slip probability. */
export function slipSweep(levels = SLIP_LEVELS, seeds = BATCH_SEEDS): SlipPoint[] {
  return levels.map((slip) => {
    const cells = agentBatch({ fullyObservable: false, slip }, seeds);
    return { slip, successes: Object.fromEntries(cells.map((c) => [c.type, c.successes])) as Record<AgentType, number>, reward: Object.fromEntries(cells.map((c) => [c.type, c.meanReward])) as Record<AgentType, number> };
  });
}
