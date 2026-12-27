import { holmAdjust } from "@/lib/statistics/power";
export { holmAdjust };
import { signTestP } from "@/lib/algorithms/portfolio";
import { sequenceHolm } from "@/lib/persistence/prereg";

/**
 * The record of the meta-lab's portfolio experiments: every question asked so far, what the instances we tried
 * showed, and whether it held up on new seeds or other domains. Each entry names the data attribute of the block
 * where it can be rerun. These are observations on the lab's generated domains, not general claims.
 */
export type FindingVerdict = "gain" | "weak" | "none" | "loss";
export type FindingReplication = "yes" | "partly" | "no" | "untried";
export interface Finding {
  id: string;
  /** data attribute of the block that reruns it, e.g. "data-regime" */
  block: string;
  question: { en: string; zh: string };
  result: { en: string; zh: string };
  verdict: FindingVerdict;
  replication: FindingReplication;
  /** rows that report a paired sign test: rescues, losses, and whether the rule was fixed before the test seeds were seen */
  test?: { rescued: number; lost: number; preregistered: boolean };
}

export const FINDINGS: Finding[] = [
  {
    id: "portfolio",
    block: "data-portfolio",
    question: { en: "Does a meta-controller beat a fixed search and round-robin on one budget?", zh: "在同一预算下，元控制器能胜过固定搜索和轮转吗？" },
    result: { en: "Round-robin solves as many instances with less work; with costly evaluation the meta-controller solves fewer than h_FF alone.", zh: "轮转以更少的工作解出同样多的实例；评估昂贵时，元控制器解出的比单用 h_FF 还少。" },
    verdict: "loss",
    replication: "untried",
  },
  {
    id: "prior",
    block: "data-priorrep",
    question: { en: "Does a prior that depends on the instance (per-bin) beat one global prior?", zh: "依赖实例的先验（分箱）能胜过一个全局先验吗？" },
    result: { en: "A small saving on towers seeds 1–90 (−2.5 ± 2.1) that vanished on fresh seeds (−0.4 ± 0.6); on the robot and road both priors choose identically.", zh: "在积木塔种子 1–90 上有小幅节省（−2.5 ± 2.1），在新种子上消失（−0.4 ± 0.6）；在机器人和道路上两种先验选择完全相同。" },
    verdict: "weak",
    replication: "no",
  },
  {
    id: "features",
    block: "data-priorscreen",
    question: { en: "Would another starting feature change which search runs first?", zh: "换一个起始特征会改变先运行哪个搜索吗？" },
    result: { en: "Almost never: the screen found no cell where a different feature changes the first search in a way that pays.", zh: "几乎不会：筛查没有找到任何格，其中换特征以划算的方式改变了第一个搜索。" },
    verdict: "none",
    replication: "yes",
  },
  {
    id: "switchpoint",
    block: "data-switchpoint",
    question: { en: "Is a fixed switch point, with no meta-level evaluation, better than the learned controller?", zh: "不做元层评估的固定切换点比学习控制器更好吗？" },
    result: { en: "Clearly cheaper on all four cells, and the point chosen is almost always never: the gain comes from dropping the meta level.", zh: "在全部四个格上都明确更便宜，而选出的切换点几乎总是从不：收益来自去掉元层。" },
    verdict: "gain",
    replication: "yes",
  },
  {
    id: "metasweep",
    block: "data-metasweep",
    question: { en: "Would cheaper or rarer evaluation let the meta level pay?", zh: "更便宜或更少的评估能让元层划算吗？" },
    result: { en: "No: even with free evaluation it never clearly beats never switching; the loss comes from the switches themselves.", zh: "不能：即使评估免费，它也从未明确胜过永不切换；损失来自切换本身。" },
    verdict: "none",
    replication: "yes",
  },
  {
    id: "margin",
    block: "data-margin",
    question: { en: "Would switching only for a clearly cheaper alternative help?", zh: "只在替代方案明显更便宜时才切换会有帮助吗？" },
    result: { en: "No margin helps: 348 of 352 switches follow stagnation, which no margin stops.", zh: "没有任何阈值有帮助：352 次切换中有 348 次发生在停滞之后，阈值拦不住。" },
    verdict: "none",
    replication: "yes",
  },
  {
    id: "stagnation",
    block: "data-stagnation",
    question: { en: "Would waiting longer before writing a search off help?", zh: "在放弃一个搜索前等得更久会有帮助吗？" },
    result: { en: "It cuts road's loss (+131.8 to +73.6) but no threshold beats never switching.", zh: "它减少了道路上的损失（+131.8 降到 +73.6），但没有任何阈值胜过永不切换。" },
    verdict: "none",
    replication: "yes",
  },
  {
    id: "combined",
    block: "data-combined",
    question: { en: "Do both fixes together make the controller pay?", zh: "两个修正一起能让控制器划算吗？" },
    result: { en: "They bring it level with never switching on the towers and robot but road still loses: the best meta level is one that is nearly switched off.", zh: "它们让积木塔和机器人上与永不切换持平，但道路仍然输：最好的元层是几乎关掉的元层。" },
    verdict: "none",
    replication: "yes",
  },
  {
    id: "estimate",
    block: "data-estimate",
    question: { en: "Would a smoother estimate of remaining cost avoid bad switches?", zh: "更平滑的剩余代价估计能避免糟糕的切换吗？" },
    result: { en: "With enough smoothing it never switches at all, and loses exactly its evaluation cost.", zh: "平滑足够时它根本不切换，损失的恰好是它的评估代价。" },
    verdict: "none",
    replication: "yes",
  },
  {
    id: "split",
    block: "data-split",
    question: { en: "Is sharing effort between two searches better than switching?", zh: "在两个搜索之间分配努力比切换更好吗？" },
    result: { en: "Clearly dearer on every cell, even with free evaluation and switching; on road it fails 74 instances never switching solves.", zh: "在每个格上都明确更贵，即使评估和切换免费；在道路上它失败了 74 个永不切换能解出的实例。" },
    verdict: "loss",
    replication: "yes",
  },
  {
    id: "regime",
    block: "data-regime",
    question: { en: "Is there any budget and size where the meta level pays?", zh: "是否存在某个预算和规模，使元层划算？" },
    result: { en: "None of 12 cells: even where the first search fails 38 of 90 times, switching rescues 1 and loses 11.", zh: "12 个格中一个也没有：即使第一个搜索在 90 次中失败 38 次，切换也只救回 1 个、丢掉 11 个。" },
    verdict: "none",
    replication: "yes",
  },
  {
    id: "member",
    block: "data-regime",
    question: { en: "Would a different third member do better than any controller?", zh: "换一个第三成员会比任何控制器做得更好吗？" },
    result: { en: "Greedy search on h_add never fails in any cell: a better member did what no meta-level controller did.", zh: "h_add 贪心搜索在任何格中都不失败：一个更好的成员做到了任何元层控制器都没做到的事。" },
    verdict: "gain",
    replication: "yes",
  },
  {
    id: "oracle",
    block: "data-regime-oracle",
    question: { en: "How much could a perfect, free meta level have won?", zh: "一个完美、免费的元层最多能赢多少？" },
    result: { en: "Little: 26 of 1,080 instances to rescue and under 11% to save except in one cell. The nulls are mostly a ceiling effect.", zh: "很少：1,080 个实例中只有 26 个可挽救，除一个格外节省不到 11%。零结果主要是天花板效应。" },
    verdict: "none",
    replication: "yes",
  },
  {
    id: "select",
    block: "data-select",
    question: { en: "Does choosing one search at the start, from the start state, beat the prior's choice?", zh: "根据起始状态在起点选定一个搜索，能胜过先验的选择吗？" },
    result: { en: "10 rescued and none lost on larger towers at 250 (seeds 1–90), but only 4 against 2 on fresh seeds and 7 against 0 pooled over 180.", zh: "在预算 250 的较大积木塔上救回 10 个、一个不丢（种子 1–90），但新种子上只有 4 对 2，合并 180 个种子为 7 对 0。" },
    verdict: "weak",
    replication: "partly",
    test: { rescued: 10, lost: 0, preregistered: false },
  },
  {
    id: "prereg",
    block: "data-select-prereg",
    question: { en: "Does the selection rule hold in a pre-registered test on fresh seeds?", zh: "选择规则在新种子上的预注册检验中站得住吗？" },
    result: { en: "The right direction (6 rescued, 1 lost) but not clear (p = 0.125): a small effect at most.", zh: "方向对（救回 6 个、丢 1 个）但不明确（p = 0.125）：至多是个小效应。" },
    verdict: "weak",
    replication: "partly",
    test: { rescued: 6, lost: 1, preregistered: true },
  },
  {
    id: "fallback",
    block: "data-select-fallback",
    question: { en: "Does a timed fallback fix selection's extra failures?", zh: "定时回退能修正选择多出的失败吗？" },
    result: { en: "No switch point beats selection alone: the budget spent before a switch is thrown away.", zh: "没有任何切换点胜过单纯选择：切换前花掉的预算被扔掉了。" },
    verdict: "loss",
    replication: "untried",
  },
  {
    id: "splitstart",
    block: "data-select-split",
    question: { en: "Does splitting effort from the start avoid that waste?", zh: "从起点就分配努力能避免这种浪费吗？" },
    result: { en: "At 1,000 a 10% split never failed (0 of 180) but spent more on average; at 250 every split lost. Insurance, not a free gain.", zh: "在 1,000 下分 10% 从未失败（180 个中 0 个），但平均花得更多；在 250 下每种分配都输。是保险，不是免费的收益。" },
    verdict: "weak",
    replication: "untried",
  },
  {
    id: "powered",
    block: "data-select-powered",
    question: { en: "Does the selection rule pass a pre-registered test of the size the power analysis asked for (420 fresh seeds)?", zh: "选择规则能通过按功效分析要求的规模（420 个新种子）做的预注册检验吗？" },
    result: { en: "Yes, narrowly: 14 rescued against 3 lost on seeds 361–780 (p ≈ 0.013), a net 11 of 420 on larger towers at budget 250; the spend interval includes zero. A 600-seed replication on seeds 781–1380 went the same way but missed (16 against 6, p ≈ 0.052).", zh: "是的，但很窄：在种子 361–780 上救回 14 个、丢 3 个（p ≈ 0.013），在预算 250 的较大积木塔上 420 个中净多 11 个；花费区间包含零。在种子 781–1380 上 600 个种子的复现方向相同但没有达到（16 对 6，p ≈ 0.052）。" },
    verdict: "gain",
    replication: "partly",
    test: { rescued: 14, lost: 3, preregistered: true },
  },
  {
    id: "achieved",
    block: "data-select-achieved",
    question: { en: "How likely was the powered design to come out clear, counting the noise in the 180-seed pilot it was sized from?", zh: "计入用来确定规模的 180 种子预实验的噪声，这个足够功效的设计得出明确结果的可能性有多大？" },
    result: { en: "With the pilot's 6-and-1 rates as the truth, redrawing the pilot and re-sizing the test each time, it passed in 60.8% of 1,000 simulated studies, not the planned 81%; 9.1% of pilots planned no test. Larger pilots help slowly (74.0% at 360 seeds, 79.1% at 1,440). The clear result on seeds 361–780 was the likelier outcome, not a sure one.", zh: "把预实验 6 和 1 的比率当作真值，每次重抽预实验并重新确定检验规模，在 1,000 次模拟研究中通过 60.8%，而不是计划的 81%；9.1% 的预实验没有计划检验。更大的预实验帮助很慢（360 个种子时 74.0%，1,440 个时 79.1%）。种子 361–780 上的明确结果是更可能的结局，而非必然。" },
    verdict: "weak",
    replication: "untried",
  },
  {
    id: "replan",
    block: "data-select-replan",
    question: { en: "How large should a replication of the powered selection test be, and how much does the answer rest on discounting the selected result?", zh: "足够功效选择检验的复现应该多大？答案在多大程度上取决于对被选出结果的折扣？" },
    result: { en: "Sized for 80% from both pre-registered tests pooled (20 rescues, 4 losses in 600 seeds) it needs 470 seeds and achieves 73.9%; planned for 90% (600 seeds) it achieves 83.9%. Under the pool shrunk toward no effect (Beta(4, 4)) 470 seeds give only 51.3% and the estimate asks for 850. The size rests on how much one discounts a selected result, which is a choice, not a finding.", zh: "由两次预注册检验合并（600 个种子中挽救 20、丢 4）按 80% 确定规模需要 470 个种子，实际功效 73.9%；按 90% 计划（600 个种子）实际功效 83.9%。在向无效应收缩的合并（Beta(4, 4)）下，470 个种子只有 51.3%，该估计要求 850 个。规模取决于对被选出结果打多少折扣，这是一个选择，而不是一个发现。" },
    verdict: "weak",
    replication: "untried",
  },
  {
    id: "replication",
    block: "data-select-replication",
    question: { en: "Does the saved 600-seed replication of the powered selection test come out clear on fresh seeds 781–1380?", zh: "保存的 600 个种子的足够功效选择检验复现，在新种子 781–1380 上能得出明确结果吗？" },
    result: { en: "No, narrowly: 16 rescued against 6 lost (p ≈ 0.052), so by its locked decision rule the replication failed. The rescue share (0.727) is below the pooled 0.833 the plan was sized from and close to the pool shrunk with a = 6, as the winner's-curse guard warned.", zh: "没有，差一点：挽救 16 个、丢 6 个（p ≈ 0.052），所以按锁定的决策规则复现失败。挽救比例（0.727）低于计划所依据的合并比例 0.833，接近以 a = 6 收缩的合并，正如赢家诅咒防范所提醒的。" },
    verdict: "weak",
    replication: "no",
    test: { rescued: 16, lost: 6, preregistered: true },
  },
  {
    id: "nextrep",
    block: "data-select-next",
    question: { en: "After the failed replication, how large should the next one be, and would a sequential test save seeds?", zh: "复现失败之后，下一次应该多大？序贯检验能节省种子吗？" },
    result: { en: "From all three pre-registered tests (36 rescues, 10 losses in 1,200 seeds) shrunk with a = 4, a fixed sign test needs 950 seeds for 80% power. A sequential test capped at the 37 disagreements the fixed test expects passes 77.7% of the time and runs 459 seeds on average, but 6.7% of runs end undecided and count as failures. Pooled as a description, the three tests give a rescue share of 0.77 (95% credible interval 0.64 to 0.88).", zh: "由全部三次预注册检验（1,200 个种子中挽救 36、丢 10）以 a = 4 收缩，固定符号检验需要 950 个种子才有 80% 功效。上限为固定检验预期看到的 37 次分歧的序贯检验有 77.7% 的时候通过，平均运行 459 个种子，但 6.7% 的运行以未决定结束，算作失败。作为描述合并时，三次检验给出挽救比例 0.77（95% 可信区间 0.64 到 0.88）。" },
    verdict: "weak",
    replication: "untried",
  },
  {
    id: "seqrep",
    block: "data-select-seqrep",
    question: { en: "Does a locked sequential replication, run from seed 1381 after the failed fixed one, stop for an effect?", zh: "在固定复现失败之后，从种子 1381 开始运行的锁定序贯复现会因效应而停止吗？" },
    result: { en: "Yes: 8 rescues and no losses in a row on seeds 1381–1532 (152 seeds) cross Wald's upper bound, so by its rule it supports the effect. The share at the stop overstates the effect, and it is a second try after a failure (roughly 6% false alarm over both tries), so the rule's record of pre-registered tests is mixed: two clear, one too small, one narrowly failed.", zh: "是的：种子 1381–1532（152 个种子）上连续 8 次挽救、0 次损失越过了 Wald 上界，所以按其规则支持这个效应。停止时的比例高估了效应，而且这是失败之后的第二次尝试（两次合起来误报约 6%），所以规则的预注册检验记录好坏参半：两次明确，一次太小，一次差一点失败。" },
    verdict: "gain",
    replication: "partly",
  },
  {
    id: "sequence",
    block: "data-select-sequence",
    question: { en: "What did the four pre-registered tower tests of the rule spend of the false-alarm budget, taken as one sequence of tries?", zh: "把规则的四次预注册积木塔检验看作一个尝试序列，它们花掉了多少误报预算？" },
    result: { en: "Each kept its own 5% rule, but the chance that some try passes when nothing works grew to 10.9% after four tries. With a one-way 2.5% split evenly over them from the start, none would pass: the powered test's p = 0.0127 just misses its 1.25% share, and the sequential test stopped before it could cross the stricter bound. The number of tries belongs in the plan.", zh: "每次都守住了自身的 5% 规则，但在什么都无效时某次尝试通过的机会在四次之后增长到 10.9%。如果从一开始就把单方向 2.5% 平均分给它们，没有一次能通过：足够功效检验的 p = 0.0127 刚好没达到它 1.25% 的份额，序贯检验在越过更严格的界值之前就停止了。尝试的次数应写进计划。" },
    verdict: "none",
    replication: "untried",
  },
  {
    id: "fifth",
    block: "data-select-fifth",
    question: { en: "Does a fifth try, registered as the first of three sharing a fresh 5% budget (front-loaded, so α = 2.5%), pass on 1,120 fresh seeds?", zh: "第五次尝试注册为共享一份新 5% 预算的三次尝试中的第一次（前重分配，所以 α = 2.5%），它在 1,120 个新种子上能通过吗？" },
    result: { en: "Yes: 48 rescues against 21 losses on seeds 1533–2652, p ≈ 0.0016, below its 2.5% share; it would also pass had 5% been split evenly over all five tries from the start (1% each). The share (0.70) is below the first estimates, as the shrunken plan expected. A small effect of choosing once at the start, at this one budget, now has a test planned as part of a sequence behind it.", zh: "能：在种子 1533–2652 上挽救 48、丢 21，p ≈ 0.0016，低于它 2.5% 的份额；即使从一开始就把 5% 平均分给全部五次尝试（每次 1%）它也会通过。比例（0.70）低于最初的估计，正如收缩后的计划所预期的。在起点选择一次带来的小效应，在这一个预算下，现在有了一次作为序列一部分计划的检验作支撑。" },
    verdict: "gain",
    replication: "yes",
    test: { rescued: 48, lost: 21, preregistered: true },
  },
  {
    id: "try2",
    block: "data-select-try2",
    question: { en: "Does the effect reach budget 300? Try 2 of the same planned sequence, at its 1.25% share, on 2,540 fresh seeds sized from a pilot at 300.", zh: "效应能延伸到预算 300 吗？同一计划序列的第 2 次尝试，按其 1.25% 的份额，在由预算 300 下预实验确定的 2,540 个新种子上运行。" },
    result: { en: "Yes: 85 rescues against 32 losses on seeds 2653–5192, p ≈ 0.000001, far below its 1.25% share; weighted Holm within the sequence keeps both tries. The share (0.73) matches the shrunken pilot. The effect reaches at least 300, though by 375 the boundary test found no clear effect; where it ends between them is not known.", zh: "能：在种子 2653–5192 上挽救 85、丢 32，p ≈ 0.000001，远低于它 1.25% 的份额；序列内的加权 Holm 校正保留两次尝试。比例（0.73）与收缩后的预实验一致。效应至少延伸到 300，但到 375 时边界检验没有发现明确效应；它在两者之间何处结束尚不清楚。" },
    verdict: "gain",
    replication: "untried",
    test: { rescued: 85, lost: 32, preregistered: true },
  },
  {
    id: "try3",
    block: "data-select-try3",
    question: { en: "Does moving h_FF = 6 to the other side of the rule's split help? Try 3, the last 1.25% of the planned sequence, on 1,120 fresh seeds, testing a pattern first seen in the fifth try's losses.", zh: "把 h_FF = 6 移到规则切分的另一侧有帮助吗？第 3 次尝试，计划序列的最后 1.25%，在 1,120 个新种子上检验最初在第五次尝试的损失中看到的模式。" },
    result: { en: "Yes: on seeds 5193–6312 the two rules pick differently on 100 instances; only the variant's choice solves 30 and only the original's 7, p ≈ 0.0002, below its 1.25% share. Weighted Holm within the sequence keeps all three tries. The pattern was found by looking at the fifth try's losses, so its pilot (28 against 4 on those same seeds) was exploratory; this test on fresh seeds is what counts. The variant was fixed at budget 250 only.", zh: "有：在种子 5193–6312 上，两条规则在 100 个实例上选择不同；只有变体的选择能解出的有 30 个，只有原规则的有 7 个，p ≈ 0.0002，低于它 1.25% 的份额。序列内的加权 Holm 校正保留全部三次尝试。这个模式是查看第五次尝试的损失时发现的，所以它的预实验（在同样那些种子上 28 对 4）是探索性的；在新种子上的这次检验才算数。变体只在预算 250 下固定。" },
    verdict: "gain",
    replication: "untried",
    test: { rescued: 30, lost: 7, preregistered: true },
  },
  {
    id: "improved",
    block: "data-select-improved",
    question: { en: "Does the improved rule (split at 6.5) beat the prior's first choice? Try 1 of a new planned sequence of two (front-loaded, α = 2.5%), on 260 fresh seeds sized from its counts on try 3's seeds.", zh: "改进规则（切分点 6.5）胜过先验的第一选择吗？新计划序列两次尝试中的第 1 次（前重分配，α = 2.5%），在由第 3 次尝试种子上的计数确定的 260 个新种子上运行。" },
    result: { en: "Yes: on seeds 7313–7572 only the improved rule's choice solves 18 instances and only the prior's none, p ≈ 0.00001, below its 2.5% share. The pilot (67 against 6) came from the seeds try 3 used, so the plan was sized on seeds already seen; the test itself is fresh. 260 seeds is a small sample, and the share at a perfect 18 against 0 overstates the effect.", zh: "能：在种子 7313–7572 上，只有改进规则的选择能解出的有 18 个，只有先验的为 0 个，p ≈ 0.00001，低于它 2.5% 的份额。预实验（67 对 6）来自第 3 次尝试用过的种子，所以计划是在已见过的种子上确定规模的；检验本身是新的。260 个种子是小样本，18 对 0 的完美比例高估了效应。" },
    verdict: "gain",
    replication: "untried",
    test: { rescued: 18, lost: 0, preregistered: true },
  },
  {
    id: "improved2",
    block: "data-select-improved2",
    question: { en: "Does the improved rule's edge over the prior reach budget 300? Try 2 of its sequence (the last 2.5%), on 270 fresh seeds sized from a pilot at 300 on the curve's seeds.", zh: "改进规则对先验的优势能延伸到预算 300 吗？它的序列的第 2 次尝试（最后的 2.5%），在由曲线种子上预算 300 的预实验确定的 270 个新种子上运行。" },
    result: { en: "Not by its rule: on seeds 7573–7842 the improved rule rescued 11 and lost 3, p ≈ 0.057, above its 2.5% share. The direction held, but the share (0.79) came out below the 0.88 the plan was sized for from the pilot (56 against 4, on seeds already used), and 270 seeds are too few for a share near 0.8. The sequence is spent, so the question stays open.", zh: "按其规则没有：在种子 7573–7842 上，改进规则挽救 11、丢 3，p ≈ 0.057，高于它 2.5% 的份额。方向保持了，但比例（0.79）低于计划依据预实验（56 对 4，在已用过的种子上）得出的 0.88，而对于接近 0.8 的比例，270 个种子太少。序列已用完，所以这个问题仍未解决。" },
    verdict: "weak",
    replication: "untried",
    test: { rescued: 11, lost: 3, preregistered: true },
  },
  {
    id: "improved3",
    block: "data-select-improved3",
    question: { en: "Asked again with a new planned budget: does the improved rule's edge over the prior reach budget 300? Try 1 of two (front-loaded, α = 2.5%), on 350 fresh seeds sized from the improved curve's 300 row.", zh: "用一份新的计划预算再问一次：改进规则对先验的优势能延伸到预算 300 吗？两次尝试中的第 1 次（前重分配，α = 2.5%），在由改进规则曲线 300 一行确定的 350 个新种子上运行。" },
    result: { en: "Yes: on seeds 10843–11192 the improved rule rescued 18 and lost 2 at budget 300, p ≈ 0.0004, below its 2.5% share. Unlike the failed try before it, this plan was sized from an estimate on fresh seeds (54 against 7, shrunk to 0.84), and the share it found (0.9) is close to that. The earlier failure still stands as a result; this is a new question with its own budget, and 2.5% of it is left.", zh: "能：在种子 10843–11192 上，改进规则在预算 300 下挽救 18、丢 2，p ≈ 0.0004，低于它 2.5% 的份额。与之前那次失败的尝试不同，这份计划由新种子上的估计（54 对 7，收缩为 0.84）确定规模，而它得到的比例（0.9）与之接近。先前的失败仍作为结果保留；这是一个有自己预算的新问题，还剩 2.5%。" },
    verdict: "gain",
    replication: "untried",
    test: { rescued: 18, lost: 2, preregistered: true },
  },
  {
    id: "improved4",
    block: "data-select-improved4",
    question: { en: "Does the improved rule's edge over the prior reach budget 350? Try 2 of the second budget (its last 2.5%), on 400 fresh seeds sized from the improved curve's 350 row.", zh: "改进规则对先验的优势能延伸到预算 350 吗？第二份预算的第 2 次尝试（最后的 2.5%），在由改进规则曲线 350 一行确定的 400 个新种子上运行。" },
    result: { en: "Yes: on seeds 11193–11592 the improved rule rescued 18 and lost 2 at budget 350, p ≈ 0.0004, below its 2.5% share; weighted Holm over the two tries keeps both. Its plan came from an estimate on fresh seeds (57 against 11, shrunk to 0.80), and the share it found (0.9) is higher than that. The budget is spent. The original rule's boundary test found no clear effect at 375, so the improved rule's edge reaches further than the original's did, on these generated towers.", zh: "能：在种子 11193–11592 上，改进规则在预算 350 下挽救 18、丢 2，p ≈ 0.0004，低于它 2.5% 的份额；对两次尝试做加权 Holm 校正后两者都保留。它的计划来自新种子上的估计（57 对 11，收缩为 0.80），而它得到的比例（0.9）比这更高。预算已用完。原规则的边界检验在 375 下没有发现明确效应，所以在这些生成的积木塔上，改进规则的优势比原规则延伸得更远。" },
    verdict: "gain",
    replication: "untried",
    test: { rescued: 18, lost: 2, preregistered: true },
  },
  {
    id: "threeway",
    block: "data-select-threeway",
    question: { en: "Does deferring to the prior's first choice at h_FF = 7 beat the improved rule at budget 350? Try 1 of a new planned sequence of two (α = 2.5%), on 6,050 fresh seeds sized from both curves' h_FF = 7 cells.", zh: "在 h_FF = 7 处听从先验的第一选择，能在预算 350 下胜过改进规则吗？新计划序列两次尝试中的第 1 次（α = 2.5%），在由两条曲线的 h_FF = 7 一格确定的 6,050 个新种子上运行。" },
    result: { en: "Yes at 350: on seeds 11593–17642 the two rules choose differently on 98 towers; only the three-way rule's choice solves 30 and only the improved rule's 6, p ≈ 0.00007, below its 2.5% share. The idea came from a cell picked after seeing the curves, and its pilot (14 against 3) was read from those same seeds; this test on fresh seeds is what counts. It was asked at 350 only: on the original curve's seeds at 250 the same change loses 3 against 9, so it is a rule for the larger budget, not a better rule everywhere.", zh: "在 350 下能：在种子 11593–17642 上，两条规则在 98 个积木塔上选择不同；只有三向规则的选择能解出的有 30 个，只有改进规则的有 6 个，p ≈ 0.00007，低于它 2.5% 的份额。这个想法来自看到曲线后挑出的一格，它的预实验（14 对 3）也读自同样那些种子；在新种子上的这次检验才算数。它只在 350 下检验：在原规则曲线的种子上，同样的改动在 250 下是 3 对 9 的损失，所以它是较大预算下的规则，而不是处处更好的规则。" },
    verdict: "gain",
    replication: "untried",
    test: { rescued: 30, lost: 6, preregistered: true },
  },
  {
    id: "threeway2",
    block: "data-select-threeway2",
    question: { en: "Does the three-way rule also beat the improved rule at budget 375? Try 2 of 2, the sequence's last 2.5%, on 4,300 fresh seeds sized from both curves' h_FF = 7 cells at 375.", zh: "三向规则在预算 375 下也胜过改进规则吗？两次中的第 2 次，序列最后的 2.5%，在由两条曲线 375 下 h_FF = 7 一格确定的 4,300 个新种子上运行。" },
    result: { en: "Yes at 375 too: on seeds 17643–21942 the two rules choose differently on 68 towers; only the three-way rule's choice solves 19 and only the improved rule's 3, p ≈ 0.0009, below its 2.5% share. Both tries pass, and the sequence is spent. At 250 the change would still lose, so it supports deferring at h_FF = 7 only at the larger budgets.", zh: "在 375 下也能：在种子 17643–21942 上，两条规则在 68 个积木塔上选择不同；只有三向规则的选择能解出的有 19 个，只有改进规则的有 3 个，p ≈ 0.0009，低于它 2.5% 的份额。两次尝试都通过，这个序列已用完。在 250 下这个改动仍会输，所以它只支持在较大预算下于 h_FF = 7 处让给先验。" },
    verdict: "gain",
    replication: "untried",
    test: { rescued: 19, lost: 3, preregistered: true },
  },
  {
    id: "threeway325",
    block: "data-select-threeway325",
    question: { en: "Does the three-way rule beat the improved rule at budget 325, where the budget-aware rule first switches to it? A one-try sequence at 5%, on 8,950 fresh seeds sized from the budget-aware estimate's 325 row.", zh: "在随预算规则首次换用三向规则的预算 325 下，三向规则胜过改进规则吗？一个只有一次尝试、α = 5% 的序列，在由随预算规则估计中 325 一行确定的 8,950 个新种子上运行。" },
    result: { en: "Yes: on seeds 23943–32892 the two rules choose differently on 141 towers; only the three-way rule's choice solves 31 and only the improved rule's 12, p ≈ 0.005, below 5%. The share (0.72) is close to what the plan was sized for. With 350 and 375 already passed, the switch above 300 now has a planned test at every budget the budget-aware rule uses it.", zh: "能：在种子 23943–32892 上，两条规则在 141 个积木塔上选择不同；只有三向规则的选择能解出的有 31 个，只有改进规则的有 12 个，p ≈ 0.005，低于 5%。比例 (0.72) 接近计划所依据的值。加上已通过的 350 和 375，300 以上的切换在随预算规则用到它的每个预算下都有了计划检验。" },
    verdict: "gain",
    replication: "untried",
    test: { rescued: 31, lost: 12, preregistered: true },
  },
  {
    id: "size450",
    block: "data-select-size450",
    question: { en: "On 9-block towers, does deferring to the prior at h_FF = 7 beat the rule refitted for that size, at budget 450? A one-try sequence at 5%, on 2,400 fresh seeds sized from the exploratory look's 450 row (12 against 1, shrunk with a = 4).", zh: "在 9 块积木塔上，在 h_FF = 7 处让给先验，能在预算 450 下胜过为该尺寸重新拟合的规则吗？一个只有一次尝试、α = 5% 的序列，在由探索性观察 450 一行（12 对 1，以 a = 4 收缩）确定的 2,400 个新种子上运行。" },
    result: { en: "Yes: on seeds 33893–36292 the two rules choose differently on 107 towers; only the three-way rule's choice solves 33 and only the refitted rule's 6, p < 0.0001. The idea found on 8-block towers carries over to 9 blocks at a large budget. The look's split by h_FF also shows the losses spreading to h_FF = 8 as the budget grows, so h_FF = 7 may not be the only cell worth deferring on larger towers.", zh: "能：在种子 33893–36292 上，两条规则在 107 个积木塔上选择不同；只有三向规则的选择能解出的有 33 个，只有重新拟合的规则的有 6 个，p < 0.0001。在 8 块积木塔上发现的想法，在较大预算下推广到了 9 块。观察按 h_FF 的拆分还显示，随着预算增大，损失扩散到 h_FF = 8，所以在较大的塔上，h_FF = 7 可能不是唯一值得让给先验的一格。" },
    verdict: "gain",
    replication: "untried",
    test: { rescued: 33, lost: 6, preregistered: true },
  },
  {
    id: "size10",
    block: "data-select-size10",
    question: { en: "On 10-block towers, where the refitted rule splits on a different feature (gap), does deferring to the prior at h_FF = 7 beat it at budget 500? A one-try sequence at 5%, on 2,200 fresh seeds: the cheapest question in the cost-benefit view, sized from the look's 500 row (15 against 3, shrunk with a = 4).", zh: "在 10 块积木塔上，重新拟合的规则按另一个特征（差距 (gap)）切分，在 h_FF = 7 处让给先验能在预算 500 下胜过它吗？一个只有一次尝试、α = 5% 的序列，在 2,200 个新种子上：成本收益视图中最便宜的问题，由观察 500 一行（15 对 3，以 a = 4 收缩）确定规模。" },
    result: { en: "Yes: on seeds 39293–41492 the two rules choose differently on 65 towers; only the three-way rule's choice solves 25 and only the refitted rule's 6, p ≈ 0.0009. Deferring at h_FF = 7 helps on 10 blocks too, even though the rule it overrides has a different form. On 7 blocks, where h_FF = 7 is a common start, the look found it losing at every budget, so the claim stays limited to the sizes tested.", zh: "能：在种子 39293–41492 上，两条规则在 65 座塔上选择不同；只有三向规则的选择能解出 25 座，只有重新拟合的规则的 6 座，p ≈ 0.0009。在 h_FF = 7 处让步在 10 块上也有帮助，尽管它所覆盖的规则形式不同。在 h_FF = 7 是常见起点的 7 块上，观察发现它在每个预算下都输，所以结论仍限于检验过的尺寸。" },
    verdict: "gain",
    replication: "untried",
    test: { rescued: 25, lost: 6, preregistered: true },
  },
  {
    id: "lowtail7",
    block: "data-select-lowtail7",
    question: { en: "On 7-block towers, does deferring to the prior on that size's low end (h_FF 1 to 6) beat the refitted rule at budget 300? The explanation came from asking why deferring at h_FF = 7 failed there, and an exploratory pilot agreed. A one-try sequence at 5%, on 1,450 fresh seeds sized from the pilot's 300 row (17 against 2, shrunk with a = 4).", zh: "在 7 块积木塔上，在该尺寸的低端（h_FF 1 到 6）让给先验，能在预算 300 下胜过重新拟合的规则吗？这个解释来自追问在 h_FF = 7 处让步为什么在那里失败，一次探索性预实验与之一致。一个只有一次尝试、α = 5% 的序列，在由预实验 300 一行（17 对 2，以 a = 4 收缩）确定的 1,450 个新种子上运行。" },
    result: { en: "Yes: on seeds 42493–43942 the two rules choose differently on 180 towers; only the low-end rule's choice solves 15 and only the refitted rule's 3, p ≈ 0.008. So on 7 blocks the turn is real but sits lower, where the low tail of that size's range is. The share (0.83) is close to the pilot's. One caveat carries over from the pilot: on these seeds the refitted rule loses to the prior overall (14 against 17), so part of the gain is handing a third of the towers back to the prior.", zh: "能：在种子 42493–43942 上，两条规则在 180 座塔上选择不同；只有低端规则的选择能解出 15 座，只有重新拟合的规则的 3 座，p ≈ 0.008。所以在 7 块上这个转折是真实的，只是位置更低，位于该尺寸取值范围的低端尾部。比例 (0.83) 接近预实验。预实验的一个提醒仍然成立：在这些种子上，重新拟合的规则总体上输给先验（14 对 17），所以一部分收益来自把三分之一的塔交还给先验。" },
    verdict: "gain",
    replication: "untried",
    test: { rescued: 15, lost: 3, preregistered: true },
  },
  {
    id: "boundary",
    block: "data-select-boundary",
    question: { en: "At what budget does the selection effect end?", zh: "选择效应在什么预算下结束？" },
    result: { en: "Right after 250: on the same 420 seeds the fixed rule rescues 7 against 4 at 375, 8 against 4 at 500 and 3 against 3 at 1,000. The effect lives only where the budget is tight.", zh: "紧接 250 之后：在同样 420 个种子上，固定规则在 375 下挽救 7 对 4，在 500 下 8 对 4，在 1,000 下 3 对 3。效应只存在于预算紧张的地方。" },
    verdict: "none",
    replication: "untried",
  },
  {
    id: "domains",
    block: "data-select-domains",
    question: { en: "Does the same kind of rule, fitted per domain, help on the robot and road delivery at the tight budget?", zh: "同类规则按领域拟合后，在预算紧张时对机器人和道路配送有帮助吗？" },
    result: { en: "Robot: nothing to rescue, every instance is solved at 250. Road: 27 rescued, 0 lost (p < 0.001), but the rule is a constant (always goal count) beating the prior's first choice where 92% of instances fail either way.", zh: "机器人：没有可挽救的，250 下每个实例都能解出。道路：挽救 27 个、丢 0 个（p < 0.001），但规则是常数（总是 goal count），在两种做法都有 92% 实例失败的情况下胜过先验的第一选择。" },
    verdict: "weak",
    replication: "untried",
    test: { rescued: 27, lost: 0, preregistered: true },
  },
  {
    id: "road",
    block: "data-select-road",
    question: { en: "On road delivery, can a prior that prices failures, or a rule that really splits, match always goal count?", zh: "在道路配送上，给失败定价的先验或真正切分的规则，能赶上总是 goal count 吗？" },
    result: { en: "No: pricing failures narrows the gap only from 27 to 23 lost instances, and the best splitting rule solves 0 more and 1 fewer. No other member solves an instance goal count fails, so there is nothing to select.", zh: "不能：给失败定价只把差距从丢 27 个缩小到 23 个，最佳切分规则多解 0 个、少解 1 个。没有其他成员能解出 goal count 失败的实例，所以没有可选择的。" },
    verdict: "none",
    replication: "untried",
  },
  {
    id: "reconsider",
    block: "data-select-reconsider",
    question: { en: "Does reconsidering during search add anything to choosing once at the start?", zh: "在搜索中重新考虑，能给起点处的一次选择增加什么吗？" },
    result: { en: "At 250 it rescues 3 and loses 50 (+17.3 spend per instance); at 1,000 it rescues 34 and loses 22 (p ≈ 0.14) while spending about 41 more per instance.", zh: "在 250 下挽救 3 个、丢 50 个（每实例多花 17.3）；在 1,000 下挽救 34 个、丢 22 个（p ≈ 0.14），每实例多花约 41。" },
    verdict: "loss",
    replication: "untried",
  },
];

