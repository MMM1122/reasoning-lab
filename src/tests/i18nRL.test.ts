import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { leftovers, visible } from "./zhRender";
import { CliffLab, CliffResults, CliffSweepView, EpisodeReplay, NStepBlock } from "@/labs/reinforcement/CliffLab";
import { MaxBiasLab, MaxBiasResults } from "@/labs/reinforcement/MaxBiasLab";
import { BlockingView, DynaLab, ShortcutView, SlipperyBlock, SlipperyTable, SweepingBlock, SweepTable } from "@/labs/reinforcement/DynaLab";
import { RLGuide } from "@/labs/reinforcement/RLLab";
import { OptimisticBlock, OptimisticView, SlipperyCurveChart } from "@/labs/reinforcement/OptimisticBlock";
import { ExploreBlock, ExploreTable } from "@/labs/reinforcement/ExploreBlock";
import { ThompsonPredict, ThompsonView } from "@/labs/reinforcement/ThompsonView";
import { GradientBandit, GradientChart, GradientRun } from "@/labs/reinforcement/GradientBandit";
import { AdvExplorer, AdversarialBandit, AdvTable } from "@/labs/reinforcement/AdversarialBandit";
import { ContextualBandit, ContextualExplorer, ContextualTable } from "@/labs/reinforcement/ContextualBandit";
import { PolicyGradientExplorer, PolicyGradientLab, PolicyGradientTable } from "@/labs/reinforcement/PolicyGradientLab";
import { ActorCriticExplorer, ActorCriticLab, ActorCriticTable } from "@/labs/reinforcement/ActorCriticLab";
import { LambdaView, TraceBlock } from "@/labs/reinforcement/TraceLab";
import { TdExplorer, TdPrediction, TdTable } from "@/labs/reinforcement/TdPrediction";
import { BatchExplorer, BatchTable, BatchTdLab } from "@/labs/reinforcement/BatchTdLab";
import { OffExplorer, OffPolicyLab, OffTable } from "@/labs/reinforcement/OffPolicyLab";
import { ShapingExplorer, ShapingLab, ShapingTable } from "@/labs/reinforcement/ShapingLab";
import { ApproxExplorer, ApproxQLab, ApproxTable } from "@/labs/reinforcement/ApproxQLab";
import { cliffComparison, cliffSweep, maxBiasExperiment, MAX_BIAS, shortcutExperiment, DYNA_PLUS_KAPPA, kappaSweep, blockingExperiment, slipperyModels, optimisticModels, exploreRow, slipperyTruth, lambdaSweep } from "@/lib/algorithms/rl";
import { RmaxExplorer, RmaxLab, RmaxTable } from "@/labs/reinforcement/RmaxLab";
import { SuccessorExplorer, SuccessorLab, SuccessorTable } from "@/labs/reinforcement/SuccessorLab";
import { GittinsExplorer, GittinsLab, GittinsTable } from "@/labs/reinforcement/GittinsLab";

// render in Chinese: the server snapshot of a zustand store is its initial state, so the language is mocked instead
vi.mock("@/store/settings", () => ({ useSettings: (sel: (s: { lang: string }) => unknown) => sel({ lang: "zh" }) }));

/** algorithm names, and the max of the notation max Q(s, a), stay as they are in Chinese text */
const ALLOWED = new Set(["Q", "learning", "SARSA", "max", "TD"]);

