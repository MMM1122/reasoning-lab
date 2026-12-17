"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { firstDifference, groundGraphPlan, liftedGraphPlan } from "@/lib/algorithms/liftedGraphplan";
import { sussmanSchemas } from "@/lib/algorithms/liftedPop";
import { blocksDomain, formatSchemaHead, gripperDomain, packageDeliverySchemas, roadDeliveryDomain, type Domain } from "@/lib/algorithms/schemas";
import { Metric, Panel, Slider } from "@/components/simulation/StatePanel";
import { selectClass } from "@/components/simulation/Controls";

type DomainId = "sussman" | "blocks" | "gripper" | "road" | "delivery";

const DOMAINS: { id: DomainId; en: string; zh: string; size?: { en: string; zh: string; min: number; max: number; def: number }; build: (n: number) => Domain }[] = [
  { id: "sussman", en: "Sussman anomaly", zh: "Sussman 异常", build: () => sussmanSchemas() },
  { id: "blocks", en: "Reverse a tower of n blocks", zh: "翻转 n 块积木的塔", size: { en: "blocks", zh: "积木数", min: 3, max: 6, def: 4 }, build: (n) => blocksDomain(n) },
  { id: "gripper", en: "Two-handed robot moving n balls", zh: "双手机器人搬运 n 个球", size: { en: "balls", zh: "球数", min: 2, max: 4, def: 2 }, build: (n) => gripperDomain(n) },
  { id: "road", en: "Road delivery, n locations, 2 trucks, 2 packages", zh: "道路配送，n 个地点、2 辆卡车、2 个包裹", size: { en: "locations", zh: "地点数", min: 3, max: 5, def: 3 }, build: (n) => roadDeliveryDomain(n, 2, 2) },
  { id: "delivery", en: "Package Delivery", zh: "包裹递送", build: () => packageDeliverySchemas() },
];

