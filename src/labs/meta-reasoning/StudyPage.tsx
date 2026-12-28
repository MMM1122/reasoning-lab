"use client";
import Link from "next/link";
import { useT } from "@/hooks/useT";
import { Callout, ModuleHeader } from "@/components/learning/Section";
import { buttonClass } from "@/components/simulation/Controls";
import { download } from "@/lib/persistence/download";
import { SECTION_LABEL, missedStudyQuestions, practiceHref, sectionScore } from "@/data/questions/sources";
import { useProgress, type QuestionRecord } from "@/store/progress";
import { signTestP } from "@/lib/algorithms/portfolio";
import { round } from "@/lib/statistics/stats";
import { PATTERN_LABEL, PatternBoundsView, GapBoundView, plannedGapBound, AgreePowerView, agreePowerRows, agreeInputs, windowHeterogeneity, WindowHeterogeneityView, plannedAgreement, PlannedAgreementView, windowIntervals, WindowIntervalsView, windowSpread, WindowSpreadView, lowEndSplit, LowEndSplitView, RunsView, ORDER_LABEL, LEDGER_KIND, SeedLedgerView, ruleLabel, GrowthView, SizesSummaryView, sizeSummary, ffSetLabel, LowTailSplitView, lowTailNarrowing, BottomShareView, AwareTable, DeferLookView, FFPositionView, LowTailView, NextTestView, SizeByFFView, SizesComparedView, nextTestCandidates, sizesAcross } from "./ReplicationViews";
import { runsTest } from "@/lib/statistics/runs";
import { SEED_LEDGER, ledgerClashes } from "@/data/seedLedger";
import { PATTERN_BOUNDS, AGREE_POWER_DETECTED, WINDOW_ROWS, FIXED_BYFF, RUNS_ROWS, FIXED_RULE_ROWS, GROWTH_ROWS, FITTED_LOOK_ROWS, LOWTAIL_BYFF, BOTTOM_LOOK_ROWS, preregRows, LOWTAIL_META, LOWTAIL_ROWS, DEFER_LOOK_ROWS, SIZE_LOOK_BYFF, AWARE_ROWS, IMPROVED_CURVE_ROWS, IMPROVED_TESTS, SELECTION_TESTS, VARIANT_TESTS } from "@/data/findings";

type Text = { en: string; zh: string };
type Kind = "exploratory" | "replication" | "preregistered" | "estimate" | "sequential";
/** One row of a decision's table: a count from the findings data, and the α it was planned with (planned tests only). */
export interface StudyRow {
  id: string;
  label: Text;
  rescued: number;
  lost: number;
  kind: Kind;
  alpha?: number;
}
export interface StudyDecision {
  id: string;
  title: Text;
  knew: Text;
  decided: Text;
  rows: StudyRow[];
  learned: Text;
}

const sel = (id: string, alpha?: number): StudyRow => {
  const x = SELECTION_TESTS.find((r) => r.id === id)!;
  return { id, label: x.label, rescued: x.rescued, lost: x.lost, kind: id === "sequential" ? "sequential" : x.kind, alpha };
};
const variant = (id: string, alpha?: number): StudyRow => {
  const x = VARIANT_TESTS.find((r) => r.id === id)!;
  return { id, label: x.label, rescued: x.rescued, lost: x.lost, kind: x.kind, alpha };
};
const improved = (id: string, alpha?: number): StudyRow => {
  const x = IMPROVED_TESTS.find((r) => r.id === id)!;
  return { id, label: x.label, rescued: x.rescued, lost: x.lost, kind: x.kind, alpha };
};

/** A planned test passes when p is below its α and the rule won more than it lost; other rows are not tests. */
export function rowVerdict(r: StudyRow): "passes" | "fails" | "stopped" | "exploratory" | "check" | "estimate" {
  if (r.kind === "sequential") return "stopped";
  if (r.kind === "exploratory") return "exploratory";
  if (r.kind === "replication") return "check";
  if (r.kind === "estimate") return "estimate";
  return signTestP(r.rescued, r.lost) < r.alpha! && r.rescued > r.lost ? "passes" : "fails";
}