/**
 * The same record for the planning lab: CDCL decision, phase, decay and restart settings, and merge-and-shrink
 * shrink rules. Reads are literals read by unit propagation and conflict analysis; expansions are A* expansions.
 */
export const PLANNING_FINDINGS: Finding[] = [
  {
    id: "phase",
    block: "data-cdclchoice",
    question: { en: "Does phase saving make CDCL cheaper?", zh: "相位保存（phase saving）能让 CDCL 更便宜吗？" },
    result: { en: "On 20 random 3-SAT formulas it reads 2,569,175 literals against 2,809,009; on the two-handed robot without restarts it reads more (711,992 against 571,737).", zh: "在 20 个随机 3-SAT 公式上读取 2,569,175 个文字，对比 2,809,009；在不重启的双手机器人上读得更多（711,992 对 571,737）。" },
    verdict: "weak",
    replication: "partly",
  },
  {
    id: "phasescope",
    block: "data-cdclchoice",
    question: { en: "Are saved phases of fact variables or of action variables the costly ones?", zh: "代价高的是事实变量还是动作变量的保存相位？" },
    result: { en: "Fact phases: with restarts, action phases alone read fewer than none on the robot (269,214 against 289,599) while fact phases read 419,466; Key and Door shows the same pattern.", zh: "是事实相位：带重启时，在机器人上仅保存动作相位比不保存读得更少（269,214 对 289,599），而事实相位读 419,466；Key and Door 也是同样的模式。" },
    verdict: "weak",
    replication: "partly",
  },
  {
    id: "rephase",
    block: "data-cdclchoice",
    question: { en: "Does rephasing at restarts (to all-true, the best trail or a WalkSAT result) help?", zh: "在重启时 rephasing（重设为全真、最佳轨迹或 WalkSAT 结果）有帮助吗？" },
    result: { en: "No: on the robot every target reads more than plain phase saving (best trail 384,409, walk 407,055 against 362,967), and the walk also loses on the random batch.", zh: "没有：在机器人上每种目标都比普通相位保存读得多（最佳轨迹 384,409、walk 407,055，对比 362,967），walk 在随机批次上也输。" },
    verdict: "none",
    replication: "yes",
  },
  {
    id: "reuse",
    block: "data-cdclchoice",
    question: { en: "Do partial restarts (keeping the active decision levels) save work?", zh: "部分重启（保留活跃的决策层）能省工作吗？" },
    result: { en: "A few per cent either way: robot 299,442 against 289,599 without phase saving and 356,234 against 362,967 with it; random batch +2.8% and +1.6%.", zh: "上下几个百分点：机器人无相位保存 299,442 对 289,599，有相位保存 356,234 对 362,967；随机批次 +2.8% 和 +1.6%。" },
    verdict: "none",
    replication: "yes",
  },
  {
    id: "recent",
    block: "data-cdclchoice",
    question: { en: "Does saving phases only for recently bumped action variables beat action-only phase saving?", zh: "只为最近被提升的动作变量保存相位，能胜过仅动作相位保存吗？" },
    result: { en: "Never, on five encodings with and without restarts: the 64-conflict window matches it and the 8-conflict window matches or loses (robot with restarts 293,436 against 269,214).", zh: "从不，在五种编码上、带或不带重启都是如此：64 次冲突窗口与之持平，8 次冲突窗口持平或更差（带重启的机器人 293,436 对 269,214）。" },
    verdict: "none",
    replication: "yes",
  },
  {
    id: "decayprobe",
    block: "data-cdclchoice",
    question: { en: "Can a short probe pick the VSIDS decay per formula?", zh: "一个短探测能为每个公式选 VSIDS 衰减吗？" },
    result: { en: "It reads 1.7 to 4 times as much as the fixed 0.95 everywhere we tried (robot 888,043 against 289,599), while the best decay in hindsight saves at most about a quarter.", zh: "在我们试过的所有地方，它读取的是固定 0.95 的 1.7 到 4 倍（机器人 888,043 对 289,599），而事后最佳衰减至多省约四分之一。" },
    verdict: "loss",
    replication: "yes",
  },
  {
    id: "decayrace",
    block: "data-cdclchoice",
    question: { en: "Does racing the four decays side by side pay?", zh: "让四种衰减并行竞赛划算吗？" },
    result: { en: "It costs 3.4 to 4 times the fixed 0.95 (robot 1,063,882 against 289,599): a race of k settings pays k times the fastest, and these decays are within a factor of about 1.6.", zh: "代价是固定 0.95 的 3.4 到 4 倍（机器人 1,063,882 对 289,599）：k 个设置的竞赛要付最快者的 k 倍，而这些衰减彼此相差约 1.6 倍以内。" },
    verdict: "loss",
    replication: "yes",
  },
  {
    id: "adaptive",
    block: "data-cdclchoice",
    question: { en: "Do adaptive (LBD-based) restarts beat a fixed Luby schedule?", zh: "自适应（基于 LBD）重启能胜过固定的 Luby 计划吗？" },
    result: { en: "The usual rule hardly restarts (robot 583,322 against 261,015 for Luby × 16); an eager version is cheapest on seeds 1–20 but ranks 8th of 14 on seeds 21–40.", zh: "常用规则几乎不重启（机器人 583,322，对比 Luby × 16 的 261,015）；激进版本在种子 1–20 上最便宜，但在种子 21–40 上排 14 个中的第 8。" },
    verdict: "none",
    replication: "no",
  },
  {
    id: "restartci",
    block: "data-restartci",
    question: { en: "Which restart settings differ reliably from the default on 100 random formulas?", zh: "在 100 个随机公式上，哪些重启设置与默认设置有可靠差异？" },
    result: { en: "Only Luby × 16 with phase saving is reliably cheaper (× 0.836, interval 0.711–0.972); the two settings that hardly restart are reliably dearer; ten cannot be told apart.", zh: "只有带相位保存的 Luby × 16 可靠地更便宜（× 0.836，区间 0.711–0.972）；两个几乎不重启的设置可靠地更贵；其余十个无法区分。" },
    verdict: "gain",
    replication: "partly",
  },
  {
    id: "planrestart",
    block: "data-planrestart",
    question: { en: "Does that restart setting carry over to planning problems solved as SAT?", zh: "这个重启设置能迁移到作为 SAT 求解的规划问题上吗？" },
    result: { en: "Only on the robot (× 0.918 and × 0.904); it is reliably dearer on the towers (× 1.089) and road (× 1.26). It depends on the problem's structure.", zh: "只在机器人上（× 0.918 和 × 0.904）；在积木塔（× 1.089）和道路（× 1.26）上可靠地更贵。它取决于问题的结构。" },
    verdict: "weak",
    replication: "partly",
  },
  {
    id: "planselect",
    block: "data-planselect",
    question: { en: "Does picking a CDCL setting per problem family beat one global pick?", zh: "按问题族选 CDCL 设置能胜过一个全局选择吗？" },
    result: { en: "With 15 training instances only the robot with 4 balls is reliably cheaper (× 0.905); with 30 both robot families are (× 0.921, × 0.909), while the global pick becomes dearer on road (× 1.19).", zh: "用 15 个训练实例时只有 4 球机器人可靠地更便宜（× 0.905）；用 30 个时两个机器人族都是（× 0.921、× 0.909），而全局选择在道路上变得更贵（× 1.19）。" },
    verdict: "weak",
    replication: "partly",
  },
  {
    id: "planpowered",
    block: "data-planpowered",
    question: { en: "Does the per-family CDCL pick on the robot survive a pre-registered test of the size a power analysis asks for?", zh: "机器人上按类别的 CDCL 选择，能经受住功效分析所要求规模的预注册检验吗？" },
    result: { en: "Yes: the pilot (× 0.909 on instances 31–60) asked for 25 fresh instances, and on 61–85 the pick read × 0.928 (0.88–0.97). With 3 balls the pilot (× 0.921) asked for 16, and on 61–76 it read × 0.939 (0.90–0.98). It wins on only 15 of 25 and 10 of 16 instances, so the saving is in the average, not in most instances.", zh: "能：预实验（实例 31–60 上 × 0.909）要求 25 个新实例，在 61–85 上这个选择读取 × 0.928（0.88–0.97）。3 个球时预实验（× 0.921）要求 16 个，在 61–76 上读取 × 0.939（0.90–0.98）。它只在 25 个中的 15 个、16 个中的 10 个实例上获胜，所以节省体现在平均值上，而不是多数实例上。" },
    verdict: "gain",
    replication: "yes",
  },
  {
    id: "plansequential",
    block: "data-plansequential",
    question: { en: "Does the CDCL pick on the robot win on most instances, not only on average (a sequential sign test with the pilot's win share)?", zh: "机器人上的 CDCL 选择是否在多数实例上获胜，而不只是平均更省（用预实验胜率做序贯符号检验）？" },
    result: { en: "Yes: with 4 balls the SPRT (p₁ = 0.6) stopped for a majority after 47 instances (33 wins, 14 losses); with 3 balls (p₁ = 0.67) after 39 (27 to 12). The fixed sign tests on 25 and 16 instances were too small for this question.", zh: "是：4 个球时 SPRT（p₁ = 0.6）在 47 个实例后因多数而停止（胜 33 负 14）；3 个球时（p₁ = 0.67）在 39 个后停止（27 比 12）。25 个和 16 个实例上的固定符号检验对这个问题来说太小。" },
    verdict: "gain",
    replication: "yes",
  },
  {
    id: "planinferior",
    block: "data-planinferior",
    question: { en: "Could the robot's CDCL setting be used on every problem, at most 10% or 20% dearer than the default (a non-inferiority test sized from a pilot, on fresh instances from 301)?", zh: "机器人上的 CDCL 设置能否用于所有问题，且至多比默认贵 10% 或 20%（由预实验确定规模的非劣效检验，在从 301 开始的新实例上）？" },
    result: { en: "Not at 10%: the towers stayed unclear on 59 instances (× 1.053, up to 1.13), the road was out of reach from its pilot (× 1.13), and even the robot with 4 balls came out unclear on 10 instances (× 0.967, up to 1.11) despite 95% planned power. At 20% the towers (× 1.009 on 10) and the robot with 4 balls pass, but the road does not: its pilot said × 1.13 and 197 fresh instances said × 1.215 (1.17–1.26).", zh: "10% 时不行：积木塔在 59 个实例上仍不明确（× 1.053，上端 1.13），道路从预实验看不可达（× 1.13），甚至 4 球机器人在 10 个实例上也不明确（× 0.967，上端 1.11），尽管计划功效为 95%。20% 时积木塔（10 个实例上 × 1.009）和 4 球机器人通过，但道路不行：预实验说 × 1.13，197 个新实例说 × 1.215（1.17–1.26）。" },
    verdict: "weak",
    replication: "untried",
  },
  {
    id: "planreestimate",
    block: "data-planreestimate",
    question: { en: "If the pilot misjudged the spread, does re-measuring it halfway through the non-inferiority test (keeping the pilot's effect) change the verdict, and does the interim look cost error control?", zh: "如果预实验错估了离散，在非劣效检验进行到一半时重新测量离散（保持预实验的效果）会改变结论吗？中期查看会损害错误率控制吗？" },
    result: { en: "Two of three verdicts changed: the towers at 10% (interim SD 0.34 against the pilot's 0.166, so 59 grew to 200) went from unclear to non-inferior (× 1.001), and the robot with 4 balls, also at 10%, from unclear to non-inferior on 20 instances; the road at 20% stayed unclear on 200. In 8,000 synthetic studies with the truth known, false passes at the margin were 15/591 fixed and 12/591 re-estimated, so the look did not inflate the error; with no true difference both plans passed only 71–74%, short of the planned 80%.", zh: "三个结论中有两个改变：10% 下的积木塔（中期标准差 0.34，预实验为 0.166，所以 59 增至 200）从不明确变为非劣（× 1.001），同为 10% 的 4 球机器人在 20 个实例上从不明确变为非劣；20% 下的道路在 200 个实例上仍不明确。在 8,000 次真相已知的合成研究中，界值处的错误通过为固定 15/591、重估 12/591，所以中期查看没有抬高错误率；没有真实差异时两种计划都只通过 71–74%，达不到计划的 80%。" },
    verdict: "weak",
    replication: "untried",
  },
  {
    id: "pilotsize",
    block: "data-pilot-check",
    question: { en: "Why does a non-inferiority test sized for 80% power from a 30-instance pilot pass less often than planned, and does a larger pilot close the gap (synthetic log ratios, truth known)?", zh: "为什么根据 30 实例预实验按 80% 功效确定规模的非劣效检验，通过率低于计划？更大的预实验能缩小差距吗（合成对数比率，真相已知）？" },
    result: { en: "With no true difference the fixed plan passed 70.9% of tested studies with a 30-instance pilot, 75.0% with 60 and 77.2% with 90, on the same seeds: the plan inherits the pilot's noise, and a pilot that happened to look good plans too small a test. Larger pilots also screen out more studies at the margin (229, 95 and 52 of 1,500 ran a test), and counted over every study false passes stayed at most 0.4%. Even 90 pilot instances left the plan short of 80%.", zh: "没有真实差异时，在相同种子上，固定计划在被检验的研究中的通过率：30 实例预实验为 70.9%，60 实例为 75.0%，90 实例为 77.2%：计划继承了预实验的噪声，碰巧看起来好的预实验会计划出过小的检验。在界值处更大的预实验也筛掉更多研究（1,500 次中分别有 229、95 和 52 次进行了检验），按所有研究计算错误通过至多 0.4%。即使 90 个预实验实例，计划仍达不到 80%。" },
    verdict: "weak",
    replication: "untried",
  },
  {
    id: "labels",
    block: "data-mas-league",
    question: { en: "Can merge-and-shrink reduce labels only on the steps that shrink?", zh: "合并收缩（merge-and-shrink）能只在收缩的步骤上做标签约简吗？" },
    result: { en: "On 10 robot instances at N = 64 it keeps the 37.6 expansions of reducing at every step with a third less label work (20,284 against 29,936 transitions read).", zh: "在 N = 64 的 10 个机器人实例上，它保持了每步都约简时的 37.6 次扩展，而标签工作少三分之一（读取 20,284 对 29,936 条转移）。" },
    verdict: "gain",
    replication: "untried",
  },
  {
    id: "shrinkcheck",
    block: "data-mas-league",
    question: { en: "Can a rule per merge step (share forced together, spread, one- or two-step check) tell when bisimulation beats goal distance?", zh: "每个合并步骤的规则（被迫合并的比例、spread、一步或两步检查）能判断何时 bisimulation 胜过目标距离吗？" },
    result: { en: "Partly: the spread rule wins on the robot at N = 4 (98.2 against 122.4) and the one-step check repairs N = 9, but road delivery at N = 4 stays worse (95.0 against 86.6) even two merges ahead.", zh: "部分可以：spread 规则在 N = 4 的机器人上获胜（98.2 对 122.4），一步检查修复了 N = 9，但 N = 4 的道路配送即使看两次合并也仍更差（95.0 对 86.6）。" },
    verdict: "weak",
    replication: "no",
  },
  {
    id: "search",
    block: "data-mas-league",
    question: { en: "Does searching over the first four shrink choices find a better abstraction?", zh: "在前四次收缩选择上搜索能找到更好的抽象吗？" },
    result: { en: "Scored by mean h it misses (road N = 4: 95.0); scored by A* on sampled sub-problems it finds it (84.7, towers 85.8 against 110.8) but costs thousands of expansions, paying only after 12 to 45 reuses.", zh: "用平均 h 打分会错过（道路 N = 4：95.0）；用采样子问题上的 A* 打分能找到（84.7，积木塔 85.8 对 110.8），但要花数千次扩展，复用 12 到 45 次后才划算。" },
    verdict: "weak",
    replication: "partly",
  },
  {
    id: "vote",
    block: "data-mas-vote",
    question: { en: "Does one shrink plan voted on three instances work on held-out and larger instances?", zh: "在三个实例上投票得到的一个收缩计划，在留出实例和更大实例上有效吗？" },
    result: { en: "Towers N = 4: 58.6 against 87.1 for goal distance, and 710.7 against 899.4 on 6-block towers; robot 72.6 against 87.9, and 299.7 against 352.3 with 5 balls.", zh: "积木塔 N = 4：58.6，对比目标距离的 87.1，6 块积木塔上 710.7 对 899.4；机器人 72.6 对 87.9，5 球时 299.7 对 352.3。" },
    verdict: "gain",
    replication: "yes",
  },
  {
    id: "votesize",
    block: "data-mas-vote-size",
    question: { en: "Are more voters safer?", zh: "投票者越多越安全吗？" },
    result: { en: "No: one voter gives the same plan as five on the towers and robot at N = 4 and 9 for a fourteenth of the scoring, and five voters raise the robot at N = 64 from 29.6 to 46.2.", zh: "不是：在 N = 4 和 9 的积木塔和机器人上，一个投票者给出与五个相同的计划，打分成本只有十四分之一；五个投票者把 N = 64 的机器人从 29.6 提高到 46.2。" },
    verdict: "none",
    replication: "yes",
  },
  {
    id: "weighted",
    block: "data-mas-vote-size",
    question: { en: "Do weighted votes or plans voted at another bound help?", zh: "加权投票或在另一个界下投票得到的计划有帮助吗？" },
    result: { en: "Weighting made road at N = 4 worse (85.4 against 76.2); plans moved between bounds fail (towers 4 to 9: 52.8 against 7.8; robot 4 to 64: 57.8 against 29.6).", zh: "加权使 N = 4 的道路更差（85.4 对 76.2）；在界之间移动的计划失败（积木塔 4 到 9：52.8 对 7.8；机器人 4 到 64：57.8 对 29.6）。" },
    verdict: "loss",
    replication: "yes",
  },
  {
    id: "keys",
    block: "data-mas-vote-size",
    question: { en: "Do plans keyed by the fact merged, the set merged, or fact and depth transfer better?", zh: "按合并的事实、合并的集合或事实加深度作为键的计划迁移得更好吗？" },
    result: { en: "Each key trades reach for safety: facts help the robot at N = 4 (83.0 against 89.4) but transfer badly; depth keys stop most bad transfers, yet the robot from N = 4 to 9 still loses (70.8 against 52.4).", zh: "每种键都在覆盖面与安全性之间取舍：事实键在 N = 4 帮助机器人（83.0 对 89.4）但迁移很差；深度键阻止了大部分糟糕迁移，但机器人从 N = 4 到 9 仍然输（70.8 对 52.4）。" },
    verdict: "weak",
    replication: "no",
  },
  {
    id: "stump",
    block: "data-mas-vote-size",
    question: { en: "Does a one-split rule trained on which shrink each voter chose say when bisimulation pays?", zh: "用每个投票者选了哪种收缩来训练的单分裂规则，能说明何时 bisimulation 划算吗？" },
    result: { en: "No: no split on the towers and road, and a degenerate one on the robot that is worse at N = 9 (85.4 against 52.4) and N = 64 (46.2 against 29.6).", zh: "不能：在积木塔和道路上找不到分裂，在机器人上是一个退化的分裂，在 N = 9（85.4 对 52.4）和 N = 64（46.2 对 29.6）都更差。" },
    verdict: "loss",
    replication: "yes",
  },
  {
    id: "stumpexp",
    block: "data-mas-vote-size",
    question: { en: "Does choosing the rule by A* expansions on the voters' instances do better?", zh: "按投票者实例上的 A* 扩展次数来选规则会更好吗？" },
    result: { en: "At its own bound it never lost on the instances we tried and found that bisimulation everywhere pays at N = 4 (robot 85.4 against 107.8); moved to another bound it failed (robot 4 to 64: 76.2 against 29.6).", zh: "在它自己的界下，我们试过的实例上从未输过，并发现在 N = 4 处处用 bisimulation 划算（机器人 85.4 对 107.8）；移到另一个界就失败了（机器人 4 到 64：76.2 对 29.6）。" },
    verdict: "gain",
    replication: "partly",
  },
  {
    id: "bounds",
    block: "data-mas-bounds",
    question: { en: "Does a rule chosen at two bounds hold at the third?", zh: "在两个界下选出的规则在第三个界下成立吗？" },
    result: { en: "Only when the new bound is larger than both: harmless at N = 64, as bad as the N = 4 rule at N = 9 (85.4 against 52.4), and it misses the gain at N = 4. Bound features change nothing.", zh: "只有当新界大于两者时：在 N = 64 无害，在 N = 9 与 N = 4 的规则一样差（85.4 对 52.4），在 N = 4 错过了收益。界特征什么也没改变。" },
    verdict: "loss",
    replication: "yes",
  },
];

