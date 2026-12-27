import { bottomUpConflicts, COMPONENTS, derives, diagnoses, DIAGNOSIS_CASES, toComponents, type Clause, type Component, type Observation } from "./diagnosis";

/**
 * Abduction with Horn clauses and assumables. An explanation of a set of observations is a set E of assumables such
 * that the knowledge base with E implies every observation and does not imply false; the interesting ones are the
 * minimal explanations. Unlike consistency-based diagnosis, the knowledge base also models how faults show up
 * (a broken light is dark), so an explanation must actually produce what was seen, including the lights that work.
 */

export const ABDUCIBLES: string[] = COMPONENTS.flatMap((c) => [`ok_${c}`, `broken_${c}`]);

/** The same circuit as the diagnosis lab, with fault models: how each component being broken (or a switch down) darkens a light. */
export const FAULT_CIRCUIT: Clause[] = [
  { head: "live_outside", body: [] },
  { head: "live_w1", body: ["live_outside", "ok_cb1"] },
  { head: "live_w2", body: ["live_w1", "up_s1", "ok_s1"] },
  { head: "live_w3", body: ["live_w1", "up_s2", "ok_s2"] },
  { head: "lit_l1", body: ["live_w2", "ok_l1"] },
  { head: "lit_l2", body: ["live_w3", "ok_l2"] },
  { head: "dead_w1", body: ["broken_cb1"] },
  { head: "dead_w2", body: ["dead_w1"] },
  { head: "dead_w2", body: ["down_s1"] },
  { head: "dead_w2", body: ["broken_s1"] },
  { head: "dead_w3", body: ["dead_w1"] },
  { head: "dead_w3", body: ["down_s2"] },
  { head: "dead_w3", body: ["broken_s2"] },
  { head: "dark_l1", body: ["dead_w2"] },
  { head: "dark_l1", body: ["broken_l1"] },
  { head: "dark_l2", body: ["dead_w3"] },
  { head: "dark_l2", body: ["broken_l2"] },
  ...COMPONENTS.map((c) => ({ head: "false", body: [`ok_${c}`, `broken_${c}`] })),
];

/** switch positions are facts; the lights observed are what must be explained */
export const switchFacts = (o: Observation) => [`${o.s1}_s1`, `${o.s2}_s2`];
export const toExplain = (o: Observation) => [...(o.l1 === "unknown" ? [] : [`${o.l1}_l1`]), ...(o.l2 === "unknown" ? [] : [`${o.l2}_l2`])];

const isSubset = (a: string[], b: string[]) => a.every((x) => b.includes(x));
const order = (s: string[]) => [...s].sort((a, b) => ABDUCIBLES.indexOf(a) - ABDUCIBLES.indexOf(b));
const minimal = (sets: string[][]) => sets.filter((s) => !sets.some((t) => t !== s && t.length < s.length && isSubset(t, s)));

export interface Support {
  atom: string;
  sets: string[][];
}

/**
 * Bottom-up: for every atom, the minimal sets of assumables from which it follows (facts with the empty set, each
 * assumable with itself), combined through the clauses by union until nothing changes.
 */
export function supports(o: Observation, kb = FAULT_CIRCUIT): Map<string, string[][]> {
  const labels = new Map<string, string[][]>();
  const add = (atom: string, a: string[]) => {
    const s = order([...new Set(a)]);
    const have = labels.get(atom) ?? [];
    if (have.some((h) => isSubset(h, s))) return false;
    labels.set(atom, [...have.filter((h) => !isSubset(s, h)), s]);
    return true;
  };
  for (const f of switchFacts(o)) add(f, []);
  for (const a of ABDUCIBLES) add(a, [a]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const c of kb) {
      const options = c.body.map((b) => labels.get(b) ?? []);
      if (options.some((x) => x.length === 0)) continue;
      const combine = (i: number, acc: string[]): void => {
        if (i === options.length) {
          if (add(c.head, acc)) changed = true;
          return;
        }
        for (const a of options[i]) combine(i + 1, [...acc, ...a]);
      };
      combine(0, []);
    }
  }
  return labels;
}

export interface AbductionResult {
  /** minimal support sets for each atom to be explained */
  perObservation: Support[];
  /** minimal sets of assumables that imply false */
  nogoods: string[][];
  /** unions of one support per observation that contain a nogood, before minimisation */
  rejected: string[][];
  explanations: string[][];
}

export function explain(o: Observation, kb = FAULT_CIRCUIT): AbductionResult {
  const labels = supports(o, kb);
  const nogoods = labels.get("false") ?? [];
  const goals = toExplain(o);
  const perObservation = goals.map((g) => ({ atom: g, sets: labels.get(g) ?? [] }));
  let combos: string[][] = [[]];
  for (const g of perObservation) combos = combos.flatMap((c) => g.sets.map((s) => order([...new Set([...c, ...s])])));
  const rejected = combos.filter((c) => nogoods.some((n) => isSubset(n, c)));
  const ok = combos.filter((c) => !rejected.includes(c));
  const uniq = [...new Map(ok.map((c) => [c.join(","), c])).values()];
  const explanations = minimal(uniq).sort((a, b) => a.length - b.length || a.join().localeCompare(b.join()));
  return { perObservation, nogoods, rejected, explanations };
}

/** every minimal explanation by checking all 2^10 sets of assumables */
export function explainBrute(o: Observation, kb = FAULT_CIRCUIT): string[][] {
  const facts = switchFacts(o);
  const goals = toExplain(o);
  const all: string[][] = [];
  for (let mask = 0; mask < 1 << ABDUCIBLES.length; mask++) {
    const e = ABDUCIBLES.filter((_, i) => mask & (1 << i));
    if (goals.every((g) => derives(kb, [...facts, ...e], g)) && !derives(kb, [...facts, ...e], "false")) all.push(e);
  }
  return minimal(all).sort((a, b) => a.length - b.length || a.join().localeCompare(b.join()));
}

/** the components an explanation says are broken */
export const brokenIn = (e: string[]): Component[] => e.filter((a) => a.startsWith("broken_")).map((a) => a.slice(7) as Component);

export interface CompareRow {
  id: string;
  explanations: string[][];
  /** broken components of each explanation */
  abductive: Component[][];
  /** consistency-based diagnoses of the same observations */
  consistency: Component[][];
  agree: boolean;
}

const key = (sets: Component[][]) => sets.map((s) => [...s].sort().join("+")).sort().join(";");

export function compareTable(): CompareRow[] {
  return DIAGNOSIS_CASES.map(({ id, obs }) => {
    const explanations = explain(obs).explanations;
    const abductive = explanations.map(brokenIn);
    const consistency = diagnoses(bottomUpConflicts(obs).conflicts.map(toComponents));
    return { id, explanations, abductive, consistency, agree: key(abductive) === key(consistency) };
  });
}