/** The selection study as the decisions that shaped it, in the order they were made. Every count comes from src/data/findings.ts. */
export function studyDecisions(): StudyDecision[] {
  const c300 = IMPROVED_CURVE_ROWS.find((x) => x.budget === 300)!;
  const c350 = IMPROVED_CURVE_ROWS.find((x) => x.budget === 350)!;
  const tw2 = IMPROVED_TESTS.find((x) => x.id === "threeway2")!;
  const tw2Pass = signTestP(tw2.rescued, tw2.lost) < 0.025 && tw2.rescued > tw2.lost;
  const tw3 = IMPROVED_TESTS.find((x) => x.id === "threeway325")!;
  const tw3Pass = signTestP(tw3.rescued, tw3.lost) < 0.05 && tw3.rescued > tw3.lost;
  const sz = IMPROVED_TESTS.find((x) => x.id === "size450")!;
  const szPass = signTestP(sz.rescued, sz.lost) < 0.05 && sz.rescued > sz.lost;
  const s10 = IMPROVED_TESTS.find((x) => x.id === "size10")!;
  const s10Pass = signTestP(s10.rescued, s10.lost) < 0.05 && s10.rescued > s10.lost;
  const lt7 = IMPROVED_TESTS.find((x) => x.id === "lowtail7")!;
  const lt7Pass = signTestP(lt7.rescued, lt7.lost) < 0.05 && lt7.rescued > lt7.lost;
  return [
    {
      id: "fit",
      title: { en: "Fit a rule, then look at new seeds", zh: "拟合一条规则，然后看新种子" },
      knew: { en: "On larger towers at budget 250, the portfolio's prior often starts with a member that runs out of budget, and another member would have solved the tower.", zh: "在预算 250 的较大积木塔上，组合的先验常常从一个会耗尽预算的成员开始，而另一个成员本可以解出这座塔。" },
      decided: { en: "Fit a one-split rule on h_FF(start) to pick the first member, on seeds 1–90, and then check it on seeds 91–180 without changing it.", zh: "在种子 1–90 上拟合一条基于 h_FF(start) 的单切分规则来选择第一个成员，然后不加改动地在种子 91–180 上检查它。" },
      rows: [sel("tuned"), sel("fresh")],
      learned: { en: "A rule picked on its own seeds looks better there than anywhere else: 10 against 0 shrank to 4 against 2.", zh: "在自己的种子上选出的规则，在那里看起来比在任何别处都好：10 对 0 缩到 4 对 2。" },
    },
    {
      id: "single",
      title: { en: "Test it, one test at a time, each at 5%", zh: "检验它，一次一个，每次 5%" },
      knew: { en: "The rule was fixed. Only a test on seeds it had never seen, planned in advance, could say whether its edge was real.", zh: "规则已经固定。只有在它从未见过的种子上、事先计划好的检验，才能说明它的优势是否真实。" },
      decided: { en: "Four pre-registered tests in a row, each with its own 5% rule: a first test, a powered one, a replication and a sequential replication.", zh: "连续四次预注册检验，每次都有自己的 5% 规则：第一次检验、一次足够功效的检验、一次复现和一次序贯复现。" },
      rows: [sel("prereg", 0.05), sel("powered", 0.05), sel("replication", 0.05), sel("sequential", 0.05)],
      learned: { en: "Two passed and two did not. With no budget split in advance, each new try raised the chance that some try passes when nothing works (10.9% after four). The number of tries belongs in the plan.", zh: "两次通过，两次没有。由于没有事先分配预算，每多一次尝试，在什么都无效时某次尝试通过的机会就更大（四次之后为 10.9%）。尝试的次数应写进计划。" },
    },
    {
      id: "sequence1",
      title: { en: "Plan three tries to share one 5% budget", zh: "计划三次尝试共享一份 5% 预算" },
      knew: { en: "The rule probably helped at 250, but it was unclear how far the effect reached and whether its split was in the right place.", zh: "规则在 250 下很可能有帮助，但效应能延伸多远、切分是否在正确的位置都还不清楚。" },
      decided: { en: "A sequence named \"selection rule\": three tries, front-loaded (2.5%, 1.25%, 1.25%). Try 1 asks again at 250, try 2 at budget 300, and try 3 a split at 6.5 seen in try 1's losses. Each later try was sized from a pilot.", zh: "一个名为“选择规则 (selection rule)”的序列：三次尝试，前重分配（2.5%、1.25%、1.25%）。第 1 次在 250 下再问一次，第 2 次在预算 300 下，第 3 次检验在第 1 次的损失中看到的 6.5 处切分。之后的每次尝试都由预实验确定规模。" },
      rows: [sel("fifth", 0.025), sel("b300pilot"), sel("try2", 0.0125), variant("v6pilot"), variant("try3", 0.0125)],
      learned: { en: "All three passed their shares, and the sequence was spent. Moving the split to 6.5 gave a new rule, the improved rule, which needed its own budget.", zh: "三次都通过了各自的份额，这个序列已用完。把切分移到 6.5 得到一条新规则，即改进规则，它需要自己的预算。" },
    },
    {
      id: "sequence2",
      title: { en: "A new budget for the improved rule", zh: "为改进规则开一份新预算" },
      knew: { en: "The improved rule beat the original on fresh seeds, but it had never been compared with the prior itself.", zh: "改进规则在新种子上胜过了原规则，但它还从未直接与先验比较。" },
      decided: { en: "A sequence named \"improved rule\": two tries at 2.5% each. Try 1 against the prior at 250; try 2 at budget 300, sized from a pilot on seeds already used.", zh: "一个名为“改进规则 (improved rule)”的序列：两次尝试，各 2.5%。第 1 次在 250 下对先验；第 2 次在预算 300 下，由已用种子上的预实验确定规模。" },
      rows: [improved("improvedpilot"), improved("improved1", 0.025), improved("improved300pilot"), improved("improved2", 0.025)],
      learned: { en: "Try 2 failed by its rule. Its pilot (56 against 4) was far rosier than the fresh seeds (11 against 3). A pilot on used seeds overstates the effect it is chosen to size.", zh: "第 2 次按其规则不通过。它的预实验（56 对 4）远比新种子（11 对 3）乐观。已用种子上的预实验会高估它要确定规模的效应。" },
    },
    {
      id: "estimate",
      title: { en: "Estimate first, then ask again", zh: "先估计，再问一次" },
      knew: { en: "The failed try still stands. The question at 300 was open, and the next plan needed an effect size that was not inflated.", zh: "那次失败的尝试仍然成立。300 下的问题仍未解决，下一个计划需要一个没有被夸大的效应量。" },
      decided: { en: `Estimate the improved rule's edge on fresh seeds (not a test), and draw its curve across budgets. Then a third sequence, "improved rule at 300": try 1 at 300 sized from the curve's ${c300.rescued} against ${c300.lost}, try 2 at 350 from ${c350.rescued} against ${c350.lost}.`, zh: `在新种子上估计改进规则的优势（不是检验），并画出它在各预算下的曲线。然后第三个序列“300 下的改进规则 (improved rule at 300)”：第 1 次在 300 下，由曲线的 ${c300.rescued} 对 ${c300.lost} 确定规模；第 2 次在 350 下，由 ${c350.rescued} 对 ${c350.lost} 确定规模。` },
      rows: [improved("improvedest"), improved("improved3", 0.025), improved("improved4", 0.025)],
      learned: { en: "Both tries passed. An estimate on fresh seeds sized the tests well where a pilot on used seeds had not.", zh: "两次都通过了。新种子上的估计很好地确定了检验规模，而已用种子上的预实验没有做到。" },
    },
    {
      id: "threeway",
      title: { en: "A mechanism from one cell", zh: "从一格里找到的机制" },
      knew: { en: "Split by h_FF(start), the curves turned at h_FF = 7: there the prior's choice, h_FF greedy, starts to win as the budget grows. That cell was picked after seeing the curves, so it suggested a mechanism but could not test one.", zh: "按 h_FF(start) 拆分后，曲线在 h_FF = 7 处转向：随着预算增大，先验在那里的选择 h_FF 贪心 (greedy) 开始获胜。这一格是在看过曲线之后挑出的，所以它提出了一个机制，但不能检验它。" },
      decided: { en: "A three-way rule: the prior's choice at h_FF = 7 and the improved rule elsewhere. A fourth sequence, \"three-way rule\": try 1 at 350, try 2 at 375, each sized from both curves' h_FF = 7 cells. The cells also showed the change would lose at 250, so it was never asked there.", zh: "一条三向规则：在 h_FF = 7 处用先验的选择，其他地方用改进规则。第四个序列“三向规则 (three-way rule)”：第 1 次在 350 下，第 2 次在 375 下，各由两条曲线的 h_FF = 7 一格确定规模。这些格子也显示该改动在 250 下会输，所以从未在那里提问。" },
      rows: [improved("threeway1", 0.025), improved("threeway2", 0.025)],
      learned: tw2Pass
        ? { en: "Both tries passed, so deferring at h_FF = 7 helps at 350 and 375. It is a rule for the larger budgets: at 250 it would lose. All four sequences so far are spent.", zh: "两次都通过了，所以在 h_FF = 7 处让给先验在 350 和 375 下都有帮助。它是一条用于较大预算的规则：在 250 下它会输。到此为止的四个序列都已用完。" }
        : { en: "Try 1 passed at 350, but try 2 did not pass at 375, so by the plan the evidence covers 350 only. All four sequences are now spent.", zh: "第 1 次在 350 下通过，但第 2 次在 375 下没有通过，所以按计划，证据只覆盖 350。四个序列现已全部用完。" },
    },
    {
      id: "aware",
      title: { en: "One rule for every budget, and its gap at 325", zh: "一条适用于各预算的规则，以及它在 325 的缺口" },
      knew: { en: "Put together, the tests suggest a budget-aware rule: the improved rule up to 300 and the three-way rule above. An estimate on fresh seeds (below) showed it gaining at 325 too, but no test had asked about 325.", zh: "合在一起，这些检验提出了一条随预算变化的规则：300 及以下用改进规则，以上用三向规则。新种子上的估计（见下）显示它在 325 下也有收益，但还没有检验问过 325。" },
      decided: { en: "A fifth sequence, \"three-way rule at 325\", with a single try and the whole 5%, sized from the estimate's 325 row. The estimate's seeds were fresh but already seen, so the test got new ones.", zh: "第五个序列“325 下的三向规则 (three-way rule at 325)”，只有一次尝试，用全部 5%，规模由估计中 325 一行确定。估计用的种子是新的但已看过，所以检验用了另一批新种子。" },
      rows: [improved("threeway325", 0.05)],
      learned: tw3Pass
        ? { en: "It passed, with a share close to the plan's. Every budget where the budget-aware rule switches now has a planned test behind it, though each answers its own question; together they are not one test of the whole rule.", zh: "它通过了，比例接近计划所依据的值。随预算规则切换的每个预算现在都有计划检验作支撑，不过每次检验回答的是各自的问题；合在一起并不是对整条规则的一次检验。" }
        : { en: "It did not pass, so by the plan the switch at 325 rests on the estimate alone. The budget-aware rule could switch above 325 instead.", zh: "它没有通过，所以按计划，325 下的切换只靠估计支撑。随预算规则可以改为在 325 以上才切换。" },
    },
    {
      id: "size",
      title: { en: "Does it carry over to larger towers?", zh: "它能推广到更大的积木塔吗？" },
      knew: { en: "Every test so far used 8-block towers. An exploratory look on 9-block towers (1,000 fresh seeds, now seen) refitted the rule there: it took the same form, and deferring at h_FF = 7 lost at small budgets and won from 350 up, 12 against 1 at 450. On 7 blocks the refitted rule splits on another feature, so the idea was set aside there (a later look tried it anyway; see the open question below).", zh: "到目前为止每次检验都用 8 块积木塔。在 9 块积木塔上的一次探索性观察（1,000 个新种子，现已看过）在那里重新拟合了规则：它的形式相同，在 h_FF = 7 处让给先验在小预算下会输，从 350 起会赢，450 下为 12 对 1。在 7 块时重新拟合的规则按另一个特征切分，所以当时把这个想法放在一边（后来的一次观察还是试了它；见下面的开放问题）。" },
      decided: { en: "A sixth sequence, \"three-way rule on 9 blocks\", one try at 5% and budget 450. Taken at face value the pilot asked for 900 seeds; shrunk with a = 4 it asked for 2,400, and the test got those.", zh: "第六个序列“9 块上的三向规则 (three-way rule on 9 blocks)”，一次尝试，α = 5%，预算 450。按表面值，预实验只需要 900 个种子；以 a = 4 收缩后需要 2,400 个，检验用了这么多。" },
      rows: [improved("size450", 0.05)],
      learned: szPass
        ? { en: "It passed, so the mechanism found on 8-block towers holds on 9 blocks at a large budget. The look's split by h_FF also shows the refitted rule losing at h_FF = 8 as the budget grows, an idea for the next test rather than a result.", zh: "它通过了，所以在 8 块积木塔上发现的机制在较大预算下对 9 块也成立。观察按 h_FF 的拆分还显示，随着预算增大，重新拟合的规则在 h_FF = 8 也开始输，这是下一次检验的想法，而不是结果。" }
        : { en: "It did not pass, so by the plan the mechanism is shown on 8-block towers only.", zh: "它没有通过，所以按计划，这个机制只在 8 块积木塔上得到证明。" },
    },
    {
      id: "size10",
      title: { en: "Which question to test next, and its answer", zh: "接下来检验哪个问题，以及它的答案" },
      knew: { en: "Looks at 10 and 7 blocks (1,000 fresh seeds each, now seen), each with the rule refitted and kept as fitted. On 10 blocks the rule splits on gap, yet deferring at h_FF = 7 turned from a loss at 250 to 15 against 3 at 500; on 7 blocks it lost at every budget. Deferring at h_FF = 8 as well on 9 blocks gained only a few towers. Sizing each pilot the same way, the 10-block question at 500 was the cheapest: 2,200 seeds, against 7,950 or more for h_FF = 8.", zh: "在 10 块和 7 块上的观察（各 1,000 个新种子，现已看过），每次都重新拟合规则并按拟合结果保留。在 10 块上规则按差距 (gap) 切分，但在 h_FF = 7 处让步从 250 下的输变成 500 下的 15 对 3；在 7 块上它在每个预算下都输。在 9 块上同时在 h_FF = 8 让步只多几座塔。用同样方法为每个预实验确定规模，500 下的 10 块问题最便宜：2,200 个种子，而 h_FF = 8 至少要 7,950 个。" },
      decided: { en: "A seventh sequence, \"three-way rule on 10 blocks\", one try at 5% and budget 500, on the 2,200 seeds the cost-benefit view asked for. The 7-block look gets no test; it stays in the record as a look.", zh: "第七个序列“10 块上的三向规则 (three-way rule on 10 blocks)”，一次尝试，α = 5%，预算 500，用成本收益视图要求的 2,200 个种子。7 块的观察不做检验；它作为观察留在记录中。" },
      rows: [improved("size10", 0.05)],
      learned: s10Pass
        ? { en: "It passed, so deferring at h_FF = 7 helps on 8, 9 and 10 blocks at large budgets, even where the rule it overrides takes another form. It does not help on 7 blocks, so the claim is about where h_FF = 7 falls in a size's range rather than about every size.", zh: "它通过了，所以在较大预算下，在 h_FF = 7 处让步对 8、9 和 10 块都有帮助，即使它所覆盖的规则形式不同。它对 7 块没有帮助，所以结论关乎 h_FF = 7 落在该尺寸取值范围的哪里，而不是对每个尺寸都成立。" }
        : { en: "It did not pass, so by the plan the mechanism is shown on 8 and 9 blocks only.", zh: "它没有通过，所以按计划，这个机制只在 8 块和 9 块上得到证明。" },
    },
    {
      id: "lowtail7",
      title: { en: "Why not on 7 blocks, and a test of the answer", zh: "为什么 7 块不行，以及对这个答案的检验" },
      knew: { en: "On 7 blocks a third of towers start below h_FF = 7, against 4% to 19% on the larger sizes, so 7 is mid-range there. A pilot on 1,000 fresh 7-block towers deferred on that size's low end (h_FF 1 to 6) instead, and won at every budget, 17 against 2 at 300. But the explanation was found by looking at why the 7-block look failed, and the pilot reported six budgets.", zh: "在 7 块上，三分之一的塔起点低于 h_FF = 7，而在更大的尺寸上只有 4% 到 19%，所以 7 在那里位于中部。在 1,000 座新的 7 块积木塔上的预实验改为在该尺寸低端（h_FF 1 到 6）让步，在每个预算下都赢了，300 下为 17 对 2。但这个解释是通过追问 7 块观察为什么失败而找到的，而且预实验报告了六个预算。" },
      decided: { en: "An eighth sequence, \"low-end rule on 7 blocks\", one try at 5% and budget 300, on the 1,450 seeds the cost-benefit table asked for (the pilot alone would have asked for far fewer).", zh: "第八个序列“7 块上的低端规则 (low-end rule on 7 blocks)”，一次尝试，α = 5%，预算 300，用成本收益表要求的 1,450 个种子（只看预实验本身会要求少得多）。" },
      rows: [improved("lowtail7", 0.05)],
      learned: lt7Pass
        ? { en: "It passed, so on 7 blocks deferring to the prior helps too, just lower in the range. The claim is now about where a value falls in each size's range, not about h_FF = 7. On these seeds the refitted rule also loses to the prior overall, so some of the gain is the prior's own.", zh: "它通过了，所以在 7 块上让给先验同样有帮助，只是在取值范围中更低的位置。现在的结论关乎一个值落在各尺寸取值范围的哪里，而不是 h_FF = 7。在这些种子上，重新拟合的规则总体上也输给先验，所以一部分收益属于先验本身。" }
        : { en: "It did not pass, so the low-end explanation stays a pilot's suggestion.", zh: "它没有通过，所以低端解释仍只是预实验的提示。" },
    },
  ];
}