/** One flat row per finding, in both languages, for CSV export. */
export function findingsRows(findings: readonly Finding[]): Record<string, string>[] {
  return findings.map((f) => ({
    id: f.id,
    block: f.block,
    verdict: f.verdict,
    replication: f.replication,
    question_en: f.question.en,
    result_en: f.result.en,
    question_zh: f.question.zh,
    result_zh: f.result.zh,
  }));
}

/** P(X ≥ k) for X ~ Binomial(n, q). */
export function binomialTail(n: number, q: number, k: number): number {
  let lnC = 0,
    tail = 0;
  for (let x = 0; x <= n; x++) {
    if (x > 0) lnC += Math.log(n - x + 1) - Math.log(x);
    if (x >= k) tail += Math.exp(lnC + x * Math.log(q) + (n - x) * Math.log(1 - q));
  }
  return Math.min(1, tail);
}

/**
 * How many of the recorded gains could be luck? Across both records: the questions asked, the clear gains, how many
 * clear gains chance alone would give if every question had a `rate` chance of a false one, and Holm's correction over
 * the sign tests that were pre-registered.
 */
/**
 * How each pre-registered test was planned: its own α and, for the tries of a planned sequence, the sequence's name,
 * the try's number and the number of tries. A unit test checks that every pre-registered row has an entry and that
 * each share matches spendAlpha for its sequence.
 */
