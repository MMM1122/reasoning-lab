/**
 * Consistency-based diagnosis with Horn clauses and assumables. Each component c has an assumable ok_c ("c works
 * normally"); the knowledge base says how the system behaves when its components are ok, and integrity constraints
 * (clauses with head false) say which observations are incompatible. A conflict is a set of assumables that, with the
 * knowledge base and the observations, implies false; a diagnosis is a minimal set of components whose being abnormal
 * resolves every conflict, that is, a minimal hitting set of the minimal conflicts.
 */

export interface Clause {
  head: string;
  body: string[];
}

export const COMPONENTS = ["cb1", "s1", "s2", "l1", "l2"] as const;
export type Component = (typeof COMPONENTS)[number];
export const assumable = (c: Component) => `ok_${c}`;

/** Outside power through breaker cb1 to wire w1, then through switch s1 to light l1 and through switch s2 to light l2. */
export const CIRCUIT: Clause[] = [
  { head: "live_outside", body: [] },
  { head: "live_w1", body: ["live_outside", "ok_cb1"] },
  { head: "live_w2", body: ["live_w1", "up_s1", "ok_s1"] },
  { head: "live_w3", body: ["live_w1", "up_s2", "ok_s2"] },
  { head: "lit_l1", body: ["live_w2", "ok_l1"] },
  { head: "lit_l2", body: ["live_w3", "ok_l2"] },
  { head: "false", body: ["dark_l1", "lit_l1"] },
  { head: "false", body: ["dark_l2", "lit_l2"] },
];

export type LightObs = "lit" | "dark" | "unknown";
export interface Observation {
  s1: "up" | "down";
  s2: "up" | "down";
  l1: LightObs;
  l2: LightObs;
}
export const observationFacts = (o: Observation): string[] => [
  ...(o.s1 === "up" ? ["up_s1"] : []),
  ...(o.s2 === "up" ? ["up_s2"] : []),
  ...(o.l1 === "unknown" ? [] : [`${o.l1}_l1`]),
  ...(o.l2 === "unknown" ? [] : [`${o.l2}_l2`]),
];
export const obsKey = (o: Observation) => `${o.s1}-${o.s2}-${o.l1}-${o.l2}`;

/** Forward chaining from the given true atoms. */
export function derives(kb: Clause[], facts: string[], goal: string): boolean {
  const known = new Set(facts);
  let changed = true;
  while (changed) {
    changed = false;
    for (const c of kb)
      if (!known.has(c.head) && c.body.every((b) => known.has(b))) {
        known.add(c.head);
        changed = true;
      }
  }
  return known.has(goal);
}

const subsets = <T>(xs: readonly T[]): T[][] => xs.reduce<T[][]>((acc, x) => [...acc, ...acc.map((s) => [...s, x])], [[]]);
const isSubset = <T>(a: T[], b: T[]) => a.every((x) => b.includes(x));
const minimal = <T>(sets: T[][]) => sets.filter((s) => !sets.some((t) => t !== s && t.length < s.length && isSubset(t, s)));

/** Minimal conflicts by brute force: every set of components whose ok assumables, with the observations, derive false. */
export function conflictsBrute(o: Observation, kb = CIRCUIT): Component[][] {
  const bad = subsets(COMPONENTS).filter((s) => derives(kb, [...observationFacts(o), ...s.map(assumable)], "false"));
  return minimal(bad);
}

export interface LabelStep {
  atom: string;
  /** The assumables this derivation of the atom depends on. */
  assumptions: string[];
  /** The clause used (index into the knowledge base), or -1 for an assumable or an observation. */
  clause: number;
}
/**
 * Bottom-up conflict finding: derive pairs (atom, A) meaning "atom follows if the assumables in A hold", starting from
 * the observations (with A empty) and each assumable a (with A = {a}); a clause combines one pair per body atom by
 * union. A pair is kept only if no pair for the same atom has a subset of its assumables. The pairs for false are the
 * minimal conflicts.
 */
export function bottomUpConflicts(o: Observation, kb = CIRCUIT): { steps: LabelStep[]; conflicts: string[][] } {
  const steps: LabelStep[] = [];
  const labels = new Map<string, string[][]>();
  const add = (atom: string, a: string[], clause: number) => {
    const sorted = [...a].sort();
    const have = labels.get(atom) ?? [];
    if (have.some((h) => isSubset(h, sorted))) return false;
    labels.set(atom, [...have.filter((h) => !isSubset(sorted, h)), sorted]);
    steps.push({ atom, assumptions: sorted, clause });
    return true;
  };
  for (const f of observationFacts(o)) add(f, [], -1);
  for (const c of COMPONENTS) add(assumable(c), [assumable(c)], -1);
  let changed = true;
  while (changed) {
    changed = false;
    kb.forEach((c, ci) => {
      const options = c.body.map((b) => labels.get(b) ?? []);
      if (options.some((x) => x.length === 0)) return;
      const combine = (i: number, acc: string[]): void => {
        if (i === options.length) {
          if (add(c.head, [...new Set(acc)], ci)) changed = true;
          return;
        }
        for (const a of options[i]) combine(i + 1, [...acc, ...a]);
      };
      combine(0, []);
    });
  }
  return { steps, conflicts: labels.get("false") ?? [] };
}

/** Minimal hitting sets of the conflicts (each conflict given as components). */
export function diagnoses(conflicts: Component[][]): Component[][] {
  const hits = subsets(COMPONENTS).filter((s) => conflicts.every((c) => c.some((x) => s.includes(x))));
  return minimal(hits).sort((a, b) => a.length - b.length || COMPONENTS.indexOf(a[0]) - COMPONENTS.indexOf(b[0]));
}

export const toComponents = (a: string[]) => a.map((x) => x.replace(/^ok_/, "") as Component).sort((p, q) => COMPONENTS.indexOf(p) - COMPONENTS.indexOf(q));

export const DIAGNOSIS_CASES: { id: string; obs: Observation }[] = [
  { id: "bothDark", obs: { s1: "up", s2: "up", l1: "dark", l2: "dark" } },
  { id: "oneDark", obs: { s1: "up", s2: "up", l1: "dark", l2: "lit" } },
  { id: "switchDown", obs: { s1: "up", s2: "down", l1: "dark", l2: "dark" } },
  { id: "allWell", obs: { s1: "up", s2: "up", l1: "lit", l2: "lit" } },
  { id: "unseen", obs: { s1: "up", s2: "up", l1: "dark", l2: "unknown" } },
];

export interface DiagnosisRow {
  id: string;
  conflicts: Component[][];
  diagnoses: Component[][];
  singles: number;
}
export function diagnosisTable(): DiagnosisRow[] {
  return DIAGNOSIS_CASES.map(({ id, obs }) => {
    const conflicts = bottomUpConflicts(obs).conflicts.map(toComponents);
    const d = diagnoses(conflicts);
    return { id, conflicts, diagnoses: d, singles: d.filter((x) => x.length === 1).length };
  });
}
