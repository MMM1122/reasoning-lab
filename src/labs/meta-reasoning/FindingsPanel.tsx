"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { FINDINGS, PLANNING_FINDINGS, chanceReport, preregRows, findingsRows, type FindingReplication, type FindingVerdict } from "@/data/findings";
import { buttonClass, selectClass } from "@/components/simulation/Controls";
import { toCSV } from "@/lib/statistics/stats";
import { download } from "@/lib/persistence/download";

type Filter = "all" | "gain" | "rest" | "prereg";

/** The whole record of a lab's experiments in one table, nulls and losses included. */
export function FindingsPanel({ kind = "meta" }: { kind?: "meta" | "planning" }) {
  const { t } = useT();
  const FINDINGS_ = kind === "meta" ? FINDINGS : PLANNING_FINDINGS;
  const [filter, setFilter] = useState<Filter>("all");
  const verdictName: Record<FindingVerdict, string> = { gain: t("clear gain", "明确收益"), weak: t("weak or a trade-off", "微弱或有取舍"), none: t("no gain", "无收益"), loss: t("loses", "更差") };
  const verdictClass: Record<FindingVerdict, string> = { gain: "text-solution", weak: "text-warn", none: "text-muted", loss: "text-err" };
  const repName: Record<FindingReplication, string> = { yes: t("yes", "是"), partly: t("partly", "部分"), no: t("no", "否"), untried: t("not tried", "未尝试") };
  const count = (v: FindingVerdict) => FINDINGS_.filter((f) => f.verdict === v).length;
  const rows = FINDINGS_.filter((f) => filter === "all" || (filter === "gain" ? f.verdict === "gain" || f.verdict === "weak" : filter === "rest" ? f.verdict === "none" || f.verdict === "loss" : !!f.test?.preregistered));
  // a block may be hidden behind a choice in its panel: the panel opens it on this event, then we scroll once it renders
  const go = (block: string) => {
    window.dispatchEvent(new CustomEvent("findings-go", { detail: block }));
    requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector(`[${block}]`)?.scrollIntoView({ behavior: "smooth", block: "start" })));
  };
  return (
    <div className="space-y-2 border border-line bg-surface/70 p-3 text-[13px]" data-findings={kind}>
      <p className="text-xs text-muted" data-findings-counts={`${FINDINGS_.length}|${count("gain")}|${count("weak")}|${count("none")}|${count("loss")}`}>
        {kind === "planning" ? t(
          `The record so far: ${FINDINGS_.length} questions asked of the CDCL settings and the merge-and-shrink shrink rules, with ${count("gain")} clear gains, ${count("weak")} weak or trade-off results, ${count("none")} with no gain and ${count("loss")} where the idea made things worse. Every gain was found on one kind of problem or at one bound, and none has been shown to carry over to every problem family or bound we tried. Each row can be rerun in its block above; these are observations on this lab's generated problems, not general claims about SAT solvers or abstractions.`,
          `目前的记录：对 CDCL 设置和 merge-and-shrink 收缩规则提出了 ${FINDINGS_.length} 个问题，其中 ${count("gain")} 个明确收益，${count("weak")} 个微弱或有取舍，${count("none")} 个无收益，${count("loss")} 个让情况变差。每个收益都是在一类问题或一个界上发现的，没有一个被证明能迁移到我们试过的每个问题族或界。每一行都可以在上面对应的区块中重新运行；这些是本实验室生成问题上的观察，不是关于 SAT 求解器或抽象的一般结论。`,
        ) : t(
          `The record so far: ${FINDINGS_.length} questions asked of the portfolio, with ${count("gain")} clear gains, ${count("weak")} weak or trade-off results, ${count("none")} with no gain and ${count("loss")} where the idea made things worse. Every clear gain came from doing less meta-reasoning or from choosing a better member, not from a controller that reconsiders during search. Every row can be rerun in its block above; these are observations on this lab's generated domains, not general claims about meta-reasoning.`,
          `目前的记录：对组合提出了 ${FINDINGS_.length} 个问题，其中 ${count("gain")} 个明确收益，${count("weak")} 个微弱或有取舍，${count("none")} 个无收益，${count("loss")} 个让情况变差。每个明确收益都来自做更少的元推理或选择更好的成员，而不是来自在搜索中重新考虑的控制器。每一行都可以在上面对应的区块中重新运行；这些是本实验室生成领域上的观察，不是关于元推理的一般结论。`,
        )}
      </p>
      {(() => {
        const c = chanceReport([FINDINGS, PLANNING_FINDINGS]);
        const r2 = (x: number) => (x < 0.001 ? "< 0.001" : x.toFixed(3));
        const pre = c.preregistered.map((x) => `${x.id} p = ${r2(x.p)} → ${r2(x.holm)}`).join(", ");
        return (
          <p className="text-xs text-muted" data-findings-chance={`${c.questions}|${c.gains}|${c.expected.toFixed(2)}|${c.preregistered.filter((x) => x.holm < 0.05).length}`}>
            {t(
              `Could the gains be luck? The two records ask ${c.questions} questions and record ${c.gains} clear gains. If no idea worked and each question had a 5% chance of a false gain, about ${c.expected.toFixed(1)} would be expected, and ${c.gains} or more would happen with probability ${r2(c.pAtLeast)}; but most rows report no formal test, so this is a rough check, not a correction. The gains that held up on new seeds or domains (${c.replicated.join(", ")}) are the ones least likely to be luck. Only the pre-registered sign tests can be corrected properly: Holm's correction over them gives ${pre}.`,
              `这些收益会是运气吗？两份记录共提出 ${c.questions} 个问题，记录了 ${c.gains} 个明确收益。如果没有任何想法有效、每个问题有 5% 的概率出现虚假收益，预期约有 ${c.expected.toFixed(1)} 个，而出现 ${c.gains} 个或更多的概率为 ${r2(c.pAtLeast)}；但大多数行没有报告正式检验，所以这只是粗略检查，不是校正。在新种子或领域上成立的收益（${c.replicated.join(", ")}）最不可能是运气。只有预注册的符号检验能被正确校正：对它们做 Holm 校正 (Holm correction) 得到 ${pre}。`,
            )}
          </p>
        );
      })()}
      <details className="text-xs text-muted" data-findings-howto>
        <summary className="cursor-pointer text-accent">{t("How to read the record", "如何阅读这份记录")}</summary>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          <li>{t("Clear gain: better on the instances measured, with no loss found on them, and checked on held-out instances where the experiment had them. It is not a claim of statistical significance unless the row reports a test or an interval.", "明确收益：在测量的实例上更好，在这些实例上没有发现损失，且在实验有留出实例时也在其上检查过。除非该行报告了检验或区间，否则它不是统计显著性的断言。")}</li>
          <li>{t("Weak or a trade-off: the right direction but not clear, or a gain in one place paid for in another (more work, more failures, another domain).", "微弱或有取舍：方向对但不明确，或者一处的收益要在另一处付出代价（更多工作、更多失败、另一个领域）。")}</li>
          <li>{t("No gain: within the noise of the instances we tried. Worse: more work or more failures than the default on the instances we tried.", "无收益：在我们试过的实例的噪声范围内。更差：在我们试过的实例上比默认设置需要更多工作或更多失败。")}</li>
          <li>{t("Held up: rerun on fresh seeds, other domains, problem families or bounds. \"Not tried\" means the row rests on one set of instances.", "成立：在新种子、其他领域、问题族或界上重新运行过。“未尝试”表示该行只基于一组实例。")}</li>
          <li>{t("Each verdict is a judgement about this lab's generated instances only. Rerun a block before relying on its row.", "每个结论都只是关于本实验室生成实例的判断。依赖某一行之前，请先重新运行对应区块。")}</li>
        </ul>
      </details>
      <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
        <span>{t("Show", "显示")}</span>
        <select className={`${selectClass} max-w-full`} value={filter} onChange={(e) => setFilter(e.target.value as Filter)} aria-label={t("Findings filter", "发现筛选")}>
          <option value="all">{t("every experiment", "全部实验")}</option>
          <option value="gain">{t("gains, weak or clear", "收益（微弱或明确）")}</option>
          <option value="rest">{t("no gain or worse", "无收益或更差")}</option>
          {kind === "meta" && <option value="prereg">{t("pre-registered tests only", "仅预注册检验")}</option>}
        </select>
        <button className={buttonClass} onClick={() => download(`findings-${kind}.csv`, toCSV(findingsRows(FINDINGS_)), "text/csv")}>
          ⤓ {t("Export the record as CSV", "将记录导出为 CSV")}
        </button>
      </label>
      {filter === "prereg" && <PreregTable go={go} />}
      <div className="overflow-x-auto" hidden={filter === "prereg"}>
        <table className="w-full border-collapse text-[12px]" aria-label={kind === "planning" ? t("Findings of the planning experiments", "规划实验的发现") : t("Findings of the portfolio experiments", "组合实验的发现")}>
          <thead>
            <tr className="border-b border-line text-left text-muted">
              <th className="px-2 py-1 font-normal">{t("question", "问题")}</th>
              <th className="px-2 py-1 font-normal">{t("what the instances we tried showed", "我们试过的实例显示")}</th>
              <th className="px-2 py-1 font-normal">{t("verdict", "结论")}</th>
              <th className="px-2 py-1 font-normal">{t("held up on new seeds or domains", "在新种子或领域上成立")}</th>
              <th className="px-2 py-1 font-normal">
                <span className="sr-only">{t("rerun", "重新运行")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((f) => (
              <tr key={f.id} className="border-b border-line/40 align-top" data-finding={f.id} data-verdict={f.verdict} data-replication={f.replication}>
                <td className="px-2 py-1">{t(f.question.en, f.question.zh)}</td>
                <td className="px-2 py-1 text-muted">{t(f.result.en, f.result.zh)}</td>
                <td className={`px-2 py-1 font-mono text-[11px] ${verdictClass[f.verdict]}`}>{verdictName[f.verdict]}</td>
                <td className="px-2 py-1 font-mono text-[11px]">{repName[f.replication]}</td>
                <td className="px-2 py-1">
                  <button className="font-mono text-[11px] text-accent underline-offset-2 hover:underline" onClick={() => go(f.block)}>
                    {t("go to block", "前往区块")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** The pre-registered table as Markdown, in the page's language (English names kept in parentheses in Chinese). */
export function preregMarkdown(t: (en: string, zh: string) => string = (en) => en): string {
  const rows = preregRows();
  const r4 = (x: number) => (x < 0.0001 ? "< 0.0001" : x.toFixed(4));
  const seq = (r: (typeof rows)[number]) => (r.sequence ? t(`"${r.sequence.name}" ${r.sequence.index} of ${r.sequence.tries}`, `${r.sequence.tries} 次中的第 ${r.sequence.index} 次（${r.sequence.name}）`) : t("on its own", "单独"));
  return [
    t("# Pre-registered tests", "# 预注册检验"),
    "",
    t(
      `${rows.length} sign tests, in the order they were run. "Own rule" compares p with the α the test was planned with. "Within its sequence" is weighted Holm over the tries of the same planned sequence (a test on its own keeps its p). "Holm, all tests" treats every pre-registered test as one family at 5%, which is stricter than any one plan asked for.`,
      `${rows.length} 个符号检验，按运行顺序排列。“自身规则”把 p 与检验计划时的 α 比较。“序列内”是对同一计划序列中各次尝试做的加权 Holm 校正（单独的检验保留其 p）。“Holm，全部检验”把每个预注册检验当作 5% 下的一族，比任何一份计划要求的都严格。`,
    ),
    "",
    t("| Test | Sequence · try | α | Rescued | Lost | p | Own rule | Within its sequence | Holm, all tests |", "| 检验 | 序列 · 尝试 | α | 挽救 | 损失 | p | 自身规则 | 序列内 | Holm，全部检验 |"),
    "|---|---|---|---|---|---|---|---|---|",
    ...rows.map((r) => `| ${t(r.label.en, r.label.zh)} | ${seq(r)} | ${Number((100 * r.alpha).toFixed(2))}% | ${r.rescued} | ${r.lost} | ${r4(r.p)} | ${r.own ? t("passes", "通过") : t("fails", "不通过")} | ${r4(r.within)} | ${r4(r.holm)} |`),
    "",
    t(`${rows.filter((r) => r.own).length} pass their own rule; ${rows.filter((r) => r.within < 0.05).length} pass within their sequence; ${rows.filter((r) => r.holm < 0.05).length} survive Holm over all tests. A test that fails its own rule stays failed.`, `${rows.filter((r) => r.own).length} 个按自身规则通过；${rows.filter((r) => r.within < 0.05).length} 个在序列内通过；${rows.filter((r) => r.holm < 0.05).length} 个在对全部检验的 Holm 校正后保留。按自身规则不通过的检验仍是不通过。`),
    "",
  ].join("\n");
}

/** Every pre-registered sign test in one table: how it was planned, its p-value against its own share, weighted Holm within its sequence, and Holm's correction over all of them. */
export function PreregTable({ go }: { go: (block: string) => void }) {
  const { t, lang } = useT();
  const rows = preregRows();
  const r4 = (x: number) => (x < 0.0001 ? "< 0.0001" : x.toFixed(4));
  const passOwn = rows.filter((x) => x.own).length;
  const passWithin = rows.filter((x) => x.within < 0.05).length;
  const passHolm = rows.filter((x) => x.holm < 0.05).length;
  const byId = new Map(FINDINGS.map((f) => [f.id, f]));
  const csv = () =>
    toCSV(rows.map((r) => ({ id: r.id, test_en: r.label.en, test_zh: r.label.zh, sequence: r.sequence?.name ?? "", try: r.sequence ? `${r.sequence.index}/${r.sequence.tries}` : "", alpha: r.alpha, rescued: r.rescued, lost: r.lost, p: r.p, own_rule: r.own ? "pass" : "fail", within_sequence: r.within, holm_all: r.holm })));
  return (
    <div className="space-y-1" data-findings-prereg={`${rows.length}|${passOwn}|${passHolm}`} data-within={passWithin}>
      <p className="text-xs text-muted">
        {t(
          `${rows.length} pre-registered sign tests, in the order they were run. ${passOwn} pass at the α they were planned with (a try in a planned sequence gets only its share of 5%). Within each sequence, weighted Holm keeps ${passWithin} (a test on its own keeps its p). Holm's correction over all ${rows.length} at 5% is stricter than any one plan asked for: it treats the whole record as one family, and ${passHolm} survive it. A test that fails its own rule stays failed, whatever came after it.`,
          `${rows.length} 个预注册的符号检验，按运行顺序排列。其中 ${passOwn} 个在计划时的 α 下通过（计划序列中的一次尝试只获得 5% 中它的那一份）。在每个序列内，加权 Holm 校正 (weighted Holm) 保留 ${passWithin} 个（单独的检验保留其 p）。对全部 ${rows.length} 个检验在 5% 下做 Holm 校正 (Holm correction)，比任何一份计划要求的都严格：它把整份记录当作一族，校正后保留 ${passHolm} 个。按自身规则不通过的检验仍是不通过，无论之后发生了什么。`,
        )}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button className={buttonClass} data-prereg-md={lang} onClick={() => download(`preregistered-tests${lang === "zh" ? ".zh" : ""}.md`, preregMarkdown(t), "text/markdown")}>
          ⤓ {t("Download the table as Markdown", "下载表格 (Markdown)")}
        </button>
        <button className={buttonClass} data-prereg-csv onClick={() => download("preregistered-tests.csv", csv(), "text/csv")}>
          ⤓ {t("Download the table as CSV", "下载表格 (CSV)")}
        </button>
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Pre-registered tests", "预注册检验")}>
        <table className="w-full border-collapse font-mono text-[11px]">
          <caption className="sr-only">{t("Each pre-registered test: its sequence and try, its α, its counts, its p-value, whether it passed its own rule, weighted Holm within its sequence, and Holm's adjusted p over all of them", "每个预注册检验：其序列与尝试、α、计数、p 值、是否按自身规则通过、序列内的加权 Holm 校正，以及对全部检验的 Holm 校正 p 值")}</caption>
          <thead>
            <tr className="border-b border-line text-left text-muted">
              <th className="px-2 py-1 font-normal">{t("test", "检验")}</th>
              <th className="px-2 py-1 font-normal">{t("sequence · try", "序列 · 尝试")}</th>
              <th className="px-2 py-1 font-normal">α</th>
              <th className="px-2 py-1 font-normal">{t("rescued/lost", "挽救/损失")}</th>
              <th className="px-2 py-1 font-normal">p</th>
              <th className="px-2 py-1 font-normal">{t("own rule", "自身规则")}</th>
              <th className="px-2 py-1 font-normal">{t("within its sequence", "序列内")}</th>
              <th className="px-2 py-1 font-normal">{t("Holm, all tests", "Holm，全部检验")}</th>
              <th className="px-2 py-1 font-normal">
                <span className="sr-only">{t("rerun", "重新运行")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.id} className="border-b border-line/40" data-prereg-row={x.id} data-own={x.own ? "pass" : "fail"} data-holm={x.holm < 0.05 ? "pass" : "fail"} data-within={x.within < 0.05 ? "pass" : "fail"}>
                <td className="px-2 py-1">{t(x.label.en, x.label.zh)}</td>
                <td className="px-2 py-1">{x.sequence ? t(`"${x.sequence.name}" · ${x.sequence.index} of ${x.sequence.tries}`, `${x.sequence.tries} 次中的第 ${x.sequence.index} 次（${x.sequence.name}）`) : t("on its own", "单独")}</td>
                <td className="px-2 py-1">{Number((100 * x.alpha).toFixed(2))}%</td>
                <td className="px-2 py-1">
                  {x.rescued}/{x.lost}
                </td>
                <td className="px-2 py-1">{r4(x.p)}</td>
                <td className={`px-2 py-1 ${x.own ? "text-solution" : "text-warn"}`}>{x.own ? t("passes", "通过") : t("fails", "不通过")}</td>
                <td className={`px-2 py-1 ${x.within < 0.05 ? "text-solution" : "text-warn"}`}>{r4(x.within)}</td>
                <td className={`px-2 py-1 ${x.holm < 0.05 ? "text-solution" : "text-warn"}`}>{r4(x.holm)}</td>
                <td className="px-2 py-1">
                  <button className="text-accent underline-offset-2 hover:underline" onClick={() => go(byId.get(x.id)!.block)} aria-label={t(`go to block: ${x.label.en}`, `前往区块：${x.label.zh}`)}>
                    {t("go to block", "前往区块")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
