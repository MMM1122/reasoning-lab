import { actionCost, applicable, apply, astarPlan, plan, planCost, simulatePlan, stateKey, type PlanningProblem, type StripsAction } from "./planning";
import { mulberry32 } from "@/lib/random/rng";
import { MinHeap } from "./heap";

/**
 * Merge-and-shrink: an abstraction heuristic built bottom-up instead of chosen as a pattern.
 *
 * 1. Start from one tiny transition system per fact f (its "atomic projection"): two states, f false (0) and f true
 *    (1). Every action is a label; an action that needs f runs only from 1, one that adds f leads to 1, one that
 *    deletes f leads to 0, and an action that does not mention f loops on both states.
 * 2. Merge: the synchronised product of two systems has a state for every pair, and a transition labelled a
 *    wherever both components have one labelled a. Merging every atomic projection rebuilds the real state space.
 * 3. Shrink: before a product would exceed the bound N, combine abstract states. Combining states only adds paths,
 *    so abstract goal distances can only fall: the heuristic stays admissible. Combining states with the same goal
 *    distance h keeps every h exactly. Within that, blocks are split again by bisimulation (two states stay together
 *    only if, for every label, they lead into the same blocks) while the bound allows; a bisimulation keeps every h
 *    exact through all later merges too. Only when the distinct h values alone exceed N are neighbouring h values
 *    combined, which loses information.
 * 4. States that cannot reach an abstract goal are dead ends in the real problem too and are pruned (h = ∞);
 *    states unreachable from the abstract initial state are dropped.
 *
 * The final system's goal distances form the table; a real state is mapped into it through the recorded merge
 * steps. With an unlimited bound nothing is shrunk and h equals the true cost h* on every reachable state.
 */

/** A transition system over the problem's actions. labels[l] = flat [from, to, from, to, …], or null = a self-loop everywhere. */
interface TS {
  n: number;
  labels: (Int32Array | null)[];
  goal: Uint8Array;
  init: number;
}

const UNREACHED = -1;
/** a hard ceiling on any product, so "no bound" cannot exhaust memory */
export const MAX_PRODUCT = 50000;
const DEAD = -2;

export interface MasStep {
  /** what was merged: the fact added (linear strategies) or "left ⊗ right" (non-linear) */
  fact: string;
  /** every fact in the merged system, sorted and joined by "+" */
  set?: string;
  /** the fact merged in and the number of facts in the merged system, "fact@n" */
  depth?: string;
  /** abstract states of the left and right systems just before the product (after shrinking to make room) */
  before: number;
  right: number;
  /** size of the product */
  product: number;
  /** states after pruning */
  after: number;
  /**
   * how the step shrank: none; bisim = a bisimulation that fits the bound (keeps every h, now and after later
   * merges); h = equal-h blocks only partly refined (keeps h now, may lose some later); lossy = different h combined
   */
  shrink: "none" | "bisim" | "h" | "lossy";
  /** labels (actions) still distinct after label reduction */
  labels: number;
  /**
   * per-step choice only: the share of states the bound forced together, 1 − limit / size, for the larger system
   * that had to shrink (0 when nothing shrank); the shrink strategy it picked; whether labels were reduced
   */
  choice?: { forced: number; shrink: ShrinkStrategy | null; labels: boolean; limit?: number; spread?: number; features?: StepFeatures };
}

/**
 * Merge strategies: linear-goal (goal facts first, then the fact sharing the most actions with those merged),
 * linear-random (a seeded random order of the relevant facts) and shared-labels (non-linear: repeatedly merge
 * the two systems that share the most actions that matter to both, a simplified version of the DFP idea) and
 * lookahead (non-linear: among the pairs sharing the most actions, try each merge on copies, shrink it as the real
 * merge would, and keep the pair whose product gives the start state the highest h; greedy, one step deep) and
 * lookahead-sampled (the same, scored by the mean h over states sampled by seeded random walks from the start,
 * so the score reflects the states A* will meet, not only the first one).
 */
export type MergeStrategy = "linear-goal" | "linear-random" | "shared-labels" | "lookahead" | "lookahead-sampled";
export const MERGE_STRATEGIES: MergeStrategy[] = ["linear-goal", "linear-random", "shared-labels", "lookahead", "lookahead-sampled"];
/** lookahead-sampled: states sampled by random walks (lengths 0..SAMPLE_WALK) */
export const LOOKAHEAD_SAMPLES = 40;
export const SAMPLE_WALK = 20;
/** masSearch with A* scoring: sub-problems per candidate, and the expansion cap of each */
export const SUB_PROBLEMS = 5;
export const SUB_CAP = 2000;
/** lookahead: how many candidate pairs (those sharing the most actions) are tried at each merge */
export const LOOKAHEAD_CANDIDATES = 8;

/**
 * Shrink strategies, used when a product would exceed N: "h" (default: group by goal distance, then split by
 * bisimulation while N allows), "bisim" (bisimulation alone, from goal / non-goal, stopping when N is reached) and
 * "random" (a seeded random partition into N groups: admissible, like every abstraction, but blind).
 */
export type ShrinkStrategy = "h" | "bisim" | "random";
export const SHRINK_STRATEGIES: ShrinkStrategy[] = ["h", "bisim", "random"];

export interface MasOptions {
  strategy?: MergeStrategy;
  shrink?: ShrinkStrategy;
  /** exact label reduction: actions that behave identically in every other system are treated as one */
  labelReduction?: boolean;
  /** seed for linear-random and for the sampled states of lookahead-sampled */
  seed?: number;
  /**
   * choose per merge step instead of fixing the choice: when a system must shrink, bisimulation if the bound forces at
   * most `forcedThreshold` of its states together (bisimulation then keeps h for later merges), goal-distance
   * shrinking otherwise (it keeps the current h); and reduce labels only on steps that shrink, where coarser labels
   * let shrinking lose less (on the other steps reduction only costs signature work). Overrides shrink and
   * labelReduction.
   */
  perStep?: boolean;
  forcedThreshold?: number;
  /**
   * the per-step test: "forced" (the share of states forced together, above) or "spread" (look at goal distances:
   * bisimulation only when the bound is below the number of distinct h values, so that goal-distance shrinking
   * would have to combine different h values anyway; otherwise goal distances, which then lose no h now) or "check"
   * (a one-step check: shrink the system both ways and keep the one whose own h is higher on average over states
   * sampled by seeded random walks; ties keep goal distances) or "check2" (a two-step check: shrink the larger system
   * both ways, build the product with its partner for each, and keep the shrink whose product gives the sampled
   * states the higher mean h; the losing product counts towards states built)
   */
  perStepTest?: "forced" | "spread" | "check" | "check2";
  /**
   * the states the checks (and the sampled look-ahead) score h on: "walks" (seeded random walks from the start,
   * default) or "plan" (the states along one cheapest plan from the start and their successors, found by a
   * uniform-cost search whose expansions are counted in sampleSearch; falls back to walks when it finds no plan)
   */
  checkSamples?: "walks" | "plan";
  /**
   * per-step: a fixed shrink for the larger system at each of the first shrinking steps (index i = the i-th merge
   * that must shrink); later steps and the partner system use goal distances. Used by masSearch to enumerate choices.
   */
  shrinkPlan?: ShrinkStrategy[];
  /** perStep: the larger system's shrink chosen by the fact being merged in (missing facts use goal distance); overrides shrinkPlan */
  shrinkByFact?: Record<string, ShrinkStrategy>;
  /**
   * perStep: the larger system's shrink chosen by the whole set of facts in the merged system (sorted, joined by
   * "+"), so a choice is reused only when exactly the same system is built; overrides shrinkByFact and shrinkPlan
   */
  shrinkBySet?: Record<string, ShrinkStrategy>;
  /**
   * perStep: the larger system's shrink chosen by the fact merged in together with how many facts the merged system
   * holds ("fact@n"), between the fact key (always applies) and the set key (applies only to the same system)
   */
  shrinkByDepth?: Record<string, ShrinkStrategy>;
  /** perStep: the larger system's shrink chosen by a one-split rule on what the step looks like; overrides the keyed plans */
  shrinkStump?: ShrinkStump;
}

/** What a shrinking step looks like when the choice is made, independent of the facts' names. */
export interface StepFeatures {
  /** share of the larger system's states the bound forces together, 1 − limit / size */
  forced: number;
  /** log2 of the product size the bound refused */
  logProduct: number;
  /** larger system's size ÷ the partner's */
  ratio: number;
  /** log2 of how far the refused product exceeds the bound, log2(product / N) */
  excess?: number;
  /** log2 of the bound N itself */
  logBound?: number;
}
/** The original three step features (used by the label-trained stump and by default). */
export const STEP_FEATURES: StepFeature[] = ["forced", "logProduct", "ratio"];
/** The step features plus two that know the bound. */
export const BOUND_FEATURES: StepFeature[] = ["forced", "logProduct", "ratio", "excess", "logBound"];
export type StepFeature = keyof StepFeatures;
/** A one-split rule: bisimulation or goal distance on each side of a threshold on one feature. */
export interface ShrinkStump {
  feature: StepFeature;
  threshold: number;
  below: ShrinkStrategy;
  above: ShrinkStrategy;
}
const stumpPick = (s: ShrinkStump, f: StepFeatures): ShrinkStrategy => ((f[s.feature] ?? 0) <= s.threshold ? s.below : s.above);
const stepFeatures = (bigN: number, smallN: number, limit: number, bound: number): StepFeatures => ({ forced: 1 - limit / bigN, logProduct: Math.log2(bigN * smallN), ratio: bigN / smallN, excess: Math.log2((bigN * smallN) / bound), logBound: Math.log2(bound) });

/**
 * Train a one-split rule on labelled steps: every feature, every midpoint between neighbouring values, both
 * assignments of bisimulation and goal distance. Bisimulation is rare among the voters' choices, so plain accuracy
 * would always pick "goal distance everywhere"; the rule is scored by balanced accuracy (the mean of the share of
 * bisimulation steps it calls bisimulation and the share of goal-distance steps it calls goal distance), and must beat
 * the constant rule's 0.5 to be used (the constant rule is a split at +∞).
 */
