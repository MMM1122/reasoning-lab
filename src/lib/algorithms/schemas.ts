import type { PlanningProblem, StripsAction } from "./planning";

/**
 * Action schemas (operators with typed parameters) and two ways to turn them into ground STRIPS actions.
 *
 * - naive grounding: every type-correct substitution of objects for parameters;
 * - reachability grounding: only substitutions whose preconditions can all become true in the delete relaxation,
 *   computed as a fixpoint from the initial state (the same idea as the relaxed planning graph, but over schemas).
 *
 * Search afterwards still runs over the ground actions. This is not a lifted planner: a lifted planner would
 * unify schemas with the current state at every expansion instead of grounding once up front.
 */

export interface Param {
  /** variable name, written with a leading "?", e.g. "?b" */
  name: string;
  type: string;
}

export interface ActionSchema {
  name: string;
  params: Param[];
  /** atoms that may mention parameters, e.g. "On(?b,?x)" */
  pre: string[];
  add: string[];
  del: string[];
  /** parameters of the same type must bind different objects */
  distinct?: boolean;
}

export interface Domain {
  name: string;
  /** objects of each type; a type may list objects that also appear under another type */
  objects: Record<string, string[]>;
  schemas: ActionSchema[];
  init: string[];
  goal: string[];
}

export interface Atom {
  pred: string;
  args: string[];
}

export function parseAtom(s: string): Atom {
  const m = /^\s*([^()\s]+)\s*(?:\((.*)\))?\s*$/.exec(s);
  if (!m) throw new Error(`Malformed atom: ${s}`);
  const args = m[2] === undefined || m[2].trim() === "" ? [] : m[2].split(",").map((a) => a.trim());
  return { pred: m[1], args };
}

export const formatAtom = (a: Atom) => (a.args.length ? `${a.pred}(${a.args.join(",")})` : a.pred);

const isVar = (s: string) => s.startsWith("?");

export function substitute(atom: string, theta: Record<string, string>): string {
  const a = parseAtom(atom);
  return formatAtom({ pred: a.pred, args: a.args.map((x) => (isVar(x) ? (theta[x] ?? x) : x)) });
}

export function groundName(schema: ActionSchema, theta: Record<string, string>): string {
  return `${schema.name}(${schema.params.map((p) => theta[p.name]).join(", ")})`;
}

export function instantiate(schema: ActionSchema, theta: Record<string, string>): StripsAction {
  return {
    name: groundName(schema, theta),
    pre: schema.pre.map((p) => substitute(p, theta)),
    add: schema.add.map((p) => substitute(p, theta)),
    del: schema.del.map((p) => substitute(p, theta)),
  };
}

function distinctOk(schema: ActionSchema, theta: Record<string, string>): boolean {
  if (!schema.distinct) return true;
  const ps = schema.params;
  for (let i = 0; i < ps.length; i++)
    for (let j = i + 1; j < ps.length; j++)
      if (ps[i].type === ps[j].type && theta[ps[i].name] !== undefined && theta[ps[i].name] === theta[ps[j].name]) return false;
  return true;
}

/** Predicates that no schema adds or deletes: their truth is fixed by the initial state. */
export function staticPredicates(domain: Domain): string[] {
  const changed = new Set<string>();
  for (const s of domain.schemas) for (const a of [...s.add, ...s.del]) changed.add(parseAtom(a).pred);
  const all = new Set<string>();
  for (const s of domain.schemas) for (const a of s.pre) all.add(parseAtom(a).pred);
  for (const a of domain.init) all.add(parseAtom(a).pred);
  return [...all].filter((p) => !changed.has(p)).sort();
}

/** Number of type-correct substitutions of one schema (what naive grounding produces). */
export function naiveCount(domain: Domain, schema: ActionSchema): number {
  let count = 0;
  const theta: Record<string, string> = {};
  const rec = (i: number) => {
    if (i === schema.params.length) {
      count++;
      return;
    }
    const p = schema.params[i];
    for (const o of domain.objects[p.type] ?? []) {
      theta[p.name] = o;
      if (distinctOk(schema, theta)) rec(i + 1);
      delete theta[p.name];
    }
  };
  rec(0);
  return count;
}