type Tr = (en: string, zh: string) => string;
const cell = (x: string) => x.replace(/\|/g, "\\|");

/** The whole page as Markdown in the page's language: each decision with its table, the budget-aware estimate and the habits. */
export function studyMarkdown(t: Tr = (en) => en): string {
  const tb = (b: Text) => t(b.en, b.zh);
  const decisions = studyDecisions();
  const planned = decisions.flatMap((d) => d.rows).filter((r) => r.kind === "preregistered" || r.kind === "sequential");
  const passed = planned.filter((r) => rowVerdict(r) === "passes" || rowVerdict(r) === "stopped").length;
  const out = [
    t("# How the selection study was run", "# 选择研究是怎样进行的"),
    "",
    t(
      `An exploratory research sandbox: every count comes from the Meta-Reasoning Lab's browser simulations and is pinned by a unit test. Of the ${planned.length} planned tests below, ${passed} passed their own rule. Rescued counts towers the rule's choice solved within the budget and the prior's did not; lost counts the reverse.`,
      `探索性研究沙盒：每个计数都来自元推理实验室的浏览器模拟，并由单元测试固定。下面 ${planned.length} 次计划检验中，有 ${passed} 次通过了自己的规则。挽救 (rescued) 计的是规则的选择在预算内解出、而先验的选择没有解出的积木塔；损失 (lost) 计的是相反的情况。`,
    ),
  ];
  out.push("", t("## Contents", "## 目录"), "", ...decisions.map((d, i) => `${i + 1}. [${tb(d.title)}](#decision-${i + 1})`), ...STUDY_SECTIONS.map((x) => `- [${tb(x.title)}](#${x.id})`));
  decisions.forEach((d, i) => {
    out.push("", `<a id="decision-${i + 1}"></a>`, `## ${i + 1}. ${tb(d.title)}`, "", `**${t("What we knew", "已知")}.** ${tb(d.knew)}`, "", `**${t("Decision", "决定")}.** ${tb(d.decided)}`, "");
    out.push(`| ${t("Run", "运行")} | ${t("Rescued", "挽救")} | ${t("Lost", "损失")} | p | α | ${t("Verdict", "结论")} |`, "|---|---|---|---|---|---|");
    for (const r of d.rows) {
      const p = signTestP(r.rescued, r.lost);
      out.push(`| ${cell(tb(r.label))} | ${r.rescued} | ${r.lost} | ${r.kind === "preregistered" ? (p < 0.0001 ? "< 0.0001" : round(p, 4)) : "—"} | ${r.alpha !== undefined ? `${round(100 * r.alpha, 2)}%` : "—"} | ${tb(VERDICT[rowVerdict(r)])} |`);
    }
    out.push("", `**${t("What we learned", "学到了什么")}.** ${tb(d.learned)}`);
  });
  out.push("", `<a id="alpha"></a>`, t("## How the α was spent", "## α 是怎样花掉的"), "", `| ${t("Budget", "预算")} | ${t("Tries", "尝试")} |`, "|---|---|");
  for (const g of alphaGroups()) out.push(`| ${cell(tb(g.label))} | ${g.tries.map((x) => `${x.pass ? "✓" : "✗"} ${round(100 * x.alpha, 2)}%`).join(" · ")} |`);
  out.push("", `<a id="aware"></a>`, t("## The budget-aware estimate (not a test)", "## 随预算规则的估计（不是检验）"), "");
  out.push(`| ${t("Budget", "预算")} | ${t("Budget-aware vs prior", "随预算规则对先验")} | ${t("Improved vs prior", "改进规则对先验")} | ${t("Budget-aware vs improved", "随预算规则对改进规则")} |`, "|---|---|---|---|");
  for (const r of AWARE_ROWS) out.push(`| ${r.budget} | ${r.rescued} / ${r.lost} | ${r.improved.rescued} / ${r.improved.lost} | ${r.differ ? `${r.vsImproved.rescued} / ${r.vsImproved.lost}` : t("same rule", "同一规则")} |`);
  out.push("", `<a id="open"></a>`, t("## An open question: other tower sizes", "## 一个开放问题：其他积木塔尺寸"), "", tb(OPEN_TEXT), "", `${t("Losses to the prior, summed over h_FF", "输给先验的数量，对 h_FF 求和")}: ${SIZE_LOOK_BYFF.map((b) => `${b.budget}: ${b.cells.reduce((a, c) => a + c[2], 0)}`).join(" · ")}`, "", tb(DEFER_TEXT), "", `${t("Deferring at h_FF 7 and 8 vs 7 alone (exploratory)", "在 h_FF 7 和 8 让给先验对只在 7（探索性）")}: ${DEFER_LOOK_ROWS.map((r) => `${r.budget}: ${r.wideOnly}/${r.narrowOnly}`).join(" · ")}`);
  const sizes = sizesAcross();
  out.push("", `${t("Three-way rule against each size's refitted rule (exploratory)", "三向规则对各尺寸重新拟合的规则（探索性）")}: ${sizes.map((z) => `${t(`${z.blocks} blocks`, `${z.blocks} 块`)} ${z.rows.map((r) => `${r.threeOnly}/${r.ruleOnly}`).join(", ")}`).join(" · ")}`);
  out.push("", tb(LOWTAIL_TEXT), "", `${t("7 blocks, deferring at h_FF 1 to 6 vs the refitted rule (exploratory)", "7 块，在 h_FF 1 到 6 让步对重新拟合的规则（探索性）")}: ${LOWTAIL_ROWS.map((r) => `${r.budget}: ${r.threeOnly}/${r.ruleOnly}`).join(" · ")}`);
  out.push("", tb(BOTTOM_TEXT), "", `${t("Bottom fifth vs the refitted rule at 300, 400, 500 (exploratory)", "最低五分之一对重新拟合的规则，300、400、500 下（探索性）")}: ${BOTTOM_LOOK_ROWS.map((l) => `${t(`${l.blocks} blocks`, `${l.blocks} 块`)} ${l.sets[0].rows.map((r) => `${r.threeOnly}/${r.ruleOnly}`).join(", ")}`).join(" · ")}`);
  const nar = lowTailNarrowing();
  out.push("", tb(SPLIT_TEXT), "", `${t(`7 blocks, deferring at one h_FF value alone vs the refitted rule at ${nar.budget} (exploratory)`, `7 块，只在一个 h_FF 值让步对重新拟合的规则，${nar.budget} 下（探索性）`)}: ${LOWTAIL_BYFF.map((x) => `${x.ff}: ${x.rows[1][0]}/${x.rows[1][1]}`).join(" · ")}`);
  out.push("", tb(FITTED_TEXT), "", `${t("Fitted set vs the refitted rule at 300, 400, 500 (exploratory)", "拟合的集合对重新拟合的规则，300、400、500 下（探索性）")}: ${FITTED_LOOK_ROWS.map((l) => `${t(`${l.blocks} blocks`, `${l.blocks} 块`)} [${l.sets[0].defer.length ? ffSetLabel(l.sets[0].defer) : "—"}] ${l.sets[0].rows.map((r) => `${r.threeOnly}/${r.ruleOnly}`).join(", ")}`).join(" · ")}`);
  out.push("", tb(GROWTH_TEXT), "", `${t("10 blocks, fitted set by training seeds vs the refitted rule at 300, 400, 500 (exploratory)", "10 块，按训练种子数拟合的集合对重新拟合的规则，300、400、500 下（探索性）")}: ${GROWTH_ROWS.map((g) => `${g.train} [${g.defer.length ? ffSetLabel(g.defer) : "—"}] ${g.sets[0].rows.map((r) => `${r.threeOnly}/${r.ruleOnly}`).join(", ")}`).join(" · ")}`);
  out.push("", tb(FIXED_TEXT), "", `${t("10 blocks, rule held at its 180-seed fit, set by training seeds vs the rule at 300, 400, 500 (exploratory)", "10 块，规则固定为 180 种子拟合，按训练种子数拟合的集合对规则，300、400、500 下（探索性）")}: ${FIXED_RULE_ROWS.map((g) => `${g.train} [${g.defer.length ? ffSetLabel(g.defer) : "—"}] ${g.sets[0].rows.map((r) => `${r.threeOnly}/${r.ruleOnly}`).join(", ")}`).join(" · ")}`);
  const les = lowEndSplit();
  out.push("", tb(LOWEND_TEXT), "", `${t("Fixed-rule look by starting h_FF, deferring vs the rule at 300, 400, 500 (exploratory)", "固定规则观察按起点 h_FF，让步对规则，300、400、500 下（探索性）")}: ${FIXED_BYFF.map((x) => `${x.ff}: ${x.rows.map((r) => r.join("/")).join(", ")}`).join(" · ")}. ${t(`[4–7] vs 7 alone at ${les.budget}: ${les.won}/${les.lost}, a test would need about ${les.n} seeds.`, `[4–7] 对只在 7，${les.budget} 下：${les.won}/${les.lost}，一次检验约需 ${les.n} 个种子。`)}`);
  const wo = windowSpread(WINDOW_ROWS, "own");
  const wf = windowSpread(WINDOW_ROWS, "fitted");
  out.push("", tb(WINDOW_TEXT), "", `| ${t("Seeds", "种子")} | ${t("h_FF 7 at 300, 400, 500", "h_FF 7，300、400、500")} | ${t("h_FF 6–8 at 300, 400, 500", "h_FF 6–8，300、400、500")} |`, "|---|---|---|");
  for (const w of WINDOW_ROWS) out.push(`| ${w.seeds[0]}–${w.seeds[1]} | ${w.own.rows.map((r) => r.join("/")).join(", ")} | ${w.fitted.rows.map((r) => r.join("/")).join(", ")} |`);
  out.push(`| ${t("All", "合计")} | ${wo.map((x) => `${x.won}/${x.lost}`).join(", ")} | ${wf.map((x) => `${x.won}/${x.lost}`).join(", ")} |`);
  out.push("", `${t("Pooled share won, with Wilson 95% intervals (estimates)", "合并后的获胜比例，带 Wilson 95% 区间（估计）")}: ${windowIntervals(WINDOW_ROWS).map((x) => `h_FF ${x.key === "own" ? "7" : "6–8"} ${t("at", "在")} ${x.budget}: ${round(x.share, 2)} (${round(x.lo, 2)}–${round(x.hi, 2)})`).join(" · ")}`);
  const wh = windowHeterogeneity(WINDOW_ROWS);
  out.push("", tb(HETERO_TEXT), "", `${t("Homogeneity across the windows, exact p (Holm-adjusted)", "各窗口间的同质性，精确 p（Holm 校正）")}: ${wh.map((x) => `h_FF ${x.key === "own" ? "7" : "6–8"} ${t("at", "在")} ${x.budget}: ${round(x.pExact, 3)} (${round(x.holm, 2)})`).join(" · ")}`);
  out.push("", `<a id="sizes"></a>`, t("## What the size results support", "## 尺寸结果支持什么"), "", `| ${t("Blocks", "块数")} | ${t("Refitted rule", "重新拟合的规则")} | ${t("Deferral", "让步")} | ${t("Planned tests", "计划检验")} | ${t("Bottom fifth at 500", "最低五分之一，500 下")} | ${t("Fitted at 500", "拟合，500 下")} |`, "|---|---|---|---|---|---|");
  for (const r of sizeSummary()) out.push(`| ${r.blocks} | ${cell(tb(ruleLabel(r.rule)))} | h_FF ${ffSetLabel(r.tested)} | ${r.tests.map((x) => `${x.budget}: ${x.won}/${x.lost}`).join(", ")} | ${r.bottom.row.threeOnly}/${r.bottom.row.ruleOnly} (${r.bottom.own.threeOnly}/${r.bottom.own.ruleOnly}) | ${r.fitted.row.threeOnly}/${r.fitted.row.ruleOnly} (${r.fitted.own.threeOnly}/${r.fitted.own.ruleOnly}) |`);
  out.push("", tb(SIZES_TEXT));
  const clashes = ledgerClashes();
  out.push("", `<a id="ledger"></a>`, t("## Seed ledger", "## 种子台账"), "", tb(LEDGER_TEXT), "", `| ${t("Seeds", "种子")} | ${t("Blocks", "块数")} | ${t("Use", "用途")} | ${t("Range", "种子段")} |`, "|---|---|---|---|");
  for (const x of SEED_LEDGER) out.push(`| ${x.seeds[0]}–${x.seeds[1]} | ${x.blocks.join(", ")} | ${tb(LEDGER_KIND[x.kind])} | ${cell(tb(x.label))} |`);
  out.push("", clashes.length ? t(`Planned tests that reuse earlier seeds on the same size: ${clashes.map((c) => `${c.id} (${c.earlier})`).join(", ")}.`, `在同一尺寸上重复使用早先种子的计划检验：${clashes.map((c) => `${c.id}（${c.earlier}）`).join("、")}。`) : t("No planned test reuses a seed used earlier on the same tower size.", "没有任何计划检验重复使用同一尺寸上早先用过的种子。"));
  out.push("", tb(RUNS_TEXT), "", `| ${t("Planned test", "计划检验")} | + / − | ${t("Runs (expected)", "游程（期望）")} | ${t("p (few runs)", "p（游程少）")} |`, "|---|---|---|---|");
  for (const r of RUNS_ROWS) {
    const rt = runsTest(r.order);
    out.push(`| ${cell(tb(ORDER_LABEL[r.id]))} | ${r.won} / ${r.lost} | ${rt.runs} (${round(rt.expected, 1)}) | ${round(rt.pFew, 2)} |`);
  }
  const pa = plannedAgreement(RUNS_ROWS);
  out.push("", tb(AGREE_TEXT), "", t(`Six planned tests: χ² = ${round(pa.chi2, 2)} on ${pa.df} df, exact p = ${round(pa.pExact, 2)}; pooled share won ${round(pa.share, 2)} (Wilson 95% interval ${round(pa.lo, 2)}–${round(pa.hi, 2)}).`, `六次计划检验：χ² = ${round(pa.chi2, 2)}，自由度 ${pa.df}，精确 p = ${round(pa.pExact, 2)}；合并获胜比例 ${round(pa.share, 2)}（Wilson 95% 区间 ${round(pa.lo, 2)}–${round(pa.hi, 2)}）。`));
  const ap = agreePowerRows(RUNS_ROWS, AGREE_POWER_DETECTED);
  out.push("", tb(AGREE_POWER_TEXT), "", `${t("Power of the agreement check by true gap, seeded simulation of 1,000 sets each", "一致性检验按真实差距的功效，每个差距模拟 1,000 组（带种子）")}: ${ap.map((r) => `${r.gap}: ${r.detected}/${r.sims}`).join(" · ")}`);
  const gb = plannedGapBound(RUNS_ROWS);
  out.push("", tb(BOUND_TEXT), "", t(`Gaps ruled out at 95% (three-and-three pattern, 1,000 sets per gap): from ${gb.bound ?? "—"}; smaller gaps cannot be ruled out.`, `在 95% 水平上排除的差距（三对三模式，每个差距 1,000 组）：从 ${gb.bound ?? "—"} 起；更小的差距无法排除。`));
  out.push("", tb(PATTERN_TEXT), "", `${t("Gaps ruled out at 95% by pattern (hardest placement)", "按模式在 95% 水平上排除的差距（最难排除的位置）")}: ${PATTERN_BOUNDS.map((b) => `${tb(PATTERN_LABEL[b.pattern])}: ${t("from", "从")} ${b.bound ?? "—"}`).join(" · ")}`);
  out.push("", `<a id="next"></a>`, t("## What to test next", "## 接下来检验什么"), "", tb(NEXT_TEXT), "", ...nextTestCandidates().map((c) => `- ${tb(c.label)}, ${c.budget}: ${c.pilot.won}/${c.pilot.lost} → ${c.tested ? t(`tested: ${c.tested.won}/${c.tested.lost}, ${c.tested.pass ? "passed" : "failed"}`, `已检验：${c.tested.won}/${c.tested.lost}，${c.tested.pass ? "通过" : "未通过"}`) : c.n === null ? t("no test", "不检验") : `${c.n} ${t("seeds", "个种子")}, ${round(c.net, 1)} ${t("per 1,000", "每 1,000")}`}`));
  out.push("", `<a id="glossary"></a>`, t("## Statistics used here", "## 这里用到的统计方法"), "", ...GLOSSARY.map((g) => `- **${tb(g.term)}**: ${tb(g.def)}`));
  out.push("", `<a id="habits"></a>`, t("## Habits worth keeping", "## 值得保留的习惯"), "", ...HABITS.map((h) => `- ${tb(h)}`), "");
  return out.join("\n");
}

