"use client";
import { protocol, chapterURL } from "@/data/readings";
import Link from "next/link";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { Equation } from "@/components/mathematics/Equation";

export function FogGuide() {
  const { t } = useT();
  return (
    <div className="mt-5">
      <h3 className="font-serif text-xl">{t("How much is one more observation worth?", "多看一眼，值多少钱？")}</h3>
      <p>
        {t(
          "Start with the useful check preset. North has probability 0.75 after the first beacon. If you act now, expected loss is 2.50. An independent 92% accurate scout is strong enough to override this beacon. With one junction left, scanning costs 0.80 + 10 × 0.08 = 1.60 in expectation. Set the horizon to one to verify the 0.90 saving before compute charges. Lower scan accuracy to 75%. Even a contradictory report would only bring the belief to a tie, so the planner skips the fee.",
          "选择“复核纠错”。第一个信标把北线概率推到 0.75，直接走的预计损失是 2.50。独立侦察工具的准确率为 92%，足以在意见冲突时改变选择。只看当前路口，预计复核损失为 0.80 + 10 × 0.08 = 1.60。把前瞻调到 1，验证扣除计算费之前节省的 0.90。再把复核准确率降至 75%。此时即使报告相反，也只能让双方概率打平，规划器会省下复核费。",
        )}
      </p>
      <Predict
        question={{
          en: "A second agent forwards the exact same beacon report. With a 50% prior and a 75% accurate beacon pointing north, what is the correct probability now?",
          zh: "第二位智能体原样转发了同一条信标报告。先验为 50%，准确率 75% 的信标指向北线。现在北线概率是多少？",
        }}
        options={[
          { en: "50%", zh: "50%" },
          { en: "75%", zh: "75%" },
          { en: "90%", zh: "90%" },
        ]}
        answer={1}
        explanation={{
          en: "The original evidence still counts once. Two independent confirmations at 75% would give 90%. The echo preset trusts the copy as a 92% accurate scout and jumps to 97.2%. Rejecting the duplicate keeps 75%.",
          zh: "原始证据仍然有效，只计一次。两次条件独立且准确率均为 75% 的一致报告才会得到 90%。“同源回声”把副本误当作准确率 92% 的侦察报告，置信度升到 97.2%。按来源去重后仍是 75%。",
        }}
      />
      <details className="border-y border-line py-3">
        <summary className="cursor-pointer text-accent">
          {t("POMDP, rolling horizon and the compute ledger", "POMDP、滚动规划与计算成本")}
        </summary>
        <p>
          {t(
            "At each junction, the hidden state is which route is clear. The agent may buy one noisy observation before moving. Weather changes independently of the route. The two-state transition model can be known, estimated with one extra count per outcome, or deliberately wrong.",
            "每个路口的隐藏状态是畅通方向。出发前可以付费多观测一次，所选路线不影响天气变化。两状态转移模型可以设为已知、用每种结果加一次计数的平滑估计，或刻意设错。",
          )}
        </p>
        <Equation
          tex="q=(1-r)b+r(1-b),\qquad b'=\frac{qL_N}{qL_N+(1-q)L_S}"
          symbols={[
            {
              symbol: "b,q,b'",
              meaning: t(
                "Previous north belief, predicted north probability, updated belief after the cue",
                "上轮北线信念、预测概率、收到信标后的概率",
              ),
            },
            { symbol: "r", meaning: t("Assumed probability that the clear side flips", "模型假设的畅通方向切换概率") },
            {
              symbol: "L_N,L_S",
              meaning: t("Probability of this cue given that north or south is clear", "北线或南线畅通时出现当前信标的概率"),
            },
          ]}
        />
        <p>
          {t(
            "The cue policy follows the current signal. The filter keeps the posterior and chooses the more likely side, breaking ties north. Both are free baselines. The fixed planner compares scanning with skipping whenever possible. The adaptive policy pays one unit to check for conflicting evidence or error risk at least as high as the threshold. Both planners reject known copies and fall back to the filter if resources run out.",
            "信标策略只跟随当前信号。滤波策略保留后验并选择概率更高的一侧，平局选北。这两种基线不收计算费。固定规划只要条件允许就比较复核与跳过。自适应策略花一个单位检查信标是否与预测冲突，或者误判概率是否达到阈值。两种规划策略都会拒绝已知副本，资源用完后回退到滤波。",
          )}
        </p>
        <p>
          {t(
            "One expanded belief node costs one unit. With enough calls, depth two costs 1 + 2 + 4 = 7 nodes. Two future beacons follow a skip. Two scout reports times two future beacons follow a scan. Search depth shrinks to fit the remaining budget. Total loss includes 10 per error, each scan fee and all work at the unit price. The price changes the score, not the threshold policy. Units are a teaching convention, not tokens or milliseconds.",
            "每展开一个信念节点计一个单位。复核充足时，两层树需 1 + 2 + 4 = 7 个节点。跳过后有两种下轮信标，复核后有两种侦察结果各接两种信标。预算不足时缩短前瞻。总损失计入每次错误的 10、复核费与所有计算费。单价影响评分，不改变阈值规则。单位是教学约定，不等同于 token 或毫秒。",
          )}
        </p>
      </details>
      <details className="border-b border-line py-3">
        <summary className="cursor-pointer text-accent">
          {t("From the scout to LLM agents · tools, memory and delegation", "从侦察工具到大模型智能体 · 工具、记忆与委派")}
        </summary>
        <p>
          {t(
            "A language agent might read a dispatch note, request a traffic report, check its source, then revise its itinerary. This sandbox uses explicit rules and a local sensor. There is no LLM, remote MCP server, generated reasoning trace or second autonomous planner.",
            "语言智能体可以阅读调度单，调用路况工具，核对来源，再修订路线。这里运行的是明确的规则与本地传感器，未接入大模型、远程 MCP 服务或第二个自主规划器。",
          )}
        </p>
        <ul>
          <li>
            {t(
              "Context and memory. A numeric belief can summarize this small model. In a larger task, retrieval can supply dated reports to a generator. Keep source, timestamp and scope so the agent can discard obsolete evidence. A retrieved passage alone is not a posterior.",
              "上下文与记忆。这里一个概率就能概括小模型的信念。复杂任务中，RAG 可以把检索到的历史报告放入生成模型的上下文。保留来源、日期和适用范围，才能判断信息是否过期。检索到的文本本身并不代表后验概率。",
            )}
          </li>
          <li>
            {t(
              "Tool use. MCP can expose tools and resources. The calling policy still needs to decide whether a result is timely, independent and worth its fee. Compare the two echo settings while holding the seed fixed.",
              "工具调用。MCP 可以提供工具与资源接口。调用方仍要判断结果是否及时、是否独立、是否值回复核费。固定种子，对比同源转述和按来源去重。",
            )}
          </li>
          <li>
            {t(
              "Delegation and verification. Two agents can cite a single report. Ask for source IDs before combining votes. Compare Brier scores and errors separately. A shared mistake can raise confidence without changing the chosen route.",
              "委派与验证。两个智能体可能引用同一份报告。合并投票前先查来源编号。分开比较 Brier 评分和错误次数，共同犯错可能只改变置信度，路线却不变。",
            )}
          </li>
        </ul>
        <div className="flex flex-wrap gap-4 text-sm underline">
          <a href={chapterURL("mdp")} target="_blank" rel="noreferrer">{t("Textbook §12.5 ↗","教材 §12.5 ↗")}</a>
          <a href={protocol} target="_blank" rel="noreferrer">{t("MCP technical documentation ↗","MCP 技术文档 ↗")}</a>
          <a href="#research">{t("Optional papers · ReAct, RAG & tool evaluation ↓","课外拓展 · ReAct、RAG 和工具评测论文 ↓")}</a>
        </div>
      </details>
      <p className="text-sm text-muted">
        {t(
          "Research extension · Can the same threshold survive faster changes? Compare the fitted and static models before tuning it. Continue in the ",
          "研究延伸 · 当环境变化加快，同一个阈值还有效吗？先对比拟合与静态模型，再调整阈值。继续进入",
        )}
        <Link className="underline" href="/meta-reasoning">
          {t("Meta-Reasoning Lab", "元推理实验室")}
        </Link>
        {t(".", "。")}
      </p>
    </div>
  );
}
