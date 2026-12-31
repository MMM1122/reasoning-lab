"use client";
import { useMemo } from "react";
import { ScopeNote, TopicPapers } from "@/components/learning/ReadingDesk";
import { useT } from "@/hooks/useT";
import { Callout, FailureList, ModuleHeader, RepresentationTable, Section, SectionNav } from "@/components/learning/Section";
import { Equation } from "@/components/mathematics/Equation";
import { Predict } from "@/components/learning/Predict";
import { Practice } from "@/components/assessment/Practice";
import { BayesLab } from "./BayesLab";
import { BaseRate } from "./BaseRate";
import { HmmLab } from "./HmmLab";
import { ParticleFilter } from "./ParticleFilter";
import { KalmanLab } from "./KalmanLab";
import { SmoothingLab } from "./SmoothingLab";
import { BaumWelchLab } from "./BaumWelchLab";
import { DbnLab } from "./DbnLab";
import { LearnCpt } from "./LearnCpt";
import { StructureLab } from "./StructureLab";
import { CptSensitivityLab } from "./CptSensitivityLab";
import { ElimOrderLab } from "./ElimOrderLab";
import { BeliefPropLab } from "./BeliefPropLab";
import { MrfLab } from "./MrfLab";
import { MeanFieldLab } from "./MeanFieldLab";
import { LearnMrfLab } from "./LearnMrfLab";
import { CrfLab } from "./CrfLab";
import { StructPerceptronLab } from "./StructPerceptronLab";
import { ContrastiveLab } from "./ContrastiveLab";
import { RatioMatchingLab } from "./RatioMatchingLab";
import { NaiveBayesLab } from "./NaiveBayesLab";
import { DecisionTreeLab } from "./DecisionTreeLab";
import { LogisticLab } from "./LogisticLab";
import { PerceptronLab } from "./PerceptronLab";
import { KMeansLab } from "./KMeansLab";
import { EmLab } from "./EmLab";
import { KnnLab } from "./KnnLab";
import { BoostLab } from "./BoostLab";
import { BagLab } from "./BagLab";
import { BiasVarianceLab } from "./BiasVarianceLab";
import { MetropolisLab } from "./MetropolisLab";
import { PageRankLab } from "./PageRankLab";
import { MixingLab } from "./MixingLab";
import { CftpLab } from "./CftpLab";
import { TemperingLab } from "./TemperingLab";
import { NoisyOrLab } from "./NoisyOrLab";
import { InterventionLab } from "./InterventionLab";
import { BN_PRESETS } from "@/data/presets/bayes";
import { enumerationAsk } from "@/lib/algorithms/bayes";