const OPEN_TEXT: Text = {
  en: "On 9-block towers the refitted rule's losses to the prior grow with the budget, and not only at h_FF = 7: by 450 the h_FF = 8 cell loses too, and losses begin at 9 to 11. (The split below is from the look's seeds, so it is exploratory.) Whether deferring at h_FF = 8 as well would help at large budgets is a question for a new plan and fresh seeds.",
  zh: "在 9 块积木塔上，重新拟合的规则输给先验的数量随预算增长，而且不只在 h_FF = 7：到 450 时 h_FF = 8 一格也会输，9 到 11 也开始出现损失。（下面的拆分来自观察所用的种子，所以是探索性的。）在较大预算下，是否在 h_FF = 8 也让给先验会有帮助，是需要新计划和新种子的问题。",
};

/** The exploratory pilot of deferring at h_FF 7 and 8 (seeds 36293–37292), as the run recorded it. */
const DEFER_LOOK_META = { instances: 1000, added: 103, differ: 30 };
const DEFER_TEXT: Text = {
  en: "A first look at that question, on 1,000 fresh 9-block towers: deferring at h_FF 7 and 8 against deferring at 7 alone. The wider rule came out ahead at each of the three budgets, but by only a handful of towers, and a planned test that took the pilot seriously would need about 11,000 fresh seeds. Whether that is worth it is the next decision.",
  zh: "在 1,000 座新的 9 块积木塔上对这个问题的第一次观察：在 h_FF 7 和 8 处让给先验，对比只在 7 处让给先验。更宽的规则在三个预算下都领先，但只多几座塔；一次认真对待这个预实验的计划检验大约需要 11,000 个新种子。是否值得，是下一个决定。",
};