export const PREREG_PLANS: Record<string, { label: { en: string; zh: string }; alpha: number; sequence?: { name: string; index: number; tries: number; rule: "front" | "even" } }> = {
  prereg: { label: { en: "first test, seeds 181–360", zh: "第一次检验，种子 181–360" }, alpha: 0.05 },
  powered: { label: { en: "powered test, seeds 361–780", zh: "足够功效的检验，种子 361–780" }, alpha: 0.05 },
  replication: { label: { en: "replication, seeds 781–1380", zh: "复现，种子 781–1380" }, alpha: 0.05 },
  fifth: { label: { en: "fifth try, at 250", zh: "第五次尝试，250 下" }, alpha: 0.025, sequence: { name: "selection rule", index: 1, tries: 3, rule: "front" } },
  try2: { label: { en: "rule at 300", zh: "规则，300 下" }, alpha: 0.0125, sequence: { name: "selection rule", index: 2, tries: 3, rule: "front" } },
  try3: { label: { en: "split at 6.5 vs the rule", zh: "切分点 6.5 对原规则" }, alpha: 0.0125, sequence: { name: "selection rule", index: 3, tries: 3, rule: "front" } },
  improved: { label: { en: "improved rule at 250", zh: "改进规则，250 下" }, alpha: 0.025, sequence: { name: "improved rule", index: 1, tries: 2, rule: "front" } },
  improved2: { label: { en: "improved rule at 300", zh: "改进规则，300 下" }, alpha: 0.025, sequence: { name: "improved rule", index: 2, tries: 2, rule: "front" } },
  improved3: { label: { en: "improved rule at 300, asked again", zh: "改进规则，300 下再问一次" }, alpha: 0.025, sequence: { name: "improved rule at 300", index: 1, tries: 2, rule: "front" } },
  improved4: { label: { en: "improved rule at 350", zh: "改进规则，350 下" }, alpha: 0.025, sequence: { name: "improved rule at 300", index: 2, tries: 2, rule: "front" } },
  threeway: { label: { en: "three-way rule vs improved, at 350", zh: "三向规则对改进规则，350 下" }, alpha: 0.025, sequence: { name: "three-way rule", index: 1, tries: 2, rule: "front" } },
  threeway2: { label: { en: "three-way rule vs improved, at 375", zh: "三向规则对改进规则，375 下" }, alpha: 0.025, sequence: { name: "three-way rule", index: 2, tries: 2, rule: "front" } },
  threeway325: { label: { en: "three-way rule vs improved, at 325", zh: "三向规则对改进规则，325 下" }, alpha: 0.05, sequence: { name: "three-way rule at 325", index: 1, tries: 1, rule: "front" } },
  size450: { label: { en: "three-way vs refitted rule, 9 blocks at 450", zh: "三向规则对重新拟合的规则，9 块，450 下" }, alpha: 0.05, sequence: { name: "three-way rule on 9 blocks", index: 1, tries: 1, rule: "front" } },
  size10: { label: { en: "three-way vs refitted rule, 10 blocks at 500", zh: "三向规则对重新拟合的规则，10 块，500 下" }, alpha: 0.05, sequence: { name: "three-way rule on 10 blocks", index: 1, tries: 1, rule: "front" } },
  lowtail7: { label: { en: "low-end rule vs refitted rule, 7 blocks at 300", zh: "低端规则对重新拟合的规则，7 块，300 下" }, alpha: 0.05, sequence: { name: "low-end rule on 7 blocks", index: 1, tries: 1, rule: "front" } },
  domains: { label: { en: "road delivery, per-domain rule", zh: "道路配送，按领域的规则" }, alpha: 0.05 },
};

