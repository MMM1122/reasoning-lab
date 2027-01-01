import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { leftovers, visible } from "./zhRender";
import { DominanceLab, ElimView, FictitiousView, RegretView } from "@/labs/multi-agent/DominanceLab";
import { buildTree, EXPECTIMAX_TREES, expectimaxReport, GAMES_3X3, iteratedElimination, pdPayoffMatrix, replicator } from "@/lib/algorithms/games";
import { PayoffMatrixView, ReplicatorLab, ReplicatorView, startMix } from "@/labs/multi-agent/ReplicatorLab";
import { Expectimax, ExpectimaxView } from "@/labs/multi-agent/Expectimax";
import { AuctionExplorer, Auctions, BestBidTable, ProfitChart } from "@/labs/multi-agent/Auctions";
import { MctsChart, MctsExplorer, MctsLab } from "@/labs/multi-agent/MctsLab";
import { DepthLimitedLab, DlExplorer, DlTable } from "@/labs/multi-agent/DepthLimitedLab";
import { MoveOrderLab, OrderExplorer, OrderTable } from "@/labs/multi-agent/MoveOrderLab";

// render in Chinese: the server snapshot of a zustand store is its initial state, so the language is mocked instead
import { VoteExplorer, VoteTable, VotingLab } from "@/labs/multi-agent/VotingLab";
import { MatchExplorer, MatchingLab, MatchTable } from "@/labs/multi-agent/MatchingLab";
import { StackelbergExplorer, StackelbergLab, StackelbergTable } from "@/labs/multi-agent/StackelbergLab";
import { STACKELBERG_GAMES } from "@/lib/algorithms/stackelberg";
import { CeExplorer, CeTable, CorrelatedLab } from "@/labs/multi-agent/CorrelatedLab";
import { CE_GAMES } from "@/lib/algorithms/correlated";
import { ShapleyExplorer, ShapleyLab, ShapleyTable } from "@/labs/multi-agent/ShapleyLab";
import { VcgExplorer, VcgLab, VcgTable } from "@/labs/multi-agent/VcgLab";
import { PursuitExplorer, StochasticGameLab, StochasticGameTable } from "@/labs/multi-agent/StochasticGameLab";
import { MinimaxQExplorer, MinimaxQLab, MinimaxQTable } from "@/labs/multi-agent/MinimaxQLab";
import { CfrExplorer, CfrLab, CfrTable } from "@/labs/multi-agent/CfrLab";
import { QuiescenceExplorer, QuiescenceLab, QuiescenceTable } from "@/labs/multi-agent/QuiescenceLab";
import { COOP_KEYS } from "@/lib/algorithms/shapley";
vi.mock("@/store/settings", () => ({ useSettings: (sel: (s: { lang: string }) => unknown) => sel({ lang: "zh" }) }));

describe("dominance and fictitious play in Chinese mode", () => {
  it("the introduction, predictions, elimination steps and chart leave no English outside the action names in parentheses", () => {
    const intro = visible(createElement(DominanceLab));
    expect(leftovers(intro, new Set())).toEqual([]);
    expect(intro).toContain("虚拟博弈（fictitious play）");
    const e = iteratedElimination(GAMES_3X3.solvable);
    const steps = visible(createElement(ElimView, { g: GAMES_3X3.solvable, steps: e.steps, shown: e.steps.length }));
    expect(leftovers(steps, new Set())).toEqual([]);
    expect(steps).toContain("列玩家：右（Right）在剩下的每一行下都胜过中（Centre）");
    const none = visible(createElement(ElimView, { g: GAMES_3X3.rps, steps: [], shown: 0 }));
    expect(leftovers(none, new Set())).toEqual([]);
    expect(none).toContain("没有动作是严格劣势的");
    const fp = visible(createElement(FictitiousView, { id: "cyclic" }));
    expect(leftovers(fp, new Set())).toEqual([]);
    expect(fp).toContain("5,000 轮后 0.191");
    expect(intro).toContain("遗憾匹配（regret matching）");
    const rm = visible(createElement(RegretView, { id: "pennies" }));
    expect(leftovers(rm, new Set())).toEqual([]);
    expect(rm).toContain("行 正面（Heads）、反面（Tails）");
  });
  it("replicator dynamics: introduction, chart text and payoff matrix leave no English outside parentheses", () => {
    const intro = visible(createElement(ReplicatorLab));
    expect(leftovers(intro, new Set())).toEqual([]);
    expect(intro).toContain("复制者动态（replicator dynamics）");
    const M = pdPayoffMatrix();
    const v = visible(createElement(ReplicatorView, { traj: replicator(M, startMix("equal", 0), 60) }));
    expect(leftovers(v, new Set())).toEqual([]);
    expect(v).toContain("以牙还牙 0.977");
    const m = visible(createElement(PayoffMatrixView, { M }));
    expect(leftovers(m, new Set())).toEqual([]);
    expect(m).toContain("2.175");
  });
});