const LOWTAIL_TEXT: Text = {
  en: "Why does deferring at h_FF = 7 fail on 7 blocks? On larger towers h_FF = 7 is in the low tail of the range, but on 7 blocks a third of towers start below it. If the mechanism follows the low end of each size's range rather than the number 7, then on 7 blocks deferring at h_FF 1 to 6 should help instead. A pilot on 1,000 fresh seeds says it does, at every budget, with one caveat: there the refitted rule is weaker than the prior to begin with.",
  zh: "为什么在 h_FF = 7 处让步在 7 块上失败？在更大的积木塔上，h_FF = 7 处于取值范围的低端尾部，但在 7 块上有三分之一的塔起点低于它。如果机制跟随每个尺寸取值范围的低端而不是数字 7，那么在 7 块上改为在 h_FF 1 到 6 处让步应该会有帮助。在 1,000 个新种子上的预实验显示确实如此，而且在每个预算下都是，只有一个保留：那里重新拟合的规则本来就比先验弱。",
};

const BOTTOM_TEXT: Text = {
  en: "The low-end test passed, but its explanation names a different set on each size. If the mechanism really followed the low end of the range, one rule with no fixed number should do: defer on the bottom fifth of each size's h_FF counts (read off the training seeds). An exploratory look on 500 fresh towers per size, with each size's tested set beside it on the same towers, says it does not.",
  zh: "低端检验通过了，但它的解释在每个尺寸上给出不同的集合。如果机制真的跟随取值范围的低端，一条没有固定数字的规则就够了：在每个尺寸 h_FF 计数的最低五分之一（按训练种子确定）让步。在每个尺寸 500 座新塔上的探索性观察（同一批塔上并列该尺寸已检验的集合）表明并非如此。",
};

const SPLIT_TEXT: Text = {
  en: "Which towers carry the 7-block gain? Splitting the pilot's towers by their starting h_FF (seeds already seen, so this only describes them) shows almost all of it at h_FF 6, a little at 5, and nearly nothing at 1 to 4.",
  zh: "7 块上的收益来自哪些塔？按起点 h_FF 拆分预实验的塔（种子已看过，所以这只是描述）显示，几乎全部收益在 h_FF 6，5 处有一点，1 到 4 几乎没有。",
};

const FITTED_TEXT: Text = {
  en: "If no fixed share works, perhaps each size's set can be fitted from data: on the training seeds 1–180, defer wherever the prior's choice beat the refitted rule's at 500. A look on 500 fresh towers per size, beside the tested sets, shows why the tested sets came from bigger looks.",
  zh: "如果没有固定比例可行，也许每个尺寸的集合可以从数据中拟合：在训练种子 1–180 上，凡是 500 下先验的选择胜过重新拟合的规则的地方都让步。在每个尺寸 500 座新塔上的观察（并列已检验的集合）说明了为什么已检验的集合来自更大的观察。",
};

const GROWTH_TEXT: Text = {
  en: "Was 180 training seeds simply too few? On 10-block towers, refitting the rule and the set on 180, 500 and 1,000 training seeds, and looking at each on the same 500 fresh towers, says more training alone does not fix it.",
  zh: "180 个训练种子只是太少了吗？在 10 块积木塔上，分别在 180、500 和 1,000 个训练种子上重新拟合规则和集合，并在同样 500 座新塔上观察，结果表明仅靠更多训练并不能解决问题。",
};

const FIXED_TEXT: Text = {
  en: "That look moved two things at once, the rule and the set. Holding the rule and prior at their tested 180-seed fit and refitting only the set, on 500 newer fresh towers, changes one factor at a time.",
  zh: "那次观察同时改变了两样东西：规则和集合。把规则和先验固定在已检验的 180 种子拟合上，只重新拟合集合，并在另外 500 座新塔上观察，就是一次只改变一个因素。",
};

const WINDOW_TEXT: Text = {
  en: "Many steps above rested on one look of 500 fresh towers. How much does such a look move? The tested set and the 180-seed fitted set, against the same rule, on six more windows of 500:",
  zh: "上面许多步骤都依据一次 500 座新塔的观察。这样的观察会变动多少？已检验的集合和 180 种子拟合的集合，对同一条规则，在另外六个各 500 座塔的窗口上：",
};

/** The page's sections after the decisions, in order: anchor id and heading. */
const STUDY_SECTIONS: { id: string; title: Text; md?: Text }[] = [
  { id: "alpha", title: { en: "How the α was spent", zh: "α 是怎样花掉的" } },
  { id: "aware", title: { en: "The budget-aware estimate", zh: "随预算规则的估计" }, md: { en: "The budget-aware estimate (not a test)", zh: "随预算规则的估计（不是检验）" } },
  { id: "open", title: { en: "An open question: other tower sizes", zh: "一个开放问题：其他积木塔尺寸" } },
  { id: "sizes", title: { en: "What the size results support", zh: "尺寸结果支持什么" } },
  { id: "ledger", title: { en: "Seed ledger", zh: "种子台账" } },
  { id: "next", title: { en: "What to test next", zh: "接下来检验什么" } },
  { id: "glossary", title: { en: "Statistics used here", zh: "这里用到的统计方法" } },
  { id: "habits", title: { en: "Habits worth keeping", zh: "值得保留的习惯" } },
];
const sectionTitle = (id: string) => STUDY_SECTIONS.find((x) => x.id === id)!;

/** The statistics the study uses: a one-line definition each, and the sections where it is used. */
export const GLOSSARY: { id: string; term: Text; def: Text; used: string[] }[] = [
  {
    id: "sign",
    term: { en: "Exact sign test", zh: "精确符号检验 (exact sign test)" },
    def: { en: "Counts only the towers where exactly one of two choices succeeded. If neither choice is better, each such tower is a fair coin flip, so the p-value is an exact binomial tail.", zh: "只统计两种选择中恰好一种成功的积木塔。如果两种选择一样好，每座这样的塔都是一次公平的抛硬币，所以 p 值是精确的二项分布尾部概率。" },
    used: ["decision-2"],
  },
  {
    id: "alpha",
    term: { en: "α, and an α budget shared by several tries", zh: "α 以及由几次尝试共享的 α 预算" },
    def: { en: "α is the false-alarm rate a test allows: its chance of passing when there is no effect. A sequence of tries can split one α in advance, so the chance that any of them passes by luck stays at α.", zh: "α 是检验允许的误报率：在没有效应时通过的概率。一个尝试序列可以事先把一份 α 分给各次尝试，这样其中任何一次碰巧通过的概率仍保持在 α。" },
    used: ["decision-3", "alpha"],
  },
  {
    id: "holm",
    term: { en: "Holm's correction", zh: "Holm 校正 (Holm's correction)" },
    def: { en: "A step-down adjustment for m tests: compare the smallest p-value with α/m, the next with α/(m − 1), and so on, stopping at the first that fails. It keeps the chance of any false pass at α.", zh: "针对 m 个检验的逐步校正：把最小的 p 值与 α/m 比较，下一个与 α/(m − 1) 比较，依此类推，在第一个不通过处停止。它把出现任何误报的概率保持在 α。" },
    used: ["alpha", "hetero"],
  },
  {
    id: "shrink",
    term: { en: "Shrinking a pilot toward one half", zh: "把预实验向一半收缩" },
    def: { en: "Adding a pseudo-count a to both wins and losses (a = 4 here) pulls a pilot's share toward ½, allowing for the winner's curse before the pilot is used to size a test.", zh: "给胜和负各加上伪计数 a（这里 a = 4），把预实验的比例拉向 ½，以便在用它确定检验规模之前考虑“赢家诅咒”。" },
    used: ["next"],
  },
  {
    id: "power",
    term: { en: "Power", zh: "功效 (power)" },
    def: { en: "The chance that a test detects an effect of a given size. Where power is low, a non-significant result says little about effects of that size.", zh: "检验发现某个大小的效应的概率。功效低时，不显著的结果对那种大小的效应说明不了多少。" },
    used: ["agree-power"],
  },
  {
    id: "wilson",
    term: { en: "Wilson interval", zh: "Wilson 区间 (Wilson interval)" },
    def: { en: "A 95% confidence interval for a proportion that stays sensible with small counts and with shares near 0 or 1.", zh: "比例的 95% 置信区间，在计数小以及比例接近 0 或 1 时仍然合理。" },
    used: ["windows", "agree"],
  },
  {
    id: "runs",
    term: { en: "Runs test", zh: "游程检验 (runs test)" },
    def: { en: "Counts the streaks in a sequence of wins and losses. Too few streaks suggest that neighbouring cases are related. The exact version assumes every order is equally likely.", zh: "统计胜负序列中的串数。串太少说明相邻的情况相互关联。精确版本假设每种顺序的可能性相同。" },
    used: ["runs"],
  },
  {
    id: "homogeneity",
    term: { en: "Test of homogeneity", zh: "同质性检验 (test of homogeneity)" },
    def: { en: "Asks whether several groups share one success rate. Pearson's χ² measures how far the groups spread; the exact p-value lists every table with the same group sizes and total, so it needs no large counts.", zh: "询问几个组是否共享同一个成功率。皮尔逊 (Pearson) χ² 衡量各组分散的程度；精确 p 值列举具有相同组大小和总数的每张表，所以不需要大的计数。" },
    used: ["hetero", "agree"],
  },
  {
    id: "bound",
    term: { en: "Gap bound", zh: "差距界限 (gap bound)" },
    def: { en: "The gaps a non-significant result rules out: those under which results as close to agreement as the real ones would happen less than 5% of the time. It holds only for the pattern of gaps it assumes.", zh: "不显著的结果所排除的差距：在这些差距下，像真实结果这样接近一致的结果出现的概率低于 5%。它只对所假设的差距模式成立。" },
    used: ["gap-bound", "patterns"],
  },
];