export function trainStump(examples: { features: StepFeatures; shrink: ShrinkStrategy }[]): { stump: ShrinkStump; correct: number; total: number; balanced: number } {
  const bis = examples.filter((e) => e.shrink === "bisim").length;
  const hs = examples.length - bis;
  const major: ShrinkStrategy = 2 * bis > examples.length ? "bisim" : "h";
  const score = (pick: (e: (typeof examples)[number]) => ShrinkStrategy) => {
    let tb = 0,
      th = 0;
    for (const e of examples) if (pick(e) === e.shrink) e.shrink === "bisim" ? tb++ : th++;
    return { balanced: (bis ? tb / bis : 1) / 2 + (hs ? th / hs : 1) / 2, correct: tb + th };
  };
  let best: { stump: ShrinkStump; correct: number; balanced: number } = { stump: { feature: "forced", threshold: Infinity, below: major, above: major }, ...score(() => major) };
  if (bis === 0 || hs === 0) return { ...best, total: examples.length };
  for (const feature of ["forced", "logProduct", "ratio"] as const) {
    const vals = [...new Set(examples.map((e) => e.features[feature]))].sort((a, b) => a - b);
    for (let i = 0; i + 1 < vals.length; i++) {
      const threshold = (vals[i] + vals[i + 1]) / 2;
      for (const below of ["bisim", "h"] as ShrinkStrategy[]) {
        const above: ShrinkStrategy = below === "bisim" ? "h" : "bisim";
        const sc = score((e) => (e.features[feature] <= threshold ? below : above));
        if (sc.balanced > best.balanced + 1e-12) best = { stump: { feature, threshold, below, above }, ...sc };
      }
    }
  }
  return { ...best, total: examples.length };
}

/**
 * The candidate one-split rules for a search by outcome: the two constant rules, then for every feature up to
 * `perFeature` thresholds at evenly spaced quantile midpoints of the observed step values, with both assignments.
 */
export function stumpCandidates(examples: { features: StepFeatures }[], perFeature = 4, features: StepFeature[] = STEP_FEATURES): ShrinkStump[] {
  const out: ShrinkStump[] = [
    { feature: "forced", threshold: Infinity, below: "h", above: "h" },
    { feature: "forced", threshold: Infinity, below: "bisim", above: "bisim" },
  ];
  for (const feature of features) {
    const vals = [...new Set(examples.map((e) => e.features[feature]).filter((x): x is number => x !== undefined))].sort((a, b) => a - b);
    if (vals.length < 2) continue;
    const mids = vals.slice(1).map((v, i) => (vals[i] + v) / 2);
    const picks = mids.length <= perFeature ? mids : Array.from({ length: perFeature }, (_, i) => mids[Math.floor(((i + 0.5) * mids.length) / perFeature)]);
    for (const threshold of [...new Set(picks)]) {
      out.push({ feature, threshold, below: "bisim", above: "h" });
      out.push({ feature, threshold, below: "h", above: "bisim" });
    }
  }
  return out;
}

/**
 * Choose a one-split rule by what it is for: build every candidate's abstraction on the training instances and keep
 * the one with the fewest total A* expansions (an unsolved instance counts as cap + 1). Ties keep the earlier
 * candidate, so goal distance everywhere wins unless something is strictly cheaper.
 */
export function trainStumpByExpansions(train: { seed: number; problem: PlanningProblem }[], bound: number, candidates: ShrinkStump[], cap = 20000): { stump: ShrinkStump; total: number; constant: number; tried: number } {
  let best = { stump: candidates[0], total: Infinity };
  let constant = Infinity;
  for (const stump of candidates) {
    let total = 0;
    for (const { seed, problem } of train) {
      const m = buildMas(problem, bound, { perStep: true, seed, shrinkStump: stump });
      const r = astarPlan(problem, cap, (_, st) => masValue(m, st), 1, 1);
      total += r.plan && !r.truncated ? r.expanded : cap + 1;
      if (total > best.total) break;
    }
    if (stump === candidates[0]) constant = total;
    if (total < best.total) best = { stump, total };
  }
  return { ...best, constant, tried: candidates.length };
}

/** The facts (leaves) of a merge tree. */
const factsOf = (n: MergeNode, out: string[] = []): string[] => {
  if (n.fact !== undefined && !n.left) out.push(n.fact);
  if (n.left) factsOf(n.left, out);
  if (n.right) factsOf(n.right, out);
  return out;
};

/** A node of the merge tree: a fact, or the product of two subtrees with its table (left · nRight + right → index). */
interface MergeNode {
  fact?: string;
  left?: MergeNode;
  right?: MergeNode;
  nRight: number;
  table: Int32Array;
}

export interface MasAbstraction {
  bound: number;
  strategy: MergeStrategy;
  shrink: ShrinkStrategy;
  labelReduction: boolean;
  /** shrink strategy and label reduction chosen per merge step (see MasOptions.perStep) */
  perStep: boolean;
  /** relevant facts in the order they were first merged */
  order: string[];
  steps: MasStep[];
  root: MergeNode;
  h: Float64Array;
  hInit: number;
  /** the largest system held at any point */
  peak: number;
  /** true when some shrink step had to combine different h values */
  lossy: boolean;
  /** facts that appear in no precondition and no goal, so they were left out */
  irrelevant: string[];
  /** labels left at the end (all actions when label reduction is off) */
  labels: number;
  /** lookahead: candidate merges tried on copies (each one a product and a shortest-path pass) */
  trials: number;
  /** abstract states built in products, real merges and trial merges together: a deterministic build cost */
  built: number;
  /** label reduction: transitions read to compare labels across the other systems (0 without it) */
  labelWork: number;
  /** checkSamples "plan": states expanded by the uniform-cost search that found the plan (0 otherwise) */
  sampleSearch: number;
}

function atomic(problem: PlanningProblem, f: string, initSet: Set<string>, goalSet: Set<string>): TS {
  const labels = problem.actions.map((a) => {
    const pre = a.pre.includes(f),
      add = a.add.includes(f),
      del = a.del.includes(f);
    if (!pre && !add && !del) return null;
    // STRIPS applies deletes, then adds: an action that both adds and deletes f leaves it true
    const to = add ? 1 : del ? 0 : 1;
    return pre ? Int32Array.of(1, to) : Int32Array.of(0, to, 1, to);
  });
  return { n: 2, labels, goal: goalSet.has(f) ? Uint8Array.of(0, 1) : Uint8Array.of(1, 1), init: initSet.has(f) ? 1 : 0 };
}

function product(A: TS, B: TS): TS {
  const n = A.n * B.n;
  const idx = (a: number, b: number) => a * B.n + b;
  const labels = A.labels.map((ta, l) => {
    const tb = B.labels[l];
    if (!ta && !tb) return null;
    const out: number[] = [];
    if (!ta) {
      for (let a = 0; a < A.n; a++) for (let j = 0; j < tb!.length; j += 2) out.push(idx(a, tb![j]), idx(a, tb![j + 1]));
    } else if (!tb) {
      for (let i = 0; i < ta.length; i += 2) for (let b = 0; b < B.n; b++) out.push(idx(ta[i], b), idx(ta[i + 1], b));
    } else {
      for (let i = 0; i < ta.length; i += 2) for (let j = 0; j < tb.length; j += 2) out.push(idx(ta[i], tb[j]), idx(ta[i + 1], tb[j + 1]));
    }
    return Int32Array.from(out);
  });
  const goal = new Uint8Array(n);
  for (let a = 0; a < A.n; a++) for (let b = 0; b < B.n; b++) goal[idx(a, b)] = A.goal[a] & B.goal[b];
  return { n, labels, goal, init: idx(A.init, B.init) };
}

function dijkstra(n: number, edges: number[][], sources: number[]): Float64Array {
  const d = new Float64Array(n).fill(Infinity);
  const heap = new MinHeap<[number, number]>((a, b) => a[0] - b[0]);
  for (const s of sources) {
    d[s] = 0;
    heap.push([0, s]);
  }
  while (heap.size) {
    const [ds, s] = heap.pop()!;
    if (ds > d[s]) continue;
    const e = edges[s];
    for (let i = 0; i < e.length; i += 2) {
      const nd = ds + e[i + 1];
      if (nd < d[e[i]]) {
        d[e[i]] = nd;
        heap.push([nd, e[i]]);
      }
    }
  }
  return d;
}

/** Forward distances from the initial state and backward distances to the goal states. */
function distances(T: TS, costs: number[]): { g: Float64Array; h: Float64Array } {
  const fwd: number[][] = Array.from({ length: T.n }, () => []);
  const bwd: number[][] = Array.from({ length: T.n }, () => []);
  T.labels.forEach((tr, l) => {
    if (!tr) return;
    for (let i = 0; i < tr.length; i += 2) {
      if (tr[i] === tr[i + 1]) continue;
      fwd[tr[i]].push(tr[i + 1], costs[l]);
      bwd[tr[i + 1]].push(tr[i], costs[l]);
    }
  });
  const goals: number[] = [];
  for (let s = 0; s < T.n; s++) if (T.goal[s]) goals.push(s);
  return { g: dijkstra(T.n, fwd, [T.init]), h: dijkstra(T.n, bwd, goals) };
}