export function BayesPage() {
  const { t } = useT();
  const pred = useMemo(() => {
    const b = BN_PRESETS.find((p) => p.id === "burglary")!.net;
    const a = enumerationAsk(b, "Burglary", { Alarm: true }).posterior;
    const ae = enumerationAsk(b, "Burglary", { Alarm: true, Earthquake: true }).posterior;
    const c = BN_PRESETS.find((p) => p.id === "collider")!.net;
    const z0 = enumerationAsk(c, "Z", {}).posterior;
    const zx = enumerationAsk(c, "Z", { X: true }).posterior;
    return { a, ae, z0, zx };
  }, []);
  return (
    <article>
      <ModuleHeader
        kicker={t("II · Reasoning · Laboratory 06", "II · 推理 · 实验室 06")}
        title={t("Bayesian Universe", "贝叶斯宇宙 (Bayesian Networks)")}
        subtitle={t("How should an agent update its beliefs when it observes something? Bayesian networks make reasoning under uncertainty both principled and computable.", "智能体观察到某事后应如何更新信念？贝叶斯网络让不确定性推理既有原则又可计算。")}
      />
      <ScopeNote topic="bayesian" />
      <SectionNav ids={["motivation", "representation", "math", "experiment", "predict", "failure", "practice", "research"]} />
      <Section id="motivation">
        <p>
          {t(
            "Logic answers “is it true?” but real agents rarely know. A doctor sees a positive test, a security system hears an alarm, a lender sees a missed payment: each observation shifts how plausible the hypotheses are without settling them.",
            "逻辑回答“是否为真”，但真实的智能体很少确知。医生看到阳性结果、安防系统听到警报、贷方看到逾期：每次观察都会改变假设的可信度，但不能确定它们。",
          )}
        </p>
        <p>
          {t(
            "Probability theory tells us how to update, but a full joint distribution over n binary variables needs 2ⁿ − 1 numbers: 1,023 for just 10 variables. Bayesian networks exploit conditional independence so that each variable only needs a table conditioned on its direct parents.",
            "概率论告诉我们如何更新，但 n 个二值变量的完整联合分布需要 2ⁿ − 1 个数：仅 10 个变量就要 1,023 个。贝叶斯网络利用条件独立性，使每个变量只需要以其直接父节点为条件的表。",
          )}
        </p>
      </Section>
      <Section id="representation">
        <RepresentationTable
          rows={[
            { k: t("Input", "输入"), v: t("A directed acyclic graph over random variables, a conditional probability table (CPT) for each node, observed evidence e, and a query variable Q.", "随机变量上的有向无环图、每个节点的条件概率表 (CPT)、观察到的证据 e 以及查询变量 Q。") },
            { k: t("Output", "输出"), v: t("The posterior distribution P(Q | e).", "后验分布 P(Q | e)。") },
            { k: t("State", "状态"), v: t("A belief: a probability for every value of every unobserved variable.", "信念：每个未观察变量每个取值的概率。") },
            { k: t("Assumptions", "假设"), v: t("Each variable is conditionally independent of its non-descendants given its parents (local Markov property). Here: binary variables, ≤ 8 nodes.", "给定父节点时，每个变量与其非后代条件独立（局部马尔可夫性）。此处：二值变量，≤ 8 个节点。") },
            { k: t("Constraints", "约束"), v: t("The graph must be acyclic; every CPT row must sum to 1.", "图必须无环；CPT 每行之和必须为 1。") },
            { k: t("Objective", "目标"), v: t("Compute posteriors exactly (enumeration, variable elimination) or approximately (sampling).", "精确（枚举、变量消元）或近似（采样）地计算后验。") },
          ]}
        />
        <Callout kind="warning">
          {t(
            "An arrow encodes a factorisation, not a proof of causation. Burglary → Alarm can be read causally because we designed it that way, but the same joint distribution could be represented with arrows reversed. Probabilistic dependence ≠ causation.",
            "箭头编码的是因子分解，并非因果证明。Burglary → Alarm 可以按因果解读，因为我们这样设计了它，但同一联合分布也可以用反向箭头表示。概率相关 ≠ 因果。",
          )}
        </Callout>
      </Section>
      <Section id="math">
        <Equation
          tex="P(x_1, \dots, x_n) = \prod_{i=1}^{n} P\big(x_i \mid \mathrm{parents}(X_i)\big)"
          symbols={[
            { symbol: "x_i", meaning: t("a value (true/false) of variable Xᵢ", "变量 Xᵢ 的一个取值（真/假）") },
            { symbol: "\\mathrm{parents}(X_i)", meaning: t("the variables with arrows into Xᵢ", "有箭头指向 Xᵢ 的变量") },
          ]}
        />
        <p>
          {t(
            "Where it comes from: the chain rule P(x₁,…,xₙ) = Πᵢ P(xᵢ | x₁,…,xᵢ₋₁) holds for any order. Ordering variables topologically and applying the local Markov property drops every predecessor except the parents.",
            "来源：链式法则 P(x₁,…,xₙ) = Πᵢ P(xᵢ | x₁,…,xᵢ₋₁) 对任意顺序成立。按拓扑顺序排列变量并应用局部马尔可夫性，就能去掉除父节点外的所有前驱。",
          )}
        </p>
        <Equation
          tex="P(Q \mid e) = \frac{P(Q, e)}{P(e)} = \alpha \sum_{h} P(Q, e, h)"
          symbols={[
            { symbol: "e", meaning: t("observed evidence values", "观察到的证据取值") },
            { symbol: "h", meaning: t("an assignment to all hidden (unobserved, non-query) variables", "所有隐藏变量（未观察、非查询）的一种赋值") },
            { symbol: "\\alpha", meaning: t("normalising constant 1/P(e), so the posterior sums to 1", "归一化常数 1/P(e)，使后验之和为 1") },
          ]}
        />
        <p>
          <strong>{t("Worked example", "算例")}</strong>{" "}
          {t(
            "Burglary network, evidence Alarm = T. P(B, A) = Σ_E P(B)P(E)P(A|B,E) = 0.001·(0.002·0.95 + 0.998·0.94) = 0.000940. P(¬B, A) = 0.999·(0.002·0.29 + 0.998·0.001) = 0.001576. Normalise: 0.000940 / (0.000940 + 0.001576) ≈ 0.374. The JohnCalls and MaryCalls factors sum to 1 and drop out.",
            "盗窃网络，证据 Alarm = 真。P(B, A) = Σ_E P(B)P(E)P(A|B,E) = 0.001·(0.002·0.95 + 0.998·0.94) = 0.000940。P(¬B, A) = 0.999·(0.002·0.29 + 0.998·0.001) = 0.001576。归一化：0.000940 / (0.000940 + 0.001576) ≈ 0.374。JohnCalls 与 MaryCalls 的因子求和为 1 而消去。",
          )}
        </p>
        <Callout kind="established">
          {t(
            "Variable elimination computes the same sums but reorders them: it pushes each summation inward as far as possible and caches the intermediate factors. Its cost is exponential in the largest intermediate factor, which depends on the elimination order. Finding the best order is NP-hard in general.",
            "变量消元计算相同的和，但重排了顺序：尽可能把求和往里推，并缓存中间因子。其代价是最大中间因子大小的指数，取决于消元顺序。一般而言，找最佳顺序是 NP 难的。",
          )}
        </Callout>
      </Section>
      <Section id="experiment" title={t("D–E · Bayesian Network Editor & Inference Explorer", "D–E · 贝叶斯网络编辑器与推断探索器")}>
        <BayesLab />
        <ElimOrderLab />
        <CptSensitivityLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Base-rate neglect: 1,000 simulated individuals", "忽略基础比率：1,000 个模拟个体")}</h3>
        <BaseRate />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Reasoning over time: filtering in a hidden Markov model", "随时间推理：隐马尔可夫模型中的滤波")}</h3>
        <HmmLab />
        <SmoothingLab />
        <BaumWelchLab />
        <DbnLab />
        <ParticleFilter />
        <KalmanLab />
        <LearnCpt />
        <StructureLab />
        <NaiveBayesLab />
        <DecisionTreeLab />
        <LogisticLab />
        <PerceptronLab />
        <KMeansLab />
        <EmLab />
        <KnnLab />
        <BoostLab />
        <BagLab />
        <BiasVarianceLab />
        <NoisyOrLab />
        <BeliefPropLab />
        <MrfLab />
        <MeanFieldLab />
        <LearnMrfLab />
        <ContrastiveLab />
        <RatioMatchingLab />
        <CrfLab />
        <StructPerceptronLab />
        <PageRankLab />
        <MixingLab />
        <CftpLab />
        <MetropolisLab />
        <TemperingLab />
        <h3 className="mt-8 mb-2 font-serif text-xl">{t("Seeing versus doing: interventions and Simpson's paradox", "观察与干预：干预与辛普森悖论")}</h3>
        <InterventionLab />
      </Section>
      <Section id="predict">
        <Predict
          question={{ en: "Alarm = true. You now also learn Earthquake = true. Does P(Burglary) increase or decrease?", zh: "Alarm = 真。你又得知 Earthquake = 真。P(Burglary) 增加还是减少？" }}
          options={[{ en: "Increase", zh: "增加" }, { en: "Decrease", zh: "减少" }, { en: "No change", zh: "不变" }]}
          answer={pred.ae > pred.a ? 0 : pred.ae < pred.a ? 1 : 2}
          explanation={{ en: `It drops from ${pred.a.toFixed(3)} to ${pred.ae.toFixed(3)}: explaining away.`, zh: `它从 ${pred.a.toFixed(3)} 降到 ${pred.ae.toFixed(3)}：解释消除。` }}
        />
        <Predict
          question={{ en: "Collider X → Y ← Z with Y unobserved. Does observing X = true change P(Z)?", zh: "对撞结构 X → Y ← Z，Y 未观察。观察 X = 真会改变 P(Z) 吗？" }}
          options={[{ en: "Yes", zh: "会" }, { en: "No", zh: "不会" }]}
          answer={Math.abs(pred.zx - pred.z0) > 1e-12 ? 0 : 1}
          explanation={{ en: `P(Z) = ${pred.z0.toFixed(3)} and P(Z | X) = ${pred.zx.toFixed(3)}: an unobserved collider blocks the path.`, zh: `P(Z) = ${pred.z0.toFixed(3)}，P(Z | X) = ${pred.zx.toFixed(3)}：未观察的对撞节点阻断了路径。` }}
        />
      </Section>
      <Section id="failure">
        <FailureList
          items={[
            { q: t("When is exact inference infeasible?", "何时精确推断不可行？"), a: t("Exact inference is NP-hard in general. Enumeration is exponential in the number of hidden variables; VE is exponential in the treewidth induced by the elimination order.", "精确推断一般是 NP 难的。枚举的代价随隐藏变量数指数增长；VE 随消元顺序诱导的树宽指数增长。") },
            { q: t("When does rejection sampling fail?", "拒绝采样何时失效？"), a: t("When the evidence is improbable: nearly every sample is discarded. Likelihood weighting or MCMC address this.", "当证据不太可能时：几乎所有样本都被丢弃。似然加权或 MCMC 可解决此问题。") },
            { q: t("Which assumptions matter?", "哪些假设重要？"), a: t("The graph's independence claims. If a missing edge hides a real dependence, every downstream posterior is wrong, however exact the inference.", "图的独立性声明。若缺失的边掩盖了真实依赖，无论推断多精确，下游后验都是错的。") },
            { q: t("Common misconceptions", "常见误解"), a: t("Confusing P(A|B) with P(B|A) (base-rate neglect); believing conditioning always removes dependence (colliders); reading arrows as causation.", "混淆 P(A|B) 与 P(B|A)（忽略基础比率）；以为条件化总能消除相关性（对撞）；把箭头当因果。") },
          ]}
        />
      </Section>
      <Section id="practice">
        <Practice module="bayesian" limit={6} />
      </Section>
      <Section id="research" title={t("Further reading · Research extensions", "课外拓展 · 论文与研究问题")}>
        <TopicPapers topic="bayesian" />
        <Callout kind="speculative">
          {t(
            "A meta-level question: an agent with limited computation must decide which inference to run — exact, approximate, or none — and how many samples to draw. How should it value the precision of a posterior against the cost of computing it? This connects Bayesian inference to decision theory (value of computation).",
            "一个元层面的问题：计算有限的智能体必须决定运行哪种推断——精确、近似或不推断——以及抽多少样本。它应如何权衡后验精度与计算代价？这把贝叶斯推断与决策论（计算的价值）联系起来。",
          )}
        </Callout>
      </Section>
    </article>
  );
}
