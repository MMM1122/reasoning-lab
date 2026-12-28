"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { Slider } from "@/components/simulation/StatePanel";
import { ATTRIBUTES, best, bestMargin, dominators, normalise, PROJECTS, utility, WEIGHT_SAMPLES, winTable, type Attribute, type MautRow } from "@/lib/algorithms/maut";

const f2 = (x: number) => x.toFixed(2);
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;

function useNames() {
  const { t } = useT();
  return {
    project: (id: string) =>
      ({ theory: t("theory paper", "理论论文"), benchmark: t("benchmark", "基准测试"), replication: t("replication", "复现研究"), tool: t("software tool", "软件工具"), survey: t("survey", "综述") })[id] ?? id,
    attribute: (a: Attribute) => ({ impact: t("impact", "影响"), feasibility: t("feasibility", "可行性"), interest: t("interest", "兴趣"), learning: t("learning", "学习收获") })[a],
  };
}

/** Weigh the attributes and see which project the additive utility picks. */
export function MautExplorer({ initialWeights = [5, 5, 5, 5] }: { initialWeights?: number[] }) {
  const { t } = useT();
  const names = useNames();
  const [raw, setRaw] = useState<number[]>(initialWeights);
  const w = normalise(raw);
  const win = best(w);
  const us = PROJECTS.map((o) => utility(o, w));
  return (
    <div className="space-y-2 border border-line p-3" data-maut={`${raw.join(",")}|${win.id}|${us.map(f2).join(",")}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        {ATTRIBUTES.map((a, i) => (
          <div key={a} className="w-40">
            <Slider label={names.attribute(a)} value={raw[i]} min={0} max={10} onChange={(v) => setRaw(raw.map((x, j) => (j === i ? v : x)))} format={(v) => `${v} → ${f2(w[i])}`} />
          </div>
        ))}
      </div>
      <p className="font-mono text-[11px] text-muted">{t("each slider is a raw importance; the weights used are these divided by their sum", "每个滑块是原始重要程度；所用权重是它们除以总和")}</p>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">{t("project", "项目")}</th>
              {ATTRIBUTES.map((a) => (
                <th key={a} className="pr-3 font-normal">
                  {names.attribute(a)}
                </th>
              ))}
              <th className="pr-3 font-normal">U</th>
              <th className="font-normal">{t("dominated by", "被谁支配")}</th>
            </tr>
          </thead>
          <tbody>
            {PROJECTS.map((o, k) => (
              <tr key={o.id} className={`border-t border-line ${o === win ? "text-solution" : ""}`}>
                <td className="pr-3">{names.project(o.id)}</td>
                {o.scores.map((x, i) => (
                  <td key={i} className="pr-3">
                    {x}
                  </td>
                ))}
                <td className="pr-3">{f2(us[k])}</td>
                <td className="text-muted">{dominators(o).map(names.project).join(", ") || "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-xs">
        U({names.project(win.id)}) = {win.scores.map((x, i) => `${f2(w[i])}·${x}`).join(" + ")} = <span className="text-solution">{f2(utility(win, w))}</span>
      </p>
      <p className="text-sm">
        {t(
          `With these weights the ${names.project(win.id)} has the highest utility. Dominated options can be crossed off before any weights are chosen: if another option is at least as good on every attribute and better on one, no non-negative weights can make the dominated one strictly best.`,
          `在这组权重下，${names.project(win.id)}的效用最高。被支配的选项在选择权重之前就可以划掉：如果另一个选项在每个属性上都不差、并在某个属性上更好，那么任何非负权重都不能让被支配的选项严格最佳。`,
        )}
      </p>
    </div>
  );
}

/** How often each project is best when the weights are drawn at random. */
export function MautTable({ rows = winTable() }: { rows?: MautRow[] }) {
  const { t } = useT();
  const names = useNames();
  const tool = PROJECTS.find((o) => o.id === "tool")!;
  const m = bestMargin(tool);
  return (
    <div className="space-y-2" data-maut-table={rows.map((r) => `${r.id}:${r.wins}`).join(";")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("project", "项目")}</th>
              <th className="pr-3 font-normal">{t("best under random weights", "随机权重下最佳")}</th>
              <th className="pr-3 font-normal">{t("top score on", "最高分属性数")}</th>
              <th className="font-normal">{t("equal weights U", "等权重 U")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-line">
                <td className="pr-3">{names.project(r.id)}</td>
                <td className="pr-3">{pct(r.wins)}</td>
                <td className="pr-3">{r.topOn}</td>
                <td>{f2(r.equal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t(`${WEIGHT_SAMPLES.toLocaleString("en-US")} seeded weight vectors drawn uniformly from all weights that sum to 1`, `${WEIGHT_SAMPLES.toLocaleString("en-US")} 个带种子的权重向量，从所有和为 1 的权重中均匀抽取`)}</p>
      <p className="text-sm">
        {t(
          `The survey is dominated, so it never wins. The software tool is dominated by nothing and scores 6.00 with equal weights, level with the replication, yet it never wins either. Checking every weighting in steps of 1/60, its best margin over all the others is ${f2(m.margin)}: at the most it ties, at weights (${m.at.map(f2).join(", ")}). Whatever the tool is good at, some other project, or the theory paper weighed against the benchmark, does better. An additive utility rewards options on the outer edge of what is achievable, and a middling all-rounder can lose under every weighting. This rests on the additive form: if a weak score on any attribute were unacceptable (a non-additive utility), the all-rounder could win.`,
          `综述被支配，所以从不获胜。软件工具不被任何选项支配，等权重时得 6.00，与复现研究持平，但它同样从不获胜。按 1/60 的步长检查每一组权重，它相对所有其他选项的最大优势为 ${f2(m.margin)}：最多只能打平，出现在权重（${m.at.map(f2).join(", ")}）处。无论工具擅长什么，总有别的项目（或理论论文与基准测试之间的权衡）做得更好。加性效用奖励位于可达范围外缘的选项，一个样样中等的选项可能在每一组权重下都输。这依赖于加性形式：如果任何属性得分过低都不可接受（非加性效用），样样中等的选项就可能获胜。`,
        )}
      </p>
    </div>
  );
}

/** Multi-attribute utility in the Decision Theory Lab. */
export function MautLab() {
  const { t } = useT();
  const names = useNames();
  const [revealed, setRevealed] = useState(false);
  const rows = useMemo(() => winTable(), []);
  const toolWins = rows.find((r) => r.id === "tool")!.wins;
  return (
    <div className="space-y-3 border-t border-line pt-4" data-maut-lab>
      <h3 className="font-medium">{t("Several attributes at once: additive utility", "同时考虑多个属性：加性效用")}</h3>
      <p className="text-sm">
        {t(
          "Choosing a research project means trading off impact, feasibility, interest and what you would learn. A multi-attribute utility turns that into one number: score each option on each attribute, choose weights for how much each attribute matters, and add up, U(o) = Σ w_i · x_i(o). The additive form assumes the attributes are preferentially independent (how much you care about feasibility does not depend on the impact level), and the weights only make sense together with the score scales. The projects and scores below are an invented example.",
          "选择研究项目意味着在影响、可行性、兴趣和学习收获之间权衡。多属性效用（multi-attribute utility）把它变成一个数：给每个选项在每个属性上打分，为每个属性的重要程度选权重，然后求和，U(o) = Σ w_i · x_i(o)。加性形式假设各属性偏好独立（你对可行性的在意程度不取决于影响的高低），而且权重只有与打分尺度一起才有意义。下面的项目和分数是虚构的例子。",
        )}
      </p>
      <MautExplorer />
      <Predict
        question={{
          en: `The ${names.project("tool")} is dominated by no other project and, with equal weights, scores 6.00, level with the replication. If the four weights are drawn at random, how often is it the best project?`,
          zh: `${names.project("tool")}不被任何其他项目支配，等权重时得 6.00，与复现研究持平。如果四个权重随机抽取，它有多大比例是最佳项目？`,
        }}
        options={[
          { en: "About a quarter: it is never bad at anything", zh: "约四分之一：它在任何方面都不差" },
          { en: "About 10%", zh: "约 10%" },
          { en: "About 2%", zh: "约 2%" },
          { en: "Never", zh: "从不" },
        ]}
        answer={toolWins === 0 ? 3 : toolWins < 0.05 ? 2 : toolWins < 0.17 ? 1 : 0}
        explanation={{
          en: `${toolWins === 0 ? "Never" : pct(toolWins)}, in ${WEIGHT_SAMPLES.toLocaleString("en-US")} seeded weightings. Not being dominated is necessary for winning under some weights, but not sufficient: the table below shows why.`,
          zh: `在 ${WEIGHT_SAMPLES.toLocaleString("en-US")} 组带种子的权重中，${toolWins === 0 ? "从未获胜" : pct(toolWins)}。不被支配是在某些权重下获胜的必要条件，但不是充分条件：下表说明原因。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <MautTable rows={rows} />}
    </div>
  );
}