const HETERO_TEXT: Text = {
  en: "The windows disagree in their counts. Do they disagree more than six random samples of the same towers would? A test of homogeneity, for each set and budget:",
  zh: "各窗口的计数并不一致。它们的分歧是否超过同一种塔的六个随机样本会有的程度？对每个集合和预算做同质性检验 (homogeneity test)：",
};

const PATTERN_TEXT: Text = {
  en: "That bound assumed the settings split three and three. They could differ in other ways: one setting apart from the rest, or a drift with tower size. The same scan under each:",
  zh: "那个界限假设各设置三对三地分开。它们也可能以其他方式不同：一个设置与其余不同，或者随塔大小漂移。在每种模式下做同样的扫描：",
};

const BOUND_TEXT: Text = {
  en: "Turned around, the same simulation asks which gaps the data rule out: how close to agreement would the six tests have looked if the settings really differed?",
  zh: "反过来，同样的模拟可以问数据排除了哪些差距：如果各设置真的不同，这六次检验看起来会有多接近一致？",
};

const AGREE_POWER_TEXT: Text = {
  en: "A large p-value means something only if the test could have found a difference. How often would this check notice a real gap between the settings, at the tests' own sizes?",
  zh: "只有当检验本可能发现差异时，大的 p 值才有意义。在这些检验自身的规模上，这个检验有多大机会发现各设置之间的真实差距？",
};

const AGREE_TEXT: Text = {
  en: "The same question for the six planned tests: they ran at different sizes and budgets, so do their shares won agree?",
  zh: "对六次计划检验问同样的问题：它们在不同的尺寸和预算下进行，那么它们的获胜比例是否一致？",
};

const LOWEND_TEXT: Text = {
  en: "With 1,000 training seeds the fixed-rule set reached down to h_FF 4–7 and beat h_FF = 7 alone. Where did the extra wins come from? Split by starting h_FF on the same towers:",
  zh: "用 1,000 个训练种子时，固定规则下的集合向下延伸到 h_FF 4–7，并胜过只在 h_FF = 7 让步。多出来的胜利来自哪里？在同样的塔上按起点 h_FF 拆分：",
};

const RUNS_TEXT: Text = {
  en: "Fresh seeds are not the only assumption. Every sign test above treats each tower as a separate coin. Replaying the six planned three-way and size tests tower by tower puts their decisive towers in seed order, where streaks would show if neighbouring seeds were related.",
  zh: "新种子不是唯一的假设。上面每次符号检验都把每座塔当作一枚独立的硬币。把六次计划中的三向和尺寸检验逐塔重演，就能把决定性的塔按种子顺序排列；如果相邻种子相关，成串现象就会显现。",
};

const LEDGER_TEXT: Text = {
  en: "A planned test is only as fresh as its seeds. Every range of tower seeds the study used, by size and in the order first used: training, exploratory looks and estimates, and planned tests. A seed gives a different tower on each size, so ranges only clash within a size.",
  zh: "计划检验的新鲜程度取决于它的种子。研究用过的每一段积木塔种子，按尺寸并按首次使用的顺序列出：训练、探索性观察与估计、计划检验。同一个种子在每个尺寸上给出不同的塔，所以只有同一尺寸内的种子段才会冲突。",
};

const SIZES_TEXT: Text = {
  en: "On each size tried, deferring to the prior's first choice on one low part of the h_FF range beats that size's refitted rule at the budgets tested; each part was picked from a look on about 1,000 seeds and then given a planned test on fresh seeds. Neither size-free attempt did as well as the tested sets, so the record does not support one rule across sizes.",
  zh: "在试过的每个尺寸上，在 h_FF 取值范围的某个低段让给先验的首选，在检验过的预算下胜过该尺寸重新拟合的规则；每个低段都是从约 1,000 个种子的观察中选出，然后在新种子上做计划检验的。两次与尺寸无关的尝试都不如已检验的集合，所以记录不支持一条跨尺寸的统一规则。",
};

const NEXT_TEXT: Text = {
  en: "Every open question above could become a planned test, but each costs fresh seeds, and a small edge costs far more than a large one. Sizing each pilot the same way puts the choice in numbers.",
  zh: "上面每个开放问题都可以变成一次计划检验，但每次都要花新种子，而且小优势比大优势贵得多。用同样的方法为每个预实验确定规模，就能用数字来做选择。",
};

export const HABITS: Text[] = [
  { en: "Fix the rule before the seeds that test it, and never reuse those seeds for the same question.", zh: "在检验它的种子之前固定规则，并且永远不要为同一个问题重用这些种子。" },
  { en: "Decide how many tries a question gets, and split one α over them in advance.", zh: "事先决定一个问题有几次尝试，并把一个 α 预先分给它们。" },
  { en: "A failed try stays in the record, even after a later try passes.", zh: "失败的尝试会留在记录中，即使之后的尝试通过了。" },
  { en: "Size a test from an estimate on fresh seeds when you can; a pilot on used seeds tends to promise too much.", zh: "能用新种子上的估计确定检验规模时就用它；已用种子上的预实验往往承诺过多。" },
  { en: "A pattern found after looking is a hypothesis. Give it its own plan and its own seeds.", zh: "看过之后发现的模式是一个假设。给它自己的计划和自己的种子。" },
];

const SEQ_ZH: Record<string, string> = { "selection rule": "选择规则", "improved rule": "改进规则", "improved rule at 300": "300 下的改进规则", "three-way rule": "三向规则", "three-way rule at 325": "325 下的三向规则", "three-way rule on 9 blocks": "9 块上的三向规则", "three-way rule on 10 blocks": "10 块上的三向规则", "low-end rule on 7 blocks": "7 块上的低端规则" };

export interface AlphaGroup {
  /** the sequence's name, or the test's id when it was planned on its own */
  key: string;
  label: Text;
  shared: boolean;
  tries: { id: string; label: Text; index: number; alpha: number; pass: boolean }[];
}

/** How each planned test of the selection study spent its α: the tests on their own at 5% each, then each sequence's tries. */
export function alphaGroups(): AlphaGroup[] {
  const groups: AlphaGroup[] = [];
  for (const r of preregRows().filter((x) => x.id !== "domains")) {
    const tr = { id: r.id, label: r.label, index: r.sequence?.index ?? 1, alpha: r.alpha, pass: r.own };
    const key = r.sequence?.name ?? r.id;
    const g = groups.find((x) => x.key === key);
    if (g) g.tries.push(tr);
    else groups.push({ key, label: r.sequence ? { en: `"${r.sequence.name}"`, zh: `“${SEQ_ZH[r.sequence.name] ?? r.sequence.name} (${r.sequence.name})”` } : r.label, shared: !!r.sequence, tries: [tr] });
  }
  for (const g of groups) g.tries.sort((a, b) => a.index - b.index);
  return groups;
}

