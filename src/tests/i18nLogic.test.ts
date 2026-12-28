import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { leftovers, visible } from "./zhRender";
import { ChainingCompare, ChainingTable, TopDownBlock, TopDownView } from "@/labs/logic/TopDownLab";
import { chainingComparison, HORN_EXAMPLES, parseHornKB } from "@/lib/algorithms/logic";
import { ResolutionLab, ResolutionTable, ResolutionView } from "@/labs/logic/ResolutionLab";
import { RESOLUTION_EXAMPLES } from "@/lib/algorithms/logic";
import { PhaseTransition, PhaseView } from "@/labs/logic/PhaseTransition";
import { phaseTransition } from "@/lib/algorithms/satPhase";
import { WalkRun, WalkSat, WalkTable, WALK_RECORDED } from "@/labs/logic/WalkSat";
import { ChainExplorer, FolLab, LineTable, UnifyExplorer } from "@/labs/logic/FolLab";
import { SldExplorer, SldTable, SLD_QUERIES } from "@/labs/logic/SldLab";
import { TablingExplorer, TablingTable } from "@/labs/logic/TablingLab";
import { MagicExplorer, MagicTable } from "@/labs/logic/MagicLab";
import { UNIFY_PRESETS } from "@/lib/algorithms/fol";
import { DiagnosisExplorer, DiagnosisLab, DiagnosisTable } from "@/labs/logic/DiagnosisLab";
import { DIAGNOSIS_CASES } from "@/lib/algorithms/diagnosis";
import { NafExplorer, NafLab, NafTable } from "@/labs/logic/NafLab";
import { AbductionExplorer, AbductionLab, AbductionTable } from "@/labs/logic/AbductionLab";
import { TwoSatExplorer, TwoSatLab, TwoSatTable, TWOSAT_PRESETS } from "@/labs/logic/TwoSatLab";
import { DavisPutnamExplorer, DavisPutnamLab, DpTable, DP_PRESETS } from "@/labs/logic/DavisPutnamLab";

// render in Chinese: the server snapshot of a zustand store is its initial state, so the language is mocked instead
vi.mock("@/store/settings", () => ({ useSettings: (sel: (s: { lang: string }) => unknown) => sel({ lang: "zh" }) }));

// atom names and rule ids are the knowledge base's own identifiers; "yes" is the answer clause's head
const ATOMS = new Set(["yes", "Rain", "WetGround", "SlipperyRoad", "Sprinkler", "Night", "Accident", "Cold", "Ice", "Sun", "Warm", "Picnic", "Happy", "InStudy", "InKitchen", "InHall", "InGarden"]);

describe("the top-down proof procedure in Chinese mode", () => {
  it("the block, traces, prediction and comparison table leave no English outside the atom names", () => {
    const rain = parseHornKB(HORN_EXAMPLES.rain.text);
    const atoms = [...new Set([...rain.facts, ...rain.rules.flatMap((r) => [...r.body, r.head])])];
    const block = visible(createElement(TopDownBlock, { text: HORN_EXAMPLES.rain.text, facts: rain.facts, rules: rain.rules, atoms }));
    expect(leftovers(block, ATOMS)).toEqual([]);
    expect(block).toContain("自顶向下证明（backward chaining，反向链接）");
    const rows = chainingComparison();
    for (const r of rows) {
      const kb = parseHornKB(HORN_EXAMPLES[r.id].text);
      for (const res of [r.withCheck, r.withoutCheck]) {
        const tr = visible(createElement(TopDownView, { res, rules: kb.rules, shown: res.steps.length }));
        expect(leftovers(tr, ATOMS)).toEqual([]);
      }
    }
    const fail = visible(createElement(TopDownView, { res: rows[1].withCheck, rules: rain.rules, shown: rows[1].withCheck.steps.length }));
    expect(fail).toContain("没有以 Night 为头的子句");
    expect(fail).toContain("所以该查询不能由知识库推出");
    const loop = visible(createElement(TopDownView, { res: rows[3].withCheck, rules: parseHornKB(HORN_EXAMPLES.rooms.text).rules, shown: 7 }));
    expect(loop).toContain("InKitchen 已在此分支更上层被证明中");
    expect(leftovers(visible(createElement(ChainingCompare)), ATOMS)).toEqual([]);
    const table = visible(createElement(ChainingTable, { rows }));
    expect(leftovers(table, ATOMS)).toEqual([]);
    expect(table).toContain("未结束（在 200 处停止）");
  });
  it("the resolution lab, each example's proof and the comparison table leave no English outside the atom names", () => {
    // "Horn", "KB", "CNF" and "co-NP" are kept as terms, as elsewhere in the Logic Lab
    const KEPT = new Set([...ATOMS, "Horn", "KB", "CNF", "co", "NP"]);
    const intro = visible(createElement(ResolutionLab));
    expect(leftovers(intro, KEPT)).toEqual([]);
    expect(intro).toContain("归结（resolution）");
    for (const id of Object.keys(RESOLUTION_EXAMPLES)) {
      const v = visible(createElement(ResolutionView, { id }));
      expect(leftovers(v, KEPT)).toEqual([]);
    }
    expect(visible(createElement(ResolutionView, { id: "cases" }))).toContain("3 与 5 在 B 上归结");
    expect(visible(createElement(ResolutionView, { id: "converse" }))).toContain("KB 不蕴涵 P");
    const table = visible(createElement(ResolutionTable));
    expect(leftovers(table, KEPT)).toEqual([]);
    expect(table).toContain("是（两者一致）");
  });
});