describe("the cliff comparison in Chinese mode", () => {
  it("the introduction, prediction and results leave no English outside the algorithm names", () => {
    const intro = visible(createElement(CliffLab));
    expect(leftovers(intro, ALLOWED)).toEqual([]);
    expect(intro).toContain("悬崖行走");
    const { m, q, sarsa, expected } = cliffComparison(1, 500, 0.1, 0.5);
    const results = visible(createElement(CliffResults, { m, q, sarsa, expected, epsilon: 0.1, decay: false }));
    expect(leftovers(results, ALLOWED)).toEqual([]);
    expect(results).toContain(`SARSA 的贪婪路径：${sarsa.path.length - 1} 步`);
    expect(results).toContain("期望 SARSA 的贪婪路径：11 步");
    expect(results).toContain("最后 100 回合奖励");
    // the note on ε falling to 0, and the sweep over ε
    const d = cliffComparison(1, 500, 0.1, 0.5, true);
    const decayed = visible(createElement(CliffResults, { m: d.m, q: d.q, sarsa: d.sarsa, expected: d.expected, epsilon: 0.1, decay: true }));
    expect(leftovers(decayed, ALLOWED)).toEqual([]);
    expect(decayed).toContain("500 个回合后 SARSA 的贪婪路径仍是 13 步");
    const sweep = visible(createElement(CliffSweepView, { rows: cliffSweep(1) }));
    expect(leftovers(sweep, ALLOWED)).toEqual([]);
    expect(sweep).toContain("-20.5 ★");
    // the value grids' captions and the view switch
    expect(results).toContain("贪婪路径");
    expect(results).toContain("值 max Q(s, a)");
    const values = visible(createElement(CliffResults, { m, q, sarsa, expected, epsilon: 0.1, decay: false, initialView: "values" }));
    expect(leftovers(values, ALLOWED)).toEqual([]);
    expect(values).toContain("SARSA：每个格子中最好的动作值");
    expect(values).toContain("最远端为 −8");
    const nstep = visible(createElement(NStepBlock));
    expect(leftovers(nstep, ALLOWED)).toEqual([]);
    expect(nstep).toContain("看得更远");
    // the replay, at its first and last update
    const runs = [{ key: "sarsa", name: "SARSA", steps: sarsa.last }];
    for (const initial of [0, sarsa.last.length - 1]) {
      const replay = visible(createElement(EpisodeReplay, { m, runs, initial }));
      expect(leftovers(replay, ALLOWED)).toEqual([]);
      expect(replay).toContain("回放最后一个训练回合");
    }
    expect(visible(createElement(EpisodeReplay, { m, runs, initial: sarsa.last.length - 1 }))).toContain("（终止：只有 r）");
  });
});

describe("the maximisation-bias example in Chinese mode", () => {
  it("leaves no English outside the algorithm names", () => {
    const intro = visible(createElement(MaxBiasLab));
    expect(leftovers(intro, ALLOWED)).toEqual([]);
    expect(intro).toContain("均值 −0.1");
    const results = visible(createElement(MaxBiasResults, { res: maxBiasExperiment({ ...MAX_BIAS, runs: 50 }), bActions: 10 }));
    expect(leftovers(results, ALLOWED)).toEqual([]);
    expect(results).toContain("双 Q 学习");
  });
});