/** Prune, then shrink to at most `bound` states. Returns the new system and the map old → new (or UNREACHED / DEAD). */
function shrink(T: TS, costs: number[], bound: number, strategy: ShrinkStrategy = "h", rng?: () => number): { ts: TS; map: Int32Array; how: MasStep["shrink"] } {
  const { g, h } = distances(T, costs);
  const map = new Int32Array(T.n);
  const live: number[] = [];
  for (let s = 0; s < T.n; s++) {
    if (g[s] === Infinity) map[s] = UNREACHED;
    else if (h[s] === Infinity) map[s] = DEAD;
    else live.push(s);
  }
  let how: MasStep["shrink"] = "none";
  /** split blocks by bisimulation (same labels to the same blocks) while the number of blocks stays within the bound */
  const refine = (block: Int32Array, count: number, partial = false): boolean => {
    let complete = true;
    const out: number[][] = Array.from({ length: T.n }, () => []);
    T.labels.forEach((tr, l) => {
      if (!tr) return;
      for (let i = 0; i < tr.length; i += 2) if (block[tr[i]] >= 0 && block[tr[i + 1]] >= 0) out[tr[i]].push(l, tr[i + 1]);
    });
    for (let changed = true; changed; ) {
      changed = false;
      const sig = (s: number) => {
        const e = out[s];
        const parts: string[] = [];
        for (let i = 0; i < e.length; i += 2) parts.push(`${e[i]}>${block[e[i + 1]]}`);
        return [...new Set(parts)].sort().join(",");
      };
      const members = new Map<number, number[]>();
      for (const s of live) (members.get(block[s]) ?? members.set(block[s], []).get(block[s])!).push(s);
      const next = Int32Array.from(block);
      for (const [, ms] of [...members].sort((a, b) => a[0] - b[0])) {
        const groups = new Map<string, number[]>();
        for (const s of ms) {
          const k = sig(s);
          (groups.get(k) ?? groups.set(k, []).get(k)!).push(s);
        }
        if (groups.size === 1) continue;
        let parts = [...groups.values()];
        if (count + groups.size - 1 > bound) {
          complete = false;
          const room = bound - count;
          if (!partial || room <= 0) continue;
          // split off the `room` largest groups; the rest stay together in the old block
          parts = parts.map((gr, i) => ({ gr, i })).sort((a, b) => b.gr.length - a.gr.length || a.i - b.i).map((x) => x.gr);
          const rest = parts.slice(room).flat();
          parts = [rest, ...parts.slice(0, room)];
        }
        let first = true;
        for (const gr of parts) {
          if (first) {
            first = false;
            continue;
          }
          for (const st of gr) next[st] = count;
          count++;
        }
        changed = true;
      }
      block.set(next);
    }
    for (const st of live) map[st] = block[st];
    return complete;
  };
  if (live.length <= bound) live.forEach((st, i) => (map[st] = i));
  else if (strategy === "random") {
    // any partition is an abstraction, so this stays admissible; it just ignores everything it could know
    how = "lossy";
    const r = rng ?? Math.random;
    for (const st of live) map[st] = Math.floor(r() * bound);
    // renumber the groups actually used, 0..k-1
    const used = new Map<number, number>();
    for (const st of live) map[st] = used.get(map[st]) ?? used.set(map[st], used.size).get(map[st])!;
  } else if (strategy === "bisim") {
    // bisimulation alone: start from goal / non-goal and split while the bound allows, ignoring h; a block that
    // would split into more groups than there is room for keeps its smaller groups together
    const block = new Int32Array(T.n).fill(-1);
    const hasGoal = live.some((st) => T.goal[st]),
      hasOther = live.some((st) => !T.goal[st]);
    for (const st of live) block[st] = hasGoal && hasOther ? (T.goal[st] ? 0 : 1) : 0;
    how = refine(block, hasGoal && hasOther ? 2 : 1, true) ? "bisim" : "lossy";
  } else {
    const hs = [...new Set(live.map((st) => h[st]))].sort((a, b) => a - b);
    if (hs.length > bound) {
      // combine runs of neighbouring h values into `bound` groups: the group's distance is its smallest h
      how = "lossy";
      const group = new Map<number, number>();
      hs.forEach((v, i) => group.set(v, Math.floor((i * bound) / hs.length)));
      for (const st of live) map[st] = group.get(h[st])!;
    } else {
      // start from one block per h value (exact), then split blocks by bisimulation while the bound allows
      const block = new Int32Array(T.n).fill(-1);
      const hIndex = new Map(hs.map((v, i) => [v, i]));
      for (const st of live) block[st] = hIndex.get(h[st])!;
      how = refine(block, hs.length) ? "bisim" : "h";
    }
  }
  let n = 0;
  for (let st = 0; st < T.n; st++) if (map[st] >= n) n = map[st] + 1;
  const labels = T.labels.map((tr) => {
    if (!tr) return null;
    const seen = new Set<number>();
    const out: number[] = [];
    for (let i = 0; i < tr.length; i += 2) {
      const a = map[tr[i]],
        b = map[tr[i + 1]];
      if (a < 0 || b < 0) continue;
      const k = a * n + b;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(a, b);
    }
    return Int32Array.from(out);
  });
  const goal = new Uint8Array(n);
  for (let st = 0; st < T.n; st++) if (map[st] >= 0 && T.goal[st]) goal[map[st]] = 1;
  return { ts: { n, labels, goal, init: map[T.init] }, map, how };
}

/** Linear merge order: the goal facts first, then repeatedly the fact sharing the most actions with those merged. */
export function mergeOrder(problem: PlanningProblem): { order: string[]; irrelevant: string[] } {
  const relevant = new Set<string>(problem.goal);
  for (const a of problem.actions) for (const p of a.pre) relevant.add(p);
  const all = new Set<string>(problem.init);
  for (const a of problem.actions) for (const f of [...a.add, ...a.del]) all.add(f);
  const irrelevant = [...all].filter((f) => !relevant.has(f)).sort();
  const touches = new Map<string, Set<number>>();
  problem.actions.forEach((a, i) => {
    for (const f of [...a.pre, ...a.add, ...a.del]) if (relevant.has(f)) (touches.get(f) ?? touches.set(f, new Set()).get(f)!).add(i);
  });
  const order: string[] = [];
  const chosen = new Set<number>();
  const left = new Set(relevant);
  const take = (f: string) => {
    order.push(f);
    left.delete(f);
    for (const i of touches.get(f) ?? []) chosen.add(i);
  };
  for (const gl of problem.goal) if (left.has(gl)) take(gl);
  while (left.size) {
    let best = "",
      score = -1;
    for (const f of [...left].sort()) {
      let c = 0;
      for (const i of touches.get(f) ?? []) if (chosen.has(i)) c++;
      if (c > score) [best, score] = [f, c];
    }
    take(best);
  }
  return { order, irrelevant };
}

/** Build the merge-and-shrink abstraction with at most `bound` abstract states (Infinity = no shrinking). */
/** Reachable states from seeded random walks from the start (LOOKAHEAD_SAMPLES walks of 0–SAMPLE_WALK steps). */
export function walkSamples(problem: PlanningProblem, seed: number): Set<string>[] {
  const out: Set<string>[] = [];
  const rng = mulberry32(seed * 7919 + 17);
  for (let k = 0; k < LOOKAHEAD_SAMPLES; k++) {
    let st = new Set(problem.init);
    const len = Math.floor(rng() * (SAMPLE_WALK + 1));
    for (let step = 0; step < len; step++) {
      const app = problem.actions.filter((a) => applicable(st, a));
      if (!app.length) break;
      st = apply(st, app[Math.floor(rng() * app.length)]);
    }
    out.push(st);
  }
  return out;
}

