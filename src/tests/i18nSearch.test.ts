import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { leftovers, visible } from "./zhRender";
import { EightPuzzle, PuzzleRun, PuzzleTable } from "@/labs/search/EightPuzzle";
import { LrtaChart, LrtaExplorer, LrtaLab } from "@/labs/search/LrtaLab";
import { AndOrExplorer, AndOrLab, AndOrTable } from "@/labs/search/AndOrLab";
import { MemoryTable, RbfsExplorer, RbfsLab } from "@/labs/search/RbfsLab";
import { SmaExplorer, SmaStarLab, SmaTable } from "@/labs/search/SmaStarLab";
import { BnbExplorer, BnbLab, BnbTable } from "@/labs/search/BnbLab";
import { WeightedAstar, WeightedView } from "@/labs/search/WeightedAstar";
import { BeamSearch, BeamTable, BeamView } from "@/labs/search/BeamSearch";
import { JpsExplorer, JpsLab, JpsTable } from "@/labs/search/JpsLab";
import { AraExplorer, AraLab, AraTable } from "@/labs/search/AraLab";
import { LpaExplorer, LpaLab, LpaTable } from "@/labs/search/LpaLab";
import { DstarExplorer, DstarLab, DstarTable } from "@/labs/search/DstarLab";
import { BiAstarLab, BiExplorer, BiTable } from "@/labs/search/BiAstarLab";
import { AltExplorer, AltLab, AltTable } from "@/labs/search/AltLab";
import { FringeExplorer, FringeLab, FringeTable } from "@/labs/search/FringeLab";
import { AnyAngleExplorer, AnyAngleLab, AnyAngleTable } from "@/labs/search/AnyAngleLab";
import { HpaExplorer, HpaLab, HpaTable } from "@/labs/search/HpaLab";
import { MapfExplorer, MapfLab, MapfTable } from "@/labs/search/MapfLab";
import { CbsChoiceTable, CbsExplorer, CbsLab } from "@/labs/search/CbsLab";
import { EcbsExplorer, EcbsLab, EcbsTable } from "@/labs/search/EcbsLab";
import { WhcaExplorer, WhcaLab, WhcaTable } from "@/labs/search/WhcaLab";
import { WhcaPriorityLab, WhcaPriorityTable } from "@/labs/search/WhcaPriorityLab";
import { LifelongExplorer, LifelongLab, LifelongTable } from "@/labs/search/LifelongLab";
import { TokenExplorer, TokenLab, TokenTable } from "@/labs/search/TokenLab";
import { ParkingExplorer, ParkingLab, ParkingTable } from "@/labs/search/ParkingLab";
import { beamSearch } from "@/lib/algorithms/beam";
import { ConflictExplorer, ConflictTable, LinearConflictLab, LC_BOARDS } from "@/labs/search/LinearConflictLab";
import { presetGrid } from "@/lib/algorithms/weightedAstar";
import { GRID_PRESETS } from "@/data/presets/search";
import { weightedSweep } from "@/lib/algorithms/weightedAstar";
import { EesExplorer, EesLab, EesTable } from "@/labs/search/EesLab";
import { PtsExplorer, PtsLab, PtsTable } from "@/labs/search/PtsLab";

// render in Chinese: the server snapshot of a zustand store is its initial state, so the language is mocked instead
vi.mock("@/store/settings", () => ({ useSettings: (sel: (s: { lang: string }) => unknown) => sel({ lang: "zh" }) }));

describe("weighted A* in Chinese mode", () => {
  it("the introduction, prediction, table and caption leave no English outside parentheses", () => {
    expect(leftovers(visible(createElement(WeightedAstar)), new Set())).toEqual([]);
    for (const p of GRID_PRESETS) expect(leftovers(visible(createElement(WeightedView, { rows: weightedSweep(p.id) })), new Set())).toEqual([]);
    const mud = visible(createElement(WeightedView, { rows: weightedSweep("mud") }));
    expect(mud).toContain("扩展节点最少的是 w = 5，17 个");
    expect(mud).toContain("w 更大并不总是意味着节点更少");
  });
  it("beam search: introduction, runs and table leave no English outside parentheses", () => {
    const intro = visible(createElement(BeamSearch));
    expect(leftovers(intro, new Set())).toEqual([]);
    expect(intro).toContain("束搜索（beam search）");
    for (const [id, k] of [["mud", 16], ["maze", 1], ["pocket", 2]] as const) {
      const v = visible(createElement(BeamView, { grid: presetGrid(id), res: beamSearch(presetGrid(id), k), k }));
      expect(leftovers(v, new Set())).toEqual([]);
    }
    expect(visible(createElement(BeamView, { grid: presetGrid("maze"), res: beamSearch(presetGrid("maze"), 1), k: 1 }))).toContain("没有找到路径");
    const table = visible(createElement(BeamTable));
    expect(leftovers(table, new Set())).toEqual([]);
    expect(table).toContain("失败（27）");
  });
});

