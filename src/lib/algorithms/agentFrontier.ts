/** Small exact educational models. No network, model inference, or paper reproduction. */
import type { Axis, Pair } from "@/data/agentFrontier";
export type Metric = { label: Pair; value: string | Pair };
const fixed = (n: number) => n.toFixed(3);
const pct = (n: number) => (n * 100).toFixed(1) + "%";
const metric = (en: string, zh: string, value: string | Pair): Metric => ({ label: [en, zh], value });

export function worldEstimate(failures: number, testP: number) {
  const estimate = (failures + 1) / 22; // Beta(1,1) posterior mean with 20 samples
  const predicted = 2 + 10 * estimate, actual = 2 + 10 * testP;
  const usesA = predicted <= 5;
  const chosenCost = usesA ? actual : 5;
  return { estimate, predicted, actual, usesA, chosenCost, regret: chosenCost - Math.min(actual, 5) };
}
export function informationDecision(accuracy: number, cost: number) {
  const p = .35;
  const plus = p * accuracy + (1 - p) * (1 - accuracy);
  const postPlus = p * accuracy / plus;
  const postMinus = p * (1 - accuracy) / (1 - plus);
  const noTest = Math.min(10 * p, 4);
  const conditional = plus * Math.min(10 * postPlus, 4) + (1 - plus) * Math.min(10 * postMinus, 4);
  const evsi = noTest - conditional;
  return { postPlus, postMinus, noTest, conditional, evsi, withTest: conditional + cost, inspect: evsi > cost + 1e-10 };
}
export function computeDecision(cost: number, budget: number) {
  const candidates = Array.from({ length: budget }, (_, i) => {
    const n = i + 1;
    return { n, loss: 10 * Math.pow(.65, n) + n * cost };
  });
  const best = candidates.reduce((a, b) => b.loss < a.loss - 1e-10 ? b : a);
  return { candidates, best, single: candidates[0].loss };
}
export function shieldDecision(draw: number, extra: number) {
  const permitted = 6 - draw >= 2;
  const predictedRemaining = 6 - (permitted ? draw : 2);
  const actualRemaining = predictedRemaining - (permitted ? extra : 0);
  return { permitted, predictedRemaining, actualRemaining, violated: actualRemaining < 2 };
}
export function provenanceDecision(messages: number) {
  const odds = .2 / .8, lr = .7 / .3;
  const naiveOdds = odds * Math.pow(lr, messages), independentOdds = odds * lr;
  return { naive: naiveOdds / (1 + naiveOdds), deduped: independentOdds / (1 + independentOdds) };
}
export function memoryDecision(age: number, ttl: number) {
  return { accepted: age <= ttl }; // new record is always younger than old one
}

export function evaluateFrontier(axis: Axis, values: number[]): Metric[] {
  const [a, b] = values;
  switch (axis) {
    case "world": {
      const r = worldEstimate(a, b);
      return [
        metric("Estimated hazard (Beta prior)", "估计危险概率（贝塔先验）", pct(r.estimate)),
        metric("Predicted cost, route A", "路线甲的预测代价", fixed(r.predicted)),
        metric("Chosen route", "所选路线", r.usesA ? ["A", "甲"] : ["B", "乙"]),
        metric("True expected cost of choice", "所选行动的真实期望代价", fixed(r.chosenCost)),
        metric("Regret vs oracle", "相对理想策略的遗憾", fixed(r.regret)),
      ];
    }
    case "belief": {
      const r = informationDecision(a, b);
      return [
        metric("Posterior after positive / negative", "阳性与阴性后的后验概率", pct(r.postPlus) + " / " + pct(r.postMinus)),
        metric("Loss without test", "不检测的损失", fixed(r.noTest)),
        metric("Loss with test (including price)", "检测后损失（含价格）", fixed(r.withTest)),
        metric("Gross information value", "信息价值（未扣成本）", fixed(r.evsi)),
        metric("Decision", "决策", r.inspect ? ["Inspect", "复核"] : ["Act without inspection", "直接行动"]),
      ];
    }
    case "compute": {
      const r = computeDecision(a, b);
      return [
        metric("Single-attempt expected total loss", "单次尝试期望总损失", fixed(r.single)),
        metric("Best fixed number of attempts", "最佳固定尝试次数", String(r.best.n)),
        metric("Minimum expected total loss", "最小期望总损失", fixed(r.best.loss)),
        metric("Savings compared with one attempt", "相对一次尝试节省的成本", fixed(r.single - r.best.loss)),
      ];
    }
    case "shield": {
      const r = shieldDecision(a, b);
      return [
        metric("Runtime action", "执行动作", r.permitted ? ["Allow proposal", "允许候选动作"] : ["Use fallback", "选择后备动作"]),
        metric("Predicted remaining energy", "预测剩余能量", String(r.predictedRemaining)),
        metric("Actual remaining energy", "实际剩余能量", String(r.actualRemaining)),
        metric("Actual reserve rule", "实际储备规则", r.violated ? ["Violated", "违反"] : ["Satisfied", "满足"]),
      ];
    }
    case "multi": {
      const r = provenanceDecision(a);
      return [
        metric("Messages received", "接收消息数量", String(a)),
        metric("Independent underlying sources", "独立原始来源数量", "1"),
        metric("Posterior if independence falsely assumed", "错误假设独立时的后验", pct(r.naive)),
        metric("Posterior with source deduplication", "来源去重后的后验", pct(r.deduped)),
      ];
    }
    case "memory": {
      const r = memoryDecision(a, b);
      return [
        metric("First-record retrieval", "首条记录检索", ["Open (older)", "开放（旧记录）"]),
        metric("Latest fresh observation", "最新有效观测", r.accepted ? ["Closed", "关闭"] : ["No fresh record", "无有效记录"]),
        metric("Structured memory action", "结构化记忆操作", r.accepted ? ["Update to closed", "更新为关闭"] : ["Abstain / recheck", "弃权或重新核对"]),
      ];
    }
  }
}