export function buildMas(problem: PlanningProblem, bound = 500, opts: MasOptions = {}): MasAbstraction {
  const strategy = opts.strategy ?? "linear-goal";
  const shrinkStrategy = opts.shrink ?? "h";
  const shrinkRng = mulberry32((opts.seed ?? 1) * 104729 + 3);
  const perStep = !!opts.perStep;
  const threshold = opts.forcedThreshold ?? 0.5;
  const labelReduction = !perStep && !!opts.labelReduction;
  /** per-step: the strategy a shrink of an n-state system to `limit` uses (the cheap test: the forced share) */
  const spreadTest = opts.perStepTest === "spread";
  /** the number of distinct finite goal distances among the reachable states of a system */
  const hSpread = (T: TS) => {
    const { g, h } = distances(T, costs);
    const vals = new Set<number>();
    for (let st = 0; st < T.n; st++) if (g[st] !== Infinity && h[st] !== Infinity) vals.add(h[st]);
    return vals.size;
  };
  const pickShrink = (T: TS, limit: number): ShrinkStrategy => (!perStep ? shrinkStrategy : spreadTest ? (hSpread(T) > limit ? "bisim" : "h") : 1 - limit / T.n <= threshold ? "bisim" : "h");
  let labelsUsed = labelReduction;
  const costs = problem.actions.map(actionCost);
  const initSet = new Set(problem.init),
    goalSet = new Set(problem.goal);
  const { order: goalOrder, irrelevant } = mergeOrder(problem);
  let order = goalOrder;
  if (strategy === "linear-random") {
    let x = (opts.seed ?? 1) >>> 0 || 1;
    const rnd = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    order = [...goalOrder].sort();
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  }
  const L = problem.actions.length;
  const alive = new Uint8Array(L).fill(1);
  const steps: MasStep[] = [];
  const base = { bound, strategy, shrink: shrinkStrategy, labelReduction, perStep, irrelevant };
  if (!order.length) return { ...base, order, steps, root: { nRight: 0, table: Int32Array.of(0, 0), fact: "" }, h: Float64Array.of(0), hInit: 0, peak: 1, lossy: false, labels: L, trials: 0, built: 0, labelWork: 0, sampleSearch: 0 };

  type Sys = { ts: TS; node: MergeNode; name: string };
  const leaf = (f: string): Sys => ({ ts: atomic(problem, f, initSet, goalSet), node: { fact: f, nRight: 0, table: Int32Array.of(0, 1) }, name: f });
  // apply a state map (old → new or negative) to a system's tree table
  const remap = (sys: Sys, map: Int32Array) => {
    const t = sys.node.table;
    for (let i = 0; i < t.length; i++) if (t[i] >= 0) t[i] = map[t[i]];
  };
  const checkTest = perStep && opts.perStepTest === "check";
  /** check2: shrink the larger system both ways, build both products, keep the one whose product gives the sampled states more h */
  const check2Test = perStep && opts.perStepTest === "check2";
  /** check: mean h of the sampled states in a shrunk copy of the system (dead counts as max h + 1, like trialSampled) */
  const sampledH = (sys: Sys, r: ReturnType<typeof shrink>) => {
    const h = distances(r.ts, costs).h;
    const idx = indicesOf(sys);
    const vals: number[] = [];
    let dead = 0;
    for (let k = 0; k < idx.length; k++) {
      const x = idx[k] >= 0 ? r.map[idx[k]] : idx[k];
      const v = x === DEAD ? Infinity : x < 0 ? 0 : h[x];
      if (Number.isFinite(v)) vals.push(v);
      else dead++;
    }
    const top = vals.length ? Math.max(...vals) + 1 : 1;
    return (vals.reduce((a, v) => a + v, 0) + dead * top) / Math.max(1, idx.length);
  };
  const lastUsed = new Map<TS, ShrinkStrategy>();
  let planIdx = 0;
  const doShrink = (sys: Sys, limit: number, force?: ShrinkStrategy): MasStep["shrink"] => {
    let r: ReturnType<typeof shrink>;
    let used: ShrinkStrategy;
    if (force) {
      used = force;
      r = shrink(sys.ts, costs, limit, used, shrinkRng);
    } else if (checkTest) {
      trials++;
      const rh = shrink(sys.ts, costs, limit, "h", shrinkRng),
        rb = shrink(sys.ts, costs, limit, "bisim", shrinkRng);
      const better = sampledH(sys, rb) > sampledH(sys, rh);
      [r, used] = better ? [rb, "bisim"] : [rh, "h"];
    } else {
      used = pickShrink(sys.ts, limit);
      r = shrink(sys.ts, costs, limit, used, shrinkRng);
    }
    lastUsed.set(r.ts, used);
    remap(sys, r.map);
    sys.ts = r.ts;
    return r.how;
  };
  const sigOf = (tr: Int32Array | null) => {
    if (!tr) return "n";
    const pairs: string[] = [];
    for (let i = 0; i < tr.length; i += 2) pairs.push(`${tr[i]}>${tr[i + 1]}`);
    return pairs.sort().join(",");
  };
  /** Exact label reduction relative to `sys`: labels identical (with equal cost) in every other system become one. */
  const reduceLabels = (sys: Sys, others: Sys[]) => {
    const groups = new Map<string, number[]>();
    for (let l = 0; l < L; l++) {
      if (!alive[l]) continue;
      for (const o of others) labelWork += 1 + (o.ts.labels[l]?.length ?? 0) / 2;
      const key = costs[l] + "|" + others.map((o) => sigOf(o.ts.labels[l])).join(";");
      (groups.get(key) ?? groups.set(key, []).get(key)!).push(l);
    }
    for (const g of groups.values()) {
      if (g.length < 2) continue;
      const [rep, ...rest] = g;
      // in `sys` the representative does whatever any member did; elsewhere they were identical already
      const union = new Set<string>();
      const out: number[] = [];
      for (const l of g) {
        const tr = sys.ts.labels[l];
        const add = (a: number, b: number) => {
          const k = `${a}>${b}`;
          if (!union.has(k)) {
            union.add(k);
            out.push(a, b);
          }
        };
        if (!tr) for (let st = 0; st < sys.ts.n; st++) add(st, st);
        else for (let i = 0; i < tr.length; i += 2) add(tr[i], tr[i + 1]);
      }
      const allNull = g.every((l) => !sys.ts.labels[l]);
      sys.ts.labels[rep] = allNull ? null : Int32Array.from(out);
      for (const l of rest) {
        alive[l] = 0;
        sys.ts.labels[l] = new Int32Array(0);
        for (const o of others) o.ts.labels[l] = new Int32Array(0);
      }
    }
  };
  const countAlive = () => alive.reduce((a, b) => a + b, 0);
  let peak = 2,
    labelWork = 0,
    lossy = false,
    trials = 0,
    built = 0;
  /** balanced shrink limits: both to √N when both are large, otherwise the larger to N / smaller */
  const limits = (na: number, nb: number): [number, number] => {
    const root = Math.max(1, Math.floor(Math.sqrt(bound)));
    if (na > root && nb > root) return [root, root];
    if (na >= nb) return [Math.max(1, Math.floor(bound / nb)), nb];
    return [na, Math.max(1, Math.floor(bound / na))];
  };
  /** lookahead: h(start) of the product of A and B after the same shrinking the real merge would do (∞ = dead) */
  const trial = (A: TS, B: TS): number => {
    trials++;
    let a = A,
      b = B;
    if (a.n * b.n > bound) {
      const [la, lb] = limits(a.n, b.n);
      if (a.n > la) a = shrink(a, costs, la, pickShrink(a, la), shrinkRng).ts;
      if (b.n > lb) b = shrink(b, costs, lb, pickShrink(b, lb), shrinkRng).ts;
    }
    if (a.n * b.n > MAX_PRODUCT) return -1;
    const P = product(a, b);
    built += P.n;
    if (P.init < 0) return Infinity;
    return distances(P, costs).h[P.init];
  };
  /** lookahead-sampled: mean h of the sampled states in the shrunk product (a dead sample counts as max h + 1) */
  const trialSampled = (A: { ts: TS; node: MergeNode }, B: { ts: TS; node: MergeNode }): number => {
    trials++;
    let a = A.ts,
      b = B.ts;
    let ma: Int32Array | null = null,
      mb: Int32Array | null = null;
    if (a.n * b.n > bound) {
      const [la, lb] = limits(a.n, b.n);
      if (a.n > la) ({ ts: a, map: ma } = shrink(a, costs, la, pickShrink(a, la), shrinkRng));
      if (b.n > lb) ({ ts: b, map: mb } = shrink(b, costs, lb, pickShrink(b, lb), shrinkRng));
    }
    if (a.n * b.n > MAX_PRODUCT) return -1;
    const P = product(a, b);
    built += P.n;
    if (P.init < 0) return Infinity;
    const h = distances(P, costs).h;
    const ia = indicesOf(A),
      ib = indicesOf(B);
    const vals: number[] = [];
    let dead = 0;
    for (let k = 0; k < samples.length; k++) {
      let x = ia[k],
        y = ib[k];
      if (x >= 0 && ma) x = ma[x];
      if (y >= 0 && mb) y = mb[y];
      // DEAD: provably no plan; UNREACHED cannot happen for a reachable state, and reads as 0 like in masValue
      const v = x === DEAD || y === DEAD ? Infinity : x < 0 || y < 0 ? 0 : h[x * b.n + y];
      if (Number.isFinite(v)) vals.push(v);
      else dead++;
    }
    const top = vals.length ? Math.max(...vals) + 1 : 1;
    return (vals.reduce((s2, v) => s2 + v, 0) + dead * top) / Math.max(1, samples.length);
  };
  /** mean h of the sampled states in a built product of (possibly shrunk) A and B (dead counts as max h + 1) */
  const productSampledH = (A: Sys, ma: Int32Array | null, B: Sys, mb: Int32Array | null, P: TS, bn: number): number => {
    if (P.init < 0) return Infinity;
    const h = distances(P, costs).h;
    const ia = indicesOf(A),
      ib = indicesOf(B);
    const vals: number[] = [];
    let dead = 0;
    for (let k = 0; k < samples.length; k++) {
      let x = ia[k],
        y = ib[k];
      if (x >= 0 && ma) x = ma[x];
      if (y >= 0 && mb) y = mb[y];
      const v = x === DEAD || y === DEAD ? Infinity : x < 0 || y < 0 ? 0 : h[x * bn + y];
      if (Number.isFinite(v)) vals.push(v);
      else dead++;
    }
    const top = vals.length ? Math.max(...vals) + 1 : 1;
    return (vals.reduce((s2, v) => s2 + v, 0) + dead * top) / Math.max(1, samples.length);
  };
  /** check2: try both shrinks of the larger system on the real product; returns the shrink used and the winning product */
  const twoStepShrink = (A: Sys, B: Sys, la: number, lb: number, bigIsA: boolean): { how: MasStep["shrink"]; used: ShrinkStrategy; P: TS } => {
    trials++;
    const big = bigIsA ? A : B,
      small = bigIsA ? B : A;
    const lBig = bigIsA ? la : lb,
      lSmall = bigIsA ? lb : la;
    const rs = small.ts.n > lSmall ? shrink(small.ts, costs, lSmall, pickShrink(small.ts, lSmall), shrinkRng) : null;
    let best: { score: number; r: ReturnType<typeof shrink>; used: ShrinkStrategy; P: TS } | null = null;
    for (const used of ["h", "bisim"] as ShrinkStrategy[]) {
      const r = shrink(big.ts, costs, lBig, used, shrinkRng);
      const sn = rs ? rs.ts.n : small.ts.n;
      if (r.ts.n * sn > MAX_PRODUCT) throw new Error(`The product would hold ${r.ts.n * sn} states; choose a smaller bound.`);
      const [aTs, bTs] = bigIsA ? [r.ts, rs ? rs.ts : small.ts] : [rs ? rs.ts : small.ts, r.ts];
      const P = product(aTs, bTs);
      built += P.n;
      const [ma, mb] = bigIsA ? [r.map, rs ? rs.map : null] : [rs ? rs.map : null, r.map];
      const score = productSampledH(A, ma, B, mb, P, bTs.n);
      // ties keep h (the cheaper shrink is tried first)
      if (!best || score > best.score) best = { score, r, used, P };
    }
    const rank = { none: 0, bisim: 1, h: 2, lossy: 3 };
    let how: MasStep["shrink"] = best!.r.how;
    if (rs) {
      if (rank[rs.how] > rank[how]) how = rs.how;
      remap(small, rs.map);
      small.ts = rs.ts;
    }
    remap(big, best!.r.map);
    big.ts = best!.r.ts;
    return { how, used: best!.used, P: best!.P };
  };
  const mergeTwo = (A: Sys, B: Sys, others: Sys[], describe: string): Sys => {
    const mustShrink = A.ts.n * B.ts.n > bound;
    const merged = [...factsOf(A.node), ...factsOf(B.node)];
    const setKey = merged.sort().join("+");
    const depthKey = `${describe}@${merged.length}`;
    const reduce = labelReduction || (perStep && mustShrink);
    if (reduce) {
      labelsUsed = true;
      reduceLabels(A, [B, ...others]);
      reduceLabels(B, [A, ...others]);
    }
    let choice: MasStep["choice"];
    if (perStep) {
      choice = { forced: 0, shrink: null, labels: reduce };
      if (A.ts.n * B.ts.n > bound) {
        const [la, lb] = limits(A.ts.n, B.ts.n);
        const big = A.ts.n - la >= B.ts.n - lb ? { ts: A.ts, l: la } : { ts: B.ts, l: lb };
        const smallN = big.ts === A.ts ? B.ts.n : A.ts.n;
        if (big.ts.n > big.l) choice = { forced: 1 - big.l / big.ts.n, shrink: checkTest || check2Test ? null : pickShrink(big.ts, big.l), labels: reduce, limit: big.l, features: stepFeatures(big.ts.n, smallN, big.l, bound), ...(spreadTest ? { spread: hSpread(big.ts) } : {}) };
      }
    }
    const bigIsA = A.ts.n * B.ts.n > bound && (() => {
      const [la, lb] = limits(A.ts.n, B.ts.n);
      return A.ts.n - la >= B.ts.n - lb;
    })();
    let how = "none" as MasStep["shrink"];
    const worse = (x: MasStep["shrink"]) => {
      const rank = { none: 0, bisim: 1, h: 2, lossy: 3 };
      if (rank[x] > rank[how]) how = x;
    };
    let ready: TS | null = null;
    if (A.ts.n * B.ts.n > bound) {
      const [la, lb] = limits(A.ts.n, B.ts.n);
      if (check2Test && (bigIsA ? A.ts.n > la : B.ts.n > lb)) {
        const t = twoStepShrink(A, B, la, lb, bigIsA);
        worse(t.how);
        ready = t.P;
        if (choice) choice.shrink = t.used;
      } else if (perStep && (opts.shrinkPlan || opts.shrinkByFact || opts.shrinkBySet || opts.shrinkByDepth || opts.shrinkStump)) {
        const bigShrinks = bigIsA ? A.ts.n > la : B.ts.n > lb;
        const mine = bigShrinks ? (opts.shrinkStump ? stumpPick(opts.shrinkStump, bigIsA ? stepFeatures(A.ts.n, B.ts.n, la, bound) : stepFeatures(B.ts.n, A.ts.n, lb, bound)) : opts.shrinkByDepth ? (opts.shrinkByDepth[depthKey] ?? "h") : opts.shrinkBySet ? (opts.shrinkBySet[setKey] ?? "h") : opts.shrinkByFact ? (opts.shrinkByFact[describe] ?? "h") : (opts.shrinkPlan![planIdx++] ?? "h")) : "h";
        if (A.ts.n > la) worse(doShrink(A, la, bigIsA ? mine : "h"));
        if (B.ts.n > lb) worse(doShrink(B, lb, bigIsA ? "h" : mine));
        if (choice && bigShrinks) choice.shrink = mine;
      } else {
        if (A.ts.n > la) worse(doShrink(A, la));
        if (B.ts.n > lb) worse(doShrink(B, lb));
      }
    }
    if (checkTest && choice && choice.limit !== undefined) choice.shrink = lastUsed.get(bigIsA ? A.ts : B.ts) ?? null;
    if (how === "lossy") lossy = true;
    if (A.ts.n * B.ts.n > MAX_PRODUCT) throw new Error(`The product would hold ${A.ts.n * B.ts.n} states; choose a smaller bound.`);
    // check2 already built (and counted) the winning product
    const P = ready ?? product(A.ts, B.ts);
    if (!ready) built += P.n;
    peak = Math.max(peak, P.n, A.ts.n, B.ts.n);
    const post = shrink(P, costs, Infinity);
    const node: MergeNode = { left: A.node, right: B.node, nRight: B.ts.n, table: Int32Array.from(post.map) };
    steps.push({ fact: describe, set: setKey, depth: depthKey, before: A.ts.n, right: B.ts.n, product: P.n, after: post.ts.n, shrink: how, labels: labelsUsed ? countAlive() : L, ...(choice ? { choice } : {}) });
    return { ts: post.ts, node, name: `[${steps.length}]` };
  };

  let result: Sys;
  // lookahead-sampled: reachable states from seeded random walks, and each live system's abstract state for them
  const samples: Set<string>[] = [];
  let sampleSearch = 0;
  if ((strategy === "lookahead-sampled" || (perStep && (opts.perStepTest === "check" || opts.perStepTest === "check2"))) && opts.checkSamples === "plan") {
    const r = plan(problem, "ucs", 50000);
    sampleSearch = r.expanded;
    if (r.plan) {
      const seen = new Set<string>();
      const push = (st: Set<string>) => {
        const k = stateKey(st);
        if (samples.length < LOOKAHEAD_SAMPLES && !seen.has(k)) {
          seen.add(k);
          samples.push(st);
        }
      };
      const along = simulatePlan(problem.init, r.plan).map((x) => new Set(x));
      along.forEach(push);
      // then their successors: the states A* puts on its frontier next to the plan
      for (const st of along) for (const a of problem.actions) if (applicable(st, a)) push(apply(st, a));
    }
  }
  if ((strategy === "lookahead-sampled" || (perStep && (opts.perStepTest === "check" || opts.perStepTest === "check2"))) && !samples.length) {
    samples.push(...walkSamples(problem, opts.seed ?? 1));
  }
  const sampleIdx = new Map<MergeNode, Int32Array>();
  const indicesOf = (sys: { node: MergeNode }) => {
    let r = sampleIdx.get(sys.node);
    if (!r) sampleIdx.set(sys.node, (r = Int32Array.from(samples, (st) => evalNode(sys.node, st))));
    return r;
  };
  if (strategy === "shared-labels" || strategy === "lookahead" || strategy === "lookahead-sampled") {
    let live: Sys[] = order.map(leaf);
    while (live.length > 1) {
      // candidate pairs ranked by labels that are not self-loops in both, then by smaller product
      const relevant = live.map((sy) => {
        const set: number[] = [];
        sy.ts.labels.forEach((tr, l) => alive[l] && tr !== null && set.push(l));
        return new Set(set);
      });
      const pairs: { i: number; j: number; shared: number; size: number }[] = [];
      for (let i = 0; i < live.length; i++)
        for (let j = i + 1; j < live.length; j++) {
          let shared = 0;
          for (const l of relevant[i]) if (relevant[j].has(l)) shared++;
          pairs.push({ i, j, shared, size: live[i].ts.n * live[j].ts.n });
        }
      pairs.sort((p, q) => q.shared - p.shared || p.size - q.size || p.i - q.i || p.j - q.j);
      let { i: bi, j: bj } = pairs[0];
      if (strategy === "lookahead" || strategy === "lookahead-sampled") {
        let bestH = -2,
          bestSize = Infinity;
        for (const p of pairs.slice(0, LOOKAHEAD_CANDIDATES)) {
          const hv = strategy === "lookahead" ? trial(live[p.i].ts, live[p.j].ts) : trialSampled(live[p.i], live[p.j]);
          if (hv > bestH || (hv === bestH && p.size < bestSize)) [bi, bj, bestH, bestSize] = [p.i, p.j, hv, p.size];
          if (hv === Infinity) break;
        }
      }
      const A = live[bi],
        B = live[bj];
      const others = live.filter((_, k) => k !== bi && k !== bj);
      const merged = mergeTwo(A, B, others, `${A.name} ⊗ ${B.name}`);
      live = [...others, merged];
      if (merged.ts.init < 0) {
        live = [merged];
        break;
      }
    }
    result = live[0];
  } else {
    const all = order.map(leaf);
    let T = all[0];
    // prune the first fact's system (unreachable or dead values)
    const first = shrink(T.ts, costs, Infinity);
    remap(T, first.map);
    T.ts = first.ts;
    for (let k = 1; k < all.length && T.ts.init >= 0; k++) T = mergeTwo(T, all[k], all.slice(k + 1), order[k]);
    result = T;
  }
  const T = result.ts;
  const h = T.init >= 0 ? distances(T, costs).h : Float64Array.of();
  return { ...base, order, steps, root: result.node, h, hInit: T.init >= 0 ? h[T.init] : Infinity, peak, lossy, labels: labelsUsed ? countAlive() : L, trials, built, labelWork, sampleSearch };
}