describe("the satisfiability phase transition in Chinese mode", () => {
  it("leaves no English outside parentheses except DPLL and SAT", () => {
    const intro = visible(createElement(PhaseTransition));
    expect(leftovers(intro, new Set(["DPLL", "SAT"]))).toEqual([]);
    expect(intro).toContain("相变（phase transition）");
    const view = visible(createElement(PhaseView, { rows: phaseTransition([10, 20], [2, 4.5, 7], 4) }));
    expect(leftovers(view, new Set(["DPLL", "SAT"]))).toEqual([]);
    expect(view).toContain("最难的比值");
  });
});

describe("WalkSAT in Chinese mode", () => {
  it("leaves no English outside parentheses except WalkSAT and DPLL", () => {
    const keep = new Set(["WalkSAT", "DPLL"]);
    const intro = visible(createElement(WalkSat));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("（噪声，noise）");
    const table = visible(createElement(WalkTable, { rows: WALK_RECORDED }));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("在 156 个可满足的公式中，贪心的 WalkSAT（p = 0）漏掉 52 个；p = 0.2 时漏掉 1 个");
    const run = visible(createElement(WalkRun));
    expect(leftovers(run, keep)).toEqual([]);
    expect(run).toContain("找到了这 180 个子句的模型");
  }, 60000);
});

