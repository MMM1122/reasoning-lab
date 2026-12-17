"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { partialOrderPlan } from "@/lib/algorithms/pop";
import { asProblem, liftedPartialOrderPlan, separationExample, showAtom, showStep, sussmanSchemas, type LRefinement, type LPlan } from "@/lib/algorithms/liftedPop";
import { formatAtom } from "@/lib/algorithms/schemas";
import { gripperDomain, groundReachable, packageDeliverySchemas, roadDeliveryDomain, blocksDomain, type Domain } from "@/lib/algorithms/schemas";
import { Metric, Panel } from "@/components/simulation/StatePanel";
import { selectClass } from "@/components/simulation/Controls";

const DOMAINS: { id: string; en: string; zh: string; build: () => Domain }[] = [
  { id: "sussman", en: "Sussman anomaly", zh: "Sussman 异常", build: sussmanSchemas },
  { id: "separation", en: "Separation example (Cover a block, keep A clear)", zh: "分离示例（覆盖一个积木，保持 A 清空）", build: separationExample },
  { id: "gripper", en: "Two-handed robot, 2 balls", zh: "双手机器人，2 个球", build: () => gripperDomain(2) },
  { id: "road", en: "Road delivery, 4 locations, 1 truck, 1 package", zh: "道路配送，4 个地点、1 辆卡车、1 个包裹", build: () => roadDeliveryDomain(4, 1, 1) },
  { id: "tower", en: "Reverse a tower of 3", zh: "翻转 3 块积木的塔", build: () => blocksDomain(3) },
  { id: "delivery", en: "Package Delivery", zh: "包裹递送", build: packageDeliverySchemas },
];

/** How step `id` looked when it was added: schema parameters as fresh variables. */
const asAdded = (p: LPlan, id: number) => {
  const s = p.steps[id];
  return s.schema === "START" || s.schema === "FINISH" ? s.schema : `${s.schema}(${s.args.join(", ")})`;
};

