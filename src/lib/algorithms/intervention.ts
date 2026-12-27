/**
 * Seeing versus doing in a three-variable causal network (entirely synthetic numbers):
 *   Z (severe case) → T (treated),  Z → R (recovered),  T → R.
 * Observing T = t: P(R | T = t) = Σ_z P(R | t, z) P(z | t), where P(z | t) ∝ P(t | z) P(z): the treated group has a different
 * mix of severe cases. Doing T = t (graph surgery): cut the arrow Z → T and set T = t for everyone, so Z keeps its prior:
 *   P(R | do(T = t)) = Σ_z P(R | t, z) P(z)   (the adjustment formula, valid because Z blocks the only back-door path).
 * Both are computed by exact enumeration on the network (the second on the mutilated network) and by the formulas.
 */
import { enumerationAsk, type BayesNet } from "./bayes";

export interface CausalParams {
  /** P(Z = severe) */
  pz: number;
  /** P(T | Z = mild), P(T | Z = severe) */
  pt: [number, number];
  /** P(R | T, Z): r[t][z], t and z as 0/1 */
  r: [[number, number], [number, number]];
}

export const SIMPSON: CausalParams = {
  pz: 0.5,
  pt: [0.2, 0.8],
  r: [
    [0.8, 0.3],
    [0.9, 0.4],
  ],
};

export function causalNet(p: CausalParams): BayesNet {
  return {
    nodes: [
      { id: "Z", name: "Severe", parents: [], cpt: [p.pz], x: 0, y: 0 },
      { id: "T", name: "Treated", parents: ["Z"], cpt: [p.pt[0], p.pt[1]], x: 0, y: 0 },
      // parents [T, Z]: index = 2t + z
      { id: "R", name: "Recovered", parents: ["T", "Z"], cpt: [p.r[0][0], p.r[0][1], p.r[1][0], p.r[1][1]], x: 0, y: 0 },
    ],
  };
}

/** The network after the intervention do(T = t): T loses its parent and is fixed. */
export function mutilated(p: CausalParams, t: boolean): BayesNet {
  const bn = causalNet(p);
  return { nodes: bn.nodes.map((n) => (n.id === "T" ? { ...n, parents: [], cpt: [t ? 1 : 0] } : n)) };
}

export interface Effects {
  /** P(R | T = 1), P(R | T = 0) by conditioning */
  seeTreated: number;
  seeUntreated: number;
  /** P(R | do(T = 1)), P(R | do(T = 0)) */
  doTreated: number;
  doUntreated: number;
  /** P(Z = severe | T = 1), P(Z = severe | T = 0) */
  severeGivenTreated: number;
  severeGivenUntreated: number;
}

export function effects(p: CausalParams): Effects {
  const bn = causalNet(p);
  const see = (t: boolean) => enumerationAsk(bn, "R", { T: t }).posterior;
  const doIt = (t: boolean) => enumerationAsk(mutilated(p, t), "R", { T: t }).posterior;
  return {
    seeTreated: see(true),
    seeUntreated: see(false),
    doTreated: doIt(true),
    doUntreated: doIt(false),
    severeGivenTreated: enumerationAsk(bn, "Z", { T: true }).posterior,
    severeGivenUntreated: enumerationAsk(bn, "Z", { T: false }).posterior,
  };
}

/** The adjustment formula term by term: P(R | t, z) · P(z) for z = mild, severe. */
export const adjustmentTerms = (p: CausalParams, t: 0 | 1): [number, number] => [p.r[t][0] * (1 - p.pz), p.r[t][1] * p.pz];

/** Expected counts out of `n` patients: [z][t] = { patients, recovered }. */
export function expectedCounts(p: CausalParams, n = 1000): { patients: number; recovered: number }[][] {
  return [0, 1].map((z) =>
    [0, 1].map((t) => {
      const pzv = z ? p.pz : 1 - p.pz;
      const ptv = t ? p.pt[z] : 1 - p.pt[z];
      const patients = n * pzv * ptv;
      return { patients, recovered: patients * p.r[t][z] };
    }),
  );
}

/** Confounder strength s: severe cases are treated with probability (1 + s) / 2, mild ones with (1 − s) / 2. */
export const CONFOUNDING = [0, 0.2, 0.4, 0.6, 0.8] as const;
export const withConfounding = (s: number, base: CausalParams = SIMPSON): CausalParams => ({ ...base, pt: [(1 - s) / 2, (1 + s) / 2] });

export interface ConfoundRow {
  s: number;
  see: number;
  do: number;
}

/** Observational and interventional differences in recovery (treated minus untreated) as confounding grows. */
export function confoundTable(base: CausalParams = SIMPSON): ConfoundRow[] {
  return CONFOUNDING.map((s) => {
    const e = effects(withConfounding(s, base));
    return { s, see: e.seeTreated - e.seeUntreated, do: e.doTreated - e.doUntreated };
  });
}