/** Substitutions if parameter types were ignored: every object for every parameter (distinctness still applied). */
export function untypedCount(domain: Domain, schema: ActionSchema): number {
  const all = [...new Set(Object.values(domain.objects).flat())];
  return naiveCount({ ...domain, objects: { __all: all } }, { ...schema, params: schema.params.map((p) => ({ ...p, type: "__all" })) });
}

/** Naive grounding: every type-correct substitution, applicable in some state or not. */
export function groundNaive(domain: Domain): StripsAction[] {
  const out: StripsAction[] = [];
  for (const schema of domain.schemas) {
    const theta: Record<string, string> = {};
    const rec = (i: number) => {
      if (i === schema.params.length) {
        out.push(instantiate(schema, theta));
        return;
      }
      const p = schema.params[i];
      for (const o of domain.objects[p.type] ?? []) {
        theta[p.name] = o;
        if (distinctOk(schema, theta)) rec(i + 1);
        delete theta[p.name];
      }
    };
    rec(0);
  }
  return out;
}

export interface SchemaGroundingStats {
  schema: string;
  untyped: number;
  naive: number;
  reachable: number;
}

export interface ReachableGrounding {
  actions: StripsAction[];
  facts: string[];
  /** layer at which each ground action first becomes applicable in the delete relaxation */
  actionLayer: Record<string, number>;
  factLayer: Record<string, number>;
  layers: number;
  perSchema: SchemaGroundingStats[];
  /** how many (precondition, fact) unifications were attempted: a machine-independent measure of grounding work */
  matchAttempts: number;
  staticPredicates: string[];
}

/**
 * Reachability-based grounding. Starting from F = init, repeatedly find every substitution θ of every schema
 * such that θ(pre) ⊆ F (by matching preconditions one at a time against the facts of that predicate),
 * add θ(add) to F, and stop when no new ground action appears. Delete lists are ignored while computing F,
 * so the result over-approximates the actions applicable in really reachable states: it never drops one.
 */
export function groundReachable(domain: Domain): ReachableGrounding {
  const typeSets: Record<string, Set<string>> = {};
  for (const [ty, objs] of Object.entries(domain.objects)) typeSets[ty] = new Set(objs);

  const facts = new Set<string>();
  const byPred = new Map<string, string[][]>();
  const factLayer: Record<string, number> = {};
  const addFact = (f: string, layer: number) => {
    if (facts.has(f)) return false;
    facts.add(f);
    factLayer[f] = layer;
    const a = parseAtom(f);
    if (!byPred.has(a.pred)) byPred.set(a.pred, []);
    byPred.get(a.pred)!.push(a.args);
    return true;
  };
  for (const f of domain.init) addFact(f, 0);

  const parsed = domain.schemas.map((s) => ({ schema: s, pre: s.pre.map(parseAtom), types: Object.fromEntries(s.params.map((p) => [p.name, p.type])) }));
  const actions = new Map<string, StripsAction>();
  const actionLayer: Record<string, number> = {};
  const reach: Record<string, number> = Object.fromEntries(domain.schemas.map((s) => [s.name, 0]));
  let matchAttempts = 0;
  let layer = 0;

  for (;;) {
    const pending: { action: StripsAction; schema: string }[] = [];
    const pendingNames = new Set<string>();
    // Snapshot sizes so that facts added in this layer are used only from the next layer on.
    const snapshot = new Map([...byPred].map(([p, rows]) => [p, rows.length]));
    for (const { schema, pre, types } of parsed) {
      const theta: Record<string, string> = {};
      const bindRest = (i: number) => {
        if (i === schema.params.length) {
          if (!distinctOk(schema, theta)) return;
          const name = groundName(schema, theta);
          if (actions.has(name) || pendingNames.has(name)) return;
          pendingNames.add(name);
          pending.push({ action: instantiate(schema, theta), schema: schema.name });
          return;
        }
        const p = schema.params[i];
        if (theta[p.name] !== undefined) return bindRest(i + 1);
        for (const o of domain.objects[p.type] ?? []) {
          theta[p.name] = o;
          if (distinctOk(schema, theta)) bindRest(i + 1);
          delete theta[p.name];
        }
      };
      const match = (k: number) => {
        if (k === pre.length) return bindRest(0);
        const atom = pre[k];
        const rows = byPred.get(atom.pred) ?? [];
        const n = snapshot.get(atom.pred) ?? 0;
        for (let r = 0; r < n; r++) {
          const row = rows[r];
          if (row.length !== atom.args.length) continue;
          matchAttempts++;
          const bound: string[] = [];
          let ok = true;
          for (let j = 0; j < row.length && ok; j++) {
            const x = atom.args[j];
            if (!isVar(x)) ok = x === row[j];
            else if (theta[x] !== undefined) ok = theta[x] === row[j];
            else if (!typeSets[types[x]]?.has(row[j])) ok = false;
            else {
              theta[x] = row[j];
              bound.push(x);
            }
          }
          if (ok && distinctOk(schema, theta)) match(k + 1);
          for (const x of bound) delete theta[x];
        }
      };
      match(0);
    }
    if (!pending.length) break;
    layer++;
    for (const { action, schema } of pending) {
      actions.set(action.name, action);
      actionLayer[action.name] = layer - 1;
      reach[schema]++;
    }
    for (const { action } of pending) for (const f of action.add) addFact(f, layer);
  }

  return {
    actions: [...actions.values()],
    facts: [...facts],
    actionLayer,
    factLayer,
    layers: layer,
    perSchema: domain.schemas.map((s) => ({ schema: s.name, untyped: untypedCount(domain, s), naive: naiveCount(domain, s), reachable: reach[s.name] })),
    matchAttempts,
    staticPredicates: staticPredicates(domain),
  };
}