function evalNode(n: MergeNode, s: Set<string>): number {
  if (n.fact !== undefined && !n.left) return n.table[s.has(n.fact) ? 1 : 0];
  const a = evalNode(n.left!, s);
  if (a < 0) return a;
  const b = evalNode(n.right!, s);
  if (b < 0) return b;
  return n.table[a * n.nRight + b];
}

/** The abstract distance of a real state: ∞ for a recognised dead end, 0 for a state the abstraction never reached. */
export function masValue(m: MasAbstraction, state: Iterable<string>): number {
  if (!m.order.length) return 0;
  if (m.hInit === Infinity && !m.h.length) return Infinity;
  const cur = evalNode(m.root, new Set(state));
  if (cur === DEAD) return Infinity;
  if (cur < 0) return 0;
  return m.h[cur];
}

const cache = new WeakMap<PlanningProblem, Map<number, MasAbstraction>>();
export function masAbstraction(problem: PlanningProblem, bound = 500): MasAbstraction {
  let byBound = cache.get(problem);
  if (!byBound) cache.set(problem, (byBound = new Map()));
  let m = byBound.get(bound);
  if (!m) byBound.set(bound, (m = buildMas(problem, bound)));
  return m;
}

/** Merge-and-shrink heuristic with the default bound of 500 abstract states. Admissible. */
export function hMAS(problem: PlanningProblem, state: Iterable<string>): number {
  return masValue(masAbstraction(problem), state);
}

export interface MasRow {
  bound: number;
  /** set when this bound could not be built (the product limit) */
  error?: string;
  steps: MasStep[];
  hInit: number;
  peak: number;
  lossy: boolean;
  buildMs: number;
  expanded: number;
  cost: number | null;
  truncated: boolean;
  /** labels left after label reduction (all actions when it is off) */
  labels: number;
  /** lookahead only: candidate merges tried on copies */
  trials: number;
}

export interface MasSweep {
  strategy: MergeStrategy;
  labelReduction: boolean;
  /** all actions, before any label reduction */
  actions: number;
  order: string[];
  irrelevant: string[];
  /** the cheapest plan's cost (uniform-cost search), null when none was found */
  hStar: number | null;
  ucsExpanded: number;
  rows: MasRow[];
}

/** Build the abstraction at each bound and run A* with it; uniform-cost search once for h* and the baseline. */
export function masSweep(problem: PlanningProblem, bounds: number[], cap = 20000, onRow?: (done: number, total: number) => void, opts: MasOptions = {}): MasSweep {
  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  const cost = (plan: StripsAction[] | null) => (plan ? planCost(plan) : null);
  const ucs = astarPlan(problem, cap, () => 0, 1, 1);
  let { order } = mergeOrder(problem);
  const { irrelevant } = mergeOrder(problem);
  const rows: MasRow[] = bounds.map((bound, i) => {
    const t0 = now();
    let row: MasRow;
    try {
      const m = buildMas(problem, bound, opts);
      order = m.order;
      const buildMs = now() - t0;
      const r = astarPlan(problem, cap, (_, s) => masValue(m, s), 1, 1);
      row = { bound, steps: m.steps, hInit: m.hInit, peak: m.peak, lossy: m.lossy, buildMs, expanded: r.expanded, cost: cost(r.plan), truncated: r.truncated, labels: m.labels, trials: m.trials };
    } catch (e) {
      row = { bound, error: (e as Error).message, steps: [], hInit: 0, peak: 0, lossy: false, buildMs: now() - t0, expanded: 0, cost: null, truncated: false, labels: problem.actions.length, trials: 0 };
    }
    onRow?.(i + 1, bounds.length);
    return row;
  });
  return { strategy: opts.strategy ?? "linear-goal", labelReduction: !!opts.labelReduction, actions: problem.actions.length, order, irrelevant, hStar: cost(ucs.plan), ucsExpanded: ucs.expanded, rows };
}

export interface MasCompareRow extends MasRow {
  strategy: MergeStrategy;
  labelReduction: boolean;
}

/** Every merge strategy, with and without label reduction, at one bound. */
export function masCompare(problem: PlanningProblem, bound: number, cap = 20000, seed = 1, onRow?: (done: number, total: number) => void): { hStar: number | null; rows: MasCompareRow[] } {
  const combos = MERGE_STRATEGIES.flatMap((strategy) => [false, true].map((labelReduction) => ({ strategy, labelReduction })));
  let hStar: number | null = null;
  const rows = combos.map((c, i) => {
    const sw = masSweep(problem, [bound], cap, undefined, { ...c, seed });
    hStar = sw.hStar;
    onRow?.(i + 1, combos.length);
    return { ...sw.rows[0], ...c };
  });
  return { hStar, rows };
}

/** step axis: goal-distance shrinking with labels reduced every step, or the per-step choice (forced share at 10% / 25%, or the goal-distance spread) */
export type StepVariant = "h-labels" | "step-10" | "step-25" | "step-spread" | "step-check" | "step-check2" | "step-check-plan" | "step-search-4" | "step-search-4-astar" | "step-search-4-astar-2" | "step-search-4-shared";
export type MasLeagueVariant = MergeStrategy | ShrinkStrategy | StepVariant;

