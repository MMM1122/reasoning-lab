import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { leftovers, visible } from "./zhRender";
import { HmmDriftChart, HmmLab, HmmStepView } from "@/labs/bayesian/HmmLab";
import { ParticleErrorChart, ParticleFilter, ParticleRun } from "@/labs/bayesian/ParticleFilter";
import { SmoothExplorer, SmoothingLab } from "@/labs/bayesian/SmoothingLab";
import { BaumWelchLab, BwExplorer, BwTable } from "@/labs/bayesian/BaumWelchLab";
import { DbnExplorer, DbnLab, DbnTable } from "@/labs/bayesian/DbnLab";
import { filter, machineHMM, MACHINE_SEQUENCE } from "@/lib/algorithms/hmm";
import { CountTable, LearnCpt, LearnCurveView } from "@/labs/bayesian/LearnCpt";
import { NoisyOrExplorer, NoisyOrLab, NoisyOrTable } from "@/labs/bayesian/NoisyOrLab";
import { InterventionExplorer, InterventionLab, InterventionTable } from "@/labs/bayesian/InterventionLab";
import { withConfounding } from "@/lib/algorithms/intervention";
import { BN_PRESETS } from "@/data/presets/bayes";
import { learningCurve } from "@/lib/algorithms/bnLearn";
import { BeliefPropLab, BpExplorer, BpTable, LoopyChart } from "@/labs/bayesian/BeliefPropLab";
import { MeanFieldExplorer, MeanFieldLab, MeanFieldTable } from "@/labs/bayesian/MeanFieldLab";
import { LearnMrfExplorer, LearnMrfLab, LearnMrfTable } from "@/labs/bayesian/LearnMrfLab";
import { CrfExplorer, CrfLab, CrfTable } from "@/labs/bayesian/CrfLab";
import { SpExplorer, SpTable, StructPerceptronLab } from "@/labs/bayesian/StructPerceptronLab";
import { CdExplorer, CdTable, ContrastiveLab } from "@/labs/bayesian/ContrastiveLab";
import { RatioMatchingLab, RmExplorer, RmTable } from "@/labs/bayesian/RatioMatchingLab";
import { BP_LOOPY_KEYS, BP_TREE_KEYS } from "@/lib/algorithms/bp";
import { NaiveBayesLab, NbExplorer, NbTable } from "@/labs/bayesian/NaiveBayesLab";
import { DecisionTreeLab, TreeExplorer, TreeTable } from "@/labs/bayesian/DecisionTreeLab";
import { LogisticExplorer, LogisticLab, LogisticTable } from "@/labs/bayesian/LogisticLab";
import { PerceptronExplorer, PerceptronLab, PerceptronTable } from "@/labs/bayesian/PerceptronLab";
import { KMeansExplorer, KMeansLab, KMeansTable } from "@/labs/bayesian/KMeansLab";
import { EmExplorer, EmLab, EmTable } from "@/labs/bayesian/EmLab";
import { KnnExplorer, KnnLab, KnnTable } from "@/labs/bayesian/KnnLab";
import { BoostExplorer, BoostLab, BoostTable } from "@/labs/bayesian/BoostLab";
import { BagExplorer, BagLab, BagTable } from "@/labs/bayesian/BagLab";
import { BiasVarianceLab, BvExplorer, BvTable } from "@/labs/bayesian/BiasVarianceLab";
import { MetropolisLab, MhExplorer, MhTable } from "@/labs/bayesian/MetropolisLab";
import { PageRankExplorer, PageRankLab, PageRankTable } from "@/labs/bayesian/PageRankLab";
import { MixingExplorer, MixingLab, MixingTable } from "@/labs/bayesian/MixingLab";
import { CftpExplorer, CftpLab, CftpTable } from "@/labs/bayesian/CftpLab";
import { KalmanLab, KfExplorer, KfTable } from "@/labs/bayesian/KalmanLab";
import { StructureExplorer, StructureLab, StructureTable } from "@/labs/bayesian/StructureLab";
import { CptSensExplorer, CptSensTable, CptSensitivityLab, SENS_PRESETS } from "@/labs/bayesian/CptSensitivityLab";
import { ElimExplorer, ElimOrderLab, ElimTable } from "@/labs/bayesian/ElimOrderLab";
import { ELIM_CASES } from "@/lib/algorithms/elimOrder";
import { MrfExplorer, MrfLab, MrfTable } from "@/labs/bayesian/MrfLab";
import { TemperingExplorer, TemperingLab, TemperingTable } from "@/labs/bayesian/TemperingLab";