/** GraphPlan whose action layers are matched from schemas instead of scanned from a ground action list. */
export function LiftedGraphPlanPanel() {
  const { t, tb } = useT();
  const [id, setId] = useState<DomainId>("sussman");
  const spec = DOMAINS.find((d) => d.id === id)!;
  const [sizes, setSizes] = useState<Record<string, number>>({});
  const n = spec.size ? (sizes[id] ?? spec.size.def) : 0;
  const domain = useMemo(() => spec.build(n), [spec, n]);
  const lifted = useMemo(() => liftedGraphPlan(domain), [domain]);
  const naive = useMemo(() => liftedGraphPlan(domain, 20, "naive"), [domain]);
  const ground = useMemo(() => groundGraphPlan(domain), [domain]);
  const diff = useMemo(() => firstDifference(lifted.levels, ground.levels) ?? firstDifference(naive.levels, ground.levels), [lifted, naive, ground]);
  const graphDepth = Math.min(lifted.levels.length, ground.levels.length);

  return (
    <Panel title={t("Lifted GraphPlan · action layers matched from schemas", "提升式 GraphPlan · 由动作模式匹配出动作层")}>
      <p className="mb-2 max-w-3xl text-[13px] text-muted">
        {t(
          "GraphPlan above needs every ground action before it starts, and checks each one at every layer. Here each action layer A_k is built by matching the action schemas against the facts of P_k, the same unification lifted search uses, so a ground action is only ever built once its preconditions appear. No-ops, mutexes, level-off and backward extraction are unchanged, so the graph must come out identical to ground GraphPlan's over the reachable actions; the check below compares them layer by layer.",
          "上面的 GraphPlan 在开始前需要所有基动作，并在每一层逐个检查。这里每个动作层 A_k 都通过把动作模式与 P_k 的事实匹配得到（与提升式搜索相同的合一），因此只有当某个基动作的前提条件出现后才会构造它。保持动作 (no-op)、互斥、稳定判定与反向提取都不变，所以得到的图必须与基于可达基动作的 GraphPlan 完全相同；下方的检查逐层比较二者。",
        )}
      </p>
      <div className="mb-2 flex flex-wrap items-end gap-3">
        <label className="flex max-w-full flex-col gap-1 font-mono text-[11px] text-muted">
          {t("Domain", "领域")}
          <select className={`${selectClass} max-w-full`} value={id} onChange={(e) => setId(e.target.value as DomainId)} aria-label={t("Lifted GraphPlan domain", "提升式 GraphPlan 领域")}>
            {DOMAINS.map((d) => (
              <option key={d.id} value={d.id}>
                {tb(d)}
              </option>
            ))}
          </select>
        </label>
        {spec.size && (
          <div className="w-40">
            <Slider label={tb(spec.size)} value={n} min={spec.size.min} max={spec.size.max} onChange={(v) => setSizes((s) => ({ ...s, [id]: v }))} />
          </div>
        )}
      </div>
      <ul className="mb-2 list-none space-y-0.5 pl-0 font-mono text-[11.5px] text-muted">
        {domain.schemas.map((s) => (
          <li key={s.name}>{formatSchemaHead(s)}</li>
        ))}
      </ul>

      <div className="mb-2 flex flex-wrap gap-2" data-lifted-graphplan>
        <Metric label={t("mutex-free goal layer", "目标无互斥层")} value={lifted.goalLevel ?? "—"} tone="accent" />
        <Metric label={t("parallel steps", "并行步数")} value={lifted.plan ? lifted.plan.length : "—"} tone={lifted.plan ? "accent" : "err"} />
        <Metric label={t("actions", "动作数")} value={lifted.plan ? lifted.plan.flat().length : "—"} />
        <Metric label={t("lifted: unifications, new facts only", "提升式：合一（只匹配新事实）")} value={lifted.work.toLocaleString()} tone="accent" />
        <Metric label={t("lifted: unifications, re-match all", "提升式：合一（全部重新匹配）")} value={naive.work.toLocaleString()} />
        <Metric label={t("lifted: actions built", "提升式：构造的动作")} value={lifted.instantiated} />
        <Metric label={t("ground: grounding unifications", "基础版：实例化合一次数")} value={ground.groundingWork.toLocaleString()} />
        <Metric label={t("ground: action checks", "基础版：动作检查次数")} value={(ground.work - ground.groundingWork).toLocaleString()} />
        <Metric label={t("ground actions", "基动作数")} value={ground.groundActions} />
        <Metric label={t("mutex checks (both)", "互斥检查（两者相同）")} value={lifted.mutexChecks.toLocaleString()} tone="warn" />
      </div>
      <p className={diff ? "mb-2 font-mono text-[12px] text-err" : "mb-2 font-mono text-[12px] text-solution"} role="status" data-graph-identical={diff ? "0" : "1"}>
        {diff
          ? t(`The graphs differ at layer ${diff.layer} (${diff.what}).`, `两张图在第 ${diff.layer} 层不同（${diff.what}）。`)
          : t(`Graph identical to ground GraphPlan: the same facts, actions and mutex pairs in all ${graphDepth} fact layers, and ${lifted.plan?.length ?? "no"} parallel steps either way.`, `与基础版 GraphPlan 的图完全相同：全部 ${graphDepth} 个事实层中的事实、动作与互斥对都一致，两者的并行步数都是 ${lifted.plan?.length ?? "无"}。`)}
      </p>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Lifted GraphPlan layers", "提升式 GraphPlan 各层")}>
            <thead className="text-left text-muted">
              <tr>
                <th className="border-b border-line px-1 py-0.5">{t("layer", "层")}</th>
                <th className="border-b border-line px-1 py-0.5">{t("facts", "事实")}</th>
                <th className="border-b border-line px-1 py-0.5">{t("fact mutex", "事实互斥")}</th>
                <th className="border-b border-line px-1 py-0.5">{t("actions", "动作")}</th>
                <th className="border-b border-line px-1 py-0.5">{t("action mutex", "动作互斥")}</th>
                <th className="border-b border-line px-1 py-0.5">{t("new-fact unifications", "新事实合一")}</th>
                <th className="border-b border-line px-1 py-0.5">{t("re-match unifications", "重新匹配合一")}</th>
                <th className="border-b border-line px-1 py-0.5">{t("ground checks", "基础检查")}</th>
              </tr>
            </thead>
            <tbody>
              {lifted.levels.map((lv, k) => {
                const real = lv.actions.filter((a) => !a.noop).length;
                const hasLayer = k < lifted.layerWork.length;
                return (
                  <tr key={k} className={k === lifted.goalLevel ? "text-accent" : ""}>
                    <td className="px-1 py-0.5">P{k}</td>
                    <td className="px-1 py-0.5">{lv.facts.length}</td>
                    <td className="px-1 py-0.5">{lv.factMutex.size}</td>
                    <td className="px-1 py-0.5">{hasLayer ? `${real} + ${lv.actions.length - real} no-op` : "—"}</td>
                    <td className="px-1 py-0.5">{hasLayer ? lv.actionMutex.size : "—"}</td>
                    <td className="px-1 py-0.5">{hasLayer ? lifted.layerWork[k] : "—"}</td>
                    <td className="px-1 py-0.5">{k < naive.layerWork.length ? naive.layerWork[k] : "—"}</td>
                    <td className="px-1 py-0.5">{k < ground.layerWork.length ? ground.layerWork[k] : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="space-y-2 text-[13px]">
          <div className="font-mono text-[11px] uppercase tracking-wider text-muted">{t("Extracted plan (actions in one step can run in any order)", "提取的规划（同一步内的动作可按任意顺序执行）")}</div>
          {lifted.plan ? (
            <ol className="list-none space-y-1 pl-0 font-mono text-[12px]" aria-label={t("Lifted GraphPlan plan", "提升式 GraphPlan 规划")}>
              {lifted.plan.map((step, i) => (
                <li key={i} className="flex flex-wrap items-center gap-1.5">
                  <span className="w-12 text-muted">{t(`step ${i + 1}`, `第 ${i + 1} 步`)}</span>
                  {step.map((a) => (
                    <span key={a.name} className="border border-accent px-1.5 py-0.5 text-accent">
                      {a.name}
                    </span>
                  ))}
                </li>
              ))}
            </ol>
          ) : (
            <p className="font-mono text-xs text-err">{lifted.leveledOff ? t("No plan: the graph levelled off.", "无规划：规划图已稳定。") : t("No plan within the layer limit.", "在层数上限内没有规划。")}</p>
          )}
        </div>
      </div>
      <p className="mt-2 max-w-3xl text-xs text-muted">
        {t(
          "Reading the counts: a unification tries one schema precondition against one fact; a ground check tests one ground action's preconditions against a layer, so the two units are not the same size. Fact layers only grow, so a substitution that matched P_k still matches P_k+1. Re-matching all repeats that work at every layer, and its cost grows with the layer. Matching new facts only (semi-naive matching) keeps the earlier matches and tries only substitutions that use at least one fact new to the layer, so a layer that adds no facts costs nothing. Both give the same graph. Ground GraphPlan's grounding pass is semi-naive too; its per-layer scan of every ground action stays flat.",
          "如何读这些计数：一次合一是把一个模式前提条件与一个事实比较；一次基础检查是把一个基动作的全部前提条件与一层比较，两者的单位大小不同。事实层只增不减，所以在 P_k 匹配成功的代换在 P_k+1 中仍然匹配。全部重新匹配在每一层重复这些工作，成本随层数增长。只匹配新事实（半朴素匹配，semi-naive）保留之前的匹配，只尝试至少用到一个本层新事实的代换，因此没有新增事实的层不花任何代价。两种方式得到同一张图。基础 GraphPlan 的实例化过程同样是半朴素的；它每层扫描全部基动作的成本保持不变。",
        )}
      </p>
    </Panel>
  );
}