describe("Dyna-Q in Chinese mode", () => {
  it("the introduction, prediction and the shortcut maze leave no English outside the algorithm names", () => {
    const intro = visible(createElement(DynaLab));
    expect(leftovers(intro, new Set([...ALLOWED, "Dyna"]))).toEqual([]);
    expect(intro).toContain("规划（planning）");
    const { after, rows } = shortcutExperiment(1);
    const maze = visible(createElement(ShortcutView, { after, rows }));
    expect(leftovers(maze, new Set([...ALLOWED, "Dyna"]))).toEqual([]);
    expect(maze).toContain("当世界改变时");
    expect(maze).not.toContain("Dyna-Q+");
    const both = shortcutExperiment(1, [10, 50], DYNA_PLUS_KAPPA);
    const plusMaze = visible(createElement(ShortcutView, { after, rows: [...rows, ...both.rows] }));
    expect(leftovers(plusMaze, new Set([...ALLOWED, "Dyna"]))).toEqual([]);
    expect(plusMaze).toContain("Dyna-Q+，50 个规划步");
    expect(plusMaze).toContain("代价是即使什么都没变");
    const sweep = visible(createElement(SweepingBlock));
    expect(leftovers(sweep, new Set([...ALLOWED, "Dyna"]))).toEqual([]);
    const table = visible(createElement(SweepTable, { rows: [{ n: 5, dynaShortest: 7, sweepShortest: 7, dynaUpdates: 5042.5, sweepUpdates: 2382.5 }] }));
    expect(leftovers(table, new Set([...ALLOWED, "Dyna"]))).toEqual([]);
    expect(table).toContain("优先扫描：最短 / 更新数");
    const withKappa = visible(createElement(ShortcutView, { after, rows, kappas: kappaSweep(1) }));
    expect(leftovers(withKappa, new Set([...ALLOWED, "Dyna"]))).toEqual([]);
    expect(withKappa).toContain("奖励加成该多大");
    const b = blockingExperiment(1);
    const blocking = visible(createElement(BlockingView, { after: b.after, rows: b.rows }));
    expect(leftovers(blocking, new Set([...ALLOWED, "Dyna"]))).toEqual([]);
    expect(blocking).toContain("当已知路线被堵住时");
    expect(blocking).toContain("（上限）");
    const slip = slipperyModels();
    const slipView = visible(createElement(SlipperyTable, slip));
    expect(leftovers(slipView, new Set([...ALLOWED, "Dyna"]))).toEqual([]);
    expect(slipView).toContain("第 1 行第 3 列向东");
    const slipIntro = visible(createElement(SlipperyBlock));
    expect(leftovers(slipIntro, new Set([...ALLOWED, "Dyna"]))).toEqual([]);
    expect(slipIntro).toContain("计数模型（counted model）");
    const guide = visible(createElement(RLGuide, { onPick: () => {} }));
    expect(leftovers(guide, new Set([...ALLOWED, "Dyna"]))).toEqual([]);
    expect(guide).toContain("阅读指南");
  }, 30000);
  it("optimistic starting values and the error chart leave no English outside the algorithm names", () => {
    const opt = optimisticModels();
    const optView = visible(createElement(OptimisticView, { ...opt, again: 0.432 }));
    expect(leftovers(optView, new Set([...ALLOWED, "Dyna"]))).toEqual([]);
    expect(optView).toContain("第 1 行第 2 列 7 次");
    const optIntro = visible(createElement(OptimisticBlock));
    expect(leftovers(optIntro, new Set([...ALLOWED, "Dyna"]))).toEqual([]);
    expect(optIntro).toContain("乐观初始值（optimistic starting values）");
    const curve = visible(createElement(SlipperyCurveChart));
    expect(leftovers(curve, new Set([...ALLOWED, "Dyna"]))).toEqual([]);
    expect(curve).toContain("q₀ = 1 的计数模型 0.006");
    const exTruth = slipperyTruth();
    const exRows = [1, 2, 3, 4, 5].map((s) => exploreRow(s));
    const exView = visible(createElement(ExploreTable, { truth: exTruth, rows: exRows, want: 5 }));
    expect(leftovers(exView, new Set([...ALLOWED, "Dyna"]))).toEqual([]);
    expect(exView).toContain("加成 β = 0.05");
    expect(exView).toContain("表中有 4 次运行的起点值很接近");
    const exIntro = visible(createElement(ExploreBlock));
    expect(leftovers(exIntro, new Set([...ALLOWED, "Dyna"]))).toEqual([]);
    expect(exIntro).toContain("基于次数的加成（exploration bonus）");
  }, 60000);
  it("Thompson sampling's prediction and posterior view leave no English outside parentheses", () => {
    // UCB1 is the algorithm's name, kept as it is in the bandit chart
    expect(leftovers(visible(createElement(ThompsonPredict, null, "x")), new Set(["UCB"]))).toEqual([]);
    const v = visible(createElement(ThompsonView, { means: [0.2, 0.5, 0.9, 0.4], Q: [0.1, 0.6, 0.88, 0], N: [12, 40, 900, 0], sd: 1, t: 952 }));
    expect(leftovers(v, new Set())).toEqual([]);
    expect(v).toContain("最优的臂 3 最终应该最窄");
    expect(v).toContain("0.00 ± 2.00");
  });
});

describe("SARSA(λ) in Chinese mode", () => {
  it("the introduction, prediction, table and chart leave no English outside parentheses", () => {
    const intro = visible(createElement(TraceBlock));
    expect(leftovers(intro, new Set(["SARSA", "TD"]))).toEqual([]);
    expect(intro).toContain("资格迹（eligibility trace）");
    for (const kind of ["replacing", "accumulating"] as const) {
      const view = visible(createElement(LambdaView, { rows: lambdaSweep(kind, 0.5, [0, 0.95], 2, 120), kind, alpha: 0.5 }));
      expect(leftovers(view, new Set(["SARSA"]))).toEqual([]);
    }
  });
});

describe("the gradient bandit in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["REINFORCE", "UCB", "softmax"]);
    const intro = visible(createElement(GradientBandit));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("策略梯度（policy gradient）");
    for (const initialShift of [0, 4] as const) for (const initialBaseline of [true, false]) expect(leftovers(visible(createElement(GradientRun, { initialShift, initialBaseline })), keep)).toEqual([]);
    for (const initialShift of [0, 4] as const) expect(leftovers(visible(createElement(GradientChart, { initialShift })), keep)).toEqual([]);
    expect(visible(createElement(GradientChart))).toContain("梯度，无基线 47%");
  });
});