describe("8-puzzle heuristics in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const intro = visible(createElement(EightPuzzle));
    expect(leftovers(intro, new Set())).toEqual([]);
    expect(intro).toContain("有效分支因子（effective branching factor）");
    expect(leftovers(visible(createElement(PuzzleTable)), new Set())).toEqual([]);
    expect(leftovers(visible(createElement(PuzzleRun)), new Set())).toEqual([]);
  });
});

describe("LRTA* in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["LRTA"]);
    const intro = visible(createElement(LrtaLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("学习实时 A*（LRTA*）");
    for (const initial of ["open", "cup", "spiral"] as const) expect(leftovers(visible(createElement(LrtaExplorer, { initial })), keep)).toEqual([]);
    expect(visible(createElement(LrtaExplorer, { initial: "cup" }))).toContain("从第 4 次试验起，每次都走最短路径");
    expect(leftovers(visible(createElement(LrtaChart)), keep)).toEqual([]);
  });
});

describe("memory-bounded search in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["IDA", "RBFS"]);
    const intro = visible(createElement(RbfsLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("递归最佳优先搜索（recursive best-first search, RBFS）");
    for (const initialBoard of [0, 1, 2]) for (const initialStep of [0, 1, 2, 3, 4, 999]) expect(leftovers(visible(createElement(RbfsExplorer, { initialBoard, initialStep })), keep)).toEqual([]);
    const table = visible(createElement(MemoryTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("1,272.5");
  });
});

describe("SMA* in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["IDA", "RBFS", "SMA", "A"]);
    const intro = visible(createElement(SmaStarLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("SMA*（simplified memory-bounded A*，简化的内存受限 A*）");
    for (const [initialBoard, initialLimit] of [[0, 9], [0, 8], [1, 13], [2, 17], [1, 10]]) for (const initialStep of [0, 1, 7, 9, 13, 999]) expect(leftovers(visible(createElement(SmaExplorer, { initialBoard, initialLimit, initialStep })), keep)).toEqual([]);
    expect(visible(createElement(SmaExplorer, { initialLimit: 8 }))).toContain("生成 391 个节点、删除 384 次后报告失败");
    const table = visible(createElement(SmaTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("生成 81,991.8 后失败");
  });
});

describe("AND-OR search in Chinese mode", () => {
  it("leaves no English outside parentheses apart from the typed problem's own names", () => {
    // state and action names are identifiers in the editable problem text
    const names = "start goal S G c1 c2 c3 c4 c5 leap step shut open broken through kick push walk bank far river cross swim detour hill climb pass descend home shop pit shortcut road corner".split(" ");
    const keep = new Set(["MDP", ...names]);
    const intro = visible(createElement(AndOrLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("与或搜索（AND-OR search）");
    for (const initialPreset of ["corridor", "door", "bridge", "trap"]) for (const initialStep of [3, undefined]) expect(leftovers(visible(createElement(AndOrExplorer, { initialPreset, initialStep })), keep)).toEqual([]);
    expect(visible(createElement(AndOrExplorer, { initialPreset: "door" }))).toContain("不存在无环计划");
    const table = visible(createElement(AndOrTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("卡住的门根本没有无环计划");
  });
});

describe("linear conflict in Chinese mode", () => {
  it("leaves no English outside parentheses apart from formal names", () => {
    const keep = new Set(["A", "h", "f"]);
    const intro = visible(createElement(LinearConflictLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("线性冲突（linear conflict）");
    for (const { board } of LC_BOARDS) expect(leftovers(visible(createElement(ConflictExplorer, { initialBoard: board })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(ConflictExplorer, { initialBoard: "123456708" })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(ConflictTable)), keep)).toEqual([]);
  }, 60000);
});

describe("depth-first branch and bound in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["DFBnB", "IDA", "A"]);
    const intro = visible(createElement(BnbLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("深度优先分支定界（depth-first branch and bound）");
    for (const initialSeed of [1, 3, 5]) for (const initialStep of [0, 1, 2, 5, 12, 999]) expect(leftovers(visible(createElement(BnbExplorer, { initialSeed, initialStep })), keep)).toEqual([]);
    const table = visible(createElement(BnbTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("它平均找到 17.5 个解");
  });
});

describe("jump point search in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    // algorithm names, symbols and TeX command words in the equation
    const keep = new Set(["A*", "JPS", "h", "n", "g", "x", "y", "f", "max", "min", "Delta", "sqrt", "text", "jump", "point", "parent"]);
    const intro = visible(createElement(JpsLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("跳点搜索（jump point search，Harabor 与 Grastien，2011）");
    for (const [initialDensity, initialMap] of [[2, 0], [0, 0], [3, 5]]) expect(leftovers(visible(createElement(JpsExplorer, { initialDensity, initialMap })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(JpsTable)), keep)).toEqual([]);
  }, 60000);
});

describe("ARA* in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    // algorithm names, set names and TeX command words in the equations
    const keep = new Set(["ARA*", "ARA", "A*", "OPEN", "INCONS", "g", "h", "s", "f", "varepsilon", "min", "Big", "big", "frac", "text", "goal", "in", "cup"]);
    const intro = visible(createElement(AraLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("随时修复 A*（Anytime Repairing A*，ARA*；Likhachev、Gordon 与 Thrun，2003）");
    for (const [initialDensity, initialMap] of [[2, 4], [0, 0], [3, 0], [3, 1]]) expect(leftovers(visible(createElement(AraExplorer, { initialDensity, initialMap })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(AraTable)), keep)).toEqual([]);
  }, 60000);
});

describe("LPA* in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    // algorithm names, symbols and TeX command words in the equations
    const keep = new Set(["LPA*", "LPA", "A*", "D*", "D", "Lite", "rhs", "g", "h", "s", "c", "X", "nb", "key", "start", "min", "mathrm", "in", "big", "quad"]);
    const intro = visible(createElement(LpaLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("终身规划 A*（Lifelong Planning A*，LPA*；Koenig、Likhachev 与 Furcy，2004）");
    for (const [initialScenario, initialMap] of [[0, 4], [3, 0], [7, 1], [0, 0]]) expect(leftovers(visible(createElement(LpaExplorer, { initialScenario, initialMap })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(LpaTable)), keep)).toEqual([]);
  }, 60000);
});

describe("D* Lite in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    // algorithm names, symbols and TeX command words in the equations
    const keep = new Set(["D*", "D", "Lite", "LPA*", "LPA", "A*", "rhs", "g", "h", "s", "c", "a", "b", "k", "m", "k_m", "s_last", "key", "robot", "last", "min", "mathrm", "leftarrow", "big"]);
    const intro = visible(createElement(DstarLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("D* Lite（Koenig 与 Likhachev，2002）");
    for (const [initialRadius, initialMap] of [[0, 4], [1, 1], [0, 0]]) expect(leftovers(visible(createElement(DstarExplorer, { initialRadius, initialMap })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(DstarTable)), keep)).toEqual([]);
  }, 120000);
});

describe("bidirectional A* in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    // algorithm names, symbols and TeX command words in the equation
    const keep = new Set(["A*", "MM", "LB", "Pohl", "Kaindl", "Kainz", "f", "g", "h", "F", "B", "min", "max", "mathrm", "varepsilon", "mu", "le", "big", "f_min", "g_min", "g_min,F", "g_min,B"]);
    const intro = visible(createElement(BiAstarLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("双向 A*（bidirectional A*）");
    for (const [initialDensity, initialMap] of [[2, 4], [0, 0], [2, 6]]) expect(leftovers(visible(createElement(BiExplorer, { initialDensity, initialMap })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(BiTable)), keep)).toEqual([]);
  }, 60000);
});

describe("landmark heuristics in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    // algorithm names, symbols and TeX command words in the equations
    const keep = new Set(["A*", "ALT", "Goldberg", "Harrelson", "d", "s", "g", "L", "a", "b", "h", "start", "ge", "max", "mathrm", "octile", "big", "h(start)", "d(L,", "s)", "g)", "d(a,", "b)", "d(b,", "a)", "d(s,"]);
    const intro = visible(createElement(AltLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("差分启发式（differential heuristic）");
    for (const props of [{}, { initialDensity: 0, initialMap: 0, initialQuery: 0 }, { initialPlacement: "random" as const, initialCount: 8 }]) expect(leftovers(visible(createElement(AltExplorer, props)), keep)).toEqual([]);
    expect(leftovers(visible(createElement(AltTable)), keep)).toEqual([]);
    expect(leftovers(visible(createElement(AltTable, { initialDensity: 0 })), keep)).toEqual([]);
  }, 60000);
});

describe("fringe search in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    // algorithm names, symbols and pseudocode identifiers
    const keep = new Set(["A*", "IDA*", "IDA", "start", "min", "Bj", "rnsson", "Björnsson", "Enzenberger", "Holte", "Schaeffer", "limit", "h(start)", "fringe", "[start]", "fmin", "min(fmin,", "f)", "f", "g(n)", "h(n)", "n", "goal", "g", "h", "later", "now", "∞"]);
    const intro = visible(createElement(FringeLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("边缘搜索（fringe search）");
    for (const [initialDensity, initialMap] of [[2, 4], [2, 6], [0, 0]]) expect(leftovers(visible(createElement(FringeExplorer, { initialDensity, initialMap })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(FringeTable)), keep)).toEqual([]);
  }, 120000);
});

describe("any-angle paths in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["A*", "Theta*", "Theta", "Nash", "Daniel", "Koenig", "Felner"]);
    const intro = visible(createElement(AnyAngleLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("可见性图（visibility graph）");
    for (const [initialDensity, initialMap] of [[2, 4], [2, 6], [0, 0]]) expect(leftovers(visible(createElement(AnyAngleExplorer, { initialDensity, initialMap })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(AnyAngleTable)), keep)).toEqual([]);
  }, 120000);
});

describe("hierarchical pathfinding in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["A*", "HPA*", "HPA", "Botea", "Müller", "M", "ller", "Schaeffer"]);
    const intro = visible(createElement(HpaLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("抽象图（abstract graph）");
    for (const props of [{}, { initialDensity: 0, initialMap: 0, initialQuery: 0 }, { initialDensity: 3, initialMap: 2, initialQuery: 9 }]) expect(leftovers(visible(createElement(HpaExplorer, props)), keep)).toEqual([]);
    expect(leftovers(visible(createElement(HpaTable)), keep)).toEqual([]);
  }, 120000);
});

