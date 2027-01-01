import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { leftovers, visible } from "./zhRender";
import { CutsetTable, TreeCspLab, TreeStepView } from "@/labs/constraints/TreeCspLab";
import { BackjumpLab, JumpChart, JumpExplorer, JumpTable } from "@/labs/constraints/BackjumpLab";
import { SymmetryExplorer, SymmetryLab, SymmetryTable } from "@/labs/constraints/SymmetryLab";
import { CspElimLab, ElimCspTable, ElimExplorer } from "@/labs/constraints/CspElimLab";
import { TabuExplorer, TabuLab, TabuTable } from "@/labs/constraints/TabuLab";
import { BreakoutExplorer, BreakoutLab, BreakoutTable } from "@/labs/constraints/BreakoutLab";
import { DbExplorer, DbTable, DistributedBreakoutLab } from "@/labs/constraints/DistributedBreakoutLab";
import { AbtExplorer, AbtLab, AbtTable } from "@/labs/constraints/AbtLab";
import { AwcExplorer, AwcLab, AwcTable } from "@/labs/constraints/AwcLab";
import { LdsExplorer, LdsLab, LdsTable } from "@/labs/constraints/LdsLab";
import { RestartExplorer, RestartLab, RestartTable } from "@/labs/constraints/RestartLab";
import { BreadthTree, IbExplorer, IbLab, IbTable } from "@/labs/constraints/IbLab";
import { WdegExplorer, WdegLab, WdegTable } from "@/labs/constraints/WdegLab";
import { MacExplorer, MacLab, MacTable } from "@/labs/constraints/MacLab";
import { NogoodExplorer, NogoodLab, NogoodTable } from "@/labs/constraints/NogoodLab";
import { AnnealTrace, LocalRunsView, LocalSearchCompare, LocalSolvedChart } from "@/labs/constraints/LocalSearchCompare";
import { localSearch, LOCAL_METHODS } from "@/lib/algorithms/localSearch";
import { cutsetComparison, solveTree, TREE_PROBLEMS } from "@/lib/algorithms/cspTree";

// render in Chinese: the server snapshot of a zustand store is its initial state, so the language is mocked instead
import { BnbExplorer, BnbTable, SoftCspLab } from "@/labs/constraints/SoftCspLab";
import { GaExplorer, GaLab, GaTable } from "@/labs/constraints/GaLab";
import { PathConsistencyLab, PcCompareTable, PcExplorer } from "@/labs/constraints/PathConsistencyLab";
import { DomainSplitLab, SplitExplorer, SplitTable } from "@/labs/constraints/DomainSplitLab";
import { Ac4Explorer, Ac4Lab, Ac4Table } from "@/labs/constraints/Ac4Lab";
import { GacExplorer, GacLab, GacTable, SudokuCompare } from "@/labs/constraints/GacLab";
import { AnnealLab, AnnealTable, BoltzmannExplorer, ScheduleCurves, ANNEAL_TEMPS } from "@/labs/constraints/AnnealLab";
import { SCHEDULES } from "@/lib/algorithms/annealChain";
import { gac, gacProblem, GAC_EXPLORE } from "@/lib/algorithms/gac";
import { ac4, ac4Problem, AC4_EXPLORE } from "@/lib/algorithms/ac4";
import { SPLIT_PROBLEMS } from "@/lib/algorithms/domainSplit";
import { PC_PROBLEM_KEYS } from "@/lib/algorithms/pathConsistency";
vi.mock("@/store/settings", () => ({ useSettings: (sel: (s: { lang: string }) => unknown) => sel({ lang: "zh" }) }));

// variable names are the problem's own identifiers
const VARS = new Set(["WA", "NT", "SA", "NSW"]);