/** A ground planning problem whose actions come from reachability grounding. */
export function toProblem(domain: Domain, grounding: ReachableGrounding = groundReachable(domain)): PlanningProblem {
  return { name: domain.name, init: domain.init, goal: domain.goal, actions: grounding.actions };
}

export const formatSchemaHead = (s: ActionSchema) => `${s.name}(${s.params.map((p) => `${p.name}: ${p.type}`).join(", ")})`;

/* ---------------- Scalable domains ---------------- */

const letters = (n: number) => Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));

/** Blocks World with three schemas. Initial state: one tower A on B on … ; goal: the reversed tower. */
export function blocksDomain(n: number): Domain {
  const blocks = letters(n);
  const init = [`OnTable(${blocks[n - 1]})`, `Clear(${blocks[0]})`];
  for (let i = 0; i < n - 1; i++) init.push(`On(${blocks[i]},${blocks[i + 1]})`);
  const goal: string[] = [];
  for (let i = 1; i < n; i++) goal.push(`On(${blocks[i]},${blocks[i - 1]})`);
  return {
    name: `Blocks World · reverse a tower of ${n}`,
    objects: { block: blocks },
    init,
    goal,
    schemas: [
      { name: "Move", params: [{ name: "?b", type: "block" }, { name: "?x", type: "block" }, { name: "?y", type: "block" }], pre: ["On(?b,?x)", "Clear(?b)", "Clear(?y)"], add: ["On(?b,?y)", "Clear(?x)"], del: ["On(?b,?x)", "Clear(?y)"], distinct: true },
      { name: "ToTable", params: [{ name: "?b", type: "block" }, { name: "?x", type: "block" }], pre: ["On(?b,?x)", "Clear(?b)"], add: ["OnTable(?b)", "Clear(?x)"], del: ["On(?b,?x)"], distinct: true },
      { name: "FromTable", params: [{ name: "?b", type: "block" }, { name: "?y", type: "block" }], pre: ["OnTable(?b)", "Clear(?b)", "Clear(?y)"], add: ["On(?b,?y)"], del: ["OnTable(?b)", "Clear(?y)"], distinct: true },
    ],
  };
}

/** A robot with two hands carries n balls from room A to room B. */
export function gripperDomain(n: number): Domain {
  const balls = Array.from({ length: n }, (_, i) => `b${i + 1}`);
  return {
    name: `Two-handed robot · ${n} balls`,
    objects: { room: ["RoomA", "RoomB"], ball: balls, hand: ["Left", "Right"] },
    init: ["Robot(RoomA)", "Free(Left)", "Free(Right)", ...balls.map((b) => `Ball(${b},RoomA)`)],
    goal: balls.map((b) => `Ball(${b},RoomB)`),
    schemas: [
      { name: "Move", params: [{ name: "?from", type: "room" }, { name: "?to", type: "room" }], pre: ["Robot(?from)"], add: ["Robot(?to)"], del: ["Robot(?from)"], distinct: true },
      { name: "Pick", params: [{ name: "?b", type: "ball" }, { name: "?r", type: "room" }, { name: "?h", type: "hand" }], pre: ["Ball(?b,?r)", "Robot(?r)", "Free(?h)"], add: ["Carry(?b,?h)"], del: ["Ball(?b,?r)", "Free(?h)"] },
      { name: "Drop", params: [{ name: "?b", type: "ball" }, { name: "?r", type: "room" }, { name: "?h", type: "hand" }], pre: ["Carry(?b,?h)", "Robot(?r)"], add: ["Ball(?b,?r)", "Free(?h)"], del: ["Carry(?b,?h)"] },
    ],
  };
}