/**
 * One row per pre-registered test, in record order: its plan, counts, p-value, its own verdict, weighted Holm within its
 * sequence (tries of a sequence only; tests on their own keep their p), and Holm over every pre-registered test.
 */
export function preregRows(records: readonly (readonly Finding[])[] = [FINDINGS, PLANNING_FINDINGS]) {
  const c = chanceReport(records);
  const byId = new Map(records.flat().map((f) => [f.id, f]));
  const within = new Map<string, number>();
  const names = [...new Set(Object.values(PREREG_PLANS).flatMap((x) => (x.sequence ? [x.sequence.name] : [])))];
  for (const name of names) {
    const tries = c.preregistered.filter((x) => PREREG_PLANS[x.id]?.sequence?.name === name);
    const q = PREREG_PLANS[tries[0].id].sequence!;
    const adj = sequenceHolm(q.tries, q.rule, new Map(tries.map((x) => [PREREG_PLANS[x.id].sequence!.index, x.p])));
    for (const x of tries) within.set(x.id, adj.get(PREREG_PLANS[x.id].sequence!.index)!);
  }
  return c.preregistered.map((x) => {
    const f = byId.get(x.id)!;
    const plan = PREREG_PLANS[x.id];
    return { id: x.id, label: plan.label, sequence: plan.sequence, alpha: plan.alpha, rescued: f.test!.rescued, lost: f.test!.lost, p: x.p, own: x.p < plan.alpha && f.test!.rescued > f.test!.lost, within: within.get(x.id) ?? x.p, holm: x.holm };
  });
}

export function chanceReport(records: readonly (readonly Finding[])[], rate = 0.05) {
  const all = records.flat();
  const gains = all.filter((f) => f.verdict === "gain");
  const tested = all.filter((f) => f.test?.preregistered);
  const ps = tested.map((f) => signTestP(f.test!.rescued, f.test!.lost));
  const adj = holmAdjust(ps);
  return {
    questions: all.length,
    gains: gains.length,
    replicated: gains.filter((f) => f.replication === "yes").map((f) => f.id),
    expected: all.length * rate,
    pAtLeast: binomialTail(all.length, rate, gains.length),
    preregistered: tested.map((f, i) => ({ id: f.id, p: ps[i], holm: adj[i] })),
  };
}

/**
 * Every sign test of the selection rule so far, in the order they were run. Each count is checked by a unit test in
 * src/tests/portfolio.test.ts (selection, replication, pre-registered, powered, boundary and domain tests).
 */
export const SELECTION_TESTS: { id: string; label: { en: string; zh: string }; rescued: number; lost: number; kind: "exploratory" | "replication" | "preregistered" }[] = [
  { id: "tuned", label: { en: "towers, seeds 1–90, rule tuned on them", zh: "积木塔，种子 1–90，规则在其上调过" }, rescued: 10, lost: 0, kind: "exploratory" },
  { id: "fresh", label: { en: "towers, fresh seeds 91–180", zh: "积木塔，新种子 91–180" }, rescued: 4, lost: 2, kind: "replication" },
  { id: "prereg", label: { en: "towers, seeds 181–360, pre-registered", zh: "积木塔，种子 181–360，预注册" }, rescued: 6, lost: 1, kind: "preregistered" },
  { id: "powered", label: { en: "towers, seeds 361–780, pre-registered and powered", zh: "积木塔，种子 361–780，预注册且功效足够" }, rescued: 14, lost: 3, kind: "preregistered" },
  { id: "replication", label: { en: "towers, seeds 781–1380, pre-registered replication", zh: "积木塔，种子 781–1380，预注册复现" }, rescued: 16, lost: 6, kind: "preregistered" },
  { id: "sequential", label: { en: "towers, seeds 1381–1532, pre-registered sequential replication (stopped early)", zh: "积木塔，种子 1381–1532，预注册序贯复现（提前停止）" }, rescued: 8, lost: 0, kind: "preregistered" },
  { id: "fifth", label: { en: "towers, seeds 1533–2652, try 1 of 3 in a planned budget (α = 2.5%)", zh: "积木塔，种子 1533–2652，计划预算中 3 次尝试的第 1 次（α = 2.5%）" }, rescued: 48, lost: 21, kind: "preregistered" },
  { id: "try2", label: { en: "towers at budget 300, seeds 2653–5192, try 2 of 3 in the planned budget (α = 1.25%)", zh: "积木塔，预算 300，种子 2653–5192，计划预算中 3 次尝试的第 2 次（α = 1.25%）" }, rescued: 85, lost: 32, kind: "preregistered" },
  { id: "b300pilot", label: { en: "the same rule at budget 300 on seeds 361–780 (pilot for try 2)", zh: "同样的规则，预算 300，种子 361–780（第 2 次尝试的预实验）" }, rescued: 10, lost: 2, kind: "exploratory" },
  { id: "b375", label: { en: "the same seeds and rule at budget 375", zh: "同样的种子和规则，预算 375" }, rescued: 7, lost: 4, kind: "preregistered" },
  { id: "b500", label: { en: "… at budget 500", zh: "……预算 500" }, rescued: 8, lost: 4, kind: "preregistered" },
  { id: "b750", label: { en: "… at budget 750", zh: "……预算 750" }, rescued: 5, lost: 4, kind: "preregistered" },
  { id: "b1000", label: { en: "… at budget 1,000", zh: "……预算 1,000" }, rescued: 3, lost: 3, kind: "preregistered" },
  { id: "road", label: { en: "road delivery, seeds 361–780 (rule: always goal count)", zh: "道路配送，种子 361–780（规则：总是 goal count）" }, rescued: 27, lost: 0, kind: "preregistered" },
  { id: "robot", label: { en: "robot, seeds 361–780 (nothing to rescue)", zh: "机器人，种子 361–780（没有可挽救的）" }, rescued: 0, lost: 0, kind: "preregistered" },
];

/**
 * Tests of the rule's variant (threshold 6.5 instead of 5.5, so h_FF = 6 moves to the other side) against the rule as
 * fixed. Kept apart from SELECTION_TESTS, which all compare the rule with the prior's first choice. Counts are checked
 * in src/tests/portfolio.test.ts.
 */
