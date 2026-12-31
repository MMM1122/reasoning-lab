"use client";
import { useState } from "react";
import { frontiers, frontierReviewed, type Axis, type Frontier } from "@/data/agentFrontier";
import { evaluateFrontier } from "@/lib/algorithms/agentFrontier";
import { useT } from "@/hooks/useT";
import { Callout } from "@/components/learning/Section";
import { TeX } from "@/components/mathematics/TeX";

function FrontierExperiment({ item }: { item: Frontier }) {
  const { t, lang } = useT();
  const pick = (p: [string, string]) => p[lang === "zh" ? 1 : 0];
  const [values, setValues] = useState(() => item.controls.map(c => c.initial));
  const results = evaluateFrontier(item.id, values);
  return (
    <div className="my-5 rounded border border-line bg-surface/60 p-4" data-frontier-experiment={item.id}>
      <h4 className="mb-2 font-serif text-lg">{t("Try it · deterministic teaching model", "动手实验 · 确定性教学模型")}</h4>
      <p className="text-sm text-muted">{pick(item.experiment)}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {item.controls.map((c, i) => (
          <label key={i} className="flex min-w-0 flex-col gap-2 text-sm">
            <span className="flex justify-between gap-2"><span>{pick(c.label)}</span><span className="font-mono text-accent">{Number(values[i].toFixed(2))}</span></span>
            <input className="w-full accent-current" type="range" min={c.min} max={c.max} step={c.step} value={values[i]} aria-label={pick(c.label)}
              onChange={e => setValues(v => v.map((x, j) => j === i ? Number(e.target.value) : x))} />
          </label>
        ))}
      </div>
      <dl aria-live="polite" className="mt-4 divide-y divide-line border-y border-line">
        {results.map((r, i) => (
          <div key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 text-sm">
            <dt className="min-w-0 text-muted">{pick(r.label)}</dt>
            <dd className="font-mono text-fg">{typeof r.value === "string" ? r.value : pick(r.value)}</dd>
          </div>
        ))}
      </dl>
      <button type="button" className="mt-3 rounded border border-line px-3 py-1.5 text-xs hover:border-accent focus-visible:outline focus-visible:outline-accent" onClick={() => setValues(item.controls.map(c => c.initial))}>{t("Reset", "重置")}</button>
    </div>
  );
}

export function FrontierAgents() {
  const { t, lang } = useT();
  const pick = (p: [string, string]) => p[lang === "zh" ? 1 : 0];
  const [selected, setSelected] = useState<Axis>("world");
  const item = frontiers.find(x => x.id === selected) ?? frontiers[0];
  return (
    <div data-frontier-lab>
      <p>{t("These six dimensions describe capabilities that can coexist, not six mutually exclusive agent classes and not an official syllabus. Many foundations predate modern language models; the frontier is how the mechanisms are learned, composed, evaluated and deployed.", "以下六个维度描述可共存的能力，不是六个互斥类别，也不是官方课程大纲。很多数学基础早于现代语言模型；前沿问题在于这些机制如何学习、组合、评估与部署。")}</p>
      <Callout kind="note">{t("Optional research extension. Sources reviewed", "课外研究拓展。资料核查日期")} {frontierReviewed}. {t("Published research, textbooks, courses and provisional preprints are identified individually. All demonstrations below are original simplified teaching models, not reproductions of paper results.", "已发表研究、教材、课程与暂定结论的预印本分别标注。下方演示均为原创简化教学模型，不是论文实验复现。")}</Callout>
      <div className="my-5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3" aria-label={t("Choose a design dimension", "选择设计维度")}>
        {frontiers.map(x => (
          <button type="button" key={x.id} aria-pressed={selected === x.id} onClick={() => setSelected(x.id)}
            className={"min-w-0 rounded border p-3 text-left focus-visible:outline focus-visible:outline-accent " + (selected === x.id ? "border-accent bg-surface-2" : "border-line bg-surface/50 hover:border-accent")}>
            <span className="block text-sm font-medium text-fg">{pick(x.title)}</span>
            <span className="mt-1 block text-xs text-muted">{pick(x.question)}</span>
          </button>
        ))}
      </div>
      <div className="border-t border-line pt-4" data-frontier-axis={item.id}>
        <h3 className="font-serif text-2xl">{pick(item.title)}</h3>
        <p className="mt-2 text-sm text-accent">{pick(item.bridge)}</p>
        <p>{pick(item.mechanism)}</p>
        <TeX block>{item.equation}</TeX>
        <Callout kind="warning">{pick(item.distinction)}</Callout>
        <FrontierExperiment key={item.id} item={item} />
        <h4 className="mt-4 font-medium">{t("Where it breaks", "失效条件")}</h4>
        <p>{pick(item.failure)}</p>
        <h4 className="mt-5 font-medium">{t("Continue in the existing laboratories", "进入本站已有实验室")}</h4>
        <div className="my-2 flex flex-wrap gap-2">
          {item.links.map(l => <a key={l.href} className="rounded border border-line px-3 py-1.5 text-sm text-accent hover:border-accent" href={l.href}>{pick(l.label)} →</a>)}
        </div>
        <h4 className="mt-5 font-serif text-lg">{t("Reading path", "阅读路径")}</h4>
        <div className="my-2 divide-y divide-line border-y border-line">
          {item.sources.map(s => (
            <div key={s.url} className="py-3">
              <p className="m-0 text-xs text-muted">{lang === "zh" ? s.zhLabel : s.label}</p>
              <a href={s.url} target="_blank" rel="noreferrer" className="break-words font-medium text-accent hover:underline" lang="en">{s.title}</a>
              <p className="m-0 mt-1 text-sm text-muted">{pick(s.note)}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-6 border-t border-line pt-4">
        <h4 className="font-serif text-xl">{t("Composition, not a leaderboard", "组合设计，而非排行榜")}</h4>
        <p>{t("A practical agent might learn predictions, maintain beliefs, select calculations, propose actions, verify constraints, delegate with provenance, execute and write results to memory. Integration may include a hierarchical controller or tool harness (permissions, timeouts, retries, logs and human escalation). These are cross-cutting system choices, not a seventh mutually exclusive architecture.", "一个实际智能体可以学习预测、维护信念、选择计算、提出动作、核对约束、带来源委派、执行并写入结果。集成层还可能包括层次控制器或工具执行框架（权限、超时、重试、日志和人工升级）。它们是横跨各维度的系统选择，而非第七个互斥架构。")}</p>
        <p>{t("Evaluate every composition against simpler baselines on shared held-out tasks: task success and expected loss; information and compute costs; calibration under distribution shift; violation and false-block rates; latency; and memory/communication budgets. Report failure cases, not just average scores.", "在相同留出任务上将每个组合与更简单基线比较：任务成功率、期望损失、信息和计算成本、分布变化下的校准、安全违规与误拦截率、延迟以及记忆与通信预算。报告失败情形，而非只报告平均成绩。")}</p>
      </div>
    </div>
  );
}