// render in Chinese: the server snapshot of a zustand store is its initial state, so the language is mocked instead
vi.mock("@/store/settings", () => ({ useSettings: (sel: (s: { lang: string }) => unknown) => sel({ lang: "zh" }) }));

describe("hidden Markov model filtering in Chinese mode", () => {
  it("the lab, the step arithmetic, the table and the chart caption leave no English outside parentheses", () => {
    const lab = visible(createElement(HmmLab));
    expect(leftovers(lab, new Set())).toEqual([]);
    expect(lab).toContain("隐马尔可夫模型（hidden Markov model）");
    const h = machineHMM();
    const steps = filter(h, [...MACHINE_SEQUENCE, null]);
    for (const hour of [1, 2, 11]) {
      const v = visible(createElement(HmmStepView, { h, steps, hour }));
      expect(leftovers(v, new Set())).toEqual([]);
    }
    expect(visible(createElement(HmmStepView, { h, steps, hour: 2 }))).toContain("第 2 小时：检查结果为未通过");
    expect(visible(createElement(HmmStepView, { h, steps, hour: 11 }))).toContain("没有观测，所以信念就是预测");
    const chart = visible(createElement(HmmDriftChart, { h, seq: MACHINE_SEQUENCE }));
    expect(leftovers(chart, new Set())).toEqual([]);
    expect(chart).toContain("到第 9 小时已在 0.01 以内");
  });
  it("the particle filter, its run table and its error chart leave no English outside parentheses", () => {
    const intro = visible(createElement(ParticleFilter));
    expect(leftovers(intro, new Set())).toEqual([]);
    expect(intro).toContain("粒子滤波（particle filter）");
    const run = visible(createElement(ParticleRun));
    expect(leftovers(run, new Set())).toEqual([]);
    expect(run).toContain("重采样后故障数");
    const chart = visible(createElement(ParticleErrorChart));
    expect(leftovers(chart, new Set())).toEqual([]);
    expect(chart).toContain("1000 个粒子 0.0129");
  });
});

describe("learning network tables in Chinese mode", () => {
  it("leaves no English outside parentheses except the variable names and ML", () => {
    const intro = visible(createElement(LearnCpt));
    expect(leftovers(intro, new Set(["ML"]))).toEqual([]);
    expect(intro).toContain("拉普拉斯平滑（Laplace smoothing）");
    for (const id of ["credit", "burglary", "medical"]) {
      const bn = BN_PRESETS.find((p) => p.id === id)!.net;
      const names = new Set(["ML", ...bn.nodes.flatMap((n) => n.id.match(/[A-Za-z]{2,}/g) ?? [])]);
      expect(leftovers(visible(createElement(CountTable, { bn, n: 30 })), names)).toEqual([]);
      expect(leftovers(visible(createElement(LearnCurveView, { rows: learningCurve(bn, [10, 100], 3) })), names)).toEqual([]);
    }
  });
});