describe("unification and chaining with variables in Chinese mode", () => {
  it("leaves no English outside the knowledge base's own names", () => {
    // predicate, function and constant names of the examples are identifiers, as are the atoms above
    const keep = new Set(["knows", "john", "elizabeth", "mother", "parent", "ancestor", "grandparent", "ann", "bob", "cal", "dee", "eve", "fay", "SLD", "Prolog", "Datalog", "X", "Y", "Z", "W", "G", "A", "D", "p", "magic", "bf"]);
    const intro = visible(createElement(FolLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("最一般合一子（most general unifier）");
    for (const p of UNIFY_PRESETS) expect(leftovers(visible(createElement(UnifyExplorer, { initial: p.id })), keep)).toEqual([]);
    for (const initialRule of ["linear", "doubling"] as const) for (const initialRound of [1, 99]) expect(leftovers(visible(createElement(ChainExplorer, { initialRule, initialRound })), keep)).toEqual([]);
    const table = visible(createElement(LineTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("496 对 4,991");
  });
});

describe("diagnosis with assumables in Chinese mode", () => {
  it("leaves no English outside the knowledge base's atom names", () => {
    // atom names: live_outside, live_w1, ok_cb1, up_s1, lit_l1, dark_l1, false
    const keep = new Set(["live", "outside", "ok", "cb", "up", "lit", "dark", "false"]);
    const intro = visible(createElement(DiagnosisLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("可假设项（assumable）");
    for (const c of DIAGNOSIS_CASES) expect(leftovers(visible(createElement(DiagnosisExplorer, { initial: c.obs })), keep)).toEqual([]);
    const table = visible(createElement(DiagnosisTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("看到 l2 亮并不能排除断路器");
  });
});

describe("negation as failure in Chinese mode", () => {
  it("leaves no English outside the knowledge bases' atoms", () => {
    const keep = new Set(["not", "bird", "sparrow", "penguin", "abnormal", "flies", "live", "outside", "tripped", "cb", "up", "broken", "lit", "dark"]);
    const intro = visible(createElement(NafLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("完全知识假设（complete-knowledge assumption）");
    for (const initial of ["birds", "lights", "loop"] as const) expect(leftovers(visible(createElement(NafExplorer, { initial })), keep)).toEqual([]);
    const added = visible(createElement(NafExplorer, { initial: "birds", initialAdd: "penguin" }));
    expect(leftovers(added, keep)).toEqual([]);
    expect(added).toContain("把 penguin 作为事实加入：失去 flies；得到 abnormal。");
    expect(visible(createElement(NafExplorer, { initial: "loop" }))).toContain("不可分层");
    const table = visible(createElement(NafTable));
    expect(leftovers(table, keep)).toEqual([]);
  });
});

describe("abduction in Chinese mode", () => {
  it("leaves no English outside the knowledge base's atom names", () => {
    // atom names: live_outside, live_w1, dead_w2, ok_cb1, broken_l1, up_s1, down_s2, lit_l1, dark_l1, false; Horn is a name
    const keep = new Set(["live", "outside", "dead", "ok", "broken", "cb", "up", "down", "lit", "dark", "false", "Horn"]);
    const intro = visible(createElement(AbductionLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("溯因（abduction）");
    const lights = ["lit", "dark", "unknown"] as const;
    for (const s1 of ["up", "down"] as const) for (const l1 of lights) for (const l2 of lights) expect(leftovers(visible(createElement(AbductionExplorer, { initial: { s1, s2: "up", l1, l2 } })), keep)).toEqual([]);
    const table = visible(createElement(AbductionTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("没有损坏");
  });
});

describe("2-SAT through the implication graph in Chinese mode", () => {
  it("the lab, every example and the table leave no English outside variable names and algorithm names", () => {
    // the presets' variable names, and the names Tarjan, DPLL, CNF and SAT
    const keep = new Set(["a", "b", "c", "d", "x", "p", "q", "r", "s", "mon", "tue", "ann", "bob", "Tarjan", "DPLL", "CNF", "SAT", "n", "m"]);
    const intro = visible(createElement(TwoSatLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("强连通分量（strongly connected component）");
    for (const p of TWOSAT_PRESETS) expect(leftovers(visible(createElement(TwoSatExplorer, { initialText: p.text })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(TwoSatExplorer, { initialText: "a ∨ b ∨ c" })), keep)).toEqual([]);
    const table = visible(createElement(TwoSatTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("答案一致");
  });
});

describe("Davis–Putnam in Chinese mode", () => {
  it("the lab, every example at several steps and the table leave no English outside variable and procedure names", () => {
    // the presets' variable names (p1h1 … are pigeon-hole pairs), and the names Davis–Putnam, DPLL, SAT and CNF
    const keep = new Set(["a", "b", "c", "d", "e", "f", "p1h1", "p1h2", "p2h1", "p2h2", "p3h1", "p3h2", "Davis", "Putnam", "DPLL", "SAT", "CNF", "P", "N"]);
    const intro = visible(createElement(DavisPutnamLab));
    expect(leftovers(intro, keep)).toEqual([]);
    expect(intro).toContain("消解");
    for (const p of DP_PRESETS) for (const step of [0, 1, 3, 99]) expect(leftovers(visible(createElement(DavisPutnamExplorer, { initialText: p.text, initialStep: step })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(DavisPutnamExplorer, { initialText: "a ∨ 1b" })), keep)).toEqual([]);
    const table = visible(createElement(DpTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("有界变量消元（bounded variable elimination）");
  });
});

describe("SLD resolution in Chinese mode", () => {
  it("leaves no English outside the knowledge base's own names", () => {
    const keep = new Set(["parent", "ancestor", "grandparent", "ann", "bob", "cal", "dee", "eve", "fay", "SLD", "Prolog", "Datalog", "X", "Y", "Z", "W", "G", "A", "D", "p"]);
    for (const initialRule of ["linear", "doubling"] as const)
      for (const initialQuery of SLD_QUERIES)
        for (const initialStep of [1, 3, 9, 400]) expect(leftovers(visible(createElement(SldExplorer, { initialRule, initialQuery, initialStep })), keep)).toEqual([]);
    const table = visible(createElement(SldTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("代价是完备性");
  }, 120000);
});

describe("Tabling in Chinese mode", () => {
  it("leaves no English outside the knowledge base's own names", () => {
    const keep = new Set(["parent", "ancestor", "grandparent", "ann", "bob", "cal", "dee", "eve", "fay", "SLD", "Datalog", "XSB", "X", "Y", "Z", "W", "G", "A", "D", "p", "tabling", "tabled", "evaluation"]);
    for (const initialRule of ["linear", "doubling"] as const)
      for (const initialQuery of SLD_QUERIES)
        for (const initialPass of [1, 2, 3]) expect(leftovers(visible(createElement(TablingExplorer, { initialRule, initialQuery, initialPass })), keep)).toEqual([]);
    const table = visible(createElement(TablingTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("不终止");
  }, 120000);
});

describe("Magic sets in Chinese mode", () => {
  it("leaves no English outside the knowledge base's own names and the rewritten predicates", () => {
    const keep = new Set(["parent", "ancestor", "grandparent", "ann", "bob", "cal", "dee", "eve", "fay", "SLD", "X", "Y", "Z", "W", "G", "A", "D", "p", "n", "magic", "sets", "bf", "fb", "bb", "ff", "b", "f", "adornment", "magic_ancestor_bf", "magic_ancestor_fb", "magic_ancestor_bb", "magic_ancestor_ff", "magic_grandparent_fb", "ancestor_bf", "ancestor_fb", "ancestor_bb", "ancestor_ff", "grandparent_fb"]);
    for (const initialRule of ["linear", "doubling"] as const)
      for (const initialQuery of SLD_QUERIES)
        for (const initialRound of [1, 3, 20]) expect(leftovers(visible(createElement(MagicExplorer, { initialRule, initialQuery, initialRound })), keep)).toEqual([]);
    const table = visible(createElement(MagicTable));
    expect(leftovers(table, keep)).toEqual([]);
    expect(table).toContain("不终止");
  }, 120000);
});
