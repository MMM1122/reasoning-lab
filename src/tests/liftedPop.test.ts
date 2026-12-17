import { describe, expect, it } from "vitest";
import { addNeq, asProblem, find, findLiftedThreats, groundBindings, groundStep, initialLiftedPlan, liftedPartialOrderPlan, sussmanSchemas, unify, type Bindings, type LPlan } from "@/lib/algorithms/liftedPop";
import { allLinearizations, validLinearization } from "@/lib/algorithms/pop";
import { blocksDomain, gripperDomain, groundReachable, packageDeliverySchemas, parseAtom, roadDeliveryDomain, type Domain } from "@/lib/algorithms/schemas";
import { plan } from "@/lib/algorithms/planning";

const blocks: Domain = { ...sussmanSchemas() };
const empty = (vars: Record<string, string>): Bindings => ({ rep: Object.fromEntries(Object.keys(vars).map((v) => [v, v])), type: vars, neq: [] });

describe("lifted POP bindings", () => {
  it("unifies variables with each other and with constants, respecting types and ≠", () => {
    const b0 = empty({ "?x#2": "block", "?y#2": "block" });
    const b1 = unify(blocks, b0, "?x#2", "?y#2")!;
    expect(find(b1, "?x#2")).toBe(find(b1, "?y#2"));
    const b2 = unify(blocks, b1, "?y#2", "A")!;
    expect(find(b2, "?x#2")).toBe("A");
    expect(unify(blocks, b2, "?x#2", "B")).toBeNull(); // already A
    expect(unify(blocks, b0, "?x#2", "Table")).toBeNull(); // not a block
    const sep = addNeq(b0, "?x#2", "?y#2")!;
    expect(unify(blocks, sep, "?x#2", "?y#2")).toBeNull();
    expect(addNeq(b1, "?x#2", "?y#2")).toBeNull(); // already the same
  });

  it("grounds free variables within their types and ≠ constraints", () => {
    const one: Domain = { ...blocks, objects: { block: ["A", "B"] } };
    let b = addNeq(empty({ "?x#2": "block", "?y#2": "block" }), "?x#2", "?y#2")!;
    b = unify(one, b, "?x#2", "A")!;
    expect(groundBindings(one, b)).toEqual({ "?x#2": "A", "?y#2": "B" });
    const tight: Domain = { ...blocks, objects: { block: ["A"] } };
    expect(groundBindings(tight, addNeq(empty({ "?x#2": "block", "?y#2": "block" }), "?x#2", "?y#2")!)).toBeNull();
  });

  it("finds possible threats by unification, and separation removes them", () => {
    const d: Domain = { name: "t", objects: { block: ["A", "B"] }, init: ["Clear(A)", "Clear(B)"], goal: ["Clear(A)"], schemas: [{ name: "Cover", params: [{ name: "?z", type: "block" }], pre: [], add: [], del: ["Clear(?z)"] }] };
    const p0 = initialLiftedPlan(d);
    const p: LPlan = {
      ...p0,
      steps: [...p0.steps, { schema: "Cover", args: ["?z#2"], pre: [], add: [], del: [parseAtom("Clear(?z#2)")] }],
      orderings: [...p0.orderings, [0, 2], [2, 1]],
      links: [{ from: 0, to: 1, cond: parseAtom("Clear(A)") }],
      open: [],
      b: empty({ "?z#2": "block" }),
    };
    expect(findLiftedThreats(d, p).map((x) => x.threat)).toEqual([2]);
    expect(findLiftedThreats(d, { ...p, b: addNeq(p.b, "?z#2", "A")! })).toEqual([]);
  });

  it("uses separation when ordering cannot help, and leaves the variable free until the end", () => {
    // Cover(?z, ?w) covers ?w but uncovers nothing and clears ?z away. To get Covered(B) while keeping Clear(A) from START to
    // FINISH, the step cannot go before START or after FINISH, so the only fix is ?z ≠ A, chosen without picking a value.
    const d: Domain = {
      name: "separation",
      objects: { block: ["A", "B", "C"] },
      init: ["Clear(A)"],
      goal: ["Clear(A)", "Covered(B)"],
      schemas: [{ name: "Cover", params: [{ name: "?z", type: "block" }, { name: "?w", type: "block" }], pre: [], add: ["Covered(?w)"], del: ["Clear(?z)"] }],
    };
    const r = liftedPartialOrderPlan(d);
    expect(r.plan).not.toBeNull();
    expect(r.separations).toBe(1);
    expect(r.plan!.history.find((h) => h.kind === "separate")).toMatchObject({ neq: ["?z#2", "A"] });
    expect(r.freeAtEnd).toEqual(["?z#2"]);
    expect(r.grounding!["?z#2"]).not.toBe("A");
    expect(validLinearization(asProblem(d, groundReachable(d).actions), r.linearization!)).toBe(true);
  });
});

describe("lifted partial-order planning", () => {
  it("solves the Sussman anomaly in 3 steps, and every grounded linearization is a valid plan", () => {
    const d = sussmanSchemas();
    const r = liftedPartialOrderPlan(d);
    expect(r.plan!.steps.length - 2).toBe(3);
    const prob = asProblem(d, groundReachable(d).actions);
    expect(validLinearization(prob, r.linearization!)).toBe(true);
    const grounded = r.plan!.steps.map((s) => groundStep(s, r.grounding!));
    const lins = allLinearizations({ steps: grounded, orderings: r.plan!.orderings, links: [], open: [], history: [] });
    expect(lins.length).toBe(r.linearizations);
    for (const l of lins) expect(validLinearization(prob, l.map((s) => grounded[s]))).toBe(true);
  });

  it("returns valid plans that are never shorter than BFS, on several schema domains", () => {
    for (const d of [gripperDomain(2), roadDeliveryDomain(4, 1, 1), blocksDomain(3), packageDeliverySchemas()]) {
      const r = liftedPartialOrderPlan(d);
      const prob = asProblem(d, groundReachable(d).actions);
      expect(r.plan, d.name).not.toBeNull();
      expect(validLinearization(prob, r.linearization!), d.name).toBe(true);
      expect(r.linearization!.length).toBeGreaterThanOrEqual(plan(prob, "bfs").plan!.length);
    }
  });

  it("reports failure when no truck exists to move packages", () => {
    const d = { ...packageDeliverySchemas(), init: ["Pkg(P1,Depot)", "Pkg(P2,A)"] };
    const r = liftedPartialOrderPlan(d, 3000, 6);
    expect(r.plan).toBeNull();
  });
});

describe("planning-13", () => {
  it("the Cover threat is resolved by separation, not by ordering", async () => {
    const { separationExample } = await import("@/lib/algorithms/liftedPop");
    const r = liftedPartialOrderPlan(separationExample());
    expect(r.plan!.history.some((h) => h.kind === "demote" || h.kind === "promote")).toBe(false);
    expect(r.separations).toBe(1);
  });
});