export const VARIANT_TESTS: { id: string; label: { en: string; zh: string }; rescued: number; lost: number; seeds: [number, number]; kind: "exploratory" | "preregistered" }[] = [
  { id: "v6pilot", label: { en: "variant against rule, the fifth try's seeds 1533–2652 (where the pattern was seen)", zh: "变体对原规则，第五次尝试的种子 1533–2652（模式正是在这里看到的）" }, rescued: 28, lost: 4, seeds: [1533, 2652], kind: "exploratory" },
  { id: "try3", label: { en: "variant against rule, seeds 5193–6312, try 3 of 3 in the planned budget (α = 1.25%)", zh: "变体对原规则，种子 5193–6312，计划预算中 3 次尝试的第 3 次（α = 1.25%）" }, rescued: 30, lost: 7, seeds: [5193, 6312], kind: "preregistered" },
];

/**
 * The improved rule (threshold 6.5) against the prior's first choice: its counts on try 3's seeds, which sized the test
 * (exploratory for this question), and try 1 of the new sequence "improved rule" on fresh seeds.
 */
export const IMPROVED_TESTS: { id: string; label: { en: string; zh: string }; rescued: number; lost: number; seeds: [number, number]; kind: "exploratory" | "preregistered" | "estimate"; budget?: number }[] = [
  { id: "improvedpilot", label: { en: "improved rule against the prior, try 3's seeds 5193–6312 (pilot)", zh: "改进规则对先验，第 3 次尝试的种子 5193–6312（预实验）" }, rescued: 67, lost: 6, seeds: [5193, 6312], kind: "exploratory" },
  { id: "improved1", label: { en: "improved rule against the prior, seeds 7313–7572, try 1 of 2 in a new planned budget (α = 2.5%)", zh: "改进规则对先验，种子 7313–7572，新计划预算中 2 次尝试的第 1 次（α = 2.5%）" }, rescued: 18, lost: 0, seeds: [7313, 7572], kind: "preregistered" },
  { id: "improved300pilot", label: { en: "improved rule against the prior at budget 300, the curve's seeds 6313–7312 (pilot)", zh: "改进规则对先验，预算 300，曲线的种子 6313–7312（预实验）" }, rescued: 56, lost: 4, seeds: [6313, 7312], kind: "exploratory", budget: 300 },
  { id: "improved2", label: { en: "improved rule against the prior at budget 300, seeds 7573–7842, try 2 of 2 (α = 2.5%)", zh: "改进规则对先验，预算 300，种子 7573–7842，2 次尝试的第 2 次（α = 2.5%）" }, rescued: 11, lost: 3, seeds: [7573, 7842], kind: "preregistered", budget: 300 },
  { id: "improved3", label: { en: "improved rule against the prior at budget 300, seeds 10843–11192, try 1 of 2 in a new planned budget (α = 2.5%)", zh: "改进规则对先验，预算 300，种子 10843–11192，新计划预算中 2 次尝试的第 1 次（α = 2.5%）" }, rescued: 18, lost: 2, seeds: [10843, 11192], kind: "preregistered", budget: 300 },
  { id: "improved4", label: { en: "improved rule against the prior at budget 350, seeds 11193–11592, try 2 of 2 (α = 2.5%)", zh: "改进规则对先验，预算 350，种子 11193–11592，2 次尝试的第 2 次（α = 2.5%）" }, rescued: 18, lost: 2, seeds: [11193, 11592], kind: "preregistered", budget: 350 },
  { id: "threeway1", label: { en: "three-way rule (the prior's choice at h_FF = 7) against the improved rule at budget 350, seeds 11593–17642, try 1 of 2 in a new planned budget (α = 2.5%)", zh: "三向规则（在 h_FF = 7 处用先验的选择）对改进规则，预算 350，种子 11593–17642，新计划预算中 2 次尝试的第 1 次（α = 2.5%）" }, rescued: 30, lost: 6, seeds: [11593, 17642], kind: "preregistered", budget: 350 },
  { id: "threeway2", label: { en: "three-way rule against the improved rule at budget 375, seeds 17643–21942, try 2 of 2 (α = 2.5%)", zh: "三向规则对改进规则，预算 375，种子 17643–21942，2 次尝试的第 2 次（α = 2.5%）" }, rescued: 19, lost: 3, seeds: [17643, 21942], kind: "preregistered", budget: 375 },
  { id: "threeway325", label: { en: "three-way rule against the improved rule at budget 325, seeds 23943–32892, a one-try sequence (α = 5%)", zh: "三向规则对改进规则，预算 325，种子 23943–32892，只有一次尝试的序列（α = 5%）" }, rescued: 31, lost: 12, seeds: [23943, 32892], kind: "preregistered", budget: 325 },
  { id: "size450", label: { en: "three-way rule against the refitted rule on 9-block towers at budget 450, seeds 33893–36292, a one-try sequence (α = 5%)", zh: "三向规则对重新拟合的规则，9 块积木塔，预算 450，种子 33893–36292，只有一次尝试的序列（α = 5%）" }, rescued: 33, lost: 6, seeds: [33893, 36292], kind: "preregistered", budget: 450 },
  { id: "size10", label: { en: "three-way rule against the refitted rule on 10-block towers at budget 500, seeds 39293–41492, a one-try sequence (α = 5%)", zh: "三向规则对重新拟合的规则，10 块积木塔，预算 500，种子 39293–41492，只有一次尝试的序列（α = 5%）" }, rescued: 25, lost: 6, seeds: [39293, 41492], kind: "preregistered", budget: 500 },
  { id: "lowtail7", label: { en: "deferring at h_FF 1 to 6 against the refitted rule on 7-block towers at budget 300, seeds 42493–43942, a one-try sequence (α = 5%)", zh: "在 h_FF 1 到 6 让步对重新拟合的规则，7 块积木塔，预算 300，种子 42493–43942，只有一次尝试的序列（α = 5%）" }, rescued: 15, lost: 3, seeds: [42493, 43942], kind: "preregistered", budget: 300 },
  { id: "improvedest", label: { en: "improved rule against the prior at budget 250, seeds 7843–9842 (an estimate, not a test)", zh: "改进规则对先验，预算 250，种子 7843–9842（估计，不是检验）" }, rescued: 108, lost: 8, seeds: [7843, 9842], kind: "estimate" },
];

/** The estimation curve on seeds 6313–7312: rule-only and prior-only solves at each budget (not a test). */
/** The improved rule's estimation curve on seeds 9843–10842, against the prior (not a test). */
/**
 * The budget-aware rule (the improved rule up to 300, the three-way rule above) on seeds 21943–23942, against the prior
 * and against the improved rule at each budget. An estimate, not a test; checked by a unit test in portfolio.test.ts.
 */
export const AWARE_ROWS: { budget: number; rescued: number; lost: number; vsImproved: { rescued: number; lost: number }; improved: { rescued: number; lost: number }; differ: number }[] = [
  { budget: 250, rescued: 120, lost: 13, vsImproved: { rescued: 0, lost: 0 }, improved: { rescued: 120, lost: 13 }, differ: 0 },
  { budget: 300, rescued: 118, lost: 17, vsImproved: { rescued: 0, lost: 0 }, improved: { rescued: 118, lost: 17 }, differ: 0 },
  { budget: 325, rescued: 110, lost: 8, vsImproved: { rescued: 11, lost: 3 }, improved: { rescued: 113, lost: 19 }, differ: 34 },
  { budget: 350, rescued: 107, lost: 7, vsImproved: { rescued: 12, lost: 2 }, improved: { rescued: 109, lost: 19 }, differ: 34 },
  { budget: 375, rescued: 100, lost: 7, vsImproved: { rescued: 12, lost: 2 }, improved: { rescued: 102, lost: 19 }, differ: 34 },
];

/**
 * The exploratory look on 9-block towers, seeds 32893–33892: the rule fitted there (h_FF ≤ 6.5 → h_FF greedy, else
 * goal count) with and without deferring to the prior at h_FF = 7, at each budget. A pilot, not a test; checked by a unit
 * test in portfolio.test.ts.
 */
export type SizeLookRowData = { budget: number; threeOnly: number; ruleOnly: number; vsPrior: { rescued: number; lost: number } };
export const SIZE_LOOK_ROWS: SizeLookRowData[] = [
  { budget: 250, threeOnly: 7, ruleOnly: 20, vsPrior: { rescued: 136, lost: 12 } },
  { budget: 300, threeOnly: 10, ruleOnly: 13, vsPrior: { rescued: 135, lost: 16 } },
  { budget: 350, threeOnly: 13, ruleOnly: 9, vsPrior: { rescued: 133, lost: 24 } },
  { budget: 400, threeOnly: 11, ruleOnly: 3, vsPrior: { rescued: 128, lost: 28 } },
  { budget: 450, threeOnly: 12, ruleOnly: 1, vsPrior: { rescued: 127, lost: 38 } },
  { budget: 500, threeOnly: 12, ruleOnly: 1, vsPrior: { rescued: 127, lost: 44 } },
];

/** The same look split by h_FF(start): the refitted rule against the prior, [h_FF, rescued, lost], cells with no disagreement left out. */
export const SIZE_LOOK_BYFF: { budget: number; cells: [number, number, number][] }[] = [
  { budget: 250, cells: [[4, 6, 0], [5, 4, 0], [6, 12, 1], [7, 20, 7], [8, 13, 3], [9, 22, 0], [10, 18, 1], [11, 19, 0], [12, 12, 0], [13, 6, 0], [14, 4, 0]] },
  { budget: 300, cells: [[4, 6, 0], [5, 4, 0], [6, 13, 1], [7, 13, 10], [8, 12, 4], [9, 21, 0], [10, 18, 1], [11, 21, 0], [12, 15, 0], [13, 8, 0], [14, 4, 0]] },
  { budget: 350, cells: [[4, 6, 0], [5, 4, 0], [6, 13, 0], [7, 9, 13], [8, 11, 8], [9, 20, 1], [10, 17, 2], [11, 24, 0], [12, 16, 0], [13, 9, 0], [14, 4, 0]] },
  { budget: 400, cells: [[4, 6, 0], [5, 5, 0], [6, 13, 0], [7, 3, 11], [8, 9, 10], [9, 20, 4], [10, 16, 3], [11, 25, 0], [12, 17, 0], [13, 9, 0], [14, 5, 0]] },
  { budget: 450, cells: [[4, 6, 0], [5, 5, 0], [6, 14, 0], [7, 1, 12], [8, 6, 13], [9, 20, 4], [10, 14, 7], [11, 26, 2], [12, 19, 0], [13, 11, 0], [14, 5, 0]] },
  { budget: 500, cells: [[4, 6, 0], [5, 5, 0], [6, 14, 0], [7, 1, 12], [8, 5, 13], [9, 19, 7], [10, 14, 9], [11, 27, 3], [12, 20, 0], [13, 11, 0], [14, 5, 0]] },
];

/** Exploratory looks at 10 and 7 blocks (seeds 37293–38292 and 38293–39292), each with the rule refitted on that size's seeds 1–180 and kept as fitted. */
export const SIZE10_META = { rule: { feature: "gap" as const, threshold: 0.8452380952380952, below: "gc" as const, above: "ff" as const }, instances: 1000, deferTowers: 39, differ: 27 };
export const SIZE10_ROWS: SizeLookRowData[] = [
  { budget: 250, threeOnly: 3, ruleOnly: 5, vsPrior: { rescued: 101, lost: 13 } },
  { budget: 300, threeOnly: 9, ruleOnly: 6, vsPrior: { rescued: 115, lost: 22 } },
  { budget: 350, threeOnly: 12, ruleOnly: 6, vsPrior: { rescued: 128, lost: 28 } },
  { budget: 400, threeOnly: 15, ruleOnly: 6, vsPrior: { rescued: 127, lost: 41 } },
  { budget: 450, threeOnly: 16, ruleOnly: 5, vsPrior: { rescued: 133, lost: 44 } },
  { budget: 500, threeOnly: 15, ruleOnly: 3, vsPrior: { rescued: 136, lost: 51 } },
];
export const SIZE10_BYFF: { budget: number; cells: [number, number, number][] }[] = [
  { budget: 250, cells: [[4, 0, 1], [5, 5, 2], [6, 5, 1], [7, 5, 3], [8, 12, 1], [9, 18, 1], [10, 14, 0], [11, 13, 0], [12, 13, 0], [13, 7, 1], [14, 4, 3], [15, 4, 0], [16, 1, 0]] },
  { budget: 300, cells: [[4, 0, 1], [5, 5, 3], [6, 5, 1], [7, 6, 9], [8, 13, 1], [9, 23, 1], [10, 15, 0], [11, 15, 1], [12, 16, 1], [13, 7, 1], [14, 4, 3], [15, 4, 0], [16, 2, 0]] },
  { budget: 350, cells: [[4, 0, 2], [5, 4, 3], [6, 4, 1], [7, 6, 12], [8, 12, 1], [9, 26, 1], [10, 15, 3], [11, 19, 1], [12, 19, 0], [13, 8, 1], [14, 7, 3], [15, 6, 0], [16, 2, 0]] },
  { budget: 400, cells: [[4, 0, 1], [5, 3, 4], [6, 3, 1], [7, 6, 15], [8, 10, 1], [9, 21, 4], [10, 16, 7], [11, 21, 4], [12, 20, 0], [13, 10, 1], [14, 8, 3], [15, 7, 0], [16, 2, 0]] },
  { budget: 450, cells: [[4, 0, 1], [5, 2, 3], [6, 3, 1], [7, 5, 16], [8, 10, 1], [9, 17, 6], [10, 17, 8], [11, 23, 4], [12, 22, 0], [13, 17, 1], [14, 8, 3], [15, 7, 0], [16, 2, 0]] },
  { budget: 500, cells: [[4, 0, 1], [5, 2, 3], [6, 3, 1], [7, 3, 15], [8, 9, 3], [9, 16, 9], [10, 16, 11], [11, 26, 5], [12, 22, 1], [13, 21, 1], [14, 8, 1], [15, 7, 0], [16, 3, 0]] },
];
export const SIZE7_META = { rule: { feature: "ff-gc" as const, threshold: 5.5, below: "gc" as const, above: "ff" as const }, instances: 1000, deferTowers: 189, differ: 29 };
export const SIZE7_ROWS: SizeLookRowData[] = [
  { budget: 250, threeOnly: 3, ruleOnly: 6, vsPrior: { rescued: 17, lost: 18 } },
  { budget: 300, threeOnly: 3, ruleOnly: 4, vsPrior: { rescued: 12, lost: 14 } },
  { budget: 350, threeOnly: 1, ruleOnly: 4, vsPrior: { rescued: 9, lost: 11 } },
  { budget: 400, threeOnly: 0, ruleOnly: 3, vsPrior: { rescued: 6, lost: 8 } },
  { budget: 450, threeOnly: 1, ruleOnly: 3, vsPrior: { rescued: 5, lost: 7 } },
  { budget: 500, threeOnly: 1, ruleOnly: 2, vsPrior: { rescued: 4, lost: 7 } },
];
export const SIZE7_BYFF: { budget: number; cells: [number, number, number][] }[] = [
  { budget: 250, cells: [[3, 0, 1], [4, 0, 6], [5, 0, 2], [6, 2, 6], [7, 6, 3], [8, 1, 0], [9, 8, 0]] },
  { budget: 300, cells: [[3, 0, 1], [4, 0, 5], [5, 0, 1], [6, 1, 3], [7, 4, 3], [8, 0, 1], [9, 7, 0]] },
  { budget: 350, cells: [[3, 0, 1], [4, 0, 5], [5, 0, 1], [6, 0, 2], [7, 4, 1], [8, 0, 1], [9, 5, 0]] },
  { budget: 400, cells: [[3, 0, 1], [4, 0, 4], [5, 0, 1], [6, 0, 2], [7, 3, 0], [9, 3, 0]] },
  { budget: 450, cells: [[3, 0, 1], [4, 0, 3], [5, 0, 1], [6, 0, 1], [7, 3, 1], [9, 2, 0]] },
  { budget: 500, cells: [[3, 0, 1], [4, 0, 3], [5, 0, 1], [6, 0, 1], [7, 2, 1], [9, 2, 0]] },
];