describe("expectimax in Chinese mode", () => {
  it("leaves no English outside parentheses except the algorithm names", () => {
    const NAMES = new Set(["minimax", "Minimax", "expectimax", "Expectimax", "MAX", "alpha", "beta"]);
    const intro = visible(createElement(Expectimax));
    expect(leftovers(intro, NAMES)).toEqual([]);
    expect(intro).toContain("机会节点（chance node）");
    for (const id of Object.keys(EXPECTIMAX_TREES) as (keyof typeof EXPECTIMAX_TREES)[]) {
      const tree = buildTree([...EXPECTIMAX_TREES[id].leaves], EXPECTIMAX_TREES[id].branching);
      const view = visible(createElement(ExpectimaxView, { tree, rep: expectimaxReport(tree) }));
      expect(leftovers(view, NAMES)).toEqual([]);
    }
    const g = buildTree([...EXPECTIMAX_TREES.gamble.leaves], 3);
    expect(visible(createElement(ExpectimaxView, { tree: g, rep: expectimaxReport(g) }))).toContain("Minimax 走左边，expectimax 走中间");
  });
});

describe("auctions in Chinese mode", () => {
  it("leave no English outside parentheses", () => {
    const intro = visible(createElement(Auctions));
    expect(leftovers(intro, new Set())).toEqual([]);
    expect(intro).toContain("维克里，Vickrey");
    const explorer = visible(createElement(AuctionExplorer));
    expect(leftovers(explorer, new Set())).toEqual([]);
    expect(explorer).toContain("第二价格拍卖，出价 70：你获胜的概率为 0.34，期望利润为 6.00");
    const table = visible(createElement(BestBidTable, { share: 1 }));
    expect(leftovers(table, new Set())).toEqual([]);
    expect(table).toContain("6.00 对 6.00");
    const chart = visible(createElement(ProfitChart, { rivals: 3, share: 1, bid: 70 }));
    expect(leftovers(chart, new Set())).toEqual([]);
  });
});

describe("Monte Carlo tree search in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["UCB", "UCT", "MCTS"]);
    const intro = visible(createElement(MctsLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("蒙特卡洛树搜索（Monte Carlo tree search）");
    for (const initial of ["hiddenWin", "onlyDraw", "centreDraw"] as const) expect(leftovers(visible(createElement(MctsExplorer, { initial })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(MctsChart)), keep)).toEqual([]);
  });
});