describe("TD and Monte Carlo prediction in Chinese mode", () => {
  it("leaves no English outside the algorithm names", () => {
    const intro = visible(createElement(TdPrediction));
    expect(leftovers(intro, ALLOWED)).toEqual([]);
    expect(intro).toContain("（自举，bootstrapping）");
    for (const initialEpisode of [1, 50]) expect(leftovers(visible(createElement(TdExplorer, { initialEpisode })), ALLOWED)).toEqual([]);
    const table = visible(createElement(TdTable));
    expect(leftovers(table, ALLOWED)).toEqual([]);
    expect(table).toContain("最好的 TD(0) 设置（α = 0.05）为 0.035");
  });
});

describe("reward shaping in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const intro = visible(createElement(ShapingLab));
    expect(leftovers(intro, ALLOWED)).toEqual([]);
    expect(intro).toContain("基于势的塑形（potential-based shaping）");
    for (const initial of ["none", "manhattan", "true", "naive"] as const) expect(leftovers(visible(createElement(ShapingExplorer, { initial })), ALLOWED)).toEqual([]);
    const table = visible(createElement(ShapingTable));
    expect(leftovers(table, ALLOWED)).toEqual([]);
    expect(table).toContain("50 次运行中有 11 次");
  });
});

describe("Q-learning with features in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set([...ALLOWED, "w", "s", "a", "r", "G", "E", "u_a", "v_a", "φ", "q̂"]);
    const intro = visible(createElement(ApproxQLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("半梯度（semi-gradient）");
    for (const initialGrid of ["open", "wall"] as const) for (const initialFeatures of ["table", "rowcol", "coords"] as const) expect(leftovers(visible(createElement(ApproxExplorer, { initialGrid, initialFeatures, initialEpisodes: 200 })), keep)).toEqual([]);
    expect(visible(createElement(ApproxExplorer, { initialFeatures: "coords" }))).toContain("步内未到达");
    const table = visible(createElement(ApproxTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("致命三元组");
  }, 60000);
});

describe("batch TD and batch Monte Carlo in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set([...ALLOWED, "MC", "V", "X", "Y", "P", "Q", "L", "A", "B", "C", "D", "E"]);
    const intro = visible(createElement(BatchTdLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("确定性等价估计，certainty equivalence");
    for (const [initialSource, initialCount] of [["two", 10], ["fork", 10], ["loop", 10], ["walk", 1], ["walk", 100]] as const) expect(leftovers(visible(createElement(BatchExplorer, { initialSource, initialCount })), keep)).toEqual([]);
    expect(visible(createElement(BatchExplorer))).toContain("琥珀色的格子");
    const table = visible(createElement(BatchTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("100 个回合后，它的误差为 0.037");
  });
});

describe("importance sampling in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set([...ALLOWED, "G", "P", "A", "B", "C", "D", "E", "n", "b", "Σ", "ρ", "π"]);
    const intro = visible(createElement(OffPolicyLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("重要性采样（importance sampling）");
    for (const [initialTarget, initialBehaviour, initialEpisodes] of [[0.7, 0.5, 10], [1, 0.5, 3], [0.5, 0.9, 100], [0.5, 0.5, 5], [0.3, 0.6, 200]]) expect(leftovers(visible(createElement(OffExplorer, { initialTarget, initialBehaviour, initialEpisodes })), keep)).toEqual([]);
    expect(visible(createElement(OffExplorer, { initialTarget: 0.5, initialBehaviour: 0.9 }))).toContain("方差无穷大");
    const table = visible(createElement(OffTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("加权估计的平均仍为 0.683");
  });
});

describe("adversarial bandits in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["EXP", "UCB", "exp", "Auer", "K", "p", "w", "x"]);
    const intro = visible(createElement(AdversarialBandit));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("对抗性多臂老虎机（adversarial bandit）");
    for (const initialEnv of ["stationary", "switching", "adversary"] as const) for (const initialRound of [1, 10, 1000]) expect(leftovers(visible(createElement(AdvExplorer, { initialEnv, initialRound })), keep)).toEqual([]);
    const table = visible(createElement(AdvTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("EXP3 的平均遗憾 16");
  }, 60000);
});

describe("contextual bandits in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["LinUCB", "UCB", "x", "u", "t", "n", "ln", "A", "I", "b", "r", "a", "T", "text", "score", "sum", "tau", "top", "theta", "alpha", "sqrt", "quad"]);
    const intro = visible(createElement(ContextualBandit));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("情境多臂老虎机（contextual bandit）");
    for (const initialModel of ["linear", "xor"] as const) expect(leftovers(visible(createElement(ContextualExplorer, { initialModel })), keep)).toEqual([]);
    const table = visible(createElement(ContextualTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("跨情境泛化是对模型下的赌注");
  }, 120000);
});

describe("policy gradient in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["REINFORCE", "J", "p", "G", "t", "h", "L", "R", "b", "A", "pi", "right", "other", "text", "frac", "e", "qquad", "leftarrow", "alpha", "big", "quad", "softmax", "ln"]);
    const intro = visible(createElement(PolicyGradientLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("策略梯度（policy gradient）");
    for (const initialMethod of ["reinforce", "baseline", "egreedy"] as const) expect(leftovers(visible(createElement(PolicyGradientExplorer, { initialMethod })), keep)).toEqual([]);
    const table = visible(createElement(PolicyGradientTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("16 倍大的步长");
  }, 120000);
});

describe("actor-critic in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["REINFORCE", "J", "p", "V", "r", "s", "z", "A", "TD", "pi", "right", "left", "goal", "delta", "alpha", "qquad", "leftarrow", "frac", "partial", "ln", "actor", "critic"]);
    const intro = visible(createElement(ActorCriticLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("演员-评论者（actor-critic）");
    for (const initialCritic of ["cells", "aliased"] as const) for (const initialEpisode of [1, 50, 500]) expect(leftovers(visible(createElement(ActorCriticExplorer, { initialCritic, initialEpisode })), keep)).toEqual([]);
    const table = visible(createElement(ActorCriticTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("代价是偏差");
  }, 120000);
});

describe("R-max in Chinese mode", () => {
  it("leaves no English outside the kept terms", () => {
    const keep = new Set(["R", "max", "MAX", "near", "optimal", "Brafman", "Tennenholtz", "a", "general", "polynomial", "time", "algorithm", "for", "near-optimal", "reinforcement", "learning", "IJCAI", "R_max", "m", "s", "B", "S", "N", "E", "W", "Q", "V", "start"]);
    const intro = visible(createElement(RmaxLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("R-max");
    for (const initialMethod of ["qeps", "qopt", "rmax1", "rmax30"] as const) expect(leftovers(visible(createElement(RmaxExplorer, { initialMethod })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(RmaxTable)), keep)).toEqual([]);
  }, 120000);
});

describe("the successor representation in Chinese mode", () => {
  it("leaves no English outside the kept terms", () => {
    const keep = new Set(["Dayan", "Improving", "generalization", "for", "temporal", "difference", "learning", "the", "successor", "representation", "Neural", "Computation", "Momennejad", "The", "in", "human", "reinforcement", "Nature", "Human", "Behaviour", "M", "Q", "A", "B", "s", "a", "x", "w", "e_s"]);
    const intro = visible(createElement(SuccessorLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("后继表示（successor representation）");
    for (const initialShow of [0, 6, 11]) expect(leftovers(visible(createElement(SuccessorExplorer, { initialShow })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(SuccessorTable)), keep)).toEqual([]);
  }, 120000);
});

describe("the Gittins index in Chinese mode", () => {
  it("leaves no English outside parentheses apart from symbols and the citation", () => {
    const keep = new Set(["Gittins", "Beta", "UCB", "UCB1", "ln", "Bandit", "processes", "and", "dynamic", "allocation", "indices", "Journal", "of", "the", "Royal", "Statistical", "Society", "Series", "B", "V", "p", "t", "n", "a", "b", "max"]);
    const intro = visible(createElement(GittinsLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("Gittins 指数（Gittins index）");
    for (const initialGamma of [0.5, 0.9, 0.99]) for (const [initialS, initialF] of [[0, 0], [1, 0], [5, 5]]) expect(leftovers(visible(createElement(GittinsExplorer, { initialGamma, initialS, initialF })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(GittinsTable)), keep)).toEqual([]);
  });
});