/** h_FF at the start of each tower, counted by value, on each size's look seeds (7: 38293–39292, 8: 9843–10842, 9: 32893–33892, 10: 37293–38292). */
export const SIZE_FF_COUNTS: { blocks: number; counts: [number, number][] }[] = [
  { blocks: 7, counts: [[1, 7], [2, 12], [3, 23], [4, 59], [5, 101], [6, 131], [7, 189], [8, 209], [9, 147], [10, 100], [11, 20], [12, 2]] },
  { blocks: 8, counts: [[2, 10], [3, 20], [4, 22], [5, 52], [6, 82], [7, 133], [8, 149], [9, 199], [10, 143], [11, 108], [12, 63], [13, 17], [14, 2]] },
  { blocks: 9, counts: [[1, 4], [2, 4], [3, 7], [4, 22], [5, 17], [6, 34], [7, 69], [8, 107], [9, 160], [10, 148], [11, 179], [12, 131], [13, 88], [14, 25], [15, 5]] },
  { blocks: 10, counts: [[1, 1], [4, 7], [5, 15], [6, 21], [7, 39], [8, 57], [9, 92], [10, 121], [11, 148], [12, 162], [13, 166], [14, 91], [15, 55], [16, 23], [17, 2]] },
];
/** Exploratory pilot on 7-block towers, seeds 41493–42492: deferring to the prior at h_FF 1 to 6 (that size's low end) against its refitted rule. */
export const LOWTAIL_META = { instances: 1000, deferTowers: 381, differ: 123 };
export const LOWTAIL_ROWS: SizeLookRowData[] = [
  { budget: 250, threeOnly: 19, ruleOnly: 6, vsPrior: { rescued: 17, lost: 22 } },
  { budget: 300, threeOnly: 17, ruleOnly: 2, vsPrior: { rescued: 8, lost: 20 } },
  { budget: 350, threeOnly: 16, ruleOnly: 2, vsPrior: { rescued: 6, lost: 19 } },
  { budget: 400, threeOnly: 13, ruleOnly: 2, vsPrior: { rescued: 4, lost: 16 } },
  { budget: 450, threeOnly: 9, ruleOnly: 1, vsPrior: { rescued: 3, lost: 12 } },
  { budget: 500, threeOnly: 8, ruleOnly: 1, vsPrior: { rescued: 2, lost: 11 } },
];

/**
 * Exploratory look on 10-block towers at the fitted deferral set as the training set grows (seeds 1–180, 1–500, 1–1000), each rule and
 * set refitted on its own training seeds and compared on the same fresh seeds 44943–45442. Cells: rule rescued / lost against the prior at
 * 500 on the training seeds. At 500 training seeds the refitted rule takes gc everywhere (an infinite threshold).
 */
export interface GrowthRowData {
  train: number;
  rule: { feature: "ff" | "gc" | "gap" | "ff-gc" | "lmcut-ff"; threshold: number; below: "gc" | "ff" | "lmcut"; above: "gc" | "ff" | "lmcut" };
  defer: number[];
  /** h_FF, towers the rule rescued, towers it lost (against the prior at FITTED_BUDGET on the training seeds) */
  cells: [number, number, number][];
  sets: DeferSetData[];
}
export const GROWTH_ROWS: GrowthRowData[] = [
  {
    train: 180,
    rule: { feature: "gap", threshold: 0.8452380952380952, below: "gc", above: "ff" },
    defer: [6, 7, 8],
    cells: [[6, 0, 1], [7, 0, 4], [8, 2, 3], [9, 4, 2], [10, 4, 3], [11, 6, 0], [12, 4, 0], [13, 3, 0], [14, 1, 0], [15, 1, 0]],
    sets: [
      { name: "fitted", defer: [6, 7, 8], deferTowers: 51, differ: 30, rows: [{ budget: 300, threeOnly: 2, ruleOnly: 6 }, { budget: 400, threeOnly: 8, ruleOnly: 5 }, { budget: 500, threeOnly: 11, ruleOnly: 3 }] },
      { name: "own", defer: [7], deferTowers: 15, differ: 11, rows: [{ budget: 300, threeOnly: 2, ruleOnly: 1 }, { budget: 400, threeOnly: 5, ruleOnly: 1 }, { budget: 500, threeOnly: 6, ruleOnly: 0 }] },
    ],
  },
  {
    train: 500,
    rule: { feature: "ff-gc", threshold: Infinity, below: "gc", above: "gc" },
    defer: [4, 5, 7, 8],
    cells: [[3, 1, 0], [4, 0, 1], [5, 0, 1], [6, 2, 1], [7, 1, 6], [8, 2, 5], [9, 9, 6], [10, 5, 5], [11, 10, 0], [12, 13, 0], [13, 10, 0], [14, 7, 0], [15, 4, 0], [16, 1, 0]],
    sets: [
      { name: "fitted", defer: [4, 5, 7, 8], deferTowers: 52, differ: 30, rows: [{ budget: 300, threeOnly: 3, ruleOnly: 4 }, { budget: 400, threeOnly: 8, ruleOnly: 5 }, { budget: 500, threeOnly: 12, ruleOnly: 2 }] },
      { name: "own", defer: [7], deferTowers: 15, differ: 11, rows: [{ budget: 300, threeOnly: 2, ruleOnly: 1 }, { budget: 400, threeOnly: 5, ruleOnly: 1 }, { budget: 500, threeOnly: 6, ruleOnly: 0 }] },
    ],
  },
  {
    train: 1000,
    rule: { feature: "gap", threshold: 0.13392857142857142, below: "ff", above: "gc" },
    defer: [6, 7, 8, 10],
    cells: [[3, 1, 0], [5, 2, 1], [6, 2, 4], [7, 3, 8], [8, 5, 8], [9, 19, 13], [10, 8, 12], [11, 26, 3], [12, 22, 0], [13, 21, 0], [14, 12, 0], [15, 6, 0], [16, 3, 0]],
    sets: [
      { name: "fitted", defer: [6, 7, 8, 10], deferTowers: 122, differ: 52, rows: [{ budget: 300, threeOnly: 2, ruleOnly: 13 }, { budget: 400, threeOnly: 9, ruleOnly: 15 }, { budget: 500, threeOnly: 14, ruleOnly: 11 }] },
      { name: "own", defer: [7], deferTowers: 15, differ: 12, rows: [{ budget: 300, threeOnly: 2, ruleOnly: 1 }, { budget: 400, threeOnly: 5, ruleOnly: 2 }, { budget: 500, threeOnly: 6, ruleOnly: 1 }] },
    ],
  },

];

/**
 * The growth look with one factor changed at a time, on 10-block towers: the rule and prior stay at their tested fit on seeds 1–180 and
 * only the deferral set is refitted on seeds 1–180, 1–500 and 1–1000, each compared with the rule on the same fresh seeds 45443–45942.
 */
export const FIXED_RULE_ROWS: GrowthRowData[] = [
  {
    train: 180,
    rule: { feature: "gap", threshold: 0.8452380952380952, below: "gc", above: "ff" },
    defer: [6, 7, 8],
    cells: [[6, 0, 1], [7, 0, 4], [8, 2, 3], [9, 4, 2], [10, 4, 3], [11, 6, 0], [12, 4, 0], [13, 3, 0], [14, 1, 0], [15, 1, 0]],
    sets: [
      { name: "fitted", defer: [6, 7, 8], deferTowers: 73, differ: 33, rows: [{ budget: 300, threeOnly: 6, ruleOnly: 5 }, { budget: 400, threeOnly: 11, ruleOnly: 4 }, { budget: 500, threeOnly: 14, ruleOnly: 6 }] },
      { name: "own", defer: [7], deferTowers: 22, differ: 16, rows: [{ budget: 300, threeOnly: 3, ruleOnly: 2 }, { budget: 400, threeOnly: 5, ruleOnly: 0 }, { budget: 500, threeOnly: 7, ruleOnly: 0 }] },
    ],
  },
  {
    train: 500,
    rule: { feature: "gap", threshold: 0.8452380952380952, below: "gc", above: "ff" },
    defer: [4, 7, 8],
    cells: [[3, 1, 0], [4, 0, 1], [5, 1, 1], [6, 2, 1], [7, 1, 6], [8, 3, 5], [9, 11, 6], [10, 7, 5], [11, 11, 1], [12, 14, 0], [13, 10, 0], [14, 4, 0], [15, 5, 0], [16, 1, 0]],
    sets: [
      { name: "fitted", defer: [4, 7, 8], deferTowers: 63, differ: 29, rows: [{ budget: 300, threeOnly: 3, ruleOnly: 5 }, { budget: 400, threeOnly: 7, ruleOnly: 4 }, { budget: 500, threeOnly: 10, ruleOnly: 6 }] },
      { name: "own", defer: [7], deferTowers: 22, differ: 16, rows: [{ budget: 300, threeOnly: 3, ruleOnly: 2 }, { budget: 400, threeOnly: 5, ruleOnly: 0 }, { budget: 500, threeOnly: 7, ruleOnly: 0 }] },
    ],
  },
  {
    train: 1000,
    rule: { feature: "gap", threshold: 0.8452380952380952, below: "gc", above: "ff" },
    defer: [4, 5, 6, 7],
    cells: [[3, 1, 0], [4, 0, 2], [5, 1, 4], [6, 2, 5], [7, 1, 11], [8, 9, 8], [9, 22, 13], [10, 12, 12], [11, 32, 5], [12, 23, 0], [13, 21, 0], [14, 7, 1], [15, 10, 0], [16, 1, 0]],
    sets: [
      { name: "fitted", defer: [4, 5, 6, 7], deferTowers: 48, differ: 29, rows: [{ budget: 300, threeOnly: 7, ruleOnly: 4 }, { budget: 400, threeOnly: 10, ruleOnly: 2 }, { budget: 500, threeOnly: 12, ruleOnly: 2 }] },
      { name: "own", defer: [7], deferTowers: 22, differ: 16, rows: [{ budget: 300, threeOnly: 3, ruleOnly: 2 }, { budget: 400, threeOnly: 5, ruleOnly: 0 }, { budget: 500, threeOnly: 7, ruleOnly: 0 }] },
    ],
  },
];

/**
 * Each planned three-way and size test replayed tower by tower: the towers only one choice solved, in seed order (+ the deferring rule,
 * − the refitted rule). The counts equal the recorded tests; the order is what a runs test reads.
 */
export const RUNS_ROWS: { id: string; blocks: number; budget: number; won: number; lost: number; order: string }[] = [
  { id: "threeway", blocks: 8, budget: 350, won: 30, lost: 6, order: "+++-++-++++++-+++++-+++++++++++++-+-" },
  { id: "threeway2", blocks: 8, budget: 375, won: 19, lost: 3, order: "++++++++-++++-+-++++++" },
  { id: "threeway325", blocks: 8, budget: 325, won: 31, lost: 12, order: "++-++++++++-++-+--+++++-+++--+-+-++-++++-++" },
  { id: "size450", blocks: 9, budget: 450, won: 33, lost: 6, order: "+++++++++--++-++++-+++++-++++++++-+++++" },
  { id: "size10", blocks: 10, budget: 500, won: 25, lost: 6, order: "+-++-++-+-+-++++++++++++++-++++" },
  { id: "lowtail7", blocks: 7, budget: 300, won: 15, lost: 3, order: "+++-++++++++++-+-+" },
];

/** The agreement check's power at the six planned tests' sizes: simulated sets with p < 0.05 out of 1,000 per gap (0, 0.1, 0.2, 0.3), seed 83. */
export const AGREE_POWER_DETECTED = [45, 193, 736, 996];