describe("tree-structured CSPs in Chinese mode", () => {
  it("the lab, every step of the tree traces and the cutset table leave no English outside parentheses", () => {
    expect(leftovers(visible(createElement(TreeCspLab)), VARS)).toEqual([]);
    for (const id of ["chain", "noSA"] as const) {
      const csp = TREE_PROBLEMS[id].make();
      const res = solveTree(csp, TREE_PROBLEMS[id].root);
      for (let k = 0; k <= res.steps.length; k++) expect(leftovers(visible(createElement(TreeStepView, { csp, res, shown: k })), VARS)).toEqual([]);
    }
    const csp = TREE_PROBLEMS.noSA.make();
    const res = solveTree(csp, "WA");
    expect(visible(createElement(TreeStepView, { csp, res, shown: res.steps.length }))).toContain("赋值 T = 红（red）");
    const table = visible(createElement(CutsetTable, { rows: cutsetComparison() }));
    expect(leftovers(table, VARS)).toEqual([]);
    expect(table).toContain("最差的一种要 179 次检查");
  }, 60000);
  it("the local search comparison, its runs, the annealing trace and the chart leave no English outside parentheses", () => {
    const intro = visible(createElement(LocalSearchCompare));
    expect(leftovers(intro, new Set())).toEqual([]);
    expect(intro).toContain("模拟退火");
    for (const seed of [1, 2]) {
      const runs = LOCAL_METHODS.map((m) => localSearch(m, 8, seed, 1000));
      const v = visible(createElement(LocalRunsView, { runs }));
      expect(leftovers(v, new Set())).toEqual([]);
      const tr = visible(createElement(AnnealTrace, { run: runs[2] }));
      expect(leftovers(tr, new Set())).toEqual([]);
    }
    expect(visible(createElement(LocalRunsView, { runs: LOCAL_METHODS.map((m) => localSearch(m, 8, 1, 1000)) }))).toContain("困在局部极小值");
    const chart = visible(createElement(LocalSolvedChart, { n: 16 }));
    expect(leftovers(chart, new Set())).toEqual([]);
    expect(chart).toContain("最少冲突 30");
  });
});

describe("backjumping in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const intro = visible(createElement(BackjumpLab));
    expect(leftovers(intro, new Set())).toEqual([]);
    expect(intro).toContain("冲突导向回跳（conflict-directed backjumping）");
    for (const initial of ["thrash", "queens", "random"] as const) {
      const view = visible(createElement(JumpExplorer, { initial }));
      expect(leftovers(view, new Set())).toEqual([]);
    }
    expect(visible(createElement(JumpExplorer))).toContain("F 取值用尽，冲突集为 {A}，所以搜索退回到 A，即该集合中最近的变量");
    const table = visible(createElement(JumpTable));
    expect(leftovers(table, new Set())).toEqual([]);
    expect(table).toContain("14 皇后有 1,399 个死路，总共却只跳过 373 个变量");
    expect(leftovers(visible(createElement(JumpChart)), new Set())).toEqual([]);
  });
});