describe("smoothing and Viterbi in Chinese mode", () => {
  it("leave no English outside parentheses", () => {
    const keep = new Set(["Viterbi"]);
    const intro = visible(createElement(SmoothingLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("前向–后向算法（forward–backward）");
    for (const initial of [MACHINE_SEQUENCE, [0, 0, 1, 1, 1, 0, 1, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]]) expect(leftovers(visible(createElement(SmoothExplorer, { initial })), keep)).toEqual([]);
    expect(visible(createElement(SmoothExplorer))).toContain("一台全天正常、只是检查运气不好的机器");
  });
});

describe("noisy-OR in Chinese mode", () => {
  it("leaves no English outside the cause names", () => {
    const keep = new Set(["flu", "cold", "allergy"]);
    const intro = visible(createElement(NoisyOrLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("噪声或（noisy-OR）");
    for (const initialPresent of [[true, true, false], [false, false, false]]) expect(leftovers(visible(createElement(NoisyOrExplorer, { initialPresent })), keep)).toEqual([]);
    const table = visible(createElement(NoisyOrTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("0.147 对 0.900");
  });
});

describe("interventions in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["do"]);
    const intro = visible(createElement(InterventionLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("调整公式（adjustment formula）");
    const ex = visible(createElement(InterventionExplorer, {}));
    expect(leftovers(ex, keep)).toEqual([]);
    expect(ex).toContain("辛普森悖论：治疗在两组中都有帮助");
    expect(visible(createElement(InterventionExplorer, { initial: withConfounding(0) }))).toContain("观察与干预一致");
    expect(leftovers(visible(createElement(InterventionExplorer, { initial: withConfounding(0.4) })), keep)).toEqual([]);
    const table = visible(createElement(InterventionTable));
    expect(leftovers(table, keep)).toEqual([]);
  });
});

describe("belief propagation in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["Burglary", "Earthquake", "Alarm", "JohnCalls", "MaryCalls", "John", "Mary", "Disease", "Test", "Economy", "IncomeStable", "DebtBurden", "Default", "RiskAlert"]);
    const intro = visible(createElement(BeliefPropLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("信念传播（belief propagation，即和积算法 sum-product）");
    for (const initialCase of BP_TREE_KEYS) for (const initialStep of [0, 1, 2, 5, 999]) expect(leftovers(visible(createElement(BpExplorer, { initialCase, initialStep })), keep)).toEqual([]);
    expect(visible(createElement(BpExplorer, { initialStep: 999 }))).toContain("全部 18 条消息已发出");
    for (const initialCase of BP_LOOPY_KEYS) expect(leftovers(visible(createElement(LoopyChart, { initialCase })), keep)).toEqual([]);
    const table = visible(createElement(BpTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("误差为 0.0908");
  });
});

describe("naive Bayes in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set<string>();
    const intro = visible(createElement(NaiveBayesLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("朴素贝叶斯分类器（naive Bayes classifier）");
    for (const initialScenario of ["independent", "copied"] as const) for (const initialSize of [10, 200, 5000]) expect(leftovers(visible(createElement(NbExplorer, { initialScenario, initialSize })), keep)).toEqual([]);
    expect(visible(createElement(NbExplorer, { initialScenario: "copied" }))).toContain("所以 P(垃圾 | 邮件) = 0.911");
    const table = visible(createElement(NbTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("差距停在 0.098 左右");
  });
});

describe("decision trees in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set<string>();
    const intro = visible(createElement(DecisionTreeLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("信息增益（information gain）");
    for (const initialScenario of ["independent", "copied"] as const) for (const initialDepth of [1, 2, 4]) for (const initialSize of [10, 5000]) expect(leftovers(visible(createElement(TreeExplorer, { initialScenario, initialDepth, initialSize })), keep)).toEqual([]);
    expect(visible(createElement(TreeExplorer, { initialScenario: "copied" }))).toContain("平局时取列在前面的词");
    const table = visible(createElement(TreeTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("0.866 对 0.868");
  });
});

describe("logistic regression in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set<string>();
    const intro = visible(createElement(LogisticLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("逻辑回归（logistic regression）");
    for (const initialScenario of ["independent", "copied"] as const) for (const initialEpoch of [0, 10, 2000]) for (const initialSize of [10, 200]) expect(leftovers(visible(createElement(LogisticExplorer, { initialScenario, initialEpoch, initialSize })), keep)).toEqual([]);
    expect(visible(createElement(LogisticExplorer, { initialScenario: "copied" }))).toContain("各为 1.861");
    const table = visible(createElement(LogisticTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("0.849 对 0.848");
  });
});

describe("perceptron in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set<string>();
    const intro = visible(createElement(PerceptronLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("感知机（perceptron）");
    for (const initialKey of ["clean", "noFree", "noisy"] as const) for (const initialUpdate of [0, 1, 20, undefined]) for (const initialSize of [10, 200]) expect(leftovers(visible(createElement(PerceptronExplorer, { initialKey, initialUpdate, initialSize })), keep)).toEqual([]);
    expect(visible(createElement(PerceptronExplorer, { initialKey: "noFree" }))).toContain("每轮犯 34 个错误");
    const table = visible(createElement(PerceptronTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("0.871 对 0.870");
  });
});

describe("k-means in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["k"]);
    const intro = visible(createElement(KMeansLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("k 均值聚类（k-means）");
    for (const initialKey of ["three", "four", "uneven"] as const) for (const initialFrame of [0, 1, 2, undefined]) expect(leftovers(visible(createElement(KMeansExplorer, { initialKey, initialFrame, initialK: 3, initialStart: 1 })), keep)).toEqual([]);
    expect(visible(createElement(KMeansExplorer, { initialStart: 1 }))).toContain("平方和为 75.02");
    const table = visible(createElement(KMeansTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("最差为 518.99");
  });
});

describe("EM for a Gaussian mixture in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["k", "EM", "E", "M", "N"]);
    const intro = visible(createElement(EmLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("期望最大化（expectation–maximisation, EM）");
    for (const initialKey of ["three", "four", "uneven"] as const) for (const initialFrame of [0, 1, undefined]) expect(leftovers(visible(createElement(EmExplorer, { initialKey, initialFrame, initialK: 3, initialStart: 2 })), keep)).toEqual([]);
    expect(visible(createElement(EmExplorer))).toContain("对数似然为 -239.417");
    const table = visible(createElement(EmTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("只有 57 个");
  });
});

describe("k-nearest neighbours in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["k"]);
    const intro = visible(createElement(KnnLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("k 近邻（k-nearest neighbours）");
    for (const initialKey of ["overlap", "three", "uneven"] as const) for (const initialK of [1, 2, 25]) expect(leftovers(visible(createElement(KnnExplorer, { initialKey, initialK })), keep)).toEqual([]);
    expect(visible(createElement(KnnExplorer, { initialK: 2, initialQuery: { x: 5, y: 5 } }))).toContain("查询点 (5.00, 5.00)");
    const table = visible(createElement(KnnTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("会选 k = 3（84.0%）");
  });
});

describe("AdaBoost in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["AdaBoost", "x", "y", "h", "e", "ln"]);
    const intro = visible(createElement(BoostLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("决策桩（decision stump）");
    for (const initialKey of ["box", "diagonal", "overlap"] as const) for (const initialRound of [1, 2, 27, 200]) expect(leftovers(visible(createElement(BoostExplorer, { initialKey, initialRound })), keep)).toEqual([]);
    expect(visible(createElement(BoostExplorer))).toContain("从第 27 轮起，每个训练点都保持正确");
    const table = visible(createElement(BoostTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("重叠的点第 171 轮");
  });
});

describe("bagging in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["n"]);
    const intro = visible(createElement(BagLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("装袋（bagging，bootstrap aggregating）");
    for (const initialKey of ["box", "diagonal", "overlap"] as const)
      for (const initialDepth of [1, Infinity]) for (const initialTree of [1, 100]) expect(leftovers(visible(createElement(BagExplorer, { initialKey, initialDepth, initialTree })), keep)).toEqual([]);
    expect(visible(createElement(BagExplorer))).toContain("得到 67 个不同的点");
    const table = visible(createElement(BagTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("94.00%");
  }, 60000);
});

describe("bias and variance in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["x", "y", "f", "E", "Var", "k", "sin"]);
    const intro = visible(createElement(BiasVarianceLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("偏差²（bias²）");
    for (const initialFamily of ["tree", "knn"] as const) for (const initialIndex of [0, 3, 6]) expect(leftovers(visible(createElement(BvExplorer, { initialFamily, initialIndex })), keep)).toEqual([]);
    expect(visible(createElement(BvExplorer, { initialFamily: "tree", initialIndex: 3 }))).toContain("期望平方误差为 0.1631");
    const table = visible(createElement(BvTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("k 近邻最好的设置是 k = 4（0.1368）");
  }, 60000);
});

describe("Metropolis-Hastings in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["Metropolis", "Hastings", "Gibbs", "x", "w", "z", "u", "N", "U", "min", "k", "q"]);
    const intro = visible(createElement(MetropolisLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("有效样本量 N / (1 + 2 Σ ρ_k)");
    for (const initialTarget of ["coin", "modes"] as const)
      for (const initialWidth of initialTarget === "coin" ? [0.01, 1] : [0.1, 10]) for (const initialStep of [1, 200]) expect(leftovers(visible(createElement(MhExplorer, { initialTarget, initialWidth, initialStep })), keep)).toEqual([]);
    expect(visible(createElement(MhExplorer, { initialTarget: "modes", initialWidth: 0.1 }))).toContain("0.0% 的样本在右边的峰里");
    const table = visible(createElement(MhTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("10 个种子中有 8 个的链从没离开出发时所在的峰");
  }, 60000);
});

describe("the Kalman filter in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["x", "w", "v", "z", "q", "r", "t", "N", "K", "P"]);
    const intro = visible(createElement(KalmanLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("增益（gain）K = P⁻/(P⁻ + r)");
    for (const initialQ of [0, 0.1, 10]) for (const initialStep of [1, 50]) expect(leftovers(visible(createElement(KfExplorer, { initialQ, initialStep })), keep)).toEqual([]);
    expect(visible(createElement(KfExplorer, { initialStep: 50 }))).toContain("增益最终稳定在 0.2702");
    const table = visible(createElement(KfTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("样本贫化，sample impoverishment");
  }, 60000);
});

describe("structure learning in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["A", "B", "C", "N", "LL", "G", "AIC", "BIC", "CPT", "N_jk", "N_j", "ln", "k", "j", "n", "jk"]);
    const intro = visible(createElement(StructureLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("马尔可夫等价（Markov equivalent）");
    for (const initialTruth of ["chain", "collider", "weak"] as const) for (const initialN of [20, 5000]) expect(leftovers(visible(createElement(StructureExplorer, { initialTruth, initialN })), keep)).toEqual([]);
    expect(visible(createElement(StructureExplorer, { initialN: 20, initialSeed: 2 }))).toContain("选");
    const table = visible(createElement(StructureTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("卡方（chi-squared）");
  }, 60000);
});

describe("elimination orders in Chinese mode", () => {
  it("leaves no English outside parentheses apart from variable names", () => {
    const names = ELIM_CASES.flatMap((c) => c.net.nodes.map((n) => n.id));
    const keep = new Set([...names, "P", "CPT", "Xi", "Yi", "f", "k", "NP"]);
    const intro = visible(createElement(ElimOrderLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("最小填充（min-fill）");
    for (const c of ELIM_CASES) for (const initialOrder of ["default", "minFill", "maxDegree", "best"] as const) expect(leftovers(visible(createElement(ElimExplorer, { initialCase: c.key, initialOrder })), keep)).toEqual([]);
    const table = visible(createElement(ElimTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("树宽（treewidth）");
  }, 60000);
});

describe("CPT sensitivity in Chinese mode", () => {
  it("leaves no English outside parentheses apart from variable names", () => {
    const names = SENS_PRESETS.flatMap((k) => BN_PRESETS.find((p) => p.id === k)!.net.nodes.map((n) => n.id));
    const keep = new Set([...names, "Test", "P", "θ", "d"]);
    const intro = visible(createElement(CptSensitivityLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("敏感性（sensitivity analysis）");
    for (const initialPreset of SENS_PRESETS) for (const initialEntry of [0, 1, 2, 3, 4]) expect(leftovers(visible(createElement(CptSensExplorer, { initialPreset, initialEntry })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(CptSensTable)), keep)).toEqual([]);
  }, 60000);
});

describe("Baum–Welch in Chinese mode", () => {
  it("leaves no English outside parentheses apart from formal names", () => {
    const keep = new Set(["Baum", "Welch", "EM", "E", "M", "P", "ln", "A", "B"]);
    const intro = visible(createElement(BaumWelchLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("期望最大化（expectation–maximisation，EM）");
    for (const initialT of [50, 1000]) for (const initialStart of ["near", "identical", "random1"] as const) expect(leftovers(visible(createElement(BwExplorer, { initialT, initialStart, initialIter: 1 })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(BwTable)), keep)).toEqual([]);
  }, 60000);
});

describe("dynamic Bayesian networks in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["Boyen", "Koller", "W", "H", "F", "P", "Xi", "Oi", "c"]);
    const intro = visible(createElement(DbnLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("动态贝叶斯网络（dynamic Bayesian network）");
    for (const initialCoupling of [0, 0.6, 1]) for (const initialStep of [0, 1, 7, 20]) expect(leftovers(visible(createElement(DbnExplorer, { initialCoupling, initialStep })), keep)).toEqual([]);
    const table = visible(createElement(DbnTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("每步 31,744 次乘法");
  });
});

describe("PageRank in Chinese mode", () => {
  it("leaves no English outside parentheses and page names", () => {
    const keep = new Set(["PageRank", "A", "B", "C", "D", "E", "F", "L", "d", "n", "r", "k", "i", "j", "out", "frac", "sum", "to", "mathrm", "text", "dangling", "power", "iteration"]);
    const intro = visible(createElement(PageRankLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("随机冲浪者的平稳分布");
    for (const initialGraph of ["web", "dangling", "traps", "cycle"])
      for (const initialD of [0.85, 1])
        for (const initialDangling of ["spread", "drop"] as const) expect(leftovers(visible(createElement(PageRankExplorer, { initialGraph, initialD, initialDangling, initialIter: 3 })), keep)).toEqual([]);
    const table = visible(createElement(PageRankTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("不收敛");
  }, 120000);
});

describe("mixing times in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["PageRank", "Metropolis", "Hastings", "d", "t", "n", "x", "y", "P", "pi", "max", "min", "tfrac", "sum", "big", "le", "text", "mix", "rel", "lambda", "frac", "qquad", "ln", "t_mix", "t_rel", "π_min", "mixing", "time"]);
    const intro = visible(createElement(MixingLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("混合时间（mixing time）");
    for (const initialFamily of ["path", "cycle", "complete"] as const) for (const initialT of [0, 5, 1000]) expect(leftovers(visible(createElement(MixingExplorer, { initialFamily, initialN: 9, initialT })), keep)).toEqual([]);
    const table = visible(createElement(MixingTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("扩散");
  }, 120000);
});

describe("coupling from the past in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["MCMC", "CFTP", "T", "n", "u", "coupling", "from", "the", "past"]);
    const intro = visible(createElement(CftpLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("从过去耦合（coupling from the past）");
    for (const initialN of [3, 8]) for (const initialAttempt of [0, -1]) expect(leftovers(visible(createElement(CftpExplorer, { initialN, initialSample: 2, initialAttempt })), keep)).toEqual([]);
    const table = visible(createElement(CftpTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("从过去耦合是精确的");
  }, 120000);
});

describe("parallel tempering in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    // TeX command words and symbols in the swap formula
    const keep = new Set(["Metropolis", "T", "K", "N", "d", "x", "k", "log", "pi", "min", "exp", "text", "swap", "leftrightarrow", "Big", "big", "lo"]);
    const intro = visible(createElement(TemperingLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("并行回火（parallel tempering");
    for (const initialGap of [3, 5]) for (const initialK of [1, 2, 8]) expect(leftovers(visible(createElement(TemperingExplorer, { initialGap, initialK, initialSample: 0 })), keep)).toEqual([]);
    expect(visible(createElement(TemperingExplorer, { initialGap: 5, initialK: 1, initialSample: 0 }))).toContain("它从未离开起始的模式");
    const table = visible(createElement(TemperingTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("彻底失败");
  }, 120000);
});

describe("Markov networks in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    // symbols and TeX command words in the equations, and the method's short name
    const keep = new Set(["ICM", "J", "h", "x", "y", "Z", "N", "e", "i", "j", "ln", "frac", "prod", "sum", "mid", "in", "text", "rest", "qquad", "lo", "g"]);
    const intro = visible(createElement(MrfLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("马尔可夫网络（Markov network");
    for (const initialJ of [0, 2, 6]) for (const initialImage of [0, 7]) expect(leftovers(visible(createElement(MrfExplorer, { initialJ, initialImage })), keep)).toEqual([]);
    expect(visible(createElement(MrfExplorer, { initialJ: 0, initialImage: 0 }))).toContain("每种方法都返回观测");
    const table = visible(createElement(MrfTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("决策论预言");
  }, 120000);
});

describe("Mean field and loopy BP in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    // symbols and TeX command words in the equations, and the methods' short names
    const keep = new Set(["BP", "KL", "J", "h", "m", "m_i", "m_j", "q", "q_i", "x", "y", "Z", "N", "H", "P", "u", "i", "j", "k", "ln", "tanh", "artanh", "operatorname", "tfrac", "sum", "ge", "setminus", "to", "textstyle", "big", "Big", "qquad", "leftarrow", "in", "lo", "g", "approx", "cdot"]);
    const intro = visible(createElement(MeanFieldLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("平均场（mean field）");
    for (const initialJ of [0, 2, 5, 6]) for (const initialImage of [1, 10]) expect(leftovers(visible(createElement(MeanFieldExplorer, { initialJ, initialImage })), keep)).toEqual([]);
    expect(visible(createElement(MeanFieldExplorer, { initialJ: 5, initialImage: 1 }))).toContain("始终停不下来");
    const table = visible(createElement(MeanFieldTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("偶然结果");
  }, 120000);
});

describe("Learning a Markov network's coupling in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    // symbols and TeX command words in the equations, and the estimators' short names
    const keep = new Set(["ML", "PL", "S", "J", "n", "L", "Z", "E", "N", "D", "x", "i", "j", "z", "e", "d", "ln", "frac", "bar", "mathbb", "mathrm", "mathcal", "sigma", "Big", "sum", "in", "qquad", "lo", "g", "Var", "dJ"]);
    const intro = visible(createElement(LearnMrfLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("伪似然（pseudo-likelihood）");
    for (const [initialJ, initialN, initialSet] of [[1, 1, 0], [2, 0, 9], [2, 0, 19], [0, 3, 0]]) expect(leftovers(visible(createElement(LearnMrfExplorer, { initialJ, initialN, initialSet })), keep)).toEqual([]);
    expect(visible(createElement(LearnMrfExplorer, { initialJ: 2, initialN: 0, initialSet: 9 }))).toContain("全是一种颜色");
    expect(visible(createElement(LearnMrfExplorer, { initialJ: 2, initialN: 0, initialSet: 19 }))).toContain("伪似然一直上升");
    const table = visible(createElement(LearnMrfTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("贝叶斯估计");
  }, 120000);
});

describe("Conditional random fields in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    // symbols and TeX command words in the equations, and the method's short name
    const keep = new Set(["CRF", "J", "h", "b", "x", "y", "Z", "L", "P", "E", "i", "j", "ln", "frac", "exp", "sum", "partial", "mathbb", "mathcal", "D", "in", "Big", "big", "textstyle", "mid", "lo", "g"]);
    const intro = visible(createElement(CrfLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("条件随机场（conditional random field");
    for (const [initialSource, initialN, initialSet, initialTest] of [[1, 1, 0, 11], [0, 0, 4, 2], [1, 2, 3, 7]]) expect(leftovers(visible(createElement(CrfExplorer, { initialSource, initialN, initialSet, initialTest })), keep)).toEqual([]);
    const table = visible(createElement(CrfTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("噪声模型存疑");
  }, 120000);
});

describe("The structured perceptron in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    // symbols and TeX command words in the equation, and the model's short name
    const keep = new Set(["CRF", "J", "h", "b", "J/h", "b/h", "S", "A", "B", "w", "f", "x", "y", "Z", "x*", "hat", "arg", "max", "cdot", "leftarrow", "star", "text", "if", "ne", "qquad", "lo", "g", "ar"]);
    const intro = visible(createElement(StructPerceptronLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("结构化感知机（structured perceptron）");
    for (const [initialSource, initialN, initialSet, initialTest] of [[0, 1, 0, 0], [1, 0, 2, 5]]) expect(leftovers(visible(createElement(SpExplorer, { initialSource, initialN, initialSet, initialTest })), keep)).toEqual([]);
    const table = visible(createElement(SpTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("从不需要 Z(y)");
  }, 120000);
});

describe("Contrastive divergence in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    // method names, symbols and TeX command words in the equations
    const keep = new Set(["CD-1", "CD-10", "PCD", "CD", "ML", "J", "S", "n", "E", "k", "c", "x", "D", "ln", "P", "frac", "partial", "bar", "mathbb", "mathcal", "approx", "sum", "big", "leftarrow", "eta", "widehat", "lo", "g", "ar"]);
    const intro = visible(createElement(ContrastiveLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("对比散度（contrastive divergence，CD-k）");
    for (const [initialSource, initialN, initialSet] of [[1, 0, 0], [0, 1, 2], [2, 0, 4]]) expect(leftovers(visible(createElement(CdExplorer, { initialSource, initialN, initialSet })), keep)).toEqual([]);
    const table = visible(createElement(CdTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("平行回火（parallel tempering");
  }, 120000);
});

describe("Ratio matching in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    // method names, symbols and TeX command words in the equations
    const keep = new Set(["CD-1", "CD", "ML", "J", "S", "n", "v", "d", "x", "D", "N", "j", "RM", "PL", "Z", "P", "mathrm", "arg", "min", "frac", "sum", "in", "mathcal", "sigma", "qquad", "ln", "lo", "g", "ar"]);
    const intro = visible(createElement(RatioMatchingLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("比率匹配（ratio matching，Hyvärinen，2007）");
    for (const [initialSource, initialN, initialSet] of [[0, 0, 0], [1, 1, 2], [2, 0, 4]]) expect(leftovers(visible(createElement(RmExplorer, { initialSource, initialN, initialSet })), keep)).toEqual([]);
    const table = visible(createElement(RmTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("到达上限");
  }, 120000);
});