describe("multi-agent pathfinding in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["A*", "CBS", "Silver", "Sharon", "Stern", "Felner", "Sturtevant"]);
    const intro = visible(createElement(MapfLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("基于冲突的搜索（conflict-based search, CBS）");
    for (const props of [{}, { initialMethod: "independent" as const }, { initialMethod: "cbs" as const }, { initialDensity: 3, initialAgents: 8, initialInstance: 1, initialMethod: "cbs" as const }]) expect(leftovers(visible(createElement(MapfExplorer, props)), keep)).toEqual([]);
    expect(leftovers(visible(createElement(MapfTable)), keep)).toEqual([]);
  }, 120000);
});

describe("the constraint tree in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["A*", "CBS", "Sharon", "Stern", "Felner", "Sturtevant", "Boyarski"]);
    const intro = visible(createElement(CbsLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("约束树（constraint tree）");
    for (const props of [{}, { initialChoice: "cardinal" as const }, { initialDensity: 3, initialAgents: 8, initialInstance: 0, initialChoice: "cardinal" as const }]) expect(leftovers(visible(createElement(CbsExplorer, props)), keep)).toEqual([]);
    expect(leftovers(visible(createElement(CbsChoiceTable)), keep)).toEqual([]);
  }, 120000);
});

describe("bounded-suboptimal conflict-based search in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["A*", "CBS", "ECBS", "Barer", "Sharon", "Stern", "Felner", "LB", "w", "f"]);
    const intro = visible(createElement(EcbsLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("焦点表（focal list）");
    for (const props of [{}, { initialW: 1 }, { initialW: 2, initialDensity: 0, initialAgents: 2, initialInstance: 0 }]) expect(leftovers(visible(createElement(EcbsExplorer, props)), keep)).toEqual([]);
    expect(leftovers(visible(createElement(EcbsTable)), keep)).toEqual([]);
  }, 120000);
});