describe("soft constraints in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set<string>();
    const intro = visible(createElement(SoftCspLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("深度优先分支定界（depth-first branch and bound）");
    for (const initialMode of ["all", "bnb", "bound"] as const) for (const initialStep of [0, 5, 40, 99999]) expect(leftovers(visible(createElement(BnbExplorer, { initialMode, initialStep })), keep)).toEqual([]);
    const table = visible(createElement(BnbTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("而下界又把它减半（41,550）");
  });
});

describe("genetic algorithms in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set<string>();
    const intro = visible(createElement(GaLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("遗传算法（genetic algorithm）");
    for (const initialCrossover of [true, false]) {
      const ex = visible(createElement(GaExplorer, { initialCrossover }));
      expect(leftovers(ex, keep)).toEqual([]);
    }
    expect(visible(createElement(GaExplorer, {}))).toContain("用了 799 次适应度评估");
    const table = visible(createElement(GaTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("同样预算下为 89%");
  });
});

describe("path consistency in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["AC", "PC"]);
    const intro = visible(createElement(PathConsistencyLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("路径一致性（path consistency）");
    for (const initialProblem of PC_PROBLEM_KEYS) for (const initialStep of [0, 1, 2, 5, 999]) expect(leftovers(visible(createElement(PcExplorer, { initialProblem, initialStep })), keep)).toEqual([]);
    expect(visible(createElement(PcExplorer, { initialProblem: "cycle5", initialStep: 999 }))).toContain("R(A,D) 为空");
    const table = visible(createElement(PcCompareTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("4-一致性, 4-consistency");
  });
});

describe("domain splitting in Chinese mode", () => {
  it("leaves no English outside parentheses apart from variable names and values", () => {
    const keep = new Set(["WA", "NT", "SA", "Q", "NSW", "V", "T", "AI", "Logic", "Stats", "Algo", "ML", "Ethics", "Q1", "Q2", "Q3", "Q4", "Q5", "Q6", "Q7", "Q8", "Q9", "Q10", "Q11", "Q12", "red", "green", "blue", "SOLVE"]);
    const intro = visible(createElement(DomainSplitLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("域分裂（domain splitting）");
    for (const initialProblem of SPLIT_PROBLEMS) for (const initialStep of [1, 2, 3, 999]) expect(leftovers(visible(createElement(SplitExplorer, { initialProblem, initialStep })), keep)).toEqual([]);
    expect(visible(createElement(SplitExplorer, { initialProblem: "australia2", initialStep: 2 }))).toContain("有定义域为空");
    const table = visible(createElement(SplitTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("8 皇后上约为三倍");
  }, 60000);
});

describe("tabu search in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set<string>(["n"]);
    const intro = visible(createElement(TabuLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("禁忌搜索（tabu search）");
    for (const initialTenure of [0, 2, 10]) for (const initialStep of [0, 1, 4, 5, 16, 60]) expect(leftovers(visible(createElement(TabuExplorer, { initialSeed: 1, initialTenure, initialStep })), keep)).toEqual([]);
    expect(visible(createElement(TabuExplorer, { initialSeed: 1, initialTenure: 0, initialStep: 5 }))).toContain("记忆不够时搜索在兜圈子");
    const table = visible(createElement(TabuTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("禁忌搜索，禁忌期 10");
  });
});

describe("variable elimination for CSPs in Chinese mode", () => {
  it("leaves no English outside parentheses apart from variable names and values", () => {
    const keep = new Set(["WA", "NT", "SA", "Q", "NSW", "V", "T", "AI", "Logic", "Stats", "Algo", "ML", "Ethics", "Q1", "Q2", "Q3", "Q4", "Q5", "Q6", "red", "green", "blue", "R_WA", "R_NT", "R_SA", "R_Q", "R_NSW", "R_V", "R_T", "R_AI", "R_Logic", "R_Stats", "R_Algo", "R_ML", "R_Ethics", "R_Q1", "R_Q2", "R_Q3", "R_Q4", "R_Q5", "R_Q6", "R_X", "X", "NP"]);
    const intro = visible(createElement(CspElimLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("变量消元（variable elimination）");
    for (const initialProblem of ["australia", "australia2", "schedule", "queens4", "queens6"] as const)
      for (const initialOrder of ["given", "minDegree", "minFill", "maxDegree"] as const) for (const initialStep of [1, 3, 99]) expect(leftovers(visible(createElement(ElimExplorer, { initialProblem, initialOrder, initialStep })), keep)).toEqual([]);
    expect(visible(createElement(ElimExplorer, { initialProblem: "australia2", initialStep: 99 }))).toContain("问题无解");
    const table = visible(createElement(ElimCspTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("5,768 (6,616)");
  }, 60000);
});

describe("symmetry breaking in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["n", "k", "j", "WA", "NT", "SA", "Q", "NSW", "V", "T", "R1", "R2", "R3", "R4", "R5", "R6", "H", "S1", "S2", "S3", "S4", "S5"]);
    const intro = visible(createElement(SymmetryLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("打破对称（symmetry breaking）");
    const cases: Record<string, unknown>[] = [{}, { initialBreak: true }, { initialN: 7, initialBreak: true }, { initialProblem: "australia" }, { initialProblem: "australia", initialBreak: true }, { initialProblem: "wheel", initialBreak: true }, { initialProblem: "cycle6", initialColours: 4, initialBreak: true }];
    for (const props of cases) expect(leftovers(visible(createElement(SymmetryExplorer, props)), keep)).toEqual([]);
    expect(visible(createElement(SymmetryExplorer, { initialProblem: "australia", initialBreak: true }))).toContain("就得到全部 18 个");
    const table = visible(createElement(SymmetryTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("而且还剩 12 个家族");
  });
});

describe("AC-4 in Chinese mode", () => {
  it("the lab, every explorer step and the table leave no English outside variable names and algorithm names", () => {
    // variable names and colour values of the problems (Xi is the chain's i-th variable), the algorithm names AC-3/AC-4, and e and d in O(e·d²)
    const keep = new Set(["WA", "NT", "SA", "Q", "NSW", "V", "T", "AI", "Logic", "Stats", "Algo", "ML", "Ethics", "A", "B", "C", "X", "Xi", "AC", "O", "e", "d", "red", "green", "blue"]);
    const intro = visible(createElement(Ac4Lab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("计数递减");
    for (const k of AC4_EXPLORE) {
      const { csp, start } = ac4Problem(k);
      const n = ac4(csp, start).events.length;
      for (const step of [0, 1, Math.floor(n / 2), n]) expect(leftovers(visible(createElement(Ac4Explorer, { initialProblem: k, initialStep: step })), keep)).toEqual([]);
    }
    const table = visible(createElement(Ac4Table));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("支持表条目");
  });
});

describe("generalised arc consistency in Chinese mode", () => {
  it("the lab, every explorer step, both sudokus and the table leave no English outside variable names", () => {
    // variable names of the problems (the magic square's cells are m1–m9), and GAC
    const keep = new Set(["X", "Y", "Z", "A", "B", "C", "D", "E", "a", "b", "c", "d", "e", "f", "m", "GAC", "AC", "kakuro"]);
    const intro = visible(createElement(GacLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("广义弧一致性（generalised arc consistency，GAC）");
    for (const k of GAC_EXPLORE) {
      const n = gac(gacProblem(k)).revisions.length;
      for (const step of [0, 1, Math.floor(n / 2), n]) expect(leftovers(visible(createElement(GacExplorer, { initialProblem: k, initialStep: step })), keep)).toEqual([]);
    }
    expect(leftovers(visible(createElement(SudokuCompare)), keep)).toEqual([]);
    const table = visible(createElement(GacTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("二分图匹配");
  });
});

describe("simulated annealing as a Markov chain in Chinese mode", () => {
  it("the lab, every size and temperature, every schedule and the table leave no English outside parentheses", () => {
    // TeX command words and symbols in the equation, and the logarithm
    const keep = new Set(["T", "n", "k", "c", "N", "Z", "e", "s", "ln", "pi", "frac", "text", "cost", "solution", "sum", "qquad", "min", "Metropolis", "Hajek"]);
    const intro = visible(createElement(AnnealLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("模拟退火（simulated annealing）");
    for (const initialN of [4, 5, 6, 7]) for (const initialTemp of [0, 6, ANNEAL_TEMPS.length - 1]) expect(leftovers(visible(createElement(BoltzmannExplorer, { initialN, initialTemp })), keep)).toEqual([]);
    for (const initialSchedule of SCHEDULES) expect(leftovers(visible(createElement(ScheduleCurves, { initialSchedule })), keep)).toEqual([]);
    expect(visible(createElement(ScheduleCurves, { initialSchedule: "fixed05" }))).toContain("链已经追上了平稳分布");
    const table = visible(createElement(AnnealTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("到过解");
  });
});

describe("the breakout method in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["Morris", "The", "breakout", "method", "for", "escaping", "from", "local", "minima", "AAAI", "n"]);
    const intro = visible(createElement(BreakoutLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("突围法");
    for (const props of [{ initialProblem: "queens8", initialKind: "tabu" as const }, { initialKind: "restart" as const }, { initialKind: "hill" as const, initialProblem: "queens16" }]) expect(leftovers(visible(createElement(BreakoutExplorer, props)), keep)).toEqual([]);
    expect(leftovers(visible(createElement(BreakoutTable)), keep)).toEqual([]);
  }, 120000);
});

describe("distributed breakout in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["Yokoo", "Hirayama", "Distributed", "breakout", "algorithm", "for", "solving", "distributed", "constraint", "satisfaction", "problems", "The", "algorithms", "Artificial", "Intelligence", "agent"]);
    const intro = visible(createElement(DistributedBreakoutLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("分布式突围法");
    for (const props of [{}, { initialProblem: "colour60", initialSeed: 3 }]) expect(leftovers(visible(createElement(DbExplorer, props)), keep)).toEqual([]);
    expect(leftovers(visible(createElement(DbTable)), keep)).toEqual([]);
  }, 120000);
});

describe("asynchronous backtracking in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["Yokoo", "Durfee", "Ishida", "Kuwabara", "The", "distributed", "constraint", "satisfaction", "problem", "formalization", "and", "algorithms", "IEEE", "Transactions", "on", "Knowledge", "Data", "Engineering", "ok", "nogood"]);
    const intro = visible(createElement(AbtLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("异步回溯");
    for (const props of [{}, { initialProblem: "planted15", initialKind: "view" as const, initialSeed: 2 }, { initialProblem: "planted10" }]) expect(leftovers(visible(createElement(AbtExplorer, props)), keep)).toEqual([]);
    expect(leftovers(visible(createElement(AbtTable)), keep)).toEqual([]);
  }, 120000);
});

describe("weak-commitment search in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["Yokoo", "Asynchronous", "weak", "commitment", "search", "for", "solving", "distributed", "constraint", "satisfaction", "problems", "CP", "ok", "n"]);
    const intro = visible(createElement(AwcLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("弱承诺搜索");
    for (const props of [{}, { initialProblem: "planted10", initialSeed: 1 }, { initialProblem: "random10" }]) expect(leftovers(visible(createElement(AwcExplorer, props)), keep)).toEqual([]);
    expect(leftovers(visible(createElement(AwcTable)), keep)).toEqual([]);
  }, 120000);
});

describe("limited discrepancy search in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["Harvey", "Ginsberg", "Limited", "discrepancy", "search", "IJCAI", "n"]);
    const intro = visible(createElement(LdsLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("有限偏离搜索");
    for (const props of [{}, { initialProblem: "colour30", initialMethod: "dfs" as const }, { initialProblem: "queens20", initialMethod: "ldsRank" as const, initialSeed: 3 }]) expect(leftovers(visible(createElement(LdsExplorer, props)), keep)).toEqual([]);
    expect(leftovers(visible(createElement(LdsTable)), keep)).toEqual([]);
  }, 120000);
});

describe("randomised restarts in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["Gomes", "Selman", "Kautz", "Boosting", "combinatorial", "search", "through", "randomization", "AAAI", "E", "q", "P", "c"]);
    const intro = visible(createElement(RestartLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("随机重启");
    for (const props of [{}, { initialProblem: "colour60", initialStrategy: "none" }, { initialProblem: "colour100", initialStrategy: "fixed100", initialSeed: 4 }]) expect(leftovers(visible(createElement(RestartExplorer, props)), keep)).toEqual([]);
    expect(leftovers(visible(createElement(RestartTable)), keep)).toEqual([]);
  }, 120000);
});

describe("nogood recording in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["Dechter", "Enhancement", "schemes", "for", "constraint", "processing", "backjumping", "learning", "and", "cutset", "decomposition", "Artificial", "Intelligence", "nogood", "dom", "deg", "i", "x"]);
    const intro = visible(createElement(NogoodLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("学习 nogood");
    for (const props of [{}, { initialProblem: "random", initialConfig: "all", initialSeed: 2 }, { initialProblem: "core", initialConfig: "fc" }, { initialProblem: "core", initialConfig: "empty", initialSeed: 1 }]) expect(leftovers(visible(createElement(NogoodExplorer, props)), keep)).toEqual([]);
    expect(leftovers(visible(createElement(NogoodTable)), keep)).toEqual([]);
  }, 120000);
});

describe("maintaining arc consistency in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["Sabin", "Freuder", "Contradicting", "conventional", "wisdom", "in", "constraint", "satisfaction", "PPCP", "MAC", "AC", "dom", "deg", "wdeg", "x", "y", "z"]);
    const intro = visible(createElement(MacLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("维持弧一致性");
    for (const props of [{}, { initialLook: "fc" as const, initialHeuristic: "domdeg" as const, initialProblem: "random", initialSeed: 2 }, { initialLook: "mac" as const, initialProblem: "core" }, { initialLook: "none" as const, initialProblem: "queens30" }]) expect(leftovers(visible(createElement(MacExplorer, props)), keep)).toEqual([]);
    expect(leftovers(visible(createElement(MacTable)), keep)).toEqual([]);
  }, 120000);
});

describe("constraint weighting in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["Boussemart", "Hemery", "Lecoutre", "Sais", "Boosting", "systematic", "search", "by", "weighting", "constraints", "ECAI", "dom", "deg", "wdeg", "x", "y", "z", "ddeg"]);
    const intro = visible(createElement(WdegLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("给约束加权");
    for (const props of [{}, { initialHeuristic: "dom" as const, initialProblem: "random", initialSeed: 2 }, { initialHeuristic: "lex" as const, initialProblem: "core", initialSeed: 1 }]) expect(leftovers(visible(createElement(WdegExplorer, props)), keep)).toEqual([]);
    expect(leftovers(visible(createElement(WdegTable)), keep)).toEqual([]);
  }, 120000);
});

describe("iterative broadening in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["Ginsberg", "Harvey", "Iterative", "broadening", "Artificial", "Intelligence", "b", "bᵈ", "d"]);
    const intro = visible(createElement(IbLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("迭代加宽");
    expect(leftovers(visible(createElement(BreadthTree)), keep)).toEqual([]);
    for (const props of [{}, { initialProblem: "colour100", initialSeed: 3 }, { initialProblem: "colour60", initialSeed: 0 }]) expect(leftovers(visible(createElement(IbExplorer, props)), keep)).toEqual([]);
    expect(leftovers(visible(createElement(IbTable)), keep)).toEqual([]);
  }, 120000);
});