/** One bar per sequence (or test on its own), 5% wide; each try takes its α share, filled when it passed its own rule. */
export function AlphaChart() {
  const { t, tb } = useT();
  const groups = alphaGroups();
  const spent = groups.reduce((a, g) => a + g.tries.reduce((b, x) => b + x.alpha, 0), 0);
  const alone = groups.filter((g) => !g.shared).length;
  return (
    <figure className="space-y-2" data-alpha-chart={`${groups.length}|${round(100 * spent, 2)}`}>
      <figcaption className="max-w-3xl text-[13.5px]">
        {t(
          `How the ${groups.reduce((a, g) => a + g.tries.length, 0)} planned tests on this question spent their α (the test across domains asked a different question, so it is left out). Each bar is one 5% budget: the first ${alone} tests each had a whole one, while each named sequence split one over its tries in advance. A filled segment passed its own rule; an outlined one did not. In all, ${round(100 * spent, 2)}% was spent on this one question, which is why Holm over the whole record is stricter than any single plan.`,
          `${groups.reduce((a, g) => a + g.tries.length, 0)} 次针对这个问题的计划检验如何花费它们的 α（跨领域 (domains) 的检验问的是另一个问题，所以不在其中）。每条横条是一份 5% 的预算：前 ${alone} 次检验各自用了一整份，而每个命名序列事先把一份分给了它的各次尝试。实心段表示通过了自身规则；空心段表示没有通过。这个问题总共花费了 ${round(100 * spent, 2)}%，这就是为什么对整个记录做 Holm 校正比任何单个计划都严格。`,
        )}
      </figcaption>
      <ul className="space-y-2">
        {groups.map((g) => (
          <li key={g.key} className="grid items-center gap-x-3 gap-y-1 sm:grid-cols-[14rem_1fr]" data-alpha-group={g.key}>
            <span className="text-[12.5px]">
              {tb(g.label)}
              <span className="ml-1 font-mono text-[10px] text-muted">{g.shared ? t(`· ${g.tries.length} ${g.tries.length === 1 ? "try" : "tries"}`, `· ${g.tries.length} 次尝试`) : t("· on its own", "· 单独")}</span>
            </span>
            <div className="flex h-7 w-full gap-[2px]" role="list" aria-label={t(`${tb(g.label)}: α spent by each try`, `${tb(g.label)}：每次尝试花费的 α`)}>
              {g.tries.map((x) => (
                <div
                  key={x.id}
                  role="listitem"
                  className={`flex min-w-0 items-center justify-center overflow-hidden rounded-[3px] border font-mono text-[10.5px] ${x.pass ? "border-accent bg-accent/25 text-fg" : "border-warn text-warn"}`}
                  style={{ flexBasis: `${(100 * x.alpha) / 0.05}%` }}
                  title={t(`${x.label.en}: α = ${round(100 * x.alpha, 2)}%, ${x.pass ? "passed" : "failed"}`, `${x.label.zh}：α = ${round(100 * x.alpha, 2)}%，${x.pass ? "通过" : "未通过"}`)}
                  data-alpha-seg={`${x.id}:${x.alpha}:${x.pass ? "pass" : "fail"}`}
                >
                  <span className="truncate px-1">
                    {x.pass ? "✓" : "✗"} {round(100 * x.alpha, 2)}%
                  </span>
                </div>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </figure>
  );
}

export const VERDICT: Record<ReturnType<typeof rowVerdict>, Text> = {
  passes: { en: "passes", zh: "通过" },
  fails: { en: "fails", zh: "未通过" },
  stopped: { en: "stopped for an effect", zh: "因效应而停止" },
  exploratory: { en: "exploratory, not a test", zh: "探索性，不是检验" },
  check: { en: "a check, no plan", zh: "检查，无计划" },
  estimate: { en: "an estimate, not a test", zh: "估计，不是检验" },
};

/** A link to the study questions whose latest answer was wrong, read from saved progress. */
export function ReviewMissed() {
  const records = useProgress((s) => s.questions);
  return <ReviewMissedView records={records} />;
}

export function ReviewMissedView({ records }: { records: Record<string, Pick<QuestionRecord, "lastCorrect">> }) {
  const { t } = useT();
  const n = missedStudyQuestions(records).length;
  return (
    <p className="text-[13px] print:hidden" data-study-missed={n}>
      {n === 0 ? (
        <span className="text-muted">{t("No study questions missed at your latest answers.", "在你最近的作答中，没有答错的研究题。")}</span>
      ) : (
        <Link href={practiceHref("missed")} className="text-accent hover:underline" data-study-missed-link>
          {t(`Review the ${n} study question${n === 1 ? "" : "s"} you missed →`, `复习你答错的 ${n} 道研究题 →`)}
        </Link>
      )}
    </p>
  );
}

/** A link to the Exam Lab questions that quote one section, with how they stand in saved progress; nothing when no question does. */
export function PracticeLink({ section }: { section: string }) {
  const records = useProgress((s) => s.questions);
  return <PracticeLinkView section={section} records={records} />;
}

export function PracticeLinkView({ section, records }: { section: string; records: Record<string, Pick<QuestionRecord, "lastCorrect">> }) {
  const { t } = useT();
  const { n, tried, right } = sectionScore(section, records);
  if (n === 0) return null;
  return (
    <p className="text-[12.5px] print:hidden">
      <Link href={practiceHref(section)} className="text-accent hover:underline" data-study-practice={section}>
        {t(`Practise this section (${n} question${n === 1 ? "" : "s"}) →`, `练习这一节（${n} 道题）→`)}
      </Link>
      <span className="ml-2 text-muted" data-study-practice-score={`${right}/${tried}/${n}`}>
        {tried === 0 ? t("not tried yet", "尚未作答") : t(`your latest answers: ${right} of ${n} right`, `你最近的作答：${n} 道中答对 ${right} 道`)}
      </span>
    </p>
  );
}

export function StudyPage() {
  const { t, tb, lang } = useT();
  const decisions = studyDecisions();
  const anchorLabel = (a: string) => {
    const m = /^decision-(\d+)$/.exec(a);
    if (m) return `${m[1]}. ${tb(decisions[Number(m[1]) - 1].title)}`;
    const sec = STUDY_SECTIONS.find((x) => x.id === a);
    if (sec) return tb(sec.title);
    return SECTION_LABEL[a] ? tb(SECTION_LABEL[a]) : a;
  };
  const planned = decisions.flatMap((d) => d.rows).filter((r) => r.kind === "preregistered" || r.kind === "sequential");
  const passed = planned.filter((r) => rowVerdict(r) === "passes" || rowVerdict(r) === "stopped").length;
  return (
    <article className="space-y-6" data-study-page={`${decisions.length}|${planned.length}|${passed}`}>
      <ModuleHeader
        kicker={t("IV · Research · Exploratory sandbox", "IV · 研究 · 探索性沙盒")}
        title={t("How the selection study was run", "选择研究是怎样进行的")}
        subtitle={t("One question, asked carefully: on larger towers with a tight budget, can a one-split rule pick a better first planner than the portfolio's prior? Here are the decisions that shaped the answer, in the order they were made.", "一个被仔细提出的问题：在预算紧张的较大积木塔上，一条单切分规则能否比组合的先验选出更好的第一个规划器？下面是塑造这个答案的各个决定，按做出的顺序排列。")}
      />
      <Callout kind="speculative" title={t("Exploratory research sandbox", "探索性研究沙盒")}>
        {t(
          `Every number below is computed by the browser simulations in the Meta-Reasoning Lab and pinned by a unit test. The towers, planners and budgets are the lab's own constructions, so the results describe this sandbox, not planning in general. Of the ${planned.length} planned tests here, ${passed} passed their own rule.`,
          `下面每个数字都由元推理实验室中的浏览器模拟计算，并由单元测试固定。积木塔、规划器和预算都是实验室自己的构造，所以结果描述的是这个沙盒，而不是一般的规划。这里的 ${planned.length} 次计划检验中，有 ${passed} 次通过了自己的规则。`,
        )}
      </Callout>
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <button className={buttonClass} data-study-md={lang} onClick={() => download(`selection-study${lang === "zh" ? ".zh" : ""}.md`, studyMarkdown(t), "text/markdown")}>
          ⤓ {t("Download this page as Markdown", "下载本页 (Markdown)")}
        </button>
        <Link href="/meta-reasoning/study/summary" className="font-mono text-[11.5px] text-accent underline" data-study-summary-link>
          {t("The study on one page →", "一页纸看这项研究 →")}
        </Link>
      </div>
      <p className="max-w-3xl text-[14px] text-muted">
        {t(
          "In each table, rescued counts towers the rule's choice solved within the budget and the prior's did not; lost counts the reverse. Towers both solve, or both miss, say nothing about which choice is better, so the exact sign test uses only these two counts. Rows marked exploratory or estimate are not tests: they sized or suggested the tests after them.",
          "每张表中，挽救 (rescued) 计的是规则的选择在预算内解出、而先验的选择没有解出的积木塔；损失 (lost) 计的是相反的情况。两者都解出或都没解出的塔不能说明哪个选择更好，所以精确符号检验 (exact sign test) 只用这两个计数。标为探索性或估计的行不是检验：它们为之后的检验确定规模或提出想法。",
        )}
      </p>
      <nav className="rounded-[3px] border border-line p-3 print:hidden" aria-label={t("Contents", "目录")} data-study-toc={decisions.length + STUDY_SECTIONS.length}>
        <p className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Contents", "目录")}</p>
        <ol className="mt-1 grid gap-x-6 gap-y-0.5 text-[13px] sm:grid-cols-2">
          {decisions.map((d, i) => (
            <li key={d.id}>
              <a href={`#decision-${i + 1}`} className="hover:text-accent hover:underline">
                <span className="mr-1 font-mono text-[11px] text-muted">{i + 1}.</span>
                {tb(d.title)}
              </a>
            </li>
          ))}
          {STUDY_SECTIONS.map((x) => (
            <li key={x.id}>
              <a href={`#${x.id}`} className="hover:text-accent hover:underline">
                <span className="mr-1 font-mono text-[11px] text-muted">·</span>
                {tb(x.title)}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <ReviewMissed />
      <ol className="space-y-6">
        {decisions.map((d, i) => (
          <li key={d.id} id={`decision-${i + 1}`} className="scroll-mt-20 space-y-2 border-l border-line pl-4" data-study-decision={d.id}>
            <h2 className="font-serif text-xl text-fg">
              <span className="mr-2 font-mono text-[12px] text-muted">{i + 1}.</span>
              {tb(d.title)}
            </h2>
            <dl className="grid gap-x-3 gap-y-1 text-[13.5px] sm:grid-cols-[8rem_1fr]">
              <dt className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("What we knew", "已知")}</dt>
              <dd>{tb(d.knew)}</dd>
              <dt className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Decision", "决定")}</dt>
              <dd>{tb(d.decided)}</dd>
            </dl>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[12.5px] sm:min-w-[34rem]">
                <thead>
                  <tr className="border-b border-line text-left font-mono text-[10px] uppercase tracking-widest text-muted">
                    <th className="py-1 pr-2 font-normal">{t("Run", "运行")}</th>
                    <th className="py-1 pr-2 text-right font-normal">{t("Rescued", "挽救")}</th>
                    <th className="py-1 pr-2 text-right font-normal">{t("Lost", "损失")}</th>
                    <th className="py-1 pr-2 text-right font-normal">p</th>
                    <th className="py-1 pr-2 text-right font-normal normal-case">α</th>
                    <th className="hidden py-1 font-normal sm:table-cell">{t("Verdict", "结论")}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.rows.map((r) => {
                    const v = rowVerdict(r);
                    const p = signTestP(r.rescued, r.lost);
                    return (
                      <tr key={r.id} className="border-b border-line/50 align-baseline" data-study-row={r.id} data-verdict={v} data-counts={`${r.rescued}/${r.lost}`}>
                        <td className="py-1 pr-2">
                          {tb(r.label)}
                          <span className={`block font-mono text-[11px] sm:hidden ${v === "passes" ? "text-accent" : v === "fails" ? "text-warn" : "text-muted"}`} data-study-verdict-phone>
                            {tb(VERDICT[v])}
                          </span>
                        </td>
                        <td className="py-1 pr-2 text-right font-mono">{r.rescued}</td>
                        <td className="py-1 pr-2 text-right font-mono">{r.lost}</td>
                        <td className="whitespace-nowrap py-1 pr-2 text-right font-mono">{r.kind === "preregistered" ? (p < 0.0001 ? "< 0.0001" : round(p, 4)) : "—"}</td>
                        <td className="py-1 pr-2 text-right font-mono">{r.alpha !== undefined ? `${round(100 * r.alpha, 2)}%` : "—"}</td>
                        <td className={`hidden py-1 font-mono text-[11px] sm:table-cell ${v === "passes" ? "text-accent" : v === "fails" ? "text-warn" : "text-muted"}`}>{tb(VERDICT[v])}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-[13.5px]">
              <span className="mr-2 font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("What we learned", "学到了什么")}</span>
              {tb(d.learned)}
            </p>
            <PracticeLink section={`decision-${i + 1}`} />
          </li>
        ))}
      </ol>
      <section className="scroll-mt-20 space-y-2" id="alpha" data-study-alpha>
        <h2 className="font-serif text-xl text-fg">{t("How the α was spent", "α 是怎样花掉的")}</h2>
        <AlphaChart />
        <PracticeLink section="alpha" />
      </section>
      <section className="scroll-mt-20 space-y-2" id="aware" data-study-aware>
        <h2 className="font-serif text-xl text-fg">{t("The budget-aware estimate", "随预算规则的估计")}</h2>
        <p className="max-w-3xl text-[13.5px]">
          {t(
            "The budget-aware rule (the improved rule up to 300, the three-way rule above) against the prior and against the improved rule at each budget, estimated on one fresh set of seeds (not a test). Above 300 it gains only a few towers over the improved rule, because the two rules choose differently on so few.",
            "随预算规则（300 及以下用改进规则，以上用三向规则）在每个预算下对先验和对改进规则的比较，在一组新种子上估计（不是检验）。在 300 以上它比改进规则只多赢几座塔，因为两条规则只在很少的塔上选择不同。",
          )}
        </p>
        <AwareTable rows={AWARE_ROWS} />
        <PracticeLink section="aware" />
      </section>
      <section className="scroll-mt-20 space-y-2" id="open" data-study-open>
        <h2 className="font-serif text-xl text-fg">{t("An open question: other tower sizes", "一个开放问题：其他积木塔尺寸")}</h2>
        <p className="max-w-3xl text-[13.5px]">{tb(OPEN_TEXT)}</p>
        <SizeByFFView byFF={SIZE_LOOK_BYFF} />
        <p className="max-w-3xl text-[13.5px]">{tb(DEFER_TEXT)}</p>
        <DeferLookView rows={DEFER_LOOK_ROWS} wide={[7, 8]} narrow={[7]} differ={DEFER_LOOK_META.differ} added={DEFER_LOOK_META.added} instances={DEFER_LOOK_META.instances} />
        <h3 className="pt-2 font-serif text-lg text-fg">{t("Other sizes", "其他尺寸")}</h3>
        <SizesComparedView />
        <FFPositionView />
        <p className="max-w-3xl text-[13.5px]">{tb(LOWTAIL_TEXT)}</p>
        <LowTailView rows={LOWTAIL_ROWS} {...LOWTAIL_META} />
        <p className="max-w-3xl text-[13.5px]">{tb(SPLIT_TEXT)}</p>
        <LowTailSplitView />
        <p className="max-w-3xl scroll-mt-20 text-[13.5px]" id="bottom">{tb(BOTTOM_TEXT)}</p>
        <BottomShareView looks={BOTTOM_LOOK_ROWS} />
        <PracticeLink section="bottom" />
        <p className="max-w-3xl scroll-mt-20 text-[13.5px]" id="fitted">{tb(FITTED_TEXT)}</p>
        <BottomShareView looks={FITTED_LOOK_ROWS} kind="fitted" />
        <PracticeLink section="fitted" />
        <p className="max-w-3xl scroll-mt-20 text-[13.5px]" id="growth">{tb(GROWTH_TEXT)}</p>
        <GrowthView rows={GROWTH_ROWS} />
        <PracticeLink section="growth" />
        <p className="max-w-3xl text-[13.5px]">{tb(FIXED_TEXT)}</p>
        <div data-study-fixed>
          <GrowthView rows={FIXED_RULE_ROWS} />
        </div>
        <p className="max-w-3xl text-[13.5px]">{tb(LOWEND_TEXT)}</p>
        <LowEndSplitView />
        <p className="max-w-3xl scroll-mt-20 text-[13.5px]" id="windows">{tb(WINDOW_TEXT)}</p>
        <WindowSpreadView rows={WINDOW_ROWS} />
        <WindowIntervalsView rows={WINDOW_ROWS} />
        <PracticeLink section="windows" />
        <p className="max-w-3xl scroll-mt-20 text-[13.5px]" id="hetero">{tb(HETERO_TEXT)}</p>
        <WindowHeterogeneityView rows={WINDOW_ROWS} />
        <PracticeLink section="hetero" />
      </section>
      <section className="scroll-mt-20 space-y-2" id="sizes" data-study-sizes>
        <h2 className="font-serif text-xl text-fg">{t("What the size results support", "尺寸结果支持什么")}</h2>
        <SizesSummaryView />
        <PracticeLink section="sizes" />
      </section>
      <section className="scroll-mt-20 space-y-2" id="ledger" data-study-ledger>
        <h2 className="font-serif text-xl text-fg">{t("Seed ledger", "种子台账")}</h2>
        <p className="max-w-3xl text-[13.5px]">{tb(LEDGER_TEXT)}</p>
        <SeedLedgerView />
        <p className="max-w-3xl scroll-mt-20 text-[13.5px]" id="runs">{tb(RUNS_TEXT)}</p>
        <RunsView rows={RUNS_ROWS} />
        <PracticeLink section="runs" />
        <p className="max-w-3xl scroll-mt-20 text-[13.5px]" id="agree">{tb(AGREE_TEXT)}</p>
        <PlannedAgreementView rows={RUNS_ROWS} />
        <PracticeLink section="agree" />
        <p className="max-w-3xl scroll-mt-20 text-[13.5px]" id="agree-power">{tb(AGREE_POWER_TEXT)}</p>
        <AgreePowerView rows={agreePowerRows(RUNS_ROWS, AGREE_POWER_DETECTED)} sizes={agreeInputs(RUNS_ROWS).sizes} />
        <PracticeLink section="agree-power" />
        <p className="max-w-3xl scroll-mt-20 text-[13.5px]" id="gap-bound">{tb(BOUND_TEXT)}</p>
        <GapBoundView bound={plannedGapBound(RUNS_ROWS)} />
        <PracticeLink section="gap-bound" />
        <p className="max-w-3xl scroll-mt-20 text-[13.5px]" id="patterns">{tb(PATTERN_TEXT)}</p>
        <PatternBoundsView rows={RUNS_ROWS} bounds={PATTERN_BOUNDS} />
        <PracticeLink section="patterns" />
      </section>
      <section className="scroll-mt-20 space-y-2" id="next" data-study-next>
        <h2 className="font-serif text-xl text-fg">{t("What to test next", "接下来检验什么")}</h2>
        <p className="max-w-3xl text-[13.5px]">{tb(NEXT_TEXT)}</p>
        <NextTestView />
        <PracticeLink section="next" />
      </section>
      <section className="scroll-mt-20 space-y-2" id="glossary" data-study-glossary={GLOSSARY.length}>
        <h2 className="font-serif text-xl text-fg">{tb(sectionTitle("glossary").title)}</h2>
        <dl className="max-w-3xl space-y-2 text-[13.5px]">
          {GLOSSARY.map((g) => (
            <div key={g.id} id={`term-${g.id}`} className="scroll-mt-20" data-glossary-term={g.id}>
              <dt className="font-medium text-fg">{tb(g.term)}</dt>
              <dd>
                {tb(g.def)}{" "}
                <span className="text-muted">
                  {t("Used in", "用于")}:{" "}
                  {g.used.map((a, i) => (
                    <span key={a}>
                      {i > 0 && (lang === "zh" ? "、" : ", ")}
                      <a href={`#${a}`} className="text-accent hover:underline">
                        {anchorLabel(a)}
                      </a>
                    </span>
                  ))}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="scroll-mt-20 space-y-2" id="habits">
        <h2 className="font-serif text-xl text-fg">{tb(sectionTitle("habits").title)}</h2>
        <ul className="max-w-3xl list-disc space-y-1 pl-5 text-[13.5px]">
          {HABITS.map((h) => (
            <li key={h.en}>{tb(h)}</li>
          ))}
        </ul>
      </section>
      <p className="text-[13.5px]">
        <Link href="/meta-reasoning#experiment" className="font-mono text-accent underline-offset-2 hover:underline">
          {t("← Rerun any of these in the Meta-Reasoning Lab", "← 在元推理实验室中重新运行其中任何一项")}
        </Link>
      </p>
    </article>
  );
}