describe("windowed cooperative pathfinding in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["A*", "CBS", "Silver", "W", "R", "max"]);
    const intro = visible(createElement(WhcaLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("被困住，boxed in");
    for (const props of [{}, { initialWindow: 16 }, { initialWindow: 2, initialDensity: 3, initialAgents: 8, initialInstance: 0 }]) expect(leftovers(visible(createElement(WhcaExplorer, props)), keep)).toEqual([]);
    expect(leftovers(visible(createElement(WhcaTable)), keep)).toEqual([]);
  }, 120000);
});

describe("rotating priorities in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["A*", "CBS", "Silver", "W", "r", "k", "mod"]);
    const intro = visible(createElement(WhcaPriorityLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("轮换优先级");
    for (const props of [{ initialRotate: true }, { initialYield: true }, { initialRotate: true, initialYield: true, initialWindow: 2 }]) expect(leftovers(visible(createElement(WhcaExplorer, props)), keep)).toEqual([]);
    expect(leftovers(visible(createElement(WhcaPriorityTable)), keep)).toEqual([]);
  }, 120000);
});

describe("lifelong pathfinding in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["Li", "AAAI", "W", "R", "k", "max"]);
    const intro = visible(createElement(LifelongLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("终身");
    for (const props of [{ initialRotate: true, initialAgents: 4 }, { initialDensity: 0, initialWindow: 2 }]) expect(leftovers(visible(createElement(LifelongExplorer, props)), keep)).toEqual([]);
    expect(leftovers(visible(createElement(LifelongTable, { initialRotate: true })), keep)).toEqual([]);
  }, 120000);
});

