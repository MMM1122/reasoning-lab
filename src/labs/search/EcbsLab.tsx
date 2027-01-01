"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { cbsTrace } from "@/lib/algorithms/cbsTree";
import { ecbs, ECBS_WEIGHTS, type EcbsRow } from "@/lib/algorithms/ecbs";
import { conflicts, CBS_CAP, MAPF_AGENTS, MAPF_DENSITIES, MAPF_INSTANCES, mapfInstance } from "@/lib/algorithms/mapf";
import { AgentsView } from "./MapfLab";

/** ecbsRows(di, k) for every density and agent count (4 d.p.); recomputed by a unit test. */
export const ECBS_RECORDED: EcbsRow[] = [
  { density: 0, agents: 2, w: 1, instances: 50, solved: 50, compared: 50, nodes: 1.12, low: 18, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0, agents: 2, w: 1.1, instances: 50, solved: 50, compared: 50, nodes: 1.06, low: 16.6, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0, agents: 2, w: 1.5, instances: 50, solved: 50, compared: 50, nodes: 1.04, low: 16.14, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0, agents: 2, w: 2, instances: 50, solved: 50, compared: 50, nodes: 1.04, low: 16.14, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0, agents: 4, w: 1, instances: 50, solved: 49, compared: 49, nodes: 1.2857, low: 34.5714, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0, agents: 4, w: 1.1, instances: 50, solved: 50, compared: 49, nodes: 1.2041, low: 32.8571, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0, agents: 4, w: 1.5, instances: 50, solved: 50, compared: 49, nodes: 1.1224, low: 31.5102, meanRatio: 1.0039, worstRatio: 1.087, above: 3 },
  { density: 0, agents: 4, w: 2, instances: 50, solved: 50, compared: 49, nodes: 1.1224, low: 31.4898, meanRatio: 1.0039, worstRatio: 1.087, above: 3 },
  { density: 0, agents: 6, w: 1, instances: 50, solved: 50, compared: 50, nodes: 9.92, low: 360.68, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0, agents: 6, w: 1.1, instances: 50, solved: 50, compared: 50, nodes: 1.64, low: 61.54, meanRatio: 1.0007, worstRatio: 1.0345, above: 1 },
  { density: 0, agents: 6, w: 1.5, instances: 50, solved: 50, compared: 50, nodes: 1.28, low: 53.5, meanRatio: 1.0069, worstRatio: 1.0938, above: 8 },
  { density: 0, agents: 6, w: 2, instances: 50, solved: 50, compared: 50, nodes: 1.22, low: 52.4, meanRatio: 1.007, worstRatio: 1.069, above: 9 },
  { density: 0, agents: 8, w: 1, instances: 50, solved: 50, compared: 50, nodes: 5.84, low: 175.92, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0, agents: 8, w: 1.1, instances: 50, solved: 50, compared: 50, nodes: 2.34, low: 89.84, meanRatio: 1.0053, worstRatio: 1.1, above: 4 },
  { density: 0, agents: 8, w: 1.5, instances: 50, solved: 50, compared: 50, nodes: 1.62, low: 78.24, meanRatio: 1.0149, worstRatio: 1.075, above: 21 },
  { density: 0, agents: 8, w: 2, instances: 50, solved: 50, compared: 50, nodes: 1.52, low: 78.14, meanRatio: 1.019, worstRatio: 1.1026, above: 25 },
  { density: 0.1, agents: 2, w: 1, instances: 50, solved: 50, compared: 50, nodes: 1.2, low: 23.74, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0.1, agents: 2, w: 1.1, instances: 50, solved: 50, compared: 50, nodes: 1.16, low: 20.76, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0.1, agents: 2, w: 1.5, instances: 50, solved: 50, compared: 50, nodes: 1.04, low: 15.42, meanRatio: 1.002, worstRatio: 1.1, above: 1 },
  { density: 0.1, agents: 2, w: 2, instances: 50, solved: 50, compared: 50, nodes: 1.04, low: 15.42, meanRatio: 1.002, worstRatio: 1.1, above: 1 },
  { density: 0.1, agents: 4, w: 1, instances: 50, solved: 50, compared: 50, nodes: 1.42, low: 41.22, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0.1, agents: 4, w: 1.1, instances: 50, solved: 50, compared: 50, nodes: 1.28, low: 36.54, meanRatio: 1.0026, worstRatio: 1.037, above: 4 },
  { density: 0.1, agents: 4, w: 1.5, instances: 50, solved: 50, compared: 50, nodes: 1.06, low: 30.5, meanRatio: 1.0111, worstRatio: 1.1111, above: 8 },
  { density: 0.1, agents: 4, w: 2, instances: 50, solved: 50, compared: 50, nodes: 1.04, low: 30.14, meanRatio: 1.0111, worstRatio: 1.1111, above: 8 },
  { density: 0.1, agents: 6, w: 1, instances: 50, solved: 50, compared: 50, nodes: 4.28, low: 189.08, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0.1, agents: 6, w: 1.1, instances: 50, solved: 50, compared: 50, nodes: 2, low: 73.28, meanRatio: 1.0047, worstRatio: 1.0588, above: 7 },
  { density: 0.1, agents: 6, w: 1.5, instances: 50, solved: 50, compared: 50, nodes: 1.42, low: 62.86, meanRatio: 1.0075, worstRatio: 1.0769, above: 9 },
  { density: 0.1, agents: 6, w: 2, instances: 50, solved: 50, compared: 50, nodes: 1.38, low: 68.22, meanRatio: 1.0104, worstRatio: 1.0811, above: 11 },
  { density: 0.1, agents: 8, w: 1, instances: 50, solved: 49, compared: 49, nodes: 23.7347, low: 1282.8367, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0.1, agents: 8, w: 1.1, instances: 50, solved: 50, compared: 50, nodes: 76.08, low: 6000.8, meanRatio: 1.0066, worstRatio: 1.0682, above: 10 },
  { density: 0.1, agents: 8, w: 1.5, instances: 50, solved: 50, compared: 50, nodes: 1.76, low: 115.5, meanRatio: 1.0253, worstRatio: 1.1154, above: 29 },
  { density: 0.1, agents: 8, w: 2, instances: 50, solved: 50, compared: 50, nodes: 1.62, low: 143.78, meanRatio: 1.025, worstRatio: 1.1228, above: 29 },
  { density: 0.2, agents: 2, w: 1, instances: 50, solved: 50, compared: 50, nodes: 1.08, low: 22, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0.2, agents: 2, w: 1.1, instances: 50, solved: 50, compared: 50, nodes: 1.06, low: 17.56, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0.2, agents: 2, w: 1.5, instances: 50, solved: 50, compared: 50, nodes: 1.02, low: 17.08, meanRatio: 1.0031, worstRatio: 1.1538, above: 1 },
  { density: 0.2, agents: 2, w: 2, instances: 50, solved: 50, compared: 50, nodes: 1.02, low: 17.08, meanRatio: 1.0031, worstRatio: 1.1538, above: 1 },
  { density: 0.2, agents: 4, w: 1, instances: 50, solved: 50, compared: 50, nodes: 5.58, low: 391.02, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0.2, agents: 4, w: 1.1, instances: 50, solved: 50, compared: 50, nodes: 4.18, low: 339.16, meanRatio: 1.005, worstRatio: 1.0909, above: 4 },
  { density: 0.2, agents: 4, w: 1.5, instances: 50, solved: 50, compared: 50, nodes: 1.24, low: 51.86, meanRatio: 1.0098, worstRatio: 1.0952, above: 7 },
  { density: 0.2, agents: 4, w: 2, instances: 50, solved: 50, compared: 50, nodes: 1.2, low: 66.36, meanRatio: 1.0133, worstRatio: 1.1364, above: 7 },
  { density: 0.2, agents: 6, w: 1, instances: 50, solved: 49, compared: 49, nodes: 97.6327, low: 5874.3673, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0.2, agents: 6, w: 1.1, instances: 50, solved: 49, compared: 49, nodes: 18.5306, low: 1390.7143, meanRatio: 1.0045, worstRatio: 1.0417, above: 7 },
  { density: 0.2, agents: 6, w: 1.5, instances: 50, solved: 50, compared: 50, nodes: 3.42, low: 662.7, meanRatio: 1.0232, worstRatio: 1.2407, above: 19 },
  { density: 0.2, agents: 6, w: 2, instances: 50, solved: 50, compared: 50, nodes: 1.72, low: 277.6, meanRatio: 1.0294, worstRatio: 1.1622, above: 22 },
  { density: 0.2, agents: 8, w: 1, instances: 50, solved: 44, compared: 44, nodes: 136.4091, low: 13894.0682, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0.2, agents: 8, w: 1.1, instances: 50, solved: 46, compared: 45, nodes: 118.2222, low: 14748.3556, meanRatio: 1.0099, worstRatio: 1.0556, above: 15 },
  { density: 0.2, agents: 8, w: 1.5, instances: 50, solved: 49, compared: 45, nodes: 3.5778, low: 597.4222, meanRatio: 1.0412, worstRatio: 1.1765, above: 28 },
  { density: 0.2, agents: 8, w: 2, instances: 50, solved: 50, compared: 45, nodes: 2.0889, low: 247.4889, meanRatio: 1.0416, worstRatio: 1.1429, above: 30 },
  { density: 0.3, agents: 2, w: 1, instances: 50, solved: 50, compared: 50, nodes: 1.34, low: 65.9, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0.3, agents: 2, w: 1.1, instances: 50, solved: 50, compared: 50, nodes: 1.26, low: 52, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0.3, agents: 2, w: 1.5, instances: 50, solved: 50, compared: 50, nodes: 1.08, low: 24.52, meanRatio: 1.0031, worstRatio: 1.1538, above: 1 },
  { density: 0.3, agents: 2, w: 2, instances: 50, solved: 50, compared: 50, nodes: 1.08, low: 33.5, meanRatio: 1.0031, worstRatio: 1.1538, above: 1 },
  { density: 0.3, agents: 4, w: 1, instances: 50, solved: 50, compared: 50, nodes: 16.64, low: 916.98, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0.3, agents: 4, w: 1.1, instances: 50, solved: 50, compared: 50, nodes: 9.36, low: 519.04, meanRatio: 1.0018, worstRatio: 1.0476, above: 2 },
  { density: 0.3, agents: 4, w: 1.5, instances: 50, solved: 50, compared: 50, nodes: 1.52, low: 73.22, meanRatio: 1.0147, worstRatio: 1.125, above: 10 },
  { density: 0.3, agents: 4, w: 2, instances: 50, solved: 50, compared: 50, nodes: 1.34, low: 90.34, meanRatio: 1.0272, worstRatio: 1.25, above: 14 },
  { density: 0.3, agents: 6, w: 1, instances: 50, solved: 44, compared: 44, nodes: 221.9773, low: 9993.8409, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0.3, agents: 6, w: 1.1, instances: 50, solved: 45, compared: 45, nodes: 185.8222, low: 9428.5556, meanRatio: 1.0067, worstRatio: 1.0556, above: 10 },
  { density: 0.3, agents: 6, w: 1.5, instances: 50, solved: 48, compared: 45, nodes: 2.7778, low: 227.7111, meanRatio: 1.036, worstRatio: 1.2157, above: 21 },
  { density: 0.3, agents: 6, w: 2, instances: 50, solved: 49, compared: 45, nodes: 1.8444, low: 266.6667, meanRatio: 1.0658, worstRatio: 1.4667, above: 27 },
  { density: 0.3, agents: 8, w: 1, instances: 50, solved: 23, compared: 22, nodes: 461.5, low: 26925.5, meanRatio: 1, worstRatio: 1, above: 0 },
  { density: 0.3, agents: 8, w: 1.1, instances: 50, solved: 26, compared: 25, nodes: 538.04, low: 35256.92, meanRatio: 1.0057, worstRatio: 1.0714, above: 4 },
  { density: 0.3, agents: 8, w: 1.5, instances: 50, solved: 46, compared: 27, nodes: 13.6296, low: 3410.7778, meanRatio: 1.0542, worstRatio: 1.2353, above: 20 },
  { density: 0.3, agents: 8, w: 2, instances: 50, solved: 50, compared: 27, nodes: 3.1481, low: 500.3333, meanRatio: 1.0766, worstRatio: 1.4043, above: 19 },
];