/**
 * Trucks on a road network. Locations L1…Ln lie on a ring with no other roads, so Drive(t, x, y) is only
 * reachable for adjacent x, y: the static Road facts prune most of the naive substitutions.
 */
export function roadDeliveryDomain(locations: number, trucks: number, packages: number): Domain {
  const locs = Array.from({ length: locations }, (_, i) => `L${i + 1}`);
  const ts = Array.from({ length: trucks }, (_, i) => `T${i + 1}`);
  const ps = Array.from({ length: packages }, (_, i) => `P${i + 1}`);
  const roads: string[] = [];
  for (let i = 0; i < locations; i++) {
    const a = locs[i];
    const b = locs[(i + 1) % locations];
    if (a !== b) roads.push(`Road(${a},${b})`, `Road(${b},${a})`);
  }
  const init = [...new Set(roads)];
  // Trucks start spread around the ring; package i starts at L(i+1) and must go to the opposite side.
  ts.forEach((t, i) => init.push(`TruckAt(${t},${locs[(i * Math.max(1, Math.floor(locations / trucks))) % locations]})`));
  const goal: string[] = [];
  ps.forEach((p, i) => {
    init.push(`PkgAt(${p},${locs[i % locations]})`);
    goal.push(`PkgAt(${p},${locs[(i + Math.floor(locations / 2)) % locations]})`);
  });
  return {
    name: `Road delivery · ${locations} locations, ${trucks} trucks, ${packages} packages`,
    objects: { truck: ts, loc: locs, pkg: ps },
    init,
    goal,
    schemas: [
      { name: "Drive", params: [{ name: "?t", type: "truck" }, { name: "?x", type: "loc" }, { name: "?y", type: "loc" }], pre: ["TruckAt(?t,?x)", "Road(?x,?y)"], add: ["TruckAt(?t,?y)"], del: ["TruckAt(?t,?x)"], distinct: true },
      { name: "Load", params: [{ name: "?p", type: "pkg" }, { name: "?t", type: "truck" }, { name: "?l", type: "loc" }], pre: ["TruckAt(?t,?l)", "PkgAt(?p,?l)"], add: ["In(?p,?t)"], del: ["PkgAt(?p,?l)"] },
      { name: "Unload", params: [{ name: "?p", type: "pkg" }, { name: "?t", type: "truck" }, { name: "?l", type: "loc" }], pre: ["TruckAt(?t,?l)", "In(?p,?t)"], add: ["PkgAt(?p,?l)"], del: ["In(?p,?t)"] },
    ],
  };
}

/** The hand-written Package Delivery preset, written as schemas (used to check that grounding reproduces it). */
export function packageDeliverySchemas(): Domain {
  return {
    name: "Package Delivery (schemas)",
    objects: { loc: ["Depot", "A", "B"], pkg: ["P1", "P2"] },
    init: ["Truck(Depot)", "Pkg(P1,Depot)", "Pkg(P2,A)"],
    goal: ["Pkg(P1,B)", "Pkg(P2,B)"],
    schemas: [
      { name: "Drive", params: [{ name: "?x", type: "loc" }, { name: "?y", type: "loc" }], pre: ["Truck(?x)"], add: ["Truck(?y)"], del: ["Truck(?x)"], distinct: true },
      { name: "Load", params: [{ name: "?p", type: "pkg" }, { name: "?l", type: "loc" }], pre: ["Truck(?l)", "Pkg(?p,?l)"], add: ["InTruck(?p)"], del: ["Pkg(?p,?l)"] },
      { name: "Unload", params: [{ name: "?p", type: "pkg" }, { name: "?l", type: "loc" }], pre: ["Truck(?l)", "InTruck(?p)"], add: ["Pkg(?p,?l)"], del: ["InTruck(?p)"] },
    ],
  };
}
