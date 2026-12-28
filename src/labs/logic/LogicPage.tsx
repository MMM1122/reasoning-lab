"use client";
import { ScopeNote, TopicPapers } from "@/components/learning/ReadingDesk";
import { useT } from "@/hooks/useT";
import { Callout, FailureList, ModuleHeader, RepresentationTable, Section, SectionNav } from "@/components/learning/Section";
import { Equation } from "@/components/mathematics/Equation";
import { Predict } from "@/components/learning/Predict";
import { Practice } from "@/components/assessment/Practice";
import { LogicTabs } from "./LogicLab";

export function LogicPage() {
  const { t } = useT();
  return (
    <article>
      <ModuleHeader
        kicker={t("I · Representation · Laboratory 02", "I · 表示 · 实验室 02")}
        title={t("Logic Laboratory", "逻辑实验室 (Propositional Logic)")}
        subtitle={t("A language precise enough that a machine can decide what follows from what.", "一种足够精确的语言，使机器能够判断什么能从什么推出。")}
      />
      <ScopeNote topic="logic" />
      <SectionNav ids={["motivation", "representation", "math", "experiment", "predict", "failure", "practice", "research"]} />
      <Section id="motivation">
        <p>{t("An agent that knows “if it rains the ground gets wet” and “it is raining” should conclude “the ground is wet” — and should not conclude “it rained” from “the ground is wet”. Natural language blurs these; logic makes them checkable.", "知道“下雨地面会湿”和“正在下雨”的智能体应推出“地面湿了”——而不应从“地面湿了”推出“下过雨”。自然语言会模糊这些；逻辑使它们可检验。")}</p>
      </Section>
      <Section id="representation">
        <RepresentationTable
          rows={[
            { k: t("Input", "输入"), v: t("Sentences built from atoms with ¬, ∧, ∨, →, ↔; a knowledge base KB; a query α.", "由原子与 ¬、∧、∨、→、↔ 构成的语句；知识库 KB；查询 α。") },
            { k: t("Output", "输出"), v: t("Truth values, satisfiability, equivalence, or whether KB ⊨ α.", "真值、可满足性、等价性，或 KB ⊨ α 是否成立。") },
            { k: t("State", "状态"), v: t("A model (an assignment of T/F to every atom); for forward chaining, the set of inferred atoms and the agenda.", "模型（对每个原子赋 T/F）；前向链接中为已推出原子集合与议程。") },
            { k: t("Assumptions", "假设"), v: t("Two truth values; a finite set of atoms; for forward chaining, definite Horn clauses only.", "二值；有限原子集；前向链接只用确定 Horn 子句。") },
          ]}
        />
        <table className="my-3 w-full border border-line text-sm">
          <tbody>
            {[
              [t("Truth", "真"), t("A sentence is true or false in a particular model.", "语句在特定模型中为真或假。")],
              [t("Validity", "有效性"), t("True in every model (P ∨ ¬P).", "在所有模型中为真（P ∨ ¬P）。")],
              [t("Satisfiability", "可满足性"), t("True in at least one model.", "至少在一个模型中为真。")],
              [t("Entailment", "蕴涵"), t("KB ⊨ α: every model of KB is a model of α (semantic).", "KB ⊨ α：KB 的每个模型都是 α 的模型（语义）。")],
              [t("Inference", "推理"), t("KB ⊢ α: α is derived by a procedure such as forward chaining (syntactic). Sound if ⊢ implies ⊨; complete if ⊨ implies ⊢.", "KB ⊢ α：α 通过前向链接等过程推导出（语法）。若 ⊢ 蕴含 ⊨ 则可靠；若 ⊨ 蕴含 ⊢ 则完备。")],
              [t("Equivalence", "等价"), t("α ≡ β: same truth value in every model.", "α ≡ β：在每个模型中真值相同。")],
            ].map(([a, b]) => (
              <tr key={a} className="border-t border-line">
                <td className="w-40 px-3 py-1.5 font-mono text-accent">{a}</td>
                <td className="px-3 py-1.5">{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Section id="math">
        <Equation tex="P \rightarrow Q \;\equiv\; \neg P \lor Q \qquad\quad KB \models \alpha \iff KB \land \neg\alpha \text{ is unsatisfiable}" symbols={[{ symbol: "\\models", meaning: t("entails (semantic consequence)", "蕴涵（语义推论）") }, { symbol: "\\equiv", meaning: t("logically equivalent", "逻辑等价") }]} />
        <p>{t("Why P → Q is true when P is false: the implication only promises something about the cases where P holds. A promise “if it rains, I bring an umbrella” is not broken on dry days.", "为什么 P 为假时 P → Q 为真：蕴含只对 P 成立的情形作出承诺。“如果下雨我就带伞”的承诺在晴天不会被违背。")}</p>
        <p>
          <strong>{t("Example", "示例")}</strong> {t("KB = {P → Q, Q}. Models of KB over (P, Q): (T, T) and (F, T). α = P is false in (F, T), so KB ⊭ P. With KB = {P → Q, P}, the only model is (T, T), where Q is true, so KB ⊨ Q.", "KB = {P → Q, Q}。KB 在 (P, Q) 上的模型：(T, T) 与 (F, T)。α = P 在 (F, T) 中为假，所以 KB ⊭ P。若 KB = {P → Q, P}，唯一模型为 (T, T)，Q 为真，所以 KB ⊨ Q。")}
        </p>
        <Callout kind="established">{t("Forward chaining is sound and complete for definite Horn clauses, and runs in time linear in the size of the KB. The top-down procedure (backward chaining) is also sound and complete for definite clauses over finitely many atoms, provided depth-first search uses a loop check; without one it can run forever on cyclic rules. Full propositional entailment is co-NP-complete; truth tables take 2ⁿ rows.", "前向链接对确定 Horn 子句可靠且完备，运行时间与 KB 大小成线性。自顶向下过程（反向链接）对有限个原子上的确定子句同样可靠且完备，前提是深度优先搜索带有环路检查；没有环路检查时，遇到有环的规则可能永远运行下去。一般命题蕴涵是 co-NP 完全的；真值表需要 2ⁿ 行。")}</Callout>
      </Section>
      <Section id="experiment" title={t("D–E · Logic Workbench", "D–E · 逻辑工作台")}>
        <LogicTabs />
      </Section>
      <Section id="predict">
        <Predict
          question={{ en: "KB: Rain → WetGround, WetGround. Does the KB entail Rain?", zh: "KB：Rain → WetGround，WetGround。KB 蕴涵 Rain 吗？" }}
          options={[{ en: "Yes", zh: "是" }, { en: "No", zh: "否" }]}
          answer={1}
          explanation={{ en: "No. The model Rain = F, WetGround = T satisfies the KB. Implication does not imply its converse.", zh: "否。模型 Rain = F、WetGround = T 满足 KB。蕴含不意味着其逆命题。" }}
        />
      </Section>
      <Section id="failure">
        <FailureList
          items={[
            { q: t("When does forward chaining fail?", "前向链接何时失效？"), a: t("It cannot use disjunctions or negations (non-Horn knowledge): from A ∨ B, ¬A it cannot derive B. Use resolution or model checking.", "它无法利用析取或否定（非 Horn 知识）：不能从 A ∨ B、¬A 推出 B。需用归结或模型检查。") },
            { q: t("When is model checking infeasible?", "模型检查何时不可行？"), a: t("Truth tables grow as 2ⁿ: 50 atoms give 10¹⁵ rows. SAT solvers exploit structure instead.", "真值表以 2ⁿ 增长：50 个原子有 10¹⁵ 行。SAT 求解器利用结构来解决。") },
            { q: t("Misconceptions", "误解"), a: t("“Not derived” means “false” (it means not entailed). “P → Q means P causes Q.” Material implication is purely truth-functional.", "“未推出”意味着“假”（实际意味着不被蕴涵）。“P → Q 表示 P 导致 Q。”实质蕴含纯粹是真值函数。") },
          ]}
        />
      </Section>
      <Section id="practice">
        <Practice module="logic" limit={6} />
      </Section>
      <Section id="research" title={t("Further reading · Research extensions", "课外拓展 · 论文与研究问题")}>
        <TopicPapers topic="logic" />
        <Callout kind="speculative">{t("Logical agents can derive conclusions but cannot weigh them. Combining logical structure with uncertainty (probabilistic logic) and with resource limits (when to stop deriving) remains an active research area.", "逻辑智能体能推出结论但不能权衡它们。把逻辑结构与不确定性（概率逻辑）以及资源限制（何时停止推导）相结合，仍是活跃的研究领域。")}</Callout>
      </Section>
    </article>
  );
}
