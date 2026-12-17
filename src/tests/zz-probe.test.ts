import { it } from "vitest";
import { liftedPartialOrderPlan, sussmanSchemas, showStep, asProblem } from "@/lib/algorithms/liftedPop";
import { packageDeliverySchemas, gripperDomain, blocksDomain, roadDeliveryDomain, groundReachable } from "@/lib/algorithms/schemas";
import { partialOrderPlan, validLinearization } from "@/lib/algorithms/pop";
it("p", () => {
  for (const d of [sussmanSchemas(), packageDeliverySchemas(), gripperDomain(2), blocksDomain(3), roadDeliveryDomain(4,1,1)]) {
    let t0 = performance.now();
    const r = liftedPartialOrderPlan(d);
    const tl = performance.now() - t0;
    t0 = performance.now();
    const g = partialOrderPlan(asProblem(d, groundReachable(d).actions));
    const tg = performance.now() - t0;
    console.log(d.name, "| lifted", r.plan ? r.plan.steps.length - 2 : "-", "expl", r.explored, "sep", r.separations, tl.toFixed(0)+"ms", r.linearization && validLinearization(asProblem(d, []), r.linearization), "| ground", g.plan ? g.plan.steps.length - 2 : "-", "expl", g.explored, tg.toFixed(0)+"ms");
    if (r.plan) console.log("   ", r.plan.steps.slice(2).map(s => showStep(r.plan!.b, s)).join("; "), "|", r.linearization!.map(a=>a.name).join(" → "));
  }
}, 120000);
