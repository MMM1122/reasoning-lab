/**
 * The tiger problem, a two-state partially observable MDP. A tiger is behind the left or the right door. Listening
 * costs 1 and reports the tiger's side correctly with probability 0.85; opening the tiger's door costs 100, the other
 * door pays 10, and after either door is opened the tiger is placed again at random (the belief resets to 0.5).
 * The belief b is P(tiger left). Finite-horizon values are computed exactly as upper envelopes of α-vectors, one per
 * conditional plan, with no discounting.
 */

export type TigerAction = "listen" | "openLeft" | "openRight";
export type TigerObs = "hearLeft" | "hearRight";

export interface TigerModel {
  accuracy: number;
  listenCost: number;
  tigerCost: number;
  reward: number;
}
export const TIGER: TigerModel = { accuracy: 0.85, listenCost: 1, tigerCost: 100, reward: 10 };
export const TIGER_ACTIONS: TigerAction[] = ["listen", "openLeft", "openRight"];

/** Bayes' rule after listening. */
export function beliefUpdate(b: number, o: TigerObs, m: TigerModel = TIGER): number {
  const pLeft = o === "hearLeft" ? m.accuracy : 1 - m.accuracy;
  const pRight = o === "hearLeft" ? 1 - m.accuracy : m.accuracy;
  const num = pLeft * b;
  return num / (num + pRight * (1 - b));
}
export function observationProbability(b: number, o: TigerObs, m: TigerModel = TIGER): number {
  return o === "hearLeft" ? m.accuracy * b + (1 - m.accuracy) * (1 - b) : (1 - m.accuracy) * b + m.accuracy * (1 - b);
}

/** Immediate reward of an action in each state: [tiger left, tiger right]. */
export function reward(a: TigerAction, m: TigerModel = TIGER): [number, number] {
  if (a === "listen") return [-m.listenCost, -m.listenCost];
  return a === "openLeft" ? [-m.tigerCost, m.reward] : [m.reward, -m.tigerCost];
}

/** An α-vector: the value of following one conditional plan, in each state, and the plan's first action. */
export interface Alpha {
  left: number;
  right: number;
  action: TigerAction;
  /** the plan written out, e.g. "listen; left → openRight, right → listen" */
  plan: string;
}

export const alphaValue = (v: Alpha, b: number) => b * v.left + (1 - b) * v.right;

/** Keep only the vectors that are strictly best somewhere on [0, 1] (exact for lines over one belief dimension). */
export function prune(vs: Alpha[]): Alpha[] {
  // dedupe equal lines, keeping the first
  const uniq: Alpha[] = [];
  for (const v of vs) if (!uniq.some((u) => Math.abs(u.left - v.left) < 1e-9 && Math.abs(u.right - v.right) < 1e-9)) uniq.push(v);
  // candidate breakpoints: 0, 1 and every pairwise intersection inside (0, 1)
  const pts = new Set<number>([0, 1]);
  for (let i = 0; i < uniq.length; i++)
    for (let j = i + 1; j < uniq.length; j++) {
      const a = uniq[i], c = uniq[j];
      const den = a.left - a.right - (c.left - c.right);
      if (Math.abs(den) < 1e-12) continue;
      const x = (c.right - a.right) / den;
      if (x > 0 && x < 1) pts.add(x);
    }
  const xs = [...pts].sort((p, q) => p - q);
  const probes = [...xs];
  for (let k = 0; k + 1 < xs.length; k++) probes.push((xs[k] + xs[k + 1]) / 2);
  const keep = new Set<number>();
  for (const x of probes) {
    let best = -1, bestV = -Infinity;
    uniq.forEach((v, k) => {
      const val = alphaValue(v, x);
      if (val > bestV + 1e-9) {
        bestV = val;
        best = k;
      }
    });
    keep.add(best);
  }
  return uniq.filter((_, k) => keep.has(k)).sort((p, q) => p.right - p.left - (q.right - q.left));
}