export interface MasLeagueRow {
  seed: number;
  /** the merge strategy, the shrink strategy, or the step variant, by axis */
  variant: MasLeagueVariant;
  strategy: MergeStrategy;
  shrink: ShrinkStrategy;
  labelReduction: boolean;
  /** per-step choice: the threshold on the forced share (null when the choice is fixed or uses the spread test) */
  threshold: number | null;
  /** fixed settings, or the per-step test used */
  rule: "fixed" | "forced" | "spread" | "check" | "check2" | "search" | "search-astar" | "search-astar-2" | "search-shared";
  /** the checks: states scored on (random walks, or along a cheapest plan and its successors) */
  samples: "walks" | "plan";
  /** states expanded to choose: the plan search for plan samples, or the sub-problem A* runs for search-astar (else 0; search-shared pays them on the first instance only) */
  sampleSearch: number;
  /** per-step choice: shrinks that picked bisimulation, of all shrinks; label reductions (all variants) */
  bisimShrinks: number;
  shrinks: number;
  labelWork: number;
  error?: string;
  hInit: number;
  /** the optimal cost found by A* with the abstraction (null when the cap was hit) */
  cost: number | null;
  expanded: number;
  built: number;
  trials: number;
  buildMs: number;
}

export interface MasLeagueSummary {
  variant: MasLeagueVariant;
  solved: number;
  /** means over the seeds every variant solved */
  meanExpanded: number | null;
  meanRatio: number | null;
  meanBuilt: number;
  meanBuildMs: number;
  meanLabelWork: number;
}

export type MasLeagueAxis = "merge" | "shrink" | "step";

/**
 * Every merge strategy (goal-distance shrinking), or every shrink strategy (goal-first merging), with no label
 * reduction, at one bound on seeded random instances of a league domain. The step axis compares, with goal-first
 * merging: goal-distance shrinking alone, with labels reduced at every step, and the per-step choice at two thresholds.
 */
export function masLeague(problems: { seed: number; problem: PlanningProblem }[], bound: number, cap = 20000, onRow?: (done: number, total: number) => void, axis: MasLeagueAxis = "merge"): { rows: MasLeagueRow[]; summary: MasLeagueSummary[]; common: number } {
  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  type Combo = { variant: MasLeagueVariant; strategy: MergeStrategy; shrink: ShrinkStrategy; labelReduction: boolean; threshold: number | null; rule: MasLeagueRow["rule"]; samples: MasLeagueRow["samples"] };
  const fixed = (variant: MasLeagueVariant, strategy: MergeStrategy, shrink: ShrinkStrategy, labelReduction = false): Combo => ({ variant, strategy, shrink, labelReduction, threshold: null, rule: "fixed", samples: "walks" });
  const combos: Combo[] =
    axis === "merge"
      ? MERGE_STRATEGIES.map((strategy) => fixed(strategy, strategy, "h"))
      : axis === "shrink"
        ? SHRINK_STRATEGIES.map((shrink) => fixed(shrink, "linear-goal", shrink))
        : [
            fixed("h", "linear-goal", "h"),
            fixed("h-labels", "linear-goal", "h", true),
            { ...fixed("step-10", "linear-goal", "h"), threshold: 0.1, rule: "forced" },
            { ...fixed("step-25", "linear-goal", "h"), threshold: 0.25, rule: "forced" },
            { ...fixed("step-spread", "linear-goal", "h"), rule: "spread" },
            { ...fixed("step-check", "linear-goal", "h"), rule: "check" },
            { ...fixed("step-check2", "linear-goal", "h"), rule: "check2" },
            { ...fixed("step-check-plan", "linear-goal", "h"), rule: "check", samples: "plan" },
            { ...fixed("step-search-4", "linear-goal", "h"), rule: "search" },
            { ...fixed("step-search-4-astar", "linear-goal", "h"), rule: "search-astar" },
            { ...fixed("step-search-4-astar-2", "linear-goal", "h"), rule: "search-astar-2" },
            { ...fixed("step-search-4-shared", "linear-goal", "h"), rule: "search-shared" },
          ];
  // search-shared: the shrink plan chosen by A* scoring on the first instance, reused on the others
  let sharedPlan: ShrinkStrategy[] | null = null;
  const rows: MasLeagueRow[] = [];
  problems.forEach(({ seed, problem }, i) => {
    for (const c of combos) {
      const t0 = now();
      try {
        const shared = c.rule === "search-shared" && sharedPlan ? buildMas(problem, bound, { perStep: true, shrinkPlan: sharedPlan, seed }) : null;
        const m = shared
          ? shared
          : c.rule === "search" || c.rule === "search-astar" || c.rule === "search-astar-2" || c.rule === "search-shared"
            ? masSearch(problem, bound, 4, seed, c.rule === "search" ? "h" : "astar", c.rule === "search-astar-2" ? { problems: 2, cap: 500 } : {})
            : buildMas(problem, bound, { strategy: c.strategy, shrink: c.shrink, seed, labelReduction: c.labelReduction, ...(c.rule === "forced" ? { perStep: true, forcedThreshold: c.threshold! } : c.rule === "spread" || c.rule === "check" || c.rule === "check2" ? { perStep: true, perStepTest: c.rule, checkSamples: c.samples } : {}) });
        if (c.rule === "search-shared" && !shared) sharedPlan = (m as MasAbstraction & { plan: ShrinkStrategy[] }).plan;
        const buildMs = now() - t0;
        const r = astarPlan(problem, cap, (_, st) => masValue(m, st), 1, 1);
        const chosen = m.steps.filter((x) => x.choice?.shrink);
        rows.push({ seed, ...c, hInit: m.hInit, cost: r.plan && !r.truncated ? planCost(r.plan) : null, expanded: r.expanded, built: m.built, trials: m.trials, buildMs, bisimShrinks: chosen.filter((x) => x.choice!.shrink === "bisim").length, shrinks: chosen.length, labelWork: m.labelWork, sampleSearch: "scoreExpanded" in m ? (m as { scoreExpanded: number }).scoreExpanded : m.sampleSearch });
      } catch (e) {
        rows.push({ seed, ...c, error: (e as Error).message, hInit: 0, cost: null, expanded: 0, built: 0, trials: 0, buildMs: now() - t0, bisimShrinks: 0, shrinks: 0, labelWork: 0, sampleSearch: 0 });
      }
    }
    onRow?.(i + 1, problems.length);
  });
  const seeds = problems.map((p) => p.seed);
  const common = seeds.filter((sd) => rows.filter((r) => r.seed === sd).every((r) => r.cost !== null));
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const summary = combos.map(({ variant }) => {
    const mine = rows.filter((r) => r.variant === variant);
    const c = mine.filter((r) => common.includes(r.seed));
    return {
      variant,
      solved: mine.filter((r) => r.cost !== null).length,
      meanExpanded: mean(c.map((r) => r.expanded)),
      meanRatio: mean(c.filter((r) => r.cost! > 0).map((r) => r.hInit / r.cost!)),
      meanBuilt: mean(mine.map((r) => r.built)) ?? 0,
      meanBuildMs: mean(mine.map((r) => r.buildMs)) ?? 0,
      meanLabelWork: mean(mine.map((r) => r.labelWork)) ?? 0,
    };
  });
  return { rows, summary, common: common.length };
}

/**
 * Non-greedy shrink choice: enumerate goal distance or bisimulation for the larger system at each of the first k
 * shrinking steps (2^k complete abstractions; fewer when there are fewer shrinking steps), score each finished
 * abstraction by its mean h on the walk samples (a dead sample counts as max h + 1), and keep the best (ties keep
 * the earlier one, so all goal distances wins a tie). Every state built by every abstraction is counted. With
 * scoreBy "astar", each abstraction is instead scored by the A* expansions it needs on up to SUB_PROBLEMS small
 * problems that start from sampled states other than the start (fewer is better; those expansions are counted in
 * scoreExpanded), so the real problem's answer is never used.
 */
export function masSearch(problem: PlanningProblem, bound: number, k: number, seed = 1, scoreBy: "h" | "astar" = "h", sub: { problems?: number; cap?: number } = {}): MasAbstraction & { combos: number; plan: ShrinkStrategy[]; scoreExpanded: number; scoreGain: number } {
  const subProblems = sub.problems ?? SUB_PROBLEMS,
    subCap = sub.cap ?? SUB_CAP;
  const base = buildMas(problem, bound, { perStep: true, shrinkPlan: [], seed });
  const shrinking = base.steps.filter((x) => x.choice?.limit !== undefined).length;
  const kk = Math.min(k, shrinking);
  const samples = walkSamples(problem, seed);
  // astar scoring: up to SUB_PROBLEMS sampled states (not the start, not goal states) become starts of small searches
  const startKey = stateKey(new Set(problem.init));
  const subStarts: Set<string>[] = [];
  if (scoreBy === "astar") {
    const seen = new Set<string>([startKey]);
    for (const st of samples) {
      const key = stateKey(st);
      if (seen.has(key) || problem.goal.every((g) => st.has(g))) continue;
      seen.add(key);
      subStarts.push(st);
      if (subStarts.length >= subProblems) break;
    }
  }
  let scoreExpanded = 0;
  // higher is better for both: mean sampled h, or minus the A* expansions summed over the sub-problems
  const score = (m: MasAbstraction) => {
    if (scoreBy === "astar") {
      let total = 0;
      for (const st of subStarts) {
        const r = astarPlan({ ...problem, init: [...st] }, subCap, (_, x) => masValue(m, x), 1, 1);
        total += r.expanded;
      }
      scoreExpanded += total;
      return -total;
    }
    const vals = samples.map((st) => masValue(m, st));
    const fin = vals.filter(Number.isFinite);
    const top = fin.length ? Math.max(...fin) + 1 : 1;
    return vals.reduce((a, v) => a + (Number.isFinite(v) ? v : top), 0) / Math.max(1, vals.length);
  };
  let best = { m: base, s: score(base), plan: [] as ShrinkStrategy[] };
  const baseScore = best.s;
  let built = base.built;
  for (let mask = 1; mask < 1 << kk; mask++) {
    const plan = Array.from({ length: kk }, (_, i) => ((mask >> i) & 1 ? "bisim" : "h") as ShrinkStrategy);
    const m = buildMas(problem, bound, { perStep: true, shrinkPlan: plan, seed });
    built += m.built;
    const sc = score(m);
    if (sc > best.s) best = { m, s: sc, plan };
  }
  // how much better the chosen abstraction scored than all goal distances (sub-problem expansions saved, or mean h gained)
  return { ...best.m, built, trials: 1 << kk, combos: 1 << kk, plan: best.plan, scoreExpanded, scoreGain: best.s - baseScore };
}