const wLabel = (w: number) => (w === 1 ? "1" : String(w));

/** Bounded-suboptimal conflict-based search with focal lists. */
export function EcbsLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const d = ECBS_RECORDED.find((r) => r.density === 0.3 && r.agents === 8 && r.w === 2)!;
  const d1 = ECBS_RECORDED.find((r) => r.density === 0.3 && r.agents === 8 && r.w === 1)!;
  const excess = d.meanRatio - 1;
  const answer = excess > 0.75 ? 0 : excess > 0.3 ? 1 : 2;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-ecbs-lab>
      <h3 className="font-medium">{t("Good enough, faster: conflict-based search with a suboptimality bound", "够好就行、更快：带次优界的基于冲突的搜索")}</h3>
      <p className="text-sm">
        {t(
          "Optimal conflict-based search spends most of its effort proving that no cheaper plan exists. If plans a few steps longer are acceptable, a factor w ≥ 1 lets the search take, at each level, any entry whose cost is within w times the best lower bound, and among those it takes the one with the fewest collisions. The returned plan is guaranteed to cost at most w times the optimum, and it is usually found much sooner.",
          "最优的基于冲突的搜索把大部分力气花在证明不存在更便宜的方案上。如果长几步的方案也可以接受，一个因子 w ≥ 1 就允许搜索在每一层选取代价在最佳下界 w 倍以内的任何条目，并在其中选取碰撞最少的那个。返回的方案保证代价至多是最优的 w 倍，而且通常快得多就能找到。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Focal lists at both levels, in the spirit of ECBS (Barer, Sharon, Stern and Felner, 2014). Low level: among open space-time states with f ≤ w · (min f), take the one whose partial path collides least with the other agents' paths; the min f when the goal is taken is the agent's lower bound. High level: among open nodes with sum of costs ≤ w · (min LB), where LB is the sum of the agents' lower bounds, take the node with the fewest conflicts, then split on its first conflict as CBS does. With w = 1 this is optimal CBS that breaks ties by conflicts. Same seeded instances as above; ${CBS_CAP.toLocaleString("en-US")} expanded nodes at most; optimal costs from cardinal-first CBS.`,
          `两层都用焦点表（focal list），思路来自 ECBS（Barer、Sharon、Stern 与 Felner，2014）。底层：在 f ≤ w · (最小 f) 的开放时空状态中，选取部分路径与其他智能体路径碰撞最少的那个；取到目标时的最小 f 就是该智能体的下界。高层：在代价之和 ≤ w · (最小 LB) 的开放节点中（LB 是各智能体下界之和），选取冲突最少的节点，再像 CBS 一样在它的第一个冲突上分支。w = 1 时，这就是用冲突数打破平局的最优 CBS。实例与上面相同；最多扩展 ${CBS_CAP.toLocaleString("en-US")} 个节点；最优代价来自关键冲突优先的 CBS。`,
        )}
      </p>
      <EcbsExplorer />
      <Predict
        question={{
          en: `With ${d.agents} agents at ${Math.round(100 * d.density)}% obstacles, optimal search (w = 1) finished only ${d1.solved} of ${d.instances} instances within the budget. With w = 2, the guarantee allows plans up to twice the optimal sum of costs. On the ${d.compared} instances where the optimum is known, how far above it are w = 2's plans on average?`,
          zh: `在障碍为 ${Math.round(100 * d.density)}% 的地图上有 ${d.agents} 个智能体时，最优搜索（w = 1）在预算内只完成了 ${d.instances} 个实例中的 ${d1.solved} 个。w = 2 时，保证允许方案的代价之和最高到最优的两倍。在已知最优值的 ${d.compared} 个实例上，w = 2 的方案平均比最优高多少？`,
        }}
        options={[
          { en: "Close to the bound: nearly 100% above", zh: "接近上界：高出将近 100%" },
          { en: "About halfway: roughly 50% above", zh: "大约一半：高出约 50%" },
          { en: "Well inside it: under 10% above", zh: "远在界内：高出不到 10%" },
        ]}
        answer={answer}
        explanation={{
          en: `Well inside it: ${(100 * excess).toFixed(1)}% above on average, and ${(100 * (d.worstRatio - 1)).toFixed(0)}% at worst, while w = 2 finished all ${d.solved} instances with ${d.nodes.toFixed(1)} expanded nodes on average. The bound is a worst-case guarantee: the search is allowed to go up to w times the lower bound, but among the entries it may take it prefers the one with the fewest conflicts, not the most expensive one. A looser w buys speed, not a proportionally worse plan.`,
          zh: `远在界内：平均高出 ${(100 * excess).toFixed(1)}%，最坏高出 ${(100 * (d.worstRatio - 1)).toFixed(0)}%；而 w = 2 完成了全部 ${d.solved} 个实例，平均扩展 ${d.nodes.toFixed(1)} 个节点。这个界是最坏情况下的保证：搜索被允许走到下界的 w 倍，但在可选的条目中它偏好冲突最少的，而不是最贵的。放宽 w 换来的是速度，而不是成比例变差的方案。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <EcbsTable />}
    </div>
  );
}

/** One seeded instance under one factor w, one high-level expansion at a time. */
export function EcbsExplorer({ initialDensity = 2, initialAgents = 6, initialInstance = 23, initialW = 1.5 }: { initialDensity?: number; initialAgents?: number; initialInstance?: number; initialW?: number }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const [k, setK] = useState(initialAgents);
  const [s, setS] = useState(initialInstance);
  const [w, setW] = useState(initialW);
  const inst = mapfInstance(di, k, s);
  const res = ecbs(inst, w);
  const opt = cbsTrace(inst, "cardinal");
  const best = opt.solution === null ? null : opt.nodes[opt.solution].cost;
  const E = res.snapshots.length;
  const key = `${di}|${k}|${s}|${w}`;
  const [stepState, setStep] = useState<{ key: string; v: number } | null>(null);
  const step = stepState && stepState.key === key ? Math.min(stepState.v, Math.max(E - 1, 0)) : 0;
  if (!E) return <p className="text-sm">{t("Some agent cannot reach its goal at all.", "某个智能体根本到不了目标。")}</p>;
  const snap = res.snapshots[step];
  const node = res.nodes[snap.node];
  const cf = conflicts(node.paths)[0];
  const cost = res.solution === null ? null : res.nodes[res.solution].cost;
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const rc = (i: number) => `(${Math.floor(i / inst.map.w)}, ${i % inst.map.w})`;
  return (
    <div className="space-y-2 border border-line p-3" data-ecbs={`${MAPF_DENSITIES[di]}|${k}|${s + 1}|${w}|${E},${cost ?? (res.capped ? "capped" : "none")},${best ?? "?"}|${step + 1}:${node.id},${snap.minLb},${snap.openSize},${snap.focalSize}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("obstacles for focal search", "焦点搜索地图的障碍")}</span>
          <select className={`${selectClass} max-w-full`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
            {MAPF_DENSITIES.map((dd, i) => (
              <option key={dd} value={i}>
                {`${Math.round(100 * dd)}%`}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("agents for focal search", "焦点搜索的智能体")}</span>
          <select className={`${selectClass} max-w-full`} value={k} onChange={(e) => setK(Number(e.target.value))}>
            {MAPF_AGENTS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("suboptimality factor w", "次优因子 w")}</span>
          <select className={`${selectClass} max-w-full`} value={w} onChange={(e) => setW(Number(e.target.value))}>
            {ECBS_WEIGHTS.map((x) => (
              <option key={x} value={x}>
                {wLabel(x)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-48 flex-1">
          <Slider label={t("focal instance", "焦点搜索实例")} value={s} min={0} max={MAPF_INSTANCES - 1} onChange={setS} format={(v) => t(`${v + 1} of ${MAPF_INSTANCES}`, `第 ${v + 1} 个，共 ${MAPF_INSTANCES} 个`)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("focal expansion shown", "显示的焦点扩展")} value={step} min={0} max={E - 1} onChange={(v) => setStep({ key, v })} format={(v) => t(`${v + 1} of ${E}`, `第 ${v + 1} 个，共 ${E} 个`)} />
        </div>
      </div>
      <p className="text-sm">
        {t(
          `w = ${wLabel(w)}: ${E} node${E === 1 ? "" : "s"} expanded, ${res.lowLevel.toLocaleString("en-US")} low-level expansions; ${cost !== null ? `sum of costs ${cost}` : res.capped ? "stopped at the budget" : "no solution"}${best !== null ? ` (optimal ${best}${cost !== null ? `, ${(cost / best).toFixed(3)} times` : ""})` : ", optimum not found within the budget"}.`,
          `w = ${wLabel(w)}：扩展 ${E} 个节点，底层扩展 ${res.lowLevel.toLocaleString("en-US")} 次；${cost !== null ? `代价之和 ${cost}` : res.capped ? "在预算处停止" : "无解"}${best !== null ? `（最优 ${best}${cost !== null ? `，为 ${(cost / best).toFixed(3)} 倍` : ""}）` : "，预算内未找到最优值"}。`,
        )}
      </p>
      <p className="font-mono text-xs">
        {t(
          `Expansion ${step + 1}: min LB ${snap.minLb}, focal bound w · LB = ${(w * snap.minLb).toFixed(1)}; ${snap.openSize} open, ${snap.focalSize} in focal; takes #${node.id} (${node.conflicts} conflict${node.conflicts === 1 ? "" : "s"}, sum of costs ${node.cost}).`,
          `第 ${step + 1} 次扩展：最小 LB ${snap.minLb}，焦点界 w · LB = ${(w * snap.minLb).toFixed(1)}；开放 ${snap.openSize} 个，焦点中 ${snap.focalSize} 个；选取 #${node.id}（${node.conflicts} 个冲突，代价之和 ${node.cost}）。`,
        )}
      </p>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Open and focal lists", "开放表与焦点表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className={`${head} min-w-20`}>{t("node", "节点")}</th>
              <th className={head}>LB</th>
              <th className={head}>{t("sum of costs", "代价之和")}</th>
              <th className={head}>{t("conflicts", "冲突")}</th>
              <th className={head}>{t("in focal", "在焦点中")}</th>
            </tr>
          </thead>
          <tbody>
            {snap.top.map((e) => (
              <tr key={e.id} className={`border-t border-line ${e.id === node.id ? "text-accent" : ""}`}>
                <td className={cell}>{`#${e.id}${e.id === node.id ? t(" (taken)", "（选取）") : ""}`}</td>
                <td className={cell}>{e.lb}</td>
                <td className={cell}>{e.cost}</td>
                <td className={cell}>{e.conflicts}</td>
                <td className={cell}>{e.focal ? t("yes", "是") : t("no", "否")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("the open nodes with the lowest LB (at most 8); the focal list is every open node whose sum of costs is within the bound", "LB 最低的开放节点（最多 8 个）；焦点表是代价之和在界内的所有开放节点")}</p>
      <figure className="space-y-1">
        <AgentsView inst={inst} paths={node.paths} t={cf ? cf.t : Math.max(...node.paths.map((p) => p.length - 1))} clash={new Set(cf ? cf.cells : [])} label={t(`node #${node.id}'s paths`, `节点 #${node.id} 的路径`)} />
        <figcaption className="max-w-[18rem] font-mono text-[11px] text-muted">
          {cf
            ? t(`node #${node.id}'s paths at time ${cf.t}, when agents ${cf.a + 1} and ${cf.b + 1} collide at ${rc(cf.cells[0])}`, `节点 #${node.id} 的路径在时刻 ${cf.t}，此时智能体 ${cf.a + 1} 和 ${cf.b + 1} 在 ${rc(cf.cells[0])} 相撞`)
            : t(`node #${node.id}'s paths at the end: no conflicts`, `节点 #${node.id} 的路径在结束时：没有冲突`)}
        </figcaption>
      </figure>
    </div>
  );
}

/** Every factor w for one density and agent count. */
export function EcbsTable({ rows = ECBS_RECORDED, initialDensity = 3 }: { rows?: EcbsRow[]; initialDensity?: number }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const density = MAPF_DENSITIES[di];
  const shown = rows.filter((r) => r.density === density);
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  return (
    <div className="space-y-2" data-ecbs-table={`${density}:${shown.filter((r) => r.agents === 8).map((r) => `${r.w}/${r.solved}/${r.nodes.toFixed(1)}/${r.meanRatio.toFixed(3)}/${r.worstRatio.toFixed(3)}`).join(" ")}`}>
      <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
        <span className="font-mono text-muted">{t("obstacles in the focal table", "焦点表中的障碍")}</span>
        <select className={`${selectClass} max-w-full self-start`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
          {MAPF_DENSITIES.map((dd, i) => (
            <option key={dd} value={i}>
              {`${Math.round(100 * dd)}%`}
            </option>
          ))}
        </select>
      </label>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Suboptimality factor table", "次优因子表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-20`}>{t("agents", "智能体")}</th>
              <th className={head}>w</th>
              <th className={head}>{t("solved", "求解")}</th>
              <th className={head}>{t("nodes", "节点")}</th>
              <th className={head}>{t("low-level", "底层")}</th>
              <th className={head}>{t("cost / optimal: mean, worst", "代价 / 最优：平均、最坏")}</th>
              <th className={head}>{t("above optimal", "高于最优")}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={`${r.agents}-${r.w}`} className={`border-t ${r.w === 1 ? "border-line" : "border-transparent"}`}>
                <td className={cell}>{r.w === 1 ? r.agents : ""}</td>
                <td className={cell}>{wLabel(r.w)}</td>
                <td className={cell}>{`${r.solved}/${r.instances}`}</td>
                <td className={cell}>{r.nodes.toFixed(1)}</td>
                <td className={cell}>{r.low.toFixed(0)}</td>
                <td className={cell}>{`${r.meanRatio.toFixed(3)}, ${r.worstRatio.toFixed(3)}`}</td>
                <td className={cell}>{`${r.above}/${r.compared}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${MAPF_INSTANCES} seeded instances per agent count. Solved: within ${CBS_CAP.toLocaleString("en-US")} expanded nodes. Nodes, low-level expansions and cost ratios are means over the instances this w solved and cardinal-first CBS solved optimally; "above optimal" counts those where the plan cost more than the optimum.`,
          `每个智能体数量有 ${MAPF_INSTANCES} 个带种子实例。求解：在 ${CBS_CAP.toLocaleString("en-US")} 个扩展节点以内。节点数、底层扩展和代价比是在这个 w 求解且关键冲突优先 CBS 最优求解的实例上的平均；“高于最优”统计其中方案代价高于最优的实例。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "Loosening w shrinks the search dramatically on crowded maps: with eight agents at 30% obstacles, w = 2 solved every instance, with about three expanded nodes where the optimum is known, while w = 1 finished fewer than half. The plans stayed far inside the guarantee, under 8% above optimal on average in every row. The effect is not monotone, though: a small w such as 1.1 expanded about three times as many nodes as w = 1 with eight agents at 10% obstacles. One plausible reason, not checked here, is that a slightly loose bound lets the search chase low-conflict nodes that still need many splits, without enough slack to skip the hard conflicts. Whether a bounded-suboptimal plan is acceptable is a question about the application, not the algorithm.",
          "放宽 w 会在拥挤的地图上大幅缩小搜索：在障碍为 30% 的地图上有八个智能体时，w = 2 解出了每一个实例，在已知最优值的实例上只扩展约三个节点，而 w = 1 完成的不到一半。方案一直远在保证之内，每一行的平均都比最优高不到 8%。不过这种效果并不单调：在障碍为 10%、有八个智能体时，像 1.1 这样小的 w 扩展的节点约是 w = 1 的三倍。一个未经验证的可能原因是：略微放宽的界让搜索去追逐冲突少、却仍需多次分支的节点，又没有足够的余地跳过困难的冲突。有界次优的方案能否接受，是关于应用的问题，而不是关于算法的问题。",
        )}
      </p>
    </div>
  );
}