/** α-vectors for horizons 1..H (index 0 holds horizon 1). */
export function tigerAlphas(H: number, m: TigerModel = TIGER): Alpha[][] {
  const out: Alpha[][] = [];
  let prev: Alpha[] = [{ left: 0, right: 0, action: "listen", plan: "" }];
  for (let h = 1; h <= H; h++) {
    const cand: Alpha[] = [];
    // opening first, so that when opening now and listening first are worth the same the plan that acts now is kept
    for (const a of ["openLeft", "openRight", "listen"] as TigerAction[]) {
      const [rl, rr] = reward(a, m);
      if (a === "listen") {
        for (const vl of prev)
          for (const vr of prev) {
            // state stays; observation depends on the state
            const left = rl + m.accuracy * vl.left + (1 - m.accuracy) * vr.left;
            const right = rr + (1 - m.accuracy) * vl.right + m.accuracy * vr.right;
            cand.push({ left, right, action: a, plan: h === 1 ? a : `${a}; left → ${vl.plan.split(";")[0]}, right → ${vr.plan.split(";")[0]}` });
          }
      } else {
        // the tiger is re-placed at random and the observation carries no information, so one continuation plan
        for (const v of prev) {
          const cont = 0.5 * v.left + 0.5 * v.right;
          cand.push({ left: rl + cont, right: rr + cont, action: a, plan: h === 1 ? a : `${a}; then ${v.plan.split(";")[0]}` });
        }
      }
    }
    prev = prune(cand);
    out.push(prev);
  }
  return out;
}

export function bestAt(vs: Alpha[], b: number): Alpha {
  return vs.reduce((best, v) => (alphaValue(v, b) > alphaValue(best, b) + 1e-9 ? v : best));
}

/** Beliefs where the best first action changes, with the action on each interval. */
export function policyRegions(vs: Alpha[]): { from: number; to: number; action: TigerAction }[] {
  const regions: { from: number; to: number; action: TigerAction }[] = [];
  const N = 20000;
  let cur = bestAt(vs, 0).action;
  let start = 0;
  for (let k = 1; k <= N; k++) {
    const b = k / N;
    const a = bestAt(vs, b).action;
    if (a !== cur) {
      // refine the switch point by bisection
      let lo = (k - 1) / N, hi = b;
      for (let it = 0; it < 40; it++) {
        const mid = (lo + hi) / 2;
        if (bestAt(vs, mid).action === cur) lo = mid;
        else hi = mid;
      }
      regions.push({ from: start, to: hi, action: cur });
      start = hi;
      cur = a;
    }
  }
  regions.push({ from: start, to: 1, action: cur });
  return regions;
}

/** Brute-force check: expectimax over the belief tree (observations as chance nodes) to depth H. */
export function beliefTreeValue(b: number, H: number, m: TigerModel = TIGER): number {
  if (H === 0) return 0;
  let best = -Infinity;
  for (const a of TIGER_ACTIONS) {
    const [rl, rr] = reward(a, m);
    let v = b * rl + (1 - b) * rr;
    if (a === "listen") for (const o of ["hearLeft", "hearRight"] as TigerObs[]) v += observationProbability(b, o, m) * beliefTreeValue(beliefUpdate(b, o, m), H - 1, m);
    else v += beliefTreeValue(0.5, H - 1, m);
    best = Math.max(best, v);
  }
  return best;
}

/** Value of each first action at belief b with h steps left, acting optimally afterwards. */
export function qValues(b: number, h: number, m: TigerModel = TIGER): Record<TigerAction, number> {
  const out = {} as Record<TigerAction, number>;
  for (const a of TIGER_ACTIONS) {
    const [rl, rr] = reward(a, m);
    let v = b * rl + (1 - b) * rr;
    if (a === "listen") for (const o of ["hearLeft", "hearRight"] as TigerObs[]) v += observationProbability(b, o, m) * beliefTreeValue(beliefUpdate(b, o, m), h - 1, m);
    else v += beliefTreeValue(0.5, h - 1, m);
    out[a] = v;
  }
  return out;
}

/** Candidate plans generated at each horizon before pruning: 2·|previous| openings plus |previous|² listening plans. */
export function candidateCounts(H: number, m: TigerModel = TIGER): { candidates: number; kept: number }[] {
  const alphas = tigerAlphas(H, m);
  let prev = 1;
  return alphas.map((vs) => {
    const candidates = 2 * prev + prev * prev;
    prev = vs.length;
    return { candidates, kept: vs.length };
  });
}
