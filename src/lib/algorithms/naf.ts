/**
 * Negation as failure. A knowledge base of clauses `h <- b1 & ... & not c1 & ...` is read under the
 * complete-knowledge assumption: an atom that cannot be derived is false, so `not c` holds when c has failed.
 * For a stratified knowledge base (no atom depends negatively on itself) the consequences are computed bottom-up one
 * stratum at a time: an atom's stratum is at least that of every atom in a positive body literal and greater than that of
 * every atom under `not`, so each `not c` is decided only after everything that could derive c has been tried.
 */

export interface NafClause {
  head: string;
  pos: string[];
  neg: string[];
}

const ATOM = /^[a-z][a-z0-9_]*$/;

/** Parse lines like `flies <- bird & not abnormal.` and facts like `sparrow.`; `%` starts a comment. */
export function parseNaf(text: string): NafClause[] {
  const out: NafClause[] = [];
  text.split("\n").forEach((raw, k) => {
    const line = raw.replace(/%.*/, "").trim();
    if (!line) return;
    const body = line.replace(/\.$/, "");
    const [h, b] = body.split("<-").map((s) => s.trim());
    if (!ATOM.test(h)) throw new Error(`line ${k + 1}: "${h}" is not an atom`);
    const pos: string[] = [],
      neg: string[] = [];
    if (b !== undefined)
      for (const lit of b.split("&").map((s) => s.trim())) {
        const m = /^not\s+(.+)$/.exec(lit);
        const a = (m ? m[1] : lit).trim();
        if (!ATOM.test(a)) throw new Error(`line ${k + 1}: "${lit}" is not a literal`);
        (m ? neg : pos).push(a);
      }
    out.push({ head: h, pos, neg });
  });
  return out;
}

export const atomsOf = (kb: NafClause[]) => [...new Set(kb.flatMap((c) => [c.head, ...c.pos, ...c.neg]))].sort();

/** Strata by fixpoint, or the atoms on a negative cycle when the knowledge base is not stratified. */
export function stratify(kb: NafClause[]): { strata: Record<string, number> } | { cycle: string[] } {
  const atoms = atomsOf(kb);
  const s: Record<string, number> = Object.fromEntries(atoms.map((a) => [a, 0]));
  for (let round = 0; round <= atoms.length + 1; round++) {
    let changed = false;
    for (const c of kb) {
      const need = Math.max(0, ...c.pos.map((a) => s[a]), ...c.neg.map((a) => s[a] + 1));
      if (need > s[c.head]) {
        s[c.head] = need;
        changed = true;
      }
    }
    if (!changed) return { strata: s };
  }
  return { cycle: atoms.filter((a) => s[a] > atoms.length) };
}

export interface NafStep {
  atom: string;
  clause: number;
  stratum: number;
  /** the atoms under `not` in the clause used, each of which had failed */
  failed: string[];
}

export interface NafResult {
  strata: Record<string, number>;
  steps: NafStep[];
  derived: string[];
}

/** Bottom-up consequences of a stratified knowledge base, stratum by stratum; null if it is not stratified. */
export function nafConsequences(kb: NafClause[]): NafResult | null {
  const st = stratify(kb);
  if ("cycle" in st) return null;
  const strata = st.strata;
  const top = Math.max(0, ...Object.values(strata));
  const derived = new Set<string>();
  const steps: NafStep[] = [];
  for (let level = 0; level <= top; level++) {
    let changed = true;
    while (changed) {
      changed = false;
      kb.forEach((c, k) => {
        if (strata[c.head] !== level || derived.has(c.head)) return;
        if (c.pos.every((a) => derived.has(a)) && c.neg.every((a) => !derived.has(a))) {
          derived.add(c.head);
          steps.push({ atom: c.head, clause: k, stratum: level, failed: c.neg });
          changed = true;
        }
      });
    }
  }
  return { strata, steps, derived: [...derived].sort() };
}

/** Is m a model of the clauses, reading `not c` as "c is false in m"? (Used to check that the result is a stable model.) */
export const satisfies = (kb: NafClause[], m: Set<string>) => kb.every((c) => !(c.pos.every((a) => m.has(a)) && c.neg.every((a) => !m.has(a))) || m.has(c.head));

export const NAF_PRESETS = [
  {
    id: "birds",
    comment: { en: "birds fly unless they are known to be abnormal", zh: "鸟会飞，除非已知它异常" },
    clauses: "bird <- sparrow.\nbird <- penguin.\nabnormal <- penguin.\nflies <- bird & not abnormal.\nsparrow.",
  },
  {
    id: "lights",
    comment: { en: "components are assumed to work unless known to be broken", zh: "除非已知坏了，否则假定部件正常" },
    clauses: "live_w1 <- live_outside & not tripped_cb1.\nlive_w2 <- live_w1 & up_s1 & not broken_s1.\nlit_l1 <- live_w2 & not broken_l1.\ndark_l1 <- not lit_l1.\nlive_outside.\nup_s1.",
  },
  {
    id: "loop",
    comment: { en: "each holds if the other cannot be shown: not stratified", zh: "各自在另一个无法证明时成立：不可分层" },
    clauses: "p <- not q.\nq <- not p.",
  },
] as const;
export type NafPresetId = (typeof NAF_PRESETS)[number]["id"];

export interface NafChange {
  preset: NafPresetId;
  added: string;
  lost: string[];
  gained: string[];
}

/** For each stratified preset, the conclusions lost and gained by adding each body atom that is not yet derived as a fact. */
export function nafChangeTable(): NafChange[] {
  const out: NafChange[] = [];
  for (const p of NAF_PRESETS) {
    const kb = parseNaf(p.clauses);
    const base = nafConsequences(kb);
    if (!base) continue;
    const candidates = [...new Set(kb.flatMap((c) => [...c.pos, ...c.neg]))].filter((a) => !base.derived.includes(a)).sort();
    for (const a of candidates) {
      const after = nafConsequences([...kb, { head: a, pos: [], neg: [] }])!;
      out.push({ preset: p.id, added: a, lost: base.derived.filter((x) => !after.derived.includes(x)), gained: after.derived.filter((x) => !base.derived.includes(x) && x !== a) });
    }
  }
  return out;
}