describe("depth-limited minimax in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["eval", "X", "O", "d"]);
    const intro = visible(createElement(DepthLimitedLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("深度受限极小极大（depth-limited minimax）");
    expect(intro).toContain("（不含 O 的线数）");
    for (const initial of ["corner", "fork", "block", "empty"] as const) expect(leftovers(visible(createElement(DlExplorer, { initial })), keep)).toEqual([]);
    const table = visible(createElement(DlTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("4,483 (99.2%)");
  });
});

describe("move ordering in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["X", "O", "b", "d", "alpha", "beta"]);
    const intro = visible(createElement(MoveOrderLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("着法排序（move ordering）");
    for (const initial of ["empty", "corner", "centre", "midgame"] as const) for (const initialOrder of ["natural", "heuristic", "best", "worst"] as const) expect(leftovers(visible(createElement(OrderExplorer, { initial, initialOrder })), keep)).toEqual([]);
    const table = visible(createElement(OrderTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("2,312 (0.4%)");
  });
});

describe("voting in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set<string>();
    const intro = visible(createElement(VotingLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("社会选择函数，social choice function");
    for (const initial of ["disagree", "cycle", "loser"] as const) expect(leftovers(visible(createElement(VoteExplorer, { initial })), keep)).toEqual([]);
    const table = visible(createElement(VoteTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("存在孔多塞赢家，其余 10% 出现多数循环");
  });
});

describe("correlated equilibria in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set<string>();
    const intro = visible(createElement(CorrelatedLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("相关均衡（correlated equilibrium）");
    for (const c of CE_GAMES) {
      const ex = visible(createElement(CeExplorer, { initialGame: c.id, initialWeights: c.game.rowActions.map(() => c.game.colActions.map(() => 1)) }));
      expect(leftovers(ex, keep)).toEqual([]);
    }
    const chicken = visible(createElement(CeExplorer, {}));
    expect(chicken).toContain("服从得 4.00，改为硬闯（Dare）得 3.50 ✓");
    const table = visible(createElement(CeTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("合计 10.5");
  });
});

describe("stable matching in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["Gale", "Shapley"]);
    const intro = visible(createElement(MatchingLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("阻塞对（blocking pair）");
    for (const initial of ["cycle", "lie", "random"] as const)
      for (const initialSide of ["first", "second"] as const)
        for (const initialStep of [0, 1, 3, 99]) expect(leftovers(visible(createElement(MatchExplorer, { initial, initialSide, initialStep })), keep)).toEqual([]);
    const table = visible(createElement(MatchTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("名次 2 → 1");
  });
});

describe("Stackelberg commitment in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["T"]);
    const intro = visible(createElement(StackelbergLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("斯塔克尔伯格（Stackelberg）");
    for (const g of STACKELBERG_GAMES) for (const initialP of [0, 0.5, 1]) expect(leftovers(visible(createElement(StackelbergExplorer, { initial: g.id, initialP })), keep)).toEqual([]);
    const table = visible(createElement(StackelbergTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("−0.60 对纳什均衡的 −0.67");
  });
});

describe("cooperative games in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set<string>();
    const intro = visible(createElement(ShapleyLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("沙普利值（Shapley value）");
    for (const initialGame of COOP_KEYS) for (const initialStep of [0, 1, 3, 999]) expect(leftovers(visible(createElement(ShapleyExplorer, { initialGame, initialStep })), keep)).toEqual([]);
    expect(visible(createElement(ShapleyExplorer, { initialGame: "majority", initialStep: 999 }))).toContain("事实上核是空的");
    const table = visible(createElement(ShapleyTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("邦达列娃–沙普利（Bondareva–Shapley）");
  });
});

describe("the VCG mechanism in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["VCG", "Clarke", "A", "B", "AB", "max"]);
    const intro = visible(createElement(VcgLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("VCG 机制（Vickrey–Clarke–Groves mechanism）");
    for (const initialPreset of ["complements", "zeroRevenue", "substitutes"]) for (const initialSearch of [false, true]) expect(leftovers(visible(createElement(VcgExplorer, { initialPreset, initialSearch })), keep)).toEqual([]);
    const table = visible(createElement(VcgTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("90 次中有 89 次");
  }, 120000);
});

describe("zero-sum stochastic games in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["V", "R", "C", "p", "q", "k", "LP", "Shapley", "MDP", "max", "min", "s", "a", "b", "A", "B", "Q", "P", "e", "in", "Delta", "sum", "Big", "gamma", "mid"]);
    const intro = visible(createElement(StochasticGameLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("零和随机博弈（zero-sum stochastic games）");
    for (const initialLayout of ["open3", "open4", "pillar"]) expect(leftovers(visible(createElement(PursuitExplorer, { initialLayout })), keep)).toEqual([]);
    const table = visible(createElement(StochasticGameTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("谨慎的代价");
  }, 120000);
});

describe("minimax-Q in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["minimax", "Q", "Shapley", "max", "min", "s", "a", "b", "r", "p", "n", "V", "val", "A", "in", "Delta", "sum", "Big", "alpha", "gamma", "leftarrow"]);
    const intro = visible(createElement(MinimaxQLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("minimax-Q：从对局中学习博弈的值");
    for (const initialLayout of ["open3", "open4"]) expect(leftovers(visible(createElement(MinimaxQExplorer, { initialLayout, initialEpisodes: 1000, initialTrained: true })), keep)).toEqual([]);
    const table = visible(createElement(MinimaxQTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("早期顺序可能颠倒");
  }, 120000);
});

describe("counterfactual regret minimization in Chinese mode", () => {
  it("leaves no English outside the kept terms", () => {
    const keep = new Set(["CFR", "Zinkevich", "Johanson", "Bowling", "Piccione", "Regret", "minimization", "in", "games", "with", "incomplete", "information", "NeurIPS", "Kuhn", "A", "simplified", "two", "person", "poker", "Contributions", "to", "the", "Theory", "of", "Games", "Tammelin", "Solving", "large", "imperfect", "using", "J", "Q", "K", "P", "e"]);
    const intro = visible(createElement(CfrLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("反事实遗憾最小化（counterfactual regret minimization，CFR）");
    for (const initialAlgo of ["cfr", "rmplus", "cfrplus"] as const) expect(leftovers(visible(createElement(CfrExplorer, { initialAlgo })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(CfrExplorer, { initialIndex: 0 })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(CfrTable)), keep)).toEqual([]);
  }, 60000);
});

describe("quiescence search in Chinese mode", () => {
  it("leaves no English outside the kept terms", () => {
    const keep = new Set(["Shannon", "Programming", "a", "computer", "for", "playing", "chess", "Philosophical", "Magazine", "X", "O"]);
    const intro = visible(createElement(QuiescenceLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("静态搜索（quiescence search）");
    for (const initial of ["corner", "fork", "block", "empty"] as const) expect(leftovers(visible(createElement(QuiescenceExplorer, { initial, initialDepth: 3 })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(QuiescenceTable)), keep)).toEqual([]);
  }, 60000);
});