export function LiftedPopPanel() {
  const { t, tb } = useT();
  const [id, setId] = useState("sussman");
  const spec = DOMAINS.find((d) => d.id === id)!;
  const domain = useMemo(() => spec.build(), [spec]);
  const res = useMemo(() => liftedPartialOrderPlan(domain), [domain]);
  const ground = useMemo(() => partialOrderPlan(asProblem(domain, groundReachable(domain).actions)), [domain]);
  const p = res.plan;

  const describe = (h: LRefinement): string => {
    if (!p) return "";
    if (h.kind === "reuse" || h.kind === "new-step") {
      const verb = h.kind === "new-step" ? t(`add step ${h.producer} ${asAdded(p, h.producer)}`, `加入步骤 ${h.producer} ${asAdded(p, h.producer)}`) : t(`reuse step ${h.producer}`, `复用步骤 ${h.producer}`);
      const binds = h.bound.length ? t(` · binds ${h.bound.map((v) => `${v} = ${showStepTerm(p, v)}`).join(", ")}`, ` · 绑定 ${h.bound.map((v) => `${v} = ${showStepTerm(p, v)}`).join("，")}`) : "";
      return `${verb} → ${formatAtom(h.cond)} ${t("for", "供")} ${h.consumer === 1 ? "FINISH" : t(`step ${h.consumer}`, `步骤 ${h.consumer}`)}${binds}`;
    }
    if (h.kind !== "demote" && h.kind !== "promote" && h.kind !== "separate") return "";
    if (h.kind === "separate") return t(`separate: step ${h.threat} might delete ${formatAtom(h.link.cond)}; require ${h.neq[0]} ≠ ${h.neq[1]}`, `分离：步骤 ${h.threat} 可能删除 ${formatAtom(h.link.cond)}；要求 ${h.neq[0]} ≠ ${h.neq[1]}`);
    return h.kind === "demote" ? t(`demote: step ${h.threat} before step ${h.link.from} (protects ${formatAtom(h.link.cond)})`, `降级：步骤 ${h.threat} 排在步骤 ${h.link.from} 之前（保护 ${formatAtom(h.link.cond)}）`) : t(`promote: step ${h.threat} after step ${h.link.to} (protects ${formatAtom(h.link.cond)})`, `升级：步骤 ${h.threat} 排在步骤 ${h.link.to} 之后（保护 ${formatAtom(h.link.cond)}）`);
  };

  return (
    <Panel title={t("Lifted partial-order planning · variables bound only when forced", "提升式偏序规划 · 变量只在必要时绑定")}>
      <p className="mb-2 max-w-3xl text-[13px] text-muted">
        {t(
          "The partial-order planner above works with ground actions. Here it works with the schemas: a new step enters with fresh variables (?b#4 is parameter ?b of step 4). A causal link binds variables by unification; a threat whose delete effect only might match the protected condition can also be resolved by separation, a constraint such as ?x#3 ≠ A. Variables nothing ever forced stay free until the plan is complete, and are then grounded by a small constraint problem over their types and ≠ constraints.",
          "上面的偏序规划器使用基动作。这里它直接使用模式：新步骤以新变量加入（?b#4 表示步骤 4 的参数 ?b）。因果链接通过合一绑定变量；若威胁步骤的删除效果只是“可能”匹配被保护的条件，还可以用分离 (separation) 消解，即加入 ?x#3 ≠ A 这样的约束。从未被强制绑定的变量一直保持自由，直到规划完成，再通过关于类型与 ≠ 约束的小型约束问题实例化。",
        )}
      </p>
      <label className="mb-2 flex max-w-full flex-col gap-1 font-mono text-[11px] text-muted">
        {t("Domain", "领域")}
        <select className={`${selectClass} max-w-full`} value={id} onChange={(e) => setId(e.target.value)} aria-label={t("Lifted POP domain", "提升式偏序规划领域")}>
          {DOMAINS.map((d) => (
            <option key={d.id} value={d.id}>
              {tb(d)}
            </option>
          ))}
        </select>
      </label>
      <div className="mb-2 flex flex-wrap gap-2" data-lifted-pop>
        <Metric label={t("steps", "步骤")} value={p ? p.steps.length - 2 : "—"} tone={p ? "accent" : "err"} />
        <Metric label={t("partial plans explored", "探索的部分规划")} value={res.explored} />
        <Metric label={t("ground POP explored", "基 POP 探索数")} value={ground.explored} />
        <Metric label={t("separations used", "使用的分离")} value={res.separations} />
        <Metric label={t("free until the end", "直到最后才绑定")} value={res.freeAtEnd.length} />
        <Metric label={t("linearizations", "线性化数")} value={res.linearizations} />
      </div>
      {p ? (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div className="space-y-1 text-[13px]">
            <div className="font-mono text-[11px] uppercase tracking-wider text-muted">{t("Steps: as added → as bound", "步骤：加入时 → 绑定后")}</div>
            <ul className="list-none space-y-0.5 pl-0 font-mono text-[11.5px]" aria-label={t("Lifted steps", "提升式步骤")}>
              {p.steps.slice(2).map((_, i) => (
                <li key={i}>
                  <span className="text-muted">{i + 2}.</span> {asAdded(p, i + 2)} <span className="text-muted">→</span> <span className="text-accent">{showStep(p.b, p.steps[i + 2])}</span>
                </li>
              ))}
            </ul>
            {res.freeAtEnd.length > 0 && (
              <p className="text-xs text-warn">
                {t(`Still free when the plan was complete: ${res.freeAtEnd.join(", ")}. Grounded at the end as ${res.freeAtEnd.map((v) => `${v} = ${res.grounding![v]}`).join(", ")}; any other choice allowed by the types and ≠ constraints would work too.`, `规划完成时仍然自由：${res.freeAtEnd.join("、")}。最后实例化为 ${res.freeAtEnd.map((v) => `${v} = ${res.grounding![v]}`).join("、")}；类型与 ≠ 约束允许的其他选择同样可行。`)}
              </p>
            )}
            <div className="pt-1 font-mono text-[11px] uppercase tracking-wider text-muted">{t("One linearization, grounded", "一个线性化（已实例化）")}</div>
            <ol className="list-decimal pl-6 font-mono text-[11.5px]">
              {res.linearization!.map((a, i) => (
                <li key={i}>{a.name}</li>
              ))}
            </ol>
            {p.links.length > 0 && (
              <details className="border border-line">
                <summary className="cursor-pointer px-2 py-1 font-mono text-[11px] text-muted">{t(`Causal links (${p.links.length})`, `因果链接（${p.links.length}）`)}</summary>
                <ul className="list-none px-2 py-1 font-mono text-[11px]">
                  {p.links.map((l, i) => (
                    <li key={i}>
                      {l.from === 0 ? "START" : l.from} —{showAtom(p.b, l.cond)}→ {l.to === 1 ? "FINISH" : l.to}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
          <div className="space-y-1 text-[13px]">
            <div className="font-mono text-[11px] uppercase tracking-wider text-muted">{t("Refinements, in order (values are the final bindings)", "精化步骤（按顺序；值为最终绑定）")}</div>
            <ol className="max-h-72 list-decimal overflow-auto pl-6 font-mono text-[11px]" tabIndex={0} aria-label={t("Lifted refinement history", "提升式精化历史")}>
              {p.history.map((h, i) => (
                <li key={i} className={h.kind === "separate" ? "text-warn" : h.kind === "demote" || h.kind === "promote" ? "text-current" : ""}>
                  {describe(h)}
                </li>
              ))}
            </ol>
          </div>
        </div>
      ) : (
        <p className="text-err">{res.truncated ? t("Stopped at the exploration limit without a plan.", "达到探索上限，未找到规划。") : t("No partial plan solves this problem.", "没有部分规划能解决该问题。")}</p>
      )}
      <p className="mt-2 text-xs text-muted">
        {t(
          "Least commitment over variables is not free. Each partial plan carries binding constraints, threats must be tested by unification rather than by name, and separation adds a third way to resolve every possible threat, so the space of partial plans can be larger: compare the explored counts with the ground planner on Package Delivery. It pays off when grounding would create many actions that are never relevant to the goal.",
          "对变量的最少承诺并非没有代价。每个部分规划都带着绑定约束，威胁要用合一而不是名称来检测，而且分离为每个可能的威胁增加了第三种消解方式，因此部分规划空间可能更大：在包裹递送上比较与基规划器的探索数。当实例化会产生大量与目标无关的动作时，它才划算。",
        )}
      </p>
    </Panel>
  );
}

function showStepTerm(p: LPlan, v: string): string {
  return p.b.rep[v] ?? v;
}