describe("token passing in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["Ma", "Li", "Kumar", "Koenig", "AAMAS", "A*", "W"]);
    const intro = visible(createElement(TokenLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("令牌");
    expect(leftovers(visible(createElement(TokenExplorer, { initialDensity: 0, initialAgents: 4 })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(TokenTable, { initialDensity: 3 })), keep)).toEqual([]);
  }, 120000);
});

describe("parking cells in Chinese mode", () => {
  it("leaves no English outside parentheses", () => {
    const keep = new Set(["Ma"]);
    const intro = visible(createElement(ParkingLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("停靠格");
    expect(leftovers(visible(createElement(ParkingExplorer, { initialPark: false, initialDensity: 1, initialAgents: 4 })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(ParkingTable, { initialDensity: 0 })), keep)).toEqual([]);
  }, 120000);
});

describe("explicit estimation search in Chinese mode", () => {
  it("leaves no English outside the kept terms", () => {
    const keep = new Set(["Thayer", "Ruml", "Bounded", "suboptimal", "search", "a", "direct", "approach", "using", "inadmissible", "estimates", "IJCAI", "Pearl", "Kim", "life", "best", "min", "EES", "S", "G"]);
    const intro = visible(createElement(EesLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("显式估计搜索");
    for (const el of [createElement(EesExplorer), createElement(EesExplorer, { initialAlgo: "aeps", initialDomain: "random", initialW: 3 }), createElement(EesExplorer, { initialAlgo: "wastar" }), createElement(EesTable)]) expect(leftovers(visible(el), keep)).toEqual([]);
  }, 120000);
});

describe("potential search in Chinese mode", () => {
  it("leaves no English outside the kept terms", () => {
    const keep = new Set(["Stern", "Puzis", "Felner", "Potential", "Search", "A", "Bounded", "Cost", "Algorithm", "ICAPS", "life", "PTS", "S", "G", "C"]);
    const intro = visible(createElement(PtsLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("潜力搜索");
    for (const el of [createElement(PtsExplorer), createElement(PtsExplorer, { initialAlgo: "greedy", initialDomain: "life", initialFactor: 3 }), createElement(PtsExplorer, { initialAlgo: "wastar" }), createElement(PtsTable)]) expect(leftovers(visible(el), keep)).toEqual([]);
  }, 120000);
});