/**
 * Head-room for masSearch, not a method: the fewest A* expansions among the same 2^k abstractions (it runs A* with
 * each one, so it uses the answer it is meant to predict). The gap to masSearch's pick is what the scoring loses.
 */
export function masSearchOracle(problem: PlanningProblem, bound: number, k: number, seed = 1, cap = 20000): { expanded: number; plan: ShrinkStrategy[] } {
  const base = buildMas(problem, bound, { perStep: true, shrinkPlan: [], seed });
  const kk = Math.min(k, base.steps.filter((x) => x.choice?.limit !== undefined).length);
  let best = { expanded: Infinity, plan: [] as ShrinkStrategy[] };
  for (let mask = 0; mask < 1 << kk; mask++) {
    const plan = Array.from({ length: kk }, (_, i) => ((mask >> i) & 1 ? "bisim" : "h") as ShrinkStrategy);
    const m = mask ? buildMas(problem, bound, { perStep: true, shrinkPlan: plan, seed }) : base;
    const e = astarPlan(problem, cap, (_, st) => masValue(m, st), 1, 1).expanded;
    if (e < best.expanded) best = { expanded: e, plan };
  }
  return best;
}


export interface MasVoteRow {
  seed: number;
  /** A* expansions with goal-distance shrinking (labels reduced on shrinking steps, as with the plan), with the voted plan, and (held-out only) with the instance's own A*-scored search; null when the cap was hit */
  h: number | null;
  shared: number | null;
  own?: number | null;
  /** the own search's scoring expansions */
  ownScoring?: number;
}

export interface MasVoteResult {
  /** the plan masSearch (A* scoring) chose on each training instance, and the position-by-position majority (ties: goal distance) */
  plans: ShrinkStrategy[][];
  vote: ShrinkStrategy[];
  /** scoring expansions spent on the training instances, in total */
  trainScoring: number;
  heldOut: MasVoteRow[];
  larger: MasVoteRow[];
}

/**
 * An honest test of a shared shrink plan: choose it by majority vote over the A*-scored plans of the training
 * instances, then measure it on held-out instances (against goal-distance shrinking and each instance's own
 * A*-scored search) and on larger instances of the same domain (against goal-distance shrinking). No test instance
 * takes part in the choice.
 */
export function masVoteTest(train: { seed: number; problem: PlanningProblem }[], heldOut: { seed: number; problem: PlanningProblem }[], larger: { seed: number; problem: PlanningProblem }[], bound: number, k = 4, cap = 20000, onRow?: (done: number, total: number) => void): MasVoteResult {
  const total = train.length + heldOut.length + larger.length;
  let done = 0;
  const tick = () => onRow?.(++done, total);
  const ex = (problem: PlanningProblem, m: MasAbstraction) => {
    const r = astarPlan(problem, cap, (_, st) => masValue(m, st), 1, 1);
    return r.plan && !r.truncated ? r.expanded : null;
  };
  let trainScoring = 0;
  const plans = train.map(({ seed, problem }) => {
    const m = masSearch(problem, bound, k, seed, "astar");
    trainScoring += m.scoreExpanded;
    tick();
    return m.plan;
  });
  const len = Math.max(0, ...plans.map((p) => p.length));
  const vote = Array.from({ length: len }, (_, i) => (2 * plans.filter((p) => p[i] === "bisim").length > plans.length ? "bisim" : "h") as ShrinkStrategy);
  const row = (seed: number, problem: PlanningProblem, own: boolean): MasVoteRow => {
    // goal distance at every shrink, with the same per-step label reduction as the plan, so labels are not counted as the plan's gain
    const r: MasVoteRow = { seed, h: ex(problem, buildMas(problem, bound, { perStep: true, shrinkPlan: [], seed })), shared: ex(problem, buildMas(problem, bound, { perStep: true, shrinkPlan: vote, seed })) };
    if (own) {
      const m = masSearch(problem, bound, k, seed, "astar");
      r.own = ex(problem, m);
      r.ownScoring = m.scoreExpanded;
    }
    tick();
    return r;
  };
  return { plans, vote, trainScoring, heldOut: heldOut.map((x) => row(x.seed, x.problem, true)), larger: larger.map((x) => row(x.seed, x.problem, false)) };
}

export interface MasVoteSizeRow {
  /**
   * count: the first n training instances vote, one vote each; weighted: the first n vote, each weighted by how much
   * its scored plan beat all goal distances on its sub-problems (a voter that found nothing better weighs 0);
   * transfer: the first n vote at another bound (`from`) and the plan is used at this bound
   */
  kind: "count" | "weighted" | "transfer" | "fact" | "fact-transfer" | "set" | "set-transfer" | "depth" | "depth-transfer" | "stump" | "stump-transfer" | "stump-exp" | "stump-exp-transfer";
  n: number;
  from?: number;
  /** position-keyed plan (count, weighted, transfer) */
  vote: ShrinkStrategy[];
  /** fact-keyed plan (fact, fact-transfer): the shrink chosen when this fact is merged in */
  byFact?: Record<string, ShrinkStrategy>;
  /** set-keyed plan (set, set-transfer): the shrink chosen when exactly this set of facts has been merged */
  bySet?: Record<string, ShrinkStrategy>;
  /** depth-keyed plan (depth, depth-transfer): the shrink chosen when this fact is merged in as the n-th fact */
  byDepth?: Record<string, ShrinkStrategy>;
  /** stump rows: the one-split rule trained on the voters' steps, and how many of those steps it reproduces */
  stump?: ShrinkStump;
  stumpFit?: { correct: number; total: number; balanced: number };
  /** stump-exp rows: total training expansions of the chosen rule and of goal distance everywhere, and candidates tried */
  stumpExp?: { total: number; constant: number; tried: number };
  /**
   * keyed rows: the share of the held-out instances' shrinking steps (goal-distance build) whose key, the fact or the
   * set, appears among the choices of at least one voter, i.e. how often a voter has anything to say at all
   */
  matched?: number;
  /** scoring expansions spent on the voters */
  scoring: number;
  /** mean A* expansions on the held-out instances: goal distance (same label reduction) and the voted plan, over instances both solve */
  meanH: number | null;
  meanShared: number | null;
}

const majority = (plans: ShrinkStrategy[][], weights?: number[]): ShrinkStrategy[] => {
  const len = Math.max(0, ...plans.map((p) => p.length));
  const w = (j: number) => (weights ? weights[j] : 1);
  return Array.from({ length: len }, (_, i) => {
    const bisim = plans.reduce((a, p, j) => a + (p[i] === "bisim" ? w(j) : 0), 0);
    const h = plans.reduce((a, p, j) => a + (p[i] === "bisim" ? 0 : w(j)), 0);
    return (bisim > h ? "bisim" : "h") as ShrinkStrategy;
  });
};

/**
 * How many training instances the vote needs, and two variations: the A*-scored plans of the training instances are
 * computed once, the first n of them vote (n in sizes), the five vote weighted by their scored gain, and (with
 * transferFrom) the first three vote at another bound. Every plan is tested on the same held-out instances.
 */