/** The planned tests' gap bounds under three patterns (patternBounds with tower size as the covariate, 1,000 sets per gap, seed 84), recorded so the page need not rescan. */
export const PATTERN_BOUNDS: { pattern: "split" | "oneOff" | "trend"; bound: number | null; cases: { label: string; bound: number | null }[] }[] = [
  { pattern: "split", bound: 0.14, cases: [{ label: "1st, 3rd, 5th low", bound: 0.14 }] },
  { pattern: "oneOff", bound: 0.26, cases: [{ label: "group 1 low", bound: 0.2 }, { label: "group 2 low", bound: 0.24 }, { label: "group 3 low", bound: 0.2 }, { label: "group 4 low", bound: 0.2 }, { label: "group 5 low", bound: 0.22 }, { label: "group 6 low", bound: 0.26 }] },
  { pattern: "trend", bound: 0.24, cases: [{ label: "rising", bound: 0.22 }, { label: "falling", bound: 0.24 }] },
];

/**
 * The fixed-rule growth look (seeds 45443–45942) split by starting h_FF: deferring at one value alone against the 180-seed rule, at 300,
 * 400 and 500 (deferring-only wins, rule-only wins). Seen seeds, so this only describes where the 1,000-seed set's extra wins came from.
 */
export const FIXED_BYFF: { ff: number; deferTowers: number; differ: number; rows: [number, number][] }[] = [
  { ff: 4, deferTowers: 5, differ: 2, rows: [[0, 1], [0, 1], [0, 1]] },
  { ff: 5, deferTowers: 6, differ: 5, rows: [[1, 0], [1, 0], [1, 0]] },
  { ff: 6, deferTowers: 15, differ: 6, rows: [[3, 1], [4, 1], [4, 1]] },
  { ff: 7, deferTowers: 22, differ: 16, rows: [[3, 2], [5, 0], [7, 0]] },
];

/**
 * Six disjoint windows of 500 fresh 10-block towers (seeds 45943–48942), each scoring the tested set (h_FF 7) and the 180-seed fitted set
 * (h_FF 6–8) against the 180-seed rule at 300, 400 and 500 (deferring-only wins, rule-only wins): how much one 500-tower look varies.
 */
export const WINDOW_ROWS: { seeds: [number, number]; own: { deferTowers: number; differ: number; rows: [number, number][] }; fitted: { deferTowers: number; differ: number; rows: [number, number][] } }[] = [
  { seeds: [45943, 46442], own: { deferTowers: 18, differ: 13, rows: [[3, 1], [4, 0], [7, 0]] }, fitted: { deferTowers: 61, differ: 34, rows: [[4, 8], [7, 6], [11, 4]] } },
  { seeds: [46443, 46942], own: { deferTowers: 17, differ: 13, rows: [[2, 4], [3, 1], [4, 1]] }, fitted: { deferTowers: 62, differ: 30, rows: [[4, 11], [7, 9], [9, 7]] } },
  { seeds: [46943, 47442], own: { deferTowers: 21, differ: 11, rows: [[3, 0], [5, 0], [8, 0]] }, fitted: { deferTowers: 70, differ: 31, rows: [[8, 3], [14, 3], [18, 2]] } },
  { seeds: [47443, 47942], own: { deferTowers: 23, differ: 18, rows: [[7, 4], [8, 1], [8, 2]] }, fitted: { deferTowers: 76, differ: 42, rows: [[9, 14], [15, 9], [15, 7]] } },
  { seeds: [47943, 48442], own: { deferTowers: 30, differ: 21, rows: [[1, 8], [6, 5], [8, 3]] }, fitted: { deferTowers: 80, differ: 46, rows: [[5, 20], [12, 15], [17, 11]] } },
  { seeds: [48443, 48942], own: { deferTowers: 18, differ: 10, rows: [[3, 2], [2, 3], [1, 2]] }, fitted: { deferTowers: 66, differ: 38, rows: [[6, 9], [6, 11], [5, 7]] } },
];

/** Each size's refitted rule as its tests used it: refitted on seeds 1–180 at 250, with the improved rule's threshold 6.5 on 8 and 9 blocks. */
export const SIZE_RULES: Record<number, { feature: "ff" | "gc" | "gap" | "ff-gc" | "lmcut-ff"; threshold: number; below: "gc" | "ff" | "lmcut"; above: "gc" | "ff" | "lmcut" }> = {
  7: SIZE7_META.rule,
  8: { feature: "ff", threshold: 6.5, below: "ff", above: "gc" },
  9: { feature: "ff", threshold: 6.5, below: "ff", above: "gc" },
  10: SIZE10_META.rule,
};
/** The planned tests on each size, by record id. */
export const SIZE_TESTS: Record<number, string[]> = { 7: ["lowtail7"], 8: ["threeway325", "threeway1", "threeway2"], 9: ["size450"], 10: ["size10"] };

/** The low-end pilot (seeds 41493–42492) split by h_FF(start): deferring at each value alone against the refitted rule, at 250 to 500 (seen seeds). */
export const LOWTAIL_BYFF: { ff: number; deferTowers: number; differ: number; rows: [number, number][] }[] = [
  { ff: 1, deferTowers: 9, differ: 9, rows: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]] },
  { ff: 2, deferTowers: 22, differ: 10, rows: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]] },
  { ff: 3, deferTowers: 27, differ: 18, rows: [[1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0]] },
  { ff: 4, deferTowers: 47, differ: 18, rows: [[1, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]] },
  { ff: 5, deferTowers: 102, differ: 10, rows: [[3, 1], [3, 0], [2, 0], [1, 0], [0, 0], [0, 0]] },
  { ff: 6, deferTowers: 174, differ: 58, rows: [[14, 5], [13, 2], [13, 2], [11, 2], [8, 1], [7, 1]] },
];

/**
 * Exploratory look at a size-free rule on seeds 43943–44442 at each size: defer on the bottom fifth of h_FF(start) (read off training
 * seeds 1–180) against the refitted rule, with each size's own tested deferral set beside it, on the same towers.
 */
export interface DeferSetData {
  name: string;
  defer: number[];
  deferTowers: number;
  differ: number;
  rows: { budget: number; threeOnly: number; ruleOnly: number }[];
}
export const BOTTOM_LOOK_ROWS: { blocks: number; instances: number; sets: DeferSetData[] }[] = [
  { blocks: 7, instances: 500, sets: [
    { name: "bottom", defer: [1, 2, 3, 4], deferTowers: 59, differ: 34, rows: [{ budget: 300, threeOnly: 0, ruleOnly: 0 }, { budget: 400, threeOnly: 0, ruleOnly: 0 }, { budget: 500, threeOnly: 0, ruleOnly: 0 }] },
    { name: "own", defer: [1, 2, 3, 4, 5, 6], deferTowers: 173, differ: 59, rows: [{ budget: 300, threeOnly: 7, ruleOnly: 1 }, { budget: 400, threeOnly: 5, ruleOnly: 0 }, { budget: 500, threeOnly: 4, ruleOnly: 0 }] },
  ] },
  { blocks: 8, instances: 500, sets: [
    { name: "bottom", defer: [1, 3, 4, 5, 6], deferTowers: 104, differ: 65, rows: [{ budget: 300, threeOnly: 0, ruleOnly: 27 }, { budget: 400, threeOnly: 0, ruleOnly: 27 }, { budget: 500, threeOnly: 0, ruleOnly: 26 }] },
    { name: "own", defer: [7], deferTowers: 52, differ: 8, rows: [{ budget: 300, threeOnly: 1, ruleOnly: 2 }, { budget: 400, threeOnly: 2, ruleOnly: 0 }, { budget: 500, threeOnly: 2, ruleOnly: 0 }] },
  ] },
  { blocks: 9, instances: 500, sets: [
    { name: "bottom", defer: [3, 4, 5, 6, 7], deferTowers: 77, differ: 48, rows: [{ budget: 300, threeOnly: 7, ruleOnly: 16 }, { budget: 400, threeOnly: 9, ruleOnly: 13 }, { budget: 500, threeOnly: 9, ruleOnly: 12 }] },
    { name: "own", defer: [7], deferTowers: 44, differ: 27, rows: [{ budget: 300, threeOnly: 6, ruleOnly: 6 }, { budget: 400, threeOnly: 9, ruleOnly: 3 }, { budget: 500, threeOnly: 9, ruleOnly: 2 }] },
  ] },
  { blocks: 10, instances: 500, sets: [
    { name: "bottom", defer: [4, 5, 6, 7, 8], deferTowers: 70, differ: 47, rows: [{ budget: 300, threeOnly: 9, ruleOnly: 8 }, { budget: 400, threeOnly: 13, ruleOnly: 8 }, { budget: 500, threeOnly: 21, ruleOnly: 6 }] },
    { name: "own", defer: [7], deferTowers: 20, differ: 16, rows: [{ budget: 300, threeOnly: 3, ruleOnly: 4 }, { budget: 400, threeOnly: 4, ruleOnly: 2 }, { budget: 500, threeOnly: 6, ruleOnly: 1 }] },
  ] },
];

/**
 * Exploratory look at a deferral set fitted on each size's training seeds 1–180 (the h_FF values where the prior beat the refitted rule
 * at 500) on fresh seeds 44443–44942, with each size's tested set beside it on the same towers.
 */
export const FITTED_LOOK_ROWS: { blocks: number; instances: number; sets: DeferSetData[] }[] = [
  { blocks: 7, instances: 500, sets: [
    { name: "fitted", defer: [7], deferTowers: 79, differ: 10, rows: [{ budget: 300, threeOnly: 2, ruleOnly: 2 }, { budget: 400, threeOnly: 1, ruleOnly: 0 }, { budget: 500, threeOnly: 1, ruleOnly: 0 }] },
    { name: "own", defer: [1, 2, 3, 4, 5, 6], deferTowers: 183, differ: 68, rows: [{ budget: 300, threeOnly: 7, ruleOnly: 0 }, { budget: 400, threeOnly: 7, ruleOnly: 0 }, { budget: 500, threeOnly: 7, ruleOnly: 0 }] },
  ] },
  { blocks: 8, instances: 500, sets: [
    { name: "fitted", defer: [9], deferTowers: 89, differ: 12, rows: [{ budget: 300, threeOnly: 0, ruleOnly: 5 }, { budget: 400, threeOnly: 0, ruleOnly: 1 }, { budget: 500, threeOnly: 1, ruleOnly: 1 }] },
    { name: "own", defer: [7], deferTowers: 51, differ: 7, rows: [{ budget: 300, threeOnly: 2, ruleOnly: 2 }, { budget: 400, threeOnly: 2, ruleOnly: 0 }, { budget: 500, threeOnly: 3, ruleOnly: 0 }] },
  ] },
  { blocks: 9, instances: 500, sets: [
    { name: "fitted", defer: [], deferTowers: 0, differ: 0, rows: [{ budget: 300, threeOnly: 0, ruleOnly: 0 }, { budget: 400, threeOnly: 0, ruleOnly: 0 }, { budget: 500, threeOnly: 0, ruleOnly: 0 }] },
    { name: "own", defer: [7], deferTowers: 43, differ: 25, rows: [{ budget: 300, threeOnly: 4, ruleOnly: 3 }, { budget: 400, threeOnly: 7, ruleOnly: 3 }, { budget: 500, threeOnly: 10, ruleOnly: 3 }] },
  ] },
  { blocks: 10, instances: 500, sets: [
    { name: "fitted", defer: [6, 7, 8], deferTowers: 66, differ: 36, rows: [{ budget: 300, threeOnly: 2, ruleOnly: 13 }, { budget: 400, threeOnly: 5, ruleOnly: 8 }, { budget: 500, threeOnly: 7, ruleOnly: 3 }] },
    { name: "own", defer: [7], deferTowers: 19, differ: 11, rows: [{ budget: 300, threeOnly: 2, ruleOnly: 4 }, { budget: 400, threeOnly: 2, ruleOnly: 3 }, { budget: 500, threeOnly: 3, ruleOnly: 0 }] },
  ] },
];
/** The training cells the fitted sets came from: rule rescued / lost against the prior at 500, by h_FF(start), on seeds 1–180. */
export const FITTED_TRAIN_CELLS: { blocks: number; cells: [number, number, number][] }[] = [
  { blocks: 7, cells: [[7, 0, 1]] },
  { blocks: 8, cells: [[4, 2, 0], [5, 3, 0], [6, 6, 0], [9, 0, 1]] },
  { blocks: 9, cells: [[5, 1, 0], [6, 4, 0], [8, 1, 1], [9, 4, 1], [10, 3, 0], [11, 6, 0], [12, 5, 0], [13, 1, 0], [14, 1, 0], [15, 1, 0]] },
  { blocks: 10, cells: [[6, 0, 1], [7, 0, 4], [8, 2, 3], [9, 4, 2], [10, 4, 3], [11, 6, 0], [12, 4, 0], [13, 3, 0], [14, 1, 0], [15, 1, 0]] },
];

/** Exploratory pilot on 9-block towers, seeds 36293–37292: deferring to the prior at h_FF 7 and 8 against at 7 alone (towers only each solves). */
export const DEFER_LOOK_ROWS: { budget: number; wideOnly: number; narrowOnly: number }[] = [
  { budget: 400, wideOnly: 10, narrowOnly: 5 },
  { budget: 450, wideOnly: 9, narrowOnly: 4 },
  { budget: 500, wideOnly: 10, narrowOnly: 4 },
];

export const IMPROVED_CURVE_ROWS: { budget: number; rescued: number; lost: number }[] = [
  { budget: 250, rescued: 62, lost: 5 },
  { budget: 300, rescued: 54, lost: 7 },
  { budget: 325, rescued: 57, lost: 10 },
  { budget: 350, rescued: 57, lost: 11 },
  { budget: 375, rescued: 51, lost: 13 },
];

/** The h_FF(start) = 7 cell of each curve (rescued/lost at each budget of CURVE_BUDGETS), as the runs recorded it. */
export const CURVE_FF7: { rule: [number, number][]; improved: [number, number][] } = {
  rule: [[9, 3], [4, 4], [2, 5], [1, 5], [1, 5]],
  improved: [[3, 3], [1, 6], [1, 8], [2, 9], [1, 10]],
};

export const CURVE_ROWS: { budget: number; rescued: number; lost: number }[] = [
  { budget: 250, rescued: 49, lost: 8 },
  { budget: 300, rescued: 38, lost: 9 },
  { budget: 325, rescued: 34, lost: 11 },
  { budget: 350, rescued: 29, lost: 11 },
  { budget: 375, rescued: 27, lost: 11 },
];
