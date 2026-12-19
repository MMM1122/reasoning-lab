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
  },
  {
    id: "prereg",
    block: "data-select-prereg",
    question: { en: "Does the selection rule hold in a pre-registered test on fresh seeds?", zh: "选择规则在新种子上的预注册检验中站得住吗？" },
    result: { en: "The right direction (6 rescued, 1 lost) but not clear (p = 0.125): a small effect at most.", zh: "方向对（救回 6 个、丢 1 个）但不明确（p = 0.125）：至多是个小效应。" },
    verdict: "weak",
    replication: "partly",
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
];