export function masVoteSizes(train: { seed: number; problem: PlanningProblem }[], heldOut: { seed: number; problem: PlanningProblem }[], bound: number, sizes = [1, 3, 5], k = 4, cap = 20000, onRow?: (done: number, total: number) => void, transferFrom?: number): MasVoteSizeRow[] {
  const transferN = 3;
  const total = train.length + heldOut.length + (transferFrom !== undefined ? transferN : 0);
  let done = 0;
  const search = (b: number) => ({ seed, problem }: { seed: number; problem: PlanningProblem }) => {
    const m = masSearch(problem, b, k, seed, "astar");
    onRow?.(++done, total);
    const examples = m.steps.filter((st) => st.choice?.limit !== undefined && st.choice.shrink && st.choice.features).map((st) => ({ features: st.choice!.features!, shrink: st.choice!.shrink! }));
    return { plan: m.plan, byFact: shrinksByFact(m), bySet: shrinksBySet(m), byDepth: shrinksByDepth(m), examples, scoring: m.scoreExpanded, gain: m.scoreGain };
  };
  const searched = train.map(search(bound));
  const elsewhere = transferFrom !== undefined ? train.slice(0, transferN).map(search(transferFrom)) : [];
  const ex = (problem: PlanningProblem, m: MasAbstraction) => {
    const r = astarPlan(problem, cap, (_, st) => masValue(m, st), 1, 1);
    return r.plan && !r.truncated ? r.expanded : null;
  };
  // test each distinct plan once per held-out instance
  const cache = new Map<string, (number | null)[]>();
  const heldOutSteps: MasStep[][] = [];
  const baseline = heldOut.map(({ seed, problem }) => {
    const m = buildMas(problem, bound, { perStep: true, shrinkPlan: [], seed });
    heldOutSteps.push(m.steps.filter((st) => st.choice?.limit !== undefined && st.choice.shrink));
    const h = ex(problem, m);
    onRow?.(++done, total);
    return h;
  });
  const matched = (maps: Record<string, ShrinkStrategy>[], key: (st: MasStep) => string | undefined) => {
    const known = new Set(maps.flatMap((m) => Object.keys(m)));
    const all = heldOutSteps.flat();
    return all.length ? all.filter((st) => known.has(key(st) ?? "")).length / all.length : 0;
  };
  const test = (plan: ShrinkStrategy[], byFact?: Record<string, ShrinkStrategy>, bySet?: Record<string, ShrinkStrategy>, byDepth?: Record<string, ShrinkStrategy>, stump?: ShrinkStump) => {
    if (stump) {
      const key = `stump:${JSON.stringify(stump)}`;
      const trivial = stump.below === "h" && stump.above === "h";
      if (!cache.has(key)) cache.set(key, heldOut.map(({ seed, problem }, i) => (trivial ? baseline[i] : ex(problem, buildMas(problem, bound, { perStep: true, seed, shrinkStump: stump })))));
      return cache.get(key)!;
    }
    const key = byDepth ? `depth:${JSON.stringify(Object.entries(byDepth).sort())}` : bySet ? `set:${JSON.stringify(Object.entries(bySet).sort())}` : byFact ? `fact:${JSON.stringify(Object.entries(byFact).sort())}` : plan.join(",");
    const keyed = byDepth ?? bySet ?? byFact;
    const trivial = keyed ? !Object.values(keyed).some((x) => x === "bisim") : plan.every((x) => x === "h");
    if (!cache.has(key)) cache.set(key, heldOut.map(({ seed, problem }, i) => (trivial ? baseline[i] : ex(problem, buildMas(problem, bound, { perStep: true, seed, ...(byDepth ? { shrinkByDepth: byDepth } : bySet ? { shrinkBySet: bySet } : byFact ? { shrinkByFact: byFact } : { shrinkPlan: plan }) })))));
    return cache.get(key)!;
  };
  const row = (kind: MasVoteSizeRow["kind"], n: number, vote: ShrinkStrategy[], scoring: number, from?: number, byFact?: Record<string, ShrinkStrategy>, bySet?: Record<string, ShrinkStrategy>, byDepth?: Record<string, ShrinkStrategy>, stump?: ShrinkStump): MasVoteSizeRow => {
    const shared = test(vote, byFact, bySet, byDepth, stump);
    const ok = heldOut.map((_, j) => j).filter((j) => baseline[j] !== null && shared[j] !== null);
    const mean = (xs: (number | null)[]) => (ok.length ? ok.reduce((a, j) => a + (xs[j] as number), 0) / ok.length : null);
    return { kind, n, ...(from !== undefined ? { from } : {}), vote, ...(byFact ? { byFact } : {}), ...(bySet ? { bySet } : {}), ...(byDepth ? { byDepth } : {}), ...(stump ? { stump } : {}), scoring, meanH: mean(baseline), meanShared: mean(shared) };
  };
  const sum = (xs: { scoring: number }[]) => xs.reduce((a, x) => a + x.scoring, 0);
  const rows = sizes.map((n) => row("count", n, majority(searched.slice(0, n).map((x) => x.plan)), sum(searched.slice(0, n))));
  const all = searched.slice(0, Math.max(...sizes));
  rows.push(row("weighted", all.length, majority(all.map((x) => x.plan), all.map((x) => x.gain)), sum(all)));
  // the same three voters, with their choices keyed by the fact merged in instead of by position
  const three = searched.slice(0, transferN);
  const byFactKey = (st: MasStep) => st.fact;
  const bySetKey = (st: MasStep) => st.set;
  const byDepthKey = (st: MasStep) => st.depth;
  rows.push({ ...row("fact", three.length, [], sum(three), undefined, voteByFact(three.map((x) => x.byFact))), matched: matched(three.map((x) => x.byFact), byFactKey) });
  // and keyed by the whole set of facts already merged, so a choice applies only to the very same system
  rows.push({ ...row("set", three.length, [], sum(three), undefined, undefined, voteByFact(three.map((x) => x.bySet))), matched: matched(three.map((x) => x.bySet), bySetKey) });
  // and keyed by the fact with how many facts are already merged: between the two
  rows.push({ ...row("depth", three.length, [], sum(three), undefined, undefined, undefined, voteByFact(three.map((x) => x.byDepth))), matched: matched(three.map((x) => x.byDepth), byDepthKey) });
  // and by a one-split rule on what the step looks like, trained on the same voters' steps
  const stumpRow = (kind: "stump" | "stump-transfer", voters: typeof three, from?: number) => {
    const fit = trainStump(voters.flatMap((x) => x.examples));
    return { ...row(kind, voters.length, [], sum(voters), from, undefined, undefined, undefined, fit.stump), stumpFit: { correct: fit.correct, total: fit.total, balanced: fit.balanced } };
  };
  rows.push(stumpRow("stump", three));
  // and the same kind of rule chosen by what it does: the fewest A* expansions on the voters' own instances
  const stumpExpRow = (kind: "stump-exp" | "stump-exp-transfer", voters: typeof three, b: number, from?: number) => {
    const fit = trainStumpByExpansions(train.slice(0, voters.length), b, stumpCandidates(voters.flatMap((x) => x.examples)), cap);
    return { ...row(kind, voters.length, [], sum(voters), from, undefined, undefined, undefined, fit.stump), stumpExp: { total: fit.total, constant: fit.constant, tried: fit.tried } };
  };
  rows.push(stumpExpRow("stump-exp", three, bound));
  if (transferFrom !== undefined) {
    rows.push(row("transfer", transferN, majority(elsewhere.map((x) => x.plan)), sum(elsewhere), transferFrom));
    rows.push({ ...row("fact-transfer", transferN, [], sum(elsewhere), transferFrom, voteByFact(elsewhere.map((x) => x.byFact))), matched: matched(elsewhere.map((x) => x.byFact), byFactKey) });
    rows.push({ ...row("set-transfer", transferN, [], sum(elsewhere), transferFrom, undefined, voteByFact(elsewhere.map((x) => x.bySet))), matched: matched(elsewhere.map((x) => x.bySet), bySetKey) });
    rows.push(stumpRow("stump-transfer", elsewhere, transferFrom));
    rows.push(stumpExpRow("stump-exp-transfer", elsewhere, transferFrom, transferFrom));
    rows.push({ ...row("depth-transfer", transferN, [], sum(elsewhere), transferFrom, undefined, undefined, voteByFact(elsewhere.map((x) => x.byDepth))), matched: matched(elsewhere.map((x) => x.byDepth), byDepthKey) });
  }
  return rows;
}

/** The shrink choices of a finished per-step abstraction, keyed by the fact merged in at each shrinking step. */
export function shrinksByFact(m: MasAbstraction): Record<string, ShrinkStrategy> {
  const out: Record<string, ShrinkStrategy> = {};
  for (const st of m.steps) if (st.choice?.limit !== undefined && st.choice.shrink) out[st.fact] = st.choice.shrink;
  return out;
}

/** The shrink choices of a finished per-step abstraction, keyed by the set of facts in the merged system. */
export function shrinksBySet(m: MasAbstraction): Record<string, ShrinkStrategy> {
  const out: Record<string, ShrinkStrategy> = {};
  for (const st of m.steps) if (st.choice?.limit !== undefined && st.choice.shrink && st.set !== undefined) out[st.set] = st.choice.shrink;
  return out;
}

/** The shrink choices of a finished per-step abstraction, keyed by "fact@n" (the fact merged in as the n-th fact). */
export function shrinksByDepth(m: MasAbstraction): Record<string, ShrinkStrategy> {
  const out: Record<string, ShrinkStrategy> = {};
  for (const st of m.steps) if (st.choice?.limit !== undefined && st.choice.shrink && st.depth !== undefined) out[st.depth] = st.choice.shrink;
  return out;
}

/** Majority vote per fact (a voter without the fact votes goal distance; ties keep goal distance). */
export function voteByFact(maps: Record<string, ShrinkStrategy>[]): Record<string, ShrinkStrategy> {
  const facts = new Set(maps.flatMap((m) => Object.keys(m)));
  const out: Record<string, ShrinkStrategy> = {};
  for (const f of facts) if (2 * maps.filter((m) => m[f] === "bisim").length > maps.length) out[f] = "bisim";
  return out;
}

export interface MasBoundRow {
  /** the bound the rule is tested at, on the held-out instances */
  testBound: number;
  /** step: the three step features; bound: plus the excess over the bound and log N */
  featureSet: "step" | "bound";
  /** the bounds it was chosen at, on the training instances */
  trainBounds: number[];
  stump: ShrinkStump;
  tried: number;
  /** mean held-out A* expansions with goal distance and with the rule, over instances both solve */
  meanH: number | null;
  meanShared: number | null;
}

/**
 * Shrink rules chosen across bounds: for each bound in turn, the one-split rule (candidates from the training
 * instances' steps at the other bounds) that minimises the training instances' A* expansions summed over the other
 * bounds, each bound's total divided by goal distance's so no bound dominates; then tested at the left-out bound on
 * the held-out instances. Rules chosen at each single other bound are tested there too, for comparison.
 */
export function masStumpAcrossBounds(train: { seed: number; problem: PlanningProblem }[], heldOut: { seed: number; problem: PlanningProblem }[], bounds = [4, 9, 64], cap = 20000, onRow?: (done: number, total: number) => void, featureSets: ("step" | "bound")[] = ["step"]): MasBoundRow[] {
  const ex = (problem: PlanningProblem, m: MasAbstraction) => {
    const r = astarPlan(problem, cap, (_, st) => masValue(m, st), 1, 1);
    return r.plan && !r.truncated ? r.expanded : null;
  };
  const examples = new Map<number, { features: StepFeatures }[]>();
  for (const b of bounds)
    examples.set(
      b,
      train.flatMap(({ seed, problem }) =>
        buildMas(problem, b, { perStep: true, shrinkPlan: [], seed })
          .steps.filter((st) => st.choice?.limit !== undefined && st.choice.features)
          .map((st) => ({ features: st.choice!.features! })),
      ),
    );
  // training spend of a rule at one bound (unsolved counts cap + 1), cached
  const trainCache = new Map<string, number>();
  const trainTotal = (stump: ShrinkStump, b: number) => {
    const key = `${b}:${JSON.stringify(stump)}`;
    if (!trainCache.has(key)) trainCache.set(key, train.reduce((a, { seed, problem }) => a + (ex(problem, buildMas(problem, b, { perStep: true, seed, shrinkStump: stump })) ?? cap + 1), 0));
    return trainCache.get(key)!;
  };
  const testCache = new Map<string, (number | null)[]>();
  const tested = (stump: ShrinkStump, b: number) => {
    const key = `${b}:${JSON.stringify(stump)}`;
    if (!testCache.has(key)) testCache.set(key, heldOut.map(({ seed, problem }) => ex(problem, buildMas(problem, b, { perStep: true, seed, shrinkStump: stump }))));
    return testCache.get(key)!;
  };
  const constant: ShrinkStump = { feature: "forced", threshold: Infinity, below: "h", above: "h" };
  const choose = (bs: number[], fset: "step" | "bound") => {
    const cands = stumpCandidates(bs.flatMap((b) => examples.get(b)!), 4, fset === "bound" ? BOUND_FEATURES : STEP_FEATURES);
    let best = { stump: cands[0], score: Infinity };
    for (const stump of cands) {
      const score = bs.reduce((a, b) => a + trainTotal(stump, b) / Math.max(1, trainTotal(constant, b)), 0);
      if (score < best.score - 1e-12) best = { stump, score };
    }
    return { stump: best.stump, tried: cands.length };
  };
  const rows: MasBoundRow[] = [];
  const total = featureSets.length * bounds.length * bounds.length;
  let done = 0;
  for (const fset of featureSets)
  for (const tb of bounds) {
    const others = bounds.filter((b) => b !== tb);
    for (const bs of [others, ...others.map((b) => [b])]) {
      const { stump, tried } = choose(bs, fset);
      const base = tested(constant, tb);
      const mine = tested(stump, tb);
      const ok = heldOut.map((_, j) => j).filter((j) => base[j] !== null && mine[j] !== null);
      const mean = (xs: (number | null)[]) => (ok.length ? ok.reduce((a, j) => a + (xs[j] as number), 0) / ok.length : null);
      rows.push({ testBound: tb, featureSet: fset, trainBounds: bs, stump, tried, meanH: mean(base), meanShared: mean(mine) });
      onRow?.(++done, total);
    }
  }
  return rows;
}
